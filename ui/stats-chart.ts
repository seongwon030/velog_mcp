import { App } from "@modelcontextprotocol/ext-apps";
import { z } from "zod";
import { dateLabel, peakIndex, rangeLabel } from "../src/stats-chart.js";

const views = z.number().int().nonnegative();
const statsSchema = z.object({
  start_date: z.string().date(),
  end_date: z.string().date(),
  interval: z.enum(["day", "hour"]),
  total_views: views,
  trend: z
    .array(z.object({ date: z.string().regex(/^\d{8}(\d{2})?$/), views }))
    .min(1)
    .max(731),
  notes: z.array(z.string()),
  post: z.object({ title: z.string() }).optional(),
});

const el = (id: string) => document.getElementById(id) as HTMLElement;
const plot = el("plot");
const input = el("position") as HTMLInputElement;
const prev = el("prev") as HTMLButtonElement;
const next = el("next") as HTMLButtonElement;
const count = (n: number) => n.toLocaleString("ko-KR");

function render(stats: z.infer<typeof statsSchema>) {
  const { trend, post, interval, start_date, end_date } = stats;
  const last = trend.length - 1;
  const peak = peakIndex(trend);
  const hourly = interval === "hour";
  const withYear = start_date.slice(0, 4) !== end_date.slice(0, 4);
  const label = (i: number) => dateLabel(trend[i].date, withYear);
  const value = (i: number) => `${label(i)} · ${count(trend[i].views)}회`;
  el("title").textContent = post?.title ?? "내 블로그";
  el("title").title = el("title").textContent ?? "";
  el("period").textContent =
    `${rangeLabel(stats)} KST · ${hourly ? "시간별" : "일별"} 조회수`;
  el("total").textContent = count(stats.total_views);
  el("notes").textContent = stats.notes.join(" ");
  el("peak").hidden = peak < 0;
  el("peak").textContent = peak < 0 ? "" : `최고 ${value(peak)}`;

  // 0부터 시작하고 중간 눈금이 정수가 되는 축을 사용한다.
  const max = trend[peak]?.views ?? 0;
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(max || 1)) - 1);
  const top = Math.max(2, Math.ceil(max / (2 * unit)) * 2 * unit);
  el("top").textContent = count(top);
  el("middle").textContent = count(top / 2);
  el("card").style.setProperty("--gutter", `${count(top).length * 8 + 12}px`);
  const x = (i: number) => (last ? (i / last) * 1000 : 500);
  const y = (i: number) => 100 - (trend[i].views / top) * 100;
  const points = trend
    .map((_, i) => `${x(i).toFixed(2)},${y(i).toFixed(2)}`)
    .join(" ");
  el("line").setAttribute("points", points);
  el("area").setAttribute("points", last ? `0,100 ${points} 1000,100` : "");
  const tick = (i: number) =>
    hourly && start_date === end_date
      ? `${trend[i].date.slice(8)}시`
      : dateLabel(trend[i].date, false);
  el("first").textContent = last ? tick(0) : "";
  el("mid").textContent = last >= 4 && last % 2 === 0 ? tick(last / 2) : "";
  el("last").textContent = last ? tick(last) : "";

  function select(i: number) {
    input.value = String(i);
    input.setAttribute("aria-valuetext", value(i));
    el("value").textContent = value(i);
    el("cursor").style.left = `${x(i) / 10}%`;
    el("cursor").style.setProperty("--y", `${y(i)}%`);
    prev.disabled = i === 0;
    next.disabled = i === last;
  }
  input.max = String(last);
  input.disabled = last === 0;
  input.oninput = () => select(input.valueAsNumber);
  function selectAt(event: PointerEvent) {
    const { left, width } = plot.getBoundingClientRect();
    if (width > 0)
      select(
        Math.round(
          Math.min(1, Math.max(0, (event.clientX - left) / width)) * last,
        ),
      );
  }
  plot.onpointermove = selectAt;
  plot.onpointerdown = (event) => {
    if (event.button !== 0) return;
    // 기본 슬라이더는 손잡이 너비를 제외해 그래프의 실제 좌표와 어긋난다.
    event.preventDefault();
    input.focus({ preventScroll: true });
    selectAt(event);
  };
  prev.onclick = () => select(input.valueAsNumber - 1);
  next.onclick = () => select(input.valueAsNumber + 1);
  select(peak < 0 ? last : peak);
  el("card").hidden = false;
  el("status").hidden = true;
}

function error(message: string) {
  el("card").hidden = true;
  el("status").textContent = message;
  el("status").hidden = false;
}
const app = new App({ name: "velog-stats-chart", version: "1.0.0" });
app.ontoolresult = (result) => {
  const first = result.content?.[0];
  const text = first?.type === "text" ? first.text : "";
  if (result.isError) return error(text || "통계를 가져오지 못했습니다.");
  try {
    render(statsSchema.parse(JSON.parse(text)));
  } catch {
    error("조회수 데이터를 확인할 수 없습니다.");
  }
};
app.connect().catch(() => error("통계 카드에 연결하지 못했습니다."));
