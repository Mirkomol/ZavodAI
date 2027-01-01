import { useTranslations } from "next-intl";

interface SourceLabelProps {
  source: "order" | "minStock" | "manual";
  orderNumber: string | null;
}

export function SourceLabel({ source, orderNumber }: SourceLabelProps) {
  const t = useTranslations("requisitions");
  if (source === "order") return t("sourceOrder", { order: orderNumber ?? "" });
  return t(source === "minStock" ? "sourceMinStock" : "sourceManual");
}
