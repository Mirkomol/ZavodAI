import { getLocale } from "next-intl/server";
import { toLocale } from "@/i18n/locales";
import { toErrorCode } from "@/lib/action";
import { env } from "@/lib/env";
import { answerChat } from "@/modules/ai/chat";
import { getModel } from "@/modules/ai/provider";
import { getCtx } from "@/modules/identity/session";

/** Xato bölsa javob matni tarjima kaliti: sahifa uni errors.<kod> orqali körsatadi. */
export async function POST(request: Request) {
  const ctx = await getCtx();
  if (!ctx) return new Response("forbidden", { status: 401 });
  const body: unknown = await request.json().catch(() => null);
  try {
    return await answerChat(ctx, body, {
      model: getModel("chat"),
      locale: toLocale(await getLocale()),
      timeZone: env().APP_TIMEZONE,
      signal: request.signal,
    });
  } catch (error) {
    const code = toErrorCode(error);
    return new Response(code, { status: code === "unexpected" ? 500 : 400 });
  }
}
