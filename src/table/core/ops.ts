/**
 * 表格上的各种改动。每个函数都返回一张新表，不改传进来的那张（撤销就是存旧表）。
 * 增删、移动行列时，注释里按坐标记的东西（底色）和按列记的东西（列宽）跟着挪。
 */

import { type Align, type Calc, type CellColor, type ColType, cellFromSource, cellRef, colName, MAX_HEAD_ROWS, parseRange, parseRef, rangeRef, type Rect, ROW_MAX_H, ROW_MIN_H, type Table, type TableDensity, type TableMeta, type TableStyle, type VAlign } from "./table";
import { fillSeries } from "./fill";
import { formatNumber, joinTags, type NumFmt, readDate, reformatDate, reformatNumber, splitOuterMarks, splitTags, trimZeros, wrapOuterMarks, type Ymd } from "./coltype";
import { evalFormula, type FxEmpty, type FxError, type FxNode, formatFx, formulaRefs, fxEmptyOf, fxErrorOf, nameOk, parseFormula, renameAllInFormula } from "./formula";

export function cloneTable(t: Table): Table {
  return {
    cells: t.cells.map((r) => r.slice()),
    align: t.align.slice(),
    meta: cloneMeta(t.meta),
    style: { ...t.style },
  };
}

function cloneMeta(m: TableMeta): TableMeta {
  const out: TableMeta = { ...m };
  if (m.w) out.w = m.w.slice();
  if (m.bg) out.bg = { ...m.bg };
  if (m.fg) out.fg = { ...m.fg };
  if (m.fz) out.fz = { ...m.fz };
  if (m.al) out.al = { ...m.al };
  if (m.rh) out.rh = { ...m.rh };
  if (m.trunc) out.trunc = m.trunc.slice();
  if (m.hide) out.hide = m.hide.slice();
  if (m.calc) out.calc = m.calc.slice();
  if (m.fx) out.fx = m.fx.slice();
  if (m.fxd) out.fxd = m.fxd.slice();
  if (m.opts) out.opts = m.opts.map((o) => (o ? { ...o } : null));
  if (m.ty) out.ty = m.ty.map((x) => (x ? { ...x } : null));
  if (m.cv) out.cv = m.cv.slice();
  if (m.merge) out.merge = m.merge.slice();
  return out;
}

export const rowCount = (t: Table) => t.cells.length;

/** 整表菜单「表头行数」快捷按钮上限（定义在 table.ts） */
export { MAX_HEAD_ROWS };

/** 表头占几行（注释里的 head，没写是 1；0 是没有表头，Markdown 的第一行也当普通的行）；至少留一行数据 */
export function headRows(t: Table): number {
  const h = t.meta.head;
  if (h === 0) return 0;
  return typeof h === "number" && Number.isInteger(h) && h > 1 ? Math.max(1, Math.min(h, t.cells.length - 1)) : 1;
}

/** 不能动的第一行：有表头时第一行（Markdown 的表头行）前面不能插、不能挪走；没有表头时都能动 */
export function firstMovable(t: Table): number {
  return headRows(t) === 0 ? 0 : 1;
}

/** 表头设成 h 行：要有足够的数据行（单行表头且无合计时允许 0 行数据），也不能有合并区域横跨表头和正文的分界线。0 是没有表头 */
export function canSetHead(t: Table, h: number): boolean {
  if (h === 0) return true;
  if (!Number.isInteger(h) || h < 1) return false;
  const minData = h === 1 && !hasTotal(t) ? 0 : 1;
  if (t.cells.length - h < minData) return false;
  return !merges(t).some((m) => m.r1 < h && m.r2 >= h);
}

function withHead(n: Table, h: number): void {
  if (h !== 1) n.meta.head = h;
  else delete n.meta.head;
}
export const colCount = (t: Table) => t.align.length;

/** 按坐标记的设置换位置：map 返回新的 (行, 列)，null 表示这格没了 */
function remapCells(meta: TableMeta, map: (r: number, c: number) => [number, number] | null): void {
  // 底色、文字颜色、文字大小都按格子坐标记，一起挪
  for (const key of ["bg", "fg", "fz", "al"] as const) {
    const src = meta[key] as Record<string, unknown> | undefined;
    if (!src) continue;
    const next: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(src)) {
      const p = parseRef(k);
      const to = p && map(p.r, p.c);
      if (to) next[cellRef(to[0], to[1])] = v;
    }
    (meta as Record<string, unknown>)[key] = next;
  }
}

/** 按行记的设置（行高，键是行号）跟着行变：fr 给出旧行号的新位置（null 是删掉了） */
function remapRows(meta: TableMeta, fr: (r: number) => number | null): void {
  if (!meta.rh) return;
  const next: Record<string, number> = {};
  for (const [k, v] of Object.entries(meta.rh)) {
    const to = fr(Number(k) - 1);
    if (to !== null) next[String(to + 1)] = v;
  }
  meta.rh = next;
}

/**
 * 合并区域跟着行列变：fr / fc 给出旧行号 / 列号的新位置（null 是删掉了）。
 * grow：插入行列时，插在合并区域中间的新行列算进去（区域变大）；挪动时要求还连在一起，断开了就取消这个合并
 */
function remapMerges(meta: TableMeta, fr: (r: number) => number | null, fc: (c: number) => number | null, grow: boolean): void {
  if (!meta.merge) return;
  const out: string[] = [];
  const span = (a: number, b: number, f: (i: number) => number | null): [number, number] | null => {
    const v: number[] = [];
    for (let i = a; i <= b; i++) {
      const x = f(i);
      if (x !== null) v.push(x);
    }
    if (!v.length) return null;
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    if (!grow && hi - lo + 1 !== v.length) return null;
    return [lo, hi];
  };
  for (const m of meta.merge) {
    const r = parseRange(m);
    if (!r) continue;
    const rows = span(r.r1, r.r2, fr);
    const cols = span(r.c1, r.c2, fc);
    if (!rows || !cols || (rows[0] === rows[1] && cols[0] === cols[1])) continue;
    out.push(rangeRef({ r1: rows[0], r2: rows[1], c1: cols[0], c2: cols[1] }));
  }
  meta.merge = out;
}

/** 按列记的设置（列宽、合计方式、状态选项）：插、删、挪列时一起改 */
const COL_KEYS = ["w", "calc", "opts", "va", "fx", "fxd", "ty", "cv", "trunc", "hide"] as const;
function spliceCols(meta: TableMeta, n: number, op: (a: unknown[]) => void): void {
  for (const key of COL_KEYS) {
    const src = meta[key] as unknown[] | undefined;
    if (!src) continue;
    const a = src.slice(0, n);
    while (a.length < n) a.push(null);
    op(a);
    (meta as Record<string, unknown>)[key] = a;
  }
}

/** 列宽数组补到 n 列，方便按列号增删 */
function widths(meta: TableMeta, n: number): (number | null)[] {
  const w = (meta.w ?? []).slice(0, n);
  while (w.length < n) w.push(null);
  return w;
}

export function setCell(t: Table, r: number, c: number, text: string): Table {
  if (t.cells[r]?.[c] === undefined || t.cells[r][c] === text) return t;
  const n = cloneTable(t);
  n.cells[r][c] = text;
  return n;
}

/** 在第 at 行前面插入一行（at = 行数时加在最后）。表头（第 0 行）前面不能插；没有表头时能插在最前面 */
export function insertRow(t: Table, at: number): Table {
  let i = Math.max(firstMovable(t), Math.min(at, rowCount(t)));
  // 合计行一直在最后：往最后加的行加在它前面
  if (hasTotal(t) && i === rowCount(t)) i = rowCount(t) - 1;
  const n = cloneTable(t);
  const h = headRows(t);
  n.cells.splice(i, 0, Array.from({ length: colCount(t) }, () => ""));
  remapCells(n.meta, (r, c) => [r >= i ? r + 1 : r, c]);
  remapRows(n.meta, (r) => (r >= i ? r + 1 : r));
  remapMerges(n.meta, (r) => (r >= i ? r + 1 : r), (c) => c, true);
  // 插在表头区里：表头跟着多一行
  if (i < h) withHead(n, h + 1);
  return n;
}

/**
 * 能否删掉连续的 [r1, r2] 几行（和 deleteRow / deleteRows 完全一致，O(1) 给菜单禁用判断用）。
 * - 整张表始终至少留 1 行
 * - 选多行时，有表头不能带上第 0 行（删唯一表头行只限单选第 0 行，#17）
 * - 单行表头且无合计行（#45）：可删到只剩表头，也可在剩 1 行数据时删表头行
 * - 多行表头或保留合计行时：数据行（不含表头与合计行）至少留 1 行
 */
export function canDeleteRows(t: Table, r1: number, r2: number): boolean {
  const rows = rowCount(t);
  if (r1 > r2 || r1 < 0 || r2 >= rows || rows <= 1) return false;
  const h = headRows(t);
  const total = hasTotal(t);
  if (r1 === r2) {
    if (r1 === 0 && h === 1) {
      const body = rows - 1 - (total ? 1 : 0);
      return body >= (total ? 2 : 1);
    }
    if (r1 < h) return true;
    const isTotalRow = total && r1 === rows - 1;
    if (isTotalRow) return !(h > 1 && rows - 1 - h < 1);
    const dataRows = rows - h - (total ? 1 : 0);
    return !((h > 1 || total) && dataRows <= 1);
  }
  if (r1 < firstMovable(t)) return false;
  const count = r2 - r1 + 1;
  if (rows - count < 1) return false;
  const deletesTotal = total && r2 === rows - 1;
  if (deletesTotal && h > 1 && rows - 1 - h < 1) return false;
  const dataEnd = deletesTotal ? r2 - 1 : r2;
  const deletedData = Math.max(0, dataEnd - Math.max(r1, h) + 1);
  const origData = rows - h - (total ? 1 : 0);
  const totalRemains = total && !deletesTotal;
  if (deletedData > 0 && (h > 1 || totalRemains) && origData - deletedData < 1) return false;
  return true;
}

/**
 * 删第 r 行；整张表至少留一行。
 * 单行表头且无合计行时可删到只剩表头（#45）；多行表头或有合计行时正文至少留一行数据（删合计行本身会去掉 calc）。
 * 删的是表头区的行，表头跟着少一行
 */
