/**
 * 给一块内容找最近的空位（#64：右键转成自由主题后留在原地，会和补上来的节点、备注叠在一起）。
 * 纯计算：moving 是要摆的这一块，obstacles 是其他所有东西，都是画布坐标。
 */
import type { Bounds, LayoutResult, Segment } from "./layout";
import { outerBox } from "./layout-panels";
import type { MindNode } from "./model";

/** 两块之间至少隔多远（和「在自由主题旁边再加一个」的间距一样） */
export const FREE_GAP = 40;
/** 左右每次试多远 */
const STEP = 16;

const overlaps = (a: Bounds, b: Bounds, gap: number) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

function union(rects: readonly Bounds[]): Bounds {
  let x = Infinity, y = Infinity, r = -Infinity, b = -Infinity;
  for (const e of rects) {
    x = Math.min(x, e.x);
    y = Math.min(y, e.y);
    r = Math.max(r, e.x + e.w);
    b = Math.max(b, e.y + e.h);
  }
  return { x, y, w: r - x, h: b - y };
}

/**
 * 要挪多少才不挡着别的。原地没有压着就不动；压着了就整块（按外接矩形）挪到最近的空位，四周留出 gap。
 * allowX：这个横向位移能不能用（左右分布时不能跨过中线，跨过去展开方向会反）
 */
export function freeOffset(moving: readonly Bounds[], obstacles: readonly Bounds[], gap = FREE_GAP, allowX: (dx: number) => boolean = () => true): { dx: number; dy: number } {
  if (!moving.length || !moving.some((m) => obstacles.some((o) => overlaps(m, o, 0)))) return { dx: 0, dy: 0 };
  const m = union(moving);
  let best = { dx: 0, dy: 0 };
  let dist = Infinity;
  const tryX = (dx: number) => {
    if (!allowX(dx)) return;
    // 横向这么挪的话，竖着有哪些位移会撞上：合并成几段，取离 0 最近的缺口
    const x = m.x + dx;
    const bad: [number, number][] = [];
    for (const o of obstacles) {
      if (x < o.x + o.w + gap && o.x < x + m.w + gap) bad.push([o.y - gap - m.h - m.y, o.y + o.h + gap - m.y]);
    }
    bad.sort((a, b) => a[0] - b[0]);
    let up = 0;
    let down = 0;
    let lo = -Infinity;
    let hi = -Infinity;
    for (const [a, b] of [...bad, [Infinity, Infinity] as [number, number]]) {
      if (a < hi) {
        hi = Math.max(hi, b);
        continue;
      }
      if (lo < 0 && hi > 0) {
        up = lo;
        down = hi;
      }
      lo = a;
      hi = b;
    }
    const dy = -up < down ? up : down;
    const d = Math.hypot(dx, dy);
    if (d < dist) {
      dist = d;
      best = { dx, dy };
    }
  };
  tryX(0);
  for (let s = STEP; s < dist; s += STEP) {
    tryX(s);
    tryX(-s);
  }
  // 挪到的位置只取整数，往外取，不会又碰上
  return { dx: best.dx, dy: best.dy < 0 ? Math.floor(best.dy) : Math.ceil(best.dy) };
}

const segRect = (s: Segment): Bounds => ({ x: Math.min(s.x1, s.x2) - 2, y: Math.min(s.y1, s.y2) - 2, w: Math.abs(s.x1 - s.x2) + 4, h: Math.abs(s.y1 - s.y2) + 4 });

/** 父节点到子节点的连线经过的那一块（两个框之间的空当） */
function edgeRect(p: Bounds, c: Bounds): Bounds | null {
  const py = p.y + p.h / 2;
  const cy = c.y + c.h / 2;
  const px = p.x + p.w / 2;
  const cx = c.x + c.w / 2;
  const left = c.x + c.w <= p.x;
  if (left || c.x >= p.x + p.w) {
    const x = left ? c.x + c.w : p.x + p.w;
    return { x, y: Math.min(py, cy) - 2, w: (left ? p.x : c.x) - x, h: Math.abs(py - cy) + 4 };
  }
  const up = c.y + c.h <= p.y;
  if (!up && c.y < p.y + p.h) return null;
  // 上下排：树形图的线从父节点一侧往下走，到子节点的高度再横着接进去，所以纵向算到子节点中间
  const x = Math.min(px, cx, p.x + 4, c.x) - 2;
  const y = up ? cy : p.y + p.h;
  return { x, y, w: Math.max(px, cx) - x + 2, h: up ? p.y - cy : cy - y };
}

/**
 * 排好版的图分成两份：nodes 这些分支自己的东西（moving），和其他所有东西（obstacles）：
 * 节点、展开的备注、标注、概要、外框、连线、时间轴和鱼骨图的主轴
 */
export function splitLayout(layout: LayoutResult, nodes: ReadonlySet<MindNode>): { moving: Bounds[]; obstacles: Bounds[] } {
  const moving: Bounds[] = [];
  const obstacles: Bounds[] = [];
  const mine = (n: MindNode): boolean => {
    for (let x: MindNode | null = n; x; x = x.parent) if (nodes.has(x)) return true;
    return false;
  };
  const put = (n: MindNode, r: Bounds) => (mine(n) ? moving : obstacles).push({ x: r.x, y: r.y, w: r.w, h: r.h });
  const spines = [layout.spine, ...(layout.spines ?? [])].filter((s) => !!s);
  for (const p of layout.placed.values()) {
    put(p.node, outerBox(p));
    const parent = p.node.parent && layout.placed.get(p.node.parent.id);
    if (!parent || (p.panel && p.panel.root === parent.panel?.root) || layout.floating?.has(p.node) || spines.some((s) => s.segs.has(p.node.id))) continue;
    const e = edgeRect(parent, outerBox(p));
    if (e && e.w > 0 && e.h > 0) put(p.node, e);
  }
  for (const list of [layout.notes, layout.callouts]) for (const c of list) put(c.node, c);
  // 自由主题外框：成员有在挪的就不算（挪完外框跟着变），否则整块当障碍，别的东西别摆进去
  for (const b of layout.boxes) {
    if (!b.frame) put(b.start, b);
    else if (!b.members.some(mine)) obstacles.push({ x: b.x, y: b.y, w: b.w, h: b.h });
  }
  for (const s of layout.summaries) {
    put(s.start, s.brace);
    if (s.label) put(s.start, s.label);
  }
  for (const s of spines) {
    for (const [id, seg] of s.segs) {
      const n = layout.placed.get(id)?.node;
      if (n) put(n, segRect(seg));
    }
    const owner = [...s.segs.keys()].map((id) => layout.placed.get(id)?.node).find((n) => !!n);
    if (s.end && owner) put(owner, segRect(s.end));
  }
  return { moving, obstacles };
}
