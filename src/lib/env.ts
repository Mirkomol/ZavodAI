import { z } from "zod";

const optional = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);

const DEFAULT_MODELS = "gemini-4-hydrogen,gemini-3.8-flash,gemini-3.5-flash-lite";

const schema = z.object({
  DATABASE_URL: z.url(),
  APP_URL: z.url().default("http://localhost:3100"),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET kamida 32 belgi bölishi kerak"),
  APP_TIMEZONE: z.string().default("Asia/Tashkent"),
  /** Google AI Studio kaliti yoki AI_BASE_URL dagi xizmat kaliti. Bösh bölsa AI öchiq turadi. */
  AI_API_KEY: optional,
  /** OpenAI bilan mos xizmat manzili (OpenRouter, Groq, Ollama). Bösh bölsa Gemini ishlatiladi. */
  AI_BASE_URL: optional.pipe(z.url().optional()),
  /** Vergul bilan, eng yaxshisi birinchi. Biri limitga yetsa keyingisiga ötiladi. */
  AI_MODELS: z
    .string()
    .optional()
    .transform((value) => (value?.trim() || DEFAULT_MODELS).split(",").map((name) => name.trim())),
  /** Bösh bölsa bot ishga tushmaydi, qolgan hammasi ishlayveradi. */
  TELEGRAM_BOT_TOKEN: optional,
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Sozlamalar birinchi murojaatda tekshiriladi, shunda build vaqtida .env talab qilinmaydi. */
export function env(): Env {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(`Sozlamalarda xato:\n${z.prettifyError(parsed.error)}`);
    }
    cached = parsed.data;
  }
  return cached;
}
