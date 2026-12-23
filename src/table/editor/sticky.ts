/**
 * 表头吸顶的纯计算逻辑（不依赖 DOM，方便单元测试）：
 * - 挑选真正负责上下滚动的外层容器，并在短笔记变长后允许重新绑定
 * - 判断是否使用 CSS 滚动驱动动画，以及运行期动画失效时是否回退到 JS 位移
 * - 计算移动端顶部安全区避让偏移
 */

export interface ScrollCandidate {
  scrollHeight: number;
  clientHeight: number;
  scrollWidth: number;
  clientWidth: number;
  primary?: boolean;
}

/** 仅用于横向滚动的包装层在有滚动条或边距溢出时，纵向可能多出少量像素；超过此值视为真正可上下滚动 */
const MINOR_VERTICAL_BLEED = 24;

/**
 * 从内到外候选的滚动容器列表里挑出负责上下滚动的那一层：
 * - 跳过「不是主滚动容器、纵向溢出不超过 24px、且明显横向可滚」的包装层，记住第一个作为保底
 * - 找不到真正上下滚动的容器时，优先返回首个主滚动容器（cm-scroller / markdown-preview-view / ggt-fs-body），否则返回保底或首个候选
 */
export function pickOuterScroller(candidates: readonly ScrollCandidate[]): number {
  if (!candidates.length) return -1;
  let firstPrimary = -1;
  let fallback = -1;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (firstPrimary < 0 && c.primary) firstPrimary = i;
    const vy = c.scrollHeight - c.clientHeight;
    if (vy <= 1) continue;
    if (!c.primary && vy <= MINOR_VERTICAL_BLEED && c.scrollWidth - c.clientWidth > 1) {
      if (fallback < 0) fallback = i;
      continue;
    }
    return i;
  }
  return fallback >= 0 ? fallback : firstPrimary >= 0 ? firstPrimary : 0;
}

/** 当前绑定的滚动容器为空或暂时还不能明显上下滚动时，允许后续重新查找 */
export function shouldRebindOuter(current: ScrollCandidate | null): boolean {
  return !current || current.scrollHeight - current.clientHeight <= MINOR_VERTICAL_BLEED;
}

/** 能否使用 CSS 滚动驱动动画：移动端与减弱动画模式统一走 JS 位移，避免 WebView 合成/作用域差异导致表头不动 */
export function canUseScrollDriven(opts: {
  mobile: boolean;
  reducedMotion: boolean;
  supportsAnimTimeline: boolean;
  supportsScrollTimeline: boolean;
  supportsAnimRangePx: boolean;
}): boolean {
  return !opts.mobile && !opts.reducedMotion && opts.supportsAnimTimeline && opts.supportsScrollTimeline && opts.supportsAnimRangePx;
}

/** 运行期检测滚动驱动动画是否失效：表格已明显滚过顶端，但表头实际位移远小于应有偏移 */
export function isScrollDrivenBroken(offset: number, actualShift: number): boolean {
  return offset >= 24 && actualShift < Math.min(8, offset * 0.25);
}

/** 移动端滚动容器顶边伸入状态栏安全区时，返回需要往下让出的距离（全屏弹窗等已在安全区之下时返回 0） */
export function stickyTopInset(mobile: boolean, outerTop: number, outerHeight: number, safeTop: number): number {
  if (!mobile || outerHeight <= 0 || outerTop < -1) return 0;
  const safe = Number.isFinite(safeTop) ? Math.max(0, Math.min(120, safeTop)) : 0;
  return outerTop < safe ? safe - outerTop : 0;
}
