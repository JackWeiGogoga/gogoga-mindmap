import { FileView, Notice, TFile, WorkspaceLeaf } from "obsidian";
import { MindMapCanvas } from "./canvas";
import { MARKDOWN_ICON, MINDMAP_ICON } from "./icon";
import { t } from "./i18n";
import { indentString } from "./settings";
import { describeLost, imageExt, parseXmind, sheetFiles, sheetImageUrls, XmindSheet, xmindRootStructure, xmindSheetToDoc, xmindSheetToMarkdown } from "./xmind";
import { VIEW_TYPE_MINDMAP } from "./view";
import type MindMapPlugin from "./main";

export const VIEW_TYPE_XMIND = "mindmap-xmind";

/** 直接打开 vault 里的 .xmind：只读渲染，可一键转成 Markdown 笔记 */
export class XmindView extends FileView {
  private canvas: MindMapCanvas | null = null;
  private sheets: XmindSheet[] = [];
  private current = 0;
  private sheetBar: HTMLElement | null = null;
  private lostBar: HTMLElement | null = null;
  /** 当前工作表图片的 blob: 地址，换工作表、关视图时释放 */
  private releaseImages: (() => void) | null = null;

  constructor(leaf: WorkspaceLeaf, private plugin: MindMapPlugin) {
    super(leaf);
    this.navigation = true;
  }

  getViewType(): string {
    return VIEW_TYPE_XMIND;
  }

  getDisplayText(): string {
    return this.file?.basename ?? "XMind";
  }

  getIcon(): string {
    return MINDMAP_ICON;
  }

  canAcceptExtension(extension: string): boolean {
    return extension === "xmind";
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("mm-view-content");
    this.addAction(MARKDOWN_ICON, t("xmind.convert"), () => void this.convert());
    const host = this.contentEl.createDiv();
    this.canvas = new MindMapCanvas(host, {
      virtualize: () => this.plugin.settings.virtualize !== false,
      structure: this.plugin.settings.defaultStructure,
      theme: this.plugin.settings.defaultTheme,
      editable: false,
      noteHoverPreview: () => this.plugin.settings.noteHoverPreview,
      foldCount: () => this.plugin.settings.foldCount,
      host: this.plugin.canvasHost(() => this.file?.path ?? "", this),
    });
  }

  async onClose(): Promise<void> {
    await super.onClose();
    this.canvas?.destroy();
    this.canvas = null;
    this.releaseImages?.();
    this.releaseImages = null;
  }

  async onLoadFile(file: TFile): Promise<void> {
    try {
      this.sheets = await parseXmind(await this.app.vault.readBinary(file));
    } catch (e) {
      this.sheets = [];
      new Notice(t("xmind.readFailed", { name: file.name, error: (e as Error).message }));
    }
    this.current = 0;
    this.renderSheet();
  }

  private docStyle() {
    return { maxHeadingLevel: this.plugin.settings.maxHeadingLevel, indent: indentString(this.plugin.settings.indent) };
  }

  private renderSheet(): void {
    if (!this.canvas) return;
    this.sheetBar?.remove();
    this.sheetBar = null;
    this.lostBar?.remove();
    this.lostBar = null;
    const sheet = this.sheets[this.current];
    const prev = this.releaseImages;
    this.releaseImages = null;
    if (!sheet) {
      prev?.();
      return;
    }
    const urls = sheetImageUrls(sheet);
    this.releaseImages = urls.revoke;
    const doc = xmindSheetToDoc(sheet, this.docStyle(), urls.link);
    // XMind 里设了整张图的结构就按它画，没设按设置里的默认结构
    this.canvas.setStructure(xmindRootStructure(sheet.root.structure) ?? this.plugin.settings.defaultStructure);
    this.canvas.setDoc(doc);
    prev?.();
    const lost = describeLost(sheet.lost);
    if (lost) {
      this.lostBar = this.canvas.el.createDiv({ cls: "mm-xmind-lost", text: lost });
      this.lostBar.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    }
    if (this.sheets.length > 1) {
      const bar = this.canvas.el.createDiv({ cls: "mm-sheets" });
      bar.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      this.sheets.forEach((s, i) => {
        const b = bar.createEl("button", { text: s.title, cls: i === this.current ? "is-active" : "" });
        b.addEventListener("click", () => {
          this.current = i;
          this.renderSheet();
        });
      });
      this.sheetBar = bar;
    }
  }

  private async convert(): Promise<void> {
    const file = this.file;
    const sheet = this.sheets[this.current];
    if (!file || !sheet) return;
    const folder = file.parent?.path ?? "";
    const base = this.sheets.length > 1 ? `${file.basename} - ${sheet.title}` : file.basename;
    let name = `${base}.md`;
    for (let i = 1; this.app.vault.getAbstractFileByPath(folder && folder !== "/" ? `${folder}/${name}` : name); i++) {
      name = `${base} ${i}.md`;
    }
    const path = folder && folder !== "/" ? `${folder}/${name}` : name;
    // 图片按 Obsidian 的附件位置设置存成附件，节点里写 ![[附件|宽度]]
    const links = new Map<string, string>();
    let n = 0;
    for (const [src, data] of sheet.images ?? []) {
      const attachment = await this.app.fileManager.getAvailablePathForAttachment(`${name.replace(/\.md$/, "")} ${++n}.${imageExt(src)}`, path);
      const saved = await this.app.vault.createBinary(attachment, data.slice().buffer);
      links.set(src, this.app.metadataCache.fileToLinktext(saved, path));
    }
    // 超链接到包里的附件（XMind 的「附件」）：用原来的文件名存成附件，节点文字写成 [[附件|文字]]
    const files = new Map<string, string>();
    for (const f of sheetFiles(sheet)) {
      const attachment = await this.app.fileManager.getAvailablePathForAttachment(f.name, path);
      const saved = await this.app.vault.createBinary(attachment, f.data.slice().buffer);
      files.set(f.src, this.app.metadataCache.fileToLinktext(saved, path));
    }
    let md = xmindSheetToMarkdown(sheet, this.docStyle(), (src) => links.get(src) ?? null, (src) => files.get(src) ?? null);
    const icon = this.plugin.settings.listIcon;
    if (icon) md = md.replace(/^---\nmindmap: true\n/, `---\nmindmap: true\nicon: ${icon}\n`);
    const created = await this.app.vault.create(path, md);
    await this.leaf.setViewState({ type: VIEW_TYPE_MINDMAP, state: { file: created.path }, active: true });
    const lost = describeLost(sheet.lost);
    new Notice(t("xmind.converted", { path: created.path }) + (lost ? `\n${lost}` : ""), lost ? 8000 : undefined);
  }
}
