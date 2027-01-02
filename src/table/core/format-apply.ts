/**
 * （和 gogoga-table 的 src/core/format-apply.ts 是同一份，表格插件那份由脑图同步过去）
 * 格式栏按钮的入口：清除格式走这里的 clearFormat，其余交给 format.ts 的 applyInlineFormat。
 * 单独放一个文件：清除格式要用 live-preview.ts 的 formatSpans，而 live-preview 本身引用 format.ts，放进 format.ts 会循环引用。
 */

import { applyInlineFormat, type FormatResult, type InlineFormat, tagScraps } from "./format";
import { formatSpans, type FormatSpan } from "./live-preview";

export function applyFormat(text: string, start: number, end: number, fmt: InlineFormat): FormatResult {
  if (start !== end && fmt.kind !== "clear") {
    const [s, e] = alignToSpans(text, Math.min(start, end), Math.max(start, end));
    // 选区只框住了标记符：不改（空选区在 applyInlineFormat 里表示整段）
    if (s >= e) return { text, start, end };
    [start, end] = [s, e];
  }
  const r = fmt.kind === "clear" ? clearFormat(text, start, end) : (unwrapHtml(text, start, end, fmt) ?? applyInlineFormat(text, start, end, fmt));
  // 格式本来就交错、嵌套乱了的文字，算位置可能切进标签里。会拆坏标签就不改：没反应也比改坏笔记好
  return tagScraps(r.text) > tagScraps(text) ? { text, start, end } : r;
}

const HTML_KIND: Partial<Record<InlineFormat["kind"], FormatSpan["kind"]>> = { bold: "strong", italic: "em", strike: "del", underline: "u" };

/**
 * 选中的正好是 <strong>文字</strong> 这种标签写的格式，再点一次同样的格式：去掉标签。编辑时标签藏着，
 * 不管的话会在里面再包一层 **，怎么点都取消不了。中间隔着紧贴的别的格式（<strong><u>字</u></strong>）也认。不是这种情况返回 null
 */
function unwrapHtml(text: string, start: number, end: number, fmt: InlineFormat): FormatResult | null {
  const kind = HTML_KIND[fmt.kind];
  if (!kind) return null;
  const spans = formatSpans(text);
  let [a, b] = start === end ? [0, text.length] : [start, end];
  for (let n = 0; n <= spans.length; n++) {
    const whole: FormatSpan | undefined = spans.find((x) => x.html && x.kind === kind && x.from === a && x.to === b);
    const around: FormatSpan | undefined = whole ?? spans.find((x) => x.innerFrom === a && x.innerTo === b);
    if (!around) return null;
    if (around.html && around.kind === kind) {
      const { from, to, innerFrom, innerTo } = around;
      const at = (p: number) => (p <= from ? p : p <= innerTo ? Math.max(from, p - (innerFrom - from)) : innerTo - (innerFrom - from));
      const [s, e] = start === end ? [0, text.length] : [start, end];
      return { text: text.slice(0, from) + text.slice(innerFrom, innerTo) + text.slice(to), start: at(s), end: at(e) };
    }
    [a, b] = [around.from, around.to];
  }
  return null;
}

/**
 * 清除格式（#45）：选中的文字上的加粗、斜体、删除线、下划线、高亮、文字颜色、荧光笔都去掉，和 Obsidian 右键「清除格式」一样。
 * 选中的只是一段格式中间的一截：这段格式在选区两头断开，前后没选中的字保留原来的格式。行内代码不算格式，不动。
 * 选区为空时作用于整段。返回新文字和原来那些字的新位置
 */
export function clearFormat(text: string, start: number, end: number): FormatResult {
  // ***粗斜*** 这类：解析时外层是粗体、里面剩一对单星号，清一遍还留着斜体。在同一段上反复清到不再变
  let r = clearOnce(text, start, end);
  // 选区清完变空（空选区在 clearOnce 里表示「整段」）就不再接着清，免得把选区外的格式也清掉
  for (let i = 0; i < 4 && r.text !== text && r.start < r.end; i++) {
    text = r.text;
    const next = clearOnce(text, r.start, r.end);
    if (next.text === text) break;
    r = next;
  }
  return r;
}

