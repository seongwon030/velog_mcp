#!/usr/bin/env node
import { createRequire } from "node:module";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { getPrompt, listPrompts } from "./prompts.js";
import {
  DRAFT_PREVIEW_URI,
  listResources,
  readResource,
  STATS_CHART_URI,
} from "./resources.js";
import {
  appendToSeries,
  checkDraft,
  checkDraftInput,
  createDraft,
  createSeries,
  deleteComment,
  deletePost,
  deleteSeries,
  getComments,
  getDraft,
  getNotifications,
  getPost,
  getReadingList,
  getRss,
  getStats,
  getTrending,
  getTrendReport,
  gitToPost,
  importFromGitHub,
  likePost,
  listPosts,
  listSeries,
  listTags,
  listTempPosts,
  monthlyInput,
  monthlyReport,
  performanceInput,
  performanceReport,
  publishPost,
  searchPosts,
  statsInput,
  topicResearch,
  unlikePost,
  updateComment,
  updatePost,
  updateSeries,
  uploadImage,
  writeComment,
} from "./tools/index.js";

const { version } = createRequire(import.meta.url)("../package.json") as {
  version: string;
};

// MCP 툴 annotations. 클라이언트가 승인 여부와 경고 표시를 정하는 힌트입니다.
const READ_ONLY = { readOnlyHint: true, openWorldHint: true };
const WRITE = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: true,
};
const OVERWRITE = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};
const LOCAL_WRITE = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: false,
};

const server = new Server(
  { name: "velog_mcp", version },
  { capabilities: { tools: {}, prompts: {}, resources: {} } },
);

server.setRequestHandler(ListPromptsRequestSchema, async () => ({
  prompts: listPrompts(),
}));

server.setRequestHandler(GetPromptRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const params = z.record(z.string()).optional().parse(args);
  return getPrompt(name, params);
});

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: listResources(),
}));

