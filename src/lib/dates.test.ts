import { describe, expect, it } from "vitest";
import { addDays, daysBetween, todayIn } from "./dates";

describe("sanalar", () => {
  it("Toshkentda yarim tundan keyin yangi kun boshlanadi, UTC hali kecha bölsa ham", () => {
    expect(todayIn("Asia/Tashkent", new Date("2027-03-10T19:30:00Z"))).toBe("2027-03-11");
    expect(todayIn("Asia/Tashkent", new Date("2027-03-10T18:59:00Z"))).toBe("2027-03-10");
  });

  it("oy va yil chegarasidan ötadi", () => {
    expect(addDays("2027-12-25", 15)).toBe("2028-01-09");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("farq yönalishni saqlaydi", () => {
    expect(daysBetween("2027-01-01", "2027-01-16")).toBe(15);
    expect(daysBetween("2027-01-16", "2027-01-01")).toBe(-15);
  });
});
