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

/** 移动端开启悬浮导航时，表头与悬浮导航按钮之间留出的间距 */
export const FLOATING_NAV_GAP = 4;

export interface RectBox {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface FloatingHeaderInput {
  mobile: boolean;
  hiddenNav: boolean;
  outer: RectBox;
  header: {
    rect: RectBox;
    position: string;
    display: string;
    visibility: string;
    opacity: number;
    translateY: number;
    controls?: readonly RectBox[];
  } | null;
  extraGap?: number;
}

/** 从 computed transform（matrix / matrix3d）中解析纵向位移 translateY */
export function parseTranslateY(transform: string): number {
  const s = transform.trim();
  if (!s || s === "none") return 0;
  const m2 = s.match(/^matrix\(([^)]+)\)$/);
  if (m2) {
    const parts = m2[1].split(",").map((v) => parseFloat(v.trim()));
    return parts.length === 6 && Number.isFinite(parts[5]) ? parts[5] : 0;
  }
  const m3 = s.match(/^matrix3d\(([^)]+)\)$/);
  if (m3) {
    const parts = m3[1].split(",").map((v) => parseFloat(v.trim()));
    return parts.length === 16 && Number.isFinite(parts[13]) ? parts[13] : 0;
  }
  return 0;
}

/**
 * 计算移动端盖在滚动容器顶部的浮动/固定 .view-header（含其可见按钮）底边位置；
 * 常规文档流、已隐藏、不与当前滚动容器相交或位于容器下半区时返回 0
 */
export function floatingHeaderBottom(input: FloatingHeaderInput): number {
  const { mobile, hiddenNav, outer, header } = input;
  if (!mobile || hiddenNav || !header || outer.height <= 0 || outer.width <= 0) return 0;
  if (header.display === "none" || header.visibility === "hidden" || header.rect.height <= 0 || header.rect.width <= 0) return 0;
  if (Number.isFinite(header.opacity) && header.opacity <= 0.01 && Math.abs(header.translateY) <= 0.5) return 0;
  if (header.position !== "fixed" && header.position !== "absolute" && header.position !== "sticky") return 0;
  if (header.rect.right <= outer.left + 1 || header.rect.left >= outer.right - 1) return 0;
  // 刚移除 is-hidden-nav 时 transform 仍在向上收起的过渡态中：扣除负向位移得到目标位置
  const ty = Number.isFinite(header.translateY) && header.translateY < 0 ? header.translateY : 0;
  const top = header.rect.top - ty;
  let bottom = header.rect.bottom - ty;
  if (header.controls) {
    for (const c of header.controls) {
      if (c.width > 0 && c.height > 0 && c.right > outer.left + 1 && c.left < outer.right - 1) {
        const cb = c.bottom - ty;
        if (cb > bottom) bottom = cb;
      }
    }
  }
  if (bottom <= outer.top + 1 || top >= outer.top + outer.height * 0.5) return 0;
  const gap = Number.isFinite(input.extraGap) ? Math.max(0, Math.min(24, input.extraGap ?? 0)) : 0;
  return bottom + gap;
}

/** 移动端滚动容器顶边伸入状态栏安全区或浮动导航区域时，返回需要往下让出的距离（全屏弹窗等已在安全区之下时返回 0） */
export function stickyTopInset(mobile: boolean, outerTop: number, outerHeight: number, safeTop: number, overlayBottom = 0): number {
  if (!mobile || outerHeight <= 0 || outerTop < -1) return 0;
  const safe = Number.isFinite(safeTop) ? Math.max(0, Math.min(120, safeTop)) : 0;
  const overlay = Number.isFinite(overlayBottom) ? Math.max(0, Math.min(240, overlayBottom)) : 0;
  const targetTop = Math.max(safe, overlay);
  if (outerTop >= targetTop) return 0;
  return Math.min(targetTop - outerTop, Math.max(0, outerHeight * 0.5));
}
