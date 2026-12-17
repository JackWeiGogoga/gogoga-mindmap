/**
 * 表标题和表注（B 站 ZhangLe、小红书 大脑袋范同学）：都是笔记里的普通一行字，关掉插件、用别的软件打开也看得到。
 *
 *   表 1 销售汇总                 ← 表标题：表格上面，中间空一行（紧贴着写的话，Obsidian 就不认这张表了，2026-12-07 实测）
 *
 *   | 月份 | 金额 |
 *   | --- | --- |
 *   <!-- gogoga-table: {"title":"k3j9a","note":"1x0pz"} -->
 *   数据来源：财务部               ← 表注：紧贴在注释下面的一段（注释一结束，下一行自然是新的一段）
 *   单位：万元                     ← 表注可以写好几行（B 站 ZhangLe 2026-12-07）：整段的指纹，几行之间用换行连起来算
 *
 * 注释里记的是那一行字的指纹，不是「有没有」：只记有没有的话，标题那行连同空行被删掉后，上面那段正文就会被当成标题，
 * 「去掉表标题」还会把正文删掉。指纹对不上就不算（只是不再按标题显示，不会动内容）。
 * 在编辑器里改标题、表注时，实时预览在同一次改动里把指纹跟着改掉（live-preview.ts 的 syncCaptions）。
 * 只管顶格的表格：列表、引用、callout 里的不管。
 */

import { blockTable, type TableBlock, writeBlock } from "./find";

export type CapKind = "title" | "note";

/** 一段字的指纹（每行去掉两头空白、用换行连起来；FNV-1a，36 进制）。只有一行时和以前一样 */
export function capHash(s: string): string {
  let h = 0x811c9dc5;
  for (const ch of s.split("\n").map((l) => l.trim()).join("\n").trim()) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/**
 * 表注悬挂缩进（B 站 ZhangLe 2026-12-17）：表注第一行开头的「注:」「注：」「Note:」「Notes:」（大小写不论、冒号前后空格随意）
 * 连同后面的空格一共几个字；不是这样开头、或者除了它没别的字的是 0。多行表注第二行起对齐到这几个字后面（obsidian/cap-align.ts 量宽度）
 */
export function hangPrefixLength(text: string): number {
  const m = /^\s*(?:注|notes?)\s*[:：]\s*/i.exec(text);
  return m && m[0].length < text.length ? m[0].length : 0;
}

/** 能加表标题、表注的表格：顶格的（列表、引用、callout 里的不管） */
export function canCaption(b: TableBlock): boolean {
  return b.indent === "" && b.quote === 0 && b.owner === null && !b.callout;
}

const blank = (l: string | undefined) => l === undefined || l.trim() === "";

/** 几行连成一段的指纹 */
export const capHashLines = (ls: readonly string[]): string => capHash(ls.join("\n"));

/** 这张表的表标题、表注在第几行（从 0 开始）；没有是 null。表注可以是好几行：note 到 noteEnd（含） */
export function captionLines(lines: readonly string[], b: TableBlock): { title: number | null; note: number | null; noteEnd: number | null } {
  const out = { title: null as number | null, note: null as number | null, noteEnd: null as number | null };
  if (!canCaption(b) || !b.meta) return out;
  const { title, note } = b.meta;
  // 标题：表格上面隔一个空行；标题那一行上面也得是空行或笔记开头（不然是一段话的最后一行）。
  // 标题被删光时指纹是空串的：空着的那行也还算，接着打字就还是标题
  const i = b.start - 2;
  if (typeof title === "string" && i >= 0 && blank(lines[b.start - 1]) && (i === 0 || blank(lines[i - 1])) && capHash(lines[i]) === title) {
    if (lines[i].trim() !== "" || title === capHash("")) out.title = i;
  }
  // 表注：紧贴在我们的注释下面的一段，从长往短找指纹对得上的（老笔记表注下面紧贴着别的字时，照旧只算第一行）
  const j = b.metaLine === null ? -1 : b.metaLine + 1;
  if (typeof note === "string" && j > 0 && j < lines.length) {
    let end = j;
    while (end + 1 < lines.length && !blank(lines[end + 1])) end++;
    for (let e = blank(lines[j]) ? j : end; e >= j; e--) {
      if (capHashLines(lines.slice(j, e + 1)) !== note) continue;
      if (e > j || lines[j].trim() !== "" || note === capHash("")) {
        out.note = j;
        out.noteEnd = e;
      }
      break;
    }
  }
  return out;
}

/**
 * 加上 / 去掉表标题或表注：返回改好的整篇（按行）和要选中的那一行（加的时候选中占位文字，直接打字换掉）。
 * 去掉时连同那一行字一起删（指纹对得上才算，所以删的一定是标题 / 表注那一行）
 */
export function setCaption(lines: readonly string[], b: TableBlock, kind: CapKind, on: boolean, text: string): { lines: string[]; select: number | null } | null {
  if (!canCaption(b)) return null;
  const table = blockTable(lines, b);
  if (!table) return null;
  const cap = captionLines(lines, b);
  const at = kind === "title" ? cap.title : cap.note;
  if (on === (at !== null)) return null;
  const meta = { ...table.meta };
  if (on) meta[kind] = capHash(text);
  else delete meta[kind];
  const block = writeBlock({ ...table, meta }, b);
  // 原来的表标题、表注留着（另一种的指纹不变）
  const before = lines.slice(0, b.start);
  const after = lines.slice(b.stop);
  if (kind === "title") {
    if (on) {
      // 表格紧贴在上一行下面（比如标题行）：标题前面补一个空行
      const lead = before.length && !blank(before[before.length - 1]) ? [""] : [];
      return { lines: [...before, ...lead, text, "", ...block, ...after], select: before.length + lead.length };
    }
    // 标题和它下面的空行一起去掉
    return { lines: [...before.slice(0, at!), ...before.slice(at! + 2), ...block, ...after], select: null };
  }
  if (on) {
    // 我们的注释下面原来紧贴着别的字：表注后面空一行，那段字还是单独一段
    const gap = after.length && !blank(after[0]) ? [""] : [];
    const metaAt = before.length + block.length;
    return { lines: [...before, ...block, text, ...gap, ...after], select: metaAt };
  }
  return { lines: [...before, ...block, ...after.slice(cap.noteEnd! - at! + 1)], select: null };
}
