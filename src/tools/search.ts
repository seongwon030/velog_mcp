import { graphql } from "../auth.js";

const SEARCH_POSTS = `
  query SearchPosts($input: GetSearchPostsInput!) {
    searchPosts(input: $input) {
      count
      posts {
        id
        title
        url_slug
        user {
          username
        }
      }
    }
  }
`;

export async function searchPosts(params: {
  keyword: string;
  username?: string;
}): Promise<{
  count: number;
  posts: {
    post_id: string;
    title: string;
    url_slug: string;
    username: string;
  }[];
}> {
  const { data } = await graphql<{
    searchPosts: {
      count: number;
      posts: {
        id: string;
        title: string;
        url_slug: string;
        user: { username: string };
      }[];
    };
  }>(
    SEARCH_POSTS,
    {
      input: {
        offset: 0,
        limit: 20,
        keyword: params.keyword,
        username: params.username,
      },
    },
    null,
  );
  if (!Array.isArray(data.searchPosts?.posts))
    throw new Error("검색 응답을 확인할 수 없습니다.");

  return {
    count: data.searchPosts.count,
    posts: data.searchPosts.posts.map((p) => ({
      post_id: p.id,
      title: p.title,
      url_slug: p.url_slug,
      username: p.user.username,
    })),
  };
}
