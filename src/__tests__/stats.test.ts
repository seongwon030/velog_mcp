import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { graphql, loadConfig } from "../auth.js";
import * as tools from "../tools/index.js";

vi.mock("../auth.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../auth.js")>()),
  loadConfig: vi.fn(),
  graphql: vi.fn(),
}));
const queryStats = (input: unknown) =>
  tools.getStats(tools.statsInput.parse(input));
const request = vi.fn<typeof fetch>();
const id = randomUUID();
const path = "/@writer/story";
const me = { username: "writer", posts: [{ postId: id, path, title: "기록" }] };
const days = Array.from({ length: 7 }, (_, i) => ({
  date: String(20261222 + i),
  pageViews: i,
}));
const ranking = {
  pages: [
    { path, pageViews: 14 },
    { path: "/@writer/old", pageViews: 7 },
  ],
  totalRows: 2,
  totalPageViews: 21,
};
const fixtures: Record<string, unknown> = {
  "/v1/me/posts": me,
  "/api/stats/writer": { daily: days, totalPageViews: 21 },
  "/api/stats/writer/pages": ranking,
  "/api/stats/writer/referrers": [{ source: "example.org", pageViews: 21 }],
  "/api/stats/writer/devices": [{ device: "unknown", pageViews: 21 }],
};
let responses: Record<string, unknown>;
const calls = () => request.mock.calls.map(([url]) => new URL(String(url)));
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-27T15:15:00Z"));
  vi.mocked(loadConfig).mockReturnValue({
    access_token: randomUUID(),
    refresh_token: randomUUID(),
  });
  vi.mocked(graphql).mockResolvedValue({
    data: { currentUser: null },
    newConfig: null,
  });
  responses = { ...fixtures };
  vi.stubGlobal("fetch", request);
  request.mockImplementation(async (url) => {
    const data = responses[new URL(String(url)).pathname];
    return new Response(JSON.stringify(data), {
      status: data === undefined ? 404 : 200,
    });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  request.mockReset();
  vi.clearAllMocks();
});

