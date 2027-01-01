import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page";
import { requireCtx } from "@/modules/identity/session";

export default async function HomePage() {
  const { actor } = await requireCtx();
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t("home.greeting", { name: actor.name })} />
      <p>{t("home.role", { role: t(`roles.${actor.role}`) })}</p>
    </>
  );
}
