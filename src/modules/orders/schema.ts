import { date, index, integer, pgEnum, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, quantity, updatedAt } from "@/db/columns";
import { items, products } from "@/modules/catalog/schema";

export const ORDER_STATUSES = ["open", "completed", "cancelled"] as const;
export const orderStatusEnum = pgEnum("order_status", ORDER_STATUSES);

export const orders = pgTable("orders", {
  id: id(),
  number: text("number").notNull().unique(),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id),
  quantity: integer("quantity").notNull(),
  customer: text("customer").notNull(),
  dueDate: date("due_date").notNull(),
  status: orderStatusEnum("status").default("open").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Buyurtma ochilgan paytdagi BOM nusxasi: keyin BOM özgarsa ham eski buyurtma buzilmaydi. */
export const orderRequirements = pgTable(
  "order_requirements",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    required: quantity("required").notNull(),
    issued: quantity("issued").notNull().default(0),
  },
  (t) => [
    unique("order_req_order_item_uq").on(t.orderId, t.itemId),
    index("order_req_item_idx").on(t.itemId),
  ],
);
