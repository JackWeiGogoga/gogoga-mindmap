/**
 * 大纲面板：树的列表视图，和画布双向联动。
 * 点行选中并居中；双击改名；键盘 ↑↓ 移动、Tab/Shift+Tab 升降级、Alt+↑↓ 排序、Enter 加兄弟、Delete 删除、Space 折叠。
 * 所有改动都通过画布的方法进行，Markdown 与画布随之更新。
 */

import { Menu, setIcon, setTooltip } from "obsidian";
import type { MindMapCanvas } from "./canvas";
import { t } from "./i18n";
import { InlineEditor } from "./inline-editor";
import { plainText } from "./inline";
import { isSummaryTopic, MindNode, numberLabel, topicsOf, walkMap, withTopics } from "./model";
import { BRANCH_COLOR_COUNT } from "./theme";

/** 大纲折叠（#49）：默认大纲自己记折叠，不动脑图；打开 sync 就和以前一样直接折叠脑图 */
export interface OutlineFoldOptions {
  sync: () => boolean;
  setSync: (on: boolean) => void;
  /** 大纲自己的折叠状态（节点 id），放在视图上，关掉再开大纲面板还在 */
  folded: Set<string>;
  /** 点大纲定位时按分支方向靠边（设置 outlineReveal），不传就居中 */
  edge?: () => boolean;
}

export class OutlinePanel {
  readonly el: HTMLElement;
  private list: HTMLElement;
  private rows = new Map<string, HTMLElement>();
  private editing: { node: MindNode; editor: InlineEditor; isNew: boolean } | null = null;
  private disposers: (() => void)[] = [];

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
    const title = createSpan();
    title.textContent = t("outline.title");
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
    tools.append(levels, close);
    header.append(title, tools);
    this.list = createDiv();
    this.list.className = "mm-outline-list";
    this.el.append(header, this.list);

