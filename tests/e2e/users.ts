import type { Browser } from "@playwright/test";
import type { Role } from "@/modules/identity/roles";

/** Faqat bir martalik test bazasida ishlaydi. */
export const PASSWORD = "e2e-sinov-paroli";
export const emailOf = (role: Role) => `${role}@zavod.test`;
export const stateOf = (role: Role) => `test-results/.auth/${role}.json`;

/** Shu rol bilan kirilgan alohida brauzer oynasi. */
export async function pageFor(browser: Browser, role: Role) {
  const context = await browser.newContext({ storageState: stateOf(role) });
  return context.newPage();
}
