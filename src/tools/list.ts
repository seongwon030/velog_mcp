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
    }
  }
`;

export async function listPosts(params: {
  limit?: number;
  cursor?: string;
  tag?: string;
  username?: string;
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
    optionalConfig(),
  );
  if (!Array.isArray(data.posts))
    throw new Error("글 목록 응답을 확인할 수 없습니다.");

  const posts = data.posts.map((p) => ({
    post_id: p.id,
    title: p.title,
    url_slug: p.url_slug,
    url: `https://velog.io/@${username}/${p.url_slug}`,
    released_at: p.released_at,
    is_private: p.is_private,
  }));

  const next_cursor =
    posts.length === limit ? (data.posts[posts.length - 1]?.id ?? null) : null;

  return { posts, next_cursor };
}
