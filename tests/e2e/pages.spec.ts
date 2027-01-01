import { expect, type Page, test } from "@playwright/test";
import { ROLES } from "@/modules/identity/roles";
import { pageFor } from "./users";

const ID = /\/[0-9a-f-]{36}$/;

/** Menyudagi har sahifa va har röyxatdagi birinchi yozuv. */
async function visitAll(page: Page, check: (url: string) => Promise<void>) {
  await page.goto("/");
  const hrefs = (selector: string) =>
    page.locator(selector).evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  const menu = await hrefs("aside nav a");
  expect(menu.length).toBeGreaterThan(5);
  const details = new Map<string, string>();
  for (const url of [...menu, "/account"]) {
    if (!url) continue;
    await page.goto(url);
    await check(url);
    for (const link of await hrefs("main a")) {
      const section = link?.replace(ID, "");
      if (link && section && ID.test(link) && !details.has(section)) details.set(section, link);
    }
  }
  for (const url of details.values()) {
    await page.goto(url);
    await check(url);
  }
}

for (const role of ROLES) {
  test(`${role}: har sahifa telefonda siğadi va xatosiz ochiladi`, async ({ browser }) => {
    const page = await pageFor(browser, role);
    await page.setViewportSize({ width: 375, height: 812 });
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(`${page.url()}: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(`${page.url()}: ${message.text()}`);
    });
    await visitAll(page, async (url) => {
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText("Sahifa ochilmadi")).toBeHidden();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${url} yon tomonga chiqib ketgan`).toBeLessThanOrEqual(0);
    });
    expect(problems).toEqual([]);
  });
}

test("bosh sahifa AI analitik bilan boshlanadi", async ({ browser }) => {
  for (const role of ["director", "warehouse"] as const) {
    const page = await pageFor(browser, role);
    await page.goto("/");
    const ai = page.locator("main section").first();
    await expect(ai).toHaveAccessibleName("AI analitik");
    await expect(ai.getByRole("heading", { level: 1 })).toContainText("Salom");
    // Umumiy hisobot faqat tahlilga ruxsati borlarga körinadi.
    await expect(ai.getByRole("heading", { name: "Nima qilish kerak" })).toHaveCount(
      role === "director" ? 1 : 0,
    );
    await expect(page.locator("aside nav a").first()).toHaveText("AI analitik");
  }
});

test("telefonda menyu ochiladi, bölim tanlangach yopiladi", async ({ browser }) => {
  const page = await pageFor(browser, "admin");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const users = page.getByRole("link", { name: "Xodimlar" });
  await expect(users).toBeHidden();
  await page.getByRole("button", { name: "Menyu" }).click();
  await users.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Xodimlar");
  await expect(users).toBeHidden();
  await expect(page.getByRole("button", { name: "Chiqish" })).toBeHidden();
});

test("ruscha tilda özbekcha matn qolmaydi", async ({ browser }) => {
  const page = await pageFor(browser, "admin");
  await page.goto("/");
  await page.getByRole("button", { name: "Русский" }).click();
  await expect(page.getByRole("button", { name: "Выйти" })).toBeVisible();
  for (const link of await page.locator("aside nav a").all()) {
    await expect(link).toHaveText(/[А-Яа-я]|Excel/);
  }
});

test("ruxsatsiz va notöğri manzil tushunarli sahifa beradi", async ({ browser }) => {
  const page = await pageFor(browser, "warehouse");
  for (const url of ["/users", "/settings", "/audit"]) {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bu sahifa sizga ochiq emas");
  }
  for (const url of ["/yoq-sahifa", "/orders/yoq", `/items/${crypto.randomUUID()}`]) {
    expect((await page.goto(url))?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sahifa topilmadi");
  }
});

test("kirmagan odam API orqali ham ma'lumot ololmaydi", async ({ request }) => {
  expect((await request.get("/api/excel/export?kind=items")).status()).toBe(401);
  expect((await request.get(`/api/drawings/${crypto.randomUUID()}`)).status()).toBe(401);
  expect((await request.post("/api/chat", { data: { messages: [] } })).status()).toBe(401);
  const signUp = await request.post("/api/auth/sign-up/email", {
    data: { email: "begona@zavod.test", password: "begona-parol-1", name: "Begona" },
  });
  expect(signUp.ok()).toBe(false);
});

test("IP sarlavhasini almashtirib parol topib bölmaydi", async ({ request }) => {
  const attempt = (index: number) =>
    request.post("/api/auth/sign-in/email", {
      headers: { "x-forwarded-for": `10.9.0.${index}` },
      data: { email: "nishon@zavod.test", password: `taxmin-${index}-xxxx` },
    });
  for (let index = 1; index <= 10; index++) expect((await attempt(index)).status()).toBe(401);
  expect((await attempt(11)).status()).toBe(429);
});
