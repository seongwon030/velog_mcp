import { graphql, optionalConfig, pathId, remove, rest } from "../auth.js";
import { getCurrentUsername } from "../utils/auth-helpers.js";
import { getPost } from "./get.js";

const GET_POST_COMMENTS = `
  query ReadPostComments($input: ReadPostInput!) {
    post(input: $input) {
      comments {
        id
        text
        created_at
        user {
          username
        }
        replies {
          id
          text
          created_at
          user {
            username
          }
        }
      }
    }
  }
`;

type CommentItem = {
  id: string;
  text: string;
  created_at: string;
  username: string;
  replies: { id: string; text: string; created_at: string; username: string }[];
};

export async function getComments(params: {
  url_slug: string;
  username?: string;
}): Promise<{ comments: CommentItem[] }> {
  let username = params.username;

  if (!username) {
    username = await getCurrentUsername();
  }

  const { data } = await graphql<{
    post: {
      comments: {
        id: string;
        text: string | null;
        created_at: string;
        user: { username: string } | null;
        replies: {
          id: string;
          text: string | null;
          created_at: string;
          user: { username: string } | null;
        }[];
      }[];
    } | null;
  }>(
    GET_POST_COMMENTS,
    {
      input: {
        username,
        url_slug: params.url_slug,
      },
    },
    optionalConfig(),
  );

  if (!data.post) {
    throw new Error(`포스트를 찾을 수 없습니다: ${params.url_slug}`);
  }

  const comments = (data.post.comments ?? []).map((c) => ({
    id: c.id,
    text: c.text ?? "",
    created_at: c.created_at,
    username: c.user?.username ?? "",
    replies: (c.replies ?? []).map((r) => ({
      id: r.id,
      text: r.text ?? "",
      created_at: r.created_at,
      username: r.user?.username ?? "",
    })),
  }));

  return { comments };
}

export async function deleteComment(params: { comment_id: string }) {
  await remove("comments", params.comment_id);
  return { success: true, comment_id: params.comment_id };
}

type SavedComment = { id: string; text?: string; created_at?: string };
function savedComment(c: SavedComment, submitted: string, expectedId?: string) {
  if (
    !c.id ||
    (expectedId && c.id !== expectedId) ||
    (expectedId && typeof c.text !== "string")
  )
    throw new Error("댓글 저장 결과를 확인할 수 없습니다.");
  return {
    comment_id: c.id,
    text: c.text ?? submitted,
    created_at: c.created_at ?? "",
  };
}

export async function updateComment(params: {
  comment_id: string;
  text: string;
}) {
  const result = await rest<SavedComment>(
    `/api/comments/v3/${pathId(params.comment_id)}`,
    "PATCH",
    { text: params.text },
  );
  return savedComment(result, params.text, params.comment_id);
}

export async function writeComment(params: {
  url_slug: string;
  text: string;
  comment_id?: string;
}) {
  const post = await getPost({ url_slug: params.url_slug });
  const result = await rest<SavedComment>("/api/comments/v3", "POST", {
    post_id: post.post_id,
    text: params.text,
    comment_id: params.comment_id ?? null,
  });
  return savedComment(result, params.text);
}
