/**
 * 跨级概要：一个括号括住两个节点之间的一整段，两头可以在不同的分支、不同的层级。
 * 起点节点上写 %%summary-to=s1 "文字"%%，终点节点上写 %%id=s1%%（和关联线共用 id）。
 *
 * 括住的范围：两头各自连同分支，加上夹在中间的所有内容（图上看到的就是括住的）。
 * 括号画在这一段里最外侧的内容外面；文字比这一段高、伸出共同上级的分支时，排版时把共同上级上下让开（pads）。
 * 只支持逻辑图、思维导图、组织结构图、树形图这几种「一列（一排）堆叠」的排法；鱼骨图、时间轴先不做
 */
import type { Bounds, LayoutResult, Size, Structure } from "./layout";
import { outerBox } from "./layout-panels";
import { isSummaryTopic, ownLayout, walkAll, walkMap, type MindNode } from "./model";

export const XSUM_GAP = 10;
export const XSUM_BRACE_W = 12;
export const XSUM_LABEL_GAP = 6;

export type CrossSide = "right" | "left" | "down";

export interface PlacedCross {
  /** 写着 summary-to 的节点 */
  start: MindNode;
  /** id= 那一头 */
  end: MindNode;
  side: CrossSide;
  brace: Bounds;
  label: Bounds;
  /** 括号两头在图上对应的节点：a 是括号开头（上 / 左）那一头 */
  a: MindNode;
  b: MindNode;
  /**
   * 括号两个尖头引虚线回到边界节点：括住的内容里最靠前 / 最靠后的那一个，它朝括号那条边的位置
   * （右边是 x，左边是 x，朝下是 y）。括号离它很远时，看虚线就知道括到哪个为止
   */
  guides: [number, number];
}

/** 整张图里 id= → 节点（含隐藏的、概要主题里的）；重复的取第一个，和关联线一样 */
export function anchorMap(root: MindNode): Map<string, MindNode> {
  const m = new Map<string, MindNode>();
  walkAll(root, (n) => {
    if (n.anchor && !m.has(n.anchor)) m.set(n.anchor, n);
  });
  return m;
}

function ancestors(n: MindNode): MindNode[] {
  const out: MindNode[] = [];
  for (let p = n.parent; p; p = p.parent) out.push(p);
  return out;
}

/** 两个节点最近的共同上级（不是它们自己）：一头是另一头的上级时，取它的上级 */
export function crossLca(a: MindNode, b: MindNode): MindNode | null {
  const up = new Set(ancestors(a));
  up.add(a);
  let c: MindNode | null = b;
  while (c && !up.has(c)) c = c.parent;
  if (!c) return null;
  return c === a || c === b ? c.parent : c;
}

/** n 在 lca 下面的那个子节点（路径上的第一步） */
function stepUnder(lca: MindNode, n: MindNode): MindNode | null {
  let c: MindNode | null = n;
  while (c && c.parent !== lca) c = c.parent;
  return c;
}

/** 决定 lca 这一层子节点怎么排的结构（分支自己设的、自由主题的、或整张图的） */
export function ownerStructure(n: MindNode, mapStructure: Structure): { owner: MindNode; structure: string } {
  for (let c: MindNode | null = n; c; c = c.parent) {
    const own = ownLayout(c);
    if (own) return { owner: c, structure: own };
    if (!c.parent) return { owner: c, structure: mapStructure };
    // 自由主题跟着整张图：组织结构图、树形图照用，其余都按逻辑图排（见 layout.ts 的 addFloats）
    if (c.float && !c.parent.parent) return { owner: c, structure: mapStructure === "org-down" || mapStructure === "tree-right" || mapStructure === "logic-left" || mapStructure === "brace-right" || mapStructure === "brace-left" || mapStructure === "panels" ? mapStructure : "logic-right" };
  }
  return { owner: n, structure: mapStructure };
}

/** n 在框图里面（框图的根不算）：里面设的别的结构不生效，所以只要有一个上级是框图就算 */
function insidePanels(n: MindNode, mapStructure: Structure): boolean {
  for (let c = n.parent; c; c = c.parent) {
    const own = ownLayout(c);
    if (own === "panels") return true;
    if (!own && (!c.parent || (c.float && !c.parent.parent))) return mapStructure === "panels";
    if (c.float && !c.parent?.parent) return false;
  }
  return false;
}

const STACKED = new Set(["logic-right", "logic-left", "brace-right", "brace-left", "mindmap", "org-down", "tree-right"]);

export type CrossProblem = "same" | "root" | "topic" | "float" | "structure";

