import { and, eq } from "drizzle-orm";
import { GrammyError } from "grammy";
import { describe, expect, it, vi } from "vitest";
import { addDays, todayIn } from "@/lib/dates";
import uz from "@/messages/uz.json";
import type { Model } from "@/modules/ai/provider";
import { publishReport } from "@/modules/ai/reports";
import { getDashboard, listOrderReadiness } from "@/modules/analytics/service";
import {
  getDelivery,
  listOpenDeliveries,
  receiveDelivery,
  setForecast,
} from "@/modules/deliveries/service";
import type { Role } from "@/modules/identity/roles";
import { users } from "@/modules/identity/schema";
import { MAX_TELEGRAM_ATTEMPTS } from "@/modules/notifications/domain/kinds";
import { scanDeadlines } from "@/modules/notifications/scan";
import { notifications, telegramCodes, telegramLinks } from "@/modules/notifications/schema";
import {
  countUnread,
  listNotifications,
  markAllRead,
  openNotification,
} from "@/modules/notifications/service";
import { requisitions } from "@/modules/requisitions/schema";
import {
  addLine,
  advance,
  cancelRequisition,
  createManual,
  getRequisition,
  returnToStage,
  saveLines,
} from "@/modules/requisitions/service";
import { createBot, messageSender } from "@/modules/telegram/bot";
import { createLinkCode, findLinkedUser, redeemLinkCode, unlink } from "@/modules/telegram/links";
import { dispatchTelegram, type SendMessage, type SendResult } from "@/modules/telegram/outbox";
import { useTestDatabase } from "../helpers/database";
import { fixtures } from "../helpers/fixtures";
import { chats, refuses, writes } from "../helpers/model";

const TZ = "Asia/Tashkent";
const APP_URL = "http://zavod.test";
const today = todayIn(TZ);
const t = useTestDatabase();
const make = fixtures(t);

const load = (id: string) => getRequisition(t.as("director"), id);
const step = async (role: Role, id: string, paidOn?: string) =>
  advance(t.as(role), { id, version: (await load(id)).version, paidOn }, TZ);

async function draft(itemId?: string, quantity = 2) {
  const id = await createManual(t.as("planner"), { note: null });
  const { version } = await load(id);
  await addLine(t.as("planner"), {
    id,
    version,
    itemId: itemId ?? (await make.item()),
    quantity,
  });
  return id;
}

async function paid(options: { paidOn: string; leadTimeDays: number; itemId?: string }) {
  const id = await draft(options.itemId);
  await step("planner", id);
  await step("director", id);
  await step("engineer", id);
  const supplierId = await make.supplier();
  const { version, lines } = await load(id);
  await saveLines(t.as("procurement"), {
    id,
    version,
    lines: lines.map((line) => ({
      lineId: line.id,
      quote: { supplierId, unitPrice: 1, currency: "USD", leadTimeDays: options.leadTimeDays },
    })),
  });
  await step("procurement", id);
  await step("finance", id, options.paidOn);
  const row = (await listOpenDeliveries(t.as("warehouse"), TZ)).find(
    (delivery) => delivery.requisitionId === id,
  );
  if (!row) throw new Error("yetkazish ochilmadi");
  return { requisitionId: id, deliveryId: row.id, supplierId };
}

/** Bitta sahifa haqidagi xabarlar: boshqa testlarning yozuvi aralashmaydi. */
const about = async (role: Role, href: string) =>
  (await listNotifications(t.as(role), 500)).filter((row) => row.href === href);
const kinds = async (role: Role, href: string) => (await about(role, href)).map((row) => row.kind);

