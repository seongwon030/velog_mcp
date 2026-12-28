import { readFile } from "node:fs/promises";

export const DRAFT_PREVIEW_URI = "ui://velog/draft-preview";
export const STATS_CHART_URI = "ui://velog/stats-chart";
const MCP_APP_MIME_TYPE = "text/html;profile=mcp-app";

// 파일명과 리소스 권한은 서버가 정한다. 요청 URI를 파일 경로로 쓰지 않는다.
const cards = [
  {
    file: "draft-preview.html",
    uri: DRAFT_PREVIEW_URI,
    name: "velog_draft_preview",
    title: "Velog 초안 미리보기",
    description:
      "velog_draft_post 결과를 카드로 보여주고 발행 버튼을 제공하는 MCP Apps UI",
    mimeType: MCP_APP_MIME_TYPE,
    _meta: { ui: { csp: { resourceDomains: ["https://velog.velcdn.com"] } } },
  },
  {
    file: "stats-chart.html",
    uri: STATS_CHART_URI,
    name: "velog_stats_chart",
    title: "Velog 조회수 추이",
    description:
      "velog_get_stats 결과에서 일별 또는 시간별 조회수를 보여주는 MCP Apps UI",
    mimeType: MCP_APP_MIME_TYPE,
    _meta: { ui: { csp: { resourceDomains: [], connectDomains: [] } } },
  },
];

export function listResources() {
  return cards.map(({ file: _file, ...resource }) => resource);
}

export async function readResource(uri: string) {
  const card = cards.find((item) => item.uri === uri);
  if (!card) throw new Error(`알 수 없는 리소스: ${uri}`);
  const file = new URL(`./ui/${card.file}`, import.meta.url);
  try {
    const text = await readFile(file, "utf8");
    return [{ uri, mimeType: card.mimeType, text, _meta: card._meta }];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(
        `${card.title} UI 파일(dist/ui/${card.file})이 없습니다. npm run build로 UI를 빌드하세요.`,
      );
    }
    throw e;
  }
}
