"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Input, Select } from "@/components/ui/field";
import { CURRENCIES, type Currency } from "@/modules/requisitions/currencies";

interface QuoteFieldsProps {
  lineId: string;
  itemCode: string;
  suppliers: { id: string; name: string; leadTimeDays: number }[];
  initial: {
    supplierId: string | null;
    unitPrice: number | null;
    currency: Currency | null;
    leadTimeDays: number | null;
  };
}

/** Yetkazib beruvchi tanlansa, uning odatdagi muddati özi qöyiladi. */
export function QuoteFields({ lineId, itemCode, suppliers, initial }: QuoteFieldsProps) {
  const t = useTranslations();
  const leadTimeOf = (id: string) =>
    suppliers.find((supplier) => supplier.id === id)?.leadTimeDays.toString() ?? "";
  const [supplierId, setSupplierId] = useState(initial.supplierId ?? "");
  const [leadTime, setLeadTime] = useState(
    initial.leadTimeDays?.toString() ?? leadTimeOf(initial.supplierId ?? ""),
  );
  const label = (key: "supplier" | "price" | "currency" | "leadTime") =>
    `${t(`requisitions.${key}`)}: ${itemCode}`;

  return (
    <div className="flex gap-2">
      <Select
        name={`supplierId.${lineId}`}
        aria-label={label("supplier")}
        value={supplierId}
        onChange={(event) => {
          setSupplierId(event.target.value);
          setLeadTime(leadTimeOf(event.target.value));
        }}
        className="w-48"
      >
        <option value="">{t("common.notSet")}</option>
        {suppliers.map((supplier) => (
          <option key={supplier.id} value={supplier.id}>
            {supplier.name}
          </option>
        ))}
      </Select>
      <Input
        name={`unitPrice.${lineId}`}
        type="number"
        min={0}
        step="0.01"
        aria-label={label("price")}
        placeholder={t("requisitions.price")}
        defaultValue={initial.unitPrice ?? ""}
        className="w-28 text-right"
      />
      <Select
        name={`currency.${lineId}`}
        aria-label={label("currency")}
        defaultValue={initial.currency ?? "USD"}
        className="w-20"
      >
        {CURRENCIES.map((currency) => (
          <option key={currency}>{currency}</option>
        ))}
      </Select>
      <Input
        name={`leadTimeDays.${lineId}`}
        type="number"
        min={1}
        max={365}
        aria-label={label("leadTime")}
        value={leadTime}
        onChange={(event) => setLeadTime(event.target.value)}
        className="w-20 text-right"
      />
    </div>
  );
}
