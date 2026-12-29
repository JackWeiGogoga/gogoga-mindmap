/**
 * 鼠标悬停备注图标自动弹出备注窗口的纯状态机。
 * 负责打开延迟、离开缓冲期、图标/弹窗间平滑切换、点击转常驻、交互防误关及定时器清理。
 */

export const NOTE_HOVER_OPEN_DELAY = 220;
export const NOTE_HOVER_CLOSE_DELAY = 250;

/** 会阻塞悬停备注自动关闭和文档级 Esc 收起的浮层选择器（含表格全屏查看层） */
export const BLOCKING_OVERLAY_SELECTOR = ".menu, .mm-menu, .modal-container, .popover.hover-popover, .ggt-fs-layer";

export type PopoverMode = "click" | "hover";

export interface NoteHoverPopoverState {
  nodeId: string;
  mode: PopoverMode;
  editing: boolean;
}

export interface NoteHoverHooks {
  isEnabled: () => boolean;
  isCanvasBusy: () => boolean;
  canPreviewNode: (nodeId: string) => boolean;
  getPopover: () => NoteHoverPopoverState | null;
  isCloseBlocked: () => boolean;
  openHover: (nodeId: string) => void;
  closeHover: () => void;
  promoteToClick: () => void;
  setTimer?: (fn: () => void, ms: number) => number;
  clearTimer?: (id: number) => void;
  openDelay?: number;
  closeDelay?: number;
}

export class NoteHoverController {
  private openTimer: number | null = null;
  private pendingNodeId: string | null = null;
  private closeTimer: number | null = null;
  private hoveredIconNodeId: string | null = null;
  private suppressedNodeId: string | null = null;
  private inPopover = false;
  private interacting = false;

  private readonly setTimer: (fn: () => void, ms: number) => number;
  private readonly clearTimer: (id: number) => void;
  private readonly openDelay: number;
  private readonly closeDelay: number;

  constructor(private readonly hooks: NoteHoverHooks) {
    this.setTimer = hooks.setTimer ?? ((fn, ms) => window.setTimeout(fn, ms));
    this.clearTimer = hooks.clearTimer ?? ((id) => window.clearTimeout(id));
    this.openDelay = hooks.openDelay ?? NOTE_HOVER_OPEN_DELAY;
    this.closeDelay = hooks.closeDelay ?? NOTE_HOVER_CLOSE_DELAY;
  }

  hasPendingOpen(): boolean {
    return this.openTimer !== null;
  }

  cancelOpen(): void {
    if (this.openTimer !== null) {
      this.clearTimer(this.openTimer);
      this.openTimer = null;
    }
    this.pendingNodeId = null;
  }

  cancelClose(): void {
    if (this.closeTimer !== null) {
      this.clearTimer(this.closeTimer);
      this.closeTimer = null;
    }
  }

  /**
   * 弹窗关闭时清理定时器与弹窗内状态。
   * 故意保留 hoveredIconNodeId：悬停切换到节点 B 时会先关闭节点 A 的弹窗，此时鼠标仍在 B 的图标上。
   */
  onPopoverClosed(): void {
    this.cancelOpen();
    this.cancelClose();
    this.inPopover = false;
    this.interacting = false;
  }

  /** 彻底重置状态（销毁画布或关闭设置开关时调用）。 */
  reset(): void {
    this.onPopoverClosed();
    this.hoveredIconNodeId = null;
    this.suppressedNodeId = null;
  }

  /** 用户按 Esc 主动收起或取消时，忽略该图标随后可能补发的合成 pointerenter，直到鼠标离开该图标。 */
  dismiss(): void {
    const pop = this.hooks.getPopover();
    this.suppressedNodeId = this.pendingNodeId ?? this.hoveredIconNodeId ?? (pop?.mode === "hover" ? pop.nodeId : null);
    this.cancelOpen();
    this.cancelClose();
  }

