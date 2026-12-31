/**
 * 列类型用到的文字处理：数字格式、日期、进度、多选标签。只管一格里的文字，不碰整张表（整表的在 ops.ts）。
 * 原则：格子里写的都是看得懂的文字；整理格式时不丢信息（小数位比设定的多就留着）
 */
import type { ColType } from "./table";

export type NumFmt = Extract<ColType, { t: "num" }>;

// ---------- 数字 ----------

const DOUBLE_MARKS = ["**", "__", "==", "~~"] as const;
const SINGLE_MARKS = ["*", "_", "`"] as const;
const NUM_RE = /^([+-])?([¥$€£])?([+-])?(\d[\d,]*(?:\.\d+)?|\.\d+)(%)?$/;

function onlyChar(s: string, ch: string): boolean {
  for (let i = 0; i < s.length; i++) if (s[i] !== ch) return false;
  return true;
}

function countEdge(s: string, ch: string, fromEnd: boolean): number {
  let n = 0;
  if (fromEnd) while (n < s.length && s[s.length - 1 - n] === ch) n++;
  else while (n < s.length && s[n] === ch) n++;
  return n;
}

/** 单字符 * / _ 内部出现奇数个连续符号且像提前闭合（如 *a* *b*、_a_ _b_）时不剥外层 */
function hasEarlySingleClose(mid: string, ch: "*" | "_"): boolean {
  let i = 0;
  while (i < mid.length) {
    if (mid[i] !== ch) {
      i++;
      continue;
    }
    let j = i;
    while (j < mid.length && mid[j] === ch) j++;
    const len = j - i;
    const prev = i > 0 ? mid[i - 1] : "";
    const next = j < mid.length ? mid[j] : "";
    if (len % 2 === 1 && prev && !/\s/.test(prev) && (ch !== "_" || !next || !/\w/.test(next))) return true;
    i = j;
  }
  return false;
}

function peelOneOuterMark(s: string): { mark: string; inner: string } | null {
  for (const m of DOUBLE_MARKS) {
    if (s.length > m.length * 2 && s.startsWith(m) && s.endsWith(m)) {
      const mid = s.slice(m.length, -m.length);
      if (mid.trim().length > 0 && !mid.includes(m) && ((m !== "**" && m !== "__") || !onlyChar(mid, m[0]))) {
        return { mark: m, inner: mid };
      }
    }
  }
  for (const ch of SINGLE_MARKS) {
    if (s.length > 2 && s.startsWith(ch) && s.endsWith(ch)) {
      const mid = s.slice(1, -1);
      if (mid.trim().length === 0) continue;
      if (ch === "`") {
        if (!mid.includes("`")) return { mark: ch, inner: mid };
        continue;
      }
      if (countEdge(s, ch, false) % 2 === 1 && countEdge(s, ch, true) % 2 === 1 && !onlyChar(mid, ch) && !hasEarlySingleClose(mid, ch)) {
        return { mark: ch, inner: mid };
      }
    }
  }
  return null;
}

/** 剥掉最外层成对嵌套的行内 Markdown 标记（从外到内返回 marks 和去掉标记后的 inner） */
export function splitOuterMarks(text: string): { marks: string[]; inner: string } {
  const marks: string[] = [];
  let inner = text.trim();
  for (let i = 0; i < 12; i++) {
    const p = peelOneOuterMark(inner);
    if (!p) break;
    marks.push(p.mark);
    inner = p.inner;
  }
  return { marks, inner };
}

/** 按从外到内的顺序把行内格式标记包回文字外侧；结果为空时不生成裸标记 */
export function wrapOuterMarks(marks: readonly string[], text: string): string {
  if (!text.trim() || !marks.length) return text;
  let out = text;
  for (let i = marks.length - 1; i >= 0; i--) out = marks[i] + out + marks[i];
  return out;
}

/** 整格文字外层是否包了某种行内标记（支持多层嵌套） */
export function hasOuterMark(text: string, mark: string): boolean {
  return splitOuterMarks(text).marks.includes(mark);
}