/** 这两个节点能不能做成一个跨级概要；能就返回 null */
export function crossProblem(a: MindNode, b: MindNode, mapStructure: Structure): CrossProblem | null {
  if (a === b) return "same";
  if (!a.parent || !b.parent) return "root";
  for (const n of [a, b]) for (let c: MindNode | null = n; c; c = c.parent) if (isSummaryTopic(c)) return "topic";
  const lca = crossLca(a, b);
  if (!lca) return "root";
  // 一头在自由主题里、一头不在（或在另一个自由主题里）：两块各排各的，括不到一起
  if (!lca.parent) {
    const sa = stepUnder(lca, a);
    const sb = stepUnder(lca, b);
    if (sa?.float || sb?.float) return "float";
  }
  // 框图里不画概要
  if (insidePanels(a, mapStructure) || insidePanels(b, mapStructure)) return "structure";
  const { owner, structure } = ownerStructure(lca, mapStructure);
  if (owner === lca) return STACKED.has(structure) ? null : "structure";
  // 鱼骨图主骨上的那一层（鱼刺沿着骨头排）也不行；再往下就是普通的逻辑图排法
  if (structure === "fishbone" || structure.startsWith("fishbone")) return lca.parent === owner ? "structure" : null;
  return null;
}

/** 图上按从上到下（从左到右）的顺序：a 在前，用来决定起点 / 终点手柄放在哪头 */
const sideOf = (s: string | undefined): CrossSide | null => (s === "right" || s === "tree" ? "right" : s === "left" ? "left" : s === "down" ? "down" : null);

/**
 * 把图里的跨级概要放好。pads：共同上级要在堆叠方向上让开多少（文字比这一段高、伸出它的分支时），
 * 给第二遍排版用；已经让过的（opts 里带了 pads）照样算，结果会是 0 或更小
 */
