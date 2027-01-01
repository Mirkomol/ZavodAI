import { Bot, type BotConfig, type Context, GrammyError, InputFile, Keyboard } from "grammy";
import type { Database } from "@/db/client";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/locales";
import { formatDay } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { answerText, type ChatMessage, MAX_HISTORY, MAX_QUESTION } from "@/modules/ai/chat";
import type { Model } from "@/modules/ai/provider";
import { deliveryHref, listOpenDeliveries } from "@/modules/deliveries/service";
import { createImport, importHref } from "@/modules/excel/service";
import { MAX_WORKBOOK_BYTES } from "@/modules/excel/workbook";
import type { Ctx } from "@/modules/identity/context";
import { can, type Role } from "@/modules/identity/roles";
import { translatorFor } from "@/modules/notifications/render";
import { isWaitingFor, listRequisitions, requisitionHref } from "@/modules/requisitions/service";
import { findLinkedUser, redeemLinkCode, setChatLocale, unlinkChat } from "./links";
import type { Outgoing, SendMessage } from "./outbox";
import { composeReport } from "./report";

interface BotOptions {
  token: string;
  db: Database;
  timeZone: string;
  appUrl: string;
  /** Savol-javob uchun. Bölmasa oddiy matnga buyruqlar röyxati qaytadi. */
  model?: Model | null;
  /** Testlarda Telegramga ulanmaslik uchun. */
  downloadFile?: (fileId: string) => Promise<Uint8Array>;
  /** Testlar fondagi javobni kutishi uchun. */
  onBackground?: (work: Promise<void>) => Promise<void>;
  botInfo?: BotConfig<Context>["botInfo"];
}

/** Telegram xabari 4096 belgidan oshmasligi kerak, shuning uchun röyxat qisqartiriladi. */
const MAX_ROWS = 15;
const MAX_TEXT = 4096;
/** Suhbat shu vaqtdan keyin unutiladi. Faqat xotirada turadi, bazaga yozilmaydi. */
const TALK_TTL_MS = 30 * 60_000;
/** "Yozmoqda..." belgisi Telegramda 5 soniyada öchadi. */
const TYPING_EVERY_MS = 4_500;

const BUTTONS = ["report", "tasks", "deliveries", "ask"] as const;
type Button = (typeof BUTTONS)[number];
/** Til almashganda eski klaviatura qolishi mumkin, shuning uchun ikkala tildagi yozuv tanitiladi. */
const labels = (button: Button) =>
  LOCALES.map((locale) => translatorFor(locale)(`bot.buttons.${button}`));

/** Pastda doim turadigan tugmalar. Xodimga faqat ruxsati bori körinadi. */
function menu(role: Role, locale: Locale, withAi: boolean): Keyboard {
  const t = translatorFor(locale);
  const shown = BUTTONS.filter(
    (button) =>
      (button !== "report" || can(role, "analytics.view")) && (button !== "ask" || withAi),
  );
  const keyboard = new Keyboard();
  for (const [index, button] of shown.entries()) {
    keyboard.text(t(`bot.buttons.${button}`));
    if (index % 2 === 1) keyboard.row();
  }
  return keyboard.resized().persistent();
}

const photoOf = (photo: Uint8Array) => new InputFile(photo, "hisobot.png");

const tooBig = (size: number | undefined) => size === undefined || size > MAX_WORKBOOK_BYTES;

