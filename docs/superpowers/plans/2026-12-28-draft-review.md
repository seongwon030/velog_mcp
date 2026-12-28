# 발행 전 초안 점검 Implementation Plan

> For agentic workers, use superpowers:executing-plans.

**Goal** — 초안 전체의 형식과 공개 전 확인할 사항을 읽기 전용으로 점검하고 사용자가 선택한 프롬프트에서 제목과 요약 개선안을 제시한다.

**Architecture** — `getDraft`로 세션의 초안을 읽고 마크다운 구문 트리로 위치를 찾는다. 도구가 반환한 제한된 맥락과 점검 결과만 프롬프트에서 사용한다.

**Tech Stack** — Node.js 18+, TypeScript, mdast-util-from-markdown, Zod, Vitest.

**Spec** — 승인한 5단계 설계에 따라 제목·본문·요약·태그·소제목 단계·이미지 설명·링크 목적지·코드 블록을 점검하고 수정 사항과 제안을 나눈다. 프롬프트는 제목 후보 2개, 요약 1개, 관련 태그를 제안하며 근거가 부족하면 질문한다.

## Global Constraints

본문 전체와 코드, 링크 목적지, 이미지 주소를 결과에 담지 않는다. 외부 요청, 추가 저장, 초안 수정, 발행과 발행 차단은 수행하지 않는다. 기존 카드와 발행 흐름을 유지한다.

## Review Focus

만료와 발행 상태, 300자 이후의 오류, 코드 안의 마크다운, 민감한 원문 노출, 초안에 포함된 지시와 발행 금지를 검증한다.

## 작업

- [x] `src/__tests__/check-draft.test.ts`에 점검 항목, 위치와 노출 범위, 상태와 부작용 테스트를 만들고 실패를 확인한다.
- [x] `src/tools/check-draft.ts`와 `src/tools/index.ts`에 `checkDraft({ draft_id })`를 구현하고 단위 테스트를 통과시킨다.
- [x] `src/__tests__/prompts.test.ts`에 입력 검증, 개선안과 읽기 전용 경계 테스트를 추가하고 실패를 확인한다.
- [x] `src/index.ts`에 `velog_check_draft`를 등록하고 `src/prompts.ts`에서 `pre_publish_review`를 구현한다. 단위 테스트, 빌드, MCP stdio로 검증한다.
- [x] README와 가이드·개요·보안·로드맵에 사용법과 제한을 적고 리뷰, 전체 테스트, 린트와 변경 검토 후 로컬 커밋한다.

## 검증 결과

- 소스와 UI 테스트 218개 및 빌드, Biome 검사를 통과했다.
- Node.js 18.20.8과 20.19.5에서 MCP stdio로 초안 점검, 프롬프트 생성, 잘못된 입력 거부, 원본 보존을 확인했다.
- URL에 포함된 강조 구문, HTML 코드, 도입부 누락, 가져온 배열형 메타데이터, 빈 이미지 주소를 회귀 테스트에 포함했다.
