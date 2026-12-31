import { diagSettingDefinitions } from "./diag-host";
import { AbstractInputSuggest, App, Platform, PluginSettingTab, Setting, setIcon, TFile, type SettingDefinition, type SettingDefinitionItem } from "obsidian";
import type { TaskProgressMode } from "./task-progress";
import type { ExportLocation } from "./export-save";
import { DEFAULT_REVIEW_PREFS, type ReviewPrefs } from "./review/core/schedule";
import { STRUCTURES, Structure } from "./layout";
import { COLOR_NAMES, parseNodeColors } from "./markdown";
import { MINDMAP_LIST_ICON } from "./icon";
import { IconPickerModal, storedValue } from "./icon-picker";
import { displayEmoji, iconIdOf, isEmojiValue } from "./icon-value";
import { paletteText, t } from "./i18n";
import { themeIds, themeLabel, type ThemeId } from "./theme";
import { newCustomThemeId, type CustomTheme } from "./custom-theme";
import { ConfirmModal, CustomThemeModal, themeFromBase } from "./custom-theme-modal";
import { THEME_LIST, themeShortLabel, type ThemeName } from "./theme";
import type MindMapPlugin from "./main";
import type { RelArrow, RelShape, RelStroke } from "./model";
import { colorLabel, plainColorLabel, redrawAllCanvases, refreshAllBars, refreshAllMinimaps, refreshAllNodebars, syncAllMarquee, syncAllToolbarAuto, syncNoteHoverPreviewAll, syncNotesExpandedAll, toolIcon } from "./canvas";
import { type ColorKind, createPalette, paintColor, THEME_HIGHLIGHT } from "./color-palette";
import { colorTitle } from "./format-bar-text";
import { colorKey, colorNameIn, type ColorNames, moveColorName, withColorName } from "./color-names";
import { cleanLayout, MENU_ITEMS, type MenuPlace, placeOf } from "./menu-layout";
import { maxHeading } from "./heading-limit";
import { type BarItem, EMBED_TOOLBAR_DEFAULT, encodeLayout, isSep, mergeLayout, moveItem, moveTo, nodebarDefault, sameAsDefault, TOOLBAR_DEFAULT } from "./bar-layout";
import { DEFAULT_SUMMARY_RANGE_STYLE, type SummaryRangeStyle } from "./summary-range";
import type { OutlineDock } from "./outline-dock";
import { normalizeEditCaret, type EditCaretMode } from "./edit-caret";
import { normalizeFoldCount, type FoldCountMode } from "./fold-count";

/** 嵌入的脑图选了「自定义」就用自己那份按钮清单，否则和打开的脑图一样 */
export function embedToolbarLayout(s: MindMapSettings): BarItem[] {
  return s.embedToolbar === "custom" ? mergeLayout(s.embedToolbarLayout, EMBED_TOOLBAR_DEFAULT) : mergeLayout(s.toolbarLayout, TOOLBAR_DEFAULT);
}

const FUNDING_URL = "https://afdian.com/a/jackweigogoga";

