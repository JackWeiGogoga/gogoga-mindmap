/** 框图里方向键往哪走、拖动落在哪：纯几何，不碰 DOM。排版见 layout-panels.ts */

import type { Bounds, Placed } from "./layout";
import { outerBox, panelFrame, PANEL_HEAD_GAP, PANEL_PAD } from "./layout-panels";
import { type MindNode, visibleChildren } from "./model";

type PlacedMap = ReadonlyMap<string, Placed>;

/** 框里排着的子项，按笔记里的顺序 */
function itemsOf(placed: PlacedMap, p: Placed): Placed[] {
  if (!p.panel?.frame) return [];
  return visibleChildren(p.node)
    .map((c) => placed.get(c.id))
    .filter((q): q is Placed => !!q && q.panel?.root === p.panel!.root && q.panel.col !== undefined);
}

// ---------- 方向键 ----------

/**
 * 方向键走到哪：同一列里上下走，走到头就从外面那层的框接着走；左右到旁边一列高度最接近的那一项；
 * 往里走先到框的标题，往左、往上没有别的了就回到所在框的标题。返回 null 是走出了这张框图
 */
export function panelStep(placed: PlacedMap, node: MindNode, key: string): MindNode | null {
  const from = placed.get(node.id);
  if (!from?.panel) return null;
  const parentOf = (p: Placed) => (p.panel!.col === undefined || !p.node.parent ? undefined : placed.get(p.node.parent.id));
  const items = itemsOf(placed, from);
  const cx = from.x + from.w / 2;
  const cy = from.y + from.h / 2;
  const inCol = (p: Placed, col: number) => itemsOf(placed, p).filter((q) => q.panel!.col === col);
  const colCount = (p: Placed) => itemsOf(placed, p).reduce((n, q) => Math.max(n, q.panel!.col! + 1), 0);
  /** 一段 [lo, lo + len] 离 at 多远，在里面是 0 */
  const off = (at: number, lo: number, len: number) => Math.max(lo - at, at - lo - len, 0);
  const closest = (list: Placed[], d: (q: Placed) => number) => list.reduce((a, b) => (d(b) < d(a) ? b : a));

  if (key === "ArrowDown") {
    if (items.length) return items[0].node;
    for (let cur = from, up = parentOf(cur); up; cur = up, up = parentOf(cur)) {
      const col = inCol(up, cur.panel!.col!);
      const next = col[col.indexOf(cur) + 1];
      if (next) return next.node;
    }
    return null;
  }
  const up = parentOf(from);
  if (key === "ArrowUp") {
    if (!up) return null;
    const col = inCol(up, from.panel.col!);
    let q = col[col.indexOf(from) - 1];
    if (!q) return up.node;
    // 上面是一个框：到它最底下、左右最接近的那一项
    for (let list = itemsOf(placed, q); list.length; list = itemsOf(placed, q)) {
      const lasts = Array.from({ length: colCount(q) }, (_, i) => inCol(q, i).pop()!);
      q = closest(lasts, (r) => off(cx, outerBox(r).x, outerBox(r).w));
    }
    return q.node;
  }
  const dir = key === "ArrowRight" ? 1 : -1;
  for (let cur = from, p = up; p; cur = p, p = parentOf(cur)) {
    const col = inCol(p, cur.panel!.col! + dir);
    if (!col.length) continue;
    let q = closest(col, (r) => off(cy, outerBox(r).y, outerBox(r).h));
    // 旁边是一个框：和标题一样高就到标题，再往下到里面靠这边的一列
    while (itemsOf(placed, q).length && cy > q.y + q.h + PANEL_HEAD_GAP / 2) {
      const side = inCol(q, dir > 0 ? 0 : colCount(q) - 1);
      q = closest(side, (r) => off(cy, outerBox(r).y, outerBox(r).h));
    }
    return q.node;
  }
  if (!up) return null;
  if (dir < 0) return up.node;
  return items[0]?.node ?? null;
}

// ---------- 拖动 ----------

export interface PanelDrop {
  parent: MindNode;
  /** 插在父节点的第几个子节点前面 */
  index: number;
  /** node：成为末尾子主题；gap：插在这个位置 */
  kind: "node" | "gap";
  /** 插入线：从 (x, y) 起、w 这么长的一条横线 */
  bar?: { x: number; y: number; w: number };
}

/** 一项上下两头各留多少算「插到它前面 / 后面」：卡片按高度的四分之一，最多这么多 */
const CARD_BAND = 12;
/** 框的上下边往里多少算插到它前面 / 后面；再往里是它的空白 */
const FRAME_BAND = 7;
/** 一列最下面那项再往下多少还算插在它后面，再往下就是框的空白 */
const TAIL = 24;

