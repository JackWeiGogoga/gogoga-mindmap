import { type CustomSplit, parseCustomSplits } from "./split";
import { keepSpaces } from "./keep-spaces";
import { cleanLayout } from "./menu-layout";
import { dailyNote } from "./daily-note";
import { confirmBox } from "./confirm";
import { normalizeEditCaret } from "./edit-caret";
import type { SecretBox } from "./table/core/secret-box";
import type { OptionPreset } from "./table/core/options";
import { createLiveNoteEditor } from "./live-note-editor";
import { setInlineEditorAddon } from "./inline-editor";
import { latexSuiteAddon } from "./latex-suite";
import { MathCache } from "./math-cache";
import { SizeCacheDB } from "./size-cache";
import { bindFocusScope, collectTableHotkeys, dispatchTableHotkey, type HotkeyAppLike } from "./table-hotkeys";
import { hashKey } from "./virtual-core";
import type { QuickSetting } from "./canvas";
import {
  debounce,
  Component,
  type Editor,
  type EditorPosition,
  FileView,
  finishRenderMath,
  getLanguage,
  HoverParent,
  ItemView,
  loadMathJax,
  loadPrism,
  MarkdownPostProcessorContext,
  MarkdownRenderChild,
  MarkdownRenderer,
  MarkdownView,
  Menu,
  MenuItem,
  type Modifier,
  moment,
  Notice,
  Platform,
  setIcon,
  stripHeadingForLink,
  setTooltip,
  Keymap,
  parseLinktext,
  Plugin,
  renderMath,
  requestUrl,
  Scope,
  TAbstractFile,
  TFile,
  TFolder,
  normalizePath,
  type Workspace,
  WorkspaceLeaf,
  WorkspaceTabs,
  ViewState,
  editorInfoField,
  editorLivePreviewField,
} from "obsidian";
import { plainBlockId } from "./self-block";
import { applyBlockId, type BlockCandidate, collectBlockIds, extractBlocks, headingCandidates } from "./link-rank";
import type { ViewState as MapViewState } from "./canvas";

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"]);
import { mergeLayout, nodebarDefault, TOOLBAR_DEFAULT } from "./bar-layout";
import { type ColorMemory, pushRecent } from "./color-palette";
import { type BlockHint, type BlockRange, type BlockSlot, findBlockIndex, findMindmapBlocks, locateBlock, reconcileBlockSlots, replaceBlock } from "./codeblock";
import { blankBeforeNodeTables, toggleTableMarkerAt } from "./node-table";
import { preserveFormat } from "./merge";
import type { Diag } from "./diag";
import { createDiag, watchMarkdown } from "./diag-host";
import { initWhatsNew } from "./whatsnew";
import { WHATS_NEW } from "./whatsnew-data";
import { parseColorList } from "./format";
import { htmlCharset, titleFromHtml } from "./paste-link";
import { PdfExcerpt } from "./pdf-excerpt";
import { Key, setLocale, t } from "./i18n";
import { setLanguage as setTableLanguage } from "./table/editor/i18n";
import { MARKDOWN_ICON, MINDMAP_ICON, MINDMAP_LIST_ICON, registerMindMapIcon } from "./icon";
import { PropertyIconDecorator } from "./property-icon";
import { MenuLike, registerNotebookNavigatorMenus } from "./nn-menus";
import { NotePickerModal } from "./note-picker";
import { isValidNoteName } from "./note-picker-core";
import { BlockEditorModal } from "./block-editor";
import {
  buildExtractedMarkdown,
  formatExtractTargetPath,
  rebaseLinks,
  resolveUniqueFileName,
  suggestExtractFileName,
} from "./extract-branch";
import { ExtractBranchModal, type ExtractModalResult } from "./extract-modal";
import { isStructure } from "./layout";
import { History } from "./history";
import { CanvasHost, type ActiveGroupPath, type CanvasOptions, type ExtractBranchHostResult, type ExtractBranchRequest, findSubpathNode, flattenMenu, MenuEntry, MindMapCanvas, NodeCommand, nodeDecor, NUM_STYLE_IDS, NUM_STYLE_LABELS, redrawAllCanvases, refreshAllBars, refreshAllRecite, type ReciteOptions, refreshAllNodebars, repositionAllNodebars, restyleAllCanvases, setSpacingScale, syncAllToolbarAuto } from "./canvas";
import { type MindNode, NUM_STYLES } from "./model";
import { fillTemplate, foldPlan, frontmatterValue, isEnhancingFrontmatter, lineOfPath, parseMarkdown, parseNodeColors, pathAtLine, promoteRoot, RootRule, serializeMarkdown, setFrontmatterValue, withFrontmatter } from "./markdown";
import { cleanColorNames, useColorNames } from "./color-names";
import { DEFAULT_LEVEL_COLORS, DEFAULT_SETTINGS, embedToolbarLayout, indentString, MindMapSettings, MindMapSettingTab, SavedViewport } from "./settings";
import { normalizeSummaryRangeStyle } from "./summary-range";
import { normalizeFoldCount } from "./fold-count";
import { BACKGROUND_KEY, edgeFromFrontmatter, isThemeId } from "./theme";
import { customThemeCss, getCustomTheme, normalizeCustomTheme, PREVIEW_ID, setCustomThemes } from "./custom-theme";
import { MindMapView, useFallbackViewType, VIEW_TYPE_MINDMAP, VIEW_TYPE_MINDMAP_FALLBACK } from "./view";
import type { OutlineTab } from "./outline";
import { normalizeOutlineDock, planToggleOutline, shouldClearOutlineOpenOnSidebarClose } from "./outline-dock";
import { OutlineSidebarView, VIEW_TYPE_MINDMAP_OUTLINE } from "./outline-view";
import { ReviewService } from "./review/service";
import { ReviewView, VIEW_TYPE_REVIEW } from "./review/view";
import { DEFAULT_REVIEW_PREFS } from "./review/core/schedule";
import { REVIEW_KEY } from "./review/mindmap-cards";
import { isReciteBold, mediaKind, parseAnswerMarker, parseCustomMarkers, setAnswerMarker, setCustomMarkers, setImageMaxWidth, setReciteBold } from "./inline";
import type { Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { noteTagsExtension } from "./note-tags";
import { GUIDE_FILES } from "./guide";
import { runOpenLinkIfNonEmpty } from "./note-link";
import { noteMarkersExtension } from "./note-markers";
import { markerWrapGuard } from "./note-markers-core";
import { isTableCellEditor, noteFormatBarExtension } from "./note-format-bar";
import type { FormatBarOptions } from "./format-bar";
import { colorTitle, formatBarText } from "./format-bar-text";
import { noteColorsExtension, paintNoteColors } from "./note-colors";
import { textIsMindMap } from "./note-colors-core";
import { noteFoldRightExtension } from "./note-fold";
import { mindmapBlockInsert } from "./insert-block-core";
import { pickFollowTarget } from "./follow-core";
import { withTabState } from "./tab-nodebar";
import { VIEW_TYPE_XMIND, XmindView } from "./xmind-view";
import { MindMapEmbed, registerMindMapEmbeds } from "./embed";
import { AttachmentJanitor } from "./attachment-cleanup";
import { scrollEditorLineToCenter, scrollParentWithin, scrollWithin } from "./scroll-inside";
import { FileStateStore, LEGACY_KEYS, LegacyFileState, NoteCards, ViewportStore } from "./state";
import { headingLimit, maxHeading } from "./heading-limit";
import { snapshotForExport } from "./print-snapshot";
import { canExportPdf, clearExportTmp, EXPORT_LOCATIONS } from "./export-save";

const FRONTMATTER_KEY = "mindmap";
/** Enhancing Mindmap（obsidian-enhancing-mindmap）的脑图文件标记：mindmap-plugin: basic */
const ENHANCING_KEY = "mindmap-plugin";
const ENHANCING_ID = "obsidian-enhancing-mindmap";
/** 同一作者的 Markmind 也用 mindmap-plugin 标记文件（basic / rich），启用着就让它打开 */
const MARKMIND_ID = "obsidian-markmind";
/** Extended Headings：H7～H12 标题（7～12 个 #） */
const EXTENDED_HEADINGS_ID = "extended-headings";
const truthyKey = (v: unknown): boolean => v === true || v === "true" || (typeof v === "string" && v.length > 0 && v !== "false");
/** 页面预览的来源 id；注册后「页面预览」设置里会出现本插件的开关，默认和 Obsidian 一样按住 ⌘ 才弹 */
const HOVER_SOURCE = "gogoga-mindmap";
/** 文件列表插件（Notebook Navigator、Iconize 等）读的图标属性 */
const ICON_KEY = "icon";

/**
 * 阅读视图的分段（没有公开 API）：每段有起止行号；页眉页脚、属性区这些界面块带 mod-ui，跳过。
 * 列表是一整段，里面每个列表项的 data-line 是相对这一段开头的行偏移
 */
type PreviewSection = {
  el: HTMLElement;
  start?: { line: number };
  end?: { line: number };
  rendered?: boolean;
  /** 标题是 1–6，其余是 7 */
  level?: number;
  headingCollapsed?: boolean;
  /** 被折叠的标题藏起来时为 false */
  shown?: boolean;
};
function previewSections(view: MarkdownView): (PreviewSection & { start: { line: number }; end: { line: number } })[] {
  const sections = (view.previewMode as unknown as { renderer?: { sections?: PreviewSection[] } }).renderer?.sections ?? [];
  return sections.filter((s): s is PreviewSection & { start: { line: number }; end: { line: number } } => !!s.el && !!s.start && !!s.end && !s.el.classList.contains("mod-ui"));
}

/** 阅读视图里某一行对应的元素；那一段还没渲染出来（懒渲染）时 ready 为 false */
function previewElAtLine(view: MarkdownView, line: number): { el: HTMLElement; ready: boolean } | null {
  const sec = previewSections(view).filter((s) => s.start.line <= line && line <= s.end.line).pop();
  if (!sec) return null;
  const ready = sec.rendered !== false && sec.shown !== false && sec.el.childElementCount > 0;
  const li = [...sec.el.querySelectorAll<HTMLElement>("li[data-line]")].find((l) => sec.start.line + Number(l.dataset.line) === line);
  return { el: li ?? sec.el, ready };
}

/** 阅读视图画面中间那一行（列表项精确到那一项，其余按段的第一行）；量不出来就用顶上那一行 */
function previewCenterLine(view: MarkdownView): number | null {
  const secs = previewSections(view);
  // 从还挂在页面上的段落往外找滚动容器：阅读视图是懒渲染的，滚下去之后最上面几段会从页面上摘掉，从它们找不到，
  // 以前因此退回「顶上那一行」，选中的是画面顶边外只露出一点的节点，来回切时差一两个像素就会跳
  const live = secs.find((s) => s.el.isConnected);
  const scroller = live ? scrollParentWithin(live.el, view.containerEl) : null;
  if (!scroller) return Math.max(0, Math.round(view.previewMode.getScroll()));
  const b = scroller.getBoundingClientRect();
  const cy = b.top + b.height / 2;
  let best: { line: number; d: number } | null = null;
  for (const sec of secs) {
    if (sec.shown === false || !sec.el.isConnected) continue;
    const r = sec.el.getBoundingClientRect();
    if (r.height === 0 || r.bottom < b.top || r.top > b.bottom) continue;
    const cands: { line: number; r: DOMRect }[] = [{ line: sec.start.line, r }];
    for (const li of sec.el.querySelectorAll<HTMLElement>("li[data-line]")) cands.push({ line: sec.start.line + Number(li.dataset.line), r: li.getBoundingClientRect() });
    for (const c of cands) {
      // 列表项的矩形包着它的子项：按它自己那一行（顶上一小截）的位置量，免得父项盖过子项
      const top = c.r.top;
      const d = cy < top ? top - cy : Math.max(0, cy - Math.min(c.r.bottom, top + 30));
      if (!best || d < best.d || (d === best.d && c.line > best.line)) best = { line: c.line, d };
    }
  }
  return best ? best.line : Math.max(0, Math.round(view.previewMode.getScroll()));
}

/**
 * 阅读模式切到脑图时看哪一行（zhiqiang 反馈）：有鼠标选中的文字就是那一行；没有就是上次点的那一行（还在画面里才算）；
 * 都没有才用画面中间那一行
 */
function previewFocusLine(view: MarkdownView, pick: { el: HTMLElement; line: number } | undefined): number | null {
  const sel = view.containerEl.win.getSelection();
  const anchor = sel && !sel.isCollapsed ? sel.anchorNode : null;
  const anchorEl = anchor ? (anchor.nodeType === Node.ELEMENT_NODE ? (anchor as HTMLElement) : anchor.parentElement) : null;
  if (anchorEl && anchorEl.closest(".markdown-reading-view") && view.containerEl.contains(anchorEl)) {
    const line = previewLineAt(view, anchorEl);
    if (line !== null) return line;
  }
  if (pick && pick.el.isConnected && view.containerEl.contains(pick.el)) {
    const scroller = scrollParentWithin(pick.el, view.containerEl);
    const r = pick.el.getBoundingClientRect();
    const b = scroller?.getBoundingClientRect();
    if (b && r.height > 0 && r.bottom > b.top && r.top < b.bottom) return pick.line;
  }
  return previewCenterLine(view);
}

/** 跳到的那一行闪一下：强调色铺满整行、左边一道竖线。以前用高亮色，那一行本来有 ==高亮== 时看不出来（zhiqiang 反馈） */
function flashEl(el: HTMLElement): void {
  const accent = el.win.getComputedStyle(el).getPropertyValue("--interactive-accent").trim() || "#155dff";
  const bg = `color-mix(in srgb, ${accent} 22%, transparent)`;
  const bar = `inset 3px 0 0 ${accent}`;
  el.animate(
    [
      { backgroundColor: bg, boxShadow: bar },
      { backgroundColor: bg, boxShadow: bar, offset: 0.6 },
      { backgroundColor: "transparent", boxShadow: "inset 3px 0 0 transparent" },
    ],
    { duration: 2000, easing: "ease-out" },
  );
}

/** 编辑模式：光标所在的行；光标被滚出画面了就用画面中间那一行 */
function sourceFocusLine(view: MarkdownView): number {
  const cm = (view.editor as unknown as { cm: EditorView }).cm;
  const cur = view.editor.getCursor().line;
  if (editorLineVisible(cm, cur)) return cur;
  const sd = cm.scrollDOM.getBoundingClientRect();
  const block = cm.lineBlockAtHeight(sd.top + sd.height / 2 - cm.documentTop);
  return cm.state.doc.lineAt(block.from).number - 1;
}

/** 编辑器里第 line 行（0 起）有一部分在可视区里 */
function editorLineVisible(cm: EditorView, line: number): boolean {
  if (line + 1 > cm.state.doc.lines) return false;
  const block = cm.lineBlockAt(cm.state.doc.line(line + 1).from);
  const sd = cm.scrollDOM.getBoundingClientRect();
  const top = cm.documentTop + block.top;
  return top + block.height > sd.top && top < sd.bottom;
}

function clampCursor(editor: Editor, c: EditorPosition): EditorPosition {
  const line = Math.min(c.line, editor.lineCount() - 1);
  return { line, ch: Math.min(c.ch, editor.getLine(line).length) };
}

/** 那一行在阅读视图里被折叠的标题藏着：把它上面折叠着的各级标题都展开（点标题的折叠箭头，和手点一样） */
function unfoldPreviewLine(view: MarkdownView, line: number): void {
  const secs = previewSections(view);
  const i = secs.findIndex((s) => s.start.line <= line && line <= s.end.line);
  if (i < 0) return;
  let level = secs[i].level ?? 7;
  for (let j = i - 1; j >= 0 && level > 1; j--) {
    const h = secs[j];
    if ((h.level ?? 7) >= level) continue;
    level = h.level ?? 7;
    if (h.headingCollapsed) h.el.querySelector<HTMLElement>(".heading-collapse-indicator")?.click();
  }
}

function previewLineAt(view: MarkdownView, target: HTMLElement): number | null {
  const sec = previewSections(view).find((s) => s.el.contains(target));
  if (!sec) return null;
  const li = target.closest<HTMLElement>("li[data-line]");
  return li && sec.el.contains(li) ? sec.start.line + Number(li.dataset.line) : sec.start.line;
}

/** 备注表格格式栏要的 gogoga Table 最低版本（0.22.1 起在脑图备注编辑框里一直出） */
const MIN_TABLE_VERSION = "0.22.1";

/** a 比 b 旧（只比数字段，1.2.3 这种） */
export function versionBefore(a: string, b: string): boolean {
  const pa = a.split(".").map((x) => parseInt(x, 10) || 0);
  const pb = b.split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0;
  }
  return false;
}

/** gogoga Image 插件的接口（只列脑图用到的） */
interface ImageApi {
  savePastedFile?: (file: File, sourcePath: string) => Promise<TFile | null>;
  editItems?: (file: TFile, cb: { changed: () => void; annotated: (nf: TFile, created: boolean) => void }) => { title: string; icon: string; run: () => void }[];
  savedNotice?: (f: TFile) => void;
}

export default class MindMapPlugin extends Plugin {
  settings: MindMapSettings = { ...DEFAULT_SETTINGS };
  /** 诊断记录（只在电脑端，见 diag.ts）；手机上为 null */
  diag: Diag | null = null;
  /** 间隔复习：牌组、复习数据、状态栏的数字 */
  review!: ReviewService;
  private reviewStatus: HTMLElement | null = null;
  private reviewTimer = 0;
  /** PDF 自动摘录：同一时间只有一张脑图接 PDF++ 复制的内容 */
  readonly pdfExcerpt = new PdfExcerpt(this.app);
  /** 删除节点时清理不再使用的图片（设置项 cleanAttachments） */
  readonly janitor = new AttachmentJanitor(this.app, (n) => new Notice(t("notice.attachmentsCleaned", { n: String(n) })));
  /** 锁定、备注展开、隐藏标注：插件目录下的 state.json，和设置分开 */
  fileState!: FileStateStore;
  /** 视口：只存本机 */
  viewports!: ViewportStore;
  /** 用户明确要求以 Markdown 打开的文件，跳过一次视图重定向 */
  private markdownOverride = new Set<string>();
  /** 脑图笔记临时以 Markdown 打开时，标签页右上角那个「以思维导图打开」按钮 */
  private mapButtons = new Map<MarkdownView, HTMLElement>();
  /** Markdown 视图右上角的「分屏对照」按钮（设置 markdownSideButton）；旁边显示着这篇的脑图时藏起来（updateSplitSyncButtons） */
  private sideButtons = new Map<MarkdownView, HTMLElement>();

  private mathReady = false;
  private unloading = false;
  private movingOutlineDock = false;
  private sidebarCloseTimer: number | null = null;
  private pendingSidebarTarget: { view: MindMapView; tab?: OutlineTab } | null = null;
  /** 跨笔记块引用补全缓存（按路径与 mtime，写回时立即清掉） */
  private blockCache = new Map<string, { mtime: number; blocks: BlockCandidate[] }>();
  /** 大图节点尺寸的本机缓存（每个库一份） */
  sizeDB = new SizeCacheDB(`gogoga-mindmap-sizes-${(this.app as unknown as { appId?: string }).appId ?? "vault"}`);

  /**
   * 会影响节点大小的环境：插件版本、全部设置、Obsidian 主题和 CSS 片段、亮暗色。
   * 对不上时本机存的尺寸整份不用（页面上量到不一样也会自己作废，这里先挡掉明显的）
   */
  sizeEnv(): string {
    const css = (this.app as unknown as { customCss?: { theme?: string; enabledSnippets?: Set<string> } }).customCss;
    return hashKey(
      JSON.stringify([this.manifest.version, this.settings, css?.theme ?? "", [...(css?.enabledSnippets ?? [])].sort(), document.body.hasClass("theme-dark")]),
    );
  }

  /** 节点里的行内公式：同一段 tex 只渲染一次，之后克隆（大图打开、滚动时省掉重复的 MathJax） */
  private mathCache = new MathCache<HTMLElement>();
  private propertyIcons: PropertyIconDecorator | null = null;

  /** 备注里的表格由 gogoga Table 画：它太旧时格子里选中文字不出格式栏（群友装着 0.19.2，以为高亮没修好）。每次启动只提示一次 */
  private oldTableWarned = false;
  private warnOldTablePlugin(): void {
    if (this.oldTableWarned) return;
    // 看正在运行的那份（没开就不提示）
    const table = (this.app as unknown as { plugins?: { plugins?: Record<string, { manifest?: { version?: string } }> } }).plugins?.plugins?.["gogoga-table"];
    const version = table?.manifest?.version;
    if (!version || !versionBefore(version, MIN_TABLE_VERSION)) return;
    this.oldTableWarned = true;
    new Notice(t("notice.oldTablePlugin", { version, min: MIN_TABLE_VERSION }), 15000);
  }

  /** 按层级着色：每一层的颜色（算一次存起来，设置或主题变了清掉） */
  private levelCache: string[] | null = null;
  /** 算 levelCache 时标题有几级（Extended Headings 开关、改级数后要重算） */
  private levelCacheMax = 0;

  resetNodeDecor(): void {
    this.levelCache = null;
  }

  /** 第 depth 层（中心主题 0）的颜色；关着时 null。跟随标题颜色：超过最深一级标题（H6，开着 Extended Headings 时到它的上限）用最深那级；自定义：六色循环 */
  levelColor(depth: number): string | null {
    const mode = this.settings.levelColors;
    if (mode !== "headings" && mode !== "custom") return null;
    if (!this.levelCache || this.levelCacheMax !== maxHeading()) {
      this.levelCacheMax = maxHeading();
      const palette = parseColorList(this.settings.levelPalette);
      const own = palette.length ? palette : parseColorList(DEFAULT_LEVEL_COLORS);
      this.levelCache = mode === "custom" ? own : this.headingColors(own);
    }
    const list = this.levelCache;
    if (!list.length) return null;
    return mode === "custom" ? list[depth % list.length] : list[Math.min(depth, list.length - 1)];
  }

  /**
   * 主题里 H1～H6 的标题颜色：在页面上放一段看不见的 Markdown 渲染区量出来（变量可能是 inherit、可能嵌套别的变量，量出来的才准）。
   * 和正文同色的那级（主题没给标题设颜色，Obsidian 自带主题就是这样）用自定义颜色里对应的那个
   */
  private headingColors(fallback: string[]): string[] {
    const doc = activeDocument;
    const box = doc.body.createDiv({ cls: "markdown-rendered markdown-preview-view" });
    box.setCssStyles({ position: "absolute", visibility: "hidden", pointerEvents: "none", left: "-9999px", top: "0" });
    try {
      const body = getComputedStyle(box.createEl("p", { text: "x" })).color;
      const out: string[] = [];
      for (let i = 1; i <= maxHeading(); i++) {
        // H7～H12 是 Extended Headings 的：颜色在它的变量里（没单独设时等于正文颜色，下面就用自定义的）
        const el = i <= 6 ? box.createEl(`h${i}` as "h1", { text: "x" }) : box.createDiv({ text: "x" });
        if (i > 6) el.style.setProperty("color", `var(--extended-h${i}-color, var(--extended-heading-color, inherit))`);
        const c = getComputedStyle(el).color;
        out.push(c && c !== body ? c : fallback[(i - 1) % fallback.length]);
      }
      return out;
    } finally {
      box.remove();
    }
  }

  /**
   * 节点文字里 PDF++ 链接（[[x.pdf#…&color=yellow]] 或 [](x.pdf#…color=…)）的标注颜色，换成外框颜色；
   * 颜色名按 PDF++ 设置里的配色找（不分大小写，中文名也行），也认 PDF++ 的 r,g,b 写法。第一个认得出的为准
   */
  pdfBorderColor(text: string): string | null {
    if (!this.settings.pdfBorder || !/color=/i.test(text)) return null;
    const colors = ((this.app as unknown as { plugins?: { plugins?: Record<string, { settings?: { colors?: Record<string, string> } }> } }).plugins?.plugins?.["pdf-plus"]?.settings?.colors) ?? {};
    const re = /(?:\[\[|\]\()([^\])|]*?\.pdf#[^\])|]*)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const hash = m[1].slice(m[1].indexOf("#") + 1);
      for (const part of hash.split("&")) {
        if (!/^color=/i.test(part)) continue;
        let name = part.slice(6);
        try {
          name = decodeURIComponent(name);
        } catch {
          // 不是合法的转义就按原样
        }
        name = name.trim();
        const key = Object.keys(colors).find((k) => k.toLowerCase() === name.toLowerCase());
        const rgb = /^\d{1,3},\s*\d{1,3},\s*\d{1,3}$/.test(name) ? `rgb(${name})` : null;
        const base = key ? colors[key] : rgb;
        if (!base) continue;
        const fade = Math.max(0, Math.min(100, this.settings.pdfBorderFade));
        return fade ? `color-mix(in srgb, ${base} ${100 - fade}%, transparent)` : base;
      }
    }
    return null;
  }

  /** gogoga Image 给的接口（装着、启用着、版本够新才有 editItems / savePastedFile），见它的 ImageApi */
  imageApi(): ImageApi | null {
    const p = (this.app as unknown as { plugins?: { plugins?: Record<string, { api?: ImageApi | null } | undefined> } }).plugins?.plugins?.["gogoga-image"];
    return p?.api ?? null;
  }