export interface MindMapSettings {
  defaultStructure: Structure;
  defaultTheme: ThemeId;
  customThemes: CustomTheme[];
  /** 深于此级别的标题节点，新建子节点时改用列表 */
  maxHeadingLevel: number;
  /** 新文件的列表缩进 */
  indent: "tab" | "2" | "4";
  /** 代码块嵌入的最大高度 */
  codeBlockMaxHeight: number;
  /** 是否接管 ```mindmap 代码块；关掉就只认 ```gogoga-mindmap，把 mindmap 让给 Markmind 等同名插件 */
  claimMindmapBlock: boolean;
  /** .xmind 被别的插件占了的提示已经弹过（只弹一次） */
  xmindTakenNoticed?: boolean;
  /** 重新打开 / 切回脑图时恢复上次的视口和选中 */
  rememberViewport: boolean;
  /** 备注默认展开显示在节点下面（默认关：点图标弹窗看） */
  notesExpanded: boolean;
  /** 鼠标悬停在备注图标上时自动弹出备注窗口（默认关：点击才弹出） */
  noteHoverPreview: boolean;
  /** 展开的备注卡片里显示什么（#31）：全部 / 只显示列表项 / 有序列表 / 无序列表；只管显示，不改文件 */
  noteCardShow: "all" | "list" | "ordered" | "unordered";
  /** 展开的备注：单独一个框，还是和标题连成一张卡片 */
  noteCardStyle: "box" | "card";
  /** 在展开的备注卡片上编辑时编辑框多大：readable = 画布缩小时按原大打开、至少 260×140（默认）；same = 和卡片在屏幕上一样大（#58） */
  noteEditSize: "readable" | "same";
  /** 清单上一级的节点显示任务完成度（默认关） */
  taskProgress: TaskProgressMode;
  /** 完成度放在文字后面还是下面单独一行 */
  taskProgressPos: "end" | "below";
  /** 没单独设线形的关联线画成什么样（#53） */
  relShape: RelShape;
  /** 没单独设的关联线的箭头、线型（#70） */
  relArrow: RelArrow;
  relStroke: RelStroke;
  /** 按层级着色：关 / 跟随 Obsidian 的 H1～H6 标题颜色 / 自定义六色（中心主题对应第一个） */
  levelColors: "off" | "headings" | "custom";
  /** 层级颜色用在哪（#72）：背景和连线 / 文字 / 都用 */
  levelColorTarget: "bg" | "text" | "both";
  /** 自定义的层级颜色（逗号隔开）；跟随标题颜色时，主题没给某级标题设颜色就用这里的 */
  levelPalette: string;
  /** 按 PDF++ 标注颜色给节点画外框 */
  pdfBorder: boolean;
  /** 导出 PNG / SVG / PDF 放哪：每次选择（电脑弹「存储为」、手机弹分享）、跟附件走、和脑图笔记同一个文件夹、指定文件夹 */
  exportLocation: ExportLocation;
  /** 「指定文件夹」用的库内路径 */
  exportFolder: string;
  /** PDF++ 外框的透明度（0 = 原色，越大越淡） */
  pdfBorderFade: number;
  /** 节点文字用的字体（#48）：跟随界面字体 / 跟随正文字体 / 自己填的字体名 */
  mapFont: "interface" | "text" | "custom";
  mapFontName: string;
  /** 编辑备注时旁边实时显示渲染效果（分栏预览，默认关） */
  notePreview: boolean;
  /** 编辑备注时所见即所得：嵌入 Obsidian 的实时预览编辑器（默认开）；关掉是普通输入框 */
  noteLiveEdit: boolean;
  /** 编辑节点文字时，选中一段文字弹出格式栏（默认关） */
  formatBar: boolean;
  /** 选中节点时把它平滑移到画布中间（默认关） */
  centerOnSelect: boolean;
  /** 演示模式：叶子也各占一步 */
  presentLeaves: boolean;
  /** 编辑时始终藏起格式标记（默认关） */
  hideSyntax: boolean;
  /** Markdown 笔记的实时预览里藏起颜色、荧光笔、下划线的 HTML 标签，直接显示效果（默认关） */
  hideTagsInNotes: boolean;
  /** Markdown 笔记的实时预览里选中文字浮出格式栏（默认关，只在电脑上） */
  formatBarInNotes: boolean;
  /** 脑图笔记的实时预览、阅读视图里，带颜色的节点文字铺一层同色淡底（默认关） */
  colorsInNotes: boolean;
  /** 脑图笔记的实时预览里，行尾的 %%…%% 节点标记怎么显示：原样、缩成小圆点、完全隐藏（默认原样） */
  markersInNotes: "show" | "dot" | "hide";
  /** 脑图笔记的 Markdown 视图（实时预览、阅读视图）里，把标题和有子级列表行的折叠/展开按钮常显在最右侧（默认关） */
  noteFoldButtonsRight: boolean;
  /** 悬停在节点右边缘就能调宽度（默认关） */
  widthHandleOnHover: boolean;
  /** 跨分支概要：括号离边界节点远时，开口引一条虚线回到边界节点（默认开） */
  crossGuides: boolean;
  /** 跨分支概要：鼠标停在概要文字或手柄上时，标出括住的节点（默认开；单击选中时总会标） */
  crossHover: boolean;
  /** 概要范围调整手柄样式：括弧端点（默认）/ 范围选框 */
  summaryRangeStyle: SummaryRangeStyle;
  /** 触屏上的折叠按钮：一直显示（默认）/ 只在选中和已折叠时显示 */
  touchToggles: "always" | "selected";
  /** 折叠按钮显示的数量：仅直接下一级子节点（默认）/ 全部子节点（含下级） */
  foldCount: FoldCountMode;
  /** 新建的节点自带名字「主题1」，不写字也留着（默认关） */
  newNodeName: boolean;
  /** 编辑时开头打「1.」就给这组同级编号（默认开：关着时手打的「1.」写进文件是 `- 1. 文字`，Markdown 里显示不对） */
  numberByTyping: boolean;
  /** 勾上的任务（[x]）在脑图里显示删除线（默认关） */
  strikeDoneTasks: boolean;
  /** 编辑时粘贴网页地址，自动抓网页标题粘成 [标题](网址)（默认关） */
  pasteLinkTitle: boolean;
  /** 删除节点 / 图片后，库里没人再用的图片附件移到回收站（默认关） */
  cleanAttachments: boolean;
  /** 复制节点时去掉 %%…%% 标记（默认关） */
  copyPlain: boolean;
  /** 常用文字颜色、荧光笔颜色（逗号隔开） */
  textColors: string;
  highlightColors: string;
  /** 展开备注的最大高度（像素，随节点字号缩放） */
  noteMaxHeight: number;
  /** 展开备注的最大宽度（像素，随节点字号缩放）；单条拖过大小的不受它限制 */
  noteMaxWidth: number;
  /** 备注窗口、展开的备注卡片里文字的字号（像素，默认 13） */
  noteFontSize: number;
  /** 图片拖动调整的最大宽度（像素）：文件里写了更宽的也按它显示 */
  imageMaxWidth: number;
  /** 没设宽度的图片默认显示多宽（像素，高度最多是它的 3/4；中心主题里是它的 4/3） */
  imageThumbWidth: number;
  /** 节点里表格的最大宽度、高度（像素，随节点字号缩放）：超出的在节点里滚动 */
  tableMaxWidth: number;
  tableMaxHeight: number;
  /** 查看备注弹窗的默认尺寸（设置里填，老版本拖出来的也在这）；单条备注拖过的记在文件状态里（state.ts 的 pw/ph），没有就按内容自适应 */
  notePopoverSize?: { w: number; h: number };
  /** 嵌入的脑图上次的缩放（#36）：键是「所在笔记|脑图文件#子路径」，最多记 300 个。1.22.1 起换了键名：以前的 embedZoom 混进了图自己适应画布时的缩放（#77），升级时丢掉 */
  embedZooms?: Record<string, number>;
  /** 嵌入的脑图上次停的位置（#90，embedView 选 last 时才记、才用）：键是「所在笔记|脑图文件#子路径」或「所在笔记:#代码块序号」（兼容旧版「所在笔记:代码块开头行号」），最多记 300 个 */
  embedViews?: Record<string, { tx: number; ty: number; k: number; cw?: number; ch?: number }>;
  /** 脑图视图是否显示大纲面板 */
  outlineOpen: boolean;
  /** 大纲面板里的标题换行显示全文（默认一行，放不下就省略） */
  outlineWrap: boolean;
  /** 大纲面板的缩进竖线（像 Obsidian 自带大纲那样，每级上级的箭头下面画一条线） */
  outlineGuides: boolean;
  /** 大纲面板的折叠同步到脑图（以前的做法）；默认大纲自己折叠 */
  outlineFoldSync: boolean;
  /** 脑图里大纲面板的宽度（px），拖右边框改，所有脑图共用（zhiqiang 2026-12-09） */
  outlineWidth: number;
  /** 大纲面板在脑图的左边还是右边：点面板上的按钮换，所有脑图共用，设置页没有这一项 */
  outlineSide: "left" | "right";
  /** 大纲面板停靠位置：view 在脑图视图内（左右边见 outlineSide）；sidebar 在 Obsidian 侧边栏独立标签页（#104） */
  outlineDock: OutlineDock;
  /** 点大纲定位节点：居中（默认，以前的做法），或按分支方向靠边（zhiqiang 2026-12-09） */
  outlineReveal: "center" | "edge";
  /** 大纲面板的配色（gogoga德米安 2026-12-10）：不上色 / 按主题标题样式（第几层用 H几）/ 按脑图分支颜色 */
  outlineColors: "off" | "heading" | "branch";
  /**
   * 写进 frontmatter `icon` 属性的值，让文件列表显示图标。
   * Notebook Navigator、Iconize 等都读这个属性；留空则不写。
   * 默认是插件自带的 lucide:mindmap-tree；也支持 Lucide 图标名（lucide:network）或 emoji（🧠）。
   */
  listIcon: string;
  /** 工具栏位置：上下为水平条，左右为垂直条 */
  toolbarPosition: ToolbarPosition;
  /** 主工具栏收起着（#61），所有脑图一起 */
  toolbarHidden: boolean;
  /** 主工具栏自动收起：平时只留小把手，鼠标靠近才出来 */
  toolbarAutoHide: boolean;
  /** 浮动工具栏拖到了哪（占画布的比例）；null 是没拖过，按 barPlacement */
  nodebarPos: { x: number; y: number } | null;
  /** 画布左上角显示导图标题（文件名），点一下就能改名（默认关，B 站落尘-书生） */
  inlineTitle: boolean;
  /** 选中节点时显示浮动工具栏 */
  showNodebar: boolean;
  /** 浮动工具栏、格式栏放在哪：节点（选中的字）上方 / 下方 / 固定在画布顶部 */
  barPlacement: "above" | "below" | "top";
  /** 禅模式时一起收起 Obsidian 的侧栏、标签栏、状态栏 */
  zenHideObsidian: boolean;
  /** 浮动工具栏、主工具栏的按钮顺序和显示（bar-layout.ts）；空数组 = 默认 */
  nodebarLayout: string[];
  toolbarLayout: string[];
  /** 浮动工具栏里的节点颜色（逗号隔开的颜色名或 #色值） */
  nodeColors: string;
  /** 节点颜色、常用文字颜色的名字（「核心观点」之类）：按颜色值（小写）对应，见 color-names.ts；笔记里只存颜色 */
  colorNames: ColorNames;
  /** 画布右上角的颜色图例：这张图用到的、起了名字的节点颜色 */
  colorLegend: boolean;
  /** 颜色下拉记住的：上次用的文字颜色、荧光笔（色条上那个），三种颜色各自最近使用的（color-palette.ts） */
  colorMemory: { last: Partial<Record<"text" | "bg" | "node", string>>; recent: Partial<Record<"text" | "bg" | "node", string[]>> };
  /** 滚轮行为：pan 平移（Cmd/Ctrl+滚轮缩放），zoom 直接缩放（Shift+滚轮平移） */
  wheelAction: "pan" | "zoom";
  /** 左下角的缩略图 */
  minimap: "auto" | "always" | "never";
  /** 大图优化：节点很多时只给视口附近的节点建 DOM */
  virtualize: boolean;
  /** 左键拖空白处：pan 平移（Shift+拖框选），select 框选（右键或中键拖平移，XMind 的习惯） */
  leftDrag: "pan" | "select";
  /** 进入编辑节点时：select 全选文字（打字直接替换），end 光标放在末尾，start 光标放在开头，click 光标放在点击的位置 */
  editCaret: EditCaretMode;
  /** 手机、平板上编辑节点时按回车（键盘的回车 / 发送键）：换行（默认），或者确认（B 站反馈：手机键盘没有 Shift，回车确认就没法换行） */
  mobileEnter: "newline" | "commit";
  /** 编辑节点时自动配对引号、括号、书名号（#55，默认关） */
  autoPair: boolean;
  /** 拆成子节点：原来的文字留着（默认）；关掉时整个节点拆分就由拆出来的几段代替，只拆选中的文字就把选中的那段去掉 */
  splitKeepOriginal: boolean;
  /** 多行节点中间的空行留着（默认关：保存时抹掉空行） */
  keepBlankLines: boolean;
  /** 保留节点开头结尾的空格（默认关）：文件里写成 &nbsp;，编辑框里是普通空格 */
  keepEdgeSpaces: boolean;
  /** 拆成子节点：拆分符号（标点、序号）留在每段里（默认不留） */
  splitKeepDelims: boolean;
  /** 自定义拆分方式：每行「名称：符号」 */
  customSplits: string;
  /** 点节点、备注里的笔记链接时在哪里打开（⌘ / ⌘⌥ 点照 Obsidian 的习惯，不看这个） */
  linkOpen: "current" | "tab" | "split";
  /** 在右侧分屏打开链接后，焦点放到打开的笔记上（默认关：留在脑图上，方便接着加节点） */
  linkFocusNote: boolean;
  /** 点链接时，链到的笔记已经在别的标签页、分屏里开着：直接跳到那里（脑图里选中对应节点），不再开一个（默认关） */
  linkReuseOpen: boolean;
  /** 从脑图新建的链接笔记放在哪：跟随 Obsidian 的新文件位置 / 脑图所在文件夹 / 脑图旁边和它同名的文件夹 / 指定文件夹 */
  newNoteFolder: "default" | "map" | "mapSub" | "custom";
  /** 新建思维导图放在哪：跟随 Obsidian 的新文件位置 / 当前文件所在的文件夹 / 指定文件夹（B 站爆炸的沙雕） */
  newMapFolder: "default" | "current" | "custom";
  /** newMapFolder 是 custom 时的文件夹路径 */
  newMapFolderPath: string;
  /** newNoteFolder 是 custom 时的文件夹路径 */
  newNoteFolderPath: string;
  /** 节点拖到空白处变成自由主题（默认关：拖到空白处是取消） */
  dragToFloat: boolean;
  /** 没有记住的视口时打开脑图：fit 适应画布，center 中心主题 100% */
  openView: "fit" | "center";
  /** 同一文件的脑图和 Markdown 同时显示时，选中和光标互相跟随（默认关） */
  syncSplit: boolean;
  /** 分屏对照（还没分屏、要新分一屏时）脑图放在哪边：右边（默认）/ 左边 */
  splitMapSide: "right" | "left";
  /** Markdown 视图右上角的「分屏对照」按钮：只在脑图笔记上（默认）/ 所有笔记 / 不显示；旁边已经显示着这篇的脑图时藏起来 */
  markdownSideButton: "mindmap" | "all" | "off";
  /** 白板卡片里的脑图笔记：画成脑图，还是照 Obsidian 原样显示 Markdown（#68） */
  canvasCardAs: "mindmap" | "markdown";
  /** 按住 Ctrl / ⌘ 悬停链接时，预览里的脑图笔记：画成脑图，还是照 Obsidian 原样显示 Markdown（#74） */
  hoverPreviewAs: "mindmap" | "markdown";
  /** 笔记里 ![[脑图笔记]] 的嵌入：画成脑图，还是照 Obsidian 原样嵌入 Markdown（#74）。.xmind 文件不受影响 */
  embedAs: "mindmap" | "markdown";
  /** 分屏联动定位到折叠着的节点时，把它展开（会改文件里的 %%fold%%，默认关） */
  followExpand: boolean;
  /** Markdown 跟着脑图折叠：编辑器和阅读视图里对应的节点按脑图的折叠状态折起来（默认关） */
  foldFollow: boolean;
  /** 间隔复习的选项（照 Anki 的牌组选项） */
  review: ReviewPrefs;
  /** 有到期题的节点右上角标小绿点（默认开） */
  reviewDueDots: boolean;
  /** 复习时顶栏显示计时（默认关，Anki 默认也不显示） */
  reviewTimer: boolean;
  /** 卡片上方显示题目在脑图里的路径（默认开） */
  reviewCrumb: boolean;
  /** 自定义标记（设置里原样存用户填的文字，用时再解析） */
  customMarkers: string;
  customMarkersExclusive: boolean;
  /** 答案标记（背诵模式遮住、复习时当答案），默认 🙈；🙈 一直认 */
  answerMarker: string;
  /** 背诵模式下加粗也遮住，复习时加粗也出填空卡（默认关：加粗多半只是强调） */
  reciteBold: boolean;
  /** 背诵模式只留标点：节点文字按标点切开，每段遮成横线，点一段揭开一段（只改显示） */
  recitePunct: boolean;
  /** 节点右键菜单各项放哪一层：只存和默认不一样的（见 menu-layout.ts） */
  menuLayout: Record<string, MenuPlace>;
  /** 切换成脑图时往 frontmatter 写 mindmap: true，以后都用脑图打开；关掉则只换当前显示 */
  rememberView: boolean;
  /** 更新后右下角提示「已更新到 x.y.z」，带「查看更新内容」按钮（whatsnew.ts） */
  whatsNew: boolean;
  /** 上次提示过 / 看过的版本 */
  lastSeenVersion?: string;
  /** 新建脑图用的模板笔记路径；留空用内置的「主题 1/2/3」 */
  newFileTemplate: string;
  /** 编辑器里切换笔记时，旁边的脑图跟着显示那篇（默认关） */
  followActiveNote: boolean;
  /** 节点间距、节点字号的百分比，100 为主题原样 */
  spacingScale: number;
  fontScale: number;
  /** 中心主题始终用文件名，唯一的一级标题也只当第一级分支（默认关：一级标题就是中心主题） */
  fileNameAsRoot: boolean;
  /** 中心主题是一级标题、而且和文件名一样时，在脑图里改中心主题，笔记跟着改名（默认开：新建的图标题和文件名一样） */
  renameWithRoot: boolean;
  /** 笔记的脑图只把标题当节点，列表都算标题的备注（代码块里的脑图不受影响） */
  headingsOnly: boolean;
  /** 新建的、空白的脑图写成标题还是列表；有了节点就跟着已有的走 */
  newMapFormat: "heading" | "list";
  /** 列表项下的备注写成引用块：每行前加 > 写回，读的时候去掉一层（默认关） */
  quoteListNotes: boolean;
  /** 嵌入的脑图的工具栏：full 和打开的脑图一样；custom 按 embedToolbarLayout 摆（以前的 autohide 拆成了下面的开关） */
  embedToolbar: "full" | "custom";
  /**
   * 嵌入的脑图的工具栏自动隐藏：鼠标移到脑图上、或焦点在脑图里才显示，完整 / 自定义都能配（#75）。
   * 1.20 以前是 embedToolbar 的第三个选项，阅读模式下一直不显示
   */
  embedBarAutoHide: boolean;
  /** 笔记里嵌入的脑图上滚动鼠标滚轮：click 先点一下脑图才拿来平移（默认，没点过时滚页面），always 直接平移脑图（原来的） */
  embedWheel: "click" | "always";
  /** 嵌入的脑图打开时：fit 适应画布、居中（默认，原来的做法）；last 停在上次拖到、缩放到的位置（#90） */
  embedView: "fit" | "last";
  /** 嵌入的脑图选「自定义」时显示哪些按钮、什么顺序（空数组 = 默认：只留「打开 / 编辑」） */
  embedToolbarLayout: string[];
}

export type ToolbarPosition = "bottom" | "top" | "left" | "right";
export interface SavedViewport {
  tx: number;
  ty: number;
  k: number;
  /** 记下时画布的宽高（旧数据没有） */
  cw?: number;
  ch?: number;
  /** 选中节点的路径 */
  sel: string | null;
  /** 最后一次记录的时间，超出 50 个时淘汰最旧的 */
  at: number;
}
/** label 用 getter：设置页打开时才查字典，跟随界面语言 */
export const TOOLBAR_POSITIONS: { id: ToolbarPosition; readonly label: string }[] = [
  { id: "bottom", get label() { return t("toolbarPos.bottom"); } },
  { id: "top", get label() { return t("toolbarPos.top"); } },
  { id: "left", get label() { return t("toolbarPos.left"); } },
  { id: "right", get label() { return t("toolbarPos.right"); } },
];

/** 默认三种常用颜色：红、蓝、绿；荧光笔带一点透明，暗色主题下浅色文字也看得清 */
/** 默认的节点颜色：内置九种，跟着主题和暗色模式变 */
export const DEFAULT_NODE_COLORS = COLOR_NAMES.join(", ");
export const DEFAULT_TEXT_COLORS = "#e03e3e, #2f80ed, #27ae60";
export const DEFAULT_LEVEL_COLORS = "#e03e3e, #d9730d, #dfab01, #0f7b6c, #0b6e99, #6940a5";
export const DEFAULT_HIGHLIGHT_COLORS = "#ffd43b99, #69db7c99, #ff8fab99";

