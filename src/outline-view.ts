/**
 * 停靠在 Obsidian 侧边栏里的「脑图大纲 / 备注」独立视图（#104）。
 * 动态绑定当前活动的脑图视图：点进侧栏自身或切到非脑图标签页时保留原绑定，所有脑图关闭后显示空态提示。
 */

import { ItemView, setIcon, setTooltip, type WorkspaceLeaf } from "obsidian";
import { t } from "./i18n";
import type MindMapPlugin from "./main";
import type { MindNode } from "./model";
import { OutlinePanel, type OutlineTab } from "./outline";
import { resolveSidebarTarget, shouldRevealOutlineTarget, type OutlineEnsureVisibleReason } from "./outline-dock";
import type { MindMapView } from "./view";

export const VIEW_TYPE_MINDMAP_OUTLINE = "gogoga-mindmap-outline";

export class OutlineSidebarView extends ItemView {
  private target: MindMapView | null = null;
  private panel: OutlinePanel | null = null;
  private tab: OutlineTab = "outline";
  private hasBoundOnce = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private plugin: MindMapPlugin,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_MINDMAP_OUTLINE;
  }

  getDisplayText(): string {
    return t("outline.sidebarTitle");
  }

  getIcon(): string {
    return "list-tree";
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("mm-outline-sidebar-view");
    this.plugin.applyEmbedToolbar(this.contentEl.ownerDocument);
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.panel?.updateTips());
      this.resizeObserver.observe(this.contentEl);
    }
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.syncTarget()));
    this.registerEvent(this.app.workspace.on("layout-change", () => this.syncTarget()));
    this.syncTarget(this.plugin.consumePendingSidebarTarget());
    await Promise.resolve();
  }

  async onClose(): Promise<void> {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearPanel();
    this.target = null;
    this.plugin.onSidebarOutlineClosed(this);
    await Promise.resolve();
  }

  getTarget(): MindMapView | null {
    return this.target;
  }

  getTab(): OutlineTab {
    return this.tab;
  }

  commitEdit(): void {
    this.panel?.commitRename(false, false);
  }

  commitEditFor(view: MindMapView): void {
    if (this.target === view) this.panel?.commitRename(false, false);
  }

  refresh(): void {
    this.panel?.refresh();
  }

  onTargetRender(view: MindMapView): void {
    if (this.target === view) this.panel?.refresh();
  }

  onTargetSelection(view: MindMapView, primary: MindNode | null): void {
    if (this.target === view) this.panel?.syncSelection(primary);
  }

  onMindMapReady(view: MindMapView): void {
    if (!this.target || this.plugin.activeMindMapView() === view) this.syncTarget();
  }

  onMindMapClosed(view: MindMapView): void {
    if (this.target !== view) return;
    this.target = null;
    this.clearPanel();
    this.syncTarget();
  }

  bindView(view: MindMapView, preferredTab?: OutlineTab): void {
    if (!view.isAlive()) {
      this.syncTarget();
      return;
    }
    if (this.target === view && (!preferredTab || preferredTab === this.tab) && this.panel) {
      this.panel.refresh();
      const canvas = view.getCanvas();
      if (canvas) this.panel.syncSelection(canvas.getPrimary());
      return;
    }
    this.mountTarget(view, preferredTab);
  }

  syncTarget(preferred?: { view: MindMapView; tab?: OutlineTab } | null): void {
    if (preferred?.view.isAlive()) {
      this.mountTarget(preferred.view, preferred.tab);
      return;
    }
    const next = resolveSidebarTarget({
      current: this.target,
      active: this.plugin.activeMindMapView(),
      openViews: this.plugin.openMindMapViews(),
    });
    if (next === this.target) {
      if (next === null && !this.contentEl.firstElementChild) this.mountTarget(null);
      else if (next !== null) this.panel?.updateTips();
      return;
    }
    this.mountTarget(next);
  }

  private clearPanel(): void {
    this.panel?.commitRename(false, false);
    this.panel?.destroy();
    this.panel = null;
    this.contentEl.replaceChildren();
  }

  private mountTarget(view: MindMapView | null, preferredTab?: OutlineTab): void {
    this.clearPanel();
    this.target = view;
    if (!view) {
      this.renderEmpty();
      return;
    }
    const canvas = view.getCanvas();
    if (!canvas) {
      this.target = null;
      this.renderEmpty();
      return;
    }
    const initialTab = preferredTab ?? (this.hasBoundOnce ? this.tab : view.getOutlineTab());
    this.tab = initialTab;
    this.hasBoundOnce = true;
    const host = this.contentEl.createDiv({ cls: "mm-outline-sidebar-host" });
    this.panel = new OutlinePanel(host, canvas, () => void this.plugin.closeSidebarOutline(), {
      sync: () => this.plugin.settings.outlineFoldSync,
      setSync: (on) => {
        this.plugin.settings.outlineFoldSync = on;
        void this.plugin.saveSettings();
        this.plugin.refreshOutlines();
      },
      folded: view.getOutlineFolded(),
      edge: () => this.plugin.settings.outlineReveal === "edge",
      dock: "sidebar",
      onToggleDock: () => void this.plugin.moveOutlineToView(view, this.tab),
      ensureVisible: (reason = "locate") => this.ensureTargetVisible(view, reason),
      tab: this.tab,
      onTab: (tab) => {
        this.tab = tab;
        view.setOutlineTab(tab);
      },
    });
    this.panel.syncSelection(canvas.getPrimary());
  }

  private renderEmpty(): void {
    const box = this.contentEl.createDiv({ cls: "mm-outline mm-outline-sidebar-host is-empty" });
    const header = box.createDiv({ cls: "mm-outline-header is-empty-header" });
    header.createDiv({ cls: "mm-outline-empty-title", text: t("outline.sidebarTitle") });
    const tools = header.createDiv({ cls: "mm-outline-tools" });
    const dock = tools.createEl("button", { cls: "mm-tool mm-outline-dock" });
    dock.type = "button";
    setIcon(dock, "arrow-down-left");
    setTooltip(dock, t("outline.toView"), { placement: "left", delay: 150 });
    dock.addEventListener("click", () => void this.plugin.moveOutlineToView(null, this.tab));
    const close = tools.createEl("button", { cls: "mm-tool mm-outline-close" });
    close.type = "button";
    setIcon(close, "x");
    setTooltip(close, t("outline.close"), { placement: "left", delay: 150 });
    close.addEventListener("click", () => void this.plugin.closeSidebarOutline());
    box.createDiv({ cls: "mm-outline-empty is-sidebar-empty", text: t("outline.noMindMap") });
  }

  private ensureTargetVisible(view: MindMapView, reason: OutlineEnsureVisibleReason = "locate"): Promise<void> | undefined {
    const shouldReveal = shouldRevealOutlineTarget({
      targetShown: view.containerEl.isShown(),
      inMainArea: this.leaf.getRoot() === this.app.workspace.rootSplit,
      reason,
    });
    if (!shouldReveal) return undefined;
    return this.app.workspace.revealLeaf(view.leaf).then(
      () =>
        new Promise<void>((resolve) => {
          (view.containerEl.win ?? window).requestAnimationFrame(() => resolve());
        }),
    );
  }
}
