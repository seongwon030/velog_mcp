import { z } from "zod";
import { publicPosts } from "./performance-report.js";
import { BREAKDOWN_START, getMonthlyStats, todayKst } from "./stats.js";

function previousMonth(month: string) {
  return new Date(Date.parse(`${month}-01`) - 1).toISOString().slice(0, 7);
}

export const monthlyInput = z
  .object({
    month: z
      .string()
      .regex(/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/)
      .optional(),
  })
  .strict()
  .transform(({ month }) => ({
    month: month ?? previousMonth(todayKst().slice(0, 7)),
  }))
  .refine(
    ({ month }) => month < todayKst().slice(0, 7),
    "한국 시간 기준 종료된 달만 조회할 수 있습니다.",
  );

function period(month: string) {
  const start_date = `${month}-01`;
  const end = new Date(start_date);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return {
    start_date,
    end_date: end.toISOString().slice(0, 10),
    days: end.getUTCDate(),
  };
}

type Stats = Awaited<ReturnType<typeof getMonthlyStats>>;

function sumViews(rows: { pageViews: number }[]) {
  return rows.reduce((sum, row) => sum + row.pageViews, 0);
}

async function popularPosts(
  { owner, ranking, priorRanking, prior, recent }: Stats,
  notes: string[],
) {
  if (!ranking) {
    notes.push("대상 월의 인기 글 순위를 조회하지 못했습니다.");
    return null;
  }
  const completePrevious =
    priorRanking &&
    !priorRanking.truncated &&
    priorRanking.total_views === prior.total &&
    sumViews(priorRanking.rows) === prior.total;
  if (!priorRanking)
    notes.push("전월 순위를 조회하지 못해 글별 증감을 알 수 없습니다.");
  else if (!priorRanking.truncated && !completePrevious)
    notes.push(
      "전월 순위와 월 합계가 달라 순위에 없는 글의 조회수는 알 수 없습니다.",
    );
  if (
    ranking.total_views !== recent.total ||
    (!ranking.truncated && sumViews(ranking.rows) !== recent.total)
  )
    notes.push(
      "대상 월의 인기 글 집계와 월 합계가 달라 순위가 불완전할 수 있습니다.",
    );
  if (ranking.truncated || priorRanking?.truncated)
    notes.push(
      "각 달의 상위 50개 경로만 비교합니다. 순위 밖의 조회수는 알 수 없습니다.",
    );
  const byPath = new Map(owner.posts.map((p) => [p.path, p.postId]));
  const priorViews = new Map(
    priorRanking?.rows.map((r) => [r.path, r.pageViews]),
  );
  const rows = ranking.rows.filter((r) => r.pageViews > 0);
  const ids = rows.flatMap((r) => byPath.get(r.path) ?? []);
  const { verified, failures } = await publicPosts(
    [...new Set(ids)],
    owner.username,
  );
  if (failures || ids.length !== rows.length)
    notes.push(
      "현재 주소와 본인 공개 글 여부를 확인할 수 없는 글은 제외했습니다.",
    );
  if (recent.total && !verified.size) return null;
  const result = [];
  for (const { path, pageViews } of rows) {
    const id = byPath.get(path);
    const post = id && verified.get(id);
    if (!post) continue;
    const previous_views =
      priorViews.get(path) ?? (completePrevious ? 0 : null);
    result.push({
      post_id: post.id,
      title: post.title,
      url: `https://velog.io/@${encodeURIComponent(owner.username)}/${encodeURIComponent(post.url_slug)}`,
      current_views: pageViews,
      previous_views,
      change_views: previous_views === null ? null : pageViews - previous_views,
    });
    if (result.length === 5) break;
  }
  return result;
}

const dailyAverage = (views: number, days: number) =>
  Math.round((views * 100) / days) / 100;
const percent = (change: number, base: number) =>
  base === 0 ? null : Math.round((change * 1000) / base) / 10;

export async function monthlyReport({ month }: z.infer<typeof monthlyInput>) {
  const current = period(month);
  const previous = period(previousMonth(month));
  const stats = await getMonthlyStats(current, previous);
  const { recent, prior, breakdown, sources, devices } = stats;
  const notes = [
    "글별 조회수는 현재 주소 기준으로, 변경 전 주소의 조회수는 합산되지 않습니다.",
  ];
  if (previous.start_date < BREAKDOWN_START)
    notes.push(
      "2026-12-21 이전 조회수는 과거 데이터 복원에 따라 달라질 수 있습니다.",
    );
  if (!breakdown)
    notes.push("2026-12-21 이전 유입 경로와 기기 정보는 제공되지 않습니다.");
  else if (breakdown.start_date !== current.start_date)
    notes.push(
      `유입 경로와 기기는 ${breakdown.start_date}부터 ${breakdown.end_date}까지만 집계합니다.`,
    );

  const expectedViews = breakdown
    ? recent.trend
        .slice(Number(breakdown.start_date.slice(-2)) - 1)
        .reduce((sum, day) => sum + day.views, 0)
    : null;
  function breakdownRows<T extends { pageViews: number }>(
    rows: T[] | null,
    label: string,
  ) {
    if (!breakdown) return null;
    if (!rows) {
      notes.push(`${label} 조회에 실패했습니다.`);
      return null;
    }
    if (sumViews(rows) !== expectedViews) {
      notes.push(
        `${label} 집계가 해당 기간 조회수와 일치하지 않아 일부 자료가 빠졌을 수 있습니다.`,
      );
      if (!rows.length) return null;
    }
    return rows;
  }

  // 일평균끼리 먼저 빼면 반올림 경계에서 오차가 생기므로 정수로 통분한다.
  const scaledPrevious = prior.total * current.days;
  const scaledChange = recent.total * previous.days - scaledPrevious;
  const change_views = recent.total - prior.total;
  const peak = recent.trend.reduce((best, day) =>
    day.views > best.views ? day : best,
  );
  return {
    timezone: "Asia/Seoul",
    month,
    current: {
      ...current,
      total_views: recent.total,
      daily_average: dailyAverage(recent.total, current.days),
    },
    previous: {
      ...previous,
      total_views: prior.total,
      daily_average: dailyAverage(prior.total, previous.days),
    },
    change_views,
    change_percent: percent(change_views, prior.total),
    change_daily_average: dailyAverage(
      scaledChange,
      current.days * previous.days,
    ),
    change_daily_percent: percent(scaledChange, scaledPrevious),
    peak_day: peak.views
      ? { date: `${month}-${peak.date.slice(-2)}`, views: peak.views }
      : null,
    popular_posts: await popularPosts(stats, notes),
    breakdown_period: breakdown,
    referrers:
      breakdownRows(sources, "유입 경로")
        ?.sort((a, b) => b.pageViews - a.pageViews)
        .slice(0, 5)
        .map(({ source, pageViews }) => ({ source, views: pageViews })) ?? null,
    devices:
      breakdownRows(devices, "기기별 조회수")?.map(({ device, pageViews }) => ({
        device,
        views: pageViews,
      })) ?? null,
    notes,
  };
}
