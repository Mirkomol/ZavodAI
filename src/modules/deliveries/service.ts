import { asc, desc, eq, isNotNull, isNull, type SQL, sql } from "drizzle-orm";
import { z } from "zod";
import { daysBetween, todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { nonNegativeQuantity, optionalText, roundQuantity } from "@/lib/quantity";
import { recordAudit } from "@/modules/audit/service";
import { items } from "@/modules/catalog/schema";
import { type Ctx, requirePermission } from "@/modules/identity/context";
import { users } from "@/modules/identity/schema";
import { applyMovement } from "@/modules/inventory/service";
import { DELIVERY_ALERTS } from "@/modules/notifications/domain/kinds";
import { notify, resolveNotifications } from "@/modules/notifications/service";
import { orders } from "@/modules/orders/schema";
import { requisitionNumber } from "@/modules/requisitions/domain/workflow";
import { requisitionLines, requisitions } from "@/modules/requisitions/schema";
import { completeIfReceived } from "@/modules/requisitions/service";
import { getSettings } from "@/modules/settings/service";
import { suppliers } from "@/modules/suppliers/schema";
import { DELIVERY_STAGES, deadline, deliveryNumber, deliveryPath } from "./domain/status";
import { deliveries, deliveryEvents, deliveryLines } from "./schema";

/* ------------------------------- Öqish ------------------------------- */

async function queryDeliveries(ctx: Ctx, timeZone: string, condition: SQL | undefined) {
  requirePermission(ctx, "deliveries.view");
  const [rows, { warnDays }] = await Promise.all([
    ctx.db
      .select({
        id: deliveries.id,
        sequence: deliveries.sequence,
        stage: deliveries.stage,
        isImport: deliveries.isImport,
        paidOn: deliveries.paidOn,
        promisedDate: deliveries.promisedDate,
        expectedDate: deliveries.expectedDate,
        receivedOn: deliveries.receivedOn,
        version: deliveries.version,
        supplierId: suppliers.id,
        supplierName: suppliers.name,
        requisitionId: requisitions.id,
        requisitionSequence: requisitions.sequence,
        orderId: orders.id,
        orderNumber: orders.number,
        orderDueDate: orders.dueDate,
      })
      .from(deliveries)
      .innerJoin(suppliers, eq(suppliers.id, deliveries.supplierId))
      .innerJoin(requisitions, eq(requisitions.id, deliveries.requisitionId))
      .leftJoin(orders, eq(orders.id, requisitions.orderId))
      .where(condition)
      .orderBy(asc(deliveries.promisedDate), asc(deliveries.sequence)),
    getSettings(ctx),
  ]);
  const today = todayIn(timeZone);
  return rows.map(({ sequence, requisitionSequence, ...row }) => ({
    ...row,
    number: deliveryNumber(sequence),
    requisitionNumber: requisitionNumber(requisitionSequence),
    deadline: deadline(row, today, warnDays),
  }));
}

export type DeliveryRow = Awaited<ReturnType<typeof queryDeliveries>>[number];

/** Yöldagi yuklar, eng shoshilinchi birinchi. */
export const listOpenDeliveries = (ctx: Ctx, timeZone: string) =>
  queryDeliveries(ctx, timeZone, isNull(deliveries.receivedOn));

export const listReceivedDeliveries = (ctx: Ctx, timeZone: string) =>
  queryDeliveries(ctx, timeZone, isNotNull(deliveries.receivedOn));

const selectLines = (ctx: Ctx, deliveryId: string) =>
  ctx.db
    .select({
      id: requisitionLines.id,
      itemId: items.id,
      code: items.code,
      name: items.name,
      unit: items.unit,
      quantity: requisitionLines.quantity,
      received: requisitionLines.received,
      writtenOff: requisitionLines.writtenOff,
    })
    .from(deliveryLines)
    .innerJoin(requisitionLines, eq(requisitionLines.id, deliveryLines.requisitionLineId))
    .innerJoin(items, eq(items.id, requisitionLines.itemId))
    .where(eq(deliveryLines.deliveryId, deliveryId))
    .orderBy(asc(items.code));

export async function getDelivery(ctx: Ctx, id: string, timeZone: string) {
  const [delivery] = await queryDeliveries(ctx, timeZone, eq(deliveries.id, id));
  if (!delivery) throw new AppError("notFound");
  const [lines, events] = await Promise.all([
    selectLines(ctx, id),
    ctx.db
      .select({
        id: deliveryEvents.id,
        kind: deliveryEvents.kind,
        stage: deliveryEvents.stage,
        date: deliveryEvents.date,
        note: deliveryEvents.note,
        actorName: users.name,
        at: deliveryEvents.createdAt,
      })
      .from(deliveryEvents)
      .innerJoin(users, eq(users.id, deliveryEvents.actorId))
      .where(eq(deliveryEvents.deliveryId, id))
      .orderBy(desc(deliveryEvents.createdAt)),
  ]);
  return { ...delivery, lines, events };
}

/* ----------------------------- Özgartirish ----------------------------- */

export const deliveryHref = (id: string) => `/deliveries/${id}`;

const versioned = z.object({ id: z.uuid(), version: z.coerce.number().int().positive() });

async function lockDelivery(ctx: Ctx, input: z.infer<typeof versioned>) {
  const [row] = await ctx.db
    .select()
    .from(deliveries)
    .where(eq(deliveries.id, input.id))
    .for("update");
  if (!row) throw new AppError("notFound");
  if (row.version !== input.version) throw new AppError("conflict");
  if (row.receivedOn) throw new AppError("invalidTransition");
  return row;
}

const bumpVersion = { version: sql`${deliveries.version} + 1` };

export const stageInput = versioned.extend({
  stage: z.enum(DELIVERY_STAGES).exclude(["received"]),
  date: z.iso.date(),
});

/** Yöl bosqichini yangilash. Xato bosilgan bölsa orqaga ham qaytariladi, tarixda ikkalasi qoladi. */
export async function setDeliveryStage(ctx: Ctx, raw: z.input<typeof stageInput>) {
  requirePermission(ctx, "deliveries.track");
  const input = stageInput.parse(raw);
  await ctx.db.transaction(async (tx) => {
    const txCtx = { ...ctx, db: tx };
    const row = await lockDelivery(txCtx, input);
    if (row.stage === input.stage || !deliveryPath(row.isImport).includes(input.stage)) {
      throw new AppError("invalidTransition");
    }
    await tx
      .update(deliveries)
      .set({ stage: input.stage, ...bumpVersion })
      .where(eq(deliveries.id, row.id));
    await tx.insert(deliveryEvents).values({
      deliveryId: row.id,
      kind: "stage",
      stage: input.stage,
      date: input.date,
      actorId: ctx.actor.id,
    });
    await recordAudit(txCtx, {
      action: "delivery.stage",
      entity: "delivery",
      entityId: row.id,
      details: { from: row.stage, to: input.stage },
    });
  });
}

export const forecastInput = versioned.extend({
  expectedDate: z.iso.date(),
  note: z.string().trim().min(3).max(500),
});

/** Kutilayotgan sanani özgartirish. Va'da qilingan sana özgarmaydi, sabab majburiy. */
export async function setForecast(ctx: Ctx, raw: z.input<typeof forecastInput>) {
  requirePermission(ctx, "deliveries.track");
  const input = forecastInput.parse(raw);
  await ctx.db.transaction(async (tx) => {
    const txCtx = { ...ctx, db: tx };
    const row = await lockDelivery(txCtx, input);
    await tx
      .update(deliveries)
      .set({ expectedDate: input.expectedDate, ...bumpVersion })
      .where(eq(deliveries.id, row.id));
    await tx.insert(deliveryEvents).values({
      deliveryId: row.id,
      kind: "forecast",
      date: input.expectedDate,
      note: input.note,
      actorId: ctx.actor.id,
    });
    await recordAudit(txCtx, {
      action: "delivery.forecast",
      entity: "delivery",
      entityId: row.id,
      details: { from: row.expectedDate, to: input.expectedDate, note: input.note },
    });
    if (daysBetween(row.promisedDate, input.expectedDate) > 0) {
      await notify(
        tx,
        { permissions: ["requisitions.approveDirector", "orders.manage"], except: ctx.actor.id },
        {
          kind: "deliverySlipped",
          href: deliveryHref(row.id),
          params: {
            number: deliveryNumber(row.sequence),
            date: input.expectedDate,
            reason: input.note,
          },
        },
      );
    }
  });
}

/** Hamma qator yopilgan bölsa yetkazishni va kerak bölsa zayavkani yakunlaydi. */
async function closeIfDone(ctx: Ctx, delivery: { id: string; requisitionId: string }, on: string) {
  const lines = await selectLines(ctx, delivery.id);
  const done = lines.every(
    (line) => roundQuantity(line.received + line.writtenOff) >= line.quantity,
  );
  await ctx.db
    .update(deliveries)
    .set({ ...bumpVersion, ...(done ? { stage: "received" as const, receivedOn: on } : {}) })
    .where(eq(deliveries.id, delivery.id));
  if (!done) return;
  await resolveNotifications(ctx.db, deliveryHref(delivery.id), DELIVERY_ALERTS);
  await completeIfReceived(ctx, delivery.requisitionId);
}

export const receiveInput = versioned.extend({
  note: optionalText(500),
  lines: z
    .array(z.object({ lineId: z.uuid(), quantity: nonNegativeQuantity }))
    .max(1000)
    .refine((lines) => lines.some((line) => line.quantity > 0)),
});

/** Skladga qabul qilish. Qisman kelgan bölsa qolgani kutilishda davom etadi. */
export async function receiveDelivery(
  ctx: Ctx,
  raw: z.input<typeof receiveInput>,
  timeZone: string,
) {
  requirePermission(ctx, "deliveries.receive");
  const input = receiveInput.parse(raw);
  await ctx.db.transaction(async (tx) => {
    const txCtx = { ...ctx, db: tx };
    const row = await lockDelivery(txCtx, input);
    const open = new Map((await selectLines(txCtx, row.id)).map((line) => [line.id, line]));
    const accepted: { code: string; quantity: number }[] = [];
    const today = todayIn(timeZone);

    // Barqaror tartib: bir vaqtdagi qabullar sklad qatorlarini bir xil ketma-ketlikda qulflaydi.
    for (const { lineId, quantity } of input.lines.toSorted((a, b) =>
      a.lineId.localeCompare(b.lineId),
    )) {
      if (quantity === 0) continue;
      const line = open.get(lineId);
      if (!line) throw new AppError("notFound");
      const received = roundQuantity(line.received + quantity);
      if (received + line.writtenOff > line.quantity) throw new AppError("overReceipt");
      line.received = received;
      await tx.update(requisitionLines).set({ received }).where(eq(requisitionLines.id, lineId));
      await applyMovement(txCtx, {
        itemId: line.itemId,
        kind: "receipt",
        change: quantity,
        note: deliveryNumber(row.sequence),
      });
      accepted.push({ code: line.code, quantity });
    }
    await tx.insert(deliveryEvents).values({
      deliveryId: row.id,
      kind: "receipt",
      date: today,
      note: [accepted.map((line) => `${line.code}: ${line.quantity}`).join(", "), input.note]
        .filter(Boolean)
        .join(". "),
      actorId: ctx.actor.id,
    });
    await recordAudit(txCtx, {
      action: "delivery.received",
      entity: "delivery",
      entityId: row.id,
      details: { lines: accepted },
    });
    await closeIfDone(txCtx, row, today);
  });
}

export const writeOffInput = versioned.extend({ note: z.string().trim().min(3).max(500) });

/** Yetkazib beruvchi qolganini bera olmasa: qoldiq kutilmaydi va detal yana "yetishmayapti" böladi. */
export async function writeOffRemainder(
  ctx: Ctx,
  raw: z.input<typeof writeOffInput>,
  timeZone: string,
) {
  requirePermission(ctx, "deliveries.track");
  const input = writeOffInput.parse(raw);
  await ctx.db.transaction(async (tx) => {
    const txCtx = { ...ctx, db: tx };
    const row = await lockDelivery(txCtx, input);
    const today = todayIn(timeZone);
    for (const line of await selectLines(txCtx, row.id)) {
      const remaining = roundQuantity(line.quantity - line.received - line.writtenOff);
      if (remaining <= 0) continue;
      await tx
        .update(requisitionLines)
        .set({ writtenOff: roundQuantity(line.writtenOff + remaining) })
        .where(eq(requisitionLines.id, line.id));
    }
    await tx.insert(deliveryEvents).values({
      deliveryId: row.id,
      kind: "writeOff",
      date: today,
      note: input.note,
      actorId: ctx.actor.id,
    });
    await recordAudit(txCtx, {
      action: "delivery.writtenOff",
      entity: "delivery",
      entityId: row.id,
      details: { note: input.note },
    });
    await closeIfDone(txCtx, row, today);
  });
}
