import { boolean, integer, pgTable, text } from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "@/db/columns";

export const suppliers = pgTable("suppliers", {
  id: id(),
  name: text("name").notNull().unique(),
  /** ISO 3166-1 alpha-2. UZ bölmasa import hisoblanadi va bojxona bosqichi qöshiladi. */
  country: text("country").notNull(),
  contact: text("contact"),
  leadTimeDays: integer("lead_time_days").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
