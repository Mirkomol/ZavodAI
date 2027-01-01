"use server";

import { type ActionState, runAction } from "@/lib/action";
import {
  bomLineInput,
  createProduct,
  productInput,
  removeBomLine,
  removeBomLineInput,
  setBomLine,
} from "@/modules/catalog/service";

export async function createProductAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => createProduct(ctx, productInput.parse(Object.fromEntries(form))));
}

export async function setBomLineAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => setBomLine(ctx, bomLineInput.parse(Object.fromEntries(form))));
}

export async function removeBomLineAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => removeBomLine(ctx, removeBomLineInput.parse(Object.fromEntries(form))));
}
