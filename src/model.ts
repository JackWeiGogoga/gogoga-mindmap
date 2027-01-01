/**
 * 思维导图的内存模型。Markdown 是唯一数据源，这里只是它的树形视图；
 * 所有编辑操作先改树，再整棵序列化回 Markdown。
 */

import { maxHeading } from "./heading-limit";

export type NodeKind = "heading" | "list";

/**
 * 分支能单独设的结构（混合结构）。左右分布（mindmap）只给自由主题，见 ownLayout；鱼骨图不分鱼头朝向，排版时让鱼头朝着父节点
 */
export type BranchLayout =
  | "logic-right"
  | "logic-left"
  | "brace-right"
  | "brace-left"
  | "mindmap"
  | "org-down"
  | "org-up"
  | "tree-right"
  | "timeline-h"
  | "timeline-h-alt"
  | "timeline-v-right"
  | "timeline-v-left"
  | "timeline-v-alt"
  | "timeline-v-both"
  | "fishbone"
  | "table"
  | "table-top"
  | "panels";
export const BRANCH_LAYOUTS: readonly BranchLayout[] = ["logic-right", "logic-left", "brace-right", "brace-left", "mindmap", "org-down", "org-up", "tree-right", "timeline-h", "timeline-h-alt", "timeline-v-right", "timeline-v-left", "timeline-v-alt", "timeline-v-both", "fishbone", "table", "table-top", "panels"];
export function isBranchLayout(s: unknown): s is BranchLayout {
  return (BRANCH_LAYOUTS as readonly unknown[]).includes(s);
}

/** 是不是自由主题：中心主题的直接子节点、带位置 */
export function isFloatTopic(n: MindNode): boolean {
  return !!(n.float && n.parent && !n.parent.parent);
}

export type NodeSide = "left" | "right" | "up" | "down";

/**
 * 不再是自由主题了（挂回树里、粘贴、变成概要主题）：去掉位置，左右分布也跟着去掉，
 * 子节点固定在哪一边的 left / right 没用了，一起清掉，免得笔记里留下没用的标记
 */
export function clearFloat(n: MindNode): void {
  n.float = undefined;
  // 多个自由主题的外框只框自由主题：挂回树里就离开外框
  n.frame = undefined;
  if (n.layout !== "mindmap") return;
  n.layout = undefined;
  for (const c of n.children) if (c.side === "left" || c.side === "right") c.side = undefined;
}

/**
 * 节点上真正生效的分支结构。左右分布只给自由主题（普通分支往一边长，再往反方向分会撞上连向父节点的线）：
 * 写在普通分支上的 layout=mindmap 原样保留、写回，排版时当跟随上级
 */
export function ownLayout(n: MindNode): BranchLayout | undefined {
  if (n.layout === "mindmap" && !isFloatTopic(n)) return undefined;
  return n.layout;
}

export interface MindNode {
  /** 会话内稳定的 id，重新解析后会变；跨解析请用 pathOf() */
  id: string;
  /** 标签的原始行内 Markdown（不含 %% 标记） */
  text: string;
  /** 标签下面的备注（原始 Markdown，已去掉首尾空行），无则为空串 */
  note: string;
  /** 子节点之后的段落：标题是列表子节点之后、下一个标题之前；列表项是子列表之后、同样缩进的段落 */
  tail: string;
  /**
   * 写在本节点前面、属于父节点那一层的段落：两个列表项之间夹着的文字（「如果用于：」列表「推荐升级为：」列表）。
   * 跟着位置走，不跟着节点走 —— 节点删掉或挪走时交给下一个兄弟，见 releaseLead
   */
  lead: string;
  /** 列表项那一行末尾有两个以上空格（硬换行，下一行的续写要换行显示）；写回时补在行末 */
  hardBreak?: boolean;
  /** 颜色名或 #hex，来自 %%red%% 这类标记 */
  color?: string;
  /** 节点边框颜色：颜色名或 #hex（%%bc=red%% / %%bc=3b82f6%%），不接受 none */
  borderColor?: string;
  /** 节点边框粗细（px，0.5–4，%%bw=2%%）；默认 1.5 */
  borderWidth?: number;
  /** 节点边框线型（%%bs=solid|dashed|none%%）；none 为无边框（压掉主题自带边框和 PDF++ 外框） */
  borderStyle?: BorderStyle;
  /** 折叠状态，用 %%fold%% 持久化 */
  folded: boolean;
  /** 外框：框住本节点及其后 span-1 个兄弟（连同各自的分支），用 %%box%% / %%box=3 "标题"%% 持久化 */
  box?: Boundary;
  /** 概要：本节点及其后 span-1 个兄弟外侧画一个大括号，挂一段概括文字；%%summary=3 "文字"%% */
  summary?: Summary;
  /** 手动拖出来的节点宽度（px），文字按它换行；用 %%w=240%% 持久化，没有就按内容自适应 */
  width?: number;
  /** 这个节点的文字大小，相对主题字号的倍数（1.15 大一号），只管自己，不管子节点；%%fs=1.15%%，没有就是正常 */
  textScale?: number;
  /** 节点里的图片和文字左右排（GitHub #84）：图片写在文字前面就在左、后面就在右；%%img=side%%，没有就是上下排 */
  imgSide?: boolean;
  /**
   * 思维导图结构里主主题、纵向时间轴（左右两侧）里主主题的子节点固定在哪一边；%%left%% / %%right%%，
   * 没有就按数量自动分（见 layout.ts 的 splitSides / splitBoth）
   */
  side?: NodeSide;
  /**
   * 这个分支自己的结构（混合结构）：子节点按它排，不跟随上级；%%layout=fishbone%%。
   * 没有就跟随上级。中心主题的结构在 frontmatter（mindmap-structure），不用这个
   */
  layout?: BranchLayout;
  /** 间隔复习：只把这个分支加入复习（%%review%%）。整张图加入写在 frontmatter（mindmap-review），不用这个 */
  review?: boolean;
  /** 间隔复习的卡片 id（%%rv=k3j9x2%%）：这个节点生成的卡片按它记排期，改字、挪位置都跟着 */
  reviewId?: string;
  /**
   * 自由主题：中心主题的直接子节点才有效，不和中心主题连线，摆在相对中心主题中心 (x, y) 的位置
   * （自由主题根节点的中心点）。%%float x=320 y=-80%%
   */
  float?: FloatPos;
  /**
   * 自由主题所在的外框（一个外框可以框住好几个自由主题）：%%float x=… y=… frame=f1 "标题"%%。
   * 同一个外框的每个成员都写 frame=f1，标题只写在笔记里第一个成员上；内存里每个成员各存一份标题（解析时统一）
   */
  frame?: FloatFrame;
  /** 标注：挂在节点上方的一段短文字（可换行），%%callout "文字<br>第二行"%% */
  callout?: string;
  /** 标注气泡的填充色：颜色名或 #hex，%%callout "文字" cc=red%% */
  calloutColor?: string;
  kind: NodeKind;
  /** 标题节点的级别 1..6；合成根节点为最小标题级别 - 1 */
  level: number;
  /** 列表节点的原始项目符号（"-"、"*"、"1." 等），新节点为空则用文档默认值 */
  bullet: string;
  /** Obsidian 块引用 id（列表项末尾的 ^abc123），用于 [[笔记#^id]] */
  blockId?: string;
  /**
   * Enhancing Mindmap 文件（frontmatter 有 mindmap-plugin）里表示折叠的行尾 ^id：它那边按「有 ^id 就是折叠」读，
   * 这里读成 folded 并记下 id，写回时折叠的照样写 ^id（同一个 id），不写 %%fold%%
   */
  foldId?: string;
  /** %%hide%%：不在脑图里显示（连同子树），笔记里照旧 */
  hidden?: boolean;
  /**
   * 子节点带编号（1. 2. 3.）：编号是算出来的，不写进节点文字。列表子节点用 Markdown 有序列表存（全是 1. 2. 这种项目符号的
   * 一组读进来就是编号的）；有标题子节点时在本节点写 %%num%%（标题没有原生编号）
   */
  numbered?: boolean;
  /**
   * 子节点编号的样式（%%num=A%%）：A. B. / a. b. / I. II. / i. ii. / 层级 1.1。Markdown 里列表照旧写 1. 2. 3.，
   * 别的软件打开还是有序列表；不写时默认 1. 2. 3.，上级是层级编号的跟着用层级编号（见 numStyleOf）
   */
  numStyle?: NumStyle;
  /** %%table%%：备注里的第一张表格画在节点框里（标题下面），能直接点格子编辑；备注的其余部分照旧 */
  table?: boolean;
  /** %%progress%%：在这个节点上汇总显示整棵子树的任务完成度（#91，设置「任务完成度」开着才显示） */
  progress?: boolean;
  /** 关联线的终点标识：%%id=r1%%，别的节点用 rel=r1 指过来。只在注释里，改名、挪动都不受影响 */
  anchor?: string;
  /** 从这个节点出发的关联线：%%rel=r1 "文字" c=40,-60%%，一个节点可以有好几条 */
  rels?: Relation[];
  /**
   * 跨级概要：括号从这个节点括到 anchor 为 to 的节点，两头可以在不同的分支、不同的层级。
   * %%summary-to=s1 "文字"%%，另一头写 %%id=s1%%（和关联线共用 id）。同一个父节点下的概要还是用 summary
   */
  xsummary?: CrossSummary;
  /**
   * 隐藏的节点不进 children（画布上的操作都碰不到它们），挂在它前面那个可见的兄弟身上，写回时原位放回；
   * 排在所有可见兄弟前面的挂在父节点的 hiddenFirst 上。打开「显示隐藏的节点」时不摘，这两个都为空
   */
  hiddenAfter?: MindNode[];
  hiddenFirst?: MindNode[];
  /**
   * 概要主题（带子树的概要）的起始节点：概要主题不在 parent.children 里，挂在起始节点的 summary.topic 上，
   * 写回时放在被括住的最后一个兄弟后面（%%summary-topic=N%%）。parent 仍指向那一层的父节点。见 fixTopics
   */
  topicOf?: MindNode;
  /** 文件里写了 %%summary-topic=N%% 却挂不成概要主题（前面的兄弟不够、起始节点已经有概要……）：当普通节点，标记原样写回 */
  topicSpan?: number;
  /** 标题和它的标记行之间原文空了几行（Linter 这类插件加的）；写回时照样空 */
  markerGap?: number;
  children: MindNode[];
  parent: MindNode | null;
  depth: number;
}

