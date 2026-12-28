import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { graphql, loadConfig } from "../auth.js";
import * as tools from "../tools/index.js";

vi.mock("../auth.js", async (original) => ({
  ...(await original<typeof import("../auth.js")>()),
  loadConfig: vi.fn(),
  graphql: vi.fn(),
}));
const posts = Array.from({ length: 51 }, (_, i) => ({
  postId: randomUUID(),
  title: `글${i}`,
  path: `/@writer/post-${i}`,
}));
const request = vi.fn<typeof fetch>();
const old = "2025-01-01T00:00:00Z";
const metadata = posts.map((post, i) => ({
  id: post.postId,
  title: post.title,
  url_slug: `post-${i}`,
  user: { username: "writer" },
  is_private: false,
  is_temp: false,
  released_at: old,
  updated_at: old,
}));
function rank(counts: number[], totalRows = counts.length) {
  return {
    pages: counts.map((pageViews, i) => ({ pageViews, path: posts[i].path })),
    totalRows,
    totalPageViews: counts.reduce((a, b) => a + b, 0),
  };
}
let current = rank([30, 10]),
  previous = rank([10, 10]);
let records: typeof metadata;
const report = (args: unknown = {}) =>
  tools.performanceReport(tools.performanceInput.parse(args));
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-27T15:01:00Z"));
  vi.mocked(loadConfig).mockReturnValue({
    access_token: randomUUID(),
    refresh_token: randomUUID(),
  });
  records = structuredClone(metadata);
  current = rank([30, 10]);
  previous = rank([10, 10]);
  vi.stubGlobal("fetch", request);
  request.mockImplementation(async (input) => {
    const url = new URL(String(input));
    if (url.pathname === "/v1/me/posts")
      return Response.json({ username: "writer", posts });
    if (url.pathname !== "/api/stats/writer/pages")
      throw new Error("Unexpected path");
    return Response.json(
      url.searchParams.get("endDate") === "2026-12-27" ? current : previous,
    );
  });
  vi.mocked(graphql).mockImplementation(async (_, variables) => ({
    data: Object.fromEntries(
      Object.entries(variables ?? {}).map(([alias, input]) => [
        alias,
        records.find((r) => r.id === (input as { id: string }).id) ?? null,
      ]),
    ),
    newConfig: null,
  }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("uses adjacent complete KST periods and only requests rankings", async () => {
  const r = await report();
  expect(r).toMatchObject({
    current: {
      start_date: "2026-11-28",
      end_date: "2026-12-27",
      total_views: 40,
    },
    previous: {
      start_date: "2026-10-29",
      end_date: "2026-11-27",
      total_views: 20,
    },
    change_views: 20,
    change_percent: 100,
  });
  expect(r.posts[0]).toMatchObject({
    url: "https://velog.io/@writer/post-0",
    current_views: 30,
    previous_views: 10,
    change_views: 20,
  });
  expect(r.notes.join(" ")).toContain("복원");
  expect(request).toHaveBeenCalledTimes(3);
  expect(graphql).toHaveBeenCalledTimes(1);
  expect(vi.mocked(graphql).mock.calls[0][2]).toBeNull();
  expect(vi.mocked(graphql).mock.calls[0][0]).not.toContain("body");
});
it("does not divide by zero", async () => {
  previous = rank([]);
  const r = await report({ days: 1 });
  expect(r.previous.start_date).toBe("2026-12-26");
  expect(r.change_percent).toBeNull();
  expect(r.posts[0]).toMatchObject({
    previous_views: 0,
    change_views: 30,
    change_percent: null,
  });
});
it("keeps missing ranks unknown when either page is truncated", async () => {
  previous = rank([100], 60);
  current = rank([30, 10], 55);
  const r = await report();
  expect(r.posts[1]).toMatchObject({
    previous_views: null,
    change_views: null,
    change_percent: null,
  });
  expect(r.posts[0].change_views).toBe(-70);
  expect(r.previous.truncated).toBe(true);
});
it("includes posts that fell out of the current ranking", async () => {
  current = rank([2]);
  previous = rank([10, 6]);
  expect((await report()).posts[1]).toMatchObject({
    change_views: -6,
    change_percent: -100,
  });
  current = rank([2], 55);
  expect((await report()).posts[1].current_views).toBeNull();
});
it("does not expose unverified, private, temporary or foreign posts", async () => {
  current = rank([6, 5, 4, 3, 2, 1]);
  previous = rank([]);
  records[0].is_private = true;
  records[1].is_temp = true;
  records[2].user.username = "someone";
  records[3].id = randomUUID();
  current.pages[4].path = "/@writer/old-address";
  const r = await report();
  expect(r.posts.map((p) => p.post_id)).toEqual([posts[5].postId]);
  expect(r.review_candidates).toHaveLength(1);
  expect(JSON.stringify(r)).not.toContain("old-address");
  expect(r.current.total_views).toBe(21);
});
it("uses the later of publication and update in KST and includes the threshold", async () => {
  records[0].updated_at = "2026-12-26T15:00:00Z";
  records[1].released_at = "2026-12-25T15:00:00Z";
  const r = await report({ min_age_days: 2 });
  expect(r.review_candidates).toHaveLength(1);
  expect(r.review_candidates[0]).toMatchObject({
    post_id: posts[1].postId,
    age_days: 2,
    url_slug: "post-1",
  });
});
it("limits candidates to three within the latest top ten without backfilling", async () => {
  current = rank(Array.from({ length: 12 }, (_, i) => 12 - i));
  expect((await report()).review_candidates.map((p) => p.post_id)).toEqual(
    posts.slice(0, 3).map((p) => p.postId),
  );
  for (const p of records.slice(0, 10)) p.updated_at = "2026-12-24T00:00:00Z";
  expect((await report()).review_candidates).toEqual([]);
});
it("preserves overall metrics if public metadata cannot be checked", async () => {
  vi.mocked(graphql).mockRejectedValueOnce(new Error("internal"));
  const r = await report();
  expect(r.posts).toEqual([]);
  expect(r.current.total_views).toBe(40);
  expect(r.notes.join(" ")).toContain("확인");
  expect(JSON.stringify(r)).not.toContain("internal");
});
it("keeps later batches within the top 50 and never promotes them into the top ten", async () => {
  current = rank(posts.map((_, i) => 51 - i));
  previous = rank([]);
  vi.mocked(graphql).mockRejectedValueOnce(new Error("batch failure"));
  const r = await report();
  expect(graphql).toHaveBeenCalledTimes(5);
  expect(r.current.truncated).toBe(true);
  expect(r.current.total_views).toBe(current.totalPageViews);
  expect(r.posts.map((p) => p.post_id)).toEqual(
    posts.slice(10, 50).map((p) => p.postId),
  );
  expect(r.review_candidates).toEqual([]);
});
it("returns no candidates and skips metadata when there are no views", async () => {
  previous = rank([]);
  current = rank([]);
  expect((await report()).review_candidates).toEqual([]);
  expect(graphql).not.toHaveBeenCalled();
});
it.each([
  { days: 0 },
  { days: 91 },
  { days: 1.2 },
  { min_age_days: 0 },
  { username: "other" },
])("rejects invalid or out of scope input %j", (args) => {
  expect(tools.performanceInput.safeParse(args).success).toBe(false);
});
