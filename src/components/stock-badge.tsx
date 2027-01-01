import { useTranslations } from "next-intl";
import {
  type StockPosition,
  type StockStatus,
  stockStatus,
} from "@/modules/inventory/domain/planning";
import { Badge, type Tone } from "./ui/badge";

const TONE: Record<StockStatus, Tone> = { ok: "ok", low: "warn", short: "late" };

export function StockBadge({ position }: { position: StockPosition }) {
  const t = useTranslations("stock");
  const status = stockStatus(position);
  return <Badge tone={TONE[status]}>{t(status)}</Badge>;
}
