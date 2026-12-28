#!/usr/bin/env node
import { checkHealth } from "../dist/health.js";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--write")) {
  console.error("사용법: npm run health [-- --write]");
  process.exit(1);
}
const write = args[0] === "--write";
try {
  await checkHealth(write);
  console.log("Velog 인증, 글 목록, 트렌딩 확인 완료");
  if (write) console.log("비공개 임시 글 작성 및 삭제 확인 완료");
} catch (error) {
  console.error(
    "Velog 점검 실패",
    error instanceof Error ? error.message : "요청 오류",
  );
  process.exitCode = 1;
}
