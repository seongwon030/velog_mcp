import { remove } from "../auth.js";
export async function deletePost(params: { post_id: string }) {
  await remove("posts", params.post_id);
  return { success: true, post_id: params.post_id };
}