export function deleteRow(t: Table, r: number): Table {
  if (!canDeleteRows(t, r, r)) return t;
  const h = headRows(t);
  if (r === 0 && h === 1) return deleteFirstHeadRow(t);
  const n = cloneTable(t);
  if (r < h) withHead(n, h - 1);
  if (hasTotal(t) && r === rowCount(t) - 1) delete n.meta.calc;
  n.cells.splice(r, 1);
  remapCells(n.meta, (rr, c) => (rr === r ? null : [rr > r ? rr - 1 : rr, c]));
  remapRows(n.meta, (rr) => (rr === r ? null : rr > r ? rr - 1 : rr));
  remapMerges(n.meta, (rr) => (rr === r ? null : rr > r ? rr - 1 : rr), (c) => c, false);
  // 删到只剩表头时，不再保留无意义的折叠标记
  if (n.cells.length <= headRows(n)) delete n.meta.fold;
  return r < h ? carryFormulas(t, n, (c) => c) : n;
}

/**
 * 删掉唯一的表头行（gogoga-table#17：从别处复制来的表第一行常是空的）：下一行变成表头。
 * 无合计行时允许剩 1 行数据顶上来当表头（#45）；有合计行时正文至少留 2 行（避免出现表头 + 合计行无数据）；
 * 顶上来以后会横跨表头和正文的合并拆开（字留在各格里）
 */
function deleteFirstHeadRow(t: Table): Table {
  const total = hasTotal(t);
  const body = rowCount(t) - 1 - (total ? 1 : 0);
  if (body < (total ? 2 : 1)) return t;
  const n = cloneTable(t);
  n.cells.splice(0, 1);
  remapCells(n.meta, (rr, c) => (rr === 0 ? null : [rr - 1, c]));
  remapRows(n.meta, (rr) => (rr === 0 ? null : rr - 1));
  remapMerges(n.meta, (rr) => (rr === 0 ? null : rr - 1), (c) => c, false);
  if (n.meta.merge) {
    n.meta.merge = n.meta.merge.filter((m) => {
      const q = parseRange(m);
      return !q || !(q.r1 < 1 && q.r2 >= 1);
    });
    if (!n.meta.merge.length) delete n.meta.merge;
  }
  if (n.cells.length <= 1) delete n.meta.fold;
  return carryFormulas(t, n, (c) => c);
}

/** 删掉连续的 [r1, r2] 几行；只要按规则删不完就整次不删（不半途跳过） */
export function deleteRows(t: Table, r1: number, r2: number): Table {
  if (!canDeleteRows(t, r1, r2)) return t;
  if (r1 === r2) return deleteRow(t, r1);
  let n = t;
  for (let i = r2; i >= r1; i--) n = deleteRow(n, i);
  return n;
}

export function insertCol(t: Table, at: number): Table {
  const i = Math.max(0, Math.min(at, colCount(t)));
  const n = cloneTable(t);
  for (const row of n.cells) row.splice(i, 0, "");
  n.align.splice(i, 0, null);
  spliceCols(n.meta, colCount(t), (a) => a.splice(i, 0, null));
  remapCells(n.meta, (r, c) => [r, c >= i ? c + 1 : c]);
  remapMerges(n.meta, (r) => r, (c) => (c >= i ? c + 1 : c), true);
  return headRows(t) === 0 ? carryFormulas(t, n, (c) => (c >= i ? c + 1 : c)) : n;
}

/** 删第 c 列；只剩一列时不删 */
export function deleteCol(t: Table, c: number): Table {
  if (c < 0 || c >= colCount(t) || colCount(t) <= 1) return t;
  const n = cloneTable(t);
  for (const row of n.cells) row.splice(c, 1);
  n.align.splice(c, 1);
  spliceCols(n.meta, colCount(t), (a) => a.splice(c, 1));
  remapCells(n.meta, (r, cc) => (cc === c ? null : [r, cc > c ? cc - 1 : cc]));
  remapMerges(n.meta, (r) => r, (cc) => (cc === c ? null : cc > c ? cc - 1 : cc), false);
  return headRows(t) === 0 ? carryFormulas(t, n, (cc) => (cc === c ? null : cc > c ? cc - 1 : cc)) : n;
}

/** 把第 from 行挪到第 to 的位置（都是数据行，表头不动） */
export function moveRow(t: Table, from: number, to: number): Table {
  return moveRows(t, from, from, to);
}

/** 插入缝用移动前的行号，不能从合并格的中间切开。 */
export function rowMoveCrossesMerge(t: Table, r1: number, r2: number, insertBefore?: number): boolean {
  return merges(t).some((m) => {
    const cuts = (before: number) => m.r1 < before && before <= m.r2;
    return cuts(r1) || cuts(r2 + 1) || (insertBefore !== undefined && cuts(insertBefore));
  });
}

function movedBlockIndex(i: number, r1: number, r2: number, dest: number): number {
  const size = r2 - r1 + 1;
  if (r1 <= i && i <= r2) return dest + i - r1;
  if (dest <= i && i < r1) return i + size;
  if (r2 < i && i < dest + size) return i - size;
  return i;
}

/** 连续数据行整体移动，to 是移动后的起始行号。 */
export function moveRows(t: Table, r1: number, r2: number, to: number): Table {
  const last = rowCount(t) - 1 - (hasTotal(t) ? 1 : 0);
  const h = headRows(t);
  if (r1 > r2 || r1 < h || r2 > last) return t;
  const size = r2 - r1 + 1;
  const dest = Math.max(h, Math.min(to, last - size + 1));
  if (dest === r1) return t;
  const n = cloneTable(t);
  const index = (r: number) => movedBlockIndex(r, r1, r2, dest);
  n.cells.splice(dest, 0, ...n.cells.splice(r1, size));
  remapCells(n.meta, (r, c) => [index(r), c]);
  remapRows(n.meta, index);
  remapMerges(n.meta, index, (c) => c, false);
  return n;
}

export function moveCol(t: Table, from: number, to: number): Table {
  const last = colCount(t) - 1;
  if (from < 0 || from > last) return t;
  const dest = Math.max(0, Math.min(to, last));
  if (dest === from) return t;
  const n = cloneTable(t);
  for (const row of n.cells) row.splice(dest, 0, ...row.splice(from, 1));
  n.align.splice(dest, 0, ...n.align.splice(from, 1));
  spliceCols(n.meta, colCount(t), (a) => a.splice(dest, 0, ...a.splice(from, 1)));
  remapCells(n.meta, (r, c) => [r, movedIndex(c, from, dest)]);
  remapMerges(n.meta, (r) => r, (c) => movedIndex(c, from, dest), false);
  return headRows(t) === 0 ? carryFormulas(t, n, (c) => movedIndex(c, from, dest)) : n;
}

/** 一项从 from 挪到 to 之后，原来在 i 的那一项现在在哪 */
function movedIndex(i: number, from: number, to: number): number {
  if (i === from) return to;
  if (from < to && i > from && i <= to) return i - 1;
  if (from > to && i >= to && i < from) return i + 1;
  return i;
}

export function setAlign(t: Table, c: number, a: Align): Table {
  if (c < 0 || c >= colCount(t)) return t;
  const keys = Object.keys(t.meta.al ?? {}).filter((k) => parseRef(k)?.c === c);
  if (t.align[c] === a && !keys.length) return t;
  const n = cloneTable(t);
  n.align[c] = a;
  // 整列设对齐：这一列里单独设过对齐的格子也一起改过来（不然「整列居中」点完还有几格不动）
  if (n.meta.al) {
    for (const k of keys) delete n.meta.al[k];
    if (!Object.keys(n.meta.al).length) delete n.meta.al;
  }
  return n;
}

/** 格子实际的水平对齐：单格设过的优先，没有就跟列（null 是跟着设置里的默认） */
export function cellAlignOf(t: Table, r: number, c: number): Align {
  const m = mergeAt(t, r, c);
  const k = m ? cellRef(m.r1, m.c1) : cellRef(r, c);
  return t.meta.al?.[k] ?? t.align[m ? m.c1 : c] ?? null;
}

/**
 * 设几个格子的水平对齐（yan 2026-12-10：检查单标题居中、下面项目靠左）。合并的格子记在左上角；
 * 和所在列一样（列没设时和默认 def 一样）就不单独记
 */
export function setCellAlign(t: Table, cells: readonly { r: number; c: number }[], a: "left" | "center" | "right", def: "left" | "center" | "right" = "left"): Table {
  const n = cloneTable(t);
  const al = { ...(n.meta.al ?? {}) };
  for (const p of cells) {
    if (p.r < 0 || p.r >= rowCount(t) || p.c < 0 || p.c >= colCount(t)) continue;
    const m = mergeAt(t, p.r, p.c);
    const r = m ? m.r1 : p.r;
    const c = m ? m.c1 : p.c;
    const k = cellRef(r, c);
    if (a === (t.align[c] ?? def)) delete al[k];
    else al[k] = a;
  }
  if (Object.keys(al).length) n.meta.al = al;
  else delete n.meta.al;
  return n;
}

/** 第 c 列的垂直对齐；null 是顶端 */
export function vAlignOf(t: Table, c: number): VAlign | null {
  return t.meta.va?.[c] ?? null;
}

/** 设一列的垂直对齐（null 是顶端） */
export function setVAlign(t: Table, c: number, v: VAlign | null): Table {
  if (c < 0 || c >= colCount(t) || vAlignOf(t, c) === v) return t;
  const n = cloneTable(t);
  const va = (n.meta.va ?? []).slice(0, colCount(t));
  while (va.length < colCount(t)) va.push(null);
  va[c] = v;
  if (va.some(Boolean)) n.meta.va = va;
  else delete n.meta.va;
  return n;
}

/** 整表垂直对齐 */
export function vAlignAll(t: Table, v: VAlign | null): Table {
  let n = t;
  for (let c = 0; c < colCount(t); c++) n = setVAlign(n, c, v);
  return n;
}

/** 列宽：null 是自动 */
export function setWidth(t: Table, c: number, w: number | null): Table {
  if (c < 0 || c >= colCount(t)) return t;
  const n = cloneTable(t);
  const ws = widths(n.meta, colCount(t));
  ws[c] = w == null ? null : Math.max(40, Math.min(2000, Math.round(w)));
  n.meta.w = ws;
  return n;
}