export const NODE_MIN_WIDTH = 60;
export const NODE_MAX_WIDTH = 4000;

/** 跨级概要：括住从起点（写着它的节点）到 anchor 为 to 的节点之间的一整段 */
export interface CrossSummary extends RelHolder {
  to: string;
  /** 行内 Markdown（链接、加粗……），不能含 " 和 %% */
  text: string;
  /** 拖出来的文字框宽度（px）；没有就按内容自适应。%%xsw=240%% */
  width?: number;
}

/** 一条关联线：从所在节点指向 anchor 为 to 的节点 */
export interface Relation {
  to: string;
  /** 线上的文字，行内 Markdown，不能含 " 和 %%；没有就是空串 */
  label: string;
  /** 线的弯曲或折点偏移：曲线是弧顶相对两个节点中心连线中点的偏移（旧写法，一个控制点）；直角折线是中间折段相对默认中点的偏移（{x,0} 或 {0,y}） */
  c?: { x: number; y: number };
  /**
   * 两个控制点（#28，拖过手柄后用它，c 不再用）：c1 相对起点节点中心、c2 相对终点节点中心的偏移（px），
   * 节点挪动时控制点跟着各自的节点走。%%rel=x c1=40,-60 c2=-40,-60%%
   */
  c1?: { x: number; y: number };
  c2?: { x: number; y: number };
  /** 线形（#53）：曲线、直线、直角折线；没写就按设置里的默认线形。%%rel=x line=straight%% */
  shape?: RelShape;
  /** 箭头（#70）：终点、两端、无；没写就按设置里的默认。%%rel=x arrow=both%% */
  arrow?: RelArrow;
  /** 线型（#70）：虚线、实线；没写就按设置里的默认。%%rel=x stroke=solid%% */
  stroke?: RelStroke;
  /** 线的颜色（GitHub #83）：颜色名（red…）或 #rrggbb；没写就是连线色。%%rel=x rc=red%%、%%rel=x rc=3b82f6%% */
  color?: string;
}

export type RelShape = "curve" | "straight" | "elbow";
export const REL_SHAPES: RelShape[] = ["curve", "straight", "elbow"];
export type RelArrow = "end" | "both" | "none";
export const REL_ARROWS: RelArrow[] = ["end", "both", "none"];
export type RelStroke = "dashed" | "solid";
export const REL_STROKES: RelStroke[] = ["dashed", "solid"];

export type BorderStyle = "solid" | "dashed" | "none";
export const BORDER_STYLES: readonly BorderStyle[] = ["solid", "dashed", "none"];
export const BORDER_WIDTHS = [1, 1.5, 2, 3] as const;
export const BORDER_MIN_WIDTH = 0.5;
export const BORDER_MAX_WIDTH = 4;
export const DEFAULT_BORDER_WIDTH = 1.5;

export function isBorderStyle(v: unknown): v is BorderStyle {
  return typeof v === "string" && (BORDER_STYLES as readonly string[]).includes(v);
}
export function borderWidthOk(v: number): boolean {
  return Number.isFinite(v) && v >= BORDER_MIN_WIDTH && v <= BORDER_MAX_WIDTH;
}

export interface FloatPos {
  x: number;
  y: number;
}

/**
 * 关联线的一头：节点、外框（box）、自由主题外框（frame）、普通概要（summary）、跨分支概要（xsummary）都能挂线。
 * anchor 是被指到的标识（%%id=…%%），rels 是从这里出发的线
 */
export interface RelHolder {
  anchor?: string;
  rels?: Relation[];
}

/** 非节点关联线端点的标识前缀：旧版本读得懂，当成写着它的那个节点的 id，线画到对应节点上 */
export const BOX_ANCHOR_RE = /^_box\d+$/;
export const FRAME_ANCHOR_RE = /^_frame\d+$/;
export const SUMMARY_ANCHOR_RE = /^_sum\d+$/;
export const XSUMMARY_ANCHOR_RE = /^_xsum\d+$/;

/** 自由主题外框：id 在整篇笔记里唯一（字母、数字、- 和 _）。同一个外框的成员共用同一个对象（见 unifyFrames） */
export interface FloatFrame extends RelHolder {
  id: string;
  title: string;
}

/** anchor、rels：连在外框上的关联线。有线出发的外框一定有 anchor，写回时靠它分清线是节点的还是外框的 */
export interface Boundary extends RelHolder {
  /** 框住的兄弟数，含本节点，至少 1 */
  span: number;
  title: string;
  /** 范围里夹着隐藏的兄弟时，文件里写的原始跨度和摘掉隐藏节点后的跨度；没改过就按原样写回 */
  raw?: HiddenSpan;
}

export interface HiddenSpan {
  span: number;
  visible: number;
}

export interface Summary extends RelHolder {
  /** 括住的兄弟数，含本节点，至少 1 */
  span: number;
  /**
   * 概要主题：概要本身是一个节点、下面可以挂子树（XMind 的概要主题）。有它时概要显示的就是这个节点，text、width 不用。
   * 在 Markdown 里写成被括住的最后一个兄弟后面的一项：「- 注意事项 %%summary-topic=2%%」
   */
  topic?: MindNode;
  /** 同 Boundary.raw */
  raw?: HiddenSpan;
  /** 行内 Markdown（链接、加粗……），不能含 " 和 %% */
  text: string;
  /** 拖出来的文字框宽度（px），文字按它换行；没有就按内容自适应。%%sw=240%% */
  width?: number;
}

export interface DocStyle {
  /** 列表缩进单位："\t" 或若干空格 */
  indent: string;
  /** 新列表节点的项目符号 */
  bullet: string;
  /** 标题与其下列表之间是否空一行 */
  blankBeforeList: boolean;
  /** 紧跟在上一个节点后面的标题前是否空一行（中心主题后面总是空一行；跟在备注、段落后面的也总是空） */
  blankBeforeHeading: boolean;
  /** 深于这个级别的标题节点，新建子节点时改用列表 */
  maxHeadingLevel: number;
  /** 设置「新建脑图默认用」选了列表：还没有任何节点的图，第一个节点写成列表。有了节点就跟着已有的走，不看它 */
  listRoot?: boolean;
  /** 这张图只把标题当节点（列表都是标题的备注）：新节点都写成标题，写回时备注里的列表不用包起来 */
  headingsOnly?: boolean;
  /** 设置「列表项下的备注写成引用块」：列表项的备注每行前加 > 写回，读的时候去掉一层（quoteListNote / unquoteListNote） */
  quoteListNotes?: boolean;
  /** Enhancing Mindmap 的文件：折叠写成行尾 ^id（见 MindNode.foldId），不写 %%fold%% */
  foldIds?: boolean;
}

export interface MindDoc {
  root: MindNode;
  /** 原始 frontmatter（含两行 ---），不含结尾换行；无则空串 */
  frontmatter: string;
  /** frontmatter 与 H1 之间的文本（罕见），原样保留 */
  preamble: string;
  /** 根节点是否来自文件里的一级标题 */
  rootFromHeading: boolean;
  style: DocStyle;
}

let counter = 0;
export function newId(): string {
  counter += 1;
  return `n${counter}`;
}

export function createNode(init: Partial<MindNode> & { parent: MindNode | null }): MindNode {
  const parent = init.parent;
  const node: MindNode = {
    id: init.id ?? newId(),
    text: init.text ?? "",
    note: init.note ?? "",
    tail: init.tail ?? "",
    lead: init.lead ?? "",
    hardBreak: init.hardBreak,
    color: init.color,
    borderStyle: init.borderStyle,
    borderColor: init.borderStyle === "none" ? undefined : init.borderColor,
    borderWidth: init.borderStyle === "none" ? undefined : init.borderWidth,
    folded: init.folded ?? false,
    box: init.box,
    summary: init.summary,
    width: init.width,
    textScale: init.textScale,
    imgSide: init.imgSide,
    side: init.side,
    layout: init.layout,
    review: init.review,
    reviewId: init.reviewId,
    float: init.float,
    frame: init.frame,
    callout: init.callout,
    calloutColor: init.callout === undefined ? undefined : init.calloutColor,
    kind: init.kind ?? "list",
    level: init.level ?? 0,
    bullet: init.bullet ?? "",
    blockId: init.blockId,
    foldId: init.foldId,
    hidden: init.hidden,
    table: init.table,
    progress: init.progress,
    numbered: init.numbered,
    numStyle: init.numStyle,
    anchor: init.anchor,
    rels: init.rels,
    xsummary: init.xsummary,
    topicSpan: init.topicSpan,
    children: init.children ?? [],
    parent,
    depth: parent ? parent.depth + 1 : 0,
  };
  return node;
}

/** 深度优先遍历（含自身），folded 节点的子树不跳过 */
export function walk(node: MindNode, fn: (n: MindNode) => void): void {
  fn(node);
  for (const c of node.children) walk(c, fn);
}

/** 连隐藏的节点（hiddenFirst / hiddenAfter 里摘出去的）和概要主题也走到；关联线的端点可能藏着 */
export function walkAll(node: MindNode, fn: (n: MindNode) => void): void {
  fn(node);
  for (const h of node.hiddenFirst ?? []) walkAll(h, fn);
  for (const c of node.children) {
    walkAll(c, fn);
    for (const h of c.hiddenAfter ?? []) walkAll(h, fn);
  }
  for (const t of topicsOf(node)) walkAll(t, fn);
}

