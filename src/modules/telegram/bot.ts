import { Bot, type BotConfig, type Context, GrammyError } from "grammy";
import type { Database } from "@/db/client";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/locales";
import { formatDay } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { deliveryHref, listOpenDeliveries } from "@/modules/deliveries/service";
import { createImport, importHref } from "@/modules/excel/service";
import { MAX_WORKBOOK_BYTES } from "@/modules/excel/workbook";
import type { Ctx } from "@/modules/identity/context";
import { translatorFor } from "@/modules/notifications/render";
import { isWaitingFor, listRequisitions, requisitionHref } from "@/modules/requisitions/service";
import { findLinkedUser, redeemLinkCode, setChatLocale, unlinkChat } from "./links";
import type { SendMessage } from "./outbox";

interface BotOptions {
  token: string;
  db: Database;
  timeZone: string;
  appUrl: string;
  /** Testlarda Telegramga ulanmaslik uchun. */
  downloadFile?: (fileId: string) => Promise<Uint8Array>;
  botInfo?: BotConfig<Context>["botInfo"];
}

/** Telegram xabari 4096 belgidan oshmasligi kerak, shuning uchun röyxat qisqartiriladi. */
const MAX_ROWS = 15;

const tooBig = (size: number | undefined) => size === undefined || size > MAX_WORKBOOK_BYTES;

export function createBot({ token, db, timeZone, appUrl, ...testing }: BotOptions): Bot {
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
      reply.reply(translatorFor(locale)("bot.welcome", { name: actor.name })),
    )(telegram);
  });

  chat.command(
    "vazifalar",
    linked(async (telegram, ctx, locale) => {
      const t = translatorFor(locale);
      const mine = (await listRequisitions(ctx)).filter(isWaitingFor(ctx.actor.role));
      if (mine.length === 0) return telegram.reply(t("bot.noTasks"));
      const lines = mine
        .slice(0, MAX_ROWS)
        .map((row) => `${row.number}  ${appUrl}${requisitionHref(row.id)}`);
      return telegram.reply([t("bot.tasks", { count: mine.length }), ...lines].join("\n"));
    }),
  );

  chat.command(
    "yuklar",
    linked(async (telegram, ctx, locale) => {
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
    }),
  );

  chat.command(
    "til",
    linked(async (telegram, _ctx, current) => {
      const next = LOCALES.find((locale) => locale !== current) ?? current;
      await setChatLocale(db, String(telegram.chat?.id), next);
      await telegram.reply(translatorFor(next)("bot.localeChanged"));
    }),
  );

  chat.command(
    "uzish",
    linked(async (telegram, _ctx, locale) => {
      await unlinkChat(db, String(telegram.chat?.id));
      await telegram.reply(translatorFor(locale)("bot.unlinked"));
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
  return async (chatId, text) => {
    try {
      await bot.api.sendMessage(chatId, text, { link_preview_options: { is_disabled: true } });
      return "sent";
    } catch (error) {
      console.error("Telegramga yuborilmadi:", describe(error));
      // 403: xodim botni bloklagan, qayta urinishdan foyda yöq.
      return error instanceof GrammyError && error.error_code === 403 ? "blocked" : "failed";
    }
  };
}