/** 给一片格子设底色，color 为 null 是去掉 */
export function setBg(t: Table, cells: readonly { r: number; c: number }[], color: CellColor | null): Table {
  const n = cloneTable(t);
  const bg = { ...(n.meta.bg ?? {}) };
  for (const { r, c } of cells) {
    if (r < 0 || r >= rowCount(t) || c < 0 || c >= colCount(t)) continue;
    const k = cellRef(r, c);
    if (color) bg[k] = color;
    else delete bg[k];
  }
  n.meta.bg = bg;
  return n;
}

/** 给一片格子设文字颜色，color 为 null 是去掉 */
export function setFg(t: Table, cells: readonly { r: number; c: number }[], color: CellColor | null): Table {
  const n = cloneTable(t);
  const fg = { ...(n.meta.fg ?? {}) };
  for (const { r, c } of cells) {
    if (r < 0 || r >= rowCount(t) || c < 0 || c >= colCount(t)) continue;
    const k = cellRef(r, c);
    if (color) fg[k] = color;
    else delete fg[k];
  }
  n.meta.fg = fg;
  return n;
}

/** 设格子的文字大小倍数（null 或 1 是正常） */
export function setFontSize(t: Table, cells: readonly { r: number; c: number }[], size: number | null): Table {
  const n = cloneTable(t);
  const fz = { ...(n.meta.fz ?? {}) };
  for (const p of cells) {
    const k = cellRef(p.r, p.c);
    if (size && size !== 1) fz[k] = size;
    else delete fz[k];
  }
  if (Object.keys(fz).length) n.meta.fz = fz;
  else delete n.meta.fz;
  return n;
}

export function fontSizeOf(t: Table, r: number, c: number): number | null {
  return t.meta.fz?.[cellRef(r, c)] ?? null;
}

/** 整表文字大小倍数（null 或 1 是正常） */
export function setTableFontSize(t: Table, size: number | null): Table {
  if ((t.meta.fs ?? null) === size) return t;
  const n = cloneTable(t);
  if (size) n.meta.fs = size;
  else delete n.meta.fs;
  return n;
}

export function fgOf(t: Table, r: number, c: number): CellColor | null {
  return t.meta.fg?.[cellRef(r, c)] ?? null;
}

/** 这张表要不要左右滑动（拖列宽时拉得比正文宽了）：要的话「列宽按比例缩放」不缩它 */
export function setWide(t: Table, wide: boolean): Table {
  if (!!t.meta.wide === wide) return t;
  const n = cloneTable(t);
  if (wide) n.meta.wide = 1;
  else delete n.meta.wide;
  return n;
}

/** 撑满（TableMeta.fit）：列宽只当比例、跟着正文宽度铺满。打开时去掉 wide（两者相反） */
export function setFit(t: Table, fit: boolean): Table {
  if (!!t.meta.fit === fit && !(fit && t.meta.wide)) return t;
  const n = cloneTable(t);
  if (fit) {
    n.meta.fit = 1;
    delete n.meta.wide;
  } else delete n.meta.fit;
  return n;
}

/** 一次设好所有列宽（平均分布、撑满页面） */
export function setWidths(t: Table, ws: readonly number[]): Table {
  const n = cloneTable(t);
  n.meta.w = Array.from({ length: colCount(t) }, (_, c) => (ws[c] ? Math.max(40, Math.min(2000, Math.round(ws[c]))) : null));
  return n;
}

export function bgOf(t: Table, r: number, c: number): CellColor | null {
  return t.meta.bg?.[cellRef(r, c)] ?? null;
}

export function widthOf(t: Table, c: number): number | null {
  return t.meta.w?.[c] ?? null;
}

// ---------- 合并 ----------

/** 解析好的合并区按 meta.merge 数组缓存：画表时每格都要问一次（2 万格就是 2 万次），每次都重新解析字符串太慢 */
const mergeCache = new WeakMap<string[], { sig: string; rows: number; cols: number; rects: Rect[] }>();

export function merges(t: Table): Rect[] {
  const list = t.meta.merge;
  if (!list || list.length === 0) return [];
  const rows = rowCount(t);
  const cols = colCount(t);
  const sig = list.join(",");
  const hit = mergeCache.get(list);
  if (hit && hit.sig === sig && hit.rows === rows && hit.cols === cols) return hit.rects.slice();
  const rects = list.map(parseRange).filter((r): r is Rect => r !== null && r.r2 < rows && r.c2 < cols);
  mergeCache.set(list, { sig, rows, cols, rects });
  return rects.slice();
}

/** (r, c) 所在的合并区域 */
export function mergeAt(t: Table, r: number, c: number): Rect | null {
  return merges(t).find((m) => r >= m.r1 && r <= m.r2 && c >= m.c1 && c <= m.c2) ?? null;
}

const overlaps = (a: Rect, b: Rect) => a.r1 <= b.r2 && b.r1 <= a.r2 && a.c1 <= b.c2 && b.c1 <= a.c2;

/**
 * 合并一片格子：碰到的已有合并区域整块并进来（区域跟着扩大）。各格的内容都不动：合并后显示左上角那格，
 * 其余格子的内容原样留在文件里（被盖住、不显示），取消合并就原样回来；没装插件看到的还是原来的表格。只有一格时不动
 */
export function mergeCells(t: Table, rect: Rect): Table {
  let r = { ...rect };
  for (let grew = true; grew; ) {
    grew = false;
    for (const m of merges(t)) {
      if (overlaps(m, r) && (m.r1 < r.r1 || m.c1 < r.c1 || m.r2 > r.r2 || m.c2 > r.c2)) {
        r = { r1: Math.min(r.r1, m.r1), c1: Math.min(r.c1, m.c1), r2: Math.max(r.r2, m.r2), c2: Math.max(r.c2, m.c2) };
        grew = true;
      }
    }
  }
  r = { r1: Math.max(0, r.r1), c1: Math.max(0, r.c1), r2: Math.min(rowCount(t) - 1, r.r2), c2: Math.min(colCount(t) - 1, r.c2) };
  if (r.r1 === r.r2 && r.c1 === r.c2) return t;
  // 不跨表头和正文的分界线（表头吸顶时会被拆开）
  if (crossesHead(t, r)) return t;
  const n = cloneTable(t);
  n.meta.merge = [...merges(t).filter((m) => !overlaps(m, r)).map(rangeRef), rangeRef(r)];
  return n;
}

/** 这片格子横跨表头和正文 */
export function crossesHead(t: Table, r: Rect): boolean {
  const h = headRows(t);
  return r.r1 < h && r.r2 >= h;
}

/** (r, c) 是不是被合并盖住的格子（在合并区域里、但不是左上角） */
export function isCovered(t: Table, r: number, c: number): boolean {
  const m = mergeAt(t, r, c);
  return !!m && (m.r1 !== r || m.c1 !== c);
}

/** 取消 (r, c) 所在的合并：被盖住的格子重新显示出原来的内容 */
export function unmergeAt(t: Table, r: number, c: number): Table {
  const m = mergeAt(t, r, c);
  if (!m) return t;
  const n = cloneTable(t);
  n.meta.merge = merges(t)
    .filter((x) => x !== m && rangeRef(x) !== rangeRef(m))
    .map(rangeRef);
  return n;
}

// ---------- 批量 ----------

/** 清空一片格子的内容（跳过由公式或合计自动算出的格子，免得误按退格把格式清掉） */
export function clearCells(t: Table, cells: readonly { r: number; c: number }[]): Table {
  const can = (r: number, c: number) => !isFxCell(t, r, c) && !isCalcCell(t, r, c);
  if (!cells.some(({ r, c }) => t.cells[r]?.[c] && can(r, c))) return t;
  const n = cloneTable(t);
  for (const { r, c } of cells) if (n.cells[r]?.[c] !== undefined && can(r, c)) n.cells[r][c] = "";
  return n;
}

/** 从 (r, c) 开始贴一片格子（复制来的表格）；超出范围就在后面加行加列 */
export function pasteGrid(t: Table, r: number, c: number, grid: readonly (readonly string[])[]): Table {
  if (!grid.length) return t;
  let n = cloneTable(t);
  const width = Math.max(...grid.map((row) => row.length));
  // 有合计行时贴到它上面为止：不够就在它前面加行
  const total = () => (hasTotal(n) && r < rowCount(n) - 1 ? 1 : 0);
  while (rowCount(n) - total() < r + grid.length) n = insertRow(n, rowCount(n));
  while (colCount(n) < c + width) n = insertCol(n, colCount(n));
  grid.forEach((row, i) => row.forEach((v, j) => (n.cells[r + i][c + j] = v)));
  return followRenames(t, n);
}

// ---------- 下拉填充 ----------

export type FillDir = "down" | "up" | "right" | "left";

/**
 * 把选区 src 往 dir 方向填 count 格：每一列（上下填）或每一行（左右填）各自按 fillSeries 推值。
 * 往下 / 往右超出表格就加行加列；往上填不进表头（除非选区本身就从表头开始）
 */
/** copy：一律照抄，不按规律（拖的时候按住 ⌥） */
export function fillRange(t: Table, src: Rect, dir: FillDir, count: number, copy = false): { table: Table; filled: Rect } {
  let n = cloneTable(t);
  const vertical = dir === "down" || dir === "up";
  let cnt = count;
  if (dir === "up") cnt = Math.min(count, src.r1 - (src.r1 >= headRows(t) ? headRows(t) : 0));
  if (dir === "left") cnt = Math.min(count, src.c1);
  if (cnt <= 0) return { table: t, filled: src };
  // 有合计行时数据只填到它上面：不够就在它前面加行
  const total = () => (hasTotal(n) && src.r2 < rowCount(n) - 1 ? 1 : 0);
  if (dir === "down") while (rowCount(n) - total() < src.r2 + 1 + cnt) n = insertRow(n, rowCount(n));
  if (dir === "right") while (colCount(n) < src.c2 + 1 + cnt) n = insertCol(n, colCount(n));
  if (vertical) {
    for (let c = src.c1; c <= src.c2; c++) {
      const source: string[] = [];
      for (let r = src.r1; r <= src.r2; r++) source.push(n.cells[r][c]);
      const vals = fillSeries(source, cnt, dir === "up", copy);
      vals.forEach((v, k) => (n.cells[dir === "down" ? src.r2 + 1 + k : src.r1 - 1 - k][c] = v));
    }
  } else {
    for (let r = src.r1; r <= src.r2; r++) {
      const source = n.cells[r].slice(src.c1, src.c2 + 1);
      const vals = fillSeries(source, cnt, dir === "left", copy);
      vals.forEach((v, k) => (n.cells[r][dir === "right" ? src.c2 + 1 + k : src.c1 - 1 - k] = v));
    }
  }
  const filled: Rect =
    dir === "down" ? { ...src, r2: src.r2 + cnt } : dir === "up" ? { ...src, r1: src.r1 - cnt } : dir === "right" ? { ...src, c2: src.c2 + cnt } : { ...src, c1: src.c1 - cnt };
  return { table: n, filled };
}

