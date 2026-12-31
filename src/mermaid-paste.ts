/**
 * Mermaid 剪贴板粘贴解析：把 mindmap 与 flowchart / graph 代码直接转成脑图节点树（纯 TypeScript，零外部依赖）。
 * 仅在 parseClipboard 中调用（不影响节点文字编辑态与备注编辑态）；其他 Mermaid 类型与普通文本一律返回 null。
 */

import { createNode, type MindNode, type RelArrow, type Relation } from "./model";
import { normalizeBreaks } from "./paste-link";

const ROOT_SCOPE = "__root__";
const DIRECTIONS = new Set(["TB", "TD", "BT", "RL", "LR"]);

type DiagramKind = "mindmap" | "flowchart";

interface SubgraphEntry {
  id: string;
  title: string;
  parent: string;
  order: number;
  mindNode: MindNode;
}

interface FlowNodeEntry {
  id: string;
  label: string;
  scope: string;
  explicitScope: boolean;
  order: number;
  mindNode: MindNode;
}

interface FlowEdge {
  from: string;
  to: string;
  label: string;
  dashed: boolean;
  arrow?: RelArrow;
}

interface ParsedNodeToken {
  id: string;
  label: string;
  hasShape: boolean;
}

interface ParsedEdgeToken {
  id?: string;
  label: string;
  dashed: boolean;
  arrow?: RelArrow;
}

const FENCE_OPEN_RE = /^[ \t]{0,3}(`{3,}|~{3,})[ \t]*([^\r\n]*)$/;
const MINDMAP_HEADER_RE = /^mindmap$/;
const FLOWCHART_HEADER_RE = /^(?:flowchart|graph)(?:[ \t]+([A-Za-z]{2}))?$/;
const IGNORE_STMT_RE = /^(?:classDef|class|style|linkStyle|click)\s+/i;
const DIRECTION_STMT_RE = /^direction\s+(?:TB|TD|BT|RL|LR)\b/i;
const ACC_STMT_RE = /^(?:accTitle|accDescr)(?:\s*:|\s+)/i;
const ACC_DESCR_BLOCK_RE = /^accDescr\s*\{/i;
const SUBGRAPH_STMT_RE = /^subgraph(?:\s+([\s\S]*))?$/i;
const SUBGRAPH_ID_TITLE_RE = /^([^\s[\](){}|&;:"']+)[ \t]*\[([\s\S]+)\]$/;
const NODE_LABEL_ATTR_RE = /(?:^|[,\s])label\s*:\s*(?:"((?:\\.|[^"\\])*)"|'([^']*)'|([^,}\n]+))/;
/** 「A@{ …」分几行写，还没收尾 */
const OPEN_ATTR_RE = /@\{[^}]*$/;
const CLASS_SUFFIX_RE = /^:::[A-Za-z0-9_-]+(?:,[A-Za-z0-9_-]+)*/;
const MINDMAP_ICON_RE = /^[ \t]*::icon[ \t]*\([^)]*\)[ \t]*$/;
const MINDMAP_CLASS_ONLY_RE = /^[ \t]*:::[A-Za-z0-9_-]+(?:[ \t,]+[A-Za-z0-9_-]+)*[ \t]*$/;
const MINDMAP_CLASS_TRAIL_RE = /[ \t]*:::[A-Za-z0-9_-]+(?:[ \t,]+[A-Za-z0-9_-]+)*[ \t]*$/;
const MD_HEADING_RE = /^#{1,6}[ \t]/;
const MD_BULLET_RE = /^[-*+][ \t]+/;
const MINDMAP_ID_SHAPE_RE = /^([A-Za-z_][A-Za-z0-9_-]*)([\s\S]+)$/;
const BI_ARROW_RE = /^(?:<--+>|<-+\.+-+>|<==+>|o--+o|x--+x)/;
const DIR_ARROW_RE = /^(?:--+>|--+o|--+x|-+\.+-+[>ox]|==+[>ox])/;
const UNDIR_ARROW_RE = /^(?:---+|-+\.+-+|===+|~~~+)/;
const EDGE_LIKE_RE = /--|==|-\.|~~~/;
/** 给线起的名字：A e1@--> B */
const EDGE_ID_RE = /^[^\s@"|&;]+@(?=[<xo]?(?:--|-\.|==)|~~~)/;

/** 文字写在线中间的写法，文字两边有没有空格都行：A -- 文字 --> B、A--文字-->B */
const INLINE_EDGE_SPECS: readonly { open: RegExp; closeRe: RegExp; dashed: boolean }[] = [
  { open: /^[<xo]?--/, closeRe: /^(?:--+[>ox]|---+)/, dashed: false },
  { open: /^[<xo]?-\./, closeRe: /^-?\.+(?:-+[>ox]|>|-+)/, dashed: true },
  { open: /^[<xo]?==/, closeRe: /^(?:==+[>ox]|===+)/, dashed: false },
];

const MINDMAP_SHAPES: readonly { open: string; close: string; balanced?: boolean; skipDoubleBracket?: boolean; nonEmpty?: boolean }[] = [
  { open: "(((", close: ")))" },
  { open: "((", close: "))" },
  { open: "{{", close: "}}" },
  { open: "([", close: "])" },
  { open: "))", close: "((" },
  { open: ")", close: "(", nonEmpty: true },
  { open: "[", close: "]", balanced: true, skipDoubleBracket: true },
  { open: "(", close: ")", balanced: true },
];

function leadingWs(line: string): string {
  return /^[ \t]*/.exec(line)?.[0] ?? "";
}

function indentWidth(ws: string): number {
  let w = 0;
  for (const ch of ws) w += ch === "\t" ? 4 : 1;
  return w;
}

/** 节点文本安全清洗：<br> 与换行统一为 <br>，避免原始换行或 %% 破坏 Markdown 往返 */
function sanitizeNodeText(s: string): string {
  return s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\r?\n/g, "\n")
    .replace(/%{2,}/g, "%")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("<br>");
}

/** 关联线标签安全清洗：对齐 markerText 规则，去掉双引号、收敛 %% 并把换行转为 <br> */
function sanitizeRelLabel(s: string): string {
  return s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\r?\n/g, "\n")
    .replace(/"/g, "")
    .replace(/%{2,}/g, "%")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("<br>");
}

function isFullyDoubleQuoted(s: string): boolean {
  if (s.length < 2 || s[0] !== '"') return false;
  for (let i = 1; i < s.length; i++) {
    if (s[i] === "\\" && i + 1 < s.length) {
      i++;
      continue;
    }
    if (s[i] === '"') return i === s.length - 1;
  }
  return false;
}

function unwrapQuotes(s: string, stripPlainQuotes: boolean): string {
  const trimmed = s.trim();
  if (trimmed.length >= 4 && trimmed.startsWith('"`') && trimmed.endsWith('`"')) {
    return trimmed.slice(2, -2).replace(/\\"/g, '"');
  }
  if (stripPlainQuotes && isFullyDoubleQuoted(trimmed)) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"');
  }
  return trimmed;
}

/** 剥离引号外的 %% 行内注释；若遇未闭合的 %%{ 指令保持原样交给上层处理 */
function stripInlineCommentOutsideQuotes(line: string): string {
  let inDouble = false;
  let inMdStr = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inMdStr) {
      if (ch === "\\" && i + 1 < line.length) {
        i++;
      } else if (ch === "`" && line[i + 1] === '"') {
        inMdStr = false;
        i++;
      }
      continue;
    }
    if (inDouble) {
      if (ch === "\\" && i + 1 < line.length) {
        i++;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }
    if (ch === '"' && line[i + 1] === "`") {
      inMdStr = true;
      i++;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === "%" && line[i + 1] === "%") {
      return line.slice(0, i);
    }
  }
  return line;
}

