/**
 * 大纲面板停靠位置与切换规则（不依赖 obsidian，供视图、插件和单元测试共用）。
 */

export type OutlineDock = "view" | "sidebar";

export type OutlineTipPlacement = "left" | "right" | "top" | "bottom";

export type OutlineEnsureVisibleReason = "locate" | "open-note";

export const OUTLINE_TIP_MIN_SIDE_SPACE = 340;
export const OUTLINE_TIP_MIN_VERTICAL_SPACE = 180;

export type ToggleOutlineAction = "open-inline" | "close-inline" | "open-sidebar" | "reveal-sidebar" | "close-sidebar";

/**
 * 为大纲行的悬停预览框选择弹出方向：
 * 优先按期望侧（视图内靠边侧栏的对侧）或剩余更宽的一侧；
 * 当左右两边都放不下时，改用下方或上方，避免宽侧栏 / 主面板下被视口裁掉。
 */
export function chooseOutlineTipPlacement(input: {
  rect: { left: number; right: number; top: number; bottom: number; width: number };
  viewport: { width: number; height: number };
  preferredSide: "left" | "right" | null;
  minSideSpace?: number;
  minVerticalSpace?: number;
}): OutlineTipPlacement {
  const { rect, viewport, preferredSide } = input;
  const minSide = input.minSideSpace ?? OUTLINE_TIP_MIN_SIDE_SPACE;
  const minVert = input.minVerticalSpace ?? OUTLINE_TIP_MIN_VERTICAL_SPACE;
  if (rect.width <= 0 || viewport.width <= 0) return preferredSide ?? "left";

  const spaceLeft = rect.left;
  const spaceRight = viewport.width - rect.right;
  const first: "left" | "right" = preferredSide ?? (spaceLeft >= spaceRight ? "left" : "right");
  const second: "left" | "right" = first === "left" ? "right" : "left";

  if ((first === "left" ? spaceLeft : spaceRight) >= minSide) return first;
  if ((second === "left" ? spaceLeft : spaceRight) >= minSide) return second;

  if (viewport.height <= 0) return "bottom";
  const spaceBelow = viewport.height - rect.bottom;
  const spaceAbove = rect.top;
  if (spaceBelow >= minVert || spaceBelow >= spaceAbove) return "bottom";
  return "top";
}

/**
 * 独立大纲视图操作节点前，是否需要切回并显示后台脑图标签页：
 * - 脑图已可见时无需切换；
 * - 打开备注编辑器需要在脑图画布里进行，始终切回；
 * - 普通定位 / 选中在大纲停靠主编辑区时留在大纲内（支持原地编辑），停靠侧边栏时照旧显示脑图。
 */
export function shouldRevealOutlineTarget(input: {
  targetShown: boolean;
  inMainArea: boolean;
  reason: OutlineEnsureVisibleReason;
}): boolean {
  if (input.targetShown) return false;
  if (input.reason === "open-note") return true;
  return !input.inMainArea;
}

/** 兼容旧版 data.json：缺少或异常值一律退回视图内停靠 */
export function normalizeOutlineDock(value: unknown): OutlineDock {
  return value === "sidebar" ? "sidebar" : "view";
}

/**
 * 决定侧边栏大纲绑定哪一个脑图视图：
 * - 当前活动视图是打开着的脑图时，切过去；
 * - 点进侧栏自身或切到非脑图标签页时，只要原脑图还开着就保持绑定；
 * - 原脑图关闭时，优先回退到可见的脑图，否则取第一个打开的脑图，都没有就返回 null（空态）。
 */
export function resolveSidebarTarget<T>(input: { current: T | null; active: T | null; openViews: readonly { view: T; shown: boolean }[] }): T | null {
  if (input.active !== null && input.openViews.some((x) => x.view === input.active)) return input.active;
  if (input.current !== null && input.openViews.some((x) => x.view === input.current)) return input.current;
  return input.openViews.find((x) => x.shown)?.view ?? input.openViews[0]?.view ?? null;
}

/** 命令 / 工具栏按钮「切换大纲面板」的下一步动作 */
export function planToggleOutline(input: { dock: OutlineDock; hasSidebarLeaf: boolean; sidebarShown: boolean; viewHasInlineOutline: boolean }): ToggleOutlineAction {
  if (input.dock === "view") return input.viewHasInlineOutline ? "close-inline" : "open-inline";
  if (!input.hasSidebarLeaf) return "open-sidebar";
  if (!input.sidebarShown) return "reveal-sidebar";
  return "close-sidebar";
}

/** 侧边栏视图关闭时是否要把 outlineOpen 置为 false（卸载插件、主动移回脑图、仍有其他副本时不改） */
export function shouldClearOutlineOpenOnSidebarClose(input: { unloading: boolean; movingDock: boolean; remainingSidebarLeaves: number; outlineOpen: boolean }): boolean {
  return !input.unloading && !input.movingDock && input.remainingSidebarLeaves === 0 && input.outlineOpen;
}
