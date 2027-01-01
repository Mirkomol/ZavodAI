import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Day } from "@/components/day";
import { Quantity } from "@/components/quantity";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { loadById } from "@/lib/page-params";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { getOrder } from "@/modules/orders/service";
import { createFromOrderAction } from "../../requisitions/actions";
import { closeOrderAction, issueStockAction } from "../actions";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const order = await loadById((await params).id, (id) => getOrder(ctx, id));
  const t = await getTranslations();
  const isOpen = order.status === "open";
  const canIssue = isOpen && can(ctx.actor.role, "stock.adjust");
  const short = order.lines.filter((line) => line.shortage > 0).length;

  return (
    <>
      <PageHeader title={`${order.number} ${order.customer}`}>
        {short > 0 && can(ctx.actor.role, "requisitions.create") ? (
          <ActionForm
            action={createFromOrderAction}
            submitLabel={t("requisitions.createFromOrder")}
          >
            <input type="hidden" name="orderId" value={order.id} />
          </ActionForm>
        ) : null}
        {isOpen && can(ctx.actor.role, "orders.manage")
          ? (["completed", "cancelled"] as const).map((status) => (
              <ActionForm
                key={status}
                action={closeOrderAction}
                submitLabel={t(status === "completed" ? "orders.complete" : "orders.cancel")}
                variant={status === "completed" ? "secondary" : "danger"}
              >
                <input type="hidden" name="id" value={order.id} />
                <input type="hidden" name="status" value={status} />
              </ActionForm>
            ))
          : null}
      </PageHeader>
      <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-2">
        <p>
          {order.productName} × {order.quantity}
        </p>
        <p>
          {t("orders.dueDate")}: <Day value={order.dueDate} />
        </p>
        {isOpen ? (
          <Badge tone={short > 0 ? "late" : "ok"}>{t("orders.shortCount", { count: short })}</Badge>
        ) : (
          <Badge tone="neutral">{t(`orders.${order.status}`)}</Badge>
        )}
      </div>
      <Table>
        <thead>
          <tr>
            <Th>{t("items.code")}</Th>
            <Th>{t("items.name")}</Th>
            <Th className="text-right">{t("orders.required")}</Th>
            <Th className="text-right">{t("orders.issued")}</Th>
            <Th className="text-right">{t("stock.onHand")}</Th>
            <Th className="text-right">{t("stock.incoming")}</Th>
            <Th className="text-right">{t("orders.toBuy")}</Th>
            {canIssue ? <Th /> : null}
          </tr>
        </thead>
        <tbody>
          {order.lines.map((line) => (
            <tr key={line.itemId}>
              <Td>
                <Link
                  href={`/items/${line.itemId}`}
                  className="whitespace-nowrap font-medium text-blueprint hover:underline"
                >
                  {line.code}
                </Link>
              </Td>
              <Td className="min-w-40">{line.name}</Td>
              <Td className="text-right">
                <Quantity value={line.required} unit={line.unit} />
              </Td>
              <Td className="text-right">
                <Quantity value={line.issued} />
              </Td>
              <Td className="text-right">
                <Quantity value={line.onHand} />
              </Td>
              <Td className="text-right">
                <Quantity value={line.incoming} />
              </Td>
              <Td className="text-right">
                {line.shortage > 0 ? (
                  <span className="font-semibold text-late">
                    <Quantity value={line.shortage} />
                  </span>
                ) : (
                  "0"
                )}
              </Td>
              {canIssue ? (
                <Td>
                  {line.need > 0 && line.onHand > 0 ? (
                    <ActionForm
                      key={line.issued}
                      action={issueStockAction}
                      submitLabel={t("orders.issue")}
                      variant="secondary"
                      className="flex items-center justify-end gap-2"
                    >
                      <input type="hidden" name="orderId" value={order.id} />
                      <input type="hidden" name="itemId" value={line.itemId} />
                      <Input
                        name="quantity"
                        type="number"
                        step="any"
                        min={0.001}
                        max={Math.min(line.need, line.onHand)}
                        defaultValue={Math.min(line.need, line.onHand)}
                        aria-label={t("orders.issueLabel", { item: line.code })}
                        className="w-20 text-right"
                      />
                    </ActionForm>
                  ) : null}
                </Td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}