function hasTrailingClassOutsideQuotes(line: string, idx: number): boolean {
  let inDouble = false;
  let inMdStr = false;
  for (let i = 0; i < idx; i++) {
    const ch = line[i];
    if (inMdStr) {
      if (ch === "\\" && i + 1 < line.length) i++;
      else if (ch === "`" && line[i + 1] === '"') {
        inMdStr = false;
        i++;
      }
      continue;
    }
    if (inDouble) {
      if (ch === "\\" && i + 1 < line.length) i++;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === '"' && line[i + 1] === "`") {
      inMdStr = true;
      i++;
    } else if (ch === '"') {
      inDouble = true;
    }
  }
  return !inDouble && !inMdStr;
}

function hasUnclosedMdString(line: string): boolean {
  let inDouble = false;
  let inMdStr = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inMdStr) {
      if (ch === "\\" && i + 1 < line.length) i++;
      else if (ch === "`" && line[i + 1] === '"') {
        inMdStr = false;
        i++;
      }
      continue;
    }
    if (inDouble) {
      if (ch === "\\" && i + 1 < line.length) i++;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === '"' && line[i + 1] === "`") {
      inMdStr = true;
      i++;
    } else if (ch === '"') {
      inDouble = true;
    }
  }
  return inMdStr;
}

function hasUnclosedDoubleQuote(line: string): boolean {
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inDouble) {
      if (ch === "\\" && i + 1 < line.length) i++;
      else if (ch === '"') inDouble = false;
    } else if (ch === '"') {
      inDouble = true;
    }
  }
  return inDouble;
}

