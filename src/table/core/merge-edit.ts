/**
 * 编辑一格的时候，同一张表在别处改了（同步、别的软件、另一个窗口）：把这一格的改动合并到最新的表上，
 * 而不是拿编辑前的整张表盖回去。先在最新的表里找到这一格（行列可能插删、挪过），找不准就不写，交给调用方提示。
 */

import { colTypeOf, editCell, headRows, isCalcCell, isFxCell, mergeAt, rowCount, colCount, shownText } from "./ops";
import { cellFromSource, type Table, trimCell } from "./table";

/**
 * a 里的每一项在 b 里的位置，找不准的是 null。先认开头、末尾没变的，再认两边都只有一份的，
 * 最后剩下的一段两边一样长就按顺序对上（那几项自己被改了）。
 * strict：开头和末尾两种认法给出不同位置时算找不准（列只按表头认，空表头、重名的插在哪边分不清）
 */
function align(a: readonly string[], b: readonly string[], strict: boolean): (number | null)[] {
  const out: (number | null)[] = a.map(() => null);
  const n = Math.min(a.length, b.length);
  let p = 0;
  while (p < n && a[p] === b[p]) p++;
  let s = 0;
  while (s < n && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  const shift = b.length - a.length;
  const count = (list: readonly string[]) => {
    const m = new Map<string, number>();
    for (const x of list) m.set(x, (m.get(x) ?? 0) + 1);
    return m;
  };
  const ca = count(a);
  const cb = count(b);
  const used = new Set<number>();
  const take = (i: number, j: number) => {
    if (used.has(j)) return;
    out[i] = j;
    used.add(j);
  };
  a.forEach((x, i) => {
    if (ca.get(x) === 1 && cb.get(x) === 1) take(i, b.indexOf(x));
  });
  a.forEach((_, i) => {
    if (out[i] !== null) return;
    const head = i < p;
    const tail = i >= a.length - s;
    if (head && tail && shift !== 0 && strict) return;
    if (head) take(i, i);
    else if (tail) take(i, i + shift);
  });
  // 中间没认出来的几段：夹在两个认出来的中间、两边一样长，就一一对应
  for (let i = 0; i < a.length; i++) {
    if (out[i] !== null) continue;
    let e = i;
    while (e < a.length && out[e] === null) e++;
    const from = i === 0 ? 0 : out[i - 1]! + 1;
    const to = e === a.length ? b.length : out[e]!;
    const free = Array.from({ length: Math.max(0, to - from) }, (_, k) => !used.has(from + k)).every(Boolean);
    if (to - from === e - i && free && !(strict && shift !== 0 && a.slice(i, e).some((x) => ca.get(x)! > 1))) for (let k = i; k < e; k++) take(k, from + k - i);
    i = e;
  }
  return out;
}

/** base 里的一格现在在 latest 的哪里；行或列找不准返回 null */
export function relocate(base: Table, latest: Table, p: { r: number; c: number }): { r: number; c: number } | null {
  const row = (t: Table, r: number, cols: readonly number[]) => JSON.stringify(cols.map((c) => t.cells[r][c]));
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  // 列按表头认；没有表头、行数又没变时按整列的内容认
  const colKeys = (t: Table) => {
    const h = headRows(t);
    const rows = h > 0 ? h : rowCount(base) === rowCount(latest) ? rowCount(t) : 0;
    return range(colCount(t)).map((c) => JSON.stringify(t.cells.slice(0, rows).map((r) => r[c])));
  };
  const cols = align(colKeys(base), colKeys(latest), true);
  const c = cols[p.c];
  if (c === null || c === undefined) return null;
  // 行按两边都有的那些列的内容认
  const both = range(colCount(base)).filter((i) => cols[i] !== null);
  const rows = align(
    range(rowCount(base)).map((r) => row(base, r, both)),
    range(rowCount(latest)).map((r) => row(latest, r, both.map((i) => cols[i]!))),
    false,
  );
  const r = rows[p.r] ?? likeliest(base, latest, p.r, both.map((i) => [i, cols[i]!]), new Set(rows));
  return r === null ? null : { r, c };
}

/** 这一行自己被改了、旁边又插删过行：在没对上的行里挑最像的，至少一半有字的格子一样，并且只有一行这么像 */
function likeliest(base: Table, latest: Table, r: number, cols: readonly (readonly [number, number])[], used: ReadonlySet<number | null>): number | null {
  const mine = cols.filter(([i]) => base.cells[r][i].trim());
  const score = latest.cells.map((row, k) => (used.has(k) ? 0 : mine.filter(([i, j]) => row[j] === base.cells[r][i]).length));
  const best = Math.max(...score);
  return best > 0 && best * 2 >= mine.length && score.filter((x) => x === best).length === 1 ? score.indexOf(best) : null;
}

export interface MergedEdit {
  table: Table;
  pos: { r: number; c: number };
  /** 这一格别处也改了：两份内容都留在格子里，要提示一下 */
  both: boolean;
  /** both 时别处改成的内容 */
  other?: string;
}

/**
 * 把「base 的 p 这一格改成 text」合并到 latest 上。own 是这次编辑途中自己写进去过的（宿主自动保存）：
 * 那时这一格的内容 → 其中别人的那部分（没有是 null）。latest 这一格是其中之一时，只换掉自己的那部分。这一格找不到了、或者变成了不能写的（计算列、合计、加密列）返回 null
 */
export function mergeEdit(base: Table, latest: Table, p: { r: number; c: number }, text: string, own: ReadonlyMap<string, string | null> = new Map()): MergedEdit | null {
  const at = relocate(base, latest, p);
  if (!at) return null;
  const m = mergeAt(latest, at.r, at.c);
  const pos = m ? { r: m.r1, c: m.c1 } : at;
  if (isFxCell(latest, pos.r, pos.c) || isCalcCell(latest, pos.r, pos.c)) return null;
  if (colTypeOf(latest, pos.c)?.t === "enc" && colTypeOf(base, p.c)?.t !== "enc") return null;
  const same = (a: string, b: string) => trimCell(cellFromSource(a)) === trimCell(cellFromSource(b));
  const theirs = shownText(latest, pos.r, pos.c);
  if (same(theirs, text)) return { table: latest, pos, both: false };
  const mine = [...own].find(([x]) => same(x, theirs));
  const other = mine ? mine[1] : !theirs.trim() || same(theirs, shownText(base, p.r, p.c)) ? null : theirs;
  if (other === null) return { table: editCell(latest, pos.r, pos.c, text), pos, both: false };
  return { table: editCell(latest, pos.r, pos.c, text.trim() ? `${other}\n${text}` : other), pos, both: true, other };
}
