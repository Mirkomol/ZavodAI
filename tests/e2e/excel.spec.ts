import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { editWorkbook } from "../helpers/excel";
import { pageFor } from "./users";

test("Excel va tizimda birga özgargan qiymatni odam tanlaydi", async ({ browser }) => {
  const planner = await pageFor(browser, "planner");
  await planner.goto("/items");
  await planner.getByRole("link", { name: "VNT-01" }).click();
  await planner.waitForURL(/\/items\/[0-9a-f-]{36}$/);
  const itemUrl = planner.url();

  await planner.goto("/excel");
  const download = planner.waitForEvent("download");
  await planner.getByRole("link", { name: "Detallar katalogi" }).click();
  const original = await readFile(await (await download).path());

  // Xodim Excelda ishlayotganda boshqa oynada shu detal özgaradi.
  await planner.goto(itemUrl);
  await planner.getByLabel("Minimal qoldiq").fill("17");
  await planner.getByRole("button", { name: "Saqlash", exact: true }).click();
  await expect(planner.getByText("Saqlandi")).toBeVisible();

  const edited = await editWorkbook(original, (sheet) => {
    sheet.set("VNT-01", "Minimal qoldiq", 23);
    sheet.set("FOT-01", "Minimal qoldiq", 29);
  });
  await planner.goto("/excel");
  await planner.getByLabel("Fayl").setInputFiles({
    name: "katalog.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(edited),
  });
  await planner.getByRole("button", { name: "Yuklash va solishtirish" }).click();

  const conflict = planner.getByRole("group", { name: /VNT-01/ });
  await expect(conflict).toContainText("17");
  await conflict.getByText("23", { exact: true }).click();
  await expect(planner.getByRole("checkbox", { name: /FOT-01/ })).toBeChecked();
  await planner.getByRole("button", { name: "Tanlanganlarni qabul qilish" }).click();
  // Qabul qilingach natija sahifasi özi ochiladi.
  await planner.waitForURL(/\/items$/);

  await planner.goto(itemUrl);
  await expect(planner.getByLabel("Minimal qoldiq")).toHaveValue("23");
});
