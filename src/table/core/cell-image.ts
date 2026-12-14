/** 格子里的图片：在格子原文里找到第几张图、改它的显示宽度（![[图.png|200]]、![说明|200](网址)）。不碰 DOM，方便单测 */

export const CELL_IMG_MIN = 24;

export interface CellEmbed {
  from: number;
  to: number;
  /** ![[…]] 里的文件名，或 ![](…) 里的地址 */
  link: string;
}

// 转义的字符、行内代码先吃掉（里面的 ![[…]] 只是文字）；1 是反引号，2 是 ![[…]] 里的内容，3-5 是 ![说明](地址 "标题")
const EMBED = /\\[^\n]|(`+)(?!`)[\s\S]*?[^`]\1(?!`)|!\[\[([^\]\n]+)\]\]|!\[((?:\\[^\n]|[^\]\\\n])*)\]\((<[^>\n]*>|[^()\s]*(?:\([^()\s]*\)[^()\s]*)*)(\s+(?:"[^"]*"|'[^']*'))?\)/g;
const SIZE = /^\s*(\d+)(?:\s*x\s*(\d+))?\s*$/i;

/** 格子里的嵌入，按出现顺序（图片、PDF、笔记都算：和画出来的一一对应，哪个是图片看画出来的结果） */
export function cellEmbeds(md: string): CellEmbed[] {
  const out: CellEmbed[] = [];
  for (const m of md.matchAll(EMBED)) {
    const link = m[2] !== undefined ? m[2].split("|")[0].trim() : m[4]?.replace(/^<|>$/g, "");
    if (link === undefined) continue;
    out.push({ from: m.index, to: m.index + m[0].length, link });
  }
  return out;
}

/** 格子里的嵌入写着的最大宽度（像素）；都没写是 0 */
export function widestEmbed(md: string): number {
  if (!md.includes("![")) return 0;
  let max = 0;
  for (const e of cellEmbeds(md)) {
    const src = md.slice(e.from, e.to);
    const params = src.startsWith("![[") ? src.slice(3, -2).split("|").slice(1) : src.slice(2, src.indexOf("](")).split("|");
    for (const p of params) max = Math.max(max, Number(SIZE.exec(p)?.[1] ?? 0));
  }
  return max;
}

/** 「|」分开的参数里换掉宽度：写过宽度（200、200x100）的换那一段，宽高都写了的高按比例跟着变；没写过接在最后；width 为 null 去掉 */
function resized(params: string[], width: number | null): string[] {
  const out = [...params];
  let at = -1;
  out.forEach((p, i) => {
    if (SIZE.test(p)) at = i;
  });
  const m = at >= 0 ? SIZE.exec(out[at]) : null;
  if (width === null) {
    if (at >= 0) out.splice(at, 1);
    return out;
  }
  const size = m?.[2] && Number(m[1]) > 0 ? `${width}x${Math.max(1, Math.round((Number(m[2]) * width) / Number(m[1])))}` : String(width);
  if (at >= 0) out[at] = size;
  else out.push(size);
  return out;
}

/** 改格子里第 n 个嵌入的显示宽度；null 去掉宽度。没有这一个就原样返回 */
export function setEmbedWidth(md: string, n: number, width: number | null): string {
  const e = cellEmbeds(md)[n];
  if (!e) return md;
  const w = width === null ? null : Math.max(CELL_IMG_MIN, Math.round(width));
  const src = md.slice(e.from, e.to);
  let next: string;
  if (src.startsWith("![[")) {
    const [link, ...params] = src.slice(3, -2).split("|");
    next = `![[${[link, ...resized(params, w)].join("|")}]]`;
  } else {
    const end = src.indexOf("](");
    const alt = src.slice(2, end);
    // 只写了数字的说明（![200](网址)）本身就是宽度
    const parts = alt === "" ? [] : alt.split("|");
    const size = resized(parts, w);
    next = `![${size.join("|")}${src.slice(end)}`;
  }
  return md.slice(0, e.from) + next + md.slice(e.to);
}
