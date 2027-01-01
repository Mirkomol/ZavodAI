import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Moment } from "@/components/day";
import { ExcelLink } from "@/components/excel-link";
import { Badge } from "@/components/ui/badge";
import { Field, Input } from "@/components/ui/field";
import { PageHeader, Panel } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { importHref, listImports } from "@/modules/excel/service";
import { requireCtx } from "@/modules/identity/session";
import { uploadAction } from "./actions";

const STATUS_TONE = { mapping: "warn", review: "warn", applied: "ok" } as const;

export default async function ExcelPage() {
  const ctx = await requireCtx();
  const [t, imports] = await Promise.all([getTranslations("excel"), listImports(ctx)]);
  return (
    <>
      <PageHeader title={t("title")} hint={t("hint")} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Panel>
          <h2 className="mb-4">{t("upload")}</h2>
          <ActionForm action={uploadAction} submitLabel={t("uploadSubmit")}>
            <Field label={t("file")} hint={t("uploadHint")}>
              {(ids) => (
                <Input
                  {...ids}
                  name="file"
                  type="file"
                  accept=".xlsx"
                  required
                  className="py-1.5"
                />
              )}
            </Field>
          </ActionForm>
        </Panel>
        <Panel>
          <h2 className="mb-2">{t("downloads")}</h2>
          <p className="mb-4 max-w-prose text-sm text-steel-700">{t("downloadsHint")}</p>
          <div className="flex flex-wrap gap-2">
            <ExcelLink kind="items" label={t("kinds.items")} />
            <ExcelLink kind="stock" label={t("kinds.stock")} />
          </div>
        </Panel>
      </div>
      <h2 className="mb-3 mt-8">{t("recent")}</h2>
      {imports.length === 0 ? (
        <p className="text-steel-700">{t("noRecent")}</p>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t("file")}</Th>
              <Th>{t("status")}</Th>
              <Th>{t("kind")}</Th>
              <Th>{t("when")}</Th>
            </tr>
          </thead>
          <tbody>
            {imports.map((row) => (
              <tr key={row.id}>
                <Td>
                  <Link
                    href={importHref(row.id)}
                    className="font-medium text-blueprint hover:underline"
                  >
                    {row.fileName}
                  </Link>
                </Td>
                <Td>
                  <Badge tone={STATUS_TONE[row.status]}>{t(`statuses.${row.status}`)}</Badge>
                </Td>
                <Td>{row.kind ? t(`kinds.${row.kind}`) : null}</Td>
                <Td>
                  <Moment value={row.createdAt} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