interface PanelItem {
  p: Placed;
  b: Bounds;
  /** 正拖着的 */
  gone: boolean;
}

const inside = (b: Bounds, x: number, y: number) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

/**
 * (wx, wy) 落在哪张框图的哪里。压在卡片中间是它的子主题，压在卡片、里层框的上下边上和两项之间、一列的头尾是插进去，
 * 框里别的空白（含标题、备注）是放到这个框的末尾。不在任何大框里返回 null。
 * exclude 是正拖着的那些；它们原来占的位置照样算，免得一拖起来别的项的落点就变
 */
export function panelDrop(placed: PlacedMap, notes: readonly (Bounds & { node: MindNode })[], wx: number, wy: number, exclude: ReadonlySet<MindNode>): PanelDrop | null {
  let top: Placed | null = null;
  let size = Infinity;
  for (const p of placed.values()) {
    if (p.panel?.root !== p.node.id || exclude.has(p.node)) continue;
    const f = panelFrame(p);
    if (f && inside(f, wx, wy) && f.w * f.h < size) {
      top = p;
      size = f.w * f.h;
    }
  }
  if (!top) return null;
  let frame: Placed = top;
  let note: Map<MindNode, Bounds> | null = null;
  /** 一项占的范围：框是大框，卡片连同标题下面的备注 */
  const boxOf = (p: Placed): Bounds => {
    if (p.panel?.frame) return outerBox(p);
    note ??= new Map(notes.map((n) => [n.node, n]));
    const n = note.get(p.node);
    return n ? { x: p.x, y: p.y, w: p.w, h: Math.max(p.h, n.y + n.h - p.y) } : p;
  };
  for (;;) {
    const parent: MindNode = frame.node;
    const all: PanelItem[] = itemsOf(placed, frame).map((p) => ({ p, b: boxOf(p), gone: exclude.has(p.node) }));
    const at = (n: MindNode) => parent.children.indexOf(n);
    /** 插到一列里 y 这个高度上：前后都按没被拖走的算 */
    const insert = (col: PanelItem[], i: number): PanelDrop => {
      const prev = col.slice(0, i).filter((k) => !k.gone).pop();
      const next = col.slice(i).find((k) => !k.gone);
      const x = Math.min(...col.map((k) => k.b.x));
      const w = Math.max(...col.map((k) => k.b.x + k.b.w)) - x;
      const y = prev && next ? (prev.b.y + prev.b.h + next.b.y) / 2 : next ? next.b.y - PANEL_HEAD_GAP / 2 : prev ? prev.b.y + prev.b.h + PANEL_HEAD_GAP / 2 : col[0].b.y + col[0].b.h / 2;
      return { parent, index: next ? at(next.p.node) : prev ? at(prev.p.node) + 1 : at(col[0].p.node), kind: "gap", bar: { x, y, w } };
    };
    const colOf = (c: number) => all.filter((k) => k.p.panel!.col === c);
    const hit: PanelItem | undefined = all.find((k) => !k.gone && inside(k.b, wx, wy));
    if (hit) {
      const framed = !!hit.p.panel!.frame;
      const band = framed ? FRAME_BAND : Math.min(hit.b.h / 4, CARD_BAND);
      const col = colOf(hit.p.panel!.col!);
      const i = col.indexOf(hit);
      if (wy < hit.b.y + band) return insert(col, i);
      if (wy > hit.b.y + hit.b.h - band) return insert(col, i + 1);
      if (!framed) return { parent: hit.p.node, index: hit.p.node.children.length, kind: "node" };
      frame = hit.p;
      continue;
    }
    const cols = all.reduce((n, k) => Math.max(n, k.p.panel!.col! + 1), 0);
    for (let c = 0; c < cols; c++) {
      const col = colOf(c);
      const x1 = Math.min(...col.map((k) => k.b.x)) - PANEL_PAD / 2;
      const x2 = Math.max(...col.map((k) => k.b.x + k.b.w)) + PANEL_PAD / 2;
      const last = col[col.length - 1].b;
      if (wx < x1 || wx > x2 || wy < col[0].b.y - PANEL_HEAD_GAP || wy > last.y + last.h + TAIL) continue;
      return insert(col, col.filter((k) => k.b.y + k.b.h / 2 < wy).length);
    }
    return { parent, index: parent.children.length, kind: "node" };
  }
}
