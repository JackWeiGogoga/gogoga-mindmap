import { App, Platform, prepareFuzzySearch, renderResults, type SearchResult, SuggestModal, TFile } from "obsidian";
import { t } from "./i18n";
import { type BlockCandidate, type HeadingCandidate, rankBlocks, rankHeadings } from "./link-rank";
import { clipboardDisplay, clipboardTarget, parseNotePickerQuery, shouldOfferCreateNote } from "./note-picker-core";
import { type ClipboardLink, parseClipboardLink } from "./paste-link";

export type NotePickResult = { kind: "link"; target: string } | { kind: "new"; name: string };

export interface NotePickerOptions {
  suggested: string;
  sourcePath: string;
  listHeadings: (path: string) => HeadingCandidate[];
  listBlocks: (path: string) => BlockCandidate[] | Promise<BlockCandidate[]>;
  ensureBlockId: (path: string, block: BlockCandidate) => string | null | Promise<string | null>;
  onPick: (result: NotePickResult | null) => void;
}

export type PickItem =
  | { kind: "clipboard"; link: ClipboardLink }
  | { kind: "direct"; link: ClipboardLink }
  | { kind: "new"; name: string }
  | { kind: "file"; file: TFile; match?: SearchResult }
  | { kind: "heading"; path: string; heading: HeadingCandidate }
  | { kind: "block"; path: string; block: BlockCandidate };

const MAX_SUB_ITEMS = 50;
const CLIPBOARD_TIMEOUT_MS = 150;

/** 选一篇已有笔记（支持 #标题 / #^块 下钻）、使用剪贴板链接（桌面端），或新建一篇笔记 */
export class NotePickerModal extends SuggestModal<PickItem> {
  private picked = false;
  private reqSeq = 0;
  private files: TFile[];
  private lastItems: PickItem[] = [];
  private blockCache = new Map<string, BlockCandidate[]>();
  private clipboardLink: ClipboardLink | null = null;
  private clipboardReady = false;
  private clipboardPending: Promise<ClipboardLink | null> | null = null;
  private keydownHandler: ((ev: KeyboardEvent) => void) | null = null;
  private beforeInputHandler: ((ev: InputEvent) => void) | null = null;

  constructor(
    app: App,
    private opts: NotePickerOptions,
  ) {
    super(app);
    this.files = app.vault.getMarkdownFiles().sort((a, b) => b.stat.mtime - a.stat.mtime);
    this.setPlaceholder(t("notePicker.placeholder"));
    this.setInstructions([
      { command: "↑↓", purpose: t("picker.navigate") },
      { command: "Tab / # / ^", purpose: t("picker.drillDown") },
      { command: "↵", purpose: t("picker.link") },
      { command: "esc", purpose: t("picker.dismiss") },
    ]);
    if (!Platform.isMobile) {
      this.clipboardPending = this.readClipboardLink();
    } else {
      this.clipboardReady = true;
    }
  }

