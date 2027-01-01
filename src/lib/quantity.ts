import { z } from "zod";

/** Miqdorlar bazada 3 xonagacha saqlanadi (metr, kilogramm). Suzuvchi nuqta xatosi yiğilib qolmaydi. */
export const roundQuantity = (value: number) => Math.round(value * 1000) / 1000;

const MAX = 99_999_999;
export const positiveQuantity = z.coerce.number().positive().max(MAX).transform(roundQuantity);
export const nonNegativeQuantity = z.coerce.number().min(0).max(MAX).transform(roundQuantity);

/** Bösh matn maydonini null qiladi. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

export const optionalId = z
  .union([z.literal(""), z.uuid()])
  .nullish()
  .transform((value) => value || null);
