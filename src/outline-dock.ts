/**
 * 大纲面板停靠位置与切换规则（不依赖 obsidian，供视图、插件和单元测试共用）。
 */

export type OutlineDock = "view" | "sidebar";

export type ToggleOutlineAction = "open-inline" | "close-inline" | "open-sidebar" | "reveal-sidebar" | "close-sidebar";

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
