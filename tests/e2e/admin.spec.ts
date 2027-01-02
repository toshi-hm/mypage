import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

test.use({ locale: "en-US", serviceWorkers: "block" });

// GitHub 等の実サービスには接続しない。テスト用保存先はブラウザ内の仮想リポジトリのみ。
async function isolateAdmin(page: Page, baseURL: string, testConfig?: string) {
  const origin = new URL(baseURL).origin;
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      await route.abort();
    } else if (testConfig && url.pathname === "/admin/config.yml") {
      await route.fulfill({ contentType: "application/yaml", body: testConfig });
    } else {
      await route.continue();
    }
  });
}

test("管理画面が実設定を読み込んで認証方法を表示する", async ({ page, baseURL }) => {
  await isolateAdmin(page, baseURL!);
  await page.goto("/admin/");
  await expect(page.getByRole("heading", { name: "Sveltia CMS" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Sign In with.*GitHub/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Work with Local Repository" })).toBeVisible();
});

test("CMSの仮想リポジトリで記事を保存して再読込・編集できる", async ({ page, baseURL }) => {
  const config = await readFile("public/admin/config.yml", "utf8");
  const backend = /^backend:\s*\n  name: github\s*\n  repo: [^\n]+\n  branch: main\s*$/m;
  expect(config).toMatch(backend);
  const localConfig = config.replace(backend, "backend:\n  name: test-repo");
  await isolateAdmin(page, baseURL!, localConfig);
  await page.goto("/admin/");
  await page.getByRole("button", { name: "Work with Test Repository" }).click();
  await expect(page.getByRole("treeitem", { name: /Works/ })).toBeVisible();
  await expect(page.getByRole("treeitem", { name: /Career/ })).toBeVisible();
  await page.getByRole("treeitem", { name: /Articles/ }).click();
  await page.getByRole("button", { name: "Create New Entry" }).first().click();
  const body = page.getByRole("group", { name: /本文.*Field/ }).getByRole("textbox");
  await expect(body).toBeVisible();
  await page.getByRole("textbox", { name: "タイトル" }).pressSequentially("CMS test only");
  await page.getByRole("textbox", { name: "概要" }).fill("Local virtual repository");
  await page.getByRole("textbox", { name: "公開日" }).fill("2026-12-28");
  await body.fill("Virtual CMS test body.");
  await expect(page.getByRole("textbox", { name: "タイトル" })).toHaveValue("CMS test only");
  await expect(
    page.getByRole("document", { name: "Content Preview" }).getByText("Virtual CMS test body."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const row = page.getByRole("row", { name: /CMS test only/ });
  await expect(row).toBeVisible();
  await page.reload();
  await expect(row).toBeVisible();
  await row.dblclick();
  await expect(page.getByRole("textbox", { name: "タイトル" })).toHaveValue("CMS test only");
  await expect(
    page.getByRole("document", { name: "Content Preview" }).getByText("Virtual CMS test body."),
  ).toBeVisible();
  await expect(body).toContainText("Virtual CMS test body.");
  await page.getByRole("textbox", { name: "タイトル" }).fill("CMS test updated");
  await expect(
    page.getByRole("document", { name: "Content Preview" }).getByText("CMS test updated"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("row", { name: /CMS test updated/ })).toBeVisible();
});

test("CMSのサインアウトが同一オリジンの別タブにも反映される", async ({ page, baseURL }) => {
  const config = await readFile("public/admin/config.yml", "utf8");
  const backend = /^backend:\s*\n  name: github\s*\n  repo: [^\n]+\n  branch: main\s*$/m;
  expect(config).toMatch(backend);
  const localConfig = config.replace(backend, "backend:\n  name: test-repo");
  await isolateAdmin(page, baseURL!, localConfig);
  await page.goto("/admin/");
  await page.getByRole("button", { name: "Work with Test Repository" }).click();
  const account = page.getByRole("button", { name: "Show Account Menu" });
  await expect(account).toBeVisible();

  const secondTab = await page.context().newPage();
  await isolateAdmin(secondTab, baseURL!, localConfig);
  await secondTab.goto("/admin/");
  await expect(secondTab.getByRole("button", { name: "Show Account Menu" })).toBeVisible();

  await account.click();
  await page.getByRole("menuitem", { name: "Sign Out" }).click();
  await expect(page.getByRole("button", { name: "Work with Test Repository" })).toBeVisible();
  await expect(secondTab.getByRole("button", { name: "Work with Test Repository" })).toBeVisible();
  await expect(secondTab.getByRole("button", { name: "Show Account Menu" })).not.toBeVisible();
  await secondTab.close();
});

async function openIsolatedTestRepository(page: Page, baseURL: string) {
  const config = await readFile("public/admin/config.yml", "utf8");
  const backend = /^backend:\s*\n  name: github\s*\n  repo: [^\n]+\n  branch: main\s*$/m;
  expect(config).toMatch(backend);
  await isolateAdmin(page, baseURL, config.replace(backend, "backend:\n  name: test-repo"));
  await page.goto("/admin/");
  await page.getByRole("button", { name: "Work with Test Repository" }).click();
  await expect(page.getByRole("treeitem", { name: /Articles/ })).toBeVisible();
}

test("CMSのMathMLプレビューは表示を維持しリンク属性を除去する", async ({ page, baseURL }) => {
  await openIsolatedTestRepository(page, baseURL!);
  await page.getByRole("treeitem", { name: /Articles/ }).click();
  await page.getByRole("button", { name: "Create New Entry" }).first().click();
  const body = page.getByRole("group", { name: /本文.*Field/ }).getByRole("textbox");
  await expect(body).toBeVisible();
  await page.getByRole("button", { name: "Edit in Markdown" }).click();
  await body.fill('<math href="/works/"><mtext>Local MathML preview fixture</mtext></math>');
  const preview = page.getByRole("document", { name: "Content Preview" });
  await expect(preview.getByText("Local MathML preview fixture")).toBeVisible();
  await expect(preview.locator("math")).toHaveCount(1);
  await expect(preview.locator("math")).not.toHaveAttribute("href");
});

test("CMSの記事URLの初期値にあるテンプレート風文字列を無害なテキストにする", async ({
  page,
  baseURL,
}) => {
  await openIsolatedTestRepository(page, baseURL!);
  const fixture = "{{ harmless_fixture }}";
  await page.goto(`/admin/#/collections/articles/new?body=${encodeURIComponent(fixture)}`);
  const body = page.getByRole("group", { name: /本文.*Field/ }).getByRole("textbox");
  await expect(body).toBeVisible();
  await page.getByRole("button", { name: "Edit in Markdown" }).click();
  await expect(body).toHaveValue("&#123;{ harmless_fixture }}");
});

test("CMSの小さい画面でも記事の保存と再読込ができる", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openIsolatedTestRepository(page, baseURL!);
  await page.getByRole("treeitem", { name: /Articles/ }).click();
  await page.getByRole("button", { name: "Create New Entry" }).first().click();
  await page.getByRole("textbox", { name: "タイトル" }).pressSequentially("Mobile CMS test");
  await page.getByRole("textbox", { name: "公開日" }).fill("2027-01-02");
  const body = page.getByRole("group", { name: /本文.*Field/ }).getByRole("textbox");
  await body.fill("Mobile virtual repository body.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const entry = page.getByText(/Mobile CMS test/).first();
  await expect(entry).toBeVisible();
  await page.reload();
  await expect(entry).toBeVisible();
});