  /** 手机上分享导出文件前放临时文件的地方 */
  exportTmpDir(): string {
    return `${this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`}/export-tmp`;
  }

  async onload(): Promise<void> {
    this.unloading = false;
    // 只在 Obsidian 启动时把打开着的脑图笔记换成脑图视图（工作区恢复时可能早于 setViewState 的拦截）。
    // 插件被重新加载、更新、启用时工作区早就好了，用户这时以 Markdown 开着的是他自己选的，不去动。
    // 要在任何 await 之前判断：启动时等加载设置的工夫里工作区就可能好了
    const atStartup = !this.app.workspace.layoutReady;
    // 界面语言跟随 Obsidian；必须在注册命令、视图、功能区图标和设置页之前定下来
    setLocale(getLanguage());
    setTableLanguage(getLanguage());
    registerMindMapIcon();
    // 诊断尽早建好：加载、更新插件那一刻也要记进去
    this.diag = createDiag(this.app, this, "mindmap");
    // 之前没存过设置 = 新装：更新提示只记版本不弹
    const fresh = (await this.loadData()) == null;
    await this.loadSettings();
    initWhatsNew(this, {
      name: "gogoga Mind Map",
      icon: MINDMAP_ICON,
      notes: WHATS_NEW,
      changelogUrl: {
        zh: "https://github.com/JackWeiGogoga/gogoga-mindmap/blob/main/CHANGELOG.zh-CN.md",
        en: "https://github.com/JackWeiGogoga/gogoga-mindmap/blob/main/CHANGELOG.md",
      },
      enabled: () => this.settings.whatsNew,
      lastSeen: () => this.settings.lastSeenVersion,
      setLastSeen: async (v) => {
        this.settings.lastSeenVersion = v;
        await this.saveSettings();
      },
      fresh,
    });
    this.createReviewService();
    this.register(() => this.pdfExcerpt.stop());
    this.applyCustomThemes();
    // 按层级着色、PDF++ 外框（设置里）：画布渲染节点时来问颜色；换主题、改 CSS 片段时标题颜色可能变了，重新取
    // Extended Headings 开着时标题认到它设的级数（H7～H12）：解析、写回、转标题都问这里
    headingLimit.get = () => this.extendedHeadingMax();
    this.register(() => {
      headingLimit.get = () => 6;
    });
    // 启用 / 停用 Extended Headings、改它的最大级数都没有事件：隔一会儿看一眼，变了就把开着的脑图重新解析一遍
    let lastMax = maxHeading();
    this.registerInterval(
      window.setInterval(() => {
        const now = maxHeading();
        if (now === lastMax) return;
        lastMax = now;
        this.resetNodeDecor();
        this.reloadMaps();
        // 「标题的最深级别」的选项跟着变（设置清单是缓存着的）
        this.settingTab?.refresh();
      }, 1500),
    );
    nodeDecor.levelColor = (depth) => this.levelColor(depth);
    nodeDecor.levelTarget = () => this.settings.levelColorTarget;
    nodeDecor.pdfBorder = (text) => this.pdfBorderColor(text);
    this.register(() => {
      nodeDecor.levelColor = undefined;
      nodeDecor.levelTarget = undefined;
      nodeDecor.pdfBorder = undefined;
    });
    this.registerEvent(
      this.app.workspace.on("css-change", () => {
        if (this.settings.levelColors === "headings") {
          this.resetNodeDecor();
          redrawAllCanvases();
        }
        restyleAllCanvases();
      }),
    );
    this.applyCustomMarkers(false);
    this.applyEmbedToolbar();
    this.applyDisplayScale(false);
    this.registerEditorExtension(this.noteTagExt);
    // 节点、标注、概要的编辑框接 Latex Suite（#67）：装着并启用时才接，每次进编辑现查
    setInlineEditorAddon(() => latexSuiteAddon(this.app));
    this.register(() => setInlineEditorAddon(null));
    this.applyNoteTags(false);
    // 脑图笔记用 Markdown 打开时，视图上挂 gg-mm-note：只给它们用的样式（颜色里的链接保持文字颜色）认这个类
    const markNotes = () => this.markMindMapNotes();
    this.registerEvent(this.app.workspace.on("layout-change", markNotes));
    this.registerEvent(this.app.workspace.on("file-open", markNotes));
    this.registerEvent(this.app.metadataCache.on("changed", markNotes));
    this.app.workspace.onLayoutReady(markNotes);
    this.register(() => this.app.workspace.iterateAllLeaves((l) => l.view.containerEl.classList.remove("gg-mm-note")));
    this.registerEvent(this.app.workspace.on("window-open", (win) => this.injectCustomCss(win.doc)));
    this.registerEvent(this.app.workspace.on("window-open", (win) => this.applyEmbedToolbar(win.doc)));
    this.registerEvent(this.app.workspace.on("window-open", (win) => this.setFontScale(win.doc)));
    this.register(() => {
      this.applyEmbedToolbar(undefined, false);
      for (const d of this.allDocs()) {
        d.body.style.removeProperty("--mm-font-scale");
        d.body.classList.remove("mm-strike-done");
        d.body.style.removeProperty("--mm-img-thumb-w");
        d.body.style.removeProperty("--mm-note-max-h");
        d.body.style.removeProperty("--mm-note-max-w");
      }
    });
    this.register(() => {
      for (const m of [...this.openThemeEditors]) m.close();
      for (const el of this.customCssEls) el.remove();
      this.customCssEls = [];
    });
    // 公式和代码高亮的引擎按需加载；失败也不影响其他功能
    void loadMathJax().then(() => (this.mathReady = true)).catch(() => undefined);
    void loadPrism().catch(() => undefined);
    this.registerHoverLinkSource(HOVER_SOURCE, { display: t("hover.display"), defaultMod: true });
    // 名字被别的插件先登记了，Obsidian 会直接抛错、整个插件加载失败（#34）：撞名时让一步，别的功能照常
    try {
      this.registerView(VIEW_TYPE_MINDMAP, (leaf) => new MindMapView(leaf, this));
    } catch (e) {
      console.warn(`gogoga Mind Map: view type "${VIEW_TYPE_MINDMAP}" is taken by another plugin, using "${VIEW_TYPE_MINDMAP_FALLBACK}"`, e);
      useFallbackViewType();
      this.registerView(VIEW_TYPE_MINDMAP, (leaf) => new MindMapView(leaf, this));
    }
    this.registerView(VIEW_TYPE_XMIND, (leaf) => new XmindView(leaf, this));
    this.registerView(VIEW_TYPE_MINDMAP_OUTLINE, (leaf) => new OutlineSidebarView(leaf, this));
    // Component.unload 按 LIFO 调清理函数：紧跟在 registerView 后登记，卸载时先于 unregisterView 标 unloading
    this.register(() => {
      this.unloading = true;
      if (this.sidebarCloseTimer !== null) {
        window.clearTimeout(this.sidebarCloseTimer);
        this.sidebarCloseTimer = null;
      }
    });
    this.setupReview();
    try {
      this.registerExtensions(["xmind"], VIEW_TYPE_XMIND);
    } catch (e) {
      console.warn("gogoga Mind Map: .xmind is opened by another plugin", e);
      if (!this.settings.xmindTakenNoticed) {
        new Notice(t("notice.xmindTaken"), 10000);
        this.settings.xmindTakenNoticed = true;
        void this.saveSettings();
      }
    }
    this.settingTab = new MindMapSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);
    this.register(() => void this.saveSoon.run());
    this.patchSetViewState();
    // 记下用户最后在用的是不是 PDF（空标签页不算）：PDF++ 跳回笔记时先建好新标签页再打开，
    // 那一刻「最近的标签页」已经是那个空标签页了，看不出是从 PDF 跳过来的
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        const type = leaf?.view?.getViewType();
        if (type && type !== "empty") this.lastLeafWasPdf = type === "pdf";
      }),
    );
    this.registerCodeBlock();
    registerMindMapEmbeds(this);
    // 阅读视图里的节点颜色（设置「在笔记里显示节点颜色」）
    this.registerMarkdownPostProcessor((el, ctx) => {
      if (this.settings.colorsInNotes) paintNoteColors(
          el,
          ctx,
          (text) => this.isMindMapFile(ctx.sourcePath) || textIsMindMap(text),
          () => {
            let found = "";
            this.app.workspace.iterateAllLeaves((leaf) => {
              if (!found && leaf.view instanceof MarkdownView && leaf.view.file?.path === ctx.sourcePath) found = leaf.view.data;
            });
            return found;
          },
        );
    });
    this.registerCommands();

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file, _source, leaf) => {
        if (file instanceof TFolder) this.addFolderMenuItems(menu, file);
        else this.addFileMenuItems(menu, file, leaf);
      }),
    );
    // Notebook Navigator 自己吞掉右键菜单，不走 file-menu 事件，得单独接一份
    this.register(
      registerNotebookNavigatorMenus(this.app, {
        folder: (menu, folder, tweak) => this.addFolderMenuItems(menu, folder, tweak),
        file: (menu, file) => this.addFileMenuItems(menu, file),
      }),
    );

    // 属性面板里的 icon 一行：加图标预览，去掉被误判成外链的观感
    this.propertyIcons = new PropertyIconDecorator(this.app);
    const refreshProps = () => this.propertyIcons?.schedule();
    this.registerEvent(this.app.workspace.on("file-open", refreshProps));
    this.registerEditorSync();
    // Markdown 视图那边的存盘、外部改动：装着表格插件时由它看（免得两边都读文件）
    if (this.diag) {
      const diag = this.diag;
      watchMarkdown(this.app, this, diag, () => !(this.app as unknown as { plugins: { plugins: Record<string, { diag?: unknown } | undefined> } }).plugins.plugins["gogoga-table"]?.diag);
    }
    this.registerSplitSync();
    this.registerFoldFollow();
    this.registerFollowActive();
    this.registerReuseOpenLinks();
    const syncButtons = () => this.syncMapButtons();
    this.registerEvent(this.app.workspace.on("layout-change", syncButtons));
    this.registerEvent(this.app.workspace.on("file-open", syncButtons));
    this.registerEvent(this.app.metadataCache.on("changed", syncButtons));
    this.app.workspace.onLayoutReady(syncButtons);
    this.register(() => {
      for (const el of this.mapButtons.values()) el.remove();
      this.mapButtons.clear();
      for (const el of this.sideButtons.values()) el.remove();
      this.sideButtons.clear();
    });
    this.registerEvent(this.app.workspace.on("layout-change", refreshProps));
    this.registerEvent(this.app.workspace.on("active-leaf-change", refreshProps));
    // 记住的视口、锁定、标注隐藏这些状态跟着文件改名 / 删除走
    this.registerEvent(
      this.app.vault.on("rename", (f, oldPath) => {
        this.fileState.rename(oldPath, f.path);
        this.viewports.rename(oldPath, f.path);
        this.janitor.rename(oldPath, f.path);
        if (f instanceof TFile) this.renameBlockStates(oldPath, f.path);
      }),
    );
    this.registerEvent(
      this.app.vault.on("delete", (f) => {
        this.fileState.remove(f.path);
        this.viewports.remove(f.path);
        if (f instanceof TFile) this.removeBlockStates(f.path);
      }),
    );
    // 别的设备同步过来改了 state.json：切回 Obsidian 时读回来，打开着的脑图跟上
    const refreshState = () => void this.fileState.refresh().then((changed) => changed && this.applyFileState());
    this.registerDomEvent(window, "focus", refreshState);
    this.registerEvent(this.app.workspace.on("window-open", (win) => this.registerDomEvent(win.win, "focus", refreshState)));
    this.register(() => void this.fileState.flush());
    this.register(() => {
      if (this.saveTimer === null) return;
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
      void this.saveSettings();
    });
    this.registerEvent(this.app.metadataCache.on("changed", refreshProps));
    this.register(() => {
      this.propertyIcons?.destroy();
      this.propertyIcons = null;
    });

    this.app.workspace.onLayoutReady(() => {
      if (atStartup) this.convertOpenLeaves();
      this.propertyIcons?.schedule();
      // styles.css 没加载（手动安装漏了这个文件、同步盘没同步过来）时脑图整个是乱的：提示一下
      const timer = window.setTimeout(() => {
        if (!getComputedStyle(document.body).getPropertyValue("--gg-mm-styles-loaded").trim()) new Notice(t("notice.stylesMissing", { dir: this.manifest.dir ?? "" }), 0);
      }, 3000);
      this.register(() => window.clearTimeout(timer));
    });
  }

  onunload(): void {
    this.unloading = true;
    if (this.sidebarCloseTimer !== null) {
      window.clearTimeout(this.sidebarCloseTimer);
      this.sidebarCloseTimer = null;
    }
  }

  async loadSettings(): Promise<void> {
    const raw = ((await this.loadData()) as (Partial<MindMapSettings> & LegacyFileState) | null) ?? {};
    this.settings = { ...DEFAULT_SETTINGS, ...raw };
    this.settings.outlineDock = normalizeOutlineDock(raw.outlineDock);
    this.settings.editCaret = normalizeEditCaret(raw.editCaret);
    // 复习选项是嵌套的：缺的项用默认值补上，也别和默认值共用一个对象
    this.settings.review = { ...DEFAULT_REVIEW_PREFS, ...(raw.review ?? {}) };
    // 嵌套的对象要自己一份，不能和默认值共用（记颜色时会改它）
    this.settings.colorMemory = { last: { ...raw.colorMemory?.last }, recent: { ...raw.colorMemory?.recent } };
    // 颜色的名字（老设置没有这一项）：也要自己一份，顺便把键整理成小写
    this.settings.colorNames = cleanColorNames(raw.colorNames);
    useColorNames(() => this.settings.colorNames);
    this.settings.menuLayout = cleanLayout(raw.menuLayout);
    // 1.22.0 以前是开关（默认开、所有笔记都显示）：开着的改成只在脑图笔记上显示，关掉的还是关
    const side: unknown = raw.markdownSideButton;
    if (side !== "mindmap" && side !== "all" && side !== "off") this.settings.markdownSideButton = side === false ? "off" : "mindmap";
    if (!EXPORT_LOCATIONS.includes(this.settings.exportLocation)) this.settings.exportLocation = DEFAULT_SETTINGS.exportLocation;
    if (typeof this.settings.exportFolder !== "string") this.settings.exportFolder = "";
    this.settings.summaryRangeStyle = normalizeSummaryRangeStyle(raw.summaryRangeStyle);
    this.settings.foldCount = normalizeFoldCount(raw.foldCount);
    // 手机上分享导出时留下的临时文件：分享面板关掉后用不着了，启动时清掉
    if (Platform.isMobileApp) void clearExportTmp(this.app, this.exportTmpDir());
    this.fileState = new FileStateStore(this.app.vault.adapter, `${this.manifest.dir}/state.json`);
    await this.fileState.load();
    this.viewports = new ViewportStore(this.app);
    // 0.28.2 以前这些按文件的状态都记在 data.json 里：搬过去，再从设置里删掉
    if (LEGACY_KEYS.some((k) => k in raw)) {
      const flags = (list?: string[]) => Object.fromEntries((list ?? []).map((p) => [p, true]));
      this.fileState.fill("hiddenCallouts", flags(raw.hiddenCallouts));
      this.fileState.fill("locked", flags(raw.lockedFiles));
      this.fileState.fill("notesExpanded", raw.notesExpandedFiles ?? {});
      if (raw.viewports) this.viewports.fill(raw.viewports);
      const s = this.settings as MindMapSettings & LegacyFileState;
      for (const k of LEGACY_KEYS) delete s[k];
      await this.fileState.flush();
      await this.saveSettings();
    }
    // 1.22.1 以前记下的嵌入缩放混进了图自己适应画布时的值（框还没撑开，常常是 20%），打开就很小（#77）：清一次
    if ("embedZoom" in raw) {
      delete (this.settings as MindMapSettings & { embedZoom?: unknown }).embedZoom;
      this.saveSettingsSoon();
    }
    this.settings.customThemes = this.settings.customThemes.map(normalizeCustomTheme);
    // 0.60 以前「嵌入的脑图隐藏工具栏」是个开关：开着的迁到「自动隐藏」，旧键删掉
    if ("embedToolbarAutoHide" in raw) {
      const s = this.settings as MindMapSettings & { embedToolbarAutoHide?: boolean };
      if (!("embedToolbar" in raw) && !("embedBarAutoHide" in raw) && s.embedToolbarAutoHide) this.settings.embedBarAutoHide = true;
      delete s.embedToolbarAutoHide;
      await this.saveSettings();
    }
    // 1.20 以前「自动隐藏」是工具栏下拉的第三项（#75 拆成单独的开关，完整 / 自定义都能配）：迁成完整 + 开关打开
    if ((this.settings.embedToolbar as string) === "autohide") {
      this.settings.embedToolbar = "full";
      this.settings.embedBarAutoHide = true;
      await this.saveSettings();
    } else if (this.settings.embedToolbar !== "custom") this.settings.embedToolbar = "full";
    // 0.56 以前的「打 1. 开始编号」叫 autoNumber、默认关；改名后按新默认（开）来，旧键删掉
    if ("autoNumber" in raw) {
      delete (this.settings as MindMapSettings & { autoNumber?: boolean }).autoNumber;
      await this.saveSettings();
    }
    // 0.3.x 用的是借来的 lucide:git-fork；裸的 mindmap-tree 又不被文件列表插件认，统一迁到带前缀的值
    if (this.settings.listIcon === "lucide:git-fork" || this.settings.listIcon === MINDMAP_ICON) {
      this.settings.listIcon = MINDMAP_LIST_ICON;
      await this.saveSettings();
    }
  }

  /**
   * 嵌入的脑图（代码块、![[笔记]]）自动隐藏工具栏：开关挂在 body 上，样式表按阅读 / 编辑模式分别处理。
   * 新开的独立窗口也要挂；卸载插件时摘掉
   */
  applyEmbedToolbar(doc?: Document, on = true): void {
    for (const d of doc ? [doc] : this.allDocs()) {
      d.body.classList.toggle("gg-mm-embed-toolbar-autohide", on && this.settings.embedBarAutoHide);
      // 大纲面板显示完整标题（换行），默认一行放不下就省略
      d.body.classList.toggle("gg-mm-outline-wrap", on && this.settings.outlineWrap);
      // 大纲面板的缩进竖线（默认开）
      d.body.classList.toggle("gg-mm-outline-guides", on && this.settings.outlineGuides);
      // 大纲配色：按主题标题样式 / 按分支颜色（行上的 data-h、--mm-ol-branch 一直都写，开关只看 body）
      d.body.classList.toggle("gg-mm-outline-hstyle", on && this.settings.outlineColors === "heading");
      d.body.classList.toggle("gg-mm-outline-branch", on && this.settings.outlineColors === "branch");
      // 触屏上的折叠按钮只在选中、已折叠时显示（和电脑上一样）；默认一直显示
      d.body.classList.toggle("gg-mm-touch-toggle-auto", on && this.settings.touchToggles === "selected");
      // 脑图笔记阅读视图里把折叠按钮放到右侧（默认关）
      d.body.classList.toggle("gg-mm-note-fold-right", on && this.settings.noteFoldButtonsRight);
    }
  }

  /** 主窗口和打开着的独立窗口 */
  private allDocs(): Document[] {
    const docs = new Set<Document>([document]);
    this.app.workspace.iterateAllLeaves((l) => docs.add(l.view.containerEl.ownerDocument));
    return [...docs];
  }

  /**
   * 设置里的节点间距、节点字号：间距交给排版，字号写成 body 上的 --mm-font-scale（样式表和自定义主题都乘它）。
   * 改了以后所有画布重新量、重新排
   */
  applyDisplayScale(redraw = true): void {
    setSpacingScale(this.settings.spacingScale / 100);
    setImageMaxWidth(this.settings.imageMaxWidth);
    for (const d of this.allDocs()) this.setFontScale(d);
    if (redraw) redrawAllCanvases();
  }

  private setFontScale(doc: Document): void {
    const k = this.settings.fontScale / 100;
    if (k === 1) doc.body.style.removeProperty("--mm-font-scale");
    else doc.body.style.setProperty("--mm-font-scale", String(k));
    // 节点字体（#48）：样式表的 --mm-font 先看 --mm-font-user，没有就跟界面字体
    const fontName = this.settings.mapFontName.trim().replace(/["\\;{}]/g, "");
    const font = this.settings.mapFont === "text" ? "var(--font-text)" : this.settings.mapFont === "custom" && fontName ? `"${fontName}", var(--font-interface)` : "";
    if (font) doc.body.style.setProperty("--mm-font-user", font);
    else doc.body.style.removeProperty("--mm-font-user");
    // 没设宽度的图片默认显示多宽（样式表按它算高度上限和中心主题里的宽度）
    const thumb = this.settings.imageThumbWidth;
    if (thumb === DEFAULT_SETTINGS.imageThumbWidth) doc.body.style.removeProperty("--mm-img-thumb-w");
    else doc.body.style.setProperty("--mm-img-thumb-w", `${thumb}px`);
    // 完成的任务（[x]）显示删除线：样式表按这个类画
    doc.body.classList.toggle("mm-strike-done", this.settings.strikeDoneTasks);
    const fsz = this.settings.noteFontSize;
    if (fsz === DEFAULT_SETTINGS.noteFontSize) doc.body.style.removeProperty("--mm-note-size");
    else doc.body.style.setProperty("--mm-note-size", `${fsz}px`);
    const h = this.settings.noteMaxHeight;
    if (h === DEFAULT_SETTINGS.noteMaxHeight) doc.body.style.removeProperty("--mm-note-max-h");
    else doc.body.style.setProperty("--mm-note-max-h", `${h}px`);
    const w = this.settings.noteMaxWidth;
    if (w === DEFAULT_SETTINGS.noteMaxWidth) doc.body.style.removeProperty("--mm-note-max-w");
    else doc.body.style.setProperty("--mm-note-max-w", `${w}px`);
    const tw = this.settings.tableMaxWidth;
    if (tw === DEFAULT_SETTINGS.tableMaxWidth) doc.body.style.removeProperty("--mm-table-max-w");
    else doc.body.style.setProperty("--mm-table-max-w", `${tw}px`);
    const th = this.settings.tableMaxHeight;
    if (th === DEFAULT_SETTINGS.tableMaxHeight) doc.body.style.removeProperty("--mm-table-max-h");
    else doc.body.style.setProperty("--mm-table-max-h", `${th}px`);
  }

  /** 笔记文件（不是代码块）的中心主题规则：设置「用文件名作中心主题」打开时，一级标题不再升格 */
  rootRule(): RootRule {
    return { rootFromH1: !this.settings.fileNameAsRoot, headingsOnly: this.settings.headingsOnly, showHidden: this.showHidden, quoteListNotes: this.settings.quoteListNotes };
  }

  /** 「在笔记里隐藏格式标签」：开关时换掉注册给编辑器的扩展，updateOptions 让打开着的笔记立刻生效 */
  private readonly noteTagExt: Extension[] = [];
  private markMindMapNotes(): void {
    this.app.workspace.iterateAllLeaves((l) => {
      const v = l.view;
      if (v.getViewType() !== "markdown") return;
      const file = (v as { file?: TFile | null }).file;
      const data = ((v as { data?: string }).data ?? "").slice(0, 2000);
      v.containerEl.classList.toggle("gg-mm-note", !!file && (this.isMindMapFile(file.path) || textIsMindMap(data)));
    });
  }

  applyNoteTags(refresh = true): void {
    this.noteTagExt.length = 0;
    if (this.settings.hideTagsInNotes) this.noteTagExt.push(noteTagsExtension());
    if (this.settings.colorsInNotes) {
      this.noteTagExt.push(
        noteColorsExtension((view) => {
          if (!view.state.field(editorLivePreviewField, false)) return false;
          const path = view.state.field(editorInfoField, false)?.file?.path;
          return (!!path && this.isMindMapFile(path)) || textIsMindMap(view.state.sliceDoc(0, 2000));
        }),
      );
    }
    if (refresh) this.rerenderReadingViews();
    if (!Platform.isMobile) {
      // 脑图备注的编辑框自己挂了一份（不看设置），这里跳过它。但备注里 Obsidian 原生表格的每个格子是它另建的小编辑器，
      // 编辑框那份管不到：格子里选中文字不出格式栏（群友反馈，以为是字多被挡住）。备注编辑框里的格子由这份负责，不看设置；
      // 普通笔记照旧只在打开「笔记里的格式栏」时出
      const inLive = (view: EditorView) => !!view.dom.closest(".mm-note-live");
      this.noteTagExt.push(
        noteFormatBarExtension({
          bar: () => this.noteBarOptions(),
          skip: (view) => (inLive(view) ? !isTableCellEditor(view) : !this.settings.formatBarInNotes),
          cell: isTableCellEditor,
        }),
      );
    }
    // 别的工具栏、加粗命令把选到行尾的文字连同脑图标记一起包上格式时，把标记挪回格式外面（不看设置、源码模式也管；只在脑图笔记里）
    this.noteTagExt.push(
      markerWrapGuard((s) => {
        const path = s.field(editorInfoField, false)?.file?.path;
        return (!!path && this.isMindMapFile(path)) || textIsMindMap(s.sliceDoc(0, 2000));
      }),
    );
    if (this.settings.markersInNotes !== "show") {
      // 只在实时预览、只在脑图笔记（frontmatter 有 mindmap）里
      this.noteTagExt.push(
        noteMarkersExtension(this.settings.markersInNotes, (s) => {
          if (!s.field(editorLivePreviewField, false)) return false;
          const path = s.field(editorInfoField, false)?.file?.path;
          return (!!path && this.isMindMapFile(path)) || textIsMindMap(s.sliceDoc(0, 2000));
        }),
      );
    }
    if (this.settings.noteFoldButtonsRight) {
      // 实时预览里把标题和有子级列表行的折叠按钮放到最右侧（跳过备注编辑框与表格格子编辑器）
      this.noteTagExt.push(
        noteFoldRightExtension((view) => {
          if (view.dom.closest(".mm-note-live, .table-cell-wrapper")) return false;
          if (!view.state.field(editorLivePreviewField, false)) return false;
          const path = view.state.field(editorInfoField, false)?.file?.path;
          return (!!path && this.isMindMapFile(path)) || textIsMindMap(view.state.sliceDoc(0, 2000));
        }),
      );
    }
    if (refresh) this.app.workspace.updateOptions();
  }

  /** 设置改了以后，打开着的阅读视图重新渲染（节点颜色是渲染时加上去的） */
  private rerenderReadingViews(): void {
    this.app.workspace.iterateAllLeaves((l) => {
      if (l.view instanceof MarkdownView && l.view.getMode() === "preview") l.view.previewMode.rerender(true);
    });
  }

  /** 「显示隐藏的节点」：只在这次运行里有效，所有脑图一起切换 */
  showHidden = false;

  toggleShowHidden(): void {
    this.showHidden = !this.showHidden;
    this.reloadMaps();
  }

  /** 嵌入脑图工具栏的「浮动工具栏」按钮：开关全局默认 showNodebar，刷新使用全局状态的画布 */
  async toggleNodebar(): Promise<void> {
    this.settings.showNodebar = !this.settings.showNodebar;
    await this.saveSettings();
    refreshAllNodebars();
  }

  /** 工具栏「快捷设置」面板里的几项：主视图的浮动工具栏开关只管当前标签页，其余和设置页是同一份 */
  quickSettings(view?: MindMapView): QuickSetting[] {
    const s = this.settings;
    const save = () => void this.saveSettings();
    // 手机屏幕小，浮动工具栏、触屏的折叠按钮常要随手开关，放进快捷设置（zhiqiang 的建议）
    const touch = Platform.isMobile || window.matchMedia("(pointer: coarse)").matches;
    return [
      {
        label: t("settings.showNodebar.name"),
        value: view ? view.showsNodebar() : s.showNodebar,
        set: (v) => {
          if (view) {
            view.setTabNodebar(!!v);
            return;
          }
          s.showNodebar = !!v;
          save();
          refreshAllNodebars();
        },
      },
      ...(touch
        ? [
            {
              label: t("settings.touchToggles.name"),
              value: s.touchToggles,
              options: [
                // 面板窄（手机上），用短一点的说法
                { value: "always", label: t("quick.touchToggles.always") },
                { value: "selected", label: t("quick.touchToggles.selected") },
              ],
              set: (v: boolean | string | number) => {
                s.touchToggles = v === "selected" ? "selected" : "always";
                save();
                this.applyEmbedToolbar();
              },
            },
            {
              label: t("settings.mobileEnter.name"),
              value: s.mobileEnter,
              options: [
                { value: "newline", label: t("settings.mobileEnter.newline") },
                { value: "commit", label: t("settings.mobileEnter.commit") },
              ],
              set: (v: boolean | string | number) => {
                s.mobileEnter = v === "commit" ? "commit" : "newline";
                save();
              },
            },
          ]
        : []),
      {
        label: t("settings.editCaret.name"),
        value: normalizeEditCaret(s.editCaret),
        options: [
          { value: "select", label: t("settings.editCaret.select") },
          { value: "end", label: t("settings.editCaret.end") },
          { value: "start", label: t("settings.editCaret.start") },
          { value: "click", label: t("settings.editCaret.click") },
        ],
        set: (v) => {
          s.editCaret = normalizeEditCaret(v);
          save();
        },
      },
      {
        label: t("settings.formatBar.name"),
        value: s.formatBar,
        set: (v) => {
          s.formatBar = !!v;
          save();
        },
      },
      {
        label: t("settings.widthHandleOnHover.name"),
        value: s.widthHandleOnHover,
        set: (v) => {
          s.widthHandleOnHover = !!v;
          save();
        },
      },
      {
        label: t("settings.keepBlankLines.name"),
        value: s.keepBlankLines,
        set: (v) => {
          s.keepBlankLines = !!v;
          save();
        },
      },
      {
        label: t("settings.splitKeepOriginal.name"),
        value: s.splitKeepOriginal,
        set: (v) => {
          s.splitKeepOriginal = !!v;
          save();
        },
      },
      {
        label: t("settings.splitKeepDelims.name"),
        value: s.splitKeepDelims,
        set: (v) => {
          s.splitKeepDelims = !!v;
          save();
        },
      },
      {
        label: t("settings.colorLegend.name"),
        value: s.colorLegend,
        set: (v) => void this.settingTab.setControlValue("colorLegend", !!v),
      },
    ];
  }

  private settingTab!: MindMapSettingTab;
  private saveSoon = debounce(() => void this.saveSettings(), 400, true);

  /** 打开 Obsidian 设置里的这个插件 */
  openOwnSettings(): void {
    const s = (this.app as unknown as { setting?: { open(): void; openTabById(id: string): void } }).setting;
    s?.open();
    s?.openTabById(this.manifest.id);
  }

  async setToolbarAutoHide(on: boolean): Promise<void> {
    this.settings.toolbarAutoHide = on;
    syncAllToolbarAuto();
    await this.saveSettings();
  }

  /** 浮动工具栏拖到了新位置；null 是恢复。开着的脑图都跟着 */
  async setNodebarPos(pos: { x: number; y: number } | null): Promise<void> {
    if (!pos && !this.settings.nodebarPos) return;
    this.settings.nodebarPos = pos;
    repositionAllNodebars();
    await this.saveSettings();
  }

  /** 右键工具栏按钮时列出来的设置：和设置页是同一份，改完走同一套「马上生效」 */
  toolSettings(id: string): QuickSetting[] {
    const s = this.settings as unknown as Record<string, boolean | string | number>;
    const set = (key: string) => (v: boolean | string | number) => void this.settingTab.setControlValue(key, v);
    const on = (key: string, name: Parameters<typeof t>[0]): QuickSetting => ({ label: t(name), value: !!s[key], set: set(key) });
    const pick = (key: string, name: Parameters<typeof t>[0], options: [string, string][]): QuickSetting => ({
      label: t(name),
      value: String(s[key]),
      options: options.map(([value, label]) => ({ value, label })),
      set: set(key),
    });
    const num = (key: string, name: Parameters<typeof t>[0], min: number, max: number, step: number, unit: string): QuickSetting => ({
      label: t(name),
      value: Number(s[key]),
      range: { min, max, step, unit },
      // 拖滑块时马上看到效果，停手再存
      set: (v) => {
        s[key] = Number(v);
        this.applyDisplayScale();
        this.saveSoon();
      },
    });
    switch (id) {
      case "outline":
        return [on("outlineWrap", "settings.outlineWrap.name"), on("outlineGuides", "settings.outlineGuides.name"),
          pick("outlineColors", "settings.outlineColors.name", [
            ["off", t("settings.outlineColors.off")],
            ["heading", t("settings.outlineColors.heading")],
            ["branch", t("settings.outlineColors.branch")],
          ]),
          on("outlineFoldSync", "settings.outlineFoldSync.name")];
      case "splitSync":
        return [
          pick("splitMapSide", "settings.splitMapSide.name", [
            ["left", t("toolbarPos.left.short")],
            ["right", t("toolbarPos.right.short")],
          ]),
          on("followExpand", "settings.followExpand.name"),
          on("foldFollow", "settings.foldFollow.name"),
          on("followActiveNote", "settings.followActive.name"),
        ];
      case "follow":
        return [on("followActiveNote", "settings.followActive.name")];
      case "structure":
        return [num("spacingScale", "settings.spacing.name", 25, 300, 5, "%")];
      case "palette":
        return [num("fontScale", "settings.fontScale.name", 70, 150, 5, "%")];
      case "zoomOut":
      case "zoom":
      case "zoomIn":
        return [
          pick("wheelAction", "settings.wheel.name", [
            ["pan", t("settings.wheel.pan")],
            ["zoom", t("settings.wheel.zoom")],
          ]),
        ];
      case "fit":
      case "center":
        return [
          pick("openView", "settings.openView.name", [
            ["fit", t("settings.openView.fit")],
            ["center", t("settings.openView.center")],
          ]),
          on("rememberViewport", "settings.rememberViewport.name"),
          on("centerOnSelect", "settings.centerOnSelect.name"),
        ];
      case "rel":
        return [
          pick("relShape", "settings.relShape.name", [
            ["curve", t("edge.curve")],
            ["straight", t("edge.straight")],
            ["elbow", t("edge.elbow")],
          ]),
          pick("relArrow", "settings.relArrow.name", [
            ["end", t("rel.arrow.end")],
            ["both", t("rel.arrow.both")],
            ["none", t("rel.arrow.none")],
          ]),
          pick("relStroke", "settings.relStroke.name", [
            ["dashed", t("rel.stroke.dashed")],
            ["solid", t("rel.stroke.solid")],
          ]),
        ];
      case "notes":
        return [
          on("notesExpanded", "settings.notesExpanded.name"),
          pick("noteCardShow", "settings.noteCardShow.name", [
            ["all", t("settings.noteCardShow.all")],
            ["list", t("settings.noteCardShow.list")],
            ["ordered", t("settings.noteCardShow.ordered")],
            ["unordered", t("settings.noteCardShow.unordered")],
          ]),
          pick("noteCardStyle", "settings.noteCardStyle.name", [
            ["box", t("settings.noteCardStyle.box")],
            ["card", t("settings.noteCardStyle.card")],
          ]),
          pick("noteEditSize", "settings.noteEditSize.name", [
            ["readable", t("settings.noteEditSize.readable")],
            ["same", t("settings.noteEditSize.same")],
          ]),
          num("noteFontSize", "settings.noteFontSize.name", 11, 22, 1, "px"),
          num("noteMaxWidth", "settings.noteMaxWidth.name", 160, 960, 20, "px"),
          num("noteMaxHeight", "settings.noteMaxHeight.name", 120, 800, 20, "px"),
        ];
      case "nodebar":
        return [
          pick("barPlacement", "settings.barPlacement.name", [
            ["above", t("settings.barPlacement.above")],
            ["below", t("settings.barPlacement.below")],
            ["top", t("settings.barPlacement.top")],
          ]),
        ];
      case "present":
        return [on("presentLeaves", "settings.presentLeaves.name")];
      case "review":
        return [on("reviewDueDots", "settings.review.dueDots.name"), on("reviewCrumb", "settings.review.crumb.name"), on("reviewTimer", "settings.review.timer.name")];
      default:
        return [];
    }
  }

  /** 拆成子节点的偏好（设置里的保留原文字、保留拆分符号、自定义拆分方式） */
  splitPrefs(): { keepOriginal: boolean; keepDelims: boolean; custom: CustomSplit[] } {
    return { keepOriginal: this.settings.splitKeepOriginal, keepDelims: this.settings.splitKeepDelims, custom: parseCustomSplits(this.settings.customSplits) };
  }

  /** 颜色下拉记住的颜色（上次用的、最近使用），脑图、嵌入的脑图、笔记里的格式栏共用一份 */
  readonly colorMemory: ColorMemory = {
    last: (k) => this.settings.colorMemory?.last?.[k] ?? null,
    recent: (k) => this.settings.colorMemory?.recent?.[k] ?? [],
    remember: (k, c) => {
      const m = (this.settings.colorMemory ??= { last: {}, recent: {} });
      m.last ??= {};
      m.recent ??= {};
      m.last[k] = c;
      m.recent[k] = pushRecent(m.recent[k] ?? [], c);
      this.saveSettingsSoon();
    },
  };

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  /** 嵌入的脑图记住的位置（#90）：设置选了「上次的位置」才有 */
  embedView(key: string): MapViewState | null {
    if (this.settings.embedView !== "last" || !key) return null;
    return this.settings.embedViews?.[key] ?? null;
  }

  /** 代码块记住的位置（#90）：优先按稳定序号键读取，兼容旧版「路径:行号」键并惰性迁移 */
  blockEmbedView(key: string, legacyKey: string): MapViewState | null {
    if (this.settings.embedView !== "last") return null;
    if (key && this.settings.embedViews?.[key]) return this.settings.embedViews[key];
    if (legacyKey && legacyKey !== key && this.settings.embedViews?.[legacyKey]) {
      const saved = this.settings.embedViews[legacyKey];
      if (key) {
        const map = { ...this.settings.embedViews };
        delete map[legacyKey];
        map[key] = saved;
        this.settings.embedViews = map;
        this.saveSettingsSoon();
      }
      return saved;
    }
    return null;
  }

  private embedViewTimers = new Map<string, number>();
  /** 用户拖过、缩放过的嵌入脑图：记下这次的位置（攒一下再存；平移时每一帧都会报） */
  rememberEmbedView(key: string, v: MapViewState, legacyKey?: string): void {
    if (this.settings.embedView !== "last" || !key) return;
    if (![v.tx, v.ty, v.k].every((x) => Number.isFinite(x)) || v.k <= 0) return;
    const old = this.embedViewTimers.get(key);
    if (old !== undefined) window.clearTimeout(old);
    if (legacyKey && legacyKey !== key) {
      const oldLegacy = this.embedViewTimers.get(legacyKey);
      if (oldLegacy !== undefined) {
        window.clearTimeout(oldLegacy);
        this.embedViewTimers.delete(legacyKey);
      }
    }
    this.embedViewTimers.set(
      key,
      window.setTimeout(() => {
        this.embedViewTimers.delete(key);
        const r = (x: number) => Math.round(x * 1000) / 1000;
        const map = { ...(this.settings.embedViews ?? {}) };
        delete map[key];
        if (legacyKey && legacyKey !== key) delete map[legacyKey];
        map[key] = { tx: r(v.tx), ty: r(v.ty), k: r(v.k), ...(v.cw && v.ch ? { cw: Math.round(v.cw), ch: Math.round(v.ch) } : {}) };
        const keys = Object.keys(map);
        for (const k of keys.slice(0, Math.max(0, keys.length - 300))) delete map[k];
        this.settings.embedViews = map;
        this.saveSettingsSoon();
      }, 400),
    );
  }

  /** 点了「适应画布」：忘掉记住的位置 */
  forgetEmbedView(key: string, legacyKey?: string): void {
    const old = this.embedViewTimers.get(key);
    if (old !== undefined) window.clearTimeout(old);
    this.embedViewTimers.delete(key);
    if (legacyKey && legacyKey !== key) {
      const oldLegacy = this.embedViewTimers.get(legacyKey);
      if (oldLegacy !== undefined) window.clearTimeout(oldLegacy);
      this.embedViewTimers.delete(legacyKey);
    }
    const hasKey = this.settings.embedViews?.[key] !== undefined;
    const hasLegacy = !!legacyKey && legacyKey !== key && this.settings.embedViews?.[legacyKey] !== undefined;
    if (!hasKey && !hasLegacy) return;
    const map = { ...this.settings.embedViews };
    delete map[key];
    if (legacyKey && legacyKey !== key) delete map[legacyKey];
    this.settings.embedViews = map;
    this.saveSettingsSoon();
  }

  private saveTimer: number | null = null;
  /** 连续改设置（拖滑块之类）时攒一下再写 data.json */
  saveSettingsSoon(): void {
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      void this.saveSettings();
    }, 1500);
  }

  /** 大纲面板换边：打开着的脑图一起换，记进设置 */
  setOutlineSide(side: "left" | "right"): void {
    this.settings.outlineSide = side;
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP)) {
      if (leaf.view instanceof MindMapView) leaf.view.syncOutlineSide();
    }
    void this.saveSettings();
  }

  consumePendingSidebarTarget(): { view: MindMapView; tab?: OutlineTab } | null {
    const pending = this.pendingSidebarTarget;
    this.pendingSidebarTarget = null;
    return pending;
  }

  openMindMapViews(): { view: MindMapView; shown: boolean }[] {
    const out: { view: MindMapView; shown: boolean }[] = [];
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP)) {
      if (leaf.view instanceof MindMapView && leaf.view.isAlive()) {
        out.push({ view: leaf.view, shown: leaf.view.containerEl.isShown() });
      }
    }
    return out;
  }

  activeMindMapView(): MindMapView | null {
    const view = this.app.workspace.getActiveViewOfType(MindMapView);
    return view?.isAlive() ? view : null;
  }

  private sidebarOutlineViews(): OutlineSidebarView[] {
    const out: OutlineSidebarView[] = [];
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP_OUTLINE)) {
      if (leaf.view instanceof OutlineSidebarView) out.push(leaf.view);
    }
    return out;
  }

  private isSidebarLeafVisible(leaf: WorkspaceLeaf): boolean {
    const ws = this.app.workspace;
    const root = leaf.getRoot();
    if (root === ws.rightSplit && ws.rightSplit.collapsed) return false;
    if (root === ws.leftSplit && ws.leftSplit.collapsed) return false;
    if (!leaf.view.containerEl.isShown()) return false;
    const r = leaf.view.containerEl.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  private detachSidebarOutlineLeaves(): void {
    for (const leaf of [...this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP_OUTLINE)]) {
      leaf.detach();
    }
  }

  async moveOutlineToSidebar(source?: MindMapView | null): Promise<void> {
    if (this.movingOutlineDock) return;
    this.movingOutlineDock = true;
    try {
      const open = this.openMindMapViews();
      const target = source?.isAlive() ? source : (this.activeMindMapView() ?? open.find((x) => x.shown)?.view ?? open[0]?.view ?? null);
      const tab = target?.getOutlineTab();
      for (const { view } of open) {
        view.flushForOutlineDock();
        view.closeOutline();
      }
      this.settings.outlineDock = "sidebar";
      this.settings.outlineOpen = true;
      await this.saveSettings();
      await this.openSidebarOutline(target, tab);
    } finally {
      this.movingOutlineDock = false;
    }
  }

  async moveOutlineToView(preferred?: MindMapView | null, tab?: OutlineTab): Promise<void> {
    if (this.movingOutlineDock) return;
    this.movingOutlineDock = true;
    try {
      for (const sv of this.sidebarOutlineViews()) sv.commitEdit();
      const open = this.openMindMapViews();
      const target = preferred?.isAlive() ? preferred : (this.activeMindMapView() ?? open.find((x) => x.shown)?.view ?? open[0]?.view ?? null);
      if (target && tab) target.setOutlineTab(tab);
      this.settings.outlineDock = "view";
      this.settings.outlineOpen = true;
      await this.saveSettings();
      this.detachSidebarOutlineLeaves();
      if (target?.isAlive()) {
        target.openOutline();
        this.app.workspace.setActiveLeaf(target.leaf, { focus: false });
      }
    } finally {
      this.movingOutlineDock = false;
    }
  }

  async openSidebarOutline(preferred?: MindMapView | null, preferredTab?: OutlineTab): Promise<void> {
    const open = this.openMindMapViews();
    const target = preferred?.isAlive() ? preferred : (this.activeMindMapView() ?? open.find((x) => x.shown)?.view ?? open[0]?.view ?? null);
    this.pendingSidebarTarget = target ? { view: target, tab: preferredTab } : null;
    let leaf: WorkspaceLeaf | null = this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP_OUTLINE)[0] ?? null;
    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false);
      if (!leaf) {
        this.pendingSidebarTarget = null;
        return;
      }
      await leaf.setViewState({ type: VIEW_TYPE_MINDMAP_OUTLINE, active: false });
    }
    await this.app.workspace.revealLeaf(leaf);
    if (leaf.view instanceof OutlineSidebarView) {
      const pending = this.consumePendingSidebarTarget();
      if (pending) leaf.view.bindView(pending.view, pending.tab);
      else leaf.view.syncTarget();
    } else {
      this.pendingSidebarTarget = null;
    }
  }

  async closeSidebarOutline(): Promise<void> {
    if (this.movingOutlineDock) return;
    this.movingOutlineDock = true;
    try {
      for (const sv of this.sidebarOutlineViews()) sv.commitEdit();
      this.settings.outlineOpen = false;
      await this.saveSettings();
      this.detachSidebarOutlineLeaves();
    } finally {
      this.movingOutlineDock = false;
    }
  }

  async toggleOutline(source?: MindMapView | null): Promise<void> {
    const view = source?.isAlive() ? source : this.activeMindMapView();
    const sidebarLeaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP_OUTLINE);
    const action = planToggleOutline({
      dock: this.settings.outlineDock,
      hasSidebarLeaf: sidebarLeaves.length > 0,
      sidebarShown: sidebarLeaves.some((l) => this.isSidebarLeafVisible(l)),
      viewHasInlineOutline: view?.hasInlineOutline() ?? false,
    });
    if (action === "open-inline") {
      if (!view) return;
      view.openOutline();
      this.settings.outlineOpen = true;
      await this.saveSettings();
    } else if (action === "close-inline") {
      if (!view) return;
      view.closeOutline();
      this.settings.outlineOpen = false;
      await this.saveSettings();
    } else if (action === "close-sidebar") {
      await this.closeSidebarOutline();
    } else {
      this.settings.outlineOpen = true;
      await this.saveSettings();
      await this.openSidebarOutline(view);
    }
  }

  onSidebarOutlineClosed(closedView: OutlineSidebarView): void {
    const movingDock = this.movingOutlineDock;
    const remainingAtClose = this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP_OUTLINE).filter((l) => l.view !== closedView).length;
    if (
      !shouldClearOutlineOpenOnSidebarClose({
        unloading: this.unloading,
        movingDock,
        remainingSidebarLeaves: remainingAtClose,
        outlineOpen: this.settings.outlineOpen,
      })
    ) {
      return;
    }
    // 部分 Obsidian 版本会在触发 onunload 之前先卸载视图：延后一轮宏任务确认不是插件卸载/重载
    if (this.sidebarCloseTimer !== null) window.clearTimeout(this.sidebarCloseTimer);
    this.sidebarCloseTimer = window.setTimeout(() => {
      this.sidebarCloseTimer = null;
      const remainingSidebarLeaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP_OUTLINE).length;
      if (
        shouldClearOutlineOpenOnSidebarClose({
          unloading: this.unloading,
          movingDock,
          remainingSidebarLeaves,
          outlineOpen: this.settings.outlineOpen,
        })
      ) {
        this.settings.outlineOpen = false;
        void this.saveSettings();
      }
    }, 0);
  }

  syncSidebarOutlineRender(view: MindMapView): void {
    for (const sv of this.sidebarOutlineViews()) sv.onTargetRender(view);
  }

  syncSidebarOutlineSelection(view: MindMapView, primary: MindNode | null): void {
    for (const sv of this.sidebarOutlineViews()) sv.onTargetSelection(view, primary);
  }

  commitSidebarOutlineFor(view: MindMapView): void {
    for (const sv of this.sidebarOutlineViews()) sv.commitEditFor(view);
  }

  onMindMapViewReady(view: MindMapView): void {
    for (const sv of this.sidebarOutlineViews()) sv.onMindMapReady(view);
  }

  onMindMapViewClosed(view: MindMapView): void {
    for (const sv of this.sidebarOutlineViews()) sv.onMindMapClosed(view);
  }

  refreshOutlines(): void {
    for (const { view } of this.openMindMapViews()) view.refreshInlineOutline();
    for (const sv of this.sidebarOutlineViews()) sv.refresh();
  }

  /** state.json 读回了别的设备的改动：打开着的脑图跟上 */
  private applyFileState(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP)) {
      if (leaf.view instanceof MindMapView) leaf.view.applyFileState();
    }
    this.syncEmbeds();
  }

  /**
   * 嵌入的脑图（![[笔记]]、代码块）各自登记一个「按记下的备注状态对齐」的回调。同一张图常常同时开着好几份
   * （阅读视图和实时预览各渲染一份、打开源文件的那份）：一份里收起备注，其余的跟着改（#75）
   */
  readonly embedSyncs = new Set<() => void>();

  syncEmbeds(): void {
    for (const f of this.embedSyncs) f();
  }

  /**
   * 备注状态改了之后：打开着的脑图视图和嵌入的都对齐。推到下一帧，免得在画布自己的回调里重画它。
   * 只改了单条备注（收起、大小）时脑图视图只对齐单条的状态，「备注展开」开关只在它真的改了时才对齐
   */
  private notesSyncTimer = 0;
  private notesSyncExpanded = false;
  syncNotesSoon(expanded = false): void {
    this.notesSyncExpanded ||= expanded;
    window.clearTimeout(this.notesSyncTimer);
    this.notesSyncTimer = window.setTimeout(() => {
      const all = this.notesSyncExpanded;
      this.notesSyncExpanded = false;
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP)) {
        if (leaf.view instanceof MindMapView) leaf.view.applyNoteState(all);
      }
      this.syncEmbeds();
    }, 0);
  }

  // ---------- 标注的显示 / 隐藏（按文件记） ----------

  isCalloutsHidden(path: string): boolean {
    return !!path && !!this.fileState.get("hiddenCallouts", path);
  }

  setCalloutsHidden(path: string, hidden: boolean): void {
    this.fileState.set("hiddenCallouts", path, hidden || undefined);
  }

  // ---------- 备注展开（默认值在设置里，工具栏上切换过的按文件记） ----------

  isNotesExpanded(path: string): boolean {
    return (path ? this.fileState.get("notesExpanded", path) : undefined) ?? this.settings.notesExpanded;
  }

  setNotesExpanded(path: string, expanded: boolean): void {
    this.fileState.set("notesExpanded", path, expanded);
    this.syncNotesSoon(true);
  }

  /** 每条展开备注单独的状态（单独收起、拖出来的大小） */
  getNoteCards(path: string): NoteCards | undefined {
    return path ? this.fileState.get("noteCards", path) : undefined;
  }

  setNoteCards(path: string, cards: NoteCards): void {
    this.fileState.set("noteCards", path, Object.keys(cards).length ? cards : undefined);
    this.syncNotesSoon();
  }

  // ---------- 锁定编辑（按文件记，不写进笔记） ----------

  isLocked(path: string): boolean {
    return !!path && !!this.fileState.get("locked", path);
  }

  setLocked(path: string, locked: boolean): void {
    if (!path) return;
    this.fileState.set("locked", path, locked || undefined);
    // 同一个文件开在别的标签页里的脑图跟着锁上 / 解开
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP)) {
      const v = leaf.view;
      if (v instanceof MindMapView && v.file?.path === path) v.applyLock(locked);
    }
  }

  // ---------- 记住视口 ----------

  /** 这个文件按路径记下的全部状态（视口、锁定、备注、隐藏标注）都丢掉：它们坏了让图打不开时用 */
  forgetFileState(path: string): void {
    this.viewports.remove(path);
    this.fileState.remove(path);
  }

  getViewport(path: string): SavedViewport | undefined {
    return this.settings.rememberViewport ? this.viewports.get(path) : undefined;
  }

  rememberViewport(path: string, vp: Omit<SavedViewport, "at">): void {
    // 文件刚被删掉时视图随后关闭还会再记一次，跳过已经不存在的文件
    if (!this.settings.rememberViewport || !path || !this.app.vault.getAbstractFileByPath(path)) return;
    this.viewports.set(path, { ...vp, at: Date.now() });
  }

  // ---------- 自定义主题 ----------

  private customCssEls: HTMLStyleElement[] = [];
  /** 打开着的主题编辑器：插件卸载 / 重载时一并关掉，免得旧代码继续往样式表里写 */
  openThemeEditors = new Set<{ close(): void }>();

  /** 设置里的自定义主题 → 注册表 + 样式表，并让已打开的脑图重画 */
  applyCustomThemes(): void {
    setCustomThemes(this.settings.customThemes);
    this.refreshCustomCss();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP)) {
      if (leaf.view instanceof MindMapView) leaf.view.refreshTheme();
    }
  }

  /** 设置里的自定义标记 → 标记面板；redraw 时让已打开的脑图按新的标记重新识别、重画 */
  applyCustomMarkers(redraw = true): void {
    setCustomMarkers(parseCustomMarkers(this.settings.customMarkers), this.settings.customMarkersExclusive);
    setAnswerMarker(parseAnswerMarker(this.settings.answerMarker ?? ""));
    setReciteBold(!!this.settings.reciteBold);
    if (!redraw) return;
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP)) {
      if (leaf.view instanceof MindMapView) leaf.view.redrawAll();
    }
  }

  /** 背诵模式的两个开关（设置页、背诵栏都改这里）：加粗也遮、只留标点 */
  reciteOptions(): ReciteOptions {
    return {
      bold: () => this.settings.reciteBold,
      punct: () => this.settings.recitePunct,
      set: (key, on) => {
        this.settings[key === "bold" ? "reciteBold" : "recitePunct"] = on;
        void this.saveSettings();
        this.applyReciteOpts();
      },
    };
  }

  /** 背诵开关改了：出卡规则跟着变（加粗算不算挖空），开着的脑图重新遮 */
  applyReciteOpts(): void {
    const bold = !!this.settings.reciteBold;
    if (bold !== isReciteBold()) {
      setReciteBold(bold);
      this.review.forgetAll();
      this.review.changed();
    }
    refreshAllRecite();
  }

  /**
   * 标题改名后修别的笔记里的链接：[[笔记#旧标题]] / [[笔记#上级#旧标题]] / ![[笔记#旧标题]] 改成新标题。
   * 只改链接目标确实是这篇笔记、而且那一段标题完全一致的；笔记自己里面的 [[#旧标题]] 不动（正在写这篇）
   */
  fixHeadingLinks(file: TFile, renames: Map<string, string>): void {
    if (!renames.size) return;
    const sources = Object.entries(this.app.metadataCache.resolvedLinks)
      .filter(([src, targets]) => src !== file.path && targets[file.path])
      .map(([src]) => src);
    void (async () => {
      let count = 0;
      for (const src of sources) {
        const srcFile = this.app.vault.getAbstractFileByPath(src);
        const cache = srcFile instanceof TFile ? this.app.metadataCache.getFileCache(srcFile) : null;
        if (!(srcFile instanceof TFile) || !cache) continue;
        const swaps: [string, string][] = [];
        for (const l of [...(cache.links ?? []), ...(cache.embeds ?? [])]) {
          const hash = l.link.indexOf("#");
          if (hash < 0) continue;
          if (this.app.metadataCache.getFirstLinkpathDest(l.link.slice(0, hash), src) !== file) continue;
          const parts = l.link.slice(hash + 1).split("#");
          const last = parts[parts.length - 1];
          const to = renames.get(last);
          if (to === undefined) continue;
          // 原文里的写法：wikilink 是原样，Markdown 链接可能是编码过的
          for (const from of [`#${last}`, `#${encodeURI(last)}`, `#${last.replace(/ /g, "%20")}`]) {
            if (!l.original.includes(from)) continue;
            const enc = from === `#${last}` ? to : from === `#${encodeURI(last)}` ? encodeURI(to) : to.replace(/ /g, "%20");
            swaps.push([l.original, l.original.replace(from, `#${enc}`)]);
            break;
          }
        }
        if (!swaps.length) continue;
        await this.app.vault.process(srcFile, (text) => {
          for (const [a, b] of swaps) {
            if (!text.includes(a)) continue;
            text = text.split(a).join(b);
            count++;
          }
          return text;
        });
      }
      if (count) new Notice(t("notice.headingLinksUpdated", { n: count }));
    })();
  }

  /** 库里有多少处链接（含嵌入）指向这篇笔记的标题（keep 这个标题除外）：整篇转为列表前提醒用 */
  countHeadingLinks(file: TFile, keep: string): number {
    const { metadataCache } = this.app;
    const plain = (s: string) => stripHeadingForLink(s).trim().toLowerCase();
    let n = 0;
    for (const [src, targets] of Object.entries(metadataCache.resolvedLinks)) {
      // 自己链自己的写法 [[#标题]] 不在 resolvedLinks 里，单独看一遍
      if (src !== file.path && !targets[file.path]) continue;
      const cache = metadataCache.getCache(src);
      for (const l of [...(cache?.links ?? []), ...(cache?.embeds ?? []), ...(cache?.frontmatterLinks ?? [])]) {
        const hash = l.link.indexOf("#");
        if (hash < 0 || l.link[hash + 1] === "^") continue;
        const path = l.link.slice(0, hash);
        if (path ? metadataCache.getFirstLinkpathDest(path, src) !== file : src !== file.path) continue;
        if (plain(l.link.slice(hash + 1)) !== plain(keep)) n++;
      }
    }
    return n;
  }

  /** 中心主题规则这类影响解析的设置变了：已打开的脑图重新解析 */
  reloadMaps(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP)) {
      if (leaf.view instanceof MindMapView) leaf.view.reloadFromSettings();
    }
  }

  /** 重新生成样式表（含编辑器里的预览主题），主窗口和弹出窗口都写一份 */
  refreshCustomCss(): void {
    this.customCssEls = this.customCssEls.filter((el) => el.isConnected);
    const docs = new Set<Document>([document, ...this.customCssEls.map((el) => el.ownerDocument)]);
    for (const doc of docs) this.injectCustomCss(doc);
  }

  /** 写进指定窗口的样式表；设置页开在单独窗口时，主题编辑器要把样式直接写进那个窗口 */
  injectCustomCss(doc: Document): void {
    const preview = getCustomTheme(PREVIEW_ID);
    const css = customThemeCss([...this.settings.customThemes, ...(preview ? [preview] : [])]);
    // 同一个 id 只留一份（插件重载前留下的旧元素直接接管）
    let el = this.customCssEls.find((e) => e.ownerDocument === doc) ?? (doc.getElementById("gogoga-mindmap-custom-themes") as HTMLStyleElement | null) ?? undefined;
    if (el && !this.customCssEls.includes(el)) this.customCssEls.push(el);
    if (!el) {
      el = doc.createElement("style");
      el.id = "gogoga-mindmap-custom-themes";
      doc.head.append(el);
      this.customCssEls.push(el);
    }
    if (el.textContent !== css) el.textContent = css;
  }

  /** 给所有还没有 icon 属性的脑图笔记补上，返回处理数量 */
  async addListIcons(): Promise<void> {
    const icon = this.settings.listIcon;
    if (!icon) {
      new Notice(t("notice.setIconFirst"));
      return;
    }
    const targets = this.app.vault
      .getMarkdownFiles()
      .filter((f) => this.isMindMapFile(f.path) && !this.isEnhancingFile(f.path) && !this.app.metadataCache.getCache(f.path)?.frontmatter?.[ICON_KEY]);
    if (!targets.length) {
      new Notice(t("notice.allHaveIcons"));
      return;
    }
    let done = 0;
    for (const file of targets) {
      try {
        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
          fm[ICON_KEY] = icon;
        });
        done += 1;
      } catch (e) {
        console.error(t("log.iconWriteFailed", { path: file.path }), e);
      }
    }
    new Notice(t("notice.iconsAdded", { count: done }));
  }

  /** 把设置里的工具栏位置应用到所有打开的脑图视图（except 可跳过刚发起改动的那个） */
  /** 设置「在画布左上角显示导图标题」改了：所有开着的导图跟着显示 / 隐藏 */
  applyInlineTitle(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP)) {
      if (leaf.view instanceof MindMapView) leaf.view.updateInlineTitle();
    }
  }

  /** 工具栏收起 / 展开（#61）：所有打开着的脑图一起 */
  applyToolbarHidden(except?: MindMapView): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP)) {
      const view = leaf.view;
      if (view instanceof MindMapView && view !== except) view.setToolbarHidden(this.settings.toolbarHidden);
    }
  }

  applyToolbarPosition(except?: MindMapView): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP)) {
      const view = leaf.view;
      if (view instanceof MindMapView && view !== except) view.setToolbarPosition(this.settings.toolbarPosition);
    }
  }

  // ---------- 视图切换 ----------

  /**
   * 要用脑图打开的笔记：带 mindmap: true 的；还有 Enhancing Mindmap 的文件（mindmap-plugin: basic），
   * 但只认 basic，且只在 Enhancing Mindmap 和 Markmind 都没启用时才算 —— 启用着就让它自己打开，不抢；
   * rich 是 Markmind 自己的格式，从不接管。想用这边看，文件菜单里「以思维导图打开」
   */
  isMindMapFile(path: string): boolean {
    const fm = this.app.metadataCache.getCache(path)?.frontmatter;
    if (truthyKey(fm?.[FRONTMATTER_KEY])) return true;
    const other: unknown = fm?.[ENHANCING_KEY];
    return typeof other === "string" && other.trim().toLowerCase() === "basic" && !this.otherMapPluginEnabled();
  }

  /** Enhancing Mindmap 的文件（frontmatter 有 mindmap-plugin）：不往里写 mindmap: true、icon 这些属性 */
  isEnhancingFile(path: string): boolean {
    return truthyKey(this.app.metadataCache.getCache(path)?.frontmatter?.[ENHANCING_KEY]);
  }

  /** Extended Headings 开着时它设的最大级数（7～12，没读到设置按它的默认 12）；没开时 6 */
  extendedHeadingMax(): number {
    const p = (this.app as unknown as { plugins?: { enabledPlugins?: Set<string>; plugins?: Record<string, { settings?: { maximumLevel?: unknown } }> } }).plugins;
    const loaded = p?.plugins?.[EXTENDED_HEADINGS_ID];
    if (!loaded && !p?.enabledPlugins?.has(EXTENDED_HEADINGS_ID)) return 6;
    const m = Number(loaded?.settings?.maximumLevel);
    return Number.isFinite(m) && m >= 7 && m <= 12 ? Math.floor(m) : 12;
  }

  private otherMapPluginEnabled(): boolean {
    // enabledPlugins 是存盘的集合；plugins 是已加载的（临时启用的也在里面）
    const p = (this.app as unknown as { plugins?: { enabledPlugins?: Set<string>; plugins?: Record<string, unknown> } }).plugins;
    return [ENHANCING_ID, MARKMIND_ID].some((id) => !!p?.enabledPlugins?.has(id) || !!p?.plugins?.[id]);
  }

  private patchSetViewState(): void {
    const shouldRedirect = (file: string) => !this.markdownOverride.has(file) && this.isMindMapFile(file);
    const proto = WorkspaceLeaf.prototype;
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- 下面换掉的原型方法里 this 是 leaf，插件要另外拿着
    const plugin = this;
    // 原型上的方法要留着以后还原，取的是未绑定的函数本身，调用时再 call 回当前 leaf
    const original = Object.getOwnPropertyDescriptor(proto, "setViewState")!.value as (
      this: WorkspaceLeaf,
      state: ViewState,
      eState?: unknown,
    ) => Promise<void>;
    let active = true;
    const wrapper = function (this: WorkspaceLeaf, state: ViewState, eState?: unknown): Promise<void> {
      if (!active) return original.call(this, state, eState);
      const file = state?.state?.file;
      // 已经以 Markdown 打开的同一文件（阅读/编辑模式切换等）不再拦回脑图
      const current = this.view as { file?: TFile } | undefined;
      const alreadyMarkdown = this.view?.getViewType() === "markdown" && current?.file?.path === file;
      if (state?.type === "markdown" && typeof file === "string" && !alreadyMarkdown && shouldRedirect(file)) {
        const reused = plugin.reuseOpenMindMap(this, file, eState);
        if (reused) return reused;
        state = { ...state, type: VIEW_TYPE_MINDMAP };
      }
      return original.call(this, state, eState);
    };
    proto.setViewState = wrapper;
    // 卸载时只在自己还是最外层时才还原。别的插件（Excalidraw 等）在之后又包了一层时，
    // 直接写回 original 会把它们的拦截一起冲掉（重载脑图后 Excalidraw 笔记只显示源码），这时只让自己变成直通
    this.register(() => {
      active = false;
      if (proto.setViewState === wrapper) proto.setViewState = original;
    });
  }

  /**
   * 从 PDF 里点被引用的标注跳回笔记（PDF++）：它只在 markdown 类型的标签页里找这篇笔记，找不到就新开一个标签页。
   * 这篇笔记已经以脑图开着时，就在那张脑图里跳到对应的行（选中节点），新开的空标签页关掉，不再多出一张脑图。
   * 只管「从 PDF 视图发起、带行号、要打开到一个空的新标签页」这一种，别的打开方式（⌘ 点链接想再开一个）照旧。
   * PDF 在主区域、侧边栏、单独的窗口里都算；脑图开在哪个窗口都能找到
   */
  /** 用户最后在用的（不算空标签页）是不是 PDF：判断「是不是从 PDF 跳回来的」 */
  private lastLeafWasPdf = false;

  private reuseOpenMindMap(leaf: WorkspaceLeaf, path: string, eState: unknown): Promise<void> | null {
    const st = eState as { line?: unknown } | undefined;
    if (typeof st?.line !== "number" || leaf.view?.getViewType() !== "empty") return null;
    if (!this.lastLeafWasPdf) return null;
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP).find((l) => l !== leaf && (l.view as { file?: TFile }).file?.path === path);
    if (!existing) return null;
    existing.view.setEphemeralState(eState);
    void this.app.workspace.revealLeaf(existing);
    // PDF++ 打开完还会去显示它新开的那个标签页：等它做完再把这个空标签页关掉
    window.setTimeout(() => {
      if (leaf.view?.getViewType() === "empty") leaf.detach();
      void this.app.workspace.revealLeaf(existing);
    }, 300);
    return Promise.resolve();
  }

  private convertOpenLeaves(): void {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const file = (leaf.view as { file?: TFile }).file;
      if (file && this.isMindMapFile(file.path)) void this.openAsMindMap(file, leaf);
    }
  }

  /** 从脑图切到 Markdown：选中了节点就跳到它那一行（先落盘，行号按文件里的实际文本算） */
  /** mode 给了就用它（脑图视图里的 📖 打开阅读模式），否则回到上次在这篇 Markdown 里的模式 */
  async openAsMarkdown(file: TFile, leaf: WorkspaceLeaf, mode?: "source" | "preview"): Promise<void> {
    const from = leaf.view;
    let path: string | null = null;
    if (from instanceof MindMapView && from.file === file) {
      path = from.getFocusPath();
      from.rememberViewportNow();
      await from.save();
    }
    // 回到上次在这篇笔记 Markdown 里的样子：阅读模式还是阅读模式，滚动位置、光标都不变（群里反馈：来回切焦点要固定住）
    const spot = this.mdSpot.get(file.path);
    this.markdownOverride.add(file.path);
    try {
      // 滚动位置跟着打开一起交给 Obsidian（它会等内容排好再滚），和它自己恢复标签页位置走同一条路
      await leaf.setViewState({ type: "markdown", state: { file: file.path, mode: mode ?? spot?.mode ?? "source" }, active: true }, spot ? { scroll: spot.scroll } : undefined);
    } finally {
      this.markdownOverride.delete(file.path);
    }
    const view = leaf.view;
    if (!(view instanceof MarkdownView) || view.file !== file) return;
    const editor = view.editor;
    const line = path === null ? null : lineOfPath(editor.getValue(), path, this.rootRule());
    const rule = this.rootRule();
    // 原来的光标就在这个节点里（同一个节点的备注、续行）：光标不动
    const keepCursor = !!spot?.cursor && line !== null && spot.cursor.line < editor.lineCount() && pathAtLine(editor.getValue(), spot.cursor.line, rule) === path;
    if (view.getMode() === "preview") {
      if (line !== null) this.revealPreviewLine(view, line, { flash: false, onlyIfHidden: !!spot, restoring: spot?.scroll });
      return;
    }
    const cm = (editor as unknown as { cm: EditorView }).cm;
    if (spot?.cursor && (keepCursor || line === null)) editor.setCursor(clampCursor(editor, spot.cursor));
    else if (line !== null) editor.setCursor({ line, ch: editor.getLine(line).length });
    editor.focus();
    if (line === null) return;
    const target = keepCursor && spot?.cursor ? spot.cursor.line : line;
    // CodeMirror 量好高度再看：那一行就在眼前就不滚，看不到才滚到中间
    const win = view.containerEl.win;
    win.setTimeout(() => {
      // 打开时恢复的滚动位置是按估算的行高算的，机器忙时会差零点几行：量好之后对一下，差了就再滚一次
      if (spot && Math.abs(view.currentMode.getScroll() - spot.scroll) > 0.05) view.currentMode.applyScroll(spot.scroll);
      if (!spot || !editorLineVisible(cm, target)) scrollEditorLineToCenter(cm, target);
    }, 30);
  }

  /** 同一个标签页在 Markdown 和脑图之间来回切：每篇笔记记住 Markdown 那边的模式、滚动位置和光标（只在这次运行里） */
  /** 阅读模式里上次点的位置（每个 Markdown 视图一份） */
  private previewPick = new WeakMap<MarkdownView, { el: HTMLElement; line: number; path: string; time: number }>();
  private mdSpot = new Map<string, { mode: "source" | "preview"; scroll: number; cursor: EditorPosition | null }>();

  /**
   * remember 为真时往 frontmatter 写 mindmap: true（和列表图标），以后都用脑图打开；
   * 否则只把这个标签页换成脑图视图，不动文件
   */
  /** 和脑图视图右上角的「以 Markdown 打开」对称：带 mindmap: true 的笔记在 Markdown 里显示时给一个回脑图的按钮 */
  /** 「白板卡片里的脑图笔记显示为」改了：打开着的白板重画一遍，卡片按新设置显示 */
  refreshCanvasCards(): void {
    for (const leaf of this.app.workspace.getLeavesOfType("canvas")) (leaf as WorkspaceLeaf & { rebuildView?: () => void }).rebuildView?.();
  }

  /** 「嵌入的脑图笔记显示为」改了：打开着的笔记、白板重画一遍，里面的 ![[脑图笔记]] 按新设置显示 */
  refreshEmbeds(): void {
    for (const type of ["markdown", "canvas"]) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) (leaf as WorkspaceLeaf & { rebuildView?: () => void }).rebuildView?.();
    }
  }

  syncMapButtons(): void {
    const live = new Set<MarkdownView>();
    const sides = new Set<MarkdownView>();
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (!(view instanceof MarkdownView) || !view.file) continue;
      const isMap = this.isMindMapFile(view.file.path);
      const side = this.settings.markdownSideButton;
      if (side === "all" || (side === "mindmap" && isMap)) sides.add(view);
      if (!isMap) continue;
      live.add(view);
      if (this.mapButtons.has(view)) continue;
      // 切到脑图的按钮要在分屏按钮右边（和脑图视图「分屏 · 切到 Markdown · 阅读」一样）：后加的在左边，分屏按钮拿掉重加
      this.sideButtons.get(view)?.remove();
      this.sideButtons.delete(view);
      const el = view.addAction(MINDMAP_ICON, t("menu.openAsMindMap"), () => {
        if (view.file) void this.openAsMindMap(view.file, view.leaf);
      });
      el.addClass("mm-view-switch");
      this.mapButtons.set(view, el);
    }
    for (const [view, el] of this.mapButtons) {
      if (live.has(view)) continue;
      el.remove();
      this.mapButtons.delete(view);
    }
    // 分屏对照：默认只在脑图笔记上；设置里选「所有笔记」时普通笔记也有（想把它画成脑图对照着看）
    // 手机上不能分屏：不加
    for (const view of Platform.isPhone ? [] : sides) {
      if (this.sideButtons.has(view)) continue;
      const el = view.addAction("columns-2", t("command.openPreview"), () => {
        if (view.file) void this.openSideBySide(view.file, view.leaf);
      });
      el.addClass("mm-md-side-action");
      this.sideButtons.set(view, el);
    }
    for (const [view, el] of this.sideButtons) {
      if (sides.has(view)) continue;
      el.remove();
      this.sideButtons.delete(view);
    }
    this.updateSplitSyncButtons();
  }

  /**
   * 分屏联动（设置里打开）：同一文件的脑图和 Markdown 同时显示时，Markdown 里的光标换了行，
   * 脑图选中对应节点。光标移动没有公开事件，用 document 的 selectionchange（CodeMirror 会同步 DOM 选区），
   * 只认有焦点的编辑器 —— 脑图那边带过来的光标不会再弹回去
   */
  /** 分屏联动最近一次对上的「文件 + 行」：两边互相带的时候靠它别来回弹 */
  private lastFollowKey = "";

  private registerSplitSync(): void {
    // 工具栏的分屏联动按钮：布局变了（开关分屏、换标签页、换文件）就看一下要不要显示
    const refresh = () => window.setTimeout(() => this.updateSplitSyncButtons(), 0);
    this.registerEvent(this.app.workspace.on("layout-change", refresh));
    this.registerEvent(this.app.workspace.on("active-leaf-change", refresh));
    this.registerEvent(this.app.workspace.on("file-open", refresh));
    this.app.workspace.onLayoutReady(refresh);
    let timer: number | null = null;
    const onSelectionChange = (ev: Event) => {
      if (!this.settings.syncSplit) return;
      // 找这个窗口里光标所在的编辑器：不用 activeLeaf，独立窗口里的编辑器不一定是它
      const doc = ev.target as Document;
      const view = this.app.workspace
        .getLeavesOfType("markdown")
        .map((l) => l.view)
        .find((v): v is MarkdownView => v instanceof MarkdownView && v.containerEl.doc === doc && v.editor.hasFocus());
      const file = view?.file;
      if (!view || !file || !view.editor.hasFocus()) return;
      const maps = this.visibleMapsOf(file.path);
      if (!maps.length) return;
      if (timer !== null) window.clearTimeout(timer);
      // 比 editor-change 的 150ms 晚一点：打字换行时等脑图先跟上新内容
      timer = window.setTimeout(() => {
        timer = null;
        if (!view.editor.hasFocus()) return;
        const line = view.editor.getCursor().line;
        const key = `${file.path}\u0001${line}`;
        if (key === this.lastFollowKey) return;
        this.lastFollowKey = key;
        const text = view.editor.getValue();
        for (const m of this.visibleMapsOf(file.path)) m.followLine(text, line);
      }, 200);
    };
    // 阅读模式没有光标：点到哪一段（列表项）就让脑图选中哪个节点
    const onPreviewClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target?.closest?.(".markdown-reading-view")) return;
      const view = this.app.workspace
        .getLeavesOfType("markdown")
        .map((l) => l.view)
        .find((v): v is MarkdownView => v instanceof MarkdownView && v.getMode() === "preview" && v.containerEl.contains(target));
      const file = view?.file;
      if (!view || !file) return;
      const line = previewLineAt(view, target);
      if (line === null) return;
      // 记下点的位置：切到脑图时选中这里（不开分屏联动也记）
      this.previewPick.set(view, { el: target, line, path: file.path, time: performance.now() });
      if (!this.settings.syncSplit) return;
      const maps = this.visibleMapsOf(file.path);
      if (!maps.length) return;
      this.lastFollowKey = `${file.path}\u0001${line}`;
      const text = view.editor.getValue();
      for (const m of maps) m.followLine(text, line);
    };
    // 每个窗口有自己的 document：主窗口之外，独立窗口打开时也要挂上
    const watched = new WeakSet<Document>();
    const watch = (doc: Document) => {
      if (watched.has(doc)) return;
      watched.add(doc);
      this.registerDomEvent(doc, "selectionchange", onSelectionChange);
      this.registerDomEvent(doc, "click", onPreviewClick);
    };
    watch(document);
    this.registerEvent(this.app.workspace.on("window-open", (win) => watch(win.doc)));
    this.app.workspace.onLayoutReady(() => this.allDocs().forEach(watch));
    this.register(() => {
      if (timer !== null) window.clearTimeout(timer);
    });
  }

  /**
   * 跟随当前笔记（设置里打开）：编辑器里换了一篇 Markdown 笔记，旁边正显示着的脑图也换成它。
   * 只动一个脑图标签页（最近用过的那个），钉住的不动；那篇已经有脑图在显示就不用换
   */
  /**
   * 设置「链接的笔记已经开着时直接跳到那里」也管 Markdown 里点的链接（zhiqiang 反馈）：Markdown 跳脑图、Markdown 跳 Markdown，
   * 块链接、标题链接都一样。Obsidian 点内部链接走 workspace.openLinkText，不新开（没按 ⌘ 等）时先看链到的笔记是不是已经开着
   */
  private registerReuseOpenLinks(): void {
    const ws = this.app.workspace;
    // eslint-disable-next-line @typescript-eslint/unbound-method -- 原方法要原样存着、卸载时放回去，调用时用 call 带上 this
    const orig = ws.openLinkText;
    const reveal = (linktext: string, sourcePath: string) => this.revealInOpenLeaf(linktext, sourcePath);
    const on = () => this.settings.linkReuseOpen;
    ws.openLinkText = function (this: Workspace, linktext, sourcePath, newLeaf, openViewState) {
      if (!newLeaf && on() && reveal(linktext, sourcePath)) return Promise.resolve();
      return orig.call(this, linktext, sourcePath, newLeaf, openViewState);
    };
    this.register(() => {
      ws.openLinkText = orig;
    });
  }

  private registerFollowActive(): void {
    /** 换一次；换了返回 true（等切换完成） */
    const followOnce = async (): Promise<boolean> => {
      const view = this.app.workspace.getActiveViewOfType(MarkdownView);
      const file = view?.file;
      if (!view || !file || file.extension !== "md") return false;
      const maps = this.app.workspace
        .getLeavesOfType(VIEW_TYPE_MINDMAP)
        .filter((l) => l !== view.leaf && l.view instanceof MindMapView && l.view.containerEl.isShown())
        .map((l) => ({
          leaf: l,
          // 在哪个窗口（主窗口或单独打开的窗口）：同一个窗口里的优先跟（#56）
          win: l.view.containerEl.win,
          file: (l.view as MindMapView).file?.path ?? null,
          pinned: !!(l as WorkspaceLeaf & { pinned?: boolean }).pinned,
          activeTime: (l as unknown as { activeTime?: number }).activeTime ?? 0,
          // 每个标签页单独开关（#56），没设过的按设置里的默认
          follow: (l.view as MindMapView).followsActive(),
        }));
      // 一张跟随的都没有：不用找
      if (!maps.some((m) => m.follow)) return false;
      const target = pickFollowTarget(maps, view.containerEl.win, file.path)?.leaf;
      if (!target) return false;
      const mapView = target.view as MindMapView;
      mapView.rememberViewportNow();
      // 带上这个标签页的跟随和浮动工具栏开关：换笔记时别丢
      await target.setViewState({ type: VIEW_TYPE_MINDMAP, state: withTabState({ file: file.path }, mapView), active: false });
      // 阅读模式没有光标：点的那一下脑图还没换过来，没跟上，换好后停在上次选中的节点。刚点过就补跟一次（#65）。
      // 编辑模式的光标过一会儿会再看一次，不用补
      const pick = this.previewPick.get(view);
      if (this.settings.syncSplit && view.getMode() === "preview" && view.file === file && pick?.path === file.path && performance.now() - pick.time < 2000) {
        this.lastFollowKey = `${file.path}\u0001${pick.line}`;
        const text = view.editor.getValue();
        for (const m of this.visibleMapsOf(file.path)) m.followLine(text, pick.line);
      }
      return true;
    };
    // 一次只换一个：上一次还没换完（库外文件读得慢）又来一次时，Obsidian 可能把后一次丢掉，脑图停在上一篇，
    // 和左边的笔记对不上（#30）。换完再对一遍，还不一致就接着换（最多几次，防止来回抖）
    let running = false;
    let again = false;
    const follow = async () => {
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        for (let i = 0; i < 4; i++) {
          again = false;
          const switched = await followOnce();
          if (!switched && !again) break;
        }
      } catch (e) {
        console.error("gogoga-mindmap: follow active note failed", e);
      } finally {
        running = false;
      }
    };
    this.registerEvent(this.app.workspace.on("file-open", () => void follow()));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => void follow()));
  }

  /** Markdown 跟着脑图折叠：每个 Markdown 视图上次跟着脑图折起来的节点（路径）。按它算增减，用户自己折的不碰 */
  private appliedFolds = new WeakMap<MarkdownView, { mode: string; paths: Set<string> }>();

  private registerFoldFollow(): void {
    let timer: number | null = null;
    // 脑图改了折叠要等文件写回、Markdown 视图更新；打开 Markdown、切换编辑 / 阅读模式时 layout-change 会来
    const soon = () => {
      if (!this.settings.foldFollow) return;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        this.syncFolds();
      }, 300);
    };
    this.registerEvent(this.app.workspace.on("layout-change", soon));
    this.registerEvent(
      this.app.vault.on("modify", (f) => {
        if (f instanceof TFile && this.app.workspace.getLeavesOfType("markdown").some((l) => (l.view as MarkdownView).file?.path === f.path)) soon();
      }),
    );
    this.register(() => {
      if (timer !== null) window.clearTimeout(timer);
    });
  }

  /**
   * 把文件里的 %%fold%% 应用到打开着的同一篇 Markdown（编辑器和阅读视图都有 getFoldInfo / applyFoldInfo，
   * Obsidian 记折叠状态用的就是它们，没有公开 API，取不到就跳过）。只增减跟着脑图走的那些节点的折叠
   */
  syncFolds(): void {
    if (!this.settings.foldFollow) return;
    type FoldInfo = { folds: { from: number; to: number }[]; lines: number };
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (!(view instanceof MarkdownView) || !view.file) continue;
      if (!this.isMindMapFile(view.file.path) && !this.visibleMapsOf(view.file.path).length) continue;
      const mode = view.currentMode as unknown as { getFoldInfo?: () => FoldInfo | null; applyFoldInfo?: (info: FoldInfo) => void };
      if (typeof mode?.getFoldInfo !== "function" || typeof mode.applyFoldInfo !== "function") continue;
      const plan = foldPlan(view.editor.getValue(), this.rootRule());
      const now = new Set(plan.paths);
      const prev = this.appliedFolds.get(view);
      const modeName = `${view.file.path}\u0001${view.getMode()}`;
      // 换了笔记或模式（编辑 ⇄ 阅读的折叠状态各管各的），当成第一次
      const before = prev && prev.mode === modeName ? prev.paths : new Set<string>();
      if (prev && prev.mode === modeName && before.size === now.size && [...now].every((p) => before.has(p))) continue;
      this.appliedFolds.set(view, { mode: modeName, paths: now });
      const unfold = new Set([...before].filter((p) => !now.has(p)).map((p) => plan.lineOf.get(p)).filter((l): l is number => l !== undefined));
      const add = plan.folds.filter((f) => !before.has(plan.paths[plan.folds.indexOf(f)]));
      const cur = mode.getFoldInfo()?.folds ?? [];
      const kept = cur.filter((f) => !unfold.has(f.from) && !add.some((a) => a.from === f.from));
      const folds = [...kept, ...add].sort((a, b) => a.from - b.from);
      const keep = this.keepScroll(view);
      mode.applyFoldInfo({ folds, lines: view.editor.lineCount() });
      keep();
    }
  }

  /**
   * 重新套一遍折叠（applyFoldInfo）后 Obsidian 会把滚动位置算歪：长笔记里前面折着很多段时，
   * 在脑图里展开一个分支，旁边 Markdown 一下子跳到几十行开外。套之前记下顶端是哪一行、离顶端多远，
   * 套完把同一行放回原处（编辑器按 CodeMirror 的行块高度算，阅读视图按行号）
   */
  private keepScroll(view: MarkdownView): () => void {
    type Block = { from: number; top: number };
    type CM = { scrollDOM: HTMLElement; lineBlockAtHeight(h: number): Block; lineBlockAt(pos: number): Block; state: { doc: { length: number } } };
    if (view.getMode() === "preview") {
      const line = view.previewMode.getScroll();
      return () => view.previewMode.applyScroll(line);
    }
    const cm = (view.editor as unknown as { cm?: CM }).cm;
    if (!cm) return () => {};
    const top = cm.scrollDOM.scrollTop;
    const block = cm.lineBlockAtHeight(top);
    const offset = top - block.top;
    return () => {
      if (block.from > cm.state.doc.length) return;
      cm.scrollDOM.scrollTop = cm.lineBlockAt(block.from).top + offset;
    };
  }

  /** 正在显示（不是藏在别的标签页后面）的同一文件的脑图 */
  /** 设置里的分屏联动开关（工具栏按钮也改它）：存下来，所有脑图的按钮跟着变 */
  async setSyncSplit(on: boolean): Promise<void> {
    this.settings.syncSplit = on;
    await this.saveSettings();
    this.updateSplitSyncButtons();
  }

  /** 每个脑图看一下同一篇的 Markdown 有没有显示着，有才在工具栏显示分屏联动按钮 */
  updateSplitSyncButtons(): void {
    const shownMd = new Set(
      this.app.workspace
        .getLeavesOfType("markdown")
        .map((l) => l.view)
        .filter((v): v is MarkdownView => v instanceof MarkdownView && !!v.file && v.containerEl.isShown())
        .map((v) => v.file!.path),
    );
    for (const l of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP)) {
      const v = l.view;
      if (v instanceof MindMapView) v.updateSplitSync(!!v.file && shownMd.has(v.file.path));
    }
    // Markdown 这边的分屏按钮：旁边已经显示着同一篇的脑图就藏起来（和脑图视图那边一样）
    for (const [view, el] of this.sideButtons) {
      const path = view.file?.path;
      el.toggle(!path || !this.visibleMapsOf(path).length);
    }
  }

  private visibleMapsOf(path: string): MindMapView[] {
    return this.app.workspace
      .getLeavesOfType(VIEW_TYPE_MINDMAP)
      .map((l) => l.view)
      .filter((v): v is MindMapView => v instanceof MindMapView && v.file?.path === path && v.containerEl.isShown());
  }

  /** 分屏联动的另一半：脑图里选中了节点，旁边显示着的同一文件的 Markdown 滚到那一行，不抢焦点 */
  syncMarkdownToMap(from: MindMapView): void {
    if (!this.settings.syncSplit || !from.file) return;
    const path = from.getSelectedPath();
    if (path === null) return;
    // 脑图里刚改过（移动节点之类）还没写盘：Markdown 那边还是旧内容，按旧内容定位会跳到错的行（#30）。
    // 先写盘，等旁边的 Markdown 换成新内容（最多一秒）再定位
    const file = from.file;
    const stale = this.app.workspace
      .getLeavesOfType("markdown")
      .some((l) => l.view instanceof MarkdownView && l.view.file === file && l.view.containerEl.isShown() && l.view.editor.getValue() !== from.getViewData());
    if (stale && from.hasUnsavedChanges()) {
      void (async () => {
        await from.save();
        const win = from.containerEl.win;
        const started = win.performance.now();
        const ready = () =>
          this.app.workspace
            .getLeavesOfType("markdown")
            .every((l) => !(l.view instanceof MarkdownView) || l.view.file !== file || l.view.editor.getValue() === from.getViewData());
        while (!ready() && win.performance.now() - started < 1000) await new Promise((r) => win.setTimeout(r, 30));
        if (from.file === file && from.getSelectedPath() === path) this.revealSelectedInMarkdown(from, path);
      })();
      return;
    }
    this.revealSelectedInMarkdown(from, path);
  }

  private revealSelectedInMarkdown(from: MindMapView, path: string): void {
    if (!from.file) return;
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (!(view instanceof MarkdownView) || view.file?.path !== from.file.path || !view.containerEl.isShown()) continue;
      if (view.getMode() === "preview") {
        const line = lineOfPath(view.editor.getValue(), path, this.rootRule());
        if (line === null) continue;
        this.lastFollowKey = `${from.file.path}\u0001${line}`;
        this.revealPreviewLine(view, line);
        continue;
      }
      // 用户正在那边打字：光标是他的，不去动。各窗口各记各的焦点：Markdown 开在别的窗口时，
      // 它的编辑器一直显示「有焦点」，可人正在这边点脑图，不算在打字
      if (view.editor.hasFocus() && view.containerEl.doc === from.containerEl.doc) continue;
      const editor = view.editor;
      const line = lineOfPath(editor.getValue(), path, this.rootRule());
      if (line === null) continue;
      // 记成已跟随过的那一行：别的窗口里的编辑器还带着焦点，这次移光标引起的 selectionchange 不再弹回脑图
      this.lastFollowKey = `${from.file.path}\u0001${line}`;
      editor.setCursor({ line, ch: editor.getLine(line).length });
      // 只滚编辑器自己：scrollIntoView 会连外层容器一起滚（#29）
      scrollEditorLineToCenter((editor as unknown as { cm: EditorView }).cm, line);
      this.flashLine(view, line);
    }
  }

  /**
   * 阅读模式：滚到那一行并闪一下。阅读视图是按段懒渲染的，先用 applyScroll 让那一段画出来，
   * 等它渲染好再找到元素居中（列表项找到那一项，其余是整段）
   */
  private revealPreviewLine(view: MarkdownView, line: number, opts: { flash?: boolean; onlyIfHidden?: boolean; restoring?: number } = {}): void {
    const win = view.containerEl.win;
    // onlyIfHidden：刚恢复了原来的滚动位置，那一行已经在眼前就什么都不做（等那一段渲染出来再判断，最多约 0.3 秒）。
    // restoring：交给 Obsidian 恢复的滚动位置。它要等内容排好才滚（刚打开时还在最顶上），先等它滚到再判断，
    // 否则在最顶上就判断「看得到」不滚、随后被它滚走；或者先滚过去、又被它拉回原处（机器慢时，测试在虚拟机里抓到的）
    if (opts.onlyIfHidden) {
      const t0 = win.performance.now();
      let settled = opts.restoring === undefined ? t0 : null;
      const wait = () => {
        const now = win.performance.now();
        if (settled === null) {
          if (Math.abs(view.previewMode.getScroll() - opts.restoring!) > 1 && now - t0 < 1500) {
            win.setTimeout(wait, 16);
            return;
          }
          settled = now;
        }
        const hit = previewElAtLine(view, line);
        if (!hit?.ready && now - settled < 300) {
          win.setTimeout(wait, 16);
          return;
        }
        const scroller = hit?.ready ? scrollParentWithin(hit.el, view.containerEl) : null;
        if (hit?.ready && scroller) {
          const s = scroller.getBoundingClientRect();
          const r = hit.el.getBoundingClientRect();
          if (r.bottom > s.top && r.top < s.bottom) return;
        }
        this.revealPreviewLine(view, line, { flash: opts.flash });
      };
      win.setTimeout(wait, 16);
      return;
    }
    unfoldPreviewLine(view, line);
    view.previewMode.applyScroll(line);
    const started = win.performance.now();
    const tick = () => {
      const hit = previewElAtLine(view, line);
      // 用 setTimeout 不用 requestAnimationFrame：Markdown 在被挡住的独立窗口里时动画帧不触发
      // 那一段还没渲染出来（机器忙时 applyScroll 之后要等几帧）：接着等，最多约一秒；等不到渲染好也先滚过去
      if (!hit?.ready && win.performance.now() - started < 1000) {
        win.setTimeout(tick, 16);
        return;
      }
      if (!hit) return;
      const el = hit.el;
      // 只滚阅读视图自己：el.scrollIntoView 会连外层容器一起滚（#29）
      // 阅读视图真正在滚的是里面的 .markdown-preview-view，不是 previewMode.containerEl：从元素往外找
      const scroller = scrollParentWithin(el, view.containerEl);
      if (!scroller) return;
      scrollWithin(scroller, el, "center");
      // 滚过去之后，上面的段落才陆续渲染、高度变了，目标会被挤出画面：半秒内被挤出去就再居中（元素被重画了就重新找）
      const settleFrom = win.performance.now();
      const recheck = () => {
        if (win.performance.now() - settleFrom > 600) return;
        const cur = el.isConnected ? el : previewElAtLine(view, line)?.el;
        if (cur) {
          const s = scroller.getBoundingClientRect();
          const r = cur.getBoundingClientRect();
          if (r.top < s.top || r.bottom > s.bottom) scrollWithin(scroller, cur, "center");
        }
        win.setTimeout(recheck, 16);
      };
      win.setTimeout(recheck, 16);
      if (opts.flash === false || !el.animate) return;
      flashEl(el);
    };
    win.requestAnimationFrame(tick);
  }

  /**
   * 联动跳到的那一行底色闪一下。直接对行元素放 Web Animation：不碰 CodeMirror 的装饰，
   * 它重设 class 也不影响；滚动后那一行要等 CodeMirror 画出来，所以晚两帧再找
   */
  private flashLine(view: MarkdownView, line: number): void {
    type CM = { state: { doc: { lines: number; line(n: number): { from: number } } }; domAtPos(pos: number): { node: Node } };
    const cm = (view.editor as unknown as { cm?: CM }).cm;
    if (!cm || line + 1 > cm.state.doc.lines) return;
    const pos = cm.state.doc.line(line + 1).from;
    // 用编辑器所在窗口的：Markdown 开在独立窗口里时，主窗口在后台，它的动画帧会被节流
    const win = view.containerEl.win;
    win.requestAnimationFrame(() =>
      win.requestAnimationFrame(() => {
        const node = cm.domAtPos(pos).node;
        const el = (node.instanceOf(HTMLElement) ? node : node.parentElement)?.closest<HTMLElement>(".cm-line");
        if (!el?.animate) return;
        flashEl(el);
      }),
    );
  }

  /** Markdown 编辑器打字时，同一文件的脑图视图随之更新（分屏预览靠它做到实时） */
  private registerEditorSync(): void {
    const timers = new Map<string, number>();
    this.registerEvent(
      this.app.workspace.on("editor-change", (editor, info) => {
        // 只认真正的 Markdown 标签页。脑图自己的备注编辑器也是 Obsidian 的内嵌编辑器，宿主的 file 就是这篇脑图：
        // 不挡的话备注框里的文字会被当成整篇笔记的新内容（删空备注后马上点别处，整张图被清空）
        if (!(info instanceof MarkdownView) || info.editor !== editor) return;
        const path = info.file?.path;
        if (!path) return;
        const mapsOf = () =>
          this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP).map((l) => l.view).filter((v): v is MindMapView => v instanceof MindMapView && v.file?.path === path);
        if (!mapsOf().length) return;
        window.clearTimeout(timers.get(path));
        timers.set(
          path,
          window.setTimeout(() => {
            timers.delete(path);
            // 等的这 150ms 里编辑器、脑图都可能换了文件（跟随当前笔记、在库内外笔记间来回切）：
            // 编辑器已经不是这篇就不推；脑图按现在显示的文件重新找，不用当初记下的（#30：库内笔记被库外笔记的内容覆盖）
            if (info.file?.path !== path || !info.containerEl.isConnected) return;
            const text = editor.getValue();
            for (const v of mapsOf()) v.syncFromEditor(text, path, editor);
          }, 150),
        );
      }),
    );
    this.register(() => timers.forEach((id) => window.clearTimeout(id)));
  }

  /**
   * 分屏对照：当前显示的这一边不动，另一种（脑图 ↔ Markdown）开在对面，都不写 frontmatter。
   * 已经分好屏（左右、上下）的：开在旁边那个分屏里（另一边已经开着就切过去），不再多分一屏（群里反馈）；
   * 还没分屏的：新分一屏，脑图在哪边按设置「分屏对照时脑图在」。
   * 没给 leaf、或 leaf 显示的不是这篇：先在当前标签页打开 Markdown
   */
  async openSideBySide(file: TFile, leaf?: WorkspaceLeaf): Promise<void> {
    // 手机上只有一组标签页，分出去的那边成了看不见的新标签、焦点又切回来：看着没反应，还越点标签越多
    if (Platform.isPhone) {
      new Notice(t("notice.noSplitOnPhone"));
      return;
    }
    const target = leaf ?? this.app.workspace.getLeaf(false);
    const shows = (l: WorkspaceLeaf, type: string) => l.view.getViewType() === type && (l.view as { file?: TFile }).file?.path === file.path;
    if (!shows(target, VIEW_TYPE_MINDMAP) && !shows(target, "markdown")) await this.openAsMarkdown(file, target);
    const want = shows(target, VIEW_TYPE_MINDMAP) ? "markdown" : VIEW_TYPE_MINDMAP;
    const restore = () => this.app.workspace.setActiveLeaf(target, { focus: true });
    // 另一边已经开在别的分屏里：切过去就行
    const other: WorkspaceLeaf[] = [];
    this.app.workspace.iterateAllLeaves((l) => {
      if (l.parent !== target.parent && shows(l, want)) other.push(l);
    });
    if (other.length) {
      await this.app.workspace.revealLeaf(other.find((l) => l.view.containerEl.isShown()) ?? other[0]);
      restore();
      return;
    }
    const pane = this.neighborPane(target);
    let side: WorkspaceLeaf;
    if (pane) side = this.app.workspace.createLeafInParent(pane, (pane as unknown as { children: unknown[] }).children.length);
    else {
      const mapLeft = this.settings.splitMapSide === "left";
      side = this.app.workspace.createLeafBySplit(target, "vertical", want === VIEW_TYPE_MINDMAP ? mapLeft : !mapLeft);
    }
    if (want === VIEW_TYPE_MINDMAP) await side.setViewState({ type: VIEW_TYPE_MINDMAP, state: { file: file.path }, active: false });
    else await this.openAsMarkdown(file, side);
    await this.app.workspace.revealLeaf(side);
    // 新开的会抢走焦点；对照是给人看的，焦点留在原来那一边
    restore();
  }

  /**
   * 旁边那个分屏（一组标签页）：和 leaf 所在的这组挨着的那组，先找后面（右、下）的，没有再找前面的。
   * 只在主区域、单独窗口里找，侧边栏不算；没分屏就是 null
   */
  private neighborPane(leaf: WorkspaceLeaf): WorkspaceTabs | null {
    type Node = { parent?: Node; children?: Node[] };
    const tabs = leaf.parent as unknown as Node;
    const root = leaf.getRoot();
    const ws = this.app.workspace;
    if (root === ws.leftSplit || root === ws.rightSplit) return null;
    const leafOf = (n: Node, last: boolean): Node | null => {
      if (n instanceof WorkspaceTabs) return n;
      const kids = n.children ?? [];
      for (const k of last ? [...kids].reverse() : kids) {
        const hit = leafOf(k, last);
        if (hit) return hit;
      }
      return null;
    };
    // 从这组往上找：哪一层有兄弟，就取挨着的那个兄弟里离得最近的一组
    let cur: Node = tabs;
    while (cur.parent) {
      const kids = cur.parent.children ?? [];
      const i = kids.indexOf(cur);
      const next = kids[i + 1] ? leafOf(kids[i + 1], false) : null;
      const prev = !next && i > 0 ? leafOf(kids[i - 1], true) : null;
      if (next || prev) return (next ?? prev) as unknown as WorkspaceTabs;
      cur = cur.parent;
    }
    return null;
  }

  /** 分屏对照的另一边：和 leaf 不在同一组、正显示着同一篇的另一种视图 */
  private sidePartner(leaf: WorkspaceLeaf): WorkspaceLeaf | null {
    const file = (leaf.view as { file?: TFile }).file;
    const type = leaf.view.getViewType();
    if (!file || (type !== "markdown" && type !== VIEW_TYPE_MINDMAP)) return null;
    const want = type === "markdown" ? VIEW_TYPE_MINDMAP : "markdown";
    let hit: WorkspaceLeaf | null = null;
    this.app.workspace.iterateAllLeaves((l) => {
      if (!hit && l.parent !== leaf.parent && l.view.getViewType() === want && (l.view as { file?: TFile }).file?.path === file.path && l.view.containerEl.isShown()) hit = l;
    });
    return hit;
  }

  /** 分屏对照时左右（上下）互换：两边的脑图和 Markdown 对调，焦点跟着原来那种视图走（群里反馈） */
  async swapSides(leaf: WorkspaceLeaf): Promise<boolean> {
    const partner = this.sidePartner(leaf);
    const file = (leaf.view as { file?: TFile }).file;
    if (!partner || !file) return false;
    const mapLeaf = leaf.view instanceof MindMapView ? leaf : partner;
    const mdLeaf = mapLeaf === leaf ? partner : leaf;
    const focusMap = mapLeaf === leaf;
    const mapTabState = mapLeaf.view instanceof MindMapView ? withTabState({ file: file.path }, mapLeaf.view) : { file: file.path };
    if (mapLeaf.view instanceof MindMapView) {
      mapLeaf.view.rememberViewportNow();
      await mapLeaf.view.save();
    }
    if (mdLeaf.view instanceof MarkdownView) await mdLeaf.view.save();
    const mdState = mdLeaf.getViewState();
    await mdLeaf.setViewState({ type: VIEW_TYPE_MINDMAP, state: mapTabState, active: false });
    this.markdownOverride.add(file.path);
    try {
      await mapLeaf.setViewState({ ...mdState, active: false });
    } finally {
      this.markdownOverride.delete(file.path);
    }
    this.app.workspace.setActiveLeaf(focusMap ? mdLeaf : mapLeaf, { focus: true });
    this.updateSplitSyncButtons();
    return true;
  }

  async openAsMindMap(file: TFile, leaf: WorkspaceLeaf, remember = this.settings.rememberView): Promise<void> {
    const icon = this.settings.listIcon;
    const needsIcon = !!icon && !this.app.metadataCache.getCache(file.path)?.frontmatter?.[ICON_KEY];
    // Enhancing Mindmap 的文件不写属性：写了 mindmap: true 以后两个插件都要抢着打开它
    if (remember && !this.isEnhancingFile(file.path) && (!this.isMindMapFile(file.path) || needsIcon)) {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        fm[FRONTMATTER_KEY] = true;
        if (needsIcon) fm[ICON_KEY] = icon;
      });
    }
    // 从 Markdown 切过来：选中眼前那一行所在的节点（中心主题那行不算，回到上次的位置更有用）。
    // 编辑模式看光标，光标被滚出画面了就看画面中间那一行；阅读模式没有光标，看画面中间那一行
    const from = leaf.view;
    let path: string | null = null;
    if (from instanceof MarkdownView && from.file === file) {
      const mode = from.getMode();
      this.mdSpot.set(file.path, { mode, scroll: from.currentMode.getScroll(), cursor: mode === "source" ? from.editor.getCursor() : this.mdSpot.get(file.path)?.cursor ?? null });
      const line = mode === "preview" ? previewFocusLine(from, this.previewPick.get(from)?.path === file.path ? this.previewPick.get(from) : undefined) : sourceFocusLine(from);
      path = line === null ? null : pathAtLine(from.editor.getValue(), line, this.rootRule());
      if (path === "") path = null;
    }
    await leaf.setViewState({ type: VIEW_TYPE_MINDMAP, state: { file: file.path }, active: true });
    if (path !== null && leaf.view instanceof MindMapView) leaf.view.revealPath(path, true, false);
  }

  /** 把 toggleTableMarkerAt 算好的那一行写回编辑器（一次改动，⌘Z 能撤销） */
  private applyTableMarker(editor: Editor, hit: { line: number; text: string; on: boolean }): void {
    const old = editor.getLine(hit.line);
    editor.replaceRange(hit.text, { line: hit.line, ch: 0 }, { line: hit.line, ch: old.length });
    new Notice(t(hit.on ? "notice.tableInNodeMd" : "notice.tableToNoteMd"));
  }

  /** Markdown 里光标所在的行 → 脑图里对应的节点：旁边开着这篇的脑图就在那边选中、居中；没开就把这个标签页切成脑图（切过去时本来就按光标选中） */
  async revealInMindMap(view: MarkdownView): Promise<void> {
    const file = view.file;
    if (!file) return;
    const side = this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP).find((l) => l !== view.leaf && l.view instanceof MindMapView && l.view.file === file);
    if (!side) {
      await this.openAsMindMap(file, view.leaf, false);
      return;
    }
    const line = view.getMode() === "preview" ? previewFocusLine(view, this.previewPick.get(view)?.path === file.path ? this.previewPick.get(view) : undefined) : view.editor.getCursor().line;
    const path = line === null ? null : pathAtLine(view.editor.getValue(), line, this.rootRule());
    if (path === null) return;
    await this.app.workspace.revealLeaf(side);
    (side.view as MindMapView).revealPath(path, true);
  }

  // ---------- 间隔复习 ----------

  /** 复习服务要在注册脑图视图之前建好：Obsidian 注册视图时就会恢复开着的脑图，它们一打开就要用 */
  private createReviewService(): void {
    this.review = new ReviewService({
      app: this.app,
      dir: this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`,
      prefs: () => this.settings.review,
      rootRule: () => this.rootRule(),
      style: () => ({ maxHeadingLevel: this.settings.headingsOnly ? maxHeading() : this.settings.maxHeadingLevel, indent: indentString(this.settings.indent) }),
    });
  }

  private setupReview(): void {
    this.registerView(
      VIEW_TYPE_REVIEW,
      (leaf) =>
        new ReviewView(leaf, {
          service: this.review,
          settings: () => this.settings,
          openNode: (file, rv, path) => this.openReviewNode(file, rv, path),
          openSettings: () => this.openOwnSettings(),
        }),
    );
    this.addRibbonIcon("layers", t("command.openReview"), () => void this.openReview());
    this.addCommand({ id: "open-review", name: t("command.openReview"), callback: () => void this.openReview() });
    this.addCommand({
      id: "add-map-to-review",
      name: t("command.reviewAdd"),
      checkCallback: (checking) => {
        const file = this.reviewTarget();
        if (!file || this.review.isDeck(file.path)) return false;
        if (!checking) void this.setReviewFor(file, true);
        return true;
      },
    });
    this.addCommand({
      id: "remove-map-from-review",
      name: t("command.reviewRemove"),
      checkCallback: (checking) => {
        const file = this.reviewTarget();
        if (!file || !this.review.isDeck(file.path)) return false;
        if (!checking) void this.setReviewFor(file, false);
        return true;
      },
    });
    this.addCommand({
      id: "review-map",
      name: t("command.reviewMap"),
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || !this.review.isDeck(file.path)) return false;
        if (!checking) void this.openReview({ file, branch: null });
        return true;
      },
    });
    // 状态栏：全库今天要复习多少，点了打开复习
    const status = this.addStatusBarItem();
    status.addClass("mm-review-status", "mod-clickable");
    status.addEventListener("click", () => void this.openReview());
    this.reviewStatus = status;
    this.register(this.review.onChange(() => this.updateReviewStatusSoon()));
    // 笔记改了（加入、移出复习，改了题）：缓存作废、数字重算
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        const fm: unknown = this.app.metadataCache.getFileCache(file)?.frontmatter?.[REVIEW_KEY];
        if (fm === undefined && !this.reviewKnown.has(file.path)) return;
        if (fm === undefined) this.reviewKnown.delete(file.path);
        else this.reviewKnown.add(file.path);
        this.review.forget(file.path);
        this.review.changed();
      }),
    );
    this.registerEvent(this.app.vault.on("rename", (f, old) => void this.review.renamed(old, f.path)));
    this.registerEvent(this.app.vault.on("rename", (f, old) => void this.sizeDB.rename(old, f.path)));
    this.registerEvent(this.app.vault.on("delete", (f) => this.review.forget(f.path)));
    // 学习中的卡到点、换天：每分钟重算一次
    this.registerInterval(window.setInterval(() => this.review.changed(), 60_000));
    this.app.workspace.onLayoutReady(() => {
      for (const f of this.review.deckFiles()) this.reviewKnown.add(f.path);
      void this.review.loadIndex();
      this.updateReviewStatusSoon();
    });
  }

  private reviewKnown = new Set<string>();

  /** 命令作用的脑图：当前开着的笔记，是脑图（脑图视图里，或 frontmatter 标了 mindmap）才算 */
  private reviewTarget(): TFile | null {
    const view = this.app.workspace.getActiveViewOfType(MindMapView);
    if (view?.file) return view.file;
    const file = this.app.workspace.getActiveFile();
    return file && file.extension === "md" && this.isMindMapFile(file.path) ? file : null;
  }

  /** 整张图加入 / 移出复习：脑图开着就走画布（能撤销），没开就直接改笔记 */
  async setReviewFor(file: TFile, on: boolean): Promise<void> {
    const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP).find((l) => l.view instanceof MindMapView && l.view.file === file);
    if (leaf && leaf.view instanceof MindMapView && leaf.view.setWholeReview(on)) {
      new Notice(t(on ? "notice.reviewAdded" : "notice.reviewRemoved", { name: file.basename }));
      return;
    }
    await this.review.setFileReview(file, on);
    new Notice(t(on ? "notice.reviewAdded" : "notice.reviewRemoved", { name: file.basename }));
  }

  private updateReviewStatusSoon(): void {
    window.clearTimeout(this.reviewTimer);
    this.reviewTimer = window.setTimeout(() => void this.updateReviewStatus(), 300);
  }

  private async updateReviewStatus(): Promise<void> {
    const el = this.reviewStatus;
    if (!el) return;
    if (!this.review.deckFiles().length) {
      el.hide();
      return;
    }
    const n = await this.review.totalDue();
    el.setText(t("review.statusbar", { n }));
    el.show();
  }

  /** 打开复习标签页：给了图就到这张图（或它的一个分支）的概览，否则到复习主页 */
  async openReview(target?: { file: TFile; branch: string | null }): Promise<void> {
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_REVIEW)[0];
    if (!leaf) {
      leaf = this.app.workspace.getLeaf("tab");
      await leaf.setViewState({ type: VIEW_TYPE_REVIEW, active: true });
    }
    await this.app.workspace.revealLeaf(leaf);
    const view = leaf.view;
    if (!(view instanceof ReviewView)) return;
    if (!target) return view.show({ kind: "home" });
    const title = target.branch ? `${target.file.basename} › ${await this.branchTitle(target.file, target.branch)}` : target.file.basename;
    await view.show({ kind: "overview", scope: { files: [target.file], branch: target.branch ?? undefined, title } });
  }

  private async branchTitle(file: TFile, path: string): Promise<string> {
    const parsed = await this.review.read(file);
    let n = parsed.doc.root;
    for (const i of path.split("/").filter(Boolean)) n = n.children[Number(i)] ?? n;
    return n.text.replace(/[*_=~`<>]/g, "").slice(0, 30);
  }

  /** 复习时按「编辑」：在脑图里打开这张图，选中这道题（已经开着就切过去） */
  private async openReviewNode(file: TFile, reviewId: string | undefined, path: string): Promise<void> {
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP).find((l) => l.view instanceof MindMapView && l.view.file === file);
    if (!leaf) {
      leaf = this.app.workspace.getLeaf("tab");
      await this.openAsMindMap(file, leaf, false);
    }
    await this.app.workspace.revealLeaf(leaf);
    this.app.workspace.setActiveLeaf(leaf, { focus: true });
    // 图刚打开时还没画好：等一会儿再定位
    for (let i = 0; i < 20; i++) {
      const v = leaf.view;
      if (v instanceof MindMapView && v.revealReview(reviewId, path)) return;
      await new Promise((r) => window.setTimeout(r, 100));
    }
  }

  /** 这道题（节点的 rv）有暂停的卡没有：右键「恢复这道题的复习」 */
  reviewSuspended(file: TFile, reviewId: string): boolean {
    const deckId = this.deckIdOfFile(file);
    const deck = deckId ? this.review.store.cached(deckId) : null;
    if (!deck) return false;
    return Object.entries(deck.cards).some(([id, r]) => id.startsWith(`${reviewId}:`) && r.susp);
  }

  async reviewUnsuspend(file: TFile, reviewId: string): Promise<void> {
    const deckId = this.deckIdOfFile(file);
    if (!deckId) return;
    const deck = await this.review.store.deck(deckId, file.path);
    for (const [id, r] of Object.entries(deck.cards)) if (id.startsWith(`${reviewId}:`)) delete r.susp;
    await this.review.store.save(deckId);
    this.review.changed();
  }

  private deckIdOfFile(file: TFile): string | null {
    const v: unknown = this.app.metadataCache.getFileCache(file)?.frontmatter?.[REVIEW_KEY];
    return typeof v === "string" && /^[a-z0-9]{4,32}$/i.test(v) ? v : null;
  }

  // ---------- 命令 ----------

  private registerCommands(): void {
    this.addCommand({
      id: "toggle-view",
      name: t("command.toggleView"),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(FileView);
        const leaf = view?.leaf;
        const file = view?.file;
        if (!leaf || !file || !view) return false;
        const type = view.getViewType();
        if (type !== "markdown" && type !== VIEW_TYPE_MINDMAP) return false;
        if (!checking) void (type === "markdown" ? this.openAsMindMap(file, leaf) : this.openAsMarkdown(file, leaf));
        return true;
      },
    });

    // 反过来定位（群友反馈：脑图能定位到 Markdown，Markdown 没法定位到脑图）：光标所在的行 → 脑图里对应的节点。
    // 旁边开着这篇的脑图就在那边选中，没开就把这个标签页切成脑图
    this.addCommand({
      id: "reveal-in-mindmap",
      name: t("command.revealInMindMap"),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (!view?.file || !this.isMindMapFile(view.file.path)) return false;
        if (!checking) void this.revealInMindMap(view);
        return true;
      },
    });
    // 在 Markdown 光标处插入脑图代码块（#54）：Obsidian 的「/」菜单列的就是命令，开着「斜杠命令」核心插件就能用 / 调出来
    this.addCommand({
      id: "insert-mindmap-block",
      name: t("command.insertMindmapBlock"),
      icon: MINDMAP_ICON,
      editorCallback: (editor) => {
        const cur = editor.getCursor();
        const line = editor.getLine(cur.line);
        const lang = this.settings.claimMindmapBlock ? "mindmap" : "gogoga-mindmap";
        const r = mindmapBlockInsert(line, cur.ch, lang, t("insert.blockRoot"));
        editor.replaceRange(r.text, { line: cur.line, ch: 0 }, { line: cur.line, ch: line.length });
        editor.setCursor({ line: cur.line + r.cursor.line, ch: r.cursor.ch });
      },
    });
    // Markdown 里把光标所在的表格设为 / 取消节点表格（给它所属的节点加减 %%table%%）
    this.addCommand({
      id: "toggle-node-table-in-markdown",
      name: t("command.toggleNodeTableMd"),
      editorCheckCallback: (checking, editor, info) => {
        const view = info instanceof MarkdownView ? info : null;
        if (!view?.file || !this.isMindMapFile(view.file.path)) return false;
        const hit = toggleTableMarkerAt(editor.getValue(), editor.getCursor().line, this.rootRule());
        if (!hit) return false;
        if (!checking) this.applyTableMarker(editor, hit);
        return true;
      },
    });
    // Markdown 里写脑图：Enter 是新节点、Shift+Enter 是 Obsidian 的换行（下一行成了备注），节点里的换行存成 <br>，
    // 以前只能手打。这个命令插一个 <br>（选中了文字就换掉），用户自己绑快捷键；不改 Obsidian 的 Shift+Enter（别的笔记也用它）
    this.addCommand({
      id: "insert-node-break",
      name: t("command.insertNodeBreak"),
      editorCheckCallback: (checking, editor, info) => {
        const view = info instanceof MarkdownView ? info : null;
        if (!view?.file || !this.isMindMapFile(view.file.path)) return false;
        if (!checking) editor.replaceSelection("<br>");
        return true;
      },
    });
    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor, info) => {
        const view = info instanceof MarkdownView ? info : null;
        if (!view?.file || !this.isMindMapFile(view.file.path)) return;
        menu.addItem((item) => item.setTitle(t("menu.revealInMindMap")).setIcon(MINDMAP_ICON).setSection("view").onClick(() => void this.revealInMindMap(view)));
        const hit = toggleTableMarkerAt(editor.getValue(), editor.getCursor().line, this.rootRule());
        if (hit) menu.addItem((item) => item.setTitle(t(hit.on ? "menu.tableInNodeMd" : "menu.tableToNoteMd")).setIcon("table").setSection("view").onClick(() => this.applyTableMarker(editor, hit)));
      }),
    );

    this.addCommand({
      id: "new-mindmap",
      name: t("command.newMindMap"),
      callback: () => void this.createMindMap(),
    });

    this.addRibbonIcon(MINDMAP_ICON, t("command.newMindMap"), () => void this.createMindMap());

    this.addCommand({
      id: "open-guide",
      name: t("command.openGuide"),
      callback: () => void this.openGuide(),
    });

    const exportCommand = (id: string, name: string, run: (view: MindMapView) => Promise<void>) =>
      this.addCommand({
        id,
        name,
        checkCallback: (checking) => {
          const view = this.app.workspace.getActiveViewOfType(MindMapView);
          if (!view) return false;
          if (!checking) void run(view);
          return true;
        },
      });
    this.addCommand({
      id: "swap-sides",
      name: t("command.swapSides"),
      checkCallback: (checking) => {
        const leaf = this.app.workspace.getActiveViewOfType(MarkdownView)?.leaf ?? this.app.workspace.getActiveViewOfType(MindMapView)?.leaf;
        if (!leaf || !this.sidePartner(leaf)) return false;
        if (!checking) void this.swapSides(leaf);
        return true;
      },
    });
    this.addCommand({
      id: "open-preview",
      name: t("command.openPreview"),
      checkCallback: (checking) => {
        // Markdown 和脑图视图里都能用：当前显示哪一边，另一边就开到右侧
        const view = this.app.workspace.getActiveViewOfType(MarkdownView) ?? this.app.workspace.getActiveViewOfType(MindMapView);
        const file = view?.file;
        if (!view || !file || file.extension !== "md" || Platform.isPhone) return false;
        if (!checking) void this.openSideBySide(file, view.leaf);
        return true;
      },
    });

    exportCommand("link-note", t("command.linkNote"), (v) => v.linkSelectedToNote());
    this.addCommand({
      id: "extract-branch",
      name: t("command.extractBranch"),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(MindMapView);
        if (!view || !view.canExtractSelected()) return false;
        if (!checking) void view.extractSelectedBranch();
        return true;
      },
    });
    this.addCommand({
      id: "toggle-outline",
      name: t("command.toggleOutline"),
      checkCallback: (checking) => {
        const activeView = this.activeMindMapView();
        if (this.settings.outlineDock === "sidebar") {
          const activeSidebar = this.app.workspace.getActiveViewOfType(OutlineSidebarView);
          const hasAny =
            !!activeView ||
            !!activeSidebar ||
            this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP).length > 0 ||
            this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDMAP_OUTLINE).length > 0;
          if (!hasAny) return false;
          if (!checking) void this.toggleOutline(activeView);
          return true;
        }
        if (!activeView) return false;
        if (!checking) void activeView.toggleOutline();
        return true;
      },
    });

    this.addCommand({
      id: "add-list-icons",
      name: t("command.addListIcons"),
      callback: () => void this.addListIcons(),
    });
    exportCommand("focus-branch", t("command.focusBranch"), async (v) => v.focusSelected());
    exportCommand("exit-focus", t("command.exitFocus"), async (v) => v.exitFocus());
    exportCommand("copy-node-link", t("command.copyNodeLink"), (v) => v.copySelectedNodeLink());
    exportCommand("copy-node-link-alias", t("command.copyNodeLinkAlias"), (v) => v.copySelectedNodeLink(true));
    exportCommand("search", t("command.search"), async (v) => v.openSearch());
    exportCommand("jump-back", t("command.jumpBack"), async (v) => void v.jumpBack());
    exportCommand("jump-forward", t("command.jumpForward"), async (v) => void v.jumpForward());
    // 画布里的按键（/、数字键、⌘⇧B…）不是命令，快捷键面板里看不到；这里再注册一份，用户可以自己绑键。不设默认热键
    exportCommand("toggle-fold", t("command.toggleFold"), async (v) => v.toggleFoldSelected());
    for (const n of [1, 2, 3, 4, 5]) exportCommand(`show-level-${n}`, t("command.showLevel", { n }), async (v) => v.showLevelFromSelected(n));
    exportCommand("fit-branch", t("command.fitBranch"), async (v) => v.fitSelectedBranch());
    exportCommand("select-branch", t("command.selectBranch"), async (v) => v.selectSelectedBranch());
    exportCommand("toggle-box", t("command.toggleBox"), async (v) => v.toggleBoxOnSelected());
    exportCommand("toggle-summary", t("command.toggleSummary"), async (v) => v.toggleSummaryOnSelected());
    exportCommand("toggle-numbering", t("command.toggleNumbering"), async (v) => v.toggleNumberingOnSelected());
    exportCommand("toggle-recite", t("command.toggleRecite"), async (v) => v.toggleRecite());
    exportCommand("toggle-zen", t("command.toggleZen"), async (v) => v.toggleZen());
    exportCommand("toggle-toolbar", t("command.toggleToolbar"), async (v) => v.toggleToolbar());
    exportCommand("convert-to-list", t("command.convertToList"), async (v) => v.convertAll("list"));
    exportCommand("convert-to-headings", t("command.convertToHeadings"), async (v) => v.convertAll("heading"));
    exportCommand("start-present", t("command.startPresent"), async (v) => v.startPresent());
    exportCommand("toggle-pdf-excerpt", t("command.togglePdfExcerpt"), async (v) => this.pdfExcerpt.toggle(v));
    exportCommand("toggle-callouts", t("command.toggleCallouts"), async (v) => v.toggleCallouts());
    exportCommand("toggle-notes", t("command.toggleNotes"), async (v) => v.toggleNotes());
    exportCommand("toggle-hidden", t("command.toggleHidden"), async () => this.toggleShowHidden());
    exportCommand("toggle-lock", t("command.toggleLock"), async (v) => v.toggleLock());
    exportCommand("reveal-in-markdown", t("command.revealInMarkdown"), async (v) => {
      if (v.file) await this.openAsMarkdown(v.file, v.leaf);
    });
    // 画布里的基础按键（Tab、Enter、Delete…）也注册成命令，用户可以绑成 XMind 的习惯；原来的按键照常可用
    const nodeCommands: [string, NodeCommand, Key][] = [
      ["add-child", "add-child", "command.addChild"],
      ["add-sibling", "add-sibling", "command.addSibling"],
      ["insert-before", "insert-before", "command.insertBefore"],
      ["insert-parent", "insert-parent", "command.insertParent"],
      ["edit-node", "edit", "command.editNode"],
      ["edit-callout", "callout", "command.editCallout"],
      ["edit-note", "note", "command.editNote"],
      ["add-relationship", "add-rel", "command.addRel"],
      ["delete-node", "delete", "command.deleteNode"],
      ["delete-node-only", "delete-only", "command.deleteNodeOnly"],
      ["move-up", "move-up", "command.moveUp"],
      ["move-down", "move-down", "command.moveDown"],
      ["outdent", "outdent", "command.outdent"],
      ["indent", "indent", "command.indent"],
      ["expand-branch", "expand-branch", "command.expandBranch"],
      ["collapse-branch", "collapse-branch", "command.collapseBranch"],
      ["expand-level", "expand-level", "command.expandLevel"],
      ["collapse-level", "collapse-level", "command.collapseLevel"],
      // 添加、移除分成两个命令，习惯 XMind 的可以各绑一个键；⌘L 和 toggle-numbering 照旧
      ["add-task", "task-add", "command.addTask"],
      ["remove-task", "task-remove", "command.removeTask"],
      ["toggle-task-done", "task-done", "command.toggleTaskDone"],
      ["add-numbering", "number-on", "command.addNumbering"],
      ["remove-numbering", "number-off", "command.removeNumbering"],
      ["set-branch-side-up", "branch-side-up", "command.branchSideUp"],
      ["set-branch-side-down", "branch-side-down", "command.branchSideDown"],
      ["set-branch-side-main", "branch-side-main", "command.branchSideMain"],
      ["add-child-up", "add-child-up", "command.addChildUp"],
      ["add-child-down", "add-child-down", "command.addChildDown"],
    ];
    for (const [id, cmd, name] of nodeCommands) exportCommand(id, t(name), async (v) => v.runNodeCommand(cmd));
    // 切换任务复选框（B 站用户反馈：⌘L 改不了）：注册成命令，用户在快捷键设置里给它绑了键，就用绑的键、⌘L 不再归它；
    // 没绑时照旧是 ⌘L（见 isTaskKey）。Obsidian 不让插件带默认热键，所以 ⌘L 不写成命令的默认键。
    // 焦点在备注编辑框、搜索框这些输入框里时不算可用，按键交给编辑器（⌘L 是编辑器的「切换待办」）
    this.addCommand({
      id: "toggle-task",
      name: t("command.toggleTask"),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(MindMapView);
        if (!view || view.typingInField()) return false;
        if (!checking) view.runNodeCommand("task-toggle");
        return true;
      },
    });
    exportCommand("toggle-child-numbering", t("command.toggleChildNumbering"), async (v) => v.runNodeCommand("number-children"));
    for (const st of NUM_STYLES)
      exportCommand(`numbering-style-${NUM_STYLE_IDS[st]}`, t("command.numberingStyle", { style: t(NUM_STYLE_LABELS[st]) }), async (v) => v.runNodeCommand(`num-style-${st}`));
    exportCommand("format-bold", t("command.formatBold"), async (v) => v.formatText({ kind: "bold" }));
    exportCommand("format-italic", t("command.formatItalic"), async (v) => v.formatText({ kind: "italic" }));
    exportCommand("format-underline", t("command.formatUnderline"), async (v) => v.formatText({ kind: "underline" }));
    exportCommand("format-highlight", t("command.formatHighlight"), async (v) => v.formatText({ kind: "highlight" }));
    for (const n of [1, 2, 3, 4, 5]) {
      exportCommand(`format-text-color-${n}`, t("command.formatTextColor", { n }), async (v) => v.formatColor("color", n - 1));
      exportCommand(`format-highlight-color-${n}`, t("command.formatHighlightColor", { n }), async (v) => v.formatColor("bg", n - 1));
    }
    exportCommand("format-clear", t("command.formatClear"), async (v) => v.formatText({ kind: "clear" }));
    // 开关型命令：浮动工具栏在脑图视图里只切当前标签页，否则切全局默认；其余两项按一下打开 / 关掉对应的设置（和去设置页拨开关一样，会记住），可以绑快捷键
    this.addCommand({
      id: "toggle-nodebar",
      name: t("command.toggleNodebar"),
      callback: async () => {
        const view = this.activeMindMapView();
        if (view) {
          const on = view.toggleTabNodebar();
          new Notice(t(on ? "notice.toggledOn" : "notice.toggledOff", { name: t("settings.showNodebar.name") }));
          return;
        }
        this.settings.showNodebar = !this.settings.showNodebar;
        await this.saveSettings();
        refreshAllNodebars();
        new Notice(t(this.settings.showNodebar ? "notice.toggledOn" : "notice.toggledOff", { name: t("settings.showNodebar.name") }));
      },
    });
    const toggleSetting = (id: string, key: "formatBar" | "formatBarInNotes", name: Parameters<typeof t>[0], label: Parameters<typeof t>[0]) =>
      this.addCommand({
        id,
        name: t(name),
        callback: async () => {
          this.settings[key] = !this.settings[key];
          await this.saveSettings();
          if (key === "formatBarInNotes") this.applyNoteTags();
          else refreshAllBars();
          new Notice(t(this.settings[key] ? "notice.toggledOn" : "notice.toggledOff", { name: t(label) }));
        },
      });
    toggleSetting("toggle-format-bar", "formatBar", "command.toggleFormatBar", "settings.formatBar.name");
    toggleSetting("toggle-note-format-bar", "formatBarInNotes", "command.toggleNoteFormatBar", "settings.formatBarInNotes.name");
    exportCommand("expand-all", t("command.expandAll"), async (v) => v.setFoldLevel(null));
    exportCommand("collapse-all", t("command.collapseAll"), async (v) => v.setFoldLevel(1));
    exportCommand("export-png", t("command.exportPng"), (v) => v.exportPng());
    if (canExportPdf()) exportCommand("export-pdf", t("command.exportPdf"), (v) => v.exportPdf());
    exportCommand("export-svg", t("command.exportSvg"), (v) => v.exportSvg());
    exportCommand("export-xmind", t("command.exportXmind"), (v) => v.exportXmind());
    exportCommand("copy-png", t("command.copyPng"), (v) => v.copyPng());
  }

  private addFolderMenuItems(menu: MenuLike, folder: TFolder, tweak?: (item: MenuItem) => void): void {
    menu.addItem((item) => {
      item
        .setTitle(t("command.newMindMap"))
        .setIcon(MINDMAP_ICON)
        // 核心文件列表里跟「新建笔记 / 新建文件夹 / 新建画布」同组，我们注册得晚，自然排在最后
        .setSection("action-primary")
        .onClick(() => void this.createMindMap(folder));
      tweak?.(item);
    });
  }

  /**
   * 文件菜单里切换项按「这个文件当前怎么显示」来定，而不是只看 frontmatter：
   * 带 mindmap: true 的笔记临时切成 Markdown 后，菜单要给出「以思维导图打开」才回得去。
   * leaf 是标签页 ⋯ 菜单传进来的；文件列表右键没有 leaf，就看当前活动标签页是不是这个文件。
   */
  private addFileMenuItems(menu: MenuLike, file: TAbstractFile, leaf?: WorkspaceLeaf): void {
    if (!(file instanceof TFile) || file.extension !== "md") return;
    const active = this.app.workspace.getMostRecentLeaf();
    const shown = leaf ?? ((active?.view as { file?: TFile } | undefined)?.file === file ? active : null);
    const shownType = shown?.view.getViewType();
    const isMap = shownType === "markdown" ? false : shownType === VIEW_TYPE_MINDMAP ? true : this.isMindMapFile(file.path);
    menu.addItem((item) =>
      item
        .setTitle(isMap ? t("menu.openAsMarkdown") : t("menu.openAsMindMap"))
        .setIcon(isMap ? MARKDOWN_ICON : MINDMAP_ICON)
        .onClick(() => {
          const target = shown ?? this.app.workspace.getLeaf(false);
          void (isMap ? this.openAsMarkdown(file, target) : this.openAsMindMap(file, target));
        }),
    );
    // 脑图笔记也给：最想左右对照着看的往往就是它。手机上不能分屏，不给
    if (!Platform.isPhone)
      menu.addItem((item) =>
        item
          .setTitle(t("command.openPreview"))
          .setIcon("columns-2")
          .onClick(() => void this.openSideBySide(file, shown ?? undefined)),
      );
    // 间隔复习：脑图笔记才有。加入了的给「复习这张图」「移出」，没加入的给「加入」
    if (!isMap) return;
    if (this.review.isDeck(file.path)) {
      menu.addItem((item) => item.setTitle(t("menu.fileReviewStudy")).setIcon("layers").onClick(() => void this.openReview({ file, branch: null })));
      menu.addItem((item) => item.setTitle(t("menu.fileReviewRemove")).setIcon("x").onClick(() => void this.setReviewFor(file, false)));
    } else menu.addItem((item) => item.setTitle(t("menu.fileReviewAdd")).setIcon("layers").onClick(() => void this.setReviewFor(file, true)));
  }

  /** 不传文件夹就按设置「新建的思维导图放在」来（默认跟随 Obsidian 的新建笔记位置） */
  private async createMindMap(target?: TFolder): Promise<void> {
    const active = this.app.workspace.getActiveFile();
    const folder: TFolder = target ?? (await this.newMapFolder(active));
    const base = t("newFile.baseName");
    let name = `${base}.md`;
    for (let i = 1; this.app.vault.getAbstractFileByPath(joinPath(folder.path, name)); i++) name = `${base} ${i}.md`;
    const title = name.replace(/\.md$/, "");
    const content = (await this.templateContent(title)) ?? this.defaultContent(title);
    const file = await this.app.vault.create(joinPath(folder.path, name), content);
    const leaf = this.app.workspace.getLeaf(false);
    await leaf.setViewState({ type: VIEW_TYPE_MINDMAP, state: { file: file.path }, active: true });
    new Notice(t("notice.created", { path: file.path }));
  }

  /**
   * 「打开使用指南」：库里没有就把指南和它链接到的示例放进根目录的「脑图示例」文件夹，再用脑图打开指南。
   * 库里已有同名笔记（比如用户复制过 examples 文件夹）就直接打开那篇，绝不覆盖；链接到的示例同理，有就不再建一份
   */
  private async openGuide(): Promise<void> {
    const find = (name: string) => this.app.metadataCache.getFirstLinkpathDest(name.replace(/\.md$/, ""), "");
    const [guide] = GUIDE_FILES;
    let file = find(guide.name);
    if (!file) {
      const folder = t("guide.folder");
      const taken = this.app.vault.getAbstractFileByPath(folder);
      const dir = !taken ? (await this.app.vault.createFolder(folder), folder) : taken instanceof TFolder ? folder : "";
      for (const f of GUIDE_FILES) {
        if (find(f.name)) continue;
        const path = joinPath(dir, f.name);
        if (this.app.vault.getAbstractFileByPath(path)) continue;
        await this.app.vault.create(path, f.text);
      }
      file = this.app.vault.getFileByPath(joinPath(dir, guide.name));
      if (!file) return;
      new Notice(t("notice.guideAdded", { folder: dir || "/" }));
    }
    const leaf = this.app.workspace.getLeaf(false);
    await leaf.setViewState({ type: VIEW_TYPE_MINDMAP, state: { file: file.path }, active: true });
  }

  /** 内置的起始内容：跟随界面语言；只影响新建的文件 */
  private defaultContent(title: string): string {
    const iconLine = this.settings.listIcon ? `${ICON_KEY}: ${this.settings.listIcon}\n` : "";
    // 列表写法不写一级标题：中心主题就是文件名，和大纲笔记一样
    if (this.settings.newMapFormat === "list") return `---\n${FRONTMATTER_KEY}: true\n${iconLine}---\n\n${[1, 2, 3].map((n) => `- ${t("newFile.topic", { n })}\n`).join("")}`;
    const topics = [1, 2, 3].map((n) => `## ${t("newFile.topic", { n })}\n`).join("\n");
    return `---\n${FRONTMATTER_KEY}: true\n${iconLine}---\n\n# ${title}\n\n${topics}`;
  }

  /** 设置里指定了模板笔记就用它；没设返回 null，设了但找不到也提示一下再用内置内容 */
  private async templateContent(title: string): Promise<string | null> {
    const path = this.settings.newFileTemplate.trim();
    if (!path) return null;
    const file = this.app.vault.getAbstractFileByPath(path) ?? this.app.metadataCache.getFirstLinkpathDest(path.replace(/\.md$/, ""), "");
    if (!(file instanceof TFile)) {
      new Notice(t("notice.templateMissing", { path }));
      return null;
    }
    // obsidian 导出的 moment 在 esModuleInterop 下类型上不可调用，运行时就是 moment 函数本身
    const text = fillTemplate(await this.app.vault.cachedRead(file), title, (p) => (moment as unknown as () => moment.Moment)().format(p));
    // 模板里自己写了 icon 就听模板的；mindmap: true 一定要有，不然新建出来不会用脑图打开
    const values: [string, string][] = [[FRONTMATTER_KEY, "true"]];
    if (this.settings.listIcon) values.push([ICON_KEY, this.settings.listIcon]);
    return withFrontmatter(text, values, [ICON_KEY]);
  }

  // ---------- 代码块 ----------

  /** 代码块重新渲染之间要保住的状态，按「文件路径:#代码块序号」缓存（拿不到序号时退回行号） */
  private blockStates = new Map<string, BlockState>();

  private blockStateKey(path: string, blockIndex: number, lineStart?: number): string {
    return blockIndex >= 0 ? `${path}:#${blockIndex}` : `${path}:${lineStart ?? "?"}`;
  }

  private blockDocText(sourcePath: string, info: { text?: string; lineStart: number; lineEnd: number } | null, el: HTMLElement): string {
    if (info?.text && info.text.split("\n").length > info.lineEnd) return info.text;
    if (sourcePath) {
      const views = this.app.workspace
        .getLeavesOfType("markdown")
        .map((l) => l.view as MarkdownView)
        .filter((v) => v.file?.path === sourcePath);
      const view = views.find((v) => v.containerEl.contains(el)) ?? views[0];
      if (view) return view.getMode() === "source" ? view.editor.getValue() : view.data;
    }
    const card = this.canvasTextCard(el);
    if (card) return card.node.text;
    return info?.text ?? "";
  }

  private reconcileBlockStates(path: string, blocks: { inner: string }[]): void {
    const prefix = `${path}:#`;
    const existing: BlockSlot<BlockState>[] = [];
    const oldKeys: string[] = [];
    for (const [k, s] of this.blockStates) {
      if (!k.startsWith(prefix)) continue;
      const idx = Number(k.slice(prefix.length));
      if (!Number.isInteger(idx) || idx < 0) continue;
      existing.push({ index: idx, lastSource: s.lastSource, state: s });
      oldKeys.push(k);
    }
    if (!existing.length) return;
    const next = reconcileBlockSlots(existing, blocks.map((b) => b.inner));
    if (next.size === existing.length && existing.every((slot) => next.get(slot.index) === slot.state)) return;
    for (const k of oldKeys) this.blockStates.delete(k);
    for (const [idx, s] of next) this.blockStates.set(`${prefix}${idx}`, s);
  }

  private renameBlockStates(oldPath: string, newPath: string): void {
    const oldPrefix = `${oldPath}:`;
    const newPrefix = `${newPath}:`;
    const moves: [string, BlockState][] = [];
    for (const [k, s] of this.blockStates) {
      if (k.startsWith(oldPrefix)) moves.push([k, s]);
    }
    for (const [oldKey, s] of moves) {
      this.blockStates.delete(oldKey);
      this.blockStates.set(newPrefix + oldKey.slice(oldPrefix.length), s);
    }
    const views = this.settings.embedViews;
    if (views) {
      let changed = false;
      const next: Record<string, { tx: number; ty: number; k: number; cw?: number; ch?: number }> = {};
      for (const [k, v] of Object.entries(views)) {
        if (k.startsWith(oldPrefix)) {
          next[newPrefix + k.slice(oldPrefix.length)] = v;
          changed = true;
        } else {
          next[k] = v;
        }
      }
      if (changed) {
        this.settings.embedViews = next;
        this.saveSettingsSoon();
      }
    }
  }

  private removeBlockStates(path: string): void {
    const prefix = `${path}:`;
    for (const k of [...this.blockStates.keys()]) {
      if (k.startsWith(prefix)) this.blockStates.delete(k);
    }
  }

  private registerCodeBlock(): void {
    const processor = (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
      const wrap = el.createDiv({ cls: "mm-codeblock" });
      const child = new MarkdownRenderChild(wrap);
      const info = ctx.getSectionInfo(el);
      const src = this.livePath(ctx.sourcePath);
      const normalized = source.replace(/\r\n/g, "\n").replace(/\n$/, "");
      const docText = this.blockDocText(src(), info, el);
      const blocks = docText ? findMindmapBlocks(docText) : [];
      let blockIndex = info && docText ? findBlockIndex(docText, info, normalized) : -1;
      if (blockIndex < 0 && blocks.length) {
        const matched = blocks
          .map((b, i) => (b.inner.replace(/\r\n/g, "\n").replace(/\n$/, "") === normalized ? i : -1))
          .filter((i) => i >= 0);
        if (matched.length === 1) blockIndex = matched[0];
      }
      if (src() && blocks.length) this.reconcileBlockStates(src(), blocks);
      let key = this.blockStateKey(src(), blockIndex, info?.lineStart);
      // 兼容旧版「路径:行号」的 #90 位置键
      const legacyViewKey = src() && info ? `${src()}:${info.lineStart}` : "";
      const state: BlockState = this.blockStates.get(key) ?? {
        view: null,
        viewAuto: true,
        keepView: false,
        selected: null,
        editable: false,
        focused: false,
        history: new History(),
        lastSource: normalized,
      };
      state.lastSource = normalized;
      this.blockStates.set(key, state);
      const liveIndex = (): number => {
        const prefix = `${src()}:#`;
        for (const [k, s] of this.blockStates) {
          if (s === state && k.startsWith(prefix)) {
            const idx = Number(k.slice(prefix.length));
            if (Number.isInteger(idx) && idx >= 0) return idx;
          }
        }
        return blockIndex;
      };
      const liveViewKey = (): string => {
        const p = src();
        const idx = liveIndex();
        return p && idx >= 0 ? `${p}:#${idx}` : "";
      };

      const style = { maxHeadingLevel: this.settings.maxHeadingLevel, listRoot: this.settings.newMapFormat === "list", indent: indentString(this.settings.indent) };
      const doc = parseMarkdown(source, { fallbackTitle: "", style });
      const structure = frontmatterValue(doc.frontmatter, "mindmap-structure");
      const theme = frontmatterValue(doc.frontmatter, "mindmap-theme");
      let current = normalized;
      let lastHeight = 0;
      let lastBounds: { w: number; h: number } | null = null;
      // 块里写 mindmap-height: 300 就固定这个高度（不受设置里的上限管）
      const fixedHeight = (() => {
        const v = Number(frontmatterValue(doc.frontmatter, "mindmap-height")?.replace(/px$/i, ""));
        return Number.isFinite(v) && v >= 80 ? Math.round(v) : 0;
      })();
      /**
       * 框的高度：宽图会按宽度缩小来适应，高度也按同样的比例算，不然上下空出一大片（村上种树反馈）。
       * 工具栏在上下边时多留出它的高度，最靠边的节点才不会被挡住
       */
      const sizeBlock = () => {
        let h = fixedHeight;
        if (!h) {
          const b = lastBounds;
          if (!b || !wrap.clientWidth) return;
          const bar = canvas.toolbarInsets();
          const k = Math.min(1, Math.max(0.2, (wrap.clientWidth - 96) / Math.max(1, b.w)));
          h = Math.min(this.settings.codeBlockMaxHeight, Math.max(200, Math.round(b.h * k + 96 + bar.top + bar.bottom)));
        }
        if (h === lastHeight) return;
        lastHeight = h;
        wrap.style.height = `${h}px`;
      };
      if (fixedHeight) sizeBlock();
      let lastWidth = 0;
      // 导出 PDF、图片时换成整图（#75）；canvas 在下面才建，回调里用到时早已建好
      const snap = () => void snapshotForExport(wrap, canvas);
      const ro = new ResizeObserver(() => {
        if (wrap.clientWidth === lastWidth) return;
        lastWidth = wrap.clientWidth;
        wrap.win.requestAnimationFrame(() => {
          sizeBlock();
          snap();
        });
      });
      ro.observe(wrap);
      child.register(() => ro.disconnect());
      let writing = Promise.resolve();

      // 代码块里没被这次编辑碰到的行保持原样，和脑图笔记一样
      const keepFormat = (next: string) =>
        blankBeforeNodeTables(preserveFormat(current, next.replace(/\n$/, ""), (text) => serializeMarkdown(parseMarkdown(text, { fallbackTitle: "", style })).replace(/\n$/, "")));
      const writeBack = (next: string, pushHistory = true) => {
        next = next.replace(/\r\n/g, "\n").replace(/\n$/, "");
        if (next === current) return;
        if (pushHistory) state.history.push(current, next);
        const prev = current;
        current = next;
        state.lastSource = next;
        state.selected = canvas.getSelectedPath();
        state.activeGroup = canvas.getActiveGroupPath();
        state.view = canvas.getViewState();
        state.viewAuto = !canvas.hasUserView();
        // 写回后代码块会重画：接着用现在的视口，画面别跳
        state.keepView = true;
        state.focused = wrap.contains(wrap.ownerDocument.activeElement);
        // 笔记改过名或序号已对齐：写回后重画时按最新路径与序号找状态
        const idx = liveIndex();
        const liveKey = this.blockStateKey(src(), idx, info?.lineStart);
        if (liveKey !== key) {
          if (this.blockStates.get(key) === state) this.blockStates.delete(key);
          key = liveKey;
          this.blockStates.set(key, state);
        }
        const committedPath = state.selected;
        writing = writing.then(async () => {
          // Tab 的同一次按键先提交，再打开子节点编辑框。等按键处理完再看，写回的
          // Markdown 只到父节点，不能把旧画布卸载时选中的空子节点当成已保存的路径。
          state.resumeChild = state.focused && committedPath !== null && canvas.getNewChildParentPath() === committedPath
            ? { parent: committedPath, source: next }
            : undefined;
          try {
            await this.replaceCodeBlock(ctx, el, src, prev, next, idx);
          } catch (e) {
            state.resumeChild = undefined;
            new Notice(t("notice.writeBackFailed", { error: (e as Error).message }));
          }
        });
      };

      const canvas = new MindMapCanvas(wrap, {
        virtualize: () => this.settings.virtualize !== false,
        structure: isStructure(structure) ? structure : this.settings.defaultStructure,
        theme: isThemeId(theme) ? theme : this.settings.defaultTheme,
        edge: edgeFromFrontmatter((k) => frontmatterValue(doc.frontmatter, k)),
        background: frontmatterValue(doc.frontmatter, BACKGROUND_KEY),
        editable: state.editable,
        embedded: true,
        autoRefit: true,
        embedWheelLock: () => this.settings.embedWheel !== "always",
        ...this.blockCanvasOptions(),
        notesExpanded: () => state.notesExpanded ?? this.settings.notesExpanded,
        onNotesExpandedChange: (e) => {
          state.notesExpanded = e;
          this.syncNotesSoon(true);
        },
        onNoteCardsChange: (cards) => {
          state.noteCards = cards;
          this.syncNotesSoon();
        },
        toolbarLayout: () => embedToolbarLayout(this.settings),
        host: this.canvasHost(src, child),
        onBigEdit: () => {
          state.focused = false;
          this.openBlockEditor(ctx, el, src, state, current, liveIndex());
        },
        onChange: (d) => {
          // 代码块没有文件名可用：补出来的中心主题被起了名字，就升格成一级标题写进去，不然重画后名字丢了（#26）
          // 存不下时只撤掉中心主题的名字，同一次里别的改动照常写回
          if (promoteRoot(d) === "full") {
            new Notice(t("notice.rootNoRoom"));
            d.root.text = "";
            wrap.win.setTimeout(() => canvas.render(), 0);
          }
          writeBack(keepFormat(serializeMarkdown(d)));
        },
        onUndo: () => {
          const r = state.history.undo(current);
          if (r && "conflict" in r) new Notice(t("notice.undoConflict"));
          else if (r) writeBack(r.text, false);
        },
        onRedo: () => {
          const r = state.history.redo(current);
          if (r && "conflict" in r) new Notice(t("notice.redoConflict"));
          else if (r) writeBack(r.text, false);
        },
        onStructureChange: (s) => {
          const d = canvas.getDoc();
          if (!d) return;
          d.frontmatter = setFrontmatterValue(d.frontmatter, "mindmap-structure", s === this.settings.defaultStructure ? null : s);
          writeBack(keepFormat(serializeMarkdown(d)));
        },
        // 换主题写进块里的 mindmap-theme，选回默认主题就删掉（#79）
        onThemeChange: (th) => {
          const d = canvas.getDoc();
          if (!d) return;
          d.frontmatter = setFrontmatterValue(d.frontmatter, "mindmap-theme", th === this.settings.defaultTheme ? null : th);
          writeBack(keepFormat(serializeMarkdown(d)));
        },
        onBackgroundChange: (c) => {
          const d = canvas.getDoc();
          if (!d) return;
          d.frontmatter = setFrontmatterValue(d.frontmatter, BACKGROUND_KEY, c && `"${c}"`);
          writeBack(keepFormat(serializeMarkdown(d)));
        },
        onEdgeChange: (e) => {
          const d = canvas.getDoc();
          if (!d) return;
          d.frontmatter = setFrontmatterValue(d.frontmatter, "mindmap-edge", e.shape ?? null);
          d.frontmatter = setFrontmatterValue(d.frontmatter, "mindmap-edge-dash", e.dashed === undefined ? null : String(e.dashed));
          d.frontmatter = setFrontmatterValue(d.frontmatter, "mindmap-edge-corner", e.sharp === undefined ? null : e.sharp ? "sharp" : "round");
          writeBack(keepFormat(serializeMarkdown(d)));
        },
        onLayout: (bounds) => {
          lastBounds = bounds;
          // 布局回调可能处在 ResizeObserver 链路里，直接改高度会触发 "loop completed" 警告；推到下一帧
          wrap.win.requestAnimationFrame(() => {
            sizeBlock();
            snap();
          });
        },
        onViewChange: (v) => {
          state.view = v;
          state.viewAuto = !canvas.hasUserView();
          if (!state.viewAuto) this.rememberEmbedView(liveViewKey(), v, legacyViewKey);
        },
        onUserFit: () => this.forgetEmbedView(liveViewKey(), legacyViewKey),
        onEditableChange: (e) => {
          state.editable = e;
          wrap.classList.toggle("is-editable", e);
        },
      });
      wrap.classList.toggle("is-editable", state.editable);
      // 自动适应出来的视口只在编辑写回后的重画里接着用；切阅读 / 实时预览、重新打开时框的大小不一样，重新适应（蝈蝈反馈）。
      // 手动拖过、缩放过的照旧恢复
      if (state.view && (!state.viewAuto || state.keepView)) canvas.setViewState(state.view, state.viewAuto);
      else {
        // 设置选了「上次的位置」（#90）：重启后、这次启动第一次画这个代码块，也停在上次的位置
        const saved = this.blockEmbedView(liveViewKey(), legacyViewKey);
        if (saved) canvas.setViewState(saved);
      }
      state.keepView = false;
      if (state.noteCards) canvas.setNoteCards(state.noteCards);
      canvas.setDoc(doc);
      // 同一个代码块在阅读视图和实时预览里各有一份：另一份改了备注状态，这份跟着对齐
      const syncNotes = () => {
        let redraw = false;
        const e = state.notesExpanded ?? this.settings.notesExpanded;
        if (canvas.isNotesExpanded() !== e) {
          canvas.setNotesExpanded(e);
          redraw = true;
        }
        if (JSON.stringify(state.noteCards ?? {}) !== JSON.stringify(canvas.getNoteCards())) {
          canvas.setNoteCards(state.noteCards);
          redraw = true;
        }
        if (redraw) canvas.render();
      };
      this.embedSyncs.add(syncNotes);
      child.register(() => this.embedSyncs.delete(syncNotes));
      const resume = state.resumeChild?.source === normalized ? state.resumeChild : undefined;
      state.resumeChild = undefined;
      canvas.selectPath(resume?.parent ?? state.selected);
      if (!resume && !state.selected && state.activeGroup) canvas.restoreActiveGroup(state.activeGroup);
      if (state.focused) {
        // 写回后 Obsidian 会把整个代码块重新渲染成新元素，旧画布上的焦点跟着没了；
        // 新元素挂进页面之后再把焦点给它（处理器跑的时候它可能还没进 DOM）
        state.focused = false;
        let tries = 0;
        const refocus = () => {
          if (!wrap.isConnected) {
            if (++tries < 10) wrap.win.requestAnimationFrame(refocus);
            return;
          }
          // setDoc 时容器可能还没尺寸，选中要等首次 render（ResizeObserver）才生效。
          if (resume && canvas.getSelectedPath() !== resume.parent && ++tries < 10) {
            wrap.win.requestAnimationFrame(refocus);
            return;
          }
          canvas.focus();
          if (resume && canvas.getSelectedPath() === resume.parent) canvas.runNodeCommand("add-child");
        };
        wrap.win.requestAnimationFrame(refocus);
      }
      child.register(() => {
        state.selected = canvas.getSelectedPath();
        state.activeGroup = canvas.getActiveGroupPath();
        state.view = canvas.getViewState();
        state.viewAuto = !canvas.hasUserView();
        if (wrap.contains(wrap.ownerDocument.activeElement)) state.focused = true;
        canvas.destroy();
      });
      // 笔记改名、移动后代码块不重画：已经画出来的相对路径图片按新位置重新取
      child.registerEvent(
        this.app.vault.on("rename", (f, oldPath) => {
          if (f.path === src() && oldPath !== f.path) canvas.reloadImages();
        }),
      );
      ctx.addChild(child);
    };
    // gogoga-mindmap 是专属名字，总能用；mindmap 和 Markmind 撞名，设置里可以让给它（改了重新加载插件生效）
    this.registerMarkdownCodeBlockProcessor("gogoga-mindmap", processor);
    // mindmap 已经被别的插件（Markmind 等）登记了：让给它，不然整个插件加载失败（#34）
    if (this.settings.claimMindmapBlock)
      try {
        this.registerMarkdownCodeBlockProcessor("mindmap", processor);
      } catch (e) {
        console.warn("gogoga Mind Map: the mindmap code block is taken by another plugin; use gogoga-mindmap", e);
      }
  }

  /** 选中文字时浮出的格式栏（Markdown 笔记里、脑图备注编辑框里）：颜色跟着设置 */
  noteBarOptions(): Omit<FormatBarOptions, "onFormat"> {
    return {
      textColors: parseColorList(this.settings.textColors),
      highlightColors: parseColorList(this.settings.highlightColors, true),
      memory: this.colorMemory,
      text: formatBarText(Platform.isMacOS ? "⌘U" : "Ctrl+U"),
      colorLabel: colorTitle,
      icon: (name) => {
        const span = createSpan({ cls: "mm-icon" });
        setIcon(span, name);
        return span;
      },
      tip: (el, text) => setTooltip(el, text, { placement: "top" }),
    };
  }

  /** 把新的块内容写回宿主笔记：文件在编辑器里打开就走编辑器，否则直接改文件 */
  /** 代码块嵌入和大窗口编辑共用的画布设置 */
  private blockCanvasOptions(): Partial<CanvasOptions> {
    return {
      toolbarPosition: this.settings.toolbarPosition,
      wheelZoom: () => this.settings.wheelAction === "zoom",
      notePreview: () => this.settings.notePreview,
      noteHoverPreview: () => this.settings.noteHoverPreview,
      noteLiveEdit: () => this.settings.noteLiveEdit,
      noteEditSize: () => this.settings.noteEditSize,
      formatBar: () => this.settings.formatBar,
      split: () => this.splitPrefs(),
      keepBlankLines: () => this.settings.keepBlankLines,
      keepEdgeSpaces: () => this.settings.keepEdgeSpaces,
      centerOnSelect: () => this.settings.centerOnSelect,
      crossGuides: () => this.settings.crossGuides,
      crossHover: () => this.settings.crossHover,
      summaryRangeStyle: () => this.settings.summaryRangeStyle,
      colorLegend: () => this.settings.colorLegend,
      hideSyntax: () => this.settings.hideSyntax,
      widthHandleOnHover: () => this.settings.widthHandleOnHover,
      newNodeName: () => this.settings.newNodeName,
      autoNumber: () => this.settings.numberByTyping,
      isTaskKey: (ev) => this.isTaskKey(ev),
      commandKeys: (id) => this.commandKeys(id),
      copyPlain: () => this.settings.copyPlain,
      showNodebar: () => this.settings.showNodebar,
      onToggleNodebar: () => void this.toggleNodebar(),
      reciteOpts: this.reciteOptions(),
      barPlacement: () => this.settings.barPlacement,
      nodebarLayout: () => mergeLayout(this.settings.nodebarLayout, nodebarDefault(Platform.isMobile)),
      nodeColors: () => parseNodeColors(this.settings.nodeColors),
      textColors: () => parseColorList(this.settings.textColors),
      menuLayout: () => this.settings.menuLayout,
      highlightColors: () => parseColorList(this.settings.highlightColors, true),
      colorMemory: this.colorMemory,
      marqueeDrag: () => this.settings.leftDrag === "select",
      editCaret: () => normalizeEditCaret(this.settings.editCaret),
      enterNewline: () => Platform.isMobile && this.settings.mobileEnter !== "commit",
      autoPair: () => this.settings.autoPair,
      dragToFloat: () => this.settings.dragToFloat,
      notesExpanded: () => this.settings.notesExpanded,
      noteCardFilter: () => this.settings.noteCardShow,
      noteCardJoined: () => this.settings.noteCardStyle === "card",
      taskProgress: () => this.settings.taskProgress,
      taskProgressPos: () => this.settings.taskProgressPos,
      relShape: () => this.settings.relShape,
      relArrow: () => this.settings.relArrow,
      relStroke: () => this.settings.relStroke,
      foldCount: () => this.settings.foldCount,
      notePopoverSize: this.notePopoverSize,
    };
  }

  /**
   * 代码块的「大窗口编辑」（#41）：铺满窗口的编辑框里放一张完整的脑图，改动照样实时写回代码块，
   * 撤销记录和嵌入的图共用；关掉框就回到笔记，嵌入的图已经是改好的样子
   */
  private openBlockEditor(ctx: MarkdownPostProcessorContext, el: HTMLElement, src: () => string, state: BlockState, source: string, blockIndex = -1): void {
    const target = this.blockTarget(ctx, el, src, blockIndex, source);
    const style = { maxHeadingLevel: this.settings.maxHeadingLevel, listRoot: this.settings.newMapFormat === "list", indent: indentString(this.settings.indent) };
    let current = source.replace(/\r\n/g, "\n").replace(/\n$/, "");
    let writing = Promise.resolve();
    const name = target.file?.basename ?? "";
    const modal = new BlockEditorModal(
      this.app,
      t("blockEditor.title", { name }),
      (host, component) => {
        const doc = parseMarkdown(current, { fallbackTitle: "", style });
        const structure = frontmatterValue(doc.frontmatter, "mindmap-structure");
        const theme = frontmatterValue(doc.frontmatter, "mindmap-theme");
        const keepFormat = (next: string) =>
          blankBeforeNodeTables(preserveFormat(current, next.replace(/\n$/, ""), (text) => serializeMarkdown(parseMarkdown(text, { fallbackTitle: "", style })).replace(/\n$/, "")));
        const writeBack = (next: string, pushHistory = true) => {
          next = next.replace(/\r\n/g, "\n").replace(/\n$/, "");
          if (next === current) return;
          if (pushHistory) state.history.push(current, next);
          const prev = current;
          current = next;
          state.lastSource = next;
          writing = writing.then(async () => {
            try {
              const range = await this.replaceBlockAt(target, prev, next);
              // 块变长变短了：闭围栏跟着挪，保留代码块序号
              const clean = next.replace(/\r\n/g, "\n").replace(/\n$/, "");
              target.hint = {
                ...(target.hint ?? {}),
                lineStart: range.lineStart,
                lineEnd: range.lineStart + 1 + (clean === "" ? 0 : clean.split("\n").length),
              };
            } catch (e) {
              new Notice(t("notice.writeBackFailed", { error: (e as Error).message }));
            }
          });
        };
        const canvas = new MindMapCanvas(host, {
          ...this.blockCanvasOptions(),
          virtualize: () => this.settings.virtualize !== false,
          structure: isStructure(structure) ? structure : this.settings.defaultStructure,
          theme: isThemeId(theme) ? theme : this.settings.defaultTheme,
          edge: edgeFromFrontmatter((k) => frontmatterValue(doc.frontmatter, k)),
          background: frontmatterValue(doc.frontmatter, BACKGROUND_KEY),
          editable: true,
          toolbarLayout: () => mergeLayout(this.settings.toolbarLayout, TOOLBAR_DEFAULT),
          host: this.canvasHost(target.sourcePath, component, undefined, { onBeforeExtractOpen: () => modal.close() }),
          onChange: (d) => {
            if (promoteRoot(d) === "full") {
              new Notice(t("notice.rootNoRoom"));
              d.root.text = "";
              host.win.setTimeout(() => canvas.render(), 0);
            }
            writeBack(keepFormat(serializeMarkdown(d)));
          },
          onUndo: () => {
            const r = state.history.undo(current);
            if (r && "conflict" in r) new Notice(t("notice.undoConflict"));
            else if (r) {
              writeBack(r.text, false);
              canvas.setDoc(parseMarkdown(r.text, { fallbackTitle: "", style }));
            }
          },
          onRedo: () => {
            const r = state.history.redo(current);
            if (r && "conflict" in r) new Notice(t("notice.redoConflict"));
            else if (r) {
              writeBack(r.text, false);
              canvas.setDoc(parseMarkdown(r.text, { fallbackTitle: "", style }));
            }
          },
          onStructureChange: (s) => {
            const d = canvas.getDoc();
            if (!d) return;
            d.frontmatter = setFrontmatterValue(d.frontmatter, "mindmap-structure", s === this.settings.defaultStructure ? null : s);
            writeBack(keepFormat(serializeMarkdown(d)));
          },
          onThemeChange: (th) => {
            const d = canvas.getDoc();
            if (!d) return;
            d.frontmatter = setFrontmatterValue(d.frontmatter, "mindmap-theme", th === this.settings.defaultTheme ? null : th);
            writeBack(keepFormat(serializeMarkdown(d)));
          },
          onBackgroundChange: (c) => {
            const d = canvas.getDoc();
            if (!d) return;
            d.frontmatter = setFrontmatterValue(d.frontmatter, BACKGROUND_KEY, c && `"${c}"`);
            writeBack(keepFormat(serializeMarkdown(d)));
          },
          onEdgeChange: (e) => {
            const d = canvas.getDoc();
            if (!d) return;
            d.frontmatter = setFrontmatterValue(d.frontmatter, "mindmap-edge", e.shape ?? null);
            d.frontmatter = setFrontmatterValue(d.frontmatter, "mindmap-edge-dash", e.dashed === undefined ? null : String(e.dashed));
            d.frontmatter = setFrontmatterValue(d.frontmatter, "mindmap-edge-corner", e.sharp === undefined ? null : e.sharp ? "sharp" : "round");
            writeBack(keepFormat(serializeMarkdown(d)));
          },
        });
        canvas.setDoc(doc);
        if (state.selected) canvas.selectPath(state.selected);
        host.win.requestAnimationFrame(() => canvas.focus());
        return () => {
          state.selected = canvas.getSelectedPath();
          canvas.destroy();
        };
      },
      () => {},
    );
    modal.open();
  }

  private async replaceCodeBlock(ctx: MarkdownPostProcessorContext, el: HTMLElement, src: () => string, expectedInner: string, nextInner: string, blockIndex = -1): Promise<void> {
    await this.replaceBlockAt(this.blockTarget(ctx, el, src, blockIndex, expectedInner), expectedInner, nextInner);
  }

  /** 代码块在哪：宿主笔记、渲染时的行号与代码块序号、所在的编辑器视图或白板卡片。大窗口编辑时块的元素会被重画掉，要先记下来 */
  private blockTarget(ctx: MarkdownPostProcessorContext, el: HTMLElement, sourcePath: () => string, blockIndex = -1, expectedInner?: string): BlockTarget {
    const info = ctx.getSectionInfo(el);
    const path = sourcePath();
    const found = this.app.vault.getAbstractFileByPath(path);
    const file = found instanceof TFile ? found : null;
    const views = this.app.workspace
      .getLeavesOfType("markdown")
      .map((l) => l.view as MarkdownView)
      .filter((v) => v.file?.path === path);
    const view = views.find((v) => v.containerEl.contains(el)) ?? views[0] ?? null;
    // 白板的文本卡片没有宿主笔记（sourcePath 是空的），块在卡片自己的文字里
    const card = this.canvasTextCard(el);
    let index = blockIndex;
    // 已知序号时绝不用可能已过期的 info.lineStart 对活文档重算，避免重复块正好顶进旧行号时张冠李戴
    if (index < 0 && info) {
      const docText = this.blockDocText(path, info, el);
      if (docText) index = findBlockIndex(docText, info, expectedInner);
    }
    const hint: BlockHint | null = info
      ? { lineStart: info.lineStart, lineEnd: info.lineEnd, ...(index >= 0 ? { index } : {}) }
      : index >= 0
        ? { index }
        : null;
    return { sourcePath, file, hint, card, view };
  }

  private async replaceBlockAt(target: BlockTarget, expectedInner: string, nextInner: string): Promise<BlockRange> {
    const { hint, card } = target;
    if (card) {
      const range = locateBlock(card.node.text, hint, expectedInner);
      if (!range) throw new Error(t("error.blockNotFound"));
      card.node.setText(replaceBlock(card.node.text, range, nextInner));
      card.canvas.requestSave();
      return range;
    }
    // 记下的文件对象跟着改名走；被删了（不在库里了）就按路径再找一次
    const found = target.file && this.app.vault.getAbstractFileByPath(target.file.path) === target.file ? target.file : this.app.vault.getAbstractFileByPath(target.sourcePath());
    if (!(found instanceof TFile)) throw new Error(t("error.fileNotFound", { path: target.sourcePath() }));
    const file = found;

    // 记下的视图可能已经关掉或换了笔记，换一个还开着这篇的
    const views = this.app.workspace
      .getLeavesOfType("markdown")
      .map((l) => l.view as MarkdownView)
      .filter((v) => v.file?.path === file.path);
    const editorView = target.view && views.includes(target.view) ? target.view : views[0];
    if (editorView && editorView.getMode() === "source") {
      const editor = editorView.editor;
      const cm = (editor as unknown as { cm?: EditorView }).cm;
      const clean = nextInner.replace(/\r\n/g, "\n").replace(/\n$/, "");
      const body = clean === "" ? "" : `${clean}\n`;
      if (cm?.state?.doc && typeof cm.dispatch === "function") {
        // 不走 editor.replaceRange：Obsidian 内部会强制 scrollIntoView，长笔记滚离主光标时写回会把视口拽走
        const range = locateBlock(cm.state.doc.toString(), hint, expectedInner);
        if (!range) throw new Error(t("error.blockNotFound"));
        const from = cm.state.doc.line(range.lineStart + 2).from;
        const to = cm.state.doc.line(range.lineEnd + 1).from;
        cm.dispatch({ changes: { from, to, insert: body } });
        return range;
      }
      const range = locateBlock(editor.getValue(), hint, expectedInner);
      if (!range) throw new Error(t("error.blockNotFound"));
      editor.replaceRange(body, { line: range.lineStart + 1, ch: 0 }, { line: range.lineEnd, ch: 0 });
      return range;
    }
    let failed = false;
    let matched: BlockRange = { lineStart: 0, lineEnd: 0 };
    await this.app.vault.process(file, (data) => {
      const range = locateBlock(data, hint, expectedInner);
      if (!range) {
        failed = true;
        return data;
      }
      matched = range;
      return replaceBlock(data, range, nextInner);
    });
    if (failed) throw new Error(t("error.blockNotFound"));
    return matched;
  }

  /**
   * 代码块所在的白板文本卡片。白板没有公开 API：从打开着的白板视图里找 nodeEl 包含它、带 text 的卡片；
   * 文件卡片（嵌入的笔记）有自己的宿主笔记，不在这里处理
   */
  private canvasTextCard(el: HTMLElement): { canvas: { requestSave(): void }; node: { text: string; setText(text: string): void } } | null {
    if (!el.closest(".canvas-node")) return null;
    type CanvasNode = { nodeEl?: HTMLElement; text?: unknown; setText?: (text: string) => void };
    type Canvas = { nodes?: Map<string, CanvasNode>; requestSave?: () => void };
    for (const leaf of this.app.workspace.getLeavesOfType("canvas")) {
      const canvas = (leaf.view as unknown as { canvas?: Canvas }).canvas;
      if (!canvas?.nodes || typeof canvas.requestSave !== "function") continue;
      for (const node of canvas.nodes.values()) {
        if (!node.nodeEl?.contains(el)) continue;
        if (typeof node.text !== "string" || typeof node.setText !== "function") return null;
        const setText = node.setText.bind(node);
        const requestSave = canvas.requestSave.bind(canvas);
        return {
          canvas: { requestSave },
          node: {
            get text() {
              return node.text as string;
            },
            setText,
          },
        };
      }
    }
    return null;
  }

  /**
   * 按键是否命中用户给本插件命令设的快捷键。读的是 Obsidian 内部的 hotkeyManager（没有公开 API），
   * 读不到就当没有，画布按原来的方式处理
   */
  /** 各处画布共用的备注弹窗尺寸存取 */
  readonly notePopoverSize = {
    get: () => this.settings.notePopoverSize,
    set: (size: { w: number; h: number }) => {
      this.settings.notePopoverSize = size;
      void this.saveSettings();
    },
  };

  isOwnHotkey(ev: KeyboardEvent): boolean {
    return this.ownHotkeyCommand(ev) !== null;
  }

  /** 本插件命令绑的第一个快捷键（Obsidian 内部的 hotkeyManager，没有公开 API）；没绑返回 null */
  private bakedHotkey(id: string): { modifiers: string; key: string } | null {
    const hm = (this.app as unknown as { hotkeyManager?: { bakedIds?: string[]; bakedHotkeys?: { modifiers: string; key: string }[] } }).hotkeyManager;
    const i = hm?.bakedIds?.indexOf(`${this.manifest.id}:${id}`) ?? -1;
    return (i < 0 ? undefined : hm?.bakedHotkeys?.[i]) ?? null;
  }

  /** 本插件命令现在的快捷键，写成菜单里显示的样子（⌘L / Ctrl+L）；没绑返回 null（切换任务没绑时是 ⌘L） */
  commandKeys(id: string): string | null {
    const mac = Platform.isMacOS || Platform.isIosApp;
    const hk = this.bakedHotkey(id) ?? (id === "toggle-task" ? { modifiers: mac ? "Meta" : "Ctrl", key: "L" } : null);
    if (!hk) return null;
    const names: Record<string, string> = mac ? { Ctrl: "⌃", Alt: "⌥", Shift: "⇧", Meta: "⌘" } : { Ctrl: "Ctrl+", Alt: "Alt+", Shift: "Shift+", Meta: "Win+" };
    const mods = hk.modifiers ? hk.modifiers.split(",").map((m) => names[m] ?? `${m}+`).join("") : "";
    const key = hk.key.length === 1 ? hk.key.toUpperCase() : hk.key;
    return mods + key;
  }

  /**
   * 按键是不是「切换任务复选框」：命令 toggle-task 绑了键就认绑的键；没绑时是 ⌘L / Ctrl+L
   * （⌘L 被用户绑给了本插件别的命令时让给那个命令）
   */
  isTaskKey(ev: KeyboardEvent): boolean {
    const own = this.ownHotkeyCommand(ev);
    if (this.bakedHotkey("toggle-task")) return own === `${this.manifest.id}:toggle-task`;
    const mod = Platform.isMacOS || Platform.isIosApp ? ev.metaKey && !ev.ctrlKey : ev.ctrlKey && !ev.metaKey;
    return !own && mod && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === "l";
  }

  /** 按键命中的本插件命令 id（用户在快捷键设置里绑的），没有返回 null */
  ownHotkeyCommand(ev: KeyboardEvent): string | null {
    const hm = (this.app as unknown as { hotkeyManager?: { bakedIds?: string[]; bakedHotkeys?: { modifiers: string; key: string }[] } }).hotkeyManager;
    const ids = hm?.bakedIds;
    const keys = hm?.bakedHotkeys;
    if (!ids || !keys) return null;
    const mods = [ev.altKey && "Alt", ev.ctrlKey && "Ctrl", ev.metaKey && "Meta", ev.shiftKey && "Shift"].filter(Boolean).join(",");
    const key = ev.key.toLowerCase();
    // Alt 组合在 macOS 上 ev.key 是变形字符，再按物理键比一次
    const code = ev.code.replace(/^(Key|Digit)/, "").toLowerCase();
    const prefix = `${this.manifest.id}:`;
    const i = ids.findIndex((id, i) => {
      const hk = keys[i];
      if (!id.startsWith(prefix) || !hk || hk.modifiers !== mods) return false;
      const k = hk.key.toLowerCase();
      return k === key || k === code;
    });
    return i < 0 ? null : ids[i];
  }

  /**
   * 链接指向一个已经在别的标签页里打开的 PDF：在那个标签页里跳到对应位置（页码、选区高亮），
   * 不把脑图所在的标签页换成 PDF。左脑图右 PDF 边读边记时，点节点就在右边定位
   */
  private revealInOpenPdf(href: string, sourcePath: string): boolean {
    const hash = href.indexOf("#");
    const path = hash < 0 ? href : href.slice(0, hash);
    const file = this.app.metadataCache.getFirstLinkpathDest(path, sourcePath);
    if (!file || file.extension !== "pdf") return false;
    let target: WorkspaceLeaf | null = null;
    this.app.workspace.iterateAllLeaves((l) => {
      if (!target && l.view.getViewType() === "pdf" && (l.view as unknown as { file?: TFile }).file?.path === file.path) target = l;
    });
    if (!target) return false;
    const leaf: WorkspaceLeaf = target;
    void leaf.openFile(file, { eState: { subpath: hash < 0 ? "" : href.slice(hash) } }).then(() => {
      void this.app.workspace.revealLeaf(leaf);
      // Obsidian 自己的 PDF 阅读器在文件已经打开时只滚动、不画选区高亮（高亮要等页面重新渲染）；
      // 内部接口在就补画一次，没有就算了。PDF++ 自己会画
      type Child = { subpathHighlight?: { type: string; page: number; range: unknown } | null; highlightText?: (page: number, range: unknown) => void };
      const child = (leaf.view as unknown as { viewer?: { child?: Child } }).viewer?.child;
      const h = child?.subpathHighlight;
      if (h?.type === "text" && typeof child?.highlightText === "function") {
        try {
          child.highlightText(h.page, h.range);
        } catch {
          // 内部接口变了：只滚动到位置
        }
      }
    });
    return true;
  }

  /** 抓网页标题；10 秒没回来、出错、不是网页都当没有 */
  private async fetchPageTitle(url: string): Promise<string | null> {
    const fetch = (async () => {
      const res = await requestUrl({ url, method: "GET", throw: false });
      if (res.status >= 400) return null;
      const type = res.headers["content-type"] ?? res.headers["Content-Type"];
      if (type && !/html/i.test(type)) return null;
      const bytes = res.arrayBuffer;
      // 先按 latin1 看一眼开头找 <meta charset>，再用声明的编码解（GBK 的中文网页不少）
      const head = new TextDecoder("latin1").decode(bytes.slice(0, 4096));
      let html: string;
      try {
        html = new TextDecoder(htmlCharset(type, head)).decode(bytes);
      } catch {
        html = new TextDecoder().decode(bytes);
      }
      return titleFromHtml(html);
    })();
    const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 10000));
    try {
      return await Promise.race([fetch, timeout]);
    } catch {
      return null;
    }
  }

  /**
   * 笔记现在的路径。笔记改名、移到别的文件夹时 Obsidian 不重画里面的代码块和嵌入，ctx.sourcePath 一直是渲染时的旧路径：
   * 相对路径的图片、链接、补全按旧位置算，代码块写回找不到文件、改动丢掉。Obsidian 改名时原地改 TFile 的 path，
   * 记住文件对象就能跟着走；找不到文件（白板卡片的 sourcePath 是空的等）照旧用传进来的路径
   */
  livePath(sourcePath: string): () => string {
    const file = this.app.vault.getAbstractFileByPath(sourcePath);
    return file instanceof TFile ? () => file.path : () => sourcePath;
  }

  canvasHost(
    sourcePath: () => string,
    component: Component,
    hoverParent?: HoverParent,
    opts: {
      mapPreview?: boolean;
      extractBranch?: boolean;
      onBeforeExtractOpen?: () => void;
      selfBlocks?: {
        list: () => BlockCandidate[];
        ensureId: (block: BlockCandidate) => string | null;
      };
      selfJump?: (subpath: string) => boolean;
    } = {},
  ): CanvasHost {
    const listHeadings = (path: string) => {
      const file = this.app.metadataCache.getFirstLinkpathDest(path, sourcePath());
      return headingCandidates((file && this.app.metadataCache.getFileCache(file)?.headings) ?? [], stripHeadingForLink);
    };
    const listBlocks = (path: string) => {
      const sp = sourcePath();
      const file = this.app.metadataCache.getFirstLinkpathDest(path, sp);
      if (!file || file.extension !== "md") return [];
      if (opts.selfBlocks && file.path === sp) return opts.selfBlocks.list();
      const hit = this.blockCache.get(file.path);
      if (hit && hit.mtime === file.stat.mtime) return hit.blocks;
      return this.app.vault.cachedRead(file).then((text) => {
        const blocks = extractBlocks(text);
        this.blockCache.set(file.path, { mtime: file.stat.mtime, blocks });
        return blocks;
      });
    };
    const ensureBlockId = (path: string, block: BlockCandidate) => {
      if (block.id) return block.id;
      const sp = sourcePath();
      const file = this.app.metadataCache.getFirstLinkpathDest(path, sp);
      if (!file || file.extension !== "md") return null;
      if (opts.selfBlocks && file.path === sp) return opts.selfBlocks.ensureId(block);
      return (async () => {
        let resolvedId: string | null = null;
        await this.app.vault.process(file, (latest) => {
          const res = applyBlockId(latest, block);
          resolvedId = res.id;
          const fm = /^---\r?\n[\s\S]*?\r?\n---/.exec(latest)?.[0] ?? "";
          if (!res.id || res.text === latest || !isEnhancingFrontmatter(fm)) return res.text;
          resolvedId = plainBlockId(res.id, true);
          return res.text.replace(`^${res.id}`, `^${resolvedId}`);
        });
        this.blockCache.delete(file.path);
        return resolvedId;
      })();
    };
    return {
      // 节点里的 ![[另一张脑图]]：显示成只读预览（预览里的节点再嵌脑图就不展开了，只嵌一层；嵌自己也不展开）
      mapPreview:
        opts.mapPreview === false
          ? undefined
          : (link, el) => {
              const hash = link.indexOf("#");
              const path = hash < 0 ? link : link.slice(0, hash);
              const file = this.app.metadataCache.getFirstLinkpathDest(path, sourcePath());
              if (!file || file.path === sourcePath()) return null;
              if (file.extension !== "xmind" && !(file.extension === "md" && this.isMindMapFile(file.path))) return null;
              const embed = new MindMapEmbed(this, { app: this.app, containerEl: el, sourcePath: sourcePath() }, file, hash < 0 ? "" : link.slice(hash + 1), true);
              component.addChild(embed);
              void embed.loadFile();
              return { dispose: () => component.removeChild(embed), fit: () => embed.fitView() };
            },
      claimKeys: (el, onKey) => {
        // Obsidian 的热键在 window 捕获阶段就处理了，画布自己的 keydown 来不及拦：
        // F2 默认是「重命名文件」，在笔记里嵌入的图上按 F2 会跑去改文件名。
        // 焦点在图里时压一层 Scope 先截下来交给画布，返回 false 让 Obsidian 不再往下处理
        const scope = new Scope(this.app.scope);
        scope.register([], "F2", (ev) => {
          onKey(ev);
          return false;
        });
        // ⌘B / ⌘I / ⌘K 同理：不截的话会交给外面笔记的编辑器去改它自己的选区或插入 []()
        for (const k of ["b", "i", "k"]) {
          scope.register(["Mod"], k, (ev) => {
            onKey(ev);
            return false;
          });
        }
        let pushed = false;
        const pop = () => {
          if (!pushed) return;
          this.app.keymap.popScope(scope);
          pushed = false;
        };
        const onIn = () => {
          if (pushed) return;
          this.app.keymap.pushScope(scope);
          pushed = true;
        };
        const onOut = (ev: FocusEvent) => {
          if (!el.contains(ev.relatedTarget as Node | null)) pop();
        };
        // 捕获阶段先压入画布作用域，保证焦点直接落入内部表格时表格作用域压在更上层
        el.addEventListener("focusin", onIn, true);
        el.addEventListener("focusout", onOut);
        return () => {
          el.removeEventListener("focusin", onIn, true);
          el.removeEventListener("focusout", onOut);
          pop();
        };
      },
      attachTable: (editor) => {
        let scope: Scope | null = null;
        return bindFocusScope(
          editor.root,
          () => {
            if (scope) return;
            scope = new Scope(this.app.scope);
            for (const binding of collectTableHotkeys(this.app as unknown as HotkeyAppLike)) {
              scope.register(binding.modifiers as Modifier[], binding.key, (ev) => dispatchTableHotkey(binding, editor, ev));
            }
            this.app.keymap.pushScope(scope);
          },
          () => {
            if (!scope) return;
            this.app.keymap.popScope(scope);
            scope = null;
          },
        );
      },
      createNoteEditor: (parent, o) => {
        const f = this.app.vault.getAbstractFileByPath(sourcePath());
        // 选中文字浮出格式栏：备注里一律有，不看「选中文字时显示格式栏」这些设置
        if (/^\s*\|.*\|\s*$/m.test(o.text)) this.warnOldTablePlugin();
        return createLiveNoteEditor(this.app, parent, { ...o, file: f instanceof TFile ? f : null, extensions: [noteFormatBarExtension({ bar: () => this.noteBarOptions() })] });
      },
      notePreviewScope: () => {
        const scope = new Component();
        scope.load();
        let child: Component | null = null;
        return {
          render: (el, markdown) => {
            if (child) scope.removeChild(child);
            child = scope.addChild(new Component());
            el.empty();
            void MarkdownRenderer.render(this.app, markdown, el, sourcePath(), child);
          },
          dispose: () => scope.unload(),
        };
      },
      renderNote: (el, markdown) => {
        return MarkdownRenderer.render(this.app, markdown, el, sourcePath(), component).then(() => {
          // 备注里的代码块：MarkdownRenderer 不一定跑高亮，补一次
          const prism = (window as unknown as { Prism?: { highlightAllUnder?: (el: Element) => void } }).Prism;
          if (el.querySelector("pre code[class*=language-]")) prism?.highlightAllUnder?.(el);
          // 连续空格照编辑时的宽度显示（HTML 会并成一个，zhiqiang 12-09）
          keepSpaces(el);
        });
      },
      renderMath: (tex) => {
        if (!this.mathReady) return null;
        try {
          return this.mathCache.get(tex, (t) => renderMath(t, false));
        } catch {
          return null;
        }
      },
      afterRender: () => {
        if (this.mathReady) void finishRenderMath();
      },
      renderPdfCrop: (link, el, onImage) => {
        // 截区是 PDF++ 的写法，Obsidian 自己只会显示整页，没装就退回成链接
        const plugins = (this.app as unknown as { plugins?: { enabledPlugins?: Set<string> } }).plugins;
        if (!plugins?.enabledPlugins?.has("pdf-plus")) return false;
        let done = false;
        const settle = (img: HTMLImageElement) => {
          if (done) return;
          done = true;
          observer.disconnect();
          onImage(img);
        };
        // PDF++ 先放一个占位、渲染好了才换成 <img>（data URL），等图片真正加载完再交回去量尺寸
        const observer = new MutationObserver(() => {
          const img = el.querySelector("img");
          if (!img) return;
          if (img.complete && img.naturalWidth) settle(img);
          else img.addEventListener("load", () => settle(img), { once: true });
        });
        observer.observe(el, { childList: true, subtree: true });
        void MarkdownRenderer.render(this.app, `![[${link}]]`, el, sourcePath(), component);
        return true;
      },
      resolveImage: (link) => {
        if (/^(https?:|data:|app:|blob:)/.test(link)) return link;
        const file = this.app.metadataCache.getFirstLinkpathDest(link.split("#")[0], sourcePath());
        return file ? this.app.vault.getResourcePath(file) : null;
      },
      showMenu: (entries, ev, onClose) => {
        const menu = new Menu();
        if (onClose) menu.onHide(onClose);
        // 二级菜单用的是 Obsidian 自己也在用的 MenuItem.setSubmenu()（不在公开 API 里）；
        // 没有这个方法时把子项平铺开，功能一样
        let canSub = false;
        // 用一个不显示的菜单探一下 MenuItem 有没有 setSubmenu
        new Menu().addItem((item) => {
          canSub = typeof (item as unknown as { setSubmenu?: unknown }).setSubmenu === "function";
        });
        const fill = (m: Menu, list: MenuEntry[]) => {
          for (const e of list) {
            if (e.separator) {
              m.addSeparator();
              continue;
            }
            m.addItem((item) => {
              item.setTitle(e.title ?? "");
              if (e.icon) item.setIcon(e.icon);
              if (e.checked) item.setChecked(true);
              if (e.swatch) {
                const ic = (item as unknown as { iconEl?: HTMLElement }).iconEl;
                if (ic) {
                  ic.addClass("mm-menu-swatch");
                  ic.setCssProps({ "--mm-swatch": e.swatch });
                }
              }
              // 灰掉又写了原因的：不用 setDisabled（点了没反应），看着灰、悬停显示原因、点一下弹提示（手机上没有悬停）
              const why = e.disabled && e.why && !e.submenu ? e.why : null;
              item.setDisabled(!!e.disabled && !why);
              if (why) {
                const dom = (item as unknown as { dom?: HTMLElement }).dom;
                if (dom) {
                  dom.addClass("mm-menu-why");
                  setTooltip(dom, why);
                }
                item.onClick(() => new Notice(why));
                return;
              }
              if (e.submenu) {
                const sub = (item as unknown as { setSubmenu: () => Menu }).setSubmenu();
                fixNestedSubmenu(sub);
                fill(sub, e.submenu);
              } else {
                item.onClick(() => e.run?.());
              }
            });
          }
        };
        fill(menu, canSub ? entries : flattenMenu(entries));
        menu.showAtMouseEvent(ev);
      },
      openTag: (tag) => {
        const search = (this.app as unknown as { internalPlugins: { getPluginById(id: string): { instance?: { openGlobalSearch?: (q: string) => void } } | null } }).internalPlugins.getPluginById("global-search");
        search?.instance?.openGlobalSearch?.(`tag:${tag}`);
      },
      getDraggedFiles: () => {
        const d = (this.app as unknown as { dragManager?: { draggable?: { type?: string; file?: TFile; files?: TFile[] } | null } }).dragManager?.draggable;
        if (!d) return null;
        const files = d.type === "file" && d.file ? [d.file] : d.type === "files" && d.files ? d.files : [];
        return files
          .filter((f): f is TFile => f instanceof TFile)
          .map((f) => ({
            name: f.name,
            basename: f.basename,
            linktext: this.app.metadataCache.fileToLinktext(f, sourcePath()),
            // 图片、视频、音频拖进来是嵌入（显示在节点上），别的文件是链接
            isImage: IMAGE_EXTS.has(f.extension.toLowerCase()) || !!mediaKind(f.name),
          }));
      },
      saveBinary: async (name, data) => {
        // 走 Obsidian 存粘贴附件的入口 app.saveAttachment（Markdown 里粘贴图片也是它）：Custom Attachment Location 这类附件插件
        // 包装它来改名、转格式（#76）。它按当前打开的文件定附件位置，所以只在当前文件就是这篇脑图时用（嵌在别的笔记里时不是）
        const app = this.app as typeof this.app & { saveAttachment?: (name: string, ext: string, data: ArrayBuffer) => Promise<TFile> };
        const dot = name.lastIndexOf(".");
        if (typeof app.saveAttachment === "function" && dot > 0 && this.app.workspace.getActiveFile()?.path === sourcePath()) {
          const saved = await app.saveAttachment(name.slice(0, dot), name.slice(dot + 1), data);
          return this.app.metadataCache.fileToLinktext(saved, sourcePath());
        }
        const path = await this.app.fileManager.getAvailablePathForAttachment(name, sourcePath());
        const file = await this.app.vault.createBinary(path, data);
        return this.app.metadataCache.fileToLinktext(file, sourcePath());
      },
      // gogoga Image 装着、开着：粘贴的图交给它存（命名、转格式、保存位置和 Markdown 模式一致）
      saveImageVia: async (f) => {
        const api = this.imageApi();
        const saved = api?.savePastedFile ? await api.savePastedFile(f, sourcePath()) : null;
        return saved ? this.app.metadataCache.fileToLinktext(saved, sourcePath()) : null;
      },
      imageEditItems: (link, cb) => {
        const api = this.imageApi();
        if (!api?.editItems) return null;
        const file = this.app.metadataCache.getFirstLinkpathDest(link.split("#")[0].split("|")[0], sourcePath());
        if (!file) return [];
        return api.editItems(file, {
          changed: cb.changed,
          annotated: (nf, created) => {
            if (created) {
              // 原图留着（标注图里记着它，还能接着改）：开着「删节点时清理没用的图片」也别把它扔进回收站
              this.janitor.keep(file);
              cb.annotated(this.app.metadataCache.fileToLinktext(nf, sourcePath()));
            }
            else {
              // 覆盖了已有的标注图：链接不变，图重新加载
              api.savedNotice?.(nf);
              cb.changed();
            }
          },
        });
      },
      fileBasename: () => {
        const p = sourcePath();
        const f = this.app.vault.getAbstractFileByPath(p);
        return f instanceof TFile ? f.basename : p.replace(/\.md$/, "").split("/").pop() ?? p;
      },
      notice: (m) => new Notice(m),
      linkTitle: (url) => (this.settings.pasteLinkTitle ? this.fetchPageTitle(url) : null),
      // 工具栏按钮只有图标：提示别让人等（Obsidian 默认要停一会儿才出）
      setTooltip: (el, text, placement, delay) => setTooltip(el, text, { placement, delay: delay ?? 150 }),
      setIcon: (el, name) => setIcon(el, name),
      dailyNote: () => dailyNote(this.app),
      // 节点表格的加密格子：用 gogoga Table 的主密码会话（两边共用主密码、一起锁定）；没装、没开就只能看到 ••••••
      tableSecrets: () => (this.app as unknown as { plugins?: { plugins?: Record<string, { secrets?: SecretBox | null } | undefined> } }).plugins?.plugins?.["gogoga-table"]?.secrets ?? null,
      // 查看备注时的表格也按 gogoga Table 的设置画（编辑时是它画的）：新版本有 styleTable 就交给它，老版本按设置自己写
      styleNoteTable: (root) => {
        type TableSettings = { preset?: string; zebra?: boolean; density?: string; fontSize?: number; align?: string; fullWidth?: boolean; fitCols?: boolean; strictStyle?: boolean; cellPadX?: number; showFullscreenBtn?: boolean };
        const tp = (this.app as unknown as { plugins?: { plugins?: Record<string, { styleTable?: (root: HTMLElement) => void; settings?: TableSettings } | undefined> } }).plugins?.plugins?.["gogoga-table"];
        if (!tp) return;
        if (tp.styleTable) {
          tp.styleTable(root);
          if (typeof tp.settings?.showFullscreenBtn === "boolean") root.classList.toggle("is-no-fs-btn", !tp.settings.showFullscreenBtn);
          return;
        }
        const s = tp.settings;
        if (!s) return;
        if (s.preset) root.dataset.defPreset = s.preset;
        root.dataset.defZebra = s.zebra ? "1" : "";
        if (s.density) root.dataset.defDensity = s.density;
        if (s.fontSize) root.dataset.defFs = String(s.fontSize);
        if (s.align) root.dataset.defAlign = s.align;
        root.dataset.defFull = s.fullWidth ? "1" : "";
        root.dataset.defFit = s.fitCols ? "1" : "";
        root.dataset.defStrict = s.strictStyle ? "1" : "";
        root.classList.toggle("is-no-fs-btn", s.showFullscreenBtn === false);
        if (s.cellPadX && s.cellPadX !== 10 && [4, 6, 8].includes(s.cellPadX)) root.style.setProperty("--ggt-pad-user", `${s.cellPadX}px`);
        root.dispatchEvent(new Event("ggt-restyle"));
      },
      // 节点表格是否显示右上角「全屏查看」按钮：仅跟随 gogoga Table 的对应开关（未装或未启用时默认显示），不套用页面级表格样式
      showTableFullscreenBtn: () => {
        const tp = (this.app as unknown as { plugins?: { plugins?: Record<string, { settings?: { showFullscreenBtn?: boolean } } | undefined> } }).plugins?.plugins?.["gogoga-table"];
        return tp?.settings?.showFullscreenBtn !== false;
      },
      // 节点表格状态列的选项预设（#31，存在 gogoga Table 的设置里）：没装、没开就是 null，节点表格里没有预设，编辑选项照常
      tablePresets: () => {
        const tp = (this.app as unknown as { plugins?: { plugins?: Record<string, { optionPresets?: OptionPreset[]; saveOptionPreset?: (p: OptionPreset) => void } | undefined> } }).plugins?.plugins?.["gogoga-table"];
        return tp?.optionPresets ? { list: tp.optionPresets, save: (p: OptionPreset) => tp.saveOptionPreset?.(p) } : null;
      },
      confirm: (message, ok) => confirmBox(this.app, message, ok, t("customTheme.cancel")),
      extractBranch: opts.extractBranch === false ? undefined : (req) => this.extractBranchFromHost(sourcePath, req, opts.onBeforeExtractOpen),
      listTags: () => Object.keys((this.app.metadataCache as unknown as { getTags?: () => Record<string, number> }).getTags?.() ?? {}).map((x) => x.replace(/^#/, "")),
      openLink: (href, internal, ev) => {
        runOpenLinkIfNonEmpty(href, (target) => {
          if (!internal) {
            window.open(target, "_blank");
            return;
          }
          // ⌘ 点新标签页、⌘⌥ 点右侧分屏……照 Obsidian 的习惯；不按修饰键时按设置
          const mod = Keymap.isModEvent(ev);
          const sp = sourcePath();
          if (!mod && opts.selfJump && sp) {
            const { path, subpath } = parseLinktext(target);
            const dest = path ? this.app.metadataCache.getFirstLinkpathDest(path, sp) : null;
            if (!path || dest?.path === sp) {
              opts.selfJump(subpath);
              return;
            }
          }
          if (!mod && this.revealInOpenPdf(target, sp)) return;
          if (!mod && this.settings.linkReuseOpen && this.revealInOpenLeaf(target, sp)) return;
          void (async () => {
            // 链到还不存在的笔记：按设置「从脑图新建的笔记放在」先建好，再照常打开
            await this.ensureLinkTarget(target, sp);
            if (mod === "split" || (!mod && this.settings.linkOpen === "split")) await this.openInLinkSplit(target, sp);
            else await this.app.workspace.openLinkText(target, sp, mod || (this.settings.linkOpen === "tab" ? "tab" : false));
          })();
        });
      },
      linkContextMenu: (ev, linktext, extra) => {
        const menu = new Menu();
        for (const x of extra)
          menu.addItem((item) => {
            item
              .setSection(x.warning ? "danger" : "action")
              .setTitle(x.title)
              .setIcon(x.icon)
              .onClick(() => x.run());
            if (x.warning) item.setWarning(true);
          });
        // Obsidian 给链接右键用的内部方法：菜单和笔记里一模一样，别的插件加的项也在；没有就只放 extra
        const ws = this.app.workspace as unknown as { handleLinkContextMenu?: (menu: Menu, linktext: string, sourcePath: string) => boolean };
        if (linktext) ws.handleLinkContextMenu?.(menu, linktext, sourcePath());
        menu.showAtMouseEvent(ev);
      },
      deleteLinkedFile: async (linktext) => {
        const file = this.app.metadataCache.getFirstLinkpathDest(linktext, sourcePath());
        return file ? this.app.fileManager.promptForDeletion(file) : false;
      },
      hoverLink: hoverParent
        ? (event, linktext, targetEl) => {
            this.app.workspace.trigger("hover-link", { event, source: HOVER_SOURCE, hoverParent, targetEl, linktext, sourcePath: sourcePath() });
          }
        : undefined,
      listLinkTargets: () =>
        this.app.vault
          .getFiles()
          .sort((a, b) => b.stat.mtime - a.stat.mtime)
          .map((f) => ({
            name: f.extension === "md" ? f.basename : f.name,
            folder: f.parent && f.parent.path !== "/" ? f.parent.path : "",
            linktext: this.app.metadataCache.fileToLinktext(f, sourcePath(), true),
            isNote: f.extension === "md",
          })),
      listHeadings,
      listBlocks,
      ensureBlockId,
      pickNote: (suggested) =>
        new Promise<string | null>((resolve) => {
          new NotePickerModal(this.app, {
            suggested,
            sourcePath: sourcePath(),
            listHeadings,
            listBlocks,
            ensureBlockId,
            onPick: (item) => {
              if (!item) return resolve(null);
              if (item.kind === "link") return resolve(item.target);
              if (!isValidNoteName(item.name)) return resolve(null);
              void this.createLinkedNote(item.name, sourcePath()).then((f) => resolve(f ? f.basename : null));
            },
          }).open();
        }),
    };
  }

  /** 仅预览「新建的思维导图放在」的目标文件夹路径，不在弹窗取消前创建目录 */
  private previewNewMapFolderPath(active: TFile | null): string {
    const fallback = this.app.fileManager.getNewFileParent(active?.path ?? "").path;
    const mode = this.settings.newMapFolder;
    if (mode === "current") return active?.parent?.path ?? fallback;
    if (mode !== "custom") return fallback;
    const path = normalizePath(this.settings.newMapFolderPath.trim() || "/");
    if (path === "/") return "/";
    const hit = this.app.vault.getAbstractFileByPath(path);
    if (hit instanceof TFolder) return hit.path;
    if (hit) return fallback;
    return path;
  }

  private async extractBranchFromHost(
    sourcePath: () => string,
    req: ExtractBranchRequest,
    onBeforeOpen?: () => void,
  ): Promise<ExtractBranchHostResult | null> {
    const sp = sourcePath();
    const abstract = sp ? this.app.vault.getAbstractFileByPath(sp) : null;
    const sourceFile = abstract instanceof TFile ? abstract : null;
    const previewFolder = this.previewNewMapFolderPath(sourceFile);
    const existsIn = (dirPath: string, base: string) =>
      !!this.app.vault.getAbstractFileByPath(normalizePath(formatExtractTargetPath(dirPath, base)));
    const suggestedName = suggestExtractFileName(req.node.text, t("newFile.baseName"));

    const choice = await new Promise<ExtractModalResult | null>((resolve) => {
      new ExtractBranchModal(this.app, {
        suggestedName,
        folderPath: previewFolder,
        exists: (cand) => existsIn(previewFolder, cand),
        defaultOpenAfter: true,
        onSubmit: resolve,
      }).open();
    });
    if (!choice) return null;

    const folder = await this.newMapFolder(sourceFile);
    const uniqueName = resolveUniqueFileName(choice.fileName, (cand) => existsIn(folder.path, cand));
    const targetPath = normalizePath(formatExtractTargetPath(folder.path, uniqueName));
    const { metadataCache } = this.app;
    const moved = buildExtractedMarkdown({
      node: req.node,
      sourceFrontmatter: req.sourceFrontmatter,
      fileName: uniqueName,
      listIcon: this.settings.listIcon,
      // 「只把标题当节点」时列表是备注：一律写成标题，不然新图只剩一个节点
      newMapFormat: this.settings.headingsOnly ? "heading" : this.settings.newMapFormat,
      removing: choice.action === "delete",
      style: {
        maxHeadingLevel: this.settings.headingsOnly ? maxHeading() : this.settings.maxHeadingLevel,
        indent: indentString(this.settings.indent),
        quoteListNotes: this.settings.quoteListNotes,
      },
    });

    const movedRoot = parseMarkdown(moved, { fallbackTitle: uniqueName, ...this.rootRule() }).root;
    const movedIds = collectBlockIds(moved);
    const content = rebaseLinks(moved, {
      retarget: (path, wiki) => {
        const dest = metadataCache.getFirstLinkpathDest(path, sp);
        if (!dest || metadataCache.getFirstLinkpathDest(path, targetPath) === dest) return null;
        return wiki ? metadataCache.fileToLinktext(dest, targetPath, true) : dest.path;
      },
      hasSubpath: (sub) => (sub.startsWith("#^") ? movedIds.has(sub.slice(2).toLowerCase()) : !!findSubpathNode(movedRoot, sub)),
      source: sourceFile ? { wiki: metadataCache.fileToLinktext(sourceFile, targetPath, true), md: sourceFile.path } : null,
    });

    let created: TFile;
    try {
      created = await this.app.vault.create(targetPath, content);
    } catch (e) {
      new Notice(t("notice.extractFailed", { error: (e as Error).message }));
      return null;
    }

    const linkText = this.app.fileManager.generateMarkdownLink(created, sp);
    return {
      action: choice.action,
      linkText,
      path: created.path,
      open: async () => {
        if (!choice.openAfter) return;
        onBeforeOpen?.();
        const leaf = this.app.workspace.getLeaf("tab");
        await leaf.setViewState({ type: VIEW_TYPE_MINDMAP, state: { file: created.path }, active: true });
      },
    };
  }

  /** 新建思维导图放在哪个文件夹（设置「新建的思维导图放在」）；指定的文件夹建不了就退回 Obsidian 的新文件位置 */
  private async newMapFolder(active: TFile | null): Promise<TFolder> {
    const fallback = this.app.fileManager.getNewFileParent(active?.path ?? "");
    const mode = this.settings.newMapFolder;
    if (mode === "current") return active?.parent ?? fallback;
    if (mode !== "custom") return fallback;
    const path = normalizePath(this.settings.newMapFolderPath.trim() || "/");
    if (path === "/") return this.app.vault.getRoot();
    const hit = this.app.vault.getAbstractFileByPath(path);
    if (hit instanceof TFolder) return hit;
    if (hit) return fallback;
    try {
      return await this.app.vault.createFolder(path);
    } catch {
      return fallback;
    }
  }

  /** 从脑图新建的笔记放在哪个文件夹（设置「从脑图新建的笔记放在」）；要建的文件夹建不了就退回 Obsidian 的新文件位置 */
  private async newNoteFolder(sourcePath: string): Promise<TFolder> {
    const fallback = this.app.fileManager.getNewFileParent(sourcePath);
    const mode = this.settings.newNoteFolder;
    if (mode === "default") return fallback;
    const map = this.app.vault.getAbstractFileByPath(sourcePath);
    const parent = map instanceof TFile ? map.parent : null;
    let path = "";
    if (mode === "map") path = parent?.path ?? "/";
    else if (mode === "mapSub") path = map instanceof TFile ? joinPath(parent?.path ?? "", map.basename) : "";
    else path = normalizePath(this.settings.newNoteFolderPath.trim() || "/");
    if (!path) return fallback;
    if (path === "/") return this.app.vault.getRoot();
    const hit = this.app.vault.getAbstractFileByPath(path);
    if (hit instanceof TFolder) return hit;
    if (hit) return fallback;
    try {
      return await this.app.vault.createFolder(path);
    } catch {
      return fallback;
    }
  }

  /**
   * 点到还不存在的笔记链接：设置选了别的位置时，先在那里建好空笔记，Obsidian 再按名字找到它打开。
   * 跟随 Obsidian 时不管（交给 Obsidian 照常新建）；链接写了文件夹路径、或者链的不是 Markdown 时也不管
   */
  private async ensureLinkTarget(href: string, sourcePath: string): Promise<void> {
    if (this.settings.newNoteFolder === "default") return;
    const { path } = parseLinktext(href);
    if (!path || path.includes("/") || this.app.metadataCache.getFirstLinkpathDest(path, sourcePath)) return;
    const ext = /\.([^./]+)$/.exec(path)?.[1];
    if (ext && ext.toLowerCase() !== "md") return;
    const name = path.replace(/\.md$/i, "");
    const folder = await this.newNoteFolder(sourcePath);
    const file = joinPath(folder.path, `${name}.md`);
    if (this.app.vault.getAbstractFileByPath(file)) return;
    try {
      await this.app.vault.create(file, "");
    } catch (e) {
      new Notice(t("notice.createNoteFailed", { error: (e as Error).message }));
    }
  }

  /**
   * 设置「链接的笔记已经开着时直接跳到那里」：链到的笔记在别的标签页、分屏里开着（脑图优先），就在那里跳到链到的位置，不再开一个。
   * 同一组标签页里的（切过去就看不到脑图了）焦点跟过去；别的分屏里的，焦点按「分屏打开链接后把焦点放到笔记」走
   */
  private revealInOpenLeaf(href: string, sourcePath: string): boolean {
    const { path, subpath } = parseLinktext(href);
    if (!path) return false;
    const file = this.app.metadataCache.getFirstLinkpathDest(path, sourcePath);
    if (!file) return false;
    const origin = this.app.workspace.getActiveViewOfType(ItemView)?.leaf;
    // 链到自己这篇（[[本篇#标题]]）：留在原地，照常滚过去
    if ((origin?.view as { file?: TFile } | undefined)?.file?.path === file.path) return false;
    const open: WorkspaceLeaf[] = [];
    this.app.workspace.iterateAllLeaves((l) => {
      if (l !== origin && (l.view as { file?: TFile }).file?.path === file.path) open.push(l);
    });
    const leaf = open.find((l) => l.view.getViewType() === VIEW_TYPE_MINDMAP) ?? open[0];
    if (!leaf) return false;
    void this.app.workspace.revealLeaf(leaf);
    if (subpath) leaf.view.setEphemeralState({ subpath });
    if (origin && leaf.parent !== origin.parent) this.focusAfterLinkSplit(origin, leaf);
    else this.app.workspace.setActiveLeaf(leaf, { focus: true });
    return true;
  }

  /** 在右侧分屏打开链接以后，焦点放哪：设置打开时给笔记，否则回到脑图（方便接着加节点） */
  private focusAfterLinkSplit(origin: WorkspaceLeaf | undefined, leaf: WorkspaceLeaf): void {
    if (this.settings.linkFocusNote) this.app.workspace.setActiveLeaf(leaf, { focus: true });
    else if (origin) this.app.workspace.setActiveLeaf(origin, { focus: true });
  }

  /** 从节点新建笔记：按设置放在对应的文件夹，已存在就直接复用，并在右侧分栏打开 */
  private async createLinkedNote(name: string, sourcePath: string): Promise<TFile | null> {
    const folder = await this.newNoteFolder(sourcePath);
    const path = joinPath(folder.path, `${name}.md`);
    let file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) {
      try {
        file = await this.app.vault.create(path, "");
      } catch (e) {
        new Notice(t("notice.createNoteFailed", { error: (e as Error).message }));
        return null;
      }
    }
    if (!(file instanceof TFile)) return null;
    const origin = this.app.workspace.getActiveViewOfType(ItemView)?.leaf;
    const leaf = this.linkSplit(origin);
    await leaf.openFile(file, { active: false });
    // 新笔记在右侧打开；焦点默认留在脑图上，方便继续加节点
    this.focusAfterLinkSplit(origin, leaf);
    return file;
  }

  /** 上次从脑图打开链接用的右侧分屏：还开着就接着用，免得每点一个链接多分一屏 */
  private linkLeaf: WorkspaceLeaf | null = null;

  private linkSplit(origin?: WorkspaceLeaf): WorkspaceLeaf {
    let alive = false;
    const prev = this.linkLeaf;
    if (prev && prev !== origin) this.app.workspace.iterateAllLeaves((l) => (alive ||= l === prev));
    if (alive && prev) return prev;
    const leaf = this.app.workspace.getLeaf("split", "vertical");
    this.linkLeaf = leaf;
    return leaf;
  }

  /** 在右侧分屏里打开链接，焦点留在脑图上 */
  private async openInLinkSplit(href: string, sourcePath: string): Promise<void> {
    const origin = this.app.workspace.getActiveViewOfType(ItemView)?.leaf;
    const { path, subpath } = parseLinktext(href);
    const file = this.app.metadataCache.getFirstLinkpathDest(path, sourcePath);
    // 还没建的笔记：交给 Obsidian 照常处理（它会新建），在新分屏里打开
    if (!file) {
      await this.app.workspace.openLinkText(href, sourcePath, "split");
      return;
    }
    const leaf = this.linkSplit(origin);
    await leaf.openFile(file, { active: false, eState: subpath ? { subpath } : undefined });
    this.focusAfterLinkSplit(origin, leaf);
  }
}

