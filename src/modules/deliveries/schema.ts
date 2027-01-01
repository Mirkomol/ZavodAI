import { boolean, date, index, integer, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt, version } from "@/db/columns";
import { users } from "@/modules/identity/schema";
import { requisitionLines, requisitions } from "@/modules/requisitions/schema";
import { suppliers } from "@/modules/suppliers/schema";
import { DELIVERY_STAGES } from "./domain/status";

export const deliveryStageEnum = pgEnum("delivery_stage", DELIVERY_STAGES);
export const DELIVERY_EVENT_KINDS = ["stage", "forecast", "receipt", "writeOff"] as const;
export const deliveryEventEnum = pgEnum("delivery_event", DELIVERY_EVENT_KINDS);

/** Bitta tölangan zayavkaning bitta yetkazib beruvchidan keladigan yuki. */
export const deliveries = pgTable(
  "deliveries",
  {
    id: id(),
    sequence: integer("sequence").generatedAlwaysAsIdentity().unique(),
    requisitionId: uuid("requisition_id")
      .notNull()
      .references(() => requisitions.id),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    isImport: boolean("is_import").notNull(),
    stage: deliveryStageEnum("stage").default("production").notNull(),
    paidOn: date("paid_on").notNull(),
    promisedDate: date("promised_date").notNull(),
    expectedDate: date("expected_date").notNull(),
    receivedOn: date("received_on"),
    version: version(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("deliveries_stage_idx").on(t.stage, t.promisedDate),
    index("deliveries_requisition_idx").on(t.requisitionId),
    index("deliveries_supplier_idx").on(t.supplierId),
  ],
);

export const deliveryLines = pgTable("delivery_lines", {
  /** Har zayavka qatori aynan bitta yetkazishga tegishli. */
  requisitionLineId: uuid("requisition_line_id")
    .primaryKey()
    .references(() => requisitionLines.id),
  deliveryId: uuid("delivery_id")
    .notNull()
    .references(() => deliveries.id),
});

export const deliveryEvents = pgTable(
  "delivery_events",
  {
    id: id(),
    deliveryId: uuid("delivery_id")
      .notNull()
      .references(() => deliveries.id),
    kind: deliveryEventEnum("kind").notNull(),
    stage: deliveryStageEnum("stage"),
    date: date("date"),
    note: text("note"),
    actorId: text("actor_id")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("delivery_events_delivery_idx").on(t.deliveryId, t.createdAt)],
);
