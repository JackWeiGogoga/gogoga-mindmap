/**
 * 在一篇笔记里找表格：哪几行是表格、下面有没有我们的注释。
 * 注释放在表格下面：放在上面紧贴着时，没装插件的 Obsidian 实时预览不把它当表格。
 * 表格下面已经有别人的东西时，原样留着、我们的注释排在后面（2026-11-06 实测）：
 * - Advanced Tables 的公式 `<!-- TBLFM: ... -->` 紧跟在表格下面：我们的注释接在公式后面
 * - 块标识 `^id` 紧跟在表格下面：它后面必须是空行才算这张表的块标识，所以是「表格、^id、空行、我们的注释」
 * 顶格的表格，加上列表项下面缩进写的表格（脑图节点下的表格就是这样存的）：每行缩进一样，
 * 往上找到的第一行缩进更少的必须是列表项（它就是这张表的主人），表格紧跟在这一项后面或者隔一个空行。
 * Obsidian 自己在列表里：实时预览不显示表格（露出源码），阅读视图只认前面空一行的。
 * 代码块、frontmatter 里的跳过，不在列表里的缩进（缩进代码块）也跳过。
 * 引用（> 开头）和 callout 里的表格：给了 quotes 才找（脑图的备注不找）。callout 在标题下面一层，表格紧跟在标题下面也算（小红书反馈）。
 * 每行前面的缩进和 > 必须一模一样，写回时原样补上。
 */

import { isDelimiterRow, parseMetaLine, parseTable as parseTableRows, serializeBlock, splitRow, type Table, type TableMeta } from "./table";

export interface TableBlock {
  /** 表头所在行（从 0 开始） */
  start: number;
  /** 表格最后一行的下一行 */
  end: number;
  /** 表格下面紧跟的注释所在行；没有注释是 null */
  metaLine: number | null;
  /** 整块（表格 + 夹在中间的行 + 注释）最后一行的下一行；写回时替换 [start, stop) */
  stop: number;
  meta: TableMeta | null;
  /** 表格和我们的注释之间要原样留着的行（公式注释、块标识和它后面的空行），已去掉缩进 */
  tail: string[];
  /** 每行前面原样留着的东西：缩进（列表里的表格）、引用的 >（「> 」「> > 」「\t> 」）；顶格的是空串 */
  indent: string;
  /** 在几层引用里；不在引用里是 0 */
  quote: number;
  /** tail 里那些空行在文件里的原文（引用里是「>」），按顺序；写回时照着补 */
  blanks: string[];
  /** 列表里的表格：它所属的列表项在第几行；顶格的是 null */
  owner: number | null;
  /** 在 callout 里（哪一层都算）：实时预览里光标离开 callout，Obsidian 就把整块换成渲染好的样子 */
  callout?: boolean;
}

const TBLFM_RE = /^<!--\s*TBLFM:.*-->\s*$/;
const BLOCK_ID_RE = /^\^[A-Za-z0-9-]+\s*$/;

