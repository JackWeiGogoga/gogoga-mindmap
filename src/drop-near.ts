import { edgeGeometry, edgePath, type Bounds, type Placed, type Side } from "./layout";

/**
 * 拖自由主题时，多近才算要挂上去。普通节点只能挂到别处，落点范围大一点好对准；
 * 自由主题放在哪都行，范围太大就会隔着老远挂上去（左右分布空着的一侧、鱼骨图的主骨方向原来都不限距离）
 */
const NEAR = 24;

/** 缩放到 k 时的距离（画布坐标）：放大时按屏幕像素算，缩小时按画布算，两边都不超过 24 */
export function nearReach(k: number): number {
  return NEAR / Math.max(1, k);
}

/** 两个方框之间的空隙，挨着或叠着是 0 */
export function boxGap(a: Bounds, b: Bounds): number {
  const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), 0);
  const dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h), 0);
  return Math.hypot(dx, dy);
}

/** 从 a 连到 b 的直线（两个中心的连线，只留方框外面那一段）。叠在一起、中间没有空隙时不画 */
export function dropLink(a: Bounds, b: Bounds): { x1: number; y1: number; x2: number; y2: number } | null {
  if (boxGap(a, b) <= 0) return null;
  const ca = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  const cb = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const dx = cb.x - ca.x;
  const dy = cb.y - ca.y;
  // 从中心出发，走到全长的多少时出方框
  const out = (r: Bounds) => Math.min(dx ? r.w / 2 / Math.abs(dx) : Infinity, dy ? r.h / 2 / Math.abs(dy) : Infinity);
  const ta = out(a);
  const tb = out(b);
  return { x1: ca.x + dx * ta, y1: ca.y + dy * ta, x2: cb.x - dx * tb, y2: cb.y - dy * tb };
}

/**
 * 拖普通节点时，从父节点连到影子的连线（和平时的连线同样式）。左右分布按影子在父节点的哪一侧换边；
 * 鱼骨小骨、向上、向上的树形图不画（返回 null）
 */
export function dragEdgePath(parent: Placed, held: Placed, style: "curve" | "elbow" | "straight", radius: number): string | null {
  let side = held.side;
  if (side === "rib" || side === "up" || side === "tree-up") return null;
  if (side === "right" || side === "left") side = held.x + held.w / 2 >= parent.x + parent.w / 2 ? "right" : "left";
  const child = { ...held, side };
  return edgePath(edgeGeometry(parent, child), style, radius);
}

/**
 * 拖普通节点时连到哪一级：chain 是从原父节点到根的方框。影子靠近根的那条边（右侧子节点是左边框，
 * 左侧是右边框，向下是上边框，树形图是左边框）越过当前这一级的同一条边，就改连再上一级，逐级往上，到根为止。
 * 鱼骨小骨、向上、向上的树形图不画线，返回 0
 */
export function anchorAbove(chain: Bounds[], held: Bounds & { side: Side }): number {
  const past = (b: Bounds) => {
    switch (held.side) {
      case "right":
      case "tree":
        return held.x < b.x;
      case "left":
        return held.x + held.w > b.x + b.w;
      case "down":
        return held.y < b.y;
      default:
        return false;
    }
  };
  let i = 0;
  while (i < chain.length - 1 && past(chain[i])) i += 1;
  return i;
}

/** 影子的出线点：右侧子节点是左边框中点，左侧是右边框中点，向下和树形是上边框中点 */
export function attachPoint(held: Bounds & { side: Side }): { x: number; y: number } {
  if (held.side === "left") return { x: held.x + held.w, y: held.y + held.h / 2 };
  if (held.side === "down" || held.side === "tree") return { x: held.x + held.w / 2, y: held.y };
  return { x: held.x, y: held.y + held.h / 2 };
}

/**
 * 影子碰到了哪个节点：和它相叠，并且影子靠近根的那条边比该节点的同一条边多越过 margin。
 * 同一列的兄弟之间排序时影子必然和兄弟相叠，不越过一点就算碰到会变成嵌套。
 * 多个都碰到取相叠面积最大的；返回下标，没有或鱼骨小骨、向上不画线的返回 -1
 */
export function touchedIndex(boxes: Bounds[], held: Bounds & { side: Side }, margin = 8): number {
  let best = -1;
  let area = 0;
  boxes.forEach((b, i) => {
    let past: boolean;
    switch (held.side) {
      case "right":
        past = held.x > b.x + margin;
        break;
      case "left":
        past = held.x + held.w < b.x + b.w - margin;
        break;
      case "down":
        past = held.y > b.y + margin;
        break;
      case "tree":
        past = held.x > b.x + margin;
        break;
      default:
        return;
    }
    const w = Math.min(held.x + held.w, b.x + b.w) - Math.max(held.x, b.x);
    const h = Math.min(held.y + held.h, b.y + b.h) - Math.max(held.y, b.y);
    if (!past || w <= 0 || h <= 0 || w * h <= area) return;
    best = i;
    area = w * h;
  });
  return best;
}
