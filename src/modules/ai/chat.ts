import {
  createUIMessageStreamResponse,
  isStepCount,
  type ModelMessage,
  ToolLoopAgent,
  toUIMessageStream,
} from "ai";
import { z } from "zod";
import type { Locale } from "@/i18n/locales";
import { todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import type { Ctx } from "@/modules/identity/context";
import { houseSpelling } from "./domain/grounding";
import { questionLocale } from "./domain/language";
import { BASE_RULES, chargeUsage, glossary } from "./notes";
import { aiErrorCode, type Model } from "./provider";
import { chatTools } from "./tools";

export const MAX_QUESTION = 1000;
export const MAX_HISTORY = 12;
const MAX_STEPS = 6;
const TIMEOUT_MS = 90_000;

/** Brauzerdan faqat matn olinadi: vosita javobini soxtalashtirib yuborib bölmaydi. */
export const chatInput = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(8000) }))
    .min(1)
    .max(MAX_HISTORY)
    .refine((messages) => {
      const last = messages.at(-1);
      return last?.role === "user" && last.text.trim() !== "" && last.text.length <= MAX_QUESTION;
    }),
});

interface ChatOptions {
  model: Model | null;
  locale: Locale;
  timeZone: string;
  signal?: AbortSignal;
}

export type ChatMessage = z.infer<typeof chatInput>["messages"][number];

/** Sayt va Telegram uchun bitta yöl: bir xil ruxsat, limit va qoidalar. */
async function prepare(ctx: Ctx, raw: unknown, { model, locale, timeZone, signal }: ChatOptions) {
  const { messages } = chatInput.parse(raw);
  if (!model) throw new AppError("aiOff");
  await chargeUsage(ctx);

  const language = questionLocale(messages.at(-1)?.text ?? "", locale);
  const agent = new ToolLoopAgent({
    model,
    maxRetries: 0,
    stopWhen: isStepCount(MAX_STEPS),
    // Oxirgi qadamda izlash tugaydi: topilgani böyicha javob yozilsin.
    prepareStep: ({ stepNumber }) =>
      stepNumber === MAX_STEPS - 1 ? { toolChoice: "none" } : undefined,
    instructions: `${BASE_RULES}
- Look the answer up with the tools before you answer. If they do not have it, say so.
- You can only read. If asked to change something, say which page of the system does it.
- You do not have prices, customers or contact details. Say that if asked.
- If asked why, or what to do, open the order, requisition or delivery in question and name the exact item, supplier or department that causes it.
- Give a reason only if the data states it. Otherwise say that the reason is not recorded in the system and who to ask. Never guess, not even in brackets.
- Answer only questions about this factory's supply.
- Write dates as DD.MM.YYYY. Call records what the glossary calls them.
- Keep it short. Use "- " for lists. No tables and no headings.
Today is ${todayIn(timeZone)}. Glossary: ${glossary(language)}
Write the whole answer in ${language === "uz" ? "Uzbek (Latin script)" : "Russian"}.`,
    tools: chatTools(ctx, timeZone),
  });
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return {
    agent,
    call: {
      messages: messages.map(({ role, text }): ModelMessage => ({ role, content: text })),
      abortSignal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    },
  };
}

/** Telegram uchun: javob bölaklab emas, tayyor matn bölib keladi. */
export async function answerText(
  ctx: Ctx,
  messages: ChatMessage[],
  options: ChatOptions,
): Promise<string> {
  const { agent, call } = await prepare(ctx, { messages }, options);
  let text = "";
  try {
    ({ text } = await agent.generate(call));
  } catch (error) {
    console.error("AI javob bermadi:", error instanceof Error ? error.name : "nomalum xato");
    throw new AppError(aiErrorCode(error));
  }
  if (!text.trim()) throw new AppError("aiUnavailable");
  return houseSpelling(text.trim());
}

export async function answerChat(ctx: Ctx, raw: unknown, options: ChatOptions): Promise<Response> {
  const { agent, call } = await prepare(ctx, raw, options);
  const result = await agent.stream(call);
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      sendReasoning: false,
      onError: (error) => {
        console.error("AI chat xatosi:", error instanceof Error ? error.name : "nomalum xato");
        return aiErrorCode(error);
      },
    }),
  });
}
