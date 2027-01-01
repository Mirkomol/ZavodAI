import { createGoogle } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { APICallError, type LanguageModel } from "ai";
import { env } from "@/lib/env";
import type { ErrorCode } from "@/lib/errors";

export type Model = Extract<LanguageModel, { specificationVersion: "v4" }>;

/** Limiti tugagan modelga shu vaqt ichida qayta murojaat qilinmaydi. */
const COOLDOWN_MS = 60_000;
/** Zaxirasi bor model shu vaqtda javob boshlamasa, osilib qolgan hisoblanadi. */
const PATIENCE_MS = 15_000;

const statusOf = (error: unknown) =>
  APICallError.isInstance(error) ? (error.statusCode ?? 0) : null;

/** Model yöq, limiti tugagan yoki xizmat ishlamayapti: keyingi model yordam berishi mumkin. */
function canTryNext(error: unknown): boolean {
  const status = statusOf(error);
  return status !== null && (status === 0 || [404, 408, 429].includes(status) || status >= 500);
}

/**
 * Modellarni navbat bilan sinaydi. Tekin tarifda kuchli modelning kunlik limiti kichik,
 * shuning uchun u tugasa yengilroğiga ötiladi va tizim javobsiz qolmaydi.
 */
export function withFallback(models: Model[], patienceMs = PATIENCE_MS): Model {
  const [first] = models;
  if (!first) throw new Error("Kamida bitta model kerak");
  const restUntil = new Map<Model, number>();

  async function run<T>(
    outer: AbortSignal | undefined,
    call: (model: Model, signal: AbortSignal | undefined) => PromiseLike<T>,
  ): Promise<T> {
    const ready = models.filter((model) => (restUntil.get(model) ?? 0) <= Date.now());
    const queue = ready.length > 0 ? ready : models;
    for (const [index, model] of queue.entries()) {
      const isLast = index === queue.length - 1;
      const stuck = new AbortController();
      const timer = isLast ? undefined : setTimeout(() => stuck.abort(), patienceMs);
      try {
        return await call(model, outer ? AbortSignal.any([outer, stuck.signal]) : stuck.signal);
      } catch (error) {
        if (outer?.aborted || !(stuck.signal.aborted || canTryNext(error))) throw error;
        restUntil.set(model, Date.now() + COOLDOWN_MS);
        if (isLast) throw error;
      } finally {
        // Javob boshlandi: endi uni yarmida uzmaymiz.
        clearTimeout(timer);
      }
    }
    throw new Error("Model topilmadi");
  }

  return {
    specificationVersion: "v4",
    provider: first.provider,
    modelId: first.modelId,
    supportedUrls: {},
    doGenerate: (options) =>
      run(options.abortSignal, (model, abortSignal) =>
        model.doGenerate({ ...options, abortSignal }),
      ),
    doStream: (options) =>
      run(options.abortSignal, (model, abortSignal) => model.doStream({ ...options, abortSignal })),
  };
}

let cached: { note: Model; chat: Model } | null | undefined;

/**
 * Kalit qöyilmagan bölsa null: tizim qoidalar bilan ishlayveradi, faqat AI izohi bölmaydi.
 * Izoh bitta sörov va sifat muhim: kuchli modeldan boshlanadi. Chatdagi bitta savol bir nechta
 * sörov sarflaydi: limiti katta va tez, yani röyxatdagi oxirgi modeldan boshlanadi.
 */
export function getModel(purpose: "note" | "chat" = "note"): Model | null {
  if (cached === undefined) {
    const { AI_API_KEY: apiKey, AI_BASE_URL: baseURL, AI_MODELS: names } = env();
    if (!apiKey && !baseURL) {
      cached = null;
    } else {
      const provider = baseURL
        ? createOpenAICompatible({ name: "ai", baseURL, apiKey, supportsStructuredOutputs: true })
        : createGoogle({ apiKey });
      const models = names.map((name) => provider(name) as Model);
      cached = { note: withFallback(models), chat: withFallback(models.toReversed()) };
    }
  }
  return cached?.[purpose] ?? null;
}

export function aiErrorCode(error: unknown): ErrorCode {
  return statusOf(error) === 429 ? "aiBusy" : "aiUnavailable";
}
