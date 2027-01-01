/**
 * 布局引擎：不依赖 DOM，节点尺寸由调用方测量后传入。
 *
 *   logic-right  逻辑图（向右）：子节点垂直堆叠在父节点右侧，对父节点居中
 *   mindmap      思维导图：主主题左右分布，顺时针
 *   org-down     组织结构图：子节点水平排在父节点下方
 *   logic-left   逻辑图（向左）：逻辑图整块朝左长（就是 leftward 的逻辑图）
 *   org-up       组织结构图（向上）：按组织结构图排好再上下翻过来（mirrorUp），节点连同挂在下面的备注当一个整体翻，
 *                里面的字、备注、设了自己结构的分支不翻
 *   brace-right  括号图（向右）/ brace-left（向左）：位置和逻辑图一样，父子之间不画一条条连线，
 *                一组子节点前面画一个大括号，尖对着父节点（见 braceMapPath）
 *   tree-right   树形图：子节点在父节点下方向右缩进，像文件树
 *   timeline-*   时间轴：主主题按顺序串在一条带箭头的主轴上（横向从左到右、纵向从上到下），
 *                每个主主题连同分支照现成的结构排（横向用树形图、纵向用逻辑图），
 *                同侧 / 交错地挂在主轴旁边；交错时相邻分支在两侧，往中间挤；
 *                timeline-v-both 的主主题在主轴上，每个主主题的子节点左右两边都能有（见 splitBoth）
 *   fishbone-*   鱼骨图：中心主题是鱼头（right 在右、left 在左），一条横向主骨通到鱼头；主主题挂在斜着的大骨末端，
 *                上下交替，第一个离鱼头最近；二级主题从大骨上横着伸出（小骨），三级以下挂在二级下面按树形图缩进
 *   table        表格（树状表格）：每个节点一个格子，第几级在第几列，不画连线（见 layout-table.ts）
 *   panels       框图：有子主题的是带标题的大框，没有的是卡片，框里的子项分列排，不画连线（见 layout-panels.ts）
 */

import { t } from "./i18n";
import { boxGroups, type BranchLayout, isSummaryTopic, MindNode, ownLayout, type RelArrow, type RelShape, summaryGroups, visibleChildren, walkMap } from "./model";
import { placeCrosses, type PlacedCross } from "./cross-summary";
import { layoutPanels, outerBox, type PanelInfo, unmirrorPanels } from "./layout-panels";
import { type CellInfo, type CellSizing, isTable, layoutTable } from "./layout-table";

export type Structure =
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
  | "fishbone-right"
  | "fishbone-left"
  | "table"
  | "table-top"
  | "panels";
/** label 是 getter：模块加载时界面语言还没定，用到时再取 */
export const STRUCTURES: { id: Structure; readonly label: string }[] = [
  { id: "logic-right", get label() { return t("structure.logicRight"); } },
  { id: "logic-left", get label() { return t("structure.logicLeft"); } },
  { id: "brace-right", get label() { return t("structure.braceRight"); } },
  { id: "brace-left", get label() { return t("structure.braceLeft"); } },
  { id: "mindmap", get label() { return t("structure.mindmap"); } },
  { id: "org-down", get label() { return t("structure.orgDown"); } },
  { id: "org-up", get label() { return t("structure.orgUp"); } },
  { id: "tree-right", get label() { return t("structure.treeRight"); } },
  { id: "timeline-h", get label() { return t("structure.timelineH"); } },
  { id: "timeline-h-alt", get label() { return t("structure.timelineHAlt"); } },
  { id: "timeline-v-right", get label() { return t("structure.timelineVRight"); } },
  { id: "timeline-v-left", get label() { return t("structure.timelineVLeft"); } },
  { id: "timeline-v-alt", get label() { return t("structure.timelineVAlt"); } },
  { id: "timeline-v-both", get label() { return t("structure.timelineVBoth"); } },
  { id: "fishbone-right", get label() { return t("structure.fishboneRight"); } },
  { id: "fishbone-left", get label() { return t("structure.fishboneLeft"); } },
  { id: "table", get label() { return t("structure.table"); } },
  { id: "table-top", get label() { return t("structure.tableTop"); } },
  { id: "panels", get label() { return t("structure.panels"); } },
];
export function isBrace(s: Structure | BranchLayout): boolean {
  return s === "brace-right" || s === "brace-left";
}
/** 括号图排的位置、怎么拖、方向键怎么走都和逻辑图一样，只有连线不同：这些判断里当逻辑图看 */
export function plainStructure(s: Structure): Structure {
  return s === "brace-right" ? "logic-right" : s === "brace-left" ? "logic-left" : s;
}
/**
 * 括号图里中心主题到主主题的距离：和别的层级一样宽，大括号正好占满（逻辑图那么宽的话，括号离中心主题很远）。
 * 别的结构原样返回
 */
export function rootGap(s: Structure, o: Pick<LayoutOptions, "gapRoot" | "gapLevel">): number {
  return isBrace(s) ? Math.min(o.gapRoot, o.gapLevel) : o.gapRoot;
}
export function isFishbone(s: Structure): boolean {
  return s === "fishbone-right" || s === "fishbone-left";
}
export function isTimeline(s: Structure): boolean {
  return s.startsWith("timeline-");
}
/** 横向时间轴（主轴从左到右） */
export function isTimelineH(s: Structure): boolean {
  return s === "timeline-h" || s === "timeline-h-alt";
}
export function isStructure(s: unknown): s is Structure {
  return STRUCTURES.some((x) => x.id === s);
}

/**
 * 子节点相对父节点的方向；连线和折叠徽章都按它画。
 * up：横向时间轴里分支朝上长的主主题（折叠按钮在上面）；tree-up：它的直接子节点，竖干从主主题顶边往上；
 * rib：鱼骨图的二级主题，连线是从父主题那根斜骨上横着伸过来的小骨
 */
export type Side = "right" | "left" | "down" | "tree" | "up" | "tree-up" | "rib";

export interface Size {
  w: number;
  h: number;
}

export interface LayoutOptions {
  structure: Structure;
  /** 根节点到主主题的距离 */
  gapRoot: number;
  /** 其余层级之间的距离 */
  gapLevel: number;
  /** 兄弟节点之间的距离 */
  gapSibling: number;
  /** 主主题之间的距离 */
  gapMain: number;
  /** 混合结构内部用：逻辑图整块朝左长（分支挂在父节点左边时） */
  leftward?: boolean;
  /** 内部用：括号图，按逻辑图排，子节点记上 Placed.brace */
  brace?: boolean;
  /** 混合结构内部用：组织结构图（向上）先按向下排再翻过来，排的时候是 true */
  upward?: boolean;
  /** 混合结构内部用：纵向时间轴（左右两侧）的一个主主题连同分支。子节点按 splitBoth 分两边，两边都从上往下排 */
  bothSides?: boolean;
  /** 正在拖的自由主题临时排在这里（不改 node.float）；返回 undefined 就按 node.float 排 */
  floatAt?: (node: MindNode) => { x: number; y: number } | undefined;
  /** 跨级概要的文字伸出了共同上级的分支：这些节点（共同上级）在堆叠方向上前后各让出这么多。layoutMap 第二遍排版时填 */
  xpad?: Map<string, number>;
  /**
   * 展开的备注和标题连成一张卡片的节点（设置「展开的备注」）：标题和备注一样宽、中间没有缝，整张卡片当一个节点排，
   * 备注永远紧贴标题，不会放到整个分支下面。不给就和以前完全一样。框图的卡片不看它（见 layout-panels.ts）
   */
  noteCard?: (node: MindNode) => boolean;
  /** 表格结构的列宽和格子高度（见 layout-table.ts）；不给就用节点自己的宽度、自然高度 */
  cells?: CellSizing;
  /** 内部用：禁止节点挂上下分支（时间轴/鱼骨图分支、非水平结构的自由主题） */
  noSideBranches?: boolean;
  /** 内部用：上下分支子排版时，外框/概要跨度按父节点完整子节点列表计算 */
  sideGroup?: boolean;
  /** 内部用：上下分支第一层到父节点的竖向间距 */
  sideGapV?: number;
  /** 内部用：禁止根节点挂朝向父节点的反向分支（防止父子连线穿透子节点） */
  forbidRootSide?: "up" | "down";
}

export const DEFAULT_LAYOUT: LayoutOptions = {
  structure: "logic-right",
  gapRoot: 96,
  gapLevel: 36,
  gapSibling: 12,
  gapMain: 40,
};

/** 树形图的缩进；连线的竖干画在缩进的一半处 */
export const TREE_INDENT = 32;

/** 外框到框内内容的留白；有标题时顶部再多留一行 */
export const BOX_PAD = 10;
export const BOX_TITLE_H = 24;

/** 概要：括号离被括内容的距离、括号的厚度、括号尖到文字的距离 */
export const SUMMARY_GAP = 10;
export const BRACE_W = 12;
export const SUMMARY_LABEL_GAP = 6;

/** 标注气泡和节点之间的距离（尖角画在这段空隙里） */
export const CALLOUT_GAP = 12;

/** 展开的备注和节点之间的距离 */
export const NOTE_GAP = 6;

export interface Placed {
  node: MindNode;
  x: number;
  y: number;
  w: number;
  h: number;
  side: Side;
  /**
   * 节点下方挂着展开的备注时，备注连同间距的高度。组织结构图和树形图的子节点连线从备注底下出来，
   * 不从备注里穿过；其余结构连线从节点侧面出，用不上
   */
  stem?: number;
  /** 标题和展开的备注连成一张卡片时，接在标题下面的备注有多高；整张卡片的高度是 h + card */
  card?: number;
  /** 括号图里的子节点：和同一侧的兄弟共用一个大括号，不单独连到父节点 */
  brace?: boolean;
  /** 鱼骨图的主主题：它那根斜骨（从主骨上的点到主题）；子主题的小骨横着接到这根线上 */
  bone?: Segment;
  /**
   * 折叠按钮放在哪一边（子节点长的方向）。不写就按 side：left 在左、down 在下、up 在上、其余在右。
   * 设了自己结构的分支根节点、鱼头向右的鱼骨图的二级主题和 side 推出来的不一样，才写
   */
  toggle?: "right" | "left" | "down" | "up";
  /**
   * 设了自己结构的分支根节点：整块朝父节点那条边的位置（right / left 是 x，down / tree 不用、down 是 y）。
   * 根节点不在这条边上时（比如向左的纵向时间轴，分支伸到根节点左边），连线先弯到这条边，再直着接进根节点，
   * 不从分支里穿过去
   */
  entry?: number;
  /**
   * 上下分支（ups / downs）超出本节点自身左右边界的宽度，供主方向连线避让整块上下分支
   */
  spread?: { left: number; right: number };
  /**
   * 表格结构里的格子：值是这张表的根节点 id。节点框撑满 x、y、w、h（不是量出来的大小），和相邻格子边框叠在一起，
   * 同一张表里的格子之间不画连线
   */
  cell?: string;
  /** 格子在第几列、是不是跨列、是不是占一整行的标题（只有表格结构里有） */
  cellInfo?: CellInfo;
  /** 框图结构里的标题或卡片：同一张框图里不画连线。大框的位置用 layout-panels.ts 的 panelFrame() 取 */
  panel?: PanelInfo;
}

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlacedBox extends Bounds {
  /** 外框的起始节点（%%box%% 标记所在的节点） */
  start: MindNode;
  members: MindNode[];
  side: Side;
  /** 多个自由主题共用的外框（frame=id）：start 是第一个显示着的成员，members 是显示着的全部成员 */
  frame?: string;
}

/**
 * 概要：括号画在一组兄弟（连同分支、外框）的外侧，文字跟在括号尖后面。
 * 这一组在堆叠方向上独占一段，所以放在外侧不会压到别的节点，也不用改节点的位置
 */
export interface PlacedSummary {
  start: MindNode;
  members: MindNode[];
  side: Side;
  /** 被概括分支（连同外框、标注、备注）的包围盒 */
  inner: Bounds;
  /** 括号所占的矩形；right / tree 朝右开口在左，left 镜像，down 横着画在下方 */
  brace: Bounds;
  /** 文字的位置；同一个概要在思维导图里被左右拆开时只有第一段有文字。概要主题没有文字框（为 null） */
  label: Bounds | null;
  /** 概要主题：它连同子树已经排进 placed 里，跟在括号尖后面 */
  topic?: MindNode;
}

/**
 * 标注气泡：dir = up 时在节点上方（尖角朝下指向节点顶边），right 时在节点右边（组织结构图）
 */
export interface PlacedCallout extends Bounds {
  node: MindNode;
  dir: "up" | "right";
}

/** 展开的备注：放在节点下方；far 表示离节点较远（放到了整个分支下面），要画一根引线指回节点 */
export interface PlacedNote extends Bounds {
  node: MindNode;
  far: boolean;
}

export interface LayoutResult {
  placed: Map<string, Placed>;
  /** 显示中的标注；没传 measureCallout（或都没有标注）时为空 */
  callouts: PlacedCallout[];
  /** 展开显示的备注；没传 measureNote 时为空 */
  notes: PlacedNote[];
  /** 由内向外排列：先画外层再画内层时倒着遍历 */
  boxes: PlacedBox[];
  summaries: PlacedSummary[];
  /** 跨级概要（两头不在同一个父节点下）；只有 layoutMap / relayoutFloats 的结果里有 */
  crosses?: PlacedCross[];
  bounds: Bounds;
  /** 按自由主题排的节点（中心主题的直接子节点）：不和中心主题连线 */
  floating?: Set<MindNode>;
  /** 每个自由主题连同分支占的范围（自由主题 id →）：算框住几个自由主题的外框用 */
  floatBounds?: Map<string, Bounds>;
  /**
   * 时间轴的主轴：segs 是每个主主题前面那一段（从上一个主主题或中心主题连过来，代替它和中心主题的连线），
   * end 是最后一个主主题后面带箭头的那一段。
   * 鱼骨图也用它：segs 是各主主题的斜骨，end 是从鱼尾通到鱼头的主骨（plain：不跟分支配色）
   */
  spine?: Spine;
  /**
   * 混合结构：设了自己结构（时间轴、鱼骨图）的分支各自的主轴，坐标已经挪到整张图里。
   * 和 spine 一样画：segs 代替分支根和主主题之间的连线，end 画成带箭头（鱼骨图是主骨）的那一段
   */
  spines?: Spine[];
}

export interface Spine {
  segs: Map<string, Segment>;
  end: Segment | null;
  plain?: boolean;
}

/** 设了自己结构的分支单独排出来的一块：rb 是整块相对分支根节点中心的范围（镜像后） */
interface OwnBlock {
  sub: LayoutResult;
  rb: Bounds;
  toggle: "right" | "left" | "down" | "up";
}

/** 整张图里所有的主轴：中心主题那一条和各个分支自己的 */
export function allSpines(r: Pick<LayoutResult, "spine" | "spines">): Spine[] {
  return [...(r.spine ? [r.spine] : []), ...(r.spines ?? [])];
}

/**
 * 混合结构：分支自己的结构 → 排它那一块用的整图结构。leftward：分支挂在父节点左边（朝左长）。
 * 鱼骨图让鱼头朝着父节点；挂在父节点左边的逻辑图分支往左排（和左右分布的左半边一样）；
 * 自由主题没有连向父节点的线、菜单里同时提供向右和向左逻辑图，显式选 logic-right 时总是朝右长。
 * 其余（组织结构图、树形图、时间轴）方向不变，整块贴着父节点那一侧放。toggle：分支根节点的折叠按钮放哪边
 */
export function branchStructure(layout: BranchLayout, leftward: boolean, floating = false): { structure: Structure; leftward: boolean; toggle: "right" | "left" | "down" | "up"; brace?: boolean } {
  // 括号图：方向的规则和逻辑图一样
  if (layout === "brace-right" || layout === "brace-left") return { ...branchStructure(layout === "brace-right" ? "logic-right" : "logic-left", leftward, floating), brace: true };
  if (layout === "fishbone") return leftward ? { structure: "fishbone-right", leftward: false, toggle: "left" } : { structure: "fishbone-left", leftward: false, toggle: "right" };
  if (layout === "logic-right") {
    const goLeft = leftward && !floating;
    return { structure: layout, leftward: goLeft, toggle: goLeft ? "left" : "right" };
  }
  // 逻辑图（向左）：不管挂在父节点哪边都朝左长（挂在右边的会撞上连向父节点的线，菜单里不让选）
  if (layout === "logic-left") return { structure: "logic-right", leftward: true, toggle: "left" };
  if (layout === "org-up") return { structure: layout, leftward: false, toggle: "up" };
  // 左右分布（只有自由主题能用）：两边都有子节点，不随左右镜像；折叠按钮照常放右边
  if (layout === "mindmap") return { structure: layout, leftward: false, toggle: "right" };
  // 表格：挂在父节点左边时整块镜像，根格子在最右边一列，往左长
  if (isTable(layout)) return { structure: layout, leftward, toggle: leftward ? "left" : "right" };
  // 框图：整块贴着父节点那一侧放，里面不镜像；折叠按钮在标题右边
  if (layout === "panels") return { structure: layout, leftward: false, toggle: "right" };
  return { structure: layout, leftward: false, toggle: layout === "org-down" || layout.startsWith("timeline-v") ? "down" : "right" };
}

