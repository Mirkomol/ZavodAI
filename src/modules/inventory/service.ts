import { and, asc, desc, eq, ilike, inArray, notInArray, or, type SQL, sql } from "drizzle-orm";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { nonNegativeQuantity, positiveQuantity, roundQuantity } from "@/lib/quantity";
import { recordAudit } from "@/modules/audit/service";
import { items } from "@/modules/catalog/schema";
import { type Ctx, requirePermission } from "@/modules/identity/context";
import { users } from "@/modules/identity/schema";
import { orderRequirements, orders } from "@/modules/orders/schema";
import { requisitionLines, requisitions } from "@/modules/requisitions/schema";
import { stockLevels, stockMovements } from "./schema";

export interface StockFilter {
  search?: string;
  itemIds?: string[];
}

/** Har detal böyicha qoldiq, band va yöldagi miqdor. Hamma hisob-kitob shu manbadan olinadi. */
export async function listStock(ctx: Ctx, filter: StockFilter = {}) {
  requirePermission(ctx, "catalog.view");

  const reserved = ctx.db
    .select({
      itemId: orderRequirements.itemId,
      total: sql<number>`sum(${orderRequirements.required} - ${orderRequirements.issued})`
        .mapWith(Number)
        .as("reserved_total"),
    })
    .from(orderRequirements)
    .innerJoin(orders, and(eq(orders.id, orderRequirements.orderId), eq(orders.status, "open")))
    .groupBy(orderRequirements.itemId)
    .as("reserved");

  // Loyihalar ham kiradi: aks holda ikki planchi bir detalga ikki marta zayavka ochadi.
  const incoming = ctx.db
    .select({
      itemId: requisitionLines.itemId,
      total:
        sql<number>`sum(${requisitionLines.quantity} - ${requisitionLines.received} - ${requisitionLines.writtenOff})`
          .mapWith(Number)
          .as("incoming_total"),
    })
    .from(requisitionLines)
    .innerJoin(
      requisitions,
      and(
        eq(requisitions.id, requisitionLines.requisitionId),
        notInArray(requisitions.stage, ["completed", "cancelled"]),
      ),
    )
    .groupBy(requisitionLines.itemId)
    .as("incoming");

  const conditions: SQL[] = [];
  if (filter.search) {
    const pattern = `%${filter.search.replace(/[\\%_]/g, "\\$&")}%`;
    const match = or(
      ilike(items.code, pattern),
      ilike(items.name, pattern),
      ilike(items.category, pattern),
    );
    if (match) conditions.push(match);
  }
  if (filter.itemIds) conditions.push(inArray(items.id, filter.itemIds));

  return ctx.db
    .select({
      id: items.id,
      code: items.code,
      name: items.name,
      category: items.category,
      unit: items.unit,
      minStock: items.minStock,
      onHand: sql<number>`coalesce(${stockLevels.onHand}, 0)`.mapWith(Number),
      reserved: sql<number>`coalesce(${reserved.total}, 0)`.mapWith(Number),
      incoming: sql<number>`coalesce(${incoming.total}, 0)`.mapWith(Number),
    })
    .from(items)
    .leftJoin(stockLevels, eq(stockLevels.itemId, items.id))
    .leftJoin(reserved, eq(reserved.itemId, items.id))
    .leftJoin(incoming, eq(incoming.itemId, items.id))
    .where(and(...conditions))
    .orderBy(asc(items.code));
}

export type StockRow = Awaited<ReturnType<typeof listStock>>[number];

export async function listMovements(ctx: Ctx, itemId: string) {
  requirePermission(ctx, "catalog.view");
  return ctx.db
    .select({
      id: stockMovements.id,
      at: stockMovements.createdAt,
      kind: stockMovements.kind,
      change: stockMovements.change,
      note: stockMovements.note,
      orderNumber: orders.number,
      actorName: users.name,
    })
    .from(stockMovements)
    .innerJoin(users, eq(users.id, stockMovements.actorId))
    .leftJoin(orders, eq(orders.id, stockMovements.orderId))
    .where(eq(stockMovements.itemId, itemId))
    .orderBy(desc(stockMovements.createdAt))
    .limit(50);
}

