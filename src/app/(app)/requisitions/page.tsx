import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { RequisitionTable } from "@/components/requisition-table";
import { buttonStyles } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/ui/page";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { isWaitingFor, listRequisitions } from "@/modules/requisitions/service";
import { getSettings } from "@/modules/settings/service";
import { createManualAction, createReplenishmentAction } from "./actions";

interface RequisitionsPageProps {
  searchParams: Promise<{ closed?: string }>;
}

export default async function RequisitionsPage({ searchParams }: RequisitionsPageProps) {
  const ctx = await requireCtx();
  const closed = Boolean((await searchParams).closed);
  const [t, rows, { stuckDays }] = await Promise.all([
    getTranslations(),
    listRequisitions(ctx, closed ? { stages: ["completed", "cancelled"] } : {}),
    getSettings(ctx),
  ]);
  const isMine = isWaitingFor(ctx.actor.role);
  const mine = rows.filter(isMine);
  const others = rows.filter((row) => !isMine(row));

  return (
    <>
      <PageHeader
        title={t(closed ? "requisitions.closed" : "requisitions.title")}
        hint={t("requisitions.hint")}
      >
        <Link
          href={closed ? "/requisitions" : "/requisitions?closed=1"}
          className={buttonStyles({ variant: "secondary" })}
        >
          {t(closed ? "requisitions.opened" : "requisitions.closed")}
        </Link>
        {can(ctx.actor.role, "requisitions.create") ? (
          <>
            <ActionForm
              action={createManualAction}
              submitLabel={t("requisitions.createManual")}
              variant="secondary"
            />
            <ActionForm
              action={createReplenishmentAction}
              submitLabel={t("requisitions.createReplenishment")}
            />
          </>
        ) : null}
      </PageHeader>

      {rows.length === 0 ? (
        <Empty>{t(closed ? "requisitions.emptyClosed" : "requisitions.empty")}</Empty>
      ) : (
        <div className="grid grid-cols-1 gap-8">
          {closed ? null : (
            <section>
              <h2 className="mb-3">{t("requisitions.mine")}</h2>
              {mine.length > 0 ? (
                <RequisitionTable rows={mine} stuckDays={stuckDays} />
              ) : (
                <p className="text-steel-700">{t("requisitions.emptyMine")}</p>
              )}
            </section>
          )}
          {others.length > 0 ? (
            <section>
              {closed ? null : <h2 className="mb-3">{t("requisitions.others")}</h2>}
              <RequisitionTable rows={others} stuckDays={stuckDays} />
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