server.setRequestHandler(ReadResourceRequestSchema, async (request) => ({
  contents: await readResource(request.params.uri),
}));

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "velog_draft_post",
      annotations: { title: "초안 작성", ...LOCAL_WRITE },
      description:
        "Velog 포스트 초안을 세션 메모리에 저장합니다. 발행 전 사용자가 검토할 수 있도록 draft_id를 반환합니다.",
      inputSchema: {
        type: "object",
        properties: {
          title: { type: "string", description: "포스트 제목" },
          body: { type: "string", description: "마크다운 본문" },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "태그 목록",
          },
          is_private: {
            type: "boolean",
            description: "비공개 여부 (기본값: false)",
          },
          short_description: { type: "string", description: "포스트 요약" },
          thumbnail: {
            type: "string",
            description:
              "썸네일 이미지 URL (velog_upload_image로 업로드한 URL 또는 외부 URL)",
          },
          series_id: {
            type: "string",
            description:
              "발행할 시리즈 ID (velog_list_series 또는 velog_create_series 응답에서 확인)",
          },
        },
        required: ["title", "body"],
      },
      // MCP Apps 지원 호스트는 결과를 미리보기 카드로 보여준다. 구버전 호스트를 위해
      // 폐기 예정인 평면 키도 함께 둔다.
      _meta: {
        ui: { resourceUri: DRAFT_PREVIEW_URI },
        "ui/resourceUri": DRAFT_PREVIEW_URI,
      },
    },
    {
      name: "velog_check_draft",
      annotations: {
        title: "발행 전 초안 점검",
        readOnlyHint: true,
        openWorldHint: false,
      },
      description:
        "현재 세션 초안의 제목·본문·요약·태그와 마크다운 형식을 로컬에서 점검합니다. 줄 번호와 개선 방법, 소제목과 도입부 일부를 반환하며 수정하거나 발행하지 않습니다.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          draft_id: {
            type: "string",
            pattern: "^[A-Za-z0-9_-]{8}$",
            description: "현재 세션에서 만든 미발행 초안 ID",
          },
        },
        required: ["draft_id"],
      },
    },
    {
      name: "velog_get_draft",
      annotations: {
        title: "초안 조회",
        readOnlyHint: true,
        openWorldHint: false,
      },
      description:
        "draft_id로 세션 메모리의 초안 전체(본문 포함)를 가져옵니다. 초안 미리보기 카드 전용 툴입니다.",
      inputSchema: {
        type: "object",
        properties: {
          draft_id: {
            type: "string",
            description: "velog_draft_post에서 반환된 draft_id",
          },
        },
        required: ["draft_id"],
      },
      // 앱(카드)만 호출할 수 있고 모델 툴 목록에는 노출되지 않는다.
      _meta: { ui: { visibility: ["app"] } },
    },
    {
      name: "velog_publish_post",
      annotations: { title: "포스트 발행", ...WRITE, destructiveHint: true },
      description:
        "초안(draft_id)을 Velog에 발행합니다. 공개 발행 전에 사용자에게 본문과 공개 범위를 확인받으세요.",
      inputSchema: {
        type: "object",
        properties: {
          draft_id: {
            type: "string",
            description: "velog_draft_post에서 반환된 draft_id",
          },
          is_private: {
            type: "boolean",
            description: "비공개 발행 여부 (초안 설정 덮어씀)",
          },
        },
        required: ["draft_id"],
      },
    },
    {
      name: "velog_list_posts",
      annotations: { title: "포스트 목록 조회", ...READ_ONLY },
      description:
        "Velog 포스트 목록을 가져옵니다. username을 지정하면 타 유저 포스트도 조회할 수 있습니다.",
      inputSchema: {
        type: "object",
        properties: {
          limit: {
            type: "number",
            description: "가져올 포스트 수 (기본값: 20)",
          },
          cursor: {
            type: "string",
            description: "페이지네이션 커서 (이전 응답의 next_cursor 값)",
          },
          tag: {
            type: "string",
            description: "태그 필터 (예: React, TypeScript)",
          },
          username: {
            type: "string",
            description: "조회할 유저명 (생략 시 본인 포스트)",
          },
          public_only: {
            type: "boolean",
            description: "목록을 인증 없이 요청하고 공개 글만 반환합니다.",
            default: false,
          },
        },
      },
    },
    {
      name: "velog_get_post",
      annotations: { title: "포스트 조회", ...READ_ONLY },
      description:
        "특정 Velog 포스트의 전체 내용을 가져옵니다. username을 지정하면 타 유저 포스트도 조회할 수 있습니다.",
      inputSchema: {
        type: "object",
        properties: {
          url_slug: { type: "string", description: "포스트 URL slug" },
          username: {
            type: "string",
            description: "포스트 작성자 유저명 (생략 시 본인)",
          },
          public_only: {
            type: "boolean",
            description: "본문을 인증 없이 요청하고 공개 글만 반환합니다.",
            default: false,
          },
        },
        required: ["url_slug"],
      },
    },
    {
      name: "velog_update_post",
      annotations: { title: "포스트 수정", ...OVERWRITE },
      description:
        "기존 Velog 포스트를 수정합니다. 비공개 글을 공개하기 전에 사용자 확인을 받으세요.",
      inputSchema: {
        type: "object",
        properties: {
          url_slug: {
            type: "string",
            description: "수정할 포스트의 URL slug (예: my-post-title)",
          },
          title: { type: "string", description: "새 제목" },
          body: { type: "string", description: "새 마크다운 본문" },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "새 태그 목록",
          },
          is_private: { type: "boolean", description: "비공개 여부" },
          short_description: { type: "string", description: "새 요약" },
          thumbnail: {
            type: "string",
            description: "새 썸네일 URL. null을 넘기면 썸네일 제거",
          },
          series_id: {
            type: "string",
            description:
              "포스트를 추가할 시리즈 ID. null을 넘기면 시리즈에서 제거. 생략하면 현재 시리즈 유지",
          },
        },
        required: ["url_slug"],
      },
    },
    {
      name: "velog_delete_post",
      annotations: { title: "포스트 삭제", ...OVERWRITE },
      description: "사용자의 명시적 확인을 받은 후 Velog 포스트를 삭제합니다.",
      inputSchema: {
        type: "object",
        properties: {
          post_id: { type: "string", description: "삭제할 포스트 ID" },
        },
        required: ["post_id"],
      },
    },
    {
      name: "velog_upload_image",
      annotations: { title: "이미지 업로드", ...WRITE },
      description:
        "로컬 이미지 파일을 Velog에 업로드하고 URL을 반환합니다. 반환된 URL을 마크다운 본문에 사용하세요.",
      inputSchema: {
        type: "object",
        properties: {
          file_path: {
            type: "string",
            description:
              "업로드할 이미지 파일의 절대 경로 또는 상대 경로 (.jpg, .jpeg, .png, .gif, .webp)",
          },
        },
        required: ["file_path"],
      },
    },
    {
      name: "velog_write_comment",
      annotations: { title: "댓글 작성", ...WRITE },
      description:
        "Velog 포스트에 댓글을 작성합니다. comment_id를 지정하면 대댓글로 작성됩니다.",
      inputSchema: {
        type: "object",
        properties: {
          url_slug: {
            type: "string",
            description: "댓글을 달 포스트의 URL slug",
          },
          text: { type: "string", description: "댓글 내용" },
          comment_id: {
            type: "string",
            description: "대댓글 작성 시 부모 댓글 ID",
          },
        },
        required: ["url_slug", "text"],
      },
    },
    {
      name: "velog_delete_comment",
      annotations: { title: "댓글 삭제", ...OVERWRITE },
      description: "사용자의 명시적 확인을 받은 후 Velog 댓글을 삭제합니다.",
      inputSchema: {
        type: "object",
        properties: {
          comment_id: { type: "string", description: "삭제할 댓글 ID" },
        },
        required: ["comment_id"],
      },
    },
    {
      name: "velog_update_comment",
      annotations: { title: "댓글 수정", ...OVERWRITE },
      description: "Velog 댓글 내용을 수정합니다.",
      inputSchema: {
        type: "object",
        properties: {
          comment_id: { type: "string", description: "수정할 댓글 ID" },
          text: { type: "string", description: "새 댓글 내용" },
        },
        required: ["comment_id", "text"],
      },
    },
    {
      name: "velog_get_comments",
      annotations: { title: "댓글 조회", ...READ_ONLY },
      description:
        "특정 Velog 포스트의 댓글 목록을 가져옵니다. 댓글 ID를 확인하여 삭제에 활용할 수 있습니다. username을 지정하면 타 유저 포스트의 댓글도 조회할 수 있습니다.",
      inputSchema: {
        type: "object",
        properties: {
          url_slug: {
            type: "string",
            description: "댓글을 조회할 포스트의 URL slug",
          },
          username: {
            type: "string",
            description: "포스트 작성자 유저명 (생략 시 본인)",
          },
        },
        required: ["url_slug"],
      },
    },
    {
      name: "velog_like_post",
      annotations: { title: "좋아요", ...WRITE, idempotentHint: true },
      description: "Velog 포스트에 좋아요를 누릅니다.",
      inputSchema: {
        type: "object",
        properties: {
          post_id: { type: "string", description: "좋아요할 포스트 ID" },
        },
        required: ["post_id"],
      },
    },
    {
      name: "velog_unlike_post",
      annotations: { title: "좋아요 취소", ...WRITE, idempotentHint: true },
      description: "Velog 포스트 좋아요를 취소합니다.",
      inputSchema: {
        type: "object",
        properties: {
          post_id: { type: "string", description: "좋아요 취소할 포스트 ID" },
        },
        required: ["post_id"],
      },
    },
    {
      name: "velog_search_posts",
      annotations: { title: "포스트 검색", ...READ_ONLY },
      description:
        "Velog 포스트를 키워드로 검색합니다. username을 지정하면 특정 유저의 포스트만 검색합니다.",
      inputSchema: {
        type: "object",
        properties: {
          keyword: { type: "string", description: "검색 키워드" },
          username: {
            type: "string",
            description: "검색할 유저 이름 (생략 시 전체 검색)",
          },
        },
        required: ["keyword"],
      },
    },
    {
      name: "velog_get_trending",
      annotations: { title: "트렌딩 조회", ...READ_ONLY },
      description:
        "Velog 트렌딩 포스트 목록을 가져옵니다. timeframe으로 기간을 지정할 수 있습니다.",
      inputSchema: {
        type: "object",
        properties: {
          timeframe: {
            type: "string",
            enum: ["day", "week", "month", "year"],
            description: "기간 (기본값: week)",
          },
          limit: { type: "number", description: "가져올 수 (기본값: 20)" },
          offset: { type: "number", description: "오프셋 (기본값: 0)" },
        },
      },
    },
    {
      name: "velog_trend_report",
      annotations: { title: "트렌드 리포트", ...READ_ONLY },
      description:
        "Velog 트렌딩 포스트를 분석하여 최근 개발 동향 리포트 데이터를 반환합니다. 각 포스트의 태그, 요약, 좋아요/댓글 수를 포함하며 Claude가 이를 분석해 트렌드 문서를 작성합니다.",
      inputSchema: {
        type: "object",
        properties: {
          timeframe: {
            type: "string",
            enum: ["day", "week", "month", "year"],
            description: "분석 기간 (기본값: week)",
          },
          limit: {
            type: "number",
            description: "분석할 포스트 수 (기본값: 20, 최대: 40)",
          },
        },
      },
    },
    {
      name: "velog_monthly_report",
      annotations: { title: "내 블로그 월간 회고", ...READ_ONLY },
      description:
        "한국 시간 기준 종료된 달과 그 전월의 총조회수·일평균을 비교합니다. 조회수가 가장 많았던 날, 인기 공개 글과 유입 경로 각 5개, 기기별 조회수와 집계 한계를 반환합니다.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          month: {
            type: "string",
            pattern: "^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$",
            description: "회고할 달 (YYYY-MM, 생략 시 지난달)",
          },
        },
      },
    },
    {
      name: "velog_performance_report",
      annotations: {
        title: "내 블로그 성과 분석과 개선 후보 조회",
        ...READ_ONLY,
      },
      description:
        "한국 시간 어제까지의 조회수를 직전 같은 길이의 기간과 비교합니다. 각 기간 인기 경로 상위 50개를 비교하고 최근 상위 10개 중 오랫동안 수정하지 않은 본인 공개 글을 최대 3개 추천합니다. 본문은 포함하지 않습니다.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          days: {
            type: "integer",
            minimum: 1,
            maximum: 90,
            default: 30,
            description: "비교할 각 기간의 일수 (오늘 제외)",
          },
          min_age_days: {
            type: "integer",
            minimum: 1,
            default: 180,
            description:
              "발행일과 최종 수정일 중 늦은 날부터 오늘까지 최소 경과일",
          },
        },
      },
    },
    {
      name: "velog_get_stats",
      _meta: {
        ui: { resourceUri: STATS_CHART_URI },
        "ui/resourceUri": STATS_CHART_URI,
      },
      annotations: { title: "내 블로그·글 통계 조회", ...READ_ONLY },
      description:
        "본인 블로그 또는 post_id로 지정한 내 글의 조회수 추이, 유입 경로, 기기별 합계를 조회합니다. 전체 조회에는 인기 글도 포함됩니다. 한국 시간 오늘 포함 7일이 기본입니다. days와 날짜 쌍은 함께 사용할 수 없습니다. 텍스트 답변에는 trend_text 한 줄을 그대로 포함하세요.",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          post_id: {
            type: "string",
            format: "uuid",
            description: "본인 게시글 UUID. 생략하면 블로그 전체를 조회합니다.",
          },
          days: {
            type: "integer",
            minimum: 1,
            maximum: 731,
            description: "오늘 포함 최근 일수. 시간별 최대 30일입니다.",
          },
          start_date: {
            type: "string",
            format: "date",
            description: "시작일 YYYY-MM-DD. end_date와 함께 입력합니다.",
          },
          end_date: {
            type: "string",
            format: "date",
            description: "마지막 날 YYYY-MM-DD. 오늘까지 지정할 수 있습니다.",
          },
          interval: {
            type: "string",
            enum: ["day", "hour"],
            description: "일별(day, 기본) 또는 시간별(hour)",
          },
          offset: {
            type: "integer",
            minimum: 0,
            description:
              "블로그 인기 글에서 건너뛸 개수. 다음 페이지에는 next_offset을 사용하세요.",
          },
        },
      },
    },
    {
      name: "velog_get_notifications",
      annotations: { title: "알림 조회", ...READ_ONLY },
      description:
        "내 Velog의 읽지 않은 알림 수를 가져옵니다. 읽음 상태를 변경하지 않습니다.",
      inputSchema: {
        type: "object",
        properties: {
          mark_as_read: {
            type: "boolean",
            description: "현재 지원하지 않습니다 (값은 무시됨)",
          },
        },
      },
    },
    {
      name: "velog_get_reading_list",
      annotations: { title: "읽을 목록 조회", ...READ_ONLY },
      description:
        "내 Velog 읽을 목록(북마크)을 가져옵니다. 저장한 포스트 목록을 반환합니다.",
      inputSchema: {
        type: "object",
        properties: {
          type: {
            type: "string",
            enum: ["READ", "LIKED"],
            description:
              "목록 유형: READ(읽을 목록) / LIKED(좋아요 목록) (기본값: READ)",
          },
        },
      },
    },
    {
      name: "velog_get_rss",
      annotations: { title: "RSS 조회", ...READ_ONLY },
      description:
        "특정 Velog 유저의 RSS 피드를 가져옵니다. 인증 없이 최신 포스트 목록을 조회할 수 있습니다.",
      inputSchema: {
        type: "object",
        properties: {
          username: {
            type: "string",
            description: "조회할 Velog 유저명 (예: velopert)",
          },
        },
        required: ["username"],
      },
    },
    {
      name: "velog_list_tags",
      annotations: { title: "태그 목록 조회", ...READ_ONLY },
      description: "내 Velog 태그 목록과 태그별 포스트 수를 조회합니다.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "velog_list_temp_posts",
      annotations: { title: "임시저장 목록 조회", ...READ_ONLY },
      description: "Velog 임시저장 포스트 목록을 가져옵니다.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "velog_list_series",
      annotations: { title: "시리즈 목록 조회", ...READ_ONLY },
      description: "내 Velog 시리즈 목록을 조회합니다.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "velog_create_series",
      annotations: { title: "시리즈 생성", ...WRITE },
      description: "새 Velog 시리즈를 생성합니다.",
      inputSchema: {
        type: "object",
        properties: {
          name: { type: "string", description: "시리즈 이름" },
          url_slug: {
            type: "string",
            description: "시리즈 URL slug (생략 시 이름으로 자동 생성)",
          },
          description: {
            type: "string",
            description: "v3에서는 설명을 생략하세요.",
          },
        },
        required: ["name"],
      },
    },
    {
      name: "velog_update_series",
      annotations: { title: "시리즈 수정", ...OVERWRITE },
      description:
        "Velog 시리즈의 이름을 수정합니다. URL과 글 순서는 유지됩니다.",
      inputSchema: {
        type: "object",
        properties: {
          series_id: { type: "string", description: "수정할 시리즈 ID" },
          name: { type: "string", description: "새 시리즈 이름" },
          url_slug: {
            type: "string",
            description: "기존 URL slug만 허용합니다. 생략을 권장합니다.",
          },
        },
        required: ["series_id", "name"],
      },
    },
    {
      name: "velog_append_to_series",
      annotations: { title: "시리즈에 포스트 추가", ...WRITE },
      description:
        "포스트를 시리즈에 추가합니다. post_id는 velog_publish_post 또는 velog_list_posts 응답에서 확인할 수 있습니다.",
      inputSchema: {
        type: "object",
        properties: {
          series_id: {
            type: "string",
            description:
              "시리즈 ID (velog_list_series 또는 velog_create_series 응답에서 확인)",
          },
          post_id: { type: "string", description: "추가할 포스트 ID" },
        },
        required: ["series_id", "post_id"],
      },
    },
    {
      name: "velog_delete_series",
      annotations: { title: "시리즈 삭제", ...OVERWRITE },
      description:
        "Velog 시리즈를 삭제합니다. 시리즈 내 포스트는 삭제되지 않습니다.",
      inputSchema: {
        type: "object",
        properties: {
          series_id: { type: "string", description: "삭제할 시리즈 ID" },
        },
        required: ["series_id"],
      },
    },
    {
      name: "velog_topic_research",
      annotations: { title: "주제 리서치", ...READ_ONLY },
      description:
        "Velog 트렌딩 포스트를 분석해 내가 아직 쓰지 않은 인기 주제(gap)를 찾아줍니다. 트렌딩 태그 빈도와 내 포스트 태그 이력을 교차분석해 주제 발굴에 활용하세요.",
      inputSchema: {
        type: "object",
        properties: {
          timeframe: {
            type: "string",
            enum: ["day", "week", "month"],
            description: "분석 기간 (기본값: week)",
          },
          limit: {
            type: "number",
            description: "분석할 트렌딩 포스트 수 (기본값: 15, 최대: 20)",
          },
          focus_tags: {
            type: "array",
            items: { type: "string" },
            description:
              "관심 태그 필터 — 지정하면 해당 태그만 분석 (생략 시 전체)",
          },
          compare_with_my_posts: {
            type: "boolean",
            description:
              "내 포스트 태그와 비교해 gap 분석 포함 여부 (기본값: true)",
          },
        },
      },
    },
    {
      name: "velog_import_from_github",
      annotations: { title: "GitHub 블로그 가져오기", ...WRITE },
      description:
        "GitHub 블로그 저장소의 마크다운 파일을 Velog 초안으로 가져옵니다. Jekyll/Hugo/기타 정적 블로그의 _posts 폴더를 지원합니다. dry_run: true로 먼저 미리보기를 확인하세요.",
      inputSchema: {
        type: "object",
        properties: {
          repo: {
            type: "string",
            description: "GitHub 저장소 (예: octocat/my-blog)",
          },
          path: {
            type: "string",
            description:
              "마크다운 파일이 있는 폴더 경로 (예: _posts, content/posts). 생략 시 루트",
          },
          branch: {
            type: "string",
            description: "브랜치명 (기본값: main)",
          },
          github_token: {
            type: "string",
            description:
              "Private 저장소 접근 또는 API 한도 초과 시 GitHub Personal Access Token",
          },
          dry_run: {
            type: "boolean",
            description:
              "true이면 초안을 생성하지 않고 파싱 결과만 미리 보여줍니다 (기본값: false)",
          },
        },
        required: ["repo"],
      },
    },
    {
      name: "velog_git_to_post",
      annotations: {
        title: "커밋으로 초안 컨텍스트 만들기",
        readOnlyHint: true,
        openWorldHint: false,
      },
      description:
        "git 커밋 이력과 diff를 분석해 Velog 블로그 초안용 컨텍스트를 반환합니다. 코딩 후 '오늘 작업한 거 블로그에 올려줘'라고 하면 자동으로 커밋 내역과 변경 코드를 수집해 Claude가 초안을 작성할 수 있도록 합니다.",
      inputSchema: {
        type: "object",
        properties: {
          repo_path: {
            type: "string",
            description: "git 레포 경로 (기본값: 현재 디렉터리 '.')",
          },
          commits: {
            type: "number",
            description:
              "분석할 최근 커밋 수 (기본값: 5). since 파라미터가 있으면 무시됩니다.",
          },
          since: {
            type: "string",
            description:
              "특정 커밋 해시 또는 'HEAD~10' 이후의 커밋을 분석. 제공 시 commits 무시.",
          },
          max_diff_lines: {
            type: "number",
            description: "diff_excerpt 최대 라인 수 (기본값: 200)",
          },
          include_diff: {
            type: "boolean",
            description: "실제 코드 diff 포함 여부 (기본값: true)",
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description:
              "블로그 태그 힌트. 생략 시 변경 파일 확장자로 자동 추정.",
          },
        },
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "velog_draft_post": {
        const params = z
          .object({
            title: z.string(),
            body: z.string(),
            tags: z.array(z.string()).optional(),
            is_private: z.boolean().optional(),
            short_description: z.string().optional(),
            thumbnail: z.string().optional(),
            series_id: z.string().optional(),
          })
          .parse(args);
        const draft = createDraft(params);
        const preview =
          draft.body.slice(0, 300) + (draft.body.length > 300 ? "..." : "");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                draft_id: draft.draft_id,
                title: draft.title,
                tags: draft.tags,
                is_private: draft.is_private,
                series_id: draft.series_id ?? null,
                body_preview: preview,
              }),
            },
          ],
        };
      }

      case "velog_check_draft": {
        const parsed = checkDraftInput.safeParse(args);
        if (!parsed.success)
          throw new Error("점검할 초안의 draft_id만 입력하세요.");
        const result = checkDraft(parsed.data);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_get_draft": {
        const params = z.object({ draft_id: z.string() }).parse(args);
        const draft = getDraft(params.draft_id);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                draft_id: draft.draft_id,
                title: draft.title,
                body: draft.body,
                tags: draft.tags,
                is_private: draft.is_private,
                short_description: draft.short_description ?? null,
                thumbnail: draft.thumbnail ?? null,
                series_id: draft.series_id ?? null,
              }),
            },
          ],
        };
      }

      case "velog_publish_post": {
        const params = z
          .object({ draft_id: z.string(), is_private: z.boolean().optional() })
          .parse(args);
        const result = await publishPost(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_list_posts": {
        const params = z
          .object({
            limit: z.number().optional(),
            cursor: z.string().optional(),
            tag: z.string().optional(),
            username: z.string().optional(),
            public_only: z.boolean().optional(),
          })
          .parse(args ?? {});
        const result = await listPosts(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_get_post": {
        const params = z
          .object({
            url_slug: z.string(),
            username: z.string().optional(),
            public_only: z.boolean().optional(),
          })
          .parse(args);
        const post = await getPost(params);
        return { content: [{ type: "text", text: JSON.stringify(post) }] };
      }

      case "velog_update_post": {
        const params = z
          .object({
            url_slug: z.string(),
            title: z.string().optional(),
            body: z.string().optional(),
            tags: z.array(z.string()).optional(),
            is_private: z.boolean().optional(),
            short_description: z.string().optional(),
            thumbnail: z.string().nullable().optional(),
            series_id: z.string().nullable().optional(),
          })
          .parse(args);
        const result = await updatePost(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_delete_post": {
        const params = z.object({ post_id: z.string() }).parse(args);
        const result = await deletePost(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_upload_image": {
        const params = z.object({ file_path: z.string() }).parse(args);
        const result = await uploadImage(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_write_comment": {
        const params = z
          .object({
            url_slug: z.string(),
            text: z.string(),
            comment_id: z.string().optional(),
          })
          .parse(args);
        const result = await writeComment(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_delete_comment": {
        const params = z.object({ comment_id: z.string() }).parse(args);
        const result = await deleteComment(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_update_comment": {
        const params = z
          .object({ comment_id: z.string(), text: z.string() })
          .parse(args);
        const result = await updateComment(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_get_comments": {
        const params = z
          .object({ url_slug: z.string(), username: z.string().optional() })
          .parse(args);
        const result = await getComments(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_like_post": {
        const params = z.object({ post_id: z.string() }).parse(args);
        const result = await likePost(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_unlike_post": {
        const params = z.object({ post_id: z.string() }).parse(args);
        const result = await unlikePost(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_search_posts": {
        const params = z
          .object({ keyword: z.string(), username: z.string().optional() })
          .parse(args);
        const result = await searchPosts(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_get_trending": {
        const params = z
          .object({
            timeframe: z.enum(["day", "week", "month", "year"]).optional(),
            limit: z.number().optional(),
            offset: z.number().optional(),
          })
          .parse(args ?? {});
        const result = await getTrending(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_trend_report": {
        const params = z
          .object({
            timeframe: z.enum(["day", "week", "month", "year"]).optional(),
            limit: z.number().optional(),
          })
          .parse(args ?? {});
        const result = await getTrendReport(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_monthly_report": {
        const parsed = monthlyInput.safeParse(args ?? {});
        if (!parsed.success)
          throw new Error(
            "month에는 한국 시간 기준 종료된 달만 YYYY-MM 형식으로 입력하세요.",
          );
        const result = await monthlyReport(parsed.data);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_performance_report": {
        const parsed = performanceInput.safeParse(args ?? {});
        if (!parsed.success)
          throw new Error(
            "통계 입력값을 확인하세요. days는 1~90, min_age_days는 1 이상의 정수입니다.",
          );
        const result = await performanceReport(parsed.data);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_get_stats": {
        const parsed = statsInput.safeParse(args ?? {});
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          throw new Error(
            issue.code === "custom"
              ? issue.message
              : "통계 입력값을 확인하세요. 날짜는 YYYY-MM-DD, 글 ID는 UUID, 기간은 1~731일입니다.",
          );
        }
        const result = await getStats(parsed.data);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_get_notifications": {
        const params = z
          .object({ mark_as_read: z.boolean().optional() })
          .parse(args ?? {});
        const result = await getNotifications(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_get_reading_list": {
        const params = z
          .object({ type: z.enum(["READ", "LIKED"]).optional() })
          .parse(args ?? {});
        const result = await getReadingList(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_get_rss": {
        const params = z.object({ username: z.string() }).parse(args);
        const result = await getRss(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_list_tags": {
        const result = await listTags();
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_list_temp_posts": {
        const result = await listTempPosts();
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_list_series": {
        const result = await listSeries();
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_create_series": {
        const params = z
          .object({
            name: z.string(),
            url_slug: z.string().optional(),
            description: z.string().optional(),
          })
          .parse(args);
        const result = await createSeries(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_update_series": {
        const params = z
          .object({
            series_id: z.string(),
            name: z.string(),
            url_slug: z.string().optional(),
          })
          .parse(args);
        const result = await updateSeries(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_append_to_series": {
        const params = z
          .object({ series_id: z.string(), post_id: z.string() })
          .parse(args);
        const result = await appendToSeries(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_delete_series": {
        const params = z.object({ series_id: z.string() }).parse(args);
        const result = await deleteSeries(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_import_from_github": {
        const params = z
          .object({
            repo: z.string(),
            path: z.string().optional(),
            branch: z.string().optional(),
            github_token: z.string().optional(),
            dry_run: z.boolean().optional(),
          })
          .parse(args);
        const result = await importFromGitHub(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_topic_research": {
        const params = z
          .object({
            timeframe: z.enum(["day", "week", "month"]).optional(),
            limit: z.number().optional(),
            focus_tags: z.array(z.string()).optional(),
            compare_with_my_posts: z.boolean().optional(),
          })
          .parse(args ?? {});
        const result = await topicResearch(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "velog_git_to_post": {
        const params = z
          .object({
            repo_path: z.string().optional(),
            commits: z.number().optional(),
            since: z
              .string()
              .regex(/^[^-]/, "since는 '-'로 시작할 수 없습니다.")
              .optional(),
            max_diff_lines: z.number().optional(),
            include_diff: z.boolean().optional(),
            tags: z.array(z.string()).optional(),
          })
          .parse(args ?? {});
        const result = await gitToPost(params);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      default:
        throw new Error(`알 수 없는 툴: ${name}`);
    }
  } catch (e) {
    return {
      content: [{ type: "text", text: `오류: ${(e as Error).message}` }],
      isError: true,
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
