import type { Locale } from "@/i18n/locales";
import { formatDay, todayIn } from "@/lib/dates";
import { getLatestReport } from "@/modules/ai/reports";
import type { ReportKind } from "@/modules/ai/schema";
import { getDashboard } from "@/modules/analytics/service";
import type { Ctx } from "@/modules/identity/context";
import { translatorFor } from "@/modules/notifications/render";
import { drawDashboard } from "./dashboard-image";
import type { Outgoing } from "./outbox";

/** Telegram rasm ostiga köpi bilan 1024 belgi qabul qiladi. */
const MAX_CAPTION = 1024;
const clip = (text: string) =>
  text.length <= MAX_CAPTION ? text : `${text.slice(0, MAX_CAPTION - 1)}…`;

/** Kun boshida dushanba haftalik, qolgan kunlari kunlik hisobot yoziladi: bugungisi olinadi. */
async function todaysReport(ctx: Ctx, today: string) {
  const reports = await Promise.all([
    getLatestReport(ctx, "daily"),
    getLatestReport(ctx, "weekly"),
  ]);
  return reports.find((report) => report?.day === today) ?? null;
}

/**
 * Dashboard rasmi va AI xulosasi bitta xabarda. Rasmdagi raqamlar hozirgi holat,
 * xulosa esa bugungi hisobotdan: bot tugmasi tekin AI limitini sarflamaydi.
 */
export async function composeReport(
  ctx: Ctx,
  { kind, locale, timeZone }: { kind?: ReportKind; locale: Locale; timeZone: string },
): Promise<Required<Outgoing>> {
  const t = translatorFor(locale);
  const today = todayIn(timeZone);
  const [data, report] = await Promise.all([
    getDashboard(ctx, timeZone),
    kind ? getLatestReport(ctx, kind) : todaysReport(ctx, today),
  ]);
  const shownKind = kind ?? report?.kind ?? "daily";
  const note = report?.day === today ? report.note?.[locale] : undefined;
  const photo = await drawDashboard({ data, kind: shownKind, day: today, locale });
  const actions = note?.actions.map((action, index) => `${index + 1}. ${action}`) ?? [];
  const text = [
    `${t(`bot.report.${shownKind}`)}, ${formatDay(today)}`,
    note?.summary ?? t("bot.noNote"),
    ...(actions.length > 0 ? [`${t("analyst.whatToDo")}:\n${actions.join("\n")}`] : []),
  ].join("\n\n");
  return { photo, text: clip(text) };
}
