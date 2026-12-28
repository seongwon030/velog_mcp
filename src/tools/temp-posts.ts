import { graphql } from "../auth.js";
import { getCurrentUsername } from "../utils/auth-helpers.js";

const GET_TEMP_POSTS = `
  query GetTempPosts($input: GetPostsInput!) {
    posts(input: $input) {
      id
      title
      url_slug
      updated_at
    }
  }
`;

export async function listTempPosts(): Promise<{
  posts: {
    post_id: string;
    title: string;
    url_slug: string;
    updated_at: string;
  }[];
}> {
  const username = await getCurrentUsername();

  const { data } = await graphql<{
    posts: {
      id: string;
      title: string;
      url_slug: string;
      updated_at: string;
    }[];
  }>(GET_TEMP_POSTS, { input: { username, temp_only: true, limit: 20 } });
  if (!Array.isArray(data.posts))
    throw new Error("임시저장 응답을 확인할 수 없습니다.");

  return {
    posts: data.posts.map((p) => ({
      post_id: p.id,
      title: p.title,
      url_slug: p.url_slug,
      updated_at: p.updated_at,
    })),
  };
}
