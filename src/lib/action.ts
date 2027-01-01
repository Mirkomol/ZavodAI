import "server-only";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import type { Ctx } from "@/modules/identity/context";
import { requireCtx } from "@/modules/identity/session";
import { AppError, type ErrorCode } from "./errors";

export type ActionState =
  { status: "idle" } | { status: "ok" } | { status: "error"; code: ErrorCode };

export function toErrorCode(error: unknown): ErrorCode {
  if (error instanceof AppError) return error.code;
  if (error instanceof ZodError) return "invalidInput";
  console.error(error);
  return "unexpected";
}

/** Server action qobig'i: sessiya, xatoni kodga aylantirish va sahifani yangilash bitta joyda. */
export async function runAction(work: (ctx: Ctx) => Promise<unknown>): Promise<ActionState> {
  const ctx = await requireCtx();
  try {
    await work(ctx);
  } catch (error) {
    return { status: "error", code: toErrorCode(error) };
  }
  revalidatePath("/", "layout");
  return { status: "ok" };
}
