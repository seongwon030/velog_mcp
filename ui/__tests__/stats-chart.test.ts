// @vitest-environment jsdom
/// <reference types="vite/client" />

import { beforeAll, expect, it, vi } from "vitest";
import template from "../stats-chart.html?raw";

const host = vi.hoisted(() => ({
  deliver: (_result: unknown) => {
    throw new Error("연결 전");
  },
}));
vi.mock("@modelcontextprotocol/ext-apps", () => ({
  App: class {
    ontoolresult!: typeof host.deliver;
    async connect() {
      host.deliver = this.ontoolresult;
    }
  },
}));
beforeAll(async () => {
  document.body.innerHTML = new DOMParser().parseFromString(
    template,
    "text/html",
  ).body.innerHTML;
  await import("../stats-chart.js");
});
const el = (id: string) => document.getElementById(id) as HTMLElement;
const sample = {
  start_date: "2026-12-22",
  end_date: "2026-12-24",
  interval: "day",
  total_views: 13,
  trend: [6, 1, 6].map((views, i) => ({ date: String(20261222 + i), views })),
  notes: ["오늘은 현재 시각까지의 집계입니다."],
};
function send(stats: unknown) {
  host.deliver({ content: [{ type: "text", text: JSON.stringify(stats) }] });
}

it("selects the first peak and exposes the exact value for range input and pointer", () => {
  send(sample);
  const input = el("position") as HTMLInputElement;
  expect(el("card").hidden).toBe(false);
  expect(el("total").textContent).toContain("13");
  expect(el("peak").textContent).toContain("12.22");
  expect(el("notes").textContent).toContain("오늘");
  expect(input.value).toBe("0");
  input.value = "1";
  input.dispatchEvent(new Event("input"));
  expect(input.getAttribute("aria-valuetext")).toBe("12.23 · 1회");
  vi.spyOn(el("plot"), "getBoundingClientRect").mockReturnValue(
    new DOMRect(10, 0, 200, 100),
  );
  el("plot").dispatchEvent(new MouseEvent("pointermove", { clientX: 210 }));
  expect(input.getAttribute("aria-valuetext")).toBe("12.24 · 6회");
  vi.restoreAllMocks();
});

it("renders a single zero hour, escapes titles, and clears stale results after errors", () => {
  const title = "<img src=x onerror=alert(1)>".repeat(30);
  send({
    ...sample,
    post: { title },
    end_date: sample.start_date,
    interval: "hour",
    total_views: 0,
    trend: [{ date: "2026122200", views: 0 }],
    notes: [],
  });
  expect(el("title").textContent).toContain(title);
  expect(el("card").querySelector("img")).toBeNull();
  expect(el("peak").hidden).toBe(true);
  expect(el("position").getAttribute("aria-valuetext")).toBe(
    "12.22 00시 · 0회",
  );
  expect(el("line").getAttribute("points")).not.toMatch(/NaN|Infinity/);
  expect(el("notes").textContent).toBe("");
  host.deliver({
    isError: true,
    content: [{ type: "text", text: "조회 실패" }],
  });
  expect(el("card").hidden).toBe(true);
  expect(el("status").textContent).toContain("조회 실패");
});
it("keeps all 731 points and recovers from malformed input", () => {
  send({ ...sample, trend: [] });
  expect(el("card").hidden).toBe(true);
  const trend = Array.from({ length: 731 }, (_, i) => ({
    date: new Date(Date.UTC(2024, 0, 1 + i))
      .toISOString()
      .slice(0, 10)
      .replaceAll("-", ""),
    views: 1,
  }));
  send({
    ...sample,
    start_date: "2024-01-01",
    end_date: "2025-12-31",
    trend,
    total_views: 731,
    notes: [],
  });
  expect(el("card").hidden).toBe(false);
  expect(el("line").getAttribute("points")?.split(" ")).toHaveLength(731);
  expect(el("position").getAttribute("max")).toBe("730");
  expect(el("title").textContent).toContain("내 블로그");
});

it("maps an off-center tap to the same hour as hover without native thumb offsets", () => {
  send({
    ...sample,
    end_date: sample.start_date,
    interval: "hour",
    total_views: 24,
    trend: Array.from({ length: 24 }, (_, i) => ({
      date: String(2026122200 + i),
      views: 1,
    })),
  });
  const input = el("position") as HTMLInputElement;
  vi.spyOn(el("plot"), "getBoundingClientRect").mockReturnValue(
    new DOMRect(10, 0, 230, 100),
  );
  el("plot").dispatchEvent(new MouseEvent("pointermove", { clientX: 40 }));
  expect(input.value).toBe("3");
  input.value = "23";
  input.dispatchEvent(new Event("input"));
  const event = new MouseEvent("pointerdown", {
    clientX: 40,
    cancelable: true,
  });
  el("plot").dispatchEvent(event);
  expect(input.value).toBe("3");
  expect(event.defaultPrevented).toBe(true);
  expect(input.getAttribute("aria-valuetext")).toBe("12.22 03시 · 1회");
  vi.restoreAllMocks();
});
