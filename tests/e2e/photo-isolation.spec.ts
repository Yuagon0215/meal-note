import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

// The same writable date and meal are deliberately shared by both accounts.
const day = "2025-01-15";
const endpoint = `/api/meal-photos/${day}/breakfast`;
const breakfast = '[data-meal-type="breakfast"]';

async function openDiary(page: Page) {
  await page.goto("/signup");
  await page.getByLabel("ユーザーID").fill("photo_" + randomUUID().slice(0, 16));
  await page.getByLabel("パスワード").fill(randomUUID());
  await page.getByRole("button", { name: "アカウントを作成" }).click();
  await expect(page).toHaveURL(/\/day\//);
  await page.goto(`/day/${day}`);
  await expect(page.locator(breakfast)).toBeVisible();
}

async function upload(page: Page, width: number) {
  // Exercise browser decoding and compression with a generated PNG.
  const data = await page.evaluate(size => {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = 10;
    canvas.getContext("2d")!.fillRect(0, 0, size, 10);
    return canvas.toDataURL().split(",")[1];
  }, width);
  const card = page.locator(breakfast);
  const saved = page.waitForResponse(response =>
    new URL(response.url()).pathname === endpoint && response.request().method() === "POST");
  await card.locator('input[type="file"]').setInputFiles({
    name: "fixture.png", mimeType: "image/png", buffer: Buffer.from(data, "base64"),
  });
  expect((await saved).status()).toBe(200);
  await expect(card.locator(".meal-photo-preview img")).toHaveJSProperty("naturalWidth", width);
}

async function readPhoto(page: Page) {
  const response = await page.request.get(endpoint);
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["content-type"]).toBe("image/jpeg");
  return response.body();
}

async function remove(page: Page) {
  const card = page.locator(breakfast);
  await card.getByRole("button", { name: "写真を削除" }).click();
  await card.getByRole("button", { name: "削除する" }).click();
  await expect(card.locator(".meal-photo-preview")).toHaveCount(0);
  expect((await page.request.get(endpoint)).status()).toBe(404);
}

test("private photos stay isolated during upload, replacement and deletion", async ({ page, browser, request, baseURL }) => {
  expect((await request.get(endpoint)).status()).toBe(401);
  await openDiary(page);
  await upload(page, 12);
  const original = await readPhoto(page);
  const other = await browser.newContext({ baseURL });
  try {
    const second = await other.newPage();
    await openDiary(second);
    await expect(second.locator(breakfast + " img")).toHaveCount(0);
    expect((await second.request.get(endpoint)).status()).toBe(404);
    await upload(second, 20);
    const secondPhoto = await readPhoto(second);
    expect(secondPhoto.equals(original)).toBe(false);
    expect((await readPhoto(page)).equals(original)).toBe(true);
    await upload(page, 28);
    await page.reload();
    await expect(page.locator(breakfast + " .meal-photo-preview img")).toHaveJSProperty("naturalWidth", 28);
    expect((await readPhoto(second)).equals(secondPhoto)).toBe(true);
    await remove(page);
    expect((await readPhoto(second)).equals(secondPhoto)).toBe(true);
    await remove(second);
  } finally {
    await other.close();
  }
});
