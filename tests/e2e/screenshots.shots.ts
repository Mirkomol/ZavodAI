import { test } from "@playwright/test";
import type { Role } from "@/modules/identity/roles";
import { stateOf } from "./users";

/*
  Qöllanma va README rasmlari: SCREENSHOTS=1 pnpm test:e2e --project=screenshots
  Hammasi öylab topilgan namuna ma'lumotdan olinadi.
*/
const SHOTS: {
  file: string;
  role: Role;
  url: string;
  open?: RegExp;
  height?: number;
  width?: number;
}[] = [
  { file: "analyst", role: "director", url: "/analyst", height: 1100 },
  { file: "dashboard", role: "director", url: "/", height: 1000 },
  { file: "requisition", role: "planner", url: "/requisitions", open: /^Z-0009$/, height: 900 },
  {
    file: "requisition-decision",
    role: "director",
    url: "/requisitions",
    open: /^Z-0009$/,
    height: 900,
  },
  { file: "stock", role: "planner", url: "/items?problems=1", height: 800 },
  { file: "excel", role: "planner", url: "/excel" },
  { file: "phone", role: "director", url: "/", height: 844, width: 390 },
  { file: "deliveries", role: "procurement", url: "/deliveries" },
];

// Tartib bilan: AI hisoboti birinchi rasmda yoziladi, bosh sahifa shuni körsatadi.
test.describe.configure({ mode: "default" });

for (const { file, role, url, open, height = 800, width = 1280 } of SHOTS) {
  test.describe(file, () => {
    test.use({
      storageState: stateOf(role),
      viewport: { width, height },
      deviceScaleFactor: 2,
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
