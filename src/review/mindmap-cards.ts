/**
 * 题目来源（脑图）：背诵模式里写的题变成复习卡片。纯函数，不碰 Obsidian，单测直接跑。
 * - 节点里有 ==高亮==（或 <mark>）：填空卡，挂在这个节点；开了「加粗也遮」时加粗也算
 * - 子节点是 [x] / [ ] 的：选择题，挂在题目节点
 * - 带 🙈 的节点：问答卡，正面是它的上级，挂在 🙈 节点（一个上级下几个 🙈 就是几张）
 * 卡片按节点上的 %%rv=…%% 认（改字、挪位置都跟着）；还没有的由 assignReviewIds 补上。
 * 整张图加入复习写 frontmatter mindmap-review；只加入分支的在分支节点写 %%review%%。
 */
import { isAnswer, isReciteBold, splitMarkers, taskState } from "../inline";
import { frontmatterValue, unescapeNote } from "../markdown";
import type { MindDoc, MindNode } from "../model";
import { splitNoteTables } from "../node-table";

export const REVIEW_KEY = "mindmap-review";

export type CardKind = "cloze" | "choice" | "answer" | "table" | "note";

export interface TableRowPayload {
  headers: string[];
  cells: string[];
  clozeIndex: number;
  cellIndex: number;
  ctxFp: string;
  ansFp: string;
}

export interface NoteParaPayload {
  markdown: string;
  ctxFp: string;
  ansFp: string;
}

export interface MapCard {
  kind: CardKind;
  node: MindNode;
  /** 卡片 id：节点卡为 <rv>:c|q|a，表格行卡为 t:<hash>:<clozeIndex>，段落卡为 p:<hash> */
  id: string | null;
  /** 在图/笔记里的先后（新卡按它出） */
  order: number;
  table?: TableRowPayload;
  para?: NoteParaPayload;
}

const KIND_CODE: Record<"cloze" | "choice" | "answer", string> = { cloze: "c", choice: "q", answer: "a" };