/**
 * 设了自己结构的分支（自由主题也是）单独排时的选项。分支根到它子节点的间距按普通层级算，不用中心主题那么宽；
 * 但分支根要放折叠按钮（离节点 10px、16px 见方）：时间轴、鱼骨图沿主轴的间距照主主题之间的算
 * （第一个主主题紧贴着根会压住按钮），组织结构图下面那一排照普通层级（gapLevel + 8）
 */
function branchOptions(opts: LayoutOptions, b: { structure: Structure; leftward: boolean; brace?: boolean }): LayoutOptions {
  const axis = isTimeline(b.structure) || isFishbone(b.structure);
  const gapRoot = b.structure === "org-down" || b.structure === "org-up" ? Math.ceil((opts.gapLevel + 8) / 0.6) : opts.gapLevel;
  return { ...opts, structure: b.structure, leftward: b.leftward, brace: !!b.brace, upward: false, bothSides: false, noSideBranches: false, sideGroup: false, sideGapV: undefined, forbidRootSide: undefined, gapRoot, gapMain: axis ? opts.gapMain : opts.gapSibling };
}

/**
 * 分支设的结构朝着父节点长、会撞上连向父节点的线（分支结构菜单里是灰的；手写或旧文件里可能有）：排版时当没设，跟随上级。
 * structure、leftward、upward 是分支所在那一层怎么排
 */
export function growsAgainst(own: BranchLayout, structure: Structure, leftward: boolean, upward: boolean): boolean {
  if (own === "logic-left" || own === "brace-left") return !leftward && (structure === "logic-right" || structure === "mindmap" || structure === "tree-right");
  if (own === "org-up") return structure === "org-down" && !upward;
  return upward && structure === "org-down" && (own === "org-down" || own === "tree-right" || own.startsWith("timeline-v"));
}

/**
 * 设了自己结构的分支根节点的 entry 跟着整块挪：左右方向是 x（跟着镜像、平移），上下方向是 y。
 * 以前只挪 x、y，套在别的分支里的分支（两层以上）连线会接到原来的位置上
 */
function moveEntry(p: Placed, mapX: (x: number) => number, dy: number): { entry?: number } {
  if (p.entry === undefined) return {};
  return { entry: p.side === "down" || p.side === "up" ? p.entry + dy : mapX(p.entry) };
}

function moveSpread(p: Placed, mirror: boolean): { spread?: { left: number; right: number } } {
  if (!p.spread) return {};
  return { spread: mirror ? { left: p.spread.right, right: p.spread.left } : { ...p.spread } };
}

