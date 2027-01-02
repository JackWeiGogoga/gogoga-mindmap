/**
 * 节点标签的行内 Markdown 渲染：粗体、斜体、行内代码、删除线、高亮、
 * wiki 链接、普通链接、任务复选框、局部颜色。粗体、斜体、删除线、高亮和颜色里面可以再套格式；
 * 输出全部用 DOM API 构造，不拼 HTML。
 */

import { highlightColor, safeColor, safeStyle } from "./format";
import { t } from "./i18n";
import { HTML_FORMAT_GROUP, HTML_FORMAT_KIND, HTML_FORMAT_TAGS, TOKEN_RE } from "./tokens";
import { formatSpans } from "./live-preview";
import { linkDestination, linkableLabel, parseWikilink, wikilinkLabelable } from "./paste-link";

export { TOKEN_RE };

export interface InlineOptions {
  onLink?: (href: string, internal: boolean, ev: MouseEvent) => void;
  /** 鼠标悬停在内部链接上（Obsidian 用来弹页面预览） */
  onHover?: (href: string, ev: MouseEvent, el: HTMLElement) => void;
  /** 渲染 $…$ 公式，返回 null 则退回显示原文 */
  renderMath?: (tex: string) => HTMLElement | null;
  /** 把 ![[图片]] 或 ![alt](url) 解析成可用的 src，返回 null 则只显示文字 */
  resolveImage?: (link: string) => string | null;
  /** 图片加载完成（尺寸变了，需要重新布局） */
  onImageLoad?: () => void;
  /**
   * PDF 截区 `![[文件.pdf#page=…&rect=…]]`：交给宿主渲染（PDF++ 画出裁切后的图），画好的图片交回 onImage。
   * 宿主画不了（没装 PDF++）返回 false，退回成指向那一页的链接
   */
  renderPdfCrop?: (link: string, el: HTMLElement, onImage: (img: HTMLImageElement) => void) => boolean;
  /** 点了 #标签 */
  onTag?: (tag: string, ev: MouseEvent) => void;
  /** 点了任务复选框 */
  onTaskToggle?: (ev: MouseEvent) => void;
  /**
   * 取回这个节点上已经建好的 iframe。iframe 一旦从 DOM 里摘下来再插回去就会重新加载，
   * 所以视频这类内容必须复用同一个元素，不能每次重渲染都新建。
   */
  reuseFrame?: (src: string) => HTMLElement | null;
  /**
   * 节点里的 `![[另一张脑图]]`：宿主认出是脑图（或 .xmind）就返回一个只读预览框，不是返回 null，照常当图片 / 文字处理
   */
  mapPreview?: (link: string, param: string | undefined) => HTMLElement | null;
}

/** 默认的答案标记：背诵模式下带它的节点连同子树整个遮住，点一下揭开；截图题、文字题都能用 */
export const ANSWER_MARKER = "🙈";
/** 现在用的答案标记（设置里可以换）；🙈 不管换没换都一直认，旧笔记不失效 */
let answerMarker = ANSWER_MARKER;
export function currentAnswerMarker(): string {
  return answerMarker;
}
/** 「加粗也遮」（设置里开，B 站重返seven 的建议）：背诵模式遮加粗、复习时加粗也出填空卡 */
let reciteBold = false;
export function setReciteBold(on: boolean): void {
  reciteBold = on;
}
export function isReciteBold(): boolean {
  return reciteBold;
}
/** 背诵时要遮的行内元素：==高亮==（mark），开了「加粗也遮」再加上加粗 */
export function clozeSelector(): string {
  return reciteBold ? "mark, strong, b" : "mark";
}
/** 是不是答案标记（现在用的，或者默认的 🙈） */
export function isAnswerMarker(m: string): boolean {
  return m === answerMarker || m === ANSWER_MARKER;
}
/** 半角符号做的标记（「::」这种）：只许这几个字符、2～3 个，而且后面要空一格才算，免得把正文开头当成标记 */
const ASCII_MARKER_RE = /^[:;?!@%&^]{2,3}$/;
function isAsciiMarker(m: string): boolean {
  return ASCII_MARKER_RE.test(m);
}

/**
 * 设置里填的答案标记：一个 emoji / 非 ASCII 符号，或者 2～3 个半角符号（「::」「??」）。
 * 填的不合格（空、字母、太长）返回 null，用默认的 🙈
 */
export function parseAnswerMarker(input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  if (isAsciiMarker(v)) return v;
  const parsed = parseCustomMarkers(v);
  return parsed.length === 1 && parsed[0] === v ? v : null;
}
/** 可加在节点开头的标记（emoji，存在文字里，任何地方都能显示） */
/** name 是界面上的分组名，用 getter 在用到时才查字典；emoji 本身是数据，不翻译 */
export const MARKER_GROUPS: { readonly name: string; emojis: string[]; exclusive: boolean }[] = [
  { get name() { return t("marker.priority"); }, emojis: ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣"], exclusive: true },
  { get name() { return t("marker.progress"); }, emojis: ["⏳", "✅", "❌"], exclusive: true },
  { get name() { return t("marker.flags"); }, emojis: ["🚩", "🟧", "🟨", "🟩", "🟦", "🟪"], exclusive: false },
  { get name() { return t("marker.symbols"); }, emojis: ["⭐", "❗", "❓", "💡", "⚠️", "🔥", "❤️", "📌"], exclusive: false },
  { get name() { return t("marker.recite"); }, emojis: [ANSWER_MARKER], exclusive: false },
];
const BUILTIN_GROUPS = MARKER_GROUPS.length;
const RECITE_GROUP = BUILTIN_GROUPS - 1;
let ALL_MARKERS = MARKER_GROUPS.flatMap((g) => g.emojis);

/** 认得出的标记：面板里的，加上换了答案标记后仍然要认的 🙈 */
function rebuildMarkers(): void {
  ALL_MARKERS = MARKER_GROUPS.flatMap((g) => g.emojis);
  if (!ALL_MARKERS.includes(ANSWER_MARKER)) ALL_MARKERS.push(ANSWER_MARKER);
}

/** 换答案标记：标记面板「背诵」一组显示新的；null 恢复 🙈 */
export function setAnswerMarker(marker: string | null): void {
  answerMarker = marker ?? ANSWER_MARKER;
  MARKER_GROUPS[RECITE_GROUP].emojis = [answerMarker];
  // 自定义组里有和它一样的，去掉（不然一个标记出现在两组）
  for (const g of MARKER_GROUPS.slice(BUILTIN_GROUPS)) g.emojis = g.emojis.filter((e) => e !== answerMarker);
  rebuildMarkers();
}

/**
 * 设置里填的自定义标记：一个字形一个标记，只认 emoji 和非 ASCII 的符号。
 * 字母、数字、ASCII 符号不行：它们出现在节点开头再正常不过（「A 方案」「# 标题」），会被误当成标记
 */
export function parseCustomMarkers(input: string): string[] {
  // Intl.Segmenter 不在这里的 TS lib 里，Electron 有；万一没有就按空白切
  type Seg = { segment(s: string): Iterable<{ segment: string }> };
  const Segmenter = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => Seg }).Segmenter;
  const parts = Segmenter ? [...new Segmenter(undefined, { granularity: "grapheme" }).segment(input)].map((x) => x.segment) : input.split(/\s+/);
  const out: string[] = [];
  for (const segment of parts) {
    if (/^[\s,，、]+$/.test(segment)) continue;
    const emoji = /\p{Extended_Pictographic}|\u20e3/u.test(segment);
    const symbol = /^[\p{S}\p{P}]+$/u.test(segment) && ![...segment].some((ch) => ch.charCodeAt(0) < 0x80);
    if ((emoji || symbol) && !out.includes(segment)) out.push(segment);
  }
  return out;
}

