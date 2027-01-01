import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { type DeliveryStage, deliveryPath } from "@/modules/deliveries/domain/status";

/** Yukning yöli: ötilgan bosqichlar töldirilgan, hozirgisi nomi bilan. */
export function DeliveryTrack({ stage, isImport }: { stage: DeliveryStage; isImport: boolean }) {
  const t = useTranslations("deliveryStages");
  const path = deliveryPath(isImport);
  const current = path.indexOf(stage);
  return (
    <div className="min-w-36">
      <p className="mb-1.5">{t(stage)}</p>
      <div aria-hidden className="flex gap-1">
        {path.map((step, index) => (
          <span
            key={step}
            className={cn(
              "h-1.5 flex-1 rounded-full",
              index <= current ? "bg-blueprint" : "bg-steel-200",
            )}
          />
        ))}
      </div>
    </div>
  );
}