/** 挪动一段线：先（可选）水平镜像，再平移 */
function moveSeg(sg: Segment, mapX: (x: number) => number, dy: number): Segment {
  return { x1: mapX(sg.x1), y1: sg.y1 + dy, x2: mapX(sg.x2), y2: sg.y2 + dy };
}
function moveSpine(sp: Spine, mapX: (x: number) => number, dy: number): Spine {
  const segs = new Map<string, Segment>();
  for (const [k, v] of sp.segs) segs.set(k, moveSeg(v, mapX, dy));
  return { segs, end: sp.end && moveSeg(sp.end, mapX, dy), ...(sp.plain ? { plain: true } : {}) };
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * 思维导图结构里主主题的左右分配：标了 %%left%% / %%right%% 的固定在那一边，
 * 其余按文档顺序先填右边、填满一半再放左边（全都没标时就是以前的「前一半在右」）
 */
export function splitSides(kids: MindNode[]): { right: MindNode[]; left: MindNode[] } {
  const half = Math.ceil(kids.length / 2);
  let r = kids.filter((k) => k.side === "right").length;
  const right: MindNode[] = [];
  const left: MindNode[] = [];
  for (const k of kids) {
    if (k.side === "right") right.push(k);
    else if (k.side === "left") left.push(k);
    else if (r < half) {
      right.push(k);
      r++;
    } else left.push(k);
  }
  return { right, left };
}

/**
 * 纵向时间轴（左右两侧）里一个主主题的子节点分到哪边：都没标时和左右分布一样，前一半在右、后一半在左；
 * 有一个标了 %%left%% / %%right%%，没标的就都在右边。这样固定以后只用标左边的，在笔记里再加一行也不会把别的挤到对面
 */
export function splitBoth(kids: MindNode[]): { right: MindNode[]; left: MindNode[] } {
  const half = Math.ceil(kids.length / 2);
  const marked = kids.some((k) => k.side === "left" || k.side === "right");
  const onLeft = (k: MindNode, i: number) => (marked ? k.side === "left" : i >= half);
  return { right: kids.filter((k, i) => !onLeft(k, i)), left: kids.filter(onLeft) };
}

/**
 * 脑图里加、删、挪了子节点以后，让原来就在的留在原来那边（不然按前一半后一半重新分，就有分支跑到对面）。
 * was 是改动前各在哪边（新节点也可以写进去，表示想放哪边）。重新分的结果和原来一样时什么都不标；
 * 会变时只给左边的标 left，一个左边的都没有才给第一个标 right。
 * 没说放哪边的新节点：已有两个以上而且都在同一边就跟着，否则放少的那边。改了标记返回 true
 */
export function settleSides(kids: MindNode[], was: ReadonlyMap<MindNode, "left" | "right">): boolean {
  const right = new Set(splitBoth(kids).right);
  const known = kids.map((k) => (k.side === "left" || k.side === "right" ? k.side : undefined) ?? was.get(k));
  let l = known.filter((s) => s === "left").length;
  let r = known.filter((s) => s === "right").length;
  const fresh = known.some((s) => !s);
  const moved = kids.some((k, i) => known[i] && (right.has(k) ? "right" : "left") !== known[i]);
  if (!moved && !(fresh && l >= 2 && !r)) return false;
  kids.forEach((k, i) => {
    let s = known[i];
    if (!s) {
      s = l + r >= 2 && !l ? "right" : l + r >= 2 && !r ? "left" : l < r ? "left" : "right";
      if (s === "left") l++;
      else r++;
    }
    if (s === "left") k.side = "left";
  });
  if (!l && kids.length > 1 && !kids.some((k) => k.side === "left" || k.side === "right")) kids[0].side = "right";
  return true;
}

export function layoutTree(
  root: MindNode,
  measure: (node: MindNode) => Size,
  opts: LayoutOptions,
  /** 概要文字的尺寸（起始节点）；不给就按空文字算。cross：跨级概要的文字 */
  measureSummary?: (start: MindNode, cross?: boolean) => Size,
  /** 不参与这棵树排布的根的子节点（自由主题，另外单独排） */
  skip?: Set<MindNode>,
  /** 标注气泡的尺寸；返回 null（或不给）就当没有标注，排布和以前完全一样 */
  measureCallout?: (node: MindNode) => Size | null,
  /** 展开的备注的尺寸；返回 null（或不给）就当不展开 */
  measureNote?: (node: MindNode) => Size | null,
): LayoutResult {
  // 逻辑图（向左）就是整块朝左长的逻辑图；组织结构图（向上）按向下排好再上下翻过来
  if (opts.structure === "brace-right" || opts.structure === "brace-left")
    return layoutTree(root, measure, { ...opts, structure: "logic-right", leftward: opts.structure === "brace-left" || opts.leftward, brace: true, gapRoot: rootGap(opts.structure, opts) }, measureSummary, skip, measureCallout, measureNote);
  if (opts.structure === "logic-left") return layoutTree(root, measure, { ...opts, structure: "logic-right", leftward: true }, measureSummary, skip, measureCallout, measureNote);
  if (opts.structure === "org-up") return mirrorUp(layoutTree(root, measure, { ...opts, structure: "org-down", upward: true }, measureSummary, skip, measureCallout, measureNote), root);
  if (isTable(opts.structure)) return layoutTable(root, measure, opts, skip);
  if (opts.structure === "panels") return layoutPanels(root, measure, opts, skip, measureNote);
  /** 根的子节点里去掉 skip 的；没有 skip 时原样返回，和以前完全一样 */
  const childrenOf = (p: MindNode): MindNode[] => (skip?.size && p === root ? p.children.filter((c) => !skip.has(c)) : p.children);
  const sizes = new Map<string, Size>();
  const extents = new Map<string, number>();
  /** 水平结构：节点中心往上 / 往下各占多少；组织结构图：往左 / 往右各占多少 */
  const halfCache = new Map<string, { up: number; down: number; kidsUp: number; kidsDown: number; wide: boolean; noteFar: boolean; pinCenter: boolean }>();
  const wHalfCache = new Map<string, { left: number; right: number }>();
  const placed = new Map<string, Placed>();
  /** 相对布局根的深度：聚焦某个分支时它就是根 */
  const depthOf = (n: MindNode) => n.depth - root.depth;

  const calloutSizes = new Map<string, Size | null>();
  const calloutOf = (n: MindNode): Size | null => {
    // 空字符串是刚加上、正在输入的标注，也要留位置
    if (n.callout === undefined || !measureCallout) return null;
    let c = calloutSizes.get(n.id);
    if (c === undefined) {
      c = measureCallout(n);
      calloutSizes.set(n.id, c);
    }
    return c;
  };
  const callouts: PlacedCallout[] = [];
  const calloutRects = new Map<string, Bounds>();
  const addCallout = (n: MindNode, b: Bounds, dir: PlacedCallout["dir"]) => {
    callouts.push({ node: n, dir, ...b });
    calloutRects.set(n.id, b);
  };
  const noteSizes = new Map<string, Size | null>();
  /** 展开的备注占多大；连成卡片时和标题一样宽 */
  const noteOf = (n: MindNode): Size | null => {
    const no = rawNote(n);
    return no && isCard(n) ? { w: sizeOf(n).w, h: no.h } : no;
  };
  const rawNote = (n: MindNode): Size | null => {
    if (!n.note || !measureNote) return null;
    let c = noteSizes.get(n.id);
    if (c === undefined) {
      c = measureNote(n);
      noteSizes.set(n.id, c);
    }
    return c;
  };
  /** 标题和展开的备注连成一张卡片 */
  const isCard = (n: MindNode): boolean => !!opts.noteCard?.(n) && !!rawNote(n);
  /** 备注和标题之间的距离：连成卡片时没有缝 */
  const noteGap = (n: MindNode): number => (isCard(n) ? 0 : NOTE_GAP);
  const cardOf = (n: MindNode): { card?: number } => (isCard(n) ? { card: rawNote(n)!.h } : {});
  const notes: PlacedNote[] = [];
  const noteRects = new Map<string, Bounds>();
  const addNote = (n: MindNode, b: Bounds, far = false) => {
    notes.push({ node: n, far, ...b });
    noteRects.set(n.id, b);
  };
  /**
   * 组织结构图里标注在节点右边、从节点顶边往下长：备注宽到伸进标注下面、标注又比节点高时，
   * 备注要从标注底下开始，多让出的这一段
   */
  const noteLift = (n: MindNode): number => {
    if (opts.structure !== "org-down") return 0;
    const no = noteOf(n);
    const co = calloutOf(n);
    const s = sizeOf(n);
    return no && co && no.w > s.w + 2 * CALLOUT_GAP && co.h > s.h ? co.h - s.h : 0;
  };
  /** 组织结构图、树形图：备注挂在节点下面，子节点那一排跟着往下让 */
  const stemOf = (n: MindNode): number | undefined => {
    const no = noteOf(n);
    return no ? noteLift(n) + noteGap(n) + no.h : undefined;
  };

  const sizeOf = (n: MindNode): Size => {
    let s = sizes.get(n.id);
    if (!s) {
      s = measure(n);
      // 连成卡片：标题和备注一样宽。量到的宽度取整过，正好设成它时最后一个字会折到下一行，多留 1px（和框图一样）
      if (isCard(n)) s = { w: Math.max(s.w + 1, rawNote(n)!.w), h: s.h };
      sizes.set(n.id, s);
    }
    return s;
  };

  // ---- 外框：一组相邻兄弟占的空间在堆叠方向上前后各多留 BOX_PAD（有标题再加一行） ----
  const groupCache = new Map<string, Map<string, MindNode>>();
  const groupOf = (n: MindNode): MindNode | undefined => {
    const p = n.parent;
    if (!p || n === root) return undefined;
    let g = groupCache.get(p.id);
    if (!g) {
      const sibs = opts.sideGroup && p === root ? (!p.parent ? p.children.filter((c) => !c.float) : p.children) : childrenOf(p);
      g = boxGroups(sibs);
      groupCache.set(p.id, g);
    }
    return g.get(n.id);
  };
  const boxTop = (start: MindNode) => BOX_PAD + (start.box?.title ? BOX_TITLE_H : 0);
  /**
   * list 按排布顺序；before[i]/after[i] 是第 i 个节点前后要让出的外框留白，
   * 再加上概要主题比被括住的那一段高时，在这一段前后各让出的一半（见 topicPads）
   */
  function boxPads(list: MindNode[]): { before: number[]; after: number[] } {
    const gs = list.map(groupOf);
    const before = gs.map((g, i) => (g && g !== gs[i - 1] ? boxTop(g) : 0));
    const after = gs.map((g, i) => (g && g !== gs[i + 1] ? BOX_PAD : 0));
    for (const r of topicRuns(list, before, after, false)) {
      before[r.first] += r.extra / 2;
      after[r.last] += r.extra / 2;
    }
    if (opts.xpad?.size)
      list.forEach((c, i) => {
        const x = opts.xpad!.get(c.id) ?? 0;
        before[i] += x;
        after[i] += x;
      });
    return { before, after };
  }
  const padTotal = (list: MindNode[]) => {
    const { before, after } = boxPads(list);
    return before.reduce((a, b) => a + b, 0) + after.reduce((a, b) => a + b, 0);
  };
  /** 横向排布：每段外框左右各 BOX_PAD */
  const sidePads = (list: MindNode[]) => {
    const gs = list.map(groupOf);
    const box = gs.reduce((sum, g, i) => sum + (g && g !== gs[i - 1] ? 2 * BOX_PAD : 0), 0);
    const xp = opts.xpad?.size ? list.reduce((sum, c) => sum + 2 * (opts.xpad!.get(c.id) ?? 0), 0) : 0;
    return box + xp + downTopicRuns(list).reduce((sum, r) => sum + r.extra, 0);
  };
  /** 组织结构图里概要主题比被括住的一段宽时长出来的部分（外框留白按左右各 BOX_PAD 算） */
  function downTopicRuns(list: MindNode[]): TopicRun[] {
    if (!list.some((c) => summaryOf(c)?.summary?.topic)) return [];
    const gs = list.map(groupOf);
    const before = gs.map((g, i) => (g && g !== gs[i - 1] ? BOX_PAD : 0));
    const after = gs.map((g, i) => (g && g !== gs[i + 1] ? BOX_PAD : 0));
    return topicRuns(list, before, after, true);
  }
  /** 父节点 id → 它子节点里的外框 / 概要（按排布顺序，一段连续的同组兄弟为一个） */
  type Run = { start: MindNode; members: MindNode[]; side: Side };
  const runs = new Map<string, Run[]>();
  const summaryRuns = new Map<string, Run[]>();
  const summaryCache = new Map<string, Map<string, MindNode>>();
  const summaryOf = (n: MindNode): MindNode | undefined => {
    const p = n.parent;
    if (!p || n === root) return undefined;
    let g = summaryCache.get(p.id);
    if (!g) {
      const sibs = opts.sideGroup && p === root ? (!p.parent ? p.children.filter((c) => !c.float) : p.children) : childrenOf(p);
      g = summaryGroups(sibs);
      summaryCache.set(p.id, g);
    }
    return g.get(n.id);
  };
  // ---- 概要主题：单独排成一棵小树（坐标相对它自己），被括住的那一段在堆叠方向上给它让出位置 ----
  const topicCache = new Map<string, LayoutResult>();
  /** down：组织结构图里概要在下方，小树也朝下排；其余朝右排（左边的放置时镜像） */
  function topicLayout(start: MindNode, down: boolean): LayoutResult | null {
    const topic = start.summary?.topic;
    if (!topic) return null;
    const key = `${start.id}/${down ? "d" : "h"}`;
    let r = topicCache.get(key);
    if (!r) {
      const structure: Structure = down ? "org-down" : "logic-right";
      // 一律朝右排，挂在左边的由 placeTopic 镜像；带着 leftward 排（逻辑图向左）会镜像两遍，子节点反而朝里
      r = layoutTree(topic, measure, { ...opts, structure, leftward: false, gapRoot: opts.gapLevel, gapMain: opts.gapSibling }, measureSummary, undefined, measureCallout, measureNote);
      topicCache.set(key, r);
    }
    return r;
  }
  /** 一排兄弟里带概要主题的概要：从第 first 到第 last 个，概要主题比这一段长出 extra（堆叠方向） */
  type TopicRun = { start: MindNode; first: number; last: number; extra: number };
  /**
   * 概要主题比被括住的一段（成员连同外框留白和中间的间距）长时，长出来的部分。
   * down：组织结构图横着排，比宽度；否则比高度。没有概要主题时返回空，排布和以前完全一样
   */
  function topicRuns(list: MindNode[], before: number[], after: number[], down: boolean): TopicRun[] {
    if (!list.some((c) => summaryOf(c)?.summary?.topic)) return [];
    const out: TopicRun[] = [];
    const tree = opts.structure === "tree-right";
    for (let i = 0; i < list.length; ) {
      const g = summaryOf(list[i]);
      const sub = g ? topicLayout(g, down) : null;
      let j = i;
      while (j + 1 < list.length && g && summaryOf(list[j + 1]) === g) j++;
      if (g && sub) {
        const parent = list[i].parent!;
        const gap = down ? hGapFor(parent) : tree ? opts.gapSibling : gapFor(parent);
        let block = 0;
        for (let k = i; k <= j; k++) block += (down ? extentW(list[k]) : tree ? treeExtent(list[k]) : extentH(list[k])) + before[k] + after[k] + (k > i ? gap : 0);
        const need = down ? sub.bounds.w : sub.bounds.h;
        out.push({ start: g, first: i, last: j, extra: Math.max(0, need - block) });
      }
      i = j + 1;
    }
    return out;
  }
  /** 概要主题的中心放在堆叠方向上的哪里：被括住那一段（含让出的位置）的正中 */
  const topicCenter = new Map<string, number>();
  function collect(into: Map<string, Run[]>, of: (n: MindNode) => MindNode | undefined, parent: MindNode, list: MindNode[], side: Side): void {
    let cur: Run | null = null;
    for (const c of list) {
      const g = of(c);
      if (!g) {
        cur = null;
        continue;
      }
      if (!cur || cur.start !== g) {
        cur = { start: g, members: [], side };
        const arr = into.get(parent.id) ?? [];
        arr.push(cur);
        into.set(parent.id, arr);
      }
      cur.members.push(c);
    }
  }
  function recordRuns(parent: MindNode, list: MindNode[], side: Side): void {
    collect(runs, groupOf, parent, list, side);
    collect(summaryRuns, summaryOf, parent, list, side);
  }

  // ---- 混合结构：设了自己结构的分支（不是这次排布的根）整块单独排，坐标相对分支根节点的中心 ----
  /** 嵌套分支（连同里面再嵌套的）的主轴，已经挪到这张图里 */
  const nestedSpines: Spine[] = [];
  const ownCache = new Map<string, OwnBlock>();
  /**
   * n 设了自己的结构：按它排好的那一块（rb 是整块相对 n 中心的范围）。
   * leftward 只影响左右（鱼骨图鱼头朝向、逻辑图往左排），上下的范围两边一样，算高度时传 false 就行
   */
  function ownOf(n: MindNode, leftward: boolean): OwnBlock | null {
    const own = ownLayout(n);
    if (n === root || !own || isSummaryTopic(n) || growsAgainst(own, opts.structure, leftward, !!opts.upward)) return null;
    const key = `${n.id}/${leftward ? "l" : "r"}`;
    let o = ownCache.get(key);
    if (!o) {
      const b = branchStructure(own, leftward);
      const forbidRootSide: "up" | "down" | undefined =
        opts.structure === "org-down" ? (opts.upward ? "down" : "up") : undefined;
      const sub = layoutTree(n, measure, { ...branchOptions(opts, b), forbidRootSide }, measureSummary, undefined, measureCallout, measureNote);
      o = { sub, rb: sub.bounds, toggle: b.toggle };
      ownCache.set(key, o);
    }
    return o;
  }
  /** 把排好的那一块挪到 (cx, cy)（分支根节点的中心）；side 是分支根节点和父节点之间连线的方向 */
  function placeOwn(n: MindNode, o: OwnBlock, cx: number, cy: number, side: Side): void {
    const { sub } = o;
    const mapX = (x: number) => x + cx;
    const at = <T extends Bounds>(b: T): T => ({ ...b, x: b.x + cx, y: b.y + cy });
    for (const q of sub.placed.values()) {
      const moved: Placed = { ...at(q), ...moveEntry(q, mapX, cy), ...(q.bone ? { bone: moveSeg(q.bone, mapX, cy) } : {}) };
      if (q.node === n) {
        moved.side = side;
        moved.toggle = o.toggle;
        const edge = side === "right" ? o.rb.x + cx : side === "left" ? o.rb.x + o.rb.w + cx : side === "down" ? o.rb.y + cy : undefined;
        const at0 = side === "right" ? moved.x : side === "left" ? moved.x + moved.w : moved.y;
        // 框图的连线直接接到大框边上（edgeGeometry），不用再接到里面的标题
        if (edge !== undefined && Math.abs(edge - at0) > 1 && !moved.panel) moved.entry = edge;
      }
      placed.set(q.node.id, moved);
    }
    for (const x of sub.callouts) addCallout(x.node, at(x), x.dir);
    for (const x of sub.notes) addNote(x.node, at(x), x.far);
    for (const x of sub.boxes) branchBoxes.push(at(x));
    for (const x of sub.summaries) branchSummaries.push({ ...x, inner: at(x.inner), brace: at(x.brace), label: x.label && at(x.label) });
    for (const sp of allSpines(sub)) nestedSpines.push(moveSpine(sp, mapX, cy));
    // 整块（含主轴、外框、概要）都算进这个分支的范围：外层外框、后面的兄弟按它让开
    branchExtra.set(n.id, at(sub.bounds));
  }

  // ---- 上下分支（仅水平主轴结构：logic-right / logic-left，以及 mindmap 左右两侧分支内） ----
  const sideBranchesOn = (n: MindNode): boolean =>
    !opts.noSideBranches && (opts.structure === "logic-right" || (opts.structure === "mindmap" && n !== root));
  interface SideBlock {
    up: LayoutResult | null;
    down: LayoutResult | null;
    downOffset: number;
    extraLeft: number;
    extraRight: number;
    upTop: number;
    downBot: number;
  }
  const allowedSide = (n: MindNode, c: MindNode): "up" | "down" | null => {
    if (c.side !== "up" && c.side !== "down") return null;
    if (n === root && opts.forbidRootSide === c.side) return null;
    return c.side;
  };
  const sideCache = new Map<string, SideBlock | null>();
  function sideBlockOf(n: MindNode): SideBlock | null {
    if (!sideBranchesOn(n) || (n !== root && ownOf(n, false))) return null;
    if (sideCache.has(n.id)) return sideCache.get(n.id)!;
    const all = n === root ? (n.folded ? [] : childrenOf(n)) : visibleChildren(n);
    const ups = all.filter((c) => allowedSide(n, c) === "up");
    const downs = all.filter((c) => allowedSide(n, c) === "down");
    if (!ups.length && !downs.length) {
      sideCache.set(n.id, null);
      return null;
    }
    const s = sizeOf(n);
    const downOffset = downs.length && isCard(n) ? rawNote(n)!.h : 0;
    const subMeasure = (x: MindNode) => (x === n ? s : measure(x));
    const subCallout = measureCallout ? (x: MindNode) => (x === n ? null : measureCallout(x)) : undefined;
    const subNote = measureNote ? (x: MindNode) => (x === n ? null : measureNote(x)) : undefined;
    const subNoteCard = opts.noteCard ? (x: MindNode) => x !== n && opts.noteCard!(x) : undefined;
    const skipFor = (dir: "up" | "down") => new Set(n.children.filter((c) => (n === root && skip?.has(c)) || allowedSide(n, c) !== dir));
    const sideOpts = (structure: "org-up" | "org-down"): LayoutOptions => ({
      ...opts,
      structure,
      leftward: false,
      upward: false,
      bothSides: false,
      noSideBranches: false,
      sideGroup: true,
      sideGapV: opts.gapLevel,
      forbidRootSide: undefined,
      gapMain: opts.gapSibling * 2,
      xpad: undefined,
      noteCard: subNoteCard,
    });
    const up = ups.length ? layoutTree(n, subMeasure, sideOpts("org-up"), measureSummary, skipFor("up"), subCallout, subNote) : null;
    const down = downs.length ? layoutTree(n, subMeasure, sideOpts("org-down"), measureSummary, skipFor("down"), subCallout, subNote) : null;
    const spanL = Math.max(s.w / 2, up ? -up.bounds.x : 0, down ? -down.bounds.x : 0);
    const spanR = Math.max(s.w / 2, up ? up.bounds.x + up.bounds.w : 0, down ? down.bounds.x + down.bounds.w : 0);
    const upTop = Math.max(s.h / 2, up ? -up.bounds.y : 0, down ? -down.bounds.y : 0);
    const downBot = Math.max(s.h / 2 + downOffset, down ? down.bounds.y + down.bounds.h + downOffset : 0, up ? up.bounds.y + up.bounds.h : 0);
    const extraLeft = Math.max(0, spanL - s.w / 2);
    const extraRight = Math.max(0, spanR - s.w / 2);
    const block: SideBlock = { up, down, downOffset, extraLeft, extraRight, upTop, downBot };
    sideCache.set(n.id, block);
    return block;
  }
  function placeSideBlock(n: MindNode, sb: SideBlock, ccx: number, ccy: number): void {
    const merge = (sub: LayoutResult, dyOff: number) => {
      const dy = ccy + dyOff;
      const mapX = (x: number) => x + ccx;
      const at = <T extends Bounds>(b: T): T => ({ ...b, x: b.x + ccx, y: b.y + dy });
      for (const q of sub.placed.values()) {
        if (q.node === n) continue;
        placed.set(q.node.id, { ...at(q), ...moveEntry(q, mapX, dy), ...(q.bone ? { bone: moveSeg(q.bone, mapX, dy) } : {}) });
      }
      for (const x of sub.callouts) addCallout(x.node, at(x), x.dir);
      for (const x of sub.notes) addNote(x.node, at(x), x.far);
      for (const x of sub.boxes) branchBoxes.push(at(x));
      for (const x of sub.summaries) branchSummaries.push({ ...x, inner: at(x.inner), brace: at(x.brace), label: x.label && at(x.label) });
      for (const sp of allSpines(sub)) nestedSpines.push(moveSpine(sp, mapX, dy));
      branchExtra.set(n.id, union(branchExtra.get(n.id) ?? null, at(sub.bounds))!);
    };
    if (sb.up) merge(sb.up, 0);
    if (sb.down) merge(sb.down, sb.downOffset);
  }

  const rs = sizeOf(root);
  const vertical = opts.structure === "org-down" || opts.structure === "tree-right" || (isTimeline(opts.structure) && !isTimelineH(opts.structure));
  placed.set(root.id, { node: root, x: -rs.w / 2, y: -rs.h / 2, w: rs.w, h: rs.h, side: "right", stem: vertical ? stemOf(root) : undefined, ...cardOf(root) });
  const kids = root.folded ? [] : childrenOf(root);

  /** 时间轴里各分支自己排出来的外框、概要（分支里面的），最后并进结果 */
  const branchBoxes: PlacedBox[] = [];
  const branchSummaries: PlacedSummary[] = [];
  /** 时间轴：主主题 id → 它分支里外框、概要占的范围（套在主主题外面的外框要把它们也框进去） */
  const branchExtra = new Map<string, Bounds>();
  let spine: LayoutResult["spine"];
  if (isTimeline(opts.structure)) {
    spine = layoutTimeline(root, kids);
  } else if (isFishbone(opts.structure)) {
    spine = layoutFishbone(root, kids);
  } else if (opts.structure === "org-down") {
    layoutDown(root, kids);
  } else if (opts.structure === "tree-right") {
    layoutTreeRight(root, kids);
  } else if (opts.structure === "mindmap" && (kids.length > 1 || kids.some((k) => k.side === "left"))) {
    const { right, left } = opts.bothSides ? splitBoth(kids) : splitSides(kids);
    placeColumn(root, right, "right", 0);
    // 左侧顺时针：从下往上排，所以堆叠顺序取反。时间轴按先后读，左边也从上往下
    placeColumn(root, opts.bothSides ? left : left.reverse(), "left", 0);
  } else {
    const sb = sideBlockOf(root);
    if (sb) {
      const rp = placed.get(root.id)!;
      if (sb.downOffset) rp.stem = sb.downOffset;
      if (sb.extraLeft || sb.extraRight) rp.spread = { left: sb.extraLeft, right: sb.extraRight };
      placeSideBlock(root, sb, 0, 0);
    }
    const main = sb ? kids.filter((c) => !allowedSide(root, c)) : kids;
    placeColumn(root, main, opts.leftward ? "left" : "right", 0);
  }

  // ---- 时间轴：每个主主题连同分支先单独排好，再沿主轴依次往后放，不和已经放好的部分重叠 ----
  function layoutTimeline(parent: MindNode, list: MindNode[]): LayoutResult["spine"] {
    const segs = new Map<string, Segment>();
    if (!list.length) return { segs, end: null };
    const s = opts.structure;
    const horiz = isTimelineH(s);
    const alt = s.endsWith("-alt");
    const both = s === "timeline-v-both";
    const gap = opts.gapMain;
    const cross = opts.gapSibling;
    const rp = placed.get(parent.id)!;
    const rootStem = rp.stem ?? 0;
    /** 已经放好的部分；新分支沿主轴往后推，直到和它们都隔开 */
    const olds: Bounds[] = [{ x: rp.x, y: rp.y, w: rp.w, h: rp.h + rootStem }];
    const rootNote = !horiz ? noteOf(parent) : null;
    if (rootNote) olds.push({ x: -rootNote.w / 2, y: rp.y + rp.h + noteGap(parent), w: rootNote.w, h: rootNote.h });
    recordRuns(parent, list, horiz ? "down" : "right");
    // 纵向：从中心主题底边就开始画（备注居中挂在下面，主轴从它背后穿过，和主主题一样）
    let prevEnd = horiz ? rp.x + rp.w : rp.y + rp.h;
    type Open = { g: MindNode; rect: Bounds | null };
    // 只在下面的闭包里改：写成 as，免得 TS 把它收窄成 null
    let curBox = null as Open | null;
    let curSum = null as Open | null;
    /** 一个外框的成员排完了：整个框（连同留白、标题）当成一块已经放好的部分 */
    function closeBox(): void {
      if (curBox?.rect) {
        const r = curBox.rect;
        const top = boxTop(curBox.g);
        olds.push({ x: r.x - BOX_PAD, y: r.y - top, w: r.w + 2 * BOX_PAD, h: r.h + top + BOX_PAD });
      }
      curBox = null;
    }
    /** 一个概要的成员排完了：括号和文字（或概要主题）在横向时画在下面、纵向时画在右边，占的那块也让出来 */
    function closeSum(): void {
      if (curSum?.rect) {
        const r = curSum.rect;
        const sub = topicLayout(curSum.g, horiz);
        const ls = sub ? { w: sub.bounds.w, h: sub.bounds.h } : (measureSummary?.(curSum.g) ?? { w: 0, h: 0 });
        const reach = SUMMARY_GAP + BRACE_W + SUMMARY_LABEL_GAP;
        olds.push(horiz ? { x: r.x, y: r.y + r.h, w: Math.max(r.w, ls.w), h: reach + ls.h + BOX_PAD } : { x: r.x + r.w, y: r.y, w: reach + ls.w + BOX_PAD, h: Math.max(r.h, ls.h) });
      }
      curSum = null;
    }
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      const other = alt && i % 2 === 1;
      const up = horiz && other;
      const mirror = !horiz && (s === "timeline-v-left" || other);
      const laid = layoutTree(c, measure, { ...opts, structure: horiz ? "tree-right" : both ? "mindmap" : "logic-right", bothSides: both, noSideBranches: true, gapRoot: opts.gapLevel, gapMain: opts.gapSibling }, measureSummary, undefined, measureCallout, measureNote);
      const sub = mirror ? unmirrorPanels(laid) : laid;
      const own = (n: MindNode) => n === c;
      const mx = (x: number, w: number) => (mirror ? -(x + w) : x);
      const m = sub.placed.get(c.id)!;
      // 纵向：主主题的备注在它正下方居中，主轴从备注正中穿过，像一张挂在轴上的卡片（左对齐时轴从备注偏左处穿过，像叠错了）
      const subNotes = horiz ? sub.notes : sub.notes.map((n) => (own(n.node) ? { ...n, x: m.x + m.w / 2 - n.w / 2 } : n));
      // 主主题自己连同它的标注、备注
      let mainPart: Bounds | null = { x: mx(m.x, m.w), y: m.y, w: m.w, h: m.h };
      for (const x of sub.callouts) if (own(x.node)) mainPart = union(mainPart, { x: mx(x.x, x.w), y: x.y, w: x.w, h: x.h });
      for (const x of subNotes) if (own(x.node)) mainPart = union(mainPart, { x: mx(x.x, x.w), y: x.y, w: x.w, h: x.h });
      // 分支里其余的部分；左右两侧的时间轴，主轴左边的另算一块（合在一起会把主轴也占住，上下主主题白白拉开）
      // 只在 addRest 里改：写成 as，免得 TS 把它收窄成 null
      let rest = null as Bounds | null;
      let restLeft = null as Bounds | null;
      const addRest = (b: Bounds) => addMirrored({ x: mx(b.x, b.w), y: b.y, w: b.w, h: b.h });
      const addMirrored = (q: Bounds) => {
        if (both && q.x + q.w / 2 < 0) restLeft = union(restLeft, q);
        else rest = union(rest, q);
      };
      for (const p of sub.placed.values()) if (!own(p.node)) addMirrored(outerBox({ ...p, x: mx(p.x, p.w) }));
      for (const x of [...sub.callouts, ...subNotes]) if (!own(x.node)) addRest(x);
      for (const x of sub.boxes) addRest(x);
      for (const x of sub.summaries) {
        addRest(x.brace);
        if (x.label) addRest(x.label);
      }
      // 朝上长：分支整块挪到主主题上面，阅读顺序不变（仍是从上往下）
      const restDy = up && rest && mainPart ? mainPart.y - opts.gapLevel - (rest.y + rest.h) : 0;
      if (rest) rest = { ...rest, y: rest.y + restDy };
      const parts = [mainPart!, ...(rest ? [rest] : []), ...(restLeft ? [restLeft] : [])];
      // 套着主主题的外框：成员四周留出外框的留白（顶上还有标题），框外面的概要另占一块，后面的分支都要让开
      const g = groupOf(c);
      const sg = summaryOf(c);
      if (g !== curBox?.g) closeBox();
      if (sg !== curSum?.g) closeSum();
      const pad = (q: Bounds): Bounds => {
        let r = q;
        if (sg) r = { x: r.x - SUMMARY_GAP, y: r.y - SUMMARY_GAP, w: r.w + 2 * SUMMARY_GAP, h: r.h + 2 * SUMMARY_GAP };
        if (g) r = { x: r.x - BOX_PAD, y: r.y - boxTop(g), w: r.w + 2 * BOX_PAD, h: r.h + boxTop(g) + BOX_PAD };
        return r;
      };
      const probe = parts.map(pad);
      // 沿主轴的偏移：主主题跟在上一个后面，每一块都排到和它有交叠的旧块后面
      const mainRect = { x: mx(m.x, m.w), y: m.y, w: m.w, h: m.h };
      let off = horiz ? prevEnd + gap - mainRect.x : prevEnd + gap - mainRect.y;
      for (const o of olds) {
        for (const q of probe) {
          if (horiz) {
            if (q.y < o.y + o.h + cross && o.y < q.y + q.h + cross) off = Math.max(off, o.x + o.w + gap - q.x);
          } else if (q.x < o.x + o.w + cross && o.x < q.x + q.w + cross) off = Math.max(off, o.y + o.h + gap - q.y);
        }
      }
      const dx = horiz ? off : 0;
      const dy = horiz ? 0 : off;
      const flip = (side: Side): Side => (mirror && side === "right" ? "left" : side);
      const at = (b: Bounds, n?: MindNode): Bounds => ({ x: mx(b.x, b.w) + dx, y: b.y + dy + (n && own(n) ? 0 : restDy), w: b.w, h: b.h });
      for (const p of sub.placed.values()) {
        let side: Side;
        if (own(p.node)) side = horiz ? (up ? "up" : "down") : mirror ? "left" : "right";
        else side = up && p.node.parent === c ? "tree-up" : flip(p.side);
        const bone = p.bone && moveSeg(p.bone, (x) => (mirror ? -x : x) + dx, dy + (own(p.node) ? 0 : restDy));
        placed.set(p.node.id, { ...p, ...at(p, p.node), ...moveEntry(p, (x) => (mirror ? -x : x) + dx, dy + (own(p.node) ? 0 : restDy)), ...moveSpread(p, mirror), side, ...(bone ? { bone } : {}) });
      }
      // 子节点全在左边的主主题：折叠按钮也放左边
      if (both && c.children.length && !splitBoth(c.children).right.length) placed.get(c.id)!.toggle = "left";
      // 分支里设了自己结构的子分支：它们的主轴跟着分支一起挪
      for (const sp of allSpines(sub)) nestedSpines.push(moveSpine(sp, (x) => (mirror ? -x : x) + dx, dy + restDy));
      for (const x of sub.callouts) addCallout(x.node, at(x, x.node), x.dir);
      for (const x of subNotes) addNote(x.node, at(x, x.node), x.far);
      for (const x of sub.boxes) branchBoxes.push({ ...x, ...at(x), side: flip(x.side) });
      let extra: Bounds | null = null;
      for (const x of sub.boxes) extra = union(extra, at(x));
      for (const x of sub.summaries) {
        branchSummaries.push({ ...x, side: flip(x.side), inner: at(x.inner), brace: { ...x.brace, ...at(x.brace) }, label: x.label && { ...x.label, ...at(x.label) } });
        extra = union(union(extra, at(x.brace)), x.label ? at(x.label) : null);
      }
      if (extra) branchExtra.set(c.id, extra);
      let whole: Bounds | null = null;
      for (const q of parts) {
        const moved = { ...q, x: q.x + dx, y: q.y + dy };
        olds.push(moved);
        whole = union(whole, moved);
      }
      if (g) curBox = { g, rect: union(curBox?.rect ?? null, whole) };
      if (sg) curSum = { g: sg, rect: union(curSum?.rect ?? null, whole) };
      const mp = placed.get(c.id)!;
      segs.set(c.id, horiz ? { x1: prevEnd, y1: 0, x2: mp.x, y2: 0 } : { x1: 0, y1: prevEnd, x2: 0, y2: mp.y });
      prevEnd = horiz ? mp.x + mp.w : mp.y + mp.h;
    }
    closeBox();
    closeSum();
    const tail = Math.max(24, Math.round(gap * 0.75));
    // 箭头画到整张图沿主轴方向的最远处再多一截：前面的分支比最后一个主主题伸得远时，主轴不在半路断掉
    const far = Math.max(prevEnd, ...olds.map((o) => (horiz ? o.x + o.w : o.y + o.h)));
    return { segs, end: horiz ? { x1: prevEnd, y1: 0, x2: far + tail, y2: 0 } : { x1: 0, y1: prevEnd, x2: 0, y2: far + tail } };
  }

  // ---- 鱼骨图：每个主主题连同分支先按树形图单独排好；主主题放到斜骨末端，其余部分整块贴着斜骨放，
  //      再沿主骨从鱼头往鱼尾依次排开（上下交替），同一侧的不重叠 ----
  function layoutFishbone(parent: MindNode, list: MindNode[]): LayoutResult["spine"] {
    const segs = new Map<string, Segment>();
    if (!list.length) return { segs, end: null, plain: true };
    /** 斜骨往鱼尾那边倒：鱼头在右时往左（-1），在左时往右 */
    const d = opts.structure === "fishbone-right" ? -1 : 1;
    /** 斜骨和主骨的夹角 60°：竖直走一段，横向走它的 cot60° 倍 */
    const slope = 1 / Math.tan(Math.PI / 3);
    const boneX = (y: number) => d * Math.abs(y) * slope;
    /** 主骨到分支、分支到主主题、小骨最短的长度 */
    const { spine: gapSpine, rib: gapRib } = fishGaps(opts);
    const gapTip = gapRib;
    const rp = placed.get(parent.id)!;
    /** 已经放好的部分（含鱼头）；新的大骨沿主骨往鱼尾推，直到和它们都隔开 */
    const olds: Bounds[] = [{ x: rp.x, y: rp.y, w: rp.w, h: rp.h }];
    const rootNote = noteOf(parent);
    if (rootNote) olds.push({ x: rp.x, y: rp.y + rp.h + noteGap(parent), w: rootNote.w, h: rootNote.h });
    /** 主骨接到鱼头的那一端 */
    const headX = d < 0 ? rp.x : rp.x + rp.w;
    let prevS: number | null = null;
    let tailX = headX;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      const up = i % 2 === 0;
      const sub = layoutTree(c, measure, { ...opts, structure: "tree-right", gapRoot: opts.gapLevel, gapMain: opts.gapSibling }, measureSummary, undefined, measureCallout, measureNote);
      const own = (n: MindNode) => n === c;
      const m = sub.placed.get(c.id)!;
      // 鱼头在右：小骨从二级主题右边接进来，概要的括号和文字（概要主题）默认也在右边，会被小骨横穿过去 ——
      // 挪到这一组的左边（离斜骨远的那边）。概要主题自己还挂着子主题的照旧
      if (d < 0) {
        sub.summaries = sub.summaries.map((x) => {
          if ((x.side !== "right" && x.side !== "tree") || (x.topic && visibleChildren(x.topic).length)) return x;
          let left = Infinity;
          for (const mem of x.members) {
            const q = sub.placed.get(mem.id);
            if (q) left = Math.min(left, q.x);
          }
          for (const bx of sub.boxes) if (bx.y < x.brace.y + x.brace.h && x.brace.y < bx.y + bx.h) left = Math.min(left, bx.x);
          if (!Number.isFinite(left)) return x;
          const brace = { ...x.brace, x: left - SUMMARY_GAP - BRACE_W };
          const label = x.label && { ...x.label, x: brace.x - SUMMARY_LABEL_GAP - x.label.w };
          const tp = x.topic && sub.placed.get(x.topic.id);
          if (tp) {
            const dx = brace.x - SUMMARY_LABEL_GAP - tp.w - tp.x;
            sub.placed.set(tp.node.id, { ...tp, x: tp.x + dx, side: "left" });
            sub.callouts = sub.callouts.map((q) => (q.node === tp.node ? { ...q, x: q.x + dx } : q));
            sub.notes = sub.notes.map((q) => (q.node === tp.node ? { ...q, x: q.x + dx } : q));
          }
          return { ...x, side: "left", brace, label };
        });
      }
      let mainPart: Bounds = { x: m.x, y: m.y, w: m.w, h: m.h };
      for (const x of [...sub.callouts, ...sub.notes]) if (own(x.node)) mainPart = union(mainPart, x)!;
      let rest: Bounds | null = null;
      for (const p of sub.placed.values()) if (!own(p.node)) rest = union(rest, outerBox(p));
      for (const x of [...sub.callouts, ...sub.notes]) if (!own(x.node)) rest = union(rest, x);
      for (const x of sub.boxes) rest = union(rest, x);
      for (const x of sub.summaries) rest = union(union(rest, x.brace), x.label);
      // 以主骨上的接点为原点：分支整块贴着斜骨（离斜骨最近的那个角留出小骨的长度），主主题在斜骨末端
      let restDx = 0;
      let restDy = 0;
      let tipY: number;
      if (rest) {
        const top = up ? -gapSpine - rest.h : gapSpine;
        const near = up ? top : top + rest.h;
        const edge = boneX(near) + (d < 0 ? -gapRib - rest.w : gapRib);
        restDx = edge - rest.x;
        restDy = top - rest.y;
        tipY = up ? top - gapTip : top + rest.h + gapTip;
      } else tipY = up ? -gapSpine - gapTip : gapSpine + gapTip;
      const tipX = boneX(tipY);
      const mainDx = tipX - (m.x + m.w / 2);
      const mainDy = up ? tipY - (mainPart.y + mainPart.h) : tipY - mainPart.y;
      const movedMain = { ...mainPart, x: mainPart.x + mainDx, y: mainPart.y + mainDy };
      const movedRest = rest && { ...rest, x: rest.x + restDx, y: rest.y + restDy };
      const boneBox = { x: Math.min(0, tipX), y: Math.min(0, tipY), w: Math.abs(tipX), h: Math.abs(tipY) };
      const region = union(union(movedMain, movedRest), boneBox)!;
      // 沿主骨的位置：尽量靠近鱼头，和同一侧已经放好的部分隔开，接点之间至少隔 gapMain
      let sx = d < 0 ? headX - opts.gapRoot - (region.x + region.w) : headX + opts.gapRoot - region.x;
      if (prevS !== null) sx = d < 0 ? Math.min(sx, prevS - opts.gapMain) : Math.max(sx, prevS + opts.gapMain);
      const cross = opts.gapSibling;
      for (const o of olds) {
        if (!(region.y < o.y + o.h + cross && o.y < region.y + region.h + cross)) continue;
        sx = d < 0 ? Math.min(sx, o.x - opts.gapMain - (region.x + region.w)) : Math.max(sx, o.x + o.w + opts.gapMain - region.x);
      }
      prevS = sx;
      const at = (b: Bounds, n?: MindNode): Bounds =>
        n && own(n) ? { x: b.x + mainDx + sx, y: b.y + mainDy, w: b.w, h: b.h } : { x: b.x + restDx + sx, y: b.y + restDy, w: b.w, h: b.h };
      const bone = { x1: sx, y1: 0, x2: sx + tipX, y2: tipY };
      for (const p of sub.placed.values()) {
        const side: Side = own(p.node) ? (up ? "up" : "down") : p.node.parent === c ? "rib" : p.side;
        const inner = !own(p.node) && p.bone ? moveSeg(p.bone, (x) => x + restDx + sx, restDy) : undefined;
        // 鱼头向右：二级主题的小骨从右边（靠斜骨那侧）接进来，折叠按钮放到左边（框图的在框里标题右边，不用换）
        const toggle = side === "rib" && d < 0 && !p.panel ? ({ toggle: "left" } as const) : {};
        const ent = own(p.node) ? moveEntry(p, (x) => x + mainDx + sx, mainDy) : moveEntry(p, (x) => x + restDx + sx, restDy);
        placed.set(p.node.id, { ...p, ...at(p, p.node), ...ent, side, ...toggle, ...(own(p.node) ? { bone } : inner ? { bone: inner } : {}) });
      }
      for (const sp of allSpines(sub)) nestedSpines.push(moveSpine(sp, (x) => x + restDx + sx, restDy));
      for (const x of sub.callouts) addCallout(x.node, at(x, x.node), x.dir);
      for (const x of sub.notes) addNote(x.node, at(x, x.node), x.far);
      for (const x of sub.boxes) branchBoxes.push({ ...x, ...at(x) });
      let extra: Bounds | null = null;
      for (const x of sub.boxes) extra = union(extra, at(x));
      for (const x of sub.summaries) {
        branchSummaries.push({ ...x, inner: at(x.inner), brace: { ...x.brace, ...at(x.brace) }, label: x.label && { ...x.label, ...at(x.label) } });
        extra = union(union(extra, at(x.brace)), x.label ? at(x.label) : null);
      }
      if (extra) branchExtra.set(c.id, extra);
      const moved = { ...region, x: region.x + sx };
      olds.push(moved);
      segs.set(c.id, bone);
      tailX = d < 0 ? Math.min(tailX, moved.x) : Math.max(tailX, moved.x + moved.w);
    }
    const tail = Math.max(24, Math.round(opts.gapMain * 0.75));
    return { segs, end: { x1: tailX + d * tail, y1: 0, x2: headX, y2: 0 }, plain: true };
  }

  // ---- 水平结构：子树高度自底向上，子节点垂直堆叠并对父节点居中 ----
  function gapFor(parent: MindNode): number {
    return depthOf(parent) === 0 ? opts.gapMain : opts.gapSibling;
  }
  function extentOfList(nodes: MindNode[], gap: number): number {
    return nodes.reduce((sum, c, i) => sum + extentH(c) + (i > 0 ? gap : 0), 0) + padTotal(nodes);
  }
  function extentH(n: MindNode): number {
    const v = halves(n);
    return v.up + v.down;
  }
  /**
   * 节点中心往上、往下各占多少。没有标注时上下一样（子树整体对节点居中，和以前一样）；
   * 有标注时上半截加高放气泡。气泡比节点宽、而子节点又排到了气泡底边以上时，
   * 贴着节点放会压到连向子节点的线，就放到整个分支的上方（wide），尖角拉长指回节点
   */
  function halves(n: MindNode): { up: number; down: number; kidsUp: number; kidsDown: number; wide: boolean; noteFar: boolean; pinCenter: boolean } {
    const cached = halfCache.get(n.id);
    if (cached) return cached;
    const ob = ownOf(n, false);
    if (ob) {
      const own = { up: -ob.rb.y, down: ob.rb.y + ob.rb.h, kidsUp: 0, kidsDown: 0, wide: false, noteFar: false, pinCenter: false };
      halfCache.set(n.id, own);
      return own;
    }
    const s = sizeOf(n);
    const sb = sideBlockOf(n);
    const k = sb ? visibleChildren(n).filter((c) => !allowedSide(n, c)) : visibleChildren(n);
    const singlePin = k.length === 1 && halves(k[0]).pinCenter;
    let kidsUp = 0;
    let kidsDown = 0;
    if (singlePin) {
      const cv = halves(k[0]);
      const { before, after } = boxPads(k);
      kidsUp = cv.up + before[0];
      kidsDown = cv.down + after[0];
    } else if (k.length) {
      const kids = extentOfList(k, gapFor(n)) / 2;
      kidsUp = kids;
      kidsDown = kids;
    }
    const bodyUp = sb ? sb.upTop : s.h / 2;
    const bodyDown = sb ? sb.downBot : s.h / 2;
    const halfUp = Math.max(bodyUp, kidsUp);
    const halfDown = Math.max(bodyDown, kidsDown);
    let up = halfUp;
    let wide = false;
    const co = calloutOf(n);
    if (co) {
      wide = co.w > s.w && kidsUp > bodyUp + CALLOUT_GAP;
      up = wide ? halfUp + CALLOUT_GAP + co.h : Math.max(halfUp, bodyUp + CALLOUT_GAP + co.h);
    }
    let down = halfDown;
    let noteFar = false;
    const no = noteOf(n);
    if (no) {
      if (sb && isCard(n)) {
        down = Math.max(halfDown, s.h / 2 + no.h);
      } else {
        const noteWide = no.w > s.w && kidsDown > bodyDown + NOTE_GAP;
        noteFar = !!sb?.down || noteWide;
        down = noteWide ? halfDown + NOTE_GAP + no.h : Math.max(halfDown, bodyDown + noteGap(n) + no.h);
      }
    }
    const pinCenter = !!sb || singlePin;
    const v = { up, down, kidsUp, kidsDown, wide, noteFar, pinCenter };
    halfCache.set(n.id, v);
    return v;
  }
  function placeColumn(parent: MindNode, list: MindNode[], side: Side, cy: number): void {
    if (!list.length) return;
    const p = placed.get(parent.id)!;
    const pSpread = side === "right" ? (p.spread?.right ?? 0) : side === "left" ? (p.spread?.left ?? 0) : 0;
    const gapH = (depthOf(parent) === 0 ? opts.gapRoot : opts.gapLevel) + pSpread;
    const gapV = gapFor(parent);
    const { before, after } = boxPads(list);
    const pinSingle = list.length === 1 && halves(list[0]).pinCenter;
    let y = pinSingle ? cy - halves(list[0]).up - before[0] : cy - extentOfList(list, gapV) / 2;
    recordRuns(parent, list, side);
    const tr = topicRuns(list, before.map(() => 0), after.map(() => 0), false);
    let runTop = 0;
    list.forEach((c, i) => {
      const run = tr.find((r) => r.first === i);
      if (run) runTop = y;
      y += before[i];
      const s = sizeOf(c);
      const v = halves(c);
      const e = v.up + v.down;
      const ccy = pinSingle ? cy : y + v.up;
      const ob = ownOf(c, side === "left");
      if (ob) {
        // 自己的结构：整块朝父节点的那条边贴着这一列（右边左对齐、左边右对齐）
        placeOwn(c, ob, side === "left" ? p.x - gapH - (ob.rb.x + ob.rb.w) : p.x + p.w + gapH - ob.rb.x, ccy, side);
      } else {
        const sb = sideBlockOf(c);
        const cShift = sb ? (side === "right" ? sb.extraLeft : side === "left" ? sb.extraRight : 0) : 0;
        const x = side === "right" ? p.x + p.w + gapH + cShift : p.x - gapH - cShift - s.w;
        const entry = cShift > 0 ? (side === "right" ? x - cShift : x + s.w + cShift) : undefined;
        const spread = sb && (sb.extraLeft || sb.extraRight) ? { left: sb.extraLeft, right: sb.extraRight } : undefined;
        const stem = sb?.downOffset ? sb.downOffset : undefined;
        placed.set(c.id, { node: c, x, y: ccy - s.h / 2, w: s.w, h: s.h, side, ...(stem ? { stem } : {}), ...(entry !== undefined ? { entry } : {}), ...(spread ? { spread } : {}), ...cardOf(c) });
        if (sb) placeSideBlock(c, sb, x + s.w / 2, ccy);
        const co = calloutOf(c);
        if (co) {
          // 右侧左对齐、左侧右对齐：气泡不伸到连向父节点的那一侧
          const cx = side === "left" ? x + s.w - co.w : x;
          const bodyTop = sb ? sb.upTop : s.h / 2;
          const baseTop = v.wide ? Math.max(bodyTop, v.kidsUp) : bodyTop;
          addCallout(c, { x: cx, y: ccy - baseTop - CALLOUT_GAP - co.h, w: co.w, h: co.h }, "up");
        }
        const no = noteOf(c);
        if (no) {
          const nx = side === "left" ? x + s.w - no.w : x;
          if (isCard(c)) {
            addNote(c, { x: nx, y: ccy + s.h / 2, w: no.w, h: no.h }, false);
          } else {
            const bodyBot = sb ? sb.downBot : s.h / 2;
            const noteWide = no.w > s.w && v.kidsDown > bodyBot + NOTE_GAP;
            const baseBot = noteWide ? Math.max(bodyBot, v.kidsDown) : bodyBot;
            addNote(c, { x: nx, y: ccy + baseBot + noteGap(c), w: no.w, h: no.h }, v.noteFar);
          }
        }
        const mainKids = sb ? visibleChildren(c).filter((k) => !allowedSide(c, k)) : visibleChildren(c);
        placeColumn(c, mainKids, side, ccy);
      }
      if (opts.brace) placed.get(c.id)!.brace = true;
      y += e + after[i];
      const end = tr.find((r) => r.last === i);
      if (end) topicCenter.set(end.start.id, (runTop + y) / 2);
      y += gapV;
    });
  }

  // ---- 组织结构图：子树宽度自底向上，子节点水平排在父节点下方并居中 ----
  function hGapFor(parent: MindNode): number {
    return depthOf(parent) === 0 ? opts.gapMain : opts.gapSibling * 2;
  }
  function extentW(n: MindNode): number {
    const v = wHalves(n);
    return v.left + v.right;
  }
  /** 组织结构图：节点中心往左、往右各占多少。标注放在节点右边，只加宽右半边 */
  function wHalves(n: MindNode): { left: number; right: number } {
    const cached = wHalfCache.get(n.id);
    if (cached) return cached;
    const ob = ownOf(n, false);
    if (ob) {
      const own = { left: -ob.rb.x, right: ob.rb.x + ob.rb.w };
      wHalfCache.set(n.id, own);
      return own;
    }
    const s = sizeOf(n);
    const k = visibleChildren(n);
    const half = k.length ? Math.max(s.w / 2, (k.reduce((sum, c, i) => sum + extentW(c) + (i > 0 ? hGapFor(n) : 0), 0) + sidePads(k)) / 2) : s.w / 2;
    const co = calloutOf(n);
    // 备注在节点正下方居中，比节点宽时两边都要让
    const nh = (noteOf(n)?.w ?? 0) / 2;
    const v = { left: Math.max(half, nh), right: Math.max(co ? Math.max(half, s.w / 2 + CALLOUT_GAP + co.w) : half, nh) };
    wHalfCache.set(n.id, v);
    return v;
  }
  /**
   * 组织结构图里下一排离节点顶边多远。标注和节点顶边对齐、往下长；比节点高时下一排往下让，
   * 并且让连线的横段（在两排正中间）落在气泡下面，不从气泡里穿过
   */
  function rowDrop(p: Placed, gapV: number): number {
    const co = calloutOf(p.node);
    const stem = p.stem ?? 0;
    const base = p.h + stem + gapV;
    return co ? Math.max(base, 2 * (co.h + 4) - p.h - stem) : base;
  }
  function layoutDown(parent: MindNode, list: MindNode[]): void {
    if (!list.length) return;
    const p = placed.get(parent.id)!;
    const gapV = depthOf(parent) === 0 ? (opts.sideGapV ?? Math.round(opts.gapRoot * 0.6)) : opts.gapLevel + 8;
    const gapX = hGapFor(parent);
    const total = list.reduce((sum, c, i) => sum + extentW(c) + (i > 0 ? gapX : 0), 0) + sidePads(list);
    let x = p.x + p.w / 2 - total / 2;
    const y = p.y + rowDrop(p, gapV);
    // 横向排布时标题在框顶，不占横向空间，左右只留 BOX_PAD
    const gs = list.map(groupOf);
    recordRuns(parent, list, "down");
    const tr = downTopicRuns(list);
    // 上下分支只有单个直接子节点且设了自己的结构时，把该节点本体（框图对齐大框）的水平中心对齐父节点中心，
    // 避免整块子树包围盒居中把本体推偏、导致父子连线变 S 弯及折叠/展开左右跳动
    const singleOwn = opts.sideGroup && parent === root && list.length === 1 ? ownOf(list[0], false) : null;
    if (singleOwn) {
      const c = list[0];
      const self = singleOwn.sub.placed.get(c.id);
      const anchor = self ? outerBox(self) : null;
      const anchorCx = anchor ? anchor.x + anchor.w / 2 : 0;
      const padBefore = (tr[0]?.first === 0 ? tr[0].extra / 2 : 0) + (gs[0] ? BOX_PAD : 0) + (opts.xpad?.get(c.id) ?? 0);
      x = p.x + p.w / 2 - anchorCx - padBefore - wHalves(c).left;
    }
    let runLeft = 0;
    list.forEach((c, i) => {
      const run = tr.find((r) => r.first === i);
      if (run) {
        runLeft = x;
        x += run.extra / 2;
      }
      if (gs[i] && gs[i] !== gs[i - 1]) x += BOX_PAD;
      const xp = opts.xpad?.get(c.id) ?? 0;
      x += xp;
      const s = sizeOf(c);
      const v = wHalves(c);
      const e = v.left + v.right;
      const ccx = x + v.left;
      const ob = ownOf(c, false);
      // 自己的结构：整块的顶边对齐这一排
      if (ob) placeOwn(c, ob, ccx, y - ob.rb.y, "down");
      else {
        placed.set(c.id, { node: c, x: ccx - s.w / 2, y, w: s.w, h: s.h, side: "down", stem: stemOf(c), ...cardOf(c) });
        const co = calloutOf(c);
        if (co) addCallout(c, { x: ccx + s.w / 2 + CALLOUT_GAP, y, w: co.w, h: co.h }, "right");
        const no = noteOf(c);
        if (no) addNote(c, { x: ccx - no.w / 2, y: y + s.h + noteLift(c) + noteGap(c), w: no.w, h: no.h });
        layoutDown(c, visibleChildren(c));
      }
      x += e + xp + (gs[i] && gs[i] !== gs[i + 1] ? BOX_PAD : 0);
      const end = tr.find((r) => r.last === i);
      if (end) {
        x += end.extra / 2;
        topicCenter.set(end.start.id, (runLeft + x) / 2);
      }
      x += gapX;
    });
  }

  // ---- 树形图：子节点在父节点下方向右缩进，逐个向下堆叠 ----
  function treeExtent(n: MindNode): number {
    const cached = extents.get(n.id);
    if (cached !== undefined) return cached;
    const ob = ownOf(n, false);
    if (ob) {
      extents.set(n.id, ob.rb.h);
      return ob.rb.h;
    }
    const k = visibleChildren(n);
    const co = calloutOf(n);
    const e = (co ? co.h + CALLOUT_GAP : 0) + sizeOf(n).h + (stemOf(n) ?? 0) + k.reduce((sum, c) => sum + opts.gapSibling + treeExtent(c), 0) + padTotal(k);
    extents.set(n.id, e);
    return e;
  }
  function layoutTreeRight(parent: MindNode, list: MindNode[]): void {
    if (!list.length) return;
    const p = placed.get(parent.id)!;
    let y = p.y + p.h + (p.stem ?? 0) + opts.gapSibling;
    const x = p.x + TREE_INDENT;
    const { before, after } = boxPads(list);
    recordRuns(parent, list, "tree");
    const tr = topicRuns(list, before.map(() => 0), after.map(() => 0), false);
    let runTop = 0;
    list.forEach((c, i) => {
      if (tr.some((r) => r.first === i)) runTop = y;
      y += before[i];
      const s = sizeOf(c);
      const ob = ownOf(c, false);
      // 自己的结构：整块左上角放在这一格
      if (ob) placeOwn(c, ob, x - ob.rb.x, y - ob.rb.y, "tree");
      else {
        // 标注占这个节点前面的一段，节点往下让
        const co = calloutOf(c);
        const top = co ? y + co.h + CALLOUT_GAP : y;
        if (co) addCallout(c, { x, y, w: co.w, h: co.h }, "up");
        placed.set(c.id, { node: c, x, y: top, w: s.w, h: s.h, side: "tree", stem: stemOf(c), ...cardOf(c) });
        const no = noteOf(c);
        if (no) addNote(c, { x, y: top + s.h + noteGap(c), w: no.w, h: no.h });
        layoutTreeRight(c, visibleChildren(c));
      }
      y += treeExtent(c) + after[i];
      const end = tr.find((r) => r.last === i);
      if (end) topicCenter.set(end.start.id, (runTop + y) / 2);
      y += opts.gapSibling;
    });
  }

  // 外框自底向上：子树范围（含里层外框）外扩留白
  const boxes: PlacedBox[] = [];
  // 函数声明（会提升）：时间轴排布在它前面就要用
  function union(a: Bounds | null, b: Bounds | null): Bounds | null {
    if (!a) return b;
    if (!b) return a;
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  }
  const subtree = new Map<string, Bounds | null>();
  function boundsOf(n: MindNode): Bounds | null {
    const p = placed.get(n.id);
    if (!p) return null;
    const o = outerBox(p);
    let b: Bounds | null = union(union(union({ x: o.x, y: o.y, w: o.w, h: o.h }, calloutRects.get(n.id) ?? null), noteRects.get(n.id) ?? null), branchExtra.get(n.id) ?? null);
    for (const c of visibleChildren(n)) {
      const cb = boundsOf(c);
      subtree.set(c.id, cb);
      b = union(b, cb);
    }
    for (const run of runs.get(n.id) ?? []) {
      let inner: Bounds | null = null;
      for (const m of run.members) inner = union(inner, subtree.get(m.id) ?? null);
      if (!inner) continue;
      const top = boxTop(run.start);
      const box: PlacedBox = {
        start: run.start,
        members: run.members,
        side: run.side,
        x: inner.x - BOX_PAD,
        y: inner.y - top,
        w: inner.w + 2 * BOX_PAD,
        h: inner.h + top + BOX_PAD,
      };
      boxes.push(box);
      for (const m of run.members) boxBounds.set(m.id, box);
      b = union(b, box);
    }
    // 概要在外框之后：括住的内容含成员的分支和套在它们外面的外框；算进 b，外层外框和适应画布都会带上它
    for (const run of summaryRuns.get(n.id) ?? []) {
      let inner: Bounds | null = null;
      for (const m of run.members) inner = union(inner, union(subtree.get(m.id) ?? null, boxBounds.get(m.id) ?? null));
      if (!inner) continue;
      const first = !labelled.has(run.start.id);
      labelled.add(run.start.id);
      const sub = first ? topicLayout(run.start, run.side === "down") : null;
      if (sub) {
        const s = placeSummary(run, inner, null);
        s.topic = run.start.summary!.topic;
        summaries.push(s);
        b = union(union(b, s.brace), placeTopic(run, s.brace, inner, sub));
        continue;
      }
      const ls = first ? (measureSummary?.(run.start) ?? { w: 0, h: 0 }) : null;
      const s = placeSummary(run, inner, ls);
      summaries.push(s);
      b = union(union(b, s.brace), s.label);
    }
    return b;
  }
  /** 外框成员 id → 外框（成员被外框套住时，概要要括到外框外面） */
  const boxBounds = new Map<string, Bounds>();
  const summaries: PlacedSummary[] = [];
  const labelled = new Set<string>();
  /**
   * 把概要主题那棵小树挪到括号尖后面：右边（树形图同）左对齐、左边镜像、组织结构图放在括号下方；
   * 堆叠方向上以让出来的那一段为中心。返回它占的范围
   */
  function placeTopic(run: Run, brace: Bounds, inner: Bounds, laid: LayoutResult): Bounds {
    const side = run.side;
    const mirror = side === "left";
    const sub = mirror ? unmirrorPanels(laid) : laid;
    const sb = sub.bounds;
    let dx: number;
    let dy: number;
    if (side === "down") {
      const cx = topicCenter.get(run.start.id) ?? inner.x + inner.w / 2;
      dx = cx - (sb.x + sb.w / 2);
      dy = brace.y + brace.h + SUMMARY_LABEL_GAP - sb.y;
    } else {
      const cy = topicCenter.get(run.start.id) ?? inner.y + inner.h / 2;
      dy = cy - (sb.y + sb.h / 2);
      // 镜像后小树的右边缘是 -sb.x，要贴到括号尖左边
      dx = mirror ? brace.x - SUMMARY_LABEL_GAP + sb.x : brace.x + brace.w + SUMMARY_LABEL_GAP - sb.x;
    }
    const mx = (x: number, w: number) => (mirror ? -(x + w) : x) + dx;
    const flip = (s: Side): Side => (mirror && s === "right" ? "left" : s);
    const mapX = (x: number) => (mirror ? -x : x) + dx;
    for (const p of sub.placed.values()) placed.set(p.node.id, { ...p, x: mx(p.x, p.w), y: p.y + dy, ...moveEntry(p, mapX, dy), ...moveSpread(p, mirror), side: flip(p.side), ...(p.bone ? { bone: moveSeg(p.bone, mapX, dy) } : {}) });
    for (const sp of allSpines(sub)) nestedSpines.push(moveSpine(sp, mapX, dy));
    for (const x of sub.boxes) boxes.push({ ...x, x: mx(x.x, x.w), y: x.y + dy, side: flip(x.side) });
    for (const c of sub.callouts) callouts.push({ ...c, x: mx(c.x, c.w), y: c.y + dy });
    for (const n of sub.notes) notes.push({ ...n, x: mx(n.x, n.w), y: n.y + dy });
    for (const x of sub.summaries) {
      summaries.push({
        ...x,
        side: flip(x.side),
        inner: { ...x.inner, x: mx(x.inner.x, x.inner.w), y: x.inner.y + dy },
        brace: { ...x.brace, x: mx(x.brace.x, x.brace.w), y: x.brace.y + dy },
        label: x.label && { ...x.label, x: mx(x.label.x, x.label.w), y: x.label.y + dy },
      });
    }
    return { x: mx(sb.x, sb.w), y: sb.y + dy, w: sb.w, h: sb.h };
  }
  function placeSummary(run: Run, inner: Bounds, ls: Size | null): PlacedSummary {
    const base = { start: run.start, members: run.members, side: run.side, inner: { ...inner } };
    if (run.side === "down") {
      const brace = { x: inner.x, y: inner.y + inner.h + SUMMARY_GAP, w: inner.w, h: BRACE_W };
      const label = ls && { x: inner.x + inner.w / 2 - ls.w / 2, y: brace.y + BRACE_W + SUMMARY_LABEL_GAP, w: ls.w, h: ls.h };
      return { ...base, brace, label };
    }
    const cy = inner.y + inner.h / 2;
    if (run.side === "left") {
      const brace = { x: inner.x - SUMMARY_GAP - BRACE_W, y: inner.y, w: BRACE_W, h: inner.h };
      const label = ls && { x: brace.x - SUMMARY_LABEL_GAP - ls.w, y: cy - ls.h / 2, w: ls.w, h: ls.h };
      return { ...base, brace, label };
    }
    const brace = { x: inner.x + inner.w + SUMMARY_GAP, y: inner.y, w: BRACE_W, h: inner.h };
    const label = ls && { x: brace.x + BRACE_W + SUMMARY_LABEL_GAP, y: cy - ls.h / 2, w: ls.w, h: ls.h };
    return { ...base, brace, label };
  }
  // 根节点的标注：组织结构图放右边，其余放上方居中（树形图左对齐）；
  // 太宽会伸到两侧的主题那里时，放到整张图的最上面
  const rootCo = calloutOf(root);
  if (rootCo) {
    if (opts.structure === "org-down") {
      addCallout(root, { x: rs.w / 2 + CALLOUT_GAP, y: -rs.h / 2, w: rootCo.w, h: rootCo.h }, "right");
    } else if (opts.structure === "tree-right") {
      addCallout(root, { x: -rs.w / 2, y: -rs.h / 2 - CALLOUT_GAP - rootCo.h, w: rootCo.w, h: rootCo.h }, "up");
    }
  }
  // 根节点的备注：组织结构图居中、树形图左对齐，直接挂在下面（子节点已经让开了）
  const rootNo = noteOf(root);
  if (rootNo && vertical) {
    const nx = opts.structure === "org-down" || isTimeline(opts.structure) ? -rootNo.w / 2 : -rs.w / 2;
    addNote(root, { x: nx, y: rs.h / 2 + noteLift(root) + noteGap(root), w: rootNo.w, h: rootNo.h });
  }
  let all = boundsOf(root) ?? { x: 0, y: 0, w: 0, h: 0 };
  // 时间轴各分支里的外框、概要：里层的排在前面（boxes 由内向外）
  if (branchBoxes.length) boxes.unshift(...branchBoxes);
  summaries.push(...branchSummaries);
  for (const b of branchBoxes) all = union(all, b)!;
  for (const sm of branchSummaries) all = union(union(all, sm.brace), sm.label)!;
  if (spine?.end) all = union(all, { x: Math.min(spine.end.x1, spine.end.x2), y: Math.min(spine.end.y1, spine.end.y2), w: Math.abs(spine.end.x2 - spine.end.x1), h: Math.abs(spine.end.y2 - spine.end.y1) })!;
  const rootSb = sideBlockOf(root);
  if (rootCo && opts.structure !== "org-down" && opts.structure !== "tree-right") {
    const upTop = rootSb?.up ? -rootSb.upTop : -rs.h / 2;
    const wide = rootCo.w > rs.w && all.y < upTop - CALLOUT_GAP;
    const bottom = wide ? all.y : upTop;
    const rect = { x: -rootCo.w / 2, y: bottom - CALLOUT_GAP - rootCo.h, w: rootCo.w, h: rootCo.h };
    addCallout(root, rect, "up");
    all = union(all, rect)!;
  }
  // 水平结构：思维导图居中、逻辑图左对齐（子节点都在右边）；太宽会伸到下面的分支那里时放到整张图的最下面
  if (rootNo && !vertical) {
    const nx = opts.structure === "mindmap" ? -rootNo.w / 2 : -rs.w / 2;
    if (isCard(root)) {
      const rect = { x: nx, y: rs.h / 2, w: rootNo.w, h: rootNo.h };
      addNote(root, rect, false);
      all = union(all, rect)!;
    } else {
      const downBot = rootSb?.down ? rootSb.downBot : rs.h / 2;
      const wide = rootNo.w > rs.w && all.y + all.h > downBot + NOTE_GAP;
      const far = !!rootSb?.down || wide;
      const top = (wide ? all.y + all.h : downBot) + noteGap(root);
      const rect = { x: nx, y: top, w: rootNo.w, h: rootNo.h };
      addNote(root, rect, far);
      all = union(all, rect)!;
    }
  }
  return { placed, boxes, summaries, callouts, notes, bounds: all, ...(spine ? { spine } : {}), ...(nestedSpines.length ? { spines: nestedSpines } : {}) };
}

