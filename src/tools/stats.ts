import { z } from "zod";
import { CURRENT_USER, graphql, loadConfig } from "../auth.js";
import { ERR_TOKEN_EXPIRED, ERR_VELOG_NETWORK } from "../constants/errors.js";
import { trendText } from "../stats-chart.js";

const DAY_MS = 86400000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const nowKst = () => Date.now() + 9 * 3600000;
export const todayKst = () => isoDay(nowKst());
export const BREAKDOWN_START = "2026-12-21";

export const statsInput = z
  .object({
    post_id: z.string().uuid().optional(),
    days: z.number().int().min(1).max(731).optional(),
    start_date: z.string().date().optional(),
    end_date: z.string().date().optional(),
    interval: z.enum(["day", "hour"]).optional(),
    offset: z.number().int().min(0).safe().optional(),
  })
  .strict()
  .refine(
    (p) => !p.post_id || p.offset === undefined,
    "인기 글 offset은 블로그 전체 통계에만 사용할 수 있습니다.",
  )
  .refine(
    (p) =>
      (p.start_date === undefined && p.end_date === undefined) ||
      (p.days === undefined && !!p.start_date && !!p.end_date),
    "days 또는 start_date와 end_date 한 쌍을 지정하세요.",
  )
  .transform(
    ({ days, start_date, end_date, interval = "day", post_id, offset = 0 }) => {
      const today = todayKst();
      return {
        start_date:
          start_date ?? isoDay(Date.parse(today) - ((days ?? 7) - 1) * DAY_MS),
        end_date: end_date ?? today,
        interval,
        post_id: post_id?.toLowerCase(),
        offset,
      };
    },
  )
  .refine(
    (p) => p.start_date <= p.end_date && p.end_date <= todayKst(),
    "한국 시간 기준 오늘까지 시작일과 종료일을 순서대로 지정하세요.",
  )
  .refine(
    (p) =>
      Date.parse(p.end_date) - Date.parse(p.start_date) <
      (p.interval === "hour" ? 30 : 731) * DAY_MS,
    "일별 최대 731일, 시간별 최대 30일까지 조회할 수 있습니다.",
  );

const views = z.number().int().nonnegative();
const ownerSchema = z.object({
  username: z
    .string()
    .min(1)
    .refine((name) => name !== "." && name !== ".."),
  posts: z.array(
    z.object({
      postId: z.string().uuid(),
      path: z.string(),
      title: z.string(),
    }),
  ),
});
const rankingSchema = z.object({
  pages: z.array(z.object({ path: z.string(), pageViews: views })),
  totalRows: views,
  totalPageViews: views,
});
const sourcesSchema = z.array(
  z.object({ source: z.string(), pageViews: views }),
);
const devicesSchema = z.array(
  z.object({
    device: z.enum(["desktop", "mobile", "tablet", "unknown"]),
    pageViews: views,
  }),
);
const daily = z.object({ date: z.string().regex(/^\d{8}$/), pageViews: views });
const hourly = daily.extend({
  date: z.string().regex(/^\d{8}([01]\d|2[0-3])$/),
});
const dailySchema = z.object({
  daily: z.array(daily).nonempty(),
  totalPageViews: views,
});
const hourlySchema = z.object({
  hourly: z.array(hourly).nonempty(),
  totalPageViews: views,
});

class SessionExpired extends Error {}

async function read<T>(
  token: string,
  path: string,
  schema: z.ZodType<T>,
): Promise<T> {
  const response = await fetch(`https://analytics.velog.io${path}`, {
    method: "GET",
    redirect: "error",
    headers: { Accept: "application/json", Cookie: `access_token=${token}` },
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw new Error(ERR_VELOG_NETWORK);
  });
  if (response.status === 401) throw new SessionExpired(ERR_TOKEN_EXPIRED);
  if (!response.ok)
    throw new Error(
      `Velog 통계 조회에 실패했습니다 (HTTP ${response.status}).`,
    );
  const result = schema.safeParse(await response.json().catch(() => null));
  if (!result.success)
    throw new Error("Velog 통계 응답 형식을 확인할 수 없습니다.");
  return result.data;
}

