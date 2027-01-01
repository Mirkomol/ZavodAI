import { APICallError, generateText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { type Model, withFallback } from "./provider";

const failing = (statusCode?: number) =>
  new MockLanguageModelV4({
    doGenerate: async () => {
      throw new APICallError({ message: "x", url: "x", requestBodyValues: {}, statusCode });
    },
  });
const answering = (text: string) =>
  new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text }],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
      warnings: [],
    }),
  });
const ask = async (model: Model) =>
  (await generateText({ model, prompt: "salom", maxRetries: 0 })).text;

describe("modellar navbati", () => {
  it.each([429, 404, 503, undefined])("%s xatosida keyingi modelga ötadi", async (status) => {
    const first = failing(status);
    const model = withFallback([first, answering("zaxira")]);
    expect(await ask(model)).toBe("zaxira");
    // Limiti tugagan model bir daqiqa bezovta qilinmaydi.
    expect(await ask(model)).toBe("zaxira");
    expect(first.doGenerateCalls).toHaveLength(1);
  });

  it("kalit notöğri bölsa boshqa modelni sinab vaqt ketkazmaydi", async () => {
    const second = answering("zaxira");
    await expect(ask(withFallback([failing(401), second]))).rejects.toMatchObject({
      statusCode: 401,
    });
    expect(second.doGenerateCalls).toHaveLength(0);
  });

  it("hammasi band bölsa xato qaytadi, keyingi urinishda yana sinaladi", async () => {
    const model = withFallback([failing(429), failing(429)]);
    await expect(ask(model)).rejects.toMatchObject({ statusCode: 429 });
    await expect(ask(model)).rejects.toMatchObject({ statusCode: 429 });
  });
});
