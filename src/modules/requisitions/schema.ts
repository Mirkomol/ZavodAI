import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, quantity, updatedAt, version } from "@/db/columns";
import { items } from "@/modules/catalog/schema";
import { users } from "@/modules/identity/schema";
import { orders } from "@/modules/orders/schema";
import { suppliers } from "@/modules/suppliers/schema";
import { CURRENCIES } from "./currencies";
import { STAGES } from "./domain/workflow";

export const SOURCES = ["order", "minStock", "manual"] as const;
export const stageEnum = pgEnum("requisition_stage", STAGES);
export const sourceEnum = pgEnum("requisition_source", SOURCES);
export const currencyEnum = pgEnum("currency", CURRENCIES);

export const requisitions = pgTable(
  "requisitions",
  {
    id: id(),
    sequence: integer("sequence").generatedAlwaysAsIdentity().unique(),
    stage: stageEnum("stage").default("draft").notNull(),
    source: sourceEnum("source").notNull(),
    orderId: uuid("order_id").references(() => orders.id),
    note: text("note"),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    stageEnteredAt: timestamp("stage_entered_at", { withTimezone: true }).defaultNow().notNull(),
    version: version(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("requisitions_stage_idx").on(t.stage),
    index("requisitions_order_idx").on(t.orderId),
  ],
);

export const requisitionLines = pgTable(
  "requisition_lines",
  {
    id: id(),
    requisitionId: uuid("requisition_id")
      .notNull()
      .references(() => requisitions.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id),
    quantity: quantity("quantity").notNull(),
    directorQuantity: quantity("director_quantity"),
    received: quantity("received").notNull().default(0),
    /** Yetkazib beruvchi bera olmagan va endi kutilmaydigan miqdor. */
    writtenOff: quantity("written_off").notNull().default(0),
    note: text("note"),
    supplierId: uuid("supplier_id").references(() => suppliers.id),
    unitPrice: numeric("unit_price", { precision: 16, scale: 2, mode: "number" }),
    currency: currencyEnum("currency"),
    leadTimeDays: integer("lead_time_days"),
  },
  (t) => [
    // Bitta zayavkada detal takrorlanmaydi: "ikki marta yozib yuborish" xatosi bazada yopilgan.
    unique("requisition_line_item_uq").on(t.requisitionId, t.itemId),
    index("requisition_lines_item_idx").on(t.itemId),
    check("requisition_line_quantity_positive", sql`${t.quantity} > 0`),
    check(
      "requisition_line_not_over_received",
      sql`${t.received} + ${t.writtenOff} <= ${t.quantity}`,
    ),
  ],
);

/** Zayavka bosqichlari tarixi: kim, qachon, qayerdan qayerga va nima sababdan. */
export const requisitionEvents = pgTable(
  "requisition_events",
  {
    id: id(),
    requisitionId: uuid("requisition_id")
      .notNull()
      .references(() => requisitions.id, { onDelete: "cascade" }),
    fromStage: stageEnum("from_stage"),
    toStage: stageEnum("to_stage").notNull(),
    reason: text("reason"),
    actorId: text("actor_id")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("requisition_events_req_idx").on(t.requisitionId, t.createdAt)],
);

export const drawings = pgTable(
  "drawings",
  {
    id: id(),
    lineId: uuid("line_id")
      .notNull()
      .references(() => requisitionLines.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    size: integer("size").notNull(),
    storageKey: text("storage_key").notNull().unique(),
    uploadedBy: text("uploaded_by")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("drawings_line_idx").on(t.lineId)],
);
