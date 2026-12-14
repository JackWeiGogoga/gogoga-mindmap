// 构建时由 scripts/gen-whatsnew.mjs 从 CHANGELOG 生成，别直接改
export const WHATS_NEW: { version: string; date: string; zh: string; en: string }[] = [
 {
  "version": "1.39.0",
  "date": "2026-12-14",
  "zh": "### 新增\n- 脑图可以整篇用列表来写，改起来像大纲笔记，字号统一、层级不限（B 站 U092A、3C电子黑科技建议）。设置「新建脑图默认用」选「列表」，新建的和空白的脑图就从列表写起，默认还是标题；已经有节点的脑图照原来的写法，不受影响。\n- 整篇在标题和列表之间转换：右键中心主题 →「更多」→「整篇转为列表」或「整篇转为标题」，也有对应的命令，可以撤销。颜色、备注、概要、关联线都跟着走。转成标题时只转到「标题的最深级别」，更深的还是列表。别的笔记里有链接指向这篇的标题时，转成列表前会先问一下。\n\n### 改进\n- 开着「只把标题当节点」时，整篇没有标题、只有列表的笔记以前打开是空的，现在列表照样是节点。\n\n### 修复\n- 列表项的子列表后面再写几行文字或一个代码块，脑图会把它拆成两截；这时删掉那个子节点，或者改这个节点的备注，代码块会缺行。现在是完整的一段。\n- 没写字的列表节点存进笔记后，重新打开就不见了。\n- 装了 Outliner 时，在 Markdown 里对带颜色、折叠这些标记的列表项行尾按回车，标记会连同子节点一起跑到新的一行；在下一项开头退格接上来，标记会夹在文字中间失效。标记藏起来的两种显示方式下都修好了。",
  "en": "### Added\n- A whole map can now be written as a list, which edits like an outline: one text size and no depth limit (suggested by U092A and 3C电子黑科技 on Bilibili). Set \"New maps are written as\" to List and new or empty maps start as a list. The default is still headings, and maps that already have nodes keep the way they are written.\n- Convert a whole map between headings and a list: right-click the central topic → More → \"Convert whole map to a list\" or \"Convert whole map to headings\". Both are also commands and can be undone. Colors, notes, summaries and relationships come along. Converting to headings stops at the \"Deepest heading level\"; anything deeper stays a list. If other notes link to headings of this note, you are asked before converting to a list.\n\n### Changed\n- With \"Only headings as nodes\" on, a note with lists but no headings used to open as an empty map. Its list items are now nodes.\n\n### Fixed\n- Several lines of text or a code block after a list item's sub-list were split in two. Deleting that child node or editing the item's note then dropped lines from the code block. They now stay in one piece.\n- List nodes without text disappeared when the note was opened again.\n- With Outliner installed, pressing Enter at the end of a list item that has a color, fold or other marker moved the marker and all child items to the new line, and Backspace at the start of the next item left the marker stuck in the middle of the text. Both are fixed for the two settings that hide markers in notes."
 },
 {
  "version": "1.38.0",
  "date": "2026-12-14",
  "zh": "### 新增\n- 多了一种结构「纵向时间轴（左右两侧）」（群友建议）：主主题都在主轴上，每个主主题的子主题左右两边都能有。中间插一个主主题，其他的分支不会换边；子主题拖到哪边就固定在哪边，加、删别的子主题它也不动。在工具栏的结构菜单里选，分支和自由主题也能单独用它。原来的「左右交错」不变。多台设备同步的话请都更新，旧版本不认识这种结构，会按默认结构显示。导出 XMind 时换成它的纵向时间轴（左右交错）。",
  "en": "### Added\n- New structure, Timeline (vertical, both sides), suggested in the user group: main topics sit on the axis, and each can have subtopics on the left and the right. Inserting a main topic never flips the others, and a subtopic stays on the side you drag it to even as you add or delete others. Pick it from the structure menu in the toolbar; single branches and floating topics can use it too. The alternating timeline is unchanged. If you sync several devices, update all of them: older versions don't know this structure and fall back to the default one. XMind export turns it into XMind's vertical timeline (alternating)."
 },
 {
  "version": "1.37.2",
  "date": "2026-12-14",
  "zh": "### 改进\n- 设置里调「节点字号」，标注和关联线上的文字也按同样比例放大缩小（#89，caomei2015 建议）。以前只有节点、概要和备注变，这两样一直是固定大小。已经调过这个设置的话，更新后它们会跟着变；没调过的外观不变。",
  "en": "### Changed\n- \"Node text size\" in settings now scales callouts and relationship labels too (#89, suggested by caomei2015). Before, only nodes, summaries and notes changed while these two stayed at a fixed size. If you have already changed this setting they will follow it after updating; at 100% nothing looks different."
 },
 {
  "version": "1.37.1",
  "date": "2026-12-14",
  "zh": "### 修复\n- 换主题、开关 CSS 片段后节点大小变了，打开着的脑图没有跟着重新排版，节点间距不对，要关掉笔记再打开才好（#87，Airpy 发现）。现在会自动重新排版，正在看的节点留在原处。",
  "en": "### Fixed\n- When switching themes or toggling a CSS snippet changed node sizes, open mind maps were not laid out again, so spacing was off until you reopened the note (#87, found by Airpy). They now update automatically, keeping the node you are looking at in place."
 },
 {
  "version": "1.37.0",
  "date": "2026-12-14",
  "zh": "### 新增\n- 节点可以设成「无背景」（#88，Bin-T 建议）：选中节点，点浮动工具栏的第二个圆点「⊘」，或者在「···」色板里选，节点变透明，底下就是画布，连线不变。写进笔记是 `%%none%%`。导出 XMind 时也是无填充，导入 XMind 时没有填充的主题同样显示成无背景。多台设备同步的话请都更新到这一版，旧版本会把 `%%none%%` 当成普通文字显示。\n\n### 改进\n- 浮动工具栏的「清除颜色」改名「主题默认色」，圆点直接显示当前主题给这个节点的底色，点了恢复成它。位置和作用不变。",
  "en": "### Added\n- Nodes can have no background (#88, suggested by Bin-T): select a node and click the second dot (⊘) on the floating toolbar, or pick it in the \"···\" palette. The node turns transparent and shows the canvas behind it; its lines stay. It is saved in the note as `%%none%%`. XMind export writes no fill, and XMind topics without a fill import as no background. If you sync several devices, update all of them: older versions show `%%none%%` as plain text.\n\n### Changed\n- \"Clear color\" on the floating toolbar is now \"Theme default color\". Its dot shows the color the theme gives the selected node, and clicking it goes back to that color. Its place and effect are the same."
 },
 {
  "version": "1.36.0",
  "date": "2026-12-14",
  "zh": "### 新增\n- 节点表格里的图片能拖动调整大小（B 站用户反馈）：鼠标移到图片上，按住右下角的小方块左右拖，宽度写进图片链接，双击小方块恢复默认大小。手机、平板上点一下图片就出现小方块，再点一下进入编辑。\n\n### 改进\n- 节点表格里，图片链接写了宽度的（比如 `![[图.png\\|500]]`）按写的宽度显示，列跟着变宽；以前自动列宽最宽只到 240 像素。",
  "en": "### Added\n- Drag to resize images in node tables (Bilibili feedback): hover an image and drag the small square at its bottom-right corner. The width is saved in the image link, and double-clicking the square resets the size. On phones and tablets, tap the image to show the square, and tap again to edit the cell.\n\n### Changed\n- In node tables, images with a width in their link (such as `![[image.png\\|500]]`) now show at that width and the column grows with them. Auto-width columns used to stop at 240 px."
 },
 {
  "version": "1.35.1",
  "date": "2026-12-14",
  "zh": "### 修复\n- 设置「查看备注窗口的默认大小」对新建备注不起作用，添加备注时打开的编辑框总是一样大（#86，caomei2015 反馈）。现在也按设置的大小打开，留空时和以前一样。",
  "en": "### Fixed\n- \"Default size of the note window\" was ignored when adding a note, so the editor always opened at the same size (#86, reported by caomei2015). It now opens at the size you set; if you leave the setting empty, nothing changes."
 },
 {
  "version": "1.35.0",
  "date": "2026-12-13",
  "zh": "### 新增\n- 节点里的表格插入行、列时可以输入数字（群友反馈）：右键菜单里「插入行」「插入列」右边多了一个数字框，写 10 就一次插 10 行。",
  "en": "### Added\n- Type how many rows or columns to insert in tables inside nodes (group chat feedback): the insert row / column items in the right-click menu now have a number box. Type 10 to insert 10 at once."
 },
 {
  "version": "1.34.0",
  "date": "2026-12-13",
  "zh": "### 新增\n- 导出为 XMind（群友反馈）：视图菜单（右上角 ⋯）或命令「导出为 XMind」，存成 `.xmind` 文件，图片打包在里面，别人用 XMind 打开能接着编辑。节点、备注、颜色、折叠、结构、外框、概要、标注、关联线、自由主题都带过去；有内容变了样（比如节点里的表格放进了备注），导出完会列出来。\n\n### 修复\n- 打开、转换 `.xmind` 文件时，新版 XMind 里给主题填的颜色没带过来。",
  "en": "### Added\n- Export as XMind (group chat feedback): from the view menu (⋯ in the top-right corner) or the \"Export as XMind\" command. Images are packed into the `.xmind` file, so others can open it in XMind and keep editing. Topics, notes, colors, folding, structure, boundaries, summaries, callouts, relationships and floating topics come along; if anything changed (for example, a table in a node moved to the note), a notice lists it after the export.\n\n### Fixed\n- Opening or converting `.xmind` files from recent XMind versions dropped the fill color of topics."
 },
 {
  "version": "1.33.0",
  "date": "2026-12-13",
  "zh": "### 新增\n- 大纲面板多了「备注」页（#85）：按大纲的顺序列出这张图的所有备注，单击定位到节点，双击直接编辑，不用在图上展开。\n- 大纲面板加了搜索框，大纲和备注共用。\n- 大纲面板可以放到脑图右边（#85）：点面板右上角的「换到右边」，会记住，默认还是左边。工具栏、缩略图跟着让位。\n- 备注框的右键菜单多了「收起全部备注」（#85）：单独固定的也一起收。\n\n### 改进\n- 优先级标记从 5 个加到 9 个（群友反馈）。\n- 设置「演示时叶子主题也单独占一步」改成「演示时没有子主题的主题也单独占一步」，说法更好懂（群友反馈）。\n- 焦点在大纲面板里时也能按 ⌘Z 撤销、⌘⇧Z 重做。\n- 画布很窄、底部工具栏排满时，缩略图抬到工具栏上面，不再压住按钮。\n- 打开备注编辑框、什么都没改就关掉，笔记原文一个字符都不动；以前会去掉引用空行的行尾空格。\n- 自由主题的「分支结构」菜单写清楚了没单独设时按什么排（B 站用户反馈）：中心主题是时间轴、鱼骨图时写「默认：逻辑图（向右）」，不再写「跟随上级」让人以为改不了；真的跟着走时写「跟随中心主题」。\n- 自由主题可以选「逻辑图（向左）」了；左右分布的图里，放在左边的自由主题也能选横向时间轴。以前是灰的。\n\n### 修复\n- 装了 gogoga Table 时，往空备注里（或全选备注后）粘贴表格，图上会多出一个同样的表格节点（群友反馈）。现在只贴进备注。",
  "en": "### Added\n- The outline panel has a Notes tab (#85): it lists every note in the map in outline order. Click one to go to its node, double-click to edit it, without expanding notes on the map.\n- The outline panel has a search box, shared by the outline and the notes.\n- The outline panel can sit to the right of the map (#85): click \"Move to the right\" at the top of the panel. It's remembered; the default is still left. The toolbar and minimap make room for it.\n- The right-click menu of a note box has \"Collapse all notes\" (#85), which also collapses notes you kept shown one by one.\n\n### Changed\n- Priority markers now go up to 9 instead of 5 (group chat feedback).\n- The setting \"Leaf topics get their own step when presenting\" is now called \"Topics without subtopics get their own step when presenting\", which is easier to understand (group chat feedback).\n- ⌘/Ctrl+Z and ⌘/Ctrl+Shift+Z undo and redo while the outline panel has the focus.\n- On a narrow canvas where the bottom toolbar takes the full width, the minimap moves above the toolbar instead of covering its buttons.\n- Opening a note's editor and closing it without typing leaves the text exactly as it was. It used to drop trailing spaces on empty quote lines.\n- The Branch structure menu on a floating topic now says which layout applies when none is set (Bilibili feedback): \"Default: …\" when the central topic is a timeline or fishbone, instead of \"Same as parent\", and \"Same as central topic\" when it really follows.\n- Floating topics can now use the logic chart that grows left, and floating topics on the left of a two-sided map can use horizontal timelines. These were grayed out.\n\n### Fixed\n- With gogoga Table installed, pasting a table into an empty note (or over a fully selected one) also added the same table to the map as a new topic (group chat feedback). It now only goes into the note."
 }
];
