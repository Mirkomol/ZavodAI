import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { type Stage, WORK_STAGES } from "@/modules/requisitions/domain/workflow";

const FLOORS: Stage[] = [...WORK_STAGES, "delivery", "completed"];

/** Lift shaxtasi: zayavka pastdan (planchi) tepaga (sklad) kötariladi, kabina hozirgi qavatda turadi. */
export function StageShaft({ stage }: { stage: Stage }) {
  const t = useTranslations();
  const current = FLOORS.indexOf(stage);
  return (
    <ol
      aria-label={t("requisitions.path")}
      className="flex w-full flex-col-reverse border-x-4 border-double border-steel-300 bg-sheet xl:w-52"
    >
      {FLOORS.map((floor, index) => {
        const isCurrent = index === current;
        const passed = index < current;
        return (
          <li
            key={floor}
            aria-current={isCurrent ? "step" : undefined}
            className="flex h-9 items-center border-t border-steel-200 px-1.5 first:border-b xl:h-12"
          >
            <span
              className={cn(
                "flex h-7 w-full items-center gap-3 rounded-sm px-2.5 text-sm xl:h-9",
                isCurrent && "bg-blueprint font-medium text-white",
                passed && "text-ink",
                !isCurrent && !passed && "text-steel-500",
              )}
            >
              <span className="w-4 text-center font-display text-xl font-bold">{index + 1}</span>
              {t(`stages.${floor}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