describe("zayavka xabarlari", () => {
  it("navbat kelgan bölimga boradi va u qaror qilgach öqilgan böladi", async () => {
    const id = await draft();
    const href = `/requisitions/${id}`;
    await step("planner", id);
    expect(await kinds("director", href)).toEqual(["requisitionWaiting"]);
    expect(await kinds("engineer", href)).toEqual([]);

    await step("director", id);
    expect((await about("director", href))[0]?.readAt).not.toBeNull();
    expect((await about("engineer", href))[0]?.readAt).toBeNull();
  });

  it("qaytarilsa sababi bilan, bekor bölsa ochgan odamga boradi", async () => {
    const returned = await draft();
    await step("planner", returned);
    await returnToStage(t.as("director"), {
      id: returned,
      version: (await load(returned)).version,
      toStage: "draft",
      reason: "Miqdor notöğri",
    });
    expect((await about("planner", `/requisitions/${returned}`))[0]).toMatchObject({
      kind: "requisitionReturned",
      params: { reason: "Miqdor notöğri", stage: "draft" },
    });

    const cancelled = await draft();
    await step("planner", cancelled);
    await cancelRequisition(t.as("director"), {
      id: cancelled,
      version: (await load(cancelled)).version,
      reason: "Kerak emas",
    });
    expect(await kinds("planner", `/requisitions/${cancelled}`)).toEqual(["requisitionCancelled"]);
  });

  it("bloklangan xodimga xabar yozilmaydi", async () => {
    await t.db.update(users).set({ active: false }).where(eq(users.id, "director"));
    try {
      const id = await draft();
      await step("planner", id);
      expect(await kinds("director", `/requisitions/${id}`)).toEqual([]);
    } finally {
      await t.db.update(users).set({ active: true }).where(eq(users.id, "director"));
    }
  });

  it("birovning xabarini ochib bölmaydi", async () => {
    const id = await draft();
    await step("planner", id);
    const [row] = await about("director", `/requisitions/${id}`);
    expect(await openNotification(t.as("finance"), row?.id ?? "")).toBeNull();
    expect((await about("director", `/requisitions/${id}`))[0]?.readAt).toBeNull();
    expect(await openNotification(t.as("director"), row?.id ?? "")).toBe(`/requisitions/${id}`);

    await markAllRead(t.as("director"));
    expect(await countUnread(t.as("director"))).toBe(0);
  });
});

describe("muddat tekshiruvi", () => {
  it("kechikkan yuk haqida bir marta xabar beradi va yuk kelgach yopadi", async () => {
    const { deliveryId } = await paid({ paidOn: addDays(today, -12), leadTimeDays: 10 });
    const href = `/deliveries/${deliveryId}`;
    await scanDeadlines(t.db, TZ);
    await scanDeadlines(t.db, TZ);
    for (const role of ["procurement", "director", "planner"] as const) {
      expect(await kinds(role, href), role).toEqual(["deliveryLate"]);
    }
    expect(await kinds("engineer", href)).toEqual([]);

    const { version, lines } = await getDelivery(t.as("warehouse"), deliveryId, TZ);
    await receiveDelivery(
      t.as("warehouse"),
      {
        id: deliveryId,
        version,
        note: null,
        lines: lines.map((line) => ({ lineId: line.id, quantity: line.quantity })),
      },
      TZ,
    );
    expect((await about("director", href))[0]?.readAt).not.toBeNull();
  });

  it("muddati yaqin yuk faqat snabjeniyega, öz vaqtidagisi hech kimga bormaydi", async () => {
    const soon = await paid({ paidOn: today, leadTimeDays: 2 });
    const calm = await paid({ paidOn: today, leadTimeDays: 40 });
    await scanDeadlines(t.db, TZ);
    expect(await kinds("procurement", `/deliveries/${soon.deliveryId}`)).toEqual(["deliveryWarn"]);
    expect(await kinds("director", `/deliveries/${soon.deliveryId}`)).toEqual([]);
    expect(await kinds("procurement", `/deliveries/${calm.deliveryId}`)).toEqual([]);
  });

  it("sana va'dadan kechga surilsa rahbar va planchi biladi", async () => {
    const { deliveryId } = await paid({ paidOn: today, leadTimeDays: 20 });
    const { version } = await getDelivery(t.as("procurement"), deliveryId, TZ);
    await setForecast(t.as("procurement"), {
      id: deliveryId,
      version,
      expectedDate: addDays(today, 30),
      note: "Bojxonada navbat",
    });
    expect(await kinds("director", `/deliveries/${deliveryId}`)).toEqual(["deliverySlipped"]);
    expect(await kinds("planner", `/deliveries/${deliveryId}`)).toEqual(["deliverySlipped"]);
  });

  it("tiqilib qolgan zayavka haqida egasi va rahbar biladi", async () => {
    const id = await draft();
    await step("planner", id);
    await step("director", id);
    await t.db
      .update(requisitions)
      .set({ stageEnteredAt: new Date(Date.now() - 6 * 86_400_000) })
      .where(eq(requisitions.id, id));
    await scanDeadlines(t.db, TZ);
    await scanDeadlines(t.db, TZ);
    const href = `/requisitions/${id}`;
    expect((await kinds("engineer", href)).sort()).toEqual([
      "requisitionStuck",
      "requisitionWaiting",
    ]);
    expect(await kinds("director", href)).toContain("requisitionStuck");
  });
});