/**
 * 整张图的布局：主树照常排（不含自由主题）；每个自由主题按自己的位置单独排成一棵小树，
 * 结构跟随整张图（左右分布时，摆在中心主题左边的向左展开）。没有自由主题时就是 layoutTree
 */
export function layoutMap(
  root: MindNode,
  measure: (node: MindNode) => Size,
  opts: LayoutOptions,
  measureSummary?: (start: MindNode, cross?: boolean) => Size,
  measureCallout?: (node: MindNode) => Size | null,
  measureNote?: (node: MindNode) => Size | null,
): LayoutResult {
  const once = (o: LayoutOptions): LayoutResult => {
    // 只有真正的中心主题下才有自由主题（聚焦某个分支时不算）
    const floats = root.parent ? [] : visibleChildren(root).filter((c) => c.float);
    if (!floats.length) return layoutTree(root, measure, o, measureSummary, undefined, measureCallout, measureNote);
    const main = layoutTree(root, measure, o, measureSummary, new Set(floats), measureCallout, measureNote);
    return addFloats({ ...main, floating: new Set<MindNode>(floats) }, floats, measure, o, measureSummary, measureCallout, measureNote);
  };
  let r = once(opts);
  const first = withCrosses(r, root, opts, measureSummary);
  // 跨级概要的文字伸出了共同上级的分支：让共同上级上下让开，再排一遍
  if (!first.pads.size) return first.result;
  r = once({ ...opts, xpad: first.pads });
  return withCrosses(r, root, opts, measureSummary).result;
}

