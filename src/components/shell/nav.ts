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
import type messages from "@/messages/uz.json";
import { can, type Permission, type Role } from "@/modules/identity/roles";

type Messages = typeof messages;

export interface NavItem {
  href: string;
  key: keyof Omit<Messages["nav"], "label" | "signOut" | "more">;
  icon: LucideIcon;
  /** Belgi foni. Yashil, sariq va qizil yöq: ular faqat holat uchun. */
  tile: string;
  permission?: Permission;
}

interface NavGroup {
  key: keyof Messages["navGroups"];
  items: NavItem[];
}

const GROUPS: NavGroup[] = [
  {
    key: "work",
    items: [
      { href: "/", key: "home", icon: House, tile: "bg-[#0a84ff]" },
      { href: "/analyst", key: "analyst", icon: Sparkles, tile: "bg-[#a550e6]" },
      { href: "/notifications", key: "notifications", icon: Bell, tile: "bg-[#5e5ce6]" },
    ],
  },
  {
    key: "process",
    items: [
      {
        href: "/requisitions",
        key: "requisitions",
        icon: ClipboardCheck,
        tile: "bg-[#0a84ff]",
        permission: "requisitions.view",
      },
      {
        href: "/deliveries",
        key: "deliveries",
        icon: Truck,
        tile: "bg-[#1c9fb8]",
        permission: "deliveries.view",
      },
      {
        href: "/orders",
        key: "orders",
        icon: Factory,
        tile: "bg-[#5e5ce6]",
        permission: "catalog.view",
      },
    ],
  },
  {
    key: "catalog",
    items: [
      {
        href: "/items",
        key: "items",
        icon: Warehouse,
        tile: "bg-[#a07a55]",
        permission: "catalog.view",
      },
      {
        href: "/products",
        key: "products",
        icon: Network,
        tile: "bg-[#1c9fb8]",
        permission: "catalog.view",
      },
      {
        href: "/suppliers",
        key: "suppliers",
        icon: Boxes,
        tile: "bg-[#a550e6]",
        permission: "suppliers.view",
      },
      { href: "/excel", key: "excel", icon: FileSpreadsheet, tile: "bg-[#0a84ff]" },
    ],
  },
  {
    key: "admin",
    items: [
      {
        href: "/users",
        key: "users",
        icon: Users,
        tile: "bg-[#5e5ce6]",
        permission: "users.manage",
      },
      {
        href: "/audit",
        key: "audit",
        icon: ClipboardList,
        tile: "bg-[#7d7d84]",
        permission: "audit.view",
      },
      {
        href: "/settings",
        key: "settings",
        icon: Settings,
        tile: "bg-[#7d7d84]",
        permission: "settings.manage",
      },
    ],
  },
];

/** Telefonda pastki qatorda turadigan bölimlar, qolgani "Menyu" ichida. */
const TABS = ["/", "/requisitions", "/deliveries", "/analyst"];

export function navFor(role: Role) {
  const groups = GROUPS.map(({ key, items }) => ({
    key,
    items: items.filter((item) => !item.permission || can(role, item.permission)),
  })).filter((group) => group.items.length > 0);
  const all = groups.flatMap((group) => group.items);
  return { groups, tabs: TABS.flatMap((href) => all.find((item) => item.href === href) ?? []) };
}