const isPng = (photo?: Uint8Array) =>
  Buffer.from(photo ?? [])
    .subarray(1, 4)
    .toString() === "PNG";

describe("Telegram", () => {
  const connect = async (role: Role, chatId: string) =>
    redeemLinkCode(t.db, await createLinkCode(t.as(role), "ru"), chatId);

  /** Faqat shu testning xabarlari navbatda qolsin. */
  const clearQueue = () => t.db.update(notifications).set({ telegramNextAt: null });
  const makeDue = () =>
    t.db
      .update(notifications)
      .set({ telegramNextAt: new Date(Date.now() - 1000) })
      .where(eq(notifications.userId, "director"));

  it("kod bir marta ishlaydi, eskirgani ishlamaydi", async () => {
    const code = await createLinkCode(t.as("finance"), "uz");
    expect(await redeemLinkCode(t.db, "notogri", "1")).toBeNull();
    expect(await redeemLinkCode(t.db, code, "1")).toMatchObject({ userId: "finance" });
    expect(await redeemLinkCode(t.db, code, "2")).toBeNull();

    const expired = await createLinkCode(t.as("finance"), "uz");
    await t.db.update(telegramCodes).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await redeemLinkCode(t.db, expired, "3")).toBeNull();
  });

  it("chat boshqa xodimga ulansa, eskisidan uziladi", async () => {
    await connect("finance", "10");
    await connect("warehouse", "10");
    expect((await findLinkedUser(t.db, "10"))?.actor.id).toBe("warehouse");
    const links = await t.db.select().from(telegramLinks).where(eq(telegramLinks.chatId, "10"));
    expect(links).toHaveLength(1);
  });

  it("xabar xodim tilida bir marta yuboriladi, ulanmaganlarga navbat ochilmaydi", async () => {
    await unlink(t.as("director"));
    await clearQueue();
    const before = await draft();
    await step("planner", before);
    const send = vi.fn(async (): Promise<SendResult> => "sent");
    expect(await dispatchTelegram(t.db, send, { appUrl: APP_URL, timeZone: TZ })).toBe(0);

    await connect("director", "20");
    const id = await draft();
    await step("planner", id);
    const { number } = await load(id);
    // Ikki jarayon bir vaqtda ishlasa ham xabar takrorlanmaydi.
    const sent = await Promise.all([
      dispatchTelegram(t.db, send, { appUrl: APP_URL, timeZone: TZ }),
      dispatchTelegram(t.db, send, { appUrl: APP_URL, timeZone: TZ }),
    ]);
    expect(sent[0] + sent[1]).toBe(1);
    expect(send).toHaveBeenCalledExactlyOnceWith("20", {
      text: `${number} ждёт вашего решения (Руководитель).\n${APP_URL}/requisitions/${id}`,
    });
  });

  it("hisobot dashboard rasmi va xodim tilidagi AI xulosasi bilan keladi", async () => {
    await connect("director", "20");
    await clearQueue();
    const note = (summary: string) => ({ summary, actions: ["Birinchi ish"] });
    const model = writes({ uz: note("Holat yaxshi"), ru: note("Всё хорошо") });
    await publishReport(t.db, model, "daily", TZ);
    const send = vi.fn<SendMessage>(async () => "sent");
    expect(await dispatchTelegram(t.db, send, { appUrl: APP_URL, timeZone: TZ })).toBe(1);
    const [chatId, message] = send.mock.calls[0] ?? [];
    expect(chatId).toBe("20");
    expect(message?.text).toContain("Всё хорошо");
    expect(message?.text).toContain("1. Birinchi ish");
    expect(isPng(message?.photo)).toBe(true);
  });

  it("vaqtinchalik xatoda qayta urinadi, urinish tugasa töxtaydi", async () => {
    await connect("director", "20");
    await clearQueue();
    const id = await draft();
    await step("planner", id);
    const send = vi.fn(async (): Promise<SendResult> => "failed");
    await dispatchTelegram(t.db, send, { appUrl: APP_URL, timeZone: TZ });
    await dispatchTelegram(t.db, send, { appUrl: APP_URL, timeZone: TZ });
    expect(send).toHaveBeenCalledTimes(1);

    const mine = and(
      eq(notifications.userId, "director"),
      eq(notifications.href, `/requisitions/${id}`),
    );
    for (let attempt = 1; attempt < MAX_TELEGRAM_ATTEMPTS; attempt++) {
      await clearQueue();
      await t.db
        .update(notifications)
        .set({ telegramNextAt: new Date(0) })
        .where(mine);
      await dispatchTelegram(t.db, send, { appUrl: APP_URL, timeZone: TZ });
    }
    expect(send).toHaveBeenCalledTimes(MAX_TELEGRAM_ATTEMPTS);
    const [row] = await t.db.select().from(notifications).where(mine);
    expect(row?.telegramNextAt).toBeNull();
  });

  it("botni bloklagan xodim uziladi, saytdagi xabari qoladi", async () => {
    await connect("director", "20");
    await clearQueue();
    await makeDue();
    await dispatchTelegram(t.db, async () => "blocked", { appUrl: APP_URL, timeZone: TZ });
    expect(await findLinkedUser(t.db, "20")).toBeNull();
    expect((await listNotifications(t.as("director"))).length).toBeGreaterThan(0);
  });
});

