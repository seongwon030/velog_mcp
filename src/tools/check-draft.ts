import type { Nodes } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { z } from "zod";
import { getDraft } from "./draft.js";

export const checkDraftInput = z
  .object({
    draft_id: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{8}$/),
  })
  .strict();

interface Issue {
  code: string;
  message: string;
  line?: number;
}

// 원문 대신 일반 텍스트만 남긴다. 코드, HTML, 링크, 이미지 노드는 복사하지 않는다.
function prose(node: Nodes): string {
  switch (node.type) {
    case "text":
      return node.value;
    case "root":
    case "paragraph":
    case "heading":
    case "strong":
    case "emphasis":
      if (node.children.some((n) => n.type === "html")) return "";
      return node.children.map(prose).join(node.type === "root" ? " " : "");
    default:
      return "";
  }
}

function excerpt(node: Nodes, max: number, singleParagraph = false) {
  // URL 일부가 강조 구문으로 분리될 수 있으므로 텍스트를 합친 뒤 제거한다.
  const text = prose(node)
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const chars = Array.from(text);
  if (singleParagraph) max = Math.min(max, Math.floor(chars.length / 2));
  if (!max) return "";
  return chars.length > max ? `${chars.slice(0, max).join("")}…` : text;
}

export function checkDraft({ draft_id }: z.infer<typeof checkDraftInput>) {
  const draft = getDraft(draft_id);
  const fixes: Issue[] = [];
  const suggestions: Issue[] = [];
  const tags = draft.tags.map((tag) => tag.trim()).filter(Boolean);
  // GitHub 가져오기의 front matter는 대괄호 안의 값을 목록으로 해석할 수 있다.
  const title = typeof draft.title === "string" ? draft.title.trim() : "";
  const description =
    typeof draft.short_description === "string"
      ? draft.short_description.trim()
      : "";
  if (!title)
    fixes.push({
      code: "empty_title",
      message: "글의 주제를 드러내는 제목을 입력하세요.",
    });
  if (!draft.body.trim())
    fixes.push({ code: "empty_body", line: 1, message: "본문을 작성하세요." });
  if (!description)
    suggestions.push({
      code: "missing_description",
      message: "독자가 얻을 내용을 한 문장으로 요약하세요.",
    });
  if (!tags.length)
    suggestions.push({
      code: "missing_tags",
      message: "본문의 핵심 기술이나 주제를 태그로 추가하세요.",
    });
  if (new Set(tags.map((tag) => tag.toLowerCase())).size < tags.length)
    suggestions.push({
      code: "duplicate_tags",
      message: "대소문자와 공백만 다른 중복 태그를 정리하세요.",
    });

  // 파서가 인정한 여닫는 울타리만 센다. 들여쓰기 코드나 예시 속 기호는 제외된다.
  const unclosed = new Set<number>();
  const tree = fromMarkdown(draft.body, {
    mdastExtensions: [
      {
        enter: {
          codeFencedFence(token) {
            const opening = this.tokenStack.at(-1)?.[0].start.line;
            if (opening === token.start.line) unclosed.add(opening);
            else if (opening !== undefined) unclosed.delete(opening);
          },
        },
      },
    ],
  });

  const headings: string[] = [];
  let hasHtmlCode = false;
  let level = 1; // 포스트 제목
  function inspect(node: Nodes) {
    const line = node.position?.start.line;
    if ("url" in node && !node.url.trim())
      fixes.push({
        code: "empty_link",
        line,
        message: "비어 있는 링크 또는 이미지 주소를 입력하세요.",
      });
    switch (node.type) {
      case "html":
        // HTML 코드 영역은 여러 마크다운 블록으로 나뉠 수 있어 발췌에서 제외한다.
        if (/<(?:code|pre|script|style|textarea)\b/i.test(node.value))
          hasHtmlCode = true;
        break;
      case "heading": {
        if (node.depth > level + 1)
          suggestions.push({
            code: "heading_jump",
            line,
            message: `H${level}에서 H${node.depth} 단계로 건너뛰었습니다. H${level + 1} 단계가 필요한지 확인하세요.`,
          });
        level = node.depth;
        const heading = excerpt(node, 100);
        if (heading && headings.length < 12) headings.push(heading);
        break;
      }
      case "image":
      case "imageReference":
        if (!node.alt?.trim())
          suggestions.push({
            code: "missing_alt",
            line,
            message: "이미지의 내용을 설명하는 대체 텍스트를 적어 주세요.",
          });
        break;
      case "code":
        if (line && unclosed.has(line))
          fixes.push({
            code: "unclosed_fence",
            line,
            message:
              "코드 끝에 시작 기호와 같은 종류의 닫는 기호를 추가하세요.",
          });
        break;
    }
    if ("children" in node) node.children.forEach(inspect);
  }
  inspect(tree);
  const first =
    tree.children[0]?.type === "heading" ? tree.children[1] : tree.children[0];
  const intro =
    !hasHtmlCode && first?.type === "paragraph"
      ? excerpt(first, 200, tree.children.length === 1)
      : "";
  return {
    draft_id,
    fixes,
    suggestions,
    context: {
      title: excerpt(fromMarkdown(title), 150),
      short_description: excerpt(fromMarkdown(description), 250),
      tags: tags
        .slice(0, 10)
        .map((tag) => excerpt(fromMarkdown(tag), 50))
        .filter(Boolean),
      headings: hasHtmlCode ? [] : headings,
      intro,
    },
  };
}
