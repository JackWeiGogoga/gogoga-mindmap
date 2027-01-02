# gogoga Mind Map

**English** | [简体中文](https://github.com/JackWeiGogoga/gogoga-mindmap/blob/main/README.zh-CN.md)

XMind-style mind maps for Obsidian. **Markdown is the single source of truth**: headings and list items are the nodes, and the mind map is just another editor for the same note, so an edit on either side shows up on the other.

![Typing in Markdown on the left updates the map on the right; adding a node in the map updates the Markdown](https://raw.githubusercontent.com/JackWeiGogoga/gogoga-mindmap/main/docs/readme/sync-en.gif)

**Website** [obsidian.gogoga.top](https://obsidian.gogoga.top/en/plugins/gogoga-mindmap/) — try it live in your browser · Interface in English or Simplified Chinese, following Obsidian · Desktop and mobile · No runtime dependencies

## Highlights

### Organize ideas as fast as in XMind

Tab adds a child, Enter adds a sibling, drag a node to move it. Undo and redo, search, and copying whole branches are all there, and everything works on a phone too.

![Adding a child and a sibling from the keyboard, then dragging a node to another branch](https://raw.githubusercontent.com/JackWeiGogoga/gogoga-mindmap/main/docs/readme/editing-en.gif)

### Many structures, seven themes

Logic chart, brace map, mind map, org chart, tree, timelines, fishbone, table and nested boxes, one click apart; different branches of one map can even use different structures. Every theme has a dark version, and you can build your own.

![The same map switched through several structures and themes, ending in dark mode](https://raw.githubusercontent.com/JackWeiGogoga/gogoga-mindmap/main/docs/readme/structures-en.gif)

### Rich content in nodes

Math, images, video, tables and notes; boundaries, summaries, callouts, relationships and task progress. Most of what you use in XMind is here, and all of it lives in the note.

![A physics review map with math, a table in a node, an image, a boundary, a summary, a callout, a relationship and task progress](https://raw.githubusercontent.com/JackWeiGogoga/gogoga-mindmap/main/docs/readme/rich-en.png)

### Recite mode and spaced review

Highlighted text is covered up; click to reveal it, and the map becomes a set of flashcards. Add a whole map to spaced review, scheduled with FSRS, the algorithm Anki uses.

![Recite mode covers highlighted text; clicking reveals it](https://raw.githubusercontent.com/JackWeiGogoga/gogoga-mindmap/main/docs/readme/recite-en.gif)

### Embed maps in any note

A `mindmap` code block in an ordinary note is a small map you can edit in place; `![[Mind map note]]` embeds an existing map.

![A weekly meeting note with a small mind map embedded in it](https://raw.githubusercontent.com/JackWeiGogoga/gogoga-mindmap/main/docs/readme/embed-en.png)

### And more

- **XMind import**: Open `.xmind` files directly and convert them to Markdown notes in one click
- **Export**: PNG, SVG, PDF, XMind files, or copy as an image
- **Side by side**: Markdown and the map next to each other, with selection and cursor following each other
- **Outline panel**: A tree list and all your notes beside the canvas, on either side, synced both ways
- **Presentation and zen mode**: **Start presentation** walks through the map branch by branch with ←/→; zen mode hides everything but the map
- **Reading PDFs**: Copy a selection in PDF++ and paste it as a node that links back to the passage
- **AI-written maps**: A bundled Agent Skill lets AI assistants write mind map notes

## Install

**Community plugins (recommended)**

Settings → Community plugins → turn off **Restricted mode** → **Browse**, search for **gogoga Mind Map**, install it, then click **Enable**. Updates show up there too.

<details>
<summary><b>Manual install</b></summary>

For offline machines (such as a company network) or to pin a specific version:

1. Open the [Releases page](https://github.com/JackWeiGogoga/gogoga-mindmap/releases/latest) and download the three files `main.js`, `manifest.json`, `styles.css` under **Assets**. **Don't download the Source code archives**: they are the source code, which Obsidian can't load.
2. In your vault's folder, go to `.obsidian/plugins/`, create a folder named `gogoga-mindmap`, and put the files in it, so you end up with paths like `<vault>/.obsidian/plugins/gogoga-mindmap/main.js`.
   - `.obsidian` is a hidden folder: press `⌘ ⇧ .` in Finder on macOS; on Windows, tick **Hidden items** under **View** in File Explorer.
3. Restart Obsidian (or click the refresh button under Settings → Community plugins), then enable **gogoga Mind Map** in the list of installed plugins.

On phones, where moving files around is awkward, use the community plugins browser.

</details>

## Getting started

1. Command palette → **New mind map**, or add `mindmap: true` to the frontmatter of any note.
2. Switch between the map and Markdown with the button in the top-right corner of the view.
3. For a full tour, run "**gogoga Mind Map: Open the user guide**" from the command palette: a user guide written as a mind map, demonstrating every feature.

## Full feature reference

Every feature is described in detail below; open a category to read it.

<details>
<summary><b>Opening, switching and exporting</b></summary>

> [!TIP]
> For a quick start, run "**gogoga Mind Map: Open the user guide**" from the command palette: the guide goes into a "Mind Map examples" folder in your vault and opens as a mind map. Or copy the [`examples/`](https://github.com/JackWeiGogoga/gogoga-mindmap/tree/main/examples) folder into your vault (the notes are in Chinese).
> [Mind Map 使用指南](https://github.com/JackWeiGogoga/gogoga-mindmap/blob/main/examples/Mind%20Map%20%E4%BD%BF%E7%94%A8%E6%8C%87%E5%8D%97.md) (Mind Map user guide), opened as a mind map, is a clickable, foldable map of every feature, demonstrated by the plugin itself.
> [脑图代码块嵌入示例](https://github.com/JackWeiGogoga/gogoga-mindmap/blob/main/examples/%E8%84%91%E5%9B%BE%E4%BB%A3%E7%A0%81%E5%9D%97%E5%B5%8C%E5%85%A5%E7%A4%BA%E4%BE%8B.md) (code block example) is an ordinary note with `mindmap` blocks embedded in it. The folder also has a typical mind map, a meeting note with an embedded map, and an `.xmind` file to try the import.

1. Command palette → **New mind map**, or add `mindmap: true` to the frontmatter of any note. To start new maps from your own structure, pick a note in the "Template for new mind maps" setting: its content is copied in, with `{{title}}`, `{{date}}` and `{{time}}` (also `{{date:YYYY-MM-DD}}` with a format) filled in like the core Templates plugin, and `mindmap: true` added to its frontmatter. Leave it empty to start with Topic 1/2/3.

   **Write it like an outline**: set "New maps are written as" to List and new maps start at `- `, with one text size and no depth limit; switch to the map whenever you like. To change an existing map, right-click the central topic → More → "Convert whole map to a list", and back the same way. For editing in Markdown it pairs well with [Outliner](https://github.com/vslinko/obsidian-outliner) (drag, move and indent whole branches) and [Zoom](https://github.com/vslinko/obsidian-zoom) (show one branch only). Headings suit notes with longer text: in a list, long paragraphs and tables have to be indented, and Obsidian's Outline pane only lists headings.

2. Notes with this key open as a mind map by default. Switch back and forth with the button in the top-right corner of the view, the command **Toggle between mind map and Markdown**, or the file context menu. Switching back and forth in the same tab keeps your place: Markdown comes back the way you left it, reading view still in reading view, with the same scroll position and cursor, then goes to the node selected in the map (or the node in the middle of the view if none is selected); the map selects the node for the line in front of you (the cursor's line in editing view, or the line in the middle of the view in reading view or when the cursor is off screen). If that spot is already in view nothing moves; otherwise it scrolls there. Right-click a node → **More → Show in Markdown** (also a command you can bind) jumps straight there. Reopening a map restores its last position, zoom and selection, kept on this device only and not synced (turn off "Remember where you left off" in settings); with nothing remembered, the "When opening a map" setting decides whether to fit the whole map (default) or show the central topic at 100%. With the same note open as a map and as Markdown side by side, turn on "Sync with Markdown side by side" (off by default): selecting a node scrolls the Markdown to its line without taking focus, and moving the cursor to another line in Markdown selects the matching node. The same works when the Markdown is in reading view: selecting a node scrolls to that block or list item (expanding collapsed headings), and clicking a block or list item in reading view selects the matching node. When the cursor lands in a branch that is collapsed in the map, the collapsed ancestor gets selected; turn on "Expand collapsed nodes when syncing" to expand down to the node instead. To keep Markdown folded the way the map is, turn on "Fold Markdown along with the map" (off by default): branches collapsed in the map are folded in the editor and reading view too, and unfolded when you expand them; folds you make yourself in Markdown are left alone. Each jump briefly highlights the line or the node, so you can see where it landed. To keep one map pane beside the editor as a live view of whatever you are writing, click the chain button "Follow the active note" on that tab's toolbar: switching to another note in the editor shows it in the map as well, without writing `mindmap: true`. Each tab is set on its own and remembers it after a restart; tabs you haven't set follow the setting "New mind map tabs follow the active note" (off by default). A pinned map tab stays put.
   Switching a regular note to a mind map adds `mindmap: true` so it keeps opening that way; turn off **Remember the mind map view** in settings to switch only the current tab and leave the file alone.
   To write and watch side by side, use **Markdown and mind map side by side** (command palette, the file context menu, the ⋯ menu of a mind map tab, or right-click on empty canvas): the side you're on stays put and the other view opens opposite it, with the map following your typing in Markdown as you go. If the window is already split, it opens in the pane next to it instead of splitting again; otherwise the "Mind map side in side by side" setting puts the map on the right (default) or the left. The command **Swap Markdown and mind map sides** (also a button in the map's top-right corner while side by side) swaps the two. Nothing is written to the file.
3. In a regular note, write a ```` ```mindmap ```` code block containing the same kind of Markdown, and it renders as a small mind map in both Reading view and Live Preview.
   It's read-only by default. Click the pencil in the toolbar or double-click a node to start editing. Changes are written straight back into the code block, and undo and redo only apply within the block.
   When the block is too small to work in, click **Edit in a large window** next to the pencil to edit it in a box that fills the Obsidian window: full toolbar, the wheel pans directly, and changes are written back to the code block as you go. Close it (× in the top-right corner or click outside) to get back to the note.
   Choose the toolbar of embedded maps (code blocks and `![[note]]` embeds) under "Toolbar" in Settings → Toolbars and colors → Toolbar of embedded maps: Full (default, the same as an opened mind map) or Custom (pick the buttons; only the open / edit button by default, so tick **Edit in a large window** yourself); turn on **Auto-hide toolbar** below it to show the toolbar only while the mouse is over the map or while you edit it, in reading and editing view alike.
4. Put an `.xmind` file in your vault and open it directly: it renders read-only, you can switch between sheets, and one click in the top-right corner does **Convert to Markdown note**.
   Both `content.json` (XMind Zen / 2020 and later) and `content.xml` (XMind 8) are supported. Boundaries, summaries (including topics hanging off a summary), callouts, relationships, floating topics on the central topic, images and hyperlinks come along (web links become Markdown links, attachments are saved into the vault, links to other topics become links within the note); comments aren't supported yet, and a note in the top-right corner says how many were left out.
5. From the view menu (⋯ in the top-right corner) or the command palette: **Export as PNG**, **Export as SVG**, **Export as PDF**, **Export as XMind**, **Copy as image**.
   PNG is exported at 2× resolution, and Obsidian's bundled Inter font is embedded, so the export matches what you see on screen. A PDF puts the whole map on one page sized to the map, with text as vectors. Large tables in nodes are exported in full, not just the part visible in the node.
   An exported `.xmind` file is ready to send: images are packed inside, and it opens in XMind (2020 and later) for further editing. Topics, images, notes, colors, folding, structure, boundaries, summaries, callouts, relationships, floating topics and web links come along. Formatting such as bold and text color becomes plain text, tables in nodes move to the note, formulas stay as source, links to other notes keep only their text, and when a node has several images, the second and later ones become subtopics. If anything changed, a notice in the top-right corner lists it.
   Where the file goes is set in Settings → Export → "Export location": by default you choose each time (a Save As dialog on desktop, the share sheet on phones and tablets); it can also go straight into the attachment folder, the map's folder, or a folder you pick. On phones and tablets, PDF goes through the system print dialog, where you save it as a PDF or share it.

</details>

<details>
<summary><b>Embedding a mind map in a note</b></summary>

Any note can hold a small mind map: write a `mindmap` code block with the same Markdown a mind map note uses. It renders in Reading view and Live Preview, and you can edit it in place (click the pencil or double-click a node).

The block can also be named `gogoga-mindmap`; it works the same. If you also use Markmind, which claims `mindmap` blocks too, turn off "Render ```mindmap code blocks" in settings to leave `mindmap` to Markmind and use `gogoga-mindmap` for your own maps.

````markdown
```mindmap
# This week

## Product
%%blue%%

- 1️⃣ Requirements review
- 2️⃣ Prototype walkthrough

## Engineering
%%green%%

- ⏳ API integration
- ✅ Analytics shipped

## Risks
%%red%%

- ❗ Design not final
```
````

A block can carry its own frontmatter that applies only to that block, for example a different structure and theme. Add `mindmap-height: 300` to fix the block's height in pixels; without it the height follows the content:

````markdown
```mindmap
---
mindmap-structure: org-down
mindmap-theme: business
---

# Release

## Test

## Regression

## Canary

## Rollout
```
````

To show a mind map you already have, embed the file like any other note: `![[Product launch]]` for a mind map note, or `![[Competitors.xmind]]` for an XMind file. It shows a read-only preview that follows the file as it changes; click the open button in its toolbar, or double-click a node, to open the file and edit it. Point at a node to show only that branch: `![[Product launch#Timeline]]` (a heading path like `#Team#September` works too) or a block reference `![[Product launch#^abc123]]`; a breadcrumb lets you step back up to the whole map. Add a zoom to the link, `![[Product launch|80%]]`, to open it at 80%; otherwise an embed you zoomed opens at that zoom next time. To also keep where you dragged it (code blocks too), set "Where embedded maps open" to "Where I left it"; click Fit on the toolbar to go back to the whole map. By default the wheel scrolls the note until you click the embedded map, then pans it (Ctrl / ⌘ + wheel zooms at any time); the "Mouse wheel over embedded maps" setting switches back to always panning. Dropped onto a Canvas, a mind map note fills its card and refits when you resize it. The same embed works inside a topic of another mind map: the topic shows a small read-only preview (320×200 by default; select the topic and drag the corner handle to resize, saved as `![[Product launch|480x300]]`). Clicking it is the same as clicking the topic; double-click it or click Activate to pan, zoom and fold inside it (the map itself doesn't change), click outside or press Esc to leave, and Open opens that map; maps embedded inside the preview stay as text. Notes without `mindmap: true` embed as usual.

</details>

<details>
<summary><b>Letting AI write mind maps</b></summary>

Since a mind map is plain Markdown, any AI that can write a note can write a map. [`skills/gogoga-mindmap/SKILL.md`](https://github.com/JackWeiGogoga/gogoga-mindmap/blob/main/skills/gogoga-mindmap/SKILL.md) tells it the rest: which lines become nodes, the frontmatter for structure and theme, and how to write colors, folding, boundaries, summaries and callouts. In Claude Code, or another tool that supports Agent Skills, copy the `skills/gogoga-mindmap` folder into its skills folder (for Claude Code, `~/.claude/skills/`), then ask for a mind map of a topic or a note. With other AI tools, paste the file's content into the conversation as instructions.

</details>

<details>
<summary><b>Editing and selecting</b></summary>

- Click to select, double-click to edit. A selected node shows a floating toolbar above it: theme default color, no background, 9 colors, edit note, and delete. Choose which colors it offers in the "Node colors" setting: built-in names (which follow the theme and dark mode) or hex values like `#ff8800` (which stay fixed), separated by commas. If it gets in the way of clicking nearby nodes, turn off "Floating toolbar on selected nodes" in settings; the same actions are in the context menu.
- **Drag a node** onto another node, or into the empty space just behind it, to make it a child of that node, or into a gap in a column of children to insert it at that position. While you drag, a dashed placeholder shows where it will land, with a line from the new parent. Dropping on the thin strip along the top or bottom edge of a node, on the side facing its parent (left and right edges in an org chart), inserts it before or after that node as a sibling; anywhere else on the node, including its middle and the side facing its children, still makes it the last child. In the left-and-right layout you can also drag it to the other side. Near the edge of the canvas the view scrolls along.
- **Center the selected node** setting (off by default): clicking a node, moving with the arrow keys, or adding a node with Tab / Enter glides the selection to the middle of the canvas; multi-select, box-select and dragging leave the view alone.
- Click a node, then Shift-click one of its siblings to select the whole run between them; Shift-clicking a node on another level adds it to the selection. ⌘/Ctrl-click adds or removes a node (use it to pick siblings that aren't next to each other), **Shift-drag on empty space to box-select**, ⌘A to select all. Right-click → Fold & view → Select whole branch selects the node and everything below it, folded topics included, handy for clearing colors or markers on a whole branch (it's also a command you can bind a key to). With multiple nodes selected, color, delete, dragging and Alt+arrow reordering / promoting / demoting apply to the whole group (drag any one of them and the rest come along).
  Coming from XMind? Set Settings → Left-drag on empty space to "Select": a plain left-drag draws the selection box, right- or middle-drag pans, and a right-click on empty space still opens the menu.
- ⌘F searches nodes: matches are highlighted, Enter / Shift+Enter jump between results and center them, and collapsed ancestors expand automatically.
- ⌘C / ⌘X / ⌘V copy, cut, and paste subtrees. The clipboard holds Markdown as an indented list, so you can paste it anywhere. It includes the map's `%%…%%` markers (width, folding, callouts…) unless you turn on "Copy nodes without map markers"; pasting back into a map restores them either way.
  The other way round, paste a list, headings, or plain text lines, and they become children of the current node, following their structure.
- The level button in the toolbar: **Expand all**, **Show main topics only**, **Show up to level 2** / **Show up to level 3**.
- While editing a node, formatting shows as it will look, like Obsidian's Live Preview: bold, italic, `==highlights==`, strikethrough, inline code, text colors and highlighter colors render in place and their markers (`**`, `<span …>`) are hidden. Markdown markers like `**` and `==` show when the cursor is on them and stay visible while you select; color tags always stay hidden so the node doesn't reflow, so change colors with the format bar or commands, or switch to Markdown to see the source. Turn on **Keep format marks hidden while editing** (off by default) to keep bold and highlight markers hidden too, so the line width doesn't jump when the cursor is next to them. Deleting never splits a hidden marker pair: Backspace after formatted text removes its last character, and the markers go once it is empty. Links, math and images still show their source while editing. Callouts, summaries, relationship labels, boundary titles and renaming in the outline panel use the same editor.
- While editing, Shift+Enter inserts a line break. Multi-line text is stored as `<br>` in the heading or list item and renders normally in Reading view. When you write in the Markdown note itself, Shift+Enter is Obsidian's own line break (the next line becomes a note); for a line break inside a node use the command "Insert a line break inside the node (`<br>`)" and give it a hotkey (Alt+Enter, for example) in the Hotkeys settings. It only works in mind map notes.
- Touch: one finger to pan, two fingers to zoom, tap to select, press and hold for 0.4 seconds then drag to change a node's parent. Buttons get larger automatically on touch screens.
- **Context menu**: available on nodes and on empty space. The first level of the node menu holds the everyday actions (edit, add child or sibling, expand or collapse all sub-branches, link, note, callout, markers, task, boundary, summary, copy and paste, delete); related actions sit in submenus: **Insert ▸** (insert before, insert parent, insert image or video, insert table), **Fold & view ▸** (fold or unfold, expand one level, collapse one level, show next level only, focus on branch, zoom to branch), **Boundary ▸**, **Summary ▸** and **Callout ▸** (once the node has one), and **More ▸** (convert level to headings or lists, **Split into subtopics ▸**, make floating topic, copy node link, show in Markdown).
- **Split into subtopics**: right-click a node → **More → Split into subtopics ▸** and pick how: at commas, enumeration commas and semicolons ("apples, pears; plums" becomes three subtopics), at periods, question and exclamation marks, at semicolons, at numbering (1. / 1、 / (1) / ① / 一、 / （一） / I. / ii), counting up 1, 2, 3), or a custom split from settings (one per line, "name: characters", e.g. "Periods and semicolons: 。；"). While editing a node, select some text and use **Split** in the format bar to split just that text. Separators inside links, math and code, and in numbers like 1,000 or 3.14, are left alone.
  - Setting **Keep the original text when splitting** (on by default): turn it off and splitting a whole topic replaces it with the pieces at the same level (the first piece keeps its subtopics, note and color); splitting selected text removes that text from the topic.
  - Setting **Keep separators when splitting** (off by default): turn it on to keep punctuation at the end of each piece and numbering at the start; off removes them, along with the punctuation or space right after a number.
- **Toolbar**: drag it to any side of the canvas (on touch screens, press and hold first). Right-click a button (or press and hold, then release on touch screens) for its common settings and the toolbar position. With **Hide the toolbar automatically** on, only a small handle stays, and the toolbar appears when the pointer moves to the canvas edge next to it or near the handle. You can drag the floating toolbar too; double-click the handle on its left to restore its default position.
- **Quick settings**: the **Quick settings** toolbar button opens a small panel with everyday options — the floating toolbar on selected nodes, fold buttons on touch screens (phones and tablets only), what happens when editing a node (select all / cursor at end), the format bar on selection, hover width handles, keeping blank lines in topics, and the two split settings. Changes apply right away and are the same settings as in the settings tab.
- **Keep blank lines in topics** (setting, off by default): when a topic has several lines (Shift+Enter), the empty lines between them are kept on save instead of removed. Next to it, "Keep spaces at the start and end of topics" (off by default) works the same way: Markdown drops spaces at the start and end of a list item or heading, so with this on they're saved as `&nbsp;` in the note and show as ordinary spaces while you edit the topic.
- **Mobile**: the node toolbar has add child and add sibling buttons, and the bottom toolbar has undo and redo, so you can fully edit without a keyboard.
- ⌘B / ⌘I make the selected nodes bold or italic as a whole; while editing a node, they apply to the selected text only.
- **Coloring part of the text**: while editing a node, select some text and use the commands "Text color 1–5", "Highlighter color 1–5", "Highlight the selected text" or "Clear formatting" (bind your own keys in Settings → Hotkeys); outside editing they apply to the whole text of the selected nodes. Turn on "Format bar when selecting text" (off by default) to get a small bar above the selection: bold, italic, highlight, text colors, highlighter colors and clear formatting (the eraser removes bold, italic, strikethrough, underline, highlight and colors from the selected text at once; if you select only part of a formatted run, the text on either side keeps its formatting). Change the colors in "Text colors" and "Highlighter colors" in settings, separated by commas (three of each by default). Saved as `<span style="color:#e03e3e">text</span>` and `<mark style="background:#ffd43b99">text</mark>` (the same as the Highlightr plugin), so Markdown shows the colors too; recite mode covers highlighter colors like `==highlights==`.
- **Underline**: while editing a node, select text and press ⌘U (Ctrl+U on Windows) or click U in the format bar; outside editing ⌘U applies to the whole text of the selected nodes, and there's also the command "Underline the selected text". Saved as `<u>text</u>`, so Markdown shows the underline too.
- **Colored highlights**: Obsidian 1.15's colored highlights, `==🔴text==` (🔴🟠🟡🟢🔵🟣 right after the opening `==`; the square 🟥🟧🟨🟩🟦🟪 work too), show in nodes in the theme's highlight colors without the emoji. While editing, the emoji is hidden like `==` and shows when the cursor is on it. To write them from the format bar or the "Highlighter color" commands, add emoji like 🔴 🟢 to "Highlighter colors", mixed with hex values if you like; "Clear formatting" removes the highlight along with its color.

</details>

<details>
<summary><b>Node content: notes, tables, math, images, links, markers</b></summary>

- Click ≡ on a node to view its note, or use the note button in the toolbar to edit it. Notes support Markdown and stay directly under the node when written back. While editing a note you can paste or drop images: they are saved as attachments and inserted at the cursor. Pasting an image while editing a node's text adds it to that node's note. Drag the bottom-right corner of the note popover to resize it (the size is remembered); double-click the text or click **Edit** to edit it right there, keeping the popover where it is and at the same size (double-clicking an image doesn't count). Click an image in a note to view it large, with the same zooming and dragging as images in nodes. `[[Links]]` in a note open when clicked (⌘/Ctrl-click for a new tab) and show a page preview on hover. To remove a note, right-click the node → **Delete note**. Turn on "Preview notes while editing" (off by default) to see the rendered note next to the text box as you type (below it when the window is narrow).
- **Reading PDFs**: copy a selection in PDF++ (the default format is fine), select a node in the map and press ⌘V. It pastes as one node: the quoted text, linked to that selection in the PDF. With the PDF open in a tab beside the map, clicking the node jumps there and highlights the passage, and the map stays put. A rectangle copied from PDF++ (`![[book.pdf#page=…&rect=…]]`) shows as the cropped image, resizable and viewable full-size like other images; the ↗ button in its corner (shown on hover or when selected) jumps back to that spot in the PDF (crops need PDF++; without it they show as a link to the page). To excerpt in a row, run **Toggle PDF auto-excerpt into this mind map**: every link PDF++ copies is then added under the selected node with no pasting, the selection stays put, and clicking another node sends the next ones there. With Auto-copy on in PDF++, making a selection is enough. The highlighted button in the view header stops it.
- **Numbering**: right-click a node → **Numbering**: turn **Number siblings** and **Number children** on or off, and pick a style — 1. 2. 3., A. B. C., a. b. c., I. II. III., i. ii. iii., or hierarchical 1 / 1.1 / 1.1.1 (numbers every level below at once and keeps numbering children you add later; on the central topic it styles its children). Each of these is a command you can bind a key to (**Number the selected nodes and their siblings (on / off)**, **Number the children of the selected nodes (on / off)**, **Numbering style for the selected nodes and their siblings: …**, plus separate add / remove numbering commands). Numbers show in front of the text and update when you add, delete or move nodes; list items stay a plain Markdown ordered list `1. 2. 3.` (other apps still show them numbered), headings get `%%num%%` after their parent heading, and the style is stored on the parent as `%%num=A%%` (`A` `a` `I` `i` `1.1`). With "Start numbering by typing 1." on, typing "1. " at the start while editing also starts numbering.
- **Tables inside nodes**: right-click a node → **Insert ▸ Insert table** to draw a table in the node box, under its title, and edit cells right there: type to replace, double-click or Enter to edit the existing text, Enter / Tab to move, Esc to go back to the canvas and keep moving between nodes with the arrow keys. Column widths, cell colors, merged cells, row and column handles (drag to reorder, click for the menu), the right-click table menu, copy and paste with Excel or Feishu and ⌘Z all work like in the gogoga Table plugin, without installing it. The cell and column menus set vertical alignment; the table menu has **Table text size** and the cell menu **Text size**, which multiply; **Fold table (header only)** in the table menu leaves just the header and a "▸ Show N rows" line. The table lives in the node's note as a plain Markdown table (widths and colors go in one comment line under it), with `%%table%%` added after the node; for a node that holds only a table, right-click → **Insert ▸ Child node with a table** (no title needed); the menu of the table's top-left button can delete the table and keep the node, and dragging that button onto another node moves the table there; for a node whose note already has a table, right-click → **Insert ▸ Show table in node**, and **More ▸ Move table back to note / Delete table**. The rest of the note stays a note. Tables are read-only while the map is locked. Columns you haven't resized are at most 240 wide and wrap their text; a table larger than "Maximum width / height of tables in nodes" (640 / 480 by default, on the Notes settings page) scrolls inside the node with its header kept at the top; scrolling anywhere on such a node scrolls only the table, and the node stays put.
- **Expanded notes**: click the note button in the toolbar (or the command **Expand / collapse notes**) to show notes in a box right under their nodes. The nodes around make room, so a note never covers nodes or lines; a note wider than its node that would get in the way of the child lines goes below the whole branch, with a dotted line back to the node. In org charts and trees the lines to the children start below the note. Notes taller than the maximum height (setting "Maximum height of expanded notes", 240 by default) scroll inside the box, and the canvas moves once you scroll past the end. Double-click a box to edit it in place; click ≡ on the node or the collapse button on the box to hide just that one. Boxes are at most 320 px wide (setting "Maximum width of expanded notes"; wider boxes show images larger); drag the bottom-right corner of a box to give that note its own size, double-click the corner to reset. Which notes you hid and the sizes you dragged are remembered per file, and follow a node when you rename or move it in the map. Each file remembers whether its notes are expanded, and the "Expand notes" setting (off by default) is the default for files you haven't switched; the per-file choice is kept in `state.json` in the plugin folder, separate from the settings, not in your notes. PNG/SVG exports include the expanded notes.
- **Notes as cards**: the setting "Expanded note style" (Settings ▸ Notes) chooses how expanded notes look. "Separate box" is the default; "One card with the title" turns the title into a light title bar as wide as the note with the note attached right below it, like the cards in the Nested boxes structure. It works in every structure (the table structure doesn't expand notes) and for notes you keep shown; nothing is written to the note.
- **Keep a few notes shown**: without expanding every note, you can keep chosen notes shown under their nodes. Click ≡ to open a note and click **Keep shown**, or right-click a node and choose **Keep note shown** (with several nodes selected, all of them; also while the map is locked). Click ≡ or choose **Collapse note** to hide one again. Kept notes behave like expanded ones: the nodes around make room, you can resize them and double-click to edit. They are remembered per file and never written into your notes. Turning on **Expand notes** shows every note; turning it off goes back to the kept ones.
- **Link nodes to notes**: press ⌘K or click the link button in the toolbar, then pick an existing note or create a new one. The label becomes `[[note|original text]]`, and a newly created note opens in a split on the right. Press ⌘K again on a linked node to open or remove the link. Hold ⌘ and hover for a page preview.
  Where new notes go is the "Folder for new notes from the map" setting: same as Obsidian's new file location (default), same folder as the mind map, a folder named after the mind map next to it, or a folder of your choice (set in "Folder for new notes"); clicking a link to a note that doesn't exist yet uses it too. Turn on "Jump to the note if it's already open" (off by default) to go to a linked note that's already open in another tab or split instead of opening it again; in a mind map the linked node gets selected, handy with two maps side by side, and ⌘-click still opens a new tab. When links open in the right split, turn on "Focus the note after opening it in a split" (off by default) to move the focus to the note, so shortcuts like close tab act on it.
- **Typing links**: while editing a node, type `[[` (or `【【` with a Chinese input method) and a list of vault files pops up; keep typing to filter, ↑↓ to pick, Enter to insert `[[note]]`. Type `[[#` for headings in the current note, or `[[note#` for headings in that note. Or select some text and type `[` (or `【`) to wrap it in brackets; type it again to turn it into a `[[link]]`.
- **Math and images**: `$E=mc^2$` in a label renders as math, and `$$…$$` renders in display style. For multi-line formulas use `\begin{aligned}…\end{aligned}` with `\\` line breaks, or put a `$$` block in the note. `![[image.png|160]]` or `![alt](url)` renders as a thumbnail, where the number is the width; select it and drag the handle in the bottom-right corner to resize (the size of images without a width, and how wide you can drag, are the "Default image size" and "Maximum image width" settings on the Opening and display page). Once the node is selected, press and drag an image to move it to another node on its own (drop on the top half of a node to put it above the text, the bottom half to put it below; within the same node it switches sides). Double-click an image to view it large: zoom with the wheel or two fingers, drag to move, and double-click to switch between the whole image and its original size. Very long or very wide images open at a readable size. The rotate button at the top right turns the image 90° for the moment without changing the file. Click empty space or the × in the top-right corner, or press Esc, to close. Code blocks in notes get syntax highlighting. Math and images are embedded when exporting PNG/SVG.
  Right-click a node → **Insert ▸ Insert image or video** to pick an image, video or audio file with the system file picker; it's saved where Obsidian puts attachments and added after the node text. On phones the node's floating toolbar has this button by default; on desktop turn it on in Settings → Toolbars and colors → Floating toolbar buttons. Videos and audio in nodes (`![[clip.mp4]]`) show as players, covered like the web players below: a click selects the node, and double-clicking the picture or clicking **Activate** lets it play. Drag a video's bottom-right corner to change its width, written as `![[clip.mp4|width]]`. Exported images show a video's current frame and an audio file's name.
- **Markers**: the star button in the node toolbar opens a picker with five groups, **Priority**, **Progress**, **Flags**, **Symbols**, and **Recite** (the 🙈 answer marker, see recite mode). Markers are stored as emoji at the start of the text, so they display anywhere. Add your own in the "Custom markers" setting (emoji or symbols separated by spaces): they show up as a **Custom** group, optionally limited to one per node. Letters, digits and ASCII symbols are ignored, since node text often starts with them.
- **Node width**: select a node and drag its outer edge (the whole edge works) to set the width; the text rewraps and the height follows. Double-click the edge: a node with a set width goes back to automatic width (also right-click → **Reset to automatic width**), and an automatic-width node whose text wraps is stretched to one line (up to 1200). With several nodes selected, dragging the main selected node's handle gives them all the same width (image and video nodes excepted), and **Reset to automatic width** applies to all of them too. Stored as `%%w=240%%`. Turn on **Resize width from the right edge on hover** (off by default) to drag or double-click the edge of any node without selecting it first.
- **Text size of a node**: select one or more nodes, right-click → **More ▸ Text size** and pick one of five sizes. Only those nodes change, not their children, and they still follow the theme and the **Node text size** setting. There's also a **Text size** button for the floating toolbar (hidden by default; turn it on under **Floating toolbar buttons** in the settings). Saved as `%%fs=1.15%%`.
- **Task checkboxes**: `[ ] item` renders as a checkbox; clicking it toggles between incomplete and complete; to remove the checkbox, use Task checkbox in the right-click menu or ⌘L.
  The "Task progress" setting (Opening and display page, off by default) shows on the node right above a checklist (a node that isn't a task itself but has tasks as children) how many of the tasks below it are done: a percentage, done / total, or both. Every task below it counts, sub-tasks and tasks under plain nodes in between (such as groups) included. To see the total on another node too, such as the one above several groups, right-click it → More → Show task summary (saved as `%%progress%%`). "Task progress position" puts it after the text or below it. The progress itself is display only and not written to the file; not shown in recite mode.
- **#tags**: a `#tag` in a node renders in tag style; clicking it opens global search.
- **External links**: `[text](https://…)` or a bare pasted URL becomes a link that opens in the browser when clicked. Trailing punctuation isn't swallowed into the link.
- **Video and other iframe embeds**: paste an `<iframe …>` copied from Bilibili or YouTube straight into a node and it renders as a player. Only the iframe tag is accepted, and `src` must be http(s). Attributes are parsed separately and the element is built with the DOM API, never innerHTML. Autoplay is off by default (`autoplay=0` is added at render time without touching the note; write `autoplay=1` yourself if you want autoplay), and players in collapsed branches aren't loaded. Embeds also work in notes, rendered by Obsidian's own renderer.
  A shield covers the player: a single click only selects the node, and the player is released only when you double-click it or click the **Activate** button in the bottom-right corner, so a stray click doesn't send you to the source site. An activated node gets a dashed outline and is deactivated when you click elsewhere.
  When selected, drag the handle in the bottom-right corner to resize (aspect ratio is locked by default; hold Shift to change height only; double-click to reset to 560×315).
- **Drag in and paste**: drag a note from the file list onto a node to add it as a `[[link]]` child. Dropped or pasted images (⌘V, the context-menu **Paste**, or the toolbar paste button, e.g. a screenshot or an image copied from a web page) are saved to the attachment folder and become image nodes. Right-click an image node and choose **Copy image** to put the image itself on the clipboard, ready to paste into other apps. While editing a node, select text and paste a web address or a local file path to turn it into a `[text](address)` link; turn on **Fetch page titles for pasted links** to have an address pasted with nothing selected use the page title as its text.
- **Copy node link**: heading nodes give `[[note#heading]]`; list nodes get a block ID added automatically and give `[[note#^id]]`, which you can reference from other notes. Clicking such a link in a map selects and centers the node it points to (unfolding its parents), and links from other notes open the map at that node.

</details>

<details>
<summary><b>XMind-style elements: relationships, summaries, callouts, boundaries, floating topics</b></summary>

- **Relationships**: right-click a node → **Add relationship** (or the command of the same name), then click the node to connect to. With nothing selected, run the command or right-click empty space and choose **Add relationship**, then click the start and end nodes. Before clicking the end node, click empty space and the line will pass through that point (press Esc, click × on the hint, or right-click to cancel). A dashed arrow joins the two, curving around the map. Click the line to select it, double-click it to type a label (Enter to finish), and drag the label (or, for a line without one, the dot that appears when it's selected) to change the curve; a selected line also shows a control handle near each end, which you can drag to shape the start and end of the curve separately, and the handles move with their nodes. Right-click the line to go to its start or end (selects that node and centers it), edit the text (with the format bar for bold and colors, as in summaries), reverse the direction, change the line color, reset the curve or delete it; Delete removes a selected line too. Lines whose end is folded away or hidden aren't drawn, deleting a node removes its lines, and PNG/SVG exports include them. Right-click a line → **Arrows** to put the arrowhead at the end, at both ends or nowhere, and **Line style** for dashed or solid; the **Relationship line arrows** and **Relationship line style** settings change the default for all lines ([#70](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/70)). Stored as `%%rel=r1 "Text"%%` on the start node and `%%id=r1%%` on the end node (plus `c=40,-60` for a dragged curve, or `c1=40,-60 c2=-30,-50` once the handles have been dragged, and `arrow=both` or `stroke=solid` when set for that line), so renaming or moving either node never breaks the line. Either end can also be a boundary: right-click it → **Add relationship**, or click its edge or title while connecting. The line starts at the edge and follows the boundary as it grows or moves, and removing the boundary removes its lines ([#93](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/93)).
- **Summaries**: select one or more adjacent siblings and right-click → **Add summary** (or the command "Add or remove a summary") to draw a curly brace on the outer side of them and their branches, with a short summary after it; type the text right away. The text is inline Markdown like node text, so links, bold and the like work. Double-click the summary to edit it, right-click it to remove it, and drag the small bar on its outer edge to set its width (double-click the bar to go back to automatic). **To change what it covers**, click the summary text (or hover it): handles appear at both ends of the brace; drag either one onto a sibling. The context menu also has "Extend range by one node" and "Shrink range by one node". Stored as `%%summary=2 "Text"%%` on the first node, plus `sw=240` for a dragged width; included in PNG/SVG exports.
- **Summaries across branches**: when the selected nodes don't share a parent (they can be in different branches and at different levels), **Add summary** makes **one** summary: the brace runs from the first of them on the map to the last, covering both ends' branches and everything in between, and sits outside the outermost content in that stretch. When the text is taller than the stretch, the branches above and below make room. Editing, width and removing work like a normal summary, and Delete removes a selected one. Click the text and handles appear at both ends; drag one onto another node to move that end there. When one end is folded away the brace shrinks to what's visible, and deleting an end moves it to a node still inside the brace. It can't be added yet when the ends are on different sides of the central topic in the Mind map structure, when one end is in a floating topic, or between the main topics of a fishbone or timeline; you'll see why. Stored as `%%summary-to=r1 "Text"%%` on one end and `%%id=r1%%` on the other (the same ids relationships use), so renaming or moving never breaks it; `xsw=240` after it for a dragged width. XMind has no such summary, and older versions of the plugin don't know this marker and show it as text.
- **Summary topics**: a summary can have its own subtopics (XMind's summary topic). Click the summary text and press Tab, or right-click the summary → **Add subtopic**: the summary text becomes a node (the summary topic) with a subtopic under it, and from then on it edits, takes children, folds and accepts dropped nodes like any node. When it's taller than the nodes it covers, the siblings above and below make room instead of overlapping. A summary topic follows the range it covers, so it can't be dragged or moved up and down on its own and has no siblings; change the range or remove it from the **Summary ▸** submenu, and **Convert to plain summary** when it has no children. Deleting the first covered node hands the summary to the next one; deleting them all leaves the summary topic behind as an ordinary node, subtree included. In Markdown it's the item right after the last node it covers: `- Notes %%summary-topic=2%%` (`=2` is how many preceding siblings it covers), with its subtopics written under it as usual; the outline panel lists it in that spot too.
- **Hide nodes**: right-click a node → **More → Hide in mind map** to keep it (and its branch) out of the map while it stays in the note; it's stored as `%%hide%%`, and you can also type that yourself. When a map has hidden nodes, the toolbar shows **Show hidden nodes** (also a command): turn it on to see them faded with a dashed outline, and right-click → **More → Unhide** to bring one back.
- **Callouts**: a small bubble next to a node, like a note you can always see. Right-click a node → **Add callout** (or the command "Add / edit callout") and type; Enter or Esc to finish, Shift+Enter for a new line (Esc keeps what you typed; use ⌘Z to undo). The text is inline Markdown, and while editing, text colors, highlights (commands, hotkeys, the format bar) and ⌘B / ⌘I / ⌘U apply to the selected text. Double-click the bubble to edit it; clearing the text removes it. The node's **Callout ▸** submenu (or a right-click on the bubble) has edit, remove and **Callout color**, which fills the bubble with one of the node colors so an important callout stands out. Bubbles sit above their node (to the right in the org chart) and the layout makes room for them, so they never cover other nodes or lines; when a bubble is wider than its node and would block the lines to its children, it goes above the whole branch with a thin pointer back to the node. If a map gets busy, click the bubble button in the toolbar (or the command "Show / hide callouts") to hide them all: the layout goes back to how it looks without callouts, and a small icon on the node shows that one on click. Each file remembers whether callouts are shown (kept in the plugin's `state.json`, not in the note). Stored as `%%callout "Line one<br>Line two"%%` on the node (with `cc=yellow` after it when the callout has a color); straight double quotes become curly quotes, and text colors are written as `<span style='…'>` with single quotes. Search finds callout text, PNG/SVG exports include visible callouts, and callouts in .xmind files are imported. Callouts live in a `%%` comment, so they don't show in Markdown reading view.
- **Floating topics**: topics that aren't connected to the central topic and can sit anywhere on the canvas, as in XMind. **Double-click empty space**, or right-click it → **New floating topic here**; right-click a node → **More → Make floating topic** to detach it with its branch in place (if it would overlap something there, it goes to the nearest free space). Drag a floating topic to move it; drop it on a node to attach it there, or right-click → **More → Attach to central topic**. Enter on a floating topic adds another one below it, and Tab adds subtopics as usual. Turn on "Drag a topic to empty space" in settings to pull topics out by dragging, XMind style (off by default, so dropping on empty space still cancels). In the left/right mind map structure, floating topics to the left of the center grow leftward. A floating topic is stored as an ordinary section under the central topic with a `%%float x=320 y=-80%%` marker, so it stays readable in Markdown; it's hidden while focusing a branch. Lines between floating topics aren't supported yet, and the main map doesn't push floating topics aside as it grows. Right-click a floating topic → **More ▸ Branch structure ▸ Mind map (left and right)** to split its children to both sides like the central topic (attached branches can't use this).
- **Boundaries**: click the boundary button in the node toolbar, press ⌘⇧B, or right-click a node → **Add boundary** to draw a dashed frame around it and its branch. Select several adjacent siblings first to frame them together. To add or edit a title or remove the boundary, right-click anywhere on the empty space inside it, or click the boundary button again on a framed node; double-clicking inside the boundary edits the title directly. Click empty space inside a boundary to select it: handles appear at both ends, and dragging them grows or shrinks the range (the context menu can also extend or shrink it by one node). Boundaries are included in PNG/SVG exports.

</details>

<details>
<summary><b>Structures, themes and appearance</b></summary>

- **Structures**: logic chart (rightward or leftward), brace map (rightward or leftward), mind map (left and right), org chart (downward or upward), tree chart, six timelines, two fishbone diagrams, two tables and nested boxes. Switch them from the structure menu in the toolbar: **Logic chart (rightward)**, **Logic chart (leftward)**, **Mind map (left and right)**, **Org chart (downward)**, **Org chart (upward)**, **Tree chart**, **Timeline (horizontal, one side)**, **Timeline (horizontal, alternating)**, **Timeline (vertical, rightward)**, **Timeline (vertical, leftward)**, **Timeline (vertical, alternating)**, **Timeline (vertical, both sides)**, **Fishbone (head on the right)**, **Fishbone (head on the left)**, **Table**, **Table (titles on top)**, **Nested boxes**. A timeline strings the main topics in order along an arrowed axis with their content hanging beside it (an indented list on horizontal timelines, a logic chart on vertical ones); alternating puts neighboring branches on opposite sides so more fits on screen. With both sides, every main topic sits on the axis and its subtopics go left and right: drag one to the side you want and it stays there, and inserting a main topic never flips the others. Drag main topics to reorder them along the axis. A fishbone is for cause analysis: the central topic is the head (the problem), main topics are the cause categories at the ends of slanted bones, alternating above and below with the first one nearest the head; second-level topics branch off a bone horizontally, and deeper levels hang below them, indented. Arrow keys move along the spine (toward the tail or the head), and dragging a main topic onto the spine between two bones reorders it. A table (tree table) makes every topic a cell, each level a column, with a parent cell spanning the rows below it and no connecting lines; shallower cells stretch to the last column. → and ← move between levels, ↑ and ↓ to the cell right above or below. Table (titles on top) gives the central topic and every main topic a full-width title row, with their content in columns below, so long titles don't take up a column. Drag the right edge of any cell to change the width of its column; double-click the edge to go back to automatic. Notes inside a table stay collapsed (click the note icon), callouts are hidden, and boundaries and summaries can only go around the whole table. Nested boxes suit topics with many items, such as a question bank: a topic with subtopics is a box with its title in the top-left corner, a topic without any (or a folded one) is a card, and boxes sit inside boxes with no connecting lines. Items run down a column and then continue in the next one; the number of columns follows the content so the map gets neither too tall nor too wide. Expanded notes show inside the card, right under its title. Arrow keys follow what you see, and you can drag an item between two others, to the top or bottom of a column, onto an empty spot in a box (it goes to the end of that box) or onto a card (it becomes its subtopic). Topics inside a box can't have their own structure, and callouts, boundaries and summaries aren't drawn there; they stay in the note and come back when you switch to another structure. The note is the same as in any other structure; only the drawing changes. Right-click a branch → **More ▸ Branch structure** to change the structure of just that branch (for example, one branch growing upward in a logic chart); directions that would grow back into the line to the parent are grayed out.
- **Themes**: switch with the palette button in the toolbar. Seven themes: **Snow** (the default: dark center with gray node backgrounds), **Rainbow** (one color per branch), **Business** (blue tones with right-angle elbow lines), **Warm** (orange tones with large rounded corners), **Mono** (black-and-white outlines with thin lines), **Line** (text-only nodes with thin elbow lines), and **Forest** (green-toned branches).
  Your choice is written to `mindmap-theme` and applies per file; the **Default theme** setting changes the theme for new files. Every theme has a dark mode.
- **Custom themes**: Settings → Custom themes → New, start from a built-in theme and adjust four levels (central topic, main topics, subtopics, level 3 and deeper): font size, bold and italic, text color, background (or underline), corner radius, border, maximum width (short text keeps its own width, longer text wraps) with optional width alignment (same level or same parent), text alignment (left, center, or right), and the color and width of the line into that level. Overall you can set the line type, corners, dashes, one color per branch, and spacing. A live preview sits on the right, and dark-mode colors are derived automatically. Saved themes show up in the palette menu next to the built-in ones.
- **Spacing and text size**: the "Node spacing" and "Node text size" settings scale the gaps and the node text of every theme, custom ones included (100% is the theme's own look). Smaller values fit more on screen. The text in the note window and expanded note cards is set by "Note text size" (on the Notes settings page, 13 px by default). The note window opened from ≡ grows with the map when you zoom in (up to 2×) and keeps its normal size when you zoom out, so it stays readable; it also grows when you raise "Node text size". When you double-click an expanded note to edit it, the box opens at full size when the map is zoomed out so the text is easy to read; if it covers other nodes, set "Edit box size for expanded notes" to "Same as the note".
- **Line style**: the line button next to the palette picks curved, right-angled or straight lines, dashed or solid, and rounded or sharp corners for this note, independent of the theme (`mindmap-edge`, `mindmap-edge-dash`, `mindmap-edge-corner` in the frontmatter).
- **Canvas background**: click **Theme** on the toolbar or right-click empty space, then choose **Canvas background…** to change only this map. It's stored in the `mindmap-background` property, and dark mode uses a matching dark color. Choose **Follow the theme** to go back.

</details>

<details>
<summary><b>Navigating: outline, lock, focus</b></summary>

- **Outline panel**: the leftmost toolbar button or the command **Toggle outline panel** opens a tree list on the left, linked both ways with the canvas. The panel has two tabs, Outline and Notes: Notes lists every note in the map; click one to go to its node, double-click to edit it, without expanding notes on the map. The search box works for both tabs, and **Move to the right** at the top of the panel puts it on the other side of the map (remembered). Formulas in titles render as formulas; turn on "Show full titles in the outline" to wrap long titles instead of cutting them off.
- **Lock editing**: the lock button next to it (or the command **Lock / unlock editing**) makes the map view-only, so dragging the canvas can't move nodes by accident. Zoom, pan, fold and search still work, folding while locked isn't written to the file, and the lock is remembered per file in the plugin's `state.json`, not in the note.
  In the panel: ↑↓ to move, Tab / Shift+Tab to demote / promote, Alt+↑↓ to reorder, Enter to add a sibling and rename it in place, Delete to delete, Space to fold.
  On the canvas, Alt+arrow keys likewise reorder, promote, and demote.
- **Focus on a branch**: show one branch on its own as if it were the root. The breadcrumb at the top takes you back to the full map or any ancestor in one click; click a › in it to list the other topics at that level and jump straight to a sibling or an ancestor's sibling; Esc also exits.
- **Only headings as nodes**: turn on the setting of the same name and maps of notes use only headings as nodes; the lists and paragraphs under a heading become its note, kept exactly as written. New nodes are written as headings (down to level 6). Code-block maps are not affected.

</details>

<details>
<summary><b>Recite mode and spaced review</b></summary>

- **Recite mode**: the eye button in the toolbar, or the command "Toggle recite mode", turns a map into review cards. It only changes what you see and never writes to the file. `==Highlights==` (or `<mark>highlights</mark>`) in nodes hide their text but keep their highlight color, with a line under them, and you click to reveal; a node whose children are written as `[x] right answer` / `[ ] wrong answer` becomes a quiz question: every question gets a "Single" or "Multiple" tag (one or more right answers), and all options look unchecked until you click the tag, then right answers turn green and wrong ones fade. Clicking the question itself just selects it. Children of the options (say, the reasoning) stay covered until the answer is revealed. Mark a node with 🙈 (the **Recite** group in the marker picker) to make it an answer: in recite mode it is covered along with its children, images, notes and callouts included, until you click it, and clicking again covers it back. That works for screenshot questions too: put the question image in one node and the answer image in a 🙈 child.
- **Spaced review**: study recite-mode questions the Anki way. Right-click the central topic or a branch → **More ▸ Spaced review ▸ Add the whole map to review**: `==highlights==` become cloze cards, `[x]` / `[ ]` questions become multiple-choice cards and 🙈 answers become question-and-answer cards, scheduled with FSRS (the algorithm Anki uses). Open the review tab from the ribbon or the command **Open review**: the deck list, overview and review screen follow Anki, with Space to show the answer, 1–4 to answer (Again / Hard / Good / Easy), ⌘Z to undo and E to jump to the question in the map. Maps in review get a **Review N** toolbar button, the status bar shows how many cards are due today, and due nodes get a small green dot. The note only gains a `mindmap-review` frontmatter key and one `%%rv=…%%` per question, and reviewing never changes it; schedules live in the plugin folder under `review/`. The **Spaced review** settings page sets new cards per day, learning steps, desired retention and more, with Anki's defaults.

</details>

<details>
<summary><b>How maps look in Markdown notes</b></summary>

- **Hide format tags in notes** (setting, off by default): in a Markdown note's Live Preview, Obsidian shows the whole `<span style=…>`, `<mark style=…>` or `<u>` tag once the cursor goes into colored, highlighted or underlined text. With this on the tags stay hidden and the formatting shows instead, as in the node editor; deleting or typing next to them keeps the tags paired. `<br>` (a line break inside a node) always shows as a line break too, even with the cursor next to it: arrow keys move past it in one step, and Backspace deletes it in one go. Source mode, code blocks, math and frontmatter are left alone.
- **Node markers in notes** (setting, "Show as is" by default): when a mind map note (with `mindmap` in its frontmatter) is open as Markdown, Live Preview shows the whole `%%…%%` marker that stores colors, folding and relationships at the end of a line in gray. Switch to "Small dot" (hover it to see the text, click it to edit) or "Hidden" (nothing shows; edit it in source mode or in the mind map). A heading's marker sits on its own line right below the heading; while hidden, that line takes no space and the dot goes at the end of the heading. Markers have to stay where they are for the mind map to read them, so while hidden, typing at the end of the line (IME included), Enter, Backspace and joining lines keep text before them and new lines after them; deleting a whole line deletes its marker too, and moving a heading up or down with "Move line up/down" takes its marker line along. Ordinary comments that aren't markers (like `%%revisit%%`) are left alone.

</details>

<details>
<summary><b>Keyboard shortcuts</b></summary>

| Key | Action |
|---|---|
| Tab | Add child node; while editing with the cursor inside the text, the text after the cursor becomes a child node |
| Enter | Add sibling node (adds a child on the root node); Shift+Enter inserts before |
| Double-click / Space / F2 | Edit; the text is selected so typing replaces it (set "When editing a node" in settings to put the cursor at the end instead); Enter or Esc to commit (Esc keeps what you typed; use ⌘Z to undo) |
| Delete / Backspace | Delete the selected nodes and their subtrees |
| ⌘⌫ | Delete only the selected node; its children move up into its place |
| ⌘↵ | While editing with the cursor inside the text, the text after the cursor becomes the next sibling; otherwise insert a parent node: selected siblings go into one new node, non-siblings each get their own (in the mind map view; use the context menu in code-block maps) |
| ⌘F | Search nodes; Enter / Shift+Enter to jump |
| ⌘C / ⌘X / ⌘V | Copy / cut / paste subtree |
| Shift+Enter (while editing) | Line break inside a node |
| ⌘K | Link to a note / create a new note |
| ⌘⇧B | Add a boundary around the selected nodes, or remove it |
| ⌘] | Add a summary to the selected nodes, or remove it |
| ⌘⇧M | Add / edit the note |
| ⌘L | Add or remove a task checkbox (same key as in Obsidian's editor); once you bind a key to the command **Add / remove the task checkbox on the selected nodes**, that key is used instead |
| ⌘B / ⌘I / ⌘U | Bold / italic / underline the selected nodes' text (the selected text while editing) |
| Home | Select the central topic (the focused one in focus mode) and move it to the middle of the view |
| Alt+↑↓ / Alt+←→ | Reorder among siblings / promote or demote |
| Shift+click / ⌘+click / Shift+drag / ⌘A | Select a run of siblings (adds to the selection on another level) / add or remove / box-select / select all |
| Drag node | Change parent or reorder |
| / | Fold or unfold the selected node |
| 1–9 / 0 | Show only N levels below the selected node / expand its whole branch; other branches stay as they are. With the central topic (or nothing) selected it applies to the whole map and fits the view |
| ⇧0 | Collapse the whole branch (the pair of 0); with the central topic (or nothing) selected, only the main topics stay visible |
| = / - | Expand / collapse the branch by one level |
| ⌘⇧0 | Zoom to the selected branch |
| Arrow keys | Move between nodes (up and down go through siblings first, then to the same level in the neighboring branch; the view follows when the selection leaves the screen; turn on **Center the selected node** to always glide the selection to the middle) |
| ⌘Z / ⌘⇧Z | Undo / redo |
| Scroll wheel / drag empty space | Pan; Shift + wheel pans sideways (set the wheel to zoom in settings → Mouse wheel; Shift + wheel then pans) |
| ⌘+scroll wheel / pinch / ⌘= ⌘- | Zoom; ⌘0 to fit the canvas |

These keys are handled by the map itself. Adding a child or sibling, inserting before, inserting a parent, editing, deleting, deleting only the node, moving up or down, promoting, demoting, expanding or collapsing all sub-branches expanding or collapsing one level, adding or removing the task checkbox, making nodes tasks, removing task checkboxes and marking tasks done / not done, as well as folding, showing down to a level, zooming to a branch, boundaries, summaries, callouts, numbering siblings or children and numbering styles, are also commands, so you can bind your own keys in Settings → Hotkeys (search for "gogoga Mind Map"), for example to match XMind. The built-in keys keep working; a key you bind to one of these commands takes priority, even Tab or Enter.

The node context menu has these too, so you don't need to remember the keys: **Insert ▸** holds insert sibling before and insert parent, "Expand all sub-branches" and "Collapse all sub-branches" sit as a pair on the first level, **Fold & view ▸** holds expand one level, collapse one level and show next level only, and "Delete this node only" is on the first level.

</details>

<details>
<summary><b>File format: how Markdown maps to the mind map</b></summary>

The complete rules (every frontmatter key and marker, what the plugin changes when it writes, what's kept outside the note, and the compatibility promise) are in [File format](https://github.com/JackWeiGogoga/gogoga-mindmap/blob/main/docs/format.md).

```markdown
---
mindmap: true
mindmap-structure: mindmap   # optional: logic-right (default) | logic-left | brace-right | brace-left | mindmap | org-down | tree-right | timeline-h | timeline-h-alt | timeline-v-right | timeline-v-left | timeline-v-alt | timeline-v-both | fishbone-right | fishbone-left | table | table-top | panels
mindmap-theme: rainbow       # optional: snow (default) | rainbow | business | warm | mono | line | forest
mindmap-background: "#f7f5ef" # optional: canvas background for this map only; keep the quotes
---

# Central topic                ← the only H1; the file name is used if there is none (or always, with "Use the file name as the central topic" on)

A paragraph here becomes the central topic's note.

## Main topic
%%green%%                      ← %%color%% colors a node and is invisible in Reading view
### Subtopic
- Deeper levels use lists
	- One level deeper
- Fold state is stored in the file too %%fold%%
```

When the central topic is the level-1 heading and matches the file name (as in a new mind map), renaming the central topic in the mind map renames the note too, and undo renames it back. Once they differ, they're left alone. Turn off "Rename the note with the central topic" to stop this.

- Color names: `red orange yellow green teal blue purple pink gray`, or `#hex`.
- On a heading the marker goes on its own line right below it, so the heading text stays clean and `[[note#Heading]]` links keep working; a blank line between them (which plugins like Linter add) is fine. The older style with the marker at the end of the heading line is still read; it is moved to the next line when you change that node in the map, and links elsewhere that included the marker (`[[note#Heading %%fold%%]]`) are updated. List items keep the marker at the end of the line.
- In the mind map (left and right) structure, dragging a main topic to one side pins it there with `%%left%%` / `%%right%%`, so the other branches stay put. Subtopics in the vertical timeline with both sides work the same way.
- Boundaries are stored in the same comment: `%%box%%` frames the node and its branch, `%%box=3%%` also takes in the next two siblings, and `%%box "Title"%%` adds a title. Summaries work the same way: `%%summary=2 "Text"%%`; a summary with subtopics goes on the item right after the last node it covers: `%%summary-topic=2%%`; a summary across branches is `%%summary-to=r1 "Text"%%` on one end plus `%%id=r1%%` on the other; callouts are `%%callout "Text"%%`, with `<br>` for line breaks and `cc=red` (or a hex color) for the fill color. A floating topic is a child of the central topic marked `%%float x=320 y=-80%%` (position relative to the central topic). A relationship is `%%rel=r1 "Text"%%` on the start node pointing to the node marked `%%id=r1%%`, with `c=40,-60` after it for a dragged curve, or `c1=… c2=…` (relative to the start and end node centers) once the handles have been dragged; a node can have several `rel=`.
- Headings go down to H6, after which lists are used automatically. New nodes use lists from level 4 by default; change this with the **Deepest heading level** setting.
- Paragraphs and code blocks under a node are kept as-is as its note, and the node shows a ≡ icon you can click to view it. Text between two lists (or after a list) stays in place when written back, even though it isn't shown on the map.
- Editing in the map only rewrites the lines you changed. Everything else in the file stays byte for byte as it was: blank lines, indentation, list markers, trailing spaces (hard line breaks) and line endings. This works for mind map notes and for `mindmap` code blocks. If a merge can't be made exact, the plugin falls back to writing the whole note in its own format, as earlier versions did.
- Markdown exported from XMind uses this same heading hierarchy, so it opens directly; it also works the other way, imported into XMind.

</details>

## Diagnostics and privacy

Desktop only. Notes are occasionally damaged by sync tools, git or an editor merge (suddenly empty, a large part gone, text spliced together), and afterwards it's hard to tell who wrote what. So the plugin keeps a little evidence on your computer:

- **Keep diagnostics when a note goes wrong** (on by default): recent read/write events are kept in memory — time, which note, length, a hash and how many lines changed, **never the note content** — and nothing is written to disk. Only when a note suddenly becomes empty, loses over 30% at once or looks garbled are copies from before and after saved along with those events. If it doesn't look like your own edit, a notice appears with a one-click "Restore as a new note".
- **Detailed diagnostics** (off by default): turn on when the developer asks; every read/write event is written to a log file, and it turns itself off after 7 days.
- **Everything stays on your computer**, in Obsidian's app data folder (`~/Library/Application Support/obsidian/gogoga-diagnostics/` on macOS, `%APPDATA%\obsidian\gogoga-diagnostics\` on Windows) — outside your vault, untouched by git or cloud sync. The plugin never uploads anything.
- **You decide what to share**: Settings → "Diagnostics" lets you turn it off, clear it, open the folder, or export a bundle to send to the developer, optionally without note content and with file names hidden.

gogoga Mind Map and gogoga Table share the same records and switches.

## Development

<details>
<summary><b>Building, testing, performance and code layout</b></summary>

```bash
pnpm install
pnpm test            # unit tests for Markdown round-tripping and layout
pnpm typecheck
pnpm lint            # the same ESLint rules the Obsidian community directory runs
pnpm build           # outputs dist/main.js
pnpm install-vault   # copies the build into the vault set by OBSIDIAN_VAULT=...
pnpm gen-bench 3000  # writes a large mind map note into the vault's inbox for stress testing
```

#### Performance

With 3,000 nodes (measured in Obsidian desktop, after optimization): opening takes 195 ms, a single render 11 ms, each relayout while typing 7 ms, panning 0.2 ms per frame, folding to level 2 55 ms, and exporting PNG 785 ms. With 1,000 nodes the figures are 53 ms / 2 ms / 1.6 ms / 0.2 ms / 10 ms.
Rendering reuses DOM elements by node ID and only rebuilds elements whose content changed; connectors reuse their path and only update `d`; while typing, only the node being edited is re-measured.

#### Structure

| File | Responsibility |
|---|---|
| `src/markdown.ts` | Markdown ⇄ tree, lossless round-trip |
| `src/model.ts` | Tree model and add/delete/move operations |
| `src/layout.ts` | Layout engine (logic chart / left-and-right) and connector geometry |
| `src/canvas.ts` | Rendering, pan and zoom, selection, inline editing, keyboard |
| `src/view.ts` | Obsidian `TextFileView`: reads and writes the file, and holds the undo stack |
| `src/main.ts` | View registration and redirection, commands, code blocks (including write-back), menus |
| `src/codeblock.ts` | Locates and replaces the mindmap code block in the host note |
| `src/export.ts` | SVG / PNG export with embedded fonts |
| `src/xmind.ts` | .xmind reading (built-in zip and XML parsing) → Markdown |
| `src/xmind-view.ts` | Read-only .xmind view and conversion |
| `src/xmind-export.ts` | Mind map → .xmind (data and built-in zip writer) |
| `src/xmind-images.ts` | Reads and converts images for .xmind export |
| `src/outline.ts` | Outline panel |
| `src/note-picker.ts` | Picker modal for linking notes |
| `src/theme.ts` | Theme registry: connector shape, branch colors, underline levels, spacing |
| `src/icon.ts` | The plugin's own mind map icon (Phosphor tree-structure) |
| `src/icon-picker.ts` | Icon picker in settings, searchable, supports emoji |
| `src/icon-value.ts` | Pure logic for icon values (prefixes, emoji detection) |
| `src/property-icon.ts` | Preview for the icon row in the Properties panel; click it to pick an icon |
| `styles.css` | Theme variables and each theme's `[data-theme]` color block, following Obsidian's light/dark mode |

#### Release

What changed in each version is in [CHANGELOG.md](CHANGELOG.md) ([中文](CHANGELOG.zh-CN.md)). Before releasing, add the new version to both files: the release notes are taken from them, and the tests fail when the current version has no entry.

Pushing a tag publishes a release: `git tag 0.3.1 && git push --tags` (the tag must match `version` in manifest.json exactly, without a `v`). GitHub Actions builds the plugin and attaches `main.js`, `manifest.json`, and `styles.css` to the release.
BRAT users can install it by entering the repository URL. To install manually, put these three files in
`<vault>/.obsidian/plugins/gogoga-mindmap/`. Node isn't needed at runtime.

</details>

## Community

Bugs and feature requests: please open an [issue](https://github.com/JackWeiGogoga/gogoga-mindmap/issues) with a screenshot or recording and the version. Usage questions are welcome in [GitHub Discussions](https://github.com/JackWeiGogoga/gogoga-site/discussions/categories/q-a). Chinese-speaking users can also join the WeChat group: add `JackWeiGogoga` with the note “gogoga”, or scan the QR code on the [community page](https://obsidian.gogoga.top/en/community/).

## Support

gogoga is free and open source. If this plugin helps you, you can support its development on [afdian (爱发电)](https://afdian.com/a/jackweigogoga). Obsidian also shows a support button for it in the community directory. Bug reports and ideas help just as much.

## License

MIT, see [LICENSE](https://github.com/JackWeiGogoga/gogoga-mindmap/blob/main/LICENSE).
