/**
 * 节点里的表格（%%table%%）：表格就存在节点的备注里，是一张标准 Markdown 表格加表格下面一行
 * `<!-- gogoga-table: … -->` 注释（和 gogoga-table 插件同一种格式），离开脑图照样是表格。
 * 这里只管在备注文字里找到、换掉、删掉、新加这张表；画和编辑用 src/table 里同步过来的表格编辑器。
 * 一个备注里有好几张表时只管第一张，其余的留在备注里。
 */

import { captionLines } from "./table/core/caption";
import { blockTable, findTables, type TableBlock, writeBlock } from "./table/core/find";
import { emptyTable, serializeBlock, type Table } from "./table/core/table";
import { MARKER_RE, normalizeNote, parseMarkdown, pathAtLine, unescapeNote, type RootRule } from "./markdown";
import { findByPath, type MindNode } from "./model";

export interface NoteTable {
  table: Table;
  /** 备注原文（去掉标注块包装后）按行拆开 */
  lines: string[];
  /** 表格这一块在 lines 里的范围 [start, stop)（含表格下面的注释） */
  start: number;
  stop: number;
  tail: string[];
  indent: string;
}

/** 备注里的第一张表 */
export function noteTable(note: string): NoteTable | null {
  if (!note || !note.includes("|")) return null;
  const lines = unescapeNote(note).split("\n");
  for (const b of findTables(lines)) {
    const table = blockTable(lines, b);
    if (table) return { table, lines, start: b.start, stop: b.stop, tail: b.tail, indent: b.indent };
  }
  return null;
}

/** 前后的空行收掉，中间连着的空行并成一个 */
function tidy(lines: string[]): string {
  const out: string[] = [];
  for (const l of lines) {
    if (l.trim() === "" && (out.length === 0 || out[out.length - 1].trim() === "")) continue;
    out.push(l);
  }
  while (out.length && out[out.length - 1].trim() === "") out.pop();
  return out.join("\n");
}

/** 把备注里的第一张表换成 table；没有表就什么都不改 */
export function withTable(note: string, table: Table, inList: boolean): string {
  const nt = noteTable(note);
  if (!nt) return note;
  const lines = [...nt.lines.slice(0, nt.start), ...writeBlock(table, nt), ...nt.lines.slice(nt.stop)];
  return normalizeNote(lines.join("\n"), inList);
}

/** 去掉第一张表（连同它的注释）之后的备注 */
export function withoutTable(note: string, inList: boolean): string {
  const nt = noteTable(note);
  if (!nt) return note;
  return normalizeNote(tidy([...nt.lines.slice(0, nt.start), ...nt.lines.slice(nt.stop)]), inList);
}

/** 节点表格这一块（连同紧跟其后隔空行单独成行的 ^id）结束于哪一行之后 */
function noteTableStop(nt: NoteTable): number {
  let stop = nt.stop;
  let k = stop;
  while (k < nt.lines.length && nt.lines[k].trim() === "") k++;
  if (k > stop && k < nt.lines.length && BLOCK_ID_LINE.test(nt.lines[k].slice(nt.indent.length))) stop = k + 1;
  return stop;
}

/** 备注里的所有有效表格（含列表里缩进的），按文档顺序排列 */
function validNoteTables(lines: readonly string[]): { block: TableBlock; table: Table }[] {
  const out: { block: TableBlock; table: Table }[] = [];
  for (const block of findTables(lines)) {
    const table = blockTable(lines, block);
    if (table) out.push({ block, table });
  }
  return out;
}

/** 删除 [start, stop) 并只在拼接处和首尾收掉多余连续空行，避免改动别处（如代码块里）的空行 */
function spliceLines(lines: readonly string[], start: number, stop: number): string {
  const before = lines.slice(0, start);
  const after = lines.slice(stop);
  const beforeBlank = before.every((l) => l.trim() === "");
  const afterBlank = after.every((l) => l.trim() === "");
  if (afterBlank) {
    while (before.length && before[before.length - 1].trim() === "") before.pop();
    return before.join("\n");
  }
  if (beforeBlank) {
    let i = 0;
    while (i < after.length && after[i].trim() === "") i++;
    return after.slice(i).join("\n");
  }
  let hadBlank = false;
  while (before.length && before[before.length - 1].trim() === "") {
    before.pop();
    hadBlank = true;
  }
  let j = 0;
  while (j < after.length && after[j].trim() === "") {
    j++;
    hadBlank = true;
  }
  return (hadBlank ? [...before, "", ...after.slice(j)] : [...before, ...after.slice(j)]).join("\n");
}

