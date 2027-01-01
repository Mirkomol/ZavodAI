import { useFormatter, useTranslations } from "next-intl";
import type { Unit } from "@/modules/catalog/units";

export function Quantity({ value, unit }: { value: number; unit?: Unit }) {
  const format = useFormatter();
  const units = useTranslations("units");
  return (
    <span className="whitespace-nowrap">
      {format.number(value, { maximumFractionDigits: 3 })}
      {unit ? <span className="text-steel-500"> {units(unit)}</span> : null}
    </span>
  );
}
