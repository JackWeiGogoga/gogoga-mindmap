import { HoverPopover, type KeymapEventHandler, Menu, normalizePath, Notice, Platform, resolveSubpath, Scope, TextFileView, TFile, View, type ViewStateResult, WorkspaceLeaf } from "obsidian";
import { mergeLayout, nodebarDefault, TOOLBAR_DEFAULT } from "./bar-layout";
import { readTabNodebarState, resolveTabNodebar, writeTabNodebarState } from "./tab-nodebar";
import { buildSvg, pdfHtml, pdfLandscape, svgToPdf, svgToPng } from "./export";
import { describeExportLost, docToXmind, packXmind } from "./xmind-export";
import { loadXmindImage } from "./xmind-images";
import { getImageMaxWidth } from "./inline";
import { canExportPdf, type ExportExt, printMobilePdf, saveExport } from "./export-save";
import { mergeExternal, preserveFormat } from "./merge";
import { confirmBox } from "./confirm";
import { normalizeEditCaret } from "./edit-caret";
import type { DiagOrigin } from "./diag";
import { under } from "./review/service";
import { blankBeforeNodeTables } from "./node-table";
import { type MapReviewDriver, MindMapCanvas, NodeCommand } from "./canvas";
import { applyBlockId, type BlockCandidate, collectBlockIds, extractBlocks, generateBlockId } from "./link-rank";
import { formatInterval, type Grade } from "./review/core/schedule";
import { Session } from "./review/core/session";
import { deckIdOf, extractCards } from "./review/mindmap-cards";
import { MARKDOWN_ICON, MINDMAP_ICON } from "./icon";
import { parseColorList, type InlineFormat } from "./format";
import { t } from "./i18n";
import { OutlinePanel, type OutlineTab } from "./outline";
import { History } from "./history";
import { editorChange } from "./editor-push-core";
import { Transaction } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { isStructure, Structure } from "./layout";
import { blankAfterQuotedNotes, frontmatterValue, lineOfPath, parseMarkdown, parseNodeColors, matchLine, pathAtLine, serializeMarkdown, setFrontmatterValue, strippedMarkerRenames } from "./markdown";
import { findByPath, pathOf, walk, type MindDoc, type MindNode, adoptIds } from "./model";
import type { EdgeOptions, ThemeId } from "./theme";
import { validFraction } from "./bar-drag";
import { BACKGROUND_KEY, edgeFromFrontmatter, isThemeId } from "./theme";
import type MindMapPlugin from "./main";
import type { ExcerptTarget } from "./pdf-excerpt";
import { indentString, type SavedViewport, ToolbarPosition } from "./settings";
import { maxHeading } from "./heading-limit";

/**
 * 脑图视图的类型名。一直用的是 "mindmap"，但 Mind Map（lynchjames）等插件也叫这个名字：
 * 它先加载时 Obsidian 不让重复登记，整个插件会加载失败（#34）。那时改用 gogoga-mindmap（main.ts 里登记时决定）
 */
export let VIEW_TYPE_MINDMAP = "mindmap";
export const VIEW_TYPE_MINDMAP_FALLBACK = "gogoga-mindmap";
export function useFallbackViewType(): void {
  VIEW_TYPE_MINDMAP = VIEW_TYPE_MINDMAP_FALLBACK;
}

/** 折叠着的节点路径串，比较折叠状态有没有变 */
function foldedSignature(doc: MindDoc): string {
  const out: string[] = [];
  walk(doc.root, (n) => {
    if (n.folded) out.push(pathOf(n));
  });
  return out.join("\n");
}

/** 脑图里大纲面板的默认 / 最小宽度 */
const OUTLINE_DEFAULT_WIDTH = 260;
const OUTLINE_MIN_WIDTH = 180;

export class MindMapView extends TextFileView implements ExcerptTarget {
  /** 页面预览（hover-link）需要宿主提供这个字段 */
  hoverPopover: HoverPopover | null = null;
  private canvas: MindMapCanvas | null = null;
  private outline: OutlinePanel | null = null;
  /** 大纲自己的折叠状态（#49），关掉再开面板还在 */
  private outlineFolded = new Set<string>();
  private outlineTab: OutlineTab = "outline";
  private outlineHost: HTMLElement | null = null;
  private history = new History();
  private doc: MindDoc | null = null;
  /** 这个标签页跟不跟随当前笔记（#56）；null 是没单独设过，按设置里的默认。记在标签页的状态里（重开 Obsidian 还在） */
  follow: boolean | null = null;
  /** 这个标签页选中节点时显不显示浮动工具栏（#114）；null 是没单独设过，按设置里的默认。记在标签页的状态里（重开 Obsidian 还在） */
  nodebar: boolean | null = null;

  followsActive(): boolean {
    return this.follow ?? this.plugin.settings.followActiveNote;
  }

  showsNodebar(): boolean {
    return resolveTabNodebar(this.nodebar, this.plugin.settings.showNodebar);
  }

  setTabNodebar(on: boolean): boolean {
    this.nodebar = on;
    this.app.workspace.requestSaveLayout();
    this.canvas?.refreshNodebar();
    return this.showsNodebar();
  }

  toggleTabNodebar(): boolean {
    return this.setTabNodebar(!this.showsNodebar());
  }

  getState(): Record<string, unknown> {
    const s = super.getState();
    if (this.follow !== null) s.follow = this.follow;
    return writeTabNodebarState(s, this.nodebar);
  }