// ---------- 概要主题 ----------

/** 这一层（node 的子节点）上挂着的概要主题，按起始节点的顺序 */
export function topicsOf(node: MindNode): MindNode[] {
  let out: MindNode[] | null = null;
  for (const c of node.children) if (c.summary?.topic) (out ??= []).push(c.summary.topic);
  return out ?? [];
}

/** 显示中的概要主题：父节点折叠了就没有 */
export function visibleTopics(node: MindNode): MindNode[] {
  return node.folded ? [] : topicsOf(node);
}

/** 是不是挂在某个概要上的概要主题（不在父节点的 children 里） */
export function isSummaryTopic(node: MindNode): boolean {
  return !!node.topicOf && node.topicOf.summary?.topic === node;
}

/** 深度优先遍历整张图：子节点，再加上这一层的概要主题（连同它们的子树）。不含隐藏的节点 */
export function walkMap(node: MindNode, fn: (n: MindNode) => void): void {
  fn(node);
  for (const c of node.children) walkMap(c, fn);
  for (const t of topicsOf(node)) walkMap(t, fn);
}

/**
 * 概要主题跟着起始节点：起始节点挪了位置、换了父节点，或者概要的范围变了以后，
 * 把概要主题的 parent、topicOf、深度对上，写法（标题 / 列表）跟着被括住的最后一个兄弟
 */
export function fixTopics(root: MindNode): void {
  walkMap(root, (n) => {
    const t = n.summary?.topic;
    if (!t) return;
    const sibs = n.parent?.children ?? [n];
    const i = Math.max(0, sibs.indexOf(n));
    const last = sibs[Math.min(sibs.length - 1, i + Math.max(1, n.summary!.span) - 1)] ?? n;
    t.parent = n.parent;
    t.topicOf = n;
    clearFloat(t);
    t.side = undefined;
    if (t.kind !== last.kind || t.level !== last.level) {
      t.kind = last.kind;
      t.level = last.level;
    }
    t.depth = n.depth;
    walkMap(t, (d) => {
      if (d !== t) d.depth = d.parent ? d.parent.depth + 1 : 0;
    });
  });
}

/**
 * 写回用：一组兄弟按文件顺序（连同隐藏的），概要主题插在被括住的最后一个兄弟后面。
 * 括住的个数按文件里的算（夹着隐藏兄弟时用原始跨度），和解析时一致
 */
export function fileChildren(node: MindNode): MindNode[] {
  const all = allChildren(node);
  if (!node.children.some((c) => c.summary?.topic)) return all;
  const after = new Map<number, MindNode[]>();
  for (const c of node.children) {
    const t = c.summary?.topic;
    if (!t) continue;
    const g = c.summary!;
    const span = g.raw && g.raw.visible === g.span ? g.raw.span : g.span;
    const at = Math.min(all.length - 1, all.indexOf(c) + Math.max(1, span) - 1);
    after.set(at, [...(after.get(at) ?? []), t]);
  }
  const out: MindNode[] = [];
  all.forEach((c, i) => out.push(c, ...(after.get(i) ?? [])));
  return out;
}

/** 复制用：可见的兄弟，概要主题插在被括住的最后一个兄弟后面 */
export function withTopics(list: MindNode[]): MindNode[] {
  if (!list.some((c) => c.summary?.topic)) return list;
  const after = new Map<number, MindNode[]>();
  list.forEach((c, i) => {
    const t = c.summary?.topic;
    if (!t) return;
    const at = Math.min(list.length - 1, i + Math.max(1, c.summary!.span) - 1);
    after.set(at, [...(after.get(at) ?? []), t]);
  });
  const out: MindNode[] = [];
  list.forEach((c, i) => out.push(c, ...(after.get(i) ?? [])));
  return out;
}

/**
 * 解析完、摘隐藏节点之前：带 %%summary-topic=N%% 的节点挂成它前面 N 个兄弟的概要主题。
 * 挂不上的（前面没有兄弟、起始节点已有概要、范围落进前面别的概要里、自己是隐藏的、碰到自由主题）
 * 留在原处当普通节点，topicSpan 记着，写回时标记原样不动
 */
export function attachSummaryTopics(node: MindNode): void {
  const sibs = node.children;
  for (let i = 0; i < sibs.length; i++) {
    const c = sibs[i];
    if (c.topicSpan === undefined || c.hidden || c.float || i === 0) continue;
    const span = Math.min(c.topicSpan, i);
    const from = i - span;
    const start = sibs[from];
    const members = sibs.slice(from, i);
    // 起始节点隐藏时概要跟着它被摘走，概要主题会写丢，也不挂
    if (start.summary || start.hidden || members.some((m) => m.topicSpan !== undefined || m.float)) continue;
    // 起始节点不能落在前面某个概要的范围里（同一层的概要不重叠，重叠的那个不显示）
    const covered = sibs.slice(0, from).some((s, j) => s.summary && j + Math.max(1, s.summary.span) > from);
    if (covered) continue;
    sibs.splice(i, 1);
    i--;
    c.topicSpan = undefined;
    start.summary = { span, text: "", topic: c };
    c.topicOf = start;
  }
  for (const c of sibs) attachSummaryTopics(c);
  for (const t of topicsOf(node)) attachSummaryTopics(t);
}

/** 外框 / 概要的跨度不能超出后面剩下的兄弟（删掉兄弟后收窄）；根节点没有兄弟 */
export function normalizeBoxes(root: MindNode): void {
  walkMap(root, (n) => {
    if (!n.box && !n.summary) return;
    const siblings = n.parent?.children;
    const rest = siblings ? siblings.length - siblings.indexOf(n) : 1;
    if (n.box) n.box.span = Math.max(1, Math.min(n.box.span, rest));
    if (n.summary) n.summary.span = Math.max(1, Math.min(n.summary.span, rest));
  });
}

/**
 * 一组兄弟里的外框：返回 节点 id → 所属外框的起始节点。
 * 起始节点落在前一个外框范围里的那个外框忽略（同一层不嵌套，跨层可以）。
 */
export function boxGroups(siblings: MindNode[]): Map<string, MindNode> {
  const out = new Map<string, MindNode>();
  for (let i = 0; i < siblings.length; i++) {
    const start = siblings[i];
    if (!start.box || out.has(start.id)) continue;
    const end = Math.min(siblings.length, i + Math.max(1, start.box.span));
    for (let j = i; j < end; j++) out.set(siblings[j].id, start);
  }
  return out;
}

export type GroupKind = "box" | "summary";

/** 节点要离开这一排兄弟（比如变成自由主题）之前：前面兄弟上罩着它的外框 / 概要少括一个，免得范围顺延到别人身上 */
export function shrinkGroupsAround(node: MindNode): void {
  const sibs = node.parent?.children;
  if (!sibs) return;
  const idx = sibs.indexOf(node);
  sibs.forEach((s, i) => {
    if (i >= idx) return;
    if (s.box && i + s.box.span > idx) s.box.span = Math.max(1, s.box.span - 1);
    if (s.summary && i + s.summary.span > idx) s.summary.span = Math.max(1, s.summary.span - 1);
  });
}

/** 从第 first 个起连着 span 个可见兄弟，中间夹着隐藏的兄弟时，笔记里要写的跨度（见 HiddenSpan）；没夹着就不用记 */
function rawSpan(parent: MindNode, first: number, span: number): HiddenSpan | undefined {
  const all = allChildren(parent);
  const n = all.indexOf(parent.children[first + span - 1]) - all.indexOf(parent.children[first]) + 1;
  return n === span ? undefined : { span: n, visible: span };
}

/**
 * 删除、移动 movers 的前后：外框 / 概要认的是框住的那几个节点，不是个数。只按个数算的话，走掉一个，
 * 范围就顺延到后面的兄弟身上；起始节点走掉，框也跟着跑到别处。
 * - 留下的还归原来的框（起始节点走了就交给留下的第一个），走掉的不再算；插到框中间的一起框进去
 * - 在同一排里换了位置、还和框里别的挨着的，照旧算框里的；上 / 下侧的分支和别的分支不算挨着
 * - 整组一起走的不管：框本来就跟着起始节点走
 * to：移动的目的地（它那一排的框也要按插入以后的重算）
 */
export function keepGroups<T>(movers: readonly MindNode[], to: MindNode | null, run: () => T): T {
  const moving = new Set(movers);
  const parents = new Set<MindNode>();
  for (const m of movers) if (m.parent && !isSummaryTopic(m)) parents.add(m.parent);
  if (to) parents.add(to);
  type Saved = { parent: MindNode; members: MindNode[] } & ({ kind: "box"; data: Boundary } | { kind: "summary"; data: Summary });
  const saved: Saved[] = [];
  for (const parent of parents) {
    for (const start of parent.children) {
      for (const kind of ["box", "summary"] as const) {
        if (!start[kind]) continue;
        const [from, end] = groupRange(start, kind);
        const members = parent.children.slice(from, end + 1);
        if (members.length === 1 || members.every((m) => moving.has(m))) continue;
        if (kind === "box") saved.push({ parent, members, kind, data: start.box! });
        else saved.push({ parent, members, kind, data: start.summary! });
      }
    }
  }
  for (const g of saved) g.members[0][g.kind] = undefined;
  const result = run();
  const branch = (n: MindNode) => (n.side === "up" || n.side === "down" ? n.side : "");
  for (const g of saved) {
    const sibs = g.parent.children;
    const stay = g.members.filter((m) => !moving.has(m) && m.parent === g.parent);
    const near = g.members.filter((m) => m.parent === g.parent && !m.float && branch(m) === branch(stay[0]));
    const at = (list: MindNode[]) => list.map((m) => sibs.indexOf(m)).sort((a, b) => a - b);
    let idx = at(near);
    if (idx[idx.length - 1] - idx[0] + 1 !== idx.length) idx = at(stay);
    const first = idx[0];
    const start = sibs[first];
    const span = idx[idx.length - 1] - first + 1;
    if (start[g.kind]) continue;
    const range = { span, raw: rawSpan(g.parent, first, span) };
    if (g.kind === "box") start.box = { ...g.data, ...range };
    else {
      start.summary = { ...g.data, ...range };
      if (g.data.topic) g.data.topic.topicOf = start;
    }
  }
  return result;
}

