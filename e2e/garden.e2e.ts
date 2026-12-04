import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function choose(page: Page, triggerName: string, optionName: string) {
  await page.getByRole("combobox", { name: triggerName }).click();
  await page.getByRole("option", { name: optionName, exact: true }).click();
}

/** Walks the three planner steps for one 8 × 4 ft sunny raised bed of vegetables. */
async function planGarden(page: Page) {
  await page.goto("/planner");
  await expect(page.getByText("Step 1 of 3")).toBeVisible();

  await page.getByLabel("ZIP Code *").fill("80205");
  await choose(page, "Garden Type *", "Raised beds");
  await page.getByRole("button", { name: "Next: Your space" }).click();

  await expect(page.getByText("Step 2 of 3")).toBeVisible();
  await page.getByLabel("Width (feet) *").first().fill("8");
  await page.getByLabel("Length (feet) *").first().fill("4");
  await choose(page, "Sun exposure *", "Full sun (6+ hours)");
  await expect(page.getByRole("img", { name: /Preview: .*8 by 4 feet/ })).toBeVisible();
  await page.getByRole("button", { name: "Next: What to grow" }).click();

  await expect(page.getByText("Step 3 of 3")).toBeVisible();
  await page.getByRole("checkbox", { name: "Vegetables" }).click();
  await page.getByRole("button", { name: "Generate My Garden" }).click();

  await expect(page).toHaveURL(/\/planner\/result/);
  await expect(page.getByText("Starter plan", { exact: true }).first()).toBeVisible();
}

const groupNames = (page: Page) => page.locator(".plant-group-adjustment").evaluateAll((rows) =>
  rows.map((row) => row.querySelector(".ui-select-trigger, strong")?.textContent?.trim()),
);

test("the three planner steps produce a starter plan", async ({ page }) => {
  await planGarden(page);
  await expect(page.locator("main.look-album")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your garden" })).toBeVisible();
  await expect(page.locator(".diorama-patch").first()).toBeVisible();
  expect((await groupNames(page)).length).toBeGreaterThanOrEqual(3);
});

test("Shuffle Plants changes the plants", async ({ page }) => {
  await planGarden(page);
  const before = await groupNames(page);
  await page.getByRole("toolbar", { name: "Plan actions" }).getByRole("button", { name: "Shuffle" }).click();
  await expect.poll(() => groupNames(page)).not.toEqual(before);
});

test("the garden helper answers a plan question without AI", async ({ page }) => {
  await planGarden(page);
  const helper = page.locator(".garden-helper");
  await expect(helper.locator("[inert]")).toHaveCount(0);
  await helper.getByRole("textbox").fill("How many plants are in my garden?");
  await helper.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(helper.locator(".garden-chat-message.assistant")).toHaveCount(1);
});

test("Add to calendar downloads an .ics file", async ({ page }) => {
  await planGarden(page);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Add to calendar" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("florascape-planting-calendar.ics");
  const contents = await readFile(await download.path(), "utf8");
  expect(contents.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
  expect(contents).toContain("BEGIN:VEVENT");
});

test("a backup file brings saved albums back", async ({ page }) => {
  await planGarden(page);
  await page.goto("/");
  await expect(page.locator(".album-shelf-item")).toHaveCount(1);

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download backup" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^florascape-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const backup = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(Object.keys(backup.data)).toContain("florascape_albums");

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator(".album-shelf-item")).toHaveCount(0);

  await page.getByLabel("Backup file to restore").setInputFiles(await download.path());
  await expect(page.getByRole("status").filter({ hasText: "Backup restored" })).toBeVisible();
  await expect(page.locator(".album-shelf-item")).toHaveCount(1);
});

test("the album's bed editor swaps a plant and both garden views follow", async ({ page }) => {
  await planGarden(page);
  await expect(page.locator("h1")).toHaveCount(1);
  // The editor starts folded under its heading.
  await page.getByText("Edit plant groups").click();
  const trigger = page.locator(".plant-group-adjustment .ui-select-trigger").first();
  await trigger.click();
  // The second option is the first alternative (the first is the current plant).
  const option = page.locator(".ui-select-item").nth(1);
  const newName = (await option.locator("span").first().textContent())?.trim() ?? "";
  expect(newName).not.toBe("");
  await option.click();
  await expect(trigger).toContainText(newName);
  await expect(page.locator(`.diorama-patch[aria-label^="${newName},"]`).first()).toBeVisible();
  await page.getByRole("button", { name: "Layout" }).click();
  await expect(page.locator(`.pixel-zone[aria-label^="${newName},"]`).first()).toBeVisible();
  await expect(page.getByText("Edit plant groups")).toBeVisible();
});
