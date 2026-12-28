import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as tools from "../tools/index.js";
import { getCurrentUsername } from "../utils/auth-helpers.js";

const request = vi.fn<typeof fetch>();
const config = { access_token: randomUUID(), refresh_token: randomUUID() };
function respond(value: unknown, status = 200) {
  request.mockResolvedValueOnce(
    new Response(value === undefined ? null : JSON.stringify(value), {
      status,
    }),
  );
}
function gql(data: unknown) {
  respond({ data });
}
function viewer() {
  gql({ currentUser: { username: "me" } });
}
function body(index = 0) {
  return JSON.parse(String(request.mock.calls[index][1]?.body));
}
beforeEach(() => {
  vi.stubGlobal("fetch", request);
  vi.spyOn(fs, "existsSync").mockReturnValue(true);
  vi.spyOn(fs, "readFileSync").mockReturnValue(JSON.stringify(config));
  vi.spyOn(fs, "writeFileSync").mockImplementation(() => {});
  vi.spyOn(fs, "chmodSync").mockImplementation(() => {});
});
afterEach(() => {
  request.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("uses the v3 currentUser operation", async () => {
  viewer();
  expect(await getCurrentUsername()).toBe("me");
  expect(request.mock.calls[0][0]).toBe("https://v3.velog.io/graphql");
  expect(body().operationName).toBe("CurrentUser");
});
it("handles rotated cookie pairs", async () => {
  const access_token = randomUUID(),
    refresh_token = randomUUID();
  const headers = new Headers();
  for (const [name, value] of Object.entries({ access_token, refresh_token }))
    headers.append("set-cookie", `${name}=${value}; Path=/; HttpOnly`);
  request.mockResolvedValueOnce(
    new Response(
      JSON.stringify({ data: { currentUser: { username: "me" } } }),
      { headers },
    ),
  );
  await getCurrentUsername();
  const saved = JSON.parse(
    String(vi.mocked(fs.writeFileSync).mock.calls[0][1]),
  );
  expect(
    saved.access_token === access_token &&
      saved.refresh_token === refresh_token,
  ).toBe(true);
});
it("reports expired authentication", async () => {
  respond(undefined, 401);
  await expect(getCurrentUsername()).rejects.toThrow(/만료/);
});
it("reports an empty successful response", async () => {
  respond(undefined);
  await expect(getCurrentUsername()).rejects.toThrow(/응답/);
});
it("does not return upstream error text", async () => {
  respond({ errors: [{ message: "internal details" }] });
  await expect(getCurrentUsername()).rejects.toThrow(/요청/);
});
it.each([
  200, 410, 500,
])("rejects unexpected delete status %i", async (status) => {
  respond({ code: "GONE" }, status);
  await expect(tools.deletePost({ post_id: "p" })).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
});
it("deletes only via REST 204", async () => {
  respond(undefined, 204);
  expect(await tools.deletePost({ post_id: "p" })).toEqual({
    success: true,
    post_id: "p",
  });
  expect(request.mock.calls[0][0]).toBe("https://v3.velog.io/api/posts/v3/p");
  expect(request.mock.calls[0][1]?.method).toBe("DELETE");
});
it("refuses traversal before sending a cookie", async () => {
  await expect(tools.deletePost({ post_id: ".." })).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});
const post = {
  id: "p",
  title: "제목",
  body: "본문",
  tags: ["ts"],
  is_private: true,
  is_temp: false,
  url_slug: "slug",
  thumbnail: null,
  short_description: "소개",
  released_at: "date",
  views: 5,
  series: null,
  user: { username: "me" },
  is_markdown: true,
};
it("reads public posts without credentials and preserves cursor and tag", async () => {
  vi.mocked(fs.existsSync).mockReturnValue(false);
  gql({ posts: [post] });
  const input = { username: "me", limit: 1, tag: "ts", cursor: "c" };
  expect((await tools.listPosts(input)).next_cursor).toBe("p");
  expect(body().variables).toEqual({ input });
  expect(body().query).toContain("posts(input: $input)");
  expect(request.mock.calls[0][1]?.headers).not.toHaveProperty("Cookie");
});
it("only lists verified public posts for topic ideas, without sending cookies", async () => {
  const input = { public_only: true, limit: 5 };
  viewer();
  const visible = { ...post, id: "visible", is_private: false };
  gql({
    posts: [
      post,
      { ...visible, id: "temporary", is_temp: true },
      { ...visible, id: "unknown", is_temp: null },
      visible,
      { ...post, id: "private" },
    ],
  });
  const result = await tools.listPosts(input);
  expect(result.posts.map((p) => p.post_id)).toEqual(["visible"]);
  expect(result.next_cursor).toBe("visible");
  expect(body(1).variables.input.username).toBe("me");
  expect(body(1).query).toContain("is_temp");
  expect(request.mock.calls[1][1]?.headers).not.toHaveProperty("Cookie");
  gql({ posts: [post] });
  await expect(
    tools.listPosts({
      ...input,
      username: "me",
      limit: 1,
      cursor: "visible",
    }),
  ).rejects.toThrow(/다음 페이지/);
  expect(body(2).variables.input.cursor).toBe("visible");
});
it("looks up post by slug", async () => {
  gql({ post });
  expect(
    (await tools.getPost({ username: "me", url_slug: "slug" })).views,
  ).toBe(5);
  expect(body().variables.input).toEqual({ username: "me", url_slug: "slug" });
});
it("only returns public bodies for a review, even with credentials", async () => {
  const params = { username: "me", url_slug: "slug", public_only: true };
  gql({ post });
  await expect(tools.getPost(params)).rejects.toThrow(/공개/);
  gql({ post: { ...post, is_private: false, is_temp: true } });
  await expect(tools.getPost(params)).rejects.toThrow(/공개/);
  gql({ post: { ...post, is_private: false } });
  expect((await tools.getPost(params)).body).toBe(post.body);
  for (const [, options] of request.mock.calls)
    expect(options?.headers).not.toHaveProperty("Cookie");
});
it("keeps valid public results when a sibling fails without relaxing other queries", async () => {
  const id = randomUUID();
  const path = "/@me/slug";
  const paths = [path, "/@me/other"];
  respond({
    username: "me",
    posts: paths.map((path, i) => ({
      postId: i ? randomUUID() : id,
      title: "글",
      path,
    })),
  });
  for (let i = 0; i < 2; i++)
    respond({
      pages: paths.map((path) => ({ path, pageViews: 1 })),
      totalRows: 2,
      totalPageViews: 2,
    });
  const errors = [{ path: ["p1"], message: "internal" }];
  respond({
    data: {
      p0: {
        ...post,
        id,
        is_private: false,
        released_at: "2020-01-01T00:00:00Z",
        updated_at: null,
      },
      p1: null,
    },
    errors,
  });
  const result = await tools.performanceReport(
    tools.performanceInput.parse({}),
  );
  expect(result.review_candidates.map((p) => p.post_id)).toEqual([id]);
  expect(JSON.stringify(result)).not.toContain("internal");
  respond({ data: { currentUser: { username: "me" } }, errors });
  await expect(getCurrentUsername()).rejects.toThrow(/요청/);
});
it("handles a deleted parent with replies", async () => {
  gql({
    post: {
      comments: [
        {
          id: "c",
          user: null,
          text: null,
          created_at: "date",
          replies: [
            {
              id: "r",
              text: "ok",
              created_at: "date",
              user: { username: "me" },
            },
          ],
        },
      ],
    },
  });
  const { comments } = await tools.getComments({
    username: "me",
    url_slug: "slug",
  });
  expect(comments[0].replies[0].text).toBe("ok");
  expect(comments[0].username).toBe("");
});
it("sends search pagination and keyword", async () => {
  gql({ searchPosts: { count: 1, posts: [post] } });
  expect((await tools.searchPosts({ keyword: "hi" })).count).toBe(1);
  expect(body().variables.input).toMatchObject({
    keyword: "hi",
    offset: 0,
    limit: 20,
  });
});
it("reads personal tags, saves, and reading list using v3 inputs", async () => {
  viewer();
  gql({ userTags: { tags: [], posts_count: 1 } });
  viewer();
  gql({ posts: [post] });
  gql({ readingList: [post] });
  expect((await tools.listTags()).total_posts).toBe(1);
  expect(body(1).variables.input).toEqual({ username: "me" });
  expect((await tools.listTempPosts()).posts[0].post_id).toBe("p");
  expect(body(3).variables.input).toMatchObject({
    temp_only: true,
    username: "me",
  });
  expect((await tools.getReadingList({ type: "LIKED" })).count).toBe(1);
  expect(body(4).variables.input.type).toBe("LIKED");
});
const page = Array.from({ length: 20 }, (_, i) => ({ id: String(i) }));
it("counts unread notifications without marking them", async () => {
  respond(page);
  respond([{ id: "last" }]);
  expect(
    (await tools.getNotifications({ mark_as_read: true })).unread_count,
  ).toBe(21);
  expect(String(request.mock.calls[1][0])).toContain("cursor=19");
  expect(String(request.mock.calls[0][0])).toContain("is_read=false");
  expect(request.mock.calls.every(([, opts]) => opts?.method === "GET")).toBe(
    true,
  );
});
it("rejects duplicate page cursors", async () => {
  respond(page);
  respond(page);
  await expect(tools.getNotifications({})).rejects.toThrow(/페이지/);
});
it("uses v3 RSS with a timeout", async () => {
  request.mockResolvedValueOnce(new Response("<rss/>"));
  await tools.getRss({ username: "me" });
  expect(request.mock.calls[0][0]).toBe("https://v3.velog.io/rss/@me");
  expect(request.mock.calls[0][1]?.signal).toBeDefined();
});
it("reports total tag lookup failure in both analyses", async () => {
  for (const run of [
    () => tools.getTrendReport({}),
    () => tools.topicResearch({ compare_with_my_posts: false }),
  ]) {
    respond([{ user: { username: "me" }, urlSlug: "slug" }]);
    respond(undefined, 500);
    await expect(run()).rejects.toThrow(/태그/);
  }
});
const series = {
  id: "s",
  name: "기록",
  url_slug: "notes",
  posts_count: 2,
  description: null,
};
const params = { series_id: "s", post_id: "p" };
it("publishes with nullable fields and marks a draft only after success", async () => {
  const { draft_id } = tools.createDraft({ title: "title", body: "body" });
  gql({ writePost: { id: "p" } });
  await expect(tools.publishPost({ draft_id })).rejects.toThrow();
  expect(tools.getDraft(draft_id).title).toBe("title");
  gql({ writePost: { ...post, is_private: false } });
  expect((await tools.publishPost({ draft_id })).post_id).toBe("p");
  expect(body(1).variables.input).toMatchObject({
    token: null,
    series_id: null,
    thumbnail: null,
    is_private: false,
  });
  expect(() => tools.getDraft(draft_id)).toThrow(/발행/);
});
it("edits only the supplied fields and preserves draft status", async () => {
  viewer();
  gql({ post: { ...post, is_temp: true, series } });
  gql({ editPost: { ...post, series, is_temp: true } });
  await tools.updatePost({ url_slug: "slug", title: "new" });
  expect(body(2).variables.input).toMatchObject({
    title: "new",
    body: "본문",
    series_id: "s",
    is_private: true,
    is_temp: true,
    thumbnail: null,
    token: null,
  });
});
it("allows explicit visibility change and series removal", async () => {
  viewer();
  gql({ post: { ...post, series } });
  gql({ editPost: { ...post, is_private: false } });
  await tools.updatePost({
    url_slug: "slug",
    is_private: false,
    series_id: null,
  });
  expect(body(2).variables.input).toMatchObject({
    is_private: false,
    series_id: null,
  });
});
it("does not edit a partial post", async () => {
  viewer();
  gql({ post: { id: "p", user: post.user } });
  await expect(
    tools.updatePost({ url_slug: "slug", title: "new" }),
  ).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(2);
});
it("sends postId when toggling likes", async () => {
  gql({ likePost: { id: "p", likes: 1, is_liked: true } });
  gql({ unlikePost: { id: "p", likes: 0, is_liked: false } });
  expect((await tools.likePost(params)).likes).toBe(1);
  expect((await tools.unlikePost(params)).likes).toBe(0);
  for (const i of [0, 1])
    expect(body(i).variables.input).toEqual({ postId: "p" });
});
it("creates, edits and deletes a reply through REST", async () => {
  const comment = { id: "c", text: "hi", created_at: "date" };
  viewer();
  gql({ post });
  respond(comment);
  respond({ ...comment, text: "bye" });
  respond(undefined, 204);
  expect(
    (
      await tools.writeComment({
        url_slug: "slug",
        text: "hi",
        comment_id: "parent",
      })
    ).comment_id,
  ).toBe("c");
  expect(body(2)).toEqual({ post_id: "p", text: "hi", comment_id: "parent" });
  expect(
    (await tools.updateComment({ comment_id: "c", text: "bye" })).text,
  ).toBe("bye");
  expect((await tools.deleteComment({ comment_id: "c" })).success).toBe(true);
  expect(
    request.mock.calls.slice(2).map(([url, opts]) => [url, opts?.method]),
  ).toEqual([
    ["https://v3.velog.io/api/comments/v3", "POST"],
    ["https://v3.velog.io/api/comments/v3/c", "PATCH"],
    ["https://v3.velog.io/api/comments/v3/c", "DELETE"],
  ]);
});
it("requires 204 to acknowledge comment and series deletion", async () => {
  respond({});
  respond({});
  await expect(tools.deleteComment({ comment_id: "c" })).rejects.toThrow();
  await expect(tools.deleteSeries(params)).rejects.toThrow();
});
it("lists and creates series", async () => {
  viewer();
  respond([series]);
  viewer();
  respond(series, 201);
  expect((await tools.listSeries()).series[0].series_id).toBe("s");
  expect(
    (await tools.createSeries({ name: "기록", url_slug: "notes" })).url,
  ).toBe("https://velog.io/@me/series/notes");
  expect(body(3)).toEqual({ name: "기록", url_slug: "notes" });
});
it("preserves the complete series membership order when renaming", async () => {
  const series_posts = [
    { id: "a", index: 0 },
    { id: "b", index: 1 },
  ];
  viewer();
  respond([series]);
  gql({ series: { ...series, series_posts, user: post.user } });
  respond({ ...series, name: "new", series_posts });
  expect(
    (await tools.updateSeries({ series_id: "s", name: "new" })).url_slug,
  ).toBe("notes");
  expect(body(3)).toEqual({ name: "new", series_order: ["a", "b"] });
});
it("does not partially rename a series when changing its slug", async () => {
  viewer();
  respond([series]);
  await expect(
    tools.updateSeries({ series_id: "s", name: "new", url_slug: "other" }),
  ).rejects.toThrow(/slug/);
  expect(request).toHaveBeenCalledTimes(2);
});
it("adds an owned post by editing only series_id", async () => {
  viewer();
  respond([series]);
  gql({ post });
  gql({ editPost: { ...post, series } });
  expect(await tools.appendToSeries(params)).toEqual({
    ...params,
    success: true,
  });
  expect(body(2).variables.input).toEqual({ id: "p" });
  expect(body(3).variables.input).toMatchObject({
    id: "p",
    series_id: "s",
    is_private: true,
    body: "본문",
  });
});
it.each([
  { user: { username: "other" } },
  { series: { id: "other" } },
])("refuses to move unrelated posts", async (override) => {
  viewer();
  respond([series]);
  gql({ post: { ...post, ...override } });
  await expect(tools.appendToSeries(params)).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(3);
});

it("runs health checks in read-only mode by default", async () => {
  const { checkHealth } = await import("../health.js");
  viewer();
  gql({ posts: [] });
  respond([]);
  await checkHealth();
  expect(request).toHaveBeenCalledTimes(3);
  expect(body(0).operationName).toBe("CurrentUser");
  expect(body(1).operationName).toBe("GetPosts");
  expect(String(request.mock.calls[2][0])).toContain("cache.velcdn.com");
});
it("only deletes a newly created private temp post in write mode", async () => {
  const { checkHealth } = await import("../health.js");
  viewer();
  gql({ posts: [] });
  respond([]);
  gql({ writePost: { id: "new", is_temp: true, is_private: true } });
  respond(undefined, 204);
  await checkHealth(true);
  expect(body(3).variables.input).toMatchObject({
    is_temp: true,
    is_private: true,
  });
  expect(request.mock.calls[4][0]).toBe("https://v3.velog.io/api/posts/v3/new");
});
it("keeps the raw series cursor across incomplete and overlapping rows", async () => {
  viewer();
  const rows = page.map(({ id }) => ({ ...series, id }));
  respond([
    ...rows.slice(0, 18),
    { ...rows[18], url_slug: null },
    { ...rows[19], name: null },
  ]);
  respond([rows[17], series]);
  const result = await tools.listSeries();
  expect(result.series).toHaveLength(19);
  expect(String(request.mock.calls[2][0])).toContain("cursor=19");
});
it("rejects malformed config without echoing its contents", async () => {
  vi.mocked(fs.readFileSync).mockReturnValue("{");
  await expect(getCurrentUsername()).rejects.toThrow(/설정 파일/);
  expect(request).not.toHaveBeenCalled();
});
it("rejects a missing reading list rather than treating it as empty", async () => {
  gql({});
  await expect(tools.getReadingList({})).rejects.toThrow(/응답/);
});
it("does not rename a partial series", async () => {
  viewer();
  respond([series]);
  gql({ series: { ...series, user: post.user, series_posts: [{ id: "m" }] } });
  await expect(
    tools.updateSeries({ series_id: "s", name: "new" }),
  ).rejects.toThrow(/구성/);
  expect(request).toHaveBeenCalledTimes(3);
});
it("refuses to delete an unexpected health-check result", async () => {
  const { checkHealth } = await import("../health.js");
  viewer();
  gql({ posts: [] });
  respond([]);
  gql({ writePost: { id: "new", is_temp: false, is_private: true } });
  await expect(checkHealth(true)).rejects.toThrow(/임시저장/);
  expect(request).toHaveBeenCalledTimes(4);
});
it("retains the draft when the server returns unexpected visibility", async () => {
  const draft = tools.createDraft({
    title: "title",
    body: "body",
    is_private: true,
  });
  gql({ writePost: { ...post, is_private: false } });
  await expect(tools.publishPost(draft)).rejects.toThrow(/공개/);
  expect(tools.getDraft(draft.draft_id)).toEqual(draft);
});
it("does not claim success when editing changed the temporary state", async () => {
  viewer();
  gql({ post });
  gql({ editPost: { ...post, is_temp: true } });
  await expect(
    tools.updatePost({ url_slug: "slug", title: "new" }),
  ).rejects.toThrow(/수정/);
});
it("returns the saved comment ID even if REST omits creation metadata", async () => {
  viewer();
  gql({ post });
  respond({ id: "c" });
  respond({ id: "c", text: "new" });
  expect(await tools.writeComment({ url_slug: "slug", text: "hi" })).toEqual({
    comment_id: "c",
    text: "hi",
    created_at: "",
  });
  expect(await tools.updateComment({ comment_id: "c", text: "new" })).toEqual({
    comment_id: "c",
    text: "new",
    created_at: "",
  });
});
it("distinguishes request limits from a challenge", async () => {
  respond({ code: "RATE_LIMITED" }, 429);
  await expect(getCurrentUsername()).rejects.toThrow(/429/);
  respond({ errors: [{ extensions: { code: "CHALLENGE_REQUIRED" } }] }, 403);
  await expect(getCurrentUsername()).rejects.toThrow(/접속 인증/);
});
