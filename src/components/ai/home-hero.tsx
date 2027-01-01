import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { refreshReportAction } from "@/app/(app)/analyst/actions";
import { ActionForm } from "@/components/action-form";
import { Moment } from "@/components/day";
import { toLocale } from "@/i18n/locales";
import { getModel } from "@/modules/ai/provider";
import { ANALYST_HREF, getLatestReport } from "@/modules/ai/reports";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { ActionList } from "./action-list";
import { AiOrb } from "./ai-orb";
import { Chat } from "./chat";
import { NoteText } from "./note-text";

const TOP_ACTIONS = 5;

/** Bosh sahifaning birinchi oynasi: AI xulosasi, savol berish va avval nima qilish kerakligi. */
export async function HomeHero() {
  const ctx = await requireCtx();
  const { role, name } = ctx.actor;
  const canSeeReport = can(role, "analytics.view");
  const [t, locale, report] = await Promise.all([
    getTranslations(),
    getLocale().then(toLocale),
    canSeeReport ? getLatestReport(ctx, "daily") : null,
  ]);
  const note = report?.note?.[locale];

  return (
    <section
      aria-label={t("nav.analyst")}
      className="ai-surface grid grid-cols-1 gap-6 p-5 md:p-7 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:gap-8"
    >
      <div className="grid min-w-0 grid-cols-1 content-start gap-5">
        <Link href={ANALYST_HREF} className="flex w-fit items-center gap-3">
          <AiOrb />
          <span className="leading-tight">
            <span className="block font-semibold">{t("nav.analyst")}</span>
            {report && note ? (
              <span className="text-sm text-white/85">
                <Moment value={report.updatedAt} />
              </span>
            ) : null}
          </span>
        </Link>
        <div className="grid gap-2.5">
          <h1>{t("home.greeting", { name })}</h1>
          <div className="text-[1.0625rem] leading-relaxed [&_a]:text-white [&_a]:underline [&_a]:decoration-white/50 [&_a]:underline-offset-4">
            {note ? (
              <NoteText text={note.summary} links={report?.links} />
            ) : (
              <p className="max-w-prose">{t(`home.hints.${role}`)}</p>
            )}
          </div>
        </div>
        {getModel() ? <Chat /> : <p className="max-w-prose text-sm">{t("analyst.off")}</p>}
      </div>
      {canSeeReport ? (
        <div className="flex flex-col gap-4 rounded-[1.25rem] bg-sheet p-5 text-ink">
          <h2>{t("analyst.whatToDo")}</h2>
          {note && note.actions.length > 0 ? (
            <ActionList actions={note.actions.slice(0, TOP_ACTIONS)} links={report?.links} />
          ) : (
            <p className="text-steel-700">{t(note ? "dashboard.calm" : "analyst.noReport")}</p>
          )}
          <div className="mt-auto flex flex-wrap items-start justify-between gap-3 border-t border-steel-200 pt-4">
            <ActionForm
              action={refreshReportAction}
              submitLabel={t("analyst.refreshShort")}
              variant="secondary"
            >
              <input type="hidden" name="kind" value="daily" />
            </ActionForm>
            <Link
              href={ANALYST_HREF}
              className="flex h-9 items-center gap-1 text-sm font-medium text-blueprint hover:underline"
            >
              {t("analyst.fullReport")}
              <ChevronRight aria-hidden className="size-4" />
            </Link>
          </div>
        </div>
      ) : null}
    </section>
  );
}
