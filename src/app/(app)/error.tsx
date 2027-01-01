"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button, buttonStyles } from "@/components/ui/button";

/** Menyu joyida qoladi, xodim boshqa sahifaga öta oladi. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("failure");
  const forbidden =
    error instanceof Error && (error as Error & { digest?: string }).digest === "forbidden";
  const reason = forbidden ? "forbidden" : "unexpected";
  return (
    <div className="grid max-w-prose gap-4 py-8">
      <h1>{t(reason)}</h1>
      <p>{t(`${reason}Hint`)}</p>
      <div className="flex gap-2">
        {forbidden ? null : <Button onClick={retry}>{t("retry")}</Button>}
        <Link href="/" className={buttonStyles({ variant: "secondary" })}>
          {t("home")}
        </Link>
      </div>
    </div>
  );
}
