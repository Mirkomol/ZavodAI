import { roundQuantity } from "@/lib/quantity";

export interface StockPosition {
  onHand: number;
  /** Ochiq buyurtmalar uchun kerak, lekin hali skladdan berilmagan miqdor. */
  reserved: number;
  /** Ochiq zayavkalarda söralgan va hali yetib kelmagan miqdor. */
  incoming: number;
  minStock: number;
}

/** Erkin qoldiq manfiy bölishi mumkin: bu buyurtmalarga yetmayotgan miqdor. */
export function freeStock(position: Pick<StockPosition, "onHand" | "reserved">): number {
  return roundQuantity(position.onHand - position.reserved);
}

/**
 * Bitta buyurtma uchun sotib olinadigan miqdor.
 * Qoldiq va yöldagi yuk avval muddati yaqinroq buyurtmalarga ajratiladi (`reservedAhead`),
 * shuning uchun buyurtmalar böyicha yiğindi umumiy yetishmovchilikka teng chiqadi.
 */
export function orderShortage(
  need: number,
  supply: { onHand: number; incoming: number; reservedAhead: number },
): number {
  const available = Math.max(0, supply.onHand + supply.incoming - supply.reservedAhead);
  return roundQuantity(Math.max(0, need - available));
}

/** Barcha buyurtmalar ta'minlangandan keyin qoldiqni minimal darajaga yetkazish uchun kerak miqdor. */
export function replenishment(position: StockPosition): number {
  const projected = position.onHand + position.incoming - position.reserved;
  return roundQuantity(Math.max(0, position.minStock - projected));
}

export type StockStatus = "ok" | "low" | "short";

export function stockStatus(position: StockPosition): StockStatus {
  const free = freeStock(position);
  if (free < 0) return "short";
  return free < position.minStock ? "low" : "ok";
}
