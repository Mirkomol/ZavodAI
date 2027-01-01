import { expect, it } from "vitest";
import { questionLocale } from "./language";

it.each([
  ["Какие поставки опаздывают?", "uz", "ru"],
  ["Қайси юк кечикяпти?", "ru", "uz"],
  ["Qaysi yuk kechikyapti?", "ru", "uz"],
  ["B-101?", "ru", "ru"],
  ["B-101?", "uz", "uz"],
] as const)("%s (sayt tili %s) savoliga %s tilida javob beriladi", (question, site, expected) => {
  expect(questionLocale(question, site)).toBe(expected);
});
