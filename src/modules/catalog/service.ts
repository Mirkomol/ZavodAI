import { and, asc, count, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { isUniqueViolation } from "@/lib/pg-errors";
import { nonNegativeQuantity, optionalId, optionalText, positiveQuantity } from "@/lib/quantity";
import { recordAudit } from "@/modules/audit/service";
import { type Ctx, requirePermission } from "@/modules/identity/context";
import { bomLines, items, products } from "./schema";
import { UNITS } from "./units";

const code = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .transform((value) => value.toUpperCase());

export const itemInput = z.object({
  code,
  name: z.string().trim().min(2).max(200),
  category: z.string().trim().min(2).max(80),
  unit: z.enum(UNITS),
  minStock: nonNegativeQuantity,
  needsDrawing: z.boolean(),
  defaultSupplierId: optionalId,
  sapCode: optionalText(40),
});

async function translateDuplicate<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("duplicateCode");
    throw error;
  }
}

export async function listItemOptions(ctx: Ctx) {
  requirePermission(ctx, "catalog.view");
  return ctx.db
    .select({ id: items.id, code: items.code, name: items.name, unit: items.unit })
    .from(items)
    .orderBy(asc(items.code));
}

export async function getItem(ctx: Ctx, id: string) {
  requirePermission(ctx, "catalog.view");
  const [item] = await ctx.db.select().from(items).where(eq(items.id, id));
  if (!item) throw new AppError("notFound");
  return item;
}

export async function createItem(ctx: Ctx, raw: z.input<typeof itemInput>) {
  requirePermission(ctx, "catalog.manage");
  const input = itemInput.parse(raw);
  return translateDuplicate(
    ctx.db.transaction(async (tx) => {
      const [row] = await tx.insert(items).values(input).returning({ id: items.id });
      if (!row) throw new AppError("unexpected");
      await recordAudit(
        { ...ctx, db: tx },
        { action: "item.created", entity: "item", entityId: row.id, details: input },
      );
      return row.id;
    }),
  );
}

export const updateItemInput = itemInput.extend({
  id: z.uuid(),
  version: z.coerce.number().int().positive(),
});

export async function updateItem(ctx: Ctx, raw: z.input<typeof updateItemInput>) {
  requirePermission(ctx, "catalog.manage");
  const { id, version, ...input } = updateItemInput.parse(raw);
  await translateDuplicate(
    ctx.db.transaction(async (tx) => {
      const [row] = await tx
        .update(items)
        .set({ ...input, version: sql`${items.version} + 1` })
        .where(and(eq(items.id, id), eq(items.version, version)))
        .returning({ id: items.id });
      if (!row) {
        await getItem({ ...ctx, db: tx }, id);
        throw new AppError("conflict");
      }
      await recordAudit(
        { ...ctx, db: tx },
        { action: "item.updated", entity: "item", entityId: id, details: input },
      );
    }),
  );
}

export async function listProducts(ctx: Ctx) {
  requirePermission(ctx, "catalog.view");
  return ctx.db
    .select({
      id: products.id,
      code: products.code,
      name: products.name,
      lineCount: count(bomLines.id),
    })
    .from(products)
    .leftJoin(bomLines, eq(bomLines.productId, products.id))
    .groupBy(products.id)
    .orderBy(asc(products.code));
}

export async function getProduct(ctx: Ctx, id: string) {
  requirePermission(ctx, "catalog.view");
  const [product] = await ctx.db.select().from(products).where(eq(products.id, id));
  if (!product) throw new AppError("notFound");
  const lines = await ctx.db
    .select({
      id: bomLines.id,
      itemId: items.id,
      code: items.code,
      name: items.name,
      category: items.category,
      unit: items.unit,
      quantity: bomLines.quantity,
    })
    .from(bomLines)
    .innerJoin(items, eq(items.id, bomLines.itemId))
    .where(eq(bomLines.productId, id))
    .orderBy(asc(items.category), asc(items.code));
  return { ...product, lines };
}

export const productInput = z.object({ code, name: z.string().trim().min(2).max(200) });

export async function createProduct(ctx: Ctx, raw: z.input<typeof productInput>) {
  requirePermission(ctx, "catalog.manage");
  const input = productInput.parse(raw);
  return translateDuplicate(
    ctx.db.transaction(async (tx) => {
      const [row] = await tx.insert(products).values(input).returning({ id: products.id });
      if (!row) throw new AppError("unexpected");
      await recordAudit(
        { ...ctx, db: tx },
        { action: "product.created", entity: "product", entityId: row.id, details: input },
      );
      return row.id;
    }),
  );
}

export const bomLineInput = z.object({
  productId: z.uuid(),
  itemId: z.uuid(),
  quantity: positiveQuantity,
});

/** Detal BOM'da bölsa miqdori yangilanadi: bitta detal ikki marta yozilib qolmaydi. */
export async function setBomLine(ctx: Ctx, raw: z.input<typeof bomLineInput>) {
  requirePermission(ctx, "catalog.manage");
  const input = bomLineInput.parse(raw);
  await ctx.db.transaction(async (tx) => {
    await tx
      .insert(bomLines)
      .values(input)
      .onConflictDoUpdate({
        target: [bomLines.productId, bomLines.itemId],
        set: { quantity: input.quantity },
      });
    await recordAudit(
      { ...ctx, db: tx },
      { action: "bom.lineSet", entity: "product", entityId: input.productId, details: input },
    );
  });
}

export const removeBomLineInput = z.object({ productId: z.uuid(), lineId: z.uuid() });

export async function removeBomLine(ctx: Ctx, raw: z.input<typeof removeBomLineInput>) {
  requirePermission(ctx, "catalog.manage");
  const { productId, lineId } = removeBomLineInput.parse(raw);
  await ctx.db.transaction(async (tx) => {
    const [row] = await tx
      .delete(bomLines)
      .where(and(eq(bomLines.id, lineId), eq(bomLines.productId, productId)))
      .returning();
    if (!row) throw new AppError("notFound");
    await recordAudit(
      { ...ctx, db: tx },
      {
        action: "bom.lineRemoved",
        entity: "product",
        entityId: productId,
        details: { itemId: row.itemId, quantity: row.quantity },
      },
    );
  });
}
