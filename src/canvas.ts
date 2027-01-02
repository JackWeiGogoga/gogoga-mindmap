/**
 * 画布：把树渲染成 HTML 节点 + SVG 连线，负责平移缩放、选择（多选/框选）、拖拽换父、
 * 内联编辑、备注编辑、键盘操作。不依赖 obsidian 模块，浏览器调试页和代码块渲染器共用。
 */

import { imagePosOf, layoutImageSide, withImagePos, type ImagePos } from "./img-side";
import { boxGap, dragEdgePath, dropLink, nearReach } from "./drop-near";
import { childSide, dropSlot, nodeZone, sideBranchZone, slotGaps } from "./drop-slot";
import { anchorMap, crossCovered, crossProblem, ownerStructure, type PlacedCross } from "./cross-summary";
import {
  DEFAULT_SUMMARY_RANGE_STYLE,
  liveRangeRect,
  pickCrossTarget,
  pickSiblingIndex,
  rangeZoomScale,
  resolveRangeEnds,
  SUMMARY_FRAME_PAD,
  summaryFrameBounds,
  unionBounds,
  type CrossCandidate,
  type SiblingSlot,
  type SummaryRangeStyle,
} from "./summary-range";
import { tablePan } from "./table-pan";
import { BAR_MARGIN, dragBar, fromFraction, inBarZone, nearestEdge, toFraction } from "./bar-drag";
import { SETTLE_STEP, settleWatch } from "./settle";
import { type BlockCandidate, completeLinkTail, type HeadingCandidate, linkInput, rankBlocks, rankHeadings, rankLinkTargets } from "./link-rank";
import { progressLabel, taskProgress, type TaskProgressMode } from "./task-progress";
import { foldBadgeText, foldCountOf, type FoldCountMode } from "./fold-count";
import { type ImageViewer, openImageViewer } from "./image-viewer";
import { FREE_GAP, freeOffset, splitLayout } from "./free-space";
import { centerAt, minimapScale, minimapShown, toMini, viewRect, type MinimapMode } from "./minimap-core";
import { clickNode, frameView, presentKey, presentLook, presentProgress, presentRoute, presentSwipe, reanchor, startState, step as presentStep, type PresentAction, type PresentState } from "./present-core";
import { noteCardParts, type NoteCardFilter } from "./note-filter";
import { computeCardEditorFit, computePopoverResize, isCardOverflowing, nextUserScrolled } from "./card-editor-fit";
import { clampEmbeddedPan, computeMarqueeGeometry, intersectsWorldBox, pickPrimaryId } from "./marquee-core";
import { BUILD_BATCH, buildOrder, DENSE_NODES, estimateSize, FLIGHT_MAX_NODES, flightView, hashKey, KEEP_EXTRA, MAX_DOM_NODES, needsRefresh, pickAnchor, selectWindow, SizeStore, TRIM_BATCH, VIRTUAL_THRESHOLD, type Placed as VPlaced, type Rect as VRect, type TierMetrics, type View as VView } from "./virtual-core";
import {
  addChild,
  addSibling,
  addRootSibling,
  applyBranchSide,
  attachSubtree,
  createNode,
  findByPath,
  insertIndexForSide,
  isAncestor,
  kindForNewChild,
  MindDoc,
  MindNode,
  moveNode,
  boxGroups,
  GroupKind,
  groupLimits,
  groupRange,
  insertParents,
  setGroupRange,
  shrinkGroupsAround,
  NODE_MAX_WIDTH,
  NODE_MIN_WIDTH,
  pathOf,
  removeNode,
  removeNodeKeepChildren,
  summaryGroups,
  visibleChildren,
  Relation,
  BOX_ANCHOR_RE,
  FRAME_ANCHOR_RE,
  SUMMARY_ANCHOR_RE,
  XSUMMARY_ANCHOR_RE,
  eachRelEnd,
  endHolder,
  handBoxOver,
  keepGroups,
  handSummaryOver,
  isNodeInDoc,
  pruneRels as pruneDocRels,
  type RelEnd,
  type RelEndKind,
  type RelHolder,
  type Boundary,
  type Summary,
  walkAll,
  walkMap,
  isFloatTopic,
  isSummaryTopic,
  BRANCH_LAYOUTS,
  type BranchLayout,
  ownLayout,
  clearFloat,
  addFrame,
  frameMembers,
  removeFrame,
  setFrameTitle,
  topicsOf,
  visibleTopics,
  fixTopics,
  hideNode,
  countHidden,
  numberLabel,
  numStyleOf,
  NUM_STYLES,
  type NumStyle,
  type NodeSide,
  inheritsHierarchy,
  continueHierarchy,
  orderedBullet,
  stripTypedNumbers,
  TYPED_NUMBER_RE,
  typedNumberApplies,
  allChildren,
  type RelShape,
  REL_SHAPES,
  type RelArrow,
  REL_ARROWS,
  type RelStroke,
  REL_STROKES,
  BORDER_WIDTHS,
  DEFAULT_BORDER_WIDTH,
} from "./model";
import {
  allSpines,
  BOX_PAD,
  frameBounds,
  braceMapPath,
  branchStructure,
  floatDefault,
  Bounds,
  CALLOUT_GAP,
  DEFAULT_LAYOUT,
  edgeGeometry,
  type EdgeGeometry,
  fishGaps,
  ribGeometry,
  isFishbone,
  edgePath,
  plainStructure,
  rootGap,
  isTimeline,
  settleSides,
  isTimelineH,
  layoutMap,
  type LayoutArgs,
  LayoutOptions,
  LayoutResult,
  Placed,
  relGeometry,
  relOffset,
  relOrigins,
  Segment,
  type Spine,
  PlacedCallout,
  PlacedNote,
  PlacedSummary,
  type PlacedBox,
  Size,
  Structure,
  STRUCTURES,
  relayoutFloats,
} from "./layout";
import { readableOn, selectionToneOn } from "./panel-colors";
import { outerBox, panelFrame, type PanelRole, panelRoles, solidBox } from "./layout-panels";
import { type CellSizing, isTable, tableColumn } from "./layout-table";
import { panelDrop, panelStep } from "./panel-geometry";
import { dropEmptyColors, type InlineFormat } from "./format";
import { dispatchTableInlineFormat } from "./table-hotkeys";
import { applyFormat } from "./format-apply";
import { formatLines } from "./note-lines";
import { linkInLiveNote, type LiveNoteEditor, type LiveNoteEditorOptions } from "./live-note-editor";
import { type ColorKind, type ColorMemory, createColorSplit, createPalette, paintColor, pushRecent, refreshColorSplit, THEME_HIGHLIGHT } from "./color-palette";
import { colorName, colorNamesNow, legendEntries, type NamedColorKind } from "./color-names";
import { colorFormat, createFormatBar, highlightFormat } from "./format-bar";
import { colorTitle, formatBarText } from "./format-bar-text";
import { InlineEditor, measureTextOrigin } from "./inline-editor";
import { adjustClickPoint, normalizeEditCaret, resolveInitialEditCaret, resolveSwallowSecondTap, type EditCaretMode, type EditCaretPoint, type InitialEditCaret } from "./edit-caret";
import {
  fromEditableText,
  getImageMaxWidth,
  FRAME_DEFAULT_H,
  FRAME_DEFAULT_W,
  FRAME_MAX,
  FRAME_MIN,
  IMAGE_MIN_WIDTH,
  isAnswerMarker,
  isAnswer,
  MARKER_GROUPS,
  plainText,
  renderInline,
  setFrameSize,
  setImageWidth,
  mapSize,
  setMapSize,
  MAP_MAX_H,
  MAP_MAX_W,
  MAP_MIN_H,
  MAP_MIN_W,
  splitMarkers,
  taskState,
  toEditableText,
  toggleMarker,
  applyTask,
  toggleTask,
  wikilinkOf,
  linkRange,
  linkWholeText,
  unlinkText,
  noteSearchText,
  clozeSelector,
  isReciteBold,
  setReciteBold,
  edgeNbspToSpaces,
  edgeSpacesToNbsp,
  mapLines,
} from "./inline";
import { togglePunct, unwrapPunct, wrapPunct } from "./recite-punct";
import { baseThemeOf, BRANCH_COLOR_COUNT, EdgeOptions, EdgeStyle, isThemeName, isUnderlineAt, resolveTheme, ThemeId, themeIds, themeLabel, themeShortLabel } from "./theme";
import { Key, paletteText, t } from "./i18n";
import { alignedTiers, CANVAS_COLORS, canvasColor, darkVariant, tierOf } from "./custom-theme";
import { clampCard, NOTE_CARD_MAX, type NoteCards, type NoteCardState } from "./state";
import { JumpHistory, type JumpSpot, resolveJumpTarget, sameJumpSpot } from "./jump-history";
import { TableEditor, type EditorHost } from "./table/editor/editor";
import { assignReviewIds, deckIdOf, newReviewId, REVIEW_KEY, reviewBranches } from "./review/mindmap-cards";
import { FONT_SIZES, type Table } from "./table/core/table";
import type { SecretBox } from "./table/core/secret-box";
import type { OptionPreset } from "./table/core/options";
import { type BarItem, isSep, mergeLayout, NODEBAR_DEFAULT, TOOLBAR_DEFAULT, visibleSeps } from "./bar-layout";
import { isWebUrl, linkDestination } from "./paste-link";
import { spotInSource } from "./note-spot";
import { addTable, extractNoteTable, moveNoteText, moveTableNote, noteOnlyTable, noteRest, noteTable, pastedTable, resolveNoteTableIndices, splitNoteTables, tableSource, withoutTable, withTable } from "./node-table";
import { moveImageWithin, putImage, type Side, takeImage } from "./node-carry";
import { type CustomSplit, type SplitRule, splitText } from "./split";
import { splitAtCaret } from "./caret-split";
import {
  applyOriginalAfterExtract,
  extractBranchProblem,
  type ExtractOriginalAction,
} from "./extract-branch";
import { arrangeMenu, type MenuPlace, MORE_SLOT, tidySeparators } from "./menu-layout";
import { calloutFromMarker, calloutToMarker, COLOR_NAMES, setFrontmatterValue, canConvertAll, convertAllKinds, convertLevelKind, MARKER_RE, newBlockId, summaryFromMarker, summaryToMarker, NO_FILL, normalizeNote, parseClipboard, serializeCopiedNodes, subtreeToList, unescapeNote, unquoteMarkerHtml } from "./markdown";
import { maxHeading } from "./heading-limit";
import { anchorOf, clampPopover, linkSegment, placeByAnchor, popoverZoom, type PopRect } from "./note-popover-drag";
import { BLOCKING_OVERLAY_SELECTOR, NoteHoverController, type PopoverMode } from "./note-hover-core";
import { bindNoteBodyInteractions } from "./note-link";

export interface CanvasHost {
  /** 嵌入的图拿到焦点时，截下会和画布按键撞车的 Obsidian 全局热键交给 onKey；返回注销函数 */
  claimKeys?: (el: HTMLElement, onKey: (ev: KeyboardEvent) => void) => () => void;
  /** 焦点进入节点表格或备注表格时压入快捷键作用域，返回卸载函数 */
  attachTable?: (editor: TableEditor) => () => void;
  /** 渲染节点备注（Obsidian 里用 MarkdownRenderer），缺省为纯文本 */
  renderNote?: (el: HTMLElement, markdown: string) => void | Promise<void>;
  /**
   * 分栏预览用：一个单独的渲染作用域，反复 render 时前一次的渲染随即释放，弹窗关掉时 dispose。
   * 不给就没有分栏预览
   */
  notePreviewScope?: () => { render: (el: HTMLElement, markdown: string) => void; dispose: () => void };
  /** 编辑备注用 Obsidian 自己的实时预览编辑器（所见即所得）；建不起来返回 null，画布退回普通输入框 */
  createNoteEditor?: (parent: HTMLElement, o: Omit<LiveNoteEditorOptions, "file">) => LiveNoteEditor | null;
  openLink?: (href: string, internal: boolean, ev: MouseEvent) => void;
  /** 内部链接悬停：Obsidian 用来弹页面预览 */
  hoverLink?: (ev: MouseEvent, linktext: string, targetEl: HTMLElement) => void;
  /**
   * 右键链接、图片：弹出 Obsidian 原生的链接菜单（新标签页打开、重命名、移动……）。extra 是放在最前面的额外项。
   * linktext 为空时只放 extra
   */
  linkContextMenu?: (ev: MouseEvent, linktext: string, extra: { title: string; icon: string; warning?: boolean; run: () => void }[]) => void;
  /** 用 Obsidian 自己的确认框删掉链接指向的文件；删了返回 true */
  deleteLinkedFile?: (linktext: string) => Promise<boolean>;
  /** 让用户挑一篇笔记（或新建），返回笔记名；取消返回 null */
  pickNote?: (suggested: string) => Promise<string | null>;
  /** 渲染 $…$ 公式 */
  renderMath?: (tex: string) => HTMLElement | null;
  /** 一批节点渲染完之后（Obsidian 用来 finishRenderMath） */
  afterRender?: () => void;
  /** 把图片链接解析成 src */
  resolveImage?: (link: string) => string | null;
  /**
   * 节点里的 `![[另一张脑图]]`：链接指向脑图笔记或 .xmind 时，往 el 里挂一张只读预览，返回卸载函数；不是脑图返回 null
   */
  mapPreview?: (link: string, el: HTMLElement) => { dispose: () => void; fit: () => void } | null;
  /** PDF 截区（PDF++ 的 #rect=）：画进 el，图片好了交回 onImage；画不了返回 false */
  renderPdfCrop?: (link: string, el: HTMLElement, onImage: (img: HTMLImageElement) => void) => boolean;
  /** 原生右键菜单（Obsidian 的 Menu）；没有就用画布自带的 */
  /** onClose：菜单关掉时调用（画布借此在菜单开着时藏起节点浮动工具栏） */
  showMenu?: (entries: MenuEntry[], ev: MouseEvent, onClose?: () => void) => void;
  /** 点了 #标签 */
  openTag?: (tag: string) => void;
  /** 正在被拖进来的 vault 文件（Obsidian 内部拖拽没有标准 dataTransfer） */
  getDraggedFiles?: () => DroppedFile[] | null;
  /** 把二进制存成附件，返回可用于 ![[…]] 的链接文字 */
  saveBinary?: (name: string, data: ArrayBuffer) => Promise<string>;
  /**
   * 粘贴、拖入、插入的图片交给 gogoga Image 存（按它的命名、转格式、保存位置，和 Markdown 模式里粘贴一样），
   * 返回 ![[…]] 用的链接文字；没装、没启用、关了它的「粘贴时处理」返回 null，脑图照自己的方式存
   */
  saveImageVia?: (file: File) => Promise<string | null>;
  /**
   * 节点里这张图的编辑项（gogoga Image 提供：裁剪旋转、标注、调整原图尺寸、透视校正、恢复编辑前的版本）。
   * null = 图片插件没装或没启用；[] = 这张图不能编辑（找不到文件、GIF/SVG 等）。
   * changed：图片文件改了；annotated：标注另存了新图，给出新图的链接文字
   */
  imageEditItems?: (link: string, cb: { changed: () => void; annotated: (linktext: string) => void }) => { title: string; icon: string; run: () => void }[] | null;
  /** 编辑节点时输入 [[ 弹出的候选：vault 里的文件，按最近修改排序 */
  listLinkTargets?: () => LinkTarget[];
  /** 输入 [[笔记# 时的候选：这篇笔记的标题，path 是空串就是当前笔记 */
  listHeadings?: (path: string) => HeadingCandidate[];
  /** 输入 [[笔记^ / [[笔记#^ / [[#^ / [[^ 时的候选块；path 是空串表示当前笔记 */
  listBlocks?: (path: string) => BlockCandidate[] | Promise<BlockCandidate[]>;
  /** 为无 ^id 的目标块生成并写回 ^id（已有则直接复用）；失败或找不到目标块返回 null */
  ensureBlockId?: (path: string, block: BlockCandidate) => string | null | Promise<string | null>;
  /** 当前文件名（不含扩展名），复制节点链接用 */
  fileBasename?: () => string;
  notice?: (message: string) => void;
  /** 编辑时粘贴网页地址，抓它的标题（设置里关着就返回 null，照常粘地址） */
  linkTitle?: (url: string) => Promise<string | null> | null;
  /** 在元素里放图标（Obsidian 的 setIcon）：节点里的表格编辑器用 */
  setIcon?: (el: HTMLElement, name: string) => void;
  /** 库里已有的标签（不带 #）：节点表格的格子里输入 # 时补全 */
  listTags?: () => string[];
  /** 节点表格的日期列写成 [[日记]] 时：按日记插件的日期格式写名字、读名字 */
  dailyNote?: () => { name(v: { y: number; m: number; d: number }): string; parse(name: string): { y: number; m: number; d: number } | null };
  /** 用宿主的样式显示提示（Obsidian 的 setTooltip）；没有就退回原生 title */
  setTooltip?: (el: HTMLElement, text: string, placement: TooltipPlacement, delay?: number) => void;
  /** 节点表格的加密格子：用 gogoga Table 的主密码会话（装着才有；没有就只显示 ••••••，不能解锁） */
  tableSecrets?: () => SecretBox | null;
  /** 节点表格状态列的选项预设：gogoga Table 设置里的（装着才有；没有返回 null，节点表格里就没有预设） */
  tablePresets?: () => { list: OptionPreset[]; save: (p: OptionPreset) => void } | null;
  /**
   * 给查看备注时画的表格套上 gogoga Table 设置里的默认值（文字大小、对齐、样式……）：编辑备注时表格是它画的、带着这些设置，
   * 查看时不套，两边就不一样大、进编辑跳一下（zhiqiang）。没装、没开就什么都不做
   */
  styleNoteTable?: (root: HTMLElement) => void;
  /** 节点表格是否显示右上角「全屏查看」按钮（未提供或返回非 false 时默认显示） */
  showTableFullscreenBtn?: () => boolean;
  /** 确认框（把加密格子解密成明文之前问一下） */
  confirm?: (message: string, ok: string) => Promise<boolean>;
  /** 把选中分支拆分为新建脑图文件；不提供则隐藏/禁用入口（例如只读嵌入） */
  extractBranch?: (req: ExtractBranchRequest) => Promise<ExtractBranchHostResult | null>;
}

export interface ExtractBranchRequest {
  node: MindNode;
  doc: MindDoc;
  sourceFrontmatter: string;
}

export interface ExtractBranchHostResult {
  action: ExtractOriginalAction;
  linkText: string;
  path: string;
  open: () => Promise<void>;
}

export type TooltipPlacement = "top" | "right" | "bottom" | "left";

export interface LinkTarget {
  /** 列表里显示的名字 */
  name: string;
  /** 所在文件夹，帮着区分重名 */
  folder: string;
  /** 写进 [[ ]] 的文字 */
  linktext: string;
  /** Markdown 笔记；匹配程度一样时排在图片等附件前面 */
  isNote: boolean;
}

export interface MenuEntry {
  title?: string;
  icon?: string;
  disabled?: boolean;
  /** 灰掉的原因：悬停显示，点一下弹提示（灰着不说原因，会被当成功能坏了、要付费） */
  why?: string;
  checked?: boolean;
  /** 颜色菜单：图标涂成这个颜色（算好的 CSS 颜色，菜单在脑图外面，拿不到 --mm-c-* 变量） */
  swatch?: string;
  run?: () => void;
  separator?: boolean;
  /** 二级菜单；host 拿不到二级菜单时平铺在这一项的位置 */
  submenu?: MenuEntry[];
  /** 节点右键菜单里能挪位置的项（见 menu-layout.ts） */
  id?: string;
}

/** 背诵模式的开关：bold 加粗也遮，punct 只留标点；set 改设置并让所有脑图跟着变 */
export interface ReciteOptions {
  bold(): boolean;
  punct(): boolean;
  set(key: "bold" | "punct", on: boolean): void;
}

/** 间隔复习的宿主接口：数字由宿主异步算好，画布同步取 */
export interface ReviewHooks {
  /** 今天到期的卡挂在哪些节点（rv）、这张图今天一共要复习几张；还没算好返回 null */
  due(): { ids: Set<string>; count: number } | null;
  /** 这个分支（节点路径）下今天要复习几张 */
  dueIn(path: string): number;
  /** 打开复习：null 是整张图，否则只复习这个分支 */
  study(branchPath: string | null): void;
  /** 加入、移出复习了：宿主重算数字 */
  changed(): void;
  /** 小绿点开着没有 */
  dots(): boolean;
  /** 这篇笔记以前用过的牌组 id：移出复习再加回来时沿用，排期接着用 */
  previousDeck(): string | null;
  suspended(reviewId: string): boolean;
  unsuspend(reviewId: string): void;
}

/** 原地复习（在脑图里一道道过）：排期由宿主管，画布只管遮、揭开、选中、画按钮 */
export interface MapReviewDriver {
  /**
   * 下一张。card：卡片挂的节点（rv）和类型、底栏的三个数（current 是正在出的这张属于哪一类）。
   * 没有了返回 done：wait 是学习中下一张到点的时刻（没有为 null），note 是学完的小结
   */
  next():
    | { reviewId: string; kind: "cloze" | "choice" | "answer"; counts: [number, number, number]; current: 0 | 1 | 2 }
    | { done: true; wait: number | null; note: string };
  /** 翻面后四个按钮上方的间隔文字 */
  intervals(): [string, string, string, string];
  grade(g: 1 | 2 | 3 | 4): Promise<void>;
  /** 撤销上一次评分；撤销了返回 true */
  undo(): Promise<boolean>;
  /** 这张找不到节点了（删了）：今天先不出，接着下一张 */
  skip(): Promise<void>;
  /** 换到复习标签页接着复习 */
  openTab(): void;
  finish(): void;
}

/** 快捷设置面板的一项：value 是布尔就画开关，否则按 options 画几选一 */
export interface QuickSetting {
  label: string;
  value: boolean | string | number;
  options?: { value: string; label: string }[];
  /** 值是数字时：滑块的范围 */
  range?: { min: number; max: number; step: number; unit?: string };
  set: (value: boolean | string | number) => void;
}

/** 把二级菜单平铺开（不支持二级菜单的地方用），子项前后加分隔线 */
export function flattenMenu(entries: MenuEntry[]): MenuEntry[] {
  const out: MenuEntry[] = [];
  for (const e of entries) {
    if (!e.submenu) {
      out.push(e);
      continue;
    }
    if (e.disabled) continue;
    if (out.length && !out[out.length - 1].separator) out.push({ separator: true });
    out.push(...flattenMenu(e.submenu).filter((x, i, arr) => !(x.separator && (i === 0 || i === arr.length - 1))));
    out.push({ separator: true });
  }
  return out.filter((x, i, arr) => !(x.separator && arr[i - 1]?.separator));
}

export interface DroppedFile {
  name: string;
  basename: string;
  linktext: string;
  isImage: boolean;
}

/** 手机键盘上方的工具条：在主界面里，但点它不算离开脑图 */
const MOBILE_BARS = ".mobile-toolbar, .mobile-navbar";

export interface ActiveGroupPath {
  kind: "box" | "summary" | "cross";
  path: string;
}

export interface CanvasOptions {
  /** 现在是不是在操作这张脑图：同一个窗口里别的标签页是活动页时返回 false，按键和粘贴就不归画布。不给就总是归画布 */
  isActive?: () => boolean;
  structure: Structure;
  theme: ThemeId;
  editable: boolean;
  host?: CanvasHost;
  /** 树被编辑后调用（折叠、改文字、增删移节点、颜色、备注） */
  onChange?: (doc: MindDoc) => void;
  /** 中心主题不是来自一级标题时显示什么（笔记视图是文件名；代码块里是空串） */
  fallbackTitle?: () => string;
  onUndo?: () => void;
  onRedo?: () => void;
  onStructureChange?: (structure: Structure) => void;
  onThemeChange?: (theme: ThemeId) => void;
  /** 单篇的连线样式（覆盖主题），改了之后回调去写 frontmatter */
  edge?: EdgeOptions;
  onEdgeChange?: (edge: EdgeOptions) => void;
  /** 每次布局完成后调用，可用来按内容定高度 */
  onLayout?: (bounds: Bounds) => void;
  /** 每次整体渲染完成后（树结构可能变了） */
  onRender?: () => void;
  /** 选中变化 */
  onSelectionChange?: (primary: MindNode | null, all: MindNode[]) => void;
  /** 提供则工具栏出现「大纲」按钮 */
  onToggleOutline?: () => void;
  /** 提供则空白处右键菜单里有「Markdown 和思维导图分屏对照」（只在脑图视图里，嵌入的没有） */
  onSideBySide?: () => void;
  /** 整篇在标题和列表之间转换前问一下（有链接指向这篇的标题、设置里只认标题……），返回 false 就不转 */
  beforeConvertAll?: (kind: "heading" | "list") => Promise<boolean>;
  /** 禅模式开关（#43）：视图收起 / 还原 Obsidian 自己的界面；嵌入的脑图不给，就没有禅模式 */
  onZen?: (on: boolean) => void;
  /** 提供则工具栏出现「锁定编辑」按钮：锁住后只能看（缩放、平移、折叠），参数是锁上之后的状态 */
  onLockChange?: (locked: boolean) => void;
  /** 「显示隐藏的节点」现在开着没有（开着时带 %%hide%% 的节点半透明地留在图里） */
  showHidden?: () => boolean;
  /** 工具栏 / 命令切换「显示隐藏的节点」：宿主按新规则重新解析 */
  onToggleHidden?: () => void;
  /** 工具栏位置；提供 onToolbarPositionChange 后工具栏上右键可以切换 */
  toolbarPosition?: ToolbarPosition;
  /** 主工具栏收起着（#61）：只留一个小把手，点它或用命令「隐藏 / 显示工具栏」再展开。不给 onToolbarHiddenChange 就没有收起按钮（嵌入的图） */
  toolbarHidden?: () => boolean;
  /** 用户点了收起 / 展开：宿主记进设置，别的打开着的图跟着变 */
  onToolbarHiddenChange?: (hidden: boolean) => void;
  onToolbarPositionChange?: (pos: ToolbarPosition) => void;
  /** 主工具栏自动收起：平时只留小把手，鼠标移到工具栏那条边上才出来。onToolbarAutoHideChange：点「一直显示」关掉 */
  toolbarAutoHide?: () => boolean;
  onToolbarAutoHideChange?: (on: boolean) => void;
  /** 右键工具栏上的按钮时列出来的设置（按按钮的 id）；没有相关设置就是空的 */
  toolSettings?: (id: string) => QuickSetting[];
  /** 工具栏右键面板里的「打开插件设置」 */
  openSettings?: () => void;
  /** 浮动工具栏拖到了哪（占画布的比例）；没拖过是 null，按 barPlacement 摆。给了 onNodebarPosChange 才能拖，null 是恢复 */
  nodebarPos?: () => { x: number; y: number } | null;
  onNodebarPosChange?: (pos: { x: number; y: number } | null) => void;
  /** 只给这张图设的画布背景（frontmatter 的 mindmap-background）；给了 onBackgroundChange 才有入口 */
  background?: string | null;
  onBackgroundChange?: (color: string | null) => void;
  /** 返回 true 时滚轮直接缩放、Shift+滚轮平移；每次滚动时读取，改设置立即生效 */
  wheelZoom?: () => boolean;
  /** 编辑备注时分栏预览；每次打开编辑时读取 */
  notePreview?: () => boolean;
  /** 编辑备注时所见即所得（嵌入 Obsidian 的编辑器）；关掉是普通输入框 */
  noteLiveEdit?: () => boolean;
  /** 在展开的备注卡片上编辑时编辑框的大小（见 settings.noteEditSize） */
  noteEditSize?: () => "readable" | "same";
  /** 鼠标悬停在备注图标上时自动弹出备注窗口（默认关） */
  noteHoverPreview?: () => boolean;
  /** 复制节点时剪贴板里不带 %%…%% 标记 */
  copyPlain?: () => boolean;
  /** 选中节点时显示浮动工具栏（关掉后这些操作在右键菜单里） */
  showNodebar?: () => boolean;
  /** 工具栏的「浮动工具栏」按钮：主视图切换当前标签页的状态，嵌入脑图切换全局默认值 */
  onToggleNodebar?: () => void;
  /** 背诵模式的两个开关（存在设置里，各张图共用）：加粗也遮、只留标点 */
  reciteOpts?: ReciteOptions;
  /** 这个标签页跟不跟随当前笔记（#56）；嵌入的脑图没有 */
  follow?: { on: () => boolean; toggle: () => void };
  /** 浮动工具栏、格式栏放在哪：节点（选中的字）上方 / 下方 / 固定在画布顶部（B 站落尘-书生） */
  barPlacement?: () => "above" | "below" | "top";
  /** 浮动工具栏、主工具栏的按钮：显示哪些、什么顺序（见 bar-layout.ts）；每次建工具栏时读 */
  nodebarLayout?: () => BarItem[];
  toolbarLayout?: () => BarItem[];
  /** 浮动工具栏和标注颜色菜单里列出的节点颜色（颜色名或 #色值），见 parseNodeColors */
  nodeColors?: () => string[];
  /** 编辑节点文字时选中一段文字弹出格式栏 */
  formatBar?: () => boolean;
  /** 工具栏「快捷设置」面板里的几项（给了才有这个按钮）：开关或几选一，改了直接存进设置 */
  quickSettings?: () => QuickSetting[];
  /** 设置「保留节点里的空行」：多行节点中间的空行不抹掉 */
  keepBlankLines?: () => boolean;
  /** 设置「保留节点开头结尾的空格」：文件里写成 &nbsp;，编辑框里是普通空格 */
  keepEdgeSpaces?: () => boolean;
  /** 拆成子节点的偏好：保留原文字、保留拆分符号、设置里自定义的拆分方式 */
  split?: () => { keepOriginal: boolean; keepDelims: boolean; custom: CustomSplit[] };
  /** 选中节点时把它平滑移到画布中间（默认关：只在出了视野时带回来） */
  centerOnSelect?: () => boolean;
  /** 跨分支概要：括号开口引虚线回到边界节点（没给就画） */
  crossGuides?: () => boolean;
  /** 跨分支概要：悬停时标出括住的节点（没给就标；单击选中总会标） */
  crossHover?: () => boolean;
  /** 概要范围调整手柄样式：括弧端点 / 范围选框（没给就默认括弧端点） */
  summaryRangeStyle?: () => SummaryRangeStyle;
  /** 演示模式：叶子也各占一步 */
  presentLeaves?: () => boolean;
  /** 左下角的缩略图：自动（大图才显示）/ 总是 / 从不 */
  minimap?: () => MinimapMode;
  /** 右上角的颜色图例（图里用到的、起了名字的节点颜色，见 color-names.ts） */
  colorLegend?: () => boolean;
  /** 编辑时光标挨着格式也不露出 ** == 这些标记（默认关） */
  hideSyntax?: () => boolean;
  /** 鼠标移到任意节点的右边缘就能拖动改宽、双击，不用先选中（默认关：只有选中的节点有手柄） */
  widthHandleOnHover?: () => boolean;
  /** 大图只给视口附近的节点建 DOM（设置「大图优化」，默认开） */
  virtualize?: () => boolean;
  /** 大图节点尺寸的本机缓存：take 在文件刚读入时交出存下来的（只交一次），changed 是量到了新尺寸、该存了 */
  sizeCache?: { take: () => Record<string, [number, number]> | null; changed: () => void };
  /** 新建的节点自带名字「主题1」「主题2」…：不写字直接确认也留着（默认关：没写字的新节点不保留） */
  newNodeName?: () => boolean;
  /** 和 Markdown 分屏联动的开关（工具栏按钮，同一篇的 Markdown 开着时才出现） */
  splitSync?: { on: () => boolean; toggle: () => void };
  /** 编辑时在开头打「1.」「1、」：这组同级开始编号，打的数字去掉（默认关） */
  autoNumber?: () => boolean;
  /** 常用文字颜色、荧光笔颜色（格式栏和「第 N 个颜色」命令用） */
  textColors?: () => string[];
  highlightColors?: () => string[];
  /** 节点右键菜单各项放哪一层（只有和默认不一样的） */
  menuLayout?: () => Record<string, MenuPlace>;
  /** 颜色下拉记住的颜色（上次用的、最近使用）；不给就只记在这张图里 */
  colorMemory?: ColorMemory;
  /** 返回 true 时鼠标左键拖空白处是框选，右键 / 中键拖动平移；每次按下时读取 */
  marqueeDrag?: () => boolean;
  /** 进入编辑节点时：select 全选（默认）、end 末尾、start 开头、click 点击的位置 */
  editCaret?: () => EditCaretMode;
  /** @deprecated 兼容旧调用；优先使用 editCaret */
  caretAtEnd?: () => boolean;
  /** 编辑节点时回车是换行（手机、平板上默认这样：键盘没有 Shift）；⌘↵ / Ctrl+↵ 照样确认 */
  enterNewline?: () => boolean;
  /** 编辑节点时自动配对引号、括号（设置 autoPair，#55） */
  autoPair?: () => boolean;
  /** 返回 true 时把节点拖到空白处会变成自由主题（XMind 的习惯）；否则拖到空白处是取消 */
  dragToFloat?: () => boolean;
  /** 首次显示（没有恢复视口时）：fit 适应画布（默认），center 中心主题 100% */
  initialView?: () => "fit" | "center";
  /** 打开时标注是否隐藏（按文件记住）；不给就默认显示 */
  calloutsHidden?: () => boolean;
  /** 用户切换了标注的显示 / 隐藏 */
  onCalloutsHiddenChange?: (hidden: boolean) => void;
  /** 打开时备注是否展开显示在节点下面（按文件记住）；不给就收起（点图标弹窗看） */
  notesExpanded?: () => boolean;
  /** 展开的备注卡片里显示什么：全部，或者只显示列表项 / 有序列表 / 无序列表（#31）；不给就是全部 */
  noteCardFilter?: () => NoteCardFilter;
  /** 展开的备注和标题连成一张卡片（设置「展开的备注」），不接就是单独一个框。框图一直是卡片，表格不展开备注，都不看它 */
  noteCardJoined?: () => boolean;
  /** 用户切换了备注的展开 / 收起 */
  onNotesExpandedChange?: (expanded: boolean) => void;
  /** 清单上一级的节点显示任务完成度：关、百分比、完成数/总数、两者都显示；不给就是关 */
  taskProgress?: () => TaskProgressMode;
  /** 完成度放在哪：文字后面（默认），或者文字下面单独一行 */
  taskProgressPos?: () => "end" | "below";
  /** 没单独设线形的关联线用哪种（#53），默认曲线 */
  relShape?: () => RelShape;
  /** 没单独设的关联线的箭头、线型（#70），默认终点箭头、虚线 */
  relArrow?: () => RelArrow;
  relStroke?: () => RelStroke;
  /** 折叠按钮显示的数量：仅直接子节点（默认）/ 全部子节点（含下级） */
  foldCount?: () => FoldCountMode;
  /**
   * 每条展开备注单独的状态（单独收起、拖出来的大小）变了，或者节点改名、挪动让文字路径变了：把整份交回去存。
   * 打开文件时由宿主用 setNoteCards 交进来；不接就只在这次打开有效
   */
  onNoteCardsChange?: (cards: NoteCards) => void;
  /** 按键是不是用户在快捷键设置里绑给本插件命令的；是就不在画布里处理，交给 Obsidian 去执行命令 */
  ownsHotkey?: (ev: KeyboardEvent) => boolean;
  /**
   * 按键是不是「切换任务复选框」命令的快捷键（默认 ⌘L，用户可以在快捷键设置里改）。不给时按 ⌘L 算。
   * 主视图里这个键由视图的 Scope 截下来处理；代码块里的脑图没有命令可用，靠这里认
   */
  isTaskKey?: (ev: KeyboardEvent) => boolean;
  /** 本插件命令现在绑的快捷键，写成菜单里显示的样子（⌘L）；没绑返回 null。不给时菜单里按默认键显示 */
  commandKeys?: (id: string) => string | null;
  /** 查看备注弹窗的默认尺寸（设置里填的）；单条备注拖过的尺寸记在备注状态里（pw/ph），优先用它 */
  notePopoverSize?: { get: () => PopoverSize | undefined; set: (size: PopoverSize) => void };
  /** 提供则节点右键菜单有「在 Markdown 中定位」：切到 Markdown 并跳到选中节点那一行 */
  onRevealInMarkdown?: () => void;
  /** 间隔复习：右键「间隔复习」、工具栏「复习 N」、到期节点的小绿点。不给就没有这些 */
  review?: ReviewHooks;
  /** 嵌在别的笔记里（代码块）：阻止事件冒泡到编辑器，工具栏带「编辑」开关，备注不做实时同步 */
  embedded?: boolean;
  /** 嵌入的脑图：先点一下脑图，滚轮才拿来平移（#35，默认这样）；没点过时滚轮交给页面滚动，⌘ / Ctrl + 滚轮照样缩放 */
  embedWheelLock?: () => boolean;
  /** 平移缩放变化时调用，用来在重新渲染后恢复视口 */
  onViewChange?: (state: ViewState) => void;
  onJumpHistoryChange?: () => void;
  /** 用户亲手缩放（滚轮、捏合、± 按钮、点百分比）之后调用；自动适应、定位、演示这些不算（#77） */
  onUserZoom?: (k: number) => void;
  /** 用户点了「适应画布」 */
  onUserFit?: () => void;
  onEditableChange?: (editable: boolean) => void;
  /**
   * 嵌入的是一个文件（![[脑图]]）而不是代码块：没有地方写回，工具栏的「编辑」换成「打开」，
   * 双击也是打开原文件
   */
  onOpenFile?: () => void;
  /** 代码块嵌入：工具栏「编辑」旁边多一个「大窗口编辑」，在铺满窗口的编辑框里改这张图（#41） */
  onBigEdit?: () => void;
  /**
   * 嵌入的图：还没手动拖过、缩放过时，框的大小一变（插件按内容调高、阅读模式排完版、侧栏开合）就重新适应画布，
   * 一直居中、给工具栏留位置（蝈蝈反馈嵌入的图没居中、工具栏压在图上）
   */
  autoRefit?: boolean;
}

export type ToolbarPosition = "bottom" | "top" | "left" | "right";
export interface PopoverSize {
  w: number;
  h: number;
}

/** 画布里按键能做的节点操作，另外注册成命令，用户可以在快捷键设置里换成自己的习惯 */
export type NodeCommand =
  | "add-child"
  | "add-sibling"
  | "add-child-up"
  | "add-child-down"
  | "branch-side-up"
  | "branch-side-down"
  | "branch-side-main"
  | "insert-before"
  | "insert-parent"
  | "edit"
  | "delete"
  | "delete-only"
  | "add-rel"
  | "move-up"
  | "move-down"
  | "outdent"
  | "indent"
  | "expand-branch"
  | "collapse-branch"
  | "expand-level"
  | "collapse-level"
  | "callout"
  | "note"
  | "task-add"
  | "task-remove"
  | "task-done"
  | "number-on"
  | "number-off"
  | "task-toggle"
  | "number-children"
  | `num-style-${NumStyle}`;

export interface ViewState {
  tx: number;
  ty: number;
  k: number;
  /** 记下视口时画布的宽高：换到大小不同的窗格（比如侧边栏）恢复时，按它保持画面中心不变 */
  cw?: number;
  ch?: number;
}

/** 链接补全最多列多少条；超出一屏的滚动查看 */
const LINK_SUGGEST_MAX = 50;

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 3;
const FIT_PADDING = 48;

/** 拖着自由主题走：整个分支实时跟着鼠标（#64）。位置都是画布坐标 */
interface LiveDrag {
  /** 按下的位置 */
  press: { x: number; y: number };
  /** 一起拖的自由主题原来的位置 */
  start: Map<MindNode, { x: number; y: number }>;
  /** 现在挪了多少（整数，松手后存的就是它） */
  d: { x: number; y: number };
  /** 当前排版里已经算进去多少，剩下的靠平移元素 */
  drawn: { x: number; y: number };
  parts: (HTMLElement | SVGElement)[];
}

/** 平移一个元素。有的元素自己用了 transform，所以用 translate；SVG 用属性，旧的 WebKit 也认 */
function shiftPart(el: HTMLElement | SVGElement, x: number, y: number): void {
  const none = !x && !y;
  if (!("ownerSVGElement" in el)) el.style.translate = none ? "" : `${x}px ${y}px`;
  else if (none) el.removeAttribute("transform");
  else el.setAttribute("transform", `translate(${x} ${y})`);
}

const DRAG_THRESHOLD = 4;

/** 按住节点里的图片、表格或备注图标拖走：图片按原文和第几个找，表格/备注就是节点里的那一份 */
type CarryWhat = { kind: "img"; raw: string; nth: number; src: string } | { kind: "table" } | { kind: "note" };

/** 设置里的「节点间距」：所有画布的间距按这个倍数放大缩小（1 = 主题原样） */
let spacingScale = 1;
/** 活着的画布，间距、字号这类全局设置变了时一起重画 */
const liveCanvases = new Set<MindMapCanvas>();

export function setSpacingScale(scale: number): void {
  spacingScale = scale;
}

/** 全局显示设置变了：所有打开着的画布重新量尺寸、重新排版 */
/**
 * 跟着设置走的节点装饰（宿主在启动时挂上，画布里不碰 Obsidian）：
 * levelColor：按层级着色，第 depth 层（中心主题 0）的颜色，关着时 null；
 * levelTarget：层级颜色用在哪（背景和连线 / 文字 / 都用），没挂上时当背景和连线；
 * pdfBorder：节点文字里 PDF++ 链接的标注颜色（color=…）对应的外框颜色，没有或关着时 null
 */
export const nodeDecor: {
  levelColor?: (depth: number) => string | null;
  levelTarget?: () => "bg" | "text" | "both";
  pdfBorder?: (text: string) => string | null;
} = {};

/** 缩略图的设置变了：开着的脑图都重画缩略图 */
export function refreshAllMinimaps(): void {
  for (const c of liveCanvases) c.scheduleMinimap();
}

export function redrawAllCanvases(): void {
  for (const c of liveCanvases) c.redrawAll();
}

/** 主题、CSS 片段、明暗变了：节点大小真的变了的脑图重新排版 */
export function restyleAllCanvases(): void {
  for (const c of liveCanvases) c.restyled();
}

/** 设置里改了「备注展开显示」的默认值 */
/**
 * 节点在树里的文字路径，用来记单条备注的状态：中心主题是空串，往下每层是节点文字，
 * 同一层有同名兄弟时带上它是第几个。在 Markdown 里改了文字就对不上，退回默认显示（只是视图状态，不要紧）
 */
export function noteKey(node: MindNode): string {
  const parts: string[] = [];
  for (let n = node; n.parent; n = n.parent) {
    const same = n.parent.children.filter((c) => c.text === n.text);
    const i = same.indexOf(n);
    parts.push(i > 0 ? `${n.text}\u0002${i}` : n.text);
  }
  return parts.reverse().join("\u0001");
}

/** 拖备注卡片时的最小尺寸（画布像素） */
const NOTE_CARD_MIN = { w: 80, h: 40 };

/** 背诵模式的开关改了（加粗也遮、只留标点）：开着背诵模式的脑图重新遮 */
export function refreshAllRecite(): void {
  for (const c of liveCanvases) c.refreshRecite();
}

/** 设置里改了浮动工具栏、主工具栏的按钮：所有打开着的画布照新的清单重建工具栏 */
export function refreshAllBars(): void {
  for (const c of liveCanvases) c.refreshBars();
}

/** 主工具栏的「自动收起」改了：开着的脑图跟着变 */
export function syncAllToolbarAuto(): void {
  for (const c of liveCanvases) c.syncToolbarAuto();
}

/** 鼠标左键拖动模式改了：开着的脑图同步框选光标状态 */
export function syncAllMarquee(): void {
  for (const c of liveCanvases) c.syncMarquee();
}

/** 浮动工具栏的位置改了（拖动、恢复）：只挪位置，不重建 */
export function repositionAllNodebars(): void {
  for (const c of liveCanvases) c.positionNodebar();
}

/** 只刷新各画布的浮动工具栏和主工具栏按钮激活态（不重建主工具栏和开着的快捷设置面板） */
export function refreshAllNodebars(): void {
  for (const c of liveCanvases) c.refreshNodebar();
}

export function syncNotesExpandedAll(): void {
  for (const c of liveCanvases) c.syncNotesExpanded();
}

export function syncNoteHoverPreviewAll(): void {
  for (const c of liveCanvases) c.syncNoteHoverPreview();
}

const ICONS: Record<string, string> = {
  lock: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  splitSync: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/><path d="M6.5 10h3M14.5 10h3M6.5 14h3M14.5 14h3"/></svg>',
  splitSyncOff: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/><path d="M3 3l18 18"/></svg>',
  follow: '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
  unlock: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.8-1.3"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  fit: '<svg viewBox="0 0 24 24"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
  center: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
  logic: '<svg viewBox="0 0 24 24"><path d="M3 12h6M9 12v-6h6M9 12v6h6M9 12h6"/></svg>',
  palette: '<svg viewBox="0 0 24 24"><path d="M12 21a9 9 0 1 1 0-18c4.97 0 9 3.58 9 8 0 2.21-1.79 4-4 4h-1.5a1.5 1.5 0 0 0-1.06 2.56A1.5 1.5 0 0 1 12 21Z"/><circle cx="7.5" cy="12" r="1"/><circle cx="9.5" cy="8" r="1"/><circle cx="14.5" cy="7.5" r="1"/><circle cx="17.5" cy="11" r="1"/></svg>',
  structure: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="4" rx="1"/><rect x="3" y="17" width="6" height="4" rx="1"/><rect x="15" y="17" width="6" height="4" rx="1"/><path d="M12 7v4M6 17v-3h12v3"/></svg>',
  mindmap: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M15 12h6M9 12H3M14.5 9.5l4-4M14.5 14.5l4 4M9.5 9.5l-4-4M9.5 14.5l-4 4"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  nodebar: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="7" rx="2"/><path d="M7 6.5h.01M12 6.5h.01M17 6.5h.01"/><rect x="7" y="15" width="10" height="6" rx="1.5"/></svg>',
  pencil: '<svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  expand: '<svg viewBox="0 0 24 24"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
  highlighter: '<svg viewBox="0 0 24 24"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>',
  eraser: '<svg viewBox="0 0 24 24"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>',
  // 虚线框里一只眼睛：把藏起来的节点显示出来
  review: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="13" height="14" rx="2"/><path d="M7 3h11a2 2 0 0 1 2 2v12"/><path d="M7 14l2.5 2.5L13 12"/></svg>',
  hiddenNodes: '<svg viewBox="0 0 24 24"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M6 12s2.2-4 6-4 6 4 6 4-2.2 4-6 4-6-4-6-4z"/><circle cx="12" cy="12" r="1.5"/></svg>',
  present: '<svg viewBox="0 0 24 24"><path d="M2 3h20M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3M7 21l5-5 5 5"/></svg>',
  recite: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7c2.1 0 3.8.7 5.2 1.7M22 12s-3.5 7-10 7c-2.1 0-3.8-.7-5.2-1.7M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/></svg>',
  layers: '<svg viewBox="0 0 24 24"><path d="m12 3 9 5-9 5-9-5 9-5ZM3 13l9 5 9-5M3 17l9 5 9-5"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="m18 15-6-6-6 6"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>',
  minimize: '<svg viewBox="0 0 24 24"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 17v5"/><path d="M9 10.8V4h6v6.8l2.5 2.7V16h-11v-2.5Z"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  quick: '<svg viewBox="0 0 24 24"><path d="M20 7h-9"/><path d="M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/></svg>',
  split: '<svg viewBox="0 0 24 24"><path d="M16 3h5v5"/><path d="M8 3H3v5"/><path d="M12 22v-8.3a4 4 0 0 0-1.172-2.872L3 3"/><path d="m15 9 6-6"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
  outline: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  // 加下级 / 加同级（#44）：方框是主题，虚线框是要加的那个；下级在右边连一条短横，同级在下面用「[」连起来
  child: '<svg viewBox="0 0 24 24"><rect x="2" y="8" width="7" height="8" rx="1.5"/><rect x="15" y="8" width="7" height="8" rx="1.5" stroke-dasharray="2.5 2.5"/><path d="M9 12h6"/></svg>',
  sibling: '<svg viewBox="0 0 24 24"><rect x="10" y="3" width="11" height="6" rx="1.5"/><rect x="10" y="15" width="11" height="6" rx="1.5" stroke-dasharray="2.5 2.5"/><path d="M10 6H6v12h4"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 15-6.7L21 13"/></svg>',
  marker: '<svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.3l6-.8z"/></svg>',
  focus: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M3 9V5a2 2 0 0 1 2-2h4M15 3h4a2 2 0 0 1 2 2v4M21 15v4a2 2 0 0 1-2 2h-4M9 21H5a2 2 0 0 1-2-2v-4"/></svg>',
  paste: '<svg viewBox="0 0 24 24"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>',
  open: '<svg viewBox="0 0 24 24"><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>',
  none: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11"/></svg>',
  edge: '<svg viewBox="0 0 24 24"><circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18c6 0 4-12 10-12" stroke-dasharray="0"/></svg>',
  callout: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/></svg>',
  // 文字颜色：字母 A，下面一道颜色条（按钮上的条按当前颜色上色）
  textColor: '<svg viewBox="0 0 24 24"><path d="m6 16 6-12 6 12M8.5 11h7"/><path class="mm-tc-bar" d="M4 20h16" stroke-width="3"/></svg>',
  // 文字大小：一大一小两个 A
  fontSize: '<svg viewBox="0 0 24 24"><path d="m2 19 6-14 6 14M4.2 14h7.6"/><path d="m14.5 19 3.5-8 3.5 8M15.8 16.2h4.4"/></svg>',
  // 节点边框：圆角方框 + 底部色条（浮动工具栏按钮上按当前节点边框色上色）
  nodeBorder: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="14" rx="3" stroke-width="2"/><path class="mm-nb-bar" d="M4 21h16" stroke-width="2.5"/></svg>',
  // 浮动工具栏的可选按钮：关联线（带箭头的虚线弧）、表格、折叠
  rel: '<svg viewBox="0 0 24 24"><path d="M4 18C4 9 11 5 19 6" stroke-dasharray="3 3"/><path d="m15 3 4 3-3 4"/></svg>',
  table: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/></svg>',
  extractTable: '<svg viewBox="0 0 24 24"><path d="M15 3h6v6M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M3 13h10M9 8v13"/></svg>',
  // Lucide image-plus（ISC）
  media: '<svg viewBox="0 0 24 24"><path d="M16 5h6M19 2v6"/><path d="M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/><circle cx="9" cy="9" r="2"/></svg>',
  fold: '<svg viewBox="0 0 24 24"><path d="m7 20 5-5 5 5M7 4l5 5 5-5"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="M5 3a2 2 0 0 0-2 2M19 3a2 2 0 0 1 2 2M21 19a2 2 0 0 1-2 2M5 21a2 2 0 0 1-2-2M9 3h1M9 21h1M14 3h1M14 21h1M3 9v1M21 9v1M3 14v1M21 14v1"/></svg>',
};

/** Obsidian 在 body 上标了平台（mod-macos / is-ios），按它来，不去读 navigator */
function isApple(): boolean {
  const cls = document.body.classList;
  return cls.contains("mod-macos") || cls.contains("is-ios");
}

/** 编号样式在菜单里的名字、命令 id 里的写法 */
export const NUM_STYLE_LABELS: Record<NumStyle, Key> = {
  "1": "numStyle.decimal",
  A: "numStyle.upperAlpha",
  a: "numStyle.lowerAlpha",
  I: "numStyle.upperRoman",
  i: "numStyle.lowerRoman",
  "1.1": "numStyle.hierarchical",
};
export const NUM_STYLE_IDS: Record<NumStyle, string> = { "1": "decimal", A: "upper-alpha", a: "lower-alpha", I: "upper-roman", i: "lower-roman", "1.1": "hierarchical" };

/** 把 Mod/Shift/Alt 写成当前平台的样子：⌘⇧⌥ 或 Ctrl+Shift+Alt+ */
function sc(...keys: string[]): string {
  const map: Record<string, string> = isApple()
    ? { Mod: "⌘", Shift: "⇧", Alt: "⌥", Enter: "↵" }
    : { Mod: "Ctrl+", Shift: "Shift+", Alt: "Alt+", Enter: "Enter" };
  return keys.map((k) => map[k] ?? k).join("");
}

/** 颜色名（写进 %%color%% 的数据）→ 界面上显示的名字的字典键 */
const COLOR_LABEL_KEYS: Record<string, Key> = {
  red: "color.red",
  orange: "color.orange",
  yellow: "color.yellow",
  green: "color.green",
  teal: "color.teal",
  blue: "color.blue",
  purple: "color.purple",
  pink: "color.pink",
  gray: "color.gray",
};

/** 颜色本身的说明：内置颜色名翻译成「红色」这些，色值原样 */
export function plainColorLabel(color: string): string {
  const key = COLOR_LABEL_KEYS[color];
  return key ? t(key) : color;
}

/** 颜色的说明：设置里给这个颜色起了名字的，写成「核心观点（黄色）」 */
export function colorLabel(color: string, kind: NamedColorKind = "node"): string {
  const base = plainColorLabel(color);
  const name = colorName(kind, color);
  return name ? t("color.named", { name, color: base }) : base;
}

/** 最近一次复制的节点：剪贴板里放的版本和带标记的完整版（各个脑图共用，跨图粘贴也能还原） */
let lastCopy: { plain: string; full: string; titles: string[] } | null = null;

/** 设置页里画工具栏按钮的图标用 */
export function toolIcon(name: string): HTMLElement {
  return icon(name);
}

function icon(name: string): HTMLElement {
  const span = createSpan({ cls: "mm-icon" });
  // 图标是上面写死的 SVG 字符串，按 SVG 文档解析后挂上去，不走 innerHTML
  const markup = ICONS[name].replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
  span.append(new DOMParser().parseFromString(markup, "image/svg+xml").documentElement);
  return span;
}

/** 几个选项排成一排会不会太宽（汉字按两个字母算） */
function wideOptions(options: { label: string }[]): boolean {
  let n = 0;
  for (const o of options) for (const ch of o.label) n += ch > "\u2e80" ? 2 : 1;
  return n + options.length * 2 > 28;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function contrastText(hex: string): string {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.55 ? "#1f1f1f" : "#ffffff";
}

interface DropTarget {
  parent: MindNode;
  index: number;
  /** 落在节点上（成为末尾子节点）、落在子节点列之间（插入到指定位置），还是落在概要文字上（先变成概要主题，再挂到它下面） */
  kind: "node" | "gap" | "summary";
  /** 思维导图结构里拖到中心主题的左边还是右边，或水平主轴结构里拖到父节点的上方/下方分支 */
  side?: NodeSide;
  /** 有 side 时：插在那一侧从上往下第几个位置（画指示线用） */
  slot?: number;
  /** 指示线直接画在这里（画布坐标的中心点，竖着画）：鱼骨图主骨上两根斜骨之间 */
  at?: { x: number; y: number };
  /** 指示线直接画在这里（画布坐标，横着从 (x, y) 起、w 这么长）：框图里两项之间、一列的头尾 */
  bar?: { x: number; y: number; w: number };
}

/**
 * 链接的 #… 部分指向哪个节点：#^abc 按块 id 找；#甲#乙 按标题路径找（只写最后一段也行），
 * 比较时去掉 Markdown 格式、不分大小写，和 Obsidian 找标题的方式一致。找不到返回 null
 */
export function findSubpathNode(root: MindNode, subpath: string): MindNode | null {
  const sub = subpath.replace(/^#/, "");
  if (!sub) return null;
  const norm = (s: string) => plainText(s).replace(/\s+/g, " ").trim().toLowerCase();
  let target: MindNode | null = null;
  if (sub.startsWith("^")) {
    const id = sub.slice(1).toLowerCase();
    walkMap(root, (n) => {
      if (!target && n.blockId?.toLowerCase() === id) target = n;
    });
    return target;
  }
  const parts = sub.split("#").map(norm).filter(Boolean);
  const last = parts[parts.length - 1];
  walkMap(root, (n) => {
    if (target || norm(n.text) !== last) return;
    // 写了上级标题的，上级也要对得上
    let p = n.parent;
    for (let i = parts.length - 2; i >= 0 && p; i--) {
      while (p && norm(p.text) !== parts[i]) p = p.parent;
      if (!p) return;
      p = p.parent;
    }
    target = n;
  });
  return target;
}

/** 关联线的两个控制点（#28）；没有就是一个控制点或默认弯法 */
function relCubic(rel: Relation): { c1: { x: number; y: number }; c2: { x: number; y: number } } | undefined {
  return rel.c1 && rel.c2 ? { c1: rel.c1, c2: rel.c2 } : undefined;
}

/** 整段文字都包在一个 <span style="color:…"> 里时返回这个颜色，否则 null */
function wholeColorOf(text: string): string | null {
  const m = /^<span style="color:\s*([^";]+?)\s*;?\s*">([\s\S]*)<\/span>$/.exec(splitMarkers(text).rest.trim());
  return m && !m[2].includes("<span") ? m[1] : null;
}

/** 表格里一列的宽度：取整，不窄于节点最小宽度 */
function columnWidth(w: number): number {
  return Math.round(Math.max(NODE_MIN_WIDTH, Math.min(NODE_MAX_WIDTH, w)));
}

/** 一列的宽度只存在一个格子上，同一列别的格子设过的去掉 */
function setColumnWidth(holders: MindNode[], target: MindNode, w: number): void {
  for (const n of holders) n.width = undefined;
  target.width = w;
}

export class MindMapCanvas {
  readonly el: HTMLElement;
  private viewport: HTMLElement;
  private svg: SVGSVGElement;
  private nodesEl: HTMLElement;
  private overlay: HTMLElement;
  private zoomLabel!: HTMLButtonElement;
  private toolbar!: HTMLElement;
  private toolbarPos: ToolbarPosition = "bottom";
  private relButton: HTMLButtonElement | null = null;
  /** 拿掉两条工具栏上的拖动（重建工具栏、销毁时） */
  private toolbarDragOff: (() => void) | null = null;
  private nodebarDragOff: (() => void) | null = null;
  private toolbarDragging = false;
  private nodebarDragging = false;
  /** 自动收起：现在临时露出来了；barKept 是用命令、点小把手叫出来的，鼠标进过工具栏再离开（触屏点到别处）才收 */
  private barPeek = false;
  private barKept = false;
  private barTimer: number | null = null;
  private barTimerFor: "show" | "hide" | null = null;
  /** 工具栏收起后留在原处的小把手（点它展开） */
  private toolbarHandle: HTMLElement | null = null;
  private toolbarHidden = false;
  /** 记住每个按钮的提示文案；节点上的图标会随渲染反复重建，用 WeakMap 免得越积越多 */
  private tips = new WeakMap<HTMLElement, { text: string; zone: "toolbar" | "fixed"; placement?: TooltipPlacement; delay?: number }>();
  /** 工具栏按钮单独留一份引用，换位置时要重新按新方向应用 */
  private toolbarTips: HTMLElement[] = [];
  private positionMenu: HTMLElement | null = null;
  private structureButton: HTMLButtonElement | null = null;
  private structureMenu: HTMLElement | null = null;
  private themeButton: HTMLButtonElement | null = null;
  private themeMenu: HTMLElement | null = null;
  private edgeButton: HTMLButtonElement | null = null;
  /** 拖节点 / 拖宽度 / 框选时贴近画布边缘自动平移；tick 在每帧平移后重算拖拽状态 */
  private autoScroll: { raf: number; vx: number; vy: number; tick?: () => void } | null = null;
  private linkSuggest: { el: HTMLElement; items: { name: string; folder: string; linktext?: string; pick?: () => string | null | Promise<string | null> }[]; index: number; open: number } | null = null;
  private linkSuggestSeq = 0;
  private linkSuggestChoosing = false;
  private edgeMenu: HTMLElement | null = null;
  private editToggle: HTMLButtonElement | null = null;
  private nodebar: HTMLElement | null = null;
  /** 手机 / 平板上选中关联线时线上方的小工具栏（编辑文字、删除）：没有 Delete 键、长按线也难按准，靠它删线 */
  private relbar: HTMLElement | null = null;
  /** 触屏长按关联线弹菜单的计时；fired 记下刚自己弹过菜单，系统随后再发的 contextmenu 就不重复弹 */
  private relPress: { timer: number; x: number; y: number } | null = null;
  private relPressFired = 0;

  private doc: MindDoc | null = null;
  private layout: LayoutResult | null = null;
  private els = new Map<string, HTMLElement>();
  private sizes = new Map<string, Size>();
  private recite = false;
  private reciteButton: HTMLElement | null = null;
  /** 背诵模式开着时顶上的一条：只留标点、加粗也遮、退出 */
  private reciteBar: HTMLElement | null = null;
  /** 没有宿主设置时（测试页之类）「只留标点」记在这里 */
  private localPunct = false;
  /** 背诵模式下已揭晓答案的题目 */
  private revealedQuestions = new Set<string>();
  /** 背诵模式下点开了的答案节点 */
  private revealedAnswers = new Set<string>();
  private reciteDown: { x: number; y: number } | null = null;
  /** 撤掉宽度对齐之前量到的宽高；对齐在它的基础上算 */
  private naturalSizes = new Map<string, Size>();
  /** 被宽度对齐写过 style.width 的节点 */
  private alignedEls = new Set<HTMLElement>();
  /** 表格结构里撑满格子的节点（is-cell）：量自然尺寸前要先撤掉 */
  private cellEls = new Set<HTMLElement>();
  /** 框图里的节点是大框的标题还是卡片（重建时算好：两种样式不同，量出来的大小也不同） */
  private panelRole = new Map<MindNode, PanelRole>();
  /** 展开的备注和标题连成一张卡片的节点（重建时算好，标题的样式和框图的卡片一样；见 joinedNotes） */
  private noteCards = new Set<MindNode>();
  /** 框图的大框：rect 放在外框那层上面、连线下面，外层的先画 */
  private panelLayer!: SVGGElement;
  /** 框图的大框，按节点记 */
  private panelRects = new Map<string, SVGRectElement>();
  private panelSigs = new WeakMap<SVGRectElement, { f: VRect; color: string; plain: boolean }>();
  /** 上次画大框时的排版结果 */
  private panelsDrawn: LayoutResult | null = null;
  private panelFrames: { layout: LayoutResult; list: [Placed, VRect][] } | null = null;
  /** 框图卡片的备注撑到和卡片一样宽（is-panel-note）；量大小要用撑开之前的，记在这里 */
  private noteNatural = new Map<HTMLElement, Size>();
  /** 有节点框、但这次没排进去的节点（表格、框图里的概要主题），藏着 */
  private unplacedEls = new Set<HTMLElement>();
  /** 节点内容的签名，用来判断能否原样复用元素 */
  private elSigs = new WeakMap<HTMLElement, string>();
  /** 只跟「节点里画什么」有关的签名；它没变就别动 DOM 子节点（iframe 重新插入会重新加载） */
  private elContent = new WeakMap<HTMLElement, string>();
  /** 每个节点当前活着的 iframe，按 id 存，重渲染时复用同一个元素 */
  private frames = new Map<string, HTMLIFrameElement | HTMLMediaElement>();
  /** 节点里嵌入的脑图预览：键是「节点 id|链接|参数」。重画节点时原样搬进新的标签里，不重新加载 */
  private mapPreviews = new Map<string, { el: HTMLElement; dispose: () => void; fit: () => void }>();
  /** 激活着的预览（双击或点「激活」）：能平移、缩放、展开折叠，键同 mapPreviews */
  private livePreview: string | null = null;
  /** 挡板已经放开的那个节点；跨域 iframe 里点了哪儿看不见，默认全挡住免得误跳转 */
  private liveFrame: string | null = null;
  /** 上次写进去的位置，避免重复写同样的值 */
  private lastPos = new WeakMap<HTMLElement, { x: number; y: number; placed: Placed }>();
  /** 连线 path 的复用池 */
  private edgePaths: SVGPathElement[] = [];
  /** 外框：rect 放在连线下面的一个 g 里，按「外层先画」复用；标题是 nodes 层里的 HTML，按起始节点 id 复用 */
  private boxLayer!: SVGGElement;
  private boxRects: SVGRectElement[] = [];
  private boxTitles = new Map<string, HTMLElement>();
  private boxTitleStart = new WeakMap<HTMLElement, MindNode>();
  private editingBox: MindNode | null = null;
  private summaryLayer!: SVGGElement;
  private summaryPaths: SVGPathElement[] = [];
  private summaryHits: SVGPathElement[] = [];
  private summaryHitInfo = new WeakMap<SVGPathElement, MindNode>();
  /** 外框 / 概要两端的范围手柄（池子按序号复用） */
  private rangeHandles: HTMLElement[] = [];
  private rangeHandleInfo = new WeakMap<HTMLElement, { kind: GroupKind; start: MindNode; end: "start" | "end"; span: number }>();
  /** 拖动期间的实时预览状态（松手即清空并做轻吸合） */
  private rangePreview: {
    kind: GroupKind;
    start: MindNode;
    rect: Bounds;
    handlePos: { x: number; y: number };
    end: "start" | "end";
    horizontal: boolean;
  } | null = null;
  private rangeSnapTimer = 0;
  private pendingActiveGroup: ActiveGroupPath | null = null;
  /** 范围选框模式下的概要细选框（挂在 overlay 层，天然排除出导出） */
  private summaryFrames: HTMLElement[] = [];
  /** 鼠标停在哪个概要 / 外框上：它的范围手柄跟着显示 */
  private hoverGroup: MindNode | null = null;
  private hoverGroupKind: GroupKind = "summary";
  private summaryLabels = new Map<string, HTMLElement>();
  private summaryStart = new WeakMap<HTMLElement, MindNode>();
  private editingSummary: MindNode | null = null;
  /** Tab/添加子主题刚把普通概要转成概要主题、正在编辑新建空子节点：按 Esc/留空提交时回退为普通概要（Bug 2） */
  private pendingTopicRevert: { start: MindNode; topic: MindNode; prev: Summary } | null = null;
  /** 跨级概要：文字框按起点节点 id 复用，括号画在 summaryLayer 里，两头各一个手柄 */
  private xsumLabels = new Map<string, HTMLElement>();
  /** 跨级概要括号开口到边界节点的虚线，和 xsumPaths 一一对应 */
  private xsumGuides: SVGPathElement[] = [];
  /** 正标着「被括住」的节点 id */
  private xsumCovered = new Set<string>();
  /** 指针此刻停在哪个跨级概要的文字 / 手柄上（hoverX 离开后还要留一会儿给手柄用） */
  private hoverXNow: MindNode | null = null;
  private xsumPaths: SVGPathElement[] = [];
  private xsumHits: SVGPathElement[] = [];
  private xsumHitInfo = new WeakMap<SVGPathElement, MindNode>();
  private xsumHandles: HTMLElement[] = [];
  private xsumHandleInfo = new WeakMap<HTMLElement, { start: MindNode; node: MindNode; span: number }>();
  private editingX: MindNode | null = null;
  /** 单击跨级概要文字选中的那个（起点节点）；它的手柄显示出来 */
  private activeX: MindNode | null = null;
  private hoverX: MindNode | null = null;
  private xDragging: MindNode | null = null;
  private hoverXTimer = 0;
  /** 标注：气泡是 nodes 层里的 HTML（按节点 id 复用），尖角画在 svg 里 */
  private calloutLayer!: SVGGElement;
  private calloutTails: SVGPathElement[] = [];
  private calloutEls = new Map<string, HTMLElement>();
  private calloutNode = new WeakMap<HTMLElement, MindNode>();
  private editingCallout: MindNode | null = null;
  /** 整体隐藏标注时排版当它们不存在；点节点上的小图标临时浮出一条看（不重新排版） */
  private calloutsHidden = false;
  private peekCallout: MindNode | null = null;
  private calloutButton: HTMLElement | null = null;
  private hiddenButton: HTMLElement | null = null;
  private reviewButton: HTMLElement | null = null;
  /** 原地复习进行中 */
  private mapReview: {
    driver: MapReviewDriver;
    node: MindNode | null;
    kind: "cloze" | "choice" | "answer" | null;
    shown: boolean;
    prevRecite: boolean;
    unfolded: MindNode[];
    bar: HTMLElement;
    pop: HTMLElement;
    start: number;
    timer: number;
  } | null = null;
  /** 展开的备注：卡片是 nodes 层里的 HTML（按节点 id 复用），放到分支下面离得远时引线画在 svg 里 */
  private noteLayer!: SVGGElement;
  private relLayer!: SVGGElement;
  private noteLinks: SVGPathElement[] = [];
  private noteEls = new Map<string, HTMLElement>();
  private notePdfOutlines = new WeakMap<HTMLElement, HTMLElement>();
  private noteBorderOutlines = new WeakMap<HTMLElement, HTMLElement>();
  private recentBorderColors: string[] = [];
  private noteNode = new WeakMap<HTMLElement, MindNode>();
  private notesExpanded = false;
  /** 每条展开备注单独的状态，按节点 id 记（改名、挪动时跟着节点走）；写出时换算成文字路径 */
  private cardState = new Map<string, NoteCardState>();
  /** 上次读到 / 交出去的文字路径版本：重新解析出新的树时，靠它把状态认回到节点上 */
  private cardKeys: NoteCards = {};
  /** 这次操作里因为挪动被升成标题的列表节点，notify 时提示一次 */
  private promoted: MindNode[] = [];
  /** 只把标题当节点时，新建出了六级以下的节点（写回会变成备注）：提示过一次就不再提 */
  private warnedDeep = false;
  private notesButton: HTMLElement | null = null;
  /** 备注里的图片、公式晚到会把卡片撑大，尺寸一变就重新排版 */
  private noteRo: ResizeObserver | null = null;
  /** 节点框里的表格（%%table%%）：按节点 id 记着编辑器和它显示的那张表的 Markdown */
  private tableEds = new Map<string, { ed: TableEditor; src: string; node: MindNode; releaseKeys?: () => void; fsTwin?: TableEditor | null }>();
  /** rebuild 进行中：避免重绘节点/卸载旧表格时重复触发 reflow 或 flush */
  private rebuilding = false;
  /** 这一轮渲染里节点编号 → 节点（事件里按编号现查当前的节点；按元素找节点也用它） */
  private nodeById = new Map<string, MindNode>();
  /** 正在拖右下角改大小的那条备注：松手前还没记进 cardState，重新布局时按它来，不然会被改回旧尺寸、一闪一闪 */
  private cardDrag: { id: string; size: NoteCardState } | null = null;

  private tx = 0;
  private ty = 0;
  private k = 1;
  private hasView = false;
  /**
   * 恢复的视口：画面中心对着的内容坐标，以及按它摆好后的平移量。窗格大小还在变（侧边栏展开、代码块重新渲染）时
   * 每次都把这个点放回中心；平移量被别处改过（用户拖动、缩放、定位）就作废
   */
  private viewAnchor: { cx: number; cy: number; tx: number; ty: number } | null = null;
  private viewAnchorTimer: number | null = null;
  /** 聚焦 / 退出聚焦后重新适应画布，不走「打开脑图时」的设置 */
  private refitOnly = false;
  private needsRender = false;

  private selected = new Set<MindNode>();
  private primary: MindNode | null = null;
  private editing: MindNode | null = null;
  private editingIsNew = false;

  private pointers = new Map<number, { x: number; y: number }>();
  /** menuNode：右键按在这个节点上（拖动平移时鼠标已被画布接管，contextmenu 的 target 不再是节点，按下时先记住） */
  private pan: {
    x: number;
    y: number;
    tx: number;
    ty: number;
    moved: boolean;
    onNode?: boolean;
    button?: number;
    menuNode?: MindNode;
    /** 触屏在展开的备注卡片上按下：从按到的元素到卡片，这次滑动可能交给其中能滚的那层 */
    card?: HTMLElement[];
    /** 这次滑动在滚卡片里的哪一层（开始挪动时按方向定下，之后不变）；没有就是平移画布 */
    scroll?: { el: HTMLElement; top: number; left: number };
  } | null = null;
  private pendingMenuNode: MindNode | null = null;
  /** 框选模式下右键按住拖动平移：macOS 按下就发 contextmenu，先存着，松开没拖动才弹菜单 */
  private pendingMenu: MouseEvent | null = null;
  /** Windows 上 contextmenu 在松开之后才来；刚拖完平移的那一下不弹菜单 */
  private suppressMenuUntil = 0;
  private pinch: { dist: number; k: number } | null = null;
  /** world：按下那一刻的画布坐标。移动 4 像素才算拖动，落点从按下的位置算起，这一段才不会丢 */
  private pendingDrag: { node: MindNode; x: number; y: number; world: { x: number; y: number }; carry?: CarryWhat } | null = null;
  /** 正在把节点里的图片 / 表格 / 备注拖去别的节点（见 startCarry） */
  private carry: { what: CarryWhat; node: MindNode; ghost: HTMLElement; mark: HTMLElement; drop: { node: MindNode; side: Side } | null; onKey: (ev: KeyboardEvent) => void } | null = null;
  private suppressNoteClick = false;
  private lastTap: { node: MindNode; time: number } | null = null;
  /**
   * 触屏按下时这个节点已经是唯一选中的、按在文字上（不是链接、图片、勾选框）：松手没挪动就直接进编辑，光标放在点的位置。
   * B 站 baka酱想上985哒 2026-12-12：手机上要双击、再点两次才能打字
   */
  private tapEditable: MindNode | null = null;
  /** 这次触摸按下时点到的元素：松手的 touchend 总是发给它，哪怕它已经从页面上拿掉了 */
  private touchTarget: EventTarget | null = null;
  /** 这次按下是不是落在播放器挡板上；双击挡板是「激活播放器」，不是「编辑文字」 */
  private downOnShield = false;
  /** 这次按下点在节点里的脑图预览上（双击它是激活，不是编辑） */
  private downOnPreview: string | null = null;
  /** 按下时落在图片上：双击 / 连点两下就看大图，不进编辑 */
  private downOnImage: HTMLImageElement | null = null;
  /** 按下时落在节点里的链接上：松手跳转时不触发「选中节点时自动居中」 */
  private downOnLink = false;
  private lightbox: ImageViewer | null = null;
  /** 右键按在节点的哪张图上（「编辑图片」编辑这张），菜单弹出后清掉 */
  private menuImg: HTMLImageElement | null = null;
  private keysHandled = new WeakSet<KeyboardEvent>();
  private pendingSelectPath: string | null = null;
  /** 触屏：按住节点不动一段时间才进入拖拽，期间手指移动视为平移 */
  private touchPress: { node: MindNode; timer: number; ev: PointerEvent } | null = null;
  /** 上一次在备注卡片里开始选字的时间（selectstart） */
  private noteSelectAt = -Infinity;
  /** 触屏长按拖节点时系统又发来的 contextmenu：先存着，松手时没拖动才弹菜单，拖动了就作废（安卓长按到时会发，曾把拖动打断） */
  private touchMenu: { ev: MouseEvent; node: MindNode | null; x: number; y: number } | null = null;
  /** 正在拖的节点是触屏长按拖起来的（系统长按发的 contextmenu 的 button 是 2，靠它分不出来） */
  private touchDrag = false;
  private search: { bar: HTMLElement; input: HTMLInputElement; count: HTMLElement; results: HTMLElement; matches: Set<MindNode>; list: MindNode[]; index: number; listOpen: boolean; session: string; query: string } | null = null;
  private jumpHistory = new JumpHistory();
  private searchSessionSeq = 0;
  private swallowSideBtn: { button: number; until: number } | null = null;
  private foldMenu: HTMLElement | null = null;
  private linkMenu: HTMLElement | null = null;
  private linking = false;
  private focusRoot: MindNode | null = null;
  private crumbs: HTMLElement | null = null;
  private markerPicker: HTMLElement | null = null;
  private markerPickerCleanup: (() => void) | null = null;
  private dropHover: HTMLElement | null = null;
  private imgHandle: HTMLElement | null = null;
  private widthHandle: HTMLElement | null = null;
  private widthHandleNode: MindNode | null = null;
  /** 鼠标正指着的节点（悬停调宽度用） */
  private hoverNode: MindNode | null = null;
  /** 拖宽度手柄：group 是一起改宽度的节点（框选了好几个、拖的是其中一个时是选中的全部，否则只有它） */
  private widthResize: { node: MindNode; el: HTMLElement; startWorldX: number; startW: number; dir: 1 | -1; group: { node: MindNode; el: HTMLElement; w: number }[]; moved?: boolean; column?: { holders: MindNode[]; target: MindNode; before: number } } | null = null;
  private imgResize: {
    node: MindNode;
    /** 图片或 iframe，两者都靠右下角那个手柄改大小 */
    box: HTMLImageElement | HTMLIFrameElement | HTMLVideoElement;
    frame: boolean;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
    handle: HTMLElement;
  } | null = null;
  private clipboardText = "";
  /** movers：一起拖的节点（多选时是选区里最外层的那些，按文档顺序），node 是按住的那个 */
  /** 最近一次排版用的间距（拖节点的占位块用） */
  private layoutGaps: Pick<LayoutOptions, "gapMain" | "gapRoot" | "gapLevel" | "gapSibling"> = DEFAULT_LAYOUT;
  private drag: {
    node: MindNode;
    movers: MindNode[];
    /** 跟着鼠标的影子；拖的全是自由主题时没有，整个分支自己跟着走（live） */
    ghost: HTMLElement | null;
    live: LiveDrag | null;
    subtree: Set<MindNode>;
    target: DropTarget | null;
    indicator: HTMLElement;
    /** 拖自由主题时，从要挂上去的节点连到它的预览线 */
    link: SVGPathElement | null;
    /** 拖普通节点时，从候选父节点连到占位块的预览线 */
    edge: SVGPathElement | null;
    /** 占位块：松手后节点会在的位置（和被拖节点一样大的虚线框） */
    slot: HTMLElement | null;
    /** 按下点相对按住节点中心的偏移（世界坐标），放到空白处时用来算自由主题的位置 */
    grab: { x: number; y: number };
    /** 最后一次指针位置（世界坐标） */
    last: { x: number; y: number } | null;
    /** 最后一次指针位置（屏幕坐标）：拖着时滚动、缩放画布，按它重新对准 */
    at: { clientX: number; clientY: number };
  } | null = null;
  /** 上一次整张图排版用的参数：拖自由主题过中线时只重排那个分支，用同一套 */
  private layoutArgs: LayoutArgs | null = null;
  /** 按下标复用的线和框（连线、外框、概要括号、标注尖角、备注连线）现在属于哪个节点 */
  private partOwner = new WeakMap<Element, string>();
  private marquee: {
    startWorld: { x: number; y: number };
    down: { clientX: number; clientY: number };
    at: { clientX: number; clientY: number };
    el: HTMLElement;
    base: Set<MindNode>;
    basePrimary: MindNode | null;
    moved?: boolean;
  } | null = null;
  private popover: HTMLElement | null = null;
  private popoverMode: PopoverMode | null = null;
  /** 各个备注弹窗整体放大了几倍（transform）：offsetWidth、记下的尺寸都是没放大的，屏幕上的大小要乘它 */
  private popZoom = new WeakMap<HTMLElement, number>();
  private popoverSave: (() => void) | null = null;
  /** 拖开的备注弹窗和节点之间的连线、跟着弹窗大小重画连线的观察器（见 armPopover） */
  private popoverLink: HTMLElement | null = null;
  private popoverObs: ResizeObserver | null = null;
  /** 备注编辑中：把文本框内容同步到节点上，返回是否有变化 */
  private popoverApply: (() => boolean) | null = null;
  /** 从非溢出备注卡片进入编辑时的自适应高度回调与清理（见 fitCardEditor） */
  private popoverFit: { run: () => void; dispose: () => void } | null = null;
  private popoverPointerUpOff: (() => void) | null = null;
  private readonly noteHover = new NoteHoverController({
    isEnabled: () => !!this.opts.noteHoverPreview?.(),
    isCanvasBusy: () => this.isBusy() || !!this.drag || !!this.pan || !!this.marquee || !!this.carry || !!this.pendingDrag?.carry || !!this.rangeDragging || !!this.cardDrag || !!this.present?.anim || !!this.mapReview || !!this.relFrom,
    canPreviewNode: (nodeId) => {
      const n = this.nodeById.get(nodeId);
      return !!n && !!this.noteShown(n) && !this.isNoteCardShown(n) && !!this.els.get(nodeId)?.isConnected;
    },
    getPopover: () =>
      this.popover && this.popover.isConnected && this.popover.dataset.id && this.popoverMode
        ? { nodeId: this.popover.dataset.id, mode: this.popoverMode, editing: this.isPopoverEditing() }
        : null,
    isCloseBlocked: () => this.isHoverPopoverCloseBlocked(),
    openHover: (nodeId) => {
      const n = this.nodeById.get(nodeId);
      if (!n || !this.noteShown(n) || this.isNoteCardShown(n)) return;
      this.toggleNotePopover(n, false, undefined, undefined, "hover");
    },
    closeHover: () => {
      if (this.popover && this.popoverMode === "hover" && !this.isPopoverEditing()) this.closePopover();
    },
    promoteToClick: () => this.promoteHoverPopover(),
  });
  private notifyTimer: number | null = null;
  private ro: ResizeObserver | null = null;
  private retryTimer: number | null = null;
  private retries = 0;
  private disposers: (() => void)[] = [];
  /** 最近一次按下的位置：编辑框失焦时，用它判断用户是不是点到了脑图外面 */
  private lastDown: { target: Element; time: number } | null = null;
  /** 正在因为用户去了外面而提交编辑：提交完不把焦点拿回来 */
  private leaving = false;
  /** 用户去了别的页面，画布放开了焦点；焦点回到画布里就清掉 */
  private away = false;
  private opts: CanvasOptions;
  private formatBar: HTMLElement | null = null;
  /** 正在编辑备注时：格式命令、快捷键改的是备注里选中的字，不是节点 */
  private noteFormat: ((fmt: InlineFormat) => void) | null = null;
  /** 备注卡片、查看备注窗口里画出来的表格（只读）：卡片或窗口没了就销毁 */
  private noteTableEds = new Set<{ el: HTMLElement; ed: TableEditor; releaseKeys?: () => void }>();
  /** 正在编辑的节点文字的编辑框（CodeMirror），和 editing 同生同灭 */
  private nodeEditor: InlineEditor | null = null;
  /** 正在编辑的标注的编辑框：文字颜色、高亮、加粗这些格式也能用在标注上（群里反馈） */
  private calloutEditor: InlineEditor | null = null;
  /** 正在编辑的概要文字（普通、跨级、关联线文字）：和标注一样能用格式栏；g 取当前这条文字容器 */
  private summaryEditing: { ed: InlineEditor; g: () => { text: string } | undefined } | null = null;
  /** 记录原地编辑框对应的提交回调，供格式栏 .is-link / ⌘K 在弹选择器前提交并收尾 */
  private inPlaceCommit = new WeakMap<InlineEditor, () => void>();
  /** 当前活跃的原地编辑框（标注、概要、关联线文字、外框标题），切换另一处编辑前先提交它 */
  private activeInPlaceEditor: InlineEditor | null = null;

  private commitActiveInPlace(): void {
    const ed = this.activeInPlaceEditor;
    if (ed) this.inPlaceCommit.get(ed)?.();
  }

  constructor(container: HTMLElement, opts: CanvasOptions) {
    this.opts = { ...opts };
    this.el = container;
    this.el.classList.add("gg-mm-root");
    liveCanvases.add(this);
    this.el.tabIndex = 0;
    this.applyThemeAttrs();
    this.el.dataset.structure = opts.structure;
    this.el.classList.toggle("is-editable", opts.editable);
    this.el.classList.toggle("is-embedded", !!opts.embedded);
    // Obsidian 移动端的边缘滑动手势会和单指平移抢事件，把侧边栏划出来。
    // 它的手势识别器见到祖先带 data-ignore-swipe 就整个跳过，这是官方留的退出口。
    this.el.dataset.ignoreSwipe = "true";
    this.toolbarPos = opts.toolbarPosition ?? "bottom";
    this.el.dataset.toolbar = this.toolbarPos;

    this.viewport = createDiv();
    this.viewport.className = "mm-viewport";
    this.svg = createSvg("svg");
    this.svg.setAttribute("class", "mm-edges");
    this.applyThemeAttrs();
    this.boxLayer = createSvg("g");
    this.boxLayer.setAttribute("class", "mm-boxes");
    this.svg.append(this.boxLayer);
    this.panelLayer = createSvg("g");
    this.panelLayer.setAttribute("class", "mm-panels");
    this.svg.append(this.panelLayer);
    this.summaryLayer = createSvg("g");
    this.summaryLayer.setAttribute("class", "mm-summaries");
    this.svg.append(this.summaryLayer);
    this.calloutLayer = createSvg("g");
    this.calloutLayer.setAttribute("class", "mm-callout-tails");
    this.svg.append(this.calloutLayer);
    this.calloutsHidden = opts.calloutsHidden?.() ?? false;
    this.noteLayer = createSvg("g");
    this.noteLayer.setAttribute("class", "mm-note-links");
    this.svg.append(this.noteLayer);
    this.relLayer = createSvg("g");
    this.relLayer.setAttribute("class", "mm-rels");
    this.svg.append(this.relLayer);
    this.notesExpanded = opts.notesExpanded?.() ?? false;
    this.nodesEl = createDiv();
    this.nodesEl.className = "mm-nodes";
    this.overlay = createDiv();
    this.overlay.className = "mm-overlay";
    this.viewport.append(this.svg, this.nodesEl, this.overlay);
    this.el.append(this.viewport);
    this.el.classList.toggle("is-range-frame", this.isSummaryFrameMode());
    this.syncMarquee();
    this.syncRangeZoom();
    this.buildToolbar();
    this.setToolbarHidden(!!opts.toolbarHidden?.());
    this.bindEvents();
    // 旧 WebView 不支持 overflow: clip；只复位根容器，不干涉备注和表格内部滚动。
    this.on(this.el, "scroll", () => this.resetRootScroll());
    this.on(this.el, "pointermove", (ev) => this.onBarPointer(ev), { capture: true });
    this.on(this.el, "pointerleave", () => {
      if (this.barPeek && !this.barKept && this.isToolbarAuto()) this.scheduleBar("hide");
      else if (!this.barPeek) this.clearBarTimer();
    });
    // 触屏点开的工具栏：点到别处就收起
    this.on(
      this.el,
      "pointerdown",
      (ev) => {
        if (ev.pointerType === "mouse" || !this.barPeek) return;
        if (!(ev.target as HTMLElement).closest?.(".gg-mm-toolbar, .mm-menu, .mm-node-palette")) this.setBarPeek(false);
      },
      { capture: true },
    );
    // 底部的栏自己动了（动画开始得晚、画布大小没变）：动画一结束就再量一次
    for (const type of ["transitionend", "animationend"] as const) {
      this.onDoc(type, (ev) => {
        if (!this.opts.embedded && (ev.target as Element | null)?.matches?.(MOBILE_BARS)) this.updateBottomInset();
      });
    }
    this.applyBackground();
    // 临时浮出的标注：点到别处就收起（捕获阶段，别的处理拦下事件也照样收）
    this.el.addEventListener(
      "pointerdown",
      (ev) => {
        if (!this.peekCallout || this.editingCallout) return;
        if ((ev.target as HTMLElement).closest?.(".mm-callout, .mm-callout-icon")) return;
        this.peekCallout = null;
        if (this.doc && this.els.size) this.reflow();
      },
      true,
    );

    if (typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(() => {
        this.readViewSize();
        // 刚点了节点里的链接、在旁边分屏打开了笔记：画布仍可见且真正变窄或变矮时，把点的节点带回视野（同窗格切标签隐藏为 0×0 或切回原尺寸不触发）
        const link = this.linkNode && performance.now() < this.linkNode.until ? this.linkNode : null;
        const cw = this.el.clientWidth;
        const ch = this.el.clientHeight;
        const kept = link && cw > 0 && ch > 0 && (cw < link.w || ch < link.h) ? this.nodeById.get(link.id) : null;
        if (kept && link) this.el.win.requestAnimationFrame(() => this.revealLinkNode(kept, link));
        // 备注弹窗开着（手机、平板上双击备注编辑，弹出键盘画布变矮）：先不挪视口。
        // 挪视口要 applyTransform，它会关掉弹窗，编辑框一闪就没了；弹窗关了以后下一次变尺寸再照常放回中间 / 自动适应
        const holdView = !!this.popover?.isConnected;
        if (holdView) {
          this.liftPopover();
          // 键盘是一点点升起来的，编辑器的光标也可能晚一点才放好：稍后再看一次
          window.setTimeout(() => this.liftPopover(), 300);
        }
        // 恢复的视口：按现在的大小把原来的中心放回中间（下面的重画会直接返回，所以放在前面）
        if (this.viewAnchor && !holdView && this.applyViewAnchor()) {
          this.applyTransform();
        }
        if (this.needsRender) {
          this.render();
          return;
        }
        if (!this.hasView && this.initialFit()) {
          this.hasView = true;
          this.refitSize = `${this.el.clientWidth}x${this.el.clientHeight}`;
        } else if (!holdView) this.autoRefitIfNeeded();
        // 从看不见变成看得见（后台标签页切过来、侧栏展开）：藏着的时候量的尺寸可能不准
        const visible = this.el.clientWidth > 0 && this.el.clientHeight > 0;
        if (visible && this.styleSizes) this.scheduleRestyle();
        if (visible && !this.wasVisible) this.scheduleSizeCheck();
        this.wasVisible = visible;
        this.updateBottomInset();
        this.settleBottomInset();
        this.positionNodebar();
        this.scheduleMinimap();
        this.updateKeyboardEditing();
      });
      this.ro.observe(this.el);
      this.noteRo = new ResizeObserver((list) => {
        if (list.some((e) => !this.noteFits(e))) this.scheduleReflow();
      });
    }
    // 字体加载完：节点文字的宽度会变
    const fonts = this.el.ownerDocument.fonts;
    if (fonts) {
      const onFonts = () => this.scheduleSizeCheck();
      fonts.addEventListener("loadingdone", onFonts);
      this.sizeCheckCleanup = () => fonts.removeEventListener("loadingdone", onFonts);
    }
    // 软键盘弹出 / 收起：编辑中跟着让开、恢复工具栏（#92）。画布变矮变高时 ResizeObserver 会叫，另外两个来源：
    // iOS 上键盘盖在网页上、画布大小不变，只有可见区域变矮；安卓收起键盘时，Obsidian 写回 --keyboard-height: 0 比画布变高晚
    const doc = this.el.ownerDocument;
    if (doc.body.classList.contains("is-mobile")) {
      const onKb = () => {
        if (this.editing || this.kbEditing) this.updateKeyboardEditing();
      };
      const vv = (doc.defaultView ?? window).visualViewport;
      if (vv) {
        vv.addEventListener("resize", onKb);
        this.disposers.push(() => vv.removeEventListener("resize", onKb));
      }
      const mo = new MutationObserver(onKb);
      mo.observe(doc.documentElement, { attributes: true, attributeFilter: ["style"] });
      this.disposers.push(() => mo.disconnect());
    }
  }

  // ---------- 公共 API ----------

  setDoc(doc: MindDoc): void {
    this.flush();
    // 拖到一半内容换了（撤销、别处改了笔记）：手里的是旧节点，放下也存不进去
    if (this.drag) this.endDrag(false);
    this.endCarry(false);
    this.cancelRange?.();
    if (this.marquee) this.endMarquee();
    const paths = [...this.selected].map(pathOf);
    const primaryPath = this.primary ? pathOf(this.primary) : null;
    const focusPath = this.focusRoot ? pathOf(this.focusRoot) : null;
    const relFrom = this.relFrom;
    const relPath = relFrom ? pathOf(relFrom.node) : null;
    const groupEndPath = (n: MindNode, kind: GroupKind): string | null => {
      const [, to] = groupRange(n, kind);
      const endNode = n.parent?.children[to];
      return endNode ? pathOf(endNode) : null;
    };
    const activeGroupSnap = this.activeGroup
      ? { path: pathOf(this.activeGroup), endPath: groupEndPath(this.activeGroup, this.activeKind), kind: this.activeKind }
      : null;
    const hoverGroupSnap = this.hoverGroup
      ? { path: pathOf(this.hoverGroup), endPath: groupEndPath(this.hoverGroup, this.hoverGroupKind), kind: this.hoverGroupKind }
      : null;
    const activeXPath = this.activeX ? pathOf(this.activeX) : null;
    const hoverXPath = this.hoverX ? pathOf(this.hoverX) : null;
    const hoverXNowPath = this.hoverXNow ? pathOf(this.hoverXNow) : null;
    const topicEndPath = this.primary && isSummaryTopic(this.primary) && this.primary.topicOf ? groupEndPath(this.primary.topicOf, "summary") : null;
    this.doc = doc;
    this.pendingTopicRevert = null;
    this.boxAnchors = this.boxAnchorIds();
    // 连线连到一半：起点换成新文档里的同一个节点，没有了就取消（不然连好的线存不进去）
    if (relPath !== null) {
      const node = findByPath(doc.root, relPath);
      const from = node && { kind: relFrom!.kind, node };
      if (from && endHolder(from)) this.relFrom = from;
      else this.cancelRel();
    }
    this.resolveNoteCards();
    this.focusRoot = focusPath !== null ? findByPath(doc.root, focusPath) : null;
    if (this.focusRoot === doc.root) this.focusRoot = null;
    this.editing = null;
    this.selected = new Set(paths.map((p) => findByPath(doc.root, p)).filter((n): n is MindNode => !!n));
    this.primary = primaryPath !== null ? findByPath(doc.root, primaryPath) : null;
    if (this.primary && !this.selected.has(this.primary)) this.primary = null;
    const groupSibs = (parent: MindNode) => (!parent.parent ? parent.children.filter((c) => !c.float) : parent.children);
    if (topicEndPath !== null && !this.primary) {
      const endNode = findByPath(doc.root, topicEndPath);
      const cov = endNode?.parent ? summaryGroups(groupSibs(endNode.parent)).get(endNode.id) : undefined;
      if (cov?.summary?.topic) {
        this.selected = new Set([cov.summary.topic]);
        this.primary = cov.summary.topic;
      }
    }
    const resolveGroup = (snap: { path: string; endPath: string | null; kind: GroupKind } | null): MindNode | null => {
      if (!snap) return null;
      const direct = findByPath(doc.root, snap.path);
      if (direct && (snap.kind === "summary" ? !!direct.summary : this.hasBox(direct))) return direct;
      if (snap.endPath !== null) {
        const endNode = findByPath(doc.root, snap.endPath);
        if (endNode?.parent) {
          const sibs = groupSibs(endNode.parent);
          const cov = (snap.kind === "summary" ? summaryGroups(sibs) : boxGroups(sibs)).get(endNode.id);
          if (cov) return cov;
        }
      }
      return null;
    };
    const resolveCross = (p: string | null): MindNode | null => {
      if (p === null) return null;
      const n = findByPath(doc.root, p);
      return n?.xsummary ? n : null;
    };
    this.activeGroup = resolveGroup(activeGroupSnap);
    if (this.activeGroup && activeGroupSnap) this.activeKind = activeGroupSnap.kind;
    this.hoverGroup = resolveGroup(hoverGroupSnap);
    if (this.hoverGroup && hoverGroupSnap) this.hoverGroupKind = hoverGroupSnap.kind;
    this.activeX = resolveCross(activeXPath);
    this.hoverX = resolveCross(hoverXPath);
    this.hoverXNow = resolveCross(hoverXNowPath);
    this.render();
    if (this.search) this.runSearch(this.search.input.value, false);
    // 第一次打开：重启时可能在样式、字体还没就绪时就排了版，过一会儿核对一下尺寸
    if (!this.sizeCheckedOnce) {
      this.sizeCheckedOnce = true;
      this.scheduleSizeCheck();
    }
  }

  /** 整张图现在按什么结构排 */
  getStructure(): Structure {
    return this.opts.structure;
  }

  getDoc(): MindDoc | null {
    return this.doc;
  }

  setStructure(structure: Structure): void {
    if (this.opts.structure === structure) return;
    this.opts.structure = structure;
    this.el.dataset.structure = structure;
    if (this.structureButton) this.tip(this.structureButton, this.structureTipText(), "toolbar");
    this.render();
  }

  /** 根元素上的主题属性：data-theme 用内置主题（自定义主题取它的基础），自定义的另挂 data-custom */
  private applyThemeAttrs(): void {
    const id = this.opts.theme;
    this.el.dataset.theme = baseThemeOf(id);
    if (isThemeName(id)) delete this.el.dataset.custom;
    else this.el.dataset.custom = id;
    const th = resolveTheme(id);
    this.el.dataset.branchColors = th.branchColors ? "true" : "false";
    this.svg?.classList.toggle("is-dashed", this.opts.edge?.dashed ?? !!th.dashed);
  }

  getTheme(): ThemeId {
    return this.opts.theme;
  }

  /** 这张图自己的画布背景（frontmatter 的 mindmap-background）；null 是跟随主题 */
  setBackground(color: string | null): void {
    const next = canvasColor(color);
    if (next === (this.opts.background ?? null)) return;
    this.opts.background = next;
    this.applyBackground();
  }

  /** 深色模式自动配一个深色，和自定义主题的「画布背景」一样；两个颜色都写上，由样式表按模式选 */
  private applyBackground(): void {
    const c = canvasColor(this.opts.background);
    this.opts.background = c;
    this.el.classList.toggle("has-canvas-bg", !!c);
    if (c) {
      this.el.style.setProperty("--mm-canvas-bg", c);
      this.el.style.setProperty("--mm-canvas-bg-dark", darkVariant(c, "fill"));
    } else {
      this.el.style.removeProperty("--mm-canvas-bg");
      this.el.style.removeProperty("--mm-canvas-bg-dark");
    }
  }

  private isDarkTheme(): boolean {
    return this.el.closest(".theme-light, .theme-dark")?.classList.contains("theme-dark") ?? false;
  }

  /** 选这张图的画布背景。anchor：工具栏上的按钮；point：空白处右键的位置 */
  private openBackgroundPalette(anchor: HTMLElement | null, point?: { x: number; y: number }): void {
    this.textColorMenu?.remove();
    this.textColorMenu = null;
    if (!this.opts.editable || !this.opts.onBackgroundChange) return;
    let cleanup = () => undefined as void;
    const close = () => {
      cleanup();
      pal.remove();
      if (this.textColorMenu === pal) this.textColorMenu = null;
    };
    const apply = (c: string | null) => {
      const before = this.opts.background ?? null;
      this.setBackground(c);
      if ((this.opts.background ?? null) !== before) this.opts.onBackgroundChange?.(this.opts.background ?? null);
    };
    const pal = createPalette(this.el.ownerDocument, {
      text: { ...paletteText(), common: t("canvas.background") },
      common: CANVAS_COLORS,
      recent: [],
      alpha: false,
      defaultAlpha: 100,
      paint: (b, c) => {
        b.style.background = this.isDarkTheme() ? darkVariant(c, "fill") : c;
        b.classList.toggle("is-current", c === this.opts.background);
      },
      label: (c) => c,
      noneLabel: t("canvas.backgroundNone"),
      onPick: (c) => {
        close();
        apply(c);
      },
      // 系统取色器开着时色板会关掉，选好照样换上
      onCustom: () => apply,
      tip: (b, text) => this.tip(b, text),
    });
    pal.classList.add("mm-node-palette", "mm-bg-palette");
    this.el.append(pal);
    if (anchor) this.placeAtAnchor(pal, anchor);
    else {
      pal.style.left = `${Math.max(4, Math.min(point?.x ?? 0, this.el.clientWidth - pal.offsetWidth - 4))}px`;
      pal.style.top = `${Math.max(4, Math.min(point?.y ?? 0, this.el.clientHeight - pal.offsetHeight - 4))}px`;
    }
    cleanup = this.dismissOnOutside(pal, close);
    this.textColorMenu = pal;
  }

  setTheme(theme: ThemeId): void {
    this.opts.theme = theme;
    this.applyThemeAttrs();
    if (this.themeButton) this.tip(this.themeButton, this.themeTipText(), "toolbar");
    this.render();
  }

  setEdge(edge: EdgeOptions): void {
    this.opts.edge = { ...edge };
    this.svg.classList.toggle("is-dashed", edge.dashed ?? !!resolveTheme(this.opts.theme).dashed);
    if (this.edgeButton) this.tip(this.edgeButton, this.edgeTipText(), "toolbar");
    if (this.doc) this.reflow();
  }

  private edgeTipText(): string {
    const shape = this.opts.edge?.shape;
    return t("canvas.edgeTip", { name: shape ? t(`edge.${shape}`) : t("edge.theme") });
  }

  private toggleEdgeMenu(anchor: HTMLElement): void {
    if (this.edgeMenu) {
      this.closeEdgeMenu();
      return;
    }
    const cur = this.opts.edge ?? {};
    const th = resolveTheme(this.opts.theme);
    const dashed = cur.dashed ?? !!th.dashed;
    const sharp = cur.sharp ?? !!th.sharp;
    const pick = (next: EdgeOptions) => {
      this.setEdge(next);
      this.opts.onEdgeChange?.(next);
    };
    const shapes: (EdgeStyle | undefined)[] = [undefined, "curve", "elbow", "straight"];
    this.edgeMenu = this.buildMenu(
      [
        ...shapes.map((shape) => ({
          label: shape ? t(`edge.${shape}`) : t("edge.theme"),
          active: cur.shape === shape,
          run: () => pick({ ...cur, shape }),
        })),
        { label: t("edge.dashed"), active: dashed, run: () => pick({ ...cur, dashed: !dashed }) },
        { label: t("edge.rounded"), active: !sharp, run: () => pick({ ...cur, sharp: !sharp }) },
      ],
      anchor,
      () => this.closeEdgeMenu(),
    );
  }

  private closeEdgeMenu(): void {
    this.edgeMenu?.remove();
    this.edgeMenu = null;
  }

  private themeTipText(): string {
    return t("canvas.themeTip", { name: themeShortLabel(this.opts.theme) });
  }

  private toggleThemeMenu(anchor: HTMLElement): void {
    if (this.themeMenu) {
      this.closeThemeMenu();
      return;
    }
    this.themeMenu = this.buildMenu(
      [
        ...themeIds().map((id) => ({
          label: themeLabel(id),
          active: id === this.opts.theme,
          run: () => {
            this.setTheme(id);
            this.opts.onThemeChange?.(id);
          },
        })),
        ...(this.opts.onBackgroundChange ? [{ label: t("menu.background"), divider: true, run: () => this.openBackgroundPalette(anchor) }] : []),
      ],
      anchor,
      () => this.closeThemeMenu(),
    );
  }

  private closeThemeMenu(): void {
    this.themeMenu?.remove();
    this.themeMenu = null;
  }

  getBounds(): Bounds | null {
    return this.layout?.bounds ?? null;
  }

  /** 导出、复制成图片：整张图的节点都建出来（大图平时只建视口附近的），节点里的表格整个展开 */
  async withFullTables<T>(fn: () => Promise<T>): Promise<T> {
    return this.withAllNodes(() => this.fullTablesInner(fn));
  }

  /** 刚建出来的节点里的图片：等加载完（最多 5 秒）再按真实大小排一次，导出的位置才对 */
  private async waitImages(): Promise<void> {
    const pending = [...this.nodesEl.querySelectorAll<HTMLImageElement>(".gg-mm-node img")].filter((img) => !img.complete);
    if (!pending.length) return;
    await Promise.race([
      Promise.all(pending.map((img) => new Promise<void>((r) => {
        img.addEventListener("load", () => r(), { once: true });
        img.addEventListener("error", () => r(), { once: true });
      }))),
      new Promise<void>((r) => window.setTimeout(r, 5000)),
    ]);
    if (this.doc) this.reflow();
  }

  /**
   * 导出图片 / PDF 时节点里的表格完整展开（小红书反馈：大表格导出只有节点里看得到的那一块，还带着滚动条和淡出）：
   * 去掉表格的最大宽高、不滚动不淡出，重新量一遍排版，导出完再还原。画布上平时的样子不变
   */
  private async fullTablesInner<T>(fn: () => Promise<T>): Promise<T> {
    const scrolls = [...this.nodesEl.querySelectorAll<HTMLElement>(".mm-node-table .ggt-scroll")];
    const clipped = scrolls.some((s) => s.scrollWidth > s.clientWidth + 1 || s.scrollHeight > s.clientHeight + 1);
    if (!clipped || !this.doc) return fn();
    for (const s of scrolls) {
      s.scrollLeft = 0;
      s.scrollTop = 0;
    }
    // 滚回顶上后吸顶的表头要先归位（滚动事件里挪的），等一帧
    await new Promise<void>((r) => this.el.win.requestAnimationFrame(() => r()));
    this.el.classList.add("is-export-full");
    this.reflow();
    try {
      return await fn();
    } finally {
      this.el.classList.remove("is-export-full");
      if (this.doc) this.reflow();
    }
  }

  /** 导出用：节点层与连线层 */
  get layers(): { nodes: HTMLElement; edges: SVGSVGElement } {
    return { nodes: this.nodesEl, edges: this.svg };
  }

  getSelection(): MindNode[] {
    return [...this.selected];
  }

  /** Tab 提交父节点后，下一层新节点还只存在于正在输入的画布里。 */
  getNewChildParentPath(): string | null {
    return this.editingIsNew && this.editing?.parent ? pathOf(this.editing.parent) : null;
  }

  getSelectedPath(): string | null {
    return this.primary ? pathOf(this.primary) : null;
  }

  getActiveGroupPath(): ActiveGroupPath | null {
    if (this.activeGroup) return { kind: this.activeKind, path: pathOf(this.activeGroup) };
    if (this.activeX) return { kind: "cross", path: pathOf(this.activeX) };
    return null;
  }

  restoreActiveGroup(state: ActiveGroupPath | null): void {
    if (!state) return;
    if (!this.doc || !this.layout) {
      this.pendingActiveGroup = state;
      return;
    }
    const node = findByPath(this.doc.root, state.path);
    if (!node) return;
    if (!this.nodeById.has(node.id)) {
      this.pendingActiveGroup = state;
      return;
    }
    if (state.kind === "cross" && node.xsummary) this.activateCross(node);
    else if (state.kind === "summary" && node.summary) this.activateGroup(node, "summary");
    else if (state.kind === "box" && this.hasBox(node)) this.activateGroup(node, "box");
  }

  /** 正在恢复以前的选中，不是用户点的：分屏联动不让旁边的笔记跟着跳 */
  get isRestoringSelection(): boolean {
    return this.restoringSelection;
  }
  private restoringSelection = false;

  /** 恢复以前的选中。节点还没画出来就先记着，画好了再来一次，所以「在恢复」记在这里，不记在调用的地方 */
  selectPath(path: string | null): void {
    if (!this.doc || path === null) return;
    const node = findByPath(this.doc.root, path);
    if (!node) return;
    if (this.nodeById.has(node.id)) {
      this.restoringSelection = true;
      try {
        this.select(node);
      } finally {
        this.restoringSelection = false;
      }
      this.quietSelect();
    } else this.pendingSelectPath = path;
  }

  /**
   * 选中路径对应的节点并移到画布中间（从 Markdown 切回来时用）。节点藏在折叠里就退到
   * 最近的可见祖先，不去改折叠状态（那会改文件）。还没渲染就等首次渲染再做
   */
  revealPath(path: string, steady = false, recordJump = true): void {
    if (!this.doc) {
      this.pendingReveal = path;
      this.pendingSteady = steady;
      this.pendingRevealRecord = recordJump;
      return;
    }
    let node = findByPath(this.doc.root, path);
    if (!node) return;
    for (let a = node.parent; a; a = a.parent) if (a.folded) node = a;
    const p = this.layout?.placed.get(node.id);
    if (!p) {
      this.pendingReveal = path;
      this.pendingSteady = steady;
      this.pendingRevealRecord = recordJump;
      return;
    }
    const origin = recordJump ? this.captureJumpSpot() : null;
    this.select(node);
    this.quietSelect();
    // 同一个标签页在 Markdown 和脑图之间来回切（群里反馈：切两次焦点就丢了）：节点就在眼前时视口一点不动，
    // 看不到才把它移过来，缩放也不改
    if (steady && this.hasView) {
      if (!this.rectInView(p)) this.showBranch(node);
      this.recordJumpIfMoved(origin);
      return;
    }
    // 适应画布后整张大图可能缩得很小，跳过来的节点要看得清
    if (this.k < 0.8) this.k = 1;
    this.showBranch(node);
    this.hasView = true;
    this.recordJumpIfMoved(origin);
  }

  /** node 和它展开着的子孙（含概要主题）在画布上占的范围 */
  private branchBox(node: MindNode): { x: number; y: number; w: number; h: number } | null {
    const placed = this.layout?.placed;
    const p0 = placed?.get(node.id);
    if (!placed || !p0) return null;
    const b0 = outerBox(p0);
    let x1 = b0.x;
    let y1 = b0.y;
    let x2 = b0.x + b0.w;
    let y2 = b0.y + b0.h;
    const visit = (n: MindNode) => {
      for (const c of [...visibleChildren(n), ...visibleTopics(n)]) {
        const q = placed.get(c.id);
        if (q) {
          const p = outerBox(q);
          x1 = Math.min(x1, p.x);
          y1 = Math.min(y1, p.y);
          x2 = Math.max(x2, p.x + p.w);
          y2 = Math.max(y2, p.y + p.h);
        }
        visit(c);
      }
    };
    visit(node);
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }

  /**
   * 跳到某个节点（点链接、PDF 跳回来、从 Markdown 切过来）时摆画面：节点连同它展开的分支一起看。
   * 分支放得下就整个居中；放不下就把节点贴在分支生长方向的反面（往右长贴左边、往左长贴右边、往下长贴上边），
   * 另一个方向不偏的就让节点居中。以前一律把节点放正中，往右长的图左半边全是空的、右边的内容反而出了画面（群里反馈）
   */
  private showBranch(node: MindNode): void {
    const p = this.layout?.placed.get(node.id);
    const box = this.branchBox(node);
    if (!p || !box) return;
    const k = this.k;
    const m = 56;
    const cw = this.el.clientWidth;
    const ch = this.el.clientHeight;
    const axis = (bLo: number, bLen: number, nLo: number, nLen: number, view: number): number => {
      if (bLen * k <= view - 2 * m) return view / 2 - (bLo + bLen / 2) * k;
      const after = bLo + bLen > nLo + nLen + 1 && bLo >= nLo - 1;
      const before = bLo < nLo - 1 && bLo + bLen <= nLo + nLen + 1;
      if (after) return m - nLo * k;
      if (before) return view - m - (nLo + nLen) * k;
      return view / 2 - (nLo + nLen / 2) * k;
    };
    this.stopPanAnim();
    this.tx = axis(box.x, box.w, p.x, p.w, cw);
    this.ty = axis(box.y, box.h, p.y, p.h, ch);
    this.applyTransform();
  }
  private pendingReveal: string | null = null;
  private pendingSteady = false;
  private pendingRevealRecord = true;

  /** 画布坐标里的这块矩形是否整个在可视区里（留一点边） */
  private rectInView(r: { x: number; y: number; w: number; h: number }): boolean {
    const m = 8;
    const x = r.x * this.k + this.tx;
    const y = r.y * this.k + this.ty;
    return x >= m && y >= m && x + r.w * this.k <= this.el.clientWidth - m && y + r.h * this.k <= this.el.clientHeight - m;
  }

  /** 选中的节点，没选中就是离可视区中心最近的节点（切回 Markdown 时定位用） */
  getFocusPath(): string | null {
    if (this.primary) return pathOf(this.primary);
    if (!this.layout) return null;
    const cx = (this.el.clientWidth / 2 - this.tx) / this.k;
    const cy = (this.el.clientHeight / 2 - this.ty) / this.k;
    let best: MindNode | null = null;
    let bd = Infinity;
    for (const p of this.layout.placed.values()) {
      const dx = Math.max(p.x - cx, 0, cx - p.x - p.w);
      const dy = Math.max(p.y - cy, 0, cy - p.y - p.h);
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        best = p.node;
      }
    }
    return best ? pathOf(best) : null;
  }

  /**
   * 点了指向这张图里某个节点的链接（[[笔记#^abc]]、[[笔记#标题]]）：折叠着的上级展开，
   * 聚焦着别的分支就退出聚焦，然后选中、居中、闪一下。找不到这个节点返回 false
   */
  revealSubpath(subpath: string, recordJump = true): boolean {
    const node = this.doc && findSubpathNode(this.doc.root, subpath);
    return !!node && this.revealNode(node, recordJump);
  }

  /** 按路径找节点再 revealNode（PDF++ 这类按行号跳回来的） */
  revealPathFlash(path: string, recordJump = true): boolean {
    const node = this.doc && findByPath(this.doc.root, path);
    return !!node && this.revealNode(node, recordJump);
  }

  private revealNode(node: MindNode, recordJump = true): boolean {
    const origin = recordJump ? this.captureJumpSpot() : null;
    if (this.focusRoot && node !== this.focusRoot && !isAncestor(this.focusRoot, node)) this.exitFocus(false, false);
    let unfolded = false;
    for (let p = node.parent; p; p = p.parent) {
      if (p.folded) {
        p.folded = false;
        unfolded = true;
      }
    }
    if (unfolded) {
      this.render();
      if (this.opts.editable) this.notify();
    }
    this.revealPath(pathOf(node), false, false);
    this.flashNode(node);
    this.recordJumpIfMoved(origin);
    return true;
  }

  clearJumpHistory(): void {
    this.jumpHistory.clear();
    this.notifyJumpHistory();
  }

  private notifyJumpHistory(): void {
    this.opts.onJumpHistoryChange?.();
  }

  canJumpBack(): boolean {
    return this.jumpHistory.canBack();
  }

  canJumpForward(): boolean {
    return this.jumpHistory.canForward();
  }

  jumpBack(): boolean {
    if (!this.doc || !this.jumpHistory.canBack()) return false;
    if (this.editing) this.commitEdit();
    const cur = this.captureJumpSpot() ?? {
      nodeId: this.primary?.id ?? null,
      path: this.primary ? pathOf(this.primary) : null,
      tx: this.tx,
      ty: this.ty,
      k: this.k,
      focusPath: this.focusRoot ? pathOf(this.focusRoot) : null,
    };
    const target = this.jumpHistory.back(cur);
    if (!target) return false;
    this.restoreJumpSpot(target);
    this.notifyJumpHistory();
    return true;
  }

  jumpForward(): boolean {
    if (!this.doc || !this.jumpHistory.canForward()) return false;
    if (this.editing) this.commitEdit();
    const cur = this.captureJumpSpot() ?? {
      nodeId: this.primary?.id ?? null,
      path: this.primary ? pathOf(this.primary) : null,
      tx: this.tx,
      ty: this.ty,
      k: this.k,
      focusPath: this.focusRoot ? pathOf(this.focusRoot) : null,
    };
    const target = this.jumpHistory.forward(cur);
    if (!target) return false;
    this.restoreJumpSpot(target);
    this.notifyJumpHistory();
    return true;
  }

  private captureJumpSpot(): JumpSpot | null {
    if (!this.doc || !this.hasView || !Number.isFinite(this.tx) || !Number.isFinite(this.ty) || !Number.isFinite(this.k) || this.k <= 0) {
      return null;
    }
    return {
      nodeId: this.primary?.id ?? null,
      path: this.primary ? pathOf(this.primary) : null,
      tx: this.tx,
      ty: this.ty,
      k: this.k,
      focusPath: this.focusRoot ? pathOf(this.focusRoot) : null,
    };
  }

  private recordJumpOrigin(group?: string | null, spot?: JumpSpot | null): boolean {
    const s = spot === undefined ? this.captureJumpSpot() : spot;
    const ok = s ? this.jumpHistory.record(s, group) : false;
    if (ok) this.notifyJumpHistory();
    return ok;
  }

  private recordJumpIfMoved(origin: JumpSpot | null, group?: string | null): void {
    if (!origin) return;
    const after = this.captureJumpSpot();
    if (!after || !sameJumpSpot(origin, after)) {
      this.recordJumpOrigin(group, origin);
    }
  }

  private findNodeById(id: string): MindNode | null {
    const hit = this.nodeById.get(id);
    if (hit) return hit;
    if (!this.doc) return null;
    let found: MindNode | null = null;
    walkMap(this.doc.root, (n) => {
      if (!found && n.id === id) found = n;
    });
    return found;
  }

  private restoreJumpSpot(spot: JumpSpot): void {
    if (!this.doc) return;
    const doc = this.doc;
    this.jumpHistory.withRestoring(() => {
      this.stopPanAnim();
      this.cancelTapCenter();
      this.clearViewAnchor();
      this.closePopover();
      const wantFocus = spot.focusPath !== null ? findByPath(doc.root, spot.focusPath) : null;
      const nextFocus = wantFocus && wantFocus !== doc.root ? wantFocus : null;
      if (this.focusRoot !== nextFocus) {
        this.focusRoot = nextFocus;
        this.render();
      }
      this.userView = true;
      this.hasView = true;
      this.tx = spot.tx;
      this.ty = spot.ty;
      this.k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, spot.k));
      this.applyTransform();
      const { visibleNode } = resolveJumpTarget(spot, {
        findById: (id) => this.findNodeById(id),
        findByPath: (p) => findByPath(doc.root, p),
      });
      if (
        visibleNode &&
        (!this.focusRoot || visibleNode === this.focusRoot || isAncestor(this.focusRoot, visibleNode)) &&
        this.layout?.placed.get(visibleNode.id)
      ) {
        this.select(visibleNode);
        this.flashNode(visibleNode);
      } else {
        this.select(null);
      }
      this.positionNodebar();
    });
  }

  /**
   * 跟随 Markdown 光标：选中节点，看不见时才挪画面。折叠着的：expand 时展开上级（和点链接跳过来一样，
   * 展开会写进笔记），否则选最近的可见祖先
   */
  followPath(path: string, expand = false): void {
    if (!this.doc || this.editing || this.editingCallout) return;
    let node = findByPath(this.doc.root, path);
    if (!node) return;
    if (expand && this.opts.editable) {
      let unfolded = false;
      for (let a = node.parent; a; a = a.parent) {
        if (a.folded) {
          a.folded = false;
          unfolded = true;
        }
      }
      if (unfolded) {
        this.render();
        this.notify();
      }
    }
    for (let a = node.parent; a; a = a.parent) if (a.folded) node = a;
    if (!this.layout?.placed.get(node.id)) return;
    this.select(node);
    this.quietSelect();
    this.ensureVisible(node);
    this.flashNode(node);
  }

  /** 联动跳过来的节点外面闪一圈，看得出是哪个；只是动画，不改 class，重画节点也不留痕迹 */
  private flashNode(node: MindNode): void {
    const el = this.els.get(node.id);
    if (!el?.animate) return;
    const color = el.win.getComputedStyle(el).getPropertyValue("--mm-selection").trim() || "#155dff";
    el.animate([{ boxShadow: `0 0 0 6px ${color}` }, { boxShadow: `0 0 0 2px ${color}`, offset: 0.6 }, { boxShadow: "0 0 0 0 transparent" }], { duration: 1200, easing: "ease-out" });
  }

  /** 节点 DOM 全部重建（内容签名没变也重建），用在标记定义这类影响渲染、但不在签名里的设置变了之后 */
  redrawAll(): void {
    this.elSigs = new WeakMap();
    this.elContent = new WeakMap();
    this.syncMarquee();
    this.render();
  }

  /** 根据 leftDrag 设置同步空白画布光标状态（框选模式显示箭头） */
  syncMarquee(): void {
    this.el.classList.toggle("is-marquee", !!this.opts.marqueeDrag?.());
  }

  private clearPan(): void {
    this.pan = null;
    this.el.classList.remove("is-panning");
  }

  /** 只刷新当前画布的浮动工具栏（含触屏关联线工具栏）和主工具栏按钮激活态，不重建主工具栏 */
  refreshNodebar(): void {
    this.dropNodebar();
    this.positionNodebar();
    this.updateNodebarButton();
  }

  refreshBars(): void {
    this.toolbarDragOff?.();
    this.toolbarDragOff = null;
    this.toolbar?.remove();
    this.toolbarHandle?.remove();
    this.toolbarHandle = null;
    this.relButton = null;
    this.nodebarButton = null;
    this.closeToolPanel();
    this.buildToolbar();
    this.dropNodebar();
    this.render();
    // 格式栏的开关也可能刚变（命令「切换格式栏」）：编辑中按新的设置收起或浮出来
    this.formatBar?.remove();
    this.formatBar = null;
    this.updateFormatBar();
  }

  /**
   * 画布的宽高：ResizeObserver 和 render() 开头记下来的值。平移缩放时每一下都要报视口，
   * 现场读 clientWidth 会在刚写完一大批节点位置时强制整图重排（大图打开时白白多一次）
   */
  private viewW = 0;
  private viewH = 0;
  private lastViewW = 0;
  private lastViewH = 0;
  private readViewSize(): void {
    this.viewW = this.el.clientWidth;
    this.viewH = this.el.clientHeight;
    if (this.viewW > 0 && this.viewH > 0) {
      this.lastViewW = this.viewW;
      this.lastViewH = this.viewH;
    }
  }

  getViewState(): ViewState {
    if (!this.viewW || !this.viewH) this.readViewSize();
    const cw = this.viewW || this.lastViewW;
    const ch = this.viewH || this.lastViewH;
    return cw && ch ? { tx: this.tx, ty: this.ty, k: this.k, cw, ch } : { tx: this.tx, ty: this.ty, k: this.k };
  }

  /** 恢复视口；之后首次渲染不再自动适应画布 */
  setViewState(state: ViewState, auto = false): void {
    // 坏掉的视口（空值、文字、无穷大）不用，免得之后的平移缩放全算错
    if (![state.tx, state.ty, state.k].every((v) => typeof v === "number" && Number.isFinite(v)) || state.k <= 0) return;
    // auto：编辑写回后接着显示的自动视口，不算用户调过，但先别重新适应
    if (auto) this.viewFrozen = true;
    else this.userView = true;
    this.tx = state.tx;
    this.ty = state.ty;
    this.k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, state.k));
    this.hasView = true;
    this.clearViewAnchor();
    this.viewAnchor =
      state.cw && state.ch && Number.isFinite(state.cw) && Number.isFinite(state.ch) ? { cx: (state.cw / 2 - this.tx) / this.k, cy: (state.ch / 2 - this.ty) / this.k, tx: this.tx, ty: this.ty } : null;
    this.applyViewAnchor();
    this.applyTransform();
  }

  private clearViewAnchor(): void {
    this.viewAnchor = null;
    if (this.viewAnchorTimer !== null) {
      this.el.win.clearTimeout(this.viewAnchorTimer);
      this.viewAnchorTimer = null;
    }
  }

  /**
   * 视口是在别的大小的窗格里记下的（宽窗格里记的，拿到侧边栏里恢复），或者画布大小还在变：
   * 让原来在画面中间的内容还在中间。大小没量出来（侧边栏正在展开）就等 ResizeObserver 再来；
   * 拿到有效尺寸并稳定后作废，避免之后分屏变窄时把整张图拉走
   */
  private applyViewAnchor(): boolean {
    const a = this.viewAnchor;
    if (!a) return false;
    if (this.tx !== a.tx || this.ty !== a.ty) {
      this.clearViewAnchor();
      return false;
    }
    const cw = this.el.clientWidth;
    const ch = this.el.clientHeight;
    if (!cw || !ch) return false;
    const nextTx = cw / 2 - a.cx * this.k;
    const nextTy = ch / 2 - a.cy * this.k;
    const moved = Math.abs(nextTx - this.tx) > 1e-6 || Math.abs(nextTy - this.ty) > 1e-6;
    a.tx = this.tx = nextTx;
    a.ty = this.ty = nextTy;
    if (this.viewAnchorTimer !== null) this.el.win.clearTimeout(this.viewAnchorTimer);
    this.viewAnchorTimer = this.el.win.setTimeout(() => {
      this.viewAnchorTimer = null;
      this.viewAnchor = null;
    }, 500);
    return moved;
  }

  isEditable(): boolean {
    return this.opts.editable;
  }

  setToolbarPosition(pos: ToolbarPosition): void {
    this.toolbarPos = pos;
    this.el.dataset.toolbar = pos;
    if (this.toolbar) this.toolbar.dataset.pos = pos;
    this.updateSideInset();
    this.scheduleMinimap();
    this.updateToolbarHideIcons();
    // 弹出方向变了，工具栏上的提示要重新应用
    for (const el of this.toolbarTips) this.applyTip(el);
  }

  private structureTipText(): string {
    const label = STRUCTURES.find((s) => s.id === this.opts.structure)?.label ?? this.opts.structure;
    return t("canvas.structureTip", { name: label });
  }

  private locked = false;
  private lockButton: HTMLElement | null = null;

  isLocked(): boolean {
    return this.locked;
  }

  /** 锁定编辑：只改能不能编辑，不改文件；锁着的时候折叠也只是看，不写回 */
  setLocked(locked: boolean): void {
    if (this.locked === locked) return;
    this.locked = locked;
    this.setEditable(!locked);
    this.el.classList.toggle("is-locked", locked);
    this.updateLockButton();
  }

  private splitSyncButton: HTMLElement | null = null;
  private followButton: HTMLElement | null = null;
  private nodebarButton: HTMLElement | null = null;

  /** 同一篇的 Markdown 有没有显示着：有才显示分屏联动按钮 */
  setSplitSyncAvailable(available: boolean): void {
    this.splitSyncButton?.classList.toggle("is-hidden", !available);
    this.updateSplitSyncButton();
  }

  /** 跟随当前笔记按钮：亮着是这个标签页跟随 */
  updateFollowButton(): void {
    const b = this.followButton;
    const f = this.opts.follow;
    if (!b || !f) return;
    const on = f.on();
    b.classList.toggle("is-active", on);
    this.tip(b, on ? t("canvas.followOn") : t("canvas.followOff"), "toolbar");
  }

  /** 主工具栏的「浮动工具栏」按钮：亮着是当前视图开着 */
  updateNodebarButton(): void {
    this.nodebarButton?.classList.toggle("is-active", this.opts.showNodebar?.() !== false);
  }

  /** 按设置刷新分屏联动按钮：开着是高亮的分屏图标，关着加一道斜线 */
  updateSplitSyncButton(): void {
    const b = this.splitSyncButton;
    const sync = this.opts.splitSync;
    if (!b || !sync) return;
    const on = sync.on();
    const tool = on ? "splitSync" : "splitSyncOff";
    // 状态没变就不换图标：点按钮时脑图这边被激活、会来刷新一次，按下时点中的图标被换掉，浏览器就不发 click 了
    if (b.dataset.tool === tool && b.firstChild) return;
    b.dataset.tool = tool;
    b.replaceChildren(icon(tool));
    b.classList.toggle("is-active", on);
    this.tip(b, on ? t("canvas.splitSyncOn") : t("canvas.splitSyncOff"), "toolbar");
  }

  private updateLockButton(): void {
    const b = this.lockButton;
    if (!b) return;
    b.dataset.tool = this.locked ? "lock" : "unlock";
    b.replaceChildren(icon(this.locked ? "lock" : "unlock"));
    b.classList.toggle("is-active", this.locked);
    this.tip(b, this.locked ? t("canvas.unlockEditing") : t("canvas.lockEditing"), "toolbar");
  }

  setEditable(editable: boolean): void {
    if (this.opts.editable === editable) return;
    if (!editable) {
      this.flush();
      this.cancelRel();
    }
    this.opts.editable = editable;
    this.el.classList.toggle("is-editable", editable);
    this.relButton?.classList.toggle("is-hidden", !editable);
    this.structureButton?.classList.toggle("is-hidden", !editable);
    this.themeButton?.classList.toggle("is-hidden", !editable);
    this.edgeButton?.classList.toggle("is-hidden", !editable);
    if (this.editToggle) {
      this.editToggle.replaceChildren(icon(editable ? "check" : "pencil"));
      this.tip(this.editToggle, editable ? t("canvas.doneEditing") : t("canvas.editEmbedded"), "toolbar");
      this.editToggle.classList.toggle("is-active", editable);
    }
    if (!editable) {
      this.select(null);
      window.clearTimeout(this.hoverTimer);
      window.clearTimeout(this.hoverXTimer);
      this.activeGroup = null;
      this.hoverGroup = null;
      this.activeX = null;
      this.hoverX = null;
      this.hoverXNow = null;
    }
    // 节点里的表格跟着切只读 / 可编辑（重建编辑器）
    if (this.doc && this.tableEds.size) {
      this.render();
      this.reflow();
    } else if (this.layout) this.drawRangeHandles();
    this.positionNodebar();
    this.opts.onEditableChange?.(editable);
  }

  /**
   * 把进行中的编辑（标签、备注）同步到树上并通知，但不关闭编辑界面。
   * 视图自动保存前调用，保证写盘内容包含正在输入的文字。
   */
  /** 大纲面板里正在改名：还没提交的字也要跟着保存、合并，不然别处改了这篇笔记就丢了 */
  outlineRename: { node: MindNode; text: () => string; commit: () => void } | null = null;

  /** 画布上正在改文字或备注：这时外面来的内容先不要覆盖 */
  isBusy(): boolean {
    return !!this.editing || !!this.outlineRename || !!this.popoverApply || [...this.tableEds.values()].some((e) => e.ed.isEditing() || !!e.fsTwin?.isEditing());
  }

  syncPending(): boolean {
    let changed = false;
    if (this.editing && this.nodeEditor) {
      const text = this.fromEdit(this.nodeEditor.savedText);
      if (text && text !== this.editing.text) {
        this.editing.text = text;
        changed = true;
      }
    }
    const rename = this.outlineRename;
    if (rename) {
      const text = rename.text();
      if (text && text !== rename.node.text) {
        rename.node.text = text;
        this.render();
        changed = true;
      }
    }
    if (this.popoverApply && this.popoverApply()) changed = true;
    // 节点表格里正在输入的格子也算上（不结束编辑；稍后提交时写回的是同样的内容）
    for (const e of this.tableEds.values()) {
      const draft = e.fsTwin?.draft() ?? e.ed.draft();
      if (!draft) continue;
      const note = withTable(e.node.note, draft, e.node.kind === "list");
      if (note !== e.node.note) {
        e.node.note = note;
        changed = true;
      }
    }
    if (changed) this.notify();
    return changed;
  }

  /** 结束所有进行中的编辑并落到树上；视图卸载或换文档前调用 */
  flush(): void {
    if (this.editing) this.commitEdit(false, false);
    this.outlineRename?.commit();
    this.closePopover();
    for (const e of [...this.tableEds.values()]) {
      e.fsTwin?.flush();
      e.ed.flush();
    }
  }

  focus(): void {
    this.el.focus({ preventScroll: true });
  }

  /**
   * 用户在操作别的地方了，焦点却还在画布里（点笔记里的复选框，Obsidian 换了活动页、不给焦点）：放开焦点，
   * 不然接着按的 ⌘V、退格都落到脑图上（#64）。正在编辑的文字随失焦提交，选中的节点不变（分屏联动要用）
   */
  releaseFocus(): void {
    this.noteHover.cancelOpen();
    if (this.popoverMode === "hover") this.closePopover();
    const active = this.el.ownerDocument.activeElement as HTMLElement | null;
    if (!active || !this.el.contains(active)) return;
    this.away = true;
    active.blur();
  }

  /** 切回这张脑图：上次是自己放开的、现在焦点也没有在别处，就拿回来，键盘接着能用 */
  regainFocus(): void {
    if (!this.away) return;
    this.away = false;
    const doc = this.el.ownerDocument;
    if (!doc.activeElement || doc.activeElement === doc.body) this.focus();
  }

  /**
   * 点了以后自己会被换掉、藏起来的按钮（折叠按钮、备注卡片的收起按钮、收起 / 展开工具栏）。浏览器在按下时把焦点给按钮，它从页面上消失后，
   * 焦点就掉到 body 上：撤销、方向键都没反应，要再点一下画布。
   * 所以按下时不给按钮焦点，点下去先把焦点给画布（正在编辑的文字随失焦提交），再做事。
   * 编辑中点一下也就能折叠：以前按下时就失焦提交、重画，松手时按钮已经换了一个，click 落空
   */
  private onVanishingButton(b: HTMLElement, run: () => void): void {
    b.addEventListener("mousedown", (ev) => ev.preventDefault());
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.focus();
      run();
    });
  }

  /** 编辑完把焦点收回画布；用户已经去了外面就不收，不然会抢走别处的输入 */
  private refocus(): void {
    if (!this.leaving && !this.away) this.focus();
  }

  /**
   * 编辑框失焦后提交。失焦时新的焦点还没落定，这时把焦点收回画布，浏览器就不再给用户点的地方了：
   * 编辑节点时单击一下笔记，焦点、活动页都留在脑图，接着粘贴就多出节点（#64）
   */
  private commitOnBlur(to: Element | null, commit: () => void): void {
    this.leaving = this.isOutside(to ?? (this.lastDown && performance.now() - this.lastDown.time < 1000 ? this.lastDown.target : null));
    try {
      commit();
    } finally {
      this.leaving = false;
    }
  }

  /** 在 Obsidian 主界面里、又不在画布里。菜单、弹窗、格式栏、取色板挂在主界面外面，不算 */
  private isOutside(target: Element | null): boolean {
    return !!target && !this.el.contains(target) && !!target.closest(".app-container") && !target.closest(MOBILE_BARS);
  }

  /** 画布归不归现在的按键、粘贴；不归就顺便放开焦点 */
  private ownsInput(): boolean {
    if (!this.opts.isActive || this.opts.isActive()) return true;
    this.releaseFocus();
    return false;
  }

  destroy(): void {
    this.endCarry(false);
    this.cancelRange?.();
    this.noteHover.reset();
    this.closePopover();
    this.cancelRel();
    this.closeToolPanel();
    this.toolbarDragOff?.();
    this.nodebarDragOff?.();
    this.clearBarTimer();
    this.stopInsetWatch();
    if (this.present) this.endPresent();
    if (this.minimapFrame) this.el.win.cancelAnimationFrame(this.minimapFrame);
    if (this.windowFrame !== null) this.el.win.cancelAnimationFrame(this.windowFrame);
    if (this.trimTimer !== null) window.clearTimeout(this.trimTimer);
    this.cancelIdleMeasure();
    if (this.mapReview) this.endMapReview();
    if (this.zen) this.setZen(false);
    liveCanvases.delete(this);
    this.sizeCheckCleanup?.();
    for (const t of this.sizeCheckTimers) window.clearTimeout(t);
    if (this.restyleTimer !== null) window.clearTimeout(this.restyleTimer);
    this.nodeEditor?.destroy();
    this.ro?.disconnect();
    this.noteRo?.disconnect();
    for (const id of [...this.tableEds.keys()]) this.dropTable(id);
    for (const t of this.noteTableEds) {
      t.releaseKeys?.();
      t.ed.destroy();
    }
    this.noteTableEds.clear();
    for (const p of this.mapPreviews.values()) p.dispose();
    this.mapPreviews.clear();
    if (this.retryTimer !== null) window.clearTimeout(this.retryTimer);
    if (this.notifyTimer !== null) window.clearTimeout(this.notifyTimer);
    if (this.reflowTimer !== null) window.clearTimeout(this.reflowTimer);
    this.clearRangeSnap();
    this.cancelTapCenter();
    this.clearViewAnchor();
    this.stopPanAnim();
    if (this.touchPress) window.clearTimeout(this.touchPress.timer);
    for (const d of this.disposers) d();
    this.stopAutoScroll();
    if (this.marquee) {
      this.marquee.el.remove();
      this.marquee = null;
    }
    this.clearPan();
    this.el.replaceChildren();
    this.el.classList.remove("gg-mm-root", "is-marquee", "is-panning");
    this.crumbs = null;
    this.structureMenu = null;
    this.themeMenu = null;
    this.themeButton = null;
    this.edgeMenu = null;
    this.edgeButton = null;
    this.lightbox?.close();
    this.markerPicker = null;
    this.markerPickerCleanup = null;
    this.edgePaths = [];
    this.summaryHits = [];
    this.xsumHits = [];
    for (const c of [...this.outsideCleanups]) c();
    this.toolbarTips = [];
  }

  /** 返回是否真的适应了：容器还没量出尺寸时会失败，调用方得再试一次 */
  /** 第一次显示时的视口：按设置适应画布或回到中心；容器还没尺寸时返回 false，等下次再来 */
  private initialFit(): boolean {
    if (this.refitOnly || this.opts.initialView?.() !== "center") {
      const ok = this.fit();
      if (ok) this.refitOnly = false;
      return ok;
    }
    if (!this.el.clientWidth || !this.el.clientHeight) return false;
    this.center();
    return true;
  }

  fit(): boolean {
    if (!this.layout) return false;
    return this.fitBounds(this.layout.bounds);
  }

  /** maxK：整图适应时最大 100%，缩放到分支时允许放大 */
  private fitBounds(bounds: Bounds, maxK = 1): boolean {
    const cw = this.el.clientWidth;
    const ch = this.el.clientHeight;
    if (!cw || !ch) return false;
    // 工具栏那一边留出它占的地方，不然最靠边的节点会被盖住（预览框矮的时候最明显）
    const bar = this.toolbarInsets();
    const pad = (inset: number) => (inset ? Math.max(FIT_PADDING, inset + 12) : FIT_PADDING);
    const [top, right, bottom, left] = [pad(bar.top), pad(bar.right), pad(bar.bottom), pad(bar.left)];
    let k = Math.min(maxK, (cw - left - right) / bounds.w, (ch - top - bottom) / bounds.h);
    if (k > 0.96 && k < 1.04) k = 1;
    this.k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, k));
    this.tx = (left + cw - right) / 2 - (bounds.x + bounds.w / 2) * this.k;
    this.ty = (top + ch - bottom) / 2 - (bounds.y + bounds.h / 2) * this.k;
    this.applyTransform();
    return true;
  }

  /**
   * 工具栏从画布各边往里占了多少像素（没显示、嵌入时设成自动隐藏的都算 0）。
   * 适应画布时让开这一块；嵌入的预览框算高度时也要加上
   */
  toolbarInsets(): { top: number; right: number; bottom: number; left: number } {
    const none = { top: 0, right: 0, bottom: 0, left: 0 };
    const bar = this.toolbar;
    if (!bar?.isConnected || this.isToolbarAuto()) return none;
    if (this.opts.embedded && this.el.doc.body.hasClass("gg-mm-embed-toolbar-autohide")) return none;
    const b = bar.getBoundingClientRect();
    if (!b.width || !b.height) return none;
    const e = this.el.getBoundingClientRect();
    const clip = (v: number) => Math.max(0, Math.round(v));
    switch (bar.dataset.pos as ToolbarPosition) {
      case "top":
        return { ...none, top: clip(b.bottom - e.top) };
      case "left":
        return { ...none, left: clip(b.right - e.left) };
      case "right":
        return { ...none, right: clip(e.right - b.left) };
      default:
        return { ...none, bottom: clip(e.bottom - b.top) };
    }
  }

  /** 根节点居中，缩放归 100% */
  center(): void {
    this.k = 1;
    this.tx = this.el.clientWidth / 2;
    this.ty = this.el.clientHeight / 2;
    this.applyTransform();
  }

  /** 用户手动拖过、缩放过、点过居中：嵌入的图不再自动适应（见 autoRefit） */
  private userView = false;
  /** 编辑写回后恢复的视口：图在改，别跟着框的高度一直重新适应，画面会跳 */
  private viewFrozen = false;
  private refitSize = "";

  hasUserView(): boolean {
    return this.userView;
  }

  private userZoomBy(factor: number, sx?: number, sy?: number): void {
    this.userView = true;
    const k0 = this.k;
    this.zoomBy(factor, sx, sy);
    if (Math.abs(this.k - k0) > 1e-6) this.opts.onUserZoom?.(this.k);
  }

  /** 点「适应画布」：嵌入的图回到自动适应 */
  private userFit(): void {
    const origin = this.captureJumpSpot();
    this.userView = false;
    this.viewFrozen = false;
    this.fit();
    this.refitSize = `${this.el.clientWidth}x${this.el.clientHeight}`;
    this.recordJumpIfMoved(origin);
    this.opts.onUserFit?.();
  }

  private userCenter(): void {
    const origin = this.captureJumpSpot();
    this.userView = true;
    this.center();
    this.recordJumpIfMoved(origin);
  }

  /** 框的大小变了：嵌入的图还是自动适应的状态就重新适应 */
  private autoRefitIfNeeded(): void {
    if (!this.opts.autoRefit || !this.hasView || this.userView || this.viewFrozen || !this.layout) return;
    const size = `${this.el.clientWidth}x${this.el.clientHeight}`;
    if (size === this.refitSize || !this.el.clientWidth || !this.el.clientHeight) return;
    this.refitSize = size;
    this.fit();
  }

  zoomBy(factor: number, sx?: number, sy?: number): void {
    const cx = sx ?? this.el.clientWidth / 2;
    const cy = sy ?? this.el.clientHeight / 2;
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.k * factor));
    const ratio = next / this.k;
    this.tx = cx - (cx - this.tx) * ratio;
    this.ty = cy - (cy - this.ty) * ratio;
    this.k = next;
    this.applyTransform();
  }

  // ---------- 渲染 ----------

  render(): void {
    if (!this.doc) return;
    this.readViewSize();
    if (!this.viewW && !this.viewH) {
      this.needsRender = true;
      this.opts.onRender?.();
      return;
    }
    // 插件刚启用时 styles.css 可能晚于首次渲染注入，测出来的尺寸全是错的；等样式就绪再画
    if (getComputedStyle(this.viewport).position !== "absolute") {
      this.scheduleRetry();
      return;
    }
    this.needsRender = false;
    this.closePopover();
    this.editing = null;
    this.keepSides();
    this.rebuild();
    this.updateCalloutButton();
    this.updateNotesButton();
    this.updateHiddenButton();
    this.applyReviewDots();
    // 背诵模式的「单选 / 多选」标签会改变节点宽度，得在测量之前挂上
    if (this.recite) this.applyRecite();
    const firstView = !this.hasView;
    this.windowDeferred = this.virtual && firstView;
    this.reflow();
    this.windowDeferred = false;
    // 演示中图变了（别处改了文本）：按新图认回讲到的节点，重新上色；镜头直接到位
    if (this.present) this.applyPresent(false);
    // 代码块嵌入首次渲染时容器高度还是 0（真正的高度要等 onLayout 下一帧才写上去），
    // 这时 fit 量不出东西。失败就别置 hasView，等 ResizeObserver 拿到高度再适应一次。
    if (!this.hasView && this.initialFit()) this.hasView = true;
    // 大图：镜头放好了，按这个视口补建节点。第一次打开时量到的真实尺寸让整图大小变了，再适应一次
    if (this.virtual && firstView) {
      if (this.syncWindow() && this.hasView && !this.userView && !this.viewFrozen && this.initialFit()) this.syncWindow();
      this.drawLayout();
    }
    if (this.pendingSelectPath !== null) {
      const path = this.pendingSelectPath;
      this.pendingSelectPath = null;
      this.selectPath(path);
    }
    if (this.pendingActiveGroup !== null) {
      const ag = this.pendingActiveGroup;
      this.pendingActiveGroup = null;
      this.restoreActiveGroup(ag);
    }
    if (this.pendingReveal !== null && this.layout) {
      const path = this.pendingReveal;
      const record = this.pendingRevealRecord;
      this.pendingReveal = null;
      this.pendingRevealRecord = true;
      this.revealPath(path, this.pendingSteady, record);
    }
    this.updateBottomInset();
    this.positionNodebar();
    this.opts.onRender?.();
  }

  private scheduleRetry(): void {
    this.needsRender = true;
    if (this.retryTimer !== null || this.retries > 50) return;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      this.retries += 1;
      if (this.needsRender) this.render();
    }, 100);
  }

  /**
   * 重建可见节点的 DOM。大图上重新创建全部元素会让浏览器重算几千个节点的样式和布局
   * （3000 节点约 190ms），所以按节点 id 复用：内容签名没变的元素原样留着，只增删改差异部分。
   */
  private rebuild(): void {
    this.rebuilding = true;
    try {
      this.rebuildInner();
    } finally {
      this.rebuilding = false;
    }
  }

  private rebuildInner(): void {
    const doc = this.doc!;
    // 概要主题跟着起始节点（编辑挪动之后对上 parent、深度、写法）
    fixTopics(doc.root);
    const theme = resolveTheme(this.opts.theme);
    const branchOf = new Map<string, number>();
    doc.root.children.forEach((c, i) => walkMap(c, (n) => branchOf.set(n.id, i % BRANCH_COLOR_COUNT)));
    // 主主题这一层的概要主题：跟着它括住的第一个主主题配色
    for (const t of topicsOf(doc.root)) {
      const b = t.topicOf && branchOf.get(t.topicOf.id);
      if (b !== undefined) walkMap(t, (n) => branchOf.set(n.id, b));
    }
    const base = this.focusRoot ?? doc.root;
    this.panelRole = panelRoles(base, this.baseStructure());
    this.noteCards = this.joinedNotes(base);
    const prev = this.els;
    const next = new Map<string, HTMLElement>();
    // 这次重建时从旧表里找能复用的；重建完以后（视口挪动补建节点）就是从当前表里找
    let reuseFrom = prev;

    this.nodeById.clear();
    // 在复习范围里：整张图加入了，或者在加入的分支下面
    const deck = !!this.doc && !!deckIdOf(this.doc.frontmatter);
    const branched = deck && !!this.doc && !!reviewBranches(this.doc);
    const inReview = (n: MindNode): boolean => {
      if (!deck) return false;
      if (!branched) return true;
      for (let p: MindNode | null = n; p; p = p.parent) if (p.review) return true;
      return false;
    };
    let foldCacheMode: FoldCountMode = this.opts.foldCount?.() ?? "children";
    const foldCountCache = new Map<string, number>();
    const foldCountFor = (node: MindNode, mode: FoldCountMode): number => {
      if (mode !== foldCacheMode) {
        foldCacheMode = mode;
        foldCountCache.clear();
      }
      let count = foldCountCache.get(node.id);
      if (count === undefined) {
        count = foldCountOf(node, mode);
        foldCountCache.set(node.id, count);
      }
      return count;
    };
    const describe = (node: MindNode) => {
      const rel = node.depth - base.depth;
      const branch = theme.branchColors ? branchOf.get(node.id) : undefined;
      // 框图里一律是框的标题或卡片，不用下划线式
      const role = this.roleOf(node);
      const underline = !role && isUnderlineAt(theme, rel);
      // 内容签名管子节点，整体签名再叠上纯表现的部分（选中、配色、层级）；
      // 只有前者变了才重建 DOM，选一下节点不该把里面的 iframe 打回重载
      const nt = node.table ? noteTable(node.note) : null;
      const tableSig = nt ? `T${this.opts.editable && !this.recite ? "e" : ""}${this.recite ? "r" : ""}` : "";
      const num = numberLabel(node);
      // 背诵模式下带 [x] / [ ] 子节点的是选择题：显示「2/4」等于把正确选项有几个说出来了，不显示
      // 加入了间隔复习的选择题：[x] 是答案不是待办，也不显示
      const progMode = this.recite ? "off" : this.opts.taskProgress?.() ?? "off";
      const prog = progMode === "off" || inReview(node) ? null : taskProgress(node);
      const progText = prog ? progressLabel(prog, progMode) : "";
      const progBelow = !!prog && this.opts.taskProgressPos?.() === "below";
      // 仅对已折叠且有子节点的节点统计计数，避免在大图中编辑叶子节点导致整条祖先链重建 DOM
      const foldMode: FoldCountMode = this.opts.foldCount?.() ?? "children";
      const foldCount = node.folded && node.children.length ? foldCountFor(node, foldMode) : 0;
      const contentSig = [node.text, num ?? "", progText + (progBelow ? "\u0002" : ""), this.noteShown(node) ? "n" : "", tableSig, node.folded && node.children.length ? `f:${foldMode}:${foldCount}` : "", node.children.length ? 1 : 0, this.opts.theme, node.callout && this.calloutsHidden ? "c" : "", node.hidden ? "h" : "", node.imgSide ? "is" : ""].join("\u0001");
      const sig = [
        contentSig,
        node.color ?? "",
        node.borderColor ?? "",
        node.borderWidth ?? "",
        node.borderStyle ?? "",
        node.width ?? "",
        node.textScale ?? "",
        underline ? "u" : "",
        role ?? "",
        rel,
        branch ?? "",
        this.selected.has(node) ? "s" : "",
        this.search?.matches.has(node) ? (this.search.list[this.search.index] === node ? "M" : "m") : "",
      ].join("\u0001");
      // 尺寸签名：内容加上会改变大小的外观（颜色、边框覆盖、宽度、文字缩放、下划线、层级），选中、搜索、分支配色不改大小
      const hasBorder = node.borderStyle || node.borderColor || node.borderWidth ? "b" : "";
      const sizeKey = [contentSig, node.color ?? "", hasBorder, node.width ?? "", node.textScale ?? "", underline ? "u" : (role ?? ""), Math.min(rel, 3), this.recite ? "r" : ""].join("\u0001");
      return { rel, branch, role, underline, nt, num, prog, progText, progBelow, foldMode, foldCount, contentSig, sig, sizeKey };
    };
    const build = (node: MindNode, d: ReturnType<typeof describe>) => {
      const { branch, role, underline, nt, num, prog, progText, progBelow, foldMode, foldCount, contentSig, sig } = d;
      const rel = d.rel;
      // 事件里用的节点按编号现查：重新解析后没变的节点沿用编号、DOM 留着，事件绑定时的 node 已经不在树里了
      const live = (): MindNode => this.nodeById.get(node.id) ?? node;
      const reused = reuseFrom.get(node.id);
      if (reused && this.elSigs.get(reused) === sig) {
        next.set(node.id, reused);
        // 外观没变也要把当前的表交给节点里的表格（Markdown 里改了格子、或者节点对象重新解析换了）
        if (nt) this.syncTable(node, nt.table);
        return;
      }
      const el = reused ?? createDiv();
      const keepChildren = !!reused && this.elContent.get(reused) === contentSig;
      if (reused) {
        if (!keepChildren) {
          this.dropTable(node.id);
          el.replaceChildren();
        }
        el.removeAttribute("style");
        this.alignedEls.delete(el);
        el.removeAttribute("data-color");
        el.removeAttribute("data-branch");
        el.removeAttribute("data-panel");
        // 位置在 reflow 里重写，先清掉缓存免得被当成没变
        this.lastPos.delete(el);
      }
      this.elSigs.set(el, sig);
      this.elContent.set(el, contentSig);
      el.className = "gg-mm-node";
      el.dataset.id = node.id;
      el.dataset.depth = String(Math.min(rel, 3));
      if (branch !== undefined) el.dataset.branch = String(branch);
      if (role) el.dataset.panel = role;
      // 下划线式的层级本来就没有背景：设成「无背景」和没设颜色一样，照样画下划线
      const color = node.color === NO_FILL && underline ? undefined : node.color;
      if (color) {
        if ((COLOR_NAMES as readonly string[]).includes(color) || color === NO_FILL) {
          el.dataset.color = color;
        } else {
          el.style.setProperty("--mm-node-bg", color);
          el.style.setProperty("--mm-node-fg", role === "card" ? readableOn(color) : contrastText(color));
          const selTone = selectionToneOn(color);
          el.style.setProperty("--mm-edit-sel-bg", `var(--mm-edit-sel-on-${selTone}-bg)`);
          el.style.setProperty("--mm-edit-sel-fg", `var(--mm-edit-sel-on-${selTone}-fg)`);
          el.classList.add("has-custom-color");
        }
        el.classList.add("has-color");
      }
      if (role === "card") this.setCardColor(el, node);
      // 按层级着色（设置里）：节点背景混一点这一层的颜色，自己设过颜色的节点不动
      const level = color ? null : (nodeDecor.levelColor?.(node.depth) ?? null);
      if (level) {
        // 用在背景（连同连线）还是文字（#72）
        const target = nodeDecor.levelTarget?.() ?? "bg";
        el.style.setProperty("--mm-level", level);
        if (target !== "text") el.classList.add("has-level-color");
        if (target !== "bg") el.classList.add("has-level-text");
      }
      // 节点自定义边框（优先于 PDF++ 外框和主题默认边框）
      const hasBorderOverride = !!(node.borderStyle || node.borderColor || node.borderWidth);
      if (node.borderStyle === "none") {
        el.classList.add("has-no-border");
      } else if (hasBorderOverride) {
        el.classList.add("has-border");
        const bc = node.borderColor
          ? (COLOR_NAMES as readonly string[]).includes(node.borderColor)
            ? `var(--mm-bc-${node.borderColor})`
            : node.borderColor
          : "var(--mm-border-default)";
        el.style.setProperty("--mm-nb-c", bc);
        el.style.setProperty("--mm-nb-w", `${node.borderWidth ?? DEFAULT_BORDER_WIDTH}px`);
        el.style.setProperty("--mm-nb-s", node.borderStyle ?? "solid");
      }
      // PDF++ 标注颜色的外框（设置里）：自己设过颜色或边框的节点不动
      const pdf = color || hasBorderOverride ? null : (nodeDecor.pdfBorder?.(node.text) ?? null);
      if (pdf) {
        el.style.setProperty("--mm-pdf-border", pdf);
        el.classList.add("has-pdf-border");
      }
      if (node.width) {
        el.classList.add("has-width");
        el.style.width = `${node.width}px`;
      }
      if (node.textScale) el.style.setProperty("--mm-text-scale", String(node.textScale));
      // 「显示隐藏的节点」开着时才会在树里遇到：半透明、虚线框，一眼看出它在脑图里是藏着的
      if (node.hidden) el.classList.add("is-hidden-node");
      if (underline && !color) {
        el.classList.add("is-underline");
      }
      if (this.selected.has(node)) el.classList.add("is-selected");
      if (this.search?.matches.has(node)) {
        el.classList.add("is-match");
        if (this.search.list[this.search.index] === node) el.classList.add("is-current-match");
      }

      if (!keepChildren) {
        const label = createDiv();
        label.className = "mm-label";
        const usedPreviews = new Set<string>();
        renderInline(label, node.text || (node.depth === 0 ? t("canvas.centralTopic") : ""), {
          onLink: (href, internal, ev) => this.openHostLink(href, internal, ev, node),
          onHover: (href, ev, a) => {
            // 纯双链节点统一由画布委托以 nodeEl 为 targetEl 触发预览，避免在节点内边距与内部链接间移动时反复切换 targetEl 导致闪烁
            if (a.closest<HTMLElement>(".gg-mm-node.is-linked")?.dataset.link) return;
            const related = ev.relatedTarget as Node | null;
            if (related && a.contains(related)) return;
            this.opts.host?.hoverLink?.(ev, href, a);
          },
          renderMath: this.opts.host?.renderMath,
          resolveImage: this.opts.host?.resolveImage,
          renderPdfCrop: this.opts.host?.renderPdfCrop,
          onImageLoad: () => this.scheduleReflow(),
          onTag: (tag) => this.opts.host?.openTag?.(tag),
          onTaskToggle: () => {
            // 背诵模式下勾选框是题目的答案，点了不能改
            if (!this.opts.editable || this.recite) return;
            const n = live();
            n.text = toggleTask(n.text);
            this.render();
            this.notify();
          },
          reuseFrame: (src) => {
            const f = this.frames.get(node.id);
            return f && f.src === src ? f : null;
          },
          mapPreview: (link, param) => this.mapPreviewFor(node, link, param, usedPreviews),
        });
        this.dropMapPreviews(node.id, usedPreviews);
        // 图片和文字左右排（#84）：图片在前就在左、在后就在右
        const side = !!node.imgSide && layoutImageSide(label);
        el.classList.toggle("is-img-side", side);
        if (side) el.classList.toggle("is-img-end", label.lastElementChild?.classList.contains("mm-img") ?? false);
        // 嵌入的脑图预览里也可能有视频：只认这个节点自己的
        const frame = [...label.querySelectorAll<HTMLIFrameElement | HTMLMediaElement>(".mm-frame")].find((f) => !f.closest(".mm-map-preview")) ?? null;
        if (frame) this.frames.set(node.id, frame);
        else this.frames.delete(node.id);
        const shield = label.querySelector<HTMLElement>(".mm-frame-shield");
        if (shield) {
          this.tip(shield, t("canvas.frameShield"), "fixed", "top");
          const activate = shield.querySelector<HTMLElement>(".mm-frame-activate");
          if (activate) {
            // 按钮上不要触发选中/拖拽，点完直接放开挡板
            activate.addEventListener("pointerdown", (ev) => ev.stopPropagation());
            activate.addEventListener("click", (ev) => {
              ev.stopPropagation();
              this.select(live());
              this.positionNodebar();
              this.setLiveFrame(node.id);
            });
          }
        }
        // 编号（这组同级开了编号时）：放在标题前面，不在文字里，编辑时也留着
        if (num) {
          const ns = el.createSpan({ cls: "mm-num", text: num });
          // 整段文字设了颜色：编号跟着用这个颜色（GitHub #83）
          const tc = wholeColorOf(node.text);
          if (tc) {
            ns.style.color = tc;
            ns.addClass("has-color");
          }
        }
        el.append(label);
        if (nt) this.mountTable(node, el, nt.table);
      } else if (nt) {
        this.syncTable(node, nt.table);
      }
      if (nt) el.classList.add("has-table");
      // 只放了表格、没有标题的节点：不显示空的标题行（编辑时照常出现）
      if (nt && !node.text.trim()) el.classList.add("no-title");
      if (num) el.classList.add("has-num");
      if (progBelow) el.classList.add("has-progress-below");
      // PDF 截区的图是 PDF++ 之后才异步画进来的：排版这时还没有 <img>，看截区的外框也算图片节点（不然节点最宽 300，拖大了图片伸出框外）
      if (el.querySelector(".mm-label img, .mm-label .mm-pdf-crop, .mm-label .mm-map-preview")) el.classList.add("has-image");
      if (this.frames.has(node.id)) {
        el.classList.add("has-frame");
        if (this.liveFrame === node.id) el.classList.add("is-frame-live");
      }
      const link = wikilinkOf(node.text);
      if (link) {
        el.classList.add("is-linked");
        el.dataset.link = link.target;
      } else if (el.dataset.link) {
        delete el.dataset.link;
      }

      // 任务完成度：挂在文字后面的小胶囊，一段进度条加文字（全做完也是同一个颜色，进度条满了就是做完了）。只是显示，不写进文件
      if (!keepChildren && prog) {
        const chip = createSpan({ cls: "mm-progress" + (prog.done === prog.total ? " is-done" : "") });
        const bar = chip.createSpan({ cls: "mm-progress-bar" });
        bar.createSpan({ cls: "mm-progress-fill" }).style.width = `${(prog.done / prog.total) * 100}%`;
        chip.createSpan({ cls: "mm-progress-text", text: progText });
        chip.setAttr("aria-label", t("canvas.taskProgress", { done: prog.done, total: prog.total }));
        // 放下面：前面插一个占满整行的空元素把它挤到下一行，宽度只有胶囊自己那么宽
        if (progBelow) el.append(createSpan({ cls: "mm-progress-break" }));
        el.append(chip);
      }

      if (!keepChildren && this.noteShown(node)) {
        const n = icon("note");
        n.classList.add("mm-note-icon");
        this.updateNoteIconTip(n, "popover");
        n.addEventListener("pointerdown", (ev) => {
          ev.stopPropagation();
          if (ev.pointerType === "mouse" && ev.button === 0 && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey && !ev.altKey && this.opts.editable && !this.recite) {
            const cur = live();
            if (this.noteShown(cur).trim()) {
              this.pendingDrag = { node: cur, x: ev.clientX, y: ev.clientY, world: this.toWorld(ev.clientX, ev.clientY), carry: { kind: "note" } };
            }
          }
        });
        n.addEventListener("pointerenter", (ev) => this.noteHover.onIconEnter(live().id, ev.pointerType, ev.buttons));
        n.addEventListener("pointerleave", (ev) => this.noteHover.onIconLeave(live().id, ev.pointerType));
        n.addEventListener("dblclick", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
        });
        n.addEventListener("click", (ev) => {
          if (this.suppressNoteClick) {
            this.suppressNoteClick = false;
            ev.stopPropagation();
            return;
          }
          ev.stopPropagation();
          const cur = live();
          // 展开备注时图标管这一条的收起 / 展开；收起时（或卡片按设置没有可显示的）还是弹窗看
          // 固定显示着的也是：点图标收起
          if ((this.notesExpanded || this.cardState.get(cur.id)?.pinned) && !this.inTable(cur) && this.cardText(cur)) {
            this.noteHover.cancelOpen();
            this.toggleNoteCard(cur);
            return;
          }
          if (this.noteHover.onIconClick(cur.id) === "promoted") return;
          this.toggleNotePopover(cur);
        });
        el.append(n);
      }

      // 标注隐藏时节点上留个小图标，点一下临时看这一条
      if (!keepChildren && node.callout && this.calloutsHidden) {
        const c = icon("callout");
        c.classList.add("mm-callout-icon");
        this.tip(c, t("canvas.viewCallout"));
        c.addEventListener("pointerdown", (ev) => ev.stopPropagation());
        c.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const n = live();
          this.peekCallout = this.peekCallout?.id === n.id ? null : n;
          this.reflow();
        });
        el.append(c);
      }

      if (!keepChildren && node.children.length) {
        const toggle = createEl("button");
        toggle.className = "mm-toggle" + (node.folded ? " is-folded" : "");
        toggle.type = "button";
        if (node.folded) toggle.textContent = foldBadgeText(foldCount);
        else toggle.append(icon("minus"));
        this.tip(
          toggle,
          node.folded
            ? t(foldMode === "descendants" ? "canvas.expandDescendants" : "canvas.expandChildren", { count: foldCount })
            : t("canvas.collapseBranch"),
        );
        toggle.addEventListener("pointerdown", (ev) => ev.stopPropagation());
        this.onVanishingButton(toggle, () => this.toggleFold(live()));
        el.append(toggle);
      }

      if (!reused) this.nodesEl.append(el);
      next.set(node.id, el);
    };
    // 先走一遍所有看得见的节点（编号表、签名），再决定哪些建 DOM：小图全部建，大图只建视口附近的（见「大图虚拟化」）
    const order: MindNode[] = [];
    const descs = new Map<string, ReturnType<typeof describe>>();
    const walk = (node: MindNode) => {
      this.nodeById.set(node.id, node);
      order.push(node);
      descs.set(node.id, describe(node));
      for (const c of visibleChildren(node)) walk(c);
      for (const t of visibleTopics(node)) walk(t);
    };
    walk(base);
    this.virtual = this.virtualAllowed() && order.length > VIRTUAL_THRESHOLD;
    // 刚读入的文件：本机存过这张图的节点尺寸就先用上（还没核对，页面上量到不一样再以页面为准）
    const stored = this.opts.sizeCache?.take();
    if (stored) this.sizeStore.load(stored);
    this.sizeKeys.clear();
    this.branchById.clear();
    for (const [id, d] of descs) {
      if (this.virtual) this.sizeKeys.set(id, hashKey(d.sizeKey));
      if (d.branch !== undefined) this.branchById.set(id, String(d.branch));
    }
    const want = this.virtual ? this.wantedIds() : null;
    // 视口挪动后补建节点用：签名现算（选中、搜索命中可能已经变了），配色、层级等沿用这次重建的
    this.buildOne = (node) => {
      if (!this.nodeById.has(node.id)) return null;
      build(node, describe(node));
      return next.get(node.id) ?? null;
    };
    for (const node of order) if (!want || want.has(node.id)) build(node, descs.get(node.id)!);
    for (const [id, el] of prev) {
      if (next.has(id)) continue;
      this.dropTable(id);
      this.elSigs.delete(el);
      this.lastPos.delete(el);
      this.frames.delete(id);
      this.dropMapPreviews(id);
      el.remove();
    }
    this.els = next;
    reuseFrom = next;
    this.renderCrumbs();
    this.opts.host?.afterRender?.();
  }

  /**
   * 节点里 `![[另一张脑图]]` 的只读预览框（宿主认得是脑图才有）。大小见 mapSize（`|400`、`|480x300`），选中节点后右下角手柄能拖。
   * 平时预览里的图不接鼠标（点、拖都是外面这个节点的）；双击或点「激活」后能平移、缩放、展开折叠（只影响这个预览，不写回那张图），
   * 点外面或按 Esc 退出。右上角「打开」打开那张脑图
   */
  private mapPreviewFor(node: MindNode, link: string, param: string | undefined, used: Set<string>): HTMLElement | null {
    const host = this.opts.host;
    if (!host?.mapPreview) return null;
    // 同一个节点里嵌了两次同一张图：按出现的次序区分
    let n = 0;
    while (used.has(`${node.id}|${link}|${n}`)) n++;
    const key = `${node.id}|${link}|${n}`;
    const size = mapSize(param);
    const old = this.mapPreviews.get(key);
    if (old) {
      used.add(key);
      // 链接里的大小改了（拖手柄、撤销）：只改框的大小，里面的图不重新加载，大小一变它自己会重新适应
      old.el.setCssProps({ "--mm-map-w": `${size.w}px`, "--mm-map-h": `${size.h}px` });
      return old.el;
    }
    const box = createDiv({ cls: "mm-map-preview" });
    box.setCssProps({ "--mm-map-w": `${size.w}px`, "--mm-map-h": `${size.h}px` });
    box.dataset.link = link;
    box.dataset.key = key;
    const inner = box.createDiv({ cls: "mm-map-preview-body" });
    const mounted = host.mapPreview(link, inner);
    if (!mounted) return null;
    // 激活着时，预览里的鼠标、滚轮、按键都留在预览里，不让外面的画布拿去选中、拖动、平移
    for (const type of ["pointerdown", "wheel", "dblclick", "contextmenu", "click"] as const) {
      inner.addEventListener(type, (ev) => {
        if (this.livePreview === key) ev.stopPropagation();
      });
    }
    box.addEventListener("keydown", (ev) => {
      if (this.livePreview !== key) return;
      ev.stopPropagation();
      if (ev.key === "Escape") {
        ev.preventDefault();
        this.setLivePreview(null);
        this.el.focus({ preventScroll: true });
      }
    });
    const bar = box.createDiv({ cls: "mm-map-preview-bar" });
    const button = (cls: string, text: string, run: (ev: MouseEvent) => void) => {
      const b = bar.createEl("button", { cls, text });
      b.type = "button";
      b.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      b.addEventListener("dblclick", (ev) => ev.stopPropagation());
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        run(ev);
      });
      return b;
    };
    button("mm-map-preview-live", t("canvas.activateMap"), () => {
      if (this.livePreview === key) mounted.fit();
      else this.setLivePreview(key);
    });
    button("mm-map-preview-open", t("canvas.openMap"), (ev) => this.openHostLink(link, true, ev));
    this.mapPreviews.set(key, { el: box, dispose: mounted.dispose, fit: mounted.fit });
    used.add(key);
    return box;
  }

  /** 激活 / 退出节点里的脑图预览：只改 class，不重画（重画会把预览摘下来） */
  private setLivePreview(key: string | null): void {
    if (this.livePreview === key) return;
    const prev = this.livePreview ? this.mapPreviews.get(this.livePreview) : null;
    if (prev) {
      prev.el.classList.remove("is-live");
      const b = prev.el.querySelector(".mm-map-preview-live");
      if (b) b.textContent = t("canvas.activateMap");
    }
    this.livePreview = key;
    const cur = key ? this.mapPreviews.get(key) : null;
    if (!cur) {
      this.livePreview = null;
      return;
    }
    cur.el.classList.add("is-live");
    const b = cur.el.querySelector(".mm-map-preview-live");
    if (b) b.textContent = t("canvas.fitMap");
  }

  /** 节点重画完：这次没用到的预览卸掉（链接改了、删了）；不给 keep 就是这个节点的全卸掉 */
  private dropMapPreviews(nodeId: string, keep?: Set<string>): void {
    for (const [key, p] of this.mapPreviews) {
      if (!key.startsWith(`${nodeId}|`) || keep?.has(key)) continue;
      if (this.livePreview === key) this.livePreview = null;
      p.dispose();
      p.el.remove();
      this.mapPreviews.delete(key);
    }
  }

  private reflowTimer: number | null = null;
  /** 图片陆续加载完时合并成一次重排 */
  /**
   * 保护：重启 Obsidian 时脑图可能在插件样式或字体还没就绪时就排了版，量出来的节点偏小，节点叠在一起，
   * 之后又没有东西触发重排。在容易出这种事的时候（第一次打开、从看不见变成看得见、字体加载完）
   * 过一会儿核对节点现在的实际尺寸和排版用的尺寸，不一致就重排。只读尺寸；一轮最多重排 3 次
   */
  private sizeCheckCleanup: (() => void) | null = null;
  private sizeCheckTimers: number[] = [];
  private sizeCheckedOnce = false;
  private wasVisible = false;
  private sizeFixes = 0;
  private scheduleSizeCheck(): void {
    for (const t of this.sizeCheckTimers) window.clearTimeout(t);
    this.sizeFixes = 0;
    this.sizeCheckTimers = [50, 300, 1000, 2500].map((ms) => window.setTimeout(() => this.checkSizes(), ms));
  }

  private checkSizes(): void {
    if (!this.doc || !this.els.size || this.editing || this.sizeFixes >= 3) return;
    // 藏着（后台标签页、折叠的侧栏）：量不出来，等变成看得见时再核对
    if (!this.el.isConnected || this.el.clientWidth === 0) return;
    for (const [id, el] of this.els) {
      if (el.offsetParent === null) continue;
      const used = this.sizes.get(id);
      if (!used) continue;
      if (Math.abs(el.offsetWidth - used.w) > 1 || Math.abs(el.offsetHeight - used.h) > 1) {
        this.sizeFixes++;
        this.reflow();
        return;
      }
    }
  }

  /**
   * 样式变之前各节点的自然大小；null 表示没有待处理的样式变化。
   * 单独留一份：处理之前别的重排会先把 naturalSizes 量成新的，就看不出变过，大图视口外的旧尺寸也就没人清
   */
  private styleSizes: Map<string, Size> | null = null;
  private restyleTimer: number | null = null;

  /**
   * 主题、CSS 片段、明暗变了（#87：用片段改节点最大宽度，以前要重开笔记才重新排版）。
   * 只换颜色的样式不动；大小变了才重排，并让正在看的节点留在原处。Style Settings 拖滑块会连着触发，合并成一次
   */
  restyled(): void {
    if (!this.doc || !this.els.size) return;
    this.styleSizes ??= new Map(this.naturalSizes);
    this.scheduleRestyle();
  }

  private scheduleRestyle(delay = 150): void {
    if (this.restyleTimer !== null) window.clearTimeout(this.restyleTimer);
    this.restyleTimer = window.setTimeout(() => {
      this.restyleTimer = null;
      this.applyRestyle();
    }, delay);
  }

  private applyRestyle(): void {
    const was = this.styleSizes;
    if (!was || !this.doc || !this.els.size) return;
    // 藏着：量不出来，变成看得见时再来（见 ResizeObserver）
    if (!this.el.isConnected || this.el.clientWidth === 0) return;
    if (this.editing || this.drag || this.pan || this.marquee || this.present?.anim) {
      this.scheduleRestyle(400);
      return;
    }
    this.styleSizes = null;
    // 宽度对齐写上去的宽度先撤掉再量，不然放宽了最大宽度也看不出来；没变就原样写回去
    const aligned = [...this.alignedEls].map((el) => [el, el.style.width] as const);
    for (const [el] of aligned) el.setCssStyles({ width: "" });
    const cells = [...this.cellEls];
    for (const el of cells) el.classList.remove("is-cell");
    let changed = false;
    for (const [id, el] of this.els) {
      const s = was.get(id);
      if (s && el.offsetParent !== null && (Math.abs(el.offsetWidth - s.w) > 0.5 || Math.abs(el.offsetHeight - s.h) > 0.5)) {
        changed = true;
        break;
      }
    }
    for (const [el, width] of aligned) el.setCssStyles({ width });
    for (const el of cells) el.classList.add("is-cell");
    if (!changed) return;
    // 大图：视口外的节点用的是以前量的尺寸、按以前的外观估的，整份不要
    this.sizeStore.clear();
    this.cellHeights.clear();
    this.tierSig = "";
    const onScreen = (id: string) => {
      const p = this.layout?.placed.get(id);
      return p ? { x: this.tx + p.x * this.k, y: this.ty + p.y * this.k } : null;
    };
    const anchor = this.layout ? pickAnchor(this.layout.placed, this.els.keys(), this.primary?.id ?? null, this.viewNow()) : null;
    const before = anchor ? onScreen(anchor) : null;
    this.reflow();
    const after = anchor ? onScreen(anchor) : null;
    if (before && after && (Math.abs(before.x - after.x) > 0.5 || Math.abs(before.y - after.y) > 0.5)) {
      this.shiftView(before.x - after.x, before.y - after.y);
      if (this.virtual) {
        this.syncWindow();
        this.drawLayout();
      }
    }
    this.updateImageHandle();
    this.positionNodebar();
  }

  private scheduleReflow(): void {
    if (this.reflowTimer !== null) return;
    this.reflowTimer = window.setTimeout(() => {
      this.reflowTimer = null;
      if (this.doc && this.els.size) {
        this.reflow();
        this.updateImageHandle();
      }
    }, 30);
  }

  /**
   * 自定义主题的「宽度对齐」：没手动拖过宽度、不是图片、不是框图的节点，
   * 按该档模式（level 同层 / sibling 同父级）统一成同组最宽那个的自然宽度。
   * 只会变宽、不会变窄，所以换行不变，高度直接沿用
   */
  private alignWidths(base: MindNode): void {
    const tiers = alignedTiers(this.opts.theme);
    if (!tiers) {
      for (const el of this.alignedEls) if (!el.classList.contains("has-width")) el.setCssStyles({ width: "" });
      this.alignedEls.clear();
      return;
    }
    const groups = new Map<string, { el: HTMLElement | undefined; id: string }[]>();
    walkMap(base, (n) => {
      // 框图按列等宽，不按层级对齐
      if (this.panelRole.has(n)) return;
      const el = this.els.get(n.id);
      // 大图里没建 DOM 的节点也要算进同组（不然对齐宽度跟着视口变），按节点数据判断有没有设宽度、是不是图片
      if (el ? el.classList.contains("has-width") || el.classList.contains("has-image") : !this.virtual || !this.nodeById.has(n.id) || !!n.width || /!\[/.test(n.text)) return;
      const rel = n.depth - base.depth;
      const mode = tiers[tierOf(rel)];
      if (mode === "none") return;
      const key = mode === "sibling" ? `${rel}:${n.parent?.id ?? ""}` : String(rel);
      const list = groups.get(key) ?? [];
      list.push({ el, id: n.id });
      groups.set(key, list);
    });
    const natural = (id: string) => this.naturalSizes.get(id) ?? this.baseSizes.get(id);
    for (const list of groups.values()) {
      const max = Math.max(...list.map((x) => natural(x.id)?.w ?? 0));
      for (const { el, id } of list) {
        const size = natural(id);
        if (!size) continue;
        if (size.w < max) {
          el?.setCssStyles({ width: `${max}px` });
          if (el) this.alignedEls.add(el);
          this.sizes.set(id, { w: max, h: size.h });
        } else if (el && this.alignedEls.delete(el)) {
          el.setCssStyles({ width: "" });
        }
      }
    }
  }

  /**
   * 测量 → 布局 → 定位 → 画线。编辑中输入文字时也会调用，所以不重建 DOM。
   * remeasure 传入某个节点时只重新测量它：打字只改变这一个节点的尺寸，
   * 读全部 3000 个节点的 offsetWidth 会触发整页强制布局（约 30ms）。
   */
  private reflow(remeasure?: MindNode): void {
    // 排完版（这一帧之后）重画缩略图
    this.scheduleMinimap();
    const doc = this.doc!;
    const theme = resolveTheme(this.opts.theme);
    const base = this.focusRoot ?? doc.root;
    // 量的是自然宽度：先把上一轮对齐写上去的宽度撤掉（先统一写、再统一读，免得一来一回反复强制布局）
    if (remeasure && this.naturalSizes.size === this.els.size) {
      const el = this.els.get(remeasure.id);
      if (el) {
        if (this.alignedEls.delete(el) && !el.classList.contains("has-width")) el.setCssStyles({ width: "" });
        if (this.cellEls.delete(el)) el.classList.remove("is-cell");
        this.naturalSizes.set(remeasure.id, { w: el.offsetWidth, h: el.offsetHeight });
        this.cellHeights.delete(remeasure.id);
      }
    } else {
      // 没建 DOM 的留着以前量到的
      for (const id of this.virtual ? this.els.keys() : [...this.cellHeights.keys()]) this.cellHeights.delete(id);
      for (const el of this.alignedEls) if (!el.classList.contains("has-width")) el.setCssStyles({ width: "" });
      this.alignedEls.clear();
      for (const el of this.cellEls) el.classList.remove("is-cell");
      this.cellEls.clear();
      for (const el of this.noteNatural.keys()) el.classList.remove("is-panel-note");
      this.noteNatural.clear();
      this.naturalSizes.clear();
      this.unchecked.clear();
      for (const [id, el] of this.els) this.naturalSizes.set(id, { w: el.offsetWidth, h: el.offsetHeight });
    }
    if (this.virtual) {
      if (remeasure) {
        const el = this.els.get(remeasure.id);
        const sz = this.naturalSizes.get(remeasure.id);
        if (el && sz) this.recordSize(remeasure.id, el, sz);
      } else for (const [id, el] of this.els) this.recordSize(id, el, this.naturalSizes.get(id)!);
      this.calibrateTiers(base);
    }
    this.applySizes(base);
    const raw: LayoutOptions = { ...DEFAULT_LAYOUT, ...theme.layout, structure: this.baseStructure() };
    const sp = (v: number) => Math.round(v * spacingScale);
    const layoutOpts: LayoutOptions = { ...raw, gapRoot: rootGap(raw.structure, { gapRoot: sp(raw.gapRoot), gapLevel: sp(raw.gapLevel) }), gapLevel: sp(raw.gapLevel), gapSibling: sp(raw.gapSibling), gapMain: sp(raw.gapMain), floatAt: (n) => this.liveFloatAt(n), ...(this.noteCards.size ? { noteCard: (n: MindNode) => this.noteCards.has(n) } : {}), cells: this.cellSizing };
    // 拖节点时的占位块按这次排版实际用的间距算（主题自带的间距、设置里的节点间距缩放）
    this.layoutGaps = layoutOpts;
    this.syncSummaryLabels(base);
    this.syncCrossLabels(base);
    this.syncCallouts(base);
    this.syncNotes(base);
    this.layoutArgs = [
      (n) => this.sizes.get(n.id) ?? { w: 40, h: 24 },
      layoutOpts,
      (start, cross) => {
        const el = (cross ? this.xsumLabels : this.summaryLabels).get(start.id);
        return el ? { w: el.offsetWidth, h: el.offsetHeight } : { w: 0, h: 0 };
      },
      (n) => {
        if (this.calloutsHidden) return null;
        const el = this.calloutEls.get(n.id);
        return el ? { w: el.offsetWidth, h: el.offsetHeight } : null;
      },
      (n) => {
        const el = this.noteEls.get(n.id);
        if (!el) return null;
        const size = this.noteNatural.get(el) ?? { w: el.offsetWidth, h: el.offsetHeight };
        // offsetWidth 会把零点几像素抹掉：卡片按这个数定宽，少一点备注最后一个字就折到下一行、盖住下面的卡片
        return this.roleOf(n) || this.noteCards.has(n) ? { w: size.w + 1, h: size.h } : size;
      },
    ];
    this.layout = layoutMap(base, ...this.layoutArgs);
    this.rememberSides(base);
    // 第一次打开时先别补建：等 render() 把镜头放好（适应画布 / 恢复视口）再按那个视口建
    if (this.virtual && !this.windowDeferred) this.syncWindow();
    this.drawLayout();
    if (this.virtual) this.scheduleIdleMeasure();
  }

  /** render() 第一次排版时为 true：镜头还没放好，先不按视口补建节点 */
  private windowDeferred = false;

  /** 按排好的位置摆放节点、画线；不重新测量 */
  private drawLayout(): void {
    if (!this.layout) return;
    const theme = resolveTheme(this.opts.theme);
    const base = this.focusRoot ?? this.doc!.root;
    this.resetLive();
    const noted = this.panelRole.size ? new Set(this.layout.notes.map((c) => c.node.id)) : null;
    for (const p of this.layout.placed.values()) {
      const el = this.els.get(p.node.id);
      if (!el) continue;
      // 只写真正变了的位置，避免无谓的样式失效
      const last = this.lastPos.get(el);
      // 没重新排版、上次已经按这份结果摆过（大图平移时补建）：一个属性都不用比
      if (last?.placed === p) continue;
      if (!last || last.x !== p.x || last.y !== p.y) {
        el.style.left = `${p.x}px`;
        el.style.top = `${p.y}px`;
      }
      this.lastPos.set(el, { x: p.x, y: p.y, placed: p });
      if (el.dataset.side !== p.side) el.dataset.side = p.side;
      const toggle = p.toggle ?? (p.side === "left" || p.side === "down" || p.side === "up" ? p.side : "right");
      if (el.dataset.toggle !== toggle) el.dataset.toggle = toggle;
      // 表格的格子、卡片（框图的，或者标题和备注连成的）：节点框撑满排版给的大小（量尺寸前会先撤掉，见 reflow）；格子、框图的折叠按钮压在右边线上，不用算空当
      if (p.cell || p.card !== undefined || (p.panel && !p.panel.frame)) {
        const cw = `${round2(p.w)}px`;
        const ch = `${round2(p.h)}px`;
        if (el.style.getPropertyValue("--mm-cell-w") !== cw) el.style.setProperty("--mm-cell-w", cw);
        if (el.style.getPropertyValue("--mm-cell-h") !== ch) el.style.setProperty("--mm-cell-h", ch);
        // 备注接在卡片标题下面：两块拼成一张，中间不留圆角
        if (!p.cell) el.classList.toggle("has-panel-note", p.card !== undefined || !!noted?.has(p.node.id));
        el.classList.toggle("is-note-card", p.card !== undefined);
        if (!this.cellEls.has(el)) {
          el.classList.add("is-cell");
          this.cellEls.add(el);
        }
        el.classList.toggle("is-band", !!p.cellInfo?.band);
        if (p.card === undefined) continue;
        // 折叠按钮朝下（组织结构图）时挂在整张卡片的底边，不压在备注上
        const nh = `${round2(p.card)}px`;
        if (el.style.getPropertyValue("--mm-card-note-h") !== nh) el.style.setProperty("--mm-card-note-h", nh);
      } else {
        if (this.cellEls.delete(el)) el.classList.remove("is-cell", "is-band");
        el.classList.remove("is-note-card");
      }
      // 折叠按钮默认离节点 10px；「间距」调小后子节点离得近，按钮会压到子节点上、被挡住一块（zhiqiang 反馈）。
      // 这里给出空当有多宽，放不下默认距离时样式把按钮放到空当正中（按钮大小桌面、触屏不同，在样式里算）
      // 折叠后没有子节点可量：按展开时子节点会离多远算，按钮不至于一折叠就往外跳（群友反馈）
      // 框图的标题右边留好了按钮的位置
      const space = p.panel ? null : toggleSpace(p, toggle, this.layout, foldedGap(p.node, p.node === base, toggle, this.layoutGaps));
      const spaceCss = space === null ? "" : `${space}px`;
      if (el.style.getPropertyValue("--mm-toggle-space") !== spaceCss) {
        if (spaceCss) el.style.setProperty("--mm-toggle-space", spaceCss);
        else el.style.removeProperty("--mm-toggle-space");
      }
    }
    // 表格、框图里不画概要，概要主题没排进去：有节点框也藏起来（不然停在上次的位置或左上角）
    const anyCell = this.cellEls.size > 0 || this.panelRole.size > 0;
    for (const [id, el] of this.els) {
      const off = anyCell && !this.layout.placed.has(id);
      if (off !== this.unplacedEls.has(el)) {
        el.classList.toggle("is-unplaced", off);
        if (off) this.unplacedEls.add(el);
        else this.unplacedEls.delete(el);
      }
    }
    // 中心主题的主轴和设了自己结构（时间轴、鱼骨图）的分支各自的主轴
    const spines = allSpines(this.layout);
    const spineSegInfo = new Map<string, { sp: Spine; seg: Segment; prev: Placed | undefined }>();
    for (const sp of spines) {
      let prevId: string | undefined;
      for (const [id, seg] of sp.segs) {
        spineSegInfo.set(id, { sp, seg, prev: prevId ? this.layout.placed.get(prevId) : undefined });
        prevId = id;
      }
    }

    let edgeIndex = 0;
    /** 括号图：每个父节点、每一侧一个大括号，子节点走完再画 */
    const braces = new Map<string, { parent: Placed; first: Placed; x1: number; y1: number; x2: number; top: number; bottom: number }>();
    const cover = this.virtual ? this.covered : null;
    // 表格的格子四边都有框，连线照常接在左右边的正中
    const anchorBottom = (p: Placed) => !p.cell && !p.panel && p.card === undefined && isUnderlineAt(theme, p.node.depth - base.depth) && (!p.node.color || p.node.color === NO_FILL);
    for (const child of this.layout.placed.values()) {
      const parentNode = child.node.parent;
      if (!parentNode) continue;
      // 自由主题不和中心主题连线；概要主题由括号连着，也不和父节点连线
      if (this.layout.floating?.has(child.node) || isSummaryTopic(child.node)) continue;
      const parent = this.layout.placed.get(parentNode.id);
      if (!parent) continue;
      // 同一张框图里靠框套框看出上下级，不画
      if (child.panel && child.panel.root === parent.panel?.root) continue;
      // 括号图：这里只记下大括号括到哪，子节点不单独连线
      const braced = !!child.brace && (child.side === "right" || child.side === "left");
      if (braced) {
        const o = outerBox(child);
        const right = child.side === "right";
        const edge = child.entry ?? (right ? o.x : o.x + o.w);
        const out = this.nodeOutset(child);
        const x2 = right ? edge - out : edge + out;
        const key = `${parentNode.id}/${child.side}`;
        const cur = braces.get(key);
        if (cur) {
          cur.x2 = right ? Math.min(cur.x2, x2) : Math.max(cur.x2, x2);
          cur.top = Math.min(cur.top, o.y);
          cur.bottom = Math.max(cur.bottom, o.y + o.h);
        } else {
          const under = anchorBottom(parent);
          const po = under ? 0 : this.nodeOutset(parent);
          braces.set(key, { parent, first: child, x1: right ? parent.x + parent.w + po : parent.x - po, y1: under ? parent.y + parent.h : parent.y + parent.h / 2, x2, top: o.y, bottom: o.y + o.h });
        }
        // 下划线式的主题还要画自己文字底下那条线，其余的不占线
        if (!anchorBottom(child)) continue;
      }
      // 大图：只画建了 DOM 的那片范围里的连线
      if (cover && !edgeInRect(parent, outerBox(child), cover)) continue;
      // 同一张表格里的格子拼在一起，不画连线（表格的根格子和表格外面的父节点照常连）
      if (child.cell && child.cell === parent.cell) continue;
      // 时间轴的主主题：不和中心主题连线，改画主轴上从前一个连过来的那一段
      const sinfo = spineSegInfo.get(child.node.id);
      const op = this.nodeOutset(parent);
      const oc = this.nodeOutset(child);
      const pBot = anchorBottom(parent);
      const cBot = anchorBottom(child);
      let g = edgeGeometry(parent, child);
      if (sinfo) {
        // 主轴段单独在下面外推
      } else if (child.side === "rib") {
        // 鱼骨图的小骨：下划线式的主题从文字底下接进来，小骨和下划线连成一条
        if (cBot) g = ribGeometry(parent, child, child.y + child.h);
      } else if (child.side === "right" || child.side === "left") {
        if (pBot) g.y1 = parent.y + parent.h;
        if (cBot) g.y2 = child.y + child.h;
      } else if ((child.side === "tree" || child.side === "tree-up") && cBot) {
        // 树形分支（树形图、横向时间轴主题下面那一列）也从文字底下接进来，下划线才不会从字中间穿过去
        g.y2 = child.y + child.h;
      }
      if (!sinfo) g = applyEdgeOutset(g, op, oc, pBot, cBot);
      const seg = sinfo
        ? (() => {
            const segPrev = sinfo.prev ?? parent;
            return applySpineSegOutset(sinfo.seg, !!sinfo.sp.plain, segPrev, child, this.nodeOutset(segPrev), oc);
          })()
        : undefined;
      const style = this.opts.edge?.shape ?? (parentNode === base ? theme.rootEdge : theme.edge);
      // 复用已有的 path，只改变了的属性；重新创建几千个 SVG 元素会让布局整体失效
      let path = this.edgePaths[edgeIndex];
      if (!path) {
        path = createSvg("path");
        path.setAttribute("class", "mm-edge");
        this.svg.append(path);
        this.edgePaths.push(path);
      }
      edgeIndex += 1;
      // 下划线式节点：文字底下那条线由本条连线一路画过去，而不是再用 CSS 的 border-bottom 另画一条，
      // 否则两者的粗细和 y 坐标对不齐，接缝处会断开
      // 上下方向（组织结构图）的连线接在节点上沿或下沿中间，接不成下划线：下划线单独在文字底下画一段
      const vertical = child.side === "down" || child.side === "up";
      const tail = !cBot
        ? ""
        : vertical
          ? ` M${round2(child.x)},${round2(child.y + child.h)} L${round2(child.x + child.w)},${round2(child.y + child.h)}`
          : child.side === "rib"
            ? ` L${round2(g.x2 === child.x ? child.x + child.w : child.x)},${round2(g.y2)}`
            : ` L${round2(child.side === "left" ? child.x : child.x + child.w)},${round2(g.y2)}`;
      // 设了自己结构的分支：连线先弯到整块朝父节点的那条边，再直着接进根节点（不从分支里穿过去）
      let lead = "";
      if (!seg && (child.side === "right" || child.side === "left") && parent.spread) {
        const rawOut = child.side === "right" ? parent.spread.right : parent.spread.left;
        const out = rawOut - (pBot ? 0 : op);
        const limit = child.entry !== undefined ? child.entry : g.x2;
        const canLead = child.side === "right" ? g.x1 + out < limit : g.x1 - out > limit;
        if (out > 0 && canLead) {
          lead = `M${round2(g.x1)},${round2(g.y1)} `;
          g.x1 += child.side === "right" ? out : -out;
        }
      }
      let straight = "";
      if (child.entry !== undefined && (child.side === "right" || child.side === "left")) {
        straight = ` L${round2(g.x2)},${round2(g.y2)}`;
        g.x2 = child.entry;
      } else if (child.entry !== undefined && (child.side === "down" || child.side === "up")) {
        straight = ` L${round2(g.x2)},${round2(g.y2)}`;
        g.y2 = child.entry;
      }
      const body = edgePath(g, style, (this.opts.edge?.sharp ?? theme.sharp) ? 0 : 8);
      const d = seg
        ? `M${round2(seg.x1)},${round2(seg.y1)} L${round2(seg.x2)},${round2(seg.y2)}`
        : braced
          ? `M${round2(child.x)},${round2(g.y2)} L${round2(child.x + child.w)},${round2(g.y2)}`
          : (lead ? lead + body.replace(/^M/, "L") : body) + straight + tail;
      if (path.getAttribute("d") !== d) path.setAttribute("d", d);
      const depth = String(Math.min(child.node.depth - base.depth, 3));
      if (path.dataset.depth !== depth) path.dataset.depth = depth;
      // 演示模式按它判断这条线跟着哪个节点淡掉
      if (path.dataset.child !== child.node.id) path.dataset.child = child.node.id;
      if (path.dataset.brace) delete path.dataset.brace;
      this.partOwner.set(path, child.node.id);
      const branch = this.branchById.get(child.node.id);
      if (this.presentOn) path.classList.toggle("is-present-on", this.presentOn(child.node.id));
      // 按层级着色开着时连线听层级（连到这一层的线用这一层的颜色），盖过「分支各一色」
      const levelStroke = nodeDecor.levelTarget?.() === "text" ? null : (nodeDecor.levelColor?.(child.node.depth) ?? null);
      const stroke = levelStroke ?? (branch !== undefined ? `var(--mm-branch-${branch})` : "");
      if (path.style.stroke !== stroke) path.style.stroke = stroke;
      if (path.style.display) path.setCssStyles({ display: "" });
      if (this.drag?.edge) path.classList.toggle("is-drag-faded", child.node === this.drag.node);
    }
    // 括号图的大括号：跟着父节点（演示时一起淡、拖自由主题时一起走），颜色是父节点那个分支的
    for (const b of braces.values()) {
      if (cover && !edgeInRect(b.parent, { x: Math.min(b.x1, b.x2), y: b.top, w: Math.abs(b.x2 - b.x1), h: b.bottom - b.top }, cover)) continue;
      let path = this.edgePaths[edgeIndex];
      if (!path) {
        path = createSvg("path");
        path.setAttribute("class", "mm-edge");
        this.svg.append(path);
        this.edgePaths.push(path);
      }
      edgeIndex += 1;
      const d = braceMapPath(b.x1, b.y1, b.x2, b.top, b.bottom);
      if (path.getAttribute("d") !== d) path.setAttribute("d", d);
      const pid = b.parent.node.id;
      const depth = String(Math.min(b.first.node.depth - base.depth, 3));
      if (path.dataset.depth !== depth) path.dataset.depth = depth;
      if (path.dataset.child !== pid) path.dataset.child = pid;
      path.dataset.brace = b.first.side;
      this.partOwner.set(path, pid);
      if (this.presentOn) path.classList.toggle("is-present-on", this.presentOn(pid));
      const levelStroke = nodeDecor.levelTarget?.() === "text" ? null : (nodeDecor.levelColor?.(b.first.node.depth) ?? null);
      const branch = this.branchById.get(pid);
      const stroke = levelStroke ?? (branch !== undefined ? `var(--mm-branch-${branch})` : "");
      if (path.style.stroke !== stroke) path.style.stroke = stroke;
      if (path.style.display) path.setCssStyles({ display: "" });
      path.classList.remove("is-drag-faded");
    }
    // 时间轴主轴的最后一段：带箭头，颜色跟最后一个主主题
    for (const sp of spines) {
      const end = sp.end;
      if (!end) continue;
      let path = this.edgePaths[edgeIndex];
      if (!path) {
        path = createSvg("path");
        path.setAttribute("class", "mm-edge");
        this.svg.append(path);
        this.edgePaths.push(path);
      }
      edgeIndex += 1;
      if (path.dataset.depth !== "1") path.dataset.depth = "1";
      if (path.dataset.child) delete path.dataset.child;
      if (path.dataset.brace) delete path.dataset.brace;
      if (path.style.display) path.setCssStyles({ display: "" });
      const segKeys = [...sp.segs.keys()];
      const firstId = segKeys[0];
      const lastId = segKeys[segKeys.length - 1];
      const endNode = sp.plain
        ? (firstId ? this.layout.placed.get(this.layout.placed.get(firstId)?.node.parent?.id ?? "") : undefined)
        : (lastId ? this.layout.placed.get(lastId) : undefined);
      const endOut = endNode ? this.nodeOutset(endNode) : 0;
      const arrowPad = sp.plain && endOut > 0 ? (parseFloat(getComputedStyle(path).strokeWidth) || 0) / 2 : 0;
      const adjEnd = applySpineEndOutset(end, !!sp.plain, endNode, endOut, arrowPad);
      const horiz = adjEnd.y1 === adjEnd.y2;
      const a = 5;
      // 箭头朝主轴的走向：时间轴往右（往下），鱼头在左的鱼骨图往左
      const dir = horiz && adjEnd.x2 < adjEnd.x1 ? -1 : 1;
      const head = horiz
        ? ` M${round2(adjEnd.x2 - dir * a * 1.4)},${round2(adjEnd.y2 - a)} L${round2(adjEnd.x2)},${round2(adjEnd.y2)} L${round2(adjEnd.x2 - dir * a * 1.4)},${round2(adjEnd.y2 + a)}`
        : ` M${round2(adjEnd.x2 - a)},${round2(adjEnd.y2 - a * 1.4)} L${round2(adjEnd.x2)},${round2(adjEnd.y2)} L${round2(adjEnd.x2 + a)},${round2(adjEnd.y2 - a * 1.4)}`;
      const d = `M${round2(adjEnd.x1)},${round2(adjEnd.y1)} L${round2(adjEnd.x2)},${round2(adjEnd.y2)}` + head;
      if (path.getAttribute("d") !== d) path.setAttribute("d", d);
      this.partOwner.set(path, lastId ?? "");
      // 鱼骨图的主骨属于整张图，不跟哪个分支的颜色
      const last = sp.plain ? undefined : lastId;
      const branch = last ? this.branchById.get(last) : undefined;
      const stroke = branch !== undefined ? `var(--mm-branch-${branch})` : "";
      if (path.style.stroke !== stroke) path.style.stroke = stroke;
    }
    for (let i = edgeIndex; i < this.edgePaths.length; i++) {
      if (!this.edgePaths[i].style.display) this.edgePaths[i].setCssStyles({ display: "none" });
    }
    this.drawPanels();
    this.drawBoxes();
    this.drawSummaries();
    this.drawCrosses();
    this.drawCallouts();
    this.drawNotes();
    this.drawRels();
    this.drawRangeHandles();
    this.collectLive();
    this.updateZoomLabel();
    this.opts.onLayout?.(this.layout.bounds);
  }

  // ---------- 大图虚拟化 ----------
  // 看得见的节点超过 VIRTUAL_THRESHOLD 个时只给视口附近的节点建 DOM（规则见 virtual-core.ts）。
  // 没建 DOM 的节点排版用尺寸缓存（量过的真实尺寸，或者本机存下来的），没有就按同一层的字体估；
  // 进了视口建出来以后量真实尺寸，和排版用的不一样就以屏幕上一个节点为锚重新排，眼前这一块不动。
  // 首屏画完后用空闲时间把视口外的也量完（measureIdle），存到本机，下次打开直接是准的。

  private virtual = false;
  /** 导出、打印时临时要全部节点的 DOM（withAllNodes 计数） */
  private allNodes = 0;
  /** 每个看得见的节点的尺寸签名（内容 + 影响大小的外观） */
  private sizeKeys = new Map<string, string>();
  /** 分支配色（没建 DOM 的节点也要给连线、缩略图上色） */
  private branchById = new Map<string, string>();
  /** rebuild 留下的「给一个节点建 DOM」，视口挪动补建节点时用 */
  private buildOne: ((node: MindNode) => HTMLElement | null) | null = null;
  /** 现在建了 DOM 的世界矩形 */
  private covered: VRect | null = null;
  /** 视口离 covered 的边还剩多少屏时重算；上次范围里有多少个节点（见 selectWindow） */
  private coverRefresh: number | undefined;
  private windowCount = 0;
  /** 范围里还有屏幕外的节点没建完，下一帧接着建 */
  private windowPartial = false;
  private sizeStore = new SizeStore();
  /** 排版用的尺寸里对齐之前的那份（判断新量到的尺寸有没有变） */
  private baseSizes = new Map<string, Size>();
  private windowFrame: number | null = null;
  /** 估尺寸用的每一层外观（从页面上同一层的节点读出来） */
  private tierMetrics = new Map<number, TierMetrics>();
  private tierSig = "";
  private measureCtx: CanvasRenderingContext2D | null = null;
  /** 演示模式：哪些节点正常显示（新建出来的节点、换了主人的连线照着上） */
  private presentOn: ((id: string) => boolean) | null = null;
  private presentRings: string[] = [];

  /** 现在是不是只建了视口附近的节点 */
  isVirtual(): boolean {
    return this.virtual;
  }

  /** 建了 DOM 的节点数（测试、诊断用） */
  domNodeCount(): number {
    return this.els.size;
  }

  private virtualAllowed(): boolean {
    return this.allNodes === 0 && this.opts.virtualize?.() !== false;
  }

  private viewNow(): VView {
    return { tx: this.tx, ty: this.ty, k: this.k, w: this.viewW || this.el.clientWidth, h: this.viewH || this.el.clientHeight };
  }

  private placedRects(): VPlaced[] {
    const out: VPlaced[] = [];
    if (this.layout) for (const p of this.layout.placed.values()) out.push({ id: p.node.id, x: p.x, y: p.y, w: p.w, h: p.h });
    return out;
  }

  /** 不管在不在视口里都要有 DOM 的节点：中心主题、选中的、正在编辑的、正在播的视频、搜索当前项、演示和复习当前的…… */
  private pinnedIds(): Set<string> {
    const ids = new Set<string>();
    const add = (n: MindNode | null | undefined) => {
      if (n) ids.add(n.id);
    };
    add(this.focusRoot ?? this.doc?.root);
    add(this.primary);
    add(this.editing);
    if (this.selected.size <= 200) for (const n of this.selected) ids.add(n.id);
    if (this.liveFrame) ids.add(this.liveFrame);
    if (this.search && this.search.list.length) add(this.search.list[this.search.index]);
    if (this.present) add(this.present.route[this.present.state.pos]);
    add(this.mapReview?.node);
    add(this.drag?.node);
    add(this.widthHandleNode);
    add(this.peekCallout);
    add(this.editingCallout);
    if (this.linkNode) ids.add(this.linkNode.id);
    for (const [id, e] of this.tableEds) if (e.fsTwin || e.ed.isFullscreen()) ids.add(id);
    for (const id of this.keepDom) ids.add(id);
    return ids;
  }

  /** 浮窗、编辑框之类开着时要留住的节点（关掉时删掉） */
  private keepDom = new Set<string>();

  private wantedIds(): Set<string> {
    const pinned = this.pinnedIds();
    if (!this.layout) return pinned;
    return selectWindow(this.placedRects(), this.viewNow(), pinned).ids;
  }

  /** 导出、打印这类要看到整张图的操作：临时把所有节点都建出来，做完回到只建视口附近的 */
  async withAllNodes<T>(fn: () => Promise<T> | T): Promise<T> {
    const was = this.virtual;
    this.allNodes++;
    try {
      if (was) {
        this.render();
        await this.waitImages();
      }
      return await fn();
    } finally {
      this.allNodes--;
      if (was && this.allNodes === 0) this.render();
    }
  }

  /** 拆掉一个节点的 DOM（滚出视口） */
  private dropNodeEl(id: string, el: HTMLElement): void {
    this.dropTable(id);
    this.elSigs.delete(el);
    this.elContent.delete(el);
    this.lastPos.delete(el);
    this.frames.delete(id);
    this.dropMapPreviews(id);
    this.alignedEls.delete(el);
    this.cellEls.delete(el);
    this.unplacedEls.delete(el);
    this.naturalSizes.delete(id);
    this.unchecked.delete(id);
    this.els.delete(id);
    el.remove();
  }

  /** 新建出来的节点补上和别的节点一样的状态（背诵遮挡、复习点、演示明暗、跨级概要） */
  private decorateNew(ids: string[]): void {
    if (this.recite) this.applyRecite();
    this.applyReviewDots();
    for (const id of ids) {
      const el = this.els.get(id);
      if (!el) continue;
      if (this.presentOn) {
        el.classList.toggle("is-present-on", this.presentOn(id));
        el.classList.toggle("is-present-ring", this.presentRings.includes(id));
      }
      if (this.xsumCovered.has(id)) el.classList.add("is-xsum-covered");
      if (this.mapReview?.node?.id === id) el.classList.add("is-review-current");
      const node = this.nodeById.get(id);
      if (this.drag?.ghost && node && this.drag.subtree.has(node)) el.classList.add("is-dragging");
    }
  }

  /** 量到一个节点的真实尺寸：记进尺寸缓存（图片还没加载完的不记，免得记下错的高度） */
  private recordSize(id: string, el: HTMLElement, s: Size): void {
    if (!this.virtual || !s.w || !s.h || !this.viewW || !this.el.isConnected) return;
    for (const img of el.querySelectorAll("img")) if (!img.complete) return;
    const key = this.sizeKeys.get(id);
    if (!key) return;
    const was = this.sizeStore.get(key);
    if (was?.stored && (Math.abs(was.w - s.w) > 1 || Math.abs(was.h - s.h) > 1)) this.storedMismatch++;
    this.sizeStore.setReal(key, s);
  }

  /** 排版用的尺寸：建了 DOM 的用量到的，没建的用缓存，再没有就估 */
  private applySizes(base: MindNode): void {
    const m = new Map(this.naturalSizes);
    if (this.virtual) {
      this.sizeStore.beginPass();
      for (const [id, node] of this.nodeById) {
        if (m.has(id)) continue;
        const key = this.sizeKeys.get(id);
        const got = key ? this.sizeStore.get(key) : undefined;
        if (got) {
          m.set(id, { w: got.w, h: got.h });
          continue;
        }
        const est = this.estimateNode(node, base);
        if (key) this.sizeStore.setEstimate(key, est);
        m.set(id, est);
      }
    }
    this.baseSizes = m;
    this.sizes = new Map(m);
    this.alignWidths(base);
  }

  /** 正在拖的表格列：target 按 w 排，同一列里别的格子设过的宽度先不算 */
  private cellDrag: { target: MindNode; holders: Set<MindNode>; w: number } | null = null;
  /** 表格格子在实际宽度下的高度（宽度和自然宽度不一样的才有）；est：还没建 DOM，估的 */
  private cellHeights = new Map<string, { w: number; h: number; key: string; est?: boolean }>();

  /** 表格结构排版时要的列宽和高度，见 layout-table.ts */
  private readonly cellSizing: CellSizing = {
    width: (n) => {
      const d = this.cellDrag;
      if (d && n === d.target) return d.w;
      return d?.holders.has(n) || this.isFileRoot(n) ? undefined : n.width;
    },
    rigid: (n) => {
      const el = this.els.get(n.id);
      return el ? !!el.querySelector("img.mm-img, iframe.mm-frame, video.mm-media, .mm-node-table") : !!n.table || /!\[/.test(n.text);
    },
    heights: (want) => {
      const out = new Map<MindNode, number>();
      const ask: [MindNode, HTMLElement, number, string][] = [];
      const base = this.focusRoot ?? this.doc!.root;
      for (const [n, w] of want) {
        const nat = this.baseSizes.get(n.id);
        const key = `${nat?.w}x${nat?.h}`;
        const got = this.cellHeights.get(n.id);
        const el = this.els.get(n.id);
        if (got && got.key === key && Math.abs(got.w - w) < 0.5 && !(got.est && el)) out.set(n, got.h);
        else if (el) ask.push([n, el, w, key]);
        else {
          // 没建 DOM：估的自然高度按比例换到量过的自然高度上
          const wide = this.estimateNode(n, base, nat?.w).h;
          const h = Math.round(this.estimateNode(n, base, w).h * (nat && wide ? nat.h / wide : 1));
          this.cellHeights.set(n.id, { w, h, key, est: true });
          out.set(n, h);
        }
      }
      // 先统一写、再统一读，只强制一次布局
      for (const [, el, w] of ask) {
        el.style.setProperty("--mm-fit-w", `${round2(w)}px`);
        el.classList.add("is-cell-fit");
      }
      for (const [n, el, w, key] of ask) {
        const h = el.offsetHeight;
        // 藏着的时候量不出来：用自然高度，不记
        if (h) this.cellHeights.set(n.id, { w, h, key });
        out.set(n, h || (this.baseSizes.get(n.id)?.h ?? 24));
      }
      for (const [, el] of ask) el.classList.remove("is-cell-fit");
      return out;
    },
  };

  /** tierMetrics 里，和备注连成卡片的节点另记一份（内边距、字重和同一层的普通节点不同）：键加 4 */
  private tierKind(node: MindNode): number {
    return this.noteCards.has(node) ? 4 : 0;
  }

  /** 从页面上每一层找一个普通的节点，读出字体、行高、内边距、最大宽度（估尺寸用） */
  private calibrateTiers(base: MindNode): void {
    const sig = `${this.opts.theme}|${document.body.className}|${spacingScale}`;
    if (sig !== this.tierSig) {
      this.tierMetrics.clear();
      this.tierSig = sig;
    }
    if (this.tierMetrics.size >= (this.noteCards.size ? 8 : 4)) return;
    for (const [id, el] of this.els) {
      const node = this.nodeById.get(id);
      if (!node) continue;
      const tier = Math.min(node.depth - base.depth, 3) + this.tierKind(node);
      if (this.tierMetrics.has(tier)) continue;
      if (node.textScale || el.matches(".has-width, .has-image, .has-table, .has-num, .has-frame, .has-progress-below, .has-border, .has-no-border") || el.querySelector(".mm-progress, .mm-math, .mm-toggle.is-folded")) continue;
      const label = el.querySelector<HTMLElement>(".mm-label");
      if (!label || !label.textContent) continue;
      const cs = getComputedStyle(el);
      const ls = getComputedStyle(label);
      const px = parseFloat(ls.fontSize) || 14;
      const lh = parseFloat(ls.lineHeight);
      const num = (v: string) => parseFloat(v) || 0;
      this.tierMetrics.set(tier, {
        font: `${ls.fontStyle} ${ls.fontWeight} ${ls.fontSize} ${ls.fontFamily}`,
        lineH: Number.isFinite(lh) ? lh : px * 1.5,
        padX: num(cs.paddingLeft) + num(cs.paddingRight) + num(cs.borderLeftWidth) + num(cs.borderRightWidth),
        padY: num(cs.paddingTop) + num(cs.paddingBottom) + num(cs.borderTopWidth) + num(cs.borderBottomWidth),
        maxW: num(cs.maxWidth),
        minW: num(cs.minWidth),
        minH: num(cs.minHeight),
        px,
      });
    }
  }

  /** 估一个没建 DOM、也没量过的节点的尺寸（建出来以后会量真实的） */
  private estimateNode(node: MindNode, base: MindNode, width = node.width): Size {
    const tier = Math.min(node.depth - base.depth, 3);
    const m = this.tierMetrics.get(tier + this.tierKind(node)) ?? this.tierMetrics.get(tier) ?? this.tierMetrics.get(Math.min(tier + 1, 3)) ?? this.tierMetrics.get(Math.max(tier - 1, 0)) ?? [...this.tierMetrics.values()][0];
    if (!m) return { w: 160, h: 36 };
    const scale = node.textScale ?? 1;
    const metrics: TierMetrics = { ...m, lineH: m.lineH * scale, px: m.px * scale, maxW: width ?? m.maxW };
    if (!this.measureCtx) this.measureCtx = createEl("canvas").getContext("2d");
    const ctx = this.measureCtx;
    const font = scale === 1 ? m.font : m.font.replace(/\b[\d.]+px\b/, `${m.px * scale}px`);
    const measure = (s: string) => {
      if (!ctx) return s.length * metrics.px * 0.6;
      if (ctx.font !== font) ctx.font = font;
      return ctx.measureText(s).width;
    };
    const s = estimateSize(node.text, metrics, measure);
    // 节点里的表格、图片、视频：大小差得远，给个大概（建出来就量真的）
    if (node.table) return { w: Math.max(s.w, 320), h: s.h + 40 + 30 * (node.note.match(/^\s*\|/gm)?.length ?? 3) };
    const img = /!\[\[[^\]|]*\|(\d+)(?:x(\d+))?\]\]/.exec(node.text);
    if (img) {
      const w = Number(img[1]);
      const h = img[2] ? Number(img[2]) : Math.round(w * 0.66);
      return { w: Math.max(s.w, w + metrics.padX), h: s.h + h };
    }
    if (/!\[/.test(node.text)) return { w: Math.max(s.w, 260), h: s.h + 180 };
    return node.width ? { w: node.width, h: s.h } : s;
  }

  /**
   * 按现在的视口补建 / 拆掉节点 DOM。新建的量出真实尺寸，和排版用的不一样就以屏幕上一个节点为锚重新排。
   * 返回布局有没有变（调用方据此重画连线）。view：按这个视口建（镜头飞之前按整段路程建），默认现在的；
   * keep：范围外已经建了的先不拆（镜头飞之前，起点的还要看到）；
   * trust：以前量过大小的先照用、记进 unchecked，停下来再核对（平移中每补一批就强制布局一次，帧就掉了）；
   * 这时屏幕上的当场全建，屏幕外提前备着的一次只建一批，剩下的下一帧接着建（windowPartial）
   */
  private syncWindow(view?: VView, keep = false, trust = false): boolean {
    if (!this.virtual || !this.layout || !this.doc) return false;
    let relaid = false;
    for (let pass = 0; pass < 3; pass++) {
      const { ids, covered, refresh } = selectWindow(this.placedRects(), view ?? this.viewNow(), this.pinnedIds());
      this.covered = covered;
      this.coverRefresh = refresh;
      this.windowCount = ids.size;
      if (!keep) for (const [id, el] of [...this.els]) if (!ids.has(id)) this.dropNodeEl(id, el);
      const made: [string, HTMLElement][] = [];
      let missing = [...ids].filter((id) => !this.els.has(id));
      this.windowPartial = trust && missing.length > BUILD_BATCH;
      if (this.windowPartial) {
        missing = buildOrder(missing, this.layout.placed, view ?? this.viewNow(), BUILD_BATCH);
      }
      for (const id of missing) {
        const node = this.nodeById.get(id);
        const el = node ? this.buildOne?.(node) : null;
        if (el) made.push([id, el]);
      }
      if (!made.length) break;
      this.opts.host?.afterRender?.();
      this.decorateNew(made.map(([id]) => id));
      // 先统一写（上面建元素），再统一读，只强制一次布局
      let changed = false;
      for (const [id, el] of made) {
        const known = trust ? this.knownSize(id, el) : null;
        const s = known ?? { w: el.offsetWidth, h: el.offsetHeight };
        this.naturalSizes.set(id, s);
        if (known) this.unchecked.add(id);
        else this.recordSize(id, el, s);
        const used = this.baseSizes.get(id);
        if (!used || Math.abs(used.w - s.w) > 0.5 || Math.abs(used.h - s.h) > 0.5) changed = true;
        // 表格里按估的高度排的格子：建出来了，量真的
        if (this.cellHeights.get(id)?.est) changed = true;
      }
      // 本机缓存里的尺寸和页面上量到的好几个对不上：外观变了（主题、字体、CSS 片段），缓存整份不用
      if (this.storedMismatch >= 3) {
        this.storedMismatch = 0;
        this.sizeStore.dropStored();
        changed = true;
      }
      if (!changed) {
        // 尺寸和排版用的一样：宽度对齐的宽度直接写上（不用重新排）
        for (const [id, el] of made) {
          const used = this.sizes.get(id);
          const nat = this.naturalSizes.get(id);
          if (used && nat && used.w > nat.w + 0.5) {
            el.setCssStyles({ width: `${used.w}px` });
            this.alignedEls.add(el);
          }
        }
        break;
      }
      this.relayoutAnchored();
      relaid = true;
    }
    return relaid;
  }

  /** 先照用以前量的大小、还没在页面上核对过的节点 */
  private unchecked = new Set<string>();

  /** 以前量过的大小；没量过，或者里面有图片、视频、表格（大小会自己变）就返回 null */
  private knownSize(id: string, el: HTMLElement): Size | null {
    const key = this.sizeKeys.get(id);
    const got = key ? this.sizeStore.get(key) : undefined;
    if (!got?.real || el.querySelector("img, video, iframe, table, .mm-node-table")) return null;
    return { w: got.w, h: got.h };
  }

  /** 核对一批先照用了大小的节点；有对不上的就整个重新量、重新排 */
  private checkTrusted(): void {
    const ids = [...this.unchecked].slice(0, TRIM_BATCH);
    const list: [string, HTMLElement, string | null][] = [];
    for (const id of ids) {
      this.unchecked.delete(id);
      const el = this.els.get(id);
      if (el) list.push([id, el, this.alignedEls.has(el) ? el.style.width : null]);
    }
    // 量的是自然大小：对齐写上的宽度、格子撑满的样式先撤掉，量完放回去（先统一写、再统一读）
    for (const [, el, width] of list) {
      if (width !== null) el.setCssStyles({ width: "" });
      if (this.cellEls.has(el)) el.classList.remove("is-cell");
    }
    let wrong = false;
    for (const [id, el] of list) {
      const used = this.naturalSizes.get(id);
      if (used && el.offsetWidth && (Math.abs(used.w - el.offsetWidth) > 1 || Math.abs(used.h - el.offsetHeight) > 1)) wrong = true;
    }
    for (const [, el, width] of list) {
      if (width !== null) el.setCssStyles({ width });
      if (this.cellEls.has(el)) el.classList.add("is-cell");
    }
    if (!wrong) return;
    this.unchecked.clear();
    this.sizeStore.dropStored();
    const anchor = pickAnchor(this.layout!.placed, this.els.keys(), this.primary?.id ?? null, this.viewNow());
    const a0 = anchor ? this.layout!.placed.get(anchor) : undefined;
    this.reflow();
    const a1 = anchor ? this.layout!.placed.get(anchor) : undefined;
    if (a0 && a1 && (a0.x !== a1.x || a0.y !== a1.y)) this.shiftView((a0.x - a1.x) * this.k, (a0.y - a1.y) * this.k);
  }

  /** 尺寸变了重新排版：屏幕上的一个节点（选中的，或者离中心最近的）位置不动 */
  private relayoutAnchored(): void {
    if (!this.layout || !this.layoutArgs || !this.doc) return;
    const base = this.focusRoot ?? this.doc.root;
    const before = this.layout.placed;
    const anchor = pickAnchor(before, this.els.keys(), this.primary?.id ?? null, this.viewNow());
    const a0 = anchor ? before.get(anchor) : undefined;
    this.applySizes(base);
    this.layout = layoutMap(base, ...this.layoutArgs);
    const a1 = anchor ? this.layout.placed.get(anchor) : undefined;
    if (a0 && a1 && (a0.x !== a1.x || a0.y !== a1.y)) this.shiftView((a0.x - a1.x) * this.k, (a0.y - a1.y) * this.k);
  }

  /** 镜头平移（正在拖着平移的手势也跟着挪，不然下一下 pointermove 又弹回去） */
  private shiftView(dx: number, dy: number): void {
    this.tx += dx;
    this.ty += dy;
    if (this.pan) {
      this.pan.tx += dx;
      this.pan.ty += dy;
    }
    this.applyTransform();
  }

  /** 平移缩放后：视口出了已建范围才补建（下一帧做，一帧里挪多少下都只做一次） */
  private scheduleWindowCheck(): void {
    if (!this.virtual || this.windowFrame !== null) return;
    this.windowFrame = this.el.win.requestAnimationFrame(() => {
      this.windowFrame = null;
      this.refreshWindow(false);
    });
  }

  private refreshWindow(force: boolean): void {
    if (!this.virtual || !this.layout || !this.doc) return;
    if (!force && !this.windowPartial && !needsRefresh(this.covered, this.viewNow(), this.coverRefresh)) return;
    // 正在拖着自由主题（整块跟着鼠标平移）：这时重画会把它弹回原位，等放下以后的重画再补
    if (this.drag?.live) return;
    // 镜头正在飞（演示、平滑居中）：起飞前已经按整段路程建好，路上不建不拆，落地后的那次检查再补
    if (!force && (this.present?.anim || this.panAnim !== null)) return;
    // 节点很密时平移中只补建，出了范围的先留着，停下来再拆；攒得太多就边走边拆一批，不一次拆光（拆一千多个要顿 0.1 秒）
    const keep = !force && (this.windowCount >= DENSE_NODES || this.els.size - this.windowCount >= DENSE_NODES);
    const had = this.els.size;
    this.syncWindow(undefined, keep, keep);
    if (keep && this.els.size > Math.max(this.windowCount, MAX_DOM_NODES) + KEEP_EXTRA) this.dropExtra(Math.max(TRIM_BATCH, this.els.size - had));
    this.drawLayout();
    if (this.els.size === had) this.windowPartial = false;
    if (this.windowPartial) this.scheduleWindowCheck();
    if (keep) this.scheduleTrim();
  }

  /** 拆掉最多 max 个范围外的节点，返回还剩多少 */
  private dropExtra(max: number): number {
    const want = this.wantedIds();
    const extra = [...this.els].filter(([id]) => !want.has(id));
    for (const [id, el] of extra.slice(0, max)) this.dropNodeEl(id, el);
    return Math.max(0, extra.length - max);
  }

  private trimTimer: number | null = null;

  /** 平移停下来以后，把先留着没拆的节点一小批一小批拆掉（一次拆上千个会顿一下） */
  private scheduleTrim(delay = 300): void {
    if (this.trimTimer !== null) window.clearTimeout(this.trimTimer);
    this.trimTimer = window.setTimeout(() => {
      this.trimTimer = null;
      if (!this.virtual || !this.layout || !this.doc) return;
      if (this.pan || this.drag || this.marquee || this.present?.anim || this.panAnim !== null) {
        this.scheduleTrim();
        return;
      }
      // 先按现在的视口定好范围（缺的补上），再拆范围外的：拆到一半又平移时，不会把拆掉的当成还在
      const had = this.els.size;
      if (this.syncWindow(undefined, true) || this.els.size !== had) this.drawLayout();
      const left = this.dropExtra(TRIM_BATCH);
      if (!left) this.drawLayout();
      // 拆完了再核对平移中先照用的大小（正在打字就先不动）
      else return this.scheduleTrim(30);
      if (!this.unchecked.size) return;
      if (!this.editing) this.checkTrusted();
      if (this.unchecked.size) this.scheduleTrim(this.editing ? 400 : 30);
    }, delay);
  }

  /** 镜头要从现在飞到 to：先按能框住起点和终点的视口把节点一次建好。返回布局有没有变（变了终点要重算） */
  private prepareFlight(to: { k: number; tx: number; ty: number }): boolean {
    if (!this.virtual || !this.layout) return false;
    const now = this.viewNow();
    const end = { ...now, ...to };
    const whole = flightView(now, end);
    // 起点终点离得远（整段要建的太多）：只补建终点附近的，起点的先留着
    const fits = selectWindow(this.placedRects(), whole, this.pinnedIds()).ids.size <= FLIGHT_MAX_NODES;
    this.flightTrim = true;
    const relaid = fits ? this.syncWindow(whole) : this.syncWindow(end, true);
    this.drawLayout();
    return relaid;
  }

  /** 镜头落地（或飞到一半不飞了）：按现在的视口收掉路上多建的 */
  private landFlight(): void {
    if (!this.flightTrim) return;
    this.flightTrim = false;
    this.refreshWindow(true);
  }

  private flightTrim = false;


  // ---- 空闲时补量、存到本机 ----

  private idleHandle: { id: number; idle: boolean } | null = null;
  /** 量不了的（视频、嵌入的网页和脑图、图片）：等它进了视口再量 */
  private idleSkip = new Set<string>();
  private idleChanged = false;
  private idleRelaidAt = 0;
  /** 本机缓存里读进来的尺寸，和页面上量到的对不上的个数（多了说明外观变了，整份不用） */
  private storedMismatch = 0;

  private scheduleIdleMeasure(delay = 0): void {
    if (!this.virtual || this.idleHandle) return;
    const w = this.el.win as Window & { requestIdleCallback?: (cb: (d: { timeRemaining: () => number }) => void, o?: { timeout: number }) => number };
    const run = (d: { timeRemaining: () => number }) => {
      this.idleHandle = null;
      this.measureIdle(d);
    };
    if (!delay && w.requestIdleCallback) this.idleHandle = { id: w.requestIdleCallback(run, { timeout: 1500 }), idle: true };
    else this.idleHandle = { id: w.setTimeout(() => run({ timeRemaining: () => 10 }), delay || 50), idle: false };
  }

  private cancelIdleMeasure(): void {
    const h = this.idleHandle;
    if (!h) return;
    const w = this.el.win as Window & { cancelIdleCallback?: (id: number) => void };
    if (h.idle) w.cancelIdleCallback?.(h.id);
    else w.clearTimeout(h.id);
    this.idleHandle = null;
  }

  /** 节点在这次补量里量不了：要联网的、尺寸要等加载完才知道的 */
  private idleSkips(node: MindNode): boolean {
    return /!\[|<iframe|<video|<audio|<img/i.test(node.text);
  }

  /**
   * 空闲时一小批一小批地把视口外、还没量过的节点建出来量完再拆掉（每批不超过约 10ms），
   * 量到的和排版用的不一样就以屏幕上的节点为锚重新排；全部量完通知存到本机
   */
  private measureIdle(deadline: { timeRemaining: () => number }): void {
    if (!this.virtual || !this.layout || !this.doc || !this.buildOne || !this.el.isConnected || !this.viewW) return;
    // 正在打字、拖动、平移、框选：别插进来，过一会儿再说
    if (this.editing || this.drag || this.pan || this.marquee || this.present?.anim) {
      this.scheduleIdleMeasure(400);
      return;
    }
    const start = performance.now();
    const made: [string, HTMLElement][] = [];
    let more = false;
    for (const [id, node] of this.nodeById) {
      if (this.els.has(id)) continue;
      const key = this.sizeKeys.get(id);
      if (!key || this.idleSkip.has(key)) continue;
      if (this.sizeStore.get(key)?.real) continue;
      if (this.idleSkips(node)) {
        this.idleSkip.add(key);
        continue;
      }
      if (made.length >= 40 || performance.now() - start > 10 || deadline.timeRemaining() < 2) {
        more = true;
        break;
      }
      const el = this.buildOne(node);
      if (el) {
        el.addClass("mm-idle-measure");
        made.push([id, el]);
      }
    }
    if (made.length) {
      this.opts.host?.afterRender?.();
      if (this.recite) this.applyRecite();
      for (const [id, el] of made) {
        const s = { w: el.offsetWidth, h: el.offsetHeight };
        const key = this.sizeKeys.get(id);
        // 量到 0（样式没就绪之类）或者里面有图片没加载完：不记，跳过
        if (key && s.w && s.h && [...el.querySelectorAll("img")].every((i) => i.complete)) {
          this.sizeStore.setReal(key, s);
          const used = this.baseSizes.get(id);
          if (!used || Math.abs(used.w - s.w) > 0.5 || Math.abs(used.h - s.h) > 0.5) this.idleChanged = true;
        } else if (key) this.idleSkip.add(key);
      }
      for (const [id, el] of made) this.dropNodeEl(id, el);
    }
    const now = performance.now();
    if (this.idleChanged && (!more || now - this.idleRelaidAt > 300)) {
      this.idleChanged = false;
      this.idleRelaidAt = now;
      this.relayoutAnchored();
      this.syncWindow();
      this.drawLayout();
    }
    if (more || made.length) this.scheduleIdleMeasure();
    else if (this.sizeStore.dirty) this.opts.sizeCache?.changed();
  }

  sizesDirty(): boolean {
    return this.virtual && this.sizeStore.dirty;
  }

  /** 这张图现在用到的真实尺寸（存到本机用）；不是大图返回 null */
  sizesForSave(): Record<string, [number, number]> | null {
    if (!this.virtual) return null;
    this.sizeStore.dirty = false;
    return this.sizeStore.dump(this.sizeKeys.values());
  }

  // ---------- 关联线 ----------

  /**
   * 每条关联线的元素（看得见的线、加宽的透明点击区、箭头、线上的文字），按「起点节点 id:序号」复用。
   * 线在连线层里（压在节点下面），文字在节点层里，导出时跟着一起走
   */
  private relEls = new Map<string, { g: SVGGElement; line: SVGPathElement; hit: SVGPathElement; arrow: SVGPathElement; label: HTMLElement; guides: SVGPathElement; handles: [HTMLElement, HTMLElement] }>();
  private relOf = new WeakMap<Element, { src: RelHolder; rel: Relation }>();
  /** 单击选中的那条线：高亮、出现拖弯曲的手柄，Delete 删掉 */
  private activeRel: Relation | null = null;
  private relOrigin: { rel: Relation; spot: JumpSpot } | null = null;
  private editingRel: Relation | null = null;
  /** 正在连线：从这个节点或外框出发；空的是还没选起点 */
  private relFrom: RelEnd | null = null;
  private relDraft: { path: SVGPathElement; dot: SVGCircleElement; hint: HTMLElement; off: () => void } | null = null;

  private drawRels(): void {
    const layout = this.layout!;
    const anchors = new Map<string, RelEnd>();
    const sources: [RelHolder, RelEnd][] = [];
    eachRelEnd(this.doc!.root, (h, end) => {
      if (h.anchor && !anchors.has(h.anchor)) anchors.set(h.anchor, end);
      if (h.rels) sources.push([h, end]);
    }, false);
    const seen = new Set<string>();
    for (const [src, from] of sources) {
      src.rels!.forEach((rel, i) => {
        const dst = anchors.get(rel.to);
        // 一头折叠、隐藏、不在聚焦的分支里，线就不画
        const geo = dst && endHolder(dst) !== src ? this.relGeo(layout, from, dst, rel) : null;
        if (!geo) return;
        const key = `${from.kind === "node" ? "" : `${from.kind}:`}${from.kind === "frame" ? from.node.frame!.id : from.node.id}:${i}`;
        seen.add(key);
        let r = this.relEls.get(key);
        if (!r) {
          r = this.createRel();
          this.relEls.set(key, r);
        }
        this.relOf.set(r.hit, { src, rel });
        this.relOf.set(r.label, { src, rel });
        const shape = this.relShapeOf(rel);
        if (r.line.getAttribute("d") !== geo.d) {
          r.line.setAttribute("d", geo.d);
          r.hit.setAttribute("d", geo.d);
          r.arrow.setAttribute("d", geo.arrow);
        }
        if (r.arrow.getAttribute("d") !== geo.arrow) r.arrow.setAttribute("d", geo.arrow);
        r.g.classList.toggle("is-solid", this.relStrokeOf(rel) === "solid");
        // 单条线的颜色（GitHub #83）：线和箭头都用它；选中时照旧是选中色
        const rc = !rel.color ? "" : (COLOR_NAMES as readonly string[]).includes(rel.color) ? `var(--mm-c-${rel.color})` : rel.color;
        if (r.g.style.getPropertyValue("--mm-rel") !== rc) {
          if (rc) r.g.style.setProperty("--mm-rel", rc);
          else r.g.style.removeProperty("--mm-rel");
        }
        const active = this.activeRel === rel;
        r.g.classList.toggle("is-active", active);
        if (this.editingRel !== rel && r.label.dataset.raw !== rel.label) {
          r.label.dataset.raw = rel.label;
          renderInline(r.label, unquoteMarkerHtml(rel.label), this.summaryInlineOptions());
        }
        const emptyLabel = !rel.label && this.editingRel !== rel;
        r.label.classList.toggle("is-empty", emptyLabel);
        r.label.classList.toggle("is-active", active);
        if (shape === "elbow" && geo.elbowAxis) r.label.dataset.elbow = geo.elbowAxis;
        else delete r.label.dataset.elbow;
        r.label.style.left = `${round2(geo.top.x)}px`;
        r.label.style.top = `${round2(geo.top.y)}px`;
        // 选中的线：曲线两头各一个控制点手柄（#28）；直角折线在中间折段放一个折点拖动手柄
        const curveHandles = active && !!this.opts.editable && shape === "curve";
        const elbowHandle = active && !!this.opts.editable && shape === "elbow" && !!geo.elbowAxis && this.editingRel !== rel;
        r.label.classList.toggle("has-elbow-handle", elbowHandle && emptyLabel);
        r.g.classList.toggle("has-handles", curveHandles);
        r.guides.setAttribute("d", curveHandles ? `M${round2(geo.s.x)},${round2(geo.s.y)} L${round2(geo.h1.x)},${round2(geo.h1.y)} M${round2(geo.e.x)},${round2(geo.e.y)} L${round2(geo.h2.x)},${round2(geo.h2.y)}` : "");
        if (elbowHandle) {
          let hx = geo.top.x;
          let hy = geo.top.y;
          if (!emptyLabel) {
            if (geo.elbowAxis === "x") hy = geo.top.y + (r.label.offsetHeight || 20) / 2 + 14;
            else hx = geo.top.x - (r.label.offsetWidth || 40) / 2 - 14;
          }
          const el = r.handles[0];
          el.classList.add("is-shown", "is-elbow");
          el.dataset.axis = geo.elbowAxis!;
          el.style.left = `${round2(hx)}px`;
          el.style.top = `${round2(hy)}px`;
          const other = r.handles[1];
          other.classList.remove("is-shown", "is-elbow");
          delete other.dataset.axis;
        } else {
          [geo.h1, geo.h2].forEach((h, j) => {
            const el = r.handles[j];
            el.classList.toggle("is-shown", curveHandles);
            el.classList.remove("is-elbow");
            delete el.dataset.axis;
            el.style.left = `${round2(h.x)}px`;
            el.style.top = `${round2(h.y)}px`;
          });
        }
      });
    }
    for (const [key, r] of this.relEls) {
      if (seen.has(key)) continue;
      r.g.remove();
      r.label.remove();
      r.handles.forEach((h) => h.remove());
      this.relEls.delete(key);
    }
    this.positionRelbar();
  }

  private createRel(): { g: SVGGElement; line: SVGPathElement; hit: SVGPathElement; arrow: SVGPathElement; label: HTMLElement; guides: SVGPathElement; handles: [HTMLElement, HTMLElement] } {
    const g = createSvg("g");
    g.setAttribute("class", "mm-rel");
    const line = createSvg("path");
    line.setAttribute("class", "mm-rel-line");
    const arrow = createSvg("path");
    arrow.setAttribute("class", "mm-rel-arrow");
    const hit = createSvg("path");
    hit.setAttribute("class", "mm-rel-hit");
    const guides = createSvg("path");
    guides.setAttribute("class", "mm-rel-guide");
    g.append(line, arrow, hit, guides);
    this.relLayer.append(g);
    const label = createDiv({ cls: "mm-rel-label" });
    this.nodesEl.append(label);
    const handles: [HTMLElement, HTMLElement] = [createDiv({ cls: "mm-rel-handle" }), createDiv({ cls: "mm-rel-handle" })];
    handles.forEach((h, j) => {
      h.dataset.end = j === 0 ? "start" : "end";
      this.nodesEl.append(h);
      h.addEventListener("pointerdown", (ev) => {
        ev.stopPropagation();
        const r = this.relOf.get(label);
        if (!r || ev.button !== 0) return;
        ev.preventDefault();
        this.el.focus({ preventScroll: true });
        if (this.relShapeOf(r.rel) === "elbow") this.dragRelElbow(r.src, r.rel, h, ev);
        else this.dragRelHandle(r.src, r.rel, j as 0 | 1, h, ev);
      });
      h.addEventListener("click", (ev) => ev.stopPropagation());
      h.addEventListener("dblclick", (ev) => {
        ev.stopPropagation();
        const r = this.relOf.get(label);
        if (r && this.relShapeOf(r.rel) === "elbow") this.editRelLabel(r.rel);
      });
      h.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const r = this.relOf.get(label);
        if (!r || !this.opts.editable) return;
        this.activateRel(r.rel);
        this.showContextMenu(this.relMenuEntries(r.src, r.rel), ev);
      });
    });
    const info = (el: Element) => this.relOf.get(el) ?? null;
    // 点线、拖文字和手柄都把键盘焦点给画布：之后按 ⌘Z、Delete 才作用在脑图上
    hit.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      this.el.focus({ preventScroll: true });
      // 触屏：按住不动 450ms 弹关联线菜单。不靠系统的 contextmenu（iPhone 上按在线上常常不来）
      if (ev.pointerType === "touch" && this.opts.editable) {
        this.cancelRelPress();
        const timer = window.setTimeout(() => {
          this.relPress = null;
          const r = info(hit);
          if (!r) return;
          this.relPressFired = performance.now();
          this.activateRel(r.rel);
          this.showContextMenu(this.relMenuEntries(r.src, r.rel), ev);
        }, 450);
        this.relPress = { timer, x: ev.clientX, y: ev.clientY };
      }
    });
    hit.addEventListener("pointermove", (ev) => {
      if (this.relPress && Math.hypot(ev.clientX - this.relPress.x, ev.clientY - this.relPress.y) > 8) this.cancelRelPress();
    });
    for (const type of ["pointerup", "pointercancel"] as const) hit.addEventListener(type, () => this.cancelRelPress());
    // 长按弹了菜单后松手：取消触屏补发的鼠标事件和 click（mousedown 会被菜单当成点外面而关掉，click 可能误点菜单项）
    hit.addEventListener("touchend", (ev) => {
      if (performance.now() - this.relPressFired < 1500) ev.preventDefault();
    });
    hit.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const r = info(hit);
      if (r) this.activateRel(r.rel);
    });
    hit.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      const r = info(hit);
      if (r) this.editRelLabel(r.rel);
    });
    hit.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      // 长按计时已经弹过菜单了（或马上要弹）：系统这次的 contextmenu 不再弹第二个
      if (this.relPress || performance.now() - this.relPressFired < 1500) return;
      const r = info(hit);
      if (!r || !this.opts.editable) return;
      this.activateRel(r.rel);
      this.showContextMenu(this.relMenuEntries(r.src, r.rel), ev);
    });
    // 文字（没文字时是个小圆点手柄）：拖它改弯曲，单击选中，双击改文字
    label.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      const r = info(label);
      if (!r || this.editingRel === r.rel || ev.button !== 0) return;
      ev.preventDefault();
      this.el.focus({ preventScroll: true });
      this.dragRelCurve(r.src, r.rel, label, ev);
    });
    label.addEventListener("click", (ev) => ev.stopPropagation());
    label.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      const r = info(label);
      if (r && this.editingRel !== r.rel) this.editRelLabel(r.rel, r.rel.label ? { x: ev.clientX, y: ev.clientY } : undefined);
    });
    label.addEventListener("contextmenu", (ev) => {
      if (this.nativeTextMenu(ev)) return ev.stopPropagation();
      ev.preventDefault();
      ev.stopPropagation();
      const r = info(label);
      if (!r || !this.opts.editable || this.editingRel === r.rel) return;
      this.activateRel(r.rel);
      this.showContextMenu(this.relMenuEntries(r.src, r.rel), ev);
    });
    return { g, line, hit, arrow, label, guides, handles };
  }

  private activateRel(rel: Relation | null): void {
    if (rel) {
      if (this.activeRel !== rel) {
        const spot = this.captureJumpSpot();
        this.relOrigin = spot && spot.nodeId !== null ? { rel, spot } : null;
      }
      this.select(null, "replace");
      this.activeGroup = null;
      this.activeX = null;
      this.syncRangeHandles();
    } else {
      this.relOrigin = null;
    }
    if (this.activeRel === rel) return;
    this.activeRel = rel;
    if (this.layout) this.drawRels();
  }

  /** 拖线上的文字 / 手柄改弯曲：弧顶跟着鼠标走。没怎么动就当单击（选中） */
  private dragRelCurve(src: RelHolder, rel: Relation, label: HTMLElement, down: PointerEvent): void {
    const shape = this.relShapeOf(rel);
    if (shape === "elbow") {
      this.dragRelElbow(src, rel, label, down);
      return;
    }
    // 直线没有弯曲可拖：按一下就是选中
    if (shape !== "curve") {
      this.activateRel(rel);
      return;
    }
    const start = { x: down.clientX, y: down.clientY };
    const geo = this.relGeoOf(src, rel);
    if (!geo) return;
    const from = { ...geo.c };
    const before = JSON.stringify([rel.c, rel.c1, rel.c2]);
    const cubic = relCubic(rel);
    const c1 = cubic && { ...cubic.c1 };
    const c2 = cubic && { ...cubic.c2 };
    let moved = false;
    label.setPointerCapture(down.pointerId);
    const move = (e: PointerEvent) => {
      const dx = (e.clientX - start.x) / this.k;
      const dy = (e.clientY - start.y) / this.k;
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 3) return;
      if (!this.opts.editable) return;
      moved = true;
      // 三次曲线 t=0.5 处 = (起点 + 3·控制点1 + 3·控制点2 + 终点) / 8：两个控制点各挪 4/3，文字正好挪一个鼠标的距离
      if (c1 && c2) {
        rel.c1 = { x: Math.round(c1.x + (dx * 4) / 3), y: Math.round(c1.y + (dy * 4) / 3) };
        rel.c2 = { x: Math.round(c2.x + (dx * 4) / 3), y: Math.round(c2.y + (dy * 4) / 3) };
      } else rel.c = { x: Math.round(from.x + dx), y: Math.round(from.y + dy) };
      this.drawRels();
    };
    const up = () => {
      label.removeEventListener("pointermove", move);
      label.removeEventListener("pointerup", up);
      label.removeEventListener("pointercancel", up);
      if (!moved) {
        this.activateRel(rel);
        return;
      }
      if (before !== JSON.stringify([rel.c, rel.c1, rel.c2])) this.notify();
      this.activateRel(rel);
    };
    label.addEventListener("pointermove", move);
    label.addEventListener("pointerup", up);
    label.addEventListener("pointercancel", up);
  }

  /** 拖直角折线的文字或中间折段手柄：沿主轴调整转折位置，复用 rel.c 持久化并清掉曲线的 c1/c2 */
  private dragRelElbow(src: RelHolder, rel: Relation, el: HTMLElement, down: PointerEvent): void {
    const geo = this.relGeoOf(src, rel);
    if (!geo?.elbowAxis) {
      this.activateRel(rel);
      return;
    }
    const axis = geo.elbowAxis;
    const start = { x: down.clientX, y: down.clientY };
    const from = axis === "x" ? geo.c.x : geo.c.y;
    const before = JSON.stringify([rel.c, rel.c1, rel.c2]);
    let moved = false;
    el.setPointerCapture(down.pointerId);
    const move = (e: PointerEvent) => {
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 3) return;
      if (!this.opts.editable) return;
      if (!moved) {
        moved = true;
        el.classList.add("is-dragging");
        this.activateRel(rel);
      }
      const delta = (axis === "x" ? e.clientX - start.x : e.clientY - start.y) / this.k;
      const off = Math.round(from + delta);
      rel.c = off === 0 ? undefined : axis === "x" ? { x: off, y: 0 } : { x: 0, y: off };
      rel.c1 = undefined;
      rel.c2 = undefined;
      this.drawRels();
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.classList.remove("is-dragging");
      if (!moved) {
        this.activateRel(rel);
        return;
      }
      const settled = this.relGeoOf(src, rel);
      if (settled?.elbowAxis === axis) {
        const off = Math.round(axis === "x" ? settled.c.x : settled.c.y);
        rel.c = off === 0 ? undefined : axis === "x" ? { x: off, y: 0 } : { x: 0, y: off };
        this.drawRels();
      }
      if (before !== JSON.stringify([rel.c, rel.c1, rel.c2])) this.notify();
      this.activateRel(rel);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }

  private relGeoOf(src: RelHolder, rel: Relation): ReturnType<typeof relGeometry> | null {
    const a = this.relEndOf(src);
    const dst = this.relTarget(rel);
    const b = dst && this.relEndOf(dst);
    return a && b && this.layout ? this.relGeo(this.layout, a, b, rel) : null;
  }

  private relGeo(layout: LayoutResult, a: RelEnd, b: RelEnd, rel: Relation): ReturnType<typeof relGeometry> | null {
    const r = this.relRects(layout, a, b);
    return r && relGeometry(r.a, r.b, rel.c, relCubic(rel), this.relShapeOf(rel), this.relArrowOf(rel), r.ends);
  }

  /** 挂线的对象（节点、外框、自由主题外框、普通概要、跨分支概要）在图里是哪一个；已经不在图里返回 null */
  private relEndOf(h: RelHolder): RelEnd | null {
    if ("children" in h) return { kind: "node", node: h as MindNode };
    let found: RelEnd | null = null;
    if (this.doc) eachRelEnd(this.doc.root, (x, end) => {
      if (!found && x === h) found = end;
    });
    return found;
  }

  /** 外框菜单、标题这些地方拿到的是起始节点：对应的是哪种外框 */
  private boxEnd(start: MindNode): RelEnd {
    return { kind: this.frameIdOf(start) ? "frame" : "box", node: start };
  }

  /** 关联线这一头矩形跟着实时拖动偏移（自由主题分支拖动时） */
  private liveRect(r: Bounds, owner: MindNode): Bounds {
    const live = this.drag?.live;
    if (!live || !this.drag!.subtree.has(owner)) return r;
    return { ...r, x: r.x + live.d.x - live.drawn.x, y: r.y + live.d.y - live.drawn.y };
  }

  /**
   * 关联线一头现在画在哪（拖着的要加上平移）。思维导图里一个外框可能被左右拆成两块；
   * 外框没画出来、起始节点看得见时（中心主题自己的外框、自由主题身上的 box、表格和框图里），线落在起始节点上。
   * 普通概要和跨分支概要直接落在它们的文字框矩形上（紧凑、不包裹节点）
   */
  private relEndRects(layout: LayoutResult, e: RelEnd): { r: Bounds; box: boolean }[] {
    if (e.kind === "summary") {
      const s = layout.summaries.find((x) => x.start === e.node && x.label);
      return s?.label ? [{ r: this.liveRect(s.label, s.start), box: false }] : [];
    }
    if (e.kind === "xsummary") {
      const c = layout.crosses?.find((x) => x.start === e.node);
      return c ? [{ r: this.liveRect(c.label, c.start), box: false }] : [];
    }
    if (e.kind !== "node") {
      const id = e.node.frame?.id;
      const list = layout.boxes.filter((b) => (e.kind === "frame" ? b.frame === id : !b.frame && b.start === e.node));
      if (list.length) return list.map((b) => ({ r: this.liveBox(layout, b), box: true }));
    }
    const p = this.livePlaced(layout, e.node);
    // 标题和备注连成一张卡片：线落在整张卡片的边上，不从备注上划过去
    return p ? [{ r: p.card === undefined ? p : { x: p.x, y: p.y, w: p.w, h: p.h + p.card }, box: false }] : [];
  }

  /** 关联线两头的矩形；外框拆成两块时取离得最近的一对。有一头看不见返回 null */
  private relRects(layout: LayoutResult, a: RelEnd, b: RelEnd): { a: Bounds; b: Bounds; ends: { a: boolean; b: boolean } } | null {
    const as = this.relEndRects(layout, a);
    const bs = this.relEndRects(layout, b);
    let best: { a: Bounds; b: Bounds; ends: { a: boolean; b: boolean } } | null = null;
    let bestD = Infinity;
    for (const x of as) for (const y of bs) {
      const d = Math.hypot(Math.max(0, x.r.x - (y.r.x + y.r.w), y.r.x - (x.r.x + x.r.w)), Math.max(0, x.r.y - (y.r.y + y.r.h), y.r.y - (x.r.y + x.r.h)));
      if (d >= bestD) continue;
      bestD = d;
      best = { a: x.r, b: y.r, ends: { a: x.box, b: y.box } };
    }
    return best;
  }

  /** 这条关联线画成什么形状：单独设过的用它，否则按设置里的默认线形 */
  private relShapeOf(rel: Relation): RelShape {
    return rel.shape ?? this.opts.relShape?.() ?? "curve";
  }

  /** 箭头、线型（#70）：单独设过的用它，否则按设置里的默认 */
  private relArrowOf(rel: Relation): RelArrow {
    return rel.arrow ?? this.opts.relArrow?.() ?? "end";
  }
  private relStrokeOf(rel: Relation): RelStroke {
    return rel.stroke ?? this.opts.relStroke?.() ?? "dashed";
  }

  /** 改一条关联线的箭头、线型；和默认一样就不写进文件（跟着设置走） */
  setRelArrow(rel: Relation, arrow: RelArrow): void {
    if (!this.opts.editable || this.relArrowOf(rel) === arrow) return;
    rel.arrow = arrow === (this.opts.relArrow?.() ?? "end") ? undefined : arrow;
    this.render();
    this.notify();
  }
  setRelStroke(rel: Relation, stroke: RelStroke): void {
    if (!this.opts.editable || this.relStrokeOf(rel) === stroke) return;
    rel.stroke = stroke === (this.opts.relStroke?.() ?? "dashed") ? undefined : stroke;
    this.render();
    this.notify();
  }

  /** 改一条关联线的线形；和默认线形一样就不写进文件（跟着设置走） */
  setRelShape(rel: Relation, shape: RelShape): void {
    if (!this.opts.editable || this.relShapeOf(rel) === shape) return;
    rel.shape = shape === (this.opts.relShape?.() ?? "curve") ? undefined : shape;
    this.render();
    this.notify();
  }

  /**
   * 拖控制点手柄（#28）：手柄跟着鼠标走。还是一个控制点（或默认弯法）的线，先换成画出同一条线的两个控制点再拖；
   * 控制点记成相对各自节点中心（外框是朝着对方那条边，见 relOrigins）的偏移。没怎么动就当单击
   */
  private dragRelHandle(src: RelHolder, rel: Relation, which: 0 | 1, el: HTMLElement, down: PointerEvent): void {
    const dst = this.relTarget(rel);
    const a = this.relEndOf(src);
    const b = dst && this.relEndOf(dst);
    const rects = a && b && this.layout ? this.relRects(this.layout, a, b) : null;
    const geo = this.relGeoOf(src, rel);
    if (!rects || !geo || !this.opts.editable) return;
    const [ca, cb] = relOrigins(rects.a, rects.b, rects.ends);
    const start = { x: down.clientX, y: down.clientY };
    const h = which === 0 ? geo.h1 : geo.h2;
    const before = JSON.stringify([rel.c, rel.c1, rel.c2]);
    let moved = false;
    el.setPointerCapture(down.pointerId);
    const move = (e: PointerEvent) => {
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 3) return;
      if (!moved) {
        moved = true;
        rel.c1 ??= { x: Math.round(geo.h1.x - ca.x), y: Math.round(geo.h1.y - ca.y) };
        rel.c2 ??= { x: Math.round(geo.h2.x - cb.x), y: Math.round(geo.h2.y - cb.y) };
        rel.c = undefined;
      }
      const x = h.x + (e.clientX - start.x) / this.k;
      const y = h.y + (e.clientY - start.y) / this.k;
      const c = which === 0 ? ca : cb;
      const off = { x: Math.round(x - c.x), y: Math.round(y - c.y) };
      if (which === 0) rel.c1 = off;
      else rel.c2 = off;
      this.drawRels();
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      if (moved && before !== JSON.stringify([rel.c, rel.c1, rel.c2])) this.notify();
      this.activateRel(rel);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }

  private relSource(rel: Relation): RelHolder | null {
    let found: RelHolder | null = null;
    if (this.doc) eachRelEnd(this.doc.root, (h) => {
      if (!found && h.rels?.includes(rel)) found = h;
    }, false);
    return found;
  }

  private relTarget(rel: Relation): RelHolder | null {
    let found: RelHolder | null = null;
    if (this.doc) eachRelEnd(this.doc.root, (h) => {
      if (!found && h.anchor === rel.to) found = h;
    }, false);
    return found;
  }

  private cancelRelPress(): void {
    if (!this.relPress) return;
    window.clearTimeout(this.relPress.timer);
    this.relPress = null;
  }

  /** 选中的关联线上方放一个小工具栏（编辑文字、删除；跟节点的浮动工具栏一样的样式），手机上点它删线。其余操作在右键 / 长按菜单里 */
  private positionRelbar(): void {
    const rel = this.activeRel;
    const src = rel && this.doc ? this.relSource(rel) : null;
    const entry = rel ? [...this.relEls.values()].find((r) => this.relOf.get(r.label)?.rel === rel) : undefined;
    // 只在手机 / 平板上出：电脑上有 Delete 键和右键菜单，线上方多一条工具栏反而挡着双击改文字
    const touch = this.el.ownerDocument.body.classList.contains("is-mobile");
    const show = touch && !!rel && !!src && !!entry && this.opts.editable && this.opts.showNodebar?.() !== false && !this.editingRel && !this.selected.size;
    if (!show) {
      this.relbar?.remove();
      this.relbar = null;
      return;
    }
    if (!this.relbar) {
      const bar = createDiv({ cls: "mm-nodebar mm-relbar" });
      bar.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      bar.addEventListener("contextmenu", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
      const tool = (id: string, iconName: string, title: string, run: (src: RelHolder, rel: Relation) => void) => {
        const b = createEl("button");
        b.type = "button";
        b.className = "mm-tool";
        b.dataset.tool = id;
        this.tip(b, title);
        b.append(icon(iconName));
        b.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const r = this.activeRel;
          const s = r && this.relSource(r);
          if (r && s) run(s, r);
        });
        bar.append(b);
      };
      tool("rel-label", "pencil", t("menu.editRelLabel"), (_s, r) => this.editRelLabel(r));
      tool("rel-delete", "trash", t("menu.deleteRel"), (s, r) => this.deleteRel(s, r));
      this.relbar = bar;
      this.el.append(bar);
    }
    const bar = this.relbar;
    bar.classList.remove("is-hidden");
    // 放在线中间那个圆点 / 文字的上方；上面放不下就放下面
    const host = this.el.getBoundingClientRect();
    const a = entry.label.getBoundingClientRect();
    const cx = a.left + a.width / 2 - host.left;
    const bw = bar.offsetWidth;
    const bh = bar.offsetHeight;
    let top = a.top - host.top - bh - 12;
    if (top < 4) top = a.bottom - host.top + 12;
    bar.style.left = `${Math.max(4, Math.min(cx - bw / 2, this.el.clientWidth - bw - 4))}px`;
    bar.style.top = `${top}px`;
    bar.classList.toggle("is-hidden", cx < 0 || cx > this.el.clientWidth || top > this.el.clientHeight);
  }

  private relMenuEntries(src: RelHolder, rel: Relation): MenuEntry[] {
    const dst = this.relTarget(rel);
    const shape = this.relShapeOf(rel);
    const elbowGeo = shape === "elbow" ? this.relGeoOf(src, rel) : null;
    const elbowBent = shape === "elbow" && !!rel.c && (rel.c.x === 0 || rel.c.y === 0) && (!elbowGeo?.elbowAxis || (elbowGeo.elbowAxis === "x" ? rel.c.x !== 0 : rel.c.y !== 0));
    return [
      { title: t("menu.relGoSource"), icon: "locate", run: () => this.jumpToEnd(src) },
      { title: t("menu.relGoTarget"), icon: "locate-fixed", disabled: !dst, why: t("why.relTargetGone"), run: () => dst && this.jumpToEnd(dst) },
      { separator: true },
      { title: t("menu.editRelLabel"), icon: "pencil", run: () => this.editRelLabel(rel) },
      { title: t("menu.reverseRel"), icon: "arrow-left-right", run: () => this.reverseRel(src, rel) },
      {
        title: t("menu.relShape"),
        icon: "waypoints",
        submenu: REL_SHAPES.map((sh) => ({ title: t(`edge.${sh}`), icon: sh === "curve" ? "spline" : sh === "straight" ? "move-up-right" : "corner-down-right", checked: this.relShapeOf(rel) === sh, run: () => this.setRelShape(rel, sh) })),
      },
      {
        title: t("menu.relArrow"),
        icon: "arrow-right",
        submenu: REL_ARROWS.map((a) => ({ title: t(`rel.arrow.${a}`), icon: a === "end" ? "move-right" : a === "both" ? "move-horizontal" : "minus", checked: this.relArrowOf(rel) === a, run: () => this.setRelArrow(rel, a) })),
      },
      {
        title: t("menu.relColor"),
        icon: "palette",
        submenu: [null, ...this.nodeColors()].map((c) => ({
          title: c ? colorLabel(c) : t("canvas.clearColor"),
          icon: c ? "circle" : "circle-off",
          swatch: c ? this.swatchCss(c) : undefined,
          checked: (rel.color ?? null) === c,
          run: () => this.setRelColor(rel, c),
        })),
      },
      {
        title: t("menu.relStroke"),
        icon: "minus",
        submenu: REL_STROKES.map((s) => ({ title: t(`rel.stroke.${s}`), icon: s === "dashed" ? "ellipsis" : "minus", checked: this.relStrokeOf(rel) === s, run: () => this.setRelStroke(rel, s) })),
      },
      // 没拖过弯度或折点就没有可恢复的：不出现
      ...(shape === "curve" && (rel.c || rel.c1 || rel.c2) ? [{ title: t("menu.resetRelCurve"), icon: "spline", run: () => this.resetRelCurve(rel) }] : []),
      ...(elbowBent ? [{ title: t("menu.resetRelElbow"), icon: "corner-down-right", run: () => this.resetRelCurve(rel) }] : []),
      { separator: true },
      { title: t("menu.deleteRel"), icon: "trash", run: () => this.deleteRel(src, rel) },
    ];
  }

  /** 选中节点并把它平滑移到画布中间（关联线的「跳到起点 / 终点」） */
  jumpToNode(node: MindNode): void {
    if (!this.nodeById.has(node.id)) return;
    const origin =
      this.activeRel && this.relOrigin?.rel === this.activeRel && !this.primary
        ? this.relOrigin.spot
        : this.captureJumpSpot();
    this.activateRel(null);
    this.select(node);
    this.centerOn(node, true);
    if (origin && (origin.nodeId !== node.id || this.panAnim !== null)) {
      this.recordJumpOrigin(null, origin);
    }
  }

  /** 跳到关联线的一头：节点是选中它；外框、概要、跨分支概要是选中它并移到画布中间 */
  private jumpToEnd(h: RelHolder): void {
    const e = this.relEndOf(h);
    if (!e) return;
    if (e.kind === "summary") {
      const sm = this.layout?.summaries.find((x) => x.start === e.node && x.label);
      if (!sm?.label) return this.jumpToNode(e.node);
      const origin =
        this.activeRel && this.relOrigin?.rel === this.activeRel && !this.primary
          ? this.relOrigin.spot
          : this.captureJumpSpot();
      this.relOrigin = null;
      this.activateGroup(sm.start, "summary");
      this.centerOn(sm.start, true, false, h);
      this.recordJumpOrigin(null, origin);
      return;
    }
    if (e.kind === "xsummary") {
      const cx = this.layout?.crosses?.find((x) => x.start === e.node);
      if (!cx) return this.jumpToNode(e.node);
      const origin =
        this.activeRel && this.relOrigin?.rel === this.activeRel && !this.primary
          ? this.relOrigin.spot
          : this.captureJumpSpot();
      this.relOrigin = null;
      this.activateCross(cx.start);
      this.centerOn(cx.start, true, false, h);
      this.recordJumpOrigin(null, origin);
      return;
    }
    const b = e.kind === "node" ? undefined : this.layout?.boxes.find((x) => (e.kind === "frame" ? x.frame === e.node.frame?.id : !x.frame && x.start === e.node));
    if (!b) return this.jumpToNode(e.node);
    const origin =
      this.activeRel && this.relOrigin?.rel === this.activeRel && !this.primary
        ? this.relOrigin.spot
        : this.captureJumpSpot();
    this.relOrigin = null;
    this.activateGroup(b.start, "box");
    this.centerOn(b.start, true, false, h);
    this.recordJumpOrigin(null, origin);
  }

  /** 原地改线上的文字；Enter、Esc 完成，清空就是没有文字（线还在） */
  editRelLabel(rel: Relation, point?: EditCaretPoint): void {
    if (!this.opts.editable) return;
    if (this.editingRel === rel) return;
    if (this.editing) this.commitEdit();
    this.commitActiveInPlace();
    const key = [...this.relEls].find(([, r]) => this.relOf.get(r.label)?.rel === rel)?.[0];
    const label = key ? this.relEls.get(key)?.label : null;
    if (!label) return;
    const before = rel.label;
    const initial = resolveInitialEditCaret({
      mode: this.editCaret(),
      point: before ? point : undefined,
    });
    const beforeOrigin = initial.kind === "point" ? measureTextOrigin(label) : null;
    this.activateRel(rel);
    this.editingRel = rel;
    this.drawRels();
    label.classList.remove("is-empty");
    label.classList.add("is-editing");
    delete label.dataset.raw;
    // 和概要一样能上格式（GitHub #83）：加粗、颜色、荧光笔这些写成行内 Markdown / HTML，存进标记时双引号换成单引号
    const ed = this.editInPlace(label, {
      text: summaryFromMarker(before),
      initialCaret: initial,
      beforeOrigin,
      // Shift+Enter 换行（和概要一样存成 <br>），回车提交
      multiline: true,
      format: true,
      done: (commit, text) => {
        label.classList.remove("is-editing");
        this.editingRel = null;
        this.summaryEditing = null;
        this.updateFormatBar();
        rel.label = commit ? summaryToMarker(text) : before;
        this.drawRels();
        if (rel.label !== before) this.notify();
        this.refocus();
      },
    });
    // 格式栏借用概要那一套（取色器让编辑框失焦提交后，在提交后的文字上同一段上色）：text 读写的是这条线的文字
    const proxy = {
      get text() {
        return rel.label;
      },
      set text(v: string) {
        rel.label = v;
      },
    };
    this.summaryEditing = { ed, g: () => (this.relSource(rel) ? proxy : undefined) };
    // 初始全选时选区在创建编辑框时就给好了，不会触发 onSelect，格式栏要自己叫一次
    if (before) {
      const win = this.el.ownerDocument.defaultView ?? window;
      win.requestAnimationFrame(() => {
        if (this.editingRel === rel && this.summaryEditing?.ed === ed) this.updateFormatBar();
      });
    }
  }

  /** 反过来：线挪到原来的终点上，指回原来的起点 */
  reverseRel(src: RelHolder, rel: Relation): void {
    const dst = this.relTarget(rel);
    if (!this.opts.editable || !dst || !src.rels) return;
    this.relAnchor(src);
    src.rels = src.rels.filter((r) => r !== rel);
    if (!src.rels.length) src.rels = undefined;
    // 反过来时两个控制点对调（各自还跟着原来的节点）
    const back: Relation = { to: src.anchor!, label: rel.label, c: rel.c, c1: rel.c2, c2: rel.c1, shape: rel.shape, arrow: rel.arrow, stroke: rel.stroke, color: rel.color };
    (dst.rels ??= []).push(back);
    this.pruneRels();
    this.activeRel = back;
    this.render();
    this.notify();
  }

  setRelColor(rel: Relation, color: string | null): void {
    if (!this.opts.editable || (rel.color ?? null) === color) return;
    rel.color = color ?? undefined;
    this.drawRels();
    this.notify();
  }

  resetRelCurve(rel: Relation): void {
    if (!this.opts.editable || (!rel.c && !rel.c1 && !rel.c2)) return;
    rel.c = undefined;
    rel.c1 = undefined;
    rel.c2 = undefined;
    this.render();
    this.notify();
  }

  deleteRel(src: RelHolder, rel: Relation): void {
    if (!this.opts.editable || !src.rels) return;
    src.rels = src.rels.filter((r) => r !== rel);
    if (!src.rels.length) src.rels = undefined;
    if (this.activeRel === rel) this.activeRel = null;
    this.pruneRels();
    this.render();
    this.notify();
  }

  /** 图里用过的标识：id= 和 rel=、summary-to= 里出现过的，包括隐藏的节点和外框上的 */
  private usedRelIds(): Set<string> {
    const used = new Set<string>();
    if (this.doc) eachRelEnd(this.doc.root, (h, end) => {
      if (h.anchor) used.add(h.anchor);
      for (const r of h.rels ?? []) used.add(r.to);
      if (end.kind === "node" && end.node.xsummary) used.add(end.node.xsummary.to);
    });
    return used;
  }

  /** 一个还没用过的标识（r1、r2……；外框是 _box1，自由主题外框是 _frame1） */
  private newRelId(prefix = "r", used = this.usedRelIds()): string {
    let i = 1;
    while (used.has(`${prefix}${i}`)) i++;
    return `${prefix}${i}`;
  }

  private relPrefix(kind: RelEndKind | undefined): string {
    if (kind === "box") return "_box";
    if (kind === "frame") return "_frame";
    if (kind === "summary") return "_sum";
    if (kind === "xsummary") return "_xsum";
    return "r";
  }

  /** 关联线这一头的标识，没有就起一个 */
  private relAnchor(h: RelHolder): string {
    if (h.anchor) return h.anchor;
    return (h.anchor = this.newRelId(this.relPrefix(this.relEndOf(h)?.kind)));
  }

  private isAnchorTargeted(id: string): boolean {
    let hit = false;
    if (this.doc) eachRelEnd(this.doc.root, (h, end) => {
      if (h.rels?.some((r) => r.to === id)) hit = true;
      if (end.kind === "node" && end.node.xsummary?.to === id) hit = true;
    });
    return hit;
  }

  private retargetAnchor(fromId: string, toId: string): void {
    if (!this.doc || fromId === toId) return;
    eachRelEnd(this.doc.root, (h) => {
      for (const r of h.rels ?? []) if (r.to === fromId) r.to = toId;
    });
  }

  /** 当前选中的对象作为关联线起点（工具栏 rel 按钮、命令 add-relationship） */
  private activeRelStart(): RelEnd | null {
    if (this.primary) return { kind: "node", node: this.primary };
    if (this.activeX?.xsummary) return { kind: "xsummary", node: this.activeX };
    if (this.activeGroup) {
      if (this.activeKind === "summary" && this.activeGroup.summary && !this.activeGroup.summary.topic) {
        return { kind: "summary", node: this.activeGroup };
      }
      if (this.activeKind === "box" && this.hasBox(this.activeGroup)) return this.boxEnd(this.activeGroup);
    }
    return null;
  }

  /**
   * 删掉节点或线以后收拾：指向已经不存在的节点、外框、概要的线去掉，没有线指过来的 id= 也去掉。
   * 隐藏的节点也算（它们的 id 和线还在笔记里）。有线出发的非节点端点标识留着，写回时靠它分清线是谁的
   */
  private pruneRels(): void {
    if (this.doc) pruneDocRels(this.doc.root);
  }

  /** 上次存的时候连着关联线的外框（它们的标识） */
  private boxAnchors = new Set<string>();

  private boxAnchorIds(): Set<string> {
    const out = new Set<string>();
    if (this.doc) eachRelEnd(this.doc.root, (h, end) => {
      if (end.kind !== "node" && h.anchor) out.add(h.anchor);
    });
    return out;
  }

  /** 连着线的外框 / 概要没了（去掉、成员都删了、自由主题都挂回树里……）：线和另一头没用的标识一起收拾掉 */
  private pruneLostBoxes(): void {
    const now = this.boxAnchorIds();
    const lost = [...this.boxAnchors].some((id) => !now.has(id));
    if (lost) this.pruneRels();
    this.boxAnchors = lost ? this.boxAnchorIds() : now;
  }

  /** 粘贴进来的节点：id= 和图里已有的撞了就换一个，粘贴的这批内部的线跟着换 */
  private remapPastedAnchors(nodes: MindNode[]): void {
    if (!this.doc) return;
    // 粘进来都挂在树上，自由主题的外框带不过来（attachSubtree 会去掉）：先去掉，免得线指着它
    for (const n of nodes) n.frame = undefined;
    const used = this.usedRelIds();
    const each = (fn: (h: RelHolder, end: RelEnd) => void) => {
      for (const root of nodes) eachRelEnd(root, fn);
    };
    const map = new Map<string, string>();
    // 跨级概要只在粘贴的这批里面成对时才留：先按节点标识清掉不完整的跨分支概要，再收集存活的端点标识
    const inBatchNodes = new Set<string>();
    each((h, end) => {
      if (end.kind === "node" && h.anchor) inBatchNodes.add(h.anchor);
    });
    each((_, end) => {
      if (end.kind === "node" && end.node.xsummary && !inBatchNodes.has(end.node.xsummary.to)) end.node.xsummary = undefined;
    });
    const inBatch = new Set<string>();
    const targets = new Set<string>();
    each((h) => {
      if (h.anchor) inBatch.add(h.anchor);
      for (const r of h.rels ?? []) targets.add(r.to);
    });
    each((h, end) => {
      // 复制过来的非节点端点没有线连着：不留没用的标识
      if (end.kind !== "node" && h.anchor && !h.rels && !targets.has(h.anchor)) h.anchor = undefined;
    });
    const reserved = new Set([...used, ...inBatch]);
    each((h, end) => {
      if (!h.anchor || !used.has(h.anchor)) return;
      const id = this.newRelId(this.relPrefix(end.kind), reserved);
      reserved.add(id);
      map.set(h.anchor, id);
      h.anchor = id;
    });
    const nonNodeRe = (id: string) =>
      BOX_ANCHOR_RE.test(id) || FRAME_ANCHOR_RE.test(id) || SUMMARY_ANCHOR_RE.test(id) || XSUMMARY_ANCHOR_RE.test(id);
    each((h, end) => {
      if (h.rels) {
        for (const r of h.rels) r.to = map.get(r.to) ?? r.to;
        // 指着非节点端点、而那个端点这张图里没有（从别的笔记复制来的）：线去掉
        h.rels = h.rels.filter((r) => !nonNodeRe(r.to) || reserved.has(r.to));
        if (!h.rels.length) h.rels = undefined;
      }
      const x = end.kind === "node" ? end.node.xsummary : undefined;
      if (x) x.to = map.get(x.to) ?? x.to;
    });
  }

  /**
   * 开始连线：先点起点（给了就直接从它开始），再点终点；两头可以是节点，也可以是外框（点它的边或标题）；中间点一下空白处，线就从那儿弯过去（爱发电反馈），
   * 再点一次空白处换个地方弯。按 Esc、点提示条上的 ×、按右键取消
   */
  startRel(start: MindNode | RelEnd | null = null): void {
    const first: RelEnd | null = start && ("kind" in start && "node" in start ? start : { kind: "node", node: start });
    if (!this.opts.editable || !this.layout || (first && !this.relEndRects(this.layout, first).length)) return;
    if (first?.kind === "node" && this.isFileRoot(first.node)) return this.fileRootNotice();
    this.cancelRel();
    this.relFrom = first;
    let mid: { x: number; y: number } | null = null;
    const path = createSvg("path");
    path.setAttribute("class", "mm-rel-draft");
    const dot = createSvg("circle");
    dot.setAttribute("class", "mm-rel-draft-mid");
    dot.setAttribute("r", "4");
    this.relLayer.append(path);
    const hint = this.el.createDiv({ cls: "mm-rel-hint" });
    const text = hint.createSpan();
    const close = hint.createEl("button", { cls: "mm-rel-hint-close", attr: { type: "button", "aria-label": t("canvas.relCancel") } });
    close.append(icon("close"));
    close.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.cancelRel();
      this.el.focus({ preventScroll: true });
    });
    hint.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    const sync = () => text.setText(t(!this.relFrom ? "canvas.relPickStart" : mid ? "canvas.relPickEnd" : "canvas.relHint"));
    sync();
    this.el.classList.add("is-connecting");
    const toCanvas = (ev: PointerEvent) => {
      const r = this.el.getBoundingClientRect();
      return { x: (ev.clientX - r.left - this.tx) / this.k, y: (ev.clientY - r.top - this.ty) / this.k };
    };
    /** 指着的节点、概要框或外框。外框只认标题和边上（手指放宽些）：框里的空白照常用来定弧度 */
    const endAt = (ev: PointerEvent): RelEnd | null => {
      const target = ev.target as HTMLElement;
      const nodeEl = target.closest?.<HTMLElement>(".gg-mm-node");
      if (nodeEl && this.el.contains(nodeEl)) {
        const node = this.nodeFromEl(nodeEl);
        return node && { kind: "node", node };
      }
      const sumEl = target.closest?.<HTMLElement>(".mm-summary");
      if (sumEl && this.el.contains(sumEl)) {
        const start = this.summaryStart.get(sumEl);
        if (start) {
          const kind: RelEndKind = sumEl.classList.contains("is-cross") ? "xsummary" : "summary";
          const end: RelEnd = { kind, node: start };
          if (endHolder(end)) return end;
        }
      }
      const titleEl = target.closest?.<HTMLElement>(".mm-box-title");
      const titled = titleEl && this.boxTitleStart.get(titleEl);
      return titled ? this.boxEnd(titled) : this.boxEdgeAt(toCanvas(ev), (ev.pointerType === "touch" ? 18 : 8) / this.k);
    };
    const same = (a: RelEnd | null, b: RelEnd | null) => !!a && !!b && endHolder(a) === endHolder(b);
    /** 预览：到鼠标的位置；移到节点、外框上就按连到它来画，和连好以后一样 */
    const draw = (p: { x: number; y: number }, over: RelEnd | null) => {
      const layout = this.layout;
      const from = this.relFrom;
      if (!layout || !from) return;
      const at = { x: p.x, y: p.y, w: 0, h: 0 };
      const snap = over && !same(over, from) && !this.relInside(from, over) ? this.relRects(layout, from, over) : null;
      // 外框拆成左右两块时，从离鼠标近的那块出来
      const near = (q: Bounds) => Math.hypot(Math.max(0, q.x - p.x, p.x - q.x - q.w), Math.max(0, q.y - p.y, p.y - q.y - q.h));
      const own = this.relEndRects(layout, from).sort((m, n) => near(m.r) - near(n.r))[0];
      const r = snap ?? (own && { a: own.r, b: at, ends: { a: own.box, b: false } });
      if (!r) return;
      const geo = relGeometry(r.a, r.b, mid ? relOffset(r.a, r.b, mid, r.ends) : undefined, undefined, mid ? "curve" : (this.opts.relShape?.() ?? "curve"), "end", r.ends);
      path.setAttribute("d", geo.d);
    };
    const onMove = (ev: PointerEvent) => {
      const over = endAt(ev);
      this.markRelTarget(over && !same(over, this.relFrom) && !(this.relFrom && this.relInside(this.relFrom, over)) ? over : null);
      draw(toCanvas(ev), over);
    };
    const onDown = (ev: PointerEvent) => {
      const target = ev.target as HTMLElement;
      // 工具栏、缩略图、提示条照常能点（缩放、适应画布）；中键照常平移
      if (ev.button === 1 || target.closest?.(".gg-mm-toolbar, .mm-minimap, .mm-rel-hint")) return;
      ev.stopPropagation();
      ev.preventDefault();
      if (!ev.isPrimary) return;
      if (ev.button === 2) {
        // 取消连线的这一下右键不再弹菜单
        this.suppressMenuUntil = performance.now() + 400;
        this.cancelRel();
        return;
      }
      const hit = endAt(ev);
      const from = this.relFrom;
      if (hit?.kind === "node" && this.isFileRoot(hit.node)) return this.fileRootNotice();
      // 点在外框标题上：随后的 click 不再当成「选中框里的节点」
      if (hit && hit.kind !== "node") this.relPicked = performance.now();
      if (!from) {
        if (!hit || !this.layout || !this.relEndRects(this.layout, hit).length) return;
        this.relFrom = hit;
        this.markRelTarget(null);
        sync();
      } else if (hit) {
        if (same(hit, from)) return;
        if (this.relInside(from, hit)) return this.opts.host?.notice?.(t("why.relInside"));
        const at = mid;
        this.cancelRel();
        this.addRel(endHolder(from)!, endHolder(hit)!, at ?? undefined);
      } else {
        mid = toCanvas(ev);
        dot.setAttribute("cx", String(round2(mid.x)));
        dot.setAttribute("cy", String(round2(mid.y)));
        this.relLayer.append(dot);
        draw(mid, null);
        sync();
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.stopPropagation();
      ev.preventDefault();
      this.cancelRel();
    };
    this.el.addEventListener("pointermove", onMove);
    this.el.addEventListener("pointerdown", onDown, true);
    this.el.addEventListener("keydown", onKey, true);
    this.relDraft = {
      path,
      dot,
      hint,
      off: () => {
        this.el.removeEventListener("pointermove", onMove);
        this.el.removeEventListener("pointerdown", onDown, true);
        this.el.removeEventListener("keydown", onKey, true);
      },
    };
    this.syncRangeHandles();
    this.el.focus({ preventScroll: true });
  }

  /** 连线时点中外框标题 / 概要框的时刻 */
  private relPicked = 0;

  /** 离 p（画布坐标）不超过 tol 的外框边，几个都够得着取最近的 */
  private boxEdgeAt(p: { x: number; y: number }, tol: number): RelEnd | null {
    let best: RelEnd | null = null;
    let bestD = tol;
    for (const b of this.layout?.boxes ?? []) {
      const dx = Math.max(b.x - p.x, p.x - b.x - b.w);
      const dy = Math.max(b.y - p.y, p.y - b.y - b.h);
      const d = dx > 0 || dy > 0 ? Math.hypot(Math.max(0, dx), Math.max(0, dy)) : -Math.max(dx, dy);
      if (d > bestD || (best && d === bestD)) continue;
      bestD = d;
      best = { kind: b.frame ? "frame" : "box", node: b.start };
    }
    return best;
  }

  /** 一头是外框、另一头在这个外框里面：不给连（线只能画在框里，没有意义）；概要画在括号外侧不算在里面 */
  private relInside(a: RelEnd, b: RelEnd): boolean {
    const holds = (box: RelEnd, e: RelEnd) => {
      if (box.kind !== "box" && box.kind !== "frame") return false;
      if (e.kind === "xsummary") return false;
      const sibs = box.node.parent?.children ?? [box.node];
      const i = sibs.indexOf(box.node);
      const members = box.kind === "frame" ? this.frameShown(box.node.frame?.id ?? "") : sibs.slice(i, i + Math.max(1, box.node.box?.span ?? 1));
      return members.some((m) => (m === e.node && e.kind !== "summary" && endHolder(box) !== endHolder(e)) || isAncestor(m, e.node));
    };
    // 同一个起始节点上的两种外框不会同时画出来，节点和它自己的外框算在里面
    return holds(a, b) || holds(b, a);
  }

  /** 连线时鼠标指着的外框 / 概要：亮起来，和节点的悬停一样 */
  private markRelTarget(e: RelEnd | null): void {
    const box = e && (e.kind === "box" || e.kind === "frame") ? e : null;
    const start = box && this.layout?.boxes.find((b) => (box.kind === "frame" ? b.frame === box.node.frame?.id : !b.frame && b.start === box.node))?.start.id;
    for (const rect of this.boxRects)
      rect.classList.toggle("is-rel-target", !!start && rect.style.display !== "none" && rect.dataset.start === start && rect.classList.contains("is-frame") === (box.kind === "frame"));
    const sumId = e?.kind === "summary" ? e.node.id : null;
    for (const [id, el] of this.summaryLabels) el.classList.toggle("is-rel-target", !!sumId && el.style.display !== "none" && id === sumId);
    const xsumId = e?.kind === "xsummary" ? e.node.id : null;
    for (const [id, el] of this.xsumLabels) el.classList.toggle("is-rel-target", !!xsumId && el.style.display !== "none" && id === xsumId);
    this.el.classList.toggle("is-rel-over", !!start || !!sumId || !!xsumId);
  }

  private cancelRel(): void {
    this.relFrom = null;
    this.markRelTarget(null);
    if (!this.relDraft) return;
    this.relDraft.off();
    this.relDraft.path.remove();
    this.relDraft.dot.remove();
    this.relDraft.hint.remove();
    this.relDraft = null;
    this.el.classList.remove("is-connecting");
    this.syncRangeHandles();
  }

  /** mid：连线时点过的位置（画布坐标），线的弧顶正好经过它；默认画直线、折线时，点过位置的这条画成曲线 */
  addRel(from: RelHolder, to: RelHolder, mid?: { x: number; y: number }): void {
    if (!this.opts.editable || from === to) return;
    const a = this.relEndOf(from);
    const b = this.relEndOf(to);
    if (!a || !b) return;
    if ((a.kind === "node" && this.isFileRoot(a.node)) || (b.kind === "node" && this.isFileRoot(b.node))) return this.fileRootNotice();
    const rel: Relation = { to: this.relAnchor(to), label: "" };
    // 外框 / 概要做起点也要有标识：写回时靠它和起始节点自己的线分开
    if (a.kind !== "node") this.relAnchor(from);
    const r = this.layout && this.relRects(this.layout, a, b);
    if (mid && r) {
      const c = relOffset(r.a, r.b, mid, r.ends);
      rel.c = { x: Math.round(c.x), y: Math.round(c.y) };
      if (this.relShapeOf(rel) !== "curve") rel.shape = "curve";
    }
    (from.rels ??= []).push(rel);
    this.select(null, "replace");
    this.activeGroup = null;
    this.activeX = null;
    this.activeRel = rel;
    this.render();
    this.notify();
  }

  /** 框图的大框。排版结果里父节点在前，照着画就是外层在下。大图只画碰到已建范围的：标题不在屏幕里、框还看得见时也有 */
  private drawPanels(): void {
    const cover = this.virtual ? this.covered : null;
    const show: [Placed, VRect][] = [];
    // 有大框的节点一次排版只挑一遍
    if (this.panelFrames?.layout !== this.layout) {
      const list: [Placed, VRect][] = [];
      for (const p of this.layout!.placed.values()) {
        const f = panelFrame(p);
        if (f) list.push([p, f]);
      }
      this.panelFrames = { layout: this.layout!, list };
    }
    for (const it of this.panelFrames.list) if (!cover || edgeInRect(it[1], it[1], cover)) show.push(it);
    const ids = new Set(show.map(([p]) => p.node.id));
    for (const [id, rect] of this.panelRects) {
      if (ids.has(id)) continue;
      rect.remove();
      this.panelRects.delete(id);
    }
    // 按节点复用，没变的一个属性都不写、DOM 也不读（上千个框，平移时每一帧都要过一遍）。
    // 从后往前走，新的插到它后面那个的前面，外层就还是画在下面；重新排过版时顺序可能变，逐个对一遍
    const reorder = this.panelsDrawn !== this.layout;
    this.panelsDrawn = this.layout;
    const plain = !this.presentOn && !this.drag?.ghost;
    let after: SVGRectElement | null = null;
    for (let i = show.length - 1; i >= 0; i--) {
      const [p, f] = show[i];
      let rect = this.panelRects.get(p.node.id);
      const fresh = !rect;
      if (!rect) {
        rect = createSvg("rect");
        rect.setAttribute("class", "mm-panel");
        rect.setAttribute("rx", "10");
        rect.dataset.node = p.node.id;
        this.partOwner.set(rect, p.node.id);
        this.panelRects.set(p.node.id, rect);
      }
      if (fresh || (reorder && rect.nextElementSibling !== after)) this.panelLayer.insertBefore(rect, after);
      after = rect;
      const color = this.panelColor(p.node);
      const was = this.panelSigs.get(rect);
      const same = was?.f === f && was.color === color;
      if (same && plain && was.plain) continue;
      this.panelSigs.set(rect, { f, color, plain });
      if (!same) {
        const attrs: Record<string, string> = { x: String(round2(f.x)), y: String(round2(f.y)), width: String(round2(f.w)), height: String(round2(f.h)) };
        for (const [k, v] of Object.entries(attrs)) if (rect.getAttribute(k) !== v) rect.setAttribute(k, v);
        if (rect.style.getPropertyValue("--mm-panel-color") !== color) rect.style.setProperty("--mm-panel-color", color);
        rect.classList.toggle("has-tint", !!color);
      }
      rect.classList.toggle("is-present-on", !this.presentOn || this.presentOn(p.node.id));
      rect.classList.toggle("is-dragging", !!this.drag?.ghost && this.drag.subtree.has(p.node));
    }
  }

  /** 大框边线的颜色：自己设的 → 层级着色 → 分支色；都没有就是中性的浅灰（空串） */
  private panelColor(node: MindNode): string {
    if (node.color && node.color !== NO_FILL) return (COLOR_NAMES as readonly string[]).includes(node.color) ? `var(--mm-c-${node.color})` : node.color;
    const level = nodeDecor.levelTarget?.() === "text" ? null : (nodeDecor.levelColor?.(node.depth) ?? null);
    if (level) return level;
    const branch = this.branchById.get(node.id);
    return branch === undefined ? "" : `var(--mm-branch-${branch})`;
  }

  /** 框图卡片标题条的颜色：自己设的原样用，层级色、分支色调淡；都没有就是主题的主色调淡。own 传 false 时不看自己设的 */
  private cardColor(node: MindNode, own = true): string {
    if (own && node.color) return node.color === NO_FILL ? "transparent" : this.panelColor(node);
    const level = nodeDecor.levelTarget?.() === "text" ? null : (nodeDecor.levelColor?.(node.depth) ?? null);
    if (level) return `color-mix(in srgb, ${level} 30%, var(--mm-card-base))`;
    const branch = this.branchById.get(node.id);
    return branch === undefined ? "var(--mm-card-tint)" : `color-mix(in srgb, var(--mm-branch-${branch}) 45%, var(--mm-card-base))`;
  }

  /** 卡片和它下面的备注用同一个颜色（备注只用来画边线） */
  private setCardColor(el: HTMLElement, node: MindNode): void {
    const color = this.cardColor(node);
    if (el.style.getPropertyValue("--mm-card-bg") !== color) el.style.setProperty("--mm-card-bg", color);
    el.classList.toggle("is-card-nofill", node.color === NO_FILL);
  }

  /** 外框的 rect 和标题；layout.boxes 是由内向外，倒过来画让里层压在外层上面 */
  private drawBoxes(): void {
    const boxes = [...this.layout!.boxes].reverse();
    const titled = new Set<string>();
    this.frameRects.clear();
    boxes.forEach((b, i) => {
      let rect = this.boxRects[i];
      if (!rect) {
        rect = createSvg("rect");
        rect.setAttribute("class", "mm-box");
        rect.setAttribute("rx", "10");
        this.boxLayer.append(rect);
        this.boxRects.push(rect);
      }
      const attrs: Record<string, string> = { x: String(round2(b.x)), y: String(round2(b.y)), width: String(round2(b.w)), height: String(round2(b.h)) };
      for (const [k, v] of Object.entries(attrs)) if (rect.getAttribute(k) !== v) rect.setAttribute(k, v);
      const branch = this.branchById.get(b.start.id);
      const color = branch !== undefined ? `var(--mm-branch-${branch})` : "";
      if (rect.style.getPropertyValue("--mm-box-color") !== color) rect.style.setProperty("--mm-box-color", color);
      if (rect.style.display) rect.setCssStyles({ display: "" });
      if (rect.dataset.start !== b.start.id) rect.dataset.start = b.start.id;
      rect.classList.toggle("is-frame", !!b.frame);
      // 自由主题外框不归哪个成员：拖着成员时不整块跟着平移，按成员的新位置重画（moveFrames）
      this.partOwner.set(rect, b.frame ? `frame:${b.frame}` : b.start.id);
      if (b.frame) this.frameRects.set(b.frame, rect);

      // 思维导图结构里一组兄弟可能被左右拆开，标题只挂第一段
      const title = this.boxTitleOf(b.start);
      const key = this.boxKey(b.start);
      if (!title || titled.has(key)) return;
      titled.add(key);
      let el = this.boxTitles.get(key);
      if (!el) {
        el = this.createBoxTitle();
        this.boxTitles.set(key, el);
      }
      this.boxTitleStart.set(el, b.start);
      if (this.editingBox !== b.start && el.textContent !== title) el.textContent = title;
      el.style.left = `${round2(b.x + BOX_PAD)}px`;
      el.style.top = `${round2(b.y + 4)}px`;
      el.style.maxWidth = `${round2(Math.max(40, b.w - 2 * BOX_PAD))}px`;
      if (el.style.getPropertyValue("--mm-box-color") !== color) el.style.setProperty("--mm-box-color", color);
    });
    for (let i = boxes.length; i < this.boxRects.length; i++) {
      if (!this.boxRects[i].style.display) this.boxRects[i].setCssStyles({ display: "none" });
    }
    for (const [id, el] of this.boxTitles) {
      if (titled.has(id)) continue;
      el.remove();
      this.boxTitles.delete(id);
    }
  }

  private createBoxTitle(): HTMLElement {
    const el = createDiv();
    el.className = "mm-box-title";
    el.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (performance.now() - this.relPicked < 500) return;
      const start = this.boxTitleStart.get(el);
      if (start && this.editingBox !== start) this.selectBoxMembers(start);
    });
    el.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      const start = this.boxTitleStart.get(el);
      if (start && this.opts.editable && this.editingBox !== start) this.editBoxTitle(start);
    });
    el.addEventListener("contextmenu", (ev) => {
      if (this.nativeTextMenu(ev)) return ev.stopPropagation();
      ev.preventDefault();
      ev.stopPropagation();
      const start = this.boxTitleStart.get(el);
      if (!start || this.editingBox === start) return;
      this.showContextMenu(this.opts.editable ? this.boxMenuEntries(start) : [], ev);
    });
    this.nodesEl.append(el);
    return el;
  }

  /**
   * 指针下最里层的外框（起始节点）。外框画在不接收鼠标的连线层里，标题以外的地方
   * 只能按坐标判断；layout.boxes 由内向外，第一个命中的就是最里层
   */
  private boxAt(clientX: number, clientY: number): MindNode | null {
    if (!this.layout) return null;
    const p = this.toWorld(clientX, clientY);
    const hit = this.layout.boxes.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    return hit?.start ?? null;
  }

  /** node 所在外框的起始节点；自由主题是它所在外框（frame）显示着的第一个成员 */
  private boxOf(node: MindNode): MindNode | null {
    if (!node.parent) return null;
    if (this.isFloating(node)) return node.frame ? (this.frameShown(node.frame.id)[0] ?? null) : null;
    return boxGroups(this.groupSiblings(node.parent)).get(node.id) ?? null;
  }

  // ---------- 多个自由主题的外框（frame） ----------

  /** 外框的 rect（frame id →），拖着成员时就地改它 */
  private frameRects = new Map<string, SVGRectElement>();

  /** start 是不是自由主题外框的起始节点（自由主题身上的 box 标记不生效，只看 frame） */
  private frameIdOf(start: MindNode): string | null {
    return start.frame && this.isFloating(start) ? start.frame.id : null;
  }

  /** 外框显示着的成员（按笔记里的顺序） */
  private frameShown(id: string): MindNode[] {
    const floating = this.layout?.floating;
    return this.doc && floating ? frameMembers(this.doc.root, id).filter((m) => floating.has(m)) : [];
  }

  /** 外框标题元素的键：普通外框用起始节点 id，自由主题外框用 frame id（起始节点会随增删换人） */
  private boxKey(start: MindNode): string {
    const f = this.frameIdOf(start);
    return f ? `frame:${f}` : start.id;
  }

  private boxTitleOf(start: MindNode): string {
    return this.frameIdOf(start) ? (start.frame?.title ?? "") : (start.box?.title ?? "");
  }

  private hasBox(start: MindNode): boolean {
    return !!this.frameIdOf(start) || !!start.box;
  }

  private setBoxTitle(start: MindNode, title: string): void {
    const f = this.frameIdOf(start);
    if (f && this.doc) setFrameTitle(this.doc.root, f, title);
    else if (start.box) start.box.title = title;
  }

  /** 去掉外框，不重画（成员不动） */
  private unBox(start: MindNode): void {
    const f = this.frameIdOf(start);
    if (f && this.doc) removeFrame(this.doc.root, f);
    else start.box = undefined;
  }

  /** 外框现在画在哪：拖着的分支里的跟着平移，自由主题外框按成员的新位置伸缩 */
  private liveBox(layout: LayoutResult, b: PlacedBox): Bounds {
    const live = this.drag?.live;
    if (!live) return b;
    const dx = live.d.x - live.drawn.x;
    const dy = live.d.y - live.drawn.y;
    if (!b.frame) return this.drag!.subtree.has(b.start) ? { ...b, x: b.x + dx, y: b.y + dy } : b;
    const list = b.members.map((m) => {
      const r = layout.floatBounds!.get(m.id)!;
      return live.start.has(m) ? { ...r, x: r.x + dx, y: r.y + dy } : r;
    });
    return frameBounds(list, !!b.start.frame?.title);
  }

  /** 拖着自由主题时：外框按成员现在的位置重画（成员的平移 = 拖动的位移减去已经画进排版的那部分） */
  private moveFrames(): void {
    const layout = this.layout;
    const live = this.drag?.live;
    if (!layout?.floatBounds || !live) return;
    for (const b of layout.boxes) {
      if (!b.frame) continue;
      const rect = this.frameRects.get(b.frame);
      if (!rect) continue;
      const f = this.liveBox(layout, b);
      rect.setAttribute("x", String(round2(f.x)));
      rect.setAttribute("y", String(round2(f.y)));
      rect.setAttribute("width", String(round2(f.w)));
      rect.setAttribute("height", String(round2(f.h)));
      const el = this.boxTitles.get(`frame:${b.frame}`);
      if (el) {
        el.style.left = `${round2(f.x + BOX_PAD)}px`;
        el.style.top = `${round2(f.y + 4)}px`;
        el.style.maxWidth = `${round2(Math.max(40, f.w - 2 * BOX_PAD))}px`;
      }
    }
  }

  /** 算外框 / 概要分组用的兄弟列表：和布局一致，中心主题下的自由主题不算在内 */
  private groupSiblings(parent: MindNode): MindNode[] {
    const floating = this.layout?.floating;
    return floating?.size && !parent.parent ? parent.children.filter((c) => !floating.has(c)) : parent.children;
  }

  private boxMembers(start: MindNode): MindNode[] {
    const f = this.frameIdOf(start);
    if (f) return this.frameShown(f);
    const siblings = start.parent?.children ?? [start];
    const i = siblings.indexOf(start);
    return siblings.slice(i, i + Math.max(1, start.box?.span ?? 1));
  }

  private selectBoxMembers(start: MindNode): void {
    const members = this.boxMembers(start);
    this.select(members[0]);
    for (const m of members.slice(1)) this.select(m, "add");
    this.positionNodebar();
  }

  /** member：右键的是外框里的哪个节点（自由主题外框给「移出外框」用） */
  private boxMenuEntries(start: MindNode, member?: MindNode): MenuEntry[] {
    const frame = this.frameIdOf(start);
    // 自由主题外框没有前后之分，不给多括 / 少括：选中别的自由主题「加进外框」，右键成员「移出外框」
    const joining = frame ? this.selectedFloats().filter((n) => n.frame?.id !== frame) : [];
    const frameEntries: MenuEntry[] = frame
      ? [
          ...(joining.length ? [{ title: t("menu.joinFrame"), icon: "square-plus", run: () => this.joinFrame(joining, start) }] : []),
          ...(member && member.frame?.id === frame && this.isFloating(member)
            ? [{ title: t("menu.leaveFrame"), icon: "square-minus", disabled: this.frameShown(frame).length < 2, why: t("why.frameOne"), run: () => this.leaveFrame(member) }]
            : []),
        ]
      : this.rangeMenuEntries(start, "box");
    return [
      { title: this.boxTitleOf(start) ? t("menu.editBoxTitle") : t("menu.addBoxTitle"), icon: "type", run: () => this.editBoxTitle(start) },
      ...frameEntries,
      { title: t("menu.addRel"), icon: "spline", run: () => this.startRel(this.boxEnd(start)) },
      { title: t("menu.removeBox"), icon: "square-dashed", run: () => this.removeBox(start) },
    ];
  }

  /** 选中的自由主题（按笔记里的顺序） */
  private selectedFloats(): MindNode[] {
    const root = this.doc?.root;
    return root ? root.children.filter((c) => this.selected.has(c) && this.isFloating(c)) : [];
  }

  /** 这几个自由主题加进 start 所在的外框（原来在别的外框里的挪过来） */
  private joinFrame(floats: MindNode[], start: MindNode): void {
    if (!this.opts.editable || !start.frame) return;
    for (const f of floats) f.frame = start.frame;
    this.render();
    this.notify();
  }

  /** 自由主题移出它所在的外框（外框只剩它一个时不给移：那就是去掉外框） */
  private leaveFrame(node: MindNode): void {
    if (!this.opts.editable || !node.frame || this.frameShown(node.frame.id).length < 2) return;
    node.frame = undefined;
    this.render();
    this.notify();
  }

  /** 外框 / 概要菜单里的「范围多括一个 / 少括一个」：都从末尾那一端改，拖两端的手柄可以随意改 */
  private rangeMenuEntries(start: MindNode, kind: GroupKind): MenuEntry[] {
    const [from, to] = groupRange(start, kind);
    const { hi } = groupLimits(start, kind, (a, b) => this.sideGroupOf(a) === this.sideGroupOf(b));
    return [
      { title: t("menu.extendRange"), icon: "unfold-vertical", disabled: to >= hi, why: t(kind === "summary" ? "why.rangeAtEndSummary" : "why.rangeAtEnd"), run: () => this.resizeGroup(start, kind, from, to + 1) },
      { title: t("menu.shrinkRange"), icon: "fold-vertical", disabled: to <= from, why: t("why.rangeOne"), run: () => this.resizeGroup(start, kind, from, to - 1) },
    ];
  }

  private resizeGroup(start: MindNode, kind: GroupKind, from: number, to: number): void {
    if (!this.opts.editable) return;
    setGroupRange(start, kind, from, to, (a, b) => this.sideGroupOf(a) === this.sideGroupOf(b));
    this.render();
    this.notify();
  }

  // ---------- 外框 / 概要的范围手柄 ----------

  /**
   * 每个外框、概要在括住范围的两头各放一个小手柄，拖到哪个兄弟上范围就伸缩到哪。
   * 平时看不见：选中了里面的节点、或鼠标停在概要文字 / 手柄上时才显示
   */
  private isSummaryFrameMode(): boolean {
    return (this.opts.summaryRangeStyle?.() ?? DEFAULT_SUMMARY_RANGE_STYLE) === "frame";
  }

  /** 当前唯一选中的若是概要主题，返回它所属概要的起始节点 */
  private selectedSummaryTopicStart(): MindNode | null {
    if (!this.opts.editable || this.present || this.drag || this.selected.size !== 1) return null;
    const only = this.selected.values().next().value;
    return only && isSummaryTopic(only) ? (only.topicOf ?? null) : null;
  }

  /** 范围选框模式下，当前应当画出细选框的普通概要起始节点 */
  private activeSummaryStart(): MindNode | null {
    if (!this.opts.editable || !this.isSummaryFrameMode() || this.present || this.drag) return null;
    if (this.rangeDragging) return this.rangeDraggingKind === "summary" ? this.rangeDragging : null;
    if (this.activeGroup && this.activeKind === "summary") return this.activeGroup;
    const topicStart = this.selectedSummaryTopicStart();
    if (topicStart) return topicStart;
    if (this.hoverGroup && this.hoverGroupKind === "summary") return this.hoverGroup;
    return null;
  }

  private syncSummaryFrames(): void {
    const start = this.activeSummaryStart();
    const segs = start && this.layout ? this.layout.summaries.filter((sm) => sm.start === start) : [];
    segs.forEach((sm, i) => {
      let el = this.summaryFrames[i];
      if (!el) {
        el = createDiv({ cls: "mm-summary-frame" });
        this.overlay.append(el);
        this.summaryFrames.push(el);
      }
      const box = summaryFrameBounds(sm.inner);
      el.setCssStyles({
        display: "",
        left: `${round2(box.x)}px`,
        top: `${round2(box.y)}px`,
        width: `${round2(box.w)}px`,
        height: `${round2(box.h)}px`,
      });
    });
    for (let i = segs.length; i < this.summaryFrames.length; i++) {
      if (this.summaryFrames[i].style.display !== "none") this.summaryFrames[i].setCssStyles({ display: "none" });
    }
  }

  /** O(1) 缩放反缩放：只更新 overlay 与当前激活态手柄的变量，避免在根容器写入引发大范围样式重算 */
  private syncRangeZoom(): void {
    this.overlay.setCssProps({ "--mm-inv-k": String(rangeZoomScale(this.k).lineInv) });
    for (const el of this.rangeHandles) {
      if (!el.classList.contains("is-active") || el.style.display === "none") continue;
      const info = this.rangeHandleInfo.get(el);
      el.setCssProps({ "--mm-handle-scale": String(rangeZoomScale(this.k, info?.span).handleInv) });
    }
    for (const el of this.xsumHandles) {
      if (!el.classList.contains("is-active") || el.style.display === "none") continue;
      const info = this.xsumHandleInfo.get(el);
      el.setCssProps({ "--mm-handle-scale": String(rangeZoomScale(this.k, info?.span).handleInv) });
    }
  }

  private drawRangeHandles(): void {
    const layout = this.layout!;
    const frameMode = this.isSummaryFrameMode();
    this.el.classList.toggle("is-range-frame", frameMode);
    let n = 0;
    const place = (kind: GroupKind, start: MindNode, end: "start" | "end", x: number, y: number, horizontal: boolean, span: number) => {
      let el = this.rangeHandles[n];
      if (!el) {
        el = this.createRangeHandle();
        this.rangeHandles.push(el);
      }
      n++;
      this.rangeHandleInfo.set(el, { kind, start, end, span });
      el.dataset.orient = horizontal ? "h" : "v";
      el.setCssStyles({ display: "", left: `${round2(x)}px`, top: `${round2(y)}px` });
    };
    if (this.opts.editable) {
      const groups: { kind: GroupKind; start: MindNode; segs: { rect: Bounds; side: string; members: MindNode[] }[] }[] = [];
      const add = (kind: GroupKind, start: MindNode, rect: Bounds, side: string, members: MindNode[]) => {
        let g = groups.find((x) => x.kind === kind && x.start === start);
        if (!g) groups.push((g = { kind, start, segs: [] }));
        g.segs.push({ rect, side, members });
      };
      for (const b of layout.boxes) if (!b.frame) add("box", b.start, b, b.side, b.members);
      for (const sm of layout.summaries) add("summary", sm.start, frameMode ? summaryFrameBounds(sm.inner) : sm.brace, sm.side, sm.members);
      for (const g of groups) {
        const sibs = g.start.parent?.children ?? [];
        const [from, to] = groupRange(g.start, g.kind);
        const first = sibs[from];
        const last = sibs[to];
        const segStart = g.segs.find((x) => x.members.includes(first)) ?? g.segs[0];
        const segEnd = g.segs.find((x) => x.members.includes(last)) ?? g.segs[g.segs.length - 1];
        let pStart: { x: number; y: number };
        let pEnd: { x: number; y: number };
        let startHoriz: boolean;
        let endHoriz: boolean;
        let startSpan: number;
        let endSpan: number;
        if (segEnd === segStart) {
          const r = resolveRangeEnds(segStart.rect, segStart.side, layout.placed.get(first.id), layout.placed.get(last.id));
          pStart = r.start;
          pEnd = r.end;
          startHoriz = r.horizontal;
          endHoriz = r.horizontal;
          startSpan = r.horizontal ? segStart.rect.w : segStart.rect.h;
          endSpan = startSpan;
        } else {
          const sibIndex = (node: MindNode) => sibs.indexOf(node);
          const startSorted = [...segStart.members].sort((x, y) => sibIndex(x) - sibIndex(y));
          const endSorted = [...segEnd.members].sort((x, y) => sibIndex(x) - sibIndex(y));
          const startOther = startSorted[startSorted.length - 1];
          const endOther = endSorted[0];
          const rs = resolveRangeEnds(segStart.rect, segStart.side, layout.placed.get(first.id), startOther && startOther !== first ? layout.placed.get(startOther.id) : undefined);
          const re = resolveRangeEnds(segEnd.rect, segEnd.side, endOther && endOther !== last ? layout.placed.get(endOther.id) : undefined, layout.placed.get(last.id));
          pStart = rs.start;
          pEnd = endOther && endOther !== last ? re.end : segEnd.side === "left" ? re.start : re.end;
          startHoriz = rs.horizontal;
          endHoriz = re.horizontal;
          startSpan = rs.horizontal ? segStart.rect.w : segStart.rect.h;
          endSpan = re.horizontal ? segEnd.rect.w : segEnd.rect.h;
        }
        place(g.kind, g.start, "start", pStart.x, pStart.y, startHoriz, startSpan);
        place(g.kind, g.start, "end", pEnd.x, pEnd.y, endHoriz, endSpan);
      }
    }
    for (let i = n; i < this.rangeHandles.length; i++) {
      if (this.rangeHandles[i].style.display !== "none") this.rangeHandles[i].setCssStyles({ display: "none" });
    }
    this.syncRangeHandles();
  }

  /** 选中了概要 / 概要主题 / 外框、或悬停在其文字或手柄上时，显示对应手柄（及范围选框） */
  private syncRangeHandles(): void {
    const canEdit = this.opts.editable && !this.present && !this.drag && !this.relDraft;
    const topicStart = this.selectedSummaryTopicStart();
    for (const el of this.rangeHandles) {
      const info = this.rangeHandleInfo.get(el);
      if (!info || el.style.display === "none") continue;
      const on =
        canEdit &&
        ((this.hoverGroup === info.start && this.hoverGroupKind === info.kind) ||
          (this.rangeDragging === info.start && this.rangeDraggingKind === info.kind) ||
          (this.activeGroup === info.start && this.activeKind === info.kind) ||
          (info.kind === "summary" && topicStart === info.start));
      el.classList.toggle("is-active", on);
    }
    const activeSummary = canEdit ? (this.rangeDragging ? (this.rangeDraggingKind === "summary" ? this.rangeDragging : null) : this.activeKind === "summary" ? this.activeGroup : null) : null;
    const activeBox = canEdit ? (this.rangeDragging ? (this.rangeDraggingKind === "box" ? this.rangeDragging : null) : this.activeKind === "box" ? this.activeGroup : null) : null;
    for (const [id, el] of this.summaryLabels) el.classList.toggle("is-active", activeSummary?.id === id);
    const ax = canEdit ? (this.xDragging ?? this.activeX) : null;
    for (const [id, el] of this.xsumLabels) el.classList.toggle("is-active", ax?.id === id);
    this.syncCrossCovered(ax ?? (!canEdit || this.opts.crossHover?.() === false ? null : this.hoverXNow));
    for (const el of this.xsumHandles) {
      const info = this.xsumHandleInfo.get(el);
      if (!info || el.style.display === "none") continue;
      el.classList.toggle("is-active", canEdit && (info.start === this.hoverX || info.start === ax));
    }
    for (const rect of this.boxRects) rect.classList.toggle("is-active", !!activeBox && rect.dataset.start === activeBox.id && rect.style.display !== "none");
    this.syncSummaryFrames();
    this.syncRangeZoom();
    this.applyRangePreview();
  }

  private clearRangeSnap(): void {
    if (this.rangeSnapTimer) {
      window.clearTimeout(this.rangeSnapTimer);
      this.rangeSnapTimer = 0;
    }
    for (const el of this.summaryFrames) el.classList.remove("is-snapping");
    for (const el of this.rangeHandles) el.classList.remove("is-snapping");
  }

  private triggerRangeSnap(): void {
    this.clearRangeSnap();
    for (const el of this.summaryFrames) if (el.style.display !== "none") el.classList.add("is-snapping");
    for (const el of this.rangeHandles) if (el.classList.contains("is-active") && el.style.display !== "none") el.classList.add("is-snapping");
    this.rangeSnapTimer = window.setTimeout(() => this.clearRangeSnap(), 160);
  }

  /** 将拖动期的实时预览应用到被拖手柄及对应选框/括弧/外框（零闪动覆盖吸附态） */
  private applyRangePreview(): void {
    const pv = this.rangePreview;
    if (!pv) {
      for (const el of this.rangeHandles) el.classList.remove("is-dragging");
      for (const el of this.summaryFrames) el.classList.remove("is-dragging");
      return;
    }
    for (const el of this.rangeHandles) {
      const info = this.rangeHandleInfo.get(el);
      const hit = !!info && info.kind === pv.kind && info.start === pv.start && info.end === pv.end && el.style.display !== "none";
      el.classList.toggle("is-dragging", hit);
      if (hit) el.setCssStyles({ left: `${round2(pv.handlePos.x)}px`, top: `${round2(pv.handlePos.y)}px` });
    }
    if (pv.kind === "summary") {
      if (this.isSummaryFrameMode()) {
        const segs = this.layout?.summaries.filter((sm) => sm.start === pv.start) ?? [];
        const frameEl = this.summaryFrames[0];
        if (segs.length === 1 && frameEl && frameEl.style.display !== "none") {
          frameEl.classList.add("is-dragging");
          frameEl.setCssStyles({
            left: `${round2(pv.rect.x)}px`,
            top: `${round2(pv.rect.y)}px`,
            width: `${round2(pv.rect.w)}px`,
            height: `${round2(pv.rect.h)}px`,
          });
        }
      } else if (this.layout) {
        const hits = this.layout.summaries.filter((sm) => sm.start === pv.start);
        if (hits.length === 1) {
          const idx = this.layout.summaries.indexOf(hits[0]);
          const path = this.summaryPaths[idx];
          if (path && path.style.display !== "none") {
            const d = MindMapCanvas.bracePath({ brace: pv.rect, side: hits[0].side });
            if (path.getAttribute("d") !== d) path.setAttribute("d", d);
            const hit = this.summaryHits[idx];
            if (hit && hit.style.display !== "none" && hit.getAttribute("d") !== d) hit.setAttribute("d", d);
          }
        }
      }
    } else if (pv.kind === "box" && this.layout) {
      const hits = this.layout.boxes.filter((bx) => !bx.frame && bx.start === pv.start);
      if (hits.length === 1) {
        const idx = this.layout.boxes.indexOf(hits[0]);
        const rect = this.boxRects[idx];
        if (rect && rect.style.display !== "none") {
          rect.setAttribute("x", String(round2(pv.rect.x)));
          rect.setAttribute("y", String(round2(pv.rect.y)));
          rect.setAttribute("width", String(round2(pv.rect.w)));
          rect.setAttribute("height", String(round2(pv.rect.h)));
        }
      }
    }
  }

  /** 拖动期轻量重排：仅变更普通范围时跳过全图 rebuild 与全量尺寸测量，大纲刷新推迟到松手 */
  private reflowGroupRange(kind: GroupKind, oldStart: MindNode, newStart: MindNode): void {
    if (!this.doc || !this.layout || !this.layoutArgs || this.naturalSizes.size !== this.els.size) {
      this.render();
      return;
    }
    if (kind === "summary" && newStart.summary?.topic) {
      const topic = newStart.summary.topic;
      const sibs = newStart.parent?.children ?? [newStart];
      const [from, to] = groupRange(newStart, "summary");
      const last = sibs[to] ?? sibs[from] ?? newStart;
      if (topic.kind !== last.kind || topic.level !== last.level) {
        this.render();
        return;
      }
      fixTopics(this.doc.root);
    }
    if (kind === "summary" && !newStart.summary?.topic && oldStart !== newStart) {
      const el = this.summaryLabels.get(oldStart.id);
      if (el) {
        this.summaryLabels.delete(oldStart.id);
        this.summaryLabels.set(newStart.id, el);
        this.summaryStart.set(el, newStart);
      }
    }
    const base = this.focusRoot ?? this.doc.root;
    this.layout = layoutMap(base, ...this.layoutArgs);
    this.drawLayout();
  }

  private rangeDragging: MindNode | null = null;
  /** 正在拖外框 / 概要的范围：放弃，范围还原（Esc、系统打断、拖到一半内容换了） */
  private cancelRange: (() => void) | null = null;
  private rangeDraggingKind: GroupKind = "box";
  /** 正在拖的东西来自备注弹窗 */
  private dragFromPopover = false;
  /** 单击概要文字 / 外框里的空白处选中的那个外框或概要（起始节点）；点别处、选中节点就取消 */
  private activeGroup: MindNode | null = null;
  /** activeGroup 是点概要文字选中的还是点外框选中的：一个节点可以同时带外框和概要，按 Delete 要删用户点的那个 */
  private activeKind: "box" | "summary" = "box";

  private activateGroup(start: MindNode | null, kind: "box" | "summary" = "box"): void {
    if (start) this.select(null, "replace");
    this.activeGroup = start;
    this.activeKind = kind;
    this.activeX = null;
    this.activateRel(null);
    this.syncRangeHandles();
  }
  private hoverTimer = 0;

  /** 离开时晚一点再藏：从概要文字挪到括号端点的手柄上要经过一段空白 */
  private setHoverGroup(start: MindNode | null, kind: GroupKind = "summary"): void {
    window.clearTimeout(this.hoverTimer);
    if (start) {
      this.hoverGroup = start;
      this.hoverGroupKind = kind;
      this.syncRangeHandles();
      return;
    }
    this.hoverTimer = window.setTimeout(() => {
      this.hoverGroup = null;
      this.syncRangeHandles();
    }, 700);
  }

  private createRangeHandle(): HTMLElement {
    const el = createDiv();
    el.className = "mm-range-handle";
    el.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      this.el.focus({ preventScroll: true });
      if (ev.button !== 0) return;
      const info = this.rangeHandleInfo.get(el);
      if (info && this.opts.editable) this.dragGroupRange(info, el.dataset.orient === "h");
    });
    el.addEventListener("click", (ev) => ev.stopPropagation());
    el.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    el.addEventListener("pointerenter", () => {
      const info = this.rangeHandleInfo.get(el);
      this.setHoverGroup(info?.start ?? null, info?.kind ?? "summary");
    });
    el.addEventListener("pointerleave", () => this.setHoverGroup(null));
    this.nodesEl.append(el);
    return el;
  }

  /**
   * 拖范围手柄：另一头不动，这一头跟着指针落到最近的兄弟（按整条分支的范围算）上。
   * 拖的时候实时重排，松手才写回；渲染会换掉手柄元素，所以监听挂在 document 上
   */
  private dragGroupRange(info: { kind: GroupKind; start: MindNode; end: "start" | "end" }, horizontal: boolean): void {
    this.clearRangeSnap();
    if (this.editing) this.commitEdit();
    this.closePopover();
    const kind = info.kind;
    let start = info.start;
    const sibs = start.parent?.children;
    if (!sibs) return;
    const [from0, to0] = groupRange(start, kind);
    const fixed = info.end === "start" ? to0 : from0;
    const { lo, hi } = groupLimits(start, kind, (a, b) => this.sideGroupOf(a) === this.sideGroupOf(b));
    const doc = this.el.ownerDocument;
    const win = this.el.win;
    const hostRect = this.el.getBoundingClientRect();
    const toWorldFast = (cx: number, cy: number) => ({
      x: (cx - hostRect.left - this.tx) / this.k,
      y: (cy - hostRect.top - this.ty) / this.k,
    });
    const initHandleEl = this.rangeHandles.find((el) => {
      const h = this.rangeHandleInfo.get(el);
      return !!h && h.kind === kind && h.start === start && h.end === info.end && el.style.display !== "none";
    });
    const initX = initHandleEl ? parseFloat(initHandleEl.style.left) || 0 : 0;
    const initY = initHandleEl ? parseFloat(initHandleEl.style.top) || 0 : 0;
    const anchorCross = horizontal ? initY : initX;
    let changed = false;
    let moved = false;
    let currentBest = info.end === "start" ? from0 : to0;
    this.rangeDragging = start;
    this.rangeDraggingKind = kind;
    const dragCls = horizontal ? "is-range-dragging-h" : "is-range-dragging";
    this.el.classList.add(dragCls);
    const frameMode = this.isSummaryFrameMode();
    const gapMain = this.layoutGaps?.gapMain ?? DEFAULT_LAYOUT.gapMain;
    const hysteresis = kind === "box" || !!start.summary?.topic ? 0.25 : 0.18;
    // 概要的手柄拖出这一组兄弟、明确落到别的分支的节点上：变成跨级概要（另一头是不动的那个兄弟），拖回来再变回普通概要。
    // 带概要主题的、括住隐藏节点的不变（跨级概要存不下）
    const parent = start.parent!;
    const fixedNode = sibs[fixed];
    const start0 = start;
    const group0 = { ...start[kind]! };
    const orig = kind === "summary" && start.summary && !start.summary.topic && !start.summary.raw ? { ...start.summary } : null;
    let plainAnchor = orig?.anchor;
    let xsumAnchor: string | undefined;
    const liveRels = orig?.rels;
    let cross: MindNode | null = null;
    /** 跨级概要写在哪一头 */
    let xOwner: MindNode | null = null;
    /** 拖的路上变过跨级概要：经过的节点被临时加了 id，松手要清掉没人用的 */
    let wentCross = false;
    const order = new Map<MindNode, number>();
    if (orig && this.doc) walkMap(this.doc.root, (n) => order.set(n, order.size));
    const okNode = (n: MindNode) =>
      !!n.parent && n !== parent && !isAncestor(parent, n) && !isAncestor(n, parent) && !isSummaryTopic(n) && !this.crossWhy(fixedNode, n);
    let siblingSlots: SiblingSlot[] = [];
    let siblingUnion: Bounds | null = null;
    let crossCandidates: CrossCandidate<MindNode>[] = [];
    const buildCaches = () => {
      const layout = this.layout;
      if (!layout) {
        siblingSlots = [];
        siblingUnion = null;
        crossCandidates = [];
        return;
      }
      // 预先归集标注、备注与非自由主题外框，避免每帧全量扫描并对齐 layout.ts 的 sm.inner
      const extras = new Map<string, Bounds[]>();
      const pushExtra = (id: string, b: Bounds) => {
        const arr = extras.get(id);
        if (arr) arr.push(b);
        else extras.set(id, [b]);
      };
      for (const c of layout.callouts) pushExtra(c.node.id, c);
      for (const nt of layout.notes) pushExtra(nt.node.id, nt);
      for (const bx of layout.boxes) if (!bx.frame) pushExtra(bx.start.id, bx);
      const fullBranchBounds = (node: MindNode): Bounds | null => {
        const list: Bounds[] = [];
        walkMap(node, (m) => {
          const q = layout.placed.get(m.id);
          if (q) list.push(outerBox(q));
          const ex = extras.get(m.id);
          if (ex) list.push(...ex);
        });
        return unionBounds(list);
      };
      const slots: SiblingSlot[] = [];
      for (let i = lo; i <= hi; i++) {
        const b = fullBranchBounds(sibs[i]);
        if (!b) continue;
        slots.push({ index: i, bounds: b, side: layout.placed.get(sibs[i].id)?.side });
      }
      siblingSlots = slots;
      siblingUnion = unionBounds(slots.map((s) => s.bounds));
      crossCandidates = orig ? [...layout.placed.values()].map((q) => ({ node: q.node, box: { x: q.x, y: q.y, w: q.w, h: q.h }, ok: okNode(q.node) })) : [];
    };
    buildCaches();
    /** 把正在拖的跨级概要撤掉（换目标或拖回兄弟里时） */
    const dropCross = () => {
      if (!cross) return;
      if (xOwner) xOwner.xsummary = undefined;
      cross = null;
      xOwner = null;
    };
    const toCross = (n: MindNode): boolean => {
      if (n === cross) return true;
      // 概要写在图上前面那一头；那头已经有别的跨级概要了就写在另一头
      let [a, b] = (order.get(fixedNode) ?? 0) <= (order.get(n) ?? 0) ? [fixedNode, n] : [n, fixedNode];
      const busy = (node: MindNode) => !!node.xsummary && node !== xOwner;
      if (busy(a)) [a, b] = [b, a];
      if (busy(a)) return false;
      const carryAnchor = plainAnchor || liveRels?.length ? (xsumAnchor ??= this.newRelId("_xsum")) : undefined;
      if (plainAnchor && carryAnchor && !cross) this.retargetAnchor(plainAnchor, carryAnchor);
      dropCross();
      if (start.summary) start.summary = undefined;
      b.anchor ??= this.newRelId();
      a.xsummary = {
        to: b.anchor,
        text: orig!.text,
        ...(orig!.width ? { width: orig!.width } : {}),
        ...(carryAnchor ? { anchor: carryAnchor } : {}),
        ...(liveRels?.length ? { rels: liveRels } : {}),
      };
      cross = n;
      xOwner = a;
      wentCross = true;
      this.rangePreview = null;
      this.rangeDragging = null;
      this.activeGroup = null;
      window.clearTimeout(this.hoverTimer);
      this.hoverGroup = null;
      this.xDragging = a;
      this.activeX = a;
      return true;
    };
    const applyMove = (pt: { clientX: number; clientY: number }) => {
      const p = toWorldFast(pt.clientX, pt.clientY);
      if (orig) {
        const xn = pickCrossTarget(crossCandidates, siblingUnion, p, horizontal, {
          inCross: !!cross,
          currentCross: cross,
          gapMain,
          zoom: this.k,
        });
        if (xn) {
          this.rangePreview = null;
          if (xn !== cross && toCross(xn)) {
            changed = true;
            this.render();
            buildCaches();
          }
          return;
        }
      }
      const best = pickSiblingIndex(siblingSlots, p, horizontal, cross ? undefined : currentBest, hysteresis);
      if (best < 0) return;
      const [a, b] = [Math.min(best, fixed), Math.max(best, fixed)];
      if (cross) {
        // 拖回同父兄弟：直接按最终范围一次性切回普通概要，避免两次全量 render
        dropCross();
        if (xsumAnchor || liveRels?.length) {
          plainAnchor ??= this.newRelId("_sum");
          if (xsumAnchor) this.retargetAnchor(xsumAnchor, plainAnchor);
        }
        this.xDragging = null;
        this.activeX = null;
        start = sibs[a];
        start.summary = {
          ...orig!,
          span: b - a + 1,
          ...(plainAnchor ? { anchor: plainAnchor } : {}),
          ...(liveRels?.length ? { rels: liveRels } : {}),
        };
        this.rangeDragging = start;
        this.rangeDraggingKind = "summary";
        currentBest = best;
        changed = true;
        this.render();
        buildCaches();
      } else {
        const [ca, cb] = groupRange(start, kind);
        if (a !== ca || b !== cb) {
          const prevStart = start;
          start = setGroupRange(start, kind, a, b, (x, y) => this.sideGroupOf(x) === this.sideGroupOf(y));
          this.rangeDragging = start;
          currentBest = best;
          changed = true;
          this.reflowGroupRange(kind, prevStart, start);
          buildCaches();
        }
      }
      const fixedSlot = siblingSlots.find((s) => s.index === fixed);
      let snappedRect: Bounds | null = null;
      let segSide = horizontal ? "down" : "right";
      let pad = 0;
      if (kind === "summary") {
        const segs = this.layout?.summaries.filter((sm) => sm.start === start) ?? [];
        if (segs.length === 1) {
          snappedRect = frameMode ? summaryFrameBounds(segs[0].inner) : segs[0].brace;
          segSide = segs[0].side;
          pad = frameMode ? SUMMARY_FRAME_PAD : 0;
        }
      } else {
        const segs = this.layout?.boxes.filter((bx) => !bx.frame && bx.start === start) ?? [];
        if (segs.length === 1) {
          snappedRect = segs[0];
          segSide = segs[0].side;
          pad = BOX_PAD;
        }
      }
      if (snappedRect && fixedSlot && siblingUnion && this.layout) {
        const live = liveRangeRect(snappedRect, fixedSlot.bounds, siblingUnion, p, horizontal, pad);
        const [curFrom, curTo] = groupRange(start, kind);
        const ends = resolveRangeEnds(snappedRect, segSide, this.layout.placed.get(sibs[curFrom].id), this.layout.placed.get(sibs[curTo].id));
        const startIsMin = horizontal ? ends.start.x <= ends.end.x : ends.start.y <= ends.end.y;
        const activeLogicalEnd: "start" | "end" = live.activeEdge === "min" ? (startIsMin ? "start" : "end") : startIsMin ? "end" : "start";
        let crossCoord: number;
        if (kind === "summary" && !frameMode) {
          crossCoord = horizontal ? live.rect.y + live.rect.h / 2 : live.rect.x + live.rect.w / 2;
        } else {
          const crossMin = horizontal ? live.rect.y : live.rect.x;
          const crossMax = horizontal ? live.rect.y + live.rect.h : live.rect.x + live.rect.w;
          crossCoord = crossMax - crossMin >= 12 ? Math.max(crossMin + 6, Math.min(crossMax - 6, anchorCross)) : (crossMin + crossMax) / 2;
        }
        const handlePos = horizontal ? { x: live.handleCoord, y: crossCoord } : { x: crossCoord, y: live.handleCoord };
        this.rangePreview = { kind, start, rect: live.rect, handlePos, end: activeLogicalEnd, horizontal };
        this.applyRangePreview();
      } else {
        this.rangePreview = null;
      }
    };
    let rafId: number | null = null;
    let pendingPt: { clientX: number; clientY: number } | null = null;
    const move = (ev: PointerEvent) => {
      if (ev.pointerType === "mouse" && ev.buttons === 0) {
        up(ev);
        return;
      }
      moved = true;
      pendingPt = { clientX: ev.clientX, clientY: ev.clientY };
      if (rafId === null) {
        rafId = win.requestAnimationFrame(() => {
          rafId = null;
          const pt = pendingPt;
          pendingPt = null;
          if (pt) applyMove(pt);
        });
      }
    };
    const cancel = () => up({ type: "pointercancel", clientX: 0, clientY: 0 });
    const onEsc = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      cancel();
    };
    const up = (ev: { type: string; clientX: number; clientY: number }) => {
      doc.removeEventListener("pointermove", move);
      doc.removeEventListener("pointerup", up);
      doc.removeEventListener("pointercancel", up);
      doc.removeEventListener("keydown", onEsc, true);
      this.cancelRange = null;
      if (rafId !== null) {
        win.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (ev.type === "pointerup" && moved) {
        const finalPt = pendingPt ?? { clientX: ev.clientX, clientY: ev.clientY };
        pendingPt = null;
        applyMove(finalPt);
      } else {
        pendingPt = null;
      }
      if (ev.type === "pointercancel" && cross && orig) {
        dropCross();
        if (xsumAnchor && plainAnchor) this.retargetAnchor(xsumAnchor, plainAnchor);
        this.xDragging = null;
        this.activeX = null;
        start = start0;
        start.summary = {
          ...orig,
          ...(plainAnchor ? { anchor: plainAnchor } : {}),
          ...(liveRels?.length ? { rels: liveRels } : {}),
        };
        changed = false;
        this.pruneRels();
        this.render();
      } else if (ev.type === "pointercancel" && changed && !cross) {
        // 拖到一半被打断：范围还原，不写进笔记
        start[kind] = undefined;
        start = start0;
        if (kind === "box") start.box = group0 as Boundary;
        else {
          start.summary = { ...(group0 as Summary), ...(plainAnchor ? { anchor: plainAnchor } : {}) };
          if (start.summary.topic) start.summary.topic.topicOf = start;
        }
        changed = false;
        this.render();
      }
      const hadPreview = !!this.rangePreview;
      this.rangePreview = null;
      this.rangeDragging = null;
      this.el.classList.remove(dragCls);
      if (hadPreview && this.layout) {
        if (kind === "summary" && !frameMode) this.drawSummaries();
        else if (kind === "box") this.drawBoxes();
        this.triggerRangeSnap();
      }
      if (cross) this.xDragging = null;
      else if (kind === "summary" && start.summary?.topic) {
        window.clearTimeout(this.hoverTimer);
        this.hoverGroup = null;
        this.activeGroup = null;
        if (this.selected.size !== 1 || !this.selected.has(start.summary.topic)) this.select(start.summary.topic);
      } else {
        window.clearTimeout(this.hoverTimer);
        this.hoverGroup = null;
        this.activateGroup(start, kind);
      }
      if (wentCross) {
        this.pruneRels();
        this.render();
      } else {
        this.drawRangeHandles();
      }
      if (changed) {
        this.scheduleMinimap();
        this.positionNodebar();
        this.opts.onRender?.();
        this.notify();
      }
    };
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerup", up);
    doc.addEventListener("pointercancel", up);
    doc.addEventListener("keydown", onEsc, true);
    this.cancelRange = cancel;
    this.syncRangeHandles();
  }

  /**
   * 给选中的节点加外框：同一父节点下相邻的合成一个，其余各自一个；已在外框里的跳过。
   * 外框连同分支一起框，祖先也选中了的节点不再单独加（框选整个分支时只出最外层一个框）
   */
  addBoxToSelected(): void {
    if (!this.opts.editable) return;
    if (this.selectionSpansSideGroups(this.selected)) {
      this.opts.host?.notice?.(t("why.boxMixedSide"));
      return;
    }
    const byParent = new Map<MindNode, number[]>();
    // 祖先自己加不了外框（中心主题、自由主题、概要主题）时不算，子节点照常加
    const ancestorSelected = (n: MindNode) => {
      for (let p = n.parent; p; p = p.parent) if (this.selected.has(p) && p.parent && !isSummaryTopic(p)) return true;
      return false;
    };
    // 选中的自由主题：一起框进一个外框（frame）；有的已经在外框里，其余的加进那个外框
    const floats = this.selectedFloats();
    const framing = this.needsFrame(floats);
    if (framing && this.doc) {
      const root = this.doc.root;
      const existing = floats.find((c) => c.frame)?.frame;
      if (existing) for (const f of floats) f.frame = existing;
      else addFrame(root, floats);
    }
    for (const n of this.selected) {
      if (!n.parent || this.boxOf(n) || this.isFloating(n) || isSummaryTopic(n) || ancestorSelected(n)) continue;
      const arr = byParent.get(n.parent) ?? [];
      arr.push(n.parent.children.indexOf(n));
      byParent.set(n.parent, arr);
    }
    for (const [parent, idx] of byParent) {
      idx.sort((a, b) => a - b);
      for (let i = 0; i < idx.length; ) {
        let j = i;
        while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
        parent.children[idx[i]].box = { span: idx[j] - idx[i] + 1, title: "" };
        i = j + 1;
      }
    }
    if (!byParent.size && !framing) return;
    this.render();
    this.notify();
  }

  /** 这几个自由主题还没都在同一个外框里（要加外框 / 加进外框） */
  private needsFrame(floats: MindNode[]): boolean {
    if (!floats.length) return false;
    const id = floats[0].frame?.id;
    return !id || floats.some((f) => f.frame?.id !== id);
  }

  /**
   * 浮动工具栏的外框按钮：还没外框就加；已经在外框里就弹出外框菜单（加 / 改标题、移除），
   * 不再一点就删，标题也就有了显眼的入口。⌘⇧B 仍是直接切换
   */
  private boxButton(ev: MouseEvent): void {
    if (!this.opts.editable || !this.selected.size) return;
    const start = [...this.selected].map((n) => this.boxOf(n)).find((s): s is MindNode => !!s);
    // 选了几个自由主题、还没都在同一个外框里：直接框起来（有在外框里的，其余的加进去）
    if (!start || this.needsFrame(this.selectedFloats())) {
      this.addBoxToSelected();
      return;
    }
    this.showContextMenu(this.boxMenuEntries(start, this.selected.size === 1 ? [...this.selected][0] : undefined), ev);
  }

  /** 工具栏按钮 / ⌘⇧B：选中的节点有在外框里的就移除这些外框，否则加外框 */
  toggleBoxOnSelected(): void {
    if (!this.opts.editable || !this.selected.size) return;
    // 选中的自由主题还没都在同一个外框里：先框起来（多选几个自由主题再按一次，是把它们并进一个外框）
    if (this.needsFrame(this.selectedFloats())) {
      this.addBoxToSelected();
      return;
    }
    const starts = new Set<MindNode>();
    for (const n of this.selected) {
      const s = this.boxOf(n);
      if (s) starts.add(s);
    }
    if (!starts.size) {
      this.addBoxToSelected();
      return;
    }
    for (const s of starts) this.unBox(s);
    this.render();
    this.notify();
  }

  removeBox(start: MindNode): void {
    if (!this.opts.editable || !this.hasBox(start)) return;
    this.unBox(start);
    this.render();
    this.notify();
  }

  // ---------- 概要 ----------

  /** 布局前先把要显示的概要文字建好（布局要量它的尺寸）；看不见的（父节点折叠了）删掉 */
  private syncSummaryLabels(base: MindNode): void {
    const need = new Set<string>();
    const visit = (n: MindNode) => {
      for (const c of visibleChildren(n)) {
        // 概要主题本身就是节点，不另建文字框
        if (c.summary && !c.summary.topic) {
          need.add(c.id);
          let el = this.summaryLabels.get(c.id);
          if (!el) {
            el = this.createSummaryLabel();
            this.summaryLabels.set(c.id, el);
          }
          this.summaryStart.set(el, c);
          if (this.editingSummary !== c) {
            const raw = c.summary.text || t("canvas.summaryDefault");
            const textEl = el.querySelector<HTMLElement>(".mm-summary-text")!;
            if (el.dataset.raw !== raw) {
              el.dataset.raw = raw;
              renderInline(textEl, unquoteMarkerHtml(raw), this.summaryInlineOptions());
            }
            el.classList.toggle("is-empty", !c.summary.text);
          }
          this.matchSummaryFont(el, c);
          const w = c.summary.width;
          el.classList.toggle("has-width", !!w);
          el.setCssStyles({ width: w ? `${w}px` : "" });
        }
        visit(c);
      }
      for (const t of visibleTopics(n)) visit(t);
    };
    visit(base);
    for (const [id, el] of this.summaryLabels) {
      if (need.has(id)) continue;
      el.remove();
      this.summaryLabels.delete(id);
    }
  }

  /**
   * 概要文字和它括住的节点一样大（群友反馈：概要比节点小一号）：量括住的第一个节点的字号，去掉那个节点自己的放大缩小；
   * 按层级的样式、自定义主题、设置里的脑图字号都跟着走。节点还没画出来（虚拟化时在屏幕外）就用样式表里的默认
   */
  private matchSummaryFont(el: HTMLElement, start: MindNode): void {
    const node = this.els.get(start.id);
    let px = "";
    if (node) {
      const cs = this.el.win.getComputedStyle(node);
      const k = parseFloat(cs.getPropertyValue("--mm-text-scale")) || 1;
      const fs = parseFloat(cs.fontSize) / k;
      if (fs > 0) px = `${Math.round(fs * 100) / 100}px`;
    }
    if (el.style.fontSize !== px) el.setCssStyles({ fontSize: px });
  }

  /** 概要文字和节点文字用同一套行内 Markdown：链接能点、能悬停预览，公式、图片也照样渲染 */
  private summaryInlineOptions(): Parameters<typeof renderInline>[2] {
    return {
      onLink: (href, internal, ev) => this.openHostLink(href, internal, ev),
      onHover: (href, ev, a) => this.opts.host?.hoverLink?.(ev, href, a),
      renderMath: this.opts.host?.renderMath,
      resolveImage: this.opts.host?.resolveImage,
      renderPdfCrop: this.opts.host?.renderPdfCrop,
      onImageLoad: () => this.scheduleReflow(),
      onTag: (tag) => this.opts.host?.openTag?.(tag),
    };
  }

  private createSummaryLabel(): HTMLElement {
    const el = createDiv();
    el.className = "mm-summary";
    el.createSpan({ cls: "mm-summary-text" });
    // 外侧边缘的小竖条：拖动改宽度，双击恢复自适应
    const handle = el.createDiv({ cls: "mm-summary-handle" });
    handle.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      const start = this.summaryStart.get(el);
      if (start && this.opts.editable) this.dragSummaryWidth(start, el, handle, ev);
    });
    // 拖完松手那一下的 click 别冒到文字框上（那会选中括住的节点、弹出工具栏）
    handle.addEventListener("click", (ev) => ev.stopPropagation());
    handle.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      const start = this.summaryStart.get(el);
      if (!start?.summary?.width || !this.opts.editable) return;
      start.summary.width = undefined;
      this.render();
      this.notify();
    });
    el.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    el.addEventListener("pointerenter", () => this.setHoverGroup(this.summaryStart.get(el) ?? null, "summary"));
    el.addEventListener("pointerleave", () => this.setHoverGroup(null));
    // 单击不选中括住的节点：选中会弹出节点工具栏，常常正好盖在概要上，双击的第二下就点到工具栏去了。
    // 改成选中概要本身：高亮出来，两端出现范围手柄
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (performance.now() - this.relPicked < 500) return;
      const start = this.summaryStart.get(el);
      if (start && this.opts.editable && this.editingSummary !== start) this.activateGroup(start, "summary");
    });
    el.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      const start = this.summaryStart.get(el);
      if (start && this.opts.editable && this.editingSummary !== start) this.editSummary(start);
    });
    el.addEventListener("contextmenu", (ev) => {
      if (this.nativeTextMenu(ev)) return ev.stopPropagation();
      ev.preventDefault();
      ev.stopPropagation();
      const start = this.summaryStart.get(el);
      if (!start || this.editingSummary === start || !this.opts.editable) return;
      this.showContextMenu(this.summaryMenuEntries(start), ev);
    });
    this.nodesEl.append(el);
    return el;
  }

  // ---------- 跨级概要 ----------

  /** 布局前把跨级概要的文字框建好（要量尺寸）；画不出来的（另一头不在、结构不支持）布局后再藏起来 */
  private syncCrossLabels(base: MindNode): void {
    const need = new Set<string>();
    walkMap(base, (n) => {
      if (!n.xsummary) return;
      need.add(n.id);
      let el = this.xsumLabels.get(n.id);
      if (!el) {
        el = this.createCrossLabel();
        this.xsumLabels.set(n.id, el);
      }
      this.summaryStart.set(el, n);
      this.matchSummaryFont(el, n);
      if (el.style.display === "none") el.setCssStyles({ display: "" });
      if (this.editingX !== n) {
        const raw = n.xsummary.text || t("canvas.summaryDefault");
        const textEl = el.querySelector<HTMLElement>(".mm-summary-text")!;
        if (el.dataset.raw !== raw) {
          el.dataset.raw = raw;
          renderInline(textEl, unquoteMarkerHtml(raw), this.summaryInlineOptions());
        }
        el.classList.toggle("is-empty", !n.xsummary.text);
      }
      const w = n.xsummary.width;
      el.classList.toggle("has-width", !!w);
      el.setCssStyles({ width: w ? `${w}px` : "" });
    });
    for (const [id, el] of this.xsumLabels) {
      if (need.has(id)) continue;
      el.remove();
      this.xsumLabels.delete(id);
    }
  }

  private createCrossLabel(): HTMLElement {
    const el = createDiv();
    el.className = "mm-summary is-cross";
    el.createSpan({ cls: "mm-summary-text" });
    const startOf = () => this.summaryStart.get(el);
    // 点文字、拖手柄都把键盘焦点给画布：之后按 Delete、⌘Z 才作用在脑图上（和关联线一样）
    el.addEventListener("pointerdown", () => {
      if (this.editingX !== startOf()) this.el.focus({ preventScroll: true });
    });
    const handle = el.createDiv({ cls: "mm-summary-handle" });
    handle.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      const start = startOf();
      if (start && this.opts.editable) this.dragSummaryWidth(start, el, handle, ev, true);
    });
    handle.addEventListener("click", (ev) => ev.stopPropagation());
    handle.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      const start = startOf();
      if (!start?.xsummary?.width || !this.opts.editable) return;
      start.xsummary.width = undefined;
      this.render();
      this.notify();
    });
    el.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    el.addEventListener("pointerenter", () => this.setHoverX(startOf() ?? null));
    el.addEventListener("pointerleave", () => this.setHoverX(null));
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (performance.now() - this.relPicked < 500) return;
      const start = startOf();
      if (start && this.opts.editable && this.editingX !== start) this.activateCross(start);
    });
    el.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      const start = startOf();
      if (start && this.opts.editable && this.editingX !== start) this.editSummary(start, false, true);
    });
    el.addEventListener("contextmenu", (ev) => {
      if (this.nativeTextMenu(ev)) return ev.stopPropagation();
      ev.preventDefault();
      ev.stopPropagation();
      const start = startOf();
      if (!start || this.editingX === start || !this.opts.editable) return;
      this.showContextMenu(this.crossMenuEntries(start), ev);
    });
    this.nodesEl.append(el);
    return el;
  }

  private createCrossHit(): SVGPathElement {
    const hit = createSvg("path");
    hit.setAttribute("class", "mm-summary-hit is-cross");
    hit.addEventListener("pointerenter", () => {
      const start = this.xsumHitInfo.get(hit);
      if (start) this.setHoverX(start);
    });
    hit.addEventListener("pointerleave", () => this.setHoverX(null));
    hit.addEventListener("pointerdown", (ev) => {
      if (!this.opts.editable || (ev.button !== 0 && ev.button !== 2)) return;
      ev.stopPropagation();
      if (this.editing) this.commitEdit();
      this.closePopover();
      this.el.focus({ preventScroll: true });
    });
    hit.addEventListener("click", (ev) => {
      const start = this.xsumHitInfo.get(hit);
      if (!start || !this.opts.editable || this.editingX === start) return;
      ev.stopPropagation();
      this.activateCross(start);
    });
    hit.addEventListener("dblclick", (ev) => {
      const start = this.xsumHitInfo.get(hit);
      if (!start || !this.opts.editable) return;
      ev.stopPropagation();
      this.editSummary(start, false, true);
    });
    hit.addEventListener("contextmenu", (ev) => {
      const start = this.xsumHitInfo.get(hit);
      if (!start || !this.opts.editable || this.editingX === start) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.showContextMenu(this.crossMenuEntries(start), ev);
    });
    this.summaryLayer.append(hit);
    return hit;
  }

  private drawCrosses(): void {
    const list = this.layout!.crosses ?? [];
    const shown = new Set<string>();
    let h = 0;
    list.forEach((c, i) => {
      let path = this.xsumPaths[i];
      if (!path) {
        path = createSvg("path");
        path.setAttribute("class", "mm-summary-brace is-cross");
        this.summaryLayer.append(path);
        this.xsumPaths.push(path);
      }
      const d = MindMapCanvas.bracePath(c);
      if (path.getAttribute("d") !== d) path.setAttribute("d", d);
      this.partOwner.set(path, c.start.id);
      if (path.style.display) path.setCssStyles({ display: "" });
      path.dataset.start = c.start.id;
      let hit = this.xsumHits[i];
      if (!hit) {
        hit = this.createCrossHit();
        this.xsumHits.push(hit);
      }
      this.xsumHitInfo.set(hit, c.start);
      this.partOwner.set(hit, c.start.id);
      hit.dataset.start = c.start.id;
      if (hit.getAttribute("d") !== d) hit.setAttribute("d", d);
      if (hit.style.display) hit.setCssStyles({ display: "" });
      // 括号离边界节点远时，两个开口各引一条虚线回到边界节点，看得出括到哪里为止
      let guide = this.xsumGuides[i];
      if (!guide) {
        guide = createSvg("path");
        guide.setAttribute("class", "mm-summary-guide");
        this.summaryLayer.append(guide);
        this.xsumGuides.push(guide);
      }
      const gd = this.opts.crossGuides?.() === false ? "" : MindMapCanvas.crossGuidePath(c);
      if (guide.getAttribute("d") !== gd) guide.setAttribute("d", gd);
      this.partOwner.set(guide, c.start.id);
      guide.dataset.start = c.start.id;
      if (guide.style.display) guide.setCssStyles({ display: "" });
      const el = this.xsumLabels.get(c.start.id);
      if (el) {
        shown.add(c.start.id);
        if (el.dataset.side !== c.side) el.dataset.side = c.side;
        el.setCssStyles({ display: "", left: `${round2(c.label.x)}px`, top: `${round2(c.label.y)}px` });
      }
      if (!this.opts.editable) return;
      // 两头的手柄：拖到别的节点上，括号的那一头就换到那里
      const horizontal = c.side === "down";
      const { x, y, w, h: bh } = c.brace;
      const ends: [MindNode, number, number][] = horizontal
        ? [
            [c.a, x, y + bh / 2],
            [c.b, x + w, y + bh / 2],
          ]
        : [
            [c.a, x + w / 2, y],
            [c.b, x + w / 2, y + bh],
          ];
      const span = horizontal ? c.brace.w : c.brace.h;
      for (const [node, hx, hy] of ends) {
        let hd = this.xsumHandles[h];
        if (!hd) {
          hd = this.createCrossHandle();
          this.xsumHandles.push(hd);
        }
        h++;
        this.xsumHandleInfo.set(hd, { start: c.start, node, span });
        hd.dataset.orient = horizontal ? "h" : "v";
        hd.setCssStyles({ display: "", left: `${round2(hx)}px`, top: `${round2(hy)}px` });
      }
    });
    for (let i = list.length; i < this.xsumPaths.length; i++) {
      if (!this.xsumPaths[i].style.display) this.xsumPaths[i].setCssStyles({ display: "none" });
    }
    for (let i = list.length; i < this.xsumHits.length; i++) {
      if (!this.xsumHits[i].style.display) this.xsumHits[i].setCssStyles({ display: "none" });
    }
    for (let i = list.length; i < this.xsumGuides.length; i++) {
      if (!this.xsumGuides[i].style.display) this.xsumGuides[i].setCssStyles({ display: "none" });
    }
    for (let i = h; i < this.xsumHandles.length; i++) {
      if (this.xsumHandles[i].style.display !== "none") this.xsumHandles[i].setCssStyles({ display: "none" });
    }
    for (const [id, el] of this.xsumLabels) if (!shown.has(id) && el.style.display !== "none") el.setCssStyles({ display: "none" });
  }

  /** 括号两个开口到边界节点的虚线；离得很近（本来就看得清）的那头不画 */
  private static crossGuidePath(c: PlacedCross): string {
    const r = (v: number) => round2(v);
    const { x, y, w, h } = c.brace;
    const segs: string[] = [];
    const open = c.side === "left" ? x + w : x;
    const pts: [number, number, number, number][] =
      c.side === "down"
        ? [
            [x, c.guides[0], x, y],
            [x + w, c.guides[1], x + w, y],
          ]
        : [
            [c.guides[0], y, open, y],
            [c.guides[1], y + h, open, y + h],
          ];
    for (const [x1, y1, x2, y2] of pts) {
      if (!Number.isFinite(x1) || !Number.isFinite(y1) || Math.hypot(x2 - x1, y2 - y1) < 16) continue;
      segs.push(`M${r(x1)},${r(y1)} L${r(x2)},${r(y2)}`);
    }
    return segs.join(" ");
  }

  /** 悬停 / 选中跨级概要时，把它括住的节点标出来 */
  private syncCrossCovered(start: MindNode | null): void {
    const c = start ? this.layout?.crosses?.find((x) => x.start === start) : undefined;
    const next = new Set<string>();
    if (c) for (const n of crossCovered(c.a, c.b)) if (this.nodeById.has(n.id)) next.add(n.id);
    for (const id of this.xsumCovered) if (!next.has(id)) this.els.get(id)?.classList.remove("is-xsum-covered");
    // 重排后节点元素可能换过，照样每个都加一遍
    for (const id of next) this.els.get(id)?.classList.add("is-xsum-covered");
    this.xsumCovered = next;
    for (const g of [...this.xsumGuides, ...this.xsumPaths]) g.classList.toggle("is-active", !!c && g.dataset.start === c.start.id);
  }

  private activateCross(start: MindNode | null): void {
    this.activateGroup(null);
    this.select(null, "replace");
    this.activeX = start;
    this.syncRangeHandles();
  }

  private setHoverX(start: MindNode | null): void {
    window.clearTimeout(this.hoverXTimer);
    // 括住的节点只在指针真的停在文字 / 手柄上时标，离开立刻去掉；手柄晚一点藏（见下）
    this.hoverXNow = start;
    this.syncCrossCovered(this.xDragging ?? this.activeX ?? (this.opts.crossHover?.() === false ? null : start));
    if (start) {
      this.hoverX = start;
      this.syncRangeHandles();
      return;
    }
    this.hoverXTimer = window.setTimeout(() => {
      this.hoverX = null;
      this.syncRangeHandles();
    }, 700);
  }

  private createCrossHandle(): HTMLElement {
    const el = createDiv();
    el.className = "mm-range-handle is-cross";
    el.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      this.el.focus({ preventScroll: true });
      if (ev.button !== 0) return;
      const info = this.xsumHandleInfo.get(el);
      if (info && this.opts.editable) this.dragCrossEnd(info.start, info.node);
    });
    el.addEventListener("click", (ev) => ev.stopPropagation());
    el.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    el.addEventListener("pointerenter", () => this.setHoverX(this.xsumHandleInfo.get(el)?.start ?? null));
    el.addEventListener("pointerleave", () => this.setHoverX(null));
    this.nodesEl.append(el);
    return el;
  }

  /** 跨级概要的另一头（id= 那个节点） */
  private crossEnd(start: MindNode): MindNode | null {
    if (!this.doc || !start.xsummary) return null;
    return anchorMap(this.doc.root).get(start.xsummary.to) ?? null;
  }

  /** 两个节点在图上朝同一边（思维导图里都在中心主题右边、或都在左边……） */
  private sameSide(a: MindNode, b: MindNode): boolean {
    const side = (n: MindNode) => {
      for (let c: MindNode | null = n; c; c = c.parent) {
        const p = this.layout?.placed.get(c.id);
        if (p) return p.side === "tree" ? "right" : p.side;
      }
      return null;
    };
    const sa = side(a);
    return !!sa && sa === side(b) && (sa === "right" || sa === "left" || sa === "down");
  }

  /** 这两头能不能做成跨级概要；不能就给出原因（菜单、提示里用） */
  private crossWhy(a: MindNode, b: MindNode): string | null {
    const p = crossProblem(a, b, this.baseStructure());
    if (p === "root") return t("why.rootSummary");
    if (p === "topic") return t("why.crossTopic");
    if (p === "float") return t("why.crossFloat");
    if (p === "structure") return t("why.crossStructure");
    if (p === "same") return null;
    if (!this.sameSide(a, b)) return t("why.crossSide");
    return null;
  }

  /**
   * 选中的节点不在同一个父节点下：括成一个跨级概要，从图上最前面的一个括到最后面的一个
   * （中间夹着的也括进去）。加完直接进入编辑文字
   */
  private addCrossToSelected(): void {
    if (!this.doc) return;
    const order = new Map<MindNode, number>();
    walkMap(this.doc.root, (n) => order.set(n, order.size));
    const picked = [...this.selected].filter((n) => n.parent && !isSummaryTopic(n) && order.has(n)).sort((x, y) => order.get(x)! - order.get(y)!);
    if (picked.length < 2) return;
    let a = picked[0];
    let b = picked[picked.length - 1];
    const why = this.crossWhy(a, b);
    if (why) {
      this.opts.host?.notice?.(why);
      return;
    }
    // 概要写在前面那一头上；它已经有一个跨级概要了就写在后面那一头
    if (a.xsummary) [a, b] = [b, a];
    if (a.xsummary) {
      this.opts.host?.notice?.(t("why.crossBusy"));
      return;
    }
    b.anchor ??= this.newRelId();
    a.xsummary = { to: b.anchor, text: "" };
    this.render();
    this.editSummary(a, true, true);
  }

  private crossMenuEntries(start: MindNode): MenuEntry[] {
    const more = this.crossResizeTarget(start, true);
    const less = this.crossResizeTarget(start, false);
    return [
      { title: t("menu.editSummary"), icon: "type", run: () => this.editSummary(start, false, true) },
      // 跨级概要还不能挂子主题（2026-12-09 定：先不做），放一项灰的说明原因，免得用户以为是漏了
      { title: t("menu.addSummaryTopic"), icon: "corner-down-right", disabled: true, why: t("why.crossNoTopic"), run: () => {} },
      { title: t("menu.extendRange"), icon: "unfold-vertical", disabled: !more, why: t("why.crossRangeEnd"), run: () => more && this.resizeCross(start, more) },
      { title: t("menu.shrinkRange"), icon: "fold-vertical", disabled: !less, why: t("why.crossRangeOne"), run: () => less && this.resizeCross(start, less) },
      { title: t("menu.addRel"), icon: "spline", run: () => this.startRel({ kind: "xsummary", node: start }) },
      { title: t("menu.removeSummary"), icon: "x", run: () => this.removeCross(start) },
    ];
  }

  /**
   * 跨级概要「多括 / 少括一个」：前面那头不动，后面那头沿图上的顺序挪一个。
   * 多括：后面那头的分支之后第一个能括的节点；少括：往回找，跳过后面那头的上级（换成上级反而括得更多）。
   * 只认看得见的节点；挪不了返回 null
   */
  private crossResizeTarget(start: MindNode, grow: boolean): MindNode | null {
    const end = this.crossEnd(start);
    if (!end || !this.doc) return null;
    const order: MindNode[] = [];
    walkMap(this.doc.root, (n) => order.push(n));
    const idx = new Map(order.map((n, i) => [n, i]));
    if (!idx.has(start) || !idx.has(end)) return null;
    const [top, bottom] = idx.get(start)! <= idx.get(end)! ? [start, end] : [end, start];
    const ok = (n: MindNode) =>
      !!this.layout?.placed.has(n.id) && !!n.parent && !isSummaryTopic(n) && n !== top && !isAncestor(n, top) && !isAncestor(top, n) && !this.crossWhy(top, n);
    if (grow) {
      let last = idx.get(bottom)!;
      walkMap(bottom, (m) => (last = Math.max(last, idx.get(m) ?? last)));
      for (let i = last + 1; i < order.length; i++) if (ok(order[i])) return order[i];
      return null;
    }
    for (let i = idx.get(bottom)! - 1; i > idx.get(top)!; i--) {
      const n = order[i];
      if (!isAncestor(n, bottom) && ok(n)) return n;
    }
    return null;
  }

  /** 把跨级概要后面那头换成 nb（前面那头不动）；概要照旧写在前面那头，那头已经带着别的跨级概要时写在 nb 上 */
  private resizeCross(start: MindNode, nb: MindNode): void {
    if (!this.opts.editable || !this.doc || !start.xsummary) return;
    const end = this.crossEnd(start);
    if (!end) return;
    const order = new Map<MindNode, number>();
    walkMap(this.doc.root, (n) => order.set(n, order.size));
    const top = (order.get(start) ?? 0) <= (order.get(end) ?? 0) ? start : end;
    const x = start.xsummary;
    start.xsummary = undefined;
    let [a, b] = [top, nb];
    if (a.xsummary) [a, b] = [b, a];
    if (a.xsummary) {
      start.xsummary = x;
      this.opts.host?.notice?.(t("why.crossBusy"));
      return;
    }
    b.anchor ??= this.newRelId();
    a.xsummary = { ...x, to: b.anchor };
    this.activeX = a;
    this.pruneRels();
    this.render();
    this.notify();
  }

  removeCross(start: MindNode): void {
    if (!this.opts.editable || !start.xsummary) return;
    start.xsummary = undefined;
    if (this.activeX === start) this.activeX = null;
    this.pruneRels();
    this.render();
    this.notify();
  }

  /**
   * 拖跨级概要一头的手柄：另一头不动，这一头落到指针下（或最近）的节点上。
   * 拖的时候实时重排，松手才写回；落不上去的节点（中心主题、分在另一边……）跳过
   */
  private dragCrossEnd(start0: MindNode, shown: MindNode): void {
    if (!this.doc || !start0.xsummary) return;
    if (this.editing) this.commitEdit();
    let start = start0;
    const end0 = this.crossEnd(start);
    if (!end0) return;
    // 手柄这一头是起点还是终点（折叠时手柄落在看得见的上级上）
    const movingStart = shown === start || isAncestor(shown, start);
    const fixed = movingStart ? end0 : start;
    let moving = movingStart ? start : end0;
    const doc = this.el.ownerDocument;
    let changed = false;
    this.xDragging = start;
    this.activeX = start;
    const horizontal = this.layout?.crosses?.find((c) => c.start === start)?.side === "down";
    const dragCls = horizontal ? "is-range-dragging-h" : "is-range-dragging";
    this.el.classList.add(dragCls);
    const pick = (wx: number, wy: number): MindNode | null => {
      let best: MindNode | null = null;
      let bestD = 40 / this.k;
      for (const p of this.layout?.placed.values() ?? []) {
        // 指针就在某个节点上：只认它（落不上去的，比如中心主题，就是不动），不去找旁边的
        if (wx >= p.x && wx <= p.x + p.w && wy >= p.y && wy <= p.y + p.h) return p.node === fixed || !p.node.parent ? null : p.node;
      }
      for (const p of this.layout?.placed.values() ?? []) {
        const n = p.node;
        if (n === fixed || !n.parent) continue;
        const dx = Math.max(p.x - wx, 0, wx - (p.x + p.w));
        const dy = Math.max(p.y - wy, 0, wy - (p.y + p.h));
        const d = Math.hypot(dx, dy);
        if (d < bestD) {
          bestD = d;
          best = n;
        }
      }
      return best;
    };
    const origTo = start.xsummary!.to;
    const move = (ev: PointerEvent) => {
      const w = this.toWorld(ev.clientX, ev.clientY);
      const n = pick(w.x, w.y);
      if (!n || n === moving || this.crossWhy(n, fixed)) return;
      if (movingStart) {
        if (n.xsummary) return;
        n.xsummary = start.xsummary;
        start.xsummary = undefined;
        start = n;
        this.xDragging = n;
        this.activeX = n;
      } else {
        n.anchor ??= this.newRelId();
        start.xsummary!.to = n.anchor;
      }
      moving = n;
      changed = true;
      this.render();
    };
    const up = (ev: PointerEvent) => {
      doc.removeEventListener("pointermove", move);
      doc.removeEventListener("pointerup", up);
      doc.removeEventListener("pointercancel", up);
      // 松手的地方落不上去（空白处、中心主题、分在另一边的节点……）：回到拖之前，路上经过的节点不算
      const w = this.toWorld(ev.clientX, ev.clientY);
      const at = ev.type === "pointerup" ? pick(w.x, w.y) : null;
      if (changed && (!at || at !== moving)) {
        if (movingStart && start !== start0) {
          start0.xsummary = start.xsummary;
          start.xsummary = undefined;
          start = start0;
        }
        if (start.xsummary) start.xsummary.to = origTo;
        changed = false;
        // 路上临时给节点加的 id 去掉
        this.pruneRels();
        this.render();
      }
      this.xDragging = null;
      this.activeX = start;
      this.el.classList.remove(dragCls);
      if (changed) {
        this.pruneRels();
        this.render();
        this.notify();
      }
      this.syncRangeHandles();
    };
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerup", up);
    doc.addEventListener("pointercancel", up);
    this.syncRangeHandles();
  }

  /**
   * 删节点前：跨级概要被删掉的那一头挪到括号里剩下的节点上（按图上的顺序，从这一头往里找第一个还在、还能括的），
   * 括号里一个都不剩就整个去掉。keepChildren：只删节点本身、子节点留着
   */
  private retargetCrosses(victims: MindNode[], keepChildren: boolean): void {
    if (!this.doc) return;
    const order: MindNode[] = [];
    walkMap(this.doc.root, (n) => order.push(n));
    if (!order.some((n) => n.xsummary)) return;
    const index = new Map(order.map((n, i) => [n, i]));
    const doomed = (n: MindNode) => victims.some((v) => v === n || (!keepChildren && isAncestor(v, n)));
    const anchors = anchorMap(this.doc.root);
    const lastIn = (n: MindNode) => {
      let k = index.get(n)!;
      walkMap(n, (m) => (k = Math.max(k, index.get(m) ?? k)));
      return k;
    };
    for (const start of order.filter((n) => n.xsummary)) {
      const end = anchors.get(start.xsummary!.to);
      if (!end || !index.has(end)) continue;
      const ds = doomed(start);
      const de = doomed(end);
      if (!ds && !de) continue;
      const [top, bottom] = index.get(start)! <= index.get(end)! ? [start, end] : [end, start];
      const lo = index.get(top)!;
      const hi = lastIn(bottom);
      const ok = (n: MindNode, other: MindNode) => !doomed(n) && n !== other && !!n.parent && !this.crossWhy(n, other);
      let nt: MindNode | null = doomed(top) ? null : top;
      let nb: MindNode | null = doomed(bottom) ? null : bottom;
      if (!nt && nb) for (let i = lo; i <= hi && !nt; i++) if (ok(order[i], nb)) nt = order[i];
      if (!nb && nt) for (let i = hi; i >= lo && !nb; i--) if (ok(order[i], nt) && !isAncestor(order[i], nt)) nb = order[i];
      const x = start.xsummary!;
      start.xsummary = undefined;
      if (!nt || !nb) continue;
      // 概要写在原来写它的那一头（还在的话），不然写在新的前面那一头
      const owner = !doomed(start) ? start : nt.xsummary ? nb : nt;
      const other = owner === nt ? nb : nt;
      if (owner.xsummary) continue;
      other.anchor ??= this.newRelId();
      owner.xsummary = { ...x, to: other.anchor };
    }
  }

  // ---------- 标注 ----------

  /** 布局前把要显示的标注气泡建好（布局要量它的尺寸）；隐藏时只建临时浮出的那一条 */
  private syncCallouts(base: MindNode): void {
    const need = new Set<string>();
    // 表格的格子、框图的卡片挨在一起，放不下标注（第一期不画）
    const show = (n: MindNode) => n.callout !== undefined && (!this.calloutsHidden || this.peekCallout === n || this.editingCallout === n) && !this.inTable(n) && !this.panelRole.has(n);
    const visit = (n: MindNode) => {
      if (show(n)) {
        need.add(n.id);
        let el = this.calloutEls.get(n.id);
        if (!el) {
          el = this.createCallout();
          this.calloutEls.set(n.id, el);
        }
        this.calloutNode.set(el, n);
        if (this.editingCallout !== n) this.renderCalloutText(el, n.callout ?? "");
        el.classList.toggle("is-peek", this.calloutsHidden);
      }
      for (const c of visibleChildren(n)) visit(c);
      for (const t of visibleTopics(n)) visit(t);
    };
    visit(base);
    for (const [id, el] of this.calloutEls) {
      if (need.has(id)) continue;
      el.remove();
      this.calloutEls.delete(id);
    }
  }

  /** 一行一个块，每行按行内 Markdown 渲染（链接、加粗、公式、标签） */
  private renderCalloutText(el: HTMLElement, text: string): void {
    if (el.dataset.raw === text) return;
    el.dataset.raw = text;
    const box = el.querySelector<HTMLElement>(".mm-callout-text")!;
    box.empty();
    for (const line of text.split("\n")) renderInline(box.createDiv({ cls: "mm-callout-line" }), line || "\u200b", this.summaryInlineOptions());
  }

  private createCallout(): HTMLElement {
    const el = createDiv();
    el.className = "mm-callout";
    el.createDiv({ cls: "mm-callout-text" });
    // 和概要文字一样不参与画布拖拽；单击选中它所在的节点，双击编辑
    el.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const n = this.calloutNode.get(el);
      if (!n || this.editingCallout === n) return;
      this.select(n);
      this.positionNodebar();
    });
    el.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      const n = this.calloutNode.get(el);
      if (n && this.opts.editable && this.editingCallout !== n) this.editCallout(n, { x: ev.clientX, y: ev.clientY });
    });
    el.addEventListener("contextmenu", (ev) => {
      if (this.nativeTextMenu(ev)) return ev.stopPropagation();
      ev.preventDefault();
      ev.stopPropagation();
      const n = this.calloutNode.get(el);
      if (!n || this.editingCallout === n || !this.opts.editable) return;
      this.showContextMenu(
        [
          { title: t("menu.editCallout"), icon: "pencil", run: () => this.editCallout(n) },
          { title: t("menu.calloutColor"), icon: "palette", submenu: this.calloutColorEntries(n) },
          { title: t("menu.removeCallout"), icon: "x", run: () => this.removeCallout(n) },
        ],
        ev,
      );
    });
    this.nodesEl.append(el);
    return el;
  }

  private calloutColorEntries(node: MindNode): MenuEntry[] {
    const entry = (color: string | null): MenuEntry => ({
      title: color ? colorLabel(color) : t("canvas.clearColor"),
      icon: color ? "circle" : "circle-off",
      swatch: color ? this.swatchCss(color) : undefined,
      checked: (node.calloutColor ?? null) === color,
      run: () => this.setCalloutColor(node, color),
    });
    return [entry(null), ...this.nodeColors().map(entry)];
  }

  setCalloutColor(node: MindNode, color: string | null): void {
    if (!this.opts.editable || node.callout === undefined || (node.calloutColor ?? null) === color) return;
    node.calloutColor = color ?? undefined;
    this.render();
    this.notify();
  }

  /** 尖角：气泡边上一段短底边收到节点边上的一个点，填分支色 */
  private static calloutTail(c: { x: number; y: number; w: number; h: number; dir: PlacedCallout["dir"] }, p: Placed): string {
    const r = (v: number) => round2(v);
    if (c.dir === "right") {
      const y = c.y + Math.min(c.h, p.h) / 2;
      const bx = c.x + 1;
      return `M${r(bx)},${r(y - 5)} L${r(bx)},${r(y + 5)} L${r(p.x + p.w + 2)},${r(y)} Z`;
    }
    const lo = Math.max(c.x, p.x);
    const hi = Math.min(c.x + c.w, p.x + p.w);
    const x = hi > lo ? (lo + hi) / 2 : p.x + p.w / 2;
    const by = c.y + c.h - 1;
    // 离得远（气泡放到了整个分支上方）时底边收窄，像一根细线指回节点，不然是一根粗黑的刺
    const half = p.y - by > 30 ? 2 : 5;
    return `M${r(x - half)},${r(by)} L${r(x + half)},${r(by)} L${r(x)},${r(p.y - 2)} Z`;
  }

  private drawCallouts(): void {
    const layout = this.layout!;
    const list: { node: MindNode; x: number; y: number; w: number; h: number; dir: PlacedCallout["dir"] }[] = [...layout.callouts];
    // 隐藏时临时浮出的一条：不占位置，直接浮在节点上方
    const peek = this.calloutsHidden ? (this.editingCallout ?? this.peekCallout) : null;
    if (peek) {
      const p = layout.placed.get(peek.id);
      const el = this.calloutEls.get(peek.id);
      if (p && el) list.push({ node: peek, x: p.x, y: p.y - CALLOUT_GAP - el.offsetHeight, w: el.offsetWidth, h: el.offsetHeight, dir: "up" });
    }
    let i = 0;
    for (const c of list) {
      const el = this.calloutEls.get(c.node.id);
      const p = layout.placed.get(c.node.id);
      if (!el || !p) continue;
      const branch = this.branchById.get(c.node.id);
      // 设了填充色：边框、尖角都用这个颜色；没设还是分支色描边
      const fill = c.node.calloutColor;
      const fillVar = !fill ? "" : (COLOR_NAMES as readonly string[]).includes(fill) ? `var(--mm-c-${fill})` : fill;
      const color = fillVar || (branch !== undefined ? `var(--mm-branch-${branch})` : "");
      if (el.style.getPropertyValue("--mm-callout-color") !== color) el.style.setProperty("--mm-callout-color", color);
      if (el.style.getPropertyValue("--mm-callout-bg") !== fillVar) {
        if (fillVar) el.style.setProperty("--mm-callout-bg", fillVar);
        else el.style.removeProperty("--mm-callout-bg");
      }
      const fg = !fill ? "" : fill.startsWith("#") ? contrastText(fill) : "var(--mm-c-fg)";
      if (el.style.getPropertyValue("--mm-callout-fg") !== fg) {
        if (fg) el.style.setProperty("--mm-callout-fg", fg);
        else el.style.removeProperty("--mm-callout-fg");
      }
      const selTone = fill?.startsWith("#") ? selectionToneOn(fill) : "";
      const selBg = selTone ? `var(--mm-edit-sel-on-${selTone}-bg)` : "";
      const selFg = selTone ? `var(--mm-edit-sel-on-${selTone}-fg)` : "";
      if (el.style.getPropertyValue("--mm-edit-sel-bg") !== selBg) {
        if (selBg) el.style.setProperty("--mm-edit-sel-bg", selBg);
        else el.style.removeProperty("--mm-edit-sel-bg");
      }
      if (el.style.getPropertyValue("--mm-edit-sel-fg") !== selFg) {
        if (selFg) el.style.setProperty("--mm-edit-sel-fg", selFg);
        else el.style.removeProperty("--mm-edit-sel-fg");
      }
      el.classList.toggle("has-color", !!fill);
      el.setCssStyles({ left: `${round2(c.x)}px`, top: `${round2(c.y)}px` });
      let tail = this.calloutTails[i];
      if (!tail) {
        tail = createSvg("path");
        tail.setAttribute("class", "mm-callout-tail");
        this.calloutLayer.append(tail);
        this.calloutTails.push(tail);
      }
      i++;
      this.partOwner.set(tail, c.node.id);
      const d = MindMapCanvas.calloutTail(c, p);
      if (tail.getAttribute("d") !== d) tail.setAttribute("d", d);
      if (tail.style.getPropertyValue("--mm-callout-color") !== color) tail.style.setProperty("--mm-callout-color", color);
      tail.classList.toggle("is-peek", c.node === peek);
      tail.classList.toggle("is-answer-covered", el.classList.contains("is-answer-covered"));
      if (tail.style.display) tail.setCssStyles({ display: "" });
    }
    for (let j = i; j < this.calloutTails.length; j++) {
      if (!this.calloutTails[j].style.display) this.calloutTails[j].setCssStyles({ display: "none" });
    }
  }

  isCalloutsHidden(): boolean {
    return this.calloutsHidden;
  }

  /** 打开别的文件时由宿主按记住的状态设置；不回调、不重画（随后的 setDoc 会画） */
  setCalloutsHidden(hidden: boolean): void {
    this.calloutsHidden = hidden;
    this.peekCallout = null;
  }

  toggleCallouts(): void {
    if (this.editingCallout) return;
    this.calloutsHidden = !this.calloutsHidden;
    this.peekCallout = null;
    this.opts.onCalloutsHiddenChange?.(this.calloutsHidden);
    this.render();
  }

  // ---------- 间隔复习 ----------

  /** 这张图在不在复习里：没加入、整张图、只有几个分支 */
  reviewState(): "none" | "whole" | "branch" {
    if (!this.doc || deckIdOf(this.doc.frontmatter) === null) return "none";
    return reviewBranches(this.doc) ? "branch" : "whole";
  }

  /** 宿主算好了今天的到期数（复习了、换天了）：刷新工具栏的数字和小绿点 */
  refreshReview(): void {
    this.updateReviewButton();
    this.applyReviewDots();
  }

  private updateReviewButton(): void {
    const b = this.reviewButton;
    if (!b) return;
    const on = this.reviewState() !== "none";
    const n = on ? (this.opts.review?.due()?.count ?? 0) : 0;
    // 只读的图没法加入，还没加入时就不显示
    b.classList.toggle("is-hidden", !on && !this.opts.editable);
    b.classList.toggle("is-off", !on);
    const c = b.querySelector<HTMLElement>(".mm-tool-count");
    if (c) c.textContent = n ? String(n) : "";
    this.tip(b, on ? t("canvas.review", { n }) : t("canvas.reviewJoin"), "toolbar");
  }

  /** 工具栏的复习按钮（还没加入复习时）：在按钮下面弹出加入复习的菜单；选中了分支节点时多一项「只把这个分支加入复习」 */
  private showReviewJoinMenu(anchor: HTMLElement): void {
    const node = this.primary ?? this.doc?.root;
    if (!node) return;
    const entries = this.reviewMenu(node);
    if (!entries.length) return;
    const r = anchor.getBoundingClientRect();
    this.showContextMenu(entries, new MouseEvent("contextmenu", { clientX: r.left, clientY: r.bottom + 4 }));
  }

  /** 今天有卡片到期的节点：右上角一个小绿点（设置里可以关） */
  private applyReviewDots(): void {
    if (!this.doc) return;
    const hooks = this.opts.review;
    const ids = hooks && hooks.dots() && this.reviewState() !== "none" ? (hooks.due()?.ids ?? null) : null;
    walkMap(this.doc.root, (n) => {
      const el = this.els.get(n.id);
      if (!el) return;
      const due = !!ids && !!n.reviewId && ids.has(n.reviewId);
      if (el.classList.contains("has-review-due") !== due) el.classList.toggle("has-review-due", due);
    });
  }

  /** 右键「间隔复习 ▸」：按这张图现在的状态给加入、移出、复习这个分支 */
  private reviewMenu(node: MindNode): MenuEntry[] {
    const hooks = this.opts.review;
    if (!hooks || !this.doc) return [];
    const editable = this.opts.editable;
    const state = this.reviewState();
    const out: MenuEntry[] = [];
    const isRoot = node === this.doc.root;
    let inBranch = false;
    for (let p: MindNode | null = node; p; p = p.parent) if (p.review) inBranch = true;
    const studyable = state === "whole" || (state === "branch" && inBranch);
    if (studyable) out.push({ title: t("menu.reviewStudyBranch", { n: hooks.dueIn(pathOf(node)) }), icon: "play", run: () => hooks.study(isRoot ? null : pathOf(node)) });
    if (editable) {
      if (state === "none") {
        out.push({ title: t("menu.reviewJoinAll"), icon: "layers", run: () => this.setReview("all-in", node) });
        if (!isRoot) out.push({ title: t("menu.reviewJoinBranch"), icon: "git-branch", run: () => this.setReview("branch-in", node) });
      } else if (state === "whole") {
        out.push({ title: t("menu.reviewLeaveAll"), icon: "x", run: () => this.setReview("all-out", node) });
      } else {
        if (node.review) out.push({ title: t("menu.reviewLeaveBranch"), icon: "x", run: () => this.setReview("branch-out", node) });
        else if (!inBranch && !isRoot) out.push({ title: t("menu.reviewAddBranch"), icon: "git-branch", run: () => this.setReview("branch-in", node) });
        out.push({ title: t("menu.reviewJoinAll"), icon: "layers", run: () => this.setReview("all-in", node) });
        out.push({ title: t("menu.reviewLeaveAll"), icon: "x", run: () => this.setReview("all-out", node) });
      }
      if (node.reviewId && hooks.suspended(node.reviewId)) out.push({ separator: true }, { title: t("menu.reviewUnsuspend"), icon: "play-circle", run: () => hooks.unsuspend(node.reviewId!) });
    }
    return out;
  }

  /**
   * 加入 / 移出复习：整张图写 frontmatter 的 mindmap-review（牌组 id），只加入分支的再在分支节点写 %%review%%。
   * 移出时卡片的 rv 留着，再加回来排期接着用
   */
  private setReview(how: "all-in" | "branch-in" | "all-out" | "branch-out", node: MindNode): void {
    const doc = this.doc;
    if (!doc || !this.opts.editable) return;
    const clearFlags = (n: MindNode) => {
      n.review = undefined;
      n.children.forEach(clearFlags);
      if (n.summary?.topic) clearFlags(n.summary.topic);
    };
    const ensureDeck = () => {
      if (!deckIdOf(doc.frontmatter)) doc.frontmatter = setFrontmatterValue(doc.frontmatter, REVIEW_KEY, this.opts.review?.previousDeck() ?? newReviewId(new Set()));
    };
    if (how === "all-in") {
      ensureDeck();
      clearFlags(doc.root);
    } else if (how === "branch-in") {
      const whole = this.reviewState() === "whole";
      ensureDeck();
      if (whole) clearFlags(doc.root);
      // 下面已经单独加入的分支并进来
      clearFlags(node);
      node.review = true;
    } else if (how === "all-out") {
      doc.frontmatter = setFrontmatterValue(doc.frontmatter, REVIEW_KEY, null);
      clearFlags(doc.root);
    } else {
      node.review = undefined;
      if (!reviewBranches(doc)) doc.frontmatter = setFrontmatterValue(doc.frontmatter, REVIEW_KEY, null);
    }
    if (how.endsWith("-in")) assignReviewIds(doc);
    this.render();
    this.notify();
    this.opts.review?.changed();
  }

  /** 原地复习开始前：出题的节点还没有 rv（新写的题）就补上，写回文件 */
  ensureReviewIds(): void {
    if (!this.doc || !this.opts.editable) return;
    if (!assignReviewIds(this.doc)) return;
    this.render();
    this.notify();
  }

  /** 命令、文件菜单：整张图加入 / 移出复习（和右键菜单一样，能撤销） */
  setWholeReview(on: boolean): void {
    if (!this.doc) return;
    this.setReview(on ? "all-in" : "all-out", this.doc.root);
  }

  /** 复习时按「编辑」跳回来：按卡片的 rv 找节点（找不到按路径），展开、选中、移到中间 */
  revealReview(reviewId: string | undefined, path: string): boolean {
    if (!this.doc) return false;
    let hit: MindNode | null = null;
    if (reviewId) {
      const find = (n: MindNode) => {
        if (hit) return;
        if (n.reviewId === reviewId) hit = n;
        n.children.forEach(find);
        if (n.summary?.topic) find(n.summary.topic);
      };
      find(this.doc.root);
    }
    if (hit) return this.revealNode(hit);
    return path ? this.revealPathFlash(path) : false;
  }

  private updateHiddenButton(): void {
    const b = this.hiddenButton;
    if (!b || !this.doc) return;
    // 代码块里的脑图没有接这个开关
    if (!this.opts.onToggleHidden) {
      b.classList.add("is-hidden");
      return;
    }
    const shown = !!this.opts.showHidden?.();
    const any = countHidden(this.doc.root) > 0;
    b.classList.toggle("is-hidden", !any && !shown);
    b.classList.toggle("is-active", shown);
    this.tip(b, shown ? t("canvas.hideHidden") : t("canvas.showHidden"), "toolbar");
  }

  /** 右键「在脑图中隐藏」：打上 %%hide%%；没开「显示隐藏的节点」时直接从图里摘掉 */
  hideSelected(): void {
    if (!this.opts.editable || !this.doc) return;
    // 概要主题藏起来就挂不回概要上了（解析时隐藏的不挂），不提供
    const targets = [...this.selected].filter((n) => n.parent && !n.hidden && !isSummaryTopic(n));
    if (!targets.length) return;
    const show = !!this.opts.showHidden?.();
    const next = targets[0].parent!;
    if (!show) {
      handBoxOver(targets);
      handSummaryOver(targets);
    }
    for (const n of targets) {
      if (show) n.hidden = true;
      else hideNode(n, false);
    }
    if (!show) {
      this.select(next.children.find((c) => !targets.includes(c)) ?? next);
      this.opts.host?.notice?.(t("notice.nodesHidden", { count: targets.length }));
    }
    this.render();
    this.notify();
  }

  unhideSelected(): void {
    if (!this.opts.editable) return;
    const targets = [...this.selected].filter((n) => n.hidden);
    for (const n of targets) n.hidden = false;
    if (!targets.length) return;
    this.render();
    this.notify();
  }

  private updateCalloutButton(): void {
    const b = this.calloutButton;
    if (!b || !this.doc) return;
    let any = false;
    walkMap(this.doc.root, (n) => {
      if (n.callout) any = true;
    });
    b.classList.toggle("is-hidden", !any);
    b.classList.toggle("is-active", any && !this.calloutsHidden);
    this.tip(b, this.calloutsHidden ? t("canvas.showCallouts") : t("canvas.hideCallouts"), "toolbar");
  }

  removeCallout(node: MindNode): void {
    if (!this.opts.editable || node.callout === undefined) return;
    node.callout = undefined;
    node.calloutColor = undefined;
    if (this.peekCallout === node) this.peekCallout = null;
    this.render();
    this.notify();
  }

  /** 原地编辑标注（没有就新加一条）：Enter、Esc 提交，Shift+Enter 换行；清空提交等于删除 */
  editCallout(node: MindNode, point?: EditCaretPoint): void {
    if (!this.opts.editable || !this.doc) return;
    if (this.editingCallout === node) return;
    if (node.callout === undefined && this.isFileRoot(node)) return this.fileRootNotice();
    if (this.editing) this.commitEdit();
    this.commitActiveInPlace();
    const isNew = node.callout === undefined;
    const before = node.callout ?? "";
    const initial = resolveInitialEditCaret({
      mode: this.editCaret(),
      point: !isNew && before ? point : undefined,
    });
    const existingEl = this.calloutEls.get(node.id)?.querySelector<HTMLElement>(".mm-callout-text");
    const beforeOrigin = initial.kind === "point" && existingEl ? measureTextOrigin(existingEl) : null;
    if (isNew) node.callout = "";
    this.editingCallout = node;
    this.select(node);
    this.render();
    const box = this.calloutEls.get(node.id);
    const el = box?.querySelector<HTMLElement>(".mm-callout-text");
    if (!box || !el) {
      this.editingCallout = null;
      if (isNew) node.callout = undefined;
      return;
    }
    this.ensureVisible(node);
    delete box.dataset.raw;
    box.classList.add("is-editing");
    const ed = this.editInPlace(el, {
      text: before,
      format: true,
      initialCaret: initial,
      beforeOrigin,
      multiline: true,
      placeholder: t("canvas.calloutPlaceholder"),
      // 文字变了气泡尺寸跟着变，周围的节点要重新让位
      onChange: () => this.reflow(),
      done: (commit, raw) => {
        // 写回文件时引号、%% 会被换掉，这里先换好，画布上看到的和文件里一致
        const text = commit ? calloutFromMarker(calloutToMarker(raw)) : before;
        box.classList.remove("is-editing");
        this.editingCallout = null;
        this.calloutEditor = null;
        this.updateFormatBar();
        node.callout = text || undefined;
        if (!node.callout) node.calloutColor = undefined;
        // 隐藏标注时编辑完留着浮出的那条，方便看结果；点别处再收起
        if (this.calloutsHidden && node.callout) this.peekCallout = node;
        this.render();
        if ((node.callout ?? "") !== before || (isNew && node.callout)) this.notify();
        this.refocus();
      },
    });
    this.calloutEditor = ed;
    // 初始全选时选区在创建编辑框时就给好了，不会触发 onSelect，格式栏要自己叫一次
    if (!isNew && before) {
      const win = this.el.ownerDocument.defaultView ?? window;
      win.requestAnimationFrame(() => {
        if (this.editingCallout === node && this.calloutEditor === ed) this.updateFormatBar();
      });
    }
  }

  /** 大括号：right / tree 尖朝右，left 尖朝左，down 横着、尖朝下，up（组织结构图向上）横着、尖朝上 */
  private static bracePath(s: Pick<PlacedSummary, "brace" | "side">): string {
    const { x, y, w, h } = s.brace;
    const r = (v: number) => round2(v);
    if (s.side === "down" || s.side === "up") {
      const q = Math.min(h / 2, w / 4);
      const ym = y + h / 2;
      const mid = x + w / 2;
      const open = s.side === "down" ? y : y + h;
      const tip = s.side === "down" ? y + h : y;
      return `M${r(x)},${r(open)} Q${r(x)},${r(ym)} ${r(x + q)},${r(ym)} L${r(mid - q)},${r(ym)} Q${r(mid)},${r(ym)} ${r(mid)},${r(tip)} Q${r(mid)},${r(ym)} ${r(mid + q)},${r(ym)} L${r(x + w - q)},${r(ym)} Q${r(x + w)},${r(ym)} ${r(x + w)},${r(open)}`;
    }
    const q = Math.min(w / 2, h / 4);
    const mid = y + h / 2;
    const xm = x + w / 2;
    // 开口那一侧的 x 和尖的 x
    const open = s.side === "left" ? x + w : x;
    const tip = s.side === "left" ? x : x + w;
    return `M${r(open)},${r(y)} Q${r(xm)},${r(y)} ${r(xm)},${r(y + q)} L${r(xm)},${r(mid - q)} Q${r(xm)},${r(mid)} ${r(tip)},${r(mid)} Q${r(xm)},${r(mid)} ${r(xm)},${r(mid + q)} L${r(xm)},${r(y + h - q)} Q${r(xm)},${r(y + h)} ${r(open)},${r(y + h)}`;
  }

  private createSummaryHit(): SVGPathElement {
    const hit = createSvg("path");
    hit.setAttribute("class", "mm-summary-hit");
    hit.addEventListener("pointerenter", () => {
      const start = this.summaryHitInfo.get(hit);
      if (start) this.setHoverGroup(start, "summary");
    });
    hit.addEventListener("pointerleave", () => this.setHoverGroup(null));
    hit.addEventListener("pointerdown", (ev) => {
      if (!this.opts.editable || (ev.button !== 0 && ev.button !== 2)) return;
      ev.stopPropagation();
      if (this.editing) this.commitEdit();
      this.closePopover();
      this.el.focus({ preventScroll: true });
    });
    hit.addEventListener("click", (ev) => {
      const start = this.summaryHitInfo.get(hit);
      if (!start || !this.opts.editable) return;
      ev.stopPropagation();
      if (start.summary?.topic) this.select(start.summary.topic, "replace");
      else if (this.editingSummary !== start) this.activateGroup(start, "summary");
    });
    hit.addEventListener("dblclick", (ev) => {
      const start = this.summaryHitInfo.get(hit);
      if (!start || !this.opts.editable) return;
      ev.stopPropagation();
      if (start.summary?.topic) this.editTopic(start.summary.topic);
      else this.editSummary(start);
    });
    hit.addEventListener("contextmenu", (ev) => {
      const start = this.summaryHitInfo.get(hit);
      if (!start || !this.opts.editable || this.editingSummary === start) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.showContextMenu(this.summaryMenuEntries(start), ev);
    });
    this.summaryLayer.append(hit);
    return hit;
  }

  private drawSummaries(): void {
    const list = this.layout!.summaries;
    // 表格、框图里不画概要：没排进去的文字框藏起来，不然停在左上角
    const shown = new Set(list.map((s) => s.start.id));
    for (const [id, el] of this.summaryLabels) {
      const display = shown.has(id) ? "" : "none";
      if (el.style.display !== display) el.setCssStyles({ display });
    }
    list.forEach((s, i) => {
      let path = this.summaryPaths[i];
      if (!path) {
        path = createSvg("path");
        path.setAttribute("class", "mm-summary-brace");
        this.summaryLayer.append(path);
        this.summaryPaths.push(path);
      }
      this.partOwner.set(path, s.start.id);
      const d = MindMapCanvas.bracePath(s);
      if (path.getAttribute("d") !== d) path.setAttribute("d", d);
      if (path.style.display) path.setCssStyles({ display: "" });
      let hit = this.summaryHits[i];
      if (!hit) {
        hit = this.createSummaryHit();
        this.summaryHits.push(hit);
      }
      this.summaryHitInfo.set(hit, s.start);
      this.partOwner.set(hit, s.start.id);
      hit.dataset.start = s.start.id;
      if (hit.getAttribute("d") !== d) hit.setAttribute("d", d);
      if (hit.style.display) hit.setCssStyles({ display: "" });
      if (!s.label) return;
      const el = this.summaryLabels.get(s.start.id);
      if (!el) return;
      if (el.dataset.side !== s.side) el.dataset.side = s.side;
      el.setCssStyles({ left: `${round2(s.label.x)}px`, top: `${round2(s.label.y)}px` });
    });
    for (let i = list.length; i < this.summaryPaths.length; i++) {
      if (!this.summaryPaths[i].style.display) this.summaryPaths[i].setCssStyles({ display: "none" });
    }
    for (let i = list.length; i < this.summaryHits.length; i++) {
      if (!this.summaryHits[i].style.display) this.summaryHits[i].setCssStyles({ display: "none" });
    }
  }

  /** node 所在概要的起始节点 */
  private summaryOf(node: MindNode): MindNode | null {
    if (!node.parent || this.isFloating(node)) return null;
    return summaryGroups(this.groupSiblings(node.parent)).get(node.id) ?? null;
  }

  private summaryMenuEntries(start: MindNode): MenuEntry[] {
    const topic = start.summary?.topic;
    if (topic) {
      // 只剩一行字（没有子节点、备注、标注）时才能转回普通概要，转回去不丢东西（关联线会迁到 _sumN）
      const plain = !topic.children.length && !topic.note && topic.callout === undefined;
      return [
        { title: t("menu.editSummary"), icon: "type", run: () => this.editTopic(topic) },
        { title: t("menu.addSummaryTopic"), icon: "corner-down-right", run: () => this.addTopicChild(start) },
        { title: t("menu.pasteChild"), icon: "clipboard-paste", run: () => this.pasteIntoSummary(start) },
        ...this.rangeMenuEntries(start, "summary"),
        { title: t("menu.summaryToText"), icon: "text", disabled: !plain, why: t("why.summaryNotPlain"), run: () => this.topicToText(start) },
        { title: t("menu.removeSummary"), icon: "x", run: () => this.removeSummary(start) },
      ];
    }
    return [
      { title: t("menu.editSummary"), icon: "type", run: () => this.editSummary(start) },
      { title: t("menu.addSummaryTopic"), icon: "corner-down-right", run: () => this.addTopicChild(start) },
      { title: t("menu.pasteChild"), icon: "clipboard-paste", run: () => this.pasteIntoSummary(start) },
      ...this.rangeMenuEntries(start, "summary"),
      { title: t("menu.addRel"), icon: "spline", run: () => this.startRel({ kind: "summary", node: start }) },
      { title: t("menu.removeSummary"), icon: "x", run: () => this.removeSummary(start) },
    ];
  }

  /** 概要的右键菜单（手机上长按）里的「粘贴」：粘到这个概要后面 */
  private pasteIntoSummary(start: MindNode): void {
    this.select(null);
    this.activeGroup = start;
    if (!start.summary?.topic) this.summaryLabels.get(start.id)?.classList.add("is-active");
    void this.pasteFromClipboard();
  }

  private editTopic(topic: MindNode): void {
    this.select(topic);
    this.startEdit(topic);
  }

  /**
   * 给概要加子主题（XMind 的概要主题）：普通概要先把文字变成一个节点（概要主题），再在它下面加一个子节点进入编辑。
   * 写回时概要主题是被括住的最后一个兄弟后面的一项，见 Summary.topic
   */
  addTopicChild(start: MindNode): void {
    if (!this.opts.editable || !this.doc || !start.summary) return;
    if (this.editing) this.commitEdit();
    const prev = !start.summary.topic ? { ...start.summary } : null;
    const topic = this.ensureSummaryTopic(start);
    if (!topic) return;
    if (topic.folded) topic.folded = false;
    const child = addChild(topic, this.doc.style, "");
    this.activateGroup(null);
    this.select(child);
    this.render();
    this.startEdit(child, true);
    if (prev && this.editing === child) this.pendingTopicRevert = { start, topic, prev };
    this.followSelection(child);
  }

  /** 概要的概要主题；普通概要先把文字变成一个节点（概要主题）再给出来。往概要后面挂节点（加子主题、粘贴、拖进来）都走这里 */
  private ensureSummaryTopic(start: MindNode): MindNode | null {
    if (!this.doc || !start.summary) return null;
    let topic = start.summary.topic;
    if (!topic) {
      const oldSum = start.summary;
      topic = createNode({ parent: start.parent, text: mapLines(unquoteMarkerHtml(oldSum.text), this.opts.keepEdgeSpaces?.() ? edgeSpacesToNbsp : (l) => l.trim()) || t("canvas.summaryDefault") });
      if (oldSum.rels?.length) topic.rels = oldSum.rels;
      if (oldSum.anchor && this.isAnchorTargeted(oldSum.anchor)) {
        const nextId = this.newRelId("r");
        topic.anchor = nextId;
        this.retargetAnchor(oldSum.anchor, nextId);
      }
      start.summary = { span: oldSum.span, raw: oldSum.raw, text: "", topic };
      fixTopics(this.doc.root);
    }
    return topic;
  }

  /**
   * 粘贴、插图片落到哪个节点下：选中的节点；没选节点、选中的是一个概要（点了概要文字）时，落到这个概要后面
   * （普通概要先变成概要主题）；都没有就是中心主题
   */
  private pasteTarget(): MindNode | null {
    if (this.primary) return this.primary;
    const g = this.activeGroup;
    if (g?.summary && (g.summary.topic || this.summaryLabels.get(g.id)?.classList.contains("is-active"))) {
      const topic = this.ensureSummaryTopic(g);
      if (topic) {
        this.activateGroup(null);
        return topic;
      }
    }
    return this.doc?.root ?? null;
  }

  /** 概要主题只剩一行字时转回普通概要（文字写进标记，关联线迁到 _sumN） */
  topicToText(start: MindNode): void {
    const g = start.summary;
    const topic = g?.topic;
    if (!this.opts.editable || !g || !topic || topic.children.length || topic.note || topic.callout !== undefined) return;
    const next: Summary = { span: g.span, raw: g.raw, text: summaryToMarker(mapLines(topic.text, edgeNbspToSpaces)), width: topic.width };
    const targeted = !!topic.anchor && this.isAnchorTargeted(topic.anchor);
    if (topic.rels?.length || targeted) {
      const sumId = this.newRelId("_sum");
      next.anchor = sumId;
      if (topic.rels?.length) next.rels = topic.rels;
      if (targeted && topic.anchor) this.retargetAnchor(topic.anchor, sumId);
    }
    start.summary = next;
    topic.topicOf = undefined;
    topic.parent = null;
    this.pruneRels();
    this.select(null);
    this.render();
    this.notify();
  }

  /** 给选中的节点加概要：同一父节点下相邻的合成一个；已在概要里的跳过。加完直接进入编辑文字 */
  addSummaryToSelected(): void {
    if (!this.opts.editable) return;
    // 选的节点分在几个父节点下：做跨级概要。已经在普通概要里的节点也算——跨级概要的括号画在外侧，
    // 和里面的普通概要不冲突（以前先把它们剔掉，剩一个父节点就悄悄只给另一头加了普通概要，2026-12-09）
    if (this.selectionCrossesParents()) {
      this.addCrossToSelected();
      return;
    }
    if (this.selectionSpansSideGroups(this.selected)) {
      this.opts.host?.notice?.(t("why.summaryMixedSide"));
      return;
    }
    const byParent = new Map<MindNode, number[]>();
    for (const n of this.selected) {
      if (!n.parent || this.summaryOf(n) || this.isFloating(n) || isSummaryTopic(n)) continue;
      const arr = byParent.get(n.parent) ?? [];
      arr.push(n.parent.children.indexOf(n));
      byParent.set(n.parent, arr);
    }
    if (!byParent.size) return;
    let first: MindNode | null = null;
    for (const [parent, idx] of byParent) {
      idx.sort((a, b) => a - b);
      // 选的不连续（甲一、甲三）：合成一个，从第一个括到最后一个，中间没选的也括进去（B 站反馈 2026-12-05）。
      // 中间有已经在别的概要里的、浮动的节点时括不进去，还是按连续的段各做一个
      const lo = idx[0];
      const hi = idx[idx.length - 1];
      const span = parent.children.slice(lo, hi + 1);
      const group0 = this.sideGroupOf(parent.children[lo]);
      if (span.every((c) => !this.summaryOf(c) && !this.isFloating(c) && !isSummaryTopic(c) && this.sideGroupOf(c) === group0)) {
        const start = parent.children[lo];
        start.summary = { span: hi - lo + 1, text: "" };
        first ??= start;
        continue;
      }
      for (let i = 0; i < idx.length; ) {
        let j = i;
        while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
        const start = parent.children[idx[i]];
        start.summary = { span: idx[j] - idx[i] + 1, text: "" };
        first ??= start;
        i = j + 1;
      }
    }
    this.render();
    if (first) this.editSummary(first, true);
  }

  // ---------- 同级编号 ----------

  /** 这组子节点能不能编号：用文件名当中心主题时，它下面的标题没处记 %%num%%，只有列表子节点才行 */
  private canNumber(parent: MindNode): boolean {
    if (parent !== this.doc?.root || this.doc.rootFromHeading) return true;
    return !allChildren(parent).some((c) => c.kind === "heading");
  }

  /**
   * 给选中节点所在的几组同级加上 / 取消编号。on 不给时：有一组没编号就全加，都编了就全取消。
   * 取消时列表子节点的有序项目符号换回普通的
   */
  toggleNumbering(on?: boolean): void {
    if (!this.opts.editable || !this.selected.size) return;
    const parents = new Set<MindNode>();
    for (const n of this.selected) if (n.parent && !isSummaryTopic(n) && this.canNumber(n.parent)) parents.add(n.parent);
    if (!parents.size) return;
    const next = on ?? [...parents].some((p) => !p.numbered);
    let changed = false;
    for (const p of parents) {
      // 已经编号了、但每项还带着手打的序号（「1. 1. 一」）：这次点击先把手打的去掉，编号留着
      if (!next && p.numbered && stripTypedNumbers(p)) changed = true;
      else changed = this.setNumbered(p, next) || changed;
    }
    if (!changed) return;
    this.render();
    this.reflow();
    this.notify();
  }

  private setNumbered(parent: MindNode, on: boolean): boolean {
    if (!!parent.numbered === on) return false;
    parent.numbered = on || undefined;
    if (!on) parent.numStyle = undefined;
    // 已经手打了「1. 2. 3.」的一组，打开编号顺手把手打的去掉，不然会变成「1. 1. 一」
    if (on) stripTypedNumbers(parent);
    if (!on) for (const c of allChildren(parent)) if (c.kind === "list" && orderedBullet(c.bullet)) c.bullet = "";
    return true;
  }

  /** 编号样式作用的那组：节点所在的同级；中心主题、自由主题没有同级，是它的子节点 */
  private numberGroupOf(n: MindNode): MindNode {
    return n.parent && !this.isFloating(n) ? n.parent : n;
  }

  private numberGroups(nodes: Iterable<MindNode>): MindNode[] {
    const out = new Set<MindNode>();
    for (const n of nodes) {
      if (isSummaryTopic(n)) continue;
      const g = this.numberGroupOf(n);
      if (this.canNumber(g) && this.canStyleNumbers(g)) out.add(g);
    }
    return [...out];
  }

  /** 编号样式写在父节点的标记里：用文件名当中心主题时它没有自己的一行，记不下样式 */
  private canStyleNumbers(parent: MindNode): boolean {
    return parent !== this.doc?.root || !!this.doc.rootFromHeading;
  }

  /**
   * 选中节点那组同级（选中中心主题时是它的子节点）换成某种编号样式，没编号的顺带打开。
   * 层级编号连下面各级一起编（1 → 1.1 → 1.1.1）：下级已经有的样式去掉，跟着用层级编号
   */
  setNumberStyle(style: NumStyle, nodes: Iterable<MindNode> = this.selected): void {
    if (!this.opts.editable || !this.doc) return;
    if (this.editing) this.commitEdit();
    const groups = this.numberGroups(nodes);
    if (!groups.length) return;
    let changed = false;
    for (const g of groups) {
      changed = this.setNumbered(g, true) || changed;
      // 默认样式不写进文件；上一级是层级编号时，要写 num=1 才能盖住
      const want = style === "1" && !inheritsHierarchy(g) ? undefined : style === "1.1" && inheritsHierarchy(g) ? undefined : style;
      if (g.numStyle !== want) {
        g.numStyle = want;
        changed = true;
      }
      if (style !== "1.1") continue;
      walkMap(g, (d) => {
        if (d === g || !d.children.some((c) => !isSummaryTopic(c) && !c.float)) return;
        if (isSummaryTopic(d) || d.float) return;
        if (d.numStyle) {
          d.numStyle = undefined;
          changed = true;
        }
        changed = this.setNumbered(d, true) || changed;
      });
    }
    if (!changed) return;
    this.render();
    this.reflow();
    this.notify();
  }

  /** 选中节点的子节点编号：有一个没编号就都打开，都编了就都取消 */
  toggleChildNumbering(on?: boolean, nodes: Iterable<MindNode> = this.selected): void {
    if (!this.opts.editable || !this.doc) return;
    if (this.editing) this.commitEdit();
    const parents = [...nodes].filter((n) => n.children.some((c) => !isSummaryTopic(c) && !c.float) && this.canNumber(n));
    if (!parents.length) return;
    const next = on ?? parents.some((p) => !p.numbered);
    let changed = false;
    for (const p of parents) changed = this.setNumbered(p, next) || changed;
    if (!changed) return;
    this.render();
    this.reflow();
    this.notify();
  }

  /** 右键菜单「编号」的二级菜单：同级编号开关、子节点编号开关、各种样式 */
  private numberingMenu(node: MindNode): MenuEntry[] {
    const group = this.numberGroupOf(node);
    const out: MenuEntry[] = [];
    if (group !== node) {
      const on = !!group.numbered;
      out.push({ title: this.withKeys(t("menu.numberSiblings"), "toggle-numbering", false), icon: "list-ordered", checked: on, disabled: !this.canNumber(group), why: t("why.numberHeadings"), run: () => this.toggleNumbering(!on) });
    }
    const kids = node.children.some((c) => !isSummaryTopic(c) && !c.float);
    const kidsOn = !!node.numbered;
    out.push({
      title: this.withKeys(t("menu.numberChildren"), "toggle-child-numbering", false),
      icon: "list-tree",
      checked: kidsOn,
      disabled: !kids || !this.canNumber(node),
      why: !kids ? t("why.noNumberChildren") : t("why.numberHeadings"),
      run: () => this.toggleChildNumbering(!kidsOn, [node]),
    });
    out.push({ separator: true });
    const styleOk = this.canNumber(group) && this.canStyleNumbers(group);
    const current = group.numbered ? numStyleOf(group) : null;
    for (const st of NUM_STYLES) {
      out.push({
        title: this.withKeys(t(NUM_STYLE_LABELS[st]), `numbering-style-${NUM_STYLE_IDS[st]}`, false),
        checked: current === st,
        disabled: !styleOk,
        why: this.canNumber(group) ? t("why.numberStyleFileRoot") : t("why.numberHeadings"),
        run: () => this.setNumberStyle(st, [node]),
      });
    }
    return out;
  }

  /** 菜单项后面带上命令现在绑的快捷键；没绑就不带。fallback：宿主没给 commandKeys 时显示的默认键 */
  private withKeys(title: string, id: string, fallback: string | false): string {
    const keys = this.opts.commandKeys ? this.opts.commandKeys(id) : fallback || null;
    return keys ? `${title}  ${keys}` : title;
  }

  /** 选中的节点分在不止一个父节点下（不算根、自由主题、概要主题）：加概要就是跨级概要 */
  private selectionCrossesParents(): boolean {
    const parents = new Set<MindNode>();
    for (const n of this.selected) if (n.parent && !this.isFloating(n) && !isSummaryTopic(n)) parents.add(n.parent);
    return parents.size > 1;
  }

  /** 命令：选中的有在概要里的就移除，否则加；跨了父节点时总是加跨级概要（别把里面的普通概要删了） */
  toggleSummaryOnSelected(): void {
    if (!this.opts.editable || !this.selected.size) return;
    if (this.selectionCrossesParents()) {
      this.addSummaryToSelected();
      return;
    }
    const starts = new Set<MindNode>();
    for (const n of this.selected) {
      const s = this.summaryOf(n);
      if (s) starts.add(s);
    }
    if (!starts.size) {
      this.addSummaryToSelected();
      return;
    }
    let prune = false;
    for (const s of starts) {
      const topic = s.summary?.topic;
      if (topic) {
        for (const n of [...this.selected]) if (n === topic || isAncestor(topic, n)) this.selected.delete(n);
        if (this.primary && !this.selected.has(this.primary)) this.primary = [...this.selected][0] ?? null;
        topic.topicOf = undefined;
        topic.parent = null;
        prune = true;
      } else if (s.summary?.anchor || s.summary?.rels?.length) {
        prune = true;
      }
      if (this.activeGroup === s && this.activeKind === "summary") this.activeGroup = null;
      s.summary = undefined;
    }
    if (prune) this.pruneRels();
    this.render();
    this.notify();
  }

  removeSummary(start: MindNode): void {
    if (!this.opts.editable || !start.summary) return;
    const topic = start.summary.topic;
    const linked = !!start.summary.anchor || !!start.summary.rels?.length;
    start.summary = undefined;
    if (this.activeGroup === start && this.activeKind === "summary") this.activeGroup = null;
    if (topic) {
      // 连同概要主题的子树一起去掉：选中在里面的取消，连到里面的关联线也去掉
      for (const n of [...this.selected]) if (n === topic || isAncestor(topic, n)) this.selected.delete(n);
      if (this.primary && !this.selected.has(this.primary)) this.primary = [...this.selected][0] ?? null;
      topic.topicOf = undefined;
      topic.parent = null;
      this.pruneRels();
    } else if (linked) {
      this.pruneRels();
    }
    this.render();
    this.notify();
  }

  /** 原地编辑概要文字。isNew：刚加上的，按 Esc 或清空就当没加。cross：跨级概要 */
  editSummary(start: MindNode, isNew = false, cross = false): void {
    const g = () => (cross ? start.xsummary : start.summary);
    if (!this.opts.editable || !g()) return;
    if (cross ? this.editingX === start : this.editingSummary === start) return;
    if (this.editing) this.commitEdit();
    this.commitActiveInPlace();
    const before = g()!.text;
    const label = (cross ? this.xsumLabels : this.summaryLabels).get(start.id);
    const el = label?.querySelector<HTMLElement>(".mm-summary-text");
    if (!label || !el) return;
    if (cross) this.editingX = start;
    else this.editingSummary = start;
    label.classList.remove("is-empty");
    delete label.dataset.raw;
    label.classList.add("is-editing");
    const ed = this.editInPlace(el, {
      // 新加的先给个默认字样并全选，打字直接替换
      text: summaryFromMarker(before) || t("canvas.summaryDefault"),
      selectAll: true,
      // Shift+Enter 换行（存成 <br>），编辑时显示成真换行（zhiqiang 反馈）
      multiline: true,
      format: true,
      // Tab：提交文字，变成概要主题并加一个子主题（和选中概要按 Tab 一样）；跨分支概要没有概要主题
      onTab: cross ? undefined : () => this.addTopicChild(start),
      // 文字变长变短要重新排位置（括号不动，文字跟着尖走）
      onChange: () => this.reflow(),
      done: (commit, raw, esc) => {
        label.classList.remove("is-editing");
        if (cross) this.editingX = null;
        else this.editingSummary = null;
        this.summaryEditing = null;
        this.updateFormatBar();
        const cur = g();
        if (!cur) return;
        // 新加的没打字（还是默认字样）就按 Esc：和新节点一样当没加
        const untouched = isNew && esc && raw === t("canvas.summaryDefault");
        const text = commit && !untouched ? summaryToMarker(raw) : before;
        // 概要就是为了那段文字：清空了（或新加的没打字就按了 Esc）就整个去掉
        if (!text && (commit || isNew || untouched)) {
          if (cross) {
            start.xsummary = undefined;
            if (this.activeX === start) this.activeX = null;
            this.pruneRels();
          } else {
            const linked = !!start.summary?.anchor || !!start.summary?.rels?.length;
            start.summary = undefined;
            if (this.activeGroup === start && this.activeKind === "summary") this.activeGroup = null;
            if (linked) this.pruneRels();
          }
        } else cur.text = text;
        this.render();
        if (isNew || text !== before) this.notify();
        this.refocus();
      },
    });
    this.summaryEditing = { ed, g };
    if (!isNew) {
      const win = this.el.ownerDocument.defaultView ?? window;
      win.requestAnimationFrame(() => {
        if ((cross ? this.editingX === start : this.editingSummary === start) && this.summaryEditing?.ed === ed) {
          this.updateFormatBar();
        }
      });
    }
  }

  /** 拖概要文字框外侧的竖条改宽度；朝外拖变宽。组织结构图里文字居中，两边一起长，所以按两倍算 */
  private dragSummaryWidth(start: MindNode, el: HTMLElement, handle: HTMLElement, down: PointerEvent, cross = false): void {
    const g = () => (cross ? start.xsummary : start.summary);
    if (!g()) return;
    const side = el.dataset.side;
    const dir = side === "left" ? -1 : 1;
    const factor = side === "down" || side === "up" ? 2 : 1;
    const startW = el.offsetWidth;
    const before = g()!.width;
    handle.setPointerCapture(down.pointerId);
    const move = (ev: PointerEvent) => {
      const cur = g();
      if (!cur) return;
      const dx = ((ev.clientX - down.clientX) / this.k) * dir * factor;
      cur.width = Math.round(Math.max(NODE_MIN_WIDTH, Math.min(NODE_MAX_WIDTH, startW + dx)));
      el.classList.add("has-width");
      el.setCssStyles({ width: `${cur.width}px` });
      this.reflow();
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      const cur = g();
      if (cur && cur.width !== before) this.notify();
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  }

  /** 原地编辑外框标题；没有标题时先给个默认字样并全选，清空即去掉标题 */
  editBoxTitle(start: MindNode): void {
    if (!this.opts.editable || !this.hasBox(start)) return;
    if (this.editingBox === start) return;
    if (this.editing) this.commitEdit();
    this.commitActiveInPlace();
    const before = this.boxTitleOf(start);
    if (!before) {
      this.setBoxTitle(start, t("canvas.boxTitleDefault"));
      this.render();
    }
    const el = this.boxTitles.get(this.boxKey(start));
    if (!el) return;
    this.editingBox = start;
    el.classList.add("is-editing");
    this.editInPlace(el, {
      text: this.boxTitleOf(start),
      selectAll: true,
      multiline: false,
      done: (commit, raw) => {
        el.classList.remove("is-editing");
        this.editingBox = null;
        if (!this.hasBox(start)) return;
        const text = commit ? raw.replace(/["%\r\n]/g, "").trim() : before;
        const changed = text !== before;
        this.setBoxTitle(start, text);
        el.textContent = text;
        this.render();
        if (changed) this.notify();
        this.refocus();
      },
    });
  }

  /**
   * 原地编辑一段文字（标注、概要、关联线文字、外框标题）：Enter 提交（能换行的用 Shift+Enter 换行），
   * Esc 也提交（不丢打的字），失焦提交。按键不往画布上冒，免得被当成节点操作
   */
  private editInPlace(
    host: HTMLElement,
    opts: {
      text: string;
      selectAll?: boolean;
      initialCaret?: InitialEditCaret;
      beforeOrigin?: { left: number; top: number } | null;
      multiline: boolean;
      placeholder?: string;
      onChange?: () => void;
      done: (commit: boolean, text: string, esc?: boolean) => void;
      format?: boolean;
      /** 按 Tab：先提交，再做这件事（概要：变成概要主题、加子主题） */
      onTab?: () => void;
    },
  ): InlineEditor {
    let finished = false;
    const finish = (commit: boolean, esc = false) => {
      if (finished) return;
      finished = true;
      if (this.activeInPlaceEditor === editor) this.activeInPlaceEditor = null;
      const text = editor.savedText;
      editor.destroy();
      opts.done(commit, text, esc);
    };
    const initial: InitialEditCaret = opts.initialCaret ?? { kind: opts.selectAll ? "select" : "end" };
    // 按点击位置落光标时先按全选挂载编辑框：Markdown / HTML 标记在全选整段时同样隐藏，排版与显示态一致
    const mountCaret = initial.kind === "point" ? "select" : initial.kind;
    const editor = new InlineEditor(host, {
      text: opts.text,
      selectAll: mountCaret === "select",
      initialCaret: mountCaret,
      multiline: opts.multiline,
      placeholder: opts.placeholder,
      linkTitle: this.linkTitle,
      hideSyntax: this.hideSyntax(),
      onKey: (ev) => {
        ev.stopPropagation();
        if (ev.isComposing || ev.keyCode === 229) return false;
        if (ev.key === "Enter" && !(opts.multiline && ev.shiftKey)) {
          ev.preventDefault();
          finish(true);
          return true;
        }
        if (opts.onTab && ev.key === "Tab" && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
          ev.preventDefault();
          finish(true);
          opts.onTab();
          return true;
        }
        // Esc 和节点一样保留打的字，想放弃用 ⌘Z
        if (ev.key === "Escape") {
          ev.preventDefault();
          finish(true, true);
          return true;
        }
        // 能上格式的（标注、概要、关联线）：⌘B / ⌘I / ⌘U / ⌘K 作用于选中的那段文字，和编辑节点一样
        const mod = ev.metaKey || ev.ctrlKey;
        if (opts.format && mod && !ev.shiftKey && !ev.altKey && ["b", "i", "u"].includes(ev.key.toLowerCase())) {
          ev.preventDefault();
          const k = ev.key.toLowerCase();
          this.formatText({ kind: k === "b" ? "bold" : k === "i" ? "italic" : "underline" });
          return true;
        }
        if (opts.format && mod && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === "k" && this.opts.host?.pickNote) {
          ev.preventDefault();
          void this.linkEditSelection();
          return true;
        }
        return false;
      },
      onChange: opts.onChange,
      onSelect: opts.format ? () => this.updateFormatBar() : undefined,
      onBlur: (to) => this.commitOnBlur(to, () => finish(true)),
    });
    if (initial.kind === "point") {
      const target = adjustClickPoint(initial.point, opts.beforeOrigin ?? null, measureTextOrigin(editor.view.contentDOM));
      editor.selectAt(target.x, target.y);
    }
    this.activeInPlaceEditor = editor;
    this.inPlaceCommit.set(editor, () => finish(true));
    return editor;
  }

  /**
   * 手动平移（拖空白、滚轮）。嵌入的脑图框不大，平移没边界时滚几下整张图就跑出框外、只剩空白（#41）：
   * 嵌入的图至少留一半在框里（图比框小时留图的一半），已经在界外时只拦再往外走的那一步
   */
  private clampPan(tx: number, ty: number): { tx: number; ty: number } {
    if (!this.opts.embedded || !this.layout) return { tx, ty };
    return clampEmbeddedPan({ tx: this.tx, ty: this.ty }, { tx, ty }, this.layout.bounds, this.k, {
      width: this.el.clientWidth,
      height: this.el.clientHeight,
    });
  }

  private panTo(tx: number, ty: number): void {
    this.userView = true;
    const next = this.clampPan(tx, ty);
    this.tx = next.tx;
    this.ty = next.ty;
    this.applyTransform();
  }

  /** keepPopover：弹窗跟着画布一起挪了（见 liftPopover），这次不关它 */
  private applyTransform(keepPopover = false): void {
    this.viewport.style.transform = `translate(${this.tx}px, ${this.ty}px) scale(${this.k})`;
    this.scheduleWindowCheck();
    this.placeMinimapFrame();
    this.updateZoomLabel();
    this.positionNodebar();
    this.positionMapReview();
    this.syncRangeZoom();
    if (this.marquee) this.updateMarquee(this.marquee.at, true);
    if (!keepPopover) this.closePopover();
    this.opts.onViewChange?.(this.getViewState());
  }

  /**
   * 画布变矮（手机、平板弹出键盘）时开着的备注弹窗：正在打字的那一行落到了下边外面（被键盘盖住），
   * 把画布连同弹窗一起往上挪，挪到那一行露出来。没有编辑器的弹窗按顶上一小段算
   */
  private liftPopover(): void {
    const pop = this.popover;
    if (!pop?.isConnected) return;
    if (pop.classList.contains("is-resizing")) return;
    const view = this.el.getBoundingClientRect();
    if (!view.height) return;
    const box = pop.getBoundingClientRect();
    // 光标在哪：编辑器里的选区（光标）> 当前行 > 弹窗顶上一小段
    const sel = this.el.win.getSelection();
    const caret = sel?.rangeCount && pop.contains(sel.focusNode) ? sel.getRangeAt(0).getBoundingClientRect() : null;
    const line = caret && caret.height ? caret : pop.querySelector(".cm-active-line")?.getBoundingClientRect();
    const bottom = line && line.height ? line.bottom : Math.min(box.bottom, box.top + 48);
    const need = bottom - (view.bottom - 8);
    if (need <= 0) return;
    this.stopPanAnim();
    this.ty -= need;
    pop.style.top = `${pop.offsetTop - need}px`;
    this.applyTransform(true);
    this.drawPopoverLink();
  }

  private updateZoomLabel(): void {
    if (this.zoomLabel) this.zoomLabel.textContent = `${Math.round(this.k * 100)}%`;
  }

  private screenRectOf(node: MindNode): DOMRect | null {
    const el = this.els.get(node.id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const host = this.el.getBoundingClientRect();
    return new DOMRect(r.left - host.left, r.top - host.top, r.width, r.height);
  }

  private toWorld(clientX: number, clientY: number): { x: number; y: number } {
    const host = this.el.getBoundingClientRect();
    return { x: (clientX - host.left - this.tx) / this.k, y: (clientY - host.top - this.ty) / this.k };
  }

  // ---------- 工具栏 ----------

  private outsideCleanups = new Set<() => void>();

  /**
   * 点到 el 外面就关闭。不能用 once：点面板内部时监听器也会被消耗掉，
   * 之后就再也关不掉了（标记面板最初的 bug）。
   */
  private dismissOnOutside(el: HTMLElement, close: () => void, except?: HTMLElement): () => void {
    const onDown = (ev: PointerEvent) => {
      // except：打开它的那个按钮，点它由按钮自己收起（不然这里先收起、按钮又把它打开）
      if (el.contains(ev.target as Node) || except?.contains(ev.target as Node)) return;
      cleanup();
      close();
    };
    const cleanup = () => {
      doc.removeEventListener("pointerdown", onDown, true);
      this.outsideCleanups.delete(cleanup);
    };
    // 脑图开在独立窗口里时，点击发生在那个窗口的 document 上
    const doc = this.el.doc;
    doc.addEventListener("pointerdown", onDown, true);
    this.outsideCleanups.add(cleanup);
    return cleanup;
  }

  /** 供外部面板（大纲）复用同一套提示 */
  tipFor(el: HTMLElement, text: string, placement: TooltipPlacement = "top"): void {
    this.tip(el, text, "fixed", placement);
  }

  /** 给按钮加提示。zone 为 toolbar 的会跟随工具栏位置改变弹出方向 */
  private tip(el: HTMLElement, text: string, zone: "toolbar" | "fixed" = "fixed", placement?: TooltipPlacement, delay?: number): void {
    this.tips.set(el, { text, zone, placement, delay });
    if (zone === "toolbar" && !this.toolbarTips.includes(el)) this.toolbarTips.push(el);
    this.applyTip(el);
  }

  private applyTip(el: HTMLElement): void {
    const t = this.tips.get(el);
    if (!t) return;
    const placement = t.zone === "toolbar" ? this.toolbarTipPlacement() : (t.placement ?? "top");
    if (this.opts.host?.setTooltip) {
      el.removeAttribute("title");
      this.opts.host.setTooltip(el, t.text, placement, t.delay);
    } else {
      el.title = t.text;
    }
  }

  private clearTip(el: HTMLElement): void {
    this.tips.delete(el);
    el.removeAttribute("title");
    if (this.opts.host?.setTooltip) {
      this.opts.host.setTooltip(el, "", "top");
    }
    el.removeAttribute("aria-label");
    el.removeAttribute("data-tooltip-position");
    el.removeAttribute("data-tooltip-delay");
  }

  private updateNoteIconTip(iconEl: HTMLElement, state: "popover" | "open" | "closed"): void {
    if (state === "open") {
      this.tip(iconEl, t("canvas.collapseNote"));
      return;
    }
    if (this.opts.noteHoverPreview?.()) {
      this.clearTip(iconEl);
      return;
    }
    this.tip(iconEl, state === "popover" ? t("canvas.viewNote") : t("canvas.expandNote"));
  }

  syncNoteHoverPreview(): void {
    if (!this.opts.noteHoverPreview?.()) {
      this.noteHover.reset();
      if (this.popoverMode === "hover") this.closePopover();
    }
    for (const nodeEl of this.els.values()) {
      const iconEl = nodeEl.querySelector<HTMLElement>(".mm-note-icon");
      if (!iconEl) continue;
      const raw = iconEl.dataset.state;
      const state = raw === "open" || raw === "closed" ? raw : "popover";
      this.updateNoteIconTip(iconEl, state);
    }
  }

  /** 工具栏贴着哪条边，提示就往画布里侧弹 */
  private toolbarTipPlacement(): TooltipPlacement {
    switch (this.toolbarPos) {
      case "top":
        return "bottom";
      case "left":
        return "right";
      case "right":
        return "left";
      default:
        return "top";
    }
  }

  private buildToolbar(): void {
    const bar = createDiv();
    bar.className = "gg-mm-toolbar";
    bar.dataset.pos = this.toolbarPos;
    this.toolbar = bar;
    if (this.opts.onToolbarPositionChange) {
      this.tip(bar, t("canvas.toolbarContextTip"), "toolbar");
      bar.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.openToolPanel((ev.target as HTMLElement).closest<HTMLElement>(".mm-tool"));
      });
      this.setupToolbarDrag(bar);
    }
    // 先把按钮都建好放进 pool（按设置里的 id），最后按设置里的顺序摆上去
    const pool = new Map<string, HTMLElement>();
    const ID_OF: Record<string, string> = { unlock: "lock", minus: "zoomOut", plus: "zoomIn", note: "notes", hiddenNodes: "hidden", check: "embed", pencil: "embed", open: "embed" };
    const btn = (name: string, title: string, onClick: () => void) => {
      const b = createEl("button");
      b.type = "button";
      b.className = "mm-tool";
      b.dataset.tool = name;
      this.tip(b, title, "toolbar");
      b.append(icon(name));
      b.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onClick();
      });
      pool.set(ID_OF[name] ?? name, b);
      b.dataset.toolId = ID_OF[name] ?? name;
      return b;
    };
    if (this.opts.onToggleOutline) {
      btn("outline", t("canvas.outline"), () => this.opts.onToggleOutline?.());
    }
    if (this.opts.onLockChange) {
      const onLock = this.opts.onLockChange;
      this.lockButton = btn(this.locked ? "lock" : "unlock", "", () => {
        this.setLocked(!this.locked);
        onLock(this.locked);
      });
      this.updateLockButton();
    }
    // 分屏联动开关：同一篇的 Markdown 也开着时才显示（宿主调 setSplitSyncAvailable）
    if (this.opts.splitSync) {
      const sync = this.opts.splitSync;
      this.splitSyncButton = btn("splitSync", "", () => {
        sync.toggle();
        this.updateSplitSyncButton();
      });
      this.splitSyncButton.classList.add("is-hidden");
      this.updateSplitSyncButton();
    }
    if (this.opts.follow && !this.opts.embedded) {
      const f = this.opts.follow;
      this.followButton = btn("follow", "", () => {
        f.toggle();
        this.updateFollowButton();
      });
      this.updateFollowButton();
    }
    if (this.opts.embedded && this.opts.onOpenFile) {
      const open = this.opts.onOpenFile;
      btn("open", t("canvas.openEmbeddedFile"), () => open());
    } else if (this.opts.embedded) {
      this.editToggle = btn(this.opts.editable ? "check" : "pencil", this.opts.editable ? t("canvas.doneEditing") : t("canvas.editEmbedded"), () =>
        this.setEditable(!this.opts.editable),
      );
      this.editToggle.classList.toggle("is-active", this.opts.editable);
      if (this.opts.onBigEdit) {
        const big = this.opts.onBigEdit;
        btn("expand", t("canvas.bigEdit"), () => big());
      }
    }
    if (this.opts.editable || this.opts.embedded) {
      const sb = btn("structure", "", () => this.toggleStructureMenu(sb));
      this.tip(sb, this.structureTipText(), "toolbar");
      sb.classList.toggle("is-hidden", !this.opts.editable);
      this.structureButton = sb;
      const tb = btn("palette", "", () => this.toggleThemeMenu(tb));
      this.tip(tb, this.themeTipText(), "toolbar");
      tb.classList.toggle("is-hidden", !this.opts.editable);
      this.themeButton = tb;
      const eb = btn("edge", "", () => this.toggleEdgeMenu(eb));
      this.tip(eb, this.edgeTipText(), "toolbar");
      eb.classList.toggle("is-hidden", !this.opts.editable);
      this.edgeButton = eb;
    }
    btn("minus", t("canvas.zoomOut", { key: sc("Mod", "-") }), () => this.userZoomBy(1 / 1.2));
    this.zoomLabel = createEl("button");
    this.zoomLabel.type = "button";
    this.zoomLabel.className = "mm-tool mm-zoom-label";
    this.zoomLabel.dataset.tool = "zoom";
    this.zoomLabel.dataset.toolId = "zoom";
    this.tip(this.zoomLabel, t("canvas.zoomLevel"), "toolbar");
    this.zoomLabel.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    this.zoomLabel.addEventListener("click", () => this.userZoomBy(1 / this.k));
    pool.set("zoom", this.zoomLabel);
    btn("plus", t("canvas.zoomIn", { key: sc("Mod", "+") }), () => this.userZoomBy(1.2));
    btn("fit", t("canvas.fit", { key: sc("Mod", "0") }), () => this.userFit());
    btn("center", t("canvas.center"), () => this.userCenter());
    if (this.opts.onUndo) {
      btn("undo", t("canvas.undo", { key: sc("Mod", "Z") }), () => this.opts.onUndo?.());
      btn("redo", t("canvas.redo", { key: sc("Mod", "Shift", "Z") }), () => this.opts.onRedo?.());
    }
    btn("search", t("canvas.search", { key: sc("Mod", "F") }), () => this.openSearch());
    // 「添加关联线」：选中了节点就从它开始，没选就先点起点。默认不显示
    if (this.opts.editable || this.opts.embedded) {
      this.relButton = btn("rel", t("menu.addRel"), () => (this.relDraft ? this.cancelRel() : this.startRel(this.activeRelStart())));
      this.relButton.classList.toggle("is-hidden", !this.opts.editable);
    }
    // 只在图里有标注时出现
    this.calloutButton = btn("callout", t("canvas.toggleCallouts"), () => this.toggleCallouts());
    // 只在图里有备注时出现
    this.notesButton = btn("note", t("canvas.toggleNotes"), () => this.toggleNotes());
    // 「选中节点时显示浮动工具栏」开关（#56 / #114）：亮着是当前视图开着
    if (this.opts.onToggleNodebar) {
      this.nodebarButton = btn("nodebar", t("canvas.toggleNodebar"), () => this.opts.onToggleNodebar?.());
      this.updateNodebarButton();
    }
    // 只在图里有隐藏的节点时出现
    this.hiddenButton = btn("hiddenNodes", t("canvas.showHidden"), () => this.opts.onToggleHidden?.());
    this.reciteButton = btn("recite", t("canvas.recite"), () => this.setRecite(!this.recite));
    if (!this.opts.embedded) btn("present", t("canvas.present"), () => this.startPresent());
    // 间隔复习：加入了复习，旁边写今天要复习几张，点了开始复习；还没加入时淡一点，点了弹出「加入复习」（群友反馈入口太深）
    if (this.opts.review) {
      const hooks = this.opts.review;
      const b = btn("review", "", () => (this.reviewState() === "none" ? this.showReviewJoinMenu(b) : hooks.study(null)));
      this.reviewButton = b;
      this.reviewButton.createSpan({ cls: "mm-tool-count" });
      this.updateReviewButton();
    }
    this.reciteButton.classList.toggle("is-active", this.recite);
    const layers = btn("layers", t("canvas.foldLevels"), () => this.toggleFoldMenu(layers));
    if (this.opts.quickSettings) {
      const quick = btn("quick", t("canvas.quickSettings"), () => this.toggleQuickSettings(quick));
    }
    // 按设置里的顺序摆。嵌入的脑图的「编辑 / 完成」「打开」按钮：清单里有它（嵌入的选了自定义）就按清单，
    // 否则不能关，放在「结构」那一格前面
    const layout = this.opts.toolbarLayout?.() ?? mergeLayout(undefined, TOOLBAR_DEFAULT);
    const listed = layout.some((x) => x.id === "embed");
    const embed = listed ? undefined : pool.get("embed");
    for (const item of layout) {
      if (item.id === "structure" && embed) bar.append(embed);
      if (!item.on) continue;
      if (isSep(item.id)) {
        const sep = createSpan();
        sep.className = "mm-tool-sep";
        bar.append(sep);
      } else {
        const b = pool.get(item.id);
        if (b) bar.append(b);
      }
    }
    if (embed && !embed.isConnected) bar.prepend(embed);
    // 「大窗口编辑」：嵌入的选了自定义时按清单（默认关）；否则跟在「编辑」后面
    const big = layout.some((x) => x.id === "expand") ? undefined : pool.get("expand");
    if (big) {
      const edit = pool.get("embed");
      // 工具栏这时还没挂进页面，isConnected 一直是 false，按父元素判断
      if (edit?.parentElement === bar) edit.after(big);
      else bar.prepend(big);
    }
    // 收起按钮（#61）：固定在最后，不进按钮清单；收起后在同一个角落留一个小把手
    if (this.opts.onToolbarHiddenChange) {
      const sep = createSpan();
      sep.className = "mm-tool-sep";
      bar.append(sep);
      const hide = btn("down", t("canvas.hideToolbar"), () => {
        this.focus(); // 按钮跟着工具栏藏起来，见 onVanishingButton
        // 自动收起时它是「一直显示」：关掉自动收起
        if (!this.isToolbarAuto()) return this.setToolbarHidden(true, true);
        this.opts.onToolbarAutoHideChange?.(false);
        this.setToolbarHidden(false, true);
      });
      hide.dataset.tool = "hideToolbar";
      hide.addEventListener("mousedown", (ev) => ev.preventDefault());
      bar.append(hide);
      const handle = createDiv();
      handle.className = "gg-mm-toolbar gg-mm-toolbar-handle";
      handle.dataset.pos = this.toolbarPos;
      const show = createEl("button");
      show.type = "button";
      show.className = "mm-tool";
      show.dataset.tool = "showToolbar";
      this.tip(show, t("canvas.showToolbar"), "toolbar");
      show.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      this.onVanishingButton(show, () => this.setToolbarHidden(false, true));
      handle.append(show);
      this.toolbarHandle = handle;
    }
    // 分隔线：前后没有看得见的按钮就藏起来。按钮会随情况显示 / 隐藏（有标注才出现标注按钮这类），类名一变就重新整理
    const tidy = () => {
      const kids = [...bar.children] as HTMLElement[];
      const show = visibleSeps(kids.map((k) => (k.classList.contains("mm-tool-sep") ? "sep" : k.classList.contains("is-hidden") ? "gone" : "tool")));
      kids.forEach((k, i) => {
        if (k.classList.contains("mm-tool-sep") && k.classList.contains("is-hidden") === show[i]) k.classList.toggle("is-hidden", !show[i]);
      });
      // 一个看得见的按钮都没有（嵌入的自定义里全关了）：整条工具栏不显示，免得留一个空框
      const empty = !kids.some((k) => !k.classList.contains("mm-tool-sep") && !k.classList.contains("is-hidden"));
      if (bar.classList.contains("is-empty") !== empty) bar.classList.toggle("is-empty", empty);
      // 按钮随内容显示 / 隐藏，整条变高或变矮时也要重新量，不只等窗口变大小
      this.updateSideInset();
    };
    tidy();
    new MutationObserver(tidy).observe(bar, { subtree: true, attributes: true, attributeFilter: ["class"] });
    this.el.append(bar);
    if (this.toolbarHandle) this.el.append(this.toolbarHandle);
    this.updateToolbarHideIcons();
    this.updateZoomLabel();
    this.syncToolbarAuto();
    this.updateSideInset();
  }

  /** 收起 / 展开按钮的箭头朝工具栏贴着的那条边：在底部时收起朝下、把手朝上 */
  private updateToolbarHideIcons(): void {
    const dir = { bottom: ["down", "up"], top: ["up", "down"], left: ["prev", "next"], right: ["next", "prev"] }[this.toolbarPos];
    const hide = this.toolbar?.querySelector<HTMLElement>('[data-tool="hideToolbar"]');
    const show = this.toolbarHandle?.querySelector<HTMLElement>('[data-tool="showToolbar"]');
    if (this.toolbarHandle) this.toolbarHandle.dataset.pos = this.toolbarPos;
    const hideIcon = this.isToolbarAuto() ? "pin" : dir[0];
    if (hide && hide.dataset.dir !== hideIcon) {
      hide.dataset.dir = hideIcon;
      hide.replaceChildren(icon(hideIcon));
      this.tip(hide, t(hideIcon === "pin" ? "canvas.pinToolbar" : "canvas.hideToolbar"), "toolbar");
    }
    if (show && show.dataset.dir !== dir[1]) {
      show.dataset.dir = dir[1];
      show.replaceChildren(icon(dir[1]));
    }
  }

  isToolbarHidden(): boolean {
    return this.isToolbarAuto() ? !this.barPeek : this.toolbarHidden;
  }

  /** 收起 / 展开主工具栏（#61）。fromUser：用户点的、用的命令，告诉宿主记下来 */
  setToolbarHidden(hidden: boolean, fromUser = false): void {
    if (!this.toolbarHandle) hidden = false;
    // 自动收起时，用户的收起 / 展开只管这一次，不改记住的状态
    if (fromUser && this.isToolbarAuto()) {
      this.barKept = !hidden;
      this.setBarPeek(!hidden);
      return;
    }
    if (hidden === this.toolbarHidden) return;
    this.toolbarHidden = hidden;
    this.el.classList.toggle("is-toolbar-hidden", hidden && !this.isToolbarAuto());
    // 收着时量不到工具栏，展开后再量一次要不要让开状态栏
    if (!hidden) this.updateSideInset();
    this.closePopover();
    if (fromUser) this.opts.onToolbarHiddenChange?.(hidden);
  }

  // ---------- 主工具栏自动收起 ----------

  /** 有小把手（不是嵌入的图）才能自动收起，不然收起来就找不到了 */
  private isToolbarAuto(): boolean {
    return !!this.toolbarHandle && !!this.opts.toolbarAutoHide?.();
  }

  /** 设置变了、工具栏重建了：按现在的设置摆好 */
  syncToolbarAuto(): void {
    const auto = this.isToolbarAuto();
    if (!auto) {
      this.clearBarTimer();
      this.barPeek = this.barKept = false;
    }
    this.el.classList.toggle("is-toolbar-auto", auto);
    this.el.classList.toggle("is-toolbar-peek", this.barPeek);
    this.el.classList.toggle("is-toolbar-hidden", this.toolbarHidden && !auto);
    this.updateToolbarHideIcons();
  }

  private setBarPeek(on: boolean): void {
    this.clearBarTimer();
    if (!on) this.barKept = false;
    if (on === this.barPeek) return;
    this.barPeek = on;
    this.el.classList.toggle("is-toolbar-peek", on);
  }

  private clearBarTimer(): void {
    if (this.barTimer !== null) window.clearTimeout(this.barTimer);
    this.barTimer = null;
    this.barTimerFor = null;
  }

  /** 正在用工具栏：弹着菜单或面板、正在拖、键盘停在按钮上 */
  private toolbarInUse(): boolean {
    return this.toolbarDragging || !!this.el.querySelector(":scope > .mm-menu, :scope > .mm-node-palette") || !!this.toolbar.querySelector(":focus-visible");
  }

  /** 过一会儿露出 / 收起；收起时还在用就再等等 */
  private scheduleBar(what: "show" | "hide"): void {
    if (this.barTimerFor === what) return;
    this.clearBarTimer();
    this.barTimerFor = what;
    this.barTimer = window.setTimeout(
      () => {
        this.clearBarTimer();
        if (!this.isToolbarAuto()) return;
        if (what === "hide" && this.toolbarInUse()) this.scheduleBar("hide");
        else this.setBarPeek(what === "show");
      },
      what === "show" ? 120 : 450,
    );
  }

  private onBarPointer(ev: PointerEvent): void {
    if (ev.pointerType !== "mouse" || !this.isToolbarAuto() || this.toolbarDragging) return;
    // 按着鼠标（拖节点、框选、平移）经过时不跑出来
    if (!this.barPeek && ev.buttons) return this.clearBarTimer();
    const host = this.el.getBoundingClientRect();
    const box = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - host.left, y: r.top - host.top, w: r.width, h: r.height };
    };
    const p = { x: ev.clientX - host.left, y: ev.clientY - host.top };
    const inside = inBarZone(p, box(this.toolbar), this.toolbarHandle && box(this.toolbarHandle), host.width, host.height, this.toolbarPos, this.barPeek);
    if (inside) {
      if (this.barPeek) {
        this.clearBarTimer();
        this.barKept = false;
      } else this.scheduleBar("show");
    } else if (!this.barPeek) this.clearBarTimer();
    else if (!this.barKept) this.scheduleBar("hide");
  }

  // ---------- 主工具栏：拖动、右键面板 ----------

  /** 拖主工具栏：跟着指针走，最近的那条边亮起来，放手就停在那条边上 */
  private setupToolbarDrag(bar: HTMLElement): void {
    let mark: HTMLElement | null = null;
    let to: ToolbarPosition = this.toolbarPos;
    this.toolbarDragOff = dragBar(bar, {
      start: () => {
        this.closeToolPanel();
        this.toolbarDragging = true;
        to = this.toolbarPos;
        bar.classList.add("is-bar-dragging");
      },
      move: (dx, dy, x, y) => {
        const host = this.el.getBoundingClientRect();
        to = nearestEdge(x - host.left, y - host.top, host.width, host.height);
        mark ??= this.el.createDiv({ cls: "mm-dock-mark" });
        mark.dataset.pos = to;
        bar.style.translate = `${dx}px ${dy}px`;
      },
      end: (commit) => {
        this.toolbarDragging = false;
        bar.classList.remove("is-bar-dragging");
        bar.style.removeProperty("translate");
        mark?.remove();
        mark = null;
        if (this.isToolbarAuto() && !this.barKept) this.scheduleBar("hide");
        if (!commit || to === this.toolbarPos) return;
        this.setToolbarPosition(to);
        this.opts.onToolbarPositionChange?.(to);
      },
      hold: (target) => this.openToolPanel(target.closest<HTMLElement>(".mm-tool")),
    });
  }

  private closeToolPanel(): void {
    this.positionMenuCleanup?.();
    this.positionMenuCleanup = null;
    this.positionMenu?.remove();
    this.positionMenu = null;
  }

  /** 右键（触屏长按）工具栏：上面是这个按钮的相关设置，下面是工具栏自己的（爱发电反馈） */
  private openToolPanel(tool: HTMLElement | null): void {
    this.closeToolPanel();
    const anchor = tool ?? this.toolbar;
    const id = tool?.dataset.toolId ?? "";
    const panel = createDiv({ cls: "mm-menu mm-quick-settings mm-tool-settings" });
    panel.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    panel.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    const own = panel.createDiv();
    const common = panel.createDiv({ cls: "mm-tool-settings-common" });
    const place = () => this.placeAtAnchor(panel, anchor.isConnected ? anchor : this.toolbar);
    const fill = () => {
      own.replaceChildren();
      common.replaceChildren();
      const items = id ? (this.opts.toolSettings?.(id) ?? []) : [];
      if (items.length) {
        own.createDiv({ cls: "mm-quick-title", text: t(`bar.${id}` as Parameters<typeof t>[0]) });
        this.quickRows(own, items, fill);
      }
      common.createDiv({ cls: "mm-quick-title", text: t("canvas.toolbarSettings") });
      const bar: QuickSetting[] = [
        {
          label: t("canvas.toolbarPosition"),
          value: this.toolbarPos,
          options: (["top", "bottom", "left", "right"] as const).map((v) => ({ value: v, label: t(`toolbarPos.${v}.short`) })),
          set: (v) => {
            this.setToolbarPosition(v as ToolbarPosition);
            this.opts.onToolbarPositionChange?.(v as ToolbarPosition);
            place();
          },
        },
      ];
      if (this.toolbarHandle && this.opts.onToolbarAutoHideChange) {
        bar.push({
          label: t("settings.toolbarAutoHide.name"),
          value: !!this.opts.toolbarAutoHide?.(),
          set: (v) => {
            this.opts.onToolbarAutoHideChange?.(!!v);
            // 面板还开着，工具栏先留着，离开以后再收
            if (v) this.setBarPeek(true);
          },
        });
      }
      this.quickRows(common, bar, fill);
      if (this.opts.openSettings) {
        const b = common.createEl("button", { cls: "mm-menu-item mm-tool-settings-more", text: t("canvas.openSettings"), attr: { type: "button" } });
        b.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.closeToolPanel();
          this.opts.openSettings?.();
        });
      }
    };
    fill();
    this.el.append(panel);
    place();
    this.positionMenu = panel;
    this.positionMenuCleanup = this.dismissOnOutside(panel, () => this.closeToolPanel());
    if (this.isToolbarAuto()) this.scheduleBar("hide");
  }

  private positionMenuCleanup: (() => void) | null = null;

  // ---------- 背诵模式 ----------

  /**
   * 背诵模式：只改显示，不写进文件。==高亮== 遮成横线，点一下揭开；子节点带 [x] / [ ] 的节点
   * 是选择题，选项一律显示成没勾的样子，点题目揭晓（[x] 变绿、[ ] 变淡），两个以上正确选项标「多选」；
   * 带答案标记的节点连同子树整个遮住，点一下揭开
   */
  isRecite(): boolean {
    return this.recite;
  }

  setRecite(on: boolean): void {
    if (this.recite === on) return;
    if (on) {
      this.flush();
      for (const e of this.tableEds.values()) e.ed.closeFullscreen();
    }
    this.recite = on;
    this.revealedQuestions.clear();
    this.revealedAnswers.clear();
    this.el.classList.toggle("is-recite", on);
    this.reciteButton?.classList.toggle("is-active", on);
    for (const m of this.el.querySelectorAll(".mm-label .is-revealed")) {
      m.classList.remove("is-revealed");
      // 揭开过的加粗、高亮别留下空的 class=""，节点文字和进背诵前一样
      if (!m.classList.length) m.removeAttribute("class");
    }
    this.syncReciteClasses();
    this.paintReciteBar();
    // 节点 DOM 会复用，退出时把题目标签摘掉，免得撑宽节点
    if (!on) for (const tag of this.el.querySelectorAll(".mm-quiz-tag")) tag.remove();
    this.render();
  }

  /** 按当前的树给题目和选项挂上 class；只在背诵模式下有样式，关掉后留着也不影响 */
  private applyRecite(): void {
    if (!this.doc) return;
    walkMap(this.doc.root, (q) => {
      const qEl = this.els.get(q.id);
      const options = q.children.map((c) => ({ c, state: taskState(c.text) })).filter((o) => o.state);
      if (qEl) {
        qEl.classList.toggle("is-question", options.length > 0);
        // 题目上挂「单选 / 多选」标签，揭晓答案只认点它，点节点别处就是普通的选中
        let tag = qEl.querySelector<HTMLElement>(":scope > .mm-quiz-tag");
        if (options.length) {
          tag ??= qEl.createSpan({ cls: "mm-quiz-tag" });
          const multi = options.filter((o) => o.state === "done").length > 1;
          tag.textContent = t(multi ? "canvas.multiChoice" : "canvas.singleChoice");
          tag.classList.toggle("is-shown", this.revealedQuestions.has(q.id));
        } else tag?.remove();
      }
      const shown = this.revealedQuestions.has(q.id);
      for (const { c, state } of options) {
        const el = this.els.get(c.id);
        if (!el) continue;
        el.classList.add("is-option");
        el.classList.toggle("is-correct", state === "done");
        el.classList.toggle("is-option-shown", shown);
      }
    });
    // 答案：没揭开的答案节点和它下面的节点都遮住，节点上的标注也一起藏
    // 选择题没揭晓时，选项下面的子节点（解题思路之类）也一起遮住
    const cover = (n: MindNode, covered: boolean) => {
      const answer = isAnswer(n.text);
      const option = !!n.parent && !!taskState(n.text) && !this.revealedQuestions.has(n.parent.id);
      const hide = covered || (answer && !this.revealedAnswers.has(n.id));
      const el = this.els.get(n.id);
      if (el) {
        el.classList.toggle("is-answer", answer);
        el.classList.toggle("is-answer-covered", hide);
        if (answer && hide && !covered) el.dataset.answer = t("canvas.answerCovered");
        else delete el.dataset.answer;
      }
      this.calloutEls.get(n.id)?.classList.toggle("is-answer-covered", hide);
      this.noteEls.get(n.id)?.classList.toggle("is-answer-covered", hide);
      for (const c of n.children) cover(c, hide || option);
    };
    cover(this.doc.root, false);
    if (this.punctActive()) for (const el of this.els.values()) {
      const label = el.querySelector<HTMLElement>(".mm-label");
      if (label && this.editing?.id !== el.dataset.id) wrapPunct(label);
    }
  }

  /** 「只留标点」现在起不起作用：背诵模式开着、不在原地复习（复习时题目照常遮高亮） */
  private punctActive(): boolean {
    return this.recite && !this.mapReview && (this.opts.reciteOpts ? this.opts.reciteOpts.punct() : this.localPunct);
  }

  /** 按开关挂上 class；不在「只留标点」时把拆开的文字合回去 */
  private syncReciteClasses(): void {
    const punct = this.punctActive();
    this.el.classList.toggle("is-recite-bold", this.recite && isReciteBold());
    this.el.classList.toggle("is-recite-punct", punct);
    if (!punct) unwrapPunct(this.el);
  }

  /** 设置里改了背诵开关：重新遮 */
  refreshRecite(): void {
    if (!this.recite) return;
    this.syncReciteClasses();
    this.applyRecite();
    this.paintReciteBar();
  }

  private setReciteOpt(key: "bold" | "punct", on: boolean): void {
    const o = this.opts.reciteOpts;
    if (o) return o.set(key, on);
    if (key === "bold") {
      setReciteBold(on);
      refreshAllRecite();
    } else {
      this.localPunct = on;
      this.refreshRecite();
    }
  }

  /** 背诵模式顶上的一条：「只留标点」「加粗也遮」两个开关和「退出」；原地复习时藏起来（CSS） */
  private paintReciteBar(): void {
    if (!this.recite) {
      this.reciteBar?.remove();
      this.reciteBar = null;
      return;
    }
    let bar = this.reciteBar;
    if (!bar) {
      bar = this.el.createDiv({ cls: "mm-recite-bar" });
      bar.addEventListener("pointerdown", (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
      });
      bar.addEventListener("mousedown", (ev) => ev.preventDefault());
      bar.addEventListener("dblclick", (ev) => ev.stopPropagation());
      bar.addEventListener("wheel", (ev) => ev.stopPropagation(), { passive: true });
      this.reciteBar = bar;
    }
    bar.replaceChildren();
    bar.createSpan({ cls: "mm-review-bar-title", text: t("recite.title") });
    const toggle = (key: "bold" | "punct", label: string, tip: string, on: boolean) => {
      const b = bar.createEl("button", { cls: "mm-review-bar-btn mm-recite-opt", text: label, attr: { type: "button", "data-opt": key, "aria-pressed": String(on) } });
      b.classList.toggle("is-on", on);
      this.tip(b, tip, "fixed", "bottom");
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.setReciteOpt(key, !on);
      });
    };
    toggle("punct", t("recite.punct"), t("recite.punctTip"), this.opts.reciteOpts ? this.opts.reciteOpts.punct() : this.localPunct);
    toggle("bold", t("recite.bold"), t("recite.boldTip"), isReciteBold());
    const exit = bar.createEl("button", { cls: "mm-review-bar-btn", text: t("recite.exit"), attr: { type: "button" } });
    exit.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.setRecite(false);
    });
  }

  /** 节点文字里背诵时遮住的元素（高亮，开了「加粗也遮」再加上加粗） */
  private labelCloze(): string {
    return clozeSelector()
      .split(", ")
      .map((x) => `.mm-label ${x}`)
      .join(", ");
  }

  /** 遮住这个节点的那个答案：往上找最外层没揭开的答案；没被遮住返回 null */
  private coveringAnswer(node: MindNode): MindNode | null {
    let hit: MindNode | null = null;
    for (let n: MindNode | null = node; n; n = n.parent) if (isAnswer(n.text) && !this.revealedAnswers.has(n.id)) hit = n;
    return hit;
  }

  /** 背诵模式下的单击：点到遮住的高亮就揭开 / 盖回；点到题目就揭晓 / 收起答案 */
  private onReciteClick(ev: MouseEvent): void {
    if (!this.recite || this.editing) return;
    const down = this.reciteDown;
    if (down && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > DRAG_THRESHOLD) return;
    const target = ev.target as HTMLElement;
    // 原地复习：点当前这道题被遮住的地方（高亮、答案、选择题标签）= 「显示答案」，评分按钮跟着出来；翻面后不再盖回去
    const r = this.mapReview;
    if (r?.node) {
      const curEl = this.els.get(r.node.id);
      const nodeEl = target.closest<HTMLElement>(".gg-mm-node");
      const hitNode = nodeEl ? this.nodeFromEl(nodeEl) : null;
      const onCurrent =
        (r.kind === "cloze" && !!curEl && !!target.closest(this.labelCloze()) && curEl.contains(target)) ||
        (r.kind === "answer" && !!hitNode && (hitNode === r.node || isAncestor(r.node, hitNode))) ||
        (r.kind === "choice" && !!target.closest(".mm-quiz-tag") && hitNode === r.node);
      if (onCurrent) {
        this.revealReviewCard();
        return;
      }
    }
    if (this.punctActive() && togglePunct(target, clozeSelector())) return;
    // 节点文字里的、展开的备注卡片和查看备注窗口里的 ==高亮==（开了「加粗也遮」再加上加粗）：点一下揭开，再点盖回
    const scopes = [".mm-label", ".mm-note-card-body", ".mm-popover.is-view .mm-popover-body"];
    const mark = target.closest<HTMLElement>(scopes.flatMap((sc) => clozeSelector().split(", ").map((x) => `${sc} ${x}`)).join(", "));
    if (mark) {
      const open = mark.classList.toggle("is-revealed");
      // 只留标点时高亮、加粗里面也拆成了一段段，跟着整个揭开 / 盖回
      for (const pb of mark.querySelectorAll(".mm-pb")) pb.classList.toggle("is-revealed", open);
      return;
    }
    const answerEl = target.closest<HTMLElement>(".gg-mm-node.is-answer, .gg-mm-node.is-answer-covered");
    const answer = answerEl ? this.nodeFromEl(answerEl) : null;
    if (answer) {
      const cover = this.coveringAnswer(answer);
      if (cover) {
        this.revealedAnswers.add(cover.id);
        this.applyRecite();
        if (this.layout) {
          this.drawCallouts();
          this.drawNotes();
        }
        return;
      }
      // 揭开过的答案再点一下盖回去
      if (isAnswer(answer.text)) {
        this.revealedAnswers.delete(answer.id);
        this.applyRecite();
        if (this.layout) {
          this.drawCallouts();
          this.drawNotes();
        }
        return;
      }
    }
    const tagEl = target.closest<HTMLElement>(".mm-quiz-tag");
    const nodeEl = tagEl?.closest<HTMLElement>(".gg-mm-node.is-question");
    const q = nodeEl ? this.nodeFromEl(nodeEl) : null;
    if (!q) return;
    if (!this.revealedQuestions.delete(q.id)) this.revealedQuestions.add(q.id);
    this.applyRecite();
    if (this.layout) {
      this.drawCallouts();
      this.drawNotes();
    }
  }

  /** 画出来的这张图（聚焦时是那个分支）用的结构：聚焦到设了自己结构的分支时用它的 */
  private baseStructure(): Structure {
    const fl = this.focusRoot && ownLayout(this.focusRoot);
    // 逻辑图（向左）排版时是朝左的逻辑图，单独看这个分支时照样朝左；括号图排版时是逻辑图，单独看时照样画括号
    return fl ? (fl === "logic-left" || fl === "brace-left" || fl === "brace-right" ? fl : branchStructure(fl, false).structure) : this.opts.structure;
  }

  /** 纵向时间轴（左右两侧）的主主题：自己在主轴上，子节点分左右两列 */
  private isBothMain(n: MindNode): boolean {
    const p = n.parent;
    if (!p || n === (this.focusRoot ?? this.doc?.root) || isSummaryTopic(n) || this.isFloating(n)) return false;
    return this.isStructureRoot(p) && this.kidsStructure(p) === "timeline-v-both";
  }

  /**
   * 纵向时间轴（左右两侧）：每个主主题的子节点上次排在哪边。加、删、挪子节点以后重画前按它固定左右（keepSides），
   * 别的分支不会因为重新分一半跑到对面。想让新节点去哪边也写在这里（putOnSide）
   */
  private sidesWere = new Map<MindNode, Map<MindNode, "left" | "right">>();

  private sideOfKid(n: MindNode): "left" | "right" | undefined {
    const s = this.layout?.placed.get(n.id)?.side;
    return s === "left" || s === "right" ? s : undefined;
  }

  private rememberSides(base: MindNode): void {
    const roots: MindNode[] = [];
    if (this.baseStructure() === "timeline-v-both") roots.push(base);
    for (const p of this.layout!.placed.values()) if (p.node !== base && p.node.layout === "timeline-v-both") roots.push(p.node);
    const now: typeof this.sidesWere = new Map();
    for (const r of roots)
      for (const m of visibleChildren(r)) {
        if (!this.isBothMain(m)) continue;
        // 折叠着的看不到子节点，沿用折叠前记下的
        const old = this.sidesWere.get(m);
        if (m.folded) {
          if (old) now.set(m, old);
          continue;
        }
        const sides = new Map<MindNode, "left" | "right">();
        for (const c of m.children) {
          const s = this.sideOfKid(c);
          if (s) sides.set(c, s);
        }
        now.set(m, sides);
      }
    // 只看某个分支时，没画出来的主主题先留着，回到整张图还用得上
    for (const [m, old] of this.sidesWere) {
      let top = m;
      while (top.parent) top = top.parent;
      if (top === this.doc!.root && !this.layout!.placed.has(m.id)) now.set(m, old);
      else if (m === base && this.focusRoot) now.set(m, old);
    }
    this.sidesWere = now;
  }

  private keepSides(): void {
    if (!this.opts.editable) return;
    for (const [m, was] of this.sidesWere) {
      if (!this.isBothMain(m)) continue;
      settleSides(m.children, was);
      // 挪到别处去了的：那边不分左右就不留标记
      for (const c of was.keys()) if (c.side && c.parent && c.parent !== m && !this.isMapRoot(c.parent)) c.side = undefined;
    }
  }

  /** 把 node（已经或马上要挂到 parent 下）放到这一边。时间轴（左右两侧）交给 keepSides 按需要标，其余直接标在节点上 */
  private putOnSide(node: MindNode, parent: MindNode, side: NodeSide): void {
    if (side === "up" || side === "down" || !this.isBothMain(parent)) {
      node.side = side;
      return;
    }
    node.side = undefined;
    const was = this.sidesWere.get(parent) ?? new Map<MindNode, "left" | "right">();
    was.set(node, side);
    this.sidesWere.set(parent, was);
  }

  /** 这个父节点是否允许挂上下分支（up / down）：与 layout.ts 的 sideBranchesOn 一致 */
  private supportsSideBranches(parent: MindNode, ignoreSelfOwn = false): boolean {
    const base = this.focusRoot ?? this.doc?.root;
    if (!base) return false;
    const chain: MindNode[] = [];
    let root: MindNode | null = null;
    let struct: Structure = this.opts.structure;
    for (let a: MindNode | null = parent; a; a = a.parent) {
      if (this.isStructureRoot(a) && !(ignoreSelfOwn && a === parent && a !== base)) {
        root = a;
        const float = this.isFloating(a);
        const left = float ? this.baseStructure() === "mindmap" && (a.float?.x ?? 0) < 0 : this.layout?.placed.get(a.id)?.side === "left";
        struct = a === base ? this.baseStructure() : branchStructure(ownLayout(a)!, left, float).structure;
        break;
      }
      if (this.isFloating(a)) {
        root = a;
        const baseStruct = this.baseStructure();
        if (isTimeline(baseStruct) || isFishbone(baseStruct)) return false;
        struct = floatDefault(baseStruct);
        break;
      }
      chain.push(a);
    }
    if (!root) return false;
    struct = plainStructure(struct);
    if (struct !== "logic-right" && struct !== "logic-left" && !(struct === "mindmap" && parent !== root)) return false;
    for (const cur of chain) {
      if (isSummaryTopic(cur)) return false;
      if (cur.parent === root && struct === "mindmap") continue;
      if (cur.parent === root && (cur.side === "up" || cur.side === "down") && this.forbiddenSideBranch(root) === cur.side) continue;
      if (cur.side === "up" || cur.side === "down") return false;
    }
    return true;
  }

  /** 带水平自有结构的上下/垂直分支根节点禁止再挂朝向父节点的反向分支，以免连线穿透子节点 */
  private forbiddenSideBranch(parent: MindNode): "up" | "down" | null {
    const base = this.focusRoot ?? this.doc?.root;
    if (!base || parent === base || !parent.parent || this.isFloating(parent) || isSummaryTopic(parent)) return null;
    if (!this.isStructureRoot(parent) || !this.supportsSideBranches(parent)) return null;
    const pStruct = this.kidsStructure(parent.parent);
    if (pStruct === "org-up") return "down";
    if (pStruct === "org-down") return "up";
    if (
      (parent.side === "up" || parent.side === "down") &&
      this.supportsSideBranches(parent.parent) &&
      this.forbiddenSideBranch(parent.parent) !== parent.side
    ) {
      return parent.side === "up" ? "down" : "up";
    }
    return null;
  }

  private acceptsBranchSide(parent: MindNode, side: NodeSide | undefined): boolean {
    if (side !== "up" && side !== "down") return true;
    return this.supportsSideBranches(parent) && this.forbiddenSideBranch(parent) !== side;
  }

  /** 父节点本身设了非水平自有结构导致不能挂上下分支（改回「跟随上级」即可恢复） */
  private parentOwnLayoutBlocksSide(parent: MindNode): boolean {
    const base = this.focusRoot ?? this.doc?.root;
    if (!base || parent === base || this.isFloating(parent) || isSummaryTopic(parent)) return false;
    if (!ownLayout(parent) || this.branchLayoutBlocked(parent)) return false;
    return this.supportsSideBranches(parent, true);
  }

  private branchSideParentBlocked(parent: MindNode): string {
    return this.parentOwnLayoutBlocksSide(parent) ? t("why.branchSideParentLayout") : t("why.branchSideStructure");
  }

  private sideGroupOf(n: MindNode): "up" | "down" | "main" {
    if (!n.parent || this.isFloating(n) || isSummaryTopic(n) || !this.supportsSideBranches(n.parent)) return "main";
    if (n.side !== "up" && n.side !== "down") return "main";
    return this.forbiddenSideBranch(n.parent) === n.side ? "main" : n.side;
  }

  private selectionSpansSideGroups(nodes: Iterable<MindNode>): boolean {
    const byParent = new Map<MindNode, Set<string>>();
    for (const n of nodes) {
      if (!n.parent || this.isFloating(n) || isSummaryTopic(n)) continue;
      let set = byParent.get(n.parent);
      if (!set) byParent.set(n.parent, (set = new Set()));
      set.add(this.sideGroupOf(n));
      if (set.size > 1) return true;
    }
    return false;
  }

  /** 紧挨着 sel 新加的兄弟 made：和 sel 在同一边 */
  private followSide(made: MindNode, sel: MindNode): void {
    const side = sel.parent && this.isBothMain(sel.parent) ? this.sideOfKid(sel) : sel.side;
    if (!side || !made.parent) return;
    if ((side === "up" || side === "down") && !this.acceptsBranchSide(made.parent, side)) return;
    this.putOnSide(made, made.parent, side);
  }

  /** 子节点分左右两列的根：左右分布的图的根，设成左右分布的自由主题，或者纵向时间轴（左右两侧）的主主题 */
  private isMapRoot(n: MindNode): boolean {
    if (this.isBothMain(n)) return true;
    if (n === (this.focusRoot ?? this.doc?.root)) return this.baseStructure() === "mindmap";
    return ownLayout(n) === "mindmap" && this.isFloating(n);
  }

  /** 设了自己结构、而且生效的分支根节点，或者画出来的这张图的根 */
  private isStructureRoot(n: MindNode): boolean {
    return n === (this.focusRoot ?? this.doc?.root) || (!!ownLayout(n) && !this.branchLayoutBlocked(n));
  }

  /**
   * node 的子节点按什么结构排：往上找最近的结构根（设了自己结构的分支、或者图的根）。
   * 时间轴、鱼骨图的分支里面不是它本身：横向时间轴和鱼骨图是树形图，纵向时间轴是逻辑图
   */
  private kidsStructure(node: MindNode): Structure {
    const base = this.focusRoot ?? this.doc?.root;
    let sideDir: "org-up" | "org-down" | null = null;
    for (let a: MindNode | null = node; a; a = a.parent) {
      if (!this.isStructureRoot(a)) {
        if (!sideDir && a.parent && !this.isFloating(a) && !isSummaryTopic(a) && (a.side === "up" || a.side === "down") && this.supportsSideBranches(a.parent) && this.forbiddenSideBranch(a.parent) !== a.side) {
          sideDir = a.side === "up" ? "org-up" : "org-down";
        }
        continue;
      }
      if (sideDir) return sideDir;
      const float = this.isFloating(a);
      const left = float ? this.baseStructure() === "mindmap" && (a.float?.x ?? 0) < 0 : this.layout?.placed.get(a.id)?.side === "left";
      const s = plainStructure(a === base ? this.baseStructure() : branchStructure(ownLayout(a)!, left, float).structure);
      if (a === node) return s;
      if (isTimelineH(s) || isFishbone(s)) return "tree-right";
      if (isTimeline(s)) return "logic-right";
      return s;
    }
    return sideDir ?? plainStructure(this.opts.structure);
  }

  /** node 在表格里（表格的根格子也算）：子节点按表格排，格子里不画展开的备注、标注 */
  private inTable(node: MindNode): boolean {
    return isTable(this.kidsStructure(node));
  }

  /**
   * 混合结构：node 不能单独设结构的原因（能设返回 null）。中心主题在工具栏里改；概要主题、自由主题不行；
   * 时间轴、鱼骨图的主主题沿主轴 / 主骨排，第一期也不行（它们下面的主题可以）
   */
  private branchLayoutBlocked(node: MindNode): string | null {
    const base = this.focusRoot ?? this.doc?.root;
    if (!node.parent || node === base) return t("menu.branchLayoutRoot");
    if (isSummaryTopic(node)) return t("menu.branchLayoutTopic");
    // 自由主题单独排，可以设自己的结构（不受中心主题是时间轴、鱼骨图的限制）
    if (this.isFloating(node)) return null;
    const p = node.parent;
    // 父节点设的结构没生效（它自己就不能设）时不算
    const pl = ownLayout(p);
    const ps: Structure | undefined = p === base ? this.baseStructure() : pl && !this.branchLayoutBlocked(p) ? branchStructure(pl, false).structure : undefined;
    if (ps && (isTimeline(ps) || isFishbone(ps))) return t("menu.branchLayoutMainTopic");
    // 表格、框图里面不再嵌别的结构（第一期）
    const inside = this.kidsStructure(p);
    if (isTable(inside)) return t("menu.branchLayoutInTable");
    if (inside === "panels") return t("menu.branchLayoutInPanels");
    return null;
  }

  private branchLayoutMenu(node: MindNode): MenuEntry[] {
    const why = this.branchLayoutBlocked(node);
    if (why) return [{ title: why, disabled: true }];
    // 挂在父节点左边的分支：横向时间轴的主轴会和连向父节点的线叠在一起，不提供
    // 自由主题没有这条线，都能选
    const float = this.isFloating(node);
    const left = this.layout?.placed.get(node.id)?.side === "left";
    const floatLeft = float && this.baseStructure() === "mindmap" && (node.float?.x ?? 0) < 0;
    const leftward = left && !float;
    const against = (l: BranchLayout): string | null => (this.growsAgainstParent(node, l) ? t("why.branchAgainstParent") : null);
    const label = (l: BranchLayout) => (l === "fishbone" ? t("structure.fishbone") : (STRUCTURES.find((s) => s.id === l)?.label ?? l));
    return [
      { title: float ? this.floatInheritLabel(floatLeft) : t("menu.branchLayoutInherit"), checked: !node.layout, run: () => this.setBranchLayout(undefined) },
      { separator: true },
      ...BRANCH_LAYOUTS.map((l): MenuEntry => {
        // 左右分布只给自由主题：普通分支往一边长，再往反方向分会撞上连向父节点的线
        if (l === "mindmap") return { title: label(l), checked: node.layout === l, disabled: !this.isFloating(node), why: t("why.mapFloatOnly"), run: () => this.setBranchLayout(l) };
        const bad = against(l);
        if (bad) return { title: label(l), checked: node.layout === l, disabled: true, why: bad, run: () => this.setBranchLayout(l) };
        return { title: label(l), checked: node.layout === l, disabled: leftward && l.startsWith("timeline-h"), why: t("why.timelineLeft"), run: () => this.setBranchLayout(l) };
      }),
    ];
  }

  /**
   * 自由主题不单独设结构时按什么排，菜单里写清楚：中心主题是组织结构图、树形图这几种时跟着它；
   * 是时间轴、鱼骨图、左右分布时排成逻辑图，写「跟随上级」会让人以为改不了（B 站 琪芽布姬 2026-12-13）
   */
  private floatInheritLabel(left: boolean): string {
    const base = this.baseStructure();
    const own = floatDefault(base);
    if (own === base) return t("menu.branchLayoutFollowRoot");
    // 左右分布的图里摆在中心主题左边的朝左展开
    const id: Structure = left ? "logic-left" : own;
    return t("menu.branchLayoutDefault", { name: STRUCTURES.find((s) => s.id === id)?.label ?? id });
  }

  /**
   * 朝父节点那边长的结构会撞上连向父节点的线：挂在右边的不能向左，挂在下面的不能向上，
   * 挂在上面（组织结构图向上里，父节点在下）的不能向下（组织结构图、树形图、纵向时间轴都往下长）
   */
  private growsAgainstParent(node: MindNode, l: BranchLayout): boolean {
    // 自由主题没有连向父节点的线
    if (this.isFloating(node)) return false;
    const side = this.layout?.placed.get(node.id)?.side;
    // 树形图的子节点挂在左边的竖干上，往左长也会撞上
    if (l === "logic-left" || l === "brace-left") return side === "right" || side === "tree" || side === "tree-up";
    if (l === "org-up") return side === "down";
    return side === "up" && (l === "org-down" || l === "tree-right" || l.startsWith("timeline-v"));
  }

  /** 选中的分支都设成 layout（undefined = 跟随上级） */
  setBranchLayout(layout: BranchLayout | undefined): void {
    if (!this.opts.editable || !this.doc) return;
    const targets = [...this.selected].filter((n) => !this.branchLayoutBlocked(n) && n.layout !== layout && (layout !== "mindmap" || this.isFloating(n)) && !(layout && this.growsAgainstParent(n, layout)));
    if (!targets.length) return;
    for (const n of targets) n.layout = layout;
    this.render();
    this.notify();
  }

  private branchSideBlocked(node: MindNode): string | null {
    const base = this.focusRoot ?? this.doc?.root;
    if (!node.parent || node === base) return t("why.branchSideRoot");
    if (this.isFloating(node)) return t("why.branchSideFloat");
    if (isSummaryTopic(node)) return t("why.branchSideTopic");
    if (!this.supportsSideBranches(node.parent)) return this.branchSideParentBlocked(node.parent);
    return null;
  }

  private branchSideTargetsBlocked(targets: readonly MindNode[], side: "up" | "down" | undefined): string | null {
    if (!targets.length) return null;
    if (targets.length === 1) {
      const w = this.branchSideBlocked(targets[0]);
      if (w) return w;
    } else {
      const parents = new Set(targets.map((n) => n.parent));
      if (parents.size > 1) return t("why.branchSideMixed");
      const blocked = targets.map((n) => this.branchSideBlocked(n)).find((w): w is string => !!w);
      if (blocked) return blocked;
    }
    if ((side === "up" || side === "down") && this.forbiddenSideBranch(targets[0].parent!) === side) {
      return t("why.branchSideAgainstParent");
    }
    return null;
  }

  private branchSideEntry(node: MindNode): MenuEntry {
    const group = this.selected.size > 1 && this.selected.has(node) ? [...this.selected] : [node];
    let why: string | null = null;
    if (group.length === 1) {
      why = this.branchSideBlocked(group[0]);
    } else {
      const parents = new Set(group.map((n) => n.parent));
      const blocked = group.map((n) => this.branchSideBlocked(n)).filter((w): w is string => !!w);
      if (parents.size > 1) why = t("why.branchSideMixed");
      else if (blocked.length) why = blocked[0];
    }
    if (why) return { id: "branchSide", title: t("menu.branchSide"), icon: "arrow-up-down", disabled: true, why, run: () => {} };
    const forbid = this.forbiddenSideBranch(group[0].parent!);
    const sides = new Set(group.map((n) => (n.side === "up" || n.side === "down" ? n.side : "")));
    const cur = sides.size === 1 ? [...sides][0] : null;
    return {
      id: "branchSide",
      title: t("menu.branchSide"),
      icon: "arrow-up-down",
      submenu: [
        { title: t("menu.branchSideMain"), checked: cur === "", run: () => this.setBranchSide(undefined, group) },
        {
          title: t("menu.branchSideUp"),
          checked: cur === "up",
          ...(forbid === "up" ? { disabled: true, why: t("why.branchSideAgainstParent") } : {}),
          run: () => this.setBranchSide("up", group, true),
        },
        {
          title: t("menu.branchSideDown"),
          checked: cur === "down",
          ...(forbid === "down" ? { disabled: true, why: t("why.branchSideAgainstParent") } : {}),
          run: () => this.setBranchSide("down", group, true),
        },
      ],
    };
  }

  setBranchSide(side: "up" | "down" | undefined, targets: MindNode[] = [...this.selected], notifyBlocked = false): void {
    if (!this.opts.editable || !this.doc || !targets.length) return;
    if (this.editing) this.commitEdit();
    const why = this.branchSideTargetsBlocked(targets, side);
    if (why) {
      if (notifyBlocked) this.opts.host?.notice?.(why);
      return;
    }
    const parent = targets[0].parent!;
    if (!applyBranchSide(parent, targets, side, this.forbiddenSideBranch(parent))) return;
    fixTopics(this.doc.root);
    this.render();
    this.notify();
  }

  private changeStructure(s: Structure): void {
    this.setStructure(s);
    this.opts.onStructureChange?.(s);
  }

  private toggleStructureMenu(anchor: HTMLElement): void {
    if (this.structureMenu) {
      this.closeStructureMenu();
      return;
    }
    const menu = this.buildMenu(
      STRUCTURES.map((s) => ({ label: s.label, active: s.id === this.opts.structure, run: () => this.changeStructure(s.id) })),
      anchor,
      () => this.closeStructureMenu(),
    );
    this.structureMenu = menu;
  }

  private closeStructureMenu(): void {
    this.structureMenu?.remove();
    this.structureMenu = null;
  }

  /** 工具栏上方的小菜单，点外面自动关闭 */
  private buildMenu(
    items: { label: string; active?: boolean; run: () => void; color?: string | null; divider?: boolean }[],
    anchor: HTMLElement | null,
    close: () => void,
    point?: { x: number; y: number },
    /** 打开它的按钮：点它由按钮自己收起，不算「点外面」 */
    opener?: HTMLElement,
  ): HTMLElement {
    const menu = createDiv();
    menu.className = "mm-menu";
    menu.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    let cleanup = () => undefined as void;
    const closeAll = () => {
      // 同上：菜单按钮带着焦点被删掉，焦点要收回画布
      const refocus = menu.contains(this.el.ownerDocument.activeElement);
      cleanup();
      close();
      if (refocus) this.el.focus({ preventScroll: true });
    };
    for (const it of items) {
      const b = createEl("button");
      b.type = "button";
      b.className = "mm-menu-item" + (it.active ? " is-active" : "") + (it.divider ? " has-divider" : "");
      // 面包屑的同级列表：主题有颜色时前面一个色点，和大纲面板一样（#43）
      if (it.color) {
        const dot = b.createSpan({ cls: "mm-outline-dot" });
        dot.dataset.color = it.color;
        if (!/^[a-z]+$/.test(it.color)) dot.style.background = it.color;
      }
      b.appendText(it.label);
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        closeAll();
        it.run();
      });
      menu.append(b);
    }
    this.el.append(menu);
    const host = this.el.getBoundingClientRect();
    const clampX = (x: number) => Math.max(4, Math.min(x, host.width - menu.offsetWidth - 4));
    const clampY = (y: number) => Math.max(4, Math.min(y, host.height - menu.offsetHeight - 4));
    if (!anchor) {
      menu.style.left = `${clampX(point?.x ?? 0)}px`;
      menu.style.top = `${clampY(point?.y ?? 0)}px`;
    } else this.placeAtAnchor(menu, anchor);
    cleanup = this.dismissOnOutside(menu, closeAll, opener);
    return menu;
  }

  /** 弹出的菜单、面板摆在按钮旁边：工具栏里的按钮按工具栏位置决定弹出方向，其他地方（节点工具栏）一律向上弹 */
  private placeAtAnchor(menu: HTMLElement, anchor: HTMLElement): void {
    const host = this.el.getBoundingClientRect();
    const clampX = (x: number) => Math.max(4, Math.min(x, host.width - menu.offsetWidth - 4));
    const clampY = (y: number) => Math.max(4, Math.min(y, host.height - menu.offsetHeight - 4));
    const r = anchor.getBoundingClientRect();
    const pos: ToolbarPosition = anchor.closest(".gg-mm-toolbar") ? this.toolbarPos : "bottom";
    if (pos === "left" || pos === "right") {
      menu.style.left = `${clampX(pos === "left" ? r.right - host.left + 8 : r.left - host.left - menu.offsetWidth - 8)}px`;
      menu.style.top = `${clampY(r.top - host.top + r.height / 2 - menu.offsetHeight / 2)}px`;
    } else {
      menu.style.left = `${clampX(r.left - host.left + r.width / 2 - menu.offsetWidth / 2)}px`;
      menu.style.top = `${clampY(pos === "top" ? r.bottom - host.top + 6 : r.top - host.top - menu.offsetHeight - 6)}px`;
    }
  }

  // ---------- 节点浮动工具栏 ----------

  private buildNodebar(): HTMLElement {
    const bar = createDiv();
    bar.className = "mm-nodebar";
    bar.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    // 颜色、按钮各成一组：窄屏折行时整组换行，不会从按钮中间断开
    const colors = createDiv();
    colors.className = "mm-nodebar-group";
    const swatch = (color: string | null) => {
      const b = createEl("button");
      b.type = "button";
      b.className = "mm-swatch";
      this.tip(b, !color ? t("canvas.themeColor") : color === NO_FILL ? t("canvas.noFill") : t("canvas.colorTip", { color: colorLabel(color) }));
      // 主题默认色：圆点的颜色在 paintThemeSwatch 里跟着选中的节点换
      if (!color) b.classList.add("is-theme");
      else if (color !== NO_FILL) b.style.setProperty("--swatch", color.startsWith("#") ? color : `var(--mm-c-${color})`);
      else b.append(icon("none"));
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.applyColor(color);
      });
      colors.append(b);
    };
    swatch(null);
    swatch(NO_FILL);
    for (const c of this.nodeColors()) swatch(c);
    // 「···」：色板里选任意颜色（写成 %%#e5484d%% 这样的色值）
    const more = createEl("button");
    more.type = "button";
    more.className = "mm-swatch-more";
    more.textContent = "···";
    this.tip(more, t("palette.nodeMore"));
    more.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.toggleColorPalette("node", more);
    });
    colors.append(more);
    const tools = new Map<string, HTMLElement>();
    const tool = (id: string, iconName: string, title: string, onClick: (ev: MouseEvent) => void) => {
      const b = createEl("button");
      b.type = "button";
      b.className = "mm-tool";
      b.dataset.tool = id;
      this.tip(b, title);
      b.append(icon(iconName));
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onClick(ev);
      });
      tools.set(id, b);
    };
    // 文字颜色、荧光笔：左半边套用上次的颜色（作用于整个节点的文字），▾ 打开色板；和格式栏里的一样
    const split = (id: string, kind: "text" | "bg") => {
      const el = createColorSplit({
        doc: this.el.ownerDocument,
        cls: kind === "text" ? "is-text-color" : "is-highlighter",
        title: kind === "text" ? t("bar.textColor") : t("bar.highlight"),
        caretTitle: kind === "text" ? t("palette.textMore") : t("palette.bgMore"),
        face: (f) => (kind === "text" ? (f.textContent = "A") : f.append(icon("highlighter"))),
        current: () => this.currentColor(kind),
        paintBar: (b, c) => paintColor(b, c, kind),
        tip: (b, text) => this.tip(b, text),
        onApply: () => {
          const c = this.currentColor(kind);
          if (c) this.formatText(colorFormat(kind, c));
        },
        onOpen: (anchor) => this.toggleColorPalette(kind, anchor),
      });
      el.dataset.tool = id;
      tools.set(id, el);
    };
    split("textColor", "text");
    split("highlight", "bg");
    tool("fontSize", "fontSize", t("bar.fontSize"), () => this.toggleSizeMenu(tools.get("fontSize")!));
    tool("nodeBorder", "nodeBorder", t("bar.nodeBorder"), () => this.toggleBorderMenu(tools.get("nodeBorder")!));
    tool("child", "child", t("canvas.addChildTip", { key: "Tab" }), () => this.addChildToSelected());
    tool("sibling", "sibling", t("canvas.addSiblingTip", { key: sc("Enter") }), () => this.addSiblingToSelected(false));
    tool("marker", "marker", t("canvas.markersTip"), () => this.toggleMarkerPicker());
    tool("note", "note", t("canvas.noteTip", { key: sc("Mod", "Shift", "M") }), () => {
      if (this.primary) this.toggleNotePopover(this.primary, true);
    });
    tool("box", "box", t("canvas.boxTip", { key: sc("Mod", "Shift", "B") }), (ev) => this.boxButton(ev));
    if (this.opts.host?.pickNote) tool("link", "link", t("canvas.linkTip", { key: sc("Mod", "K") }), () => void this.linkSelectedToNote());
    tool("copy", "copy", t("canvas.copyTip", { key: sc("Mod", "C") }), () => this.copySelection());
    tool("paste", "paste", t("canvas.pasteTip", { key: sc("Mod", "V") }), () => void this.pasteFromClipboard());
    tool("trash", "trash", t("canvas.deleteTip", { key: "Delete" }), () => this.deleteSelected());
    // 可选按钮（设置里打开才显示）
    tool("rel", "rel", t("menu.addRel"), () => {
      if (this.primary) this.startRel(this.primary);
    });
    tool("media", "media", t("menu.insertMedia"), () => {
      if (this.primary) this.pickMedia(this.primary);
    });
    tool("table", "table", t("menu.insertTable"), () => {
      if (this.primary) this.tableMenuEntry(this.primary).run?.();
    });
    tool("fold", "fold", t("canvas.foldTip", { key: "/" }), () => {
      if (this.primary?.children.length) this.toggleFold(this.primary);
    });
    tool("moveUp", "up", t("canvas.moveUpTip", { key: sc("Alt", "↑") }), () => this.moveSelection("up"));
    tool("moveDown", "down", t("canvas.moveDownTip", { key: sc("Alt", "↓") }), () => this.moveSelection("down"));
    // 按设置里的顺序摆：颜色自成一组，相邻的按钮合成一组，组和组之间一条分隔线
    const layout = this.opts.nodebarLayout?.() ?? mergeLayout(undefined, NODEBAR_DEFAULT);
    const groups: HTMLElement[] = [];
    let run: HTMLElement | null = null;
    for (const item of layout) {
      if (!item.on) continue;
      if (item.id === "colors") {
        groups.push(colors);
        run = null;
        continue;
      }
      const b = tools.get(item.id);
      if (!b) continue;
      if (!run) {
        run = createDiv();
        run.className = "mm-nodebar-group";
        groups.push(run);
      }
      run.append(b);
    }
    groups.forEach((g, i) => {
      if (i > 0) {
        const sep = createSpan();
        sep.className = "mm-tool-sep";
        bar.append(sep);
      }
      bar.append(g);
    });
    if (this.opts.onNodebarPosChange) this.setupNodebarDrag(bar);
    return bar;
  }

  /**
   * 手机版 Obsidian 底部有一条悬浮导航栏（.mobile-navbar），电脑上右下角有状态栏，会盖住画布底部。
   * 量出它压住画布的高度，写进 --mm-bottom-inset，底部工具栏和搜索框据此抬高。
   */
  private updateBottomInset(): void {
    const r = this.el.getBoundingClientRect();
    const desktop = !this.el.ownerDocument.body.classList.contains("is-mobile");
    const inset = this.bottomCover(r.left, r.right);
    // 电脑上没被压着就和别的位置一样离底边 12px（样式表里没量过时的默认值是 44px，给状态栏留的）
    const v = inset > 0 ? `${Math.round(inset + 8)}px` : desktop ? "12px" : "";
    if (this.el.style.getPropertyValue("--mm-bottom-inset") !== v) {
      if (v) this.el.style.setProperty("--mm-bottom-inset", v);
      else this.el.style.removeProperty("--mm-bottom-inset");
      this.scheduleMinimap();
    }
    this.updateSideInset();
  }

  /**
   * 左右两侧的竖排工具栏：居中摆着会被右下角的状态栏（手机上是底部导航栏）压到时，底边抬到它上面，
   * 高度不足先收紧间距和留白，不缩小按钮；仍放不下时在剩下的高度里滚动。空间够用就照旧居中。
   * 变量写在工具栏自己身上，别挂画布上（改一次所有节点都要重算样式）
   */
  private updateSideInset(): void {
    const bar = this.toolbar;
    if (!bar) return;
    const wasCompact = bar.hasAttribute("data-compact");
    const scrollTop = bar.scrollTop;
    // 先量原间距需要的高度，再决定是否收紧。用 data 属性，不触发整理按钮的 class 观察器；
    // 不能按收紧后的高度决定，否则刚放得下就会恢复原间距、来回切换。
    bar.removeAttribute("data-compact");
    let v = "";
    if (!this.opts.embedded && (this.toolbarPos === "left" || this.toolbarPos === "right")) {
      const b = bar.getBoundingClientRect();
      const cover = b.width > 0 ? this.bottomCover(b.left, b.right) : 0;
      if (b.width > 0) {
        const h = this.el.clientHeight;
        const gap = cover > 0 ? Math.round(cover + 8) : 12;
        const normal = bar.scrollHeight + bar.offsetHeight - bar.clientHeight;
        if (normal > h - 12 - gap) bar.dataset.compact = "";
        // 按钮全摆出来要多高（滚动时 scrollHeight 也是全高），加上边框
        const natural = bar.scrollHeight + bar.offsetHeight - bar.clientHeight;
        if (cover > 0 && h / 2 + natural / 2 > h - gap) v = `${gap}px`;
      }
    }
    bar.scrollTop = scrollTop;
    if (bar.style.getPropertyValue("--mm-side-inset") === v) {
      if (wasCompact !== bar.hasAttribute("data-compact")) this.scheduleMinimap();
      return;
    }
    bar.classList.toggle("is-above-status", !!v);
    if (v) bar.style.setProperty("--mm-side-inset", v);
    else bar.style.removeProperty("--mm-side-inset");
    // 小地图、适应画布按工具栏的位置让开
    this.scheduleMinimap();
  }

  /**
   * 手机上软键盘弹着时，屏幕上看得见的最下沿（client 坐标）；没弹出（或不是手机）返回 null。
   * 安卓上 Obsidian 写 --keyboard-height 并把整个界面缩短；iOS 上键盘盖在网页上面，按 --keyboard-height 或 visualViewport 变矮算
   */
  private keyboardTop(): number | null {
    const doc = this.el.ownerDocument;
    if (!doc.body.classList.contains("is-mobile")) return null;
    const win = doc.defaultView ?? window;
    const kb = parseFloat(win.getComputedStyle(doc.documentElement).getPropertyValue("--keyboard-height")) || 0;
    const vv = win.visualViewport;
    const vvBottom = vv ? vv.offsetTop + vv.height : win.innerHeight;
    // 地址栏、取整这类一两像素的差不算键盘
    if (kb < 1 && vvBottom > win.innerHeight - 40) return null;
    return Math.min(vvBottom, win.innerHeight - kb);
  }

  private kbEditing = false;

  /**
   * 手机上编辑节点、软键盘弹着（#92）：底部工具栏（和收起后的小把手）先让开，免得被顶到键盘上方盖住编辑框；
   * 编辑的节点挪回键盘上方看得见的地方。收起键盘、结束编辑就恢复，不动用户自己收起 / 展开工具栏的状态（只加一个类名）
   */
  private updateKeyboardEditing(): void {
    const on = !!this.editing && this.keyboardTop() !== null;
    if (on !== this.kbEditing) {
      this.kbEditing = on;
      this.el.classList.toggle("is-kb-editing", on);
    }
    if (on && this.editing) this.ensureVisible(this.editing);
  }

  /** 画布旁边的面板底部被状态栏（手机上是导航栏）盖住多高 */
  coverOver(panel: HTMLElement): number {
    const r = panel.getBoundingClientRect();
    return this.bottomCover(r.left, r.right, panel);
  }

  /** 画布挪了位置、大小没变（大纲面板换边）：右下角的状态栏压不压着它要重新量 */
  moved(): void {
    this.updateBottomInset();
  }

  private insetTimer: number | null = null;

  private stopInsetWatch(): void {
    if (this.insetTimer !== null) window.clearInterval(this.insetTimer);
    this.insetTimer = null;
  }

  /**
   * 手机、平板上底部的栏是滑进来、滑出去的（收起键盘时），等它停稳再量一次。等的时候只看位置、不写：
   * --mm-bottom-inset 挂在画布上，改一次所有节点都要重算样式，大图上跟着动画一帧帧改会卡
   */
  private settleBottomInset(): void {
    this.stopInsetWatch();
    if (this.opts.embedded || !this.el.ownerDocument.body.classList.contains("is-mobile")) return;
    const cover = () => {
      const r = this.el.getBoundingClientRect();
      return this.bottomCover(r.left, r.right);
    };
    const settled = settleWatch(cover());
    this.insetTimer = window.setInterval(() => {
      if (!settled(cover())) return;
      this.stopInsetWatch();
      this.updateBottomInset();
    }, SETTLE_STEP);
  }

  /**
   * 画布底部被盖住的高度，只算和屏幕上 [left, right) 这段横向范围重叠的：电脑上是右下角的状态栏，手机上是底部悬浮导航栏。
   * 看有没有画出来，不看 offsetParent：手机上那条导航栏是 position: fixed，offsetParent 永远是 null，
   * 以前因此当它不存在，脑图的工具栏被它挡住（#37）。电脑上的状态栏只压在最右下那个窗格上，分屏时别的窗格不受影响
   */
  private bottomCover(left: number, right: number, host = this.el): number {
    const doc = host.ownerDocument;
    const desktop = !doc.body.classList.contains("is-mobile");
    const r = host.getBoundingClientRect();
    let cover = 0;
    for (const b of doc.querySelectorAll<HTMLElement>(desktop ? ".status-bar" : ".mobile-navbar, .mobile-toolbar")) {
      const br = b.getBoundingClientRect();
      if (!(br.width > 0 && br.height > 0) || getComputedStyle(b).visibility === "hidden") continue;
      if (br.top < r.bottom && br.bottom > r.top && br.left < Math.min(right, r.right) && br.right > Math.max(left, r.left)) cover = Math.max(cover, r.bottom - br.top);
    }
    return cover;
  }

  // ---------- 原地复习 ----------

  // ---------- 禅模式（#43） ----------

  private zen: { exit: HTMLElement; timer: number; onMove: () => void } | null = null;

  isZen(): boolean {
    return !!this.zen;
  }

  /**
   * 禅模式：工具栏、节点浮动栏、大纲面板都藏起来（选中文字出的格式栏照常）（CSS 按 is-zen），面包屑平时透明、移到上面才出来；
   * 键盘、右键菜单照常。鼠标一动右上角淡淡出一个「退出禅模式」，停 2 秒隐去（手机上常驻半透明）。只在这个标签页里、不记住
   */
  /** 格式栏挂在 body 上：body 上记着这个窗口里有没有开着禅模式的脑图，样式按它藏格式栏（不用 :has） */
  private markZenBody(): void {
    const doc = this.el.ownerDocument;
    doc.body.classList.toggle("gg-mm-has-zen", !!doc.querySelector(".gg-mm-root.is-zen"));
  }

  setZen(on: boolean): void {
    if (!this.opts.onZen || on === !!this.zen) return;
    if (on) {
      this.closeQuickSettings();
      this.closeFoldMenu();
      const exit = this.el.createEl("button", { cls: "mm-zen-exit", attr: { type: "button" } });
      exit.append(icon("minimize"));
      exit.createSpan({ cls: "mm-zen-exit-label", text: t(this.present ? "present.exitShort" : "canvas.zenExit") });
      exit.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      exit.addEventListener("click", (ev) => {
        ev.stopPropagation();
        // 演示中（演示自动进了禅模式）：这个按钮就是退出演示，只退禅模式会剩下淡掉、锁着的半个演示
        if (this.present) this.endPresent();
        else this.setZen(false);
      });
      const z = {
        exit,
        timer: 0,
        onMove: () => {
          exit.classList.add("is-shown");
          window.clearTimeout(z.timer);
          z.timer = window.setTimeout(() => exit.classList.remove("is-shown"), 2000);
        },
      };
      this.zen = z;
      this.el.addEventListener("pointermove", z.onMove);
      this.el.classList.add("is-zen");
      this.markZenBody();
      this.updateBottomInset();
    } else {
      const z = this.zen;
      if (!z) return;
      this.zen = null;
      window.clearTimeout(z.timer);
      this.el.removeEventListener("pointermove", z.onMove);
      z.exit.remove();
      this.el.classList.remove("is-zen");
      this.markZenBody();
      this.updateBottomInset();
      this.positionNodebar();
    }
    this.opts.onZen(on);
    this.el.focus({ preventScroll: true });
  }

  isMapReviewing(): boolean {
    return !!this.mapReview;
  }

  /**
   * 原地复习：进背诵模式（高亮、答案、选择题都遮着），到期的题一道道选中、移到中间，
   * 节点下面浮出「显示答案」，揭开后换成四个评分按钮。顶上一条显示剩余数和退出
   */
  startMapReview(driver: MapReviewDriver): void {
    if (this.mapReview) this.endMapReview();
    const prevRecite = this.recite;
    if (!prevRecite) this.setRecite(true);
    const bar = this.el.createDiv({ cls: "mm-review-bar" });
    const pop = this.el.createDiv({ cls: "mm-review-pop" });
    for (const el of [bar, pop]) {
      // 按下按钮不抢焦点：按钮点完就重画掉了，焦点跟着丢，后面的空格、1–4 就送不到画布
      el.addEventListener("pointerdown", (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
      });
      el.addEventListener("mousedown", (ev) => ev.preventDefault());
      el.addEventListener("dblclick", (ev) => ev.stopPropagation());
      el.addEventListener("wheel", (ev) => ev.stopPropagation(), { passive: true });
    }
    this.el.classList.add("is-map-review");
    this.mapReview = { driver, node: null, kind: null, shown: false, prevRecite, unfolded: [], bar, pop, start: Date.now(), timer: 0 };
    // 复习时不拆标点，题目照常只遮高亮
    this.syncReciteClasses();
    this.el.focus({ preventScroll: true });
    void this.nextReviewCard();
  }

  endMapReview(): void {
    const r = this.mapReview;
    if (!r) return;
    this.mapReview = null;
    window.clearTimeout(r.timer);
    r.bar.remove();
    r.pop.remove();
    this.el.classList.remove("is-map-review");
    for (const el of this.el.querySelectorAll(".is-review-current")) el.classList.remove("is-review-current");
    // 为了出题临时展开的分支折回去（只改了内存，没写文件）
    for (const n of r.unfolded) n.folded = true;
    if (r.unfolded.length) this.render();
    if (!r.prevRecite) this.setRecite(false);
    else {
      // 回到复习前的背诵模式：开着「只留标点」的话重新拆开
      this.syncReciteClasses();
      this.coverAll();
    }
    r.driver.finish();
  }

  // ---------- 演示模式 ----------

  /** 演示进行中（见 present-core.ts）：锁住编辑、进禅模式，退出时把视口、选中、锁定、禅模式都还原 */
  private present: {
    route: MindNode[];
    state: PresentState;
    /** 讲到的节点从中心主题到它的 id 链：图变了靠它认回来 */
    path: string[];
    bar: HTMLElement;
    prevLocked: boolean;
    prevZen: boolean;
    prevView: { k: number; tx: number; ty: number };
    prevSel: string | null;
    down: { x: number; y: number; node: string | null; touch: boolean } | null;
    cleanup: () => void;
    anim: number;
  } | null = null;

  isPresenting(): boolean {
    return !!this.present;
  }

  private presentRouteNow(): MindNode[] {
    return this.doc ? presentRoute(this.doc.root, { leaves: this.opts.presentLeaves?.() ?? false }) : [];
  }

  /** 开始演示；from 是从哪个节点讲起（右键「从这里开始演示」），不给从中心主题讲 */
  startPresent(from: MindNode | null = null): void {
    if (!this.doc || this.present || this.opts.embedded) return;
    if (this.mapReview) this.endMapReview();
    if (this.editing) this.commitEdit();
    this.closePopover();
    this.closeQuickSettings();
    this.closeFoldMenu();
    if (this.focusRoot) this.exitFocus(true, false);
    const prevLocked = this.locked;
    const prevZen = !!this.zen;
    const prevView = { k: this.k, tx: this.tx, ty: this.ty };
    const prevSel = this.getSelectedPath();
    this.setLocked(true);
    if (!prevZen) this.setZen(true);
    this.zenExitLabel(true);
    const bar = this.el.createDiv({ cls: "mm-present-bar" });
    // 按下按钮不抢焦点，点完接着能用方向键翻页
    bar.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    bar.addEventListener("mousedown", (ev) => ev.preventDefault());
    bar.addEventListener("dblclick", (ev) => ev.stopPropagation());
    bar.addEventListener("wheel", (ev) => ev.stopPropagation(), { passive: true });
    // 节点上的按下、双击、右键都截下来：点节点是跳过去，不选中、不拖、不编辑；空白处照常能拖着平移
    const inBar = (ev: Event) => !!(ev.target as HTMLElement).closest?.(".mm-present-bar, .mm-zen-exit, .mm-popover");
    const onDown = (ev: PointerEvent) => {
      const p = this.present;
      if (!p || inBar(ev) || ev.button > 0) return;
      const nodeEl = (ev.target as HTMLElement).closest?.<HTMLElement>(".gg-mm-node");
      p.down = { x: ev.clientX, y: ev.clientY, node: nodeEl?.dataset.id ?? null, touch: ev.pointerType === "touch" };
      if (nodeEl) {
        ev.stopPropagation();
        ev.preventDefault();
      }
    };
    const onUp = (ev: PointerEvent) => {
      const p = this.present;
      const d = p?.down;
      if (!p || !d) return;
      p.down = null;
      const dx = ev.clientX - d.x;
      const dy = ev.clientY - d.y;
      const swipe = d.touch ? presentSwipe(dx, dy) : null;
      if (swipe) return this.presentAct(swipe);
      if (!d.node || Math.hypot(dx, dy) > 6) return;
      ev.stopPropagation();
      const node = this.nodeById.get(d.node);
      if (node) this.presentGo(clickNode(p.route, node));
    };
    const swallow = (ev: Event) => {
      if (inBar(ev)) return;
      ev.stopPropagation();
      ev.preventDefault();
    };
    const swallowNode = (ev: Event) => {
      if ((ev.target as HTMLElement).closest?.(".gg-mm-node")) swallow(ev);
    };
    this.el.addEventListener("pointerdown", onDown, true);
    this.el.addEventListener("pointerup", onUp, true);
    this.el.addEventListener("click", swallowNode, true);
    this.el.addEventListener("dblclick", swallow, true);
    this.el.addEventListener("contextmenu", swallow, true);
    this.el.addEventListener("dragstart", swallow, true);
    const cleanup = () => {
      this.el.removeEventListener("pointerdown", onDown, true);
      this.el.removeEventListener("pointerup", onUp, true);
      this.el.removeEventListener("click", swallowNode, true);
      this.el.removeEventListener("dblclick", swallow, true);
      this.el.removeEventListener("contextmenu", swallow, true);
      this.el.removeEventListener("dragstart", swallow, true);
    };
    const route = this.presentRouteNow();
    this.present = { route, state: startState(route, from), path: [], bar, prevLocked, prevZen, prevView, prevSel, down: null, cleanup, anim: 0 };
    this.el.classList.add("is-presenting");
    this.scheduleMinimap();
    this.select(null);
    this.syncRangeHandles();
    this.el.focus({ preventScroll: true });
    this.applyPresent(true);
  }

  /** 右上角「退出禅模式」按钮：演示中写「退出演示」（点它结束演示） */
  private zenExitLabel(presenting: boolean): void {
    const label = this.zen?.exit.querySelector(".mm-zen-exit-label");
    if (label) label.textContent = t(presenting ? "present.exitShort" : "canvas.zenExit");
  }

  endPresent(): void {
    const p = this.present;
    if (!p) return;
    this.present = null;
    this.presentOn = null;
    this.presentRings = [];
    if (p.anim) this.el.win.cancelAnimationFrame(p.anim);
    p.cleanup();
    p.bar.remove();
    this.el.classList.remove("is-presenting", "is-present-all");
    this.scheduleMinimap();
    this.syncRangeHandles();
    for (const el of this.el.querySelectorAll(".is-present-on, .is-present-ring")) el.classList.remove("is-present-on", "is-present-ring");
    if (!p.prevZen) this.setZen(false);
    else this.zenExitLabel(false);
    if (!p.prevLocked) this.setLocked(false);
    this.k = p.prevView.k;
    this.tx = p.prevView.tx;
    this.ty = p.prevView.ty;
    this.applyTransform();
    this.landFlight();
    if (p.prevSel !== null) this.selectPath(p.prevSel);
    this.el.focus({ preventScroll: true });
  }

  presentAct(a: PresentAction): void {
    const p = this.present;
    if (!p) return;
    if (a === "exit") return this.endPresent();
    this.presentGo(presentStep(p.state, a, p.route.length));
  }

  private presentGo(s: PresentState): void {
    const p = this.present;
    if (!p) return;
    p.state = s;
    this.applyPresent(true);
  }

  private onPresentKey(ev: KeyboardEvent): boolean {
    if (!this.present) return false;
    const a = presentKey(ev.key, { meta: ev.metaKey, ctrl: ev.ctrlKey, alt: ev.altKey, shift: ev.shiftKey });
    if (a) {
      ev.preventDefault();
      ev.stopPropagation();
      this.presentAct(a);
      return true;
    }
    if (ev.metaKey || ev.ctrlKey || ev.altKey) {
      // ⌘Z、⌘X 这些会改图：演示时不做；⌘F、⌘+ 这类交给原来的处理
      if (["z", "x", "v", "y", "d", "b", "i", "u"].includes(ev.key.toLowerCase())) {
        ev.preventDefault();
        ev.stopPropagation();
        return true;
      }
      return false;
    }
    // 别的键（Tab、Delete、F2、字母……）演示时都不处理，免得改到图
    ev.preventDefault();
    ev.stopPropagation();
    return true;
  }

  /** 按现在讲到哪给节点、连线、标注、备注卡片上色，更新底部的条，镜头飞过去 */
  private applyPresent(animate: boolean): void {
    const p = this.present;
    if (!p || !this.doc || !this.layout) return;
    // 图变了：讲解顺序重新算，按 id 链认回原来讲到的节点
    const route = this.presentRouteNow();
    const same = route.length === p.route.length && route.every((n, i) => n.id === p.route[i].id);
    if (!same) p.state = reanchor(route, p.state, p.path, p.route.length);
    p.route = route;
    const cur = route[p.state.pos];
    if (cur) {
      const chain: string[] = [];
      for (let n: MindNode | null = cur; n; n = n.parent) chain.unshift(n.id);
      p.path = chain;
    }
    const look = presentLook(route, p.state);
    const normal = look.normal;
    if (normal) {
      // 正常显示的节点挂着的概要主题也正常
      walkMap(this.doc.root, (n) => {
        if (n.summary?.topic && normal.has(n.id)) normal.add(n.summary.topic.id);
      });
    }
    const on = (id: string | undefined) => !normal || (!!id && normal.has(id));
    this.presentOn = (id) => on(id);
    this.presentRings = look.rings;
    this.el.classList.toggle("is-present-all", !normal);
    for (const [id, el] of this.els) {
      el.classList.toggle("is-present-on", on(id));
      el.classList.toggle("is-present-ring", look.rings.includes(id));
    }
    for (const path of this.edgePaths) path.classList.toggle("is-present-on", on(path.dataset.child));
    for (const rect of this.panelRects.values()) rect.classList.toggle("is-present-on", on(rect.dataset.node));
    this.panelSigs = new WeakMap();
    for (const [id, el] of this.calloutEls) el.classList.toggle("is-present-on", on(id));
    for (const [id, el] of this.noteEls) el.classList.toggle("is-present-on", on(id));
    this.paintPresentBar(cur ?? null);
    this.presentCamera(look.frame, animate);
  }

  private paintPresentBar(cur: MindNode | null): void {
    const p = this.present;
    if (!p) return;
    const bar = p.bar;
    bar.empty();
    const prog = presentProgress(p.state, p.route.length);
    const btn = (name: string, label: string, a: PresentAction, disabled = false) => {
      const b = bar.createEl("button", { cls: "mm-present-btn", attr: { type: "button", "data-act": a } });
      b.append(icon(name));
      this.tip(b, label, "fixed", "top");
      b.toggleClass("is-disabled", disabled);
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.presentAct(a);
        this.el.focus({ preventScroll: true });
      });
      return b;
    };
    btn("prev", t("present.prev"), "prev", p.state.pos === 0 && !p.state.peek && !p.state.ring);
    const crumbs = bar.createDiv({ cls: "mm-present-crumbs" });
    if (cur && !p.state.peek) {
      const chain: MindNode[] = [];
      for (let n: MindNode | null = cur; n; n = n.parent) chain.unshift(n);
      chain.forEach((n, i) => {
        if (i > 0) crumbs.createSpan({ cls: "mm-present-crumb-sep", text: "›" });
        crumbs.createSpan({ cls: "mm-present-crumb" + (i === chain.length - 1 ? " is-current" : ""), text: plainText(n.text) || t("canvas.emptyNode") });
      });
    } else crumbs.createSpan({ cls: "mm-present-crumb is-current", text: t("present.overview") });
    // 全图时面包屑那里已经写着「全图」，不再重复
    if (prog) bar.createSpan({ cls: "mm-present-count", text: `${prog.at} / ${prog.of}` });
    btn("next", t("present.next"), "next", p.state.pos >= p.route.length && !p.state.peek);
    btn("fit", t("present.toggleOverview"), "overview", p.state.pos >= p.route.length).classList.toggle("is-active", p.state.peek || p.state.pos >= p.route.length);
    btn("close", t("present.exit"), "exit");
    const line = bar.createDiv({ cls: "mm-present-progress" });
    const ratio = p.route.length ? Math.min(1, (p.state.pos + (p.state.pos >= p.route.length ? 0 : 1)) / p.route.length) : 1;
    line.setCssStyles({ width: `${Math.round(ratio * 1000) / 10}%` });
  }

  /** 镜头：框住这一步要看的节点（null 整张图），平移和缩放一起动 */
  private presentCamera(frame: string[] | null, animate: boolean): void {
    const p = this.present;
    if (!p || !this.layout) return;
    const target = () => {
      const layout = this.layout!;
      let b = layout.bounds;
      if (frame) {
        let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
        for (const id of frame) {
          const at = layout.placed.get(id);
          if (!at) continue;
          // 讲到框图里的一个框：看到整个框；它的上级只要标题露着
          const q = id === frame[0] ? outerBox(at) : at;
          x1 = Math.min(x1, q.x);
          y1 = Math.min(y1, q.y);
          x2 = Math.max(x2, q.x + q.w);
          y2 = Math.max(y2, q.y + q.h);
        }
        if (x1 < Infinity) b = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      }
      // 演示条占掉的底部：手机上它要躲开底栏（--mm-bottom-inset），按它的实际位置算，镜头别把节点放到它后面
      const barH = p.bar.offsetHeight ? Math.max(0, this.el.getBoundingClientRect().bottom - p.bar.getBoundingClientRect().top) + 8 : 0;
      return frameView(b, { w: this.el.clientWidth, h: this.el.clientHeight, bottom: barH }, { pad: FIT_PADDING, minK: MIN_ZOOM, maxK: frame ? 1.6 : 1 });
    };
    let to = target();
    const win = this.el.win;
    if (p.anim) win.cancelAnimationFrame(p.anim);
    p.anim = 0;
    this.stopPanAnim();
    // 大图：起飞前把路上要用的节点建好；建出来的尺寸和估的不一样会重新排版，终点按新的排版再算一遍
    if (animate && this.prepareFlight(to)) to = target();
    if (!animate) {
      this.k = to.k;
      this.tx = to.tx;
      this.ty = to.ty;
      this.applyTransform();
      return;
    }
    const from = { k: this.k, tx: this.tx, ty: this.ty };
    const start = performance.now();
    const ms = 360;
    const tick = (now: number) => {
      if (this.present !== p) return;
      const u = Math.min(1, (now - start) / ms);
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      // 缩放按对数插值，放大缩小的快慢看起来一样；平移跟着屏幕中心走，不先偏出去再拐回来
      const k = from.k * Math.pow(to.k / from.k, e);
      const cx = this.el.clientWidth / 2;
      const cy = this.el.clientHeight / 2;
      const wx = (cx - from.tx) / from.k + ((cx - to.tx) / to.k - (cx - from.tx) / from.k) * e;
      const wy = (cy - from.ty) / from.k + ((cy - to.ty) / to.k - (cy - from.ty) / from.k) * e;
      this.k = k;
      this.tx = cx - wx * k;
      this.ty = cy - wy * k;
      this.applyTransform();
      p.anim = u < 1 ? win.requestAnimationFrame(tick) : 0;
      if (!p.anim) this.landFlight();
    };
    p.anim = win.requestAnimationFrame(tick);
  }

  // ---------- 缩略图（见 minimap-core.ts） ----------

  private minimap: { el: HTMLElement; map: HTMLCanvasElement; frame: HTMLElement; s: number; o: { x: number; y: number }; bounds: Bounds } | null = null;
  private minimapFrame = 0;

  /** 下一帧重画缩略图（排版、窗格大小、设置变了）；一帧里只画一次 */
  scheduleMinimap(): void {
    if (this.minimapFrame) return;
    this.minimapFrame = this.el.win.requestAnimationFrame(() => {
      this.minimapFrame = 0;
      this.drawMinimap();
      this.drawLegend();
    });
  }

  // ---------- 颜色图例 ----------

  private legend: HTMLElement | null = null;
  private legendSig = "";

  /** 右上角列出这张图用到的、起了名字的节点颜色；没开、没有起名字的颜色、演示时都不显示 */
  private drawLegend(): void {
    const doc = this.doc;
    let entries: { color: string; name: string }[] = [];
    if (doc && !this.present && this.opts.colorLegend?.()) {
      const names = colorNamesNow();
      if (names && Object.keys(names.node).length) {
        const used: string[] = [];
        walkMap(doc.root, (n) => {
          if (n.color && n.color !== NO_FILL) used.push(n.color);
        });
        entries = legendEntries(names, this.nodeColors(), used);
      }
    }
    const sig = JSON.stringify(entries);
    if (sig === this.legendSig && (!entries.length || this.legend?.isConnected)) return;
    this.legendSig = sig;
    this.legend?.remove();
    this.legend = null;
    if (!entries.length) return;
    const el = this.el.createDiv({ cls: "mm-legend", attr: { role: "list", "aria-label": t("canvas.colorLegend") } });
    for (const e of entries) {
      const row = el.createDiv({ cls: "mm-legend-item", attr: { role: "listitem" } });
      row.dataset.color = e.color;
      paintColor(row.createSpan({ cls: "mm-legend-swatch" }), e.color, "node");
      row.createSpan({ cls: "mm-legend-name", text: e.name });
    }
    this.legend = el;
  }

  private drawMinimap(): void {
    const layout = this.layout;
    const show =
      !!layout &&
      minimapShown(this.opts.minimap?.() ?? "auto", {
        nodes: layout.placed.size,
        viewW: this.el.clientWidth,
        viewH: this.el.clientHeight,
        embedded: !!this.opts.embedded,
        presenting: !!this.present,
      });
    if (!show || !layout) {
      this.minimap?.el.remove();
      this.minimap = null;
      return;
    }
    let mm = this.minimap;
    if (!mm) {
      const el = this.el.createDiv({ cls: "mm-minimap", attr: { "aria-label": t("canvas.minimap") } });
      const map = el.createEl("canvas");
      const frame = el.createDiv({ cls: "mm-minimap-frame" });
      // 在缩略图上按下、拖动：那一点到画布正中；别让画布当成平移 / 框选
      let dragging = false;
      let dragOrigin: JumpSpot | null = null;
      let dragRecorded = false;
      const go = (ev: PointerEvent) => {
        const m = this.minimap;
        if (!m) return;
        const r = el.getBoundingClientRect();
        const to = centerAt(m.bounds, m.s, ev.clientX - r.left, ev.clientY - r.top, { w: this.el.clientWidth, h: this.el.clientHeight, k: this.k }, m.o);
        this.stopPanAnim();
        this.userView = true;
        this.tx = to.tx;
        this.ty = to.ty;
        this.applyTransform();
        if (!dragRecorded && dragOrigin) {
          const after = this.captureJumpSpot();
          if (!after || !sameJumpSpot(dragOrigin, after)) {
            this.recordJumpOrigin(null, dragOrigin);
            dragRecorded = true;
          }
        }
      };
      el.addEventListener("pointerdown", (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
        dragging = true;
        dragOrigin = this.captureJumpSpot();
        dragRecorded = false;
        el.setPointerCapture(ev.pointerId);
        go(ev);
      });
      el.addEventListener("pointermove", (ev) => {
        if (dragging) go(ev);
      });
      const stop = () => {
        dragging = false;
        dragOrigin = null;
        dragRecorded = false;
      };
      el.addEventListener("pointerup", stop);
      el.addEventListener("pointercancel", stop);
      el.addEventListener("dblclick", (ev) => ev.stopPropagation());
      el.addEventListener("contextmenu", (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
      });
      el.addEventListener("wheel", (ev) => ev.stopPropagation(), { passive: true });
      mm = this.minimap = { el, map, frame, s: 1, o: { x: 0, y: 0 }, bounds: layout.bounds };
    }
    const b = layout.bounds;
    const { s, w, h, ox, oy } = minimapScale(b);
    mm.s = s;
    mm.o = { x: ox, y: oy };
    mm.bounds = b;
    mm.el.setCssStyles({ width: `${w}px`, height: `${h}px`, bottom: "" });
    // 画布窄时底部工具栏一直排到左边（还会换行）：缩略图抬到它上面，别压住按钮
    const bar = this.toolbar;
    if (bar?.dataset.pos === "bottom" && bar.offsetWidth && bar.offsetLeft < mm.el.offsetLeft + w + 8) mm.el.setCssStyles({ bottom: `${this.el.clientHeight - bar.offsetTop + 8}px` });
    const dpr = this.el.win.devicePixelRatio || 1;
    const cv = mm.map;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.setCssStyles({ width: `${w}px`, height: `${h}px` });
    }
    const ctx = cv.getContext("2d");
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const css = getComputedStyle(this.el);
      const muted = css.getPropertyValue("--text-muted").trim() || "#888";
      const colors = new Map<string, string>();
      const colorOf = (branch: string | undefined) => {
        if (branch === undefined) return muted;
        let c = colors.get(branch);
        if (c === undefined) {
          c = css.getPropertyValue(`--mm-branch-${branch}`).trim() || muted;
          colors.set(branch, c);
        }
        return c;
      };
      // 变量、color-mix 画布认不得，放到一个看不见的元素上换算成颜色值
      const cssColor = (value: string) => {
        let c = colors.get(value);
        if (c === undefined) {
          const probe = this.el.createDiv();
          probe.setCssStyles({ display: "none", color: value });
          c = getComputedStyle(probe).color || muted;
          probe.remove();
          colors.set(value, c);
        }
        return c;
      };
      for (const p of layout.placed.values()) {
        const a = toMini(b, s, p.x, p.y, mm.o);
        const root = !p.node.parent;
        ctx.globalAlpha = root ? 1 : 0.8;
        ctx.fillStyle = root ? muted : colorOf(this.branchById.get(p.node.id));
        const f = panelFrame(p);
        if (f) {
          // 框图的大框：和画布上一样只有一条线，标题是框里的一小条
          const c = toMini(b, s, f.x, f.y, mm.o);
          const line = this.panelColor(p.node);
          ctx.globalAlpha = line ? 0.7 : 0.35;
          ctx.strokeStyle = line ? cssColor(line) : muted;
          ctx.lineWidth = 1;
          ctx.strokeRect(c.x, c.y, f.w * s, f.h * s);
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = muted;
        } else if (p.panel || (p.card !== undefined && !this.isCenter(p.node))) {
          // 卡片：和画布上的标题条同一个颜色；不填充的只画边
          if (p.node.color === NO_FILL) {
            ctx.globalAlpha = 0.5;
            ctx.strokeStyle = muted;
            ctx.lineWidth = 1;
            ctx.strokeRect(a.x, a.y, Math.max(1.5, p.w * s), Math.max(1.5, p.h * s));
            continue;
          }
          ctx.globalAlpha = 1;
          ctx.fillStyle = cssColor(this.cardColor(p.node));
        }
        // 太小的节点至少画 1.5 像素，看得出有东西
        ctx.fillRect(a.x, a.y, Math.max(1.5, p.w * s), Math.max(1.5, p.h * s));
      }
      ctx.globalAlpha = 1;
    }
    this.placeMinimapFrame();
  }

  /** 视口框：平移、缩放时只挪它，不重画缩略图 */
  private placeMinimapFrame(): void {
    const mm = this.minimap;
    if (!mm) return;
    const r = viewRect(mm.bounds, mm.s, { w: this.el.clientWidth, h: this.el.clientHeight, tx: this.tx, ty: this.ty, k: this.k }, mm.o);
    mm.frame.setCssStyles({ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  }

  /** 揭开过的都盖回去 */
  private coverAll(): void {
    this.revealedAnswers.clear();
    this.revealedQuestions.clear();
    for (const m of this.el.querySelectorAll(".mm-label .is-revealed")) m.classList.remove("is-revealed");
    this.applyRecite();
    if (this.layout) {
      this.drawCallouts();
      this.drawNotes();
    }
  }

  private async nextReviewCard(): Promise<void> {
    const r = this.mapReview;
    if (!r || !this.doc) return;
    window.clearTimeout(r.timer);
    if (r.node) this.els.get(r.node.id)?.classList.remove("is-review-current");
    this.coverAll();
    const next = r.driver.next();
    if ("done" in next) {
      r.node = null;
      r.kind = null;
      this.paintReviewDone(next.wait, next.note);
      return;
    }
    let hit: MindNode | null = null;
    const find = (n: MindNode) => {
      if (hit) return;
      if (n.reviewId === next.reviewId) hit = n;
      n.children.forEach(find);
      if (n.summary?.topic) find(n.summary.topic);
    };
    find(this.doc.root);
    const node = hit as MindNode | null;
    if (!node) {
      await r.driver.skip();
      return this.nextReviewCard();
    }
    // 藏在折叠里的：临时展开（只改内存），退出时折回去；聚焦在别的分支上就退出聚焦
    if (this.focusRoot && node !== this.focusRoot && !isAncestor(this.focusRoot, node)) this.exitFocus(false);
    let unfolded = false;
    for (let p = node.parent; p; p = p.parent)
      if (p.folded) {
        p.folded = false;
        r.unfolded.push(p);
        unfolded = true;
      }
    if (unfolded) this.render();
    r.node = node;
    r.kind = next.kind;
    r.shown = false;
    r.start = Date.now();
    this.select(node);
    this.els.get(node.id)?.classList.add("is-review-current");
    this.centerOn(node, true);
    this.paintReviewBar(next.counts, next.current);
    this.paintReviewPop();
  }

  private paintReviewBar(counts: [number, number, number], current: 0 | 1 | 2): void {
    const r = this.mapReview;
    if (!r) return;
    r.bar.replaceChildren();
    r.bar.createSpan({ cls: "mm-review-bar-title", text: t("mapReview.title") });
    const c = r.bar.createSpan({ cls: "mm-review-counts" });
    const tips = [t("review.tipNew", { n: counts[0] }), t("review.tipLearn", { n: counts[1] }), t("review.tipReview", { n: counts[2] })];
    counts.forEach((n, i) => {
      if (i) c.appendText(" + ");
      const s = c.createSpan({ cls: `is-c${i}${i === current ? " is-current" : ""}`, text: String(n) });
      this.tip(s, i === current ? `${tips[i]}\n${t("review.tipCurrent")}` : tips[i], "fixed", "bottom");
    });
    const tab = r.bar.createEl("button", { cls: "mm-review-bar-btn", text: t("mapReview.openTab") });
    tab.addEventListener("click", () => {
      const d = r.driver;
      this.endMapReview();
      d.openTab();
    });
    const exit = r.bar.createEl("button", { cls: "mm-review-bar-btn", text: t("mapReview.exit") });
    exit.addEventListener("click", () => this.endMapReview());
  }

  /** 节点下面的浮层：翻面前「显示答案」，翻面后四个评分按钮 */
  private paintReviewPop(): void {
    const r = this.mapReview;
    if (!r) return;
    const pop = r.pop;
    pop.replaceChildren();
    pop.classList.remove("is-done");
    const btn = (cls: string, label: string, sub: string | null, run: () => void) => {
      const b = pop.createEl("button", { cls: `mm-review-btn ${cls}` });
      if (sub !== null) b.createSpan({ cls: "mm-review-iv", text: sub });
      b.createSpan({ cls: "mm-review-name", text: label });
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        run();
      });
      return b;
    };
    if (!r.shown) {
      const b = btn("is-show", t("review.showAnswer"), null, () => this.revealReviewCard());
      // 电脑上写上按键（和复习标签页一样），手机上没有键盘不写
      if (!this.el.ownerDocument.body.classList.contains("is-mobile")) b.createSpan({ cls: "mm-review-kbd", text: t("review.space") });
    }
    else {
      const iv = r.driver.intervals();
      const names = [t("review.again"), t("review.hard"), t("review.good"), t("review.easy")];
      names.forEach((name, i) => btn(`is-g${i + 1}`, name, iv[i], () => void this.gradeReviewCard((i + 1) as 1 | 2 | 3 | 4)));
    }
    this.positionMapReview();
  }

  private paintReviewDone(wait: number | null, note: string): void {
    const r = this.mapReview;
    if (!r) return;
    this.select(null);
    r.bar.querySelector(".mm-review-counts")?.remove();
    const pop = r.pop;
    pop.replaceChildren();
    pop.classList.add("is-done");
    pop.createDiv({ cls: "mm-review-done-title", text: wait ? t("mapReview.waiting") : t("review.doneTitle") });
    if (note) pop.createDiv({ cls: "mm-review-done-note", text: note });
    const row = pop.createDiv({ cls: "mm-review-done-row" });
    const exit = row.createEl("button", { cls: "mm-review-btn is-show", text: t("mapReview.exit") });
    exit.addEventListener("click", () => this.endMapReview());
    // 学习中的卡到了提前出的时间（离到点 20 分钟内）自动接着出
    if (wait) r.timer = window.setTimeout(() => void this.nextReviewCard(), Math.max(1000, wait - Date.now() - 20 * 60_000 + 1000));
    this.positionMapReview();
  }

  private revealReviewCard(): void {
    const r = this.mapReview;
    if (!r?.node || r.shown) return;
    r.shown = true;
    const n = r.node;
    if (r.kind === "cloze") for (const m of this.els.get(n.id)?.querySelectorAll(this.labelCloze()) ?? []) m.classList.add("is-revealed");
    else if (r.kind === "answer") this.revealedAnswers.add(n.id);
    else this.revealedQuestions.add(n.id);
    this.applyRecite();
    if (this.layout) {
      this.drawCallouts();
      this.drawNotes();
    }
    this.paintReviewPop();
  }

  private async gradeReviewCard(g: 1 | 2 | 3 | 4): Promise<void> {
    const r = this.mapReview;
    if (!r?.node || !r.shown) return;
    await r.driver.grade(g);
    await this.nextReviewCard();
  }

  /** 浮层跟着节点：放在节点下面，下面放不下放上面；顶栏贴着画布顶 */
  private positionMapReview(): void {
    const r = this.mapReview;
    if (!r) return;
    const pop = r.pop;
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    const pw = pop.offsetWidth;
    const ph = pop.offsetHeight;
    const rect = r.node ? this.screenRectOf(r.node) : null;
    let x = w / 2 - pw / 2;
    let y = h / 2 - ph / 2;
    if (rect) {
      x = rect.left + rect.width / 2 - pw / 2;
      y = rect.bottom + 10;
      if (y + ph > h - 8) y = rect.top - ph - 10;
    }
    pop.style.left = `${Math.round(Math.max(8, Math.min(x, w - pw - 8)))}px`;
    pop.style.top = `${Math.round(Math.max(8, Math.min(y, h - ph - 8)))}px`;
  }

  /** 原地复习时的按键（照 Anki）：空格 / 回车翻面，翻面后 = 良好；1–4 评分；⌘Z 撤销；Esc 退出。处理了返回 true */
  private onMapReviewKey(ev: KeyboardEvent): boolean {
    const r = this.mapReview;
    if (!r) return false;
    const mod = ev.metaKey || ev.ctrlKey;
    const done = (fn: () => void) => {
      ev.preventDefault();
      ev.stopPropagation();
      fn();
      return true;
    };
    if (ev.key === "Escape") return done(() => this.endMapReview());
    if (mod && !ev.shiftKey && ev.key.toLowerCase() === "z")
      return done(() => {
        void r.driver.undo().then((ok) => {
          if (ok) void this.nextReviewCard();
        });
      });
    if (mod || ev.altKey) return false;
    if (!r.node) return ev.key === " " ? done(() => undefined) : false;
    if (ev.key === " " || ev.key === "Enter") return done(() => (r.shown ? void this.gradeReviewCard(3) : this.revealReviewCard()));
    if (r.shown && /^[1-4]$/.test(ev.key)) return done(() => void this.gradeReviewCard(Number(ev.key) as 1 | 2 | 3 | 4));
    // 别的键（方向键挪选中、/ 折叠……）在原地复习时都不处理，免得改到图
    if (ev.key.length === 1 || ev.key.startsWith("Arrow") || ev.key === "Tab" || ev.key === "Delete" || ev.key === "Backspace" || ev.key === "F2") return done(() => undefined);
    return false;
  }

  positionNodebar(): void {
    this.updateImageHandle();
    this.positionRelbar();
    // 只读（包括选中节点后才锁定）时不显示，留着的要收掉
    const show =
      this.opts.editable &&
      this.opts.showNodebar?.() !== false &&
      this.primary &&
      this.selected.size > 0 &&
      !this.quietSel &&
      !this.searchQuiet &&
      !this.editing &&
      !this.drag &&
      !this.marquee &&
      this.els.has(this.primary.id);
    if (!show) {
      this.dropNodebar();
      return;
    }
    if (!this.nodebar) {
      this.nodebar = this.buildNodebar();
      this.el.append(this.nodebar);
    }
    this.paintThemeSwatch();
    this.paintBorderTool();
    // 正拖着，位置跟着指针走
    if (this.nodebarDragging) return;
    const r = this.screenRectOf(this.primary!);
    if (!r) return;
    // 先取消隐藏再测量，display:none 时 offsetHeight 是 0，算出来的位置会压在节点上
    this.nodebar.classList.remove("is-hidden");
    // 窄屏（手机）放不下一整行就折行：颜色一行、按钮一行
    this.nodebar.style.maxWidth = `${Math.max(160, this.el.clientWidth - 8)}px`;
    // 按钮组掉到颜色组下面一行了，就是折行：藏掉两组之间的竖分隔线
    this.nodebar.classList.remove("is-wrapped");
    const [colors, tools] = this.nodebar.querySelectorAll<HTMLElement>(".mm-nodebar-group");
    this.nodebar.classList.toggle("is-wrapped", !!colors && !!tools && tools.offsetTop >= colors.offsetTop + colors.offsetHeight);
    const bw = this.nodebar.offsetWidth;
    const bh = this.nodebar.offsetHeight;
    const left = Math.max(4, Math.min(r.x + r.width / 2 - bw / 2, this.el.clientWidth - bw - 4));
    // 节点上方有标注气泡时放到气泡上面，不然盖住气泡没法双击编辑
    let above = r.y;
    const bubble = this.calloutEls.get(this.primary!.id);
    if (bubble && bubble.isConnected) {
      const b = bubble.getBoundingClientRect();
      const host = this.el.getBoundingClientRect();
      if (b.bottom - host.top <= r.y + 1) above = Math.min(above, b.top - host.top);
    }
    // 横向时间轴里朝上长的主主题：折叠按钮在节点上面，工具栏放到按钮上方，不然盖住按钮点不到
    const toggle = this.layout?.placed.get(this.primary!.id)?.side === "up" ? this.els.get(this.primary!.id)?.querySelector(".mm-toggle") : null;
    if (toggle) above = Math.min(above, toggle.getBoundingClientRect().top - this.el.getBoundingClientRect().top);
    // 选中概要主题时，避让该概要的范围手柄以免挡住拖动热区
    const topicStart = this.selectedSummaryTopicStart();
    const topicHandles =
      topicStart && this.layout
        ? this.rangeHandles
            .filter((el) => {
              const info = this.rangeHandleInfo.get(el);
              return !!info && info.kind === "summary" && info.start === topicStart && el.style.display !== "none";
            })
            .map((el) => ({
              sx: this.tx + (parseFloat(el.style.left) || 0) * this.k,
              sy: this.ty + (parseFloat(el.style.top) || 0) * this.k,
            }))
        : [];
    const hw = 16;
    const hh = 12;
    for (const h of topicHandles) {
      if (h.sx + hw > left - 4 && h.sx - hw < left + bw + 4 && h.sy - hh <= above + 4) {
        above = Math.min(above, h.sy - hh);
      }
    }
    // 下面：节点下方挂着展开的备注时放到备注下面，同样不盖住它
    const belowTop = () => {
      let below = r.y + r.height;
      const card = this.noteEls.get(this.primary!.id);
      if (card && card.isConnected) {
        const c = card.getBoundingClientRect();
        const host = this.el.getBoundingClientRect();
        if (c.top - host.top >= below - 1) below = Math.max(below, c.bottom - host.top);
      }
      for (const h of topicHandles) {
        if (h.sx + hw > left - 4 && h.sx - hw < left + bw + 4 && h.sy + hh >= below - 4) {
          below = Math.max(below, h.sy + hh);
        }
      }
      return below + 10;
    };
    // 拖过：固定在拖到的地方，不跟着节点走
    const fixed = this.opts.onNodebarPosChange ? this.opts.nodebarPos?.() : null;
    this.nodebar.classList.toggle("is-placed", !!fixed);
    if (fixed) {
      const at = fromFraction(fixed, bw, bh, this.el.clientWidth, this.el.clientHeight);
      this.nodebar.style.left = `${Math.round(at.left)}px`;
      this.nodebar.style.top = `${Math.round(at.top)}px`;
      return;
    }
    const place = this.opts.barPlacement?.() ?? "above";
    if (place === "top") {
      // 固定在画布顶部正中，不跟着节点走；主工具栏也在顶部时放在它下面
      this.nodebar.style.left = `${Math.max(4, (this.el.clientWidth - bw) / 2)}px`;
      this.nodebar.style.top = `${this.topBarInset()}px`;
      this.nodebar.classList.remove("is-hidden");
      return;
    }
    let top: number;
    if (place === "below") {
      // 下面放不下改放上面
      top = belowTop();
      if (top + bh > this.el.clientHeight - 4 && above - bh - 10 >= 4) top = above - bh - 10;
    } else {
      // 上面放不下改放下面
      top = above - bh - 10;
      if (top < 4) top = belowTop();
    }
    this.nodebar.style.left = `${left}px`;
    this.nodebar.style.top = `${top}px`;
    const hidden = r.y + r.height < 0 || r.y > this.el.clientHeight || r.x + r.width < 0 || r.x > this.el.clientWidth;
    this.nodebar.classList.toggle("is-hidden", hidden);
  }

  private dropNodebar(): void {
    this.nodebarDragOff?.();
    this.nodebarDragOff = null;
    this.nodebar?.remove();
    this.nodebar = null;
  }

  /** 拖浮动工具栏（爱发电反馈）：放手就固定在那儿；双击拖动柄、右键或触屏长按后选「恢复」，又跟着节点走 */
  private setupNodebarDrag(bar: HTMLElement): void {
    const grip = createSpan({ cls: "mm-nodebar-grip" });
    this.tip(grip, t("canvas.nodebarGrip"));
    grip.addEventListener("dblclick", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (this.opts.nodebarPos?.()) this.opts.onNodebarPosChange?.(null);
    });
    bar.prepend(grip);
    bar.classList.add("has-grip");
    let left = 0;
    let top = 0;
    const menu = () => {
      if (!this.opts.nodebarPos?.()) return;
      let m: HTMLElement | null = null;
      m = this.buildMenu([{ label: t("canvas.nodebarReset"), run: () => this.opts.onNodebarPosChange?.(null) }], bar, () => m?.remove());
    };
    bar.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      menu();
    });
    this.nodebarDragOff = dragBar(bar, {
      start: () => {
        this.nodebarDragging = true;
        left = bar.offsetLeft;
        top = bar.offsetTop;
        bar.classList.add("is-bar-dragging");
      },
      move: (dx, dy) => {
        const clamp = (v: number, room: number) => Math.max(BAR_MARGIN, Math.min(v, room - BAR_MARGIN));
        bar.style.left = `${clamp(left + dx, this.el.clientWidth - bar.offsetWidth)}px`;
        bar.style.top = `${clamp(top + dy, this.el.clientHeight - bar.offsetHeight)}px`;
      },
      end: (commit) => {
        this.nodebarDragging = false;
        bar.classList.remove("is-bar-dragging");
        if (commit && bar.isConnected) this.opts.onNodebarPosChange?.(toFraction(bar.offsetLeft, bar.offsetTop, bar.offsetWidth, bar.offsetHeight, this.el.clientWidth, this.el.clientHeight));
        this.positionNodebar();
      },
      hold: menu,
      grip: (el) => el === grip,
    });
  }

  /** 固定在画布顶部的浮动栏离顶边多远：主工具栏也在顶部时让开它 */
  private topBarInset(): number {
    if (this.toolbarPos !== "top" || !this.toolbar?.isConnected || this.toolbar.offsetParent === null) return 8;
    const t = this.toolbar.getBoundingClientRect();
    return Math.max(8, t.bottom - this.el.getBoundingClientRect().top + 6);
  }

  /** 设置里的节点颜色；没设过（或嵌入的图没传）就是内置的九种 */
  /** 颜色名换成算好的颜色（跟着主题和明暗）；色值原样 */
  private swatchCss(c: string): string {
    if (c.startsWith("#") || !(COLOR_NAMES as readonly string[]).includes(c)) return c;
    return getComputedStyle(this.el).getPropertyValue(`--mm-c-${c}`).trim() || c;
  }

  /** 选中的节点不设颜色时主题给它的底色（各层、各分支不一样，自定义主题也算）：造一个同层的空节点量一下 */
  private themeFill(): string {
    const el = this.primary && this.els.get(this.primary.id);
    if (!el) return "";
    const probe = this.nodesEl.createDiv({ cls: "gg-mm-node" });
    probe.setCssStyles({ visibility: "hidden" });
    for (const k of ["depth", "branch", "panel"]) if (el.dataset[k] !== undefined) probe.dataset[k] = el.dataset[k];
    if (this.primary && !this.roleOf(this.primary) && isUnderlineAt(resolveTheme(this.opts.theme), Number(el.dataset.depth))) probe.classList.add("is-underline");
    if (this.primary && this.roleOf(this.primary) === "card") probe.style.setProperty("--mm-card-bg", this.cardColor(this.primary, false));
    const c = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return c;
  }

  private themeSwatchKey = "";

  /** 浮动工具栏第一个圆点画成主题的底色；平移缩放时也会走到这里，选中的节点和主题没变就不重新量 */
  private paintThemeSwatch(): void {
    const b = this.nodebar?.querySelector<HTMLElement>(".mm-swatch.is-theme");
    const el = this.primary && this.els.get(this.primary.id);
    if (!b || !el) return;
    const key = [el.dataset.depth, el.dataset.branch, el.dataset.panel, this.el.dataset.theme, this.el.dataset.custom, this.el.dataset.branchColors, this.isDarkTheme(), el.dataset.panel === "card" && this.primary ? this.cardColor(this.primary, false) : ""].join("|");
    if (key === this.themeSwatchKey && b.style.getPropertyValue("--swatch")) return;
    this.themeSwatchKey = key;
    b.style.setProperty("--swatch", this.themeFill());
  }

  private nodeColors(): string[] {
    return this.opts.nodeColors?.() ?? [...COLOR_NAMES];
  }

  private applyColor(color: string | null): void {
    if (!this.selected.size) return;
    const nodes = [...this.selected].filter((n) => !this.isFileRoot(n));
    if (!nodes.length) return this.fileRootNotice();
    for (const n of nodes) n.color = color ?? undefined;
    this.render();
    this.notify();
  }

  // ---------- 事件 ----------

  /** 合成事件没有活动指针，setPointerCapture 会抛 NotFoundError；真实指针不受影响 */
  private capture(ev: PointerEvent): void {
    try {
      this.el.setPointerCapture(ev.pointerId);
    } catch {
      // ignore
    }
  }

  private on<K extends keyof HTMLElementEventMap>(
    target: HTMLElement | Document,
    type: K,
    handler: (ev: HTMLElementEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void {
    target.addEventListener(type, handler as EventListener, options);
    this.disposers.push(() => target.removeEventListener(type, handler as EventListener, options));
  }

  /** 挂在 document 上的监听：脑图移到别的窗口时跟着换过去，不留在原来的窗口 */
  private onDoc<K extends keyof HTMLElementEventMap>(type: K, handler: (ev: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions): void {
    let doc = this.el.ownerDocument;
    const bind = () => doc.addEventListener(type, handler as EventListener, options);
    const unbind = () => doc.removeEventListener(type, handler as EventListener, options);
    bind();
    const off = this.el.onWindowMigrated(() => {
      unbind();
      doc = this.el.ownerDocument;
      bind();
    });
    this.disposers.push(() => {
      off();
      unbind();
    });
  }

  private onWin<K extends keyof WindowEventMap>(type: K, handler: (ev: WindowEventMap[K]) => void, options?: AddEventListenerOptions): void {
    let win = this.el.win;
    const bind = () => win.addEventListener(type, handler as EventListener, options);
    const unbind = () => win.removeEventListener(type, handler as EventListener, options);
    bind();
    const off = this.el.onWindowMigrated(() => {
      unbind();
      win = this.el.win;
      bind();
    });
    this.disposers.push(() => {
      off();
      unbind();
    });
  }

  /** 右键菜单：点在节点上弹节点菜单（顺带选中它），否则弹空白处的菜单 */
  private contextMenuAt(ev: MouseEvent, pressed?: MindNode): void {
    const nodeEl = (ev.target as HTMLElement | null)?.closest?.<HTMLElement>(".gg-mm-node");
    const node = pressed ?? (nodeEl ? this.nodeFromEl(nodeEl) : null);
    if (node) {
      if (this.editing === node) return;
      if (this.editing) this.commitEdit();
      if (!this.selected.has(node)) this.select(node);
      else this.setPrimary(node);
      const target = ev.target as HTMLElement | null;
      this.menuImg = target ? this.imageAt(target, ev.clientX, ev.clientY) : null;
      this.showContextMenu(this.nodeMenuEntries(node), ev);
      this.menuImg = null;
      return;
    }
    this.showBackgroundMenu(ev);
  }

  private bindEvents(): void {
    const el = this.el;

    this.onDoc("pointerdown", (ev) => (this.lastDown = { target: ev.target as Element, time: performance.now() }), { capture: true });
    this.on(el, "focusin", () => (this.away = false));
    this.on(el, "pointerdown", (ev) => {
      if (ev.button === 3 || ev.button === 4) {
        if (ev.button === 3 ? this.canJumpBack() : this.canJumpForward()) {
          ev.preventDefault();
          ev.stopPropagation();
        }
        return;
      }
      if (this.opts.embedded) ev.stopPropagation();
      const target = ev.target as HTMLElement;
      if (target.closest(".gg-mm-toolbar, .mm-popover, .mm-nodebar")) {
        if (!target.closest(".mm-popover")) this.noteHover.cancelOpen();
        return;
      }
      // 双击有两条路（原生 dblclick 和 pointerup 自判定），两条都得知道有没有落在挡板上
      this.downOnShield = !!target.closest(".mm-frame-shield");
      this.downOnPreview = target.closest<HTMLElement>(".mm-map-preview")?.dataset.key ?? null;
      this.downOnImage = this.imageAt(target, ev.clientX, ev.clientY);
      this.downOnLink = !!target.closest("a.mm-link, a.internal-link, a.external-link");
      const nodeEl = target.closest<HTMLElement>(".gg-mm-node");
      // 触屏、触控笔按在节点上先不选中：滑动是平移画布，松手没挪动（轻点）或按住到时才算点了这个节点（iPad 反馈：按着文字滑出选中框）
      const touchLike = ev.pointerType !== "mouse";
      // 点到节点（包括定位过来、已经选中的那个）：浮动工具栏照常出
      if (nodeEl && !touchLike) this.revealPressed();
      this.cancelTapCenter();
      // 第一根手指按下：之前记着的按点都是没收到松开的（iPhone 长按弹出菜单后，松手落在菜单上，画布收不到）。
      // 不清掉的话这一下会被当成双指缩放，点哪里都没反应、取消不了选中
      if (ev.isPrimary && ev.pointerType !== "mouse" && this.pointers.size) this.dropTouch();
      this.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), k: this.k };
        this.clearPan();
        this.pendingDrag = null;
        this.cancelTouchPress();
        return;
      }
      // 触屏、触控笔在展开的备注卡片上滑：卡片里还能往这个方向滚就滚卡片，否则平移画布；不选中、不取消选中。
      // 轻点、双击、长按选字照旧由卡片自己处理（这里不拿焦点、不捕获指针，点击还落在卡片上）
      const card = touchLike && !nodeEl ? target.closest<HTMLElement>(".mm-note-card") : null;
      if (card) {
        const layers: HTMLElement[] = [];
        for (let n: HTMLElement | null = target; n && card.contains(n); n = n.parentElement) layers.push(n);
        this.pan = { x: ev.clientX, y: ev.clientY, tx: this.tx, ty: this.ty, moved: false, onNode: true, card: layers };
        return;
      }
      if (nodeEl) {
        const node = this.nodeFromEl(nodeEl);
        if (!node) return;
        if (this.editing === node) return;
        this.tapEditable =
          ev.pointerType === "touch" && this.selected.size === 1 && this.selected.has(node) && !this.editing && this.tapEditTarget(target) ? node : null;
        if (ev.button === 2 && ev.pointerType === "mouse") {
          // 右键按住拖动平移画布，按在节点上也行（节点密的图里不用找空白）；没拖动就松开，照常弹节点菜单
          if (this.editing) this.commitEdit();
          this.closePopover();
          this.el.focus({ preventScroll: true });
          this.capture(ev);
          this.pendingMenu = null;
          this.pan = { x: ev.clientX, y: ev.clientY, tx: this.tx, ty: this.ty, moved: false, onNode: true, button: 2, menuNode: node };
          return;
        }
        // 已经单独选中的节点再按住里面的图片：拖的是这张图（拖到别的节点、换到文字另一边），不是整个节点
        const carryImg = ev.pointerType === "mouse" && ev.button === 0 && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey && !ev.altKey && this.selected.size === 1 && this.selected.has(node) ? this.carryImage(node, this.downOnImage) : null;
        if (this.editing) this.commitEdit();
        this.closePopover();
        // 先拿焦点再选中：选中会通知分屏联动，联动见旁边的 Markdown 编辑器还有焦点会当成用户在那边打字、不跳过去
        this.el.focus({ preventScroll: true });
        if (!touchLike) this.pressSelect(node, ev);
        if (touchLike) {
          // 触屏没有悬停，按住 400ms 不动才拖节点；一动就当作平移画布（触控笔一样，不然笔一滑就把节点拖走了）
          this.cancelTouchPress();
          const timer = window.setTimeout(() => this.beginTouchDrag(), 400);
          this.touchPress = { node, timer, ev };
          this.pan = { x: ev.clientX, y: ev.clientY, tx: this.tx, ty: this.ty, moved: false, onNode: true };
        } else if (ev.button === 0 && !isSummaryTopic(node)) {
          // 概要主题跟着括住的范围走，不能拖去排序（往它下面拖别的节点照常）
          this.pendingDrag = { node, x: ev.clientX, y: ev.clientY, world: this.toWorld(ev.clientX, ev.clientY), carry: carryImg ?? undefined };
        }
        return;
      }
      // 框选模式（XMind 的习惯）：鼠标左键拖空白处框选，右键 / 中键拖动平移；触屏、触控笔照旧拖动平移
      const marqueeMode = ev.pointerType === "mouse" && !!this.opts.marqueeDrag?.();
      // 右键拖空白处平移：框选模式下一直有；平移模式下鼠标右键也能拖（和按在节点上一样）
      if (ev.button !== 0 && ev.button !== 1 && !(ev.button === 2 && (marqueeMode || ev.pointerType === "mouse"))) return;
      if (this.editing) this.commitEdit();
      this.closePopover();
      this.el.focus({ preventScroll: true });
      this.capture(ev);
      this.pendingMenu = null;
      if (ev.button === 0) this.activateGroup(null);
      if (ev.button === 0 && (ev.shiftKey || marqueeMode)) {
        this.startMarquee(ev, ev.shiftKey || ev.metaKey || ev.ctrlKey);
        return;
      }
      this.pan = { x: ev.clientX, y: ev.clientY, tx: this.tx, ty: this.ty, moved: false, button: ev.button };
    });

    this.on(el, "pointermove", (ev) => {
      // 松手事件丢了（按住时切走窗口、弹出了对话框……）：鼠标其实没按着，画布还以为在拖。
      // 不收掉的话，之后鼠标一动就按「按下时的位置 + 移动距离」重设视口，滚轮滚的位移马上被拉回去，看起来像滚轮失效、
      // 图还跟着鼠标走，点一下才好。只对鼠标这样判断（触屏、手写笔的 buttons 不可靠）
      if (ev.pointerType === "mouse" && ev.buttons === 0 && (this.pan || this.drag || this.marquee || this.pendingDrag || this.carry)) {
        endPointer(ev);
        return;
      }
      if (this.pointers.has(ev.pointerId)) this.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (this.pinch && this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const rect = el.getBoundingClientRect();
        const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, (this.pinch.k * dist) / this.pinch.dist));
        this.userZoomBy(next / this.k, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
        return;
      }
      if (this.marquee) {
        this.updateMarquee(ev);
        if (this.marquee.moved) this.updateAutoScroll(ev.clientX, ev.clientY);
        return;
      }
      if (this.drag) {
        if (this.touchMenu && Math.hypot(ev.clientX - this.touchMenu.x, ev.clientY - this.touchMenu.y) >= DRAG_THRESHOLD) this.touchMenu = null;
        this.updateDrag(ev);
        const at = { clientX: ev.clientX, clientY: ev.clientY };
        this.updateAutoScroll(ev.clientX, ev.clientY, () => this.updateDrag(at));
        return;
      }
      if (this.touchPress && this.pan && Math.hypot(ev.clientX - this.pan.x, ev.clientY - this.pan.y) >= DRAG_THRESHOLD) {
        this.cancelTouchPress();
      }
      if (this.carry) {
        this.updateCarry(ev);
        return;
      }
      if (this.pendingDrag) {
        if (Math.hypot(ev.clientX - this.pendingDrag.x, ev.clientY - this.pendingDrag.y) >= DRAG_THRESHOLD) {
          const { node, world, carry } = this.pendingDrag;
          this.pendingDrag = null;
          if (carry && this.opts.editable) {
            this.startCarry(node, carry, ev);
            if (this.carry) this.capture(ev);
          } else if (this.opts.editable && node.depth > 0) {
            this.startDrag(node, ev, world);
            if (this.drag) this.capture(ev);
          }
        }
        return;
      }
      if (!this.pan) return;
      const dx = ev.clientX - this.pan.x;
      const dy = ev.clientY - this.pan.y;
      if (!this.pan.moved && Math.hypot(dx, dy) < 3) return;
      if (!this.pan.moved && this.pan.card) {
        const sc = this.pan.card.find((n) => {
          const cs = this.el.win.getComputedStyle(n);
          return /auto|scroll/.test(cs.overflowX + cs.overflowY) && MindMapCanvas.canScroll(n, { deltaX: -dx, deltaY: -dy });
        });
        if (sc) this.pan.scroll = { el: sc, top: sc.scrollTop, left: sc.scrollLeft };
      }
      this.pan.moved = true;
      const scroll = this.pan.scroll;
      if (scroll) {
        scroll.el.scrollTop = scroll.top - dy;
        scroll.el.scrollLeft = scroll.left - dx;
        return;
      }
      this.el.classList.add("is-panning");
      this.panTo(this.pan.tx + dx, this.pan.ty + dy);
    });

    const endPointer = (ev: PointerEvent) => {
      if (ev.type === "pointerup" && (ev.button === 3 || ev.button === 4)) {
        if (ev.button === 3 ? this.jumpBack() : this.jumpForward()) {
          ev.preventDefault();
          ev.stopPropagation();
          this.swallowSideBtn = { button: ev.button, until: performance.now() + 200 };
        }
        return;
      }
      if (this.carry) {
        this.endCarry(ev.type === "pointerup");
        this.pointers.delete(ev.pointerId);
        if (el.hasPointerCapture(ev.pointerId)) el.releasePointerCapture(ev.pointerId);
        return;
      }
      this.pointers.delete(ev.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (this.marquee) {
        if (ev.type === "pointerup" && (this.marquee.at.clientX !== ev.clientX || this.marquee.at.clientY !== ev.clientY)) {
          this.updateMarquee(ev);
        }
        const tap = !this.marquee.moved && ev.type === "pointerup";
        this.endMarquee();
        // 框选模式下没拖动的单击：和平移模式一样，点在外框空白处就选中外框
        if (tap && this.opts.editable && !this.selected.size) this.activateGroup(this.boxAt(ev.clientX, ev.clientY));
      }
      // 长按没挪动就松手：放下拖动，弹系统长按时存着的菜单
      const touchMenu = this.touchMenu;
      this.touchMenu = null;
      if (touchMenu && this.drag && ev.type === "pointerup") {
        this.endDrag(false);
        this.cancelTouchPress();
        this.clearPan();
        if (el.hasPointerCapture(ev.pointerId)) el.releasePointerCapture(ev.pointerId);
        this.contextMenuAt(touchMenu.ev, touchMenu.node ?? undefined);
        return;
      }
      if (this.drag) {
        // 松手的位置可能比最后一次移动又多走了一点
        const { at } = this.drag;
        if (ev.type === "pointerup" && (at.clientX !== ev.clientX || at.clientY !== ev.clientY)) this.updateDrag(ev);
        this.endDrag(ev.type === "pointerup");
      }
      const press = this.touchPress;
      const touched = press?.node ?? null;
      this.cancelTouchPress();
      // 触屏、触控笔轻点节点（没挪动、没按到时）：松手这时才选中
      if (press && ev.type === "pointerup") this.touchPressSelect(press.node, press.ev);
      // 按表格角上的按钮或备注图标没拖动：不算点了节点（不然连点两下会进编辑）
      const tapped = (this.pendingDrag?.carry?.kind === "table" || this.pendingDrag?.carry?.kind === "note" ? null : this.pendingDrag?.node) ?? touched;
      const onLink = this.downOnLink || !!(ev.target as HTMLElement | null)?.closest?.("a.mm-link, a.internal-link, a.external-link");
      this.downOnLink = false;
      this.pendingDrag = null;
      if (tapped && ev.type === "pointerup") {
        const now = performance.now();
        if (this.lastTap && this.lastTap.node === tapped && now - this.lastTap.time < 400) {
          this.lastTap = null;
          if (this.downOnShield) this.setLiveFrame(tapped.id);
          else if (this.downOnPreview) this.setLivePreview(this.downOnPreview);
          else if (this.downOnImage) {
            this.openLightbox(this.downOnImage);
            if (ev.pointerType !== "mouse") this.skipTapMouse();
          } else {
            this.editOnDoubleTap(tapped, { x: ev.clientX, y: ev.clientY });
            if (ev.pointerType !== "mouse" && this.editing === tapped) this.skipTapMouse();
          }
        } else if (ev.pointerType === "touch" && this.tapEditable === tapped && this.canTapEdit()) {
          // 已经选中的节点再点一下：直接编辑，光标放在点的位置（第二下轻点由 swallowSecondTap 按设置处理）
          this.lastTap = null;
          this.tapEditable = null;
          this.startEdit(tapped, false, "point", { x: ev.clientX, y: ev.clientY });
          if (this.editing === tapped) {
            this.skipTapMouse();
            this.swallowSecondTap();
          }
        } else {
          this.lastTap = { node: tapped, time: now };
          // 单击选中后居中：等过了双击的间隔再挪，免得第二下点空；按着 Shift/⌘ 多选或点击节点内链接时不挪
          if (!onLink && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey && this.opts.centerOnSelect?.()) this.scheduleTapCenter(tapped);
        }
      } else if (ev.type === "pointerup") {
        this.lastTap = null;
      }
      if (this.pan) {
        const { moved, onNode, button, menuNode } = this.pan;
        this.clearPan();
        if (button === 2) {
          const menu = this.pendingMenu;
          this.pendingMenu = null;
          if (moved) this.suppressMenuUntil = performance.now() + 500;
          else if (menu && ev.type === "pointerup") this.contextMenuAt(menu, menuNode);
          // Windows 松开后才发 contextmenu：没拖动的话，它来的时候按节点弹
          else if (!menu && !moved) this.pendingMenuNode = menuNode ?? null;
        } else if (!moved && !onNode) {
          this.select(null, "replace");
          // 点在外框里的空白处：选中这个外框，两端出现范围手柄
          this.activateGroup(this.opts.editable && ev.type === "pointerup" ? this.boxAt(ev.clientX, ev.clientY) : null);
        }
      }
      if (el.hasPointerCapture(ev.pointerId)) el.releasePointerCapture(ev.pointerId);
    };
    this.on(el, "pointerup", endPointer);
    this.on(el, "pointercancel", endPointer);
    for (const type of ["mouseup", "auxclick"] as const) {
      this.on(el, type, (ev) => {
        const s = this.swallowSideBtn;
        if (s && ev.button === s.button && performance.now() < s.until) {
          ev.preventDefault();
          ev.stopPropagation();
        }
      });
    }
    this.on(el, "lostpointercapture", () => {
      if (this.marquee) this.endMarquee();
    });
    this.onWin("blur", () => {
      if (this.marquee) this.endMarquee();
    });
    this.on(el, "touchstart", (ev) => (this.touchTarget = ev.target), { capture: true, passive: true });
    // 长按备注卡片里的字开始选字：这次触摸归系统选字，不再平移画布；记下时间，紧跟着来的长按菜单交给系统
    this.on(
      el,
      "selectstart",
      (ev) => {
        if (!(ev.target instanceof Node)) return;
        const at = ev.target instanceof Element ? ev.target : ev.target.parentElement;
        if (!at?.closest(".mm-note-card")) return;
        this.noteSelectAt = performance.now();
        if (this.pan?.card) this.clearPan();
      },
      { capture: true },
    );

    this.on(
      el,
      "wheel",
      (ev) => {
        if (this.marquee && ev.buttons === 0) this.endMarquee();
        const marqueeing = !!this.marquee;
        // 工具栏、备注弹窗、链接补全这类菜单自己能滚；到头以后也不平移缩放画布。缩略图上滚轮也不动画布
        if (!marqueeing && (ev.target as HTMLElement).closest(".gg-mm-toolbar, .mm-popover, .mm-menu, .mm-minimap")) {
          if (this.opts.embedded) ev.stopPropagation();
          return;
        }
        // 嵌入的脑图还没点过：滚轮交给页面（滚着看笔记时不会突然变成在滚脑图），提示一下怎么用；⌘ / Ctrl + 滚轮照样缩放
        if (!marqueeing && this.opts.embedded && !this.wheelActive && !(ev.ctrlKey || ev.metaKey) && this.opts.embedWheelLock?.()) {
          this.showWheelHint();
          return;
        }
        if (this.marquee) this.marquee.at = { clientX: ev.clientX, clientY: ev.clientY };
        // 一次滑动（连同触控板松手后的惯性）只归一样东西：开头落在哪就一直是哪，
        // 从画布开始的平移扫过表格节点不会被截住，在表格里开始的滚到头也不会把画布甩出去
        const now = performance.now();
        const zoom = ev.ctrlKey || ev.metaKey;
        const latched = this.wheelLatch && now - this.wheelLatch.at < 220 ? this.wheelLatch : null;
        const scroller = zoom || marqueeing ? null : latched ? latched.target : this.wheelTargetAt(ev);
        this.wheelLatch = zoom || marqueeing ? null : { target: scroller, at: now };
        if (scroller?.isConnected) {
          ev.preventDefault();
          if (this.opts.embedded) ev.stopPropagation();
          const k = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 100 : 1;
          // Shift + 滚轮：有的系统不把竖着滚换成横向，自己换
          const dx = ev.shiftKey && !ev.deltaX ? ev.deltaY : ev.deltaX;
          const dy = ev.shiftKey && !ev.deltaX ? 0 : ev.deltaY;
          scroller.scrollLeft += dx * k;
          scroller.scrollTop += dy * k;
          return;
        }
        ev.preventDefault();
        if (this.opts.embedded) ev.stopPropagation();
        const scale = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 100 : 1;
        const rect = el.getBoundingClientRect();
        if (ev.ctrlKey || ev.metaKey) {
          // 触控板捏合也走这里（浏览器会带上 ctrlKey），每次的量很小，按原样连续缩放；
          // 鼠标滚轮一格的量约 100，原样算一格就是 2.7 倍，和直接缩放一样限幅成每格约 1.2 倍
          const raw = ev.deltaY * scale;
          const notch = ev.deltaMode !== 0 || Math.abs(raw) >= 50;
          const d = notch ? Math.max(-100, Math.min(100, Math.sign(raw) * Math.max(Math.abs(raw), 100))) * 0.18 : raw;
          this.userZoomBy(Math.exp(-d * 0.01), ev.clientX - rect.left, ev.clientY - rect.top);
        } else if (!ev.shiftKey && this.opts.wheelZoom?.()) {
          // 鼠标一格 deltaY 约 100，限幅后每格约 1.2 倍，和工具栏 +/- 一致
          const d = Math.max(-100, Math.min(100, ev.deltaY * scale));
          this.userZoomBy(Math.exp(-d * 0.0018), ev.clientX - rect.left, ev.clientY - rect.top);
        } else if (ev.shiftKey && !ev.deltaX) {
          // Shift + 滚轮左右平移：有的系统不会把竖着滚换成横向（deltaX 还是 0），这里自己换
          this.panTo(this.tx - ev.deltaY * scale, this.ty);
        } else {
          this.panTo(this.tx - ev.deltaX * scale, this.ty - ev.deltaY * scale);
        }
        // 拖着节点时滚动、缩放：鼠标没动，画布动了，拖着的东西要重新对准鼠标
        if (this.drag) this.updateDrag(this.drag.at);
      },
      { passive: false },
    );

    // 实时预览里代码块嵌在 CodeMirror 的可编辑区域中，mousedown 的默认行为会把焦点从画布上拿走，
    // 之后回车、Tab 就没反应了。画布自己在 pointerdown 时已经拿了焦点，这里只拦默认行为
    if (this.opts.embedded) {
      this.on(el, "mousedown", (ev) => {
        // 外层的 cm-content 本身就是 contenteditable，只看画布里面的输入框和正在编辑的标签
        const field = (ev.target as HTMLElement).closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])");
        if (field && el.contains(field)) return;
        ev.preventDefault();
      });
      const releaseKeys = this.opts.host?.claimKeys?.(el, (ev) => this.onKeyDown(ev));
      if (releaseKeys) this.disposers.push(releaseKeys);
      // 嵌入的图点到外面（正文、白板空白处）就取消选中，节点浮动栏跟着收起来。
      // 画布自己的菜单、弹层和 Obsidian 的菜单、弹窗、悬停预览可能挂在 body 上，不算外面；
      // 正在编辑的标签先由它自己的 blur 提交，等它提交完再取消选中
      this.onDoc(
        "pointerdown",
        (ev) => {
          const target = ev.target as HTMLElement;
          if (el.contains(target)) {
            // 点了这张嵌入的脑图：滚轮开始归它（点到外面再还给页面）
            this.wheelActive = true;
            return;
          }
          if (target.closest?.(".mm-menu, .mm-popover, .menu, .modal-container, .suggestion-container, .popover")) return;
          this.wheelActive = false;
          const leave = this.isOutside(target);
          if (!leave && !this.selected.size) return;
          window.setTimeout(() => {
            if (!el.isConnected) return;
            // 点同一篇笔记里的复选框时，焦点还留在图里：放开，后面的粘贴、按键才不会落到图上
            if (leave) this.releaseFocus();
            // 编辑框失焦后在微任务里提交，排在它后面
            queueMicrotask(() => {
              if (this.editing || !this.selected.size) return;
              this.select(null);
            });
          });
        },
        { capture: true },
      );
    }

    // 激活着的脑图预览：点到它外面（画布上、页面别处）就退出
    this.onDoc(
      "pointerdown",
      (ev) => {
        const live = this.livePreview ? this.mapPreviews.get(this.livePreview) : null;
        if (live && !live.el.contains(ev.target as Node)) this.setLivePreview(null);
      },
      { capture: true },
    );
    this.on(el, "dblclick", (ev) => {
      if (this.opts.embedded) ev.stopPropagation();
      const nodeEl = (ev.target as HTMLElement).closest<HTMLElement>(".gg-mm-node");
      const node = nodeEl && this.nodeFromEl(nodeEl);
      if (!node) {
        // 双击外框里的空白处：直接编辑外框标题（没有标题就加一个）
        const box = this.opts.editable && !(ev.target as HTMLElement).closest(".gg-mm-toolbar, .mm-nodebar, .mm-popover, .mm-menu, .mm-box-title")
          ? this.boxAt(ev.clientX, ev.clientY)
          : null;
        if (box) {
          ev.preventDefault();
          this.editBoxTitle(box);
          return;
        }
        // 双击空白处：在这里新建一个自由主题（和 XMind 一样）
        const blank = !(ev.target as HTMLElement).closest(".gg-mm-toolbar, .mm-nodebar, .mm-popover, .mm-menu, .mm-box-title, .mm-summary, .mm-range-handle, .mm-crumbs, .gg-mm-search, .mm-outline");
        if (blank && this.canFloat()) {
          ev.preventDefault();
          this.createFloatAt(this.toWorld(ev.clientX, ev.clientY));
        }
        return;
      }
      ev.preventDefault();
      // 双击节点里嵌入的脑图预览：激活它（和视频的挡板一样），不进编辑
      const preview = (ev.target as HTMLElement).closest<HTMLElement>(".mm-map-preview");
      if (preview?.dataset.key) {
        this.setLivePreview(preview.dataset.key);
        return;
      }
      const img = this.imageAt(ev.target as HTMLElement, ev.clientX, ev.clientY);
      if ((ev.target as HTMLElement).closest(".mm-frame-shield")) this.setLiveFrame(node.id);
      else if (img) this.openLightbox(img);
      else this.editOnDoubleTap(node, { x: ev.clientX, y: ev.clientY });
    });

    // 悬停调宽度：记下鼠标指着哪个节点；按着键（拖动、平移、框选）时不算
    this.on(el, "pointerover", (ev) => {
      if (ev.pointerType === "touch") return;
      const target = ev.target as HTMLElement;
      if (ev.pointerType === "mouse" && this.popoverMode === "hover" && this.popover) {
        const popId = this.popover.dataset.id;
        const ownNodeEl = popId ? this.els.get(popId) : undefined;
        const ownIcon = ownNodeEl?.querySelector<HTMLElement>(".mm-note-icon");
        const inside = this.popover.contains(target) || !!ownIcon?.contains(target);
        this.noteHover.onCanvasPointerActivity(inside, ev.pointerType);
      }
      const nodeEl = ev.buttons ? null : target.closest<HTMLElement>(".gg-mm-node");
      this.setHoverNode(nodeEl ? this.nodeFromEl(nodeEl) : null);
    });
    this.on(el, "pointerleave", (ev) => {
      this.setHoverNode(null);
      this.noteHover.onCanvasLeave(ev.pointerType);
    });
    this.onDoc("keydown", (ev) => {
      if (ev.key !== "Escape" || ev.isComposing || this.lightbox || this.hasBlockingOverlay()) return;
      if (this.popoverMode === "hover" && this.popover) {
        this.noteHover.dismiss();
        this.closePopover();
      } else if (this.noteHover.hasPendingOpen()) {
        this.noteHover.dismiss();
      }
    });

    // 链接节点的悬停预览：用一个委托监听，元素复用时不会重复绑定；
    // 纯双链节点整个区域（含内边距与内部 <a>）统一传 nodeEl 作 targetEl，并在节点内部移动时不重复触发，避免预览框闪烁
    this.on(el, "mouseover", (ev) => {
      const target = ev.target as HTMLElement;
      if (target.closest(".mm-node-table")) return;
      const nodeEl = target.closest<HTMLElement>(".gg-mm-node.is-linked");
      const linktext = nodeEl?.dataset.link;
      if (!nodeEl || !linktext || nodeEl.classList.contains("is-editing")) return;
      const related = ev.relatedTarget as HTMLElement | null;
      if (related && nodeEl.contains(related) && !related.closest?.(".mm-node-table")) return;
      this.opts.host?.hoverLink?.(ev, linktext, nodeEl);
    });

    this.on(el, "keydown", (ev) => this.onKeyDown(ev));

    // 背诵模式：单击揭开遮住的高亮或题目答案；拖动过的不算
    this.on(el, "pointerdown", (ev) => (this.reciteDown = { x: ev.clientX, y: ev.clientY }), { capture: true });
    this.on(el, "click", (ev) => this.onReciteClick(ev));

    this.on(el, "contextmenu", (ev) => {
      const target = ev.target as HTMLElement;
      if (target.closest(".gg-mm-toolbar, .mm-popover, .mm-nodebar, .gg-mm-search, .mm-menu, .mm-crumbs")) return;
      if (this.nativeTextMenu(ev)) return;
      // 手机、平板上刚在备注卡片里长按选了字（手指已经松开）：安卓选完会再补一个 contextmenu，落在松手处的空白画布上，
      // 别弹画布菜单盖住系统的复制菜单
      if (!this.pointers.size && this.noteTextSelecting()) return;
      ev.preventDefault();
      if (this.opts.embedded) ev.stopPropagation();
      // 右键正按着、可能要拖动平移（macOS 按下就发 contextmenu）：等松开再决定弹不弹
      if (this.pan?.button === 2) {
        this.pendingMenu = ev;
        return;
      }
      // Windows 松开后才发：刚拖完平移的那一下不弹
      if (performance.now() < this.suppressMenuUntil) return;
      const pressed = this.pendingMenuNode;
      this.pendingMenuNode = null;
      const touchHold = !!this.touchPress || (!!this.drag && this.touchDrag && this.pointers.size > 0);
      if (touchHold) {
        // 触屏长按节点：系统的长按（安卓约 400–500ms）和自己的拖动计时谁先到不一定。
        // 能拖的节点先开始拖，菜单等松手：没挪动就弹，拖走了就不弹，不然菜单盖上来把拖动打断
        if (this.touchPress) this.beginTouchDrag();
        if (this.drag) {
          this.touchMenu = { ev, node: pressed ?? this.drag.node, x: ev.clientX, y: ev.clientY };
          return;
        }
        // 不能拖的（根节点、只读）：这一按就是菜单
        this.dropTouch();
      }
      this.contextMenuAt(ev, pressed ?? undefined);
    });

    // 拖入笔记 / 图片文件
    this.on(el, "dragover", (ev) => {
      if (!this.opts.editable) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = "copy";
      const nodeEl = (ev.target as HTMLElement).closest<HTMLElement>(".gg-mm-node");
      if (this.dropHover !== nodeEl) {
        this.dropHover?.classList.remove("is-drop-target");
        this.dropHover = nodeEl;
        nodeEl?.classList.add("is-drop-target");
      }
    });
    this.on(el, "dragleave", (ev) => {
      if ((ev.relatedTarget as Node | null) && el.contains(ev.relatedTarget as Node)) return;
      this.dropHover?.classList.remove("is-drop-target");
      this.dropHover = null;
    });
    this.on(el, "drop", (ev) => {
      if (!this.opts.editable) return;
      ev.preventDefault();
      // 从自己的备注弹窗里拖出来的（图片、选中的文字）不算拖入，免得一失手就多出节点
      if (this.dragFromPopover) {
        this.dragFromPopover = false;
        this.dropHover?.classList.remove("is-drop-target");
        this.dropHover = null;
        return;
      }
      if (this.opts.embedded) ev.stopPropagation();
      const targetEl = this.dropHover ?? (ev.target as HTMLElement).closest<HTMLElement>(".gg-mm-node");
      this.dropHover?.classList.remove("is-drop-target");
      this.dropHover = null;
      const target = (targetEl && this.nodeFromEl(targetEl)) ?? this.primary ?? this.doc?.root ?? null;
      if (target) void this.handleDrop(ev, target);
    });

    const onPaste = (ev: ClipboardEvent) => {
      // 编辑中的粘贴归编辑框（图片在 startEdit 的 onPaste 里处理）
      if (!this.opts.editable || this.editing) return;
      const t = ev.target as HTMLElement;
      if (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.isContentEditable) return;
      if (!this.ownsInput()) return;
      const files = [...(ev.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      const text = ev.clipboardData?.getData("text/plain") ?? "";
      if (!files.length && !text.trim()) return;
      ev.preventDefault();
      if (this.opts.embedded) ev.stopPropagation();
      if (files.length) void this.insertImageFiles(files, this.pasteTarget());
      else this.pasteText(text);
    };
    this.on(el, "paste", onPaste);

    // 浏览器把粘贴事件发给页面上选区所在的元素，不看焦点：PDF 里刚选过文字（PDF++ 选中即复制）、
    // 选区还留在 PDF 上时，点节点再 ⌘V，事件落在 PDF 的文字层，画布收不到。焦点在画布上就接过来
    this.onDoc("paste", (ev) => {
      if (el.contains(ev.target as Node) || el.ownerDocument.activeElement !== el) return;
      onPaste(ev);
    });
  }

  private onKeyDown(ev: KeyboardEvent): void {
    // 被 claimKeys 截下来处理过的按键，冒泡到画布时不再处理第二遍
    if (this.keysHandled.has(ev)) return;
    this.keysHandled.add(ev);
    if (!this.ownsInput()) return;
    if (this.opts.embedded) {
      this.handleKeyEmbedded(ev);
      return;
    }
    this.handleKey(ev);
    // 处理过的快捷键不再交给 Obsidian 的全局热键（否则视图 Scope 里的 ⌘F/⌘K 会再触发一次）
    if (ev.defaultPrevented) ev.stopPropagation();
  }

  /** 嵌入模式：凡是我们处理了（preventDefault）的按键都不再冒泡给外层编辑器 */
  private handleKeyEmbedded(ev: KeyboardEvent): void {
    this.handleKey(ev);
    if (ev.defaultPrevented || this.editing || (ev.target as HTMLElement).tagName === "TEXTAREA") ev.stopPropagation();
  }

  /** 双击节点：可编辑就进入编辑；只读的嵌入图先打开编辑开关 */
  /** 按在已经选中的节点里的这张图上，能不能把它单独拖走：拿掉以后节点还得剩点东西（只有一张图的节点照旧拖整个节点） */
  private carryImage(node: MindNode, img: HTMLImageElement | null): CarryWhat | null {
    const raw = img?.dataset.mmRaw;
    if (!img || !raw || !this.opts.editable || node.depth === 0 || img.closest(".mm-map-preview") || !img.closest(".mm-label")) return null;
    const label = img.closest(".mm-label")!;
    const same = [...label.querySelectorAll<HTMLImageElement>("img.mm-img")].filter((x) => x.dataset.mmRaw === raw);
    const nth = Math.max(0, same.indexOf(img));
    const taken = takeImage(node.text, raw, nth);
    if (!taken) return null;
    return { kind: "img", raw, nth, src: img.currentSrc || img.src };
  }

  /** 开始把图片 / 表格 / 备注拖去别的节点：跟着鼠标的小图、落点提示（图片是节点上沿或下沿一条线，表格/备注是整个节点一圈框） */
  private startCarry(node: MindNode, what: CarryWhat, ev: PointerEvent): void {
    if (what.kind === "note") {
      this.noteHover.dismiss();
      this.closePopover();
      if (this.editing) this.commitEdit();
      const cur = this.nodeById.get(node.id) ?? node;
      if (!this.noteShown(cur).trim()) return;
      node = cur;
      this.suppressNoteClick = true;
    }
    const doc = this.el.ownerDocument;
    const ghost = doc.body.createDiv({ cls: "mm-carry-ghost" });
    if (what.kind === "img") ghost.createEl("img", { attr: { src: what.src } });
    else if (what.kind === "table") ghost.addClass("is-table");
    else {
      ghost.addClass("is-note");
      ghost.append(icon("note"));
    }
    const mark = doc.body.createDiv({ cls: "mm-carry-mark" });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      this.endCarry(false);
    };
    doc.addEventListener("keydown", onKey, true);
    this.carry = { what, node, ghost, mark, drop: null, onKey };
    this.el.classList.add("is-carrying");
    this.updateCarry(ev);
  }

  private updateCarry(ev: { clientX: number; clientY: number }): void {
    const c = this.carry;
    if (!c) return;
    c.ghost.setCssProps({ "--x": `${ev.clientX}px`, "--y": `${ev.clientY}px` });
    // 穿过盖在上面的浮动工具栏、图片手柄找节点（选中节点的工具栏常常压着旁边节点的上沿）
    const hits = this.el.ownerDocument.elementsFromPoint(ev.clientX, ev.clientY);
    let nodeEl =
      hits
        .map((e) => (this.el.contains(e) ? (e as HTMLElement).closest<HTMLElement>(".gg-mm-node") : null))
        .find((e) => !!e) ?? null;
    if (!nodeEl && c.what.kind === "note") {
      const cardEl = hits
        .map((e) => (this.el.contains(e) ? (e as HTMLElement).closest<HTMLElement>(".mm-note-card") : null))
        .find((e) => !!e);
      const cardOwner = cardEl ? this.noteNode.get(cardEl) : undefined;
      if (cardOwner) nodeEl = this.els.get(cardOwner.id) ?? null;
    }
    const target = nodeEl ? this.nodeFromEl(nodeEl) : null;
    let drop: { node: MindNode; side: Side } | null = null;
    if (nodeEl && target) {
      const r = nodeEl.getBoundingClientRect();
      if (c.what.kind === "img") {
        if (target.depth > 0) drop = { node: target, side: ev.clientY < r.top + r.height / 2 ? "top" : "bottom" };
      } else if (c.what.kind === "table") {
        if (target.depth > 0 && target !== c.node && !target.table) drop = { node: target, side: "top" };
      } else if (target !== c.node) {
        drop = { node: target, side: "top" };
      }
      if (drop) {
        const m = c.mark;
        const box = c.what.kind !== "img";
        m.toggleClass("is-box", box);
        m.setCssProps({
          "--l": `${r.left}px`,
          "--w": `${r.width}px`,
          "--t": `${box ? r.top : drop.side === "top" ? r.top - 4 : r.bottom + 1}px`,
          "--h": `${box ? r.height : 3}px`,
        });
      }
    }
    c.mark.toggleClass("is-shown", !!drop);
    c.drop = drop;
  }

  /** 松手：落在节点上就挪过去（一步撤销），否则什么都不改；Esc 取消 */
  private endCarry(commit: boolean): void {
    const c = this.carry;
    if (!c) return;
    this.carry = null;
    c.ghost.remove();
    c.mark.remove();
    this.el.ownerDocument.removeEventListener("keydown", c.onKey, true);
    this.el.classList.remove("is-carrying");
    if (c.what.kind === "note") window.setTimeout(() => { this.suppressNoteClick = false; }, 0);
    if (!commit || !c.drop || !this.opts.editable) return;
    const src = this.nodeById.get(c.node.id) ?? c.node;
    const dst = this.nodeById.get(c.drop.node.id) ?? c.drop.node;
    if (c.what.kind === "img") {
      const { raw, nth } = c.what;
      if (dst === src) {
        const next = moveImageWithin(src.text, raw, nth, c.drop.side);
        if (next === null || next === src.text) return;
        src.text = next;
      } else {
        const taken = takeImage(src.text, raw, nth);
        if (!taken) return;
        src.text = taken;
        dst.text = putImage(dst.text, raw, c.drop.side);
      }
    } else if (c.what.kind === "note") {
      if (dst === src) return;
      const headingsOnly = !!this.doc?.style.headingsOnly;
      const moved = moveNoteText(
        src.note,
        !!this.nodeTable(src),
        src.kind === "list",
        dst.note,
        dst.kind === "list",
        headingsOnly && src.kind !== "list",
        headingsOnly && dst.kind !== "list",
      );
      if (!moved) return;
      this.closePopover();
      src.note = moved.from;
      dst.note = moved.to;
      if (!this.noteShown(src).trim()) this.cardState.delete(src.id);
    } else {
      if (dst === src || dst.table) return;
      const moved = moveTableNote(src.note, src.kind === "list", dst.note, dst.kind === "list");
      if (!moved) return;
      src.note = moved.from;
      src.table = undefined;
      dst.note = moved.to;
      dst.table = true;
      // 只放表格的节点（表格子节点）：表格拿走就空了，一起删掉
      if (!src.text.trim() && !noteRest(src.note).trim() && !src.children.length) removeNode(src);
    }
    this.select(dst, "replace");
    this.render();
    this.reflow();
    this.notify();
  }

  /**
   * 指针下的节点图片。图片设了 pointer-events: none（免得浏览器原生拖图片和拖节点抢），
   * 事件目标永远是外面的 label，所以按坐标判断落没落在图片上
   */
  private imageAt(target: HTMLElement, x: number, y: number): HTMLImageElement | null {
    const nodeEl = target.closest<HTMLElement>(".gg-mm-node");
    if (!nodeEl) return null;
    for (const img of nodeEl.querySelectorAll<HTMLImageElement>("img.mm-img")) {
      const r = img.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return img;
    }
    return null;
  }

  /** 看大图：缩放、拖动，点空白处或按 Esc 关（见 image-viewer.ts） */
  private openLightbox(img: HTMLImageElement): void {
    if (this.lightbox) return;
    // 这张脑图里的所有图按节点顺序排成一组：←/→、箭头按钮、左右滑切换
    const all = [...this.el.querySelectorAll<HTMLImageElement>("img.mm-img")];
    const gallery = { items: all.map((x) => ({ src: x.dataset.full || x.currentSrc || x.src, alt: x.alt })), index: Math.max(0, all.indexOf(img)) };
    this.lightbox = openImageViewer(
      img,
      "mm-lightbox",
      { close: t("canvas.closeImage"), rotate: t("canvas.rotateImage") },
      () => {
        this.lightbox = null;
        // 画布正在销毁时（类名已经去掉）不抢焦点
        if (this.el.classList.contains("gg-mm-root")) this.el.focus({ preventScroll: true });
      },
      gallery,
    );
  }

  /**
   * 触屏双击在 pointerup 时就进了编辑，系统随后还会补发鼠标事件，落在刚出现的编辑框上当成「双击选词」，
   * 把放好的光标（或全选）换成只选中点到的那个词（#60）。双击图片也一样：补发的点击落在刚打开的大图上，
   * 马上又把它关掉。取消这一次 touchend，就不会再补发。
   * 直接挂在按下的元素上：文字带格式时点到的是里面的元素，进编辑后它已经不在页面上，事件传不到画布。
   * iOS 不动：那边没有测过，弹键盘可能要靠补发的点击
   */
  private skipTapMouse(): void {
    const target = this.touchTarget;
    if (!target || this.el.ownerDocument.body.classList.contains("is-ios")) return;
    const at = performance.now();
    target.addEventListener(
      "touchend",
      (ev) => {
        if (performance.now() - at < 500 && ev.cancelable) ev.preventDefault();
      },
      { once: true, passive: false },
    );
  }

  /** 按在节点文字上、不是链接 / 图片 / 勾选框 / 公式这些点了有别的作用的地方 */
  private tapEditTarget(target: HTMLElement): boolean {
    return !!target.closest(".mm-label") && !target.closest("a, img, input, button, .internal-link, .external-link, .tag, .mm-toggle, .mm-progress, .math, .mm-image");
  }

  /** 单击进编辑只在能改的画布上：嵌入里点了是打开文件、背诵和演示时点击另有用处 */
  private canTapEdit(): boolean {
    return !!this.opts.editable && !this.opts.onOpenFile && !this.recite && !this.present && !this.downOnImage && !this.downOnShield && !this.downOnPreview;
  }

  /**
   * 单击已选中的节点进了编辑，用户其实是在双击：第二下落在刚出现的编辑框里，安卓会当成双击选中一个词。
   * 紧跟着（双击间隔内）的这一下拦掉系统手势，按双击进编辑处理：click 保留第一下的光标，其余按设置重设选区或光标
   */
  private swallowSecondTap(): void {
    const dom = this.nodeEditor?.view.dom;
    if (!dom) return;
    const at = performance.now();
    dom.addEventListener(
      "touchstart",
      (e: TouchEvent) => {
        if (performance.now() - at > 450 || !e.cancelable || e.touches.length !== 1) return;
        e.preventDefault();
        const ed = this.nodeEditor;
        if (!ed || ed.view.dom !== dom) return;
        const action = resolveSwallowSecondTap(this.editCaret());
        if (action === "keep") return;
        if (action === "select") ed.select(0, ed.text.length);
        else if (action === "start") ed.select(0);
        else ed.select(ed.text.length);
      },
      { once: true, passive: false },
    );
  }

  private editOnDoubleTap(node: MindNode, point?: EditCaretPoint): void {
    if (this.opts.onOpenFile) {
      this.opts.onOpenFile();
      return;
    }
    if (!this.opts.editable) {
      if (!this.opts.embedded) return;
      this.setEditable(true);
    }
    this.startEdit(node, false, undefined, point);
  }

  private handleKey(ev: KeyboardEvent): void {
    const mod = ev.metaKey || ev.ctrlKey;
    const target = ev.target as HTMLElement;
    if (target.closest(".gg-mm-search")) return;
    // 输入法组字中的回车、Esc、Tab 归输入法（回车上屏英文、Esc 取消组字）；
    // 这时提交编辑会把拼音里的分隔符（自带输入法的空格、搜狗的 '）一起存进去
    if (ev.isComposing || ev.keyCode === 229) return;
    // 正拖着节点：Esc 取消，别的键先不管（免得把拖着的节点删了、改了）
    if (this.drag) {
      if (ev.key === "Escape") this.endDrag(false);
      if (!mod) ev.preventDefault();
      return;
    }
    if (this.marquee) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        this.cancelMarquee();
      } else if (!mod) {
        ev.preventDefault();
      }
      return;
    }
    // 演示：翻页、全图、Esc 归演示，别的会改图的键都不处理
    if (this.present && this.onPresentKey(ev)) return;
    // 原地复习：空格、1–4、⌘Z、Esc 归复习
    if (this.mapReview && target.tagName !== "TEXTAREA" && this.onMapReviewKey(ev)) return;
    // 聚焦分支时 PageUp / PageDown 切到上一个 / 下一个同级分支（像翻 PPT，#43）
    if (this.focusRoot && !this.editing && target.tagName !== "TEXTAREA" && !ev.metaKey && !ev.ctrlKey && !ev.altKey && (ev.key === "PageUp" || ev.key === "PageDown")) {
      ev.preventDefault();
      this.focusStep(ev.key === "PageUp" ? -1 : 1);
      return;
    }
    // 用户把这个键绑给了本插件的命令（比如 ⌘↵ = 在前面插入）：画布不抢，命令自己会先提交编辑
    if (!this.linkSuggest && target.tagName !== "TEXTAREA" && this.opts.ownsHotkey?.(ev)) return;
    if (target.tagName === "TEXTAREA") {
      if (ev.key === "Escape" || (ev.key === "Enter" && mod)) {
        ev.preventDefault();
        this.closePopover();
        this.el.focus({ preventScroll: true });
      }
      return;
    }
    if (this.editing && this.linkSuggest && !ev.isComposing) {
      const s = this.linkSuggest;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        s.index = (s.index + (ev.key === "ArrowDown" ? 1 : -1) + s.items.length) % s.items.length;
        this.paintLinkSuggest();
        return;
      }
      if (ev.key === "Enter" || ev.key === "Tab") {
        ev.preventDefault();
        this.chooseLinkSuggest(s.index);
        return;
      }
      if (ev.key === "Escape") {
        ev.preventDefault();
        this.closeLinkSuggest();
        return;
      }
    }
    if (this.editing) {
      if (ev.key === "Enter" && !ev.shiftKey && !mod && this.opts.enterNewline?.()) {
        // 手机上回车换行（键盘没有 Shift）；点别处、⌘↵ 确认。换行交给编辑框自己的按键（InlineEditor 的 enterBreaks）：
        // 安卓的屏幕键盘先经输入法把换行插进 DOM、随后才补发 Enter，CodeMirror 会把两者并成一次回车走按键表，
        // 在这里插会和它那次叠成两行，还会被整个撤回
      } else if (ev.key === "Enter" && !ev.shiftKey) {
        ev.preventDefault();
        // ⌘↵：光标后面的字拆成下一个兄弟节点；拆不了（光标在开头 / 末尾、中心主题、概要）就照旧提交。
        // 手机上回车换行时 ⌘↵ 是确认，不拆
        if (mod && !ev.altKey && this.splitEditAtCaret(true)) return;
        this.commitEdit();
      } else if (ev.key === "Escape") {
        // Esc 也保留打的字（群友反馈：输入法里连按几下 Esc 清错字，多按的那下把整段字都丢了）；想放弃用 ⌘Z
        ev.preventDefault();
        this.commitEdit();
      } else if ((ev.key === "ArrowUp" || ev.key === "ArrowDown") && !mod && !ev.shiftKey && !ev.altKey && this.nodeEditor?.view.dom.contains(ev.target as Node) && this.nodeEditor.atEdge(ev.key === "ArrowUp" ? "up" : "down")) {
        // 光标已经在第一行 / 最后一行：跳到上一个 / 下一个节点接着编辑，光标放在末尾（B站反馈：用脑图连续改字更快）。
        // 往哪走和没在编辑时按方向键一样；那边没有节点就留在原地，光标挪到开头 / 末尾
        ev.preventDefault();
        const from = this.editing;
        this.commitEdit();
        this.navigate(from, ev.key);
        const next = this.primary ?? from;
        this.startEdit(next, false, next !== from ? "end" : ev.key === "ArrowUp" ? "start" : "end");
      } else if (ev.key === "Tab") {
        ev.preventDefault();
        // 光标在字中间：后面的字拆成子节点（和 XMind 一样）；在末尾照旧新建空的子节点
        if (!ev.shiftKey && !mod && !ev.altKey && this.splitEditAtCaret(false)) return;
        this.commitEdit();
        this.addChildToSelected();
      } else if (mod && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === "k" && this.opts.host?.pickNote) {
        // 编辑中 ⌘K：选中的那段字做成笔记链接；没选中就把整个节点做成链接
        ev.preventDefault();
        void this.linkEditSelection();
      } else if (mod && !ev.shiftKey && !ev.altKey && ["b", "i", "u"].includes(ev.key.toLowerCase())) {
        // 编辑中 ⌘B / ⌘I / ⌘U 作用于选中的那段文字
        ev.preventDefault();
        const k = ev.key.toLowerCase();
        this.formatText({ kind: k === "b" ? "bold" : k === "i" ? "italic" : "underline" });
      }
      return;
    }
    if (mod && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      if (ev.shiftKey) this.opts.onRedo?.();
      else this.opts.onUndo?.();
      return;
    }
    if (mod && ev.key.toLowerCase() === "a") {
      ev.preventDefault();
      this.selectAll();
      return;
    }
    if (mod && ev.key.toLowerCase() === "f") {
      ev.preventDefault();
      this.openSearch();
      return;
    }
    if (mod && ev.key.toLowerCase() === "k") {
      if (this.opts.editable && this.opts.host?.pickNote && this.primary) {
        ev.preventDefault();
        void this.linkSelectedToNote();
      }
      return;
    }
    if (mod && ev.key.toLowerCase() === "c") {
      if (this.copySelection()) ev.preventDefault();
      return;
    }
    if (mod && ev.key.toLowerCase() === "x") {
      if (this.opts.editable && this.selected.size) {
        ev.preventDefault();
        this.cutSelection();
      }
      return;
    }
    if (mod && ev.key.toLowerCase() === "v") {
      // 交给 paste 事件：它能拿到剪贴板里的图片文件
      return;
    }
    // ⌘⇧M：添加 / 编辑选中节点的备注（B站反馈：找不到添加备注的快捷键）。⌘⇧N 是 Obsidian 自己的「在新标签页新建笔记」，先被它拿走了
    if (mod && ev.shiftKey && !ev.altKey && ev.code === "KeyM") {
      if (this.opts.editable && this.primary) {
        ev.preventDefault();
        this.toggleNotePopover(this.primary, true);
      }
      return;
    }
    if (mod && ev.shiftKey && ev.key.toLowerCase() === "b") {
      if (this.opts.editable && this.selected.size) {
        ev.preventDefault();
        this.toggleBoxOnSelected();
      }
      return;
    }
    // ⌘] 加 / 去概要（和 XMind 一样）
    if (mod && !ev.altKey && ev.code === "BracketRight") {
      if (this.opts.editable && this.selected.size) {
        ev.preventDefault();
        this.toggleSummaryOnSelected();
      }
      return;
    }
    // 任务复选框（默认 ⌘L，和 Obsidian 编辑器里切换待办同一个键）：有就去掉、没有就加。
    // 键可以在快捷键设置里改（命令 toggle-task），改了以后 ⌘L 不再归这里
    if (this.opts.isTaskKey ? this.opts.isTaskKey(ev) : mod && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === "l") {
      if (this.opts.editable && this.selected.size) {
        ev.preventDefault();
        this.toggleTaskOnSelected();
      }
      return;
    }
    // Home：选中中心主题（聚焦时是聚焦的那个），移到画面中间，缩放不变
    if (ev.key === "Home" && !mod && !ev.altKey && !ev.shiftKey) {
      const root = this.focusRoot ?? this.doc?.root;
      const c = root ? this.centerOf(root) : null;
      if (root && c) {
        ev.preventDefault();
        const origin = this.captureJumpSpot();
        this.select(root);
        this.panTo(this.el.clientWidth / 2 - c.x * this.k, this.el.clientHeight / 2 - c.y * this.k);
        this.recordJumpIfMoved(origin);
      }
      return;
    }
    if (mod && !ev.shiftKey && !ev.altKey && ["b", "i", "u"].includes(ev.key.toLowerCase())) {
      if (this.opts.editable && this.selected.size) {
        ev.preventDefault();
        const k = ev.key.toLowerCase();
        this.formatText({ kind: k === "b" ? "bold" : k === "i" ? "italic" : "underline" });
      }
      return;
    }
    if (mod && (ev.key === "=" || ev.key === "+")) {
      ev.preventDefault();
      this.userZoomBy(1.2);
      return;
    }
    if (mod && ev.key === "-") {
      ev.preventDefault();
      this.userZoomBy(1 / 1.2);
      return;
    }
    if (mod && ev.shiftKey && (ev.key === "0" || ev.code === "Digit0")) {
      ev.preventDefault();
      if (this.primary) this.fitBranch(this.primary);
      return;
    }
    // ⇧0 折叠全部子分支（和 0 展开全部成对）；= / - 展开一级、折叠一级
    if (!mod && !ev.altKey && ev.shiftKey && ev.code === "Digit0") {
      ev.preventDefault();
      this.collapseBranch(this.primary);
      return;
    }
    if (!mod && !ev.altKey && (ev.code === "Equal" || ev.code === "Minus")) {
      ev.preventDefault();
      this.stepFoldLevel(this.primary, ev.code === "Equal" ? 1 : -1);
      return;
    }
    // 数字键：选中节点往下只显示 N 层，0 = 这一支全部展开；选中的是根或没选就是整张图。
    // ⌘1–9 是 Obsidian 切标签页，不占
    if (!mod && !ev.altKey && !ev.shiftKey && /^Digit[0-9]$/.test(ev.code)) {
      ev.preventDefault();
      const n = Number(ev.code.slice(5));
      this.setFoldLevel(n === 0 ? null : n, this.primary);
      return;
    }
    if (mod && ev.key === "0") {
      ev.preventDefault();
      this.userFit();
      return;
    }
    if (ev.key === "Escape") {
      this.noteHover.dismiss();
      this.closePopover();
      this.closeMarkerPicker();
      if (!this.selected.size && this.focusRoot) {
        this.exitFocus();
        return;
      }
      // 禅模式排在最后：没有选中、没有聚焦了，再按 Esc 才退出
      if (!this.selected.size && !this.activeGroup && !this.activeX && !this.activeRel && this.zen) {
        this.setZen(false);
        return;
      }
      this.select(null, "replace");
      this.activateGroup(null);
      return;
    }
    // 选中的跨级概要：Delete 删掉，Enter / F2 改文字
    if (this.activeX && !this.selected.size && this.opts.editable && this.activeX.xsummary) {
      if (ev.key === "Delete" || ev.key === "Backspace") {
        ev.preventDefault();
        this.removeCross(this.activeX);
        return;
      }
      if (ev.key === "Enter" || ev.key === "F2") {
        ev.preventDefault();
        this.editSummary(this.activeX, false, true);
        return;
      }
    }
    // 选中的概要 / 外框：Delete、Backspace 移除它（括住的节点不动）
    if (this.activeGroup && !this.selected.size && this.opts.editable && (ev.key === "Delete" || ev.key === "Backspace")) {
      const g = this.activeGroup;
      const kind = this.activeKind;
      if (kind === "summary" ? g.summary : this.hasBox(g)) {
        ev.preventDefault();
        this.activateGroup(null);
        if (kind === "summary") this.removeSummary(g);
        else this.removeBox(g);
        return;
      }
    }
    if (this.activeRel && !this.selected.size && this.opts.editable) {
      const src = this.doc && this.relSource(this.activeRel);
      if (src && (ev.key === "Delete" || ev.key === "Backspace")) {
        ev.preventDefault();
        this.deleteRel(src, this.activeRel);
        return;
      }
      if (src && (ev.key === "Enter" || ev.key === "F2" || ev.key === " ")) {
        ev.preventDefault();
        this.editRelLabel(this.activeRel);
        return;
      }
    }
    const sel = this.primary;
    // 点选了概要文字（没有选中节点）时按 Tab：给概要加子主题
    if (!sel && ev.key === "Tab" && !ev.shiftKey && this.opts.editable && this.activeGroup?.summary && this.summaryLabels.get(this.activeGroup.id)?.classList.contains("is-active")) {
      ev.preventDefault();
      this.addTopicChild(this.activeGroup);
      return;
    }
    if (!sel) return;
    if (ev.altKey && this.opts.editable && ev.key.startsWith("Arrow")) {
      // Alt+↑↓ 在兄弟间排序，Alt+←→ 升降级
      ev.preventDefault();
      this.moveSelection(ev.key === "ArrowUp" ? "up" : ev.key === "ArrowDown" ? "down" : ev.key === "ArrowLeft" ? "outdent" : "indent");
      this.ensureVisible(this.primary);
      return;
    }
    switch (ev.key) {
      case "ArrowLeft":
      case "ArrowRight":
      case "ArrowUp":
      case "ArrowDown":
        ev.preventDefault();
        this.navigate(sel, ev.key);
        this.followSelection(this.primary);
        return;
      case " ":
      case "F2":
        if (!this.opts.editable) return;
        ev.preventDefault();
        this.startEdit(sel);
        return;
      case "Tab":
        if (!this.opts.editable) return;
        ev.preventDefault();
        this.addChildToSelected();
        return;
      case "Enter":
        if (!this.opts.editable) return;
        ev.preventDefault();
        if (!sel.parent) this.addChildToSelected();
        else this.addSiblingToSelected(ev.shiftKey);
        return;
      case "Delete":
      case "Backspace":
        if (!this.opts.editable) return;
        ev.preventDefault();
        // ⌘⌫ 只删这一个节点，子节点接到它原来的位置
        if (mod) this.deleteOnlySelected();
        else this.deleteSelected();
        return;
      case "/":
        ev.preventDefault();
        if (sel.children.length) this.toggleFold(sel);
        return;
      default:
        return;
    }
  }

  // ---------- 选择与导航 ----------

  private nodeFromEl(el: HTMLElement): MindNode | null {
    const id = el.dataset.id;
    if (!id || !this.doc) return null;
    const hit = this.nodeById.get(id);
    if (hit) return hit;
    let found: MindNode | null = null;
    walkMap(this.doc.root, (n) => {
      if (n.id === id) found = n;
    });
    return found;
  }

  /** 从别处定位过来选中的（分屏联动、点链接跳过来、从 Markdown 切过来）：不弹浮动工具栏；在这张图里点一下、键盘挪一下就照常出（zhiqiang 反馈） */
  private quietSel = false;
  /**
   * 正在搜索（打字、切换上一个 / 下一个、翻结果列表）：命中的节点会自动选中，浮动工具栏跟着出来会挡住搜索结果（#66）。
   * 这期间先不显示；点了一条结果、点了图里的节点、焦点回到画布、关掉搜索以后再显示
   */
  private searchQuiet = false;
  private setSearchQuiet(on: boolean): void {
    on = on && !!this.search;
    if (on === this.searchQuiet) return;
    this.searchQuiet = on;
    this.positionNodebar();
  }

  private quietSelect(): void {
    this.quietSel = true;
    this.positionNodebar();
  }

  select(node: MindNode | null, mode: "replace" | "add" | "toggle" = "replace"): void {
    this.quietSel = false;
    if (node && this.focusRoot && node !== this.focusRoot && !isAncestor(this.focusRoot, node)) this.exitFocus(false);
    if (mode === "replace") {
      this.selected.clear();
      this.primary = null;
    }
    if (this.liveFrame && node?.id !== this.liveFrame) this.setLiveFrame(null);
    if (node) {
      if (mode === "toggle" && this.selected.has(node)) {
        this.selected.delete(node);
        if (this.primary === node) this.primary = [...this.selected].pop() ?? null;
      } else {
        this.selected.add(node);
        this.primary = node;
      }
    }
    // 大图：选中的节点（键盘移过去、搜索跳过去、大纲点过去）可能还没建 DOM，先建出来（选中的总是钉住的）
    if (node && this.virtual && this.layout && !this.els.has(node.id) && this.nodeById.has(node.id)) this.refreshWindow(true);
    this.syncSelectionClasses();
  }

  /** Shift 连选的起点：上次不按 Shift 点的节点（按编号记，重新解析后还认得） */
  private rangeAnchor: string | null = null;

  /**
   * Shift 连选（B 站晓兔的建议，和文件管理器一样：Shift 连选、⌘ / Ctrl 加选）：起点和 node 是同级时，
   * 选中两者之间的整段兄弟节点，起点不动，再按 Shift 点别处就换一段；起点没了或不是同级返回 false，照旧加选
   */
  private selectRange(node: MindNode): boolean {
    // 记下的起点已经不在选中里了（之后用方向键、点空白处换过选中）：从当前选中的节点算
    const kept = this.rangeAnchor !== null ? this.nodeById.get(this.rangeAnchor) : undefined;
    const anchor = kept && this.selected.has(kept) ? kept : this.primary;
    if (!anchor || anchor === node || !node.parent || anchor.parent !== node.parent) return false;
    // 自由主题不在兄弟的先后顺序里：Shift 点只把它加进选中，不连带中间的主主题
    if (this.isFloating(anchor) || this.isFloating(node)) return false;
    const sibs = visibleChildren(node.parent);
    const i = sibs.indexOf(anchor);
    const j = sibs.indexOf(node);
    if (i < 0 || j < 0) return false;
    this.rangeAnchor = anchor.id;
    this.selected.clear();
    for (const n of sibs.slice(Math.min(i, j), Math.max(i, j) + 1)) this.selected.add(n);
    this.primary = node;
    this.syncSelectionClasses();
    return true;
  }

  private setPrimary(node: MindNode): void {
    this.primary = node;
    this.positionNodebar();
  }

  /**
   * 「选中整个分支」（#91）：这个节点连同下面所有节点一起选中，折叠起来看不见的也选上（清颜色、清标记要能改到它们）。
   * 右键的是多选里的一个，就把选中的这几个分支都选上；主选中节点是右键的那个
   */
  selectBranch(node: MindNode): void {
    const roots = this.selected.size > 1 && this.selected.has(node) ? [...this.selected] : [node];
    this.selected.clear();
    for (const r of roots) walkMap(r, (n) => this.selected.add(n));
    this.setPrimary(node);
    this.syncSelectionClasses();
  }

  private selectAll(): void {
    if (!this.doc) return;
    this.selected.clear();
    walkMap(this.doc.root, (n) => {
      if (n.depth > 0 && this.nodeById.has(n.id)) this.selected.add(n);
    });
    this.primary = this.primary && this.selected.has(this.primary) ? this.primary : [...this.selected][0] ?? null;
    this.syncSelectionClasses();
  }

  private syncSelectionClasses(): void {
    const on = new Set([...this.selected].map((n) => n.id));
    for (const [id, el] of this.els) el.classList.toggle("is-selected", on.has(id));
    if (this.selected.size) {
      this.activeGroup = null;
      this.activeX = null;
    }
    if (this.selected.size && this.activeRel) this.activateRel(null);
    this.syncRangeHandles();
    this.positionNodebar();
    this.opts.onSelectionChange?.(this.primary, [...this.selected]);
  }

  getPrimary(): MindNode | null {
    return this.primary;
  }

  getEditingNode(): MindNode | null {
    return this.editing;
  }

  /** 正在编辑的新节点：还没提交，笔记里没有它 */
  getEditingNewNode(): MindNode | null {
    return this.editingIsNew ? this.editing : null;
  }

  private navigate(node: MindNode, key: string): void {
    if (!this.layout) return;
    let p = this.layout.placed.get(node.id);
    if (!p) return;
    /** 正从一张框图里走出去：node 换成这张图的根，它的子节点都在框里，不再进去 */
    let leaving = false;
    if (p.panel) {
      const root = this.nodeById.get(p.panel.root);
      const atRoot = root === node;
      const whole = root === (this.focusRoot ?? this.doc?.root);
      // 框图的根朝父节点的反方向走、往下走是进到里面
      const into = atRoot && visibleChildren(node).length > 0 && (key === "ArrowDown" || (key === "ArrowRight" ? whole || (p.side !== "left" && p.side !== "down" && p.side !== "up") : key === "ArrowLeft" && p.side === "left"));
      const next = into ? panelStep(this.layout.placed, node, "ArrowDown") : atRoot ? null : panelStep(this.layout.placed, node, key);
      if (next) return this.select(next);
      const rp = root && this.layout.placed.get(root.id);
      if (!root || !rp || whole) return;
      node = root;
      p = rp;
      leaving = true;
    }
    const kidsOf = (n: MindNode) => (leaving && n === node ? [] : visibleChildren(n));
    // 混合结构：node 的子节点按 own 排，node 自己在兄弟里按 structure（它父节点的子节点那一层）排
    const own = this.kidsStructure(node);
    const structure = node.parent && node !== (this.focusRoot ?? this.doc?.root) ? this.kidsStructure(node.parent) : own;
    const isSideRoot =
      !!node.parent &&
      !this.isFloating(node) &&
      !isSummaryTopic(node) &&
      this.supportsSideBranches(node.parent) &&
      (p.side === "up" || p.side === "down");
    // 概要主题往回走到它括住的第一个兄弟；被括住的节点没有子节点时，往子节点方向走就到概要主题
    const back = (n: MindNode) => {
      if (isSummaryTopic(n)) this.select(n.topicOf!);
      else if (n.parent && !this.isFloating(n)) this.select(n.parent);
    };
    const forward = (kids: MindNode[]) => {
      if (kids.length) this.select(kids[Math.floor((kids.length - 1) / 2)]);
      else {
        const topic = this.summaryOf(node)?.summary?.topic;
        if (topic && this.layout?.placed.has(topic.id)) this.select(topic);
      }
    };
    // 时间轴、鱼骨图：node 是主轴的根（中心主题或设了这个结构的分支），或者是它的主主题
    const root = this.isStructureRoot(node);
    if (root && isTimeline(own) && this.navigateTimeline(node, p, key, forward, node, own)) return;
    if (root && isFishbone(own) && this.navigateFishbone(node, p, key, forward, node, own)) return;
    const parent = node.parent;
    if (parent && this.isStructureRoot(parent) && !this.isFloating(node)) {
      if (isTimeline(structure) && this.navigateTimeline(node, p, key, forward, parent, structure)) return;
      if (isFishbone(structure) && this.navigateFishbone(node, p, key, forward, parent, structure)) return;
    }
    // 上下分支节点自身设了水平逻辑图（logic-left / logic-right）：
    // kidsStructure 对两者都返回 logic-right，与父级相同，需单独处理四种组合的方向键
    if (isSideRoot && root && own === "logic-right") {
      const backKey = p.side === "up" ? "ArrowDown" : "ArrowUp";
      const sideKey = p.side === "up" ? "ArrowUp" : "ArrowDown";
      const horizLeft = p.toggle === "left" || ownLayout(node) === "logic-left" || ownLayout(node) === "brace-left";
      const horizInto = horizLeft ? "ArrowLeft" : "ArrowRight";
      if (key === backKey) {
        back(node);
        return;
      }
      const placedKids = kidsOf(node).filter((c) => !this.isFloating(c) && this.layout!.placed.has(c.id));
      if (key === sideKey) {
        const sameSideKids = placedKids.filter((c) => this.layout!.placed.get(c.id)?.side === p.side);
        forward(sameSideKids);
        return;
      }
      if (key === horizInto) {
        const mainKids = placedKids.filter((c) => {
          const s = this.layout!.placed.get(c.id)?.side;
          return s === "left" || s === "right";
        });
        if (mainKids.length) {
          forward(mainKids);
          return;
        }
      }
      const sibs = visibleChildren(node.parent!)
        .map((c) => this.layout!.placed.get(c.id))
        .filter((q): q is Placed => !!q && q.side === p.side && !this.isFloating(q.node))
        .sort((a, b) => a.x - b.x);
      const idx = sibs.indexOf(p);
      const next = sibs[idx + (key === "ArrowLeft" ? -1 : 1)];
      if (next) this.select(next.node);
      else this.selectNearest(p, key === "ArrowLeft" ? "left" : "right", leaving);
      return;
    }
    // 设了自己结构的分支根：朝它子节点长的方向进到子节点，其余按它在父节点那一层的结构走（回父节点、找兄弟）
    // （时间轴、鱼骨图沿主轴进到主主题，上面已经处理过了）
    // 左右分布的自由主题两边都有子节点，在下面按左右分别进
    const layerStructure = isSideRoot ? (p.side === "up" ? "org-up" : "org-down") : structure;
    if (root && own !== layerStructure && own !== "mindmap" && own !== "panels" && !isTimeline(own) && !isFishbone(own)) {
      const into =
        own === "org-down"
          ? "ArrowDown"
          : own === "org-up"
            ? "ArrowUp"
            : (own === "logic-right" || isTable(own)) && (p.toggle === "left" || this.layout.placed.get(kidsOf(node)[0]?.id ?? "")?.side === "left")
              ? "ArrowLeft"
              : "ArrowRight";
      // 标题在顶部的表格：下级就在根格子底下，往下也能进去
      if (key === into || (own === "table-top" && key === "ArrowDown" && kidsOf(node).length)) {
        const kids = kidsOf(node);
        if (kids.length && (own === "tree-right" || isTable(own))) this.select(kids[0]);
        else if (own === "logic-right" && this.supportsSideBranches(node)) {
          const mainKids = kids.filter((c) => {
            const s = this.layout!.placed.get(c.id)?.side;
            return s === "left" || s === "right";
          });
          forward(mainKids.length ? mainKids : kids);
        } else forward(kids);
        return;
      }
    }
    // 表格的格子：左右是父子（进到最上面那个子格子），上下找紧挨着的那一格（可能是别的分组里的，也可能是延伸过来的浅层格子）。
    // 表格分支的根格子只管进到子格子（上面处理过），回父节点、找兄弟按它父节点那一层的结构走
    if (p.cell && (p.cell !== node.id || own === structure)) {
      const toward = p.side === "left" ? "ArrowLeft" : "ArrowRight";
      if (key === toward) {
        const kids = kidsOf(node);
        if (kids.length) this.select(kids[0]);
        else forward(kids);
      } else if (key === "ArrowLeft" || key === "ArrowRight") back(node);
      else {
        const x = p.side === "left" ? p.x + p.w - 2 : p.x + 2;
        const y = key === "ArrowUp" ? p.y - 2 : p.y + p.h + 2;
        for (const q of this.layout.placed.values()) {
          if (q.cell !== p.cell || q === p || x < q.x || x > q.x + q.w || y < q.y || y > q.y + q.h) continue;
          this.select(q.node);
          break;
        }
      }
      return;
    }
    // 上下分支根节点：↑/↓ 在分支方向与返回父节点间切换，←/→ 在同侧兄弟间切换
    if (isSideRoot) {
      if (p.side === "up") {
        if (key === "ArrowDown") {
          back(node);
          return;
        }
        if (key === "ArrowUp") {
          forward(kidsOf(node));
          return;
        }
      } else {
        if (key === "ArrowUp") {
          back(node);
          return;
        }
        if (key === "ArrowDown") {
          forward(kidsOf(node));
          return;
        }
      }
      if (key === "ArrowLeft" || key === "ArrowRight") {
        const sibs = visibleChildren(node.parent!)
          .map((c) => this.layout!.placed.get(c.id))
          .filter((q): q is Placed => !!q && q.side === p.side && !this.isFloating(q.node))
          .sort((a, b) => a.x - b.x);
        const idx = sibs.indexOf(p);
        const next = sibs[idx + (key === "ArrowLeft" ? -1 : 1)];
        if (next) this.select(next.node);
        else this.selectNearest(p, key === "ArrowLeft" ? "left" : "right", leaving);
        return;
      }
    }
    if (structure === "org-down" || structure === "org-up") {
      // 向下（向上）结构：上下是父子，左右在兄弟间找最近的
      const down = structure === "org-down";
      if (key === (down ? "ArrowDown" : "ArrowUp")) {
        forward(kidsOf(node));
        return;
      }
      if (key === (down ? "ArrowUp" : "ArrowDown")) {
        back(node);
        return;
      }
      this.selectNearest(p, key === "ArrowLeft" ? "left" : "right", leaving);
      return;
    }
    // 鱼骨图的分支里面是树形图（二级主题往下缩进挂三级），按树形图走
    if (structure === "tree-right" || isTimelineH(structure) || isFishbone(structure)) {
      if (key === "ArrowRight") {
        const kids = kidsOf(node);
        if (kids.length) this.select(kids[0]);
        else forward(kids);
        return;
      }
      if (key === "ArrowLeft") {
        back(node);
        return;
      }
      this.selectNearest(p, key === "ArrowUp" ? "up" : "down", leaving);
      return;
    }
    const dir = this.isFloating(node) && p.toggle ? p.toggle : p.side;
    const towardChildren = (key === "ArrowRight" && dir === "right") || (key === "ArrowLeft" && dir === "left");
    const sideAll = this.supportsSideBranches(node) ? kidsOf(node).filter((c) => !this.isFloating(c) && this.layout!.placed.has(c.id)) : [];
    const sideUps = sideAll.filter((c) => this.layout!.placed.get(c.id)?.side === "up");
    const sideDowns = sideAll.filter((c) => this.layout!.placed.get(c.id)?.side === "down");
    if (sideUps.length || sideDowns.length) {
      if (key === "ArrowUp" && sideUps.length) {
        forward(sideUps);
        return;
      }
      if (key === "ArrowDown" && sideDowns.length) {
        forward(sideDowns);
        return;
      }
      if (towardChildren && node.depth !== 0 && !this.isMapRoot(node)) {
        forward(sideAll.filter((c) => c.side !== "up" && c.side !== "down"));
        return;
      }
    }
    if (key === "ArrowLeft" || key === "ArrowRight") {
      if (node.depth === 0 || this.isMapRoot(node)) {
        const kids = kidsOf(node).filter((c) => !this.isFloating(c) && this.layout!.placed.get(c.id)?.side === (key === "ArrowRight" ? "right" : "left"));
        if (kids.length) this.select(kids[Math.floor((kids.length - 1) / 2)]);
        return;
      }
      // 自由主题没有连到中心主题，往回走不到中心主题
      if (towardChildren) forward(kidsOf(node));
      else back(node);
      return;
    }
    this.selectVertical(node, p, key === "ArrowUp" ? -1 : 1, leaving);
  }

  /**
   * 时间轴：中心主题和主主题沿主轴走（横向 ←→、纵向 ↑↓），朝分支长的方向进到分支里；
   * 分支里面照它自己的结构走（横向的分支是树形图，纵向的是逻辑图），交给 navigate 的通用逻辑。返回是否处理了
   */
  /** base：这条主轴的根（中心主题，或设了时间轴结构的分支）；structure：它的结构 */
  private navigateTimeline(node: MindNode, p: Placed, key: string, forward: (kids: MindNode[]) => void, base: MindNode, structure: Structure): boolean {
    if (!this.layout) return false;
    const horiz = isTimelineH(structure);
    const mains = visibleChildren(base).filter((c) => !this.isFloating(c) && this.layout!.placed.has(c.id));
    const along = horiz ? (key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0) : key === "ArrowUp" ? -1 : key === "ArrowDown" ? 1 : 0;
    if (node === base) {
      if (along > 0 && mains.length) {
        this.select(mains[0]);
        return true;
      }
      // 分支自己的时间轴：别的方向键交给它在父节点那一层的走法（回父节点、找兄弟）
      return base === (this.focusRoot ?? this.doc?.root);
    }
    const i = mains.indexOf(node);
    if (i < 0) return false;
    if (along) {
      const next = i + along < 0 ? base : mains[i + along];
      if (next) this.select(next);
      return true;
    }
    // 左右两侧都有分支的：← → 各进各的那边，和左右分布的中心主题一样走
    if (structure === "timeline-v-both") return false;
    // 朝分支长的方向：进到子节点（横向朝上的分支，离主轴最近的是最后一个）
    const toward =
      (key === "ArrowDown" && p.side === "down") || (key === "ArrowUp" && p.side === "up") || (key === "ArrowRight" && p.side === "right") || (key === "ArrowLeft" && p.side === "left");
    if (toward) {
      const kids = visibleChildren(node);
      if (horiz && kids.length) this.select(p.side === "up" ? kids[kids.length - 1] : kids[0]);
      else forward(kids);
    }
    return true;
  }

  /**
   * 鱼骨图：鱼头和主主题沿主骨走（← → 往鱼尾 / 鱼头），从主主题朝分支那边（主骨上方的往下、下方的往上）进到分支里；
   * 分支里面交给 navigate 按树形图走。返回是否处理了
   */
  private navigateFishbone(node: MindNode, p: Placed, key: string, forward: (kids: MindNode[]) => void, base: MindNode, structure: Structure): boolean {
    if (!this.layout) return false;
    const mains = visibleChildren(base).filter((c) => !this.isFloating(c) && this.layout!.placed.has(c.id));
    const towardTail = structure === "fishbone-right" ? "ArrowLeft" : "ArrowRight";
    const towardHead = towardTail === "ArrowLeft" ? "ArrowRight" : "ArrowLeft";
    const along = key === towardTail ? 1 : key === towardHead ? -1 : 0;
    if (node === base) {
      if (along > 0 && mains.length) {
        this.select(mains[0]);
        return true;
      }
      return base === (this.focusRoot ?? this.doc?.root);
    }
    const i = mains.indexOf(node);
    if (i < 0) return false;
    if (along) {
      const next = i + along < 0 ? base : mains[i + along];
      if (next) this.select(next);
      return true;
    }
    // 主骨上方的主主题，分支在它下面（离主题最近的是第一个）；下方的分支在它上面（最近的是最后一个）
    const kids = visibleChildren(node);
    if (key === "ArrowDown" && p.side === "up") {
      if (kids.length) this.select(kids[0]);
      else forward(kids);
    } else if (key === "ArrowUp" && p.side === "down") {
      if (kids.length) this.select(kids[kids.length - 1]);
      else forward(kids);
    }
    return true;
  }

  /**
   * 横向结构里的上下键：先在同一父节点、同一侧的兄弟里按屏幕顺序走；走到头再去相邻分支找
   * 同一层、最近的节点。对齐按节点贴着父节点的那条边算，不用中心点 —— 兄弟左对齐，
   * 文字长短不一时中心点会偏得很远，以前就因此从 2-2 跳去了别的分支。
   */
  /** 按自由主题排着的节点（中心主题下带 float 的子节点，聚焦分支时没有） */
  private isFloating(node: MindNode): boolean {
    return !!this.layout?.floating?.has(node);
  }

  private selectVertical(node: MindNode, p: Placed, dir: -1 | 1, leaving = false): void {
    if (!this.layout || !node.parent) return;
    const placed = this.layout.placed;
    // 概要主题没有兄弟，直接找上下最近的
    const sibs = (isSummaryTopic(node) ? [] : visibleChildren(node.parent))
      .map((c) => placed.get(c.id))
      .filter((q): q is Placed => !!q && q.side === p.side && this.isFloating(q.node) === this.isFloating(node))
      .sort((a, b) => a.y - b.y);
    const next = sibs[sibs.indexOf(p) + dir];
    if (next) {
      this.select(next.node);
      return;
    }
    const edge = (q: Placed) => (q.side === "left" ? q.x + q.w : q.x);
    const cy = p.y + p.h / 2;
    let best: Placed | null = null;
    let bestScore = Infinity;
    for (const q of placed.values()) {
      if (q === p || q.side !== p.side || (leaving && q.panel?.root === node.id)) continue;
      const qy = q.y + q.h / 2;
      if (dir < 0 ? qy >= cy - 1 : qy <= cy + 1) continue;
      // 同层优先：层级不同的加一大截惩罚；其次纵向最近，再次贴边对齐
      const score = Math.abs(q.node.depth - node.depth) * 10000 + Math.abs(qy - cy) + Math.abs(edge(q) - edge(p)) * 0.5;
      if (score < bestScore) {
        bestScore = score;
        best = q;
      }
    }
    if (best) this.select(best.node);
  }

  /** 朝某个方向找最近的节点（主轴距离为主，侧向偏移加权）。leaving：p 是框图的根，正往外走，不算框里的 */
  private selectNearest(p: Placed, dir: "up" | "down" | "left" | "right", leaving = false): void {
    if (!this.layout) return;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    let best: Placed | null = null;
    let bestScore = Infinity;
    for (const q of this.layout.placed.values()) {
      if (q === p || (leaving && q.panel?.root === p.node.id)) continue;
      const qx = q.x + q.w / 2;
      const qy = q.y + q.h / 2;
      const ahead = dir === "up" ? qy < cy - 1 : dir === "down" ? qy > cy + 1 : dir === "left" ? qx < cx - 1 : qx > cx + 1;
      if (!ahead) continue;
      const main = dir === "up" || dir === "down" ? Math.abs(qy - cy) : Math.abs(qx - cx);
      const cross = dir === "up" || dir === "down" ? Math.abs(qx - cx) : Math.abs(qy - cy);
      const score = main + cross * 2;
      if (score < bestScore) {
        bestScore = score;
        best = q;
      }
    }
    if (best) this.select(best.node);
  }

  // ---------- 框选 ----------

  /** additive：在已有选中上追加（Shift 拖动）；否则从空选开始，点一下空白处等于取消选中 */
  private startMarquee(ev: PointerEvent, additive = true): void {
    if (!additive) this.select(null, "replace");
    const box = createDiv();
    box.className = "mm-marquee";
    box.setCssStyles({ display: "none" });
    this.el.append(box);
    const pt = { clientX: ev.clientX, clientY: ev.clientY };
    this.marquee = {
      startWorld: this.toWorld(ev.clientX, ev.clientY),
      down: pt,
      at: { ...pt },
      el: box,
      base: new Set(this.selected),
      basePrimary: this.primary,
    };
    this.positionNodebar();
  }

  private updateMarquee(pt: { clientX: number; clientY: number }, fromViewChange = false): void {
    const m = this.marquee;
    if (!m) return;
    if (!fromViewChange) m.at = { clientX: pt.clientX, clientY: pt.clientY };
    const host = this.el.getBoundingClientRect();
    const geom = computeMarqueeGeometry(
      m.startWorld,
      m.down,
      pt,
      {
        left: host.left,
        top: host.top,
        width: this.el.clientWidth || host.width,
        height: this.el.clientHeight || host.height,
      },
      { tx: this.tx, ty: this.ty, k: this.k },
      !!m.moved,
    );
    if (!geom.active) return;
    m.moved = true;
    m.el.setCssStyles({
      display: "",
      left: `${geom.box.left}px`,
      top: `${geom.box.top}px`,
      width: `${geom.box.width}px`,
      height: `${geom.box.height}px`,
    });
    this.selected = new Set(m.base);
    if (this.layout) {
      for (const p of this.layout.placed.values()) {
        if (p.node.depth > 0 && intersectsWorldBox(p.x, p.y, p.w, p.h, geom.world)) {
          this.selected.add(p.node);
        }
      }
    }
    const hit = new Set([...this.selected].map((n) => n.id));
    // 画面上节点很多时不要选中的淡入：一下框中几百个，浏览器每一帧都在算几百个过渡，越框越卡
    const dense = this.els.size >= DENSE_NODES;
    for (const [id, el] of this.els) {
      const on = hit.has(id);
      if (el.classList.contains("is-selected") === on) continue;
      if (dense) el.classList.add("is-batch-sel");
      el.classList.toggle("is-selected", on);
    }
  }

  private pickMarqueePrimary(): MindNode | null {
    const selected = [...this.selected];
    const placed = this.layout?.placed;
    const cw = this.el.clientWidth;
    const ch = this.el.clientHeight;
    const isVisible = placed
      ? (id: string) => {
          const p = placed.get(id);
          if (!p) return false;
          const x = this.tx + p.x * this.k;
          const y = this.ty + p.y * this.k;
          return x + p.w * this.k > 0 && x < cw && y + p.h * this.k > 0 && y < ch;
        }
      : undefined;
    const id = pickPrimaryId(
      selected.map((n) => n.id),
      this.els,
      isVisible,
    );
    if (id === null) return null;
    return this.nodeById.get(id) ?? selected.find((n) => n.id === id) ?? null;
  }

  private cancelMarquee(): void {
    this.endMarquee(true);
  }

  private endMarquee(restoreBase = false): void {
    const m = this.marquee;
    if (!m) return;
    this.stopAutoScroll();
    m.el.remove();
    this.marquee = null;
    if (restoreBase) {
      this.selected = new Set(m.base);
      this.primary =
        m.basePrimary && this.selected.has(m.basePrimary) && this.els.has(m.basePrimary.id)
          ? m.basePrimary
          : this.pickMarqueePrimary();
    } else {
      this.primary = this.pickMarqueePrimary();
    }
    this.syncSelectionClasses();
    const still = [...this.els.values()].filter((el) => el.classList.contains("is-batch-sel"));
    if (still.length) window.setTimeout(() => still.forEach((el) => el.classList.remove("is-batch-sel")), 200);
  }

  // ---------- 拖拽 ----------

  private startDrag(node: MindNode, ev: PointerEvent, press = this.toWorld(ev.clientX, ev.clientY)): void {
    this.noteHover.cancelOpen();
    this.touchDrag = false;
    const el = this.els.get(node.id);
    if (!el || !this.doc) return;
    // 按住的是多选里的一个：整组一起拖（父子都选中时只拖外层的，子节点跟着走）
    const movers = (this.selected.has(node) && this.selected.size > 1 ? this.topLevelSelection() : [node]).filter((m) => !isSummaryTopic(m));
    if (!movers.length || isSummaryTopic(node)) return;
    if (!movers.includes(node)) movers.splice(0, movers.length, node);
    const subtree = new Set<MindNode>();
    for (const m of movers) walkMap(m, (n) => subtree.add(n));
    // 拖的全是自由主题：不用影子，整个分支跟着鼠标走，停在哪就放在哪（#64）
    const floating = this.canFloat() && movers.every((m) => m.float && this.isFloating(m));
    const live: LiveDrag | null = floating ? { press, start: new Map(movers.map((m) => [m, { ...m.float! }])), d: { x: 0, y: 0 }, drawn: { x: 0, y: 0 }, parts: [] } : null;
    const ghost = live ? null : (el.cloneNode(true) as HTMLElement);
    if (ghost) {
      ghost.classList.add("mm-ghost");
      ghost.classList.remove("is-selected");
      ghost.querySelector(".mm-toggle")?.remove();
      if (movers.length > 1) ghost.createSpan({ cls: "mm-ghost-count", text: String(movers.length) });
      this.el.append(ghost);
    }
    const indicator = createDiv();
    indicator.className = "mm-drop-indicator";
    this.overlay.append(indicator);
    const link = live ? createSvg("path") : null;
    if (link) {
      link.setAttribute("class", "mm-drop-link");
      this.svg.append(link);
    }
    if (ghost) for (const n of subtree) this.els.get(n.id)?.classList.add("is-dragging");
    const edge = ghost && node.parent ? createSvg("path") : null;
    if (edge) {
      edge.setAttribute("class", "mm-edge mm-drag-edge");
      this.svg.append(edge);
    }
    const slot = ghost ? createDiv() : null;
    if (slot) {
      slot.className = "mm-drop-slot";
      this.overlay.append(slot);
    }
    const c0 = this.centerOf(node);
    const grab = c0 ? { x: press.x - c0.x, y: press.y - c0.y } : { x: 0, y: 0 };
    this.drag = { node, movers, ghost, live, subtree, target: null, indicator, link, edge, slot, grab, last: null, at: { clientX: ev.clientX, clientY: ev.clientY } };
    this.fadeDragOrigEdge();
    this.drawPanels();
    this.collectLive();
    this.el.classList.add("is-dragging-node");
    this.syncRangeHandles();
    this.positionNodebar();
    this.updateDrag(ev);
  }

  private updateDrag(ev: { clientX: number; clientY: number }): void {
    if (!this.drag) return;
    this.drag.at = { clientX: ev.clientX, clientY: ev.clientY };
    const w = this.toWorld(ev.clientX, ev.clientY);
    this.drag.last = w;
    const { ghost, live } = this.drag;
    if (live) this.moveLive(live, { x: Math.round(w.x - live.press.x), y: Math.round(w.y - live.press.y) });
    if (ghost) this.placeGhost(ghost, ev);
    const held = live && this.layout ? this.livePlaced(this.layout, this.drag.node) : undefined;
    const reach = nearReach(this.k);
    const target = this.findDropTarget(w.x, w.y, this.drag.subtree, held && ((...boxes) => boxes.some((b) => boxGap(held, b) <= reach)));
    this.drag.target = target;
    this.drawDropLink(target, held);
    // 正对着能挂上去的地方：拖着的东西变淡，看得见底下的节点和插入线
    this.el.classList.toggle("is-over-target", !!target);
    for (const el of this.els.values()) el.classList.remove("is-drop-target");
    for (const el of this.summaryLabels.values()) el.classList.remove("is-drop-target");
    for (const el of this.panelRects.values()) el.classList.remove("is-drop-target");
    const ind = this.drag.indicator;
    ind.setCssStyles({ display: "none", width: "" });
    this.drag.slot?.setCssStyles({ display: "none" });
    this.drag.edge?.setAttribute("d", "");
    if (!target || !this.layout) return;
    if (target.kind === "summary") {
      this.summaryLabels.get(target.parent.id)?.classList.add("is-drop-target");
      return;
    }
    // 自由主题：插到子节点之间也标出会挂到谁下面（空着的一侧没有插入线，只能看这个和预览线）
    if (target.kind === "node" || live) this.els.get(target.parent.id)?.classList.add("is-drop-target");
    const panel = this.layout.placed.get(target.parent.id)?.panel;
    if (panel) {
      // 框图里没有连线：插进去画插入线，放到末尾就把整个框（或那张卡片）标出来
      if (target.bar) {
        ind.classList.remove("is-vertical");
        ind.setCssStyles({ display: "block", left: `${target.bar.x}px`, top: `${target.bar.y - 2}px`, width: `${target.bar.w}px` });
      } else if (panel.frame) this.panelRects.get(target.parent.id)?.classList.add("is-drop-target");
      if (target.bar || panel.frame) return;
    }
    if (target.at) {
      ind.classList.add("is-vertical");
      ind.setCssStyles({ display: "block", left: `${target.at.x - 2}px`, top: `${target.at.y - 20}px` });
      return;
    }
    this.showSlot(target);
  }

  /** 候选父节点在排版里的那一列兄弟（去掉被拖的和自由主题），沿堆叠方向排好 */
  private slotKids(target: DropTarget): Placed[] {
    const canSide = this.supportsSideBranches(target.parent);
    const list = visibleChildren(target.parent)
      .filter((c) => !this.drag!.subtree.has(c) && !this.isFloating(c))
      .map((c) => this.layout!.placed.get(c.id)!)
      .filter((k) => !!k)
      .map(solidBox);
    if (target.side === "up" || target.side === "down") return list.filter((k) => k.side === target.side).sort((a, b) => a.x - b.x);
    if (target.side === "left" || target.side === "right") return list.filter((k) => k.side === target.side).sort((a, b) => a.y - b.y);
    return canSide ? list.filter((k) => k.side !== "up" && k.side !== "down") : list;
  }

  /** 画插入线（自由主题拖拽时）或占位块 + 候选父节点到它的预览线（普通拖拽） */
  private showSlot(target: DropTarget): void {
    const d = this.drag;
    const layout = this.layout;
    const parent = layout?.placed.get(target.parent.id);
    const p = layout?.placed.get(d?.node.id ?? "");
    if (!d || !layout || !parent || !p) return;
    const kids = this.slotKids(target);
    const pos =
      target.kind === "node"
        ? -1
        : target.slot !== undefined
          ? target.slot >= kids.length
            ? -1
            : target.slot
          : kids.findIndex((k) => target.parent.children.indexOf(k.node) >= target.index);
    const base = this.focusRoot ?? this.doc!.root;
    // 时间轴 / 鱼骨图的根：主主题之间连的是主轴（主骨）线段，不是树线，不画占位块和预览线（退回插入条）
    const rootStructure = this.isStructureRoot(target.parent) ? this.kidsStructure(target.parent) : null;
    // 表格里的格子挨在一起，也没有连线：同样只画插入条
    const axis = (!!rootStructure && (isTimeline(rootStructure) || isFishbone(rootStructure))) || this.inTable(target.parent) || !!parent.panel;
    // 子节点长的方向：有兄弟看兄弟，否则按父节点是什么推。
    // 横向时间轴 / 鱼骨图的主主题自己是 down / up，它的子节点却按树形图排：朝上的是 tree-up，鱼骨的是小骨；小骨的子节点是 tree
    const grand = target.parent.parent;
    const hang = grand && this.isStructureRoot(grand) ? this.kidsStructure(grand) : null;
    const leaf: Placed["side"] | null = hang && isFishbone(hang) ? "rib" : hang && isTimelineH(hang) ? (parent.side === "up" ? "tree-up" : parent.side === "down" ? "tree" : parent.side) : parent.side === "rib" ? "tree" : parent.side;
    // 结构根还没有子节点：按结构定方向（思维导图看拖到哪一侧，时间轴、鱼骨图本身不画）
    const left = target.parent !== base && (ownLayout(target.parent) === "logic-left" || ownLayout(target.parent) === "brace-left" || parent.side === "left");
    const empty = rootStructure === "logic-right" && left ? "left" : rootStructure ? childSide(rootStructure) : null;
    const side = kids[0]?.side ?? target.side ?? (this.isMapRoot(target.parent) ? null : rootStructure ? empty : leaf);
    const lo = this.layoutGaps;
    const isSideDir = (side === "up" || side === "down") && this.supportsSideBranches(target.parent);
    const baseGaps = isSideDir ? { gap: lo.gapSibling * 2, gapLevel: lo.gapLevel } : side ? slotGaps(side, target.parent === base, lo) : { gap: lo.gapSibling, gapLevel: lo.gapLevel };
    const pSpread = !kids.length && parent.spread && (side === "right" || side === "left") ? (side === "right" ? parent.spread.right : parent.spread.left) : 0;
    const gaps = pSpread ? { ...baseGaps, gapLevel: baseGaps.gapLevel + pSpread } : baseGaps;
    const slot = dropSlot({
      parent,
      kids,
      pos,
      side,
      held: p,
      box: (k) => this.dropBox(k),
      ...gaps,
      fish: fishGaps(lo),
    });
    // 有占位块就用占位块 + 预览线；鱼骨、向上这些画不出来的结构，普通拖拽退回插入线，自由主题拖拽一直用插入线
    const rect = d.ghost && !axis ? slot.rect : null;
    if (rect && d.slot && d.edge) {
      d.slot.setCssStyles({ display: "block", left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` });
      const theme = resolveTheme(this.opts.theme);
      const style = this.opts.edge?.shape ?? (target.parent === base ? theme.rootEdge : theme.edge);
      d.edge.setAttribute("d", dragEdgePath(parent, { ...p, ...rect }, style, (this.opts.edge?.sharp ?? theme.sharp) ? 0 : 8));
      // 线的颜色和粗细按新父分支、新层级来（落定后 render 也是这么算的）
      const branch = this.branchById.get(target.parent.id) ?? this.branchById.get(d.node.id);
      d.edge.style.stroke = branch !== undefined ? `var(--mm-branch-${branch})` : "";
      d.edge.dataset.depth = String(Math.min(target.parent.depth + 1 - base.depth, 3));
      return;
    }
    if (target.kind === "node" || !slot.bar) return;
    const ind = d.indicator;
    ind.classList.toggle("is-vertical", slot.bar.vertical);
    ind.setCssStyles({ display: "block", left: `${slot.bar.vertical ? slot.bar.x - 2 : slot.bar.x}px`, top: `${slot.bar.vertical ? slot.bar.y : slot.bar.y - 2}px` });
  }

  /** 挂上去之前先画出连线：有线就会挂上去，没有线就留在原地（叠在节点上时没有空隙可画，看节点的高亮） */
  private drawDropLink(target: DropTarget | null, held: Placed | undefined): void {
    const link = this.drag?.link;
    if (!link) return;
    const p = target && target.kind !== "summary" ? this.layout?.placed.get(target.parent.id) : undefined;
    const l = p && held ? dropLink(outerBox(p), held) : null;
    link.setAttribute("d", l ? `M ${round2(l.x1)} ${round2(l.y1)} L ${round2(l.x2)} ${round2(l.y2)}` : "");
  }

  /** 拖普通节点：原来那条连线跟着节点一起变淡（重画连线后也要变淡） */
  private fadeDragOrigEdge(): void {
    const id = this.drag?.edge ? this.drag.node.id : null;
    for (const p of this.edgePaths) p.classList.toggle("is-drag-faded", p.dataset.child === id && !p.dataset.brace);
  }

  /**
   * 影子的位置：按抓住的位置对准，节点始终在抓着它的鼠标底下（找不到排版时才放在鼠标右下方）
   */
  private placeGhost(ghost: HTMLElement, ev: { clientX: number; clientY: number }): void {
    if (!this.drag) return;
    const host = this.el.getBoundingClientRect();
    const p = this.layout?.placed.get(this.drag.node.id);
    const aligned = !!p;
    const { grab } = this.drag;
    const dx = p ? -(grab.x + p.w / 2) * this.k : 12;
    const dy = p ? -(grab.y + p.h / 2) * this.k : 12;
    ghost.classList.toggle("is-aligned", aligned);
    ghost.setCssStyles({ left: `${ev.clientX - host.left + dx}px`, top: `${ev.clientY - host.top + dy}px`, transform: `scale(${this.k})` });
  }

  /** 拖着的自由主题现在的位置（只用来排版，松手才写进 node.float） */
  private liveFloatAt(node: MindNode): { x: number; y: number } | undefined {
    const live = this.drag?.live;
    const s = live?.start.get(node);
    return live && s ? { x: s.x + live.d.x, y: s.y + live.d.y } : undefined;
  }

  /** 拖着的分支挪到 d。平时只平移这个分支的元素，大图也不卡；左右分布时过了中线，子节点换边，才重排这个分支 */
  private moveLive(live: LiveDrag, d: { x: number; y: number }): void {
    if (d.x === live.d.x && d.y === live.d.y) return;
    live.d = d;
    const flipped = this.layoutArgs?.[1].structure === "mindmap" && [...live.start.values()].some((s) => s.x + d.x < 0 !== s.x + live.drawn.x < 0);
    if (flipped && this.layout && this.layoutArgs) {
      this.layout = relayoutFloats(this.layout, [...live.start.keys()], ...this.layoutArgs);
      this.drawLayout();
      return;
    }
    const x = d.x - live.drawn.x;
    const y = d.y - live.drawn.y;
    for (const el of live.parts) shiftPart(el, x, y);
    // 框住几个自由主题的外框：按成员的新位置伸缩
    if (this.frameRects.size) this.moveFrames();
    if (this.relEls.size) this.drawRels();
  }

  /** 重画之前：新的排版已经按拖到的位置算好，去掉之前的平移 */
  private resetLive(): void {
    const live = this.drag?.live;
    if (!live) return;
    this.releaseLive(live);
    live.drawn = { ...live.d };
  }

  private releaseLive(live: LiveDrag): void {
    for (const el of live.parts) {
      shiftPart(el, 0, 0);
      el.classList.remove("is-carried");
    }
    live.parts = [];
  }

  /** 找出拖着的分支画在画布上的所有东西：节点、连线、外框、概要、标注、备注、范围手柄（关联线另外按两头的位置重画） */
  private collectLive(): void {
    const live = this.drag?.live;
    if (!live) return;
    this.releaseLive(live);
    const ids = new Set([...this.drag!.subtree].map((n) => n.id));
    for (const map of [this.els, this.noteEls, this.calloutEls, this.boxTitles, this.summaryLabels, this.xsumLabels]) {
      for (const id of ids) {
        const el = map.get(id);
        if (el) live.parts.push(el);
      }
    }
    for (const list of [this.edgePaths, [...this.panelRects.values()], this.boxRects, this.summaryPaths, this.summaryHits, this.xsumPaths, this.xsumHits, this.xsumGuides, this.calloutTails, this.noteLinks]) {
      for (const el of list) if (ids.has(this.partOwner.get(el) ?? "")) live.parts.push(el);
    }
    for (const el of this.rangeHandles) if (ids.has(this.rangeHandleInfo.get(el)?.start.id ?? "")) live.parts.push(el);
    for (const el of this.xsumHandles) if (ids.has(this.xsumHandleInfo.get(el)?.start.id ?? "")) live.parts.push(el);
    for (const el of live.parts) el.classList.add("is-carried");
  }

  /** 节点现在画在哪：拖着的分支要加上平移 */
  private livePlaced(layout: LayoutResult, node: MindNode): Placed | undefined {
    const p = layout.placed.get(node.id);
    const live = this.drag?.live;
    if (!p || !live || !this.drag!.subtree.has(node)) return p;
    return { ...p, x: p.x + live.d.x - live.drawn.x, y: p.y + live.d.y - live.drawn.y };
  }

  /** 拖完了（this.drag 已经清掉）：回到拖之前的样子，要挪到新位置的由后面的 render 来画 */
  private endLive(live: LiveDrag): void {
    this.releaseLive(live);
    if (this.layout && this.layoutArgs && (live.drawn.x || live.drawn.y)) {
      this.layout = relayoutFloats(this.layout, [...live.start.keys()], ...this.layoutArgs);
      this.drawLayout();
    } else if (this.relEls.size && this.layout) this.drawRels();
  }

  /**
   * 拖拽落点，按优先级：
   *   1. 正落在某个节点的方框里 → 成为它的子节点（不再往里缩，下划线主题的细节点也好对准）
   *   2. 某个节点「屁股后面」的空白 → 成为它的最后一个子节点
   *   3. 左右分布结构里中心主题两侧的主主题列
   *   4. 相邻两个兄弟之间的那条窄带 → 插到它们之间
   * 第 4 步只看相邻两个兄弟本身的方框围出来的带子，多个命中取最窄的。以前用整列子节点的外接矩形，
   * 列里有一个很宽的节点、某个兄弟的分支又很高时，这个矩形会罩住大片深层节点，祖先先被查到，
   * 落点就被截走了 —— 子节点一多就「选不中」。
   *
   * 拖自由主题时传 near：第 2～4 步还要离要挂的节点（或要插在旁边的兄弟）足够近，不然就放在原地。
   */
  private findDropTarget(wx: number, wy: number, exclude: Set<MindNode>, near: (...boxes: Bounds[]) => boolean = () => true): DropTarget | null {
    if (!this.layout) return null;
    const placed = [...this.layout.placed.values()].filter((p) => !exclude.has(p.node));
    // 概要文字上：挂到这个概要后面（还没有概要主题的先变成概要主题）。被括住的节点拖到自己的概要上不算
    for (const s of this.layout.summaries) {
      const b = s.label;
      if (!b || s.topic || !s.start.summary || exclude.has(s.start) || s.members.some((m) => exclude.has(m))) continue;
      if (wx >= b.x - 4 && wx <= b.x + b.w + 4 && wy >= b.y - 4 && wy <= b.y + b.h + 4) return { parent: s.start, index: 0, kind: "summary" };
    }
    let hit: Placed | null = null;
    for (const p of placed) {
      if (wx >= p.x && wx <= p.x + p.w && wy >= p.y && wy <= p.y + p.h && (!hit || p.w * p.h < hit.w * hit.h)) hit = p;
    }
    // 框图里面（压在框图外面的东西上、单独一张卡片的根上时照下面的来）
    if (!hit || (hit.panel && (hit.panel.frame || hit.panel.col !== undefined))) {
      const inner = panelDrop(this.layout.placed, this.layout.notes, wx, wy, exclude);
      if (inner) return inner;
    }
    if (hit) {
      // 压在节点上：靠父节点那半边的两头是前 / 后一个兄弟，其余是末尾子节点。根、概要主题、自由主题、设了自己结构的分支只能当父节点
      // 鱼骨图的大骨沿主骨重排（拖到主骨上），压在它上面只能挂成小骨；小骨靠斜骨的那半边算「靠父节点」（toggle: left 是斜骨在右边）
      const mainBone = !!hit.node.parent && this.isStructureRoot(hit.node.parent) && isFishbone(this.kidsStructure(hit.node.parent));
      const root = hit.node === (this.focusRoot ?? this.doc?.root) || isSummaryTopic(hit.node) || this.isFloating(hit.node) || this.isStructureRoot(hit.node) || mainBone;
      const rawSideZone = this.supportsSideBranches(hit.node) ? sideBranchZone(hit, wx, wy, root) : null;
      const sideZone = rawSideZone && this.forbiddenSideBranch(hit.node) !== rawSideZone ? rawSideZone : null;
      if (sideZone) return { parent: hit.node, index: hit.node.children.length, kind: "node", side: sideZone };
      const zone = root ? "child" : nodeZone(hit.side === "rib" ? { ...hit, side: hit.toggle === "left" ? "left" : "right" } : hit, wx, wy);
      // 表格里占一整行的标题：它的下边挨着的是自己的第一个子格子，不是后一个标题
      const under = zone === "after" && hit.cellInfo?.band ? visibleChildren(hit.node).filter((c) => !exclude.has(c)) : [];
      if (under.length) return { parent: hit.node, index: hit.node.children.indexOf(under[0]), kind: "gap" };
      const sibling = zone === "child" ? null : this.siblingDrop(hit, zone, exclude);
      // 时间轴（左右两侧）的主主题：压在左半边挂到左边，右半边挂到右边
      const half = this.isBothMain(hit.node) ? ({ side: wx < hit.x + hit.w / 2 ? "left" : "right" } as const) : {};
      return sibling ?? { parent: hit.node, index: hit.node.children.length, kind: "node", ...half };
    }
    // 鱼骨图的主骨上：先于「节点屁股后面」判断，二级主题下面挂子节点的那块空白一直延伸到主骨边上。
    // 混合结构里每个设成鱼骨图的分支都有自己的主骨
    const fishRoots = placed.filter((p) => this.isStructureRoot(p.node) && isFishbone(this.kidsStructure(p.node)));
    for (const fr of fishRoots) {
      const t = this.fishboneDropTarget(fr.node, wx, wy, exclude, this.kidsStructure(fr.node), near);
      if (t) return t;
    }
    const behind = this.behindTarget(placed, wx, wy, near);
    if (behind) return behind;

    const base = this.focusRoot ?? this.doc?.root;
    // 自由主题也是中心主题的子节点，但不在排好的那一列里：算进来的话，范围会一直撑到它那里，离多远都会挂上
    const kidsOf = (p: Placed) =>
      visibleChildren(p.node)
        .filter((c) => !exclude.has(c) && !this.isFloating(c))
        .map((c) => this.layout!.placed.get(c.id))
        .filter((k): k is Placed => !!k)
        .map(solidBox);
    // 左右分布的根（中心主题，或设成左右分布的自由主题）：子节点分左右两列
    const mapRoots = placed.filter((p) => this.isMapRoot(p.node));
    for (const rp of mapRoots) {
      const kids = kidsOf(rp);
      const side = wx < rp.x + rp.w / 2 ? "left" : "right";
      const col = kids.filter((k) => k.side === side);
      // 时间轴（左右两侧）的主主题上下挨得近，范围收小一点，免得伸到邻居的分支里
      const main = this.isBothMain(rp.node);
      const pad = main ? DEFAULT_LAYOUT.gapSibling : DEFAULT_LAYOUT.gapMain;
      const inCol =
        col.length &&
        wx >= Math.min(...col.map((k) => k.x)) - 12 &&
        wx <= Math.max(...col.map((k) => k.x + k.w)) + 12 &&
        wy >= Math.min(...col.map((k) => k.y)) - pad &&
        wy <= Math.max(...col.map((k) => this.dropBox(k).y + this.dropBox(k).h)) + pad;
      const nearRoot = !col.length && Math.abs(wy - (rp.y + rp.h / 2)) < (main ? rp.h / 2 + pad : 80) && (main ? (side === "left" ? rp.x - wx : wx - rp.x - rp.w) < 160 : true) && (side === "left" ? wx < rp.x : wx > rp.x + rp.w);
      if (inCol || nearRoot) {
        const t = this.sideDropTarget(rp, kids, wx, wy);
        const slot = t.slot ?? 0;
        const list = [...col].sort((a, b) => a.y - b.y);
        const beside = list.length ? list.slice(Math.max(0, slot - 1), slot + 1).map((k) => this.dropBox(k)) : [rp];
        return near(...beside) ? t : null;
      }
    }

    let best: { t: DropTarget; size: number } | null = null;
    for (const p of placed) {
      // 中心主题下的主主题：思维导图在上面按左右两列找过了，鱼骨图按主骨找过了
      // 框图里面也找过了
      if (mapRoots.includes(p) || fishRoots.includes(p) || p.panel) continue;
      const allKids = kidsOf(p);
      if (!allKids.length) continue;
      const canSide = this.supportsSideBranches(p.node);
      const forbid = canSide ? this.forbiddenSideBranch(p.node) : null;
      const groups: { list: Placed[]; side?: NodeSide; across: boolean }[] = canSide
        ? [
            ...(forbid === "up" ? [] : [{ list: allKids.filter((k) => k.side === "up"), side: "up" as NodeSide, across: true }]),
            ...(forbid === "down" ? [] : [{ list: allKids.filter((k) => k.side === "down"), side: "down" as NodeSide, across: true }]),
            { list: allKids.filter((k) => k.side !== "up" && k.side !== "down"), across: false },
          ].filter((g) => g.list.length > 0)
        : [{ list: allKids, across: allKids[0].side === "down" || allKids[0].side === "up" }];
      for (const { list: kids, side: groupSide, across } of groups) {
        // 沿堆叠方向排好：纵向排的按 y，横向排的（组织结构图、上下分支）按 x
        kids.sort((a, b) => (across ? a.x - b.x : a.y - b.y));
        const edgeGap = p.node === base ? DEFAULT_LAYOUT.gapMain : 24;
        for (let i = 0; i <= kids.length; i++) {
          const a = kids[i - 1];
          const b = kids[i];
          // 展开的备注算进节点的范围：备注框上和备注框下面那一段都算这两个兄弟之间（B 站晓兔）
          const two = [a, b].filter((k): k is Placed => !!k).map((k) => this.dropBox(k));
          let inBand: boolean;
          let size: number;
          if (!across) {
            const top = a ? a.y + a.h : b.y - edgeGap;
            const bottom = b ? b.y : this.dropBox(a).y + this.dropBox(a).h + edgeGap;
            const left = Math.min(...two.map((k) => k.x)) - 12;
            const right = Math.max(...two.map((k) => k.x + k.w)) + 12;
            inBand = wy >= top && wy <= bottom && wx >= left && wx <= right;
            size = bottom - top;
          } else {
            const left = a ? a.x + a.w : b.x - edgeGap;
            const right = b ? b.x : this.dropBox(a).x + this.dropBox(a).w + edgeGap;
            const top = Math.min(...two.map((k) => k.y)) - 12;
            const bottom = Math.max(...two.map((k) => k.y + k.h)) + 12;
            inBand = wx >= left && wx <= right && wy >= top && wy <= bottom;
            size = right - left;
          }
          if (!inBand || (best && size >= best.size) || !near(...two)) continue;
          const index = b ? p.node.children.indexOf(b.node) : p.node.children.indexOf(a.node) + 1;
          best = { t: { parent: p.node, index, kind: "gap", ...(groupSide ? { side: groupSide } : {}) }, size };
        }
      }
    }
    if (best) return best.t;
    if (!this.drag?.live) {
      let sideHit: { t: DropTarget; d: number } | null = null;
      for (const p of placed) {
        if (!this.supportsSideBranches(p.node) || p.panel) continue;
        if (wx < p.x + p.w * 0.25 || wx > p.x + p.w * 0.75) continue;
        const forbid = this.forbiddenSideBranch(p.node);
        const kids = kidsOf(p);
        const dUp = p.y - wy;
        if (forbid !== "up" && dUp > 0 && dUp <= 20) {
          const ups = kids.filter((k) => k.side === "up");
          const kidEdge = ups.length ? Math.min(...ups.map((k) => p.y - (k.y + k.h))) : Infinity;
          if (dUp < kidEdge - 2 && (!sideHit || dUp < sideHit.d)) sideHit = { t: { parent: p.node, index: p.node.children.length, kind: "node", side: "up" }, d: dUp };
        }
        const bot = p.y + p.h + (p.card ?? 0);
        const dDown = wy - bot;
        if (forbid !== "down" && dDown > 0 && dDown <= 20) {
          const downs = kids.filter((k) => k.side === "down");
          const kidEdge = downs.length ? Math.min(...downs.map((k) => k.y - bot)) : Infinity;
          if (dDown < kidEdge - 2 && (!sideHit || dDown < sideHit.d)) sideHit = { t: { parent: p.node, index: p.node.children.length, kind: "node", side: "down" }, d: dDown };
        }
      }
      if (sideHit) return sideHit.t;
    }
    return null;
  }

  /**
   * 节点「屁股后面」：在它那一行（纵向不超出节点本身）、子节点会长出来的那一侧的空白处，
   * 拖到这里就挂成它的最后一个子节点。已经有子节点的，范围只到子节点那一列为止，
   * 再往外就是在子节点之间插入了。先于「兄弟之间的空隙」判断 —— 同一列里有很长的兄弟时，
   * 那一列的空隙范围会把短节点后面的空白也包进去。
   */
  private behindTarget(placed: Placed[], wx: number, wy: number, near: (...boxes: Bounds[]) => boolean): DropTarget | null {
    const base = this.focusRoot ?? this.doc?.root;
    let best: { p: Placed; d: number; side?: "left" | "right" } | null = null;
    for (const p of placed) {
      // 框图的子节点都在框里，「后面」不是它们长出来的地方；还没有子节点的分支根照常
      if (p.node === base || !near(p) || (p.panel && (p.panel.frame || p.panel.col !== undefined))) continue;
      let kids = visibleChildren(p.node).map((c) => this.layout!.placed.get(c.id)).filter((k): k is Placed => !!k).map(solidBox);
      let d = -1;
      if (this.isBothMain(p.node)) {
        if (wy < p.y || wy > p.y + p.h) continue;
        const side = wx < p.x + p.w / 2 ? "left" : "right";
        kids = kids.filter((k) => k.side === side);
        d = side === "right" ? wx - p.x - p.w : p.x - wx;
        const kidEdge = kids.length ? Math.min(...kids.map((k) => (side === "right" ? k.x - p.x - p.w : p.x - k.x - k.w))) : Infinity;
        if (d <= 4 || d > Math.min(96, kidEdge - 4)) continue;
        if (!best || d < best.d) best = { p, d, side };
        continue;
      }
      const side = this.isFloating(p.node) && p.toggle ? p.toggle : p.side;
      if (side === "right" || side === "left") {
        if (wy < p.y || wy > p.y + p.h) continue;
        if (this.supportsSideBranches(p.node)) kids = kids.filter((k) => k.side !== "up" && k.side !== "down");
        const outer = side === "right" ? p.x + p.w : p.x;
        d = side === "right" ? wx - outer : outer - wx;
        const kidEdge = kids.length ? Math.min(...kids.map((k) => (side === "right" ? k.x - outer : outer - (k.x + k.w)))) : Infinity;
        if (d <= 4 || d > Math.min(96, kidEdge - 4)) continue;
      } else if (side === "up") {
        // 横向时间轴里朝上长的分支：子节点在上面
        if (wx < p.x || wx > p.x + p.w) continue;
        d = p.y - wy;
        const kidEdge = kids.length ? Math.min(...kids.map((k) => p.y - (k.y + k.h))) : Infinity;
        if (d <= 4 || d > Math.min(64, kidEdge - 4)) continue;
      } else {
        if (wx < p.x || wx > p.x + p.w) continue;
        d = wy - (p.y + p.h);
        const kidEdge = kids.length ? Math.min(...kids.map((k) => k.y - (p.y + p.h))) : Infinity;
        if (d <= 4 || d > Math.min(64, kidEdge - 4)) continue;
      }
      if (!best || d < best.d) best = { p, d };
    }
    return best ? { parent: best.p.node, index: best.p.node.children.length, kind: "node", ...(best.side ? { side: best.side } : {}) } : null;
  }

  /**
   * 鱼骨图：拖到主骨附近（鱼头的鱼尾那边）就插到主主题之间，位置按各斜骨在主骨上的起点算 ——
   * 第一个离鱼头最近，落点和鱼头之间有几根斜骨就排在第几个后面
   */
  private fishboneDropTarget(base: MindNode, wx: number, wy: number, exclude: Set<MindNode>, structure: Structure, isNear: (...boxes: Bounds[]) => boolean): DropTarget | null {
    const rp = this.layout?.placed.get(base.id);
    if (!rp || Math.abs(wy - (rp.y + rp.h / 2)) > 12) return null;
    const right = structure === "fishbone-right";
    const headX = right ? rp.x : rp.x + rp.w;
    if (right ? wx >= headX : wx <= headX) return null;
    // 主骨一直画到鱼尾：离鱼头或者画出来的主骨近才算
    const end = allSpines(this.layout!).find((s) => s.plain && s.end && Math.abs(s.end.x2 - headX) < 1 && Math.abs(s.end.y2 - (rp.y + rp.h / 2)) < 1)?.end;
    if (!isNear(rp, ...(end ? [{ x: Math.min(end.x1, end.x2), y: end.y1, w: Math.abs(end.x2 - end.x1), h: 0 }] : []))) return null;
    const mains = visibleChildren(base)
      .filter((c) => !exclude.has(c) && !this.isFloating(c))
      .map((c) => this.layout!.placed.get(c.id))
      .filter((k): k is Placed => !!k?.bone);
    const xs = mains.map((m) => m.bone!.x1);
    const before = xs.filter((x) => (right ? x > wx : x < wx)).length;
    const children = base.children;
    const index = before < mains.length ? children.indexOf(mains[before].node) : mains.length ? children.indexOf(mains[mains.length - 1].node) + 1 : children.length;
    const near = before > 0 ? xs[before - 1] : headX;
    const far = before < xs.length ? xs[before] : near + (right ? -1 : 1) * DEFAULT_LAYOUT.gapMain;
    return { parent: base, index, kind: "gap", at: { x: (near + far) / 2, y: rp.y + rp.h / 2 } };
  }

  /**
   * 思维导图结构里中心主题两侧的落点：按鼠标在中心主题哪边决定 side，只在那一侧的主主题之间找位置。
   * 左侧是倒序排的（文档里靠后的在上面），所以插入下标要反过来算；时间轴（左右两侧）的左边是顺着排的，不用。
   */
  private dropBoxes: { layout: LayoutResult; notes: Map<MindNode, PlacedNote> } | null = null;
  /** 节点连同它下面展开的备注框占的范围（拖放时兄弟之间的空隙、插入横线都从这个范围外面算） */
  private dropBox(k: Placed): Bounds {
    const layout = this.layout;
    if (!layout) return k;
    // 表格里占一整行的标题连同它下面的内容是一块
    if (k.cellInfo?.block) return { x: k.x, y: k.y, w: k.w, h: k.cellInfo.block };
    if (this.dropBoxes?.layout !== layout) this.dropBoxes = { layout, notes: new Map(layout.notes.map((n) => [n.node, n])) };
    const n = this.dropBoxes.notes.get(k.node);
    if (!n) return k;
    const x = Math.min(k.x, n.x);
    const y = Math.min(k.y, n.y);
    return { x, y, w: Math.max(k.x + k.w, n.x + n.w) - x, h: Math.max(k.y + k.h, n.y + n.h) - y };
  }

  /** 插到节点 hit 的前面或后面成为它的兄弟；左右分布的中心主题下面按它那一侧的一列算位置 */
  private siblingDrop(hit: Placed, zone: "before" | "after", exclude: Set<MindNode>): DropTarget | null {
    const parent = hit.node.parent;
    const rp = parent && this.layout?.placed.get(parent.id);
    if (!parent || !rp) return null;
    if (this.isMapRoot(parent)) {
      const kids = visibleChildren(parent)
        .filter((c) => !exclude.has(c) && !this.isFloating(c))
        .map((c) => this.layout!.placed.get(c.id))
        .filter((k): k is Placed => !!k)
        .map(solidBox);
      return this.sideDropTarget(rp, kids, hit.side === "left" ? rp.x - 1 : rp.x + rp.w + 1, zone === "before" ? hit.y - 1 : hit.y + hit.h + 1);
    }
    const at = parent.children.indexOf(hit.node);
    const side = this.supportsSideBranches(parent) && (hit.side === "up" || hit.side === "down") && this.forbiddenSideBranch(parent) !== hit.side ? hit.side : undefined;
    return at < 0 ? null : { parent, index: zone === "before" ? at : at + 1, kind: "gap", ...(side ? { side } : {}) };
  }

  private sideDropTarget(p: Placed, kids: Placed[], wx: number, wy: number): DropTarget {
    const side: "left" | "right" = wx < p.x + p.w / 2 ? "left" : "right";
    const list = kids.filter((k) => k.side === side).sort((a, b) => a.y - b.y);
    const children = p.node.children;
    if (!list.length) return { parent: p.node, index: children.length, kind: "gap", side, slot: 0 };
    const above = list.filter((k) => k.y + k.h / 2 < wy).length;
    let index: number;
    if (side === "right" || this.isBothMain(p.node)) {
      index = above < list.length ? children.indexOf(list[above].node) : children.indexOf(list[list.length - 1].node) + 1;
    } else {
      // 屏幕上从上到下文档下标递减：插到上方那个节点之前、下方那个节点之后
      index = above > 0 ? children.indexOf(list[above - 1].node) : children.indexOf(list[0].node) + 1;
    }
    return { parent: p.node, index, kind: "gap", side, slot: above };
  }

  private endDrag(commit: boolean): void {
    this.stopAutoScroll();
    if (!this.drag) return;
    const { node, movers, ghost, live, indicator, link, grab, last } = this.drag;
    let target = this.drag.target;
    link?.remove();
    this.drag.edge?.remove();
    this.drag.slot?.remove();
    ghost?.remove();
    indicator.remove();
    for (const p of this.edgePaths) p.classList.remove("is-drag-faded");
    for (const el of this.panelRects.values()) el.classList.remove("is-dragging", "is-drop-target");
    for (const el of this.els.values()) el.classList.remove("is-dragging", "is-drop-target");
    for (const el of this.summaryLabels.values()) el.classList.remove("is-drop-target");
    // 落在概要文字上：普通概要先变成概要主题，再当作落在概要主题上（成为它的末尾子节点）
    if (target?.kind === "summary") {
      const topic = commit && (!live || live.d.x || live.d.y) ? this.ensureSummaryTopic(target.parent) : null;
      target = topic ? { parent: topic, index: topic.children.length, kind: "node" } : null;
    }
    this.el.classList.remove("is-dragging-node", "is-over-target");
    this.drag = null;
    this.syncRangeHandles();
    if (live) {
      this.endLive(live);
      // 没挪动（触屏长按后直接松手、拖出去又拖回来）：什么都不改，正好在能挂上去的位置也不挂
      if (!live.d.x && !live.d.y) return this.positionNodebar();
      // 自由主题放在空白处：看到在哪就放在哪
      if (commit && !target && this.doc) {
        for (const [n, s] of live.start) n.float = { x: s.x + live.d.x, y: s.y + live.d.y };
        if (movers.length === 1) this.select(node);
        this.render();
        this.notify();
        return;
      }
    }
    // 放到空白处的落点（按住的节点中心）
    const dropCenter = last && { x: last.x - grab.x, y: last.y - grab.y };
    if (movers.length > 1) {
      if (commit && target && this.doc) this.dropMany(movers, node, target);
      else if (commit && !target && dropCenter && this.canFloat() && this.opts.dragToFloat?.()) this.floatMany(movers, node, dropCenter);
      else this.positionNodebar();
      return;
    }
    // 自由主题落在节点 / 空隙上就挂回去
    if (commit && target && this.doc && this.isFloating(node)) {
      if (target.parent !== node && !isAncestor(node, target.parent)) {
        clearFloat(node);
        if (target.side && this.acceptsBranchSide(target.parent, target.side)) this.putOnSide(node, target.parent, target.side);
        else if (node.side === "up" || node.side === "down") node.side = undefined;
        if (target.parent.folded) target.parent.folded = false;
        const insertAt =
          target.kind === "node" && (target.side === "up" || target.side === "down") && this.acceptsBranchSide(target.parent, target.side)
            ? insertIndexForSide(target.parent, target.side, kindForNewChild(target.parent, this.doc.style).kind, this.forbiddenSideBranch(target.parent))
            : target.index;
        const { style } = this.doc;
        keepGroups([node], target.parent, () => moveNode(node, target.parent, insertAt, style, this.promoted));
        this.select(node);
        this.render();
        this.notify();
        return;
      }
    }
    // 设置里打开了「拖到空白处变成自由主题」
    if (commit && !target && dropCenter && this.doc && node.parent && this.canFloat() && this.opts.dragToFloat?.()) {
      this.floatMany([node], node, dropCenter);
      return;
    }
    if (commit && target && this.doc && !isAncestor(node, target.parent) && target.parent !== node) {
      const parent = target.parent;
      const curSide = this.layout?.placed.get(node.id)?.side;
      const sideChange =
        node.parent === parent &&
        ((!!target.side && curSide !== target.side) || (!target.side && (node.side === "up" || node.side === "down")));
      const sameSpot = node.parent === parent && parent.children.indexOf(node) === target.index && !sideChange;
      if (node.parent === parent && sideChange && target.kind === "node" && (!target.side || target.side === "up" || target.side === "down")) {
        const nextSide = target.side && this.acceptsBranchSide(parent, target.side) ? target.side : undefined;
        if (applyBranchSide(parent, [node], nextSide, this.forbiddenSideBranch(parent))) {
          fixTopics(this.doc.root);
          this.select(node);
          this.render();
          this.notify();
          return;
        }
      }
      if (!sameSpot) {
        const { style } = this.doc;
        const center = this.focusRoot ?? this.doc.root;
        const setSide = () => {
          if (target.side && this.acceptsBranchSide(parent, target.side)) {
            // 第一次在左右分布里拖主主题时，把所有主主题当前在哪边都记下来，免得别的分支被自动挤到另一边
            // 时间轴（左右两侧）由 keepSides 管，只标需要标的；上下分支（up/down）绝不往兄弟上写 left/right
            if ((target.side === "left" || target.side === "right") && this.isMapRoot(parent) && !this.isBothMain(parent))
              for (const c of parent.children) {
                const s = this.layout?.placed.get(c.id)?.side;
                if (!c.side && !c.float && (s === "left" || s === "right")) c.side = s;
              }
            this.putOnSide(node, parent, target.side);
          } else if (node.side === "up" || node.side === "down" || parent !== center || (node.parent && this.isBothMain(node.parent))) {
            node.side = undefined;
          }
        };
        if (sideChange && parent.children.indexOf(node) === target.index) {
          // 位置不用动，只换了一侧：框也要重算，不然一个外框跨在两侧
          keepGroups([node], parent, setSide);
          fixTopics(this.doc.root);
          this.select(node);
          this.render();
          this.notify();
          return;
        }
        if (parent.folded) parent.folded = false;
        const insertAt =
          node.parent !== parent && target.kind === "node" && (target.side === "up" || target.side === "down") && this.acceptsBranchSide(parent, target.side)
            ? insertIndexForSide(parent, target.side, kindForNewChild(parent, this.doc.style).kind, this.forbiddenSideBranch(parent))
            : target.index;
        if (keepGroups([node], parent, () => (setSide(), moveNode(node, parent, insertAt, style, this.promoted)))) {
          this.select(node);
          this.render();
          this.notify();
          return;
        }
      }
    }
    this.positionNodebar();
  }

  /**
   * 多个节点一起落到 target：按文档顺序排在一起，插在落点那个兄弟之前（或末尾）。
   * 落点在某个被拖节点的子树里时不动（findDropTarget 已经排除了，这里再兜一次）
   */
  private dropMany(movers: MindNode[], primary: MindNode, target: DropTarget): void {
    if (!this.doc) return;
    const parent = target.parent;
    if (movers.some((m) => m === parent || isAncestor(m, parent))) {
      this.positionNodebar();
      return;
    }
    // 记下落点后面第一个不被拖走的兄弟，挨个插到它前面；没有就追加到末尾
    const anchor = parent.children.slice(target.index).find((c) => !movers.includes(c)) ?? null;
    if ((target.side === "left" || target.side === "right") && this.isMapRoot(parent) && !this.isBothMain(parent)) {
      for (const c of parent.children) {
        const s = this.layout?.placed.get(c.id)?.side;
        if (!c.side && !c.float && (s === "left" || s === "right")) c.side = s;
      }
    }
    if (parent.folded) parent.folded = false;
    const { style } = this.doc;
    keepGroups(movers, parent, () => {
      for (const m of movers) {
        const at = anchor ? parent.children.indexOf(anchor) : parent.children.length;
        // 自由主题被拖进树里就挂上了
        if (m.float) clearFloat(m);
        if (!moveNode(m, parent, at, style, this.promoted)) continue;
        if (target.side && this.acceptsBranchSide(parent, target.side)) this.putOnSide(m, parent, target.side);
        else if (m.side === "up" || m.side === "down" || parent !== (this.focusRoot ?? this.doc?.root)) m.side = undefined;
      }
    });
    this.select(null);
    for (const m of movers) this.select(m, "add");
    this.setPrimary(primary);
    this.render();
    this.notify();
  }

  // ---------- 自由主题 ----------

  /** 只有显示整张图（不在聚焦某个分支）时才能放自由主题 */
  private canFloat(): boolean {
    return !!this.doc && this.opts.editable && !this.focusRoot;
  }

  /** 世界坐标（画布里的点）→ 自由主题的位置：相对中心主题中心 */
  private floatPos(center: { x: number; y: number }): { x: number; y: number } {
    const rp = this.doc && this.layout?.placed.get(this.doc.root.id);
    const cx = rp ? rp.x + rp.w / 2 : 0;
    const cy = rp ? rp.y + rp.h / 2 : 0;
    return { x: Math.round(center.x - cx), y: Math.round(center.y - cy) };
  }

  /** 节点所在位置的中心（世界坐标） */
  private centerOf(node: MindNode): { x: number; y: number } | null {
    const p = this.layout?.placed.get(node.id);
    return p ? { x: p.x + p.w / 2, y: p.y + p.h / 2 } : null;
  }

  /** 在画布某处新建一个自由主题并进入编辑；没写字就按 Esc / 回车，等于没加 */
  createFloatAt(center: { x: number; y: number }): void {
    if (!this.canFloat() || !this.doc) return;
    if (this.editing) this.commitEdit();
    const node = addChild(this.doc.root, this.doc.style, "");
    node.float = this.floatPos(center);
    this.select(node);
    this.render();
    this.startEdit(node, true);
  }

  /** 在一个自由主题整棵树的下方（dir = -1 时上方）再放一个自由主题 */
  private addFloatNear(f: MindNode, dir: 1 | -1): void {
    if (!this.canFloat() || !this.doc || !this.layout) return;
    const pf = this.layout.placed.get(f.id);
    if (!pf) return;
    let top = pf.y;
    let bottom = pf.y + pf.h;
    walkMap(f, (n) => {
      const q = this.layout!.placed.get(n.id);
      if (!q) return;
      const p = outerBox(q);
      top = Math.min(top, p.y);
      bottom = Math.max(bottom, p.y + p.h);
    });
    const gap = 40;
    const y = dir > 0 ? bottom + gap + pf.h / 2 : top - gap - pf.h / 2;
    this.createFloatAt({ x: pf.x + pf.w / 2, y });
  }

  /**
   * 把节点（连同子树）变成自由主题：挪到中心主题下最后，放在 center（多个时保持彼此的相对位置）。
   * 原来罩着它的外框 / 概要少括一个，免得范围顺延到别的兄弟上。
   * avoid：放下后压着别的东西就挪到最近的空位，画布跟过去（拖到哪就放哪的不用）
   */
  private floatMany(nodes: MindNode[], primary: MindNode, center: { x: number; y: number }, avoid = false): void {
    if (!this.doc) return;
    const root = this.doc.root;
    const c0 = this.centerOf(primary) ?? center;
    const offsets = new Map(nodes.map((n) => {
      const c = this.centerOf(n) ?? c0;
      return [n, { x: c.x - c0.x, y: c.y - c0.y }] as const;
    }));
    handBoxOver(nodes);
    handSummaryOver(nodes);
    for (const n of nodes) {
      if (!n.parent || n === root) continue;
      shrinkGroupsAround(n);
      moveNode(n, root, root.children.length, this.doc.style, this.promoted);
      n.side = undefined;
      if (n.box) n.box.span = 1;
      if (n.summary) n.summary.span = 1;
      const o = offsets.get(n)!;
      n.float = this.floatPos({ x: center.x + o.x, y: center.y + o.y });
    }
    this.select(null);
    for (const n of nodes) this.select(n, "add");
    this.setPrimary(primary);
    this.render();
    const moved = avoid && this.moveToFreeSpace(nodes);
    this.notify();
    if (moved) this.followSelection(primary);
  }

  /**
   * 刚变成自由主题的这几个压着别的东西时，一起挪到最近的空位（#64）：它们离开后别的节点会补上来，
   * 排版也不避开自由主题，所以要等排完版再看。挪了返回 true
   */
  private moveToFreeSpace(nodes: MindNode[]): boolean {
    if (!this.layout) return false;
    const floats = nodes.filter((n) => n.float);
    const { moving, obstacles } = splitLayout(this.layout, new Set(floats));
    // 左右分布：中线左边的向左展开，不能挪过中线
    const sides = this.baseStructure() === "mindmap" ? floats.map((n) => n.float!.x) : [];
    const { dx, dy } = freeOffset(moving, obstacles, FREE_GAP, (d) => sides.every((x) => x < 0 === x + d < 0));
    if (!dx && !dy) return false;
    for (const n of floats) n.float = { x: n.float!.x + dx, y: n.float!.y + dy };
    this.render();
    return true;
  }

  /** 右键「转为自由主题」：留在原地，会压着别的东西就挪到最近的空位 */
  convertToFloat(node: MindNode): void {
    if (!this.canFloat() || !node.parent || this.isFloating(node) || isSummaryTopic(node)) return;
    const c = this.centerOf(node);
    if (c) this.floatMany([node], node, c, true);
  }

  /** 自由主题挂回中心主题，排在主主题最后 */
  attachFloat(node: MindNode): void {
    if (!this.doc || !this.opts.editable || !node.float) return;
    clearFloat(node);
    const root = this.doc.root;
    moveNode(node, root, root.children.length, this.doc.style, this.promoted);
    this.select(node);
    this.render();
    this.notify();
  }

  /**
   * Alt+方向键对整组生效（单选时还是原来的 moveSibling / indentNode / outdentNode）。
   * 同一父节点下的选中节点一起动：上下移各挪一格，挪不动的（到顶 / 到底）连同挤着它的一起不动；
   * 降级挂到组里第一个前面那个没被选中的兄弟下；升级放到父节点之后
   */
  private moveSelection(op: "up" | "down" | "indent" | "outdent"): void {
    // 概要主题不在兄弟里，不能上下挪、升降级
    const movers = this.topLevelSelection().filter((m) => !isSummaryTopic(m));
    const primary = this.primary && !isSummaryTopic(this.primary) ? this.primary : null;
    if (movers.length <= 1 || !this.doc) {
      const n = primary;
      if (!n) return;
      if (op === "up") this.moveSibling(n, -1);
      else if (op === "down") this.moveSibling(n, 1);
      else if (op === "outdent") this.outdentNode(n);
      else this.indentNode(n);
      return;
    }
    const style = this.doc.style;
    const groups = new Map<MindNode, MindNode[]>();
    for (const m of movers) groups.set(m.parent!, [...(groups.get(m.parent!) ?? []), m]);
    let changed = false;
    for (const [parent, group] of groups) {
      const kids = parent.children;
      group.sort((a, b) => kids.indexOf(a) - kids.indexOf(b));
      if (op === "up" || op === "down") {
        const dir = op === "up" ? -1 : 1;
        const order = op === "up" ? group : [...group].reverse();
        const stuck = new Set<MindNode>();
        keepGroups(group, null, () => {
          for (const m of order) {
            const j = this.sibIndex(m, dir);
            const other = kids[j];
            if (j < 0 || j >= kids.length || (stuck.has(other) && group.includes(other))) {
              stuck.add(m);
              continue;
            }
            if (group.includes(other)) {
              stuck.add(m);
              continue;
            }
            moveNode(m, parent, dir < 0 ? j : j + 1, style, this.promoted);
            changed = true;
          }
        });
      } else if (op === "indent") {
        const first = kids.indexOf(group[0]);
        const prev = kids.slice(0, first).reverse().find((c) => !group.includes(c));
        if (!prev) continue;
        if (prev.folded) prev.folded = false;
        keepGroups(group, prev, () => {
          for (const m of group) {
            if (moveNode(m, prev, prev.children.length, style, this.promoted)) this.sanitizeSideForParent(m, prev);
          }
        });
        changed = true;
      } else {
        const grand = parent.parent;
        if (!grand) continue;
        let at = grand.children.indexOf(parent) + 1;
        keepGroups(group, grand, () => {
          for (const m of group) {
            if (moveNode(m, grand, at, style, this.promoted)) this.sanitizeSideForParent(m, grand);
            at = grand.children.indexOf(m) + 1;
          }
        });
        changed = true;
      }
    }
    if (!changed) return;
    this.select(null);
    for (const m of movers) this.select(m, "add");
    if (primary) this.setPrimary(primary);
    this.render();
    this.notify();
  }

  // ---------- 编辑 ----------

  private notify(): void {
    if (this.notifyTimer !== null) {
      window.clearTimeout(this.notifyTimer);
      this.notifyTimer = null;
    }
    if (this.promoted.length) {
      // 标题挪到列表前面时，后面的列表兄弟升成了标题（不然存不回 Markdown）：说一声，⌘Z 能撤
      const names = this.promoted.map((n) => `「${n.text.replace(/\s*\^[\w-]+$/, "")}」`).join("");
      this.opts.host?.notice?.(t("notice.promotedToHeading", { names, count: this.promoted.length, key: sc("Mod", "Z") }));
      this.promoted.length = 0;
    }
    // 改名、挪动会让节点的文字路径变掉，先把单条备注的状态按新路径交出去
    this.emitNoteCards();
    if (this.doc?.style.headingsOnly && !this.warnedDeep) {
      let deep = false;
      walkMap(this.doc.root, (n) => {
        if (n !== this.doc!.root && n.kind === "list") deep = true;
      });
      if (deep) {
        this.warnedDeep = true;
        this.opts.host?.notice?.(t("notice.tooDeepForHeadings"));
      }
    }
    this.pruneLostBoxes();
    if (this.doc) this.opts.onChange?.(this.doc);
  }

  /** 输入过程中的延迟通知：让自动保存跟上，但不至于每个键都序列化一次 */
  private scheduleNotify(delay = 500): void {
    if (this.notifyTimer !== null) window.clearTimeout(this.notifyTimer);
    this.notifyTimer = window.setTimeout(() => {
      this.notifyTimer = null;
      this.notify();
    }, delay);
  }

  // ---------- 供大纲面板与快捷键调用的树操作 ----------

  renameNode(node: MindNode, text: string): void {
    if (!this.opts.editable || text === node.text) return;
    node.text = text;
    this.render();
    this.notify();
  }

  insertSibling(node: MindNode): MindNode | null {
    if (!this.opts.editable || !node.parent) return null;
    if (this.editing) this.commitEdit();
    const created = addSibling(node, "", true);
    if (!created) return null;
    this.select(created);
    this.render();
    return created;
  }

  insertChild(node: MindNode): MindNode | null {
    if (!this.opts.editable || !this.doc) return null;
    if (this.editing) this.commitEdit();
    if (node.folded) node.folded = false;
    continueHierarchy(node);
    const created = addChild(node, this.doc.style, "");
    this.select(created);
    this.render();
    return created;
  }

  deleteNode(node: MindNode): void {
    if (!this.opts.editable || !node.parent) return;
    const parent = node.parent;
    const idx = parent.children.indexOf(node);
    this.retargetCrosses([node], false);
    keepGroups([node], null, () => removeNode(node));
    this.pruneRels();
    this.select(parent.children[Math.min(idx, parent.children.length - 1)] ?? parent);
    this.render();
    this.notify();
  }

  /** 节点换到新父节点后，清掉在新父节点下不再合法的 side 标记（不支持上下边、反向禁止、或非分边根的 left/right） */
  private sanitizeSideForParent(node: MindNode, newParent: MindNode): void {
    if (!node.side) return;
    if (node.side === "up" || node.side === "down") {
      if (!this.acceptsBranchSide(newParent, node.side)) node.side = undefined;
      return;
    }
    if ((node.side === "left" || node.side === "right") && !this.isMapRoot(newParent)) {
      node.side = undefined;
    }
  }

  moveNodeTo(node: MindNode, parent: MindNode, index: number): boolean {
    if (!this.opts.editable || !this.doc) return false;
    const oldParent = node.parent;
    if (parent.folded) parent.folded = false;
    const { style } = this.doc;
    if (!keepGroups([node], parent, () => moveNode(node, parent, index, style, this.promoted))) return false;
    if (oldParent !== parent) this.sanitizeSideForParent(node, parent);
    this.select(node);
    this.render();
    this.notify();
    return true;
  }

  /** 降级：挂到前一个兄弟的末尾 */
  indentNode(node: MindNode): boolean {
    const parent = node.parent;
    if (!parent) return false;
    const idx = parent.children.indexOf(node);
    if (idx <= 0) return false;
    const prev = parent.children[idx - 1];
    return this.moveNodeTo(node, prev, prev.children.length);
  }

  /** 升级：放到父节点之后 */
  outdentNode(node: MindNode): boolean {
    const parent = node.parent;
    if (!parent || !parent.parent) return false;
    return this.moveNodeTo(node, parent.parent, parent.parent.children.indexOf(parent) + 1);
  }

  /** 在兄弟之间上下移动 */
  moveSibling(node: MindNode, delta: number): boolean {
    const parent = node.parent;
    if (!parent) return false;
    const to = this.sibIndex(node, delta);
    if (to < 0 || to >= parent.children.length) return false;
    return this.moveNodeTo(node, parent, delta > 0 ? to + 1 : to);
  }

  /** 往上 / 往下挪一格换到第几个。时间轴（左右两侧）和上下分支里跳过异向兄弟，不然笔记里换了位置、图上看不出动；出界返回 -1 */
  private sibIndex(node: MindNode, dir: number): number {
    const parent = node.parent!;
    const kids = parent.children;
    let j = kids.indexOf(node) + dir;
    if (this.isBothMain(parent)) {
      while (kids[j] && this.sideOfKid(kids[j]) !== this.sideOfKid(node)) j += dir;
    } else if (this.supportsSideBranches(parent) && !this.isFloating(node)) {
      const g = this.sideGroupOf(node);
      while (kids[j] && (this.isFloating(kids[j]) || this.sideGroupOf(kids[j]) !== g)) j += dir;
    }
    return j >= 0 && j < kids.length ? j : -1;
  }

  toggleFold(node: MindNode): void {
    if (this.editing) this.commitEdit();
    node.folded = !node.folded;
    // 折起来会把选中的后代藏进去，这时才把选中收拢到自己身上；
    // 否则不碰选中状态 —— 点一下折叠按钮就冒出浮动工具栏太吵了
    if (node.folded && [...this.selected].some((n) => isAncestor(node, n))) this.select(node);
    this.render();
    if (this.opts.editable) this.notify();
  }

  private addChildToSelected(): void {
    const sel = this.primary;
    if (!sel || !this.doc) return;
    if (sel.folded) sel.folded = false;
    continueHierarchy(sel);
    const node = addChild(sel, this.doc.style, "");
    this.select(node);
    this.render();
    // 先进编辑再居中：编辑框会把节点撑宽，按撑宽后的大小算中心
    this.startEdit(node, true);
    this.followSelection(node);
  }

  private addChildSideBlocked(parent: MindNode, side: "up" | "down"): string | null {
    if (!this.supportsSideBranches(parent)) return this.branchSideParentBlocked(parent);
    if (this.forbiddenSideBranch(parent) === side) return t("why.branchSideAgainstParent");
    return null;
  }

  private addChildOnSide(side: "up" | "down"): void {
    const sel = this.primary;
    if (!sel || !this.doc || !this.opts.editable) return;
    const why = this.addChildSideBlocked(sel, side);
    if (why) {
      this.opts.host?.notice?.(why);
      return;
    }
    if (sel.folded) sel.folded = false;
    continueHierarchy(sel);
    const kind = kindForNewChild(sel, this.doc.style).kind;
    const at = insertIndexForSide(sel, side, kind, this.forbiddenSideBranch(sel));
    const node = addChild(sel, this.doc.style, "", at);
    node.side = side;
    this.select(node);
    this.render();
    this.startEdit(node, true);
    this.followSelection(node);
  }

  /** 中心主题能不能加同级：它是唯一的一级标题、下面没有自由主题、能编辑（#27） */
  private canAddRootSibling(node: MindNode): boolean {
    return !!this.doc && node === this.doc.root && this.doc.rootFromHeading && !node.children.some((c) => c.float);
  }

  private addSiblingToSelected(before: boolean): void {
    const sel = this.primary;
    if (!sel || !this.doc) return;
    if (this.isFloating(sel)) {
      this.addFloatNear(sel, before ? -1 : 1);
      return;
    }
    // 中心主题是唯一的一级标题：加同级 = 再加一个一级标题，中心主题换成文件名（#27）
    const node = sel === this.doc.root ? addRootSibling(this.doc, this.opts.fallbackTitle?.() ?? "", !before) : addSibling(sel, "", !before);
    if (!node) return;
    this.followSide(node, sel);
    this.select(node);
    this.render();
    // 先进编辑再居中：编辑框会把节点撑宽，按撑宽后的大小算中心
    this.startEdit(node, true);
    this.followSelection(node);
  }

  private deleteSelected(): void {
    const victims = [...this.selected].filter((n) => n.parent && ![...this.selected].some((o) => o !== n && isAncestor(o, n)));
    if (!victims.length) return;
    const primary = this.primary && victims.includes(this.primary) ? this.primary : victims[0];
    const parent = primary.parent!;
    // 删的是概要主题：之后选中它括住的第一个兄弟
    const fallback = isSummaryTopic(primary) ? primary.topicOf! : null;
    const idx = parent.children.indexOf(primary);
    this.retargetCrosses(victims, false);
    keepGroups(victims, null, () => victims.forEach((v) => removeNode(v)));
    // 删掉的节点上连出去、连进来的关联线一起去掉
    this.pruneRels();
    const next = (fallback?.parent ? fallback : null) ?? parent.children[Math.min(Math.max(0, idx), parent.children.length - 1)] ?? parent;
    this.select(next);
    this.render();
    this.notify();
  }

  /** 视图把 ⌘↵ 交到这里：备注框里是关掉备注，搜索框里不管，其他时候插入父节点 */
  /**
   * 视图 Scope 截下来的 ⌘L / ⌘]：焦点在画布上（没在编辑、不在输入框里）才处理，返回 false；
   * 否则返回 true 交回 Obsidian（备注编辑框里的 ⌘L 还是切换待办）
   */
  /** 焦点在画布里的输入框（备注编辑框、搜索框、表格格子）里，而且不是在改节点文字：这时按键归输入框 */
  typingInField(): boolean {
    const a = this.el.ownerDocument.activeElement as HTMLElement | null;
    if (this.editing || !a || !this.el.contains(a)) return false;
    return !!a.closest("input, textarea, [contenteditable='true'], .cm-editor");
  }

  handleScopeKey(ev: KeyboardEvent, cmd: "task" | "summary"): boolean {
    const target = ev.target as HTMLElement | null;
    if (this.editing || !target || !this.el.contains(target) || target.closest("input, textarea, [contenteditable='true'], .cm-editor")) return true;
    if (!this.opts.editable || !this.selected.size) return false;
    if (this.keysHandled.has(ev)) return false;
    this.keysHandled.add(ev);
    if (cmd === "task") this.toggleTaskOnSelected();
    else this.toggleSummaryOnSelected();
    return false;
  }

  handleModEnter(ev: KeyboardEvent): void {
    const target = ev.target as HTMLElement;
    if (target.closest?.(".gg-mm-search")) return;
    // 备注编辑框里的 ⌘↵ 是关掉备注：所见即所得备注是 CodeMirror（contenteditable 的 div，不是 textarea），
    // 也要认出来，不然会给选中的节点插一个空白父节点（0.87.0 起的回归）
    if (target.tagName === "TEXTAREA" || (this.popover && this.popover.contains(target))) {
      this.closePopover();
      this.el.focus({ preventScroll: true });
      return;
    }
    // 编辑中、光标在字中间：后面的字拆成下一个兄弟节点（和 XMind 一样）；光标在末尾照旧插入父节点
    if (!ev.altKey && !ev.shiftKey && this.splitEditAtCaret(true)) return;
    this.runNodeCommand("insert-parent");
  }

  /** 命令入口：和画布里的按键做同一件事；正在编辑的文字先提交 */
  runNodeCommand(cmd: NodeCommand): void {
    const sel = this.primary;
    // 没选中节点也能加关联线：选中了外框 / 概要就从它开始，否则先点起点
    if (!sel && cmd === "add-rel") return this.startRel(this.activeRelStart());
    if (!sel) return;
    // 折叠展开只是看：锁着也能用（不写文件，见 setFoldLevel）
    if (cmd === "expand-branch") return this.setFoldLevel(null, sel);
    if (cmd === "collapse-branch") return this.collapseBranch(sel);
    if (cmd === "expand-level") return this.stepFoldLevel(sel, 1);
    if (cmd === "collapse-level") return this.stepFoldLevel(sel, -1);
    if (!this.opts.editable) return;
    if (this.editing) this.commitEdit();
    switch (cmd) {
      case "add-child":
        return this.addChildToSelected();
      case "add-child-up":
        return this.addChildOnSide("up");
      case "add-child-down":
        return this.addChildOnSide("down");
      case "branch-side-up":
        this.setBranchSide("up", [...this.selected], true);
        break;
      case "branch-side-down":
        this.setBranchSide("down", [...this.selected], true);
        break;
      case "branch-side-main":
        this.setBranchSide(undefined, [...this.selected], true);
        break;
      case "add-sibling":
        if (!sel.parent) return this.addChildToSelected();
        return this.addSiblingToSelected(false);
      case "insert-before":
        return this.addSiblingToSelected(true);
      case "insert-parent":
        return this.insertParentForSelected();
      case "edit":
        return this.startEdit(sel);
      case "callout":
        return this.editCallout(sel);
      case "note":
        return this.toggleNotePopover(sel, true);
      case "delete":
        return this.deleteSelected();
      case "delete-only":
        return this.deleteOnlySelected();
      case "add-rel":
        return this.startRel(sel);
      case "task-add":
        return this.applyTaskToSelected("add");
      case "task-remove":
        return this.applyTaskToSelected("remove");
      case "task-done":
        return this.applyTaskToSelected("done");
      case "number-on":
        return this.toggleNumbering(true);
      case "number-off":
        return this.toggleNumbering(false);
      case "task-toggle":
        return this.toggleTaskOnSelected();
      case "number-children":
        return this.toggleChildNumbering();
      case "num-style-1":
      case "num-style-A":
      case "num-style-a":
      case "num-style-I":
      case "num-style-i":
      case "num-style-1.1":
        return this.setNumberStyle(cmd.slice(10) as NumStyle);
      case "move-up":
        this.moveSelection("up");
        break;
      case "move-down":
        this.moveSelection("down");
        break;
      case "outdent":
        this.moveSelection("outdent");
        break;
      case "indent":
        this.moveSelection("indent");
        break;
    }
    this.ensureVisible(this.primary);
  }

  /**
   * 插入父节点（XMind 的 ⌘↵）：选中的兄弟收进一个新节点，不是兄弟的各自一个；建好就进入编辑。
   * 不当「新节点」编辑：Esc 或留空也不会删掉它（删它会连带收进去的节点），要撤销按 ⌘Z
   */
  private insertParentForSelected(): void {
    if (!this.doc || !this.opts.editable) return;
    if (this.editing) this.commitEdit();
    // 概要主题不在兄弟里，给它插父节点没有意义
    const made = insertParents([...this.selected].filter((n) => !isSummaryTopic(n)), this.doc.style);
    if (!made.length) return;
    // 时间轴（左右两侧）：新节点留在收进去的第一个原来那边
    for (const n of made) {
      const side = n.children[0] && this.sideOfKid(n.children[0]);
      if (side && n.parent && this.isBothMain(n.parent)) this.putOnSide(n, n.parent, side);
    }
    this.select(made[0]);
    for (const n of made.slice(1)) this.select(n, "add");
    this.setPrimary(made[0]);
    this.render();
    this.notify();
    if (made.length === 1) this.startEdit(made[0]);
    this.followSelection(made[0]);
  }

  /** 只删选中的节点本身，它的子节点按原顺序接到父节点下、它原来的位置 */
  private deleteOnlySelected(): void {
    if (!this.doc) return;
    const victims = [...this.selected].filter((n) => n.parent && !isSummaryTopic(n));
    if (!victims.length) return;
    const primary = this.primary && victims.includes(this.primary) ? this.primary : victims[0];
    let next: MindNode | null = null;
    this.retargetCrosses(victims, true);
    for (const v of victims) {
      const parent = v.parent;
      if (!parent) continue;
      const idx = parent.children.indexOf(v);
      const side = this.isBothMain(parent) ? this.sideOfKid(v) : (v.side === "up" || v.side === "down") && this.acceptsBranchSide(parent, v.side) ? v.side : undefined;
      const kids = removeNodeKeepChildren(v, this.doc.style);
      // 时间轴（左右两侧）或上下分支：接上来的子节点留在它原来那边
      if (side) for (const c of kids) this.putOnSide(c, parent, side);
      if (v === primary) next = kids[0] ?? parent.children[Math.min(idx, parent.children.length - 1)] ?? parent;
    }
    // 多选时接上来的子节点自己也可能被删了，挂不回根上的就退回根
    const root = this.doc.root;
    const alive = (n: MindNode | null): n is MindNode => {
      let x = n;
      while (x?.parent) x = x.parent;
      return x === root;
    };
    this.pruneRels();
    this.select(alive(next) ? next : root);
    this.render();
    this.notify();
  }

  /** 编辑节点文字时自动配对引号、括号（大纲面板的编辑框也用它） */
  readonly autoPairOn = (): boolean => !!this.opts.autoPair?.();

  /** 进入编辑节点时的光标模式（大纲面板也用它） */
  readonly editCaret = (): EditCaretMode => normalizeEditCaret(this.opts.editCaret?.() ?? (this.opts.caretAtEnd?.() ? "end" : undefined));

  startEdit(node: MindNode, isNew = false, caret?: "start" | "end" | "point", point?: EditCaretPoint): void {
    if (!this.opts.editable) return;
    if (this.editing === node) return;
    if (this.editing) this.commitEdit();
    const el = this.els.get(node.id);
    const label = el?.querySelector<HTMLElement>(".mm-label");
    if (!el || !label) return;
    this.closePopover();
    this.select(node);
    this.editing = node;
    this.editingIsNew = isNew;
    // 新建节点自带名字（设置打开时）：名字先写进节点，编辑时整个选中，打字就替换；不改直接确认、按 Esc 都留着
    const named = isNew && !node.text && !!this.opts.newNodeName?.();
    if (named) node.text = this.defaultNodeName(node);
    const initial = resolveInitialEditCaret({
      mode: this.editCaret(),
      explicit: caret,
      selectDefault: named || (isNew && node.text.length > 0),
      point,
    });
    // 按点击位置落光标时先按全选挂载编辑框：Markdown 标记在全选整段时同样隐藏，编辑态和显示态文字排版一致
    const mountCaret = initial.kind === "point" ? "select" : initial.kind;
    const beforeOrigin = initial.kind === "point" ? measureTextOrigin(label) : null;
    this.positionNodebar();
    el.classList.add("is-editing");
    this.nodeEditor = new InlineEditor(label, {
      text: this.toEdit(node.text),
      selectAll: mountCaret === "select",
      initialCaret: mountCaret,
      autoPair: this.autoPairOn,
      multiline: true,
      // 键盘上的回车键写「换行」还是「完成」（不然安卓显示成「发送」，看着像会确认）
      enterHint: this.opts.enterNewline?.() ? "enter" : "done",
      enterBreaks: () => !!this.opts.enterNewline?.(),
      // 回车提交、Esc、Tab、链接补全的上下键、⌘B 这些走画布的按键处理；画布没处理的（打字、方向键、⌘Z）归编辑框
      onKey: (ev) => {
        this.onKeyDown(ev);
        return ev.defaultPrevented;
      },
      onInput: (from, to, text) => this.wrapOnInput(from, to, text),
      linkTitle: this.linkTitle,
      hideSyntax: this.hideSyntax(),
      // 编辑节点文字时粘贴图片：标题里放不了，存成附件追加到这个节点的备注（正文）里
      onPaste: (ev) => {
        const imgs = [...(ev.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (imgs.length) {
          void this.addImagesToNote(node, imgs);
          return true;
        }
        // 粘的是一张 Markdown 表格：建成表格（见 pasteTableWhileEditing），不把原文和列宽注释塞进节点文字
        const table = pastedTable(ev.clipboardData?.getData("text/plain") ?? "");
        if (table !== null) {
          // 和粘贴文字一样换掉选中的字（新节点的默认名字是全选着的：粘完就是一个只有表格的节点）
          const ed = this.nodeEditor;
          if (ed && ed.selection.from !== ed.selection.to) ed.replace(ed.selection.from, ed.selection.to, "", ed.selection.from, ed.selection.from, "input.paste");
          this.pasteTableWhileEditing(node, table);
          return true;
        }
        // 粘的是复制来的节点（剪贴板里是「- 文字」的列表）：只粘文字
        const plain = this.nodePasteText(ev.clipboardData?.getData("text/plain") ?? "");
        const ed = this.nodeEditor;
        if (plain === null || !ed) return false;
        const { from, to } = ed.selection;
        // 算粘贴：带格式的粘进同类格式里要合并（见 mergePaste）
        ed.replace(from, to, plain, from + plain.length, from + plain.length, "input.paste");
        return true;
      },
      onChange: () => {
        if (this.editing !== node) return;
        this.updateLinkSuggest();
        this.reflow(node);
      },
      onSelect: () => {
        this.updateFormatBar();
        if (this.linkSuggest) this.updateLinkSuggest();
      },
      onBlur: (to) => {
        if (this.editing === node) this.commitOnBlur(to, () => this.commitEdit());
      },
    });
    if (initial.kind === "point" && this.nodeEditor) {
      const target = adjustClickPoint(initial.point, beforeOrigin, measureTextOrigin(this.nodeEditor.view.contentDOM));
      this.nodeEditor.selectAt(target.x, target.y);
    }
    // 手机、平板上长按选中的字，系统会当成拖动这段字：松手落回原处，编辑框失去焦点、编辑就结束了（双击进编辑默认全选，长按想调出复制菜单时最常碰到）。
    // 节点里的字没有拖出去的用处，触屏上不让拖，长按就是选字、弹系统菜单
    if (this.touchUi()) this.nodeEditor?.view.dom.addEventListener("dragstart", (e) => e.preventDefault());
    // 只有这个节点换成了编辑框、尺寸可能变了：只重新量它（大图上全部重量、位置全部重写要几百毫秒，见 e2e t_bench）
    this.reflow(node);
    // 双击进入编辑时文字已经全选：选区是建编辑框时就给好的，不会触发 onSelect，格式栏要自己叫一次（等排好版、拿到焦点）。
    // 新建的节点（默认名字全选着，马上就要打字替换）不弹，免得连续加节点时格式栏一直闪
    if (!isNew) {
      const win = this.el.ownerDocument.defaultView ?? window;
      win.requestAnimationFrame(() => {
        if (this.editing === node) this.updateFormatBar();
      });
    }
    // 软键盘要过一会儿才弹出来；画布变矮时 ResizeObserver 会再叫，iOS 上画布不变，靠这里和 visualViewport 的 resize
    this.updateKeyboardEditing();
    if (this.el.ownerDocument.body.classList.contains("is-mobile")) {
      for (const ms of [350, 700]) window.setTimeout(() => this.editing === node && this.updateKeyboardEditing(), ms);
    }
  }

  /** 新节点的默认名字：主题1、主题2……，接着同级里已有的最大编号往下排 */
  private defaultNodeName(node: MindNode): string {
    const siblings = node.parent ? node.parent.children : [];
    const re = new RegExp(`^${t("canvas.newTopicName", { n: "(\\d+)" })}$`);
    let max = 0;
    for (const s of siblings) {
      if (s === node) continue;
      const m = re.exec(s.text.trim());
      if (m) max = Math.max(max, Number(m[1]));
    }
    return t("canvas.newTopicName", { n: max + 1 });
  }

  /** 交给行内编辑框：粘贴网页地址时抓标题 */
  readonly linkTitle = (url: string): Promise<string | null> | null => this.opts.host?.linkTitle?.(url) ?? null;
  readonly hideSyntax = (): boolean => !!this.opts.hideSyntax?.();

  commitEdit(cancel = false, refocus = true): void {
    const node = this.editing;
    if (!node) return;
    this.closeLinkSuggest();
    const isNew = this.editingIsNew;
    this.editing = null;
    this.editingIsNew = false;
    const raw = this.fromEdit(this.nodeEditor?.savedText ?? "");
    this.nodeEditor?.destroy();
    this.nodeEditor = null;
    this.updateFormatBar();
    this.updateKeyboardEditing();
    // 没改：进编辑时跨行的格式被拆好了（toEditableText），原样提交回来和原文写法不同但意思一样，照旧用原文，不算改动
    const text = cancel || raw === this.fromEdit(this.toEdit(node.text)) ? node.text : raw;
    const revert = this.pendingTopicRevert;
    this.pendingTopicRevert = null;
    // 新节点没写字就当没加；但编辑中贴了图片（进了备注）的要留着，不然图片就丢了
    if (text === "" && isNew && !node.note) {
      const parent = node.parent;
      keepGroups([node], null, () => removeNode(node));
      if (revert && revert.start.summary?.topic === revert.topic && !revert.topic.children.length) {
        revert.start.summary = revert.prev;
        if (revert.topic.anchor && revert.prev.anchor) this.retargetAnchor(revert.topic.anchor, revert.prev.anchor);
        revert.topic.topicOf = undefined;
        revert.topic.parent = null;
        this.activateGroup(revert.start, "summary");
        this.render();
        if (refocus) this.refocus();
        return;
      }
      this.select(parent);
      this.render();
      if (refocus) this.refocus();
      return;
    }
    // 新节点留下来了（自带名字的按 Esc 也留着）就得存
    let changed = isNew || (!cancel && text !== node.text);
    // 快捷编号（设置打开时）：这次新打了和位置对得上的「1. 」「2、」，这组同级开始编号，打的数字去掉（规则见 typedNumberApplies）
    const oldText = node.text;
    node.text = text;
    if (!cancel && this.opts.autoNumber?.() && node.parent && !isSummaryTopic(node) && this.canNumber(node.parent)) {
      if (typedNumberApplies(node, isNew ? "" : oldText, text)) {
        // 先开编号（同级都手打了序号的会一起去掉），再去掉这个节点自己打的
        this.setNumbered(node.parent, true);
        node.text = node.text.replace(TYPED_NUMBER_RE, "");
        changed = true;
        // 别悄悄改：告诉用户编号了、怎么撤回
        this.opts.host?.notice?.(t("number.typedNotice", { key: sc("Mod", "Z") }));
      }
    }
    // startEdit 把 label 换成了编辑框。文字没改的话签名跟着没变，
    // rebuild 会认为这个节点不用动，于是原文就留在那儿了 —— 纯文字节点看不出来，
    // 图片、链接、iframe 这种有渲染形态的就露馅。所以提交时强制让这个节点失效。
    const el = this.els.get(node.id);
    if (el) {
      this.elSigs.delete(el);
      this.elContent.delete(el);
    }
    this.render();
    if (refocus) this.refocus();
    if (changed) this.notify();
  }

  // ---------- 拖拽时贴边自动平移 ----------

  /** 指针离画布边缘 48px 以内就朝那边平移，越靠边越快；离开边缘区就停 */
  private updateAutoScroll(clientX: number, clientY: number, tick?: () => void): void {
    const r = this.el.getBoundingClientRect();
    const zone = 48;
    const speed = (d: number) => (d < zone ? Math.min(1, (zone - Math.max(0, d)) / zone) * 16 : 0);
    const vx = speed(clientX - r.left) - speed(r.right - clientX);
    const vy = speed(clientY - r.top) - speed(r.bottom - clientY);
    if (!vx && !vy) return this.stopAutoScroll();
    if (this.autoScroll) {
      Object.assign(this.autoScroll, { vx, vy, tick });
      return;
    }
    const step = () => {
      const a = this.autoScroll;
      if (!a) return;
      const next = this.clampPan(this.tx + a.vx, this.ty + a.vy);
      if (next.tx !== this.tx || next.ty !== this.ty) {
        this.userView = true;
        this.tx = next.tx;
        this.ty = next.ty;
        this.applyTransform();
        a.tick?.();
      }
      a.raf = this.el.win.requestAnimationFrame(step);
    };
    this.autoScroll = { raf: this.el.win.requestAnimationFrame(step), vx, vy, tick };
  }

  private stopAutoScroll(): void {
    if (this.autoScroll) this.el.win.cancelAnimationFrame(this.autoScroll.raf);
    this.autoScroll = null;
  }

  // ---------- 编辑时的 [[ 链接补全 ----------

  /**
   * 选中文字再打【或 [：包成【文字】/[文字]，已经被【】或 [] 包着时再打一次升级成 [[文字]] 链接（同 Easy Typing 的习惯）。
   * 输入法打的【也走这里（CodeMirror 把组字结果交给 inputHandler）
   */
  private wrapOnInput(from: number, to: number, typed: string): boolean {
    const ed = this.nodeEditor;
    if (!ed || from === to || (typed !== "【" && typed !== "[")) return false;
    const text = ed.text;
    let before = text.slice(0, from);
    let after = text.slice(to);
    const inner = text.slice(from, to);
    let open = typed === "【" ? "【" : "[";
    let close = typed === "【" ? "】" : "]";
    const wrapped = (o: string, c: string) => before.endsWith(o) && after.startsWith(c);
    if (wrapped("【", "】") || (wrapped("[", "]") && !wrapped("[[", "]]"))) {
      before = before.slice(0, -1);
      after = after.slice(1);
      open = "[[";
      close = "]]";
    }
    const start = before.length + open.length;
    ed.setText(before + open + inner + close + after, start, start + inner.length);
    this.closeLinkSuggest();
    return true;
  }

  /**
   * 输入后看光标前有没有一段还没闭合的 [[：有就弹候选。
   * 中文输入法下打出来的「【【」先换成 [[（别的笔记插件也这么做，省得切输入法）。
   */
  private updateLinkSuggest(): void {
    const ed = this.nodeEditor;
    const host = this.opts.host;
    if (!ed || ed.composing || !host?.listLinkTargets) return this.closeLinkSuggest();
    const { from, to } = ed.selection;
    if (from !== to) return this.closeLinkSuggest();
    const caret = to;
    let text = ed.text;
    // 光标前最后一个「【【」（后面没有更晚的 [[）换成 [[；紧挨光标的「】】」换成 ]]。长度不变，光标不用挪
    const cn = text.slice(0, caret).lastIndexOf("【【");
    if (cn >= 0 && text.slice(0, caret).lastIndexOf("[[") < cn) text = text.slice(0, cn) + "[[" + text.slice(cn + 2);
    if (text.slice(0, caret).endsWith("】】")) text = text.slice(0, caret - 2) + "]]" + text.slice(caret);
    if (text !== ed.text) ed.setText(text, caret);
    const before = text.slice(0, caret);
    const link = linkInput(before);
    if (!link || link.kind === "other") return this.closeLinkSuggest();
    const open = link.start - 2;
    if (link.kind === "block") {
      if (!host.listBlocks) return this.closeLinkSuggest();
      const seq = ++this.linkSuggestSeq;
      const editNode = this.editing;
      const snapText = ed.text;
      const snapCaret = caret;
      const apply = (blocks: BlockCandidate[]) => {
        if (seq !== this.linkSuggestSeq || this.editing !== editNode || this.nodeEditor !== ed) return;
        if (ed.text !== snapText || ed.selection.from !== snapCaret || ed.selection.to !== snapCaret) return;
        const ranked = rankBlocks(blocks, link.query, LINK_SUGGEST_MAX);
        if (!ranked.length) return this.closeLinkSuggest();
        const items = ranked.map((b) => ({
          name: b.display,
          folder: b.id ? `^${b.id}` : "",
          pick: () => {
            if (b.id) return `${link.path}#^${b.id}`;
            if (!host.ensureBlockId) return null;
            const r = host.ensureBlockId(link.path, b);
            return r instanceof Promise ? r.then((id) => (id ? `${link.path}#^${id}` : null)) : r ? `${link.path}#^${r}` : null;
          },
        }));
        this.showLinkSuggest(items, open, caret);
      };
      const res = host.listBlocks(link.path);
      if (res instanceof Promise) {
        // 先清掉旧弹窗避免异步加载期间回车误选旧候选，但保留本次 seq
        this.linkSuggest?.el.remove();
        this.linkSuggest = null;
        void res.then(apply, () => {
          if (seq === this.linkSuggestSeq) this.closeLinkSuggest();
        });
      } else {
        apply(res);
      }
      return;
    }
    this.linkSuggestSeq++;
    const items =
      link.kind === "file"
        ? rankLinkTargets(host.listLinkTargets(), link.query, LINK_SUGGEST_MAX)
        : // 写到 # 了：那篇笔记的标题（#25），级别显示在下面
          rankHeadings(host.listHeadings?.(link.path) ?? [], link.query, LINK_SUGGEST_MAX).map((h) => ({ name: h.name, folder: `H${h.level}`, linktext: `${link.path}#${h.link}` }));
    if (!items.length) return this.closeLinkSuggest();
    this.showLinkSuggest(items, open, caret);
  }

  private showLinkSuggest(items: { name: string; folder: string; linktext?: string; pick?: () => string | null | Promise<string | null> }[], open: number, caret: number): void {
    const ed = this.nodeEditor;
    if (!ed) return;
    if (!this.linkSuggest) {
      const el = createDiv();
      el.className = "mm-menu mm-link-suggest";
      // 按下就选，并且不让编辑框失焦（失焦会提交编辑）
      el.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const item = (ev.target as HTMLElement).closest<HTMLElement>("[data-index]");
        if (item) this.chooseLinkSuggest(Number(item.dataset.index));
      });
      this.el.append(el);
      this.linkSuggest = { el, items, index: 0, open };
    } else {
      this.linkSuggest.items = items;
      this.linkSuggest.open = open;
      this.linkSuggest.index = Math.min(this.linkSuggest.index, items.length - 1);
    }
    this.paintLinkSuggest();
    // 跟着光标走
    const host_ = this.el.getBoundingClientRect();
    const rect = ed.coordsAt(caret) ?? ed.host.getBoundingClientRect();
    const el = this.linkSuggest.el;
    el.style.left = `${Math.max(4, Math.min(rect.left - host_.left, host_.width - el.offsetWidth - 4))}px`;
    const below = rect.bottom - host_.top + 6;
    el.style.top = `${below + el.offsetHeight > host_.height - 4 ? Math.max(4, rect.top - host_.top - el.offsetHeight - 6) : below}px`;
  }

  private paintLinkSuggest(): void {
    const s = this.linkSuggest;
    if (!s) return;
    s.el.replaceChildren();
    s.items.forEach((t, i) => {
      const row = createDiv();
      row.className = "mm-link-suggest-item" + (i === s.index ? " is-active" : "");
      row.dataset.index = String(i);
      const name = createSpan();
      name.className = "mm-link-suggest-name";
      name.textContent = t.name;
      row.append(name);
      if (t.folder) {
        const folder = createSpan();
        folder.className = "mm-link-suggest-folder";
        folder.textContent = t.folder;
        row.append(folder);
      }
      s.el.append(row);
    });
    // 列表能滚动：上下键选到哪儿就滚到哪儿。只滚列表自己，scrollIntoView 会连画布一起挪
    const active = s.el.children[s.index] as HTMLElement | undefined;
    if (active) {
      if (active.offsetTop < s.el.scrollTop) s.el.scrollTop = active.offsetTop;
      else if (active.offsetTop + active.offsetHeight > s.el.scrollTop + s.el.clientHeight) s.el.scrollTop = active.offsetTop + active.offsetHeight - s.el.clientHeight;
    }
  }

  private chooseLinkSuggest(index: number): void {
    const s = this.linkSuggest;
    const ed = this.nodeEditor;
    const target = s?.items[index];
    if (!s || !ed || !target || this.linkSuggestChoosing) return;
    const editNode = this.editing;
    const open = s.open;
    const snapText = ed.text;
    const caret = ed.selection.to;
    // 光标后面紧跟同一行内的 |别名]] 或 ]] 时一并吞掉，并保留原有 |别名
    const tail = completeLinkTail(snapText.slice(caret));
    const end = caret + tail.consume;
    this.closeLinkSuggest();
    const finish = (linktext: string | null): void => {
      if (!linktext || this.editing !== editNode || this.nodeEditor !== ed) return;
      if (ed.text !== snapText || ed.selection.from !== caret || ed.selection.to !== caret) return;
      const link = `[[${linktext}${tail.suffix}]]`;
      ed.replace(open, end, link, open + link.length);
    };
    if (!target.pick) {
      finish(target.linktext ?? null);
      return;
    }
    const picked = target.pick();
    if (!(picked instanceof Promise)) {
      finish(picked);
      return;
    }
    this.linkSuggestChoosing = true;
    void picked.then(
      (linktext) => {
        this.linkSuggestChoosing = false;
        finish(linktext);
      },
      () => {
        this.linkSuggestChoosing = false;
      },
    );
  }

  private closeLinkSuggest(): void {
    this.linkSuggestSeq++;
    this.linkSuggest?.el.remove();
    this.linkSuggest = null;
  }

  // ---------- 折叠层级 ----------

  /** level 为 null 展开全部；否则深度 ≥ level 的节点折叠（1 = 只看主主题） */
  /** 只显示到第 level 层（相对当前聚焦的根；null 为全部展开），然后适应画布 */
  /**
   * 只显示到第 level 层（null = 全部展开）。from 给了某个节点就只动它这一支：层数从它算起，
   * 别的分支不受影响，视野也不跳，只保证它还在画面里；不给或给的是根，就是整张图并适应画布
   */
  setFoldLevel(level: number | null, from?: MindNode | null): void {
    if (!this.doc) return;
    if (this.editing) this.commitEdit();
    const top = this.focusRoot ?? this.doc.root;
    const base = from && from !== top && isAncestor(top, from) ? from : top;
    walkMap(base, (n) => {
      if (n.children.length) n.folded = level !== null && n.depth - base.depth >= level;
    });
    this.render();
    if (base === top) this.fit();
    else this.ensureVisible(base);
    if (this.opts.editable) this.notify();
  }

  /**
   * 折叠全部子分支：这个节点连同下面所有分支都折起来，以后一层层展开时下面的还收着。
   * 对中心主题（或没选）就是整张图只露出主主题
   */
  collapseBranch(from?: MindNode | null): void {
    if (!this.doc) return;
    const top = this.focusRoot ?? this.doc.root;
    this.setFoldLevel(!from || from === top ? 1 : 0, from);
  }

  /**
   * 展开一级 / 折叠一级：这一支现在露出几层，就按「只显示到第 N 层」（数字键那套）多露一层或少露一层。
   * 中心主题至少留一层，别的节点可以一直收到只剩自己
   */
  stepFoldLevel(from: MindNode | null | undefined, step: 1 | -1): void {
    if (!this.doc) return;
    const top = this.focusRoot ?? this.doc.root;
    const base = from && from !== top && isAncestor(top, from) ? from : top;
    const shown = (n: MindNode): number => (n.folded ? 0 : Math.max(0, ...visibleChildren(n).map((c) => 1 + shown(c))));
    const now = shown(base);
    const next = Math.max(base === top ? 1 : 0, now + step);
    if (next === now) return;
    this.setFoldLevel(next, base);
  }

  /** 折叠同一层：整张图（聚焦时是聚焦的分支）只显示到这个节点这一层，同一层的节点都收起来，再把它移到眼前 */
  foldSameLevel(node: MindNode): void {
    if (!this.doc) return;
    const top = this.focusRoot ?? this.doc.root;
    if (node === top || !isAncestor(top, node)) return;
    this.setFoldLevel(node.depth - top.depth, top);
    this.select(node);
    this.ensureVisible(node);
  }

  /** 把某个分支（含外框）缩放到正好占满画布 */
  fitBranch(node: MindNode): void {
    if (!this.layout) return;
    let b: Bounds | null = null;
    const add = (r: Bounds) => {
      if (!b) b = { ...r };
      else {
        const x = Math.min(b.x, r.x);
        const y = Math.min(b.y, r.y);
        b = { x, y, w: Math.max(b.x + b.w, r.x + r.w) - x, h: Math.max(b.y + b.h, r.y + r.h) - y };
      }
    };
    walkMap(node, (n) => {
      const p = this.layout!.placed.get(n.id);
      if (p) add(outerBox(p));
    });
    // 自由主题外框框着别的自由主题：只有看整张图（中心主题）时才算进来
    for (const box of this.layout.boxes) if ((!box.frame || !node.parent) && box.members.some((m) => m === node || isAncestor(node, m))) add(box);
    if (b) {
      const origin = this.captureJumpSpot();
      this.fitBounds(b, 1.5);
      this.recordJumpIfMoved(origin);
    }
  }

  /**
   * 「展开到第 N 层」列哪几层：至少列到 3 层；图更深就一直列到倒数第二层（最深一层等于全部展开），最多 9 层（数字键 1–9 对得上）
   */
  private foldMenuLevels(): number[] {
    const top = this.focusRoot ?? this.doc?.root;
    let deepest = 0;
    if (top) walkMap(top, (n) => { deepest = Math.max(deepest, n.depth - top.depth); });
    const last = Math.min(9, Math.max(3, deepest - 1));
    const out: number[] = [];
    for (let n = 2; n <= last; n++) out.push(n);
    return out;
  }

  private toggleFoldMenu(anchor: HTMLElement): void {
    if (this.foldMenu) {
      this.closeFoldMenu();
      return;
    }
    this.foldMenu = this.buildMenu(
      [
        { label: `${t("canvas.expandAll")}  0`, run: () => this.setFoldLevel(null) },
        { label: `${t("canvas.mainTopicsOnly")}  1`, run: () => this.setFoldLevel(1) },
        ...this.foldMenuLevels().map((n) => ({ label: `${t("canvas.showToLevel", { n })}  ${n}`, run: () => this.setFoldLevel(n) })),
      ],
      anchor,
      () => this.closeFoldMenu(),
    );
  }

  /** 嵌入的脑图：点过之后滚轮才归它（见 embedWheelLock） */
  private wheelActive = false;
  private wheelHint: HTMLElement | null = null;
  private wheelHintTimer: number | null = null;

  /** 嵌入的脑图还没点过时滚滚轮：在图上浮一行提示，一会儿自己淡掉 */
  private showWheelHint(): void {
    if (!this.wheelHint) {
      const hint = createDiv();
      hint.className = "mm-wheel-hint";
      hint.textContent = t("canvas.wheelHint", { key: sc("Mod") });
      this.el.append(hint);
      this.wheelHint = hint;
    }
    this.wheelHint.classList.add("is-shown");
    if (this.wheelHintTimer !== null) window.clearTimeout(this.wheelHintTimer);
    this.wheelHintTimer = window.setTimeout(() => {
      this.wheelHintTimer = null;
      this.wheelHint?.classList.remove("is-shown");
    }, 1400);
  }

  /** 画几行设置：开关、几选一、滑块；改完调 refill 按新的值重画（滑块除外，重画会打断拖动） */
  private quickRows(parent: HTMLElement, items: QuickSetting[], refill: () => void): void {
    for (const q of items) {
      const row = parent.createDiv({ cls: "mm-quick-row" });
      row.createSpan({ cls: "mm-quick-label", text: q.label });
      if (typeof q.value === "boolean") {
        const on = q.value;
        const sw = row.createEl("button", { cls: "mm-quick-toggle" + (on ? " is-on" : ""), attr: { type: "button", role: "switch", "aria-checked": String(on), "aria-label": q.label } });
        sw.addEventListener("click", (ev) => {
          ev.stopPropagation();
          q.set(!on);
          refill();
        });
      } else if (typeof q.value === "number") {
        const { min, max, step, unit = "" } = q.range ?? { min: 0, max: 100, step: 1 };
        const box = row.createDiv({ cls: "mm-quick-range" });
        const input = box.createEl("input", { type: "range", attr: { min: String(min), max: String(max), step: String(step), "aria-label": q.label } });
        input.value = String(q.value);
        const out = box.createSpan({ cls: "mm-quick-num", text: `${q.value}${unit}` });
        input.addEventListener("input", () => {
          out.setText(`${input.value}${unit}`);
          q.set(Number(input.value));
        });
        // 方向键只调滑块，不去挪选中的节点
        input.addEventListener("keydown", (ev) => ev.stopPropagation());
      } else if (wideOptions(q.options ?? [])) {
        // 选项的字太多，一排按钮放不下：用下拉框
        const sel = row.createEl("select", { cls: "mm-quick-select", attr: { "aria-label": q.label } });
        for (const o of q.options ?? []) sel.createEl("option", { value: o.value, text: o.label });
        sel.value = q.value;
        sel.addEventListener("change", () => {
          q.set(sel.value);
          refill();
        });
        sel.addEventListener("keydown", (ev) => ev.stopPropagation());
      } else {
        const seg = row.createDiv({ cls: "mm-quick-seg" });
        for (const o of q.options ?? []) {
          const b = seg.createEl("button", { cls: "mm-quick-opt" + (o.value === q.value ? " is-active" : ""), text: o.label, attr: { type: "button" } });
          b.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (o.value !== q.value) q.set(o.value);
            refill();
          });
        }
      }
    }
  }

  private quickPanel: HTMLElement | null = null;

  /** 工具栏「快捷设置」：编辑、拆分这些常调的细节设置，改了马上生效（和设置页是同一份设置） */
  private toggleQuickSettings(anchor: HTMLElement): void {
    if (this.quickPanel) {
      this.closeQuickSettings();
      return;
    }
    const panel = createDiv();
    panel.className = "mm-menu mm-quick-settings";
    panel.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    const head = createDiv();
    head.className = "mm-quick-title";
    head.textContent = t("canvas.quickSettingsTitle");
    panel.append(head);
    const fill = () => {
      panel.querySelectorAll(".mm-quick-row").forEach((r) => r.remove());
      this.quickRows(panel, this.opts.quickSettings?.() ?? [], fill);
      // 禅模式只管这个标签页，不是插件设置：点了就关面板进去
      if (this.opts.onZen) {
        const row = panel.createDiv({ cls: "mm-quick-row" });
        row.createSpan({ cls: "mm-quick-label", text: t("canvas.zen") });
        const sw = row.createEl("button", { cls: "mm-quick-toggle", attr: { type: "button", role: "switch", "aria-checked": "false", "aria-label": t("canvas.zen") } });
        sw.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.setZen(true);
        });
      }
    };
    fill();
    this.el.append(panel);
    this.placeAtAnchor(panel, anchor);
    const cleanup = this.dismissOnOutside(panel, () => this.closeQuickSettings(), anchor);
    this.quickPanel = panel;
    this.quickPanelCleanup = cleanup;
  }

  private quickPanelCleanup: (() => void) | null = null;

  private closeQuickSettings(): void {
    this.quickPanelCleanup?.();
    this.quickPanelCleanup = null;
    this.quickPanel?.remove();
    this.quickPanel = null;
  }

  private closeFoldMenu(): void {
    this.foldMenu?.remove();
    this.foldMenu = null;
  }

  // ---------- 搜索 ----------

  private activeTableEditor(): { ed: TableEditor; readonly: boolean; fullscreen?: boolean } | null {
    const active = this.el.ownerDocument.activeElement;
    if (!active) return null;
    for (const { ed, fsTwin } of this.tableEds.values()) {
      const fsLayer = fsTwin?.root.closest(".ggt-fs-layer");
      if (fsTwin && (fsTwin.root.contains(active) || (fsLayer && active === fsLayer))) {
        return { ed: fsTwin, readonly: !this.opts.editable || this.recite, fullscreen: true };
      }
      if (ed.root.contains(active)) return { ed, readonly: !this.opts.editable || this.recite };
    }
    for (const { ed } of this.noteTableEds) {
      if (ed.root.contains(active)) return { ed, readonly: true };
    }
    return null;
  }

  openSearch(): void {
    // 焦点在节点里的表格上（选着格子、在编辑）：⌘F 搜这张表，只显示对上的行（gogoga Table #24）
    const tbl = this.activeTableEditor();
    if (tbl) {
      if (tbl.ed.runCommand("search-rows")) return;
      if (tbl.fullscreen) return;
    }
    if (this.search) {
      this.search.input.focus();
      this.search.input.select();
      return;
    }
    const bar = createDiv();
    bar.className = "gg-mm-search";
    bar.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    const input = createEl("input");
    input.type = "text";
    input.className = "gg-mm-search-input";
    input.placeholder = t("canvas.searchPlaceholder");
    input.spellcheck = false;
    const count = createSpan();
    count.className = "mm-search-count";
    count.textContent = "0/0";
    const tool = (name: string, title: string, fn: () => void) => {
      const b = createEl("button");
      b.type = "button";
      b.className = "mm-tool";
      b.dataset.tool = name;
      this.tip(b, title, "fixed", this.toolbarPos === "top" ? "top" : "bottom");
      b.append(icon(name));
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        fn();
      });
      return b;
    };
    // 命中节点列表（#50）：点一条跳过去；手机上点完收起列表和键盘，点列表按钮再展开
    const results = createDiv();
    results.className = "mm-search-results";
    results.addEventListener("wheel", (ev) => ev.stopPropagation(), { passive: true });
    results.addEventListener("click", (ev) => {
      const row = (ev.target as HTMLElement).closest<HTMLElement>(".mm-search-item");
      const s = this.search;
      if (!row || !s) return;
      ev.stopPropagation();
      s.index = Number(row.dataset.index);
      this.applyMatchClasses();
      if (this.touchUi()) {
        this.setSearchList(false);
        input.blur();
        this.revealMatch(false);
      } else this.revealMatch();
      // 放在最后：焦点回到搜索框时会重新藏起来
      this.setSearchQuiet(false);
    });
    const row = createDiv();
    row.className = "mm-search-row";
    bar.append(row, results);
    row.append(
      input,
      count,
      tool("outline", t("canvas.searchList"), () => {
        this.setSearchList(!this.search?.listOpen);
        if (this.search?.listOpen) this.setSearchQuiet(true);
      }),
      tool("up", t("canvas.prevMatch", { key: sc("Shift", "Enter") }), () => this.stepMatch(-1)),
      tool("down", t("canvas.nextMatch", { key: sc("Enter") }), () => this.stepMatch(1)),
      tool("close", t("canvas.closeSearch", { key: "Esc" }), () => this.closeSearch()),
    );
    this.el.append(bar);
    this.search = { bar, input, count, results, matches: new Set(), list: [], index: -1, listOpen: true, session: `search:${++this.searchSessionSeq}`, query: "" };
    input.addEventListener("input", () => {
      this.setSearchQuiet(true);
      this.setSearchList(true);
      this.runSearch(input.value, false);
    });
    input.addEventListener("focus", () => {
      this.setSearchQuiet(true);
      this.setSearchList(true);
    });
    // 焦点回到画布（不是收键盘、切窗口）：接着用键盘操作节点，工具栏照常出来
    bar.addEventListener("focusout", (ev) => {
      if (ev.relatedTarget === this.el) this.setSearchQuiet(false);
    });
    input.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.isComposing || ev.keyCode === 229) return;
      if (ev.key === "Enter" || ev.key === "ArrowDown") {
        ev.preventDefault();
        this.stepMatch(ev.shiftKey && ev.key === "Enter" ? -1 : 1);
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        this.stepMatch(-1);
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        this.closeSearch();
      }
    });
    input.focus();
  }

  closeSearch(): void {
    if (!this.search) return;
    const { bar, session } = this.search;
    this.jumpHistory.endGroup(session);
    this.search = null;
    bar.remove();
    this.setSearchQuiet(false);
    for (const el of this.els.values()) el.classList.remove("is-match", "is-current-match");
    this.paintSearchHits();
    this.el.focus({ preventScroll: true });
  }

  private runSearch(query: string, reveal = false): void {
    const s = this.search;
    if (!s || !this.doc) return;
    const q = query.trim().toLowerCase();
    // 图变了重新搜（撤销、别处改了笔记）：停在哪一个还停在哪一个；换了要搜的字才从头来
    const keep = q === s.query ? s.list[s.index]?.id : undefined;
    s.query = q;
    const list: MindNode[] = [];
    if (q) {
      walkMap(this.doc.root, (n) => {
        if (plainText(n.text).toLowerCase().includes(q) || noteSearchText(unescapeNote(n.note)).toLowerCase().includes(q) || plainText(n.callout ?? "").toLowerCase().includes(q)) list.push(n);
      });
    }
    s.list = list;
    s.matches = new Set(list);
    s.index = reveal && list.length ? Math.min(Math.max(s.index, 0), list.length - 1) : keep !== undefined ? list.findIndex((n) => n.id === keep) : -1;
    this.renderSearchList(q);
    this.applyMatchClasses();
    if (reveal && s.index >= 0) this.revealMatch();
  }

  private touchUi(): boolean {
    return this.el.ownerDocument.body.classList.contains("is-mobile");
  }

  /**
   * 手机、平板上在正在编辑的文字里长按（B 站 baka酱想上985哒 2026-12-12）：交给系统选词、弹复制 / 搜索菜单。
   * 原来右键处理一律 preventDefault，安卓长按发的 contextmenu 被拦下，选不了字、也弹不出菜单
   */
  private nativeTextMenu(ev: Event): boolean {
    return this.touchUi() && !!(ev.target as HTMLElement | null)?.closest?.(".cm-editor, [contenteditable='true']");
  }

  /** 手机、平板上正在（或刚刚长按）选备注卡片里的字 */
  private noteTextSelecting(): boolean {
    if (!this.touchUi()) return false;
    if (performance.now() - this.noteSelectAt < 600) return true;
    const sel = this.el.win.getSelection();
    const a = sel && !sel.isCollapsed ? sel.anchorNode : null;
    const at = a instanceof Element ? a : a?.parentElement;
    return !!at && this.el.contains(at) && !!at.closest(".mm-note-card");
  }

  private setSearchList(open: boolean): void {
    const s = this.search;
    if (!s) return;
    s.listOpen = open;
    s.bar.classList.toggle("is-list-open", open && s.list.length > 0);
    s.bar.querySelector('[data-tool="outline"]')?.classList.toggle("is-active", open);
    if (open) this.scrollCurrentRow();
  }

  /** 命中列表：节点文字高亮关键词；文字里没有、命中在备注或标注里的，第二行放那一段 */
  private renderSearchList(q: string): void {
    const s = this.search;
    if (!s) return;
    s.results.empty();
    const MAX = 300;
    const mark = (host: HTMLElement, text: string) => {
      const i = text.toLowerCase().indexOf(q);
      if (i < 0) {
        host.append(text);
        return;
      }
      host.append(text.slice(0, i));
      host.createEl("mark", { text: text.slice(i, i + q.length) });
      host.append(text.slice(i + q.length));
    };
    const snippet = (text: string) => {
      const flat = text.replace(/\s+/g, " ");
      const i = flat.toLowerCase().indexOf(q);
      const from = Math.max(0, i - 12);
      return (from > 0 ? "…" : "") + flat.slice(from, i + q.length + 60);
    };
    s.list.slice(0, MAX).forEach((n, i) => {
      const row = s.results.createDiv({ cls: "mm-search-item" });
      row.dataset.index = String(i);
      const title = plainText(n.text).replace(/\s+/g, " ").trim();
      mark(row.createDiv({ cls: "mm-search-title" }), title || t("canvas.searchEmptyNode"));
      if (!title.toLowerCase().includes(q)) {
        const note = noteSearchText(unescapeNote(n.note));
        const src = note.toLowerCase().includes(q) ? note : plainText(n.callout ?? "");
        if (src) mark(row.createDiv({ cls: "mm-search-sub" }), snippet(src));
      }
    });
    if (s.list.length > MAX) s.results.createDiv({ cls: "mm-search-more", text: t("canvas.searchMore", { n: String(s.list.length - MAX) }) });
    s.bar.classList.toggle("is-list-open", s.listOpen && s.list.length > 0);
  }

  private scrollCurrentRow(): void {
    const s = this.search;
    const row = s?.results.querySelector<HTMLElement>(".mm-search-item.is-current");
    if (!s || !row) return;
    const box = s.results;
    if (row.offsetTop < box.scrollTop) box.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = row.offsetTop + row.offsetHeight - box.clientHeight;
  }

  private stepMatch(dir: number): void {
    const s = this.search;
    if (!s || !s.list.length) return;
    this.setSearchQuiet(true);
    s.index = s.index < 0 ? (dir > 0 ? 0 : s.list.length - 1) : (s.index + dir + s.list.length) % s.list.length;
    this.applyMatchClasses();
    this.revealMatch();
  }

  private applyMatchClasses(): void {
    const s = this.search;
    if (!s) return;
    const current = s.index >= 0 ? s.list[s.index] : null;
    for (const [id, el] of this.els) {
      let node: MindNode | null = null;
      for (const m of s.matches) if (m.id === id) node = m;
      el.classList.toggle("is-match", node !== null);
      el.classList.toggle("is-current-match", node !== null && node === current);
    }
    s.count.textContent = `${s.index + 1}/${s.list.length}`;
    for (const row of Array.from(s.results.children)) row.classList.toggle("is-current", (row as HTMLElement).dataset.index === String(s.index));
    this.scrollCurrentRow();
    this.markSearchHits();
  }

  private searchHitTimers: number[] = [];

  /**
   * 命中的字在画布上标出来：节点文字、标注、展开的备注卡片（含备注里的表格）、打开着的备注窗口（群友反馈：命中在备注里时看不出在哪）。
   * 用 CSS 自定义高亮（CSS.highlights），不改 DOM，不碰备注的渲染结果；备注卡片、公式是异步画好的，过一会儿再标一次
   */
  private markSearchHits(): void {
    for (const id of this.searchHitTimers) window.clearTimeout(id);
    this.searchHitTimers = [];
    const run = () => this.paintSearchHits();
    run();
    for (const ms of [120, 500, 1200]) this.searchHitTimers.push(window.setTimeout(run, ms));
  }

  private paintSearchHits(): void {
    // 画布所在的窗口（弹出窗口里各有一套）
    const win = this.el.ownerDocument.defaultView as unknown as { CSS?: { highlights?: Map<string, unknown> }; Highlight?: new (...r: Range[]) => unknown } | null;
    const reg = win?.CSS?.highlights;
    const Ctor = win?.Highlight;
    if (!reg || !Ctor) return;
    const s = this.search;
    const q = s?.input.value.trim().toLowerCase() ?? "";
    if (!s || !q || !s.list.length) {
      reg.delete("gg-mm-search");
      reg.delete("gg-mm-search-current");
      return;
    }
    const current = s.index >= 0 ? s.list[s.index] : null;
    const all: Range[] = [];
    const cur: Range[] = [];
    const scan = (root: Element | null | undefined, out: Range[]) => {
      if (!root) return;
      const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
        const text = (t.data ?? "").toLowerCase();
        if (!text.includes(q) || t.parentElement?.closest("mjx-container, .math, style, script")) continue;
        for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + q.length)) {
          const r = root.ownerDocument.createRange();
          r.setStart(t, i);
          r.setEnd(t, i + q.length);
          out.push(r);
        }
      }
    };
    for (const n of s.list) {
      const out = n === current ? cur : all;
      const el = this.els.get(n.id);
      scan(el?.querySelector(".mm-label"), out);
      scan(this.calloutEls.get(n.id)?.querySelector(".mm-callout-text"), out);
      scan(this.noteEls.get(n.id)?.querySelector(".mm-note-card-body"), out);
    }
    this.el.ownerDocument.querySelectorAll(".mm-popover.is-view .mm-popover-body").forEach((b) => scan(b, current && b.closest<HTMLElement>(".mm-popover")?.dataset.id === current.id ? cur : all));
    reg.set("gg-mm-search", new Ctor(...all));
    reg.set("gg-mm-search-current", new Ctor(...cur));
  }

  /** 节点收在折叠分支里就展开它的上级（会写回文件里的折叠标记），返回有没有展开 */
  unfoldAncestors(node: MindNode): boolean {
    let unfolded = false;
    for (let p = node.parent; p; p = p.parent) {
      if (p.folded) {
        p.folded = false;
        unfolded = true;
      }
    }
    if (unfolded) {
      this.render();
      if (this.opts.editable) this.notify();
    }
    return unfolded;
  }

  /** 展开命中节点的祖先、选中并把它挪到画布中央 */
  private revealMatch(refocus = true): void {
    const s = this.search;
    if (!s || s.index < 0) return;
    const node = s.list[s.index];
    const origin = this.captureJumpSpot();
    if (this.unfoldAncestors(node)) this.applyMatchClasses();
    this.select(node);
    this.centerOn(node);
    this.recordJumpIfMoved(origin, s.session);
    if (refocus) s.input.focus();
  }

  /** 节点出了画布（或贴得太近）就平移最小距离把它带回来，留 56px 余量；已经在视野里就不动 */
  ensureVisible(node: MindNode | null): void {
    const p = node && this.layout?.placed.get(node.id);
    if (!p) return;
    const m = 56;
    const cw = this.el.clientWidth;
    let ch = this.el.clientHeight;
    if (cw <= 0 || ch <= 0) return;
    // 手机上软键盘弹着：只算键盘上方看得见的那段（iOS 上键盘盖在画布上，画布本身不变矮）（#92）
    const kbTop = this.editing ? this.keyboardTop() : null;
    if (kbTop !== null) ch = Math.max(2 * m, Math.min(ch, kbTop - this.el.getBoundingClientRect().top));
    const shift = (lo: number, hi: number, max: number) => (hi - lo > max - 2 * m ? m - lo : lo < m ? m - lo : hi > max - m ? max - m - hi : 0);
    const dx = shift(this.tx + p.x * this.k, this.tx + (p.x + p.w) * this.k, cw);
    const dy = shift(this.ty + p.y * this.k, this.ty + (p.y + p.h) * this.k, ch);
    if (!dx && !dy) return;
    this.tx += dx;
    this.ty += dy;
    this.applyTransform();
    this.positionNodebar();
  }

  /** 点链接时记下节点与当前尺寸：接下来一会儿里画布真正变窄或变矮（分屏打开了笔记），把它带回视野 */
  private linkNode: { id: string; until: number; w: number; h: number } | null = null;
  private keepLinkNode(node: MindNode): void {
    this.clearViewAnchor();
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    if (w <= 0 || h <= 0) {
      this.linkNode = null;
      return;
    }
    this.linkNode = { id: node.id, until: performance.now() + 1500, w, h };
  }

  /** 触发宿主打开链接：取消待执行的单击居中、作废初始恢复锚点；节点内链接另记下节点以便新分屏盖住时带回视野 */
  private openHostLink(href: string, internal: boolean, ev: MouseEvent, node?: MindNode): void {
    this.cancelTapCenter();
    this.clearViewAnchor();
    if (node) this.keepLinkNode(node);
    this.opts.host?.openLink?.(href, internal, ev);
  }

  /** 节点不完整在画面里就挪到中间（分屏后左边只剩一半宽，挪最小距离会贴在边上）；隐藏为 0×0 或未变窄变矮时不动 */
  private revealLinkNode(node: MindNode, link: { w: number; h: number }): void {
    const p = this.layout?.placed.get(node.id);
    if (!p) return;
    const cw = this.el.clientWidth;
    const ch = this.el.clientHeight;
    if (cw <= 0 || ch <= 0 || (cw >= link.w && ch >= link.h)) return;
    const x1 = this.tx + p.x * this.k;
    const x2 = this.tx + (p.x + p.w) * this.k;
    const y1 = this.ty + p.y * this.k;
    const y2 = this.ty + (p.y + p.h) * this.k;
    if (x1 >= 0 && y1 >= 0 && x2 <= cw && y2 <= ch) return;
    this.centerOn(node, true);
    this.positionNodebar();
  }

  /** smooth：约 0.2 秒平滑移过去（中途用户自己平移、缩放了就停下，不和他抢） */
  /**
   * 大纲里点到的节点往哪边靠（zhiqiang 2026-12-09：向右的图每次居中，右边的子节点被挤出去、左边空一大块）：
   * 分支朝右的靠左放、朝左的靠右、朝下的靠上、朝上的靠下，另一个方向居中；
   * 中心主题、鱼骨图、自由主题里没有明确的「往一边长」，照旧居中；时间轴横向的靠左、纵向的按分支方向（#78）
   */
  private edgeFor(node: MindNode): "left" | "right" | "top" | "bottom" | null {
    if (!node.parent) return null;
    for (let c: MindNode | null = node; c?.parent; c = c.parent) if (c.float && !c.parent.parent) return null;
    const { structure } = ownerStructure(node, this.baseStructure());
    if (structure.startsWith("fishbone")) return null;
    // 框图里面不往哪一边长；分支的根照它挂在父节点哪边算
    const panel = this.layout?.placed.get(node.id)?.panel;
    if (panel && panel.root !== node.id) return null;
    // 横向时间轴整张图沿主轴往右长，分支也是往右下缩进：都靠左放（#78）；纵向的按各自分支朝哪边，和逻辑图一样
    if (structure === "timeline-h" || structure === "timeline-h-alt") return "left";
    const side = this.layout?.placed.get(node.id)?.side;
    if (side === "right" || side === "tree") return "left";
    if (side === "left") return "right";
    if (side === "down") return "top";
    if (side === "up" || side === "tree-up") return "bottom";
    return null;
  }

  clearLinkNode(): void {
    this.linkNode = null;
  }

  closeViewPopover(): void {
    if (this.popover && !this.isPopoverEditing()) this.closePopover();
  }

  /** 大纲点击 / 方向键定位：edge 时按分支方向靠边放（见 edgeFor，设置 outlineReveal），否则居中 */
  revealFromOutline(node: MindNode, edge: boolean, unfold = false): void {
    const origin = this.captureJumpSpot();
    if (unfold) this.unfoldAncestors(node);
    this.select(node);
    this.centerOn(node, false, edge);
    this.recordJumpIfMoved(origin);
  }

  /** box：居中的是这个外框、普通概要或跨分支概要，不是节点（node 是它的起始节点） */
  centerOn(node: MindNode, smooth = false, toEdge = false, box?: RelHolder): void {
    const targetBounds = (): Bounds | undefined => {
      if (!this.layout) return undefined;
      if (box) {
        const framed = this.layout.boxes.find((b) => b.start === node && (b.frame ? node.frame : node.box) === box);
        if (framed) return framed;
        if (node.summary && !node.summary.topic && node.summary === box) {
          const sm = this.layout.summaries.find((s) => s.start === node && s.label);
          if (sm?.label) return sm.label;
        }
        if (node.xsummary === box) {
          const cx = this.layout.crosses?.find((c) => c.start === node);
          if (cx) return cx.label;
        }
      }
      return this.layout.placed.get(node.id);
    };
    if (!targetBounds()) return;
    if (this.el.clientWidth <= 0 || this.el.clientHeight <= 0) return;
    const edge = toEdge ? this.edgeFor(node) : null;
    const MARGIN = 40;
    const aim = (): { tx: number; ty: number } | null => {
      const p = targetBounds();
      if (!p) return null;
      const W = this.el.clientWidth;
      const H = this.el.clientHeight;
      if (W <= 0 || H <= 0) return null;
      const k = this.k;
      let tx = W / 2 - (p.x + p.w / 2) * k;
      let ty = H / 2 - (p.y + p.h / 2) * k;
      // 节点比留下的地方还宽 / 高时还是居中，免得一半出屏
      if (edge === "left" && p.w * k < W - 2 * MARGIN) tx = MARGIN - p.x * k;
      else if (edge === "right" && p.w * k < W - 2 * MARGIN) tx = W - MARGIN - (p.x + p.w) * k;
      else if (edge === "top" && p.h * k < H - 2 * MARGIN) ty = MARGIN - p.y * k;
      else if (edge === "bottom" && p.h * k < H - 2 * MARGIN) ty = H - MARGIN - (p.y + p.h) * k;
      return { tx, ty };
    };
    const first = aim();
    if (!first) return;
    let { tx, ty } = first;
    this.stopPanAnim();
    if (!smooth || (Math.abs(tx - this.tx) < 1 && Math.abs(ty - this.ty) < 1)) {
      this.tx = tx;
      this.ty = ty;
      this.applyTransform();
      return;
    }
    // 大图：先把路上要用的节点建好（重新排版了终点重算）
    if (this.prepareFlight({ k: this.k, tx, ty }) && targetBounds()) {
      const next = aim();
      if (!next) return;
      ({ tx, ty } = next);
    }
    const win = this.el.win;
    const sx = this.tx;
    const sy = this.ty;
    const k = this.k;
    // 上一帧设到的位置：和现在对不上，说明别处动过视口（拖动画布、滚轮、缩放），就停下
    let last = { tx: sx, ty: sy };
    const start = performance.now();
    const step = (now: number) => {
      if (this.tx !== last.tx || this.ty !== last.ty || this.k !== k) {
        this.panAnim = null;
        return;
      }
      const t = Math.min(1, (now - start) / 200);
      const e = 1 - Math.pow(1 - t, 3);
      this.tx = sx + (tx - sx) * e;
      this.ty = sy + (ty - sy) * e;
      last = { tx: this.tx, ty: this.ty };
      this.applyTransform();
      this.panAnim = t < 1 ? win.requestAnimationFrame(step) : null;
      if (this.panAnim === null) this.landFlight();
    };
    this.panAnim = win.requestAnimationFrame(step);
  }

  private panAnim: number | null = null;
  private tapCenter: number | null = null;

  private stopPanAnim(): void {
    if (this.panAnim !== null) this.el.win.cancelAnimationFrame(this.panAnim);
    this.panAnim = null;
  }

  /** 选中变了以后把它带进视野：设置开了「选中节点时自动居中」就平滑移到中间，否则出了视野才挪最小距离 */
  private followSelection(node: MindNode | null): void {
    if (node && this.opts.centerOnSelect?.()) this.centerOn(node, true);
    else this.ensureVisible(node);
  }

  /** 单击选中后的居中等双击间隔过了再做；期间又按下了（双击、拖动）就取消 */
  private scheduleTapCenter(node: MindNode): void {
    this.cancelTapCenter();
    this.tapCenter = this.el.win.setTimeout(() => {
      this.tapCenter = null;
      if (this.primary === node && this.selected.size === 1 && !this.editing) this.centerOn(node, true);
    }, 350);
  }

  private cancelTapCenter(): void {
    if (this.tapCenter !== null) this.el.win.clearTimeout(this.tapCenter);
    this.tapCenter = null;
  }

  // ---------- 剪贴板 ----------

  /** 选区里去掉被其他选中节点包含的，按文档顺序排列 */
  private topLevelSelection(): MindNode[] {
    const all = [...this.selected];
    const tops = all.filter((n) => n.parent && !all.some((o) => o !== n && isAncestor(o, n)));
    const key = (n: MindNode) => pathOf(n).split("/").map((x) => Number(x));
    return tops.sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      for (let i = 0; i < Math.max(ka.length, kb.length); i++) {
        const d = (ka[i] ?? -1) - (kb[i] ?? -1);
        if (d) return d;
      }
      return 0;
    });
  }

  /** 把选中的子树写成缩进列表放进剪贴板，返回文本；没有选中返回 null */
  copySelection(cut = false): string | null {
    const nodes = this.topLevelSelection();
    if (!nodes.length) return null;
    const text = cut ? nodes.map((n) => subtreeToList(n, "\t", false, undefined, true)).join("") : serializeCopiedNodes(nodes);
    this.clipboardText = text;
    // 设置里打开「复制时去掉脑图标记」：剪贴板里放干净的 Markdown，带标记的完整版记在本地，
    // 粘回脑图时认出是同一份就用完整版，宽度、标注这些不丢
    const plain = this.opts.copyPlain?.() ? nodes.map((n) => subtreeToList(n, "\t", true)).join("") : text;
    // 编辑节点文字时粘贴：只要复制的这几个节点自己的文字（不带子节点），不要列表的「- 」和标记
    lastCopy = { plain, full: text, titles: nodes.map((n) => n.text) };
    void navigator.clipboard?.writeText(plain).catch(() => undefined);
    return plain;
  }

  /**
   * 编辑节点文字时粘贴的文字：剪贴板里是刚复制的节点，换成这几个节点自己的文字（不带子节点，多个节点一行一个）；
   * 是一行列表项（「- 文字」，比如重启后剪贴板里还留着的节点）就去掉列表符号。别的照常粘，返回 null
   */
  private nodePasteText(clip: string): string | null {
    const text = clip.replace(/\r/g, "");
    if (lastCopy && (text === lastCopy.plain || text === lastCopy.full)) return lastCopy.titles.map((t) => this.toEdit(t)).join("\n");
    const one = /^[ \t]*[-*+][ \t]+(?:\[[ xX]\][ \t]+)?(.*?)\s*$/.exec(text.replace(/\n+$/, ""));
    const title = one?.[1].replace(MARKER_RE, "");
    return title ? this.toEdit(title) : null;
  }

  cutSelection(): void {
    if (!this.opts.editable) return;
    if (this.copySelection(true)) this.deleteSelected();
  }

  async pasteFromClipboard(): Promise<void> {
    if (!this.opts.editable || !this.doc) return;
    // 右键菜单、工具栏的「粘贴」不经过 paste 事件，得自己读剪贴板：有图片按图片插入，和 ⌘V 一样
    const images = await this.clipboardImages();
    if (images.length) {
      await this.insertImageFiles(images, this.pasteTarget());
      return;
    }
    let text = "";
    try {
      text = await navigator.clipboard.readText();
    } catch {
      text = this.clipboardText;
    }
    if (!text.trim()) text = this.clipboardText;
    this.pasteText(text);
  }

  /** 剪贴板里的图片（截图、网页上复制的图片）；读不了（没权限、旧系统）就当没有 */
  private async clipboardImages(): Promise<File[]> {
    const files: File[] = [];
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (!type) continue;
        const blob = await item.getType(type);
        files.push(new File([blob], "image.png", { type }));
      }
    } catch {
      // ignore
    }
    return files;
  }

  /** 剪切的节点带着块 id：第一次粘贴原样留着（链接还指得到），再粘一份时图里已经有了，就去掉 */
  private dropTakenBlockIds(nodes: MindNode[]): void {
    const taken = new Set<string>();
    if (this.doc) walkAll(this.doc.root, (n) => n.blockId && taken.add(n.blockId.toLowerCase()));
    for (const top of nodes) walkAll(top, (n) => n.blockId && taken.has(n.blockId.toLowerCase()) && (n.blockId = undefined));
  }

  /** 把文本解析成节点挂到当前节点下（无选中则挂到根） */
  /**
   * 剪贴板文字粘成选中节点的子节点。select：选中粘进来的节点（平常的粘贴）；
   * 不选（PDF 自动摘录）时选中留在原节点上，接着摘的还加到它下面，只把新节点挪进视野。粘进了东西返回 true
   */
  pasteText(text: string, select = true): boolean {
    if (!this.opts.editable || !this.doc) return false;
    if (lastCopy && lastCopy.plain !== lastCopy.full && text.replace(/\r/g, "") === lastCopy.plain) text = lastCopy.full;
    // 只有一张 Markdown 表格：建成一个表格子节点（列宽、合并这些设置照样带着），不再每行一个节点
    const table = pastedTable(text);
    if (table !== null) {
      this.insertTableChild(this.pasteTarget() ?? this.doc.root, table, select);
      return true;
    }
    const nodes = parseClipboard(text);
    if (!nodes.length) return false;
    if (this.editing) this.commitEdit();
    this.remapPastedAnchors(nodes);
    this.dropTakenBlockIds(nodes);
    const target = this.pasteTarget() ?? this.doc.root;
    if (target.folded) target.folded = false;
    for (const n of nodes) attachSubtree(n, target, this.doc.style);
    if (select) {
      this.select(null);
      nodes.forEach((n, i) => this.select(n, i === 0 ? "replace" : "add"));
    }
    this.render();
    if (!select) this.ensureVisible(nodes[nodes.length - 1]);
    this.notify();
    // 只粘了一个网页地址：和编辑时粘贴一样，设置里开着就去抓标题，抓到后把节点换成 [标题](网址)
    if (select && nodes.length === 1 && !nodes[0].children.length && isWebUrl(text) && nodes[0].text === text.trim()) this.titlePastedUrl(nodes[0]);
    return true;
  }

  /** 节点还挂在当前这张图上（没被删、文件没整个重新载入；含概要主题及其子树） */
  private inDoc(node: MindNode): boolean {
    return !!this.doc && isNodeInDoc(this.doc.root, node);
  }

  private titlePastedUrl(node: MindNode): void {
    const url = node.text;
    const pending = this.linkTitle(url);
    if (!pending) return;
    void pending.then((title) => {
      // 等标题的这一会儿节点可能被删了、改过字或正在编辑：那就不动
      if (!title || !this.doc || node.text !== url || !this.inDoc(node) || this.editing === node) return;
      node.text = `[${title.replace(/[[\]]/g, "")}](${linkDestination(url) ?? url})`;
      this.render();
      this.notify();
    });
  }

  // ---------- 节点 ⇄ 笔记 ----------

  private extracting = false;

  canExtractBranch(node: MindNode | null = this.primary): boolean {
    return (
      extractBranchProblem({
        editable: this.opts.editable,
        locked: this.locked,
        supported: !!this.opts.host?.extractBranch,
        selectedCount: node && this.selected.has(node) ? this.selected.size : node ? 1 : 0,
        node,
      }) === null
    );
  }

  async extractSelectedBranch(): Promise<void> {
    if (this.editing) this.commitEdit();
    if (!this.primary) return;
    await this.extractBranch(this.primary);
  }

  async extractBranch(node: MindNode): Promise<void> {
    if (this.editing) this.commitEdit();
    const doc = this.doc;
    const host = this.opts.host?.extractBranch;
    if (!doc || !host || this.extracting) return;
    const selectedCount = this.selected.has(node) ? this.selected.size : 1;
    if (
      extractBranchProblem({
        editable: this.opts.editable,
        locked: this.locked,
        supported: true,
        selectedCount,
        node,
      }) !== null
    ) {
      return;
    }
    this.extracting = true;
    try {
      const res = await host({ node, doc, sourceFrontmatter: doc.frontmatter });
      if (!res) return;
      const stillAttached = (() => {
        let cur: MindNode | null = node;
        while (cur?.parent) cur = cur.parent;
        return cur === doc.root;
      })();
      const usable = this.doc === doc && this.opts.editable && !this.locked && stillAttached;
      if (usable && res.action !== "keep") {
        const applied = applyOriginalAfterExtract(doc, node, res.action, res.linkText, {
          retargetCrosses: (victims) => this.retargetCrosses(victims, false),
        });
        if (applied.changed) {
          this.select(applied.nextSelected);
          this.render();
          this.notify();
        }
      }
      // 弹窗开着时别处改了这篇笔记：手里的是旧节点，原分支没法处理，要说清楚
      this.opts.host?.notice?.(t(usable || res.action === "keep" ? "notice.extracted" : "notice.extractedKept", { path: res.path }));
      await res.open();
    } finally {
      this.extracting = false;
    }
  }

  /** 焦点在备注里：选中的字变成 [字]()，光标停在括号里 */
  private linkInNote(): boolean {
    const active = this.el.ownerDocument.activeElement;
    if (active && this.el.contains(active) && linkInLiveNote(active)) return true;
    const ta = active as HTMLTextAreaElement | null;
    if (ta?.tagName !== "TEXTAREA" || !this.popover?.contains(ta)) return false;
    const { selectionStart: from, selectionEnd: to } = ta;
    const link = `[${ta.value.slice(from, to)}]()`;
    // 走 insertText 才留在输入框自己的撤销记录里
    if (!this.el.ownerDocument.execCommand("insertText", false, link)) {
      ta.setRangeText(link, from, to);
      ta.dispatchEvent(new Event("input"));
    }
    const caret = to > from ? from + link.length - 1 : from + 1;
    ta.setSelectionRange(caret, caret);
    return true;
  }

  /** 已链接：弹菜单（打开 / 取消链接）；未链接：挑一篇笔记或新建，把标签变成 [[笔记|原文]] */
  async linkSelectedToNote(): Promise<void> {
    // 焦点在表格里（节点表格或备注表格）：交给表格自己处理，不误弹外层节点链接框
    const tbl = this.activeTableEditor();
    if (tbl) {
      if (!tbl.readonly) tbl.ed.formatCommand("link");
      return;
    }
    if (this.linkInNote()) return;
    // 正在编辑：链接选中的那段字（没选中就是整个节点）。⌘K 绑在命令上时也走这里
    if (this.editing) return this.linkEditSelection();
    const node = this.primary;
    if (!node || !this.opts.editable || this.linkMenu || this.linking) return;
    const link = wikilinkOf(node.text);
    if (link) {
      const anchor = this.nodebar?.querySelector<HTMLElement>('.mm-tool[data-tool="link"]') ?? this.els.get(node.id);
      if (!anchor) return;
      this.linkMenu = this.buildMenu(
        [
          { label: t("menu.openLink", { target: link.target }), run: () => this.openHostLink(link.target, true, new MouseEvent("click")) },
          { label: t("menu.unlink"), run: () => this.unlinkNote(node) },
        ],
        anchor,
        () => {
          this.linkMenu?.remove();
          this.linkMenu = null;
        },
      );
      return;
    }
    const suggested = plainText(node.text).replace(/[\\/:*?"<>|#^[\]]/g, " ").trim() || t("canvas.untitled");
    this.clearViewAnchor();
    this.linking = true;
    let name: string | null | undefined;
    try {
      name = await this.opts.host?.pickNote?.(suggested);
    } finally {
      this.linking = false;
    }
    if (!name) return;
    this.applyNoteLink(node, name);
  }

  private textColorMenu: HTMLElement | null = null;

  /** 选中节点的整段文字现在是什么颜色：都一样就返回它，没颜色返回 ""，不一样返回 null */
  private wholeTextColor(): string | null {
    const colors = new Set<string>();
    for (const n of this.selected) colors.add(wholeColorOf(n.text) ?? (/<span style="color/.test(n.text) ? "?" : ""));
    return colors.size === 1 ? [...colors][0] : null;
  }

  /** 选中的节点整段文字上色（color 为空串 = 去掉文字颜色），原来局部的文字颜色统一换掉 */
  setTextColorOnSelected(color: string): void {
    this.formatText(color ? { kind: "color", color } : { kind: "nocolor" });
  }

  private readonly localColors: Record<string, string> = {};
  private readonly localRecent: Record<string, string[]> = {};
  private colorMemory(): ColorMemory {
    return (
      this.opts.colorMemory ?? {
        last: (k) => this.localColors[k] ?? null,
        recent: (k) => this.localRecent[k] ?? [],
        remember: (k, c) => {
          this.localColors[k] = c;
          this.localRecent[k] = [c, ...(this.localRecent[k] ?? []).filter((x) => x !== c)].slice(0, 8);
        },
      }
    );
  }

  /** 颜色按钮色条上的颜色：上次用的，没有就是常用的第一个（荧光笔再没有就是主题高亮） */
  private currentColor(kind: "text" | "bg"): string | null {
    const common = (kind === "text" ? this.opts.textColors?.() : this.opts.highlightColors?.()) ?? [];
    return this.colorMemory().last(kind) ?? common[0] ?? (kind === "bg" ? THEME_HIGHLIGHT : null);
  }

  /**
   * 用文件名当中心主题（笔记里没有唯一的一级标题）时，它在笔记里没有自己的一行，颜色、宽度、标注、文字大小、
   * 关联线这些 %%标记%% 没处写，设了也存不下、切换视图就没了。这些设置对它禁用，点了提示加一级标题
   */
  private isFileRoot(n: MindNode | null | undefined): boolean {
    return !!n && !!this.doc && n === this.doc.root && !this.doc.rootFromHeading;
  }

  /** 图片放到文字的上 / 下 / 左 / 右（#84）：上下只换先后，左右另记 img=side */
  setImagePos(node: MindNode, pos: ImagePos): void {
    if (!this.opts.editable || this.isFileRoot(node)) return;
    const next = withImagePos(node.text, pos);
    if (!next || (next.text === node.text && !!node.imgSide === next.side)) return;
    node.text = next.text;
    node.imgSide = next.side || undefined;
    this.render();
    this.notify();
  }

  /** 「显示任务汇总」有没有意义：任务完成度开着（不在背诵里）、节点自己不是任务、子树里有任务 */
  private canSumProgress(node: MindNode): boolean {
    if (this.recite || (this.opts.taskProgress?.() ?? "off") === "off" || taskState(node.text)) return false;
    const has = (n: MindNode): boolean => n.children.some((c) => !!taskState(c.text) || has(c));
    return has(node);
  }

  /** 右键「显示任务汇总」：写 / 去掉 %%progress%%（#91）。多选时跟着点的那个节点一起开或关 */
  private toggleSumProgress(node: MindNode): void {
    if (!this.opts.editable || this.isFileRoot(node)) return;
    const on = !node.progress;
    const group = this.selected.size > 1 && this.selected.has(node) ? [...this.selected] : [node];
    for (const n of group) if (!this.isFileRoot(n) && (!on || this.canSumProgress(n))) n.progress = on || undefined;
    this.render();
    this.notify();
  }

  private fileRootNotice(): void {
    this.opts.host?.notice?.(t("why.fileRoot"));
  }

  /** 能改文字大小的选中节点：用文件名当中心主题时存不下（见 isFileRoot） */
  private textScaleTargets(): MindNode[] {
    return [...this.selected].filter((n) => !this.isFileRoot(n));
  }

  /** 选中节点的文字大小：都一样就返回它（没设过是 1），不一样返回 null */
  private wholeTextScale(): number | null {
    const sizes = new Set(this.textScaleTargets().map((n) => n.textScale ?? 1));
    return sizes.size === 1 ? [...sizes][0] : null;
  }

  /** 选中节点的文字大小（相对主题字号的倍数，1 = 正常），子节点不变 */
  private setTextScale(scale: number): void {
    const nodes = this.textScaleTargets();
    if (!this.opts.editable || !nodes.length || this.wholeTextScale() === scale) return;
    for (const n of nodes) n.textScale = scale === 1 ? undefined : scale;
    this.render();
    this.notify();
  }

  /** 边框颜色名换成算好的 CSS 颜色（菜单在脑图外面，拿不到 --mm-bc-* 变量） */
  private borderSwatchCss(c: string): string {
    if (c.startsWith("#") || !(COLOR_NAMES as readonly string[]).includes(c)) return c;
    return getComputedStyle(this.el).getPropertyValue(`--mm-bc-${c}`).trim() || c;
  }

  private rememberBorderColor(c: string): void {
    this.recentBorderColors = pushRecent(this.recentBorderColors, c);
  }

  private setBorderDefault(): void {
    const nodes = this.textScaleTargets();
    if (!this.opts.editable || !nodes.length) return;
    let changed = false;
    for (const n of nodes) {
      if (n.borderStyle !== undefined || n.borderColor !== undefined || n.borderWidth !== undefined) {
        n.borderStyle = undefined;
        n.borderColor = undefined;
        n.borderWidth = undefined;
        changed = true;
      }
    }
    if (!changed) return;
    this.render();
    this.notify();
  }

  private setBorderNone(): void {
    const nodes = this.textScaleTargets();
    if (!this.opts.editable || !nodes.length) return;
    let changed = false;
    for (const n of nodes) {
      if (n.borderStyle !== "none" || n.borderColor !== undefined || n.borderWidth !== undefined) {
        n.borderStyle = "none";
        n.borderColor = undefined;
        n.borderWidth = undefined;
        changed = true;
      }
    }
    if (!changed) return;
    this.render();
    this.notify();
  }

  private setBorderStyle(style: "solid" | "dashed"): void {
    const nodes = this.textScaleTargets();
    if (!this.opts.editable || !nodes.length) return;
    let changed = false;
    for (const n of nodes) {
      const next = style === "solid" && (n.borderColor || n.borderWidth) ? undefined : style;
      if (n.borderStyle !== next) {
        n.borderStyle = next;
        changed = true;
      }
    }
    if (!changed) return;
    this.render();
    this.notify();
  }

  private setBorderWidth(width: number): void {
    const nodes = this.textScaleTargets();
    if (!this.opts.editable || !nodes.length) return;
    let changed = false;
    for (const n of nodes) {
      const nextStyle = n.borderStyle === "none" ? undefined : n.borderStyle;
      if (n.borderStyle !== nextStyle) {
        n.borderStyle = nextStyle;
        changed = true;
      }
      const nextWidth = width === DEFAULT_BORDER_WIDTH && (n.borderColor || nextStyle) ? undefined : width;
      if (n.borderWidth !== nextWidth) {
        n.borderWidth = nextWidth;
        changed = true;
      }
    }
    if (!changed) return;
    this.render();
    this.notify();
  }

  private applyBorderColorTo(nodes: MindNode[], color: string | null): void {
    if (!this.opts.editable || !nodes.length) return;
    let changed = false;
    for (const n of nodes) {
      if (color === null) {
        if (n.borderColor !== undefined) {
          n.borderColor = undefined;
          changed = true;
        }
      } else {
        if (n.borderStyle === "none") {
          n.borderStyle = undefined;
          changed = true;
        }
        if (n.borderColor !== color) {
          n.borderColor = color;
          changed = true;
        }
      }
    }
    if (!changed) return;
    this.render();
    this.notify();
  }

  private setBorderColor(color: string | null): void {
    this.applyBorderColorTo(this.textScaleTargets(), color);
  }

  private borderState(targets: MindNode[]) {
    const allDefault = targets.every((n) => !n.borderStyle && !n.borderColor && !n.borderWidth);
    const allNone = targets.every((n) => n.borderStyle === "none");
    const allActive = targets.every((n) => !!(n.borderStyle || n.borderColor || n.borderWidth) && n.borderStyle !== "none");
    const styles = allActive ? new Set(targets.map((n) => n.borderStyle ?? "solid")) : null;
    const wholeStyle = styles?.size === 1 ? [...styles][0] : null;
    const widths = allActive ? new Set(targets.map((n) => n.borderWidth ?? DEFAULT_BORDER_WIDTH)) : null;
    const wholeWidth = widths?.size === 1 ? [...widths][0] : null;
    const colors = allActive ? new Set(targets.map((n) => n.borderColor ?? "")) : null;
    const wholeColor = colors?.size === 1 ? [...colors][0] : null;
    return { allDefault, allNone, allActive, wholeStyle, wholeWidth, wholeColor };
  }

  private paintBorderTool(): void {
    const btn = this.nodebar?.querySelector<HTMLElement>('.mm-tool[data-tool="nodeBorder"]');
    if (!btn) return;
    const targets = this.textScaleTargets();
    const { allActive, wholeColor } = targets.length ? this.borderState(targets) : { allActive: false, wholeColor: null };
    if (allActive && wholeColor) {
      const css = (COLOR_NAMES as readonly string[]).includes(wholeColor) ? `var(--mm-bc-${wholeColor})` : wholeColor;
      btn.style.setProperty("--mm-nb-btn-color", css);
      btn.classList.add("has-border-color");
    } else {
      btn.style.removeProperty("--mm-nb-btn-color");
      btn.classList.remove("has-border-color");
    }
  }

  private openBorderColorPalette(node: MindNode, anchorEl?: HTMLElement): void {
    this.textColorMenu?.remove();
    this.textColorMenu = null;
    const targets = this.textScaleTargets();
    if (!this.opts.editable || !targets.length) return this.fileRootNotice();
    const current = targets.every((n) => n.borderStyle !== "none" && !!n.borderColor) && new Set(targets.map((n) => n.borderColor)).size === 1
      ? targets[0].borderColor
      : undefined;
    let close = () => undefined as void;
    const pal = createPalette(this.el.ownerDocument, {
      text: paletteText(),
      current,
      common: this.nodeColors(),
      recent: this.recentBorderColors,
      alpha: false,
      defaultAlpha: 100,
      paint: (b, c) => {
        b.style.background = (COLOR_NAMES as readonly string[]).includes(c) ? `var(--mm-bc-${c}, ${c})` : c;
      },
      label: (c) => colorLabel(c),
      noneLabel: t("canvas.defaultBorderColor"),
      onPick: (c) => {
        close();
        if (c !== null) this.rememberBorderColor(c);
        this.applyBorderColorTo(targets, c);
        this.el.focus({ preventScroll: true });
      },
      onCustom: () => (c) => {
        this.rememberBorderColor(c);
        this.applyBorderColorTo(targets, c);
        this.el.focus({ preventScroll: true });
      },
      tip: (b, text) => this.tip(b, text),
    });
    pal.dataset.kind = "border";
    pal.classList.add("mm-node-palette", "mm-border-palette");
    const anchor = anchorEl ?? this.els.get(node.id) ?? (this.primary ? this.els.get(this.primary.id) : null);
    if (anchor) {
      close = this.showNodePanel(pal, anchor);
      return;
    }
    this.el.append(pal);
    pal.style.left = `${Math.max(4, Math.round((this.el.clientWidth - pal.offsetWidth) / 2))}px`;
    pal.style.top = `${Math.max(4, Math.round((this.el.clientHeight - pal.offsetHeight) / 2))}px`;
    const cleanup = this.dismissOnOutside(pal, () => close());
    close = () => {
      pal.remove();
      if (this.textColorMenu === pal) this.textColorMenu = null;
      cleanup();
    };
    this.textColorMenu = pal;
  }

  private borderMenuEntries(node: MindNode): MenuEntry[] {
    const targets = this.textScaleTargets();
    const { allDefault, allNone, wholeStyle, wholeWidth, wholeColor } = this.borderState(targets);
    return [
      { title: t("menu.borderDefault"), icon: "rotate-ccw", checked: allDefault, run: () => this.setBorderDefault() },
      { title: t("menu.borderNone"), icon: "circle-off", checked: allNone, run: () => this.setBorderNone() },
      { separator: true },
      {
        title: t("menu.borderColor"),
        icon: "palette",
        submenu: [
          { title: t("canvas.defaultBorderColor"), icon: "circle-off", checked: wholeColor === "", run: () => this.setBorderColor(null) },
          ...this.nodeColors().map((c): MenuEntry => ({
            title: colorLabel(c),
            icon: "circle",
            swatch: this.borderSwatchCss(c),
            checked: wholeColor === c,
            run: () => this.setBorderColor(c),
          })),
          { separator: true },
          { title: t("menu.borderColorMore"), icon: "pipette", run: () => this.openBorderColorPalette(node) },
        ],
      },
      { separator: true },
      { title: t("rel.stroke.solid"), icon: "minus", checked: wholeStyle === "solid", run: () => this.setBorderStyle("solid") },
      { title: t("rel.stroke.dashed"), icon: "ellipsis", checked: wholeStyle === "dashed", run: () => this.setBorderStyle("dashed") },
      { separator: true },
      ...BORDER_WIDTHS.map((w): MenuEntry => ({
        title: t(`borderWidth.${w}` as Key),
        checked: wholeWidth === w,
        run: () => this.setBorderWidth(w),
      })),
    ];
  }

  /**
   * 「样式应用到」「宽度应用到」的目标：
   * - level：整张图（聚焦时是聚焦的分支）里和它同一层的节点
   * - branch：它下面所有节点
   * - sibling：同一父节点下的其他兄弟节点（不含自由主题）
   * 都不含它自己；概要主题、用文件名当中心主题的不算（后者存不下标记）
   */
  styleTargets(node: MindNode, scope: "level" | "branch" | "sibling"): MindNode[] {
    if (!this.doc) return [];
    const out: MindNode[] = [];
    if (scope === "branch") {
      walkMap(node, (n) => {
        if (n !== node) out.push(n);
      });
    } else if (scope === "sibling") {
      const top = this.focusRoot ?? this.doc.root;
      if (node === top || !node.parent || !isAncestor(top, node) || isSummaryTopic(node) || isFloatTopic(node)) return [];
      for (const c of node.parent.children) {
        if (c !== node && !isFloatTopic(c)) out.push(c);
      }
    } else {
      const top = this.focusRoot ?? this.doc.root;
      if (node === top || !isAncestor(top, node)) return [];
      walkMap(top, (n) => {
        if (n !== node && n.depth === node.depth) out.push(n);
      });
    }
    return out.filter((n) => !this.isFileRoot(n) && !isSummaryTopic(n));
  }

  /** 把 from 的节点颜色、整段文字颜色、文字大小原样套到 targets 上（from 没设的，targets 上也去掉）；一步撤销 */
  applyStyle(from: MindNode, targets: MindNode[]): void {
    if (!this.opts.editable || !targets.length) return;
    // 整段文字颜色：from 是局部上色（只有几个字有颜色）时不动别人的文字颜色
    const m = /^<span style="color:\s*([^";]+?)\s*;?\s*">([\s\S]*)<\/span>$/.exec(splitMarkers(from.text).rest.trim());
    const whole = m && !m[2].includes("<span") ? m[1] : /<span style="color/.test(from.text) ? null : "";
    const fmt: InlineFormat | null = whole === null ? null : whole ? { kind: "color", color: whole } : { kind: "nocolor" };
    let changed = false;
    for (const n of targets) {
      if (n.color !== from.color) {
        n.color = from.color;
        changed = true;
      }
      if (n.borderColor !== from.borderColor) {
        n.borderColor = from.borderColor;
        changed = true;
      }
      if (n.borderWidth !== from.borderWidth) {
        n.borderWidth = from.borderWidth;
        changed = true;
      }
      if (n.borderStyle !== from.borderStyle) {
        n.borderStyle = from.borderStyle;
        changed = true;
      }
      if (n.textScale !== from.textScale) {
        n.textScale = from.textScale;
        changed = true;
      }
      if (fmt && this.formatNode(n, fmt)) changed = true;
    }
    if (!changed) return;
    this.render();
    this.notify();
  }

  /** 计算「宽度应用到」的目标宽度：有手动宽度直接套用；自动宽度按当前渲染宽度取整并夹取到合法范围 */
  private resolveApplyWidth(from: MindNode): number | undefined {
    const clamp = (v: number) => Math.round(Math.max(NODE_MIN_WIDTH, Math.min(NODE_MAX_WIDTH, v)));
    if (from.width !== undefined && Number.isFinite(from.width) && from.width > 0) return clamp(from.width);
    const el = this.els?.get(from.id);
    const measured = el && el.offsetWidth > 0 ? el.offsetWidth : (this.sizes?.get(from.id)?.w ?? 0);
    if (measured > 0 && Number.isFinite(measured)) return clamp(measured);
    return undefined;
  }

  /** 把 from 的宽度套用到 targets 上（手动宽度直接套用，自动宽度按当前渲染宽度锁定为同宽）；一步撤销 */
  applyWidth(from: MindNode, targets: MindNode[]): void {
    if (!this.opts.editable || !targets.length || this.isFileRoot(from)) return;
    const width = this.resolveApplyWidth(from);
    let changed = false;
    for (const n of targets) {
      if (this.isFileRoot(n) || isSummaryTopic(n)) continue;
      if (n.width !== width) {
        n.width = width;
        changed = true;
      }
    }
    if (!changed) return;
    this.render();
    this.notify();
  }

  /** 浮动工具栏的「节点边框」紧凑面板：默认/无边框、线型、粗细、颜色 + 更多颜色色板 */
  private toggleBorderMenu(anchor: HTMLElement): void {
    const was = this.textColorMenu?.dataset.kind;
    this.textColorMenu?.remove();
    this.textColorMenu = null;
    if (was === "borderMenu" || !this.opts.editable || !this.selected.size) return;
    if (!this.textScaleTargets().length) return this.fileRootNotice();
    const menu = createDiv({ cls: "mm-palette mm-node-palette mm-border-menu", attr: { role: "group", "aria-label": t("bar.nodeBorder") } });
    menu.dataset.kind = "borderMenu";
    // 按下时不抢焦点；每次点击后把焦点还给画布，保证 ⌘Z 撤销立即可用
    menu.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    menu.addEventListener("mousedown", (ev) => ev.preventDefault());

    const refocus = () => this.el.focus({ preventScroll: true });
    const modeRow = menu.createDiv({ cls: "mm-border-row is-mode" });
    const defaultBtn = modeRow.createEl("button", { cls: "mm-border-chip", text: t("menu.borderDefault"), attr: { type: "button" } });
    defaultBtn.dataset.action = "default";
    const noneBtn = modeRow.createEl("button", { cls: "mm-border-chip", text: t("menu.borderNone"), attr: { type: "button" } });
    noneBtn.dataset.action = "none";

    const styleRow = menu.createDiv({ cls: "mm-border-row" });
    styleRow.createSpan({ cls: "mm-border-label", text: t("border.style") });
    const styleChips = styleRow.createDiv({ cls: "mm-border-chips" });
    const styleBtns = (["solid", "dashed"] as const).map((s) => {
      const b = styleChips.createEl("button", { cls: "mm-border-chip", attr: { type: "button" } });
      b.dataset.style = s;
      b.createSpan({ cls: `mm-border-line is-${s}` });
      b.createSpan({ text: t(`rel.stroke.${s}`) });
      return { style: s, el: b };
    });

    const widthRow = menu.createDiv({ cls: "mm-border-row" });
    widthRow.createSpan({ cls: "mm-border-label", text: t("border.width") });
    const widthChips = widthRow.createDiv({ cls: "mm-border-chips" });
    const widthBtns = BORDER_WIDTHS.map((w) => {
      const b = widthChips.createEl("button", { cls: "mm-border-chip", text: `${w}px`, attr: { type: "button" } });
      b.dataset.width = String(w);
      this.tip(b, t(`borderWidth.${w}` as Key));
      return { width: w, el: b };
    });

    const colorRow = menu.createDiv({ cls: "mm-border-row is-colors" });
    colorRow.createSpan({ cls: "mm-border-label", text: t("menu.borderColor") });
    const swatches = colorRow.createDiv({ cls: "mm-border-swatches" });
    const colorBtns: { color: string; el: HTMLElement }[] = [];
    const addSwatch = (color: string | null) => {
      const b = swatches.createEl("button", { cls: "mm-palette-swatch", attr: { type: "button" } });
      const key = color ?? "";
      b.dataset.color = key;
      const title = color ? colorLabel(color) : t("canvas.defaultBorderColor");
      b.setAttribute("aria-label", title);
      this.tip(b, title);
      if (!color) b.classList.add("is-none");
      else b.style.background = (COLOR_NAMES as readonly string[]).includes(color) ? `var(--mm-bc-${color}, ${color})` : color;
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.setBorderColor(color);
        sync();
        refocus();
      });
      colorBtns.push({ color: key, el: b });
    };
    addSwatch(null);
    for (const c of this.nodeColors()) addSwatch(c);
    const moreBtn = swatches.createEl("button", { cls: "mm-border-more", text: "···", attr: { type: "button" } });
    moreBtn.dataset.action = "more-colors";
    moreBtn.setAttribute("aria-label", t("menu.borderColorMore"));
    this.tip(moreBtn, t("menu.borderColorMore"));

    const setActive = (el: HTMLElement, on: boolean) => {
      el.classList.toggle("is-current", on);
      el.setAttribute("aria-pressed", String(on));
    };
    const sync = () => {
      const st = this.borderState(this.textScaleTargets());
      setActive(defaultBtn, st.allDefault);
      setActive(noneBtn, st.allNone);
      for (const x of styleBtns) setActive(x.el, st.wholeStyle === x.style);
      for (const x of widthBtns) setActive(x.el, st.wholeWidth === x.width);
      for (const x of colorBtns) setActive(x.el, st.wholeColor === x.color);
      this.paintBorderTool();
    };

    defaultBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.setBorderDefault();
      sync();
      refocus();
    });
    noneBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.setBorderNone();
      sync();
      refocus();
    });
    for (const x of styleBtns) {
      x.el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.setBorderStyle(x.style);
        sync();
        refocus();
      });
    }
    for (const x of widthBtns) {
      x.el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.setBorderWidth(x.width);
        sync();
        refocus();
      });
    }
    const close = this.showNodePanel(menu, anchor, anchor);
    moreBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      close();
      if (this.primary) this.openBorderColorPalette(this.primary, anchor);
    });
    sync();
  }

  /** 浮动工具栏的「文字大小」：一排大小不同的 A，点一个就换，再点按钮收起 */
  private toggleSizeMenu(anchor: HTMLElement): void {
    const was = this.textColorMenu?.dataset.kind;
    this.textColorMenu?.remove();
    this.textColorMenu = null;
    if (was === "size" || !this.opts.editable || !this.selected.size) return;
    if (!this.textScaleTargets().length) {
      this.opts.host?.notice?.(t("why.fileRootSize"));
      return;
    }
    const now = this.wholeTextScale();
    const menu = createDiv({ cls: "mm-palette mm-node-palette mm-size-menu", attr: { role: "group", "aria-label": t("menu.fontSize") } });
    menu.dataset.kind = "size";
    // 按下时不抢焦点（和色板一样）；选完把焦点还给画布：面板一收，焦点会掉到 body 上，接着按 ⌘Z 就没反应
    menu.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    menu.addEventListener("mousedown", (ev) => ev.preventDefault());
    for (const v of FONT_SIZES) {
      const b = menu.createEl("button", { cls: "mm-size-chip", text: "A", attr: { type: "button", "aria-pressed": String(now === v) } });
      b.setCssProps({ "--mm-chip": String(v) });
      b.classList.toggle("is-current", now === v);
      this.tip(b, t(`fontSize.${v}`));
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        close();
        this.setTextScale(v);
        this.el.focus({ preventScroll: true });
      });
    }
    // 再点一下按钮由按钮自己收起
    const close = this.showNodePanel(menu, anchor, anchor);
  }

  /** 选中节点时的色板：文字颜色、荧光笔作用于整个节点的文字，节点颜色改节点的颜色 */
  private toggleColorPalette(kind: ColorKind, anchor: HTMLElement): void {
    const was = this.textColorMenu?.dataset.kind;
    this.textColorMenu?.remove();
    this.textColorMenu = null;
    if (was === kind || !this.opts.editable || !this.selected.size) return;
    if (kind === "node" && !this.textScaleTargets().length) return this.fileRootNotice();
    const mem = this.colorMemory();
    const common = kind === "node" ? this.nodeColors() : ((kind === "text" ? this.opts.textColors?.() : this.opts.highlightColors?.()) ?? []);
    const pick = (c: string | null) => {
      close();
      if (c !== null && !(kind === "node" && c === NO_FILL)) mem.remember(kind, c);
      if (kind === "node") this.applyColor(c);
      else {
        this.formatText(colorFormat(kind, c));
        refreshColorSplit(anchor);
      }
    };
    const pal = createPalette(this.el.ownerDocument, {
      text: paletteText(),
      common,
      recent: mem.recent(kind),
      alpha: kind !== "node",
      defaultAlpha: kind === "bg" ? 60 : 100,
      paint: (b, c) => paintColor(b, c, kind),
      label: (c) => (kind === "node" ? colorLabel(c) : colorTitle(c, kind)),
      noneLabel: kind === "text" ? t("palette.noText") : kind === "bg" ? t("palette.noHighlight") : t("canvas.themeColor"),
      extras:
        kind === "bg" && !common.includes(THEME_HIGHLIGHT)
          ? [{ value: THEME_HIGHLIGHT, label: t("palette.themeHighlight"), paint: (b) => paintColor(b, THEME_HIGHLIGHT, "bg") }]
          : kind === "node"
            ? [{ value: NO_FILL, label: t("canvas.noFill"), paint: (b) => b.classList.add("is-none") }]
            : [],
      onPick: pick,
      tip: (b, text) => this.tip(b, text),
    });
    // 节点颜色的第一格是「主题默认色」：画成主题的底色，划掉的那个样子留给后面的「无背景」
    const first = kind === "node" ? pal.querySelector<HTMLElement>(".mm-palette-swatch.is-none") : null;
    if (first) {
      first.classList.replace("is-none", "is-theme");
      first.setCssStyles({ background: this.themeFill() });
    }
    pal.dataset.kind = kind;
    pal.classList.add("mm-node-palette");
    const close = this.showNodePanel(pal, anchor);
  }

  /** 把面板摆在浮动工具栏的按钮旁边（上面放不下就放下面），点别处收起；返回收起它的函数 */
  private showNodePanel(pal: HTMLElement, anchor: HTMLElement, except?: HTMLElement): () => void {
    const close = () => {
      pal.remove();
      if (this.textColorMenu === pal) this.textColorMenu = null;
      cleanup();
    };
    this.el.append(pal);
    const host = this.el.getBoundingClientRect();
    const r = anchor.getBoundingClientRect();
    const left = Math.max(4, Math.min(host.width - pal.offsetWidth - 4, r.left - host.left));
    const above = r.top - host.top - pal.offsetHeight - 6;
    pal.style.left = `${Math.round(left)}px`;
    pal.style.top = `${Math.round(above >= 4 ? above : r.bottom - host.top + 6)}px`;
    const cleanup = this.dismissOnOutside(pal, close, except);
    this.textColorMenu = pal;
    return close;
  }

  /**
   * 编辑节点、标注或概要时把选中的字做成笔记链接：选笔记的对话框会让编辑框失焦（编辑先提交），所以先记下编辑框里的文字和选区，
   * 选好了在这份文字上把选中那段包成链接（保留格式，见 linkWholeText）。节点没选中文字就把整个节点做成链接
   */
  async linkEditSelection(): Promise<void> {
    if (!this.opts.host?.pickNote || this.linking) return;
    const node = this.editing;
    const ed = this.nodeEditor;
    if (!node || !ed) {
      const callout = this.calloutEditor ? this.editingCallout : null;
      const sum = this.summaryEditing;
      if (callout && this.calloutEditor) {
        const ced = this.calloutEditor;
        const text = ced.text;
        let { from, to } = ced.visibleSelection;
        if (from === to) {
          from = 0;
          to = text.length;
        }
        if (!text.trim()) return;
        const part = text.slice(from, to);
        this.inPlaceCommit.get(ced)?.();
        const suggested = plainText(part).replace(/[\\/:*?"<>|#^[\]]/g, " ").trim() || t("canvas.untitled");
        this.linking = true;
        let name: string | null | undefined;
        try {
          name = await this.opts.host.pickNote(suggested);
        } finally {
          this.linking = false;
        }
        if (!name || !this.doc) return;
        const next = calloutFromMarker(calloutToMarker(linkRange(text, from, to, name)));
        if (next === callout.callout) return;
        callout.callout = next;
        this.render();
        this.notify();
        return;
      }
      if (sum) {
        const text = sum.ed.text;
        let { from, to } = sum.ed.visibleSelection;
        if (from === to) {
          from = 0;
          to = text.length;
        }
        if (!text.trim()) return;
        const part = text.slice(from, to);
        this.inPlaceCommit.get(sum.ed)?.();
        const suggested = plainText(part).replace(/[\\/:*?"<>|#^[\]]/g, " ").trim() || t("canvas.untitled");
        this.linking = true;
        let name: string | null | undefined;
        try {
          name = await this.opts.host.pickNote(suggested);
        } finally {
          this.linking = false;
        }
        const cur = sum.g();
        if (!name || !this.doc || !cur) return;
        const next = summaryToMarker(linkRange(text, from, to, name));
        if (next === cur.text) return;
        cur.text = next;
        this.render();
        this.notify();
      }
      return;
    }
    const { from, to } = ed.visibleSelection;
    if (from === to) {
      this.commitEdit();
      await this.linkSelectedToNote();
      return;
    }
    const text = ed.text;
    const part = text.slice(from, to);
    this.commitEdit();
    const suggested = plainText(part).replace(/[\\/:*?"<>|#^[\]]/g, " ").trim() || t("canvas.untitled");
    this.linking = true;
    let name: string | null | undefined;
    try {
      name = await this.opts.host.pickNote(suggested);
    } finally {
      this.linking = false;
    }
    if (!name || !this.doc) return;
    const next = this.fromEdit(linkRange(text, from, to, name));
    if (next === node.text) return;
    node.text = next;
    this.select(node);
    this.render();
    this.notify();
  }

  applyNoteLink(node: MindNode, basename: string): void {
    // 保留格式：颜色、加粗这些留着，每段文字各自包成链接（见 linkWholeText）
    node.text = linkWholeText(node.text, basename);
    this.select(node);
    this.render();
    this.notify();
  }

  unlinkNote(node: MindNode): void {
    const link = wikilinkOf(node.text);
    if (!link) return;
    node.text = unlinkText(node.text, link.target);
    this.select(node);
    this.render();
    this.notify();
  }

  /** 收掉这一次触摸留下的状态：按住计时、拖动中的节点（不落下）、平移、缩放、记着的按点和指针捕获 */
  private dropTouch(): void {
    this.cancelTouchPress();
    this.touchMenu = null;
    if (this.drag) this.endDrag(false);
    this.clearPan();
    this.pinch = null;
    for (const id of this.pointers.keys()) if (this.el.hasPointerCapture(id)) this.el.releasePointerCapture(id);
    this.pointers.clear();
  }

  /** 按到节点（鼠标是按下时，触屏、触控笔是轻点松手或按住到时）：定位过来没出的浮动工具栏照常出 */
  private revealPressed(): void {
    this.setSearchQuiet(false);
    if (this.quietSel) {
      this.quietSel = false;
      this.positionNodebar();
    }
  }

  /** 点了节点：按修饰键选中（Shift 连选、⌘/Ctrl 增减、否则单选；点的是已选中的就只换主选中并通知联动） */
  private pressSelect(node: MindNode, ev: PointerEvent): void {
    if (ev.shiftKey) {
      if (!this.selectRange(node)) this.select(node, "add");
    } else if (ev.metaKey || ev.ctrlKey) {
      this.select(node, "toggle");
      this.rangeAnchor = node.id;
    } else if (!this.selected.has(node)) {
      this.select(node, "replace");
      this.rangeAnchor = node.id;
    } else {
      this.rangeAnchor = node.id;
      // 点的是已经选中的节点（比如 Markdown 光标就在这一行，脑图跟着选中了它）：选中没变也照样通知，联动才会跳回去
      this.setPrimary(node);
      this.opts.onSelectionChange?.(this.primary, [...this.selected]);
    }
  }

  /** 触屏、触控笔按在节点上没挪动，轻点松手或按住到时：这时才算点了它 */
  private touchPressSelect(node: MindNode, ev: PointerEvent): void {
    if (!this.doc || !this.els.has(node.id)) return;
    this.revealPressed();
    this.pressSelect(node, ev);
  }

  /** 触屏按住到时：选中按着的节点，开始拖它 */
  private beginTouchDrag(): void {
    const tp = this.touchPress;
    if (!tp) return;
    window.clearTimeout(tp.timer);
    this.touchPress = null;
    this.clearPan();
    this.touchPressSelect(tp.node, tp.ev);
    if (this.opts.editable && tp.node.depth > 0) {
      this.startDrag(tp.node, tp.ev);
      this.touchDrag = !!this.drag;
      if (this.drag) this.capture(tp.ev);
    }
  }

  private cancelTouchPress(): void {
    if (!this.touchPress) return;
    window.clearTimeout(this.touchPress.timer);
    this.touchPress = null;
  }

  // ---------- 右键菜单 ----------

  private showContextMenu(entries: MenuEntry[], ev: MouseEvent): void {
    // 右键节点要先选中它，选中又会弹出浮动工具栏，和菜单叠在一起；菜单开着时先藏起来。
    // 点空白处关菜单时，菜单在按下那一刻就关了，画布却要等抬起才取消选中，中间工具栏会闪一下，
    // 所以是被按下关掉的就等这次点击结束、选中状态定了再放出来
    this.el.classList.add("is-menu-open");
    const doc = this.el.ownerDocument;
    let pressed = false;
    const onDown = () => (pressed = true);
    const onUp = () => (pressed = false);
    doc.addEventListener("pointerdown", onDown, true);
    doc.addEventListener("pointerup", onUp, true);
    const reveal = () => this.el.classList.remove("is-menu-open");
    const onClose = () => {
      doc.removeEventListener("pointerdown", onDown, true);
      doc.removeEventListener("pointerup", onUp, true);
      if (!pressed) return reveal();
      // 万一抬起发生在窗口外收不到，过一会儿也放出来
      const fallback = window.setTimeout(reveal, 1500);
      doc.addEventListener(
        "pointerup",
        () => {
          window.clearTimeout(fallback);
          this.el.win.requestAnimationFrame(reveal);
        },
        { once: true },
      );
    };
    if (this.opts.host?.showMenu) {
      this.opts.host.showMenu(entries, ev, onClose);
      return;
    }
    const items = flattenMenu(entries).filter((e) => !e.separator && e.title && !e.disabled).map((e) => ({ label: e.title!, active: e.checked, run: () => e.run?.() }));
    const host = this.el.getBoundingClientRect();
    this.contextMenu?.remove();
    this.contextMenu = this.buildMenu(items, null, () => {
      this.contextMenu?.remove();
      this.contextMenu = null;
      onClose();
    }, { x: ev.clientX - host.left, y: ev.clientY - host.top });
  }
  private contextMenu: HTMLElement | null = null;

  /** 空白处的右键菜单；落在外框里就是外框自己的菜单（加 / 改标题、移除） */
  private showBackgroundMenu(ev: MouseEvent): void {
    const box = this.opts.editable ? this.boxAt(ev.clientX, ev.clientY) : null;
    // 只弹菜单不改选中：选中会把节点浮动工具栏也带出来，和菜单叠在一起
    if (box && this.editingBox !== box) {
      this.showContextMenu(this.boxMenuEntries(box), ev);
      return;
    }
    this.showContextMenu(this.backgroundMenuEntries(this.toWorld(ev.clientX, ev.clientY), { x: ev.clientX, y: ev.clientY }), ev);
  }

  /**
   * 节点右键菜单。常用的留在第一层，成组的（插入、折叠展开、外框、概要）和低频的（更多）收进二级菜单，
   * 第一层固定二十项左右，矮窗口也放得下。Obsidian 拿不到二级菜单时由 host 平铺开
   */
  private nodeMenuEntries(node: MindNode): MenuEntry[] {
    const editable = this.opts.editable;
    const link = wikilinkOf(node.text);
    const sep: MenuEntry = { separator: true };
    const entries: MenuEntry[] = [];
    // 概要主题不在兄弟里：没有兄弟、前后、父节点这些操作，范围和移除在「概要 ▸」里
    const topic = isSummaryTopic(node);
    const fileRoot = this.isFileRoot(node);
    if (editable) {
      entries.push(
        { id: "edit", title: `${t("menu.edit")}  F2`, icon: "pencil", run: () => this.startEdit(node) },
        { id: "addChild", title: `${t("menu.addChild")}  Tab`, icon: "corner-down-right", run: () => this.addChildToSelected() },
        { id: "addSibling", title: node.parent ? `${t("menu.addSibling")}  ${sc("Enter")}` : t("menu.addSibling"), icon: "list-plus", disabled: (!node.parent && !this.canAddRootSibling(node)) || topic, why: topic ? t("why.topicSibling") : t("why.rootSibling"), run: () => this.addSiblingToSelected(false) },
        {
          id: "insert",
          title: t("menu.insertGroup"),
          icon: "between-horizontal-start",
          // 概要主题跟着括住的范围走，前后插不了，也不放表格
          disabled: topic,
          why: t("why.topicSibling"),
          submenu: [
            { title: node.parent ? `${t("menu.insertBefore")}  ${sc("Shift", "Enter")}` : t("menu.insertBefore"), icon: "list-start", disabled: (!node.parent && !this.canAddRootSibling(node)) || topic, why: topic ? t("why.topicSibling") : t("why.rootSibling"), run: () => this.addSiblingToSelected(true) },
            { title: `${t("menu.insertParent")}  ${sc("Mod", "Enter")}`, icon: "corner-left-up", disabled: !node.parent || topic, why: topic ? t("why.topicSibling") : t("why.rootParent"), run: () => this.insertParentForSelected() },
            // 节点里的表格：没有就插入一张，备注里有表就放进节点（第一层菜单放不下了，归到「插入」里）
            ...(this.nodeTable(node) ? [] : [this.tableMenuEntry(node)]),
            { title: t("menu.tableChild"), icon: "table", run: () => this.insertTableChild(node) },
            // 图片、视频（#40）：手机上没法粘贴、拖文件进节点，从这里选
            ...(this.opts.host?.saveBinary ? [{ title: t("menu.insertMedia"), icon: "image-plus", run: () => this.pickMedia(node) }] : []),
          ],
        },
        sep,
      );
    }
    const leaf = !node.children.length;
    // 展开全部 / 折叠全部是高频操作，成对放在第一层；一层层收放、聚焦、缩放放进「折叠与视图 ▸」，第一层别太长
    if (!leaf) {
      entries.push(
        { id: "expandCollapse", title: `${t("menu.expandBranch")}  0`, icon: "chevrons-up-down", run: () => this.setFoldLevel(null, node) },
        { id: "expandCollapse", title: `${t("menu.collapseBranch")}  ${sc("Shift", "0")}`, icon: "chevrons-down-up", run: () => this.collapseBranch(node) },
      );
    }
    entries.push(
      {
        id: "fold",
        title: t("menu.foldGroup"),
        icon: node.folded ? "chevron-down" : "chevron-right",
        submenu: [
          { title: `${node.folded ? t("menu.expand") : t("menu.collapse")}  /`, icon: node.folded ? "chevron-down" : "chevron-right", disabled: leaf, why: t("why.leaf"), run: () => this.toggleFold(node) },
          { title: `${t("menu.expandLevel")}  =`, icon: "chevron-down", disabled: leaf, why: t("why.leaf"), run: () => this.stepFoldLevel(node, 1) },
          { title: `${t("menu.collapseLevel")}  -`, icon: "chevron-up", disabled: leaf, why: t("why.leaf"), run: () => this.stepFoldLevel(node, -1) },
          // 和数字键一样从这个节点往下算：1 = 只露出下一级
          { title: `${t("menu.expandNextLevel")}  1`, icon: "chevron-down", disabled: leaf, why: t("why.leaf"), run: () => this.setFoldLevel(1, node) },
          // 整张图里和它同一层的节点都折起来（上面几层展开）：层级多时比工具栏的「显示到第 3 层」管用（B站反馈）
          { title: t("menu.foldSameLevel"), icon: "chevrons-down-up", disabled: node === (this.focusRoot ?? this.doc?.root), why: t("why.rootSameLevel"), run: () => this.foldSameLevel(node) },
          sep,
          this.focusRoot === node
            ? { title: t("menu.exitFocus"), icon: "minimize", run: () => this.exitFocus() }
            : { title: t("menu.focusBranch"), icon: "focus", disabled: leaf, why: t("why.leaf"), run: () => this.focusOn(node) },
          { title: `${t("menu.fitBranch")}  ${sc("Mod", "Shift", "0")}`, icon: "scan", run: () => this.fitBranch(node) },
          { title: t("menu.selectBranch"), icon: "list-tree", disabled: leaf, why: t("why.leaf"), run: () => this.selectBranch(node) },
          ...(this.opts.embedded ? [] : [{ title: t("menu.presentFromHere"), icon: "presentation", run: () => this.startPresent(node) }]),
        ],
      },
      sep,
    );
    // 固定显示备注：右键的是选中的节点之一就对选中的一起（学生挑几条要记的一次固定）；不改笔记，锁定、只读时也能用
    const pinGroup = (this.selected.size > 1 && this.selected.has(node) ? [...this.selected] : [node]).filter((n) => this.canPinNote(n));
    const pinOpen = pinGroup.every((n) => this.cardOpen(this.cardState.get(n.id)));
    const pinEntry: MenuEntry | null = pinGroup.length
      ? { id: "pinNote", title: pinOpen ? t("menu.unpinNote") : t("menu.pinNote"), icon: pinOpen ? "chevron-up" : "pin", run: () => this.setCardsOpen(pinGroup, !pinOpen) }
      : null;
    if (!editable && pinEntry) entries.push(pinEntry, sep);
    if (editable) {
      if (link) {
        entries.push(
          { id: "link", title: t("menu.openLink", { target: link.target }), icon: "file-text", run: () => this.openHostLink(link.target, true, new MouseEvent("click")) },
          { id: "link", title: t("menu.unlink"), icon: "unlink", run: () => this.unlinkNote(node) },
        );
      } else if (this.opts.host?.pickNote) {
        entries.push({ id: "link", title: `${t("menu.linkNote")}  ${sc("Mod")}K`, icon: "link", run: () => void this.linkSelectedToNote() });
      }
      entries.push(
        { id: "note", title: `${node.note ? t("menu.editNote") : t("menu.addNote")}  ${sc("Mod", "Shift", "M")}`, icon: "sticky-note", run: () => this.toggleNotePopover(node, true) },
      );
      if (this.noteShown(node)) entries.push({ id: "deleteNote", title: t("menu.deleteNote"), icon: "trash-2", run: () => this.deleteNote(node) });
      if (pinEntry) entries.push(pinEntry);
      entries.push(
        // 带标注的节点：编辑、颜色、删除收进「标注」二级菜单（颜色原来只在气泡上右键才有，不好找，蝈蝈）；
        // 第一层项数不变，菜单才放得进窗口
        node.callout !== undefined
          ? {
              id: "callout",
              title: t("menu.calloutGroup"),
              icon: "message-square",
              submenu: [
                { title: t("menu.editCallout"), icon: "pencil", run: () => this.editCallout(node) },
                { title: t("menu.removeCallout"), icon: "x", run: () => this.removeCallout(node) },
                { separator: true },
                ...this.calloutColorEntries(node),
              ],
            }
          : { id: "callout", title: t("menu.addCallout"), icon: "message-square", disabled: fileRoot, why: t("why.fileRoot"), run: () => this.editCallout(node) },
        { id: "rel", title: t("menu.addRel"), icon: "spline", disabled: fileRoot, why: t("why.fileRoot"), run: () => this.startRel(node) },
        { id: "markers", title: t("menu.markers"), icon: "star", run: () => this.toggleMarkerPicker(true) },
        { id: "task", title: this.withKeys(t("menu.task"), "toggle-task", sc("Mod", "L")), icon: "check-square", checked: /^\[( |x|X)\]\s/.test(splitMarkers(node.text).rest), run: () => this.toggleTaskOnSelected() },
      );
      // 编号收进二级菜单：同级编号、子节点编号、各种样式（A. B.、I. II.、层级 1.1）
      if (!topic && (node.parent || node.children.length))
        entries.push({ id: "numbering", title: t("menu.numbering"), icon: "list-ordered", submenu: this.numberingMenu(node) });
      {
        // 右键的是选中的节点之一：对选中的一起。有折行的可以拉成一行，设过宽度的可以恢复；两样都有时收进「节点宽度」二级菜单，第一层只占一项
        const group = (this.selected.size > 1 && this.selected.has(node) ? [...this.selected] : [node]).filter((n) => !this.isFileRoot(n));
        const many = this.widthOwners(group);
        const wrapped = this.oneLineWidths(group).size > 0;
        const fit = { id: "width", title: t("menu.oneLine"), icon: "move-horizontal", run: () => this.fitOneLine(group) };
        const reset = { id: "width", title: t("menu.resetWidth"), icon: "rotate-ccw", run: () => this.resetWidths(many) };
        if (wrapped && many.length) entries.push({ id: "width", title: t("menu.widthGroup"), icon: "move-horizontal", submenu: [fit, reset] });
        else if (wrapped) entries.push(fit);
        else if (many.length) entries.push({ ...reset, icon: "move-horizontal" });
      }
      // 外框 / 概要：还没有时只有「添加」一项，直接放第一层；有了以后操作好几项，收进二级菜单
      const selGroup = this.selected.size > 1 && this.selected.has(node) ? [...this.selected] : [node];
      const mixedSide = this.selectionSpansSideGroups(selGroup);
      const box = this.boxOf(node);
      // 多选了几个自由主题、还没都在同一个外框里：「添加外框」把它们框在一起（有在外框里的，其余的加进去）
      if (box && !(this.isFloating(node) && this.selected.has(node) && this.needsFrame(this.selectedFloats()))) entries.push({ id: "box", title: t("menu.boxGroup"), icon: "square-dashed", submenu: this.boxMenuEntries(box, node) });
      else entries.push({ id: "box", title: `${t("menu.addBox")}  ${sc("Mod", "Shift", "B")}`, icon: "square-dashed", disabled: !node.parent || topic || mixedSide, why: !node.parent ? t("why.rootBox") : topic ? t("why.topicBox") : t("why.boxMixedSide"), run: () => this.addBoxToSelected() });
      const summary = topic ? node.topicOf! : this.summaryOf(node);
      // 多选跨了父节点：右键在已有概要里的节点上，也给「添加概要」（做跨级概要）
      if (summary && !topic && this.selected.has(node) && this.selectionCrossesParents())
        entries.push({ id: "summary", title: `${t("menu.addSummary")}  ${sc("Mod", "]")}`, icon: "brackets", run: () => this.addSummaryToSelected() });
      else if (summary && !(this.selected.has(node) && mixedSide && !this.selectionCrossesParents())) entries.push({ id: "summary", title: t("menu.summaryGroup"), icon: "brackets", submenu: this.summaryMenuEntries(summary) });
      else entries.push({ id: "summary", title: `${t("menu.addSummary")}  ${sc("Mod", "]")}`, icon: "brackets", disabled: !node.parent || this.isFloating(node) || (!this.selectionCrossesParents() && mixedSide), why: !node.parent ? t("why.rootSummary") : this.isFloating(node) ? t("why.floatSummary") : t("why.summaryMixedSide"), run: () => this.addSummaryToSelected() });
      entries.push(sep);
    }
    entries.push({ id: "copy", title: t("menu.copy"), icon: "copy", run: () => this.copySelection() });
    // 节点里有图片时可以把图片本身复制出去（⌘C 复制的是 Markdown 文字）
    const img = this.els.get(node.id)?.querySelector<HTMLImageElement>(".mm-label img.mm-img");
    if (img) entries.push({ id: "copyImage", title: t("menu.copyImage"), icon: "image", run: () => void this.copyImage(img) });
    // 编辑图片（gogoga Image）：右键按在哪张图上就编辑哪张，否则第一张
    const target = this.menuImg && this.els.get(node.id)?.contains(this.menuImg) ? this.menuImg : img;
    const edit = editable && target ? this.imageEditEntry(node, target) : null;
    if (edit) entries.push(edit);
    // 图片在文字的上下左右（#84）：只有「一张图 + 文字」、图在最前或最后的节点有
    const pos = editable && this.selected.size === 1 && !this.isFileRoot(node) ? imagePosOf(node.text, node.imgSide) : null;
    if (pos) {
      const icons: Record<ImagePos, string> = { top: "panel-top", bottom: "panel-bottom", left: "panel-left", right: "panel-right" };
      entries.push({
        id: "imagePos",
        title: t("menu.imagePos"),
        icon: "layout-panel-left",
        submenu: (["top", "bottom", "left", "right"] as const).map((p): MenuEntry => ({ title: t(`imagePos.${p}`), icon: icons[p], checked: pos === p, run: () => this.setImagePos(node, p) })),
      });
    }
    if (editable) {
      entries.push(
        { id: "cut", title: t("menu.cut"), icon: "scissors", run: () => this.cutSelection() },
        { id: "paste", title: t("menu.pasteChild"), icon: "clipboard-paste", run: () => void this.pasteFromClipboard() },
      );
    }
    entries.push(sep);
    // 更多：低频的转换、链接、跳转
    const more: MenuEntry[] = [];
    if (editable) {
      const parent = node.parent;
      const canHeading = !!parent && parent.kind === "heading" && parent.level + 1 <= maxHeading();
      more.push(
        // 已经是标题 / 列表的那一项不出现；别的原因转不了的灰着、说原因
        // 中心主题：整篇转，能转的才出现
        ...(parent || !this.doc ? [] : (["list", "heading"] as const).filter((k) => canConvertAll(this.doc!, k)).map((k) => ({ id: "convert", title: t(k === "list" ? "menu.allToList" : "menu.allToHeading"), icon: k, run: () => void this.convertAll(k) }))),
        ...(node.kind === "heading" || !parent ? [] : [{ id: "convert", title: t("menu.toHeading"), icon: "heading", disabled: topic || !canHeading, why: topic ? t("why.topicConvert") : t("why.toHeading"), run: () => this.convertLevel(node, "heading") }]),
        ...(node.kind === "list" || !parent ? [] : [{ id: "convert", title: t("menu.toList"), icon: "list", disabled: topic || !!this.doc?.style.headingsOnly, why: topic ? t("why.topicConvert") : t("why.headingsOnly"), run: () => this.convertLevel(node, "list") }]),
      );
      more.push({
        id: "split",
        title: t("menu.splitInto"),
        icon: "split",
        submenu: this.splitRules().map((r) => ({ title: r.label, disabled: !this.splittable(node, r.rule).length, why: t("why.splitNone"), run: () => this.splitIntoChildren(node, r.rule) })),
      });
      if (this.opts.host?.extractBranch) {
        const extractProblem = extractBranchProblem({
          editable,
          locked: this.locked,
          supported: true,
          selectedCount: this.selected.has(node) ? this.selected.size : 1,
          node,
        });
        const extractWhy =
          extractProblem === "root"
            ? t("why.extractRoot")
            : extractProblem === "multi"
              ? t("why.extractMulti")
              : extractProblem === "summaryTopic"
                ? t("why.extractTopic")
                : undefined;
        more.push({
          id: "extractBranch",
          title: t("menu.extractBranch"),
          icon: "file-output",
          ...(extractProblem ? { disabled: true, why: extractWhy } : { run: () => void this.extractBranch(node) }),
        });
      }
      if (node.parent && !topic) {
        more.push(
          node.hidden
            ? { id: "hide", title: t("menu.unhideNode"), icon: "eye", run: () => this.unhideSelected() }
            : { id: "hide", title: t("menu.hideNode"), icon: "eye-off", run: () => this.hideSelected() },
        );
      }
      // 在这个节点上汇总下面所有任务的完成度（#91）：设置开着、自己不是任务、下面有任务才出现
      if (this.canSumProgress(node)) {
        const fileRoot = this.isFileRoot(node);
        more.push({ id: "progress", title: t("menu.progressSum"), icon: "list-checks", checked: !!node.progress, disabled: fileRoot, why: t("why.fileRoot"), run: () => this.toggleSumProgress(node) });
      }
      more.push({ id: "branchLayout", title: t("menu.branchLayout"), icon: "network", submenu: this.branchLayoutMenu(node) });
      more.push(this.branchSideEntry(node));
      if (this.isFloating(node)) more.push({ id: "float", title: t("menu.attachFloat"), icon: "link", run: () => this.attachFloat(node) });
      else if (node.parent && !topic && this.canFloat()) more.push({ id: "float", title: t("menu.toFloat"), icon: "square-dashed-mouse-pointer", run: () => this.convertToFloat(node) });
      more.push(sep);
    }
    if (editable && this.nodeTable(node)) {
      more.push(
        { id: "nodeTable", title: t("menu.tableToNote"), icon: "sticky-note", run: () => this.setTableInNode(node, false) },
        { id: "nodeTable", title: t("menu.deleteTable"), icon: "trash-2", run: () => this.deleteNodeTable(node) },
        sep,
      );
    }
    more.push({ id: "nodeLink", title: t("menu.copyNodeLink"), icon: "link-2", disabled: !this.opts.host?.fileBasename, run: () => void this.copyNodeLink(node) });
    // 带别名：[[笔记#^id|节点的内容]]，粘到别处显示的是内容不是一串 id（zhiqiang 反馈）
    more.push({ id: "nodeLink", title: t("menu.copyNodeLinkAlias"), icon: "link-2", disabled: !this.opts.host?.fileBasename, run: () => void this.copyNodeLink(node, true) });
    if (this.opts.onRevealInMarkdown) more.push({ id: "reveal", title: t("menu.revealInMarkdown"), icon: "file-search", run: () => this.opts.onRevealInMarkdown?.() });
    // 整个节点的文字颜色（浮动工具栏上也有）：第一层菜单放不下了，放在「更多」最后（放最前时，鼠标往二级菜单里移会先扫过它、弹出三级菜单挡住别的项）
    if (editable) {
      const now = this.wholeTextColor();
      more.push({
        id: "textColor",
        title: t("menu.textColor"),
        icon: "baseline",
        submenu: [
          { title: t("canvas.defaultTextColor"), checked: now === "", run: () => this.setTextColorOnSelected("") },
          ...(this.opts.textColors?.() ?? []).map((c): MenuEntry => ({ title: colorLabel(c, "text"), checked: now === c, run: () => this.setTextColorOnSelected(c) })),
        ],
      });
      const size = this.wholeTextScale();
      more.push({
        id: "fontSize",
        title: t("menu.fontSize"),
        icon: "a-large-small",
        ...(this.textScaleTargets().length ? {} : { disabled: true, why: t("why.fileRootSize") }),
        submenu: !this.textScaleTargets().length ? undefined : FONT_SIZES.map((v): MenuEntry => ({ title: t(`fontSize.${v}`), checked: size === v, run: () => this.setTextScale(v) })),
      });
      more.push({
        id: "nodeBorder",
        title: t("menu.border"),
        icon: "square",
        ...(this.textScaleTargets().length ? {} : { disabled: true, why: t("why.fileRoot") }),
        submenu: !this.textScaleTargets().length ? undefined : this.borderMenuEntries(node),
      });
      // 把这个节点的颜色、整段文字颜色、文字大小套到同一层 / 整个分支（B 站 mamu22222）
      const level = this.styleTargets(node, "level");
      const branch = this.styleTargets(node, "branch");
      more.push({
        id: "applyStyle",
        title: t("menu.applyStyle"),
        icon: "paintbrush",
        submenu: [
          { title: t("menu.applyStyleLevel"), disabled: !level.length, why: t("why.applyStyleLevel"), run: () => this.applyStyle(node, level) },
          { title: t("menu.applyStyleBranch"), disabled: !branch.length, why: t("why.applyStyleBranch"), run: () => this.applyStyle(node, branch) },
        ],
      });
      const sibling = this.styleTargets(node, "sibling");
      more.push({
        id: "applyWidth",
        title: t("menu.applyWidth"),
        icon: "move-horizontal",
        submenu: [
          { title: t("menu.applyWidthSibling"), disabled: !sibling.length, why: t("why.applyWidthSibling"), run: () => this.applyWidth(node, sibling) },
          { title: t("menu.applyWidthLevel"), disabled: !level.length, why: t("why.applyWidthLevel"), run: () => this.applyWidth(node, level) },
        ],
      });
    }
    // 间隔复习放在「更多」最前面：第一层菜单不能再长了（矮窗口里放不下）；常用的「复习」在工具栏上
    const review = this.reviewMenu(node);
    if (review.length) more.unshift({ id: "review", title: t("menu.reviewGroup"), icon: "layers", submenu: review }, sep);
    entries.push({ id: MORE_SLOT });
    if (editable && node.parent) {
      entries.push(sep, { id: "delete", title: `${t("menu.delete")}  ${isApple() ? "⌫" : "Delete"}`, icon: "trash", run: () => this.deleteSelected() });
      if (node.children.length && !topic) entries.push({ id: "delete", title: `${t("menu.deleteOnly")}  ${sc("Mod", isApple() ? "⌫" : "Backspace")}`, icon: "eraser", run: () => this.deleteOnlySelected() });
    }
    // 按设置把各项放到第一层、「更多」或去掉（设置 → 编辑与操作 → 右键菜单）
    const placed = arrangeMenu(entries, more, this.opts.menuLayout?.(), () => ({ separator: true }));
    const moreAt = placed.top.findIndex((e) => e.id === MORE_SLOT);
    if (placed.more.length) placed.top[moreAt] = { title: t("menu.more"), icon: "more-horizontal", submenu: placed.more };
    else placed.top.splice(moreAt, 1);
    return tidySeparators(placed.top);
  }

  /** at：右键的位置（画布坐标），screen：同一个位置的屏幕坐标 */
  private backgroundMenuEntries(at?: { x: number; y: number }, screen?: { x: number; y: number }): MenuEntry[] {
    const entries: MenuEntry[] = [];
    if (this.opts.editable) {
      if (at && this.canFloat()) entries.push({ title: t("menu.newFloat"), icon: "square-plus", run: () => this.createFloatAt(at) });
      entries.push(
        { title: t("menu.paste"), icon: "clipboard-paste", run: () => void this.pasteFromClipboard() },
        { title: t("menu.addRel"), icon: "spline", run: () => this.startRel() },
        { separator: true },
      );
    }
    entries.push(
      { title: t("canvas.expandAll"), icon: "chevrons-down-up", run: () => this.setFoldLevel(null) },
      { title: t("canvas.mainTopicsOnly"), icon: "chevrons-up-down", run: () => this.setFoldLevel(1) },
      { title: t("menu.fit"), icon: "maximize", run: () => this.userFit() },
    );
    if (this.opts.editable && this.opts.onBackgroundChange) {
      const host = this.el.getBoundingClientRect();
      entries.push({ separator: true }, { title: t("menu.background"), icon: "paint-bucket", run: () => this.openBackgroundPalette(null, screen ? { x: screen.x - host.left, y: screen.y - host.top } : { x: host.width / 2, y: host.height / 2 }) });
    }
    if (this.focusRoot) entries.push({ separator: true }, { title: t("menu.exitFocus"), icon: "minimize", run: () => this.exitFocus() });
    if (this.opts.onZen) entries.push({ separator: true }, this.zen ? { title: t("canvas.zenExit"), icon: "minimize", run: () => this.setZen(false) } : { title: t("canvas.zen"), icon: "maximize-2", run: () => this.setZen(true) });
    const side = this.opts.onSideBySide;
    if (side) entries.push({ separator: true }, { title: t("command.openPreview"), icon: "columns-2", run: () => side() });
    // 间隔复习（和右键中心主题「更多」里的一样）：空白处的菜单短，放在第一层好找
    const review = this.doc ? this.reviewMenu(this.doc.root) : [];
    if (review.length) entries.push({ separator: true }, { title: t("menu.reviewGroup"), icon: "layers", submenu: review });
    return entries;
  }

  /** 整篇转成标题或列表；命令面板在没有可转的节点时给一句提示 */
  async convertAll(kind: "heading" | "list"): Promise<void> {
    if (!this.doc || !this.opts.editable) return;
    if (this.editing) this.commitEdit();
    const doc = this.doc;
    if (!canConvertAll(doc, kind)) {
      this.opts.host?.notice?.(t(kind === "list" ? "notice.alreadyList" : "notice.alreadyHeading"));
      return;
    }
    if (this.opts.beforeConvertAll && !(await this.opts.beforeConvertAll(kind))) return;
    // 等确认的时候笔记可能在别处改过、重新解析了：转现在的这份
    if (!this.doc || !this.opts.editable || !convertAllKinds(this.doc, kind)) return;
    this.render();
    this.notify();
    this.opts.host?.notice?.(t(kind === "list" ? "notice.convertedList" : "notice.convertedHeading"));
  }

  private convertLevel(node: MindNode, kind: "heading" | "list"): void {
    if (!this.doc || !this.opts.editable || isSummaryTopic(node)) return;
    if (!convertLevelKind(node, kind, this.doc.style)) {
      this.opts.host?.notice?.(t("notice.cannotHeading"));
      return;
    }
    this.render();
    this.notify();
  }

  toggleTaskOnSelected(): void {
    if (!this.opts.editable || !this.selected.size) return;
    const primaryHas = this.primary ? /^\[( |x|X)\]\s/.test(splitMarkers(this.primary.text).rest) : false;
    for (const n of this.selected) {
      const has = /^\[( |x|X)\]\s/.test(splitMarkers(n.text).rest);
      if (has === primaryHas) n.text = toggleTask(n.text, "add-remove");
    }
    this.render();
    this.notify();
  }

  /** 分开的任务命令（添加 / 移除 / 完成），规则见 applyTask；没有要改的就什么都不做，不多一步撤销 */
  private applyTaskToSelected(op: "add" | "remove" | "done"): void {
    // 背诵模式下勾选框是题目的答案，和点复选框一样不能改
    if (!this.doc || !this.opts.editable || this.recite) return;
    // 用文件名当中心主题时，改它就是给文件改名，文件名里不能有 [ ]
    const fileRoot = this.doc.rootFromHeading ? null : this.doc.root;
    const nodes = [...this.selected].filter((n) => n !== fileRoot);
    const texts = applyTask(nodes.map((n) => n.text), op);
    if (nodes.every((n, i) => n.text === texts[i])) return;
    nodes.forEach((n, i) => (n.text = texts[i]));
    this.render();
    this.notify();
  }

  /** 选中节点整体加粗/斜体：包一层或去掉一层 */
  // ---------- 局部格式 ----------

  /**
   * 粗体、斜体、高亮、文字颜色、荧光笔。编辑中作用于选中的那段文字（没选就是整段）；
   * 不在编辑就作用于每个选中节点的整段文字（开头的标记和任务框不动）
   */
  formatText(fmt: InlineFormat): void {
    if (!this.opts.editable) return;
    // 焦点在表格里：转交表格格式命令或行内格式，不穿透到外层节点标题
    const tbl = this.activeTableEditor();
    if (tbl) {
      dispatchTableInlineFormat(tbl, fmt);
      return;
    }
    if (this.noteFormat) {
      this.noteFormat(fmt);
      return;
    }
    if (this.editing || this.calloutEditor || this.summaryEditing) {
      this.formatEditing(fmt);
      return;
    }
    if (!this.selected.size) return;
    // 用文件名当中心主题时，它的文字就是文件名：格式标记写不进去（== ~~ 这些还会原样进文件名），跳过它
    const targets = [...this.selected].filter((n) => !this.isFileRoot(n));
    if (!targets.length) return this.fileRootNotice();
    let changed = false;
    for (const n of targets) if (this.formatNode(n, fmt)) changed = true;
    if (!changed) return;
    this.render();
    this.notify();
  }

  /** 给一个节点的整段文字加格式，改了返回 true（不重画、不存） */
  private formatNode(n: MindNode, fmt: InlineFormat): boolean {
    const editable = this.toEdit(n.text);
    // 开头的标记、任务框不加格式（两者谁在前都行，#46）：从正文开始的地方算
    const { rest } = splitMarkers(n.text);
    const body = rest.replace(/^\[( |x|X)\]\s+/, "");
    const start = editable.length - this.toEdit(body).length;
    if (start >= editable.length) return false;
    const next = this.fromEdit(applyFormat(editable, start, editable.length, fmt).text);
    if (next === n.text) return false;
    n.text = next;
    return true;
  }

  /** 用设置里第 index 个常用颜色上色；没有这一个就不动 */
  formatColor(kind: "color" | "bg", index: number): void {
    const color = (kind === "color" ? this.opts.textColors?.() : this.opts.highlightColors?.())?.[index];
    if (color) this.formatText(highlightFormat(kind, color));
  }

  private formatEditing(fmt: InlineFormat): void {
    const ed = this.nodeEditor ?? this.calloutEditor ?? this.summaryEditing?.ed;
    if (!ed) return;
    if (ed === this.nodeEditor && this.isFileRoot(this.editing)) return this.fileRootNotice();
    // 选中的只是藏起来的标记、一个看得见的字都没有：不动（不然会当成没选，整段都上格式）
    const raw = ed.selection;
    const { from, to } = ed.visibleSelection;
    if (raw.from !== raw.to && from === to) return;
    const r = applyFormat(ed.text, from, to, fmt);
    if (r.text !== ed.text) ed.setText(r.text, r.start, r.end);
  }

  /** 编辑中选中一段文字时浮在它上面的格式栏（设置里打开才有） */
  private updateFormatBar(): void {
    const ed = this.nodeEditor ?? this.calloutEditor ?? this.summaryEditing?.ed;
    const rect = ed && this.opts.formatBar?.() ? ed.selectionRect() : null;
    if (!ed || !rect) {
      this.formatBar?.remove();
      this.formatBar = null;
      return;
    }
    if (!this.formatBar) this.formatBar = this.buildFormatBar();
    const bar = this.formatBar;
    const host = this.el.getBoundingClientRect();
    // 竖直方向避开整个节点（选区在第一行时，紧贴选区放会压住节点边框）
    const nodeRect = (ed.host.closest(".gg-mm-node, .mm-callout, .mm-summary") ?? ed.host).getBoundingClientRect();
    const w = bar.offsetWidth;
    const h = bar.offsetHeight;
    const left = Math.max(4, Math.min(host.width - w - 4, rect.left + rect.width / 2 - host.left - w / 2));
    const above = Math.min(rect.top, nodeRect.top) - host.top - h - 6;
    const below = Math.max(rect.bottom, nodeRect.bottom) - host.top + 6;
    const place = this.opts.barPlacement?.() ?? "above";
    let top: number;
    if (place === "top") {
      bar.style.left = `${Math.round(Math.max(4, (host.width - w) / 2))}px`;
      bar.style.top = `${Math.round(this.topBarInset())}px`;
      return;
    }
    // 上面放不下就放到选区下面；设成「下方」时反过来
    if (place === "below") top = below + h <= host.height - 4 || above < 4 ? below : above;
    else top = above >= 4 ? above : below;
    bar.style.left = `${Math.round(left)}px`;
    bar.style.top = `${Math.round(top)}px`;
  }

  private buildFormatBar(): HTMLElement {
    const bar = createFormatBar(this.el.ownerDocument, {
      textColors: this.opts.textColors?.() ?? [],
      highlightColors: this.opts.highlightColors?.() ?? [],
      text: formatBarText(sc("Mod", "U"), sc("Mod", "K")),
      colorLabel: colorTitle,
      icon,
      tip: (el, text) => this.tip(el, text),
      onFormat: (fmt) => this.formatText(fmt),
      memory: this.colorMemory(),
      // 系统取色器会让编辑框失焦（编辑先提交）：记下节点和选区，选好颜色后在提交后的文字上同一段上色
      onCustom: () => {
        const node = this.editing;
        const callout = this.calloutEditor ? this.editingCallout : null;
        const sum = this.summaryEditing;
        const sel = (this.nodeEditor ?? this.calloutEditor ?? sum?.ed)?.visibleSelection ?? null;
        return (fmt) => {
          if ((this.editing && this.editing === node) || (callout && this.editingCallout === callout && this.calloutEditor) || (sum && this.summaryEditing === sum)) {
            this.formatText(fmt);
            return;
          }
          // 概要：和标注一样，取色时已经提交了，在提交后的文字上同一段上色
          if (sum) {
            const cur = sum.g();
            if (!cur || !sel) return;
            const next = summaryToMarker(applyFormat(summaryFromMarker(cur.text), sel.from, sel.to, fmt).text);
            if (next === cur.text) return;
            cur.text = next;
            this.render();
            this.notify();
            return;
          }
          // 标注：取色时编辑框失焦、标注已经提交，在提交后的文字上同一段上色
          if (callout) {
            if (!sel || callout.callout === undefined) return;
            const next = calloutFromMarker(calloutToMarker(applyFormat(callout.callout, sel.from, sel.to, fmt).text));
            if (next === callout.callout) return;
            callout.callout = next;
            this.render();
            this.notify();
            return;
          }
          if (!node || !sel) return;
          const next = this.fromEdit(applyFormat(this.toEdit(node.text), sel.from, sel.to, fmt).text);
          if (next === node.text) return;
          node.text = next;
          this.render();
          this.notify();
        };
      },
      ...(this.opts.host?.pickNote ? { onLink: () => void this.linkEditSelection() } : {}),
      split: { title: t("bar.split"), items: this.splitRules().map((r) => ({ label: r.label, run: () => this.splitSelection(r.rule) })) },
    });
    this.el.append(bar);
    return bar;
  }

  // ---------- 标记选择器 ----------

  private toggleMarkerPicker(force?: boolean): void {
    if (this.markerPicker && !force) {
      this.closeMarkerPicker();
      return;
    }
    this.closeMarkerPicker();
    const node = this.primary;
    if (!node || !this.opts.editable) return;
    const picker = createDiv();
    picker.className = "mm-menu mm-marker-picker";
    picker.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    const refresh = () => {
      const current = new Set(this.primary ? splitMarkers(this.primary.text).markers : []);
      picker.querySelectorAll<HTMLElement>(".mm-marker-btn").forEach((b) => b.classList.toggle("is-active", current.has(b.dataset.emoji ?? "")));
    };
    for (const group of MARKER_GROUPS) {
      const row = createDiv();
      row.className = "mm-marker-row";
      const label = createSpan();
      label.className = "mm-marker-label";
      label.textContent = group.name;
      row.append(label);
      for (const emoji of group.emojis) {
        const b = createEl("button");
        b.type = "button";
        b.className = "mm-marker-btn";
        b.dataset.emoji = emoji;
        b.textContent = emoji;
        if (isAnswerMarker(emoji)) this.tip(b, t("marker.answerTip"));
        b.addEventListener("click", (ev) => {
          ev.stopPropagation();
          for (const n of this.selected) n.text = toggleMarker(n.text, emoji);
          this.closeMarkerPicker();
          this.render();
          this.notify();
        });
        row.append(b);
      }
      picker.append(row);
    }
    const clear = createEl("button");
    clear.type = "button";
    clear.className = "mm-menu-item";
    clear.textContent = t("canvas.clearMarkers");
    clear.addEventListener("click", (ev) => {
      ev.stopPropagation();
      for (const n of this.selected) n.text = splitMarkers(n.text).rest;
      this.closeMarkerPicker();
      this.render();
      this.notify();
    });
    picker.append(clear);
    this.el.append(picker);
    refresh();
    const anchor = this.nodebar?.querySelector<HTMLElement>('.mm-tool[data-tool="marker"]') ?? this.els.get(node.id) ?? this.el;
    const host = this.el.getBoundingClientRect();
    const r = anchor.getBoundingClientRect();
    picker.style.left = `${Math.max(4, Math.min(r.left - host.left + r.width / 2 - picker.offsetWidth / 2, host.width - picker.offsetWidth - 4))}px`;
    let top = r.top - host.top - picker.offsetHeight - 6;
    if (top < 4) top = r.bottom - host.top + 6;
    picker.style.top = `${top}px`;
    this.markerPicker = picker;
    this.markerPickerCleanup = this.dismissOnOutside(picker, () => this.closeMarkerPicker());
  }

  private closeMarkerPicker(): void {
    this.markerPickerCleanup?.();
    this.markerPickerCleanup = null;
    // 焦点在面板的按钮上，面板一删就落到 body，⌘Z 到不了画布；收回来
    const refocus = !!this.markerPicker?.contains(this.el.ownerDocument.activeElement);
    this.markerPicker?.remove();
    this.markerPicker = null;
    if (refocus) this.el.focus({ preventScroll: true });
  }

  // ---------- 聚焦分支 ----------

  focusOn(node: MindNode): void {
    if (!this.doc || node === this.doc.root) {
      this.exitFocus();
      return;
    }
    if (this.editing) this.commitEdit();
    const origin = this.captureJumpSpot();
    // 已经在聚焦里换一个分支（面包屑、上一个 / 下一个）：缩放不变，新分支的主题放在原来那个主题的位置上，像翻 PPT（#43）
    const prev = this.focusRoot && this.hasView ? this.layout?.placed.get(this.focusRoot.id) : null;
    const at = prev ? { x: prev.x * this.k + this.tx, y: prev.y * this.k + this.ty } : null;
    this.focusRoot = node;
    if (!at) {
      this.hasView = false; // 重新适应画布
      this.refitOnly = true;
    }
    this.select(node);
    this.render();
    const p = at ? this.layout?.placed.get(node.id) : null;
    if (at && p) {
      this.stopPanAnim();
      this.tx = at.x - p.x * this.k;
      this.ty = at.y - p.y * this.k;
      this.applyTransform();
    }
    this.recordJumpIfMoved(origin);
  }

  /** 聚焦分支时的同级（上一个 / 下一个用）：隐藏的、概要主题不算 */
  private focusSiblings(): { prev: MindNode | null; next: MindNode | null } {
    const f = this.focusRoot;
    const parent = f?.parent;
    if (!f || !parent || !parent.children.includes(f)) return { prev: null, next: null };
    const kids = parent.children.filter((c) => !c.hidden || c === f);
    const i = kids.indexOf(f);
    return { prev: kids[i - 1] ?? null, next: kids[i + 1] ?? null };
  }

  /** 聚焦到上一个 / 下一个同级分支；没有返回 false */
  focusStep(dir: -1 | 1): boolean {
    const { prev, next } = this.focusSiblings();
    const to = dir < 0 ? prev : next;
    if (!to) return false;
    this.closeCrumbMenu();
    this.focusOn(to);
    return true;
  }

  exitFocus(rerender = true, recordJump = rerender): void {
    if (!this.focusRoot) return;
    const origin = recordJump ? this.captureJumpSpot() : null;
    this.focusRoot = null;
    this.hasView = false;
    this.refitOnly = true;
    if (rerender) this.render();
    if (recordJump) this.recordJumpIfMoved(origin);
  }

  /** 丢掉当前视口，下次画的时候按打开时的默认方式重新摆 */
  resetView(): void {
    this.hasView = false;
    this.clearViewAnchor();
  }

  getFocus(): MindNode | null {
    return this.focusRoot;
  }

  private renderCrumbs(): void {
    this.crumbs?.remove();
    this.crumbs = null;
    if (!this.focusRoot) return;
    const bar = createDiv();
    bar.className = "mm-crumbs";
    bar.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    const chain: MindNode[] = [];
    for (let n: MindNode | null = this.focusRoot; n; n = n.parent) chain.unshift(n);
    chain.forEach((n, i) => {
      if (i > 0) {
        // 分隔符是个下拉：列出前一级的全部子主题（下一级的同级），点一个直接聚焦过去（#42）
        const sepEl = createEl("button");
        sepEl.type = "button";
        sepEl.className = "mm-crumb-sep";
        sepEl.textContent = "›";
        sepEl.setAttr("aria-label", t("canvas.crumbSiblings"));
        const parent = chain[i - 1];
        sepEl.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.toggleCrumbMenu(sepEl, parent, n);
        });
        bar.append(sepEl);
      }
      const b = createEl("button");
      b.type = "button";
      b.className = "mm-crumb" + (i === chain.length - 1 ? " is-current" : "");
      b.textContent = i === 0 ? t("canvas.wholeMap") : plainText(n.text) || t("canvas.emptyNode");
      b.addEventListener("click", () => (i === 0 ? this.exitFocus() : this.focusOn(n)));
      bar.append(b);
    });
    // 上一个 / 下一个同级分支（#43）：到头了按钮变灰
    const { prev, next } = this.focusSiblings();
    if (prev || next) {
      const nav = bar.createSpan({ cls: "mm-crumb-nav" });
      for (const [dir, to, name, label] of [
        [-1, prev, "prev", t("canvas.focusPrev")],
        [1, next, "next", t("canvas.focusNext")],
      ] as const) {
        const nb = nav.createEl("button", { cls: "mm-crumb-step", attr: { type: "button", "data-dir": String(dir) } });
        nb.append(icon(name));
        this.tip(nb, to ? `${label} · ${plainText(to.text) || t("canvas.emptyNode")}` : label, "fixed", "bottom");
        nb.toggleClass("is-disabled", !to);
        // 按下不抢焦点：点完接着能用 PageUp / PageDown、方向键
        nb.addEventListener("mousedown", (ev) => ev.preventDefault());
        nb.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.focusStep(dir);
          this.el.focus({ preventScroll: true });
        });
      }
    }
    this.el.append(bar);
    this.crumbs = bar;
  }

  private crumbMenu: HTMLElement | null = null;
  private crumbMenuOpener: HTMLElement | null = null;
  /** 面包屑分隔符的下拉：parent 的子主题（隐藏的、概要主题不算），current 打勾；面包屑在下面时往上弹 */
  private toggleCrumbMenu(anchor: HTMLElement, parent: MindNode, current: MindNode): void {
    if (this.crumbMenu) {
      const same = this.crumbMenuOpener === anchor;
      this.closeCrumbMenu();
      if (same) return;
    }
    this.crumbMenuOpener = anchor;
    const kids = parent.children.filter((c) => !c.hidden || c === current);
    if (!kids.length) return;
    const host = this.el.getBoundingClientRect();
    const r = anchor.getBoundingClientRect();
    const menu = this.buildMenu(
      kids.map((c) => ({ label: plainText(c.text) || t("canvas.emptyNode"), active: c === current, run: () => this.focusOn(c), color: c.color && c.color !== NO_FILL ? c.color : null })),
      null,
      () => this.closeCrumbMenu(),
      { x: r.left - host.left, y: r.bottom - host.top + 4 },
      anchor,
    );
    menu.classList.add("mm-crumb-menu");
    // 禅模式下菜单开着时面包屑一直显示：样式按这个类，不用 :has
    this.el.classList.add("has-crumb-menu");
    if (r.top - host.top > host.height / 2) menu.style.top = `${Math.max(4, r.top - host.top - 4 - menu.offsetHeight)}px`;
    this.crumbMenu = menu;
  }

  private closeCrumbMenu(): void {
    this.crumbMenu?.remove();
    this.crumbMenu = null;
    this.el.classList.remove("has-crumb-menu");
  }

  // ---------- 拖入与图片粘贴 ----------

  private async handleDrop(ev: DragEvent, target: MindNode): Promise<void> {
    if (!this.doc) return;
    const vaultFiles = this.opts.host?.getDraggedFiles?.() ?? null;
    const created: MindNode[] = [];
    if (vaultFiles?.length) {
      for (const f of vaultFiles) {
        const n = addChild(target, this.doc.style, f.isImage ? `![[${f.linktext}]]` : `[[${f.linktext}]]`);
        created.push(n);
      }
    } else {
      const files = [...(ev.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (files.length) {
        await this.insertImageFiles(files, target);
        return;
      }
      const text = ev.dataTransfer?.getData("text/plain")?.trim();
      if (!text) return;
      const n = addChild(target, this.doc.style, /^https?:\/\//.test(text) ? `[${text.replace(/^https?:\/\//, "").slice(0, 40)}](${text})` : text);
      created.push(n);
    }
    if (!created.length) return;
    if (target.folded) target.folded = false;
    this.select(null);
    created.forEach((n, i) => this.select(n, i === 0 ? "replace" : "add"));
    this.render();
    this.notify();
  }

  /** 图片文件存成附件，返回嵌入用的链接文本；失败给提示、返回 null */
  private async saveImageFile(f: File): Promise<string | null> {
    // 装了 gogoga Image：交给它存，和 Markdown 模式里粘贴的图同样命名、同样格式
    if (f.type.startsWith("image/")) {
      const via = await this.opts.host?.saveImageVia?.(f).catch(() => null);
      if (via) return via;
    }
    const save = this.opts.host?.saveBinary;
    if (!save) {
      this.opts.host?.notice?.(t("notice.saveImageUnsupported"));
      return null;
    }
    try {
      const ext = (f.type.split("/")[1] || "png").replace("jpeg", "jpg");
      // 和 Obsidian 自己粘贴图片一样用本地时间（以前用 UTC，差几个小时；Custom Attachment Location 按「刚粘贴的」认名字，认不出就不改名，#76）
      const d = new Date();
      const p2 = (n: number) => String(n).padStart(2, "0");
      const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
      // 剪贴板、手机相册给的是 image.png / image.jpg 这种通用名：换成和 Obsidian 粘贴图片一样的名字
      const name = f.name && !/^image\.\w+$/i.test(f.name) ? f.name : `Pasted image ${stamp}.${/\.(\w+)$/.exec(f.name)?.[1] ?? ext}`;
      return await save(name, await f.arrayBuffer());
    } catch (e) {
      this.opts.host?.notice?.(t("notice.saveImageFailed", { error: (e as Error).message }));
      return null;
    }
  }

  /** 图片存成附件，追加到节点备注的末尾；正在编辑这个节点的文字时不打断，提交时备注图标一起出来 */
  private async addImagesToNote(node: MindNode, files: File[]): Promise<void> {
    const links: string[] = [];
    for (const f of files) {
      const link = await this.saveImageFile(f);
      if (link) links.push(`![[${link}]]`);
    }
    if (!links.length) return;
    node.note = this.storeNote(node, [unescapeNote(node.note), ...links].filter(Boolean).join("\n"));
    this.opts.host?.notice?.(t("notice.imageAddedToNote"));
    if (this.editing !== node) this.render();
    this.notify();
  }

  /**
   * 「插入图片或视频」（#40）：手机上没法往节点里粘贴、拖文件，用系统的选文件框。
   * 选好的存成附件（照 Obsidian 的附件位置设置），嵌入接在节点文字后面，图片、视频直接显示在节点上。
   * 中心主题是文件名的时候不能往文字里加（会把文件改名），改成插成子节点
   */
  private pickMedia(node: MindNode): void {
    if (!this.opts.editable) return;
    if (!this.opts.host?.saveBinary) {
      this.opts.host?.notice?.(t("notice.saveImageUnsupported"));
      return;
    }
    const doc = this.el.ownerDocument;
    const input = doc.body.createEl("input", { type: "file" });
    input.multiple = true;
    input.accept = "image/*,video/*,audio/*";
    input.setCssStyles({ display: "none" });
    const done = () => input.remove();
    input.addEventListener("change", () => {
      const files = [...(input.files ?? [])];
      done();
      if (files.length) void this.addMediaToNode(node, files);
    });
    input.addEventListener("cancel", done);
    input.click();
  }

  private async addMediaToNode(node: MindNode, files: File[]): Promise<void> {
    if (!this.doc) return;
    if (!node.parent && !this.doc.rootFromHeading) {
      await this.insertImageFiles(files, node);
      return;
    }
    const links: string[] = [];
    for (const f of files) {
      const link = await this.saveImageFile(f);
      if (link) links.push(`![[${link}]]`);
    }
    if (!links.length) return;
    const live = this.nodeById.get(node.id) ?? node;
    live.text = [live.text.trimEnd(), ...links].filter(Boolean).join(" ");
    this.render();
    this.notify();
    const active = this.el.ownerDocument.activeElement;
    if (!active || active === this.el.ownerDocument.body || this.el.contains(active)) this.refocus();
  }

  /** 把图片文件存成附件并作为子节点插入 */
  private async insertImageFiles(files: File[], target: MindNode | null): Promise<void> {
    if (!this.doc || !target) return;
    if (!this.opts.host?.saveBinary) {
      this.opts.host?.notice?.(t("notice.saveImageUnsupported"));
      return;
    }
    const created: MindNode[] = [];
    for (const f of files) {
      try {
        const link = await this.saveImageFile(f);
        if (!link) continue;
        created.push(addChild(target, this.doc.style, `![[${link}]]`));
      } catch (e) {
        this.opts.host?.notice?.(t("notice.saveImageFailed", { error: (e as Error).message }));
      }
    }
    if (!created.length) return;
    if (target.folded) target.folded = false;
    this.select(null);
    created.forEach((n, i) => this.select(n, i === 0 ? "replace" : "add"));
    this.render();
    this.notify();
    // 存附件要等一会儿，期间点过的按钮、菜单可能已经没了，焦点落到 body 上，⌘Z 就到不了画布。
    // 焦点还在画布里或者已经丢了，就收回来；用户点去了别处则不抢
    const active = this.el.ownerDocument.activeElement;
    if (!active || active === this.el.ownerDocument.body || this.el.contains(active)) this.refocus();
  }

  // ---------- 复制节点链接 ----------

  async copyNodeLink(node: MindNode, alias = false): Promise<void> {
    const base = this.opts.host?.fileBasename?.();
    if (!base) return;
    let link: string;
    if (!node.parent) link = `[[${base}]]`;
    else if (node.kind === "heading") link = `[[${base}#${plainText(node.text).replace(/[#|[\]]/g, " ").trim()}]]`;
    else {
      if (!node.blockId) {
        if (!this.opts.editable) {
          this.opts.host?.notice?.(t("notice.noBlockId"));
          return;
        }
        node.blockId = newBlockId();
        this.notify();
      }
      link = `[[${base}#^${node.blockId}]]`;
    }
    if (alias) {
      // 别名里不能有 | [ ]（会把链接截断），换行、多个空格并成一个
      const label = plainText(node.text).replace(/[|[\]]/g, " ").replace(/\s+/g, " ").trim();
      if (label && label !== base) link = `${link.slice(0, -2)}|${label}]]`;
    }
    try {
      await navigator.clipboard.writeText(link);
      this.opts.host?.notice?.(t("notice.copied", { link }));
    } catch {
      this.opts.host?.notice?.(t("notice.copyFailed"));
    }
  }

  /** 把节点里的图片以 PNG 放进剪贴板：剪贴板只认 PNG，其他格式先画到 canvas 上转一下 */
  /**
   * 「编辑图片 ▸」：gogoga Image 的编辑项。没装图片插件时灰着、说明装上就能用；网络图片、GIF、SVG 这些不能编辑的不出这一项。
   * 改的是图片文件本身，节点文字不变；标注另存新图时把节点里这张图的链接换成新图（⌘Z 撤回）
   */
  private imageEditEntry(node: MindNode, img: HTMLImageElement): MenuEntry | null {
    const raw = img.dataset.mmRaw;
    const link = img.dataset.mmLink;
    if (!raw || !link || /^[a-z][\w+.-]*:/i.test(link) || !img.closest(".mm-label")) return null;
    const title = t("menu.editImage");
    // 菜单弹出时就记下是节点里同一原文的第几张（之后节点可能重画、img 不在了）
    const label = img.closest(".mm-label");
    const nth = Math.max(0, label ? [...label.querySelectorAll<HTMLImageElement>("img.mm-img")].filter((x) => x.dataset.mmRaw === raw).indexOf(img) : 0);
    const items = this.opts.host?.imageEditItems?.(link, {
      changed: () => this.reloadImages(),
      annotated: (linktext) => this.relinkImage(node, raw, link, nth, linktext),
    });
    if (items === undefined) return null;
    if (items === null) return { id: "editImage", title, icon: "crop", disabled: true, why: t("why.needImagePlugin") };
    if (!items.length) return null;
    return { id: "editImage", title, icon: "crop", submenu: items.map((it) => ({ title: it.title, icon: it.icon, run: it.run })) };
  }

  /**
   * 图片文件改过：画布上的图重新取地址（资源地址带修改时间，变了浏览器才重新加载）。
   * 所在笔记改名、移动后也调：相对路径的图要从新位置重新找
   */
  reloadImages(): void {
    const resolve = this.opts.host?.resolveImage;
    if (!resolve) return;
    for (const img of this.el.querySelectorAll<HTMLImageElement>("img.mm-img[data-mm-link]")) {
      const src = resolve(img.dataset.mmLink!);
      if (src && src !== img.getAttribute("src")) img.src = src;
    }
    this.reflow();
  }

  /** 标注另存的新图：把节点文字里这张图（同一原文的第几次出现）的链接换成新图，宽度等参数留着 */
  private relinkImage(node: MindNode, raw: string, link: string, nth: number, linktext: string): void {
    const live = this.nodeById.get(node.id);
    if (!live) return;
    // Markdown 写法的链接里空格要转义
    const target = raw.startsWith("![[") ? linktext : encodeURI(linktext);
    const next = raw.replace(link, target);
    let at = -1;
    for (let k = 0, from = 0; k <= nth; k++) {
      at = live.text.indexOf(raw, from);
      if (at < 0) return;
      from = at + raw.length;
    }
    live.text = live.text.slice(0, at) + next + live.text.slice(at + raw.length);
    this.render();
    this.notify();
  }

  private async copyImage(img: HTMLImageElement): Promise<void> {
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        const src = new Image();
        src.crossOrigin = "anonymous";
        src.onload = () => {
          const c = createEl("canvas");
          c.width = src.naturalWidth;
          c.height = src.naturalHeight;
          c.getContext("2d")?.drawImage(src, 0, 0);
          c.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png");
        };
        src.onerror = () => reject(new Error("load"));
        src.src = img.currentSrc || img.src;
      });
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      this.opts.host?.notice?.(t("notice.imageCopied"));
    } catch {
      this.opts.host?.notice?.(t("notice.copyFailed"));
    }
  }

  // ---------- 图片缩放手柄 ----------

  /** 选中含图片的节点时，在图片右下角放一个拖拽手柄 */
  /**
   * 节点右边缘的宽度手柄：一条铺满右边、平时透明的窄条，拖动改宽（文字跟着换行），双击见 toggleWidth。
   * 选中的节点一直有；设置里打开「悬停调宽度」后，鼠标指着的节点也有，不用先选中，竖条（选中的也一样）指到边上才显示。图片/视频节点有自己的手柄
   */
  private updateWidthHandle(): void {
    if (this.widthResize) return;
    const target = this.widthHandleTarget();
    const el = target ? this.els.get(target.id) : undefined;
    const usable = target && el && !el.querySelector("img.mm-img, iframe.mm-frame, video.mm-media") ? target : null;
    // 悬停调宽度打开时，选中的节点也一样：竖条平时透明，指到右边缘才出现
    const hover = !!usable && !!this.opts.widthHandleOnHover?.();
    // 还是同一个节点、同一个元素：留着，悬停时鼠标在节点里移动不会一直重建
    const kept = this.widthHandle;
    if (usable && kept && kept.parentElement === el && this.widthHandleNode === usable) {
      kept.classList.toggle("is-hover", hover);
      return;
    }
    this.widthHandle?.remove();
    this.widthHandle = null;
    this.widthHandleNode = null;
    if (!usable || !el) return;
    const node = usable;
    // 左侧分支向左长：手柄放在外侧（左边），往左拖是变宽
    const dir: 1 | -1 = el.dataset.side === "left" ? -1 : 1;
    const handle = createDiv();
    handle.className = "mm-width-handle" + (dir < 0 ? " is-left" : "") + (hover ? " is-hover" : "");
    // 鼠标停一会儿才出提示：路过、直接拖的时候不弹出来挡住旁边的节点（B 站落尘-书生）
    this.tip(handle, t("canvas.resizeWidth"), "fixed", dir < 0 ? "left" : "right", 1200);
    el.append(handle);
    /** 这次按下以后拖过没有：拖完松手也会来一次 click */
    let dragged = false;
    handle.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.stopPropagation();
      ev.preventDefault();
      dragged = false;
      // 表格里的格子：拖的是整列（跨列的格子、标题横条拖的是最后一列），多选时也只改这一列
      const column = this.columnOf(node);
      if (column && !column.target) return this.fileRootNotice();
      // 框选了好几个、拖的是其中一个：选中的节点（图片、视频节点除外）一起设成同样宽度
      const group = (this.selected.size > 1 && this.selected.has(node) ? [...this.selected] : [node])
        .filter((n) => !this.isFileRoot(n))
        .map((n) => ({ node: n, el: this.els.get(n.id)! }))
        .filter((g) => g.el && !g.el.querySelector("img.mm-img, iframe.mm-frame, video.mm-media"))
        .map((g) => ({ ...g, w: g.el.offsetWidth }));
      this.widthResize = { node, el, startWorldX: this.toWorld(ev.clientX, ev.clientY).x, startW: el.offsetWidth, dir, group, ...(column?.target ? { column: { holders: column.holders, target: column.target, before: column.before } } : {}) };
      try {
        handle.setPointerCapture(ev.pointerId);
      } catch {
        // 合成事件
      }
    });
    // 按世界坐标算：贴边自动平移时指针不动、画布在动，宽度照样跟着长
    const apply = (clientX: number, clientY: number) => {
      const r = this.widthResize;
      if (!r) return;
      const dx = this.toWorld(clientX, clientY).x - r.startWorldX;
      const w = Math.max(NODE_MIN_WIDTH, Math.min(NODE_MAX_WIDTH, r.startW + r.dir * dx));
      if (!r.moved && Math.abs(dx) < 1) return;
      r.moved = true;
      dragged = true;
      if (r.column) {
        this.cellDrag = { target: r.column.target, holders: new Set(r.column.holders), w: columnWidth(w - r.column.before) };
        this.reflow(r.node);
        this.positionNodebar();
        return;
      }
      for (const g of r.group) {
        this.alignedEls.delete(g.el);
        g.el.classList.add("has-width");
        g.el.style.width = `${Math.round(w)}px`;
      }
      if (r.group.length > 1) this.reflow();
      else this.reflow(r.node);
      this.positionNodebar();
    };
    handle.addEventListener("pointermove", (ev) => {
      if (!this.widthResize) return;
      ev.stopPropagation();
      apply(ev.clientX, ev.clientY);
      const { clientX, clientY } = ev;
      this.updateAutoScroll(clientX, clientY, () => apply(clientX, clientY));
    });
    const finish = (ev: PointerEvent) => {
      const r = this.widthResize;
      if (!r) return;
      ev.stopPropagation();
      this.stopAutoScroll();
      this.widthResize = null;
      // 只是点了一下（双击的前两下）没拖：什么都不改。不然框选了几个时，点一下就把它们都设成这个节点的宽度，
      // 还会重画掉手柄，第二下落在新手柄上、双击不触发
      const cell = this.cellDrag;
      this.cellDrag = null;
      if (!r.moved) return;
      if (r.column) {
        if (!cell) return;
        const same = cell.target.width === cell.w && r.column.holders.every((n) => n === cell.target || !n.width);
        if (!same) setColumnWidth(r.column.holders, cell.target, cell.w);
        this.render();
        if (!same) this.notify();
        return;
      }
      const w = Math.round(r.el.offsetWidth);
      if (r.group.every((g) => g.w === w && (g.node.width ?? g.w) === w)) return;
      for (const g of r.group) g.node.width = w;
      this.render();
      this.notify();
    };
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("pointercancel", finish);
    // 手柄上的单击、双击都不落到节点和画布上（不选中、不进编辑）
    handle.addEventListener("click", (ev) => {
      ev.stopPropagation();
      // 表格的格子：折叠按钮也在右边线上，和手柄叠在一起。拖是改宽度，在按钮上点一下是折叠
      const fold = !dragged && this.cellEls.has(el) ? el.querySelector<HTMLElement>(".mm-toggle") : null;
      const b = fold?.getBoundingClientRect();
      if (fold && b && ev.clientX >= b.left && ev.clientX <= b.right && ev.clientY >= b.top && ev.clientY <= b.bottom) fold.click();
    });
    handle.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      this.toggleWidth(node);
    });
    this.widthHandle = handle;
    this.widthHandleNode = node;
  }

  /** 谁该有宽度手柄：悬停打开时是鼠标指着的节点，否则（或没指着）是唯一选中的节点；编辑、拖动中都没有 */
  private widthHandleTarget(): MindNode | null {
    if (!this.opts.editable || this.editing || this.drag) return null;
    const hovered = this.hoverNode;
    // 用文件名当中心主题的宽度存不下（见 isFileRoot），不给手柄；在表格里给：宽度能存在同列别的格子上，存不下的拖了会说明
    const ok = (n: MindNode) => !this.isFileRoot(n) || this.inTable(n);
    if (hovered && this.opts.widthHandleOnHover?.() && this.els.has(hovered.id)) return ok(hovered) ? hovered : null;
    // 框选了好几个：手柄在主选中的那个上，拖它就一起改（见 updateWidthHandle）
    return this.primary && this.selected.has(this.primary) && ok(this.primary) ? this.primary : null;
  }

  /**
   * node 是表格里的格子：它的宽度由哪些格子决定、存在哪个格子上。target 为 null：这一列只有文件名当的中心主题，存不下。
   * 不在表格里返回 null
   */
  private columnOf(node: MindNode): { holders: MindNode[]; target: MindNode | null; before: number } | null {
    const c = this.layout && tableColumn(this.layout.placed, node);
    if (!c) return null;
    const holders = c.holders.filter((n) => !this.isFileRoot(n));
    return { holders, target: this.isFileRoot(c.target) ? (holders[0] ?? null) : c.target, before: c.before };
  }

  /** 这几个节点的宽度是谁定的：普通节点是自己，表格里的格子是同一列设过宽度的格子 */
  private widthOwners(nodes: MindNode[]): MindNode[] {
    const out = new Set<MindNode>();
    for (const n of nodes) for (const h of this.columnOf(n)?.holders ?? [n]) if (h.width) out.add(h);
    return [...out];
  }

  /** 把量好的宽度写到节点上；表格里的格子写到它那一列 */
  private writeWidths(widths: Map<MindNode, number>): void {
    const columns = new Map<MindNode, { holders: MindNode[]; w: number }>();
    for (const [n, w] of widths) {
      const c = this.columnOf(n);
      if (!c) n.width = w;
      else if (c.target) {
        const key = c.holders[0];
        const was = columns.get(key);
        columns.set(key, { holders: c.holders, w: Math.max(was?.w ?? 0, columnWidth(w - c.before)) });
      }
    }
    for (const { holders, w } of columns.values()) setColumnWidth(holders, this.columnOf(holders[0])?.target ?? holders[0], w);
  }

  /** 鼠标指着的节点变了：悬停调宽度打开时把手柄挪过去；移到概要主题上时也显示对应范围手柄 */
  private setHoverNode(node: MindNode | null): void {
    const prev = this.hoverNode;
    this.hoverNode = node;
    // 同一个节点也要看一下：开关刚打开时鼠标可能本来就停在节点上；手柄没变时 updateWidthHandle 什么都不做
    if (this.opts.widthHandleOnHover?.()) this.updateWidthHandle();
    const canEdit = this.opts.editable && !this.present && !this.drag;
    if (canEdit && node && isSummaryTopic(node) && node.topicOf) {
      this.setHoverGroup(node.topicOf, "summary");
    } else if (prev && isSummaryTopic(prev) && prev !== node) {
      this.setHoverGroup(null);
    }
  }

  /**
   * 双击宽度手柄：设过宽度的恢复自动宽度；自动宽度、文字折了行的拉成一行（最宽 NODE_MAX_WIDTH），
   * 已经是一行的不动
   */
  toggleWidth(node: MindNode): void {
    if (!this.opts.editable) return;
    // 框选了好几个、双击的是其中一个：有折行的就一起拉成一行，都不折行了就一起恢复自动宽度（B 站反馈：一个个拉太慢）
    if (this.selected.size > 1 && this.selected.has(node)) {
      const group = [...this.selected].filter((n) => !this.isFileRoot(n));
      if (!this.fitOneLine(group)) this.resetWidths(group);
      return;
    }
    if (this.columnOf(node)) {
      // 表格里：这一列拖过宽度就恢复，没拖过、文字折了行的拉成一行
      const owners = this.widthOwners([node]);
      if (owners.length) this.resetWidths(owners);
      else this.fitOneLine([node]);
      return;
    }
    if (this.isFileRoot(node)) return;
    if (node.width) {
      this.resetWidth(node);
      return;
    }
    const el = this.els.get(node.id);
    if (!el) return;
    const now = el.offsetWidth;
    el.classList.add("has-width");
    // 量的是缩放后的屏幕宽度，换回画布上的宽度；往上取整，免得差零点几像素又折一行
    const one = Math.ceil(el.getBoundingClientRect().width / this.k);
    el.classList.remove("has-width");
    if (one <= now + 1) return;
    node.width = Math.max(NODE_MIN_WIDTH, Math.min(NODE_MAX_WIDTH, one));
    this.render();
    this.notify();
  }

  /** 编辑框里的文字 → 存进节点的（按设置决定要不要留中间的空行） */
  private fromEdit(text: string): string {
    return fromEditableText(text, this.opts.keepBlankLines?.() ?? false, this.opts.keepEdgeSpaces?.() ?? false);
  }

  private toEdit(text: string): string {
    return toEditableText(text, this.opts.keepEdgeSpaces?.() ?? false);
  }

  /** 拆分方式：内置的几种，加上设置里自定义的 */
  private splitRules(): { label: string; rule: SplitRule }[] {
    return [
      { label: t("split.comma"), rule: { kind: "comma" } },
      { label: t("split.period"), rule: { kind: "period" } },
      { label: t("split.semicolon"), rule: { kind: "semicolon" } },
      { label: t("split.number"), rule: { kind: "number" } },
      ...(this.opts.split?.().custom ?? []).map((c): { label: string; rule: SplitRule } => ({ label: c.name, rule: { kind: "chars", chars: c.chars } })),
    ];
  }

  private splitPrefs(): { keepOriginal: boolean; keepDelims: boolean } {
    const s = this.opts.split?.();
    return { keepOriginal: s?.keepOriginal ?? true, keepDelims: s?.keepDelims ?? false };
  }

  /** 右键的是选中的节点之一时就是选中的这几个，否则只有它；只留下文字能拆出两段以上的 */
  private splittable(node: MindNode, rule: SplitRule = { kind: "comma" }): { node: MindNode; prefix: string; lead: string; parts: string[] }[] {
    const nodes = this.selected.has(node) ? [...this.selected] : [node];
    const { keepDelims } = this.splitPrefs();
    return nodes.flatMap((n) => {
      // 开头的标记（emoji）和任务框留在原节点上，只拆后面的文字
      const { rest } = splitMarkers(n.text);
      const body = rest.replace(/^\[( |x|X)\]\s+/, "");
      const prefix = n.text.endsWith(body) ? n.text.slice(0, n.text.length - body.length) : "";
      const r = splitText(body, rule, keepDelims);
      return r ? [{ node: n, prefix, lead: r.lead, parts: r.parts }] : [];
    });
  }

  /**
   * 按 rule 把节点文字拆成几段。保留原文字（默认）：每段一个子节点，接在已有的子节点后面，节点自己的文字不动。
   * 不保留：拆出来的几段代替这个节点、放在原来那一层（第一段就是这个节点，子节点、备注、颜色都留着），
   * 序号前面有文字（「水果：1. 苹果 2. 梨」）时节点留下那段文字、各项成为子节点；中心主题、概要没有同级，照旧加成子节点
   */
  splitIntoChildren(node: MindNode, rule: SplitRule = { kind: "comma" }): void {
    if (!this.opts.editable || !this.doc) return;
    const list = this.splittable(node, rule);
    if (!list.length) return;
    const { keepOriginal } = this.splitPrefs();
    for (const { node: n, prefix, lead, parts } of list) {
      n.folded = false;
      if (keepOriginal || !n.parent || isSummaryTopic(n)) {
        for (const p of parts) addChild(n, this.doc.style, p);
      } else if (lead) {
        n.text = prefix + lead;
        for (const p of parts) addChild(n, this.doc.style, p);
      } else {
        n.text = prefix + parts[0];
        let prev = n;
        for (const p of parts.slice(1)) prev = addSibling(prev, p) ?? prev;
      }
    }
    this.render();
    this.notify();
  }

  /**
   * 编辑节点时只拆选中的文字：拆出来的几段接成这个节点的子节点。不保留原文字时把选中的那段从节点里去掉
   * （选中的就是全部文字时，和整个节点拆分一样：由拆出来的几段代替这个节点）
   */
  /**
   * 编辑中按 Tab / ⌘↵：光标后面的字拆出去成子节点 / 下一个兄弟节点，接着编辑新节点（光标在末尾）。
   * 原节点留前半段，备注、标记、颜色都留在原节点上；拆分和新节点算一步撤销。拆不了返回 false
   */
  private splitEditAtCaret(asSibling: boolean): boolean {
    const ed = this.nodeEditor;
    const node = this.editing;
    if (!ed || !node || !this.doc || !this.opts.editable || ed.composing || this.linkSuggest) return false;
    const { from, to } = ed.selection;
    if (from !== to) return false;
    // 手机上回车换行时 ⌘↵ 是确认，不拆
    if (asSibling && (!node.parent || isSummaryTopic(node) || this.isFloating(node) || this.opts.enterNewline?.())) return false;
    const parts = splitAtCaret(ed.text, from);
    if (!parts) return false;
    const head = this.fromEdit(dropEmptyColors(parts.head));
    const tail = this.fromEdit(dropEmptyColors(parts.tail));
    if (!tail || !splitMarkers(head).rest.trim()) return false;
    const wasNew = this.editingIsNew;
    // 先把前半段写进节点、加好新节点，再取消编辑（取消 = 用节点现在的字）：新建的节点也不会因为「没写字」被删掉
    node.text = head;
    let made: MindNode | null;
    if (asSibling) {
      made = addSibling(node, tail, true);
      if (made) this.followSide(made, node);
    } else {
      node.folded = false;
      continueHierarchy(node);
      made = addChild(node, this.doc.style, tail);
    }
    if (!made) return false;
    this.commitEdit(true, false);
    // commitEdit 对新节点已经存过一次；不是新节点要自己存，拆分算一步
    if (!wasNew) this.notify();
    this.select(made);
    this.render();
    this.startEdit(made, false, "end");
    this.followSelection(made);
    return true;
  }

  private splitSelection(rule: SplitRule): void {
    const ed = this.nodeEditor;
    const node = this.editing;
    if (!ed || !node || !this.doc || !this.opts.editable) return;
    const { from, to } = ed.visibleSelection;
    if (from === to) return;
    const { keepOriginal, keepDelims } = this.splitPrefs();
    const text = ed.savedText;
    const res = splitText(text.slice(from, to), rule, keepDelims);
    if (!res) {
      this.opts.host?.notice?.(t("split.none"));
      return;
    }
    const remaining = keepOriginal ? text : text.slice(0, from) + res.lead + text.slice(to);
    // 编辑框里的文字自己定：先取消编辑（不提交、不记一步撤销），再一次改好、记一步
    this.commitEdit(true, false);
    const parts = res.parts.map((p) => this.fromEdit(p));
    const whole = !keepOriginal && !splitMarkers(this.fromEdit(remaining)).rest.trim();
    if (whole && node.parent && !isSummaryTopic(node)) {
      const head = this.fromEdit(remaining).trim();
      node.text = head ? `${head} ${parts[0]}` : parts[0];
      let prev = node;
      for (const p of parts.slice(1)) prev = addSibling(prev, p) ?? prev;
    } else {
      node.text = this.fromEdit(remaining).replace(/\s+$/, "");
      node.folded = false;
      for (const p of parts) addChild(node, this.doc.style, p);
    }
    this.select(node);
    this.render();
    this.el.focus({ preventScroll: true });
    this.notify();
  }

  /** 备注的纯文字，备注列表用；节点框里画着的表格不算备注，没有备注返回空串 */
  noteText(node: MindNode): string {
    const note = this.noteShown(node);
    if (!note.trim()) return "";
    const raw = unescapeNote(note);
    return noteSearchText(raw).trim() || raw.trim();
  }

  /** 撤销 / 重做（大纲面板里按 ⌘Z 时用） */
  undo(redo = false): void {
    if (redo) this.opts.onRedo?.();
    else this.opts.onUndo?.();
  }

  /** 打开这条备注：能改就直接编辑（在图上展开着的在原位改），不能改就打开看 */
  openNote(node: MindNode): void {
    if (!this.els.has(node.id)) return;
    if (!this.opts.editable || this.recite) {
      if (this.popover?.dataset.id !== node.id) this.toggleNotePopover(node);
      else if (this.popoverMode === "hover") this.promoteHoverPopover();
      return;
    }
    const card = this.noteEls.get(node.id);
    if (card) this.editNoteCard(node, card);
    else this.toggleNotePopover(node, true);
  }

  /** 删掉备注：右键的是选中的节点之一时，选中的几个一起删 */
  deleteNote(node: MindNode): void {
    if (!this.opts.editable) return;
    const targets = (this.selected.has(node) ? [...this.selected] : [node]).filter((n) => this.noteShown(n));
    if (!targets.length) return;
    // 先关掉开着的备注弹窗：关的时候会把编辑框里的内容存回去
    this.closePopover();
    // 节点框里的表格也存在备注里：删备注只删表格以外的部分
    for (const n of targets) n.note = this.nodeTable(n) ? noteOnlyTable(n.note) : "";
    this.render();
    this.notify();
  }

  resetWidth(node: MindNode): void {
    if (!this.opts.editable || !node.width) return;
    node.width = undefined;
    this.render();
    this.notify();
  }

  /**
   * 量每个节点不折行时要多宽：只返回现在折了行的（图片、视频节点不算）。设过宽度的也按内容量；
   * 量的是缩放后的屏幕宽度，换回画布上的宽度；往上取整，免得差零点几像素又折一行
   */
  private oneLineWidths(nodes: MindNode[]): Map<MindNode, number> {
    const out = new Map<MindNode, number>();
    for (const n of nodes) {
      const el = this.els.get(n.id);
      if (!el || el.querySelector("img.mm-img, iframe.mm-frame, video.mm-media")) continue;
      const now = el.offsetWidth;
      const had = el.classList.contains("has-width");
      const w0 = el.style.width;
      // 表格里的格子撑满了格子，先撤掉才量得到文字有多宽
      const cell = this.cellEls.has(el);
      if (cell) el.classList.remove("is-cell");
      el.setCssStyles({ width: "" });
      el.classList.add("has-width");
      const one = Math.ceil(el.getBoundingClientRect().width / this.k);
      el.setCssStyles({ width: w0 });
      if (!had) el.classList.remove("has-width");
      if (cell) el.classList.add("is-cell");
      if (one > now + 1) out.set(n, Math.max(NODE_MIN_WIDTH, Math.min(NODE_MAX_WIDTH, one)));
    }
    return out;
  }

  /** 把几个节点里折了行的都拉成一行（一步撤销）；没有折行的返回 false */
  private fitOneLine(nodes: MindNode[]): boolean {
    if (!this.opts.editable) return false;
    const widths = this.oneLineWidths(nodes);
    if (!widths.size) return false;
    this.writeWidths(widths);
    this.render();
    this.notify();
    return true;
  }

  /** 几个节点一起恢复自动宽度（一步撤销） */
  private resetWidths(nodes: MindNode[]): void {
    const owners = this.widthOwners(nodes);
    if (!this.opts.editable || !owners.length) return;
    for (const n of owners) n.width = undefined;
    this.render();
    this.notify();
  }

  private updateImageHandle(): void {
    this.updateWidthHandle();
    if (this.imgResize) return;
    this.imgHandle?.remove();
    this.imgHandle = null;
    if (!this.opts.editable || !this.primary || this.editing) return;
    const el = this.els.get(this.primary.id);
    // 嵌入的脑图预览：手柄拖宽高（写成 ![[脑图|宽x高]]）。预览里面的图片、视频不算这个节点的
    const mapBox = el ? ([...el.querySelectorAll<HTMLElement>(".mm-map-preview")].find((p) => !p.parentElement?.closest(".mm-map-preview")) ?? null) : null;
    if (el && mapBox) return this.mapResizeHandle(el, mapBox, this.primary);
    const iframe = el?.querySelector<HTMLIFrameElement>("iframe.mm-frame");
    // 视频和图片一样只调宽度（写成 ![[片段.mp4|宽度]]），高度跟着画面比例
    const video = iframe ? null : el?.querySelector<HTMLVideoElement>("video.mm-media");
    const img = iframe || video ? null : el?.querySelector<HTMLImageElement>("img.mm-img");
    const box = iframe ?? video ?? img;
    if (!el || !box || (img && !img.complete)) return;
    const frame = !!iframe;
    const handle = createDiv();
    handle.className = "mm-img-handle";
    this.tip(
      handle,
      frame ? t("canvas.resizeFrame") : video ? t("canvas.resizeVideo") : t("canvas.resizeImage"),
      "fixed",
      "right",
    );
    el.append(handle);
    this.placeImageHandle(handle, box);
    const node = this.primary;
    handle.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      this.imgResize = {
        node,
        box,
        frame,
        startX: ev.clientX,
        startY: ev.clientY,
        startW: box.clientWidth,
        startH: box.clientHeight,
        handle,
      };
      try {
        handle.setPointerCapture(ev.pointerId);
      } catch {
        // 合成事件
      }
    });
    handle.addEventListener("pointermove", (ev) => {
      const r = this.imgResize;
      if (!r) return;
      ev.stopPropagation();
      const dx = (ev.clientX - r.startX) / this.k;
      const dy = (ev.clientY - r.startY) / this.k;
      if (r.frame) {
        // 默认锁宽高比（视频基本都是 16:9），按住 Shift 才单独拉高度
        const w = Math.max(FRAME_MIN, Math.min(FRAME_MAX, r.startW + dx));
        const h = ev.shiftKey
          ? Math.max(FRAME_MIN, Math.min(FRAME_MAX, r.startH + dy))
          : Math.max(FRAME_MIN, Math.min(FRAME_MAX, (w * r.startH) / r.startW));
        r.box.style.width = `${Math.round(w)}px`;
        r.box.style.height = `${Math.round(h)}px`;
      } else {
        const w = Math.max(IMAGE_MIN_WIDTH, Math.min(getImageMaxWidth(), r.startW + dx));
        r.box.classList.add("has-size");
        r.box.style.width = `${Math.round(w)}px`;
      }
      this.reflow();
      this.placeImageHandle(r.handle, r.box);
    });
    const finish = (ev: PointerEvent) => {
      const r = this.imgResize;
      if (!r) return;
      ev.stopPropagation();
      this.imgResize = null;
      const w = Math.round(r.box.clientWidth);
      const h = Math.round(r.box.clientHeight);
      if (w === r.startW && h === r.startH) return;
      if (r.frame) {
        // 不能走 render()：重建标签会把 iframe 摘下来再插回去，视频就从头开始了。
        // 尺寸已经是行内样式的样子，只把文本同步回去即可。
        r.node.text = setFrameSize(r.node.text, { w, h });
        this.notify();
        return;
      }
      r.node.text = setImageWidth(r.node.text, w);
      this.render();
      this.notify();
    };
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("pointercancel", finish);
    handle.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      if (frame) {
        node.text = setFrameSize(node.text, null);
        box.style.width = `${FRAME_DEFAULT_W}px`;
        box.style.height = `${FRAME_DEFAULT_H}px`;
        this.reflow();
        this.placeImageHandle(handle, box);
        this.notify();
        return;
      }
      node.text = setImageWidth(node.text, null);
      this.render();
      this.notify();
    });
    this.imgHandle = handle;
  }

  /** 节点里嵌入的脑图预览右下角的手柄：宽高随便拖，松手写进链接（![[脑图|480x300]]）；双击恢复默认大小 */
  private mapResizeHandle(el: HTMLElement, box: HTMLElement, node: MindNode): void {
    const link = box.dataset.link ?? "";
    const handle = createDiv();
    handle.className = "mm-img-handle";
    this.tip(handle, t("canvas.resizeMap"), "fixed", "right");
    el.append(handle);
    this.placeImageHandle(handle, box);
    let drag: { x: number; y: number; w: number; h: number } | null = null;
    handle.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      drag = { x: ev.clientX, y: ev.clientY, w: box.offsetWidth, h: box.offsetHeight };
      this.imgResize = { node, box: box as unknown as HTMLImageElement, frame: false, startX: ev.clientX, startY: ev.clientY, startW: drag.w, startH: drag.h, handle };
      try {
        handle.setPointerCapture(ev.pointerId);
      } catch {
        // 合成事件
      }
    });
    handle.addEventListener("pointermove", (ev) => {
      if (!drag) return;
      ev.stopPropagation();
      const w = Math.max(MAP_MIN_W, Math.min(MAP_MAX_W, drag.w + (ev.clientX - drag.x) / this.k));
      const h = Math.max(MAP_MIN_H, Math.min(MAP_MAX_H, drag.h + (ev.clientY - drag.y) / this.k));
      box.setCssProps({ "--mm-map-w": `${Math.round(w)}px`, "--mm-map-h": `${Math.round(h)}px` });
      this.reflow();
      this.placeImageHandle(handle, box);
    });
    const finish = (ev: PointerEvent) => {
      if (!drag) return;
      ev.stopPropagation();
      const start = drag;
      drag = null;
      this.imgResize = null;
      const w = box.offsetWidth;
      const h = box.offsetHeight;
      if (w === start.w && h === start.h) return;
      node.text = setMapSize(node.text, link, { w, h });
      this.render();
      this.notify();
    };
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("pointercancel", finish);
    handle.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      const next = setMapSize(node.text, link, null);
      if (next === node.text) return;
      node.text = next;
      this.render();
      this.notify();
    });
    this.imgHandle = handle;
  }

  /** 放开某个节点的播放器挡板。只改 class，不重渲染 —— 重建标签会让 iframe 重新加载 */
  private setLiveFrame(id: string | null): void {
    if (this.liveFrame === id) return;
    const prev = this.liveFrame ? this.els.get(this.liveFrame) : null;
    prev?.classList.remove("is-frame-live");
    this.liveFrame = id;
    if (id) this.els.get(id)?.classList.add("is-frame-live");
  }

  private placeImageHandle(handle: HTMLElement, box: HTMLElement): void {
    // iframe 外面还包了一层定位的 .mm-frame-box，offsetLeft 是相对最近的定位祖先，得一路加回节点
    let left = box.offsetWidth;
    let top = box.offsetHeight;
    for (let n: HTMLElement | null = box; n && !n.classList.contains("gg-mm-node"); n = n.offsetParent as HTMLElement | null) {
      left += n.offsetLeft;
      top += n.offsetTop;
    }
    handle.style.left = `${left - 7}px`;
    handle.style.top = `${top - 7}px`;
  }

  // ---------- 节点里的表格 ----------

  /** 节点框里画的那张表：有 %%table%% 且备注里真有表格 */
  private nodeTable(node: MindNode): Table | null {
    return node.table ? (noteTable(node.note)?.table ?? null) : null;
  }

  /** 备注图标、展开的备注、备注弹窗看的部分：节点框里画了表格时去掉那张表；没有就是空串 */
  private noteShown(node: MindNode): string {
    if (!node.note) return "";
    return this.nodeTable(node) ? noteRest(node.note) : node.note;
  }

  /**
   * 编辑后的备注原文 → 存储形式。只把标题当节点时，标题下备注里的列表读回来还是备注，不用包成 > [!note]
   * （和写文件时一样）；以前这里没管，开着这个设置编辑一次带列表的标题备注，整段就被改写成标注块
   */
  private storeNote(node: MindNode, plain: string): string {
    return normalizeNote(plain, node.kind === "list", !!this.doc?.style.headingsOnly && node.kind !== "list");
  }

  /**
   * 展开的卡片里显示的那部分备注：按设置只挑列表项时，原文里不挨着的几段之间插一个看不见的注释，
   * 免得两处各自从 1 开始的有序列表被接成一个。空串表示没有可显示的（只留图标，点开弹窗看全文）
   */
  private cardText(node: MindNode): string {
    const note = this.noteShown(node);
    const mode = this.opts.noteCardFilter?.() ?? "all";
    if (mode === "all" || !note) return note;
    return noteCardParts(note, mode).join("\n\n<!-- -->\n\n");
  }

  private resetRootScroll(): void {
    if (this.el.scrollTop || this.el.scrollLeft) {
      this.el.scrollTop = 0;
      this.el.scrollLeft = 0;
    }
  }

  /** 表格已滚过宽表、让开冻结列。扩选时 is-selected 仍是移动端点。 */
  private revealTableCell(wrap: HTMLElement): void {
    const cell = wrap.querySelector<HTMLElement>(".ggt-cell.is-selected");
    if (!cell?.getClientRects().length) return;
    // 旧内核的 scrollIntoView 已改变坐标，scroll 事件却还没派发。
    this.resetRootScroll();
    const inset = parseFloat(this.el.style.getPropertyValue("--mm-bottom-inset")) || 0;
    const rect = !this.isToolbarHidden() && this.toolbar?.getBoundingClientRect();
    const bar = rect && rect.width && rect.height ? { edge: this.toolbarPos, rect } : undefined;
    const { dx, dy } = tablePan(cell.getBoundingClientRect(), this.el.getBoundingClientRect(), inset, this.keyboardTop(), bar);
    if (!dx && !dy) return;
    this.tx += dx;
    this.ty += dy;
    this.applyTransform(); // 同时调用 positionNodebar
  }

  /** 在节点里（标题下面）挂一张表格编辑器 */
  private mountTable(first: MindNode, el: HTMLElement, table: Table): void {
    // 节点沿用编号重新解析后对象会换：事件里按编号取当前的
    const id = first.id;
    const live = (): MindNode => this.nodeById.get(id) ?? this.tableEds.get(id)?.node ?? first;
    const wrap = el.createDiv({ cls: "mm-node-table" });
    const editable = this.opts.editable && !this.recite;
    // 表格里的按键、粘贴、双击、右键归表格自己，不能冒泡到画布（画布会当成节点快捷键、新建节点、编辑标题）
    for (const type of ["keydown", "keyup", "keypress", "beforeinput", "input", "paste", "copy", "cut", "dblclick", "contextmenu", "click", "compositionstart", "compositionupdate", "compositionend"]) {
      wrap.addEventListener(type, (ev) => ev.stopPropagation());
    }
    wrap.addEventListener("dblclick", (ev) => {
      if ((ev.target as HTMLElement).closest(".ggt-fs-btn")) ev.preventDefault();
    });
    // 节点标题编辑中直接点全屏按钮：先不触发 blur/commitEdit 重建 DOM，等 click 时提交并打开新表格的全屏层
    wrap.addEventListener(
      "mousedown",
      (ev: MouseEvent) => {
        if ((ev.target as HTMLElement).closest(".ggt-fs-btn")) ev.preventDefault();
      },
      true,
    );
    wrap.addEventListener(
      "click",
      (ev: MouseEvent) => {
        if (!this.editing || !(ev.target as HTMLElement).closest(".ggt-fs-btn")) return;
        ev.preventDefault();
        ev.stopPropagation();
        this.commitEdit(false, false);
        this.closePopover();
        const node = live();
        if (editable && !(this.selected.size === 1 && this.selected.has(node))) this.select(node, "replace");
        this.positionNodebar();
        this.tableEds.get(id)?.ed.openFullscreen();
      },
      true,
    );
    // 捕获阶段先选中节点：表格编辑器在格子上自己会拦下 pointerdown，冒泡阶段等不到
    wrap.addEventListener(
      "pointerdown",
      (ev: PointerEvent) => {
        const onFsBtn = !!(ev.target as HTMLElement).closest(".ggt-fs-btn");
        if (onFsBtn && this.editing) {
          this.cancelTapCenter();
          this.closePopover();
          return;
        }
        // 只读时按普通节点处理：点一下选中、按住拖动
        if (!editable) return;
        this.cancelTapCenter();
        if (this.editing) this.commitEdit();
        this.closePopover();
        // 节点还没选中就顺手选中它（工具栏、右键菜单照常）
        {
          const node = live();
          if (!(this.selected.size === 1 && this.selected.has(node))) this.select(node, "replace");
        }
        this.positionNodebar();
        // 按住表格左上角的按钮拖：把表格挪到别的节点（没拖动就是点开表格菜单）
        if (ev.pointerType === "mouse" && ev.button === 0 && (ev.target as HTMLElement).closest(".ggt-corner") && wrap.parentElement?.closest(".gg-mm-node")) {
          this.pendingDrag = { node: live(), x: ev.clientX, y: ev.clientY, world: this.toWorld(ev.clientX, ev.clientY), carry: { kind: "table" } };
        }
      },
      true,
    );
    // 点格子不拖节点、不平移画布
    wrap.addEventListener("pointerdown", (ev) => {
      if (editable) ev.stopPropagation();
    });
    const host = this.opts.host;
    const tableHost: EditorHost = {
      onFocus: () => {
        const cur = this.tableEds.get(id);
        if (cur?.fsTwin || cur?.ed.isFullscreen()) return;
        this.revealTableCell(wrap);
      },
      docTitle: () => plainText(live().text).replace(/\s+/g, " ").trim() || host?.fileBasename?.() || "",
      fullscreen: this.recite
        ? undefined
        : (twin) => {
            const entry = this.tableEds.get(id);
            if (entry) entry.fsTwin = twin;
            const release = host?.attachTable?.(twin);
            const doc = this.el.ownerDocument;
            return () => {
              if (!this.rebuilding && this.tableEds.get(id)?.fsTwin === twin) twin.flush();
              const cur = this.tableEds.get(id);
              if (cur && cur.fsTwin === twin) cur.fsTwin = null;
              release?.();
              queueMicrotask(() => {
                if (
                  this.el.isConnected &&
                  this.el.classList.contains("gg-mm-root") &&
                  !this.isPopoverEditing() &&
                  !this.editing &&
                  (!doc.activeElement || doc.activeElement === doc.body)
                ) {
                  this.el.focus({ preventScroll: true });
                }
              });
            };
          },
      renderMarkdown: host?.renderNote ? (cell, md) => host.renderNote!(cell, md) : undefined,
      setIcon: host?.setIcon,
      onChange: (next) => this.onTableEdit(live(), next),
      undo: () => this.opts.onUndo?.(),
      redo: () => this.opts.onRedo?.(),
      // 格子编辑框和节点编辑框一样用 CodeMirror：颜色、荧光笔、加粗直接显示，标签藏起来
      richEdit: () => true,
      // 编辑格子时的格式栏：跟着脑图的「选中文字时显示格式栏」开关和常用颜色
      formatColors: () => (this.opts.formatBar?.() ? { text: this.opts.textColors?.() ?? [], highlight: this.opts.highlightColors?.() ?? [] } : null),
      // 节点表格的格式栏和脑图自己的格式栏记同一份「上次用的颜色、最近使用」
      colorMemory: () => this.colorMemory(),
      // Esc、从第一行往上、最后一行往下：回到画布，节点还选着，方向键接着在节点之间走
      onLeave: () => {
        this.el.focus({ preventScroll: true });
        const node = live();
        if (!this.selected.has(node)) this.select(node, "replace");
      },
      suggestLinks: host?.listLinkTargets
        ? (query) => {
            return rankLinkTargets(host.listLinkTargets!(), query, 12).map((x) => x.linktext);
          }
        : undefined,
      suggestHeadings: host?.listHeadings,
      suggestTags: host?.listTags
        ? (query) => {
            const q = query.toLowerCase();
            return host.listTags!().filter((x) => x.toLowerCase().includes(q)).slice(0, 12);
          }
        : undefined,
      dailyNote: host?.dailyNote,
      secrets: host?.tableSecrets,
      // 表格插件在（开着）才有预设：每次用时现查，脑图开着时才启用、停用表格插件也跟得上
      optionPresets: () => host?.tablePresets?.()?.list ?? null,
      saveOptionPreset: (p: OptionPreset) => host?.tablePresets?.()?.save(p),
      confirm: host?.confirm,
      readonly: !editable,
      // 表格菜单「复制整张表格」「复制为 Markdown 表格」完成后的提示
      notice: host?.notice,
      // 格子里的双链：和节点里的链接一样打开（按「链接打开位置」设置，⌘/Ctrl 点新标签），悬停预览
      openLink: host?.openLink ? (href, ev) => this.openHostLink(href, true, ev) : undefined,
      hoverLink: host?.hoverLink,
      // 右键格子里的双链：原生链接菜单
      linkMenu: host?.linkContextMenu ? (ev, href) => host.linkContextMenu!(ev, href, []) : undefined,
      // 右键格子里的图片：复制图片 + 原生文件菜单 + 删除图片（Obsidian 的确认框，删了再把嵌入从格子里去掉）
      imageMenu: host?.linkContextMenu
        ? (ev, img, link, remove) => {
            const extra: { title: string; icon: string; warning?: boolean; run: () => void }[] = [{ title: t("menu.copyImage"), icon: "copy", run: () => void this.copyImage(img) }];
            if (link && remove && host.deleteLinkedFile)
              extra.push({ title: t("menu.deleteImage"), icon: "trash-2", warning: true, run: () => void host.deleteLinkedFile!(link).then((ok) => ok && remove()) });
            host.linkContextMenu!(ev, link ?? "", extra);
          }
        : undefined,
      // 往格子里粘贴截图：和往节点里粘贴图片一样存成附件
      saveImage: editable && host?.saveBinary
        ? async (file) => {
            const link = await this.saveImageFile(file);
            return link ? `![[${link}]]` : null;
          }
        : undefined,
      // 表格左上角菜单里的「删除表格」：只删表格，节点留着
      onDeleteTable: editable ? () => this.deleteNodeTable(live()) : undefined,
    };
    const ed = new TableEditor(wrap, table, tableHost);
    this.syncTableFullscreenBtn(ed);
    const releaseKeys = host?.attachTable?.(ed);
    this.tableEds.set(id, { ed, src: tableSource(table), node: first, releaseKeys, fsTwin: null });
    // 格子里的图片、公式渲染完会变高：节点跟着重新排
    this.noteRo?.observe(wrap);
  }

  /** 仅同步节点表格的右上角全屏按钮显隐（不套用 gogoga Table 的整套页面级默认样式） */
  private syncTableFullscreenBtn(ed: TableEditor): void {
    ed.root.classList.toggle("is-no-fs-btn", this.opts.host?.showTableFullscreenBtn?.() === false);
  }

  /** 节点 DOM 留着、表格在别处改了（备注弹窗、撤销）：把新表交给编辑器 */
  private syncTable(node: MindNode, table: Table): void {
    const e = this.tableEds.get(node.id);
    if (!e) return;
    e.node = node;
    this.syncTableFullscreenBtn(e.ed);
    const src = tableSource(table);
    if (e.src === src) return;
    e.src = src;
    e.ed.update(table);
  }

  private dropTable(id: string): void {
    const e = this.tableEds.get(id);
    if (!e) return;
    if (!this.rebuilding) {
      e.fsTwin?.flush();
      e.ed.flush();
    }
    this.tableEds.delete(id);
    const wrap = e.ed.root.parentElement;
    if (wrap) this.noteRo?.unobserve(wrap);
    e.releaseKeys?.();
    e.ed.destroy();
  }

  /** 在表格里改了：写回备注，节点重新量尺寸，交出去存 */
  private onTableEdit(node: MindNode, next: Table): void {
    if (!this.opts.editable) return;
    node.note = withTable(node.note, next, node.kind === "list");
    const e = this.tableEds.get(node.id);
    if (e) {
      e.src = tableSource(next);
      e.ed.update(next);
    }
    if (this.doc && this.els.has(node.id) && !this.rebuilding) this.reflow(node);
    this.notify();
  }

  /** 「插入」菜单里的表格项：没有表就插入一张；备注里有表就放进节点（已经在节点里的，放回备注、删除在「更多」里） */
  private tableMenuEntry(node: MindNode): MenuEntry {
    if (noteTable(node.note)) return { title: t("menu.tableInNode"), icon: "table", run: () => this.setTableInNode(node, true) };
    return { title: t("menu.insertTable"), icon: "table", run: () => this.insertNodeTable(node) };
  }

  /** 插入一张空表（三列、表头加两行），画在节点里，选中第一格 */
  insertNodeTable(node: MindNode): void {
    if (!this.opts.editable || this.nodeTable(node)) return;
    this.closePopover();
    if (!noteTable(node.note)) node.note = addTable(node.note, node.kind === "list");
    node.table = true;
    this.render();
    this.reflow();
    this.notify();
    this.tableEds.get(node.id)?.ed.select(0, 0);
  }

  /**
   * 新建一个只放表格的子节点（不用先写标题），选中第一格。source 是粘贴进来的表格原文（见 pastedTable），
   * 不给就放一张空表。粘贴时只选中这个节点、不进格子（select 为 false 时只滚到它）
   */
  insertTableChild(parent: MindNode, source?: string, select = true): void {
    if (!this.opts.editable || !this.doc) return;
    this.closePopover();
    if (this.editing) this.commitEdit();
    if (parent.folded) parent.folded = false;
    const node = addChild(parent, this.doc.style, "");
    node.note = source === undefined ? addTable("", node.kind === "list") : normalizeNote(source, node.kind === "list");
    node.table = true;
    if (select || source === undefined) this.select(node);
    this.render();
    this.reflow();
    this.notify();
    if (source !== undefined) {
      if (select) this.followSelection(node);
      else this.ensureVisible(node);
      return;
    }
    this.followSelection(node);
    this.tableEds.get(node.id)?.ed.select(0, 0);
  }

  /** 从备注里一键移出指定表格为独立表格子节点（一步撤销） */
  private extractTableFromNote(node: MindNode, tableIndex: number): void {
    if (!this.opts.editable || this.recite || !this.doc) return;
    const hasNodeTable = !!this.nodeTable(node);
    const res = extractNoteTable(
      node.note,
      tableIndex,
      node.kind === "list",
      !!this.doc.style.headingsOnly && node.kind !== "list",
      hasNodeTable,
    );
    if (!res) return;
    this.closePopover();
    if (this.editing) this.commitEdit();
    node.note = res.rest;
    if (!this.noteShown(node).trim()) this.cardState.delete(node.id);
    if (node.folded) node.folded = false;
    const child = addChild(node, this.doc.style, "");
    child.note = this.storeNote(child, res.table);
    child.table = true;
    this.select(child, "replace");
    this.render();
    this.reflow();
    this.notify();
    this.followSelection(child);
  }

  /**
   * 编辑节点文字时粘贴了一张 Markdown 表格：这个节点还没有表格就放进它的备注、画在节点里（新建的空节点也留下来，就是一个表格节点）；
   * 已经有表格了就另建一个表格子节点。打了一半的字照常提交
   */
  private pasteTableWhileEditing(node: MindNode, source: string): void {
    if (noteTable(node.note)) {
      this.insertTableChild(node, source);
      return;
    }
    const rest = unescapeNote(node.note);
    // 先放进备注再提交：新建的节点没写字时，commitEdit 看到有备注就不会把它当成没加
    node.note = normalizeNote(rest.trim() ? `${source}\n\n${rest}` : source, node.kind === "list");
    node.table = true;
    this.commitEdit();
    this.select(node);
    this.render();
    this.reflow();
    this.notify();
    this.followSelection(node);
  }

  private setTableInNode(node: MindNode, on: boolean): void {
    if (!this.opts.editable || !!node.table === on) return;
    node.table = on || undefined;
    this.render();
    this.reflow();
    this.notify();
  }

  private deleteNodeTable(node: MindNode): void {
    if (!this.opts.editable) return;
    node.note = withoutTable(node.note, node.kind === "list");
    node.table = undefined;
    this.render();
    this.reflow();
    this.notify();
  }

  // ---------- 展开的备注 ----------

  /** 节点按框图的大框标题还是卡片画；都不是（普通节点）返回 undefined。标题和备注连成一张卡片的节点和框图的卡片同一套样式 */
  private roleOf(node: MindNode): PanelRole | undefined {
    return this.panelRole.get(node) ?? (this.noteCards.has(node) && !this.isCenter(node) ? "card" : undefined);
  }

  /** 图上的中心主题（聚焦时是聚焦的那个）：和备注连成卡片时标题照旧是实心主色，不换成浅色标题条 */
  private isCenter(node: MindNode): boolean {
    return node === (this.focusRoot ?? this.doc?.root);
  }

  /** 这个节点的备注现在要展开在图上的内容；收着的、没有可显示的返回空串。表格的格子挨在一起，备注不展开，点图标弹窗看 */
  private shownCardText(n: MindNode): string {
    const card = this.cardState.get(n.id);
    return (this.notesExpanded || card?.pinned) && this.cardOpen(card) && !this.inTable(n) ? this.cardText(n) : "";
  }

  /** 设置成「和标题连成一张卡片」时，哪些节点是卡片：备注展开着的都是；框图里的本来就按框图画 */
  private joinedNotes(base: MindNode): Set<MindNode> {
    const out = new Set<MindNode>();
    if (!this.opts.noteCardJoined?.()) return out;
    const visit = (n: MindNode) => {
      if (n.note && !this.panelRole.has(n) && this.noteShown(n) && this.shownCardText(n)) out.add(n);
      for (const c of visibleChildren(n)) visit(c);
      for (const t of visibleTopics(n)) visit(t);
    };
    visit(base);
    return out;
  }

  /**
   * 和标题连成一张卡片的备注，现在的大小正好是排版给它的：是排版把它撑开的，不是内容变了，不用再排一次
   * （大图平移时新建的节点量出真实宽度，卡片跟着改宽，每次都整张重排就卡了）
   */
  private noteFits(e: ResizeObserverEntry): boolean {
    const el = e.target as HTMLElement;
    const node = this.noteNode.get(el);
    const box = e.borderBoxSize?.[0];
    if (!node || !box || !this.noteCards.has(node) || !el.classList.contains("is-panel-note")) return false;
    const near = (v: number, name: string) => Math.abs(v - parseFloat(el.style.getPropertyValue(name))) < 1;
    return near(box.inlineSize, "--mm-cell-w") && near(box.blockSize, "--mm-cell-h");
  }

  /** 布局前把要展开的备注卡片建好（布局要量它的尺寸）；顺手更新节点上备注图标的状态 */
  private syncNotes(base: MindNode): void {
    const need = new Set<string>();
    const visit = (n: MindNode) => {
      const note = this.noteShown(n);
      if (note) {
        const card = this.cardState.get(n.id);
        // 表格的格子挨在一起，备注不展开，点图标弹窗看
        const text = (this.notesExpanded || card?.pinned) && !this.inTable(n) ? this.cardText(n) : "";
        const shown = !!text && this.cardOpen(card);
        const icon = this.els.get(n.id)?.querySelector<HTMLElement>(".mm-note-icon");
        // 没开「展开备注」、也没固定的：点图标弹窗看
        const state = !text || (!this.notesExpanded && !shown) ? "popover" : shown ? "open" : "closed";
        if (icon && icon.dataset.state !== state) {
          icon.dataset.state = state;
          icon.classList.toggle("is-expanded", shown);
          this.updateNoteIconTip(icon, state);
        }
        if (shown) {
          need.add(n.id);
          let el = this.noteEls.get(n.id);
          if (!el) {
            el = this.createNoteCard();
            this.noteEls.set(n.id, el);
          }
          this.noteNode.set(el, n);
          if (el.dataset.raw !== text) {
            el.dataset.raw = text;
            if (this.noteNatural.delete(el)) el.classList.remove("is-panel-note");
            const body = el.querySelector<HTMLElement>(".mm-note-card-body")!;
            body.empty();
            body.scrollTop = 0;
            this.fillNoteBody(body, text, n);
          }
          this.applyCardSize(el, this.cardDrag?.id === n.id ? { ...card, ...this.cardDrag.size } : card);
        }
      }
      for (const c of visibleChildren(n)) visit(c);
      for (const t of visibleTopics(n)) visit(t);
    };
    visit(base);
    for (const [id, el] of this.noteEls) {
      if (need.has(id)) continue;
      this.noteRo?.unobserve(el);
      el.remove();
      this.pruneNoteTables(el);
      this.noteNatural.delete(el);
      this.noteEls.delete(id);
    }
  }

  private createNoteCard(): HTMLElement {
    const el = createDiv();
    el.className = "mm-note-card";
    const body = el.createDiv({ cls: "mm-note-card-body" });
    this.wireNoteBody(body);
    body.addEventListener("scroll", () => this.updateNoteFade(el), { passive: true });
    const fold = el.createEl("button", { cls: "mm-note-card-fold" });
    fold.type = "button";
    fold.append(icon("up"));
    this.tip(fold, t("canvas.collapseNote"));
    this.wireCardResize(el);
    this.onVanishingButton(fold, () => {
      const n = this.noteNode.get(el);
      if (n) this.toggleNoteCard(n);
    });
    // 鼠标按在卡片上不参与画布拖拽（和标注一样，里面的文字可以拖选复制）；单击选中它所在的节点，双击编辑。
    // 触屏、触控笔交给画布：在卡片上滑动是平移画布（或滚卡片），选字靠长按（iPad 反馈：备注上滑不动图）
    el.addEventListener("pointerdown", (ev) => {
      if (ev.pointerType === "mouse") ev.stopPropagation();
    });
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      // 背诵模式下点备注里遮住的高亮：揭开 / 盖回（卡片的点击不冒到画布，要自己转过去）
      if (this.recite && (ev.target as HTMLElement).closest("mark")) {
        this.onReciteClick(ev);
        return;
      }
      const n = this.noteNode.get(el);
      if (!n) return;
      this.select(n);
      this.positionNodebar();
    });
    el.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      const n = this.noteNode.get(el);
      const body = el.querySelector<HTMLElement>(".mm-note-card-body");
      if (n && this.opts.editable && !this.recite) this.editNoteCard(n, el, body ? this.noteSpot(body, ev, n) : undefined);
    });
    el.addEventListener("contextmenu", (ev) => {
      // 手机、平板上长按备注里的字：系统在选字，交给系统的复制菜单，不弹备注菜单
      if (this.nativeTextMenu(ev) || this.noteTextSelecting()) return ev.stopPropagation();
      ev.preventDefault();
      ev.stopPropagation();
      const n = this.noteNode.get(el);
      if (!n) return;
      const entries: MenuEntry[] = [];
      if (this.opts.editable && !this.recite) entries.push({ title: t("menu.editNote"), icon: "pencil", run: () => this.editNoteCard(n, el) });
      if (this.opts.editable && !this.recite) entries.push({ title: t("menu.deleteNote"), icon: "trash-2", run: () => this.deleteNote(n) });
      entries.push({ title: t("canvas.collapseNote"), icon: "chevron-up", run: () => this.toggleNoteCard(n) });
      if (this.noteEls.size > 1) entries.push({ title: t("canvas.collapseAllNotes"), icon: "chevrons-up", run: () => this.collapseAllNotes() });
      this.showContextMenu(entries, ev);
    });
    this.nodesEl.append(el);
    this.noteRo?.observe(el);
    return el;
  }

  /**
   * 右下角的手柄拖动改这条备注的宽高（图片跟着宽度放大），松手记住；双击手柄回到默认大小。
   * 拖的是屏幕像素，按当前缩放换回画布里的尺寸
   */
  private wireCardResize(el: HTMLElement): void {
    const grip = el.createDiv({ cls: "mm-note-card-resize" });
    this.tip(grip, t("canvas.resizeNote"));
    grip.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      const node = this.noteNode.get(el);
      const body = el.querySelector<HTMLElement>(".mm-note-card-body");
      if (!node || !body) return;
      const k = this.k;
      const start = { x: ev.clientX, y: ev.clientY, w: el.offsetWidth, h: body.offsetHeight };
      let size: { w: number; h: number } | null = null;
      grip.setPointerCapture(ev.pointerId);
      el.classList.add("is-resizing");
      const move = (e: PointerEvent) => {
        size = {
          w: Math.round(Math.min(NOTE_CARD_MAX.w, Math.max(NOTE_CARD_MIN.w, start.w + (e.clientX - start.x) / k))),
          h: Math.round(Math.min(NOTE_CARD_MAX.h, Math.max(NOTE_CARD_MIN.h, start.h + (e.clientY - start.y) / k))),
        };
        this.cardDrag = { id: node.id, size };
        this.applyCardSize(el, size);
        this.updateNoteFade(el);
        // 和标题连在一起时宽度由排版给：只拖宽、高度没变，尺寸监听不会叫，这里自己排一次
        if (el.classList.contains("is-panel-note")) this.scheduleReflow();
      };
      const up = () => {
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
        el.classList.remove("is-resizing");
        this.cardDrag = null;
        if (size) this.updateCard(node, size);
        this.reflow();
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", up);
      grip.addEventListener("pointercancel", up);
    });
    grip.addEventListener("click", (ev) => ev.stopPropagation());
    grip.addEventListener("dblclick", (ev) => {
      ev.stopPropagation();
      const node = this.noteNode.get(el);
      if (!node) return;
      this.updateCard(node, { w: undefined, h: undefined });
      this.applyCardSize(el, this.cardState.get(node.id));
      this.reflow();
    });
  }

  /** 在卡片原位打开编辑框：和弹窗编辑是同一套（粘贴图片、拖入笔记都能用），起码留出能写字的大小 */
  /** 双击渲染好的备注：双击的字在原文里的位置和鼠标高度（见 toggleNotePopover 的 spot）；对不上返回 undefined，光标照旧放在最后 */
  private noteSpot(body: HTMLElement, ev: MouseEvent, node: MindNode): { at: number; y: number } | undefined {
    const at = spotInSource(body, ev.clientX, ev.clientY, unescapeNote(node.note));
    return at === null ? undefined : { at, y: ev.clientY };
  }

  private editNoteCard(node: MindNode, card: HTMLElement, spot?: { at: number; y: number }): void {
    let r = card.getBoundingClientRect();
    const host = this.el.getBoundingClientRect();
    // 编辑框按卡片排版时的大小和字号开（卡片在缩放的画布里，offsetWidth 是没缩放的宽度），画布放大时整个编辑框按同样的比例放大：
    // 段落、表格的列宽行高、换行都和卡片上看到的一样（以前只放大字号，列宽不跟，换行就变了；zhiqiang 12-07）。
    // 缩小时不跟：字太小没法编辑，按没缩放的大小开，换行位置还是一样。编辑框最小 260×140（屏幕上）
    // 选了「和备注一样大」（#58）：缩小时也跟着画布缩，不保底 260×140，编辑框正好盖住卡片、不挡别的节点
    const same = this.opts.noteEditSize?.() === "same";
    const scale = same ? Math.min(Math.max(this.k, 0.1), 3) : Math.min(Math.max(this.k, 1), 3);
    const room = { w: Math.max(160, host.width - 16) / scale, h: Math.max(80, host.height - 16) / scale };
    const w = Math.min(same ? card.offsetWidth : Math.max(card.offsetWidth, 260 / scale), room.w);
    // 高度从卡片的高度开始，内容多了再往下长（fitCardEditor）；以前保底 140（所见即所得 200），短备注下面空一大块（zhiqiang 12-09）
    const h = Math.min(card.offsetHeight, room.h);
    // 编辑框始终从卡片左上角开始：放不下时平移画布把卡片挪进来，不再把编辑框挪开（贴右边时往左挪了一百多像素，盖住别的节点、看着乱跳）。
    // 平移会关掉弹窗，所以先挪再开
    const L = r.left - host.left;
    const T = r.top - host.top;
    let dx = 0;
    let dy = 0;
    if (L + w * scale > host.width - 8) dx = host.width - 8 - (L + w * scale);
    if (L + dx < 8) dx = 8 - L;
    if (T + h * scale > host.height - 8) dy = host.height - 8 - (T + h * scale);
    if (T + dy < 8) dy = 8 - T;
    if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) {
      this.stopPanAnim();
      this.tx += Math.round(dx);
      this.ty += Math.round(dy);
      this.applyTransform();
      r = card.getBoundingClientRect();
    }
    const left = r.left - host.left;
    const top = r.top - host.top;
    const body = card.querySelector<HTMLElement>(".mm-note-card-body");
    const noteSize = body ? parseFloat(this.el.win.getComputedStyle(body).fontSize) || undefined : undefined;
    this.toggleNotePopover(node, true, { left: `${left}px`, top: `${top}px`, w, h, scale, noteSize, exact: same, card: true }, spot);
    this.matchCardWidth(card, scale, same);
    // 卡片本来就装不下（长备注、卡片里在滚动，含已滚到底部导致 is-overflow 撤掉的情况）：编辑框保持卡片大小，在框里滚，和卡片上看到的一样
    const cardOverflow = isCardOverflowing({
      hasOverflowClass: card.classList.contains("is-overflow"),
      scrollHeight: body?.scrollHeight ?? 0,
      clientHeight: body?.clientHeight ?? 0,
      scrollTop: body?.scrollTop ?? 0,
    });
    if (!cardOverflow) this.fitCardEditor(h, (host.height - 8 - top) / scale);
  }

  /**
   * 从卡片进的编辑框：高度跟着内容往下长（最少卡片那么高，最多到画布底边），超出后在框里滚动。
   * 只长不缩：删字时框不跟着跳。区分用户主动滚动和 CM6 输入回车时的自动 scrollIntoView：
   * 用户主动滚动过就不再拉高（避免滚动位置放不下、内容往下掉），程序自动滚动在未达上限时继续长高并把 scrollTop 复位。
   */
  private fitCardEditor(minH: number, maxH: number): void {
    const pop = this.popover;
    if (!pop) return;
    const live = pop.querySelector<HTMLElement>(".mm-note-live");
    const cm = pop.querySelector<HTMLElement>(".cm-scroller");
    const ta = pop.querySelector<HTMLElement>("textarea");
    const els = cm || live ? [cm, live].filter((e): e is HTMLElement => !!e) : ta ? [ta] : [];
    if (!els.length) return;
    let userScrolled = false;
    let userScrollAt = -Infinity;
    let scrollbarDown = false;
    let clearScrollbar: (() => void) | null = null;
    const canScrollY = () => els.some((e) => e.scrollHeight > e.clientHeight + 1);
    const markUserScrollInput = () => {
      if (canScrollY()) userScrollAt = Date.now();
    };
    pop.addEventListener(
      "wheel",
      (ev) => {
        if (ev.deltaY !== 0) markUserScrollInput();
      },
      { passive: true },
    );
    pop.addEventListener("touchmove", markUserScrollInput, { passive: true });
    const win = this.el.win;
    for (const el of els) {
      el.addEventListener(
        "scroll",
        () => {
          const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
          userScrolled = nextUserScrolled(userScrolled, maxTop, scrollbarDown || Date.now() - userScrollAt < 400);
        },
        { passive: true },
      );
      el.addEventListener("pointerdown", (ev) => {
        if (ev.target !== el || el.scrollHeight <= el.clientHeight + 1) return;
        if (ev.offsetX < el.clientWidth && ev.offsetX > 0) return;
        scrollbarDown = true;
        userScrollAt = Date.now();
        clearScrollbar?.();
        const up = () => {
          scrollbarDown = false;
          clearScrollbar = null;
          win.removeEventListener("pointerup", up, true);
          win.removeEventListener("pointercancel", up, true);
        };
        clearScrollbar = up;
        win.addEventListener("pointerup", up, true);
        win.addEventListener("pointercancel", up, true);
      });
    }
    const handle: { run: () => void; dispose: () => void } = {
      run: () => fit(),
      dispose: () => {
        ro.disconnect();
        clearScrollbar?.();
        if (this.popoverFit === handle) this.popoverFit = null;
      },
    };
    const fit = () => {
      if (!pop.isConnected) {
        handle.dispose();
        return;
      }
      if (!pop.offsetHeight) return;
      const scrollers = els
        .filter((e) => e.clientHeight > 0)
        .map((e) => ({ clientHeight: e.clientHeight, scrollHeight: e.scrollHeight, scrollTop: e.scrollTop }));
      const res = computeCardEditorFit({
        minH,
        maxH,
        currentH: pop.offsetHeight,
        scrollers,
        userScrolled,
      });
      if (res.height !== null) pop.style.height = `${res.height}px`;
      if (res.resetScroll) {
        for (const e of els) {
          if (e.scrollTop > 0) e.scrollTop = 0;
        }
      }
    };
    const ro = new ResizeObserver(() => fit());
    const content = pop.querySelector<HTMLElement>(".cm-content");
    const sizer = pop.querySelector<HTMLElement>(".cm-sizer");
    if (content) ro.observe(content);
    if (sizer && sizer !== content) ro.observe(sizer);
    ta?.addEventListener("input", fit);
    this.popoverFit?.dispose();
    this.popoverFit = handle;
    fit();
  }

  /**
   * 所见即所得编辑框盖在卡片上时，让写字的区域和卡片正文一样宽、左边对齐：编辑器左边要给表格手柄留位置、右边留滚动条，
   * 弹窗和卡片一样宽时表格会窄一截、换行变了，拖列宽也和退出后看到的对不上（群友 zhiqiang，12-07）。
   * scale：编辑框整体放大的比例（画布放大时），宽度都按没缩放的算
   */
  private matchCardWidth(card: HTMLElement, scale: number, exact = false): void {
    const pop = this.popover;
    const body = card.querySelector<HTMLElement>(".mm-note-card-body");
    const content = pop?.querySelector<HTMLElement>(".mm-note-live .cm-content");
    if (!pop || !body || !content || !pop.isConnected) return;
    const win = this.el.win;
    // 正文区域：宽度是没缩放的；左边是屏幕上的位置（各自乘自己的缩放）
    const inner = (e: HTMLElement, k: number) => {
      const cs = win.getComputedStyle(e);
      const pl = parseFloat(cs.paddingLeft) || 0;
      const r = e.getBoundingClientRect();
    // 用小数宽度量：clientWidth 取整会让编辑区比卡片窄零点几像素，按内容收的列刚好放不下、多换一行
    return { w: r.width / k - (e.offsetWidth - e.clientWidth) - pl - (parseFloat(cs.paddingRight) || 0), x: r.left + (e.clientLeft + pl) * k };
    };
    const want = inner(body, this.k);
    const cur = inner(content, scale);
    const host = this.el.getBoundingClientRect();
    const w = Math.ceil(Math.max(exact ? 0 : 260 / scale, Math.min(pop.offsetWidth + want.w - cur.w, (host.width - 16) / scale)) - 0.01);
    if (!(w > 0) || Math.abs(w - pop.offsetWidth) < 1) return;
    const pr = pop.getBoundingClientRect();
    const left = Math.round(Math.max(8, Math.min(pr.left - host.left - (cur.x - want.x), host.width - w * scale - 8)));
    pop.setCssStyles({ width: `${w}px`, left: `${left}px` });
  }

  /** 内容超出卡片、还没滚到底时，底部渐隐提示下面还有 */
  private updateNoteFade(el: HTMLElement): void {
    const body = el.querySelector<HTMLElement>(".mm-note-card-body");
    if (!body) return;
    const more = body.scrollHeight > body.clientHeight + 1 && body.scrollTop + body.clientHeight < body.scrollHeight - 1;
    if (el.classList.contains("is-overflow") !== more) el.classList.toggle("is-overflow", more);
  }

  /** 正在进行的这次滑动归谁：节点表格 / 备注卡片的滚动区，null 是画布 */
  private wheelLatch: { target: HTMLElement | null; at: number } | null = null;

  /**
   * 一次滑动开始时落在哪：
   * - 节点里的表格超出了大小、还能往这个方向滚：鼠标在这个节点任何地方（标题、边距也算）都滚表格。
   *   已经滚到头了，这次滑动交给画布（以前滚到头就什么都不动，鼠标停在这个节点上滚轮像失效了一样）；
   *   一次滑动中途滚到头不会转给画布（见 wheelLatch），不会把图甩出去
   * - 展开的备注卡片：同样，还能往这个方向滚才归卡片
   */
  private wheelTargetAt(ev: WheelEvent): HTMLElement | null {
    const target = ev.target as HTMLElement;
    const tableNode = target.closest<HTMLElement>(".gg-mm-node.has-table");
    const sc = tableNode?.querySelector<HTMLElement>(".mm-node-table .ggt-scroll");
    if (sc && MindMapCanvas.canScroll(sc, ev)) return sc;
    const body = target.closest<HTMLElement>(".mm-note-card-body");
    if (body && MindMapCanvas.canScroll(body, ev)) return body;
    return null;
  }

  /** 滚轮在这个元素里还能不能往这个方向滚 */
  private static canScroll(el: HTMLElement, ev: { deltaX: number; deltaY: number }): boolean {
    if (Math.abs(ev.deltaY) >= Math.abs(ev.deltaX)) {
      if (el.scrollHeight <= el.clientHeight + 1 || !ev.deltaY) return false;
      return ev.deltaY < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1;
    }
    if (el.scrollWidth <= el.clientWidth + 1) return false;
    return ev.deltaX < 0 ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
  }

  private nodeOutset(p: Placed): number {
    const el = this.els.get(p.node.id);
    const hasPdf = el
      ? el.classList.contains("has-pdf-border")
      : !p.node.color && !p.node.borderStyle && !p.node.borderColor && !p.node.borderWidth && !!nodeDecor.pdfBorder?.(p.node.text);
    return nodeBorderOutset(p, hasPdf);
  }

  /** 画一圈跨过接缝的外框。让它随备注移动、隐藏和导出，不改变标题或备注的尺寸。 */
  private drawNotePdfOutline(note: HTMLElement, placed: Placed, joined: boolean): void {
    const { node } = placed;
    const color = joined && !node.hidden
      ? this.els.get(node.id)?.style.getPropertyValue("--mm-pdf-border")
      : undefined;
    let outline = this.notePdfOutlines.get(note);
    if (!color) {
      if (outline) {
        outline.remove();
        this.notePdfOutlines.delete(note);
      }
      return;
    }
    if (!outline) {
      outline = note.createSpan({ cls: "mm-note-pdf-outline", attr: { "aria-hidden": "true" } });
      this.notePdfOutlines.set(note, outline);
    }
    const top = `${-round2(placed.h)}px`;
    if (outline.style.top !== top) outline.style.top = top;
    if (outline.style.getPropertyValue("--mm-pdf-border") !== color) outline.style.setProperty("--mm-pdf-border", color);
    outline.classList.toggle("is-center", placed.card !== undefined && this.isCenter(node));
  }

  /** 画一圈跨过接缝的节点自定义边框，让它随备注移动、隐藏和导出，不描标题与备注之间的接缝。 */
  private drawNoteBorderOutline(note: HTMLElement, placed: Placed, joined: boolean): void {
    const { node } = placed;
    const nodeEl = joined && !node.hidden ? this.els.get(node.id) : undefined;
    const active = !!nodeEl?.classList.contains("has-border");
    let outline = this.noteBorderOutlines.get(note);
    if (!active) {
      if (outline) {
        outline.remove();
        this.noteBorderOutlines.delete(note);
      }
      return;
    }
    if (!outline) {
      outline = note.createSpan({ cls: "mm-note-border-outline", attr: { "aria-hidden": "true" } });
      this.noteBorderOutlines.set(note, outline);
    }
    const top = `${-round2(placed.h)}px`;
    if (outline.style.top !== top) outline.style.top = top;
    for (const prop of ["--mm-nb-c", "--mm-nb-w", "--mm-nb-s"]) {
      const val = nodeEl!.style.getPropertyValue(prop);
      if (outline.style.getPropertyValue(prop) !== val) {
        if (val) outline.style.setProperty(prop, val);
        else outline.style.removeProperty(prop);
      }
    }
    outline.classList.toggle("is-center", placed.card !== undefined && this.isCenter(node));
  }

  private drawNotes(): void {
    const layout = this.layout!;
    const joined = (p: Placed) => p.card !== undefined || (!!p.panel && !p.panel.frame);
    // 要撑开的先一起量好自然大小，再一起写：读写交替的话每一条都要强制布局一次。量过的不再量（大图平移时每帧都会走到这里）
    for (const c of layout.notes) {
      const el = this.noteEls.get(c.node.id);
      const p = layout.placed.get(c.node.id);
      if (el && p && joined(p) && !this.noteNatural.has(el)) this.noteNatural.set(el, { w: el.offsetWidth, h: el.offsetHeight });
    }
    let i = 0;
    for (const c of layout.notes) {
      const el = this.noteEls.get(c.node.id);
      const p = layout.placed.get(c.node.id);
      if (!el || !p) continue;
      const branch = this.branchById.get(c.node.id);
      const color = branch !== undefined ? `var(--mm-branch-${branch})` : "";
      if (el.style.getPropertyValue("--mm-note-color") !== color) {
        if (color) el.style.setProperty("--mm-note-color", color);
        else el.style.removeProperty("--mm-note-color");
      }
      el.setCssStyles({ left: `${round2(c.x)}px`, top: `${round2(c.y)}px` });
      // 卡片：备注接在标题下面，和标题一样宽
      const isJoined = joined(p);
      if (isJoined) {
        const [cw, ch] = [`${round2(c.w)}px`, `${round2(c.h)}px`];
        if (el.style.getPropertyValue("--mm-cell-w") !== cw) el.style.setProperty("--mm-cell-w", cw);
        if (el.style.getPropertyValue("--mm-cell-h") !== ch) el.style.setProperty("--mm-cell-h", ch);
        this.setCardColor(el, c.node);
        if (!el.classList.contains("is-panel-note")) el.classList.add("is-panel-note");
      } else if (this.noteNatural.delete(el)) el.classList.remove("is-panel-note");
      this.drawNotePdfOutline(el, p, isJoined);
      this.drawNoteBorderOutline(el, p, isJoined);
      el.classList.toggle("is-frame-note", !!p.panel?.frame);
      this.updateNoteFade(el);
      if (!c.far) continue;
      // 放到了整个分支下面：从节点底边竖一根细线下来，走节点靠里的一侧，不碰连向子节点的线
      let link = this.noteLinks[i];
      if (!link) {
        link = createSvg("path");
        link.setAttribute("class", "mm-note-link");
        this.noteLayer.append(link);
        this.noteLinks.push(link);
      }
      i++;
      this.partOwner.set(link, c.node.id);
      const k = Math.min(12, p.w / 2);
      const centered = Math.abs(c.x + c.w / 2 - (p.x + p.w / 2)) < 1;
      const x = centered ? p.x + p.w / 2 : p.side === "left" ? p.x + p.w - k : p.x + k;
      const y1 = Math.min(c.y, p.y + p.h + this.nodeOutset(p));
      const d = `M${round2(x)},${round2(y1)} L${round2(x)},${round2(c.y)}`;
      if (link.getAttribute("d") !== d) link.setAttribute("d", d);
      if (link.style.getPropertyValue("--mm-note-color") !== color) link.style.setProperty("--mm-note-color", color);
      link.classList.toggle("is-answer-covered", el.classList.contains("is-answer-covered"));
      if (link.style.display) link.setCssStyles({ display: "" });
    }
    for (let j = i; j < this.noteLinks.length; j++) {
      if (!this.noteLinks[j].style.display) this.noteLinks[j].setCssStyles({ display: "none" });
    }
  }

  /** 这条备注的卡片该不该显示（不看有没有可显示的文字）：开了「展开备注」就是没单独收起，没开就是固定了 */
  private cardOpen(card: NoteCardState | undefined): boolean {
    return this.notesExpanded ? !card?.collapsed : !!card?.pinned;
  }

  /** 单独收起 / 展开某一条（按文件记住）：开着「展开备注」时改的是单独收起，没开时是固定显示 */
  private toggleNoteCard(node: MindNode): void {
    this.setCardsOpen([node], !this.cardOpen(this.cardState.get(node.id)));
  }

  /** 能固定显示：宿主会记下来（嵌入的图不记），卡片也有可显示的内容 */
  private canPinNote(node: MindNode): boolean {
    return !!this.opts.onNoteCardsChange && !!this.cardText(node);
  }

  /**
   * 几条备注一起显示在节点下面 / 收起。收起时连固定一起去掉：开着「展开备注」时收起的，关掉后也不该冒出来
   */
  private setCardsOpen(nodes: MindNode[], open: boolean): void {
    let changed = false;
    for (const n of nodes) {
      if (!this.cardText(n)) continue;
      const card = this.cardState.get(n.id);
      if (this.cardOpen(card) === open) continue;
      if (open) this.updateCard(n, this.notesExpanded ? { collapsed: undefined } : { pinned: true });
      else this.updateCard(n, { collapsed: this.notesExpanded ? true : undefined, pinned: undefined });
      if (open) this.noteHover.cancelOpen();
      if (open && this.popover?.dataset.id === n.id && !this.popover.querySelector("textarea")) this.closePopover();
      changed = true;
    }
    if (!changed) return;
    // 连成卡片时标题的样子也要换
    if (this.opts.noteCardJoined?.()) this.render();
    else this.reflow();
  }

  /** 改一条备注的单独状态；全部回到默认就删掉，然后交出去存 */
  private updateCard(node: MindNode, patch: NoteCardState): void {
    const next: NoteCardState = { ...this.cardState.get(node.id), ...patch };
    for (const k of Object.keys(next) as (keyof NoteCardState)[]) if (next[k] === undefined) delete next[k];
    if (Object.keys(next).length) this.cardState.set(node.id, next);
    else this.cardState.delete(node.id);
    this.emitNoteCards();
  }

  /** 拖出来的大小写到卡片上；没拖过就按内容和设置里的上限 */
  private applyCardSize(el: HTMLElement, card: NoteCardState | undefined): void {
    const body = el.querySelector<HTMLElement>(".mm-note-card-body");
    const w = card?.w ? `${card.w}px` : "";
    const h = card?.h ? `${card.h}px` : "";
    if (el.style.width !== w) el.setCssStyles({ width: w, maxWidth: w ? "none" : "" });
    if (body && body.style.height !== h) body.setCssStyles({ height: h, maxHeight: h ? "none" : "" });
    el.classList.toggle("is-sized", !!(w || h));
  }

  /** 大纲面板里的标题：$公式$ 照节点里的样子渲染，其余按纯文本（图片、链接只留文字） */
  renderOutlineText(el: HTMLElement, text: string): void {
    el.empty();
    const re = /\$\$?(?!\s)([^$\n]+?)(?<!\s)\$\$?(?!\d)/g;
    let last = 0;
    let math = false;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      if (m.index > last) el.appendText(plainText(text.slice(last, m.index)));
      const r = this.opts.host?.renderMath?.(m[1]);
      if (r) {
        r.classList.add("mm-math");
        el.append(r);
        math = true;
      } else el.appendText(m[0]);
      last = re.lastIndex;
    }
    if (last < text.length) el.appendText(plainText(text.slice(last)));
    if (math) this.opts.host?.afterRender?.();
  }

  getNoteCards(): NoteCards {
    return this.cardKeys;
  }

  /** 宿主换了文件：交来这个文件记下的单条备注状态（随后的 setDoc 按它认节点） */
  setNoteCards(cards: NoteCards | undefined): void {
    this.cardKeys = cards ?? {};
    this.resolveNoteCards();
  }

  /** 按文字路径把记下的状态认回到当前树的节点上 */
  private resolveNoteCards(): void {
    this.cardState.clear();
    if (!this.doc || !Object.keys(this.cardKeys).length) return;
    walkMap(this.doc.root, (n) => {
      const c = this.cardKeys[noteKey(n)];
      if (c) this.cardState.set(n.id, clampCard(c));
    });
  }

  /** 按当前的树重算文字路径，变了才交出去 */
  private emitNoteCards(): void {
    if (!this.doc) return;
    const out: NoteCards = {};
    walkMap(this.doc.root, (n) => {
      const c = this.cardState.get(n.id);
      if (c && n.note) out[noteKey(n)] = c;
    });
    if (JSON.stringify(out) === JSON.stringify(this.cardKeys)) return;
    this.cardKeys = out;
    this.opts.onNoteCardsChange?.(out);
  }

  isNotesExpanded(): boolean {
    return this.notesExpanded;
  }

  /** 打开别的文件时由宿主按记住的状态设置；不回调、不重画（随后的 setDoc 会画） */
  setNotesExpanded(expanded: boolean): void {
    this.notesExpanded = expanded;
  }

  /** 设置里改了默认值：按宿主现在给的状态重画 */
  syncNotesExpanded(): void {
    const v = this.opts.notesExpanded?.() ?? false;
    if (v === this.notesExpanded) return;
    this.setNotesExpanded(v);
    this.render();
  }

  toggleNotes(): void {
    this.notesExpanded = !this.notesExpanded;
    // 整体展开就是全部展开：单独收起过的也放出来（拖过的大小留着）
    if (this.notesExpanded) {
      for (const [id, c] of this.cardState) {
        if (!c.collapsed) continue;
        const { collapsed: _, ...rest } = c;
        if (Object.keys(rest).length) this.cardState.set(id, rest);
        else this.cardState.delete(id);
      }
    }
    this.emitNoteCards();
    this.opts.onNotesExpandedChange?.(this.notesExpanded);
    this.render();
  }

  /** 图上展开的备注全部收起，单独固定的也收（工具栏的按钮不动固定的）；拖过的大小、位置留着 */
  collapseAllNotes(): void {
    for (const [id, c] of this.cardState) {
      const { collapsed: _c, pinned: _p, ...rest } = c;
      if (Object.keys(rest).length) this.cardState.set(id, rest);
      else this.cardState.delete(id);
    }
    this.emitNoteCards();
    if (this.notesExpanded) {
      this.notesExpanded = false;
      this.opts.onNotesExpandedChange?.(false);
    }
    this.render();
  }

  private updateNotesButton(): void {
    const b = this.notesButton;
    if (!b || !this.doc) return;
    let any = false;
    walkMap(this.doc.root, (n) => {
      if (n.note) any = true;
    });
    b.classList.toggle("is-hidden", !any);
    b.classList.toggle("is-active", any && this.notesExpanded);
    this.tip(b, this.notesExpanded ? t("canvas.collapseNotes") : t("canvas.expandNotes"), "toolbar");
  }

  // ---------- 备注弹层 ----------

  private isPopoverEditing(): boolean {
    return !!this.popoverApply || !!this.popover?.querySelector("textarea") || !!this.popover?.classList.contains("is-live");
  }

  private isNoteCardShown(node: MindNode): boolean {
    const card = this.cardState.get(node.id);
    const text = (this.notesExpanded || card?.pinned) && !this.inTable(node) ? this.cardText(node) : "";
    return !!text && this.cardOpen(card);
  }

  private hasNoteTableFullscreen(): boolean {
    for (const t of this.noteTableEds) {
      if (t.ed.isFullscreen()) return true;
    }
    for (const e of this.tableEds.values()) {
      if (e.fsTwin || e.ed.isFullscreen()) return true;
    }
    return false;
  }

  private hasBlockingOverlay(): boolean {
    const overlays = this.el.ownerDocument.querySelectorAll<HTMLElement>(BLOCKING_OVERLAY_SELECTOR);
    for (const ov of overlays) {
      if (ov.contains(this.el) || !ov.isConnected) continue;
      const cs = this.el.win.getComputedStyle(ov);
      if (cs.display !== "none" && cs.visibility !== "hidden") return true;
    }
    return false;
  }

  private isHoverPopoverCloseBlocked(): boolean {
    const pop = this.popover;
    if (!pop || !pop.isConnected || this.popoverMode !== "hover" || this.isPopoverEditing()) return true;
    if (this.lightbox || this.hasNoteTableFullscreen() || this.hasBlockingOverlay()) return true;
    const sel = this.el.ownerDocument.getSelection();
    if (sel && !sel.isCollapsed && (pop.contains(sel.anchorNode) || pop.contains(sel.focusNode))) return true;
    if (pop.matches(":hover")) return true;
    const popId = pop.dataset.id;
    const ownIcon = popId ? this.els.get(popId)?.querySelector<HTMLElement>(".mm-note-icon") : null;
    if (ownIcon?.matches(":hover")) return true;
    return false;
  }

  private promoteHoverPopover(): void {
    const pop = this.popover;
    if (!pop || this.popoverMode !== "hover") return;
    this.popoverMode = "click";
    pop.dataset.mode = "click";
    pop.classList.remove("is-hover");
    this.clearPopoverPointerUp();
  }

  private clearPopoverPointerUp(): void {
    this.popoverPointerUpOff?.();
    this.popoverPointerUpOff = null;
  }

  private armPopoverPointerUp(): void {
    this.clearPopoverPointerUp();
    const doc = this.el.ownerDocument;
    const onUp = () => {
      this.clearPopoverPointerUp();
      this.noteHover.onPopoverPointerUp();
    };
    doc.addEventListener("pointerup", onUp, true);
    doc.addEventListener("pointercancel", onUp, true);
    this.popoverPointerUpOff = () => {
      doc.removeEventListener("pointerup", onUp, true);
      doc.removeEventListener("pointercancel", onUp, true);
    };
  }

  /**
   * spot：双击查看中的备注进来时，双击的字在原文里的位置和鼠标的高度。编辑框打开后光标放在那里、那一行留在鼠标原来的高度，
   * 不用在长备注里重新找刚才看到哪
   */
  private toggleNotePopover(node: MindNode, edit = false, at?: { left: string; top: string; w: number; h: number; scale?: number; noteSize?: number; exact?: boolean; card?: boolean }, spot?: { at: number; y: number }, mode: PopoverMode = "click"): void {
    if (mode === "hover" && !this.noteShown(node)) return;
    // 没先看就直接编辑（快捷键、右键菜单、浮动工具条）：先按查看窗口的大小摆好再切成编辑，和查看时一样宽、换行一样
    // （以前直接开 460px 宽，查看窗口是按内容最宽 520px 或记下的大小，宽表格进编辑换行就变了）
    if (edit && !at && node.note && this.popover?.dataset.id !== node.id && this.opts.editable && this.opts.noteLiveEdit?.() && this.opts.host?.createNoteEditor) this.toggleNotePopover(node, false);
    const sameNode = this.popover?.dataset.id === node.id;
    const alreadyEditing = !!this.popover?.querySelector("textarea");
    // 再点一次图标就收起；但「编辑」请求要把查看态切成编辑态，不能当成收起
    if (sameNode && (!edit || alreadyEditing)) {
      this.closePopover();
      return;
    }
    // 从查看切到编辑：沿用查看窗口的位置和大小，不突然变大或挪位置
    const prev = sameNode && edit && this.popover?.classList.contains("is-view") ? this.popover : null;
    // 放大几倍：从卡片进的用卡片给的（editNoteCard），从查看切过来的沿用查看窗口的，新打开的看画布（弹窗开着时缩放画布会关掉弹窗，开时定一次就够）
    const zoom = at ? (at.scale ?? 1) : prev ? this.zoomOf(prev) : this.newPopoverZoom();
    const keep = at ?? (prev ? { left: prev.style.left, top: prev.style.top, w: prev.offsetWidth, h: prev.offsetHeight, scale: zoom } : null);
    this.closePopover();
    const nodeEl = this.els.get(node.id);
    if (!nodeEl) return;
    const pop = createDiv();
    pop.className = "mm-popover";
    pop.dataset.id = node.id;
    // 从放大了的备注卡片进编辑：备注字号（表格字号跟着它）按画布比例放大，和卡片上看到的一样大
    // 从卡片进编辑：字号和卡片一样（卡片按「备注字号」「脑图字号」算），画布放大时整个编辑框按比例放大（见 editNoteCard）
    if (at?.noteSize) pop.setCssProps({ "--mm-note-text": `${at.noteSize}px` });
    this.popZoom.set(pop, zoom);
    if (zoom !== 1) pop.setCssStyles({ transform: `scale(${zoom})`, transformOrigin: "0 0" });
    // 样式表里按画布大小算的上限要除以它（卡片编辑框自己算好了大小，不走这个）
    if (!at && zoom > 1) pop.setCssProps({ "--mm-pop-zoom": String(zoom) });
    pop.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    pop.addEventListener("wheel", (ev) => ev.stopPropagation());
    pop.addEventListener("dragstart", () => (this.dragFromPopover = true));
    pop.addEventListener("dragend", () => (this.dragFromPopover = false));
    const editable = this.opts.editable && (edit || !node.note);
    const effectiveMode: PopoverMode = editable ? "click" : mode;
    pop.dataset.mode = effectiveMode;
    if (effectiveMode === "hover") pop.classList.add("is-hover");
    if (editable && this.opts.noteLiveEdit?.() && this.opts.host?.createNoteEditor && this.openLiveNote(node, pop, nodeEl, keep, spot)) {
      this.popover = pop;
      this.popoverMode = effectiveMode;
      if (!at?.card) this.armPopover(pop, node, nodeEl);
      return;
    }
    if (editable) {
      const ta = createEl("textarea");
      ta.className = "mm-note-editor";
      ta.placeholder = t("canvas.notePlaceholder");
      const plain = unescapeNote(node.note);
      ta.value = plain;
      ta.rows = Math.min(12, Math.max(3, plain.split("\n").length + 1));
      const initial = node.note;
      // 分栏预览：旁边（窄的时候在下面）实时渲染，停手 150ms 后刷新
      const scope = this.opts.notePreview?.() ? this.opts.host?.notePreviewScope?.() : undefined;
      let preview: HTMLElement | null = null;
      let previewTimer = 0;
      const refreshPreview = () => {
        if (preview && scope) scope.render(preview, ta.value);
      };
      const apply = () => {
        // 打开看看又关掉、一个字没动：原文照旧，不重新整理（引用里空行的行尾空格这些）
        if (ta.value === plain && node.note === initial) return false;
        const next = this.storeNote(node, ta.value.replace(/\s+$/, ""));
        if (next === node.note) return false;
        node.note = next;
        return true;
      };
      let saved = false;
      let noteBar: HTMLElement | null = null;
      const save = () => {
        if (saved) return;
        saved = true;
        this.popoverApply = null;
        this.noteFormat = null;
        noteBar?.remove();
        noteBar = null;
        window.clearTimeout(previewTimer);
        scope?.dispose();
        apply();
        if (node.note !== initial) {
          this.render();
          this.notify();
        }
      };
      ta.addEventListener("input", () => {
        if (apply() && !this.opts.embedded) this.scheduleNotify();
        if (preview) {
          window.clearTimeout(previewTimer);
          previewTimer = window.setTimeout(refreshPreview, 150);
        }
      });
      // 在预览里点、拖滚动条、选文字会让输入框失焦，这时不能当成编辑结束；松手后焦点还回输入框
      // （选中了预览里的文字就不抢，方便复制）
      let downInPop = false;
      pop.addEventListener(
        "pointerdown",
        () => {
          downInPop = true;
          const doc = this.el.ownerDocument;
          const up = () => {
            doc.removeEventListener("pointerup", up, true);
            downInPop = false;
            if (!ta.isConnected || doc.activeElement === ta) return;
            const sel = doc.getSelection();
            if (sel && !sel.isCollapsed && preview?.contains(sel.anchorNode)) return;
            ta.focus({ preventScroll: true });
          };
          doc.addEventListener("pointerup", up, true);
        },
        true,
      );
      ta.addEventListener("blur", () => {
        if (downInPop) return;
        // 失焦给了预览里的东西（比如复制完文字）也不关
        if (preview && preview.contains(this.el.ownerDocument.activeElement)) return;
        if (this.popover === pop) this.closePopover();
      });
      // 编辑备注时粘贴 / 拖入图片：存成附件，在光标处插入 ![[图片]]，和在 Markdown 里粘贴一样
      const insertText = (text: string) => {
        if (!text) return;
        if (ta.isConnected) {
          ta.focus();
          ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, "end");
          ta.dispatchEvent(new Event("input"));
          return;
        }
        // 存附件期间弹窗已经关了：直接接到备注末尾
        node.note = this.storeNote(node, [unescapeNote(node.note), text].filter(Boolean).join("\n"));
        this.render();
        this.notify();
      };
      const insertImages = async (files: File[]) => {
        const links: string[] = [];
        for (const f of files) {
          const link = await this.saveImageFile(f);
          if (link) links.push(`![[${link}]]`);
        }
        insertText(links.join("\n"));
      };
      ta.addEventListener("paste", (ev) => {
        const files = [...(ev.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!files.length) return;
        ev.preventDefault();
        ev.stopPropagation();
        void insertImages(files);
      });
      // 拖到备注框上的东西归备注框，不能冒到画布上变成新节点
      ta.addEventListener("dragover", (ev) => {
        ev.stopPropagation();
        // 文件（系统里的图片、库里拖来的笔记）默认不能落在 textarea 上，要先声明接收
        if (ev.dataTransfer?.types.includes("Files") || this.opts.host?.getDraggedFiles?.()?.length) {
          ev.preventDefault();
          ev.dataTransfer!.dropEffect = "copy";
        }
      });
      ta.addEventListener("drop", (ev) => {
        ev.stopPropagation();
        const vaultFiles = this.opts.host?.getDraggedFiles?.() ?? null;
        if (vaultFiles?.length) {
          ev.preventDefault();
          insertText(vaultFiles.map((f) => (f.isImage ? `![[${f.linktext}]]` : `[[${f.linktext}]]`)).join("\n"));
          return;
        }
        const files = [...(ev.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!files.length) return;
        ev.preventDefault();
        void insertImages(files);
      });
      // 颜色、荧光笔、加粗：只改选中的字，按行分开套（** 跨行在 Markdown 里不算加粗）；没选字不动（不给整段备注上格式）
      const formatNote = (fmt: InlineFormat, sel?: { from: number; to: number }) => {
        const from = sel?.from ?? ta.selectionStart;
        const to = sel?.to ?? ta.selectionEnd;
        const text = ta.isConnected ? ta.value : unescapeNote(node.note);
        const r = formatLines(text, from, to, fmt);
        if (!r || r.text === text) return;
        if (!ta.isConnected) {
          // 取色时弹窗已经关了（系统取色器抢走焦点）：直接改存好的备注
          node.note = this.storeNote(node, r.text.replace(/\s+$/, ""));
          this.render();
          this.notify();
          return;
        }
        ta.focus({ preventScroll: true });
        // 整段换掉也留在输入框自己的撤销记录里：⌘Z 能撤回这次上色
        ta.setSelectionRange(0, ta.value.length);
        if (!this.el.ownerDocument.execCommand("insertText", false, r.text)) ta.value = r.text;
        ta.setSelectionRange(r.start, r.end);
        ta.dispatchEvent(new Event("input"));
      };
      this.noteFormat = (fmt) => formatNote(fmt);
      ta.addEventListener("keydown", (ev) => {
        const mod = ev.metaKey || ev.ctrlKey;
        if (!mod || ev.altKey || ev.isComposing) return;
        const k = ev.key.toLowerCase();
        const fmt: InlineFormat | null = !ev.shiftKey && k === "b" ? { kind: "bold" } : !ev.shiftKey && k === "i" ? { kind: "italic" } : !ev.shiftKey && k === "u" ? { kind: "underline" } : ev.shiftKey && k === "h" ? { kind: "highlight" } : ev.shiftKey && k === "x" ? { kind: "strike" } : null;
        if (!fmt) return;
        ev.preventDefault();
        ev.stopPropagation();
        formatNote(fmt);
      });
      // 选中文字时浮出格式栏（不看「选中文字时显示格式栏」设置，备注里一律有）：输入框量不出选区的位置，放在弹窗上方
      const placeBar = () => {
        const has = ta.isConnected && this.el.ownerDocument.activeElement === ta && ta.selectionStart !== ta.selectionEnd;
        if (!has) {
          noteBar?.remove();
          noteBar = null;
          return;
        }
        if (!noteBar) {
          noteBar = createFormatBar(this.el.ownerDocument, {
            textColors: this.opts.textColors?.() ?? [],
            highlightColors: this.opts.highlightColors?.() ?? [],
            text: formatBarText(sc("Mod", "U")),
            colorLabel: colorTitle,
            icon,
            tip: (el, text) => this.tip(el, text),
            onFormat: (fmt) => formatNote(fmt),
            memory: this.colorMemory(),
            onCustom: () => {
              const sel = { from: ta.selectionStart, to: ta.selectionEnd };
              return (fmt) => formatNote(fmt, sel);
            },
          });
          noteBar.classList.add("mm-note-float-bar");
          this.el.append(noteBar);
        }
        const host = this.el.getBoundingClientRect();
        const r = pop.getBoundingClientRect();
        const w = noteBar.offsetWidth;
        const h = noteBar.offsetHeight;
        const above = r.top - host.top - h - 6;
        noteBar.style.left = `${Math.round(Math.max(4, Math.min(host.width - w - 4, r.left - host.left)))}px`;
        noteBar.style.top = `${Math.round(above >= 4 ? above : r.bottom - host.top + 6)}px`;
      };
      for (const type of ["select", "keyup", "mouseup", "input"]) ta.addEventListener(type, placeBar);
      this.popoverSave = save;
      this.popoverApply = apply;
      if (scope) {
        preview = createDiv({ cls: "mm-popover-body mm-note-preview markdown-rendered" });
        this.wireNoteBody(preview);
        const split = createDiv({ cls: "mm-note-split" });
        split.append(ta, preview);
        pop.append(split);
        pop.classList.add("has-preview");
        refreshPreview();
        // 输入框滚到哪，预览按比例跟到哪
        ta.addEventListener("scroll", () => {
          if (!preview) return;
          const room = ta.scrollHeight - ta.clientHeight;
          preview.scrollTop = room > 0 ? (ta.scrollTop / room) * (preview.scrollHeight - preview.clientHeight) : 0;
        });
      } else {
        pop.append(ta);
      }
      this.el.append(pop);
      // 没有查看窗口可沿用（还没有备注、直接新建）：用设置里的默认大小（#86）；超出画布由 .is-sized 的 max-width / max-height 收住
      const preset = keep ? undefined : this.savedPopoverSize(node);
      if (keep && scope) {
        // 从查看切过来、开着分栏预览：位置和高度沿用，宽度放宽到够左右两栏（不超出画布）
        const host = this.el.getBoundingClientRect();
        const w = Math.round(Math.max(keep.w, Math.min(680, (host.width - 16) / zoom)));
        const left = Math.max(8, Math.min(parseFloat(keep.left) || 8, host.width - w * zoom - 8));
        pop.classList.add("is-sized");
        pop.setCssStyles({ width: `${w}px`, height: `${keep.h}px`, left: `${left}px`, top: keep.top });
      } else if (keep) {
        pop.classList.add("is-sized");
        pop.setCssStyles({ width: `${keep.w}px`, height: `${keep.h}px`, left: keep.left, top: keep.top });
      } else if (scope) {
        // 分栏要宽一些：两栏各有地方写字
        const host = this.el.getBoundingClientRect();
        pop.classList.add("is-sized");
        const w = Math.max(preset?.w ?? 0, 160, Math.min(680, (host.width - 16) / zoom));
        const h = preset?.h ?? Math.max(120, Math.min(340, (host.height - 16) / zoom));
        pop.setCssStyles({ width: `${Math.round(w)}px`, height: `${Math.round(h)}px` });
        this.placePopover(pop, nodeEl);
      } else if (preset) {
        pop.classList.add("is-sized");
        pop.setCssStyles({ width: `${preset.w}px`, height: `${preset.h}px` });
        this.placePopover(pop, nodeEl);
      } else {
        this.placePopover(pop, nodeEl);
      }
      if (pop.classList.contains("is-sized")) this.wirePopoverResize(pop, zoom);
      ta.focus();
      const caret = spot ? Math.min(spot.at, ta.value.length) : ta.value.length;
      ta.setSelectionRange(caret, caret);
      if (spot) {
        // 普通输入框量不出某个字在哪一行：按光标前的行数估一下，把那一行挪到鼠标原来的高度
        const lineH = parseFloat(getComputedStyle(ta).lineHeight) || 20;
        const row = ta.value.slice(0, caret).split("\n").length - 1;
        ta.scrollTop = Math.max(0, row * lineH - (spot.y - ta.getBoundingClientRect().top) / zoom);
      }
    } else {
      pop.classList.add("is-view");
      pop.addEventListener("pointerenter", (ev) => this.noteHover.onPopoverEnter(ev.pointerType));
      pop.addEventListener("pointerleave", (ev) => this.noteHover.onPopoverLeave(ev.pointerType));
      pop.addEventListener(
        "pointerdown",
        (ev) => {
          if (this.popover !== pop || this.popoverMode !== "hover") return;
          const target = ev.target as HTMLElement | null;
          const r = pop.getBoundingClientRect();
          const inCorner = ev.clientX >= r.right - 18 * zoom && ev.clientY >= r.bottom - 18 * zoom;
          const onScrollbar = target === pop && !inCorner && (ev.clientX >= r.left + pop.clientWidth * zoom || ev.clientY >= r.top + pop.clientHeight * zoom);
          const inActions = !!target?.closest(".mm-popover-actions, .ggt-fs-btn, .mm-note-table-extract");
          const promote = ev.button === 0 && !onScrollbar && !inActions;
          this.noteHover.onPopoverPointerDown(promote);
          if (!promote) this.armPopoverPointerUp();
        },
        { capture: true },
      );
      // 能所见即所得编辑时，查看的边距和编辑时一样（右边留滚动条位置，有表格时左边留手柄位置）：双击进编辑，表格不变窄、换行不变（群友 zhiqiang）
      if (this.opts.editable && this.opts.noteLiveEdit?.() && this.opts.host?.createNoteEditor) {
        pop.classList.add("is-live-twin");
        pop.classList.toggle("has-table", /^[ \t]*\|.*\|[ \t]*$/m.test(unescapeNote(node.note)));
      }
      const body = createDiv();
      body.className = "mm-popover-body";
      this.wireNoteBody(body);
      this.fillNoteBody(body, node.note, node);
      pop.append(body);
      // 「固定显示」：关掉弹窗，这条一直显示在节点下面（没开「展开备注」时）
      const pinBtn = !this.notesExpanded && this.canPinNote(node) ? createEl("button") : null;
      if (pinBtn) {
        pinBtn.type = "button";
        pinBtn.className = "mm-popover-pin";
        pinBtn.textContent = t("canvas.pinNote");
        this.tip(pinBtn, t("canvas.pinNoteTip"));
        pinBtn.addEventListener("click", () => this.setCardsOpen([node], true));
      }
      if (this.opts.editable) {
        const editBtn = createEl("button");
        editBtn.type = "button";
        editBtn.className = "mm-popover-edit";
        editBtn.textContent = t("menu.edit");
        editBtn.addEventListener("click", () => this.toggleNotePopover(node, true));
        // 「编辑」旁边放「删除」：不用进编辑全选再删
        const actions = createDiv();
        actions.className = "mm-popover-actions";
        actions.append(editBtn);
        if (pinBtn) actions.append(pinBtn);
        if (!this.recite) {
          const delBtn = createEl("button");
          delBtn.type = "button";
          delBtn.className = "mm-popover-delete";
          delBtn.textContent = t("menu.deleteNote");
          delBtn.addEventListener("click", () => this.deleteNote(node));
          actions.append(delBtn);
        }
        pop.append(actions);
        // 双击正文也进编辑（和展开的备注卡片一样）；双链、图片单击有自己的用处，双击它们不算
        body.addEventListener("dblclick", (ev) => {
          if ((ev.target as HTMLElement).closest("a, img")) return;
          ev.preventDefault();
          ev.stopPropagation();
          if (this.recite) return;
          this.toggleNotePopover(node, true, undefined, this.noteSpot(body, ev, node));
        });
      }
      if (pinBtn && !this.opts.editable) {
        const actions = createDiv();
        actions.className = "mm-popover-actions";
        actions.append(pinBtn);
        pop.append(actions);
      }
      this.el.append(pop);
      this.applyPopoverSize(pop, node, nodeEl);
      this.placePopover(pop, nodeEl);
      // 图片晚到会把弹窗撑大，再摆一次免得出了画布
      body.addEventListener("load", () => this.placePopover(pop, nodeEl), true);
    }
    this.popover = pop;
    this.popoverMode = effectiveMode;
    if (!at?.card) this.armPopover(pop, node, nodeEl);
  }

  /**
   * 弹窗顶上一条拖动条：按住拖到画布上别的地方（B 站 飞来峰下点灯人：备注窗口挪开，不挡着图），
   * 松手时记下相对节点的位置（按文件存在 state.json 的这条备注上，和拖出来的大小一样，不改笔记），下次打开还在那；
   * 双击拖动条回到节点旁边。拖开时画一条淡淡的线连着节点。
   * 只有拖动条能拖：正文里拖是选字。从卡片进的编辑框盖在卡片上，不加
   */
  private armPopover(pop: HTMLElement, node: MindNode, nodeEl: HTMLElement): void {
    const grip = createDiv({ cls: "mm-popover-grip" });
    pop.prepend(grip);
    this.tip(grip, t("canvas.notePopoverGrip"));
    // 按下不抢焦点、不开始选字：正在编辑的备注光标还在
    grip.addEventListener("mousedown", (ev) => ev.preventDefault());
    const reset = () => {
      if (this.cardState.get(node.id)?.at) this.updateCard(node, { at: undefined });
      delete pop.dataset.moved;
      this.placePopover(pop, nodeEl);
      this.drawPopoverLink();
    };
    grip.addEventListener("dblclick", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      reset();
    });
    // 触屏上拖动条按下时 preventDefault 了，iOS 不发 dblclick（iPhone 真机上双击没反应）：自己数，400ms 内点两下算双击
    let lastTap = 0;
    // 点两下回到节点旁边后，这一下轻点补发的 click 会落到窗口原来位置底下的画布上、把窗口关掉：touchend 上取消它
    let swallow = false;
    grip.addEventListener(
      "touchend",
      (ev) => {
        if (!swallow) return;
        swallow = false;
        if (ev.cancelable) ev.preventDefault();
      },
      { passive: false },
    );
    grip.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      const host = this.el.getBoundingClientRect();
      const r0 = pop.getBoundingClientRect();
      const x0 = ev.clientX;
      const y0 = ev.clientY;
      let moved = false;
      try {
        grip.setPointerCapture(ev.pointerId);
      } catch {
        // 指针已经没了（极快的轻点）：照样跟着 move / up 走
      }
      const move = (e: PointerEvent) => {
        if (e.pointerId !== ev.pointerId) return;
        e.stopPropagation();
        const dx = e.clientX - x0;
        const dy = e.clientY - y0;
        if (!moved && Math.hypot(dx, dy) < 3) return;
        if (!moved) {
          moved = true;
          pop.classList.add("is-moving");
        }
        const left = r0.left - host.left + dx;
        const bottom = host.height - 8 - this.bottomCover(host.left + left, host.left + left + r0.width);
        const p = clampPopover(left, r0.top - host.top + dy, r0.width, r0.height, host.width, bottom);
        pop.style.left = `${p.left}px`;
        pop.style.top = `${p.top}px`;
        pop.dataset.moved = "1";
        this.drawPopoverLink();
      };
      const up = (e: PointerEvent) => {
        if (e.pointerId !== ev.pointerId) return;
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
        pop.classList.remove("is-moving");
        if (!moved && e.pointerType !== "mouse") {
          const now = Date.now();
          if (now - lastTap < 400) {
            lastTap = 0;
            swallow = true;
            reset();
          } else lastTap = now;
          return;
        }
        if (!moved || !pop.isConnected || !nodeEl.isConnected) return;
        this.updateCard(node, { at: anchorOf(this.hostRect(pop.getBoundingClientRect()), this.hostRect(nodeEl.getBoundingClientRect())) });
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", up);
      grip.addEventListener("pointercancel", up);
    });
    // 右下角拖大小、图片晚到撑大：连线跟着
    this.popoverObs = new ResizeObserver(() => this.drawPopoverLink());
    this.popoverObs.observe(pop);
    this.drawPopoverLink();
  }

  /** 弹窗整体放大了几倍 */
  private zoomOf(pop: HTMLElement): number {
    return this.popZoom.get(pop) ?? 1;
  }

  /** 现在打开备注弹窗该放大几倍（见 popoverZoom） */
  private newPopoverZoom(): number {
    const host = this.el.getBoundingClientRect();
    const font = parseFloat(this.el.win.getComputedStyle(this.el).getPropertyValue("--mm-font-scale")) || 1;
    return popoverZoom(this.k, font, { w: host.width - 16, h: host.height - 16 });
  }

  /** 屏幕上的矩形换成画布容器里的坐标 */
  private hostRect(r: DOMRect): PopRect {
    const host = this.el.getBoundingClientRect();
    return { left: r.left - host.left, top: r.top - host.top, width: r.width, height: r.height };
  }

  /** 弹窗拖开了（这次拖过、或这条备注记着位置）：节点到弹窗画一条线；没拖开、挨得太近就不画 */
  private drawPopoverLink(): void {
    const pop = this.popover;
    const id = pop?.dataset.id;
    const nodeEl = id ? this.els.get(id) : undefined;
    const away = !!pop && !!id && (pop.dataset.moved === "1" || !!this.cardState.get(id)?.at);
    const seg = pop && away && pop.isConnected && nodeEl ? linkSegment(this.hostRect(nodeEl.getBoundingClientRect()), this.hostRect(pop.getBoundingClientRect())) : null;
    if (!pop || !seg) {
      this.popoverLink?.remove();
      this.popoverLink = null;
      return;
    }
    if (!this.popoverLink) this.popoverLink = createDiv({ cls: "mm-popover-link" });
    // 放在弹窗前面：同一层里排在下面，不盖住弹窗
    if (this.popoverLink.nextSibling !== pop) pop.before(this.popoverLink);
    const len = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
    this.popoverLink.setCssStyles({ left: `${seg.x1}px`, top: `${seg.y1}px`, width: `${len}px`, transform: `rotate(${Math.atan2(seg.y2 - seg.y1, seg.x2 - seg.x1)}rad)` });
  }

  /**
   * 编辑备注：Obsidian 自己的实时预览编辑器（设置「编辑备注时所见即所得」，默认开）。
   * 和普通输入框一样：边打边存、点到外面或 Esc / ⌘↵ 关掉、顶上一排格式按钮、⌘B ⌘⇧H 这些只改选中的字、粘贴拖入图片存成附件。
   * 编辑器建不起来（Obsidian 改了内部结构）返回 false，调用方用普通输入框
   */
  /** 编辑态弹窗右下角自定义调整尺寸手柄：按缩放比例换算 delta，开始拖拽即让出 fitCardEditor，避开原生 resize 在嵌入块中被 mousedown 拦截 */
  private wirePopoverResize(pop: HTMLElement, scale = 1): void {
    if (pop.querySelector(".mm-popover-resize")) return;
    pop.classList.add("has-resize-handle");
    const grip = pop.createDiv({ cls: "mm-popover-resize" });
    grip.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    grip.addEventListener("click", (ev) => ev.stopPropagation());
    grip.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.popoverFit?.dispose();
      const host = this.el.getBoundingClientRect();
      const pr = pop.getBoundingClientRect();
      const startX = ev.clientX;
      const startY = ev.clientY;
      const startW = pop.offsetWidth;
      const startH = pop.offsetHeight;
      const left = pr.left - host.left;
      const top = pr.top - host.top;
      pop.setCssStyles({ width: `${startW}px`, height: `${startH}px`, maxWidth: "none", maxHeight: "none" });
      pop.classList.add("is-resizing");
      const doc = this.el.ownerDocument;
      let captured = false;
      try {
        grip.setPointerCapture(ev.pointerId);
        captured = true;
      } catch {
        // 指针已释放或环境不支持捕获时退回文档监听
      }
      const move = (e: PointerEvent) => {
        if (e.pointerId !== ev.pointerId) return;
        e.stopPropagation();
        const { width, height } = computePopoverResize({
          startW,
          startH,
          deltaX: e.clientX - startX,
          deltaY: e.clientY - startY,
          scale,
          left,
          top,
          hostW: host.width,
          hostH: host.height,
        });
        pop.setCssStyles({ width: `${width}px`, height: `${height}px` });
        this.drawPopoverLink();
      };
      const end = (e: PointerEvent) => {
        if (e.pointerId !== ev.pointerId) return;
        if (captured) {
          grip.removeEventListener("pointermove", move);
          grip.removeEventListener("pointerup", end);
          grip.removeEventListener("pointercancel", end);
        } else {
          doc.removeEventListener("pointermove", move);
          doc.removeEventListener("pointerup", end);
          doc.removeEventListener("pointercancel", end);
        }
        pop.classList.remove("is-resizing");
        if (captured) {
          try {
            grip.releasePointerCapture(ev.pointerId);
          } catch {
            // 指针已释放
          }
        }
      };
      if (captured) {
        grip.addEventListener("pointermove", move);
        grip.addEventListener("pointerup", end);
        grip.addEventListener("pointercancel", end);
      } else {
        doc.addEventListener("pointermove", move);
        doc.addEventListener("pointerup", end);
        doc.addEventListener("pointercancel", end);
      }
    });
  }

  private openLiveNote(node: MindNode, pop: HTMLElement, nodeEl: HTMLElement, keep: { left: string; top: string; w: number; h: number; scale?: number; exact?: boolean; card?: boolean } | null, spot?: { at: number; y: number }): boolean {
    const host = this.opts.host!;
    const initial = node.note;
    let ed: LiveNoteEditor | null = null;
    const apply = () => {
      if (!ed || (ed.value === unescapeNote(initial) && node.note === initial)) return false;
      const next = this.storeNote(node, ed.value.replace(/\s+$/, ""));
      if (next === node.note) return false;
      node.note = next;
      return true;
    };
    let saved = false;
    const save = () => {
      if (saved) return;
      saved = true;
      this.popoverApply = null;
      this.noteFormat = null;
      doc.removeEventListener("pointerdown", outside, true);
      apply();
      ed?.destroy();
      if (node.note !== initial) {
        this.render();
        this.notify();
      }
    };
    const formatNote = (fmt: InlineFormat, sel?: { from: number; to: number }) => {
      const live = ed && ed.el.isConnected ? ed : null;
      const text = live ? live.value : unescapeNote(node.note);
      const { from, to } = sel ?? live?.selection ?? { from: 0, to: 0 };
      const r = formatLines(text, from, to, fmt);
      if (!r || r.text === text) return;
      if (!live) {
        node.note = this.storeNote(node, r.text.replace(/\s+$/, ""));
        this.render();
        this.notify();
        return;
      }
      live.replace(r.text, r.start, r.end);
      live.focus();
    };
    const insertImages = async (files: File[]) => {
      const links: string[] = [];
      for (const f of files) {
        const link = await this.saveImageFile(f);
        if (link) links.push(`![[${link}]]`);
      }
      if (!links.length) return;
      if (ed && ed.el.isConnected) {
        ed.focus();
        ed.insert(links.join("\n"));
        return;
      }
      node.note = this.storeNote(node, [unescapeNote(node.note), ...links].filter(Boolean).join("\n"));
      this.render();
      this.notify();
    };
    const close = () => {
      if (this.popover === pop) this.closePopover();
      this.el.focus({ preventScroll: true });
    };
    // 选中文字浮出的格式栏由宿主挂在编辑器上（和 Markdown 笔记里同一份）
    pop.classList.add("is-live");
    // 有表格时左边多留出表格手柄的位置（styles.css）；边写边看，插进表格、删掉表格都跟着变
    const markTable = (text: string) => pop.classList.toggle("has-table", /^[ \t]*\|.*\|[ \t]*$/m.test(text));
    markTable(unescapeNote(node.note));
    ed = host.createNoteEditor!(pop, {
      text: unescapeNote(node.note),
      caret: spot?.at,
      caretY: spot?.y,
      onChange: () => {
        if (apply() && !this.opts.embedded) this.scheduleNotify();
        if (ed) markTable(ed.value);
        if (this.popoverFit) queueMicrotask(() => this.popoverFit?.run());
      },
      onKey: (ev) => {
        if (ev.isComposing) return false;
        const mod = ev.metaKey || ev.ctrlKey;
        if (ev.key === "Escape" || (ev.key === "Enter" && mod)) {
          ev.preventDefault();
          close();
          return true;
        }
        if (!mod || ev.altKey) return false;
        const k = ev.key.toLowerCase();
        const fmt: InlineFormat | null = !ev.shiftKey && k === "b" ? { kind: "bold" } : !ev.shiftKey && k === "i" ? { kind: "italic" } : !ev.shiftKey && k === "u" ? { kind: "underline" } : ev.shiftKey && k === "h" ? { kind: "highlight" } : ev.shiftKey && k === "x" ? { kind: "strike" } : null;
        if (!fmt) return false;
        ev.preventDefault();
        formatNote(fmt);
        return true;
      },
      onPaste: (ev) => {
        const files = [...(ev.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!files.length) return false;
        ev.preventDefault();
        void insertImages(files);
        return true;
      },
      onDragOver: (ev) => {
        if (ev.dataTransfer?.types.includes("Files") || host.getDraggedFiles?.()?.length) {
          ev.preventDefault();
          ev.dataTransfer!.dropEffect = "copy";
          return true;
        }
        return false;
      },
      onDrop: (ev) => {
        const vaultFiles = host.getDraggedFiles?.() ?? null;
        if (vaultFiles?.length) {
          ev.preventDefault();
          ed?.insert(vaultFiles.map((f) => (f.isImage ? `![[${f.linktext}]]` : `[[${f.linktext}]]`)).join("\n"));
          return true;
        }
        const files = [...(ev.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!files.length) return false;
        ev.preventDefault();
        void insertImages(files);
        return true;
      },
    });
    if (!ed) {
      pop.classList.remove("is-live");
      return false;
    }
    // 关掉的时机：在 Obsidian 主界面里（画布、侧栏、别的标签页）按下鼠标、又不在这个弹窗里。
    // 不按失焦关：斜杠菜单、插入表格的行列对话框、格式栏的取色板、表格的菜单都会抢走焦点，它们挂在主界面外面
    const doc = this.el.ownerDocument;
    const outside = (ev: PointerEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target || pop.contains(target) || !target.closest(".app-container")) return;
      if (this.popover === pop) this.closePopover();
    };
    doc.addEventListener("pointerdown", outside, true);
    // 编辑框里的按键、拖放归编辑框，不冒到画布（画布会当成节点快捷键、新建节点）
    // 粘贴也要在这里拦：往空备注里贴表格时，表格插件当场把光标那一行换成表格，事件再冒到画布时 target 已经不在页面上，
    // 画布认不出是编辑框里的，会把表格又贴成一个新节点（群友 zhiqiang 2026-12-13）
    for (const type of ["keyup", "keypress", "dragover", "drop", "dblclick", "contextmenu", "paste", "copy", "cut"]) ed.el.addEventListener(type, (ev) => ev.stopPropagation());
    // 光标在编辑框里的表格格子上（格子是另一个小编辑器，外层的按键处理收不到）：Esc、⌘↵ 没人处理就关掉备注
    // Obsidian 自己的表格格子会把 Esc 标成处理过、其实什么都不做，这种照样关；gogoga 表格（.ggt）的格子 Esc 是退出格子编辑，尊重它
    ed.el.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.isComposing) return;
      const target = ev.target as HTMLElement;
      const nativeCell = ev.key === "Escape" && !!target.closest("table") && !target.closest(".ggt");
      if (ev.defaultPrevented && !nativeCell) return;
      if (ev.key === "Escape" || (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey))) {
        ev.preventDefault();
        close();
      }
    });
    this.noteFormat = (fmt) => formatNote(fmt);
    this.popoverSave = save;
    this.popoverApply = apply;
    this.el.append(pop);
    // 所见即所得的编辑框要地方：默认比普通输入框大一些，沿用查看窗口的位置大小
    const room = this.el.getBoundingClientRect();
    pop.classList.add("is-sized");
    // exact：「和备注一样大」（#58），不保底 320×200
    // card：从卡片进的，高度从卡片高度开始、跟着内容长（fitCardEditor），不保底 200
    if (keep) pop.setCssStyles({ width: `${keep.exact ? keep.w : Math.max(keep.w, 320)}px`, height: `${keep.exact || keep.card ? keep.h : Math.max(keep.h, 200)}px`, left: keep.left, top: keep.top });
    else {
      // 新建备注没有查看窗口可沿用：用设置里的默认大小（#86），保底和从查看切过来时一样；没设过才是 460×320
      const saved = this.savedPopoverSize(node);
      const w = saved ? Math.max(saved.w, 320) : Math.max(200, Math.min(460, (room.width - 16) / this.zoomOf(pop)));
      const h = saved ? Math.max(saved.h, 200) : Math.max(140, Math.min(320, (room.height - 16) / this.zoomOf(pop)));
      pop.setCssStyles({ width: `${Math.round(w)}px`, height: `${Math.round(h)}px` });
      this.placePopover(pop, nodeEl);
    }
    const zoom = this.zoomOf(pop);
    if (keep && !keep.card && zoom > 1) {
      // 小窗口切到编辑会撑到 320×200，放大后多出来的也翻倍：伸出画布就挪回来
      const r = this.hostRect(pop.getBoundingClientRect());
      const bottom = room.height - 8 - this.bottomCover(room.left + r.left, room.left + r.left + r.width);
      if (r.left + r.width > room.width - 8 || r.top + r.height > bottom) {
        const p = clampPopover(r.left, r.top, r.width, r.height, room.width, bottom);
        pop.setCssStyles({ left: `${p.left}px`, top: `${p.top}px` });
      }
    }
    this.wirePopoverResize(pop, zoom);
    ed.focus();
    return true;
  }

  /** 备注正文里的双链、图片：弹窗和展开的卡片共用 */
  private wireNoteBody(body: HTMLElement): void {
    bindNoteBodyInteractions(body, {
      openLink: (href, ev) => this.openHostLink(href, true, ev),
      openLightbox: (img) => this.openLightbox(img),
      hoverLink: (ev, href, link) => this.opts.host?.hoverLink?.(ev, href, link),
    });
  }

  /** 销毁已脱离 DOM 或位于指定容器内的只读备注表格（同时关闭其全屏层并释放快捷键作用域） */
  private pruneNoteTables(container?: HTMLElement): void {
    for (const t of this.noteTableEds) {
      if (t.el.isConnected && (!container || !container.contains(t.el))) continue;
      t.releaseKeys?.();
      t.ed.destroy();
      this.noteTableEds.delete(t);
    }
  }

  private fillNoteBody(body: HTMLElement, note: string, owner?: MindNode): void {
    // 换掉了的卡片、关掉的窗口里的表格：销毁（表格编辑器在文档上挂着监听）
    this.pruneNoteTables(body);
    const host = this.opts.host;
    if (host?.renderNote) {
      body.classList.add("markdown-rendered");
      // 占位每次都不一样：笔记里碰巧写了一样的、上一次还没渲染完的，都不会认错
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      const parts = splitNoteTables(unescapeNote(note), (n) => `<span class="mm-note-slot mm-slot-${id}-${n}"></span>`);
      if (parts.length === 1 && "md" in parts[0] && !parts[0].slots) {
        void host.renderNote(body, parts[0].md);
        return;
      }
      const indexMap = owner && this.opts.editable && !this.recite ? resolveNoteTableIndices(owner.note, note, !!this.nodeTable(owner)) : null;
      const extractFor = (shownIdx: number): (() => void) | undefined => {
        const actual = indexMap?.[shownIdx];
        if (actual === null || actual === undefined || !owner) return undefined;
        const ownerId = owner.id;
        return () => this.extractTableFromNote(this.nodeById.get(ownerId) ?? owner, actual);
      };
      // 表格用脑图的表格组件画（只读）：合并单元格、底色、列宽和节点表格一样显示
      for (const part of parts) {
        if ("table" in part) {
          this.mountNoteTable(body.createDiv({ cls: "mm-node-table mm-note-table" }), part.table, extractFor(part.index));
          continue;
        }
        const box = body.createDiv({ cls: "mm-note-part" });
        const done = host.renderNote(box, part.md);
        if (part.slots) void Promise.resolve(done).then(() => this.fillNoteSlots(body, box, part, id, extractFor));
      }
    } else {
      body.classList.add("is-plain");
      body.textContent = unescapeNote(note);
    }
  }

  /** 列表里的表格：渲染好以后，把占位换成表格，还在原来那个列表项里 */
  private fillNoteSlots(body: HTMLElement, box: HTMLElement, part: { raw?: string; slots?: { table: Table; index: number }[] }, id: string, extractFor?: (shownIdx: number) => (() => void) | undefined): void {
    // 渲染完之前又重新填过了
    if (!body.isConnected || !body.contains(box) || !part.slots) return;
    const all = [...box.querySelectorAll<HTMLElement>(`[class*="mm-slot-${id}-"]`)];
    if (all.length !== part.slots.length) {
      // 占位没有全部画出来（比如表格其实在一段 HTML 里）：照旧整段交给 Obsidian，不能让表格不见
      box.replaceChildren();
      void this.opts.host!.renderNote!(box, part.raw ?? "");
      return;
    }
    all.forEach((slot, i) => {
      // 紧跟在文字后面的占位，前后各带着一个换行，表格自己就占一行
      for (const side of ["previousSibling", "nextSibling"] as const) {
        for (let x = slot[side]; x && ((x.nodeType === Node.TEXT_NODE && !x.textContent?.trim()) || x.nodeName === "BR"); x = slot[side]) {
          x.remove();
          if (x.nodeName === "BR") break;
        }
      }
      const wrap = createDiv({ cls: "mm-node-table mm-note-table" });
      const p = slot.parentElement;
      if (p?.nodeName === "P") {
        // 表格不放在段落里：放到这一段后面，表格后面还有字就另起一段；段落空了就去掉，不留间距
        const rest = createEl("p");
        while (slot.nextSibling) rest.append(slot.nextSibling);
        slot.remove();
        p.after(wrap);
        if (rest.childNodes.length) wrap.after(rest);
        if (!p.childNodes.length) p.remove();
      } else slot.replaceWith(wrap);
      this.mountNoteTable(wrap, part.slots![i].table, extractFor?.(part.slots![i].index));
    });
  }

  /** 备注里的一张表（只读） */
  private mountNoteTable(wrap: HTMLElement, table: Table, onExtract?: () => void): void {
    const host = this.opts.host;
    // 格子里的链接由表格自己打开，全屏按钮由表格自己处理，不再冒到备注上触发双击编辑、选中或关闭弹窗
    wrap.addEventListener("click", (ev) => {
      if ((ev.target as HTMLElement).closest("a, .ggt-fs-btn")) ev.stopPropagation();
    });
    wrap.addEventListener("dblclick", (ev) => {
      if ((ev.target as HTMLElement).closest(".ggt-fs-btn")) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    });
    const ed = new TableEditor(wrap, table, {
      readonly: true,
      onChange: () => {},
      renderMarkdown: (cell, md) => host?.renderNote?.(cell, md),
      setIcon: host?.setIcon,
      openLink: host?.openLink ? (href, ev) => this.openHostLink(href, true, ev) : undefined,
      hoverLink: host?.hoverLink,
      notice: host?.notice,
      docTitle: host?.fileBasename,
      fullscreen: (twin) => {
        host?.styleNoteTable?.(twin.root);
        const release = host?.attachTable?.(twin);
        const doc = this.el.ownerDocument;
        return () => {
          release?.();
          queueMicrotask(() => {
            if (
              this.el.isConnected &&
              this.el.classList.contains("gg-mm-root") &&
              !this.isPopoverEditing() &&
              (!doc.activeElement || doc.activeElement === doc.body)
            ) {
              this.el.focus({ preventScroll: true });
            }
          });
        };
      },
    });
    host?.styleNoteTable?.(ed.root);
    if (onExtract) {
      const btn = ed.root.createEl("button", { cls: "mm-note-table-extract", attr: { type: "button", tabindex: "-1" } });
      btn.append(icon("extractTable"));
      this.tip(btn, t("canvas.extractNoteTable"));
      btn.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      btn.addEventListener("mousedown", (ev) => ev.stopPropagation());
      btn.addEventListener("dblclick", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        onExtract();
      });
    }
    const releaseKeys = host?.attachTable?.(ed);
    this.noteTableEds.add({ el: wrap, ed, releaseKeys });
  }

  /** 备注窗口该开多大：这条备注自己拖过的尺寸，没有就用设置里的「查看备注窗口的默认大小」；都没有是 undefined（按内容 / 编辑框自己的默认） */
  private savedPopoverSize(node: MindNode): PopoverSize | undefined {
    // 太小的值是坏数据（比如拖到一半弹窗被关掉量成 0），当没记过
    const ok = (s: PopoverSize | undefined): s is PopoverSize => !!s && s.w >= 160 && s.h >= 48;
    const c = this.cardState.get(node.id);
    const own = c?.pw && c.ph ? { w: c.pw, h: c.ph } : undefined;
    if (ok(own)) return own;
    const def = this.opts.notePopoverSize?.get();
    return ok(def) ? def : undefined;
  }

  /**
   * 查看备注的弹窗右下角可以拖动改大小（CSS resize）。拖出来的尺寸记在这条备注上（和展开卡片的大小一样按文件存），
   * 下次打开这条备注直接用；没单独拖过的用全局记的尺寸（以前的版本拖过就有），再没有就按内容。
   * 双击右下角：去掉这条备注自己的尺寸，回到全局尺寸或按内容（群友 zhiqiang）。
   * 默认的最大宽高是为了不撑满画布，拖动时放开到画布大小
   */
  private applyPopoverSize(pop: HTMLElement, node: MindNode, nodeEl: HTMLElement): void {
    const host = this.el.getBoundingClientRect();
    // 画布还没量出尺寸（刚打开、被折叠）时不按它收窄，免得记住的尺寸被压成最小
    const zoom = this.zoomOf(pop);
    const room = (v: number, fallback: number) => (v > 50 ? (v - 16) / zoom : fallback);
    const lift = () => pop.setCssStyles({ maxWidth: `${room(host.width, 4000)}px`, maxHeight: `${room(host.height, 4000)}px` });
    const size = () => {
      const saved = this.savedPopoverSize(node);
      if (saved) {
        lift();
        pop.setCssStyles({ width: `${Math.min(saved.w, room(host.width, saved.w))}px`, height: `${Math.min(saved.h, room(host.height, saved.h))}px` });
      } else pop.setCssStyles({ width: "", height: "", maxWidth: "", maxHeight: "" });
    };
    size();
    const corner = (ev: MouseEvent) => {
      const r = pop.getBoundingClientRect();
      // 只认右下角的拖动柄那一小块
      return ev.clientX >= r.right - 18 * zoom && ev.clientY >= r.bottom - 18 * zoom;
    };
    pop.addEventListener("dblclick", (ev) => {
      if (!corner(ev)) return;
      ev.preventDefault();
      ev.stopPropagation();
      const c = this.cardState.get(node.id);
      if (c?.pw && c.ph) this.updateCard(node, { pw: undefined, ph: undefined });
      size();
      this.placePopover(pop, nodeEl);
    });
    pop.addEventListener("pointerdown", (ev) => {
      if (!corner(ev)) return;
      // 先把当前尺寸钉成显式宽高再放开上限，否则内容宽的弹窗（大图）一按就自己撑大；为状态栏临时压矮的也放开
      pop.classList.remove("is-capped");
      const w0 = pop.offsetWidth;
      const h0 = pop.offsetHeight;
      pop.setCssStyles({ width: `${w0}px`, height: `${h0}px` });
      lift();
      const doc = this.el.ownerDocument;
      const up = () => {
        doc.removeEventListener("pointerup", up, true);
        // 松手前弹窗可能已经被关掉了（量出来是 0），那次不算
        if (!pop.isConnected || pop.offsetWidth < 160 || pop.offsetHeight < 48) return;
        if (pop.offsetWidth !== w0 || pop.offsetHeight !== h0) this.updateCard(node, { pw: pop.offsetWidth, ph: pop.offsetHeight });
      };
      doc.addEventListener("pointerup", up, true);
    });
  }

  private placePopover(pop: HTMLElement, nodeEl: HTMLElement): void {
    const r = nodeEl.getBoundingClientRect();
    const host = this.el.getBoundingClientRect();
    // 这条备注的弹窗拖开过：按记下的相对位置摆（还在节点同一侧、隔着同样的距离），再收进画布
    const anchor = pop.dataset.id ? this.cardState.get(pop.dataset.id)?.at : undefined;
    // 屏幕上的大小：整体放大过的要乘上倍数
    const zoom = this.zoomOf(pop);
    const pw = pop.offsetWidth * zoom;
    const want = anchor ? placeByAnchor(anchor, this.hostRect(r), pw, pop.offsetHeight * zoom) : null;
    const left = Math.max(8, Math.min(want ? want.left : r.left - host.left, host.width - pw - 8));
    // 右下角的状态栏浮在画布上：弹窗落在它那一段时底边要让开，不然右下角拖动改大小、双击恢复的那块被它盖住点不到
    const bottom = host.height - 8 - this.bottomCover(host.left + left, host.left + left + pw);
    pop.style.removeProperty("--mm-pop-cap");
    pop.classList.remove("is-capped");
    const ph = pop.offsetHeight * zoom;
    let top = want ? Math.max(8, want.top) : r.bottom - host.top + 8;
    if (!want && top + ph > bottom) top = Math.max(8, r.top - host.top - ph - 8);
    // 上下都放不下：尽量往上挪；还是比可用的高度高，这次显示先压矮（不改记下的尺寸），右下角始终露在外面
    if (top + ph > bottom) {
      top = Math.max(8, bottom - ph);
      if (top + ph > bottom && bottom - top > 48) {
        pop.style.setProperty("--mm-pop-cap", `${Math.floor((bottom - top) / zoom)}px`);
        pop.classList.add("is-capped");
      }
    }
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    if (pop === this.popover) this.drawPopoverLink();
  }

  private closePopover(): void {
    this.noteHover.onPopoverClosed();
    this.clearPopoverPointerUp();
    if (!this.popover) return;
    const pop = this.popover;
    const save = this.popoverSave;
    this.popoverObs?.disconnect();
    this.popoverObs = null;
    this.popoverFit?.dispose();
    this.popoverFit = null;
    this.popoverLink?.remove();
    this.popoverLink = null;
    this.popover = null;
    this.popoverMode = null;
    this.popoverSave = null;
    this.popoverApply = null;
    pop.remove();
    this.pruneNoteTables(pop);
    save?.();
  }
}

/** 连线（父子两个框之间）碰不碰得到矩形：按两个框合起来的外接框算 */
function edgeInRect(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, r: VRect): boolean {
  const x1 = Math.min(a.x, b.x);
  const y1 = Math.min(a.y, b.y);
  const x2 = Math.max(a.x + a.w, b.x + b.w);
  const y2 = Math.max(a.y + a.h, b.y + b.h);
  return x1 < r.x + r.w && x2 > r.x && y1 < r.y + r.h && y2 > r.y;
}

/** 折叠着的节点：展开时它和子节点之间会空多宽（和排版里同一套间距）；没折叠或没有子节点时返回 null */
export function foldedGap(n: MindNode, isBase: boolean, toggle: string, g: Pick<LayoutOptions, "gapRoot" | "gapLevel">): number | null {
  if (!n.folded || !n.children.length) return null;
  if (toggle === "down" || toggle === "up") return isBase ? Math.round(g.gapRoot * 0.6) : g.gapLevel + 8;
  return isBase ? g.gapRoot : g.gapLevel;
}

/**
 * 节点和朝折叠按钮那一边最近的子节点之间的空当（排版坐标）。空当够宽（默认距离放得下最大的按钮）或没有展开的子节点时返回 null
 */
export function toggleSpace(p: Placed, toggle: string, layout: LayoutResult, folded: number | null = null): number | null {
  let gap = folded ?? Infinity;
  for (const c of p.node.children) {
    const q = layout.placed.get(c.id);
    if (!q || layout.floating?.has(c)) continue;
    if (toggle === "right" && (q.side === "up" || q.side === "down" || q.side === "left")) continue;
    if (toggle === "left" && (q.side === "up" || q.side === "down" || q.side === "right")) continue;
    if (toggle === "up" && q.side !== "up" && q.side !== "tree-up") continue;
    if (toggle === "down" && q.side !== "down" && q.side !== "tree") continue;
    const d =
      toggle === "left" ? p.x - (q.x + q.w) : toggle === "down" ? q.y - (p.y + p.h + (p.card ?? 0)) : toggle === "up" ? p.y - (q.y + q.h) : q.x - (p.x + p.w);
    if (d >= 0) gap = Math.min(gap, d);
  }
  return Number.isFinite(gap) && gap < 48 ? Math.round(gap) : null;
}

/** 节点是否设置了有效的自定义边框（非隐藏、非 bs=none）。 */
export function hasCustomBorder(node: MindNode): boolean {
  return !node.hidden && node.borderStyle !== "none" && !!(node.borderColor || node.borderWidth || node.borderStyle);
}

/**
 * 节点外描边（CSS outline-offset: 0）向外伸出的像素数，供连线端点避让。
 * 树状表格格子（p.cell）使用内描边 -1px、框图大框（p.panel.frame）走 rect，均返回 0；
 * 展开备注拼合卡片（p.card）与框图叶卡片虽然带 .is-cell，但同样是外描边，正常外推。
 */
export function nodeBorderOutset(p: Placed, hasPdfBorder = false): number {
  if (p.node.hidden || p.cell || p.panel?.frame) return 0;
  if (hasCustomBorder(p.node)) return p.node.borderWidth ?? DEFAULT_BORDER_WIDTH;
  if (hasPdfBorder && p.node.borderStyle !== "none") return 2;
  return 0;
}

/** 沿单轴把 [a, b] 两端各向内收 o1/o2；间距不足时按比例缩放，保证绝不反转。 */
export function clampEdgeSpan(a: number, b: number, o1: number, o2: number): [number, number] {
  const span = b - a;
  const dist = Math.abs(span);
  const a1 = Math.max(0, o1);
  const a2 = Math.max(0, o2);
  if (dist === 0 || (a1 === 0 && a2 === 0)) return [a, b];
  const dir = span > 0 ? 1 : -1;
  const scale = a1 + a2 > dist ? dist / (a1 + a2) : 1;
  return [a + dir * a1 * scale, b - dir * a2 * scale];
}

function bottomOutset(p: Placed, outset: number): number {
  if (!p.stem) return outset;
  return p.card !== undefined && Math.abs(p.stem - p.card) < 1 ? outset : 0;
}

/** 按连线方向将父子两端起终点外推至外描边外沿，并做防反转与 entry 钳位。 */
export function applyEdgeOutset(
  g: EdgeGeometry,
  parentOutset: number,
  childOutset: number,
  parentBottom = false,
  childBottom = false,
): EdgeGeometry {
  const { parent, child } = g;
  switch (child.side) {
    case "right":
    case "left": {
      const op = parentBottom ? 0 : parentOutset;
      const oc = childBottom ? 0 : childOutset;
      let [x1, x2] = clampEdgeSpan(g.x1, g.x2, op, oc);
      if (child.entry !== undefined && oc > 0) {
        x2 = child.side === "right" ? Math.max(child.entry, x2) : Math.min(child.entry, x2);
      }
      return { ...g, x1, x2 };
    }
    case "down": {
      const op = bottomOutset(parent, parentOutset);
      let [y1, y2] = clampEdgeSpan(g.y1, g.y2, op, childOutset);
      if (child.entry !== undefined && childOutset > 0) y2 = Math.max(child.entry, y2);
      return { ...g, y1, y2 };
    }
    case "up": {
      const oc = bottomOutset(child, childOutset);
      let [y1, y2] = clampEdgeSpan(g.y1, g.y2, parentOutset, oc);
      if (child.entry !== undefined && oc > 0) y2 = Math.min(child.entry, y2);
      return { ...g, y1, y2 };
    }
    case "tree": {
      const op = bottomOutset(parent, parentOutset);
      const oc = childBottom ? 0 : childOutset;
      const y1 = Math.min(g.y2, g.y1 + op);
      const x2 = Math.max(g.x1, g.x2 - oc);
      return { ...g, y1, x2 };
    }
    case "tree-up": {
      const oc = childBottom ? 0 : childOutset;
      const y1 = Math.max(g.y2, g.y1 - parentOutset);
      const x2 = Math.max(g.x1, g.x2 - oc);
      return { ...g, y1, x2 };
    }
    case "rib": {
      const oc = childBottom ? 0 : childOutset;
      const [, x2] = clampEdgeSpan(g.x1, g.x2, 0, oc);
      return { ...g, x2 };
    }
  }
}

/** 外推时间轴主轴段或鱼骨图斜骨末端。 */
export function applySpineSegOutset(
  seg: Segment,
  plain: boolean,
  prev: Placed | undefined,
  child: Placed | undefined,
  prevOutset: number,
  childOutset: number,
): Segment {
  if (plain) {
    if (!child || childOutset <= 0) return seg;
    const dy = seg.y2 - seg.y1;
    if (dy === 0) return seg;
    const hitsUp = child.side === "up" && Math.abs(seg.y2 - (child.y + child.h + (child.card ?? 0))) < 1;
    const hitsDown = child.side === "down" && Math.abs(seg.y2 - child.y) < 1;
    if (!hitsUp && !hitsDown) return seg;
    const absDy = Math.abs(dy);
    const trim = Math.min(childOutset, absDy);
    const t = (absDy - trim) / absDy;
    return { x1: seg.x1, y1: seg.y1, x2: seg.x1 + (seg.x2 - seg.x1) * t, y2: seg.y1 + dy * t };
  }
  if (seg.y1 === seg.y2) {
    const [x1, x2] = clampEdgeSpan(seg.x1, seg.x2, prevOutset, childOutset);
    return { x1, y1: seg.y1, x2, y2: seg.y2 };
  }
  const startPad = prevOutset > 0 ? (prev?.card ?? 0) + prevOutset : 0;
  const [y1, y2] = clampEdgeSpan(seg.y1, seg.y2, startPad, childOutset);
  return { x1: seg.x1, y1, x2: seg.x2, y2 };
}

/** 外推时间轴末尾箭头起点或鱼骨图主骨箭头终点（叠加圆角尖端半线宽）。 */
export function applySpineEndOutset(
  end: Segment,
  plain: boolean,
  node: Placed | undefined,
  outset: number,
  arrowTipPad = 0,
): Segment {
  if (plain) {
    if (outset <= 0) return end;
    const [x1, x2] = clampEdgeSpan(end.x1, end.x2, 0, outset + Math.max(0, arrowTipPad));
    return { x1, y1: end.y1, x2, y2: end.y2 };
  }
  if (end.y1 === end.y2) {
    const [x1, x2] = clampEdgeSpan(end.x1, end.x2, outset, 0);
    return { x1, y1: end.y1, x2, y2: end.y2 };
  }
  const startPad = outset > 0 ? (node?.card ?? 0) + outset : 0;
  const [y1, y2] = clampEdgeSpan(end.y1, end.y2, startPad, 0);
  return { x1: end.x1, y1, x2: end.x2, y2 };
}
