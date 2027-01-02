/**
 * Markdown ⇄ 树 的双向转换。
 *
 * 映射规则：
 *   # 一级标题        → 根节点（没有则用文件名，根节点合成）
 *   ##…###### 标题    → 各级节点
 *   - 列表项（缩进嵌套）→ 更深的节点
 *   标签末尾 %%red fold%% → 节点颜色 / 折叠状态（Obsidian 注释语法，阅读模式不可见）
 *   标题或列表项下方的普通段落 → 节点备注，原样保留
 *
 * 目标是往返无损：serialize(parse(x)) 对规范格式的文件与 x 完全一致，
 * 对非规范格式的文件只规范化空行和缩进，不丢内容。
 */

import { fontSizeOk } from "./table/core/table";
import { normalizeBreaks } from "./paste-link";
import { parseMermaidClipboard } from "./mermaid-paste";
import { headingRe, maxHeading } from "./heading-limit";
import { attachSummaryTopics, type BorderStyle, borderWidthOk, type BranchLayout, type CrossSummary, isBorderStyle, isBranchLayout, inheritsHierarchy, isNumStyle, type NodeSide, type NumStyle, numberLabel, orderedBullet, walkAll, fileChildren, fixTopics, isSummaryTopic, withTopics, BOX_ANCHOR_RE, FRAME_ANCHOR_RE, SUMMARY_ANCHOR_RE, XSUMMARY_ANCHOR_RE, type RelHolder, Boundary, createNode, findByPath, FloatPos, type FloatFrame, HiddenSpan, unifyFrames, isAncestor, pathOf, Relation, type RelArrow, type RelShape, type RelStroke, stripHidden, Summary, DocStyle, MindDoc, MindNode, NODE_MAX_WIDTH, NODE_MIN_WIDTH, NodeKind, normalizeBoxes, toHeading } from "./model";
import { groupRange } from "./model";

export const COLOR_NAMES = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "gray"] as const;
export type ColorName = (typeof COLOR_NAMES)[number];
/** 节点颜色的特殊值：无背景（%%none%%，#88）。只用在节点上，关联线、标注、设置里的颜色列表都没有它 */
export const NO_FILL = "none";

