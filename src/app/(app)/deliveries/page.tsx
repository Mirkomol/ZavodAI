import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { DeliveryTable } from "@/components/delivery-table";
import { buttonStyles } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/ui/page";
import { env } from "@/lib/env";
import { listOpenDeliveries, listReceivedDeliveries } from "@/modules/deliveries/service";
import { requireCtx } from "@/modules/identity/session";

interface DeliveriesPageProps {
  searchParams: Promise<{ received?: string }>;
}

export default async function DeliveriesPage({ searchParams }: DeliveriesPageProps) {
  const ctx = await requireCtx();
  const received = Boolean((await searchParams).received);
  const t = await getTranslations("deliveries");
  const rows = received
    ? await listReceivedDeliveries(ctx, env().APP_TIMEZONE)
    : await listOpenDeliveries(ctx, env().APP_TIMEZONE);
  const groups = (["late", "warn", "ok"] as const)
    .map((tone) => ({ tone, rows: rows.filter((row) => row.deadline.tone === tone) }))
    .filter((group) => group.rows.length > 0);

  return (
    <>
      <PageHeader title={t(received ? "receivedList" : "title")} hint={t("hint")}>
        <Link
          href={received ? "/deliveries" : "/deliveries?received=1"}
          className={buttonStyles({ variant: "secondary" })}
        >
          {t(received ? "open" : "receivedList")}
        </Link>
      </PageHeader>
      {rows.length === 0 ? (
        <Empty>{t(received ? "emptyReceived" : "empty")}</Empty>
      ) : received ? (
        <DeliveryTable rows={rows} />
      ) : (
        <div className="grid grid-cols-1 gap-8">
          {groups.map((group) => (
            <section key={group.tone}>
              <h2 className="mb-3">
                {t(group.tone)} ({group.rows.length})
              </h2>
              <DeliveryTable rows={group.rows} />
            </section>
          ))}
        </div>
      )}
    </>
  );
}