/** 备注去掉节点里那张表以后剩下的原文（展开备注、备注图标看的是它） */
export function noteRest(note: string): string {
  const nt = noteTable(note);
  if (!nt) return unescapeNote(note);
  // 表格的块标识（「拷贝块链接」时 Obsidian 写在表格下面，隔一个空行单独一行 ^id）是这张表的，跟着表格不显示；
  // 紧贴表格的那种已经算在表格块里（tail）。只影响显示，原文不动
  return tidy([...nt.lines.slice(0, nt.start), ...nt.lines.slice(noteTableStop(nt))]);
}

const BLOCK_ID_LINE = /^\^[A-Za-z0-9-]+[ \t]*$/;

/** 在备注最前面加一张空表（表头 + 两行，三列）；备注里原来的文字空一行接在后面 */
export function addTable(note: string, inList: boolean, rows = 3, cols = 3): string {
  const table = emptyTable(rows, cols);
  const block = serializeBlock(table, []);
  const rest = unescapeNote(note);
  return normalizeNote(rest.trim() ? [...block, "", rest].join("\n") : block.join("\n"), inList);
}

/**
 * 备注拆成几段：表格那段交给脑图的表格组件画（合并、底色、列宽才显示得出来），其余照常当 Markdown 渲染。
 * slots：md 里换成了占位的表格（列表里的），raw 是没换之前的原文；index 是这张表在传入 md 中的有效表格序号（从 0 起）
 */
export type NotePart = { md: string; raw?: string; slots?: { mark: string; table: Table; index: number }[] } | { table: Table; index: number };

/**
 * 备注（已去掉标注块包装）里顶格的表格单独拿出来，和节点表格一样用 gogoga 表格的样子画。
 * 列表里的表格不能拆出来（列表会断开）：给了 slot 就在原来的位置换成它返回的占位，同样缩进、
 * 还在那个列表项里，渲染完再换成表格；没给就留在 Markdown 里。没有要处理的就返回一整段
 */
export function splitNoteTables(md: string, slot?: (n: number) => string): NotePart[] {
  if (!md.includes("|")) return [{ md }];
  const lines = md.split("\n");
  const out: NotePart[] = [];
  let from = 0;
  let n = 0;
  let tableIndex = 0;
  let nested: { start: number; stop: number; line: string; mark: string; table: Table; index: number }[] = [];
  const pushMd = (to: number) => {
    const raw = lines.slice(from, to).join("\n");
    const text: string[] = [];
    let at = from;
    for (const t of nested) {
      text.push(...lines.slice(at, t.start), t.line);
      at = t.stop;
    }
    text.push(...lines.slice(at, to));
    if (raw.trim()) out.push(nested.length ? { md: text.join("\n"), raw, slots: nested.map(({ mark, table, index }) => ({ mark, table, index })) } : { md: raw });
    nested = [];
  };
  for (const b of findTables(lines)) {
    const table = blockTable(lines, b);
    if (!table) continue;
    const index = tableIndex++;
    if (b.indent) {
      if (!slot) continue;
      const mark = slot(n++);
      nested.push({ start: b.start, stop: b.stop, line: b.indent + mark, mark, table, index });
      continue;
    }
    pushMd(b.start);
    out.push({ table, index });
    from = b.stop;
  }
  pushMd(lines.length);
  return out.length ? out : [{ md }];
}

/**
 * 把 from 备注里的非节点表格内容移到 to 备注末尾（目标已有备注时空一行追加）。
 * 源节点有显示在节点框里的表格（%%table%%）时保留该节点表格；除节点表格外没有可移内容时返回 null
 */
export function moveNoteText(
  from: string,
  fromHasNodeTable: boolean,
  fromInList: boolean,
  to: string,
  toInList: boolean,
  fromListsOk = false,
  toListsOk = false,
): { from: string; to: string } | null {
  let moving: string;
  let nextFrom: string;
  const nt = fromHasNodeTable ? noteTable(from) : null;
  if (nt) {
    const stop = noteTableStop(nt);
    moving = tidy([...nt.lines.slice(0, nt.start), ...nt.lines.slice(stop)]);
    const kept = nt.lines.slice(nt.start, stop).join("\n");
    nextFrom = normalizeNote(kept, fromInList, fromListsOk);
  } else {
    moving = unescapeNote(from);
    nextFrom = "";
  }
  if (!moving.trim()) return null;
  const existing = unescapeNote(to).replace(/^\n+|\n+$/g, "");
  const moved = moving.replace(/^\n+|\n+$/g, "");
  const combined = existing.trim() ? `${existing}\n\n${moved}` : moved;
  const nextTo = normalizeNote(combined, toInList, toListsOk);
  return { from: nextFrom, to: nextTo };
}

