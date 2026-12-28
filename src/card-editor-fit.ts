export interface CardBodyMetrics {
  hasOverflowClass: boolean;
  scrollHeight: number;
  clientHeight: number;
  scrollTop: number;
}

export interface ScrollerMetrics {
  clientHeight: number;
  scrollHeight: number;
  scrollTop: number;
}

export interface CardEditorFitInput {
  minH: number;
  maxH: number;
  currentH: number;
  scrollers: readonly ScrollerMetrics[];
  userScrolled: boolean;
}

export interface CardEditorFitResult {
  height: number | null;
  resetScroll: boolean;
}

/** 卡片本来就装不下：除了渐隐类，也覆盖已滚到底部（is-overflow 被撤掉）但仍存在溢出或滚动偏移的情况 */
export function isCardOverflowing(card: CardBodyMetrics): boolean {
  return card.hasOverflowClass || card.scrollTop > 0 || card.scrollHeight > card.clientHeight + 1;
}

/** 计算从非溢出卡片进入的编辑框高度：只长不缩，不超过 maxH；用户主动滚过后保持不跳 */
export function computeCardEditorFit(input: CardEditorFitInput): CardEditorFitResult {
  const { minH, maxH, currentH, scrollers, userScrolled } = input;
  if (!scrollers.length) return { height: null, resetScroll: false };
  const scrolledTop = scrollers.some((s) => s.scrollTop > 0);
  if (userScrolled && scrolledTop) return { height: null, resetScroll: false };
  const need = Math.max(currentH, ...scrollers.map((s) => currentH - s.clientHeight + s.scrollHeight));
  const cap = Math.max(currentH, Math.floor(maxH));
  const target = Math.min(cap, Math.max(Math.ceil(minH), Math.ceil(need), currentH));
  const height = target > currentH ? target : null;
  const fitsWithinCap = Math.ceil(need) <= cap;
  const resetScroll = !userScrolled && scrolledTop && fitsWithinCap;
  return { height, resetScroll };
}

/** 区分程序自动滚动（CM6 scrollIntoView）与用户主动滚动；回到顶部或无滚动空间时解锁 */
export function nextUserScrolled(prev: boolean, maxScrollTop: number, userInputActive: boolean): boolean {
  if (maxScrollTop <= 0) return false;
  if (userInputActive) return true;
  return prev;
}

export interface PopoverResizeInput {
  startW: number;
  startH: number;
  deltaX: number;
  deltaY: number;
  scale: number;
  left: number;
  top: number;
  hostW: number;
  hostH: number;
  minW?: number;
  minH?: number;
  margin?: number;
  bottomCover?: number;
}

export interface PopoverResizeResult {
  width: number;
  height: number;
}

/** 按编辑框当前缩放比例将屏幕拖拽增量换算为 CSS 宽高，并夹紧在画布可见范围内 */
export function computePopoverResize(input: PopoverResizeInput): PopoverResizeResult {
  const s = Number.isFinite(input.scale) && input.scale > 0 ? input.scale : 1;
  const minW = input.minW ?? 160;
  const minH = input.minH ?? 48;
  const margin = input.margin ?? 8;
  const bottomCover = Math.max(0, input.bottomCover ?? 0);
  const rawW = input.startW + input.deltaX / s;
  const rawH = input.startH + input.deltaY / s;
  const availW = (input.hostW - margin - input.left) / s;
  const availH = (input.hostH - margin - bottomCover - input.top) / s;
  const maxW = Math.max(minW, Math.min(availW, (input.hostW - margin * 2) / s));
  const maxH = Math.max(minH, Math.min(availH, (input.hostH - margin * 2 - bottomCover) / s));
  return {
    width: Math.round(Math.max(minW, Math.min(maxW, rawW))),
    height: Math.round(Math.max(minH, Math.min(maxH, rawH))),
  };
}
