import { expect, test } from "@playwright/test";

test("日本語と欧文の LINE Seed JP をローカル WOFF2 から読み込める", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveCSS("font-family", /LINE Seed JP/);

  const loaded = await page.evaluate(async () => {
    const faces = await document.fonts.load('400 16px "LINE Seed JP"', "日本語ABC");
    const resources = performance
      .getEntriesByType("resource")
      .map((entry) => new URL(entry.name))
      .filter((url) => url.origin === location.origin && url.pathname.endsWith(".woff2"));

    return {
      statuses: faces.map((face) => face.status),
      paths: resources.map((url) => url.pathname),
    };
  });

  expect(loaded.statuses).toEqual(["loaded", "loaded"]);
  expect(loaded.paths).toEqual(
    expect.arrayContaining([
      expect.stringMatching(/line-seed-jp-japanese-400-normal\.[^/]+\.woff2$/),
      expect.stringMatching(/line-seed-jp-latin-400-normal\.[^/]+\.woff2$/),
    ]),
  );
});
