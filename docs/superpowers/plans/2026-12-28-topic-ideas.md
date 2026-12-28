# 성과 기반 글감 추천 Implementation Plan

> For agentic workers, use superpowers:executing-plans.

**Goal** — 기존 `topic_ideas`에서 조회수가 늘어난 내 글과 주간 트렌딩을 연결해 글감과 목차를 제안한다.

**Architecture** — `velog_performance_report`에서 조회수 증감을, `velog_trend_report`에서 참고할 공개 글과 태그를 가져온다. `velog_list_posts`에 공개 글 전용 옵션을 추가해 이미 쓴 글을 확인한다. 주제의 차이와 추천 근거는 프롬프트에서 판단한다.

**Tech Stack** — TypeScript, MCP, Zod, Vitest.

**Spec** — 한국 시간 어제까지 30일과 직전 30일을 비교한다. 조회수가 늘어난 글과 트렌딩을 대조하고 중복을 거른다. 글감은 최대 3개, 각각 제목 후보 2개와 목차, 실제 근거를 첨부한다. 사용자가 고른 뒤에만 초안을 작성한다.

## Global Constraints

기존 `focus_tags`와 글 목록 기본 동작은 유지한다. 비공개 글과 임시저장 글은 후보에서 제외한다. 발행하지 않는다.

## Review Focus

순위 밖의 미확인 수치, 상승한 글 없음, 인증 실패, 관심 태그 일치 여부, 기존 글과 차이가 없는 추천을 확인한다.

## 작업

- [x] `src/__tests__/v3.test.ts`에서 공개 목록의 쿠키 생략, 비공개·임시저장 제외, 커서 동작을 검증하고 실패를 확인한다.
- [x] `src/tools/list.ts`와 `src/index.ts`의 `velog_list_posts`에 선택 인자 `public_only`를 추가하고 기존 테스트와 함께 통과시킨다.
- [x] `src/__tests__/prompts.test.ts`에 추천 기준, 근거 부족, 태그 입력, 초안 선택 조건을 검증하는 테스트를 추가하고 실패를 확인한다.
- [x] `src/prompts.ts`에서 `topic_ideas` 메시지를 변경한 뒤 두 테스트 파일을 다시 실행한다.
- [x] README와 가이드, 개요, 로드맵에 사용법과 한계를 기록한다. 빌드, 전체 테스트, 린트, MCP stdio와 변경 내역을 검증하고 로컬 커밋한다.

## 검증 결과

- 소스와 UI 테스트 196개, 빌드, 린트, 합성 데이터 MCP stdio 검증을 통과했다.
- 실제 공개 블로그의 글 목록 두 페이지를 쿠키 없이 조회했다. 개인 통계와 실제 모델의 추천 품질은 검증 범위에서 제외했다.
- 공개 글을 찾을 수 없는 꽉 찬 페이지에서는 비공개 글 ID를 커서로 내보내지 않고 조회 한계를 알린다.