/**
 * 把展示文本（完整备注、noteRest 或过滤后的卡片文本）里的每张有效表格对应回完整备注中的真实序号。
 * skipFirst 为 true 时跳过第 0 张（节点框里的 %%table%% 表格），对应位置返回 null
 */
export function resolveNoteTableIndices(fullNote: string, shownText: string, skipFirst: boolean): (number | null)[] {
  const fullPlain = unescapeNote(fullNote);
  const shownPlain = unescapeNote(shownText);
  if (shownPlain === fullPlain) {
    const total = validNoteTables(fullPlain.split("\n")).length;
    return Array.from({ length: total }, (_, i) => (skipFirst && i === 0 ? null : i));
  }
  if (skipFirst && shownPlain === noteRest(fullNote)) {
    const shownCount = validNoteTables(shownPlain.split("\n")).length;
    return Array.from({ length: shownCount }, (_, i) => i + 1);
  }
  const fullList = validNoteTables(fullPlain.split("\n"))
    .map((t, index) => ({ index, src: tableSource(t.table), indented: !!t.block.indent }))
    .slice(skipFirst ? 1 : 0);
  const shownList = validNoteTables(shownPlain.split("\n")).map((t) => ({ src: tableSource(t.table), indented: !!t.block.indent }));
  const result: (number | null)[] = [];
  let pos = 0;
  for (const s of shownList) {
    let found = -1;
    let firstMatch = -1;
    for (let i = pos; i < fullList.length; i++) {
      if (fullList[i].src !== s.src) continue;
      if (firstMatch < 0) firstMatch = i;
      if (fullList[i].indented === s.indented) {
        found = i;
        break;
      }
    }
    const pick = found >= 0 ? found : firstMatch;
    if (pick >= 0) {
      result.push(fullList[pick].index);
      pos = pick + 1;
    } else {
      result.push(null);
    }
  }
  return result;
}

/**
 * 从备注中精确提取第 tableIndex 张（从 0 起）表格连同其注释、表标题、表注（如有）或隔空行块标识。
 * skipFirst 为 true 时禁止提取第 0 张（节点框里的 %%table%% 表格）。返回剩余备注和提取出的表格文本
 */
export function extractNoteTable(
  note: string,
  tableIndex: number,
  inList: boolean,
  listsOk = false,
  skipFirst = false,
): { rest: string; table: string } | null {
  if (!note || !note.includes("|") || tableIndex < (skipFirst ? 1 : 0)) return null;
  const lines = unescapeNote(note).split("\n");
  const tables = validNoteTables(lines);
  const entry = tables[tableIndex];
  if (!entry) return null;
  const { block: b } = entry;
  const cap = captionLines(lines, b);
  const removeStart = cap.title !== null ? cap.title : b.start;
  let blockStop = b.stop;
  let removeStop = b.stop;
  if (cap.note !== null && cap.noteEnd !== null) {
    removeStop = cap.noteEnd + 1;
  } else {
    let k = b.stop;
    while (k < lines.length && lines[k].trim() === "") k++;
    if (k > b.stop && k < lines.length && lines[k].startsWith(b.indent) && BLOCK_ID_LINE.test(lines[k].slice(b.indent.length))) {
      blockStop = k + 1;
      removeStop = k + 1;
    }
  }
  const blockLines = lines.slice(b.start, blockStop).map((l) => (b.indent && l.startsWith(b.indent) ? l.slice(b.indent.length) : l));
  const extractedLines: string[] = [];
  if (cap.title !== null) extractedLines.push(lines[cap.title], "");
  extractedLines.push(...blockLines);
  if (cap.note !== null && cap.noteEnd !== null) extractedLines.push(...lines.slice(cap.note, cap.noteEnd + 1));
  const restPlain = spliceLines(lines, removeStart, removeStop);
  const rest = restPlain ? normalizeNote(restPlain, inList, listsOk) : "";
  return { rest, table: extractedLines.join("\n") };
}

/**
 * 把 from 备注里的第一张表（连同注释）挪到 to 备注的最前面（原来的文字空一行接在后面）。
 * 拖节点里的表格到别的节点用（群友 12-08）；from 没有表返回 null
 */
export function moveTableNote(from: string, fromList: boolean, to: string, toList: boolean): { from: string; to: string } | null {
  const nt = noteTable(from);
  if (!nt) return null;
  const block = nt.lines.slice(nt.start, nt.stop).map((l) => (nt.indent && l.startsWith(nt.indent) ? l.slice(nt.indent.length) : l));
  const rest = unescapeNote(to);
  return {
    from: withoutTable(from, fromList),
    to: normalizeNote(rest.trim() ? [...block, "", rest].join("\n") : block.join("\n"), toList),
  };
}

