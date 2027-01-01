import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonStyles } from "./ui/button";

interface ExcelLinkProps {
  kind: "items" | "stock" | "bom" | "requisition";
  id?: string;
  label?: string;
}

/** Oddiy `<a>`: Link oldindan yuklab, keraksiz eksport ochib qöyadi. */
export function ExcelLink({ kind, id, label }: ExcelLinkProps) {
  const t = useTranslations("excel");
  const query = new URLSearchParams({ kind, ...(id ? { id } : {}) });
  return (
    <a
      href={`/api/excel/export?${query}`}
      download
      className={buttonStyles({ variant: "secondary" })}
    >
      <Download aria-hidden className="size-4" />
      {label ?? t("download")}
    </a>
  );
}