/** 从源文本中解包可选的单块 ```mermaid / ~~~mermaid 围栏 */
function unwrapFence(lines: string[]): { lines: string[]; fenced: boolean } | null {
  const open = FENCE_OPEN_RE.exec(lines[0]);
  if (!open) return { lines, fenced: false };
  const fenceChar = open[1][0];
  const fenceLen = open[1].length;
  const info = open[2].trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  if (info !== "mermaid") return null;
  const closeRe = new RegExp(`^[ \\t]{0,3}${fenceChar === "~" ? "~" : "`"}{${fenceLen},}[ \\t]*$`);
  let closeIdx = -1;
  for (let i = 1; i < lines.length; i++) {
    if (closeRe.test(lines[i])) {
      closeIdx = i;
      break;
    }
  }
  if (closeIdx < 0) return null;
  for (let i = closeIdx + 1; i < lines.length; i++) {
    if (lines[i].trim() !== "") return null;
  }
  return { lines: lines.slice(1, closeIdx), fenced: true };
}

/** 跳过前导空行、%% 注释和 %%{...}%% 指令并识别图表类型 */
function detectHeader(lines: string[]): { kind: DiagramKind; bodyLines: string[]; headerIndent: number } | null {
  let i = 0;
  while (i < lines.length) {
    const t = lines[i].trim();
    if (!t) {
      i++;
      continue;
    }
    if (t.startsWith("%%{")) {
      if (t.includes("}%%")) {
        i++;
        continue;
      }
      let closed = false;
      for (i = i + 1; i < lines.length; i++) {
        if (lines[i].includes("}%%")) {
          closed = true;
          i++;
          break;
        }
      }
      if (!closed) return null;
      continue;
    }
    if (t.startsWith("%%")) {
      i++;
      continue;
    }
    break;
  }
  if (i >= lines.length) return null;
  const rawHeader = lines[i];
  const headerIndent = indentWidth(leadingWs(rawHeader));
  const header = stripInlineCommentOutsideQuotes(rawHeader).replace(/;[ \t]*$/, "").trim();
  if (MINDMAP_HEADER_RE.test(header)) {
    return { kind: "mindmap", bodyLines: lines.slice(i + 1), headerIndent };
  }
  const fm = FLOWCHART_HEADER_RE.exec(header);
  if (fm && (!fm[1] || DIRECTIONS.has(fm[1].toUpperCase()))) {
    return { kind: "flowchart", bodyLines: lines.slice(i + 1), headerIndent };
  }
  return null;
}

/** 判断单字符括号是否作为完整最外层包裹（跳过引号内容），防止误伤 (A) 与 (B) */
function hasBalancedOuterPair(s: string, open: string, close: string): boolean {
  if (s.length < 2 || s[0] !== open || s[s.length - 1] !== close) return false;
  let depth = 0;
  let inDouble = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inDouble) {
      if (ch === "\\" && i + 1 < s.length) i++;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return i === s.length - 1;
    }
  }
  return false;
}

function matchMindmapShape(s: string, allowDoubleBracket: boolean): string | null {
  for (const shape of MINDMAP_SHAPES) {
    if (!s.startsWith(shape.open) || !s.endsWith(shape.close)) continue;
    if (s.length < shape.open.length + shape.close.length) continue;
    if (shape.skipDoubleBracket && !allowDoubleBracket && s.startsWith("[[") && s.endsWith("]]")) continue;
    if (shape.balanced) {
      if (!hasBalancedOuterPair(s, shape.open, shape.close)) continue;
    } else if (shape.open.length > 1) {
      const inner = s.slice(shape.open.length, s.length - shape.close.length);
      if (shape.open === "((" && inner.startsWith("(") && inner.endsWith(")")) continue;
      if (shape.open === "))" && inner.startsWith(")") && inner.endsWith("(")) continue;
      if (shape.open === "[(" && inner.includes(")]")) continue;
    } else {
      const inner = s.slice(1, -1);
      if (shape.nonEmpty && !inner.trim()) continue;
      if (inner.startsWith(shape.open) && inner.endsWith(shape.close)) continue;
    }
    return s.slice(shape.open.length, s.length - shape.close.length);
  }
  return null;
}

function cleanMindmapLabel(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  const idMatch = MINDMAP_ID_SHAPE_RE.exec(s);
  if (idMatch) {
    const inner = matchMindmapShape(idMatch[2], true);
    if (inner !== null) return sanitizeNodeText(unwrapQuotes(inner, true));
  }
  const direct = matchMindmapShape(s, false);
  if (direct !== null) return sanitizeNodeText(unwrapQuotes(direct, true));
  return sanitizeNodeText(unwrapQuotes(s, false));
}

function stripMindmapTrailingClass(line: string): string {
  const m = MINDMAP_CLASS_TRAIL_RE.exec(line);
  if (m && hasTrailingClassOutsideQuotes(line, m.index)) {
    return line.slice(0, m.index);
  }
  return line;
}

