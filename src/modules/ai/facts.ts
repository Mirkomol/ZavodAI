import { count, gte } from "drizzle-orm";
import { addDays, todayIn } from "@/lib/dates";
import { type Dashboard, getDashboard } from "@/modules/analytics/service";
import { deliveries } from "@/modules/deliveries/schema";
import { deliveryHref } from "@/modules/deliveries/service";
import type { Ctx } from "@/modules/identity/context";
import { requisitions } from "@/modules/requisitions/schema";
import { requisitionHref } from "@/modules/requisitions/service";
import type { ReportKind } from "./schema";

/*
  Tashqi AI xizmatiga chiqadigan ma'lumot faqat shu yerda va tools.ts da yiğiladi.
  Har maydon nomma-nom yoziladi: narx, mijoz, xodim ismi va erkin izohlar hech qachon kirmaydi.
*/

export type Links = Record<string, string>;
const MAX_ROWS = 10;

export const orderHref = (id: string) => `/orders/${id}`;

export const deliveryFact = (row: Dashboard["deliveries"]["late"][number]) => ({
  number: row.number,
  supplier: row.supplierName,
  requisition: row.requisitionNumber,
  order: row.orderNumber,
  stage: row.stage,
  expectedOn: row.expectedDate,
  promisedOn: row.promisedDate,
  daysLeft: row.deadline.daysLeft >= 0 ? row.deadline.daysLeft : undefined,
  daysLate: row.deadline.daysLeft < 0 ? -row.deadline.daysLeft : undefined,
});

/** Ulguradigan buyurtmada muammo maydonlari yöq: "risk: none" ni yengil model xavf deb tushungan. */
export const orderFact = (row: Dashboard["orders"][number]) => ({
  number: row.number,
  product: row.productName,
  quantity: row.quantity,
  dueOn: row.dueDate,
  partsReadyOn: row.readyOn,
  onTime: row.risk === "none",
  ...(row.risk === "none"
    ? {}
    : {
        problem: row.risk,
        notOrderedLines: row.shortageLines,
        blockingItem: row.blockingItem && `${row.blockingItem.code} ${row.blockingItem.name}`,
      }),
});

const stuckFact = (row: Dashboard["stuck"][number]) => ({
  number: row.number,
  stage: row.stage,
  days: row.days,
  order: row.orderNumber,
});

export const supplierFact = (row: Dashboard["supplierRatings"][number]) => ({
  name: row.name,
  deliveries: row.total,
  late: row.late,
  averageDaysLate: row.averageLateDays,
});

/** Hisobot raqamlari va hujjatlarga havolalar. */
export async function collectFacts(ctx: Ctx, timeZone: string, kind: ReportKind) {
  const today = todayIn(timeZone);
  const since = addDays(today, kind === "daily" ? -1 : -7);
  const [data, [opened], [received]] = await Promise.all([
    getDashboard(ctx, timeZone),
    ctx.db
      .select({ total: count() })
      .from(requisitions)
      .where(gte(requisitions.createdAt, new Date(`${since}T00:00:00Z`))),
    ctx.db.select({ total: count() }).from(deliveries).where(gte(deliveries.receivedOn, since)),
  ]);
  const { late, warn } = data.deliveries;
  const risky = data.orders.filter((order) => order.risk !== "none");
  const lateSuppliers = data.supplierRatings.filter((supplier) => supplier.late > 0);

  const facts = {
    today,
    since,
    totals: {
      lateDeliveries: late.length,
      deliveriesDueSoon: warn.length,
      stuckRequisitions: data.stuck.length,
      ordersAtRisk: risky.length,
      openOrders: data.orders.length,
      itemsBelowMinimum: data.lowStockCount,
      requisitionsOpened: opened?.total ?? 0,
      deliveriesReceived: received?.total ?? 0,
    },
    lateDeliveries: late.slice(0, MAX_ROWS).map(deliveryFact),
    deliveriesDueSoon: warn.slice(0, MAX_ROWS).map(deliveryFact),
    stuckRequisitions: data.stuck.slice(0, MAX_ROWS).map(stuckFact),
    ordersAtRisk: risky.slice(0, MAX_ROWS).map(orderFact),
    lateSuppliers: lateSuppliers.slice(0, MAX_ROWS).map(supplierFact),
  };
  const links: Links = Object.fromEntries([
    ...[...late, ...warn].flatMap((row) => [
      [row.number, deliveryHref(row.id)],
      [row.requisitionNumber, requisitionHref(row.requisitionId)],
    ]),
    ...data.stuck.map((row) => [row.number, requisitionHref(row.id)]),
    ...data.orders.map((row) => [row.number, orderHref(row.id)]),
  ]);
  return { facts, links };
}

export type ReportFacts = Awaited<ReturnType<typeof collectFacts>>["facts"];
