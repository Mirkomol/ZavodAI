import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Disclosure } from "@/components/ui/disclosure";
import { Field, Input } from "@/components/ui/field";
import { Empty, PageHeader } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { listProducts } from "@/modules/catalog/service";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { createProductAction } from "./actions";

export default async function ProductsPage() {
  const ctx = await requireCtx();
  const [t, products] = await Promise.all([getTranslations(), listProducts(ctx)]);
  return (
    <>
      <PageHeader title={t("products.title")} hint={t("products.hint")} />
      {can(ctx.actor.role, "catalog.manage") ? (
        <Disclosure label={t("products.add")}>
          <ActionForm
            action={createProductAction}
            submitLabel={t("products.add")}
            successLabel={t("common.added")}
            resetOnSuccess
          >
            <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
              <Field label={t("products.code")}>
                {(ids) => <Input {...ids} name="code" required minLength={2} />}
              </Field>
              <Field label={t("products.name")}>
                {(ids) => <Input {...ids} name="name" required minLength={2} />}
              </Field>
            </div>
          </ActionForm>
        </Disclosure>
      ) : null}
      {products.length === 0 ? (
        <Empty>{t("products.empty")}</Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t("products.code")}</Th>
              <Th>{t("products.name")}</Th>
              <Th>BOM</Th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id}>
                <Td>
                  <Link
                    href={`/products/${product.id}`}
                    className="font-medium text-blueprint hover:underline"
                  >
                    {product.code}
                  </Link>
                </Td>
                <Td>{product.name}</Td>
                <Td>{t("products.lines", { count: product.lineCount })}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
