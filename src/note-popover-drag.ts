/**
 * 查看 / 编辑备注的弹窗拖到别处（B 站 飞来峰下点灯人：备注窗口能挪开，不挡着图）。
 * 弹窗跟着节点打开；拖开以后记下它相对节点的位置，下次打开这条备注还在节点的同一侧、隔着同样的距离。
 *
 * 位置按「离节点哪条边多远」记，不按左上角的差值记：放大缩小后节点变大变小，弹窗不完全跟着（见 popoverZoom），
 * 按左上角记的话放在节点右边的弹窗一放大就压到节点上。坐标都是画布容器里的屏幕像素。
 */

export interface PopRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * 每个方向：side = 1 弹窗在节点后面（右 / 下），d 是节点右（下）边到弹窗左（上）边的距离；
 * side = -1 在前面（左 / 上），d 是弹窗右（下）边到节点左（上）边的距离（≤ 0）；
 * side = 0 和节点有重叠，d 是两者左（上）边的差
 */
export interface PopoverAnchor {
  ax: -1 | 0 | 1;
  x: number;
  ay: -1 | 0 | 1;
  y: number;
}

/** 记下的距离上限：再远就是坏数据（画布再大也到不了） */
const MAX_D = 8000;

function axis(p0: number, pw: number, n0: number, nw: number): { side: -1 | 0 | 1; d: number } {
  if (p0 >= n0 + nw) return { side: 1, d: Math.round(p0 - (n0 + nw)) };
  if (p0 + pw <= n0) return { side: -1, d: Math.round(p0 + pw - n0) };
  return { side: 0, d: Math.round(p0 - n0) };
}

/** 弹窗最多放大到几倍 */
const MAX_ZOOM = 2;
/** 放大后弹窗里至少还能排下这么大的内容（编辑框的最小尺寸）：小画布、手机上放不下就少放大一些，不挤成窄条 */
const MIN_ROOM = { w: 320, h: 200 };

/**
 * 弹窗打开时整体放大几倍：画布放大时跟着放大、「节点字号」调大时也跟着，最多 2 倍；
 * 画布缩小、字号调小时不跟（缩小是为了看全图，备注还是要能读）。room 是弹窗在屏幕上最多能占多大
 */
export function popoverZoom(k: number, fontScale: number, room: { w: number; h: number }): number {
  const up = (v: number) => (Number.isFinite(v) ? Math.max(1, v) : 1);
  const fit = Math.min(room.w / MIN_ROOM.w, room.h / MIN_ROOM.h);
  return Math.round(Math.max(1, Math.min(up(k) * up(fontScale), MAX_ZOOM, up(fit))) * 1000) / 1000;
}

/** 弹窗现在的位置换成相对节点的锚点 */
export function anchorOf(pop: PopRect, node: PopRect): PopoverAnchor {
  const x = axis(pop.left, pop.width, node.left, node.width);
  const y = axis(pop.top, pop.height, node.top, node.height);
  return { ax: x.side, x: x.d, ay: y.side, y: y.d };
}

/** 按锚点摆：返回弹窗左上角（还没收进画布，见 clampPopover） */
export function placeByAnchor(a: PopoverAnchor, node: PopRect, w: number, h: number): { left: number; top: number } {
  const at = (side: -1 | 0 | 1, d: number, n0: number, nw: number, size: number) => (side === 1 ? n0 + nw + d : side === -1 ? n0 + d - size : n0 + d);
  return { left: at(a.ax, a.x, node.left, node.width, w), top: at(a.ay, a.y, node.top, node.height, h) };
}

/**
 * 收进画布：四边各留 margin；bottom 是底边能用到哪（右下角的状态栏会盖住一截）。
 * 放不下（弹窗比画布还大）时靠左、靠上，标题栏总在画布里，还能拖回来
 */
export function clampPopover(left: number, top: number, w: number, h: number, roomW: number, bottom: number, margin = 8): { left: number; top: number } {
  const c = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
  return { left: Math.round(c(left, margin, roomW - w - margin)), top: Math.round(c(top, margin, bottom - h)) };
}

/** state.json 里读回来的锚点：认不出的整条不要 */
export function cleanAnchor(v: unknown): PopoverAnchor | undefined {
  if (!v || typeof v !== "object") return undefined;
  const r = v as Record<string, unknown>;
  const side = (s: unknown): s is -1 | 0 | 1 => s === -1 || s === 0 || s === 1;
  const fin = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= MAX_D;
  if (!side(r.ax) || !side(r.ay) || !fin(r.x) || !fin(r.y)) return undefined;
  return { ax: r.ax, x: Math.round(r.x), ay: r.ay, y: Math.round(r.y) };
}

/**
 * 节点到拖开的弹窗之间的连线：从节点框的边到弹窗框的边，朝着彼此中心的方向。
 * 两个框挨着或叠在一起（线太短）时不画，返回 null
 */
export function linkSegment(node: PopRect, pop: PopRect, min = 12): { x1: number; y1: number; x2: number; y2: number } | null {
  const cx1 = node.left + node.width / 2;
  const cy1 = node.top + node.height / 2;
  const cx2 = pop.left + pop.width / 2;
  const cy2 = pop.top + pop.height / 2;
  const dx = cx2 - cx1;
  const dy = cy2 - cy1;
  if (!dx && !dy) return null;
  // 从中心沿着连线走到框边：按半宽、半高看先碰到哪条边
  const exit = (r: PopRect, sx: number, sy: number) => {
    const tx = sx ? r.width / 2 / Math.abs(sx) : Infinity;
    const ty = sy ? r.height / 2 / Math.abs(sy) : Infinity;
    return Math.min(tx, ty);
  };
  const t1 = exit(node, dx, dy);
  const t2 = 1 - exit(pop, dx, dy);
  if (t2 - t1 <= 0) return null;
  const seg = { x1: cx1 + dx * t1, y1: cy1 + dy * t1, x2: cx1 + dx * t2, y2: cy1 + dy * t2 };
  if (Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1) < min) return null;
  return seg;
}
