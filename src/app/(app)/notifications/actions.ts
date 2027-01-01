"use server";

import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { toLocale } from "@/i18n/locales";
import { type ActionState, runAction } from "@/lib/action";
import { requireCtx } from "@/modules/identity/session";
import { markAllRead, openNotification } from "@/modules/notifications/service";
import { createLinkCode, getBotName, unlink } from "@/modules/telegram/links";

export async function openNotificationAction(form: FormData): Promise<void> {
  const href = await openNotification(await requireCtx(), String(form.get("id")));
  redirect(href ?? "/notifications");
}

export async function markAllReadAction(_: ActionState): Promise<ActionState> {
  return runAction(markAllRead);
}

export async function unlinkTelegramAction(_: ActionState): Promise<ActionState> {
  return runAction(unlink);
}

/** Bir martalik havola faqat shu xodimga qaytariladi va bazada ochiq körinishda turmaydi. */
export async function createTelegramLinkAction(): Promise<string | null> {
  const ctx = await requireCtx();
  const bot = await getBotName(ctx.db);
  if (!bot) return null;
  const code = await createLinkCode(ctx, toLocale(await getLocale()));
  return `https://t.me/${bot}?start=${code}`;
}