async function readOwner() {
  const config = loadConfig();
  let token = config.access_token;
  try {
    return { token, owner: await read(token, "/v1/me/posts", ownerSchema) };
  } catch (error) {
    if (!(error instanceof SessionExpired)) throw error;
    // 갱신 쿠키는 기존 v3 클라이언트에서만 사용한다.
    const { data, newConfig } = await graphql<{
      currentUser: { username: string } | null;
    }>(CURRENT_USER, {}, config);
    if (
      !data.currentUser?.username ||
      !newConfig ||
      newConfig.access_token === token
    )
      throw error;
    token = newConfig.access_token;
    const owner = await read(token, "/v1/me/posts", ownerSchema);
    if (owner.username !== data.currentUser.username) throw error;
    return { token, owner };
  }
}

type Owner = z.infer<typeof ownerSchema>;
function popularPosts(
  data: z.infer<typeof rankingSchema>,
  owner: Owner,
  offset: number,
) {
  const byPath = new Map(owner.posts.map((p) => [p.path, p]));
  const next = offset + data.pages.length;
  return {
    popular_posts: data.pages.map(({ path, pageViews }) => {
      const post = byPath.get(path);
      return {
        path,
        title: post?.title ?? null,
        post_id: post?.postId ?? null,
        views: pageViews,
        share_percent: data.totalPageViews
          ? Math.round((pageViews * 1000) / data.totalPageViews) / 10
          : 0,
      };
    }),
    total_rows: data.totalRows,
    next_offset: data.pages.length && next < data.totalRows ? next : null,
  };
}

// API는 조회가 없는 구간에도 0을 반환한다. 누락 구간을 임의로 0으로 채우지 않는다.
function orderedTrend(
  points: z.infer<typeof daily>[],
  start: string,
  end: string,
  interval: "day" | "hour",
  requestedAt: number,
) {
  const first = Date.parse(start);
  const step = interval === "hour" ? DAY_MS / 24 : DAY_MS;
  const last = Date.parse(end) + DAY_MS - 1;
  // 집계 요청 도중 정각이 지나면 직전 시간과 현재 시간까지의 응답 모두 유효하다.
  const countAt = (time: number) =>
    Math.floor((Math.min(time, last) - first) / step) + 1;
  if (points.length < countAt(requestedAt) || points.length > countAt(nowKst()))
    throw new Error("Velog 통계 응답의 집계 구간이 누락되거나 초과되었습니다.");
  return points
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ date, pageViews }, index) => {
      const stamp = new Date(first + step * index)
        .toISOString()
        .slice(0, interval === "day" ? 10 : 13)
        .replace(/[-T]/g, "");
      if (stamp !== date)
        throw new Error(
          "Velog 통계 응답의 날짜가 요청 기간과 일치하지 않습니다.",
        );
      return { date, views: pageViews };
    });
}

export async function getStats({
  post_id,
  start_date,
  end_date,
  interval,
  offset,
}: z.infer<typeof statsInput>) {
  const { token, owner } = await readOwner();
  const post = post_id
    ? owner.posts.find((p) => p.postId.toLowerCase() === post_id)
    : undefined;
  if (post_id && !post)
    throw new Error("통계를 조회할 본인 게시글을 찾을 수 없습니다.");
  const base = `/api/stats/${encodeURIComponent(owner.username)}`;
  const range = {
    startDate: start_date,
    endDate: end_date,
    includeBackfill: "true",
  };
  const query = new URLSearchParams({ ...range, interval });
  if (post) query.set("postId", post.postId);
  const trendPath = `${base}${post ? "/page" : ""}?${query}`;
  const ranking = new URLSearchParams({ ...range, offset: String(offset) });
  const requestedAt = nowKst();
  const [stats, sources, devices, pages] = await Promise.all([
    interval === "day"
      ? read(token, trendPath, dailySchema)
      : read(token, trendPath, hourlySchema),
    read(token, `${base}/referrers?${query}`, sourcesSchema),
    read(token, `${base}/devices?${query}`, devicesSchema),
    post ? null : read(token, `${base}/pages?${ranking}`, rankingSchema),
  ]);
  const points = "daily" in stats ? stats.daily : stats.hourly;
  const notes: string[] = [];
  const ongoing = end_date === todayKst();
  if (ongoing) notes.push("오늘은 현재 시각까지의 집계입니다.");
  if (start_date < BREAKDOWN_START)
    notes.push(
      "2026-12-21 이전 조회수는 과거 데이터 복원분을 포함하며 유입 경로와 기기는 알 수 없습니다.",
    );
  const summary = {
    start_date,
    end_date,
    interval,
    total_views: stats.totalPageViews,
    trend: orderedTrend(points, start_date, end_date, interval, requestedAt),
  };
  return {
    trend_text: trendText(summary) + (ongoing ? " · 오늘 집계 중" : ""),
    ...summary,
    timezone: "Asia/Seoul",
    ...(post
      ? { post: { post_id: post.postId, title: post.title, path: post.path } }
      : {}),
    referrers: sources.map(({ source, pageViews }) => ({
      source,
      views: pageViews,
    })),
    devices: devices.map(({ device, pageViews }) => ({
      device,
      views: pageViews,
    })),
    ...(pages ? popularPosts(pages, owner, offset) : {}),
    notes,
  };
}

