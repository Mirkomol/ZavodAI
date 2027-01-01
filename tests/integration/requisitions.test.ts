import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { addDays, todayIn } from "@/lib/dates";
import {
  getDelivery,
  listOpenDeliveries,
  receiveDelivery,
  setDeliveryStage,
  setForecast,
  writeOffRemainder,
} from "@/modules/deliveries/service";
import type { Role } from "@/modules/identity/roles";
import { listStock } from "@/modules/inventory/service";
import { getOrder } from "@/modules/orders/service";
import {
  addDrawing,
  addLine,
  advance,
  cancelRequisition,
  createFromOrder,
  createManual,
  createReplenishment,
  getRequisition,
  openDrawing,
  returnToStage,
  saveLines,
} from "@/modules/requisitions/service";
import { useTestDatabase } from "../helpers/database";
import { fixtures } from "../helpers/fixtures";

const TZ = "Asia/Tashkent";
const today = todayIn(TZ);
const t = useTestDatabase();
const make = fixtures(t);

beforeAll(async () => {
  vi.stubEnv("STORAGE_DIR", await mkdtemp(path.join(tmpdir(), "zavod-test-")));
});

const load = (id: string) => getRequisition(t.as("director"), id);
const step = async (role: Role, id: string, paidOn?: string) =>
  advance(t.as(role), { id, version: (await load(id)).version, paidOn }, TZ);

async function quoteAll(id: string, supplierId: string) {
  const { version, lines } = await load(id);
  await saveLines(t.as("procurement"), {
    id,
    version,
    lines: lines.map((line) => ({
      lineId: line.id,
      quote: { supplierId, unitPrice: 12.5, currency: "USD", leadTimeDays: 15 },
    })),
  });
}

/** Buyurtmadan tölovgacha olib boradi va ochilgan yetkazishni qaytaradi. */
async function paidDelivery(options: { paidOn?: string; country?: "UZ" | "CN" } = {}) {
  const item = await make.item();
  const { id: orderId } = await make.order({ [item]: 10 });
  const id = await createFromOrder(t.as("planner"), orderId);
  await step("planner", id);
  await step("director", id);
  await step("engineer", id);
  await quoteAll(id, await make.supplier(options.country));
  await step("procurement", id);
  await step("finance", id, options.paidOn ?? today);
  const row = (await listOpenDeliveries(t.as("warehouse"), TZ)).find(
    (delivery) => delivery.requisitionId === id,
  );
  if (!row) throw new Error("yetkazish ochilmadi");
  return { item, orderId, requisitionId: id, deliveryId: row.id };
}

const delivery = (id: string) => getDelivery(t.as("warehouse"), id, TZ);

async function receive(id: string, quantity: number) {
  const { version, lines } = await delivery(id);
  const lineId = lines[0]?.id ?? "";
  await receiveDelivery(t.as("warehouse"), { id, version, lines: [{ lineId, quantity }] }, TZ);
}

