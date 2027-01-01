import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Day } from "@/components/day";
import { DeadlineBadge } from "@/components/deadline-badge";
import { Badge } from "@/components/ui/badge";
import { riskTone } from "@/modules/analytics/domain/readiness";
import type { Dashboard } from "@/modules/analytics/service";

const MAX_ROWS = 8;

interface Item {
  key: string;
  href: string;
  title: string;
  detail: ReactNode;
  badge: ReactNode;
}

/** Hozir aralashish kerak bölgan hamma narsa bitta röyxatda: avval qizillar, keyin sariqlar. */
export function AttentionList({ data }: { data: Dashboard }) {
  const t = useTranslations();
  const delivery = (row: Dashboard["deliveries"]["late"][number]): Item => ({
    key: row.id,
    href: `/deliveries/${row.id}`,
    title: row.number,
    detail: row.supplierName,
    badge: <DeadlineBadge deadline={row.deadline} received={false} />,
  });
  const order = (row: Dashboard["orders"][number]): Item => ({
    key: row.id,
    href: `/orders/${row.id}`,
    title: row.number,
    detail: (
      <>
        {row.customer}, <Day value={row.dueDate} />
      </>
    ),
    badge: <Badge tone={riskTone(row.risk)}>{t(`risk.${row.risk}`)}</Badge>,
  });
  const ordersBy = (tone: "late" | "warn") =>
    data.orders.filter((row) => riskTone(row.risk) === tone).map(order);

  const items: Item[] = [
    ...data.deliveries.late.map(delivery),
    ...data.stuck.map((row) => ({
      key: row.id,
      href: `/requisitions/${row.id}`,
      title: row.number,
      detail: t("dashboard.stuckAt", { stage: t(`stages.${row.stage}`) }),
      badge: <Badge tone="late">{t("requisitions.days", { days: row.days })}</Badge>,
    })),
    ...ordersBy("late"),
    ...data.deliveries.warn.map(delivery),
    ...ordersBy("warn"),
  ];
  if (items.length === 0) return <p className="text-steel-700">{t("dashboard.calm")}</p>;
  return (
    <>
      <ul className="card divide-y divide-steel-100 overflow-hidden">
        {items.slice(0, MAX_ROWS).map((item) => (
          <li key={item.key}>
            <Link href={item.href} className="flex items-center gap-3 px-4 py-3 hover:bg-steel-50">
              <span className="w-16 shrink-0 font-medium text-blueprint">{item.title}</span>
              <span className="min-w-0 flex-1 text-sm">{item.detail}</span>
              {item.badge}
              <ChevronRight aria-hidden className="size-4 shrink-0 text-steel-300" />
            </Link>
          </li>
        ))}
      </ul>
      {items.length > MAX_ROWS ? (
        <p className="mt-2 text-sm text-steel-700">
          {t("dashboard.more", { count: items.length - MAX_ROWS })}
        </p>
      ) : null}
    </>
  );
}
