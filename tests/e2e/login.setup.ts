import { expect, test } from "@playwright/test";
import { ROLES } from "@/modules/identity/roles";
import { emailOf, PASSWORD, stateOf } from "./users";

for (const [index, role] of ROLES.entries()) {
  test(`${role} kiradi`, async ({ browser }) => {
    // Kirish cheklovi IP böyicha: har xodim öz kompyuteridan kirayotgandek.
    const context = await browser.newContext({
      extraHTTPHeaders: { "x-forwarded-for": `10.0.0.${index + 1}` },
    });
    const page = await context.newPage();
    await page.goto("/requisitions");
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Email").fill(emailOf(role));
    await page.getByLabel("Parol").fill(PASSWORD);
    await page.getByRole("button", { name: "Kirish" }).click();
    await expect(page.getByRole("button", { name: "Chiqish" })).toBeVisible();
    await context.storageState({ path: stateOf(role) });
  });
}