/** 外框 / 概要从起始节点算起括住的兄弟下标 [from, to]（含两端） */
export function groupRange(start: MindNode, kind: GroupKind): [number, number] {
  const sibs = start.parent?.children ?? [start];
  const i = sibs.indexOf(start);
  const span = Math.max(1, start[kind]?.span ?? 1);
  return [i, Math.min(sibs.length - 1, i + span - 1)];
}

/** 外框 / 概要能伸到的兄弟下标范围 [lo, hi]：不越过同一层里同类的其他外框 / 概要 */
export function groupLimits(start: MindNode, kind: GroupKind, sameGroup?: (a: MindNode, b: MindNode) => boolean): { lo: number; hi: number } {
  const sibs = start.parent?.children ?? [start];
  const me = sibs.indexOf(start);
  let lo = 0;
  let hi = sibs.length - 1;
  // 中心主题下的自由主题不在主树里：范围伸不过去，自由主题自己也伸不出去
  const floatAt = (i: number) => !start.parent?.parent && !!sibs[i]?.float;
  if (floatAt(me)) return { lo: me, hi: me };
  for (let i = 0; i < sibs.length; i++) {
    if (i !== me && floatAt(i)) {
      if (i < me) lo = Math.max(lo, i + 1);
      else hi = Math.min(hi, i - 1);
      continue;
    }
    if (i !== me && sameGroup && !sameGroup(start, sibs[i])) {
      if (i < me) lo = Math.max(lo, i + 1);
      else hi = Math.min(hi, i - 1);
      continue;
    }
    const g = sibs[i][kind];
    if (!g || i === me) continue;
    const end = i + Math.max(1, g.span) - 1;
    if (end < me) lo = Math.max(lo, end + 1);
    else if (i > me) hi = Math.min(hi, i - 1);
  }
  return { lo, hi };
}

/**
 * 把 start 上的外框 / 概要改成括住兄弟 [from, to]（含两端，超出同类邻居的部分收回来），
 * 标题、文字、宽度不变；起点变了标记就挪到新的起始节点上。返回新的起始节点
 */
export function setGroupRange(start: MindNode, kind: GroupKind, from: number, to: number, sameGroup?: (a: MindNode, b: MindNode) => boolean): MindNode {
  const sibs = start.parent?.children;
  if (!sibs || !start[kind]) return start;
  const { lo, hi } = groupLimits(start, kind, sameGroup);
  const a = Math.max(lo, Math.min(from, to));
  const b = Math.min(hi, Math.max(from, to));
  if (a > b) return start;
  const next = sibs[a];
  const span = b - a + 1;
  if (kind === "box") {
    const g = start.box!;
    start.box = undefined;
    next.box = { ...g, span };
  } else {
    const g = start.summary!;
    start.summary = undefined;
    next.summary = { ...g, span };
    if (g.topic) g.topic.topicOf = next;
  }
  return next;
}

/**
 * 批量切换同父兄弟的上下分支方向（up / down / 主方向），同时：
 * 1) 把同向分支整理成连续分组（保持列表在标题前、自由主题在最后、各组内相对顺序不变）；
 * 2) 自动收缩或清理罩住被移动节点的外框与概要（含 summary-topic），避免跨组框/重复框/概要覆盖。
 * 由调用方在一次 render() + notify() 内完成，保证单次撤销即可完整还原。
 */
export function applyBranchSide(
  parent: MindNode,
  targets: readonly MindNode[],
  side: "up" | "down" | undefined,
  forbid: "up" | "down" | null = null,
): boolean {
  const isFloat = (n: MindNode) => !parent.parent && !!n.float;
  const validTargets = targets.filter((n) => n.parent === parent && !isSummaryTopic(n) && !isFloat(n));
  const changedTargets = validTargets.filter((n) => ((n.side === "up" || n.side === "down") ? n.side : undefined) !== side);
  if (!changedTargets.length) return false;

  const groupOf = (n: MindNode): "up" | "down" | "main" =>
    n.side === "up" || n.side === "down" ? (n.side === forbid ? "main" : n.side) : "main";

  const sibs = parent.children;
  const nonFloatsBefore = sibs.filter((c) => !isFloat(c));
  const savedBoxes: { start: MindNode; data: Boundary; members: MindNode[] }[] = [];
  const savedSums: { start: MindNode; data: Summary; members: MindNode[] }[] = [];

  const collect = <T,>(groups: Map<string, MindNode>, read: (n: MindNode) => T | undefined, into: { start: MindNode; data: T; members: MindNode[] }[]) => {
    const byStart = new Map<MindNode, MindNode[]>();
    for (const c of nonFloatsBefore) {
      const s = groups.get(c.id);
      if (!s) continue;
      let arr = byStart.get(s);
      if (!arr) byStart.set(s, (arr = []));
      arr.push(c);
    }
    for (const [start, members] of byStart) {
      const data = read(start);
      if (data) into.push({ start, data, members });
    }
  };

  collect(boxGroups(nonFloatsBefore), (n) => n.box, savedBoxes);
  collect(summaryGroups(nonFloatsBefore), (n) => n.summary, savedSums);
  for (const s of savedBoxes) s.start.box = undefined;
  for (const s of savedSums) s.start.summary = undefined;

  for (const n of changedTargets) n.side = side;

  const groupStable = (list: MindNode[]): MindNode[] => [
    ...list.filter((c) => groupOf(c) === "up"),
    ...list.filter((c) => groupOf(c) === "main"),
    ...list.filter((c) => groupOf(c) === "down"),
  ];
  const nonFloats = sibs.filter((c) => !isFloat(c));
  const lists = nonFloats.filter((c) => c.kind !== "heading");
  const headings = nonFloats.filter((c) => c.kind === "heading");
  const floats = sibs.filter(isFloat);
  const nextOrder = [...groupStable(lists), ...groupStable(headings), ...floats];
  const reordered = nextOrder.length !== sibs.length || nextOrder.some((n, i) => n !== sibs[i]);
  if (reordered) {
    for (const c of changedTargets) {
      releaseLead(c);
      releaseHidden(c);
    }
    parent.children = nextOrder;
  }

  const changedSet = new Set(changedTargets);
  const curSibs = parent.children;
  const pickKept = (members: MindNode[]): MindNode[] => {
    const stayed = members.filter((m) => !changedSet.has(m));
    const base = stayed.length ? stayed : members;
    if (!base.length) return [];
    const keepDir = groupOf(base[0]);
    const keepKind = base[0].kind;
    const same = base
      .filter((m) => groupOf(m) === keepDir && m.kind === keepKind)
      .sort((a, b) => curSibs.indexOf(a) - curSibs.indexOf(b));
    if (!same.length) return [];
    const run = [same[0]];
    for (let i = 1; i < same.length; i++) {
      if (curSibs.indexOf(same[i]) === curSibs.indexOf(run[run.length - 1]) + 1) run.push(same[i]);
      else break;
    }
    return run;
  };
  const sameMembers = (a: MindNode[], b: MindNode[]) => a.length === b.length && a.every((m, i) => m === b[i]);

  for (const s of savedBoxes) {
    const kept = pickKept(s.members);
    if (!kept.length) continue;
    const unchanged = sameMembers(kept, s.members);
    kept[0].box = { ...s.data, span: kept.length, ...(unchanged ? {} : { raw: undefined }) };
  }
  for (const s of savedSums) {
    const kept = pickKept(s.members);
    if (!kept.length) {
      if (s.data.topic) {
        s.data.topic.topicOf = undefined;
        s.data.topic.parent = null;
      }
      continue;
    }
    const unchanged = sameMembers(kept, s.members);
    kept[0].summary = { ...s.data, span: kept.length, ...(unchanged ? {} : { raw: undefined }) };
    if (s.data.topic) s.data.topic.topicOf = kept[0];
  }

  return true;
}

/** 计算新加的上方 / 下方子节点应插入父节点 children 的位置，保证同向分支在文档中保持连续 */
export function insertIndexForSide(
  parent: MindNode,
  side: "up" | "down",
  kind: NodeKind,
  forbid: "up" | "down" | null = null,
): number {
  const sibs = parent.children;
  const isFloat = (n: MindNode) => !parent.parent && !!n.float;
  const groupOf = (n: MindNode): "up" | "down" | "main" =>
    n.side === "up" || n.side === "down" ? (n.side === forbid ? "main" : n.side) : "main";
  let lastSame = -1;
  let firstKind = -1;
  let lastKind = -1;
  let firstFloat = sibs.length;
  for (let i = 0; i < sibs.length; i++) {
    const c = sibs[i];
    if (isFloat(c)) {
      if (firstFloat === sibs.length) firstFloat = i;
      continue;
    }
    if (c.kind === kind) {
      if (firstKind < 0) firstKind = i;
      lastKind = i;
      if (groupOf(c) === side) lastSame = i;
    }
  }
  if (lastSame >= 0) return lastSame + 1;
  if (side === "up") return firstKind >= 0 ? firstKind : firstFloat;
  return lastKind >= 0 ? lastKind + 1 : firstFloat;
}

/**
 * 插入父节点（XMind 的 ⌘↵）：选中的节点按父节点分组，同一组放进一个新建的空节点里，
 * 新节点占组里第一个节点的位置；不是兄弟的各自一组。中心主题跳过。
 * 这一层的外框 / 概要按「被收进去的节点换成新节点」重算范围。返回新建的父节点
 */