function parseMindmap(bodyLines: string[], fenced: boolean, headerIndent: number): MindNode[] | null {
  const entries: { indent: number; raw: string; text: string }[] = [];
  for (let i = 0; i < bodyLines.length; i++) {
    const line = bodyLines[i];
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("%%{")) {
      if (!trimmed.includes("}%%")) {
        while (i + 1 < bodyLines.length && !bodyLines[++i].includes("}%%")) {
          // 跳过多行指令
        }
      }
      continue;
    }
    if (trimmed.startsWith("%%")) continue;
    if (MINDMAP_ICON_RE.test(trimmed) || MINDMAP_CLASS_ONLY_RE.test(trimmed)) continue;

    const indent = indentWidth(leadingWs(line));
    let combined = line;
    if (hasUnclosedMdString(combined)) {
      while (i + 1 < bodyLines.length) {
        i++;
        combined += `\n${bodyLines[i]}`;
        if (!hasUnclosedMdString(combined)) break;
      }
    }
    const withoutComment = stripInlineCommentOutsideQuotes(combined);
    const withoutClass = stripMindmapTrailingClass(withoutComment);
    const rawTrimmed = withoutClass.trim();
    if (!rawTrimmed || MINDMAP_ICON_RE.test(rawTrimmed) || MINDMAP_CLASS_ONLY_RE.test(rawTrimmed)) continue;
    const text = cleanMindmapLabel(rawTrimmed);
    if (!text) continue;
    entries.push({ indent, raw: rawTrimmed, text });
  }
  if (!entries.length) return null;

  if (!fenced) {
    const first = entries[0];
    if (first.indent <= headerIndent && (MD_HEADING_RE.test(first.raw) || MD_BULLET_RE.test(first.raw))) {
      return null;
    }
  }

  const roots: MindNode[] = [];
  const stack: { indent: number; node: MindNode }[] = [];
  let hasChild = false;
  for (const entry of entries) {
    while (stack.length && stack[stack.length - 1].indent >= entry.indent) stack.pop();
    const parent = stack.length ? stack[stack.length - 1].node : null;
    const node = createNode({ parent, text: entry.text, kind: "list", level: 0 });
    if (parent) {
      parent.children.push(node);
      hasChild = true;
    } else {
      roots.push(node);
    }
    stack.push({ indent: entry.indent, node });
  }

  if (!fenced) {
    const allBullets = entries.every((e) => MD_BULLET_RE.test(e.raw));
    if (allBullets || (entries[0].indent <= headerIndent && !hasChild)) return null;
  }

  return roots.length ? roots : null;
}

/** 剥离 flowchart 中引号外的 %% 注释，并跳过多行 %%{...}%% 与 accDescr { ... } 块 */
function collectFlowStatements(bodyLines: string[]): string[] {
  const logicalLines: string[] = [];
  let inDirective = false;
  let inAccBlock = false;
  let pending = "";

  for (const rawLine of bodyLines) {
    if (inDirective) {
      if (rawLine.includes("}%%")) inDirective = false;
      continue;
    }
    if (inAccBlock) {
      if (rawLine.includes("}")) inAccBlock = false;
      continue;
    }
    if (pending) {
      pending += `\n${rawLine}`;
      if (!hasUnclosedDoubleQuote(pending) && !OPEN_ATTR_RE.test(pending)) {
        logicalLines.push(stripInlineCommentOutsideQuotes(pending));
        pending = "";
      }
      continue;
    }
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("%%{")) {
      if (!trimmed.includes("}%%")) inDirective = true;
      continue;
    }
    if (trimmed.startsWith("%%")) continue;
    if (ACC_DESCR_BLOCK_RE.test(trimmed)) {
      if (!trimmed.includes("}")) inAccBlock = true;
      continue;
    }
    if (hasUnclosedDoubleQuote(rawLine) || OPEN_ATTR_RE.test(rawLine)) {
      pending = rawLine;
      continue;
    }
    const cleaned = stripInlineCommentOutsideQuotes(rawLine);
    if (cleaned.trim()) logicalLines.push(cleaned);
  }
  if (pending.trim()) logicalLines.push(stripInlineCommentOutsideQuotes(pending));

  const statements: string[] = [];
  for (const line of logicalLines) {
    for (const part of splitStatements(line)) {
      const t = part.trim();
      if (t) statements.push(t);
    }
  }
  return statements;
}

/** 按引号、括号和边管道标签外部的分号拆分语句 */
function splitStatements(line: string): string[] {
  const out: string[] = [];
  let start = 0;
  let inDouble = false;
  let inPipe = false;
  let bracket = 0;
  let paren = 0;
  let brace = 0;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inDouble) {
      if (ch === "\\" && i + 1 < line.length) i++;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (inPipe) {
      if (ch === "|") inPipe = false;
      continue;
    }
    if (ch === "|") {
      inPipe = true;
      continue;
    }
    if (ch === "[") bracket++;
    else if (ch === "]" && bracket > 0) bracket--;
    else if (ch === "(") paren++;
    else if (ch === ")" && paren > 0) paren--;
    else if (ch === "{") brace++;
    else if (ch === "}" && brace > 0) brace--;
    else if (ch === ";" && bracket === 0 && paren === 0 && brace === 0) {
      out.push(line.slice(start, i));
      start = i + 1;
    }
  }
  out.push(line.slice(start));
  return out;
}

