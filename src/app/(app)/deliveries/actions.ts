"use server";

import { type ActionState, runAction } from "@/lib/action";
import { env } from "@/lib/env";
import {
  forecastInput,
  receiveDelivery,
  receiveInput,
  setDeliveryStage,
  setForecast,
  stageInput,
  writeOffInput,
  writeOffRemainder,
} from "@/modules/deliveries/service";

export async function setStageAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => setDeliveryStage(ctx, stageInput.parse(Object.fromEntries(form))));
}

export async function setForecastAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => setForecast(ctx, forecastInput.parse(Object.fromEntries(form))));
}

export async function receiveAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) => {
    const lines = form.getAll("lineId").flatMap((lineId) => {
      const quantity = form.get(`quantity.${lineId}`);
      return quantity ? [{ lineId, quantity }] : [];
    });
    const input = receiveInput.parse({
      id: form.get("id"),
      version: form.get("version"),
      note: form.get("note"),
      lines,
    });
    return receiveDelivery(ctx, input, env().APP_TIMEZONE);
  });
}

export async function writeOffAction(_: ActionState, form: FormData): Promise<ActionState> {
  return runAction((ctx) =>
    writeOffRemainder(ctx, writeOffInput.parse(Object.fromEntries(form)), env().APP_TIMEZONE),
  );
}
