import { CalendarClock, Factory, Hourglass, type LucideIcon, PackageMinus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { Dashboard } from "@/modules/analytics/service";

interface Tile {
  key: "lateDeliveries" | "stuckRequisitions" | "ordersAtRisk" | "itemsBelowMinimum";
  href: string;
  icon: LucideIcon;
  count: number;
  alarm: string;
}

/** Butun holat tört sonda. Nol bölsa yashil: shu yönalishda muammo yöq. */
export function SummaryTiles({ data }: { data: Dashboard }) {
  const t = useTranslations();
  const tiles: Tile[] = [
    {
      key: "lateDeliveries",
      href: "/deliveries",
      icon: CalendarClock,
      count: data.deliveries.late.length,
      alarm: "bg-late-mark",
    },
    {
      key: "stuckRequisitions",
      href: "/requisitions",
      icon: Hourglass,
      count: data.stuck.length,
      alarm: "bg-late-mark",
    },
    {
      key: "ordersAtRisk",
      href: "/orders",
      icon: Factory,
      count: data.orders.filter((order) => order.risk !== "none").length,
      alarm: "bg-late-mark",
    },
    {
      key: "itemsBelowMinimum",
      href: "/items?problems=1",
      icon: PackageMinus,
      count: data.lowStockCount,
      alarm: "bg-warn-mark",
    },
  ];
  return (
    <ul className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
      {tiles.map(({ key, href, icon: Icon, count, alarm }) => (
        <li key={key}>
          <Link
            href={href}
            className="card grid h-full grid-cols-[1fr_auto] content-start gap-y-3 p-4 transition hover:-translate-y-0.5 md:p-5"
          >
            <span
              aria-hidden
              className={cn(
                "grid size-10 place-items-center rounded-full text-white",
                count > 0 ? alarm : "bg-ok-mark",
              )}
            >
              <Icon className="size-5" strokeWidth={2.25} />
            </span>
            <span className="font-display text-4xl font-bold leading-10">{count}</span>
            <span className="col-span-2">
              <span className="block font-medium leading-snug">{t(`analyst.totals.${key}`)}</span>
              <span className="mt-0.5 block text-[0.8125rem] leading-snug text-steel-500">
                {count > 0
                  ? t(`dashboard.tiles.${key}`)
                  : t(
                      key === "itemsBelowMinimum"
                        ? "dashboard.tiles.allOrdered"
                        : "dashboard.tiles.none",
                    )}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
