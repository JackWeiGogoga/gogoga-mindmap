/** 拖节点时的落点分区、占位块和插入线的位置：纯几何，不碰 DOM */
import { DEFAULT_LAYOUT, TREE_INDENT, type Bounds, type LayoutOptions, type Placed, type Side, type Structure } from "./layout";

/** 压在节点上时，靠父节点那半边里，沿兄弟排列方向两头各占边长的比例，最多 EDGE_BAND_MAX（画布像素）：只是一小截，高的节点不会跟着变大 */
const EDGE_BAND = 0.2;
const EDGE_BAND_MAX = 12;

export type Zone = "child" | "before" | "after";

/**
 * 鼠标压在节点 p 上时落在哪个区：靠父节点那半边的两头一小截是前 / 后一个兄弟，其余（中间、朝子节点那半边）是末尾子节点。
 * 兄弟沿 y 排的（右、左、树形）看上下，沿 x 排的（向下、向上）看左右；鱼骨小骨等没有兄弟概念的一律是子节点
 */
export function nodeZone(p: Bounds & { side: Side }, wx: number, wy: number): Zone {
  const fx = (wx - p.x) / p.w;
  const fy = (wy - p.y) / p.h;
  let parentHalf: boolean;
  switch (p.side) {
    case "right":
    case "tree":
    case "tree-up":
      parentHalf = fx < 0.5;
      break;
    case "left":
      parentHalf = fx > 0.5;
      break;
    case "down":
      parentHalf = fy < 0.5;
      break;
    case "up":
      parentHalf = fy > 0.5;
      break;
    default:
      return "child";
  }
  if (!parentHalf) return "child";
  const along = p.side === "down" || p.side === "up";
  const len = along ? p.w : p.h;
  const off = along ? wx - p.x : wy - p.y;
  const band = Math.min(len * EDGE_BAND, EDGE_BAND_MAX);
  return off < band ? "before" : off > len - band ? "after" : "child";
}

/**
 * 水平主轴节点正上方 / 正下方边缘热区：拖到这里将节点挂为上方分支（up）或下方分支（down）。
 * 普通节点只取横向中间 30%–70%，避免压到靠父节点侧（前/后兄弟）和靠子节点侧（主方向子节点）的热区
 */
export function sideBranchZone(p: Bounds & { side: Side }, wx: number, wy: number, isRoot: boolean): "up" | "down" | null {
  if (p.w <= 0 || p.h <= 0) return null;
  const fx = (wx - p.x) / p.w;
  if (isRoot ? fx < 0.15 || fx > 0.85 : fx < 0.3 || fx > 0.7) return null;
  const band = Math.min(Math.max(p.h * 0.25, 6), 12);
  if (wy >= p.y && wy <= p.y + band) return "up";
  if (wy >= p.y + p.h - band && wy <= p.y + p.h) return "down";
  return null;
}

/** 没有子节点的结构根，子节点往哪边长；左右分布、时间轴、鱼骨图要看拖到哪、挂在哪，推不出来返回 null */
export function childSide(s: Structure): Side | null {
  switch (s) {
    case "logic-right":
    case "brace-right":
    case "table":
    case "table-top":
    case "panels":
      return "right";
    case "logic-left":
    case "brace-left":
      return "left";
    case "org-down":
      return "down";
    case "org-up":
      return "up";
    case "tree-right":
      return "tree";
    default:
      return null;
  }
}

/**
 * 兄弟之间的间距（gap）和父子之间的间距（gapLevel），和 layout.ts 里各结构实际用的一致：
 * 左右：根下用 gapMain / gapRoot，其余 gapSibling / gapLevel；上下的组织结构图父子间距乘 0.6、兄弟间距翻倍；
 * 树形图的兄弟和第一个子节点都隔 gapSibling；横向时间轴朝上的分支里主主题上方隔 gapLevel；小骨之间隔 gapSibling
 */
export function slotGaps(side: Side, isRoot: boolean, o: Pick<LayoutOptions, "gapMain" | "gapRoot" | "gapLevel" | "gapSibling"> = DEFAULT_LAYOUT): { gap: number; gapLevel: number } {
  switch (side) {
    case "down":
    case "up":
      return { gap: isRoot ? o.gapMain : o.gapSibling * 2, gapLevel: isRoot ? Math.round(o.gapRoot * 0.6) : o.gapLevel + 8 };
    case "tree":
      return { gap: o.gapSibling, gapLevel: o.gapSibling };
    case "tree-up":
      return { gap: o.gapSibling, gapLevel: o.gapLevel };
    case "rib":
      return { gap: o.gapSibling, gapLevel: 0 };
    default:
      return { gap: isRoot ? o.gapMain : o.gapSibling, gapLevel: isRoot ? o.gapRoot : o.gapLevel };
  }
}