// ---------- 整张表 ----------

/** 这张表自己的样式 / 行距；null 是跟着设置走 */
export function setTableLook(t: Table, look: { style?: TableStyle | null; density?: TableDensity | null; zebra?: boolean | null; headerCol?: boolean; freeze?: boolean; head?: number }): Table {
  if (look.head !== undefined && !canSetHead(t, look.head)) return t;
  const n = cloneTable(t);
  if (look.headerCol !== undefined) {
    if (look.headerCol) n.meta.headerCol = true;
    else {
      delete n.meta.headerCol;
      // 「冻结标题列」是标题列的一个选项：标题列关了，冻结也去掉（从列菜单冻结了好几列的不动）
      if (n.meta.freeze === 1) delete n.meta.freeze;
    }
  }
  if (look.freeze !== undefined) {
    if (look.freeze && n.meta.headerCol) n.meta.freeze = 1;
    else delete n.meta.freeze;
  }
  if (look.head !== undefined) {
    withHead(n, look.head);
    // 没有表头就没有「只显示表头」的折叠
    if (look.head === 0) delete n.meta.fold;
  }
  if (look.style !== undefined) {
    if (look.style) n.meta.style = look.style;
    else delete n.meta.style;
  }
  if (look.density !== undefined) {
    if (look.density) n.meta.density = look.density;
    else delete n.meta.density;
  }
  // 斑马纹：null 是跟着设置走
  if (look.zebra !== undefined) {
    if (look.zebra === null) delete n.meta.zebra;
    else n.meta.zebra = look.zebra ? 1 : 0;
  }
  // 改了表头行数，列名跟着变（没有表头时是 A、B、C）：公式里引用的列名一起换
  return look.head !== undefined ? followRenames(t, n) : n;
}

/** 折叠 / 展开整张表（只显示表头）；没有表头以外的行时折了也没意义，不折 */
export function setFolded(t: Table, on: boolean): Table {
  if (on === (t.meta.fold === 1)) return t;
  if (on && (headRows(t) === 0 || rowCount(t) <= headRows(t))) return t;
  const n = cloneTable(t);
  if (on) n.meta.fold = 1;
  else delete n.meta.fold;
  return n;
}

/** 锁定列宽开关 */
export function setColLock(t: Table, on: boolean): Table {
  if (on === (t.meta.lock === 1)) return t;
  const n = cloneTable(t);
  // 锁定是「电脑和手机一直按这个宽度」，和撑满（跟着正文宽度变）相反：锁上就不再撑满
  if (on) {
    n.meta.lock = 1;
    delete n.meta.fit;
  } else delete n.meta.lock;
  return n;
}

// ---------- 冻结列、行高、截断 ----------

/** 实际冻结前几列：至少留一列能滚动（写的列数比表还多时按「除了最后一列」算）；0 是不冻结 */
export function frozenCols(t: Table): number {
  const f = t.meta.freeze;
  if (typeof f !== "number" || f < 1) return 0;
  return Math.max(0, Math.min(f, colCount(t) - 1));
}

/** 宿主未提供设置时沿用原来的行为。 */
export const PIN_DEFAULTS = { stickyHeader: true, freezeFirstCol: false } as const;

/** 单表设置优先。默认冻结只用于显示，不能拆开跨界的合并格。 */
export function effectiveFrozenCols(t: Table, freezeFirst = false, cards = false): number {
  const explicit = frozenCols(t);
  if (explicit || !freezeFirst || cards || colCount(t) < 2 || isHiddenCol(t, 0)) return explicit;
  return merges(t).some((m) => m.c1 === 0 && m.c2 > 0) ? 0 : 1;
}

/** 冻结前 n 列（列菜单「冻结到这一列」）；null 或 0 取消冻结 */
export function setFreeze(t: Table, n: number | null): Table {
  const v = n && n >= 1 ? Math.min(Math.floor(n), Math.max(1, colCount(t) - 1)) : null;
  if ((t.meta.freeze ?? null) === v) return t;
  const c = cloneTable(t);
  if (v) c.meta.freeze = v;
  else delete c.meta.freeze;
  return c;
}

/** 第 r 行（从 0 数）设的行高；没设是 null */
export function rowHeightOf(t: Table, r: number): number | null {
  return t.meta.rh?.[String(r + 1)] ?? null;
}

/** 设几行的行高（像素）；null 恢复自动 */
export function setRowHeight(t: Table, rows: readonly number[], h: number | null): Table {
  const v = h === null ? null : Math.round(Math.max(ROW_MIN_H, Math.min(ROW_MAX_H, h)));
  const ok = rows.filter((r) => r >= 0 && r < rowCount(t));
  if (ok.every((r) => rowHeightOf(t, r) === v)) return t;
  const n = cloneTable(t);
  const rh = { ...(n.meta.rh ?? {}) };
  for (const r of ok) {
    if (v === null) delete rh[String(r + 1)];
    else rh[String(r + 1)] = v;
  }
  if (Object.keys(rh).length) n.meta.rh = rh;
  else delete n.meta.rh;
  return n;
}

/** 这一列文字过长时是不是截断成「…」 */
export function truncOf(t: Table, c: number): boolean {
  return t.meta.trunc?.[c] === 1;
}

/** 几列的「文字过长时截断」开关 */
export function setTrunc(t: Table, cols: readonly number[], on: boolean): Table {
  const ok = cols.filter((c) => c >= 0 && c < colCount(t));
  if (ok.every((c) => truncOf(t, c) === on)) return t;
  const n = cloneTable(t);
  const a = Array.from({ length: colCount(t) }, (_, i) => n.meta.trunc?.[i] ?? null);
  for (const c of ok) a[c] = on ? 1 : null;
  if (a.some(Boolean)) n.meta.trunc = a;
  else delete n.meta.trunc;
  return n;
}

/**
 * 表格视图里藏着的列（注释 hide）。全都标了藏（手改坏的）就当没藏：至少留一列看得见
 */
export function hiddenCols(t: Table): number[] {
  const n = colCount(t);
  const out: number[] = [];
  for (let c = 0; c < n; c++) if (t.meta.hide?.[c] === 1) out.push(c);
  return out.length >= n ? [] : out;
}

/** 这一列在表格视图里藏着 */
export function isHiddenCol(t: Table, c: number): boolean {
  return t.meta.hide?.[c] === 1 && hiddenCols(t).includes(c);
}

/** 看得见的列号（从小到大） */
export function visibleCols(t: Table): number[] {
  const h = new Set(hiddenCols(t));
  return Array.from({ length: colCount(t) }, (_, c) => c).filter((c) => !h.has(c));
}

/** 藏起 / 显示几列。藏完一列都不剩的不藏（原样返回） */
export function setHidden(t: Table, cols: readonly number[], on: boolean): Table {
  const n0 = colCount(t);
  const ok = cols.filter((c) => c >= 0 && c < n0);
  const now = new Set(hiddenCols(t));
  if (ok.every((c) => now.has(c) === on)) return t;
  const a = Array.from({ length: n0 }, (_, i) => (now.has(i) ? (1 as const) : null));
  for (const c of ok) a[c] = on ? 1 : null;
  if (a.every(Boolean)) return t;
  const n = cloneTable(t);
  if (a.some(Boolean)) n.meta.hide = a;
  else delete n.meta.hide;
  return n;
}

/**
 * 去掉隐藏的列（复制选区按看到的复制）。合并格的左上角在隐藏列里、又横跨到看得见的列：内容挪到它看得见的第一列，不丢字
 */
export function withoutHiddenCols(t: Table): Table {
  const hid = new Set(hiddenCols(t));
  if (!hid.size) return t;
  let n = cloneTable(t);
  for (const m of merges(t)) {
    if (!hid.has(m.c1)) continue;
    let keep = m.c1;
    while (keep <= m.c2 && hid.has(keep)) keep++;
    if (keep > m.c2) continue;
    n.cells[m.r1][keep] = mergedText(t, m);
  }
  for (const c of [...hid].sort((a, b) => b - a)) n = deleteCol(n, c);
  delete n.meta.hide;
  return n;
}

/** 整表对齐 */
export function alignAll(t: Table, a: Align): Table {
  const n = cloneTable(t);
  n.align = n.align.map(() => a);
  delete n.meta.al;
  return n;
}

/** 去掉所有底色和文字颜色 */
export function clearAllBg(t: Table): Table {
  const has = (m?: Record<string, unknown>) => !!m && Object.keys(m).length > 0;
  if (!has(t.meta.bg) && !has(t.meta.fg)) return t;
  const n = cloneTable(t);
  delete n.meta.bg;
  delete n.meta.fg;
  return n;
}

/** 所有列恢复自动宽度 */
export function autoWidthAll(t: Table): Table {
  if (!t.meta.w?.some((x) => x != null) && !t.meta.fit && !t.meta.wide) return t;
  const n = cloneTable(t);
  delete n.meta.w;
  delete n.meta.wide;
  delete n.meta.fit;
  return n;
}

/**
 * 合并格看到的内容：区域里各格不空的内容按顺序排、每格一行，一样的只留一个
 * （几行「Q1」合并成一格还是「Q1」）
 */
export function mergedText(t: Table, m: Rect): string {
  const seen: string[] = [];
  for (let r = m.r1; r <= m.r2; r++)
    for (let c = m.c1; c <= m.c2; c++) {
      const v = t.cells[r]?.[c] ?? "";
      if (v.trim() && !seen.includes(v)) seen.push(v);
    }
  return seen.join("\n");
}

