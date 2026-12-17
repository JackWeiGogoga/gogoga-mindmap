// 构建时由 scripts/gen-whatsnew.mjs 从 CHANGELOG 生成，别直接改
export const WHATS_NEW: { version: string; date: string; zh: string; en: string }[] = [
 {
  "version": "1.48.0",
  "date": "2026-12-17",
  "zh": "### 改进\n- 手机上（gogoga-mindmap#92）：弹出输入法给节点打字时，底部工具栏自动让开，不再挡住正在编辑的节点，节点也会挪回输入法上面。收起输入法或编辑完，工具栏回来；你原来有没有收起工具栏不受影响。\n- iPad 等触屏：手指或笔在节点、展开的备注卡片上滑动，现在只是拖动画布，不会选中节点、也不弹浮动工具栏。点一下节点是选中，按住照旧拖动节点；笔和手指一样。长按备注卡片里的文字就是选文字，不弹菜单。鼠标操作不变。\n- 笔记里的大表格切到阅读视图更快（跟上表格插件）：表格画出来以后不再让页面多排好几遍版。\n\n### 修复\n- 安卓：双击备注卡片编辑时，输入法一弹出编辑框就关掉的问题修好了。输入法会挡住正在打的那一行时，脑图和编辑框一起往上挪。\n- 笔记改名或移到别的文件夹以后，里面的脑图（代码块、`![[脑图]]` 嵌入）在重开笔记前一直用旧路径：代码块脑图里改节点写不回去（提示找不到文件），重开后改动就没了；相对路径的图片、链接和链接补全也按旧位置算。现在跟着笔记现在的路径走。",
  "en": "### Improved\n- Phones (gogoga-mindmap#92): while you type in a node with the on-screen keyboard up, the bottom toolbar steps aside so it no longer covers the node, and the node is moved back above the keyboard. The toolbar comes back when the keyboard closes or you finish editing; whether you had it collapsed is kept.\n- iPad and other touch screens: swiping a finger or pen across a node or an open note card now just moves the map; it no longer selects the node or pops up the floating toolbar. Tap a node to select it, or hold it to drag as before; a pen works like a finger. Long-pressing text in a note card selects text without opening a menu. The mouse works as before.\n- Big tables in notes open faster in reading view (from gogoga Table): the page no longer re-lays itself out several extra times right after the table is drawn.\n\n### Fixed\n- Android: double-tapping a note card to edit it no longer closes the editor as soon as the keyboard comes up. If the keyboard would cover the line you're typing, the map and the editor move up together.\n- After renaming a note or moving it to another folder, mind maps in it (code blocks and embedded `![[map]]`) used the note's old path until the note was reopened: edits in a code-block map failed to save (\"file not found\") and were lost on reopen, and relative image paths, links and link suggestions were resolved from the old location. They now follow the note's current path."
 },
 {
  "version": "1.47.0",
  "date": "2026-12-16",
  "zh": "### 新增\n- 节点里的表格可以隐藏列（跟上表格插件 0.59.0）：列菜单「隐藏这一列」，选着几列时右键「隐藏这几列」。隐藏后节点跟着变窄，表头边线上留一个小标记，点一下就显示回来。格子里的内容都还在笔记里，只是不显示。\n\n### 改进\n- 只读的脑图和背诵模式里，单击节点表格里的图片就打开看大图，能在这张表看得见的图片之间左右切换。\n- 画布上显示的备注里有表格时，单击表格里的图片也打开看大图，能在整张表的图片之间左右切换。",
  "en": "### Added\n- Tables in nodes can hide columns (matching gogoga Table 0.59.0): **Hide this column** in the column menu, or right-click a selection that spans several columns and choose **Hide these columns**. The node gets narrower, and a small mark on that header border shows the columns again with one click. The cells stay in the note; they just aren't shown.\n\n### Improved\n- In a read-only map and in recite mode, a single click on an image in a node's table opens it large, and you can step through the table's visible images.\n- When a note shown on the canvas has a table, a single click on an image in it opens it large too, stepping through the images in that table."
 },
 {
  "version": "1.46.0",
  "date": "2026-12-16",
  "zh": "### 改进\n- 脑图里的表格跟上表格插件 0.58.0：节点表格左上角菜单的列宽选「撑满」时，表格注释里也会记上撑满（`\"fit\":1`），「撑满」按钮一直亮着。这篇笔记用装了表格插件 0.58.0 的编辑器打开时，这张表会跟着页面宽度放大缩小。节点里、备注面板里的表格和以前一样，按存的列宽显示。",
  "en": "### Changed\n- Tables in mind maps follow gogoga Table 0.58.0: choosing **Fit** under Widths in a node table's menu now also marks the table as Fit (`\"fit\":1` in its comment), and the Fit button stays lit. If the note is opened in the editor with gogoga Table 0.58.0, that table keeps filling the page as it gets wider or narrower. Inside nodes and in the note panel, tables look the same as before and keep their saved widths."
 },
 {
  "version": "1.45.0",
  "date": "2026-12-16",
  "zh": "### 新增\n- 一下选中整个分支（gogoga-mindmap#91）：右键 →「折叠与视图」→「选中整个分支」，这个节点和它下面所有节点一起选上，折叠起来的也算；多选几个节点再用，就把这几个分支都选上。选中后可以整个分支一起清除颜色、清除标记、固定显示或收起备注。也注册成了命令，可以在「设置 → 快捷键」里绑键。",
  "en": "### Added\n- Select a whole branch at once (gogoga-mindmap#91): right-click → Fold & view → Select whole branch selects the node and every topic below it, folded ones included; with several nodes selected, it selects all their branches. Then clear colors or markers, or show or hide notes, for the whole branch in one go. It's also a command you can bind a key to in Settings → Hotkeys."
 },
 {
  "version": "1.44.0",
  "date": "2026-12-16",
  "zh": "### 新增\n- 在任意节点上汇总任务完成度（gogoga-mindmap#91）：右键 →「更多」→「显示任务汇总」，这个节点显示它下面所有任务完成了多少，比如几个分组的上一级、中心主题。记在节点的注释里（`%%progress%%`）；多台设备同步的话请都更新，旧版本不认识这个标记，会把这个节点的整段注释当普通文字。设置「任务完成度」开着时才有这一项。\n\n### 改进\n- 任务完成度连中间隔着普通节点（比如分组）的任务也一起算（gogoga-mindmap#91）：「清单」下面有任务 A、B，还有个分组「待办」里放着任务 C，「清单」现在显示 0/3，不再是 0/2；「待办」照样显示它自己的 0/1。哪些节点显示完成度不变。\n\n### 修复\n- 任务完成度放在文字下面时，节点的折叠按钮比连线低一截，没对齐。\n- 使用指南和 README 里说点方框会在「未完成 → 完成 → 去掉」之间切换，实际只在未完成和完成之间切换（gogoga-mindmap#91）。说明改正了：去掉方框用右键菜单「任务复选框」或 Ctrl/⌘ + L。",
  "en": "### Added\n- Task progress totals on any node (gogoga-mindmap#91): right-click → More → Show task summary, and the node shows how many of all the tasks below it are done, for example on the node above several groups or on the central topic. It's saved in the node's comment (`%%progress%%`); if you sync across devices, update them all, since older versions don't know this marker and treat that node's whole comment as plain text. The item appears while the Task progress setting is on.\n\n### Improved\n- Task progress now also counts tasks under plain nodes in between, such as groups (gogoga-mindmap#91): if \"List\" has tasks A and B plus a group \"To do\" holding task C, \"List\" shows 0/3 instead of 0/2, and \"To do\" still shows its own 0/1. Which nodes show progress is unchanged.\n\n### Fixed\n- With task progress below the text, the node's fold button sat lower than the branch line.\n- The usage guide and README said clicking a checkbox cycles through incomplete, complete and removed; it only toggles between incomplete and complete (gogoga-mindmap#91). The docs now say so: remove the checkbox with Task checkbox in the right-click menu or Ctrl/⌘ + L."
 },
 {
  "version": "1.43.0",
  "date": "2026-12-16",
  "zh": "### 新增\n- 嵌入的脑图可以停在上次的位置（gogoga-mindmap#90）：设置「嵌入的脑图打开时停在哪」选「上次的位置」，`![[脑图]]` 和代码块里的脑图都停在上次拖到、缩放到的地方，重启 Obsidian 后也记得；点工具栏的「适应画布」回到整张图。默认还是「适应画布并居中」。\n\n### 改进\n- 节点里的表格：选中整张表按 Backspace 先清空，格子都空了再按一次删掉这张表（和表格插件一样），⌘Z 能撤回。",
  "en": "### Added\n- Embedded mind maps can open where you left them (gogoga-mindmap#90): set \"Where embedded maps open\" to \"Where I left it\", and `![[map]]` embeds and mindmap code blocks open at the position and zoom you last dragged to, also after restarting Obsidian; click Fit on the toolbar to go back to the whole map. \"Fit and center\" stays the default.\n\n### Improved\n- Tables in topics: with the whole table selected, Backspace clears it first; pressing it again on the now empty table deletes it (same as the Table plugin), and ⌘Z undoes."
 },
 {
  "version": "1.42.0",
  "date": "2026-12-15",
  "zh": "### 新增\n- 脑图里的表格加了「无边框」样式（和表格插件 0.56.0 一样）：一条线都没有，适合多栏排版；编辑时鼠标移上去显示淡淡的虚线，阅读视图、导出 PDF 里没有线。\n\n### 改进\n- 脑图里表格左上角的菜单整理了一遍（和表格插件 0.56.0 一样）：样式、行距、文字大小、对齐、列宽、表头行数都排成一排按钮，名字在左边对成一列；开关放在一起。样式改名为网格、极简、三线表、无边框、主题；去掉「跟随设置」，设置里选的那个带小圆点；列宽变成自动、平均、撑满三选一。\n\n### 修复\n- 脑图里表格菜单的按钮鼠标停上去冒出两个一样的提示。",
  "en": "### Added\n- Tables in mind maps get the **None** style (same as gogoga Table 0.56.0): no lines at all, handy for side-by-side layouts; faint dashed lines show while you hover to edit, none in reading view or PDF export.\n\n### Changed\n- The table menu for tables in mind maps is tidier (same as gogoga Table 0.56.0): style, row spacing, text size, align, column widths and header rows are each one row of buttons with names lined up on the left, and the toggles sit together. Styles are renamed Grid, Minimal, 3-line, None and Theme; \"Follow settings\" is gone and the button chosen in settings has a small dot; column widths are a choice of Auto, Even and Fit.\n\n### Fixed\n- Buttons in the table menu for tables in mind maps showed the same tooltip twice."
 },
 {
  "version": "1.41.0",
  "date": "2026-12-15",
  "zh": "### 新增\n- 多了一种结构「表格」：脑图排成一张树状表格，同一层的主题在同一列，上级格子盖住它下面的几行，没有下级的格子一直延伸到最后一列。整张图用：工具栏的结构菜单里选「表格」；只让某个分支用：右键它 →「更多」→「分支结构」→「表格」。分支挂在中心主题左边时，表格往左展开。\n- 表格里用方向键在格子之间走：→ 进下一列，← 回上一级，↑↓ 到正上方、正下方的格子；Tab、Enter 新建的主题直接是格子，折叠、撤销照常用。表格里的主题跟着表格排，不能再单独设结构；备注不展开成卡片（点备注图标看），标注不显示，外框和概要加在整张表外面。多台设备同步的话请都更新，旧版本不认识这种结构，会按默认结构显示。",
  "en": "### Added\n- New structure: Table. The map is laid out as a tree table: topics at the same level share a column, a parent cell spans the rows below it, and cells without subtopics stretch to the last column. For the whole map, pick Table in the structure menu on the toolbar; for one branch, right-click it → More → Branch structure → Table. A table branch on the left of the central topic grows to the left.\n- Move between cells with the arrow keys: → goes to the next column, ← back to the parent, ↑ and ↓ to the cell right above or below. Topics added with Tab or Enter become cells, and folding and undo work as usual. Topics inside a table follow the table and can't have their own structure; notes stay collapsed (click the note icon), callouts aren't shown, and boundaries and summaries go around the whole table. If you sync across devices, update them all: older versions don't know this structure and show the default one instead."
 },
 {
  "version": "1.40.0",
  "date": "2026-12-15",
  "zh": "### 新增\n- 脑图里的表格也可以不要表头（和表格插件 0.55.0 一样，B 站 ZhangLe_1949101 建议）：表格左上角菜单「表头行数」选 0，第一行就画成普通的行，不加粗、没有底色；能在它上面插行、删掉、拖动，排序、合计也算上它。",
  "en": "### Added\n- Tables in mind maps can go without a header, same as gogoga Table 0.55.0 (suggested by ZhangLe_1949101 on Bilibili): pick 0 under **Header rows** in the table menu and the first row is drawn as an ordinary row, without bold text or tint. You can insert rows above it, delete it and drag it, and sorting and totals include it."
 },
 {
  "version": "1.39.0",
  "date": "2026-12-14",
  "zh": "### 新增\n- 脑图可以整篇用列表来写，改起来像大纲笔记，字号统一、层级不限（B 站 U092A、3C电子黑科技建议）。设置「新建脑图默认用」选「列表」，新建的和空白的脑图就从列表写起，默认还是标题；已经有节点的脑图照原来的写法，不受影响。\n- 整篇在标题和列表之间转换：右键中心主题 →「更多」→「整篇转为列表」或「整篇转为标题」，也有对应的命令，可以撤销。颜色、备注、概要、关联线都跟着走。转成标题时只转到「标题的最深级别」，更深的还是列表。别的笔记里有链接指向这篇的标题时，转成列表前会先问一下。\n\n### 改进\n- 开着「只把标题当节点」时，整篇没有标题、只有列表的笔记以前打开是空的，现在列表照样是节点。\n\n### 修复\n- 列表项的子列表后面再写几行文字或一个代码块，脑图会把它拆成两截；这时删掉那个子节点，或者改这个节点的备注，代码块会缺行。现在是完整的一段。\n- 没写字的列表节点存进笔记后，重新打开就不见了。\n- 装了 Outliner 时，在 Markdown 里对带颜色、折叠这些标记的列表项行尾按回车，标记会连同子节点一起跑到新的一行；在下一项开头退格接上来，标记会夹在文字中间失效。标记藏起来的两种显示方式下都修好了。",
  "en": "### Added\n- A whole map can now be written as a list, which edits like an outline: one text size and no depth limit (suggested by U092A and 3C电子黑科技 on Bilibili). Set \"New maps are written as\" to List and new or empty maps start as a list. The default is still headings, and maps that already have nodes keep the way they are written.\n- Convert a whole map between headings and a list: right-click the central topic → More → \"Convert whole map to a list\" or \"Convert whole map to headings\". Both are also commands and can be undone. Colors, notes, summaries and relationships come along. Converting to headings stops at the \"Deepest heading level\"; anything deeper stays a list. If other notes link to headings of this note, you are asked before converting to a list.\n\n### Changed\n- With \"Only headings as nodes\" on, a note with lists but no headings used to open as an empty map. Its list items are now nodes.\n\n### Fixed\n- Several lines of text or a code block after a list item's sub-list were split in two. Deleting that child node or editing the item's note then dropped lines from the code block. They now stay in one piece.\n- List nodes without text disappeared when the note was opened again.\n- With Outliner installed, pressing Enter at the end of a list item that has a color, fold or other marker moved the marker and all child items to the new line, and Backspace at the start of the next item left the marker stuck in the middle of the text. Both are fixed for the two settings that hide markers in notes."
 }
];
