import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AppIcon } from "@/components/shell/app-icon";
import { LocaleSwitch } from "@/components/shell/locale-switch";
import { getCtx } from "@/modules/identity/session";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  if (await getCtx()) redirect("/");
  const t = await getTranslations();
  return (
    <main className="grid min-h-dvh content-center justify-items-center gap-6 bg-[radial-gradient(60rem_40rem_at_15%_-10%,#cfe4ff,transparent),radial-gradient(50rem_36rem_at_95%_110%,#e3dcff,transparent)] p-5">
      <div className="card w-full max-w-sm p-7 md:p-8">
        <div className="mb-7 grid justify-items-center gap-3 text-center">
          <AppIcon className="size-16" />
          <div>
            <p className="text-2xl font-bold tracking-tight">{t("app.name")}</p>
            <p className="text-steel-700">{t("app.tagline")}</p>
          </div>
        </div>
        <h1 className="mb-4 text-lg">{t("login.title")}</h1>
        <LoginForm />
      </div>
      <LocaleSwitch />
    </main>
  );
}
