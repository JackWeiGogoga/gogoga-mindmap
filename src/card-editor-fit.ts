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
