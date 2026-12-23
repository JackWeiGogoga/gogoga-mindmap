/** 触屏松手瞬间打开菜单后，拦截同一次触摸残留兼容点击的保护窗口（毫秒） */
export const TOUCH_MENU_GUARD_MS = 500;

export interface TouchMenuGuard {
  /** 菜单上收到新的按下或键盘操作后放行后续点击 */
  arm(): void;
  /** 是否应拦截当前鼠标/点击事件（打开菜单的同一次触摸尚未产生新的按下，且仍在保护窗口内） */
  shouldBlock(now: number): boolean;
}

export function createTouchMenuGuard(openedAt: number, windowMs = TOUCH_MENU_GUARD_MS): TouchMenuGuard {
  let armed = false;
  return {
    arm() {
      armed = true;
    },
    shouldBlock(now: number) {
      return !armed && now - openedAt < windowMs;
    },
  };
}

/** 计算触屏手柄的避让区间：仅在手柄尺寸有效且与可视区域有交集时返回，避免把菜单锚到屏幕外 */
export function handleAvoidBox(
  rect: { top: number; bottom: number; width: number; height: number },
  viewTop: number,
  viewBottom: number,
): { top: number; bottom: number } | undefined {
  if (rect.width <= 0 || rect.height <= 0) return undefined;
  if (rect.bottom <= viewTop || rect.top >= viewBottom) return undefined;
  return { top: rect.top, bottom: rect.bottom };
}
