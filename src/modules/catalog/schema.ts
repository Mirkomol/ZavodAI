import { boolean, index, pgEnum, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, quantity, updatedAt, version } from "@/db/columns";
import { suppliers } from "@/modules/suppliers/schema";
import { UNITS } from "./units";

export const unitEnum = pgEnum("unit", UNITS);

/** Detal, zapchast yoki material. */
export const items = pgTable(
  "items",
  {
    id: id(),
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    unit: unitEnum("unit").notNull(),
    minStock: quantity("min_stock").notNull().default(0),
    /** Nostandart detal: konstruktor chizmasi bölmasa bosqichdan ötmaydi. */
    needsDrawing: boolean("needs_drawing").default(false).notNull(),
    defaultSupplierId: uuid("default_supplier_id").references(() => suppliers.id),
    /** SAP material raqami. Keyingi integratsiya shu kod orqali boğlanadi. */
    sapCode: text("sap_code").unique(),
    version: version(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("items_category_idx").on(t.category)],
);

/** Zavod ishlab chiqaradigan tayyor mahsulot (masalan, lift modeli). */
export const products = pgTable("products", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** BOM: bitta mahsulot uchun kerakli detallar. */
export const bomLines = pgTable(
  "bom_lines",
  {
    id: id(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    quantity: quantity("quantity").notNull(),
  },
  (t) => [unique("bom_product_item_uq").on(t.productId, t.itemId)],
);