/** 表格的 Markdown（比较是不是同一张用） */
export function tableSource(table: Table): string {
  return serializeBlock(table, []).join("\n");
}

/** 只留第一张表（连同注释），表格以外的备注都去掉 */
export function noteOnlyTable(note: string): string {
  const nt = noteTable(note);
  if (!nt) return note;
  return nt.lines.slice(nt.start, nt.stop).join("\n");
}

const FENCE_LINE = /^\s*(`{3,}|~{3,})/;
const TABLE_ITEM = /^\s*(?:[-*+]|\d{1,9}[.)])\s.*%%(?:[^%]|%(?!%))*\btable\b(?:[^%]|%(?!%))*%%/;

/**
 * 带 %%table%% 的列表项后面紧跟着表格时，中间补一个空行：没装表格插件的 Obsidian 阅读视图要有空行才认得出表格。
 * 写回时「保留原格式」会把原文缺的空行当格式留着（0.46.0 写的就没有），所以保存时统一补上；别的行一概不动
 */
export function blankBeforeNodeTables(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    out.push(l);
    if (FENCE_LINE.test(l)) fence = !fence;
    if (fence || !TABLE_ITEM.test(l)) continue;
    const next = lines[i + 1];
    // 补和表格同样缩进的空白行：Markdown 里是空行，Outliner 不会把列表从这里断开
    if (next !== undefined && /^\s+\|/.test(next)) out.push(next.match(/^[ \t]*/)![0]);
  }
  return out.join("\n");
}

/**
 * 在 Markdown 里把光标所在的表格设为（或取消）节点表格：给这张表所属的节点那一行加上 / 去掉 %%table%%
 * （群友反馈：在 Markdown 里写的表格没法变成脑图里的节点表格，只能手写 %%table%%）。
 * line 是光标所在行（0 起）；这一行不在某个节点（列表项、标题）备注里的表格上，或那是中心主题，返回 null。
 * 只改节点那一行：已有标记就在里面加减 table，没有就在行尾（块标识 ^id 前面）加 %%table%%
 */
export function toggleTableMarkerAt(src: string, line: number, rule: RootRule = {}): { line: number; text: string; on: boolean } | null {
  const srcLines = src.replace(/\r\n?/g, "\n").split("\n");
  if (!/^\s*\|/.test(srcLines[line] ?? "")) return null;
  const path = pathAtLine(src, line, rule);
  if (!path) return null;
  const lines = new Map<MindNode, number>();
  const doc = parseMarkdown(src, { lines, ...rule });
  const node = findByPath(doc.root, path);
  const at = node ? lines.get(node) : undefined;
  if (!node || node === doc.root || at === undefined || at >= line || !noteTable(node.note)) return null;
  const on = !node.table;
  const orig = srcLines[at];
  const hard = / {2}$/.test(orig) ? "  " : "";
  let body = hard ? orig.slice(0, -2) : orig;
  const id = /[ \t]+\^[A-Za-z0-9-]+[ \t]*$/.exec(body);
  const idPart = id ? body.slice(id.index) : "";
  if (id) body = body.slice(0, id.index);
  const m = MARKER_RE.exec(body);
  if (m) {
    const tokens = m[1].split(/\s+/).filter((x) => x && x.toLowerCase() !== "table");
    if (on) tokens.push("table");
    const head = body.slice(0, m.index);
    body = tokens.length ? `${head} %%${tokens.join(" ")}%%` : head.trimEnd();
  } else if (on) body = `${body.trimEnd()} %%table%%`;
  return { line: at, text: body + idPart + hard, on };
}

/**
 * 粘贴进来的文字只是一张 Markdown 表格（可以带表格下面那行 `<!-- gogoga-table: … -->` 注释）：返回去掉公共缩进的表格原文，
 * 用来直接建成节点表格；还有别的文字、不是表格就返回 null，照常按文字粘贴。
 * 从笔记源码、备注编辑框里复制表格粘到脑图里，以前每行变成一个节点（或者整段原文连同注释进了节点文字）（群友反馈）
 */
export function pastedTable(text: string): string | null {
  if (!text.includes("|")) return null;
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length < 2) return null;
  // 从列表里的表格复制来的每行都带着缩进：去掉大家都有的那段
  const ind = lines.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)![0]);
  let common = ind[0];
  for (const s of ind) while (!s.startsWith(common)) common = common.slice(0, -1);
  const flat = lines.map((l) => l.slice(Math.min(common.length, /^[ \t]*/.exec(l)![0].length)));
  const blocks = findTables(flat);
  if (blocks.length !== 1) return null;
  const b = blocks[0];
  if (b.start !== 0 || b.stop !== flat.length || b.indent || !blockTable(flat, b)) return null;
  return flat.join("\n");
}
