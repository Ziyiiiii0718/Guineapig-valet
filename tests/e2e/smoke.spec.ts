import { test, expect } from "./fixtures.ts";
import { isGuestRequest, openGuestDashboard } from "./guest.ts";

test("anonymous users cannot enter protected routes", async ({ page }) => {
  for (const path of ["/dashboard", "/pets", "/photos", "/albums", "/review"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    await expect(
      page.getByRole("heading", { name: "Log in", exact: true }),
    ).toBeVisible();
  }
});

test("login form enforces required fields without a backend request", async ({
  page,
}) => {
  await page.goto("/login");
  await expect(page.getByLabel("Email", { exact: true })).toHaveAttribute(
    "required",
    "",
  );
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "minlength",
    "8",
  );
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Email", { exact: true })).toBeFocused();
});

test("signed-out guest dashboard uses only local public assets", async ({
  page,
}) => {
  await openGuestDashboard(page);
});

test("guest views and linked details work without accessing the private app", async ({
  page,
}) => {
  const unexpected: string[] = [];
  await page.goto("/demo");
  page.on("request", (request) => {
    if (!isGuestRequest(request)) unexpected.push(request.resourceType());
  });
  const menu = page.getByRole("navigation", { name: "Guest demo navigation" });
  const petsLink = menu.getByRole("link", { name: "Pets", exact: true });
  await petsLink.focus();
  await expect(petsLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/demo\/pets$/);
  await page.getByRole("link", { name: /Hazel Ginger/ }).click();
  await expect(page).toHaveURL(/\/demo\/pets\/hazel$/);
  await expect(
    page.getByRole("heading", { name: "Hazel", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Pets", exact: true }),
  ).toBeVisible();
  await page.goForward();
  await expect(
    page.getByRole("heading", { name: "Hazel", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "View weight history" }).click();
  await expect(page).toHaveURL(/\/demo\/weight#hazel$/);
  await expect(
    page.getByRole("table", { name: "Hazel weight history" }),
  ).toBeVisible();

  for (const [path, heading] of [
    ["photos", "Photos"],
    ["photos/blanket-buddies", "Blanket buddies"],
    ["photos/hazel-close-up", "Hazel’s close-up"],
    ["photos/pip-close-up", "Pip’s close-up"],
    ["pets/pip", "Pip"],
    ["albums", "Albums"],
    ["albums/cozy-afternoons", "Cozy afternoons"],
    ["albums/portraits", "Little portraits"],
    ["health", "Health Records"],
    ["review", "AI Review"],
  ]) {
    expect((await page.goto(`/demo/${path}`))?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: heading, exact: true }),
    ).toBeVisible();
  }
  await expect(
    page.getByText("Precomputed example", { exact: true }),
  ).toHaveCount(3);
  await expect(page.getByText(/live AI inference is disabled/i)).toBeVisible();
  await expect(page.getByRole("button", { name: "Reset reviews" })).toBeVisible();
  expect((await page.goto("/demo/pets/missing"))?.status()).toBe(404);
  expect(unexpected).toEqual([]);
});

test("guest AI reviews stay in memory and use only guest resources", async ({ page }) => {
  const unexpected: string[] = [];
  await page.setViewportSize({ width: 390, height: 844 });
  page.on("request", (request) => {
    if (!isGuestRequest(request)) unexpected.push(request.resourceType());
  });

  await page.goto("/demo/review");
  const queue = page.getByRole("list", { name: "Example review queue" });
  const pair = queue.getByRole("region", { name: "Blanket buddies" });
  const pip = queue.getByRole("region", { name: "Pip’s close-up" });
  const hazel = queue.getByRole("region", { name: "Hazel’s close-up" });
  const progress = page.getByRole("status").filter({ hasText: "pending" });
  await expect(progress).toHaveText("3 pending · 0 completed");
  await expect(hazel.getByRole("button", { name: "Confirm" })).toBeDisabled();

  const confirm = pair.getByRole("button", { name: "Confirm" });
  await confirm.focus();
  await expect(confirm).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(pair.getByText("Human decision · Confirmed · Hazel and Pip")).toBeVisible();
  await expect(progress).toHaveText("2 pending · 1 completed");
  await expect(page.locator(".guest-review-summary").getByRole("link", { name: "Pip’s close-up" })).toBeVisible();

  await pip.getByLabel("Choose a pet to correct").selectOption("pip");
  await pip.getByRole("button", { name: "Correct" }).click();
  await expect(pip.getByText("Original suggestion · Hazel")).toBeVisible();
  await expect(pip.getByText("Human decision · Corrected · Pip")).toBeVisible();
  await hazel.getByRole("button", { name: "Skip" }).click();
  await expect(hazel.getByText("Skipped · Pending")).toBeVisible();
  await expect(progress).toHaveText("1 pending · 2 completed");
  await hazel.getByRole("button", { name: "Unknown" }).click();
  await expect(hazel.getByText("Original suggestion · Unknown")).toBeVisible();
  await expect(hazel.getByText("Human decision · Unknown · No pet identified")).toBeVisible();
  await expect(progress).toHaveText("0 pending · 3 completed");

  await pip.getByRole("link", { name: "Pip’s close-up" }).click();
  await expect(page).toHaveURL(/\/demo\/photos\/pip-close-up$/);
  await page.goBack();
  await expect(progress).toHaveText("0 pending · 3 completed");
  await page.getByRole("button", { name: "Reset reviews" }).click();
  await expect(queue.getByText("Human decision · Awaiting review")).toHaveCount(3);
  await confirm.click();
  await expect(progress).toHaveText("2 pending · 1 completed");
  await page.reload();
  await expect(progress).toHaveText("3 pending · 0 completed");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  expect(unexpected).toEqual([]);
});