describe("zayavka ochish", () => {
  it("faqat yetishmaganini oladi va ikkinchi marta takror ochilmaydi", async () => {
    const [short, enough] = [await make.item({ onHand: 3 }), await make.item({ onHand: 50 })];
    const { id: orderId } = await make.order({ [short]: 10, [enough]: 5 });
    const id = await createFromOrder(t.as("planner"), orderId);
    expect((await load(id)).lines).toMatchObject([{ itemId: short, quantity: 7 }]);
    await expect(createFromOrder(t.as("planner"), orderId)).rejects.toMatchObject({
      code: "nothingToOrder",
    });
  });

  it("ikki planchi bir vaqtda bossa ham bitta zayavka ochiladi", async () => {
    const { id: orderId } = await make.order({ [await make.item()]: 4 });
    const results = await Promise.allSettled([
      createFromOrder(t.as("planner"), orderId),
      createFromOrder(t.as("planner"), orderId),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  });

  it("minimal qoldiqdan kamaygan detal taklif qilinadi", async () => {
    const item = await make.item({ onHand: 2, minStock: 10 });
    const id = await createReplenishment(t.as("planner"));
    expect((await load(id)).lines.find((line) => line.itemId === item)?.quantity).toBe(8);
  });
});

describe("tasdiqlash yöli", () => {
  it("töliq yöl: planchidan skladgacha", async () => {
    const { item, orderId, requisitionId, deliveryId } = await paidDelivery();
    expect((await load(requisitionId)).stage).toBe("delivery");
    await receive(deliveryId, 10);
    expect((await load(requisitionId)).stage).toBe("completed");
    expect((await load(requisitionId)).events.map((event) => event.toStage).reverse()).toEqual([
      "draft",
      "director",
      "engineer",
      "procurement",
      "finance",
      "delivery",
      "completed",
    ]);
    const [stock] = await listStock(t.as("planner"), { itemIds: [item] });
    expect(stock).toMatchObject({ onHand: 10, incoming: 0 });
    expect((await getOrder(t.as("planner"), orderId)).lines[0]?.shortage).toBe(0);
  });

  it("begona bölim bosqichni ötkaza olmaydi", async () => {
    const { id: orderId } = await make.order({ [await make.item()]: 1 });
    const id = await createFromOrder(t.as("planner"), orderId);
    await step("planner", id);
    for (const role of ["planner", "engineer", "procurement", "finance", "admin"] as const) {
      await expect(step(role, id), role).rejects.toMatchObject({ code: "forbidden" });
    }
  });

  it("miqdor rahbardan keyin özgarsa, unga qaytadi", async () => {
    const { id: orderId } = await make.order({ [await make.item()]: 4 });
    const id = await createFromOrder(t.as("planner"), orderId);
    await step("planner", id);
    await step("director", id);
    const { version, lines } = await load(id);
    const lineId = lines[0]?.id ?? "";
    await saveLines(t.as("engineer"), { id, version, lines: [{ lineId, quantity: 6 }] });
    expect(await step("engineer", id)).toBe("director");
    expect(await step("director", id)).toBe("engineer");
    expect(await step("engineer", id)).toBe("procurement");
  });

  it("eskirgan sahifadan tasdiqlab bölmaydi: rahbar körmagan miqdor ötib ketmaydi", async () => {
    const id = await createManual(t.as("planner"), { note: null });
    const before = await load(id);
    const [first, second] = [await make.item(), await make.item()];
    const add = (itemId: string, version: number) =>
      addLine(t.as("planner"), { id, version, itemId, quantity: 1 });
    await add(first, before.version);
    await expect(add(second, before.version)).rejects.toMatchObject({ code: "conflict" });
    await expect(
      advance(t.as("planner"), { id, version: before.version }, TZ),
    ).rejects.toMatchObject({ code: "conflict" });
  });

  it("qaytarishda sabab majburiy, bekor qilingan zayavka kutilayotgan miqdordan chiqadi", async () => {
    const item = await make.item();
    const { id: orderId } = await make.order({ [item]: 3 });
    const id = await createFromOrder(t.as("planner"), orderId);
    await step("planner", id);
    const back = async (reason: string) =>
      returnToStage(t.as("director"), {
        id,
        version: (await load(id)).version,
        toStage: "draft",
        reason,
      });
    await expect(back(" ")).rejects.toMatchObject({ code: "reasonRequired" });
    await back("Miqdorni qayta hisoblang");
    expect(await load(id)).toMatchObject({
      stage: "draft",
      events: [{ reason: "Miqdorni qayta hisoblang" }, {}, {}],
    });
    const { version } = await load(id);
    await cancelRequisition(t.as("planner"), { id, version, reason: "Kerak emas" });
    expect((await listStock(t.as("planner"), { itemIds: [item] }))[0]?.incoming).toBe(0);
  });

  it("narxlar faqat ruxsati borlarga körinadi", async () => {
    const { requisitionId } = await paidDelivery();
    const price = async (role: Role) =>
      (await getRequisition(t.as(role), requisitionId)).lines[0]?.unitPrice;
    expect(await price("finance")).toBe(12.5);
    for (const role of ["planner", "engineer", "warehouse", "admin"] as const) {
      expect(await price(role), role).toBeNull();
    }
  });
});

describe("chizma", () => {
  async function atEngineer() {
    const { id: orderId } = await make.order({ [await make.item({ needsDrawing: true })]: 1 });
    const id = await createFromOrder(t.as("planner"), orderId);
    await step("planner", id);
    await step("director", id);
    return id;
  }
  const upload = async (id: string, name: string) => {
    const { version, lines } = await load(id);
    const content = new TextEncoder().encode("chizma");
    await addDrawing(
      t.as("engineer"),
      { id, version, lineId: lines[0]?.id ?? "" },
      { name, content },
    );
  };

  it("nostandart detal chizmasiz ötmaydi, yuklangach öqiladi", async () => {
    const id = await atEngineer();
    await expect(step("engineer", id)).rejects.toMatchObject({ code: "drawingMissing" });
    await upload(id, "../../etc/rama.pdf");
    const file = (await load(id)).lines[0]?.drawings[0];
    expect(file?.fileName).not.toContain("/");
    const opened = await openDrawing(t.as("procurement"), file?.id ?? "");
    expect(new TextDecoder().decode(opened.content)).toBe("chizma");
    expect(await step("engineer", id)).toBe("procurement");
  });

  it("taqiqlangan fayl turi saqlanmaydi", async () => {
    const id = await atEngineer();
    const before = await readdir(process.env.STORAGE_DIR ?? "").catch(() => []);
    await expect(upload(id, "virus.exe")).rejects.toMatchObject({ code: "badFile" });
    expect(await readdir(process.env.STORAGE_DIR ?? "").catch(() => [])).toEqual(before);
  });
});

describe("yetkazish", () => {
  it("muddat tölov kunidan boshlanadi va kechiksa qizil böladi", async () => {
    const onTime = await delivery((await paidDelivery()).deliveryId);
    expect(onTime).toMatchObject({
      promisedDate: addDays(today, 15),
      deadline: { tone: "ok", daysLeft: 15 },
    });
    const late = await delivery((await paidDelivery({ paidOn: addDays(today, -20) })).deliveryId);
    expect(late.deadline).toEqual({ tone: "late", daysLeft: -5 });
  });

  it("qisman kelsa qolgani kutiladi, ortiqchasi qabul qilinmaydi", async () => {
    const { item, requisitionId, deliveryId } = await paidDelivery();
    await receive(deliveryId, 6);
    expect((await delivery(deliveryId)).receivedOn).toBeNull();
    const [stock] = await listStock(t.as("planner"), { itemIds: [item] });
    expect(stock).toMatchObject({ onHand: 6, incoming: 4 });
    await expect(receive(deliveryId, 5)).rejects.toMatchObject({ code: "overReceipt" });
    await receive(deliveryId, 4);
    expect(await delivery(deliveryId)).toMatchObject({ stage: "received", receivedOn: today });
    expect((await load(requisitionId)).stage).toBe("completed");
  });

  it("qolgani kelmasa, detal yana yetishmayotgan böladi", async () => {
    const { orderId, requisitionId, deliveryId } = await paidDelivery();
    await receive(deliveryId, 7);
    const { version } = await delivery(deliveryId);
    await writeOffRemainder(
      t.as("procurement"),
      { id: deliveryId, version, note: "Zavod töxtadi" },
      TZ,
    );
    expect((await load(requisitionId)).stage).toBe("completed");
    expect((await getOrder(t.as("planner"), orderId)).lines[0]?.shortage).toBe(3);
  });

  it("bojxona faqat importda, taxmin surilsa va'da sanasi özgarmaydi", async () => {
    const local = await delivery((await paidDelivery()).deliveryId);
    const customs = (id: string, version: number) =>
      setDeliveryStage(t.as("procurement"), { id, version, stage: "customs", date: today });
    await expect(customs(local.id, local.version)).rejects.toMatchObject({
      code: "invalidTransition",
    });
    const abroad = await delivery((await paidDelivery({ country: "CN" })).deliveryId);
    await customs(abroad.id, abroad.version);
    const expectedDate = addDays(today, 30);
    await setForecast(t.as("procurement"), {
      id: abroad.id,
      version: abroad.version + 1,
      expectedDate,
      note: "Bojxona navbati",
    });
    expect(await delivery(abroad.id)).toMatchObject({
      stage: "customs",
      promisedDate: abroad.promisedDate,
      expectedDate,
      deadline: { tone: "warn" },
    });
  });

  it("skladdan boshqa hech kim qabul qila olmaydi", async () => {
    const { deliveryId } = await paidDelivery();
    const { version, lines } = await delivery(deliveryId);
    const input = { id: deliveryId, version, lines: [{ lineId: lines[0]?.id ?? "", quantity: 1 }] };
    for (const role of ["procurement", "finance", "director", "admin"] as const) {
      await expect(receiveDelivery(t.as(role), input, TZ), role).rejects.toMatchObject({
        code: "forbidden",
      });
    }
  });
});