export function insertParents(nodes: MindNode[], style: DocStyle): MindNode[] {
  const groups = new Map<MindNode, MindNode[]>();
  for (const n of nodes) {
    if (!n.parent) continue;
    const arr = groups.get(n.parent) ?? [];
    if (!arr.includes(n)) arr.push(n);
    groups.set(n.parent, arr);
  }
  const created: MindNode[] = [];
  for (const [parent, members] of groups) {
    const sibs = parent.children;
    members.sort((a, b) => sibs.indexOf(a) - sibs.indexOf(b));
    // 先摘下这一层的外框 / 概要，记住各自罩着哪些节点，挪完再按新位置放回去
    const saved: { kind: GroupKind; start: MindNode; covered: MindNode[] }[] = [];
    sibs.forEach((s, i) => {
      for (const kind of ["box", "summary"] as const) {
        const g = s[kind];
        if (g) saved.push({ kind, start: s, covered: sibs.slice(i, i + Math.max(1, g.span)) });
      }
    });
    const data = new Map(saved.map((g) => [g, g.start[g.kind]!]));
    for (const g of saved) g.start[g.kind] = undefined;
    const first = members[0];
    const wrap = createNode({ parent, text: "", kind: first.kind, level: first.level, bullet: first.bullet });
    wrap.depth = parent.depth + 1;
    if (first.side) wrap.side = first.side;
    // 给自由主题加父节点：新节点接替它当自由主题，留在原来的位置
    if (first.float && !parent.parent) {
      wrap.float = { ...first.float };
      // 外框也交给新节点
      wrap.frame = first.frame;
    }
    sibs.splice(sibs.indexOf(first), 0, wrap);
    members.forEach((m, i) => moveNode(m, wrap, i, style));
    for (const m of members) m.side = undefined;
    const inside = new Set(members);
    for (const g of saved) {
      const idx = g.covered.map((n) => sibs.indexOf(inside.has(n) ? wrap : n)).filter((i) => i >= 0);
      if (!idx.length) continue;
      const lo = Math.min(...idx);
      const hi = Math.max(...idx);
      const start = sibs[lo];
      const prev = start[g.kind];
      const span = Math.max(hi - lo + 1, prev?.span ?? 0);
      if (g.kind === "box") start.box = { ...(data.get(g) as Boundary), ...(prev as Boundary | undefined), span, ...mergeLinks(parent, prev, data.get(g) as Boundary) };
      else {
        const prevSum = prev as Summary | undefined;
        const goneSum = data.get(g) as Summary;
        if (!prevSum?.topic && !goneSum.topic) {
          start.summary = { ...goneSum, ...prevSum, span, ...mergeLinks(parent, prevSum, goneSum) };
        } else {
          const topic = (prevSum?.topic ?? goneSum.topic)!;
          const otherHolder: RelHolder | undefined = prevSum?.topic ? (goneSum.topic ?? goneSum) : prevSum;
          start.summary = { span, raw: prevSum?.raw ?? goneSum.raw, text: "", topic };
          topic.topicOf = start;
          if (otherHolder) mergeIntoTopic(parent, topic, otherHolder);
        }
      }
    }
    created.push(wrap);
  }
  return created;
}

/** 同 boxGroups，换成概要：节点 id → 所属概要的起始节点 */
export function summaryGroups(siblings: MindNode[]): Map<string, MindNode> {
  const out = new Map<string, MindNode>();
  for (let i = 0; i < siblings.length; i++) {
    const start = siblings[i];
    if (!start.summary || out.has(start.id)) continue;
    const end = Math.min(siblings.length, i + Math.max(1, start.summary.span));
    for (let j = i; j < end; j++) out.set(siblings[j].id, start);
  }
  return out;
}

export function visibleChildren(node: MindNode): MindNode[] {
  return node.folded ? [] : node.children;
}

/** 跨解析稳定的定位键：子节点下标路径，如 "0/2/1"；根为 "" */
export function pathOf(node: MindNode): string {
  const parts: string[] = [];
  let cur = node;
  while (cur.parent) {
    const i = cur.parent.children.indexOf(cur);
    // 概要主题不在 children 里：写成 s 加起始节点的下标，如 "0/2/s1"
    parts.unshift(i < 0 && cur.topicOf ? `s${cur.parent.children.indexOf(cur.topicOf)}` : String(i));
    cur = cur.parent;
  }
  return parts.join("/");
}

export function findByPath(root: MindNode, path: string): MindNode | null {
  if (path === "") return root;
  let cur: MindNode | undefined = root;
  for (const p of path.split("/")) {
    cur = p.startsWith("s") ? cur?.children[Number(p.slice(1))]?.summary?.topic : cur?.children[Number(p)];
    if (!cur) return null;
  }
  return cur;
}

export function findById(root: MindNode, id: string): MindNode | null {
  let found: MindNode | null = null;
  walkMap(root, (n) => {
    if (n.id === id) found = n;
  });
  return found;
}

export function countDescendants(node: MindNode): number {
  let n = 0;
  walk(node, () => n++);
  return n - 1;
}

export function isAncestor(maybeAncestor: MindNode, node: MindNode): boolean {
  let cur = node.parent;
  while (cur) {
    if (cur === maybeAncestor) return true;
    cur = cur.parent;
  }
  return false;
}

function refreshDepth(node: MindNode): void {
  walkMap(node, (n) => {
    n.depth = n.parent ? n.parent.depth + 1 : 0;
  });
}

/** 新节点应当以标题还是列表写回：先跟随兄弟，否则看父节点能否再降一级标题 */
export function kindForNewChild(parent: MindNode, style: DocStyle): { kind: NodeKind; level: number } {
  const sibling = parent.children[0];
  if (sibling) return { kind: sibling.kind, level: sibling.level };
  if (!parent.parent && style.listRoot) return { kind: "list", level: 0 };
  if (parent.kind === "heading" && parent.level + 1 <= Math.min(maxHeading(), style.maxHeadingLevel)) {
    return { kind: "heading", level: parent.level + 1 };
  }
  return { kind: "list", level: 0 };
}

export function addChild(parent: MindNode, style: DocStyle, text = "", index?: number): MindNode {
  const { kind, level } = kindForNewChild(parent, style);
  const node = createNode({ parent, text, kind, level });
  const at = index === undefined ? parent.children.length : Math.max(0, Math.min(index, parent.children.length));
  parent.children.splice(at, 0, node);
  return node;
}

/**
 * 中心主题是笔记里唯一的一级标题时，给它加一个同级（#27）：它降成第一级分支，中心主题换成 title（文件名），
 * 新的一级标题排在它前面或后面。有自由主题（只能挂在中心主题下）时做不了，返回 null
 */
export function addRootSibling(doc: MindDoc, title: string, after = true): MindNode | null {
  const old = doc.root;
  if (!doc.rootFromHeading || old.children.some((c) => c.float)) return null;
  const root = createNode({ parent: null, kind: "heading", level: 0, text: title });
  old.parent = root;
  old.level = 1;
  const sibling = createNode({ parent: root, kind: "heading", level: 1 });
  root.children = after ? [old, sibling] : [sibling, old];
  walkMap(old, (d) => {
    d.depth = d.parent ? d.parent.depth + 1 : 0;
  });
  doc.root = root;
  doc.rootFromHeading = false;
  return sibling;
}

export function addSibling(node: MindNode, text = "", after = true): MindNode | null {
  const parent = node.parent;
  // 概要主题不在兄弟里，没有「前后」
  if (!parent || isSummaryTopic(node)) return null;
  const idx = parent.children.indexOf(node);
  const sibling = createNode({ parent, text, kind: node.kind, level: node.level, bullet: node.bullet });
  const at = after ? idx + 1 : idx;
  parent.children.splice(at, 0, sibling);
  // 插在外框 / 概要中间：一起框进去，不把最后那个挤出来
  parent.children.forEach((s, i) => {
    if (i >= at) return;
    for (const g of [s.box, s.summary]) {
      if (!g || i + g.span <= at) continue;
      g.span += 1;
      g.raw = rawSpan(parent, i, g.span);
    }
  });
  return sibling;
}

/**
 * 节点要离开原来的位置（删除、移走）：它前面那段属于父节点的文字留在原处，
 * 交给接替这个位置的下一个列表兄弟；后面没有列表兄弟就并进父节点的 tail（写回时还在同一个地方）
 */
function releaseLead(node: MindNode): void {
  const parent = node.parent;
  if (!node.lead || !parent) return;
  const next = parent.children[parent.children.indexOf(node) + 1];
  const join = (a: string, b: string) => [a, b].filter(Boolean).join("\n\n");
  if (next && next.kind === "list") next.lead = join(node.lead, next.lead);
  else parent.tail = join(node.lead, parent.tail);
  node.lead = "";
}

/** 节点要离开原来的位置：挂在它后面的隐藏兄弟留在原处，改挂到它前面的兄弟（或父节点）身上 */
function releaseHidden(node: MindNode): void {
  const parent = node.parent;
  const after = node.hiddenAfter;
  if (!parent || !after?.length) return;
  node.hiddenAfter = undefined;
  const prev = parent.children[parent.children.indexOf(node) - 1];
  if (prev) prev.hiddenAfter = [...(prev.hiddenAfter ?? []), ...after];
  else parent.hiddenFirst = [...(parent.hiddenFirst ?? []), ...after];
}

/** 写回用：可见的子节点连同挂着的隐藏节点，按文件里的顺序 */
export function allChildren(node: MindNode): MindNode[] {
  if (!node.hiddenFirst?.length && !node.children.some((c) => c.hiddenAfter?.length)) return node.children;
  const out = [...(node.hiddenFirst ?? [])];
  for (const c of node.children) out.push(c, ...(c.hiddenAfter ?? []));
  return out;
}

/** 隐藏的节点数（含子树里的；摘掉的和显示着的都算），给工具栏按钮判断要不要出现 */
export function countHidden(root: MindNode): number {
  let n = 0;
  const visit = (node: MindNode) => {
    for (const c of fileChildren(node)) {
      if (c.hidden) n++;
      visit(c);
    }
  };
  visit(root);
  return n;
}

