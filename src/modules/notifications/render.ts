import { createTranslator } from "next-intl";
import type { Locale } from "@/i18n/locales";
import { formatDay } from "@/lib/dates";
import ru from "@/messages/ru.json";
import uz from "@/messages/uz.json";
import type { NotificationKind, NotificationParams } from "./domain/kinds";

const MESSAGES: Record<Locale, typeof uz> = { uz, ru };

/** Sayt sörovidan tashqarida (bot, fon ishi) ham ishlaydigan tarjimon. */
export function translatorFor(locale: Locale) {
  return createTranslator({ locale, messages: MESSAGES[locale] });
}

/** Parametrlar bazada tilsiz turadi: bosqich nomi va sana öqiyotgan odam tilida chiqadi. */
export function renderNotification(
  locale: Locale,
  kind: NotificationKind,
  params: NotificationParams,
): string {
  const t = translatorFor(locale) as unknown as (key: string, values?: object) => string;
  const values = { ...params };
  if (typeof params.stage === "string") values.stage = t(`stages.${params.stage}`);
  if (typeof params.date === "string") values.date = formatDay(params.date);
  return t(`notifications.kinds.${kind}`, values);
}
