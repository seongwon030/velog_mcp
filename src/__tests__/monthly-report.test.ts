import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { graphql, loadConfig } from "../auth.js";
import * as tools from "../tools/index.js";

vi.mock("../auth.js", async (original) => ({
  ...(await original<typeof import("../auth.js")>()),
  loadConfig: vi.fn(),
  graphql: vi.fn(),
}));
const posts = Array.from({ length: 8 }, (_, i) => ({
  postId: randomUUID(),
  path: `/@me/p${i}`,
  title: `post${i}`,
}));
const request = vi.fn<typeof fetch>();
const report = (args: unknown = {}) =>
  tools.monthlyReport(tools.monthlyInput.parse(args));
const failed = new Set<string>();
const totals = new Map<string, number>();
let truncated = false;
let missingDay = false;
let inconsistentTotal = false;
let partial = false;
let hidden = false;
const urls = () => request.mock.calls.map(([url]) => new URL(String(url)));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-03-31T15:00:00Z"));
  totals.clear();
  totals.set("2027-03", 3100);
  totals.set("2027-02", 2940);
  failed.clear();
  truncated = false;
  missingDay = false;
  inconsistentTotal = false;
  partial = false;
  hidden = false;
  vi.mocked(loadConfig).mockReturnValue({
    access_token: randomUUID(),
    refresh_token: randomUUID(),
  });
  vi.stubGlobal("fetch", request);
  request.mockImplementation(async (input) => {
    const url = new URL(String(input));
    if (url.pathname === "/v1/me/posts")
      return Response.json({ username: "me", posts });
    const route = url.pathname.slice("/api/stats/me".length);
    const start = url.searchParams.get("startDate") ?? "";
    const month = start.slice(0, 7);
    const end = url.searchParams.get("endDate") ?? "";
    const totalPageViews = totals.get(month) ?? 0;
    if (failed.has(month + route))
      return new Response("internal", { status: 503 });
    if (!route) {
      const daily = Array.from({ length: Number(end.slice(-2)) }, (_, i) => ({
        date: month.replace("-", "") + String(i + 1).padStart(2, "0"),
        pageViews: i === 2 ? totalPageViews : 0,
      }));
      if (missingDay) daily.pop();
      if (inconsistentTotal) daily[0].pageViews++;
      return Response.json({ daily: daily.reverse(), totalPageViews });
    }
    if (route === "/pages") {
      const rows = totalPageViews === 3100 ? posts : posts.slice(2, 3);
      const pages = totalPageViews
        ? rows.map(({ path }, i) => ({
            path,
            pageViews:
              totalPageViews === 3100
                ? [50, 60, 70, 80, 90, 100, 110, 2540][i]
                : totalPageViews,
          }))
        : [];
      if (partial && month === "2027-02") pages.length = 0;
      return Response.json({
        pages,
        totalRows: truncated ? 60 : pages.length,
        totalPageViews,
      });
    }
    if (partial && route === "/devices") return Response.json([]);
    if (route === "/referrers")
      return Response.json(
        (totalPageViews === 3100
          ? [1, 2, 3, 4, 5, 3085]
          : [totalPageViews]
        ).map((pageViews, i) => ({
          source: `site${i}`,
          pageViews,
        })),
      );
    if (route === "/devices")
      return Response.json([{ device: "desktop", pageViews: totalPageViews }]);
    throw new Error("unknown request");
  });
  vi.mocked(graphql).mockImplementation(async (_, variables) => ({
    data: Object.fromEntries(
      Object.entries(variables ?? {}).map(([key, input]) => {
        const i = posts.findIndex(
          (p) => p.postId === (input as { id: string }).id,
        );
        return [
          key,
          {
            id: posts[i].postId,
            title: posts[i].title,
            url_slug: `p${i}`,
            user: { username: hidden && i === 5 ? "foreign" : "me" },
            is_private: hidden && i === 7,
            is_temp: hidden && i === 6,
            released_at: null,
            updated_at: null,
          },
        ];
      }),
    ),
    newConfig: null,
  }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
it("compares complete KST months, separating total and daily changes", async () => {
  const r = await report();
  expect(r).toMatchObject({
    timezone: "Asia/Seoul",
    current: {
      start_date: "2027-03-01",
      end_date: "2027-03-31",
      days: 31,
      total_views: 3100,
      daily_average: 100,
    },
    previous: {
      start_date: "2027-02-01",
      end_date: "2027-02-28",
      days: 28,
      total_views: 2940,
      daily_average: 105,
    },
    change_views: 160,
    change_percent: 5.4,
    change_daily_average: -5,
    change_daily_percent: -4.8,
    peak_day: { date: "2027-03-03", views: 3100 },
    devices: [{ device: "desktop", views: 3100 }],
  });
  expect(r.referrers?.map((x) => x.views)).toEqual([3085, 5, 4, 3, 2]);
  expect(request).toHaveBeenCalledTimes(7);
  expect(urls().filter((u) => u.pathname === "/v1/me/posts")).toHaveLength(1);
  for (const u of urls().slice(1)) {
    expect(u.searchParams.get("includeBackfill")).toBe("true");
    if (u.pathname.endsWith("/pages"))
      expect(u.searchParams.has("interval")).toBe(false);
    else expect(u.searchParams.get("interval")).toBe("day");
  }
});
it("handles the new year, leap year, KST midnight and no traffic", async () => {
  vi.setSystemTime(new Date("2026-12-31T15:00:00Z"));
  const r = await report();
  expect(r.current.start_date).toBe("2026-12-01");
  expect(r.previous.end_date).toBe("2026-11-30");
  expect(r.breakdown_period).toEqual({
    start_date: "2026-12-21",
    end_date: "2026-12-31",
  });
  expect(
    urls()
      .filter((u) => /devices|referrers/.test(u.pathname))
      .map((u) => u.searchParams.get("startDate")),
  ).toEqual(["2026-12-21", "2026-12-21"]);
  const jan = await report({ month: "2026-01" });
  expect(jan.previous.start_date).toBe("2025-12-01");
  const feb = await report({ month: "2024-02" });
  expect(feb.current.days).toBe(29);
  expect(feb).toMatchObject({
    peak_day: null,
    change_percent: null,
    change_daily_percent: null,
    devices: null,
    referrers: null,
    breakdown_period: null,
  });
  expect(feb.notes.join(" ")).toContain("복원");
});
it("computes percentages before rounding and handles a zero base", async () => {
  totals.set("2027-02", 1);
  totals.set("2027-03", 1);
  expect((await report()).change_daily_percent).toBe(-9.7);
  totals.set("2027-02", 0);
  expect(await report()).toMatchObject({
    change_views: 1,
    change_percent: null,
    change_daily_percent: null,
  });
});
it("ranks only verified public posts and never sends bodies or cookies to GraphQL", async () => {
  hidden = true;
  const r = await report();
  expect(r.popular_posts?.map((p) => p.title)).toEqual([
    "post4",
    "post3",
    "post2",
    "post1",
    "post0",
  ]);
  expect(r.popular_posts?.[0]).toMatchObject({
    current_views: 90,
    previous_views: 0,
    change_views: 90,
    url: "https://velog.io/@me/p4",
  });
  expect(r.popular_posts?.[2].change_views).toBe(-2870);
  expect(JSON.stringify(r)).not.toMatch(/post[567]|foreign/);
  expect(vi.mocked(graphql).mock.calls[0][2]).toBeNull();
  expect(vi.mocked(graphql).mock.calls[0][0]).not.toContain("body");
});
it("keeps missing previous views unknown outside a truncated ranking", async () => {
  truncated = true;
  const r = await report();
  expect(r.popular_posts).toHaveLength(5);
  expect(r.popular_posts?.[0]).toMatchObject({
    previous_views: null,
    change_views: null,
  });
  expect(r.notes.join(" ")).toContain("50");
});
it("retains current posts when previous rankings and referrers fail", async () => {
  failed.add("2027-02/pages");
  failed.add("2027-03/referrers");
  const r = await report();
  expect(r.referrers).toBeNull();
  expect(r.devices).toHaveLength(1);
  expect(r.popular_posts?.[0]).toMatchObject({
    previous_views: null,
    change_views: null,
  });
  expect(r.notes.join(" ")).toMatch(/유입/);
  expect(JSON.stringify(r)).not.toContain("internal");
});
it("retains both totals when the current ranking and devices fail", async () => {
  failed.add("2027-03/pages");
  failed.add("2027-03/devices");
  const r = await report();
  expect(r).toMatchObject({
    popular_posts: null,
    devices: null,
    change_views: 160,
  });
  expect(r.referrers).toHaveLength(5);
  expect(graphql).not.toHaveBeenCalled();
});
it("stops on failed or incomplete daily data", async () => {
  failed.add("2027-02");
  await expect(report()).rejects.toThrow(/503/);
  failed.clear();
  missingDay = true;
  await expect(report()).rejects.toThrow(/누락/);
});
it.each([
  "2027-04",
  "2028-01",
  "2026-00",
  "2026-13",
  "2026-1",
  "2026-01-10",
  "",
  "0000-01",
])("rejects invalid or unfinished month %j", (month) => {
  expect(tools.monthlyInput.safeParse({ month }).success).toBe(false);
});
it("does not accept other accounts", () => {
  expect(tools.monthlyInput.safeParse({ username: "someone" }).success).toBe(
    false,
  );
});
it("rounds equivalent monthly and daily growth identically at a half tenth", async () => {
  totals.set("2026-07", 16);
  totals.set("2026-08", 17);
  const r = await report({ month: "2026-08" });
  expect(r.change_percent).toBe(6.3);
  expect(r.change_daily_percent).toBe(r.change_percent);
  expect(r.change_daily_average).toBe(0.03);
});
it("rejects inconsistent monthly and daily totals even if every day is present", async () => {
  inconsistentTotal = true;
  await expect(report()).rejects.toThrow(/합계/);
});
it("does not mark a completely unverified ranking as a confirmed empty list", async () => {
  vi.mocked(graphql).mockRejectedValueOnce(new Error("internal"));
  const r = await report();
  expect(r.popular_posts).toBeNull();
  expect(r.current.total_views).toBe(3100);
  expect(r.notes.join(" ")).toContain("공개");
  expect(JSON.stringify(r)).not.toContain("internal");
});

it("does not infer zeros from incomplete successful breakdowns", async () => {
  partial = true;
  const r = await report();
  expect(r.popular_posts?.[0].previous_views).toBeNull();
  expect(r.devices).toBeNull();
  expect(r.notes.join(" ")).toContain("기기");
  expect(r.notes.join(" ")).toContain("전월");
});
