import Link from "next/link";
import { useTranslations } from "next-intl";
import { Day } from "@/components/day";
import { Badge } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/table";
import { riskTone } from "@/modules/analytics/domain/readiness";
import type { OrderReadiness } from "@/modules/analytics/service";

export function OrderReadinessTable({ orders }: { orders: OrderReadiness[] }) {
  const t = useTranslations();
  return (
    <Table>
      <thead>
        <tr>
          <Th>{t("dashboard.order")}</Th>
          <Th>{t("dashboard.state")}</Th>
          <Th>{t("dashboard.dueDate")}</Th>
          <Th>{t("dashboard.readyOn")}</Th>
          <Th>{t("dashboard.blocking")}</Th>
        </tr>
      </thead>
      <tbody>
        {orders.map((row) => (
          <tr key={row.id}>
            <Td>
              <Link
                href={`/orders/${row.id}`}
                className="whitespace-nowrap font-medium text-blueprint hover:underline"
              >
                {row.number}
              </Link>
              <span className="block text-steel-700">{row.customer}</span>
            </Td>
            <Td>
              <Badge tone={riskTone(row.risk)}>{t(`risk.${row.risk}`)}</Badge>
            </Td>
            <Td>
              <Day value={row.dueDate} />
            </Td>
            <Td>
              {row.readyOn === null ? (
                t("dashboard.unknownDate")
              ) : row.blockingItem ? (
                <Day value={row.readyOn} />
              ) : (
                t("dashboard.today")
              )}
              {row.shortageLines > 0 ? (
                <span className="block text-steel-700">
                  {t("dashboard.shortage", { count: row.shortageLines })}
                </span>
              ) : null}
            </Td>
            <Td>
              {row.blockingItem ? (
                <>
                  <span className="font-medium">{row.blockingItem.code}</span>{" "}
                  {row.blockingItem.name}
                </>
              ) : null}
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