/**
 * 把带 %%hide%% 的节点从树里摘出来，挂到前面那个可见兄弟上（见 MindNode.hiddenAfter）。
 * 外框、概要的跨度按可见的兄弟重算，原始跨度记下来，没改过就原样写回
 */
export function stripHidden(node: MindNode, onRemove?: (n: MindNode) => void): void {
  const all = node.children;
  if (all.some((c) => c.hidden)) {
    for (let i = 0; i < all.length; i++) {
      const c = all[i];
      if (c.hidden) continue;
      for (const g of [c.box, c.summary]) {
        if (!g || g.span <= 1) continue;
        const visible = all.slice(i, i + g.span).filter((x) => !x.hidden).length;
        if (visible !== g.span) {
          g.raw = { span: g.span, visible };
          g.span = visible;
        }
      }
    }
    const kept: MindNode[] = [];
    for (const c of all) {
      if (!c.hidden) {
        kept.push(c);
        continue;
      }
      const prev = kept[kept.length - 1];
      if (prev) prev.hiddenAfter = [...(prev.hiddenAfter ?? []), c];
      else node.hiddenFirst = [...(node.hiddenFirst ?? []), c];
      if (onRemove) walk(c, onRemove);
    }
    node.children = kept;
  }
  for (const c of node.children) stripHidden(c, onRemove);
  for (const t of topicsOf(node)) stripHidden(t, onRemove);
}

/** 右键「在脑图中隐藏」：打上 %%hide%%，从树里摘掉（写回时原位放回） */
export function hideNode(node: MindNode, handOver = true): boolean {
  const parent = node.parent;
  if (!parent) return false;
  const idx = parent.children.indexOf(node);
  if (idx < 0) return false;
  passTopic(node);
  if (handOver) handSummaryOver([node]);
  node.hidden = true;
  const prev = parent.children[idx - 1];
  const moving = [node, ...(node.hiddenAfter ?? [])];
  node.hiddenAfter = undefined;
  if (prev) prev.hiddenAfter = [...(prev.hiddenAfter ?? []), ...moving];
  else parent.hiddenFirst = [...(parent.hiddenFirst ?? []), ...moving];
  parent.children.splice(idx, 1);
  // 罩着它的外框 / 概要少罩一个
  parent.children.forEach((s, i) => {
    if (i >= idx) return;
    for (const g of [s.box, s.summary]) if (g && i + g.span > idx) g.span = Math.max(1, g.span - 1);
  });
  return true;
}

export function removeNode(node: MindNode): boolean {
  const parent = node.parent;
  if (!parent) return false;
  // 删概要主题：这个概要整个去掉（被括住的兄弟不动）
  if (isSummaryTopic(node)) {
    node.topicOf!.summary = undefined;
    node.topicOf = undefined;
    node.parent = null;
    return true;
  }
  const idx = parent.children.indexOf(node);
  if (idx < 0) return false;
  releaseLead(node);
  releaseHidden(node);
  passTopic(node);
  parent.children.splice(idx, 1);
  node.parent = null;
  return true;
}

/**
 * 概要的起始节点要被删掉：概要主题和它的子树不能跟着丢（用户没选它）。
 * 范围里后面还有兄弟就交给下一个兄弟接着括；没有了，概要主题就留在原处当普通节点
 */
function passTopic(node: MindNode): void {
  const g = node.summary;
  const t = g?.topic;
  if (!g || !t) return;
  const sibs = node.parent!.children;
  const idx = sibs.indexOf(node);
  const next = sibs[idx + 1];
  node.summary = undefined;
  if (g.span > 1 && next && !next.summary) {
    next.summary = { span: g.span - 1, text: "", topic: t };
    t.topicOf = next;
    return;
  }
  t.topicOf = undefined;
  sibs.splice(idx + 1, 0, t);
}

/**
 * 只删节点本身：子节点按原顺序接到父节点下、它原来的位置。
 * 前面兄弟的外框 / 概要要是罩着它，改成罩住接上来的这几个。返回接上来的子节点
 */
export function removeNodeKeepChildren(node: MindNode, style: DocStyle): MindNode[] {
  const parent = node.parent;
  if (!parent) return [];
  const idx = parent.children.indexOf(node);
  const kids = [...node.children];
  const extra = kids.length - 1;
  // 它自己是概要主题的起始节点：概要交给接上来的第一个子节点，范围连同接上来的几个一起括
  // （第一个子节点自己已经有概要时交不过去，就走 removeNode 里的 passTopic：概要主题留下当普通节点）
  const own = node.summary;
  if (own?.topic && kids.length && !kids[0].summary) {
    node.summary = undefined;
    kids[0].summary = { ...own, span: own.span + extra, raw: undefined };
    own.topic.topicOf = kids[0];
  }
  if (own && !own.topic && own.anchor && kids.length && !kids[0].summary) {
    node.summary = undefined;
    kids[0].summary = { ...own, span: own.span + extra, raw: undefined };
  } else if (own && !own.topic && !kids.length) handSummaryOver([node]);
  // 连着关联线的外框也一样交给接上来的第一个；没有子节点就交给框里的下一个
  const box = node.box;
  if (box?.anchor && kids.length && !kids[0].box) {
    node.box = undefined;
    kids[0].box = { ...box, span: box.span + extra, raw: undefined };
  } else if (!kids.length) handBoxOver([node]);
  parent.children.forEach((s, i) => {
    if (i >= idx) return;
    if (s.box && i + s.box.span > idx) s.box.span = Math.max(1, s.box.span + extra);
    if (s.summary && i + s.summary.span > idx) s.summary.span = Math.max(1, s.summary.span + extra);
  });
  kids.forEach((c, i) => moveNode(c, parent, idx + 1 + i, style));
  removeNode(node);
  return kids;
}

/**
 * 移动节点到新父节点的 index 位置；禁止移到自己的子树里。
 * 挪完之后排在它后面、只能升成标题才写得回去的列表兄弟会被升级，记进 promoted（给界面提示用）
 */
export function moveNode(node: MindNode, newParent: MindNode, index: number, style: DocStyle, promoted?: MindNode[]): boolean {
  if (node === newParent || isAncestor(node, newParent) || !node.parent || isSummaryTopic(node)) return false;
  const oldParent = node.parent;
  releaseLead(node);
  releaseHidden(node);
  const oldIdx = oldParent.children.indexOf(node);
  oldParent.children.splice(oldIdx, 1);
  if (oldParent === newParent && index > oldIdx) index -= 1;
  const at = Math.max(0, Math.min(index, newParent.children.length));
  newParent.children.splice(at, 0, node);
  node.parent = newParent;
  // 从编号组拖到没编号的一组：有序列表的项目符号（2.）换回普通的，不然会把那组列表从中间断开
  if (oldParent !== newParent && !newParent.numbered && orderedBullet(node.bullet)) node.bullet = "";
  // 自由主题只能挂在中心主题下；挪到别处就是普通节点了
  if (newParent.parent) clearFloat(node);
  settleKind(node, style, promoted);
  refreshDepth(node);
  return true;
}

/**
 * 同一层里标题只能排在列表后面：写回时列表先写、标题后写（标题会把后面的列表都收进自己名下），
 * 顺序不对的话存一次就乱了。node 刚放到这里，按位置定它的写法：
 * - 这一层能写标题，并且它本来就是标题、或者前面已经有标题兄弟：它保持 / 变成标题，
 *   排在它后面的列表兄弟一起升成同级标题（不把标题降成列表，#10）
 * - 否则跟着这一层写成列表
 * 子树里的标题级别在序列化时统一重算
 */
function settleKind(node: MindNode, style: DocStyle, promoted?: MindNode[]): void {
  const parent = node.parent!;
  const sibs = parent.children;
  const at = sibs.indexOf(node);
  const otherHeading = sibs.find((c) => c !== node && c.kind === "heading");
  const below = kindBelow(parent, style);
  const headingLevel = otherHeading?.level ?? (below.kind === "heading" ? below.level : 0);
  const headingBefore = sibs.slice(0, at).some((c) => c.kind === "heading");
  if (headingLevel && (node.kind === "heading" || headingBefore)) {
    toHeading(node, headingLevel);
    for (const c of sibs.slice(at + 1)) {
      if (c.kind === "heading") continue;
      toHeading(c, headingLevel);
      promoted?.push(c);
    }
    return;
  }
  node.kind = "list";
  node.level = 0;
}

/** 列表项改写成标题：属于它的块 ID 并进文字（标题行不单独写 ^id），前置段落交给父节点 */
export function toHeading(node: MindNode, level: number): void {
  if (node.kind === "list") {
    if (node.blockId) {
      node.text = `${node.text} ^${node.blockId}`.trim();
      node.blockId = undefined;
    }
    releaseLead(node);
    node.hardBreak = false;
  }
  node.kind = "heading";
  node.level = level;
}

/** 父节点之下应当用什么写法：不看兄弟，只看父节点 */
function kindBelow(parent: MindNode, style: DocStyle): { kind: NodeKind; level: number } {
  if (parent.kind === "heading" && parent.level + 1 <= Math.min(maxHeading(), style.maxHeadingLevel)) {
    return { kind: "heading", level: parent.level + 1 };
  }
  return { kind: "list", level: 0 };
}

/** 把一棵游离的子树（粘贴、导入得到的）挂到 parent 下，并按新位置重算 kind/level/depth */
export function attachSubtree(node: MindNode, parent: MindNode, style: DocStyle, index?: number): void {
  const top = kindForNewChild(parent, style);
  node.parent = parent;
  // 粘贴进来的子树不带自由主题的位置（挂在中心主题下也会和原来的叠在一起），也不带原来位置上的前置段落
  clearFloat(node);
  node.lead = "";
  const at = index === undefined ? parent.children.length : Math.max(0, Math.min(index, parent.children.length));
  parent.children.splice(at, 0, node);
  node.kind = top.kind;
  node.level = top.level;
  node.depth = parent.depth + 1;
  if (!parent.numbered && orderedBullet(node.bullet)) node.bullet = "";
  const fix = (n: MindNode) => {
    const k = kindBelow(n, style);
    // 剪切过来的隐藏节点也在里面（挂在 hiddenFirst / hiddenAfter 上）
    for (const c of allChildren(n)) {
      c.parent = n;
      c.kind = k.kind;
      c.level = k.level;
      c.depth = n.depth + 1;
      fix(c);
    }
  };
  fix(node);
}

