import { useTranslations } from "next-intl";
import type { Actor } from "@/modules/identity/context";
import { AppIcon } from "./app-icon";
import { NavList } from "./nav-list";
import { UnreadCount } from "./unread-count";
import { UserCard } from "./user-card";

export function Sidebar({ actor, unread }: { actor: Actor; unread: number }) {
  const t = useTranslations();
  return (
    <aside className="card sticky top-3 m-3 mr-0 hidden h-[calc(100dvh-1.5rem)] w-62 shrink-0 flex-col gap-4 p-3 md:flex">
      <div className="flex items-center gap-2.5 px-1.5 pt-1">
        <AppIcon />
        <p className="leading-tight">
          <span className="block text-lg font-bold tracking-tight">{t("app.name")}</span>
          <span className="text-xs text-steel-500">{t("app.tagline")}</span>
        </p>
      </div>
      <nav
        aria-label={t("nav.label")}
        className="relative grid min-h-0 flex-1 content-start gap-4 overflow-y-auto"
      >
        <NavList role={actor.role} unread={<UnreadCount initial={unread} className="ml-auto" />} />
      </nav>
      <div className="border-t border-steel-200 pt-3">
        <UserCard actor={actor} />
      </div>
    </aside>
  );
}
