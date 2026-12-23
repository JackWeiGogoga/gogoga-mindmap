/**
 * [[ 补全的候选排序。脑图节点、脑图里的表格、gogoga Table 的格子共用（随 scripts/sync-table.mjs 复制到表格）。
 * 不依赖 Obsidian：调用方传进来按最近修改排好的文件列表。
 */

export interface LinkCandidate {
  /** 笔记是不带 .md 的名字，附件是带扩展名的文件名 */
  name: string;
  /** 所在文件夹（库根目录是空串） */
  folder: string;
  isNote: boolean;
}

const NAME_COLLATOR = new Intl.Collator("zh-Hans-u-co-pinyin", { numeric: true, sensitivity: "base" });

/**
 * 完全同名 → 以输入开头 → 包含输入 → 路径里包含；同一档里笔记排在图片等附件前面（B 站 FORMORE：表格里图片排在前面）。
 * 没输入时按传进来的顺序（最近修改）、笔记在前；有输入时同档按名称，中文按拼音
 */
export function rankLinkTargets<T extends LinkCandidate>(list: Iterable<T>, query: string, max: number): T[] {
  const q = query.trim().toLowerCase();
  const scored: { t: T; s: number }[] = [];
  let notes = 0;
  for (const t of list) {
    const name = t.name.toLowerCase();
    const m = !q ? 0 : name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : `${t.folder}/${name}`.toLowerCase().includes(q) ? 3 : -1;
    if (m < 0) continue;
    scored.push({ t, s: m + (t.isNote ? 0 : 0.5) });
    if (t.isNote) notes++;
    // 没输入时候选是全库：凑够 max 条笔记就不用再往下看了
    if (!q && notes >= max) break;
  }
  // sort 是稳定的：同分的保持传进来的顺序
  return scored
    .sort((a, b) => a.s - b.s || (q ? NAME_COLLATOR.compare(a.t.name, b.t.name) : 0))
    .slice(0, max)
    .map((x) => x.t);
}

/** 光标前正在写的 [[链接]]。start 是 [[ 后面那个位置 */
export type LinkInput =
  | { kind: "file"; start: number; query: string }
  /** 写到了 #：path 是 # 前的笔记名，空串是当前笔记 */
  | { kind: "heading"; start: number; path: string; query: string }
  /** 写到了 ^ 或 #^：path 是前面的笔记名，空串是当前笔记 */
  | { kind: "block"; start: number; path: string; query: string }
  /** 在没写完的链接里，但没有补全：别名（|）、多级标题（#甲#乙）、全局块搜索（^^） */
  | { kind: "other" };

/** 看光标前是不是没写完的 [[链接]]；不是就返回 null。在链接里时 # 不是标签，不能弹标签列表 */
export function linkInput(before: string): LinkInput | null {
  const m = /\[\[([^[\]\n]*)$/.exec(before);
  if (!m) return null;
  const body = m[1];
  const start = before.length - body.length;
  if (body.includes("|")) return { kind: "other" };
  const hash = body.indexOf("#");
  const caret = body.indexOf("^");
  if (caret >= 0 && (hash < 0 || caret < hash)) {
    const path = body.slice(0, caret).trim();
    const query = body.slice(caret + 1);
    // [[^^ 是 Obsidian 的全库块搜索，这里不做
    if (!path && query.startsWith("^")) return { kind: "other" };
    return { kind: "block", start, path, query };
  }
  if (hash >= 0) {
    const sub = body.slice(hash + 1);
    if (sub.startsWith("^")) return { kind: "block", start, path: body.slice(0, hash).trim(), query: sub.slice(1) };
    return sub.includes("#") || sub.includes("^") ? { kind: "other" } : { kind: "heading", start, path: body.slice(0, hash).trim(), query: sub };
  }
  return { kind: "file", start, query: body };
}

/**
 * 选中补全候选时看光标紧后面（同一行内）还有没有未闭合的 |别名]] 或 ]]：
 * - 有 |别名]]（里面不含 [[ / ]]）就吞掉并把 |别名 保留下来，避免残余 |试试]]；
 * - 只有 ]] 就照旧吞掉避免重复括号。
 */
export function completeLinkTail(after: string): { consume: number; suffix: string } {
  const alias = /^[ \t]*(\|[^\n]*?)\]\]/.exec(after);
  if (alias && !alias[1].includes("[[") && !alias[1].includes("]]")) {
    return { consume: alias[0].length, suffix: alias[1] };
  }
  const close = /^[ \t]*\]\]/.exec(after);
  if (close) return { consume: close[0].length, suffix: "" };
  return { consume: 0, suffix: "" };
}

