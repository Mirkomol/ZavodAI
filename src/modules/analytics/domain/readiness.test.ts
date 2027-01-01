import { describe, expect, it } from "vitest";
import { orderRisk, planReadiness, riskTone } from "./readiness";

const today = "2027-03-01";
const noEta = () => null;

describe("buyurtma tayyorligi", () => {
  it("qoldiq avval muddati yaqin buyurtmaga beriladi, keyingisi yukni kutadi", () => {
    const plan = planReadiness(
      [
        { orderId: "yaqin", itemId: "motor", need: 2 },
        { orderId: "uzoq", itemId: "motor", need: 2 },
      ],
      [
        { itemId: "motor", quantity: 5, eta: "2027-03-20" },
        { itemId: "motor", quantity: 3, eta: today },
      ],
      today,
      noEta,
    );
    expect(plan.get("yaqin")).toEqual({ readyOn: today, shortageLines: 0, blockingItemId: null });
    expect(plan.get("uzoq")).toEqual({
      readyOn: "2027-03-20",
      shortageLines: 0,
      blockingItemId: "motor",
    });
  });

  it("eng kech keladigan detal buyurtmani ushlab turadi", () => {
    const plan = planReadiness(
      [
        { orderId: "a", itemId: "eshik", need: 1 },
        { orderId: "a", itemId: "motor", need: 1 },
        { orderId: "a", itemId: "kabel", need: 1 },
      ],
      [
        { itemId: "eshik", quantity: 1, eta: "2027-03-05" },
        { itemId: "motor", quantity: 1, eta: "2027-03-25" },
        { itemId: "kabel", quantity: 1, eta: "2027-03-10" },
      ],
      today,
      noEta,
    );
    expect(plan.get("a")).toMatchObject({ readyOn: "2027-03-25", blockingItemId: "motor" });
  });

  it("buyurtma qilinmagan detal yetishmovchilik hisoblanadi va odatiy muddat bilan baholanadi", () => {
    const plan = planReadiness(
      [{ orderId: "a", itemId: "motor", need: 3 }],
      [{ itemId: "motor", quantity: 1, eta: today }],
      today,
      () => "2027-04-15",
    );
    expect(plan.get("a")).toEqual({
      readyOn: "2027-04-15",
      shortageLines: 1,
      blockingItemId: "motor",
    });
  });

  it("sanasi nomalum detal bölsa tayyor kun ham nomalum", () => {
    const plan = planReadiness(
      [
        { orderId: "a", itemId: "motor", need: 1 },
        { orderId: "a", itemId: "kabel", need: 1 },
      ],
      [{ itemId: "kabel", quantity: 1, eta: "2027-05-01" }],
      today,
      noEta,
    );
    expect(plan.get("a")).toMatchObject({ readyOn: null, blockingItemId: "motor" });
  });
});

describe("buyurtma xavfi", () => {
  const risk = (dueDate: string, readyOn: string | null, shortageLines = 0) =>
    orderRisk({ dueDate, readyOn, shortageLines }, today, 3);

  it.each([
    ["2027-02-27", today, 0, "overdue", "late"],
    ["2027-03-10", "2027-03-11", 0, "partsLate", "late"],
    ["2027-03-10", null, 0, "unknownDate", "warn"],
    ["2027-04-30", "2027-03-20", 2, "shortage", "warn"],
    ["2027-03-10", "2027-03-08", 0, "tight", "warn"],
    ["2027-03-10", "2027-03-05", 0, "none", "ok"],
    ["2027-03-02", today, 0, "none", "ok"],
  ] as const)("muddat %s, tayyor %s, yetishmaydi %i: %s", (due, ready, short, expected, tone) => {
    expect(risk(due, ready, short)).toBe(expected);
    expect(riskTone(expected)).toBe(tone);
  });
});
