import { type Tool, tool } from "ai";
import { z } from "zod";
import { todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { reviewRequisition } from "@/modules/analytics/requisition-check";
import { listOrderReadiness, rateSuppliers } from "@/modules/analytics/service";
import {
  deliveryHref,
  getDelivery,
  listOpenDeliveries,
  listReceivedDeliveries,
} from "@/modules/deliveries/service";
import type { Ctx } from "@/modules/identity/context";
import { can, type Permission } from "@/modules/identity/roles";
import { listStock } from "@/modules/inventory/service";
import { getOrder, listOrders } from "@/modules/orders/service";
import { STAGES } from "@/modules/requisitions/domain/workflow";
import { getRequisition, listRequisitions, requisitionHref } from "@/modules/requisitions/service";
import {
  collectFacts,
  deliveryFact,
  type Links,
  orderFact,
  orderHref,
  supplierFact,
} from "./facts";

/** Vosita javobi: `data` modelga ketadi, `links` esa faqat sahifaga (havolani kod qöyadi). */
export interface ToolAnswer {
  data: unknown;
  links: Links;
}

const MAX_ROWS = 30;
const number = z.object({ number: z.string().describe("Record number, for example Z-0001") });
const none = z.object({});

const sameNumber = (wanted: string) => (row: { number: string }) =>
  row.number.toUpperCase() === wanted.trim().toUpperCase();
const linksOf = <T extends { id: string; number: string }>(
  rows: T[],
  href: (id: string) => string,
) => Object.fromEntries(rows.map((row) => [row.number, href(row.id)]));
const NOT_FOUND: ToolAnswer = { data: { error: "No such record" }, links: {} };
const page = <T>(rows: T[]) => ({ total: rows.length, rows: rows.slice(0, MAX_ROWS) });

/**
 * Chat vositalari. Hammasi faqat öqiydi va sayt servislari orqali ishlaydi,
 * shuning uchun model xodimning özi körmaydigan narsani ola olmaydi.
 */
export function chatTools(ctx: Ctx, timeZone: string): Record<string, Tool> {
  const define = <I extends z.ZodType>(
    permission: Permission,
    description: string,
    inputSchema: I,
    run: (input: z.infer<I>) => Promise<ToolAnswer>,
  ) =>
    can(ctx.actor.role, permission)
      ? tool({
          description,
          inputSchema: inputSchema as z.ZodType<z.infer<I>>,
          execute: async (input): Promise<ToolAnswer> => {
            try {
              return await run(input);
            } catch (error) {
              if (error instanceof AppError) return { data: { error: error.code }, links: {} };
              console.error(error);
              return { data: { error: "unavailable" }, links: {} };
            }
          },
          toModelOutput: ({ output }) => ({
            type: "json",
            value: JSON.parse(JSON.stringify(output.data)),
          }),
        })
      : null;

  const all: Record<string, Tool | null> = {
    getOverview: define(
      "analytics.view",
      "Current supply situation: totals, late deliveries, stuck requisitions, orders at risk, late suppliers. Start here for general questions.",
      none,
      async () => {
        const { facts, links } = await collectFacts(ctx, timeZone, "weekly");
        return { data: facts, links };
      },
    ),
    listRequisitions: define(
      "requisitions.view",
      "Purchase requisitions with their current stage. Without a stage returns all open ones.",
      z.object({ stage: z.enum(STAGES).optional() }),
      async ({ stage }) => {
        const rows = await listRequisitions(ctx, stage ? { stages: [stage] } : {});
        return {
          data: page(
            rows.map((row) => ({
              number: row.number,
              stage: row.stage,
              inStageSince: todayIn(timeZone, row.stageEnteredAt),
              openedOn: todayIn(timeZone, row.createdAt),
              order: row.orderNumber,
              lines: row.lineCount,
            })),
          ),
          links: linksOf(rows, requisitionHref),
        };
      },
    ),
    getRequisition: define(
      "requisitions.view",
      "One requisition: items, quantities, received amounts and problems found by automatic checks.",
      number,
      async (input) => {
        const rows = await listRequisitions(ctx, { stages: [...STAGES] });
        const row = rows.find(sameNumber(input.number));
        if (!row) return NOT_FOUND;
        const detail = await getRequisition(ctx, row.id);
        const findings = await reviewRequisition(ctx, detail, timeZone);
        return {
          data: {
            number: row.number,
            stage: detail.stage,
            inStageSince: todayIn(timeZone, detail.stageEnteredAt),
            order: detail.orderNumber,
            lines: detail.lines.map((line) => ({
              item: `${line.code} ${line.name}`,
              unit: line.unit,
              quantity: line.quantity,
              received: line.received,
              supplier: line.supplierName,
              leadTimeDays: line.leadTimeDays,
            })),
            problems: findings.map(({ kind, code, quantity, expected, numbers, date }) => ({
              problem: kind,
              item: code,
              requested: quantity,
              expected,
              otherRequisitions: numbers,
              arrivesOn: date,
            })),
          },
          links: linksOf([row], requisitionHref),
        };
      },
    ),
    listDeliveries: define(
      "deliveries.view",
      "Deliveries with expected dates. state: open = on the way, late = past due, received = already arrived.",
      z.object({ state: z.enum(["open", "late", "received"]) }),
      async ({ state }) => {
        const rows =
          state === "received"
            ? (await listReceivedDeliveries(ctx, timeZone)).toReversed()
            : (await listOpenDeliveries(ctx, timeZone)).filter(
                (row) => state === "open" || row.deadline.tone === "late",
              );
        return {
          data: page(
            rows.map((row) =>
              state === "received"
                ? {
                    number: row.number,
                    supplier: row.supplierName,
                    promisedOn: row.promisedDate,
                    receivedOn: row.receivedOn,
                  }
                : deliveryFact(row),
            ),
          ),
          links: linksOf(rows, deliveryHref),
        };
      },
    ),
    getDelivery: define(
      "deliveries.view",
      "One delivery: what is inside, what has arrived, expected date.",
      z.object({ number: z.string().describe("Delivery number, for example Y-0001") }),
      async (input) => {
        const rows = [
          ...(await listOpenDeliveries(ctx, timeZone)),
          ...(await listReceivedDeliveries(ctx, timeZone)),
        ];
        const row = rows.find(sameNumber(input.number));
        if (!row) return NOT_FOUND;
        const { lines } = await getDelivery(ctx, row.id, timeZone);
        return {
          data: {
            ...deliveryFact(row),
            receivedOn: row.receivedOn,
            lines: lines.map((line) => ({
              item: `${line.code} ${line.name}`,
              unit: line.unit,
              quantity: line.quantity,
              received: line.received,
            })),
          },
          links: {
            ...linksOf([row], deliveryHref),
            [row.requisitionNumber]: requisitionHref(row.requisitionId),
          },
        };
      },
    ),
    listOrders: define(
      "catalog.view",
      "Open production orders with due dates, and when all parts will be ready if you may see it.",
      none,
      async () => {
        if (can(ctx.actor.role, "analytics.view")) {
          const rows = await listOrderReadiness(ctx, timeZone);
          return { data: page(rows.map(orderFact)), links: linksOf(rows, orderHref) };
        }
        const rows = (await listOrders(ctx)).filter((row) => row.status === "open");
        return {
          data: page(
            rows.map((row) => ({
              number: row.number,
              product: row.productName,
              quantity: row.quantity,
              dueOn: row.dueDate,
            })),
          ),
          links: linksOf(rows, orderHref),
        };
      },
    ),
    getOrder: define(
      "catalog.view",
      "One production order: every part with required, issued, in stock, on the way and still missing amounts.",
      z.object({ number: z.string().describe("Order number as shown by listOrders") }),
      async (input) => {
        const row = (await listOrders(ctx)).find(sameNumber(input.number));
        if (!row) return NOT_FOUND;
        const order = await getOrder(ctx, row.id);
        return {
          data: {
            number: order.number,
            product: order.productName,
            quantity: order.quantity,
            dueOn: order.dueDate,
            parts: order.lines.map((line) => ({
              item: `${line.code} ${line.name}`,
              unit: line.unit,
              required: line.required,
              issued: line.issued,
              inStock: line.onHand,
              onTheWay: line.incoming,
              missing: line.shortage,
            })),
          },
          links: linksOf([row], orderHref),
        };
      },
    ),
    findItems: define(
      "catalog.view",
      "Search parts by code, name or category: stock, reserved for orders, on the way, minimum.",
      z.object({ search: z.string().describe("Part of a code or name; empty for all") }),
      async ({ search }) => {
        const rows = await listStock(ctx, { search: search.trim() });
        return {
          data: page(
            rows.map((row) => ({
              item: `${row.code} ${row.name}`,
              unit: row.unit,
              inStock: row.onHand,
              reserved: row.reserved,
              onTheWay: row.incoming,
              minimum: row.minStock,
            })),
          ),
          links: Object.fromEntries(
            rows.slice(0, MAX_ROWS).map((row) => [row.code, `/items/${row.id}`]),
          ),
        };
      },
    ),
    rateSuppliers: define(
      "analytics.view",
      "How reliable each supplier is: deliveries, how many were late, average delay.",
      none,
      async () => {
        const rows = await rateSuppliers(ctx, timeZone);
        return { data: page(rows.map(supplierFact)), links: {} };
      },
    ),
  };
  return Object.fromEntries(
    Object.entries(all).filter((entry): entry is [string, Tool] => entry[1] !== null),
  );
}