export const DEFAULT_SETTINGS: MindMapSettings = {
  defaultStructure: "logic-right",
  defaultTheme: "snow",
  maxHeadingLevel: 3,
  indent: "tab",
  codeBlockMaxHeight: 600,
  claimMindmapBlock: true,
  rememberViewport: true,
  outlineOpen: false,
  outlineWrap: false,
  outlineGuides: true,
  outlineFoldSync: false,
  outlineWidth: 260,
  outlineSide: "left",
  outlineDock: "view",
  outlineReveal: "center",
  outlineColors: "off",
  toolbarPosition: "bottom",
  toolbarHidden: false,
  toolbarAutoHide: false,
  nodebarPos: null,
  inlineTitle: false,
  showNodebar: true,
  barPlacement: "above",
  zenHideObsidian: true,
  nodebarLayout: [],
  toolbarLayout: [],
  nodeColors: DEFAULT_NODE_COLORS,
  colorNames: { node: {}, text: {} },
  colorLegend: false,
  colorMemory: { last: {}, recent: {} },
  wheelAction: "pan",
  minimap: "auto",
  virtualize: true,
  leftDrag: "pan",
  editCaret: "select",
  mobileEnter: "newline",
  autoPair: false,
  splitKeepOriginal: true,
  keepBlankLines: false,
  keepEdgeSpaces: false,
  splitKeepDelims: false,
  customSplits: "",
  linkOpen: "current",
  linkFocusNote: false,
  linkReuseOpen: false,
  newNoteFolder: "default",
  newNoteFolderPath: "",
  newMapFolder: "default",
  newMapFolderPath: "",
  dragToFloat: false,
  openView: "fit",
  syncSplit: false,
  splitMapSide: "right",
  markdownSideButton: "mindmap",
  canvasCardAs: "mindmap",
  hoverPreviewAs: "mindmap",
  embedAs: "mindmap",
  followExpand: false,
  foldFollow: false,
  review: { ...DEFAULT_REVIEW_PREFS },
  reviewDueDots: true,
  reviewTimer: false,
  reviewCrumb: true,
  customMarkers: "",
  customMarkersExclusive: false,
  answerMarker: "🙈",
  reciteBold: false,
  recitePunct: false,
  menuLayout: {},
  rememberView: true,
  whatsNew: true,
  newFileTemplate: "",
  embedToolbar: "full",
  embedBarAutoHide: false,
  embedWheel: "click",
  embedView: "fit",
  embedToolbarLayout: [],
  fileNameAsRoot: false,
  renameWithRoot: true,
  headingsOnly: false,
  newMapFormat: "heading",
  quoteListNotes: false,
  followActiveNote: false,
  spacingScale: 100,
  fontScale: 100,
  notesExpanded: false,
  noteHoverPreview: false,
  noteCardStyle: "box",
  noteCardShow: "all",
  noteEditSize: "readable",
  taskProgress: "off",
  taskProgressPos: "end",
  relShape: "curve",
  relArrow: "end",
  relStroke: "dashed",
  levelColors: "off",
  levelColorTarget: "bg",
  levelPalette: DEFAULT_LEVEL_COLORS,
  pdfBorder: false,
  exportLocation: "ask",
  exportFolder: "",
  pdfBorderFade: 30,
  mapFont: "interface",
  mapFontName: "",
  notePreview: false,
  noteLiveEdit: true,
  formatBar: false,
  copyPlain: false,
  pasteLinkTitle: false,
  cleanAttachments: false,
  centerOnSelect: false,
  presentLeaves: false,
  hideSyntax: false,
  hideTagsInNotes: false,
  formatBarInNotes: false,
  colorsInNotes: false,
  markersInNotes: "show",
  noteFoldButtonsRight: false,
  widthHandleOnHover: false,
  crossGuides: true,
  crossHover: true,
  summaryRangeStyle: DEFAULT_SUMMARY_RANGE_STYLE,
  touchToggles: "always",
  foldCount: "children",
  newNodeName: false,
  numberByTyping: true,
  strikeDoneTasks: false,
  textColors: DEFAULT_TEXT_COLORS,
  highlightColors: DEFAULT_HIGHLIGHT_COLORS,
  noteMaxHeight: 240,
  noteMaxWidth: 320,
  noteFontSize: 13,
  imageMaxWidth: 800,
  imageThumbWidth: 240,
  tableMaxWidth: 640,
  tableMaxHeight: 480,
  customThemes: [],
  listIcon: MINDMAP_LIST_ICON,
};

export function indentString(s: MindMapSettings["indent"]): string {
  return s === "tab" ? "\t" : " ".repeat(Number(s));
}

/**
 * Obsidian 1.13 起有声明式设置：插件给一份清单，Obsidian 来画，设置项进全局的设置搜索。
 * 更早的版本没有，就按同一份清单自己逐项画（renderFallback），不维护两份
 */
function declarative(): boolean {
  return "getControlValue" in PluginSettingTab.prototype;
}

type Key = keyof MindMapSettings;
/** 下拉框只认字符串，这几项存的是数字 */
const NUMBER_DROPDOWNS = new Set<string>(["maxHeadingLevel"]);

