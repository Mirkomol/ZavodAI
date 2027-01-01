import { createGoogle } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { APICallError, type LanguageModel } from "ai";
import { env } from "@/lib/env";
import type { ErrorCode } from "@/lib/errors";

export type Model = Extract<LanguageModel, { specificationVersion: "v4" }>;

/** Limiti tugagan modelga shu vaqt ichida qayta murojaat qilinmaydi. */
const COOLDOWN_MS = 60_000;

const statusOf = (error: unknown) =>
  APICallError.isInstance(error) ? (error.statusCode ?? 0) : null;

/** Model yöq, limiti tugagan yoki xizmat ishlamayapti: keyingi model yordam berishi mumkin. */
function canTryNext(error: unknown): boolean {
  const status = statusOf(error);
  return status !== null && (status === 0 || [404, 408, 429].includes(status) || status >= 500);
}

/**
 * Modellarni navbat bilan sinaydi. Tekin tarifda kuchli modelning kunlik limiti kichik,
 * shuning uchun u tugasa yengilrog'iga ötiladi va tizim javobsiz qolmaydi.
 */
export function withFallback(models: Model[]): Model {
  const [first] = models;
  if (!first) throw new Error("Kamida bitta model kerak");
  const restUntil = new Map<Model, number>();

  async function run<T>(call: (model: Model) => PromiseLike<T>): Promise<T> {
    const ready = models.filter((model) => (restUntil.get(model) ?? 0) <= Date.now());
    const queue = ready.length > 0 ? ready : models;
    for (const [index, model] of queue.entries()) {
      try {
        return await call(model);
      } catch (error) {
        if (!canTryNext(error)) throw error;
        restUntil.set(model, Date.now() + COOLDOWN_MS);
        if (index === queue.length - 1) throw error;
      }
    }
    throw new Error("Model topilmadi");
  }

  return {
    specificationVersion: "v4",
    provider: first.provider,
    modelId: first.modelId,
    supportedUrls: {},
    doGenerate: (options) => run((model) => model.doGenerate(options)),
    doStream: (options) => run((model) => model.doStream(options)),
  };
}

let cached: Model | null | undefined;

/** Kalit qöyilmagan bölsa null: tizim qoidalar bilan ishlayveradi, faqat AI izohi bölmaydi. */
export function getModel(): Model | null {
  if (cached === undefined) {
    const { AI_API_KEY: apiKey, AI_BASE_URL: baseURL, AI_MODELS: names } = env();
    if (!apiKey && !baseURL) {
      cached = null;
    } else {
      const provider = baseURL
        ? createOpenAICompatible({ name: "ai", baseURL, apiKey, supportsStructuredOutputs: true })
        : createGoogle({ apiKey });
      cached = withFallback(names.map((name) => provider(name) as Model));
    }
  }
  return cached;
}

export function aiErrorCode(error: unknown): ErrorCode {
  return statusOf(error) === 429 ? "aiBusy" : "aiUnavailable";
}
