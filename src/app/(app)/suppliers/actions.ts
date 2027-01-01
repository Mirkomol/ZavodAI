"use server";

import { type ActionState, runAction } from "@/lib/action";
import {
  createSupplier,
  setSupplierActive,
  supplierInput,
  supplierStatusInput,
} from "@/modules/suppliers/service";

export async function createSupplierAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => createSupplier(ctx, supplierInput.parse(Object.fromEntries(form))));
}

export async function setSupplierActiveAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return runAction((ctx) =>
    setSupplierActive(
      ctx,
      supplierStatusInput.parse({ id: form.get("id"), active: form.get("active") === "true" }),
    ),
  );
}