/** 一格（或合并格）看到的内容 */
export function shownText(t: Table, r: number, c: number): string {
  const m = mergeAt(t, r, c);
  return m ? mergedText(t, m) : (t.cells[r]?.[c] ?? "");
}

/**
 * 改一格的文字。改的是合并格时：没改（和看到的一样）就不动；改了就写进左上角、其余格子清空（内容已经合成一段）
 */
export function editCell(t: Table, r: number, c: number, text: string): Table {
  const m = mergeAt(t, r, c);
  if (!m) return followRenames(t, setCell(t, r, c, text));
  if (text === mergedText(t, m)) return t;
  const n = cloneTable(t);
  for (let i = m.r1; i <= m.r2; i++) for (let j = m.c1; j <= m.c2; j++) n.cells[i][j] = "";
  n.cells[m.r1][m.c1] = text;
  return followRenames(t, n);
}

// ---------- 排序、复制行列、多行多列 ----------

const NUM_LIKE = /^[-+]?[¥$€£]?\s*[\d,]*\.?\d+\s*%?$/;
const DATE_LIKE = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/;

/** 排序用的比较：空的总在最后；都是数字按数值，都是日期按时间，其余按中文（拼音）和数字自然顺序 */
function compareCells(a: string, b: string): number {
  const sa = splitOuterMarks(a).inner;
  const sb = splitOuterMarks(b).inner;
  const ea = !sa;
  const eb = !sb;
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
  const na = NUM_LIKE.test(sa);
  const nb = NUM_LIKE.test(sb);
  if (na && nb) return parseFloat(sa.replace(/[^\d.+-]/g, "")) - parseFloat(sb.replace(/[^\d.+-]/g, ""));
  const da = DATE_LIKE.exec(sa);
  const db = DATE_LIKE.exec(sb);
  if (da && db) return Date.UTC(+da[1], +da[2] - 1, +da[3]) - Date.UTC(+db[1], +db[2] - 1, +db[3]);
  return sa.localeCompare(sb, "zh-Hans-CN", { numeric: true, sensitivity: "base" });
}

/** 有跨行的合并时不能排序（排完合并区域就散了） */
export function canSortRows(t: Table): boolean {
  return !merges(t).some((m) => m.r2 > m.r1 && m.r2 >= headRows(t));
}

/**
 * 日期列排序：读得出日子的按时间（倒序就倒过来），读不出的（待定、2 月 30 日）跟在后面、按文字排，空的最后。
 * 读不出的和空的，正序倒序都在后面
 */
function dateSortKey(text: string, parseNote?: (name: string) => Ymd | null): { g: number; d: number } {
  if (!text.trim()) return { g: 2, d: 0 };
  const v = readDate(text, parseNote);
  return v ? { g: 0, d: Date.UTC(v.y, v.m - 1, v.d) } : { g: 1, d: 0 };
}

/**
 * 按第 c 列给数据行排序（表头不动）；底色跟着行走。lastFixed：最后一行不参与（合计行）。
 * 日期列按日子排（parseNote 读日记链接）。一样的保持原来的先后
 */
export function sortRows(t: Table, c: number, desc: boolean, lastFixed = false, parseNote?: (name: string) => Ymd | null): Table {
  if (!canSortRows(t)) return t;
  const last = rowCount(t) - (lastFixed ? 1 : 0);
  const h = headRows(t);
  const idx = Array.from({ length: Math.max(0, last - h) }, (_, i) => i + h);
  const isDate = colTypeOf(t, c)?.t === "date" && !formulaOf(t, c);
  const keys = isDate ? new Map(idx.map((r) => [r, dateSortKey(t.cells[r][c], parseNote)])) : null;
  const sorted = [...idx].sort((x, y) => {
    if (keys) {
      const a = keys.get(x)!;
      const b = keys.get(y)!;
      if (a.g !== b.g) return a.g - b.g || x - y;
      const d = a.g === 0 ? a.d - b.d : a.g === 1 ? compareCells(t.cells[x][c], t.cells[y][c]) : 0;
      return (desc ? -d : d) || x - y;
    }
    const d = compareCells(t.cells[x][c], t.cells[y][c]);
    const empty = !t.cells[x][c].trim() || !t.cells[y][c].trim();
    return (desc && !empty ? -d : d) || x - y;
  });
  if (sorted.every((v, i) => v === idx[i])) return t;
  const n = cloneTable(t);
  const pos = new Map<number, number>();
  sorted.forEach((from, i) => {
    n.cells[i + h] = t.cells[from].slice();
    pos.set(from, i + h);
  });
  remapCells(n.meta, (r, cc) => [pos.get(r) ?? r, cc]);
  remapRows(n.meta, (r) => pos.get(r) ?? r);
  return n;
}

/** 在第 r 行下面复制一行（底色一起复制） */
export function duplicateRow(t: Table, r: number): Table {
  if (r < firstMovable(t) || r >= rowCount(t)) return t;
  const n = insertRow(t, r + 1);
  n.cells[r + 1] = t.cells[r].slice();
  for (const key of ["bg", "fg", "fz", "al"] as const) {
    const m: Record<string, unknown> = { ...(n.meta[key] ?? {}) };
    for (let c = 0; c < colCount(t); c++) {
      const v = t.meta[key]?.[cellRef(r, c)];
      if (v) m[cellRef(r + 1, c)] = v;
    }
    (n.meta as Record<string, unknown>)[key] = m;
  }
  const h = rowHeightOf(t, r);
  if (h) n.meta.rh = { ...(n.meta.rh ?? {}), [String(r + 2)]: h };
  return n;
}

/** 在第 c 列右边复制一列（对齐、列宽、底色一起复制） */
export function duplicateCol(t: Table, c: number): Table {
  if (c < 0 || c >= colCount(t)) return t;
  let n = insertCol(t, c + 1);
  for (let r = 0; r < rowCount(t); r++) n.cells[r][c + 1] = t.cells[r][c];
  n.align[c + 1] = t.align[c];
  n = setVAlign(n, c + 1, vAlignOf(t, c));
  const w = widthOf(t, c);
  if (w) n = setWidth(n, c + 1, w);
  // 计算列复制出来还是计算列（列名重名了，要引用它得先改个名）
  if (colTypeOf(t, c)) n = setColType(n, c + 1, colTypeOf(t, c));
  if (t.meta.opts?.[c]) {
    n = cloneTable(n);
    const opts = Array.from({ length: colCount(n) }, (_, i) => n.meta.opts?.[i] ?? null);
    opts[c + 1] = { ...t.meta.opts[c] };
    n.meta.opts = opts;
  }
  // 没有表头时插一列后公式里的列号已经跟着改了，复制改过的那份
  if (formulaOf(n, c)) n = setFormula(n, c + 1, formulaOf(n, c), fxPlacesOf(n, c));
  if (truncOf(t, c)) n = setTrunc(n, [c + 1], true);
  for (const key of ["bg", "fg", "fz", "al"] as const) {
    const m: Record<string, unknown> = { ...(n.meta[key] ?? {}) };
    for (let r = 0; r < rowCount(t); r++) {
      const v = t.meta[key]?.[cellRef(r, c)];
      if (v) m[cellRef(r, c + 1)] = v;
    }
    (n.meta as Record<string, unknown>)[key] = m;
  }
  return n;
}

/** 在第 at 行前面插入 k 行 */
export function insertRows(t: Table, at: number, k: number): Table {
  let n = t;
  for (let i = 0; i < k; i++) n = insertRow(n, at);
  return n;
}

/** 在第 at 列前面插入 k 列 */
export function insertCols(t: Table, at: number, k: number): Table {
  let n = t;
  for (let i = 0; i < k; i++) n = insertCol(n, at);
  return n;
}

// ---------- 勾选框 ----------

export const CHECK_RE = /^\[( |x|X)\](?=\s|$)/;

/** 格子以 [ ] / [x] 开头：切换勾选；不是勾选框返回原表 */
export function toggleCheck(t: Table, r: number, c: number): Table {
  const v = t.cells[r]?.[c];
  const m = v === undefined ? null : CHECK_RE.exec(v);
  if (!m) return t;
  return setCell(t, r, c, (m[1] === " " ? "[x]" : "[ ]") + v.slice(3));
}

/** 列表里的待办：- [ ] / * [x] / 1. [ ]（Obsidian 方括号里一个字符都算待办） */
const TASK_RE = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([^\]])\]/;

/**
 * 格子里第 n 个列表待办（按换行、<br> 分行数，和渲染出来的勾选框一一对应）切换勾选；没有这一个返回原表。
 * 以前点列表里的勾选框只改了屏幕上的，原文没动，再画一次就变回去（群友在路上反馈）
 */
export function toggleTask(t: Table, r: number, c: number, n: number): Table {
  const v = t.cells[r]?.[c];
  if (v === undefined) return t;
  const parts = v.split(/(<br\s*\/?>|\n)/i);
  let k = 0;
  for (let i = 0; i < parts.length; i += 2) {
    const m = TASK_RE.exec(parts[i]);
    if (!m) continue;
    if (k++ !== n) continue;
    parts[i] = m[1] + (m[2] === " " ? "x" : " ") + parts[i].slice(m[1].length + 1);
    return setCell(t, r, c, parts.join(""));
  }
  return t;
}

// ---------- 合计行 ----------

export function hasTotal(t: Table): boolean {
  return !!t.meta.calc?.some(Boolean);
}

/** 这一格是合计行里由统计自动算出的格子 */
export function isCalcCell(t: Table, r: number, c: number): boolean {
  return hasTotal(t) && r === rowCount(t) - 1 && !!t.meta.calc?.[c];
}

/** 格子里的数：去掉千分位、货币符号、百分号；不是数返回 null */
function parseNum(s: string): { v: number; places: number; pct: boolean } | null {
  // 去掉包在外面的多层格式（**加粗**、==高亮==、`代码`……），再去掉千分位、货币符号
  const raw = splitOuterMarks(s).inner
    .replace(/[,，\s]/g, "")
    .replace(/^[+]/, "")
    .replace(/^(-?)[¥$€£]/, "$1");
  const pct = raw.endsWith("%");
  const body = pct ? raw.slice(0, -1) : raw;
  if (!/^-?\d+(\.\d+)?$/.test(body)) return null;
  const i = body.indexOf(".");
  return { v: Number(body), places: i < 0 ? 0 : body.length - i - 1, pct };
}

