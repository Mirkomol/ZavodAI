import { describe, expect, it } from "vitest";
import { can, rolesWith } from "./roles";

describe("ruxsatlar", () => {
  it("narxlarni faqat rahbar, snabjeniye va finans köradi", () => {
    expect(rolesWith("prices.view")).toEqual(["director", "procurement", "finance"]);
  });

  it("har tasdiqlash bosqichiga bitta rol javob beradi", () => {
    expect(rolesWith("requisitions.approveDirector")).toEqual(["director"]);
    expect(rolesWith("requisitions.approveEngineer")).toEqual(["engineer"]);
    expect(rolesWith("requisitions.approveProcurement")).toEqual(["procurement"]);
    expect(rolesWith("requisitions.approveFinance")).toEqual(["finance"]);
  });

  it("zayavka ochgan planchi uni özi tasdiqlay olmaydi", () => {
    expect(can("planner", "requisitions.create")).toBe(true);
    expect(can("planner", "requisitions.approveDirector")).toBe(false);
  });
});
