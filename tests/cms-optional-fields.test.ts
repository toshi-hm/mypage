import { describe, expect, test } from "vitest";
import { articleSchema, careerSchema, workSchema } from "../src/content.config";

describe("CMS の未入力の任意フィールド", () => {
  test("Works の URL 空文字を未指定として扱う", () => {
    const result = workSchema.parse({
      id: "synthetic-work",
      name: "Updated fixture",
      description: "Fixture description",
      detailUrl: "",
      url: "",
      repo: "",
      tech: [],
      featured: true,
      order: 1,
      showMark: false,
    });
    expect(result.detailUrl).toBeUndefined();
    expect(result.url).toBeUndefined();
    expect(result.repo).toBeUndefined();
    expect(result.showMark).toBe(false);
  });

  test("記事の更新日空文字を未指定として扱う", () => {
    const result = articleSchema.parse({
      title: "Optional fixture",
      pubDate: "2027-01-02",
      updatedDate: "",
      description: "",
      tags: [],
      draft: false,
    });
    expect(result.updatedDate).toBeUndefined();
    expect(result.description).toBe("");
  });

  test("Career の終了年月空文字を未指定として扱う", () => {
    const result = careerSchema.parse({
      id: "synthetic-career",
      role: "Updated fixture",
      organization: "Fixture org",
      track: "work",
      startDate: "2026-01",
      endDate: "",
      description: "Description",
      highlights: [],
      order: 1,
    });
    expect(result.endDate).toBeUndefined();
  });
});

test("非空の不正値・空白のみは引き続き拒否する", () => {
  const work = { id: "tool", name: "Tool", description: "Fixture" };
  for (const value of [" ", "//external", "javascript:alert(1)", "not-a-url"]) {
    expect(workSchema.safeParse({ ...work, detailUrl: value }).success).toBe(false);
    expect(workSchema.safeParse({ ...work, url: value }).success).toBe(false);
    expect(workSchema.safeParse({ ...work, repo: value }).success).toBe(false);
  }
  const article = { title: "Fixture", pubDate: "2027-01-02" };
  expect(articleSchema.safeParse({ ...article, updatedDate: " " }).success).toBe(false);
  expect(articleSchema.safeParse({ ...article, updatedDate: "not-a-date" }).success).toBe(false);
  expect(articleSchema.safeParse({ ...article, pubDate: "" }).success).toBe(false);
  const career = {
    id: "fixture",
    role: "Role",
    organization: "Org",
    track: "work",
    startDate: "2026-01",
    description: "Fixture",
  };
  expect(careerSchema.safeParse({ ...career, endDate: " " }).success).toBe(false);
  expect(careerSchema.safeParse({ ...career, endDate: "not-a-date" }).success).toBe(false);
  expect(careerSchema.safeParse({ ...career, startDate: "" }).success).toBe(false);
});

test("入力済みの正常な任意フィールドはそのまま使う", () => {
  const work = workSchema.parse({
    id: "tool",
    name: "Tool",
    description: "Fixture",
    detailUrl: "/works/tool/",
    url: "https://example.com",
    repo: "https://example.com/repo",
  });
  expect(work.detailUrl).toBe("/works/tool/");
  expect(work.url).toBe("https://example.com");
  expect(work.repo).toBe("https://example.com/repo");
  const article = articleSchema.parse({
    title: "Fixture",
    pubDate: "2027-01-02",
    updatedDate: "2027-01-03",
  });
  expect(article.updatedDate).toEqual(new Date("2027-01-03"));
  const career = careerSchema.parse({
    id: "fixture",
    role: "Role",
    organization: "Org",
    track: "work",
    startDate: "2026-01",
    endDate: "2026-12",
    description: "Fixture",
  });
  expect(career.endDate).toBe("2026-12");
});