// 列表里的代码块也是缩进的，围栏前面允许任意缩进
const FENCE_RE = /^[ \t]*(`{3,}|~{3,})/;
const LIST_RE = /^[ \t]*(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/;

function indentOf(line: string): string {
  return /^[ \t]*/.exec(line)![0];
}

/** 缩进有多宽（tab 算 4） */
function indentWidth(ws: string): number {
  let w = 0;
  for (const ch of ws) w += ch === "\t" ? 4 : 1;
  return w;
}

/** 这一行去掉 indent 以后的内容；缩进不是正好 indent 就返回 null */
function strip(line: string | undefined, indent: string): string | null {
  if (line === undefined || !line.startsWith(indent)) return null;
  const rest = line.slice(indent.length);
  return /^\s/.test(rest) ? null : rest;
}

/** 缩进的表格往上找主人：第一行缩进更少的非空行得是列表项，返回它的行号 */
function ownerOf(lines: readonly string[], i: number, indent: string): number | null {
  const w = indentWidth(indent);
  for (let j = i - 1; j >= 0; j--) {
    const l = lines[j];
    if (!l.trim()) continue;
    if (indentWidth(indentOf(l)) < w) return LIST_RE.test(l) ? j : null;
  }
  return null;
}

/** 能当表格行的：不缩进、不是引用，有竖线、不是空行 */
function rowLike(line: string): boolean {
  if (!line.trim() || !line.includes("|")) return false;
  if (/^\s/.test(line) || line.startsWith(">") || line.startsWith("<!--")) return false;
  return true;
}

/** 表格上一行是这些时，Obsidian 一定把它当表格：空行、标题、单独一行的 HTML 注释 */
function blockBoundary(line: string): boolean {
  const t = line.trim();
  return t === "" || /^#{1,6}\s/.test(t) || (t.startsWith("<!--") && t.endsWith("-->"));
}

/** 引用里的行：前面的缩进和 >（每个 > 后面最多带一个空格） */
const QUOTE_PREFIX = /^[ \t]*(?:> ?)+/;
/** 这一行（去掉外层引用后）是引用，包括写在列表项那一行的（- > 文字） */
const QUOTED_LINE = /^[ \t]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+)*>/;
const CALLOUT_RE = /^\s*\[![^\]]+\]/;

/** 一行前面的缩进和引用的 >；不在引用里就只有缩进 */
export function linePrefix(line: string): string {
  return QUOTE_PREFIX.exec(line)?.[0] ?? indentOf(line);
}

/** 空行；引用里只有 > 的也算 */
export function blankLine(line: string): boolean {
  return line.slice(linePrefix(line).length).trim() === "";
}

const quoteDepth = (prefix: string) => prefix.split(">").length - 1;

/** 去掉 lead 缩进和 k 层引用以后的内容；没有这么多层就返回 null */
function inner(line: string | undefined, lead: string, k: number): string | null {
  if (line === undefined || !line.startsWith(lead)) return null;
  let s = line.slice(lead.length);
  for (let n = 0; n < k; n++) {
    const m = /^ {0,3}> ?/.exec(s);
    if (!m) return null;
    s = s.slice(m[0].length);
  }
  return s;
}

/**
 * 第 i 行开始的引用里的表格能不能接管：从最外层引用往里一层层看，能的话说在不在 callout 里。
 * 引用里的代码块、前面是文字（Obsidian 当成同一段）都不行。拿不准的一律不管，交给 Obsidian
 */
function quoteOk(lines: readonly string[], i: number, lead: string, depth: number): "quote" | "callout" | null {
  let header = -1;
  let callout = false;
  for (let k = 1; k <= depth; k++) {
    // 这一层引用从哪一行开始
    let start = i;
    while (start > 0 && inner(lines[start - 1], lead, k) !== null) start--;
    // callout 的标题行：表格紧跟在标题下面也算在开头
    if (CALLOUT_RE.test(inner(lines[start], lead, k)!)) {
      callout = true;
      if (k === depth) header = start;
    }
    let fence: string | null = null;
    for (let j = start; j < i; j++) {
      const c = inner(lines[j], lead, k)!;
      const f = FENCE_RE.exec(c);
      if (fence) {
        if (f && f[1][0] === fence[0] && f[1].length >= fence.length && c.trim() === f[1]) fence = null;
      } else if (f) fence = f[1];
    }
    if (fence) return null;
    // 上面紧挨着的几行里还有引用：中间没带 > 的文字是那一段的续行，这一行也接在那一段后面；
    // 写法（缩进）不一样的引用、写在列表项那一行的引用（- > 文字）也是同一个引用
    for (let j = start - 1; j >= 0; j--) {
      const c = k === 1 ? lines[j] : inner(lines[j], lead, k - 1);
      if (c === null || !c.trim()) break;
      if (QUOTED_LINE.test(c)) return null;
      if (LIST_RE.test(c) || /^\s*#{1,6}\s/.test(c)) break;
    }
  }
  // 最里面这一层：表格在引用开头，或者上一行是空行、标题、注释
  const above = inner(lines[i - 1], lead, depth);
  return above === null || header === i - 1 || blockBoundary(above) ? (callout ? "callout" : "quote") : null;
}

export function findTables(lines: readonly string[], opts: { quotes?: boolean } = {}): TableBlock[] {
  const out: TableBlock[] = [];
  let i = 0;
  // frontmatter
  if (lines[0]?.trim() === "---") {
    const close = lines.findIndex((l, j) => j > 0 && (l.trim() === "---" || l.trim() === "..."));
    if (close > 0) i = close + 1;
  }
  let fence: string | null = null;
  for (; i < lines.length; i++) {
    const line = lines[i];
    const f = FENCE_RE.exec(line);
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && line.trim() === f[1].trim()) fence = null;
      continue;
    }
    if (f) {
      fence = f[1];
      continue;
    }
    const indent = opts.quotes ? linePrefix(line) : indentOf(line);
    const quote = quoteDepth(indent);
    const head = line.slice(indent.length);
    const delim = strip(lines[i + 1], indent);
    if (!rowLike(head) || delim === null || !isDelimiterRow(delim)) continue;
    if (splitRow(head).length !== splitRow(delim).length) continue;
    let owner: number | null = null;
    let callout = false;
    if (quote) {
      const lead = indentOf(line);
      if (lead) {
        // 列表项下面的引用
        owner = ownerOf(lines, i, lead);
        if (owner === null || indentWidth(lead) <= indentWidth(indentOf(lines[owner]))) continue;
      }
      const ok = quoteOk(lines, i, lead, quote);
      if (!ok) continue;
      callout = ok === "callout";
    } else if (indent) {
      // 列表里的：紧跟在所属的列表项后面，或者隔一个空行；夹着别的文字时 Obsidian 当成那段文字，不动
      owner = ownerOf(lines, i, indent);
      if (owner === null || indentWidth(indent) <= indentWidth(indentOf(lines[owner]))) continue;
      if (i - 1 !== owner && lines[i - 1].trim() !== "") continue;
    } else if (i > 0 && !blockBoundary(lines[i - 1])) {
      // 紧跟在一段文字后面的不算（拿不准 Obsidian 会不会当表格，交给它原样处理）：上一行得是空行、标题、注释或笔记开头
      continue;
    }
    let end = i + 2;
    for (;;) {
      const row = strip(lines[end], indent);
      if (row === null || !rowLike(row)) break;
      end++;
    }
    // 引用里后面还有前缀写法不一样的行（「>|」「>  |」）：Obsidian 当成同一张表，只管前半张会改坏，整张不管
    const more = quote ? inner(lines[end], indentOf(line), quote) : null;
    if (more !== null && rowLike(more.trim())) {
      i = end;
      continue;
    }
    // 表格下面别人的行：公式注释（可以好几行），或者块标识（后面跟空行）
    const tail: string[] = [];
    const blanks: string[] = [];
    let k = end;
    const at = (n: number) => strip(lines[n], indent);
    // 引用里的空行得还在这一层引用里，真的空行是引用结束了
    const isBlank = (n: number) => n < lines.length && (quote ? inner(lines[n], indentOf(line), quote)?.trim() === "" : lines[n].trim() === "");
    const pushBlank = (n: number) => {
      tail.push("");
      blanks.push(quote ? lines[n] : "");
    };
    if (k < lines.length && BLOCK_ID_RE.test(at(k) ?? "")) {
      tail.push(at(k++)!);
      if (isBlank(k)) pushBlank(k++);
    } else {
      while (k < lines.length && TBLFM_RE.test(at(k) ?? "")) tail.push(at(k++)!);
    }
    // 块标识后面没有空行时，我们的注释不能紧贴着放（放了块标识就失效），这时不认后面的注释
    const blockIdNoBlank = tail.length === 1 && BLOCK_ID_RE.test(tail[0]);
    // 格式化插件（Linter「表格前后空行」这类）会在表格和我们的注释之间插空行，注释就不认了，合并、颜色全丢（B站反馈）。
    // 中间隔着空行也认：空行原样留在 tail 里，写回时照样隔着，不和格式化插件来回改
    if (!blockIdNoBlank && !(k < lines.length && parseMetaLine(at(k) ?? ""))) {
      let j = k;
      while (isBlank(j)) j++;
      if (j > k && j < lines.length && parseMetaLine(at(j) ?? "")) {
        for (; k < j; k++) pushBlank(k);
      } else if (j > k && j < lines.length && BLOCK_ID_RE.test(at(j) ?? "")) {
        // 在别处用双链引用这张表（[[#^…]]）时，Obsidian 把块标识写成「空行、^id、空行」插在表格和我们的注释中间（B站 ZhangLe）。
        // 这样也认注释，否则一引用合并、颜色、表标题表注全丢；块标识和空行原样留着
        let m = j + 1;
        while (isBlank(m)) m++;
        if (m > j + 1 && m < lines.length && parseMetaLine(at(m) ?? "")) {
          for (; k < j; k++) pushBlank(k);
          tail.push(at(k++)!);
          for (; k < m; k++) pushBlank(k);
        }
      }
    }
    const metaText = k < lines.length ? at(k) : null;
    const meta = !blockIdNoBlank && metaText !== null ? parseMetaLine(metaText) : null;
    const metaLine = meta ? k : null;
    const stop = meta ? k + 1 : k;
    if (quote && !meta) {
      // 注释的前缀写法和表格不一样：认不出来的话，改一下就会多写一条，整张不管
      let j = k;
      while (isBlank(j)) j++;
      if (parseMetaLine(inner(lines[j], indentOf(line), quote)?.trim() ?? "")) {
        i = end - 1;
        continue;
      }
    }
    out.push({ start: i, end, metaLine, meta, stop, tail, indent, quote, blanks, owner, ...(callout ? { callout } : {}) });
    i = stop - 1;
  }
  return out;
}

/** 表格那几行（去掉缩进和引用的 >），交给 parseTable */
export function blockRows(lines: readonly string[], b: TableBlock): string[] {
  return lines.slice(b.start, b.end).map((l) => l.slice(b.indent.length));
}

/**
 * 这张表的 Markdown（含表格下面的注释），换掉 [start, stop)；每行补回原来的缩进和引用的 >。
 * 空行：列表里的不补缩进；引用里的必须带 >（真的空行会把引用断开），照原来的写，新加的写成不带空格的 >
 */
export function writeBlock(t: Table, b: Pick<TableBlock, "tail" | "indent"> & { blanks?: string[] }): string[] {
  const blank = b.indent.includes(">") ? b.indent.trimEnd() : "";
  let n = 0;
  return serializeBlock(t, b.tail).map((l) => (l === "" ? b.blanks?.[n++] ?? blank : b.indent + l));
}

/** 读出这一块的表 */
export function blockTable(lines: readonly string[], b: TableBlock): Table | null {
  return parseTableRows(blockRows(lines, b), b.meta);
}
