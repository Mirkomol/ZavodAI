import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LocaleSwitch } from "@/components/shell/locale-switch";
import { getCtx } from "@/modules/identity/session";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  if (await getCtx()) redirect("/");
  const t = await getTranslations();
  return (
    <main className="grid min-h-dvh md:grid-cols-[minmax(16rem,2fr)_3fr]">
      <div className="flex flex-col justify-between gap-6 bg-ink p-6 text-white md:p-10">
        <div>
          <p className="font-display text-5xl font-bold">{t("app.name")}</p>
          <p className="mt-1 text-white/75">{t("app.tagline")}</p>
        </div>
        <LocaleSwitch />
      </div>
      <div className="flex items-center bg-sheet p-6 md:p-16">
        <div className="w-full max-w-sm">
          <h1 className="mb-6">{t("login.title")}</h1>
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