    const onKey = (ev: KeyboardEvent) => this.onKeyDown(ev);
    this.el.addEventListener("keydown", onKey);
    this.disposers.push(() => this.el.removeEventListener("keydown", onKey));
    this.refresh();
  }

  destroy(): void {
    this.editing?.editor.destroy();
    this.editing = null;
    for (const d of this.disposers) d();
    this.el.replaceChildren();
    this.el.classList.remove("mm-outline");
  }

  /** 按当前树重建所有行；折叠的子树不显示 */
  refresh(): void {
    const doc = this.canvas.getDoc();
    if (!doc) return;
    if (this.editing) return; // 改名途中不重建，免得丢焦点
    const scroll = this.list.scrollTop;
    this.list.replaceChildren();
    this.rows.clear();
    const primary = this.canvas.getPrimary();
    // 大纲配色「按分支颜色」：和画布 rebuild 同一套分法（第几个主主题 % 6，主主题这层的概要跟着它括住的第一个）；
    // 颜色从画布上读，主题、自定义主题、深浅色都跟着画布走
    const branchOf = new Map<string, number>();
    doc.root.children.forEach((c, i) => walkMap(c, (n) => branchOf.set(n.id, i % BRANCH_COLOR_COUNT)));
    for (const tp of topicsOf(doc.root)) {
      const b = tp.topicOf && branchOf.get(tp.topicOf.id);
      if (b !== undefined) walkMap(tp, (n) => branchOf.set(n.id, b));
    }
    const cs = getComputedStyle(this.canvas.el);
    const branchColor = Array.from({ length: BRANCH_COLOR_COUNT }, (_, i) => cs.getPropertyValue(`--mm-branch-${i}`).trim());
    const visit = (node: MindNode) => {
      const row = createDiv();
      row.className = "mm-outline-row";
      row.dataset.id = node.id;
      row.style.setProperty("--depth", String(node.depth));
      // 大纲配色「按标题样式」：中心主题 H1、主主题 H2……第 6 层往下都按 H6
      row.dataset.h = String(Math.min(node.depth + 1, 6));
      const b = branchOf.get(node.id);
      if (b !== undefined && branchColor[b]) row.style.setProperty("--mm-ol-branch", branchColor[b]);
      if (node === primary) row.classList.add("is-selected");
      // 概要主题按 Markdown 里的位置列在它括住的兄弟后面，标一下是概要
      if (isSummaryTopic(node)) row.classList.add("is-summary-topic");

      const chevron = createSpan();
      chevron.className = "mm-outline-chevron" + (node.children.length ? "" : " is-leaf") + (this.isFolded(node) ? " is-folded" : "");
      // 和 gogoga Outline 一样用 chevron-right 图标（以前是 11px 的 ▾ 字符，太小不好点）；没有子节点的行留空位，文字对齐
      if (node.children.length) setIcon(chevron, "chevron-right");
      chevron.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.toggle(node);
      });
      row.append(chevron);

      if (node.color) {
        const dot = createSpan();
        dot.className = "mm-outline-dot";
        dot.dataset.color = node.color;
        if (!/^[a-z]+$/.test(node.color)) dot.style.background = node.color;
        row.append(dot);
      }

      const text = createSpan();
      text.className = "mm-outline-text";
      if (plainText(node.text)) this.canvas.renderOutlineText(text, node.text);
      else if (node.depth === 0) text.textContent = t("canvas.centralTopic");
      else if (node.table) {
        // 只放了一张表格的节点（没写文字）：以前大纲里是一行空白（zhiqiang 反馈），现在写「表格：表头几列」
        text.classList.add("is-placeholder");
        text.textContent = tableLabel(node.note);
      }
      // 同级编号：和脑图里一样显示在前面
      const num = numberLabel(node);
      if (num) text.prepend(createSpan({ cls: "mm-num", text: `${num} ` }));
      row.append(text);

      // 节点里显示的表格也存在备注里：备注里只有这张表时不算有备注，不画标记
      if (node.note && !(node.table && onlyTable(node.note))) {
        const n = createSpan();
        n.className = "mm-outline-note";
        // 和右键「添加备注」同一个图标，不再和标题栏的层级按钮撞
        setIcon(n, "sticky-note");
        row.append(n);
      }

      row.addEventListener("click", () => {
        // 大纲自己折叠时，这一项在脑图上可能还收在折叠分支里：展开它的上级再选中
        this.canvas.unfoldAncestors(node);
        this.canvas.select(node);
        this.canvas.revealFromOutline(node, this.fold.edge?.() ?? false);
        this.el.focus({ preventScroll: true });
      });
      row.addEventListener("dblclick", (ev) => {
        ev.preventDefault();
        this.startRename(node);
      });
      this.list.append(row);
      this.rows.set(node.id, row);
      for (const c of withTopics(this.shownChildren(node))) visit(c);
    };
    visit(doc.root);
    this.list.scrollTop = scroll;
    this.updateTips();
  }

  /** 被省略号截断的行：鼠标停上去显示全文（宽度变了要重算，拖大纲宽度时调用） */
  updateTips(): void {
    const win = this.el.win ?? window;
    win.cancelAnimationFrame(this.tipFrame);
    this.tipFrame = win.requestAnimationFrame(() => {
      for (const row of this.rows.values()) {
        const text = row.querySelector<HTMLElement>(".mm-outline-text");
        if (!text) continue;
        const cut = text.scrollWidth > text.clientWidth + 1;
        const full = cut ? (text.textContent ?? "").trim() : "";
        if (full) setTooltip(row, full, { placement: "right" });
        else if (row.hasAttribute("aria-label")) {
          row.removeAttribute("aria-label");
          row.removeAttribute("data-tooltip-position");
        }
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

  private toggle(node: MindNode): void {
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

  private visibleNodes(): MindNode[] {
    const doc = this.canvas.getDoc();
    if (!doc) return [];
    const out: MindNode[] = [];
    const visit = (n: MindNode) => {
      out.push(n);
      for (const c of withTopics(this.shownChildren(n))) visit(c);
    };
    visit(doc.root);
    return out;
  }

  private onKeyDown(ev: KeyboardEvent): void {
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
    const node = this.canvas.getPrimary();
    const list = this.visibleNodes();
    const idx = node ? list.indexOf(node) : -1;
    const alt = ev.altKey;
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
          this.canvas.select(next);
          this.canvas.revealFromOutline(next, this.fold.edge?.() ?? false);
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

  startRename(node: MindNode, isNew = false): void {
    if (!this.canvas.isEditable()) return;
    if (this.editing) this.commitRename();
    const row = this.rows.get(node.id);
    const text = row?.querySelector<HTMLElement>(".mm-outline-text");
    if (!row || !text) return;
    this.canvas.select(node);
    row.classList.add("is-editing");
    const editor: InlineEditor = new InlineEditor(text, {
      text: node.text,
      selectAll: true,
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
        if (this.editing?.editor === editor) this.commitRename();
      },
    });
    this.editing = { node, editor, isNew };
  }

  commitRename(cancel = false): void {
    const e = this.editing;
    if (!e) return;
    this.editing = null;
    const raw = e.editor.savedText.replace(/\s*\n\s*/g, " ").trim();
    e.editor.destroy();
    if (cancel ? e.isNew : raw === "" && e.isNew) {
      this.canvas.deleteNode(e.node);
      this.el.focus({ preventScroll: true });
      return;
    }
    if (!cancel && raw !== e.node.text) this.canvas.renameNode(e.node, raw);
    else this.refresh();
    this.el.focus({ preventScroll: true });
  }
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
