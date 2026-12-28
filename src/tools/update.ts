import { z } from "zod";
import { graphql } from "../auth.js";
import { getCurrentUsername } from "../utils/auth-helpers.js";

const READ_FOR_EDIT = `query ReadPostForEdit($input: ReadPostInput!) {
  post(input: $input) {
    id title body tags is_markdown is_private is_temp
    url_slug thumbnail short_description
    series { id }
    user { username }
  }
}`;
const EDIT_POST = `mutation EditPost($input: EditPostInput!) {
  editPost(input: $input) {
    id url_slug is_private is_temp
    user { username }
    series { id }
  }
}`;

const editable = z.object({
  id: z.string().min(1),
  title: z.string(),
  body: z.string(),
  tags: z.array(z.string()),
  is_markdown: z.boolean(),
  is_private: z.boolean(),
  is_temp: z.boolean(),
  url_slug: z.string().min(1),
  thumbnail: z.string().nullable(),
  short_description: z.string().nullable(),
  series: z.object({ id: z.string().min(1) }).nullable(),
  user: z.object({ username: z.string() }),
});

type Changes = {
  title?: string;
  body?: string;
  tags?: string[];
  is_private?: boolean;
  short_description?: string;
  thumbnail?: string | null;
  series_id?: string | null;
};

async function editOwnedPost(
  username: string,
  target: { id: string } | { url_slug: string },
  changes: Changes,
) {
  const input = "id" in target ? target : { username, ...target };
  const { data } = await graphql<{ post: unknown }>(READ_FOR_EDIT, { input });
  const parsed = editable.safeParse(data.post);
  if (!parsed.success || parsed.data.user.username !== username)
    throw new Error("수정할 본인 글의 정보를 확인할 수 없습니다.");
  const current = parsed.data;
  if ("id" in target) {
    if (current.id !== target.id)
      throw new Error("대상 글이 일치하지 않습니다.");
    if (current.series) {
      if (current.series.id === changes.series_id) return current;
      throw new Error("이미 다른 시리즈에 속한 글입니다.");
    }
  } else if (current.url_slug !== target.url_slug)
    throw new Error("대상 글이 일치하지 않습니다.");
  const series_id =
    changes.series_id === undefined
      ? (current.series?.id ?? null)
      : changes.series_id;
  const result = await graphql<{
    editPost: {
      id: string;
      url_slug: string;
      is_private: boolean;
      is_temp: boolean;
      user: { username: string };
      series: { id: string } | null;
    } | null;
  }>(EDIT_POST, {
    input: {
      id: current.id,
      title: changes.title ?? current.title,
      body: changes.body ?? current.body,
      tags: changes.tags ?? current.tags,
      is_markdown: current.is_markdown,
      is_temp: current.is_temp,
      is_private: changes.is_private ?? current.is_private,
      url_slug: current.url_slug,
      thumbnail:
        changes.thumbnail === undefined ? current.thumbnail : changes.thumbnail,
      meta: {
        short_description:
          changes.short_description ?? current.short_description ?? "",
      },
      series_id,
      token: null,
    },
  });
  const saved = result.data.editPost;
  if (
    saved?.id !== current.id ||
    saved.is_private !== (changes.is_private ?? current.is_private) ||
    saved.is_temp !== current.is_temp ||
    !saved.url_slug ||
    saved.user?.username !== username ||
    (saved.series?.id ?? null) !== series_id
  )
    throw new Error(
      "수정 결과를 확인할 수 없습니다. 내 글과 공개 범위를 확인하세요.",
    );
  return saved;
}

export async function updatePost(params: Changes & { url_slug: string }) {
  const username = await getCurrentUsername();
  const saved = await editOwnedPost(
    username,
    { url_slug: params.url_slug },
    params,
  );
  return {
    post_id: saved.id,
    url_slug: saved.url_slug,
    url: `https://velog.io/@${username}/${saved.url_slug}`,
  };
}

export async function assignSeries(
  username: string,
  id: string,
  series_id: string,
) {
  await editOwnedPost(username, { id }, { series_id });
}
