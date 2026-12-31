/**
 * 大纲面板：两页「大纲」「备注」，共用一个搜索框。
 * 大纲页是树的列表视图，和画布双向联动；备注页按大纲的顺序列出所有备注，单击定位、双击编辑（#85）。
 * 点行选中并居中；双击改名；键盘 ↑↓ 移动、Tab/Shift+Tab 升降级、Alt+↑↓ 排序、Enter 加兄弟、Delete 删除、Space 折叠。
 * 所有改动都通过画布的方法进行，Markdown 与画布随之更新。
 */

import { Menu, setIcon, setTooltip } from "obsidian";
import type { MindMapCanvas } from "./canvas";
import { t } from "./i18n";
import { InlineEditor, measureTextOrigin } from "./inline-editor";
import { adjustClickPoint, resolveInitialEditCaret, type EditCaretPoint } from "./edit-caret";
import { plainText } from "./inline";
import { NO_FILL } from "./markdown";
import { isSummaryTopic, MindNode, numberLabel, topicsOf, walkMap, withTopics } from "./model";
import { chooseOutlineTipPlacement, type OutlineDock, type OutlineEnsureVisibleReason, type OutlineTipPlacement } from "./outline-dock";
import { BRANCH_COLOR_COUNT } from "./theme";

/** 大纲折叠（#49）：默认大纲自己记折叠，不动脑图；打开 sync 就和以前一样直接折叠脑图 */
export interface OutlineFoldOptions {
  sync: () => boolean;
  setSync: (on: boolean) => void;
  /** 大纲自己的折叠状态（节点 id），放在视图上，关掉再开大纲面板还在 */
  folded: Set<string>;
  /** 点大纲定位时按分支方向靠边（设置 outlineReveal），不传就居中 */
  edge?: () => boolean;
  /** 面板在脑图的左边还是右边；不传就没有换边按钮 */
  side?: () => "left" | "right";
  switchSide?: () => void;
  /** 面板停靠位置：view 在脑图视图内，sidebar 在 Obsidian 侧边栏 */
  dock?: OutlineDock;
  /** 切换停靠位置（移到侧边栏 / 移回脑图） */
  onToggleDock?: () => void;
  /** 定位节点或打开备注前确保目标脑图标签页可见（例如侧栏中点击后台脑图的节点） */
  ensureVisible?: (reason?: OutlineEnsureVisibleReason) => Promise<void> | undefined;
  /** 打开时停在哪一页；换页时告诉宿主，关掉再开还在那一页 */
  tab?: OutlineTab;
  onTab?: (tab: OutlineTab) => void;
}

export type OutlineTab = "outline" | "notes";

export class OutlinePanel {
  readonly el: HTMLElement;
  private list: HTMLElement;
  private notesList: HTMLElement;
  private search: HTMLInputElement;
  private tab: OutlineTab;
  private tabButtons = new Map<OutlineTab, HTMLElement>();
  private sideButton: HTMLElement | null = null;
  /** 搜索框里的字（小写、去掉首尾空格），空串是没在搜 */
  private query = "";
  /** 大纲页搜索时要显示的节点：命中的和它们的上级 */
  private keep: Set<string> | null = null;
  /** 备注页的行，按节点编号留着复用：编辑完点另一条时，按下鼠标就会存备注、重新画列表，行换掉了这一下点击就丢了 */
  private noteRows = new Map<string, { el: HTMLElement; title: HTMLElement; body: HTMLElement; key: string; node: MindNode }>();
  /** 大纲页的行，按节点编号留着复用：改名途中直接点另一行时，按下鼠标就会提交并刷新，行换掉了这一下点击就丢了 */
  private rowEntries = new Map<string, { el: HTMLElement; node: MindNode; key: string }>();
  private rows = new Map<string, HTMLElement>();
  private editing: { node: MindNode; editor: InlineEditor; isNew: boolean } | null = null;
  private disposers: (() => void)[] = [];
  private destroyed = false;

