import Link from "next/link";
import { useTranslations } from "next-intl";
import { Day } from "@/components/day";
import { DeadlineBadge } from "@/components/deadline-badge";
import { DeliveryTrack } from "@/components/delivery-track";
import { Table, Td, Th } from "@/components/ui/table";
import type { DeliveryRow } from "@/modules/deliveries/service";

export function DeliveryTable({ rows }: { rows: DeliveryRow[] }) {
  const t = useTranslations("deliveries");
  return (
    <Table>
      <thead>
        <tr>
          <Th>№</Th>
          <Th>{t("promised")}</Th>
          <Th>{t("supplier")}</Th>
          <Th>{t("stage")}</Th>
          <Th>{t("requisition")}</Th>
          <Th>{t("order")}</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            <Td>
              <Link
                href={`/deliveries/${row.id}`}
                className="whitespace-nowrap font-medium text-blueprint hover:underline"
              >
                {row.number}
              </Link>
            </Td>
            <Td>
              <span className="grid justify-items-start gap-1">
                <DeadlineBadge deadline={row.deadline} received={row.receivedOn !== null} />
                <Day value={row.promisedDate} />
              </span>
            </Td>
            <Td>{row.supplierName}</Td>
            <Td>
              <DeliveryTrack stage={row.stage} isImport={row.isImport} />
            </Td>
            <Td>
              <Link
                href={`/requisitions/${row.requisitionId}`}
                className="text-blueprint hover:underline"
              >
                {row.requisitionNumber}
              </Link>
            </Td>
            <Td>{row.orderNumber}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