function fmt(v: number, places: number, pct: boolean): string {
  const p = Math.min(4, places);
  return (Number.isInteger(v) && p === 0 ? String(v) : v.toFixed(p)) + (pct ? "%" : "");
}

/** 一列的合计：数据行里能读成数的格子（计数算不空的格子） */
export function calcColumn(t: Table, c: number, how: Calc): string {
  const last = rowCount(t) - 1;
  const cells = t.cells.slice(headRows(t), last).map((r) => r[c] ?? "");
  if (how === "count") return String(cells.filter((x) => x.trim()).length);
  const nums = cells.map(parseNum).filter((x): x is NonNullable<ReturnType<typeof parseNum>> => !!x);
  if (!nums.length) return "";
  const places = Math.max(...nums.map((x) => x.places));
  const pct = nums.every((x) => x.pct);
  const vals = nums.map((x) => x.v);
  if (how === "sum") return fmt(vals.reduce((a, b) => a + b, 0), places, pct);
  if (how === "avg") {
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return fmt(avg, Number.isInteger(avg) ? places : Math.max(places, 2), pct);
  }
  return fmt(how === "max" ? Math.max(...vals) : Math.min(...vals), places, pct);
}

/** 选中一片格子时的统计（像表格软件底下的状态栏）：数是能读成数的格子，计数算不空的格子 */
export interface RangeStats {
  /** 不空的格子数 */
  count: number;
  /** 能读成数的格子数；0 时 sum 这些都是空字符串 */
  nums: number;
  sum: string;
  avg: string;
  min: string;
  max: string;
}

/**
 * 一片格子的求和、平均、计数、最大、最小（只算，不改表）。cells 里同一格只给一次（合并格给左上角）。
 * 写法和合计行一样（小数位取最多的那格、都是百分数时带 %）；都在同一个数字列里时按这一列的数字格式写
 */
export function rangeStats(t: Table, cells: readonly { r: number; c: number }[]): RangeStats {
  const texts = cells.map((p) => t.cells[p.r]?.[p.c] ?? "");
  const count = texts.filter((x) => x.trim()).length;
  const nums = texts.map(parseNum).filter((x): x is NonNullable<ReturnType<typeof parseNum>> => !!x);
  if (!nums.length) return { count, nums: 0, sum: "", avg: "", min: "", max: "" };
  const places = Math.max(...nums.map((x) => x.places));
  const pct = nums.every((x) => x.pct);
  const vals = nums.map((x) => x.v);
  const total = vals.reduce((a, b) => a + b, 0);
  const avg = total / vals.length;
  const cs = new Set(cells.map((p) => p.c));
  const nf = cs.size === 1 ? numFmtOf(t, [...cs][0]) : null;
  const out = (v: string) => (nf && v ? reformatNumber(v, nf) : v);
  return {
    count,
    nums: nums.length,
    sum: out(fmt(total, places, pct)),
    avg: out(fmt(avg, Number.isInteger(avg) ? places : Math.max(places, 2), pct)),
    min: out(fmt(Math.min(...vals), places, pct)),
    max: out(fmt(Math.max(...vals), places, pct)),
  };
}

/** 合计行第一格的默认名字：各列都是求和叫「合计」，混着平均、最大、计数这些叫「统计」（B 站 lucent2019 的建议） */
export interface TotalLabels {
  sum: string;
  mixed: string;
}
/** 认得出是自动写上的名字（中英文都认）：是这些才跟着改，用户自己改过的不动 */
const AUTO_LABELS = new Set(["合计", "统计", "Total", "Summary"]);

/** 合计行里是不是全是求和（没有合计行也算 true） */
export function totalsAllSum(t: Table): boolean {
  return (t.meta.calc ?? []).every((x) => !x || x === "sum");
}

/**
 * 设第 c 列的合计方式（null 去掉）。第一次设：在最后加一行合计行，第一列空着就写「合计」。
 * 第一列的名字还是自动写的，就按现在的统计方式改成「合计」或「统计」。
 * 全都去掉后合计行留着（变成普通的一行），不再自动算
 */
export function setCalc(t: Table, c: number, how: Calc | null, labels: TotalLabels | string = { sum: "合计", mixed: "统计" }): Table {
  const names = typeof labels === "string" ? { sum: labels, mixed: labels } : labels;
  let n = cloneTable(t);
  const added = !!how && !hasTotal(t);
  if (added) n.cells.push(Array.from({ length: colCount(t) }, () => ""));
  const calc = Array.from({ length: colCount(n) }, (_, i) => n.meta.calc?.[i] ?? null);
  calc[c] = how;
  n.meta.calc = calc;
  if (!calc.some(Boolean)) delete n.meta.calc;
  if (hasTotal(n) && !calc[0]) {
    const last = rowCount(n) - 1;
    const cur = n.cells[last][0].trim();
    const { marks, inner } = splitOuterMarks(cur);
    if ((added && !cur) || AUTO_LABELS.has(inner)) {
      n.cells[last][0] = wrapOuterMarks(marks, totalsAllSum(n) ? names.sum : names.mixed);
    }
  }
  n = computeTotals(n);
  return n;
}

/** 重算合计行（数据变了之后调）；没变返回原表 */
export function computeTotals(t: Table): Table {
  if (!hasTotal(t)) return t;
  const last = rowCount(t) - 1;
  let n: Table | null = null;
  t.meta.calc?.forEach((how, c) => {
    if (!how || c >= colCount(t)) return;
    const cur = (n ?? t).cells[last][c];
    const raw = calcColumn(t, c, how);
    const nf = how === "count" ? null : numFmtOf(t, c);
    const formatted = nf && raw ? reformatNumber(raw, nf) : raw;
    const v = formatted ? wrapOuterMarks(splitOuterMarks(cur).marks, formatted) : "";
    if (cur !== v) {
      n ??= cloneTable(t);
      n.cells[last][c] = v;
    }
  });
  return n ?? t;
}

// ---------- 状态列 ----------

/** 状态标签的颜色依次用这些（不先用灰色） */
export const OPT_COLORS: CellColor[] = ["blue", "green", "orange", "purple", "red", "yellow", "gray"];

/** 状态列里的格子（数据行，不含合计行） */
function optionValues(t: Table, c: number): string[] {
  const end = rowCount(t) - (hasTotal(t) ? 1 : 0);
  const out: string[] = [];
  const multi = t.meta.ty?.[c]?.t === "multi";
  for (let r = headRows(t); r < end; r++) {
    const raw = t.cells[r]?.[c] ?? "";
    for (const v of multi ? splitTags(raw) : [raw.trim()]) if (v && !out.includes(v)) out.push(v);
  }
  return out;
}

/** 把第 c 列设成状态列（on 为 false 取消）：现有的值各分一个颜色 */
export function setOptionsCol(t: Table, c: number, on: boolean): Table {
  const n = cloneTable(t);
  const opts = Array.from({ length: colCount(n) }, (_, i) => n.meta.opts?.[i] ?? null);
  opts[c] = on ? {} : null;
  n.meta.opts = opts;
  if (!opts.some(Boolean)) delete n.meta.opts;
  return syncOptions(n);
}

/** 状态列里出现了新的值：分一个还没用过的颜色（都用过了就轮着用）；没变返回原表 */
export function syncOptions(t: Table): Table {
  if (!t.meta.opts?.some(Boolean)) return t;
  let n: Table | null = null;
  t.meta.opts.forEach((m, c) => {
    if (!m || c >= colCount(t)) return;
    for (const v of optionValues(t, c)) {
      const cur = (n ?? t).meta.opts?.[c] ?? {};
      if (cur[v]) continue;
      const used = new Set(Object.values(cur));
      const color = OPT_COLORS.find((x) => !used.has(x)) ?? OPT_COLORS[Object.keys(cur).length % OPT_COLORS.length];
      n ??= cloneTable(t);
      const opts = n.meta.opts!;
      opts[c] = { ...(opts[c] ?? {}), [v]: color };
    }
  });
  return n ?? t;
}

/** 改一个状态值的颜色（整列这个值都跟着变） */
export function setOptionColor(t: Table, c: number, value: string, color: CellColor): Table {
  if (!t.meta.opts?.[c]) return t;
  const n = cloneTable(t);
  n.meta.opts![c] = { ...n.meta.opts![c]!, [value.trim()]: color };
  return n;
}

/** 状态列的选项（编辑时下拉用） */
export function optionsOf(t: Table, c: number): string[] {
  return Object.keys(t.meta.opts?.[c] ?? {});
}

/** 交给宿主之前统一整理：状态列的新值分颜色、计算列重算、合计行重算 */
export function normalize(t: Table): Table {
  return computeTotals(computeFormulas(syncOptions(applyColTypes(t))));
}

// ---------- 列类型（日期、数字、进度条、多选） ----------

/** 第 c 列的类型（ty 里的那项）；普通列、状态列是 null */
export function colTypeOf(t: Table, c: number): ColType | null {
  return t.meta.ty?.[c] ?? null;
}

/** 菜单里的「列类型」：状态列只看 opts，别的看 ty */
export type ColKind = "text" | "status" | "multi" | "date" | "num" | "bar" | "enc";
export const COL_KINDS: readonly ColKind[] = ["text", "status", "multi", "date", "num", "bar", "enc"];

export function colKindOf(t: Table, c: number): ColKind {
  const ty = colTypeOf(t, c);
  if (ty) return ty.t;
  return t.meta.opts?.[c] ? "status" : "text";
}

/** 只设 ty 的第 c 项（null 去掉），不碰 opts */
export function setColType(t: Table, c: number, ty: ColType | null): Table {
  if (c < 0 || c >= colCount(t)) return t;
  const n = cloneTable(t);
  const a = Array.from({ length: colCount(n) }, (_, i) => n.meta.ty?.[i] ?? null);
  // 数字列改小数位：先把以前补上的 0 去掉，不然「改成 3 位再改回 1 位」还是 3 位（补的 0 被当成打的位数留着）
  const old = a[c];
  if (old?.t === "num" && ty?.t === "num" && old.d !== ty.d && !formulaOf(n, c))
    for (const r of dataCells(n, c)) n.cells[r][c] = trimZeros(n.cells[r][c], ty.d ?? 0);
  a[c] = ty ? { ...ty } : null;
  if (a.some(Boolean)) n.meta.ty = a;
  else delete n.meta.ty;
  return applyColTypes(n);
}

