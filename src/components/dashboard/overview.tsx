import { useTranslations } from "next-intl";
import { Panel } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import type { Dashboard } from "@/modules/analytics/service";
import { AttentionList } from "./attention-list";
import { DeadlineBar } from "./deadline-bar";
import { OrderReadinessTable } from "./order-readiness";
import { Pipeline } from "./pipeline";

export function Overview({ data }: { data: Dashboard }) {
  const t = useTranslations("dashboard");
  const { late, warn, ok } = data.deliveries;
  return (
    <>
      <section>
        <h2 className="mb-1">{t("pipeline")}</h2>
        <p className="mb-3 text-sm text-steel-700">{t("pipelineHint")}</p>
        <Pipeline floors={data.floors} />
      </section>
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section>
          <h2 className="mb-3">{t("attention")}</h2>
          <AttentionList data={data} />
        </section>
        <div className="grid grid-cols-1 gap-8">
          <section>
            <h2 className="mb-3">{t("deliveries")}</h2>
            <Panel>
              <DeadlineBar counts={{ late: late.length, warn: warn.length, ok: ok.length }} />
            </Panel>
          </section>
          <section>
            <h2 className="mb-3">{t("suppliers")}</h2>
            {data.supplierRatings.length > 0 ? (
              <Table>
                <thead>
                  <tr>
                    <Th>{t("supplier")}</Th>
                    <Th className="text-right">{t("onTime")}</Th>
                    <Th className="text-right">{t("averageLate")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.supplierRatings.map((row) => (
                    <tr key={row.id}>
                      <Td>{row.name}</Td>
                      <Td className="whitespace-nowrap text-right">
                        {t("onTimeValue", { total: row.total, onTime: row.total - row.late })}
                      </Td>
                      <Td className="text-right">{t("days", { days: row.averageLateDays })}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <p className="text-steel-700">{t("noSuppliers")}</p>
            )}
          </section>
        </div>
      </div>
      <section>
        <h2 className="mb-1">{t("orders")}</h2>
        <p className="mb-3 max-w-prose text-sm text-steel-700">{t("ordersHint")}</p>
        {data.orders.length > 0 ? (
          <OrderReadinessTable orders={data.orders} />
        ) : (
          <p className="text-steel-700">{t("noOrders")}</p>
        )}
      </section>
    </>
  );
}
