import { graphql, optionalConfig } from "../auth.js";
import { getCurrentUsername } from "../utils/auth-helpers.js";

const GET_POSTS = `
  query GetPosts($input: GetPostsInput!) {
    posts(input: $input) {
      id
      title
      url_slug
      released_at
      is_private
      is_temp
    }
  }
`;

export async function listPosts(params: {
  limit?: number;
  cursor?: string;
  tag?: string;
  username?: string;
  public_only?: boolean;
}): Promise<{
  posts: {
    post_id: string;
    title: string;
    url_slug: string;
    url: string;
    released_at: string;
    is_private: boolean;
  }[];
  next_cursor: string | null;
}> {
  let username = params.username;

  if (!username) {
    username = await getCurrentUsername();
  }

  const limit = params.limit ?? 20;
  const { data } = await graphql<{
    posts: {
      id: string;
      title: string;
      url_slug: string;
      released_at: string;
      is_private: boolean;
      is_temp: boolean;
    }[];
  }>(
    GET_POSTS,
    {
      input: {
        username,
        limit,
        cursor: params.cursor ?? null,
        tag: params.tag ?? null,
      },
    },
    params.public_only ? null : optionalConfig(),
  );
  if (!Array.isArray(data.posts))
    throw new Error("글 목록 응답을 확인할 수 없습니다.");

  const visible = params.public_only
    ? data.posts.filter((p) => p.is_private === false && p.is_temp === false)
    : data.posts;
  if (params.public_only && data.posts.length === limit && !visible.length)
    throw new Error(
      "공개 글을 확인하지 못해 다음 페이지를 조회할 수 없습니다.",
    );
  const posts = visible.map((p) => ({
    post_id: p.id,
    title: p.title,
    url_slug: p.url_slug,
    url: `https://velog.io/@${username}/${p.url_slug}`,
    released_at: p.released_at,
    is_private: p.is_private,
  }));

  const next_cursor =
    data.posts.length === limit ? (posts.at(-1)?.post_id ?? null) : null;

  return { posts, next_cursor };
}
