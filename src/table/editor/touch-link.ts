/**
 * 触屏上点击 / 长按链接单元格的纯逻辑判断（不依赖 Obsidian，随 src/editor 同步到脑图）。
 * 轻点链接仍照常跳转；只有触屏（pointerType === "touch"）按下链接进入长按判定，
 * 达到阈值后抑制系统上下文菜单与松手后的跳转 click。
 */

/** 单元格内按「链接单元格」处理的元素（排除标签与脚注链接） */
export const TOUCH_LINK_SELECTOR = "a:not(.tag):not(.footnote-link)";

export type CellPointerAction = "ignore" | "touch-link" | "touch-cell" | "pointer-cell";

/**
 * 判断单元格 pointerdown 应走哪条路径：
 * - `.tag`、复选框、脚注链接等交互控件一律忽略（交回各自事件处理）
 * - 链接上只有触屏进入 touchStart(onLink=true)，鼠标/手写笔保持忽略
 * - 普通区域按是否触屏分流
 */
export function classifyCellPointerDown(hit: {
  pointerType: string;
  inLink: boolean;
  inInteractive: boolean;
}): CellPointerAction {
  if (hit.inInteractive) return "ignore";
  if (hit.inLink) return hit.pointerType === "touch" ? "touch-link" : "ignore";
  return hit.pointerType === "touch" ? "touch-cell" : "pointer-cell";
}

/** 触屏按下期间或长按刚触发后的短窗口内，拦下系统/WebView 补发的 contextmenu（不拦鼠标右键） */
export function shouldSuppressTouchContextMenu(
  now: number,
  touchActive: boolean,
  longPressAt: number,
  pointerType?: string,
  windowMs = 1000,
): boolean {
  if (pointerType === "mouse") return false;
  return touchActive || now - longPressAt < windowMs;
}

/** 长按生效后松手时，是否需要拦下紧跟着的 touchend / click（兼容 WebKit 与 Chromium 两种事件顺序） */
export function shouldSuppressPostLongPress(now: number, active: boolean, until: number): boolean {
  return active || now < until;
}

/** 触屏单格菜单顶部是否显示「编辑单元格」 */
export function shouldShowTouchEditCell(opts: {
  touched: boolean;
  multi: boolean;
  readonly: boolean;
  fx: boolean;
  onLink: boolean;
  cellHasLink: boolean;
}): boolean {
  return opts.touched && !opts.multi && !opts.readonly && !opts.fx && (opts.onLink || opts.cellHasLink);
}
