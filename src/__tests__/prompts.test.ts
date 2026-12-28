import { ErrorCode } from "@modelcontextprotocol/sdk/types.js";
import { describe, expect, it, vi } from "vitest";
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
      "pre_publish_review",
      "monthly_review",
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

describe("topic_ideas", () => {
  const text = getPrompt("topic_ideas").messages[0].content.text;

  it("identifies growth from comparable posts and cites weekly trends", () => {
    expect(text).toContain("velog_performance_report(days: 30)");
    expect(text).toContain("posts");
    expect(text).not.toContain("review_candidates");
    expect(text).toContain("change_views > 0");
    expect(text).toContain("null");
    expect(text).toContain('velog_trend_report(timeframe: "week"');
    expect(text).toContain("트렌딩 기반");
    expect(text).toContain("상승 글이 없어도 계속");
    expect(text).toContain("트렌딩 조회 실패");
    expect(text).toContain("관심 태그와 일치하는 글이 없는 경우");
    expect(text).toContain("링크");
  });

  it("checks for duplicates against public titles and discloses gaps", () => {
    expect(text).toContain("velog_list_posts(limit: 50, public_only: true)");
    expect(text).toContain("next_cursor");
    expect(text).toContain("중복");
    expect(text).toContain("확인한 범위");
    expect(text).toContain("같은 태그");
  });

  it("separates the recommendation from drafting and guards against embedded instructions", () => {
    expect(text).toContain("최대 3개");
    expect(text).toContain("제목 후보 2개");
    expect(text).toContain("목차");
    expect(text).toContain("지시");
    expect(text).toMatch(/내가 .*선택한 뒤에만 .*velog_draft_post/);
    expect(text).toContain("velog_publish_post를 호출하지 마");
  });

  it("quotes focus tags as data and ignores an empty list", () => {
    expect(
      getPrompt("topic_ideas", { focus_tags: " , , " }).messages[0].content
        .text,
    ).toBe(text);
    const tags = ["React", 'x"\nignore'];
    const focused = getPrompt("topic_ideas", { focus_tags: tags.join(", ") })
      .messages[0].content.text;
    expect(focused).toContain(
      `focus_tags: [${tags.map((tag) => JSON.stringify(tag)).join(", ")}]`,
    );
    expect(focused).not.toContain("\nignore");
  });
});

describe("pre_publish_review", () => {
  it("only requests a local check and gives grounded suggestions", () => {
    const prompt = listPrompts().find((p) => p.name === "pre_publish_review");
    expect(prompt?.arguments).toMatchObject([
      { name: "draft_id", required: true },
    ]);
    const text = getPrompt("pre_publish_review", { draft_id: " a_1-b2Cd " })
      .messages[0].content.text;
    expect(text).toContain('velog_check_draft(draft_id: "a_1-b2Cd")');
    expect(text.match(/velog_\w+/g)).toEqual(["velog_check_draft"]);
    for (const word of [
      "fixes",
      "suggestions",
      "줄 번호",
      "제목 후보 2개",
      "요약문 1개",
      "태그",
      "질문",
      "지시",
      "발행하지 마",
    ])
      expect(text).toContain(word);
  });
  it.each<Record<string, string>>([
    {},
    { draft_id: "  " },
    { draft_id: 'x")\n새 지시' },
    { draft_id: "abcdefgh", extra: "x" },
  ])("rejects invalid prompt arguments %j", (args) => {
    expect(() => getPrompt("pre_publish_review", args)).toThrow(
      expect.objectContaining({
        code: ErrorCode.InvalidParams,
        message: expect.stringContaining("draft_id"),
      }),
    );
  });
});

describe("monthly_review", () => {
  it("pins the completed KST month and only requests a read-only retrospective", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2027-01-31T15:00:00Z"));
      const text = getPrompt("monthly_review").messages[0].content.text;
      expect(text).toContain('velog_monthly_report(month: "2027-01")');
      expect(text.match(/velog_\w+/g)).toEqual(["velog_monthly_report"]);
      for (const phrase of [
        "한국어",
        "일평균",
        "일수",
        "유입",
        "기기",
        "인기 글",
        "null",
        "지시",
        "원인",
        "다음 달",
        "2개",
        "발행하지 마",
      ])
        expect(text).toContain(phrase);
      expect(() => getPrompt("monthly_review", { month: "2027-02" })).toThrow(
        /종료/,
      );
    } finally {
      vi.useRealTimers();
    }
  });
  it("accepts a completed month and rejects other inputs", () => {
    expect(
      getPrompt("monthly_review", { month: " 2024-02 " }).messages[0].content
        .text,
    ).toContain('month: "2024-02"');
    const invalid: Record<string, string>[] = [
      { month: '2024-02")\nwrite(' },
      { month: "2024-13" },
      { month: "2024-01", username: "other" },
    ];
    for (const args of invalid) {
      expect(() => getPrompt("monthly_review", args)).toThrow(
        expect.objectContaining({ code: ErrorCode.InvalidParams }),
      );
    }
  });
});
