/**
 * 标签页级「选中节点时显示浮动工具栏」状态规则（不依赖 obsidian，供视图、插件和单元测试共用）。
 */

export function resolveTabNodebar(tab: boolean | null, fallback: boolean): boolean {
  return tab ?? fallback;
}

export function readTabNodebarState(state: unknown, current: boolean | null): boolean | null {
  const v = (state as { nodebar?: unknown } | null)?.nodebar;
  return typeof v === "boolean" ? v : current;
}

export function writeTabNodebarState(state: Record<string, unknown>, tab: boolean | null): Record<string, unknown> {
  if (tab !== null) state.nodebar = tab;
  return state;
}

export function withTabState(
  base: Record<string, unknown>,
  tab: { follow?: boolean | null; nodebar?: boolean | null },
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...base };
  if (typeof tab.follow === "boolean") next.follow = tab.follow;
  if (typeof tab.nodebar === "boolean") next.nodebar = tab.nodebar;
  return next;
}
