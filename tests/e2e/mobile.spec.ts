import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

test("mobile launch respects the session and routes fit narrow screens", async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await page.goto("/launch");
  await expect(page).toHaveURL(/\/login$/);
  const parsed = await cdp.send("Page.getAppManifest");
  expect(parsed.errors.filter(error => error.critical)).toEqual([]);
  expect(parsed.url).toContain("/manifest.webmanifest");
  const link = page.locator('link[rel="manifest"]').first();
  await expect(link).toHaveAttribute("href", "/manifest.webmanifest");
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ start_url: "/launch", scope: "/", display: "standalone" });
  const apple = await page.locator('link[rel="apple-touch-icon"]').first().getAttribute("href");
  expect(apple).toBe("/icon-180.png");
  for (const size of [180, 192, 512]) {
    const src = "/icon-" + size + ".png";
    if (size !== 180) expect(manifest.icons).toContainEqual(
      expect.objectContaining({ src, sizes: size + "x" + size, type: "image/png" }),
    );
    const dimensions = await page.evaluate(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, src);
    expect(dimensions).toEqual([size, size]);
  }

  await page.goto("/signup");
  await page.getByLabel("ユーザーID").fill("mobile_" + randomUUID().slice(0, 12));
  await page.getByLabel("パスワード").fill(randomUUID());
  await page.getByRole("button", { name: "アカウントを作成" }).tap();
  await expect(page).toHaveURL(/\/day\//);
  const today = new URL(page.url()).pathname;
  async function fits() {
    await expect(page.locator("main")).toBeVisible();
    expect(await page.evaluate(() => {
      const main = document.querySelector("main")!;
      return Math.max(document.documentElement.scrollWidth - innerWidth, main.scrollWidth - main.clientWidth);
    })).toBeLessThanOrEqual(1);
  }
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(manifest.start_url);
    await expect(page).toHaveURL(url => url.pathname === today && url.searchParams.get("context") === "today");
    await fits();
    await page.getByRole("link", { name: /1日まとめ/ }).tap();
    await expect(page).toHaveURL(/\/summary$/);
    await fits();
    await page.getByRole("link", { name: "カレンダー", exact: true }).tap();
    await expect(page).toHaveURL(/\/calendar/);
    await fits();
  }
});
