import { z } from "zod";
import { graphql } from "../auth.js";
import { BREAKDOWN_START, getReportRankings } from "./stats.js";

export const performanceInput = z
  .object({
    days: z.number().int().min(1).max(90).default(30),
    min_age_days: z.number().int().positive().safe().default(180),
  })
  .strict();

const metadata = z.object({
  id: z.string().uuid(),
  title: z.string(),
  url_slug: z.string().min(1),
  user: z.object({ username: z.string() }),
  is_private: z.literal(false),
  is_temp: z.literal(false),
  released_at: z.string().nullable(),
  updated_at: z.string().nullable(),
});

export async function publicPosts(ids: string[], username: string) {
  const verified = new Map<string, z.infer<typeof metadata>>();
  let failures = 0;
  for (let start = 0; start < ids.length; start += 10) {
    const batch = ids.slice(start, start + 10);
    const aliases = batch.map((_, i) => `p${i}`);
    const inputs = aliases.map((key) => `$${key}: ReadPostInput!`).join(", ");
    const fields = aliases
      .map(
        (key) => `${key}: post(input: $${key}) {
    id title url_slug user { username } is_private is_temp released_at updated_at
  }`,
      )
      .join("\n");
    const variables = Object.fromEntries(
      aliases.map((key, i) => [key, { id: batch[i] }]),
    );
    // 쿠키를 보내지 않고 본문 없이 공개 여부만 검증한다.
    const result = await graphql<Record<string, unknown>>(
      `query PerformancePosts(${inputs}) { ${fields} }`,
      variables,
      null,
      { allowPartialData: true },
    ).catch(() => null);
    if (!result) {
      failures += batch.length;
      continue;
    }
    for (const key of aliases) {
      const item = metadata.safeParse(result.data[key]);
      if (
        !item.success ||
        item.data.user.username !== username ||
        item.data.id !== variables[key].id
      ) {
        failures++;
        continue;
      }
      verified.set(item.data.id, item.data);
    }
  }
  return { verified, failures };
}

function delta(current: number | null, previous: number | null) {
  const change_views =
    current === null || previous === null ? null : current - previous;
  return {
    change_views,
    change_percent:
      change_views === null || !previous
        ? null
        : Math.round((change_views * 1000) / previous) / 10,
  };
}

function ageDays(today: string, post: z.infer<typeof metadata>) {
  if (!post.released_at) return null;
  const last = Math.max(
    Date.parse(post.released_at),
    Date.parse(post.updated_at ?? post.released_at),
  );
  if (!Number.isFinite(last)) return null;
  const lastDay = new Date(last + 9 * 3600000).toISOString().slice(0, 10);
  return (Date.parse(today) - Date.parse(lastDay)) / 86400000;
}

export async function performanceReport({
  days,
  min_age_days,
}: z.infer<typeof performanceInput>) {
  const { owner, today, current, previous } = await getReportRankings(days);
  const { rows: recent, ...currentPeriod } = current;
  const { rows: prior, ...previousPeriod } = previous;
  const nowViews = new Map(recent.map((r) => [r.path, r.pageViews]));
  const oldViews = new Map(prior.map((r) => [r.path, r.pageViews]));
  const byPath = new Map(owner.posts.map((post) => [post.path, post.postId]));
  const paths = [...new Set([...nowViews.keys(), ...oldViews.keys()])];
  const ids = paths.flatMap((path) => byPath.get(path) ?? []);
  const { verified, failures } = await publicPosts(
    [...new Set(ids)],
    owner.username,
  );
  const notes = [
    "글별 수치는 경로 기준입니다. 주소를 변경하면 이전 주소의 조회수는 합산되지 않습니다.",
  ];
  if (previous.start_date < BREAKDOWN_START)
    notes.push(
      "2026-12-21 이전 기간은 과거 조회수 복원 상황에 따라 수치가 달라질 수 있습니다.",
    );
  if (current.truncated || previous.truncated)
    notes.push(
      "각 기간 상위 50개 경로만 비교합니다. 순위 밖의 조회수는 알 수 없어 null로 표시합니다.",
    );
  if (failures || paths.length > ids.length)
    notes.push(
      "경로나 공개 여부를 확인하지 못한 글은 글별 결과에서 제외했습니다.",
    );
  const top = new Set(recent.slice(0, 10).map((r) => r.path));
  const posts = paths.flatMap((path) => {
    const id = byPath.get(path);
    const post = id ? verified.get(id) : undefined;
    if (!post) return [];
    const current_views = nowViews.get(path) ?? (current.truncated ? null : 0);
    const previous_views =
      oldViews.get(path) ?? (previous.truncated ? null : 0);
    return [
      {
        post_id: post.id,
        title: post.title,
        url_slug: post.url_slug,
        url: `https://velog.io/@${encodeURIComponent(owner.username)}/${encodeURIComponent(post.url_slug)}`,
        current_views,
        previous_views,
        ...delta(current_views, previous_views),
        released_at: post.released_at,
        updated_at: post.updated_at,
        age_days: ageDays(today, post),
        path,
      },
    ];
  });
  const review_candidates = posts
    .filter(
      (p) =>
        top.has(p.path) &&
        p.current_views !== null &&
        p.current_views > 0 &&
        p.age_days !== null &&
        p.age_days >= min_age_days,
    )
    .slice(0, 3);
  return {
    timezone: "Asia/Seoul",
    days,
    min_age_days,
    current: currentPeriod,
    previous: previousPeriod,
    ...delta(current.total_views, previous.total_views),
    posts,
    review_candidates,
    notes,
  };
}
