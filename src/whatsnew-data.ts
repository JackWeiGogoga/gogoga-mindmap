// 构建时由 scripts/gen-whatsnew.mjs 从 CHANGELOG 生成，别直接改
export const WHATS_NEW: { version: string; date: string; zh: string; en: string }[] = [
 {
  "version": "1.2.4",
  "date": "2026-11-30",
  "zh": "### 改进\n- 拖动自由主题时，子节点、连线、备注、外框等会实时跟着鼠标走，停在哪就放在哪（#64）。以前看到的影子和松手后的位置对不上，节点移动的距离也比鼠标短。在左右分布的思维导图里，拖过中心主题，子节点会立刻换边；拖到能挂上去的位置，分支会变淡，方便看清要挂到哪里。\n- 可以多选几个自由主题一起拖。\n- 打开「把节点拖到空白处变成自由主题」后，影子会对准按住的节点松手后所在的位置。\n- 拖节点时可以按 Esc 取消。拖着时滚动或缩放画布，拖着的节点仍会对准鼠标。\n\n### 修复\n- 同时打开「和 Markdown 分屏联动」和「跟随当前笔记」时，先点分屏里的另一篇笔记，再点回来，笔记会跳回上次所在的标题（#65）。脑图在另一个窗口，或者笔记在阅读模式时会这样。现在笔记会停在你点的位置，脑图也会跟过来；点脑图节点时，笔记照常跳过去。",
  "en": "### Changed\n- When you drag a floating topic, its subtopics, lines, notes, boundaries and everything else in the branch now follow the pointer, and the branch stays exactly where you drop it (#64). Before, the preview didn't match where the topic landed, and the topic moved less than the pointer. In the **Mind map (left and right)** layout, subtopics switch sides as soon as you cross the central topic. Over a spot where the branch can attach, it fades so you can see where it will go.\n- You can select several floating topics and drag them together.\n- With **Drag a topic to empty space** on, the preview now lines up with where the topic you're holding will land.\n- Press Esc while dragging to cancel. If you scroll or zoom the map while dragging, what you're dragging stays under the pointer.\n\n### Fixed\n- With **Sync with Markdown side by side** and **Follow the active note** both on, clicking another note in a split and then clicking back made the note jump to the heading you were on before (#65). This happened when the map was in another window, or the note was in Reading view. The note now stays where you click, and the map follows; clicking a topic still moves the note to it."
 },
 {
  "version": "1.2.3",
  "date": "2026-11-30",
  "zh": "### 改进\n- 打开「在笔记里隐藏格式标签」后，Markdown 笔记实时预览里的 `<br>` 会一直显示成换行（群友反馈）。以前光标挨着 `<br>` 时，它会露出来，几行文字变成一行。现在方向键能一步跳过它，退格或 Delete 能一次删掉；笔记里存的还是 `<br>`。代码、公式、注释、表格和源码模式不变。",
  "en": "### Changed\n- With **Hide format tags in notes** on, `<br>` always shows as a line break in the Live Preview of Markdown notes (user feedback). Before, the tag appeared when the cursor was next to it, and the lines joined into one. Arrow keys now move past it in one step, and Backspace or Delete removes it in one go; the note still stores `<br>`. Code, math, comments, tables and Source mode are unchanged."
 },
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
 }
];
