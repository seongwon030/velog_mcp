import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { ERR_TOKEN_EXPIRED, ERR_VELOG_NETWORK } from "./constants/errors.js";
import { execFileNoThrow } from "./utils/execFileNoThrow.js";

const CONFIG_PATH = path.join(os.homedir(), ".velog-mcp.json");

export interface VelogConfig {
  access_token: string;
  refresh_token: string;
}

export function loadConfig(): VelogConfig {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(
      "설정 파일이 없습니다. `npx -p velog-mcp-claude velog-mcp-setup`을 실행하세요.",
    );
  }
  try {
    const config = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
    if (
      typeof config?.access_token === "string" &&
      config.access_token.trim() &&
      typeof config.refresh_token === "string" &&
      config.refresh_token.trim()
    )
      return config;
  } catch {
    // JSON 파서 오류에 설정 파일 일부가 포함될 수 있다.
  }
  throw new Error(
    "Velog 설정 파일을 읽을 수 없습니다. 설정을 다시 실행하세요.",
  );
}

function saveConfig(config: VelogConfig): void {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), {
    mode: 0o600,
  });
  fs.chmodSync(CONFIG_PATH, 0o600);
}

export function updateTokensFromSetCookie(
  setCookieHeader: string | null,
  config: VelogConfig,
): VelogConfig {
  if (!setCookieHeader) return config;
  const updated = { ...config };
  for (const cookie of setCookieHeader.split(
    /,\s*(?=(?:access_token|refresh_token)=)/,
  )) {
    const match = cookie.match(/^(access_token|refresh_token)=([^;]+)/);
    if (match) updated[match[1] as keyof VelogConfig] = match[2];
  }
  return updated;
}

export function optionalConfig(): VelogConfig | null {
  return fs.existsSync(CONFIG_PATH) ? loadConfig() : null;
}