/** 放好跨级概要，并把它们算进整张图的范围 */
function withCrosses(r: LayoutResult, root: MindNode, opts: LayoutOptions, measureSummary?: (start: MindNode, cross?: boolean) => Size): { result: LayoutResult; pads: Map<string, number> } {
  const { list, pads } = placeCrosses(r, root, (s) => measureSummary?.(s, true) ?? { w: 0, h: 0 }, opts.structure);
  if (!list.length) return { result: r.crosses ? { ...r, crosses: undefined } : r, pads };
  let b = r.bounds;
  const grow = (q: Bounds) => {
    const x = Math.min(b.x, q.x);
    const y = Math.min(b.y, q.y);
    b = { x, y, w: Math.max(b.x + b.w, q.x + q.w) - x, h: Math.max(b.y + b.h, q.y + q.h) - y };
  };
  for (const c of list) {
    grow(c.brace);
    grow(c.label);
  }
  return { result: { ...r, crosses: list, bounds: b }, pads };
}

/** 只重排这几个自由主题的分支，别的照旧（拖着自由主题过中线时用）。范围只会变大，等下次整张图排版再算准 */
export function relayoutFloats(prev: LayoutResult, floats: MindNode[], ...args: LayoutArgs): LayoutResult {
  const mine = new Set<string>();
  for (const f of floats) walkMap(f, (n) => mine.add(n.id));
  const rest: LayoutResult = {
    ...prev,
    placed: new Map([...prev.placed].filter(([id]) => !mine.has(id))),
    boxes: prev.boxes.filter((b) => !b.frame && !mine.has(b.start.id)),
    ...(prev.floatBounds ? { floatBounds: new Map(prev.floatBounds) } : {}),
    summaries: prev.summaries.filter((s) => !mine.has(s.start.id)),
    callouts: prev.callouts.filter((c) => !mine.has(c.node.id)),
    notes: prev.notes.filter((c) => !mine.has(c.node.id)),
    ...(prev.spines ? { spines: prev.spines.filter((sp) => ![...sp.segs.keys()].some((id) => mine.has(id))) } : {}),
  };
  const r = addFloats(rest, floats, ...args);
  if (!prev.crosses) return r;
  let root = floats[0]?.parent ?? null;
  while (root?.parent) root = root.parent;
  return root ? withCrosses(r, root, args[1], args[2]).result : r;
}

