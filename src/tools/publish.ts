import { graphql } from "../auth.js";
import { toSlug } from "../utils/slug.js";
import { getDraft, markPublished } from "./draft.js";

const WRITE_POST = `
  mutation WritePost($input: WritePostInput!) {
    writePost(input: $input) {
      id
      url_slug
      is_private
      is_temp
      user {
        username
      }
    }
  }
`;

export async function publishPost(params: {
  draft_id: string;
  is_private?: boolean;
}): Promise<{ post_id: string; url_slug: string; url: string }> {
  const draft = getDraft(params.draft_id);
  const is_private = params.is_private ?? draft.is_private;

  const { data } = await graphql<{
    writePost: {
      id: string;
      url_slug: string;
      is_private: boolean;
      is_temp: boolean;
      user: { username: string };
    } | null;
  }>(WRITE_POST, {
    input: {
      title: draft.title,
      body: draft.body,
      tags: draft.tags,
      is_markdown: true,
      is_temp: false,
      is_private,
      url_slug: toSlug(draft.title),
      thumbnail: draft.thumbnail ?? null,
      meta: { short_description: draft.short_description ?? "" },
      series_id: draft.series_id ?? null,
      token: null,
    },
  });

  if (
    !data.writePost?.id ||
    data.writePost.is_private !== is_private ||
    data.writePost.is_temp !== false ||
    !data.writePost.url_slug ||
    !data.writePost.user?.username
  ) {
    throw new Error(
      "발행 결과를 확인할 수 없습니다. 재시도 전에 내 글 목록과 공개 범위를 확인하세요.",
    );
  }

  const { id, url_slug, user } = data.writePost;
  const url = `https://velog.io/@${user.username}/${url_slug}`;
  markPublished(params.draft_id, url);
  return { post_id: id, url_slug, url };
}
