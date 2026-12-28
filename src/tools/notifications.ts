import { listPages } from "../auth.js";

export async function getNotifications(_params: { mark_as_read?: boolean }) {
  const unread = await listPages("/api/notifications/v3", { is_read: "false" });
  return {
    unread_count: unread.length,
    note: "읽지 않은 알림 수만 조회합니다. 읽음 상태는 변경하지 않습니다.",
  };
}
