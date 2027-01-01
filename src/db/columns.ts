import { integer, numeric, timestamp, uuid } from "drizzle-orm/pg-core";

export const id = () => uuid("id").defaultRandom().primaryKey();
export const quantity = (name: string) =>
  numeric(name, { precision: 14, scale: 3, mode: "number" });
export const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
export const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull();
/** Optimistik qulf: ikki kishi bir yozuvni bir vaqtda özgartirsa, ikkinchisi ogohlantiriladi. */
export const version = () => integer("version").default(1).notNull();
