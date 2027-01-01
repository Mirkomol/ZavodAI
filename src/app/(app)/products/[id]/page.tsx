import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { ExcelLink } from "@/components/excel-link";
import { Quantity } from "@/components/quantity";
import { Field, Input, Select } from "@/components/ui/field";
import { Empty, PageHeader, Panel } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { loadById } from "@/lib/page-params";
import { getProduct, listItemOptions } from "@/modules/catalog/service";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { removeBomLineAction, setBomLineAction } from "../actions";

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const product = await loadById((await params).id, (id) => getProduct(ctx, id));
  const canManage = can(ctx.actor.role, "catalog.manage");
  const [t, options] = await Promise.all([
    getTranslations(),
    canManage ? listItemOptions(ctx) : [],
  ]);

  return (
    <>
      <PageHeader title={`${product.code} ${product.name}`}>
        <ExcelLink kind="bom" id={product.id} />
      </PageHeader>
      <h2 className="mb-3">{t("products.bom")}</h2>
      {product.lines.length === 0 ? (
        <Empty>{t("products.emptyBom")}</Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t("items.category")}</Th>
              <Th>{t("items.code")}</Th>
              <Th>{t("items.name")}</Th>
              <Th className="text-right">{t("products.quantity")}</Th>
              {canManage ? <Th /> : null}
            </tr>
          </thead>
          <tbody>
            {product.lines.map((line) => (
              <tr key={line.id}>
                <Td className="text-steel-700">{line.category}</Td>
                <Td className="whitespace-nowrap font-medium">{line.code}</Td>
                <Td>{line.name}</Td>
                <Td className="text-right">
                  <Quantity value={line.quantity} unit={line.unit} />
                </Td>
                {canManage ? (
                  <Td>
                    <ActionForm
                      action={removeBomLineAction}
                      submitLabel={t("products.remove")}
                      variant="danger"
                      className="justify-end"
                    >
                      <input type="hidden" name="productId" value={product.id} />
                      <input type="hidden" name="lineId" value={line.id} />
                    </ActionForm>
                  </Td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {canManage ? (
        <Panel className="mt-6 max-w-3xl">
          <h2 className="mb-4">{t("products.setLine")}</h2>
          <ActionForm
            action={setBomLineAction}
            submitLabel={t("products.setSubmit")}
            successLabel={t("common.saved")}
            resetOnSuccess
          >
            <input type="hidden" name="productId" value={product.id} />
            <div className="grid gap-4 sm:grid-cols-[3fr_1fr]">
              <Field label={t("products.item")}>
                {(ids) => (
                  <Select {...ids} name="itemId" required>
                    {options.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.code} {item.name} ({t(`units.${item.unit}`)})
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={t("products.quantity")}>
                {(ids) => (
                  <Input {...ids} name="quantity" type="number" min={0.001} step="any" required />
                )}
              </Field>
            </div>
          </ActionForm>
        </Panel>
      ) : null}
    </>
  );
}