/** 换掉自定义那一组（和内置重复的跳过）；空列表就是没有自定义组 */
export function setCustomMarkers(emojis: string[], exclusive: boolean): void {
  MARKER_GROUPS.splice(BUILTIN_GROUPS);
  const builtin = new Set(MARKER_GROUPS.flatMap((g) => g.emojis));
  const list = emojis.filter((e) => !builtin.has(e));
  if (list.length) MARKER_GROUPS.push({ get name() { return t("marker.custom"); }, emojis: list, exclusive });
  rebuildMarkers();
}

/** 标签开头连续的标记 emoji 与其余文字 */
export function splitMarkers(text: string): { markers: string[]; rest: string } {
  const markers: string[] = [];
  // 任务框写在最前面（「[ ] ⭐ 事项」，Obsidian 认得出是任务，#46）：先跳过它找标记，任务框留在 rest 开头。
  // 老写法「⭐ [ ] 事项」照样认：两种写法拆出来一样
  const lead = TASK_LEAD.exec(text);
  let rest = lead ? text.slice(lead[0].length) : text;
  for (;;) {
    // 半角符号的标记后面必须是空白或结尾（「::答案」不算，「:: 答案」才算）
    const hit = ALL_MARKERS.find((m) => rest.startsWith(m) && (!isAsciiMarker(m) || /^(\s|$)/.test(rest.slice(m.length))));
    if (!hit) break;
    markers.push(hit);
    rest = rest.slice(hit.length).replace(/^\s+/, "");
  }
  if (lead) rest = markers.length ? lead[0] + rest : text;
  return { markers, rest };
}

/** 开头的任务框（和 TASK_RE 一样，放在这里是因为 splitMarkers 先用到） */
const TASK_LEAD = /^\[( |x|X)\]\s+/;

/** 标记和后面的文字拼回去：后面以任务框开头时任务框放最前面（「[ ] ⭐ 事项」），Obsidian 才认得出是任务（#46） */
export function joinMarkers(markers: readonly string[], rest: string): string {
  const task = markers.length ? TASK_LEAD.exec(rest) : null;
  if (task) return [task[0].trimEnd(), ...markers, rest.slice(task[0].length)].filter(Boolean).join(" ");
  return [...markers, rest].filter(Boolean).join(" ");
}

/** 切换一个标记：同组互斥的会替换，已有的会移除 */
export function toggleMarker(text: string, emoji: string): string {
  const { markers, rest } = splitMarkers(text);
  const group = MARKER_GROUPS.find((g) => g.emojis.includes(emoji));
  let next: string[];
  // 答案标记新旧算一个：节点上是 🙈、点面板里换过的标记，是去掉而不是再加一个
  if (isAnswerMarker(emoji) && markers.some(isAnswerMarker)) next = markers.filter((m) => !isAnswerMarker(m));
  else if (markers.includes(emoji)) next = markers.filter((m) => m !== emoji);
  else if (group?.exclusive) next = [...markers.filter((m) => !group.emojis.includes(m)), emoji];
  else next = [...markers, emoji];
  // 组内顺序固定：优先级、进度、旗帜、符号
  next.sort((a, b) => ALL_MARKERS.indexOf(a) - ALL_MARKERS.indexOf(b));
  return joinMarkers(next, rest);
}

/** 节点开头有没有答案标记 */
export function isAnswer(text: string): boolean {
  return splitMarkers(text).markers.some(isAnswerMarker);
}

const TASK_RE = /^\[( |x|X)\]\s+/;

/**
 * 切换任务复选框。check（点节点上的复选框）：[ ] ⇄ [x]，没有就加 [ ]；
 * add-remove（菜单「任务复选框」）：有就去掉，没有就加 [ ]。
 * 新加的任务框放在最前面、标记之前（「[ ] ⭐ 事项」）：放在标记后面 Obsidian 就不当它是任务了（#46）。
 * 已经有的（包括老写法「⭐ [ ] 事项」）在原地切换、去掉，不挪位置
 */
export function toggleTask(text: string, mode: "check" | "add-remove" = "check"): string {
  const flip = (box: string) => (box === " " ? "[x]" : "[ ]");
  const lead = TASK_RE.exec(text);
  if (lead) {
    const after = text.slice(lead[0].length);
    return mode === "add-remove" ? after : `${flip(lead[1])} ${after}`;
  }
  const { markers, rest } = splitMarkers(text);
  const m = TASK_RE.exec(rest);
  if (!m) return `[ ] ${text}`;
  const body = rest.slice(m[0].length);
  if (mode === "add-remove") {
    // 老写法「⭐ [ ] 🌟事项」是 0.88 及以前从「⭐🌟事项」加出来的：任务框两边的空格都是当时插的。
    // 去掉时后面紧跟 emoji、符号就贴回标记（「⭐🌟事项」），跟着文字照旧空一格（「🙈 [ ] 事项」→「🙈 事项」，#46）
    const glue = /^[\p{Extended_Pictographic}\p{Emoji_Presentation}]/u.test(body);
    return markers.join(" ") + (glue ? "" : " ") + body;
  }
  return [...markers, `${flip(m[1])} ${body}`].join(" ");
}

/** 节点是不是一个选择题选项：[x] 是正确选项，[ ] 是错误选项，不是选项返回 null */
export function taskState(text: string): "done" | "todo" | null {
  const m = TASK_RE.exec(splitMarkers(text).rest);
  return m ? (m[1] === " " ? "todo" : "done") : null;
}

/**
 * 命令「添加任务」「移除任务」「标记任务为完成 / 未完成」：传进选中的每个节点的文字，返回改好的。
 * 添加只管还不是任务的（已经勾上的不动）；移除只管是任务的；
 * 完成只管是任务的：还有没完成的就都勾上，全完成了就都取消（和点复选框一样能点回来）
 */
export function applyTask(texts: string[], op: "add" | "remove" | "done"): string[] {
  const states = texts.map(taskState);
  const target = states.includes("todo") ? "todo" : "done";
  return texts.map((text, i) => {
    const st = states[i];
    if (op === "add") return st ? text : toggleTask(text, "add-remove");
    if (op === "remove") return st ? toggleTask(text, "add-remove") : text;
    return st === target ? toggleTask(text) : text;
  });
}

