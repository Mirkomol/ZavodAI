import { getFormatter, getTranslations } from "next-intl/server";
import { Empty, PageHeader } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { listAudit } from "@/modules/audit/service";
import { requireCtx } from "@/modules/identity/session";

export default async function AuditPage() {
  const ctx = await requireCtx();
  const [t, format, entries] = await Promise.all([
    getTranslations("audit"),
    getFormatter(),
    listAudit(ctx),
  ]);
  return (
    <>
      <PageHeader title={t("title")} />
      {entries.length === 0 ? (
        <Empty>{t("empty")}</Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t("when")}</Th>
              <Th>{t("who")}</Th>
              <Th>{t("action")}</Th>
              <Th>{t("object")}</Th>
              <Th>{t("details")}</Th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <Td className="whitespace-nowrap">
                  {format.dateTime(entry.at, { dateStyle: "short", timeStyle: "short" })}
                </Td>
                <Td>{entry.actorName}</Td>
                <Td>{entry.action}</Td>
                <Td>
                  {entry.entity} {entry.entityId}
                </Td>
                <Td className="max-w-md break-words text-steel-700">
                  {JSON.stringify(entry.details)}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