export function pathId(id: string) {
  if (!/^[\w-]+$/.test(id)) throw new Error("잘못된 Velog ID입니다.");
  return encodeURIComponent(id);
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";

async function request(
  path: string,
  method: Method,
  body: unknown,
  config: VelogConfig | null,
  persist = true,
) {
  const headers: Record<string, string> = {
    Accept: "application/json",
    Origin: "https://velog.io",
    Referer: "https://velog.io/",
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (config)
    headers.Cookie = `access_token=${config.access_token}; refresh_token=${config.refresh_token}`;
  const response = await fetch(`https://v3.velog.io${path}`, {
    method,
    headers,
    body: JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  }).catch(() => {
    throw new Error(ERR_VELOG_NETWORK);
  });
  if (response.status === 401) throw new Error(ERR_TOKEN_EXPIRED);
  const newConfig =
    config &&
    updateTokensFromSetCookie(response.headers.get("set-cookie"), config);
  if (
    persist &&
    newConfig &&
    (newConfig.access_token !== config?.access_token ||
      newConfig.refresh_token !== config?.refresh_token)
  )
    saveConfig(newConfig);
  if (response.status === 403 || response.status === 429) {
    const error = await response.json().catch(() => null);
    if (
      error?.code === "CHALLENGE_REQUIRED" ||
      error?.errors?.[0]?.extensions?.code === "CHALLENGE_REQUIRED"
    )
      throw new Error("Velog 웹에서 접속 인증을 완료하세요.");
  }
  if (!response.ok)
    throw new Error(`Velog 요청에 실패했습니다 (HTTP ${response.status}).`);
  return { response, newConfig };
}

async function readJson(response: Response) {
  const json = await response.json().catch(() => null);
  if (!json || typeof json !== "object")
    throw new Error("Velog 응답을 확인할 수 없습니다.");
  return json;
}

export async function rest<T>(
  path: `/api/${string}`,
  method: "GET" | "POST" | "PATCH" = "GET",
  body?: unknown,
): Promise<T> {
  const { response } = await request(path, method, body, loadConfig());
  return readJson(response);
}

export async function remove(
  resource: "posts" | "comments" | "series",
  id: string,
) {
  const { response } = await request(
    `/api/${resource}/v3/${pathId(id)}`,
    "DELETE",
    undefined,
    loadConfig(),
  );
  if (response.status !== 204)
    throw new Error("삭제 결과를 확인할 수 없습니다. 목록을 확인하세요.");
}

export async function graphql<T>(
  query: string,
  variables: Record<string, unknown> = {},
  config: VelogConfig | null = loadConfig(),
  { persist = true, allowPartialData = false } = {},
): Promise<{ data: T; newConfig: VelogConfig | null }> {
  const operationName = query.match(/(?:mutation|query)\s+(\w+)/)?.[1];
  if (!operationName) throw new Error("GraphQL 작업 이름이 필요합니다.");
  const { response, newConfig } = await request(
    "/graphql",
    "POST",
    { operationName, query, variables },
    config,
    persist,
  );
  const json = await readJson(response);
  if (json.errors?.length) {
    for (const error of json.errors) {
      if (error?.extensions?.code === "CHALLENGE_REQUIRED")
        throw new Error("Velog 웹에서 접속 인증을 완료하세요.");
      const key = error?.path?.[0];
      if (!allowPartialData || typeof key !== "string" || !json.data)
        throw new Error(
          `Velog ${operationName} 요청에 실패했습니다. 권한과 입력값을 확인하세요.`,
        );
      // 한 필드만 누락돼도 해당 글 전체를 제외하고 다른 글은 검증한다.
      delete json.data[key];
    }
  }
  if (!json.data || typeof json.data !== "object")
    throw new Error("Velog 응답에 데이터가 없습니다.");
  return { data: json.data as T, newConfig };
}

export const CURRENT_USER = "query CurrentUser { currentUser { username } }";

export async function listPages<T extends { id: string }>(
  path: "/api/series/v3" | "/api/notifications/v3",
  filter: Record<string, string>,
): Promise<T[]> {
  const params = new URLSearchParams({ ...filter, limit: "20" });
  const items: T[] = [];
  const seen = new Set<string>();
  const cursors = new Set<string>();
  while (true) {
    const page = await rest<T[]>(`${path}?${params}`);
    if (!Array.isArray(page))
      throw new Error("Velog 목록 응답을 확인할 수 없습니다.");
    for (const item of page) {
      if (!item?.id) throw new Error("Velog 페이지에 ID가 누락되었습니다.");
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
    }
    if (page.length < 20) return items;
    const cursor = page[page.length - 1].id;
    if (cursors.has(cursor)) throw new Error("Velog 페이지 커서가 반복됩니다.");
    cursors.add(cursor);
    params.set("cursor", cursor);
  }
}

// setup CLI
async function prompt(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

export async function runSetup(): Promise<void> {
  console.log("=== velog_mcp 설정 ===\n");
  console.log(
    "Velog에 로그인한 후 브라우저 DevTools → Application → Cookies에서",
  );
  console.log("access_token과 refresh_token 값을 복사하세요.\n");

  const access_token = await prompt("access_token: ");
  const refresh_token = await prompt("refresh_token: ");

  if (!access_token || !refresh_token) {
    console.error("토큰을 입력해주세요.");
    process.exit(1);
  }

  console.log("\n토큰 유효성 검증 중...");

  try {
    const { data, newConfig } = await graphql<{
      currentUser: { username: string } | null;
    }>(CURRENT_USER, {}, { access_token, refresh_token }, { persist: false });
    if (!data.currentUser?.username || !newConfig) {
      console.error(
        "유효하지 않은 토큰입니다. Velog에 로그인 상태를 확인하세요.",
      );
      process.exit(1);
    }

    saveConfig(newConfig);
    console.log(`\n완료! @${data.currentUser.username} 로 인증되었습니다.`);
    console.log(`설정 파일: ${CONFIG_PATH}`);

    await injectClaudeDesktopConfig();
    await injectCodexConfig();
  } catch (e) {
    console.error("오류:", (e as Error).message);
    process.exit(1);
  }
}

function getClaudeDesktopConfigPath(): string | null {
  const platform = process.platform;
  if (platform === "darwin") {
    return path.join(
      os.homedir(),
      "Library/Application Support/Claude/claude_desktop_config.json",
    );
  }
  if (platform === "win32") {
    return path.join(
      process.env.APPDATA ?? os.homedir(),
      "Claude/claude_desktop_config.json",
    );
  }
  if (platform === "linux") {
    return path.join(os.homedir(), ".config/Claude/claude_desktop_config.json");
  }
  return null;
}

async function injectClaudeDesktopConfig(): Promise<void> {
  const configPath = getClaudeDesktopConfigPath();
  if (!configPath) {
    console.log(
      "\nClaude Desktop config 경로를 감지할 수 없습니다. 수동으로 추가하세요.",
    );
    return;
  }

  const answer = await prompt(
    "\nClaude Desktop config에 자동으로 추가할까요? (y/n): ",
  );
  if (answer.toLowerCase() !== "y") return;

  let existing: Record<string, unknown> = {};
  if (fs.existsSync(configPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(configPath, "utf-8")) as Record<
        string,
        unknown
      >;
    } catch {
      // 파싱 실패 시 빈 객체로 시작
    }
  }

  const mcpServers = (existing.mcpServers ?? {}) as Record<string, unknown>;
  mcpServers.velog = {
    command: "npx",
    args: ["-y", "velog-mcp-claude"],
  };
  existing.mcpServers = mcpServers;

  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(existing, null, 2));

  console.log(`Claude Desktop config 업데이트 완료: ${configPath}`);
  console.log("Claude Desktop을 재시작하면 velog_mcp 툴이 활성화됩니다.");
}

async function injectCodexConfig(): Promise<void> {
  const { exitCode: codexInstalled } = await execFileNoThrow("codex", [
    "--version",
  ]);
  if (codexInstalled !== 0) return;

  const answer = await prompt("\nCodex CLI에 자동으로 추가할까요? (y/n): ");
  if (answer.toLowerCase() !== "y") return;

  const { exitCode, stderr } = await execFileNoThrow("codex", [
    "mcp",
    "add",
    "velog",
    "--",
    "npx",
    "-y",
    "velog-mcp-claude",
  ]);

  if (exitCode !== 0) {
    console.log(
      "\nCodex 자동 등록에 실패했습니다. ~/.codex/config.toml에 직접 추가하세요:",
    );
    console.log(
      '\n[mcp_servers.velog]\ncommand = "npx"\nargs = ["-y", "velog-mcp-claude"]\n',
    );
    if (stderr.trim()) console.log(stderr.trim());
    return;
  }

  console.log("Codex CLI 등록 완료. `codex mcp list`로 확인할 수 있습니다.");
}
