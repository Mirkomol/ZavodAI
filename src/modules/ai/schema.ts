import { date, index, jsonb, pgEnum, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "@/db/columns";
import type { Locale } from "@/i18n/locales";
import { users } from "@/modules/identity/schema";
import type { ReportFacts } from "./facts";
import type { Note } from "./notes";

export const REPORT_KINDS = ["daily", "weekly"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
export const reportKindEnum = pgEnum("ai_report_kind", REPORT_KINDS);

export const aiReports = pgTable(
  "ai_reports",
  {
    id: id(),
    kind: reportKindEnum("kind").notNull(),
    day: date("day").notNull(),
    /** Kod hisoblagan raqamlar. Hisobot AI'siz ham shu bilan töliq. */
    facts: jsonb("facts").$type<ReportFacts>().notNull(),
    /** Hujjat raqami → sahifa. Havolani kod qöyadi, model emas. */
    links: jsonb("links").$type<Record<string, string>>().notNull(),
    note: jsonb("note").$type<Record<Locale, Note>>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("ai_reports_kind_day_uq").on(t.kind, t.day)],
);

/** Bir xil ma'lumotga bir marta izoh olinadi: tekin limit bekorga ketmaydi. */
export const aiNotes = pgTable("ai_notes", {
  key: text("key").primaryKey(),
  note: jsonb("note").$type<Note>().notNull(),
  createdAt: createdAt(),
});

/** Kim qancha sörov yuborgani: bitta xodim umumiy limitni tugatib qöymasligi uchun. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("ai_usage_user_idx").on(t.userId, t.createdAt)],
);
