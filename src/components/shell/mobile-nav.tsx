import { Bell, LayoutGrid } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AiOrb } from "@/components/ai/ai-orb";
import type { Actor } from "@/modules/identity/context";
import { AppIcon } from "./app-icon";
import { MenuSheet } from "./menu-sheet";
import { navFor } from "./nav";
import { NavLink } from "./nav-link";
import { NavList } from "./nav-list";
import { UnreadCount } from "./unread-count";
import { UserCard } from "./user-card";

const ANALYST_HREF = "/analyst";

const tab =
  "grid cursor-pointer justify-items-center gap-0.5 py-1.5 text-[0.6875rem] font-medium text-steel-500 aria-[current=page]:text-blueprint";

/** Telefonda: tepada nom va xabarlar, pastda iOS'dagidek asosiy bölimlar. */
export function MobileNav({ actor, unread }: { actor: Actor; unread: number }) {
  const t = useTranslations();
  return (
    <>
      <header className="sticky top-0 z-20 flex items-center gap-2.5 border-b border-black/5 bg-canvas/80 px-4 py-2 backdrop-blur-xl md:hidden">
        <AppIcon className="size-7" />
        <span className="font-semibold">{t("app.name")}</span>
        <Link
          href="/notifications"
          aria-label={t("nav.notifications")}
          className="relative ml-auto grid size-9 place-items-center rounded-full text-blueprint"
        >
          <Bell aria-hidden className="size-5" />
          <UnreadCount initial={unread} className="absolute -right-1 top-0" />
        </Link>
      </header>
      <nav
        aria-label={t("nav.label")}
        className="fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col border-t border-black/5 bg-sheet/95 px-1 backdrop-blur-xl md:hidden"
      >
        {navFor(actor.role).tabs.map(({ href, key, icon: Icon }) => (
          <NavLink key={href} href={href} className={tab}>
            {href === ANALYST_HREF ? (
              <AiOrb className="-mt-5 size-11 shadow-lg" />
            ) : (
              <Icon aria-hidden className="size-5.5" />
            )}
            {t(`nav.${key}`)}
          </NavLink>
        ))}
        <MenuSheet
          className={tab}
          label={
            <>
              <LayoutGrid aria-hidden className="size-5.5" />
              {t("nav.more")}
            </>
          }
        >
          <div className="grid gap-5">
            <NavList role={actor.role} />
            <div className="border-t border-steel-200 pt-3">
              <UserCard actor={actor} />
            </div>
          </div>
        </MenuSheet>
      </nav>
    </>
  );
}
