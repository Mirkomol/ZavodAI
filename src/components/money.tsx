import { useFormatter } from "next-intl";
import type { Currency } from "@/modules/requisitions/currencies";

export function Money({ value, currency }: { value: number; currency: Currency }) {
  const format = useFormatter();
  return (
    <span className="whitespace-nowrap">
      {format.number(value, { maximumFractionDigits: 2 })}{" "}
      <span className="text-steel-500">{currency}</span>
    </span>
  );
}
