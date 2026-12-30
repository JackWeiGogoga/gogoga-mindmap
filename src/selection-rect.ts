/**
 * 计算编辑框内选区在屏幕上的有效矩形，过滤掉隐藏标记旁的零矩形/异常坐标。
 * 脑图行内编辑框给 img.cm-widgetBuffer 设了 display: none 以保持中文标点挤压，
 * 选区端点落在隐藏 HTML 标签边界时 CodeMirror coordsAtPos 可能返回 {0,0,0,0} 或 null。
 * 不碰 DOM / CodeMirror，方便单元测试。
 */

export interface RectBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface SelectionRect extends RectBox {
  width: number;
}

export interface SelectionMeasureInput {
  from: number;
  to: number;
  docText: string;
  /** 编辑区（contentDOM）在屏幕上的边界；传入后会过滤明显飘出编辑区外的异常坐标 */
  bounds?: RectBox | null;
  coordsAtPos: (pos: number, side: 1 | -1) => RectBox | null;
  /** 端点测量无效时，退回浏览器真实 DOM 选区的 getClientRects() */
  domRects?: () => readonly RectBox[];
}

/** 矩形坐标合法、高度大于 0.5（过滤 display: none 占位图返回的零矩形），且没有明显飘出编辑区 */
export function isValidRect(r: RectBox | null | undefined, bounds?: RectBox | null): r is RectBox {
  if (!r) return false;
  if (!Number.isFinite(r.left) || !Number.isFinite(r.right) || !Number.isFinite(r.top) || !Number.isFinite(r.bottom)) return false;
  if (r.right < r.left || r.bottom - r.top <= 0.5) return false;
  if (bounds && Number.isFinite(bounds.left) && Number.isFinite(bounds.right) && Number.isFinite(bounds.top) && Number.isFinite(bounds.bottom)) {
    const bw = bounds.right - bounds.left;
    const bh = bounds.bottom - bounds.top;
    if (bw > 0 && bh > 0) {
      const pad = Math.max(24, bh * 0.5);
      if (r.right < bounds.left - pad || r.left > bounds.right + pad || r.bottom < bounds.top - pad || r.top > bounds.bottom + pad) return false;
    }
  }
  return true;
}

/** 合并所有有效矩形的包围盒；没有有效矩形返回 null */
export function mergeValidRects(rects: readonly (RectBox | null | undefined)[], bounds?: RectBox | null): SelectionRect | null {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  let found = false;
  for (const r of rects) {
    if (!isValidRect(r, bounds)) continue;
    found = true;
    if (r.left < left) left = r.left;
    if (r.right > right) right = r.right;
    if (r.top < top) top = r.top;
    if (r.bottom > bottom) bottom = r.bottom;
  }
  return found ? { left, right, top, bottom, width: right - left } : null;
}

/** 测量选区的一个端点：首选 side 无效时，跳过相邻换行符再试首选 side 和另一侧 */
function measureEdge(input: SelectionMeasureInput, pos: number, side: 1 | -1): RectBox | null {
  const { from, to, docText, bounds, coordsAtPos } = input;
  const first = coordsAtPos(pos, side);
  if (isValidRect(first, bounds)) return first;

  let p = pos;
  if (side > 0) {
    while (p < to && docText[p] === "\n") p++;
  } else {
    while (p > from && docText[p - 1] === "\n") p--;
  }
  if (p !== pos) {
    const moved = coordsAtPos(p, side);
    if (isValidRect(moved, bounds)) return moved;
  }
  const alt = coordsAtPos(p, side > 0 ? -1 : 1);
  return isValidRect(alt, bounds) ? alt : null;
}

/** 综合起止端点坐标与 DOM 选区矩形，得到可靠的屏幕选区范围 */
export function resolveSelectionRect(input: SelectionMeasureInput): SelectionRect | null {
  const { from, to, bounds, domRects } = input;
  if (from >= to) return null;

  const a = measureEdge(input, from, 1);
  const b = measureEdge(input, to, -1);
  if (a && b) return mergeValidRects([a, b], bounds);

  if (domRects) {
    const dom = mergeValidRects(domRects(), bounds);
    if (dom) return dom;
  }
  return mergeValidRects([a, b], bounds);
}
