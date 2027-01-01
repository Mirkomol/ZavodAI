import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url(),
  APP_URL: z.url().default("http://localhost:3100"),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET kamida 32 belgi bölishi kerak"),
  APP_TIMEZONE: z.string().default("Asia/Tashkent"),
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
