"use server";

import { type ActionState, runAndOpen } from "@/lib/action";
import { changePassword } from "@/modules/identity/service";

export async function changePasswordAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAndOpen(
    async (ctx) => {
      await changePassword(ctx, {
        current: String(form.get("current")),
        next: String(form.get("next")),
      });
      return "/login";
    },
    (path) => path,
  );
}