/**
 * 换列类型。状态、多选要 opts（原来有的颜色留着）；别的类型去掉 opts。同类型的选项（日期写法、数字格式）留着。
 * 计算列只能是普通或数字（算出来的结果按数字格式写）
 */
export function setColKind(t: Table, c: number, kind: ColKind): Table {
  if (c < 0 || c >= colCount(t) || colKindOf(t, c) === kind) return t;
  if (formulaOf(t, c) && kind !== "text" && kind !== "num") return t;
  const cur = colTypeOf(t, c);
  const ty: ColType | null = kind === "text" || kind === "status" ? null : cur?.t === kind ? cur : { t: kind };
  let n = setColType(t, c, ty);
  const wantOpts = kind === "status" || kind === "multi";
  if (wantOpts !== !!n.meta.opts?.[c]) n = setOptionsCol(n, c, wantOpts);
  return normalize(n);
}

/** 数据行（表头下面、合计行上面）里第 c 列能写的格子（合并格只算左上角） */
export function dataCells(t: Table, c: number): number[] {
  const out: number[] = [];
  const end = rowCount(t) - (hasTotal(t) ? 1 : 0);
  for (let r = headRows(t); r < end; r++) {
    const m = mergeAt(t, r, c);
    if (m && (m.r1 !== r || m.c1 !== c)) continue;
    out.push(r);
  }
  return out;
}

/** 按列类型整理格子：数字列按格式重写、日期列统一写法、多选列写成「甲, 乙」；计算列由公式写，不动。没变返回原表 */
export function applyColTypes(t: Table): Table {
  if (!t.meta.ty?.some(Boolean)) return t;
  let n: Table | null = null;
  t.meta.ty.forEach((ty, c) => {
    if (!ty || c >= colCount(t) || formulaOf(t, c)) return;
    const fix = ty.t === "num" ? (s: string) => reformatNumber(s, ty) : ty.t === "date" ? (s: string) => reformatDate(s, ty.f) : ty.t === "multi" ? (s: string) => joinTags(splitTags(s)) : null;
    if (!fix) return;
    for (const r of dataCells(t, c)) {
      const v = (n ?? t).cells[r][c];
      const next = fix(v);
      if (next !== v) {
        n ??= cloneTable(t);
        n.cells[r][c] = next;
      }
    }
  });
  return n ?? t;
}

/** 数字列的格式；不是数字列返回 null */
function numFmtOf(t: Table, c: number): NumFmt | null {
  const ty = colTypeOf(t, c);
  return ty?.t === "num" ? ty : null;
}

// ---------- 计算列 ----------

/** 第 c 列的公式；不是计算列返回 null */
export function formulaOf(t: Table, c: number): string | null {
  return t.meta.fx?.[c] ?? null;
}

/** 计算列的小数位：null 是自动 */
export function fxPlacesOf(t: Table, c: number): number | null {
  return t.meta.fxd?.[c] ?? null;
}

/** 这一格是计算列算出来的（数据行，不含表头、合计行） */
export function isFxCell(t: Table, r: number, c: number): boolean {
  if (!formulaOf(t, c) || r < headRows(t) || r >= rowCount(t)) return false;
  return !(hasTotal(t) && r === rowCount(t) - 1);
}

/** 每列的列名：表头最后一行的文字（合并的取左上角那格），换行算空格。没有表头时是列号 A、B、C */
export function columnNames(t: Table): string[] {
  const r = headRows(t) - 1;
  if (r < 0) return Array.from({ length: colCount(t) }, (_, c) => colName(c));
  return Array.from({ length: colCount(t) }, (_, c) => {
    const m = mergeAt(t, r, c);
    const src = m ? t.cells[m.r1][m.c1] : (t.cells[r]?.[c] ?? "");
    return cellFromSource(src).replace(/\\\|/g, "|").replace(/\s+/g, " ").trim();
  });
}

/** 列名 → 列号；重名的是 -1（不能引用） */
function nameIndex(t: Table): Map<string, number> {
  const idx = new Map<string, number>();
  columnNames(t).forEach((name, c) => {
    if (!nameOk(name)) return;
    idx.set(name, idx.has(name) ? -1 : c);
  });
  return idx;
}

/** 一列公式的状况：能算（node、引用的列号）或者出错（error） */
export interface FxInfo {
  node?: FxNode;
  deps: number[];
  error?: FxError;
}

/** 检查每个计算列的公式：写错、引用的列不存在或重名、引用自己、互相引用绕成圈都算出错 */
function analyze(t: Table): Map<number, FxInfo> {
  const out = new Map<number, FxInfo>();
  const fx = t.meta.fx;
  if (!fx) return out;
  const idx = nameIndex(t);
  const names = columnNames(t);
  for (let c = 0; c < colCount(t); c++) {
    const src = fx[c];
    if (!src) continue;
    let node: FxNode;
    try {
      node = parseFormula(src);
    } catch (e) {
      out.set(c, { deps: [], error: fxErrorOf(e) ?? { code: "syntax" } });
      continue;
    }
    const deps: number[] = [];
    let error: FxError | undefined;
    for (const name of formulaRefs(node)) {
      const at = idx.get(name);
      if (at === undefined) error ??= { code: "unknownCol", name };
      else if (at === -1) error ??= { code: "ambiguous", name };
      else if (at === c || name === names[c]) error ??= { code: "self", name };
      else deps.push(at);
    }
    out.set(c, error ? { deps: [], error } : { node, deps });
  }
  // 互相引用绕成圈：圈上的列都出错
  const state = new Map<number, 1 | 2>();
  const stack: number[] = [];
  const visit = (c: number) => {
    const info = out.get(c);
    if (!info || info.error) return;
    if (state.get(c) === 2) return;
    if (state.get(c) === 1) {
      for (const x of stack.slice(stack.indexOf(c))) out.set(x, { deps: [], error: { code: "cycle" } });
      return;
    }
    state.set(c, 1);
    stack.push(c);
    for (const d of info.deps) visit(d);
    stack.pop();
    state.set(c, 2);
  };
  for (const c of out.keys()) visit(c);
  return out;
}

/** 格子里的数：去掉千分位、货币符号；百分数按小数算（80% 是 0.8）。空的、不是数的返回 null */
function cellNumber(s: string): number | null {
  const p = parseNum(s);
  if (!p) return null;
  return p.pct ? p.v / 100 : p.v;
}

/** 计算列的数据行：表头下面到合计行上面 */
function fxRows(t: Table): [number, number] {
  return [headRows(t), rowCount(t) - (hasTotal(t) ? 1 : 0)];
}

/** 先算被别的计算列引用的列 */
function fxOrder(info: Map<number, FxInfo>): number[] {
  const order: number[] = [];
  const seen = new Set<number>();
  const visit = (c: number) => {
    if (seen.has(c)) return;
    seen.add(c);
    const i = info.get(c);
    if (i && !i.error) i.deps.forEach(visit);
    if (i) order.push(c);
  };
  for (const c of info.keys()) visit(c);
  return order;
}

/** 一行里算第 c 列（cells 是当前的格子）：算不出来返回 FxEmpty */
function evalRow(t: Table, cells: string[][], info: FxInfo, r: number, idx = nameIndex(t)): number | FxEmpty {
  try {
    return evalFormula(info.node!, (name) => {
      const c = idx.get(name)!;
      const m = mergeAt(t, r, c);
      return cellNumber(m ? cells[m.r1][m.c1] : (cells[r]?.[c] ?? ""));
    });
  } catch (e) {
    const why = fxEmptyOf(e);
    if (why) return why;
    throw e;
  }
}

/** 重算所有计算列（数据变了之后调）：公式出错的列整列留空；没变返回原表 */
export function computeFormulas(t: Table): Table {
  if (!t.meta.fx?.some(Boolean)) return t;
  const info = analyze(t);
  const [r1, r2] = fxRows(t);
  const idx = nameIndex(t);
  let n: Table | null = null;
  for (const c of fxOrder(info)) {
    const i = info.get(c)!;
    for (let r = r1; r < r2; r++) {
      const m = mergeAt(t, r, c);
      if (m && (m.r1 !== r || m.c1 !== c)) continue;
      const cells = (n ?? t).cells;
      const cur = cells[r][c];
      const v = i.error ? "" : evalRow(t, cells, i, r, idx);
      const nf = numFmtOf(t, c);
      const raw = typeof v !== "number" ? "" : nf ? formatNumber(v, nf, fxPlacesOf(t, c) ?? nf.d ?? null) : formatFx(v, fxPlacesOf(t, c));
      const text = raw ? wrapOuterMarks(splitOuterMarks(cur).marks, raw) : "";
      if (cur !== text) {
        n ??= cloneTable(t);
        n.cells[r][c] = text;
      }
    }
  }
  return n ?? t;
}

/** 计算列出错的原因（表头的 ƒx 标记用）；没出错返回 null */
export function formulaError(t: Table, c: number): FxError | null {
  if (!formulaOf(t, c)) return null;
  return analyze(t).get(c)?.error ?? null;
}

/** 计算列的一格为什么是空的（鼠标停上去显示）：公式出错、引用的格子空着、除以 0；有数返回 null */
export function fxCellNote(t: Table, r: number, c: number): FxError | FxEmpty | null {
  if (!isFxCell(t, r, c)) return null;
  const i = analyze(t).get(c);
  if (!i) return null;
  if (i.error) return i.error;
  const v = evalRow(t, t.cells, i, r);
  return typeof v === "number" ? null : v;
}

/** 编辑框里检查公式：出错给 error；没错给第一行数据的预览（各列的值、结果或算不出来的原因） */
export function checkFormula(
  t: Table,
  c: number,
  src: string,
  places: number | null = null,
): { error: FxError } | { refs: { name: string; value: number | null }[]; result: string | null; empty?: FxEmpty } {
  const n = cloneTable(t);
  const fx = Array.from({ length: colCount(t) }, (_, i) => n.meta.fx?.[i] ?? null);
  fx[c] = src.trim() || " ";
  n.meta.fx = fx;
  const i = analyze(n).get(c)!;
  if (i.error) return { error: i.error };
  const [r1, r2] = fxRows(n);
  const idx = nameIndex(n);
  const refs = formulaRefs(i.node!).map((name) => {
    const at = idx.get(name)!;
    return { name, value: r1 < r2 ? cellNumber(n.cells[r1][at] ?? "") : null };
  });
  if (r1 >= r2) return { refs, result: null };
  const v = evalRow(n, n.cells, i, r1);
  return typeof v === "number" ? { refs, result: formatFx(v, places) } : { refs, result: null, empty: v };
}