export class MindMapSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: MindMapPlugin,
  ) {
    super(app, plugin);
  }

  display(): void {
    if (declarative()) {
      super.display();
      return;
    }
    this.containerEl.empty();
    renderFallback(this.containerEl, this.getSettingDefinitions(), this);
  }

  /**
   * 列表变了（自定义主题增删）之后重画。新版用 update()：重新取清单、刷新搜索、只重画当前这一页，
   * 人还停在子页面里；display() 会把子页面画空。旧版没有 update()，整页重画
   */
  refresh(): void {
    const tab = this as unknown as { update?: () => void };
    if (declarative() && typeof tab.update === "function") tab.update();
    else this.display();
  }

  getControlValue(key: string): unknown {
    const v = (this.plugin.settings as unknown as Record<string, unknown>)[key];
    if (key === "editCaret") return normalizeEditCaret(v);
    if (key === "foldCount") return normalizeFoldCount(v);
    return NUMBER_DROPDOWNS.has(key) ? String(v) : v;
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    const settings = this.plugin.settings as unknown as Record<string, unknown>;
    settings[key] = NUMBER_DROPDOWNS.has(key)
      ? Number(value)
      : key === "editCaret"
        ? normalizeEditCaret(value)
        : key === "foldCount"
          ? normalizeFoldCount(value)
          : value;
    if (key === "rememberViewport" && !value) this.plugin.viewports.clear();
    await this.plugin.saveSettings();
    this.afterChange(key as Key, settings[key]);
  }

  /** 改完要立刻生效的设置：重排、重画、挪工具栏…… */
  private afterChange(key: Key, value: unknown): void {
    const p = this.plugin;
    switch (key) {
      // 标题的最深级别也在这：开着的脑图新建节点马上按新的级别写（以前要重开）
      case "fileNameAsRoot":
      case "headingsOnly":
      case "quoteListNotes":
      case "maxHeadingLevel":
      case "newMapFormat":
        return p.reloadMaps();
      case "leftDrag":
        return syncAllMarquee();
      case "notesExpanded":
        return syncNotesExpandedAll();
      case "noteHoverPreview":
        return syncNoteHoverPreviewAll();
      case "markdownSideButton":
        return p.syncMapButtons();
      case "canvasCardAs":
        return p.refreshCanvasCards();
      case "embedAs":
        return p.refreshEmbeds();
      case "noteCardShow":
      case "noteCardStyle":
      case "taskProgress":
      case "taskProgressPos":
      case "relShape":
      case "relArrow":
      case "relStroke":
      case "crossGuides":
      case "crossHover":
      case "summaryRangeStyle":
      case "levelColors":
      case "levelColorTarget":
      case "pdfBorder":
        p.resetNodeDecor();
        return redrawAllCanvases();
      case "mapFont":
      case "mapFontName":
        return p.applyDisplayScale();
      case "toolbarPosition":
        return p.applyToolbarPosition();
      case "inlineTitle":
        return p.applyInlineTitle();
      case "toolbarAutoHide":
        return syncAllToolbarAuto();
      case "showNodebar":
        return refreshAllNodebars();
      case "barPlacement":
        // 换了位置的设置：拖过的不再算数
        void p.setNodebarPos(null);
        return redrawAllCanvases();
      case "minimap":
      case "colorLegend":
        return refreshAllMinimaps();
      case "virtualize":
      case "foldCount":
        return redrawAllCanvases();
      case "embedToolbar":
        p.applyEmbedToolbar();
        refreshAllBars();
        // 选不选「自定义」决定这一页下面列不列按钮
        this.refresh();
        return;
      case "embedBarAutoHide":
      case "outlineGuides":
      case "outlineColors":
      case "touchToggles":
        return p.applyEmbedToolbar();
      case "outlineWrap":
        p.applyEmbedToolbar();
        p.refreshOutlines();
        return;
      case "outlineFoldSync":
        p.refreshOutlines();
        return;
      case "customMarkers":
      case "customMarkersExclusive":
      case "answerMarker":
        return p.applyCustomMarkers();
      case "reciteBold":
      case "recitePunct":
        return p.applyReciteOpts();
      case "syncSplit":
        return p.updateSplitSyncButtons();
      case "strikeDoneTasks":
        return p.applyDisplayScale(false);
      case "hideTagsInNotes":
      case "formatBarInNotes":
      case "colorsInNotes":
      case "markersInNotes":
        return p.applyNoteTags();
      case "noteFoldButtonsRight":
        p.applyEmbedToolbar();
        return p.applyNoteTags();
      case "reviewDueDots":
      case "reviewTimer":
      case "reviewCrumb":
        p.review?.changed();
        return;
      case "foldFollow":
        if (value) p.syncFolds();
        return;
      default:
        return;
    }
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const toggle = (key: Key, name: string, desc: string, aliases?: string[]): SettingDefinition => ({ name, desc, aliases, control: { type: "toggle", key } });
    const dropdown = (key: Key, name: string, desc: string, options: Record<string, string>, aliases?: string[]): SettingDefinition => ({
      name,
      desc,
      aliases,
      control: { type: "dropdown", key, options },
    });
    const text = (key: Key, name: string, desc: string, placeholder: string, aliases?: string[]): SettingDefinition => ({
      name,
      desc,
      aliases,
      control: { type: "text", key, placeholder },
    });
    const group = (heading: string, items: SettingDefinition[]): SettingDefinitionItem => ({ type: "group", heading, items });
    /** 子页面：入口页一行一个，desc 说里面有什么；displayValue 让人不点进去也看得到当前状态 */
    const page = (name: string, desc: string, items: SettingDefinitionItem[], displayValue?: () => string): SettingDefinitionItem => ({
      type: "page",
      name,
      desc,
      items,
      displayValue,
    });
    const settings = this.plugin.settings;

    return [
      page(
        t("settings.group.open"),
        t("settings.page.open"),
        [
          dropdown("openView", t("settings.openView.name"), t("settings.openView.desc"), { fit: t("settings.openView.fit"), center: t("settings.openView.center") }),
          toggle("rememberViewport", t("settings.rememberViewport.name"), t("settings.rememberViewport.desc")),
          toggle("rememberView", t("settings.rememberView.name"), t("settings.rememberView.desc")),
          dropdown("minimap", t("settings.minimap.name"), t("settings.minimap.desc"), { auto: t("settings.minimap.auto"), always: t("settings.minimap.always"), never: t("settings.minimap.never") }, ["minimap", "overview", "缩略图", "导航", "全局"]),
          toggle("virtualize", t("settings.virtualize.name"), t("settings.virtualize.desc"), ["performance", "性能", "卡", "慢", "大图", "large"]),
          toggle("whatsNew", t("settings.whatsNew.name"), t("settings.whatsNew.desc"), ["update", "changelog", "更新", "新功能"]),
          dropdown("touchToggles", t("settings.touchToggles.name"), t("settings.touchToggles.desc"), { always: t("settings.touchToggles.always"), selected: t("settings.touchToggles.selected") }, ["fold", "折叠", "按钮", "touch", "手机", "平板"]),
          dropdown(
            "foldCount",
            t("settings.foldCount.name"),
            t("settings.foldCount.desc"),
            { children: t("settings.foldCount.children"), descendants: t("settings.foldCount.descendants") },
            ["fold", "collapse", "count", "total", "descendants", "折叠", "计数", "数量", "总节点数", "子节点"],
          ),
          dropdown("defaultStructure", t("settings.structure.name"), t("settings.structure.desc"), Object.fromEntries(STRUCTURES.map((x) => [x.id, x.label])), ["layout", "布局"]),
          dropdown("defaultTheme", t("settings.theme.name"), t("settings.theme.desc"), Object.fromEntries(themeIds().map((id) => [id, themeLabel(id)])), ["style", "风格", "配色"]),
          this.scaleSetting("spacingScale", t("settings.spacing.name"), t("settings.spacing.desc"), 25, 300),
          this.scaleSetting("fontScale", t("settings.fontScale.name"), t("settings.fontScale.desc"), 70, 150),
          dropdown("mapFont", t("settings.mapFont.name"), t("settings.mapFont.desc"), { interface: t("settings.mapFont.interface"), text: t("settings.mapFont.text"), custom: t("settings.mapFont.custom") }, ["font", "字体", "typeface"]),
          text("mapFontName", t("settings.mapFontName.name"), t("settings.mapFontName.desc"), "LXGW WenKai", ["font", "字体"]),
          this.sizeSetting("imageThumbWidth", t("settings.imageThumbWidth.name"), t("settings.imageThumbWidth.desc"), 120, 800, t("settings.resetImageThumb")),
          this.sizeSetting("imageMaxWidth", t("settings.imageMaxWidth.name"), t("settings.imageMaxWidth.desc"), 400, 2000, t("settings.resetImageMax")),
          dropdown(
            "taskProgress",
            t("settings.taskProgress.name"),
            t("settings.taskProgress.desc"),
            { off: t("settings.taskProgress.off"), percent: t("settings.taskProgress.percent"), count: t("settings.taskProgress.count"), both: t("settings.taskProgress.both") },
            ["task", "todo", "checkbox", "progress", "任务", "清单", "待办", "进度", "完成"],
          ),
          dropdown(
            "taskProgressPos",
            t("settings.taskProgressPos.name"),
            t("settings.taskProgressPos.desc"),
            { end: t("settings.taskProgressPos.end"), below: t("settings.taskProgressPos.below") },
            ["task", "progress", "任务", "进度", "位置", "下方"],
          ),
          dropdown("relShape", t("settings.relShape.name"), t("settings.relShape.desc"), { curve: t("edge.curve"), straight: t("edge.straight"), elbow: t("edge.elbow") }, ["relationship", "关联线", "直线", "line"]),
          dropdown("relArrow", t("settings.relArrow.name"), t("settings.relArrow.desc"), { end: t("rel.arrow.end"), both: t("rel.arrow.both"), none: t("rel.arrow.none") }, ["relationship", "关联线", "箭头", "arrow"]),
          dropdown("relStroke", t("settings.relStroke.name"), t("settings.relStroke.desc"), { dashed: t("rel.stroke.dashed"), solid: t("rel.stroke.solid") }, ["relationship", "关联线", "实线", "虚线", "solid", "dashed"]),
          dropdown(
            "levelColors",
            t("settings.levelColors.name"),
            t("settings.levelColors.desc"),
            { off: t("settings.levelColors.off"), headings: t("settings.levelColors.headings"), custom: t("settings.levelColors.custom") },
            ["level", "depth", "heading", "层级", "标题颜色", "配色", "着色"],
          ),
          dropdown(
            "levelColorTarget",
            t("settings.levelColorTarget.name"),
            t("settings.levelColorTarget.desc"),
            { bg: t("settings.levelColorTarget.bg"), text: t("settings.levelColorTarget.text"), both: t("settings.levelColorTarget.both") },
            ["level", "层级", "文字颜色", "text color", "标题颜色", "着色"],
          ),
          this.colorListSetting("levelPalette", "text", t("settings.levelPalette.name"), t("settings.levelPalette.desc"), ["level", "层级", "配色"]),
          toggle("pdfBorder", t("settings.pdfBorder.name"), t("settings.pdfBorder.desc"), ["pdf", "pdf++", "标注", "外框", "颜色"]),
          this.sliderWithReset("pdfBorderFade", t("settings.pdfBorderFade.name"), t("settings.pdfBorderFade.desc"), 0, 90, 5, 30, t("settings.reset"), () => {
            this.plugin.resetNodeDecor();
            redrawAllCanvases();
          }),
        ],
        () => STRUCTURES.find((x) => x.id === settings.defaultStructure)?.label ?? "",
      ),
      page(t("settings.group.edit"), t("settings.page.edit"), [
        dropdown(
          "editCaret",
          t("settings.editCaret.name"),
          t("settings.editCaret.desc"),
          {
            select: t("settings.editCaret.select"),
            end: t("settings.editCaret.end"),
            start: t("settings.editCaret.start"),
            click: t("settings.editCaret.click"),
          },
          ["cursor", "caret", "start", "home", "click", "callout", "relationship", "光标", "开头", "末尾", "点击", "大纲", "标注", "关联线"],
        ),
        dropdown("mobileEnter", t("settings.mobileEnter.name"), t("settings.mobileEnter.desc"), { newline: t("settings.mobileEnter.newline"), commit: t("settings.mobileEnter.commit") }, ["enter", "return", "回车", "换行", "发送", "手机", "phone", "mobile"]),
        toggle("autoPair", t("settings.autoPair.name"), t("settings.autoPair.desc"), ["pair", "bracket", "quote", "配对", "括号", "引号", "书名号", "Easy Typing"]),
        toggle("keepBlankLines", t("settings.keepBlankLines.name"), t("settings.keepBlankLines.desc"), ["blank line", "空行", "换行", "多行"]),
        toggle("keepEdgeSpaces", t("settings.keepEdgeSpaces.name"), t("settings.keepEdgeSpaces.desc"), ["space", "空格", "nbsp", "缩进", "开头", "结尾"]),
        toggle("splitKeepOriginal", t("settings.splitKeepOriginal.name"), t("settings.splitKeepOriginal.desc"), ["split", "拆分", "拆成子节点"]),
        toggle("splitKeepDelims", t("settings.splitKeepDelims.name"), t("settings.splitKeepDelims.desc"), ["split", "拆分", "标点", "序号"]),
        {
          name: t("settings.customSplits.name"),
          desc: t("settings.customSplits.desc"),
          aliases: ["split", "拆分", "自定义"],
          render: (setting) => {
            setting.addTextArea((ta) => {
              ta.setPlaceholder(t("settings.customSplits.placeholder"))
                .setValue(this.plugin.settings.customSplits)
                .onChange(async (v) => {
                  this.plugin.settings.customSplits = v;
                  await this.plugin.saveSettings();
                });
              ta.inputEl.rows = 4;
            });
          },
        },
        dropdown("linkOpen", t("settings.linkOpen.name"), t("settings.linkOpen.desc"), { current: t("settings.linkOpen.current"), tab: t("settings.linkOpen.tab"), split: t("settings.linkOpen.split") }, ["link", "链接", "分屏", "split", "打开"]),
        toggle("linkFocusNote", t("settings.linkFocusNote.name"), t("settings.linkFocusNote.desc"), ["focus", "焦点", "分屏", "split"]),
        toggle("linkReuseOpen", t("settings.linkReuseOpen.name"), t("settings.linkReuseOpen.desc"), ["link", "链接", "分屏", "split", "跳转", "已经打开"]),
        dropdown("newNoteFolder", t("settings.newNoteFolder.name"), t("settings.newNoteFolder.desc"), { default: t("settings.newNoteFolder.default"), map: t("settings.newNoteFolder.map"), mapSub: t("settings.newNoteFolder.mapSub"), custom: t("settings.newNoteFolder.custom") }, ["folder", "文件夹", "新建", "位置", "存放"]),
        text("newNoteFolderPath", t("settings.newNoteFolderPath.name"), t("settings.newNoteFolderPath.desc"), t("settings.newNoteFolderPath.placeholder"), ["folder", "文件夹", "路径"]),
        dropdown("wheelAction", t("settings.wheel.name"), t("settings.wheel.desc"), { pan: t("settings.wheel.pan"), zoom: t("settings.wheel.zoom") }, ["scroll", "滚动", "缩放"]),
        dropdown("embedWheel", t("settings.embedWheel.name"), t("settings.embedWheel.desc"), { click: t("settings.embedWheel.click"), always: t("settings.embedWheel.always") }, ["embed", "嵌入", "滚轮", "scroll", "锁定"]),
        dropdown("embedView", t("settings.embedView.name"), t("settings.embedView.desc"), { fit: t("settings.embedView.fit"), last: t("settings.embedView.last") }, ["embed", "嵌入", "居中", "位置", "center", "position", "记住"]),
        dropdown("leftDrag", t("settings.leftDrag.name"), t("settings.leftDrag.desc"), { pan: t("settings.leftDrag.pan"), select: t("settings.leftDrag.select") }, ["marquee", "框选", "平移"]),
        toggle("dragToFloat", t("settings.dragToFloat.name"), t("settings.dragToFloat.desc")),
        toggle("centerOnSelect", t("settings.centerOnSelect.name"), t("settings.centerOnSelect.desc"), ["center", "居中", "跟随"]),
        toggle("presentLeaves", t("settings.presentLeaves.name"), t("settings.presentLeaves.desc"), ["present", "演示", "幻灯片", "slides"]),
        toggle("hideSyntax", t("settings.hideSyntax.name"), t("settings.hideSyntax.desc"), ["markdown", "bold", "加粗", "荧光笔", "源码"]),
        toggle("widthHandleOnHover", t("settings.widthHandleOnHover.name"), t("settings.widthHandleOnHover.desc"), ["width", "宽度", "手柄"]),
        toggle("crossGuides", t("settings.crossGuides.name"), t("settings.crossGuides.desc"), ["summary", "概要", "跨分支", "虚线", "括号"]),
        toggle("crossHover", t("settings.crossHover.name"), t("settings.crossHover.desc"), ["summary", "概要", "跨分支", "悬停", "高亮", "括号"]),
        dropdown(
          "summaryRangeStyle",
          t("settings.summaryRangeStyle.name"),
          t("settings.summaryRangeStyle.desc"),
          { brace: t("settings.summaryRangeStyle.brace"), frame: t("settings.summaryRangeStyle.frame") },
          ["summary", "range", "handle", "frame", "brace", "概要", "范围", "手柄", "选框", "括号", "括弧"],
        ),
        toggle("newNodeName", t("settings.newNodeName.name"), t("settings.newNodeName.desc"), ["new node", "新建", "默认名字", "主题1"]),
        toggle("numberByTyping", t("settings.autoNumber.name"), t("settings.autoNumber.desc"), ["number", "编号", "序号", "有序列表"]),
        toggle("strikeDoneTasks", t("settings.strikeDoneTasks.name"), t("settings.strikeDoneTasks.desc"), ["task", "任务", "删除线", "strikethrough"]),
        toggle("copyPlain", t("settings.copyPlain.name"), t("settings.copyPlain.desc"), ["clipboard", "剪贴板"]),
        toggle("pasteLinkTitle", t("settings.pasteLinkTitle.name"), t("settings.pasteLinkTitle.desc"), ["link", "url", "链接", "网址"]),
        toggle("cleanAttachments", t("settings.cleanAttachments.name"), t("settings.cleanAttachments.desc"), ["image", "attachment", "delete", "图片", "附件", "删除", "回收站"]),
        { name: t("settings.hover.name"), desc: t("settings.hover.desc", { source: t("hover.display") }), aliases: ["page preview", "页面预览"] },
        group(t("settings.group.markers"), [
          text("customMarkers", t("settings.customMarkers.name"), t("settings.customMarkers.desc"), "🎯 📎 ★ ◆", ["emoji", "icon", "图标"]),
          toggle("customMarkersExclusive", t("settings.customMarkersExclusive.name"), t("settings.customMarkersExclusive.desc")),
          text("answerMarker", t("settings.answerMarker.name"), t("settings.answerMarker.desc"), "🙈", ["recite", "review", "answer", "背诵", "复习", "答案", "猴子"]),
          toggle("reciteBold", t("settings.reciteBold.name"), t("settings.reciteBold.desc"), ["recite", "bold", "cloze", "背诵", "加粗", "挖空", "复习"]),
          toggle("recitePunct", t("settings.recitePunct.name"), t("settings.recitePunct.desc"), ["recite", "punctuation", "cloze", "背诵", "标点", "挖空", "默写"]),
        ]),
        this.menuLayoutPage(),
      ]),
      page(
        t("settings.group.toolbar"),
        t("settings.page.toolbar"),
        [
          dropdown("toolbarPosition", t("settings.toolbar.name"), t("settings.toolbar.desc"), Object.fromEntries(TOOLBAR_POSITIONS.map((x) => [x.id, x.label]))),
          toggle("toolbarAutoHide", t("settings.toolbarAutoHide.name"), t("settings.toolbarAutoHide.desc"), ["hide", "dock", "自动隐藏", "吸附", "收起"]),
          toggle("inlineTitle", t("settings.inlineTitle.name"), t("settings.inlineTitle.desc"), ["title", "标题", "改名", "rename", "文件名"]),
          toggle("showNodebar", t("settings.showNodebar.name"), t("settings.showNodebar.desc")),
          dropdown("barPlacement", t("settings.barPlacement.name"), t("settings.barPlacement.desc"), { above: t("settings.barPlacement.above"), below: t("settings.barPlacement.below"), top: t("settings.barPlacement.top") }, ["toolbar", "format", "工具栏", "格式栏", "位置", "挡住"]),
          toggle("zenHideObsidian", t("settings.zenHideObsidian.name"), t("settings.zenHideObsidian.desc")),
          this.barLayoutPage("nodebarLayout"),
          this.barLayoutPage("toolbarLayout"),
          this.barLayoutPage("embedToolbarLayout"),
          this.colorListSetting("nodeColors", "node", t("settings.nodeColors.name"), t("settings.nodeColors.desc"), ["palette", "色块", "调色板", "名字", "含义", "name"]),
          toggle("colorLegend", t("settings.colorLegend.name"), t("settings.colorLegend.desc"), ["legend", "图例", "颜色名字", "含义"]),
          toggle("formatBar", t("settings.formatBar.name"), t("settings.formatBar.desc")),
          this.colorListSetting("textColors", "text", t("settings.textColors.name"), t("settings.textColors.desc"), ["font color", "字体颜色"]),
          this.colorListSetting("highlightColors", "bg", t("settings.highlightColors.name"), t("settings.highlightColors.desc"), ["highlight", "高亮", "背景色"]),
        ],
        () => t("settings.page.colorCount", { n: parseNodeColors(settings.nodeColors).length }),
      ),
      page(t("settings.group.notes"), t("settings.page.notes"), [
        toggle("notesExpanded", t("settings.notesExpanded.name"), t("settings.notesExpanded.desc")),
        dropdown(
          "noteCardStyle",
          t("settings.noteCardStyle.name"),
          t("settings.noteCardStyle.desc"),
          { box: t("settings.noteCardStyle.box"), card: t("settings.noteCardStyle.card") },
          ["card", "卡片", "备注卡片", "框图", "标题条", "连在一起"],
        ),
        dropdown(
          "noteCardShow",
          t("settings.noteCardShow.name"),
          t("settings.noteCardShow.desc"),
          { all: t("settings.noteCardShow.all"), list: t("settings.noteCardShow.list"), ordered: t("settings.noteCardShow.ordered"), unordered: t("settings.noteCardShow.unordered") },
          ["list", "列表", "有序", "无序", "结论", "备注卡片"],
        ),
        dropdown(
          "noteEditSize",
          t("settings.noteEditSize.name"),
          t("settings.noteEditSize.desc"),
          { readable: t("settings.noteEditSize.readable"), same: t("settings.noteEditSize.same") },
          ["编辑", "放大", "缩放", "大小", "edit", "zoom", "size"],
        ),
        toggle("quoteListNotes", t("settings.quoteListNotes.name"), t("settings.quoteListNotes.desc"), ["blockquote", "引用", ">", "首行缩进"]),
        this.sliderWithReset("noteFontSize", t("settings.noteFontSize.name"), t("settings.noteFontSize.desc"), 11, 22, 1, DEFAULT_SETTINGS.noteFontSize, t("settings.resetNoteFontSize"), () => this.plugin.applyDisplayScale()),
        this.sizeSetting("noteMaxHeight", t("settings.noteMaxHeight.name"), t("settings.noteMaxHeight.desc"), 120, 800, t("settings.resetNoteHeight")),
        this.sizeSetting("noteMaxWidth", t("settings.noteMaxWidth.name"), t("settings.noteMaxWidth.desc"), 160, 960, t("settings.resetNoteWidth")),
        toggle("noteHoverPreview", t("settings.noteHoverPreview.name"), t("settings.noteHoverPreview.desc"), ["hover", "tooltip", "popover", "preview", "悬停", "悬浮", "鼠标", "备注", "预览", "弹窗"]),
        this.notePopoverSetting(),
        this.sizeSetting("tableMaxWidth", t("settings.tableMaxWidth.name"), t("settings.tableMaxWidth.desc"), 320, 4000, t("settings.resetTableWidth")),
        this.sizeSetting("tableMaxHeight", t("settings.tableMaxHeight.name"), t("settings.tableMaxHeight.desc"), 160, 3000, t("settings.resetTableHeight")),
        toggle("noteLiveEdit", t("settings.noteLiveEdit.name"), t("settings.noteLiveEdit.desc"), ["所见即所得", "WYSIWYG", "实时预览", "live preview", "编辑器"]),
        toggle("notePreview", t("settings.notePreview.name"), t("settings.notePreview.desc")),
      ]),
      page(t("settings.group.markdown"), t("settings.page.markdown"), [
        group(t("settings.group.parse"), [
          toggle("headingsOnly", t("settings.headingsOnly.name"), t("settings.headingsOnly.desc")),
          dropdown("maxHeadingLevel", t("settings.headingLevel.name"), t("settings.headingLevel.desc"), headingLevelOptions()),
        ]),
        group(t("settings.group.sync"), [
          toggle("syncSplit", t("settings.syncSplit.name"), t("settings.syncSplit.desc"), ["split", "分屏", "联动"]),
          dropdown("splitMapSide", t("settings.splitMapSide.name"), t("settings.splitMapSide.desc"), { right: t("settings.splitMapSide.right"), left: t("settings.splitMapSide.left") }, ["split", "分屏", "对照", "左边", "右边", "left", "right"]),
          dropdown(
            "markdownSideButton",
            t("settings.markdownSideButton.name"),
            t("settings.markdownSideButton.desc"),
            { mindmap: t("settings.markdownSideButton.mindmap"), all: t("settings.markdownSideButton.all"), off: t("settings.markdownSideButton.off") },
            ["split", "分屏", "对照", "按钮", "button"],
          ),
          toggle("followExpand", t("settings.followExpand.name"), t("settings.followExpand.desc")),
          toggle("foldFollow", t("settings.foldFollow.name"), t("settings.foldFollow.desc"), ["fold", "折叠"]),
          toggle("followActiveNote", t("settings.followActive.name"), t("settings.followActive.desc"), ["sidebar", "侧边栏"]),
          toggle("outlineWrap", t("settings.outlineWrap.name"), t("settings.outlineWrap.desc"), ["outline", "大纲"]),
          toggle("outlineGuides", t("settings.outlineGuides.name"), t("settings.outlineGuides.desc"), ["outline", "大纲", "guide", "竖线", "缩进"]),
          dropdown("outlineColors", t("settings.outlineColors.name"), t("settings.outlineColors.desc"), { off: t("settings.outlineColors.off"), heading: t("settings.outlineColors.heading"), branch: t("settings.outlineColors.branch") }, ["outline", "大纲", "color", "颜色", "配色", "标题", "heading", "分支", "branch", "层级"]),
          toggle("outlineFoldSync", t("settings.outlineFoldSync.name"), t("settings.outlineFoldSync.desc"), ["outline", "大纲", "fold", "折叠"]),
          dropdown("outlineReveal", t("settings.outlineReveal.name"), t("settings.outlineReveal.desc"), { center: t("settings.outlineReveal.center"), edge: t("settings.outlineReveal.edge") }, ["outline", "大纲", "定位", "居中", "靠边", "center", "locate"]),
        ]),
        group(t("settings.group.noteDisplay"), [
          toggle("hideTagsInNotes", t("settings.hideTagsInNotes.name"), t("settings.hideTagsInNotes.desc"), ["html", "span", "mark", "标签", "下划线", "underline", "颜色"]),
          toggle("colorsInNotes", t("settings.colorsInNotes.name"), t("settings.colorsInNotes.desc"), ["color", "颜色", "背景", "底色", "节点颜色"]),
          ...(Platform.isMobile ? [] : [toggle("formatBarInNotes", t("settings.formatBarInNotes.name"), t("settings.formatBarInNotes.desc"), ["format", "toolbar", "格式栏", "工具栏", "颜色", "荧光笔", "加粗"])]),
          dropdown(
            "markersInNotes",
            t("settings.markersInNotes.name"),
            t("settings.markersInNotes.desc"),
            { show: t("settings.markersInNotes.show"), dot: t("settings.markersInNotes.dot"), hide: t("settings.markersInNotes.hide") },
            ["%%", "marker", "comment", "标记", "注释", "隐藏"],
          ),
          toggle(
            "noteFoldButtonsRight",
            t("settings.noteFoldButtonsRight.name"),
            t("settings.noteFoldButtonsRight.desc"),
            ["fold", "collapse", "arrow", "right", "折叠", "展开", "按钮", "箭头", "右侧"],
          ),
        ]),
        group(t("settings.group.embed"), [
          dropdown("hoverPreviewAs", t("settings.hoverPreviewAs.name"), t("settings.hoverPreviewAs.desc"), { mindmap: t("settings.canvasCardAs.mindmap"), markdown: t("settings.canvasCardAs.markdown") }, ["hover", "page preview", "悬停", "预览", "页面预览", "ctrl", "markdown", "原文"]),
          dropdown("embedAs", t("settings.embedAs.name"), t("settings.embedAs.desc"), { mindmap: t("settings.canvasCardAs.mindmap"), markdown: t("settings.canvasCardAs.markdown") }, ["embed", "嵌入", "![[", "markdown", "原文"]),
          dropdown("canvasCardAs", t("settings.canvasCardAs.name"), t("settings.canvasCardAs.desc"), { mindmap: t("settings.canvasCardAs.mindmap"), markdown: t("settings.canvasCardAs.markdown") }, ["canvas", "白板", "画布", "卡片", "markdown", "原文"]),
          toggle("claimMindmapBlock", t("settings.claimBlock.name"), t("settings.claimBlock.desc"), ["code block", "代码块"]),
          {
            name: t("settings.codeBlockHeight.name"),
            desc: t("settings.codeBlockHeight.desc"),
            control: { type: "number", key: "codeBlockMaxHeight", min: 120, validate: (v) => (Number.isFinite(v) && v >= 120 ? undefined : "≥ 120") },
          },
        ]),
      ]),
      page(
        t("settings.group.export"),
        t("settings.page.export"),
        [
          dropdown(
            "exportLocation",
            t("settings.exportLocation.name"),
            t("settings.exportLocation.desc"),
            { ask: t("settings.exportLocation.ask"), attachment: t("settings.exportLocation.attachment"), note: t("settings.exportLocation.note"), folder: t("settings.exportLocation.folder") },
            ["export", "导出", "png", "svg", "pdf", "图片", "位置", "文件夹", "附件", "attachment", "save", "share", "分享", "存储为"],
          ),
          text("exportFolder", t("settings.exportFolder.name"), t("settings.exportFolder.desc"), t("settings.exportFolder.placeholder"), ["export", "导出", "folder", "文件夹", "路径"]),
        ],
        () => t(`settings.exportLocation.${settings.exportLocation}`),
      ),
      page(t("settings.group.newMap"), t("settings.page.newMap"), [
        dropdown("newMapFormat", t("settings.newMapFormat.name"), t("settings.newMapFormat.desc"), { heading: t("settings.newMapFormat.heading"), list: t("settings.newMapFormat.list") }, ["list", "outline", "列表", "大纲", "标题", "格式"]),
        this.templateSetting(),
        dropdown("newMapFolder", t("settings.newMapFolder.name"), t("settings.newMapFolder.desc"), { default: t("settings.newMapFolder.default"), current: t("settings.newMapFolder.current"), custom: t("settings.newMapFolder.custom") }, ["folder", "文件夹", "新建", "位置", "存放"]),
        text("newMapFolderPath", t("settings.newMapFolderPath.name"), t("settings.newMapFolderPath.desc"), t("settings.newNoteFolderPath.placeholder"), ["folder", "文件夹", "路径"]),
        dropdown("indent", t("settings.indent.name"), t("settings.indent.desc"), {
          tab: t("settings.indent.tab"),
          "2": t("settings.indent.spaces", { n: 2 }),
          "4": t("settings.indent.spaces", { n: 4 }),
        }),
        toggle("fileNameAsRoot", t("settings.fileNameAsRoot.name"), t("settings.fileNameAsRoot.desc")),
        toggle("renameWithRoot", t("settings.renameWithRoot.name"), t("settings.renameWithRoot.desc")),
        this.listIconSetting(),
      ]),
      this.reviewPage(),
      this.customThemesPage(),
      // 诊断（只在电脑端）：异常时的副本、详细记录、导出
      ...(this.plugin.diag ? [page(t("settings.group.diag"), t("settings.page.diag"), diagSettingDefinitions(this.app, this.plugin.diag))] : []),
      {
        name: t("settings.support.name"),
        desc: t("settings.support.desc"),
        render: (setting) => {
          setting.addButton((b) => b.setButtonText(t("settings.support.button")).onClick(() => window.open(FUNDING_URL)));
        },
      },
    ];
  }

  /** 间隔复习：数字、阶段这些存在 settings.review 里，自己画输入框 */
  private reviewPage(): SettingDefinitionItem {
    const prefs = () => this.plugin.settings.review;
    const save = async () => {
      await this.plugin.saveSettings();
      this.plugin.review?.changed();
    };
    const num = (key: "newPerDay" | "reviewPerDay" | "dayStartHour", name: string, desc: string, min: number, max: number): SettingDefinition => ({
      name,
      desc,
      aliases: ["anki", "复习", "review", "flashcard", "卡片"],
      render: (setting) => {
        setting.addText((tx) => {
          tx.inputEl.type = "number";
          tx.inputEl.min = String(min);
          tx.inputEl.max = String(max);
          tx.inputEl.addClass("mm-settings-number");
          tx.setValue(String(prefs()[key])).onChange(async (v) => {
            const n = Math.round(Number(v));
            if (!Number.isFinite(n) || n < min || n > max) return;
            prefs()[key] = n;
            await save();
          });
        });
      },
    });
    const steps = (key: "learningSteps" | "relearningSteps", name: string, desc: string): SettingDefinition => ({
      name,
      desc,
      aliases: ["anki", "复习", "review", "step", "阶段"],
      render: (setting) => {
        setting.addText((tx) =>
          tx
            .setPlaceholder(DEFAULT_REVIEW_PREFS[key])
            .setValue(prefs()[key])
            .onChange(async (v) => {
              prefs()[key] = v.trim() || DEFAULT_REVIEW_PREFS[key];
              await save();
            }),
        );
      },
    });
    const toggle = (key: "reviewDueDots" | "reviewTimer" | "reviewCrumb", name: string, desc: string): SettingDefinition => ({ name, desc, control: { type: "toggle", key } });
    return {
      type: "page",
      name: t("settings.review.heading"),
      desc: t("settings.review.intro"),
      items: [
        num("newPerDay", t("settings.review.newPerDay.name"), t("settings.review.newPerDay.desc"), 0, 9999),
        num("reviewPerDay", t("settings.review.reviewPerDay.name"), t("settings.review.reviewPerDay.desc"), 0, 99999),
        steps("learningSteps", t("settings.review.learningSteps.name"), t("settings.review.learningSteps.desc")),
        steps("relearningSteps", t("settings.review.relearningSteps.name"), t("settings.review.relearningSteps.desc")),
        {
          name: t("settings.review.retention.name"),
          desc: t("settings.review.retention.desc"),
          aliases: ["anki", "fsrs", "retention", "记忆率"],
          render: (setting) => {
            setting.addSlider((sl) =>
              sl
                .setLimits(0.7, 0.99, 0.01)
                .setValue(prefs().retention)
                .onChange(async (v) => {
                  prefs().retention = Math.round(v * 100) / 100;
                  await save();
                }),
            );
          },
        },
        num("dayStartHour", t("settings.review.dayStart.name"), t("settings.review.dayStart.desc"), 0, 23),
        toggle("reviewDueDots", t("settings.review.dueDots.name"), t("settings.review.dueDots.desc")),
        toggle("reviewCrumb", t("settings.review.crumb.name"), t("settings.review.crumb.desc")),
        toggle("reviewTimer", t("settings.review.timer.name"), t("settings.review.timer.desc")),
      ],
      displayValue: () => t("settings.review.perDay", { n: this.plugin.settings.review.newPerDay }),
    };
  }

  /** 节点间距、字号：滑块加一个恢复 100% 的按钮（声明式的滑块没有按钮，自己画） */
  private scaleSetting(key: "spacingScale" | "fontScale", name: string, desc: string, min: number, max: number): SettingDefinition {
    return this.sliderWithReset(key, name, desc, min, max, 5, 100, t("settings.reset"), () => this.plugin.applyDisplayScale());
  }

  /**
   * 颜色清单（节点颜色、常用文字颜色、常用荧光笔颜色）：一排色块，点色块打开色板换颜色，× 删除，拖动调顺序，+ 新增；
   * 「直接写色值」切换成原来的文本框（颜色名、🔴、rgba() 这些也能直接写）。存的还是逗号隔开的字符串，和以前一样
   */
  private colorListSetting(key: "nodeColors" | "textColors" | "highlightColors" | "levelPalette", kind: ColorKind, name: string, desc: string, aliases: string[]): SettingDefinition {
    const plugin = this.plugin;
    const fallback = key === "nodeColors" ? DEFAULT_NODE_COLORS : key === "textColors" ? DEFAULT_TEXT_COLORS : key === "levelPalette" ? DEFAULT_LEVEL_COLORS : DEFAULT_HIGHLIGHT_COLORS;
    const read = () =>
      plugin.settings[key]
        .split(/[,，\s]+(?![^(]*\))/)
        .map((x) => x.trim())
        .filter(Boolean);
    const save = async (list: string[]) => {
      plugin.settings[key] = list.join(", ");
      await plugin.saveSettings();
      refreshAllBars();
      if (key === "levelPalette") {
        plugin.resetNodeDecor();
        redrawAllCanvases();
      }
    };
    // 色板里的说明带名字（「核心观点（黄色）」）；色块上名字和颜色分开显示
    const label = (c: string) => (kind === "node" ? colorLabel(c) : colorTitle(c, kind));
    const plain = (c: string) => (kind === "node" ? plainColorLabel(c) : colorTitle(c));
    // 节点颜色、常用文字颜色可以起名字（B 站用户反馈：黄色 = 核心观点、蓝色 = 关键信息……）
    const nameKind = key === "nodeColors" ? "node" : key === "textColors" ? "text" : null;
    const nameOf = (c: string) => (nameKind ? colorNameIn(plugin.settings.colorNames, nameKind, c) : "");
    /** 改了名字：存盘，开着的脑图重建工具栏（提示）、重画图例 */
    const saveNames = async (names: ColorNames) => {
      plugin.settings.colorNames = names;
      await plugin.saveSettings();
      refreshAllBars();
    };
    /** 清单里删掉一项：清单里没有这个颜色了，名字也去掉 */
    const dropName = (rest: string[], c: string) =>
      nameKind && nameOf(c) && !rest.some((x) => colorKey(x) === colorKey(c)) ? withColorName(plugin.settings.colorNames, nameKind, c, "") : null;
    let raw = false;
    return {
      name,
      desc,
      aliases,
      render: (setting) => {
        const ctl = setting.controlEl;
        const draw = () => {
          ctl.empty();
          ctl.addClass("mm-color-list-ctl");
          if (raw) {
            const input = ctl.createEl("input", { type: "text", cls: "mm-color-list-raw" });
            input.value = plugin.settings[key];
            input.placeholder = fallback;
            input.addEventListener("change", () => {
              plugin.settings[key] = input.value;
              void plugin.saveSettings().then(() => {
                refreshAllBars();
                if (key === "levelPalette") {
                  plugin.resetNodeDecor();
                  redrawAllCanvases();
                }
              });
            });
          } else {
            const list = read();
            const row = ctl.createDiv({ cls: "mm-color-list" });
            let dragFrom = -1;
            list.forEach((c, i) => {
              const chip = row.createDiv({ cls: "mm-color-chip" });
              chip.draggable = true;
              chip.dataset.color = c;
              chip.setAttr("aria-label", label(c));
              const sw = chip.createSpan({ cls: "mm-color-chip-swatch" });
              paintColor(sw, c, kind);
              const named = nameOf(c);
              const nameEl = chip.createSpan({ cls: "mm-color-chip-name", text: named || plain(c) });
              nameEl.toggleClass("is-named", !!named);
              /** 删掉第 i 项（名字跟着去掉） */
              const remove = async () => {
                const next = read();
                next.splice(i, 1);
                const names = dropName(next, c);
                if (names) plugin.settings.colorNames = names;
                await save(next);
                draw();
              };
              if (nameKind) {
                const pen = chip.createSpan({ cls: "mm-color-chip-rename" });
                setIcon(pen, "pencil");
                pen.setAttr("aria-label", t("settings.colorName"));
                pen.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  // 名字那里换成输入框：回车 / 点别处存，Esc 不改
                  chip.draggable = false;
                  const input = createEl("input", { type: "text", cls: "mm-color-chip-input" });
                  input.value = named;
                  input.placeholder = t("settings.colorNamePlaceholder");
                  input.maxLength = 60;
                  nameEl.replaceWith(input);
                  pen.hide();
                  let done = false;
                  const finish = (keep: boolean) => {
                    if (done) return;
                    done = true;
                    if (keep && input.value.trim() !== named) void saveNames(withColorName(plugin.settings.colorNames, nameKind, c, input.value)).then(draw);
                    else draw();
                  };
                  input.addEventListener("click", (e) => e.stopPropagation());
                  input.addEventListener("keydown", (e) => {
                    if (e.key === "Enter" && !e.isComposing) {
                      e.preventDefault();
                      finish(true);
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      e.stopPropagation();
                      finish(false);
                    }
                  });
                  // 失焦（点别处）存。Obsidian 按 Esc 时先让输入框失焦、再把按键交给它：晚一拍再存，Esc 的「不改」先算数
                  input.addEventListener("blur", () => void activeWindow.setTimeout(() => finish(true), 0));
                  input.focus();
                  input.select();
                });
              }
              const x = chip.createSpan({ cls: "mm-color-chip-x" });
              setIcon(x, "x");
              x.addEventListener("click", (ev) => {
                ev.stopPropagation();
                void remove();
              });
              chip.addEventListener("click", () =>
                openPalette(chip, (picked) => {
                  if (picked === null) return void remove();
                  const next = read();
                  next[i] = picked;
                  // 换了颜色：名字跟到新颜色上（清单里别处还有这个旧颜色就不挪）
                  if (nameKind && !next.some((x) => colorKey(x) === colorKey(c))) plugin.settings.colorNames = moveColorName(plugin.settings.colorNames, nameKind, c, picked);
                  void save(next).then(draw);
                }),
              );
              chip.addEventListener("dragstart", () => (dragFrom = i));
              chip.addEventListener("dragover", (ev) => ev.preventDefault());
              chip.addEventListener("drop", (ev) => {
                ev.preventDefault();
                if (dragFrom < 0 || dragFrom === i) return;
                const next = read();
                const [moved] = next.splice(dragFrom, 1);
                next.splice(i, 0, moved);
                dragFrom = -1;
                void save(next).then(draw);
              });
            });
            const add = row.createEl("button", { cls: "mm-color-list-add" });
            setIcon(add, "plus");
            add.setAttr("aria-label", t("settings.colorAdd"));
            add.addEventListener("click", () =>
              openPalette(add, (picked) => {
                if (picked === null) return;
                void save([...read(), picked]).then(draw);
              }),
            );
          }
          const toggleRaw = ctl.createEl("a", { cls: "mm-color-list-mode", text: raw ? t("settings.colorChips") : t("settings.colorRaw") });
          toggleRaw.addEventListener("click", () => {
            raw = !raw;
            draw();
          });
        };
        /** 设置页里的色板：挂在 body 上，点外面关掉 */
        const openPalette = (anchor: HTMLElement, done: (c: string | null) => void) => {
          const doc = anchor.ownerDocument;
          doc.querySelectorAll(".mm-settings-palette").forEach((e) => e.remove());
          const pal = createPalette(doc, {
            text: paletteText(),
            common: kind === "node" ? [...COLOR_NAMES] : kind === "bg" ? ["🔴", "🟠", "🟡", "🟢", "🔵", "🟣"] : [],
            recent: plugin.colorMemory.recent(kind),
            alpha: kind !== "node",
            defaultAlpha: kind === "bg" ? 60 : 100,
            paint: (b, c) => paintColor(b, c, kind),
            label,
            noneLabel: t("settings.colorRemove"),
            extras: kind === "bg" ? [{ value: THEME_HIGHLIGHT, label: t("palette.themeHighlight"), paint: (b) => paintColor(b, THEME_HIGHLIGHT, "bg") }] : [],
            onPick: (c) => {
              close();
              done(c);
            },
          });
          pal.addClass("mm-settings-palette");
          doc.body.append(pal);
          const r = anchor.getBoundingClientRect();
          const win = doc.defaultView ?? window;
          pal.style.left = `${Math.max(8, Math.min(win.innerWidth - pal.offsetWidth - 8, r.left))}px`;
          const below = r.bottom + 6;
          pal.style.top = `${below + pal.offsetHeight < win.innerHeight - 8 ? below : Math.max(8, r.top - pal.offsetHeight - 6)}px`;
          const onDown = (ev: PointerEvent) => {
            if (!pal.contains(ev.target as Node)) close();
          };
          const close = () => {
            pal.remove();
            doc.removeEventListener("pointerdown", onDown, true);
          };
          doc.addEventListener("pointerdown", onDown, true);
        };
        draw();
      },
    };
  }

  /**
   * 浮动工具栏 / 主工具栏的按钮：一个子页面，一行一个按钮（图标、名字、开关、上移下移），最上面「恢复默认」。
   * 改了马上存、所有打开着的脑图重建工具栏
   */
  private barLayoutPage(key: "nodebarLayout" | "toolbarLayout" | "embedToolbarLayout"): SettingDefinitionItem {
    const plugin = this.plugin;
    const defaults = key === "nodebarLayout" ? nodebarDefault(Platform.isMobile) : key === "toolbarLayout" ? TOOLBAR_DEFAULT : EMBED_TOOLBAR_DEFAULT;
    const embed = key === "embedToolbarLayout";
    const items = () => mergeLayout(plugin.settings[key], defaults);
    const save = async (next: BarItem[]) => {
      plugin.settings[key] = sameAsDefault(next, defaults) ? [] : encodeLayout(next);
      await plugin.saveSettings();
      refreshAllBars();
      this.refresh();
    };
    const ICON: Record<string, string> = { embed: "open", colors: "palette", highlight: "highlighter", moveUp: "up", moveDown: "down", zoomOut: "minus", zoomIn: "plus", notes: "note", hidden: "hiddenNodes" };
    const list = items();
    const at = (id: string) => items().findIndex((x) => x.id === id);
    const rows: SettingDefinition[] = list.map((item, i) => ({
      name: isSep(item.id) ? t("bar.sep") : t(`bar.${item.id}` as Parameters<typeof t>[0]),
      desc: isSep(item.id) ? t("bar.sepDesc") : item.id === "embed" ? t("bar.embedDesc") : item.id === "expand" ? t("bar.expandDesc") : key === "nodebarLayout" ? "" : whenDesc(item.id),
      aliases: ["toolbar", "button", "工具栏", "按钮"],
      render: (setting) => {
        const name = ICON[item.id] ?? item.id;
        // Obsidian 重画设置页时会沿用同一个行元素再调一次 render：先把上次加的图标、把手去掉，免得越加越多
        setting.settingEl.querySelectorAll(".mm-setting-bar-grip, .mm-setting-bar-icon").forEach((e) => e.remove());
        if (!isSep(item.id) && item.id !== "zoom") {
          const ic = toolIcon(name);
          ic.addClass("mm-setting-bar-icon");
          setting.nameEl.prepend(ic);
        }
        setting.settingEl.toggleClass("mm-setting-bar-off", !item.on);
        // 拖动把手：按住拖到别的位置。只在这一页里（整张清单都在同一个容器里）能拖，设置搜索结果里只留箭头
        setting.settingEl.addClass("mm-setting-bar-row");
        setting.settingEl.dataset.mmBar = key;
        setting.settingEl.dataset.mmId = item.id;
        const grip = setting.settingEl.createDiv({ cls: "mm-setting-bar-grip" });
        setIcon(grip, "grip-vertical");
        // 不挂 aria-label：Obsidian 会给它弹提示，拖动时提示跟不上、还挡着；怎么拖写在这一页最上面的说明里
        setting.settingEl.prepend(grip);
        // 画完挂上去以后看一眼：清单不全（设置搜索结果里）就不显示把手
        window.requestAnimationFrame(() => {
          const sib = setting.settingEl.parentElement?.querySelectorAll(`:scope > .mm-setting-bar-row[data-mm-bar="${key}"]`).length ?? 0;
          grip.toggleClass("is-hidden", sib !== list.length);
        });
        grip.addEventListener("pointerdown", (ev) => dragRow(ev, setting.settingEl, key, list.length, (fromId, toId) => void save(moveTo(items(), at(fromId), at(toId)))));
        setting
          .addExtraButton((b) =>
            b
              .setIcon("arrow-up")
              .setTooltip(t("bar.moveUp"))
              .setDisabled(i === 0)
              .onClick(() => void save(moveItem(items(), at(item.id), -1))),
          )
          .addExtraButton((b) =>
            b
              .setIcon("arrow-down")
              .setTooltip(t("bar.moveDown"))
              .setDisabled(i === list.length - 1)
              .onClick(() => void save(moveItem(items(), at(item.id), 1))),
          )
          .addToggle((tg) =>
            tg.setValue(item.on).onChange((v) => {
              // 按 id 在最新的设置里找（页面刷新后各行的回调可能还是旧的）
              const next = items();
              const j = at(item.id);
              if (j >= 0) next[j] = { ...next[j], on: v };
              void save(next);
            }),
          );
      },
    }));
    const reset: SettingDefinition = {
      name: t("bar.reset"),
      desc: t(key === "nodebarLayout" ? "bar.nodebarDesc" : "bar.toolbarDesc"),
      render: (setting) => {
        setting.addButton((b) =>
          b
            .setButtonText(t("bar.resetButton"))
            .setDisabled(!plugin.settings[key].length)
            .onClick(() => void save(mergeLayout(undefined, defaults))),
        );
      },
    };
    const count = () => {
      const all = items().filter((x) => !isSep(x.id));
      return t("bar.count", { n: all.filter((x) => x.on).length, total: all.length });
    };
    if (!embed) {
      return {
        type: "page",
        name: t(key === "nodebarLayout" ? "bar.nodebarPage" : "bar.toolbarPage"),
        desc: t(key === "nodebarLayout" ? "bar.nodebarPageDesc" : "bar.toolbarPageDesc"),
        displayValue: count,
        items: [reset, ...rows],
      };
    }
    // 嵌入的脑图：最上面先选完整 / 自定义，再是自动隐藏开关（两种都能配），选了自定义才列按钮
    const modes = { full: t("settings.embedToolbar.full"), custom: t("settings.embedToolbar.custom") };
    const mode: SettingDefinition = {
      name: t("settings.embedToolbar.name"),
      desc: t("settings.embedToolbar.desc"),
      aliases: ["embed", "嵌入", "简洁", "隐藏", "toolbar", "工具栏"],
      control: { type: "dropdown", key: "embedToolbar", options: modes },
    };
    const autoHide: SettingDefinition = {
      name: t("settings.embedBarAutoHide.name"),
      desc: t("settings.embedBarAutoHide.desc"),
      aliases: ["embed", "嵌入", "隐藏", "hide", "auto-hide", "自动隐藏", "工具栏"],
      control: { type: "toggle", key: "embedBarAutoHide" },
    };
    return {
      type: "page",
      name: t("bar.embedPage"),
      desc: t("bar.embedPageDesc"),
      displayValue: () =>
        [plugin.settings.embedToolbar === "custom" ? `${modes.custom} · ${count()}` : modes.full, plugin.settings.embedBarAutoHide ? t("settings.embedToolbar.autohide") : ""].filter(Boolean).join(" · "),
      items: plugin.settings.embedToolbar === "custom" ? [mode, autoHide, reset, ...rows] : [mode, autoHide],
    };
  }

  /**
   * 节点右键菜单：一行一项，下拉选第一层 / 更多里 / 不显示（核心操作没有「不显示」），最上面「恢复默认」。
   * 菜单每次右键时现取设置，存了就生效，不用重画
   */
  private menuLayoutPage(): SettingDefinitionItem {
    const plugin = this.plugin;
    const save = async (id: string, place: MenuPlace) => {
      plugin.settings.menuLayout = cleanLayout({ ...plugin.settings.menuLayout, [id]: place });
      await plugin.saveSettings();
    };
    const label = (key: string) => t(key as Parameters<typeof t>[0]).replace(/…$/, "");
    const reset: SettingDefinition = {
      name: t("menuLayout.reset"),
      desc: t("menuLayout.resetDesc"),
      render: (setting) => {
        setting.addButton((b) =>
          b
            .setButtonText(t("menuLayout.resetButton"))
            .onClick(async () => {
              plugin.settings.menuLayout = {};
              await plugin.saveSettings();
              this.refresh();
            }),
        );
      },
    };
    const rows: SettingDefinition[] = MENU_ITEMS.map((def) => ({
      name: label(def.label),
      desc: [t(def.place === "top" ? "menuLayout.defaultTop" : "menuLayout.defaultMore"), def.locked ? t("menuLayout.locked") : ""].filter(Boolean).join(" · "),
      aliases: ["menu", "context menu", "右键", "菜单", "更多"],
      render: (setting) => {
        setting.addDropdown((d) => {
          d.addOption("top", t("menuLayout.top")).addOption("more", t("menuLayout.more"));
          if (!def.locked) d.addOption("hidden", t("menuLayout.hidden"));
          // 不重画页面：键盘上下切换时焦点还留在这个下拉框里
          d.setValue(placeOf(def.id, plugin.settings.menuLayout)).onChange((v) => void save(def.id, v as MenuPlace));
        });
      },
    }));
    return {
      type: "page",
      name: t("menuLayout.page"),
      desc: t("menuLayout.pageDesc"),
      displayValue: () => {
        const n = Object.keys(plugin.settings.menuLayout ?? {}).length;
        return n ? t("menuLayout.count", { changed: n }) : "";
      },
      items: [reset, ...rows],
    };
  }

  /** 查看备注窗口的默认大小：宽、高两个数字框，都留空 = 按内容自动。各条备注拖过的尺寸记在文件状态里，不受这里影响 */
  private notePopoverSetting(): SettingDefinition {
    return {
      name: t("settings.notePopover.name"),
      desc: t("settings.notePopover.desc"),
      render: (setting) => {
        const inputs: { setValue(v: string): unknown }[] = [];
        const cur = this.plugin.settings.notePopoverSize;
        let w = cur ? String(cur.w) : "";
        let h = cur ? String(cur.h) : "";
        const save = async () => {
          const nw = Number(w);
          const nh = Number(h);
          if (!w.trim() && !h.trim()) this.plugin.settings.notePopoverSize = undefined;
          else if (nw >= 160 && nh >= 48) this.plugin.settings.notePopoverSize = { w: Math.round(Math.min(4000, nw)), h: Math.round(Math.min(4000, nh)) };
          else return;
          await this.plugin.saveSettings();
        };
        for (const [label, get, set] of [
          [t("settings.notePopover.w"), () => w, (v: string) => (w = v)],
          [t("settings.notePopover.h"), () => h, (v: string) => (h = v)],
        ] as const) {
          setting.addText((tx) => {
            inputs.push(tx);
            tx.inputEl.type = "number";
            tx.inputEl.addClass("mm-setting-size");
            tx.inputEl.setAttribute("aria-label", label);
            tx.setPlaceholder(`${label} · ${t("settings.notePopover.auto")}`)
              .setValue(get())
              .onChange((v) => {
                set(v);
                void save();
              });
          });
        }
        setting.addExtraButton((b) =>
          b
            .setIcon("rotate-ccw")
            .setTooltip(t("settings.notePopover.reset"))
            .onClick(async () => {
              w = h = "";
              for (const i of inputs) i.setValue("");
              this.plugin.settings.notePopoverSize = undefined;
              await this.plugin.saveSettings();
            }),
        );
      },
    };
  }

  private sizeSetting(key: "noteMaxHeight" | "noteMaxWidth" | "tableMaxWidth" | "tableMaxHeight" | "imageMaxWidth" | "imageThumbWidth", name: string, desc: string, min: number, max: number, resetTip: string): SettingDefinition {
    return this.sliderWithReset(key, name, desc, min, max, 20, DEFAULT_SETTINGS[key], resetTip, () => this.plugin.applyDisplayScale());
  }

  private sliderWithReset(
    key: "spacingScale" | "fontScale" | "noteFontSize" | "noteMaxHeight" | "noteMaxWidth" | "tableMaxWidth" | "tableMaxHeight" | "imageMaxWidth" | "imageThumbWidth" | "pdfBorderFade",
    name: string,
    desc: string,
    min: number,
    max: number,
    step: number,
    reset: number,
    resetTip: string,
    apply: () => void,
  ): SettingDefinition {
    return {
      name,
      desc,
      render: (setting) => {
        let slider: { setValue(v: number): unknown } | null = null;
        setting
          .addSlider((s) => {
            slider = s;
            s.setLimits(min, max, step)
              .setValue(this.plugin.settings[key])
              .onChange(async (v) => {
                this.plugin.settings[key] = v;
                await this.plugin.saveSettings();
                apply();
              });
          })
          .addExtraButton((b) =>
            b
              .setIcon("rotate-ccw")
              .setTooltip(resetTip)
              .onClick(async () => {
                this.plugin.settings[key] = reset;
                slider?.setValue(reset);
                await this.plugin.saveSettings();
                apply();
              }),
          );
      },
    };
  }

  /** 模板：文字框带笔记补全 */
  private templateSetting(): SettingDefinition {
    return {
      name: t("settings.template.name"),
      desc: t("settings.template.desc"),
      render: (setting) => {
        setting.addText((text) => {
          text
            .setPlaceholder(t("settings.template.placeholder"))
            .setValue(this.plugin.settings.newFileTemplate)
            .onChange(async (v) => {
              this.plugin.settings.newFileTemplate = v.trim();
              await this.plugin.saveSettings();
            });
          new NoteSuggest(this.app, text.inputEl);
        });
      },
    };
  }

  /** 文件列表里的图标：预览 + 选择 / 恢复默认 / 去掉 */
  private listIconSetting(): SettingDefinition {
    return {
      name: t("settings.listIcon.name"),
      desc: t("settings.listIcon.desc", { command: t("command.addListIcons") }),
      aliases: ["icon", "图标"],
      render: (setting) => {
        const preview = setting.controlEl.createSpan({ cls: "mm-setting-icon-preview" });
        const label = setting.controlEl.createSpan({ cls: "mm-setting-icon-value" });
        const refresh = () => {
          const v = this.plugin.settings.listIcon;
          preview.empty();
          preview.toggleClass("is-emoji", isEmojiValue(v));
          if (!v) {
            label.setText(t("settings.listIcon.none"));
            return;
          }
          if (isEmojiValue(v)) preview.setText(displayEmoji(v));
          else {
            const id = iconIdOf(v);
            if (id) setIcon(preview, id);
          }
          label.setText(v);
        };
        refresh();
        const set = async (v: string) => {
          this.plugin.settings.listIcon = v;
          await this.plugin.saveSettings();
          refresh();
        };
        setting
          .addButton((b) =>
            b
              .setButtonText(t("settings.listIcon.choose"))
              .setCta()
              .onClick(() => {
                new IconPickerModal(this.app, (pick) => {
                  if (pick) void set(storedValue(pick));
                }).open();
              }),
          )
          .addExtraButton((b) =>
            b
              .setIcon("rotate-ccw")
              .setTooltip(t("settings.listIcon.reset"))
              .onClick(() => void set(MINDMAP_LIST_ICON)),
          )
          .addExtraButton((b) =>
            b
              .setIcon("x")
              .setTooltip(t("settings.listIcon.clear"))
              .onClick(() => void set("")),
          );
      },
    };
  }

  /** 自定义主题：一个子页面，列表（编辑 / 复制 / 删除）+ 选基础主题新建 */
  private customThemesPage(): SettingDefinitionItem {
    const plugin = this.plugin;
    const save = async (theme: CustomTheme) => {
      const list = plugin.settings.customThemes;
      const i = list.findIndex((x) => x.id === theme.id);
      if (i >= 0) list[i] = theme;
      else list.push(theme);
      await plugin.saveSettings();
      plugin.applyCustomThemes();
      this.refresh();
    };
    const rows: SettingDefinition[] = plugin.settings.customThemes.map((theme) => ({
      name: theme.name,
      desc: t("customTheme.basedOn", { base: themeShortLabel(theme.base) }),
      render: (setting) => {
        setting
          .addButton((b) => b.setButtonText(t("customTheme.edit")).onClick(() => new CustomThemeModal(this.app, plugin, theme, (x) => void save(x)).open()))
          .addButton((b) =>
            b.setButtonText(t("customTheme.duplicate")).onClick(() => {
              const copy = { ...structuredClone(theme), id: newCustomThemeId(), name: t("customTheme.copyName", { name: theme.name }) };
              void save(copy);
            }),
          )
          .addExtraButton((b) =>
            b
              .setIcon("trash")
              .setTooltip(t("customTheme.delete"))
              .onClick(() =>
                new ConfirmModal(this.app, t("customTheme.deleteConfirm", { name: theme.name }), () => {
                  plugin.settings.customThemes = plugin.settings.customThemes.filter((x) => x.id !== theme.id);
                  if (plugin.settings.defaultTheme === theme.id) plugin.settings.defaultTheme = "snow";
                  void plugin.saveSettings().then(() => {
                    plugin.applyCustomThemes();
                    this.refresh();
                  });
                }).open(),
              ),
          );
      },
    }));
    let base: ThemeName = "snow";
    rows.push({
      name: t("customTheme.new"),
      desc: t("customTheme.newDesc"),
      render: (setting) => {
        setting
          .addDropdown((d) =>
            d
              .addOptions(Object.fromEntries(THEME_LIST.map((th) => [th.name, themeShortLabel(th.name)])))
              .setValue(base)
              .onChange((v) => (base = v as ThemeName)),
          )
          .addButton((b) =>
            b
              .setButtonText(t("customTheme.create"))
              .setCta()
              .onClick(() => {
                const name = t("customTheme.defaultName", { n: plugin.settings.customThemes.length + 1 });
                new CustomThemeModal(this.app, plugin, themeFromBase(base, name, newCustomThemeId()), (x) => void save(x)).open();
              }),
          );
      },
    });
    return {
      type: "page",
      name: t("customTheme.heading"),
      desc: t("settings.customThemes.desc"),
      displayValue: () => t("settings.page.themeCount", { n: plugin.settings.customThemes.length }),
      items: rows,
    };
  }
}

