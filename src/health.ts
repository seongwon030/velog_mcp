import { graphql, remove } from "./auth.js";
import { listPosts } from "./tools/list.js";
import { getTrending } from "./tools/trending.js";
import { getCurrentUsername } from "./utils/auth-helpers.js";

export async function checkHealth(write = false) {
  const username = await getCurrentUsername();
  await listPosts({ username, limit: 1 });
  await getTrending({ limit: 1 });
  if (!write) return;

  const { data } = await graphql<{
    writePost: { id: string; is_temp: boolean; is_private: boolean } | null;
  }>(
    `mutation WritePost($input: WritePostInput!) {
      writePost(input: $input) { id is_temp is_private }
    }`,
    {
      input: {
        title: "[health-check] auto delete",
        body: "health check",
        tags: [],
        is_markdown: true,
        is_temp: true,
        is_private: true,
        url_slug: `health-check-${Date.now()}`,
        thumbnail: null,
        meta: { short_description: "" },
        series_id: null,
        token: null,
      },
    },
  );
  const post = data.writePost;
  if (!post?.id || post.is_temp !== true || post.is_private !== true)
    throw new Error(
      "비공개 임시저장 결과를 확인할 수 없습니다. 내 글 목록을 확인하세요.",
    );
  await remove("posts", post.id);
}
