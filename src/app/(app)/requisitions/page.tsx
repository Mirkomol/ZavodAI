import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { SourceLabel } from "@/components/source-label";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { today } from "@/lib/clock";
import { daysBetween, todayIn } from "@/lib/dates";
import { env } from "@/lib/env";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { stagePermission } from "@/modules/requisitions/domain/workflow";
import { listRequisitions } from "@/modules/requisitions/service";
import { getSettings } from "@/modules/settings/service";
import { createManualAction, createReplenishmentAction } from "./actions";

type Row = Awaited<ReturnType<typeof listRequisitions>>[number];

async function RequisitionTable({ rows, stuckDays }: { rows: Row[]; stuckDays: number }) {
  const t = await getTranslations();
  return (
    <Table>
      <thead>
        <tr>
          <Th>{t("requisitions.number")}</Th>
          <Th>{t("requisitions.stage")}</Th>
          <Th>{t("requisitions.waiting")}</Th>
          <Th>{t("requisitions.source")}</Th>
          <Th className="text-right">{t("requisitions.lines")}</Th>
          <Th>{t("requisitions.createdBy")}</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const days = daysBetween(todayIn(env().APP_TIMEZONE, row.stageEnteredAt), today());
          const stuck = stagePermission(row.stage) !== null && days > stuckDays;
          return (
            <tr key={row.id}>
              <Td>
                <Link
                  href={`/requisitions/${row.id}`}
                  className="whitespace-nowrap font-medium text-blueprint hover:underline"
                >
                  {row.number}
                </Link>
              </Td>
              <Td>{t(`stages.${row.stage}`)}</Td>
              <Td>
                <span className="flex flex-wrap items-center gap-2">
                  {t("requisitions.days", { days })}
                  {stuck ? <Badge tone="late">{t("requisitions.stuck")}</Badge> : null}
                </span>
              </Td>
              <Td>
                <SourceLabel source={row.source} orderNumber={row.orderNumber} />
              </Td>
              <Td className="text-right">{row.lineCount}</Td>
              <Td>{row.createdByName}</Td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}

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
  const isMine = (row: Row) => {
    const permission = stagePermission(row.stage);
    return permission !== null && can(ctx.actor.role, permission);
  };
  const mine = rows.filter(isMine);
  const others = rows.filter((row) => !isMine(row));

  return (
    <>
      <PageHeader title={t(closed ? "requisitions.closed" : "requisitions.title")}>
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
        <div className="grid gap-8">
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