/**
 * 去掉文字里成对的某种标记（`**A** 和 **B**` → `A 和 B`）：整格要加这种标记时先去掉里面的，不然两层记号挨在一起就乱了。
 * 转义的、行内代码和链接目标里的不算；不成对的留着
 */
function stripInnerMark(text: string, mark: string): string {
  const ch = mark[0];
  const at: { i: number; open: boolean; close: boolean }[] = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === "\\") {
      i += 2;
      continue;
    }
    if (text[i] === "`" && ch !== "`") {
      const ticks = /^`+/.exec(text.slice(i))![0];
      const end = text.indexOf(ticks, i + ticks.length);
      i = end < 0 ? i + ticks.length : end + ticks.length;
      continue;
    }
    // 双链、链接的地址里的字符不是格式
    const link = text[i] === "[" ? /^\[\[[^\]\n]*\]\]/.exec(text.slice(i)) : text[i] === "]" ? /^\]\([^)\n]*\)/.exec(text.slice(i)) : null;
    if (link) {
      i += link[0].length;
      continue;
    }
    if (text[i] !== ch) {
      i++;
      continue;
    }
    let e = i;
    while (e < text.length && text[e] === ch) e++;
    const len = e - i;
    // *** 是粗体加斜体：找粗体取两个，找斜体取一个
    if (mark.length === 1 ? len % 2 === 1 : len >= 2) {
      at.push({ i, open: e < text.length && !/\s/.test(text[e]), close: i > 0 && !/\s/.test(text[i - 1]) });
    }
    i = e;
  }
  const cut: number[] = [];
  let from: number | null = null;
  for (const d of at) {
    if (from !== null && d.close) {
      cut.push(from, d.i);
      from = null;
    } else if (d.open) from = d.i;
  }
  let out = text;
  for (const x of cut.reverse()) out = out.slice(0, x) + out.slice(x + mark.length);
  return out;
}

/**
 * 开关整格文字外层的某种行内标记（开启幂等，关闭只去掉该标记并保留其他嵌套标记）。
 * 开启时里面已经有的同一种标记先去掉；加上以后认不出来的（格子里有不成对的记号）不加，免得越按越多
 */
export function toggleOuterMark(text: string, mark: string, on: boolean): string {
  const { marks, inner } = splitOuterMarks(text);
  if (!inner) return text;
  if (!on) return wrapOuterMarks(marks.filter((m) => m !== mark), inner);
  if (marks.includes(mark)) return wrapOuterMarks(marks, inner);
  const out = wrapOuterMarks([mark, ...marks], stripInnerMark(inner, mark));
  return hasOuterMark(out, mark) ? out : text;
}

/** 读一格里的数：去掉千分位、货币符号；pct 是带百分号。shown 是写出来的那个数（12% 是 12），places 是它的小数位 */
export function readNumber(text: string): { shown: number; places: number; pct: boolean; wrap: string } | null {
  const { marks, inner } = splitOuterMarks(text);
  const wrap = marks.join("");
  const s = inner.replace(/[\s，]/g, "");
  const m = NUM_RE.exec(s);
  if (!m || (m[1] && m[3])) return null;
  const digits = m[4].replace(/,/g, "");
  if (!/^\d*\.?\d+$/.test(digits)) return null;
  const neg = (m[1] ?? m[3]) === "-";
  const i = digits.indexOf(".");
  return { shown: (neg ? -1 : 1) * Number(digits), places: i < 0 ? 0 : digits.length - i - 1, pct: !!m[5], wrap };
}

/** 三位一个逗号 */
function group(int: string): string {
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * 按数字格式写一个数。v 是真正的值（百分比列里 0.12 写成 12%）；places 是小数位，null 是自动（最多两位、去掉末尾的 0）
 */
export function formatNumber(v: number, f: NumFmt, places: number | null): string {
  if (!Number.isFinite(v)) return "";
  const shown = f.p ? v * 100 : v;
  return writeShown(shown, f, places);
}

function writeShown(shown: number, f: NumFmt, places: number | null): string {
  let body: string;
  if (places === null) {
    const r = Math.round(Math.abs(shown) * 100) / 100;
    body = Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  } else body = Math.abs(shown).toFixed(places);
  // 很大的数 toFixed 会写成 1e+21：不整理
  if (/e/i.test(body)) return String(shown);
  const neg = shown < 0 && !/^0(\.0+)?$/.test(body);
  const [int, dec] = body.split(".");
  const num = (f.g ? group(int) : int) + (dec !== undefined ? "." + dec : "");
  return (neg ? "-" : "") + (f.u ?? "") + num + (f.p ? "%" : "");
}

/**
 * 改小数位时：把小数末尾多出来的 0 去掉（最多去到 keep 位）。以前补到 3 位的 1.500 改成 1 位时变回 1.5；
 * 不是 0 的位不动（不四舍五入丢掉）。不是数的原样返回
 */
export function trimZeros(text: string, keep: number): string {
  if (!readNumber(text)) return text;
  return text.replace(/\.(\d+)(?!.*\d)/, (_all, dec: string) => {
    let d = dec;
    while (d.length > keep && d.endsWith("0")) d = d.slice(0, -1);
    return d ? "." + d : "";
  });
}

/**
 * 数字列里提交的一格：是数就按列的格式重写，不是数（空的、文字）原样返回。
 * 百分比列里打 12 就是 12%（和 Excel 一样）；不是百分比的列里写 12% 换成 0.12。
 * 小数位：设了就补到这么多位，但打的位数更多时留着（不四舍五入丢掉）
 */
export function reformatNumber(text: string, f: NumFmt): string {
  const { marks } = splitOuterMarks(text);
  const n = readNumber(text);
  if (!n) return text;
  let shown = n.shown;
  let places = n.places;
  if (!f.p && n.pct) {
    shown = n.shown / 100;
    places += 2;
    // 0.120 这种末尾的 0 是换算出来的，去掉
    const s = shown.toFixed(places).replace(/0+$/, "");
    places = s.includes(".") ? s.length - s.indexOf(".") - 1 : 0;
  }
  const d = f.d === undefined ? places : Math.max(f.d, places);
  return wrapOuterMarks(marks, writeShown(shown, f, d));
}

// ---------- 日期 ----------

export interface Ymd {
  y: number;
  m: number;
  d: number;
}

/** 合法的日子（2 月 30 日不算） */
export function validYmd(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || y < 1000 || y > 9999) return false;
  const back = new Date(Date.UTC(y, m - 1, d));
  return back.getUTCMonth() === m - 1 && back.getUTCDate() === d;
}

const DATE_RE = /(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?/;
const ONLY_DATE_RE = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/;
const LINK_RE = /^\[\[([^\]|#^]+)(?:[|#^][^\]]*)?\]\]$/;

/**
 * 格子里的日期：找 2026-11-17、2026/11/17、2026年11月17日；[[日记]] 链接按 parseNote（日记插件的格式）读。
 * 读不出来返回 null
 */
export function readDate(text: string, parseNote?: (name: string) => Ymd | null): Ymd | null {
  const s = text.trim();
  const link = LINK_RE.exec(s);
  if (link && parseNote) {
    const name = link[1].split("/").pop() ?? link[1];
    const p = parseNote(name);
    if (p) return p;
  }
  const m = DATE_RE.exec(s);
  if (!m) return null;
  const v = { y: +m[1], m: +m[2], d: +m[3] };
  return validYmd(v.y, v.m, v.d) ? v : null;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (v: Ymd) => `${v.y}-${pad(v.m)}-${pad(v.d)}`;

/** 按日期列的写法写一个日子；link 要日记的名字（noteName），不给就用 2026-11-17 */
export function writeDate(v: Ymd, f: "slash" | "link" | undefined, noteName?: (v: Ymd) => string): string {
  if (f === "slash") return `${v.y}/${pad(v.m)}/${pad(v.d)}`;
  if (f === "link") return `[[${noteName ? noteName(v) : isoDate(v)}]]`;
  return isoDate(v);
}

/**
 * 日期列里提交的一格：整格就是一个日期（2026-1-5、2026/01/05）时按列的写法统一（补零、换分隔符）；
 * 带别的字、链接、读不出的原样返回。写成链接的列不改（链接要按日记的格式，只有日历选的时候写）
 */
export function reformatDate(text: string, f: "slash" | "link" | undefined): string {
  if (f === "link") return text;
  const m = ONLY_DATE_RE.exec(text.trim());
  if (!m || !validYmd(+m[1], +m[2], +m[3])) return text;
  return writeDate({ y: +m[1], m: +m[2], d: +m[3] }, f);
}

const RELATIVE_DAYS: Record<string, number> = { 前天: -2, 昨天: -1, 今天: 0, 明天: 1, 后天: 2, yesterday: -1, today: 0, tomorrow: 1 };

/**
 * 手打进日期列的一整格，尽量读成一个日子（设置里「自动识别日期写法」开着时，提交那一格用）：
 * 2026-1-5、2026/1/5、2026.1.5、2026年1月5日（号）、20260105；没写年的 1/5、11-17、1月5日 算今年；
 * 今天、明天、昨天、后天、前天（today / tomorrow / yesterday）按 today 算。
 * 带别的字、日子不存在（2 月 30 日）、两位数的年份（26-1-5，分不清年月日的顺序）读不出，返回 null
 */
export function parseLooseDate(text: string, today: Ymd): Ymd | null {
  const s = text.trim().toLowerCase();
  if (s in RELATIVE_DAYS) {
    const d = new Date(Date.UTC(today.y, today.m - 1, today.d + RELATIVE_DAYS[s]));
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
  }
  let m = /^(\d{4})\s*(?:[-/.]\s*(\d{1,2})\s*[-/.]|年\s*(\d{1,2})\s*月)\s*(\d{1,2})\s*(?:日|号)?$/.exec(s);
  let v: Ymd | null = m ? { y: +m[1], m: +(m[2] ?? m[3]), d: +m[4] } : null;
  if (!v && (m = /^(\d{4})(\d{2})(\d{2})$/.exec(s))) v = { y: +m[1], m: +m[2], d: +m[3] };
  if (!v && (m = /^(\d{1,2})\s*(?:[-/.]|月)\s*(\d{1,2})\s*(?:日|号)?$/.exec(s))) v = { y: today.y, m: +m[1], d: +m[2] };
  return v && validYmd(v.y, v.m, v.d) ? v : null;
}

// ---------- 进度 ----------

/**
 * 进度：60% → 0.6，3/5 → 0.6，0.6（带小数点、不超过 1）→ 0.6，别的数按百分数（60 → 0.6）。
 * 超出 0～1 的照样返回（画的时候截住）；读不出返回 null
 */
export function readProgress(text: string): number | null {
  const s = text.trim().replace(/\s/g, "");
  const frac = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(s);
  if (frac) return +frac[2] > 0 ? +frac[1] / +frac[2] : null;
  const n = readNumber(s);
  if (!n || n.wrap) return null;
  if (n.pct) return n.shown / 100;
  if (n.places > 0 && Math.abs(n.shown) <= 1) return n.shown;
  return n.shown / 100;
}

// ---------- 多选标签 ----------

const TAG_SEP = /[,，、]/;

/** 多选格子里的标签：按逗号、顿号分开，去掉空的、重复的 */
export function splitTags(text: string): string[] {
  const out: string[] = [];
  for (const x of text.split(TAG_SEP)) {
    const v = x.trim();
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
}

/** 多选格子统一写成「甲, 乙」 */
export function joinTags(tags: readonly string[]): string {
  return tags.join(", ");
}