describe("bot buyruqlari", () => {
  let updateId = 0;
  function startBot(model: Model | null = null) {
    const replies: string[] = [];
    const keyboards: string[] = [];
    const bot = createBot({
      token: "1:test",
      db: t.db,
      timeZone: TZ,
      appUrl: APP_URL,
      model,
      onBackground: (work) => work,
      botInfo: {
        id: 1,
        is_bot: true,
        first_name: "Zavod",
        username: "zavod_test_bot",
      } as Parameters<typeof createBot>[0]["botInfo"],
    });
    bot.api.config.use(async (_previous, method, payload) => {
      const { text, caption, reply_markup } = payload as Record<string, unknown>;
      if (method === "sendMessage") replies.push(String(text));
      if (method === "sendPhoto") replies.push(`[rasm] ${caption}`);
      if (reply_markup) keyboards.push(JSON.stringify(reply_markup));
      return { ok: true, result: true } as never;
    });
    const say = async (chatId: number, text: string, type: "private" | "group" = "private") => {
      replies.length = 0;
      const command = text.startsWith("/") ? text.split(" ")[0] : undefined;
      await bot.handleUpdate({
        update_id: ++updateId,
        message: {
          message_id: updateId,
          date: 0,
          chat: { id: chatId, type, first_name: "X", title: "X" },
          from: { id: chatId, is_bot: false, first_name: "X" },
          text,
          ...(command
            ? { entities: [{ type: "bot_command", offset: 0, length: command.length }] }
            : {}),
        },
      } as never);
      return replies.join("\n");
    };
    return { bot, say, keyboards };
  }

  it("ulanmagan odamga va guruhga ma'lumot bermaydi", async () => {
    const { say } = startBot();
    expect(await say(900, "/yuklar")).toContain("ulanmagan");
    expect(await say(900, "/vazifalar")).not.toContain("Z-");
    expect(await say(-900, "/yuklar", "group")).toBe("");
  });

  it("ulanadi, vazifa va yuklarni körsatadi, tilni almashtiradi, uziladi", async () => {
    const { say } = startBot();
    const id = await draft();
    await step("planner", id);
    const { number } = await load(id);
    await paid({ paidOn: addDays(today, -9), leadTimeDays: 5 });

    expect(await say(30, "/start notogri")).toContain("Havola eskirgan");
    const code = await createLinkCode(t.as("director"), "uz");
    expect(await say(30, `/start ${code}`)).toContain("Salom, director");
    expect(await say(30, "/vazifalar")).toContain(number);
    expect(await say(30, "/yuklar")).toContain("4 kun kechikdi");
    expect(await say(30, "/til")).toContain("русский");
    expect(await say(30, "/yuklar")).toContain("опоздание 4 дня");
    expect(await say(30, "salom")).toContain("Команды");
    await say(30, "/uzish");
    expect(await say(30, "/vazifalar")).toContain("ulanmagan");
  });

  it("tugma bilan hisobot beradi, ruxsati yöqqa tugma ham, hisobot ham chiqmaydi", async () => {
    const { say, keyboards } = startBot();
    await say(40, `/start ${await createLinkCode(t.as("director"), "uz")}`);
    expect(keyboards.at(-1)).toContain("Hisobot");
    expect(await say(40, "📊 Hisobot")).toMatch(/^\[rasm\] .*hisobot, /);
    expect(await say(40, "✅ Vazifalar")).not.toContain("Pastdagi tugmalardan");

    await say(41, `/start ${await createLinkCode(t.as("warehouse"), "uz")}`);
    expect(keyboards.at(-1)).not.toContain("Hisobot");
    expect(await say(41, "/hisobot")).not.toContain("[rasm]");
  });

  it("oddiy matnga AI javob beradi va suhbatni eslaydi, boshqa xodimga körsatmaydi", async () => {
    const model = chats([], "**Z-0001** kechikmoqda");
    const { say } = startBot(model);
    const sent = () => JSON.stringify(model.doGenerateCalls.at(-1)?.prompt);
    await say(50, `/start ${await createLinkCode(t.as("director"), "uz")}`);
    expect(await say(50, "Nima kechikmoqda?")).toBe("Z-0001 kechikmoqda");
    await say(50, "Nega?");
    expect(sent()).toContain("Nima kechikmoqda?");

    await say(50, `/start ${await createLinkCode(t.as("warehouse"), "uz")}`);
    await say(50, "Qoldiq qancha?");
    expect(sent()).not.toContain("Nima kechikmoqda?");
    expect(await say(50, "a".repeat(1001))).toContain("juda uzun");
  });

  it("AI ishlamasa tushunarli javob beradi, ulanmagan odam savol bera olmaydi", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const model = refuses(429);
    const { say } = startBot(model);
    expect(await say(901, "Nima kechikmoqda?")).toContain("ulanmagan");
    expect(model.doGenerateCalls).toHaveLength(0);
    await say(51, `/start ${await createLinkCode(t.as("finance"), "uz")}`);
    expect(await say(51, "Nima kechikmoqda?")).toBe(uz.errors.aiBusy);
    quiet.mockRestore();
  });

  it("bloklangan xodimga javob bermaydi", async () => {
    const { say } = startBot();
    await say(31, `/start ${await createLinkCode(t.as("engineer"), "uz")}`);
    await t.db.update(users).set({ active: false }).where(eq(users.id, "engineer"));
    try {
      expect(await say(31, "/yuklar")).toContain("ulanmagan");
    } finally {
      await t.db.update(users).set({ active: true }).where(eq(users.id, "engineer"));
    }
  });

  it("Telegram 403 qaytarsa 'blocked', boshqa xatoda 'failed'", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const { bot } = startBot();
    for (const [code, expected] of [
      [403, "blocked"],
      [500, "failed"],
    ] as const) {
      bot.api.config.use(async () => {
        throw new GrammyError(
          "xato",
          { ok: false, error_code: code, description: "xato" },
          "sendMessage",
          {},
        );
      });
      expect(await messageSender(bot)("1", { text: "salom" })).toBe(expected);
    }
    quiet.mockRestore();
  });
});

