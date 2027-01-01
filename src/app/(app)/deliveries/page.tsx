import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Day } from "@/components/day";
import { DeadlineBadge } from "@/components/deadline-badge";
import { DeliveryTrack } from "@/components/delivery-track";
import { buttonStyles } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { env } from "@/lib/env";
import {
  type DeliveryRow,
  listOpenDeliveries,
  listReceivedDeliveries,
} from "@/modules/deliveries/service";
import { requireCtx } from "@/modules/identity/session";

async function DeliveryTable({ rows }: { rows: DeliveryRow[] }) {
  const t = await getTranslations("deliveries");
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
      <PageHeader title={t(received ? "receivedList" : "title")}>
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
        <div className="grid gap-8">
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
