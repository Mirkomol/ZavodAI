import { APICallError, simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};
const finish = (unified: "stop" | "tool-calls") => ({ unified, raw: undefined });

/** Har chaqiruvda navbatdagi javobni beradi, oxirgisi takrorlanadi. */
export function writes(...answers: unknown[]) {
  let call = 0;
  return new MockLanguageModelV4({
    doGenerate: async () => {
      const answer = answers[Math.min(call++, answers.length - 1)];
      return {
        content: [{ type: "text", text: JSON.stringify(answer) }],
        finishReason: finish("stop"),
        usage,
        warnings: [],
      };
    },
  });
}

export const refuses = (statusCode: number) =>
  new MockLanguageModelV4({
    doGenerate: async () => {
      throw new APICallError({ message: "x", url: "x", requestBodyValues: {}, statusCode });
    },
  });

/** Avval berilgan vositalarni chaqiradi, keyin matn yozadi. */
export function chats(calls: { tool: string; input?: unknown }[], text = "Tayyor") {
  let step = 0;
  return new MockLanguageModelV4({
    doGenerate: async () => {
      const call = calls[step++];
      return {
        content: [
          call
            ? {
                type: "tool-call" as const,
                toolCallId: `call-${step}`,
                toolName: call.tool,
                input: JSON.stringify(call.input ?? {}),
              }
            : { type: "text" as const, text },
        ],
        finishReason: finish(call ? "tool-calls" : "stop"),
        usage,
        warnings: [],
      };
    },
    doStream: async () => {
      const call = calls[step++];
      return {
        stream: simulateReadableStream({
          initialDelayInMs: null,
          chunkDelayInMs: null,
          chunks: [
            { type: "stream-start" as const, warnings: [] },
            ...(call
              ? [
                  {
                    type: "tool-call" as const,
                    toolCallId: `call-${step}`,
                    toolName: call.tool,
                    input: JSON.stringify(call.input ?? {}),
                  },
                ]
              : [
                  { type: "text-start" as const, id: "1" },
                  { type: "text-delta" as const, id: "1", delta: text },
                  { type: "text-end" as const, id: "1" },
                ]),
            {
              type: "finish" as const,
              finishReason: finish(call ? "tool-calls" : "stop"),
              usage,
            },
          ],
        }),
      };
    },
  });
}
