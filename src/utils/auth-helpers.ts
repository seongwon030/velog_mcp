import { CURRENT_USER, graphql } from "../auth.js";
import { ERR_TOKEN_EXPIRED } from "../constants/errors.js";
export async function getCurrentUsername(): Promise<string> {
  const { data } = await graphql<{ currentUser: { username: string } | null }>(
    CURRENT_USER,
  );
  if (!data.currentUser?.username) throw new Error(ERR_TOKEN_EXPIRED);
  return data.currentUser.username;
}
