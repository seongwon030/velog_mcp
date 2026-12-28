import { graphql } from "../auth.js";

const LIKE_POST = `mutation LikePost($input: LikePostInput!) {
 likePost(input: $input) { id likes is_liked }
}`;
const UNLIKE_POST = `mutation UnlikePost($input: UnlikePostInput!) {
 unlikePost(input: $input) { id likes is_liked }
}`;

async function setLiked(post_id: string, liked: boolean) {
  const { data } = await graphql<
    Record<string, { id: string; likes: number; is_liked: boolean } | null>
  >(liked ? LIKE_POST : UNLIKE_POST, { input: { postId: post_id } });
  const result = data[liked ? "likePost" : "unlikePost"];
  if (
    result?.id !== post_id ||
    result.is_liked !== liked ||
    typeof result.likes !== "number"
  )
    throw new Error("좋아요 변경 결과를 확인할 수 없습니다.");
  return { post_id, likes: result.likes };
}

export function likePost(params: { post_id: string }) {
  return setLiked(params.post_id, true);
}
export function unlikePost(params: { post_id: string }) {
  return setLiked(params.post_id, false);
}
