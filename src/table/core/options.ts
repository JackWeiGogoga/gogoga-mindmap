/**
 * 状态列、多选列的选项（注释里的 opts，#31）：编辑选项（加、改名、删、排序、换颜色）和全局预设。
 *
 * 选项存在 opts[c] 这个对象里，键的顺序就是下拉里的顺序，值是颜色。格子里永远是看得懂的文字：
 * - 改名：整列写着这个值的格子一起改（多选格子只换对应的那个标签）；改成已有的名字 = 并进那个选项
 * - 删除：只从选项里去掉，格子不动。格子里还写着的值，syncOptions 会马上加回来，所以还有格子在用的选项
 *   不让删（编辑面板里标出用了几格，提示先改格子或改名并进别的选项）
 * - 预设：只在把一列设成状态列、多选列时套用（或者手动「套用预设」），标题对上了也不会把普通列改掉
 */
import { CELL_COLORS, type CellColor, type Table } from "./table";
import { cloneTable, colCount, columnNames, dataCells, OPT_COLORS } from "./ops";
import { joinTags, splitTags } from "./coltype";

/** 一个预设：列标题怎么匹配，加上一组有顺序、带颜色的选项 */
export interface OptionPreset {
  /** eq：标题等于；has：标题包含。text 里可以用逗号写几个，任何一个对上就算 */
  match: "eq" | "has";
  text: string;
  opts: { v: string; color: CellColor }[];
}

/** 读设置里存的预设：坏的项丢掉，不认识的颜色换成灰色 */
export function cleanPresets(raw: unknown): OptionPreset[] {
  if (!Array.isArray(raw)) return [];
  const out: OptionPreset[] = [];
  for (const x of raw as unknown[]) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const opts: OptionPreset["opts"] = [];
    if (Array.isArray(o.opts))
      for (const y of o.opts as unknown[]) {
        const v = typeof (y as { v?: unknown })?.v === "string" ? cleanOptionName((y as { v: string }).v) : "";
        const c = (y as { color?: unknown })?.color;
        if (v && !opts.some((z) => z.v === v)) opts.push({ v, color: (CELL_COLORS as readonly string[]).includes(c as string) ? (c as CellColor) : "gray" });
      }
    out.push({ match: o.match === "has" ? "has" : "eq", text: typeof o.text === "string" ? o.text : "", opts });
  }
  return out;
}

/** 选项名能写进格子的样子：一行、去掉两头空格；竖线会弄坏表格，换成全角 */
export function cleanOptionName(v: string, multi = false): string {
  let s = v.replace(/[\r\n]+/g, " ").replace(/\|/g, "｜").trim();
  // 多选格子里逗号、顿号是分隔符
  if (multi) s = s.replace(/[,，、]/g, " ").replace(/\s+/g, " ").trim();
  return s;
}

/** 第 c 列的选项（有顺序）和颜色 */
export function optionEntries(t: Table, c: number): { v: string; color: CellColor }[] {
  return Object.entries(t.meta.opts?.[c] ?? {}).map(([v, color]) => ({ v, color }));
}

/** 第 c 列每个选项被几个格子用着（数据行；多选格子里每个标签各算一次） */
export function optionUsage(t: Table, c: number): Map<string, number> {
  const multi = t.meta.ty?.[c]?.t === "multi";
  const out = new Map<string, number>();
  for (const r of dataCells(t, c)) {
    const raw = t.cells[r]?.[c] ?? "";
    for (const v of multi ? splitTags(raw) : [raw.trim()]) if (v) out.set(v, (out.get(v) ?? 0) + 1);
  }
  return out;
}

function withOpts(t: Table, c: number, entries: { v: string; color: CellColor }[]): Table {
  const n = cloneTable(t);
  const opts = Array.from({ length: colCount(n) }, (_, i) => n.meta.opts?.[i] ?? null);
  const m: Record<string, CellColor> = {};
  for (const e of entries) if (e.v && !(e.v in m)) m[e.v] = e.color;
  opts[c] = m;
  n.meta.opts = opts;
  return n;
}

/** 下一个新选项的颜色：还没用过的，都用过了就轮着 */
function nextColor(entries: { color: CellColor }[]): CellColor {
  const used = new Set(entries.map((e) => e.color));
  return OPT_COLORS.find((x) => !used.has(x)) ?? OPT_COLORS[entries.length % OPT_COLORS.length];
}

/** 加一个选项（放在最后）；已经有了、名字是空的不变 */
export function addOption(t: Table, c: number, value: string, color?: CellColor): Table {
  if (!t.meta.opts?.[c]) return t;
  const v = cleanOptionName(value, t.meta.ty?.[c]?.t === "multi");
  const cur = optionEntries(t, c);
  if (!v || cur.some((e) => e.v === v)) return t;
  return withOpts(t, c, [...cur, { v, color: color ?? nextColor(cur) }]);
}

