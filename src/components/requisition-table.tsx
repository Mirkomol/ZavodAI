import Link from "next/link";
import { useTranslations } from "next-intl";
import { SourceLabel } from "@/components/source-label";
import { Badge } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/table";
import { today } from "@/lib/clock";
import { todayIn } from "@/lib/dates";
import { env } from "@/lib/env";
import { stageWait } from "@/modules/requisitions/domain/workflow";
import type { RequisitionRow } from "@/modules/requisitions/service";

export function RequisitionTable({
  rows,
  stuckDays,
}: {
  rows: RequisitionRow[];
  stuckDays: number;
}) {
  const t = useTranslations();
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
          const enteredOn = todayIn(env().APP_TIMEZONE, row.stageEnteredAt);
          const { days, stuck } = stageWait(row.stage, enteredOn, today(), stuckDays);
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
