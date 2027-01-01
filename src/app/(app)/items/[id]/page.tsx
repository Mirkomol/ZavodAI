import { getFormatter, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Quantity } from "@/components/quantity";
import { StockBadge } from "@/components/stock-badge";
import { Field, Input } from "@/components/ui/field";
import { Empty, PageHeader, Panel } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { loadById } from "@/lib/page-params";
import { getItem } from "@/modules/catalog/service";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { freeStock } from "@/modules/inventory/domain/planning";
import { listMovements, listStock } from "@/modules/inventory/service";
import { listSuppliers } from "@/modules/suppliers/service";
import { countStockAction, updateItemAction } from "../actions";
import { ItemFields } from "../item-fields";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const item = await loadById((await params).id, (id) => getItem(ctx, id));
  const canManage = can(ctx.actor.role, "catalog.manage");
  const [t, format, [stock], movements, suppliers] = await Promise.all([
    getTranslations(),
    getFormatter(),
    listStock(ctx, { itemIds: [item.id] }),
    listMovements(ctx, item.id),
    canManage && can(ctx.actor.role, "suppliers.view") ? listSuppliers(ctx) : [],
  ]);

  return (
    <>
      <PageHeader title={`${item.code} ${item.name}`}>
        {stock ? <StockBadge position={stock} /> : null}
      </PageHeader>

      {stock ? (
        <dl className="mb-8 flex flex-wrap gap-x-10 gap-y-4">
          {(
            [
              ["onHand", stock.onHand],
              ["reserved", stock.reserved],
              ["incoming", stock.incoming],
              ["free", freeStock(stock)],
              ["min", stock.minStock],
            ] as const
          ).map(([key, value]) => (
            <div key={key}>
              <dt className="text-sm text-steel-700">{t(`stock.${key}`)}</dt>
              <dd className="font-display text-3xl font-bold">
                <Quantity value={value} unit={item.unit} />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div className="grid gap-6">
          {can(ctx.actor.role, "stock.adjust") ? (
            <Panel>
              <h2 className="mb-4">{t("stock.count")}</h2>
              <ActionForm
                action={countStockAction}
                submitLabel={t("stock.countSubmit")}
                successLabel={t("common.saved")}
                resetOnSuccess
              >
                <input type="hidden" name="itemId" value={item.id} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t("stock.counted")}>
                    {(ids) => (
                      <Input {...ids} name="counted" type="number" min={0} step="any" required />
                    )}
                  </Field>
                  <Field label={t("stock.countNote")}>
                    {(ids) => <Input {...ids} name="note" required minLength={3} />}
                  </Field>
                </div>
              </ActionForm>
            </Panel>
          ) : null}
          {canManage ? (
            <Panel>
              <h2 className="mb-4">{t("items.edit")}</h2>
              <ActionForm
                action={updateItemAction}
                submitLabel={t("common.save")}
                successLabel={t("common.saved")}
              >
                <input type="hidden" name="id" value={item.id} />
                <input type="hidden" name="version" value={item.version} />
                <ItemFields
                  key={item.version}
                  item={item}
                  suppliers={suppliers.filter(
                    (supplier) => supplier.active || supplier.id === item.defaultSupplierId,
                  )}
                  categories={[]}
                />
              </ActionForm>
            </Panel>
          ) : null}
        </div>

        <section>
          <h2 className="mb-3">{t("stock.movements")}</h2>
          {movements.length === 0 ? (
            <Empty>{t("stock.noMovements")}</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>{t("audit.when")}</Th>
                  <Th>{t("audit.action")}</Th>
                  <Th className="text-right">{t("stock.change")}</Th>
                  <Th>{t("audit.who")}</Th>
                  <Th>{t("stock.note")}</Th>
                </tr>
              </thead>
              <tbody>
                {movements.map((movement) => (
                  <tr key={movement.id}>
                    <Td className="whitespace-nowrap">
                      {format.dateTime(movement.at, { dateStyle: "short", timeStyle: "short" })}
                    </Td>
                    <Td>{t(`stock.${movement.kind}`)}</Td>
                    <Td className="text-right font-medium">
                      {movement.change > 0 ? "+" : ""}
                      <Quantity value={movement.change} unit={item.unit} />
                    </Td>
                    <Td>{movement.actorName}</Td>
                    <Td>{movement.orderNumber ?? movement.note}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </section>
      </div>
    </>
  );
}
