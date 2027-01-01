import { asc, eq, notInArray, sql } from "drizzle-orm";
import { addDays, todayIn } from "@/lib/dates";
import { roundQuantity } from "@/lib/quantity";
import { items } from "@/modules/catalog/schema";
import { deliveries, deliveryLines } from "@/modules/deliveries/schema";
import { listOpenDeliveries } from "@/modules/deliveries/service";
import { type Ctx, requirePermission } from "@/modules/identity/context";
import { listStock } from "@/modules/inventory/service";
import { orderRequirements } from "@/modules/orders/schema";
import { listOrders } from "@/modules/orders/service";
import { type Stage, stageWait, WORK_STAGES } from "@/modules/requisitions/domain/workflow";
import { requisitionLines, requisitions } from "@/modules/requisitions/schema";
import { listReplenishment, listRequisitions } from "@/modules/requisitions/service";
import { getSettings } from "@/modules/settings/service";
import { suppliers } from "@/modules/suppliers/schema";
import { orderRisk, planReadiness, type Supply } from "./domain/readiness";

const later = (a: string, b: string) => (a > b ? a : b);

/** Yöldagi va hali tasdiqlanayotgan hamma detal, taxminiy kelish kuni bilan. */
async function incomingSupplies(ctx: Ctx, today: string): Promise<Supply[]> {
  const rows = await ctx.db
    .select({
      itemId: requisitionLines.itemId,
      quantity: requisitionLines.quantity,
      received: requisitionLines.received,
      writtenOff: requisitionLines.writtenOff,
      expectedDate: deliveries.expectedDate,
      quotedDays: requisitionLines.leadTimeDays,
      usualDays: suppliers.leadTimeDays,
    })
    .from(requisitionLines)
    .innerJoin(requisitions, eq(requisitions.id, requisitionLines.requisitionId))
    .innerJoin(items, eq(items.id, requisitionLines.itemId))
    .leftJoin(suppliers, eq(suppliers.id, items.defaultSupplierId))
    .leftJoin(deliveryLines, eq(deliveryLines.requisitionLineId, requisitionLines.id))
    .leftJoin(deliveries, eq(deliveries.id, deliveryLines.deliveryId))
    .where(notInArray(requisitions.stage, ["completed", "cancelled"]));
  return rows.map((row) => {
    const days = row.quotedDays ?? row.usualDays;
    return {
      itemId: row.itemId,
      quantity: roundQuantity(row.quantity - row.received - row.writtenOff),
      // Sanasi ötib ketgan yuk eng kamida bugun keladi. Tölanmagani bugun tölansa deb hisoblanadi.
      eta: row.expectedDate ? later(row.expectedDate, today) : days ? addDays(today, days) : null,
    };
  });
}

/** Ochiq buyurtmalar: detallari qachon töliq böladi, nima ushlab turibdi va xavf bormi. */
export async function listOrderReadiness(ctx: Ctx, timeZone: string) {
  requirePermission(ctx, "analytics.view");
  const today = todayIn(timeZone);
  const open = (await listOrders(ctx)).filter((order) => order.status === "open");
  const [{ warnDays }, stock, incoming, requirements, leadRows] = await Promise.all([
    getSettings(ctx),
    listStock(ctx),
    incomingSupplies(ctx, today),
    ctx.db
      .select({
        orderId: orderRequirements.orderId,
        itemId: orderRequirements.itemId,
        required: orderRequirements.required,
        issued: orderRequirements.issued,
      })
      .from(orderRequirements),
    ctx.db
      .select({ itemId: items.id, days: suppliers.leadTimeDays })
      .from(items)
      .innerJoin(suppliers, eq(suppliers.id, items.defaultSupplierId)),
  ]);

  const leadDays = new Map(leadRows.map((row) => [row.itemId, row.days]));
  const itemById = new Map(stock.map((row) => [row.id, row]));
  const byOrder = Map.groupBy(requirements, (row) => row.orderId);
  const queue = open.toSorted(
    (a, b) => a.dueDate.localeCompare(b.dueDate) || a.number.localeCompare(b.number),
  );
  const plan = planReadiness(
    queue.flatMap((order) =>
      (byOrder.get(order.id) ?? []).flatMap((row) => {
        const need = roundQuantity(row.required - row.issued);
        return need > 0 ? [{ orderId: order.id, itemId: row.itemId, need }] : [];
      }),
    ),
    [...stock.map((row) => ({ itemId: row.id, quantity: row.onHand, eta: today })), ...incoming],
    today,
    (itemId) => {
      const days = leadDays.get(itemId);
      return days ? addDays(today, days) : null;
    },
  );

  return queue.map((order) => {
    const { blockingItemId, ...ready } = plan.get(order.id) ?? {
      readyOn: today,
      shortageLines: 0,
      blockingItemId: null,
    };
    const blocking = blockingItemId ? itemById.get(blockingItemId) : undefined;
    return {
      ...order,
      ...ready,
      blockingItem: blocking ? { code: blocking.code, name: blocking.name } : null,
      risk: orderRisk({ dueDate: order.dueDate, ...ready }, today, warnDays),
    };
  });
}

