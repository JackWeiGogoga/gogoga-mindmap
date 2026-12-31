/**
 * 表格编辑器：给一个元素就挂出一张能编辑的表。不依赖 Obsidian，实时预览、阅读视图、脑图节点都用它，
 * 和宿主之间只通过 EditorHost 打交道（渲染格子里的 Markdown、把改好的表交回去、撤销……）。
 *
 * 交互（参考飞书、Notion）：
 * - 单击格子选中；直接打字替换内容，双击或 Enter 在原内容上改；手机上点一下就进入编辑
 * - 编辑中 Enter 完成并往下走一格，Shift+Enter 换行，Tab / Shift+Tab 左右走，Esc 取消
 * - 选中时方向键移动，Delete / Backspace 清空，⌘Z 交给宿主撤销
 * - 鼠标停在格子上，行左边、列上边出现手柄，点开是行 / 列菜单；表格右边、下边的加号加列加行
 * - 拖表头右边缘改列宽，双击恢复自动
 *
 * 选中时焦点在一个看不见的输入框里（放在选中的格子上），打字和输入法组字都先落到它身上，
 * 第一下输入就把它变成这一格的编辑框，组字不会被打断。
 */

import { type ColorMemory } from "../core/color-palette";
import { createFormatBar } from "../core/format-bar";
import { type Align, type Calc, CALCS, CELL_COLORS, type CellColor, colName, type ColType, CURRENCIES, FONT_SIZES, fontSizeOk, finishCellText, isDelimiterRow, parseTable, type Rect, ROW_MIN_H, serializeTable, trimCell, type Table, TABLE_DENSITIES, TABLE_STYLES, type TableDensity, type TableStyle, type VAlign } from "../core/table";
import { firstMovable, headRows, setFolded, setColLock, setFit, canSetHead, crossesHead, MAX_HEAD_ROWS, alignAll, autoWidthAll, bgOf, cellAlignOf, setCellAlign, hasTotal, normalize, setCalc, setOptionColor, fgOf, setFg, fontSizeOf, setFontSize, setTableFontSize, setWide, setWidths, canSortRows, CHECK_RE, duplicateCol, duplicateRow, insertCols, insertRows, sortRows, toggleCheck, toggleTask, editCell, mergedText, shownText, clearAllBg, clearCells, fillRange, setTableLook, type FillDir, isCovered, effectiveFrozenCols, frozenCols, PIN_DEFAULTS, setFreeze, rowHeightOf, setRowHeight, truncOf, setTrunc, rangeStats, type RangeStats, canDeleteRows, colCount, deleteCol, deleteRow, deleteRows, insertCol, insertRow, mergeAt, mergeCells, merges, moveCol, moveRow, moveRows, rowMoveCrossesMerge, pasteGrid, rowCount, setAlign, setBg, setCell, setWidth, subTable, unmergeAt, widthOf, setVAlign, vAlignAll, vAlignOf } from "../core/ops";
import { filterRows, safeWhileFiltered } from "../core/rowfilter";
import { CARD_MAX_W, CARD_MIN_W, CARD_WIDTHS, autoCover, cardLabels, cardLayout, cardWidth, hasImage, isCardView, setCardCover, setCardField, setCardView, setCardWidth } from "../core/cards";
import { hiddenCols, setHidden, visibleCols, withoutHiddenCols, COL_KINDS, type ColKind, colKindOf, colTypeOf, setColKind, setColType } from "../core/ops";
import { addOption, applyPreset, cleanOptionName, moveOption, optionEntries, optionUsage, type OptionPreset, presetFor, presetFromColumn, presetMatches, recolorOption, removeOption, renameOption } from "../core/options";
import { type MergedEdit, mergeEdit, relocate } from "../core/merge-edit";
import { isoDate, hasOuterMark, parseLooseDate, readDate, readProgress, splitTags, toggleOuterMark, writeDate, type Ymd } from "../core/coltype";
import { checkFormula, columnNames, formulaError, formulaOf, fxCellNote, fxPlacesOf, isCalcCell, isFxCell, setFormula, totalsAllSum } from "../core/ops";
import { formatFx, type FxEmpty, type FxError, nameOk, prettyOps } from "../core/formula";
import { openImageViewer } from "../core/image-viewer";
import { CELL_IMG_MIN, cellEmbeds, setEmbedWidth, widestEmbed } from "../core/cell-image";
import { type HeadingCandidate, linkInput, rankHeadings } from "../core/link-rank";
import { fromTSV, sourceAttr, tableToCSV, toHTML, toTSV } from "../core/clipboard";
import { type InlineFormat } from "../core/format";
export type { InlineFormat };
import { applyFormat } from "../core/format-apply";
import { pastedLink } from "../core/paste-link";
import { type CellInput, CodeMirrorInput, type Edge, TextareaInput } from "./cell-input";
import { mountFullscreenLayer } from "./fullscreen-layer";
import { hbarBottom } from "./hbar-position";
import {
  canUseScrollDriven,
  FLOATING_NAV_GAP,
  floatingHeaderBottom,
  isScrollDrivenBroken,
  parseTranslateY,
  pickOuterScroller,
  type RectBox,
  type ScrollCandidate,
  shouldRebindOuter,
  stickyTopInset,
} from "./sticky";
import {
  classifyCellPointerDown,
  shouldShowTouchEditCell,
  shouldSuppressPostLongPress,
  shouldSuppressTouchContextMenu,
  TOUCH_LINK_SELECTOR,
} from "./touch-link";
import {
  handleInternalLinkAuxClick,
  handleInternalLinkClick,
  internalLinkHref,
  shouldSkipClickEdit,
} from "./internal-link";
import { isSealed } from "../core/secret";
import type { SecretBox } from "../core/secret-box";

/** 列类型菜单的图标 */
const KIND_ICONS: Record<ColKind, string> = { text: "type", status: "tag", multi: "tags", date: "calendar", num: "hash", bar: "percent", enc: "lock" };

/** 编辑时按方向键：到了格子边上往哪个格子走 */
const ARROW_EDGE: Record<string, { edge: Edge; dr: number; dc: number } | undefined> = {
  ArrowUp: { edge: "up", dr: -1, dc: 0 },
  ArrowDown: { edge: "down", dr: 1, dc: 0 },
  ArrowLeft: { edge: "left", dr: 0, dc: -1 },
  ArrowRight: { edge: "right", dr: 0, dc: 1 },
};

/**
 * 屏幕坐标 v 落在第几行（列）上。lines 按下标排；从右到左的表格（#23）列是从右往左排的，rev 为真时 x 越小下标越大。
 * 超出最后一行 / 列：extend 时按它的大小往外推出虚拟下标（填充用），否则停在最后一个
 */
function lineIndexAt(v: number, lines: { a: number; b: number }[], rev: boolean, extend = false): number {
  const n = lines.length;
  if (!n) return 0;
  const w = rev ? -v : v;
  const L = rev ? lines.map((l) => ({ a: -l.b, b: -l.a })) : lines;
  for (let i = 0; i < n; i++) if (w < L[i].b) return i;
  if (!extend) return n - 1;
  const last = L[n - 1];
  // 往外推的一格按最后一个有宽度的（末尾几列隐藏时缩成了线）
  const sized = [...L].reverse().find((l) => l.b - l.a > 0) ?? last;
  return n - 1 + Math.ceil((w - last.b) / Math.max(20, sized.b - sized.a));
}
import { t } from "./i18n";
import { closeMenus } from "./close-menus";
import { createTouchMenuGuard, handleAvoidBox } from "./touch-menu-guard";

export interface MenuItem {
  title?: string;
  icon?: string;
  /** 色块（底色菜单用） */
  swatch?: CellColor | "none";
  /** 色块是文字颜色（画成一个带颜色的「A」） */
  textSwatch?: boolean;
  /** 只画图标、和相邻的 inline 项排成一排（对齐这类），名字在悬停提示里；菜单短一些，矮窗口里不用滚 */
  inline?: boolean;
  /** 排在图标那一行，按钮上也写出名字 */
  inlineText?: boolean;
  /** 图标行里的互斥选项，向辅助技术报告选中状态 */
  radio?: boolean;
  checked?: boolean;
  disabled?: boolean;
  /** 灰掉的原因：悬停显示，点一下弹提示（不说原因的灰色项会被当成功能坏了、要付费，B 站 LinJG2023） */
  why?: string;
  danger?: boolean;
  run?: () => void;
  separator?: boolean;
  /** 现成的图标元素（别的插件加进来的项，只有画好的图标，没有图标名） */
  iconNode?: Node;
  /** 文字大小档位（倍数）：画成一个这么大的「A」，和相邻的排成一排 */
  sizeChip?: number;
  /** 这一排开头的名字（文字大小那排：名字和「A」放一行，菜单矮一些） */
  rowLabel?: string;
  /** 和文字大小一样排成一排的小按钮，上面写这几个字（表头行数的 0～5） */
  chipText?: string;
  /** 和同一排前面的小按钮隔开一点（表头行数后面接着表标题、表注） */
  chipGap?: boolean;
  /** 小按钮右上角加一个小圆点（样式那排：设置里选的那个，点它就回到跟着设置走） */
  chipDot?: boolean;
  /** 快捷键，灰字写在右边（⌘K）；触屏上不显示 */
  hint?: string;
  /** 右边带一个数字框（插入几行、几列）：改了数字，文字跟着变，点这一项或按回车就按这个数来 */
  count?: MenuCount;
}

interface MenuCount {
  value: number;
  max: number;
  title: (n: number) => string;
  run: (n: number) => void;
}

/** 一次最多插入多少行、多少列（数字框里再大就按这个数） */
const INSERT_ROWS_MAX = 200;
const INSERT_COLS_MAX = 50;

type SuggestKind = "link" | "tag" | "option";

export interface EditorHost {
  /** 把格子里的 Markdown 渲染进 el；不给就按纯文本显示。异步渲染的返回 Promise，画好以后还要处理（见 wrapCheckedLine） */
  renderMarkdown?(el: HTMLElement, markdown: string): void | Promise<void>;
  /** 表改了：宿主负责写回文件。previous 是改之前显示的那张（宿主按它在文件里找到这张表） */
  onChange(table: Table, previous: Table): void;
  /**
   * 编辑器拆掉时还有没保存的一格（来不及走 onChange，这时不能同步改文档）：宿主找个时候按 previous 找到这张表写回。
   * 返回 false 是没写成，编辑器会把文字交还给用户。不给就和以前一样不管（宿主自己在拆之前调 flush）
   */
  onAbandon?(table: Table, previous: Table): boolean | Promise<boolean>;
  /** 在图标元素里放图标（Obsidian 的 setIcon）；不给就用文字符号 */
  setIcon?(el: HTMLElement, name: string): void;
  undo?(): void;
  redo?(): void;
  /** 选中第一行再往上、最后一行再往下、Esc：宿主把光标挪出表格 */
  onLeave?(where: "above" | "below" | "escape"): void;
  /** 编辑格子时输入 [[ 补全笔记链接：返回要插进去的链接文字（最多十几个） */
  suggestLinks?(query: string): string[];
  /** 编辑格子时输入 [[笔记# 补全标题：返回这篇笔记的标题，path 是空串就是当前笔记 */
  suggestHeadings?(path: string): HeadingCandidate[];
  /** 编辑格子时输入 # 补全标签：返回不带 # 的标签 */
  suggestTags?(query: string): string[];
  /** 删掉整张表（连同下面的注释）：给了才在表格菜单里出现「删除表格」 */
  onDeleteTable?(): void;
  /** 整张表往里缩（挂到上面最近的列表项下）/ 移出列表：给了才在表格菜单里出现；canIndentTable 决定是不是灰的 */
  indentTable?(dir: 1 | -1): void;
  canIndentTable?(dir: 1 | -1): boolean;
  /** 表标题、表注（见 core/caption.ts）：现在有没有；给了 captions 才在表格菜单里出现。null 是这张表不能加（列表、引用里的） */
  captions?(): { title: boolean; note: boolean } | null;
  setCaption?(kind: "title" | "note", on: boolean, text: string): void;
  /** 弹一条提示（复制好了之类）；不给就不提示 */
  notice?(message: string): void;
  /** 导出整张表为 CSV（带 UTF-8 BOM 的 RFC 4180 文本）：给了才在表格菜单里出现「导出为 CSV」；不给（如脑图未接入）就不显示 */
  exportCsv?(csv: string): void | Promise<void>;
  /** 点格子里的双链：打开那篇笔记（ev 带着修饰键，⌘/Ctrl 点在新标签打开）；不给就不管 */
  openLink?(href: string, ev: MouseEvent): void;
  /** 点格子里的脚注上标（data-fn 编号，data-fn-id 引用的 id，行内脚注没有）：跳到脚注；不给就不管 */
  openFootnote?(n: number, id: string | null, ev: MouseEvent): void;
  /** 鼠标悬停在格子里的双链上：页面预览 */
  hoverLink?(ev: MouseEvent, href: string, el: HTMLElement): void;
  /** 鼠标移到格子里的脚注上（el，ev 是这次鼠标事件）/ 移开（null）：弹出 / 收起脚注内容 */
  hoverFootnote?(el: HTMLElement | null, ev?: MouseEvent): void;
  /** 右键格子里的双链：宿主弹出原生的链接菜单（新标签页打开、重命名、移动……）；不给就照常弹格子菜单 */
  linkMenu?(ev: MouseEvent, href: string): void;
  /**
   * 右键格子里的图片：宿主弹出图片菜单。link 是 ![[…]] 里的文件名（Markdown 图片语法时为 null）；
   * remove 把这张图的嵌入从格子里去掉（删掉文件后调用；只读时为 null）
   */
  imageMenu?(ev: MouseEvent, img: HTMLImageElement, link: string | null, remove: (() => void) | null): void;
  /** 收起右键双链、图片弹出的菜单（点格子时会拦下按下的默认动作，宿主的菜单收不到「点了别处」，#9） */
  dismissMenus?(): void;
  /** 右键格子时，别的插件往这次右键里加的菜单项（比如 adjustable-media 的「包成布局块」）：交给表格自己的菜单显示，不另弹一个 */
  eventMenuItems?(ev: MouseEvent, take: (items: MenuItem[]) => void): void;
  /** 往格子里粘贴图片：存成附件，返回要插进格子的 Markdown（![[…]]）；不给就不接图片 */
  saveImage?(file: File): Promise<string | null>;
  /** 剪贴板表格里电脑上的图（file:///…）换成能读的地址；没有就不读这种图（#36） */
  localUrl?(fileUrl: string): string | null;
  /** 选中或开始编辑时通知宿主（实时预览里用来防止编辑器抢走光标） */
  onFocus?(): void;
  /** 格子的编辑框用 CodeMirror：加粗、颜色、荧光笔直接显示效果，标签藏起来（建编辑器时问一次） */
  richEdit?(): boolean;
  /** 编辑格子时选中文字浮出的格式栏用哪些颜色；返回 null（或不给）就不显示格式栏 */
  formatColors?(root: HTMLElement): { text: string[]; highlight: string[] } | null;
  /** 格式栏颜色下拉记住的颜色（上次用的、最近使用）；不给就只记在这次的格式栏里 */
  colorMemory?(): ColorMemory;
  /** 日期列写成 [[日记]] 时：按日记插件的日期格式写名字、读名字；不给就用 2026-11-17 */
  dailyNote?(): { name(v: Ymd): string; parse(name: string): Ymd | null } | null;
  /** 日期列手打的 1/5、2026年1月5日、今天 这些，提交时换成这一列的写法；不给当成开着 */
  smartDate?(): boolean;
  /** 加密列的主密码会话（所有表格共用一个）；不给就只显示 ••••••，不能解锁、不能改加密列 */
  secrets?(): SecretBox | null;
  /** 确认框（把加密列解密成明文之前问一下）；不给就不做要确认的事 */
  confirm?(message: string, ok: string): Promise<boolean>;
  /**
   * 全屏查看：给了才有表格右上角的放大按钮和菜单里的「全屏查看」（#26）。twin 是全屏层里另画的那一张，
   * 宿主给它套上样式、接管快捷键，返回关掉时的清理。全屏里改动照样交给这个宿主的 onChange 写回
   */
  fullscreen?(twin: TableEditor): () => void;
  /**
   * 状态列、多选列的选项预设（表格插件设置里的，#31）：把普通列设成状态列、多选列时按标题套用。
   * 不给或返回 null 就是没有预设功能（脑图里没开表格插件时）；每次用时现问，中途开关插件也跟得上
   */
  optionPresets?(): OptionPreset[] | null;
  /** 「编辑选项」面板里「存为预设」：把这一列的选项存进设置；不给就没有这个按钮 */
  saveOptionPreset?(preset: OptionPreset): void;
  /** 全屏弹窗标题栏上显示的名字（笔记名）；不给就只有关闭按钮 */
  docTitle?(): string;
  /** 认注释里的卡片视图（#33）；不给就一直画成表格（脑图节点里的表格） */
  cards?: boolean;
  /** 只影响显示。未提供时吸顶开启、默认冻结关闭。 */
  stickyHeader?: () => boolean;
  freezeFirstCol?: () => boolean;
  /**
   * 认注释里的撑满（fit:1）：按外层宽度放大缩小铺满。外层宽度不随表格变的地方才能给（正文、备注面板）；
   * 外层跟着表格宽窄走的（脑图节点里的表格）别给，不然越缩越窄。不给就按存的像素显示
   */
  fill?: boolean;
  readonly?: boolean;
}

type Pos = { r: number; c: number };

/** 加密列的数据格：[行, 列, 原文]（合并格只算左上角） */
function secretCellsOf(t: Table): [number, number, string][] {
  const out: [number, number, string][] = [];
  const end = rowCount(t) - (hasTotal(t) ? 1 : 0);
  t.meta.ty?.forEach((ty, c) => {
    if (ty?.t !== "enc" || c >= colCount(t)) return;
    for (let r = headRows(t); r < end; r++) {
      const m = mergeAt(t, r, c);
      if (m && (m.r1 !== r || m.c1 !== c)) continue;
      out.push([r, c, t.cells[r][c]]);
    }
  });
  return out;
}

/** 整格是加密的内容（任何列里：加密列，或单独加密的格子） */
function hasSecret(md: string): boolean {
  return md.includes("🔐") && !!md.trim() && isSealed(md);
}

/** 表里所有加密的格子的原文（解锁时拿来核对、解开） */
function sealedCellsOf(t: Table): string[] {
  const out = new Set<string>();
  for (const row of t.cells) for (const v of row) if (hasSecret(v)) out.add(v);
  return [...out];
}

/** next 的加密列里有 prev 的加密列里没有的明文（粘贴、填充进来的） */
export function freshPlain(prev: Table, next: Table): boolean {
  if (!next.meta.ty?.some((x) => x?.t === "enc")) return false;
  const had = new Set(secretCellsOf(prev).map((x) => x[2]));
  return secretCellsOf(next).some(([, , v]) => !!v.trim() && !isSealed(v) && !had.has(v));
}

/** 加密列里的明文全部加密（要先解锁） */
async function sealTable(t: Table, box: SecretBox): Promise<Table> {
  const todo = secretCellsOf(t).filter(([, , v]) => v.trim() && !isSealed(v));
  if (!todo.length) return t;
  const sealed = await Promise.all(todo.map(([, , v]) => box.seal(v)));
  let n = t;
  todo.forEach(([r, c], i) => (n = editCell(n, r, c, sealed[i])));
  return n;
}

/** 复制出去的明文过 30 秒从剪贴板清掉（剪贴板里已经换成别的就不动） */
function clearClipboardLater(win: Window, text: string): void {
  win.setTimeout(() => {
    void win.navigator.clipboard
      .readText()
      .then((now) => (now === text ? win.navigator.clipboard.writeText("") : undefined))
      .catch(() => undefined);
  }, 30000);
}

/** next 比 prev 多出来的字：改过的第一格 */
function changedText(prev: Table, next: Table): string {
  for (let r = 0; r < next.cells.length; r++) for (let c = 0; c < next.align.length; c++) if (next.cells[r][c] !== prev.cells[r]?.[c]) return next.cells[r][c];
  return "";
}

/** 内容、对齐、设置都一样（写回风格不算） */
export function sameTable(a: Table, b: Table): boolean {
  return JSON.stringify([a.cells, a.align, a.meta]) === JSON.stringify([b.cells, b.align, b.meta]);
}


/**
 * 不用走 Markdown 渲染的格子：只有文字、数字和不会触发任何写法的标点（没有链接、加粗、标签、公式、HTML、换行……），
 * 也不以列表、引用、标题的记号开头。拿不准的一律交给渲染，宁可慢不能显示错
 */
/** 垂直对齐菜单项的图标 */
const V_ICONS = { top: "align-vertical-justify-start", middle: "align-vertical-justify-center", bottom: "align-vertical-justify-end" } as const;
const CALC_ICONS: Record<Calc, string> = {
  sum: "sigma",
  avg: "divide",
  count: "hash",
  max: "arrow-up-from-line",
  min: "arrow-down-from-line",
};

/**
 * 格子里 Shift+Enter 空出来的行（#13）：交给 Markdown 渲染时连着的空行会折成一处段落分隔，格子里段落没有间距，空行就看不见了。
 * 开头、末尾的换行同样会被去掉。渲染前把空行换成一个不换行空格，让它真的占一行；
 * 最后一行的不换行空格会被 Obsidian 去掉，用零宽空格（只改显示，文件里还是原来的换行）。代码块里的不动
 */
export function keepBlankLines(md: string): string {
  if (!md.includes("\n")) return md;
  const lines = md.split("\n");
  const MARK = /^\s*(?:[-*+]|\d{1,9}[.)])(?:\s|$)|^\s*>/;
  let fence = false;
  // 空行前面是列表或引用：占位的文字会被当成上一项的续行，后面顶格的段落跟着缩进进去（在路上反馈）。
  // 这种空行先留一个真的空行把列表断开，再放占位
  let inList = false;
  return lines
    .map((l, i) => {
      if (/^\s*(```|~~~)/.test(l)) fence = !fence;
      if (fence) return l;
      if (l.trim()) {
        if (MARK.test(l)) inList = true;
        else if (i > 0 && !lines[i - 1].trim() && !/^\s/.test(l)) inList = false;
        return l;
      }
      const hold = i === lines.length - 1 ? "&#8203;" : "&nbsp;";
      if (!inList || (i > 0 && !lines[i - 1].trim())) return hold;
      const next = lines.slice(i + 1).find((x) => x.trim());
      return next === undefined || (!/^\s/.test(next) && !MARK.test(next)) ? `\n${hold}` : hold;
    })
    .join("\n");
}

/** 一整行只有：标题井号、列表符号、引用符号、编号、分隔线（--- *** ___，可带空格）、=== */
const LONE_LINE = /^(#{1,6}|[-*+]|>+|\d+[.)]|([-*_])(\s*\2){1,}|=+)$/;
const LONE_RE = /(^|\n)\s*(#{1,6}|[-*+]|>+|\d+[.)]|([-*_])(\s*\3){1,}|=+)\s*($|\n)/;

/**
 * 格子里一整行只有 # - * + > 1. --- 这类符号时，按 Markdown 会变成空标题、空列表项（只剩圆点）、空引用、分隔线，看起来字丢了
 * （B 站 你要相信光哑）。Obsidian 自己的表格格子只按行内渲染，这些符号原样显示：渲染前给它们加反斜杠，只改显示，不改文件
 */
export function literalMarkers(md: string): string {
  if (!LONE_RE.test(md)) return md;
  let fence = false;
  return md
    .split("\n")
    .map((l) => {
      const mark = /^\s*(```|~~~)/.test(l);
      if (mark) fence = !fence;
      if (mark || fence) return l;
      const m = /^(\s*)(\S.*?)\s*$/.exec(l);
      if (!m || !LONE_LINE.test(m[2])) return l;
      // 1. / 1) 转义后面的点或括号；别的转义第一个符号
      const num = /^(\d+)([.)])$/.exec(m[2]);
      return num ? `${m[1]}${num[1]}\\${num[2]}` : `${m[1]}\\${m[2]}`;
    })
    .join("\n");
}

/**
 * 格子里的换行（文件里是 <br>）渲染时都要分行，和官方表格一样。Obsidian 开着「严格换行」时，单个换行渲染出来不分行，
 * 几行会连在一起（B 站 银色优雅kxkx）。渲染前在行尾加两个空格，变成 Markdown 的强制换行：开没开这个设置都只分一行
 * （只改显示，不改文件）。代码块里的不动；行尾是单个反斜杠的本来就是强制换行，加了空格反而会把反斜杠显示出来
 */
export function hardBreaks(md: string): string {
  if (!md.includes("\n")) return md;
  const lines = md.split("\n");
  let fence = false;
  return lines
    .map((l, i) => {
      const mark = /^\s*(```|~~~)/.test(l);
      if (mark) fence = !fence;
      if (mark || fence || i === lines.length - 1 || !l.trim()) return l;
      const slashes = /\\*$/.exec(l)?.[0].length ?? 0;
      return slashes % 2 === 1 ? l : `${l.replace(/[ \t]+$/, "")}  `;
    })
    .join("\n");
}

/**
 * 格子里换行后在行首打的空格（群友 zhiqiang：备注里的表格，编辑时有、渲染出来没了）：交给 Markdown 渲染时，
 * 段落里一行开头的空格会被当成缩进去掉。渲染前换成不换行空格（前面垫一个零宽空格），看到的和编辑时一样（只改显示，不改文件）。
 * 列表、引用后面缩进的行（子项、续行）和代码块里的不动，那里的缩进是有意思的
 */
export function keepLeadSpaces(md: string): string {
  if (!md.includes("\n")) return md;
  const MARK = /^\s*(?:[-*+]|\d{1,9}[.)])(?:\s|$)|^\s*>/;
  let fence = false;
  let inList = false;
  return md
    .split("\n")
    .map((l, i, lines) => {
      if (/^\s*(```|~~~)/.test(l)) {
        fence = !fence;
        return l;
      }
      if (fence || !l.trim()) return l;
      if (MARK.test(l)) {
        inList = true;
        return l;
      }
      const lead = /^[ \t]+/.exec(l)?.[0];
      if (!lead) {
        // 空一行后顶格写的才离开列表（紧挨着的顶格行还是列表项的续行）
        if (i > 0 && !lines[i - 1].trim()) inList = false;
        return l;
      }
      if (inList) return l;
      // Obsidian 换行后会吞掉行首的一个空白（不换行空格的字符整串都吞），前面垫一个零宽空格就都留下了
      return "&#8203;" + "&nbsp;".repeat(lead.replace(/\t/g, "    ").length) + l.slice(lead.length);
    })
    .join("\n");
}

const LINE_BLOCKS = "ul, ol, li, p, pre, blockquote, table, div, hr, h1, h2, h3, h4, h5, h6";

/**
 * 打了勾的格子只划掉勾选框旁边那一行（群友反馈：整格都划掉了，连下面的列表也是）：渲染好以后把第一行单独包起来，
 * 删除线加在它上面。按 DOM 切，不拆原文：第一行的粗体、颜色连着下一行时，extractContents 会把它分成完整的两段。
 * below：勾选框后面就换行了。这时后面的列表、代码块画在勾选框下面，不算这一行；普通文字还是画在旁边，照样划
 */
export function wrapCheckedLine(box: HTMLElement, below: boolean): void {
  const doc = box.ownerDocument;
  const blank = (n: Node) => n.nodeType === 8 || (n.nodeType === 3 && !n.textContent?.trim());
  let block: HTMLElement = box;
  for (;;) {
    // 列表前面的小圆点、待办的勾选框不算文字
    const kids = [...block.childNodes];
    const i = kids.findIndex((n) => !blank(n) && !(n as HTMLElement).matches?.(".list-bullet, .list-collapse-indicator, input"));
    if (i < 0) return;
    const first = kids[i] as HTMLElement;
    if (first.matches?.(LINE_BLOCKS)) {
      if (block === box && below && first.tagName !== "P") return;
      // 往里找到真正放文字的那一块；代码块、表格这些整块算一行
      if (first.matches("pre, table, hr")) {
        first.classList.add("ggt-check-line");
        return;
      }
      block = first;
      continue;
    }
    const range = doc.createRange();
    range.setStartBefore(first);
    const stop = [...block.querySelectorAll(`br, ${LINE_BLOCKS}`)].find((e) => first === e || first.contains(e) || !!(first.compareDocumentPosition(e) & 4));
    if (stop) range.setEndBefore(stop);
    else range.setEndAfter(block.lastChild!);
    if (range.collapsed) return;
    const line = doc.createElement("span");
    line.className = "ggt-check-line";
    const before = first.previousSibling;
    line.append(range.extractContents());
    if (before) before.after(line);
    else block.prepend(line);
    return;
  }
}

/** 列宽按比例缩放时每列最窄多少（再窄就宁可横向滚动） */
const MIN_FIT_COL = 56;

const PLAIN_RE = /^[\p{L}\p{N}\p{Zs},.;:!?'"()%+\-/@，。、；：！？“”‘’（）《》【】…—·]*$/u;
export function isPlainText(md: string): boolean {
  if (!PLAIN_RE.test(md)) return false;
  // 列表（- 、+ 、1. 、1) ）开头；网址会被自动变成链接；%% 是注释
  if (/^\s*([-+]\s|\d+[.)](\s|$))/.test(md)) return false;
  if (/:\/\/|www\.|%%|^\s*-+\s*$/i.test(md)) return false;
  return true;
}

/** 最近一次选中格子的那张表：命令（命令面板、快捷键）作用在它上面 */
let lastActive: TableEditor | null = null;

function markActive(e: TableEditor): void {
  lastActive = e;
}
export function activeTableEditor(): TableEditor | null {
  return lastActive && lastActive.hasSelection() ? lastActive : null;
}

/** 最近一次选中过格子的表格（即使选区刚因鼠标点命令面板而被清掉）：供导出 CSV 在多表笔记里定位刚操作的那张表 */
export function recentTableEditor(container?: HTMLElement): TableEditor | null {
  if (!lastActive || !lastActive.canExportCsv() || !lastActive.root.getClientRects().length) return null;
  if (container && !container.contains(lastActive.root) && !lastActive.root.closest(".ggt-fs-layer")) return null;
  return lastActive;
}

export const TABLE_COMMANDS = [
  "insert-row-above",
  "insert-row-below",
  "insert-col-left",
  "insert-col-right",
  "duplicate-row",
  "duplicate-col",
  "delete-row",
  "delete-col",
  "sort-asc",
  "sort-desc",
  "merge-cells",
  "unmerge-cells",
  "clear-cells",
  "align-left",
  "align-center",
  "align-right",
  "select-row",
  "select-col",
  "toggle-checkbox",
  "search-rows",
  "export-csv",
] as const;
export type TableCommand = (typeof TABLE_COMMANDS)[number];

/** 搜索着时灰掉的菜单项（按图标认）：插入、复制、移动、删除行列，排序，合并、拆分 */
const FILTER_BLOCKED_ICONS = new Set(["arrow-up-to-line", "arrow-down-to-line", "arrow-left-to-line", "arrow-right-to-line", "copy-plus", "arrow-up", "arrow-down", "arrow-left", "arrow-right", "trash-2", "arrow-down-a-z", "arrow-up-z-a", "combine", "split"]);

/**
 * 浮出来的菜单挂在哪：电脑上挂 body；手机、平板上挂进 Obsidian 的 .app-container。
 * iPhone 上挂在 body 下的菜单看得见、点不到，手指点下去落到了后面的格子、正文上（iPhone 镜像实测，小红书反馈「删除行列只有最后一行一列才有用」）
 */
export function popupParent(doc: Document): HTMLElement {
  if (doc.body.classList.contains("is-mobile")) return doc.querySelector<HTMLElement>(".app-container") ?? doc.body;
  return doc.body;
}

/** 表头吸顶量出来的结果（measureStick 量，applyStick 改） */
type Stick =
  | { kind: "none" }
  | { kind: "native"; stuck: boolean; stickyTop: number }
  | { kind: "sd"; stuck: boolean; len: number; a: number; dpr: number }
  | { kind: "js"; stuck: boolean; shift: number };

const stickyTableHeadSupport = new WeakMap<Document, boolean>();

function supportsStickyTableHead(doc: Document): boolean {
  const cached = stickyTableHeadSupport.get(doc);
  if (cached !== undefined) return cached;
  const win = doc.defaultView;
  if (!win || !doc.body) return false;

  // 一些旧 WebView 认识 sticky，却会把 thead 的定位算成 static，导致表头的 ::before 背景盖住表身（#39）。
  const table = doc.createElement("table");
  table.className = "ggt-sticky-probe";
  const head = table.createTHead();
  head.insertRow().insertCell();
  doc.body.appendChild(table);
  try {
    // 插件刚启用时样式可能还没挂上，下一次测量再试。
    if (win.getComputedStyle(table).position !== "fixed") return false;
    const supported = win.getComputedStyle(head).position === "sticky";
    stickyTableHeadSupport.set(doc, supported);
    return supported;
  } finally {
    table.remove();
  }
}

export class TableEditor {
  readonly root: HTMLElement;
  private table: Table;
  private readonly scroller: HTMLElement;
  private readonly tableEl: HTMLTableElement;
  private input: CellInput;
  private readonly rowHandle: HTMLElement;
  /** 表格左上角的按钮：这张表的样式、行距、整表对齐…… */
  private readonly cornerBtn: HTMLElement;
  /** 表格右上角的全屏查看按钮（宿主不支持全屏、或自己就在全屏里时没有） */
  private readonly fsBtn: HTMLElement | null = null;
  /** 开着的全屏层：另画的那一张表，宿主改了表时一起更新 */
  private fs: { layer: HTMLElement; twin: TableEditor; cleanup: () => void } | null = null;
  /** 自己就是全屏层里的那一张 */
  private inFullscreen = false;
  /** 选了一片时框住整片的蓝框（放在滚动容器里，横向滚动时跟着表格走） */
  private readonly rangeBox: HTMLElement;
  /** 十字高亮：盖在表格上的四条淡色带（左、右、上、下，选中那格自己留空）。逐格加样式在大表格里很慢（每改一格整张表重排） */
  private readonly crossBands: HTMLElement[];
  /** 选区右下角的填充柄（往下 / 往右拖，按规律接着填） */
  private readonly fillHandle: HTMLElement;
  /** 拖填充柄时，要填的那一片的虚线框 */
  private readonly fillPreview: HTMLElement;
  /** 调列宽的线：鼠标靠近任意两列之间的竖线（哪一行都行）时出现，贯穿整张表 */
  private readonly resizeBar: HTMLElement;
  /** 调行高的线：鼠标靠近任意一行的下边线时出现，横贯整张表；拖动改行高、双击恢复自动 */
  private readonly rowResizeBar: HTMLElement;
  /** 格子里的图片右下角改大小的手柄；管着哪张图记在 imgAt */
  private readonly imgHandle: HTMLElement;
  private imgAt: { p: Pos; n: number; img: HTMLImageElement } | null = null;
  private imgDragging = false;
  private rowResize: { r: number; rows: number[]; startY: number; startH: number; k: number } | null = null;
  /** 选了一片格子时表格底下的统计条（求和、平均、计数……），表格很长时贴在可视区底边 */
  private readonly statsEl: HTMLElement;
  /** 表格按从右到左排（Obsidian 设置「从右到左」、笔记或段落 dir=rtl，#23）：横向的计算都翻过来 */
  private rtl = false;
  private readonly colHandle: HTMLElement;
  private sel: Pos | null = null;
  /** 多格选区的另一头（拖选、Shift）；null 是只选了一格 */
  private anchor: Pos | null = null;
  /** 选区是点行 / 列手柄选的整行 / 整列：不因为碰到合并格往外扩 */
  private lineSel = false;
  /** 整张表被当成一块选中（从表格下一行行首按 Backspace）：再按 Backspace / Delete 删掉整张表 */
  private deleteArmed = false;
  /** 折着的表在这张编辑器里临时展开了（阅读视图点「展开」、搜索跳到藏着的行），不改文件 */
  private localUnfold = false;
  private editing = false;
  /** 编辑时宿主送来的新表：等这一格改完再换上 */
  private pending: Table | null = null;
  /** 这次编辑途中交给宿主自动保存过的（draft）：那一格的内容 → 其中别处改的部分。之后送回来的表里有它，不算别处改的 */
  private drafts: Map<string, string | null> | null = null;
  private hover: Pos | null = null;
  /** 上一次滚动的时间：滚动中（和刚停下的一小会儿）不显示手柄，鼠标再动才出来（#2） */
  private scrolledAt = 0;
  /** 最近一次是用手指点的：触屏没有悬停，手柄跟着选中的格子显示 */
  private touched = false;
  /** 触屏行高把手上一次轻点的时间（数双击用） */
  private rowGripTap = 0;
  /** 触屏上的「多选格子」：点格子不进编辑，而是从起点选到这一格（相当于电脑上按住 Shift 点），长按选区出菜单 */
  /** 刚按坐标替菜单点过按钮：这次触摸剩下的事件（iPhone 上 touchstart 在 pointerdown 之后才来，那时菜单已经关了）别再落到后面的正文、格子上 */
  private swallowUntil = 0;
  /** 每个位置 → 显示它的格子元素（被合并盖住的位置指向左上角那格）。render 时建，大表格里不用每次 querySelector 全表 */
  private grid: HTMLElement[][] = [];
  /** 上一次加了选中样式、十字高亮的格子：下次只清这些，不扫全表 */
  private marked: HTMLElement[] = [];
  private crossed: HTMLElement[] = [];
  private popover: HTMLElement | null = null;
  /** 上次提示「计算列不能改」的时间（一直打字时别一直弹） */
  private fxNoticeAt = 0;
  /** 编辑时的补全列表（[[ 链接、# 标签） */
  private suggest: { kind: SuggestKind; start: number; items: string[]; index: number; el: HTMLElement; multi?: { before: string[]; after: string[] } } | null = null;
  /** 刚从补全列表里选中、填进编辑框的整段文字：文字没再变之前不重新弹列表（见 updateSuggest） */
  private suggestDone: string | null = null;
  /** 鼠标、手指正按在状态选项上（松开才选中）：这期间不重画列表，不然按着的那一项没了，这次点击就丢了 */
  private suggestPress = false;
  /** 日期列编辑时的日历：view 是正在看的月份，picked 是格子里现在的日期 */
  private cal: { el: HTMLElement; y: number; m: number; key: string } | null = null;
  /** 这次编辑里打过字（日期列「自动识别日期写法」只换打过字的格子） */
  private typed = false;
  /** 上次结束编辑时光标在哪一格的第几个字（text 是那时存下的格子文字，对不上就不用）：命令面板里「插入脚注」插在这里 */
  private lastCaret: { r: number; c: number; pos: number; text: string } | null = null;
  /** 上次弹菜单的位置（列类型的二级菜单在同一处打开） */
  private menuAt = { x: 0, y: 0 };
  /** 关掉浮层前要做的事（编辑选项面板：提交没提交的改名）；换浮层时清掉 */
  private popoverFlush: (() => void) | null = null;
  /** 正在拖的列宽。pair：撑满时和右边相邻的这一列互相让宽度（-1 是不成对），frozen 是按下时各列的宽度 */
  private resize: { c: number; startX: number; startW: number; col: HTMLElement; fitW: number; scale: number; pair: number; frozen: number[]; fill: boolean } | null = null;
  private destroyed = false;
  /** 横向滚动条占的高度（覆盖式滚动条是 0） */
  private scrollbarH = 0;
  /** 浮在可视区底边的横向滚动条（表格又宽又长、自己的滚动条在屏幕下面时才出来） */
  private hbar: HTMLElement | null = null;
  private hbarSync = false;
  /** 列宽按比例缩放时缩了多少（1 = 没缩）；拖列宽时按它换算回文件里的宽度 */
  private fitScale = 1;
  /** 上一次长按开菜单的时间（安卓随后还会来一次右键事件，忽略掉） */
  private longPressAt = -Infinity;
  /** 触屏手势是否在进行中、长按是否已生效，以及清理回调与松手后拦下 touchend / click 的短窗口 */
  private touchActive = false;
  private touchPressed = false;
  private touchCancel: (() => void) | null = null;
  private suppressTouchEndUntil = -Infinity;
  private suppressClickUntil = -Infinity;
  /** 表格里搜索（#24）：表格上面的搜索栏；关着是 null */
  private filterBar: { el: HTMLElement; input: HTMLInputElement; count: HTMLElement } | null = null;
  /** 卡片视图（#33）画在这里；表格视图时是空的 */
  private readonly cardsEl: HTMLElement;
  /** 只读时在这一张编辑器里临时切换的视图（不改文件）；null 是跟着注释 */
  private localView: "card" | "table" | null = null;
  /** 只读、注释里是卡片、这里临时看表格时，右上角切回卡片的按钮 */
  private readonly viewBtn: HTMLElement;
  /** 搜索着时要显示的行（含表头、合计行）；没在搜或搜索框是空的为 null。只影响显示，不写进笔记 */
  private shown: Set<number> | null = null;
  /** 上次筛选时表有几行：行数变了（外面插删了行）才重新筛 */
  private shownRowsAt = 0;
  private readonly cleanups: (() => void)[] = [];

  constructor(
    parent: HTMLElement,
    table: Table,
    private readonly host: EditorHost,
  ) {
    this.table = table;
    const doc = parent.ownerDocument;
    this.root = doc.createElement("div");
    this.root.className = "ggt";
    this.scroller = this.root.appendChild(doc.createElement("div"));
    this.scroller.className = "ggt-scroll";
    this.tableEl = this.scroller.appendChild(doc.createElement("table"));
    this.tableEl.className = "ggt-table";
    this.cardsEl = this.root.appendChild(doc.createElement("div"));
    this.cardsEl.className = "ggt-cards";
    // 卡片上的字要能拖选：按下时焦点落在卡片区自己身上，而不是外面的 CodeMirror。
    // 焦点在 CodeMirror 上时，它看到选区落在表格挂件里，会马上把选区改回一个光标（实时预览里拖不出选区）
    this.cardsEl.tabIndex = -1;
    // 统计条放在表格（滚动区）正下方：外面一层高度是 0、吸在可视区底边，里面的条挂在它下面，出现、消失都不改表格占的高度
    this.statsEl = this.root.insertBefore(doc.createElement("div"), this.cardsEl);
    this.statsEl.className = "ggt-stats";
    this.rangeBox = this.scroller.appendChild(doc.createElement("div"));
    this.rangeBox.className = "ggt-range-box";
    // 左、右、上、下四条，第五块是那一格自己（颜色更深：B 站反馈，交叉点那格留白看着像配色反了）
    this.crossBands = [0, 1, 2, 3, 4].map((i) => {
      const band = this.scroller.appendChild(doc.createElement("div"));
      band.className = i === 4 ? "ggt-cross-band is-focus" : "ggt-cross-band";
      return band;
    });
    this.fillPreview = this.scroller.appendChild(doc.createElement("div"));
    this.fillPreview.className = "ggt-fill-preview";
    this.fillHandle = this.scroller.appendChild(doc.createElement("div"));
    this.fillHandle.className = "ggt-fill";
    this.fillHandle.setAttribute("aria-label", t("fill"));
    // 宿主要「所见即所得」就用 CodeMirror（格式直接显示、标签藏起来），否则普通 textarea
    this.input = host.richEdit?.() ? new CodeMirrorInput(doc) : new TextareaInput(doc);
    this.resizeBar = this.root.appendChild(doc.createElement("div"));
    this.resizeBar.className = "ggt-resize";
    this.resizeBar.setAttribute("aria-label", t("resize"));
    // 手机、平板：从这些把手上横着拖是在调列宽、拖填充、挪行列，不是拉出 Obsidian 的侧栏。
    // Obsidian 的侧栏手势在 touchstart 时沿着目标往上找 data-ignore-swipe，有就不启动（它自己的滑块、拖动把手也这么标）
    this.resizeBar.dataset.ignoreSwipe = "true";
    this.rowResizeBar = this.root.appendChild(doc.createElement("div"));
    this.rowResizeBar.className = "ggt-row-resize";
    this.rowResizeBar.setAttribute("aria-label", t("rowResize"));
    this.rowResizeBar.dataset.ignoreSwipe = "true";
    this.fillHandle.dataset.ignoreSwipe = "true";
    this.imgHandle = this.root.appendChild(doc.createElement("div"));
    this.imgHandle.className = "ggt-img-handle";
    this.imgHandle.setAttribute("aria-label", t("resizeImage"));
    this.imgHandle.dataset.ignoreSwipe = "true";
    this.rowHandle = this.handle("ggt-row-handle", t("rowMenu"), "grip-vertical");
    this.cornerBtn = this.root.appendChild(doc.createElement("button"));
    this.cornerBtn.setAttribute("type", "button");
    this.cornerBtn.className = "ggt-corner";
    this.cornerBtn.tabIndex = -1;
    this.cornerBtn.setAttribute("aria-label", t("tableMenu"));
    if (this.host.setIcon) this.host.setIcon(this.cornerBtn, "table-2");
    else this.cornerBtn.textContent = "▦";
    if (host.fullscreen) {
      this.fsBtn = this.root.appendChild(doc.createElement("button"));
      this.fsBtn.setAttribute("type", "button");
      this.fsBtn.className = "ggt-fs-btn";
      this.fsBtn.tabIndex = -1;
      this.fsBtn.setAttribute("aria-label", t("fullscreen"));
      if (this.host.setIcon) this.host.setIcon(this.fsBtn, "maximize-2");
      else this.fsBtn.textContent = "⤢";
    }
    this.viewBtn = this.root.appendChild(doc.createElement("button"));
    this.viewBtn.setAttribute("type", "button");
    this.viewBtn.className = "ggt-view-btn";
    this.viewBtn.tabIndex = -1;
    this.viewBtn.setAttribute("aria-label", t("cardView"));
    if (this.host.setIcon) this.host.setIcon(this.viewBtn, "layout-grid");
    else this.viewBtn.textContent = "▦";
    this.colHandle = this.handle("ggt-col-handle", t("colMenu"), "grip-horizontal");
    this.addButton("ggt-add-col", t("addCol"), () => this.apply(insertCol(this.table, colCount(this.table)), { r: this.sel?.r ?? 0, c: colCount(this.table) }));
    this.addButton("ggt-add-row", t("addRow"), () => this.apply(insertRow(this.table, rowCount(this.table)), { r: rowCount(this.table), c: this.sel?.c ?? 0 }));
    // 群里反馈：四边都能加。左边加在最前面；上边加在表头下面（Markdown 的表头只能是第一行）。
    // 这两条在表格外面（里面的留白放着行列手柄），盖在上一行文字、左边留白上：鼠标先进了表格才接得住点击，免得点上一行的字误加一行
    this.addButton("ggt-add-col-first", t("addColFirst"), () => this.apply(insertCol(this.table, 0), { r: this.sel?.r ?? 0, c: 0 }));
    this.addButton("ggt-add-row-first", t("addRowFirst"), () => {
      const at = headRows(this.table);
      this.apply(insertRow(this.table, at), { r: at, c: this.sel?.c ?? 0 });
    });
    // 上边、左边的加号和表格之间隔着一点空隙：鼠标从表格出来再停一会儿才算离开（0.4 秒），不然移到加号上时它已经不接点击了。
    // 到了加号上（它也在表格的元素里）就又算进来了
    let leaveTimer = 0;
    this.root.addEventListener("pointerenter", () => {
      window.clearTimeout(leaveTimer);
      this.root.classList.add("is-hot");
    });
    this.root.addEventListener("pointerleave", () => {
      window.clearTimeout(leaveTimer);
      leaveTimer = window.setTimeout(() => this.root.classList.remove("is-hot"), 400);
    });
    this.cleanups.push(() => window.clearTimeout(leaveTimer));
    this.root.classList.toggle("is-readonly", !!host.readonly);
    // 行高限制只缩小图片，外层嵌入仍按原图宽度参与自动列宽计算。
    this.on(this.tableEl, "load", (ev) => {
      const img = ev.target as HTMLImageElement;
      if (img.tagName === "IMG") this.syncImageSize(img);
    }, { capture: true });
    parent.appendChild(this.root);
    // 主密码锁上、解锁了：重画加密格子（旧版本的会话没有 subscribe）
    const box = host.secrets?.();
    if (box?.subscribe) this.cleanups.push(box.subscribe(() => this.refreshSecrets()));
    this.bind();
    this.bindCards();
    this.render();
    this.watchScroll();
  }

  // ---------- 对外 ----------

  /** 宿主那边的表变了（比如撤销、别处改了文件） */
  update(table: Table): void {
    // 全屏层里那一张跟着换（它自己改的、写回后又送回来的，它会认出来不重画）
    this.fs?.twin.update(table);
    // 自己刚交出去、宿主写回文件后又送回来的同一张表：不重画（重画会丢掉焦点和悬停状态）
    if (sameTable(table, this.table)) {
      this.table = table;
      return;
    }
    if (this.editing) {
      this.pending = table;
      return;
    }
    const prev = this.table;
    this.table = table;
    this.refilter(prev);
    this.render();
  }

  getTable(): Table {
    return this.table;
  }

  /**
   * 全屏查看这张表（#26）：笔记上面盖一层变暗的底，中间一张大卡片（手机上铺满），里面另画一张，
   * 列宽不受笔记的行宽限制，宽表格能铺开看。里面照样能改（只读的还是只读），改动走同一个宿主写回；
   * Esc（没在编辑格子、没开菜单时）、右上角 ×、点卡片外面变暗的地方都能关
   */
  openFullscreen(): void {
    if (this.fs || this.inFullscreen || this.destroyed || !this.host.fullscreen) return;
    if (this.editing) this.commit();
    this.closePopover();
    const doc = this.root.ownerDocument;
    const layer = mountFullscreenLayer<HTMLDivElement>(doc);
    const card = layer.appendChild(doc.createElement("div"));
    card.className = "ggt-fs-card";
    const bar = card.appendChild(doc.createElement("div"));
    bar.className = "ggt-fs-bar";
    const title = bar.appendChild(doc.createElement("div"));
    title.className = "ggt-fs-title";
    title.textContent = this.host.docTitle?.() ?? "";
    const close = bar.appendChild(doc.createElement("button"));
    close.setAttribute("type", "button");
    close.className = "ggt-fs-close";
    close.setAttribute("aria-label", t("exitFullscreen"));
    if (this.host.setIcon) this.host.setIcon(close, "x");
    else close.textContent = "×";
    const body = card.appendChild(doc.createElement("div"));
    body.className = "ggt-fs-body";
    // 宿主的其余能力照用；Esc 离开表格 = 关掉全屏；删表先关全屏；缩进在全屏里没有意义
    const host = Object.create(this.host) as EditorHost;
    host.fullscreen = undefined;
    host.onLeave = (where) => {
      if (where === "escape") this.closeFullscreen();
    };
    host.indentTable = undefined;
    host.canIndentTable = undefined;
    host.onDeleteTable = this.host.onDeleteTable
      ? () => {
          this.closeFullscreen();
          this.host.onDeleteTable?.();
        }
      : undefined;
    const twin = new TableEditor(body, this.table, host);
    twin.inFullscreen = true;
    twin.root.classList.add("is-fs");
    // 先接 Esc，再拦住往外冒的事件（和实时预览里一样：别让 Obsidian 的编辑器、快捷键收到表格里的按键）
    layer.addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape" || ev.defaultPrevented || ev.isComposing) return;
      ev.preventDefault();
      this.closeFullscreen();
    });
    layer.addEventListener("pointerdown", closeMenus, true);
    for (const type of ["keydown", "keyup", "keypress", "pointerdown", "mousedown", "click", "dblclick", "contextmenu", "paste", "copy", "cut"]) {
      layer.addEventListener(type, (ev) => ev.stopPropagation());
    }
    close.addEventListener("click", (ev) => {
      ev.preventDefault();
      this.closeFullscreen();
    });
    // 点卡片外面变暗的地方：关掉（按下和松开都在外面才算，免得在表格里拖选拖到外面松手就关了）
    let downOut = false;
    layer.addEventListener("pointerdown", (ev) => {
      downOut = ev.target === layer;
    });
    layer.addEventListener("click", (ev) => {
      if (downOut && ev.target === layer) this.closeFullscreen();
      downOut = false;
    });
    this.fs = { layer, twin, cleanup: this.host.fullscreen?.(twin) ?? (() => {}) };
    layer.focus({ preventScroll: true });
  }

  /** 关掉全屏层（没开着就什么都不做） */
  closeFullscreen(): void {
    const fs = this.fs;
    if (!fs) return;
    this.fs = null;
    fs.cleanup();
    fs.twin.destroy();
    fs.layer.remove();
  }

  /** 全屏开着没有（给宿主、测试用） */
  isFullscreen(): boolean {
    return !!this.fs;
  }

  select(r: number, c: number): void {
    this.revealRow(r);
    this.setSel({ r, c }, true);
  }

  /**
   * 选中整张表。armed：当成一块选中（标红），再按 Backspace / Delete 就删表，和 Notion 删块一样。
   * 不能删表、只读、卡片视图时不选，返回 false
   */
  selectWhole(armed: boolean): boolean {
    if (this.host.readonly || this.cardMode() || this.shown) return false;
    const tb = this.table;
    const rows = this.shownRows();
    const cols = colCount(tb);
    if (!rows || !cols) return false;
    // 两头放在看得见的列上（输入框要放进选中的那一格）
    const vis = visibleCols(tb);
    const c0 = vis[0] ?? 0;
    this.setSel({ r: 0, c: c0 }, true);
    this.anchor = { r: 0, c: c0 };
    this.sel = { r: rows - 1, c: vis[vis.length - 1] ?? cols - 1 };
    this.lineSel = true;
    this.deleteArmed = armed && !!this.host.onDeleteTable;
    this.root.classList.toggle("is-delete-armed", this.deleteArmed);
    // markSel 把输入框挪进了最后一格，挪动会丢焦点：再聚焦一次，不然下一次按键到不了表格
    this.markSel();
    this.input.focus();
    return true;
  }

  /** 选区是不是整张表（折着时是画出来的那几行） */
  private wholeSelected(): boolean {
    const r = this.rangeRect();
    const vis = visibleCols(this.table);
    return !!r && r.r1 === 0 && r.c1 <= (vis[0] ?? 0) && r.r2 >= this.shownRows() - 1 && r.c2 >= (vis[vis.length - 1] ?? colCount(this.table) - 1);
  }

  /** 折着的表：在这一张编辑器里先展开（不改文件），要去的那一行藏着的时候用（搜索跳过来、宿主要选某一格） */
  private revealRow(r: number): void {
    if (!this.folded() || r < headRows(this.table)) return;
    this.localUnfold = true;
    this.render();
  }

  /** 折叠着：注释里有 fold、没在这张编辑器里临时展开、表头下面真有行 */
  private folded(): boolean {
    const tb = this.table;
    return tb.meta.fold === 1 && !this.localUnfold && rowCount(tb) > headRows(tb);
  }

  /** 画出来的行数：折着时只有表头 */
  private shownRows(): number {
    return this.folded() || this.cardMode() ? headRows(this.table) : rowCount(this.table);
  }

  // ---------- 卡片视图（#33） ----------

  /** 现在按卡片显示：宿主认卡片、注释里是卡片（只读时可以在这里临时换） */
  cardMode(): boolean {
    if (!this.host.cards) return false;
    return (this.localView ?? (isCardView(this.table) ? "card" : "table")) === "card";
  }

  /** 切到卡片 / 表格：能改文件就写进注释；只读只在这一张编辑器里换 */
  setView(card: boolean): void {
    if (card === this.cardMode()) return;
    if (this.editing) this.commit();
    this.closePopover();
    if (this.host.readonly) {
      this.localView = card === isCardView(this.table) ? null : card ? "card" : "table";
      this.render();
      return;
    }
    this.localView = null;
    this.sel = null;
    this.anchor = null;
    this.applyKeepRange(setCardView(this.table, card));
  }

  /** 画卡片：每个数据行一张，标题、封面、字段按 cardLayout；搜索着只画对上的行，折着只画一条「展开 N 张卡片」 */
  private renderCards(): void {
    const doc = this.root.ownerDocument;
    const el = this.cardsEl;
    el.replaceChildren();
    const tb = this.table;
    const lay = cardLayout(tb);
    el.setCssProps({ "--ggt-card-min": `${cardWidth(tb)}px` });
    const tools = el.appendChild(doc.createElement("div"));
    tools.className = "ggt-card-tools";
    const tool = (icon: string, label: string, run: (b: HTMLElement) => void, fallback: string) => {
      const b = tools.appendChild(doc.createElement("button"));
      b.type = "button";
      b.className = "ggt-card-tool";
      b.tabIndex = -1;
      b.setAttribute("aria-label", label);
      b.dataset.act = icon;
      if (this.host.setIcon) this.host.setIcon(b, icon);
      else b.textContent = fallback;
      b.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      b.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        run(b);
      });
    };
    tool("search", t("searchRows"), () => this.openFilter(), "⌕");
    if (!this.host.readonly) tool("settings-2", t("cardSettings"), (b) => {
      const r = b.getBoundingClientRect();
      this.openMenu(this.cardMenu(), r.left, r.bottom + 4);
    }, "⋯");
    tool("table-2", t("tableView"), () => this.setView(false), "▤");
    const grid = el.appendChild(doc.createElement("div"));
    grid.className = "ggt-card-grid";
    if (this.folded()) {
      const btn = el.appendChild(doc.createElement("button"));
      btn.type = "button";
      btn.className = "ggt-fold-btn ggt-card-unfold";
      btn.textContent = t("unfoldCards").replace("{n}", String(lay.rows.length));
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.unfold();
      });
      return;
    }
    const ms = merges(tb);
    const value = (r: number, c: number, cls: string, parent: HTMLElement): HTMLElement | null => {
      const m = ms.find((x) => r >= x.r1 && r <= x.r2 && c >= x.c1 && c <= x.c2);
      // 左右合并的格子：放在最左那一列下面，其余列不再显示
      if (m && m.c1 !== c) return null;
      const md = m ? mergedText(tb, m) : tb.cells[r][c];
      if (!md.trim()) return null;
      const v = parent.appendChild(doc.createElement("div"));
      v.className = `ggt-content ggt-card-val ${cls}`;
      v.dataset.r = String(r);
      v.dataset.c = String(c);
      const ty = colTypeOf(tb, c);
      if (ty) v.dataset.ty = ty.t;
      this.fillCell(v, r, c, md);
      // 卡片只读：勾选框只是显示
      for (const box of Array.from(v.querySelectorAll<HTMLInputElement>("input[type=checkbox]"))) box.disabled = true;
      return v;
    };
    let shown = 0;
    for (const r of lay.rows) {
      if (this.shown && !this.shown.has(r)) continue;
      shown++;
      const card = grid.appendChild(doc.createElement("div"));
      card.className = "ggt-card";
      card.dataset.r = String(r);
      if (lay.cover >= 0) {
        const cover = card.appendChild(doc.createElement("div"));
        cover.className = "ggt-card-cover";
        if (!value(r, lay.cover, "ggt-card-cover-img", cover)) cover.classList.add("is-empty");
      }
      const body = card.appendChild(doc.createElement("div"));
      body.className = "ggt-card-body";
      const title = body.appendChild(doc.createElement("div"));
      title.className = "ggt-card-title";
      if (lay.title < 0 || !value(r, lay.title, "", title)) {
        title.classList.add("is-untitled");
        title.textContent = t("cardUntitled");
      }
      for (const c of lay.fields) {
        const f = doc.createElement("div");
        f.className = "ggt-card-field";
        const label = f.appendChild(doc.createElement("div"));
        label.className = "ggt-card-label";
        label.textContent = lay.labels[c] || colName(c);
        if (value(r, c, "", f)) body.appendChild(f);
      }
    }
    if (!shown) {
      const empty = grid.appendChild(doc.createElement("div"));
      empty.className = "ggt-card-none";
      empty.textContent = t("cardEmpty");
    }
  }

  /** 卡片设置菜单：显示哪些列、封面、宽度 */
  private cardMenu(): MenuItem[] {
    const tb = this.table;
    const lay = cardLayout(tb);
    const keep = (next: Table) => this.applyKeepRange(next);
    const cols = colCount(tb);
    const label = (c: number) => lay.labels[c] || colName(c);
    const fields: MenuItem[] = [];
    for (let c = 0; c < cols; c++) {
      if (c === lay.cover) continue;
      const merged = lay.merged.has(c);
      const on = c === lay.title || lay.fields.includes(c);
      fields.push({
        title: label(c) + (c === lay.title ? t("cardTitleCol") : ""),
        checked: on && !merged,
        disabled: merged,
        why: t("cardMergedCol"),
        run: () => keep(setCardField(this.table, c, !on)),
      });
    }
    const auto = autoCover({ ...tb, meta: { ...tb.meta, cv: tb.meta.cv?.map((x) => (x === 2 ? null : x)) } });
    const explicit = tb.meta.cv?.findIndex((x) => x === 2) ?? -1;
    const covers: MenuItem[] = [
      { title: t("cardCoverAuto"), checked: explicit < 0 && lay.cover >= 0, run: () => keep(setCardCover(this.table, "auto")) },
      { title: t("cardCoverNone"), checked: lay.cover < 0, run: () => keep(setCardCover(this.table, "none")) },
    ];
    for (let c = 0; c < cols; c++) {
      if (lay.merged.has(c) || c === auto) continue;
      if (!lay.rows.some((r) => hasImage(tb.cells[r][c]))) continue;
      covers.push({ title: label(c), checked: explicit === c, run: () => keep(setCardCover(this.table, c)) });
    }
    const w = cardWidth(tb);
    return [
      { title: t("cardFields") },
      ...fields,
      { separator: true },
      { title: t("cardCover") },
      ...covers,
      { separator: true },
      ...CARD_WIDTHS.map((x, i): MenuItem => ({
        chipText: String(x),
        rowLabel: i === 0 ? t("cardWidth") : undefined,
        title: t("cardWidthN").replace("{n}", String(x)),
        checked: w === x,
        run: () => keep(setCardWidth(this.table, x)),
      })),
      { chipText: "…", chipGap: true, title: t("cardWidthCustom"), checked: !(CARD_WIDTHS as readonly number[]).includes(w), run: () => this.openCardWidthBox() },
      { separator: true },
      { title: t("tableView"), icon: "table-2", run: () => this.setView(false) },
    ];
  }

  /** 自己填卡片最小宽度 */
  private openCardWidthBox(): void {
    if (this.host.readonly) return;
    this.closePopover();
    const doc = this.root.ownerDocument;
    const el = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls: string, text?: string) => {
      const e = parent.appendChild(doc.createElement(tag));
      e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    };
    const pop = doc.body.appendChild(doc.createElement("div"));
    pop.className = "ggt-menu ggt-fx ggt-width-box ggt-card-width-box";
    el(pop, "div", "ggt-fx-title", t("cardWidthTitle"));
    const input = el(pop, "input", "ggt-fx-input");
    input.type = "number";
    input.min = String(CARD_MIN_W);
    input.max = String(CARD_MAX_W);
    input.step = "1";
    input.inputMode = "numeric";
    input.value = String(cardWidth(this.table));
    el(pop, "div", "ggt-fx-hint", t("cardWidthHint"));
    const actions = el(pop, "div", "ggt-fx-actions");
    const cancel = el(actions, "button", "ggt-fx-cancel", t("fxCancel"));
    cancel.type = "button";
    const ok = el(actions, "button", "ggt-fx-ok mod-cta", t("fxOk"));
    ok.type = "button";
    const value = () => {
      const v = Number(input.value.trim().replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0)));
      return Number.isFinite(v) && v >= CARD_MIN_W && v <= CARD_MAX_W ? Math.round(v) : null;
    };
    const confirm = () => {
      const w = value();
      if (w === null) return;
      this.closePopover();
      this.applyKeepRange(setCardWidth(this.table, w));
    };
    cancel.addEventListener("click", () => this.closePopover());
    ok.addEventListener("click", confirm);
    input.addEventListener("input", () => (ok.disabled = value() === null));
    pop.addEventListener("keydown", (ev) => {
      if (ev.isComposing) return;
      if (ev.key === "Escape") {
        ev.preventDefault();
        this.closePopover();
      } else if (ev.key === "Enter" && ev.target === input) {
        ev.preventDefault();
        confirm();
      } else return;
      ev.stopPropagation();
    });
    const ar = (this.cardsEl.querySelector(".ggt-card-tools") ?? this.root).getBoundingClientRect();
    const vw = doc.documentElement.clientWidth;
    const vh = doc.documentElement.clientHeight;
    const pr = pop.getBoundingClientRect();
    pop.style.left = `${Math.max(8, Math.min(ar.right - pr.width, vw - pr.width - 8))}px`;
    pop.style.top = `${ar.bottom + 4 + pr.height > vh - 8 ? Math.max(8, ar.top - 4 - pr.height) : ar.bottom + 4}px`;
    this.popover = pop;
    input.focus();
    input.select();
  }

  /** 点「展开 N 行」：能改文件就去掉注释里的 fold；只读（阅读视图）只在这里展开，不改文件 */
  private unfold(): void {
    if (this.host.readonly) {
      this.localUnfold = true;
      this.render();
      return;
    }
    this.applyKeepRange(setFolded(this.table, false));
  }

  /**
   * 正在编辑的这一格按输入框里现在的文字算出来的表，不结束编辑；没在编辑或没改返回 null。
   * 宿主自动保存前用（脑图视图存盘前要带上正在输入的文字）
   */
  draft(): Table | null {
    if (!this.editing || !this.sel) return null;
    const text = this.finishedText(this.sel);
    if (editCell(this.table, this.sel.r, this.sel.c, text) === this.table) return null;
    const m = this.withEdit(this.sel, text);
    if (!m) return null;
    (this.drafts ??= new Map()).set(shownText(m.table, m.pos.r, m.pos.c), m.other ?? null);
    return normalize(m.table);
  }

  /** 把 p 这一格改成 text：编辑途中别处改过这张表（pending）就合并到最新的那张上。找不到这一格了返回 null */
  private withEdit(p: Pos, text: string): MergedEdit | null {
    if (this.pending) return mergeEdit(this.table, this.pending, p, text, this.drafts ?? undefined);
    return { table: editCell(this.table, p.r, p.c, text), pos: p, both: false };
  }

  /** 编辑途中送来的新表换上，选中的格子跟着挪 */
  private adopt(latest: Table, p: Pos): void {
    const at = relocate(this.table, latest, p);
    this.table = latest;
    if (at && this.sel) this.sel = at;
    this.render();
  }

  /** 输入的字没地方写回：放进剪贴板，提示里也写出来 */
  private giveBack(text: string): void {
    if (!text.trim()) return;
    const win = this.root.ownerDocument.defaultView ?? window;
    void win.navigator.clipboard.writeText(text).catch(() => undefined);
    this.host.notice?.(t("editLost").replace("{v}", () => text));
  }

  /** 不再编辑，没保存的一格交给宿主的 onAbandon 写回原处（宿主要把这张编辑器挪作他用、或者正在拆掉它） */
  leaveEdit(): void {
    if (!this.editing || !this.sel) return;
    this.abandon(this.sel);
    this.cancel();
  }

  private abandon(p: Pos): void {
    if (!this.host.onAbandon || this.host.readonly) return;
    const text = this.smartDate(p, this.finishedText(p));
    if (this.isSecretCell(p) && this.secretCommit(p, text, true) !== "plain") return;
    const base = this.table;
    if (editCell(base, p.r, p.c, text) === base) return;
    const m = this.withEdit(p, text);
    if (!m) return this.giveBack(text);
    if (m.both) this.host.notice?.(t("mergedBoth"));
    this.handOver(normalize(m.table), this.pending ?? base, () => this.giveBack(text));
  }

  /** 交给宿主的 onAbandon 写回；没写成时调 fail（默认提示一声、把改动的那一格交还） */
  handOver(next: Table, prev: Table, fail: () => void = () => this.giveBack(changedText(prev, next))): void {
    if (next === prev) return;
    void (async () => {
      if (!(await this.host.onAbandon?.(next, prev))) fail();
    })();
  }

  /** 结束编辑并把输入的内容交给宿主（宿主关掉、换文档、切只读之前调） */
  flush(): void {
    if (this.editing) this.commit();
  }

  isEditing(): boolean {
    return this.editing;
  }

  hasSelection(): boolean {
    return !this.destroyed && !!this.sel && this.root.isConnected;
  }

  /** 是否支持导出 CSV（未销毁、已挂载且宿主提供了 exportCsv） */
  canExportCsv(): boolean {
    return !this.destroyed && this.root.isConnected && !!this.host.exportCsv;
  }

  /** 导出整张表为 CSV：编辑中的格子先提交；宿主未提供钩子返回 false */
  exportCsv(): boolean {
    if (!this.canExportCsv()) return false;
    if (this.editing) this.commit();
    void this.host.exportCsv?.(tableToCSV(this.table, true));
    return true;
  }

  /** 命令：作用在选中的格子（或选区）上。做不了返回 false */
  runCommand(id: TableCommand): boolean {
    if (id === "export-csv") return this.exportCsv();
    const p = this.sel;
    if (!p || this.host.readonly) return false;
    if (this.editing) this.commit();
    const tb = this.table;
    const r = this.rangeRect() ?? { r1: p.r, c1: p.c, r2: p.r, c2: p.c };
    const rows = r.r2 - r.r1 + 1;
    // 选区跨过隐藏的列：按看得见的列数插、只删看得见的列
    const vcols = this.rangeVisCols(r);
    const cols = Math.max(1, vcols.length);
    switch (id) {
      case "search-rows":
        this.openFilter();
        return true;
      case "insert-row-above":
        if (r.r1 < firstMovable(tb)) return false;
        this.apply(insertRows(tb, r.r1, rows), { r: r.r1, c: p.c });
        return true;
      case "insert-row-below":
        this.apply(insertRows(tb, r.r2 + 1, rows), { r: r.r2 + 1, c: p.c });
        return true;
      // 命令名里的左右是屏幕上的方向：从右到左的表格里左边是后面（#23）
      case "insert-col-left":
      case "insert-col-right":
        if ((id === "insert-col-left") !== this.syncDir()) this.apply(insertCols(tb, r.c1, cols), { r: p.r, c: r.c1 });
        else this.apply(insertCols(tb, r.c2 + 1, cols), { r: p.r, c: r.c2 + 1 });
        return true;
      case "duplicate-row":
        if (p.r < firstMovable(tb)) return false;
        this.apply(duplicateRow(tb, p.r), { r: p.r + 1, c: p.c });
        return true;
      case "duplicate-col":
        this.apply(duplicateCol(tb, p.c), { r: p.r, c: p.c + 1 });
        return true;
      case "delete-row": {
        const n = deleteRows(tb, r.r1, r.r2);
        if (n === tb) return false;
        this.apply(n, { r: Math.max(0, Math.min(r.r1, rowCount(n) - 1)), c: p.c });
        return true;
      }
      case "delete-col": {
        if (visibleCols(tb).length - vcols.length < 1) return false;
        let n = tb;
        for (const i of vcols.slice().reverse()) n = deleteCol(n, i);
        this.apply(n, { r: p.r, c: Math.min(r.c1, colCount(n) - 1) });
        return true;
      }
      case "sort-asc":
      case "sort-desc":
        if (!canSortRows(tb)) return false;
        this.apply(sortRows(tb, p.c, id === "sort-desc", this.hasTotalRow(), this.dateParser()), p);
        return true;
      case "merge-cells":
        if (!this.isMulti()) return false;
        this.apply(mergeCells(tb, r), { r: r.r1, c: r.c1 });
        return true;
      case "unmerge-cells":
        if (!mergeAt(tb, p.r, p.c)) return false;
        this.apply(unmergeAt(tb, p.r, p.c), p);
        return true;
      case "clear-cells":
        this.applyKeepRange(clearCells(tb, this.rangeCells()));
        return true;
      case "align-left":
      case "align-center":
      case "align-right": {
        const a = id.slice(6) as Align;
        let n = tb;
        for (const c of vcols) n = setAlign(n, c, a);
        this.applyKeepRange(n);
        return true;
      }
      case "select-row":
        this.anchor = { r: p.r, c: visibleCols(tb)[0] ?? 0 };
        this.sel = { r: p.r, c: visibleCols(tb).pop() ?? colCount(tb) - 1 };
        this.lineSel = true;
        this.markSel();
        return true;
      case "select-col":
        this.anchor = { r: 0, c: p.c };
        this.sel = { r: rowCount(tb) - 1, c: p.c };
        this.lineSel = true;
        this.markSel();
        return true;
      case "toggle-checkbox": {
        const v = tb.cells[p.r][p.c];
        this.apply(setCell(tb, p.r, p.c, CHECK_RE.test(v) ? v.replace(CHECK_RE, "").trimStart() : `[ ] ${v}`.trimEnd()), p);
        return true;
      }
    }
    return false;
  }

  /**
   * 搜索跳到表格里（在文件中查找、全局搜索点进来）：第 r 行第 c 列格子里第 k 处 text 标出来、滚进视野（#15）。
   * 和 Obsidian 标当前这一处一样，在那几个字外面画一圈强调色的框（盖在格子底色、==高亮== 上面，不会被它们盖住）；
   * 不改格子的内容。找不到这段字（格式把字拆开了）就给整格画框
   */
  showMatch(r: number, c: number, text: string, k: number): void {
    this.revealRow(r);
    const el = this.grid[r]?.[c];
    if (!el) return;
    clearSearchMark();
    el.scrollIntoView({ block: "center", inline: "nearest" });
    const content = el.querySelector(".ggt-content");
    const range = content && text ? findTextRange(content, text, k) : null;
    // 点一下页面（点格子不经过编辑器，编辑器看不到选区变化）就去掉
    this.root.ownerDocument.addEventListener("pointerdown", clearSearchMark, { once: true, capture: true });
    const rects = range ? Array.from(range.getClientRects()).filter((b) => b.width > 0 && b.height > 0) : [];
    if (rects.length) {
      // 屏幕上量的位置换成格子里的 CSS 像素（脑图画布会整体缩放）
      const k2 = this.scale();
      const box = el.getBoundingClientRect();
      const layer = el.createDiv({ cls: "ggt-search-mark" });
      for (const b of rects) {
        layer.createDiv().setCssProps({
          left: `${(b.left - box.left) / k2 - el.clientLeft}px`,
          top: `${(b.top - box.top) / k2 - el.clientTop}px`,
          width: `${b.width / k2}px`,
          height: `${b.height / k2}px`,
        });
      }
      searchMarkLayer = layer;
      return;
    }
    el.classList.add("is-search-hit");
    searchMarkCell = el;
  }

  destroy(): void {
    if (this.editing && this.sel && !this.destroyed) {
      this.abandon(this.sel);
      this.editing = false;
    }
    this.touchCancel?.();
    this.closeFullscreen();
    this.hideFormatBar();
    this.hideMobileBar();
    if (lastActive === this) lastActive = null;
    this.destroyed = true;
    this.hbar?.remove();
    this.hbar = null;
    this.closePopover();
    this.closeSuggest();
    for (const f of this.cleanups) f();
    this.root.remove();
  }

  // ---------- 表头吸顶、横向滚动阴影 ----------

  /** 往上找会滚动的容器（编辑器、阅读视图），表头在表格滚出它顶端时贴着顶端 */
  private watchScroll(): void {
    const doc = this.root.ownerDocument;
    const win = doc.defaultView ?? window;
    const update = () => {
      if (this.destroyed) return;
      this.findOuter?.();
      const nativeStickyHeader = supportsStickyTableHead(doc);
      const sc = this.scroller;
      // 先把要量的都量完，再统一改 class、样式：大表格里每次「改了再读」都要整张表重新排一遍（2 万格一次约 0.1 秒）。
      // 以前这里改 can-left 后读 offsetHeight、改吸顶后读 scrollWidth，切到阅读视图时多排三遍
      this.syncDir();
      const offset = this.leftOffset(sc);
      const canLeft = offset > 1;
      const canRight = offset + sc.clientWidth < sc.scrollWidth - 1;
      // 横向滚动条占地方时（Windows、或者 macOS 设成「始终显示滚动条」），底下的「加一行」按钮挪到滚动条下面，
      // 不然按钮正好盖在滚动条上，滚动条拖不动也点不到
      const bar = Math.max(0, sc.offsetHeight - sc.clientHeight);
      const stick = this.measureStick(nativeStickyHeader);
      // 浮动滚动条挂在 body 上（position: fixed），改它不用重排表格
      this.placeHBar();
      // 被缩放的脑图画布里表头用 JS 挪：挪了的话手柄要按挪过的位置摆，先改
      const early = stick.kind === "js" && stick.shift !== this.headShift;
      if (early) this.applyStick(stick);
      // 浮层（选区框、手柄、左上角按钮）都是绝对定位的，摆它们不会让表格重排；放在改表格的 class 之前，读位置时不用重排
      // 第一帧：建表时没摆的选区框、填充柄、手柄在这里摆（里面也会摆左上角按钮）
      if (!this.laidOut) {
        this.laidOut = true;
        this.placeSelOverlays();
      } else {
        // 左上角按钮跟着滚动换位置（贴在看得见的边上，滚出去的藏起来）
        this.placeHandles();
        if (this.resizeBar.classList.contains("is-touch")) this.placeTouchResize();
        if (this.rowResizeBar.classList.contains("is-touch")) this.placeTouchRowResize();
      }
      this.placeImgHandle();
      // 冻结标题列时，十字高亮竖的色带不能伸进冻结列底下：横向滚动后重新摆
      if (this.root.classList.contains("is-freeze") && this.crossBands.some((b) => b.classList.contains("is-shown"))) this.markCross();
      // ---- 最后才改表格上的 class
      this.root.classList.toggle("can-left", canLeft);
      this.root.classList.toggle("can-right", canRight);
      if (!early) this.applyStick(stick);
      // 只改表格底下的留白和加列按钮的长度（CSS 算），不影响上面摆的浮层
      if (bar !== this.scrollbarH) {
        this.scrollbarH = bar;
        this.root.style.setProperty("--ggt-sb", `${bar}px`);
      }
    };
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = win.requestAnimationFrame(() => {
        raf = 0;
        update();
      });
    };
    this.cleanups.push(() => {
      if (raf) {
        win.cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    // 滚动时手柄先藏起来：鼠标没动、底下的格子在动，悬停的那格已经不对了；列手柄也跟不上吸顶的表头（#2）
    const onScrollEv = () => {
      this.hideHandlesForScroll();
      onScroll();
    };
    this.on(this.scroller, "scroll", onScrollEv, { passive: true });
    const ro = new win.ResizeObserver(onScroll);
    // 外面的滚动容器要等挂到文档上才找得到。阅读视图会先把表格画好、过一会儿才挂到页面上：
    // 下一帧还没挂上就先不找，等挂上以后（ResizeObserver 报尺寸变化 → update）再找
    const metricsOf = (el: HTMLElement): ScrollCandidate => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      primary: el.classList.contains("cm-scroller") || el.classList.contains("markdown-preview-view") || el.classList.contains("ggt-fs-body"),
    });
    const findOuter = (): boolean => {
      if (this.outer && this.outer.isConnected && this.outer.contains(this.root) && !shouldRebindOuter(metricsOf(this.outer))) return true;
      if (!this.root.isConnected) return false;
      // 找上下滚的那层：overflow-y 是 auto/scroll、而且真能上下滚的最近一层；都滚不动（笔记很短）就用最近的主滚动容器。
      // 只横向滚的包装跳过——阅读视图里 Obsidian 的 .el-table 是 overflow-x: auto，算出来 overflow-y 也是 auto，以前表头吸顶在阅读视图里因此没生效
      const els: HTMLElement[] = [];
      const metrics: ScrollCandidate[] = [];
      for (let el = this.root.parentElement; el; el = el.parentElement) {
        const oy = win.getComputedStyle(el).overflowY;
        if ((oy !== "auto" && oy !== "scroll") || el.classList.contains("el-table")) continue;
        els.push(el);
        metrics.push(metricsOf(el));
      }
      const idx = pickOuterScroller(metrics);
      const el = idx >= 0 ? els[idx] : null;
      if (!el) return false;
      if (el === this.outer) return true;
      this.outerCleanup?.();
      this.outerCleanup = null;
      this.outer = el;
      this.stickKey = "";
      this.stickyTopVal = null;
      this.sdSettled = false;
      const vh = el.closest(".workspace-leaf-content")?.querySelector<HTMLElement>(":scope > .view-header") ?? null;
      this.viewHeader = vh;
      let vhMo: MutationObserver | null = null;
      const onVhTransition = () => onScroll();
      const watchingVh = !!(vh && doc.body?.classList.contains("is-mobile"));
      if (watchingVh && vh) {
        vh.addEventListener("transitionend", onVhTransition);
        vh.addEventListener("transitioncancel", onVhTransition);
        ro.observe(vh);
        vhMo = new win.MutationObserver(onScroll);
        vhMo.observe(vh, { attributes: true, attributeFilter: ["class", "style"] });
      }
      // 浏览器支持滚动驱动动画时，表头位置交给浏览器按滚动位置算（和滚动同一帧画，不会慢一拍抖动，#2）。
      // 移动端及不支持完整语法的环境统一走 JS 位移，避免 Android WebView 等环境里动画不生效却抑制了回退。
      this.scrollDriven = canUseScrollDriven({
        mobile: !!doc.body?.classList.contains("is-mobile"),
        reducedMotion: !!win.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
        supportsAnimTimeline: !!win.CSS?.supports?.("animation-timeline: --ggt-y"),
        supportsScrollTimeline: !!win.CSS?.supports?.("scroll-timeline: --ggt-y block"),
        supportsAnimRangePx: !!win.CSS?.supports?.("animation-range: 10px 100px"),
      });
      if (this.scrollDriven) el.classList.add("ggt-y-host");
      el.addEventListener("scroll", onScrollEv, { passive: true });
      this.outerCleanup = () => {
        el.removeEventListener("scroll", onScrollEv);
        if (watchingVh && vh) {
          vh.removeEventListener("transitionend", onVhTransition);
          vh.removeEventListener("transitioncancel", onVhTransition);
          ro.unobserve(vh);
          vhMo?.disconnect();
        }
        if (this.viewHeader === vh) this.viewHeader = null;
      };
      return true;
    };
    this.findOuter = findOuter;
    this.cleanups.push(() => {
      this.outerCleanup?.();
      this.outerCleanup = null;
      if (this.sdCheckRaf) {
        win.cancelAnimationFrame(this.sdCheckRaf);
        this.sdCheckRaf = 0;
      }
    });
    if (doc.body?.classList.contains("is-mobile")) {
      const mo = new win.MutationObserver(onScroll);
      mo.observe(doc.body, { attributes: true, attributeFilter: ["class", "style"] });
      mo.observe(doc.documentElement, { attributes: true, attributeFilter: ["style"] });
      this.cleanups.push(() => mo.disconnect());
      win.addEventListener("resize", onScroll);
      this.cleanups.push(() => win.removeEventListener("resize", onScroll));
      const vv = win.visualViewport;
      if (vv) {
        vv.addEventListener("resize", onScroll);
        this.cleanups.push(() => vv.removeEventListener("resize", onScroll));
      }
    }
    win.requestAnimationFrame(() => {
      findOuter();
      update();
    });
    // 正文变宽变窄（开关侧栏、拖窗口）：按比例缩放的列宽跟着重算。表格缩到正文宽以后自己不会跟着变宽，所以看外面那层
    let parentW = -1;
    // 宽度用 ResizeObserver 给的（不读 clientWidth：它和 update 排在同一帧，update 刚改过 class，读一下大表格就要整张重排）
    const onParent = (w: number) => {
      if (w === parentW) return;
      parentW = w;
      if (!this.resize) this.fitCols();
      onScroll();
    };
    ro.observe(this.scroller);
    // 冻结了好几列：表格变宽变窄（编辑时自动列宽跟着字变）后重新量冻结列的位置
    const tro = new win.ResizeObserver(() => this.placeFrozen());
    tro.observe(this.tableEl);
    this.cleanups.push(() => tro.disconnect());
    const pro = new win.ResizeObserver((entries) => {
      const w = entries[entries.length - 1]?.contentRect.width ?? 0;
      win.requestAnimationFrame(() => onParent(w));
    });
    if (this.root.parentElement) pro.observe(this.root.parentElement);
    this.cleanups.push(() => pro.disconnect());
    this.cleanups.push(() => ro.disconnect());
  }

  /**
   * 又长又宽的表格：横向滚动条在表格最底下，得先翻到底才拖得到（B 站 bili_70604431418）。
   * 表格比页面宽、底边在可视区下面、上面还有一截露在可视区里时，在可视区底边浮出一条横向滚动条，和表格一起左右滚；
   * 表格的底边滚进来了就收起，用表格自己那条。被缩放的脑图画布里、触屏上不出（触屏直接左右划）
   */
  private placeHBar(): void {
    const sc = this.scroller;
    const outer = this.outer;
    const win = this.root.ownerDocument.defaultView ?? window;
    const hide = () => this.hbar?.classList.remove("is-shown");
    if (!outer || !this.root.isConnected || sc.scrollWidth <= sc.clientWidth + 1 || Math.abs(this.scale() - 1) > 0.01 || win.matchMedia?.("(pointer: coarse)").matches) return hide();
    const o = outer.getBoundingClientRect();
    const r = sc.getBoundingClientRect();
    const bottom = Math.min(o.bottom, win.innerHeight);
    // 表格自己的滚动条已经看得见了，或者表格整个不在可视区里
    if (r.width === 0 || r.bottom <= bottom || r.top > bottom - 60) return hide();
    const left = Math.max(r.left, o.left);
    const right = Math.min(r.right, o.right);
    if (right - left < 40) return hide();
    let bar = this.hbar;
    if (!bar) {
      const doc = this.root.ownerDocument;
      bar = doc.body.appendChild(doc.createElement("div"));
      bar.className = "ggt-hbar";
      bar.appendChild(doc.createElement("div")).className = "ggt-hbar-inner";
      bar.addEventListener(
        "scroll",
        () => {
          // 这次是 placeHBar 自己设的位置（跟着表格走），不用反过来再设表格
          if (this.hbarSync) {
            this.hbarSync = false;
            return;
          }
          const b = bar!;
          // 浮动条一直是从左到右的：按「离最左边多远」换算，从右到左的表格也对得上（#23）
          this.setLeftOffset(sc, (b.scrollLeft / Math.max(1, b.scrollWidth - b.clientWidth)) * (sc.scrollWidth - sc.clientWidth));
        },
        { passive: true },
      );
      this.hbar = bar;
    }
    const inner = bar.firstElementChild as HTMLElement;
    // 条的宽度对着表格露出来的那段，里面撑开的宽度按比例算，拖到头正好是表格滚到头
    const w = right - left;
    inner.style.width = `${Math.round((sc.scrollWidth / sc.clientWidth) * w)}px`;
    bar.classList.add("is-shown");
    bar.style.left = `${Math.round(left)}px`;
    bar.style.width = `${Math.round(w)}px`;
    const status = this.root.ownerDocument.querySelector<HTMLElement>(".status-bar");
    let statusRect: DOMRect | null = null;
    if (status) {
      const rect = status.getBoundingClientRect();
      const style = win.getComputedStyle(status);
      if (style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0) statusRect = rect;
    }
    bar.style.top = `${Math.round(hbarBottom(left, right, bottom, bar.offsetHeight, statusRect) - bar.offsetHeight)}px`;
    const target = (this.leftOffset(sc) / Math.max(1, sc.scrollWidth - sc.clientWidth)) * Math.max(0, bar.scrollWidth - bar.clientWidth);
    if (Math.abs(bar.scrollLeft - target) > 1) {
      this.hbarSync = true;
      bar.scrollLeft = target;
    }
  }

  private outer: HTMLElement | null = null;
  private viewHeader: HTMLElement | null = null;
  private outerCleanup: (() => void) | null = null;
  /** 找外面的滚动区（watchScroll 里定义；挂到页面上以前找不到，之后再试） */
  private findOuter: (() => boolean) | null = null;
  /** 表头吸顶用滚动驱动动画（否则每次滚动后用 JS 挪，移动端、旧环境、被缩放的脑图画布里走这条） */
  private scrollDriven = false;
  private sdSettled = false;
  private sdCheckRaf = 0;
  private stickKey = "";

  /** 移动端滚动容器顶边伸入状态栏安全区或悬浮导航区域时，计算表头需要往下让出的距离 */
  private stickyInset(outerRect: DOMRect): number {
    const doc = this.root.ownerDocument;
    if (!doc.body?.classList.contains("is-mobile")) return 0;
    const win = doc.defaultView ?? window;
    const raw =
      win.getComputedStyle(doc.body).getPropertyValue("--safe-area-inset-top").trim() ||
      win.getComputedStyle(doc.documentElement).getPropertyValue("--safe-area-inset-top").trim();
    let overlayBottom = 0;
    if (!this.viewHeader?.isConnected && this.outer) {
      this.viewHeader = this.outer.closest(".workspace-leaf-content")?.querySelector<HTMLElement>(":scope > .view-header") ?? null;
    }
    const vh = this.viewHeader;
    if (vh && !doc.body.classList.contains("is-hidden-nav")) {
      const cs = win.getComputedStyle(vh);
      if (
        cs.display !== "none" &&
        cs.visibility !== "hidden" &&
        (cs.position === "fixed" || cs.position === "absolute" || cs.position === "sticky")
      ) {
        const controls: RectBox[] = [];
        for (const child of Array.from(
          vh.querySelectorAll<HTMLElement>(":scope > .view-header-left, :scope > .view-actions, :scope > .view-header-title-container"),
        )) {
          const childCS = win.getComputedStyle(child);
          if (childCS.display === "none" || childCS.visibility === "hidden") continue;
          controls.push(child.getBoundingClientRect());
        }
        overlayBottom = floatingHeaderBottom({
          mobile: true,
          hiddenNav: false,
          outer: outerRect,
          header: {
            rect: vh.getBoundingClientRect(),
            position: cs.position,
            display: cs.display,
            visibility: cs.visibility,
            opacity: parseFloat(cs.opacity),
            translateY: parseTranslateY(cs.transform),
            controls,
          },
          extraGap: doc.body.classList.contains("is-floating-nav") ? FLOATING_NAV_GAP : 0,
        });
      }
    }
    return stickyTopInset(true, outerRect.top, outerRect.height, parseFloat(raw), overlayBottom);
  }

  /**
   * 编辑器被整体缩放了多少（脑图画布用 transform: scale 缩放，getBoundingClientRect 量到的是屏幕像素）。
   * 屏幕上量出来的距离要除以它，才是写进 style 的 CSS 像素
   */
  private scale(): number {
    const w = this.root.offsetWidth;
    if (!w) return 1;
    const k = this.root.getBoundingClientRect().width / w;
    return k > 0 && Number.isFinite(k) ? k : 1;
  }

  private stickHeader(): void {
    const nativeStickyHeader = supportsStickyTableHead(this.root.ownerDocument);
    this.applyStick(this.measureStick(nativeStickyHeader));
  }

  /**
   * 表头吸顶要的位置，只读不改（update 里先量完再统一改，免得大表格反复重排）。
   * 还没找到外面的滚动区（刚建好）时什么都不用量：表头不挪
   */
  private measureStick(nativeStickyHeader: boolean): Stick {
    const head = this.tableEl.tHead;
    if (!head || !(this.host.stickyHeader?.() ?? PIN_DEFAULTS.stickyHeader)) return { kind: "none" };
    const outer = this.outer;
    if (!outer) return { kind: "js", shift: 0, stuck: false };
    const outerRect = outer.getBoundingClientRect();
    const topInset = this.stickyInset(outerRect);
    const top = outerRect.top + topInset;
    const t = this.tableEl.getBoundingClientRect();
    const h = head.getBoundingClientRect().height;
    let offset = 0;
    // 表格顶端滚出去了、底部还在：表头往下挪，贴着容器顶端；表格快滚完时跟着走
    if (t.top < top && t.bottom - h > top) offset = Math.min(top - t.top, t.height - h * 2);
    const stuck = offset > 0;
    const k = this.scale();
    const unscaled = Math.abs(k - 1) < 0.01;
    // 不用横向滚动的表格：表头直接用浏览器原生的吸顶（position: sticky），由浏览器在滚动线程上处理，
    // 编辑器在滚动中增删内容也不会让它慢一帧（滚动驱动动画在快速滑动、编辑器边滚边重画时会落后一帧，#2）
    if (unscaled && nativeStickyHeader && this.canStickNatively(outer)) {
      const pad = parseFloat((outer.ownerDocument.defaultView ?? window).getComputedStyle(outer).paddingTop) || 0;
      return { kind: "native", stuck, stickyTop: Math.round((topInset - pad) * 100) / 100 };
    }
    if (this.scrollDriven && unscaled) {
      // 滚动驱动：外面容器滚到「表格顶端碰到容器顶端」(a) 时表头开始跟着往下挪，挪到「表格只剩两行表头高」为止
      const len = Math.round(t.height - head.offsetHeight * 2);
      const a = Math.round(outer.scrollTop + t.top - top - outer.clientTop);
      const dpr = (this.root.ownerDocument.defaultView ?? window).devicePixelRatio || 1;
      const key = `${a}|${len}|${dpr}`;
      if (stuck && len > 0 && this.sdSettled && key === this.stickKey && this.root.classList.contains("is-sd")) {
        const cell = head.querySelector<HTMLElement>(".ggt-cell");
        const actualShift = cell ? cell.getBoundingClientRect().top - t.top : offset;
        if (isScrollDrivenBroken(offset, actualShift)) {
          this.scrollDriven = false;
          this.sdSettled = false;
          return { kind: "js", stuck, shift: Math.round(offset / k) };
        }
      }
      return { kind: "sd", stuck, len, a, dpr };
    }
    return { kind: "js", stuck, shift: stuck ? Math.round(offset / k) : 0 };
  }

  private applyStick(s: Stick): void {
    const head = this.tableEl.tHead;
    if (s.kind === "none" || !head) {
      this.sdSettled = false;
      this.root.classList.remove("is-stuck", "is-native-stick", "is-sd");
      if (head) this.moveHead(head, 0);
      return;
    }
    this.root.classList.toggle("is-stuck", s.stuck);
    this.root.classList.toggle("is-native-stick", s.kind === "native");
    if (s.kind === "native") {
      this.sdSettled = false;
      this.root.classList.remove("is-sd");
      // 原生吸顶贴的是滚动区内边距的下沿：往上挪回去，贴着滚动区顶端（移动端让出安全区）
      if (s.stickyTop !== this.stickyTopVal) {
        this.stickyTopVal = s.stickyTop;
        this.root.style.setProperty("--ggt-sticky-top", `${s.stickyTop}px`);
      }
      this.moveHead(head, 0);
      return;
    }
    if (s.kind === "sd") {
      this.stickRange(s.a, s.len, s.dpr, s.stuck);
      this.moveHead(head, 0);
      return;
    }
    this.sdSettled = false;
    this.root.classList.remove("is-sd");
    this.moveHead(head, s.shift);
  }
  private stickyTopVal: number | null = null;

  /**
   * 表头往下挪 y 像素（0 是不挪）。挪每个格子，不挪整个 thead：iOS（WebKit）给 thead 加 transform 时
   * 文字跟着挪、格子底色留在原地，表头变透明压在正文上（#15）
   */
  private headShift = 0;
  private moveHead(head: HTMLTableSectionElement, y: number): void {
    if (y === this.headShift && !head.hasAttribute("style")) return;
    this.headShift = y;
    head.removeAttribute("style");
    for (const cell of Array.from(head.querySelectorAll<HTMLElement>(".ggt-cell"))) {
      if (y) cell.setCssProps({ transform: `translateY(${y}px)` });
      else cell.style.removeProperty("transform");
    }
  }

  /**
   * 能不能用原生吸顶：表格不用横向滚动，而且表格到外面滚动区之间没有别的会滚动、会裁切的容器
   * （阅读视图里 Obsidian 给表格套的 .el-table 是 overflow-x: auto，原生吸顶会贴到它上面去）
   */
  private canStickNatively(outer: HTMLElement): boolean {
    const sc = this.scroller;
    // 原生吸顶时 .ggt-scroll 是 overflow: visible，宽度照样能比出来有没有超出
    if (sc.scrollWidth > sc.clientWidth + 1) return false;
    const win = this.root.ownerDocument.defaultView ?? window;
    for (let el = this.root.parentElement; el && el !== outer; el = el.parentElement) {
      const cs = win.getComputedStyle(el);
      if (cs.overflowX !== "visible" || cs.overflowY !== "visible") return false;
    }
    return true;
  }

  /**
   * 滚动驱动的吸顶：外面容器滚到「表格顶端碰到容器顶端」(a) 时表头开始跟着往下挪，挪到「表格只剩两行表头高」为止。
   * a 和长度不随滚动变，只在布局变了时更新；滚动过程中表头位置全由浏览器算
   */
  private stickRange(a: number, len: number, dpr: number, stuck: boolean): void {
    if (len <= 0) {
      this.root.classList.remove("is-sd");
      this.sdSettled = false;
      return;
    }
    const wasActive = this.root.classList.contains("is-sd");
    const key = `${a}|${len}|${dpr}`;
    const changed = key !== this.stickKey;
    if (changed) {
      this.stickKey = key;
      // 表头一个物理像素一格地挪，起点提前半格：触控板滚动的距离带小数，浏览器滚正文时按四舍五入对齐到物理像素，
      // 表头连续挪（或分步时向下取整）就会和正文差一个像素、来回跳（看起来在抖，#2）。分步 + 提前半格 = 也是四舍五入
      const half = 0.5 / dpr;
      this.root.style.setProperty("--ggt-stick-a", `${a - half}px`);
      this.root.style.setProperty("--ggt-stick-b", `${a + len - half}px`);
      this.root.style.setProperty("--ggt-stick-len", `${len}px`);
      this.root.style.setProperty("--ggt-stick-steps", String(Math.max(1, Math.round(len * dpr))));
    }
    this.root.classList.add("is-sd");
    if (changed || !wasActive) {
      this.sdSettled = false;
      const win = this.root.ownerDocument.defaultView ?? window;
      if (this.sdCheckRaf) win.cancelAnimationFrame(this.sdCheckRaf);
      this.sdCheckRaf = win.requestAnimationFrame(() => {
        this.sdCheckRaf = 0;
        if (this.destroyed || !this.root.isConnected || !this.root.classList.contains("is-sd") || this.stickKey !== key) return;
        this.sdSettled = true;
        if (stuck) this.stickHeader();
      });
    }
  }

  /** 这张表现在有没有斑马纹：自己设了就用自己的，否则看设置（宿主给的 data-def-zebra） */
  private zebraOn(): boolean {
    const z = this.table.meta.zebra;
    return z !== undefined ? z === 1 : this.root.dataset.defZebra === "1";
  }

  /** 样式、行距：这张表自己定了就用它的，否则用宿主给的默认（data-def-*） */
  private applyLook(): void {
    const d = this.root.dataset;
    d.preset = this.table.meta.style ?? d.defPreset ?? "default";
    d.density = this.table.meta.density ?? d.defDensity ?? "comfortable";
    // 斑马纹和样式分开（#28）：表格自己定了就用它的，否则跟着设置
    d.zebra = this.zebraOn() ? "1" : "0";
    // 设置「表格默认撑满页面宽度」：只管没拖过列宽的表（拖过的按设的宽度）
    this.root.classList.toggle("is-full", d.defFull === "1" && !this.table.meta.w?.some((x) => x != null));
    // 设置「表格样式优先于主题」（#12）
    this.root.classList.toggle("is-strict", d.defStrict === "1");
    // 整表文字大小（格子自己的再乘上去）：表格自己没设就用设置里的默认
    const fs = this.table.meta.fs ?? this.defFontSize();
    if (fs !== 1) this.root.setCssProps({ "--ggt-fs": String(fs) });
    else this.root.style.removeProperty("--ggt-fs");
  }

  /** 设置里的默认文字大小（宿主写在 data-def-fs；没给就是正常） */
  private defFontSize(): number {
    const v = Number(this.root.dataset.defFs);
    return fontSizeOk(v) ? v : 1;
  }

  /** 设置里的默认对齐（宿主写在 data-def-align；没写对齐的列按它显示） */
  private defAlign(): "left" | "center" | "right" {
    const v = this.root.dataset.defAlign;
    return v === "center" || v === "right" ? v : "left";
  }

  // ---------- 渲染 ----------

  /** 看表格实际的文字方向（不读 Obsidian 的设置：整篇、某一段改了方向也算） */
  private syncDir(): boolean {
    const rtl = this.root.isConnected && (this.root.ownerDocument.defaultView ?? window).getComputedStyle(this.root).direction === "rtl";
    if (rtl !== this.rtl) {
      this.rtl = rtl;
      this.root.classList.toggle("is-rtl", rtl);
    }
    return rtl;
  }

  /** 横向滚动位置换成「离最左边多远」：从右到左时浏览器的 scrollLeft 是 0（最右）到负数 */
  private leftOffset(sc: HTMLElement): number {
    return this.rtl ? sc.scrollWidth - sc.clientWidth + sc.scrollLeft : sc.scrollLeft;
  }

  private setLeftOffset(sc: HTMLElement, v: number): void {
    sc.scrollLeft = this.rtl ? v - (sc.scrollWidth - sc.clientWidth) : v;
  }

  // 布局和滚动用画出来的列数。菜单只读写单表的 frozenCols，取消后恢复全局默认。
  private displayedFrozen = 0;

  private freezeCount(): number {
    return effectiveFrozenCols(this.table, this.host.freezeFirstCol?.() ?? PIN_DEFAULTS.freezeFirstCol, this.cardMode());
  }

  private render(): void {
    this.syncDir();
    const doc = this.root.ownerDocument;
    const hadFocus = this.input.hasFocus();
    const tb = this.table;
    const all = rowCount(tb);
    const folded = this.folded();
    // 折着时只画表头那几行，下面一条「展开 N 行」；选区不进藏着的行
    const rows = this.shownRows();
    const cols = colCount(tb);
    if (this.sel) this.sel = this.canon({ r: Math.min(this.sel.r, rows - 1), c: Math.min(this.sel.c, cols - 1) });
    // 选中的格子所在的列刚藏起来：挪到旁边看得见的列
    if (this.sel && !this.shownAt(this.sel.r, this.sel.c)) this.sel = this.canon({ r: this.sel.r, c: this.landCol(this.sel.r, this.sel.c) });
    if (this.anchor && !this.shownAt(this.anchor.r, this.anchor.c)) this.anchor = null;
    if (this.anchor) this.anchor = { r: Math.min(this.anchor.r, rows - 1), c: Math.min(this.anchor.c, cols - 1) };
    this.root.classList.toggle("is-folded", folded);
    this.root.classList.toggle("is-filtering", !!this.shown);
    const cards = this.cardMode();
    this.root.classList.toggle("is-cards", cards);
    // 只读、注释里是卡片、这里临时看表格：右上角给一个切回卡片的按钮
    this.root.classList.toggle("can-cards", !cards && !!this.host.cards && !!this.host.readonly && isCardView(tb));
    if (cards) {
      // 卡片只读：表格那边不留选区（藏着的表头不能被打字改掉）
      this.sel = null;
      this.anchor = null;
    }
    const ms = merges(tb);
    this.applyLook();
    this.tableEl.replaceChildren();
    this.grid = Array.from({ length: all }, () => new Array<HTMLElement>(cols));
    this.marked = [];
    this.crossed = [];
    const colgroup = this.tableEl.appendChild(doc.createElement("colgroup"));
    // 拖过列宽的：再记一份按比例的宽度（没拖过的列按拖过的平均宽度算）。Export Image 这类插件把画好的表格复制一份去截图，
    // 复制件上没有脚本，「列宽按比例缩放」不起作用，靠样式里用这份比例缩到图片宽（#7）
    // 隐藏的列（注释 hide）：<col> 留着（第几个 <col> 就是第几列，量位置按它找），但不显示、不占宽；格子不画
    const hid = cards ? new Set<number>() : this.hiddenSet();
    const ws = Array.from({ length: cols }, (_, c) => (hid.has(c) ? 0 : (widthOf(tb, c) ?? 0)));
    const set = ws.filter((w) => w > 0);
    const avg = set.length ? set.reduce((a, b) => a + b, 0) / set.length : 0;
    const total = ws.reduce((a, w, c) => (hid.has(c) ? a : a + (w || avg)), 0);
    if (set.length) this.tableEl.setCssProps({ "--ggt-total": `${Math.ceil(total)}px` });
    else this.tableEl.style.removeProperty("--ggt-total");
    for (let c = 0; c < cols; c++) {
      const col = colgroup.appendChild(doc.createElement("col"));
      if (hid.has(c)) {
        col.className = "ggt-hidden-col";
        continue;
      }
      const w = ws[c];
      if (w) col.style.width = `${w}px`;
      if (set.length) col.setCssProps({ "--ggt-pct": `${(((w || avg) / total) * 100).toFixed(3)}%` });
    }
    this.root.classList.toggle("has-hidden-cols", hid.size > 0);
    let firstVis = 0;
    while (hid.has(firstVis)) firstVis++;
    // 表头可以有几行（注释里的 head）：都放进 thead，一起吸顶。没有表头（head 0）就不建 thead，第一行也放进 tbody
    const head = headRows(tb);
    this.root.classList.toggle("is-no-head", head === 0);
    const thead = head > 0 ? this.tableEl.appendChild(doc.createElement("thead")) : null;
    // 表头格子是新建的，还没挪过（render 最后的 stickHeader 会按现在的滚动位置再挪）
    this.headShift = 0;
    const tbody = this.tableEl.appendChild(doc.createElement("tbody"));
    // 冻结前几列（标题列那个开关是冻结 1 列，列菜单能冻结到任意一列）
    const frz = this.freezeCount();
    this.displayedFrozen = frz;
    const freeze = frz > 0;
    this.root.classList.toggle("is-freeze", freeze);
    for (let r = 0; r < rows; r++) {
      const tr = (r < head && thead ? thead : tbody).appendChild(doc.createElement("tr"));
      // 搜索着：没对上的行藏起来（格子照常建，行号、选区、合并都不变）
      if (this.shown && !this.shown.has(r)) tr.className = "ggt-filtered-out";
      // 拖过行高的行：这一行按设的高度画，超出的字藏起来（跨几行的合并格不限，见下面 is-rh）
      const rh = rowHeightOf(tb, r);
      if (rh) {
        tr.classList.add("has-rh");
        tr.style.height = `${rh}px`;
      }
      for (let c = 0; c < cols; c++) {
        // 合并的格子：左上角那格跨行跨列，其余不画
        const m = ms.find((x) => r >= x.r1 && r <= x.r2 && c >= x.c1 && c <= x.c2);
        if (m && (m.r1 !== r || m.c1 !== c)) continue;
        // 隐藏的列不画；合并格横跨隐藏列时只跨看得见的那几列（全藏着就不画）
        let span = 1;
        if (m) {
          span = 0;
          for (let j = m.c1; j <= m.c2; j++) if (!hid.has(j)) span++;
          if (!span) continue;
        } else if (hid.has(c)) continue;
        const cell = tr.appendChild(doc.createElement(r < head ? "th" : "td"));
        cell.className = "ggt-cell";
        if (m) {
          cell.colSpan = span;
          cell.rowSpan = Math.min(m.r2, rows - 1) - m.r1 + 1;
          cell.classList.add("is-merged");
          for (let i = m.r1; i <= m.r2; i++) for (let j = m.c1; j <= m.c2; j++) this.grid[i][j] = cell;
        } else this.grid[r][c] = cell;
        cell.dataset.r = String(r);
        cell.dataset.c = String(c);
        // 第一列藏起来了：看得见的最左一格补上原来第一列的左边框（样式表按 data-c="0" 画）
        if (firstVis > 0 && c <= firstVis) cell.classList.add("is-first-vis");
        // 单格设过的对齐优先（合并格记在左上角），没有就跟列
        const a = cellAlignOf(tb, r, c);
        if (a) cell.dataset.align = a;
        const va = vAlignOf(tb, c);
        if (va) cell.dataset.valign = va;
        const bg = bgOf(tb, r, c);
        if (bg) cell.dataset.bg = bg;
        const fg = fgOf(tb, r, c);
        if (fg) cell.dataset.fg = fg;
        const fz = fontSizeOf(tb, r, c);
        if (fz) cell.setCssProps({ "--ggt-fz": String(fz) });
        if (tb.meta.headerCol && c === 0 && r >= head) cell.classList.add("is-head-col");
        // 冻结列：前 frz 列（横跨到没冻结的列的合并格不冻，不然盖住后面的列）左右滚动时固定在左边。
        // 第二列起离左边多远由 placeFrozen 量好写进 --ggt-fl；最右那一列画阴影
        if (freeze && (m ? m.c2 : c) < frz) {
          cell.classList.add("is-frozen");
          if ((m ? m.c2 : c) === frz - 1) cell.classList.add("is-frozen-edge");
        }
        if (rh && (!m || m.r1 === m.r2)) {
          cell.classList.add("is-rh");
          cell.setCssProps({ "--ggt-rh": `${rh}px` });
        }
        // 文字过长时截断成「…」（按列设；合并格看左上角那一列）
        if (truncOf(tb, c)) cell.classList.add("is-trunc");
        // 没拖过宽度的列：宿主可以给它设个最宽（脑图节点里最宽 240，超出换行）
        if (!m && !widthOf(tb, c)) cell.classList.add("is-auto-width");
        // 拖过宽度的列：按拖到的宽度画，可以比没拖过的列（最少 80px）更窄（B站反馈：序号、勾选这类窄列占地方）
        else if (!m) cell.classList.add("is-set-width");
        const content = cell.appendChild(doc.createElement("div"));
        content.className = "ggt-content";
        if (r === all - 1 && r >= head && hasTotal(tb)) cell.classList.add("is-total-row");
        // 列类型：数字列等宽数字、日期列不折行（样式表按它画）
        const ty = colTypeOf(tb, c);
        if (ty && r >= head) cell.dataset.ty = ty.t;
        this.fillCell(content, r, c, m ? mergedText(tb, m) : tb.cells[r][c]);
        if (formulaOf(tb, c)) this.markFx(cell, r, c);
        if (cell.classList.contains("is-total-row")) this.markCalc(cell, content, c);
      }
    }
    if (folded && !cards) {
      const bar = tbody.createEl("tr").createEl("td");
      bar.className = "ggt-fold-bar";
      bar.colSpan = cols - hid.size;
      const btn = bar.createEl("button");
      btn.type = "button";
      btn.className = "ggt-fold-btn";
      btn.textContent = t("unfoldRows").replace("{n}", String(all - head));
      // 不走格子的按下（选中、拖选）
      btn.addEventListener("pointerdown", (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
      });
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.unfold();
      });
    }
    if (cards) this.renderCards();
    else if (this.cardsEl.firstChild) this.cardsEl.replaceChildren();
    if (hid.size && !cards) this.markHiddenCols(hid);
    this.fitCols();
    this.placeFrozen();
    this.markSel();
    if (hadFocus && this.sel) this.input.focus();
    this.stickHeader();
    // 列宽变了，线的位置就不对了：先收起来，鼠标再动时按新的边线放
    if (!this.resize) this.resizeBar.classList.remove("is-shown", "is-active");
    if (!this.rowResize) this.rowResizeBar.classList.remove("is-shown", "is-active", "is-touch");
    this.placeTouchResize();
    this.placeTouchRowResize();
    this.hideImgHandle();
  }

  /**
   * 隐藏的列留个记号：每段连着的隐藏列，在表头那一行它们原来所在的边线上画一个小标记，点一下把这几列显示出来。
   * 标记放进边线右边那一格（后面没有看得见的列时放进左边那一格）的里面贴着边；那一格是横跨这条边线的合并格时，
   * 往下找一行边线露出来的。只读时只显示、点了没反应（不写文件）
   */
  private markHiddenCols(hid: Set<number>): void {
    const tb = this.table;
    const cols = colCount(tb);
    const vis = visibleCols(tb);
    const visSet = new Set(vis);
    const runs: [number, number][] = [];
    for (let c = 0; c < cols; c++) {
      if (!hid.has(c)) continue;
      const last = runs[runs.length - 1];
      if (last && last[1] === c - 1) last[1] = c;
      else runs.push([c, c]);
    }
    // 合并格占着的看得见的列：头一列和最后一列
    const span = (r: number, c: number): [number, number] => {
      const m = mergeAt(tb, r, c);
      if (!m) return [c, c];
      const v = vis.filter((x) => x >= m.c1 && x <= m.c2);
      return [v[0], v[v.length - 1]];
    };
    for (const [a, b] of runs) {
      const next = vis.find((x) => x > b);
      const prev = vis.filter((x) => x < a).pop();
      const col = next ?? prev;
      if (col === undefined || !visSet.has(col)) continue;
      const atStart = next !== undefined;
      let host: HTMLElement | null = null;
      for (let r = 0; r < this.grid.length && !host; r++) {
        const el = this.grid[r]?.[col];
        if (!el || el.parentElement?.classList.contains("ggt-filtered-out")) continue;
        const [s0, s1] = span(r, col);
        if (atStart ? s0 === col : s1 === col) host = el;
      }
      if (!host) continue;
      const n = b - a + 1;
      const label = t("showHiddenCols").replace("{n}", String(n));
      const mark = host.createEl("button", { cls: `ggt-hidden-mark ${atStart ? "is-start" : "is-end"}` });
      mark.type = "button";
      mark.dataset.c1 = String(a);
      mark.dataset.c2 = String(b);
      mark.setAttribute("aria-label", label);
      mark.title = this.host.readonly ? t("hiddenColsNote").replace("{n}", String(n)) : label;
      mark.tabIndex = -1;
      // 不走格子的按下（选中、拖选、长按菜单）
      mark.addEventListener("pointerdown", (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
      });
      mark.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (this.host.readonly) return;
        const all = Array.from({ length: n }, (_, i) => a + i);
        this.apply(setHidden(this.table, all, false), { r: this.sel?.r ?? Math.min(headRows(this.table), rowCount(this.table) - 1), c: a });
      });
    }
  }

  /**
   * 冻结了好几列：第二列起的格子要贴在前面几列的右边，离左边（从右到左时离右边）多远按列的实际位置量，写进 --ggt-fl。
   * 列宽变了（拖列宽、编辑时自动列宽变宽、按比例缩放）都要重新量
   */
  private placeFrozen(): void {
    const fz = this.displayedFrozen;
    if (fz <= 1) return;
    const boxes = this.colBoxes();
    // 隐藏的列宽度是 0：从看得见的第一列量起；落在隐藏列上的（横跨它的合并格）按它右边看得见的那列算
    const first = boxes.slice(0, fz).find((b) => b.width > 0);
    if (!first) return;
    const k = this.scale();
    const off = boxes.slice(0, fz).map((b) => Math.max(0, Math.round(((this.rtl ? first.right - b.right : b.left - first.left) / k) * 100) / 100));
    for (let c = fz - 2; c >= 0; c--) if (!boxes[c].width) off[c] = off[c + 1];
    const seen = new Set<HTMLElement>();
    for (const row of this.grid)
      for (let c = 0; c < fz; c++) {
        const el = row?.[c];
        if (!el || seen.has(el) || !el.classList.contains("is-frozen")) continue;
        seen.add(el);
        const v = `${off[Number(el.dataset.c)] ?? 0}px`;
        if (el.style.getPropertyValue("--ggt-fl") !== v) el.setCssProps({ "--ggt-fl": v });
      }
  }

  /** 选中的格子滚到了冻结列底下（左右滚过以后按方向键往左走）：再往回滚一点，让它露在冻结列旁边 */
  private revealPastFrozen(cell: HTMLElement): void {
    if (!this.root.classList.contains("is-freeze") || cell.classList.contains("is-frozen")) return;
    const fw = this.frozenWidth();
    if (!fw) return;
    const k = this.scale();
    const sb = this.scroller.getBoundingClientRect();
    const cb = cell.getBoundingClientRect();
    if (this.rtl) {
      const edge = sb.right - fw;
      if (cb.right > edge) this.scroller.scrollLeft += (cb.right - edge) / k;
    } else {
      const edge = sb.left + fw;
      if (cb.left < edge) this.scroller.scrollLeft -= (edge - cb.left) / k;
    }
  }

  /** 冻结的那几列一共多宽（屏幕像素）；没冻结是 0 */
  private frozenWidth(): number {
    const fz = this.displayedFrozen;
    if (!fz) return 0;
    const vis = this.colBoxes()
      .slice(0, fz)
      .filter((x) => x.width > 0);
    const a = vis[0];
    const b = vis[vis.length - 1];
    return a && b ? Math.max(a.right, b.right) - Math.min(a.left, b.left) : 0;
  }

  /** 嵌入占宽和图片显示大小分开，旧版 WebKit 也能保留自动列宽。 */
  private syncImageSize(img: HTMLImageElement): void {
    const embed = img.closest<HTMLElement>(".internal-embed.image-embed");
    if (embed) {
      const width = Number(embed.getAttribute("width"));
      const w = width > 0 ? width : Math.min(320, img.naturalWidth);
      if (w) embed.style.setProperty("--ggt-embed-w", `${w}px`);
      else embed.style.removeProperty("--ggt-embed-w");
    }
    if (img.naturalWidth && img.naturalHeight) img.style.setProperty("--ggt-img-ratio", String(img.naturalWidth / img.naturalHeight));
    else img.style.removeProperty("--ggt-img-ratio");
  }

  /** 缓存图可能在挂进表格前就加载好了，渲染完成后补一次。 */
  private syncRenderedImages(el: HTMLElement): void {
    for (const img of el.querySelectorAll("img")) this.syncImageSize(img);
  }

  /** 状态列的数据格画成彩色标签，别的照常 */
  private fillCell(el: HTMLElement, r: number, c: number, md: string): void {
    // 格子里图片写着的宽度：自动列宽有上限的地方（脑图节点里 240）靠它放宽，图片拖多大就有多大
    const imgW = widestEmbed(md);
    if (imgW) el.style.setProperty("--ggt-img-w", `${imgW}px`);
    else if (el.style.length) el.style.removeProperty("--ggt-img-w");
    const opts = this.table.meta.opts?.[c];
    const ty = colTypeOf(this.table, c);
    const isData = r >= headRows(this.table) && !(hasTotal(this.table) && r === rowCount(this.table) - 1);
    if ((ty?.t === "enc" && isData) || hasSecret(md)) return this.fillSecret(el, md);
    if (el.title === t("encPlain") || el.title === t("encForeign")) el.removeAttribute("title");
    el.classList.remove("is-unsealed");
    // 多选：每个标签一个彩色标签
    if (opts && ty?.t === "multi" && isData && md.trim()) {
      el.replaceChildren();
      el.classList.remove("is-empty");
      const wrap = el.appendChild(el.ownerDocument.createElement("span"));
      wrap.className = "ggt-pills";
      for (const v of splitTags(md)) {
        const pill = wrap.appendChild(el.ownerDocument.createElement("span"));
        pill.className = "ggt-pill";
        pill.dataset.c = opts[v] ?? "gray";
        pill.textContent = v;
      }
      return;
    }
    // 进度条：读得出进度的画成一条，后面写原文；读不出的照常显示
    const prog = ty?.t === "bar" && isData ? readProgress(md) : null;
    if (prog !== null) {
      el.replaceChildren();
      el.classList.remove("is-empty");
      const bar = el.appendChild(el.ownerDocument.createElement("span"));
      bar.className = "ggt-bar";
      if (prog >= 1) bar.dataset.done = "1";
      const track = bar.appendChild(el.ownerDocument.createElement("span"));
      track.className = "ggt-bar-track";
      const fill = track.appendChild(el.ownerDocument.createElement("span"));
      fill.className = "ggt-bar-fill";
      fill.setCssProps({ "--ggt-p": `${Math.round(Math.max(0, Math.min(1, prog)) * 1000) / 10}%` });
      const label = bar.appendChild(el.ownerDocument.createElement("span"));
      label.className = "ggt-bar-text";
      label.textContent = md.trim();
      return;
    }
    if (opts && isData && md.trim()) {
      el.replaceChildren();
      el.classList.remove("is-empty");
      const pill = el.appendChild(el.ownerDocument.createElement("span"));
      pill.className = "ggt-pill";
      pill.dataset.c = opts[md.trim()] ?? "gray";
      pill.textContent = md.trim();
      return;
    }
    this.fill(el, md);
    // 日期列里读不出日子的（待定、2 月 30 日）：画一条波浪线，悬停说明。只是显示，不改文件
    const daily = ty?.t === "date" && isData && md.trim() ? this.dailyNote() : null;
    const notDate = ty?.t === "date" && isData && !!md.trim() && !readDate(md, daily ? (n) => daily.parse(n) : undefined);
    el.classList.toggle("is-not-date", notDate);
    if (notDate) el.title = t("notDate");
    else if (el.title === t("notDate")) el.removeAttribute("title");
  }

  private fill(el: HTMLElement, md: string): void {
    el.replaceChildren();
    el.removeAttribute("dir");
    if (!md.trim()) {
      el.classList.add("is-empty");
      return;
    }
    el.classList.remove("is-empty");
    el.classList.toggle("is-plain", !this.host.renderMarkdown);
    // [ ] / [x] 开头：画成能点的勾选框，后面的文字照常渲染
    const check = CHECK_RE.exec(md);
    if (check) {
      const box = el.appendChild(el.ownerDocument.createElement("input"));
      box.type = "checkbox";
      box.className = "ggt-check task-list-item-checkbox";
      box.checked = check[1] !== " ";
      box.tabIndex = -1;
      const rest = trimCell(md.slice(3).trimStart());
      if (!rest) return;
      const span = el.appendChild(el.ownerDocument.createElement("span"));
      span.className = "ggt-check-text";
      const below = /^[^\S\n]*\n/.test(md.slice(3));
      const done = () => {
        if (box.checked) wrapCheckedLine(span, below);
        this.syncRenderedImages(span);
      };
      if (this.host.renderMarkdown) {
        const p = this.host.renderMarkdown(span, hardBreaks(keepBlankLines(keepLeadSpaces(literalMarkers(rest)))));
        if (p) void p.then(done, done);
        else done();
      } else {
        // 纯文本显示：换行就是换行
        const nl = rest.indexOf("\n");
        span.textContent = nl < 0 ? rest : rest.slice(0, nl);
        done();
        if (nl >= 0) span.append(rest.slice(nl));
      }
      return;
    }
    // 纯文字、数字直接放进去：渲染出来和走 Markdown 一样，大表格里能省掉几万次渲染
    if (this.host.renderMarkdown && !isPlainText(md)) {
      const p = this.host.renderMarkdown(el, hardBreaks(keepBlankLines(keepLeadSpaces(literalMarkers(md)))));
      if (p) void p.then(() => this.syncRenderedImages(el));
      else this.syncRenderedImages(el);
    } else {
      el.textContent = md;
      // 渲染出来的段落带 dir="auto"（阿拉伯文、希伯来文靠右），直接放的文字也一样
      if (this.host.renderMarkdown) el.dir = "auto";
    }
  }

  // ---------- 加密列 ----------

  /** 这一格要按加密处理：加密列的数据格（表头、合计行不算），或者单独加密过的格子 */
  private isSecretCell(p: Pos): boolean {
    const tb = this.table;
    if (hasSecret(tb.cells[p.r]?.[p.c] ?? "")) return true;
    return colTypeOf(tb, p.c)?.t === "enc" && p.r >= headRows(tb) && !(hasTotal(tb) && p.r === rowCount(tb) - 1);
  }

  /** 显示过明文的格子（按密文记，锁上时清掉） */
  private readonly revealed = new Set<string>();
  private decrypting = false;

  /**
   * 加密格子：锁着画 ••••••（旁边一把锁，点了解锁）；解锁后还是 ••••••，旁边的眼睛显示明文、复制按钮复制明文。
   * 还没加密的明文照常显示，标出来
   */
  private fillSecret(el: HTMLElement, md: string): void {
    const doc = el.ownerDocument;
    el.replaceChildren();
    el.classList.remove("is-empty", "is-not-date", "is-unsealed");
    el.removeAttribute("title");
    if (!md.trim()) {
      el.classList.add("is-empty");
      return;
    }
    if (!isSealed(md)) {
      this.fill(el, md);
      el.classList.add("is-unsealed");
      el.title = t("encPlain");
      return;
    }
    const box = this.host.secrets?.() ?? null;
    const plain = box?.peek(md);
    if (box?.unlocked && plain === undefined) this.decryptSoon();
    const wrap = el.appendChild(doc.createElement("span"));
    wrap.className = "ggt-secret";
    const shown = typeof plain === "string" && this.revealed.has(md);
    if (shown) {
      const text = wrap.appendChild(doc.createElement("span"));
      text.className = "ggt-secret-text";
      this.fill(text, plain);
    } else {
      const mask = wrap.appendChild(doc.createElement("span"));
      mask.className = "ggt-secret-mask";
      mask.textContent = "••••••";
      if (plain === null) {
        wrap.classList.add("is-foreign");
        el.title = t("encForeign");
      }
    }
    const btn = (act: string, icon: string, label: string) => {
      const b = wrap.appendChild(doc.createElement("button"));
      b.type = "button";
      b.tabIndex = -1;
      b.className = "ggt-secret-btn clickable-icon";
      b.dataset.act = act;
      b.setAttribute("aria-label", label);
      if (this.host.setIcon) this.host.setIcon(b, icon);
      else b.textContent = act === "unlock" ? "🔒" : act === "copy" ? "⧉" : "👁";
    };
    if (!box) return;
    if (!box.unlocked) btn("unlock", "lock", t("encUnlock"));
    else if (typeof plain === "string") {
      btn("toggle", shown ? "eye-off" : "eye", t(shown ? "encHide" : "encShow"));
      btn("copy", "copy", t("encCopy"));
    }
  }

  /** 表里加密的格子的原文（加密列的、单独加密的） */
  private secretCells(): string[] {
    return sealedCellsOf(this.table);
  }

  /** 解锁着、还有没解开的格子：解开后重画加密列 */
  private decryptSoon(): void {
    const box = this.host.secrets?.();
    if (this.decrypting || !box?.unlocked) return;
    this.decrypting = true;
    void box.openAll(this.secretCells()).then((fresh) => {
      this.decrypting = false;
      if (fresh && !this.destroyed) this.refillSecrets();
    });
  }

  /** 加密列和单独加密的格子重新画一遍（正在编辑的那格不动） */
  private refillSecrets(): void {
    const done = new Set<HTMLElement>();
    const tb = this.table;
    const todo: Pos[] = secretCellsOf(tb).map(([r, c]) => ({ r, c }));
    tb.cells.forEach((row, r) => row.forEach((v, c) => hasSecret(v) && todo.push({ r, c })));
    for (const { r, c } of todo) {
      if (this.editing && this.sel && this.sel.r === r && this.sel.c === c) continue;
      const cell = this.cellEl({ r, c });
      const content = cell?.querySelector<HTMLElement>(".ggt-content");
      if (!cell || !content || done.has(cell)) continue;
      done.add(cell);
      const m = mergeAt(this.table, r, c);
      this.fillCell(content, r, c, m ? mergedText(this.table, m) : this.table.cells[r][c]);
    }
    this.refreshCross();
  }

  /** 主密码锁上、解锁了（refreshSecretCells 调） */
  refreshSecrets(): void {
    if (!this.table.meta.ty?.some((x) => x?.t === "enc") && !sealedCellsOf(this.table).length) return;
    if (!this.host.secrets?.()?.unlocked) this.revealed.clear();
    this.refillSecrets();
  }

  private async secretButton(act: string, p: Pos): Promise<void> {
    const box = this.host.secrets?.();
    if (!box) return;
    const raw = this.table.cells[p.r]?.[p.c] ?? "";
    if (act === "unlock") {
      if (await box.unlock(this.secretCells())) await box.openAll(this.secretCells());
      this.refillSecrets();
      return;
    }
    const plain = box.peek(raw);
    if (typeof plain !== "string") return;
    box.touch();
    if (act === "toggle") {
      if (this.revealed.has(raw)) this.revealed.delete(raw);
      else this.revealed.add(raw);
      this.refillSecrets();
    } else if (act === "copy") this.copySecret(plain);
  }

  /** 复制明文，30 秒后从剪贴板清掉 */
  private copySecret(plain: string): void {
    const win = this.root.ownerDocument.defaultView ?? window;
    void win.navigator.clipboard.writeText(plain).then(() => {
      this.host.notice?.(t("encCopied"));
      clearClipboardLater(win, plain);
    });
  }

  /** 锁着（或还没解开）时要编辑加密格子：先解锁、解开，再进编辑（打进来的第一个字留着） */
  private async secretEditLater(p: Pos, keep: boolean, typedText: string): Promise<void> {
    const box = this.host.secrets?.();
    if (!box || !(await box.unlock(this.secretCells()))) return;
    await box.openAll(this.secretCells());
    this.refillSecrets();
    if (this.destroyed || this.editing || !this.sel || this.sel.r !== p.r || this.sel.c !== p.c) return;
    this.input.focus();
    if (typedText) {
      this.input.reset(typedText);
      const end = typedText.length;
      this.input.setSelectionRange(end, end);
      this.startEdit(false);
    } else if (keep) this.startEdit(true);
  }

  /**
   * 加密格子提交：空的照常写（plain）；明文没变不写（same）；变了加密后再写（async，加密好了自己写回）。
   * 加密的时候表格被别处改了这一格，就不写（提示重新输入）
   */
  private secretCommit(p: Pos, text: string, leaving = false): "plain" | "same" | "async" {
    const raw = this.table.cells[p.r][p.c];
    if (!text) return "plain";
    const before = isSealed(raw) ? this.host.secrets?.()?.peek(raw) : raw;
    if (before === text) return isSealed(raw) ? "same" : "plain";
    const box = this.host.secrets?.();
    if (!box) {
      this.host.notice?.(t("encNoHost"));
      return "same";
    }
    const base = this.table;
    // 换笔记、拆掉时：this.table 之后可能是另一张表了，按这一刻最新的那张算
    const last = leaving ? (this.pending ?? base) : null;
    void (async () => {
      if (!box.unlocked && !(await box.unlock(this.secretCells()))) {
        this.host.notice?.(t("encNotSaved"));
        return;
      }
      const sealed = await box.seal(text);
      const cur = last ?? this.table;
      // 等的时候表格在别处改了（撤销、外部改文件）：行列挪了就跟过去，这一格自己被改了就不覆盖
      const at = cur === base ? p : relocate(base, cur, p);
      if (!at || cur.cells[at.r]?.[at.c] !== raw || colTypeOf(cur, at.c)?.t !== colTypeOf(base, p.c)?.t) {
        this.host.notice?.(t("encChanged"));
        return;
      }
      if (last || this.destroyed) {
        this.handOver(normalize(editCell(cur, at.r, at.c, sealed)), cur, () => this.host.notice?.(t("encChanged")));
        return;
      }
      p = at;
      if (this.revealed.has(raw)) this.revealed.add(sealed);
      const next = normalize(editCell(cur, p.r, p.c, sealed));
      this.table = next;
      if (!(this.editing && this.sel?.r === p.r && this.sel?.c === p.c)) this.restoreContent(p);
      this.host.onChange(next, cur);
    })();
    return "async";
  }

  /** 改动带着加密列里的新明文：解锁、加密好再写回（base 是改之前的表，等的时候表又变了就不写） */
  private async sealThenApply(base: Table, next: Table, sel?: Pos): Promise<void> {
    const box = this.host.secrets?.();
    if (!box) {
      this.host.notice?.(t("encNoHost"));
      return;
    }
    if (!(await box.unlock([...this.secretCells(), ...secretCellsOf(next).map((x) => x[2])]))) {
      this.host.notice?.(t("encNotSaved"));
      return;
    }
    const sealed = await sealTable(next, box);
    if (this.destroyed) return;
    if (this.table !== base) {
      this.host.notice?.(t("encChanged"));
      return;
    }
    this.applyNow(sealed, sel);
  }

  /** 普通列改成加密列：已有的内容全部加密 */
  private async toSecretCol(c: number, p: Pos): Promise<void> {
    const box = this.host.secrets?.();
    if (!box) return;
    if (this.editing) this.commit();
    const base = this.table;
    if (!(await box.unlock(secretCellsOf(setColKind(base, c, "enc")).map((x) => x[2])))) return;
    const sealed = await sealTable(setColKind(base, c, "enc"), box);
    if (this.destroyed || this.table !== base) return;
    this.applyNow(normalize(sealed), p);
  }

  /** 加密列改成别的类型：问一下，解密成明文写回 */
  private async fromSecretCol(c: number, kind: ColKind, p: Pos): Promise<void> {
    const box = this.host.secrets?.();
    if (this.editing) this.commit();
    const base = this.table;
    const cells = secretCellsOf(base).filter(([, cc, v]) => cc === c && v.trim() && isSealed(v));
    if (cells.length) {
      if (!box || !this.host.confirm || !(await this.host.confirm(t("encDecryptConfirm"), t("encDecryptOk")))) return;
      if (!(await box.unlock(cells.map((x) => x[2])))) return;
      await box.openAll(cells.map((x) => x[2]));
      if (cells.some(([, , v]) => typeof box.peek(v) !== "string")) {
        this.host.notice?.(t("encForeignAbort"));
        return;
      }
    }
    if (this.destroyed || this.table !== base) return;
    let n = base;
    for (const [r, cc, v] of cells) n = editCell(n, r, cc, box?.peek(v) ?? v);
    this.applyNow(normalize(this.withKind(n, c, kind)), p);
  }

  /** 列菜单里加密列的几项：加密还没加密的格子、锁定 */
  private secretColItems(c: number): MenuItem[] {
    if (colTypeOf(this.table, c)?.t !== "enc") return [];
    const box = this.host.secrets?.();
    const items: MenuItem[] = [];
    const base = this.table;
    if (box && secretCellsOf(base).some(([, cc, v]) => cc === c && v.trim() && !isSealed(v)))
      items.push({
        title: t("encSealCol"),
        icon: "lock",
        disabled: !!this.host.readonly,
        run: () =>
          void (async () => {
            if (!(await box.unlock(this.secretCells()))) return;
            const sealed = await sealTable(base, box);
            if (!this.destroyed && this.table === base) this.applyNow(normalize(sealed), this.sel ?? undefined);
          })(),
      });
    if (box?.unlocked) items.push({ title: t("encLock"), icon: "lock-keyhole", run: () => box.lock() });
    return items;
  }

  /** 格子元素；落在合并区域里的取左上角那格 */
  private cellEl(p: Pos): HTMLElement | null {
    return this.grid[p.r]?.[p.c] ?? null;
  }

  /** 落在合并区域里的位置换成左上角 */
  private canon(p: Pos): Pos {
    const m = mergeAt(this.table, p.r, p.c);
    return m ? { r: m.r1, c: m.c1 } : p;
  }

  /** 选区矩形（碰到的合并区域整块算进来）；没选中是 null */
  private rangeRect(): Rect | null {
    if (!this.sel) return null;
    const a = this.anchor ?? this.sel;
    let r: Rect = { r1: Math.min(a.r, this.sel.r), c1: Math.min(a.c, this.sel.c), r2: Math.max(a.r, this.sel.r), c2: Math.max(a.c, this.sel.c) };
    if (this.lineSel && this.anchor) return r;
    for (let grew = true; grew; ) {
      grew = false;
      for (const m of merges(this.table)) {
        const hit = m.r1 <= r.r2 && r.r1 <= m.r2 && m.c1 <= r.c2 && r.c1 <= m.c2;
        if (hit && (m.r1 < r.r1 || m.c1 < r.c1 || m.r2 > r.r2 || m.c2 > r.c2)) {
          r = { r1: Math.min(r.r1, m.r1), c1: Math.min(r.c1, m.c1), r2: Math.max(r.r2, m.r2), c2: Math.max(r.c2, m.c2) };
          grew = true;
        }
      }
    }
    return r;
  }

  /** (r, c) 是不是画出来的那一格（合并格看它左上角那一行、看得见的第一列） */
  private isShownAnchor(r: number, c: number): boolean {
    const m = mergeAt(this.table, r, c);
    if (!m) return true;
    return m.r1 === r && (this.visSpan(m.c1, m.c2)?.[0] ?? m.c1) === c;
  }

  /** 这片里看得见的列 */
  private rangeVisCols(r: Rect): number[] {
    const hid = this.hiddenSet();
    const out: number[] = [];
    for (let c = r.c1; c <= r.c2; c++) if (!hid.has(c)) out.push(c);
    return out;
  }

  /** 选了不止一格（一整块合并的格子算一格） */
  private isMulti(): boolean {
    const r = this.rangeRect();
    if (!r || (r.r1 === r.r2 && r.c1 === r.c2)) return false;
    const m = mergeAt(this.table, r.r1, r.c1);
    return !(m && m.r1 === r.r1 && m.c1 === r.c1 && m.r2 === r.r2 && m.c2 === r.c2);
  }

  /** 选区里的所有格子（含被合并盖住的） */
  private rangeCells(): Pos[] {
    const r = this.rangeRect();
    if (!r) return [];
    const out: Pos[] = [];
    // 隐藏的列不算（看不见的格子不清空、不设颜色）；横跨到看得见的列的合并格整块算
    const hid = this.hiddenSet();
    for (let i = r.r1; i <= r.r2; i++) for (let j = r.c1; j <= r.c2; j++) if (!hid.has(j) || this.shownAt(i, j)) out.push({ r: i, c: j });
    return out;
  }

  /** 选区（或选中的一格）在滚动容器里的位置 */
  private selBox(): { x: number; y: number; w: number; h: number } | null {
    const r = this.rangeRect();
    if (!r) return null;
    // 按行、列的实际位置算（不按格子拼）：碰到合并格时框的形状也对
    const top = this.lineBox(r.r1, true);
    const bottom = this.lineBox(r.r2, true);
    // 两头是隐藏的列：按选区里看得见的头尾两列量
    const vs = this.visSpan(r.c1, r.c2);
    if (!vs) return null;
    const c1 = this.lineBox(vs[0], false);
    const c2 = this.lineBox(vs[1], false);
    // 从右到左的表格第一列在右边：两头按屏幕上的左右取
    const left = { a: Math.min(c1.a, c2.a) };
    const right = { b: Math.max(c1.b, c2.b) };
    if (bottom.b > top.a && right.b > left.a) {
      const base = this.scroller.getBoundingClientRect();
      const k = this.scale();
      return { x: (left.a - base.left) / k + this.scroller.scrollLeft, y: (top.a - base.top) / k + this.scroller.scrollTop, w: (right.b - left.a) / k, h: (bottom.b - top.a) / k };
    }
    let box: { l: number; t: number; r: number; b: number } | null = null;
    for (const el of Array.from(this.tableEl.querySelectorAll<HTMLElement>(".ggt-cell"))) {
      const er = Number(el.dataset.r);
      const ec = Number(el.dataset.c);
      if (er < r.r1 || er > r.r2 || ec < r.c1 || ec > r.c2) continue;
      const b = el.getBoundingClientRect();
      box = box ? { l: Math.min(box.l, b.left), t: Math.min(box.t, b.top), r: Math.max(box.r, b.right), b: Math.max(box.b, b.bottom) } : { l: b.left, t: b.top, r: b.right, b: b.bottom };
    }
    if (!box) return null;
    const base = this.scroller.getBoundingClientRect();
    const k = this.scale();
    return { x: (box.l - base.left) / k + this.scroller.scrollLeft, y: (box.t - base.top) / k + this.scroller.scrollTop, w: (box.r - box.l) / k, h: (box.b - box.t) / k };
  }

  /**
   * 填充柄放在选区右下角；没选中、在编辑、只读时不显示。
   * 手指点的时候也不显示：触屏上多选改成长按格子后拖动，右下角的小圆点难按、和调列宽的把手挤在一起（群友在路上）。
   * 鼠标、手写笔照旧有
   */
  private placeFill(): void {
    const box = !this.editing && !this.host.readonly && !this.folded() && !this.touched ? this.selBox() : null;
    this.fillHandle.classList.toggle("is-shown", !!box);
    // 从右到左的表格放在左下角（选区的结尾那个角）
    if (box) this.fillHandle.setAttribute("style", `left:${this.rtl ? box.x - 4 : box.x + box.w - 4}px;top:${box.y + box.h - 4}px`);
  }

  /** 十字高亮：悬停模式下鼠标所在的格子，否则（或鼠标不在表格上）选中的格子 */
  private crossAt: Pos | null = null;

  /**
   * 十字高亮（设置里开，data-cross = select / hover）：把那一格所在的整行、整列铺一层淡色，看大表不串行。
   * 合并格按它占的范围算；那一格自己铺得更深一点（选中框照旧）
   */
  private markCross(): void {
    for (const el of this.crossed) el.classList.remove("is-cross", "is-cross-focus");
    this.crossed = [];
    const hide = () => {
      for (const b of this.crossBands) b.classList.remove("is-shown");
    };
    const mode = this.root.dataset.cross;
    if (mode !== "select" && mode !== "hover") return hide();
    const p = (mode === "hover" ? this.crossAt : null) ?? this.sel;
    if (!p || !this.grid[p.r]?.[p.c]) return hide();
    const m = mergeAt(this.table, p.r, p.c);
    const r1 = m?.r1 ?? p.r;
    const r2 = m?.r2 ?? p.r;
    const c1 = m?.c1 ?? p.c;
    const c2 = m?.c2 ?? p.c;
    // 位置都按滚动容器里的坐标算（和选区框一样），横向滚动时跟着表格走
    const base = this.scroller.getBoundingClientRect();
    const k = this.scale();
    const tb = this.tableEl.getBoundingClientRect();
    const x = (v: number) => (v - base.left) / k + this.scroller.scrollLeft;
    const y = (v: number) => (v - base.top) / k + this.scroller.scrollTop;
    const top = y(this.lineBox(r1, true).a);
    const bottom = y(this.lineBox(r2, true).b);
    const vs = this.visSpan(c1, c2) ?? [c1, c2];
    const left = x(this.lineBox(vs[0], false).a);
    const right = x(this.lineBox(vs[1], false).b);
    const tl = x(tb.left);
    const tr = x(tb.right);
    const tt = y(tb.top);
    const tbm = y(tb.bottom);
    // 冻结标题列：色带在冻结的格子底下（不盖住吸顶的表头、滚过来的格子），冻结那几格自己加样式；
    // 竖的色带不伸进冻结列底下
    const frozen = this.root.classList.contains("is-freeze");
    let colLeft = left;
    let colRight = right;
    if (frozen) {
      const fz = this.displayedFrozen;
      const fw = this.frozenWidth() / k;
      // 从右到左时冻结列贴在右边：竖的色带右端不伸进它底下
      if (this.rtl) colRight = Math.min(right, x(base.right) - fw);
      else colLeft = Math.max(left, this.scroller.scrollLeft + fw);
      const own = this.grid[r1]?.[c1];
      const add = (el: HTMLElement | undefined) => {
        if (!el || el === own || !el.classList.contains("is-frozen") || this.crossed.includes(el)) return;
        el.classList.add("is-cross");
        this.crossed.push(el);
      };
      for (let r = r1; r <= r2; r++) for (let c = 0; c < fz; c++) add(this.grid[r]?.[c]);
      // 高亮的正是冻结的列：竖的整列只能逐格加（少见）
      for (let c = c1; c <= Math.min(c2, fz - 1); c++) for (let r = 0; r < this.grid.length; r++) add(this.grid[r]?.[c]);
      // 那一格自己在冻结列里：色块会被它盖住，给格子自己加样式
      if (own?.classList.contains("is-frozen")) {
        own.classList.add("is-cross-focus");
        this.crossed.push(own);
      }
    }
    const ownFrozen = frozen && !!this.grid[r1]?.[c1]?.classList.contains("is-frozen");
    const rects: [number, number, number, number][] = [
      [tl, top, left - tl, bottom - top],
      [right, top, tr - right, bottom - top],
      [colLeft, tt, colRight - colLeft, top - tt],
      [colLeft, bottom, colRight - colLeft, tbm - bottom],
      ownFrozen ? [0, 0, 0, 0] : [left, top, right - left, bottom - top],
    ];
    rects.forEach(([bx, by, bw, bh], i) => {
      const band = this.crossBands[i];
      const show = bw > 0.5 && bh > 0.5;
      band.classList.toggle("is-shown", show);
      if (show) band.setAttribute("style", `left:${bx}px;top:${by}px;width:${bw}px;height:${bh}px`);
    });
  }

  private markSel(): void {
    // 先把格子上的样式全改完、输入框挪好，再统一读位置摆浮层：大表格里每次「改了再读」都要整张表重排一遍
    for (const el of this.marked) el.classList.remove("is-selected", "is-sel-head", "is-in-range");
    this.marked = [];
    const multi = this.isMulti();
    this.root.classList.toggle("has-range", multi);
    const r = multi ? this.rangeRect() : null;
    // 选区里的格子都标上（合并格只标一次）：只走选区这一片，不扫全表
    let any = false;
    if (r) {
      const seen = new Set<HTMLElement>();
      for (let i = r.r1; i <= r.r2; i++)
        for (let j = r.c1; j <= r.c2; j++) {
          const el = this.grid[i]?.[j];
          if (!el || seen.has(el)) continue;
          seen.add(el);
          // 整行 / 整列选中时选区不往外扩：左上角不在选区里的合并格不算
          if (Number(el.dataset.r) < r.r1 || Number(el.dataset.c) < r.c1) continue;
          el.classList.add("is-in-range");
          this.marked.push(el);
          any = true;
        }
    }
    const cell = this.sel && this.cellEl(this.sel);
    if (cell && this.sel) {
      cell.classList.add("is-selected");
      this.marked.push(cell);
      const head = headRows(this.table);
      // 选了一片时不标表头（以前标了再用 CSS 把背景图清掉，连 strict 表头自己的灰底一起清没了）
      const headCell = !multi && this.sel.r >= head ? this.cellEl({ r: head - 1, c: this.sel.c }) : null;
      if (headCell) {
        headCell.classList.add("is-sel-head");
        this.marked.push(headCell);
      }
      // 看不见的输入框放进选中的格子里：打字、组字从这里开始
      if (this.input.el.parentElement !== cell) cell.appendChild(this.input.el);
    } else this.input.detach();
    this.rangeAny = any;
    // 还没画出第一帧（刚建好）：先不读位置，交给第一帧的 update 摆。大表格这时读一次位置就要整张表排一遍（2 万格约 0.15 秒），
    // 接着 update 改完吸顶的 class 又得再排一遍
    if (!this.laidOut) return;
    this.placeSelOverlays();
  }

  /** 第一帧的 update 跑过以后才读位置摆浮层（见 markSel） */
  private laidOut = false;
  private rangeAny = false;

  /** markSel 的后半段：只读位置、摆选区框、填充柄、手柄这些浮层 */
  private placeSelOverlays(): void {
    const any = this.rangeAny;
    const sb = any ? this.selBox() : null;
    this.rangeBox.classList.toggle("is-shown", !!sb);
    if (sb) this.rangeBox.setAttribute("style", `left:${sb.x}px;top:${sb.y}px;width:${sb.w}px;height:${sb.h}px`);
    this.rangeBox.classList.toggle("is-under-frozen", !!sb && this.root.classList.contains("is-freeze") && (this.rangeRect()?.c1 ?? 0) >= this.displayedFrozen);
    // 选区包含表头行：表头格子层级比选区框高（吸顶要盖住正文），框要提到表头上面，不然选中表头看不到框
    this.rangeBox.classList.toggle("is-over-head", !!sb && (this.rangeRect()?.r1 ?? (this.sel?.r ?? 1)) < headRows(this.table));
    this.markCross();
    this.placeStats();
    // 没选中（点到表格外面、Esc）也要走一遍：把填充柄收起来，不然右下角的小方块留在原处
    this.placeFill();
    this.placeHandles();
    this.placeTouchResize();
    this.placeTouchRowResize();
    this.hideImgHandle();
  }

  // ---------- 选中、编辑 ----------

  /** extend：保留选区的另一头（Shift、拖选），否则只选这一格 */
  private setSel(p: Pos | null, focus: boolean, extend = false): void {
    if (this.editing) this.commit();
    // 保存时换上了别处改过的表，行列可能变少了
    if (p) p = { r: Math.min(p.r, rowCount(this.table) - 1), c: Math.min(p.c, colCount(this.table) - 1) };
    // 搜索着只能选一格：选一片会跨过藏起来的行（复制、清空、填充都会带上它们）
    if (this.shown) extend = false;
    if (this.shown && p && !this.shown.has(p.r)) return;
    this.lineSel = false;
    if (this.deleteArmed) {
      this.deleteArmed = false;
      this.root.classList.remove("is-delete-armed");
    }
    if (extend && this.sel && p) this.anchor = this.anchor ?? this.sel;
    else this.anchor = null;
    this.sel = p && this.canon(p);
    if (p) markActive(this);
    if (this.anchor && this.sel && this.anchor.r === this.sel.r && this.anchor.c === this.sel.c) this.anchor = null;
    this.markSel();
    if (p && focus && !this.host.readonly) {
      this.input.reset("");
      this.input.focus();
      const el = this.cellEl(p);
      el?.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (el) this.revealPastFrozen(el);
      this.host.onFocus?.();
    }
  }

  /** 进入编辑：keep 为 true 在原内容上改，否则从输入框里已经打进去的字开始 */
  private startEdit(keep: boolean): void {
    if (!this.sel || this.host.readonly) return;
    const cell = this.cellEl(this.sel);
    if (!cell) return;
    // 计算列的格子是公式算出来的：不进编辑（打进来的字也不要），提示去列菜单改公式
    if (isFxCell(this.table, this.sel.r, this.sel.c)) {
      this.input.reset("");
      if (Date.now() - this.fxNoticeAt > 1500) {
        this.fxNoticeAt = Date.now();
        this.host.notice?.(t("fxLocked"));
      }
      return;
    }
    // 加密列：要先解锁、解开这一格；编辑框里是明文，提交时再加密
    let plain: string | null = null;
    if (this.isSecretCell(this.sel)) {
      const raw = this.table.cells[this.sel.r][this.sel.c];
      const box = this.host.secrets?.() ?? null;
      const typedText = keep ? "" : this.input.value;
      if (!box) {
        this.input.reset("");
        this.host.notice?.(t("encNoHost"));
        return;
      }
      if (isSealed(raw)) {
        const v = box.peek(raw);
        if (v === undefined) {
          this.input.reset("");
          void this.secretEditLater(this.sel, keep, typedText);
          return;
        }
        if (v === null) {
          this.input.reset("");
          this.host.notice?.(t("encForeign"));
          return;
        }
        plain = v;
      } else if (!box.unlocked) {
        // 还没加密的明文格子：改完要加密，也得先解锁
        this.input.reset("");
        void this.secretEditLater(this.sel, keep, typedText);
        return;
      }
      box.touch();
    }
    if (this.anchor) {
      this.anchor = null;
      this.markSel();
    }
    this.editing = true;
    this.drafts = null;
    this.typed = false;
    this.suggestDone = null;
    cell.classList.add("is-editing");
    this.fillHandle.classList.remove("is-shown");
    this.showMobileBar();
    if (keep) {
      this.input.reset(plain ?? shownText(this.table, this.sel.r, this.sel.c));
      const end = this.input.value.length;
      this.input.setSelectionRange(end, end);
    }
    if (!this.input.hasFocus()) this.input.focus();
    this.autosize();
    this.updateSuggest();
    this.host.onFocus?.();
  }

  /**
   * 编辑框跟着内容长高：格子里的内容区换成编辑框里的原文（看不见），编辑框盖在上面，
   * 格子按这段原文的高度排版，不用量高度、设内联样式
   */
  private autosize(): void {
    const content = this.sel && this.cellEl(this.sel)?.querySelector<HTMLElement>(".ggt-content");
    if (!content) return;
    content.classList.remove("is-empty");
    content.textContent = this.input.sizingText() + "\u200b";
    // 折行了行就变高：十字高亮的那条跟着重算，不然只盖住第一行
    this.refreshCross();
  }

  private refreshCross(): void {
    if (this.crossBands.some((b) => b.classList.contains("is-shown"))) this.markCross();
  }

  /** 编辑结束：内容区换回渲染好的样子 */
  private restoreContent(p: Pos): void {
    const content = this.cellEl(p)?.querySelector<HTMLElement>(".ggt-content");
    if (content) this.fillCell(content, p.r, p.c, shownText(this.table, p.r, p.c));
    this.refreshCross();
  }

  /** 编辑框里的文字存进这一格时的样子（首尾换行、空白怎么处理见 finishCellText） */
  private finishedText(p: Pos): string {
    const shown = shownText(this.table, p.r, p.c);
    const secret = this.isSecretCell(p);
    const before = secret && isSealed(shown) ? (this.host.secrets?.()?.peek(shown) ?? shown) : shown;
    // 普通列里单独加密的格子也去掉：不然复制密码会带上换行
    const keepBreaks = !secret && (p.r < headRows(this.table) || colKindOf(this.table, p.c) === "text");
    return finishCellText(this.input.value, before, keepBreaks);
  }

  /** 编辑完：内容变了就交给宿主 */
  private commit(): void {
    this.closeSuggest();
    this.hideFormatBar();
    this.hideMobileBar();
    if (!this.editing || !this.sel) return;
    const p = this.sel;
    this.editing = false;
    this.cellEl(p)?.classList.remove("is-editing");
    const raw = this.input.value;
    const caret = this.input.selectionEnd;
    const text = this.smartDate(p, this.finishedText(p));
    this.lastCaret = text === raw ? { r: p.r, c: p.c, pos: caret, text } : null;
    this.input.reset("");
    // 加密列：明文没变就不写；变了先加密（异步），加密好了再写回。文件里不出现明文
    const secret = this.isSecretCell(p) ? this.secretCommit(p, text) : "plain";
    if (secret !== "plain") {
      const pending = this.pending;
      this.pending = null;
      if (pending) this.adopt(pending, p);
      else this.restoreContent(p);
      return;
    }
    const edited = editCell(this.table, p.r, p.c, text);
    const pending = this.pending;
    if (pending && edited !== this.table) {
      const m = this.withEdit(p, text);
      this.pending = null;
      const next = m ? normalize(m.table) : pending;
      if (m) this.sel = m.pos;
      else this.giveBack(text);
      if (m?.both) this.host.notice?.(t("mergedBoth"));
      this.table = next;
      this.render();
      if (next !== pending) this.host.onChange(next, pending);
      return;
    }
    this.pending = null;
    const next = edited === this.table ? edited : normalize(edited);
    if (next !== this.table) {
      const prev = this.table;
      this.table = next;
      // 合计行、状态列、计算列：别的格子也可能跟着变，整张重画
      if (hasTotal(next) || next.meta.opts?.some(Boolean) || next.meta.fx?.some(Boolean)) this.render();
      else this.restoreContent(p);
      this.host.onChange(next, prev);
    } else if (pending) this.adopt(pending, p);
    else this.restoreContent(p);
  }

  /**
   * 日期列里改过的一格：整格是 1/5、2026年1月5日、20260105、今天 这类写法时，换成这一列的写法（日记链接列写成 [[日记]]）。
   * 这次没打过字的不动：以前存的「今天」进编辑再按 Enter，不会被换成那一天
   */
  private smartDate(p: Pos, text: string): string {
    const ty = colTypeOf(this.table, p.c);
    if (ty?.t !== "date" || this.host.smartDate?.() === false || !text || !this.typed) return text;
    if (p.r < headRows(this.table) || (hasTotal(this.table) && p.r === rowCount(this.table) - 1) || formulaOf(this.table, p.c)) return text;
    const now = new Date();
    const v = parseLooseDate(text, { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() });
    if (!v) return text;
    const daily = ty.f === "link" ? this.dailyNote() : null;
    return writeDate(v, ty.f, daily ? (x) => daily.name(x) : undefined);
  }

  private cancel(): void {
    this.closeSuggest();
    this.hideFormatBar();
    this.hideMobileBar();
    if (!this.editing || !this.sel) return;
    this.editing = false;
    this.cellEl(this.sel)?.classList.remove("is-editing");
    this.input.reset("");
    if (this.pending) {
      this.table = this.pending;
      this.pending = null;
      this.render();
    } else this.restoreContent(this.sel);
  }

  /** 换一张表，选区原样留着（批量设底色、对齐之后可以接着操作） */
  private applyKeepRange(next: Table): void {
    const anchor = this.anchor;
    this.apply(next, this.sel ?? undefined);
    if (anchor) {
      this.anchor = anchor;
      this.markSel();
    }
  }

  /** 换一张表并交给宿主，选中挪到 sel */
  private apply(nextRaw: Table, sel?: Pos): void {
    if (this.editing) this.commit();
    const next = nextRaw === this.table ? nextRaw : normalize(nextRaw);
    if (next === this.table) return;
    // 搜索着：藏起来的行一个字都不改、行列数不变，不然会改到看不见的内容（插删行列、排序、填充、多格粘贴）
    if (this.shown && !safeWhileFiltered(this.table, next, this.shown)) {
      this.host.notice?.(t("whyFiltering"));
      return;
    }
    // 粘贴、填充这类改动往加密列里放了新的明文：先加密再写，文件里不出现明文
    if (freshPlain(this.table, next)) {
      void this.sealThenApply(this.table, next, sel);
      return;
    }
    this.applyNow(next, sel);
  }

  /** 写回一张已经整理好（normalize 过、加密列都是密文）的表 */
  private applyNow(next: Table, sel?: Pos): void {
    if (next === this.table) return;
    const prev = this.table;
    this.table = next;
    if (sel) this.sel = sel;
    if (this.shown && prev.meta.hide?.join() !== next.meta.hide?.join()) this.refilter(prev);
    this.render();
    this.host.onChange(next, prev);
    if (sel) this.setSel(this.sel, true);
  }

  /** 方向键、Tab、Enter 走格；extend 是 Shift+方向键扩大选区。从合并的格子出发时从它的边上走出去 */
  private move(dr: number, dc: number, wrap = false, extend = false): void {
    if (!this.sel) return;
    // 折着时藏着的行走不进去
    const rows = this.shownRows();
    const cols = colCount(this.table);
    const hid = this.hiddenSet();
    const vis = visibleCols(this.table);
    const m = mergeAt(this.table, this.sel.r, this.sel.c);
    let { r, c } = this.sel;
    if (m) {
      if (dr > 0) r = m.r2;
      if (dc > 0) c = m.c2;
    }
    // 左右走跳过隐藏的列；走到头外面全是隐藏的列，就停在原地
    const step = (from: number): number => {
      let x = from + dc;
      while (dc && x >= 0 && x < cols && hid.has(x)) x += dc;
      return x;
    };
    if (extend && !this.shown) {
      const nr = Math.max(0, Math.min(rows - 1, r + dr));
      let nc = step(c);
      if (nc < 0 || nc >= cols) nc = c;
      this.setSel({ r: nr, c: nc }, true, true);
      return;
    }
    const c0 = c;
    c = step(c);
    if (wrap && c >= cols) {
      c = vis[0] ?? 0;
      r++;
    } else if (wrap && c < 0) {
      c = vis[vis.length - 1] ?? cols - 1;
      r--;
    } else if (c < 0 || c >= cols) c = c0;
    r += dr;
    // 搜索着：跳过藏起来的行
    if (this.shown) {
      const step = dr < 0 ? -1 : 1;
      while (r >= 0 && r < rows && !this.shown.has(r)) r += step;
    }
    if (r < 0) {
      this.setSel(null, false);
      this.host.onLeave?.("above");
      return;
    }
    if (r >= rows) {
      if (wrap && !this.folded() && !this.shown) {
        // 最后一格按 Tab：加一行，和飞书、Notion 一样
        this.apply(insertRow(this.table, rows), { r: rows, c: vis[0] ?? 0 });
        return;
      }
      this.setSel(null, false);
      this.host.onLeave?.("below");
      return;
    }
    this.setSel({ r, c: this.landCol(r, Math.max(0, Math.min(cols - 1, c))) }, true);
  }

  /**
   * 这一格画出来了没有：隐藏的列不画，除非它在横跨到看得见的列的合并格里（那块画在看得见的列上）
   */
  private shownAt(r: number, c: number): boolean {
    const hid = this.hiddenSet();
    if (!hid.has(c)) return true;
    const m = mergeAt(this.table, r, c);
    if (!m) return false;
    for (let j = m.c1; j <= m.c2; j++) if (!hid.has(j)) return true;
    return false;
  }

  /** 上下走到隐藏的列里（从横跨隐藏列的合并格往下走）：换成右边（没有就左边）最近的看得见的列 */
  private landCol(r: number, c: number): number {
    if (this.shownAt(r, c)) return c;
    const vis = visibleCols(this.table);
    return vis.find((x) => x > c) ?? vis.filter((x) => x < c).pop() ?? c;
  }

  /** 隐藏的列（按表格对象记一份，表没换就不重算） */
  private hidCache: { t: Table; set: Set<number> } | null = null;
  private hiddenSet(): Set<number> {
    if (this.hidCache?.t !== this.table) this.hidCache = { t: this.table, set: new Set(hiddenCols(this.table)) };
    return this.hidCache.set;
  }

  /** c1～c2 里看得见的第一列和最后一列（选区框、十字高亮按它们量位置）；都藏着是 null */
  private visSpan(c1: number, c2: number): [number, number] | null {
    const hid = this.hiddenSet();
    let a = c1;
    let b = c2;
    while (a <= c2 && hid.has(a)) a++;
    while (b >= c1 && hid.has(b)) b--;
    return a <= b ? [a, b] : null;
  }

  // ---------- 事件 ----------

  private on<K extends keyof HTMLElementEventMap>(el: HTMLElement | Document, type: K, fn: (ev: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions): void {
    el.addEventListener(type, fn as EventListener, opts);
    this.cleanups.push(() => el.removeEventListener(type, fn as EventListener, opts));
  }

  /** 卡片里的双链、脚注、加密格按钮：和表格格子里一样交给宿主；按下不往外冒（不让外面的编辑器把光标放进来） */
  private bindCards(): void {
    const el = this.cardsEl;
    this.on(el, "pointerdown", (ev) => ev.stopPropagation());
    this.on(el, "mousedown", (ev) => ev.stopPropagation());
    this.on(el, "click", (ev) => {
      const target = ev.target as HTMLElement;
      if (handleInternalLinkClick(ev, this.host.openLink ? (h, e) => this.host.openLink?.(h, e) : undefined) !== "none") return;
      const fn = target.closest<HTMLElement>(".ggt-fn");
      if (fn && this.host.openFootnote && Number.isFinite(Number(fn.dataset.fn))) {
        ev.preventDefault();
        ev.stopPropagation();
        return this.host.openFootnote(Number(fn.dataset.fn), fn.dataset.fnId ?? null, ev);
      }
      const btn = target.closest<HTMLElement>(".ggt-secret-btn");
      const val = btn?.closest<HTMLElement>(".ggt-card-val");
      if (btn && val) {
        ev.preventDefault();
        ev.stopPropagation();
        void this.secretButton(btn.dataset.act ?? "", { r: Number(val.dataset.r), c: Number(val.dataset.c) });
        return;
      }
      // 卡片里单击图片（封面、字段里的都算）：看大图，卡片里所有图按卡片顺序排成一组（#38 Bin-T）。
      // 卡片只读，单击没有别的用途；拦住冒泡，阅读视图里 Obsidian 自带的看图不再叠一层
      const img = target.closest<HTMLImageElement>(".ggt-card-val img");
      if (img) {
        ev.preventDefault();
        ev.stopPropagation();
        this.openLightbox(img, [...el.querySelectorAll<HTMLImageElement>(".ggt-card-val img")]);
      }
    });
    this.on(el, "auxclick", (ev) => {
      handleInternalLinkAuxClick(ev, this.host.openLink ? (h, e) => this.host.openLink?.(h, e) : undefined);
    });
    this.on(el, "mouseover", (ev) => {
      const link = (ev.target as HTMLElement).closest<HTMLAnchorElement>("a.internal-link");
      const target = internalLinkHref(link);
      if (link && target) this.host.hoverLink?.(ev, target, link);
      const fn = (ev.target as HTMLElement).closest<HTMLElement>(".ggt-fn");
      if (fn) this.host.hoverFootnote?.(fn, ev);
    });
    this.on(el, "mouseout", (ev) => {
      const fn = (ev.target as HTMLElement).closest<HTMLElement>(".ggt-fn");
      if (fn && !fn.contains(ev.relatedTarget as Node | null)) this.host.hoverFootnote?.(null);
    });
    this.on(this.viewBtn, "pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    this.on(this.viewBtn, "click", (ev) => {
      ev.preventDefault();
      this.setView(true);
    });
  }

  /** 输入框的事件交给编辑器（换输入框以后也要重新接） */
  private bindInput(): void {
    const doc = this.root.ownerDocument;
    this.input.bind({
      keydown: (ev) => this.onKey(ev),
      copy: (ev) => this.onCopy(ev, false),
      cut: (ev) => this.onCopy(ev, true),
      paste: (ev) => this.onPaste(ev),
      input: () => {
        if (!this.editing) this.startEdit(false);
        else this.autosize();
        this.typed = true;
        this.updateSuggest();
        this.updateFormatBar();
      },
      // 编辑时选中文字：浮出格式栏
      select: () => this.updateFormatBar(),
      compositionstart: () => {
        if (!this.editing) this.startEdit(false);
      },
      blur: () => {
        // 焦点去了别处（不是去开菜单）：编辑中的这一格就此保存
        window.setTimeout(() => {
          if (this.destroyed || this.input.hasFocus()) return;
          if (this.popover && this.popover.contains(doc.activeElement)) return;
          if (this.editing) this.commit();
        }, 0);
      },
    });
  }

  /** 设置改了「所见即所得」：换一种输入框（正在编辑的这一格先保存） */
  private refreshInput(): void {
    const rich = !!this.host.richEdit?.();
    if (rich === this.input instanceof CodeMirrorInput) return;
    const hadFocus = this.input.hasFocus();
    if (this.editing) this.commit();
    this.input.destroy();
    this.input = rich ? new CodeMirrorInput(this.root.ownerDocument) : new TextareaInput(this.root.ownerDocument);
    this.bindInput();
    this.markSel();
    if (hadFocus && this.sel) this.input.focus();
  }

  private bind(): void {
    const doc = this.root.ownerDocument;
    this.on(this.tableEl, "pointerdown", (ev) => {
      this.suppressTouchEndUntil = -Infinity;
      this.suppressClickUntil = -Infinity;
      const target = ev.target as HTMLElement;
      // 手机、平板上编辑着一个空格子时长按：编辑框盖住了整格，按下都落在编辑框上，长按以前只出系统的「粘贴、选择、全选」，
      // 出不来表格菜单（小红书反馈 iPad 上长按空行老是出系统菜单）。空格子没有字可选，长按改成表格菜单；有字的照旧交给系统（放光标、选字）
      if (this.input.contains(target)) {
        if (ev.pointerType === "touch" && this.editing && this.sel && !this.host.readonly && !this.input.value.trim()) {
          this.touched = true;
          this.touchStart(ev, this.sel);
        }
        return;
      }
      // 加密格子的按钮：只认点击（只读时也能用），按下不选格子、不抢焦点
      if (target.closest(".ggt-secret-btn")) {
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      const cell = target.closest<HTMLElement>(".ggt-cell");
      if (!cell || this.host.readonly) return;
      // 点链接、标签：鼠标照常打开不选中；触屏下仅链接允许进入长按判定（轻点仍照常跳转）
      const action = classifyCellPointerDown({
        pointerType: ev.pointerType,
        inLink: !!target.closest(TOUCH_LINK_SELECTOR),
        inInteractive: !!target.closest(".tag, input[type=checkbox], .footnote-link"),
      });
      if (action === "ignore") return;
      const p = { r: Number(cell.dataset.r), c: Number(cell.dataset.c) };
      if (action === "touch-link") return this.touchStart(ev, p, true);
      if (action === "touch-cell") {
        this.touched = true;
        return this.touchStart(ev, p);
      }
      // 下面拦了按下的默认动作，浏览器就不再发 mousedown：Obsidian 的菜单靠它知道点了别处，这里替它收起来（#9）
      this.host.dismissMenus?.();
      // 中键不拦：留给浏览器的中键滚动（按一下出十字光标，移动鼠标往各个方向滚；B 站 bili_70604431418），和 Obsidian 自己的表格一样
      if (ev.button === 1) return;
      ev.preventDefault();
      if (ev.button !== 0) return;
      if (ev.shiftKey && this.sel) {
        this.setSel(p, true, true);
        return;
      }
      const same = this.sel && this.sel.r === p.r && this.sel.c === p.c;
      if (!same || !this.editing) this.setSel(p, true);
      this.dragSelect(ev);
    });
    // 触屏长按链接后松手：拦下紧跟着补发的 click 和 touchend，避免双链/外链被打开跳转
    this.on(
      this.tableEl,
      "click",
      (ev) => {
        if (performance.now() < this.suppressClickUntil) {
          this.suppressClickUntil = -Infinity;
          ev.preventDefault();
          ev.stopPropagation();
          ev.stopImmediatePropagation();
        }
      },
      { capture: true },
    );
    this.on(
      this.tableEl,
      "touchend",
      (ev) => {
        if (shouldSuppressPostLongPress(performance.now(), this.touchPressed, this.suppressTouchEndUntil) && ev.cancelable) {
          this.suppressTouchEndUntil = -Infinity;
          ev.preventDefault();
        }
      },
      { passive: false },
    );
    // 格子里的双链：Obsidian 不管自己渲染出来的链接，点击、悬停预览都要自己接
    this.on(this.tableEl, "click", (ev) => {
      handleInternalLinkClick(ev, this.host.openLink ? (h, e) => this.host.openLink?.(h, e) : undefined, { requireCell: true });
    });
    this.on(this.tableEl, "click", (ev) => {
      const fn = (ev.target as HTMLElement).closest<HTMLElement>(".ggt-fn");
      if (!fn || !fn.closest(".ggt-cell") || !this.host.openFootnote) return;
      const n = Number(fn.dataset.fn);
      if (!Number.isFinite(n)) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.host.openFootnote(n, fn.dataset.fnId ?? null, ev);
    });
    this.on(this.tableEl, "auxclick", (ev) => {
      handleInternalLinkAuxClick(ev, this.host.openLink ? (h, e) => this.host.openLink?.(h, e) : undefined);
    });
    this.on(this.tableEl, "mouseover", (ev) => {
      const link = (ev.target as HTMLElement).closest<HTMLAnchorElement>("a.internal-link");
      const target = internalLinkHref(link);
      if (link && target) this.host.hoverLink?.(ev, target, link);
      const fn = (ev.target as HTMLElement).closest<HTMLElement>(".ggt-fn");
      if (fn?.closest(".ggt-cell")) this.host.hoverFootnote?.(fn, ev);
    });
    this.on(this.tableEl, "mouseout", (ev) => {
      const fn = (ev.target as HTMLElement).closest<HTMLElement>(".ggt-fn");
      if (fn && !fn.contains(ev.relatedTarget as Node | null)) this.host.hoverFootnote?.(null);
    });
    // 加密格子的按钮：解锁、显示 / 隐藏明文、复制明文（只读时也能用）
    this.on(this.tableEl, "click", (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLElement>(".ggt-secret-btn");
      const cell = btn?.closest<HTMLElement>(".ggt-cell");
      if (!btn || !cell) return;
      ev.preventDefault();
      ev.stopPropagation();
      void this.secretButton(btn.dataset.act ?? "", { r: Number(cell.dataset.r), c: Number(cell.dataset.c) });
    });
    // 点勾选框：切换 [ ] / [x]；列表里的待办（- [ ]，渲染出来的勾选框）按第几个改原文
    this.on(this.tableEl, "click", (ev) => {
      const box = (ev.target as HTMLElement).closest<HTMLInputElement>("input.ggt-check, .ggt-content input.task-list-item-checkbox");
      const cell = box?.closest<HTMLElement>(".ggt-cell");
      if (!box || !cell || this.editing) return;
      ev.preventDefault();
      if (this.host.readonly) return;
      const p = { r: Number(cell.dataset.r), c: Number(cell.dataset.c) };
      if (box.classList.contains("ggt-check")) return this.apply(toggleCheck(this.table, p.r, p.c), p);
      const n = [...cell.querySelectorAll<HTMLInputElement>(".ggt-content input.task-list-item-checkbox:not(.ggt-check)")].indexOf(box);
      if (n >= 0) this.apply(toggleTask(this.table, p.r, p.c, n), p);
    });
    // 设置「单击格子直接编辑」：鼠标点一下（不是拖选、没按修饰键）就进编辑。
    // 链接、勾选框、图片、加密按钮各管各的；只读、编辑着、选了一片都不管
    this.on(this.tableEl, "click", (ev) => {
      if (this.root.dataset.clickEdit !== "1" || ev.detail !== 1 || ev.button !== 0) return;
      if (ev.shiftKey || ev.metaKey || ev.ctrlKey || ev.altKey || this.touched) return;
      if (this.editing || this.host.readonly || this.isMulti() || !this.sel) return;
      const target = ev.target as HTMLElement;
      const cell = target.closest<HTMLElement>(".ggt-cell");
      if (!cell || shouldSkipClickEdit(target)) return;
      if (Number(cell.dataset.r) !== this.sel.r || Number(cell.dataset.c) !== this.sel.c) return;
      this.startEdit(true);
      // 光标放在点的地方，不放到最后：想改中间的字点一下就行（B 站衣裳IrKeng）
      if (!this.editing) return;
      const pos = this.input.posAt(ev.clientX, ev.clientY);
      if (pos !== null) this.input.setSelectionRange(pos, pos);
    });
    this.on(this.tableEl, "dblclick", (ev) => {
      const target = ev.target as HTMLElement;
      // 双击格子里的图片：放大看（和原生表格、gogoga Mind Map 一样）；双击别处进入编辑
      const img = !this.editing && target.closest(".ggt-cell") ? target.closest<HTMLImageElement>(".ggt-content img") : null;
      if (img) {
        ev.preventDefault();
        // 脑图节点里的表格：别让画布再把双击当成编辑节点
        ev.stopPropagation();
        this.openLightbox(img);
        return;
      }
      if (target.closest(".ggt-cell") && !this.editing) this.startEdit(true);
    });
    // 只读的表（阅读视图、脑图里只读的节点表格等）单击格子里的图片：看大图，带这张表的图片组。
    // 单击在只读时没有别的用途；拦住冒泡，阅读视图里 Obsidian 自带的看图不再叠一层。包在链接里的图按链接走；
    // 按下后拖动过的不算（拖画布、拖选文字从图片上开始）
    let down: { x: number; y: number } | null = null;
    this.on(this.tableEl, "pointerdown", (ev) => {
      down = { x: ev.clientX, y: ev.clientY };
    });
    this.on(this.tableEl, "click", (ev) => {
      if (!this.host.readonly || ev.button !== 0) return;
      const target = ev.target as HTMLElement;
      const img = target.closest(".ggt-cell") ? target.closest<HTMLImageElement>(".ggt-content img") : null;
      if (!img || img.closest("a") || (down && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 6)) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.openLightbox(img);
    });
    // 右键格子里的图片、双链：弹出 Obsidian 原生的菜单（只读的表也弹，只是不能从格子里删图）
    this.on(this.tableEl, "contextmenu", (ev) => {
      const target = ev.target as HTMLElement;
      const cellEl = target.closest<HTMLElement>(".ggt-cell");
      if (!cellEl || (this.editing && this.input.contains(target))) return;
      if (shouldSuppressTouchContextMenu(performance.now(), this.touchActive, this.longPressAt, ev.pointerType)) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        return;
      }
      const p = { r: Number(cellEl.dataset.r), c: Number(cellEl.dataset.c) };
      const img = target.closest<HTMLImageElement>(".ggt-content img");
      if (img && this.host.imageMenu) {
        ev.preventDefault();
        ev.stopPropagation();
        const link = img.closest<HTMLElement>(".internal-embed")?.getAttribute("src") ?? null;
        this.host.imageMenu(ev, img, link, link && !this.host.readonly ? () => this.removeEmbed(p, link) : null);
        return;
      }
      const a = target.closest<HTMLAnchorElement>(".ggt-content a.internal-link");
      const href = internalLinkHref(a);
      if (a && href && this.host.linkMenu) {
        ev.preventDefault();
        ev.stopPropagation();
        this.host.linkMenu(ev, href);
      }
    }, { capture: true });
    this.on(this.tableEl, "contextmenu", (ev) => {
      // 编辑中右键编辑框：表格自己的菜单（插入超链接、剪切、复制、粘贴、全选）。触屏长按留给系统（放光标、选字的那套）
      if (this.editing && this.input.contains(ev.target as Node)) {
        if (this.host.readonly || ev.pointerType === "touch" || this.touched) return;
        ev.preventDefault();
        ev.stopPropagation();
        this.openMenu(this.editMenu(), ev.clientX, ev.clientY);
        // 和格式栏一样：按菜单时焦点留在编辑框里（失焦会被当成编辑结束，脑图节点表格就是这样被提交掉的）
        this.popover?.addEventListener("mousedown", (e) => e.preventDefault());
        return;
      }
      const cell = (ev.target as HTMLElement).closest<HTMLElement>(".ggt-cell");
      if (!cell || this.host.readonly) return;
      ev.preventDefault();
      ev.stopPropagation();
      // 安卓长按会再来一次右键事件：长按已经开过菜单了
      if (shouldSuppressTouchContextMenu(performance.now(), this.touchActive, this.longPressAt, ev.pointerType)) return;
      const p = { r: Number(cell.dataset.r), c: Number(cell.dataset.c) };
      // 右键点在选区里：选区留着，菜单对整片生效
      const r = this.rangeRect();
      const inRange = this.isMulti() && r && p.r >= r.r1 && p.r <= r.r2 && p.c >= r.c1 && p.c <= r.c2;
      if (!inRange) this.setSel(p, true);
      else this.input.focus();
      const items = this.cellMenu(inRange && this.sel ? this.sel : p);
      this.openMenu(items, ev.clientX, ev.clientY);
      // 别的插件加的项接在菜单最后（菜单还开着才加，重画一次）
      const pop = this.popover;
      this.host.eventMenuItems?.(ev, (extra) => {
        if (!extra.length || this.popover !== pop) return;
        this.openMenu([...items, { separator: true }, ...extra], ev.clientX, ev.clientY);
      });
    });
    this.on(this.resizeBar, "pointerdown", (ev) => this.startResize(ev, this.resizeBar));
    this.on(this.rowResizeBar, "pointerdown", (ev) => this.startRowResize(ev));
    this.on(this.rowResizeBar, "dblclick", (ev) => {
      ev.preventDefault();
      const r = Number(this.rowResizeBar.dataset.r);
      if (Number.isNaN(r)) return;
      const rows = this.rowsWith(r);
      this.applyKeepRange(setRowHeight(this.table, rows, null));
    });
    this.on(this.imgHandle, "pointerdown", (ev) => this.startImgResize(ev));
    // 手柄压在图片上：点它、双击它都不能落到格子上（会进编辑、打开大图）；脑图画布也别接到
    for (const type of ["mousedown", "click", "contextmenu"] as const) this.on(this.imgHandle, type, (ev) => ev.stopPropagation());
    this.on(this.imgHandle, "dblclick", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.saveImgWidth(null);
    });
    for (const type of ["touchstart", "touchmove"] as const) {
      this.on(this.imgHandle, type, (ev) => {
        ev.stopPropagation();
        if (type === "touchmove" && ev.cancelable) ev.preventDefault();
      }, { passive: false });
    }
    // 手机、平板上拖把手：触摸事件别传到 Obsidian，不然左右拖会被当成拉出侧栏的手势（小红书反馈 iPad 上拖列宽带出左侧栏）
    for (const type of ["touchstart", "touchmove"] as const) {
      this.on(this.rowResizeBar, type, (ev) => {
        ev.stopPropagation();
        if (type === "touchmove" && ev.cancelable) ev.preventDefault();
      }, { passive: false });
    }
    for (const type of ["touchstart", "touchmove"] as const) {
      this.on(this.resizeBar, type, (ev) => {
        ev.stopPropagation();
        if (type === "touchmove" && ev.cancelable) ev.preventDefault();
      }, { passive: false });
    }
    // 手指拖填充柄是扩大选区（手机上没法拖选、按 Shift），鼠标拖才是填充
    this.on(this.fillHandle, "pointerdown", (ev) => (ev.pointerType === "mouse" ? this.fillDrag(ev) : this.rangeDrag(ev)));
    for (const type of ["touchstart", "touchmove"] as const) {
      this.on(this.fillHandle, type, (ev) => {
        ev.stopPropagation();
        if (type === "touchmove" && ev.cancelable) ev.preventDefault();
      }, { passive: false });
    }
    // 宿主改了默认样式（设置变了）
    this.on(this.root, "ggt-restyle" as keyof HTMLElementEventMap, () => {
      this.refreshInput();
      this.applyLook();
      this.fitCols();
      this.stickHeader();
      const count = this.freezeCount();
      if (count !== this.displayedFrozen) {
        // 改全局设置只会在 0 和 1 之间切换，不重建正在编辑的格子。
        this.displayedFrozen = count;
        this.root.classList.toggle("is-freeze", count > 0);
        for (const row of this.grid) {
          row[0]?.classList.toggle("is-frozen", count > 0);
          row[0]?.classList.toggle("is-frozen-edge", count > 0);
        }
        this.markSel();
      } else this.markCross();
    });
    // 十字高亮（悬停模式）：鼠标在哪格，就高亮那一格所在的行和列
    this.on(this.tableEl, "pointermove", (ev) => {
      if (this.root.dataset.cross !== "hover") return;
      const cell = (ev.target as HTMLElement).closest<HTMLElement>(".ggt-cell");
      const pos = cell ? { r: Number(cell.dataset.r), c: Number(cell.dataset.c) } : null;
      if (pos?.r === this.crossAt?.r && pos?.c === this.crossAt?.c) return;
      this.crossAt = pos;
      this.markCross();
    });
    this.on(this.tableEl, "pointerleave", () => {
      if (!this.crossAt) return;
      this.crossAt = null;
      this.markCross();
    });
    this.on(this.cornerBtn, "pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    if (this.fsBtn) {
      this.on(this.fsBtn, "pointerdown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
      });
      this.on(this.fsBtn, "click", (ev) => {
        ev.preventDefault();
        this.openFullscreen();
      });
    }
    this.on(this.cornerBtn, "click", (ev) => {
      ev.preventDefault();
      if (this.host.readonly) return;
      if (this.editing) this.commit();
      const rect = this.cornerBtn.getBoundingClientRect();
      this.openMenu(this.tableMenu(), rect.left, rect.bottom + 4);
    });
    this.on(this.resizeBar, "dblclick", (ev) => {
      ev.preventDefault();
      const c = Number(this.resizeBar.dataset.c);
      if (Number.isNaN(c) || this.colLocked()) return;
      // 撑满的表：这一列按内容的宽度，别的列分剩下的，总宽不变（写成 null 的话，自动宽度的列放大缩小时没有比例可按）
      if (this.fillMode()) this.apply(this.fillSetWidths([c], this.contentWidth(c)));
      else this.apply(setWidth(this.table, c, null));
    });
    this.on(this.root, "pointermove", (ev) => {
      if (this.imgDragging) return;
      // 鼠标在全屏按钮上：它压在最后一列的边线上，这时别把调列宽的竖线也亮出来
      const onFs = !!this.fsBtn && this.fsBtn.contains(ev.target as Node);
      if (onFs && !this.resize) this.resizeBar.classList.remove("is-shown");
      else if (!this.resize && ev.pointerType !== "touch" && !this.host.readonly) this.placeResizeBar(ev.clientX, ev.clientY);
      if (!this.rowResize) this.placeRowResizeBar(ev.clientX, ev.clientY, onFs || ev.pointerType === "touch");
      if (this.resize || ev.pointerType === "touch" || this.root.classList.contains("is-dragging")) return;
      this.touched = false;
      this.hoverImg(ev.target as HTMLElement);
      // 刚滚过：浏览器在滚动后补发的鼠标移动不算，等鼠标真的再动
      if (performance.now() - this.scrolledAt < 150) return;
      const cell = (ev.target as HTMLElement).closest<HTMLElement>(".ggt-cell");
      if (!cell || !this.tableEl.contains(cell)) return;
      const p = { r: Number(cell.dataset.r), c: Number(cell.dataset.c) };
      if (!this.hover || this.hover.r !== p.r || this.hover.c !== p.c) {
        this.hover = p;
        this.placeHandles();
      }
    });
    this.on(this.root, "pointerleave", (ev) => {
      if (ev.pointerType !== "touch") this.hideImgHandle();
      // 手指抬起也会补一个 pointerleave：触屏的把手跟着选中走，不在这里收
      if (!this.resize && !this.resizeBar.classList.contains("is-touch")) this.resizeBar.classList.remove("is-shown");
      if (!this.rowResize && !this.rowResizeBar.classList.contains("is-touch")) this.rowResizeBar.classList.remove("is-shown");
      if (this.popover) return;
      this.hover = null;
      this.placeHandles();
    });
    this.on(this.scroller, "scroll", () => this.placeHandles(), { passive: true });

    this.bindInput();
    this.cleanups.push(() => this.input.destroy());
    this.on(doc, "scroll", () => this.formatBar && this.updateFormatBar(), { capture: true, passive: true });
    // 同上：手指落在菜单范围里时，别让后面的格子、正文拿到这次触摸（会弹键盘、放光标）
    this.on(doc, "touchstart", (ev) => {
      const t = ev.touches[0];
      const fl = t ? this.floatingAt(t.clientX, t.clientY) : null;
      const swallow = performance.now() < this.swallowUntil;
      if (((fl && !fl.contains(ev.target as Node)) || swallow) && ev.cancelable) ev.preventDefault();
    }, { capture: true, passive: false });
    this.on(doc, "pointerdown", (ev) => {
      const target = ev.target as Node;
      if (performance.now() < this.swallowUntil) {
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      // 点格式栏的按钮：还在编辑这一格
      if (this.formatBar?.contains(target)) return;
      // 点手机工具条的按钮：同上
      if (this.mobileBar?.contains(target)) return;
      // 点补全列表（状态、[[ 链接、# 标签）：它挂在 body 上，不能当成点到表格外面，不然先按原样退出编辑、列表也关了
      if (this.suggest?.el.contains(target) || this.cal?.el.contains(target)) return;
      // iPhone 上菜单看得见却点不到（点击判定落到后面的格子、正文上）：按坐标认，落在菜单里就点菜单里那个按钮
      const fl = this.floatingAt(ev.clientX, ev.clientY);
      if (fl && !fl.contains(target) && this.tapPopoverAt(ev.clientX, ev.clientY)) {
        this.swallowUntil = performance.now() + 500;
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      if (this.popover && !this.popover.contains(target)) this.closePopover();
      // 点到表格外面：取消选中。目标是 <html>、<body> 的不算：iPhone 上正文编辑器拿着焦点（键盘弹着）时，每次触摸前会先来一个落在 <html> 上的按下，
      // 不是真点到了外面（多选格子时它把选区清掉、多选也退了）
      const bare = target === doc.documentElement || target === doc.body;
      if (this.sel && !bare && !this.root.contains(target) && !(this.popover && this.popover.contains(target))) {
        if (this.editing) this.commit();
        this.sel = null;
        this.markSel();
      }
    }, { capture: true });
  }

  /** 挂在页面上的浮层（菜单、格式栏、手机工具条、补全列表、日历）里，坐标落在哪一个上 */
  private floatingAt(x: number, y: number): HTMLElement | null {
    for (const el of [this.popover, this.formatBar, this.mobileBar, this.suggest?.el, this.cal?.el]) {
      if (!el || !el.isConnected) continue;
      const r = el.getBoundingClientRect();
      if (r.width && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return el;
    }
    return null;
  }

  /** 坐标在开着的菜单里：按位置找到菜单里的按钮（色块、对齐按钮、菜单项）点它，返回 true；不在菜单里返回 false */
  private tapPopoverAt(x: number, y: number): boolean {
    if (!Number.isFinite(x)) return false;
    const pop = this.floatingAt(x, y);
    if (!pop) return false;
    // 坐标下面最小的那个元素（按钮、色块、补全项、日历的日子），给它补一套按下、抬起、点击：有的在按下时就执行，有的在点击时
    let hit: HTMLElement = pop;
    let area = Infinity;
    for (const el of Array.from(pop.querySelectorAll<HTMLElement>("*"))) {
      const br = el.getBoundingClientRect();
      if (!br.width || !br.height || x < br.left || x > br.right || y < br.top || y > br.bottom) continue;
      if (br.width * br.height <= area) {
        area = br.width * br.height;
        hit = el;
      }
    }
    const target = hit.closest<HTMLElement>("button, input, select, textarea, [role=menuitem], [role=option], [role=button]") ?? hit;
    if (target.tagName === "BUTTON" && (target as HTMLButtonElement).disabled) return true;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) {
      target.focus();
      return true;
    }
    const win = target.ownerDocument.defaultView ?? window;
    const init = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0 };
    target.dispatchEvent(new win.PointerEvent("pointerdown", { ...init, pointerType: "touch", isPrimary: true }));
    target.dispatchEvent(new win.MouseEvent("mousedown", init));
    target.dispatchEvent(new win.PointerEvent("pointerup", { ...init, pointerType: "touch", isPrimary: true }));
    target.dispatchEvent(new win.MouseEvent("mouseup", init));
    target.dispatchEvent(new win.MouseEvent("click", init));
    return true;
  }

  private onKey(ev: KeyboardEvent): void {
    // 输入法组字：组字中 isComposing；开始组字前那一下按键 key 是 "Process"
    if (ev.isComposing || ev.key === "Process") return;
    // ⌘ 或 Ctrl 都算（不去判断平台）：Mac 上 Ctrl+Z 本来也没有别的用处
    const mod = ev.metaKey || ev.ctrlKey;
    if (this.editing) {
      if (this.suggest && this.onSuggestKey(ev)) {
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      if (this.formatKey(ev)) {
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      let arrow = ARROW_EDGE[ev.key];
      // 从右到左：编辑框的「左 / 右」边是按文字顺序算的（左 = 开头）。← 往屏幕左边走 = 往文字结尾走、到头了跳下一列（#23）
      if (arrow?.dc && this.syncDir()) arrow = { edge: arrow.edge === "left" ? "right" : "left", dr: 0, dc: -arrow.dc };
      if (arrow && !ev.shiftKey && !ev.altKey && !mod && this.input.atEdge(arrow.edge)) {
        // 光标到了格子边上再按方向键：存好这一格、跳到旁边的格子（B站反馈）；在字中间照常挪光标
        ev.preventDefault();
        this.commit();
        this.move(arrow.dr, arrow.dc);
      } else if (ev.key === "Enter" && !ev.shiftKey && !ev.altKey && !mod) {
        ev.preventDefault();
        this.commit();
        this.move(1, 0);
      } else if (ev.key === "Tab") {
        ev.preventDefault();
        this.commit();
        this.move(0, ev.shiftKey ? -1 : 1, true);
      } else if (ev.key === "Escape") {
        // Esc 保存并退出编辑，和 Obsidian 自己的表格一样（以前是取消、丢掉刚打的字，#15）；想撤销按 ⌘Z
        ev.preventDefault();
        ev.stopPropagation();
        this.commit();
      }
      ev.stopPropagation();
      return;
    }
    // 选中、没在编辑
    const key = ev.key;
    const stop = () => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    // ⌘F / Ctrl+F：选着格子时搜这张表（#24）；想搜整篇笔记，点到表格外面再按
    if (mod && !ev.shiftKey && !ev.altKey && key.toLowerCase() === "f") {
      stop();
      this.openFilter();
      return;
    }
    if (mod && key.toLowerCase() === "z") {
      stop();
      if (ev.shiftKey) this.host.redo?.();
      else this.host.undo?.();
      return;
    }
    if (mod && key.toLowerCase() === "y") {
      stop();
      this.host.redo?.();
      return;
    }
    if (mod || ev.altKey) {
      ev.stopPropagation();
      return;
    }
    switch (key) {
      case "ArrowUp":
        stop();
        return this.move(-1, 0, false, ev.shiftKey);
      case "ArrowDown":
        stop();
        return this.move(1, 0, false, ev.shiftKey);
      // 从右到左的表格：← 往屏幕左边那一格走，也就是下一列（#23）
      case "ArrowLeft":
        stop();
        return this.move(0, this.syncDir() ? 1 : -1, false, ev.shiftKey);
      case "ArrowRight":
        stop();
        return this.move(0, this.syncDir() ? -1 : 1, false, ev.shiftKey);
      case "Tab": {
        stop();
        // 列手柄点开菜单时焦点还在表格输入框里，Tab 先交给合计的图标行
        const choices = this.popover?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]:enabled');
        if (choices?.length) {
          choices[ev.shiftKey ? choices.length - 1 : 0].focus();
          return;
        }
        return this.move(0, ev.shiftKey ? -1 : 1, true);
      }
      case " ":
        if (this.sel && CHECK_RE.test(this.table.cells[this.sel.r][this.sel.c])) {
          stop();
          this.apply(toggleCheck(this.table, this.sel.r, this.sel.c), this.sel);
          return;
        }
        // 选中格子按空格：进入编辑、内容留着、光标在最后（群里反馈：以前和打字一样把整格换成一个空格，内容没了）
        stop();
        return this.startEdit(true);
      case "Enter":
      case "F2":
        stop();
        return this.startEdit(true);
      case "Backspace":
      case "Delete":
        stop();
        // 整张表当成一块选中了，或者全选了而格子都已经是空的：删掉整张表（⌘Z 能撤回）
        if (this.sel && this.host.onDeleteTable && !this.host.readonly && (this.deleteArmed || (this.wholeSelected() && this.table.cells.every((row) => row.every((v) => v.trim() === ""))))) {
          this.host.onDeleteTable();
          return;
        }
        if (this.sel) {
          // 清空后选区留着（可以接着设底色、再清）
          const keep = this.anchor;
          this.apply(clearCells(this.table, this.rangeCells()), this.sel);
          if (keep) {
            this.anchor = keep;
            this.markSel();
          }
        }
        return;
      case "Escape":
        stop();
        // 菜单开着：先关菜单，选区不动
        if (this.popover) {
          this.closePopover();
          return;
        }
        // 选了一片：先收回成一格
        if (this.isMulti() && this.sel) {
          this.setSel(this.sel, true);
          return;
        }
        this.setSel(null, false);
        this.host.onLeave?.("escape");
        return;
    }
    // 其他键（打字）：落到输入框里，input 事件里开始编辑
    ev.stopPropagation();
  }

  /** 按住拖过几个格子：选中一片 */
  private dragSelect(ev: PointerEvent): void {
    const doc = this.root.ownerDocument;
    const move = (e: PointerEvent) => {
      // 键已经松开了（松开事件被别处拦掉也一样）：结束拖选
      if (!(e.buttons & 1)) return up();
      if (this.editing) return;
      const el = doc.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".ggt-cell");
      if (!el || !this.tableEl.contains(el)) return;
      const p = { r: Number(el.dataset.r), c: Number(el.dataset.c) };
      if (this.sel && (p.r !== this.sel.r || p.c !== this.sel.c)) this.setSel(p, true, true);
    };
    // 在捕获阶段收：实时预览里表格外层拦着冒泡（不让 Obsidian 碰到我们的格子），冒泡阶段收不到松开
    const up = () => {
      doc.removeEventListener("pointermove", move, true);
      doc.removeEventListener("pointerup", up, true);
      doc.removeEventListener("pointercancel", up, true);
    };
    doc.addEventListener("pointermove", move, true);
    doc.addEventListener("pointerup", up, true);
    doc.addEventListener("pointercancel", up, true);
    void ev;
  }

  // ---------- 编辑时的格式和补全 ----------

  /**
   * 加粗 ⌘B、斜体 ⌘I、删除线 ⌘⇧X、高亮 ⌘⇧H、链接 ⌘K。编辑中改选中的字；只选中格子时给整格加 / 去掉。
   * 处理了返回 true（Obsidian 那边的快捷键作用域也调这里，免得它改到正文）
   */
  formatKey(ev: KeyboardEvent): boolean {
    const mod = ev.metaKey || ev.ctrlKey;
    if (!mod || ev.altKey || !this.sel || this.host.readonly) return false;
    const k = ev.key.toLowerCase();
    const mark = !ev.shiftKey && k === "b" ? "**" : !ev.shiftKey && k === "i" ? "*" : ev.shiftKey && k === "x" ? "~~" : ev.shiftKey && k === "h" ? "==" : null;
    const link = !ev.shiftKey && k === "k";
    // ⌘U 下划线：只在编辑时，给选中的字加 <u>
    if (!ev.shiftKey && k === "u" && this.editing) {
      this.applyFormat({ kind: "underline" });
      return true;
    }
    if (!mark && !link) return false;
    return this.formatMark(mark);
  }

  /** 按 Obsidian 命令做格式（用户把加粗、斜体这些命令改成了别的快捷键时，keys.ts 按命令调这里） */
  formatCommand(kind: "bold" | "italic" | "strike" | "highlight" | "link"): boolean {
    if (!this.sel || this.host.readonly) return false;
    const marks = { bold: "**", italic: "*", strike: "~~", highlight: "==" } as const;
    return this.formatMark(kind === "link" ? null : marks[kind]);
  }

  /** 编辑中给可见选区应用行内格式（文字颜色、荧光笔、下划线、清除格式等），复用格式栏路径；非编辑、只读、已销毁或无可见选区时返回 false */
  applyInlineFormat(fmt: InlineFormat): boolean {
    if (this.destroyed || !this.editing || this.host.readonly) return false;
    return this.applyFormat(fmt);
  }

  /**
   * 宿主的命令往选中的这一格插一段文字（「插入脚注」，#27）：编辑中插在光标处、接着编辑；
   * 只选中格子（比如开命令面板时编辑已经结束）插在上次离开编辑时光标的位置，没有就接在最后。
   * 返回这一格的元素；只读、计算列、加密格做不了，返回 null
   */
  insertText(text: string): HTMLElement | null {
    const p = this.sel;
    if (!p || this.host.readonly || isCovered(this.table, p.r, p.c) || isFxCell(this.table, p.r, p.c) || this.isSecretCell(p)) return null;
    if (this.editing) {
      const el = this.input;
      const { selectionStart: a, selectionEnd: b, value: v } = el;
      el.value = v.slice(0, a) + text + v.slice(b);
      el.setSelectionRange(a + text.length, a + text.length);
      this.typed = true;
      this.autosize();
      return this.cellEl(p);
    }
    const cur = this.table.cells[p.r][p.c];
    const lc = this.lastCaret;
    const at = lc && lc.r === p.r && lc.c === p.c && lc.text === cur ? Math.min(lc.pos, cur.length) : cur.length;
    this.lastCaret = null;
    const before = this.table;
    this.applyKeepRange(setCell(before, p.r, p.c, cur.slice(0, at) + text + cur.slice(at)));
    return this.table === before ? null : this.cellEl(p);
  }

  /** mark 是 null 时插链接 */
  private formatMark(mark: string | null): boolean {
    if (!this.sel) return false;
    if (this.editing) {
      // 所见即所得的编辑框选了字：和格式栏一样按看得见的字加（标签藏着，不能直接在两头插记号）
      const kinds: Record<string, InlineFormat> = { "**": { kind: "bold" }, "*": { kind: "italic" }, "~~": { kind: "strike" }, "==": { kind: "highlight" } };
      if (mark && this.input instanceof CodeMirrorInput && this.input.selectionStart !== this.input.selectionEnd) this.applyFormat(kinds[mark]);
      else if (mark) this.wrapSelection(mark);
      else this.insertLink();
      return true;
    }
    if (!mark) return true;
    // 只选中格子：选区里每格整格加上（都有了就都去掉）
    const cells = (this.rangeCells().length ? this.rangeCells() : [this.sel]).filter((p) => !isCovered(this.table, p.r, p.c) && this.table.cells[p.r][p.c].trim());
    const textAt = (p: Pos) => this.table.cells[p.r][p.c];
    // 加不上的格子（有不成对的记号）不算数，不然永远「还没都加上」，别的格子取消不了
    const all = cells.some((p) => hasOuterMark(textAt(p), mark)) && cells.every((p) => hasOuterMark(textAt(p), mark) || toggleOuterMark(textAt(p), mark, true) === textAt(p));
    let next = this.table;
    for (const p of cells) {
      next = setCell(next, p.r, p.c, toggleOuterMark(this.table.cells[p.r][p.c], mark, !all));
    }
    this.applyKeepRange(next);
    return true;
  }

  /** 选中的文字两边加上 / 去掉标记（** * ~~ ==）；没选文字时插一对，光标放中间 */
  private wrapSelection(mark: string): void {
    const el = this.input;
    const { selectionStart: a, selectionEnd: b, value: v } = el;
    const before = v.slice(0, a);
    const after = v.slice(b);
    if (before.endsWith(mark) && after.startsWith(mark)) {
      el.value = before.slice(0, -mark.length) + v.slice(a, b) + after.slice(mark.length);
      el.setSelectionRange(a - mark.length, b - mark.length);
    } else {
      el.value = before + mark + v.slice(a, b) + mark + after;
      el.setSelectionRange(a + mark.length, b + mark.length);
    }
    this.autosize();
  }

  // ---------- 格式栏 ----------

  private formatBar: HTMLElement | null = null;
  private formatBarKey = "";

  /** 编辑中选中了文字、宿主给了颜色：在这一格上方显示格式栏；否则收起 */
  private updateFormatBar(): void {
    const el = this.input;
    const colors = this.editing && !this.host.readonly && this.sel && el.selectionStart !== el.selectionEnd ? this.host.formatColors?.(this.root) : null;
    const cell = colors && this.sel ? this.cellEl(this.sel) : null;
    if (!colors || !cell) return this.hideFormatBar();
    const key = JSON.stringify(colors);
    if (!this.formatBar || this.formatBarKey !== key) {
      this.hideFormatBar();
      this.formatBar = this.buildFormatBar(colors);
      this.formatBarKey = key;
    }
    const bar = this.formatBar;
    const win = this.root.ownerDocument.defaultView ?? window;
    // 贴着选中的字放（拿不到时用整个格子）。格子里字很多、比看得见的区域还高时，按格子放会跑到屏幕外（脑图备注里的表格，群友反馈）：
    // 先把位置限制在格子真正看得见的那块（窗口和外面各层滚动框的交集），上面放得下放上面，不然放下面，都不行就盖在看得见的那块顶上
    const cr = cell.getBoundingClientRect();
    const sr = this.input.selectionRect();
    const vis = this.clipBox(cell, win);
    const top0 = Math.max(sr ? sr.top : cr.top, vis.top);
    const bottom0 = Math.min(sr ? sr.bottom : cr.bottom, vis.bottom);
    const cx = sr ? (sr.left + sr.right) / 2 : cr.left + cr.width / 2;
    const w = bar.offsetWidth;
    const h = bar.offsetHeight;
    const left = Math.max(8, Math.min(win.innerWidth - w - 8, cx - w / 2));
    let top: number;
    if (top0 - h - 6 >= 8) top = top0 - h - 6;
    else if (bottom0 + 6 + h <= win.innerHeight - 8) top = bottom0 + 6;
    else top = Math.max(8, Math.min(win.innerHeight - h - 8, vis.top + 6));
    bar.style.left = `${Math.round(left)}px`;
    bar.style.top = `${Math.round(top)}px`;
  }

  /** 元素看得见的那块：窗口和外面每一层会裁剪内容的框（overflow 不是 visible）的交集 */
  private clipBox(el: HTMLElement, win: Window): { top: number; bottom: number } {
    let top = 0;
    let bottom = win.innerHeight;
    for (let p = el.parentElement; p && p !== el.ownerDocument.body; p = p.parentElement) {
      const cs = win.getComputedStyle(p);
      if (cs.overflowY === "visible" && cs.overflowX === "visible") continue;
      const r = p.getBoundingClientRect();
      top = Math.max(top, r.top);
      bottom = Math.min(bottom, r.bottom);
    }
    return bottom > top ? { top, bottom } : { top: 0, bottom: win.innerHeight };
  }

  private hideFormatBar(): void {
    this.formatBar?.remove();
    this.formatBar = null;
  }

  /** 给编辑框里选中的字加格式（和脑图节点的格式栏同一套写法：**、*、~~、<u>、==、<span style>、<mark style>） */
  private applyFormat(fmt: InlineFormat): boolean {
    const el = this.input;
    // 选中的只是藏起来的标记、一个看得见的字都没有：不动（不然会当成没选，整段都上格式）
    const { from, to } = el.visibleSelection();
    if (from === to) return false;
    const r = applyFormat(el.value, from, to, fmt);
    if (r.text !== el.value) {
      el.value = r.text;
      el.setSelectionRange(r.start, r.end);
      this.autosize();
    }
    this.updateFormatBar();
    return true;
  }

  private buildFormatBar(colors: { text: string[]; highlight: string[] }): HTMLElement {
    const doc = this.root.ownerDocument;
    // 和 gogoga Mind Map 共用的格式栏（core/format-bar.ts）：按钮、色板、写法都一样，类名用 ggt- 前缀、样式在本插件的 styles.css
    const bar = createFormatBar(doc, {
      ns: "ggt",
      text: {
        bold: t("fmtBold"),
        italic: t("fmtItalic"),
        strike: t("fmtStrike"),
        underline: t("fmtUnderline"),
        highlight: t("fmtHighlight"),
        clear: t("fmtClear"),
        textColor: t("fmtTextColor"),
        highlightColor: t("fmtHighlightColor"),
        textMore: t("palTextMore"),
        bgMore: t("palBgMore"),
        noText: t("palNoText"),
        noHighlight: t("palNoHighlight"),
        themeHighlight: t("fmtHighlight"),
        palette: { common: t("palCommon"), recent: t("palRecent"), alpha: t("palAlpha"), custom: t("palCustom") },
      },
      textColors: colors.text,
      highlightColors: colors.highlight,
      icon: (name) => {
        const span = doc.createElement("span");
        if (this.host.setIcon) this.host.setIcon(span, name);
        else span.textContent = name === "highlighter" ? "H" : name === "eraser" ? "⌫" : "";
        return span;
      },
      tip: (el, text) => (el.title = text),
      onFormat: (fmt) => this.applyFormat(fmt),
      memory: this.host.colorMemory?.(),
      onCustom: () => this.customColorTarget(),
    });
    // 按下按钮不能让编辑框失焦（失焦就保存退出编辑了）：createFormatBar 已经拦了 pointerdown / mousedown
    doc.body.append(bar);
    return bar;
  }

  /**
   * 色板里点「自定义…」：系统取色器会拿走焦点，格子可能已经保存退出编辑了。先记下是哪一格、选的哪几个字，
   * 选好颜色后还在编辑这一格就照常上格式，否则直接改这一格的源码
   */
  private customColorTarget(): (fmt: InlineFormat) => void {
    const pos = this.sel ? { ...this.sel } : null;
    const { from, to } = this.input.visibleSelection();
    return (fmt) => {
      if (!pos || from === to) return;
      if (this.editing && this.sel && this.sel.r === pos.r && this.sel.c === pos.c) {
        this.input.focus();
        this.input.setSelectionRange(from, to);
        this.applyFormat(fmt);
        return;
      }
      const cur = this.table.cells[pos.r]?.[pos.c];
      if (cur === undefined) return;
      const r = applyFormat(cur, from, to, fmt);
      if (r.text !== cur) this.apply(setCell(this.table, pos.r, pos.c, r.text), pos);
    };
  }

  // ---------- 手机上的编辑工具条 ----------

  private mobileBar: HTMLElement | null = null;
  private mobileBarCleanup: (() => void) | null = null;

  /**
   * 手机、平板上编辑格子时，键盘上方的一排按钮：完成、撤销重做、加粗斜体删除线高亮、双链、勾选框、格内换行、上一格 / 下一格。
   * Obsidian 自己的手机工具条在焦点离开笔记编辑器时会收起来（它的按钮也只管笔记正文），所以表格自己出一条
   */
  private showMobileBar(): void {
    const doc = this.root.ownerDocument;
    if (this.mobileBar || this.host.readonly || !doc.body.classList.contains("is-mobile")) return;
    const win = doc.defaultView ?? window;
    const bar = doc.createElement("div");
    bar.className = "ggt-mobile-bar";
    // 按下按钮不让编辑框失焦（失焦就保存退出编辑，键盘也收起来了）
    bar.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    bar.addEventListener("mousedown", (ev) => ev.preventDefault());
    const btn = (icon: string, fallback: string, title: string, run: () => void) => {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "ggt-mobile-btn";
      b.setAttribute("aria-label", title);
      if (this.host.setIcon) this.host.setIcon(b, icon);
      else b.textContent = fallback;
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        run();
      });
      bar.append(b);
    };
    const sep = () => {
      const s = doc.createElement("span");
      s.className = "ggt-mobile-sep";
      bar.append(s);
    };
    btn("check", "✓", t("mbDone"), () => this.commit());
    // 编辑着有字的格子时长按交给系统（挪光标、选字、粘贴），表格菜单从这里出：收起编辑和键盘，对这一格弹菜单
    btn("more-horizontal", "⋯", t("mbMenu"), () => this.menuFromBar());
    btn("undo-2", "↶", t("mbUndo"), () => this.input.undo());
    btn("redo-2", "↷", t("mbRedo"), () => this.input.redo());
    sep();
    btn("bold", "B", t("fmtBold"), () => this.formatOrInsert({ kind: "bold" }, "**", "**"));
    btn("italic", "I", t("fmtItalic"), () => this.formatOrInsert({ kind: "italic" }, "*", "*"));
    btn("strikethrough", "S", t("fmtStrike"), () => this.formatOrInsert({ kind: "strike" }, "~~", "~~"));
    btn("highlighter", "H", t("fmtHighlight"), () => this.formatOrInsert({ kind: "highlight" }, "==", "=="));
    sep();
    btn("link-2", "[[", t("mbLink"), () => this.insertAround("[[", "]]"));
    btn("square-check", "☑", t("mbCheckbox"), () => this.toggleEditCheckbox());
    btn("corner-down-left", "↵", t("mbNewline"), () => this.insertAround("\n", ""));
    sep();
    btn("arrow-left", "←", t("mbPrevCell"), () => this.editNext(-1));
    btn("arrow-right", "→", t("mbNextCell"), () => this.editNext(1));
    doc.body.append(bar);
    // Obsidian 自己的编辑工具条（撤销、[[、标签、附件……）只管正文：编辑格子时它会叠在我们这条上面，先藏起来
    doc.body.classList.add("ggt-cell-editing");
    // 贴在键盘上方：键盘弹出时可见区域变矮（visualViewport），工具条的底边跟着它
    const vv = win.visualViewport;
    const place = () => {
      let bottom = vv ? Math.max(0, win.innerHeight - (vv.offsetTop + vv.height)) : 0;
      // 没弹软键盘（外接键盘、iPhone 镜像）：Obsidian 底部的浮动导航栏还在，工具条放到它上面，别被压住
      const nav = doc.querySelector<HTMLElement>(".mobile-navbar");
      const nb = nav && nav.offsetParent ? nav.getBoundingClientRect() : null;
      if (nb && nb.height && nb.top < win.innerHeight - bottom) bottom = Math.max(bottom, win.innerHeight - nb.top + 4);
      bar.style.setProperty("--ggt-kb", `${Math.round(bottom)}px`);
    };
    place();
    vv?.addEventListener("resize", place);
    vv?.addEventListener("scroll", place);
    this.mobileBarCleanup = () => {
      vv?.removeEventListener("resize", place);
      vv?.removeEventListener("scroll", place);
    };
    this.mobileBar = bar;
  }

  private menuFromBar(): void {
    const p = this.sel;
    if (!p) return;
    this.commit();
    this.touched = true;
    // 编辑时收起的圆点（拖着多选）重新放出来
    this.markSel();
    this.dropKeyboard();
    const box = this.cellEl(p)?.getBoundingClientRect();
    if (!box) return;
    this.openMenu(this.cellMenu(p), box.left, box.bottom + 8, () => this.touchAvoid());
  }

  /** 触屏上开表格菜单前收起软键盘：焦点在格子的输入框或正文编辑器里，键盘会一直弹着、挡住菜单 */
  private dropKeyboard(): void {
    const ae = this.root.ownerDocument.activeElement as HTMLElement | null;
    if (ae && (ae.isContentEditable || ae.tagName === "INPUT" || ae.tagName === "TEXTAREA")) ae.blur();
  }

  private hideMobileBar(): void {
    if (this.mobileBar) this.root.ownerDocument.body.classList.remove("ggt-cell-editing");
    this.mobileBarCleanup?.();
    this.mobileBarCleanup = null;
    this.mobileBar?.remove();
    this.mobileBar = null;
  }

  /** 选了字就给选中的字上格式；没选就插一对标记、光标放中间，接着打的字就是这个格式 */
  private formatOrInsert(fmt: InlineFormat, open: string, close: string): void {
    const { from, to } = this.input.visibleSelection();
    if (from !== to) this.applyFormat(fmt);
    else this.insertAround(open, close);
  }

  /** 在光标（选区）两边插入 open、close，光标留在中间；插 [[ ]] 时接着弹出笔记补全 */
  private insertAround(open: string, close: string): void {
    if (!this.editing) return;
    const el = this.input;
    const a = el.selectionStart;
    const b = el.selectionEnd;
    const v = el.value;
    el.value = v.slice(0, a) + open + v.slice(a, b) + close + v.slice(b);
    el.setSelectionRange(a + open.length, b + open.length);
    this.autosize();
    this.updateSuggest();
  }

  /** 格子开头加上 / 去掉勾选框 */
  private toggleEditCheckbox(): void {
    if (!this.editing) return;
    const el = this.input;
    const v = el.value;
    const next = CHECK_RE.test(v) ? v.replace(CHECK_RE, "").trimStart() : `[ ] ${v}`;
    el.value = next;
    el.setSelectionRange(next.length, next.length);
    this.autosize();
  }

  /** 保存这一格，接着编辑上一格 / 下一格（行尾接下一行开头，和 Tab 一样） */
  private editNext(dir: 1 | -1): void {
    if (!this.editing) return;
    this.commit();
    this.move(0, dir, true);
    this.startEdit(true);
  }

  /** 快捷键写法：Mac、iPad 上是 ⌘K，别的系统是 Ctrl+K */
  private modKey(key: string): string {
    const ua = this.root.ownerDocument.defaultView?.navigator.userAgent ?? "";
    return /Mac|iPhone|iPad|iPod/.test(ua) ? `⌘${key}` : `Ctrl+${key}`;
  }

  /**
   * 格子菜单里的「插入超链接」（群友 gogoga-wwf：⌘K 不顺手，想右键插）：进入编辑，整格的字变成 [字]()，光标停在括号里填网址；
   * 整格本来就是 [字](网址)：选中网址，直接粘新的。计算出来的格子、加密格子不给（一个不能改，一个要先解锁）
   */
  private linkItems(p: Pos, multi: boolean): MenuItem[] {
    const c = this.canon(p);
    if (this.host.readonly || isFxCell(this.table, c.r, c.c) || this.isSecretCell(c)) return [];
    return [{ title: t("insertLink"), icon: "link", hint: this.modKey("K"), disabled: multi, why: t("whyLinkMulti"), run: () => this.linkCell(c) }];
  }

  private linkCell(p: Pos): void {
    this.setSel(p, true);
    this.startEdit(true);
    if (!this.editing) return;
    const v = this.input.value;
    const m = /^\[[^\]\n]*\]\(([^)\n]*)\)$/.exec(v.trim());
    if (m) {
      const end = v.trimEnd().length - 1;
      this.input.setSelectionRange(end - m[1].length, end);
      this.autosize();
      return;
    }
    const a = v.length - v.trimStart().length;
    this.input.setSelectionRange(a, v.trimEnd().length);
    this.insertLink();
  }

  /** 编辑中右键编辑框的菜单：插入超链接，再是剪切、复制、粘贴、全选（拦了右键，系统自带的那份就没了，这几项要补上） */
  private editMenu(): MenuItem[] {
    const el = this.input;
    const from = el.selectionStart;
    const to = el.selectionEnd;
    const picked = el.value.slice(from, to);
    const clip = this.root.ownerDocument.defaultView?.navigator.clipboard;
    return [
      { title: t("insertLink"), icon: "link", hint: this.modKey("K"), disabled: picked.includes("\n"), why: t("whyLinkLines"), run: () => this.afterMenu(() => this.insertLink()) },
      { separator: true },
      {
        title: t("editCut"),
        icon: "scissors",
        hint: this.modKey("X"),
        disabled: !picked || !clip,
        run: () =>
          this.afterMenu(() => {
            void clip?.writeText(picked);
            this.replaceInput(from, to, "");
          }),
      },
      { title: t("editCopy"), icon: "copy", hint: this.modKey("C"), disabled: !picked || !clip, run: () => this.afterMenu(() => void clip?.writeText(picked)) },
      { title: t("editPaste"), icon: "clipboard-paste", hint: this.modKey("V"), disabled: !clip, run: () => this.afterMenu(() => void this.pasteFromMenu()) },
      { title: t("editSelectAll"), icon: "text-select", hint: this.modKey("A"), run: () => this.afterMenu(() => el.setSelectionRange(0, el.value.length)) },
    ];
  }

  /** 菜单点完：焦点回到编辑框（点菜单时它可能失焦了）再做 */
  private afterMenu(fn: () => void): void {
    if (!this.editing) return;
    this.input.focus();
    fn();
  }

  private replaceInput(from: number, to: number, text: string): void {
    const v = this.input.value;
    this.input.value = v.slice(0, from) + text + v.slice(to);
    this.input.setSelectionRange(from + text.length, from + text.length);
    this.autosize();
  }

  /** 菜单里的「粘贴」：读剪贴板，走和 ⌘V 一样的粘贴处理（选中文字粘网址变链接、粘图片存附件），没人处理就插纯文字 */
  private async pasteFromMenu(): Promise<void> {
    const win = this.root.ownerDocument.defaultView ?? window;
    const clip = win.navigator.clipboard;
    const data = new win.DataTransfer();
    try {
      for (const item of await clip.read()) {
        for (const type of item.types) {
          const blob = await item.getType(type);
          if (type.startsWith("image/")) data.items.add(new win.File([blob], `pasted.${type.slice(6)}`, { type }));
          else if (type === "text/plain" || type === "text/html") data.setData(type, await blob.text());
        }
      }
    } catch {
      data.setData("text/plain", await clip.readText().catch(() => ""));
    }
    if (!this.editing || this.destroyed) return;
    const ev = new win.ClipboardEvent("paste", { clipboardData: data, cancelable: true });
    this.onPaste(ev);
    if (ev.defaultPrevented) return;
    const text = data.getData("text/plain");
    if (text) this.replaceInput(this.input.selectionStart, this.input.selectionEnd, text);
  }

  /** ⌘K：选中的文字变成 [文字]()，光标放进括号里填网址 */
  private insertLink(): void {
    const el = this.input;
    const { selectionStart: a, selectionEnd: b, value: v } = el;
    const text = v.slice(a, b);
    el.value = `${v.slice(0, a)}[${text}]()${v.slice(b)}`;
    const pos = a + text.length + 3;
    el.setSelectionRange(pos, pos);
    this.autosize();
  }

  /** 看光标前面是不是在输 [[ 链接或 # 标签，是就弹出补全 */
  private updateSuggest(): void {
    if (!this.editing) return this.closeSuggest();
    const el = this.input;
    if (el.composing || this.suggestPress) return;
    // 刚选中一项：CodeMirror 编辑框里填字也算一次输入，会马上再走到这里。状态列的字正好是一个完整的选项，
    // 就又列出全部、停在第一项，再按 Enter 便换成了第一项。文字没变就不弹，再打字才弹
    if (this.suggestDone !== null) {
      if (el.value === this.suggestDone) return this.closeSuggest();
      this.suggestDone = null;
    }
    // 中文输入法打出来的「【【」换成 [[、紧挨光标的「】】」换成 ]]（和 gogoga Mind Map 一样，省得切输入法）。长度不变，光标不用挪
    {
      const v = el.value;
      const caret = el.selectionStart;
      let text = v;
      const cn = text.slice(0, caret).lastIndexOf("【【");
      if (cn >= 0 && text.slice(0, caret).lastIndexOf("[[") < cn) text = text.slice(0, cn) + "[[" + text.slice(cn + 2);
      if (text.slice(0, caret).endsWith("】】")) text = text.slice(0, caret - 2) + "]]" + text.slice(caret);
      if (text !== v) {
        el.value = text;
        el.setSelectionRange(caret, caret);
      }
    }
    const before = el.value.slice(0, el.selectionStart);
    const link = linkInput(before);
    // 写到标题了：列出那篇笔记的标题，插进去的是整个「笔记#标题」。别名、块没有补全，也不弹标签、日历、选项（#25）
    if (link && link.kind !== "file") {
      this.closeSuggest();
      if (link.kind !== "heading" || !this.host.suggestHeadings) return;
      const heads = rankHeadings(this.host.suggestHeadings(link.path), link.query, 50);
      if (heads.length) this.openSuggestList("link", link.start, heads.map((h) => `${link.path}#${h.link}`), undefined, heads);
      return;
    }
    const tag = /(?:^|\s)#([^\s#[\]|,.;:!?，。；：！？]*)$/.exec(before);
    let kind: SuggestKind | null = null;
    let query = "";
    let start = 0;
    if (link && this.host.suggestLinks) {
      kind = "link";
      query = link.query;
      start = link.start;
    } else if (!link && tag && this.host.suggestTags) {
      kind = "tag";
      query = tag[1];
      start = before.length - tag[1].length;
    }
    const dataRow = !!this.sel && this.sel.r >= headRows(this.table) && !(hasTotal(this.table) && this.sel.r === rowCount(this.table) - 1);
    // 日期列：编辑时弹日历（正在输 [[ 链接、# 标签时让给补全）
    if (!kind && dataRow && this.sel && colTypeOf(this.table, this.sel.c)?.t === "date") {
      this.closeSuggestList();
      this.showCalendar();
      return;
    }
    this.closeCalendar();
    // 状态列：编辑时列出这一列已有的状态，按输入过滤
    const opts = dataRow && this.sel ? this.table.meta.opts?.[this.sel.c] : null;
    // 多选：只看光标所在的那一段（逗号隔开），已经选了的不再列
    let multi: { before: string[]; after: string[] } | undefined;
    if (!kind && opts && this.sel && colTypeOf(this.table, this.sel.c)?.t === "multi") {
      const caret = el.selectionStart;
      const v = el.value;
      const segStart = Math.max(v.lastIndexOf(",", caret - 1), v.lastIndexOf("，", caret - 1), v.lastIndexOf("、", caret - 1)) + 1;
      const restSep = v.slice(caret).search(/[,，、]/);
      const segEnd = restSep < 0 ? v.length : caret + restSep;
      multi = { before: splitTags(v.slice(0, segStart)), after: splitTags(v.slice(segEnd)) };
      const q = v.slice(segStart, segEnd).trim();
      const chosen = new Set([...multi.before, ...multi.after]);
      const left = Object.keys(opts).filter((x) => !chosen.has(x));
      // 光标停在一个完整的标签后面（刚开始编辑）：列出还没选的
      const items = !q || opts[q] ? left.filter((x) => x !== q) : left.filter((x) => x.toLowerCase().includes(q.toLowerCase()));
      if (!items.length) return this.closeSuggest();
      this.openSuggestList("option", segStart, items, multi);
      return;
    }
    if (!kind && opts) {
      kind = "option";
      query = el.value.trim();
      start = 0;
    }
    const items =
      kind === "link"
        ? (this.host.suggestLinks?.(query) ?? [])
        : kind === "tag"
          ? (this.host.suggestTags?.(query) ?? [])
          : kind === "option" && opts
            ? // 还是原来的值（刚开始编辑）或空着：列出全部；打了字就按字过滤
              !query || opts[query]
              ? Object.keys(opts)
              : Object.keys(opts).filter((x) => x.toLowerCase().includes(query.toLowerCase()))
            : [];
    if (!kind || !items.length) return this.closeSuggest();
    this.openSuggestList(kind, start, items);
  }

  /**
   * 补全列表：multi（多选列）时默认不选中任何一项，Enter 照常完成编辑，按 ↓ 才挑；
   * heads 是标题补全时每一项显示的标题和级别
   */
  private openSuggestList(kind: SuggestKind, start: number, items: string[], multi?: { before: string[]; after: string[] }, heads?: HeadingCandidate[]): void {
    const doc = this.root.ownerDocument;
    let box = this.suggest?.el;
    if (!box) {
      box = doc.body.appendChild(doc.createElement("div"));
      // 点列表不让编辑框失焦（失焦就提交了）
      box.addEventListener("mousedown", (e) => e.preventDefault());
      box.addEventListener("pointerleave", () => this.markSuggest());
    }
    box.className = "ggt-suggest";
    box.replaceChildren();
    // 状态列：编辑框里的字正好是一个选项（刚进编辑、或打完整了）时列的是全部选项，高亮它自己，Enter 保持原值；高亮第一项的话 Enter 会换掉它
    const first = multi ? -1 : kind === "option" ? Math.max(0, items.indexOf(this.input.value.trim())) : 0;
    items.forEach((it, i) => {
      const row = box.appendChild(doc.createElement("div"));
      row.className = "ggt-suggest-item" + (i === first ? " is-active" : "");
      row.textContent = heads ? heads[i].name : kind === "tag" ? `#${it}` : it;
      // 级别由样式显示在后面
      if (heads) row.dataset.level = `H${heads[i].level}`;
      row.addEventListener("pointermove", (e) => {
        // 列表刚弹出来、按方向键滚动时正好在鼠标底下，不算挪到这一项
        if (e.pointerType === "touch" || (!e.movementX && !e.movementY)) return;
        this.hoverSuggest(i);
      });
      if (kind === "option" && !multi) {
        // 状态列点了就保存、退出编辑：等松开（click）再选，列表才不会在按下时就没了、让这次点击剩下的部分落到下面的格子或正文上
        row.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          this.pressSuggest();
        });
        row.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.pickOption(it);
        });
        return;
      }
      row.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (this.suggest) this.suggest.index = i;
        this.acceptSuggest();
      });
    });
    const cell = this.sel && this.cellEl(this.sel);
    const r = (cell ?? this.input.el).getBoundingClientRect();
    box.setAttribute("style", `left:${Math.round(r.left)}px;top:${Math.round(r.bottom + 4)}px`);
    this.suggest = { kind, start, items, index: first, el: box, multi };
    this.scrollSuggest();
  }

  /** 列表长了能滚动：选到哪儿滚到哪儿。只滚列表自己，scrollIntoView 会连页面一起滚 */
  private scrollSuggest(): void {
    const sg = this.suggest;
    const active = sg?.el.children[sg.index] as HTMLElement | undefined;
    if (!sg || !active) return;
    if (active.offsetTop < sg.el.scrollTop) sg.el.scrollTop = active.offsetTop;
    else if (active.offsetTop + active.offsetHeight > sg.el.scrollTop + sg.el.clientHeight) sg.el.scrollTop = active.offsetTop + active.offsetHeight - sg.el.clientHeight;
  }

  /** 高亮选中的那一项；hover 是鼠标指着、但 Enter 不会选它的那一项（多选列还没用方向键挑时），样式不一样 */
  private markSuggest(hover = -1): void {
    const sg = this.suggest;
    if (!sg) return;
    Array.from(sg.el.children).forEach((c, i) => {
      c.classList.toggle("is-active", i === sg.index);
      c.classList.toggle("is-hover", i === hover && i !== sg.index);
    });
  }

  /**
   * 鼠标挪到一项上：和方向键共用一个高亮，Enter 选的总是高亮的那一项。
   * 多选列还没用方向键挑时只标出来，不算选中：Enter 照常完成编辑
   */
  private hoverSuggest(i: number): void {
    const sg = this.suggest;
    if (!sg) return;
    if (sg.index >= 0) sg.index = i;
    this.markSuggest(i);
  }

  /** 按在状态选项上，到松开（click 之后）或手指滚动列表为止 */
  private pressSuggest(): void {
    const win = this.root.ownerDocument.defaultView ?? window;
    this.suggestPress = true;
    const end = () => {
      win.removeEventListener("pointerup", end, true);
      win.removeEventListener("pointercancel", end, true);
      win.setTimeout(() => (this.suggestPress = false), 0);
    };
    win.addEventListener("pointerup", end, true);
    win.addEventListener("pointercancel", end, true);
    // 输入法还在组字：先让它结束（失焦再拿回来），不然选完以后编辑框还以为在组字，列表再也不出来
    if (this.input.composing) {
      (this.root.ownerDocument.activeElement as HTMLElement | null)?.blur();
      this.input.focus();
    }
  }

  /** 状态列用鼠标、手指点了一个选项：填进去、保存并退出编辑，还选着这一格（和日期列点日历一样） */
  private pickOption(value: string): void {
    if (!this.editing || !this.sel) return;
    // 用 reset 换文字，原因见 pickDate
    this.input.reset(value);
    this.commit();
    this.input.focus();
  }

  /** 补全列表开着时的按键：上下选、Enter / Tab 确认、Esc 关掉。处理了返回 true */
  private onSuggestKey(ev: KeyboardEvent): boolean {
    const sg = this.suggest;
    if (!sg) return false;
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      sg.index = sg.index < 0 && ev.key === "ArrowUp" ? sg.items.length - 1 : (sg.index + (ev.key === "ArrowDown" ? 1 : -1) + sg.items.length) % sg.items.length;
      this.markSuggest();
      this.scrollSuggest();
      return true;
    }
    if (ev.key === "Enter" || ev.key === "Tab") {
      // 多选列表还没挑：交给 Enter / Tab 原来的作用（完成编辑、走格）
      if (sg.index < 0) {
        this.closeSuggest();
        return false;
      }
      this.acceptSuggest();
      return true;
    }
    if (ev.key === "Escape") {
      this.closeSuggest();
      return true;
    }
    return false;
  }

  private acceptSuggest(): void {
    const sg = this.suggest;
    if (!sg) return;
    const el = this.input;
    const v = el.value;
    const caret = el.selectionStart;
    const pick = sg.items[sg.index];
    let insert = pick;
    let rest = v.slice(caret);
    if (sg.kind === "option" && sg.multi) {
      const tags = [...sg.multi.before, pick, ...sg.multi.after];
      el.value = tags.join(", ") + ", ";
      el.setSelectionRange(el.value.length, el.value.length);
      this.closeSuggest();
      this.autosize();
      this.updateSuggest();
      return;
    }
    if (sg.kind === "option") {
      el.value = pick;
      el.setSelectionRange(pick.length, pick.length);
      this.suggestDone = el.value;
      this.closeSuggest();
      this.autosize();
      return;
    }
    if (sg.kind === "link") {
      // 后面已经有 ]] 就不再补
      if (rest.startsWith("]]")) rest = rest.slice(2);
      insert = `${pick}]]`;
    } else insert = `${pick} `;
    el.value = v.slice(0, sg.start) + insert + rest;
    const pos = sg.start + insert.length;
    el.setSelectionRange(pos, pos);
    this.suggestDone = el.value;
    this.closeSuggest();
    this.autosize();
  }

  private closeSuggest(): void {
    this.closeSuggestList();
    this.closeCalendar();
  }

  private closeSuggestList(): void {
    this.suggest?.el.remove();
    this.suggest = null;
  }

  // ---------- 日期列的日历 ----------

  private dailyNote() {
    return this.host.dailyNote?.() ?? null;
  }

  /** 排序日期列时读日记链接用 */
  private dateParser(): ((name: string) => Ymd | null) | undefined {
    const daily = this.dailyNote();
    return daily ? (n) => daily.parse(n) : undefined;
  }

  /** 编辑日期列的格子时在格子下面弹日历：格子里的日期选中、看它那个月；输入了新日期就跟着跳过去 */
  private showCalendar(): void {
    if (!this.sel) return;
    const daily = this.dailyNote();
    const picked = readDate(this.input.value, daily ? (n) => daily.parse(n) : undefined);
    const key = picked ? isoDate(picked) : "";
    const now = new Date();
    if (!this.cal) {
      const doc = this.root.ownerDocument;
      const el = doc.body.appendChild(doc.createElement("div"));
      el.className = "ggt-cal";
      // 点日历不让编辑框失焦（失焦就提交了）
      el.addEventListener("pointerdown", (e) => e.preventDefault());
      el.addEventListener("mousedown", (e) => e.preventDefault());
      this.cal = { el, y: picked?.y ?? now.getFullYear(), m: picked?.m ?? now.getMonth() + 1, key };
    } else if (key !== this.cal.key) {
      this.cal.key = key;
      if (picked) {
        this.cal.y = picked.y;
        this.cal.m = picked.m;
      }
    }
    this.renderCalendar(picked);
  }

  private renderCalendar(picked: Ymd | null): void {
    const cal = this.cal;
    if (!cal) return;
    const doc = this.root.ownerDocument;
    const el = cal.el;
    el.replaceChildren();
    const btn = (parent: HTMLElement, cls: string, text: string, run: () => void, label?: string) => {
      const b = parent.appendChild(doc.createElement("button"));
      b.type = "button";
      b.className = cls;
      b.textContent = text;
      if (label) b.setAttribute("aria-label", label);
      b.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        run();
      });
      return b;
    };
    const shift = (k: number) => {
      const d = new Date(cal.y, cal.m - 1 + k, 1);
      cal.y = d.getFullYear();
      cal.m = d.getMonth() + 1;
      this.renderCalendar(picked);
    };
    const head = el.appendChild(doc.createElement("div"));
    head.className = "ggt-cal-head";
    btn(head, "ggt-cal-nav", "‹", () => shift(-1), t("calPrev"));
    const title = head.appendChild(doc.createElement("span"));
    title.className = "ggt-cal-title";
    title.textContent = t("calMonth").replace("{y}", String(cal.y)).replace("{m}", String(cal.m)).replace("{M}", new Date(cal.y, cal.m - 1, 1).toLocaleString("en", { month: "long" }));
    btn(head, "ggt-cal-nav", "›", () => shift(1), t("calNext"));
    const grid = el.appendChild(doc.createElement("div"));
    grid.className = "ggt-cal-grid";
    const weekStart = Number(t("calWeekStart"));
    const names = t("calWeekdays").split(",");
    for (let i = 0; i < 7; i++) grid.appendChild(doc.createElement("span")).textContent = names[(i + weekStart) % 7];
    for (const s of Array.from(grid.children)) (s as HTMLElement).className = "ggt-cal-wd";
    const first = new Date(cal.y, cal.m - 1, 1);
    const lead = (first.getDay() - weekStart + 7) % 7;
    const now = new Date();
    const today = { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
    for (let i = 0; i < 42; i++) {
      const d = new Date(cal.y, cal.m - 1, 1 - lead + i);
      const v = { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
      const b = btn(grid, "ggt-cal-day", String(v.d), () => this.pickDate(v), isoDate(v));
      if (v.m !== cal.m) b.classList.add("is-other");
      if (isoDate(v) === isoDate(today)) b.classList.add("is-today");
      if (picked && isoDate(v) === isoDate(picked)) b.classList.add("is-picked");
    }
    const foot = el.appendChild(doc.createElement("div"));
    foot.className = "ggt-cal-foot";
    btn(foot, "ggt-cal-btn", t("calToday"), () => this.pickDate(today));
    btn(foot, "ggt-cal-btn", t("calClear"), () => this.pickDate(null));
    // 放在格子下面，下面放不下就放上面
    const cell = this.sel && this.cellEl(this.sel);
    const r = (cell ?? this.input.el).getBoundingClientRect();
    const vw = doc.documentElement.clientWidth;
    const vh = doc.documentElement.clientHeight;
    const box = el.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left, vw - box.width - 8));
    const top = r.bottom + 4 + box.height > vh - 8 && r.top - 4 - box.height > 8 ? r.top - 4 - box.height : r.bottom + 4;
    el.setAttribute("style", `left:${Math.round(left)}px;top:${Math.round(top)}px`);
  }

  /** 日历里点了一天（null 是清空）：按列的写法写进格子并完成编辑 */
  private pickDate(v: Ymd | null): void {
    if (!this.editing || !this.sel) return;
    const ty = colTypeOf(this.table, this.sel.c);
    const daily = ty?.t === "date" && ty.f === "link" ? this.dailyNote() : null;
    // 用 reset 换文字：直接赋值在 CodeMirror 编辑框里算一次输入，提交完它又让这格进入编辑（空的），下一下就把日期清掉了
    this.input.reset(v ? writeDate(v, ty?.t === "date" ? ty.f : undefined, daily ? (x) => daily.name(x) : undefined) : "");
    this.commit();
    this.input.focus();
  }

  private closeCalendar(): void {
    this.cal?.el.remove();
    this.cal = null;
  }

  // ---------- 下拉填充 ----------

  /** 按住填充柄往下 / 上 / 左 / 右拖：虚线框出要填的地方，松开按规律填上，拖出表格就加行加列 */
  private fillDrag(ev: PointerEvent): void {
    const src = this.rangeRect();
    if (!src || this.host.readonly || this.shown) return;
    ev.preventDefault();
    ev.stopPropagation();
    const handle = this.fillHandle;
    try {
      handle.setPointerCapture(ev.pointerId);
    } catch {
      // 合成事件
    }
    this.root.classList.add("is-filling");
    // copy：按住 ⌥ 拖是照抄（松开时按住也算）
    const state: { plan: { dir: FillDir; count: number } | null; copy: boolean } = { plan: null, copy: ev.altKey };
    // 每一行、每一列的屏幕位置（表格外面按最后一行 / 列的大小往外推）
    const rows = Array.from({ length: rowCount(this.table) }, (_, r) => this.lineBox(r, true));
    const cols = this.colLines();
    const indexAt = (v: number, lines: { a: number; b: number }[]) => lineIndexAt(v, lines, lines === cols && this.rtl, true);
    const move = (e: PointerEvent) => {
      state.copy = e.altKey;
      this.root.classList.toggle("is-fill-copy", e.altKey);
      const r = indexAt(e.clientY, rows);
      const c = indexAt(e.clientX, cols);
      const down = r - src.r2;
      const up = src.r1 - r;
      const right = c - src.c2;
      const left = src.c1 - c;
      const best = Math.max(down, up, right, left);
      state.plan = best <= 0 ? null : best === down ? { dir: "down", count: down } : best === right ? { dir: "right", count: right } : best === up ? { dir: "up", count: up } : { dir: "left", count: left };
      this.showFillPreview(src, state.plan, rows, cols);
    };
    const up = (e?: PointerEvent) => {
      if (e && e.type === "pointerup") state.copy = e.altKey;
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", cancel);
      this.root.classList.remove("is-filling", "is-fill-copy");
      this.fillPreview.classList.remove("is-shown");
      const p = state.plan;
      if (!p) return;
      const { table: filledTable, filled } = fillRange(this.table, src, p.dir, p.count, state.copy);
      const table = this.keepHiddenCells(this.table, filledTable, filled);
      if (table === this.table) return;
      // 填完选中整片（原来的 + 填上的）
      this.apply(table, { r: filled.r2, c: filled.c2 });
      this.anchor = { r: filled.r1, c: filled.c1 };
      this.markSel();
    };
    const cancel = () => {
      state.plan = null;
      up();
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", cancel);
  }

  /**
   * 填充跨过隐藏的列：隐藏列里看不见的格子不改（原来的行留原来的字，新加的行空着）。
   * 横跨到看得见的列的合并格照常填
   */
  private keepHiddenCells(prev: Table, next: Table, area: Rect): Table {
    const hid = this.hiddenSet();
    if (!hid.size || next === prev) return next;
    const old = rowCount(prev) - (hasTotal(prev) ? 1 : 0);
    let out = next;
    for (let c = area.c1; c <= area.c2; c++) {
      if (!hid.has(c) || c >= colCount(prev)) continue;
      for (let r = area.r1; r <= area.r2; r++) {
        if (mergeAt(next, r, c) && this.shownAt(r, c)) continue;
        out = setCell(out, r, c, r < old ? (prev.cells[r]?.[c] ?? "") : "");
      }
    }
    return out;
  }

  /** 手指按住选区右下角的圆点拖：从选区左上角扩到手指下的格子，松手出菜单（合并在最上面） */
  private rangeDrag(ev: PointerEvent): void {
    const src = this.rangeRect();
    if (!src || this.host.readonly) return;
    ev.preventDefault();
    ev.stopPropagation();
    this.closePopover();
    const handle = this.fillHandle;
    try {
      handle.setPointerCapture(ev.pointerId);
    } catch {
      // 合成事件
    }
    this.touched = true;
    const start = { r: src.r1, c: src.c1 };
    const rows = Array.from({ length: rowCount(this.table) }, (_, r) => this.lineBox(r, true));
    const cols = this.colLines();
    const indexAt = (v: number, lines: { a: number; b: number }[]) => lineIndexAt(v, lines, lines === cols && this.rtl);
    let last = "";
    const move = (e: PointerEvent) => {
      const to = { r: Math.max(start.r, indexAt(e.clientY, rows)), c: Math.max(start.c, this.visColAt(indexAt(e.clientX, cols))) };
      const key = `${to.r},${to.c}`;
      if (key === last) return;
      last = key;
      this.sel = start;
      this.anchor = null;
      this.setSel(to, false, true);
    };
    const up = (e?: PointerEvent) => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      if (!e || e.type !== "pointerup" || !this.sel) return;
      const b = handle.getBoundingClientRect();
      this.openMenu(this.cellMenu(this.sel), b.left, b.bottom + 10, () => this.touchAvoid());
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  }

  /** 选区连同右下角圆点在屏幕上的上下边：触屏菜单避开这一段 */
  private touchAvoid(): { top: number; bottom: number } | undefined {
    const r = this.rangeRect();
    if (!r) return undefined;
    const a = this.cellEl({ r: r.r1, c: r.c1 })?.getBoundingClientRect();
    const f = this.fillHandle.classList.contains("is-shown") ? this.fillHandle.getBoundingClientRect() : null;
    if (!a) return undefined;
    const bottom = Math.max(this.lineBox(r.r2, true).b, f ? f.bottom + 12 : 0);
    return { top: a.top, bottom };
  }

  /**
   * 每列在屏幕上的起止（按位置找第几列用）。隐藏的列缩成前一列末尾的一条线（前面没有就是后一列开头），
   * 按位置找不会落到它上面（表格左边外面除外，见 visColAt）
   */
  private colLines(): { a: number; b: number }[] {
    const hid = this.hiddenSet();
    const out = Array.from({ length: colCount(this.table) }, (_, c) => (hid.has(c) ? null : this.lineBox(c, false)));
    let prev: { a: number; b: number } | null = null;
    for (let c = 0; c < out.length; c++) {
      const b = out[c];
      if (b) prev = b;
      else if (prev) out[c] = this.rtl ? { a: prev.a, b: prev.a } : { a: prev.b, b: prev.b };
    }
    const next = out.find((b) => b);
    const lines = out.map((b) => b ?? (next ? (this.rtl ? { a: next.b, b: next.b } : { a: next.a, b: next.a }) : { a: 0, b: 0 }));
    return lines;
  }

  /** 按位置找到的列是隐藏的（只会在表格左边外面）：换成最近的看得见的列 */
  private visColAt(c: number): number {
    if (!this.hiddenSet().has(c)) return c;
    const vis = visibleCols(this.table);
    return vis.find((x) => x > c) ?? vis.filter((x) => x < c).pop() ?? c;
  }

  /** 第 i 行（或列）在屏幕上的起止 */
  private lineBox(i: number, row: boolean): { a: number; b: number } {
    if (row) {
      const tr = this.tableEl.rows[i];
      const b = tr?.getBoundingClientRect();
      return b ? { a: b.top, b: b.bottom } : { a: 0, b: 0 };
    }
    const b = this.colBox(i);
    return { a: b.left, b: b.right };
  }

  private showFillPreview(src: Rect, plan: { dir: FillDir; count: number } | null, rows: { a: number; b: number }[], cols: { a: number; b: number }[]): void {
    const pv = this.fillPreview;
    if (!plan) {
      pv.classList.remove("is-shown");
      return;
    }
    const ext = (lines: { a: number; b: number }[], i: number) => {
      if (i < lines.length && i >= 0) return lines[i];
      const last = lines[lines.length - 1];
      const size = Math.max(20, last.b - last.a);
      const k = i - (lines.length - 1);
      // 从右到左的表格：最后一列往左推
      if (lines === cols && this.rtl) return { a: last.a - k * size, b: last.a - (k - 1) * size };
      return { a: last.b + (k - 1) * size, b: last.b + k * size };
    };
    const r1 = plan.dir === "up" ? src.r1 - plan.count : plan.dir === "down" ? src.r2 + 1 : src.r1;
    const r2 = plan.dir === "down" ? src.r2 + plan.count : plan.dir === "up" ? src.r1 - 1 : src.r2;
    const c1 = plan.dir === "left" ? src.c1 - plan.count : plan.dir === "right" ? src.c2 + 1 : src.c1;
    const c2 = plan.dir === "right" ? src.c2 + plan.count : plan.dir === "left" ? src.c1 - 1 : src.c2;
    const top = ext(rows, Math.max(0, r1)).a;
    const bottom = ext(rows, r2).b;
    const ca = ext(cols, Math.max(0, c1));
    const cb = ext(cols, c2);
    const left = Math.min(ca.a, cb.a);
    const right = Math.max(ca.b, cb.b);
    const base = this.scroller.getBoundingClientRect();
    const k = this.scale();
    pv.setAttribute("style", `left:${(left - base.left) / k + this.scroller.scrollLeft}px;top:${(top - base.top) / k + this.scroller.scrollTop}px;width:${(right - left) / k}px;height:${(bottom - top) / k}px`);
    pv.classList.add("is-shown");
  }

  // ---------- 复制粘贴 ----------

  /** 选区里的内容（被合并盖住的格子是空的） */
  private rangeGrid(): string[][] {
    const r = this.rangeRect();
    if (!r) return [];
    const grid: string[][] = [];
    // 隐藏的列不复制（按看到的样子）
    const cols = this.rangeVisCols(r);
    for (let i = r.r1; i <= r.r2; i++) {
      const row: string[] = [];
      // 被合并盖住的格子按看到的样子复制成空的；左上角藏着的合并格，内容算在它看得见的第一列
      for (const j of cols) row.push(this.isShownAnchor(i, j) ? shownText(this.table, i, j) : "");
      grid.push(row);
    }
    return grid;
  }

  private onCopy(ev: ClipboardEvent, cut: boolean): void {
    if (this.editing || !this.sel || !ev.clipboardData) return;
    ev.preventDefault();
    // 只选了一个加密格子、已经解开：复制明文（30 秒后清掉）；选了一片还是复制密文
    if (!this.isMulti() && this.isSecretCell(this.sel)) {
      const plain = this.host.secrets?.()?.peek(this.table.cells[this.sel.r][this.sel.c]);
      if (typeof plain === "string" && plain) {
        ev.clipboardData.setData("text/plain", plain);
        this.host.notice?.(t("encCopied"));
        clearClipboardLater(this.root.ownerDocument.defaultView ?? window, plain);
        if (cut && !this.host.readonly) this.applyKeepRange(clearCells(this.table, this.rangeCells()));
        return;
      }
    }
    const grid = this.rangeGrid();
    const r = this.rangeRect();
    ev.clipboardData.setData("text/plain", toTSV(grid));
    ev.clipboardData.setData("text/html", r ? this.styledHTML(r, this.sourceOf(r), false, true) : toHTML(grid, false));
    if (cut && !this.host.readonly) this.applyKeepRange(clearCells(this.table, this.rangeCells()));
  }

  /**
   * 带样式的 HTML：格子实际显示的底色、文字颜色、加粗、对齐、列宽、合并都写成内联样式，
   * 粘到 Word、飞书、邮件里保留样子。标上 data-ggt，粘回我们自己的表格时用纯文本（Markdown 原文）
   */
  /** 这片格子截成的表格原文（带设置注释）：至少 2 行 2 列才算一张表，不然返回 null */
  private sourceOf(rect: Rect): string[] | null {
    // 隐藏的列不算（按看到的复制）
    if (rect.r2 - rect.r1 < 1 || this.rangeVisCols(rect).length < 2) return null;
    return serializeTable(withoutHiddenCols(subTable(this.table, rect)));
  }

  /** 表格菜单里的复制：整张表带样式（粘到别的笔记原样还原），或者只要 Markdown 表格 */
  private copyWhole(markdownOnly: boolean, cut = false): void {
    if (this.editing) this.commit();
    const tb = this.table;
    const lines = markdownOnly ? serializeTable({ ...tb, meta: {} }) : serializeTable(tb);
    const text = lines.join("\n");
    const win = this.root.ownerDocument.defaultView ?? window;
    const clip = win.navigator.clipboard;
    const done = () => {
      // 剪切：写进剪贴板成功了才删表（删表能 ⌘Z 撤回）；写失败就什么都不删
      if (cut) {
        this.host.notice?.(t("cutTableDone"));
        this.host.onDeleteTable?.();
        return;
      }
      this.host.notice?.(t(markdownOnly ? "copiedMarkdown" : "copiedTable"));
    };
    // Markdown 表格也带一份不带颜色的 HTML 表格：Word、邮件认得出是表格；粘回 Obsidian 用的还是原文（不带设置注释）
    const html = this.styledHTML({ r1: 0, c1: 0, r2: rowCount(tb) - 1, c2: colCount(tb) - 1 }, lines, markdownOnly);
    const item = new win.ClipboardItem({
      "text/plain": new win.Blob([text], { type: "text/plain" }),
      "text/html": new win.Blob([html], { type: "text/html" }),
    });
    void clip.write([item]).then(done);
  }

  /**
   * 复制出去的 HTML 表格（粘到 Word、飞书、邮件）。颜色一律按浅色主题取、半透明的叠在白底上算成实色：
   * 暗色主题下屏幕上的表头、标签是深底浅字，原样带过去在白纸上很难看。plain：只要表格，不带任何颜色
   */
  private styledHTML(rect: Rect, source: readonly string[] | null = null, plain = false, skipHidden = false): string {
    const body = this.root.ownerDocument.body;
    const dark = body.classList.contains("theme-dark");
    // 同一个任务里切过去、取完色马上切回来，屏幕不会闪
    if (dark && !plain) body.classList.replace("theme-dark", "theme-light");
    try {
      return this.buildHTML(rect, source, plain, skipHidden);
    } finally {
      if (dark && !plain) body.classList.replace("theme-light", "theme-dark");
    }
  }

  private buildHTML(rect: Rect, source: readonly string[] | null, plain: boolean, skipHidden = false): string {
    const tb = this.table;
    const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const win = this.root.ownerDocument.defaultView ?? window;
    const cols = Array.from(this.tableEl.querySelectorAll("col"));
    // 复制选区时不要隐藏的列（复制整张表时都要）
    const hid = skipHidden ? this.hiddenSet() : new Set<number>();
    const width = (a: number, b: number) => {
      let n = 0;
      for (let j = a; j <= b; j++) if (!hid.has(j)) n++;
      return n;
    };
    let html = `<table data-ggt="1"${source ? sourceAttr(source) : ""} style="border-collapse:collapse">`;
    html += "<colgroup>";
    const k = this.scale();
    for (let c = rect.c1; c <= rect.c2; c++) if (!hid.has(c)) html += `<col style="width:${Math.round((cols[c] ? this.colBox(c).width || 80 * k : 80 * k) / k)}px">`;
    html += "</colgroup>";
    for (let r = rect.r1; r <= rect.r2; r++) {
      html += "<tr>";
      for (let c = rect.c1; c <= rect.c2; c++) {
        const m = mergeAt(tb, r, c);
        let span = "";
        if (hid.size) {
          // 隐藏的列不写；合并格写在它在这一片里的第一行、看得见的第一列，只跨看得见的列
          if (m) {
            const first = this.visSpan(Math.max(m.c1, rect.c1), Math.min(m.c2, rect.c2))?.[0];
            if (first !== c || Math.max(m.r1, rect.r1) !== r) continue;
            const cs2 = width(c, Math.min(m.c2, rect.c2));
            const rs2 = Math.min(m.r2, rect.r2) - r + 1;
            if (cs2 > 1) span += ` colspan="${cs2}"`;
            if (rs2 > 1) span += ` rowspan="${rs2}"`;
          } else if (hid.has(c)) continue;
        } else {
          // 被合并盖住、而左上角也在复制范围里：不单独写
          if (m && (m.r1 !== r || m.c1 !== c) && m.r1 >= rect.r1 && m.c1 >= rect.c1) continue;
          if (m && m.r1 === r && m.c1 === c) {
            const cs2 = Math.min(m.c2, rect.c2) - c + 1;
            const rs2 = Math.min(m.r2, rect.r2) - r + 1;
            if (cs2 > 1) span += ` colspan="${cs2}"`;
            if (rs2 > 1) span += ` rowspan="${rs2}"`;
          }
        }
        const el = this.cellEl({ r, c });
        const cs = el ? win.getComputedStyle(el) : null;
        const styles = ["border:1px solid #d9d9d9", "padding:6px 10px", `vertical-align:${vAlignOf(tb, c) ?? "top"}`];
        const a = cellAlignOf(tb, r, c) ?? this.defAlign();
        if (a !== "left") styles.push(`text-align:${a}`);
        if (cs) {
          const bg = plain ? null : onWhite(cs.backgroundColor);
          if (bg && bg !== "rgb(255, 255, 255)") styles.push(`background-color:${bg}`);
          if (!plain && fgOf(tb, r, c)) styles.push(`color:${onWhite(cs.color) ?? cs.color}`);
          if (Number(cs.fontWeight) >= 600) styles.push("font-weight:600");
        }
        // 文字大小（整表 × 格子）：粘到 Word 里也大一号 / 小一号
        const size = (tb.meta.fs ?? this.defFontSize()) * (fontSizeOf(tb, r, c) ?? 1);
        if (!plain && size !== 1) styles.push(`font-size:${Math.round(size * 100)}%`);
        // 内容：格子里渲染出来的样子；勾选框换成符号，状态标签带上颜色
        let inner = esc(shownText(tb, r, c)).replace(/\n/g, "<br>");
        const content = el?.querySelector<HTMLElement>(".ggt-content");
        if (content && el && !el.classList.contains("is-editing")) {
          const clone = content.cloneNode(true) as HTMLElement;
          clone.querySelectorAll("input.ggt-check").forEach((b) => b.replaceWith((b as HTMLInputElement).checked ? "☑ " : "☐ "));
          clone.querySelectorAll<HTMLElement>(".ggt-pill").forEach((pill, i) => {
            const orig = content.querySelectorAll<HTMLElement>(".ggt-pill")[i];
            const ps = orig && !plain ? win.getComputedStyle(orig) : null;
            if (ps) pill.setAttribute("style", `background:${onWhite(ps.backgroundColor) ?? ps.backgroundColor};color:${onWhite(ps.color) ?? ps.color};padding:0 8px;border-radius:10px`);
            else pill.removeAttribute("style");
          });
          clone.querySelectorAll("textarea").forEach((x) => x.remove());
          // Obsidian 渲染时外面包了一层 <p>：拆掉（多段的换成 <br>），粘到 Word 里不会多出段落间距
          clone.querySelectorAll(":scope > p").forEach((para, i) => {
            if (i > 0) para.before(clone.ownerDocument.createElement("br"));
            para.replaceWith(...Array.from(para.childNodes));
          });
          inner = clone.innerHTML;
        }
        const tag = r < headRows(this.table) ? "th" : "td";
        html += `<${tag}${span} style="${styles.join(";")}">${inner}</${tag}>`;
      }
      html += "</tr>";
    }
    return html + "</table>";
  }

  private onPaste(ev: ClipboardEvent): void {
    if (!this.sel || this.host.readonly || !ev.clipboardData) return;
    // 编辑时选中了字再粘贴网址或本地路径：包成 [文字](网址)，和 Obsidian 编辑器、脑图节点一样（B 站 FORMORE）
    if (this.editing && !this.input.composing) {
      const from = this.input.selectionStart;
      const to = this.input.selectionEnd;
      const v = this.input.value;
      const link = from !== to ? pastedLink(v.slice(from, to), ev.clipboardData.getData("text/plain")) : null;
      if (link) {
        ev.preventDefault();
        this.input.value = v.slice(0, from) + link + v.slice(to);
        this.input.setSelectionRange(from + link.length, from + link.length);
        this.autosize();
        return;
      }
    }
    const clip = this.editing ? null : tableFromClipboard(ev.clipboardData, this.root.ownerDocument, !!this.host.saveImage);
    const grid = clip?.grid ?? null;
    // 截图、复制的图片：存成附件，格子里插 ![[…]]（剪贴板里是一张表时还是按表粘）
    const image = this.host.saveImage && !(grid && (grid.length > 1 || grid[0].length > 1)) ? imageFrom(ev.clipboardData) : null;
    if (image) {
      ev.preventDefault();
      void this.pasteImage(image);
      return;
    }
    if (!grid) return;
    ev.preventDefault();
    const r = this.rangeRect() ?? { r1: this.sel.r, c1: this.sel.c, r2: this.sel.r, c2: this.sel.c };
    // 复制了一格、选了一片：每格都填上（和 Excel 一样）
    if (grid.length === 1 && grid[0].length === 1 && this.isMulti()) {
      let next = this.table;
      for (const p of this.rangeCells()) {
        const m = mergeAt(next, p.r, p.c);
        if (!m || (m.r1 === p.r && m.c1 === p.c)) next = setCell(next, p.r, p.c, grid[0][0]);
      }
      this.applyKeepRange(next);
      return;
    }
    if (clip?.images.length) void this.pasteClipImages(clip, r.r1, r.c1);
    else this.pasteClip(clip ?? { grid, merges: [], images: [] }, r.r1, r.c1);
  }

  /** 贴一张剪贴板里的表：格子、合并（#36） */
  private pasteClip(clip: ClipTable, r0: number, c0: number): void {
    const { grid } = clip;
    // 隐藏的列跳过：第 k 列贴进 c0 起第 k 个看得见的列（表格右边不够就往后加列）；隐藏列的格子原样不动
    const hid = this.hiddenSet();
    const width = Math.max(...grid.map((x) => x.length));
    const to: number[] = [];
    for (let c = c0; to.length < width; c++) if (!hid.has(c) || c >= colCount(this.table)) to.push(c);
    const span = to[to.length - 1] - c0 + 1;
    const wide =
      span === width
        ? grid
        : grid.map((row, i) => {
            // 贴到合计行上面为止（pasteGrid 在它前面加行）：那以下是新加的空行
            const tb = this.table;
            const end = rowCount(tb) - (hasTotal(tb) && r0 < rowCount(tb) - 1 ? 1 : 0);
            const out = Array.from({ length: span }, (_, j) => (r0 + i < end ? (tb.cells[r0 + i]?.[c0 + j] ?? "") : ""));
            row.forEach((v, k) => (out[to[k] - c0] = v));
            return out;
          });
    let next = pasteGrid(this.table, r0, c0, wide);
    for (const m of clip.merges) next = mergeCells(next, { r1: m.r1 + r0, c1: to[m.c1] ?? m.c1 + c0, r2: m.r2 + r0, c2: to[m.c2] ?? m.c2 + c0 });
    this.anchor = null;
    this.apply(next, { r: r0, c: c0 });
    // 粘贴进来的那一片选中
    if (grid.length > 1 || width > 1) this.setSel({ r: r0 + grid.length - 1, c: to[width - 1] ?? c0 + width - 1 }, true, true);
  }

  /** 表里有嵌在网页里、在电脑上的图：先存成附件，再贴（#36） */
  private async pasteClipImages(clip: ClipTable, r0: number, c0: number): Promise<void> {
    const links: (string | null)[] = [];
    for (const src of clip.images) {
      const file = await imageSrcToFile(src, this.host.localUrl?.bind(this.host));
      links.push(file ? ((await this.host.saveImage?.(file).catch(() => null)) ?? null) : null);
    }
    if (this.destroyed) return;
    if (this.editing) this.commit();
    this.pasteClip({ ...clip, grid: fillImages(clip.grid, clip.images, links), images: [] }, r0, c0);
  }

  /** 从格子里去掉一张图的嵌入 ![[文件名]]（带 |100 这类尺寸的也算），前后多出的空格一起收掉 */
  private removeEmbed(p: Pos, link: string): void {
    const cur = shownText(this.table, p.r, p.c);
    const esc = link.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const next = cur.replace(new RegExp(`[ \\t]?!\\[\\[${esc}(?:\\|[^\\]]*)?\\]\\]`), "").trim();
    if (next !== cur) this.apply(editCell(this.table, p.r, p.c, next), p);
  }

  // ---------- 拖动改格子里图片的大小 ----------

  private hideImgHandle(): void {
    if (this.imgDragging) return;
    this.imgAt = null;
    this.imgHandle.classList.remove("is-shown");
  }

  /** 鼠标移到图片上露出手柄，移开收起 */
  private hoverImg(target: HTMLElement): void {
    if (this.imgHandle.contains(target)) return;
    const img = target.closest<HTMLImageElement>(".ggt-content img");
    if (!img) return this.hideImgHandle();
    if (this.imgAt?.img !== img || this.imgHandle.classList.contains("is-touch")) this.showImgHandle(img);
  }

  /** 给这张图放上手柄；只读、编辑着、拖选着、在原文里对不上是哪一张时不放 */
  private showImgHandle(img: HTMLImageElement): boolean {
    this.hideImgHandle();
    const cell = img.closest<HTMLElement>(".ggt-cell");
    if (!cell || !this.tableEl.contains(cell) || this.host.readonly || this.editing || this.root.classList.contains("is-dragging") || this.root.classList.contains("is-resizing")) return false;
    const p = { r: Number(cell.dataset.r), c: Number(cell.dataset.c) };
    const n = this.embedIndex(img, p);
    if (n < 0) return false;
    this.imgAt = { p, n, img };
    this.placeImgHandle();
    return true;
  }

  /** 这张图是格子原文里的第几个嵌入；对不上是 -1 */
  private embedIndex(img: HTMLImageElement, p: Pos): number {
    const content = img.closest<HTMLElement>(".ggt-content");
    if (!content) return -1;
    const all = cellEmbeds(shownText(this.table, p.r, p.c));
    // 嵌入的笔记、PDF 里面的图片不算；嵌入外面的 iframe 是 ![](视频网址) 画出来的
    const els = [...content.querySelectorAll<HTMLElement>(".internal-embed, img, iframe")].filter((e) => !e.parentElement?.closest(".internal-embed"));
    const embed = img.closest<HTMLElement>(".internal-embed");
    if (embed && !embed.classList.contains("image-embed")) return -1;
    const at = els.indexOf(embed ?? img);
    if (at < 0) return -1;
    if (els.length === all.length) return at;
    // 个数对不上（格子里还有直接写的 <img> 之类）：按地址找，同一个地址的按次序
    const src = (e: HTMLElement) => e.getAttribute("src") ?? "";
    const same = els.filter((e) => src(e) === src(els[at]));
    const hits = all.flatMap((e, i) => (e.link === src(els[at]) ? [i] : []));
    return hits.length === same.length ? hits[same.indexOf(els[at])] : -1;
  }

  /** 手柄放在图片右下角里面一点；图片的角滚出表格的可视区就藏起来 */
  private placeImgHandle(): void {
    const h = this.imgHandle;
    const img = this.imgAt?.img;
    if (!img) return;
    if (!img.isConnected || this.editing) return this.hideImgHandle();
    const b = img.getBoundingClientRect();
    const sc = this.scroller.getBoundingClientRect();
    // 图文混排或文字截断时，图片仍可能有一部分被裁掉，手柄跟着看得见的那条边
    const ct = img.closest<HTMLElement>(".ggt-content")?.getBoundingClientRect();
    const bottom = ct ? Math.min(b.bottom, ct.bottom) : b.bottom;
    const base = this.root.getBoundingClientRect();
    const k = this.scale();
    h.classList.toggle("is-shown", this.imgDragging || (b.width > 0 && b.right > sc.left && b.right <= sc.right + 1));
    h.classList.toggle("is-touch", this.touched);
    h.style.left = `${(b.right - base.left) / k}px`;
    h.style.top = `${(bottom - base.top) / k}px`;
  }

  private startImgResize(ev: PointerEvent): void {
    const at = this.imgAt;
    if (!at || ev.button > 0 || this.host.readonly) return;
    ev.preventDefault();
    ev.stopPropagation();
    const { img } = at;
    const els = [img.closest<HTMLElement>(".internal-embed.image-embed"), img].filter((e): e is HTMLElement => !!e);
    // 这一格里别的图片写着的宽度：把正在拖的这张缩小时，列不能窄过它们
    const content = img.closest<HTMLElement>(".ggt-content");
    const others = widestEmbed(setEmbedWidth(shownText(this.table, at.p.r, at.p.c), at.n, null));
    const before = els.map((e) => ({ width: e.getAttribute("width"), height: e.getAttribute("height") }));
    const k = this.scale();
    const widthNow = () => img.getBoundingClientRect().width / k;
    const startW = widthNow();
    let w = startW;
    let moved = false;
    this.imgDragging = true;
    this.root.classList.add("is-img-resizing");
    this.resizeBar.classList.remove("is-shown");
    this.rowResizeBar.classList.remove("is-shown");
    try {
      this.imgHandle.setPointerCapture(ev.pointerId);
    } catch {
      // 合成事件
    }
    const move = (e: PointerEvent) => {
      const dx = (e.clientX - ev.clientX) / k;
      if (!moved && Math.abs(dx) < 2) return;
      moved = true;
      w = Math.max(CELL_IMG_MIN, Math.round(startW + dx));
      // 和写进笔记以后画出来的一样：宽度写在 width 属性上，松手重画不会跳
      for (const el of els) {
        el.setAttribute("width", String(w));
        el.removeAttribute("height");
      }
      this.syncImageSize(img);
      content?.style.setProperty("--ggt-img-w", `${Math.max(w, others)}px`);
      this.placeImgHandle();
      this.placeHandles();
    };
    const up = (e: PointerEvent) => {
      this.imgHandle.removeEventListener("pointermove", move);
      this.imgHandle.removeEventListener("pointerup", up);
      this.imgHandle.removeEventListener("pointercancel", up);
      this.imgDragging = false;
      this.root.classList.remove("is-img-resizing");
      if (!moved) return;
      if (e.type !== "pointercancel") {
        // 列宽定死了的，图片最宽到格子边：按看到的宽度存
        this.saveImgWidth(Math.min(w, Math.round(widthNow())));
        return;
      }
      els.forEach((el, i) => {
        for (const a of ["width", "height"] as const) {
          const v = before[i][a];
          if (v === null) el.removeAttribute(a);
          else el.setAttribute(a, v);
        }
      });
      this.syncImageSize(img);
      const old = widestEmbed(shownText(this.table, at.p.r, at.p.c));
      if (old) content?.style.setProperty("--ggt-img-w", `${old}px`);
      else content?.style.removeProperty("--ggt-img-w");
      this.placeImgHandle();
    };
    this.imgHandle.addEventListener("pointermove", move);
    this.imgHandle.addEventListener("pointerup", up);
    this.imgHandle.addEventListener("pointercancel", up);
  }

  /** 把宽度写进图片链接（null 去掉宽度，回到默认大小） */
  private saveImgWidth(width: number | null): void {
    const at = this.imgAt;
    if (!at || this.host.readonly) return;
    const { p, n } = at;
    const cur = shownText(this.table, p.r, p.c);
    const next = setEmbedWidth(cur, n, width);
    if (next === cur) return;
    // 手指拖的不把焦点放进格子，免得弹出键盘
    this.apply(editCell(this.table, p.r, p.c, next), this.touched ? undefined : p);
    if (!this.touched) return;
    // 手机上手柄留在这张图上，能接着调（图片是异步画出来的，等一下再找）
    window.setTimeout(() => {
      if (this.destroyed || this.editing) return;
      const img = [...(this.cellEl(p)?.querySelectorAll<HTMLImageElement>(".ggt-content img") ?? [])].find((x) => this.embedIndex(x, p) === n);
      if (img) this.showImgHandle(img);
    }, 200);
  }

  /**
   * 看大图：能缩放、拖动，点空白处或按 Esc 关掉（见 core/image-viewer.ts）。
   * all 是同一组的图（默认这张表看得见的格子里的图，按格子顺序；隐藏的列不画格子，搜索筛掉、折叠起来的行
   * 格子还在但 display:none，不算进去）：←/→、箭头按钮、左右滑切换
   */
  private openLightbox(
    img: HTMLImageElement,
    all = [...this.root.querySelectorAll<HTMLImageElement>(".ggt-cell img")].filter((x) => x === img || x.getClientRects().length > 0),
  ): void {
    if (this.root.ownerDocument.querySelector(".ggt-lightbox")) return;
    const gallery = { items: all.map((x) => ({ src: x.dataset.full || x.currentSrc || x.src, alt: x.alt })), index: Math.max(0, all.indexOf(img)) };
    openImageViewer(img, "ggt-lightbox", { close: t("closeImage"), rotate: t("rotateImage") }, undefined, gallery);
  }

  /** 图片存好以后插进格子：编辑中插在光标处；只是选中就接在格子原有内容后面（不覆盖） */
  private async pasteImage(file: File): Promise<void> {
    const p = this.sel;
    const editing = this.editing;
    const from = editing ? this.input.selectionStart : 0;
    const to = editing ? this.input.selectionEnd : 0;
    const md = await this.host.saveImage?.(file);
    if (!md || this.destroyed || !p) return;
    if (editing && this.editing && this.sel?.r === p.r && this.sel.c === p.c) {
      const v = this.input.value;
      this.input.value = v.slice(0, from) + md + v.slice(to);
      this.input.setSelectionRange(from + md.length, from + md.length);
      this.autosize();
      return;
    }
    if (this.editing) this.commit();
    const cur = shownText(this.table, p.r, p.c);
    this.apply(editCell(this.table, p.r, p.c, cur.trim() ? `${cur} ${md}` : md), p);
  }

  // ---------- 触屏 ----------

  /**
   * 手指按在格子上：轻点是选中并进入编辑（键盘弹出来），滑动是滚动（什么都不做）。
   * 按住不动半秒：选中这一格；接着不松手拖，就从这一格框选到手指下的格子（群友在路上建议：右下角的圆点太难按），
   * 松手出菜单（框选了就是选区的菜单，「合并单元格」在最上面）；按住后没拖就松手，是这一格的菜单。
   * 不在按下时 preventDefault，滚动照常；长按生效后才拦住这次触摸的滚动
   */
  private touchStart(ev: PointerEvent, p: Pos, onLink = false): void {
    this.touchCancel?.();
    const doc = this.root.ownerDocument;
    const x0 = ev.clientX;
    const y0 = ev.clientY;
    let moved = false;
    let pressed = false;
    let dragged = false;
    let lastX = x0;
    let lastY = y0;
    let rows: { a: number; b: number }[] = [];
    let cols: { a: number; b: number }[] = [];
    let last = "";
    this.touchActive = true;
    this.touchPressed = false;
    const indexAt = (v: number, lines: { a: number; b: number }[]) => lineIndexAt(v, lines, lines === cols && this.rtl);
    const timer = window.setTimeout(() => {
      if (moved) return;
      pressed = true;
      this.touchPressed = true;
      this.longPressAt = performance.now();
      this.suppressClickUntil = this.longPressAt + 1000;
      // 编辑着（空格子里长按）：先收起编辑，键盘下去，菜单不被挡
      if (this.editing) this.commit();
      this.touched = true;
      this.setSel(p, false);
      this.dropKeyboard();
      // 系统已经选上了的字（拦晚了）：清掉
      const ws = doc.getSelection();
      if (ws && !ws.isCollapsed && this.tableEl.contains(ws.anchorNode)) ws.removeAllRanges();
      this.root.classList.add("is-pressing");
      // 安卓上轻轻震一下：告诉手指「可以拖了」（iPhone 的浏览器不支持，有选中框变化）
      try {
        navigator.vibrate?.(10);
      } catch {
        // 不支持
      }
    }, 500);
    const measure = () => {
      rows = Array.from({ length: rowCount(this.table) }, (_, r) => this.lineBox(r, true));
      cols = this.colLines();
    };
    const selectAt = (x: number, y: number) => {
      const to = { r: indexAt(y, rows), c: this.visColAt(indexAt(x, cols)) };
      const key = `${to.r},${to.c}`;
      if (key === last) return;
      last = key;
      this.sel = p;
      this.anchor = null;
      this.setSel(to, false, true);
    };
    // 框选时手指拖到边上：表格左右滚、笔记上下滚，选区跟着扩（群友在路上：拖出屏幕就选不到了）。
    // 越靠边滚得越快；底部多留一些（手机上 Obsidian 的工具栏盖在下面）
    const win = this.root.ownerDocument.defaultView ?? window;
    let raf = 0;
    const EDGE = 44;
    const EDGE_BOTTOM = 72;
    const speed = (depth: number, edge: number) => Math.ceil((Math.min(edge, Math.max(0, depth)) / edge) * 16);
    const tick = () => {
      raf = 0;
      if (!dragged) return;
      let dx = 0;
      let dy = 0;
      const sc = this.scroller;
      if (sc.scrollWidth > sc.clientWidth + 1) {
        const r = sc.getBoundingClientRect();
        const offset = this.leftOffset(sc);
        if (lastX > r.right - EDGE && offset < sc.scrollWidth - sc.clientWidth - 0.5) dx = speed(lastX - (r.right - EDGE), EDGE);
        else if (lastX < r.left + EDGE && offset > 0.5) dx = -speed(r.left + EDGE - lastX, EDGE);
      }
      if (!this.outer) this.findOuter?.();
      const out = this.outer;
      if (out && out.scrollHeight > out.clientHeight + 1) {
        const r = out.getBoundingClientRect();
        const vv = win.visualViewport;
        const top = Math.max(r.top, vv ? vv.offsetTop : 0);
        const bottom = Math.min(r.bottom, vv ? vv.offsetTop + vv.height : win.innerHeight);
        if (lastY > bottom - EDGE_BOTTOM && out.scrollTop < out.scrollHeight - out.clientHeight) dy = speed(lastY - (bottom - EDGE_BOTTOM), EDGE_BOTTOM);
        else if (lastY < top + EDGE && out.scrollTop > 0) dy = -speed(top + EDGE - lastY, EDGE);
      }
      if (dx) sc.scrollLeft += dx;
      if (dy) out!.scrollTop += dy;
      if (dx || dy) {
        measure();
        selectAt(lastX, lastY);
      }
      raf = win.requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      if (!pressed) {
        if (Math.hypot(e.clientX - x0, e.clientY - y0) > 8) {
          moved = true;
          window.clearTimeout(timer);
        }
        return;
      }
      lastX = e.clientX;
      lastY = e.clientY;
      if (!dragged) {
        if (Math.hypot(e.clientX - x0, e.clientY - y0) < 8) return;
        dragged = true;
        this.closePopover();
        measure();
        raf = win.requestAnimationFrame(tick);
      }
      selectAt(e.clientX, e.clientY);
    };
    // 长按生效后手指再动，浏览器会当成滚动页面（并取消这次触摸）：拦下来
    const block = (e: TouchEvent) => {
      if (pressed && e.cancelable) e.preventDefault();
    };
    // 系统的长按选字（iOS 按住半秒左右自己开始选字，会把一整行选上）：这次触摸期间不让它开始。
    // 正在编辑的输入框里照旧（挪光标、选字）
    const noSelect = (e: Event) => {
      if (!this.input.contains(e.target as Node)) e.preventDefault();
    };
    // 拦住长按链接/图片引发的系统拖拽，避免松手前中断触屏手势
    const noDrag = (e: Event) => {
      if (!this.input.contains(e.target as Node)) e.preventDefault();
    };
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      window.clearTimeout(timer);
      if (raf) win.cancelAnimationFrame(raf);
      raf = 0;
      doc.removeEventListener("pointermove", move, true);
      doc.removeEventListener("pointerup", end, true);
      doc.removeEventListener("pointercancel", end, true);
      doc.removeEventListener("touchmove", block, true);
      doc.removeEventListener("selectstart", noSelect, true);
      doc.removeEventListener("dragstart", noDrag, true);
      this.root.classList.remove("is-pressing");
      this.touchActive = false;
      this.touchPressed = false;
      if (this.touchCancel === cleanup) this.touchCancel = null;
    };
    this.touchCancel = cleanup;
    const end = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      cleanup();
      if (pressed) {
        const now = performance.now();
        this.longPressAt = now;
        this.suppressClickUntil = now + 800;
        if (e.type === "pointerup") this.suppressTouchEndUntil = now + 80;
        if (!this.sel) return;
        if (dragged) this.openMenu(this.cellMenu(this.sel), lastX, lastY + 10, () => this.touchAvoid());
        else this.openMenu(this.cellMenu(p, onLink), x0, y0, () => this.touchAvoid());
        return;
      }
      if (moved || e.type === "pointercancel" || onLink) return;
      const same = this.sel && this.sel.r === p.r && this.sel.c === p.c;
      if (same && this.editing) return;
      // 手指点图片：先选中这一格、露出改大小的手柄；再点一下才进编辑（进了编辑图片就变成源码，没法拖）
      const img = (ev.target as HTMLElement).closest<HTMLImageElement>(".ggt-content img");
      if (img && this.imgAt?.img !== img) {
        this.setSel(p, false);
        this.dropKeyboard();
        if (this.showImgHandle(img)) return;
      }
      // 进编辑后图片收起来、输入框只有一行字高：浏览器随后补发的 mousedown 落在输入框外面，焦点被笔记正文拿走，
      // 刚进的编辑马上又退了。这一下的 touchend 拦掉，就不补发了
      if (img) img.addEventListener("touchend", (e) => e.cancelable && e.preventDefault(), { once: true, passive: false });
      this.setSel(p, true);
      this.startEdit(true);
    };
    doc.addEventListener("pointermove", move, true);
    doc.addEventListener("pointerup", end, true);
    doc.addEventListener("pointercancel", end, true);
    doc.addEventListener("touchmove", block, { capture: true, passive: false });
    doc.addEventListener("selectstart", noSelect, true);
    doc.addEventListener("dragstart", noDrag, true);
  }

  // ---------- 列宽 ----------

  /** 指针离哪条列边线（每列的右边）不到 4 像素，就把调列宽的线放到那里；不在附近就藏起来 */
  private placeResizeBar(x: number, y: number): void {
    const bar = this.resizeBar;
    if (this.colLocked()) {
      bar.classList.remove("is-shown", "is-touch");
      return;
    }
    bar.classList.remove("is-touch");
    const t = this.tableEl.getBoundingClientRect();
    let hit = -1;
    let at = 0;
    // 指针在填充柄上：那是拖填充，不是调列宽（填充柄正好在选区右下角的列边线上）
    const fb = this.fillHandle.classList.contains("is-shown") ? this.fillHandle.getBoundingClientRect() : null;
    const onFill = !!fb && x >= fb.left - 4 && x <= fb.right + 4 && y >= fb.top - 4 && y <= fb.bottom + 4;
    // 指针在隐藏列的标记上：那是点标记显示隐藏的列，不是调列宽（标记正好在列边线上）
    const onMark = Array.from(this.tableEl.querySelectorAll<HTMLElement>(".ggt-hidden-mark")).some((m) => {
      const b = m.getBoundingClientRect();
      return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
    });
    if (!onFill && !onMark && y >= t.top && y <= t.bottom && !this.root.classList.contains("is-dragging")) {
      // 指针所在的格子：合并格跨了几列，它里面的列分界线不能拖（点在合并格中间是点格子）
      const under = Array.from(this.tableEl.querySelectorAll<HTMLTableCellElement>(".ggt-cell")).find((el) => {
        const b = el.getBoundingClientRect();
        return x >= b.left - 4 && x <= b.right + 4 && y >= b.top && y <= b.bottom && el.colSpan > 1;
      });
      let c1 = under ? Number(under.dataset.c) : -1;
      let c2 = under ? c1 + under.colSpan - 1 : -1;
      // 横跨隐藏列的合并格：按它在表里占的列算
      const um = under ? mergeAt(this.table, Number(under.dataset.r), c1) : null;
      if (um) [c1, c2] = this.visSpan(um.c1, um.c2) ?? [um.c1, um.c2];
      const boxes = this.colBoxes();
      boxes.forEach((box, c) => {
        // 隐藏的列没有边线可拖
        if ((c >= c1 && c < c2) || !box.width) return;
        // 拖的是每列结尾那条边：从左到右是右边线，从右到左是左边线（#23）
        const end = this.rtl ? box.left : box.right;
        if (hit < 0 && Math.abs(x - end) <= 4) {
          hit = c;
          at = end;
        }
      });
    }
    if (hit < 0) {
      bar.classList.remove("is-shown");
      return;
    }
    const base = this.root.getBoundingClientRect();
    bar.dataset.c = String(hit);
    const k = this.scale();
    bar.setAttribute("style", `left:${(at - base.left) / k - 4}px;top:${(t.top - base.top) / k}px;height:${t.height / k}px`);
    bar.classList.add("is-shown");
  }

  /**
   * 触屏上没有「鼠标移到列边线」：点选一格后，在这一列的右边线上放一个能拖的把手（同一根调列宽的线，带个圆点），
   * 拖动改列宽、双击恢复自动列宽。只在最近一次是用手指点的、选着一格时出现（轻点进了编辑也在，拖之前先保存这一格）
   */
  private placeTouchResize(): void {
    const bar = this.resizeBar;
    if (this.resize) return;
    const cell = this.touched && this.sel && !this.isMulti() && !this.host.readonly && !this.colLocked() ? this.cellEl(this.sel) : null;
    if (!cell || !cell.isConnected) {
      if (bar.classList.contains("is-touch")) bar.classList.remove("is-shown", "is-touch");
      return;
    }
    const c = Number(cell.dataset.c) + ((cell as HTMLTableCellElement).colSpan || 1) - 1;
    const col = this.tableEl.querySelectorAll("col")[c];
    if (!col) return;
    const t = this.tableEl.getBoundingClientRect();
    const base = this.root.getBoundingClientRect();
    const k = this.scale();
    const box = this.colBox(c);
    const at = this.rtl ? box.left : box.right;
    // 这条边线横着滚出了表格的可视区：把手先藏起来（还带着 is-touch，滚回来时重新放）。
    // 不藏的话把手画在笔记右边外面，把笔记撑宽，iPhone 上一进编辑整篇笔记往左偏（2026-12-10 真机查到）
    const sc = this.scroller.getBoundingClientRect();
    if (at < sc.left - 1 || at > sc.right + 1) {
      bar.classList.remove("is-shown");
      bar.classList.add("is-touch");
      return;
    }
    bar.dataset.c = String(c);
    bar.setAttribute("style", `left:${(at - base.left) / k - 4}px;top:${(t.top - base.top) / k}px;height:${t.height / k}px`);
    // 把手的圆点放在选中那一格的高度上，手指好找
    const cb = cell.getBoundingClientRect();
    bar.style.setProperty("--ggt-grip-y", `${(cb.top + cb.height / 2 - t.top) / k}px`);
    bar.classList.add("is-shown", "is-touch");
  }

  /** 这张表锁定了列宽（见 TableMeta.lock） */
  private colLocked(): boolean {
    return this.table.meta.lock === 1;
  }

  private startResize(ev: PointerEvent, handle: HTMLElement): void {
    if (this.host.readonly || this.colLocked()) return;
    ev.preventDefault();
    ev.stopPropagation();
    // 触屏上编辑着就拖把手：先把这一格存了，改完列宽重画时不丢字
    if (this.editing) this.commit();
    const c = Number(handle.dataset.c);
    const col = this.tableEl.querySelectorAll("col")[c];
    if (!col || Number.isNaN(c)) return;
    const k = this.scale();
    // 撑满的表（还有设置「默认撑满」下没设过列宽、正铺满着的）：总宽不变，只在这条线两边的两列之间挪宽度。
    // 按下时把各列眼前的宽度写死（固定布局），拖的时候别的列不跟着动。最右边那条线是表格的外边，拖它就是不要撑满了
    const fill = this.fillLike();
    // 右边隔着隐藏的列：和右边看得见的那一列之间挪
    const nextVis = visibleCols(this.table).find((x) => x > c);
    const pair = fill && nextVis !== undefined ? nextVis : -1;
    let frozen: number[] = [];
    if (pair >= 0) {
      frozen = this.colWidths();
      const cols = Array.from(this.tableEl.querySelectorAll<HTMLElement>("colgroup > col"));
      cols.forEach((x, i) => (x.style.width = `${frozen[i]}px`));
      this.tableEl.style.width = `${frozen.reduce((a, b) => a + b, 0)}px`;
      this.root.classList.add("is-fit");
    }
    this.resize = { c, startX: ev.clientX, startW: this.colBox(c).width / k, col, fitW: pair < 0 && this.root.classList.contains("is-fit") ? parseFloat(this.tableEl.style.width) || 0 : 0, scale: this.fitScale, pair, frozen, fill };
    const resizeCols = pair >= 0 ? [c, pair] : [c];
    const resizingCells: HTMLElement[] = [];
    for (const row of this.grid) {
      for (const colIdx of resizeCols) {
        const el = row?.[colIdx];
        if (el && el.classList.contains("is-auto-width") && el.classList.contains("is-rh")) resizingCells.push(el);
      }
    }
    let releasedAuto = false;
    const startLeft = parseFloat(handle.style.left) || 0;
    // 触屏把手的圆点高度（重写 style 时别丢了）
    const grip = handle.style.getPropertyValue("--ggt-grip-y");
    handle.classList.add("is-active");
    this.root.classList.add("is-resizing");
    try {
      handle.setPointerCapture(ev.pointerId);
    } catch {
      // 合成事件
    }
    const move = (e: PointerEvent) => {
      const r = this.resize;
      if (!r) return;
      if (!releasedAuto && resizingCells.length) {
        releasedAuto = true;
        for (const el of resizingCells) el.classList.add("is-col-resizing");
      }
      // 从右到左：往左拖是变宽
      let w = Math.max(40, Math.round(r.startW + ((e.clientX - r.startX) / k) * (this.rtl ? -1 : 1)));
      if (r.pair >= 0) {
        // 撑满：两列加起来不变，右边那列至少留 40
        const both = r.frozen[r.c] + r.frozen[r.pair];
        w = Math.min(w, Math.floor(both - 40));
        const next = this.tableEl.querySelectorAll<HTMLElement>("colgroup > col")[r.pair];
        if (next) next.style.width = `${both - w}px`;
      }
      r.col.style.width = `${w}px`;
      this.placeFrozen();
      // 按比例缩着的表（table-layout: fixed、总宽写死）：总宽跟着这一列变，别的列不动
      if (r.fitW) this.tableEl.style.width = `${r.fitW - r.startW + w}px`;
      // 线跟着鼠标走
      const tr = this.tableEl.getBoundingClientRect();
      const base = this.root.getBoundingClientRect();
      handle.setAttribute("style", `left:${startLeft + (w - r.startW) * (this.rtl ? -1 : 1)}px;top:${(tr.top - base.top) / k}px;height:${tr.height / k}px`);
      if (grip) handle.style.setProperty("--ggt-grip-y", grip);
      this.placeHandles();
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      handle.classList.remove("is-active");
      this.root.classList.remove("is-resizing");
      if (releasedAuto) for (const el of resizingCells) el.classList.remove("is-col-resizing");
      const r = this.resize;
      this.resize = null;
      if (!r) return;
      const w = parseFloat(r.col.style.width);
      // 没拖动（按下就松开）：自动宽度的列 style 里没有宽度，w 是 NaN，也算没改
      if (!(Math.abs(w - r.startW) >= 1)) {
        if (releasedAuto && r.pair < 0 && !widthOf(this.table, r.c)) r.col.style.removeProperty("width");
        this.fitCols();
        return;
      }
      if (r.pair >= 0) {
        // 撑满：存眼前（现在正文宽度下）的像素、记上撑满，旧版本和没装插件时照这个像素显示
        const ws = r.frozen.slice();
        ws[r.c] = w;
        ws[r.pair] = r.frozen[r.c] + r.frozen[r.pair] - w;
        this.apply(setFit(this.visWidths(ws), true));
        return;
      }
      if (r.fill && this.fillMode()) {
        // 撑满的表拖最右边那条线：改的是整张表的宽度，按眼前的宽度存、去掉撑满；拖得比正文宽就和平常一样记 wide
        const avail = this.availWidth();
        const wide = this.root.dataset.defFit === "1" && avail > 0 && this.tableEl.offsetWidth > avail + 1;
        this.apply(setWide(setFit(this.visWidths(this.colWidths()), false), wide));
        return;
      }
      // 开着「列宽按比例缩放」时，拖得表格比正文宽了：用户就是想让这张表左右滑动，记下来，以后不缩它（群里反馈）；
      // 拖回正文以内就去掉，又跟着缩放。缩着拖的那次，各列按眼前看到的宽度存，松手后和拖到的一样宽
      // 没开这个设置：不记也不清，留着这张表原来的标记
      const fit = this.root.dataset.defFit === "1";
      const avail = this.availWidth();
      const wide = fit && avail > 0 && this.tableEl.offsetWidth > avail + 1;
      if (wide) this.apply(setWide(r.scale !== 1 ? this.visWidths(this.colWidths()) : setWidth(this.table, r.c, w), true));
      else {
        // 缩着拖的：看到的宽度换算回没缩时的宽度再存，重新缩放后和拖到的差不多
        const n = setWidth(this.table, r.c, Math.round(w / r.scale));
        this.apply(fit ? setWide(n, false) : n);
      }
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  }

  // ---------- 行高 ----------

  /**
   * 指针离哪一行的下边线不到 4 像素，就把调行高的线放到那里（列宽的线出来时让给它、在填充柄上时不出）。
   * 跨几行的合并格里面的分界线不能拖
   */
  private placeRowResizeBar(x: number, y: number, off = false): void {
    const bar = this.rowResizeBar;
    // 触屏的把手跟着选中走（placeTouchRowResize），手指滑动时不收
    const hide = () => {
      if (!bar.classList.contains("is-touch")) bar.classList.remove("is-shown");
    };
    if (off || this.host.readonly || this.cardMode() || this.resizeBar.classList.contains("is-shown") || this.root.classList.contains("is-dragging") || this.root.classList.contains("is-resizing")) return hide();
    const t = this.tableEl.getBoundingClientRect();
    const sc = this.scroller.getBoundingClientRect();
    const left = Math.max(t.left, sc.left);
    const right = Math.min(t.right, sc.right);
    if (x < left || x > right || y < t.top || y > t.bottom + 1) return hide();
    // 只在首列（横着滚过就是看得见的第一列）的行边线上能拖：在表格中间上下划过不会一路闪（#35）
    // 线已经亮着时沿着这条边线横着挪不收（线是横贯整张表的，从哪儿按下去都能拖）
    const kept = bar.classList.contains("is-shown") && !bar.classList.contains("is-touch");
    const first = kept ? null : this.firstVisibleColBox(left, right);
    if (!kept && (!first || x < first.left || x > first.right)) return hide();
    const fb = this.fillHandle.classList.contains("is-shown") ? this.fillHandle.getBoundingClientRect() : null;
    if (fb && x >= fb.left - 4 && x <= fb.right + 4 && y >= fb.top - 4 && y <= fb.bottom + 4) return hide();
    const n = this.shownRows();
    let hit = -1;
    let at = 0;
    for (let i = 0; i < n; i++) {
      const b = this.tableEl.rows[i]?.getBoundingClientRect();
      if (!b || !b.height) continue;
      if (Math.abs(y - b.bottom) <= 4) {
        hit = i;
        at = b.bottom;
        break;
      }
      if (b.top > y + 4) break;
    }
    if (hit < 0) return hide();
    // 指针所在那一列：这条线是合并格里面的线（上下两行是同一个格子）就不能拖
    const boxes = this.colBoxes();
    const c = boxes.findIndex((b) => x >= Math.min(b.left, b.right) && x <= Math.max(b.left, b.right));
    if (c >= 0 && hit + 1 < n && this.grid[hit]?.[c] && this.grid[hit][c] === this.grid[hit + 1]?.[c]) return hide();
    const base = this.root.getBoundingClientRect();
    const k = this.scale();
    bar.dataset.r = String(hit);
    bar.setAttribute("style", `left:${(left - base.left) / k}px;top:${(at - base.top) / k - 4}px;width:${(right - left) / k}px`);
    bar.classList.add("is-shown");
  }

  /**
   * 触屏上没有「鼠标移到行的下边线」（iPhone 真机上没法调行高）：点选一格后，在这一格的下边线中间放一个横着的圆点把手，
   * 上下拖改这一行（选着整几行时是这几行）的高度，双击恢复自动。把手只占圆点那一小块，不挡下一行的格子
   */
  private placeTouchRowResize(): void {
    const bar = this.rowResizeBar;
    if (this.rowResize) return;
    const cell = this.touched && this.sel && !this.host.readonly && !this.cardMode() ? this.cellEl(this.sel) : null;
    if (!cell || !cell.isConnected) {
      if (bar.classList.contains("is-touch")) bar.classList.remove("is-shown", "is-touch");
      return;
    }
    const r = Number(cell.dataset.r) + ((cell as HTMLTableCellElement).rowSpan || 1) - 1;
    const tr = this.tableEl.rows[r];
    if (!tr) return;
    const b = tr.getBoundingClientRect();
    const cb = cell.getBoundingClientRect();
    const base = this.root.getBoundingClientRect();
    const k = this.scale();
    // 格子比可视区宽时（长文字列，横向滚着）放在看得见的那一段中间，不然圆点在屏幕外
    const sc = this.scroller.getBoundingClientRect();
    const mid = (Math.max(cb.left, sc.left) + Math.min(cb.right, sc.right)) / 2;
    bar.dataset.r = String(r);
    bar.setAttribute("style", `left:${(mid - base.left) / k - 22}px;top:${(b.bottom - base.top) / k - 4}px;width:44px`);
    bar.classList.add("is-shown", "is-touch");
  }

  /** 拖第 r 行的下边线时一起改高度的行：选着整几行（点行手柄选的）、拖的是其中一行时是这几行，否则只有这一行 */
  private rowsWith(r: number): number[] {
    const rect = this.isMulti() ? this.rangeRect() : null;
    const vis = visibleCols(this.table);
    if (rect && rect.c1 <= (vis[0] ?? 0) && rect.c2 >= (vis[vis.length - 1] ?? colCount(this.table) - 1) && r >= rect.r1 && r <= rect.r2) return Array.from({ length: rect.r2 - rect.r1 + 1 }, (_, i) => rect.r1 + i);
    return [r];
  }

  /** 拖动时先直接改这一行的样子（松手才写进文件） */
  private liveRowHeight(r: number, h: number): void {
    const tr = this.tableEl.rows[r];
    if (!tr) return;
    tr.classList.add("has-rh");
    tr.style.height = `${h}px`;
    for (const el of this.grid[r] ?? []) {
      if (!el || Number(el.dataset.r) !== r || (el as HTMLTableCellElement).rowSpan > 1) continue;
      el.classList.add("is-rh");
      el.setCssProps({ "--ggt-rh": `${h}px` });
    }
  }

  private startRowResize(ev: PointerEvent): void {
    if (this.host.readonly || ev.button > 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (this.editing) this.commit();
    const bar = this.rowResizeBar;
    const r = Number(bar.dataset.r);
    const tr = this.tableEl.rows[r];
    if (!tr || Number.isNaN(r)) return;
    const k = this.scale();
    const rows = this.rowsWith(r);
    const st = { r, rows, startY: ev.clientY, startH: tr.getBoundingClientRect().height / k, k };
    this.rowResize = st;
    const startTop = parseFloat(bar.style.top) || 0;
    let h = Math.round(st.startH);
    let moved = false;
    bar.classList.add("is-active");
    this.root.classList.add("is-row-resizing");
    try {
      bar.setPointerCapture(ev.pointerId);
    } catch {
      // 合成事件
    }
    const move = (e: PointerEvent) => {
      if (!moved && Math.abs(e.clientY - st.startY) < 1) return;
      moved = true;
      h = Math.max(ROW_MIN_H, Math.round(st.startH + (e.clientY - st.startY) / k));
      for (const i of rows) this.liveRowHeight(i, h);
      // 线跟着这一行的下边走（行比内容矮不下去时停在内容底下）
      const b = tr.getBoundingClientRect();
      const base = this.root.getBoundingClientRect();
      bar.style.top = `${(b.bottom - base.top) / k - 4}px`;
      this.placeFrozen();
      this.placeHandles();
    };
    const up = () => {
      bar.removeEventListener("pointermove", move);
      bar.removeEventListener("pointerup", up);
      bar.removeEventListener("pointercancel", up);
      bar.classList.remove("is-active");
      this.root.classList.remove("is-row-resizing");
      this.rowResize = null;
      // 只是点了一下（双击的第一下）：什么都没改，线留着，第二下才落得到它上面。
      // 触屏把手上 iOS 不发 dblclick（真机上第二下落到格子里进了编辑）：自己数，400ms 内点两下就恢复自动行高
      if (!moved) {
        if (bar.classList.contains("is-touch")) {
          const now = Date.now();
          if (now - this.rowGripTap < 400) {
            this.rowGripTap = 0;
            this.applyKeepRange(setRowHeight(this.table, rows, null));
          } else this.rowGripTap = now;
        }
        return;
      }
      bar.classList.remove("is-shown");
      if (Math.abs(h - st.startH) < 1) {
        bar.style.top = `${startTop}px`;
        this.render();
        return;
      }
      this.applyKeepRange(setRowHeight(this.table, rows, h));
    };
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", up);
    bar.addEventListener("pointercancel", up);
  }

  // ---------- 选区统计 ----------

  /**
   * 选了一片格子时，表格底下显示这一片的求和、平均、计数、最大、最小（小红书反馈：想知道某一列其中几行的合计）。
   * 只是显示，不改笔记；点数字复制。没有一格是数就不显示。表格很长时这条贴在可视区底边
   */
  private placeStats(): void {
    const el = this.statsEl;
    const off = () => {
      if (!this.root.classList.contains("has-stats")) return;
      this.root.classList.remove("has-stats");
      el.replaceChildren();
    };
    if (!this.isMulti() || this.cardMode() || this.editing) return off();
    const seen = new Set<string>();
    const cells: Pos[] = [];
    for (const p of this.rangeCells()) {
      const q = this.canon(p);
      const id = `${q.r},${q.c}`;
      if (seen.has(id)) continue;
      seen.add(id);
      cells.push(q);
    }
    const st = rangeStats(this.table, cells);
    if (!st.nums) return off();
    const key = JSON.stringify(st);
    if (el.dataset.key === key && this.root.classList.contains("has-stats")) return;
    el.dataset.key = key;
    const doc = this.root.ownerDocument;
    const bar = doc.createElement("div");
    bar.className = "ggt-stats-bar";
    bar.title = t("statsTitle");
    const items: [keyof RangeStats, string][] = [
      ["sum", st.sum],
      ["avg", st.avg],
      ["count", String(st.count)],
      ["min", st.min],
      ["max", st.max],
    ];
    for (const [k, v] of items) {
      const b = bar.appendChild(doc.createElement("button"));
      b.type = "button";
      b.className = "ggt-stat";
      b.dataset.k = k;
      b.tabIndex = -1;
      b.appendChild(doc.createElement("span")).className = "ggt-stat-label";
      (b.firstChild as HTMLElement).textContent = t(`calc_${k as Calc}`);
      const val = b.appendChild(doc.createElement("span"));
      val.className = "ggt-stat-val";
      val.textContent = v;
      b.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const win = doc.defaultView ?? window;
        void win.navigator.clipboard.writeText(v).then(() => this.host.notice?.(t("statCopied").replace("{v}", v)));
      });
    }
    // 按下时别把选区丢了、焦点也留在表格里
    bar.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    el.replaceChildren(bar);
    this.root.classList.add("has-stats");
    this.root.style.setProperty("--ggt-stats-w", `${bar.offsetWidth / this.scale() + 8}px`);
  }

  // ---------- 手柄、加号 ----------

  private handle(cls: string, label: string, icon: string): HTMLElement {
    const doc = this.root.ownerDocument;
    const el = this.root.appendChild(doc.createElement("button"));
    el.type = "button";
    el.className = `ggt-handle ${cls}`;
    el.dataset.ignoreSwipe = "true";
    el.setAttribute("aria-label", label);
    el.tabIndex = -1;
    if (this.host.setIcon) this.host.setIcon(el, icon);
    else el.textContent = cls.includes("row") ? "⋮" : "⋯";
    const row = cls.includes("row");
    // 轻点打开行 / 列菜单；按住拖动换位置（和原生表格一样）
    el.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.button !== 0 || el.dataset.r === undefined) return;
      const p = { r: Number(el.dataset.r), c: Number(el.dataset.c) };
      this.handleDrag(ev, el, row, p);
    });
    el.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    el.addEventListener("touchstart", (ev) => ev.stopPropagation(), { passive: false });
    el.addEventListener("touchmove", (ev) => {
      ev.stopPropagation();
      if (ev.cancelable) ev.preventDefault();
    }, { passive: false });
    el.addEventListener("touchend", (ev) => {
      ev.stopPropagation();
      if (ev.cancelable) ev.preventDefault();
    }, { passive: false });
    return el;
  }

  /** 按住行 / 列手柄：拖出去超过几像素就是拖动换位置，否则松开时打开菜单 */
  private handleDrag(ev: PointerEvent, handle: HTMLElement, row: boolean, p: Pos): void {
    if (this.editing) this.commit();
    const x0 = ev.clientX;
    const y0 = ev.clientY;
    const tb = this.table;
    const rect = row && this.rangeRect();
    const block = rect && rect.r1 < rect.r2 && rect.r1 <= p.r && p.r <= rect.r2 ? rect : null;
    const from = block?.r1 ?? (row ? p.r : p.c);
    const end = block?.r2 ?? from;
    const size = end - from + 1;
    const top = headRows(tb);
    const last = rowCount(tb) - 1 - (hasTotal(tb) ? 1 : 0);
    const blocked = (before?: number) => {
      if (!row) return false;
      const reason = this.shown !== null ? "whyFiltering"
        : from < top || end > last ? "whyMoveFixedRow"
        : rowMoveCrossesMerge(tb, from, end, before) ? "whyMoveRowMerge" : null;
      if (reason) this.host.notice?.(t(reason));
      return !!reason;
    };
    let dragging = false;
    let target: number | null = null;
    const doc = this.root.ownerDocument;
    const line = doc.createElement("div");
    line.className = "ggt-drop-line" + (row ? " is-row" : " is-col");
    try {
      handle.setPointerCapture(ev.pointerId);
    } catch {
      // 合成事件
    }
    const marked = () => {
      if (!row) return this.tableEl.querySelectorAll<HTMLElement>(`.ggt-cell[data-c="${from}"]`);
      const cells: HTMLElement[] = [];
      for (let r = from; r <= end; r++) cells.push(...this.tableEl.rows[r].querySelectorAll<HTMLElement>(".ggt-cell"));
      return cells;
    };
    // 不同列的纵向合并可能交错。把所有不能切开的行当成一组，按整组中线吸附。
    const joined = new Set<number>();
    const slotAt = (x: number, y: number): { index: number; at: number } => {
      if (row) {
        const rows = this.tableEl.rows;
        let before = top;
        while (before <= last) {
          let bottom = before;
          while (bottom < last && joined.has(bottom + 1)) bottom++;
          const start = rows[before].getBoundingClientRect().top;
          const finish = rows[bottom].getBoundingClientRect().bottom;
          if (y < (start + finish) / 2) break;
          before = bottom + 1;
        }
        const at = before > last ? rows[last].getBoundingClientRect().bottom : rows[before].getBoundingClientRect().top;
        // 源块内部和紧贴两端的缝都不移动。向下插入时扣掉移走的行数。
        const index = before <= from ? before : before <= end + 1 ? from : before - size;
        return { index, at };
      }
      // 隐藏列跳过，从右到左的表格用右边线。
      const keys = visibleCols(tb);
      const found = keys.map((k) => ({ k, b: this.cellEl({ r: 0, c: k })?.getBoundingClientRect() }));
      const hits = found.filter((x): x is { k: number; b: DOMRect } => !!x.b);
      for (const { k, b } of hits) {
        const mid = b.left + b.width / 2;
        if (this.rtl ? x > mid : x < mid) return { index: k > from ? k - 1 : k, at: this.rtl ? b.right : b.left };
      }
      const tail = hits[hits.length - 1];
      return { index: tail.k, at: this.rtl ? tail.b.left : tail.b.right };
    };
    const move = (e: PointerEvent) => {
      if (this.table !== tb) return cancel();
      if (!dragging) {
        if (Math.hypot(e.clientX - x0, e.clientY - y0) < (ev.pointerType === "touch" ? 8 : 5)) return;
        if (blocked()) return cancel();
        if (row) {
          for (const m of merges(tb)) {
            for (let i = m.r1 + 1; i <= m.r2; i++) joined.add(i);
          }
        }
        dragging = true;
        this.root.classList.add("is-dragging");
        for (const c of marked()) c.classList.add("is-drag-source");
        this.root.appendChild(line);
      }
      const { index, at } = slotAt(e.clientX, e.clientY);
      target = index;
      const base = this.root.getBoundingClientRect();
      const t = this.tableEl.getBoundingClientRect();
      const k = this.scale();
      if (row) line.setAttribute("style", `top:${(at - base.top) / k - 1}px;left:${(t.left - base.left) / k}px;width:${t.width / k}px`);
      else line.setAttribute("style", `left:${(at - base.left) / k - 1}px;top:${(t.top - base.top) / k}px;height:${t.height / k}px`);
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", cancel);
      line.remove();
      this.root.classList.remove("is-dragging");
      for (const c of marked()) c.classList.remove("is-drag-source");
      if (!dragging) {
        // 点手柄：选中整行 / 整列，再打开菜单
        // 选区的两头直接给，不经过 setSel：合并格会把起点挪到它的左上角（别的行），整行就选歪了
        if (this.editing) this.commit();
        this.anchor = row ? { r: p.r, c: this.visColAt(0) } : { r: 0, c: p.c };
        this.sel = row ? { r: p.r, c: visibleCols(this.table).pop() ?? colCount(this.table) - 1 } : { r: this.shownRows() - 1, c: p.c };
        this.lineSel = true;
        this.markSel();
        // 手机上点手柄只是要菜单：不聚焦输入框（会弹键盘把菜单挡住），已经弹着的键盘也收起来
        const touch = ev.pointerType === "touch";
        if (touch) {
          this.touched = true;
          (doc.activeElement as HTMLElement | null)?.blur?.();
        } else this.input.focus();
        const rect = handle.getBoundingClientRect();
        const avoidAt = touch
          ? () => {
              const win = doc.defaultView ?? window;
              const vv = win.visualViewport;
              const vTop = vv ? vv.offsetTop : 0;
              const vBottom = vv ? vv.offsetTop + vv.height : doc.documentElement.clientHeight;
              return handleAvoidBox(handle.getBoundingClientRect(), vTop, vBottom);
            }
          : undefined;
        this.openMenu(row ? this.rowMenu(p) : this.colMenu(p), rect.left, rect.bottom + 4, avoidAt, undefined, touch);
        return;
      }
      if (this.table !== tb || target === null || target === from) return;
      if (!row) return this.apply(moveCol(tb, from, target), { r: p.r, c: target });
      if (blocked(target > from ? target + size : target)) return;
      const next = moveRows(tb, from, end, target);
      const sel = { r: target + size - 1, c: block?.c2 ?? p.c };
      this.apply(next, ev.pointerType === "touch" ? undefined : sel);
      if (ev.pointerType === "touch") this.setSel(sel, false);
      if (block) {
        this.anchor = { r: target, c: block.c1 };
        this.markSel();
      }
    };
    const cancel = () => {
      dragging = false;
      target = null;
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", cancel);
      line.remove();
      this.root.classList.remove("is-dragging");
      for (const c of marked()) c.classList.remove("is-drag-source");
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", cancel);
  }

  private addButton(cls: string, label: string, run: () => void): HTMLElement {
    const doc = this.root.ownerDocument;
    const el = this.root.appendChild(doc.createElement("button"));
    el.type = "button";
    el.className = `ggt-add ${cls}`;
    el.setAttribute("aria-label", label);
    el.tabIndex = -1;
    if (this.host.setIcon) this.host.setIcon(el, "plus");
    else el.textContent = "+";
    el.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    el.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (this.host.readonly) return;
      // 正在编辑格子（按下时特意没让编辑框失焦，所以还没保存）：先把这一格存进表格，再按存好的表格加行加列。
      // 不然 run() 里按旧表格算出加了一行的新表，刚输入的字就丢了（群友反馈）
      if (this.editing) this.commit();
      run();
    });
    return el;
  }

  /** 行手柄放在悬停（或选中）那一行的左边框上，列手柄放在那一列的上边框上 */
  /** 滚动区域在屏幕上看得见的那一块（表格横向 / 纵向滚动时，手柄不能跟着跑到外面去） */
  private visibleBox(): { left: number; top: number; right: number; bottom: number } {
    const sc = this.scroller;
    const r = sc.getBoundingClientRect();
    const k = this.scale();
    const left = r.left + sc.clientLeft * k;
    const top = r.top + sc.clientTop * k;
    return { left, top, right: left + sc.clientWidth * k, bottom: top + sc.clientHeight * k };
  }

  private placeHandles(): void {
    const vis = this.visibleBox();
    {
      const base = this.root.getBoundingClientRect();
      const tr = this.tableEl.getBoundingClientRect();
      const k = this.scale();
      // 表格滚动了：左上角按钮贴在看得见的左上角，不跟着滚出去
      // 从右到左的表格：按钮在右上角（表格开头那个角）
      this.syncDir();
      const x = this.rtl ? Math.min(tr.right, vis.right) : Math.max(tr.left, vis.left);
      const y = Math.max(tr.top, vis.top);
      this.cornerBtn.setAttribute("style", `left:${(x - base.left) / k}px;top:${(y - base.top) / k}px`);
      // 全屏按钮在另一个角（看得见的右上角；从右到左的表格在左上角）
      if (this.fsBtn) {
        const fx = this.rtl ? Math.max(tr.left, vis.left) : Math.min(tr.right, vis.right);
        this.fsBtn.setAttribute("style", `left:${(fx - base.left) / k}px;top:${(y - base.top) / k}px`);
      }
    }
    const off = () => {
      this.rowHandle.classList.remove("is-shown");
      this.colHandle.classList.remove("is-shown");
    };
    if (this.host.readonly || this.resize) return off();
    // 和原生表格一样：鼠标在第一列（横向滚过时是看得见的最左一列）才有这一行的行手柄，在表头行才有这一列的列手柄（#2）。
    // 用手柄选了整行 / 整列（菜单开着）时，那个手柄留着；触屏没有悬停，跟着选中的格子显示
    const head = Math.max(1, headRows(this.table));
    const h = this.hover;
    const line = this.lineSel && this.anchor && this.sel ? { a: this.anchor, b: this.sel } : null;
    const lineRow = line && line.a.r === line.b.r ? { r: line.a.r, c: 0 } : null;
    const lineCol = line && line.a.c === line.b.c ? { r: 0, c: line.a.c } : null;
    const touchSel = this.touched && !h ? this.sel : null;
    // 第一列横向滚出去了：看得见的最左边那一格也算行首；左边的格子都被合并占了也算
    const atRowStart = (q: Pos) => {
      if (q.c === 0) return true;
      // 第一列是从上一行合并下来的（这一行左边没有自己的格子）：这一行最左边画出来的那格就是行首
      let covered = true;
      for (let c = 0; c < q.c && covered; c++) covered = isCovered(this.table, q.r, c) || this.hiddenSet().has(c);
      if (covered) return true;
      const el = this.cellEl(q);
      if (!el) return false;
      const b = el.getBoundingClientRect();
      return this.rtl ? b.right >= vis.right - 1 : b.left <= vis.left + 1;
    };
    // 折着时没有行手柄（藏着的行挪不了，表头行也不让在折着时挪）
    const rowP = this.folded() ? null : ((h && atRowStart(h) ? h : null) ?? lineRow ?? touchSel);
    const colP = (h && h.r < head ? h : null) ?? lineCol ?? touchSel;
    this.rowHandle.classList.toggle("is-shown", !!rowP);
    this.colHandle.classList.toggle("is-shown", !!colP);
    const base = this.root.getBoundingClientRect();
    const k = this.scale();
    if (rowP) {
      const first = this.tableEl.rows[rowP.r];
      if (!first) this.rowHandle.classList.remove("is-shown");
      else {
        const fr = first.getBoundingClientRect();
        // 行手柄贴在看得见的左边；这一行上下滚出去了就藏起来
        const rowMid = fr.top + fr.height / 2;
        if (rowMid < vis.top || rowMid > vis.bottom) this.rowHandle.classList.remove("is-shown");
        this.rowHandle.style.top = `${(rowMid - base.top) / k}px`;
        // 从右到左：贴在看得见的右边
        this.rowHandle.style.left = `${((this.rtl ? Math.min(fr.right, vis.right) : Math.max(fr.left, vis.left)) - base.left) / k}px`;
        this.rowHandle.dataset.r = String(rowP.r);
        const total = hasTotal(this.table) && rowP.r === rowCount(this.table) - 1;
        this.rowHandle.classList.toggle("is-fixed", rowP.r < headRows(this.table) || total || this.shown !== null);
        this.rowHandle.dataset.c = String(rowP.c);
      }
    }
    if (colP) {
      const headCell = this.cellEl({ r: 0, c: colP.c });
      if (!headCell) this.colHandle.classList.remove("is-shown");
      else {
        const hr = headCell.getBoundingClientRect();
        // 列手柄放在这一列看得见的那段中间（很宽的列横着滚过时也找得到），整个滚出去了就藏起来。
        // 藏起来只是透明，位置也收在可视区里：放在外面会把笔记撑宽，iPhone 上一进编辑整篇笔记往左偏（2026-12-10）
        const l = Math.max(hr.left, vis.left);
        const r = Math.min(hr.right, vis.right);
        const halfW = (this.colHandle.offsetWidth * k) / 2;
        if (r <= l) this.colHandle.classList.remove("is-shown");
        const colMid = Math.min(Math.max(r > l ? (l + r) / 2 : vis.left, vis.left + halfW), vis.right - halfW);
        this.colHandle.style.left = `${(colMid - base.left) / k}px`;
        // 手柄骑在表头上边线上（一半在外面）。吸顶时上边线贴着外面滚动区的顶端，露在外面的半截会被裁掉：
        // 最高放到顶端往下半个手柄的地方，整个落在表头里
        const outerRect = this.outer ? this.outer.getBoundingClientRect() : null;
        const outerTop = outerRect ? outerRect.top + this.stickyInset(outerRect) : -Infinity;
        const half = (this.colHandle.offsetHeight * k) / 2 + 1;
        const top = Math.max(hr.top, vis.top, outerTop + half);
        this.colHandle.style.top = `${(top - base.top) / k}px`;
        this.colHandle.dataset.r = String(colP.r);
        this.colHandle.dataset.c = String(colP.c);
      }
    }
  }

  /** 滚动中：忘掉悬停的格子、藏起手柄（菜单开着、整行整列选着的不动） */
  private hideHandlesForScroll(): void {
    this.scrolledAt = performance.now();
    if (this.popover) return;
    this.hover = null;
  }

  // ---------- 菜单 ----------

  /** 整张表的菜单（左上角按钮） */
  // ---------- 搜索（#24） ----------

  /** 打开表格上面的搜索栏（开着就把光标放进去）；输入的字只用来筛选显示，不写进笔记 */
  private openFilter(): void {
    if (this.editing) this.commit();
    this.closePopover();
    if (this.filterBar) {
      this.filterBar.input.focus();
      this.filterBar.input.select();
      return;
    }
    const doc = this.root.ownerDocument;
    const el = doc.createElement("div");
    el.className = "ggt-filter";
    // 不走格子的按下（选中、拖选），也不让外面的编辑器把它当成点在正文里
    for (const type of ["pointerdown", "mousedown", "click", "dblclick", "contextmenu"] as const) el.addEventListener(type, (ev) => ev.stopPropagation());
    const icon = el.appendChild(doc.createElement("span"));
    icon.className = "ggt-filter-icon";
    if (this.host.setIcon) this.host.setIcon(icon, "search");
    else icon.textContent = "⌕";
    const input = el.appendChild(doc.createElement("input"));
    input.type = "search";
    input.className = "ggt-filter-input";
    input.placeholder = t("filterPlaceholder");
    input.setAttribute("aria-label", t("searchRows"));
    input.spellcheck = false;
    const count = el.appendChild(doc.createElement("span"));
    count.className = "ggt-filter-count";
    const close = el.appendChild(doc.createElement("button"));
    close.type = "button";
    close.className = "ggt-filter-close";
    close.setAttribute("aria-label", t("filterClose"));
    if (this.host.setIcon) this.host.setIcon(close, "x");
    else close.textContent = "×";
    close.addEventListener("click", () => this.closeFilter());
    input.addEventListener("input", () => this.setFilter(input.value));
    input.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.isComposing) return;
      if (ev.key === "Escape") {
        ev.preventDefault();
        this.closeFilter();
      } else if (ev.key === "Enter" || ev.key === "ArrowDown") {
        // 回车、↓：跳到第一行对上的格子
        ev.preventDefault();
        const r = this.shown ? [...this.shown].filter((x) => x >= headRows(this.table)).sort((a, b) => a - b)[0] : undefined;
        if (r !== undefined && !this.cardMode()) this.setSel({ r, c: this.sel?.c ?? 0 }, true);
      }
    });
    for (const type of ["keyup", "keypress", "beforeinput", "paste", "copy", "cut"] as const) input.addEventListener(type, (ev) => ev.stopPropagation());
    this.root.insertBefore(el, this.scroller);
    this.filterBar = { el, input, count };
    // 折着的表：搜的时候在这里展开（不改文件）
    if (this.folded()) this.localUnfold = true;
    this.setFilter("");
    input.focus();
  }

  /** 关掉搜索栏，所有行都显示回来 */
  private closeFilter(): void {
    if (!this.filterBar) return;
    this.filterBar.el.remove();
    this.filterBar = null;
    this.shown = null;
    this.render();
    if (this.sel) this.setSel(this.sel, true);
    this.placeHandles();
  }

  private setFilter(query: string): void {
    this.shown = filterRows(this.table, query);
    if (this.sel && this.shown && !this.shown.has(this.sel.r)) this.sel = null;
    this.anchor = null;
    this.render();
    this.updateFilterCount();
    this.placeHandles();
  }

  /** 表从外面变了：行列数变了就按现在的字重新筛（只改了格子的不重筛，改着的那一行不会一下子消失） */
  private refilter(prev: Table): void {
    if (!this.filterBar || !this.shown) return;
    const tb = this.table;
    const rows = rowCount(tb);
    if ([...this.shown].some((r) => r >= rows) || this.shownRowsAt !== rows || prev.meta.hide?.join() !== tb.meta.hide?.join()) {
      this.shown = filterRows(tb, this.filterBar.input.value);
      if (this.sel && this.shown && !this.shown.has(this.sel.r)) this.sel = null;
      this.shownRowsAt = rows;
    }
    this.updateFilterCount();
  }

  private updateFilterCount(): void {
    const bar = this.filterBar;
    if (!bar) return;
    const tb = this.table;
    this.shownRowsAt = rowCount(tb);
    const head = headRows(tb);
    const total = hasTotal(tb) ? 1 : 0;
    const all = rowCount(tb) - head - total;
    if (!this.shown) {
      bar.count.textContent = "";
      return;
    }
    const n = [...this.shown].filter((r) => r >= head && !(total && r === rowCount(tb) - 1)).length;
    bar.count.textContent = t("filterCount").replace("{n}", String(n)).replace("{total}", String(all)) + (total ? t("filterTotalNote") : "");
    bar.el.classList.toggle("is-empty", n === 0);
  }

  private columnVisibilityItems(): MenuItem[] {
    const hidden = this.hiddenSet();
    const labels = cardLabels(this.table);
    const visible = labels.length - hidden.size;
    return [
      {
        title: t("showAllCols").replace("{n}", String(hidden.size)),
        icon: "eye",
        disabled: !hidden.size,
        run: () => this.applyKeepRange(setHidden(this.table, hiddenCols(this.table), false)),
      },
      { separator: true },
      ...labels.map((label, c): MenuItem => {
        const checked = !hidden.has(c);
        return {
          title: label || colName(c),
          checked,
          disabled: checked && visible === 1,
          why: t("whyLastCol"),
          run: () => {
            if (checked) this.hideColumns([c]);
            else this.applyKeepRange(setHidden(this.table, [c], false));
          },
        };
      }),
    ];
  }

  private tableMenu(): MenuItem[] {
    const tb = this.table;
    const keep = (next: Table) => this.applyKeepRange(next);
    const lockedWhy = this.lockedWhy();
    // 样式排成一排小按钮（菜单矮一些），勾的是这张表实际用的样式；没有「跟随设置」这一项：
    // 选到和设置里一样的就去掉表格自己的（跟着设置走），和斑马纹一样
    const defStyle = (this.root.dataset.defPreset ?? "default") as TableStyle;
    const look = (style: TableStyle): MenuItem => ({
      chipText: t(`style_${style}`),
      chipGap: false,
      rowLabel: style === TABLE_STYLES[0] ? t("tableStyle") : undefined,
      // 设置里选的那个带小圆点：点它就回到跟着设置走
      chipDot: style === defStyle,
      title: t(`style_${style}`) + (style === defStyle ? t("styleIsDefault") : "") + t("styleTipSep") + t(`styleTip_${style}`),
      checked: (tb.meta.style ?? defStyle) === style,
      run: () => keep(setTableLook(this.table, { style: style === defStyle ? null : style })),
    });
    // 行距和样式一样排成一排（写在「行距」后面），没有「跟随设置」：选到和设置一样的就去掉表格自己的；设置里的那个带小圆点
    const defDensity = (this.root.dataset.defDensity ?? "comfortable") as TableDensity;
    const dens = (density: TableDensity, i: number): MenuItem => ({
      chipText: t(`density_${density}`),
      chipGap: false,
      chipDot: density === defDensity,
      rowLabel: i === 0 ? t("rowSpacing") : undefined,
      title: t(`density_${density}`) + (density === defDensity ? t("styleIsDefault") : ""),
      checked: (tb.meta.density ?? defDensity) === density,
      run: () => keep(setTableLook(this.table, { density: density === defDensity ? null : density })),
    });
    const widthChips = (): MenuItem[] => {
      const w = tb.meta.w ?? [];
      const all = colCount(tb) > 0 && Array.from({ length: colCount(tb) }, (_, c) => w[c]).every((x) => x != null);
      const ws = all ? (w as number[]).slice(0, colCount(tb)) : [];
      // 撑满看注释里的标记（fit:1）：点过撑满的表换了屏幕宽度也一直铺满、一直亮着
      const fit = tb.meta.fit === 1;
      const even = all && !fit && Math.max(...ws) - Math.min(...ws) <= 1;
      const auto = !w.some((x) => x != null) && !fit;
      return [
        { chipText: t("widthChipAuto"), chipGap: false, rowLabel: t("colWidthRow"), title: t("autoWidthAll"), checked: auto, ...lockedWhy, run: () => keep(autoWidthAll(this.table)) },
        // 平均：按眼前的总宽平分、写成像素，不再撑满
        { chipText: t("widthChipEven"), chipGap: false, title: t("distributeCols"), checked: even, ...lockedWhy, run: () => keep(setFit(this.visWidths(this.colWidths().map((_, _i, all) => all.reduce((a, b) => a + b, 0) / Math.max(1, all.length - this.hiddenSet().size))), false)) },
        // 撑满：按现在的正文宽度算成像素写进 w（旧版本照常显示），再记上 fit，以后按正文宽度放大缩小
        { chipText: t("widthChipFit"), chipGap: false, title: t("fitWidth"), checked: fit, ...lockedWhy, run: () => keep(setFit(this.visWidths(this.fitWidths()), true)) },
      ];
    };
    const align = (a: Align, title: string, icon: string): MenuItem => ({
      title,
      icon,
      inline: true,
      checked: tb.align.every((x) => (x ?? this.defAlign()) === a),
      run: () => keep(alignAll(this.table, a)),
    });
    return [
      // 全屏、搜索、显示列、卡片视图放一排（整表菜单在 800 高的窗口里不能滚，不能再加高）
      ...(this.host.fullscreen && !this.inFullscreen ? [{ title: t("fullscreen"), icon: "maximize-2", inline: true, run: () => this.openFullscreen() }] : []),
      { title: t("searchRows"), icon: "search", inline: true, run: () => this.openFilter() },
      {
        title: t("showCols"),
        icon: "columns-3",
        inline: true,
        inlineText: true,
        run: () => {
          if (this.host.readonly) return;
          const { x, y } = this.menuAt;
          this.openMenu(this.columnVisibilityItems(), x, y, undefined, () => this.columnVisibilityItems());
        },
      },
      ...(this.host.cards ? [{ title: t("cardView"), icon: "layout-grid", inline: true, run: () => this.setView(true) }] : []),
      // 有隐藏的列时才出现（菜单平时不加高）
      ...(hiddenCols(tb).length ? [{ title: t("showAllCols").replace("{n}", String(hiddenCols(tb).length)), icon: "eye", run: () => keep(setHidden(this.table, hiddenCols(this.table), false)) }] : []),
      { separator: true },
      // 外观：样式、斑马纹、行距、文字大小、对齐。名字都写在左边对成一列（菜单渲染时量最宽的那个），不再单占一行
      ...TABLE_STYLES.map((x) => look(x)),
      ...TABLE_DENSITIES.map((x, i) => dens(x, i)),
      // 选到设置里的默认就去掉表格自己的（跟着设置走）；其余的写进表格，包括「正常」
      ...this.sizeItems(t("tableFontSize"), tb.meta.fs ?? this.defFontSize(), (v) => keep(setTableFontSize(this.table, v)), this.defFontSize()),
      { ...align("left", t("alignAllLeft"), "align-left"), rowLabel: t("align") },
      align("center", t("alignAllCenter"), "align-center"),
      align("right", t("alignAllRight"), "align-right"),
      ...(["top", "middle", "bottom"] as const).map((v): MenuItem => {
        const val: VAlign | null = v === "top" ? null : v;
        return {
          title: t(`vAlignAll_${v}`),
          icon: V_ICONS[v],
          inline: true,
          checked: Array.from({ length: colCount(tb) }, (_, c) => vAlignOf(tb, c)).every((x) => x === val),
          run: () => keep(vAlignAll(this.table, val)),
        };
      }),
      // 列宽也是多选一：自动（没设列宽、按内容排，默认）/ 平均（各列一样宽）/ 撑满（加起来正好是页面宽度）；
      // 自己拖过的三个都不亮。平均、撑满点了是按现在的页面宽度算好写进去
      ...widthChips(),
      // 表头行数排成一排（0～5，超过 5 行时追加当前值），菜单矮一些，矮窗口里不用滚。0 是没有表头
      ...(() => {
        const curHead = headRows(tb);
        const headChoices = Array.from({ length: MAX_HEAD_ROWS + 1 }, (_, i) => i);
        if (curHead > MAX_HEAD_ROWS) headChoices.push(curHead);
        return headChoices.map((i): MenuItem => ({
          chipText: String(i),
          rowLabel: i === 0 ? t("headerRows") : undefined,
          title: i === 0 ? t("headerRowsNone") : t("headerRowsN").replace("{n}", String(i)),
          checked: curHead === i,
          disabled: curHead !== i && !canSetHead(tb, i),
          why: rowCount(tb) - i < (i === 1 && !hasTotal(tb) ? 0 : 1) ? t("whyHeadRowsFew").replace("{n}", String(i)) : t("whyHeadRowsMerge").replace("{n}", String(i)),
          run: () => keep(setTableLook(this.table, { head: i })),
        }));
      })(),
      ...this.captionItems(),
      { separator: true },
      // 开关都是打勾的行，放在一起：斑马纹、折叠、标题列、冻结、锁定列宽
      // 斑马纹是另一个开关，哪种样式都能加（#28）；切到和设置一样时就去掉表格自己的，跟着设置走
      {
        title: t("zebra"),
        icon: "rows-3",
        checked: this.zebraOn(),
        run: () => {
          const next = !this.zebraOn();
          keep(setTableLook(this.table, { zebra: next === (this.root.dataset.defZebra === "1") ? null : next }));
        },
      },
      {
        title: t("foldTable"),
        icon: "chevrons-down-up",
        checked: tb.meta.fold === 1,
        disabled: tb.meta.fold !== 1 && (headRows(tb) === 0 || rowCount(tb) <= headRows(tb)),
        why: headRows(tb) === 0 ? t("whyFoldNoHead") : t("whyFoldNoRows"),
        run: () => {
          this.localUnfold = false;
          keep(setFolded(this.table, this.table.meta.fold !== 1));
        },
      },
      { title: t("headerColumn"), icon: "panel-left", checked: !!tb.meta.headerCol, run: () => keep(setTableLook(this.table, { headerCol: !this.table.meta.headerCol })) },
      // 冻结是标题列的选项：标题列开着才出现
      // 从列菜单冻结了好几列时也算勾着：再点一下是取消冻结
      ...(tb.meta.headerCol ? [{ title: t("freezeHeaderCol"), icon: "pin", checked: frozenCols(tb) > 0, run: () => keep(frozenCols(this.table) > 0 ? setFreeze(this.table, null) : setTableLook(this.table, { freeze: true })) }] : []),
      // 撑满的表锁上：锁成眼前看到的宽度（setColLock 去掉撑满），以后电脑、手机都按这个宽度
      { title: t("lockColWidth"), icon: "lock", checked: tb.meta.lock === 1, run: () => keep(setColLock(this.table.meta.lock !== 1 && this.fillMode() ? this.visWidths(this.colWidths()) : this.table, this.table.meta.lock !== 1)) },
      { separator: true },
      { title: t("copyTable"), icon: "copy", run: () => this.copyWhole(false) },
      // 移动表格用：复制整张表（带样式）再删掉。不能删表的地方（没有删除入口）不出现
      ...(this.host.onDeleteTable ? [{ title: t("cutTable"), icon: "scissors", run: () => this.copyWhole(false, true) }] : []),
      { title: t("copyMarkdown"), icon: "file-code", run: () => this.copyWhole(true) },
      ...(this.host.exportCsv ? [{ title: t("exportCsv"), icon: "download", run: () => this.exportCsv() }] : []),
      ...(Object.keys(tb.meta.bg ?? {}).length || Object.keys(tb.meta.fg ?? {}).length ? [{ title: t("clearAllBg"), icon: "paintbrush", run: () => keep(clearAllBg(this.table)) }] : []),
      ...(this.host.indentTable
        ? [
            // 表格上方是列表项才能缩进、本来在列表里才能减少缩进：用不了的不出现
            ...([1, -1] as const).filter((dir) => this.host.canIndentTable?.(dir)).map((dir): MenuItem => ({
              title: t(dir > 0 ? "indentTable" : "outdentTable"),
              icon: dir > 0 ? "indent-increase" : "indent-decrease",
              run: () => {
                if (this.editing) this.commit();
                this.host.indentTable?.(dir);
              },
            })),
          ]
        : []),
      ...(this.host.onDeleteTable
        ? [
            { separator: true },
            {
              title: t("deleteTable"),
              icon: "trash-2",
              danger: true,
              run: () => {
                if (this.editing) this.cancel();
                this.host.onDeleteTable?.();
              },
            },
          ]
        : []),
    ];
  }

  /** 表格菜单里「添加 / 去掉表标题」「添加 / 去掉表注」：宿主支持、这张表能加时才出现 */
  private captionItems(): MenuItem[] {
    const caps = this.host.captions?.();
    if (!caps || !this.host.setCaption) return [];
    const set = (kind: "title" | "note", on: boolean) => () => {
      if (this.editing) this.commit();
      this.host.setCaption?.(kind, on, t(kind === "title" ? "captionTitleText" : "captionNoteText"));
    };
    // 接在表头行数那一排后面（隔开一点；亮着 = 有），菜单不加高：矮窗口里整表菜单不用滚
    return [
      { chipGap: true, chipText: t("captionTitleChip"), title: t(caps.title ? "removeCaptionTitle" : "addCaptionTitle"), checked: !!caps.title, run: set("title", !caps.title) },
      { chipGap: false, chipText: t("captionNoteChip"), title: t(caps.note ? "removeCaptionNote" : "addCaptionNote"), checked: !!caps.note, run: set("note", !caps.note) },
    ];
  }

  /**
   * 第 c 列在屏幕上的左右边：Chromium 量 <col> 就行；iPhone、iPad（WebKit）上 <col> 量出来一律是 0，
   * 这时用这一列的格子（不跨列的那种；都被合并盖住时取格子的边线）算。调列宽的把手就是按它放的，
   * 以前在手机上全跑到表格最左边，一拖就成了 Obsidian 拉出侧栏的手势（小红书反馈）
   */
  /**
   * 旧内核（Chromium 114 这类：Electron 25 的老安装器，Windows 上常见）量 <col> 时，每一列的位置都报成表格的左边，只有宽度对。
   * 拿它判断列边线，拖列宽的触发点、十字高亮都会往左错（#22）。量到第二列没接在第一列后面，就改量格子。
   * 内核不会中途变，判断一次就记住；还没画出来（宽度为 0）时先不下结论
   */
  private colRectsOk: boolean | null = null;
  private colRectsUsable(): boolean {
    if (this.colRectsOk !== null) return this.colRectsOk;
    const cols = this.tableEl.querySelectorAll("col:not(.ggt-hidden-col)");
    if (cols.length < 2) return true;
    const a = cols[0].getBoundingClientRect();
    const b = cols[1].getBoundingClientRect();
    if (!(a.width > 0 && b.width > 0)) return true;
    this.colRectsOk = Math.abs(b.left - a.right) < 2;
    return this.colRectsOk;
  }

  private colBox(c: number): { left: number; right: number; width: number } {
    const col = this.tableEl.querySelectorAll("col")[c];
    const b = col?.getBoundingClientRect();
    if (b && b.width > 0 && this.colRectsUsable()) return { left: b.left, right: b.right, width: b.width };
    return this.cellColBoxes(c)[c] ?? { left: 0, right: 0, width: 0 };
  }

  /** 每列的屏幕起止（要一次拿全部列时用：量格子只扫一遍） */
  /** 看得见的第一列在 [left, right] 里露出来的那段（从右到左时是最右边那列）。没有就是 null */
  private firstVisibleColBox(left: number, right: number): { left: number; right: number } | null {
    let best: { left: number; right: number } | null = null;
    for (const b of this.colBoxes()) {
      const l = Math.max(Math.min(b.left, b.right), left);
      const r = Math.min(Math.max(b.left, b.right), right);
      if (r - l < 1) continue;
      if (!best || (this.rtl ? r > best.right : l < best.left)) best = { left: l, right: r };
    }
    return best;
  }

  private colBoxes(): { left: number; right: number; width: number }[] {
    const cols = Array.from(this.tableEl.querySelectorAll("col"));
    const rects = cols.map((col) => col.getBoundingClientRect());
    // 隐藏的列不占地方：宽度 0（不量）
    const hidden = cols.map((col) => col.classList.contains("ggt-hidden-col"));
    const none = { left: 0, right: 0, width: 0 };
    if (rects.every((b, i) => hidden[i] || b.width > 0) && this.colRectsUsable()) return rects.map((b, i) => (hidden[i] ? none : { left: b.left, right: b.right, width: b.width }));
    const fromCells = this.cellColBoxes();
    return cols.map((_c, i) => (hidden[i] ? none : (fromCells[i] ?? (rects[i].width > 0 ? { left: rects[i].left, right: rects[i].right, width: rects[i].width } : none))));
  }

  /** 从格子量每列的起止（合并格只算它两头那一列）。只要第 only 列时找到就停 */
  private cellColBoxes(only?: number): ({ left: number; right: number; width: number } | undefined)[] {
    const n = this.tableEl.querySelectorAll("col").length;
    const left: number[] = new Array<number>(n).fill(NaN);
    const right: number[] = new Array<number>(n).fill(NaN);
    const hid = this.hiddenSet();
    let missing = only === undefined ? 2 * (n - hid.size) : 2;
    const want = (i: number) => only === undefined || i === only;
    for (const el of Array.from(this.tableEl.querySelectorAll<HTMLTableCellElement>(".ggt-cell"))) {
      let c0 = Number(el.dataset.c);
      let c1 = c0 + (el.colSpan || 1) - 1;
      // 横跨隐藏列的合并格：两头按它占着的看得见的列算
      if (hid.size && (el.colSpan > 1 || hid.has(c0))) {
        const m = mergeAt(this.table, Number(el.dataset.r), c0);
        const v = m ? this.visSpan(m.c1, m.c2) : null;
        if (v) [c0, c1] = v;
      }
      if (!(c0 >= 0 && c0 < n)) continue;
      if (!want(c0) && !want(c1)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      // 合并格只知道它两头那一列的一条边：开头那列的起边、结尾那列的止边（从右到左时开头在右）
      const [startArr, endArr, startX, endX] = this.rtl ? [right, left, r.right, r.left] : [left, right, r.left, r.right];
      if (want(c0) && Number.isNaN(startArr[c0])) {
        startArr[c0] = startX;
        missing--;
      }
      if (c1 < n && want(c1) && Number.isNaN(endArr[c1])) {
        endArr[c1] = endX;
        missing--;
      }
      if (missing <= 0) break;
    }
    return left.map((l, i) => (Number.isNaN(l) || Number.isNaN(right[i]) ? undefined : { left: l, right: right[i], width: right[i] - l }));
  }

  /** 按眼前的宽度存列宽：隐藏的列量不到宽度，留着它原来存的（再显示出来时还是原来的宽度） */
  private visWidths(ws: readonly number[]): Table {
    const hid = this.hiddenSet();
    return setWidths(
      this.table,
      ws.map((w, c) => (hid.has(c) ? (widthOf(this.table, c) ?? 0) : w)),
    );
  }

  /** 每列现在实际的宽度（隐藏的列是 0） */
  private colWidths(): number[] {
    const k = this.scale();
    return this.colBoxes().map((b) => b.width / k);
  }

  /** 撑满模式（TableMeta.fit）：列宽只当比例，按正文宽度铺满。宿主不给 fill、卡片视图时不算 */
  private fillMode(): boolean {
    return !!this.host.fill && this.table.meta.fit === 1 && this.table.meta.lock !== 1 && !this.cardMode();
  }

  /**
   * 拖列宽、设置列宽时按「总宽不变」处理的表：撑满模式的，和设置「表格默认撑满」下还没设过列宽、正铺满着的（改完带上撑满标记）
   */
  private fillLike(): boolean {
    return this.fillMode() || (!!this.host.fill && this.root.classList.contains("is-full") && !this.table.meta.w?.some((x) => x != null) && !this.cardMode());
  }

  /**
   * 设置「列宽按比例缩放」（#10）：设过列宽的表格比正文宽时，各列按现在的比例缩到正好放下，不出横向滚动条。
   * 撑满模式（fit:1）的表不管这个设置，比正文窄时也按比例放大，一直正好铺满（换大屏、开关侧栏）。
   * 只改显示（col 的 style），文件里还是原来的像素列宽。每列最窄 MIN_FIT_COL，列太多缩不下的照样横向滚动
   */
  private fitCols(): void {
    const tb = this.table;
    const t = this.tableEl;
    const cols = Array.from(t.querySelectorAll<HTMLElement>("colgroup > col"));
    if (this.fitScale !== 1 || this.root.classList.contains("is-fit")) {
      cols.forEach((col, c) => {
        const w = widthOf(tb, c);
        col.style.width = w ? `${w}px` : "";
      });
      t.style.removeProperty("width");
      this.root.classList.remove("is-fit");
      this.fitScale = 1;
    }
    if (this.resize) return;
    const fill = this.fillMode();
    const hid = this.hiddenSet();
    if (!fill && (this.root.dataset.defFit !== "1" || tb.meta.wide || !tb.meta.w?.some((x, c) => x != null && !hid.has(c)))) return;
    // 撑满的宽度和点「撑满」时算的一样（外层左右各留一点放手柄、加号）
    const avail = fill ? this.fullAvail() : this.availWidth();
    const natural = t.offsetWidth;
    if (avail <= 0 || !natural || (!fill && natural <= avail + 1)) return;
    const k = this.scale();
    const all = this.colBoxes();
    const ws = cols.map((_c, i) => (all[i]?.width ?? 0) / k);
    const sum = ws.reduce((a, b) => a + b, 0);
    if (!sum) return;
    // 不换行的列（日期这类）缩到比内容还窄，字会伸进右边的格子（群友手机竖屏的打卡表）：这些列至少留够内容的宽度，
    // 剩下的宽度再按比例分给其余的列；分完还放不下的照样横向滚动
    const floor = this.nowrapWidths(cols.length);
    // 隐藏的列不占宽度：当成定死的 0 宽，不参与按比例分
    const fixed = new Set<number>(hid);
    let f = 1;
    const share = () => {
      const rest = ws.reduce((a, w, i) => (fixed.has(i) ? a : a + w), 0);
      const room = avail - [...fixed].reduce((a, i) => a + floor[i], 0);
      f = rest > 0 && room > 0 ? room / rest : 0;
    };
    share();
    for (let pass = 0; pass < cols.length; pass++) {
      const grow = ws.findIndex((w, i) => !fixed.has(i) && floor[i] > w * f);
      if (grow < 0) break;
      fixed.add(grow);
      share();
    }
    if (!fill && f >= 1) return;
    const px = ws.map((w, i) => (fixed.has(i) ? Math.ceil(floor[i]) : Math.max(MIN_FIT_COL, Math.floor(w * f))));
    // 撑满：取整剩下的几像素补给最后一列能伸缩的，正好铺满
    const left = avail - px.reduce((a, b) => a + b, 0);
    const last = px.map((_w, i) => i).filter((i) => !fixed.has(i)).pop();
    if (fill && left > 0 && last !== undefined) px[last] += Math.floor(left);
    cols.forEach((col, c) => (col.style.width = `${px[c]}px`));
    t.style.width = `${px.reduce((a, b) => a + b, 0)}px`;
    this.root.classList.add("is-fit");
    this.fitScale = f;
  }

  /** 每列里不换行的内容（日期等）要的宽度：没有这种格子的列是 0。在没缩放的排版里量 */
  private nowrapWidths(n: number): number[] {
    const out = new Array<number>(n).fill(0);
    const view = this.root.ownerDocument.defaultView;
    for (const cell of Array.from(this.tableEl.querySelectorAll<HTMLTableCellElement>(".ggt-cell"))) {
      if ((cell.colSpan || 1) !== 1) continue;
      const c = Number(cell.dataset.c);
      const ct = cell.querySelector<HTMLElement>(":scope > .ggt-content");
      if (!(c >= 0 && c < n) || !ct || !view || view.getComputedStyle(ct).whiteSpace !== "nowrap") continue;
      // 量字本身的宽度（scrollWidth 在格子比字宽时就是格子宽，不能用），加左右内边距和格子右边框 1px
      const rg = this.root.ownerDocument.createRange();
      rg.selectNodeContents(ct);
      const rs = Array.from(rg.getClientRects());
      if (!rs.length) continue;
      const k = this.scale() || 1;
      const text = (Math.max(...rs.map((r) => r.right)) - Math.min(...rs.map((r) => r.left))) / k;
      const st = view.getComputedStyle(ct);
      out[c] = Math.max(out[c], text + parseFloat(st.paddingLeft) + parseFloat(st.paddingRight) + 1);
    }
    return out;
  }

  /** 正文给表格的宽度（量外层，表格自己比它宽时就要横向滚动） */
  private availWidth(): number {
    const host = this.root.parentElement;
    return host ? host.clientWidth - 2 - this.mobileRoom() : 0;
  }

  /** 手机、平板上加号收在正文里（外框不往右伸出，见 styles.css），表格能用的宽度少这一截 */
  private mobileRoom(): number {
    return this.root.ownerDocument.body.classList.contains("is-mobile") ? 26 : 0;
  }

  /** 撑满时表格的宽度：正文的可用宽度（表格外层左右各有一点留白，放手柄、加号） */
  private fullAvail(): number {
    const host = this.root.parentElement;
    return host ? host.clientWidth - 4 - this.mobileRoom() : 0;
  }

  /** 撑满页面：按现在各列的比例放大 / 缩小到正文的可用宽度 */
  private fitWidths(): number[] {
    const ws = this.colWidths();
    const sum = ws.reduce((a, b) => a + b, 0) || 1;
    const avail = this.fullAvail() || sum;
    return ws.map((w) => (w / sum) * avail);
  }

  /**
   * 这一列按内容排要多宽（双击列边自适应用）：临时让这一列自动宽、表格按内容展开量一下再放回去。
   */
  private contentWidth(c: number): number {
    const t = this.tableEl;
    const cols = Array.from(t.querySelectorAll<HTMLElement>("colgroup > col"));
    const keep = cols.map((x) => x.style.width);
    const keepW = t.style.width;
    const fit = this.root.classList.contains("is-fit");
    const others = this.colWidths();
    this.root.classList.remove("is-fit");
    cols.forEach((x, i) => (x.style.width = i === c ? "" : `${others[i]}px`));
    t.classList.add("ggt-measure");
    const w = this.colBox(c).width / (this.scale() || 1);
    t.classList.remove("ggt-measure");
    cols.forEach((x, i) => (x.style.width = keep[i]));
    t.style.width = keepW;
    if (fit) this.root.classList.add("is-fit");
    // 很长的一段字按内容排会把别的列挤没：最多占总宽的三分之二，别的列每列至少留 MIN_FIT_COL
    const total = others.reduce((a, b) => a + b, 0);
    return Math.max(40, Math.min(Math.ceil(w), Math.floor((total * 2) / 3), total - MIN_FIT_COL * (cols.length - this.hiddenSet().size - 1)));
  }

  /**
   * 撑满的表改几列的宽度、总宽不变：cols 这几列设成 w（眼前看到的像素），别的列按现在的比例分剩下的。
   * 别的列分不到每列 40 像素（或者全选了）就没法撑满：按填的宽度存、去掉撑满。存的都是现在正文宽度下的像素
   */
  private fillSetWidths(cols: readonly number[], w: number): Table {
    const ws = this.colWidths();
    const total = ws.reduce((a, b) => a + b, 0);
    const hid = this.hiddenSet();
    const rest = ws.map((_x, i) => i).filter((i) => !cols.includes(i) && !hid.has(i));
    const restSum = rest.reduce((a, i) => a + ws[i], 0);
    const room = total - w * cols.length;
    const next = ws.slice();
    for (const c of cols) next[c] = w;
    if (!rest.length || room < 40 * rest.length || restSum <= 0) return setFit(this.visWidths(next), false);
    for (const i of rest) next[i] = (ws[i] / restSum) * room;
    return setFit(this.visWidths(next), true);
  }

  /**
   * 灰掉、又写了原因的项：不用原生 disabled（点了什么事件都没有），改成看着灰、悬停显示原因、
   * 点一下弹提示（手机上没有悬停）。处理了返回 true，调用方就不再挂执行的点击
   */
  private explainDisabled(b: HTMLButtonElement, item: MenuItem): boolean {
    if (!item.disabled || !item.why) return false;
    const why = item.why;
    b.disabled = false;
    b.classList.add("is-disabled");
    b.setAttribute("aria-disabled", "true");
    // 排成一排的小按钮、图标靠 aria-label 显示提示（Obsidian 的），原因接在名字后面；普通菜单项用 title。两个都写会冒出两个提示
    const label = b.getAttribute("aria-label");
    if (label) b.setAttribute("aria-label", label + t("styleTipSep") + why);
    else b.title = why;
    b.addEventListener("click", (ev) => {
      ev.preventDefault();
      this.host.notice?.(why);
    });
    return true;
  }

  private rowMenu(p: Pos): MenuItem[] {
    const tb = this.table;
    const head = p.r < headRows(tb);
    return [
      ...this.insertRowItems(p),
      { title: t("duplicateRow"), icon: "copy-plus", disabled: p.r < firstMovable(tb), why: t("whyDupHead"), run: () => this.apply(duplicateRow(tb, p.r), { r: p.r + 1, c: p.c }) },
      { separator: true },
      { title: t("moveRowUp"), icon: "arrow-up", disabled: head || moveRow(tb, p.r, p.r - 1) === tb, run: () => this.apply(moveRow(tb, p.r, p.r - 1), { r: p.r - 1, c: p.c }) },
      { title: t("moveRowDown"), icon: "arrow-down", disabled: head || moveRow(tb, p.r, p.r + 1) === tb, run: () => this.apply(moveRow(tb, p.r, p.r + 1), { r: p.r + 1, c: p.c }) },
      { separator: true },
      ...this.colorItems(Array.from({ length: colCount(tb) }, (_, c) => ({ r: p.r, c }))),
      // 拖过行高的行（选着整几行时其中有一行拖过）：恢复自动
      ...((): MenuItem[] => {
        const rows = this.rowsWith(p.r);
        return rows.some((r) => rowHeightOf(tb, r) !== null) ? [{ title: t("autoRowHeight"), icon: "move-vertical", run: () => this.applyKeepRange(setRowHeight(this.table, rows, null)) }] : [];
      })(),
      { separator: true },
      // 选中了好几行时和插入一样按选区来
      this.isMulti()
        ? this.deleteItems(p)[0]
        : {
            title: p.r < firstMovable(tb) ? t("deleteHeadRow") : t("deleteRow"),
            icon: "trash-2",
            danger: true,
            disabled: !canDeleteRows(tb, p.r, p.r),
            run: () => {
              const n = deleteRow(tb, p.r);
              this.apply(n, { r: Math.max(0, Math.min(p.r, rowCount(n) - 1)), c: p.c });
            },
          },
    ];
  }

  private colMenu(q: Pos): MenuItem[] {
    // 左上角藏着的合并格（表头）：按它看得见的那一列开菜单
    const p = this.hiddenSet().has(q.c) ? { r: q.r, c: this.visColAt(q.c) } : q;
    const tb = this.table;
    return [
      ...this.insertColItems(p),
      { title: t("duplicateCol"), icon: "copy-plus", run: () => this.apply(duplicateCol(tb, p.c), { r: p.r, c: p.c + 1 }) },
      { separator: true },
      ...(colKindOf(tb, p.c) === "enc" ? [] : this.calcItems(p.c)),
      { title: t("colType").replace("{v}", t(`kind_${colKindOf(tb, p.c)}`)), icon: KIND_ICONS[colKindOf(tb, p.c)], run: () => this.openTypeMenu(p) },
      ...this.optionItems(p),
      ...this.secretColItems(p.c),
      ...(formulaOf(tb, p.c)
        ? [
            { title: t("fxEdit"), icon: "calculator", run: () => this.openFormula(p.c) },
            { title: t("fxOff"), icon: "calculator", run: () => this.apply(setFormula(tb, p.c, null), p) },
          ]
        : [{ title: t("fxOn"), icon: "calculator", run: () => this.openFormula(p.c) }]),
      { separator: true },
      { title: t("sortAsc"), icon: "arrow-down-a-z", disabled: !canSortRows(tb) || colKindOf(tb, p.c) === "enc", why: colKindOf(tb, p.c) === "enc" ? t("whySortEnc") : t("whySortMerge"), run: () => this.apply(sortRows(tb, p.c, false, this.hasTotalRow(), this.dateParser()), p) },
      { title: t("sortDesc"), icon: "arrow-up-z-a", disabled: !canSortRows(tb) || colKindOf(tb, p.c) === "enc", why: colKindOf(tb, p.c) === "enc" ? t("whySortEnc") : t("whySortMerge"), run: () => this.apply(sortRows(tb, p.c, true, this.hasTotalRow(), this.dateParser()), p) },
      { separator: true },
      // 菜单写的「左 / 右」是屏幕上的方向：从右到左的表格里左边是下一列（#23）
      ...((): MenuItem[] => {
        // 隔着隐藏的列：挪到旁边那个看得见的列的位置（隐藏的列留在原来的地方）
        const vis = visibleCols(tb);
        const to = (dir: -1 | 1) => (dir < 0 ? vis.filter((c) => c < p.c).pop() : vis.find((c) => c > p.c));
        const step = (dir: -1 | 1): MenuItem["run"] => () => {
          const at = to(dir) ?? p.c + dir;
          this.apply(moveCol(tb, p.c, at), { r: p.r, c: at });
        };
        const [l, r] = this.rtl ? ([1, -1] as const) : ([-1, 1] as const);
        const off = (dir: -1 | 1) => to(dir) === undefined;
        return [
          { title: t("moveColLeft"), icon: "arrow-left", disabled: off(l), run: step(l) },
          { title: t("moveColRight"), icon: "arrow-right", disabled: off(r), run: step(r) },
        ];
      })(),
      { separator: true },
      ...this.alignItems(p.c),
      { title: t("setColWidth"), icon: "ruler", ...this.lockedWhy(), run: () => this.openWidthBox(p) },
      ...(widthOf(tb, p.c) != null ? [{ title: t("autoWidth"), icon: "move-horizontal", ...this.lockedWhy(), run: () => this.apply(setWidth(tb, p.c, null), p) }] : []),
      ...this.freezeTruncItems(p),
      this.hideColsItem(this.isMulti() ? this.rangeVisCols(this.rangeRect() ?? { r1: p.r, r2: p.r, c1: p.c, c2: p.c }) : [p.c]),
      { separator: true },
      ...this.colorItems(Array.from({ length: rowCount(tb) }, (_, r) => ({ r, c: p.c }))),
      { separator: true },
      this.isMulti() ? this.deleteItems(p)[1] : { title: t("deleteCol"), icon: "trash-2", danger: true, disabled: visibleCols(tb).length <= 1, run: () => this.apply(deleteCol(tb, p.c), { r: p.r, c: Math.min(p.c, colCount(tb) - 2) }) },
    ];
  }

  /** 「隐藏这一列 / 这几列」：一列都不剩时灰掉 */
  private hideColsItem(cols: number[]): MenuItem {
    const tb = this.table;
    const left = visibleCols(tb).filter((c) => !cols.includes(c)).length;
    return {
      title: t(cols.length > 1 ? "hideCols" : "hideCol"),
      icon: "eye-off",
      disabled: !left,
      why: t("whyLastCol"),
      run: () => this.hideColumns(cols),
    };
  }

  private hideColumns(cols: number[]): void {
    const next = setHidden(this.table, cols, true);
    // 选中的格子跟着挪到旁边看得见的列（render 里做），选区收成一格
    this.anchor = null;
    this.lineSel = false;
    this.apply(next);
  }

  /**
   * 列菜单里的「冻结到这一列」「取消冻结列」（B 站反馈：要冻结好几列）和「文字过长时截断」。
   * 选着好几列时截断对这几列一起改；最后一列不能冻结（冻结了就没有能滚的列了）
   */
  private freezeTruncItems(p: Pos): MenuItem[] {
    const tb = this.table;
    const fz = frozenCols(tb);
    const here = p.c + 1;
    const rect = this.isMulti() ? this.rangeRect() : null;
    const cols = rect ? this.rangeVisCols(rect) : [p.c];
    const trunc = cols.every((c) => truncOf(tb, c));
    return [
      {
        title: t("freezeToCol"),
        icon: "pin",
        checked: fz === here,
        disabled: fz !== here && p.c >= colCount(tb) - 1,
        why: t("whyFreezeLast"),
        run: () => this.applyKeepRange(setFreeze(this.table, fz === here ? null : here)),
      },
      ...(fz && fz !== here ? [{ title: t("unfreezeCols"), icon: "pin-off", run: () => this.applyKeepRange(setFreeze(this.table, null)) }] : []),
      { title: t("truncText"), icon: "ellipsis", checked: trunc, run: () => this.applyKeepRange(setTrunc(this.table, cols, !trunc)) },
    ];
  }

  private editCellAt(p: Pos): void {
    this.setSel(p, true);
    this.startEdit(true);
  }

  private cellMenu(p: Pos, onLink = false): MenuItem[] {
    const tb = this.table;
    const c = this.canon(p);
    const multi = this.isMulti();
    const rect = this.rangeRect();
    const merged = mergeAt(tb, p.r, p.c);
    const cellHasLink = !!this.cellEl(c)?.querySelector(`.ggt-content ${TOUCH_LINK_SELECTOR}`);
    const editFirst = shouldShowTouchEditCell({
      touched: this.touched,
      multi,
      readonly: !!this.host.readonly,
      fx: isFxCell(tb, c.r, c.c),
      onLink,
      cellHasLink,
    });
    const mergeItems: MenuItem[] = [];
    if (multi && rect) mergeItems.push({ title: t("mergeCells"), icon: "combine", disabled: crossesHead(tb, rect), why: t("whyMergeHead"), run: () => this.apply(mergeCells(tb, rect), { r: rect.r1, c: rect.c1 }) });
    if (merged) mergeItems.push({ title: t("unmergeCells"), icon: "split", run: () => this.apply(unmergeAt(tb, p.r, p.c), { r: merged.r1, c: merged.c1 }) });
    // 触屏上没法拖选、按 Shift：拖右下角的圆点选出一片（iPad 上没法合并格子，小红书 Momo 反馈）。只选着一格时提示一句
    if (this.touched && !multi && !this.host.readonly) mergeItems.push({ title: t("dragToSelect") });
    const cells = multi ? this.rangeCells() : [p];
    // 隐藏的列不算（对齐、列宽只改看得见的）
    const cols = multi && rect ? this.rangeVisCols(rect) : [p.c];
    // 手指选出一片：合并放最上面，拖完松手就能点到
    const mergeFirst = this.touched && multi;
    return [
      ...(editFirst ? [{ title: t("editCell"), icon: "pencil", run: () => this.editCellAt(c) }, { separator: true }] : []),
      ...(mergeFirst ? [...mergeItems, { separator: true }] : []),
      ...this.insertRowItems(p, merged?.r2),
      ...this.insertColItems(p, merged?.c2),
      { separator: true },
      ...(mergeFirst ? [] : mergeItems),
      ...(!mergeFirst && mergeItems.length ? [{ separator: true }] : []),
      // 点列头选中整列（选区上下到头）还是按整列对齐；选的是格子就只改这些格子（yan 2026-12-10）
      ...(multi && rect && rect.r1 === 0 && rect.r2 === rowCount(tb) - 1 ? this.alignItems(cols) : this.cellAlignItems(cells, cols)),
      ...(cols.length > 1 && !this.host.readonly ? [{ title: t("setColWidth"), icon: "ruler", ...this.lockedWhy(), run: () => this.openWidthBox(p, cols) }] : []),
      ...(cols.length > 1 && !this.host.readonly ? [this.hideColsItem(cols)] : []),
      { separator: true },
      ...this.statusColorItems(p),
      ...this.colorItems(cells),
      ...(() => {
        const sizes = new Set(cells.map((q) => fontSizeOf(tb, q.r, q.c) ?? 1));
        return this.sizeItems(t("fontSize"), sizes.size === 1 ? [...sizes][0] : undefined, (v) => this.applyKeepRange(setFontSize(this.table, cells, v)));
      })(),
      { separator: true },
      ...this.linkItems(p, multi),
      { title: CHECK_RE.test(tb.cells[p.r][p.c]) ? t("removeCheckbox") : t("addCheckbox"), icon: "square-check", disabled: multi, why: t("whyCheckboxMulti"), run: () => this.apply(setCell(tb, p.r, p.c, CHECK_RE.test(tb.cells[p.r][p.c]) ? tb.cells[p.r][p.c].replace(CHECK_RE, "").trimStart() : `[ ] ${tb.cells[p.r][p.c]}`.trimEnd()), p) },
      ...(cells.some((c) => tb.cells[c.r][c.c] && !isFxCell(tb, c.r, c.c) && !isCalcCell(tb, c.r, c.c)) ? [{ title: t("clearCell"), icon: "eraser", run: () => this.apply(clearCells(tb, cells), this.sel ?? p) }] : []),
      ...this.cellSecretItems(cells),
      ...this.deleteItems(p),
    ];
  }

  /**
   * 格子菜单里的「加密」「取消加密」：普通列里单独加密几格（加密列整列都是加密的，不出现）。
   * 计算列、合计行由公式写，状态、多选列的值会记成选项，这些不能加密
   */
  private cellSecretItems(cells: Pos[]): MenuItem[] {
    const box = this.host.secrets?.();
    if (!box || this.host.readonly) return [];
    const tb = this.table;
    const seen = new Set<string>();
    const own: Pos[] = [];
    for (const q of cells) {
      const c = this.canon(q);
      const id = `${c.r},${c.c}`;
      // 状态、多选列的值会记进选项（颜色），密文不能进去
      if (seen.has(id) || colTypeOf(tb, c.c)?.t === "enc" || tb.meta.opts?.[c.c] || isFxCell(tb, c.r, c.c) || (hasTotal(tb) && c.r === rowCount(tb) - 1)) continue;
      seen.add(id);
      own.push(c);
    }
    const plain = own.filter((c) => tb.cells[c.r][c.c].trim() && !hasSecret(tb.cells[c.r][c.c]));
    const sealed = own.filter((c) => hasSecret(tb.cells[c.r][c.c]));
    const items: MenuItem[] = [];
    if (plain.length)
      items.push({
        title: t("encCell"),
        icon: "lock",
        run: () =>
          void (async () => {
            if (!(await box.unlock(this.secretCells()))) return;
            const out = await Promise.all(plain.map((c) => box.seal(tb.cells[c.r][c.c])));
            if (this.destroyed || this.table !== tb) return;
            let n = tb;
            plain.forEach((c, i) => (n = editCell(n, c.r, c.c, out[i])));
            this.applyNow(normalize(n), this.sel ?? undefined);
          })(),
      });
    if (sealed.length)
      items.push({
        title: t("decryptCell"),
        icon: "lock-open",
        run: () =>
          void (async () => {
            if (!this.host.confirm || !(await this.host.confirm(t("encDecryptCellConfirm"), t("encDecryptOk")))) return;
            const raws = sealed.map((c) => tb.cells[c.r][c.c]);
            if (!(await box.unlock(raws))) return;
            await box.openAll(raws);
            if (raws.some((v) => typeof box.peek(v) !== "string")) {
              this.host.notice?.(t("encForeignAbort"));
              return;
            }
            if (this.destroyed || this.table !== tb) return;
            let n = tb;
            sealed.forEach((c, i) => (n = editCell(n, c.r, c.c, box.peek(raws[i]) ?? raws[i])));
            this.applyNow(normalize(n), this.sel ?? undefined);
          })(),
      });
    return items.length ? [{ separator: true }, ...items] : [];
  }

  /**
   * 删除行 / 列：选区跨了几行（几列）就一次删几行（#4）；至少留下一行、一列。
   * 单行表头且无合计行时可删到只剩表头（#45）；多行表头或保留合计行时仍至少留一行数据。
   * 只选着表头那一行时也能删，下一行变成表头（#17）；选了好几行时表头还是删不了
   */
  private deleteItems(p: Pos): MenuItem[] {
    const tb = this.table;
    const r = (this.isMulti() && this.rangeRect()) || { r1: p.r, c1: p.c, r2: p.r, c2: p.c };
    const rows = r.r2 - r.r1 + 1;
    // 跨过隐藏的列：只删看得见的
    const cols = this.rangeVisCols(r).length;
    return [
      {
        title: rows > 1 ? t("deleteRows").replace("{n}", String(rows)) : r.r1 < firstMovable(tb) ? t("deleteHeadRow") : t("deleteRow"),
        icon: "trash-2",
        danger: true,
        disabled: !canDeleteRows(tb, r.r1, r.r2),
        run: () => this.runCommand("delete-row"),
      },
      {
        title: cols > 1 ? t("deleteCols").replace("{n}", String(cols)) : t("deleteCol"),
        icon: "trash-2",
        danger: true,
        disabled: visibleCols(tb).length - cols < 1,
        run: () => this.runCommand("delete-col"),
      },
    ];
  }

  /** 插入行：选区跨了几行就一次插几行 */
  private insertRowItems(p: Pos, below = p.r): MenuItem[] {
    const tb = this.table;
    const r = this.rangeRect();
    const k = this.isMulti() && r ? r.r2 - r.r1 + 1 : 1;
    const top = this.isMulti() && r ? r.r1 : p.r;
    const bottom = this.isMulti() && r ? r.r2 : below;
    const item = (one: "insertRowAbove" | "insertRowBelow", many: "insertRowsAbove" | "insertRowsBelow", icon: string, at: number): MenuItem =>
      this.countItem(icon, { value: k, max: INSERT_ROWS_MAX, title: (n) => t(n > 1 ? many : one).replace("{n}", String(n)), run: (n) => this.apply(insertRows(tb, at, n), { r: at, c: p.c }) });
    return [
      { ...item("insertRowAbove", "insertRowsAbove", "arrow-up-to-line", top), disabled: top < firstMovable(tb) },
      item("insertRowBelow", "insertRowsBelow", "arrow-down-to-line", bottom + 1),
    ];
  }

  private countItem(icon: string, count: MenuCount): MenuItem {
    return { title: count.title(count.value), icon, count, run: () => count.run(count.value) };
  }

  /** 插入列：选区跨了几列就一次插几列 */
  private insertColItems(p: Pos, right = p.c): MenuItem[] {
    const tb = this.table;
    const r = this.rangeRect();
    const k = this.isMulti() && r ? Math.max(1, this.rangeVisCols(r).length) : 1;
    const left = this.isMulti() && r ? r.c1 : p.c;
    const rr = this.isMulti() && r ? r.c2 : right;
    const item = (one: "insertColLeft" | "insertColRight", many: "insertColsLeft" | "insertColsRight", icon: string, at: number): MenuItem =>
      this.countItem(icon, { value: k, max: INSERT_COLS_MAX, title: (n) => t(n > 1 ? many : one).replace("{n}", String(n)), run: (n) => this.apply(insertCols(tb, at, n), { r: p.r, c: at }) });
    // 「左侧 / 右侧」是屏幕上的方向：从右到左的表格里左侧是这一列后面（#23）
    return [
      item("insertColLeft", "insertColsLeft", "arrow-left-to-line", this.rtl ? rr + 1 : left),
      item("insertColRight", "insertColsRight", "arrow-right-to-line", this.rtl ? left : rr + 1),
    ];
  }

  /** 列类型的二级菜单：普通、状态、多选、日期、数字、进度条，下面是这种类型的选项（日期写法、数字格式） */
  private openTypeMenu(p: Pos): void {
    const { x, y } = this.menuAt;
    // 在原菜单的位置重开，选完选项留在这里接着调
    const again = (next: Table) => {
      this.apply(next, p);
      this.openTypeMenu(p);
    };
    this.openMenu(this.typeItems(p, again), x, y);
  }

  private typeItems(p: Pos, again: (t: Table) => void): MenuItem[] {
    const tb = this.table;
    const c = p.c;
    const kind = colKindOf(tb, c);
    const fx = !!formulaOf(tb, c);
    // 加密列要宿主有主密码会话（脑图节点里没有）；已经是加密列的照样列出来，好改回去
    const kinds = fx ? (["text", "num"] as ColKind[]) : COL_KINDS.filter((k) => k !== "enc" || kind === "enc" || this.host.secrets?.());
    const items: MenuItem[] = [{ title: fx ? t("colTypeFx") : t("colTypeTitle") }];
    for (const k of kinds)
      items.push({
        title: t(`kind_${k}`),
        icon: KIND_ICONS[k],
        checked: kind === k,
        run: () => {
          if (k === kind) return;
          // 加密、解密是异步的（要解锁），做完不再开二级菜单
          if (k === "enc") void this.toSecretCol(c, p);
          else if (kind === "enc") void this.fromSecretCol(c, k, p);
          else if (k === "text" || k === "status" || k === "multi") this.apply(this.withKind(tb, c, k), p);
          else again(setColKind(tb, c, k));
        },
      });
    const ty = colTypeOf(tb, c);
    if (ty?.t === "date") {
      const set = (f: "slash" | "link" | undefined) => again(setColType(tb, c, f ? { t: "date", f } : { t: "date" }));
      items.push({ separator: true }, { title: t("dateStyle") });
      items.push({ title: "2026-11-17", checked: !ty.f, run: () => set(undefined) });
      items.push({ title: "2026/11/17", checked: ty.f === "slash", run: () => set("slash") });
      items.push({ title: t("dateLink"), checked: ty.f === "link", run: () => set("link") });
    }
    if (ty?.t === "num") {
      const set = (patch: Partial<Extract<ColType, { t: "num" }>>) => {
        const n: Record<string, unknown> = { ...ty, ...patch };
        for (const k of Object.keys(n)) if (n[k] === undefined) delete n[k];
        again(setColType(tb, c, n as ColType));
      };
      items.push({ separator: true }, { title: t("numFormat") });
      items.push({ title: t("numGroup"), checked: !!ty.g, run: () => set({ g: ty.g ? undefined : 1 }) });
      items.push({ title: t("numPercent"), checked: !!ty.p, run: () => set({ p: ty.p ? undefined : 1, u: undefined }) });
      items.push({ rowLabel: t("numCurrency"), chipText: t("numNone"), title: t("numNone"), checked: !ty.u, run: () => set({ u: undefined }) });
      // 选货币时顺手开千分位、两位小数（和 Excel 的货币格式一样），之后还能改
      for (const u of CURRENCIES) items.push({ chipText: u, title: u, checked: ty.u === u, run: () => set(ty.u ? { u } : { u, p: undefined, g: 1, d: ty.d ?? 2 }) });
      // 计算列的小数位在公式里设
      if (!fx) {
        items.push({ separator: true });
        items.push({ rowLabel: t("numDecimals"), chipText: t("numAuto"), title: t("numAuto"), checked: ty.d === undefined, run: () => set({ d: undefined }) });
        for (const d of [0, 1, 2, 3]) items.push({ chipText: String(d), title: String(d), checked: ty.d === d, run: () => set({ d }) });
      }
    }
    return items;
  }

  /** 状态列的格子：改这个状态的颜色（整列同一个状态一起变） */
  private statusColorItems(p: Pos): MenuItem[] {
    const raw = this.table.cells[p.r][p.c];
    const opts = this.table.meta.opts?.[p.c];
    if (!opts || !raw.trim() || p.r < headRows(this.table)) return [];
    // 多选的格子：每个标签一排色块（最多前三个，菜单不至于太长）
    const values = colTypeOf(this.table, p.c)?.t === "multi" ? splitTags(raw).slice(0, 3) : [raw.trim()];
    return values.flatMap((v): MenuItem[] => [
      { title: t("statusColor").replace("{v}", v) },
      ...CELL_COLORS.map((color): MenuItem => ({ swatch: color, title: t(color), checked: opts[v] === color, run: () => this.applyKeepRange(setOptionColor(this.table, p.c, v, color)) })),
      { separator: true },
    ]);
  }

  /** 列菜单里状态列、多选列的两项：编辑选项、套用预设（#31） */
  private optionItems(p: Pos): MenuItem[] {
    if (!this.table.meta.opts?.[p.c] || this.host.readonly) return [];
    const items: MenuItem[] = [{ title: t("optEdit"), icon: "list", run: () => this.openOptionsBox(p.c) }];
    // 宿主有预设（表格插件；脑图里装着表格插件时）才出「套用预设」；还没建预设时灰着说明去哪建
    const presets = this.host.optionPresets?.();
    if (presets) {
      const none = !presets.some((x) => x.opts.length);
      items.push({ title: t("optApplyPreset"), icon: "list-restart", disabled: none, why: t("optNoPreset"), run: () => this.openPresetMenu(p) });
    }
    return items;
  }

  /** 换列类型；普通列（没有选项的列）变成状态列、多选列时，标题对上预设就套用（#31） */
  private withKind(tb: Table, c: number, kind: ColKind): Table {
    let n = setColKind(tb, c, kind);
    if (tb.meta.opts?.[c] || !n.meta.opts?.[c]) return n;
    const pr = presetFor(this.host.optionPresets?.() ?? [], n, c);
    if (!pr) return n;
    n = applyPreset(n, c, pr);
    this.host.notice?.(t("optPresetApplied").replace("{v}", pr.text));
    return n;
  }

  /** 「套用预设…」：在原菜单位置列出所有预设，标题对得上的排前面 */
  private openPresetMenu(p: Pos): void {
    const { x, y } = this.menuAt;
    const all = (this.host.optionPresets?.() ?? []).filter((pr) => pr.opts.length);
    const header = columnNames(this.table)[p.c] ?? "";
    const sorted = [...all.filter((pr) => presetMatches(pr, header)), ...all.filter((pr) => !presetMatches(pr, header))];
    const items: MenuItem[] = [{ title: t("optPresetTitle") }];
    for (const pr of sorted) {
      const names = pr.opts.map((o) => o.v);
      const more = names.length > 4 ? ` …` : "";
      items.push({
        title: `${pr.text || t("optPresetNoName")}：${names.slice(0, 4).join(" / ")}${more}`,
        icon: presetMatches(pr, header) ? "check-circle" : "list",
        run: () => this.applyKeepRange(applyPreset(this.table, p.c, pr)),
      });
    }
    this.openMenu(items, x, y);
  }

  /**
   * 「编辑选项…」：挂在这一列表头下面的面板（和设置列宽一个样子）。加选项、改名、删除、拖动排序、换颜色，
   * 每一下都马上写回（⌘Z 能撤）。改名整列格子一起改，改成已有的名字就并进去；还有格子在用的选项不能删
   * （删了整理表格时又会从格子里收回来），面板里标出每个选项用了几格（#31）
   */
  private openOptionsBox(c: number): void {
    if (this.host.readonly || !this.table.meta.opts?.[c]) return;
    if (this.editing) this.commit();
    this.closePopover();
    const doc = this.root.ownerDocument;
    const el = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls: string, text?: string) => {
      const e = parent.appendChild(doc.createElement(tag));
      e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    };
    const icon = (b: HTMLElement, name: string, fallback: string) => {
      if (this.host.setIcon) this.host.setIcon(b, name);
      else b.textContent = fallback;
    };
    const pop = popupParent(doc).appendChild(doc.createElement("div"));
    pop.className = "ggt-menu ggt-fx ggt-opt-box";
    const name = columnNames(this.table)[c];
    el(pop, "div", "ggt-fx-title", name ? t("optTitle").replace("{c}", name) : t("optTitleCol"));
    const list = el(pop, "div", "ggt-opt-list");
    const addRow = el(pop, "div", "ggt-opt-add");
    const addInput = el(addRow, "input", "ggt-opt-add-input");
    addInput.type = "text";
    addInput.placeholder = t("optAddPlaceholder");
    addInput.spellcheck = false;
    const addBtn = el(addRow, "button", "ggt-opt-add-btn", t("optAddBtn"));
    addBtn.type = "button";
    el(pop, "div", "ggt-fx-hint", t("optHint"));
    const actions = el(pop, "div", "ggt-fx-actions");
    if (this.host.saveOptionPreset && this.host.optionPresets?.()) {
      const save = el(actions, "button", "ggt-opt-save", t("optSavePreset"));
      save.type = "button";
      save.addEventListener("click", () => {
        const pr = presetFromColumn(this.table, c);
        if (!pr.opts.length) return;
        this.host.saveOptionPreset!(pr);
        this.host.notice?.(t("optPresetSaved").replace("{v}", pr.text || t("optPresetNoName")));
      });
    }
    const done = el(actions, "button", "ggt-fx-ok mod-cta", t("optDone"));
    done.type = "button";

    // 选项改了：写回，面板按新的表重画列表（焦点在哪个格子的输入框就还放回去）
    const change = (next: Table, focus?: { v: string; at: "name" | "swatch" | "add" }) => {
      if (next === this.table) return;
      this.applyKeepRange(next);
      draw(focus);
    };
    let openColors: string | null = null;
    // 关面板（点外面、Esc、完成）前把还没提交的改名提交掉
    const flushers: (() => void)[] = [];
    const draw = (focus?: { v: string; at: "name" | "swatch" | "add" }) => {
      if (this.popover !== pop) return;
      const tb = this.table;
      if (!tb.meta.opts?.[c]) {
        this.closePopover();
        return;
      }
      const entries = optionEntries(tb, c);
      const usage = optionUsage(tb, c);
      while (list.firstChild) list.firstChild.remove();
      flushers.length = 0;
      if (!entries.length) el(list, "div", "ggt-opt-empty", t("optEmpty"));
      entries.forEach((e, i) => {
        const row = el(list, "div", "ggt-opt-row");
        row.dataset.v = e.v;
        let cur = e.v;
        const grip = el(row, "span", "ggt-opt-grip");
        grip.setAttribute("aria-label", t("optDrag"));
        icon(grip, "grip-vertical", "⋮⋮");
        grip.addEventListener("pointerdown", (ev) => drag(ev, row, i));
        const sw = el(row, "button", "ggt-swatch ggt-opt-swatch");
        sw.type = "button";
        sw.dataset.bg = e.color;
        sw.setAttribute("aria-label", t("optColor"));
        sw.addEventListener("click", () => {
          openColors = openColors === cur ? null : cur;
          draw({ v: cur, at: "swatch" });
        });
        const input = el(row, "input", "ggt-opt-name");
        input.type = "text";
        input.spellcheck = false;
        input.value = e.v;
        input.dataset.c = e.color;
        const used = usage.get(e.v) ?? 0;
        const count = el(row, "span", "ggt-opt-count", used ? String(used) : "");
        if (used) count.title = t("optUsed").replace("{n}", String(used));
        const del = el(row, "button", "ggt-opt-del");
        del.type = "button";
        icon(del, "x", "×");
        del.setAttribute("aria-label", t("optDelete"));
        if (used) {
          del.disabled = true;
          del.title = t("whyOptInUse").replace("{n}", String(used)).replace("{v}", e.v);
        }
        del.addEventListener("click", () => {
          if (used) return;
          change(removeOption(this.table, c, cur));
        });
        // 改名：回车或离开输入框时提交；Esc 改回原样；Alt+↑/↓ 挪位置。
        // 不是并进别的选项时就地改（不重画列表）：失焦常常是因为点了面板里别的按钮，重画会把那一下点击吞掉
        const multi = () => colTypeOf(this.table, c)?.t === "multi";
        const rename = (redraw: boolean) => {
          if (this.destroyed) return;
          const to = cleanOptionName(input.value, multi());
          if (!to || to === cur) {
            input.value = cur;
            return;
          }
          const merge = optionEntries(this.table, c).some((x) => x.v === to);
          const next = renameOption(this.table, c, cur, input.value);
          if (next === this.table) return;
          this.applyKeepRange(next);
          if (merge) this.host.notice?.(t("optMerged").replace("{a}", cur).replace("{b}", to));
          if (openColors === cur) openColors = to;
          cur = to;
          row.dataset.v = to;
          input.value = to;
          if (merge && redraw) draw();
        };
        flushers.push(() => rename(false));
        input.addEventListener("keydown", (ev) => {
          if (ev.isComposing) return;
          if (ev.key === "Enter") {
            ev.preventDefault();
            rename(true);
          } else if (ev.key === "Escape" && input.value !== cur) {
            input.value = cur;
          } else if (ev.altKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
            ev.preventDefault();
            rename(false);
            const to = i + (ev.key === "ArrowUp" ? -1 : 1);
            if (to >= 0 && to < entries.length) change(moveOption(this.table, c, i, to), { v: cur, at: "name" });
          } else return;
          ev.stopPropagation();
        });
        input.addEventListener("blur", () => rename(true));
        if (openColors === e.v) {
          const strip = el(list, "div", "ggt-opt-colors");
          for (const color of CELL_COLORS) {
            const b = el(strip, "button", "ggt-swatch" + (color === e.color ? " is-checked" : ""));
            b.type = "button";
            b.dataset.bg = color;
            b.setAttribute("aria-label", t(color));
            b.addEventListener("click", () => {
              openColors = null;
              change(recolorOption(this.table, c, cur, color), { v: cur, at: "swatch" });
            });
          }
        }
        if (focus?.v === e.v) {
          const target = focus.at === "name" ? input : sw;
          target.focus({ preventScroll: true });
          if (focus.at === "name") input.setSelectionRange(input.value.length, input.value.length);
        }
      });
      if (focus?.at === "add") addInput.focus();
    };

    // 拖左边的把手排顺序：按住拖，其他行跟着让位，松手写回（触屏也一样）
    const drag = (ev: PointerEvent, row: HTMLElement, from: number) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      const grip = ev.currentTarget as HTMLElement;
      try {
        grip.setPointerCapture(ev.pointerId);
      } catch {
        // 指针已经没了
      }
      const rows = Array.from(list.querySelectorAll<HTMLElement>(".ggt-opt-row"));
      const mids = rows.map((r) => {
        const b = r.getBoundingClientRect();
        return b.top + b.height / 2;
      });
      const h = row.getBoundingClientRect().height;
      const y0 = ev.clientY;
      let to = from;
      row.classList.add("is-dragging");
      const move = (e: PointerEvent) => {
        const dy = e.clientY - y0;
        const y = mids[from] + dy;
        to = from;
        while (to > 0 && y < mids[to - 1]) to--;
        while (to < rows.length - 1 && y > mids[to + 1]) to++;
        rows.forEach((r, k) => {
          const off = k === from ? dy : k >= to && k < from ? h : k <= to && k > from ? -h : 0;
          if (off) r.style.setProperty("transform", `translateY(${off}px)`);
          else r.style.removeProperty("transform");
        });
      };
      const up = () => {
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
        for (const r of rows) r.style.removeProperty("transform");
        row.classList.remove("is-dragging");
        if (to !== from) change(moveOption(this.table, c, from, to));
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", up);
      grip.addEventListener("pointercancel", up);
    };

    const add = () => {
      const v = addInput.value;
      if (!v.trim()) return;
      addInput.value = "";
      change(addOption(this.table, c, v), { v: "", at: "add" });
    };
    addBtn.addEventListener("click", add);
    addInput.addEventListener("keydown", (ev) => {
      if (ev.isComposing || ev.key !== "Enter") return;
      ev.preventDefault();
      ev.stopPropagation();
      add();
    });
    const close = () => {
      this.closePopover();
      this.input.focus();
    };
    done.addEventListener("click", close);
    pop.addEventListener("keydown", (ev) => {
      if (ev.isComposing || ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      close();
    });
    this.popover = pop;
    this.popoverFlush = () => {
      for (const f of flushers) f();
      const v = addInput.value;
      addInput.value = "";
      if (v.trim() && !this.destroyed) this.applyKeepRange(addOption(this.table, c, v));
    };
    draw();
    // 放在这一列表头下面；下面放不下放上面；手机键盘弹出时跟着可见区域重新放
    const anchor = this.cellEl({ r: Math.max(0, headRows(this.table) - 1), c }) ?? this.root;
    const win = doc.defaultView ?? window;
    const place = () => {
      if (this.popover !== pop) return;
      const vv = win.visualViewport;
      const vw = doc.documentElement.clientWidth;
      const top0 = vv ? vv.offsetTop + 8 : 8;
      const vh = vv ? vv.offsetTop + vv.height : doc.documentElement.clientHeight;
      pop.style.maxHeight = `${Math.max(160, vh - top0 - 8)}px`;
      const ar = anchor.getBoundingClientRect();
      const pr = pop.getBoundingClientRect();
      pop.style.left = `${Math.max(8, Math.min(ar.left, vw - pr.width - 8))}px`;
      const below = ar.bottom + 4;
      const top = below + pr.height <= vh - 8 ? below : ar.top - 4 - pr.height >= top0 ? ar.top - 4 - pr.height : Math.max(top0, vh - 8 - pr.height);
      pop.style.top = `${top}px`;
    };
    place();
    const vv = win.visualViewport;
    if (vv) {
      const onVV = () => (this.popover === pop ? place() : vv.removeEventListener("resize", onVV));
      vv.addEventListener("resize", onVV);
    }
    // 还没有选项时直接能打字加
    if (!optionEntries(this.table, c).length) addInput.focus();
  }

  /** 合计：这一列怎么算（求和、平均……），勾着的是现在的 */
  private calcItems(c: number): MenuItem[] {
    const cur = this.table.meta.calc?.[c] ?? null;
    const item = (how: Calc | null, rowLabel?: string): MenuItem => ({
      title: how ? t(`calc_${how}`) : t("calc_none"),
      icon: how ? CALC_ICONS[how] : "circle-off",
      inline: true,
      rowLabel,
      radio: true,
      checked: cur === how,
      run: () => this.apply(setCalc(this.table, c, how, { sum: t("totalLabel"), mixed: t("totalLabelMixed") }), this.sel ?? undefined),
    });
    // 「不计算」只在设了合计时出现（没设时灰着没意义）
    return [...CALCS.map((how, i) => item(how, i === 0 ? t("calcTitle") : undefined)), ...(cur ? [item(null)] : []), { separator: true }];
  }

  /** 有没有合计行 */
  private hasTotalRow(): boolean {
    return hasTotal(this.table);
  }

  /** 对齐（一列或选区里的几列） */
  /** 格子菜单里的对齐：水平对齐只改选中的格子（写进注释的 al），垂直对齐仍按列 */
  private cellAlignItems(cells: Pos[], cols: number[]): MenuItem[] {
    const tb = this.table;
    const cur = new Set(cells.map((q) => cellAlignOf(tb, q.r, q.c) ?? this.defAlign()));
    const one = cur.size === 1 ? [...cur][0] : null;
    const item = (a: "left" | "center" | "right", title: string, icon: string): MenuItem => ({
      title,
      icon,
      inline: true,
      checked: one === a,
      run: () => this.applyKeepRange(setCellAlign(this.table, cells, a, this.defAlign())),
    });
    const col = this.alignItems(cols);
    return [
      { title: t("align") },
      item("left", t("alignLeft"), "align-left"),
      item("center", t("alignCenter"), "align-center"),
      item("right", t("alignRight"), "align-right"),
      // 垂直对齐沿用列的三项
      ...col.filter((x) => x.icon?.startsWith("align-vertical")),
    ];
  }

  private alignItems(c: number | number[]): MenuItem[] {
    const cols = Array.isArray(c) ? c : [c];
    const cur = new Set(cols.map((x) => this.table.align[x] ?? this.defAlign()));
    const one = cur.size === 1 ? [...cur][0] : null;
    const keep = () => ({ sel: this.sel, anchor: this.anchor });
    const item = (a: Align, title: string, icon: string): MenuItem => ({
      title,
      icon,
      inline: true,
      checked: one === a,
      run: () => {
        const k = keep();
        let next = this.table;
        for (const x of cols) next = setAlign(next, x, a);
        this.apply(next, k.sel ?? undefined);
        if (k.anchor) {
          this.anchor = k.anchor;
          this.markSel();
        }
      },
    });
    const vCur = new Set(cols.map((x) => vAlignOf(this.table, x)));
    const vOne = vCur.size === 1 ? [...vCur][0] : undefined;
    const vItem = (v: "top" | "middle" | "bottom"): MenuItem => {
      const val: VAlign | null = v === "top" ? null : v;
      return {
        title: t(`vAlign_${v}`),
        icon: V_ICONS[v],
        inline: true,
        checked: vOne === val,
        run: () => {
          const k = keep();
          let next = this.table;
          for (const x of cols) next = setVAlign(next, x, val);
          this.apply(next, k.sel ?? undefined);
          if (k.anchor) {
            this.anchor = k.anchor;
            this.markSel();
          }
        },
      };
    };
    return [
      { title: t("align") },
      item("left", t("alignLeft"), "align-left"),
      item("center", t("alignCenter"), "align-center"),
      item("right", t("alignRight"), "align-right"),
      vItem("top"),
      vItem("middle"),
      vItem("bottom"),
    ];
  }

  /** 底色：一排色块，标题是「底色」 */
  private colorItems(cells: Pos[]): MenuItem[] {
    const current = new Set(cells.map((p) => bgOf(this.table, p.r, p.c) ?? "none"));
    const one = current.size === 1 ? [...current][0] : null;
    const fgs = new Set(cells.map((p) => fgOf(this.table, p.r, p.c) ?? "none"));
    const oneFg = fgs.size === 1 ? [...fgs][0] : null;
    return [
      { title: t("color") },
      { swatch: "none", title: t("noColor"), checked: one === "none", run: () => this.applyKeepRange(setBg(this.table, cells, null)) },
      ...CELL_COLORS.map((color): MenuItem => ({ swatch: color, title: t(color), checked: one === color, run: () => this.applyKeepRange(setBg(this.table, cells, color)) })),
      { title: t("textColor") },
      { swatch: "none", textSwatch: true, title: t("defaultText"), checked: oneFg === "none", run: () => this.applyKeepRange(setFg(this.table, cells, null)) },
      ...CELL_COLORS.map((color): MenuItem => ({ swatch: color, textSwatch: true, title: t(color), checked: oneFg === color, run: () => this.applyKeepRange(setFg(this.table, cells, color)) })),
    ];
  }

  /** 文字大小：一排大小不同的「A」。current 是现在的倍数（几格不一样时是 undefined，哪个都不勾） */
  private sizeItems(title: string, current: number | undefined, set: (size: number | null) => void, base = 1): MenuItem[] {
    const names = ["fontSize_xs", "fontSize_s", "fontSize_m", "fontSize_l", "fontSize_xl"] as const;
    return FONT_SIZES.map((v, i): MenuItem => ({ sizeChip: v, rowLabel: i === 0 ? title : undefined, title: t(names[i]), checked: current === v, run: () => set(v === base ? null : v) }));
  }

  /** 自己画的弹出菜单：样式统一，色块能排成一行，手机上也好点 */
  /** avoid：菜单别盖住的一块（屏幕坐标），放不下就贴着它的上边或下边、限高滚动 */
  private openMenu(
    items: MenuItem[], x: number, y: number,
    avoidAt?: () => { top: number; bottom: number } | undefined,
    refreshItems?: () => MenuItem[],
    guardTouch = false,
  ): HTMLElement {
    this.closePopover();
    // 搜索着：增删、移动、复制行列，排序，合并这些会动到藏起来的行，灰掉并说明（apply 里还有一道检查兜底）
    if (this.shown) items = items.map((it) => (it.icon && FILTER_BLOCKED_ICONS.has(it.icon) && !it.disabled ? { ...it, disabled: true, why: t("whyFiltering") } : it));
    this.menuAt = { x, y };
    const doc = this.root.ownerDocument;
    const pop = popupParent(doc).appendChild(doc.createElement("div"));
    pop.className = "ggt-menu";
    pop.setAttribute("role", "menu");
    if (guardTouch) {
      const guard = createTouchMenuGuard(performance.now());
      const arm = () => guard.arm();
      pop.addEventListener("pointerdown", arm, true);
      pop.addEventListener("touchstart", arm, true);
      pop.addEventListener("keydown", arm, true);
      const blockGhost = (ev: Event) => {
        if (!guard.shouldBlock(performance.now())) return;
        ev.preventDefault();
        ev.stopPropagation();
      };
      for (const type of ["mousedown", "mouseup", "click"] as const) pop.addEventListener(type, blockGhost, true);
    }
    let swatches: HTMLElement | null = null;
    for (const item of items) {
      if (item.separator) {
        swatches = null;
        if (pop.lastElementChild && !pop.lastElementChild.classList.contains("ggt-menu-sep")) pop.appendChild(doc.createElement("div")).className = "ggt-menu-sep";
        continue;
      }
      if (item.sizeChip || item.chipText) {
        // 带行标签的另起一排（表头行数下面接着表标题、表注）
        if (!swatches || !swatches.classList.contains("ggt-menu-sizes") || item.rowLabel) {
          swatches = pop.appendChild(doc.createElement("div"));
          swatches.className = "ggt-menu-sizes";
          if (item.rowLabel) {
            const label = swatches.appendChild(doc.createElement("span"));
            label.className = "ggt-menu-sizes-label";
            label.textContent = item.rowLabel;
          }
        }
        const b = swatches.appendChild(doc.createElement("button"));
        b.type = "button";
        b.className = "ggt-size-chip" + (item.checked ? " is-checked" : "");
        b.textContent = item.chipText ?? "A";
        if (item.chipGap) b.classList.add("is-gap");
        if (item.chipDot) b.classList.add("has-dot");
        // 写着两个字以上的（表标题、表注）按字宽排
        if ((item.chipText?.length ?? 0) > 1 && item.chipGap !== undefined) b.classList.add("is-wide");
        if (item.sizeChip) b.setCssProps({ "--ggt-chip": String(item.sizeChip) });
        b.disabled = !!item.disabled;
        // 只写 aria-label：Obsidian 会拿它显示提示，再写 title 会冒出第二个（系统的）提示
        b.setAttribute("aria-label", item.title ?? "");
        if (this.explainDisabled(b, item)) continue;
        b.addEventListener("click", () => {
          this.closePopover();
          item.run?.();
        });
        continue;
      }
      if (item.swatch) {
        if (!swatches || !swatches.classList.contains("ggt-menu-swatches")) {
          swatches = pop.appendChild(doc.createElement("div"));
          swatches.className = "ggt-menu-swatches";
        }
        const b = swatches.appendChild(doc.createElement("button"));
        b.type = "button";
        b.className = "ggt-swatch" + (item.checked ? " is-checked" : "") + (item.textSwatch ? " is-text" : "");
        if (item.textSwatch) {
          b.dataset.fg = item.swatch;
          b.textContent = "A";
        } else b.dataset.bg = item.swatch;
        // 只写 aria-label：Obsidian 会拿它显示提示，再写 title 会冒出第二个（系统的）提示
        b.setAttribute("aria-label", item.title ?? "");
        b.addEventListener("click", () => {
          this.closePopover();
          item.run?.();
        });
        continue;
      }
      if (item.inline && item.run) {
        if (!swatches || !swatches.classList.contains("ggt-menu-icons") || item.rowLabel) {
          swatches = pop.appendChild(doc.createElement("div"));
          swatches.className = "ggt-menu-icons" + (item.rowLabel ? " is-chips" : "");
          if (item.rowLabel) {
            const label = swatches.appendChild(doc.createElement("span"));
            label.className = "ggt-menu-sizes-label";
            label.textContent = item.rowLabel;
            if (item.radio) {
              swatches.setAttribute("role", "group");
              swatches.setAttribute("aria-label", item.rowLabel);
              label.setAttribute("aria-hidden", "true");
            }
          }
        }
        // 第二组（比如上下对齐接在左右对齐后面）中间留一道竖线
        if (item.inline && swatches.querySelector("button") && (swatches.lastElementChild as HTMLElement).dataset.group !== (item.icon?.startsWith("align-vertical") ? "v" : "h")) swatches.appendChild(doc.createElement("span")).className = "ggt-menu-icons-sep";
        const b = swatches.appendChild(doc.createElement("button"));
        b.type = "button";
        b.className = "ggt-menu-item is-icon" + (item.inlineText ? " has-text" : "") + (item.checked ? " is-checked" : "");
        b.dataset.group = item.icon?.startsWith("align-vertical") ? "v" : "h";
        b.disabled = !!item.disabled;
        b.setAttribute("role", item.radio ? "menuitemradio" : "menuitem");
        if (item.radio) b.setAttribute("aria-checked", String(!!item.checked));
        if (item.icon && this.host.setIcon) this.host.setIcon(b, item.icon);
        if (item.inlineText) b.appendChild(doc.createElement("span")).textContent = item.title ?? "";
        else {
          // 只写 aria-label：Obsidian 会拿它显示提示，再写 title 会冒出第二个（系统的）提示
          b.setAttribute("aria-label", item.title ?? "");
          if (!item.icon || !this.host.setIcon) b.textContent = (item.title ?? "").slice(0, 2);
        }
        b.addEventListener("click", () => {
          this.closePopover();
          item.run?.();
        });
        continue;
      }
      if (swatches?.classList.contains("ggt-menu-icons")) swatches = null;
      if (!item.run) {
        swatches = null;
        const label = pop.appendChild(doc.createElement("div"));
        label.className = "ggt-menu-label";
        label.textContent = item.title ?? "";
        continue;
      }
      const count = item.disabled ? undefined : item.count;
      const row = count ? pop.appendChild(doc.createElement("div")) : pop;
      if (count) row.className = "ggt-menu-count";
      const b = row.appendChild(doc.createElement("button"));
      b.type = "button";
      b.className = "ggt-menu-item" + (item.danger ? " is-danger" : "") + (item.checked ? " is-checked" : "");
      b.disabled = !!item.disabled;
      b.setAttribute("role", item.checked === undefined ? "menuitem" : "menuitemcheckbox");
      if (item.checked !== undefined) b.setAttribute("aria-checked", String(item.checked));
      const ic = b.appendChild(doc.createElement("span"));
      ic.className = "ggt-menu-icon";
      if (item.icon && this.host.setIcon) this.host.setIcon(ic, item.icon);
      else if (item.iconNode) ic.appendChild(item.iconNode.cloneNode(true));
      const name = b.appendChild(doc.createElement("span"));
      name.textContent = item.title ?? "";
      if (count) {
        this.countBox(row, b, name, count);
        continue;
      }
      if (item.hint && !this.touched) {
        const hint = b.appendChild(doc.createElement("span"));
        hint.className = "ggt-menu-hint";
        hint.textContent = item.hint;
      }
      if (item.checked) {
        const ck = b.appendChild(doc.createElement("span"));
        ck.className = "ggt-menu-check";
        if (this.host.setIcon) this.host.setIcon(ck, "check");
        else ck.textContent = "✓";
      }
      if (this.explainDisabled(b, item)) {
        // 清单留在原处，点灰掉的项看原因后，Esc 仍由清单接收
        if (refreshItems) b.addEventListener("click", () => b.focus({ preventScroll: true }));
        continue;
      }
      b.addEventListener("click", () => {
        const scrollTop = pop.scrollTop;
        const index = refreshItems ? Array.from(pop.querySelectorAll("button")).indexOf(b) : -1;
        this.closePopover();
        item.run?.();
        if (!refreshItems || this.destroyed) return;
        const next = this.openMenu(refreshItems(), x, y, avoidAt, refreshItems);
        const button = next.querySelectorAll("button")[index];
        (button?.disabled ? next.querySelector<HTMLButtonElement>("button:not(:disabled)") : button)?.focus({ preventScroll: true });
        next.scrollTop = scrollTop;
      });
    }
    if (pop.lastElementChild?.classList.contains("ggt-menu-sep")) pop.lastElementChild.remove();
    // 两排以上带名字的（整表菜单：样式、行距、文字大小、对齐、表头行数、列宽）：名字对成一列，按钮都从同一条竖线开始
    const rowLabels = Array.from(pop.querySelectorAll<HTMLElement>(".ggt-menu-sizes-label"));
    if (rowLabels.length >= 2) {
      pop.classList.add("is-label-col");
      pop.setCssProps({ "--ggt-label-w": Math.ceil(Math.max(...rowLabels.map((l) => l.getBoundingClientRect().width))) + "px" });
    }
    // 放在点击处，超出可见区域就往回挪。手机上键盘弹着时窗口底部被挡住，按 visualViewport 算可见区域；
    // 菜单比可见区域还高就限高、里面滚动，顶边不再跑到状态栏后面
    const place = () => {
      const win = doc.defaultView ?? window;
      const vv = win.visualViewport;
      const vw = doc.documentElement.clientWidth;
      // iPhone 顶上的状态栏 / 刘海：Obsidian 把安全区写在 --safe-area-inset-top
      const safe = parseFloat(win.getComputedStyle(doc.body).getPropertyValue("--safe-area-inset-top")) || 0;
      const top0 = (vv ? vv.offsetTop : 0) + Math.max(8, safe);
      // iOS 上软键盘盖在网页上面、可见区域不变：再按 Obsidian 写的 --keyboard-height 让出键盘
      const kb = parseFloat(win.getComputedStyle(doc.documentElement).getPropertyValue("--keyboard-height")) || 0;
      const bottom0 = Math.min((vv ? vv.offsetTop + vv.height : doc.documentElement.clientHeight) - 8, win.innerHeight - kb - 8);
      pop.style.maxHeight = `${Math.max(120, bottom0 - top0)}px`;
      const avoid = avoidAt?.();
      const r = pop.getBoundingClientRect();
      pop.style.left = `${Math.max(8, Math.min(x, vw - r.width - 8))}px`;
      if (avoid) {
        const roomB = bottom0 - (avoid.bottom + 8);
        const roomA = avoid.top - 8 - top0;
        const down = r.height <= roomB || (r.height > roomA && roomB >= roomA);
        const h = Math.min(r.height, Math.max(120, down ? roomB : roomA));
        pop.style.maxHeight = `${h}px`;
        pop.style.top = `${Math.max(top0, down ? avoid.bottom + 8 : avoid.top - 8 - h)}px`;
        return;
      }
      const below = y + r.height <= bottom0;
      const above = y - r.height >= top0;
      const top = below ? y : above ? y - r.height : bottom0 - r.height;
      pop.style.top = `${Math.max(top0, top)}px`;
    };
    place();
    // 刚收起键盘（长按、点「表格菜单」时）：键盘落下去以后按新的空间再放一次
    if (avoidAt) for (const ms of [350, 700]) window.setTimeout(() => this.popover === pop && place(), ms);
    // 菜单开着时键盘弹出 / 收起：跟着重新放
    const vv = (doc.defaultView ?? window).visualViewport;
    if (vv) {
      const onVV = () => (this.popover === pop ? place() : vv.removeEventListener("resize", onVV));
      vv.addEventListener("resize", onVV);
    }
    pop.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        this.closePopover();
        this.input.focus();
      }
    });
    this.popover = pop;
    if (refreshItems) pop.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    return pop;
  }

  /** 菜单项右边的数字框：打字时左边的文字跟着变；空着、不是数字时按原来的数 */
  private countBox(row: HTMLElement, button: HTMLElement, name: HTMLElement, count: MenuCount): void {
    const input = row.appendChild(this.root.ownerDocument.createElement("input"));
    input.type = "text";
    input.inputMode = "numeric";
    input.className = "ggt-menu-num";
    input.value = String(count.value);
    input.setAttribute("aria-label", t("insertCount"));
    input.title = t("insertCount");
    const digits = () => input.value.replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0)).replace(/\D/g, "");
    const value = () => Math.min(count.max, Number(digits())) || count.value;
    const sync = () => {
      const d = digits();
      const want = Number(d) > count.max ? String(count.max) : d;
      if (input.value !== want) input.value = want;
      name.textContent = count.title(value());
    };
    const go = () => {
      const n = value();
      this.closePopover();
      count.run(n);
    };
    button.addEventListener("click", go);
    // 中文输入法打字时等选完字再整理
    input.addEventListener("input", (ev) => (ev as InputEvent).isComposing || sync());
    input.addEventListener("compositionend", sync);
    input.addEventListener("focus", () => input.select());
    input.addEventListener("keydown", (ev) => {
      if (ev.isComposing || ev.key === "Escape") return;
      // 别让表格、Obsidian 的快捷键收到
      ev.stopPropagation();
      if (ev.key === "Enter") {
        ev.preventDefault();
        go();
      } else if (ev.key === "ArrowUp" || ev.key === "ArrowDown") {
        ev.preventDefault();
        input.value = String(Math.max(1, Math.min(count.max, value() + (ev.key === "ArrowUp" ? 1 : -1))));
        sync();
      }
    });
  }

  private closePopover(): void {
    // 面板里还没提交的输入（编辑选项的改名）先提交
    const flush = this.popoverFlush;
    this.popoverFlush = null;
    if (flush && this.popover) flush();
    this.popover?.remove();
    this.popover = null;
  }

  /**
   * 合计行的格子：鼠标停上去说是怎么算的；各列不全是求和时（混着平均、最大、计数），数字前面加个小标签（B 站 lucent2019）。
   * 标签只是显示，格子里还是纯数字
   */
  private markCalc(cell: HTMLElement, content: HTMLElement, c: number): void {
    const how = this.table.meta.calc?.[c];
    if (!how) return;
    cell.title = t(`calc_${how}`);
    if (totalsAllSum(this.table)) return;
    const tag = this.root.ownerDocument.createElement("span");
    tag.className = "ggt-calc-tag";
    tag.textContent = t(`calc_${how}`);
    content.prepend(tag);
  }

  // ---------- 计算列 ----------

  /** 公式出错 / 某一格算不出来的原因 */
  private fxText(e: FxError | FxEmpty): string {
    const key = "code" in e ? `fxErr_${e.code}` : `fxEmpty_${e.reason}`;
    return t(key as Parameters<typeof t>[0]).replace("{name}", e.name ?? "");
  }

  /** 计算列：表头（最后一行）挂 ƒx 标记，数据格加上样式，空着的格子鼠标停上去说原因 */
  private markFx(cell: HTMLElement, r: number, c: number): void {
    const tb = this.table;
    if (r === headRows(tb) - 1) {
      const err = formulaError(tb, c);
      const badge = cell.appendChild(this.root.ownerDocument.createElement("span"));
      badge.className = "ggt-fx-badge" + (err ? " is-error" : "");
      badge.appendChild(this.root.ownerDocument.createElement("span")).textContent = "ƒx";
      badge.title = err ? this.fxText(err) : t("fxBadgeTitle").replace("{f}", formulaOf(tb, c) ?? "");
      cell.classList.add("has-fx");
      if (!this.host.readonly) {
        badge.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.openFormula(c);
        });
      }
      return;
    }
    if (!isFxCell(tb, r, c)) return;
    cell.classList.add("is-fx");
    if (!tb.cells[r][c]) {
      const note = fxCellNote(tb, r, c);
      if (note) cell.title = this.fxText(note);
    }
  }

  /**
   * 「设置列宽…」（列菜单设这一列；选中一片跨几列时右键菜单里设这几列）：输入一个像素数，都设成这个宽度（在路上反馈：
   * 平均分布只能按现有总宽平分，想按电脑、手机屏幕定一个具体宽度）。挂在表头下面，和公式框一个样子
   */
  /** 锁定列宽时，改列宽的菜单项灰掉并说明原因 */
  private lockedWhy(): { disabled?: boolean; why?: string } {
    return this.colLocked() ? { disabled: true, why: t("whyColLocked") } : {};
  }

  private openWidthBox(p: Pos, cols: number[] = [p.c]): void {
    if (this.colLocked()) return;
    if (this.host.readonly) return;
    if (this.editing) this.commit();
    this.closePopover();
    const tb = this.table;
    const doc = this.root.ownerDocument;
    const el = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls: string, text?: string) => {
      const e = parent.appendChild(doc.createElement(tag));
      e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    };
    const pop = doc.body.appendChild(doc.createElement("div"));
    pop.className = "ggt-menu ggt-fx ggt-width-box";
    el(pop, "div", "ggt-fx-title", cols.length > 1 ? t("colWidthTitleN").replace("{n}", String(cols.length)) : t("colWidthTitle"));
    const input = el(pop, "input", "ggt-fx-input");
    input.type = "number";
    input.min = "40";
    input.max = "2000";
    input.step = "1";
    input.inputMode = "numeric";
    // 撑满的表填的是眼前看到的宽度（存的像素是别的正文宽度下的）
    const fill = this.fillLike();
    input.value = String(Math.round((fill ? null : widthOf(tb, p.c)) ?? this.colWidths()[p.c] ?? 120));
    el(pop, "div", "ggt-fx-hint", t("colWidthHint"));
    const actions = el(pop, "div", "ggt-fx-actions");
    const cancel = el(actions, "button", "ggt-fx-cancel", t("fxCancel"));
    cancel.type = "button";
    const ok = el(actions, "button", "ggt-fx-ok mod-cta", t("fxOk"));
    ok.type = "button";
    const value = () => {
      const v = Number(input.value.trim().replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0)));
      return Number.isFinite(v) && v >= 40 && v <= 2000 ? Math.round(v) : null;
    };
    const update = () => {
      ok.disabled = value() === null;
    };
    const close = () => {
      this.closePopover();
      this.input.focus();
    };
    const confirm = () => {
      const w = value();
      if (w === null) return;
      this.closePopover();
      let n = this.table;
      // 撑满的表（默认撑满下没设过列宽、正铺满着的也算）：这几列显示成填的宽度，别的列分剩下的，总宽不变
      if (fill) n = this.fillSetWidths(cols, w);
      else for (const c of cols) n = setWidth(n, c, w);
      this.apply(n, this.sel ?? p);
      this.input.focus();
    };
    cancel.addEventListener("click", close);
    ok.addEventListener("click", confirm);
    input.addEventListener("input", update);
    pop.addEventListener("keydown", (ev) => {
      if (ev.isComposing) return;
      if (ev.key === "Escape") {
        ev.preventDefault();
        close();
      } else if (ev.key === "Enter" && ev.target === input) {
        ev.preventDefault();
        confirm();
      } else return;
      ev.stopPropagation();
    });
    const anchor = this.cellEl({ r: Math.max(0, headRows(tb) - 1), c: p.c }) ?? this.root;
    const ar = anchor.getBoundingClientRect();
    const vw = doc.documentElement.clientWidth;
    const vh = doc.documentElement.clientHeight;
    const pr = pop.getBoundingClientRect();
    pop.style.left = `${Math.max(8, Math.min(ar.left, vw - pr.width - 8))}px`;
    pop.style.top = `${ar.bottom + 4 + pr.height > vh - 8 ? Math.max(8, ar.top - 4 - pr.height) : ar.bottom + 4}px`;
    this.popover = pop;
    update();
    input.focus();
    input.select();
  }

  /** 计算列的公式编辑框：挂在这一列的表头下面。输入 { 补全列名、点列名插入、边输入边用第一行数据预览 */
  private openFormula(c: number): void {
    if (this.host.readonly) return;
    if (this.editing) this.commit();
    this.closePopover();
    const tb = this.table;
    const doc = this.root.ownerDocument;
    const names = columnNames(tb);
    const usable = names.filter((n, i) => i !== c && nameOk(n) && names.indexOf(n) === names.lastIndexOf(n));
    let places = fxPlacesOf(tb, c);
    const el = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls: string, text?: string) => {
      const e = parent.appendChild(doc.createElement(tag));
      e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    };
    const pop = doc.body.appendChild(doc.createElement("div"));
    pop.className = "ggt-menu ggt-fx";
    el(pop, "div", "ggt-fx-title", `${names[c] || t("fxThisCol")} =`);
    const input = el(pop, "input", "ggt-fx-input");
    input.type = "text";
    input.spellcheck = false;
    input.value = formulaOf(tb, c) ?? "";
    input.placeholder = usable.length >= 2 ? `{${usable[0]}} * {${usable[1]}}` : usable.length ? `{${usable[0]}} * 2` : "1 + 2";
    const list = el(pop, "div", "ggt-fx-suggest");
    const chips = el(pop, "div", "ggt-fx-chips");
    el(chips, "span", "ggt-fx-label", usable.length ? t("fxInsert") : t("fxNoNames"));
    for (const name of usable) {
      const b = el(chips, "button", "ggt-fx-chip", name);
      b.type = "button";
      b.addEventListener("click", () => insert(`{${name}}`));
    }
    el(pop, "div", "ggt-fx-hint", t("fxHint"));
    const placeRow = el(pop, "div", "ggt-fx-places");
    el(placeRow, "span", "ggt-fx-label", t("fxPlaces"));
    const placeBtns: HTMLButtonElement[] = [];
    for (const v of [null, 0, 1, 2, 3]) {
      const b = el(placeRow, "button", "ggt-fx-place", v === null ? t("fxAuto") : String(v));
      b.type = "button";
      b.dataset.v = String(v);
      b.addEventListener("click", () => {
        places = v;
        update();
        input.focus();
      });
      placeBtns.push(b);
    }
    const preview = el(pop, "div", "ggt-fx-preview");
    const actions = el(pop, "div", "ggt-fx-actions");
    const cancel = el(actions, "button", "ggt-fx-cancel", t("fxCancel"));
    cancel.type = "button";
    const ok = el(actions, "button", "ggt-fx-ok mod-cta", t("fxOk"));
    ok.type = "button";

    // 补全：光标前面有没配对的 {
    let picks: string[] = [];
    let active = 0;
    const brace = () => {
      const pos = input.selectionStart ?? input.value.length;
      const before = input.value.slice(0, pos).replace(/｛/g, "{").replace(/｝/g, "}");
      const i = before.lastIndexOf("{");
      if (i < 0 || before.lastIndexOf("}") > i) return null;
      return { start: i, end: pos, q: before.slice(i + 1).trim().toLowerCase() };
    };
    const showList = () => {
      const b = brace();
      picks = b ? usable.filter((n) => n.toLowerCase().includes(b.q)) : [];
      active = Math.min(active, Math.max(0, picks.length - 1));
      list.replaceChildren();
      list.classList.toggle("is-shown", picks.length > 0);
      picks.forEach((name, i) => {
        const it = el(list, "div", "ggt-suggest-item" + (i === active ? " is-active" : ""), name);
        it.addEventListener("pointerdown", (ev) => {
          ev.preventDefault();
          pick(name);
        });
      });
    };
    const pick = (name: string) => {
      const b = brace();
      if (!b) return;
      let rest = input.value.slice(b.end);
      if (/^\s*[}｝]/.test(rest)) rest = rest.replace(/^\s*[}｝]/, "");
      input.value = input.value.slice(0, b.start) + `{${name}}` + rest;
      const at = b.start + name.length + 2;
      input.setSelectionRange(at, at);
      update();
    };
    const insert = (text: string) => {
      const a = input.selectionStart ?? input.value.length;
      const b = input.selectionEnd ?? a;
      input.value = input.value.slice(0, a) + text + input.value.slice(b);
      input.focus();
      input.setSelectionRange(a + text.length, a + text.length);
      update();
    };
    const update = () => {
      placeBtns.forEach((b) => b.classList.toggle("is-checked", b.dataset.v === String(places)));
      const src = input.value;
      const res = checkFormula(this.table, c, src, places);
      preview.classList.remove("is-error");
      if ("error" in res) {
        ok.disabled = true;
        preview.textContent = src.trim() ? this.fxText(res.error) : t("fxStart");
        preview.classList.toggle("is-error", !!src.trim());
      } else {
        ok.disabled = false;
        const vals = new Map(res.refs.map((x) => [x.name, x.value]));
        const expr = prettyOps(src.trim()).replace(/[{｛]([^}｝]*)[}｝]/g, (_, n: string) => {
          const v = vals.get(n.trim());
          return v === null || v === undefined ? t("fxBlank") : formatFx(v, null);
        });
        if (headRows(this.table) >= rowCount(this.table) - (hasTotal(this.table) ? 1 : 0)) preview.textContent = t("fxNoRows");
        else if (res.result !== null) preview.textContent = t("fxPreview").replace("{expr}", expr).replace("{v}", res.result);
        else preview.textContent = t("fxPreviewEmpty").replace("{why}", res.empty ? this.fxText(res.empty) : "");
      }
      showList();
    };
    const close = () => {
      this.closePopover();
      this.input.focus();
    };
    const confirm = () => {
      if (ok.disabled) return;
      const src = input.value.trim();
      this.closePopover();
      this.apply(setFormula(this.table, c, src, places), this.sel ?? { r: Math.max(0, headRows(this.table) - 1), c });
      this.input.focus();
    };
    cancel.addEventListener("click", close);
    ok.addEventListener("click", confirm);
    input.addEventListener("input", update);
    input.addEventListener("click", showList);
    input.addEventListener("keyup", (ev) => {
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight" || ev.key === "Home" || ev.key === "End") showList();
    });
    pop.addEventListener("keydown", (ev) => {
      if (ev.isComposing) return;
      const listOpen = picks.length > 0 && ev.target === input;
      if (listOpen && (ev.key === "ArrowDown" || ev.key === "ArrowUp")) {
        ev.preventDefault();
        active = (active + (ev.key === "ArrowDown" ? 1 : -1) + picks.length) % picks.length;
        showList();
      } else if (listOpen && (ev.key === "Enter" || ev.key === "Tab")) {
        ev.preventDefault();
        pick(picks[active]);
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        if (listOpen) {
          picks = [];
          list.classList.remove("is-shown");
        } else close();
      } else if (ev.key === "Enter" && ev.target === input) {
        ev.preventDefault();
        confirm();
      } else return;
      ev.stopPropagation();
    });
    // 挂在这一列表头（最后一行）下面，放不下就往上、往左挪
    const anchor = this.cellEl({ r: Math.max(0, headRows(tb) - 1), c }) ?? this.root;
    const ar = anchor.getBoundingClientRect();
    const vw = doc.documentElement.clientWidth;
    const vh = doc.documentElement.clientHeight;
    const pr = pop.getBoundingClientRect();
    pop.style.left = `${Math.max(8, Math.min(ar.left, vw - pr.width - 8))}px`;
    pop.style.top = `${ar.bottom + 4 + pr.height > vh - 8 ? Math.max(8, ar.top - 4 - pr.height) : ar.bottom + 4}px`;
    this.popover = pop;
    update();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
}

let searchMarkLayer: HTMLElement | null = null;
let searchMarkCell: HTMLElement | null = null;

/** 去掉搜索跳转时标出的那一处（选区挪走了、换了一处、查找框关了）。0.13.2–0.15.0 用过的自定义高亮也删掉（插件升级前留下的） */
export function clearSearchMark(): void {
  (window.CSS as { highlights?: Map<string, unknown> } | undefined)?.highlights?.delete("ggt-search");
  searchMarkLayer?.remove();
  searchMarkLayer = null;
  searchMarkCell?.classList.remove("is-search-hit");
  searchMarkCell = null;
}

/** 元素里第 k 处（从 0 数）text 的范围：文字可能跨好几个文字节点；不够 k 处就用最后一处 */
function findTextRange(root: Element, text: string, k: number): Range | null {
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let all = "";
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    nodes.push(n as Text);
    all += (n as Text).data;
  }
  const hits: number[] = [];
  for (let i = all.indexOf(text); i >= 0; i = all.indexOf(text, i + text.length)) hits.push(i);
  if (!hits.length) return null;
  const start = hits[Math.min(k, hits.length - 1)];
  const at = (pos: number): [Text, number] => {
    let acc = 0;
    for (const n of nodes) {
      if (pos <= acc + n.data.length) return [n, pos - acc];
      acc += n.data.length;
    }
    const last = nodes[nodes.length - 1];
    return [last, last.data.length];
  };
  const range = doc.createRange();
  const [sn, so] = at(start);
  const [en, eo] = at(start + text.length);
  range.setStart(sn, so);
  range.setEnd(en, eo);
  return range;
}

/** 粘贴的 HTML 表格里没法直接写成文字的图（嵌在网页里的 data:、电脑上的 file:）：先占个位，存成附件后换成链接（#36） */
const imgMark = (i: number) => `\uE011${i}\uE011`;
const IMG_MARK_RE = /\uE011(\d+)\uE011/g;

/** 剪贴板里的一张表：各格文字、合并区域（HTML 的 rowspan / colspan）、要另存的图片 */
export interface ClipTable {
  grid: string[][];
  merges: Rect[];
  /** 占位符 imgMark(i) 对应的图片地址 */
  images: string[];
}

/** Markdown 图片链接：地址里有空格、括号时用尖括号包起来 */
function mdImage(alt: string, src: string): string {
  const a = alt.replace(/[[\]\n]/g, " ").trim();
  return `![${a}](${/[\s()<>]/.test(src) ? `<${src.replace(/>/g, "%3E")}>` : src})`;
}

/** 一个 HTML 格子里的文字：<br> 和块级元素之间算换行；图片写成 ![](网址)，没有网址的记进 images 先占位 */
function htmlCellText(el: Element, images?: string[]): string {
  const parts: string[] = [];
  const walk = (n: Node) => {
    if (n.nodeType === 3) parts.push(n.textContent ?? "");
    else if (n.nodeName === "BR") parts.push("\n");
    else if (n.nodeName === "IMG") {
      // 带图片的表格（Excel、飞书、网页，#36）：以前只取文字，图片整个丢了
      const img = n as Element;
      const src = (img.getAttribute("src") ?? "").trim();
      const alt = img.getAttribute("alt") ?? "";
      if (/^https?:\/\//i.test(src)) parts.push(mdImage(alt, src));
      else if (images && /^(data:image\/|file:)/i.test(src)) {
        images.push(src);
        parts.push(imgMark(images.length - 1));
      }
    } else {
      const block = /^(P|DIV|LI)$/.test(n.nodeName) && parts.length && !parts[parts.length - 1].endsWith("\n");
      if (block) parts.push("\n");
      n.childNodes.forEach(walk);
    }
  };
  walk(el);
  return parts.join("").replace(/\u00a0/g, " ").trim();
}

/**
 * 剪贴板里的表格：先看 HTML（Excel、飞书、网页复制的表格），再看 Markdown 表格源码，最后按制表符分隔的文字。
 * 普通的一段文字返回 1×1；什么都没有返回 null
 */
/** 计算出来的颜色叠在白纸上的实色（Word 不认半透明）；透明的返回 null */
export function onWhite(color: string): string | null {
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/.exec(color);
  if (!m) return /transparent/.test(color) ? null : color;
  let a = m[4] === undefined ? 1 : parseFloat(m[4]);
  if (m[4]?.endsWith("%")) a /= 100;
  if (a <= 0) return null;
  const mix = (v: string) => Math.round(parseFloat(v) * a + 255 * (1 - a));
  return `rgb(${mix(m[1])}, ${mix(m[2])}, ${mix(m[3])})`;
}

/** 剪贴板里的图片文件（截图、从网页复制的图）；没有就是 null */
export function imageFrom(data: DataTransfer): File | null {
  for (const f of Array.from(data.files ?? [])) if (f.type.startsWith("image/")) return f;
  for (const it of Array.from(data.items ?? [])) {
    if (it.kind !== "file" || !it.type.startsWith("image/")) continue;
    const f = it.getAsFile();
    if (f) return f;
  }
  return null;
}

export function gridFromClipboard(data: DataTransfer, doc: Document): string[][] | null {
  return tableFromClipboard(data, doc)?.grid ?? null;
}

/**
 * 同上，带上合并区域和要另存的图片（#36）。keepImages：嵌在网页里、在电脑上的图记进 images 先占位（调用方存成附件后用 fillImages 换掉），
 * 不给就丢掉这种图（网址图片照样写成 ![](网址)）
 */
export function tableFromClipboard(data: DataTransfer, doc: Document, keepImages = false): ClipTable | null {
  const html = data.getData("text/html");
  const plain = (grid: string[][]): ClipTable => ({ grid, merges: [], images: [] });
  // 从我们自己的表格复制的：纯文本里是 Markdown 原文（链接、加粗都在），用它
  if (html && /data-ggt="1"/.test(html) && data.getData("text/plain")) return plain(fromTSV(data.getData("text/plain")));
  if (html && /<table/i.test(html)) {
    const parsed = new (doc.defaultView ?? window).DOMParser().parseFromString(html, "text/html");
    const table = parsed.querySelector("table");
    if (table) {
      const images: string[] = [];
      const t = htmlTableGrid(table, keepImages ? images : undefined);
      if (t.grid.length && t.grid.some((r) => r.length)) return { ...t, images };
    }
  }
  const text = data.getData("text/plain");
  if (!text) return null;
  const lines = text.replace(/\r\n?/g, "\n").trim().split("\n");
  if (lines.length >= 2 && lines[0].includes("|") && isDelimiterRow(lines[1])) {
    const t = parseTable(lines);
    if (t) return plain(t.cells);
  }
  return plain(fromTSV(text));
}

/** HTML 表格按 rowspan / colspan 摊成格子：合并区域左上角放内容、盖住的格子留空，区域另外记下（#36 后续） */
export function htmlTableGrid(table: Element, images?: string[]): { grid: string[][]; merges: Rect[] } {
  const rows = Array.from(table.querySelectorAll("tr")).filter((tr) => tr.closest("table") === table);
  const grid: (string | undefined)[][] = [];
  const merges: Rect[] = [];
  rows.forEach((tr, r) => {
    const line = (grid[r] ??= []);
    let c = 0;
    for (const cell of Array.from(tr.children).filter((e) => e.nodeName === "TD" || e.nodeName === "TH")) {
      while (line[c] !== undefined) c++;
      const num = (name: string) => Math.floor(Number(cell.getAttribute(name) ?? 1));
      const cs = Math.min(Math.max(1, num("colspan") || 1), 100);
      const rsRaw = num("rowspan");
      // rowspan="0"：一直到最后一行
      const rs = Math.min(rsRaw === 0 ? rows.length - r : Math.max(1, rsRaw || 1), rows.length - r);
      const text = htmlCellText(cell, images);
      for (let dr = 0; dr < rs; dr++) for (let dc = 0; dc < cs; dc++) (grid[r + dr] ??= [])[c + dc] = dr || dc ? "" : text;
      if (cs > 1 || rs > 1) merges.push({ r1: r, c1: c, r2: r + rs - 1, c2: c + cs - 1 });
      c += cs;
    }
  });
  return { grid: grid.map((row) => Array.from(row, (v) => v ?? "")), merges };
}

/** 把占位符换成存好的图片链接；没存成的：电脑上的图写回 ![](file:///…)，嵌在网页里的去掉 */
export function fillImages(grid: string[][], images: readonly string[], links: readonly (string | null)[]): string[][] {
  return grid.map((row) =>
    row.map((v) =>
      v.replace(IMG_MARK_RE, (_m, i: string) => {
        const k = Number(i);
        return links[k] ?? (/^file:/i.test(images[k] ?? "") ? mdImage("", images[k]) : "");
      }),
    ),
  );
}

/** 剪贴板图片地址 → 文件：data: 直接解出来；file: 用 localUrl 换成能读的地址（Obsidian 的资源地址）再读。读不到返回 null */
export async function imageSrcToFile(src: string, localUrl?: (fileUrl: string) => string | null): Promise<File | null> {
  try {
    let blob: Blob;
    if (/^data:/i.test(src)) blob = await (await fetch(src)).blob();
    else {
      const url = localUrl?.(src);
      if (!url) return null;
      const res = await fetch(url);
      if (!res.ok) return null;
      blob = await res.blob();
    }
    if (!blob.type.startsWith("image/") && !/^file:/i.test(src)) return null;
    const ext = /\.(png|jpe?g|gif|webp|bmp|svg)$/i.exec(src)?.[1].toLowerCase().replace("jpeg", "jpg") ?? (blob.type.split("/")[1] || "png").replace("jpeg", "jpg").replace(/\+.*$/, "");
    const type = blob.type.startsWith("image/") ? blob.type : `image/${ext === "jpg" ? "jpeg" : ext === "svg" ? "svg+xml" : ext}`;
    return new File([blob], `image.${ext}`, { type });
  } catch {
    return null;
  }
}
