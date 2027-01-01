"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionState, runAction } from "@/lib/action";
import { env } from "@/lib/env";
import { getModel } from "@/modules/ai/provider";
import { refreshReport } from "@/modules/ai/reports";
import { REPORT_KINDS } from "@/modules/ai/schema";

export async function refreshReportAction(_: ActionState, form: FormData): Promise<ActionState> {
  const state = await runAction((ctx) =>
    refreshReport(
      ctx,
      getModel(),
      z.enum(REPORT_KINDS).parse(form.get("kind")),
      env().APP_TIMEZONE,
    ),
  );
  // AI javob bermasa ham raqamlar saqlanadi: ular darhol körinsin.
  if (state.status === "error") revalidatePath("/", "layout");
  return state;
}
