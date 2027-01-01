import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { Field, Input } from "@/components/ui/field";
import { PageHeader, Panel } from "@/components/ui/page";
import { AppError } from "@/lib/errors";
import { can } from "@/modules/identity/roles";
import { requireCtx } from "@/modules/identity/session";
import { getSettings } from "@/modules/settings/service";
import { updateSettingsAction } from "./actions";

export default async function SettingsPage() {
  const ctx = await requireCtx();
  if (!can(ctx.actor.role, "settings.manage")) throw new AppError("forbidden");
  const [t, settings] = await Promise.all([getTranslations(), getSettings(ctx)]);
  return (
    <>
      <PageHeader title={t("settings.title")} hint={t("settings.hint")} />
      <Panel className="max-w-2xl">
        <h2 className="mb-4">{t("settings.colors")}</h2>
        <ActionForm
          action={updateSettingsAction}
          submitLabel={t("common.save")}
          successLabel={t("common.saved")}
        >
          {(["warnDays", "stuckDays"] as const).map((name) => (
            <Field key={name} label={t(`settings.${name}`)}>
              {(ids) => (
                <Input
                  {...ids}
                  name={name}
                  type="number"
                  min={name === "warnDays" ? 0 : 1}
                  max={60}
                  required
                  defaultValue={settings[name]}
                  className="w-24"
                />
              )}
            </Field>
          ))}
        </ActionForm>
      </Panel>
    </>
  );
}