interface Movement {
  itemId: string;
  kind: "receipt" | "issue" | "adjustment";
  change: number;
  orderId?: string;
  note?: string | null;
}

/**
 * Ichki funksiya: ruxsatni chaqiruvchi servis tekshiradi, tranzaksiya ichida chaqiriladi.
 * Qator qulflanadi, shuning uchun bir vaqtdagi ikki chiqim qoldiqni manfiy qila olmaydi.
 */
export async function applyMovement(ctx: Ctx, movement: Movement): Promise<void> {
  await ctx.db
    .insert(stockLevels)
    .values({ itemId: movement.itemId, onHand: 0 })
    .onConflictDoNothing();
  const [level] = await ctx.db
    .select({ onHand: stockLevels.onHand })
    .from(stockLevels)
    .where(eq(stockLevels.itemId, movement.itemId))
    .for("update");
  const next = roundQuantity((level?.onHand ?? 0) + movement.change);
  if (next < 0) throw new AppError("insufficientStock");
  await ctx.db
    .update(stockLevels)
    .set({ onHand: next })
    .where(eq(stockLevels.itemId, movement.itemId));
  await ctx.db.insert(stockMovements).values({ ...movement, actorId: ctx.actor.id });
}

export const countStockInput = z.object({
  itemId: z.uuid(),
  counted: nonNegativeQuantity,
  note: z.string().trim().min(3).max(300),
});

/** Inventarizatsiya: skladchi sanab chiqqan haqiqiy miqdorni kiritadi, farqni tizim hisoblaydi. */
export async function countStock(ctx: Ctx, raw: z.input<typeof countStockInput>) {
  requirePermission(ctx, "stock.adjust");
  const input = countStockInput.parse(raw);
  await ctx.db.transaction(async (tx) => {
    const [level] = await tx
      .select({ onHand: stockLevels.onHand })
      .from(stockLevels)
      .where(eq(stockLevels.itemId, input.itemId))
      .for("update");
    const before = level?.onHand ?? 0;
    const change = roundQuantity(input.counted - before);
    if (change === 0) return;
    const txCtx = { ...ctx, db: tx };
    await applyMovement(txCtx, {
      itemId: input.itemId,
      kind: "adjustment",
      change,
      note: input.note,
    });
    await recordAudit(txCtx, {
      action: "stock.counted",
      entity: "item",
      entityId: input.itemId,
      details: { before, after: input.counted, note: input.note },
    });
  });
}

export const issueStockInput = z.object({
  orderId: z.uuid(),
  itemId: z.uuid(),
  quantity: positiveQuantity,
});

/** Detalni skladdan buyurtmaga berish. Kerakligidan ortiq berib bölmaydi. */
export async function issueStock(ctx: Ctx, raw: z.input<typeof issueStockInput>) {
  requirePermission(ctx, "stock.adjust");
  const input = issueStockInput.parse(raw);
  await ctx.db.transaction(async (tx) => {
    const [requirement] = await tx
      .select({
        id: orderRequirements.id,
        required: orderRequirements.required,
        issued: orderRequirements.issued,
      })
      .from(orderRequirements)
      .innerJoin(orders, eq(orders.id, orderRequirements.orderId))
      .where(
        and(
          eq(orderRequirements.orderId, input.orderId),
          eq(orderRequirements.itemId, input.itemId),
          eq(orders.status, "open"),
        ),
      )
      .for("update", { of: orderRequirements });
    if (!requirement) throw new AppError("notFound");
    const issued = roundQuantity(requirement.issued + input.quantity);
    if (issued > requirement.required) throw new AppError("invalidInput");

    const txCtx = { ...ctx, db: tx };
    await tx
      .update(orderRequirements)
      .set({ issued })
      .where(eq(orderRequirements.id, requirement.id));
    await applyMovement(txCtx, {
      itemId: input.itemId,
      kind: "issue",
      change: -input.quantity,
      orderId: input.orderId,
    });
    await recordAudit(txCtx, {
      action: "stock.issued",
      entity: "order",
      entityId: input.orderId,
      details: { itemId: input.itemId, quantity: input.quantity },
    });
  });
}
