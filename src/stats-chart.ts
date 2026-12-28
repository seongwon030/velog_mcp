// 서버와 MCP Apps 카드가 같은 KST 표기와 최고점 기준을 사용한다.
export interface Point {
  date: string;
  views: number;
}
export interface Trend {
  start_date: string;
  end_date: string;
  interval: "day" | "hour";
  trend: Point[];
  total_views: number;
}

export function peakIndex(points: Point[]): number {
  let best = -1;
  for (const [i, point] of points.entries()) {
    if (point.views > (points[best]?.views ?? 0)) best = i;
  }
  return best;
}

export function dateLabel(date: string, withYear: boolean): string {
  const stamp = date.replaceAll("-", "");
  const year = withYear ? `${stamp.slice(0, 4)}.` : "";
  const hour = stamp.length === 10 ? ` ${stamp.slice(8)}시` : "";
  return `${year}${stamp.slice(4, 6)}.${stamp.slice(6, 8)}${hour}`;
}

export function rangeLabel({ start_date, end_date }: Trend): string {
  const withYear = start_date.slice(0, 4) !== end_date.slice(0, 4);
  const start = dateLabel(start_date, withYear);
  return start_date === end_date
    ? start
    : `${start}–${dateLabel(end_date, withYear)}`;
}

export function trendText(stats: Trend): string {
  const { trend, interval, start_date, end_date, total_views } = stats;
  const peak = trend[peakIndex(trend)];
  const width = Math.min(32, trend.length);
  const bars = Array.from({ length: width }, (_, i) => {
    const boundary = (n: number) => Math.floor((n * trend.length) / width);
    const max = Math.max(
      ...trend.slice(boundary(i), boundary(i + 1)).map((p) => p.views),
    );
    return max ? "▁▂▃▄▅▆▇█"[Math.ceil((max / peak.views) * 8) - 1] : "·";
  }).join("");
  const label = interval === "day" ? "일별" : "시간별";
  const grouping = trend.length > width ? "(구간별 최고)" : "";
  const parts = [
    `${rangeLabel(stats)} KST`,
    `${label}${grouping} ${bars}`,
    `총 ${total_views.toLocaleString("ko-KR")}회`,
  ];
  if (peak) {
    const when = dateLabel(
      peak.date,
      start_date.slice(0, 4) !== end_date.slice(0, 4),
    );
    parts.push(`최고 ${when} ${peak.views.toLocaleString("ko-KR")}회`);
  }
  return parts.join(" · ");
}
