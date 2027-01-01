import { getLocale } from "next-intl/server";
import { setLocale } from "@/app/actions";
import { LOCALES } from "@/i18n/locales";
import { cn } from "@/lib/cn";

const LABELS = { uz: "Özbekcha", ru: "Русский" } as const;

export async function LocaleSwitch({ className }: { className?: string }) {
  const current = await getLocale();
  return (
    <form action={setLocale} className={cn("segmented", className)}>
      {LOCALES.map((locale) => (
        <button
          key={locale}
          type="submit"
          name="locale"
          value={locale}
          lang={locale}
          aria-pressed={locale === current}
        >
          {LABELS[locale]}
        </button>
      ))}
    </form>
  );
}