  onIconEnter(nodeId: string, pointerType: string, buttons: number): void {
    if (pointerType !== "mouse") return;
    this.hoveredIconNodeId = nodeId;
    if (this.suppressedNodeId !== null) {
      if (this.suppressedNodeId === nodeId) return;
      this.suppressedNodeId = null;
    }
    if (!this.hooks.isEnabled()) return;

    const pop = this.hooks.getPopover();
    if (pop && (pop.mode === "click" || pop.editing)) {
      this.cancelOpen();
      return;
    }
    if (pop && pop.mode === "hover" && pop.nodeId === nodeId) {
      this.cancelClose();
      this.cancelOpen();
      return;
    }
    if (buttons !== 0 || this.hooks.isCanvasBusy() || !this.hooks.canPreviewNode(nodeId)) {
      this.cancelOpen();
      return;
    }

    this.cancelOpen();
    this.pendingNodeId = nodeId;
    this.openTimer = this.setTimer(() => {
      this.openTimer = null;
      this.pendingNodeId = null;
      if (this.hoveredIconNodeId !== nodeId) return;
      if (!this.hooks.isEnabled() || this.hooks.isCanvasBusy() || !this.hooks.canPreviewNode(nodeId)) return;
      const cur = this.hooks.getPopover();
      if (cur && (cur.mode === "click" || cur.editing)) return;
      if (cur && cur.mode === "hover" && cur.nodeId === nodeId) return;
      this.cancelClose();
      this.hooks.openHover(nodeId);
    }, this.openDelay);
  }

  onIconLeave(nodeId: string, pointerType: string): void {
    if (pointerType !== "mouse") return;
    if (this.hoveredIconNodeId === nodeId) this.hoveredIconNodeId = null;
    if (this.suppressedNodeId === nodeId) this.suppressedNodeId = null;
    if (this.pendingNodeId === nodeId) this.cancelOpen();
    const pop = this.hooks.getPopover();
    if (pop && pop.mode === "hover" && !pop.editing && pop.nodeId === nodeId && !this.inPopover && !this.interacting) {
      this.scheduleClose();
    }
  }

  onPopoverEnter(pointerType: string): void {
    if (pointerType !== "mouse") return;
    this.inPopover = true;
    this.cancelClose();
  }

  onPopoverLeave(pointerType: string): void {
    if (pointerType !== "mouse") return;
    this.inPopover = false;
    const pop = this.hooks.getPopover();
    if (!pop || pop.mode !== "hover" || pop.editing) return;
    if (this.hoveredIconNodeId === pop.nodeId || this.interacting) return;
    this.scheduleClose();
  }

  onPopoverPointerDown(promote: boolean): void {
    const pop = this.hooks.getPopover();
    if (!pop || pop.mode !== "hover") return;
    this.cancelClose();
    if (promote) {
      this.interacting = false;
      this.hooks.promoteToClick();
    } else {
      this.interacting = true;
    }
  }

  onPopoverPointerUp(): void {
    if (!this.interacting) return;
    this.interacting = false;
    const pop = this.hooks.getPopover();
    if (!pop || pop.mode !== "hover" || pop.editing) return;
    if (!this.inPopover && this.hoveredIconNodeId !== pop.nodeId) {
      this.scheduleClose();
    }
  }

  onIconClick(nodeId: string): "promoted" | "normal" {
    if (this.suppressedNodeId === nodeId) this.suppressedNodeId = null;
    this.cancelOpen();
    const pop = this.hooks.getPopover();
    if (pop && pop.mode === "hover" && !pop.editing && pop.nodeId === nodeId) {
      this.cancelClose();
      this.hooks.promoteToClick();
      return "promoted";
    }
    return "normal";
  }

  onCanvasLeave(pointerType: string): void {
    if (pointerType !== "mouse") return;
    this.hoveredIconNodeId = null;
    this.suppressedNodeId = null;
    this.inPopover = false;
    this.cancelOpen();
    const pop = this.hooks.getPopover();
    if (pop && pop.mode === "hover" && !pop.editing && !this.interacting) {
      this.scheduleClose();
    }
  }

  onCanvasPointerActivity(insidePopoverOrOwnIcon: boolean, pointerType: string): void {
    if (pointerType !== "mouse" || insidePopoverOrOwnIcon) return;
    const pop = this.hooks.getPopover();
    if (!pop || pop.mode !== "hover" || pop.editing) return;
    if (this.inPopover || this.hoveredIconNodeId === pop.nodeId || this.interacting) return;
    if (this.closeTimer === null && !this.hooks.isCloseBlocked()) {
      this.scheduleClose();
    }
  }

  private scheduleClose(): void {
    this.cancelClose();
    this.closeTimer = this.setTimer(() => {
      this.closeTimer = null;
      const pop = this.hooks.getPopover();
      if (!pop || pop.mode !== "hover" || pop.editing) return;
      if (this.inPopover || this.hoveredIconNodeId === pop.nodeId || this.interacting) return;
      if (this.hooks.isCloseBlocked()) return;
      this.hooks.closeHover();
    }, this.closeDelay);
  }
}
