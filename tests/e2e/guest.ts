import { expect, type Page, type Request } from "@playwright/test";
import { APP_ORIGIN } from "./safety.ts";

export function isGuestRequest(request: Request) {
  const url = new URL(request.url());
  return (
    request.method() === "GET" &&
    url.origin === APP_ORIGIN &&
    (url.pathname === "/demo" ||
      url.pathname.startsWith("/demo/") ||
      url.pathname.startsWith("/_next/static/") ||
      (url.pathname === "/_next/image" &&
        url.searchParams.get("url") === "/landing/cozy-guinea-pig-cuddle.jpg"))
  );
}

export async function openGuestDashboard(page: Page) {
  let unexpectedRequests = 0;
  function observe(request: Request) {
    if (!isGuestRequest(request)) unexpectedRequests++;
  }

  page.on("request", observe);
  try {
    const response = await page.goto("/demo");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(`${APP_ORIGIN}/demo`);
    const main = page.getByRole("main");
    await expect(
      main.getByRole("heading", { name: "Sample dashboard" }),
    ).toBeVisible();
    await expect(
      main.getByText(/fictional pets and sample data/i),
    ).toBeVisible();
    await expect(main.getByRole("heading", { name: "Hazel" })).toBeVisible();
    await expect(main.getByRole("heading", { name: "Pip" })).toBeVisible();
    await main
      .getByRole("img")
      .evaluate((image: HTMLImageElement) => image.decode());
    await expect(page.getByRole("button", { name: "Log out" })).toHaveCount(0);
    expect(unexpectedRequests).toBe(0);
    return await main.innerText();
  } finally {
    page.off("request", observe);
  }
}

export async function readGuestFixtures(page: Page) {
  const content: Record<string, string> = {};
  const paths = new Set(["/demo"]);
  const unexpectedRequests: string[] = [];
  const observe = (request: Request) => {
    if (!isGuestRequest(request)) unexpectedRequests.push(request.resourceType());
  };
  page.on("request", observe);
  try {
    for (const path of paths) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
      content[path] = await main.innerText();

      const links = await page
        .locator('a[href="/demo"], a[href^="/demo/"]')
        .evaluateAll((elements) =>
          elements.map((element) => new URL((element as HTMLAnchorElement).href).pathname),
        );
      for (const link of links) paths.add(link);
    }
    expect(Object.keys(content)).toHaveLength(14);
    expect(unexpectedRequests).toEqual([]);
    return content;
  } finally {
    page.off("request", observe);
  }
}