const LIST_RE = /^([ \t]*)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/;
const FENCE_RE = /^[ \t]{0,3}(`{3,}|~{3,})/;
// 标记里允许单个 %（概要文字里的链接会有 %E4 这种编码），只有 %% 才是注释的结尾
export const MARKER_RE = /[ \t]*%%[ \t]*((?:[^%]|%(?!%))*?)[ \t]*%%[ \t]*$/;
const BLOCK_ID_RE = /[ \t]+\^([A-Za-z0-9-]+)[ \t]*$/;

/** 摘出行尾的 Obsidian 块 id（^abc123） */
export function splitBlockId(text: string): { text: string; blockId?: string } {
  const m = BLOCK_ID_RE.exec(text);
  if (!m) return { text };
  return { text: text.slice(0, m.index).trimEnd(), blockId: m[1] };
}

/** Enhancing Mindmap 表示折叠的行尾 ^id（它只认小写字母、数字和 -） */
const FOLD_ID_RE = /[ \t]+\^([a-z0-9-]+)[ \t]*$/;

/** 摘出行尾表示折叠的 ^id（Enhancing Mindmap 的文件） */
export function splitFoldId(text: string): { text: string; foldId?: string } {
  const m = FOLD_ID_RE.exec(text);
  if (!m || m.index === 0) return { text };
  return { text: text.slice(0, m.index).trimEnd(), foldId: m[1] };
}

/** frontmatter 里有 mindmap-plugin（Enhancing Mindmap 的文件） */
export function isEnhancingFrontmatter(frontmatter: string): boolean {
  const v = frontmatterValue(frontmatter, "mindmap-plugin");
  return v !== null && v !== "" && v !== "false";
}

export function newBlockId(): string {
  return Math.random().toString(36).slice(2, 8);
}
// 色值在文件里不带 #：写成 %%#a3e5a2%% 的话，Obsidian 会把 #a3e5a2 当成标签索引进标签面板，
// 即使它在 %% 注释里也一样。读的时候两种都认，写的时候一律去掉 #。
const HEX_RE = /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * 设置里填的节点颜色：逗号或空格隔开，可以是内置的颜色名（跟着主题和暗色模式变），也可以是 #ff8800 这样的色值（固定不变）。
 * 认不出的忽略、重复的去掉；一个都没有时用内置的九种
 */
export function parseNodeColors(input: string): string[] {
  const out: string[] = [];
  for (const raw of input.split(/[,，\s]+/)) {
    const t = raw.trim().toLowerCase();
    const c = (COLOR_NAMES as readonly string[]).includes(t) ? t : HEX_RE.test(t) && t.startsWith("#") ? t : null;
    if (c && !out.includes(c)) out.push(c);
  }
  return out.length ? out : [...COLOR_NAMES];
}

export const DEFAULT_STYLE: DocStyle = {
  indent: "\t",
  bullet: "-",
  blankBeforeList: false,
  blankBeforeHeading: true,
  maxHeadingLevel: 3,
};

interface Marker {
  color?: string;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: BorderStyle;
  folded: boolean;
  box?: Boundary;
  summary?: Summary;
  width?: number;
  textScale?: number;
  imgSide?: boolean;
  side?: NodeSide;
  layout?: BranchLayout;
  review?: boolean;
  reviewId?: string;
  float?: FloatPos;
  /** frame=f1 "标题"：多个自由主题共用的外框 */
  frame?: FloatFrame;
  callout?: string;
  calloutColor?: string;
  hidden?: boolean;
  table?: boolean;
  progress?: boolean;
  num?: boolean;
  /** %%num=A%%：子节点编号的样式（见 model NumStyle） */
  numStyle?: NumStyle;
  anchor?: string;
  rels?: Relation[];
  xsummary?: CrossSummary;
  /** %%summary-topic=N%%：这一项是前面 N 个兄弟的概要主题 */
  summaryTopic?: number;
}

/** 关联线两头的标识：字母、数字、- 和 _ */
const REL_ID_RE = /^[A-Za-z0-9_-]{1,32}$/;

/**
 * 标记里的一项：box、box=3、summary=2、callout 可带一个 "文字"（文字里不能有 " 和 %%）；
 * rel=r1、summary-to=s1 也可以带 "文字"；其余按空白切
 */
const MARKER_TOKEN_RE = /(box|summary|callout)(?:=(\d+))?(?:[ \t]*"((?:[^"%]|%(?!%))*)")?(?=\s|$)|rel=([A-Za-z0-9_-]{1,32})(?:[ \t]*"((?:[^"%]|%(?!%))*)")?(?=\s|$)|summary-to=([A-Za-z0-9_-]{1,32})(?:[ \t]*"((?:[^"%]|%(?!%))*)")?(?=\s|$)|frame=([A-Za-z0-9_-]{1,32})(?:[ \t]*"((?:[^"%]|%(?!%))*)")?(?=\s|$)|\S+/g;

/** 写进标记的文字：去掉会截断标记的 " 和 %%（单个 % 留着） */
export function markerText(s: string): string {
  return markerLabel(s).trim();
}

/** 同上，但留着开头的空格（概要、关联线文字）：标记里的文字有引号包着，不像列表项那样存不住 */
function markerLabel(s: string): string {
  return s.replace(/"/g, "").replace(/%{2,}/g, "%").replace(/[\r\n]+/g, " ").trimEnd();
}

/**
 * 概要文字 → 标记里的样子：标记只能占一行，换行写成 <br>（和标注一样）；文字颜色 <span style="…">、荧光笔 <mark style="…">
 * 的属性改用单引号（双引号会截断标记，markerText 直接删掉就把颜色弄坏了）
 */
export function summaryToMarker(s: string): string {
  const lines = s
    .replace(/<(span|mark) style="([^"<>]*)">/g, "<$1 style='$2'>")
    .replace(/<font\s+(color|style)\s*=\s*"([^"<>]*)">/g, "<font $1='$2'>")
    .split(/\r?\n/)
    // 行首的空格留着（zhiqiang 反馈：概要开头不能用空格）；只有空白的行算空行
    .map((l) => l.trimEnd());
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  while (lines.length && !lines[0]) lines.shift();
  return markerLabel(lines.join("<br>"));
}

/** 标记里的颜色 / 样式 HTML 标签属性还原为双引号（保留 <br>，供行内渲染与导出解析使用） */
export function unquoteMarkerHtml(s: string): string {
  return s
    .replace(/<(span|mark) style='([^'<>]*)'>/g, '<$1 style="$2">')
    .replace(/<font\s+(color|style)\s*=\s*'([^'<>]*)'>/g, '<font $1="$2">');
}

/** 标记里的概要文字 → 编辑框里的样子：<br> 换回换行，颜色属性换回双引号，格式栏才认得出已经上的颜色 */
export function summaryFromMarker(s: string): string {
  return unquoteMarkerHtml(s.replace(/<br\s*\/?>/gi, "\n"));
}

/** 从标签末尾摘出我们认识的 %% 标记；不认识的注释原样留在文本里 */
/**
 * 标注文字 → 标记里的样子：换行写成 <br>；英文双引号会截断标记，换成中文引号（左右交替），%% 换成 %
 */
export function calloutToMarker(s: string): string {
  let open = false;
  return s
    // 文字颜色 <span style="…">、荧光笔 <mark style="…">：属性改用单引号，不然双引号会截断标记（标注也能上颜色，群里反馈）
    .replace(/<(span|mark) style="([^"<>]*)">/g, "<$1 style='$2'>")
    .replace(/<font\s+(color|style)\s*=\s*"([^"<>]*)">/g, "<font $1='$2'>")
    .replace(/"/g, () => {
      open = !open;
      return open ? "\u201c" : "\u201d";
    })
    .replace(/%{2,}/g, "%")
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .join("<br>")
    .replace(/^(<br>)+|(<br>)+$/g, "");
}

/** 标记里的标注文字 → 内存里的（<br> 还原成换行） */
export function calloutFromMarker(s: string): string {
  return unquoteMarkerHtml(s.replace(/<br\s*\/?>/gi, "\n")).replace(/^(?:[^\S\n]*\n)+/, "").trimEnd();
}

export function splitMarker(text: string): { text: string; marker: Marker } {
  const m = MARKER_RE.exec(text);
  const marker: Marker = { folded: false };
  if (!m) return { text: text.trimEnd(), marker };
  const tokens = [...m[1].matchAll(MARKER_TOKEN_RE)];
  if (tokens.length === 0) return { text: text.trimEnd(), marker };
  let sw: number | undefined;
  let xsw: number | undefined;
  let isFloat = false;
  let fx: number | undefined;
  let fy: number | undefined;
  /** id= 出现过的标识，和每条线前面最近的那个 id=（没有是空串）：分清线是节点的还是外框的 */
  const ids: string[] = [];
  const under: string[] = [];
  for (const tok of tokens) {
    const t = tok[0];
    const lower = t.toLowerCase();
    if (tok[4] !== undefined) {
      (marker.rels ??= []).push({ to: tok[4], label: tok[5]?.trimEnd() ?? "" });
      under.push(ids[ids.length - 1] ?? "");
    } else if (tok[6] !== undefined) {
      // 一个节点只认一个跨级概要；写了两个说明不是我们写的，整段当普通文字
      if (marker.xsummary) return { text: text.trimEnd(), marker: { folded: false } };
      marker.xsummary = { to: tok[6], text: tok[7]?.trimEnd() ?? "" };
    } else if (tok[8] !== undefined) {
      // 一个自由主题只在一个外框里；写了两个说明不是我们写的，整段当普通文字
      if (marker.frame) return { text: text.trimEnd(), marker: { folded: false } };
      marker.frame = { id: tok[8], title: tok[9]?.trim() ?? "" };
    } else if (/^c[12]?=-?\d{1,6},-?\d{1,6}$/.test(lower) && marker.rels?.length) {
      // 弯曲跟着前面最近的那条 rel：c= 旧的一个控制点；c1= c2= 两个控制点（#28）
      const eq = lower.indexOf("=");
      const [x, y] = lower.slice(eq + 1).split(",").map(Number);
      const rel = marker.rels[marker.rels.length - 1];
      const which = lower.slice(0, eq) as "c" | "c1" | "c2";
      rel[which] = { x, y };
    } else if (/^line=(curve|straight|elbow)$/.test(lower) && marker.rels?.length) {
      // 线形跟着前面最近的那条 rel（#53）
      marker.rels[marker.rels.length - 1].shape = lower.slice(5) as RelShape;
    } else if (/^arrow=(end|both|none)$/.test(lower) && marker.rels?.length) {
      // 箭头、线型也跟着前面最近的那条 rel（#70）
      marker.rels[marker.rels.length - 1].arrow = lower.slice(6) as RelArrow;
    } else if (/^stroke=(dashed|solid)$/.test(lower) && marker.rels?.length) {
      marker.rels[marker.rels.length - 1].stroke = lower.slice(7) as RelStroke;
    } else if (/^rc=/.test(lower) && marker.rels?.length && ((COLOR_NAMES as readonly string[]).includes(lower.slice(3)) || HEX_RE.test(lower.slice(3)))) {
      // 线的颜色跟着前面最近的那条 rel（GitHub #83），写法同 cc=
      const c = lower.slice(3);
      marker.rels[marker.rels.length - 1].color = (COLOR_NAMES as readonly string[]).includes(c) || c.startsWith("#") ? c : `#${c}`;
    } else if (/^id=/.test(lower) && REL_ID_RE.test(t.slice(3))) {
      marker.anchor = t.slice(3);
      ids.push(marker.anchor);
    } else if (tok[1] === "box") {
      marker.box = { span: Math.max(1, Number(tok[2] ?? 1)), title: tok[3]?.trim() ?? "" };
    } else if (tok[1] === "summary") {
      marker.summary = { span: Math.max(1, Number(tok[2] ?? 1)), text: tok[3]?.trimEnd() ?? "" };
    } else if (tok[1] === "callout") {
      // 带数字的 callout=2 不是我们写的，整段当普通文字
      if (tok[2] !== undefined) return { text: text.trimEnd(), marker: { folded: false } };
      const c = calloutFromMarker(tok[3] ?? "");
      if (c) marker.callout = c;
    } else if (/^cc=/.test(lower) && ((COLOR_NAMES as readonly string[]).includes(lower.slice(3)) || HEX_RE.test(lower.slice(3)))) {
      const c = lower.slice(3);
      marker.calloutColor = c.startsWith("#") || (COLOR_NAMES as readonly string[]).includes(c) ? c : `#${c}`;
    } else if (/^bc=/.test(lower) && ((COLOR_NAMES as readonly string[]).includes(lower.slice(3)) || HEX_RE.test(lower.slice(3)))) {
      // 边框颜色：不接受 none，无边框统一用 bs=none
      const c = lower.slice(3);
      marker.borderColor = (COLOR_NAMES as readonly string[]).includes(c) || c.startsWith("#") ? c : `#${c}`;
    } else if (/^bw=\d+(?:\.\d{1,2})?$/.test(lower) && borderWidthOk(Number(lower.slice(3)))) {
      marker.borderWidth = Number(lower.slice(3));
    } else if (/^bs=/.test(lower) && isBorderStyle(lower.slice(3))) {
      marker.borderStyle = lower.slice(3) as BorderStyle;
    } else if (/^summary-topic=\d{1,3}$/.test(lower)) {
      marker.summaryTopic = Math.max(1, Number(lower.slice(14)));
    } else if (/^xsw=\d{1,6}$/.test(lower)) {
      xsw = Math.max(NODE_MIN_WIDTH, Math.min(NODE_MAX_WIDTH, Number(lower.slice(4))));
    } else if (/^sw=\d{1,6}$/.test(lower)) {
      sw = Math.max(NODE_MIN_WIDTH, Math.min(NODE_MAX_WIDTH, Number(lower.slice(3))));
    } else if (/^w=\d{1,6}$/.test(lower)) {
      marker.width = Math.max(NODE_MIN_WIDTH, Math.min(NODE_MAX_WIDTH, Number(lower.slice(2))));
    } else if (/^fs=\d(\.\d{1,2})?$/.test(lower) && fontSizeOk(Number(lower.slice(3)))) {
      // 文字大小，和表格的 fs 一样是倍数、0.5～3 都认
      marker.textScale = Number(lower.slice(3));
    } else if (lower === "img=side") {
      marker.imgSide = true;
    } else if (lower === "left" || lower === "right" || lower === "up" || lower === "down") {
      marker.side = lower;
    } else if (/^layout=/.test(lower)) {
      const v = lower.slice(7);
      // 不认识的结构名：整段当普通文字（和别的标记一样，不是我们写的就不碰）
      if (!isBranchLayout(v)) return { text: text.trimEnd(), marker: { folded: false } };
      marker.layout = v;
    } else if (lower === "review") {
      marker.review = true;
    } else if (/^rv=[a-z0-9]{4,16}$/.test(lower)) {
      marker.reviewId = lower.slice(3);
    } else if (lower === "float") {
      isFloat = true;
    } else if (/^[xy]=-?\d{1,6}$/.test(lower)) {
      if (lower[0] === "x") fx = Number(lower.slice(2));
      else fy = Number(lower.slice(2));
    } else if (lower === "fold") marker.folded = true;
    else if (lower === "hide") marker.hidden = true;
    else if (lower === "table") marker.table = true;
    else if (lower === "progress") marker.progress = true;
    else if (lower === "num") marker.num = true;
    // 编号样式区分大小写（A / a、I / i）
    else if (/^num=/.test(lower) && isNumStyle(t.slice(4))) {
      marker.num = true;
      marker.numStyle = t.slice(4) as NumStyle;
    }
    else if ((COLOR_NAMES as readonly string[]).includes(lower) || lower === NO_FILL) marker.color = lower;
    // 内存里保留 # 前缀，直接当 CSS 颜色用
    else if (HEX_RE.test(t)) marker.color = lower.startsWith("#") ? lower : `#${lower}`;
    else return { text: text.trimEnd(), marker: { folded: false } };
  }
  if (sw && marker.summary) marker.summary.width = sw;
  if (xsw && marker.xsummary) marker.xsummary.width = xsw;
  // cc= 只跟着 callout 出现才算数
  if (!marker.callout) delete marker.calloutColor;
  // bs=none 是无边框的唯一规范表示，同时清掉颜色和粗细
  if (marker.borderStyle === "none") {
    delete marker.borderColor;
    delete marker.borderWidth;
  }
  // x= / y= 只跟着 float 出现；单独出现说明不是我们的标记，整段当普通文字
  if (!isFloat && (fx !== undefined || fy !== undefined)) return { text: text.trimEnd(), marker: { folded: false } };
  if (isFloat) marker.float = { x: fx ?? 0, y: fy ?? 0 };
  splitBoxLinks(marker, ids, under);
  return { text: text.slice(0, m.index).trimEnd(), marker };
}

/**
 * 连在外框上的关联线（GitHub #93）：和节点的写在同一个标记里，`id=_box1` 是这个节点上 box 的标识（frame 的是 `id=_frame1`），
 * 它后面的 rel= 都从外框出发。旧版本把它当节点的 id，线画到框里第一个节点上，颜色、折叠这些不受影响，写回也不丢。
 * 节点上没有对应的外框时就是普通的 id
 */
function splitBoxLinks(marker: Marker, ids: string[], under: string[]): void {
  const take = (holder: RelHolder | undefined, re: RegExp) => {
    const id = holder && ids.find((x) => re.test(x));
    if (!id) return;
    holder.anchor = id;
    const mine = (marker.rels ?? []).filter((_, i) => re.test(under[i]));
    if (mine.length) holder.rels = mine;
    marker.rels = marker.rels?.filter((r) => !mine.includes(r));
    under = under.filter((x) => !re.test(x));
    ids = ids.filter((x) => !re.test(x));
    marker.anchor = ids[ids.length - 1];
  };
  take(marker.box, BOX_ANCHOR_RE);
  if (marker.float) take(marker.frame, FRAME_ANCHOR_RE);
  take(marker.summary, SUMMARY_ANCHOR_RE);
  take(marker.xsummary, XSUMMARY_ANCHOR_RE);
  if (!marker.rels?.length) delete marker.rels;
  if (!marker.anchor) delete marker.anchor;
}

/** 两处标记合在一起：b 里写了的以 b 为准，折叠任一处有就算 */
function mergeMarker(a: Marker, b: Marker): Marker {
  const out: Marker = { ...a };
  for (const [k, v] of Object.entries(b) as [keyof Marker, Marker[keyof Marker]][]) if (v !== undefined && k !== "folded") (out as unknown as Record<string, unknown>)[k] = v;
  if (b.borderStyle === undefined && (b.borderColor !== undefined || b.borderWidth !== undefined) && out.borderStyle === "none") {
    delete out.borderStyle;
  }
  if (out.borderStyle === "none") {
    delete out.borderColor;
    delete out.borderWidth;
  }
  out.folded = a.folded || b.folded;
  return out;
}