const WIKILINK_ONLY = /^\s*\[\[([^\]|]+)(?:\|([^\]]+))?\]\]\s*$/;

/** 节点里当格式认的 HTML 标签名，拼正则用；<strong>、<b> 这些只认不带属性的（和 TOKEN_RE 一致） */
const TAG_NAMES = `span|mark|font|u|sup|sub|(?:${HTML_FORMAT_TAGS.join("|")})(?=>)`;

/** 格式记号：颜色、荧光笔、下划线的标签，换行，加粗、斜体、高亮、删除线的符号 */
const MARKUP_RE = new RegExp(String.raw`(</?(?:${TAG_NAMES})\b[^>]*>|<br\s*/?>|\*\*|\*|==(?:🔴|🟠|🟡|🟢|🔵|🟣)?|~~)`, "u");
const WIKILINK_G = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
/** Markdown 链接 [文字](地址)：文字里可以有转义的方括号 */
const MDLINK_G = /\[((?:\\.|[^\]\\])+)\]\(([^)\s]+)\)/g;

/** [文字](笔记.md) 或 [文字](笔记.md#^id) 的地址 → 笔记名+子路径（只去掉 # 前的 .md，还原 %20/%28/%29 转义） */
export function noteHref(href: string): string {
  let h = href.replace(/^<|>$/g, "");
  try {
    h = decodeURI(h);
  } catch {
    // 不是合法的转义：原样
  }
  h = h.replace(/%28/gi, "(").replace(/%29/gi, ")");
  const hash = h.indexOf("#");
  if (hash < 0) return h.replace(/\.md$/i, "");
  return h.slice(0, hash).replace(/\.md$/i, "") + h.slice(hash);
}

const isUrl = (href: string) => /^[a-z][\w+.-]*:/i.test(href);

/**
 * 标签整个就是一个笔记链接时，返回目标与别名。带格式的节点做成链接后，是好几段指向同一篇的链接
 * （[[笔记|前面]][<span style="color:…">红字</span>](笔记.md)），去掉格式记号后只剩这些链接的也算
 */
export function wikilinkOf(text: string): { target: string; alias?: string } | null {
  const m = WIKILINK_ONLY.exec(text);
  if (m) return { target: m[1].trim(), alias: m[2]?.trim() };
  // Markdown 写的笔记链接先换成 [[笔记]]，再按段检查
  const t = text.replace(MDLINK_G, (all, _label: string, href: string) => (isUrl(href) ? all : `[[${noteHref(href)}]]`));
  const parts = t.split(MARKUP_RE).filter((p, i) => i % 2 === 0 && p.trim());
  if (!parts.length) return null;
  let target: string | null = null;
  for (const p of parts) {
    // 这一段只能是挨着的几个链接，中间不能有别的字
    if (p.replace(WIKILINK_G, "").trim()) return null;
    for (const one of p.matchAll(WIKILINK_G)) {
      const tg = one[1].trim();
      if (target !== null && tg !== target) return null;
      target = tg;
    }
  }
  return target ? { target } : null;
}

function encodeHref(s: string): string {
  return s.replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
}

/** 笔记名（或带 #subpath 的目标、URL）写进 Markdown 链接的地址：只对非空 path 补 .md，URL 不补 .md */
export function mdHref(target: string): string {
  if (isUrl(target)) return encodeHref(target);
  const hash = target.indexOf("#");
  const path = hash < 0 ? target : target.slice(0, hash);
  const sub = hash < 0 ? "" : target.slice(hash);
  const base = path ? (/\.md$/i.test(path) ? path : `${path}.md`) : "";
  return encodeHref(base + sub);
}
const escLabel = (s: string) => s.replace(/[[\]]/g, (c) => `\\${c}`);

