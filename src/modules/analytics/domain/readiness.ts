import { daysBetween } from "@/lib/dates";
import { roundQuantity } from "@/lib/quantity";

/** Buyurtmaga hali berilmagan detal. Röyxat buyurtma muddati böyicha tartiblangan bölishi kerak. */
export interface Demand {
  orderId: string;
  itemId: string;
  need: number;
}

export interface Supply {
  itemId: string;
  quantity: number;
  /** Detal skladda böladigan kun. Nomalum bölsa null. */
  eta: string | null;
}

export interface Readiness {
  /** Hamma detal yetib keladigan kun. Birorta detalning sanasi nomalum bölsa null. */
  readyOn: string | null;
  /** Hali hech kim buyurtma qilmagan detallar soni. */
  shortageLines: number;
  /** Buyurtmani ushlab turgan detal. */
  blockingItemId: string | null;
}

const byEta = (a: Supply, b: Supply) => (a.eta ?? "9999").localeCompare(b.eta ?? "9999");

/**
 * Qoldiq va kelayotgan yukni buyurtmalarga muddat navbati bilan taqsimlaydi.
 * `purchaseEta` hali buyurtma qilinmagan detal bugun olinsa qachon kelishini beradi.
 */
export function planReadiness(
  demands: Demand[],
  supplies: Supply[],
  today: string,
  purchaseEta: (itemId: string) => string | null,
): Map<string, Readiness> {
  const pool = new Map<string, Supply[]>();
  for (const supply of supplies.toSorted(byEta)) {
    const list = pool.get(supply.itemId) ?? [];
    list.push({ ...supply });
    pool.set(supply.itemId, list);
  }

  const result = new Map<string, Readiness>();
  for (const { orderId, itemId, need } of demands) {
    let remaining = need;
    let eta: string | null = today;
    for (const supply of pool.get(itemId) ?? []) {
      if (remaining <= 0) break;
      const taken = Math.min(remaining, supply.quantity);
      if (taken <= 0) continue;
      supply.quantity = roundQuantity(supply.quantity - taken);
      remaining = roundQuantity(remaining - taken);
      eta = supply.eta;
    }
    const short = remaining > 0;
    if (short) eta = purchaseEta(itemId);

    const order = result.get(orderId) ?? {
      readyOn: today,
      shortageLines: 0,
      blockingItemId: null,
    };
    if (short) order.shortageLines += 1;
    if (order.readyOn !== null && (eta === null || eta > order.readyOn)) {
      order.readyOn = eta;
      order.blockingItemId = itemId;
    }
    result.set(orderId, order);
  }
  return result;
}

export type OrderRisk = "overdue" | "partsLate" | "unknownDate" | "shortage" | "tight" | "none";

/** Eng oğir sabab qaytariladi. `overdue` va `partsLate` qizil, qolganlari sariq. */
export function orderRisk(
  order: { dueDate: string } & Pick<Readiness, "readyOn" | "shortageLines">,
  today: string,
  warnDays: number,
): OrderRisk {
  if (order.dueDate < today) return "overdue";
  if (order.readyOn === null) return "unknownDate";
  if (order.readyOn > order.dueDate) return "partsLate";
  if (order.shortageLines > 0) return "shortage";
  if (order.readyOn > today && daysBetween(order.readyOn, order.dueDate) <= warnDays) {
    return "tight";
  }
  return "none";
}

export function riskTone(risk: OrderRisk): "ok" | "warn" | "late" {
  if (risk === "none") return "ok";
  return risk === "overdue" || risk === "partsLate" ? "late" : "warn";
}
