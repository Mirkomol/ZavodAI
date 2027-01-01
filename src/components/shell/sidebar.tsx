import {
  Boxes,
  ClipboardList,
  Factory,
  House,
  type LucideIcon,
  Network,
  Users,
  Warehouse,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { Actor } from "@/modules/identity/context";
import { can, type Permission } from "@/modules/identity/roles";
import { LocaleSwitch } from "./locale-switch";
import { NavLink } from "./nav-link";
import { SignOut } from "./sign-out";

interface NavItem {
  href: string;
  key: "home" | "orders" | "items" | "products" | "suppliers" | "users" | "audit";
  icon: LucideIcon;
  permission?: Permission;
}

const ITEMS: NavItem[] = [
  { href: "/", key: "home", icon: House },
  { href: "/orders", key: "orders", icon: Factory, permission: "catalog.view" },
  { href: "/items", key: "items", icon: Warehouse, permission: "catalog.view" },
  { href: "/products", key: "products", icon: Network, permission: "catalog.view" },
  { href: "/suppliers", key: "suppliers", icon: Boxes, permission: "suppliers.view" },
  { href: "/users", key: "users", icon: Users, permission: "users.manage" },
  { href: "/audit", key: "audit", icon: ClipboardList, permission: "audit.view" },
];

export async function Sidebar({ actor }: { actor: Actor }) {
  const t = await getTranslations();
  const items = ITEMS.filter((item) => !item.permission || can(actor.role, item.permission));
  return (
    <aside className="flex flex-col gap-4 bg-ink p-4 text-white md:sticky md:top-0 md:h-dvh md:w-60">
      <p className="px-2.5 font-display text-2xl font-bold">{t("app.name")}</p>
      <nav aria-label={t("nav.label")} className="flex gap-1 overflow-x-auto md:flex-col">
        {items.map(({ href, key, icon: Icon }) => (
          <NavLink key={href} href={href}>
            <Icon aria-hidden className="size-4 shrink-0" />
            {t(`nav.${key}`)}
          </NavLink>
        ))}
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-3 px-2.5 md:mt-auto md:flex-col md:items-start">
        <div className="text-sm">
          <p className="font-medium">{actor.name}</p>
          <p className="text-white/70">{t(`roles.${actor.role}`)}</p>
        </div>
        <LocaleSwitch />
        <SignOut label={t("nav.signOut")} />
      </div>
    </aside>
  );
}
