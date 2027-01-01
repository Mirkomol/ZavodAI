import { describe, expect, it } from "vitest";
import { LoginThrottle } from "./login-throttle";

describe("kirish cheklovi", () => {
  const MINUTE = 60_000;
  const failed = (times: number) => {
    const throttle = new LoginThrottle();
    for (let i = 0; i < times; i++) throttle.fail("a", 0);
    return throttle;
  };

  it("öninchi xatodan keyin faqat shu hisob 15 daqiqaga yopiladi", () => {
    expect(failed(9).isBlocked("a", 0)).toBe(false);
    const throttle = failed(10);
    expect(throttle.isBlocked("a", 14 * MINUTE)).toBe(true);
    expect(throttle.isBlocked("b", 0)).toBe(false);
    expect(throttle.isBlocked("a", 15 * MINUTE)).toBe(false);
  });

  it("töğri kirgandan keyin hisob noldan boshlanadi", () => {
    const throttle = failed(9);
    throttle.clear("a");
    throttle.fail("a", 0);
    expect(throttle.isBlocked("a", 0)).toBe(false);
  });
});