/** 关联线那两项的拷贝；没有的不带上 */
function cloneLinks(h: RelHolder): RelHolder {
  return {
    ...(h.anchor ? { anchor: h.anchor } : {}),
    ...(h.rels
      ? {
          rels: h.rels.map((r) => ({
            ...r,
            ...(r.c ? { c: { ...r.c } } : {}),
            ...(r.c1 ? { c1: { ...r.c1 } } : {}),
            ...(r.c2 ? { c2: { ...r.c2 } } : {}),
          })),
        }
      : {}),
  };
}

/** 深拷贝一棵子树（不含 parent 指针的循环），用于历史或测试 */
export function cloneTree(node: MindNode, parent: MindNode | null = null): MindNode {
  const copy = createNode({
    parent,
    text: node.text,
    note: node.note,
    tail: node.tail,
    lead: node.lead,
    hardBreak: node.hardBreak,
    color: node.color,
    borderColor: node.borderColor,
    borderWidth: node.borderWidth,
    borderStyle: node.borderStyle,
    folded: node.folded,
    box: node.box && { ...node.box, ...cloneLinks(node.box) },
    summary: node.summary && { ...node.summary, ...cloneLinks(node.summary) },
    width: node.width,
    textScale: node.textScale,
    imgSide: node.imgSide,
    side: node.side,
    layout: node.layout,
    review: node.review,
    reviewId: node.reviewId,
    float: node.float && { ...node.float },
    frame: node.frame && { ...node.frame, ...cloneLinks(node.frame) },
    callout: node.callout,
    calloutColor: node.calloutColor,
    kind: node.kind,
    level: node.level,
    bullet: node.bullet,
    blockId: node.blockId,
    foldId: node.foldId,
    hidden: node.hidden,
    table: node.table,
    progress: node.progress,
    numbered: node.numbered,
    numStyle: node.numStyle,
    ...cloneLinks(node),
    xsummary: node.xsummary && { ...node.xsummary, ...cloneLinks(node.xsummary) },
    topicSpan: node.topicSpan,
  });
  if (node.summary?.topic) {
    const t = cloneTree(node.summary.topic, parent);
    t.topicOf = copy;
    copy.summary!.topic = t;
  }
  copy.children = node.children.map((c) => cloneTree(c, copy));
  if (node.hiddenFirst) copy.hiddenFirst = node.hiddenFirst.map((c) => cloneTree(c, copy));
  if (node.hiddenAfter) copy.hiddenAfter = node.hiddenAfter.map((c) => cloneTree(c, parent));
  return copy;
}

/** 有序列表的项目符号（1. / 1)），返回数字和分隔符 */
export function orderedBullet(bullet: string): { n: number; delim: string; pad: number } | null {
  const m = /^(\d{1,9})([.)])$/.exec(bullet);
  // 补零的写法（01. 02.）记下位数，写回时照着补
  return m ? { n: Number(m[1]), delim: m[2], pad: m[1].startsWith("0") ? m[1].length : 0 } : null;
}

/** 节点开头手打的序号：「1. 」「2) 」「3、」 */
export const TYPED_NUMBER_RE = /^\d{1,3}(?:[.)．]\s+|、\s*)(?=\S)/;

/**
 * 打字编号该不该触发（设置 numberByTyping）。以前开头是「数字、」就触发，正常记的数字会被悄悄吃掉
 * （花满楼反馈：「1、2、3号楼」的「1、」没了；旧笔记里本来就这么写的节点，进编辑什么都不改回车也会被吃）。现在要同时满足：
 * - 这次编辑新打出来的：原来的文字开头没有序号
 * - 数字等于它在这组同级里的位置（第 1 个打 1，第 3 个打 3；编号从几开始按 numberStart）
 * - 序号后面紧跟着的不是数字：「1、2、3号楼」「1. 2023 年」多半是正文
 */
export function typedNumberApplies(node: MindNode, oldText: string, newText: string): boolean {
  const m = /^(\d{1,3})(?:[.)．]\s+|、\s*)(?=\S)/.exec(newText);
  const p = node.parent;
  if (!m || !p || TYPED_NUMBER_RE.test(oldText)) return false;
  if (/^\d/.test(newText.slice(m[0].length))) return false;
  const kids = p.children.filter((c) => !c.topicOf && !c.float);
  const i = kids.indexOf(node);
  return i >= 0 && Number(m[1]) === numberStart(p) + i;
}

/**
 * 开编号时去掉这组同级手打的序号：每个都以「数字. 」开头才去，只有几个带数字的多半是正文，不碰。
 * 返回有没有改
 */
export function stripTypedNumbers(parent: MindNode): boolean {
  const kids = parent.children.filter((c) => !c.topicOf && !c.float);
  if (!kids.length || !kids.every((c) => TYPED_NUMBER_RE.test(c.text))) return false;
  for (const c of kids) c.text = c.text.replace(TYPED_NUMBER_RE, "");
  return true;
}

/** 编号从几开始：第一个列表子节点是有序列表就用它的数字（Markdown 也是这样），否则从 1 */
export function numberStart(parent: MindNode): number {
  const first = fileChildren(parent).find((c) => c.kind === "list");
  return (first && orderedBullet(first.bullet)?.n) ?? 1;
}

/** 编号样式：1. 2. / A. B. / a. b. / I. II. / i. ii. / 层级 1、1.1、1.1.1 */
export type NumStyle = "1" | "A" | "a" | "I" | "i" | "1.1";
export const NUM_STYLES: readonly NumStyle[] = ["1", "A", "a", "I", "i", "1.1"];

export function isNumStyle(v: unknown): v is NumStyle {
  return typeof v === "string" && (NUM_STYLES as readonly string[]).includes(v);
}

/** 1 → A、26 → Z、27 → AA（Excel 列名那样）；0 和负数没有字母，照写数字 */
export function alphaNumber(n: number): string {
  if (!Number.isInteger(n) || n < 1) return String(n);
  let s = "";
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
}

/** 罗马数字：1–3999；超出范围的照写数字 */
export function romanNumber(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 3999) return String(n);
  const table: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let s = "";
  let x = n;
  for (const [v, r] of table) while (x >= v) {
    s += r;
    x -= v;
  }
  return s;
}

/** 第 n 个按样式写成的编号（不含层级前缀）：1. / A. / a. / IV. / iv.；层级编号单独处理 */
export function formatNumber(n: number, style: NumStyle): string {
  switch (style) {
    case "A":
      return `${alphaNumber(n)}.`;
    case "a":
      return `${alphaNumber(n).toLowerCase()}.`;
    case "I":
      return `${romanNumber(n)}.`;
    case "i":
      return `${romanNumber(n).toLowerCase()}.`;
    case "1.1":
      return String(n);
    default:
      return `${n}.`;
  }
}

/**
 * 这组子节点实际用的编号样式：自己写了就用自己的；没写时，本节点自己的编号是层级编号（上一级开了层级编号），
 * 就接着用层级编号（1 → 1.1 → 1.1.1），否则 1. 2. 3.
 */
export function numStyleOf(parent: MindNode): NumStyle {
  if (parent.numStyle) return parent.numStyle;
  return inheritsHierarchy(parent) ? "1.1" : "1";
}

/** 节点自己的编号是层级编号：它这一组开了编号、样式是层级编号（概要主题、自由主题不算） */
export function inheritsHierarchy(node: MindNode): boolean {
  const p = node.parent;
  if (!p?.numbered || node.topicOf || node.float) return false;
  return numStyleOf(p) === "1.1";
}

/** 编号组里节点前面显示的编号（「3.」「C.」「2.3.1」）；父节点没开编号、概要主题、自由主题返回 null */
export function numberLabel(node: MindNode): string | null {
  const p = node.parent;
  if (!p?.numbered || node.topicOf || node.float) return null;
  const kids = p.children.filter((c) => !c.topicOf && !c.float);
  const i = kids.indexOf(node);
  if (i < 0) return null;
  const n = numberStart(p) + i;
  const style = numStyleOf(p);
  if (style !== "1.1") return formatNumber(n, style);
  // 层级编号：前面接上父节点自己的编号（去掉末尾的点）；父节点没编号就从这一级开始
  const chain = numberLabel(p)?.replace(/[.)]$/, "");
  return chain ? `${chain}.${n}` : String(n);
}

/**
 * 给这个节点加子节点前调用：它自己的编号是层级编号、还没有子节点时，子节点接着编（2.3 下面加的是 2.3.1）。
 * 返回有没有改
 */
export function continueHierarchy(parent: MindNode): boolean {
  if (parent.numbered || parent.children.length || !inheritsHierarchy(parent)) return false;
  parent.numbered = true;
  return true;
}

/**
 * 重新解析后（Markdown 里改了、撤销、外部改动），把新树里没变的节点对上旧树，沿用旧的编号：
 * 画布按编号复用节点的 DOM，只有真正改了的节点重建，几千个节点的笔记打字时不用整张重画。
 * 从根往下一层层对：同一层里种类和文字都一样的按顺序配对，配上的再往下对它的子节点
 */
export function adoptIds(prev: MindNode, next: MindNode): void {
  const key = (n: MindNode) => n.kind + "\u0001" + n.text;
  const match = (a: MindNode, b: MindNode) => {
    b.id = a.id;
    const pool = new Map<string, MindNode[]>();
    for (const c of fileChildren(a)) {
      const list = pool.get(key(c));
      if (list) list.push(c);
      else pool.set(key(c), [c]);
    }
    for (const c of fileChildren(b)) {
      const old = pool.get(key(c))?.shift();
      if (old) match(old, c);
    }
  };
  match(prev, next);
}