it("uses seven inclusive KST days and maps ranking paths", async () => {
  const result = await queryStats({});
  expect(result).toMatchObject({
    start_date: "2026-12-22",
    end_date: "2026-12-28",
    interval: "day",
    total_views: 21,
    trend: [...days.map((d) => ({ date: d.date, views: d.pageViews }))],
    referrers: [{ source: "example.org", views: 21 }],
    devices: [{ device: "unknown", views: 21 }],
    popular_posts: [
      { post_id: id, title: "기록", path, views: 14, share_percent: 66.7 },
      { post_id: null, title: null, path: "/@writer/old", views: 7 },
    ],
    next_offset: null,
  });
  expect(result.trend_text).toContain("일별 ·▂▃▄▆▇█");
  expect(result.trend_text).toContain("오늘 집계 중");
  expect(calls()).toHaveLength(5);
  for (const [url, options] of request.mock.calls) {
    expect(new URL(String(url)).origin).toBe("https://analytics.velog.io");
    expect(options?.method).toBe("GET");
    expect(options?.redirect).toBe("error");
    expect(options?.signal).toBeDefined();
    const cookie = new Headers(options?.headers).get("cookie");
    expect(
      Boolean(
        cookie?.startsWith("access_token=") &&
          !cookie.includes("refresh_token"),
      ),
    ).toBe(true);
  }
  for (const url of calls().slice(1)) {
    expect(url.searchParams.get("startDate")).toBe("2026-12-22");
    expect(url.searchParams.get("endDate")).toBe("2026-12-28");
    expect(url.searchParams.get("includeBackfill")).toBe("true");
  }
});
it("scopes all hourly aggregates to one post and preserves zero views", async () => {
  responses["/api/stats/writer/page"] = {
    hourly: [{ date: "2026122800", pageViews: 0 }],
    totalPageViews: 0,
  };
  responses["/api/stats/writer/devices"] = [];
  responses["/api/stats/writer/referrers"] = [];
  const result = await queryStats({ post_id: id, days: 1, interval: "hour" });
  expect(result).toMatchObject({
    post: { post_id: id, title: "기록" },
    total_views: 0,
    trend: [{ date: "2026122800", views: 0 }],
  });
  expect(result.trend_text).toContain("시간별 ·");
  expect(result.trend_text).not.toContain("최고");
  expect(result).not.toHaveProperty("popular_posts");
  expect(calls()).toHaveLength(4);
  for (const url of calls().slice(1)) {
    expect(url.searchParams.get("postId")).toBe(id);
    expect(url.searchParams.get("interval")).toBe("hour");
  }
});
it("handles a full ranking page and exposes the next offset", async () => {
  responses["/api/stats/writer/pages"] = {
    ...ranking,
    totalRows: 102,
    pages: Array.from({ length: 50 }, (_, i) => ({
      path: `/@writer/${i}`,
      pageViews: 1,
    })),
    totalPageViews: 102,
  };
  const result = await queryStats({ offset: 50 });
  expect(result.next_offset).toBe(100);
  const params = calls().find((url) =>
    url.pathname.endsWith("/pages"),
  )?.searchParams;
  expect(params?.get("offset")).toBe("50");
  expect(params?.has("interval")).toBe(false);
});
it("rejects foreign post IDs before querying aggregates", async () => {
  await expect(queryStats({ post_id: randomUUID() })).rejects.toThrow(/본인/);
  expect(request).toHaveBeenCalledTimes(1);
});
it.each([
  401, 403, 429, 503,
])("does not expose the response body for %i", async (status) => {
  request.mockResolvedValueOnce(new Response("internal details", { status }));
  const result = queryStats({});
  await expect(result).rejects.not.toThrow("internal details");
  await expect(result).rejects.toThrow(
    status === 401 ? /만료/ : new RegExp(String(status)),
  );
});
it("rejects incomplete data instead of fabricating zeroes", async () => {
  responses["/api/stats/writer"] = { totalPageViews: 0 };
  await expect(queryStats({})).rejects.toThrow(/응답/);
});
it.each([
  { days: 0 },
  { days: 732 },
  { days: 1.5 },
  { days: 31, interval: "hour" },
  { interval: "week" },
  { start_date: "2026-12-01" },
  { end_date: "2026-12-24" },
  { days: 7, start_date: "2026-12-22", end_date: "2026-12-28" },
  { start_date: "2026-02-29", end_date: "2026-03-01" },
  { start_date: "2026-12-29", end_date: "2026-12-29" },
  { start_date: "2026-12-22", end_date: "2026-12-21" },
  { start_date: "2026-11-28", end_date: "2026-12-28", interval: "hour" },
  { post_id: "other" },
  { post_id: id, offset: 1 },
  { offset: -1 },
  { username: "other" },
])("rejects invalid parameters before authentication %j", (input) => {
  expect(tools.statsInput.safeParse(input).success).toBe(false);
  expect(loadConfig).not.toHaveBeenCalled();
});
it("accepts inclusive boundaries across leap days", () => {
  for (const input of [
    { days: 731 },
    { days: 30, interval: "hour" },
    { start_date: "2024-01-01", end_date: "2025-12-31" },
  ]) {
    expect(tools.statsInput.safeParse(input).success).toBe(true);
  }
});
it("flags backfill and handles an empty period", async () => {
  responses["/api/stats/writer"] = {
    daily: [{ date: "20261220", pageViews: 0 }],
    totalPageViews: 0,
  };
  responses["/api/stats/writer/pages"] = {
    pages: [],
    totalRows: 0,
    totalPageViews: 0,
  };
  responses["/api/stats/writer/referrers"] = [];
  responses["/api/stats/writer/devices"] = [];
  const result = await queryStats({
    start_date: "2026-12-20",
    end_date: "2026-12-20",
  });
  expect(result.notes.join(" ")).toContain("2026-12-21");
  expect(result.popular_posts).toEqual([]);
  expect(result.next_offset).toBeNull();
});
it("uses a rotated access cookie after one v3 session check", async () => {
  const rotated = randomUUID();
  vi.mocked(graphql).mockResolvedValueOnce({
    data: { currentUser: { username: "writer" } },
    newConfig: { access_token: rotated, refresh_token: randomUUID() },
  });
  request.mockResolvedValueOnce(new Response(null, { status: 401 }));
  expect((await queryStats({})).total_views).toBe(21);
  expect(graphql).toHaveBeenCalledTimes(1);
  for (const [, options] of request.mock.calls.slice(1)) {
    expect(
      new Headers(options?.headers).get("cookie") === `access_token=${rotated}`,
    ).toBe(true);
  }
});
it("rejects a second 401 without looping", async () => {
  vi.mocked(graphql).mockResolvedValueOnce({
    data: { currentUser: { username: "writer" } },
    newConfig: { access_token: randomUUID(), refresh_token: randomUUID() },
  });
  request
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  await expect(queryStats({})).rejects.toThrow(/만료/);
  expect(request).toHaveBeenCalledTimes(2);
  expect(graphql).toHaveBeenCalledTimes(1);
});
it("sorts reversed daily responses", async () => {
  responses["/api/stats/writer"] = {
    daily: [...days].reverse(),
    totalPageViews: 21,
  };
  expect((await queryStats({})).trend.map((t) => t.date)).toEqual(
    days.map((d) => d.date),
  );
});
it.each([
  "20261221",
  "20261223",
  "20261232",
])("rejects bad bucket %s", async (date) => {
  responses["/api/stats/writer"] = {
    daily: [{ date, pageViews: 0 }, ...days.slice(1)],
    totalPageViews: 21,
  };
  await expect(queryStats({})).rejects.toThrow(/응답/);
});
it("rejects missing completed time buckets", async () => {
  responses["/api/stats/writer"] = { daily: days.slice(1), totalPageViews: 21 };
  await expect(queryStats({})).rejects.toThrow(/응답/);
});
it.each([
  1, 4,
])("requires exactly the elapsed KST hours including the current one (%i)", async (n) => {
  vi.setSystemTime(new Date("2026-12-27T17:30:00Z"));
  responses["/api/stats/writer"] = {
    hourly: Array.from({ length: n }, (_, i) => ({
      date: `202612280${i}`,
      pageViews: 0,
    })),
    totalPageViews: 0,
  };
  await expect(queryStats({ days: 1, interval: "hour" })).rejects.toThrow(
    /응답/,
  );
});