interface Period {
  start_date: string;
  end_date: string;
}

async function readRanking(token: string, base: string, period: Period) {
  const query = new URLSearchParams({
    startDate: period.start_date,
    endDate: period.end_date,
    includeBackfill: "true",
    offset: "0",
  });
  const data = await read(token, `${base}/pages?${query}`, rankingSchema);
  const rows = data.pages
    .sort((a, b) => b.pageViews - a.pageViews)
    .slice(0, 50);
  return {
    ...period,
    total_views: data.totalPageViews,
    truncated: data.totalRows > rows.length,
    rows,
  };
}

// 두 기간의 비교에는 일별 추이와 유입·기기 요청이 필요 없다.
export async function getReportRankings(days: number) {
  const today = todayKst();
  const dayBefore = (n: number) => isoDay(Date.parse(today) - n * DAY_MS);
  const { token, owner } = await readOwner();
  const base = `/api/stats/${encodeURIComponent(owner.username)}`;
  const period = (endDaysAgo: number) =>
    readRanking(token, base, {
      start_date: dayBefore(endDaysAgo + days - 1),
      end_date: dayBefore(endDaysAgo),
    });
  const [current, previous] = await Promise.all([period(1), period(days + 1)]);
  return { today, owner, current, previous };
}

export async function getMonthlyStats(current: Period, previous: Period) {
  const { token, owner } = await readOwner();
  const base = `/api/stats/${encodeURIComponent(owner.username)}`;
  const query = ({ start_date, end_date }: Period) =>
    new URLSearchParams({
      startDate: start_date,
      endDate: end_date,
      interval: "day",
      includeBackfill: "true",
    });
  const daily = async (period: Period) => {
    const data = await read(token, `${base}?${query(period)}`, dailySchema);
    const trend = orderedTrend(
      data.daily,
      period.start_date,
      period.end_date,
      "day",
      nowKst(),
    );
    if (trend.reduce((sum, p) => sum + p.views, 0) !== data.totalPageViews)
      throw new Error("월간 조회수와 일별 합계가 일치하지 않습니다.");
    return { total: data.totalPageViews, trend };
  };
  const breakdown =
    current.end_date < BREAKDOWN_START
      ? null
      : {
          start_date:
            current.start_date < BREAKDOWN_START
              ? BREAKDOWN_START
              : current.start_date,
          end_date: current.end_date,
        };
  // 일별 집계만 필수다. 부가 조회 실패는 빈 목록과 구분한다.
  const [recent, prior, ranking, priorRanking, sources, devices] =
    await Promise.all([
      daily(current),
      daily(previous),
      readRanking(token, base, current).catch(() => null),
      readRanking(token, base, previous).catch(() => null),
      breakdown
        ? read(
            token,
            `${base}/referrers?${query(breakdown)}`,
            sourcesSchema,
          ).catch(() => null)
        : null,
      breakdown
        ? read(
            token,
            `${base}/devices?${query(breakdown)}`,
            devicesSchema,
          ).catch(() => null)
        : null,
    ]);
  return {
    owner,
    recent,
    prior,
    ranking,
    priorRanking,
    breakdown,
    sources,
    devices,
  };
}