/** layoutMap 除了根节点以外的参数 */
export type LayoutArgs = Parameters<typeof layoutMap> extends [MindNode, ...infer R] ? R : never;

/** 没设自己结构的自由主题按什么排：中心主题是这几种时跟着它，时间轴、鱼骨图、左右分布时是逻辑图 */
export function floatDefault(map: Structure): Structure {
  return map === "org-down" || map === "org-up" || map === "tree-right" || map === "logic-left" || isBrace(map) || isTable(map) || map === "panels" ? map : "logic-right";
}

/** 每个自由主题单独排成一棵小树，加进 main */
function addFloats(main: LayoutResult, floats: MindNode[], ...[measure, opts, measureSummary, measureCallout, measureNote]: LayoutArgs): LayoutResult {
  const structure = floatDefault(opts.structure);
  let bounds = main.bounds;
  const floatBounds = main.floatBounds ?? new Map<string, Bounds>();
  for (const f of floats) {
    const at = opts.floatAt?.(f) ?? f.float!;
    // 自由主题是主主题那一层：它和子节点之间按普通层级的间距，不用中心主题那么宽
    // 左右分布时摆在中心主题左边的：向左展开（镜像）；自由主题设了自己的结构就按它排（朝左的按它自己的朝左排法，不镜像）
    const left = opts.structure === "mindmap" && at.x < 0;
    const fl = ownLayout(f);
    const own = fl ? branchStructure(fl, left, true) : null;
    const noSide = !own && (isTimeline(opts.structure) || isFishbone(opts.structure));
    const laid = layoutTree(f, measure, own ? branchOptions(opts, own) : { ...opts, structure, ...(noSide ? { noSideBranches: true } : {}), gapRoot: opts.gapLevel, gapMain: opts.gapSibling }, measureSummary, undefined, measureCallout, measureNote);
    const mirror = !own && left;
    const sub = mirror ? unmirrorPanels(laid) : laid;
    const dx = at.x;
    const dy = at.y;
    const mx = (x: number, w: number) => (mirror ? -(x + w) : x) + dx;
    const flip = (side: Side): Side => (mirror && side === "right" ? "left" : side);
    const mapX = (x: number) => (mirror ? -x : x) + dx;
    for (const p of sub.placed.values()) {
      main.placed.set(p.node.id, { ...p, x: mx(p.x, p.w), y: p.y + dy, ...moveEntry(p, mapX, dy), ...moveSpread(p, mirror), side: flip(p.side), ...(p.bone ? { bone: moveSeg(p.bone, mapX, dy) } : {}), ...(own && p.node === f ? { toggle: own.toggle } : {}) });
    }
    for (const sp of allSpines(sub)) (main.spines ??= []).push(moveSpine(sp, mapX, dy));
    for (const b of sub.boxes) main.boxes.push({ ...b, x: mx(b.x, b.w), y: b.y + dy, side: flip(b.side) });
    for (const c of sub.callouts) main.callouts.push({ ...c, x: mx(c.x, c.w), y: c.y + dy });
    for (const c of sub.notes) main.notes.push({ ...c, x: mx(c.x, c.w), y: c.y + dy });
    for (const s of sub.summaries) {
      main.summaries.push({
        ...s,
        side: flip(s.side),
        inner: { ...s.inner, x: mx(s.inner.x, s.inner.w), y: s.inner.y + dy },
        brace: { ...s.brace, x: mx(s.brace.x, s.brace.w), y: s.brace.y + dy },
        label: s.label && { ...s.label, x: mx(s.label.x, s.label.w), y: s.label.y + dy },
      });
    }
    const b = sub.bounds;
    const fb = { x: mx(b.x, b.w), y: b.y + dy, w: b.w, h: b.h };
    floatBounds.set(f.id, fb);
    const x = Math.min(bounds.x, fb.x);
    const y = Math.min(bounds.y, fb.y);
    bounds = { x, y, w: Math.max(bounds.x + bounds.w, fb.x + fb.w) - x, h: Math.max(bounds.y + bounds.h, fb.y + fb.h) - y };
  }
  return placeFrames({ ...main, bounds, floatBounds });
}

/** 框住几块范围的外框：四周留 BOX_PAD，有标题时上面再留一行 */
export function frameBounds(list: readonly Bounds[], titled: boolean): Bounds {
  let x = Infinity, y = Infinity, r = -Infinity, b = -Infinity;
  for (const e of list) {
    x = Math.min(x, e.x);
    y = Math.min(y, e.y);
    r = Math.max(r, e.x + e.w);
    b = Math.max(b, e.y + e.h);
  }
  const top = BOX_PAD + (titled ? BOX_TITLE_H : 0);
  return { x: x - BOX_PAD, y: y - top, w: r - x + 2 * BOX_PAD, h: b - y + top + BOX_PAD };
}

/**
 * 框住几个自由主题的外框（frame=id）：按显示着的成员连同分支的范围画，成员挪动、增删、折叠都跟着变。
 * 外框在最外层，排在 boxes 最后；不推开别的东西（自由主题本来就是想放哪放哪）
 */
function placeFrames(r: LayoutResult): LayoutResult {
  const boxes = r.boxes.filter((b) => !b.frame);
  const groups = new Map<string, MindNode[]>();
  for (const f of r.floating ?? []) {
    if (!f.frame || !r.floatBounds?.has(f.id)) continue;
    const g = groups.get(f.frame.id);
    if (g) g.push(f);
    else groups.set(f.frame.id, [f]);
  }
  if (!groups.size && boxes.length === r.boxes.length) return r;
  let bounds = r.bounds;
  for (const [id, members] of groups) {
    const rect = frameBounds(members.map((m) => r.floatBounds!.get(m.id)!), !!members[0].frame?.title);
    boxes.push({ ...rect, start: members[0], members, side: "right", frame: id });
    const x = Math.min(bounds.x, rect.x);
    const y = Math.min(bounds.y, rect.y);
    bounds = { x, y, w: Math.max(bounds.x + bounds.w, rect.x + rect.w) - x, h: Math.max(bounds.y + bounds.h, rect.y + rect.h) - y };
  }
  return { ...r, boxes, bounds };
}

/**
 * 组织结构图（向上）：把按向下排好的结果上下翻过来。翻的轴取在让中心主题不动的位置。
 * - 节点连同挂在它下面的备注当一个整体翻：节点还在上、备注还在下，连向父节点的线从备注底下出来
 * - 标注、概要的括号和文字整块翻（括号尖朝上）；外框翻完后标题那一行仍留在上面
 * - 设了自己结构的分支（连同里面的一切）整块平移，不翻：它里面照它自己的结构排；连线先接到整块的底边再直着接进去
 */
