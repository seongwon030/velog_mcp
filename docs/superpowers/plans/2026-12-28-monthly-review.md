# 월간 블로그 회고 Implementation Plan

> For agentic workers, use superpowers:executing-plans.

**Goal** — 종료된 한국 달력 월과 그 전월의 수치를 비교하고 다음 달에 시도할 일 두 가지를 추천한다.

**Architecture** — 통계 요청과 일별 검증은 기존 stats.ts에서 공유한다. monthly-report.ts에서 월 경계, 일평균, 증감률과 최고일을 계산하고 성과 보고서의 공개 글 검증을 재사용한다. MCP 프롬프트에서 해석을 안내한다.

**Tech Stack** — Node.js 18+, TypeScript, Zod, Vitest.

**Spec** — 월 생략 시 지난달을 사용한다. 지정 시 종료된 YYYY-MM만 받는다. 월별 합계와 일평균을 각각 비교하고 인기 공개 글과 유입을 최대 5개씩, 기기별 건수와 집계 한계를 제공한다. 이전 값이 0일 때 증감률은 null이다.

## Global Constraints

본인 계정만 조회한다. 본문 조회, 계정·통계 추가 저장, 자동 실행, 초안 작성과 발행은 하지 않는다. 기존 도구의 입력과 응답을 유지한다.

## Review Focus

한국 시간 자정·연도 전환, 윤년·월별 일수 차이, 반올림 전 증감과 0 분모, 비공개 글과 순위 누락, 핵심 집계 실패와 부가 집계 실패의 구분을 검증한다.

## 작업

- [x] src/__tests__/monthly-report.test.ts에서 합성 응답으로 달력 경계와 통계 오류를 테스트하고 실패를 확인한다.
- [x] src/tools/stats.ts와 performance-report.ts의 집계·공개 검증을 공유하고 monthly-report.ts에 월별 계산을 구현한다. src/tools/index.ts에 내보낸 뒤 기존 통계 테스트와 함께 검증한다.
- [x] src/__tests__/prompts.test.ts에서 월 입력 검증과 읽기 전용 지시를 테스트하고 실패를 확인한다.
- [x] src/prompts.ts의 monthly_review와 src/index.ts의 velog_monthly_report를 연결하고 MCP stdio로 검증한다.
- [x] README와 가이드, 개요, 로드맵을 갱신한다. 코드 리뷰, 빌드, 전체 테스트와 린트를 거쳐 로컬 커밋한다.

## 검증 결과

- 빌드, 소스와 UI 테스트 241개, Biome 검사를 통과했다.
- 합성 데이터로 Node.js 18.20.8과 20.19.5의 MCP 월간 조회와 프롬프트, 입력 검증을 확인했다. 기존 통계 조회 및 기간 비교의 MCP 호출도 확인했다. 실제 계정은 사용하지 않았다.
- 일평균 증감률은 두 달의 조회수와 일수로 통분한 뒤 반올림한다. 두 달이 모두 31일이고 16회에서 17회로 증가하면 합계와 일평균 모두 6.3% 증가로 표시한다.
