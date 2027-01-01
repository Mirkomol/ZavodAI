import { addDays } from "@/lib/dates";
import { roundQuantity } from "@/lib/quantity";
import type { Unit } from "@/modules/catalog/units";

export interface CheckLine {
  itemId: string;
  unit: Unit;
  quantity: number;
  /** Taklifdagi yoki odatdagi yetkazish muddati. */
  leadTimeDays: number | null;
}

export interface CheckInput {
  source: "order" | "minStock" | "manual";
  today: string;
  orderDueDate: string | null;
  lines: CheckLine[];
  /** Shu zayavka bölmaganida sotib olinishi kerak bölgan miqdor: buyurtma yoki minimal qoldiq uchun. */
  needed: ReadonlyMap<string, number>;
  /** Boshqa zayavkalar bilan birga minimal qoldiqdan ortib qoladigan miqdor. */
  spare: ReadonlyMap<string, number>;
  /** Ayni maqsadda ochilgan boshqa ochiq zayavkalar raqami. */
  duplicates: ReadonlyMap<string, string[]>;
  /** Avvalgi zayavkalardagi miqdorlar. */
  history: ReadonlyMap<string, number[]>;
}

export const FINDING_KINDS = [
  "forgotten",
  "short",
  "late",
  "duplicate",
  "excess",
  "alreadyHave",
  "unusual",
  "fractional",
] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];

export interface Finding {
  kind: FindingKind;
  itemId: string;
  quantity?: number;
  /** Solishtiriladigan miqdor: kerak, bor yoki odatdagi. */
  expected?: number;
  numbers?: string[];
  date?: string;
}

/** Qadoq va zaxira uchun odatiy ortiqcha. Undan oshsa ogohlantiriladi. */
const EXCESS_TOLERANCE = 0.1;
const UNUSUAL_RATIO = 3;
const MIN_HISTORY = 3;
const WHOLE_UNITS: readonly Unit[] = ["pcs", "set"];

function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  return sorted.length % 2 ? upper : roundQuantity(((sorted[middle - 1] ?? 0) + upper) / 2);
}

/** Zayavkadagi unutilgan, kam, ortiqcha, takror va odatdan farqli miqdorlarni topadi. */
export function checkRequisition(input: CheckInput): Finding[] {
  const { source, needed, lines } = input;
  const findings: Finding[] = [];
  const listed = new Set(lines.map((line) => line.itemId));

  if (source === "order") {
    for (const [itemId, expected] of needed) {
      if (expected > 0 && !listed.has(itemId))
        findings.push({ kind: "forgotten", itemId, expected });
    }
  }

  for (const { itemId, unit, quantity, leadTimeDays } of lines) {
    const add = (kind: FindingKind, extra: Omit<Finding, "kind" | "itemId"> = {}) =>
      findings.push({ kind, itemId, quantity, ...extra });

    if (source === "manual") {
      const spare = input.spare.get(itemId) ?? 0;
      if (spare >= quantity) add("alreadyHave", { expected: spare });
    } else {
      const expected = needed.get(itemId) ?? 0;
      if (source === "order" && quantity < expected) add("short", { expected });
      if (quantity > roundQuantity(expected * (1 + EXCESS_TOLERANCE))) add("excess", { expected });
    }

    const numbers = input.duplicates.get(itemId);
    if (numbers?.length) add("duplicate", { numbers });

    const history = input.history.get(itemId) ?? [];
    if (source !== "order" && history.length >= MIN_HISTORY) {
      const usual = median(history);
      if (quantity >= usual * UNUSUAL_RATIO || quantity * UNUSUAL_RATIO <= usual) {
        add("unusual", { expected: usual });
      }
    }

    if (WHOLE_UNITS.includes(unit) && !Number.isInteger(quantity)) add("fractional");

    if (input.orderDueDate && leadTimeDays !== null) {
      const arrives = addDays(input.today, leadTimeDays);
      if (arrives > input.orderDueDate) add("late", { date: arrives });
    }
  }
  return findings.toSorted((a, b) => FINDING_KINDS.indexOf(a.kind) - FINDING_KINDS.indexOf(b.kind));
}
