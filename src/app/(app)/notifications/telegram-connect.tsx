"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, buttonStyles } from "@/components/ui/button";
import { createTelegramLinkAction } from "./actions";

export function TelegramConnect() {
  const t = useTranslations("telegram");
  const [link, create, pending] = useActionState(createTelegramLinkAction, null);
  if (link) {
    return (
      <div className="grid justify-items-start gap-3">
        <a href={link} target="_blank" rel="noreferrer" className={buttonStyles()}>
          {t("openBot")}
        </a>
        <p className="text-sm text-steel-700">{t("steps")}</p>
      </div>
    );
  }
  return (
    <form action={create}>
      <Button type="submit" disabled={pending}>
        {t("connect")}
      </Button>
    </form>
  );
}