interface BlockTarget {
  /** 宿主笔记现在的路径（笔记改名、移动后跟着变） */
  sourcePath: () => string;
  /** 宿主笔记；白板卡片里的块没有 */
  file: TFile | null;
  hint: BlockHint | null;
  card: { canvas: { requestSave(): void }; node: { text: string; setText(text: string): void } } | null;
  view: MarkdownView | null;
}

interface BlockState {
  view: { tx: number; ty: number; k: number } | null;
  /** 记下的视口是自动适应出来的（没手动拖过、缩放过） */
  viewAuto: boolean;
  /** 下一次重画是编辑写回引起的：接着用记下的视口 */
  keepView: boolean;
  selected: string | null;
  activeGroup?: ActiveGroupPath | null;
  editable: boolean;
  /** 重新渲染前画布有焦点：新画布接着拿焦点，键盘操作不断 */
  focused: boolean;
  resumeChild?: { parent: string; source: string };
  history: History;
  /** 最近一次对应的代码块原文，用于前文增删代码块时按内容对齐槽位 */
  lastSource: string;
  /** 工具栏上切换过的「备注展开」、单条备注收起 / 固定 / 大小（#75：切阅读 / 编辑、重新渲染后不再全部展开回去） */
  notesExpanded?: boolean;
  noteCards?: NoteCards;
}

