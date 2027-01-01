import { describe, expect, it } from "vitest";
import { houseSpelling, unsupportedNumbers } from "./grounding";

const facts = {
  today: "2027-01-05",
  late: [{ number: "Y-0012", daysLate: 7, expected: "2026-12-29" }],
  quantity: 1250.5,
  item: "Bolt M12×40",
};

describe("AI matnidagi raqamlar", () => {
  it.each([
    "Y-0012 yuki 7 kun kechikdi, 29.12.2026 da kelishi kerak edi.",
    "5-yanvar holati: 1 250,5 kg, M12×40 bolt.",
    "1 ta yuk kechikdi.",
    "Raqamsiz matn.",
  ])("manbada bori ötadi: %s", (text) => expect(unsupportedNumbers(text, facts)).toEqual([]));

  it.each([
    ["Yuk 8 kun kechikdi.", ["8"]],
    ["Kelish sanasi 12.01.2027.", ["12.01.2027"]],
    ["Jami 1 251 kg, ya'ni 75% tayyor.", ["1 251", "75"]],
  ])("öylab topilgani ushlanadi: %s", (text, expected) =>
    expect(unsupportedNumbers(text, facts)).toEqual(expected),
  );

  it("özbekcha imlo loyiha qoidasiga keltiriladi", () =>
    expect(houseSpelling("Yo'q, o‘tgan oy O'zbekistonda bog'landi")).toBe(
      "Yöq, ötgan oy Özbekistonda bog'landi",
    ));
});
