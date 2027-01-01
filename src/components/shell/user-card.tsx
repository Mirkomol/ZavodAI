import Link from "next/link";
import { useTranslations } from "next-intl";
import type { Actor } from "@/modules/identity/context";
import { LocaleSwitch } from "./locale-switch";
import { SignOut } from "./sign-out";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

export function UserCard({ actor }: { actor: Actor }) {
  const t = useTranslations();
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-1">
        <Link
          href="/account"
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-control p-1.5 hover:bg-steel-100"
        >
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-b from-[#9aa4b5] to-[#737d90] text-sm font-semibold text-white"
          >
            {initials(actor.name)}
          </span>
          <span className="min-w-0 text-sm leading-tight">
            <span className="block truncate font-medium">{actor.name}</span>
            <span className="text-steel-500">{t(`roles.${actor.role}`)}</span>
          </span>
        </Link>
        <SignOut label={t("nav.signOut")} />
      </div>
      <LocaleSwitch className="w-full *:flex-1" />
    </div>
  );
}