  async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const f = (state as { follow?: unknown } | null)?.follow;
    if (typeof f === "boolean") this.follow = f;
    this.nodebar = readTabNodebarState(state, this.nodebar);
    await super.setState(state, result);
    this.canvas?.updateFollowButton();
    this.canvas?.refreshNodebar();
  }

  constructor(leaf: WorkspaceLeaf, private plugin: MindMapPlugin) {
    super(leaf);
    // 文件在外部被改动时不要 Obsidian 按字符合并（两边改同一行会拼成一团），由 setViewData 按行合并、冲突时保留脑图的
    (this as unknown as { isPlaintext: boolean }).isPlaintext = false;
    // 读完文件时视图已经换了别的文件，晚到的内容不能留下（#30）
    this.guardLoads();
    // 视图激活时 ⌘F 归我们，否则会被 Obsidian 的「搜索当前文件」截走
    this.scope = new Scope(this.app.scope);
    this.scope.register(["Mod"], "f", () => {
      this.canvas?.openSearch();
      return false;
    });
    this.scope.register(["Mod"], "k", () => {
      void this.canvas?.linkSelectedToNote();
      return false;
    });
    // ⌘↵ 插入父节点（XMind 的习惯）。全局的 ⌘↵ 是「在新标签页打开链接」，按键根本到不了画布，
    // 只能在视图的 Scope 里截；用户自己把 ⌘↵ 绑给了本插件别的命令就执行那个
    this.scope.register(["Mod"], "Enter", (ev) => {
      const own = this.plugin.ownHotkeyCommand(ev);
      const commands = (this.app as unknown as { commands?: { executeCommandById?: (id: string) => boolean } }).commands;
      if (own && own !== `${this.plugin.manifest.id}:insert-parent` && commands?.executeCommandById) commands.executeCommandById(own);
      else this.canvas?.handleModEnter(ev);
      return false;
    });
    // ⌘B / ⌘I 是 Obsidian 编辑器「加粗 / 斜体」的默认热键，在脑图里也会被它截走（然后因为没有编辑器什么都不做），
    // 得在这里截下来自己处理；用户把这两个键绑给了本插件的命令就执行那个
    for (const [k, kind] of [["b", "bold"], ["i", "italic"]] as const) {
      this.scope.register(["Mod"], k, (ev) => {
        const own = this.plugin.ownHotkeyCommand(ev);
        const commands = (this.app as unknown as { commands?: { executeCommandById?: (id: string) => boolean } }).commands;
        if (own && commands?.executeCommandById) commands.executeCommandById(own);
        else this.canvas?.formatText({ kind });
        return false;
      });
    }
    // ⌘L（任务复选框）、⌘]（概要）在 Obsidian 编辑器里有默认热键（切换待办、缩进），会先被截走：
    // 焦点在画布上时归我们，在备注编辑框、搜索框这些输入框里照常交给 Obsidian。
    // ⌘L 是命令 toggle-task 没绑键时的键：用户给它绑了别的键后，⌘L 不再切换任务，交还 Obsidian
    for (const [k, cmd] of [["l", "task"], ["]", "summary"]] as const) {
      this.scope.register(["Mod"], k, (ev) => {
        const own = this.plugin.ownHotkeyCommand(ev);
        const commands = (this.app as unknown as { commands?: { executeCommandById?: (id: string) => boolean } }).commands;
        if (cmd === "task" && this.plugin.isTaskKey(ev)) return this.canvas?.handleScopeKey(ev, cmd) ?? true;
        if (cmd === "task" && !own) return true;
        if (own && commands?.executeCommandById) {
          commands.executeCommandById(own);
          return false;
        }
        return this.canvas?.handleScopeKey(ev, cmd) ?? true;
      });
    }
  }

  private jumpBackScope: KeymapEventHandler | null = null;
  private jumpForwardScope: KeymapEventHandler | null = null;

  /** 仅在跳转栈非空时在视图 Scope 注册 ⌘⌥← / ⌘⌥→；栈空时注销，避免拦住 Obsidian 原生跨文件后退/前进 */
  private syncJumpScope(): void {
    const scope = this.scope;
    if (!scope) return;
    const wantBack = !!this.canvas?.canJumpBack();
    const wantFwd = !!this.canvas?.canJumpForward();
    if (wantBack && !this.jumpBackScope) {
      this.jumpBackScope = scope.register(["Mod", "Alt"], "ArrowLeft", (ev) => this.handleJumpScopeKey(ev, true));
    } else if (!wantBack && this.jumpBackScope) {
      scope.unregister(this.jumpBackScope);
      this.jumpBackScope = null;
    }
    if (wantFwd && !this.jumpForwardScope) {
      this.jumpForwardScope = scope.register(["Mod", "Alt"], "ArrowRight", (ev) => this.handleJumpScopeKey(ev, false));
    } else if (!wantFwd && this.jumpForwardScope) {
      scope.unregister(this.jumpForwardScope);
      this.jumpForwardScope = null;
    }
  }

  private handleJumpScopeKey(ev: KeyboardEvent, back: boolean): boolean {
    const own = this.plugin.ownHotkeyCommand(ev);
    const commands = (this.app as unknown as { commands?: { executeCommandById?: (id: string) => boolean } }).commands;
    if (own && commands?.executeCommandById) {
      commands.executeCommandById(own);
      return false;
    }
    if (back) this.canvas?.jumpBack();
    else this.canvas?.jumpForward();
    return false;
  }

  jumpBack(): boolean {
    return this.canvas?.jumpBack() ?? false;
  }

  jumpForward(): boolean {
    return this.canvas?.jumpForward() ?? false;
  }

  linkSelectedToNote(): Promise<void> {
    return this.canvas?.linkSelectedToNote() ?? Promise.resolve();
  }

  canExtractSelected(): boolean {
    return !this.typingInField() && (this.canvas?.canExtractBranch() ?? false);
  }

  extractSelectedBranch(): Promise<void> {
    return this.canvas?.extractSelectedBranch() ?? Promise.resolve();
  }

  setToolbarHidden(hidden: boolean): void {
    this.canvas?.setToolbarHidden(hidden);
  }

  /** 命令「隐藏 / 显示工具栏」（#61） */
  toggleToolbar(): void {
    const c = this.canvas;
    if (c) c.setToolbarHidden(!c.isToolbarHidden(), true);
  }

  setToolbarPosition(pos: ToolbarPosition): void {
    this.canvas?.setToolbarPosition(pos);
  }

  focusSelected(): void {
    const n = this.canvas?.getPrimary();
    if (n) this.canvas?.focusOn(n);
  }

  exitFocus(): void {
    this.canvas?.exitFocus();
  }

  copySelectedNodeLink(alias = false): Promise<void> {
    const n = this.canvas?.getPrimary();
    return n ? (this.canvas?.copyNodeLink(n, alias) ?? Promise.resolve()) : Promise.resolve();
  }

  getCanvas(): MindMapCanvas | null {
    return this.canvas;
  }

  getOutlineFolded(): Set<string> {
    return this.outlineFolded;
  }

  getOutlineTab(): OutlineTab {
    return this.outlineTab;
  }

  setOutlineTab(tab: OutlineTab): void {
    this.outlineTab = tab;
  }

  hasInlineOutline(): boolean {
    return !!this.outline;
  }

  flushForOutlineDock(): void {
    this.outline?.commitRename(false, false);
    this.canvas?.flush();
  }

  refreshInlineOutline(): void {
    this.outline?.refresh();
  }

  async toggleOutline(): Promise<void> {
    if (this.plugin.settings.outlineDock === "sidebar") {
      await this.plugin.toggleOutline(this);
      return;
    }
    if (this.outline) this.closeOutline();
    else this.openOutline();
    this.plugin.settings.outlineOpen = !!this.outline;
    await this.plugin.saveSettings();
  }

  openOutline(): void {
    if (this.outline || !this.canvas || !this.outlineHost) return;
    this.outline = new OutlinePanel(this.outlineHost, this.canvas, () => void this.toggleOutline(), {
      sync: () => this.plugin.settings.outlineFoldSync,
      setSync: (on) => {
        this.plugin.settings.outlineFoldSync = on;
        void this.plugin.saveSettings();
        this.plugin.refreshOutlines();
      },
      folded: this.outlineFolded,
      edge: () => this.plugin.settings.outlineReveal === "edge",
      side: () => this.plugin.settings.outlineSide,
      switchSide: () => this.plugin.setOutlineSide(this.plugin.settings.outlineSide === "right" ? "left" : "right"),
      dock: "view",
      onToggleDock: () => void this.plugin.moveOutlineToSidebar(this),
      tab: this.outlineTab,
      onTab: (tab) => (this.outlineTab = tab),
    });
    this.contentEl.addClass("has-outline");
    this.syncOutlineSide();
    this.outlineHost.setCssStyles({ width: `${this.clampOutlineWidth(this.plugin.settings.outlineWidth)}px` });
    this.addOutlineResizer(this.outlineHost);
  }

  /** 面板摆到设置里那一边：只换排列顺序，画布跟着让位，工具栏、缩略图都在画布里面，不会和面板叠在一起 */
  syncOutlineSide(): void {
    this.contentEl.toggleClass("is-outline-right", this.plugin.settings.outlineSide === "right");
    this.outline?.syncSide();
    this.canvas?.moved();
  }

  closeOutline(): void {
    this.outline?.commitRename(false, false);
    this.outline?.destroy();
    this.outline = null;
    this.contentEl.removeClass("has-outline");
    this.outlineHost?.style.removeProperty("width");
    this.canvas?.moved();
  }

  /** 大纲宽度：180px 起，最多占视图的 60% */
  private clampOutlineWidth(w: number): number {
    const max = Math.max(OUTLINE_MIN_WIDTH, Math.floor(this.contentEl.clientWidth * 0.6) || OUTLINE_DEFAULT_WIDTH);
    return Math.round(Math.min(max, Math.max(OUTLINE_MIN_WIDTH, Number.isFinite(w) ? w : OUTLINE_DEFAULT_WIDTH)));
  }

  /** 大纲靠脑图那一侧的边框：拖动改宽度（松手存进设置，所有脑图共用），双击恢复默认 */
  private addOutlineResizer(host: HTMLElement): void {
    const grip = host.createDiv({ cls: "mm-outline-resizer" });
    const apply = (w: number) => {
      host.setCssStyles({ width: `${w}px` });
      this.outline?.updateTips();
    };
    const save = (w: number) => {
      this.plugin.settings.outlineWidth = w;
      void this.plugin.saveSettings();
    };
    grip.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      const x0 = ev.clientX;
      const w0 = host.getBoundingClientRect().width;
      let w = w0;
      const dir = this.plugin.settings.outlineSide === "right" ? -1 : 1;
      grip.setPointerCapture(ev.pointerId);
      this.contentEl.addClass("is-outline-resizing");
      const move = (e: PointerEvent) => {
        w = this.clampOutlineWidth(w0 + dir * (e.clientX - x0));
        apply(w);
      };
      const up = () => {
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
        this.contentEl.removeClass("is-outline-resizing");
        if (Math.round(w) !== Math.round(w0)) save(w);
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", up);
      grip.addEventListener("pointercancel", up);
    });
    grip.addEventListener("dblclick", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const w = this.clampOutlineWidth(OUTLINE_DEFAULT_WIDTH);
      apply(w);
      save(OUTLINE_DEFAULT_WIDTH);
    });
  }

  openSearch(): void {
    this.canvas?.openSearch();
  }

  /** 折叠 / 展开选中的节点（画布里按 / 也是它） */
  toggleFoldSelected(): void {
    const n = this.canvas?.getPrimary();
    if (n?.children.length) this.canvas?.toggleFold(n);
  }

  private following = false;

  /** 分屏联动：Markdown 光标在第 line 行，选中对应节点（只在看不见时挪画面） */
  /** 同一篇的 Markdown 有没有显示着、联动开关现在的状态：刷新工具栏上的分屏联动按钮 */
  updateSplitSync(available: boolean): void {
    this.canvas?.setSplitSyncAvailable(available);
    this.sideAction?.toggle(!available);
    this.swapAction?.toggle(available);
  }

  followLine(text: string, line: number): void {
    if (!this.canvas) return;
    const path = pathAtLine(text, line, this.plugin.rootRule());
    if (path === null || path === this.canvas.getSelectedPath()) return;
    this.following = true;
    try {
      this.canvas.followPath(path, this.plugin.settings.followExpand);
    } finally {
      this.following = false;
    }
  }

  /** 标记的定义变了：节点开头哪些算标记要重新认，不能复用旧的节点 DOM */
  redrawAll(): void {
    this.canvas?.redrawAll();
  }

  toggleNotes(): void {
    this.canvas?.toggleNotes();
  }

  toggleCallouts(): void {
    this.canvas?.toggleCallouts();
  }

  applyLock(locked: boolean): void {
    this.canvas?.setLocked(locked);
  }

  /** 别处（嵌入的同一张图）改了备注状态：单条备注的收起、大小跟着对齐；expanded 时「备注展开」开关也对齐 */
  applyNoteState(expanded: boolean): void {
    const path = this.file?.path;
    const c = this.canvas;
    if (!path || !c) return;
    let redraw = false;
    if (expanded && c.isNotesExpanded() !== this.plugin.isNotesExpanded(path)) {
      c.setNotesExpanded(this.plugin.isNotesExpanded(path));
      redraw = true;
    }
    const cards = this.plugin.getNoteCards(path);
    if (JSON.stringify(cards ?? {}) !== JSON.stringify(c.getNoteCards())) {
      c.setNoteCards(cards);
      redraw = true;
    }
    if (redraw) c.render();
  }

  /** state.json 被别的设备同步改过：按新的锁定、标注、备注状态更新这张图 */
  applyFileState(): void {
    const path = this.file?.path;
    const c = this.canvas;
    if (!path || !c) return;
    if (c.isLocked() !== this.plugin.isLocked(path)) c.setLocked(this.plugin.isLocked(path));
    let redraw = false;
    if (c.isCalloutsHidden() !== this.plugin.isCalloutsHidden(path)) {
      c.setCalloutsHidden(this.plugin.isCalloutsHidden(path));
      redraw = true;
    }
    if (c.isNotesExpanded() !== this.plugin.isNotesExpanded(path)) {
      c.setNotesExpanded(this.plugin.isNotesExpanded(path));
      redraw = true;
    }
    const cards = this.plugin.getNoteCards(path);
    if (JSON.stringify(cards ?? {}) !== JSON.stringify(c.getNoteCards())) {
      c.setNoteCards(cards);
      redraw = true;
    }
    if (redraw) c.render();
  }

  toggleLock(): void {
    if (!this.canvas || !this.file) return;
    this.canvas.setLocked(!this.canvas.isLocked());
    this.plugin.setLocked(this.file.path, this.canvas.isLocked());
  }

  // ---------- 禅模式（#43）：画布藏自己的工具栏，这里收起 Obsidian 的侧栏、标签栏、状态栏 ----------

  private zenUndo: (() => void) | null = null;

  startPresent(): void {
    this.canvas?.startPresent();
  }

  toggleZen(): void {
    this.canvas?.setZen(!this.canvas.isZen());
  }

  private zenChrome(on: boolean): void {
    this.zenUndo?.();
    this.zenUndo = null;
    if (!on) return;
    this.containerEl.addClass("gg-mm-zen");
    const undo: (() => void)[] = [() => this.containerEl.removeClass("gg-mm-zen")];
    // 手机上侧栏本来就是抽屉，底部导航栏也别藏（藏了不好回来），只藏插件自己的
    if (this.plugin.settings.zenHideObsidian && !Platform.isMobile) {
      const ws = this.app.workspace;
      const left = !ws.leftSplit.collapsed;
      const right = !ws.rightSplit.collapsed;
      if (left) ws.leftSplit.collapse();
      if (right) ws.rightSplit.collapse();
      document.body.addClass("gg-mm-zen-app");
      undo.push(() => {
        document.body.removeClass("gg-mm-zen-app");
        if (left) ws.leftSplit.expand();
        if (right) ws.rightSplit.expand();
      });
    }
    // 切到别的标签页（快捷键、命令）：标签栏这些是全局藏的，先退出禅模式
    const ref = this.app.workspace.on("active-leaf-change", (leaf) => {
      if (leaf && leaf !== this.leaf) this.canvas?.setZen(false);
    });
    undo.push(() => this.app.workspace.offref(ref));
    this.zenUndo = () => undo.reverse().forEach((f) => f());
  }

  /**
   * 现在是不是在操作这张脑图。活动页在别的窗口也算：各窗口的焦点分开，按键只会发到正在用的窗口，
   * 切回脑图那个窗口要接着能用
   */
  private isActiveHere(): boolean {
    const active = this.app.workspace.getActiveViewOfType(View);
    return !active || active === this || active.containerEl.win !== this.containerEl.win;
  }

  toggleRecite(): void {
    this.canvas?.setRecite(!this.canvas.isRecite());
  }

  // ---------- PDF 自动摘录（见 pdf-excerpt.ts） ----------

  private excerptAction: HTMLElement | null = null;

  pasteExcerpt(text: string): boolean {
    return this.canvas?.pasteText(text, false) ?? false;
  }

  isAlive(): boolean {
    return !!this.canvas && this.containerEl.isConnected;
  }

  private sideAction: HTMLElement | null = null;
  private swapAction: HTMLElement | null = null;

  /** 摘录开着时标题栏多一个高亮的按钮，点它关掉 */
  setExcerpting(on: boolean): void {
    this.excerptAction?.remove();
    this.excerptAction = null;
    if (!on) return;
    this.excerptAction = this.addAction("file-input", t("action.stopExcerpt"), () => this.plugin.pdfExcerpt.toggle(this));
    this.excerptAction.addClass("is-active", "mm-excerpt-action");
  }

  selectSelectedBranch(): void {
    const n = this.canvas?.getPrimary();
    if (n) this.canvas?.selectBranch(n);
  }

  fitSelectedBranch(): void {
    const n = this.canvas?.getPrimary();
    if (n) this.canvas?.fitBranch(n);
  }

  formatText(fmt: InlineFormat): void {
    this.canvas?.formatText(fmt);
  }

  formatColor(kind: "color" | "bg", index: number): void {
    this.canvas?.formatColor(kind, index);
  }

  toggleBoxOnSelected(): void {
    this.canvas?.toggleBoxOnSelected();
  }

  toggleSummaryOnSelected(): void {
    this.canvas?.toggleSummaryOnSelected();
  }

  toggleNumberingOnSelected(): void {
    this.canvas?.toggleNumbering();
  }

  /** 焦点在画布里的输入框（备注编辑框、搜索框）里：这时按键归输入框 */
  typingInField(): boolean {
    return this.canvas?.typingInField() ?? false;
  }

  runNodeCommand(cmd: NodeCommand): void {
    this.canvas?.runNodeCommand(cmd);
  }

  /** 自定义主题改了之后重画（主题 id 不变，样式和行为可能变了） */
  refreshTheme(): void {
    const c = this.canvas;
    if (c) c.setTheme(c.getTheme());
  }

  convertAll(kind: "heading" | "list"): Promise<void> {
    return this.canvas?.convertAll(kind) ?? Promise.resolve();
  }

  /** 整篇转换前：只认标题的设置开着时转了会有节点变成备注，不转；转列表会让指向标题的链接失效，先问 */
  private async beforeConvertAll(kind: "heading" | "list"): Promise<boolean> {
    if (this.plugin.settings.headingsOnly) {
      new Notice(t("notice.convertHeadingsOnly"));
      return false;
    }
    if (kind !== "list" || !this.file) return true;
    const n = this.plugin.countHeadingLinks(this.file, this.doc?.rootFromHeading ? this.doc.root.text : "");
    return !n || confirmBox(this.app, t("confirm.headingLinks", { n: String(n) }), t("confirm.convert"), t("customTheme.cancel"));
  }

  setFoldLevel(level: number | null): void {
    this.canvas?.setFoldLevel(level);
  }

  /** 和数字键一样：从选中的节点往下算 */
  showLevelFromSelected(level: number): void {
    this.canvas?.setFoldLevel(level, this.canvas.getPrimary());
  }

  getViewType(): string {
    return VIEW_TYPE_MINDMAP;
  }

  getDisplayText(): string {
    return this.file?.basename ?? t("view.displayText");
  }

  getIcon(): string {
    return MINDMAP_ICON;
  }

  async onOpen(): Promise<void> {
    this.unsubReview = this.plugin.review.onChange(() => void this.refreshReview());
    this.contentEl.addClass("mm-view-content");
    // 标题栏右边和 Markdown 视图对齐（群友反馈：切换按钮在两个视图里位置不一样，总点错）：
    // Markdown 视图是「切到脑图 · 📖 阅读 · ⋯」，这里是「切到 Markdown · 📖 阅读 · ⋯」，切换按钮在同一个位置。
    // 先加的在右边：📖 先加（切到 Markdown 的阅读模式），切换按钮在它左边
    this.addAction("book-open", t("menu.openAsReading"), () => {
      if (this.file) void this.plugin.openAsMarkdown(this.file, this.leaf, "preview");
    }).addClass("mm-reading-action");
    this.addAction(MARKDOWN_ICON, t("menu.openAsMarkdown"), () => {
      if (this.file) void this.plugin.openAsMarkdown(this.file, this.leaf);
    }).addClass("mm-view-switch");
    // 分屏对照：左边 Markdown、右边脑图。旁边已经开着这篇的 Markdown 时藏起来（见 updateSplitSync）
    // 手机上 Obsidian 不能分屏（只有一组标签页）：不给这个按钮，点了只会多开一个看不见的标签
    if (!Platform.isPhone) {
      this.sideAction = this.addAction("columns-2", t("command.openPreview"), () => {
        if (this.file) void this.plugin.openSideBySide(this.file, this.leaf);
      });
      this.sideAction.addClass("mm-side-action");
    }
    // 分屏对照着的时候：左右互换（群里反馈），没对照时藏起来
    this.swapAction = this.addAction("arrow-left-right", t("command.swapSides"), () => void this.plugin.swapSides(this.leaf));
    this.swapAction.addClass("mm-swap-action");
    this.swapAction.hide();
    this.outlineHost = this.contentEl.createDiv({ cls: "mm-outline-host" });
    const host = this.contentEl.createDiv({ cls: "mm-canvas-host" });
    this.buildInlineTitle(host);
    this.editableHeaderTitle();
    // 换到别的标签页：画布放开焦点；换回来再拿回来
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        if (leaf === this.leaf) this.canvas?.regainFocus();
        else if (!this.isActiveHere()) this.canvas?.releaseFocus();
      }),
    );
    this.canvas = new MindMapCanvas(host, {
      isActive: () => this.isActiveHere(),
      structure: this.plugin.settings.defaultStructure,
      theme: this.plugin.settings.defaultTheme,
      editable: true,
      host: this.plugin.canvasHost(() => this.file?.path ?? "", this, this, {
        selfBlocks: {
          list: () => this.listSelfBlocks(),
          ensureId: (block) => this.ensureSelfBlockId(block),
        },
        selfJump: (subpath) => this.jumpToSelf(subpath),
      }),
      onChange: (doc) => this.onDocChange(doc),
      fallbackTitle: () => this.file?.basename ?? "",
      onUndo: () => this.undo(),
      onRedo: () => this.redo(),
      onStructureChange: (s) => this.persistStructure(s),
      onThemeChange: (t) => this.persistTheme(t),
      onEdgeChange: (e) => this.persistEdge(e),
      onRender: () => {
        this.outline?.refresh();
        this.plugin.syncSidebarOutlineRender(this);
      },
      onSelectionChange: (primary) => {
        this.outline?.syncSelection(primary);
        this.plugin.syncSidebarOutlineSelection(this, primary);
        this.rememberViewportSoon();
        // 跟着 Markdown 光标选中的，不再推回去。恢复以前选中的也不推：跟随当前笔记时，点回这篇笔记，
        // 脑图换回来、恢复上次的选中，会把笔记拉回那个标题（#65；阅读模式、脑图在别的窗口时编辑器的焦点挡不住）
        if (!this.following && !this.canvas?.isRestoringSelection) this.plugin.syncMarkdownToMap(this);
      },
      initialView: () => this.plugin.settings.openView,
      onViewChange: () => this.rememberViewportSoon(),
      onJumpHistoryChange: () => this.syncJumpScope(),
      onRevealInMarkdown: () => {
        if (this.file) void this.plugin.openAsMarkdown(this.file, this.leaf);
      },
      review: {
        due: () => this.reviewDue,
        dueIn: (path) => (this.reviewDue?.paths ?? []).filter((p) => under(p, path)).length,
        // 工具栏「复习 N」、右键「复习这个分支」：在脑图里原地复习
        study: (branch) => void this.startMapReview(branch),
        changed: () => this.plugin.review.changed(),
        dots: () => this.plugin.settings.reviewDueDots,
        previousDeck: () => (this.file ? this.plugin.review.previousDeck(this.file.path) : null),
        suspended: (rv) => !!this.file && this.plugin.reviewSuspended(this.file, rv),
        unsuspend: (rv) => {
          if (this.file) void this.plugin.reviewUnsuspend(this.file, rv);
        },
      },
      onToggleOutline: () => void this.toggleOutline(),
      onZen: (on) => this.zenChrome(on),
      beforeConvertAll: (kind) => this.beforeConvertAll(kind),
      onSideBySide: Platform.isPhone ? undefined : () => {
        if (this.file) void this.plugin.openSideBySide(this.file, this.leaf);
      },
      showHidden: () => this.plugin.showHidden,
      onToggleHidden: () => this.plugin.toggleShowHidden(),
      onLockChange: (locked) => {
        if (this.file) this.plugin.setLocked(this.file.path, locked);
      },
      follow: {
        on: () => this.followsActive(),
        toggle: () => {
          this.follow = !this.followsActive();
          this.app.workspace.requestSaveLayout();
        },
      },
      splitSync: {
        on: () => this.plugin.settings.syncSplit,
        toggle: () => void this.plugin.setSyncSplit(!this.plugin.settings.syncSplit),
      },
      toolbarPosition: this.plugin.settings.toolbarPosition,
      toolbarHidden: () => this.plugin.settings.toolbarHidden,
      toolbarAutoHide: () => this.plugin.settings.toolbarAutoHide,
      onToolbarAutoHideChange: (on) => void this.plugin.setToolbarAutoHide(on),
      toolSettings: (id) => this.plugin.toolSettings(id),
      openSettings: () => this.plugin.openOwnSettings(),
      nodebarPos: () => validFraction(this.plugin.settings.nodebarPos),
      onNodebarPosChange: (pos) => void this.plugin.setNodebarPos(pos),
      onBackgroundChange: (c) => this.persistBackground(c),
      onToolbarHiddenChange: (hidden) => {
        this.plugin.settings.toolbarHidden = hidden;
        void this.plugin.saveSettings();
        this.plugin.applyToolbarHidden(this);
      },
      wheelZoom: () => this.plugin.settings.wheelAction === "zoom",
      notePreview: () => this.plugin.settings.notePreview,
      noteHoverPreview: () => this.plugin.settings.noteHoverPreview,
      noteLiveEdit: () => this.plugin.settings.noteLiveEdit,
      noteEditSize: () => this.plugin.settings.noteEditSize,
      formatBar: () => this.plugin.settings.formatBar,
      split: () => this.plugin.splitPrefs(),
      keepBlankLines: () => this.plugin.settings.keepBlankLines,
      keepEdgeSpaces: () => this.plugin.settings.keepEdgeSpaces,
      quickSettings: () => this.plugin.quickSettings(this),
      centerOnSelect: () => this.plugin.settings.centerOnSelect,
      crossGuides: () => this.plugin.settings.crossGuides,
      crossHover: () => this.plugin.settings.crossHover,
      summaryRangeStyle: () => this.plugin.settings.summaryRangeStyle,
      presentLeaves: () => this.plugin.settings.presentLeaves,
      virtualize: () => this.plugin.settings.virtualize !== false,
      sizeCache: { take: () => this.takeSizes(), changed: () => this.sizesChanged() },
      minimap: () => this.plugin.settings.minimap,
      colorLegend: () => this.plugin.settings.colorLegend,
      hideSyntax: () => this.plugin.settings.hideSyntax,
      widthHandleOnHover: () => this.plugin.settings.widthHandleOnHover,
      newNodeName: () => this.plugin.settings.newNodeName,
      autoNumber: () => this.plugin.settings.numberByTyping,
      copyPlain: () => this.plugin.settings.copyPlain,
      showNodebar: () => this.showsNodebar(),
      onToggleNodebar: () => void this.toggleTabNodebar(),
      reciteOpts: this.plugin.reciteOptions(),
      barPlacement: () => this.plugin.settings.barPlacement,
      nodebarLayout: () => mergeLayout(this.plugin.settings.nodebarLayout, nodebarDefault(Platform.isMobile)),
      toolbarLayout: () => mergeLayout(this.plugin.settings.toolbarLayout, TOOLBAR_DEFAULT),
      nodeColors: () => parseNodeColors(this.plugin.settings.nodeColors),
      textColors: () => parseColorList(this.plugin.settings.textColors),
      menuLayout: () => this.plugin.settings.menuLayout,
      highlightColors: () => parseColorList(this.plugin.settings.highlightColors, true),
      colorMemory: this.plugin.colorMemory,
      marqueeDrag: () => this.plugin.settings.leftDrag === "select",
      editCaret: () => normalizeEditCaret(this.plugin.settings.editCaret),
      enterNewline: () => Platform.isMobile && this.plugin.settings.mobileEnter !== "commit",
      autoPair: () => this.plugin.settings.autoPair,
      dragToFloat: () => this.plugin.settings.dragToFloat,
      calloutsHidden: () => this.plugin.isCalloutsHidden(this.file?.path ?? ""),
      onCalloutsHiddenChange: (hidden) => {
        if (this.file) this.plugin.setCalloutsHidden(this.file.path, hidden);
      },
      notesExpanded: () => this.plugin.isNotesExpanded(this.file?.path ?? ""),
      noteCardFilter: () => this.plugin.settings.noteCardShow,
      noteCardJoined: () => this.plugin.settings.noteCardStyle === "card",
      taskProgress: () => this.plugin.settings.taskProgress,
      taskProgressPos: () => this.plugin.settings.taskProgressPos,
      relShape: () => this.plugin.settings.relShape,
      relArrow: () => this.plugin.settings.relArrow,
      relStroke: () => this.plugin.settings.relStroke,
      foldCount: () => this.plugin.settings.foldCount,
      onNotesExpandedChange: (expanded) => {
        if (this.file) this.plugin.setNotesExpanded(this.file.path, expanded);
      },
      onNoteCardsChange: (cards) => {
        if (this.file) this.plugin.setNoteCards(this.file.path, cards);
      },
      notePopoverSize: this.plugin.notePopoverSize,
      ownsHotkey: (ev) => this.plugin.isOwnHotkey(ev),
      isTaskKey: (ev) => this.plugin.isTaskKey(ev),
      commandKeys: (id) => this.plugin.commandKeys(id),
      onToolbarPositionChange: (pos) => {
        this.plugin.settings.toolbarPosition = pos;
        void this.plugin.saveSettings();
        this.plugin.applyToolbarPosition(this);
      },
    });
    if (this.plugin.settings.outlineOpen && this.plugin.settings.outlineDock === "view") this.openOutline();
    this.plugin.onMindMapViewReady(this);
  }

  getSelectedPath(): string | null {
    return this.canvas?.getSelectedPath() ?? null;
  }

  /** 链接带过来的 #^块id / #标题（Obsidian 打开 [[笔记#…]] 时传进来）：内容还没读进来就先记着 */
  private pendingSubpath: string | null = null;
  private pendingFocusPath: string | null = null;

  getEphemeralState(): Record<string, unknown> {
    const state = super.getEphemeralState();
    const focusPath = this.getFocusPath();
    if (focusPath !== null) {
      state.focusPath = focusPath;
      const line = lineOfPath(this.data, focusPath, this.plugin.rootRule());
      if (line !== null) state.line = line;
    }
    return state;
  }

  setEphemeralState(state: unknown): void {
    super.setEphemeralState(state);
    const st = state as { subpath?: unknown; focusPath?: unknown; line?: unknown } | null;
    const sub = st?.subpath;
    if (typeof sub === "string" && sub.replace(/^#/, "")) {
      if (this.doc && this.canvas) this.revealLink(sub);
      else this.pendingSubpath = sub;
      return;
    }
    if (typeof st?.focusPath === "string") {
      if (this.doc && this.canvas) this.revealPath(st.focusPath, true, false);
      else this.pendingFocusPath = st.focusPath;
      return;
    }
    // 按行号跳过来的（PDF++ 点标注回到笔记里引用它的那一行、反向链接）：选中这一行所在的节点
    // 全局搜索、反向链接里的「未链接提及」不带行号，带的是 match：当时的全文 + 匹配的字符位置，换算成行号（用户反馈：点搜索结果定位不到节点）
    const line = typeof st?.line === "number" && st.line >= 0 ? st.line : matchLine(state);
    if (line !== null) {
      if (this.doc && this.canvas) this.revealLine(line);
      else this.pendingLine = line;
    }
  }

  /** 自引用双链原地跳：清掉待补位节点、关掉备注查看弹窗，有 subpath 就原地定位并记录起跳点，无 subpath 则停在原地 */
  private jumpToSelf(subpath: string): boolean {
    this.canvas?.clearLinkNode();
    this.canvas?.closeViewPopover();
    if (!subpath.replace(/^#/, "")) return true;
    return this.revealLink(subpath);
  }

  /**
   * 链接的 #… 指向的节点。按节点文字找不到时，用 Obsidian 的方法找标题在哪一行：它补全出来的链接
   * 去掉了标题里的 | # : 这些符号、带着末尾标记里的字（「甲乙 %%box=2%%」是 #甲乙 box=2），和节点文字对不上
   */
  private revealLink(sub: string, recordJump = true): boolean {
    if (this.canvas?.revealSubpath(sub, recordJump)) return true;
    const normalized = sub.startsWith("#") ? sub : `#${sub}`;
    const cache = this.file && this.app.metadataCache.getFileCache(this.file);
    const target = cache && resolveSubpath(cache, normalized);
    if ((target?.type === "heading" || target?.type === "block") && this.revealLine(target.start.line, recordJump)) return true;
    if (normalized.startsWith("#^")) {
      const id = normalized.slice(2).toLowerCase();
      const hit = extractBlocks(this.data).find((b) => b.id?.toLowerCase() === id);
      if (hit) return this.revealLine(hit.startLine, recordJump);
    }
    return false;
  }

  /** 当前正在编辑的脑图笔记自身的块候选：从内存里的 this.data 提取，跳过正在编辑的那一行 */
  private listSelfBlocks(): BlockCandidate[] {
    const blocks = extractBlocks(this.data);
    const editing = this.canvas?.getEditingNode();
    if (!editing) return blocks;
    const editLine = lineOfPath(this.data, pathOf(editing), this.plugin.rootRule());
    if (editLine === null) return blocks;
    return blocks.filter((b) => !((b.kind === "heading" || b.kind === "listItem") && b.startLine === editLine));
  }

  /**
   * 为当前脑图笔记自身的块生成并写回 ^id，保持与内存 doc 及 TextFileView 保存生命周期同步：
   * 列表项与标题直接写 live node.blockId 再走 onDocChange；备注/段落等原地更新 doc 字段，不销毁 nodeEditor
   */
  private ensureSelfBlockId(block: BlockCandidate): string | null {
    if (block.id) return block.id;
    if (!this.doc || !this.canvas || this.canvas.isLocked()) return null;
    const used = collectBlockIds(this.data);
    walk(this.doc.root, (n) => {
      if (n.blockId) used.add(n.blockId.toLowerCase());
      if (n.foldId) used.add(n.foldId.toLowerCase());
    });
    if (block.kind === "listItem" || block.kind === "heading") {
      const lines = new Map<MindNode, number>();
      this.parseText(this.data, lines);
      let matched: MindNode | null = null;
      for (const [node, line] of lines) {
        if (line === block.startLine) {
          matched = node;
          break;
        }
      }
      const liveNode = matched && findByPath(this.doc.root, pathOf(matched));
      const wantKind = block.kind === "heading" ? "heading" : "list";
      if (liveNode && liveNode.kind === wantKind && (liveNode !== this.doc.root || this.doc.rootFromHeading)) {
        if (liveNode.blockId) return liveNode.blockId;
        const id = generateBlockId(used);
        liveNode.blockId = id;
        this.onDocChange(this.doc);
        return id;
      }
    }
    const res = applyBlockId(this.data, block, used);
    if (!res.id) return null;
    if (res.text !== this.data) {
      const reparsed = this.parseText(res.text);
      this.doc.preamble = reparsed.preamble;
      const syncNode = (live: MindNode, fresh: MindNode) => {
        live.note = fresh.note;
        live.lead = fresh.lead;
        live.tail = fresh.tail;
        live.blockId = fresh.blockId;
        const count = Math.min(live.children.length, fresh.children.length);
        for (let i = 0; i < count; i++) syncNode(live.children[i], fresh.children[i]);
      };
      syncNode(this.doc.root, reparsed.root);
      this.history.push(this.data, res.text);
      this.data = this.local = res.text;
      this.pushToEditors();
      this.requestSave();
    }
    return res.id;
  }

  private pendingLine: number | null = null;

  private revealLine(line: number, recordJump = true): boolean {
    const path = pathAtLine(this.data, line, this.plugin.rootRule());
    return path !== null && !!this.canvas?.revealPathFlash(path, recordJump);
  }

  /** 选中路径对应的节点并移到中间（从 Markdown 切回来时）；steady：节点在眼前就不动视口 */
  revealPath(path: string, steady = false, recordJump = true): void {
    this.canvas?.revealPath(path, steady, recordJump);
  }

  /** 选中的节点，没选中就是画面中间的那个 */
  getFocusPath(): string | null {
    return this.canvas?.getFocusPath() ?? null;
  }

  private viewportTimer: number | null = null;
  /** 平移、缩放、选中变了就记下来（攒 300ms），下次打开这个文件时恢复 */
  private rememberViewportSoon(): void {
    if (this.viewportTimer !== null) window.clearTimeout(this.viewportTimer);
    this.viewportTimer = window.setTimeout(() => this.rememberViewportNow(), 300);
  }

  rememberViewportNow(): void {
    if (this.viewportTimer !== null) window.clearTimeout(this.viewportTimer);
    this.viewportTimer = null;
    // 还没渲染出来（刚打开、文件为空）时的视口没有意义，别把记住的覆盖掉
    if (!this.canvas || !this.file || !this.doc || this.restoringViewport) return;
    this.plugin.rememberViewport(this.file.path, { ...this.canvas.getViewState(), sel: this.canvas.getSelectedPath() });
  }
  private restoringViewport = false;

  /**
   * Obsidian 读完文件就把内容填进视图，不看这时视图是不是已经换了别的文件（打开文件、文件在外面被改了都走这里）。
   * 上一篇读得慢（库外的笔记、网盘）、中途又换到下一篇时，上一篇的内容会晚到、盖掉下一篇：
   * 标签页是 B、脑图里是 A，一存盘 B 就被 A 覆盖（#30）。读完发现文件已经换了：先禁止写盘，再按现在的文件重读一遍
   */
  private guardLoads(): void {
    const base = (TextFileView.prototype as unknown as { loadFileInternal?: (f: TFile, c: boolean) => Promise<void> }).loadFileInternal;
    // 内部方法：哪天 Obsidian 改了名就不挂，照旧由它自己读
    if (typeof base !== "function") return;
    (this as unknown as { loadFileInternal: (f: TFile, c: boolean) => Promise<void> }).loadFileInternal = async (file: TFile, clear: boolean) => {
      await base.call(this, file, clear);
      for (let i = 0; i < 3 && this.file && this.file !== file; i++) {
        const cur: TFile = this.file;
        (this as unknown as { lastSavedData: string | null }).lastSavedData = null;
        await base.call(this, cur, true);
        file = cur;
      }
    };
  }

  /** 大图节点尺寸缓存：读文件前先从本机读进内存，画布第一次排版就能用上 */
  private sizesFor: string | null = null;
  private sizesTimer: number | null = null;

  async onLoadFile(file: TFile): Promise<void> {
    await this.plugin.sizeDB.preload(file.path);
    this.sizesFor = file.path;
    return super.onLoadFile(file);
  }

  private takeSizes(): Record<string, [number, number]> | null {
    const p = this.sizesFor;
    if (!p || this.file?.path !== p) return null;
    this.sizesFor = null;
    return this.plugin.sizeDB.get(p, this.plugin.sizeEnv());
  }

  /** 量到了新尺寸：攒 2 秒存一次 */
  private sizesChanged(): void {
    if (this.sizesTimer !== null) window.clearTimeout(this.sizesTimer);
    this.sizesTimer = window.setTimeout(() => this.saveSizesNow(), 2000);
  }

  private saveSizesNow(): void {
    if (this.sizesTimer !== null) window.clearTimeout(this.sizesTimer);
    this.sizesTimer = null;
    const sizes = this.canvas?.sizesDirty() ? this.canvas.sizesForSave() : null;
    if (sizes && this.file) this.plugin.sizeDB.put(this.file.path, this.plugin.sizeEnv(), sizes);
  }

  /** 卸载前把正在输入的内容提交，Obsidian 随后会 save(true) 写盘 */
  async onUnloadFile(file: TFile): Promise<void> {
    this.saveSizesNow();
    // 演示中切到别的笔记：先结束演示（视口、选中还原到演示前，再记下来），不把演示带到下一篇
    if (this.canvas?.isPresenting()) this.canvas.endPresent();
    this.rememberViewportNow();
    this.outline?.commitRename(false, false);
    this.plugin.commitSidebarOutlineFor(this);
    this.canvas?.flush();
    this.flushImageSweep();
    return super.onUnloadFile(file);
  }

  /** 今天这张图的到期数（工具栏「复习 N」、小绿点、右键「复习这个分支」用） */
  private reviewDue: { ids: Set<string>; count: number; paths: string[] } | null = null;
  private unsubReview: (() => void) | null = null;
  private reviewSeq = 0;

  async refreshReview(): Promise<void> {
    const file = this.file;
    const seq = ++this.reviewSeq;
    const on = !!file && file.extension === "md" && this.canvas?.reviewState() !== "none";
    const due = on && file ? await this.plugin.review.dueNodes(file).catch(() => null) : null;
    if (seq !== this.reviewSeq) return;
    this.reviewDue = due;
    this.canvas?.refreshReview();
  }

  /**
   * 原地复习：排期和复习标签页同一套（同一个牌组文件），画布负责遮、揭开、选中和画按钮。
   * 卡片从画布里的这张图直接读（不读磁盘：刚补的 rv 可能还没存）
   */
  async startMapReview(branch: string | null): Promise<void> {
    const file = this.file;
    const canvas = this.canvas;
    if (!file || !canvas || !this.doc || canvas.reviewState() === "none") return;
    canvas.ensureReviewIds();
    const doc = this.doc;
    const deckId = deckIdOf(doc.frontmatter);
    if (!deckId) return;
    const svc = this.plugin.review;
    const data = await svc.store.deck(deckId, file.path);
    const cards = extractCards(doc).filter((c) => c.id && (branch === null || under(pathOf(c.node), branch)));
    const kindOf = new Map(cards.map((c) => [c.id!, c.kind]));
    const session = new Session([{ deckId, data, cards: cards.map((c) => ({ deckId, id: c.id!, order: c.order })) }], svc.prefs(), svc.scheduler(), Date.now(), false);
    const units = { m: t("review.unitM"), h: t("review.unitH"), d: t("review.unitD"), mo: t("review.unitMo"), y: t("review.unitY") };
    let shownAt = Date.now();
    const driver: MapReviewDriver = {
      next: () => {
        const ref = session.next(Date.now());
        if (!ref) return { done: true, wait: session.nextLearnAt(), note: session.done ? t("review.doneStats", { n: session.done, min: Math.max(1, Math.round(session.spent / 60000)) }) : "" };
        shownAt = Date.now();
        const c = session.counts();
        const k = session.currentKind();
        return { reviewId: ref.id.split(":")[0], kind: kindOf.get(ref.id) ?? "cloze", counts: [c.new, c.learn, c.review], current: k === "new" ? 0 : k === "learn" ? 1 : 2 };
      },
      intervals: () => {
        const now = Date.now();
        const p = session.preview(now);
        return ([1, 2, 3, 4] as Grade[]).map((g) => (p ? formatInterval(p[g].due - now, units) : "")) as [string, string, string, string];
      },
      grade: async (g) => {
        const now = Date.now();
        session.grade(g, now, Math.min(now - shownAt, 60_000));
        await svc.store.save(deckId);
        svc.changed();
      },
      undo: async () => {
        if (!session.canUndo()) return false;
        session.current = null;
        if (!session.undo()) return false;
        await svc.store.save(deckId);
        svc.changed();
        return true;
      },
      skip: async () => {
        session.setAside("bury", Date.now());
        await svc.store.save(deckId);
      },
      openTab: () => void this.plugin.openReview({ file, branch }),
      finish: () => svc.changed(),
    };
    canvas.startMapReview(driver);
  }

  /** 命令、文件菜单：整张图加入 / 移出复习（走画布，能撤销） */
  setWholeReview(on: boolean): boolean {
    if (!this.canvas) return false;
    this.canvas.setWholeReview(on);
    return true;
  }

  /** 复习时按「编辑」跳回来：选中这道题的节点 */
  revealReview(reviewId: string | undefined, path: string): boolean {
    return this.canvas?.revealReview(reviewId, path) ?? false;
  }

  async onClose(): Promise<void> {
    this.unsubReview?.();
    this.canvas?.setZen(false);
    // FileView.onClose 会 loadFile(null) → onUnloadFile → TextFileView.save(true)，
    // 这是视图被替换（切 Markdown 视图、同一标签页打开别的笔记）时最后一次写盘的机会，不能漏掉 super
    this.outline?.commitRename(false, false);
    this.plugin.commitSidebarOutlineFor(this);
    this.canvas?.flush();
    if (this.plugin.pdfExcerpt.isOn(this)) this.plugin.pdfExcerpt.stop();
    await super.onClose();
    this.outline?.destroy();
    this.outline = null;
    this.canvas?.destroy();
    this.canvas = null;
    this.syncJumpScope();
    this.plugin.onMindMapViewClosed(this);
  }

  onPaneMenu(menu: Menu, source: string): void {
    super.onPaneMenu(menu, source);
    menu.addItem((item) =>
      item
        .setTitle(t("menu.openAsMarkdown"))
        .setIcon(MARKDOWN_ICON)
        .setSection("pane")
        .onClick(() => {
          if (this.file) void this.plugin.openAsMarkdown(this.file, this.leaf);
        }),
    );
    menu.addItem((item) => item.setTitle(t("command.exportPng")).setIcon("image").setSection("pane").onClick(() => void this.exportPng()));
    menu.addItem((item) => item.setTitle(t("command.exportSvg")).setIcon("image").setSection("pane").onClick(() => void this.exportSvg()));
    if (canExportPdf()) menu.addItem((item) => item.setTitle(t("command.exportPdf")).setIcon("file-text").setSection("pane").onClick(() => void this.exportPdf()));
    menu.addItem((item) => item.setTitle(t("command.exportXmind")).setIcon("share-2").setSection("pane").onClick(() => void this.exportXmind()));
    menu.addItem((item) => item.setTitle(t("command.copyPng")).setIcon("copy").setSection("pane").onClick(() => void this.copyPng()));
  }

  // ---------- 导出 ----------

  /** 按设置「导出位置」存下来：存好了提示放在哪；分享面板弹出来时不提示；取消了什么都不说 */
  private async saveExported(ext: ExportExt, data: ArrayBuffer | string): Promise<boolean> {
    if (!this.file) throw new Error(t("error.noOpenFile"));
    const s = this.plugin.settings;
    const res = await saveExport(this.app, this.file, ext, data, { location: s.exportLocation, folder: s.exportFolder, tmpDir: this.plugin.exportTmpDir() });
    if (res?.path) new Notice(t("notice.exported", { path: res.path }));
    return !!res;
  }

  async exportPng(): Promise<void> {
    if (!this.canvas) return;
    try {
      this.canvas.select(null);
      const canvas = this.canvas;
      const blob = await canvas.withFullTables(async () => svgToPng(await buildSvg(canvas), 2));
      await this.saveExported("png", await blob.arrayBuffer());
    } catch (e) {
      new Notice(t("notice.exportFailed", { error: (e as Error).message }));
    }
  }

  async exportSvg(): Promise<void> {
    if (!this.canvas) return;
    try {
      this.canvas.select(null);
      const canvas = this.canvas;
      const { svg } = await canvas.withFullTables(() => buildSvg(canvas));
      await this.saveExported("svg", svg);
    } catch (e) {
      new Notice(t("notice.exportFailed", { error: (e as Error).message }));
    }
  }

  /** 导出为 PDF：矢量；不长的图一页，很长的图按 A4 比例分页。手机上交给系统打印（存成 PDF 或分享在系统界面里选） */
  async exportPdf(): Promise<void> {
    if (!this.canvas || !this.file) return;
    try {
      this.canvas.select(null);
      const canvas = this.canvas;
      const exp = await canvas.withFullTables(() => buildSvg(canvas));
      if (Platform.isMobileApp) {
        await printMobilePdf(pdfHtml(exp, true), this.file.basename, pdfLandscape(exp));
        return;
      }
      await this.saveExported("pdf", await svgToPdf(exp));
    } catch (e) {
      new Notice(t("notice.exportFailed", { error: (e as Error).message }));
    }
  }

  /** 导出为 .xmind：图片打包在文件里，发给别人用 XMind 打开就能接着编辑 */
  async exportXmind(): Promise<void> {
    if (!this.canvas || !this.file) return;
    try {
      this.canvas.select(null);
      const doc = this.canvas.getDoc();
      if (!doc) return;
      const path = this.file.path;
      const out = await docToXmind(doc, {
        title: this.file.basename,
        structure: this.canvas.getStructure(),
        thumbWidth: this.plugin.settings.imageThumbWidth,
        maxWidth: getImageMaxWidth(),
        loadImage: (link) => loadXmindImage(this.app, link, path),
      });
      if (!(await this.saveExported("xmind", packXmind(out)))) return;
      const lost = describeExportLost(out.lost);
      if (lost) new Notice(lost, 12000);
    } catch (e) {
      new Notice(t("notice.exportFailed", { error: (e as Error).message }));
    }
  }

  async copyPng(): Promise<void> {
    if (!this.canvas) return;
    try {
      this.canvas.select(null);
      const canvas = this.canvas;
      const blob = await canvas.withFullTables(async () => svgToPng(await buildSvg(canvas), 2));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      new Notice(t("notice.copiedAsImage"));
    } catch (e) {
      new Notice(t("notice.copyFailedWithError", { error: (e as Error).message }));
    }
  }

  /** 有没有还没写盘的改动 */
  hasUnsavedChanges(): boolean {
    return (this as unknown as { dirty?: boolean }).dirty === true;
  }

  getViewData(): string {
    // 自动保存可能发生在输入途中：先把正在输入的标签/备注同步进树，再交出数据
    this.canvas?.syncPending();
    return this.data;
  }

  /** 脑图这边的文本。文件在外部变了时，Obsidian 调 setViewData 之前已经把 this.data 换成磁盘内容，本地版本靠这个找回 */
  private local = "";
  /** 上次读入或写盘时磁盘上的文本，外部改动和本地没落盘的编辑合并时的基准 */
  private disk: string | null = null;
  /** 诊断：这次进来的内容是谁的（跟随 Markdown 编辑器 / 磁盘上被外部改了） */
  private incomingOrigin: DiagOrigin = "external";

  /**
   * 写盘。库外的笔记（Obsidian 能直接打开库外的 md，路径是 file:/…）：写盘时 Obsidian 发的 modify 事件早于内容就绪，
   * 旁边开着它的 Markdown 读到的还是旧内容、一直不刷新（#30）。写完再通知一次；库内的笔记不受影响
   */
  async save(clear?: boolean): Promise<void> {
    this.catchUpWithEditor();
    const file = this.file;
    const prev = this.disk;
    const saving = super.save(clear);
    // TextFileView 在真正写盘前就同步记下了要写的文本（没变、正在写的不记）
    const saved = (this as unknown as { lastSavedData: string | null }).lastSavedData;
    if (saved !== null) {
      this.disk = saved;
      if (file && saved !== prev) this.plugin.diag?.change(file.path, prev, saved, "mindmap");
    }
    await saving;
    if (file && file.path.startsWith("file:") && this.app.vault.getAbstractFileByPath(file.path)) this.app.vault.trigger("modify", file);
  }

  setViewData(data: string, clear: boolean): void {
    this.updateInlineTitle();
    // 外面来的内容（打开文件、Markdown 那边改的、同步来的）：先把脑图里还没清理的删除处理掉，再按新内容记下用到的图片
    this.flushImageSweep();
    this.applyViewData(data, clear);
    this.usedImages = this.file ? this.plugin.janitor.images(this.data, this.file.path) : null;
    void this.refreshReview();
  }

  /** 打开文件时把按路径记下的状态放到画布上，返回记下的视口（选中节点要等图建好再用） */
  private restoreFileState(file: TFile | null): SavedViewport | undefined {
    if (!file || !this.canvas) return undefined;
    const p = file.path;
    const saved = this.plugin.getViewport(p);
    this.canvas.setCalloutsHidden(this.plugin.isCalloutsHidden(p));
    this.canvas.setNotesExpanded(this.plugin.isNotesExpanded(p));
    this.canvas.setNoteCards(this.plugin.getNoteCards(p));
    this.canvas.setLocked(this.plugin.isLocked(p));
    if (saved) {
      this.restoringViewport = true;
      try {
        this.canvas.setViewState(saved);
      } finally {
        this.restoringViewport = false;
      }
    } else {
      // 没记过视口（新建的图、关了「记住视口」）：同一个标签页里刚才开着别的图时，画布还停在那张图的位置和缩放，
      // 新图会落到看不见的地方（JackWei 里开着使用指南时新建脑图，一片空白）。重置一下，画好后适应画布
      this.canvas.resetView();
    }
    return saved;
  }

  private applyViewData(data: string, clear: boolean): void {
    if (clear) {
      this.history.reset();
      this.canvas?.clearJumpHistory();
    }
    const path = this.file?.path;
    if (path && this.plugin.diag?.on) {
      if (clear) this.plugin.diag.log("load", { file: path, len: data.length, lines: data.split("\n").length });
      else this.plugin.diag.change(path, this.disk, data, this.incomingOrigin, { unsaved: this.data !== this.disk });
    }
    if (!clear && this.canvas) {
      const merged = this.mergeWithLocal(data);
      if (path) this.plugin.diag?.log("merge", { file: path, result: merged === data ? "accept" : "merged", len: merged.length });
      this.disk = data;
      if (merged !== data) {
        if (merged !== this.data) {
          this.data = this.local = merged;
          this.reparse();
          this.rootSeen = this.doc?.root.text ?? null;
        }
        this.requestSave();
        return;
      }
    }
    this.disk = data;
    this.data = this.local = data;
    const prev = this.doc;
    this.doc = this.parseText(data);
    this.rootSeen = this.doc.root.text;
    // 内容变了（不是打开文件）：没变的节点沿用编号，画布只重建改了的
    if (!clear && prev) adoptIds(prev.root, this.doc.root);
    this.lastFolds = foldedSignature(this.doc);
    this.applyFrontmatterOptions(this.doc);
    // 打开文件（不是文件内容变了）时恢复上次的视口和选中
    const file = clear ? this.file : null;
    let saved: SavedViewport | undefined;
    try {
      saved = this.restoreFileState(file);
      this.canvas?.setDoc(this.doc);
    } catch (e) {
      if (!file) throw e;
      // 按路径记下的状态（视口、锁定、备注……）坏了让图打不开：丢掉这些记录，按默认样子再打开一次。
      // 文件内容一点不动（B 站 FORMORE 2026-11-11：复杂的图点开就闪退，建个副本就能打开）
      console.error("gogoga-mindmap: saved view state of", file.path, "broke opening it; reset", e);
      this.restoringViewport = false;
      this.plugin.forgetFileState(file.path);
      this.canvas?.resetView();
      saved = this.restoreFileState(file);
      this.canvas?.setDoc(this.doc);
      new Notice(t("notice.viewStateReset", { file: file.basename }));
    }
    const sub = this.pendingSubpath;
    this.pendingSubpath = null;
    const focusPath = this.pendingFocusPath;
    this.pendingFocusPath = null;
    const line = this.pendingLine;
    this.pendingLine = null;
    // 从链接点进来的，定位到链接指的节点；不然恢复上次的选中
    if (sub && this.revealLink(sub, !clear)) return;
    if (focusPath !== null) {
      this.canvas?.revealPath(focusPath, true, false);
      return;
    }
    if (line !== null && this.revealLine(line, !clear)) return;
    if (saved?.sel != null) this.canvas?.selectPath(saved.sel);
  }

  /**
   * 文件在外部变了：脑图这边没落盘的编辑（已经进了文本的，和画布上还没提交的）和磁盘上的改动合到一起。
   * 两边改到同一处时以脑图这边为准，提示一下；磁盘上那次改动会被下次保存覆盖
   */
  private mergeWithLocal(disk: string): string {
    const base = this.disk;
    this.data = this.local;
    // 提交画布上的编辑；这里可能顺手存一次盘（折叠跟随），基准得在这之前取
    this.canvas?.flush();
    const ours = this.data;
    if (base === null) return ours;
    const merged = mergeExternal(base, ours, disk);
    if (merged !== null) return merged;
    if (this.file) this.plugin.diag?.conflict(this.file.path, base, ours, disk);
    new Notice(t("notice.externalConflict", { file: this.file?.basename ?? "" }));
    return ours;
  }

  /**
   * 推给旁边 Markdown 编辑器后它的文档对象（CodeMirror 的 Text 不可变，改一下就是新对象）。
   * 编辑器的 editor-change 150ms 后会把它原样转回来，这期间脑图可能又改了：编辑器的文档还是这个对象，说明是自己的回声，不收。
   * 不按文本比：在 Markdown 里撤销常常正好回到脑图推过去的某个版本，按文本比会把用户的撤销当回声挡掉
   */
  private pushedDocs = new WeakSet<object>();

  /**
   * 脑图改了文本：旁边开着同一篇的 Markdown 编辑器马上跟上，不等落盘后 Obsidian 重新读入（约 2 秒）。
   * 只改动到的那一段，编辑器的光标、滚动、折叠都不动；不进编辑器自己的撤销记录（撤销在脑图里做）。
   * 落盘照旧由脑图这边存，编辑器那边内容一样不会再写
   */
  private pushToEditors(): void {
    for (const { cm } of this.sourceEditors()) {
      const change = editorChange(cm.state.doc.toString(), this.data);
      if (!change) continue;
      cm.dispatch({ changes: change, annotations: Transaction.addToHistory.of(false) });
      this.pushedDocs.add(cm.state.doc);
      this.agreed.set(cm, cm.state.doc.toString());
    }
  }

  /**
   * 每个旁边的编辑器和脑图最后一次文本一致时的样子（推过去之后、从它同步过来之后）。
   * 存盘前两边又不一样了，拿它当基准三方合并，才分得清哪些是编辑器里新打 / 撤销的、哪些是脑图新改的
   */
  private agreed = new WeakMap<object, string>();

  /**
   * 存盘前：旁边编辑器里有脑图还没同步过来的输入（用户刚打字 / 撤销，150ms 的同步还没到），先合进来再存。
   * 不然脑图延迟 2 秒的存盘会把旧文本写回去，Obsidian 再把它合回编辑器（在 Markdown 里撤销掉的字又冒出来）。
   * 没有基准（这个编辑器和脑图从没对上过，比如脑图改了还没存时才打开的 Markdown）就不动，照常存脑图的
   */
  private catchUpWithEditor(): void {
    if (!this.canvas || this.canvas.isBusy()) return;
    this.canvas.syncPending();
    const crlf = this.data.includes("\r\n");
    const mine = this.data.replace(/\r\n/g, "\n");
    for (const { cm } of this.sourceEditors()) {
      const text = cm.state.doc.toString();
      if (text === mine) {
        this.agreed.set(cm, text);
        continue;
      }
      const base = this.agreed.get(cm);
      if (base === undefined) continue;
      const merged = mergeExternal(base, mine, text);
      // 两边改到同一处：分不开，照常存脑图的（和外部改动冲突时一样以脑图为准）
      if (merged === null || merged === mine) continue;
      this.data = this.local = crlf ? merged.replace(/\n/g, "\r\n") : merged;
      this.reparse();
      // 合出来的结果编辑器那边也要有（脑图这边的改动）
      this.pushToEditors();
      return;
    }
  }

  /**
   * 旁边开着同一篇、源码模式（编辑 / 实时预览）的 Markdown 编辑器。阅读视图不算：它只在重新读入文件时重画，
   * 推了编辑器内容反而让落盘后的重新读入以为没变、不再重画
   */
  private sourceEditors(): { view: { requestSave?: () => void }; cm: EditorView }[] {
    const path = this.file?.path;
    if (!path) return [];
    const out: { view: { requestSave?: () => void }; cm: EditorView }[] = [];
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view as { file?: TFile | null; editor?: unknown; getMode?: () => string; requestSave?: () => void };
      if (view.file?.path !== path || view.getMode?.() !== "source") continue;
      const cm = (view.editor as { cm?: EditorView } | undefined)?.cm;
      if (cm) out.push({ view, cm });
    }
    return out;
  }

  /**
   * 旁边的 Markdown 编辑器正在改同一个文件：不等它落盘（约 2 秒），直接跟上。
   * 脑图这边有没提交的编辑时跳过，等落盘后走 setViewData 的正常合并。
   * path 是那段文字所属的文件：脑图这时已经换了别的文件就不收，免得把一篇笔记的内容存进另一篇（#30）
   */
  syncFromEditor(text: string, path: string, editor?: unknown): void {
    if (!this.canvas || !this.file || this.file.path !== path || text === this.data || this.canvas.isBusy()) return;
    // 快速通道不收空文本：真在 Markdown 里删空了，编辑器存盘后走 setViewData 照样跟上；这里收了，一次误报就把整张图清掉
    if (!text.trim() && this.data.trim()) {
      this.plugin.diag?.log("follow-skip", { file: path, reason: "empty", len: this.data.length });
      return;
    }
    // 自己刚推过去的那份转回来了：脑图这期间又改过的话 text 已经旧了，不收
    const doc = (editor as { cm?: EditorView } | undefined)?.cm?.state.doc;
    if (doc && this.pushedDocs.has(doc)) return;
    this.data = text;
    this.incomingOrigin = "follow";
    try {
      this.setViewData(text, false);
    } finally {
      this.incomingOrigin = "external";
    }
    // 脑图接下了编辑器的文本（没和脑图自己没存的改动合出别的样子）：两边一致了
    const cm = (editor as { cm?: EditorView } | undefined)?.cm;
    if (cm && cm.state.doc.toString() === this.data.replace(/\r\n/g, "\n")) this.agreed.set(cm, cm.state.doc.toString());
  }

  clear(): void {
    this.data = this.local = "";
    this.disk = null;
    this.doc = null;
    this.history.reset();
    this.canvas?.clearJumpHistory();
  }

  private applyFrontmatterOptions(doc: MindDoc): void {
    if (!this.canvas) return;
    const structure = frontmatterValue(doc.frontmatter, "mindmap-structure");
    this.canvas.setStructure(isStructure(structure) ? structure : this.plugin.settings.defaultStructure);
    const theme = frontmatterValue(doc.frontmatter, "mindmap-theme");
    this.canvas.setTheme(isThemeId(theme) ? theme : this.plugin.settings.defaultTheme);
    this.canvas.setEdge(edgeFromFrontmatter((k) => frontmatterValue(doc.frontmatter, k)));
    this.canvas.setBackground(frontmatterValue(doc.frontmatter, BACKGROUND_KEY));
  }

  /** 这张图上次清理以来用到过的图片附件（删除节点时清理不再使用的图片，见 attachment-cleanup.ts） */
  private usedImages: Map<TFile, string[]> | null = null;
  private sweepTimer: number | null = null;

  /** 脑图里的编辑改了文本：撤销让图片链接回来的，马上写回文件；删掉的，停手两秒再清理（剪切后马上粘贴就不动） */
  private imagesChanged(): void {
    if (!this.file) return;
    void this.plugin.janitor.restoreMissing(this.data, this.file.path);
    // 两秒内出现过的图片都记着（撤销回来又删掉的也算），到时候「出现过、现在没了」的才清理
    const seen = this.usedImages ?? new Map<TFile, string[]>();
    for (const [f, links] of this.plugin.janitor.images(this.data, this.file.path)) seen.set(f, [...new Set([...(seen.get(f) ?? []), ...links])]);
    this.usedImages = seen;
    const win = this.contentEl.win;
    if (this.sweepTimer !== null) win.clearTimeout(this.sweepTimer);
    this.sweepTimer = win.setTimeout(() => this.flushImageSweep(), 2000);
  }

  private flushImageSweep(): void {
    if (this.sweepTimer === null) return;
    this.contentEl.win.clearTimeout(this.sweepTimer);
    this.sweepTimer = null;
    const file = this.file;
    if (!file) return;
    const before = this.usedImages;
    const now = this.plugin.janitor.images(this.data, file.path);
    this.usedImages = now;
    if (!before || !this.plugin.settings.cleanAttachments) return;
    const removed = new Map([...before].filter(([f]) => !now.has(f)));
    if (!removed.size) return;
    const path = file.path;
    const snapshot = this.data;
    void this.plugin.janitor.sweep(removed, path, () => (this.file?.path === path ? this.data : snapshot));
  }

  /** 上次保存时折叠着的节点（路径），判断这次改动有没有改折叠 */
  private lastFolds: string | null = null;

  /** 上次看到的中心主题文字：改中心主题时笔记跟着改名，要知道改之前是不是和文件名一样 */
  private rootSeen: string | null = null;

  /**
   * 中心主题是一级标题、改之前和文件名一样（新建的图就是这样）：笔记跟着改名（设置「改中心主题时，和它同名的笔记一起改名」）。
   * 撤销也走这里，改回去时文件名也改回去。新名字不能当文件名、或者重名时，标题照改，只是笔记不改名，提示一下
   */
  private followRootRename(): void {
    const before = this.rootSeen;
    const doc = this.doc;
    this.rootSeen = doc ? doc.root.text : null;
    const file = this.file;
    if (!file || !doc || !doc.rootFromHeading || !this.plugin.settings.renameWithRoot) return;
    if (before === null || before.trim() !== file.basename) return;
    const name = doc.root.text.trim();
    if (!name || name === file.basename) return;
    const skip = (why: string): void => {
      new Notice(t("notice.renameWithRootSkipped", { name, why }));
    };
    if (/[\\/:*?"<>|#^[\]]/.test(name)) return skip(t("notice.rootBadChars"));
    const dir = file.parent && file.parent.path !== "/" ? `${file.parent.path}/` : "";
    const path = normalizePath(`${dir}${name}.${file.extension}`);
    const taken = this.app.vault.getAbstractFileByPath(path);
    if (taken && taken !== file) return skip(t("notice.nameTaken"));
    this.app.fileManager.renameFile(file, path).catch((e: unknown) => skip(String(e)));
  }

  private onDocChange(doc: MindDoc): void {
    // 中心主题是文件名（不是一级标题）时，改它就是给笔记改名（#27）；它本身不写进文件
    if (this.file && !doc.rootFromHeading && doc.root.text !== this.file.basename) this.renameFromRoot(doc, this.file);
    if (doc === this.doc) this.followRootRename();
    // 原文里这次没碰到的行保持原样（空行、缩进、行尾空格……），只有改动的地方按插件的格式写
    let next = blankBeforeNodeTables(preserveFormat(this.data, serializeMarkdown(doc), (text) => serializeMarkdown(this.parseText(text))));
    // 设置「列表项下的备注写成引用块」：这次改过的引用块备注后面补空行（合并时会被当成格式差异去掉）
    if (this.plugin.settings.quoteListNotes) next = blankAfterQuotedNotes(next, this.data);
    // 标题的标记从行末挪到下一行后，标题文字变了：别的笔记里指向旧标题（带着 %%标记%%）的链接跟着改
    if (this.file && next !== this.data) this.plugin.fixHeadingLinks(this.file, strippedMarkerRenames(this.data, next));
    if (next === this.data) return;
    this.history.push(this.data, next);
    this.data = this.local = next;
    this.pushToEditors();
    this.imagesChanged();
    // 「Markdown 跟着脑图折叠」：折叠状态变了就马上存，不等 Obsidian 两秒的延迟保存，Markdown 那边才跟得上
    const folds = this.plugin.settings.foldFollow ? foldedSignature(doc) : null;
    if (folds !== null && folds !== this.lastFolds) {
      this.lastFolds = folds;
      void this.save();
      return;
    }
    this.requestSave();
  }

  private renameFromRoot(doc: MindDoc, file: TFile): void {
    const name = doc.root.text.trim();
    const revert = (msg?: string) => {
      if (msg) new Notice(msg);
      doc.root.text = file.basename;
      this.contentEl.win.setTimeout(() => this.canvas?.render(), 0);
    };
    if (!name || name === file.basename) return revert();
    if (/[\\/:*?"<>|#^[\]]/.test(name)) return revert(t("notice.rootBadName"));
    const dir = file.parent && file.parent.path !== "/" ? `${file.parent.path}/` : "";
    const path = normalizePath(`${dir}${name}.${file.extension}`);
    const taken = this.app.vault.getAbstractFileByPath(path);
    if (taken && taken !== file) return revert(t("notice.rootNameTaken", { name }));
    doc.root.text = name;
    this.app.fileManager.renameFile(file, path).catch((e: unknown) => revert(String(e)));
  }

  // ---------- 画布左上角的导图标题（设置「在画布左上角显示导图标题」，B 站落尘-书生） ----------

  private titleInput: HTMLInputElement | null = null;

  private buildInlineTitle(host: HTMLElement): void {
    const input = host.createEl("input", { cls: "mm-inline-title", type: "text" });
    input.spellcheck = false;
    input.setAttribute("aria-label", t("settings.inlineTitle.name"));
    this.titleInput = input;
    const fit = () => input.style.setProperty("--mm-title-ch", String(Math.max(4, [...input.value].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2e80 ? 2 : 1), 0) + 1)));
    input.addEventListener("input", fit);
    // 画布的快捷键、拖动不管这里
    for (const type of ["keydown", "pointerdown", "wheel", "dblclick", "copy", "paste", "cut"]) input.addEventListener(type, (ev) => ev.stopPropagation());
    input.addEventListener("keydown", (ev) => {
      if (ev.isComposing) return;
      if (ev.key === "Enter") {
        ev.preventDefault();
        input.blur();
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        input.value = this.file?.basename ?? "";
        fit();
        input.blur();
      }
    });
    input.addEventListener("blur", () => void this.commitInlineTitle());
    this.updateInlineTitle();
  }

  /** 显示 / 隐藏，改名后（在哪改的都算）更新文字；正在改的时候不动 */
  updateInlineTitle(): void {
    const input = this.titleInput;
    if (!input) return;
    const show = this.plugin.settings.inlineTitle && !!this.file;
    input.toggleClass("is-hidden", !show);
    if (!show || input.ownerDocument.activeElement === input) return;
    input.value = this.file?.basename ?? "";
    input.dispatchEvent(new Event("input"));
  }

  private async commitInlineTitle(): Promise<void> {
    const input = this.titleInput;
    if (!input) return;
    await this.renameTo(input.value);
    this.updateInlineTitle();
  }

  /** 画布左上角的标题、顶部标题栏改名都走这里：名字不能用、已有同名文件时提示并不改 */
  private async renameTo(raw: string): Promise<void> {
    const file = this.file;
    if (!file) return;
    const name = raw.replace(/[\r\n]+/g, " ").trim();
    if (!name || name === file.basename) return;
    if (/[\\/:*?"<>|]/.test(name)) {
      new Notice(t("notice.renameBadName"));
      return;
    }
    const path = normalizePath(`${file.parent && !file.parent.isRoot() ? file.parent.path + "/" : ""}${name}.${file.extension}`);
    if (this.app.vault.getAbstractFileByPath(path)) {
      new Notice(t("notice.renameExists", { name }));
      return;
    }
    try {
      await this.app.fileManager.renameFile(file, path);
    } catch (e) {
      new Notice((e as Error).message);
    }
  }

  /**
   * 顶部标题栏点进去就能改名（#82），和 Markdown 视图一样：回车保存、Esc 取消、点别处保存。
   * Markdown 视图的这个功能是 Obsidian 内部的类做的，插件的视图用不上，这里照着做一份
   */
  private editableHeaderTitle(): void {
    // titleEl 不在公开的类型里，但每个视图都有（标题栏里的文件名）
    const el = (this as unknown as { titleEl?: HTMLElement }).titleEl;
    if (!el) return;
    el.tabIndex = -1;
    el.addClass("mm-header-title");
    // 手机上和 Obsidian 一样：碰一下才变成可编辑，免得一碰标题就弹键盘
    if (Platform.isMobileApp) this.registerDomEvent(el, "touchstart", () => (el.contentEditable = "true"));
    else el.contentEditable = "true";
    let cancelled = false;
    this.registerDomEvent(el, "focus", () => {
      cancelled = false;
      el.spellcheck = false;
    });
    this.registerDomEvent(el, "keydown", (ev) => {
      ev.stopPropagation();
      if (ev.isComposing) return;
      if (ev.key === "Enter" || ev.key === "Escape" || ev.key === "Tab") {
        ev.preventDefault();
        if (ev.key === "Escape") {
          cancelled = true;
          el.setText(this.file?.basename ?? "");
        }
        el.blur();
        this.canvas?.regainFocus();
      }
    });
    // 只要纯文字：粘贴带格式的内容、换行都不要
    this.registerDomEvent(el, "paste", (ev) => {
      ev.preventDefault();
      const text = (ev.clipboardData?.getData("text/plain") ?? "").replace(/[\r\n]+/g, " ");
      const sel = el.ownerDocument.getSelection();
      const range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
      if (!range || !el.contains(range.startContainer)) return;
      range.deleteContents();
      const node = el.ownerDocument.createTextNode(text);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      sel!.removeAllRanges();
      sel!.addRange(range);
    });
    this.registerDomEvent(el, "blur", () => {
      el.ownerDocument.getSelection()?.removeAllRanges();
      if (Platform.isMobileApp) el.contentEditable = "false";
      const text = el.getText();
      void (cancelled ? Promise.resolve() : this.renameTo(text)).then(() => {
        // 没改成（名字不能用、重名）或者取消：换回现在的文件名
        el.setText(this.file?.basename ?? "");
        el.scrollLeft = 0;
      });
    });
  }

  /**
   * 笔记改名了（在哪改的都算）：中心主题是文件名时跟着变。
   * Obsidian 库里任何文件改名、移动都会调每个视图的 onRename，由视图自己看是不是自己的文件（#59：改别的文件名，中心主题被改成那个名字）
   */
  async onRename(file: TFile): Promise<void> {
    await super.onRename(file);
    if (file !== this.file) return;
    this.updateInlineTitle();
    if (this.doc && !this.doc.rootFromHeading && this.doc.root.text !== file.basename) {
      this.doc.root.text = file.basename;
      this.canvas?.render();
    }
  }

  private persistTheme(theme: ThemeId): void {
    if (!this.doc) return;
    const value = theme === this.plugin.settings.defaultTheme ? null : theme;
    this.doc.frontmatter = setFrontmatterValue(this.doc.frontmatter, "mindmap-theme", value);
    if (!this.doc.frontmatter) this.doc.frontmatter = setFrontmatterValue("", "mindmap", "true");
    this.onDocChange(this.doc);
  }

  private persistBackground(color: string | null): void {
    if (!this.doc) return;
    this.doc.frontmatter = setFrontmatterValue(this.doc.frontmatter, BACKGROUND_KEY, color && `"${color}"`);
    if (!this.doc.frontmatter) this.doc.frontmatter = setFrontmatterValue("", "mindmap", "true");
    this.onDocChange(this.doc);
  }

  private persistEdge(edge: EdgeOptions): void {
    if (!this.doc) return;
    this.doc.frontmatter = setFrontmatterValue(this.doc.frontmatter, "mindmap-edge", edge.shape ?? null);
    this.doc.frontmatter = setFrontmatterValue(this.doc.frontmatter, "mindmap-edge-dash", edge.dashed === undefined ? null : String(edge.dashed));
    this.doc.frontmatter = setFrontmatterValue(this.doc.frontmatter, "mindmap-edge-corner", edge.sharp === undefined ? null : edge.sharp ? "sharp" : "round");
    if (!this.doc.frontmatter) this.doc.frontmatter = setFrontmatterValue("", "mindmap", "true");
    this.onDocChange(this.doc);
  }

  private persistStructure(structure: Structure): void {
    if (!this.doc) return;
    const value = structure === this.plugin.settings.defaultStructure ? null : structure;
    this.doc.frontmatter = setFrontmatterValue(this.doc.frontmatter, "mindmap-structure", value);
    if (!this.doc.frontmatter) this.doc.frontmatter = setFrontmatterValue("", "mindmap", "true");
    this.onDocChange(this.doc);
  }

  private undo(): void {
    // 锁定编辑时撤销重做也不动文件
    if (this.canvas?.isLocked()) return;
    const r = this.history.undo(this.data);
    if (!r) return;
    if ("conflict" in r) return void new Notice(t("notice.undoConflict"));
    this.data = this.local = r.text;
    this.pushToEditors();
    this.reparse();
    this.followRootRename();
    this.imagesChanged();
    this.requestSave();
  }

  private redo(): void {
    if (this.canvas?.isLocked()) return;
    const r = this.history.redo(this.data);
    if (!r) return;
    if ("conflict" in r) return void new Notice(t("notice.redoConflict"));
    this.data = this.local = r.text;
    this.pushToEditors();
    this.reparse();
    this.followRootRename();
    this.imagesChanged();
    this.requestSave();
  }

  /** 影响解析结果的设置变了（比如中心主题规则）：按当前文本重新解析 */
  reloadFromSettings(): void {
    if (!this.doc) return;
    // 画布上还没落盘的编辑先交出来，再按新规则重新解析，不然就丢了
    this.canvas?.flush();
    this.reparse();
  }

  /** 按这个视图的规则解析一段文本（文件名作兜底标题、中心主题规则、新节点的写法） */
  private parseText(text: string, lines?: Map<MindNode, number>): MindDoc {
    return parseMarkdown(text, {
      lines,
      fallbackTitle: this.file?.basename ?? "",
      ...this.plugin.rootRule(),
      // 只把标题当节点时新节点一律写成标题，能写到六级
      style: { listRoot: this.plugin.settings.newMapFormat === "list", maxHeadingLevel: this.plugin.settings.headingsOnly ? maxHeading() : this.plugin.settings.maxHeadingLevel, indent: indentString(this.plugin.settings.indent) },
    });
  }

  private reparse(): void {
    const prev = this.doc;
    this.doc = this.parseText(this.data);
    if (prev) adoptIds(prev.root, this.doc.root);
    this.applyFrontmatterOptions(this.doc);
    this.canvas?.setDoc(this.doc);
    // 撤销 / 重做可能把「加入复习」撤回或做回来：复习按钮、小绿点跟着变
    void this.refreshReview();
  }

}