function mirrorUp(r: LayoutResult, root: MindNode): LayoutResult {
  const rp = r.placed.get(root.id);
  const c = rp ? 2 * rp.y + rp.h + (rp.stem ?? 0) : 0;
  const flipY = (b: Bounds) => c - (b.y + b.h);
  const upSide = (s: Side): Side => (s === "down" ? "up" : s);
  // 设了自己结构的分支：每个节点属于哪一块（最外层的那个分支根）
  const blockOf = new Map<string, MindNode>();
  for (const p of r.placed.values()) {
    let top: MindNode | null = null;
    for (let a: MindNode | null = p.node; a && a !== root; a = a.parent) {
      const own = ownLayout(a);
      if (own && !isSummaryTopic(a) && !growsAgainst(own, "org-down", false, true)) top = a;
    }
    if (top) blockOf.set(p.node.id, top);
  }
  const blockBounds = new Map<MindNode, Bounds>();
  const grow = (b: MindNode | undefined, q: Bounds | null) => {
    if (!b || !q) return;
    const o = blockBounds.get(b);
    if (!o) return void blockBounds.set(b, { ...q });
    const x = Math.min(o.x, q.x);
    const y = Math.min(o.y, q.y);
    blockBounds.set(b, { x, y, w: Math.max(o.x + o.w, q.x + q.w) - x, h: Math.max(o.y + o.h, q.y + q.h) - y });
  };
  const inBlock = (n: MindNode) => blockOf.get(n.id);
  /** 外框、概要归哪一块：起始节点就是整块的根时，它括的是这一块（和旁边的兄弟），在块的外面，跟着大图一起翻 */
  const groupBlock = (start: MindNode) => (blockOf.get(start.id) === start ? undefined : blockOf.get(start.id));
  const spineBlock = (sp: Spine) => {
    for (const id of sp.segs.keys()) {
      const b = blockOf.get(id);
      if (b) return b;
    }
    return undefined;
  };
  for (const p of r.placed.values()) grow(inBlock(p.node), outerBox(p));
  for (const x of r.callouts) grow(inBlock(x.node), x);
  for (const x of r.notes) grow(inBlock(x.node), x);
  for (const x of r.boxes) grow(groupBlock(x.start), x);
  for (const x of r.summaries) {
    grow(groupBlock(x.start), x.brace);
    grow(groupBlock(x.start), x.label);
  }
  for (const sp of r.spines ?? []) {
    const b = spineBlock(sp);
    for (const sg of [...sp.segs.values(), ...(sp.end ? [sp.end] : [])]) grow(b, { x: Math.min(sg.x1, sg.x2), y: Math.min(sg.y1, sg.y2), w: Math.abs(sg.x2 - sg.x1), h: Math.abs(sg.y2 - sg.y1) });
  }
  const shift = new Map<MindNode, number>();
  for (const [b, q] of blockBounds) shift.set(b, flipY(q) - q.y);
  const moveBy = <T extends Bounds>(q: T, dy: number): T => ({ ...q, y: q.y + dy });
  const placed = new Map<string, Placed>();
  for (const p of r.placed.values()) {
    const b = inBlock(p.node);
    if (b) {
      const q = { ...moveBy(p, shift.get(b)!), ...moveEntry(p, (x) => x, shift.get(b)!) };
      if (p.node === b) {
        // 整块的根：连线从下面来，接到整块的底边
        q.side = upSide(p.side);
        const bb = blockBounds.get(b)!;
        const edge = flipY(bb) + bb.h;
        delete q.entry;
        if (q.side === "up" && !q.panel && Math.abs(edge - (q.y + q.h + (q.stem ?? 0))) > 1) q.entry = edge;
      }
      placed.set(p.node.id, q);
      continue;
    }
    const y = c - (p.y + p.h + (p.stem ?? 0));
    placed.set(p.node.id, { ...p, y, side: upSide(p.side), ...(p.toggle === "down" ? { toggle: "up" } : {}) });
  }
  const notes = r.notes.map((x) => {
    const b = inBlock(x.node);
    if (b) return moveBy(x, shift.get(b)!);
    // 备注跟着自己的节点：还挂在节点下面
    const before = r.placed.get(x.node.id);
    const after = placed.get(x.node.id);
    return before && after ? { ...x, y: after.y + (x.y - before.y) } : { ...x, y: flipY(x) };
  });
  const callouts = r.callouts.map((x) => {
    const b = inBlock(x.node);
    return b ? moveBy(x, shift.get(b)!) : { ...x, y: flipY(x) };
  });
  const boxes = r.boxes.map((x) => {
    const b = groupBlock(x.start);
    if (b) return moveBy(x, shift.get(b)!);
    // 原来上面留的是标题那一行、下面是 BOX_PAD；翻过来以后照样标题在上
    const top = BOX_PAD + (x.start.box?.title ? BOX_TITLE_H : 0);
    return { ...x, y: flipY(x) + BOX_PAD - top, side: upSide(x.side) };
  });
  const summaries = r.summaries.map((x) => {
    const b = groupBlock(x.start);
    if (b) {
      const dy = shift.get(b)!;
      return { ...x, inner: moveBy(x.inner, dy), brace: moveBy(x.brace, dy), label: x.label && moveBy(x.label, dy) };
    }
    return { ...x, side: upSide(x.side), inner: { ...x.inner, y: flipY(x.inner) }, brace: { ...x.brace, y: flipY(x.brace) }, label: x.label && { ...x.label, y: flipY(x.label) } };
  });
  const spines = r.spines?.map((sp) => {
    const b = spineBlock(sp);
    return b ? moveSpine(sp, (x) => x, shift.get(b)!) : sp;
  });
  let bounds: Bounds | null = null;
  const add = (q: Bounds | null) => {
    if (!q) return;
    if (!bounds) return void (bounds = { ...q });
    const x = Math.min(bounds.x, q.x);
    const y = Math.min(bounds.y, q.y);
    bounds = { x, y, w: Math.max(bounds.x + bounds.w, q.x + q.w) - x, h: Math.max(bounds.y + bounds.h, q.y + q.h) - y };
  };
  for (const p of placed.values()) add(p);
  for (const q of [...notes, ...callouts, ...boxes]) add(q);
  for (const s of summaries) {
    add(s.brace);
    add(s.label);
  }
  for (const b of blockBounds.keys()) {
    const q = blockBounds.get(b)!;
    add({ ...q, y: q.y + shift.get(b)! });
  }
  return { ...r, placed, notes, callouts, boxes, summaries, ...(spines ? { spines } : {}), bounds: bounds ?? { ...r.bounds, y: flipY(r.bounds) } };
}

/** 鱼骨图：主骨到分支的距离（spine）、小骨最短的长度（rib）。拖拽的占位块也按它算，免得和排版漂移 */
export function fishGaps(o: { gapSibling: number; gapLevel: number }): { spine: number; rib: number } {
  return { spine: o.gapSibling + 8, rib: Math.round(o.gapLevel / 2) };
}

export interface EdgeGeometry {
  parent: Placed;
  child: Placed;
  /** 父节点出线点 */
  x1: number;
  y1: number;
  /** 子节点入线点 */
  x2: number;
  y2: number;
}

export function edgeGeometry(parent: Placed, child: Placed): EdgeGeometry {
  if (child.panel?.frame) return frameEdge(parent, child);
  switch (child.side) {
    case "right":
      return { parent, child, x1: parent.x + parent.w, y1: parent.y + parent.h / 2, x2: child.x, y2: child.y + child.h / 2 };
    case "left":
      return { parent, child, x1: parent.x, y1: parent.y + parent.h / 2, x2: child.x + child.w, y2: child.y + child.h / 2 };
    case "down":
      return { parent, child, x1: parent.x + parent.w / 2, y1: parent.y + parent.h + (parent.stem ?? 0), x2: child.x + child.w / 2, y2: child.y };
    case "tree":
      return {
        parent,
        child,
        x1: parent.x + Math.min(TREE_INDENT / 2, parent.w / 2),
        y1: parent.y + parent.h + (parent.stem ?? 0),
        x2: child.x,
        y2: child.y + child.h / 2,
      };
    case "up":
      // 组织结构图（向上）：子节点的备注挂在它下面，线从备注底下接进来
      return { parent, child, x1: parent.x + parent.w / 2, y1: parent.y, x2: child.x + child.w / 2, y2: child.y + child.h + (child.stem ?? 0) };
    case "tree-up":
      return { parent, child, x1: parent.x + Math.min(TREE_INDENT / 2, parent.w / 2), y1: parent.y, x2: child.x, y2: child.y + child.h / 2 };
    case "rib":
      return ribGeometry(parent, child, child.y + child.h / 2);
  }
}

/**
 * 连到框图的大框：左右接在框边的正中，上下接在框边的中间；树形图的竖干、鱼骨图的小骨从侧面接到标题那么高的地方
 */
function frameEdge(parent: Placed, child: Placed): EdgeGeometry {
  const f = outerBox(child);
  const at = { ...child, x: f.x, y: f.y, w: f.w, h: f.h, panel: undefined };
  const ty = child.y + child.h / 2;
  if (child.side === "rib") return ribGeometry(parent, at, ty);
  const g = edgeGeometry(parent, at);
  return child.side === "tree" || child.side === "tree-up" ? { ...g, y2: ty } : g;
}

/**
 * 鱼骨图的小骨：在高度 y 处从父主题的斜骨横着连到子主题靠近斜骨的那条边。
 * y 是子主题的中线，下划线式的主题传文字底边
 */
export function ribGeometry(parent: Placed, child: Placed, y: number): EdgeGeometry {
  const b = parent.bone;
  if (!b || b.y2 === b.y1) return { parent, child, x1: parent.x, y1: y, x2: child.x, y2: y };
  const bx = b.x1 + ((b.x2 - b.x1) * (y - b.y1)) / (b.y2 - b.y1);
  const x2 = bx >= child.x + child.w / 2 ? child.x + child.w : child.x;
  return { parent, child, x1: bx, y1: y, x2, y2: y };
}

/** 括号图的大括号：离子节点多远、最宽多少 */
const BRACE_GAP = 6;
const BRACE_MAX_W = 36;

/**
 * 括号图：一个父节点和它同一侧子节点之间的大括号，尖对着父节点（y1），开口从第一个子节点的上沿到最后一个的下沿。
 * x1 是父节点的边，x2 是子节点那一列朝父节点的边。父节点离得远（中间隔着上下分支）时，从父节点先连一段到括号尖
 */
export function braceMapPath(x1: number, y1: number, x2: number, top: number, bottom: number): string {
  const dir = x2 >= x1 ? 1 : -1;
  const gap = Math.abs(x2 - x1);
  const pad = Math.min(BRACE_GAP, gap / 5);
  const w = Math.min(BRACE_MAX_W, gap - 2 * pad);
  const open = x2 - dir * pad;
  const tip = open - dir * w;
  const xm = open - (dir * w) / 2;
  // 尖总在两头之间：只有一个矮的子节点，或者标注、外框标题让子节点偏到一边时，把括号撑开一点
  const a = Math.min(top, y1 - 8);
  const b = Math.max(bottom, y1 + 8);
  const q = Math.min(w / 2, (y1 - a) / 2, (b - y1) / 2);
  const stem = Math.abs(tip - x1) > BRACE_GAP + 2 ? `M${r(x1)},${r(y1)} L${r(tip)},${r(y1)} ` : "";
  return `${stem}M${r(open)},${r(a)} Q${r(xm)},${r(a)} ${r(xm)},${r(a + q)} L${r(xm)},${r(y1 - q)} Q${r(xm)},${r(y1)} ${r(tip)},${r(y1)} Q${r(xm)},${r(y1)} ${r(xm)},${r(y1 + q)} L${r(xm)},${r(b - q)} Q${r(xm)},${r(b)} ${r(open)},${r(b)}`;
}

/** 按子节点方向选路径：水平/垂直 S 曲线、圆角折线、树形图的竖干折线 */
/** radius：折线拐角的圆角半径，0 为尖角 */
export function edgePath(e: EdgeGeometry, style: "curve" | "elbow" | "straight", radius = 8): string {
  if (e.child.side === "tree") return treePath(e, radius);
  if (e.child.side === "tree-up") return treeUpPath(e, radius);
  if (e.child.side === "rib") return `M${r(e.x1)},${r(e.y1)} L${r(e.x2)},${r(e.y2)}`;
  if (style === "straight") return `M${r(e.x1)},${r(e.y1)} L${r(e.x2)},${r(e.y2)}`;
  if (e.child.side === "down" || e.child.side === "up") return style === "curve" ? curvePathVertical(e) : elbowPathVertical(e, radius);
  return style === "curve" ? curvePath(e) : elbowPath(e, radius);
}

/** S 形三次贝塞尔：两端水平出入 */
export function curvePath(e: EdgeGeometry): string {
  const dx = (e.x2 - e.x1) * 0.5;
  return `M${r(e.x1)},${r(e.y1)} C${r(e.x1 + dx)},${r(e.y1)} ${r(e.x2 - dx)},${r(e.y2)} ${r(e.x2)},${r(e.y2)}`;
}

export function curvePathVertical(e: EdgeGeometry): string {
  const dy = (e.y2 - e.y1) * 0.5;
  return `M${r(e.x1)},${r(e.y1)} C${r(e.x1)},${r(e.y1 + dy)} ${r(e.x2)},${r(e.y2 - dy)} ${r(e.x2)},${r(e.y2)}`;
}

/** 圆角折线：父节点水平出线到中线，沿中线竖直，再水平进入子节点 */
export function elbowPath(e: EdgeGeometry, radius = 8): string {
  const dir = e.x2 >= e.x1 ? 1 : -1;
  const midX = e.x1 + (e.x2 - e.x1) * 0.5;
  const dy = e.y2 - e.y1;
  if (Math.abs(dy) < 1) return `M${r(e.x1)},${r(e.y1)} L${r(e.x2)},${r(e.y2)}`;
  const rad = Math.min(radius, Math.abs(dy) / 2, Math.abs(e.x2 - e.x1) / 4);
  const sy = dy > 0 ? 1 : -1;
  return [
    `M${r(e.x1)},${r(e.y1)}`,
    `L${r(midX - dir * rad)},${r(e.y1)}`,
    `Q${r(midX)},${r(e.y1)} ${r(midX)},${r(e.y1 + sy * rad)}`,
    `L${r(midX)},${r(e.y2 - sy * rad)}`,
    `Q${r(midX)},${r(e.y2)} ${r(midX + dir * rad)},${r(e.y2)}`,
    `L${r(e.x2)},${r(e.y2)}`,
  ].join(" ");
}

/** 圆角折线（垂直）：父节点向下到中线，沿中线水平，再向下进入子节点 */
export function elbowPathVertical(e: EdgeGeometry, radius = 8): string {
  const dx = e.x2 - e.x1;
  const midY = e.y1 + (e.y2 - e.y1) * 0.5;
  if (Math.abs(dx) < 1) return `M${r(e.x1)},${r(e.y1)} L${r(e.x2)},${r(e.y2)}`;
  const rad = Math.min(radius, Math.abs(dx) / 2, Math.abs(e.y2 - e.y1) / 4);
  const sx = dx > 0 ? 1 : -1;
  // 组织结构图（向上）的线往上走：圆角也要朝上拐，不然先冲过中线再折回来
  const sy = e.y2 >= e.y1 ? 1 : -1;
  return [
    `M${r(e.x1)},${r(e.y1)}`,
    `L${r(e.x1)},${r(midY - sy * rad)}`,
    `Q${r(e.x1)},${r(midY)} ${r(e.x1 + sx * rad)},${r(midY)}`,
    `L${r(e.x2 - sx * rad)},${r(midY)}`,
    `Q${r(e.x2)},${r(midY)} ${r(e.x2)},${r(midY + sy * rad)}`,
    `L${r(e.x2)},${r(e.y2)}`,
  ].join(" ");
}

/** 树形图：从父节点下方的竖干向下，到子节点的高度后转向右进入 */
export function treePath(e: EdgeGeometry, radius = 8): string {
  const rad = Math.min(radius, Math.max(0, e.y2 - e.y1) / 2, Math.max(0, e.x2 - e.x1) / 2);
  return [`M${r(e.x1)},${r(e.y1)}`, `L${r(e.x1)},${r(e.y2 - rad)}`, `Q${r(e.x1)},${r(e.y2)} ${r(e.x1 + rad)},${r(e.y2)}`, `L${r(e.x2)},${r(e.y2)}`].join(" ");
}

/** 时间轴里朝上长的分支：竖干从主主题顶边往上，到子节点的高度后转向右进入 */
export function treeUpPath(e: EdgeGeometry, radius = 8): string {
  const rad = Math.min(radius, Math.max(0, e.y1 - e.y2) / 2, Math.max(0, e.x2 - e.x1) / 2);
  return [`M${r(e.x1)},${r(e.y1)}`, `L${r(e.x1)},${r(e.y2 + rad)}`, `Q${r(e.x1)},${r(e.y2)} ${r(e.x1 + rad)},${r(e.y2)}`, `L${r(e.x2)},${r(e.y2)}`].join(" ");
}

function r(n: number): string {
  return String(Math.round(n * 100) / 100);
}

// ---------- 关联线 ----------

export interface Pt {
  x: number;
  y: number;
}

export interface RelGeometry {
  /** 线：从起点节点边上出发、到终点节点边上（箭头尖前面一点）结束；一个控制点时是二次曲线，两个时三次 */
  d: string;
  /** 线的两头（节点边外一点；终点是箭头尖） */
  s: Pt;
  e: Pt;
  /** 两个控制点手柄的位置；一个控制点的线给的是画出同一条线的三次曲线控制点（拖手柄时从这里接着拖） */
  h1: Pt;
  h2: Pt;
  /** 箭头：填色的三角形 */
  arrow: string;
  /** 弧顶：曲线 t=0.5 处，线上的文字和拖弯曲的手柄都在这里 */
  top: Pt;
  /** 弧顶相对两个节点中心连线中点的偏移（就是存进 c= 的值） */
  c: Pt;
  /** 直角折线的拖动轴：x 表示横—竖—横（左右拖中间竖段），y 表示竖—横—竖（上下拖中间横段） */
  elbowAxis?: "x" | "y";
}

const REL_GAP = 4;
const ARROW_LEN = 9;
const ARROW_HALF = 4.5;

/** 默认的弯法：往连线的一侧鼓出去，鼓出量是距离的四分之一（最多 80），朝上鼓 */
export function defaultRelOffset(a: Pt, b: Pt): Pt {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return { x: 0, y: -60 };
  let nx = -dy / len;
  let ny = dx / len;
  if (ny > 0 || (ny === 0 && nx > 0)) {
    nx = -nx;
    ny = -ny;
  }
  const amount = Math.min(80, len * 0.25);
  return { x: nx * amount, y: ny * amount };
}

