import { sql } from "drizzle-orm";
import { boolean, check, integer, pgTable } from "drizzle-orm/pg-core";

/** Bitta qatorli jadval. */
export const settings = pgTable(
  "settings",
  {
    id: boolean("id").primaryKey().default(true),
    /** Muddatga shuncha kun yoki kamroq qolsa sariq. */
    warnDays: integer("warn_days").default(3).notNull(),
    /** Zayavka bir bosqichda shuncha kundan köp tursa "tiqilib qolgan". */
    stuckDays: integer("stuck_days").default(3).notNull(),
  },
  (t) => [check("settings_single_row", sql`${t.id}`)],
);
