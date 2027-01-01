"use server";

import { type ActionState, runAction } from "@/lib/action";
import { settingsInput, updateSettings } from "@/modules/settings/service";

export async function updateSettingsAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => updateSettings(ctx, settingsInput.parse(Object.fromEntries(form))));
}
