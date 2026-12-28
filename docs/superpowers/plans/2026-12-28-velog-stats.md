# Velog 통계 조회 Implementation Plan

> For agentic workers, use superpowers:executing-plans.

**Goal** — velog_get_stats 하나로 내 블로그와 게시글의 기간별 통계를 조회한다.

**Architecture** — src/index.ts에서 입력을 검사한다. src/tools/stats.ts는 기존 설정의 인증과 [Analytics API](https://analytics.velog.io/docs)를 사용하고 응답을 검증해 반환한다.

**Tech Stack** — Node.js 18+, TypeScript, Zod, Vitest.

**Spec** — 승인된 통합 조회 설계. 한국 시간 오늘 포함 7일이 기본이며 days 또는 날짜 쌍을 받는다. 일별 최대 731일, 시간별 최대 30일이다. post_id가 있으면 내 글만 조회하고 없으면 블로그 인기 글을 포함한다. 유입·기기별 조회수와 추이를 반환한다.

## Global Constraints

인증 쿠키는 고정 호스트에만 보낸다. 개인 통계는 저장하지 않는다. GET만 사용하고 조회 이벤트를 기록하지 않는다.

## Review Focus

KST 자정과 월 경계, 타인 글, 만료된 인증, 이름이 바뀐 글의 옛 경로, 조회수 0과 비정상 응답을 검증한다.

## 작업

- [x] src/__tests__/stats.test.ts에서 날짜 검증과 요청·응답 계약을 모의하고 npm test -- src/__tests__/stats.test.ts로 실패를 확인한다.
- [x] src/tools/stats.ts에 기간 해석, 내 글 매핑, 일별·시간별 조회 및 유입·기기·인기 글 검증을 구현하고 같은 테스트를 통과시킨다.
- [x] src/tools/index.ts와 src/index.ts에 읽기 전용 도구를 등록하고 stdio에서 기본 인자, 잘못된 입력, 응답을 확인한다.
- [x] README.md와 docs/guide.md, docs/overview.md, docs/security.md, docs/roadmap.md에 사용법과 제한을 반영한다.
- [x] npm run build, npm test, npm run lint, git diff --check 및 코드 검토를 마친다.