export interface SlotInput {
  parent: Placed;
  /** 要插入的那一列兄弟（已去掉被拖的，沿堆叠方向排好） */
  kids: Placed[];
  /** 插在 kids[pos] 之前；-1 是末尾 */
  pos: number;
  /** 子节点长的方向；没有子节点又推不出来时传 null */
  side: Side | null;
  /** 被拖节点的大小：占位块和它一样大；stem 是挂在它下面的备注（组织结构图向上时线从备注底下接进来） */
  held: { w: number; h: number; stem?: number };
  /** 节点连同展开的备注占的范围 */
  box: (k: Placed) => Bounds;
  /** 兄弟之间的间距、父子之间的间距 */
  gap: number;
  gapLevel: number;
  /** 鱼骨图的小骨（side 为 rib）才要：主骨到分支的距离、小骨最短的长度（fishGaps） */
  fish?: { spine: number; rib: number };
}

export interface Slot {
  /** 插入线（没有子节点时没有） */
  bar: { x: number; y: number; vertical: boolean } | null;
  /** 占位块：松手后节点会在的位置；推不出方向、鱼骨小骨缺斜骨这些画不出来的是 null */
  rect: (Bounds & { side: Side }) | null;
}

/** 沿堆叠方向，插在 pos 之前时：插入线的位置，和长度 len 的占位块的中心（排在最前、最后时离兄弟一个间距） */
function seam(kids: Placed[], pos: number, box: (k: Placed) => Bounds, across: boolean, gap: number): { bar: number; center: (len: number) => number } {
  const lo = (b: Bounds) => (across ? b.x : b.y);
  const hi = (b: Bounds) => (across ? b.x + b.w : b.y + b.h);
  if (pos === -1) {
    const e = hi(box(kids[kids.length - 1]));
    return { bar: e + gap / 2, center: (len) => e + gap + len / 2 };
  }
  if (pos === 0) {
    const e = lo(kids[0]);
    return { bar: e - gap / 2, center: (len) => e - gap - len / 2 };
  }
  const mid = (hi(box(kids[pos - 1])) + lo(kids[pos])) / 2;
  return { bar: mid, center: () => mid };
}

export function dropSlot(i: SlotInput): Slot {
  const { parent, kids, pos, side, held, box, gap, gapLevel, fish } = i;
  if (!side) return { bar: null, rect: null };
  const across = side === "down" || side === "up";
  const s = kids.length ? seam(kids, pos, box, across, gap) : null;
  let bar: Slot["bar"] = null;
  if (s) {
    if (across) bar = { x: s.bar, y: kids[0].y, vertical: true };
    else bar = { x: side === "left" ? kids[0].x + kids[0].w - 48 : kids[0].x, y: s.bar, vertical: false };
  }
  // 占位块沿堆叠方向的中心：有兄弟就按缝，没有就对着父节点
  const center = (len: number) => (s ? s.center(len) : across ? parent.x + parent.w / 2 : parent.y + parent.h / 2);
  switch (side) {
    case "right":
    case "left": {
      const x = kids.length ? (side === "right" ? kids[0].x : kids[0].x + kids[0].w - held.w) : side === "right" ? parent.x + parent.w + gapLevel : parent.x - gapLevel - held.w;
      return { bar, rect: { x, y: center(held.h) - held.h / 2, w: held.w, h: held.h, side } };
    }
    case "down":
      return { bar, rect: { x: center(held.w) - held.w / 2, y: kids.length ? kids[0].y : parent.y + parent.h + (parent.stem ?? 0) + gapLevel, w: held.w, h: held.h, side } };
    case "up": {
      // 向上翻过来的组织结构图：节点在上、备注挂在下，一排节点是连备注一起底边对齐的
      const bottom = kids.length ? kids[0].y + kids[0].h + (kids[0].stem ?? 0) : parent.y - gapLevel;
      return { bar, rect: { x: center(held.w) - held.w / 2, y: bottom - held.h - (held.stem ?? 0), w: held.w, h: held.h, side } };
    }
    case "tree":
    case "tree-up": {
      // 向上（横向时间轴朝上的分支）：整块在主主题上方，下沿离主主题 gapLevel；兄弟之间的排法和向下一样
      const x = kids.length ? kids[0].x : parent.x + TREE_INDENT;
      const y = kids.length
        ? center(held.h) - held.h / 2
        : side === "tree"
          ? parent.y + parent.h + (parent.stem ?? 0) + gapLevel
          : parent.y - gapLevel - held.h;
      return { bar, rect: { x, y, w: held.w, h: held.h, side } };
    }
    case "rib": {
      // 鱼骨图：小骨在斜骨靠鱼尾的一侧，一列左对齐；还没有小骨时放在斜骨靠主骨那头，离主骨 spine，离斜骨 rib
      const b = parent.bone;
      if (!b || !fish) return { bar, rect: null };
      if (kids.length) return { bar, rect: { x: kids[0].x, y: center(held.h) - held.h / 2, w: held.w, h: held.h, side } };
      const dy = b.y2 < b.y1 ? -1 : 1;
      const far = b.y1 + dy * (fish.spine + held.h);
      const bx = b.y2 === b.y1 ? b.x1 : b.x1 + ((b.x2 - b.x1) * (far - b.y1)) / (b.y2 - b.y1);
      const x = b.x2 < b.x1 ? bx - fish.rib - held.w : bx + fish.rib;
      return { bar, rect: { x, y: b.y1 + dy * (fish.spine + held.h / 2) - held.h / 2, w: held.w, h: held.h, side } };
    }
    default:
      return { bar, rect: null };
  }
}
