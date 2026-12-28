# 조회수 그래프 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 통계 한 번으로 MCP Apps 카드와 CLI 한 줄 그래프를 제공한다.

**Architecture:** 서버와 카드가 날짜 표기와 최고점 계산을 공유한다. UI는 기존 JSON 결과만 읽고 빌드 때 별도 HTML로 묶는다.

**Tech Stack:** TypeScript, MCP Apps, SVG, esbuild, Vitest, jsdom

**Spec:** [승인한 설계](../specs/2026-12-29-stats-chart-design.md)

## Global Constraints

- 기존 입력과 JSON 한 건, 원본 trend, KST, Node.js 18 이상을 유지한다.
- 통계 재요청, 외부 리소스, 저장, 변경 동작을 추가하지 않는다.

## Review Focus

- 연도 경계의 시간별 값에 연도와 시각을 표시한다.
- 긴 기간의 첫 값과 끝 값이 모두 32구간에 포함된다.
- 최고점 동률은 첫 시점, 전부 0이면 없음으로 표시한다.
- 제목을 텍스트로 쓰고 오류로 바뀌면 이전 카드가 사라진다.
- 초안과 통계 리소스의 URI와 권한이 섞이지 않는다.

### Task 1: 통계 응답

- [x] `src/__tests__/stats.test.ts`와 `src/__tests__/stats-chart.test.ts`에 `expect(result.trend_text).toContain("·")`, `expect(bars).toHaveLength(32)`, `expect(peakIndex(points)).toBe(0)` 및 위 경계 조건을 추가한다.
- [x] `npm test -- stats`에서 새 검사 실패를 확인한다.
- [x] `src/stats-chart.ts`에 `peakIndex(points: Point[]): number`, `trendText(stats: Trend): string`과 날짜 표기를 구현한다. `src/tools/stats.ts`에서 결과에 trend_text를 추가한다.
- [x] 같은 테스트를 통과하고 기존 요청 횟수와 응답을 확인한다. 통계 로직을 커밋한다.

### Task 2: 통계 카드와 연결

- [x] `ui/__tests__/stats-chart.test.ts`에서 `expect(card.hidden).toBe(true)`로 오류 전환을, 선택 시점과 SVG 좌표로 키보드·터치·단일 지점·장기간을 검사한다. `src/__tests__/resources.test.ts`에서 두 리소스와 CSP를 구분한다.
- [x] `npm test -- stats-chart resources`에서 새 검사 실패를 확인한다.
- [x] `ui/stats-chart.{html,css,ts}`에서 도구 결과로 SVG를 렌더링한다. `scripts/build-ui.mjs`, `src/resources.ts`, `src/index.ts`에 `ui://velog/stats-chart`를 연결한다.
- [x] README와 가이드·구현 상세·로드맵에 표시 조건을 반영한다.
- [x] `npm run build`, `npm run lint`, `npm test` 성공과 stdio 결과, 빌드된 카드의 밝은 화면·어두운 화면·좁은 화면을 확인한 뒤 커밋한다.