/**
 * 旧版 Obsidian（没有声明式设置）：按清单逐项画。分组画成小标题，子页面就地展开；
 * 控件只有清单里用到的几种（开关、下拉、文字、数字），其余是 render 自己画
 */
function renderFallback(el: HTMLElement, items: readonly unknown[], tab: MindMapSettingTab): void {
  for (const raw of items) {
    const item = raw as SettingDefinitionItem;
    if ("type" in item && (item.type === "group" || item.type === "list" || item.type === "page")) {
      const heading = item.type === "page" ? item.name : item.heading;
      if (heading) new Setting(el).setName(heading).setHeading();
      renderFallback(el, item.items ?? [], tab);
      continue;
    }
    const def = item as SettingDefinition;
    const setting = new Setting(el).setName(def.name);
    if (def.desc) setting.setDesc(def.desc);
    if (def.render) {
      def.render(setting, undefined as never);
      continue;
    }
    const c = def.control;
    if (!c) continue;
    const value = tab.getControlValue(c.key);
    const set = (v: unknown) => void tab.setControlValue(c.key, v);
    switch (c.type) {
      case "toggle":
        setting.addToggle((tg) => tg.setValue(Boolean(value)).onChange(set));
        break;
      case "dropdown":
        setting.addDropdown((d) => d.addOptions(c.options).setValue(String(value)).onChange(set));
        break;
      case "text":
        setting.addText((tx) => tx.setPlaceholder(c.placeholder ?? "").setValue(typeof value === "string" ? value : "").onChange(set));
        break;
      case "number":
        setting.addText((tx) => {
          tx.inputEl.type = "number";
          tx.setValue(String(value)).onChange((v) => {
            const n = Number(v);
            if (!c.validate || !c.validate(n)) set(n);
          });
        });
        break;
      default:
        break;
    }
  }
}