// ---------- 多个自由主题的外框 ----------

/** 中心主题下（连隐藏的）属于外框 id 的自由主题，按笔记里的顺序 */
export function frameMembers(root: MindNode, id: string): MindNode[] {
  return allChildren(root).filter((c) => c.frame?.id === id);
}

/** 新外框的 id：f1、f2……，不和笔记里已有的外框重复 */
export function newFrameId(root: MindNode): string {
  const used = new Set<string>();
  for (const c of allChildren(root)) if (c.frame) used.add(c.frame.id);
  let i = 1;
  while (used.has(`f${i}`)) i++;
  return `f${i}`;
}

// ---------- 连在外框 / 概要上的关联线（GitHub #93、#116） ----------

export type RelEndKind = "node" | "box" | "frame" | "summary" | "xsummary";
/** 关联线的一头在哪：节点自己，或以它为起始节点的外框 / 普通概要 / 跨分支概要、它所在的自由主题外框 */
export interface RelEnd {
  kind: RelEndKind;
  node: MindNode;
}

/** 这一头挂线的对象；对应元素已经没了返回 undefined */
export function endHolder(e: RelEnd): RelHolder | undefined {
  switch (e.kind) {
    case "node":
      return e.node;
    case "box":
      return e.node.box;
    case "frame":
      return e.node.frame;
    case "summary":
      return e.node.summary && !e.node.summary.topic ? e.node.summary : undefined;
    case "xsummary":
      return e.node.xsummary;
  }
}

/** 走一遍图里所有能挂关联线的：节点、它的外框、自由主题外框（每个只走一次）、普通概要、跨分支概要。hidden：连隐藏的节点 */
export function eachRelEnd(root: MindNode, fn: (holder: RelHolder, end: RelEnd) => void, hidden = true): void {
  const frames = new Set<FloatFrame>();
  (hidden ? walkAll : walkMap)(root, (node) => {
    fn(node, { kind: "node", node });
    if (node.box) fn(node.box, { kind: "box", node });
    if (node.frame && !frames.has(node.frame)) {
      frames.add(node.frame);
      fn(node.frame, { kind: "frame", node });
    }
    if (node.summary && !node.summary.topic) fn(node.summary, { kind: "summary", node });
    if (node.xsummary) fn(node.xsummary, { kind: "xsummary", node });
  });
}

/** 两个外框或普通概要并成一个（给起始节点插入父节点时）：线都留下，指到被并掉那个的改指留下的 */
function mergeLinks(at: MindNode, keep: RelHolder | undefined, gone: RelHolder): RelHolder {
  if (!keep || (!keep.anchor && !gone.anchor)) return {};
  const anchor = keep.anchor ?? gone.anchor!;
  const rels = [...(keep.rels ?? []), ...(gone.rels ?? [])];
  let root = at;
  while (root.parent) root = root.parent;
  const redirect = (r: Relation) => {
    if (r.to === gone.anchor) r.to = anchor;
  };
  eachRelEnd(root, (h) => h.rels?.forEach(redirect));
  rels.forEach(redirect);
  const left = rels.filter((r) => r.to !== anchor);
  return { anchor, rels: left.length ? left : undefined };
}

function freshNodeAnchor(root: MindNode): string {
  const used = new Set<string>();
  eachRelEnd(root, (h, end) => {
    if (h.anchor) used.add(h.anchor);
    for (const r of h.rels ?? []) used.add(r.to);
    if (end.kind === "node" && end.node.xsummary) used.add(end.node.xsummary.to);
  });
  let i = 1;
  while (used.has(`r${i}`)) i++;
  return `r${i}`;
}

function mergeIntoTopic(at: MindNode, topic: MindNode, gone: RelHolder): void {
  if (!gone.anchor && !gone.rels?.length) return;
  let root = at;
  while (root.parent) root = root.parent;
  let referenced = false;
  if (gone.anchor) {
    eachRelEnd(root, (h, end) => {
      if (h.rels?.some((r) => r.to === gone.anchor)) referenced = true;
      if (end.kind === "node" && end.node.xsummary?.to === gone.anchor) referenced = true;
    });
  }
  const rels = [...(topic.rels ?? []), ...(gone.rels ?? [])];
  if (gone.anchor && referenced) {
    const anchor = topic.anchor ?? freshNodeAnchor(root);
    topic.anchor = anchor;
    const redirect = (r: Relation) => {
      if (r.to === gone.anchor) r.to = anchor;
    };
    eachRelEnd(root, (h, end) => {
      h.rels?.forEach(redirect);
      if (end.kind === "node" && end.node.xsummary && end.node.xsummary.to === gone.anchor) end.node.xsummary.to = anchor;
    });
    rels.forEach(redirect);
  }
  const left = topic.anchor ? rels.filter((r) => r.to !== topic.anchor) : rels;
  topic.rels = left.length ? left : undefined;
}

/**
 * 这几个节点要离开它们那一排（删掉、挂到别处）之前：连着关联线的外框，起始节点要走、框里还有别的留下，
 * 就把外框交给留下的第一个，线跟着框。框里的都走（整组拖走）就不动，外框跟着起始节点一起走
 */
export function handBoxOver(leaving: readonly MindNode[]): void {
  for (const n of leaving) {
    const g = n.box;
    if (!g?.anchor || !n.parent || isSummaryTopic(n)) continue;
    const [from, to] = groupRange(n, "box");
    const stay = n.parent.children.slice(from, to + 1).filter((c) => !leaving.includes(c));
    if (!stay.length || stay[0].box) continue;
    stay[0].box = { ...g, span: stay.length, raw: undefined };
    n.box = undefined;
  }
}

/** 同 handBoxOver：连着关联线的普通概要，起始节点要离开时交给范围里留下的第一个兄弟 */
export function handSummaryOver(leaving: readonly MindNode[]): void {
  for (const n of leaving) {
    const g = n.summary;
    if (!g || g.topic || !g.anchor || !n.parent || isSummaryTopic(n)) continue;
    const [from, to] = groupRange(n, "summary");
    const stay = n.parent.children.slice(from, to + 1).filter((c) => !leaving.includes(c));
    if (!stay.length || stay[0].summary) continue;
    stay[0].summary = { ...g, span: stay.length, raw: undefined };
    n.summary = undefined;
  }
}

/**
 * 清理全图悬空关联线与无引用标识：
 * 1) 先清掉目标节点已不在的跨分支概要，再收集存活端点 anchor，防止指向失效 _xsumN 的外链漏删；
 * 2) 隐藏节点仍参与（它们的 id 和线还在笔记里）；有线出发的非节点端点标识保留，写回时靠它分清线归属
 */
export function pruneRels(root: MindNode): void {
  const nodes = new Set<string>();
  walkAll(root, (n) => {
    if (n.anchor) nodes.add(n.anchor);
  });
  walkAll(root, (n) => {
    if (n.xsummary && !nodes.has(n.xsummary.to)) n.xsummary = undefined;
  });
  const anchors = new Set<string>();
  const targets = new Set<string>();
  eachRelEnd(root, (h) => {
    if (h.anchor) anchors.add(h.anchor);
  });
  eachRelEnd(root, (h, end) => {
    if (end.kind === "node" && end.node.xsummary) targets.add(end.node.xsummary.to);
    if (!h.rels) return;
    h.rels = h.rels.filter((r) => anchors.has(r.to));
    if (!h.rels.length) h.rels = undefined;
    for (const r of h.rels ?? []) targets.add(r.to);
  });
  eachRelEnd(root, (h, end) => {
    if (h.anchor && !targets.has(h.anchor) && (end.kind === "node" || !h.rels)) h.anchor = undefined;
  });
}

/** 节点（含概要主题及其子树）是否还挂在当前这棵树的 root 上 */
export function isNodeInDoc(root: MindNode, node: MindNode): boolean {
  let n = node;
  while (n.parent) {
    if (!n.parent.children.includes(n)) {
      if (!isSummaryTopic(n) || n.topicOf!.parent !== n.parent || !n.parent.children.includes(n.topicOf!)) return false;
    }
    n = n.parent;
  }
  return n === root;
}

/** 给这几个自由主题加一个共同的外框（已经在别的外框里的先离开那个外框）；返回外框 id */
export function addFrame(root: MindNode, members: MindNode[], title = ""): string {
  const id = newFrameId(root);
  const frame: FloatFrame = { id, title };
  for (const m of members) m.frame = frame;
  return id;
}

/** 去掉外框（成员不动） */
export function removeFrame(root: MindNode, id: string): void {
  for (const m of frameMembers(root, id)) m.frame = undefined;
}

export function setFrameTitle(root: MindNode, id: string, title: string): void {
  const members = frameMembers(root, id);
  if (!members.length) return;
  const frame = { ...members[0].frame!, title };
  for (const m of members) m.frame = frame;
}

/**
 * 解析完：同一外框的成员标题统一成笔记里第一个写了标题的那个（标题只写在第一个成员上，
 * 第一个成员删掉后由下一个接着写）。只看中心主题的直接子节点。
 * 成员共用同一个对象：连在外框上的关联线也只写在第一个成员上，哪个成员删掉、移走都不会把线带走
 */
export function unifyFrames(root: MindNode): void {
  const frames = new Map<string, FloatFrame>();
  for (const c of allChildren(root)) {
    if (!c.frame) continue;
    const f = frames.get(c.frame.id);
    if (!f) {
      frames.set(c.frame.id, c.frame);
      continue;
    }
    if (c.frame !== f) {
      f.title ||= c.frame.title;
      if (!f.anchor && c.frame.anchor) f.anchor = c.frame.anchor;
      if (c.frame.rels) f.rels = [...(f.rels ?? []), ...c.frame.rels];
    }
    c.frame = f;
  }
}
