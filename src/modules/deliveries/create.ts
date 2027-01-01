import { inArray } from "drizzle-orm";
import { addDays } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import type { Ctx } from "@/modules/identity/context";
import { suppliers } from "@/modules/suppliers/schema";
import { HOME_COUNTRY } from "@/modules/suppliers/service";
import { deliveries, deliveryEvents, deliveryLines } from "./schema";

interface PaidRequisition {
  requisitionId: string;
  paidOn: string;
  lines: { id: string; supplierId: string | null; leadTimeDays: number | null }[];
}

/**
 * Tölov tasdiqlangach har yetkazib beruvchi uchun alohida yetkazish ochadi.
 * Bitta yuk ichida eng uzoq muddat olinadi. Ruxsatni zayavka servisi tekshiradi.
 */
export async function openDeliveries(ctx: Ctx, { requisitionId, paidOn, lines }: PaidRequisition) {
  const bySupplier = new Map<string, { lineIds: string[]; leadTimeDays: number }>();
  for (const line of lines) {
    if (!line.supplierId || !line.leadTimeDays) throw new AppError("quoteMissing");
    const group = bySupplier.get(line.supplierId) ?? { lineIds: [], leadTimeDays: 0 };
    group.lineIds.push(line.id);
    group.leadTimeDays = Math.max(group.leadTimeDays, line.leadTimeDays);
    bySupplier.set(line.supplierId, group);
  }
  const countries = new Map(
    (
      await ctx.db
        .select({ id: suppliers.id, country: suppliers.country })
        .from(suppliers)
        .where(inArray(suppliers.id, [...bySupplier.keys()]))
    ).map((row) => [row.id, row.country]),
  );

  for (const [supplierId, group] of bySupplier) {
    const promisedDate = addDays(paidOn, group.leadTimeDays);
    const [delivery] = await ctx.db
      .insert(deliveries)
      .values({
        requisitionId,
        supplierId,
        isImport: countries.get(supplierId) !== HOME_COUNTRY,
        paidOn,
        promisedDate,
        expectedDate: promisedDate,
      })
      .returning({ id: deliveries.id });
    if (!delivery) throw new AppError("unexpected");
    await ctx.db
      .insert(deliveryLines)
      .values(
        group.lineIds.map((requisitionLineId) => ({ requisitionLineId, deliveryId: delivery.id })),
      );
    await ctx.db.insert(deliveryEvents).values({
      deliveryId: delivery.id,
      kind: "stage",
      stage: "production",
      date: paidOn,
      actorId: ctx.actor.id,
    });
  }
}