export function createBot({
  token,
  db,
  timeZone,
  appUrl,
  model = null,
  ...testing
}: BotOptions): Bot {
  const { botInfo } = testing;
  const bot = new Bot(token, botInfo ? { botInfo } : undefined);
  const download =
    testing.downloadFile ??
    (async (fileId: string) => {
      const file = await bot.api.getFile(fileId);
      const url = `https://api.telegram.org/file/bot${token}/${file.file_path}`;
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new AppError("badWorkbook");
      return new Uint8Array(await response.arrayBuffer());
    });
  const chat = bot.chatType("private");

  /** Ulanmagan yoki bloklangan odam hech qanday ma'lumot ololmaydi. */
  const linked =
    (handler: (telegram: Context, ctx: Ctx, locale: Locale) => Promise<unknown>) =>
    async (telegram: Context) => {
      const chatId = String(telegram.chat?.id);
      const user = await findLinkedUser(db, chatId);
      if (!user) {
        await telegram.reply(translatorFor(DEFAULT_LOCALE)("bot.notLinked"));
        return;
      }
      await handler(telegram, { db, actor: user.actor }, user.locale);
    };

  chat.command("start", async (telegram) => {
    const code = telegram.match.trim();
    const chatId = String(telegram.chat.id);
    const found = code ? await redeemLinkCode(db, code, chatId) : null;
    if (code && !found) {
      await telegram.reply(translatorFor(DEFAULT_LOCALE)("bot.badCode"));
      return;
    }
    await linked((reply, { actor }, locale) =>
      reply.reply(translatorFor(locale)("bot.welcome", { name: actor.name }), {
        reply_markup: menu(actor.role, locale, model !== null),
      }),
    )(telegram);
  });

  const report = linked(async (telegram, ctx, locale) => {
    if (!can(ctx.actor.role, "analytics.view")) {
      return telegram.reply(translatorFor(locale)("errors.forbidden"));
    }
    await telegram.replyWithChatAction("upload_photo");
    const { photo, text } = await composeReport(ctx, { locale, timeZone });
    return telegram.replyWithPhoto(photoOf(photo), { caption: text });
  });
  chat.command("hisobot", report);
  chat.hears(labels("report"), report);

  const tasks = linked(async (telegram, ctx, locale) => {
    const t = translatorFor(locale);
    const mine = (await listRequisitions(ctx)).filter(isWaitingFor(ctx.actor.role));
    if (mine.length === 0) return telegram.reply(t("bot.noTasks"));
    const lines = mine
      .slice(0, MAX_ROWS)
      .map((row) => `${row.number}  ${appUrl}${requisitionHref(row.id)}`);
    return telegram.reply([t("bot.tasks", { count: mine.length }), ...lines].join("\n"));
  });
  chat.command("vazifalar", tasks);
  chat.hears(labels("tasks"), tasks);

  const deliveries = linked(async (telegram, ctx, locale) => {
    const t = translatorFor(locale);
    const urgent = (await listOpenDeliveries(ctx, timeZone)).filter(
      (row) => row.deadline.tone !== "ok",
    );
    if (urgent.length === 0) return telegram.reply(t("bot.noDeliveries"));
    const lines = urgent.slice(0, MAX_ROWS).map((row) => {
      const { tone, daysLeft } = row.deadline;
      const state =
        tone === "late"
          ? t("deliveries.daysLate", { days: -daysLeft })
          : t("deliveries.daysLeft", { days: daysLeft });
      const mark = tone === "late" ? "🔴" : "🟡";
      return `${mark} ${row.number}, ${row.supplierName}, ${formatDay(row.promisedDate)}: ${state}\n${appUrl}${deliveryHref(row.id)}`;
    });
    return telegram.reply([t("bot.deliveries"), ...lines].join("\n"));
  });
  chat.command("yuklar", deliveries);
  chat.hears(labels("deliveries"), deliveries);

  chat.hears(
    labels("ask"),
    linked((telegram, _ctx, locale) =>
      telegram.reply(translatorFor(locale)(model ? "bot.askHint" : "errors.aiOff")),
    ),
  );

  chat.command(
    "til",
    linked(async (telegram, { actor }, current) => {
      const next = LOCALES.find((locale) => locale !== current) ?? current;
      await setChatLocale(db, String(telegram.chat?.id), next);
      await telegram.reply(translatorFor(next)("bot.localeChanged"), {
        reply_markup: menu(actor.role, next, model !== null),
      });
    }),
  );

  chat.command(
    "uzish",
    linked(async (telegram, _ctx, locale) => {
      await unlinkChat(db, String(telegram.chat?.id));
      await telegram.reply(translatorFor(locale)("bot.unlinked"), {
        reply_markup: { remove_keyboard: true },
      });
    }),
  );

  chat.on(
    "message:document",
    linked(async (telegram, ctx, locale) => {
      const t = translatorFor(locale);
      const document = telegram.message?.document;
      const name = document?.file_name ?? "";
      if (!document || !name.toLowerCase().endsWith(".xlsx") || tooBig(document.file_size)) {
        return telegram.reply(t("bot.fileHelp"));
      }
      try {
        const id = await createImport(ctx, { name, content: await download(document.file_id) });
        return telegram.reply(`${t("bot.fileReady")}\n${appUrl}${importHref(id)}`);
      } catch (error) {
        if (error instanceof AppError) return telegram.reply(t(`errors.${error.code}`));
        throw error;
      }
    }),
  );

  const talks = new Map<string, { messages: ChatMessage[]; at: number }>();

  async function answer(telegram: Context, ctx: Ctx, locale: Locale, question: string) {
    const typing = () => telegram.replyWithChatAction("typing").catch(() => {});
    void typing();
    const timer = setInterval(typing, TYPING_EVERY_MS);
    // Chat boshqa xodimga ötsa, oldingisining suhbati unga körinmasin.
    const key = `${telegram.chat?.id}:${ctx.actor.id}`;
    for (const [id, talk] of talks) if (Date.now() - talk.at > TALK_TTL_MS) talks.delete(id);
    const messages: ChatMessage[] = [
      ...(talks.get(key)?.messages ?? []),
      { role: "user", text: question },
    ];
    try {
      const text = await answerText(ctx, messages, { model, locale, timeZone });
      // Juft son: suhbat har doim savoldan boshlanadi, yangi savolga ham joy qoladi.
      const kept = [...messages, { role: "assistant" as const, text }].slice(2 - MAX_HISTORY);
      talks.set(key, { messages: kept, at: Date.now() });
      await telegram.reply(text.replaceAll("**", "").slice(0, MAX_TEXT));
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      await telegram.reply(translatorFor(locale)(`errors.${error.code}`));
    } finally {
      clearInterval(timer);
    }
  }

  chat.on(
    "message:text",
    linked(async (telegram, ctx, locale) => {
      const question = telegram.message?.text?.trim() ?? "";
      const t = translatorFor(locale);
      if (!model || question.startsWith("/")) return telegram.reply(t("bot.help"));
      if (question.length > MAX_QUESTION) return telegram.reply(t("bot.tooLong"));
      // Kutilmaydi: bir kishining savoli boshqalarning xabarini ushlab turmasin.
      const work = answer(telegram, ctx, locale, question).catch((error) =>
        console.error("Telegram bot xatosi:", describe(error)),
      );
      await testing.onBackground?.(work);
    }),
  );

  chat.on(
    "message",
    linked((telegram, _ctx, locale) => telegram.reply(translatorFor(locale)("bot.help"))),
  );

  // Bitta xabardagi xato butun botni töxtatmasligi kerak.
  bot.catch(({ error }) => console.error("Telegram bot xatosi:", describe(error)));
  return bot;
}

