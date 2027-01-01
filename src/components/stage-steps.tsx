import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { type Stage, WORK_STAGES } from "@/modules/requisitions/domain/workflow";

const STEPS: Exclude<Stage, "cancelled">[] = [...WORK_STAGES, "delivery", "completed"];

/** Zayavka yöli: ötilgan bosqichlar belgilangan, hozirgisi ajratilgan va nima bölayotgani yozilgan. */
export function StageSteps({ stage }: { stage: Exclude<Stage, "cancelled"> }) {
  const t = useTranslations();
  const current = STEPS.indexOf(stage);
  const done = stage === "completed";
  return (
    <section className="card grid gap-4 p-5">
      <ol aria-label={t("requisitions.path")} className="grid grid-cols-7">
        {STEPS.map((step, index) => {
          const passed = index < current || done;
          const isCurrent = index === current && !done;
          return (
            <li
              key={step}
              aria-current={index === current ? "step" : undefined}
              className="relative grid content-start justify-items-center gap-2"
            >
              {index > 0 ? (
                <span
                  aria-hidden
                  className={cn(
                    "absolute right-1/2 top-[0.9375rem] h-0.5 w-full",
                    index <= current ? "bg-blueprint" : "bg-steel-200",
                  )}
                />
              ) : null}
              <span
                aria-hidden
                className={cn(
                  "relative z-10 grid size-8 shrink-0 place-items-center rounded-full font-display text-sm font-bold",
                  passed && "bg-blueprint text-white",
                  isCurrent && "bg-sheet text-blueprint ring-3 ring-blueprint",
                  !passed && !isCurrent && "bg-steel-100 text-steel-500",
                )}
              >
                {passed ? <Check className="size-4" strokeWidth={3} /> : index + 1}
              </span>
              <span
                className={cn(
                  "sr-only text-center text-sm md:not-sr-only",
                  isCurrent && "font-semibold text-blueprint",
                  !passed && !isCurrent && "text-steel-500",
                )}
              >
                {t(`stages.${step}`)}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="rounded-control bg-blueprint-soft px-3.5 py-2.5 text-sm">
        {t(`stageHelp.${stage}`)}
      </p>
    </section>
  );
}
