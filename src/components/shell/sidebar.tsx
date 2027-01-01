import {
  Bell,
  Boxes,
  ClipboardCheck,
  ClipboardList,
  Factory,
  FileSpreadsheet,
  House,
  type LucideIcon,
  Network,
  Settings,
  Sparkles,
  Truck,
  Users,
  Warehouse,
} from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type messages from "@/messages/uz.json";
import type { Ctx } from "@/modules/identity/context";
import { can, type Permission } from "@/modules/identity/roles";
import { countUnread } from "@/modules/notifications/service";
import { LocaleSwitch } from "./locale-switch";
import { NavLink } from "./nav-link";
import { SignOut } from "./sign-out";
import { UnreadCount } from "./unread-count";

type Messages = typeof messages;

interface NavItem {
  href: string;
  key: keyof Omit<Messages["nav"], "label" | "signOut">;
  icon: LucideIcon;
  permission?: Permission;
}

const ITEMS: NavItem[] = [
  { href: "/", key: "home", icon: House },
  { href: "/analyst", key: "analyst", icon: Sparkles },
  { href: "/notifications", key: "notifications", icon: Bell },
  {
    href: "/requisitions",
    key: "requisitions",
    icon: ClipboardCheck,
    permission: "requisitions.view",
  },
  { href: "/deliveries", key: "deliveries", icon: Truck, permission: "deliveries.view" },
  { href: "/orders", key: "orders", icon: Factory, permission: "catalog.view" },
  { href: "/items", key: "items", icon: Warehouse, permission: "catalog.view" },
  { href: "/products", key: "products", icon: Network, permission: "catalog.view" },
  { href: "/suppliers", key: "suppliers", icon: Boxes, permission: "suppliers.view" },
  { href: "/excel", key: "excel", icon: FileSpreadsheet },
  { href: "/users", key: "users", icon: Users, permission: "users.manage" },
  { href: "/audit", key: "audit", icon: ClipboardList, permission: "audit.view" },
  { href: "/settings", key: "settings", icon: Settings, permission: "settings.manage" },
];

export async function Sidebar({ ctx }: { ctx: Ctx }) {
  const { actor } = ctx;
  const [t, unread] = await Promise.all([getTranslations(), countUnread(ctx)]);
  const items = ITEMS.filter((item) => !item.permission || can(actor.role, item.permission));
  return (
    <aside className="flex flex-col gap-4 bg-ink p-4 text-white md:sticky md:top-0 md:h-dvh md:w-60">
      <p className="px-2.5 font-display text-2xl font-bold">{t("app.name")}</p>
      <nav aria-label={t("nav.label")} className="relative flex gap-1 overflow-x-auto md:flex-col">
        {items.map(({ href, key, icon: Icon }) => (
          <NavLink key={href} href={href}>
            <Icon aria-hidden className="size-4 shrink-0" />
            {t(`nav.${key}`)}
            {key === "notifications" ? <UnreadCount initial={unread} /> : null}
          </NavLink>
        ))}
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-3 px-2.5 md:mt-auto md:flex-col md:items-start">
        <div className="text-sm">
          <Link href="/account" className="font-medium hover:underline">
            {actor.name}
          </Link>
          <p className="text-white/70">{t(`roles.${actor.role}`)}</p>
        </div>
        <LocaleSwitch />
        <SignOut label={t("nav.signOut")} />
      </div>
    </aside>
  );
}
