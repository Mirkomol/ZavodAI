import { type Browser, expect, type Page, test } from "@playwright/test";
import { addDays, todayIn } from "@/lib/dates";
import { pageFor } from "./users";

const today = todayIn("Asia/Tashkent");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Har bosqichni öz xodimi öz oynasida bajaradi. */
const open = async (browser: Browser, role: Parameters<typeof pageFor>[1], url: string) => {
  const page = await pageFor(browser, role);
  await page.goto(url);
  return page;
};

test("zayavka planchidan skladgacha boradi", async ({ browser }) => {
  const planner = await open(browser, "planner", "/requisitions");
  let url = "";

  await test.step("planchi zayavka ochadi", async () => {
    await button(planner, "Bösh zayavka").click();
    await planner.waitForURL(/\/requisitions\/[0-9a-f-]{36}$/);
    url = planner.url();
    for (const [code, quantity] of [
      ["PRV-01", "6"],
      ["KRN-20", "40"],
    ] as const) {
      const option = planner.locator('select[name="itemId"] option', { hasText: code });
      await planner
        .locator('select[name="itemId"]')
        .selectOption((await option.getAttribute("value")) ?? "");
      await planner.locator('input[name="quantity"]').fill(quantity);
      await button(planner, "Detal qöshish").click();
      await expect(planner.getByLabel(`Miqdor: ${code}`)).toHaveValue(quantity);
    }
    await button(planner, "Rahbarga yuborish").click();
    await expect(button(planner, "Rahbarga yuborish")).toBeHidden();
  });

  await test.step("rahbar sabab bilan qaytaradi, planchi tuzatadi", async () => {
    const director = await open(browser, "director", url);
    const back = director.locator("form", { has: button(director, "Qaytarish") });
    await back.getByLabel("Sabab").fill("Kronshteyn köp");
    await button(director, "Qaytarish").click();
    await expect(director.getByText("Kronshteyn köp")).toBeVisible();

    await planner.reload();
    await expect(planner.getByText("Kronshteyn köp")).toBeVisible();
    await planner.getByLabel("Miqdor: KRN-20").fill("20");
    await button(planner, "Qatorlarni saqlash").click();
    await expect(planner.getByText("Saqlandi")).toBeVisible();
    await button(planner, "Rahbarga yuborish").click();
    await expect(button(planner, "Rahbarga yuborish")).toBeHidden();

    await director.reload();
    await button(director, "Tasdiqlash").click();
    await expect(button(director, "Tasdiqlash")).toBeHidden();
  });

  await test.step("konstruktor chizmasiz tasdiqlay olmaydi", async () => {
    const engineer = await open(browser, "engineer", url);
    await button(engineer, "Texnik tasdiqlash").click();
    await expect(engineer.getByText("chizmasi yuklanmagan")).toBeVisible();
    await engineer.getByLabel("Fayl").setInputFiles({
      name: "privod.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });
    await button(engineer, "Chizma yuklash").click();
    await expect(engineer.getByRole("link", { name: "privod.pdf" })).toBeVisible();
    await button(engineer, "Texnik tasdiqlash").click();
    await expect(button(engineer, "Texnik tasdiqlash")).toBeHidden();
  });

  await test.step("snabjeniye narx va muddat qöyadi", async () => {
    const procurement = await open(browser, "procurement", url);
    for (const code of ["PRV-01", "KRN-20"]) {
      await procurement.getByLabel(`Birlik narxi: ${code}`).fill("77.5");
      await procurement.getByLabel(`Muddat, kun: ${code}`).fill("5");
    }
    await button(procurement, "Qatorlarni saqlash").click();
    await expect(procurement.getByText("Saqlandi")).toBeVisible();
    await button(procurement, "Finansga yuborish").click();
    await expect(button(procurement, "Finansga yuborish")).toBeHidden();
  });

  await test.step("planchi narxni körmaydi, finans köradi va tölaydi", async () => {
    await planner.reload();
    await expect(planner.getByText("PRV-01").first()).toBeVisible();
    await expect(planner.locator("main")).not.toContainText("77,5");

    const finance = await open(browser, "finance", url);
    await expect(finance.locator("main")).toContainText("77,5");
    await finance.getByLabel("Tölov sanasi").fill(addDays(today, -12));
    await button(finance, "Tölov qilindi, yetkazishni boshlash").click();
    await expect(button(finance, "Tölov qilindi, yetkazishni boshlash")).toBeHidden();
  });

  const warehouse = await open(browser, "warehouse", "/deliveries");
  const number = (await planner.getByRole("heading", { level: 1 }).textContent()) ?? "";

  await test.step("muddati ötgan yuk qizil, qisman va töliq qabul qilinadi", async () => {
    const row = warehouse.getByRole("row", { name: new RegExp(number) });
    const badge = row.getByText("7 kun kechikdi");
    await expect(badge).toBeVisible();
    const [red = 0, green = 0, blue = 0] = await badge.evaluate((element) => {
      const canvas = document.createElement("canvas").getContext("2d");
      if (!canvas) return [];
      canvas.fillStyle = getComputedStyle(element).color;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data];
    });
    expect(red).toBeGreaterThan(Math.max(green, blue) * 1.5);

    await row.getByRole("link", { name: /^Y-/ }).click();
    const accept = (code: string) => warehouse.getByLabel(`Hozir kelgan miqdor: ${code}`);
    await accept("PRV-01").fill("6");
    await accept("KRN-20").fill("15");
    await button(warehouse, "Skladga qabul qilish").click();
    await expect(accept("PRV-01")).toBeHidden();
    await accept("KRN-20").fill("5");
    await button(warehouse, "Skladga qabul qilish").click();
    await expect(warehouse.getByText("7 kun kechikib keldi")).toBeVisible();
  });

  await test.step("zayavka yakunlanadi", async () => {
    await planner.reload();
    await expect(planner.getByText("Yetkazish → Sklad")).toBeVisible();
  });
});

test("unutilgan detal zayavka sahifasida aytiladi", async ({ browser }) => {
  const planner = await open(browser, "planner", "/orders");
  await planner.getByRole("link", { name: "B-103" }).click();
  await button(planner, "Yetishmaganiga zayavka ochish").click();
  await planner.waitForURL(/\/requisitions\/[0-9a-f-]{36}$/);
  await expect(planner.getByText("Unutilgan:")).toBeHidden();
  const removed = planner.locator('select[name="lineId"] option').first();
  const code = ((await removed.textContent()) ?? "").split(" ")[0] ?? "";
  await button(planner, "Olib tashlash").click();
  const check = planner.locator("section", {
    has: planner.getByRole("heading", { name: "Zayavka tekshiruvi" }),
  });
  await expect(check.getByRole("listitem").filter({ hasText: code })).toContainText("Unutilgan:");
});
