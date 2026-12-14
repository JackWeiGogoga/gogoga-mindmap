// 构建时由 scripts/gen-whatsnew.mjs 从 CHANGELOG 生成，别直接改
export const WHATS_NEW: { version: string; date: string; zh: string; en: string }[] = [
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
 },
 {
  "version": "1.32.2",
  "date": "2026-12-13",
  "zh": "### 修复\n- 用格式栏加下划线、加粗、上色时，选中的字挨着已有的高亮、加粗或颜色的开头或结尾，加上的格式会和原来的交错，显示时露出 `==`、`</u>`、`<span …>` 这些源码（群友反馈）。现在选区碰到看不见的标记会自动退到里面，只盖住一段格式一半时扩到整段，标签不再交错。",
  "en": "### Fixed\n- Adding underline, bold or color from the format bar to text right at the start or end of existing highlight, bold or color could interleave the tags, so markup like `==`, `</u>` or `<span …>` showed up (group chat feedback). Selections now step inside hidden markers and grow to cover a whole format they only half cover, so tags no longer cross."
 },
 {
  "version": "1.32.1",
  "date": "2026-12-13",
  "zh": "### 修复\n- 关联线、标注的颜色菜单里，每种颜色前面都是同一个空心圈，看不出是什么颜色。现在圈涂成对应的颜色。\n- 「间距」调小后，折叠一个分支，折叠按钮会往外跳一截，离节点比展开时远（群友反馈）。现在折叠前后按钮位置一样。",
  "en": "### Fixed\n- In the color menus for relationship lines and callouts, every color showed the same empty circle. The circles now show their colors.\n- With a smaller Spacing, folding a branch made its fold button jump outward, farther from the topic than when expanded (group chat feedback). The button now stays put when you fold."
 },
 {
  "version": "1.32.0",
  "date": "2026-12-13",
  "zh": "### 新增\n- 节点里的图片可以放在文字左边或右边（#84）：右键带图片的节点 →「图片位置」，选在文字上面、下面、左边或右边。节点里只有一张图片、并且在文字最前或最后时才有这一项。打开 XMind 文件时，图片在文字左右的主题也照样左右排。",
  "en": "### Added\n- Images in a topic can sit to the left or right of the text (#84): right-click a topic with an image → Image position, then pick above, below, left or right of the text. It's there when the topic has one image at the start or end of its text. XMind files with images beside the text open the same way."
 },
 {
  "version": "1.31.0",
  "date": "2026-12-13",
  "zh": "### 新增\n- 关联线上的文字能换行：和概要一样，编辑时按 Shift+Enter 换行，回车完成。\n\n### 修复\n- 节点表格：第一列竖着合并单元格后，合并区下面几行的第二列会变粗（或换了字体），主题或 CSS 片段给每行第一个格子设了样式时会这样。现在只有真正的第一列跟着这类样式走。",
  "en": "### Added\n- Relationship labels can have line breaks: as with summaries, press Shift+Enter while editing for a new line and Enter to finish.\n\n### Fixed\n- Table topics: after merging cells down the first column, the next cell in the merge's lower rows could turn bold (or change font) with themes or CSS snippets that style the first cell of each row. Only the real first column follows that style now."
 },
 {
  "version": "1.30.0",
  "date": "2026-12-12",
  "zh": "### 新增\n- 关联线可以单独改颜色（#83）：右键线 →「线条颜色」，线和箭头一起变，颜色和节点颜色是同一套。\n- 关联线文字能用格式栏（#83）：和概要一样，编辑时选中文字可以加粗、斜体、改文字颜色、上荧光笔，⌘B、⌘I、⌘U 这些快捷键也能用。\n\n### 改进\n- 节点整段文字设了颜色时，自动编号跟着用这个颜色（#83），不再是固定的浅灰。\n- 表格节点的样式加「跟随主题」：表头和边框用主题给 Obsidian 表格设的样式。\n- 手机、平板上点一下已经选中的节点就进入编辑，光标放在点的位置，不用再双击（B 站用户反馈）。双击照旧按设置全选或把光标放到末尾。\n\n### 修复\n- 导入 XMind 时节点上的超链接不见了（B 站用户反馈）：网址、本地文件写成 `[文字](地址)`，附件按原来的文件名存进 vault，跳到另一个主题的写成笔记内的链接。带不过来的（跳到别的 XMind 文件、跳到找不到的主题、文件里缺附件）在顶部提示里算上。\n- 手机、平板上编辑节点时长按文字，出不来复制、搜索这些系统菜单，还会直接退出编辑（B 站用户反馈）。现在长按照常选字、弹系统菜单；标注、概要、关联线文字、备注卡片里也一样。",
  "en": "### Added\n- Relationship lines can have their own color (#83): right-click a line → Line color. The line and its arrows change together, using the same colors as topics.\n- Relationship labels get the format bar (#83): as with summaries, select text while editing to make it bold or italic, color it or highlight it. Shortcuts like ⌘B, ⌘I and ⌘U work too.\n\n### Improved\n- When a topic's whole text has a color, its automatic number uses that color too (#83) instead of a fixed light gray.\n- Table topics get a \"Follow theme\" style: the header and borders use what your theme sets for Obsidian tables.\n- On phones and tablets, tapping a topic that is already selected starts editing with the cursor where you tapped; no more double tap (Bilibili feedback). Double tap still selects all or puts the cursor at the end, as set in settings.\n\n### Fixed\n- Importing XMind dropped topic hyperlinks (Bilibili feedback): web and local file links become `[text](address)`, attachments are saved into the vault under their original names, and links to another topic become links within the note. Links that can't come along (to another XMind file, to a missing topic, or an attachment missing from the file) are counted in the notice at the top.\n- On phones and tablets, long-pressing text while editing a topic didn't bring up the system menu (copy, search…) and ended editing (Bilibili feedback). Long press now selects text and shows the system menu as usual, also in callouts, summaries, relationship labels and note cards."
 }
];