export type OrderReadiness = Awaited<ReturnType<typeof listOrderReadiness>>[number];

/** Yetkazib beruvchilar va'dasiga qanchalik amal qiladi. Hozir kechikayotgan yuk ham hisobga kiradi. */
export async function rateSuppliers(ctx: Ctx, timeZone: string) {
  requirePermission(ctx, "analytics.view");
  requirePermission(ctx, "suppliers.view");
  const today = todayIn(timeZone);
  const arrival = sql`coalesce(${deliveries.receivedOn}, ${today}::date)`;
  const lateDays = sql`(${arrival} - ${deliveries.promisedDate})`;
  const judged = sql`(${deliveries.receivedOn} is not null or ${lateDays} > 0)`;
  return ctx.db
    .select({
      id: suppliers.id,
      name: suppliers.name,
      total: sql<number>`count(*) filter (where ${judged})`.mapWith(Number),
      late: sql<number>`count(*) filter (where ${lateDays} > 0)`.mapWith(Number),
      averageLateDays:
        sql<number>`coalesce(round(avg(${lateDays}) filter (where ${lateDays} > 0)), 0)`.mapWith(
          Number,
        ),
    })
    .from(deliveries)
    .innerJoin(suppliers, eq(suppliers.id, deliveries.supplierId))
    .groupBy(suppliers.id)
    .having(sql`count(*) filter (where ${judged}) > 0`)
    .orderBy(
      sql`count(*) filter (where ${lateDays} > 0)::numeric / count(*) filter (where ${judged}) desc`,
      asc(suppliers.name),
    );
}

export interface FloorLoad {
  stage: Stage;
  total: number;
  /** Tiqilib qolgan zayavkalar, yetkazish qavatida esa muddati ötgan yuklar. */
  stuck: number;
}

export async function getDashboard(ctx: Ctx, timeZone: string) {
  requirePermission(ctx, "analytics.view");
  const today = todayIn(timeZone);
  const [{ stuckDays }, rows, open, orders, supplierRatings, lowStock] = await Promise.all([
    getSettings(ctx),
    listRequisitions(ctx),
    listOpenDeliveries(ctx, timeZone),
    listOrderReadiness(ctx, timeZone),
    rateSuppliers(ctx, timeZone),
    listReplenishment(ctx),
  ]);
  const waiting = rows.map((row) => ({
    ...row,
    ...stageWait(row.stage, todayIn(timeZone, row.stageEnteredAt), today, stuckDays),
  }));
  const byTone = (tone: "ok" | "warn" | "late") => open.filter((row) => row.deadline.tone === tone);
  const late = byTone("late");

  const floors: FloorLoad[] = WORK_STAGES.map((stage) => {
    const here = waiting.filter((row) => row.stage === stage);
    return { stage, total: here.length, stuck: here.filter((row) => row.stuck).length };
  });
  floors.push({ stage: "delivery", total: open.length, stuck: late.length });

  return {
    floors,
    deliveries: { late, warn: byTone("warn"), ok: byTone("ok") },
    stuck: waiting.filter((row) => row.stuck).toSorted((a, b) => b.days - a.days),
    orders,
    supplierRatings,
    lowStockCount: lowStock.length,
  };
}

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;