export interface HeadingCandidate {
  /** 列表里显示的标题：去掉 %%注释%%（脑图的标记也写在里面） */
  name: string;
  level: number;
  /** 写在 # 后面的文字，和 Obsidian 自己补全的一样 */
  link: string;
}

/**
 * Obsidian 缓存里的标题 → 候选。toLink 是 Obsidian 的 stripHeadingForLink：链接要从标题原文来，
 * 注释、看不见的字符（U+2060）都得留着，少了 Obsidian 就找不到这个标题（#25）
 */
export function headingCandidates(headings: Iterable<{ heading: string; level: number }>, toLink: (heading: string) => string): HeadingCandidate[] {
  const out: HeadingCandidate[] = [];
  for (const h of headings) {
    const link = toLink(h.heading);
    if (link.trim()) out.push({ name: h.heading.replace(/%%.*?%%/g, "").trim() || h.heading, level: h.level, link });
  }
  return out;
}

const normQuery = (s: string) =>
  s
    .replace(/\u200b|\u200c|\u200d|\u2060|\ufeff/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/** 按打的字筛标题：以它开头的在前，同档按在笔记里的先后。看不见的字符打不出来，比较时去掉 */
export function rankHeadings(list: HeadingCandidate[], query: string, max: number): HeadingCandidate[] {
  const q = normQuery(query);
  const starts: HeadingCandidate[] = [];
  const has: HeadingCandidate[] = [];
  for (const h of list) {
    const texts = [normQuery(h.name), normQuery(h.link)];
    if (texts.some((x) => x.startsWith(q))) starts.push(h);
    else if (texts.some((x) => x.includes(q))) has.push(h);
  }
  return [...starts, ...has].slice(0, max);
}

// ---------- 块引用（^ / #^）提取、排序、ID 生成与写回 ----------

export type BlockKind = "heading" | "paragraph" | "listItem" | "table" | "code" | "blockquote" | "callout" | "math";

export interface BlockCandidate {
  kind: BlockKind;
  /** 列表里显示的文案：去掉 %%注释%% 与行尾 ^id */
  display: string;
  /** 块已有的 ^id（不含 ^），没有就是 undefined */
  id?: string;
  startOffset: number;
  endOffset: number;
  startLine: number;
  endLine: number;
  /** 对齐 Obsidian 原生写回规则：段落与列表项写在行尾（inline），其余块另起空行写在块后（after） */
  idPlacement: "inline" | "after";
}

interface LineInfo {
  index: number;
  start: number;
  end: number;
  eolEnd: number;
  text: string;
}

const BLANK_RE = /^[ \t]*$/;
const HR_RE = /^[ \t]{0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const STANDALONE_BLOCK_ID_RE = /^[ \t]{0,3}\^([A-Za-z0-9-]+)[ \t]*$/;
const INDENTED_BLOCK_ID_RE = /^[ \t]+\^([A-Za-z0-9-]+)[ \t]*$/;
const HEADING_RE = /^[ \t]{0,3}(#{1,6})(?:[ \t]+(.*))?$/;
const FENCE_RE = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/;
const MATH_SINGLE_RE = /^[ \t]{0,3}\$\$(.+?)\$\$[ \t]*(?:\^([A-Za-z0-9-]+))?[ \t]*$/;
const MATH_OPEN_RE = /^[ \t]{0,3}\$\$[ \t]*$/;
const QUOTE_RE = /^[ \t]{0,3}>(.*)$/;
const CALLOUT_RE = /^[ \t]{0,3}>[ \t]*\[!([^\]\n]+)\][+-]?(?:[ \t]*(.*))?$/;
const TABLE_DELIM_RE = /^[ \t]{0,3}\|?[ \t]*:?-{1,}:?[ \t]*(?:\|[ \t]*:?-{1,}:?[ \t]*)+\|?[ \t]*$/;
const TABLE_DELIM_SINGLE_RE = /^[ \t]{0,3}\|[ \t]*:?-{1,}:?[ \t]*\|[ \t]*$/;
const LIST_RE = /^([ \t]*)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/;
const TASK_PREFIX_RE = /^\[.\][ \t]+/;
const INLINE_BLOCK_ID_RE = /[ \t]+\^([A-Za-z0-9-]+)[ \t]*$/;
const GLOBAL_BLOCK_ID_RE = /(?:^|[ \t])\^([A-Za-z0-9-]+)(?=[ \t]*(?:\r?\n|$))/gm;

function splitLines(src: string): LineInfo[] {
  const out: LineInfo[] = [];
  let pos = 0;
  let index = 0;
  while (pos < src.length) {
    const lf = src.indexOf("\n", pos);
    if (lf < 0) {
      const end = src.endsWith("\r") ? src.length - 1 : src.length;
      out.push({ index, start: pos, end, eolEnd: src.length, text: src.slice(pos, end) });
      break;
    }
    const end = lf > pos && src[lf - 1] === "\r" ? lf - 1 : lf;
    out.push({ index, start: pos, end, eolEnd: lf + 1, text: src.slice(pos, end) });
    pos = lf + 1;
    index++;
  }
  return out;
}

function indentWidth(ws: string): number {
  let w = 0;
  for (const ch of ws) w += ch === "\t" ? 4 : 1;
  return w;
}

function leadingWs(text: string): string {
  const m = /^[ \t]*/.exec(text);
  return m ? m[0] : "";
}

function trimEndOffset(line: LineInfo): number {
  return line.start + line.text.trimEnd().length;
}

function stripObsComments(s: string): string {
  return s.replace(/%%[\s\S]*?%%/g, "");
}

function stripBlockComments(s: string): string {
  return s.replace(/%%[\s\S]*?%%/g, "").replace(/<!--[\s\S]*?-->/g, "");
}

function collapseWs(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function countOccurrences(s: string, sub: string): number {
  let n = 0;
  let pos = 0;
  while ((pos = s.indexOf(sub, pos)) >= 0) {
    n++;
    pos += sub.length;
  }
  return n;
}

function splitInlineBlockId(line: string): { text: string; id?: string } {
  const m = INLINE_BLOCK_ID_RE.exec(line);
  if (!m) return { text: line };
  return { text: line.slice(0, m.index).trimEnd(), id: m[1] };
}

function parseFence(text: string): { char: string; len: number } | null {
  const m = FENCE_RE.exec(text);
  if (!m) return null;
  if (m[1][0] === "`" && m[2].includes("`")) return null;
  return { char: m[1][0], len: m[1].length };
}

function isClosingFence(text: string, fence: { char: string; len: number }): boolean {
  const m = /^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/.exec(text);
  return !!m && m[1][0] === fence.char && m[1].length >= fence.len;
}

function isUnclosedObsComment(text: string): boolean {
  return /^[ \t]{0,3}%%/.test(text) && countOccurrences(text, "%%") % 2 === 1;
}

function isUnclosedHtmlComment(text: string): boolean {
  if (!/^[ \t]{0,3}<!--/.test(text)) return false;
  const open = text.lastIndexOf("<!--");
  const close = text.lastIndexOf("-->");
  return open > close;
}

function isPureSingleLineComment(text: string): boolean {
  return (text.includes("%%") || text.includes("<!--")) && stripBlockComments(text).trim() === "";
}

function formatCalloutType(raw: string): string {
  const clean = raw.trim().replace(/-/g, " ").toLowerCase();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "";
}

function tableRowDisplay(line: string): string {
  let body = line.trim();
  if (body.startsWith("|")) body = body.slice(1);
  if (body.endsWith("|") && !body.endsWith("\\|")) body = body.slice(0, -1);
  const cells: string[] = [];
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "|" && (i === 0 || body[i - 1] !== "\\")) {
      cells.push(body.slice(start, i));
      start = i + 1;
    }
  }
  cells.push(body.slice(start));
  return cells
    .map((cell) => collapseWs(stripBlockComments(cell).replace(/\\\|/g, "|")))
    .filter(Boolean)
    .join(" ");
}

/**
 * 从 Markdown 原文里提取可供块引用补全的块（对齐 Obsidian blockCache）：
 * 排除 YAML frontmatter、分隔线、纯 %%...%% / <!--...--> 注释块；
 * 包含标题、段落、列表项、表格、代码块、callout、引用块、公式块。
 */
export function extractBlocks(src: string): BlockCandidate[] {
  const lines = splitLines(src);
  if (!lines.length) return [];
  const out: BlockCandidate[] = [];
  let i = 0;

  // 跳过 YAML frontmatter
  if (lines[0].text === "---") {
    for (let j = 1; j < lines.length; j++) {
      if (/^(?:---|\.\.\.)[ \t]*$/.test(lines[j].text)) {
        i = j + 1;
        break;
      }
    }
  }

  const isTableStartAt = (idx: number, trimmed = false): boolean => {
    if (idx + 1 >= lines.length) return false;
    const cur = trimmed ? lines[idx].text.trim() : lines[idx].text;
    const nxt = trimmed ? lines[idx + 1].text.trim() : lines[idx + 1].text;
    if (!cur.includes("|")) return false;
    if (TABLE_DELIM_RE.test(nxt)) return true;
    return TABLE_DELIM_SINGLE_RE.test(nxt) && cur.trim().startsWith("|") && cur.trim().endsWith("|");
  };

  const standaloneIdAt = (idx: number): string | null => {
    const m = STANDALONE_BLOCK_ID_RE.exec(lines[idx].text);
    if (!m) return null;
    return idx + 1 >= lines.length || BLANK_RE.test(lines[idx + 1].text) ? m[1] : null;
  };

  const isBlockStartAt = (idx: number, trimmed = false): boolean => {
    const t = trimmed ? lines[idx].text.trim() : lines[idx].text;
    if (BLANK_RE.test(t) || HR_RE.test(t) || HEADING_RE.test(t) || parseFence(t) || QUOTE_RE.test(t) || MATH_SINGLE_RE.test(t) || MATH_OPEN_RE.test(t)) return true;
    if (isTableStartAt(idx, trimmed)) return true;
    if (isUnclosedObsComment(t) || isUnclosedHtmlComment(t) || isPureSingleLineComment(t)) return true;
    if (trimmed ? INDENTED_BLOCK_ID_RE.test(lines[idx].text) && (idx + 1 >= lines.length || BLANK_RE.test(lines[idx + 1].text)) : standaloneIdAt(idx) !== null) return true;
    return false;
  };

  let lastTopBlock: BlockCandidate | null = null;
  let activeListRootIndent: number | null = null;

  while (i < lines.length) {
    const line = lines[i];
    const text = line.text;

    if (BLANK_RE.test(text)) {
      i++;
      continue;
    }

    // 列表项下方缩进的非列表子内容（如脑图列表节点的备注段落、表格、代码块）：跳过不拆成碎块
    if (activeListRootIndent !== null) {
      const lm = LIST_RE.exec(text);
      if (!lm) {
        const wsIndent = indentWidth(leadingWs(text));
        if (wsIndent > activeListRootIndent) {
          const fence = parseFence(text.trimStart());
          i++;
          if (fence) {
            while (i < lines.length && !isClosingFence(lines[i].text.trimStart(), fence)) i++;
            if (i < lines.length) i++;
          }
          continue;
        }
        activeListRootIndent = null;
      }
    }

    if (HR_RE.test(text)) {
      lastTopBlock = null;
      i++;
      continue;
    }

    const soloId = standaloneIdAt(i);
    if (soloId !== null) {
      if (lastTopBlock) {
        lastTopBlock.id = soloId;
        lastTopBlock = null;
      }
      i++;
      continue;
    }

    if (isUnclosedObsComment(text)) {
      lastTopBlock = null;
      i++;
      while (i < lines.length && !lines[i].text.includes("%%")) i++;
      if (i < lines.length) i++;
      continue;
    }

    if (isUnclosedHtmlComment(text)) {
      lastTopBlock = null;
      i++;
      while (i < lines.length && !lines[i].text.includes("-->")) i++;
      if (i < lines.length) i++;
      continue;
    }

    if (isPureSingleLineComment(text)) {
      lastTopBlock = null;
      i++;
      continue;
    }

    // 代码块
    const fence = parseFence(text);
    if (fence) {
      const startLine = i;
      const body: string[] = [];
      let endLine = i;
      i++;
      while (i < lines.length) {
        if (isClosingFence(lines[i].text, fence)) {
          endLine = i;
          i++;
          break;
        }
        body.push(lines[i].text);
        endLine = i;
        i++;
      }
      const display = collapseWs(stripObsComments(body.join(" ")));
      if (display) {
        const block: BlockCandidate = {
          kind: "code",
          display,
          startOffset: lines[startLine].start,
          endOffset: lines[endLine].end,
          startLine,
          endLine,
          idPlacement: "after",
        };
        out.push(block);
        lastTopBlock = block;
      } else {
        lastTopBlock = null;
      }
      continue;
    }

    // 单行 $$...$$ 公式块
    const ms = MATH_SINGLE_RE.exec(text);
    if (ms) {
      const display = collapseWs(stripObsComments(ms[1]));
      if (display) {
        const block: BlockCandidate = {
          kind: "math",
          display,
          ...(ms[2] ? { id: ms[2] } : {}),
          startOffset: line.start,
          endOffset: line.end,
          startLine: i,
          endLine: i,
          idPlacement: "after",
        };
        out.push(block);
        lastTopBlock = block;
      } else {
        lastTopBlock = null;
      }
      i++;
      continue;
    }

    // 多行 $$ ... $$ 公式块
    if (MATH_OPEN_RE.test(text)) {
      const startLine = i;
      const body: string[] = [];
      let endLine = i;
      i++;
      while (i < lines.length) {
        if (MATH_OPEN_RE.test(lines[i].text)) {
          endLine = i;
          i++;
          break;
        }
        body.push(lines[i].text);
        endLine = i;
        i++;
      }
      const display = collapseWs(stripObsComments(body.join(" ")));
      if (display) {
        const block: BlockCandidate = {
          kind: "math",
          display,
          startOffset: lines[startLine].start,
          endOffset: lines[endLine].end,
          startLine,
          endLine,
          idPlacement: "after",
        };
        out.push(block);
        lastTopBlock = block;
      } else {
        lastTopBlock = null;
      }
      continue;
    }

    // 标题
    const hm = HEADING_RE.exec(text);
    if (hm) {
      const level = hm[1].length;
      const raw = (hm[2] ?? "").replace(/[ \t]+#+[ \t]*$/, "");
      const split = splitInlineBlockId(raw);
      const displayText = collapseWs(stripBlockComments(split.text));
      if (displayText) {
        const block: BlockCandidate = {
          kind: "heading",
          display: `${"#".repeat(level)} ${displayText}`,
          ...(split.id ? { id: split.id } : {}),
          startOffset: line.start,
          endOffset: line.end,
          startLine: i,
          endLine: i,
          idPlacement: "after",
        };
        out.push(block);
        lastTopBlock = block;
      } else {
        lastTopBlock = null;
      }
      i++;
      continue;
    }

    // 引用块 / callout
    if (QUOTE_RE.test(text)) {
      const startLine = i;
      const cm = CALLOUT_RE.exec(text);
      const isCallout = !!cm;
      const parts: string[] = [];
      let endLine = i;
      if (cm) {
        const title = (cm[2] ?? "").trim() || formatCalloutType(cm[1]);
        if (title) parts.push(title);
        i++;
      }
      while (i < lines.length) {
        const t = lines[i].text;
        if (BLANK_RE.test(t)) break;
        const qm = QUOTE_RE.exec(t);
        if (qm) {
          parts.push(qm[1].replace(/^[ \t]/, ""));
          endLine = i;
          i++;
          continue;
        }
        if (isBlockStartAt(i) || LIST_RE.test(t)) break;
        parts.push(t);
        endLine = i;
        i++;
      }
      let id: string | undefined;
      if (parts.length > (isCallout && cm?.[2] === "" ? 1 : 0)) {
        const lastIdx = parts.length - 1;
        const split = splitInlineBlockId(parts[lastIdx]);
        if (split.id) {
          id = split.id;
          parts[lastIdx] = split.text;
        }
      }
      const display = collapseWs(stripBlockComments(parts.join(" ")));
      if (display) {
        const block: BlockCandidate = {
          kind: isCallout ? "callout" : "blockquote",
          display,
          ...(id ? { id } : {}),
          startOffset: lines[startLine].start,
          endOffset: lines[endLine].end,
          startLine,
          endLine,
          idPlacement: "after",
        };
        out.push(block);
        lastTopBlock = block;
      } else {
        lastTopBlock = null;
      }
      continue;
    }

    // GFM 表格
    if (isTableStartAt(i)) {
      const startLine = i;
      const rows = [tableRowDisplay(lines[i].text)];
      let endLine = i + 1;
      i += 2;
      while (i < lines.length) {
        const t = lines[i].text;
        if (BLANK_RE.test(t) || !t.includes("|") || isBlockStartAt(i) || LIST_RE.test(t)) break;
        rows.push(tableRowDisplay(t));
        endLine = i;
        i++;
      }
      const display = collapseWs(rows.join(" "));
      if (display) {
        const block: BlockCandidate = {
          kind: "table",
          display,
          startOffset: lines[startLine].start,
          endOffset: lines[endLine].end,
          startLine,
          endLine,
          idPlacement: "after",
        };
        out.push(block);
        lastTopBlock = block;
      } else {
        lastTopBlock = null;
      }
      continue;
    }

    // 列表项（子列表项在后续循环按文档顺序逐个产出）
    const lm = LIST_RE.exec(text);
    if (lm) {
      lastTopBlock = null;
      const itemIndent = indentWidth(lm[1]);
      if (activeListRootIndent === null || itemIndent < activeListRootIndent) activeListRootIndent = itemIndent;
      const startLine = i;
      const firstBody = lm[3].replace(TASK_PREFIX_RE, "");
      const bodyParts = [firstBody];
      let endLine = i;
      i++;
      while (i < lines.length) {
        const t = lines[i].text;
        if (BLANK_RE.test(t) || LIST_RE.test(t) || isBlockStartAt(i, indentWidth(leadingWs(t)) > itemIndent)) break;
        // 缩进的后续行可能是脑图节点备注，不吞进节点文字；只有同级/更浅的懒续行才并入
        if (indentWidth(leadingWs(t)) > itemIndent) break;
        bodyParts.push(t);
        endLine = i;
        i++;
      }
      // 识别行尾 ^id（优先看末行，再看首行以兼容带备注的脑图列表项）
      let id: string | undefined;
      const lastSplit = splitInlineBlockId(bodyParts[bodyParts.length - 1]);
      if (lastSplit.id) {
        id = lastSplit.id;
        bodyParts[bodyParts.length - 1] = lastSplit.text;
      } else if (bodyParts.length > 1) {
        const firstSplit = splitInlineBlockId(bodyParts[0]);
        if (firstSplit.id) {
          id = firstSplit.id;
          bodyParts[0] = firstSplit.text;
        }
      }
      // 兼容空行后缩进的单独 ^id 行
      if (!id) {
        let k = i;
        while (k < lines.length && BLANK_RE.test(lines[k].text)) k++;
        if (k < lines.length && INDENTED_BLOCK_ID_RE.test(lines[k].text) && indentWidth(leadingWs(lines[k].text)) > itemIndent && (k + 1 >= lines.length || BLANK_RE.test(lines[k + 1].text))) {
          id = INDENTED_BLOCK_ID_RE.exec(lines[k].text)![1];
          i = k + 1;
        }
      }
      const display = collapseWs(stripBlockComments(bodyParts.join(" ")));
      if (display) {
        out.push({
          kind: "listItem",
          display,
          ...(id ? { id } : {}),
          startOffset: lines[startLine].start,
          endOffset: trimEndOffset(lines[endLine]),
          startLine,
          endLine,
          idPlacement: "inline",
        });
      }
      continue;
    }

    // 普通段落
    const startLine = i;
    const parts = [text];
    let endLine = i;
    i++;
    while (i < lines.length) {
      const t = lines[i].text;
      if (BLANK_RE.test(t) || LIST_RE.test(t) || isBlockStartAt(i)) break;
      parts.push(t);
      endLine = i;
      i++;
    }
    const lastSplit = splitInlineBlockId(parts[parts.length - 1]);
    if (lastSplit.id) parts[parts.length - 1] = lastSplit.text;
    const display = collapseWs(stripBlockComments(parts.join(" ")));
    if (display) {
      const block: BlockCandidate = {
        kind: "paragraph",
        display,
        ...(lastSplit.id ? { id: lastSplit.id } : {}),
        startOffset: lines[startLine].start,
        endOffset: trimEndOffset(lines[endLine]),
        startLine,
        endLine,
        idPlacement: "inline",
      };
      out.push(block);
      lastTopBlock = block;
    } else {
      lastTopBlock = null;
    }
  }

  return out;
}

/** 收集文本中已经出现过的全部块 ID（统一小写，便于去重冲突检查） */
export function collectBlockIds(src: string): Set<string> {
  const used = new Set<string>();
  for (const b of extractBlocks(src)) if (b.id) used.add(b.id.toLowerCase());
  GLOBAL_BLOCK_ID_RE.lastIndex = 0;
  for (let m: RegExpExecArray | null; (m = GLOBAL_BLOCK_ID_RE.exec(src)); ) {
    used.add(m[1].toLowerCase());
  }
  return used;
}

/** 生成不与 used 冲突的 6 位小写十六进制块 ID（对齐 Obsidian 原生 pt(6)） */
export function generateBlockId(used: ReadonlySet<string>, rand: () => number = Math.random): string {
  for (let attempt = 0; attempt < 1024; attempt++) {
    let id = "";
    for (let i = 0; i < 6; i++) id += Math.floor(rand() * 16).toString(16);
    if (!used.has(id.toLowerCase())) return id;
  }
  // 极端情况兜底
  let n = used.size + 1;
  while (used.has(n.toString(16).padStart(6, "0"))) n++;
  return n.toString(16).padStart(6, "0");
}

/** 把 ^id 写回目标块：段落/列表项写在行尾，其余块另起空行写在块后（后面紧跟非空内容时再补空行） */
export function insertBlockId(src: string, block: Pick<BlockCandidate, "endOffset" | "idPlacement">, id: string): string {
  if (block.idPlacement === "inline") {
    return `${src.slice(0, block.endOffset)} ^${id}${src.slice(block.endOffset)}`;
  }
  const after = src.slice(block.endOffset);
  const eol = after.startsWith("\r\n") || (src.includes("\r\n") && !after.startsWith("\n")) ? "\r\n" : "\n";
  const hasGapOrEof = after === "" || /^\r?\n(?:\r?\n|$)/.test(after);
  const addition = `${eol}${eol}^${id}${hasGapOrEof ? "" : eol}`;
  return src.slice(0, block.endOffset) + addition + after;
}

/**
 * 基于最新原文核对目标块并写回 ^id：
 * - 若目标块已有 ^id，直接复用且不改动原文；
 * - 若找不到目标块，返回 { id: null, text: src }；
 * - 否则生成不冲突的 6 位 ^id 按原生规则写入。
 */
export function applyBlockId(
  src: string,
  target: Pick<BlockCandidate, "kind" | "display" | "startOffset" | "endOffset" | "idPlacement">,
  extraUsed?: ReadonlySet<string>,
  rand?: () => number,
): { id: string | null; text: string } {
  const blocks = extractBlocks(src);
  let matched = blocks.find((b) => b.kind === target.kind && b.display === target.display && b.startOffset === target.startOffset && b.endOffset === target.endOffset);
  if (!matched) {
    let bestDist = Infinity;
    for (const b of blocks) {
      if (b.kind !== target.kind || b.display !== target.display) continue;
      const dist = Math.abs(b.startOffset - target.startOffset);
      if (dist < bestDist) {
        bestDist = dist;
        matched = b;
      }
    }
  }
  if (!matched) return { id: null, text: src };
  if (matched.id) return { id: matched.id, text: src };
  const used = collectBlockIds(src);
  if (extraUsed) for (const u of extraUsed) used.add(u.toLowerCase());
  const id = generateBlockId(used, rand);
  return { id, text: insertBlockId(src, matched, id) };
}

/**
 * 按打的字筛块候选：
 * - 没打字按笔记里的先后顺序；
 * - 精确 ID 或开头匹配排最前 → ID 包含 → 整段包含 → 多词空格分词全包含；
 * - 同档保持笔记里的先后顺序。
 */
export function rankBlocks(list: readonly BlockCandidate[], query: string, max: number): BlockCandidate[] {
  const q = normQuery(query);
  if (!q) return list.slice(0, max);
  const terms = q.split(" ").filter(Boolean);
  const tiers: BlockCandidate[][] = [[], [], [], []];
  for (const b of list) {
    const disp = normQuery(b.display);
    const id = b.id ? b.id.toLowerCase() : "";
    const headingBody = b.kind === "heading" ? disp.replace(/^#{1,6}\s+/, "") : "";
    if (id === q || disp.startsWith(q) || (headingBody && headingBody.startsWith(q))) tiers[0].push(b);
    else if (id && terms.every((t) => id.includes(t))) tiers[1].push(b);
    else if (disp.includes(q)) tiers[2].push(b);
    else if (terms.every((t) => disp.includes(t))) tiers[3].push(b);
  }
  return [...tiers[0], ...tiers[1], ...tiers[2], ...tiers[3]].slice(0, max);
}
