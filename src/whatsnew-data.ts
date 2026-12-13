// 构建时由 scripts/gen-whatsnew.mjs 从 CHANGELOG 生成，别直接改
export const WHATS_NEW: { version: string; date: string; zh: string; en: string }[] = [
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
 },
 {
  "version": "1.29.0",
  "date": "2026-12-12",
  "zh": "### 改进\n- 概要文字和它括住的节点一样大：以前固定比节点小一号，也不跟设置里的脑图字号变。现在按层级的样式、自定义主题、脑图字号都跟着走；某个节点自己放大缩小不影响概要。\n\n### 修复\n- 表格节点：格子里一整行只有 `#`、`-`、`*`、`>`、`1.`、`---` 这类符号时显示不出来，现在原样显示。",
  "en": "### Improved\n- Summary labels now match the size of the topics they cover. They used to be a fixed size smaller than topics and ignored the map font size setting; now they follow level styles, custom themes and the map font size. Resizing a single topic doesn't change its summary.\n\n### Fixed\n- Table topics: a cell line holding only `#`, `-`, `*`, `>`, `1.`, `---` and the like showed up blank; it now shows the characters as typed."
 },
 {
  "version": "1.28.0",
  "date": "2026-12-11",
  "zh": "### 改进\n- 节点表格粘贴带图片、带合并单元格的表格：从 Excel、飞书、网页复制的表格，图片不再丢（网上的图写成 `![](网址)`，嵌在网页里或电脑上的图存成附件），原表里合并的单元格贴过来也是合并的。",
  "en": "### Improved\n- Pasting into node tables keeps images and merged cells: tables copied from Excel, Feishu or web pages no longer lose their images (web images become `![](url)`, embedded or local images are saved as attachments), and merged cells stay merged."
 },
 {
  "version": "1.27.0",
  "date": "2026-12-11",
  "zh": "### 新增\n- 标题栏改名（#82）：脑图视图顶部的标题和 Markdown 视图一样，点进去就能改文件名，回车或点别处保存，Esc 取消。关了「用文件名作为中心主题」也能改，不用再切回 Markdown。名字里有 / 之类的字符、或者已有同名文件时会提示，不改名。\n- 样式应用到同一层 / 整个分支（B 站反馈）：右键节点 →「更多」→「样式应用到」，选「同一层的所有主题」或「整个分支」，把这个节点的节点颜色、整段文字颜色和文字大小套到它们身上（这个节点没设的，别的节点上也去掉），⌘Z 一次撤回。宽度、折叠、编号、外框这些不动。",
  "en": "### Added\n- Rename from the title bar (#82): the title at the top of the mind map view works like the Markdown view's. Click it to rename the file, press Enter or click elsewhere to save, Esc to cancel. It works with \"Use the file name as the central topic\" off, so you no longer need to switch back to Markdown. A name with / and similar characters, or one already taken, shows a notice and isn't used.\n- Apply a topic's style to its level or branch (user feedback): right-click a topic → More → Apply style to, then pick \"Every topic at this level\" or \"The whole branch\". Its node color, whole-text color and text size are copied over (what it doesn't set is cleared on the others), and one ⌘Z undoes it. Width, folding, numbering and boundaries stay as they are."
 },
 {
  "version": "1.26.0",
  "date": "2026-12-11",
  "zh": "### 新增\n- 看大图能切换：脑图里有几张图时，按 ← / →、点两边的箭头或左右滑，切到上一张、下一张，右下角显示「3 / 7」。",
  "en": "### Added\n- The image viewer can switch images: when the mind map has several images, press ← / →, click the arrows on either side or swipe to go to the previous or next one. The bottom right shows \"3 / 7\"."
 },
 {
  "version": "1.25.0",
  "date": "2026-12-10",
  "zh": "### 新增\n- 编辑节点时可以在光标处拆开：光标停在文字中间按 Tab，光标后面的字变成这个节点的子节点；按 ⌘↵（Windows 上是 Ctrl+Enter），变成下一个兄弟节点。拆完接着编辑新节点，⌘Z 一次撤回。光标在开头、末尾或选中了一段字时照旧：Tab 新建空的子节点，⌘↵ 插入父节点。光标落在链接、公式里时会挪到它后面再拆，颜色、粗体这些格式两段都保留（小红书反馈）。\n\n### 修复\n- 设置「打 1. 开始编号」会把正文里的数字当成序号悄悄删掉：比如在第 2 个节点写「1、2、3号楼」，开头的「1、」没了，整组变成编号；笔记里本来就以「1、」开头的节点，进编辑不改字直接回车也会被删（群友反馈）。现在只有这次新打的、和位置对得上的序号才会开始编号（第 1 个打「1. 」或「1、」，第 3 个打「3. 」），序号后面紧跟数字的（「1、2、3号楼」「1. 2023 年」）不算；开始编号时会提示，⌘Z 一次撤回。",
  "en": "### Added\n- Split a node at the cursor while editing: with the cursor inside the text, Tab turns the text after the cursor into a child of the node, and ⌘↵ (Ctrl+Enter on Windows) turns it into the next sibling. You keep editing the new node, and one ⌘Z undoes the split. With the cursor at the start or end, or with text selected, nothing changes: Tab adds an empty child and ⌘↵ inserts a parent. A cursor inside a link or formula moves past it before splitting, and colors, bold and other formatting carry over to both parts.\n\n### Fixed\n- The \"Start numbering by typing 1.\" setting could silently remove numbers from your text: typing \"1、2、3号楼\" on the second sibling dropped the leading \"1、\" and numbered the whole group, and a node that already started with \"1、\" lost it when you entered and left editing without changes. Now numbering only starts for a number you just typed that matches the node's position (type \"1. \" on the first sibling, \"3. \" on the third), and not when a digit follows right after it (\"1、2、3号楼\", \"1. 2023 report\"). A notice tells you the group was numbered, and one ⌘Z undoes it."
 },
 {
  "version": "1.24.0",
  "date": "2026-12-10",
  "zh": "### 新增\n- 设置「导出 → 导出位置」：导出 PNG、SVG、PDF 放在哪。默认改成每次选择，和 Obsidian 自己导出笔记的 PDF 一样：电脑上弹「存储为」对话框，可以存到库外面；手机、平板上弹系统分享面板，存到「文件」或发给别的应用。也可以选跟附件走（以前一直是这样）、和脑图笔记同一个文件夹、指定一个文件夹，这几项直接存进库里，手机上也不用每次选。\n- 手机、平板上也能导出 PDF 了：和 Obsidian 手机版导出笔记一样走系统打印，在那里存成 PDF 或分享；图按纸张大小缩放、居中，宽的图用横向纸。\n\n### 改进\n- 「节点间距」能调的范围放宽到 25%～300%（以前 50%～200%），设置页和右键「结构」按钮里都是。\n\n### 修复\n- 在脑图里编辑备注后马上点别处，整张图偶尔会被清空，或者只剩备注里的几个字。原因是脑图把备注编辑框里的文字当成了旁边 Markdown 编辑器对这篇笔记的修改。现在只接收真正的 Markdown 标签页里的修改，而且这条实时联动不再接收空内容。",
  "en": "### Added\n- Settings → Export → \"Export location\": where exported PNG, SVG and PDF files go. The default is now Ask each time, like Obsidian's own PDF export of notes: a Save As dialog on desktop (you can save outside the vault), the share sheet on phones and tablets (save to Files or send to another app). You can also pick the attachment folder (the previous behavior), the map's own folder, or a folder of your choice; these save straight into the vault, also on mobile without asking.\n- Export as PDF now works on phones and tablets too: like Obsidian's mobile PDF export of notes, it opens the system print dialog, where you save it as a PDF or share it. The map is scaled and centered to fit the paper, with landscape paper for wide maps.\n\n### Improved\n- \"Node spacing\" now goes from 25% to 300% (was 50% to 200%), in settings and when right-clicking the Structure button.\n\n### Fixed\n- Editing a note in the map and then clicking elsewhere right away could occasionally wipe the whole map, or replace it with just the few words in the note. The map mistook the note editor's text for an edit to the whole file from a Markdown editor. It now only follows real Markdown tabs, and that live sync never accepts empty content."
 },
 {
  "version": "1.23.0",
  "date": "2026-12-10",
  "zh": "### 新增\n- 设置「大纲配色」：大纲面板的行可以按主题的标题样式上色（中心主题用一级标题的颜色和粗细、主主题用二级，依此类推），或按脑图分支颜色画缩进竖线和折叠箭头，层级、分支更好分辨。默认不上色。\n- 拖动节点时，松手前就能看到落点：落点处出现和节点一样大的虚线占位块，并从新的父节点连一条线过去，原来的连线变淡。压在节点靠父节点那一侧的上 / 下边缘一小截（组织结构图是左 / 右边缘）松手，插成它的前 / 后一个兄弟；压在其余位置仍然是它的末尾子节点。思维导图、组织结构图、时间轴、鱼骨图都支持（#73，感谢 selfdialog）。\n- 节点里的表格跟着 gogoga Table 0.47.0 更新：单个格子也能设左右对齐（右键格子点左对齐、居中、右对齐，只改选中的格子）。\n\n### 修复\n- 笔记里的 mindmap 代码块（还有它的大窗口编辑）切换主题后，主题没写进块里的 `mindmap-theme`，重新打开就变回去了（#79）。现在会写进去，换回默认主题时删掉这一行。\n- 设置「主工具栏的按钮」里，按需出现的按钮注明了什么时候才显示（#80）：「和分屏的 Markdown 联动」要这篇笔记的 Markdown 也在旁边打开着；备注、标注、隐藏的节点要图里有；主题、结构、连线样式、添加关联线要能编辑时。以前开着开关却在工具栏上找不到，像是没生效。",
  "en": "### Added\n- \"Outline colors\" setting: rows in the outline panel can follow your theme's heading styles (the central topic in H1 color and weight, main topics in H2, and so on), or draw their indentation guides and arrows in the map's branch colors, so levels and branches are easier to tell apart. Off by default.\n- Dragging a node now previews where it will land: a dashed placeholder the size of the node appears at the drop spot, with a line from its new parent, and its old connector fades. Dropping on a thin strip at the top / bottom of a node's parent-facing half (left / right in org charts) inserts it as the previous / next sibling; anywhere else still makes it the last child. Works in mind maps, org charts, timelines and fishbone diagrams (#73, thanks to selfdialog).\n- Tables in nodes follow gogoga Table 0.47.0: individual cells can now be aligned left, center or right (right-click a cell; only the selected cells change).\n\n### Fixed\n- Switching the theme of a mindmap code block (or in its large editing window) didn't write `mindmap-theme` into the block, so the theme was lost on reopen (#79). It is now saved, and removed again when you switch back to the default theme.\n- In \"Main toolbar buttons\" settings, buttons that only appear in some situations now say when (#80): \"Sync with split Markdown\" needs this note's Markdown open in another pane; notes, callouts and hidden nodes need the map to have them; theme, structure, branch lines and add relationship need the map to be editable. Before, such a button was switched on but missing from the toolbar, which looked like the switch didn't work."
 }
];
