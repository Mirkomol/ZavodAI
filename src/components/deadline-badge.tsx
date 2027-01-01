import { useTranslations } from "next-intl";
import type { Deadline } from "@/modules/deliveries/domain/status";
import { Badge } from "./ui/badge";

export function DeadlineBadge({ deadline, received }: { deadline: Deadline; received: boolean }) {
  const t = useTranslations("deliveries");
  const late = -deadline.daysLeft;
  const text = received
    ? late > 0
      ? t("doneLate", { days: late })
      : t("doneOnTime")
    : late > 0
      ? t("daysLate", { days: late })
      : t("daysLeft", { days: deadline.daysLeft });
  return <Badge tone={deadline.tone}>{text}</Badge>;
}
