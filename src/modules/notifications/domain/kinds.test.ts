import { describe, expect, it } from "vitest";
import { lateReminderKey, retryDelayMinutes } from "./kinds";

describe("kechikish eslatmasi", () => {
  it("bir hafta ichida bitta kalit beradi", () => {
    const key = lateReminderKey("a", 1);
    expect(lateReminderKey("a", 7)).toBe(key);
    expect(lateReminderKey("a", 8)).not.toBe(key);
  });

  it("har yukniki alohida", () => {
    expect(lateReminderKey("a", 1)).not.toBe(lateReminderKey("b", 1));
  });
});

describe("Telegramga qayta urinish", () => {
  it("oraliq ikki baravar ösib boradi va oxiri töxtaydi", () => {
    expect([1, 2, 3, 4, 5, 6].map(retryDelayMinutes)).toEqual([1, 2, 4, 8, 16, null]);
  });
});
