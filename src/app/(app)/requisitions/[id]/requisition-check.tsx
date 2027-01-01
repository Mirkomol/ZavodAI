import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { NoteView } from "@/components/ai/note-view";
import { Panel } from "@/components/ui/page";
import { toLocale } from "@/i18n/locales";
import { formatDay } from "@/lib/dates";
import { env } from "@/lib/env";
import { findRequisitionNote } from "@/modules/ai/notes";
import { getModel } from "@/modules/ai/provider";
import { type RequisitionFinding, reviewRequisition } from "@/modules/analytics/requisition-check";
import { requireCtx } from "@/modules/identity/session";
import type { RequisitionDetail } from "@/modules/requisitions/service";
import { explainAction } from "../actions";

function FindingText({
  finding,
  show,
}: {
  finding: RequisitionFinding;
  show: (n: number) => string;
}) {
  const t = useTranslations();
  return t(`check.kinds.${finding.kind}`, {
    quantity: show(finding.quantity ?? 0),
    expected: show(finding.expected ?? 0),
    unit: t(`units.${finding.unit}`),
    numbers: finding.numbers?.join(", ") ?? "",
    date: finding.date ? formatDay(finding.date) : "",
    dueDate: finding.dueDate ? formatDay(finding.dueDate) : "",
  });
}

/** Xatolarni qoidalar topadi va har doim körinadi. AI izohi sörov bilan olinadi. */
export async function RequisitionCheck({ requisition }: { requisition: RequisitionDetail }) {
  const ctx = await requireCtx();
  const locale = toLocale(await getLocale());
  const [t, format, findings] = await Promise.all([
    getTranslations("check"),
    getFormatter(),
    reviewRequisition(ctx, requisition, env().APP_TIMEZONE),
  ]);
  if (findings.length === 0)
    return (
      <p className="card flex items-center gap-2.5 px-5 py-3.5 font-medium text-ok">
        <CircleCheck aria-hidden className="size-5 shrink-0" />
        {t("clean")}
      </p>
    );
  const note = await findRequisitionNote(ctx, requisition, findings, locale);
  const show = (value: number) => format.number(value, { maximumFractionDigits: 3 });

  return (
    <Panel className="border-warn-mark">
      <h2 className="mb-3">{t("title")}</h2>
      <ul className="grid gap-2">
        {findings.map((finding) => (
          <li key={`${finding.kind}.${finding.itemId}`} className="text-sm">
            <span className="font-medium">{finding.code}</span> {finding.name}
            <span className="block text-steel-700">
              <FindingText finding={finding} show={show} />
            </span>
          </li>
        ))}
      </ul>
      {note ? (
        <div className="mt-4 border-t border-steel-200 pt-4">
          <NoteView note={note} />
        </div>
      ) : getModel() ? (
        <ActionForm
          action={explainAction}
          submitLabel={t("explain")}
          variant="secondary"
          className="mt-4"
        >
          <input type="hidden" name="id" value={requisition.id} />
        </ActionForm>
      ) : null}
    </Panel>
  );
}
