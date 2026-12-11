import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("PWA assets are installable and offline navigation exposes only the generic fallback", async ({ page, context, request }) => {
  const manifestResponse = await request.get("/manifest.webmanifest");
  expect(manifestResponse.ok()).toBe(true);
  const manifest = await manifestResponse.json();
  expect(manifest).toMatchObject({
    name: "Jai Hind Learning",
    short_name: "Jai Hind",
    description: "A sample learning space for Maharashtra State Board students in Classes 5–12.",
    start_url: "/",
    scope: "/",
    display: "standalone",
  });
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.ok()).toBe(true);
    expect(response.headers()["content-type"]).toContain("image/png");
    const bytes = await response.body();
    expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const dimension = Number(icon.sizes.split("x")[0]);
    expect(bytes.readUInt32BE(16)).toBe(dimension);
    expect(bytes.readUInt32BE(20)).toBe(dimension);
  }

  const workerResponse = await request.get("/sw.js");
  expect(workerResponse.headers()["cache-control"]).toContain("no-store");
  expect(workerResponse.headers()["content-security-policy"]).toContain("default-src 'self'");
  const workerSource = await workerResponse.text();
  expect(workerSource).toContain("request.mode !== \"navigate\"");
  expect(workerSource).toContain("fetch(request, { cache: \"no-store\" })");

  await page.goto("/install");
  await expect(page.getByRole("heading", { name: "Install the learning app" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "iPhone and iPad" })).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.goto("/");
  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller));

  await context.setOffline(true);
  await page.goto("/school");
  await expect(page.getByRole("heading", { name: "You’re offline" })).toBeVisible();
  await expect(page.getByText(/This offline screen contains no account or student information/)).toBeVisible();
  const cachedPaths = await page.evaluate(async () => {
    const names = await caches.keys();
    return (await Promise.all(names.map(async name => {
      const cache = await caches.open(name);
      return (await cache.keys()).map(key => new URL(key.url).pathname);
    }))).flat().sort();
  });
  expect(cachedPaths).toEqual(["/offline.html"]);
});