/** 去掉一个选项，格子不动（还有格子在用的话，整理表格时会被加回来：调用前先看 optionUsage） */
export function removeOption(t: Table, c: number, value: string): Table {
  const cur = optionEntries(t, c);
  if (!cur.some((e) => e.v === value)) return t;
  return withOpts(
    t,
    c,
    cur.filter((e) => e.v !== value),
  );
}

/** 把第 from 个选项挪到第 to 个 */
export function moveOption(t: Table, c: number, from: number, to: number): Table {
  const cur = optionEntries(t, c);
  if (from === to || from < 0 || to < 0 || from >= cur.length || to >= cur.length) return t;
  const [x] = cur.splice(from, 1);
  cur.splice(to, 0, x);
  return withOpts(t, c, cur);
}

/**
 * 选项改名：整列写着 from 的格子一起改成 to（多选格子只换那个标签，换完重复的去掉）。
 * to 已经是别的选项：并进去（用那个选项的位置和颜色）。名字没变、是空的不变
 */
export function renameOption(t: Table, c: number, from: string, toRaw: string): Table {
  const multi = t.meta.ty?.[c]?.t === "multi";
  const to = cleanOptionName(toRaw, multi);
  const cur = optionEntries(t, c);
  if (!to || to === from || !cur.some((e) => e.v === from)) return t;
  const merge = cur.some((e) => e.v === to);
  const entries = merge ? cur.filter((e) => e.v !== from) : cur.map((e) => (e.v === from ? { v: to, color: e.color } : e));
  const n = withOpts(t, c, entries);
  for (const r of dataCells(n, c)) {
    const raw = n.cells[r][c] ?? "";
    if (multi) {
      const tags = splitTags(raw);
      if (!tags.includes(from)) continue;
      const next: string[] = [];
      for (const x of tags.map((y) => (y === from ? to : y))) if (!next.includes(x)) next.push(x);
      n.cells[r][c] = joinTags(next);
    } else if (raw.trim() === from) n.cells[r][c] = to;
  }
  return n;
}

/** 改一个选项的颜色 */
export function recolorOption(t: Table, c: number, value: string, color: CellColor): Table {
  const cur = optionEntries(t, c);
  const e = cur.find((x) => x.v === value);
  if (!e || e.color === color) return t;
  return withOpts(
    t,
    c,
    cur.map((x) => (x.v === value ? { v: x.v, color } : x)),
  );
}

/** 列标题拿来匹配的样子：去掉加粗、斜体、高亮这些标记和双链括号，小写 */
export function headerKey(text: string): string {
  return text
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
    .replace(/<[^>]+>/g, "")
    .replace(/[*_~=`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** 预设对不对得上这个列标题 */
export function presetMatches(p: OptionPreset, header: string): boolean {
  const h = headerKey(header);
  if (!h) return false;
  return p.text
    .split(/[,，、]/)
    .map(headerKey)
    .filter(Boolean)
    .some((k) => (p.match === "has" ? h.includes(k) : h === k));
}

/** 第 c 列的标题对上的第一个预设（没有选项的预设不算） */
export function presetFor(presets: readonly OptionPreset[], t: Table, c: number): OptionPreset | null {
  const header = columnNames(t)[c] ?? "";
  return presets.find((p) => p.opts.length && presetMatches(p, header)) ?? null;
}

/**
 * 给第 c 列套用预设：预设里的选项按预设的顺序、颜色排在前面，这一列原来有、预设里没有的接在后面（颜色不变）。
 * 不是状态列、多选列不变
 */
export function applyPreset(t: Table, c: number, p: OptionPreset): Table {
  if (!t.meta.opts?.[c]) return t;
  const multi = t.meta.ty?.[c]?.t === "multi";
  const head = p.opts.map((o) => ({ v: cleanOptionName(o.v, multi), color: o.color })).filter((o) => o.v);
  const rest = optionEntries(t, c).filter((e) => !head.some((h) => h.v === e.v));
  const next = [...head, ...rest];
  const cur = optionEntries(t, c);
  if (next.length === cur.length && next.every((e, i) => e.v === cur[i].v && e.color === cur[i].color)) return t;
  return withOpts(t, c, next);
}

/** 把第 c 列现在的选项存成一个预设（标题等于这一列的标题） */
export function presetFromColumn(t: Table, c: number): OptionPreset {
  return { match: "eq", text: columnNames(t)[c] ?? "", opts: optionEntries(t, c) };
}