/** 一段不含 HTML 标签的文字做成链接：格式符号之间的每段字各自 [[笔记|字]]（或 [字](url)），已经带链接的那段不动 */
function linkPlain(text: string, target: string): string {
  const url = isUrl(target);
  const href = url ? mdHref(target) : "";
  return text
    .split(MARKUP_RE)
    .map((p, i) => {
      if (i % 2 === 1 || !p.trim() || /\[\[|\]\(/.test(p)) return p;
      const lead = /^\s*/.exec(p)![0];
      const tail = /\s*$/.exec(p)![0];
      const body = p.trim();
      if (url) return `${lead}[${escLabel(body)}](${href})${tail}`;
      return `${lead}${body === target ? `[[${target}]]` : `[[${target}|${body}]]`}${tail}`;
    })
    .join("");
}

const HTML_TAG = new RegExp(String.raw`<(${TAG_NAMES})\b[^>]*>|</(${TAG_NAMES})>`, "gi");

const EMPTY_TAG = new RegExp(String.raw`<(${TAG_NAMES})\b[^>]*></\1>`, "gi");
const HAS_TAG = new RegExp(String.raw`<(?:${TAG_NAMES})\b`, "i");
const CODE_OR_TAG = new RegExp(String.raw`(\x60[^\x60]+\x60)|</?(?:${TAG_NAMES})\b[^>]*>`, "gi");

/**
 * 把一段文字做成指向 target 的链接，保留格式：
 * - 包在颜色、荧光笔、下划线这些 HTML 标签里的部分，写成 [<span …>文字</span>](笔记.md)：Obsidian 的实时预览不解析标签里面的
 *   [[链接]]，会原样露出方括号；Markdown 链接的文字里放标签，阅读视图、实时预览、脑图里都显示成带颜色的链接
 * - 其余部分写成 [[笔记|文字]]，加粗这些符号留在链接外面
 * 没有格式时就是 [[笔记|文字]]（文字和笔记同名时 [[笔记]]）
 */
export function linkWholeText(text: string, target: string): string {
  let out = "";
  let last = 0;
  let depth = 0;
  let segStart = -1;
  for (const m of text.matchAll(HTML_TAG)) {
    const i = m.index ?? 0;
    if (m[1]) {
      if (depth === 0) {
        out += linkPlain(text.slice(last, i), target);
        segStart = i;
      }
      depth++;
    } else if (depth > 0) {
      depth--;
      if (depth === 0) {
        const end = i + m[0].length;
        const seg = text.slice(segStart, end);
        out += /\[\[|\]\(/.test(seg) ? seg : `[${escLabel(seg)}](${mdHref(target)})`;
        last = end;
      }
    }
  }
  // 没配对的标签：剩下的原样当普通文字处理
  out += depth > 0 ? text.slice(segStart) : linkPlain(text.slice(last), target);
  return out;
}

/**
 * 把 text 里 [from, to) 这段字做成链接（编辑时选中一段字按 ⌘K）。选区落在一段颜色（HTML 标签）中间或部分重叠时，
 * 在选区两头把那段颜色断开，选中的字单独做成带颜色的链接，不把 [[链接]] 塞进标签里
 */
export function linkRange(text: string, from: number, to: number, target: string): string {
  const spans = formatSpans(text).filter((s) => s.html);
  const outer = spans.filter((s) => s.innerFrom <= from && to <= s.innerTo).sort((a, b) => a.from - b.from);
  const leftSpans = spans.filter((s) => s.from < from && from < s.innerTo && s.to <= to).sort((a, b) => a.from - b.from);
  const rightSpans = spans.filter((s) => from <= s.from && s.innerFrom < to && to < s.to).sort((a, b) => a.from - b.from);
  const openOf = (s: { from: number; innerFrom: number }) => text.slice(s.from, s.innerFrom);
  const closeOf = (s: { innerTo: number; to: number }) => text.slice(s.innerTo, s.to);
  const outerOpens = outer.map(openOf).join("");
  const outerCloses = [...outer].reverse().map(closeOf).join("");
  const leftOpens = leftSpans.map(openOf).join("");
  const leftCloses = [...leftSpans].reverse().map(closeOf).join("");
  const rightOpens = rightSpans.map(openOf).join("");
  const rightCloses = [...rightSpans].reverse().map(closeOf).join("");
  const part = leftOpens + text.slice(from, to) + rightCloses;
  const linked = outer.length ? `[${escLabel(outerOpens + part + outerCloses)}](${mdHref(target)})` : linkWholeText(part, target);
  const joined = text.slice(0, from) + leftCloses + outerCloses + linked + outerOpens + rightOpens + text.slice(to);
  // 断开时两头可能留下空的标签对：<span …></span>
  return joined.replace(EMPTY_TAG, "");
}

/**
 * 编辑态选中 [from, to) 粘贴 URL / 本地路径 / 单个无别名 [[...]] 双链：
 * 普通文字直接包成 [文字](url) 或 [[目标|文字]]；若选区落在或触碰 HTML 标签（如 <span style="color:...">），
 * 复用 linkRange 拆开标签生成 Markdown 链接，避免在标签里塞 [[...]] 露出源码。
 */
export function pasteLinkRange(doc: string, from: number, to: number, clip: string): { from: number; to: number; insert: string; caret: number } | null {
  if (from >= to) return null;
  const selected = doc.slice(from, to);
  const dest = linkDestination(clip);
  const wiki = dest ? null : parseWikilink(clip);
  let target: string;
  if (dest) {
    if (!linkableLabel(selected)) return null;
    target = dest;
  } else if (wiki) {
    if (wiki.alias !== undefined || !wikilinkLabelable(selected)) return null;
    target = wiki.target;
  } else {
    return null;
  }
  const touchesHtml =
    formatSpans(doc).some((s) => s.html && s.from < to && s.to > from) || HAS_TAG.test(selected);
  if (!touchesHtml) {
    if (dest) {
      const insert = `[${selected}](${dest})`;
      return { from, to, insert, caret: from + insert.length };
    }
    if (!MARKUP_RE.test(selected)) {
      const insert = selected === target ? `[[${target}]]` : `[[${target}|${selected}]]`;
      return { from, to, insert, caret: from + insert.length };
    }
  }
  const next = linkRange(doc, from, to, target);
  if (next === doc) return null;
  let start = 0;
  while (start < doc.length && start < next.length && doc[start] === next[start]) start++;
  let end = 0;
  while (end < doc.length - start && end < next.length - start && doc[doc.length - 1 - end] === next[next.length - 1 - end]) end++;
  return { from: start, to: doc.length - end, insert: next.slice(start, next.length - end), caret: next.length - end };
}

/** 取消链接：指向 target 的 [[target|文字]] 换回文字，[[target]] 换回 target，[文字](target.md) 换回文字；格式原样留着 */
export function unlinkText(text: string, target: string): string {
  return text
    .replace(WIKILINK_G, (all, tg: string, alias?: string) => (tg.trim() === target ? (alias ?? tg).trim() : all))
    .replace(MDLINK_G, (all, label: string, href: string) => (!isUrl(href) && noteHref(href) === target ? label.replace(/\\([[\]])/g, "$1") : all));
}

const BR_RE = /<br\s*\/?>/i;

const MD_DELIMS = ["**", "==", "~~"];

/**
 * 按 <br> 切开的几行：一个格式跨了行（<span style="color:…">第一行<br>第二行</span>、**粗<br>体**），
 * 在这一行末尾先收尾、下一行开头再接上，每一行自己就是完整的，才认得出来。只改显示，不动存的文字
 */
export function carryAcrossBreaks(segments: string[]): string[] {
  if (segments.length < 2) return segments;
  const open: { name: string; tag: string }[] = [];
  const md = new Set<string>();
  // 行内代码里的标签是给人看的字，先盖掉（长度不变）
  const tags = segments.map((seg) => [...seg.replace(/`[^`]+`/g, (c) => " ".repeat(c.length)).matchAll(HTML_TAG)]);
  // 「用 <b> 标签<br>下一行」这种后面没有收尾的，是文字里提到标签，不往下接
  const mentioned = (m: RegExpMatchArray, line: number) => {
    const name = m[1].toLowerCase();
    if (!(HTML_FORMAT_TAGS as readonly string[]).includes(name)) return false;
    return !tags.some((ms, j) => j >= line && ms.some((x) => x[2]?.toLowerCase() === name && (j > line || x.index > (m.index ?? 0))));
  };
  return segments.map((seg, line) => {
    const prefix = open.map((o) => o.tag).join("") + MD_DELIMS.filter((d) => md.has(d)).join("");
    for (const m of tags[line]) {
      if (m[1]) {
        if (!mentioned(m, line)) open.push({ name: m[1].toLowerCase(), tag: m[0] });
      } else {
        const name = m[2].toLowerCase();
        for (let i = open.length - 1; i >= 0; i--) {
          if (open[i].name === name) {
            open.splice(i, 1);
            break;
          }
        }
      }
    }
    for (const d of MD_DELIMS) {
      if ((seg.split(d).length - 1) % 2) {
        if (md.has(d)) md.delete(d);
        else md.add(d);
      }
    }
    const suffix =
      MD_DELIMS.filter((d) => md.has(d))
        .reverse()
        .join("") +
      [...open]
        .reverse()
        .map((o) => `</${o.name}>`)
        .join("");
    return prefix + seg + suffix;
  });
}

/** 节点标签里的 <br> 是多行文本的存储形式（标题里放不下真正的换行） */
export function renderInline(el: HTMLElement, text: string, opts: InlineOptions = {}): void {
  el.textContent = "";
  const segments = carryAcrossBreaks(text.split(BR_RE));
  segments.forEach((seg, i) => {
    if (i > 0) el.appendChild(createEl("br"));
    renderSegment(el, seg, opts);
  });
  // 完成的任务（「完成的任务加删除线」用）：样式按这个类，不用 :has
  el.classList.toggle("has-done-task", !!el.querySelector(":scope > .mm-task.is-done"));
}

function renderSegment(el: HTMLElement, text: string, opts: InlineOptions, nested = false): void {
  let rest = text;
  const taskBox = (task: RegExpExecArray) => {
    const box = createSpan();
    box.className = "mm-task" + (task[1] === " " ? "" : " is-done");
    box.title = t("inline.toggleTask");
    box.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    box.addEventListener("click", (ev) => {
      ev.stopPropagation();
      opts.onTaskToggle?.(ev);
    });
    el.appendChild(box);
  };
  // 任务框写在标记前面（「[ ] ⭐ 事项」，#46）：按文字里的顺序显示，复选框在前
  let leadTask: RegExpExecArray | null = null;
  if (!nested && el.childElementCount === 0) {
    const lead = /^\[( |x|X)\]\s+/.exec(rest);
    if (lead && splitMarkers(rest).markers.length) {
      leadTask = lead;
      taskBox(lead);
      rest = rest.slice(lead[0].length);
    }
  }
  if (!nested && (el.childElementCount === 0 || leadTask)) {
    const { markers, rest: afterMarkers } = splitMarkers(rest);
    if (markers.length) {
      const span = createSpan();
      span.className = "mm-markers";
      span.textContent = markers.join(" ");
      el.appendChild(span);
      rest = afterMarkers;
    }
  }
  const task = nested || leadTask ? null : /^\[( |x|X)\]\s+/.exec(rest);
  if (task) {
    taskBox(task);
    rest = rest.slice(task[0].length);
  }
  let last = 0;
  for (const m of rest.matchAll(TOKEN_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) el.appendChild(plainNode(rest.slice(last, idx)));
    last = idx + m[0].length;
    const htmlTag = HTML_FORMAT_TAGS.findIndex((_, i) => m[HTML_FORMAT_GROUP + i] !== undefined);
    if (m[1] !== undefined || m[3] !== undefined) {
      // Obsidian 的 Markdown 图片用 ![alt|宽度](url) 表示尺寸
      const [alt, param] = m[1] !== undefined ? [m[1], m[2]] : splitAltParam(m[3]);
      const e = image(m[1] ?? m[4], param, alt, opts);
      // 记下原文：按住图片拖到别的节点时，按它在节点文字里找到这一段（见 node-carry.ts）
      if (e.tagName === "IMG") {
        e.dataset.mmRaw = m[0];
        // 链接目标：图片文件改过（裁剪、标注……）后按它重新取地址
        e.dataset.mmLink = m[1] ?? m[4];
      }
      el.appendChild(e);
    } else if (m[5] !== undefined) {
      el.appendChild(math(m[0].startsWith("$$") && m[0].endsWith("$$") ? `\\displaystyle ${m[5]}` : m[5], opts));
    } else if (m[6] !== undefined) {
      el.appendChild(link(m[7] ?? m[6], m[6], true, opts));
    } else if (m[8] !== undefined) {
      // [文字](笔记.md)：不是网址的是笔记链接；文字里能带格式（颜色做成链接时就是这样写的）
      const internal = !/^[a-z][\w+.-]*:/i.test(m[9]);
      const href = internal ? noteHref(m[9]) : m[9];
      const a = link("", href, internal, opts);
      renderSegment(a, m[8], opts, true);
      // 文字带颜色的链接加下划线：样式按这个类，不用 :has
      if (a.querySelector(".mm-color")) a.classList.add("has-color");
      el.appendChild(a);
    } else if (m[10] !== undefined || m[11] !== undefined) {
      el.appendChild(nest("strong", m[10] ?? m[11], opts));
    } else if (m[12] !== undefined) {
      el.appendChild(wrap("code", m[12]));
    } else if (m[13] !== undefined) {
      el.appendChild(nest("del", m[13], opts));
    } else if (m[14] !== undefined) {
      const hc = highlightColor(m[14]);
      const e = nest("mark", hc ? m[14].slice(hc.length) : m[14], opts);
      if (hc) e.dataset.highlight = hc.color;
      el.appendChild(e);
    } else if (m[25] !== undefined) {
      el.appendChild(nest("mark", m[25], opts));
    } else if (m[26] !== undefined) {
      el.appendChild(nest("u", m[26], opts));
    } else if (htmlTag >= 0) {
      el.appendChild(nest(HTML_FORMAT_KIND[HTML_FORMAT_TAGS[htmlTag]], m[HTML_FORMAT_GROUP + htmlTag], opts));
    } else if (m[31] !== undefined || m[32] !== undefined) {
      el.appendChild(nest(m[31] !== undefined ? "sup" : "sub", m[31] ?? m[32], opts));
    } else if (m[15] !== undefined || m[16] !== undefined) {
      el.appendChild(nest("em", m[15] ?? m[16], opts));
    } else if (m[17] !== undefined) {
      el.appendChild(tag(m[17], opts));
    } else if (m[18] !== undefined) {
      el.appendChild(link(m[18], m[18], false, opts));
    } else if (m[19] !== undefined) {
      el.appendChild(frame(m[19], m[0], opts));
    } else if (m[20] !== undefined) {
      el.appendChild(document.createTextNode(m[20]));
    } else if (m[21] !== undefined || m[23] !== undefined || m[33] !== undefined) {
      const isBg = m[23] !== undefined;
      const e = createEl(isBg ? "mark" : "span");
      if (isBg) e.style.background = m[23];
      else {
        const color = m[21] ?? safeColor(m[33]);
        if (color) e.style.color = color;
      }
      e.classList.add(isBg ? "mm-bg" : "mm-color");
      renderSegment(e, m[22] ?? m[24] ?? m[34], opts, true);
      el.appendChild(e);
    } else if (m[27] !== undefined || m[29] !== undefined || m[35] !== undefined) {
      // 带别的样式的标签：只套 safeStyle 留下的那几项
      const isBg = m[29] !== undefined;
      const e = createEl(isBg ? "mark" : "span");
      const css = safeStyle(m[27] ?? m[29] ?? m[35]);
      if (css) e.setAttribute("style", css);
      e.classList.add(isBg ? "mm-bg" : "mm-styled");
      renderSegment(e, m[28] ?? m[30] ?? m[36], opts, true);
      el.appendChild(e);
    }
  }
  if (last < rest.length) el.appendChild(plainNode(rest.slice(last)));
}

/** 普通文字：&nbsp; 显示成不换行空格（Obsidian 渲染 Markdown 也是这样），不露出字样；代码里的照原样 */
function plainNode(s: string): Text {
  return document.createTextNode(s.includes("&nbsp;") ? s.replace(/&nbsp;/g, "\u00a0") : s);
}

function math(tex: string, opts: InlineOptions): HTMLElement {
  const rendered = opts.renderMath?.(tex);
  if (rendered) {
    rendered.classList.add("mm-math");
    return rendered;
  }
  const code = wrap("code", `$${tex}$`);
  code.className = "mm-math-fallback";
  return code;
}

/** 图片节点允许的宽度范围（像素）：最小值固定，最大值是设置「图片最大宽度」（默认 800） */
export const IMAGE_MIN_WIDTH = 40;
export const IMAGE_MAX_WIDTH_DEFAULT = 800;
let imageMaxWidth = IMAGE_MAX_WIDTH_DEFAULT;
export function setImageMaxWidth(w: number): void {
  imageMaxWidth = Math.max(IMAGE_MIN_WIDTH, w);
}
export function getImageMaxWidth(): number {
  return imageMaxWidth;
}

function splitAltParam(alt: string): [string, string | undefined] {
  const i = alt.lastIndexOf("|");
  return i >= 0 ? [alt.slice(0, i), alt.slice(i + 1)] : [alt, undefined];
}

const IMG_WIKI_RE = /!\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/;
const IMG_MD_RE = /!\[([^\]]*)\]\(([^)\s]+)\)/;

/** 改写标签里第一张图片的宽度参数；width 为 null 则去掉参数 */
export function setImageWidth(text: string, width: number | null): string {
  const w = width === null ? null : Math.max(1, Math.round(width));
  const wiki = IMG_WIKI_RE.exec(text);
  const md = IMG_MD_RE.exec(text);
  const first = wiki && md ? (wiki.index <= md.index ? "wiki" : "md") : wiki ? "wiki" : md ? "md" : null;
  if (first === "wiki" && wiki) {
    // 非数字参数（别名）保留；「别名|宽度」只换掉最后那段宽度，不然每拖一次就多接一段
    const segs = (wiki[2] ?? "").split("|");
    if (segs.length && /^\d+$/.test(segs[segs.length - 1].trim())) segs.pop();
    const keep = segs.join("|") || undefined;
    const parts = [wiki[1], ...(keep ? [keep] : []), ...(w !== null ? [String(w)] : [])];
    return text.slice(0, wiki.index) + `![[${parts.join("|")}]]` + text.slice(wiki.index + wiki[0].length);
  }
  if (first === "md" && md) {
    const [alt, param] = splitAltParam(md[1]);
    const keepAlt = param !== undefined && !/^\d+$/.test(param.trim()) ? md[1] : alt;
    const newAlt = w !== null ? `${keepAlt}|${w}` : keepAlt;
    return text.slice(0, md.index) + `![${newAlt}](${md[2]})` + text.slice(md.index + md[0].length);
  }
  return text;
}

/**
 * 改写 `<iframe …>` 上的 width / height。传 null 恢复默认 560×315
 * （iframe 没有「原始尺寸」这回事，属性本身就是尺寸）。
 */
export function setFrameSize(text: string, size: { w: number; h: number } | null): string {
  const m = FRAME_TAG_RE.exec(text);
  if (!m) return text;
  const w = size ? Math.max(FRAME_MIN, Math.min(FRAME_MAX, Math.round(size.w))) : FRAME_DEFAULT_W;
  const h = size ? Math.max(FRAME_MIN, Math.min(FRAME_MAX, Math.round(size.h))) : FRAME_DEFAULT_H;
  let attrs = m[1].replace(/\s*(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi, "");
  attrs = `width="${w}" height="${h}"${attrs.startsWith(" ") ? "" : " "}${attrs}`.trimEnd();
  return text.slice(0, m.index) + `<iframe ${attrs}>${m[2] ?? ""}` + text.slice(m.index + m[0].length);
}

/** 节点里嵌入的脑图预览的尺寸 */
export const MAP_MIN_W = 160;
export const MAP_MAX_W = 1200;
export const MAP_MIN_H = 100;
export const MAP_MAX_H = 900;
export const MAP_DEFAULT_W = 320;
export const MAP_DEFAULT_H = 200;

/** `![[脑图|参数]]` 的参数 → 预览大小：`400` 定宽、高按 5:8；`480x300` 宽高都定；别的（没写、80%）是默认 320×200 */
export function mapSize(param: string | undefined): { w: number; h: number } {
  const p = (param ?? "").trim();
  const clampW = (v: number) => Math.max(MAP_MIN_W, Math.min(MAP_MAX_W, Math.round(v)));
  const clampH = (v: number) => Math.max(MAP_MIN_H, Math.min(MAP_MAX_H, Math.round(v)));
  const both = /^(\d+)\s*[x×]\s*(\d+)$/i.exec(p);
  if (both) return { w: clampW(Number(both[1])), h: clampH(Number(both[2])) };
  if (/^\d+$/.test(p)) {
    const w = clampW(Number(p));
    return { w, h: clampH((w * 5) / 8) };
  }
  return { w: MAP_DEFAULT_W, h: MAP_DEFAULT_H };
}

/** 把文字里第一个指向 link 的 `![[…]]` 的大小改成 宽x高（size 为 null 去掉，恢复默认） */
export function setMapSize(text: string, link: string, size: { w: number; h: number } | null): string {
  const re = /!\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g;
  for (const m of text.matchAll(re)) {
    if (m[1].trim() !== link.trim()) continue;
    const param = size ? `|${Math.round(size.w)}x${Math.round(size.h)}` : "";
    const idx = m.index ?? 0;
    return text.slice(0, idx) + `![[${m[1]}${param}]]` + text.slice(idx + m[0].length);
  }
  return text;
}

const FRAME_TAG_RE = /<iframe\s([^>]*?)\/?>(\s*<\/iframe>)?/i;

export const FRAME_MIN = 80;
export const FRAME_MAX = 1200;
export const FRAME_DEFAULT_W = 560;
export const FRAME_DEFAULT_H = 315;

const ATTR_RE = /([A-Za-z][\w-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/** 把 `<iframe …>` 的属性串拆成键值对，键统一小写 */
function parseAttrs(raw: string): Map<string, string> {
  const out = new Map<string, string>();
  for (let m = ATTR_RE.exec(raw); m; m = ATTR_RE.exec(raw)) {
    out.set(m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? "");
  }
  ATTR_RE.lastIndex = 0;
  return out;
}

function frameSize(v: string | undefined, fallback: number): number {
  const n = Number.parseInt(v ?? "", 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(FRAME_MIN, Math.min(FRAME_MAX, n));
}

/**
 * 默认不自动播放。B 站这类播放器不带参数就直接开播，而 iframe 的 allow 权限策略在
 * Obsidian 的 Electron 里拦不住（实测给不给 autoplay 权限都照播），只有 URL 参数管用。
 * `autoplay=0` 是各家播放器通用的写法，认不出这个参数的站点会忽略它，没有副作用。
 * 用户自己写了 autoplay= 就听用户的。只改渲染用的地址，笔记里的原文不动。
 */
export function noAutoplay(src: string): string {
  if (/[?&]autoplay=/i.test(src)) return src;
  return src + (src.includes("?") ? "&" : "?") + "autoplay=0";
}

/**
 * `<iframe …>` 嵌入。只接 http(s) 的 src —— javascript:／data: 一律退回显示原文，
 * 免得节点文本变成可执行的东西。宽高钳在 80–1200 之间，防止一个节点把画布撑爆。
 */
function frame(attrsRaw: string, original: string, opts: InlineOptions): HTMLElement {
  const attrs = parseAttrs(attrsRaw);
  const src = attrs.get("src") ?? "";
  if (!/^https?:\/\//i.test(src)) return wrap("span", original);
  const w = frameSize(attrs.get("width"), FRAME_DEFAULT_W);
  const h = frameSize(attrs.get("height"), FRAME_DEFAULT_H);
  const finalSrc = noAutoplay(src);
  // 复用已有的那个，不然每次重渲染视频都从头开始
  const kept = opts.reuseFrame?.(finalSrc);
  const existing = kept?.tagName === "IFRAME" ? (kept as HTMLIFrameElement) : null;
  const f = existing ?? createEl("iframe");
  f.className = "mm-frame";
  // 拖手柄改大小时写的是行内样式，复用时先清掉，让下面的属性说了算
  f.setCssStyles({ width: "", height: "" });
  f.width = String(w);
  f.height = String(h);
  const title = attrs.get("title");
  if (title) f.title = title;
  if (attrs.has("allowfullscreen")) f.allowFullscreen = true;
  if (attrs.has("allow")) f.allow = attrs.get("allow")!;
  if (!existing) f.src = finalSrc;
  // 盖一层挡板：跨域 iframe 里点了哪儿我们看不见，不挡的话随手一点就跳去源站。
  // 挡板吃掉所有鼠标事件，节点照常能选能拖；双击挡板才把播放器放开（见 canvas.ts）。
  return shielded(f);
}

/** 播放器外面包一层挡板：平时点它是选中、拖动节点，双击或点「激活」才轮到播放器自己（见 canvas.ts） */
function shielded(player: HTMLElement): HTMLElement {
  const box = createSpan();
  box.className = "mm-frame-box";
  const shield = createSpan();
  shield.className = "mm-frame-shield";
  // 双击画面之外再给一个明确的按钮，不用猜交互（点击处理在 canvas.ts 里挂）
  const activate = createEl("button");
  activate.type = "button";
  activate.className = "mm-frame-activate";
  activate.textContent = t("inline.activate");
  shield.append(activate);
  box.append(player, shield);
  return box;
}

/** Obsidian 自己能嵌入播放的视频、音频格式 */
const VIDEO_EXTS = new Set(["mp4", "webm", "ogv", "mov", "mkv", "m4v"]);
const AUDIO_EXTS = new Set(["mp3", "wav", "m4a", "ogg", "3gp", "flac", "aac", "opus"]);

/** `![[片段.mp4]]` 这类嵌入是视频还是音频；都不是返回 null */
export function mediaKind(link: string): "video" | "audio" | null {
  const ext = /\.([a-z0-9]+)$/i.exec(link.split(/[#?]/)[0])?.[1]?.toLowerCase() ?? "";
  return VIDEO_EXTS.has(ext) ? "video" : AUDIO_EXTS.has(ext) ? "audio" : null;
}

/**
 * 视频、音频（#40）：和网页播放器一样外面盖挡板，单击选中节点、拖得动，双击或点「激活」后才能点播放。
 * 视频的宽度参数（`![[片段.mp4|400]]`）和图片一样，高度跟着画面比例走。复用已经建好的元素，重渲染不会从头播
 */
function media(kind: "video" | "audio", link: string, param: string | undefined, alt: string, opts: InlineOptions): HTMLElement {
  const src = opts.resolveImage ? opts.resolveImage(link) : /^https?:\/\//.test(link) ? link : null;
  if (!src) return wrap("span", alt || link);
  const reused = opts.reuseFrame?.(src);
  const existing = reused && reused.tagName.toLowerCase() === kind ? (reused as HTMLMediaElement) : null;
  const m = existing ?? createEl(kind);
  m.className = `mm-frame mm-media is-${kind}`;
  m.setCssStyles({ width: "" });
  const width = kind === "video" && param && /^\d+$/.test(param.trim()) ? Number(param) : null;
  if (width) {
    m.style.width = `${Math.max(IMAGE_MIN_WIDTH, Math.min(imageMaxWidth, width))}px`;
    m.classList.add("has-size");
  }
  if (!existing) {
    m.controls = true;
    m.preload = "metadata";
    if (kind === "video") (m as HTMLVideoElement).playsInline = true;
    // 视频要等读到画面尺寸才知道多高
    m.addEventListener("loadedmetadata", () => opts.onImageLoad?.());
    m.addEventListener("error", () => {
      m.closest(".mm-frame-box")?.replaceWith(wrap("span", alt || link));
      opts.onImageLoad?.();
    });
    m.src = src;
  }
  return shielded(m);
}

/** 图片：`![[文件|宽度]]` 的参数若是数字就当宽度；解析不到就显示文字 */
function image(link: string, param: string | undefined, alt: string, opts: InlineOptions): HTMLElement {
  if (isPdfCrop(link)) return pdfCrop(link, param, opts);
  const kind = mediaKind(link);
  if (kind) return media(kind, link, param, alt, opts);
  // 不是图片扩展名的（笔记、.xmind）先问宿主是不是脑图
  if (opts.mapPreview && mayBeMap(link)) {
    const preview = opts.mapPreview(link, param);
    if (preview) return preview;
  }
  const src = opts.resolveImage ? opts.resolveImage(link) : /^https?:\/\//.test(link) ? link : null;
  if (!src) return wrap("span", alt || link);
  const img = createEl("img");
  img.className = "mm-img";
  img.src = src;
  img.alt = alt;
  img.draggable = false;
  const width = param && /^\d+$/.test(param.trim()) ? Number(param) : null;
  if (width) {
    // 明确设了宽度就以它为准，不受默认缩略图上限约束
    img.style.width = `${Math.max(IMAGE_MIN_WIDTH, Math.min(imageMaxWidth, width))}px`;
    img.classList.add("has-size");
  }
  img.addEventListener("load", () => opts.onImageLoad?.());
  img.addEventListener("error", () => {
    img.replaceWith(wrap("span", alt || link));
    opts.onImageLoad?.();
  });
  return img;
}

/** 图片扩展名：这些不用问宿主是不是脑图 */
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|avif|ico|tiff?|heic)$/i;

/** `![[…]]` 可能指向一张脑图（笔记、.xmind）：不是图片、音视频、PDF、网址 */
export function mayBeMap(link: string): boolean {
  const path = link.split(/[#|]/)[0].trim();
  if (!path || /^[a-z][\w+.-]*:/i.test(path)) return false;
  if (IMAGE_EXT_RE.test(path) || mediaKind(path) || /\.pdf$/i.test(path)) return false;
  return !/\.[a-z0-9]+$/i.test(path) || /\.(md|xmind)$/i.test(path);
}

/** PDF++ 的截区嵌入：链接指向 PDF 里的一块矩形（`#page=1&rect=x1,y1,x2,y2`） */
export function isPdfCrop(link: string): boolean {
  return /\.pdf#/i.test(link) && /[#&]rect=/i.test(link);
}

/**
 * PDF 截区：参数里最后一段是数字就当宽度（和普通图片一样拖手柄改），其余是 PDF++ 写的显示文字。
 * 宿主（PDF++）画出来的图片挂上 mm-img，看大图、复制图片、改宽度都和普通图片一样
 */
function pdfCrop(target: string, param: string | undefined, opts: InlineOptions): HTMLElement {
  const parts = (param ?? "").split("|");
  const last = parts[parts.length - 1].trim();
  const width = /^\d+$/.test(last) ? Number(last) : null;
  const label = parts.filter((p, i) => p.trim() && !(i === parts.length - 1 && width !== null)).join("|");
  const box = createSpan();
  box.className = "mm-pdf-crop";
  const ok = opts.renderPdfCrop?.(target, box, (img) => {
    img.classList.add("mm-img");
    img.draggable = false;
    if (width) {
      img.style.width = `${Math.max(IMAGE_MIN_WIDTH, Math.min(imageMaxWidth, width))}px`;
      img.classList.add("has-size");
    }
    opts.onImageLoad?.();
  });
  if (ok) {
    // 截区整块是图片（单击选中、双击看大图），跳回 PDF 走角上的按钮，和选区节点点文字跳过去一样
    const jump = createEl("button", { cls: "mm-pdf-jump" });
    jump.type = "button";
    jump.textContent = "↗";
    jump.setAttribute("aria-label", t("canvas.jumpToPdf"));
    jump.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    jump.addEventListener("dblclick", (ev) => ev.stopPropagation());
    jump.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      opts.onLink?.(target, true, ev);
    });
    box.append(jump);
    return box;
  }
  // 画不了截区：显示成指向那一页的链接
  const file = target.split("#")[0].split("/").pop() ?? target;
  const page = /[#&]page=(\d+)/.exec(target)?.[1];
  return link(label || (page ? `${file}, p.${page}` : file), target.replace(/&rect=[^&]*/i, ""), true, opts);
}

function tag(name: string, opts: InlineOptions): HTMLElement {
  const a = createEl("a");
  a.className = "tag mm-tag";
  a.textContent = `#${name}`;
  a.href = "#";
  a.addEventListener("pointerdown", (ev) => ev.stopPropagation());
  a.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    opts.onTag?.(`#${name}`, ev);
  });
  return a;
}

/** 粗体、斜体这类里面还能再有格式（比如粗体里的一段颜色） */
function nest(tag: keyof HTMLElementTagNameMap, text: string, opts: InlineOptions): HTMLElement {
  const e = createEl(tag);
  renderSegment(e, text, opts, true);
  return e;
}

function wrap(tag: keyof HTMLElementTagNameMap, text: string): HTMLElement {
  const e = createEl(tag);
  e.textContent = text;
  return e;
}

function link(label: string, href: string, internal: boolean, opts: InlineOptions): HTMLElement {
  const a = createEl("a");
  a.textContent = label;
  a.className = internal ? "internal-link mm-link" : "external-link mm-link";
  a.setAttribute("data-href", href);
  a.href = internal ? "#" : href;
  if (!internal) {
    a.target = "_blank";
    a.rel = "noopener";
  }
  a.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    opts.onLink?.(href, internal, ev);
  });
  if (internal && opts.onHover) a.addEventListener("mouseover", (ev) => opts.onHover?.(href, ev, a));
  return a;
}

/** 编辑框里的换行 ⇄ 存储用的 <br> */
export function toEditableText(text: string, keepEdgeSpaces = false): string {
  // 跨行的格式在换行处收尾、下一行再接上：编辑框一行一行认格式，跨行的认不出来会露出源码
  const lines = carryAcrossBreaks(text.split(/<br\s*\/?>/i));
  return (keepEdgeSpaces ? lines.map(edgeNbspToSpaces) : lines).join("\n");
}
/**
 * 设置「保留节点开头结尾的空格」：Markdown 列表项、标题开头结尾的空格存不住，文件里写成 &nbsp;，编辑框里显示成普通空格（群里反馈）。
 * 只认每行开头、结尾连着的 &nbsp;；中间的不动
 */
export function edgeNbspToSpaces(line: string): string {
  return line.replace(/^(?:&nbsp;)+/, (m) => " ".repeat(m.length / 6)).replace(/(?:&nbsp;)+$/, (m) => " ".repeat(m.length / 6));
}
/** 存着的文字（换行是 <br>）一行一行地改 */
export function mapLines(text: string, fn: (line: string) => string): string {
  return text.split(/<br\s*\/?>/i).map(fn).join("<br>");
}
export function edgeSpacesToNbsp(line: string): string {
  // 制表符这类别的空白照旧去掉，只留普通空格；整行都是空白的算空行
  const l = line.replace(/^[^\S ]+|[^\S ]+$/g, "");
  if (!l.trim()) return "";
  return l.replace(/^ +/, (m) => "&nbsp;".repeat(m.length)).replace(/ +$/, (m) => "&nbsp;".repeat(m.length));
}
export function fromEditableText(text: string, keepBlankLines = false, keepEdgeSpaces = false): string {
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => (keepEdgeSpaces ? edgeSpacesToNbsp(l) : l.trim()));
  if (!keepBlankLines) return lines.filter(Boolean).join("<br>");
  // 设置「保留节点里的空行」：中间的空行原样留着（连着的 <br><br>），只去掉开头、结尾多出来的空行
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return lines.join("<br>");
}

/**
 * 备注的纯文本版本，搜索用：看到的字才算命中，命中列表里的摘要也不露源码（群友反馈：备注表格里变过色的字，
 * 摘要里露出 <span style="color:…">）。注释（表格插件的 <!-- gogoga-table: … -->、%% %%）、表格分隔行去掉；
 * 表格一行的格子用「 | 」隔开；行首的标题、引用、列表、任务记号去掉；每行里的格式按节点文字的规则去掉
 */
export function noteSearchText(note: string): string {
  return note
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/%%[\s\S]*?%%/g, "")
    .split("\n")
    .filter((l) => !/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l))
    .map((l) => {
      let s = l.replace(/^\s*(?:>\s*)*/, "").replace(/^\[![^\]]*\][+-]?\s*/, "");
      s = s.replace(/^#{1,6}\s+/, "").replace(/^(?:[-*+]|\d+[.)])\s+/, "").replace(/^\[[ xX]\]\s+/, "");
      if (/^\|.*\|\s*$/.test(s.trim())) {
        const cells = s.trim().slice(1, -1).split(/(?<!\\)\|/);
        return cells.map((c) => plainText(c.replace(/\\\|/g, "|")).trim()).join(" | ");
      }
      return plainText(s);
    })
    .join("\n")
    .trimEnd();
}

/** 节点标签的纯文本版本，用于测量和搜索 */
export function plainText(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/&nbsp;/gi, " ")
    // 行内代码里写的标签是要给人看的字，留着
    .replace(CODE_OR_TAG, (_all: string, code?: string) => code ?? "")
    .replace(/!\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_: string, a: string, b?: string) => b ?? a)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*(.+?)\*\*|__(.+?)__|`([^`]+)`|~~(.+?)~~|==(.+?)==/g, (_: string, a?: string, b?: string, c?: string, d?: string, e?: string) =>
      a ?? b ?? c ?? d ?? (e !== undefined ? e.slice(highlightColor(e)?.length ?? 0) : ""),
    )
    .replace(/\\([!-/:-@[-`{-~])/g, "$1");
}
