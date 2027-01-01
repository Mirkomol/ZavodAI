import { and, asc, desc, eq, inArray, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { isUniqueViolation } from "@/lib/pg-errors";
import { roundQuantity } from "@/lib/quantity";
import { recordAudit } from "@/modules/audit/service";
import { bomLines, items, products } from "@/modules/catalog/schema";
import { type Ctx, requirePermission } from "@/modules/identity/context";
import { orderShortage } from "@/modules/inventory/domain/planning";
import { listStock } from "@/modules/inventory/service";
import { orderRequirements, orders } from "./schema";

export async function listOrders(ctx: Ctx) {
  requirePermission(ctx, "catalog.view");
  return ctx.db
    .select({
      id: orders.id,
      number: orders.number,
      customer: orders.customer,
      quantity: orders.quantity,
      dueDate: orders.dueDate,
      status: orders.status,
      productName: products.name,
      requiredLines: sql<number>`count(${orderRequirements.id})`.mapWith(Number),
      issuedLines:
        sql<number>`count(*) filter (where ${orderRequirements.issued} >= ${orderRequirements.required})`.mapWith(
          Number,
        ),
    })
    .from(orders)
    .innerJoin(products, eq(products.id, orders.productId))
    .leftJoin(orderRequirements, eq(orderRequirements.orderId, orders.id))
    .groupBy(orders.id, products.name)
    .orderBy(asc(orders.status), asc(orders.dueDate), desc(orders.number));
}

/** Buyurtma va har detal böyicha: kerak, berilgan, sotib olish kerak bölgan miqdor. */
export async function getOrder(ctx: Ctx, id: string) {
  requirePermission(ctx, "catalog.view");
  const [order] = await ctx.db
    .select({
      id: orders.id,
      number: orders.number,
      customer: orders.customer,
      quantity: orders.quantity,
      dueDate: orders.dueDate,
      status: orders.status,
      productName: products.name,
    })
    .from(orders)
    .innerJoin(products, eq(products.id, orders.productId))
    .where(eq(orders.id, id));
  if (!order) throw new AppError("notFound");

  const requirements = await ctx.db
    .select({
      itemId: orderRequirements.itemId,
      required: orderRequirements.required,
      issued: orderRequirements.issued,
    })
    .from(orderRequirements)
    .innerJoin(items, eq(items.id, orderRequirements.itemId))
    .where(eq(orderRequirements.orderId, id))
    .orderBy(asc(items.category), asc(items.code));
  const itemIds = requirements.map((line) => line.itemId);
  const [stockRows, aheadRows] = await Promise.all([
    listStock(ctx, { itemIds }),
    ctx.db
      .select({
        itemId: orderRequirements.itemId,
        total:
          sql<number>`sum(${orderRequirements.required} - ${orderRequirements.issued})`.mapWith(
            Number,
          ),
      })
      .from(orderRequirements)
      .innerJoin(orders, eq(orders.id, orderRequirements.orderId))
      .where(
        and(
          eq(orders.status, "open"),
          inArray(orderRequirements.itemId, itemIds),
          or(
            lt(orders.dueDate, order.dueDate),
            and(eq(orders.dueDate, order.dueDate), lt(orders.number, order.number)),
          ),
        ),
      )
      .groupBy(orderRequirements.itemId),
  ]);
  const stock = new Map(stockRows.map((row) => [row.id, row]));
  const ahead = new Map(aheadRows.map((row) => [row.itemId, row.total]));

  const lines = requirements.flatMap((line) => {
    const position = stock.get(line.itemId);
    if (!position) return [];
    const need = order.status === "open" ? roundQuantity(line.required - line.issued) : 0;
    const reservedAhead = ahead.get(line.itemId) ?? 0;
    return [
      {
        ...line,
        ...position,
        need,
        reservedAhead,
        shortage: orderShortage(need, { ...position, reservedAhead }),
      },
    ];
  });
  return { ...order, lines };
}

export const orderInput = z.object({
  number: z.string().trim().min(2).max(40),
  productId: z.uuid(),
  quantity: z.coerce.number().int().min(1).max(1000),
  customer: z.string().trim().min(2).max(200),
  dueDate: z.iso.date(),
});

export async function createOrder(ctx: Ctx, raw: z.input<typeof orderInput>) {
  requirePermission(ctx, "orders.manage");
  const input = orderInput.parse(raw);
  try {
    return await ctx.db.transaction(async (tx) => {
      const bom = await tx.select().from(bomLines).where(eq(bomLines.productId, input.productId));
      // BOM'siz buyurtma hech narsa talab qilmaydi va jimgina "tayyor" körinib qoladi.
      if (bom.length === 0) throw new AppError("emptyBom");
      const [order] = await tx.insert(orders).values(input).returning({ id: orders.id });
      if (!order) throw new AppError("unexpected");
      await tx.insert(orderRequirements).values(
        bom.map((line) => ({
          orderId: order.id,
          itemId: line.itemId,
          required: roundQuantity(line.quantity * input.quantity),
        })),
      );
      await recordAudit(
        { ...ctx, db: tx },
        { action: "order.created", entity: "order", entityId: order.id, details: input },
      );
      return order.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("duplicateCode");
    throw error;
  }
}

export const orderStatusInput = z.object({
  id: z.uuid(),
  status: z.enum(["completed", "cancelled"]),
});

export async function closeOrder(ctx: Ctx, raw: z.input<typeof orderStatusInput>) {
  requirePermission(ctx, "orders.manage");
  const input = orderStatusInput.parse(raw);
  await ctx.db.transaction(async (tx) => {
    const [order] = await tx
      .select({ status: orders.status })
      .from(orders)
      .where(eq(orders.id, input.id))
      .for("update");
    if (!order) throw new AppError("notFound");
    if (order.status !== "open") throw new AppError("conflict");
    await tx.update(orders).set({ status: input.status }).where(eq(orders.id, input.id));
    await recordAudit(
      { ...ctx, db: tx },
      { action: `order.${input.status}`, entity: "order", entityId: input.id },
    );
  });
}
