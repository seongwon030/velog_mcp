import { afterEach, expect, it, vi } from "vitest";
import { markPublished } from "../tools/draft.js";
import { checkDraft, createDraft, getDraft } from "../tools/index.js";

const valid = {
  title: "렌더링 횟수 측정하기",
  tags: ["React", "성능"],
  short_description: "프로파일러로 결과를 비교합니다.",
  body: "먼저 횟수를 기록합니다.\n\n## 측정\n\n![결과](https://example.org/x)\n\n[참고](./guide)",
};
function inspect(body: string) {
  const { draft_id } = createDraft({ ...valid, body });
  return checkDraft({ draft_id });
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("checks a session draft without fetching, rewriting, or exposing the full body", () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const draft = createDraft(valid);
  const before = structuredClone(draft);
  const result = checkDraft({ draft_id: draft.draft_id });
  expect(result).toMatchObject({
    fixes: [],
    suggestions: [],
    context: {
      title: valid.title,
      tags: valid.tags,
      short_description: valid.short_description,
      headings: ["측정"],
      intro: "먼저 횟수를 기록합니다.",
    },
  });
  expect(JSON.stringify(result)).not.toContain("example.org");
  expect(result.context).not.toHaveProperty("body");
  expect(getDraft(draft.draft_id)).toEqual(before);
  expect(fetch).not.toHaveBeenCalled();
});
it("separates empty fields and optional metadata", () => {
  const draft = createDraft({
    title: " ",
    body: "\n ",
    tags: [" "],
    short_description: " ",
  });
  const r = checkDraft({ draft_id: draft.draft_id });
  expect(r.fixes.map((i) => i.code)).toEqual(["empty_title", "empty_body"]);
  expect(r.suggestions.map((i) => i.code)).toEqual([
    "missing_description",
    "missing_tags",
  ]);
  const dup = createDraft({ ...valid, tags: [" React ", "react", "REACT"] });
  expect(checkDraft({ draft_id: dup.draft_id }).suggestions).toMatchObject([
    { code: "duplicate_tags" },
  ]);
});
it("reports positions beyond the preview and inside nested blocks", () => {
  const r = inspect(
    [
      "가".repeat(401),
      "",
      "## 측정",
      "",
      "> #### 세부 정보",
      "",
      "- ![  ](./chart)",
      "  [참고](  )",
      "",
      "~~~ts",
      "const x = 1;",
    ].join("\r\n"),
  );
  expect(r.fixes).toMatchObject([
    { code: "empty_link", line: 8 },
    { code: "unclosed_fence", line: 10 },
  ]);
  expect(r.suggestions).toMatchObject([
    { code: "heading_jump", line: 5 },
    { code: "missing_alt", line: 7 },
  ]);
  for (const issue of [...r.fixes, ...r.suggestions])
    expect(issue.message.length).toBeGreaterThan(5);
  expect(r.context.intro.length).toBeLessThanOrEqual(201);
});
it("treats the post title as level one and checks reference images", () => {
  const r = inspect("### 첫 소제목\n\n![][ref]\n\n[ref]: /internal");
  expect(r.suggestions).toMatchObject([
    { code: "heading_jump", line: 1 },
    { code: "missing_alt", line: 3 },
  ]);
  expect(JSON.stringify(r)).not.toContain("/internal");
});
it("ignores inline, indented and fenced example syntax", () => {
  const r = inspect(
    [
      "`[참고]()`",
      "",
      "    ![](x)",
      "",
      "````md",
      "```",
      "### skip",
      "![](x)",
      "[참고]()",
      "`````",
      "",
      "~~~md",
      "[참고]()",
      "~~~",
    ].join("\n"),
  );
  expect(r.fixes).toEqual([]);
  expect(r.suggestions).toEqual([]);
  expect(r.context.headings).toEqual([]);
});
it.each([
  "```",
  "````ts\ntext\n```",
  "~~~\ntext\n```",
  " > ```ts\n > code",
])("flags an unmatched fence %j", (body) => {
  expect(inspect(body).fixes).toMatchObject([
    { code: "unclosed_fence", line: 1 },
  ]);
});
it("omits code, links, images, raw HTML and later paragraphs from context", () => {
  const draft = createDraft({
    ...valid,
    title: "제목 `hidden1`",
    short_description: "요약 [링크](hidden2)",
    thumbnail: "hidden3",
    body: "소개 `hidden4` [참고](hidden5) ![이미지](hidden6) <https://hidden7> https://hidden8\n\n## [항목](hidden9)\n\n```js\nhidden10\n```\n\n<div>hidden11</div>\n\nhidden12",
  });
  const r = checkDraft({ draft_id: draft.draft_id });
  expect(JSON.stringify(r)).not.toContain("hidden");
  expect(r.context.intro).toContain("소개");
});
it("does not echo a whole short post", () => {
  const body = "짧은 글 하나입니다.";
  expect(JSON.stringify(inspect(body))).not.toContain(body);
});
it("uses the draft lifecycle without extending the expiry", () => {
  vi.useFakeTimers();
  expect(() => checkDraft({ draft_id: "missing" })).toThrow(/존재하지/);
  const draft = createDraft(valid);
  markPublished(draft.draft_id, "https://example.org/demo");
  expect(() => checkDraft({ draft_id: draft.draft_id })).toThrow(/이미 발행/);
  const { draft_id } = createDraft(valid);
  vi.advanceTimersByTime(23 * 3600000);
  checkDraft({ draft_id });
  vi.advanceTimersByTime(2 * 3600000);
  expect(() => checkDraft({ draft_id })).toThrow(/만료/);
});
it("does not disclose emphasized URL fragments in prose or headings", () => {
  const r = inspect(
    "시작 https://example.org/_hidden_/key?abc=123 끝\n\n## https://example.org/*hidden*/key?abc=123",
  );
  expect(r.context.intro).toBe("시작 끝");
  expect(JSON.stringify(r)).not.toMatch(/hidden|abc=123/);
});
it("does not expose paragraphs or headings in multiline HTML code", () => {
  const r = inspect("<code>\n\nhidden text\n\n## hidden heading\n\n</code>");
  expect(JSON.stringify(r)).not.toContain("hidden");
});
it("never substitutes a later section for the introduction", () => {
  expect(
    inspect("## 시작\n\n~~~\ncode\n~~~\n\n## 끝\n\nhidden").context.intro,
  ).toBe("");
});
it("handles non-string imported front matter as missing metadata", () => {
  const draft = createDraft({
    ...valid,
    title: ["React"] as unknown as string,
    short_description: ["React"] as unknown as string,
  });
  const r = checkDraft({ draft_id: draft.draft_id });
  expect(r.fixes).toMatchObject([{ code: "empty_title" }]);
  expect(r.suggestions).toMatchObject([{ code: "missing_description" }]);
});
it("reports an empty image source even if an alt text exists", () => {
  expect(inspect("![흐름도]()").fixes).toMatchObject([
    { code: "empty_link", line: 1 },
  ]);
});
