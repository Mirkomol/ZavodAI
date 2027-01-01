import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Quantity } from "@/components/quantity";
import { StockBadge } from "@/components/stock-badge";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { Input } from "@/components/ui/field";
import { Empty, PageHeader } from "@/components/ui/page";
import { Table, Td, Th } from "@/components/ui/table";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { freeStock, stockStatus } from "@/modules/inventory/domain/planning";
import { listStock } from "@/modules/inventory/service";
import { listSuppliers } from "@/modules/suppliers/service";
import { createItemAction } from "./actions";
import { ItemFields } from "./item-fields";

interface ItemsPageProps {
  searchParams: Promise<{ q?: string; problems?: string }>;
}

export default async function ItemsPage({ searchParams }: ItemsPageProps) {
  const ctx = await requireCtx();
  const { q = "", problems } = await searchParams;
  const canManage = can(ctx.actor.role, "catalog.manage");
  const [t, rows, suppliers] = await Promise.all([
    getTranslations(),
    listStock(ctx, { search: q.trim() }),
    canManage && can(ctx.actor.role, "suppliers.view") ? listSuppliers(ctx) : [],
  ]);
  const visible = problems ? rows.filter((row) => stockStatus(row) !== "ok") : rows;

  return (
    <>
      <PageHeader title={t("items.title")} hint={t("items.hint")}>
        <form className="flex flex-wrap items-center gap-3">
          <Input
            name="q"
            type="search"
            defaultValue={q}
            aria-label={t("items.searchHint")}
            placeholder={t("items.searchHint")}
            className="w-56"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="problems"
              value="1"
              defaultChecked={Boolean(problems)}
              className="size-4 accent-blueprint"
            />
            {t("items.onlyProblems")}
          </label>
          <Button type="submit" variant="secondary">
            {t("common.search")}
          </Button>
        </form>
      </PageHeader>

      {canManage ? (
        <Disclosure label={t("items.add")}>
          <ActionForm
            action={createItemAction}
            submitLabel={t("items.add")}
            successLabel={t("common.added")}
            resetOnSuccess
          >
            <ItemFields
              suppliers={suppliers.filter((supplier) => supplier.active)}
              categories={[...new Set(rows.map((row) => row.category))]}
            />
          </ActionForm>
        </Disclosure>
      ) : null}

      {visible.length === 0 ? (
        <Empty>{t("items.empty")}</Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>{t("items.code")}</Th>
              <Th>{t("items.name")}</Th>
              <Th>{t("stock.status")}</Th>
              <Th className="text-right">{t("stock.onHand")}</Th>
              <Th className="text-right">{t("stock.reserved")}</Th>
              <Th className="text-right">{t("stock.incoming")}</Th>
              <Th className="text-right">{t("stock.free")}</Th>
              <Th className="text-right">{t("stock.min")}</Th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.id}>
                <Td className="whitespace-nowrap">
                  <Link
                    href={`/items/${row.id}`}
                    className="font-medium text-blueprint hover:underline"
                  >
                    {row.code}
                  </Link>
                </Td>
                <Td className="min-w-48">
                  {row.name}
                  <span className="block text-steel-500">{row.category}</span>
                </Td>
                <Td>
                  <StockBadge position={row} />
                </Td>
                <Td className="text-right">
                  <Quantity value={row.onHand} unit={row.unit} />
                </Td>
                <Td className="text-right">
                  <Quantity value={row.reserved} />
                </Td>
                <Td className="text-right">
                  <Quantity value={row.incoming} />
                </Td>
                <Td className="text-right font-medium">
                  <Quantity value={freeStock(row)} />
                </Td>
                <Td className="text-right">
                  <Quantity value={row.minStock} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