function clearOnce(text: string, start: number, end: number): FormatResult {
  let [s, e] = start === end ? [0, text.length] : [Math.min(start, end), Math.max(start, end)];
  const spans = formatSpans(text).filter((x) => x.kind !== "code");
  // 选区两头切在标记符中间：挪到整个标记符外面（选了半个 ** 也当整个选中）
  for (const x of spans) {
    if (s > x.from && s < x.innerFrom) s = x.from;
    if (s > x.innerTo && s < x.to) s = x.innerTo;
    if (e > x.from && e < x.innerFrom) e = x.innerFrom;
    if (e > x.innerTo && e < x.to) e = x.to;
  }
  if (s >= e) return { text, start, end };
  // 选区两边紧挨着同样多的星号（或下划线）：***粗斜*** 这种解析不准（外层当粗体、里面剩一个星号），按两边较少的数一起算进选区
  for (const ch of ["*", "_"]) {
    let a = 0;
    let b = 0;
    while (s - a - 1 >= 0 && text[s - a - 1] === ch) a++;
    while (e + b < text.length && text[e + b] === ch) b++;
    const n = Math.min(a, b);
    s -= n;
    e += n;
  }
  // 选区两头紧贴着格式的开头 / 收尾标记（编辑框里标签藏着，选的正好是里面的字）：把这些标记也算进选区，一层层往外扩。
  // 不然外层格式会被当成「选区前后还有它的字」，补出空的 <span …></span>
  for (let moved = true; moved; ) {
    moved = false;
    for (const x of spans) {
      if (x.innerFrom === s && x.from < s && x.innerTo <= e) {
        s = x.from;
        moved = true;
      }
      if (x.innerTo === e && x.to > e && x.innerFrom >= s) {
        e = x.to;
        moved = true;
      }
    }
  }
  // 和选中的字有交集的格式。选区前面还有它的字：原来的开头标记留着，在选区开头补一个收尾；
  // 选区后面还有它的字：原来的收尾留着，在选区结尾补一个开头。别的开头 / 收尾标记都删掉
  const hit = spans.filter((x) => s < x.innerTo && e > x.innerFrom);
  if (!hit.length) return { text, start, end };
  const closeAtS: FormatSpan[] = [];
  const openAtE: FormatSpan[] = [];
  const del: [number, number][] = [];
  for (const x of hit) {
    if (x.innerFrom < s) closeAtS.push(x);
    else del.push([x.from, x.innerFrom]);
    if (x.innerTo > e) openAtE.push(x);
    else del.push([x.innerTo, x.to]);
  }
  // 在选区开头补收尾：先收里层再收外层；选区结尾补开头：先开外层再开里层
  closeAtS.sort((a, b) => b.from - a.from);
  openAtE.sort((a, b) => a.from - b.from);
  const closers = closeAtS.map((x) => text.slice(x.innerTo, x.to)).join("");
  const openers = openAtE.map((x) => text.slice(x.from, x.innerFrom)).join("");
  const gone = (i: number) => del.some(([a, b]) => i >= a && i < b);
  let out = "";
  let ns = -1;
  let ne = -1;
  for (let i = 0; i <= text.length; i++) {
    if (i === s) {
      out += closers;
      ns = out.length;
    }
    if (i === e) {
      ne = out.length;
      out += openers;
    }
    if (i < text.length && !gone(i)) out += text[i];
  }
  return { text: out, start: ns, end: ne };
}

/**
 * 选区和已有格式（==高亮==、**粗体**、~~删除线~~、<u>、颜色……）的结构对齐，加上的格式不会和它们交错（群友 zhiqiang 2026-12-13）：
 * ① 编辑框里标记符藏着，选到一段格式最前或最后的字时很容易连看不见的 == / <u> 一起选上，照着包就成了 <u>==字</u>…==：
 *    选区的一头落在某段格式的标记符上、另一头在这段里面，就退到标记符里面；
 * ② 选区只盖住某段格式的一半（从一段下划线中间选到另一段下划线中间再上色）：扩到整段，和颜色标签原来的做法一样
 */
export function alignToSpans(text: string, s: number, e: number): [number, number] {
  const spans = formatSpans(text);
  // 只选了标记符（标签）里的字：不动，交给后面原来的处理（挪出标签后是空选区，什么都不改）
  if (spans.some((p) => (s >= p.from && e <= p.innerFrom) || (s >= p.innerTo && e <= p.to))) return [s, e];
  for (const p of spans) {
    // 正好选中整段（两头都在外侧的标记上）：是有意选整段，不往里退
    if (s === p.from && e === p.to) continue;
    if (s >= p.from && s <= p.innerFrom && e > p.innerFrom && e <= p.to) s = p.innerFrom;
    if (e <= p.to && e >= p.innerTo && s < p.innerTo && s >= p.from) e = p.innerTo;
  }
  if (s >= e) return [s, e];
  for (let changed = true, n = 0; changed && n < 20; n++) {
    changed = false;
    for (const p of spans) {
      const whole = s <= p.from && e >= p.to;
      const inside = s >= p.innerFrom && e <= p.innerTo;
      const apart = e <= p.from || s >= p.to;
      if (!whole && !inside && !apart) {
        s = Math.min(s, p.from);
        e = Math.max(e, p.to);
        changed = true;
      }
    }
  }
  return [s, e];
}
