/**
 * 卡片视图（#33）：表格的每一行画成一张卡片，只读，快速浏览列很多、很长的表。
 * 注释里的设置：view（"card" 时用卡片显示）、cw（卡片最小宽度）、cv（每列在卡片里怎么显示，跟着列走）。
 * 这里只算「哪列当标题、哪列当封面、显示哪些列」，怎么画交给编辑器。
 *
 * 规则：
 * - 有上下合并的列（比如第一列合并成一组一组）整列不进卡片
 * - 封面：cv 里标了 2 的列；没标的话，自动找第一个「格子大多只放一张图片」的列（cv 为 null 的才算）
 * - 标题：剩下的列里第一列（不显示列名）
 * - 其余字段：标了 1 的一定显示，标了 0 的不显示，没标的按顺序取前 3 列
 * - 合计行不出卡片；有几行表头时用最下面一行当列名
 */

import { cloneTable, colCount, hasTotal, headRows, merges, rowCount } from "./ops";
import { CARD_MAX_W, CARD_MIN_W, type CardCol, type Table } from "./table";

/** 没设过的列默认显示几列（标题、封面不算） */
export const CARD_DEFAULT_FIELDS = 3;
/** 卡片最小宽度不写时 */
export const CARD_DEFAULT_W = 240;
/** 卡片设置里的几档宽度 */
export const CARD_WIDTHS = [180, 240, 320] as const;

export interface CardLayout {
  /** 当标题的列；-1 是没有能显示的列 */
  title: number;
  /** 当封面的列；-1 是没有封面 */
  cover: number;
  /** 其余要显示的列，按列的顺序 */
  fields: number[];
  /** 每列的列名（最下面一行表头，空的往上找） */
  labels: string[];
  /** 有上下合并、不进卡片的列 */
  merged: Set<number>;
  /** 数据行（不含表头、合计行） */
  rows: number[];
}

const IMG_EXT = "(?:png|jpe?g|gif|webp|svg|bmp|avif|heic)";
const ONE_IMAGE = new RegExp(`^\\s*(?:!\\[\\[[^\\]|]+\\.${IMG_EXT}(?:\\|[^\\]]*)?\\]\\]|!\\[[^\\]]*\\]\\([^)\\s]+(?:\\s+"[^"]*")?\\))\\s*$`, "i");

/** 格子里只有一张图片（![[x.png]]、![](url)） */
export function isImageCell(md: string): boolean {
  return ONE_IMAGE.test(md);
}

/** 格子里有图片（不一定只有图片）：卡片设置里列出能当封面的列 */
export function hasImage(md: string): boolean {
  return new RegExp(`!\\[\\[[^\\]|]+\\.${IMG_EXT}|!\\[[^\\]]*\\]\\(`, "i").test(md);
}

export const isCardView = (t: Table): boolean => t.meta.view === "card";
export const cardWidth = (t: Table): number => t.meta.cw ?? CARD_DEFAULT_W;
export const cardColOf = (t: Table, c: number): CardCol | null => t.meta.cv?.[c] ?? null;

/** 数据行：表头下面到合计行前面 */
export function cardRows(t: Table): number[] {
  const out: number[] = [];
  const end = rowCount(t) - (hasTotal(t) ? 1 : 0);
  for (let r = headRows(t); r < end; r++) out.push(r);
  return out;
}

/** 有上下合并的列（数据区里跨了两行以上的合并格碰到的列） */
export function vMergedCols(t: Table): Set<number> {
  const head = headRows(t);
  const out = new Set<number>();
  for (const m of merges(t)) {
    if (m.r2 <= m.r1 || m.r2 < head) continue;
    for (let c = m.c1; c <= m.c2; c++) out.add(c);
  }
  return out;
}

/** 每列的列名：最下面一行表头；空的（或被左右合并盖住的）往上找，再没有就用列号 */
export function cardLabels(t: Table): string[] {
  const head = headRows(t);
  const ms = merges(t);
  const out: string[] = [];
  for (let c = 0; c < colCount(t); c++) {
    let label = "";
    for (let r = head - 1; r >= 0 && !label; r--) {
      const m = ms.find((x) => r >= x.r1 && r <= x.r2 && c >= x.c1 && c <= x.c2);
      label = (m ? t.cells[m.r1][m.c1] : t.cells[r][c]).trim();
    }
    out.push(label);
  }
  return out;
}

