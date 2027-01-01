import { daysBetween } from "@/lib/dates";

export const DELIVERY_STAGES = ["production", "transit", "customs", "arrived", "received"] as const;
export type DeliveryStage = (typeof DELIVERY_STAGES)[number];

/** Mahalliy yetkazishda bojxona bosqichi yöq. */
export function deliveryPath(isImport: boolean): DeliveryStage[] {
  return DELIVERY_STAGES.filter((stage) => isImport || stage !== "customs");
}

export type DeadlineTone = "ok" | "warn" | "late";

export interface DeadlineInput {
  /** Yetkazib beruvchi va'da qilgan sana. Keyin özgarmaydi. */
  promisedDate: string;
  /** Snabjeniyening hozirgi taxmini. */
  expectedDate: string;
  /** Töliq qabul qilingan sana, hali kelmagan bölsa null. */
  receivedOn: string | null;
}

export interface Deadline {
  tone: DeadlineTone;
  /** Va'da qilingan sanagacha qolgan kun. Manfiy bölsa kechikkan. */
  daysLeft: number;
}

/**
 * Rang doim va'da qilingan sanaga qarab beriladi. Taxminiy sanani surish kechikishni
 * yashirmaydi: aksincha, taxmin va'dadan kech bölsa oldindan sariq böladi.
 */
export function deadline(input: DeadlineInput, today: string, warnDays: number): Deadline {
  const daysLeft = daysBetween(input.receivedOn ?? today, input.promisedDate);
  if (daysLeft < 0) return { tone: "late", daysLeft };
  if (input.receivedOn) return { tone: "ok", daysLeft };
  const slipping = daysBetween(input.promisedDate, input.expectedDate) > 0;
  return { tone: daysLeft <= warnDays || slipping ? "warn" : "ok", daysLeft };
}

export const deliveryNumber = (sequence: number) => `Y-${String(sequence).padStart(4, "0")}`;
