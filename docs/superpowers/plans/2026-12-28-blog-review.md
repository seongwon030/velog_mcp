# 블로그 성과 분석과 글 개선 추천 Implementation Plan

> For agentic workers, use superpowers:executing-plans.

**Goal** — 내 블로그의 조회수 변화를 계산하고, 아직 읽히는 오래된 글에 대해 근거가 있는 개선안을 제안한다.

**Architecture** — 통계 집계와 공개 글 검증은 도구가 담당한다. 본문 검토는 사용자가 선택한 프롬프트로 분리한다.

**Tech Stack** — Node.js 18+, TypeScript, Zod, Vitest.

**Spec** — 한국 시간 어제까지 30일과 직전 30일을 비교한다. 1~90일을 지원한다. 각 기간 상위 50개 경로를 비교하고 최근 상위 10개 중 발행과 수정 후 모두 180일 이상 지난 본인 공개 글을 조회수순으로 최대 3개 제안한다. 경과일은 조정할 수 있다.

## Global Constraints

계정, 본문, 통계는 저장하지 않는다. 비공개 글과 본문은 보고서에서 제외한다. 변경 도구는 호출하지 않는다.

## Review Focus

기간 경계, 이전 조회수 0, 순위 누락, 최근 수정과 공개 범위, 부분 조회 실패를 검증한다.

## 작업

- [x] src/__tests__/performance-report.test.ts에서 합성 데이터로 비교와 후보 선정 실패를 확인한다.
- [x] src/tools/stats.ts에서 두 기간의 순위를 조회하고 src/tools/performance-report.ts에서 글의 공개 여부와 활동 날짜를 확인한다. 같은 테스트를 재실행한다.
- [x] src/__tests__/prompts.test.ts에 읽기 전용 검토 절차와 인자 검증을 추가하고 src/prompts.ts에서 blog_review를 구현한다.
- [x] src/tools/index.ts와 src/index.ts에 velog_performance_report를 연결하고 stdio로 검증한다.
- [x] README.md, docs/guide.md, docs/overview.md, docs/roadmap.md에 예시와 한계를 기록하고 전체 테스트, 빌드, 린트, 변경 검토를 수행한다.

## 검증 결과

- 공개 글 정보 조회에서 일부 글에만 GraphQL 오류가 있으면 해당 글을 제외하고 나머지를 검증한다. 요청 전체가 실패해도 다음 묶음은 계속 조회한다.
- 추천 이후 공개 범위가 바뀌는 경우를 위해 `velog_get_post`에 선택 인자 `public_only`를 추가했다. `blog_review`는 이 옵션을 켜고 본문을 조회한다.
- 빌드, 소스와 UI 테스트 191개, Biome 검사, 합성 데이터로 실행한 MCP stdio 검증이 통과했다. 실제 계정의 성과 보고서는 인증 문제로 검증하지 못했다.
