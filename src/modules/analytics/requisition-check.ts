import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { todayIn } from "@/lib/dates";
import { roundQuantity } from "@/lib/quantity";
import { items } from "@/modules/catalog/schema";
import type { Ctx } from "@/modules/identity/context";
import { orderShortage, replenishment } from "@/modules/inventory/domain/planning";
import { listStock } from "@/modules/inventory/service";
import { getOrder } from "@/modules/orders/service";
import {
  isWorkStage,
  requisitionNumber,
  WORK_STAGES,
} from "@/modules/requisitions/domain/workflow";
import { requisitionLines, requisitions } from "@/modules/requisitions/schema";
import type { RequisitionDetail } from "@/modules/requisitions/service";
import { suppliers } from "@/modules/suppliers/schema";
import { checkRequisition } from "./domain/requisition-check";

const pushTo = <T>(map: Map<string, T[]>, key: string, value: T) =>
  map.set(key, [...(map.get(key) ?? []), value]);

/** Hali tölanmagan zayavkani tekshiradi: shu paytgacha xatoni tuzatish bepul. */
export async function reviewRequisition(
  ctx: Ctx,
  requisition: RequisitionDetail,
  timeZone: string,
) {
  const { id, orderId, source, stage, lines } = requisition;
  if (!isWorkStage(stage) || lines.length === 0) return [];
  const itemIds = lines.map((line) => line.itemId);
  const own = new Map(lines.map((line) => [line.itemId, line.quantity]));
  const others = and(inArray(requisitionLines.itemId, itemIds), ne(requisitions.id, id));

  const [order, stock, sameGoal, past, leads] = await Promise.all([
    orderId ? getOrder(ctx, orderId) : null,
    listStock(ctx, { itemIds }),
    ctx.db
      .select({ itemId: requisitionLines.itemId, sequence: requisitions.sequence })
      .from(requisitionLines)
      .innerJoin(requisitions, eq(requisitions.id, requisitionLines.requisitionId))
      .where(
        and(
          others,
          inArray(requisitions.stage, [...WORK_STAGES]),
          orderId ? eq(requisitions.orderId, orderId) : isNull(requisitions.orderId),
        ),
      )
      .orderBy(requisitions.sequence),
    ctx.db
      .select({ itemId: requisitionLines.itemId, quantity: requisitionLines.quantity })
      .from(requisitionLines)
      .innerJoin(requisitions, eq(requisitions.id, requisitionLines.requisitionId))
      .where(and(others, ne(requisitions.source, "order"), ne(requisitions.stage, "cancelled")))
      .orderBy(desc(requisitions.createdAt))
      .limit(1000),
    ctx.db
      .select({ itemId: items.id, days: suppliers.leadTimeDays })
      .from(items)
      .innerJoin(suppliers, eq(suppliers.id, items.defaultSupplierId))
      .where(inArray(items.id, itemIds)),
  ]);

  // Shu zayavkaning özi "yölda" hisobiga kirgan, uni ayirmasak har doim hammasi yetarli körinadi.
  const without = <T extends { incoming: number }>(itemId: string, row: T): T => ({
    ...row,
    incoming: roundQuantity(row.incoming - (own.get(itemId) ?? 0)),
  });
  const positions = stock.map((row) => without(row.id, row));
  const needed = new Map(
    order
      ? order.lines.map((line) => [
          line.itemId,
          orderShortage(line.need, without(line.itemId, line)),
        ])
      : positions.map((row) => [row.id, replenishment(row)]),
  );
  const duplicates = new Map<string, string[]>();
  for (const row of sameGoal) pushTo(duplicates, row.itemId, requisitionNumber(row.sequence));
  const history = new Map<string, number[]>();
  for (const row of past) pushTo(history, row.itemId, row.quantity);
  const leadDays = new Map(leads.map((row) => [row.itemId, row.days]));

  const findings = checkRequisition({
    source,
    today: todayIn(timeZone),
    orderDueDate: order?.dueDate ?? null,
    lines: lines.map((line) => ({
      itemId: line.itemId,
      unit: line.unit,
      quantity: line.quantity,
      leadTimeDays: line.leadTimeDays ?? leadDays.get(line.itemId) ?? null,
    })),
    needed,
    spare: new Map(
      positions.map((row) => [
        row.id,
        roundQuantity(row.onHand + row.incoming - row.reserved - row.minStock),
      ]),
    ),
    duplicates,
    history,
  });
  const names = new Map(
    [...(order?.lines ?? []), ...lines].map((row) => [
      row.itemId,
      { code: row.code, name: row.name, unit: row.unit },
    ]),
  );
  return findings.flatMap((finding) => {
    const item = names.get(finding.itemId);
    return item ? [{ ...finding, ...item, dueDate: order?.dueDate }] : [];
  });
}

export type RequisitionFinding = Awaited<ReturnType<typeof reviewRequisition>>[number];