export function placeCrosses(
  r: LayoutResult,
  root: MindNode,
  measure: (start: MindNode) => Size,
  mapStructure: Structure,
): { list: PlacedCross[]; pads: Map<string, number> } {
  const list: PlacedCross[] = [];
  const pads = new Map<string, number>();
  const starts: MindNode[] = [];
  walkMap(root, (n) => {
    if (n.xsummary) starts.push(n);
  });
  if (!starts.length) return { list, pads };
  const anchors = anchorMap(root);
  // 每个节点自己占的东西：节点框、标注、备注，以及以它开头的外框、概要
  const own = new Map<string, Bounds[]>();
  const put = (id: string, b: Bounds | null) => {
    if (!b) return;
    const arr = own.get(id);
    if (arr) arr.push(b);
    else own.set(id, [b]);
  };
  for (const p of r.placed.values()) put(p.node.id, outerBox(p));
  for (const c of r.callouts) put(c.node.id, c);
  for (const c of r.notes) put(c.node.id, c);
  // 自由主题外框不属于哪个分支
  for (const b of r.boxes) if (!b.frame) put(b.start.id, b);
  for (const s of r.summaries) {
    put(s.start.id, s.brace);
    put(s.start.id, s.label);
  }
  /** n 的分支（含它自己）占的所有东西 */
  const items = (n: MindNode): Bounds[] => {
    const out: Bounds[] = [];
    walkMap(n, (m) => {
      for (const b of own.get(m.id) ?? []) out.push(b);
    });
    return out;
  };
  const unionOf = (bs: Bounds[]): Bounds | null => {
    if (!bs.length) return null;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const b of bs) {
      x1 = Math.min(x1, b.x);
      y1 = Math.min(y1, b.y);
      x2 = Math.max(x2, b.x + b.w);
      y2 = Math.max(y2, b.y + b.h);
    }
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  };
  /** 折叠起来看不见的一头：换成最近的看得见的上级 */
  const visible = (n: MindNode): MindNode | null => {
    for (let c: MindNode | null = n; c; c = c.parent) if (r.placed.has(c.id)) return c;
    return null;
  };
  for (const start of starts) {
    const end = anchors.get(start.xsummary!.to);
    if (!end || crossProblem(start, end, mapStructure)) continue;
    const lca = crossLca(start, end)!;
    const lcaUp = new Set([lca, ...ancestors(lca)]);
    // 看得见的一头；缩到共同上级（或更上面）就算看不见
    const ends: MindNode[] = [];
    for (const e of [start, end]) {
      const v = visible(e);
      if (v && !lcaUp.has(v) && !ends.includes(v)) ends.push(v);
    }
    if (!ends.length) continue;
    const sides = ends.map((e) => sideOf(r.placed.get(e.id)!.side));
    const side = sides[0];
    if (!side || sides.some((s) => s !== side)) continue;
    const horiz = side === "down";
    const blocks = ends.map((e) => unionOf(items(e))!);
    const lo = (b: Bounds) => (horiz ? b.x : b.y);
    const hi = (b: Bounds) => (horiz ? b.x + b.w : b.y + b.h);
    /** 朝括号那条边：越大越靠近括号（左边的取反） */
    const near = (b: Bounds) => (side === "right" ? b.x + b.w : side === "left" ? -b.x : b.y + b.h);
    const endItems = ends.flatMap(items);
    const bandLo = Math.min(...blocks.map(lo));
    const bandHi = Math.max(...blocks.map(hi));
    const ordered = ends.length === 2 && lo(blocks[1]) < lo(blocks[0]) ? [ends[1], ends[0]] : ends;
    const ls = measure(start);
    const mid = (bandLo + bandHi) / 2;
    const half = (horiz ? ls.w : ls.h) / 2;
    const spanLo = Math.min(bandLo, mid - half);
    const spanHi = Math.max(bandHi, mid + half);
    // 共同上级分支里，和括号、文字在堆叠方向上有重叠的内容；括号放在它们最外侧
    const pool: Bounds[] = [];
    walkMap(lca, (m) => {
      if (m === lca) return;
      for (const b of own.get(m.id) ?? []) pool.push(b);
    });
    const hit = pool.filter((b) => lo(b) < spanHi && spanLo < hi(b));
    const lcaBlock = unionOf([...pool, ...(own.get(lca.id) ?? [])]);
    let brace: Bounds;
    let label: Bounds;
    if (side === "right") {
      const edge = Math.max(...hit.map((b) => b.x + b.w), ...blocks.map((b) => b.x + b.w));
      brace = { x: edge + XSUM_GAP, y: bandLo, w: XSUM_BRACE_W, h: bandHi - bandLo };
      label = { x: brace.x + XSUM_BRACE_W + XSUM_LABEL_GAP, y: mid - ls.h / 2, w: ls.w, h: ls.h };
    } else if (side === "left") {
      const edge = Math.min(...hit.map((b) => b.x), ...blocks.map((b) => b.x));
      brace = { x: edge - XSUM_GAP - XSUM_BRACE_W, y: bandLo, w: XSUM_BRACE_W, h: bandHi - bandLo };
      label = { x: brace.x - XSUM_LABEL_GAP - ls.w, y: mid - ls.h / 2, w: ls.w, h: ls.h };
    } else {
      const edge = Math.max(...hit.map((b) => b.y + b.h), ...blocks.map((b) => b.y + b.h));
      brace = { x: bandLo, y: edge + XSUM_GAP, w: bandHi - bandLo, h: XSUM_BRACE_W };
      label = { x: mid - ls.w / 2, y: brace.y + XSUM_BRACE_W + XSUM_LABEL_GAP, w: ls.w, h: ls.h };
    }
    // 两头的边界节点：最靠前（后）的里面离括号最近的那个
    const edgeAt = (pick: (b: Bounds) => number, best: number): number => {
      let v = -Infinity;
      for (const b of endItems) if (Math.abs(pick(b) - best) < 0.5) v = Math.max(v, near(b));
      return side === "left" ? -v : v;
    };
    const guides: [number, number] = [edgeAt(lo, bandLo), edgeAt(hi, bandHi)];
    list.push({ start, end, side, brace, label, a: ordered[0], b: ordered[ordered.length - 1], guides });
    // 文字伸出了共同上级的分支：下次排版让共同上级在堆叠方向上前后各让出这么多
    if (lcaBlock && lca.parent) {
      const over = Math.max(0, lo(lcaBlock) - spanLo, spanHi - hi(lcaBlock));
      if (over > 0.5) pads.set(lca.id, Math.max(pads.get(lca.id) ?? 0, Math.ceil(over)));
    }
  }
  return { list, pads };
}

/**
 * 括号括住的节点（图上看得见的）：从前面那头起、到后面那头的分支为止，按图上的顺序；
 * 后面那头的上级（只是路过、不在括号里）不算。用来悬停 / 选中时把它们标出来
 */
export function crossCovered(a: MindNode, b: MindNode): MindNode[] {
  const lca = crossLca(a, b);
  if (!lca) return [];
  const out: MindNode[] = [];
  let first: MindNode | null = null;
  let done = false;
  const visit = (n: MindNode, inFirst: boolean): void => {
    if (done) return;
    let inside = inFirst;
    if (!first && (n === a || n === b)) {
      first = n;
      inside = true;
    }
    const other = first === a ? b : a;
    if (first && (inside || !isAncestor(n, other))) out.push(n);
    if (!n.folded) for (const c of n.children) visit(c, inside);
    // 括到后面那头的分支为止；一头在另一头的分支里时，括到外面那头的分支为止
    if (first && n === (isAncestor(first, other) ? first : other)) done = true;
  };
  for (const c of lca.children) visit(c, false);
  return out;
}

function isAncestor(n: MindNode, of: MindNode): boolean {
  for (let p = of.parent; p; p = p.parent) if (p === n) return true;
  return false;
}
