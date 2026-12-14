import { expect, test, type Locator, type Page } from "@playwright/test";

const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const userA = `e2e_a_${stamp}`.slice(0, 32);
const userB = `e2e_b_${stamp}`.slice(0, 32);
const password = `E2e-${stamp}-Strong!`;
const foodName = `E2E長い食品名ABCDEFGHIJKLMNOPQRSTUVWXYZ筋力トレーニング${stamp}`;

function appDate(offset: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: process.env.APP_TIME_ZONE ?? "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const date = new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day) + offset));
  return date.toISOString().slice(0, 10);
}

async function signup(page: Page, username: string): Promise<void> {
  await page.goto("/signup");
  await page.getByLabel("ユーザーID").fill(username);
  await page.getByLabel("パスワード").fill(password);
  await page.getByLabel("表示名").fill("E2E検証");
  await page.getByRole("button", { name: "アカウントを作成" }).click();
  await expectDailyScreen(page);
}

async function login(page: Page, username: string): Promise<void> {
  await page.getByLabel("ユーザーID").fill(username);
  await page.getByLabel("パスワード").fill(password);
  await page.getByRole("button", { name: "ログイン" }).click();
  await expectDailyScreen(page);
}

async function expectDailyScreen(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/day\/(?:today|\d{4}-\d{2}-\d{2})$/);
  await expect(page.getByText("DAILY LOG", { exact:true })).toBeVisible();
  await expect(page.getByRole("heading", { name:"朝", exact:true })).toBeVisible();
  await expect(page.getByRole("heading", { name:"昼", exact:true })).toBeVisible();
  await expect(page.getByRole("heading", { name:"夜", exact:true })).toBeVisible();
  await expect(page.getByRole("button", { name:"ログアウト" })).toBeVisible();
}

async function searchForFood(page: Page, picker: Locator, name: string): Promise<void> {
  await expect(picker.locator(".food-picker")).toHaveAttribute("data-search-ready", "true");
  await picker.getByLabel("食品を検索").fill(name);
  await expect(picker.getByRole("option", { name:new RegExp(name) })).toBeVisible();
}

test("critical path persists a private meal across reload and login", async ({ page, browser }) => {
  const date = appDate(-1);
  await signup(page, userA);

  await page.goto("/foods/new");
  await page.getByLabel("食品名").fill(foodName);
  await page.getByLabel("Calories").fill("100");
  await page.getByLabel("Protein").fill("10");
  await page.getByLabel("Fat").fill("5");
  await page.getByLabel("Carbs").fill("20");
  await page.getByRole("button", { name: "食品を登録" }).click();
  await expect(page).toHaveURL(/\/foods$/);

  await page.goto(`/day/${date}`);
  const breakfast = page.locator(".meal-card").filter({ has: page.getByRole("heading", { name: "朝", exact:true }) });
  await breakfast.getByText("＋ 食品を追加").click();
  await searchForFood(page, breakfast, foodName);
  const option = breakfast.getByRole("option", { name:new RegExp(foodName) });
  await expect(option).toBeVisible();
  await option.click();
  await breakfast.getByLabel("量").fill("200");
  const saveResponse = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === `/day/${date}`);
  await breakfast.getByRole("button", { name:"この食事に追加" }).click();
  expect((await saveResponse).status()).toBe(200);
  await expect(breakfast.locator(".meal-item").getByText(foodName, { exact:true })).toBeVisible();

  await page.reload();
  await expect(page.locator(".meal-card").filter({ has:page.getByRole("heading", { name:"朝", exact:true }) }).locator(".meal-item").getByText(foodName, { exact:true })).toBeVisible();

  await page.getByRole("button", { name:"ログアウト" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await login(page, userA.toUpperCase());
  await page.goto(`/day/${date}`);
  await expect(page.locator(".meal-card").filter({ has:page.getByRole("heading", { name:"朝", exact:true }) }).locator(".meal-item").getByText(foodName, { exact:true })).toBeVisible();

  const contextB = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const pageB = await contextB.newPage();
  await signup(pageB, userB);
  await pageB.goto(`/day/${date}`);
  await expect(pageB.getByText(foodName, { exact:true })).toHaveCount(0);
  await expect(pageB.locator(".empty-day:visible").getByText("この日の記録はまだありません。", { exact:true })).toBeVisible();
  await contextB.close();
});
