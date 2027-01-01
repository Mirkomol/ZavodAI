import { describe, expect, it } from "vitest";
import { deadline, deliveryPath } from "./status";

const check = (today: string, values: Partial<Parameters<typeof deadline>[0]> = {}) =>
  deadline(
    { promisedDate: "2027-01-16", expectedDate: "2027-01-16", receivedOn: null, ...values },
    today,
    3,
  );

describe("muddat rangi: 1-yanvarda '15 kunda keladi' deyilgan", () => {
  it("3 kundan köp qolsa yashil", () => {
    expect(check("2027-01-01")).toEqual({ tone: "ok", daysLeft: 15 });
    expect(check("2027-01-12").tone).toBe("ok");
  });

  it("3 kun qolganda va oxirgi kuni sariq", () => {
    expect(check("2027-01-13")).toEqual({ tone: "warn", daysLeft: 3 });
    expect(check("2027-01-16")).toEqual({ tone: "warn", daysLeft: 0 });
  });

  it("muddat ötgan kunidan qizil", () => {
    expect(check("2027-01-17")).toEqual({ tone: "late", daysLeft: -1 });
  });

  it("taxminni oldinga surish kechikishni yashirmaydi", () => {
    expect(check("2027-01-20", { expectedDate: "2027-02-01" }).tone).toBe("late");
    expect(check("2027-01-05", { expectedDate: "2027-01-20" }).tone).toBe("warn");
  });

  it("qabul qilingach rang özgarmaydi", () => {
    expect(check("2027-05-01", { receivedOn: "2027-01-15" }).tone).toBe("ok");
    expect(check("2027-05-01", { receivedOn: "2027-01-18" })).toEqual({
      tone: "late",
      daysLeft: -2,
    });
  });
});

it("bojxona faqat importda bor", () => {
  expect(deliveryPath(false)).not.toContain("customs");
  expect(deliveryPath(true)).toEqual(["production", "transit", "customs", "arrived", "received"]);
});