function skipWs(s: string, pos: number): number {
  while (pos < s.length && (s[pos] === " " || s[pos] === "\t" || s[pos] === "\n")) pos++;
  return pos;
}

function findCloseMulti(s: string, start: number, closers: readonly string[]): { index: number; close: string } | null {
  let inDouble = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inDouble) {
      if (ch === "\\" && i + 1 < s.length) i++;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    for (const c of closers) {
      if (s.startsWith(c, i)) return { index: i, close: c };
    }
  }
  return null;
}

function findBalancedClose(s: string, start: number, openChar: string, closeChar: string): number {
  let depth = 1;
  let inDouble = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inDouble) {
      if (ch === "\\" && i + 1 < s.length) i++;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function parseNodeShape(s: string, pos: number): { label: string; nextPos: number } | null {
  const multi: readonly { open: string; closers: readonly string[] }[] = [
    { open: "(((", closers: [")))"] },
    { open: "((", closers: ["))"] },
    { open: "([", closers: ["])"] },
    { open: "[[", closers: ["]]"] },
    { open: "[(", closers: [")]"] },
    { open: "{{", closers: ["}}"] },
    { open: ">", closers: ["]"] },
  ];
  for (const spec of multi) {
    if (!s.startsWith(spec.open, pos)) continue;
    const hit = findCloseMulti(s, pos + spec.open.length, spec.closers);
    if (!hit) return null;
    const inner = s.slice(pos + spec.open.length, hit.index);
    return { label: sanitizeNodeText(unwrapQuotes(inner, true)), nextPos: hit.index + hit.close.length };
  }
  if (s.startsWith("[/", pos) || s.startsWith("[\\", pos)) {
    const hit = findCloseMulti(s, pos + 2, ["/]", "\\]"]);
    if (hit) {
      const inner = s.slice(pos + 2, hit.index);
      return { label: sanitizeNodeText(unwrapQuotes(inner, true)), nextPos: hit.index + hit.close.length };
    }
    const end = findBalancedClose(s, pos + 1, "[", "]");
    if (end < 0) return null;
    return { label: sanitizeNodeText(unwrapQuotes(s.slice(pos + 1, end), true)), nextPos: end + 1 };
  }
  const ch = s[pos];
  if (ch === "[" || ch === "(" || ch === "{") {
    const closeChar = ch === "[" ? "]" : ch === "(" ? ")" : "}";
    const end = findBalancedClose(s, pos + 1, ch, closeChar);
    if (end < 0) return null;
    const inner = s.slice(pos + 1, end);
    return { label: sanitizeNodeText(unwrapQuotes(inner, true)), nextPos: end + 1 };
  }
  return null;
}

function scanNodeToken(s: string, start: number): { token: ParsedNodeToken; nextPos: number } | null {
  let i = skipWs(s, start);
  const idStart = i;
  while (i < s.length) {
    const ch = s[i];
    if (ch === " " || ch === "\t" || ch === "\n") break;
    if ("[](){}|&;:\"'`>".includes(ch)) break;
    if (s.startsWith("~~~", i) || s.startsWith("==", i) || s.startsWith("-.", i) || s.startsWith("--", i)) break;
    if (s.startsWith("<--", i) || s.startsWith("<-.", i) || s.startsWith("<==", i)) break;
    if (ch === "-") {
      const next = s[i + 1];
      if (next === undefined || /[\s\-.>]/.test(next)) break;
    }
    i++;
  }
  let id = s.slice(idStart, i);
  if (!id) return null;

  let hasShape = false;
  // 新写法：A@{ shape: rect, label: "甲" }，文字在 label 里；没写 label 就还是节点名
  if (id.endsWith("@") && id.length > 1 && s[i] === "{") {
    const end = findBalancedClose(s, i + 1, "{", "}");
    if (end < 0) return null;
    id = id.slice(0, -1);
    const attr = NODE_LABEL_ATTR_RE.exec(s.slice(i + 1, end));
    const text = attr ? sanitizeNodeText(attr[1] !== undefined ? attr[1].replace(/\\"/g, '"') : (attr[2] ?? attr[3])) : "";
    return { token: { id, label: text || sanitizeNodeText(id), hasShape: !!text }, nextPos: end + 1 };
  }
  let label = sanitizeNodeText(id);
  const shape = parseNodeShape(s, i);
  if (shape) {
    hasShape = true;
    label = shape.label || sanitizeNodeText(id);
    i = shape.nextPos;
  }

  for (;;) {
    const cm = CLASS_SUFFIX_RE.exec(s.slice(i));
    if (!cm) break;
    i += cm[0].length;
  }

  return { token: { id, label, hasShape }, nextPos: i };
}

function scanNodeGroup(s: string, start: number): { tokens: ParsedNodeToken[]; nextPos: number } | null {
  const tokens: ParsedNodeToken[] = [];
  let pos = skipWs(s, start);
  for (;;) {
    const res = scanNodeToken(s, pos);
    if (!res) return null;
    tokens.push(res.token);
    pos = skipWs(s, res.nextPos);
    if (s[pos] === "&") {
      pos = skipWs(s, pos + 1);
      continue;
    }
    break;
  }
  return { tokens, nextPos: pos };
}

function scanPipeLabel(s: string, start: number): { label: string; nextPos: number } | null {
  const pos = skipWs(s, start);
  if (s[pos] !== "|") return null;
  let inDouble = false;
  for (let i = pos + 1; i < s.length; i++) {
    const ch = s[i];
    if (inDouble) {
      if (ch === "\\" && i + 1 < s.length) i++;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === "|") {
      return { label: unwrapQuotes(s.slice(pos + 1, i), true), nextPos: i + 1 };
    }
  }
  return null;
}

/** 文字写在线中间的线，pos 在线的开头 */
function scanInlineEdge(s: string, pos: number): { edge: ParsedEdgeToken; nextPos: number } | null {
  const rest = s.slice(pos);
  for (const spec of INLINE_EDGE_SPECS) {
    const open = spec.open.exec(rest)?.[0];
    if (!open) continue;
    const bodyStart = pos + open.length;
    let inDouble = false;
    for (let i = bodyStart; i < s.length; i++) {
      const ch = s[i];
      if (inDouble) {
        if (ch === "\\" && i + 1 < s.length) i++;
        else if (ch === '"') inDouble = false;
        continue;
      }
      if (ch === '"') {
        inDouble = true;
        continue;
      }
      const close = i > bodyStart ? spec.closeRe.exec(s.slice(i))?.[0] : undefined;
      if (!close) continue;
      const arrow: RelArrow | undefined = /[-=.]$/.test(close) ? "none" : /^[<xo]/.test(open) ? "both" : undefined;
      return { edge: { label: unwrapQuotes(s.slice(bodyStart, i).trim(), true), dashed: spec.dashed, arrow }, nextPos: i + close.length };
    }
    return null;
  }
  return null;
}

function scanEdgeToken(s: string, start: number): { edge: ParsedEdgeToken; nextPos: number } | null {
  const pos = skipWs(s, start);
  const named = EDGE_ID_RE.exec(s.slice(pos))?.[0];
  if (named) {
    const res = scanEdgeToken(s, pos + named.length);
    if (res) res.edge.id = named.slice(0, -1);
    return res;
  }
  const rest = s.slice(pos);

  let match = BI_ARROW_RE.exec(rest);
  let arrow: RelArrow | undefined;
  if (match) {
    arrow = "both";
  } else if ((match = DIR_ARROW_RE.exec(rest))) {
    arrow = undefined;
  } else if ((match = UNDIR_ARROW_RE.exec(rest))) {
    arrow = "none";
  }
  if (!match) return scanInlineEdge(s, pos);

  const token = match[0];
  const dashed = token.includes(".");
  let nextPos = pos + token.length;
  let label = "";
  const pipe = scanPipeLabel(s, nextPos);
  if (pipe) {
    label = pipe.label;
    nextPos = pipe.nextPos;
  }
  return { edge: { label, dashed, arrow }, nextPos };
}

function parseFlowchart(bodyLines: string[], fenced: boolean): MindNode[] | null {
  const statements = collectFlowStatements(bodyLines);
  const subgraphs = new Map<string, SubgraphEntry>();
  const nodes = new Map<string, FlowNodeEntry>();
  const edges: FlowEdge[] = [];
  /** 起了名字的线：后面的「e1@{ animate: true }」说的是线，不是节点 */
  const edgeIds = new Set<string>();
  const scopeStack: string[] = [ROOT_SCOPE];
  let orderSeq = 0;
  let sgSeq = 0;
  let hasMermaidSyntax = false;

  const isDescendantScope = (candidate: string, ancestor: string): boolean => {
    let cur = subgraphs.get(candidate)?.parent;
    while (cur && cur !== ROOT_SCOPE) {
      if (cur === ancestor) return true;
      cur = subgraphs.get(cur)?.parent;
    }
    return false;
  };

  const registerNode = (tok: ParsedNodeToken, isStandalone: boolean, currentScope: string) => {
    if (subgraphs.has(tok.id)) return;
    const existing = nodes.get(tok.id);
    if (!existing) {
      nodes.set(tok.id, {
        id: tok.id,
        label: tok.label,
        scope: currentScope,
        explicitScope: tok.hasShape || isStandalone,
        order: ++orderSeq,
        mindNode: createNode({ parent: null, text: tok.label, kind: "list", level: 0 }),
      });
      return;
    }
    if (tok.hasShape) {
      existing.label = tok.label;
      existing.mindNode.text = tok.label;
    }
    if (
      (existing.scope === ROOT_SCOPE && currentScope !== ROOT_SCOPE) ||
      isDescendantScope(currentScope, existing.scope) ||
      (!existing.explicitScope && (tok.hasShape || isStandalone) && currentScope !== ROOT_SCOPE)
    ) {
      existing.scope = currentScope;
      if (tok.hasShape || isStandalone) existing.explicitScope = true;
    }
  };

  for (const stmt of statements) {
    if (IGNORE_STMT_RE.test(stmt) || DIRECTION_STMT_RE.test(stmt) || ACC_STMT_RE.test(stmt)) continue;

    if (stmt === "end") {
      if (scopeStack.length > 1) scopeStack.pop();
      continue;
    }

    const sgMatch = SUBGRAPH_STMT_RE.exec(stmt);
    if (sgMatch) {
      const rest = (sgMatch[1] ?? "").trim();
      let sgId: string;
      let title: string;
      if (!rest) {
        sgId = `__sg_${++sgSeq}`;
        title = "Subgraph";
      } else if (isFullyDoubleQuoted(rest)) {
        title = sanitizeNodeText(unwrapQuotes(rest, true)) || "Subgraph";
        sgId = subgraphs.has(title) ? `${title}#${++sgSeq}` : title;
      } else {
        const pair = SUBGRAPH_ID_TITLE_RE.exec(rest);
        if (pair) {
          sgId = pair[1];
          title = sanitizeNodeText(unwrapQuotes(pair[2], true)) || sgId;
        } else {
          title = sanitizeNodeText(rest);
          sgId = subgraphs.has(title) ? `${title}#${++sgSeq}` : title;
        }
      }
      if (nodes.has(sgId)) nodes.delete(sgId);
      const entry: SubgraphEntry = {
        id: sgId,
        title,
        parent: scopeStack[scopeStack.length - 1],
        order: ++orderSeq,
        mindNode: createNode({ parent: null, text: title, kind: "list", level: 0, box: { span: 1, title: "" } }),
      };
      subgraphs.set(sgId, entry);
      scopeStack.push(sgId);
      hasMermaidSyntax = true;
      continue;
    }

    const groups: ParsedNodeToken[][] = [];
    const chainEdges: ParsedEdgeToken[] = [];
    const first = scanNodeGroup(stmt, 0);
    if (!first) {
      if (!fenced || EDGE_LIKE_RE.test(stmt)) return null;
      continue;
    }
    groups.push(first.tokens);
    let pos = first.nextPos;
    let valid = true;

    while (pos < stmt.length) {
      const edgeRes = scanEdgeToken(stmt, pos);
      if (!edgeRes) {
        valid = false;
        break;
      }
      const nextGroup = scanNodeGroup(stmt, edgeRes.nextPos);
      if (!nextGroup) {
        valid = false;
        break;
      }
      chainEdges.push(edgeRes.edge);
      groups.push(nextGroup.tokens);
      pos = nextGroup.nextPos;
    }

    if (!valid || skipWs(stmt, pos) < stmt.length) {
      // 有连线却认不出来：整段不转，当普通文字粘贴，不能悄悄丢掉几句
      if (!fenced || EDGE_LIKE_RE.test(stmt)) return null;
      continue;
    }
    if (!chainEdges.length && groups[0].length === 1 && edgeIds.has(groups[0][0].id)) continue;
    for (const e of chainEdges) if (e.id) edgeIds.add(e.id);

    const currentScope = scopeStack[scopeStack.length - 1];
    const isStandalone = chainEdges.length === 0;
    for (const group of groups) {
      for (const tok of group) {
        if (tok.hasShape) hasMermaidSyntax = true;
        registerNode(tok, isStandalone, currentScope);
      }
    }
    if (chainEdges.length > 0) hasMermaidSyntax = true;
    for (let i = 0; i < chainEdges.length; i++) {
      const edge = chainEdges[i];
      for (const fromTok of groups[i]) {
        for (const toTok of groups[i + 1]) {
          edges.push({ from: fromTok.id, to: toTok.id, label: edge.label, dashed: edge.dashed, arrow: edge.arrow });
        }
      }
    }
  }

  if (nodes.size === 0 && subgraphs.size === 0) return null;
  if (!fenced && !hasMermaidSyntax) return null;

  return buildFlowchartForest(nodes, subgraphs, edges);
}

function buildFlowchartForest(
  nodes: Map<string, FlowNodeEntry>,
  subgraphs: Map<string, SubgraphEntry>,
  edges: FlowEdge[],
): MindNode[] | null {
  const entityNode = (id: string): MindNode | undefined => subgraphs.get(id)?.mindNode ?? nodes.get(id)?.mindNode;
  const entityCleanLabel = (id: string): string => subgraphs.get(id)?.title ?? nodes.get(id)?.label ?? id;
  const entityScope = (id: string): string | undefined => subgraphs.get(id)?.parent ?? nodes.get(id)?.scope;

  const containers = [ROOT_SCOPE, ...subgraphs.keys()];
  const usedAsTreeEdge = new Set<number>();
  let roots: MindNode[] = [];

  for (const scope of containers) {
    const entities: { id: string; order: number; isSubgraph: boolean }[] = [];
    for (const n of nodes.values()) {
      if (n.scope === scope) entities.push({ id: n.id, order: n.order, isSubgraph: false });
    }
    for (const sg of subgraphs.values()) {
      if (sg.parent === scope) entities.push({ id: sg.id, order: sg.order, isSubgraph: true });
    }
    entities.sort((a, b) => a.order - b.order);
    const inScope = new Set(entities.map((e) => e.id));
    const out = new Map<string, { idx: number; edge: FlowEdge }[]>();
    const inDegree = new Map<string, number>();
    for (const e of entities) {
      out.set(e.id, []);
      inDegree.set(e.id, 0);
    }

    for (let idx = 0; idx < edges.length; idx++) {
      const edge = edges[idx];
      if (edge.from === edge.to) continue;
      if (!inScope.has(edge.from) || !inScope.has(edge.to)) continue;
      if (subgraphs.has(edge.from)) continue;
      if (entityScope(edge.from) !== scope || entityScope(edge.to) !== scope) continue;
      out.get(edge.from)!.push({ idx, edge });
      inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1);
    }

    const visited = new Set<string>();
    const scopeRoots: MindNode[] = [];
    const bfsFrom = (startIds: string[]) => {
      const queue: string[] = [];
      for (const id of startIds) {
        if (visited.has(id)) continue;
        visited.add(id);
        scopeRoots.push(entityNode(id)!);
        queue.push(id);
      }
      while (queue.length > 0) {
        const u = queue.shift()!;
        const uNode = entityNode(u)!;
        const outgoing = out.get(u)!;
        const ordered = [...outgoing.filter((e) => !e.edge.dashed), ...outgoing.filter((e) => e.edge.dashed)];
        for (const { idx, edge } of ordered) {
          const v = edge.to;
          if (visited.has(v)) continue;
          visited.add(v);
          usedAsTreeEdge.add(idx);
          const vNode = entityNode(v)!;
          vNode.parent = uNode;
          const cleanLabel = entityCleanLabel(v);
          vNode.text = edge.label ? sanitizeNodeText(`${edge.label}：${cleanLabel}`) : cleanLabel;
          uNode.children.push(vNode);
          queue.push(v);
        }
      }
    };

    const zeroInIds = entities.filter((e) => (inDegree.get(e.id) ?? 0) === 0).map((e) => e.id);
    bfsFrom(zeroInIds);
    for (const e of entities) {
      if (!visited.has(e.id)) bfsFrom([e.id]);
    }

    if (scope === ROOT_SCOPE) {
      roots = scopeRoots;
    } else {
      const parentNode = subgraphs.get(scope)!.mindNode;
      for (const child of scopeRoots) {
        child.parent = parentNode;
        parentNode.children.push(child);
      }
    }
  }

  let nextAnchor = 1;
  const ensureAnchor = (target: MindNode): string => {
    if (!target.anchor) target.anchor = `r${nextAnchor++}`;
    return target.anchor;
  };

  for (let idx = 0; idx < edges.length; idx++) {
    if (usedAsTreeEdge.has(idx)) continue;
    const edge = edges[idx];
    if (edge.from === edge.to) continue;
    const src = entityNode(edge.from);
    const dst = entityNode(edge.to);
    if (!src || !dst) continue;
    const rel: Relation = {
      to: ensureAnchor(dst),
      label: sanitizeRelLabel(edge.label),
    };
    if (edge.dashed) rel.stroke = "dashed";
    if (edge.arrow) rel.arrow = edge.arrow;
    (src.rels ??= []).push(rel);
  }

  const setDepth = (node: MindNode, depth: number) => {
    node.depth = depth;
    for (const child of node.children) {
      child.parent = node;
      setDepth(child, depth + 1);
    }
  };
  for (const root of roots) {
    root.parent = null;
    setDepth(root, 0);
  }

  return roots.length ? roots : null;
}

/** 识别并解析剪贴板里的 Mermaid（mindmap / flowchart / graph）；不匹配返回 null */
export function parseMermaidClipboard(raw: string): MindNode[] | null {
  const normalized = normalizeBreaks(raw);
  const lines = normalized.split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (!lines.length) return null;

  const unwrapped = unwrapFence(lines);
  if (!unwrapped) return null;
  const header = detectHeader(unwrapped.lines);
  if (!header) return null;

  if (header.kind === "mindmap") {
    return parseMindmap(header.bodyLines, unwrapped.fenced, header.headerIndent);
  }
  return parseFlowchart(header.bodyLines, unwrapped.fenced);
}
