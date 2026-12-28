/**
 * 准备并挂载全屏表格覆盖层：
 * - 移动端若焦点还在输入框 / 正文编辑器里，先 blur 收起软键盘和编辑工具条
 * - 必须在插进 body 之前设好 data-covers-native-chrome 和 data-ignore-swipe，
 *   Obsidian 1.16+ 的 MutationObserver 才会当帧隐藏手机原生顶/底栏并禁用侧栏滑动手势
 */
export interface FullscreenLayerEl {
  className: string;
  tabIndex: number;
  dataset: Record<string, string | undefined>;
}

export interface FullscreenLayerDoc<E extends FullscreenLayerEl = FullscreenLayerEl> {
  body: {
    classList: { contains(token: string): boolean };
    appendChild(node: E): E;
  };
  activeElement: { matches?(selector: string): boolean; blur?(): void } | null;
  createElement(tag: "div"): E;
}

export function mountFullscreenLayer<E extends FullscreenLayerEl>(doc: FullscreenLayerDoc<E>): E {
  const focused = doc.activeElement;
  if (doc.body.classList.contains("is-mobile") && focused?.matches?.("input, textarea, [contenteditable='true']")) {
    focused.blur?.();
  }
  const layer = doc.createElement("div");
  layer.className = "ggt-fs-layer";
  layer.tabIndex = -1;
  // Obsidian 的侧栏手势看到这个就不启动：在全屏表格里横向滑动不会把侧栏拉出来
  layer.dataset.ignoreSwipe = "true";
  // Obsidian 1.16+ 手机原生顶/底栏：必须在插进 body 之前设上，MutationObserver 才会当帧隐藏原生栏
  layer.dataset.coversNativeChrome = "true";
  doc.body.appendChild(layer);
  return layer;
}