  constructor(
    container: HTMLElement,
    private canvas: MindMapCanvas,
    onClose: () => void,
    private fold: OutlineFoldOptions = { sync: () => true, setSync: () => {}, folded: new Set() },
  ) {
    this.el = container;
    this.el.classList.add("mm-outline");
    this.el.tabIndex = 0;
    const header = createDiv();
    header.className = "mm-outline-header";
    this.tab = fold.tab ?? "outline";
    const tabs = createDiv({ cls: "mm-outline-tabs" });
    for (const id of ["outline", "notes"] as const) {
      const b = tabs.createEl("button", { cls: "mm-outline-tab", text: t(id === "outline" ? "outline.title" : "outline.notes") });
      b.type = "button";
      b.dataset.tab = id;
      b.addEventListener("click", () => this.setTab(id));
      this.tabButtons.set(id, b);
    }
    const close = createEl("button");
    close.type = "button";
    close.className = "mm-tool mm-outline-close";
    canvas.tipFor(close, t("outline.close"), "left");
    setIcon(close, "x");
    close.addEventListener("click", onClose);
    const levels = createEl("button");
    levels.type = "button";
    levels.className = "mm-tool mm-outline-levels";
    canvas.tipFor(levels, t("outline.levels"), "left");
    // 以前是 ≣ 字符，和行尾的备注标记 ≡ 几乎一样（用户反馈）
    setIcon(levels, "list-tree");
    levels.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.openLevelMenu(ev);
    });
    const tools = createDiv({ cls: "mm-outline-tools" });
    tools.append(levels);
    if (fold.switchSide) {
      const side = tools.createEl("button", { cls: "mm-tool mm-outline-side" });
      side.type = "button";
      side.addEventListener("click", () => fold.switchSide?.());
      this.sideButton = side;
    }
    if (fold.onToggleDock) {
      const dock = tools.createEl("button", { cls: "mm-tool mm-outline-dock" });
      dock.type = "button";
      const inSidebar = fold.dock === "sidebar";
      setIcon(dock, inSidebar ? "arrow-down-left" : "arrow-up-right");
      canvas.tipFor(dock, t(inSidebar ? "outline.toView" : "outline.toSidebar"), "left");
      dock.addEventListener("click", () => fold.onToggleDock?.());
    }
    tools.append(close);
    header.append(tabs, tools);
    const searchBox = createDiv({ cls: "mm-outline-search" });
    setIcon(searchBox.createSpan({ cls: "mm-outline-search-icon" }), "search");
    this.search = searchBox.createEl("input", { type: "text" });
    this.search.spellcheck = false;
    const clear = searchBox.createEl("button", { cls: "mm-outline-search-clear" });
    clear.type = "button";
    setIcon(clear, "x");
    canvas.tipFor(clear, t("outline.clearSearch"), "left");
    clear.addEventListener("click", () => {
      this.clearSearch();
      this.search.focus();
    });
    this.search.addEventListener("input", () => this.setQuery(this.search.value));
    this.list = createDiv();
    this.list.className = "mm-outline-list";
    this.notesList = createDiv({ cls: "mm-outline-notes" });
    this.el.append(header, searchBox, this.list, this.notesList);
    this.syncSide();
    this.syncTab();

    const onKey = (ev: KeyboardEvent) => this.onKeyDown(ev);
    this.el.addEventListener("keydown", onKey);
    this.disposers.push(() => this.el.removeEventListener("keydown", onKey));
    const onPointerOver = (ev: PointerEvent) => {
      const hit = targetElement(ev.target)?.closest<HTMLElement>(".mm-outline-row");
      if (hit && this.list.contains(hit)) this.syncRowTip(hit);
    };
    this.list.addEventListener("pointerover", onPointerOver, true);
    this.disposers.push(() => this.list.removeEventListener("pointerover", onPointerOver, true));
    const onScroll = () => this.updateTips();
    this.list.addEventListener("scroll", onScroll, { passive: true });
    this.disposers.push(() => this.list.removeEventListener("scroll", onScroll));
    const win = this.el.win ?? window;
    const onResize = () => this.updateTips();
    win.addEventListener("resize", onResize);
    this.disposers.push(() => win.removeEventListener("resize", onResize));
    this.refresh();
  }

  destroy(): void {
    this.destroyed = true;
    this.editing?.editor.destroy();
    this.editing = null;
    this.releaseRename();
    for (const d of this.disposers) d();
    this.rowEntries.clear();
    this.rows.clear();
    this.noteRows.clear();
    this.el.replaceChildren();
    this.el.classList.remove("mm-outline", "is-notes", "is-searching");
    (this.el.win ?? window).cancelAnimationFrame(this.tipFrame);
    this.el.style.removeProperty("--mm-ol-inset");
  }

  getTab(): OutlineTab {
    return this.tab;
  }

  /** 换边按钮：图标和提示写的是点了会到哪边 */
  syncSide(): void {
    const b = this.sideButton;
    if (!b) return;
    const right = this.onRight();
    setIcon(b, right ? "panel-left" : "panel-right");
    this.canvas.tipFor(b, t(right ? "outline.toLeft" : "outline.toRight"), "left");
    this.updateTips();
  }

  private onRight(): boolean {
    return this.fold.side?.() === "right";
  }

  private setTab(tab: OutlineTab): void {
    if (tab === this.tab) return;
    this.commitRename();
    this.tab = tab;
    this.fold.onTab?.(tab);
    this.syncTab();
    this.refresh();
    this.syncSelection(this.canvas.getPrimary());
  }

  private syncTab(): void {
    for (const [id, b] of this.tabButtons) {
      b.classList.toggle("is-active", id === this.tab);
      b.setAttribute("aria-pressed", String(id === this.tab));
    }
    this.el.classList.toggle("is-notes", this.tab === "notes");
    this.search.placeholder = t(this.tab === "notes" ? "outline.searchNotes" : "outline.search");
  }

  private setQuery(value: string): void {
    this.commitRename();
    const q = value.trim().toLowerCase();
    this.el.classList.toggle("is-searching", !!value);
    if (q === this.query) return;
    this.query = q;
    this.refresh();
    this.shownList().scrollTop = 0;
  }

  private clearSearch(): void {
    if (!this.search.value) return;
    this.search.value = "";
    this.setQuery("");
    this.syncSelection(this.canvas.getPrimary());
  }

  private shownList(): HTMLElement {
    return this.tab === "notes" ? this.notesList : this.list;
  }

  /** 重画正在看的那一页 */
  refresh(): void {
    if (this.tab === "notes") this.refreshNotes();
    else this.refreshOutline();
  }

  private runWithVisible(reason: OutlineEnsureVisibleReason, fn: () => void): void {
    const pending = this.fold.ensureVisible?.(reason);
    if (!pending) {
      fn();
      return;
    }
    void pending.then(() => {
      if (!this.destroyed) fn();
    });
  }

  /** 定位到节点：收在折叠分支里就先展开上级，选中，挪进视野 */
  private locate(node: MindNode, refocus = false): void {
    this.runWithVisible("locate", () => {
      this.canvas.revealFromOutline(node, this.fold.edge?.() ?? false, true);
      if (refocus && !this.editing) this.el.focus({ preventScroll: true });
    });
  }

  /** 有备注的节点，顺序和大纲一样；搜索时只留名字或备注里有这些字的 */
  private notedNodes(): { node: MindNode; text: string }[] {
    const doc = this.canvas.getDoc();
    const out: { node: MindNode; text: string }[] = [];
    if (!doc) return out;
    const visit = (n: MindNode) => {
      const text = this.canvas.noteText(n);
      if (text && (!this.query || text.toLowerCase().includes(this.query) || plainText(n.text).toLowerCase().includes(this.query))) out.push({ node: n, text });
      for (const c of withTopics(n.children)) visit(c);
    };
    visit(doc.root);
    return out;
  }

  private refreshNotes(): void {
    const list = this.notedNodes();
    const primary = this.canvas.getPrimary();
    const seen = new Set<string>();
    this.notesList.querySelector(".mm-outline-empty")?.remove();
    let at = this.notesList.firstElementChild;
    for (const { node, text } of list) {
      seen.add(node.id);
      let row = this.noteRows.get(node.id);
      if (!row) {
        row = this.createNoteRow(node);
        this.noteRows.set(node.id, row);
      }
      row.node = node;
      const key = `${this.query}\n${numberLabel(node) ?? ""}\n${node.text}\n${text}`;
      if (row.key !== key) {
        row.key = key;
        this.fillNoteRow(row, node, text);
      }
      row.el.classList.toggle("is-selected", node === primary);
      if (row.el === at) at = at.nextElementSibling;
      else this.notesList.insertBefore(row.el, at);
    }
    for (const [id, row] of this.noteRows) {
      if (seen.has(id)) continue;
      row.el.remove();
      this.noteRows.delete(id);
    }
    if (!list.length) this.notesList.createDiv({ cls: "mm-outline-empty", text: t(this.query ? "outline.noMatch" : "outline.noNotes") });
    this.updateTips();
  }

  private createNoteRow(node: MindNode): { el: HTMLElement; title: HTMLElement; body: HTMLElement; key: string; node: MindNode } {
    const el = createDiv({ cls: "mm-outline-note-row" });
    el.dataset.id = node.id;
    const row = { el, title: el.createDiv({ cls: "mm-outline-note-title" }), body: el.createDiv({ cls: "mm-outline-note-text" }), key: "", node };
    el.addEventListener("click", () => {
      this.locate(row.node, true);
    });
    el.addEventListener("dblclick", (ev) => {
      ev.preventDefault();
      this.runWithVisible("open-note", () => this.canvas.openNote(row.node));
    });
    return row;
  }

  private fillNoteRow(row: { title: HTMLElement; body: HTMLElement }, node: MindNode, text: string): void {
    const name = plainText(node.text).replace(/\s+/g, " ").trim();
    row.title.replaceChildren();
    if (!this.mark(row.title, name)) {
      if (name) this.canvas.renderOutlineText(row.title, node.text);
      else row.title.textContent = node.depth === 0 ? t("canvas.centralTopic") : node.table ? tableLabel(node.note) : t("canvas.searchEmptyNode");
    }
    const num = numberLabel(node);
    if (num) row.title.prepend(createSpan({ cls: "mm-num", text: `${num} ` }));
    // 只露两行：搜到的字在后面时，从它前面一点开始显示
    const flat = text.replace(/\s+/g, " ").trim();
    const hit = this.query ? flat.toLowerCase().indexOf(this.query) : -1;
    const from = hit > 20 ? hit - 12 : 0;
    const part = (from ? "…" : "") + flat.slice(from, from + 300);
    row.body.replaceChildren();
    if (!this.mark(row.body, part)) row.body.textContent = part;
  }

  /** 把命中的字标出来放进 host；没在搜、这段里没有就不动，返回 false */
  private mark(host: HTMLElement, text: string): boolean {
    const i = this.query ? text.toLowerCase().indexOf(this.query) : -1;
    if (i < 0) return false;
    host.append(text.slice(0, i));
    host.createEl("mark", { text: text.slice(i, i + this.query.length) });
    host.append(text.slice(i + this.query.length));
    return true;
  }

  private isEditingRow(row: HTMLElement, node: MindNode, target: EventTarget | null): boolean {
    return this.editing?.node === node || row.classList.contains("is-editing") || !!targetElement(target)?.closest(".mm-has-editor");
  }

  private createOutlineRow(node: MindNode): { el: HTMLElement; node: MindNode; key: string } {
    const row = createDiv();
    row.className = "mm-outline-row";
    row.dataset.id = node.id;
    const entry = { el: row, node, key: "" };
    row.addEventListener("click", (ev) => {
      if (this.isEditingRow(entry.el, entry.node, ev.target)) return;
      // 大纲自己折叠时，这一项在脑图上可能还收在折叠分支里：展开它的上级再选中
      this.locate(entry.node, true);
    });
    row.addEventListener("dblclick", (ev) => {
      if (this.isEditingRow(entry.el, entry.node, ev.target)) return;
      ev.preventDefault();
      this.startRename(entry.node, false, { x: ev.clientX, y: ev.clientY });
    });
    return entry;
  }

  private fillOutlineRow(
    entry: { el: HTMLElement; node: MindNode; key: string },
    node: MindNode,
    meta: { branchCol: string; isContext: boolean; canFold: boolean; folded: boolean; hasNote: boolean; tableText: string; num: string | null },
  ): void {
    const row = entry.el;
    row.dataset.id = node.id;
    row.style.setProperty("--depth", String(node.depth));
    // 大纲配色「按标题样式」：中心主题 H1、主主题 H2……第 6 层往下都按 H6
    row.dataset.h = String(Math.min(node.depth + 1, 6));
    if (meta.branchCol) row.style.setProperty("--mm-ol-branch", meta.branchCol);
    else row.style.removeProperty("--mm-ol-branch");
    // 概要主题按 Markdown 里的位置列在它括住的兄弟后面，标一下是概要
    row.classList.toggle("is-summary-topic", isSummaryTopic(node));
    row.classList.toggle("is-context", meta.isContext);
    row.replaceChildren();

    const chevron = createSpan();
    chevron.className = "mm-outline-chevron" + (meta.canFold ? "" : " is-leaf") + (meta.folded ? " is-folded" : "");
    // 和 gogoga Outline 一样用 chevron-right 图标（以前是 11px 的 ▾ 字符，太小不好点）；没有子节点的行留空位，文字对齐
    if (meta.canFold) setIcon(chevron, "chevron-right");
    chevron.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.toggle(entry.node);
    });
    row.append(chevron);

    if (node.color && node.color !== NO_FILL) {
      const dot = createSpan();
      dot.className = "mm-outline-dot";
      dot.dataset.color = node.color;
      if (!/^[a-z]+$/.test(node.color)) dot.style.background = node.color;
      row.append(dot);
    }

    const text = createSpan();
    text.className = "mm-outline-text";
    if (plainText(node.text)) {
      if (!this.mark(text, plainText(node.text))) {
        this.canvas.renderOutlineText(text, node.text);
      }
    } else if (node.depth === 0) text.textContent = t("canvas.centralTopic");
    else if (node.table) {
      // 只放了一张表格的节点（没写文字）：以前大纲里是一行空白，现在写「表格：表头几列」
      text.classList.add("is-placeholder");
      text.textContent = meta.tableText;
    }
    // 同级编号：和脑图里一样显示在前面
    if (meta.num) text.prepend(createSpan({ cls: "mm-num", text: `${meta.num} ` }));
    row.append(text);

    // 节点里显示的表格也存在备注里：备注里只有这张表时不算有备注，不画标记
    if (meta.hasNote) {
      const n = createSpan();
      n.className = "mm-outline-note";
      // 和右键「添加备注」同一个图标，不再和标题栏的层级按钮撞
      setIcon(n, "sticky-note");
      row.append(n);
    }
  }

  /** 按当前树更新所有行（按编号复用 DOM）；折叠的子树不显示，搜索时只留命中的和它们的上级 */
  private refreshOutline(): void {
    const doc = this.canvas.getDoc();
    if (!doc) return;
    if (this.editing) return; // 改名途中不重建，免得丢焦点
    const scroll = this.list.scrollTop;
    this.list.querySelector(".mm-outline-empty")?.remove();
    this.keep = this.query ? this.matching(doc.root) : null;
    const primary = this.canvas.getPrimary();
    // 大纲配色「按分支颜色」：和画布 rebuild 同一套分法（第几个主主题 % 6，主主题这层的概要跟着它括住的第一个）；
    // 颜色从画布上读，主题、自定义主题、深浅色都跟着画布走
    const branchOf = new Map<string, number>();
    doc.root.children.forEach((c, i) => walkMap(c, (n) => branchOf.set(n.id, i % BRANCH_COLOR_COUNT)));
    for (const tp of topicsOf(doc.root)) {
      const b = tp.topicOf && branchOf.get(tp.topicOf.id);
      if (b !== undefined) walkMap(tp, (n) => branchOf.set(n.id, b));
    }
    const cs = (this.canvas.el.win ?? window).getComputedStyle(this.canvas.el);
    const branchColor = Array.from({ length: BRANCH_COLOR_COUNT }, (_, i) => cs.getPropertyValue(`--mm-branch-${i}`).trim());
    const seen = new Set<string>();
    let at = this.list.firstElementChild;
    const visit = (node: MindNode) => {
      seen.add(node.id);
      let entry = this.rowEntries.get(node.id);
      if (!entry) {
        entry = this.createOutlineRow(node);
        this.rowEntries.set(node.id, entry);
      }
      entry.node = node;
      const b = branchOf.get(node.id);
      const branchCol = b !== undefined && branchColor[b] ? branchColor[b] : "";
      const plain = plainText(node.text);
      const matched = Boolean(this.query && plain.toLowerCase().includes(this.query));
      const isContext = Boolean(this.keep && plain && !matched);
      // 搜索时命中的都露出来，不看折叠：不画箭头
      const canFold = node.children.length > 0 && !this.keep;
      const folded = this.isFolded(node);
      const hasNote = Boolean(node.note && !(node.table && onlyTable(node.note)));
      const tableText = node.table ? tableLabel(node.note) : "";
      const num = numberLabel(node);
      const isSummary = isSummaryTopic(node);
      const key = `${this.query}\n${isContext ? 1 : 0}\n${node.depth}\n${branchCol}\n${isSummary ? 1 : 0}\n${canFold ? 1 : 0}\n${folded ? 1 : 0}\n${node.color ?? ""}\n${node.text}\n${tableText}\n${hasNote ? 1 : 0}\n${num ?? ""}`;
      if (entry.key !== key || entry.el.classList.contains("is-editing")) {
        entry.key = key;
        entry.el.classList.remove("is-editing");
        this.fillOutlineRow(entry, node, { branchCol, isContext, canFold, folded, hasNote, tableText, num });
      }
      entry.el.classList.toggle("is-selected", node === primary);
      if (entry.el === at) at = at.nextElementSibling;
      else this.list.insertBefore(entry.el, at);
      this.rows.set(node.id, entry.el);
      for (const c of this.shownKids(node)) visit(c);
    };
    if (!this.keep || this.keep.size) visit(doc.root);
    for (const [id, entry] of this.rowEntries) {
      if (seen.has(id)) continue;
      entry.el.remove();
      this.rowEntries.delete(id);
      this.rows.delete(id);
    }
    if (this.keep && !this.keep.size) this.list.createDiv({ cls: "mm-outline-empty", text: t("outline.noMatch") });
    this.list.scrollTop = scroll;
    this.updateTips();
  }

  /** 文字里有搜索词的节点，连同它们的上级 */
  private matching(root: MindNode): Set<string> {
    const out = new Set<string>();
    const visit = (n: MindNode): boolean => {
      let hit = plainText(n.text).toLowerCase().includes(this.query);
      for (const c of withTopics(n.children)) if (visit(c)) hit = true;
      if (hit) out.add(n.id);
      return hit;
    };
    visit(root);
    return out;
  }

  private rowTipPlacement(row: HTMLElement): OutlineTipPlacement {
    const win = this.el.win ?? window;
    const rr = row.getBoundingClientRect();
    const rect = rr.width > 0 ? rr : this.el.getBoundingClientRect();
    return chooseOutlineTipPlacement({
      rect,
      viewport: { width: win.innerWidth, height: win.innerHeight },
      preferredSide: this.fold.dock === "view" ? (this.onRight() ? "left" : "right") : null,
    });
  }

  private clearRowTip(row: HTMLElement): void {
    if (row.hasAttribute("aria-label") || row.hasAttribute("data-tooltip-position")) {
      setTooltip(row, "");
      row.removeAttribute("aria-label");
      row.removeAttribute("data-tooltip-position");
    }
  }

  private syncRowTip(row: HTMLElement): void {
    if (row.classList.contains("is-editing")) {
      this.clearRowTip(row);
      return;
    }
    const text = row.querySelector<HTMLElement>(".mm-outline-text");
    if (!text) return;
    const cut = text.scrollWidth > text.clientWidth + 1;
    const full = cut ? (text.textContent ?? "").trim() : "";
    if (!full) {
      this.clearRowTip(row);
      return;
    }
    const placement = this.rowTipPlacement(row);
    const curText = row.getAttribute("aria-label");
    const curPos = row.getAttribute("data-tooltip-position") ?? "bottom";
    if (curText !== full || curPos !== placement) {
      // Obsidian 的 setTooltip 切到默认的 "bottom" 时不会清掉旧的 data-tooltip-position，先清再设
      this.clearRowTip(row);
      setTooltip(row, full, { placement });
    }
  }

  /** 被省略号截断的行：鼠标停上去显示全文（宽度变了要重算，拖大纲宽度时调用） */
  updateTips(): void {
    const win = this.el.win ?? window;
    win.cancelAnimationFrame(this.tipFrame);
    this.tipFrame = win.requestAnimationFrame(() => {
      // 在右边时右下角的状态栏压在面板上：列表底下多留一截，最后几行能滚出来
      this.el.style.setProperty("--mm-ol-inset", `${Math.round(this.canvas.coverOver(this.el))}px`);
      for (const row of this.rows.values()) {
        this.syncRowTip(row);
      }
    });
  }
  private tipFrame = 0;

  private isFolded(node: MindNode): boolean {
    return this.fold.sync() ? !!node.folded : this.fold.folded.has(node.id);
  }

  private shownChildren(node: MindNode): MindNode[] {
    return this.isFolded(node) ? [] : node.children;
  }

  /** 列在这一行下面的行 */
  private shownKids(node: MindNode): MindNode[] {
    const keep = this.keep;
    return keep ? withTopics(node.children).filter((c) => keep.has(c.id)) : withTopics(this.shownChildren(node));
  }

  private toggle(node: MindNode): void {
    if (this.keep) return;
    if (this.fold.sync()) {
      this.canvas.toggleFold(node);
      return;
    }
    if (!this.fold.folded.delete(node.id)) this.fold.folded.add(node.id);
    this.refresh();
  }

  /** 大纲只显示到第 level 层（null = 全部展开）；同步模式下就是脑图的「显示到第 N 层」 */
  setLevel(level: number | null): void {
    const doc = this.canvas.getDoc();
    if (!doc) return;
    if (this.fold.sync()) {
      this.canvas.setFoldLevel(level);
      return;
    }
    this.fold.folded.clear();
    if (level !== null) walkMap(doc.root, (n) => {
      if (n.children.length && n.depth >= level) this.fold.folded.add(n.id);
    });
    this.refresh();
  }

  private openLevelMenu(ev: MouseEvent): void {
    const menu = new Menu();
    menu.addItem((i) => i.setTitle(t("canvas.expandAll")).onClick(() => this.setLevel(null)));
    menu.addItem((i) => i.setTitle(t("canvas.mainTopicsOnly")).onClick(() => this.setLevel(1)));
    menu.addItem((i) => i.setTitle(t("canvas.showToLevel", { n: 2 })).onClick(() => this.setLevel(2)));
    menu.addItem((i) => i.setTitle(t("canvas.showToLevel", { n: 3 })).onClick(() => this.setLevel(3)));
    menu.addSeparator();
    menu.addItem((i) =>
      i
        .setTitle(t("outline.foldSync"))
        .setChecked(this.fold.sync())
        .onClick(() => {
          this.fold.setSync(!this.fold.sync());
          this.refresh();
        }),
    );
    menu.showAtMouseEvent(ev);
  }

  syncSelection(primary: MindNode | null): void {
    if (this.tab === "notes") {
      for (const row of this.noteRows.values()) row.el.classList.toggle("is-selected", row.node === primary);
      if (primary) this.noteRows.get(primary.id)?.el.scrollIntoView({ block: "nearest" });
      return;
    }
    for (const row of this.rows.values()) row.classList.remove("is-selected");
    if (!primary) return;
    // 选中的节点在大纲里收着：高亮最近的那个露出来的上级
    let shown: MindNode | null = primary;
    while (shown && !this.rows.has(shown.id)) shown = shown.parent;
    if (!shown) return;
    const row = this.rows.get(shown.id);
    if (!row) return;
    row.classList.add("is-selected");
    row.scrollIntoView({ block: "nearest" });
  }

  /** 正在看的那一页从上到下列着的节点，↑↓ 按它走 */
  private visibleNodes(): MindNode[] {
    const doc = this.canvas.getDoc();
    if (!doc || (this.keep && !this.keep.size)) return [];
    if (this.tab === "notes") return this.notedNodes().map((x) => x.node);
    const out: MindNode[] = [];
    const visit = (n: MindNode) => {
      out.push(n);
      for (const c of this.shownKids(n)) visit(c);
    };
    visit(doc.root);
    return out;
  }

  /** 搜索框里的按键：↓ / 回车到列表里的第一项，Esc 清掉搜索（没有字时回到列表）；其余是打字，不能当成节点的快捷键 */
  private onSearchKey(ev: KeyboardEvent): void {
    ev.stopPropagation();
    if (ev.isComposing || ev.keyCode === 229) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      if (this.search.value) this.clearSearch();
      else this.el.focus({ preventScroll: true });
      return;
    }
    if (ev.key !== "Enter" && ev.key !== "ArrowDown") return;
    ev.preventDefault();
    const q = this.query;
    const list = this.visibleNodes();
    const first = this.tab === "outline" && q ? list.find((n) => plainText(n.text).toLowerCase().includes(q)) : list[0];
    if (!first) return;
    this.locate(first, true);
  }

  private onKeyDown(ev: KeyboardEvent): void {
    if (ev.target === this.search) {
      this.onSearchKey(ev);
      return;
    }
    // 按钮上的空格、回车是按按钮
    if ((ev.target as HTMLElement).closest?.("button") && (ev.key === " " || ev.key === "Enter" || ev.key === "Tab")) return;
    if (this.editing) {
      // 输入法组字中的按键归输入法，不然回车会把拼音分隔符一起提交
      if (ev.isComposing || ev.keyCode === 229) {
        ev.stopPropagation();
        return;
      }
      if (ev.key === "Enter") {
        ev.preventDefault();
        this.commitRename();
      } else if (ev.key === "Escape") {
        // 和画布一样，Esc 保留打的字
        ev.preventDefault();
        this.commitRename();
      } else if (ev.key === "Tab") {
        ev.preventDefault();
        const node = this.editing.node;
        this.commitRename();
        if (ev.shiftKey) this.canvas.outdentNode(node);
        else this.canvas.indentNode(node);
      }
      ev.stopPropagation();
      return;
    }
    if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      ev.stopPropagation();
      this.canvas.undo(ev.shiftKey);
      return;
    }
    const node = this.canvas.getPrimary();
    const list = this.visibleNodes();
    const idx = node ? list.indexOf(node) : -1;
    const alt = ev.altKey;
    if (this.tab === "notes") {
      // 备注页只有走动和打开：删除、升降级这些不能在这里误伤节点
      if ((ev.key === "ArrowUp" || ev.key === "ArrowDown") && !alt) {
        ev.preventDefault();
        const next = list[ev.key === "ArrowUp" ? Math.max(0, idx - 1) : Math.min(list.length - 1, idx + 1)];
        if (next) this.locate(next);
      } else if ((ev.key === "Enter" || ev.key === "F2") && node && idx >= 0) {
        ev.preventDefault();
        this.runWithVisible("open-note", () => this.canvas.openNote(node));
      }
      return;
    }
    switch (ev.key) {
      case "ArrowUp":
      case "ArrowDown": {
        ev.preventDefault();
        if (alt && node) {
          this.canvas.moveSibling(node, ev.key === "ArrowUp" ? -1 : 1);
          return;
        }
        const next = list[ev.key === "ArrowUp" ? Math.max(0, idx - 1) : Math.min(list.length - 1, idx + 1)];
        if (next) {
          this.runWithVisible("locate", () => {
            this.canvas.revealFromOutline(next, this.fold.edge?.() ?? false);
          });
        }
        return;
      }
      case "Tab":
        ev.preventDefault();
        if (!node) return;
        if (ev.shiftKey) this.canvas.outdentNode(node);
        else this.canvas.indentNode(node);
        return;
      case "Enter": {
        ev.preventDefault();
        if (!node) return;
        // 新节点还没有字，搜索时列不出来
        this.clearSearch();
        const created = node.parent ? this.canvas.insertSibling(node) : this.canvas.insertChild(node);
        if (created) this.startRename(created, true);
        return;
      }
      case "Delete":
      case "Backspace":
        ev.preventDefault();
        if (node) this.canvas.deleteNode(node);
        return;
      case " ":
        ev.preventDefault();
        if (node?.children.length) this.toggle(node);
        return;
      case "F2":
        ev.preventDefault();
        if (node) this.startRename(node);
        return;
      default:
        return;
    }
  }

  startRename(node: MindNode, isNew = false, point?: EditCaretPoint): void {
    if (!this.canvas.isEditable()) return;
    if (this.editing?.node === node) return;
    if (this.editing) this.commitRename();
    const row = this.rows.get(node.id);
    const text = row?.querySelector<HTMLElement>(".mm-outline-text");
    if (!row || !text) return;
    this.canvas.select(node);
    this.clearRowTip(row);
    const initial = resolveInitialEditCaret({
      mode: this.canvas.editCaret(),
      selectDefault: isNew && node.text.length > 0,
      point,
    });
    const mountCaret = initial.kind === "point" ? "select" : initial.kind;
    const beforeOrigin = initial.kind === "point" && node.text.length > 0 ? measureTextOrigin(text, ".mm-num") : null;
    row.classList.add("is-editing");
    const entry = this.rowEntries.get(node.id);
    if (entry) entry.key = "";
    const editor: InlineEditor = new InlineEditor(text, {
      text: node.text,
      selectAll: mountCaret === "select",
      initialCaret: mountCaret,
      multiline: false,
      linkTitle: this.canvas.linkTitle,
      hideSyntax: this.canvas.hideSyntax(),
      autoPair: this.canvas.autoPairOn,
      // Enter、Esc、Tab 走面板的按键处理（编辑中它会拦下事件，不再往面板上冒）；别的键归编辑框
      onKey: (ev) => {
        this.onKeyDown(ev);
        return ev.defaultPrevented;
      },
      onBlur: () => {
        // 点到别处才结束的：焦点归点的那个地方（搜索框、画布），不抢回面板
        if (this.editing?.editor === editor) this.commitRename(false, false);
      },
    });
    if (initial.kind === "point") {
      const target = adjustClickPoint(initial.point, beforeOrigin, measureTextOrigin(editor.view.contentDOM));
      editor.selectAt(target.x, target.y);
    }
    this.editing = { node, editor, isNew };
    this.rename = { node, text: () => this.renameText(editor), commit: () => this.commitRename(false, false) };
    this.canvas.outlineRename = this.rename;
  }

  private rename: MindMapCanvas["outlineRename"] = null;
  private releaseRename(): void {
    if (this.rename && this.canvas.outlineRename === this.rename) this.canvas.outlineRename = null;
    this.rename = null;
  }

  private renameText(editor: InlineEditor): string {
    return editor.savedText.replace(/\s*\n\s*/g, " ").trim();
  }

  commitRename(cancel = false, refocus = true): void {
    const e = this.editing;
    if (!e) return;
    this.editing = null;
    this.releaseRename();
    const raw = this.renameText(e.editor);
    e.editor.destroy();
    const row = this.rows.get(e.node.id);
    if (row) row.classList.remove("is-editing");
    const entry = this.rowEntries.get(e.node.id);
    if (entry) entry.key = "";
    if (cancel ? e.isNew : raw === "" && e.isNew) {
      this.canvas.deleteNode(e.node);
      if (refocus) this.el.focus({ preventScroll: true });
      return;
    }
    if (!cancel && raw !== e.node.text) this.canvas.renameNode(e.node, raw);
    else this.refresh();
    if (refocus) this.el.focus({ preventScroll: true });
  }
}

function targetElement(target: EventTarget | null): Element | null {
  const t = target as (Node & Partial<Element>) | null;
  if (!t) return null;
  return typeof t.closest === "function" ? (t as Element) : t.parentElement ?? null;
}

/** 只有表格的节点在大纲里的名字：「表格：甲、乙、丙」（取备注里第一张表的表头）；读不出表头就只写「表格」 */
export function tableLabel(note: string | undefined): string {
  const head = (note ?? "").split("\n").find((l) => /^\s*\|/.test(l));
  const cells = head
    ? head
        .trim()
        .replace(/^\||\|$/g, "")
        .split(/(?<!\\)\|/)
        .map((c) => plainText(c.trim()))
        .filter(Boolean)
    : [];
  return cells.length ? t("outline.tableWith", { cols: cells.join(t("outline.tableSep")) }) : t("outline.table");
}

/** 备注里除了表格行（和 gogoga-table 注释、空行）没有别的 */
function onlyTable(note: string): boolean {
  return note.split("\n").every((l) => !l.trim() || /^\s*\|/.test(l) || /^\s*<!--\s*gogoga-table:/.test(l));
}
