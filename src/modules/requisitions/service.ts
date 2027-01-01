import { and, asc, count, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { daysBetween, todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { formNumber, optionalText, positiveQuantity, roundQuantity } from "@/lib/quantity";
import { recordAudit } from "@/modules/audit/service";
import { items } from "@/modules/catalog/schema";
import { openDeliveries } from "@/modules/deliveries/create";
import { deleteFile, readStoredFile, saveFile } from "@/modules/files/storage";
import { type Ctx, requirePermission } from "@/modules/identity/context";
import { can, type Role } from "@/modules/identity/roles";
import { users } from "@/modules/identity/schema";
import { replenishment } from "@/modules/inventory/domain/planning";
import { listStock } from "@/modules/inventory/service";
import { REQUISITION_TODO } from "@/modules/notifications/domain/kinds";
import { notify, resolveNotifications } from "@/modules/notifications/service";
import { orders } from "@/modules/orders/schema";
import { getOrder } from "@/modules/orders/service";
import { suppliers } from "@/modules/suppliers/schema";
import { CURRENCIES } from "./currencies";
import {
  canCancel,
  canEdit,
  isWorkStage,
  type LineField,
  nextStage,
  requisitionNumber,
  returnTargets,
  STAGES,
  type Stage,
  stageBlocker,
  stagePermission,
} from "./domain/workflow";
import { drawings, requisitionEvents, requisitionLines, requisitions } from "./schema";

const idInput = z.uuid();
const versioned = z.object({ id: idInput, version: z.coerce.number().int().positive() });

/* ------------------------------- Öqish ------------------------------- */

export async function listRequisitions(ctx: Ctx, filter: { stages?: Stage[] } = {}) {
  requirePermission(ctx, "requisitions.view");
  const rows = await ctx.db
    .select({
      id: requisitions.id,
      sequence: requisitions.sequence,
      stage: requisitions.stage,
      source: requisitions.source,
      orderNumber: orders.number,
      note: requisitions.note,
      createdByName: users.name,
      stageEnteredAt: requisitions.stageEnteredAt,
      createdAt: requisitions.createdAt,
      lineCount: count(requisitionLines.id),
    })
    .from(requisitions)
    .innerJoin(users, eq(users.id, requisitions.createdBy))
    .leftJoin(orders, eq(orders.id, requisitions.orderId))
    .leftJoin(requisitionLines, eq(requisitionLines.requisitionId, requisitions.id))
    .where(
      filter.stages
        ? inArray(requisitions.stage, filter.stages)
        : notInArray(requisitions.stage, ["completed", "cancelled"]),
    )
    .groupBy(requisitions.id, orders.number, users.name)
    .orderBy(asc(requisitions.stageEnteredAt));
  return rows.map((row) => ({ ...row, number: requisitionNumber(row.sequence) }));
}

export type RequisitionRow = Awaited<ReturnType<typeof listRequisitions>>[number];

/** Zayavka hozir shu roldagi xodimning qarorini kutyaptimi. */
export const isWaitingFor = (role: Role) => (row: { stage: Stage }) => {
  const permission = stagePermission(row.stage);
  return permission !== null && can(role, permission);
};

async function loadLines(ctx: Ctx, requisitionId: string) {
  const files = await ctx.db
    .select({ id: drawings.id, lineId: drawings.lineId, fileName: drawings.fileName })
    .from(drawings)
    .innerJoin(requisitionLines, eq(requisitionLines.id, drawings.lineId))
    .where(eq(requisitionLines.requisitionId, requisitionId))
    .orderBy(asc(drawings.createdAt));
  const lines = await ctx.db
    .select({
      id: requisitionLines.id,
      itemId: items.id,
      code: items.code,
      name: items.name,
      unit: items.unit,
      needsDrawing: items.needsDrawing,
      defaultSupplierId: items.defaultSupplierId,
      quantity: requisitionLines.quantity,
      directorQuantity: requisitionLines.directorQuantity,
      received: requisitionLines.received,
      writtenOff: requisitionLines.writtenOff,
      note: requisitionLines.note,
      supplierId: requisitionLines.supplierId,
      supplierName: suppliers.name,
      unitPrice: requisitionLines.unitPrice,
      currency: requisitionLines.currency,
      leadTimeDays: requisitionLines.leadTimeDays,
    })
    .from(requisitionLines)
    .innerJoin(items, eq(items.id, requisitionLines.itemId))
    .leftJoin(suppliers, eq(suppliers.id, requisitionLines.supplierId))
    .where(eq(requisitionLines.requisitionId, requisitionId))
    .orderBy(asc(items.code));
  return lines.map((line) => {
    const lineFiles = files.filter((file) => file.lineId === line.id);
    return { ...line, drawings: lineFiles, drawingCount: lineFiles.length };
  });
}

export async function getRequisition(ctx: Ctx, id: string) {
  requirePermission(ctx, "requisitions.view");
  const [row] = await ctx.db
    .select({
      id: requisitions.id,
      sequence: requisitions.sequence,
      stage: requisitions.stage,
      source: requisitions.source,
      orderId: requisitions.orderId,
      orderNumber: orders.number,
      note: requisitions.note,
      createdByName: users.name,
      stageEnteredAt: requisitions.stageEnteredAt,
      createdAt: requisitions.createdAt,
      version: requisitions.version,
    })
    .from(requisitions)
    .innerJoin(users, eq(users.id, requisitions.createdBy))
    .leftJoin(orders, eq(orders.id, requisitions.orderId))
    .where(eq(requisitions.id, id));
  if (!row) throw new AppError("notFound");

  const [lines, events] = await Promise.all([
    loadLines(ctx, id),
    ctx.db
      .select({
        id: requisitionEvents.id,
        fromStage: requisitionEvents.fromStage,
        toStage: requisitionEvents.toStage,
        reason: requisitionEvents.reason,
        actorName: users.name,
        at: requisitionEvents.createdAt,
      })
      .from(requisitionEvents)
      .innerJoin(users, eq(users.id, requisitionEvents.actorId))
      .where(eq(requisitionEvents.requisitionId, id))
      .orderBy(desc(requisitionEvents.createdAt)),
  ]);
  const showPrices = can(ctx.actor.role, "prices.view");
  return {
    ...row,
    number: requisitionNumber(row.sequence),
    lines: showPrices ? lines : lines.map((line) => ({ ...line, unitPrice: null, currency: null })),
    events,
  };
}

export type RequisitionDetail = Awaited<ReturnType<typeof getRequisition>>;
export type RequisitionLine = RequisitionDetail["lines"][number];

/* ------------------------------- Ochish ------------------------------- */

async function insertRequisition(
  ctx: Ctx,
  values: Pick<typeof requisitions.$inferInsert, "source" | "orderId" | "note">,
  lines: { itemId: string; quantity: number }[],
): Promise<string> {
  const [row] = await ctx.db
    .insert(requisitions)
    .values({ ...values, createdBy: ctx.actor.id })
    .returning({ id: requisitions.id });
  if (!row) throw new AppError("unexpected");
  if (lines.length > 0) {
    await ctx.db
      .insert(requisitionLines)
      .values(lines.map((line) => ({ ...line, requisitionId: row.id })));
  }
  await ctx.db
    .insert(requisitionEvents)
    .values({ requisitionId: row.id, toStage: "draft", actorId: ctx.actor.id });
  await recordAudit(ctx, {
    action: "requisition.created",
    entity: "requisition",
    entityId: row.id,
    details: { source: values.source, lines: lines.length },
  });
  return row.id;
}

/** Yetishmovchilik hisobi va zayavka ochish bitta navbatda yuradi: ikki kishi bir vaqtda bossa ham takror chiqmaydi. */
function planningTransaction<T>(ctx: Ctx, work: (txCtx: Ctx) => Promise<T>): Promise<T> {
  return ctx.db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('zavod.planning'))`);
    return work({ ...ctx, db: tx });
  });
}

/** Buyurtmaga yetmayotgan hamma detal uchun zayavka loyihasi. */
export async function createFromOrder(ctx: Ctx, orderId: string): Promise<string> {
  requirePermission(ctx, "requisitions.create");
  return planningTransaction(ctx, async (txCtx) => {
    const order = await getOrder(txCtx, idInput.parse(orderId));
    const lines = order.lines
      .filter((line) => line.shortage > 0)
      .map((line) => ({ itemId: line.itemId, quantity: line.shortage }));
    if (lines.length === 0) throw new AppError("nothingToOrder");
    return insertRequisition(txCtx, { source: "order", orderId: order.id }, lines);
  });
}

export async function listReplenishment(ctx: Ctx) {
  const stock = await listStock(ctx);
  return stock
    .map((row) => ({ ...row, suggested: replenishment(row) }))
    .filter((row) => row.suggested > 0);
}

/** Minimal qoldiqdan kamaygan hamma detal uchun zayavka loyihasi. */
export async function createReplenishment(ctx: Ctx): Promise<string> {
  requirePermission(ctx, "requisitions.create");
  return planningTransaction(ctx, async (txCtx) => {
    const lines = (await listReplenishment(txCtx)).map((row) => ({
      itemId: row.id,
      quantity: row.suggested,
    }));
    if (lines.length === 0) throw new AppError("nothingToOrder");
    return insertRequisition(txCtx, { source: "minStock" }, lines);
  });
}

export const manualInput = z.object({ note: optionalText(500) });

export async function createManual(ctx: Ctx, raw: z.input<typeof manualInput>): Promise<string> {
  requirePermission(ctx, "requisitions.create");
  const input = manualInput.parse(raw);
  return ctx.db.transaction((tx) =>
    insertRequisition({ ...ctx, db: tx }, { source: "manual", note: input.note }, []),
  );
}

/* ------------------------------ Tahrirlash ------------------------------ */

/** Zayavkani qulflaydi. Versiya mos kelmasa, xodim eskirgan sahifani körib turgan böladi. */
async function lockRequisition(ctx: Ctx, input: z.infer<typeof versioned>) {
  const [row] = await ctx.db
    .select({ id: requisitions.id, stage: requisitions.stage, version: requisitions.version })
    .from(requisitions)
    .where(eq(requisitions.id, input.id))
    .for("update");
  if (!row) throw new AppError("notFound");
  if (row.version !== input.version) throw new AppError("conflict");
  return row;
}

function requireStageOwner(ctx: Ctx, stage: Stage): void {
  const permission = stagePermission(stage);
  if (!permission) throw new AppError("invalidTransition");
  requirePermission(ctx, permission);
}

async function editRequisition<T>(
  ctx: Ctx,
  target: z.infer<typeof versioned>,
  field: LineField,
  audit: { action: string; details: Record<string, unknown> },
  work: (txCtx: Ctx) => Promise<T>,
): Promise<T> {
  return ctx.db.transaction(async (tx) => {
    const txCtx = { ...ctx, db: tx };
    const row = await lockRequisition(txCtx, target);
    requireStageOwner(ctx, row.stage);
    if (!canEdit(row.stage, field)) throw new AppError("invalidTransition");
    const result = await work(txCtx);
    await tx
      .update(requisitions)
      .set({ version: row.version + 1 })
      .where(eq(requisitions.id, row.id));
    await recordAudit(txCtx, { ...audit, entity: "requisition", entityId: row.id });
    return result;
  });
}

const ownLine = (requisitionId: string, lineId: string) =>
  and(eq(requisitionLines.id, lineId), eq(requisitionLines.requisitionId, requisitionId));

export const addLineInput = versioned.extend({ itemId: z.uuid(), quantity: positiveQuantity });

export async function addLine(ctx: Ctx, raw: z.input<typeof addLineInput>) {
  const { id, version, itemId, quantity } = addLineInput.parse(raw);
  const audit = { action: "requisition.lineAdded", details: { itemId, quantity } };
  await editRequisition(ctx, { id, version }, "list", audit, async ({ db }) => {
    await db
      .insert(requisitionLines)
      .values({ requisitionId: id, itemId, quantity })
      .onConflictDoUpdate({
        target: [requisitionLines.requisitionId, requisitionLines.itemId],
        set: { quantity },
      });
  });
}

export const lineInput = versioned.extend({ lineId: z.uuid() });

export async function removeLine(ctx: Ctx, raw: z.input<typeof lineInput>) {
  const { id, version, lineId } = lineInput.parse(raw);
  const audit = { action: "requisition.lineRemoved", details: { lineId } };
  const keys = await editRequisition(ctx, { id, version }, "list", audit, async ({ db }) => {
    const files = await db
      .select({ key: drawings.storageKey })
      .from(drawings)
      .where(eq(drawings.lineId, lineId));
    const removed = await db
      .delete(requisitionLines)
      .where(ownLine(id, lineId))
      .returning({ id: requisitionLines.id });
    if (removed.length === 0) throw new AppError("notFound");
    return files.map((file) => file.key);
  });
  const cleanUp = async () => {
    await Promise.all(keys.map(deleteFile));
  };
  if (ctx.afterCommit) ctx.afterCommit(cleanUp);
  else await cleanUp();
}

const quoteInput = z.object({
  supplierId: z.uuid(),
  unitPrice: formNumber.pipe(z.number().min(0).max(1e12)),
  currency: z.enum(CURRENCIES),
  leadTimeDays: formNumber.pipe(z.number().int().min(1).max(365)),
});

export const saveLinesInput = versioned.extend({
  lines: z
    .array(
      z.object({
        lineId: z.uuid(),
        quantity: positiveQuantity.optional(),
        quote: quoteInput.optional(),
      }),
    )
    .min(1)
    .max(1000),
});

/** Miqdor va takliflarni birdan saqlaydi. Bitta qator xato bölsa, hech biri yozilmaydi. */
export async function saveLines(ctx: Ctx, raw: z.input<typeof saveLinesInput>) {
  const { id, version, lines } = saveLinesInput.parse(raw);
  const field = lines.some((line) => line.quote) ? "quote" : "quantity";
  const audit = { action: "requisition.linesSaved", details: { lines } };
  await editRequisition(ctx, { id, version }, field, audit, async ({ db }) => {
    const supplierIds = [...new Set(lines.flatMap((line) => line.quote?.supplierId ?? []))];
    const active = await db
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(and(inArray(suppliers.id, supplierIds), eq(suppliers.active, true)));
    if (active.length !== supplierIds.length) throw new AppError("invalidInput");
    for (const { lineId, quantity, quote } of lines) {
      const rows = await db
        .update(requisitionLines)
        .set({ ...(quantity ? { quantity } : {}), ...quote, id: lineId })
        .where(ownLine(id, lineId))
        .returning({ id: requisitionLines.id });
      if (rows.length === 0) throw new AppError("notFound");
    }
  });
}

/* ------------------------------- Chizma ------------------------------- */

export const MAX_DRAWING_BYTES = 20 * 1024 * 1024;
export const DRAWING_EXTENSIONS = [
  ".pdf",
  ".dwg",
  ".dxf",
  ".step",
  ".stp",
  ".png",
  ".jpg",
  ".jpeg",
];

export interface UploadedFile {
  name: string;
  content: Uint8Array;
}

export async function addDrawing(ctx: Ctx, raw: z.input<typeof lineInput>, file: UploadedFile) {
  const { id, version, lineId } = lineInput.parse(raw);
  const fileName = file.name.replace(/[\p{Cc}/\\]/gu, "_").slice(-200);
  const allowed = DRAWING_EXTENSIONS.some((extension) =>
    fileName.toLowerCase().endsWith(extension),
  );
  const size = file.content.byteLength;
  if (!allowed || size === 0 || size > MAX_DRAWING_BYTES) throw new AppError("badFile");

  const storageKey = await saveFile(file.content);
  const audit = { action: "requisition.drawingAdded", details: { lineId, fileName } };
  try {
    await editRequisition(ctx, { id, version }, "drawing", audit, async ({ db }) => {
      const [line] = await db
        .select({ id: requisitionLines.id })
        .from(requisitionLines)
        .where(ownLine(id, lineId));
      if (!line) throw new AppError("notFound");
      await db
        .insert(drawings)
        .values({ lineId, fileName, size, storageKey, uploadedBy: ctx.actor.id });
    });
  } catch (error) {
    await deleteFile(storageKey);
    throw error;
  }
}

export async function openDrawing(ctx: Ctx, drawingId: string) {
  requirePermission(ctx, "requisitions.view");
  const [file] = await ctx.db
    .select({ fileName: drawings.fileName, storageKey: drawings.storageKey })
    .from(drawings)
    .where(eq(drawings.id, drawingId));
  if (!file) throw new AppError("notFound");
  const content = await readStoredFile(file.storageKey);
  if (!content) throw new AppError("notFound");
  return { fileName: file.fileName, content };
}

/* ------------------------------ Bosqichlar ------------------------------ */

export const requisitionHref = (id: string) => `/requisitions/${id}`;

/** Navbati kelgan bölimga, yakunlansa yoki bekor bölsa zayavkani ochgan odamga xabar beradi. */
async function announceMove(
  ctx: Ctx,
  row: { id: string; sequence: number; createdBy: string },
  toStage: Stage,
  reason: string | null,
) {
  const href = requisitionHref(row.id);
  const number = requisitionNumber(row.sequence);
  const except = ctx.actor.id;
  await resolveNotifications(ctx.db, href, REQUISITION_TODO);
  const permission = stagePermission(toStage);
  if (permission) {
    const base = { number, stage: toStage };
    await notify(
      ctx.db,
      { permissions: [permission], except },
      reason
        ? { kind: "requisitionReturned", href, params: { ...base, reason } }
        : { kind: "requisitionWaiting", href, params: base },
    );
  } else if (toStage === "cancelled" || toStage === "completed") {
    await notify(
      ctx.db,
      { userIds: [row.createdBy], except },
      toStage === "cancelled"
        ? { kind: "requisitionCancelled", href, params: { number, reason: reason ?? "" } }
        : { kind: "requisitionCompleted", href, params: { number } },
    );
  }
}

async function moveTo(
  ctx: Ctx,
  row: { id: string; stage: Stage; version: number },
  toStage: Stage,
  reason: string | null,
) {
  const [moved] = await ctx.db
    .update(requisitions)
    .set({ stage: toStage, stageEnteredAt: new Date(), version: row.version + 1 })
    .where(eq(requisitions.id, row.id))
    .returning({
      id: requisitions.id,
      sequence: requisitions.sequence,
      createdBy: requisitions.createdBy,
    });
  if (!moved) throw new AppError("notFound");
  await announceMove(ctx, moved, toStage, reason);
  await ctx.db.insert(requisitionEvents).values({
    requisitionId: row.id,
    fromStage: row.stage,
    toStage,
    reason,
    actorId: ctx.actor.id,
  });
  await recordAudit(ctx, {
    action: "requisition.moved",
    entity: "requisition",
    entityId: row.id,
    details: { from: row.stage, to: toStage, ...(reason ? { reason } : {}) },
  });
}

export const advanceInput = versioned.extend({
  /** Faqat finans bosqichida: tölov qilingan sana. Yetkazish muddati shundan boshlanadi. */
  paidOn: z.iso.date().optional(),
});

/** Bosqichni tasdiqlab keyingisiga ötkazadi va yangi bosqichni qaytaradi. */
export async function advance(
  ctx: Ctx,
  raw: z.input<typeof advanceInput>,
  timeZone: string,
): Promise<Stage> {
  const input = advanceInput.parse(raw);
  return ctx.db.transaction(async (tx) => {
    const txCtx = { ...ctx, db: tx };
    const row = await lockRequisition(txCtx, input);
    requireStageOwner(ctx, row.stage);
    if (!isWorkStage(row.stage)) throw new AppError("invalidTransition");

    const lines = await loadLines(txCtx, row.id);
    const blocker = stageBlocker(row.stage, lines);
    if (blocker) throw new AppError(blocker);

    const target = nextStage(row.stage, lines);
    if (row.stage === "director") {
      await tx
        .update(requisitionLines)
        .set({ directorQuantity: sql`${requisitionLines.quantity}` })
        .where(eq(requisitionLines.requisitionId, row.id));
    }
    if (target === "delivery") {
      const today = todayIn(timeZone);
      const paidOn = input.paidOn ?? today;
      if (daysBetween(paidOn, today) < 0) throw new AppError("invalidInput");
      await openDeliveries(txCtx, { requisitionId: row.id, paidOn, lines });
    }
    await moveTo(txCtx, row, target, null);
    return target;
  });
}

export const returnInput = versioned.extend({
  toStage: z.enum(STAGES),
  reason: z.string().trim().max(500),
});

export async function returnToStage(ctx: Ctx, raw: z.input<typeof returnInput>) {
  const input = returnInput.parse(raw);
  if (input.reason.length < 3) throw new AppError("reasonRequired");
  await ctx.db.transaction(async (tx) => {
    const txCtx = { ...ctx, db: tx };
    const row = await lockRequisition(txCtx, input);
    requireStageOwner(ctx, row.stage);
    const target = returnTargets(row.stage).find((stage) => stage === input.toStage);
    if (!target) throw new AppError("invalidTransition");
    await moveTo(txCtx, row, target, input.reason);
  });
}

export const cancelInput = versioned.extend({ reason: z.string().trim().max(500) });

export async function cancelRequisition(ctx: Ctx, raw: z.input<typeof cancelInput>) {
  const input = cancelInput.parse(raw);
  if (input.reason.length < 3) throw new AppError("reasonRequired");
  await ctx.db.transaction(async (tx) => {
    const txCtx = { ...ctx, db: tx };
    const row = await lockRequisition(txCtx, input);
    requireStageOwner(ctx, row.stage);
    if (!canCancel(row.stage)) throw new AppError("invalidTransition");
    await moveTo(txCtx, row, "cancelled", input.reason);
  });
}

/** Yetkazish moduli chaqiradi: hamma yuk kelgach zayavka yopiladi. Tranzaksiya ichida ishlaydi. */
export async function completeIfReceived(ctx: Ctx, requisitionId: string) {
  const [row] = await ctx.db
    .select({ id: requisitions.id, stage: requisitions.stage, version: requisitions.version })
    .from(requisitions)
    .where(eq(requisitions.id, requisitionId))
    .for("update");
  if (row?.stage !== "delivery") return;
  const lines = await ctx.db
    .select({
      quantity: requisitionLines.quantity,
      received: requisitionLines.received,
      writtenOff: requisitionLines.writtenOff,
    })
    .from(requisitionLines)
    .where(eq(requisitionLines.requisitionId, requisitionId));
  const done = lines.every(
    (line) => roundQuantity(line.received + line.writtenOff) >= line.quantity,
  );
  if (done) await moveTo(ctx, row, "completed", null);
}
