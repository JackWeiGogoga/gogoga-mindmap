import type { Bounds } from "./layout";

export type SummaryRangeStyle = "brace" | "frame";
export const SUMMARY_RANGE_STYLES: readonly SummaryRangeStyle[] = ["brace", "frame"];
export const DEFAULT_SUMMARY_RANGE_STYLE: SummaryRangeStyle = "brace";
export const SUMMARY_FRAME_PAD = 4;
export const SUMMARY_CROSS_KEEP_PAD = SUMMARY_FRAME_PAD + 8;

export interface SiblingSlot {
  index: number;
  bounds: Bounds;
  side?: string;
}

export interface CrossCandidate<T> {
  node: T;
  box: Bounds;
  ok: boolean;
}

/** 计算一组矩形的并集包围盒 */
export function unionBounds(list: readonly Bounds[]): Bounds | null {
  if (!list.length) return null;
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const b of list) {
    x1 = Math.min(x1, b.x);
    y1 = Math.min(y1, b.y);
    x2 = Math.max(x2, b.x + b.w);
    y2 = Math.max(y2, b.y + b.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

function insideBox(b: Bounds, p: { x: number; y: number }, padX = 0, padY = padX): boolean {
  return p.x >= b.x - padX && p.x <= b.x + b.w + padX && p.y >= b.y - padY && p.y <= b.y + b.h + padY;
}

/**
 * 按堆叠主轴一维距离匹配最近的同父兄弟，避免宽窄子树交替时二维欧氏距离跳过窄叶子。
 * 左右（或上下）拆分时先按交叉轴归属半边；传 currentIndex 时对边界切换施加轻度迟滞。
 */
export function pickSiblingIndex(
  slots: readonly SiblingSlot[],
  pointer: { x: number; y: number },
  horizontal: boolean,
  currentIndex?: number,
  hysteresisRatio = 0.2,
): number {
  if (!slots.length) return -1;
  if (slots.length === 1) return slots[0].index;

  let candidates = slots;
  const sideA = horizontal ? "up" : "left";
  const sideB = horizontal ? "down" : "right";
  const hasA = slots.some((s) => s.side === sideA);
  const hasB = slots.some((s) => s.side === sideB);
  if (hasA && hasB) {
    const inside = slots.find((s) => insideBox(s.bounds, pointer, 0));
    if (inside?.side === sideA || inside?.side === sideB) {
      candidates = slots.filter((s) => s.side === inside.side);
    } else {
      const groupA = slots.filter((s) => s.side === sideA);
      const groupB = slots.filter((s) => s.side === sideB);
      const uA = unionBounds(groupA.map((s) => s.bounds));
      const uB = unionBounds(groupB.map((s) => s.bounds));
      const crossDist = (u: Bounds | null) => {
        if (!u) return Infinity;
        return horizontal
          ? Math.max(u.y - pointer.y, 0, pointer.y - (u.y + u.h))
          : Math.max(u.x - pointer.x, 0, pointer.x - (u.x + u.w));
      };
      const dA = crossDist(uA);
      const dB = crossDist(uB);
      if (dA !== dB) candidates = dA < dB ? groupA : groupB;
    }
  }

  const coord = horizontal ? pointer.x : pointer.y;
  const spanOf = (b: Bounds) => {
    const lo = horizontal ? b.x : b.y;
    const hi = lo + (horizontal ? b.w : b.h);
    return { lo, hi, mid: (lo + hi) / 2 };
  };

  let best = candidates[0];
  let bestD = Infinity;
  let bestMidD = Infinity;
  for (const s of candidates) {
    const { lo, hi, mid } = spanOf(s.bounds);
    const d = Math.max(lo - coord, 0, coord - hi);
    const midD = Math.abs(coord - mid);
    if (d < bestD - 1e-6 || (Math.abs(d - bestD) <= 1e-6 && midD < bestMidD)) {
      bestD = d;
      bestMidD = midD;
      best = s;
    }
  }

  if (currentIndex !== undefined && hysteresisRatio > 0 && best.index !== currentIndex) {
    const cur = candidates.find((s) => s.index === currentIndex);
    if (cur) {
      const bs = spanOf(best.bounds);
      const cs = spanOf(cur.bounds);
      const inset = Math.min(10, Math.max(0, (bs.hi - bs.lo) * hysteresisRatio));
      if (bs.mid > cs.mid && coord < bs.lo + inset) return currentIndex;
      if (bs.mid < cs.mid && coord > bs.hi - inset) return currentIndex;
    }
  }
  return best.index;
}

/**
 * 判定拖动普通概要手柄时是否应进入/保持跨分支概要模式。
 * 指针明确落入其他分支节点盒内直接命中；仍在同父兄弟带容差内时禁止空白吸附误升跨分支；
 * 已进入跨分支后采用回退迟滞与黏性半径，避免经过间隙时反复切回闪烁。
 */
export function pickCrossTarget<T>(
  candidates: readonly CrossCandidate<T>[],
  siblingUnion: Bounds | null,
  pointer: { x: number; y: number },
  horizontal: boolean,
  opts: { inCross: boolean; currentCross: T | null; gapMain: number; zoom: number },
): T | null {
  for (const c of candidates) {
    if (insideBox(c.box, pointer, 0)) return c.ok ? c.node : null;
  }

  if (!opts.inCross) {
    const enterMainPad = Math.max(SUMMARY_CROSS_KEEP_PAD, opts.gapMain * 0.45);
    const padX = horizontal ? enterMainPad : SUMMARY_CROSS_KEEP_PAD;
    const padY = horizontal ? SUMMARY_CROSS_KEEP_PAD : enterMainPad;
    if (siblingUnion && insideBox(siblingUnion, pointer, padX, padY)) return null;
    let best: T | null = null;
    let bestD = 4;
    for (const c of candidates) {
      if (!c.ok) continue;
      const dx = Math.max(c.box.x - pointer.x, 0, pointer.x - (c.box.x + c.box.w));
      const dy = Math.max(c.box.y - pointer.y, 0, pointer.y - (c.box.y + c.box.h));
      const d = Math.hypot(dx, dy);
      if (d <= bestD) {
        bestD = d;
        best = c.node;
      }
    }
    return best;
  }

  if (siblingUnion && insideBox(siblingUnion, pointer, SUMMARY_FRAME_PAD)) return null;
  const stickyD = Math.min(24, 16 / Math.max(0.5, opts.zoom));
  let best: T | null = null;
  let bestD = stickyD;
  for (const c of candidates) {
    if (!c.ok) continue;
    const dx = Math.max(c.box.x - pointer.x, 0, pointer.x - (c.box.x + c.box.w));
    const dy = Math.max(c.box.y - pointer.y, 0, pointer.y - (c.box.y + c.box.h));
    const d = Math.hypot(dx, dy);
    if (d < bestD) {
      bestD = d;
      best = c.node;
    }
  }
  if (best) return best;
  if (opts.currentCross !== null && candidates.some((c) => c.ok && c.node === opts.currentCross)) {
    return opts.currentCross;
  }
  return null;
}

/**
 * 拖动期间的实时跟手预览矩形：固定不动端包围盒，活动边连续跟随指针并夹紧在合法兄弟区间内。
 */
export function liveRangeRect(
  snappedRect: Bounds,
  fixedBounds: Bounds,
  limitBounds: Bounds,
  pointer: { x: number; y: number },
  horizontal: boolean,
  pad: number,
): { rect: Bounds; handleCoord: number; activeEdge: "min" | "max" } {
  const limitMin = (horizontal ? limitBounds.x : limitBounds.y) - pad;
  const limitMax = (horizontal ? limitBounds.x + limitBounds.w : limitBounds.y + limitBounds.h) + pad;
  const fixedMin = (horizontal ? fixedBounds.x : fixedBounds.y) - pad;
  const fixedMax = (horizontal ? fixedBounds.x + fixedBounds.w : fixedBounds.y + fixedBounds.h) + pad;
  const raw = Math.max(limitMin, Math.min(limitMax, horizontal ? pointer.x : pointer.y));
  const liveMin = Math.min(raw, fixedMin);
  const liveMax = Math.max(raw, fixedMax);
  const activeEdge: "min" | "max" =
    raw < fixedMin
      ? "min"
      : raw > fixedMax
        ? "max"
        : Math.abs(raw - fixedMin) <= Math.abs(raw - fixedMax)
          ? "min"
          : "max";
  const handleCoord = activeEdge === "min" ? liveMin : liveMax;
  const rect: Bounds = horizontal
    ? { x: liveMin, y: snappedRect.y, w: Math.max(1, liveMax - liveMin), h: snappedRect.h }
    : { x: snappedRect.x, y: liveMin, w: snappedRect.w, h: Math.max(1, liveMax - liveMin) };
  return { rect, handleCoord, activeEdge };
}

/** 规范化设置值：非法值或旧配置缺失时回退到默认「括弧端点」 */
export function normalizeSummaryRangeStyle(value: unknown): SummaryRangeStyle {
  return value === "frame" ? "frame" : "brace";
}

/** 选框矩形：在被概括分支的包围盒外扩固定留白 */
export function summaryFrameBounds(inner: Bounds, pad = SUMMARY_FRAME_PAD): Bounds {
  return { x: inner.x - pad, y: inner.y - pad, w: inner.w + pad * 2, h: inner.h + pad * 2 };
}

/**
 * 计算范围手柄的起点与终点坐标：按 first / last 在堆叠轴上的相对顺序决定哪一端是起点，
 * 避免节点带有较高标注时按欧氏距离误判而把起止手柄颠倒；左半边逆序排布也能自然对上。
 */
export function resolveRangeEnds(
  rect: Bounds,
  side: string,
  first?: Bounds,
  last?: Bounds,
): { start: { x: number; y: number }; end: { x: number; y: number }; horizontal: boolean } {
  const horizontal = side === "down" || side === "up";
  const a = horizontal ? { x: rect.x, y: rect.y + rect.h / 2 } : { x: rect.x + rect.w / 2, y: rect.y };
  const b = horizontal ? { x: rect.x + rect.w, y: rect.y + rect.h / 2 } : { x: rect.x + rect.w / 2, y: rect.y + rect.h };
  const axisCenter = (q: Bounds) => (horizontal ? q.x + q.w / 2 : q.y + q.h / 2);
  if (first && last && Math.abs(axisCenter(first) - axisCenter(last)) > 0.5) {
    const forward = axisCenter(first) < axisCenter(last);
    return { start: forward ? a : b, end: forward ? b : a, horizontal };
  }
  return { start: a, end: b, horizontal };
}

/**
 * 缩放反缩放系数（仅作用于覆盖层与激活态手柄，避免在根容器写变量引发大量节点重算）。
 * 传入 spanWorld 时按两手柄间距限制手柄热区上限，防止极小缩放下上下热区互相吞并。
 */
export function rangeZoomScale(k: number, spanWorld?: number, hitSizePx = 18): { lineInv: number; handleInv: number } {
  const safeK = Number.isFinite(k) && k > 0 ? k : 1;
  const lineInv = Math.round(Math.min(5, Math.max(0.33, 1 / safeK)) * 1000) / 1000;
  let handleInv = Math.min(2.5, Math.max(0.55, 1 / safeK));
  if (spanWorld !== undefined && spanWorld > 0) {
    const maxInv = (spanWorld * 0.8) / hitSizePx;
    if (maxInv < handleInv) handleInv = Math.max(0.55, maxInv);
  }
  return { lineInv, handleInv: Math.round(handleInv * 1000) / 1000 };
}
