"use server";

import { cookies } from "next/headers";
import { LOCALE_COOKIE, toLocale } from "@/i18n/locales";

export async function setLocale(formData: FormData) {
  (await cookies()).set(LOCALE_COOKIE, toLocale(String(formData.get("locale"))), {
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    path: "/",
  });
}
