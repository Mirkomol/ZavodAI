import { test } from "@playwright/test";
import type { Role } from "@/modules/identity/roles";
import { stateOf } from "./users";

/*
  Qöllanma va README rasmlari: SCREENSHOTS=1 pnpm test:e2e --project=screenshots
  Hammasi öylab topilgan namuna ma'lumotdan olinadi.
*/
const SHOTS: { file: string; role: Role; url: string; open?: RegExp; height?: number }[] = [
  { file: "dashboard", role: "director", url: "/", height: 1000 },
  { file: "requisition", role: "planner", url: "/requisitions", open: /^Z-0009$/, height: 900 },
  { file: "deliveries", role: "procurement", url: "/deliveries" },
  { file: "analyst", role: "director", url: "/analyst" },
];

for (const { file, role, url, open, height = 800 } of SHOTS) {
  test.describe(file, () => {
    test.use({
      storageState: stateOf(role),
      viewport: { width: 1280, height },
      deviceScaleFactor: 1.5,
    });
    test("rasm olinadi", async ({ page }) => {
      await page.goto(url);
      if (open) {
        await page.getByRole("link", { name: open }).first().click();
        await page.waitForURL(/[0-9a-f-]{36}$/);
      }
      if (file === "analyst") {
        await page.getByRole("button", { name: "Hozirgi holatni tahlil qilish" }).click();
        await page.getByText("Raqamlar", { exact: true }).waitFor();
      }
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `docs/images/${file}.png` });
    });
  });
}
