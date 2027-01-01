import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { isUniqueViolation } from "@/lib/pg-errors";
import { optionalText } from "@/lib/quantity";
import { recordAudit } from "@/modules/audit/service";
import { type Ctx, requirePermission } from "@/modules/identity/context";
import { suppliers } from "./schema";

export const COUNTRIES = ["UZ", "CN", "TR", "RU", "KZ", "IT", "DE"] as const;
export const HOME_COUNTRY = "UZ";

export const supplierInput = z.object({
  name: z.string().trim().min(2).max(160),
  country: z.enum(COUNTRIES),
  contact: optionalText(200),
  leadTimeDays: z.coerce.number().int().min(1).max(365),
});

export async function listSuppliers(ctx: Ctx) {
  requirePermission(ctx, "suppliers.view");
  return ctx.db.select().from(suppliers).orderBy(asc(suppliers.name));
}

export async function createSupplier(ctx: Ctx, raw: z.input<typeof supplierInput>) {
  requirePermission(ctx, "suppliers.manage");
  const input = supplierInput.parse(raw);
  try {
    return await ctx.db.transaction(async (tx) => {
      const [row] = await tx.insert(suppliers).values(input).returning({ id: suppliers.id });
      if (!row) throw new AppError("unexpected");
      await recordAudit(
        { ...ctx, db: tx },
        { action: "supplier.created", entity: "supplier", entityId: row.id, details: input },
      );
      return row.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError("duplicateCode");
    throw error;
  }
}

export const supplierStatusInput = z.object({ id: z.uuid(), active: z.boolean() });

export async function setSupplierActive(ctx: Ctx, raw: z.input<typeof supplierStatusInput>) {
  requirePermission(ctx, "suppliers.manage");
  const input = supplierStatusInput.parse(raw);
  await ctx.db.transaction(async (tx) => {
    const [row] = await tx
      .update(suppliers)
      .set({ active: input.active })
      .where(eq(suppliers.id, input.id))
      .returning({ id: suppliers.id });
    if (!row) throw new AppError("notFound");
    await recordAudit(
      { ...ctx, db: tx },
      {
        action: "supplier.updated",
        entity: "supplier",
        entityId: input.id,
        details: { active: input.active },
      },
    );
  });
}