/** 设置里选模板笔记：输入时列出名字或路径匹配的 Markdown 笔记 */
class NoteSuggest extends AbstractInputSuggest<TFile> {
  constructor(app: App, private input: HTMLInputElement) {
    super(app, input);
  }

  getSuggestions(query: string): TFile[] {
    const q = query.trim().toLowerCase();
    return this.app.vault
      .getMarkdownFiles()
      .filter((f) => f.path.toLowerCase().includes(q))
      .sort((a, b) => a.path.localeCompare(b.path))
      .slice(0, 50);
  }

  renderSuggestion(file: TFile, el: HTMLElement): void {
    el.setText(file.path);
  }

  selectSuggestion(file: TFile): void {
    this.setValue(file.path);
    this.input.dispatchEvent(new Event("input"));
    this.close();
  }
}

/**
 * 拖动工具栏按钮那几行：按住把手，这一行跟着指针走，别的行让位；松手按新位置存。
 * 用指针事件自己做（手机上手指也能拖）；拖到设置窗口上下边缘时自动滚动
 */
function dragRow(ev: PointerEvent, row: HTMLElement, key: string, total: number, done: (fromId: string, toId: string) => void): void {
  const parent = row.parentElement;
  if (!parent || ev.button !== 0) return;
  const rows = [...parent.querySelectorAll<HTMLElement>(`:scope > .mm-setting-bar-row[data-mm-bar="${key}"]`)];
  // 设置搜索结果里清单不全：不拖
  if (rows.length !== total) return;
  ev.preventDefault();
  const from = rows.indexOf(row);
  if (from < 0) return;
  const grip = ev.currentTarget as HTMLElement;
  grip.setPointerCapture(ev.pointerId);
  const win = row.win;
  let scroller: HTMLElement | null = parent;
  while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 1 && /(auto|scroll)/.test(win.getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
  // 开始拖时每行中线的位置（视口坐标）；滚动了多少另算
  const mids = rows.map((r) => {
    const b = r.getBoundingClientRect();
    return b.top + b.height / 2;
  });
  const startY = ev.clientY;
  const startScroll = scroller?.scrollTop ?? 0;
  const h = row.getBoundingClientRect().height;
  let to = from;
  let lastY = ev.clientY;
  let raf = 0;
  row.addClass("is-dragging");
  for (const r of rows) if (r !== row) r.addClass("is-drag-sibling");
  const place = () => {
    const ds = (scroller?.scrollTop ?? 0) - startScroll;
    // 拖着的这一行跟着指针（滚动时内容往上走，它要补回来）
    row.setCssStyles({ transform: `translateY(${lastY - startY + ds}px)` });
    const mid = mids[from] + lastY - startY;
    // 新位置 = 别的行里中线在它上面的有几行
    to = mids.filter((m, j) => j !== from && m - ds < mid).length;
    rows.forEach((r, j) => {
      if (j === from) return;
      const shift = from < to && j > from && j <= to ? -h : to < from && j >= to && j < from ? h : 0;
      r.setCssStyles({ transform: shift ? `translateY(${shift}px)` : "" });
    });
  };
  const tick = () => {
    raf = 0;
    if (!scroller) return;
    const b = scroller.getBoundingClientRect();
    const edge = 40;
    const v = lastY < b.top + edge ? -(b.top + edge - lastY) / 3 : lastY > b.bottom - edge ? (lastY - (b.bottom - edge)) / 3 : 0;
    if (!v) return;
    scroller.scrollTop += v;
    place();
    raf = win.requestAnimationFrame(tick);
  };
  const move = (e: PointerEvent) => {
    lastY = e.clientY;
    place();
    if (!raf) raf = win.requestAnimationFrame(tick);
  };
  const end = () => {
    grip.removeEventListener("pointermove", move);
    grip.removeEventListener("pointerup", end);
    grip.removeEventListener("pointercancel", end);
    if (raf) win.cancelAnimationFrame(raf);
    for (const r of rows) {
      r.setCssStyles({ transform: "" });
      r.removeClass("is-dragging", "is-drag-sibling");
    }
    // 交出去的是 id：拖到的位置上原来是哪一项
    if (to !== from) done(rows[from].dataset.mmId ?? "", rows[to].dataset.mmId ?? "");
  };
  grip.addEventListener("pointermove", move);
  grip.addEventListener("pointerup", end);
  grip.addEventListener("pointercancel", end);
}

/** 「标题的最深级别」的选项：H2～H6；Extended Headings 开着时到它的上限（最多 H12） */
function headingLevelOptions(): Record<string, string> {
  const out: Record<string, string> = { "2": t("settings.headingLevel.h2") };
  for (let i = 3; i <= maxHeading(); i++) out[String(i)] = `H${i}`;
  return out;
}

/** 不是一直都在的工具栏按钮：设置里注明什么时候才出现，免得以为开关没生效（#80） */
function whenDesc(id: string): string {
  switch (id) {
    case "splitSync":
    case "notes":
    case "callout":
    case "hidden":
    case "review":
      return t(`bar.whenDesc.${id}`);
    case "palette":
    case "structure":
    case "edge":
    case "rel":
      return t("bar.whenDesc.edit");
    default:
      return "";
  }
}
