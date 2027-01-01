"use server";

import { type ActionState, runAction } from "@/lib/action";
import { createItem, itemInput, updateItem, updateItemInput } from "@/modules/catalog/service";
import { countStock, countStockInput } from "@/modules/inventory/service";

const fields = (form: FormData) => ({
  ...Object.fromEntries(form),
  needsDrawing: form.get("needsDrawing") === "on",
});

export async function createItemAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => createItem(ctx, itemInput.parse(fields(form))));
}

export async function updateItemAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => updateItem(ctx, updateItemInput.parse(fields(form))));
}

export async function countStockAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => countStock(ctx, countStockInput.parse(Object.fromEntries(form))));
}
