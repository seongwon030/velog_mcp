import { graphql } from "../auth.js";

const GET_READING_LIST = `
  query GetReadingList($input: ReadingListInput!) {
    readingList(input: $input) {
      id
      title
      url_slug
      short_description
      released_at
      user {
        username
      }
      tags
    }
  }
`;

type ReadingListPost = {
  id: string;
  title: string;
  url_slug: string;
  short_description: string | null;
  released_at: string;
  user: { username: string };
  tags: string[];
};

export async function getReadingList(params: {
  type?: "LIKED" | "READ";
}): Promise<{
  count: number;
  items: {
    id: string;
    title: string;
    url: string;
    short_description: string | null;
    tags: string[];
    released_at: string;
  }[];
}> {
  const { data } = await graphql<{ readingList: ReadingListPost[] }>(
    GET_READING_LIST,
    { input: { type: params.type ?? "READ", limit: 20 } },
  );
  if (!Array.isArray(data.readingList))
    throw new Error("읽기 목록 응답을 확인할 수 없습니다.");
  const items = data.readingList.map((post: ReadingListPost) => ({
    id: post.id,
    title: post.title,
    url: `https://velog.io/@${post.user.username}/${post.url_slug}`,
    short_description: post.short_description,
    tags: post.tags ?? [],
    released_at: post.released_at,
  }));

  return { count: items.length, items };
}
