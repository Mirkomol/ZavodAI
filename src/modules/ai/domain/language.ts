import type { Locale } from "@/i18n/locales";

/** Javob savol tilida bölishi kerak. Yengil model buni özi adashtiradi, shuning uchun tilni kod aniqlaydi. */
export function questionLocale(question: string, fallback: Locale): Locale {
  if (/[ўқғҳ]/i.test(question)) return "uz";
  if (/[а-яё]/i.test(question)) return "ru";
  // "B-101?" kabi savolda til bilinmaydi.
  return /[a-z]{3}/i.test(question) ? "uz" : fallback;
}
