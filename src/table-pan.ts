import type { Edge } from "./bar-drag";

type Bounds = Pick<DOMRect, "left" | "top" | "right" | "bottom">;

/** 都是窗口里的 CSS 像素。大格放不下时固定露出开头，避免来回跳。 */
export function tablePan(cell: Bounds, host: Bounds, inset: number, keyboardTop: number | null, bar?: { edge: Edge; rect: Bounds }) {
  let left = host.left + 8;
  let right = host.right - 8;
  let top = host.top + 8;
  let bottom = Math.min(host.bottom - inset, keyboardTop ?? Infinity) - 8;
  if (bar) {
    const { edge, rect } = bar;
    if (edge === "bottom") bottom = Math.min(bottom, rect.top - 8);
    if (edge === "top") top = Math.max(top, rect.bottom + 8);
    if (edge === "left") left = Math.max(left, rect.right + 8);
    if (edge === "right") right = Math.min(right, rect.left - 8);
  }
  function move(start: number, end: number, min: number, max: number): number {
    if (start < min || end - start > max - min) return min - start;
    return Math.min(0, max - end);
  }
  return { dx: move(cell.left, cell.right, left, right), dy: move(cell.top, cell.bottom, top, bottom) };
}