/** 这一列能自动当封面：有内容的格子里一半以上只放了一张图片 */
function looksLikeCover(t: Table, c: number, rows: number[]): boolean {
  let filled = 0;
  let imgs = 0;
  for (const r of rows) {
    const v = t.cells[r][c];
    if (!v.trim()) continue;
    filled++;
    if (isImageCell(v)) imgs++;
  }
  return imgs > 0 && imgs * 2 >= filled;
}

/** 自动会当封面的列（没有就 -1）：不看 cv 里标的 2，给菜单显示「自动」用 */
export function autoCover(t: Table): number {
  const merged = vMergedCols(t);
  const rows = cardRows(t);
  for (let c = 0; c < colCount(t); c++) if (!merged.has(c) && cardColOf(t, c) === null && looksLikeCover(t, c, rows)) return c;
  return -1;
}

export function cardLayout(t: Table): CardLayout {
  const cols = colCount(t);
  const merged = vMergedCols(t);
  const rows = cardRows(t);
  const ok = (c: number) => !merged.has(c) && cardColOf(t, c) !== 0;
  let cover = -1;
  for (let c = 0; c < cols && cover < 0; c++) if (ok(c) && cardColOf(t, c) === 2) cover = c;
  if (cover < 0) cover = autoCover(t);
  let title = -1;
  for (let c = 0; c < cols && title < 0; c++) if (ok(c) && c !== cover) title = c;
  const fields: number[] = [];
  let auto = 0;
  for (let c = 0; c < cols; c++) {
    if (!ok(c) || c === cover || c === title) continue;
    const v = cardColOf(t, c);
    if (v === 1 || v === 2) fields.push(c);
    else if (auto < CARD_DEFAULT_FIELDS) {
      fields.push(c);
      auto++;
    }
  }
  return { title, cover, fields, labels: cardLabels(t), merged, rows };
}

// ---------- 改设置 ----------

function withCv(t: Table, edit: (cv: (CardCol | null)[]) => void): Table {
  const n = cloneTable(t);
  const cv = Array.from({ length: colCount(t) }, (_, i) => n.meta.cv?.[i] ?? null);
  edit(cv);
  if (cv.some((x) => x !== null)) n.meta.cv = cv;
  else delete n.meta.cv;
  return n;
}

/** 切换卡片视图 / 表格 */
export function setCardView(t: Table, on: boolean): Table {
  if (on === isCardView(t)) return t;
  const n = cloneTable(t);
  if (on) n.meta.view = "card";
  else delete n.meta.view;
  return n;
}

/** 卡片最小宽度；null 是默认（去掉这个键） */
export function setCardWidth(t: Table, w: number | null): Table {
  const v = w === null || Math.round(w) === CARD_DEFAULT_W ? null : Math.max(CARD_MIN_W, Math.min(CARD_MAX_W, Math.round(w)));
  if ((t.meta.cw ?? null) === v) return t;
  const n = cloneTable(t);
  if (v === null) delete n.meta.cw;
  else n.meta.cw = v;
  return n;
}

/** 这一列在卡片里显示 / 不显示（字段的开关）。现在的样子（含默认）和要的一样就不改 */
export function setCardField(t: Table, c: number, show: boolean): Table {
  if (c < 0 || c >= colCount(t)) return t;
  const lay = cardLayout(t);
  const shown = lay.fields.includes(c) || lay.title === c;
  if (shown === show && cardColOf(t, c) !== 2) return t;
  return withCv(t, (cv) => (cv[c] = show ? 1 : 0));
}

/**
 * 封面：c 列当封面（别的标了封面的去掉标记）；"auto" 自动；"none" 不要封面（会被自动选中的图片列都标成普通字段）
 */
export function setCardCover(t: Table, c: number | "auto" | "none"): Table {
  if (typeof c === "number" && (c < 0 || c >= colCount(t))) return t;
  const rows = cardRows(t);
  const n = withCv(t, (cv) => {
    for (let i = 0; i < cv.length; i++) {
      if (cv[i] === 2) cv[i] = null;
      // 选回自动：「不要封面」时标成普通字段的图片列放回默认，好让它重新当封面
      else if (c === "auto" && cv[i] === 1 && looksLikeCover(t, i, rows)) cv[i] = null;
    }
    if (typeof c === "number") cv[c] = 2;
  });
  if (c !== "none") return n;
  let out = n;
  // 自动封面一列一列标成「显示」，直到没有能自动当封面的
  for (let guard = 0; guard < colCount(t); guard++) {
    const a = autoCover(out);
    if (a < 0) break;
    out = withCv(out, (cv) => (cv[a] = 1));
  }
  return out;
}

export { CARD_MIN_W, CARD_MAX_W };
