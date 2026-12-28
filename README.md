# velog-mcp-claude

[![npm](https://img.shields.io/npm/v/velog-mcp-claude)](https://www.npmjs.com/package/velog-mcp-claude)
[![downloads](https://img.shields.io/npm/dt/velog-mcp-claude)](https://www.npmjs.com/package/velog-mcp-claude)
[![CI](https://github.com/seongwon030/velog_mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/seongwon030/velog_mcp/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/velog-mcp-claude)](./LICENSE)

**Claude와 Codex에서 Velog 글을 작성하고 발행할 수 있는 MCP 서버입니다.**

[Git 커밋으로 초안](./docs/guide.md#git-커밋--블로그-초안)을 만들고 [발행 전 점검](./docs/guide.md#발행-전-초안-점검)을 받아 보세요. 발행 후에는 [조회수 그래프](./docs/guide.md#조회수-그래프)와 유입 경로를 살펴보고 [다음 글감](./docs/guide.md#다음-글감-찾기)을 찾을 수 있습니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/draft-preview-dark.png">
    <img src="docs/images/draft-preview-light.png" alt="Velog 초안의 제목, 태그, 본문과 공개 범위를 확인하는 미리보기 카드" width="440">
  </picture>
  <br>
  <sub><a href="./docs/guide.md#초안-미리보기-카드-mcp-apps">초안 미리보기</a> · MCP Apps 지원 클라이언트에서 제공</sub>
</p>

## 시작하기

Node.js 18 이상이 필요합니다. 공개 글만 검색하거나 읽으려면 토큰 없이 [클라이언트에 서버를 등록](./docs/guide.md#클라이언트별-설정)하세요.

**글 발행·관리와 통계 조회**에는 계정 연결이 필요합니다. 터미널에서 아래 명령을 실행하고 [Velog 토큰](./docs/guide.md#인증)을 입력하세요.

```bash
npx -p velog-mcp-claude velog-mcp-setup
```

Claude Desktop과 Codex CLI는 설정 중에 자동 등록을 선택할 수 있습니다. Claude Code는 아래 명령으로 등록하세요.

```bash
claude mcp add velog -- npx -y velog-mcp-claude
```

> 공개 발행이나 삭제를 승인하기 전에 대상과 내용을 직접 확인하세요. [보안과 주의사항](./docs/security.md)

[사용 가이드](./docs/guide.md) · [요청 예시](./docs/guide.md#이렇게-말해-보세요) · [구현 상세](./docs/overview.md) · [로드맵](./docs/roadmap.md)

Velog 개발자 [@velopert](https://github.com/velopert)에게 운영 허락을 받은 비공식 오픈소스 프로젝트입니다. Velog 내부 API가 바뀌면 일부 기능이 중단될 수 있습니다.