  private async readClipboardLink(): Promise<ClipboardLink | null> {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return null;
      return parseClipboardLink(text);
    } catch {
      return null;
    }
  }

  onOpen(): void {
    this.keydownHandler = (ev: KeyboardEvent) => this.onInputKeyDown(ev);
    this.beforeInputHandler = (ev: InputEvent) => this.onInputBeforeInput(ev);
    this.inputEl.addEventListener("keydown", this.keydownHandler, true);
    this.inputEl.addEventListener("beforeinput", this.beforeInputHandler, true);
    void super.onOpen();
  }

  private activeItem(): PickItem | null {
    const chooser = (this as unknown as { chooser?: { values?: PickItem[] | null; selectedItem?: number } }).chooser;
    if (chooser?.values && typeof chooser.selectedItem === "number") {
      return chooser.values[chooser.selectedItem] ?? null;
    }
    const items = [...this.resultContainerEl.querySelectorAll(".suggestion-item")];
    const idx = items.findIndex((el) => el.classList.contains("is-selected"));
    return idx >= 0 ? (this.lastItems[idx] ?? null) : null;
  }

  private linkPathOf(file: TFile): string {
    return this.app.metadataCache.fileToLinktext(file, this.opts.sourcePath, true);
  }

  private setQuery(next: string): void {
    this.inputEl.value = next;
    this.inputEl.setSelectionRange(next.length, next.length);
    this.inputEl.dispatchEvent(new Event("input", { bubbles: true }));
  }

  private drillWith(trigger: "#" | "^"): boolean {
    const val = this.inputEl.value;
    if (this.inputEl.selectionStart !== val.length || this.inputEl.selectionEnd !== val.length) return false;
    if (!val.trim()) return false;
    if (parseNotePickerQuery(val).kind !== "file") return false;
    const sel = this.activeItem();
    if (sel?.kind !== "file") return false;
    const linkPath = this.linkPathOf(sel.file);
    this.setQuery(`${linkPath}${trigger === "^" ? "#^" : "#"}`);
    return true;
  }

  private onInputKeyDown(ev: KeyboardEvent): void {
    if (ev.isComposing || ev.keyCode === 229) return;
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.key === "Tab" && !ev.shiftKey) {
      const parsed = parseNotePickerQuery(this.inputEl.value);
      if (parsed.kind === "file") {
        const sel = this.activeItem();
        const file =
          sel?.kind === "file"
            ? sel.file
            : parsed.query.trim()
              ? this.lastItems.find((x): x is Extract<PickItem, { kind: "file" }> => x.kind === "file")?.file
              : undefined;
        if (!file) return;
        ev.preventDefault();
        ev.stopPropagation();
        this.setQuery(`${this.linkPathOf(file)}#`);
      } else if (parsed.kind === "heading" && !parsed.query) {
        ev.preventDefault();
        ev.stopPropagation();
        this.setQuery(`${parsed.path}#^`);
      }
      return;
    }
    if ((ev.key === "#" || ev.key === "^") && this.drillWith(ev.key)) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  }

  private onInputBeforeInput(ev: InputEvent): void {
    if (ev.isComposing) return;
    if ((ev.data === "#" || ev.data === "^") && this.drillWith(ev.data)) {
      ev.preventDefault();
    }
  }

  private fileSuggestions(query: string): PickItem[] {
    const q = query.trim();
    let files: { file: TFile; match?: SearchResult }[];
    if (q) {
      const search = prepareFuzzySearch(q);
      const scored: { file: TFile; match: SearchResult }[] = [];
      for (const file of this.files) {
        const match = search(this.fileText(file));
        if (match) scored.push({ file, match });
      }
      scored.sort((a, b) => {
        const ae = a.file.basename === q ? 1 : 0;
        const be = b.file.basename === q ? 1 : 0;
        if (ae !== be) return be - ae;
        return b.match.score - a.match.score;
      });
      files = scored.slice(0, this.limit);
    } else {
      files = this.files.slice(0, this.limit).map((file) => ({ file }));
    }
    const exact = files.some((x) => x.file.basename === (q || this.opts.suggested.trim()));
    const createName = shouldOfferCreateNote(q, this.opts.suggested, exact);
    const items: PickItem[] = [];
    if (!q && this.clipboardLink) items.push({ kind: "clipboard", link: this.clipboardLink });
    if (createName) items.push({ kind: "new", name: createName });
    for (const f of files) items.push({ kind: "file", file: f.file, match: f.match });
    return items;
  }

  private fileText(file: TFile): string {
    const folder = file.parent?.path;
    return folder && folder !== "/" ? `${file.basename}  ${folder}` : file.basename;
  }

  private commitItems(items: PickItem[]): PickItem[] {
    this.lastItems = items;
    return items;
  }

  getSuggestions(query: string): PickItem[] | Promise<PickItem[]> {
    const seq = ++this.reqSeq;
    if (!this.clipboardReady && this.clipboardPending && !query.trim()) {
      return this.waitClipboardThenSuggest(seq);
    }
    const parsed = parseNotePickerQuery(query);
    if (parsed.kind === "direct") return this.commitItems([{ kind: "direct", link: parsed.link }]);
    if (parsed.kind === "other") return this.commitItems([]);
    if (parsed.kind === "heading") {
      const items: PickItem[] = rankHeadings(this.opts.listHeadings(parsed.path), parsed.query, MAX_SUB_ITEMS).map((heading) => ({
        kind: "heading",
        path: parsed.path,
        heading,
      }));
      return this.commitItems(items);
    }
    if (parsed.kind === "block") {
      const cached = this.blockCache.get(parsed.path);
      if (cached) {
        const items: PickItem[] = rankBlocks(cached, parsed.query, MAX_SUB_ITEMS).map((block) => ({
          kind: "block",
          path: parsed.path,
          block,
        }));
        return this.commitItems(items);
      }
      return this.loadBlocksThenSuggest(seq, parsed.path, parsed.query);
    }
    return this.commitItems(this.fileSuggestions(query));
  }

  private async waitClipboardThenSuggest(seq: number): Promise<PickItem[]> {
    const pending = this.clipboardPending;
    let link: ClipboardLink | null = null;
    if (pending) {
      link = await Promise.race([
        pending,
        new Promise<ClipboardLink | null>((resolve) => window.setTimeout(() => resolve(null), CLIPBOARD_TIMEOUT_MS)),
      ]);
    }
    if (seq !== this.reqSeq) return this.lastItems;
    this.clipboardLink = link;
    this.clipboardReady = true;
    return this.commitItems(this.fileSuggestions(""));
  }

  private async loadBlocksThenSuggest(seq: number, path: string, query: string): Promise<PickItem[]> {
    let blocks: BlockCandidate[] = [];
    try {
      const res = this.opts.listBlocks(path);
      blocks = res instanceof Promise ? await res : res;
    } catch {
      blocks = [];
    }
    if (seq !== this.reqSeq) return this.lastItems;
    this.blockCache.set(path, blocks);
    const items: PickItem[] = rankBlocks(blocks, query, MAX_SUB_ITEMS).map((block) => ({
      kind: "block",
      path,
      block,
    }));
    return this.commitItems(items);
  }

  renderSuggestion(item: PickItem, el: HTMLElement): void {
    if (item.kind === "clipboard") {
      el.addClass("mm-picker-item", "mm-picker-clipboard");
      el.createSpan({
        text: t("notePicker.useClipboard", { target: clipboardDisplay(item.link) }),
        cls: "mm-picker-main mm-picker-clipboard-text",
      });
      return;
    }
    if (item.kind === "direct") {
      el.addClass("mm-picker-item");
      el.createSpan({
        text: t("notePicker.useLink", { target: clipboardDisplay(item.link) }),
        cls: "mm-picker-main mm-picker-clipboard-text",
      });
      return;
    }
    if (item.kind === "new") {
      el.addClass("mm-picker-item");
      el.createSpan({ text: t("notePicker.create", { name: item.name }), cls: "mm-picker-main mm-picker-new" });
      return;
    }
    if (item.kind === "file") {
      el.addClass("mm-picker-item", "mm-picker-file");
      const main = el.createSpan({ cls: "mm-picker-main" });
      const text = this.fileText(item.file);
      if (item.match) renderResults(main, text, item.match);
      else main.setText(text);
      return;
    }
    if (item.kind === "heading") {
      el.addClass("mm-picker-item", "mm-picker-heading");
      el.createSpan({ text: item.heading.name, cls: "mm-picker-main" });
      el.createSpan({ text: `H${item.heading.level}`, cls: "mm-picker-meta" });
      return;
    }
    el.addClass("mm-picker-item", "mm-picker-block");
    el.createSpan({ text: item.block.display, cls: "mm-picker-main" });
    if (item.block.id) el.createSpan({ text: `^${item.block.id}`, cls: "mm-picker-meta" });
  }

  onChooseSuggestion(item: PickItem): void {
    // 异步 ensureBlockId 之前必须先同步标记已选择，避免 onClose 定时器误发 null
    this.picked = true;
    if (item.kind === "clipboard" || item.kind === "direct") {
      this.opts.onPick({ kind: "link", target: clipboardTarget(item.link) });
      return;
    }
    if (item.kind === "new") {
      this.opts.onPick({ kind: "new", name: item.name });
      return;
    }
    if (item.kind === "file") {
      this.opts.onPick({ kind: "link", target: this.linkPathOf(item.file) });
      return;
    }
    if (item.kind === "heading") {
      this.opts.onPick({ kind: "link", target: `${item.path}#${item.heading.link}` });
      return;
    }
    if (item.block.id) {
      this.opts.onPick({ kind: "link", target: `${item.path}#^${item.block.id}` });
      return;
    }
    void this.resolveBlockPick(item.path, item.block);
  }

  private async resolveBlockPick(path: string, block: BlockCandidate): Promise<void> {
    let id: string | null = null;
    try {
      const res = this.opts.ensureBlockId(path, block);
      id = res instanceof Promise ? await res : res;
    } catch {
      id = null;
    }
    this.opts.onPick(id ? { kind: "link", target: `${path}#^${id}` } : null);
  }

  onClose(): void {
    if (this.keydownHandler) {
      this.inputEl.removeEventListener("keydown", this.keydownHandler, true);
      this.keydownHandler = null;
    }
    if (this.beforeInputHandler) {
      this.inputEl.removeEventListener("beforeinput", this.beforeInputHandler, true);
      this.beforeInputHandler = null;
    }
    super.onClose();
    // 选中建议时 Obsidian 先 close 再调 onChooseSuggestion，得等一拍再判定是否取消
    window.setTimeout(() => {
      if (!this.picked) this.opts.onPick(null);
    }, 0);
  }
}
