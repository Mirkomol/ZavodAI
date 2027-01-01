import { getTranslations } from "next-intl/server";
import { Overview } from "@/components/dashboard/overview";
import { SummaryTiles } from "@/components/dashboard/summary-tiles";
import { DeliveryTable } from "@/components/delivery-table";
import { RequisitionTable } from "@/components/requisition-table";
import { PageHeader } from "@/components/ui/page";
import { env } from "@/lib/env";
import { getDashboard } from "@/modules/analytics/service";
import { listOpenDeliveries } from "@/modules/deliveries/service";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { isWaitingFor, listRequisitions } from "@/modules/requisitions/service";
import { getSettings } from "@/modules/settings/service";

/** Avval xodimning öz ishi, keyin (ruxsati bölsa) butun zavod manzarasi. */
export default async function HomePage() {
  const ctx = await requireCtx();
  const { role, name } = ctx.actor;
  const timeZone = env().APP_TIMEZONE;
  const [t, { stuckDays }, requisitions, dashboard, incoming] = await Promise.all([
    getTranslations("home"),
    getSettings(ctx),
    listRequisitions(ctx),
    can(role, "analytics.view") ? getDashboard(ctx, timeZone) : null,
    can(role, "deliveries.receive") ? listOpenDeliveries(ctx, timeZone) : [],
  ]);
  const mine = requisitions.filter(isWaitingFor(role));

  return (
    <>
      <PageHeader title={t("greeting", { name })} hint={t(`hints.${role}`)} />
      <div className="grid grid-cols-1 gap-8">
        {dashboard ? <SummaryTiles data={dashboard} /> : null}
        {mine.length > 0 ? (
          <section>
            <h2 className="mb-3">{t("tasks")}</h2>
            <RequisitionTable rows={mine} stuckDays={stuckDays} />
          </section>
        ) : null}
        {incoming.length > 0 ? (
          <section>
            <h2 className="mb-3">{t("incoming")}</h2>
            <DeliveryTable rows={incoming} />
          </section>
        ) : null}
        {dashboard ? <Overview data={dashboard} /> : null}
        {mine.length + incoming.length === 0 && !dashboard ? <p>{t("nothingYet")}</p> : null}
      </div>
    </>
  );
}