function joinPath(folder: string, name: string): string {
  return folder && folder !== "/" ? `${folder}/${name}` : name;
}

/**
 * Obsidian（1.15.1）的二级菜单里再套子菜单时，开着一个三级菜单就切不到另一个：Menu.openSubmenu 里
 * `parentMenu.selected !== this.parentMenu.items.indexOf(e)` 拿二级菜单的项去父菜单里找下标，永远是 -1，
 * 直接 return —— 旧的不关、新的不开，看着像卡住（「更多」里的拆成子节点、分支结构、文字颜色之间来回移）。
 * 第一层菜单没有 parentMenu，不受影响。这里给我们建的二级菜单换掉打开子菜单的两个方法：要开的不是现在这个就先关掉，
 * 再交给原来的逻辑；延迟和原来一样 250ms。都是内部方法，拿不到就不动
 */
function fixNestedSubmenu(menu: Menu): void {
  type Item = { submenu?: Menu; disabled?: boolean };
  type Soon = ((item: Item) => void) & { cancel: () => void };
  const m = menu as unknown as { openSubmenu?: (item: Item) => void; openSubmenuSoon?: Soon; closeSubmenu?: () => void; currentSubmenu?: Menu | null };
  const open = m.openSubmenu;
  const close = m.closeSubmenu;
  if (typeof open !== "function" || typeof close !== "function" || typeof m.openSubmenuSoon?.cancel !== "function") return;
  const fixed = (item: Item) => {
    if (m.currentSubmenu && item.submenu && m.currentSubmenu !== item.submenu && !item.disabled) close.call(menu);
    open.call(menu, item);
  };
  let timer = 0;
  const soon = ((item: Item) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fixed(item), 250);
  }) as Soon;
  soon.cancel = () => window.clearTimeout(timer);
  m.openSubmenu = fixed;
  m.openSubmenuSoon = soon;
}
