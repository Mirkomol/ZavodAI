import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Day } from "@/components/day";
import { Disclosure } from "@/components/ui/disclosure";
import { Field, Input, Select } from "@/components/ui/field";
import { Empty, PageHeader } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { todayIn } from "@/lib/dates";
import { env } from "@/lib/env";
import { listProducts } from "@/modules/catalog/service";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { listOrders } from "@/modules/orders/service";
import { createOrderAction } from "./actions";

export default async function OrdersPage() {
  const ctx = await requireCtx();
  const canManage = can(ctx.actor.role, "orders.manage");
  const [t, orders, products] = await Promise.all([
    getTranslations(),
    listOrders(ctx),
    canManage ? listProducts(ctx) : [],
  ]);
  return (
    <>
      <PageHeader title={t("orders.title")} hint={t("orders.hint")} />
      {canManage ? (
        <Disclosure label={t("orders.add")}>
          <ActionForm
            action={createOrderAction}
            submitLabel={t("orders.add")}
            successLabel={t("common.added")}
            resetOnSuccess
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("orders.number")}>
                {(ids) => <Input {...ids} name="number" required minLength={2} />}
              </Field>
              <Field label={t("orders.customer")}>
                {(ids) => <Input {...ids} name="customer" required minLength={2} />}
              </Field>
              <Field label={t("orders.product")}>
                {(ids) => (
                  <Select {...ids} name="productId" required>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.code} {product.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label={t("orders.quantity")}>
                  {(ids) => (
                    <Input
                      {...ids}
                      name="quantity"
                      type="number"
                      min={1}
                      required
                      defaultValue={1}
                    />
                  )}
                </Field>
                <Field label={t("orders.dueDate")}>
                  {(ids) => (
                    <Input
                      {...ids}
                      name="dueDate"
                      type="date"
                      required
                      min={todayIn(env().APP_TIMEZONE)}
                    />
                  )}
                </Field>
              </div>
            </div>
          </ActionForm>
        </Disclosure>
      ) : null}
      {orders.length === 0 ? (
        <Empty>{t("orders.empty")}</Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t("orders.number")}</Th>
              <Th>{t("orders.customer")}</Th>
              <Th>{t("orders.product")}</Th>
              <Th className="text-right">{t("orders.quantity")}</Th>
              <Th>{t("orders.dueDate")}</Th>
              <Th>{t("orders.progress")}</Th>
              <Th>{t("orders.status")}</Th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <Td>
                  <Link
                    href={`/orders/${order.id}`}
                    className="whitespace-nowrap font-medium text-blueprint hover:underline"
                  >
                    {order.number}
                  </Link>
                </Td>
                <Td>{order.customer}</Td>
                <Td>{order.productName}</Td>
                <Td className="text-right">{order.quantity}</Td>
                <Td>
                  <Day value={order.dueDate} />
                </Td>
                <Td>
                  {order.issuedLines} / {order.requiredLines}
                </Td>
                <Td>{t(`orders.${order.status}`)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
