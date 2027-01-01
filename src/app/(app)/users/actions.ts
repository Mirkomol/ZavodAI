"use server";

import { type ActionState, runAction } from "@/lib/action";
import {
  createUser,
  createUserInput,
  updateUser,
  updateUserInput,
} from "@/modules/identity/service";

export async function createUserAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => createUser(ctx, createUserInput.parse(Object.fromEntries(form))));
}

export async function updateUserAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) =>
    updateUser(
      ctx,
      updateUserInput.parse({
        id: form.get("id"),
        role: form.get("role"),
        active: form.get("active") === "true",
        password: form.get("password") || undefined,
      }),
    ),
  );
}
