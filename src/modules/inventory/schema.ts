import { sql } from "drizzle-orm";
import { check, index, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, quantity, updatedAt } from "@/db/columns";
import { items } from "@/modules/catalog/schema";
import { users } from "@/modules/identity/schema";
import { orders } from "@/modules/orders/schema";

export const MOVEMENT_KINDS = ["receipt", "issue", "adjustment"] as const;
export const movementKindEnum = pgEnum("movement_kind", MOVEMENT_KINDS);

/** Joriy qoldiq. Faqat `applyMovement` özgartiradi va har doim stock_movements yiğindisiga teng. */
export const stockLevels = pgTable(
  "stock_levels",
  {
    itemId: uuid("item_id")
      .primaryKey()
      .references(() => items.id),
    onHand: quantity("on_hand").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [check("stock_non_negative", sql`${t.onHand} >= 0`)],
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: id(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    kind: movementKindEnum("kind").notNull(),
    /** Musbat: kirim, manfiy: chiqim. */
    change: quantity("change").notNull(),
    orderId: uuid("order_id").references(() => orders.id),
    note: text("note"),
    actorId: text("actor_id")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("stock_movements_item_idx").on(t.itemId, t.createdAt)],
);
