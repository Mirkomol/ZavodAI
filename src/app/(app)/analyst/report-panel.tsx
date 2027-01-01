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
        <nav aria-label={t("report")} className="segmented">
          {REPORT_KINDS.map((item) => (
            <Link
              key={item}
              href={`/analyst?kind=${item}`}
              aria-current={item === kind ? "page" : undefined}
            >
              {t(item)}
            </Link>
          ))}
        </nav>
      </div>
      {report && totals ? (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="grid content-start gap-4">
            <p className="text-sm text-steel-700">{t("asOf", { day: formatDay(report.day) })}</p>
            {report.note ? (
              <NoteView note={report.note[locale]} links={report.links} />
            ) : (
              <p>{t(calm ? "calm" : "noNote")}</p>
            )}
          </div>
          <section>
            <h3 className="mb-2.5 font-semibold">{t("numbers")}</h3>
            <dl className="divide-y divide-steel-200 rounded-control bg-steel-50 px-4">
              {TOTALS.map((key) => (
                <div key={key} className="flex items-baseline justify-between gap-4 py-2">
                  <dt className="text-sm">{t(`totals.${key}`)}</dt>
                  <dd
                    className={cn(
                      "font-display text-lg font-bold",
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
