import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createdAt, id } from "@/db/columns";
import { LOCALES } from "@/i18n/locales";
import { users } from "@/modules/identity/schema";
import { NOTIFICATION_KINDS, type NotificationParams } from "./domain/kinds";

export const notificationKindEnum = pgEnum("notification_kind", NOTIFICATION_KINDS);
export const localeEnum = pgEnum("locale", LOCALES);

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: userId(),
    kind: notificationKindEnum("kind").notNull(),
    /** Xabar qaysi sahifaga olib boradi, masalan /requisitions/<id>. */
    href: text("href").notNull(),
    params: jsonb("params").$type<NotificationParams>().notNull(),
    /** Takror tekshiruvda ayni xabar ikkinchi marta chiqmasligi uchun. */
    dedupeKey: text("dedupe_key"),
    createdAt: createdAt(),
    readAt: timestamp("read_at", { withTimezone: true }),
    /** Telegramga yuborish navbati: vaqti kelsa yuboriladi, null bölsa yuborilmaydi. */
    telegramNextAt: timestamp("telegram_next_at", { withTimezone: true }),
    telegramAttempts: integer("telegram_attempts").notNull().default(0),
  },
  (t) => [
    uniqueIndex("notifications_dedupe_uq").on(t.userId, t.dedupeKey),
    index("notifications_user_idx").on(t.userId, t.createdAt),
    index("notifications_href_idx").on(t.href),
    index("notifications_telegram_idx")
      .on(t.telegramNextAt)
      .where(sql`${t.telegramNextAt} is not null`),
  ],
);

export const telegramLinks = pgTable("telegram_links", {
  userId: userId().primaryKey(),
  chatId: text("chat_id").notNull().unique(),
  locale: localeEnum("locale").notNull(),
  linkedAt: createdAt(),
});

/** Bir martalik ulash kodi. Bazada faqat xeshi turadi. */
export const telegramCodes = pgTable("telegram_codes", {
  userId: userId().primaryKey(),
  codeHash: text("code_hash").notNull().unique(),
  locale: localeEnum("locale").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
