// 构建时由 scripts/gen-whatsnew.mjs 从 CHANGELOG 生成，别直接改
export const WHATS_NEW: { version: string; date: string; zh: string; en: string }[] = [
 {
  "version": "1.2.2",
  "date": "2026-11-30",
  "zh": "### 新增\n- 编辑节点时，输入 `[[#` 会列出当前笔记的标题，输入 `[[笔记#` 会列出那篇笔记的标题；继续打字可以筛选，↑↓ 选、回车插入。节点里的表格也一样（随 gogoga Table 同步，表格 #25）。\n\n### 修复\n- 在脑图里打开指向标题的链接时，如果标题里有 `|`、`#`、`:` 等符号，或者标题行末尾有脑图标记（旧写法），现在也能跳到对应的节点。\n- 节点里的表格：链接还没写完时，输入空格和 `#`，不再弹出标签列表；补全列表比较长时，用 ↑↓ 选，列表会跟着滚动（随 gogoga Table 同步）。",
  "en": "### Added\n- While editing a topic, typing `[[#` lists the current note's headings, and `[[note#` lists that note's headings. Keep typing to filter, use ↑↓ to choose, and press Enter to insert. Tables in topics do the same (synced from gogoga Table, table #25).\n\n### Fixed\n- Links to a heading now jump to its topic in a mind map even if the heading contains characters such as `|`, `#` or `:`, or has mind map markers at the end of its line (the older style).\n- Tables in topics: typing a space and `#` in an unfinished link no longer opens the tag list, and long suggestion lists scroll as you move with ↑↓ (synced from gogoga Table)."
 },
 {
  "version": "1.2.1",
  "date": "2026-11-30",
  "zh": "### 修复\n- 在笔记里粘贴，内容却变成了脑图节点（#64）：\n  - 编辑节点时，单击一下笔记正文、标题或属性，焦点会被脑图抢回去，接着粘贴就会多出节点。标注、概要、外框标题和关联线文字也一样。现在文字照常保存，焦点留在你点的地方。\n  - 点过节点，再点笔记里的复选框，按键还是会落到脑图上：粘贴会多出节点，按退格或 ⌘ / Ctrl+X 会删掉选中的节点。现在同一窗口里切到别的标签页后，脑图不再接收按键和粘贴，选中的节点不变；切回来可以接着用键盘操作。\n  - 在笔记里嵌入的脑图中点过节点，再点同一篇笔记里的复选框，粘贴的内容也会进到脑图里，现在不会了。\n  - 脑图移到新窗口后，在原来窗口的阅读视图里粘贴，脑图也会多出节点，现在不会了。",
  "en": "### Fixed\n- Pasting in a note could add topics to a mind map instead (#64):\n  - While editing a topic, a single click in a note's text, title or properties let the mind map take the focus back, so the next paste added topics. Callouts, summaries, boundary titles and relationship labels did the same. Your text is still saved, and the focus now stays where you clicked.\n  - After selecting a topic and then clicking a checkbox in a note, keys still went to the mind map: pasting added topics, and Backspace or ⌘ / Ctrl+X deleted the selected topic. When you switch to another tab in the same window, the mind map no longer receives keys or pastes. The topic stays selected, and you can use the keyboard again when you switch back.\n  - After selecting a topic in a mind map embedded in a note and then clicking a checkbox in the same note, pasting no longer adds to the mind map.\n  - After moving a mind map to a new window, pasting in Reading view in the original window no longer adds topics."
 },
 {
  "version": "1.2.0",
  "date": "2026-11-30",
  "zh": "### 新增\n- 新增 5 个命令：给选中的节点添加任务、移除任务、标记任务为完成 / 未完成，设置、移除同级编号。都可以在「设置 ▸ 快捷键」里各绑一个键，选中多个节点时一起生效。没有默认快捷键，⌘ / Ctrl+L 和「选中节点的同级编号（开 / 关）」照旧（B 站反馈）。\n\n### 修复\n- 底部的工具栏变成一条空框，点「展开工具栏」没反应（#63）：别的插件（比如 Mindmap NextGen）也在用 `.mm-toolbar` 这个类名，它们的样式让收起用的小把手一直显示，还可能盖住整条工具栏。工具栏的类名改成 `gg-mm-toolbar`，和它们互不影响。自己写的 CSS 片段里用了 `.mm-toolbar` 或 `.mm-toolbar-handle` 的，要改成 `.gg-mm-toolbar`、`.gg-mm-toolbar-handle`。\n- 安卓手机、平板上双击节点编辑时，不管「进入编辑节点时」选的是什么，都会变成只选中点到的那个词，打字就会替换掉它（#60）。现在按设置来：光标放在末尾，或者全选文字。\n- 安卓手机、平板上编辑节点时，点一下别处，光标挪不过去。现在点哪里光标就到哪里。\n- 安卓手机、平板上双击节点里的图片，大图刚打开就关掉了，看起来像没反应。现在能正常查看。\n- 节点里的表格：格子开头、末尾的换行不再丢失；安卓上编辑格子时也能点一下移动光标（随 gogoga Table 同步）。\n- 右键「转为自由主题」后，节点留在原地，会和补上来的节点、备注重叠（#64）。现在原地会重叠时，整个分支移到最近的空白处，也避开标注、概要、外框、连线和其他自由主题，画布跟过去；撤销一次就还原。原地不重叠的、自己拖出来的位置不变。\n- 双击图片看大图时，细长或很宽的图会缩得很小，也不能缩放（#63）。现在这类图先按能看清的大小显示，长图从顶部、宽图从左边看起，其他图片照旧完整显示。可以用滚轮或双指缩放、按住拖动，双击在完整显示和原始大小之间切换；点空白处、右上角的 × 或按 Esc 关闭，点图片不再关闭。备注里的图片也一样。",
  "en": "### Added\n- Five new commands: make the selected nodes tasks, remove their task checkboxes, mark the selected tasks done / not done, and turn numbering on or off for the selected nodes and their siblings. Each can have its own key in Settings → Hotkeys, and they work on several selected nodes at once. They have no default hotkeys; ⌘ / Ctrl+L and \"Number the selected nodes and their siblings (on / off)\" work as before (Bilibili feedback).\n\n### Fixed\n- The toolbar no longer shows up as an empty bar whose \"Show toolbar\" button does nothing (#63). Other plugins, such as Mindmap NextGen, also use the class name `.mm-toolbar`, and their styles kept the small handle for the collapsed toolbar visible and could stretch it over the whole toolbar. The toolbar now uses `gg-mm-toolbar`, so the plugins' styles no longer affect each other. If your CSS snippets use `.mm-toolbar` or `.mm-toolbar-handle`, change them to `.gg-mm-toolbar` and `.gg-mm-toolbar-handle`.\n- On Android phones and tablets, double-tapping a topic to edit it selected only the word you tapped, whatever \"When editing a node\" was set to, so typing replaced that word (#60). It now follows the setting: the cursor goes to the end, or all the text is selected.\n- On Android phones and tablets, tapping elsewhere in the text while editing a topic didn't move the cursor. It now goes where you tap.\n- On Android phones and tablets, double-tapping an image in a topic opened the full view and closed it again right away, so nothing seemed to happen. The image now stays open.\n- Tables in topics: line breaks at the start or end of a cell are no longer lost, and on Android you can tap to move the cursor while editing a cell (synced from gogoga Table).\n- After right-clicking a topic and choosing **Make floating topic**, it stayed where it was and overlapped the topics and notes that moved into its place (#64). If it would overlap, its whole branch now moves to the nearest free space, also avoiding callouts, summaries, boundaries, lines and other floating topics, and the canvas follows. One undo restores everything. Topics that don't overlap anything, and topics you drag out yourself, stay where they are.\n- When viewing an image large, long and narrow or very wide images shrank to almost nothing and couldn't be zoomed (#63). They now open at a readable size, long ones from the top and wide ones from the left; other images still show in full. Zoom with the wheel or two fingers, drag to move, and double-click to switch between the whole image and its original size. Click empty space or the × in the top-right corner, or press Esc, to close; clicking the image no longer closes it. This includes images in notes."
 },
 {
  "version": "1.1.7",
  "date": "2026-11-29",
  "zh": "### 修复\n- 节点里的表格：打开 Obsidian 的「严格换行」后，格子里分的行不再连成一行（随 gogoga Table 同步）。",
  "en": "### Fixed\n- Tables in topics: with Obsidian's \"Strict line breaks\" setting on, lines in a cell no longer run together into one line (synced from gogoga Table)."
 },
 {
  "version": "1.1.6",
  "date": "2026-11-29",
  "zh": "### 修复\n- 编辑节点、节点里的表格时，输入法一上屏就刷新链接的颜色，避免 `[[` 后面打的字还是灰的（B 站反馈）。",
  "en": "### Fixed\n- While editing a topic or a cell of a table in a topic, link colors are now refreshed as soon as an input method (such as Chinese pinyin) commits text, so that text typed after `[[` doesn't stay gray (reported on Bilibili)."
 },
 {
  "version": "1.1.5",
  "date": "2026-11-29",
  "zh": "### 修复\n- 节点里的表格：打开 Obsidian 的「从右到左」后，方向键、拖列宽、行手柄、填充柄、冻结首列、横向滚动、菜单里的左右都按屏幕上的方向来，不再是反的（随 gogoga Table 同步）。",
  "en": "### Fixed\n- Tables in topics: with Obsidian's \"Right-to-left (RTL)\" setting on, arrow keys, column resizing, the row handle, the fill handle, a frozen first column, sideways scrolling and the left / right menu items now follow the direction on screen instead of being reversed (synced from gogoga Table)."
 },
 {
  "version": "1.1.4",
  "date": "2026-11-28",
  "zh": "### 新增\n- 主工具栏可以单独收起（#61）：点工具栏最后的箭头，工具栏收起，原来的角落只留一个小把手，点它展开。所有打开着的脑图一起收起，重新打开也记得。命令「隐藏 / 显示工具栏」可以在「设置 ▸ 快捷键」里绑一个键。不想像禅模式那样把所有东西都藏起来时用它。\n\n### 修复\n- 开着「用文件名作中心主题」时，在库里给别的文件改名或移动别的文件，正打开着的脑图的中心主题会被改成那个文件的名字，接着再编辑，脑图文件也会被改名（#59）。现在只有改这张图自己的文件名时，中心主题才跟着变。",
  "en": "### Added\n- The main toolbar can be collapsed on its own (#61): click the arrow at the end of the toolbar and it folds away, leaving a small handle in its corner that brings it back. It applies to every open map and is remembered. The command \"Hide / show toolbar\" can be given a hotkey under Settings ▸ Hotkeys. Use it when you don't want zen mode to hide everything.\n\n### Fixed\n- With \"Use the file name as the central topic\" on, renaming or moving another file in the vault changed the open map's central topic to that file's name, and editing the map afterwards renamed the map file too (#59). The central topic now only follows renames of the map's own file."
 },
 {
  "version": "1.1.3",
  "date": "2026-11-28",
  "zh": "### 改进\n- 编辑节点时，`[[笔记]]`、`[文字](网址)` 这些链接显示成链接色，`[[`、`]]` 变淡，和 Obsidian 编辑器里一样；正在打的 `[[…` 也是链接色（B 站反馈）。中心主题这种深色底的节点保持原来的字色、加下划线。\n- 输入 `[[` 的补全里，名字差不多时笔记排在图片等附件前面；节点里的表格也一样（B 站反馈）。\n\n### 修复\n- 安卓平板上连线和节点对不上，越往外错得越多（华为、小米平板，B 站反馈，#62）。屏幕缩放倍率是小数（比如 1.75、2.25）的设备上，连线整层被缩放了，现在和节点对齐。\n- 开着「备注展开显示」时拖动节点：插入位置的提示线画在了上一个节点的备注框中间，拖到带备注的最后一个节点下方也放不下去（B 站反馈）。现在提示线画在备注框下面，备注框下方也能放。\n- 节点里的表格：编辑格子时选中文字再粘贴网址，会变成 `[文字](网址)`（随 gogoga Table 同步）。",
  "en": "### Changed\n- While editing a topic, links such as `[[note]]` and `[text](url)` are shown in the link color with faded `[[` and `]]`, like in Obsidian's editor, including a `[[…` you're still typing (reported on Bilibili). On dark topics such as the central topic they keep the text color and get an underline.\n- In the `[[` suggestions, notes now come before images and other attachments with similar names, in tables inside topics too (reported on Bilibili).\n\n### Fixed\n- On Android tablets, branch lines didn't line up with topics and drifted further apart away from the center (Huawei and Xiaomi tablets, reported on Bilibili, #62). On screens with a fractional scale factor such as 1.75 or 2.25 the whole line layer was scaled; lines now line up with topics.\n- With \"Expand notes\" on, dragging a topic drew the insertion line through the middle of the previous topic's note, and you couldn't drop below the last topic when it had a note (reported on Bilibili). The line is now drawn below the note, and you can drop below it.\n- Tables in topics: selecting text in a cell and pasting a URL now turns it into `[text](url)` (synced from gogoga Table)."
 },
 {
  "version": "1.1.2",
  "date": "2026-11-27",
  "zh": "### 修复\n- 编辑外框标题、概要文字时一个字占一行，提交后才恢复成一行（B 站用户反馈）。现在打字时编辑框跟着文字变宽，保持一行。",
  "en": "### Fixed\n- Editing a boundary title or summary text put one character on each line until you finished editing (reported on Bilibili). The edit box now grows with the text and stays on one line."
 },
 {
  "version": "1.1.1",
  "date": "2026-11-27",
  "zh": "### 新增\n- 命令「插入脑图（代码块）」：在 Markdown 笔记的光标处插入一个 `mindmap` 代码块，带好中心主题，插完直接显示成脑图（光标所在行有字时另起一行）。打开 Obsidian 的「斜杠命令」核心插件后，在笔记里打 `/插入脑图` 就能调出来（#54）。\n- 设置「编辑与操作 ▸ 自动配对引号、括号」（默认关）：编辑节点时打左引号、左括号、左书名号自动补上右边的，光标停在中间，支持 “” ‘’ \"\" '' （） () 《》 「」；选中文字时把它包起来；接着打右边那个直接跳过去，在空的一对中间按退格两边一起删。中文输入法打的标点也一样（#55）。\n- 工具栏可以加一个「浮动工具栏开 / 关」按钮，一键开关「选中节点时显示浮动工具栏」，亮着是开。默认不显示，在「设置 ▸ 工具栏与颜色 ▸ 主工具栏的按钮」里打开（#56）。\n\n### 改进\n- 跟随当前笔记：开了几个窗口（比如另一块屏幕上单独开了一个窗口）时，脑图只跟同一个窗口里的笔记，两个窗口各开一套笔记和脑图不会再交叉跟随；窗口里没有脑图时，才跟别的窗口里的脑图（#56）。",
  "en": "### Added\n- \"Insert mind map (code block)\" command: inserts a `mindmap` code block with a central topic at the cursor in a Markdown note, shown as a mind map right away (if the line has text, the block goes on its own line). With Obsidian's Slash commands core plugin on, type `/Insert mind map` in a note (#54).\n- Setting \"Editing and interaction ▸ Auto-pair quotes and brackets\" (off by default): while editing a node, typing an opening quote, bracket or guillemet adds the closing one and puts the cursor in between: “” ‘’ \"\" '' （） () 《》 「」. With text selected, it wraps the text; typing the closing one right after steps over it, and Backspace between an empty pair removes both. Works with punctuation typed through a Chinese input method too (#55).\n- A \"Floating toolbar on / off\" toolbar button turns \"Floating toolbar on selected nodes\" on or off in one click; it's highlighted while on. It's hidden by default: turn it on under Settings ▸ Toolbars and colors ▸ Main toolbar buttons (#56).\n\n### Changed\n- Follow the active note: with more than one window open (say, a separate window on another screen), a map follows only notes in its own window, so two windows that each have a note and a map no longer follow each other's notes. If a window has no map, notes there still drive a map in another window (#56)."
 }
];
