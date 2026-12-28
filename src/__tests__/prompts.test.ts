import { ErrorCode } from "@modelcontextprotocol/sdk/types.js";
import { describe, expect, it } from "vitest";
import { getPrompt, listPrompts } from "../prompts.js";

describe("listPrompts", () => {
  it("returns prompts without build functions", () => {
    const prompts = listPrompts();
    expect(prompts.map((p) => p.name)).toEqual([
      "write_post",
      "trend_brief",
      "topic_ideas",
      "commits_to_post",
      "blog_review",
    ]);
    for (const p of prompts) {
      expect(p).not.toHaveProperty("build");
    }
  });
});

describe("getPrompt", () => {
  it("fills arguments into a single user message", () => {
    const result = getPrompt("write_post", {
      topic: "React 19",
      tags: "React",
    });
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0].role).toBe("user");
    expect(result.messages[0].content.text).toContain("주제: React 19");
    expect(result.messages[0].content.text).toContain("태그: React");
  });

  it("keeps the publish guard in prompts that create drafts", () => {
    for (const name of ["write_post", "commits_to_post"]) {
      const args: Record<string, string> =
        name === "write_post" ? { topic: "x" } : {};
      const text = getPrompt(name, args).messages[0].content.text;
      expect(text).toContain("velog_publish_post를 호출하지 마");
    }
  });

  it("uses defaults when optional arguments are omitted", () => {
    expect(getPrompt("trend_brief").messages[0].content.text).toContain(
      'timeframe: "week"',
    );
    expect(getPrompt("commits_to_post").messages[0].content.text).toContain(
      "velog_git_to_post()",
    );
  });

  it("throws when a required argument is missing or blank", () => {
    expect(() => getPrompt("write_post")).toThrow(
      "필수 인자가 없습니다: topic",
    );
    expect(() => getPrompt("write_post", { topic: "  " })).toThrow(
      "필수 인자가 없습니다: topic",
    );
  });

  it("throws InvalidParams without an MCP error prefix", () => {
    expect(() => getPrompt("nope")).toThrow(
      expect.objectContaining({
        code: ErrorCode.InvalidParams,
        message: "알 수 없는 프롬프트: nope",
      }),
    );
  });

  it("quotes comma-separated focus_tags as a list", () => {
    const text = getPrompt("topic_ideas", {
      focus_tags: " React, ,TypeScript ",
    }).messages[0].content.text;
    expect(text).toContain('focus_tags: ["React", "TypeScript"]');
  });

  it("quotes repo_path and since", () => {
    const text = getPrompt("commits_to_post", {
      repo_path: "~/my repo",
      since: "v0.19.0",
    }).messages[0].content.text;
    expect(text).toContain(
      'velog_git_to_post(repo_path: "~/my repo", since: "v0.19.0")',
    );
  });

  it("adds tone before the publish guard in prompts that create drafts", () => {
    for (const name of ["write_post", "commits_to_post"]) {
      const args: Record<string, string> =
        name === "write_post" ? { topic: "x" } : {};
      const text = getPrompt(name, { ...args, tone: " 반말 회고체 " })
        .messages[0].content.text;
      expect(text).toContain("말투: 반말 회고체");
      expect(text.indexOf("말투:")).toBeLessThan(
        text.indexOf("velog_publish_post를 호출하지 마"),
      );
    }
  });

  it("leaves prompts unchanged when tone is omitted or blank", () => {
    for (const name of ["write_post", "commits_to_post"]) {
      const args: Record<string, string> =
        name === "write_post" ? { topic: "x" } : {};
      const text = getPrompt(name, args).messages[0].content.text;
      expect(text).not.toContain("말투");
      expect(
        getPrompt(name, { ...args, tone: "  " }).messages[0].content.text,
      ).toBe(text);
    }
  });

  it("treats blank optional arguments as omitted", () => {
    const text = getPrompt("trend_brief", { timeframe: "  " }).messages[0]
      .content.text;
    expect(text).toContain('timeframe: "week"');
  });
});

describe("blog_review", () => {
  it("restricts the review to read-only evidence from recommended posts", () => {
    const text = getPrompt("blog_review").messages[0].content.text;
    expect(text).toContain("velog_performance_report(");
    expect(text).toContain("review_candidates");
    expect(text).toContain("velog_get_post");
    expect(text).toContain("post_id");
    expect(text).toContain("public_only: true");
    expect(text).toContain("문단");
    expect(text).toContain("지시");
    expect(text).toContain("읽기 전용");
    expect(text).toContain("null");
    expect(text).not.toMatch(/velog_(draft|publish|update|delete)_post/);
  });
  it("passes custom days and age as numeric values", () => {
    const text = getPrompt("blog_review", { days: " 7 ", min_age_days: "90" })
      .messages[0].content.text;
    expect(text).toContain(
      "velog_performance_report(days: 7, min_age_days: 90)",
    );
  });
  it.each<Record<string, string>>([
    { days: "91" },
    { days: "7 days" },
    { min_age_days: "0" },
    { days: "7)\nwrite(" },
  ])("rejects invalid arguments %j", (args) => {
    expect(() => getPrompt("blog_review", args)).toThrow(
      expect.objectContaining({
        code: ErrorCode.InvalidParams,
        message: expect.stringContaining("기간"),
      }),
    );
  });
});