/** 外框 / 概要写回的跨度：范围里夹着隐藏的兄弟、在脑图里又没改过时，照文件原来写的 */
const spanOf = (g: { span: number; raw?: HiddenSpan }) => (g.raw && g.raw.visible === g.span ? g.raw.span : g.span);

/** noTopic：概要主题单独复制出去时不带 summary-topic（粘到别处就是普通节点） */
export function formatMarker(
  node: Pick<MindNode, "color" | "borderColor" | "borderWidth" | "borderStyle" | "folded" | "box" | "summary" | "width" | "textScale" | "imgSide" | "side" | "layout" | "review" | "reviewId" | "float" | "frame" | "callout" | "calloutColor" | "hidden" | "table" | "progress" | "numbered" | "numStyle" | "anchor" | "rels" | "xsummary" | "topicOf" | "topicSpan"> & { children?: MindNode[] },
  noTopic = false,
  frameTitle = true,
): string {
  const parts: string[] = [];
  if (node.color) parts.push(node.color.startsWith("#") ? node.color.slice(1) : node.color);
  if (node.borderStyle === "none") {
    parts.push("bs=none");
  } else {
    if (node.borderColor) parts.push(`bc=${node.borderColor.startsWith("#") ? node.borderColor.slice(1) : node.borderColor}`);
    if (node.borderWidth) parts.push(`bw=${node.borderWidth}`);
    if (node.borderStyle) parts.push(`bs=${node.borderStyle}`);
  }
  if (node.folded) parts.push("fold");
  if (node.hidden) parts.push("hide");
  if (node.table) parts.push("table");
  if (node.progress) parts.push("progress");
  // 子节点编号：全是列表子节点时靠有序列表表示，不用写；有标题子节点（或没有列表子节点）才记在标记里
  const kids = node.children ?? [];
  // 编号样式不是默认的才写 num=样式（列表照旧写 1. 2. 3.，别的软件里还是有序列表）。
  // 接着上级层级编号、自己还没有子节点的，不用写：再加子节点时会接着编（continueHierarchy）
  if (node.numbered && node.numStyle) parts.push(`num=${node.numStyle}`);
  else if (node.numbered && kids.some((c) => c.kind === "heading")) parts.push("num");
  else if (node.numbered && !kids.length && !("parent" in node && inheritsHierarchy(node as MindNode))) parts.push("num");
  if (node.width) parts.push(`w=${Math.round(node.width)}`);
  if (node.textScale) parts.push(`fs=${node.textScale}`);
  if (node.imgSide) parts.push("img=side");
  if (node.side) parts.push(node.side);
  if (node.layout) parts.push(`layout=${node.layout}`);
  if (node.review) parts.push("review");
  if (node.reviewId) parts.push(`rv=${node.reviewId}`);
  if (node.box) {
    const title = node.box.title.replace(/["%]/g, "").trim();
    const span = spanOf(node.box);
    parts.push(`box${span > 1 ? `=${span}` : ""}${title ? ` "${title}"` : ""}`);
  }
  // 概要主题的起始节点上不写 summary：概要写在概要主题那一项上
  const topicSpan = noTopic ? undefined : node.topicOf?.summary?.topic === node ? spanOf(node.topicOf.summary) : node.topicSpan;
  if (topicSpan !== undefined) parts.push(`summary-topic=${topicSpan}`);
  if (node.summary && !node.summary.topic) {
    const text = markerLabel(node.summary.text);
    const span = spanOf(node.summary);
    parts.push(`summary${span > 1 ? `=${span}` : ""}${text ? ` "${text}"` : ""}`);
    if (node.summary.width) parts.push(`sw=${Math.round(node.summary.width)}`);
  }
  if (node.xsummary) {
    const text = markerLabel(node.xsummary.text);
    parts.push(`summary-to=${node.xsummary.to}${text ? ` "${text}"` : ""}`);
    if (node.xsummary.width) parts.push(`xsw=${Math.round(node.xsummary.width)}`);
  }
  if (node.float) parts.push(`float x=${Math.round(node.float.x)} y=${Math.round(node.float.y)}`);
  if (node.frame) {
    // 外框标题只写在笔记里第一个成员上（frameTitle），其余成员只写 frame=id
    const title = frameTitle ? markerText(node.frame.title) : "";
    parts.push(`frame=${node.frame.id}${title ? ` "${title}"` : ""}`);
  }
  const callout = node.callout ? calloutToMarker(node.callout) : "";
  if (callout) parts.push(`callout "${callout}"`);
  if (callout && node.calloutColor) parts.push(`cc=${node.calloutColor.startsWith("#") ? node.calloutColor.slice(1) : node.calloutColor}`);
  pushLinks(parts, node);
  if (node.box) pushLinks(parts, node.box);
  // 自由主题外框上的线和标题一样，只写在第一个成员上
  if (node.frame && frameTitle) pushLinks(parts, node.frame);
  if (node.summary && !node.summary.topic) pushLinks(parts, node.summary);
  if (node.xsummary) pushLinks(parts, node.xsummary);
  return parts.length ? ` %%${parts.join(" ")}%%` : "";
}

/** 关联线的标识和从这里出发的线；外框的写在节点自己的后面（见 splitBoxLinks） */
function pushLinks(parts: string[], holder: RelHolder): void {
  if (holder.anchor) parts.push(`id=${holder.anchor}`);
  for (const r of holder.rels ?? []) {
    const label = markerLabel(r.label);
    parts.push(`rel=${r.to}${label ? ` "${label}"` : ""}`);
    if (r.c1 && r.c2) parts.push(`c1=${Math.round(r.c1.x)},${Math.round(r.c1.y)}`, `c2=${Math.round(r.c2.x)},${Math.round(r.c2.y)}`);
    else if (r.c) parts.push(`c=${Math.round(r.c.x)},${Math.round(r.c.y)}`);
    if (r.shape) parts.push(`line=${r.shape}`);
    if (r.arrow) parts.push(`arrow=${r.arrow}`);
    if (r.stroke) parts.push(`stroke=${r.stroke}`);
    if (r.color) parts.push(`rc=${r.color.startsWith("#") ? r.color.slice(1) : r.color}`);
  }
}

function indentWidth(ws: string): number {
  let w = 0;
  for (const ch of ws) w += ch === "\t" ? 4 : 1;
  return w;
}

function leadingWs(line: string): string {
  return /^[ \t]*/.exec(line)![0];
}

function trimBlankLines(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === "") start++;
  while (end > start && lines[end - 1].trim() === "") end--;
  return lines.slice(start, end);
}

/** 去掉各行共同的最小缩进（空行不参与） */
function dedent(lines: string[]): string[] {
  let min = Infinity;
  for (const l of lines) {
    if (l.trim() === "") continue;
    min = Math.min(min, leadingWs(l).length);
  }
  if (!isFinite(min) || min === 0) return lines;
  return lines.map((l) => (l.trim() === "" ? "" : l.slice(min)));
}

function joinNote(lines: string[]): string {
  return trimBlankLines(lines).join("\n");
}

type Token =
  | { t: "heading"; level: number; text: string }
  | { t: "list"; ws: string; bullet: string; text: string; raw: string }
  | { t: "line"; raw: string };

function tokenize(lines: string[]): Token[] {
  const out: Token[] = [];
  let fence: { char: string; len: number } | null = null;
  for (const raw of lines) {
    const f = FENCE_RE.exec(raw);
    if (fence) {
      if (f && f[1][0] === fence.char && f[1].length >= fence.len && raw.trim() === f[1]) fence = null;
      out.push({ t: "line", raw });
      continue;
    }
    if (f) {
      fence = { char: f[1][0], len: f[1].length };
      out.push({ t: "line", raw });
      continue;
    }
    const h = headingRe("^(#{H})(?:[ \\t]+(.*?))?(?:[ \\t]+#+)?[ \\t]*$").exec(raw);
    if (h) {
      out.push({ t: "heading", level: h[1].length, text: h[2] ?? "" });
      continue;
    }
    const l = LIST_RE.exec(raw);
    if (l) {
      out.push({ t: "list", ws: l[1], bullet: l[2], text: l[3], raw });
      continue;
    }
    out.push({ t: "line", raw });
  }
  return out;
}

// ---------- 备注转义 ----------
// 备注里若有列表项或标题，写回文件后会被当成子节点。这种备注整段包成 Obsidian 标注块存储：
//   > [!note]
//   > 正文
// 编辑和展示时再去掉包装，用户看到的始终是原文。

const NOTE_CALLOUT = "> [!note]";

/**
 * 备注里是否有会被解析成节点的行（代码块内的不算）。
 * inList：备注写在列表项下面（缩进）。不在列表里时，按 CommonMark 紧跟在文字后面的「2026. 年底」这类
 * 不从 1 开始的有序项、空列表项只是续行，不会变成节点，不用包 —— 包了会渲染成引用块，显示就变了
 */
/** listsOk：只把标题当节点时，标题备注里的列表读回来还是备注，不用包起来 */
export function noteNeedsEscape(note: string, inList = true, listsOk = false): boolean {
  if (!note) return false;
  const tokens = tokenize(note.split("\n"));
  return tokens.some((t, i) => {
    if (t.t === "heading") return true;
    if (t.t !== "list" || listsOk) return false;
    if (inList || !cannotInterrupt(t, tokens[i - 1])) return true;
    tokens[i] = { t: "line", raw: t.raw };
    return false;
  });
}

/** 不从 1 开始的有序项、空列表项，紧跟在一行文字（不是代码围栏）后面：不能新开列表，只是那段文字的续行 */
function cannotInterrupt(tok: { bullet: string; text: string }, prev: Token | undefined): boolean {
  const afterText = prev?.t === "line" && prev.raw.trim() !== "" && !FENCE_RE.test(prev.raw);
  return afterText && ((/^\d/.test(tok.bullet) && parseInt(tok.bullet, 10) !== 1) || tok.text.trim() === "");
}

// ---------- 列表项备注写成引用块（设置「列表项下的备注写成引用块」） ----------
// 列表项下面紧跟的缩进行在 Obsidian 里算列表项那一段的续行，和节点文字合成一段，首行缩进之类的样式对不齐；
// 每行前加 > 就是列表项里一个独立的引用块。整段包成 > [!note] 的（备注里有列表、标题）和节点表格不动

const CALLOUT_HEAD = /^> ?\[!/;

/** 备注 → 写进文件的引用块：每行前加 >（空行写成单独一个 >） */
export function quoteListNote(note: string): string {
  if (!note || isEscapedNote(note) || CALLOUT_HEAD.test(note)) return note;
  return note
    .split("\n")
    .map((l) => (l === "" ? ">" : `> ${l}`))
    .join("\n");
}

/** 文件里整段都是 > 开头的列表项备注 → 去掉一层 >（标注块 > [!type] 不算，原样留着） */
export function unquoteListNote(note: string): string {
  const lines = note.split("\n");
  if (!lines.length || CALLOUT_HEAD.test(lines[0]) || !lines.every((l) => l.startsWith(">"))) return note;
  return lines.map((l) => l.replace(/^> ?/, "")).join("\n");
}

/**
 * 合并写回（preserveFormat）后补空行：引用块备注后面紧跟列表项时，实时预览会把那个列表项也画进引用块。
 * 序列化时已经空了一行，但合并会把它当成格式差异、按原文去掉，这里补回来。
 * 只补这次改过的：引用块里有原文没有的行，或者后面紧跟的列表项是原文没有的；没碰过的旧备注一个字不动
 */
export function blankAfterQuotedNotes(text: string, original: string): string {
  const lines = text.split("\n");
  const old = new Set(original.split("\n"));
  const quote = (l: string | undefined) => l !== undefined && /^[ \t]+>/.test(l);
  const out: string[] = [];
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    out.push(l);
    if (FENCE_RE.test(l)) fence = !fence;
    if (fence || !quote(l) || quote(lines[i + 1])) continue;
    const next = lines[i + 1];
    if (next === undefined || !LIST_RE.test(next)) continue;
    let j = i;
    while (j > 0 && quote(lines[j - 1])) j--;
    // 补的是和引用块同样缩进的空白行，不是真正的空行（见 serializeMarkdown 里的说明）
    if (lines.slice(j, i + 1).some((x) => !old.has(x)) || !old.has(next)) out.push(l.match(/^[ \t]*/)![0]);
  }
  return out.join("\n");
}

export function isEscapedNote(note: string): boolean {
  const lines = note.split("\n");
  return lines[0]?.trim() === NOTE_CALLOUT && lines.slice(1).every((l) => l === "" || l.startsWith(">"));
}

export function escapeNote(plain: string): string {
  return [NOTE_CALLOUT, ...plain.split("\n").map((l) => (l === "" ? ">" : `> ${l}`))].join("\n");
}

/** 存储形式 → 用户看到的原文 */
export function unescapeNote(note: string): string {
  if (!isEscapedNote(note)) return note;
  return note
    .split("\n")
    .slice(1)
    .map((l) => l.replace(/^> ?/, ""))
    .join("\n");
}

/** 用户输入的原文 → 存储形式（只在必要时包装） */
export function normalizeNote(plain: string, inList = true, listsOk = false): string {
  return noteNeedsEscape(plain, inList, listsOk) ? escapeNote(plain) : plain;
}

// ---------- 剪贴板 ----------

/** 把子树写成缩进列表：复制节点时放进剪贴板，任何地方都能粘贴成 Markdown */
/**
 * plain：不带 %%…%% 标记（宽度、折叠、标注这些只有脑图用得上），复制到别处用。
 * moving：剪切，原处要删掉的，所以隐藏的节点、块 id 也要带走，粘回来才不少东西
 */
export function subtreeToList(
  node: MindNode,
  indent = "\t",
  plain = false,
  marker: (node: MindNode, noTopic: boolean) => string = formatMarker,
  moving = false,
): string {
  const lines: string[] = [];
  /** 列表项前后夹着的段落（lead / tail），和 serializeMarkdown 一样前后空一行 */
  const block = (text: string, depth: number) => {
    lines.push("");
    for (const l of normalizeNote(text).split("\n")) lines.push(l === "" ? "" : `${indent.repeat(depth)}${l}`);
    lines.push("");
  };
  const walk = (n: MindNode, depth: number) => {
    // 最外层的 lead 是父节点那一层的，留在原处
    if (n.lead && depth && !plain) block(n.lead, depth);
    // 单独复制概要主题：粘到别处就是普通节点，不带 summary-topic
    const id = moving && n.blockId ? ` ^${n.blockId}` : "";
    lines.push(`${indent.repeat(depth)}- ${n.text}${plain ? "" : marker(n, depth === 0 && isSummaryTopic(n))}${id}`.trimEnd());
    if (n.note) {
      const note = normalizeNote(n.note);
      for (const l of note.split("\n")) lines.push(l === "" ? "" : `${indent.repeat(depth + 1)}${l}`);
      if (isEscapedNote(note)) lines.push(indent.repeat(depth + 1));
    }
    for (const c of moving ? fileChildren(n) : withTopics(n.children)) walk(c, depth + 1);
    if (n.tail && !plain) block(n.tail, depth + 1);
  };
  walk(node, 0);
  return lines.join("\n") + "\n";
}

/** 复制的关联线只连这一批节点、完整的外框 / 普通概要以及两端都在批内的跨分支概要，粘贴时自由主题会挂回树里，没有原先的自由主题外框。 */
export function serializeCopiedNodes(nodes: MindNode[]): string {
  const copied = new Set<MindNode>();
  const collect = (n: MindNode) => {
    copied.add(n);
    for (const child of withTopics(n.children)) collect(child);
  };
  for (const n of nodes) collect(n);
  const nodeAnchors = new Set<string>();
  for (const n of copied) if (n.anchor) nodeAnchors.add(n.anchor);
  const anchors = new Set<string>(nodeAnchors);
  const boxes = new Set<Boundary>();
  const summaries = new Set<Summary>();
  const xsums = new Set<CrossSummary>();
  for (const n of copied) {
    const box = n.box;
    if (box && (box.anchor || box.rels?.length)) {
      const siblings = n.parent?.children ?? [n];
      const [from, to] = groupRange(n, "box");
      if (siblings.slice(from, to + 1).every((sibling) => copied.has(sibling))) {
        boxes.add(box);
        if (box.anchor) anchors.add(box.anchor);
      }
    }
    const sum = n.summary;
    if (sum && !sum.topic && (sum.anchor || sum.rels?.length)) {
      const siblings = n.parent?.children ?? [n];
      const [from, to] = groupRange(n, "summary");
      if (siblings.slice(from, to + 1).every((sibling) => copied.has(sibling))) {
        summaries.add(sum);
        if (sum.anchor) anchors.add(sum.anchor);
      }
    }
    const xs = n.xsummary;
    if (xs && nodeAnchors.has(xs.to) && (xs.anchor || xs.rels?.length)) {
      xsums.add(xs);
      if (xs.anchor) anchors.add(xs.anchor);
    }
  }
  const keptRels = (holder: RelHolder) => {
    const rels = holder.rels?.filter((r) => anchors.has(r.to));
    return rels?.length ? rels : undefined;
  };
  const marker = (n: MindNode, noTopic = false) => {
    const box = n.box;
    const keepBoxLinks = box && boxes.has(box);
    const sum = n.summary;
    const keepSumLinks = sum && !sum.topic && summaries.has(sum);
    const xs = n.xsummary;
    const keepXsumLinks = xs && xsums.has(xs);
    return formatMarker({
      ...n,
      topicSpan: n.topicOf?.summary?.topic === n ? spanOf(n.topicOf.summary) : n.topicSpan,
      rels: keptRels(n),
      box: box && { ...box, anchor: keepBoxLinks ? box.anchor : undefined, rels: keepBoxLinks ? keptRels(box) : undefined },
      frame: n.frame && { ...n.frame, anchor: undefined, rels: undefined },
      summary: sum && (sum.topic ? sum : { ...sum, anchor: keepSumLinks ? sum.anchor : undefined, rels: keepSumLinks ? keptRels(sum) : undefined }),
      xsummary: xs && { ...xs, anchor: keepXsumLinks ? xs.anchor : undefined, rels: keepXsumLinks ? keptRels(xs) : undefined },
    }, noTopic);
  };
  return nodes.map((n) => subtreeToList(n, "\t", false, marker)).join("");
}

/** 剪贴板文本 → 游离的节点列表：有标题/列表结构就按结构来，纯文本则每行一个节点 */
export function parseClipboard(text: string): MindNode[] {
  const trimmed = normalizeBreaks(text).trim();
  if (!trimmed) return [];
  const mermaid = parseMermaidClipboard(trimmed);
  if (mermaid) return mermaid;
  const quoted = parseQuoteBlocks(trimmed);
  if (quoted) return quoted;
  const doc = parseMarkdown(trimmed, { fallbackTitle: "" });
  if (doc.rootFromHeading) {
    doc.root.parent = null;
    return [doc.root];
  }
  const nodes: MindNode[] = [];
  if (doc.root.note) {
    for (const line of doc.root.note.split("\n")) {
      const t = line.trim();
      if (t) nodes.push(createNode({ parent: null, text: t, kind: "list" }));
    }
  }
  for (const c of doc.root.children) {
    c.parent = null;
    nodes.push(c);
  }
  return nodes;
}

/** PDF 里的选区链接 [[文件.pdf#page=…&selection=…|显示文字]] */
const PDF_SELECTION_RE = /\[\[([^\]|]+\.pdf#[^\]|]*selection=[^\]|]*)(?:\|([^\]]*))?\]\]/i;
/** PDF++ 的截区嵌入 ![[文件.pdf#page=…&rect=…]] */
const PDF_CROP_RE = /!\[\[[^\]|]+\.pdf#[^\]|]*rect=[^\]]*\]\]/i;

/**
 * 整段剪贴板都是引用块（`>` 开头，空行隔开的几块）时，每块合成一个节点，不再一行一个、
 * 拆出一堆只有 `>` 的空节点。PDF++ 复制的选区就是这种：
 *   > [!PDF|yellow] [[书.pdf#page=3&selection=…|书, p.3]]
 *   > > 选中的原文
 * 变成一个节点「原文」，整个链接到 PDF 里那段选区（点它跳回去高亮）。截区嵌入原样做节点（显示裁切的图）。
 * 别的引用块：标注 [!type] 标题 取标题（没标题取类型）、普通引用取第一行做节点，其余做备注。
 * 有一行不是引用就返回 null，按普通 Markdown 解析
 */
function parseQuoteBlocks(text: string): MindNode[] | null {
  const lines = text.split("\n");
  if (!lines.every((l) => !l.trim() || /^ {0,3}>/.test(l))) return null;
  const blocks: string[][] = [];
  let cur: string[] | null = null;
  for (const l of lines) {
    if (!l.trim()) {
      cur = null;
      continue;
    }
    if (!cur) blocks.push((cur = []));
    cur.push(l.replace(/^ {0,3}> ?/, ""));
  }
  const nodes: MindNode[] = [];
  for (const block of blocks) {
    const body = block.join("\n");
    const crop = PDF_CROP_RE.exec(body);
    const sel = PDF_SELECTION_RE.exec(body);
    if (crop && !sel) {
      nodes.push(createNode({ parent: null, text: crop[0], kind: "list" }));
      continue;
    }
    if (sel) {
      // 链接以外的文字就是选中的原文：去掉标注头、内层引用符号、链接本身和链接外面留下的空括号
      const rest = body
        .replace(sel[0], "")
        .replace(/\[![^\]]*\][+-]?/, "")
        .split("\n")
        .map((l) => l.replace(/^(?: {0,3}> ?)+/, "").trim())
        .join(" ")
        .replace(/\(\s*\)|\[\s*\]/g, "")
        .replace(/\s+/g, " ")
        .trim();
      // 显示文字里不能有 ] 和 |，否则链接就断了
      const label = (rest || sel[2] || sel[1]).replace(/\|/g, "/").replace(/\]/g, ")").replace(/\[/g, "(");
      nodes.push(createNode({ parent: null, text: `[[${sel[1]}|${label}]]`, kind: "list" }));
      continue;
    }
    const inner = block.map((l) => l.replace(/^(?: {0,3}> ?)+/, ""));
    const head = /^\[!([^\]]*)\][+-]?\s*(.*)$/.exec(inner[0].trim());
    let title: string;
    let rest: string[];
    if (head) {
      title = head[2].trim() || head[1].split("|")[0].trim();
      rest = inner.slice(1);
    } else {
      const first = inner.findIndex((l) => l.trim());
      if (first < 0) continue;
      title = inner[first].trim();
      rest = inner.slice(first + 1);
    }
    const note = rest.join("\n").trim();
    if (!title && !note) continue;
    nodes.push(createNode({ parent: null, text: title || note.split("\n")[0], kind: "list", note: note && title ? normalizeNote(note) : "" }));
  }
  return nodes.length ? nodes : null;
}

/** CommonMark 里能打断段落的 HTML 块（第 1–6 类）开头的标签名 */
const BLOCK_TAGS =
  "address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul";
const INTERRUPT_RE = new RegExp(
  [
    `^ {0,3}<(?:script|pre|style|textarea)(?:\\s|>|$)`,
    `^ {0,3}<(?:!--|\\?|![A-Za-z]|!\\[CDATA\\[)`,
    `^ {0,3}</?(?:${BLOCK_TAGS})(?:\\s|/?>|$)`,
    "^ {0,3}(?:```|~~~)",
    "^ {0,3}>",
    "^ {0,3}([-*_])(?:[ \\t]*\\1){2,}[ \\t]*$",
  ].join("|"),
  "i",
);

/**
 * 这一行会不会另起一个块：HTML 块（如 <!-- 注释 -->）、代码围栏、引用、分隔线。
 * 这些紧跟在列表项后面也不是它的懒续行，而是结束了列表、属于外面那一层 ——
 * 归进列表项的话，写回时会被缩进进列表项里，渲染出来就变了（比如 Fav Sync 的 <!-- fav-sync:end --> 被挪进最后一项）
 */
export function interruptsParagraph(line: string): boolean {
  return INTERRUPT_RE.test(line);
}

/** 文本里的标题文字（Obsidian 链接 [[笔记#标题]] 用的那个），代码围栏里的不算 */
export function headingTexts(src: string): string[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  let start = 0;
  if (lines[0] === "---") {
    const end = lines.findIndex((l, i) => i > 0 && /^---[ \t]*$/.test(l));
    if (end > 0) start = end + 1;
  }
  return tokenize(lines.slice(start)).flatMap((t) => (t.t === "heading" ? [t.text.replace(/[ \t]+#+[ \t]*$/, "").trim()] : []));
}

/**
 * 写回前后标题文字的变化里，哪些只是去掉了行末的 %%标记%%（老写法迁到新写法）：旧标题 → 新标题。
 * 别的笔记里 [[笔记#旧标题]] 的链接要跟着改，不然就断了
 */
export function strippedMarkerRenames(before: string, after: string): Map<string, string> {
  const old = headingTexts(before);
  const now = new Set(headingTexts(after));
  const out = new Map<string, string>();
  for (const h of old) {
    if (!h.includes("%%") || now.has(h)) continue;
    const clean = h.replace(/[ \t]*%%(?:[^%]|%(?!%))*?%%[ \t]*$/, "").trim();
    if (clean && clean !== h && now.has(clean)) out.set(h, clean);
  }
  return out;
}

export interface ParseOptions {
  /** 没有一级标题时用作根节点标签（通常是文件名） */
  fallbackTitle?: string;
  style?: Partial<DocStyle>;
  /** 传进来就记下每个节点在源文本里的行号（0 起，含 frontmatter） */
  lines?: Map<MindNode, number>;
  /** 唯一的一级标题升格为中心主题（默认）；false 时中心主题始终是 fallbackTitle，一级标题作为它的子节点 */
  rootFromH1?: boolean;
  /** 只把标题当节点：列表照原样算进它所在标题的备注（写回时一字不动） */
  headingsOnly?: boolean;
  /** 设置「列表项下的备注写成引用块」：整段都是 > 开头的列表项备注读进来时去掉一层 >，写回时每行再加上 */
  quoteListNotes?: boolean;
  /** 带 %%hide%% 的节点也留在树里（「显示隐藏的节点」）；默认摘出去，不显示 */
  showHidden?: boolean;
}

/** 节点路径和行号互查时要和视图用同一套规则（根节点、只认标题、隐藏节点），否则路径对不上 */
export type RootRule = Pick<ParseOptions, "rootFromH1" | "headingsOnly" | "showHidden" | "quoteListNotes">;

export function parseMarkdown(src: string, opts: ParseOptions = {}): MindDoc {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  if (lines.length && lines[lines.length - 1] === "") lines.pop();

  let frontmatter = "";
  let start = 0;
  if (lines[0] === "---") {
    const end = lines.findIndex((l, i) => i > 0 && /^---[ \t]*$/.test(l));
    if (end > 0) {
      frontmatter = lines.slice(0, end + 1).join("\n");
      start = end + 1;
    }
  }
  const foldIds = isEnhancingFrontmatter(frontmatter);

  const tokens = tokenize(lines.slice(start));

  // 只把标题当节点：整篇一个标题都没有、只有列表时不管这个设置，列表照样是节点，不然整张图是空的
  const headingsOnly = !!opts.headingsOnly && (tokens.some((t) => t.t === "heading") || !tokens.some((t) => t.t === "list"));

  // 根节点先按合成处理，若第一个标题是唯一的 H1 就升格为根
  const root = createNode({ parent: null, kind: "heading", level: 0, text: opts.fallbackTitle ?? "" });
  const h1Count = tokens.filter((t) => t.t === "heading" && t.level === 1).length;
  const firstHeading = tokens.find((t) => t.t === "heading");
  const rootFromHeading = (opts.rootFromH1 ?? true) && h1Count === 1 && firstHeading?.t === "heading" && firstHeading.level === 1;

  const preamble: string[] = [];
  const headingStack: MindNode[] = [root];
  let listStack: { indent: number; node: MindNode }[] = [];
  const noteBuf = new Map<MindNode, string[]>();
  const tailBuf = new Map<MindNode, string[]>();
  const leadBuf = new Map<MindNode, string[]>();
  let target: { node: MindNode; buf: Map<MindNode, string[]> } = { node: root, buf: noteBuf };
  let seenRoot = false;
  let prevWasBlank = true;
  let lastListItem: MindNode | null = null;

  const push = (t: { node: MindNode; buf: Map<MindNode, string[]> }, line: string) => {
    const arr = t.buf.get(t.node) ?? [];
    arr.push(line);
    t.buf.set(t.node, arr);
  };

  const indents: string[] = [];
  const bullets: string[] = [];
  let blankBeforeList: boolean | null = null;
  let prevTokenWasHeading = false;
  let blankSinceHeading = false;
  // 标题紧跟在上一个节点行（标题、它的标记行、列表项）后面时，原文中间空没空行，数一数按多的来。
  // 中心主题后面、备注和段落后面的不算：那里空一行是另一回事
  let afterNode = false;
  let blankSinceNode = false;
  let headingGaps = 0;
  let headingTight = 0;

  for (let ti = 0; ti < tokens.length; ti++) {
    let tok = tokens[ti];
    // CommonMark：不从 1 开始的有序列表、空的列表项不能打断段落，新开列表时紧跟在一行文字后面就只是那段文字的续行。
    // 不照这条认，删掉「1.」之后剩下的「2. 3.」挨着上面的文字写回，渲染出来列表就没了，我们却以为还是列表。
    // 已经在列表里（同一个列表的下一项、备注后面的下一项）不受这条限制
    if (tok.t === "list" && !listStack.length && cannotInterrupt(tok, tokens[ti - 1])) {
      // 改写回 tokens：下一行的「3.」看到的前一行就是文字，同样算续行
      tok = tokens[ti] = { t: "line", raw: tok.raw };
    }
    // 只把标题当节点：列表项就是普通的一行，跟着段落进标题的备注
    if (tok.t === "list" && headingsOnly) tok = tokens[ti] = { t: "line", raw: tok.raw };
    // tokenize 一行出一个 token，所以 token 序号加上 frontmatter 的行数就是源文本行号
    const lineNo = start + ti;
    if (tok.t === "heading") {
      if (afterNode) {
        if (blankSinceNode) headingGaps++;
        else headingTight++;
      }
      // Enhancing Mindmap 的文件：标题行尾的 ^id 是折叠
      const fid = foldIds ? splitFoldId(tok.text) : { text: tok.text };
      const split = splitMarker(fid.text);
      const { text } = split;
      let { marker } = split;
      if (fid.foldId) marker = { ...marker, folded: true };
      // 标题的标记写在下一行（只有 %%…%% 的一行）：标题行保持干净，[[笔记#标题]] 的链接才对得上。
      // 老写法（标记在标题行末尾）照样认；两处都有时以下一行为准
      // Obsidian 原生给标题写块 ID 是在标题下方空一行单独写 ^id（之后再空一行接标记或正文）；
      // 标题和标记行之间空了行也认（Linter 这类插件会在标题后面自动加空行），空了几行记下来，写回时照样空
      let k = ti + 1;
      while (tokens[k]?.t === "line" && (tokens[k] as { raw: string }).raw.trim() === "") k++;
      let blockId: string | undefined;
      const maybeId = tokens[k];
      if (maybeId?.t === "line") {
        const bm = /^[ \t]{0,3}\^([A-Za-z0-9-]+)[ \t]*$/.exec(maybeId.raw);
        const afterId = tokens[k + 1];
        if (bm && (!afterId || (afterId.t === "line" && afterId.raw.trim() === ""))) {
          blockId = bm[1];
          ti = k;
          k++;
          while (tokens[k]?.t === "line" && (tokens[k] as { raw: string }).raw.trim() === "") k++;
        }
      }
      const next = tokens[k];
      let markerGap = 0;
      if (next?.t === "line" && next.raw.trim() !== "") {
        const own = splitMarker(next.raw.trim());
        if (own.text === "" && ((!blockId && k === ti + 1) || Object.keys(own.marker).length)) {
          marker = mergeMarker(marker, own.marker);
          markerGap = blockId ? 0 : k - ti - 1;
          ti = k;
        }
      }
      if (!seenRoot && rootFromHeading) {
        seenRoot = true;
        root.text = text;
        root.color = marker.color;
        root.borderColor = marker.borderColor;
        root.borderWidth = marker.borderWidth;
        root.borderStyle = marker.borderStyle;
        root.folded = marker.folded;
        root.foldId = fid.foldId;
        root.blockId = blockId;
        root.box = marker.box;
        root.summary = marker.summary;
        root.width = marker.width;
        root.textScale = marker.textScale;
        root.imgSide = marker.imgSide;
        // 中心主题上的 float、hide 没有意义，但原样保留，写回不改用户的文本
        root.float = marker.float;
        root.frame = marker.frame;
        root.hidden = marker.hidden;
        root.table = marker.table;
        root.progress = marker.progress;
        root.numbered = marker.num;
        root.numStyle = marker.numStyle;
        root.callout = marker.callout;
        root.calloutColor = marker.calloutColor;
        root.anchor = marker.anchor;
        root.rels = marker.rels;
        root.markerGap = markerGap || undefined;
        root.level = 1;
        root.kind = "heading";
        opts.lines?.set(root, lineNo);
        // 根之前的文本是 preamble
        const pre = noteBuf.get(root) ?? [];
        preamble.push(...pre);
        noteBuf.delete(root);
        target = { node: root, buf: noteBuf };
        afterNode = false;
      } else {
        while (headingStack.length > 1 && headingStack[headingStack.length - 1].level >= tok.level) headingStack.pop();
        const parent = headingStack[headingStack.length - 1];
        const node = createNode({ parent, kind: "heading", level: tok.level, text, color: marker.color, borderColor: marker.borderColor, borderWidth: marker.borderWidth, borderStyle: marker.borderStyle, folded: marker.folded, box: marker.box, summary: marker.summary, width: marker.width, textScale: marker.textScale, imgSide: marker.imgSide, side: marker.side, layout: marker.layout, review: marker.review, reviewId: marker.reviewId, float: marker.float, frame: marker.frame, callout: marker.callout, calloutColor: marker.calloutColor, hidden: marker.hidden, table: marker.table, progress: marker.progress, numbered: marker.num, numStyle: marker.numStyle, anchor: marker.anchor, rels: marker.rels, xsummary: marker.xsummary, topicSpan: marker.summaryTopic, blockId, foldId: fid.foldId });
        if (markerGap) node.markerGap = markerGap;
        parent.children.push(node);
        headingStack.push(node);
        opts.lines?.set(node, lineNo);
        target = { node, buf: noteBuf };
        afterNode = true;
      }
      listStack = [];
      lastListItem = null;
      prevWasBlank = false;
      prevTokenWasHeading = true;
      blankSinceHeading = false;
      blankSinceNode = false;
      continue;
    }

    if (tok.t === "list") {
      const indent = indentWidth(tok.ws);
      while (listStack.length && listStack[listStack.length - 1].indent >= indent) listStack.pop();
      const parent = listStack.length ? listStack[listStack.length - 1].node : headingStack[headingStack.length - 1];
      const split = splitBlockId(tok.text);
      let { blockId } = split;
      const { text, marker } = splitMarker(split.text);
      // Enhancing Mindmap 的文件：小写的 ^id 是折叠，不当块 id
      let foldId: string | undefined;
      if (foldIds && blockId && /^[a-z0-9-]+$/.test(blockId)) {
        foldId = blockId;
        blockId = undefined;
        marker.folded = true;
      }
      const node = createNode({ parent, kind: "list", level: 0, text, color: marker.color, borderColor: marker.borderColor, borderWidth: marker.borderWidth, borderStyle: marker.borderStyle, folded: marker.folded, box: marker.box, summary: marker.summary, width: marker.width, textScale: marker.textScale, imgSide: marker.imgSide, side: marker.side, layout: marker.layout, review: marker.review, reviewId: marker.reviewId, float: marker.float, frame: marker.frame, callout: marker.callout, calloutColor: marker.calloutColor, hidden: marker.hidden, table: marker.table, progress: marker.progress, numbered: marker.num, numStyle: marker.numStyle, anchor: marker.anchor, rels: marker.rels, xsummary: marker.xsummary, topicSpan: marker.summaryTopic, bullet: tok.bullet, blockId, foldId });
      if (/\S {2,}$/.test(tok.text)) node.hardBreak = true;
      // 父节点的子节点后面先来了一段文字、接着又来列表项：那段文字夹在两个列表项之间，是这一项的前置段落
      const pending = tailBuf.get(parent);
      if (pending?.some((l) => l.trim() !== "")) {
        leadBuf.set(node, pending);
        tailBuf.delete(parent);
      }
      parent.children.push(node);
      listStack.push({ indent, node });
      opts.lines?.set(node, lineNo);
      target = { node, buf: noteBuf };
      lastListItem = node;
      if (tok.ws) indents.push(tok.ws);
      bullets.push(tok.bullet);
      if (prevTokenWasHeading && blankBeforeList === null) blankBeforeList = blankSinceHeading;
      prevWasBlank = false;
      prevTokenWasHeading = false;
      afterNode = true;
      blankSinceNode = false;
      continue;
    }

    const raw = tok.raw;
    const blank = raw.trim() === "";
    if (blank) {
      push(target, "");
      prevWasBlank = true;
      if (prevTokenWasHeading) blankSinceHeading = true;
      if (afterNode) blankSinceNode = true;
      continue;
    }
    prevTokenWasHeading = false;
    afterNode = false;
    if (listStack.length) {
      const indent = indentWidth(leadingWs(raw));
      if (!prevWasBlank && lastListItem && !interruptsParagraph(raw)) {
        // 紧跟在列表项后面的非空行：懒延续，归该项（能打断段落的块不算，见 interruptsParagraph）。
        // 接在子列表后面那段文字、代码块的后面时，跟着那一段走：归进备注就拆成两截，写回去顺序也反了
        push(target, raw);
      } else {
        while (listStack.length && listStack[listStack.length - 1].indent >= indent) listStack.pop();
        if (listStack.length) {
          const item = listStack[listStack.length - 1].node;
          lastListItem = item;
          // 已经有子列表了：这段在子列表后面，不是备注（备注写在子列表前面，归过去顺序就反了）
          target = { node: item, buf: item.children.length ? tailBuf : noteBuf };
          push(target, raw);
        } else {
          lastListItem = null;
          target = { node: headingStack[headingStack.length - 1], buf: tailBuf };
          push(target, raw);
        }
      }
    } else {
      push(target, raw);
    }
    prevWasBlank = false;
  }

  // 把缓冲区落到节点上
  const finalize = (node: MindNode) => {
    const n = noteBuf.get(node);
    if (n) node.note = joinNote(node.kind === "list" ? dedent(trimBlankLines(n)) : n);
    if (node.note && node.kind === "list" && opts.quoteListNotes) node.note = unquoteListNote(node.note);
    // 列表项的 tail / lead 带着所在层的缩进，去掉；标题下的不缩进
    const plain = (lines: string[], inList: boolean) => joinNote(inList ? dedent(trimBlankLines(lines)) : lines);
    const t = tailBuf.get(node);
    if (t) node.tail = plain(t, node.kind === "list");
    const l = leadBuf.get(node);
    if (l) node.lead = plain(l, node.parent?.kind === "list");
    for (const c of node.children) finalize(c);
  };
  finalize(root);

  if (!rootFromHeading) {
    const minLevel = root.children.reduce((m, c) => (c.kind === "heading" ? Math.min(m, c.level) : m), 7);
    root.level = minLevel === 7 ? 1 : minLevel - 1;
  }
  // 隐藏的节点摘出去（中心主题不算）；它们的行号也去掉，那几行算前面的节点。
  // 放在算根节点级别之后：最高一级的标题全隐藏了，写回的级别也不能变
  // 带 %%summary-topic%% 的节点挂成概要主题；要在摘隐藏节点之前，跨度按文件里的兄弟算
  attachSummaryTopics(root);
  fixTopics(root);
  // 列表子节点全是有序列表（1. 2. 3.）的一组：这组带编号
  walkAll(root, (n) => {
    if (n.numbered) return;
    const lists = n.children.filter((c) => c.kind === "list");
    if (lists.length && lists.every((c) => orderedBullet(c.bullet))) n.numbered = true;
  });
  unifyFrames(root);
  if (!opts.showHidden) stripHidden(root, (n) => opts.lines?.delete(n));

  const style: DocStyle = {
    ...DEFAULT_STYLE,
    ...opts.style,
    indent: detectIndent(indents) ?? opts.style?.indent ?? DEFAULT_STYLE.indent,
    bullet: mostCommon(bullets.filter((b) => /^[-*+]$/.test(b))) ?? opts.style?.bullet ?? DEFAULT_STYLE.bullet,
    blankBeforeList: blankBeforeList ?? opts.style?.blankBeforeList ?? DEFAULT_STYLE.blankBeforeList,
    // 一样多（或没有可比的）时保持插件原来的写法：空一行
    blankBeforeHeading: headingGaps + headingTight ? headingGaps >= headingTight : (opts.style?.blankBeforeHeading ?? DEFAULT_STYLE.blankBeforeHeading),
    headingsOnly: headingsOnly || undefined,
    quoteListNotes: opts.quoteListNotes || undefined,
    foldIds: foldIds || undefined,
  };

  return { root, frontmatter, preamble: joinNote(preamble), rootFromHeading, style };
}

function detectIndent(samples: string[]): string | null {
  if (!samples.length) return null;
  if (samples.some((s) => s.includes("\t"))) return "\t";
  const min = Math.min(...samples.map((s) => s.length));
  return " ".repeat(Math.max(1, min));
}

function mostCommon(items: string[]): string | null {
  if (!items.length) return null;
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i, (counts.get(i) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

export function serializeMarkdown(doc: MindDoc): string {
  normalizeBoxes(doc.root);
  fixTopics(doc.root);
  normalizeKinds(doc);
  const out: string[] = [];
  const ensureBlank = () => {
    // 列表最后一项后面的 listGap 空白行：列表到这里结束了，换成真正的空行
    if (out.length && out[out.length - 1].trim() === "") out[out.length - 1] = "";
    else if (out.length) out.push("");
  };
  const pushBlock = (text: string) => {
    if (!text) return;
    out.push(...text.split("\n"));
  };

  if (doc.frontmatter) out.push(...doc.frontmatter.split("\n"));
  if (doc.preamble) {
    ensureBlank();
    pushBlock(doc.preamble);
  }

  const { style } = doc;
  // 多个自由主题的外框：标题只写在笔记里第一个成员上（列表子节点先于标题子节点写出，顺序照写出的来）
  const frameHolders = new Set<MindNode>();
  {
    const kids = fileChildren(doc.root);
    const seen = new Set<string>();
    for (const c of [...kids.filter((k) => k.kind !== "heading"), ...kids.filter((k) => k.kind === "heading")]) {
      if (!c.frame || seen.has(c.frame.id)) continue;
      seen.add(c.frame.id);
      frameHolders.add(c);
    }
  }
  const frameTitle = (node: MindNode) => !node.frame || frameHolders.has(node);
  // Enhancing Mindmap 的文件：折叠写成行尾 ^id（沿用读进来的 id，列表项原有块 id 就用它），标记里不写 fold
  const markerOf = (node: MindNode): MindNode => (style.foldIds && node.folded ? { ...node, folded: false } : node);
  const foldSuffix = (node: MindNode): string => {
    if (!style.foldIds || !node.folded) return "";
    node.foldId ??= node.blockId ?? newBlockId();
    return ` ^${node.foldId}`;
  };
  // 最近写出的节点行（标题连同标记行、列表项）是谁、写完时 out 有多长：之后没再写别的，下一个标题就是紧跟着它
  let lastNode: MindNode | null = null;
  let nodeEnd = -1;

  const emitHeading = (node: MindNode, level: number) => {
    // 原文标题习惯紧挨着写时，紧跟在节点后面的标题不空行；中心主题后面、备注段落后面、带块 ID 的标题后面照样空一行
    const tight = !style.blankBeforeHeading && out.length === nodeEnd && lastNode !== doc.root && !(lastNode?.kind === "heading" && lastNode.blockId);
    if (!tight) ensureBlank();
    out.push(`${"#".repeat(level)} ${node.text}${foldSuffix(node)}`.trimEnd());
    const headingBlockId = !(style.foldIds && node.folded) && node.blockId ? node.blockId : undefined;
    if (headingBlockId) {
      out.push("");
      out.push(`^${headingBlockId}`);
    }
    // 标记单独一行写在标题下面，不进标题文字（见解析处的说明）；有块 ID 时前后都要空行
    const marker = formatMarker(markerOf(node), false, frameTitle(node)).trim();
    if (marker) {
      if (headingBlockId) out.push("");
      // 原文标题和标记行之间空了行（Linter 加的）：照样空
      else for (let i = 0; i < (node.markerGap ?? 0); i++) out.push("");
      out.push(marker);
    }
    lastNode = node;
    nodeEnd = out.length;
    if (node.note) {
      ensureBlank();
      pushBlock(normalizeNote(node.note, false, style.headingsOnly));
    }
    const kids = fileChildren(node);
    const headingKids = kids.filter((c) => c.kind === "heading" && level < maxHeading());
    // 列表子节点先于标题子节点写出（标题会吞掉后面所有列表，顺序只能如此）
    const listKids = kids.filter((c) => !headingKids.includes(c));
    if (listKids.length) {
      if (node.note || style.blankBeforeList || headingBlockId) ensureBlank();
      for (const c of listKids) emitList(c, 0);
    }
    if (node.tail) {
      ensureBlank();
      pushBlock(normalizeNote(node.tail, false, style.headingsOnly));
    }
    for (const c of headingKids) emitHeading(c, level + 1);
  };

  /** 一段属于某一层的文字（列表项里的要缩进到那一层），前后空一行，和列表分开 */
  const emitBlock = (text: string, depth: number) => {
    ensureBlank();
    for (const l of normalizeNote(text, depth > 0).split("\n")) out.push(l === "" ? "" : `${style.indent.repeat(depth)}${l}`);
    ensureBlank();
  };

  /**
   * 编号组里列表项的项目符号：按顺序从起始数字往下写；原文整组都写成同一个数字（全是 1.）的照旧。
   * 没改过的笔记写回来和原文一样
   */
  const numbered = new Map<MindNode, string[]>();
  const numberedBullet = (node: MindNode): string | null => {
    const p = node.parent;
    if (!p?.numbered || node.kind !== "list") return null;
    let list = numbered.get(p);
    if (!list) {
      const kids = fileChildren(p).filter((c) => c.kind === "list");
      const ord = kids.map((c) => orderedBullet(c.bullet));
      const start = ord[0]?.n ?? 1;
      const delim = ord.find(Boolean)?.delim ?? ".";
      const lazy = kids.length > 1 && ord.every((o) => o && o.n === ord[0]!.n);
      const pad = ord[0]?.pad ?? 0;
      list = kids.map((_, i) => `${String(lazy ? start : start + i).padStart(pad, "0")}${delim}`);
      numbered.set(p, list);
      kids.forEach((c, i) => numberedIdx.set(c, i));
    }
    const i = numberedIdx.get(node);
    return i === undefined ? null : list[i];
  };
  const numberedIdx = new Map<MindNode, number>();

  const emitList = (node: MindNode, depth: number) => {
    if (node.lead) emitBlock(node.lead, depth);
    const bullet = numberedBullet(node) ?? (node.bullet || style.bullet);
    const blockId = style.foldIds && node.folded ? foldSuffix(node) : node.blockId ? ` ^${node.blockId}` : "";
    // 没有文字的节点（只放了表格）：标记紧跟在项目符号后面，不留两个空格
    const marker = node.text ? formatMarker(markerOf(node), false, frameTitle(node)) : formatMarker(markerOf(node), false, frameTitle(node)).trimStart();
    const line = `${bullet} ${node.text}${marker}${blockId}`.trimEnd();
    // 空节点留着项目符号后面的空格：只写一个「-」读回来不是列表项（缩进在上一项下面时还会被当成标题的下划线），节点就丢了
    out.push(style.indent.repeat(depth) + (line === bullet ? `${bullet} ` : line) + (node.hardBreak ? "  " : ""));
    lastNode = node;
    nodeEnd = out.length;
    if (node.note) {
      let note = normalizeNote(node.note);
      // 设置「列表项下的备注写成引用块」：每行前加 >（节点表格不包，不然节点里认不出表格）
      const plainNote = note;
      if (doc.style.quoteListNotes && !(node.table && note.startsWith("|"))) note = quoteListNote(note);
      const quoted = note !== plainNote;
      const noteIndent = style.indent.repeat(depth + 1);
      // 节点里的表格（%%table%%）：列表项和表格之间空一行，没装表格插件时 Obsidian 的阅读视图才认得出是表格
      // 插件自己插进列表中间的空行都写成「只有备注缩进的空白行」（listGap）：Markdown 里一样是空行，
      // 但 Outliner 这类插件把真正的空行当列表结束，上下移动跨不过去
      if (node.table && note.startsWith("|")) out.push(noteIndent);
      for (const l of note.split("\n")) out.push(l === "" ? "" : `${noteIndent}${l}`);
      // 包成标注块、引用块的备注后面空一行：实时预览会把缩进的引用块后面紧跟的列表项（子节点、兄弟）也算进引用块
      if (isEscapedNote(note) || quoted) out.push(noteIndent);
    }
    for (const c of fileChildren(node)) emitList(c, depth + 1);
    if (node.tail) emitBlock(node.tail, depth + 1);
  };

  const root = doc.root;
  if (doc.rootFromHeading) {
    emitHeading(root, 1);
  } else {
    if (root.note) {
      ensureBlank();
      pushBlock(normalizeNote(root.note, false, style.headingsOnly));
    }
    const level = Math.max(1, root.level + 1);
    const rootKids = fileChildren(root);
    const headingKids = rootKids.filter((c) => c.kind === "heading");
    const listKids = rootKids.filter((c) => c.kind !== "heading");
    if (listKids.length) {
      if (root.note) ensureBlank();
      for (const c of listKids) emitList(c, 0);
    }
    if (root.tail) {
      ensureBlank();
      pushBlock(normalizeNote(root.tail, false, style.headingsOnly));
    }
    for (const c of headingKids) emitHeading(c, Math.min(level, maxHeading()));
  }

  while (out.length && out[out.length - 1].trim() === "") out.pop();
  return out.join("\n") + "\n";
}

/** 让树里每个节点的 kind/level 与其位置一致：标题不能深过 6 级（Extended Headings 开着时到它的上限），标题下的列表保持列表 */
export function normalizeKinds(doc: MindDoc): void {
  const fix = (node: MindNode, parentLevel: number, parentIsHeading: boolean) => {
    if (node.kind === "heading") {
      if (!parentIsHeading || parentLevel >= maxHeading()) node.kind = "list";
      else node.level = parentLevel + 1;
    }
    for (const c of fileChildren(node)) fix(c, node.level, node.kind === "heading");
  };
  const rootLevel = doc.rootFromHeading ? 1 : doc.root.level;
  doc.root.level = rootLevel;
  for (const c of fileChildren(doc.root)) fix(c, rootLevel, true);
}

/**
 * 中心主题是补出来的（内容里没有唯一的一级标题），又给它起了名字时，把它升格成一级标题写出去，
 * 原来的标题跟着各降一级。没有文件名可用的地方（代码块）要靠这个，否则名字写不回去，下次重画就丢了（#26）。
 * "noop"：本来就有一级标题、或者没起名字；"full"：已经用到六级标题，降一级会超过上限，不改
 */
export function promoteRoot(doc: MindDoc): "ok" | "noop" | "full" {
  if (doc.rootFromHeading || !doc.root.text.trim()) return "noop";
  let full = false;
  // 升格后中心主题是 1 级；原来的标题按它们在树里的深度往下排。原来就因为太深而写成列表的不算
  const kidsLevel = (node: MindNode, oldLevel: number, newLevel: number) => {
    for (const c of fileChildren(node)) {
      if (c.kind !== "heading" || oldLevel >= maxHeading()) continue;
      if (newLevel + 1 > maxHeading()) full = true;
      kidsLevel(c, oldLevel + 1, newLevel + 1);
    }
  };
  kidsLevel(doc.root, doc.root.level, 1);
  if (full) return "full";
  doc.rootFromHeading = true;
  doc.root.level = 1;
  return "ok";
}

/** 把某个节点的整层兄弟统一改成标题或列表；返回是否可行 */
export function convertLevelKind(node: MindNode, kind: NodeKind, style: DocStyle): boolean {
  const parent = node.parent;
  if (!parent) return false;
  if (kind === "heading") {
    if (parent.kind !== "heading" || parent.level + 1 > maxHeading()) return false;
    for (const c of parent.children) {
      c.kind = "heading";
      c.level = parent.level + 1;
    }
  } else {
    for (const c of parent.children) c.kind = "list";
  }
  void style;
  return true;
}

/** 整篇转换时，第 level 级能不能写成标题：和新建节点一样，受设置「标题的最深级别」管 */
function headingFits(level: number, style: DocStyle): boolean {
  return level <= Math.min(maxHeading(), style.maxHeadingLevel);
}

/** 整篇里有没有能转成 kind 的节点（没有就不给「整篇转为……」） */
export function canConvertAll(doc: MindDoc, kind: NodeKind): boolean {
  let found = false;
  const visit = (node: MindNode) => {
    for (const c of fileChildren(node)) {
      if (kind === "list" ? c.kind === "heading" : c.kind === "list" && node.kind === "heading" && headingFits(node.level + 1, doc.style)) found = true;
      if (!found) visit(c);
    }
  };
  visit(doc.root);
  return found;
}

/**
 * 整篇在标题和列表之间转换，中心主题不动。转成标题时只转到「标题的最深级别」，更深的还是列表。
 * 树的结构、文字、标记都不变；夹在子节点之间、后面的段落（lead / tail）换了写法没有原来的位置可放时，跟着最近的一段走，不丢
 */
export function convertAllKinds(doc: MindDoc, kind: NodeKind): boolean {
  if (!canConvertAll(doc, kind)) return false;
  const toList = (node: MindNode) => {
    const kids = fileChildren(node);
    const first = kids.find((c) => c.kind === "heading");
    if (first) {
      // 标题写法里 tail 在列表子节点和标题子节点中间，都成了列表就是第一个标题子节点的前置段落
      if (node.tail) {
        first.lead = node.tail;
        node.tail = "";
      }
      for (const c of kids) {
        if (c.kind !== "heading") continue;
        c.kind = "list";
        c.level = 0;
        c.markerGap = undefined;
        // 标题末尾的 ^id 是写在文字里的，列表项单独记；已有独立 ^id（标题下方空一行写的）也保留
        const id = splitBlockId(c.text);
        c.text = id.text;
        c.blockId = id.blockId ?? c.blockId;
      }
    }
    kids.forEach(toList);
  };
  const toHeadings = (node: MindNode) => {
    const kids = fileChildren(node);
    const level = node.level + 1;
    const lists = node.kind === "heading" && headingFits(level, doc.style) ? kids.filter((c) => c.kind === "list") : [];
    if (lists.length) {
      // 中心主题是文件名时没处写 %%num%%：编号直接写进标题文字
      if (node === doc.root && !doc.rootFromHeading && node.numbered) {
        const labels = lists.map((c) => numberLabel(c));
        lists.forEach((c, i) => {
          if (labels[i]) c.text = `${labels[i]} ${c.text}`.trimEnd();
        });
        node.numbered = undefined;
        node.numStyle = undefined;
      }
      // 子标题之间、后面的段落会被算进上一个子标题，所以都挪到父节点的备注里
      const loose = [...lists.map((c) => c.lead), node.tail].filter(Boolean);
      if (loose.length) node.note = [node.note, ...loose.map((l) => normalizeNote(l, false))].filter(Boolean).join("\n\n");
      node.tail = "";
      for (const c of lists) {
        c.lead = "";
        toHeading(c, level);
        // 标题行末尾的 # 会被当成收尾的记号吃掉
        c.text = c.text.replace(/(^|[ \t])(#+)$/, "$1\\$2");
      }
    }
    kids.forEach(toHeadings);
  };
  (kind === "list" ? toList : toHeadings)(doc.root);
  return true;
}

export function frontmatterValue(frontmatter: string, key: string): string | null {
  const re = new RegExp(`^${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:[ \\t]*(.*?)[ \\t]*$`, "m");
  const m = re.exec(frontmatter);
  if (!m) return null;
  const raw = m[1];
  // 带引号的值取引号里面的；不带引号的，按 YAML 的规矩去掉行尾 ` # 注释`（README 的示例就这么写，Obsidian 的属性面板也这样读）
  const q = /^(["'])(.*)\1(?:[ \t]+#.*)?$/.exec(raw);
  if (q) return q[2];
  return raw.replace(/[ \t]+#.*$/, "").replace(/^["']|["']$/g, "");
}

/** 设置或替换 frontmatter 里的一个标量键 */
export function setFrontmatterValue(frontmatter: string, key: string, value: string | null): string {
  const lines = frontmatter ? frontmatter.split("\n") : ["---", "---"];
  const body = lines.slice(1, -1).filter((l) => !new RegExp(`^${key}:`).test(l));
  if (value !== null) body.push(`${key}: ${value}`);
  if (body.length === 0) return "";
  return ["---", ...body, "---"].join("\n");
}

/**
 * 新建脑图的模板：替换 {{title}} {{date}} {{time}}，也认 {{date:YYYY-MM-DD}} 这种带格式的写法，
 * 和核心插件「模板」一样；format 按 moment 的格式串出日期。其余文字原样保留（Templater 的 <% %> 交给它自己处理）
 */
export function fillTemplate(template: string, title: string, format: (pattern: string) => string): string {
  return template.replace(/\{\{\s*(title|date|time)\s*(?::([^}]*))?\}\}/gi, (_, key: string, pattern?: string) => {
    const k = key.toLowerCase();
    if (k === "title") return title;
    return format(pattern?.trim() || (k === "date" ? "YYYY-MM-DD" : "HH:mm"));
  });
}

/** 往文本的 frontmatter 里补上几个键（没有 frontmatter 就新建一个）；keep 里的键已经有了就不动 */
export function withFrontmatter(content: string, values: [key: string, value: string][], keep: string[] = []): string {
  const m = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(content);
  let fm = m ? m[0].replace(/\r?\n$/, "").replace(/\r\n/g, "\n") : "";
  const rest = m ? content.slice(m[0].length) : content;
  for (const [key, value] of values) {
    if (keep.includes(key) && frontmatterValue(fm, key) !== null) continue;
    fm = setFrontmatterValue(fm, key, value);
  }
  return `${fm}\n${m ? "" : "\n"}${rest}`;
}

// ---------- 节点 ⇄ 行号 ----------
// 脑图和 Markdown 之间来回跳：节点用路径（pathOf）标识，按同一份文本重新解析一遍就能对上行号

/** 路径对应的节点在文本里的行号（0 起）；没有一级标题时根节点没有自己的行，给正文第一行 */
export function lineOfPath(src: string, path: string, rule: RootRule = {}): number | null {
  const lines = new Map<MindNode, number>();
  const doc = parseMarkdown(src, { lines, ...rule });
  const node = findByPath(doc.root, path);
  if (!node) return null;
  const line = lines.get(node);
  if (line !== undefined) return line;
  if (node === doc.root) return doc.frontmatter ? doc.frontmatter.split("\n").length : 0;
  return null;
}

/** 某一行属于哪个节点（节点行，或它下面的备注 / 段落）；在 frontmatter 或第一个节点之前返回 null */
export function pathAtLine(src: string, line: number, rule: RootRule = {}): string | null {
  const lines = new Map<MindNode, number>();
  parseMarkdown(src, { lines, ...rule });
  let best: MindNode | null = null;
  let bestLine = -1;
  for (const [node, l] of lines) {
    if (l <= line && l > bestLine) {
      best = node;
      bestLine = l;
    }
  }
  return best ? pathOf(best) : null;
}

/**
 * Markdown 跟着脑图折叠用：文本里每个节点所在的行，以及折叠着（%%fold%%、有子节点）的节点要折起来的行范围
 * [from, to]（0 起，含两端）：从节点那一行到它整个分支（连同备注）最后一个非空行。根节点不折。
 * paths 是折叠着的节点路径，内容没变、只是行号挪了的时候靠它判断要不要重新应用
 */
export function foldPlan(
  src: string,
  rule: RootRule = {},
): { nodeLines: Set<number>; lineOf: Map<string, number>; folds: { from: number; to: number }[]; paths: string[] } {
  const lines = new Map<MindNode, number>();
  parseMarkdown(src, { lines, ...rule });
  const text = src.split("\n");
  const sorted = [...lines.entries()].sort((a, b) => a[1] - b[1]);
  const folds: { from: number; to: number }[] = [];
  const paths: string[] = [];
  for (const [node, from] of sorted) {
    if (!node.folded || !node.parent || !node.children.length) continue;
    // 分支到下一个不在它下面的节点为止；后面没有了就到文末
    const next = sorted.find(([n, l]) => l > from && n !== node && !isAncestor(node, n));
    let to = (next ? next[1] : text.length) - 1;
    while (to > from && !text[to].trim()) to--;
    if (to <= from) continue;
    folds.push({ from, to });
    paths.push(pathOf(node));
  }
  const lineOf = new Map<string, number>();
  for (const [node, l] of sorted) lineOf.set(pathOf(node), l);
  return { nodeLines: new Set(lines.values()), lineOf, folds, paths };
}

/** 全局搜索打开文件时传的 { match: { content, matches: [[起, 止], …] } }：第一处匹配在第几行（从 0 数） */
export function matchLine(state: unknown): number | null {
  const m = (state as { match?: { content?: unknown; matches?: unknown } } | null)?.match;
  if (!m || typeof m.content !== "string" || !Array.isArray(m.matches)) return null;
  const first = m.matches[0] as unknown;
  const from: unknown = Array.isArray(first) ? (first as unknown[])[0] : null;
  if (typeof from !== "number" || from < 0 || from > m.content.length) return null;
  let line = 0;
  for (let i = m.content.indexOf("\n"); i >= 0 && i < from; i = m.content.indexOf("\n", i + 1)) line++;
  return line;
}
