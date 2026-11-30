/** 笔记里要一直显示成换行的 <br>（见 note-tags.ts）。不碰 DOM，方便单测 */

/** 一行里不能动的几种（转义、行内代码、公式、注释），和要找的 <br> */
const BREAK_RE = /\\[\s\S]|(`+)(?!`).*?[^`]\1(?!`)|\$\$.*?\$\$|\$[^$\s](?:[^$]*[^$\s])?\$|%%.*?%%|<!--.*?-->|(<br\s*\/?>)/gi;

/**
 * 笔记的一行里，哪些 <br> 要一直显示成换行（返回在这一行里的起止位置）。行内代码、公式、%%注释%%、写成 \<br> 的不动；
 * 表格的行（开头是 |）由表格自己画，也不动
 */
export function noteBreaks(line: string): { from: number; to: number }[] {
  if (!/<br/i.test(line) || /^[\s>]*\|/.test(line)) return [];
  const out: { from: number; to: number }[] = [];
  for (const m of line.matchAll(BREAK_RE)) if (m[2]) out.push({ from: m.index, to: m.index + m[0].length });
  return out;
}
