import { readdir, readFile } from "node:fs/promises";
import { statSync } from "node:fs";
import { join } from "node:path";
import { SITE_URL } from "../src/consts";

const HTTP_PROTOCOLS = new Set(["http:", "https:"]);
const SITE_ORIGIN = SITE_URL;

export function extractHrefs(html: string): string[] {
  return [...html.matchAll(/\bhref=["']([^"']+)["']/g)].map((match) => match[1]);
}

export function isValidHttpUrl(value: string): boolean {
  try {
    return HTTP_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

export function findInvalidHrefs(hrefs: string[]): string[] {
  return [
    ...new Set(
      hrefs.filter((href) => {
        if (/^(?:#|\/|\.\.?\/|\?)/.test(href)) return false;
        try {
          return !HTTP_PROTOCOLS.has(new URL(href).protocol);
        } catch {
          return false;
        }
      }),
    ),
  ].toSorted();
}

function toPathname(href: string, basePath = "/"): string | undefined {
  if (href.startsWith("#")) return undefined;

  try {
    const baseUrl = new URL(basePath, SITE_ORIGIN);
    const url = new URL(href, baseUrl);
    if (url.origin !== baseUrl.origin) return undefined;
    return url.pathname || "/";
  } catch {
    return undefined;
  }
}

function getFragmentIds(html: string): Set<string> {
  return new Set([...html.matchAll(/\b(?:id|name)=["']([^"']+)["']/g)].map((match) => match[1]));
}

function matchesFragment(ids: Set<string>, fragment: string): boolean {
  try {
    return ids.has(decodeURIComponent(fragment));
  } catch {
    // A malformed percent escape is a broken link, not an exception that stops validation.
    return false;
  }
}

export function findBrokenFragments(html: string): string[] {
  const ids = getFragmentIds(html);
  return extractHrefs(html)
    .filter((href) => href.startsWith("#") && href.length > 1)
    .filter((href) => !matchesFragment(ids, href.slice(1)))
    .toSorted();
}

function getCandidates(distDir: string, pathname: string): string[] {
  if (pathname === "/") return [join(distDir, "index.html")];
  if (pathname === "/404/") return [join(distDir, "404.html")];
  if (pathname.endsWith("/")) return [join(distDir, pathname, "index.html")];
  return [
    join(distDir, pathname),
    join(distDir, pathname, "index.html"),
    join(distDir, `${pathname}.html`),
  ];
}

export function findBrokenInternalLinks(
  hrefs: string[],
  distDir: string,
  basePath = "/",
): string[] {
  return [
    ...new Set(
      hrefs
        .map((href) => toPathname(href, basePath))
        .filter((pathname): pathname is string => Boolean(pathname)),
    ),
  ]
    .filter(
      (pathname) =>
        !getCandidates(distDir, pathname).some((candidate) => {
          try {
            return statSync(candidate).isFile();
          } catch {
            return false;
          }
        }),
    )
    .toSorted();
}

function getRoutePath(htmlFile: string, distDir: string): string {
  const relativePath = htmlFile.slice(distDir.length).replaceAll("\\", "/");
  if (relativePath === "/index.html") return "/";
  return relativePath.replace(/\/index\.html$/, "/");
}

export async function findBrokenPageFragments(
  htmlContents: Array<{ file: string; html: string }>,
  distDir: string,
): Promise<string[]> {
  const broken: string[] = [];
  for (const { file, html } of htmlContents) {
    const baseUrl = new URL(getRoutePath(file, distDir), SITE_ORIGIN);
    for (const href of extractHrefs(html).filter((value) => !value.startsWith("#"))) {
      let url: URL;
      try {
        url = new URL(href, baseUrl);
      } catch {
        continue;
      }
      if (url.origin !== baseUrl.origin || !url.hash) continue;

      const candidate = getCandidates(distDir, url.pathname).find((path) => {
        try {
          return statSync(path).isFile();
        } catch {
          return false;
        }
      });
      if (!candidate) continue;
      const targetIds = getFragmentIds(await readFile(candidate, "utf8"));
      if (!matchesFragment(targetIds, url.hash.slice(1))) broken.push(href);
    }
  }
  return [...new Set(broken)].toSorted();
}

async function collectHtmlFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory()
        ? collectHtmlFiles(path)
        : entry.name.endsWith(".html")
          ? [path]
          : [];
    }),
  );
  return files.flat();
}

async function main() {
  const distDir = join(process.cwd(), "dist");
  const works = JSON.parse(
    await readFile(join(process.cwd(), "src/content/works.json"), "utf8"),
  ) as {
    works?: Array<{ url?: string; repo?: string }>;
  };
  const invalidUrls = (works.works ?? []).flatMap((work) =>
    [work.url, work.repo]
      .filter((url): url is string => Boolean(url))
      .filter((url) => !isValidHttpUrl(url)),
  );

  const htmlFiles = await collectHtmlFiles(distDir);
  const htmlContents = await Promise.all(
    htmlFiles.map(async (file) => ({
      file,
      html: await readFile(file, "utf8"),
    })),
  );
  const hrefs = htmlContents.flatMap(({ html }) => extractHrefs(html));
  const invalidHrefs = findInvalidHrefs(hrefs);
  const brokenLinks = htmlContents.flatMap(({ file, html }) =>
    findBrokenInternalLinks(extractHrefs(html), distDir, getRoutePath(file, distDir)),
  );
  const brokenFragments = htmlContents.flatMap(({ html }) => findBrokenFragments(html));
  const brokenPageFragments = await findBrokenPageFragments(htmlContents, distDir);

  if (
    invalidUrls.length > 0 ||
    invalidHrefs.length > 0 ||
    brokenLinks.length > 0 ||
    brokenFragments.length > 0 ||
    brokenPageFragments.length > 0
  ) {
    if (invalidUrls.length > 0) console.error(`Invalid content URLs:\n${invalidUrls.join("\n")}`);
    if (invalidHrefs.length > 0) console.error(`Invalid HTML hrefs:\n${invalidHrefs.join("\n")}`);
    if (brokenLinks.length > 0) console.error(`Broken internal links:\n${brokenLinks.join("\n")}`);
    if (brokenFragments.length > 0)
      console.error(`Broken fragments:\n${brokenFragments.join("\n")}`);
    if (brokenPageFragments.length > 0)
      console.error(`Broken page fragments:\n${brokenPageFragments.join("\n")}`);
    process.exitCode = 1;
    return;
  }

  console.log(`Validated ${htmlFiles.length} HTML files and ${new Set(hrefs).size} hrefs.`);
}

if (import.meta.main) await main();
