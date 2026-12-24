import type { Bounds } from "./layout";

export type SummaryRangeStyle = "brace" | "frame";
export const SUMMARY_RANGE_STYLES: readonly SummaryRangeStyle[] = ["brace", "frame"];
export const DEFAULT_SUMMARY_RANGE_STYLE: SummaryRangeStyle = "brace";
export const SUMMARY_FRAME_PAD = 4;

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
