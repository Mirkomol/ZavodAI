import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Field, Input } from "@/components/ui/field";
import { PageHeader, Panel } from "@/components/ui/page";
import { MIN_PASSWORD_LENGTH } from "@/modules/identity/auth";
import { changePasswordAction } from "./actions";

export default async function AccountPage() {
  const t = await getTranslations("account");
  return (
    <>
      <PageHeader title={t("title")} />
      <Panel className="max-w-md">
        <h2 className="mb-4">{t("change")}</h2>
        <ActionForm action={changePasswordAction} submitLabel={t("change")}>
          <Field label={t("current")}>
            {(ids) => (
              <Input
                {...ids}
                name="current"
                type="password"
                autoComplete="current-password"
                required
              />
            )}
          </Field>
          <Field label={t("next")} hint={t("hint")}>
            {(ids) => (
              <Input
                {...ids}
                name="next"
                type="password"
                autoComplete="new-password"
                required
                minLength={MIN_PASSWORD_LENGTH}
              />
            )}
          </Field>
        </ActionForm>
      </Panel>
    </>
  );
}
