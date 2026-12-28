import { expect, it } from "vitest";
import { peakIndex, trendText } from "../stats-chart.js";

const sample = {
  start_date: "2026-12-22",
  end_date: "2026-12-28",
  interval: "day" as const,
  total_views: 240,
  trend: [10, 30, 20, 50, 80, 40, 10].map((views, i) => ({
    views,
    date: String(20261222 + i),
  })),
};

it("shows one bar per day, the total and the actual peak", () => {
  expect(trendText(sample)).toBe(
    "12.22–12.28 KST · 일별 ▁▃▂▅█▄▁ · 총 240회 · 최고 12.26 80회",
  );
});

it("labels cross-year hourly ties with the first KST hour", () => {
  const trend = [
    { date: "2026123123", views: 600 },
    { date: "2027010100", views: 600 },
  ];
  expect(peakIndex(trend)).toBe(0);
  expect(
    trendText({
      ...sample,
      start_date: "2026-12-31",
      end_date: "2027-01-01",
      interval: "hour",
      trend,
      total_views: 1200,
    }),
  ).toBe(
    "2026.12.31–2027.01.01 KST · 시간별 ██ · 총 1,200회 · 최고 2026.12.31 23시 600회",
  );
});

it.each([
  33, 720, 731,
])("keeps spikes and both endpoints when grouping %i samples", (n) => {
  const trend = Array.from({ length: n }, (_, i) => ({
    date: "20261222",
    views: i === 0 ? 1 : i === n - 1 ? 2 : i === Math.floor(n / 2) ? 8 : 0,
  }));
  const text = trendText({ ...sample, trend, total_views: 11 });
  expect(text).toContain("구간별 최고");
  const bars = text.match(/[·▁-█]{32}/u)?.[0];
  expect(bars).toHaveLength(32);
  expect(bars?.[0]).toBe("▁");
  expect(bars?.[16]).toBe("█");
  expect(bars?.[31]).toBe("▂");
  expect(trend).toHaveLength(n);
});

it("renders exactly 32 zeroes without a false peak or grouping", () => {
  const trend = Array.from({ length: 32 }, () => ({
    date: "20261222",
    views: 0,
  }));
  expect(peakIndex(trend)).toBe(-1);
  const text = trendText({ ...sample, trend, total_views: 0 });
  expect(text).toContain("·".repeat(32));
  expect(text).not.toContain("최고");
});
