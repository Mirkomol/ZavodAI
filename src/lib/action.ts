import "server-only";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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

/** Yangi yozuv ochib, uning sahifasiga ötkazadi. */
export async function runAndOpen(
  work: (ctx: Ctx) => Promise<string>,
  path: (id: string) => string,
): Promise<ActionState> {
  let id = "";
  const state = await runAction(async (ctx) => {
    id = await work(ctx);
  });
  if (state.status === "ok") redirect(path(id));
  return state;
}
