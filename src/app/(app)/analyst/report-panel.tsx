import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { NoteView } from "@/components/ai/note-view";
import { Panel } from "@/components/ui/page";
import { toLocale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/dates";
import { getLatestReport } from "@/modules/ai/reports";
import { REPORT_KINDS, type ReportKind } from "@/modules/ai/schema";
import { requireCtx } from "@/modules/identity/session";
import { refreshReportAction } from "./actions";

const TOTALS = [
  "lateDeliveries",
  "stuckRequisitions",
  "ordersAtRisk",
  "deliveriesDueSoon",
  "itemsBelowMinimum",
  "requisitionsOpened",
  "deliveriesReceived",
] as const;
/** Bular noldan katta bölsa aralashish kerak. */
const ALARMS: readonly string[] = ["lateDeliveries", "stuckRequisitions", "ordersAtRisk"];

export async function ReportPanel({ kind }: { kind: ReportKind }) {
  const ctx = await requireCtx();
  const locale = toLocale(await getLocale());
  const [t, report] = await Promise.all([getTranslations("analyst"), getLatestReport(ctx, kind)]);
  const totals = report?.facts.totals;
  const calm = totals && ALARMS.every((key) => totals[key as keyof typeof totals] === 0);
  return (
    <Panel>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2>{t("report")}</h2>
        <nav className="flex gap-1 text-sm">
          {REPORT_KINDS.map((item) => (
            <Link
              key={item}
              href={`/analyst?kind=${item}`}
              aria-current={item === kind ? "page" : undefined}
              className={cn(
                "rounded px-3 py-1.5",
                item === kind
                  ? "bg-blueprint-soft font-medium text-blueprint"
                  : "hover:bg-steel-100",
              )}
            >
              {t(item)}
            </Link>
          ))}
        </nav>
      </div>
      {report && totals ? (
        <div className="grid gap-5">
          <p className="text-sm text-steel-700">{t("asOf", { day: formatDay(report.day) })}</p>
          {report.note ? (
            <NoteView note={report.note[locale]} links={report.links} />
          ) : (
            <p>{t(calm ? "calm" : "noNote")}</p>
          )}
          <section>
            <h3 className="mb-2 font-semibold">{t("numbers")}</h3>
            <dl className="divide-y divide-steel-100 border-y border-steel-200 text-sm">
              {TOTALS.map((key) => (
                <div key={key} className="flex justify-between gap-4 py-1.5">
                  <dt>{t(`totals.${key}`)}</dt>
                  <dd
                    className={cn(
                      "font-medium tabular-nums",
                      ALARMS.includes(key) && totals[key] > 0 && "text-late",
                    )}
                  >
                    {totals[key]}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      ) : (
        <p className="max-w-prose text-steel-700">{t("noReport")}</p>
      )}
      <ActionForm
        key={kind}
        action={refreshReportAction}
        submitLabel={t("refresh")}
        variant="secondary"
        className="mt-5"
      >
        <input type="hidden" name="kind" value={kind} />
      </ActionForm>
    </Panel>
  );
}