describe("rahbar paneli", () => {
  it("buyurtmani qaysi detal ushlab turganini va xavfni körsatadi", async () => {
    const ready = await make.item({ onHand: 5 });
    const waiting = await make.item();
    const { id: orderId } = await make.order({ [ready]: 1, [waiting]: 2 });
    const readiness = async () =>
      (await listOrderReadiness(t.as("director"), TZ)).find((row) => row.id === orderId);
    // Yetkazib beruvchisi ham, zayavkasi ham yöq detal: sana nomalum.
    expect(await readiness()).toMatchObject({
      readyOn: null,
      shortageLines: 1,
      risk: "unknownDate",
    });

    await paid({ paidOn: today, leadTimeDays: 25, itemId: waiting });
    expect(await readiness()).toMatchObject({
      readyOn: addDays(today, 25),
      shortageLines: 0,
      risk: "none",
    });
    expect((await readiness())?.blockingItem?.code).toMatch(/^DET-/);
  });

  it("qavatlar, yuklar va yetkazib beruvchi bahosi bir-biriga mos", async () => {
    const { supplierId } = await paid({ paidOn: addDays(today, -20), leadTimeDays: 14 });
    const data = await getDashboard(t.as("director"), TZ);
    const delivery = data.floors.find((floor) => floor.stage === "delivery");
    const { late, warn, ok } = data.deliveries;
    expect(delivery).toEqual({
      stage: "delivery",
      total: late.length + warn.length + ok.length,
      stuck: late.length,
    });
    expect(data.supplierRatings.find((row) => row.id === supplierId)).toMatchObject({
      total: 1,
      late: 1,
      averageLateDays: 6,
    });
    expect(data.stuck.every((row) => row.stuck)).toBe(true);
  });

  it("tahlil ruxsati yöq xodimga berilmaydi", async () => {
    await expect(getDashboard(t.as("warehouse"), TZ)).rejects.toMatchObject({ code: "forbidden" });
  });
});
