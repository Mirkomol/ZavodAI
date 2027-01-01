import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Role } from "@/modules/identity/roles";
import { navFor } from "./nav";
import { NavLink } from "./nav-link";

/** Hamma bölimlar guruhlab: yon menyuda ham, telefondagi töliq menyuda ham shu. */
export function NavList({ role, unread }: { role: Role; unread?: ReactNode }) {
  const t = useTranslations();
  return navFor(role).groups.map(({ key, items }) => (
    <div key={key}>
      <p className="px-2 pb-1 text-xs font-medium text-steel-500">{t(`navGroups.${key}`)}</p>
      <ul className="grid gap-0.5">
        {items.map(({ href, key: name, icon: Icon, tile }) => (
          <li key={href}>
            <NavLink
              href={href}
              className="group flex items-center gap-2.5 rounded-control px-2 py-1.5 text-sm hover:bg-steel-100 aria-[current=page]:bg-blueprint aria-[current=page]:font-medium aria-[current=page]:text-white"
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-[0.4rem] text-white group-aria-[current=page]:bg-white/20",
                  tile,
                )}
              >
                <Icon className="size-3.5" strokeWidth={2.25} />
              </span>
              {t(`nav.${name}`)}
              {name === "notifications" ? unread : null}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  ));
}