/** 把第 c 列设成计算列（src 为 null 取消：格子里留着最后算出的数，变回普通的列） */
export function setFormula(t: Table, c: number, src: string | null, places: number | null = null): Table {
  if (c < 0 || c >= colCount(t)) return t;
  const n = cloneTable(t);
  const len = colCount(t);
  const fx = Array.from({ length: len }, (_, i) => n.meta.fx?.[i] ?? null);
  const fxd = Array.from({ length: len }, (_, i) => n.meta.fxd?.[i] ?? null);
  fx[c] = src?.trim() ? src.trim() : null;
  fxd[c] = fx[c] && places !== null ? places : null;
  if (fx.some(Boolean)) n.meta.fx = fx;
  else delete n.meta.fx;
  if (fxd.some((x) => x !== null)) n.meta.fxd = fxd;
  else delete n.meta.fxd;
  // 计算列只能是数字格式：日期、进度条、多选去掉
  let m = n;
  if (fx[c] && colTypeOf(n, c) && colTypeOf(n, c)!.t !== "num") m = setColType(n, c, null);
  if (fx[c] && m.meta.opts?.[c]) m = setOptionsCol(m, c, false);
  return computeTotals(computeFormulas(m));
}

/** 改了表头的列名：公式里的旧名换成新名（旧名、新名都得是能引用的、不重名的；列号不变时才比） */
function followRenames(prev: Table, next: Table): Table {
  if (next === prev || !next.meta.fx?.some(Boolean)) return next;
  const a = columnNames(prev);
  const b = columnNames(next);
  const ia = nameIndex(prev);
  const ib = nameIndex(next);
  const names = new Map<string, string>();
  for (let c = 0; c < Math.min(a.length, b.length); c++) {
    if (a[c] === b[c] || ia.get(a[c]) !== c || ib.get(b[c]) !== c) continue;
    names.set(a[c], b[c]);
  }
  const fx = next.meta.fx.map((f) => (f ? renameAllInFormula(f, names) : f));
  if (fx.every((f, i) => f === next.meta.fx![i])) return next;
  const out = cloneTable(next);
  out.meta.fx = fx;
  return out;
}

/**
 * 列名跟着位置变了的改动（没有表头时插、删、挪列：列名是 A、B、C；删掉表头行：下一行变成列名）之后，公式里引用的列名一起换。
 * at 给出旧列号现在在第几列（null 是删掉了）。换不了的（引用的列删了，或者新列名是空的、重名）去掉公式、格子里的数留着：
 * 留着旧名会算到别的列上，或者整列变空。next 是刚建出来的新表，直接改它
 */
function carryFormulas(prev: Table, next: Table, at: (c: number) => number | null): Table {
  if (!prev.meta.fx?.some(Boolean) || !next.meta.fx) return next;
  const ia = nameIndex(prev);
  const ib = nameIndex(next);
  const b = columnNames(next);
  const names = new Map<string, string>();
  const lost = new Set<string>();
  for (const [name, c] of ia) {
    if (c < 0) continue;
    const to = at(c);
    if (to !== null && ib.get(b[to]) === to) names.set(name, b[to]);
    else lost.add(name);
  }
  for (let c = 0; c < colCount(prev); c++) {
    const src = prev.meta.fx[c];
    const to = at(c);
    if (!src || to === null) continue;
    let refs: string[];
    try {
      refs = formulaRefs(parseFormula(src));
    } catch {
      continue;
    }
    if (refs.some((x) => lost.has(x))) {
      next.meta.fx[to] = null;
      if (next.meta.fxd) next.meta.fxd[to] = null;
    } else next.meta.fx[to] = renameAllInFormula(src, names);
  }
  if (!next.meta.fx.some(Boolean)) delete next.meta.fx;
  if (!next.meta.fxd?.some((x) => x != null)) delete next.meta.fxd;
  return next;
}

/** 截出来的一块里，引用的列不全在这块里的公式去掉（格子里的数留着），不然贴到别处整列变空 */
function keepWorkingFormulas(t: Table): Table {
  if (!t.meta.fx?.some(Boolean)) {
    delete t.meta.fx;
    delete t.meta.fxd;
    return t;
  }
  const info = analyze(t);
  for (const [c, i] of info) {
    if (!i.error) continue;
    t.meta.fx[c] = null;
    if (t.meta.fxd) t.meta.fxd[c] = null;
  }
  if (!t.meta.fx.some(Boolean)) delete t.meta.fx;
  if (!t.meta.fxd?.some((x) => x !== null)) delete t.meta.fxd;
  return t;
}

// ---------- 截取一块 ----------

/**
 * 把一片格子截成一张新表（复制到别的笔记时用）：列宽、对齐、状态列只取这几列，底色、文字颜色的坐标跟着平移，
 * 合并区域裁到这片里（裁完只剩一格、或横跨新表头分界线的不要）。没包含表头时第一行当表头；
 * 包含了原来的合计行（最后一行）才保留合计；标题列、冻结只在包含第一列时保留。样式、行距和不认识的键照抄
 */
export function subTable(t: Table, rect: Rect): Table {
  const r1 = Math.max(0, rect.r1);
  const c1 = Math.max(0, rect.c1);
  const r2 = Math.min(rowCount(t) - 1, rect.r2);
  const c2 = Math.min(colCount(t) - 1, rect.c2);
  if (r1 === 0 && c1 === 0 && r2 === rowCount(t) - 1 && c2 === colCount(t) - 1) return cloneTable(t);
  const cols = (a?: readonly unknown[]) => (a ? a.slice(c1, c2 + 1) : undefined);
  const shift = <V>(m?: Record<string, V>) => {
    if (!m) return undefined;
    const out: Record<string, V> = {};
    for (const [k, v] of Object.entries(m)) {
      const p = parseRef(k);
      if (p && p.r >= r1 && p.r <= r2 && p.c >= c1 && p.c <= c2) out[cellRef(p.r - r1, p.c - c1)] = v;
    }
    return out;
  };
  const meta: TableMeta = { ...cloneMeta(t.meta) };
  const oldHead = headRows(t);
  const subRows = r2 - r1 + 1;
  const head = oldHead === 0 ? 0 : r1 < oldHead ? Math.max(1, Math.min(oldHead - r1, subRows - 1)) : 1;
  if (head !== 1) meta.head = head;
  else delete meta.head;
  meta.w = cols(t.meta.w) as TableMeta["w"];
  meta.opts = cols(t.meta.opts) as TableMeta["opts"];
  meta.ty = cols(t.meta.ty) as TableMeta["ty"];
  meta.calc = hasTotal(t) && r2 === rowCount(t) - 1 ? (cols(t.meta.calc) as TableMeta["calc"]) : undefined;
  meta.fx = cols(t.meta.fx) as TableMeta["fx"];
  meta.fxd = cols(t.meta.fxd) as TableMeta["fxd"];
  meta.bg = shift(t.meta.bg);
  meta.fg = shift(t.meta.fg);
  meta.fz = shift(t.meta.fz);
  meta.al = shift(t.meta.al);
  meta.trunc = cols(t.meta.trunc) as TableMeta["trunc"];
  meta.hide = cols(t.meta.hide) as TableMeta["hide"];
  if (t.meta.rh) {
    const rh: Record<string, number> = {};
    for (const [k, v] of Object.entries(t.meta.rh)) {
      const r = Number(k) - 1;
      if (r >= r1 && r <= r2) rh[String(r - r1 + 1)] = v;
    }
    meta.rh = Object.keys(rh).length ? rh : undefined;
  }
  if (c1 > 0) {
    delete meta.headerCol;
    delete meta.freeze;
  } else if (meta.freeze && meta.freeze > c2 - c1 + 1) meta.freeze = c2 - c1 + 1;
  const crosses = (m: Rect) => m.r1 < head && m.r2 >= head;
  meta.merge = merges(t)
    .map((m) => ({ r1: Math.max(m.r1, r1) - r1, c1: Math.max(m.c1, c1) - c1, r2: Math.min(m.r2, r2) - r1, c2: Math.min(m.c2, c2) - c1 }))
    .filter((m) => m.r1 <= m.r2 && m.c1 <= m.c2 && (m.r1 !== m.r2 || m.c1 !== m.c2) && !crosses(m))
    .map(rangeRef);
  if (!meta.merge.length) delete meta.merge;
  if (meta.bg && !Object.keys(meta.bg).length) delete meta.bg;
  if (meta.fg && !Object.keys(meta.fg).length) delete meta.fg;
  if (meta.fz && !Object.keys(meta.fz).length) delete meta.fz;
  if (meta.al && !Object.keys(meta.al).length) delete meta.al;
  for (const k of Object.keys(meta)) if (meta[k] === undefined) delete meta[k];
  const cells = t.cells.slice(r1, r2 + 1).map((row) => row.slice(c1, c2 + 1));
  // 合并区域的左上角在这片外面：裁剪后的新左上角显示原来那块的内容（不然显示的是被盖住的那格）
  for (const m of merges(t)) {
    const nr = Math.max(m.r1, r1);
    const nc = Math.max(m.c1, c1);
    if ((nr !== m.r1 || nc !== m.c1) && nr <= Math.min(m.r2, r2) && nc <= Math.min(m.c2, c2)) cells[nr - r1][nc - c1] = t.cells[m.r1][m.c1];
  }
  const sub: Table = {
    cells,
    align: t.align.slice(c1, c2 + 1),
    meta,
    style: { ...t.style },
  };
  // 没有表头：列名是位置（A、B、C），截出来的第一列又从 A 算起
  if (oldHead === 0 && c1 > 0) carryFormulas(t, sub, (c) => (c >= c1 && c <= c2 ? c - c1 : null));
  return keepWorkingFormulas(sub);
}
