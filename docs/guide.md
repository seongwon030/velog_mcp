# 사용 가이드

[README](../README.md)의 빠른 시작 이후에 필요한 자세한 사용법입니다.

## 이렇게 말해 보세요

| 이렇게 말하면 | 이렇게 동작합니다 |
| --- | --- |
| "지난 7일 동안 내 블로그에서 가장 많이 읽힌 글과 유입 경로를 보여줘" | `velog_get_stats`로 [내 통계](#내-통계)를 조회합니다. |
| "지난 30일 동안 조회수가 어떻게 달라졌어? 아직 많이 읽히는 옛 글에서 손볼 부분도 알려줘" | `blog_review`로 [성과를 비교하고 개선할 부분](#성과-비교와-글-개선)을 찾습니다. |
| "지난달 블로그 성과를 전월과 비교해 주고 다음 달에 해볼 일도 추천해 줘" | `monthly_review`로 [월간 회고](#월간-블로그-회고)를 작성합니다. |
| "이번 주 벨로그 트렌딩 주제별로 정리해줘" | `velog_trend_report`로 트렌딩 글을 가져와 주제별로 묶어 브리핑합니다. |
| "내가 아직 안 쓴 인기 주제 3개 추천해줘" | `velog_topic_research`가 트렌딩 태그와 내 글의 태그를 비교해, 아직 안 다룬 주제를 찾습니다. |
| "요즘 조회수가 늘어난 글을 보고 다음에 쓸 React 글을 추천해줘" | `topic_ideas`로 [다음 글감](#다음-글감-찾기)을 찾습니다. |
| "오늘 작업한 커밋들로 벨로그 글 써줘" | `velog_git_to_post`로 최근 커밋과 diff를 읽고, 그 내용으로 초안을 만듭니다. |
| "React 상태 관리로 글 초안 써줘" | `velog_draft_post`로 초안을 만듭니다. `write_post` 프롬프트를 쓰면 먼저 `velog_search_posts`로 비슷한 글을 찾아봅니다. 지원 클라이언트에서는 [미리보기 카드](#초안-미리보기-카드-mcp-apps)가 뜨고, 카드에서 바로 발행할 수 있습니다. |
| "방금 쓴 초안에 빠진 게 있는지 보고 제목과 요약도 추천해 줘" | `pre_publish_review`로 [발행 전 초안 점검](#발행-전-초안-점검)을 진행합니다. |
| "최근 글 3개를 '삽질 기록' 시리즈로 묶어줘" | `velog_list_posts`로 글을 찾고 `velog_create_series`로 시리즈를 만든 뒤 `velog_append_to_series`로 글을 넣습니다. |
| "내 최근 글에 달린 댓글 보여주고 답글 달아줘" | `velog_get_comments`로 댓글과 대댓글을 읽고, `velog_write_comment`로 대댓글을 씁니다. |
| "깃허브 블로그 `_posts` 글들을 벨로그 초안으로 옮겨줘" | `velog_import_from_github`가 저장소의 마크다운을 읽어 초안으로 만듭니다. `dry_run: true`로 먼저 미리보기를 확인하세요. |

자주 쓰는 흐름은 [프롬프트(슬래시 커맨드)](#프롬프트-슬래시-커맨드)로도 제공합니다.

> [!WARNING]
> **공개 발행과 삭제는 되돌리기 어렵습니다.** 공개 발행한 글은 RSS·검색으로 퍼져 나중에 비공개로 돌려도 완전히 회수되지 않고, 삭제한 글과 댓글은 복구되지 않습니다. 이 서버의 프롬프트는 공개·비공개를 고르기 전까지 발행하지 않도록 Claude에게 지시하고, 발행·삭제·수정 툴에는 클라이언트가 경고를 띄울 수 있도록 annotations를 붙였습니다. 그래도 Claude가 발행이나 삭제를 하려 하면 내용을 직접 확인한 뒤 승인하세요. 자세한 내용은 [security.md](./security.md)를 참고하세요.

## 초안 미리보기 카드 (MCP Apps)

[MCP Apps](https://github.com/modelcontextprotocol/ext-apps)를 지원하는 클라이언트에서는 `velog_draft_post`를 호출하면 대화 안에 초안 카드가 뜹니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/draft-preview-dark.png">
    <img src="images/draft-preview-light.png" alt="대화 안에 뜬 Velog 초안 미리보기 카드. 제목, 태그, 렌더링된 본문, 비공개/공개 선택과 발행하기 버튼이 보인다." width="560">
  </picture>
</p>

- 제목, 태그, 시리즈, 공개 여부, 요약, 썸네일, 마크다운 본문을 렌더링해서 보여줍니다.
- 카드에서 비공개/공개를 고르고 **발행하기**를 누르면 바로 발행됩니다. 기본 선택은 초안에 지정된 공개 여부입니다.
- 공개 발행은 버튼을 두 번 눌러야 진행됩니다. 첫 클릭에서 버튼이 "정말 공개로 발행할까요? 한 번 더 누르세요"로 바뀝니다.
- 발행이 끝나면 포스트 URL이 표시되고, 누르면 브라우저에서 열립니다. Velog 페이지에 반영되기까지 1~2분 걸릴 수 있으니, 링크가 바로 열리지 않으면 잠시 뒤 다시 열어 보세요.

<p align="center">
  <img src="images/draft-preview-published.png" alt="발행이 끝난 초안 미리보기 카드. 발행 완료 문구와 포스트 링크가 보인다." width="560">
</p>

### 카드가 보이는 클라이언트

| 클라이언트 | 카드 표시 |
| --- | --- |
| Claude Desktop 등 로컬 MCP 서버를 연결할 수 있고 MCP Apps를 지원하는 클라이언트 | 카드가 보입니다. |
| Claude Code, Codex CLI | 카드 없이 지금처럼 텍스트 결과만 보여줍니다. 동작은 같습니다. |
| claude.ai 웹·모바일 | 원격 커넥터만 연결할 수 있어 이 로컬(stdio) 서버를 직접 붙일 수 없습니다. |

어떤 클라이언트에서 카드가 보이는지는 클라이언트의 MCP Apps 지원 여부에 달려 있습니다.

카드는 본문 전체를 불러오기 위해 앱 전용 툴 `velog_get_draft`를 씁니다. MCP Apps를 지원하는 클라이언트는 이 툴을 모델에게 보여주지 않습니다.

### 개발 중인 버전으로 써 보려면 (로컬 빌드)

초안 미리보기 카드는 0.24.0부터 npm 패키지에 들어 있어 [클라이언트별 설정](#클라이언트별-설정)의 `npx` 설정 그대로 동작합니다. 아직 배포되지 않은 main 브랜치의 변경을 써 보려면 저장소를 직접 빌드하세요. 빌드에는 Node.js 20 이상이 필요합니다.

```bash
git clone https://github.com/seongwon030/velog_mcp.git
cd velog_mcp
npm install
npm run build
```

그다음 Claude Desktop 설정에서 `npx` 대신 빌드 결과물을 가리키세요. 경로는 절대 경로로 적습니다.

```json
{
  "mcpServers": {
    "velog": {
      "command": "node",
      "args": ["/절대/경로/velog_mcp/dist/index.js"]
    }
  }
}
```

nvm 등으로 Node를 설치했다면 Claude Desktop이 `node`를 찾지 못할 수 있습니다. 이때는 터미널에서 `which node`로 확인한 절대 경로를 `command`에 적으세요.

로컬 빌드도 [인증](#인증) 과정에서 저장한 `~/.velog-mcp.json`을 그대로 사용합니다.

## 클라이언트별 설정

### Claude Code

```bash
claude mcp add velog -- npx -y velog-mcp-claude
```

모든 프로젝트에서 쓰려면 사용자 범위로 추가하세요.

```bash
claude mcp add --scope user velog -- npx -y velog-mcp-claude
```

### Claude Desktop

`~/Library/Application Support/Claude/claude_desktop_config.json`에 추가합니다.

```json
{
  "mcpServers": {
    "velog": {
      "command": "npx",
      "args": ["-y", "velog-mcp-claude"]
    }
  }
}
```

### Codex CLI

```bash
codex mcp add velog -- npx -y velog-mcp-claude
```

또는 `~/.codex/config.toml`에 직접 추가합니다.

```toml
[mcp_servers.velog]
command = "npx"
args = ["-y", "velog-mcp-claude"]
```

등록 확인은 `codex mcp list`로 합니다.

## 프롬프트 (슬래시 커맨드)

자주 쓰는 작업을 MCP 프롬프트로 제공합니다. Claude Code에서는 `/mcp__velog__write_post`처럼 슬래시 커맨드로, Claude Desktop에서는 프롬프트 메뉴에서 고를 수 있습니다.

| 프롬프트 | 인자 | 설명 |
| --- | --- | --- |
| `write_post` | `topic`(필수), `tags`, `tone` | 비슷한 글을 찾아본 뒤 초안 작성 |
| `pre_publish_review` | `draft_id`(필수) | 초안의 형식 점검과 제목·요약·태그 개선 제안 |
| `trend_brief` | `timeframe` | 트렌딩 포스트를 주제별로 묶어 브리핑 |
| `topic_ideas` | `focus_tags` | 내 글 성과와 주간 트렌딩을 바탕으로 글감 최대 3개 제안 |
| `monthly_review` | `month` | 월별 총조회수와 일평균, 인기 글, 유입과 기기를 요약하고 다음 달에 해볼 일 2개 제안 |
| `blog_review` | `days`, `min_age_days` | 두 기간의 조회수 비교와 오래된 인기 글의 본문 검토 |
| `commits_to_post` | `repo_path`, `since`, `tone` | 최근 커밋과 diff로 기술 블로그 초안 작성 |

`tone`에는 "해요체", "합쇼체", "반말 회고체"처럼 원하는 말투를 적습니다. 생략하면 말투를 따로 지정하지 않습니다.

초안을 만드는 프롬프트는 사용자가 공개/비공개를 고르기 전까지 발행하지 않도록 지시합니다.

### 발행 전 초안 점검

초안을 만든 대화에서 “이 초안 발행 전에 점검해 줘”라고 요청하세요. 형식만 확인하려면 `velog_check_draft`에 초안 작성 결과의 `draft_id`를 전달합니다. Claude Code에서는 `/mcp__velog__pre_publish_review`에 같은 ID를 입력하면 개선안까지 받을 수 있습니다.

- **먼저 고칠 항목**에는 빈 제목·본문, 목적지가 빈 링크, 닫히지 않은 코드 블록이 표시됩니다. 본문 문제에는 원본 마크다운의 줄 번호가 붙습니다.
- **개선 제안**에서는 요약·태그 누락, 중복 태그, 소제목 단계 건너뜀, 이미지 대체 텍스트 누락을 확인합니다.
- **프롬프트**는 제목 후보 2개, 요약문 1개와 관련 태그를 제안합니다. 근거가 부족하면 확인할 내용을 질문합니다.

점검은 현재 세션의 미발행 초안만 대상으로 합니다. Velog 로그인 없이 실행할 수 있고 초안을 바꾸거나 발행하지 않습니다. 발행 버튼은 점검 여부와 관계없이 사용할 수 있습니다. 링크 접속 여부와 검색 순위는 확인하지 않습니다.

### 다음 글감 찾기

Claude Code에서 `/mcp__velog__topic_ideas`를 실행하세요. 관심 분야를 좁히려면 `focus_tags`에 `React, TypeScript`처럼 태그를 적습니다. 지정한 태그가 하나라도 있는 트렌딩 글을 참고합니다.

1. 한국 시간으로 어제까지 30일과 직전 30일을 비교해 조회수 증가 건수가 큰 내 공개 글을 찾습니다.
2. 주간 트렌딩 상위 20개와 대조하고, 내 공개 글 제목을 최대 150개 확인해 중복을 거릅니다. 같은 태그라도 새로운 질문에 답하는 후속편은 추천할 수 있습니다.
3. 글감마다 추천 이유, 관련 글 링크, 기존 글과의 차이, 제목 후보 2개와 목차를 제시합니다. 내가 주제를 고르면 해당 글의 초안을 만듭니다. 자동으로 발행하지 않습니다.

통계 조회가 실패하거나 관련 글의 조회수 증가를 확인할 수 없으면 **트렌딩 기반**이라고 표시합니다. 제목만으로는 본문이 겹치는지 완전히 확인하기 어렵습니다. 참고할 트렌딩 글이 없으면 추천을 중단합니다.

## 툴 목록

모든 툴에는 MCP annotations(`readOnlyHint`, `destructiveHint` 등)가 붙어 있습니다. 클라이언트는 이를 보고 조회 툴은 바로 실행하고, 삭제·수정 툴에는 경고를 띄울 수 있습니다.

<details>
<summary><strong>포스트</strong> (10개)</summary>

| 툴 | 설명 |
| --- | --- |
| `velog_draft_post` | 포스트 초안 생성 |
| `velog_check_draft` | 세션 초안의 메타데이터와 마크다운 형식을 로컬에서 점검 |
| `velog_publish_post` | 초안을 Velog에 발행 |
| `velog_list_posts` | 포스트 목록 조회. `public_only: true`로 공개 글만 조회 가능 |
| `velog_get_post` | 특정 포스트 전체 내용 조회 (조회수 포함). `public_only: true`로 공개 글만 조회 가능 |
| `velog_update_post` | 기존 포스트 수정 |
| `velog_delete_post` | 포스트 삭제 |
| `velog_upload_image` | 로컬 이미지를 Velog CDN에 업로드 |
| `velog_import_from_github` | GitHub 블로그 마크다운을 Velog 초안으로 가져오기 |
| `velog_git_to_post` | git 커밋 이력과 diff를 분석해 블로그 초안 프롬프트 생성 |

</details>

<details>
<summary><strong>시리즈</strong> (5개)</summary>

| 툴 | 설명 |
| --- | --- |
| `velog_list_series` | 내 시리즈 목록 조회 |
| `velog_create_series` | 새 시리즈 생성 |
| `velog_update_series` | 시리즈 이름 수정 (URL과 글 순서 유지) |
| `velog_append_to_series` | 포스트를 시리즈에 추가 |
| `velog_delete_series` | 시리즈 삭제 |

</details>

<details>
<summary><strong>댓글</strong> (4개)</summary>

| 툴 | 설명 |
| --- | --- |
| `velog_get_comments` | 포스트 댓글 목록 조회 (대댓글 포함) |
| `velog_write_comment` | 댓글 또는 대댓글 작성 |
| `velog_update_comment` | 댓글 수정 |
| `velog_delete_comment` | 댓글 삭제 |

</details>

<details>
<summary><strong>좋아요</strong> (2개)</summary>

| 툴 | 설명 |
| --- | --- |
| `velog_like_post` | 포스트 좋아요 |
| `velog_unlike_post` | 포스트 좋아요 취소 |

</details>

<details>
<summary><strong>탐색</strong> (5개)</summary>

| 툴 | 설명 |
| --- | --- |
| `velog_search_posts` | 키워드로 포스트 검색 |
| `velog_get_trending` | 트렌딩 포스트 조회 (day / week / month / year) |
| `velog_trend_report` | 트렌딩 포스트 분석 리포트 |
| `velog_topic_research` | 트렌딩 태그 × 내 포스트 교차분석으로 아직 안 쓴 인기 주제 발굴 |
| `velog_get_rss` | 특정 유저의 RSS 피드 조회 (인증 불필요) |

</details>

<details>
<summary><strong>내 계정</strong> (7개)</summary>

| 툴 | 설명 |
| --- | --- |
| `velog_get_stats` | 내 블로그 전체 또는 한 편의 기간별 조회수·유입 경로·기기 통계 |
| `velog_monthly_report` | 지난달 또는 지정한 달의 통계와 전월 대비 변화 |
| `velog_performance_report` | 내 블로그의 조회수 증감과 검토할 공개 글 최대 3개 |
| `velog_list_tags` | 내 태그 목록과 태그별 포스트 수 조회 |
| `velog_list_temp_posts` | 임시저장 포스트 목록 조회 |
| `velog_get_notifications` | 읽지 않은 알림 수 조회 (읽음 상태 유지) |
| `velog_get_reading_list` | 읽을 목록(북마크) 조회 |

</details>

## 내 통계

`velog_get_stats`는 로그인한 계정의 [Velog 내 통계](https://velog.io/stats)를 읽습니다. 인자 없이 호출하면 한국 시간으로 오늘을 포함한 최근 7일을 일별로 보여 줍니다.

| 질문 | 도구 입력 예시 |
| --- | --- |
| 최근 30일 동안 어떤 글을 많이 읽었어? | `{"days":30}` |
| 오늘 몇 시에 조회수가 가장 높았어? | `{"days":1,"interval":"hour"}` |
| 12월 첫째 주에 어디에서 들어왔어? | `{"start_date":"2026-12-01","end_date":"2026-12-07"}` |

- `days`와 날짜 쌍 중 하나를 선택합니다. 시작일과 종료일을 모두 포함하며 미래 날짜는 사용할 수 없습니다. 일별(`day`)은 최대 731일, 시간별(`hour`)은 최대 30일입니다.
- 한 편만 보려면 `velog_list_posts`나 인기 글 결과의 `post_id`를 함께 전달합니다. 이때 해당 글의 이전 주소로 들어온 조회도 합산됩니다.
- 블로그 전체 조회에는 주소별 인기 글이 최대 50개 포함됩니다. 다음 페이지는 같은 기간에 `offset`으로 `next_offset` 값을 전달합니다. 값이 `null`이면 마지막 페이지입니다.
- 조회수는 글마다 같은 IP의 하루 첫 조회만 셉니다. 오늘 수치는 진행 중이며, 2026년 12월 21일 이전 유입 경로와 기기는 알 수 없습니다.

### 조회수 그래프

> 개발 버전에서 지원합니다. npm 0.26.0을 사용 중이라면 [로컬 빌드](#개발-중인-버전으로-써-보려면-로컬-빌드)로 확인하세요.

“내 블로그의 최근 7일 조회수를 그래프로 보여 줘” 또는 “오늘 이 글의 시간대별 조회수를 보여 줘”라고 요청하세요. 블로그 전체와 내 글 한 편 모두 `velog_get_stats`로 조회합니다.

- **MCP Apps 지원 클라이언트**에서는 그래프에 마우스를 올리거나 화면을 터치해 정확한 날짜와 조회수를 확인합니다. 그래프에 초점을 두고 방향키를 누르거나 아래의 이전·다음 버튼을 눌러도 됩니다.
- **Codex CLI 등 텍스트 환경**에서는 결과의 `trend_text`를 사용합니다. 모델이 생략했다면 “통계 결과의 trend_text를 그대로 보여 줘”라고 요청하세요.

예를 들어 일주일간 240회 조회됐고 12월 26일에 80회로 가장 많았다면 다음처럼 표시됩니다.

```text
12.22–12.28 KST · 일별 ▁▃▂▅█▄▁ · 총 240회 · 최고 12.26 80회
```

왼쪽이 가장 이른 시점이고 그래프 안의 `·`는 0회입니다. 시점이 32개를 넘으면 한 줄 그래프만 32구간으로 나누고 각 구간의 최고 조회수를 표시합니다. 카드와 원본 데이터는 모든 시점을 유지합니다. 최고점이 여러 개라면 가장 이른 시점을 표시하고, 모두 0회라면 최고점을 생략합니다.

### 성과 비교와 글 개선

`velog_performance_report`는 한국 시간으로 **어제까지 30일과 그 직전 30일**을 비교합니다. 예를 들어 `{"days":14,"min_age_days":90}`을 전달하면 2주씩 비교하고, 발행일과 마지막 수정일 중 늦은 날로부터 90일 이상 지난 글을 추천합니다.

- `days`는 1~90일, `min_age_days`는 1일 이상입니다. 기본값은 각각 30일과 180일입니다.
- 전체 조회수는 블로그 전체 집계입니다. 글별로는 각 기간 상위 50개 경로 중 현재 본인 공개 글로 확인된 주소를 비교합니다. 주소 변경 전 조회수는 합산하지 않습니다.
- 순위가 잘려 확인할 수 없는 조회수와 증감은 `null`입니다. 이전 조회수가 0이면 증감 건수만 계산하고 증감률은 `null`로 둡니다.
- 최근 상위 10개 경로에서 경과일 조건을 충족한 공개 글을 조회수순으로 최대 3개 추천합니다. 보고서에 글 본문은 들어가지 않습니다.

본문까지 검토하려면 Claude Code에서 `/mcp__velog__blog_review`를 실행하세요. 추천된 글만 읽고 문단이나 코드 예시를 근거로 개선안을 제시합니다. 글을 수정하거나 발행하지 않습니다.

### 월간 블로그 회고

Claude Code에서 `/mcp__velog__monthly_review`를 실행하면 한국 시간 기준 **지난달과 그 전월**을 비교하고 다음 달에 해볼 일 2개와 효과를 확인할 지표를 제안합니다. 수치만 필요하면 `velog_monthly_report`를 호출하세요. 두 기능 모두 `month`에 이미 끝난 달을 지정할 수 있습니다. 예를 들어 `{"month":"2026-03"}`은 3월 1~31일과 2월 1~28일을 비교합니다.

- 월별 총조회수와 일평균을 함께 봅니다. 예를 들어 2월 2,940회에서 3월 3,100회로 늘어도 하루 평균은 105회에서 100회로 줄어듭니다.
- 조회수가 가장 높았던 날과 인기 공개 글 최대 5개를 보여 줍니다. 최고일이 여러 날이면 첫날을 표시하며, 조회수가 0이면 최고일은 없습니다.
- 각 달 상위 50개 경로에서 현재 주소가 확인된 본인 공개 글만 비교합니다. 순위 밖이라 조회수를 알 수 없으면 `null`로 표시합니다. 전월 조회수가 0이면 증감률을 계산하지 않습니다.
- 유입 경로 상위 5개와 기기별 조회수는 2026년 12월 21일부터 확인할 수 있습니다. `breakdown_period`에 실제 집계 범위가 표시됩니다. 일부 자료를 받지 못했다면 `notes`를 확인하세요.

회고는 요청할 때만 실행합니다. 글 본문을 읽거나 초안을 생성하거나 발행하지 않습니다.

## Velog v3 사용 시 주의할 점

- 공개 글 목록·본문·댓글은 `username`을 지정하면 계정 설정 없이 조회할 수 있습니다. 생략하면 로그인한 사용자의 글을 조회합니다.
- 시리즈 생성 시 `description`은 생략하세요. 기존 시리즈의 `url_slug` 변경과 설명 저장은 지원 여부를 확인하지 못해 요청 전에 중단합니다. 시리즈에 글을 추가할 때 이미 다른 시리즈에 속한 글은 옮기지 않습니다.
- 글 수정에서 생략한 공개 범위와 임시저장 상태는 유지합니다. 비공개 글을 공개로 전환할 때도 본문과 공개 범위를 확인하세요.
- Velog에서 추가 인증을 요구하면 웹에서 확인하세요. 발행·수정·삭제 결과를 확인할 수 없는 경우에는 재시도 전에 실제 글 목록을 먼저 확인하세요.

## git 커밋 → 블로그 초안

최근 커밋 이력과 diff를 분석해 Claude가 한국어 기술 블로그 포스트를 자동으로 작성합니다.

```text
나: "오늘 작업한 커밋들로 벨로그 포스트 작성해줘"
나: "지난 10개 커밋 기반으로 블로그 글 써줘"
나: "v0.19.0 태그 이후 변경사항으로 포스트 초안 만들어줘"
```

| 파라미터 | 설명 | 기본값 |
| --- | --- | --- |
| `repo_path` | 분석할 로컬 git 저장소 경로 | 현재 디렉터리 |
| `commits` | 가져올 최근 커밋 수 | 5 |
| `since` | 특정 커밋·태그 이후 범위 지정 (예: `v0.19.0`, `HEAD~10`) | 없음 |
| `include_diff` | 코드 diff 포함 여부 | `true` |
| `max_diff_lines` | diff에서 가져올 최대 줄 수 | 200 |
| `tags` | 포스트에 넣을 태그 힌트 | 파일 확장자로 자동 추론 |

## GitHub 블로그 마이그레이션

Jekyll, Hugo 등 front matter가 있는 마크다운을 지원합니다. `dry_run: true`로 먼저 미리보기를 확인하세요.

```text
나: "내 깃허브 블로그 _posts 폴더 글들을 벨로그 초안으로 옮겨줘"
```

- 상대 경로 이미지는 GitHub raw URL로 자동 변환합니다.
- Private 저장소는 `github_token` 파라미터로 접근합니다.

### GitHub API 한도 초과 시

토큰 없이 사용하면 시간당 60회 제한이 있습니다. `dry_run: true` 한 번만으로도 한도의 상당 부분이 소진될 수 있습니다.

한도를 초과하면 `github_token`을 발급해 전달하세요. 토큰을 전달하면 한도가 시간당 5,000회로 올라갑니다.

**토큰 발급**: GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token

- 공개 저장소: 스코프 없이 생성해도 되지만, **`public_repo`를 체크하면 확실합니다**.
- 비공개 저장소: `repo`를 체크하세요.

## 인증

공개 글 검색과 조회에는 토큰이 필요 없습니다. 내 통계 조회, 글 관리, 발행에는 Velog 계정을 연결하세요.

1. Velog에 로그인한 뒤 Chrome 개발자 도구에서 **Application → Cookies → `https://velog.io`**를 엽니다.
2. 터미널에서 `npx -p velog-mcp-claude velog-mcp-setup`을 실행합니다.
3. 터미널 안내에 따라 `access_token`과 `refresh_token` 값을 차례로 입력합니다. 토큰은 채팅에 붙여 넣지 마세요.
4. 인증이 끝나면 Claude Desktop이나 Codex CLI에 자동으로 등록할 수 있습니다. 이미 등록했다면 해당 질문에 `n`을 입력하세요.

| 토큰 | 유효 기간 | 만료되면 |
| --- | --- | --- |
| `access_token` | 약 24시간 | Velog 서버가 자동 갱신 |
| `refresh_token` | 약 30일 | `npx -p velog-mcp-claude velog-mcp-setup` 재실행 |

## 주의사항

- 초안(draft)은 MCP 서버 세션 메모리에 저장됩니다. 서버를 다시 시작하면 사라지고, 24시간이 지나면 자동으로 만료됩니다.
- 초안을 보존하려면 `velog_publish_post(is_private: true)`로 비공개 저장하세요.

## 기능 제안

원하는 기능이 있으면 [기능 제안 이슈](https://github.com/seongwon030/velog_mcp/issues/new?template=feature_request.md)로 남겨 주세요. 먼저 [로드맵](./roadmap.md)과 [기존 이슈](https://github.com/seongwon030/velog_mcp/issues)에 같은 제안이 있는지 확인하고, 있으면 👍 반응이나 댓글로 의견을 보태 주세요.

링크로 열면 제목 앞에 `[기능 제안]`이 붙고 아래 양식이 자동으로 채워집니다. 각 칸을 채워 주시면 검토가 빠릅니다.

```markdown
## 하고 싶은 일
Claude에게 어떤 요청을 했을 때 무엇이 되길 원하는지
예) "내 시리즈 글 순서를 발행일 순으로 바꿔줘"

## 지금 불편한 점
현재 툴로는 왜 안 되는지, 어떻게 우회하고 있는지

## 참고 (선택)
Velog 웹에서 같은 동작을 하는 화면, 관련 API 요청 등
```

Velog 비공개 API에 없는 동작이거나 대량 발행·스팸처럼 정상적인 블로그 활동 범위를 벗어나는 기능은 구현하지 않을 수 있습니다.
