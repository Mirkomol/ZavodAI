"use server";

import { type ActionState, runAction } from "@/lib/action";
import { issueStock, issueStockInput } from "@/modules/inventory/service";
import { closeOrder, createOrder, orderInput, orderStatusInput } from "@/modules/orders/service";

export async function createOrderAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => createOrder(ctx, orderInput.parse(Object.fromEntries(form))));
}

export async function closeOrderAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => closeOrder(ctx, orderStatusInput.parse(Object.fromEntries(form))));
}

export async function issueStockAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => issueStock(ctx, issueStockInput.parse(Object.fromEntries(form))));
}
