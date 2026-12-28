import { graphql, listPages, pathId, remove, rest } from "../auth.js";
import { getCurrentUsername } from "../utils/auth-helpers.js";
import { toSlug } from "../utils/slug.js";
import { assignSeries } from "./update.js";

interface Series {
  id: string;
  name: string;
  url_slug: string;
  description: string | null;
  posts_count: number;
  thumbnail: string | null;
  updated_at: string;
}

function summary(username: string, item: Series) {
  if (!item.id || !item.name || !item.url_slug)
    throw new Error("시리즈 응답을 확인할 수 없습니다.");
  return {
    series_id: item.id,
    name: item.name,
    url_slug: item.url_slug,
    url: `https://velog.io/@${username}/series/${item.url_slug}`,
  };
}

async function mySeries(username: string) {
  return listPages<Series>("/api/series/v3", { username });
}

async function findSeries(id: string) {
  const username = await getCurrentUsername();
  const series = (await mySeries(username)).find((s) => s.id === id);
  if (!series?.url_slug) throw new Error("본인 시리즈를 찾을 수 없습니다.");
  return { username, series };
}

export async function listSeries() {
  const username = await getCurrentUsername();
  const rows = await mySeries(username);
  return {
    series: rows
      .filter((item) => item.name && item.url_slug)
      .map((item) => ({
        ...summary(username, item),
        description: item.description ?? null,
        posts_count: item.posts_count,
        thumbnail: item.thumbnail ?? null,
        updated_at: item.updated_at,
      })),
  };
}

export async function createSeries(params: {
  name: string;
  url_slug?: string;
  description?: string;
}) {
  if (params.description)
    throw new Error(
      "Velog v3에서 시리즈 설명 저장을 확인할 수 없습니다. 설명 없이 생성해주세요.",
    );
  const username = await getCurrentUsername();
  const result = await rest<Series>("/api/series/v3", "POST", {
    name: params.name,
    url_slug: params.url_slug ?? toSlug(params.name),
  });
  return {
    ...summary(username, result),
    description: result.description ?? null,
  };
}

export async function appendToSeries(params: {
  series_id: string;
  post_id: string;
}) {
  const { username } = await findSeries(params.series_id);
  await assignSeries(username, params.post_id, params.series_id);
  return {
    success: true,
    series_id: params.series_id,
    post_id: params.post_id,
  };
}

const SERIES_DETAIL = `query Series($input: GetSeriesInput!) {
 series(input: $input) { id user { username } series_posts { id index } }
}`;
type Member = { id: string; index: number };

export async function updateSeries(params: {
  series_id: string;
  name: string;
  url_slug?: string;
}) {
  const { username, series } = await findSeries(params.series_id);
  if (params.url_slug !== undefined && params.url_slug !== series.url_slug)
    throw new Error("Velog v3에서 시리즈 URL slug 변경을 지원하지 않습니다.");
  const { data } = await graphql<{
    series: {
      id: string;
      user: { username: string };
      series_posts: Member[];
    } | null;
  }>(SERIES_DETAIL, { input: { username, url_slug: series.url_slug } });
  const detail = data.series;
  if (
    detail?.id !== series.id ||
    detail.user?.username !== username ||
    !Array.isArray(detail.series_posts) ||
    detail.series_posts.length !== series.posts_count
  )
    throw new Error("시리즈 구성과 소유자를 확인할 수 없습니다.");
  // series_order에는 포스트 ID가 아니라 시리즈 멤버십 ID를 전달한다.
  const series_order = detail.series_posts.map((member) => member?.id);
  if (
    series_order.some((id) => !id) ||
    new Set(series_order).size !== series_order.length
  )
    throw new Error("시리즈 순서를 확인할 수 없습니다.");
  const result = await rest<Series & { series_posts: Member[] }>(
    `/api/series/v3/${pathId(series.id)}`,
    "PATCH",
    { name: params.name, series_order },
  );
  if (
    result.id !== series.id ||
    result.name !== params.name ||
    !Array.isArray(result.series_posts) ||
    result.series_posts.length !== series_order.length ||
    result.series_posts.some((m, i) => m.id !== series_order[i])
  )
    throw new Error("시리즈 변경 결과를 확인할 수 없습니다.");
  return summary(username, {
    ...result,
    url_slug: result.url_slug ?? series.url_slug,
  });
}

export async function deleteSeries(params: { series_id: string }) {
  await remove("series", params.series_id);
  return { success: true, series_id: params.series_id };
}