/** 节点里有没有能挖空的高亮：==文字==、==🔴文字==、<mark …>文字</mark> */
const CLOZE_RE = /==(?!\s)[^=\n]+?==|<mark\b[^>]*>[\s\S]*?<\/mark>/i;
/** 加粗：**文字**、__文字__、<b> / <strong>（开了「加粗也遮」才算挖空） */
const BOLD_RE = /\*\*(?!\s)[^*\n]+?\*\*|__(?!\s)[^_\n]+?__|<(b|strong)\b[^>]*>[\s\S]*?<\/\1>/i;
/** 行内代码：`…` / ``…``（避免把语法示例 `==...==` 误判为挖空） */
const INLINE_CODE_RE = /(`+)[^`\n]*?\1/g;
const CLOZE_TOKEN_RE = /(`+)[^`\n]*?\1|==(?!\s)([^=\n]+?)==|<mark\b[^>]*>([\s\S]*?)<\/mark>/gi;
const CLOZE_WITH_BOLD_RE = /(`+)[^`\n]*?\1|==(?!\s)([^=\n]+?)==|<mark\b[^>]*>([\s\S]*?)<\/mark>|\*\*(?!\s)([^*\n]+?)\*\*|__(?!\s)([^_\n]+?)__|<(b|strong)\b[^>]*>([\s\S]*?)<\/\6>/gi;
const FENCE_RE = /^\s*(`{3,}|~{3,})/;
const HR_RE = /^\s*(?:[-*_][ \t]*){3,}$/;
const COMMENT_BLOCK_RE = /^\s*<!--[\s\S]*-->\s*$/;

export function stripInlineCode(text: string): string {
  return text.replace(INLINE_CODE_RE, "");
}

export function hasCloze(text: string, bold = isReciteBold()): boolean {
  const rest = stripInlineCode(splitMarkers(text).rest);
  return CLOZE_RE.test(rest) || (bold && BOLD_RE.test(rest));
}

export function matchClozes(text: string, bold = isReciteBold()): { raw: string; inner: string }[] {
  const re = new RegExp((bold ? CLOZE_WITH_BOLD_RE : CLOZE_TOKEN_RE).source, "gi");
  const out: { raw: string; inner: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    // 跳过行内代码
    if (m[1] !== undefined) continue;
    const inner = m[2] ?? m[3] ?? m[4] ?? m[5] ?? m[7] ?? "";
    out.push({ raw: m[0], inner });
  }
  return out;
}

export function stripClozes(text: string, bold = isReciteBold()): string {
  const re = new RegExp((bold ? CLOZE_WITH_BOLD_RE : CLOZE_TOKEN_RE).source, "gi");
  return text.replace(re, (all, code: string | undefined) => (code !== undefined ? all : "□"));
}

/** 纯函数稳定短哈希（双 32 位 FNV-1a 转 base36），不依赖 Node/WebCrypto */
export function shortHash(s: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const a = (h1 >>> 0).toString(36).padStart(7, "0").slice(-6);
  const b = (h2 >>> 0).toString(36).padStart(7, "0").slice(-4);
  return a + b;
}

export function normFp(s: string): string {
  return plain(s)
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "");
}

function splitParagraphBlocks(md: string): string[] {
  const lines = md.split("\n");
  const blocks: string[] = [];
  let buf: string[] = [];
  let fence = "";
  const flush = () => {
    while (buf.length && !buf[0].trim()) buf.shift();
    while (buf.length && !buf[buf.length - 1].trim()) buf.pop();
    if (buf.length) blocks.push(buf.join("\n"));
    buf = [];
  };
  for (const line of lines) {
    const fm = FENCE_RE.exec(line);
    if (fm) {
      if (!fence) fence = fm[1][0];
      else if (line.trim().startsWith(fence.repeat(3))) fence = "";
      buf.push(line);
      continue;
    }
    if (!fence && !line.trim()) {
      flush();
      continue;
    }
    buf.push(line);
  }
  flush();
  return blocks;
}

/** frontmatter 里的牌组 id；没加入复习返回 null，写的是 true（手写的）返回 "" */
export function deckIdOf(frontmatter: string): string | null {
  const v = frontmatterValue(frontmatter, REVIEW_KEY);
  if (v === null) return null;
  const s = v.trim().replace(/^["']|["']$/g, "");
  if (!s || s === "false") return null;
  return /^[a-z0-9]{4,32}$/i.test(s) && s !== "true" ? s : "";
}

/** 只加入了几个分支（有节点写了 %%review%%）：返回这些分支；整张图加入返回 null */
export function reviewBranches(doc: MindDoc): MindNode[] | null {
  const out: MindNode[] = [];
  const walk = (n: MindNode) => {
    if (n.review) out.push(n);
    for (const c of n.children) walk(c);
    if (n.summary?.topic) walk(n.summary.topic);
  };
  walk(doc.root);
  return out.length ? out : null;
}

/** 按文档顺序列出卡片（含非卡片节点下的表格行卡与正文段落卡）。只加入了分支时只看这些分支 */
export function extractCards(doc: MindDoc): MapCard[] {
  const branches = reviewBranches(doc);
  const bold = isReciteBold();
  const out: MapCard[] = [];
  let order = 0;
  const seen = new Set<string>();
  const uniqueAnchor = (base: string): string => {
    if (!seen.has(base)) {
      seen.add(base);
      return base;
    }
    let i = 1;
    while (seen.has(`${base}:${i}`)) i++;
    const id = `${base}:${i}`;
    seen.add(id);
    return id;
  };
  const add = (kind: "cloze" | "choice" | "answer", node: MindNode) => {
    let id = node.reviewId ? `${node.reviewId}:${KIND_CODE[kind]}` : null;
    // 复制粘贴出来的节点带着同一个 rv：后出现的当成还没有，补 id 时换新的
    if (id && seen.has(id)) id = null;
    if (id) seen.add(id);
    out.push({ kind, node, id, order: order++ });
  };
  const extractBlockCards = (block: string, contextNode: MindNode) => {
    const clean = unescapeNote(block);
    if (!clean.trim()) return;
    const parts = splitNoteTables(clean);
    const crumbKey = normFp([...crumbOf(contextNode), plain(displayText(contextNode.text))].join("|"));
    for (const part of parts) {
      if ("table" in part) {
        const table = part.table;
        if (table.cells.length <= 1) continue;
        const headCount = Math.max(1, Math.min(table.meta.head ?? 1, table.cells.length));
        const colCount = table.cells[0]?.length ?? 0;
        if (!colCount) continue;
        const headers: string[] = [];
        for (let c = 0; c < colCount; c++) {
          const vals: string[] = [];
          for (let h = 0; h < headCount; h++) {
            const v = (table.cells[h]?.[c] ?? "").trim();
            if (v) vals.push(v);
          }
          headers.push(vals.join(" / "));
        }
        const headerFp = headers.map(normFp).join("|");
        for (let r = headCount; r < table.cells.length; r++) {
          const row = table.cells[r];
          const hits: { cellIndex: number; clozeIndex: number; inner: string }[] = [];
          let clozeIndex = 0;
          for (let c = 0; c < row.length; c++) {
            for (const m of matchClozes(row[c] ?? "", bold)) {
              hits.push({ cellIndex: c, clozeIndex: clozeIndex++, inner: m.inner });
            }
          }
          if (!hits.length) continue;
          const nonClozeRow = row.map((cell) => normFp(stripClozes(cell, bold))).join("|");
          const ctxFpBase = `${crumbKey}|${headerFp}|${nonClozeRow}`;
          const rowHash = shortHash(`${crumbKey}|${row.map(normFp).join("|")}`);
          for (const h of hits) {
            const id = uniqueAnchor(`t:${rowHash}:${h.clozeIndex}`);
            const ctxFp = shortHash(`${ctxFpBase}|${h.cellIndex}|${h.clozeIndex}`);
            const ansFp = shortHash(`${crumbKey}|${normFp(headers[h.cellIndex] ?? "")}|${normFp(h.inner)}`);
            out.push({
              kind: "table",
              node: contextNode,
              id,
              order: order++,
              table: {
                headers,
                cells: row.slice(),
                clozeIndex: h.clozeIndex,
                cellIndex: h.cellIndex,
                ctxFp,
                ansFp,
              },
            });
          }
        }
      } else {
        for (const para of splitParagraphBlocks(part.md)) {
          if (FENCE_RE.test(para) || HR_RE.test(para) || COMMENT_BLOCK_RE.test(para)) continue;
          const nonEmpty = para.split("\n").filter((l) => l.trim());
          // 引用块 / Callout 暂不抽卡，避免把元信息说明或折叠答案块误抽为卡片
          if (nonEmpty.length && nonEmpty.every((l) => l.trimStart().startsWith(">"))) continue;
          if (!hasCloze(para, bold)) continue;
          const fullHash = shortHash(`${crumbKey}|${normFp(para)}`);
          const ctxFp = shortHash(`${crumbKey}|${normFp(stripClozes(para, bold))}`);
          const ansFp = shortHash(
            `${crumbKey}|${matchClozes(para, bold)
              .map((m) => normFp(m.inner))
              .join("|")}`,
          );
          out.push({
            kind: "note",
            node: contextNode,
            id: uniqueAnchor(`p:${fullHash}`),
            order: order++,
            para: { markdown: para, ctxFp, ansFp },
          });
        }
      }
    }
  };
  // inside：在 🙈 答案或选择题选项下面（这些内容是别的卡的背面，里面的高亮、题目不单独出）
  const walk = (n: MindNode, inScope: boolean, inside: boolean) => {
    const scope = inScope || !!n.review;
    if (inScope && !inside && n.lead && n.parent) extractBlockCards(n.lead, n.parent);
    const answer = isAnswer(n.text);
    const option = !!n.parent && !!taskState(n.text);
    let isCardNode = false;
    if (scope && !inside) {
      if (isQuestion(n)) {
        add("choice", n);
        isCardNode = true;
      }
      if (answer && n.parent) {
        add("answer", n);
        isCardNode = true;
      }
      if (!answer && !option && hasCloze(n.text, bold)) {
        add("cloze", n);
        isCardNode = true;
      }
      // 仅非卡片节点（纯标题/容器）的备注才抽表格行卡和段落卡，避免误抽已有题卡的背面解析
      if (!isCardNode && n.note) extractBlockCards(n.note, n);
    }
    const deeper = inside || answer || option;
    for (const c of n.children) walk(c, scope, deeper);
    if (scope && !deeper && !isCardNode && n.tail) extractBlockCards(n.tail, n);
    if (n.summary?.topic) walk(n.summary.topic, scope, deeper);
  };
  walk(doc.root, branches === null, false);
  return out;
}

/** 子节点里有 [x] / [ ] 的就是选择题 */
export function isQuestion(n: MindNode): boolean {
  return n.children.some((c) => !!taskState(c.text));
}

/** 多选：正确选项不止一个 */
export function isMultiChoice(n: MindNode): boolean {
  return n.children.filter((c) => taskState(c.text) === "done").length > 1;
}

/** 新的卡片 id：6 位小写字母数字 */
export function newReviewId(taken: Set<string>): string {
  for (;;) {
    let s = "";
    for (let i = 0; i < 6; i++) s += "abcdefghijkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 32)];
    if (!taken.has(s)) {
      taken.add(s);
      return s;
    }
  }
}

/** 还没有 id、或和前面的重复了的卡片节点补上新的 rv；改了返回 true */
export function assignReviewIds(doc: MindDoc): boolean {
  const cards = extractCards(doc);
  const taken = new Set<string>();
  const walk = (n: MindNode) => {
    if (n.reviewId) taken.add(n.reviewId);
    n.children.forEach(walk);
    if (n.summary?.topic) walk(n.summary.topic);
  };
  walk(doc.root);
  // 同一个节点可能有两张卡（题目里又有高亮）：一个节点只换一次
  const owner = new Map<string, MindNode>();
  let changed = false;
  for (const c of cards) {
    // 表格行卡和段落卡使用零侵入内容锚点 ID，不往正文写 %%rv=%%
    if (c.kind === "table" || c.kind === "note") continue;
    const rv = c.node.reviewId;
    const dup = rv !== undefined && owner.has(rv) && owner.get(rv) !== c.node;
    if (!rv || dup) {
      c.node.reviewId = newReviewId(taken);
      changed = true;
    }
    owner.set(c.node.reviewId!, c.node);
  }
  return changed;
}

/** 卡片上显示的文字：去掉开头的标记图标和 [x] */
export function displayText(text: string): string {
  return splitMarkers(text).rest.replace(/^\[( |x|X)\]\s+/, "");
}

/** 顶栏的路径：中心主题 › … › 上级（纯文字） */
export function crumbOf(node: MindNode): string[] {
  const out: string[] = [];
  for (let p = node.parent; p; p = p.parent) out.unshift(plain(displayText(p.text)));
  return out;
}

/** 卡片顶栏面包屑：问答卡到上级的上级，表格行卡和段落卡包含所属章节标题 */
export function cardCrumb(card: MapCard): string[] {
  const parts = crumbOf(card.node);
  if (card.kind === "answer") parts.pop();
  else if (card.kind === "table" || card.kind === "note") {
    const self = plain(displayText(card.node.text));
    if (self) parts.push(self);
  }
  return parts.filter(Boolean);
}

/** 去掉常见的 Markdown 记号，路径里显示 */
export function plain(md: string): string {
  return md
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/!\[\[[^\]]*\]\]/g, "🖼")
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|==|~~|\*|_|`)/g, "")
    .trim();
}