/** 从矩形中心（或矩形里的 from）朝 toward 方向的射线和矩形边（外扩 REL_GAP）的交点 */
function rectExit(r: { x: number; y: number; w: number; h: number }, toward: Pt, from?: Pt): Pt {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  if (from && (from.x !== cx || from.y !== cy)) {
    const ux = toward.x - from.x;
    const uy = toward.y - from.y;
    const kx = Math.abs(ux) < 1e-6 ? Infinity : ((ux > 0 ? r.x + r.w + REL_GAP : r.x - REL_GAP) - from.x) / ux;
    const ky = Math.abs(uy) < 1e-6 ? Infinity : ((uy > 0 ? r.y + r.h + REL_GAP : r.y - REL_GAP) - from.y) / uy;
    const k = Math.min(kx, ky);
    return Number.isFinite(k) ? { x: from.x + ux * k, y: from.y + uy * k } : { x: from.x, y: r.y - REL_GAP };
  }
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return { x: cx, y: cy - r.h / 2 - REL_GAP };
  const hw = r.w / 2 + REL_GAP;
  const hh = r.h / 2 + REL_GAP;
  const s = Math.min(Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-6 ? hh / Math.abs(dy) : Infinity);
  return { x: cx + dx * s, y: cy + dy * s };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** 关联线的一头是外框（GitHub #93）：框往往又大又贴得近，不能像节点那样从中心出发 */
export interface RelBoxEnds {
  a?: boolean;
  b?: boolean;
}

type RelRect = { x: number; y: number; w: number; h: number };

const BOX_INSET = 24;
/** 两头离得比这近（外框上下排着只隔十几像素）：直接连看不清，从旁边绕 */
const REL_TIGHT = 40;

/** 从 a 的哪一边朝向 b：隔得更开的那个方向；两个矩形叠着返回 null */
function facing(a: RelRect, b: RelRect): { axis: "x" | "y"; sign: 1 | -1; gap: number } | null {
  const gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
  const gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  if (gx <= 0 && gy <= 0) return null;
  return gx >= gy ? { axis: "x", sign: b.x > a.x ? 1 : -1, gap: gx } : { axis: "y", sign: b.y > a.y ? 1 : -1, gap: gy };
}

const centerOf = (r: RelRect): Pt => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/**
 * 关联线两头各从哪个点算起（c=、c1=、c2= 的偏移也相对它）：节点是中心；外框是朝着对方那条边的中点、往里收一点，
 * 这样框多大线都从那条边出来，框跟着内容长大时拖过的弯度也不会落进框里
 */
export function relOrigins(a: RelRect, b: RelRect, ends?: RelBoxEnds): [Pt, Pt] {
  const of = (r: RelRect, o: RelRect, box?: boolean): Pt => {
    const c = centerOf(r);
    const f = box ? facing(r, o) : null;
    if (!f) return c;
    if (f.axis === "x") return { x: c.x + f.sign * (r.w / 2 - Math.min(BOX_INSET, r.w / 2)), y: c.y };
    return { x: c.x, y: c.y + f.sign * (r.h / 2 - Math.min(BOX_INSET, r.h / 2)) };
  };
  return [of(a, b, ends?.a), of(b, a, ends?.b)];
}

/**
 * 连着外框的默认弯法：弧顶总在两头中间那条缝里，只往旁边鼓，线不会擦进框里。
 * 缝太窄（外框上下挨着只隔十几像素）时直接连看不清：上下挨着从右边绕，左右挨着从下面绕。两头叠着返回 null，照节点的弯法
 */
function boxRelOffset(a: RelRect, b: RelRect, ca: Pt, cb: Pt): Pt | null {
  const f = facing(a, b);
  if (!f) return null;
  const bow = f.gap < REL_TIGHT ? null : Math.min(80, Math.hypot(cb.x - ca.x, cb.y - ca.y) * 0.25);
  const mx = (ca.x + cb.x) / 2;
  const my = (ca.y + cb.y) / 2;
  if (f.axis === "y") return { x: bow !== null ? -bow : Math.max(a.x + a.w, b.x + b.w) + REL_TIGHT - mx, y: (f.sign > 0 ? a.y + a.h + b.y : b.y + b.h + a.y) / 2 - my };
  return { x: (f.sign > 0 ? a.x + a.w + b.x : b.x + b.w + a.x) / 2 - mx, y: bow !== null ? -bow : Math.max(a.y + a.h, b.y + b.h) + REL_TIGHT - my };
}

/**
 * 两个节点之间的关联线。c 是弧顶相对两中心连线中点的偏移，没有就用默认弯法。
 * 两端从节点中心朝弧顶的方向出发，落在节点边框外一点；二次曲线的控制点取成让 t=0.5 正好经过弧顶
 */
export function relGeometry(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  c?: Pt,
  cubic?: { c1: Pt; c2: Pt },
  shape: RelShape = "curve",
  /** 箭头（#70）：终点、两端、无 */
  arrows: RelArrow = "end",
  /** 哪一头是外框：从朝着对方的那条边出来，见 relOrigins */
  ends?: RelBoxEnds,
): RelGeometry {
  const [ca, cb] = relOrigins(a, b, ends);
  if (shape === "straight") return straightRel(a, b, ca, cb, arrows);
  // 折线拖出来的偏移总有一个方向是 0；两个方向都有的是以前画曲线时留下的弧度，折线不用它
  if (shape === "elbow") return elbowRel(a, b, ca, cb, arrows, c && (c.x === 0 || c.y === 0) ? c : undefined);
  if (cubic) return cubicRel(a, b, ca, cb, cubic.c1, cubic.c2, arrows);
  const off = c ?? (ends?.a || ends?.b ? boxRelOffset(a, b, ca, cb) : null) ?? defaultRelOffset(ca, cb);
  const top = { x: (ca.x + cb.x) / 2 + off.x, y: (ca.y + cb.y) / 2 + off.y };
  const s = rectExit(a, top, ca);
  const e = rectExit(b, top, cb);
  const q = { x: 2 * top.x - (s.x + e.x) / 2, y: 2 * top.y - (s.y + e.y) / 2 };
  // 箭头方向：曲线在终点的切线（终点 - 控制点）
  let ux = e.x - q.x;
  let uy = e.y - q.y;
  let ul = Math.hypot(ux, uy);
  if (ul < 1e-6) {
    ux = e.x - s.x;
    uy = e.y - s.y;
    ul = Math.hypot(ux, uy) || 1;
  }
  ux /= ul;
  uy /= ul;
  // 线停在箭头底边上，不从尖上戳出去；起点那头的方向是曲线在起点的切线（起点 - 控制点）
  const { arrow, from, to } = tips(s, unit(s, q, e), e, { x: ux, y: uy }, arrows);
  const d = `M${r2(from.x)},${r2(from.y)} Q${r2(q.x)},${r2(q.y)} ${r2(to.x)},${r2(to.y)}`;
  // 同一条线的三次曲线控制点（二次升三次：各取到控制点的 2/3）
  const h1 = { x: s.x + ((q.x - s.x) * 2) / 3, y: s.y + ((q.y - s.y) * 2) / 3 };
  const h2 = { x: e.x + ((q.x - e.x) * 2) / 3, y: e.y + ((q.y - e.y) * 2) / 3 };
  return { d, arrow, top, c: off, s, e, h1, h2 };
}

/** 让曲线的弧顶正好经过 p：换算成 relGeometry 的 c（相对两个节点中心连线中点的偏移） */
export function relOffset(a: RelRect, b: RelRect, p: Pt, ends?: RelBoxEnds): Pt {
  const [ca, cb] = relOrigins(a, b, ends);
  return { x: p.x - (ca.x + cb.x) / 2, y: p.y - (ca.y + cb.y) / 2 };
}

/** 直线（#53）：两头从节点中心朝对方出发，文字在中点；没有弯曲，手柄不用 */
function straightRel(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, ca: Pt, cb: Pt, arrows: RelArrow): RelGeometry {
  const s = rectExit(a, cb, ca);
  const e = rectExit(b, ca, cb);
  const l = Math.hypot(e.x - s.x, e.y - s.y) || 1;
  const ux = (e.x - s.x) / l;
  const uy = (e.y - s.y) / l;
  const { arrow, from, to } = tips(s, { x: -ux, y: -uy }, e, { x: ux, y: uy }, arrows);
  const top = { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 };
  const d = `M${r2(from.x)},${r2(from.y)} L${r2(to.x)},${r2(to.y)}`;
  return { d, arrow, top, c: { x: top.x - (ca.x + cb.x) / 2, y: top.y - (ca.y + cb.y) / 2 }, s, e, h1: s, h2: e };
}

/**
 * 直角折线（#53）：左右离得远就从侧边出发「横—竖—横」，上下离得远（或左右叠在一起）就从上下边出发「竖—横—竖」，
 * 文字在中间那一段的中点。传入 c 时按主轴偏移自定义中间折段位置；拖到起点或终点外侧（且另一侧不穿框）时自动从外侧绕回
 */
function elbowRel(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, ca: Pt, cb: Pt, arrows: RelArrow, c?: Pt): RelGeometry {
  const dx = cb.x - ca.x;
  const dy = cb.y - ca.y;
  const sx = Math.sign(dx) || 1;
  const sy = Math.sign(dy) || 1;
  // 横着走得通：两个框左右不重叠
  const apartX = sx > 0 ? b.x - (a.x + a.w) > 2 * REL_GAP : a.x - (b.x + b.w) > 2 * REL_GAP;
  const apartY = sy > 0 ? b.y - (a.y + a.h) > 2 * REL_GAP : a.y - (b.y + b.h) > 2 * REL_GAP;
  const horiz = apartX && (Math.abs(dx) >= Math.abs(dy) || !apartY);
  const a0 = horiz ? a.x : a.y;
  const a1 = horiz ? a.x + a.w : a.y + a.h;
  const aMid = (a0 + a1) / 2;
  const aSec = horiz ? a.y + a.h / 2 : a.x + a.w / 2;
  const b0 = horiz ? b.x : b.y;
  const b1 = horiz ? b.x + b.w : b.y + b.h;
  const bMid = (b0 + b1) / 2;
  const bSec = horiz ? b.y + b.h / 2 : b.x + b.w / 2;
  const sign = horiz ? sx : sy;
  const apart = horiz ? apartX : apartY;
  const sNear = sign > 0 ? a1 + REL_GAP : a0 - REL_GAP;
  const sFar = sign > 0 ? a0 - REL_GAP : a1 + REL_GAP;
  const eNear = sign > 0 ? b0 - REL_GAP : b1 + REL_GAP;
  const eFar = sign > 0 ? b1 + REL_GAP : b0 - REL_GAP;
  const m0 = (sNear + eNear) / 2;
  const off = c ? (horiz ? c.x : c.y) : 0;
  const hasOff = !!c && off !== 0;
  const rawM = m0 + off;
  const aClear = horiz ? (bSec < a.y - REL_GAP || bSec > a.y + a.h + REL_GAP) : (bSec < a.x - REL_GAP || bSec > a.x + a.w + REL_GAP);
  const bClear = horiz ? (aSec < b.y - REL_GAP || aSec > b.y + b.h + REL_GAP) : (aSec < b.x - REL_GAP || aSec > b.x + b.w + REL_GAP);
  const padS = arrows === "both" ? ARROW_LEN : 0;
  const padE = arrows !== "none" ? ARROW_LEN : 0;
  const pastA = sign > 0 ? rawM < aMid : rawM > aMid;
  const pastB = sign > 0 ? rawM > bMid : rawM < bMid;
  let dirS: number;
  let dirE: number;
  let sMain: number;
  let eMain: number;
  let m: number;
  if (hasOff && apart && pastA && aClear) {
    dirS = -sign;
    dirE = sign;
    sMain = sFar;
    eMain = eNear;
    const bound = sFar - sign * ARROW_LEN;
    m = sign > 0 ? Math.min(rawM, bound) : Math.max(rawM, bound);
  } else if (hasOff && apart && pastB && bClear) {
    dirS = sign;
    dirE = -sign;
    sMain = sNear;
    eMain = eFar;
    const bound = eFar + sign * ARROW_LEN;
    m = sign > 0 ? Math.max(rawM, bound) : Math.min(rawM, bound);
  } else {
    dirS = sign;
    dirE = sign;
    sMain = sNear;
    eMain = eNear;
    if (!hasOff) {
      m = m0;
    } else {
      const lo = sign > 0 ? sNear + padS : eNear + padE;
      const hi = sign > 0 ? eNear - padE : sNear - padS;
      m = lo <= hi ? Math.max(lo, Math.min(hi, rawM)) : m0;
    }
  }
  if (horiz) {
    const s: Pt = { x: sMain, y: aSec };
    const e: Pt = { x: eMain, y: bSec };
    const { arrow, from, to } = tips(s, { x: -dirS, y: 0 }, e, { x: dirE, y: 0 }, arrows);
    const d = `M${r2(from.x)},${r2(from.y)} H${r2(m)} V${r2(e.y)} H${r2(to.x)}`;
    const top: Pt = { x: m, y: (s.y + e.y) / 2 };
    return { d, arrow, top, c: { x: m - m0, y: 0 }, s, e, h1: s, h2: e, elbowAxis: "x" };
  }
  const s: Pt = { x: aSec, y: sMain };
  const e: Pt = { x: bSec, y: eMain };
  const { arrow, from, to } = tips(s, { x: 0, y: -dirS }, e, { x: 0, y: dirE }, arrows);
  const d = `M${r2(from.x)},${r2(from.y)} V${r2(m)} H${r2(e.x)} V${r2(to.y)}`;
  const top: Pt = { x: (s.x + e.x) / 2, y: m };
  return { d, arrow, top, c: { x: 0, y: m - m0 }, s, e, h1: s, h2: e, elbowAxis: "y" };
}

/** p 指向 from 的单位向量（p 和 from 重合时退到 alt） */
function unit(from: Pt, p: Pt, alt: Pt): Pt {
  let x = from.x - p.x;
  let y = from.y - p.y;
  if (Math.hypot(x, y) < 1e-6) {
    x = from.x - alt.x;
    y = from.y - alt.y;
  }
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
}

/**
 * 两头的箭头（#70）：us、ue 是线在起点、终点朝外的方向。有箭头的一头线停在箭头底边上，没有的一头画到节点边上。
 * 返回箭头的路径（两端时两个三角）和线实际的起点、终点
 */
function tips(s: Pt, us: Pt, e: Pt, ue: Pt, arrows: RelArrow): { arrow: string; from: Pt; to: Pt } {
  let arrow = "";
  let from = s;
  let to = e;
  if (arrows !== "none") {
    const a = arrowAt(e, ue.x, ue.y);
    arrow = a.arrow;
    to = a.end;
  }
  if (arrows === "both") {
    const a = arrowAt(s, us.x, us.y);
    arrow += ` ${a.arrow}`;
    from = a.end;
  }
  return { arrow, from, to };
}

/** 箭头：尖在 e，方向是 u（单位向量）；线停在箭头底边上 */
function arrowAt(e: Pt, ux: number, uy: number): { arrow: string; end: Pt } {
  const base = { x: e.x - ux * ARROW_LEN, y: e.y - uy * ARROW_LEN };
  const end = { x: e.x - ux * (ARROW_LEN - 1), y: e.y - uy * (ARROW_LEN - 1) };
  const arrow = `M${r2(e.x)},${r2(e.y)} L${r2(base.x - uy * ARROW_HALF)},${r2(base.y + ux * ARROW_HALF)} L${r2(base.x + uy * ARROW_HALF)},${r2(base.y - ux * ARROW_HALF)} Z`;
  return { arrow, end };
}

/**
 * 两个控制点的关联线（#28）：控制点各自相对起点、终点节点中心；两头从节点中心朝各自的控制点出发。
 * 文字在曲线 t=0.5 处，不会挡住靠近两头的手柄
 */
function cubicRel(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, ca: Pt, cb: Pt, c1: Pt, c2: Pt, arrows: RelArrow): RelGeometry {
  const h1 = { x: ca.x + c1.x, y: ca.y + c1.y };
  const h2 = { x: cb.x + c2.x, y: cb.y + c2.y };
  const s = rectExit(a, h1, ca);
  const e = rectExit(b, h2, cb);
  // 箭头方向：曲线在终点的切线（终点 - 第二个控制点）；控制点和终点重合时退到第一个控制点、起点
  let ux = e.x - h2.x;
  let uy = e.y - h2.y;
  if (Math.hypot(ux, uy) < 1e-6) {
    ux = e.x - h1.x;
    uy = e.y - h1.y;
  }
  if (Math.hypot(ux, uy) < 1e-6) {
    ux = e.x - s.x;
    uy = e.y - s.y;
  }
  const ul = Math.hypot(ux, uy) || 1;
  ux /= ul;
  uy /= ul;
  const us = unit(s, h1, Math.hypot(s.x - h2.x, s.y - h2.y) > 1e-6 ? h2 : e);
  const { arrow, from, to } = tips(s, us, e, { x: ux, y: uy }, arrows);
  const d = `M${r2(from.x)},${r2(from.y)} C${r2(h1.x)},${r2(h1.y)} ${r2(h2.x)},${r2(h2.y)} ${r2(to.x)},${r2(to.y)}`;
  const top = { x: (s.x + 3 * h1.x + 3 * h2.x + e.x) / 8, y: (s.y + 3 * h1.y + 3 * h2.y + e.y) / 8 };
  const c = { x: top.x - (ca.x + cb.x) / 2, y: top.y - (ca.y + cb.y) / 2 };
  return { d, arrow, top, c, s, e, h1, h2 };
}