export async function publishCommands(bot: Bot): Promise<void> {
  for (const locale of LOCALES) {
    const t = translatorFor(locale);
    await bot.api.setMyCommands(
      [
        { command: "hisobot", description: t("bot.commandReport") },
        { command: "vazifalar", description: t("bot.commandTasks") },
        { command: "yuklar", description: t("bot.commandDeliveries") },
        { command: "til", description: t("bot.commandLocale") },
        { command: "uzish", description: t("bot.commandUnlink") },
      ],
      locale === DEFAULT_LOCALE ? {} : { language_code: locale },
    );
  }
}

/** Xato matnida token bölishi mumkin (sörov manzili), shuning uchun faqat qisqa tavsif yoziladi. */
function describe(error: unknown): string {
  if (error instanceof GrammyError) return error.description;
  return error instanceof Error ? error.name : "nomalum";
}

export function messageSender(bot: Bot): SendMessage {
  return async (chatId, { text, photo }: Outgoing) => {
    try {
      if (photo) await bot.api.sendPhoto(chatId, photoOf(photo), { caption: text });
      else await bot.api.sendMessage(chatId, text, { link_preview_options: { is_disabled: true } });
      return "sent";
    } catch (error) {
      console.error("Telegramga yuborilmadi:", describe(error));
      // 403: xodim botni bloklagan, qayta urinishdan foyda yöq.
      return error instanceof GrammyError && error.error_code === 403 ? "blocked" : "failed";
    }
  };
}
