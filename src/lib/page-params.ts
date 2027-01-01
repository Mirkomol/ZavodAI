import { notFound } from "next/navigation";
import { z } from "zod";
import { AppError } from "./errors";

/** Manzildagi ID'ni tekshiradi va yozuv topilmasa 404 sahifasini körsatadi. */
export async function loadById<T>(id: string, load: (id: string) => Promise<T>): Promise<T> {
  if (!z.uuid().safeParse(id).success) notFound();
  try {
    return await load(id);
  } catch (error) {
    if (error instanceof AppError && error.code === "notFound") notFound();
    throw error;
  }
}
