# Changelog

All notable changes to gogoga Mind Map are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/). 中文版见 [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md).

## [Unreleased]

### Improved
- **The note window grows with the map**: when you zoom in, the note window opened from ≡ scales up with its text and tables, up to 2× and never past the canvas. When you zoom out it keeps its normal size, so it stays readable. It also grows when you raise "Node text size". Viewing and editing use the same scale.
- **Less space below tables in notes and nodes**: about 12 px less, matching gogoga Table, and the + buttons on all four sides sit equally close to the table. The gap is unchanged on phones.

### Fixed
- **Summaries look the same whether or not you're editing them**: consecutive spaces no longer collapse into one, and spaces at the start of a line are kept (no need to turn on "Keep spaces at the start and end of topics"). Before, just opening and closing the editor removed them. Summaries longer than about 18 Chinese characters now wrap, both on the map and while editing, instead of ending in "…" and stretching into one long line when edited. Spaces in callouts are fixed too.
- **`<strong>` in a node shows as bold**: `<strong>`, `<b>`, `<em>`, `<i>`, `<del>`, `<s>` and `<ins>` used to show their raw tags in nodes. They now display as bold, italic, strikethrough and underline, and the tags stay hidden while you edit. The note's text isn't changed. Select the text and apply the same format again to remove it, or use "Clear formatting".
- **Formatted text no longer disappears with "Hide format tags in notes" on**: when the cursor was next to colored, highlighted, underlined or bold tags and you then clicked the mind map, that text vanished from the note view (the file itself was fine). It now stays visible.

## [1.63.0] - 2027-01-02

### Added
- **Brace map structure**: two new structures, **Brace map (rightward)** and **Brace map (leftward)**, laid out like a logic chart but with one curly brace gathering each group of subtopics. Use them for the whole map, a single branch or a floating topic; XMind import and export keep them (#120).
- **Table (titles on top) structure**: the central topic and every main topic each get a full-width title row, with their content in columns below. Long titles no longer take up a column, and the map stays tall and narrow, which reads well on a phone. Works for the whole map, single branches and floating topics; exported to XMind as a regular tree table.

### Fixed
- **Column widths in the table structure can be dragged**: dragging the right edge of any cell now changes its whole column, and the other cells wrap to fit. Before, it only worked on the widest cell of a column. Dragging a cell that stretches to the last column, or a title row, changes the last column. Double-click the edge to go back to automatic width. When the file name is the central topic, the first column has nowhere to store its width, and dragging it says so.
- **Fold button on a selected table cell**: the width handle covered it. Now a click folds and a drag changes the width.
- **Row heights in the table structure**: cells that span several columns wrap at their real width, without leaving empty lines.

## [1.62.0] - 2026-12-31

### Improved
- **Apply "When editing a node" to callouts and relationship labels**: The setting (also available in Quick settings) now governs initial selection and caret placement when double-clicking callouts and relationship labels — select all, end, start, or clicked position (falling back to the end when entered without click coordinates, such as via keyboard, menu, or relationship line double-click), with updated setting descriptions (#117).

### Fixed
- **Fix inline color rendering and first-edit format bar on relationship labels, summaries, and cross-branch summaries**: Resolve single-quoted color/highlight/font tags showing as raw HTML (with hex values rendered as tag pills), the format bar missing on the first double-click of a relationship label or summary, double-clicking a word inside an active in-place editor resetting unsaved text, and XMind export leaving raw HTML in summary/relationship titles (#117).
- **Fix misplaced notes and block IDs when linking to a block in the same note**: Picking a paragraph or list item after typing `[[#^` in a new, uncommitted node no longer shifts or duplicates other nodes' notes, and the block ID is written to the block you picked.
- **Fix boundary and summary ranges after moving or deleting nodes**: Moving a node out, deleting it, or switching its side no longer makes the range slide over unrelated siblings; when the first member leaves, the range stays with the remaining members; nodes inserted in the middle are included.
- **Fix content lost on cut and paste**: Hidden nodes, block IDs, and paragraphs after a list now move along with the branch.
- **Fix text lost while renaming in the outline**: Text being typed in the outline panel is kept when the note changes elsewhere or is auto-saved.
- **Fix `Cmd/Ctrl+K` changing the node title while editing a note**: It now turns the selected note text into a link.
- **Fix edits in mind map code blocks not being saved**: A mind map code block placed after a list item containing a code block now saves normally.
- **Improve Extract branch to new mind map**: When the new map is in another folder, images, links, and links to headings left in the original note still resolve; with "Only headings as nodes" enabled the new map no longer ends up with a single node; when the original branch is deleted, a boundary title or summary that belonged only to it is carried over; and a clear notice appears if the original note changed meanwhile and its branch was left in place.
- **Improve pasting Mermaid flowcharts**: Support `x` and `o` arrows, named edges, and `@{ label: … }`; if a connection can't be recognized, the text is pasted as is instead of creating an incomplete map.
- **Fix leftovers from interrupted drags**: Press Esc while dragging a boundary or summary range to restore it; dragging a note or image no longer leaves a ghost behind when the note updates.
- **Fix several layout and display issues**: Direction of a summary topic's children in left logic charts, boundaries and summaries overlapping nodes on branches with their own structure in upward org charts, extra bends after switching a curved line to elbow, and raw tags shown when a colored summary becomes a summary topic.
- **Fix code blocks altered when moving a note or extracting a table**: Consecutive blank lines inside code blocks in notes are kept.
- **Fix losing the current search result**: Undoing or updating the note while search is open keeps you on the same result.
- **Bring table fixes to node tables**: If the same table changes elsewhere while you edit a cell, only that cell is merged instead of overwriting the other changes; toggling bold on whole cells no longer piles up asterisks; tables without outer pipes no longer break after clearing a first cell or adding and removing columns; formulas no longer point to the wrong column after inserting, deleting, or moving columns in headerless tables, or after deleting a header row.

## [1.61.0] - 2026-12-31

### Added
- Drag a node's note icon onto another node to move its note (appends after a blank line when the target already has a note, preserves in-node tables on both nodes, undoable in one step).
- Click the "Extract as table child node" button at the top-left corner of a table in the note popover or expanded note card to turn that exact table (along with its comment, caption title, and caption note) into a table child node, undoable in one step.
- Added a "Folded branch count" setting (Settings → Opening and display): keeps showing direct child nodes by default, or switches to all descendant nodes (including nested folded branches). Folded badges expand as adaptive pills, display 999+ for counts over 999 while keeping the exact count in tooltips, and preserve offset transforms and edge padding when exporting SVG/PNG/PDF.
- Added **Extract branch to new mind map** via the node right-click / long-press menu (**More → Extract branch to new mind map**) or the command palette (**Extract branch to new mind map**, no default hotkey) to extract a single branch (including editable embedded mind map code blocks) into a standalone mind map file. The dialog prefills a sanitized file name (automatically appending a number on name collisions without overwriting existing files) and defaults to the **Folder for new mind maps** setting; lets you choose how to handle the original node (replace with a wikilink to the new mind map and clear its extracted subtree, delete the original branch—both undoable in one step—or keep it as is); and offers an option to open the new mind map in a new tab after creating it. The new mind map inherits visual properties such as theme, structure, background, and edge styles, preserves notes, boundaries, summaries, and internal relationships inside the subtree while pruning cross-boundary relationships, and is disabled on the central topic, multi-selections, summary topics, and in read-only or locked mode.
- Added direct pasting of Mermaid `mindmap` and common `flowchart` / `graph` diagrams onto the mind map canvas (recognizing both raw code and fenced `mermaid` code blocks, undoable in one step): `mindmap` reconstructs hierarchy from indentation while preserving parentheses, wikilinks, and line breaks; `flowchart` / `graph` preserves edge labels and nested `subgraph` boundaries and converts converging edges, cross-branch edges, back-edges, and edges leaving subgraphs into native mind map relationships (preserving labels as well as dashed, bidirectional, and undirected styles); other Mermaid diagram types and pasting while editing node text or notes remain unchanged.
- Added **Apply width to** inside the node context menu's **More** group (right after **Apply style to**) to apply the current node's width to **Siblings under the same parent** or **Every topic at this level** (auto-width sources lock targets to their current rendered width while keeping the source automatic), undoable in one step and movable to the first level via **Settings → Editing and interaction → Right-click menu**.
- Plain summaries and cross-branch summaries now support direct bidirectional relationship lines to and from nodes (including floating nodes, regular nodes, summary topics, boundaries, and other summaries) via right-click/long-press **Add relationship**, the toolbar button, or the command palette (#116). Links use auto-managed `_sumN` and `_xsumN` anchors without introducing new Markdown keywords, follow live dragging, resizing, exports, jumps, and copy-paste, migrate automatically when converting between plain summary, summary topic, and cross-branch summary (or when moving, hiding, deleting, or extracting branches), and preserve plain summary links in `.xmind` import/export (while reporting dropped cross-branch summary links).

### Fixed
- Rapidly double-clicking a node's note icon no longer triggers node title editing.
- Fixed deleting a summary topic via `Cmd/Ctrl+]`, removing a summary, or clearing summary text leaving dangling `rel=` / orphan `id=` attributes on connected nodes.
- Fixed pressing `Tab` then `Esc` (or submitting empty text) on a plain summary when new nodes have no default placeholder text leaving an unsaved summary-topic conversion in memory; it now cleanly reverts to the plain summary and restores its anchor and incoming relationships.
- Fixed `.xmind` import dropping relationships attached to childless summary topics.
- Fixed pasting a web URL as a summary topic or under a summary topic failing to fill in the fetched page title because summary topics and their descendants were not recognized as attached to the document.

## [1.60.0] - 2026-12-30

### Added
- Right-angled (`elbow`) relationship lines now support dragging the middle bend handle or label to adjust the turn position (horizontal for left/right layouts, vertical for top/bottom layouts), automatically routing around the outer side when dragged past either endpoint while keeping arrowheads facing cleanly, persisting via `c=` with undo/redo support, and adding **Reset bend** in the right-click / long-press menu when customized.
- The Link to note picker (`Cmd/Ctrl+K` or the toolbar link button) now supports drilling down into `#heading` and `#^block` targets (including current-note `#^` / `^` blocks and `Tab` / `#` / `^` completion from a highlighted note), reuses existing `^id`s or writes new ones automatically, prevents accidentally creating notes with `#` or `^` in the filename, fixes Markdown link subpaths for colored or formatted nodes (`note.md#^id` and `#^id` instead of `note#^id.md`), and supports the format bar link button when editing callouts or summaries.
- Pasting a single unaliased wikilink (such as `[[Note#^id]]`, `[[Note#Heading]]`, `[[Note]]`, or `[[#^id]]`) over selected text in the editor now wraps it as `[[target|selection]]` (or `[[target]]` when identical, and splits HTML tags such as text colors cleanly without exposing raw brackets).
- On desktop, opening the Link to note picker automatically places a single valid link or URL from the clipboard at the top of the list and selects it by default so pressing Enter links immediately, without blocking normal search. Mobile never auto-reads the clipboard on open.
- Added per-view node jump history (**Jump back to previous position** / **Jump forward to next position** commands with no default hotkeys, mouse side buttons 4/5 on the canvas, and `Mod+Alt+ArrowLeft` / `Mod+Alt+ArrowRight` which pass through to Obsidian navigation when the history stack is empty). Search, internal/self links, outline jumps, relationship jumps, fit/center/Home, branch focus/exit, minimap jumps, and locate-from-Markdown record the origin (up to 50 entries, deduplicated, search rounds merged into a single step back to the pre-search spot, cleared on switching files). Deleted origins still restore the viewport, folded origins fall back to the nearest visible ancestor without rewriting fold markers, and passive split-sync following does not pollute the stack.
- Added a top-right "View fullscreen" button (and table-menu fullscreen entry for editable tables) for both mind map node tables and read-only tables inside expanded note cards and opened or hovered note popovers (#107): wide node tables can be viewed and edited in a fullscreen overlay with live sync back to the node and note, read-only tables in expanded or hovered notes can open fullscreen directly without entering edit mode first (keeping hover note popovers open while fullscreen is active), both honor gogoga Table's "Show fullscreen button" setting, and the button is excluded from exported PNG/SVG/PDF output.
- Added **Put the cursor at the start** and **Put the cursor where you clicked** options to **Settings → Editing and interaction → When editing a node** and **Quick settings** (#109, defaulting to **Select all text**, alongside **Put the cursor at the end**): the setting now applies to both canvas nodes and outline panel inline editing—**Put the cursor at the start** lets you prepend immediately (`Cmd/Ctrl+A` still selects all), **Put the cursor where you clicked** places the caret where you double-clicked (falling back to the end when editing via keyboard or context menu), and newly created nodes with default placeholder text still select all for quick replacement.

### Improved
- Searching inside a mind map no longer jumps to the first match while typing: all matches are highlighted and listed with a `0/N` counter without moving the viewport, changing selection, or unfolding folded branches. Press `Enter`/`ArrowDown` to jump to the first match, `Shift+Enter`/`ArrowUp` to jump to the last match, or click a result item to jump.
- Clicking an internal link that points back to the current mind map without modifier keys now jumps in place (and records the jump origin) instead of opening a split pane or new tab, even when **Open links in** is set to **Split right**; holding `Mod+Alt` / `Mod` still opens a split pane or new tab.
- **Floating toolbar on selected nodes** can now be toggled and remembered independently per mind map tab (#114): toggling it inside a mind map tab via Quick settings, the optional main toolbar button, or the **Toggle the floating toolbar (selected nodes)** command only affects the current tab and persists across Obsidian restarts, following active-note switches, and left/right pane swaps. The global **Settings → Toolbars and colors → Floating toolbar on selected nodes** option now serves as the default for tabs without an individual override and for embedded mind maps (updating them immediately when changed), while running the command outside a mind map view still toggles the global default without overwriting existing per-tab states.
- Embedded tables in nodes (following gogoga Table 0.69.0) with a single header row and no total row can now delete rows down to header-only: you can delete the last data row to leave just the header, or delete the header row when one data row remains to promote that row into the header. Tables always keep at least 1 row; multi-row headers and tables with a total row still keep at least 1 data row (deleting the total row itself still removes totals), multi-row deletion now validates the entire selection at once instead of skipping halfway, and deleting down to header-only automatically clears stale fold markers.

### Fixed
- Fixed an issue where the close button in the embedded mind map code block "Edit in large window" modal could overlap Obsidian 1.16+ window titlebar controls on desktop or system safe areas on mobile, and fixed header padding alignment, tablet trailing-rail sizing, and mobile input blur and swipe-gesture handling on open (#107).
- Fixed cross-screen marquee selection not expanding or updating selected nodes when scrolling the wheel or zooming while holding the left mouse button: the marquee anchor now uses world coordinates, stays clamped to the viewport, bypasses scrollable node tables and expanded note cards during marquee selection, evaluates hit-testing against layout coordinates so virtualized off-screen nodes stay selected, picks a visible mounted primary node on release, restores the previous selection on `Escape`, and cleans up cleanly if pointer release is lost. Added edge auto-scrolling when dragging a marquee selection to the canvas edge (clamped to bounds for embedded mind maps).
- Fixed truncated outline row tooltips being clipped outside the screen edge when the outline sidebar is stretched wide or placed in the main editor area; tooltips now pick a side with enough room and fall back to below or above the row (#105).
- Fixed clicking inside the inline editor after double-clicking an outline row exiting edit mode instead of placing the cursor for partial edits, and preserved single-click commit-and-switch when clicking another row (#105).
- Fixed clicking or double-clicking rows in a standalone outline tab placed in the main editor area unexpectedly switching back to the hidden mind map tab; it now stays in the outline for navigation and in-place editing (and refreshes immediately while the mind map tab is hidden), while keeping sidebar-docked click-to-reveal and double-clicking a note row to edit the note unchanged (#105).
- Fixed the floating format bar occasionally jumping to the bottom-left corner of the canvas when selecting text at the boundary of or across colored text and other inline HTML formatting while editing a node (#110).

## [1.59.0] - 2026-12-28

### Added
- Added a "Move to the sidebar" button in the outline/notes panel header (#104) to open it as a standalone tab in Obsidian's right sidebar while keeping the current tab; click "Move back to mind map" in the sidebar to dock it back inside the canvas. It follows the active mind map, stays bound when focusing the sidebar or non-mind-map notes, and shows an empty state when no mind map is open.

### Fixed
- Fixed text color, colored highlight, underline, and clear-formatting hotkeys not taking effect when selecting text while editing a table inside a mind map node.
- Fixed code blocks inside expanded note cards changing font size and horizontal padding between reading and live-editing modes.
- Fixed height and layout jitter when dragging the bottom-right corner to resize an expanded note card in edit mode, and fixed dragging to resize edit-mode note popovers inside embedded mind map code blocks.

## [1.58.0] - 2026-12-28

### Added
- Added 5 command palette commands for top and bottom side branches (no default hotkeys; bind them in Hotkeys settings as needed): **Set as upward branch**, **Set as downward branch**, **Set as default main direction**, **Add upward child node**, and **Add downward child node**.

### Changed
- When a parent topic has its own branch structure and cannot use upward or downward branches, the disabled menu explanation now clearly guides you to change the parent back to **Same as parent** first.

### Fixed
- Fixed several issues with upward and downward side branches: prevented reverse-direction side branches in organization charts from crossing connecting lines (preserving the Markdown markers while laying them out along the main direction, and disabling the reverse direction in menus and drag-and-drop); switching side branches now keeps same-direction siblings grouped, automatically maintains cross-side boundaries and summaries, and restores cleanly in a single undo step; fixed arrow-key navigation inside side branches with a left or right branch structure; `Alt+↑/↓` sibling reordering now skips siblings in other directions; and promoting or demoting a node under a parent that does not support side branches automatically clears stale direction markers.
- Fixed an issue where clicking plugin-rendered internal links without an `href` (such as Tasks backlinks) inside embedded mind map tables (following gogoga Table 0.67.2) or note bodies was intercepted and redirected back to the current note instead of navigating; regular wikilinks continue to open as expected.

## [1.57.0] - 2026-12-28

### Added
- Embedded tables in nodes (following gogoga Table 0.66.0) now support moving multiple selected rows together: after selecting consecutive rows, drag a row handle up or down to move the whole block with its cell content, styles, row heights, and merged cells inside the selection, keeping the selection and supporting one-step undo, along with fixed drag boundaries for multi-row headers and total rows.

### Improved
- Embedded tables in nodes (following gogoga Table 0.67.0) now support 4 or more header rows: the **Header rows** row in the table menu offers `0`–`5` (and shows the current count when a table has more than 5), table comments accept any integer `head >= 2` (or `0` for no header) while leaving at least one data row, and inserting rows inside a 5-row header preserves the header count and merges cleanly on reload.

### Fixed
- Fixed connecting edges intruding into custom node borders (as well as PDF++ highlight outlines and expanded note cards) or showing through dashed borders (#99); SVG, PNG, and PDF exports are fixed as well.

## [1.56.0] - 2026-12-27

### Added
- Custom theme width alignment now offers three modes (off, same level, same parent), so sibling topics under different parents no longer force each other wider; existing theme toggles and legacy fixed-width settings migrate automatically.
- Added a default-off **Show note on hovering the note icon** setting: hovering a note icon with a mouse previews the note in a popover you can move into, scroll, copy from, or click to pin open, without overlapping tooltips.
- Added top and bottom side branches for logic maps (rightward/leftward) and horizontal branches of mind maps via the node context menu ("More > Branch direction"): supports multiple siblings, nested subtrees, shared node folding, drag-drop zones, and 4-way navigation, while keeping a single top/bottom branch with its own layout vertically aligned to the branch node itself so folding or unfolding does not jump horizontally, and keeping single-child horizontal chains level when a child has side branches so folding or unfolding them does not jump vertically (`%%up%%` / `%%down%%`).
- Custom themes now support per-level text alignment (left, center, or right; default left) across single-line, multi-line, and editing states when nodes share aligned widths or are manually widened (existing themes default to left; image, table, embed frame, and Nested boxes cards keep their existing layout).

### Fixed
- Spaced review (#100): fixed horizontal overflow on narrow mobile screens where the 4th rating button was pushed off-screen, and improved text and image wrapping in review cards.
- Fixed an issue in the standalone spaced review view where enabling the timer could leave old timers running across consecutive ratings, buries, or card switches, and where switching cards or closing the view could leave stale card content or resources behind.
- Fixed an issue where pressing `Cmd/Ctrl+K` to insert a link (as well as `Cmd/Ctrl+B` and `Cmd/Ctrl+I`) inside a mind map node table or note table was intercepted by the outer mind map, and where pressing `Cmd/Ctrl+K` inside an embedded mind map could leak through to the host note.
- Fixed editable summary labels showing a pointer cursor, empty canvas areas still showing a grab cursor in left-drag marquee selection mode, and hovering or clicking a summary brace passing through to the canvas underneath: hovering a summary brace now shows the default arrow cursor and reveals its range handles, and clicking selects the summary directly.
- Embedded tables in mind maps follow gogoga Table 0.65.0: formula columns and total row cells now preserve outer inline formatting (such as bold via `Ctrl/⌘B`).

## [1.55.0] - 2026-12-25

### Added
- Added per-node border styling: right-click a node and open **More → Border** to set border color (including 9 theme-adaptive named colors and custom colors), width (1 / 1.5 / 2 / 3px), style (solid / dashed), or **No border** (which overrides both theme borders and PDF++ highlight outlines). When a note is expanded as a combined card, the border wraps around the whole card, and borders are preserved when exporting to SVG, PNG, or PDF. You can also enable the optional **Node border** button (off by default) and its compact panel in **Settings → Toolbars and colors → Floating toolbar buttons**.

### Fixed
- Improved summary range handle dragging and fixed the range frame disappearing after release: added live drag preview with gentle snap-back and lightweight drag-time reflow, and fixed accidental cross-branch upgrades near sibling edges or nested branches, skipping narrow siblings between wider subtrees, and losing the active frame after undo or code-block write-back.

## [1.54.0] - 2026-12-24

### Added
- Added the "Summary range handle style" setting under Editing and interaction (defaults to "Brace ends", switchable to "Range frame" with an outline frame and centered square handles that switch to node highlights when dragging across branches), along with summary-topic range handles, touch hit areas, and zoom anti-scaling

### Fixed
- Fixed page preview popover occasionally flickering when hovering a node that contains only a wikilink
- Fixed the source mind map shifting sharply or recentering when clicking a node link opens another tab in the same pane and switching back

## [1.53.1] - 2026-12-24

### Fixed
- Fixed an issue where image viewer buttons could be covered by Obsidian 1.16+ UI: native top and bottom bars now hide automatically on mobile when native interface is enabled, close and rotate buttons clear the titlebar and window controls on Windows and Linux, and zoom/double-click positioning stays aligned when offset below the titlebar.
- Fixed an issue where selected text while editing a node blended into the node background and was hard to distinguish (covered across all built-in and custom themes, light and dark modes, colored nodes, as well as outline, summary, relationship, and boundary labels).
- Fixed two cases where clicking a link in a node, summary, note, or embedded table could unintentionally recenter the source mind map: clicking a link no longer triggers "Center node on click", and narrowing the pane (such as opening a split pane) after restoring a viewport no longer pulls the source map back to its old center (the clicked node is still brought into view only if the split covers it).
- Embedded tables in mind maps include the mobile sticky-header fix from `gogoga-table` 0.64.2: when floating navigation (or auto-hide fixed navigation) is enabled on mobile, sticky headers clear the top navigation buttons instead of overlapping them.

## [1.53.0] - 2026-12-23

### Added
- Block link suggestions: when editing a node, typing `[[Note^`, `[[Note#^`, or `[[#^` / `[[^` for the current note opens a block picker you can filter by block text or an existing `^id`. Picking a block that already has a `^id` reuses it, and picking one without an ID adds a `^id` following Obsidian's native rules; a standalone `^id` on a heading node no longer creates a spurious note icon.
- Right-side fold buttons (#95): added an optional "Right-side fold buttons in notes" setting (off by default) for mind map notes opened as Markdown (Live Preview and reading view). Headings and list items with children show an always-visible fold/unfold button on the right edge instead of the hover-only left indicator, using Obsidian's native folding without affecting source mode, code blocks, tables, or ordinary notes.

### Improved
- Embedded tables in mind maps include the latest touch interactions and fixes from `gogoga-table`: on phones and tablets, long-pressing a link in a cell opens the cell menu and lets you drag to select multiple cells while a short tap still opens the link; tapping a column or row handle on touch screens avoids accidentally triggering a menu command during the same tap and opens the menu clear of the handle; tables with manually resized row heights (including multi-image tables and the first column) can now narrow columns normally; also includes sticky-header fixes for wide embedded tables.

### Fixed
- When completing a wikilink in the node editor with an existing `|alias]]` after the cursor (such as `[[Note#|alias]]` or `[[Note^|alias]]`), selecting a suggestion now preserves the existing alias without leaving extra brackets behind.
- Fixed an issue where entering WYSIWYG editing inside an expanded note card and pressing Enter to add new lines failed to grow the editor downward automatically and showed a scrollbar prematurely.

## [1.52.1] - 2026-12-22

### Fixed
- Using the arrow keys to move between cells in a node’s table could shift the entire mind map, leaving the main toolbar stuck at a blue line above the bottom edge. The canvas now pans to keep the active cell in view and clear of the toolbar, status bar and on-screen keyboard.
- In Recite mode with “Punctuation only” enabled, revealing a passage with colored text or other inline formatting could take several clicks. Click anywhere on the underline to reveal or hide the entire passage at once.

## [1.52.0] - 2026-12-22

### Changed
- When you manually reduce the height of a row in an embedded table, images in that row now scale down proportionally to fit without cropping. Column widths, image links and embed width settings stay unchanged.

### Fixed
- In recite mode, thin vertical lines could appear at the ends of underlines or where text formatting changed. This affected punctuation-only mode and masks over highlighted or bold text.
- After updating or reloading the plugin while Obsidian was running, the recovery prompt could fail to appear if another program cleared a note.

## [1.51.0] - 2026-12-21

### Added
- Read-only support for `<font color>` and `<font style>` text colors: colored text written with `<font>` tags displays with its color on the canvas and in inline edit previews (including leading or trailing spaces inside quotes), without modifying the original Markdown, and hex color codes inside them are no longer mistaken for `#tags`.

### Changed
- Copying nodes with relationships (gogoga-mindmap#94): copying nodes or boundaries now keeps only relationships whose endpoints are both inside the copied selection, instead of bringing along lines pointing to unselected topics or boundaries. Cutting keeps existing relationships as before, and selecting both ends together still copies the line between them.
- Embedded tables follow gogoga Table 0.62.0: the table menu adds a **Visible columns** checklist to choose which columns to show or restore all columns at once; the column menu puts all five total options in one row of icons, with tooltips, keyboard selection, and a **No total** icon when a total is already set.

### Fixed
- In Live Preview, pressing Tab repeatedly while typing in an embedded mind map now keeps the next child node in edit mode. Text stays in the map even when the note contains several maps or topics with the same name.
- Code-block jump and multi-block state drift: in Live Preview, editing a node inside an embedded mind map code block (or its large editor) and pressing Enter when the main cursor is scrolled out of view no longer jumps the note back to the cursor, keeping canvas focus, follow-up shortcuts, and undo intact. When a note has several mind map code blocks, adding or removing lines in an earlier block no longer resets a later block's edit mode, undo history, note card state, or saved viewport position, and duplicate blocks no longer overwrite the wrong block (previously saved positions are migrated automatically).
- PDF++ highlight outlines on expanded note cards: when **Expanded note style** is set to **One card with the title** (or on cards in Nested boxes), the PDF++ highlight outline now wraps around the combined title-and-note card at the configured opacity without drawing an extra line across the seam; collapsed leaf cards in Nested boxes also show their PDF++ outline.
- Theme colors inside interactive embeds: when a mind map is embedded inside a container with its own light or dark appearance (such as Excalidraw), its theme colors and background palette now follow the container's appearance instead of the main Obsidian window's theme.
- Rightward logic layout on left floating topics: in a left-and-right Mind Map, a floating topic placed on the left side of the central topic now expands to the right when you explicitly set its branch structure to **Logic chart (right)**, with arrow-key navigation and drop targets matching that direction.

## [1.50.1] - 2026-12-19

### Fixed
- Embedded tables keep their body rows visible on older Android WebViews, including WebView 87.

## [1.50.0] - 2026-12-18

### Added
- New setting for expanded notes: show each one as a card together with its node. Under Settings ▸ Notes, **Expanded note style** has **Separate box** (the default, same as before) and **One card with the title**: the title becomes a light title bar as wide as the note, with the note attached right below it, like the cards in the Nested boxes structure. It works in every structure and for notes you keep shown, and open maps change right away. The bar is a light tint of the theme's main color or the branch color; a topic with its own color uses that one, and the central topic keeps its solid look. Topics without an expanded note look the same as before. With subtopics, the note stays attached to its title and the subtopics move out of the way, instead of the note going below the whole branch.

### Fixed
- In short windows, vertical toolbars now stay above Obsidian's status bar when it would cover their bottom edge, on either side of the map. Spacing and padding tighten only when needed to show the default buttons in full, keeping icons and click targets their original size. If they still don't fit, buttons scroll within the available height; scrolling over the toolbar keeps the map still. With enough room, the toolbar stays centered as before.

## [1.49.0] - 2026-12-18

### Added
- New structure: Nested boxes, for maps with many items such as a question bank. A topic with subtopics is a box with its title in the top-left corner; a topic without any, or a folded one, is a card; boxes sit inside boxes with no connecting lines. Items run down a column and then continue in the next one, and the number of columns is chosen for you, so the map no longer turns into one long strip. Expanded notes show right under the card's title. Boxes are just a thin light outline, and each card's title bar is a light tint of the theme's main color: Rainbow and Forest follow the branch colors, and a topic with its own color uses that one. Pick it from the structure menu in the toolbar, More ▸ Branch structure, or the default structure setting; floating topics can use it too. Topics inside a box can't have their own structure yet, and callouts, boundaries and summaries aren't drawn there (they stay in the note); `.xmind` export uses a logic chart instead. In the note it's `mindmap-structure: panels` or `%%layout=panels%%`; if you sync across devices, update them all, since older versions don't know this marker and show it as plain text.
- Relationships can now connect to boundaries: boundary to boundary, or between a boundary and a node. Right-click a boundary and choose **Add relationship**, or click its edge or title while connecting. Lines follow the boundary as it grows or moves and are removed with it. XMind imports keep relationships attached to boundaries too (#93). If you sync across devices, update them all, since editing in an older version may drop lines connected to boundaries.
- Rotate an image while viewing it large (gogoga-image#16): a new button to the left of the close button turns it 90° clockwise per click, and you can still zoom and drag it afterwards. This only affects the current view: the image file isn't changed, and the rotation resets when you switch images or close the viewer.

### Improved
- Viewing images large on phones and tablets (gogoga-image#16): the previous / next arrows are now at the bottom, on either side of "3 / 7", so they no longer sit on top of the image, and the image stays clear of that strip. If you were typing when you opened the image, the keyboard and editing toolbar are put away first so they don't cover the arrows.
- Pressing a button in the image viewer and releasing outside it no longer closes the viewer.
- Status columns in node tables: clicking an option in the dropdown now saves it and finishes editing right away, with the cell still selected, just like clicking a day in a date column. Choosing with the keyboard works as before (Enter picks, Enter again finishes), and multi-select columns still stay open so you can keep picking. Options are highlighted as you move the mouse over them.

### Fixed
- In node tables, choosing an option in a status column made the dropdown pop up again with the first option highlighted, so pressing Enter replaced your choice with the first option. The dropdown now stays closed and your choice is saved.
- Status columns in node tables: pressing Enter or Tab right after starting to edit a cell that already had a value replaced it with the first option in the dropdown, and so did typing an option's full name and pressing Enter. The dropdown now starts on the cell's current value, so it stays as it is unless you pick another one.
- After clicking a collapse or expand button, undo, arrow keys and other shortcuts work right away; you no longer have to click the canvas first. The same goes for the collapse button on an open note card and the buttons that hide and show the toolbar. Clicking a collapse button while you're typing in a node saves the text and collapses in one click (it used to take two).

## [1.48.0] - 2026-12-17

### Improved
- Phones (gogoga-mindmap#92): while you type in a node with the on-screen keyboard up, the bottom toolbar steps aside so it no longer covers the node, and the node is moved back above the keyboard. The toolbar comes back when the keyboard closes or you finish editing; whether you had it collapsed is kept.
- iPad and other touch screens: swiping a finger or pen across a node or an open note card now just moves the map; it no longer selects the node or pops up the floating toolbar. Tap a node to select it, or hold it to drag as before; a pen works like a finger. Long-pressing text in a note card selects text without opening a menu. The mouse works as before.
- Big tables in notes open faster in reading view (from gogoga Table): the page no longer re-lays itself out several extra times right after the table is drawn.

### Fixed
- Android: double-tapping a note card to edit it no longer closes the editor as soon as the keyboard comes up. If the keyboard would cover the line you're typing, the map and the editor move up together.
- After renaming a note or moving it to another folder, mind maps in it (code blocks and embedded `![[map]]`) used the note's old path until the note was reopened: edits in a code-block map failed to save ("file not found") and were lost on reopen, and relative image paths, links and link suggestions were resolved from the old location. They now follow the note's current path.

## [1.47.0] - 2026-12-16

### Added
- Tables in nodes can hide columns (matching gogoga Table 0.59.0): **Hide this column** in the column menu, or right-click a selection that spans several columns and choose **Hide these columns**. The node gets narrower, and a small mark on that header border shows the columns again with one click. The cells stay in the note; they just aren't shown.

### Improved
- In a read-only map and in recite mode, a single click on an image in a node's table opens it large, and you can step through the table's visible images.
- When a note shown on the canvas has a table, a single click on an image in it opens it large too, stepping through the images in that table.

## [1.46.0] - 2026-12-16

### Changed
- Tables in mind maps follow gogoga Table 0.58.0: choosing **Fit** under Widths in a node table's menu now also marks the table as Fit (`"fit":1` in its comment), and the Fit button stays lit. If the note is opened in the editor with gogoga Table 0.58.0, that table keeps filling the page as it gets wider or narrower. Inside nodes and in the note panel, tables look the same as before and keep their saved widths.

## [1.45.0] - 2026-12-16

### Added
- Select a whole branch at once (gogoga-mindmap#91): right-click → Fold & view → Select whole branch selects the node and every topic below it, folded ones included; with several nodes selected, it selects all their branches. Then clear colors or markers, or show or hide notes, for the whole branch in one go. It's also a command you can bind a key to in Settings → Hotkeys.

## [1.44.0] - 2026-12-16

### Added
- Task progress totals on any node (gogoga-mindmap#91): right-click → More → Show task summary, and the node shows how many of all the tasks below it are done, for example on the node above several groups or on the central topic. It's saved in the node's comment (`%%progress%%`); if you sync across devices, update them all, since older versions don't know this marker and treat that node's whole comment as plain text. The item appears while the Task progress setting is on.

### Improved
- Task progress now also counts tasks under plain nodes in between, such as groups (gogoga-mindmap#91): if "List" has tasks A and B plus a group "To do" holding task C, "List" shows 0/3 instead of 0/2, and "To do" still shows its own 0/1. Which nodes show progress is unchanged.

### Fixed
- With task progress below the text, the node's fold button sat lower than the branch line.
- The usage guide and README said clicking a checkbox cycles through incomplete, complete and removed; it only toggles between incomplete and complete (gogoga-mindmap#91). The docs now say so: remove the checkbox with Task checkbox in the right-click menu or Ctrl/⌘ + L.

## [1.43.0] - 2026-12-16

### Added
- Embedded mind maps can open where you left them (gogoga-mindmap#90): set "Where embedded maps open" to "Where I left it", and `![[map]]` embeds and mindmap code blocks open at the position and zoom you last dragged to, also after restarting Obsidian; click Fit on the toolbar to go back to the whole map. "Fit and center" stays the default.

### Improved
- Tables in topics: with the whole table selected, Backspace clears it first; pressing it again on the now empty table deletes it (same as the Table plugin), and ⌘Z undoes.

## [1.42.0] - 2026-12-15

### Added
- Tables in mind maps get the **None** style (same as gogoga Table 0.56.0): no lines at all, handy for side-by-side layouts; faint dashed lines show while you hover to edit, none in reading view or PDF export.

### Changed
- The table menu for tables in mind maps is tidier (same as gogoga Table 0.56.0): style, row spacing, text size, align, column widths and header rows are each one row of buttons with names lined up on the left, and the toggles sit together. Styles are renamed Grid, Minimal, 3-line, None and Theme; "Follow settings" is gone and the button chosen in settings has a small dot; column widths are a choice of Auto, Even and Fit.

### Fixed
- Buttons in the table menu for tables in mind maps showed the same tooltip twice.

## [1.41.0] - 2026-12-15

### Added
- New structure: Table. The map is laid out as a tree table: topics at the same level share a column, a parent cell spans the rows below it, and cells without subtopics stretch to the last column. For the whole map, pick Table in the structure menu on the toolbar; for one branch, right-click it → More → Branch structure → Table. A table branch on the left of the central topic grows to the left.
- Move between cells with the arrow keys: → goes to the next column, ← back to the parent, ↑ and ↓ to the cell right above or below. Topics added with Tab or Enter become cells, and folding and undo work as usual. Topics inside a table follow the table and can't have their own structure; notes stay collapsed (click the note icon), callouts aren't shown, and boundaries and summaries go around the whole table. If you sync across devices, update them all: older versions don't know this structure and show the default one instead.

## [1.40.0] - 2026-12-15

### Added
- Tables in mind maps can go without a header, same as gogoga Table 0.55.0 (suggested by ZhangLe_1949101 on Bilibili): pick 0 under **Header rows** in the table menu and the first row is drawn as an ordinary row, without bold text or tint. You can insert rows above it, delete it and drag it, and sorting and totals include it.

## [1.39.0] - 2026-12-14

### Added
- A whole map can now be written as a list, which edits like an outline: one text size and no depth limit (suggested by U092A and 3C电子黑科技 on Bilibili). Set "New maps are written as" to List and new or empty maps start as a list. The default is still headings, and maps that already have nodes keep the way they are written.
- Convert a whole map between headings and a list: right-click the central topic → More → "Convert whole map to a list" or "Convert whole map to headings". Both are also commands and can be undone. Colors, notes, summaries and relationships come along. Converting to headings stops at the "Deepest heading level"; anything deeper stays a list. If other notes link to headings of this note, you are asked before converting to a list.

### Changed
- With "Only headings as nodes" on, a note with lists but no headings used to open as an empty map. Its list items are now nodes.

### Fixed
- Several lines of text or a code block after a list item's sub-list were split in two. Deleting that child node or editing the item's note then dropped lines from the code block. They now stay in one piece.
- List nodes without text disappeared when the note was opened again.
- With Outliner installed, pressing Enter at the end of a list item that has a color, fold or other marker moved the marker and all child items to the new line, and Backspace at the start of the next item left the marker stuck in the middle of the text. Both are fixed for the two settings that hide markers in notes.

## [1.38.0] - 2026-12-14

### Added
- New structure, Timeline (vertical, both sides), suggested in the user group: main topics sit on the axis, and each can have subtopics on the left and the right. Inserting a main topic never flips the others, and a subtopic stays on the side you drag it to even as you add or delete others. Pick it from the structure menu in the toolbar; single branches and floating topics can use it too. The alternating timeline is unchanged. If you sync several devices, update all of them: older versions don't know this structure and fall back to the default one. XMind export turns it into XMind's vertical timeline (alternating).

## [1.37.2] - 2026-12-14

### Changed
- "Node text size" in settings now scales callouts and relationship labels too (#89, suggested by caomei2015). Before, only nodes, summaries and notes changed while these two stayed at a fixed size. If you have already changed this setting they will follow it after updating; at 100% nothing looks different.

## [1.37.1] - 2026-12-14

### Fixed
- When switching themes or toggling a CSS snippet changed node sizes, open mind maps were not laid out again, so spacing was off until you reopened the note (#87, found by Airpy). They now update automatically, keeping the node you are looking at in place.

## [1.37.0] - 2026-12-14

### Added
- Nodes can have no background (#88, suggested by Bin-T): select a node and click the second dot (⊘) on the floating toolbar, or pick it in the "···" palette. The node turns transparent and shows the canvas behind it; its lines stay. It is saved in the note as `%%none%%`. XMind export writes no fill, and XMind topics without a fill import as no background. If you sync several devices, update all of them: older versions show `%%none%%` as plain text.

### Changed
- "Clear color" on the floating toolbar is now "Theme default color". Its dot shows the color the theme gives the selected node, and clicking it goes back to that color. Its place and effect are the same.

## [1.36.0] - 2026-12-14

### Added
- Drag to resize images in node tables (Bilibili feedback): hover an image and drag the small square at its bottom-right corner. The width is saved in the image link, and double-clicking the square resets the size. On phones and tablets, tap the image to show the square, and tap again to edit the cell.

### Changed
- In node tables, images with a width in their link (such as `![[image.png\|500]]`) now show at that width and the column grows with them. Auto-width columns used to stop at 240 px.

## [1.35.1] - 2026-12-14

### Fixed
- "Default size of the note window" was ignored when adding a note, so the editor always opened at the same size (#86, reported by caomei2015). It now opens at the size you set; if you leave the setting empty, nothing changes.

## [1.35.0] - 2026-12-13

### Added
- Type how many rows or columns to insert in tables inside nodes (group chat feedback): the insert row / column items in the right-click menu now have a number box. Type 10 to insert 10 at once.

## [1.34.0] - 2026-12-13

### Added
- Export as XMind (group chat feedback): from the view menu (⋯ in the top-right corner) or the "Export as XMind" command. Images are packed into the `.xmind` file, so others can open it in XMind and keep editing. Topics, notes, colors, folding, structure, boundaries, summaries, callouts, relationships and floating topics come along; if anything changed (for example, a table in a node moved to the note), a notice lists it after the export.

### Fixed
- Opening or converting `.xmind` files from recent XMind versions dropped the fill color of topics.

## [1.33.0] - 2026-12-13

### Added
- The outline panel has a Notes tab (#85): it lists every note in the map in outline order. Click one to go to its node, double-click to edit it, without expanding notes on the map.
- The outline panel has a search box, shared by the outline and the notes.
- The outline panel can sit to the right of the map (#85): click "Move to the right" at the top of the panel. It's remembered; the default is still left. The toolbar and minimap make room for it.
- The right-click menu of a note box has "Collapse all notes" (#85), which also collapses notes you kept shown one by one.

### Changed
- Priority markers now go up to 9 instead of 5 (group chat feedback).
- The setting "Leaf topics get their own step when presenting" is now called "Topics without subtopics get their own step when presenting", which is easier to understand (group chat feedback).
- ⌘/Ctrl+Z and ⌘/Ctrl+Shift+Z undo and redo while the outline panel has the focus.
- On a narrow canvas where the bottom toolbar takes the full width, the minimap moves above the toolbar instead of covering its buttons.
- Opening a note's editor and closing it without typing leaves the text exactly as it was. It used to drop trailing spaces on empty quote lines.
- The Branch structure menu on a floating topic now says which layout applies when none is set (Bilibili feedback): "Default: …" when the central topic is a timeline or fishbone, instead of "Same as parent", and "Same as central topic" when it really follows.
- Floating topics can now use the logic chart that grows left, and floating topics on the left of a two-sided map can use horizontal timelines. These were grayed out.

### Fixed
- With gogoga Table installed, pasting a table into an empty note (or over a fully selected one) also added the same table to the map as a new topic (group chat feedback). It now only goes into the note.

## [1.32.2] - 2026-12-13

### Fixed
- Adding underline, bold or color from the format bar to text right at the start or end of existing highlight, bold or color could interleave the tags, so markup like `==`, `</u>` or `<span …>` showed up (group chat feedback). Selections now step inside hidden markers and grow to cover a whole format they only half cover, so tags no longer cross.

## [1.32.1] - 2026-12-13

### Fixed
- In the color menus for relationship lines and callouts, every color showed the same empty circle. The circles now show their colors.
- With a smaller Spacing, folding a branch made its fold button jump outward, farther from the topic than when expanded (group chat feedback). The button now stays put when you fold.

## [1.32.0] - 2026-12-13

### Added
- Images in a topic can sit to the left or right of the text (#84): right-click a topic with an image → Image position, then pick above, below, left or right of the text. It's there when the topic has one image at the start or end of its text. XMind files with images beside the text open the same way.

## [1.31.0] - 2026-12-13

### Added
- Relationship labels can have line breaks: as with summaries, press Shift+Enter while editing for a new line and Enter to finish.

### Fixed
- Table topics: after merging cells down the first column, the next cell in the merge's lower rows could turn bold (or change font) with themes or CSS snippets that style the first cell of each row. Only the real first column follows that style now.

## [1.30.0] - 2026-12-12

### Added
- Relationship lines can have their own color (#83): right-click a line → Line color. The line and its arrows change together, using the same colors as topics.
- Relationship labels get the format bar (#83): as with summaries, select text while editing to make it bold or italic, color it or highlight it. Shortcuts like ⌘B, ⌘I and ⌘U work too.

### Improved
- When a topic's whole text has a color, its automatic number uses that color too (#83) instead of a fixed light gray.
- Table topics get a "Follow theme" style: the header and borders use what your theme sets for Obsidian tables.
- On phones and tablets, tapping a topic that is already selected starts editing with the cursor where you tapped; no more double tap (Bilibili feedback). Double tap still selects all or puts the cursor at the end, as set in settings.

### Fixed
- Importing XMind dropped topic hyperlinks (Bilibili feedback): web and local file links become `[text](address)`, attachments are saved into the vault under their original names, and links to another topic become links within the note. Links that can't come along (to another XMind file, to a missing topic, or an attachment missing from the file) are counted in the notice at the top.
- On phones and tablets, long-pressing text while editing a topic didn't bring up the system menu (copy, search…) and ended editing (Bilibili feedback). Long press now selects text and shows the system menu as usual, also in callouts, summaries, relationship labels and note cards.

## [1.29.0] - 2026-12-12

### Improved
- Summary labels now match the size of the topics they cover. They used to be a fixed size smaller than topics and ignored the map font size setting; now they follow level styles, custom themes and the map font size. Resizing a single topic doesn't change its summary.

### Fixed
- Table topics: a cell line holding only `#`, `-`, `*`, `>`, `1.`, `---` and the like showed up blank; it now shows the characters as typed.

## [1.28.0] - 2026-12-11

### Improved
- Pasting into node tables keeps images and merged cells: tables copied from Excel, Feishu or web pages no longer lose their images (web images become `![](url)`, embedded or local images are saved as attachments), and merged cells stay merged.


## [1.27.0] - 2026-12-11

### Added
- Rename from the title bar (#82): the title at the top of the mind map view works like the Markdown view's. Click it to rename the file, press Enter or click elsewhere to save, Esc to cancel. It works with "Use the file name as the central topic" off, so you no longer need to switch back to Markdown. A name with / and similar characters, or one already taken, shows a notice and isn't used.
- Apply a topic's style to its level or branch (user feedback): right-click a topic → More → Apply style to, then pick "Every topic at this level" or "The whole branch". Its node color, whole-text color and text size are copied over (what it doesn't set is cleared on the others), and one ⌘Z undoes it. Width, folding, numbering and boundaries stay as they are.

## [1.26.0] - 2026-12-11

### Added
- The image viewer can switch images: when the mind map has several images, press ← / →, click the arrows on either side or swipe to go to the previous or next one. The bottom right shows "3 / 7".

## [1.25.0] - 2026-12-10

### Added
- Split a node at the cursor while editing: with the cursor inside the text, Tab turns the text after the cursor into a child of the node, and ⌘↵ (Ctrl+Enter on Windows) turns it into the next sibling. You keep editing the new node, and one ⌘Z undoes the split. With the cursor at the start or end, or with text selected, nothing changes: Tab adds an empty child and ⌘↵ inserts a parent. A cursor inside a link or formula moves past it before splitting, and colors, bold and other formatting carry over to both parts.

### Fixed
- The "Start numbering by typing 1." setting could silently remove numbers from your text: typing "1、2、3号楼" on the second sibling dropped the leading "1、" and numbered the whole group, and a node that already started with "1、" lost it when you entered and left editing without changes. Now numbering only starts for a number you just typed that matches the node's position (type "1. " on the first sibling, "3. " on the third), and not when a digit follows right after it ("1、2、3号楼", "1. 2023 report"). A notice tells you the group was numbered, and one ⌘Z undoes it.

## [1.24.0] - 2026-12-10

### Added
- Settings → Export → "Export location": where exported PNG, SVG and PDF files go. The default is now Ask each time, like Obsidian's own PDF export of notes: a Save As dialog on desktop (you can save outside the vault), the share sheet on phones and tablets (save to Files or send to another app). You can also pick the attachment folder (the previous behavior), the map's own folder, or a folder of your choice; these save straight into the vault, also on mobile without asking.
- Export as PDF now works on phones and tablets too: like Obsidian's mobile PDF export of notes, it opens the system print dialog, where you save it as a PDF or share it. The map is scaled and centered to fit the paper, with landscape paper for wide maps.

### Improved
- "Node spacing" now goes from 25% to 300% (was 50% to 200%), in settings and when right-clicking the Structure button.

### Fixed
- Editing a note in the map and then clicking elsewhere right away could occasionally wipe the whole map, or replace it with just the few words in the note. The map mistook the note editor's text for an edit to the whole file from a Markdown editor. It now only follows real Markdown tabs, and that live sync never accepts empty content.

## [1.23.0] - 2026-12-10

### Added
- "Outline colors" setting: rows in the outline panel can follow your theme's heading styles (the central topic in H1 color and weight, main topics in H2, and so on), or draw their indentation guides and arrows in the map's branch colors, so levels and branches are easier to tell apart. Off by default.
- Dragging a node now previews where it will land: a dashed placeholder the size of the node appears at the drop spot, with a line from its new parent, and its old connector fades. Dropping on a thin strip at the top / bottom of a node's parent-facing half (left / right in org charts) inserts it as the previous / next sibling; anywhere else still makes it the last child. Works in mind maps, org charts, timelines and fishbone diagrams (#73, thanks to selfdialog).
- Tables in nodes follow gogoga Table 0.47.0: individual cells can now be aligned left, center or right (right-click a cell; only the selected cells change).

### Fixed
- Switching the theme of a mindmap code block (or in its large editing window) didn't write `mindmap-theme` into the block, so the theme was lost on reopen (#79). It is now saved, and removed again when you switch back to the default theme.
- In "Main toolbar buttons" settings, buttons that only appear in some situations now say when (#80): "Sync with split Markdown" needs this note's Markdown open in another pane; notes, callouts and hidden nodes need the map to have them; theme, structure, branch lines and add relationship need the map to be editable. Before, such a button was switched on but missing from the toolbar, which looked like the switch didn't work.

## [1.22.1] - 2026-12-10

### Fixed
- Mind maps embedded with ![[map]] opened zoomed far out (#77). When the map first fitted itself, the preview box sometimes hadn't reached its full size yet, and that tiny zoom was remembered as if you had chosen it. Only zooming you do yourself (wheel, pinch, the ± buttons) is remembered now, and the toolbar's Fit button forgets the remembered zoom and goes back to fitting automatically. Zoom levels remembered by earlier versions are cleared once on update; a zoom written in the link, such as ![[map|80%]], is unaffected.
- With "Where the outline puts the node" set to Edge, timelines now follow the branch direction too (#78): horizontal timelines (same side and alternating) put the node on the left, vertical timelines on the left for right-growing branches and on the right for left-growing ones, and alternating ones by each branch. Timelines used to always center.
- On phones and tablets the note window's drag bar is taller: it was 10 pixels, and on an iPhone a slightly-off touch panned the canvas instead. Tapping the bar twice puts the window back beside its topic; double-tapping did nothing on iPhone before.
- Tables in nodes follow gogoga Table 0.46.0: on phones and tablets, tap a cell and drag the round handle on its bottom edge to change the row height; tap it twice to go back to automatic. Editing a sideways-scrolled table on iPhone no longer shifts the view left. The column and row resize lines fade in after the pointer rests on a border, so moving across a table no longer makes them flash, and row height is dragged from the first column. Turning off the + buttons for an edge in gogoga Table's settings hides them in tables in notes too.

## [1.22.0] - 2026-12-10

### Added
- Recite mode now has a bar at the top with **Punctuation only**, **Hide bold** and **Exit** (a Bilibili user's suggestion). One click switches each, and the choice is remembered next time; both are also in Settings, under Markers.
  - Punctuation only: node text is split at punctuation and every piece is covered with a line, leaving only the punctuation, for reciting from memory. Click a piece to reveal it, click again to cover it. Display only — nothing is written to your file. In-map review still covers only highlights, and the split comes back when you leave review.
  - Hide bold: bold text is covered like `==highlights==` and revealed with a click, and bold text becomes a cloze card in review. Off by default, since bold is often just emphasis.
- Numbering styles (Bilibili user feedback): right-click a node → **Numbering** now offers 1. 2. 3., A. B. C., a. b. c., I. II. III., i. ii. iii. and hierarchical 1 / 1.1 / 1.1.1, which numbers every level below in one go (and keeps numbering children you add later). The same menu has **Number siblings** and **Number children**. In the Markdown the list stays a plain `1. 2. 3.` numbered list, so other apps still show it numbered; the style is a hidden `%%num=A%%` on the parent. Exported images and PDFs show the styled numbers.
- Keyboard-only numbering and tasks (Bilibili user feedback): every numbering action — number siblings, number children, remove numbering and each style — is a command you can bind in Settings → Hotkeys. **Add / remove the task checkbox** is a command too: bind it to any key and that key replaces Ctrl/⌘ + L (which stays the key until you do). Menus show the key you bound.
- Name your colors (Bilibili user feedback): in Settings → Toolbars and colors, click the pencil on a node color to say what it means — say yellow = Key point, blue = Key info. The name shows in the floating toolbar's color tooltips, the ··· palette and the callout color menu, as "Key point (Yellow)". Text colors can be named the same way (shown in their tooltips and the right-click text color menu). Names live in the plugin settings; notes still store just the color, so nothing in your files changes.
- Color legend: turn on **Color legend** in Quick settings (or Settings → Toolbars and colors) and a small legend in the top-right corner of the map lists the named colors this map uses. Off by default.
- Move the note window (Bilibili user feedback): the window that opens from a node's note icon (for viewing and editing) has a drag bar along its top. Drag it anywhere on the canvas so it stops covering the map; a dashed line links it to its node while it's away. Next time that note opens it's on the same side of the node at the same distance, at any zoom; double-click the bar to put it back by the node. Like the window's size, the position is remembered per file by the plugin, and your note isn't changed. Dragging in the text still selects it and the bottom-right corner still resizes; on touch screens, drag the bar with a finger.
- Boundaries around floating topics, including several at once (Bilibili user feedback): select one or more floating topics (drag a selection box, or Shift- / Ctrl- / Cmd-click) and use the floating toolbar's boundary button, Ctrl/Cmd + Shift + B, or right-click → **Add boundary**. The boundary follows its topics: it grows and shrinks as you drag, fold or delete them. Like other boundaries it can have a title, is selected with a click and removed with Delete, can be undone, and shows up in exported images and PDFs and in embedded maps. Right-click a topic in the boundary for **Take out of boundary**; select other floating topics and right-click one in the boundary for **Add selected floating topics to this boundary**. The note stores it in each topic's hidden marker (`frame=f1 "Title"`), so renaming topics doesn't affect it.
- Tables in nodes follow gogoga Table 0.45.0: selecting several cells shows their sum, average, count, min and max under the table; freeze the first few columns with **Freeze up to this column**; drag a row's bottom edge to set its height; truncate long text in a column to one line with an ellipsis.

### Changed
- On phones and tablets, the keyboard's return key now adds a new line while editing a node (Bilibili feedback: on-screen keyboards have no Shift, so return confirming the edit left no way to break a line), and the key is labelled accordingly; tap elsewhere to finish. To have return confirm the edit, set **Return key on phones and tablets** (Settings → Editing and interaction, also in Quick settings) to Confirm; the key then reads Done. Desktop is unchanged.
- The side by side button at the top right of Markdown notes now shows only on mind map notes by default, instead of on every note. **Side by side button in Markdown view** (Settings → Markdown and embeds) offers Mind map notes only, All notes and Don't show; if you had turned it off, it stays off. Any note can still be opened side by side from its ⋯ menu.

### Fixed
- Tables in nodes follow gogoga Table 0.44.1: after another paragraph links to a table with `[[#^…]]`, its merged cells, colors, title and note no longer stop working.

## [1.21.0] - 2026-12-09

### Added
- Edit images in nodes: with gogoga Image (0.16.0 or later) installed, right-clicking an image in a node adds **Edit image ▸** with the image plugin's tools: crop, rotate and flip; rotate left or right; annotate; resize the original; straighten perspective; and restore the version before editing (Bilibili feedback). When a node has several images, the one you right-click is edited, and the map shows the change straight away. Annotating saves a new image and switches the node's link to it (Cmd/Ctrl+Z switches back); the original is kept. Without the image plugin the item is greyed out, and clicking it explains how to get it.
- Drag the outline panel's right edge to change its width; double-click to reset it. Rows cut off for length show the full text when you hover over them (zhiqiang's feedback).
- Setting "Where the outline puts the node" (zhiqiang's feedback): Center (the default, as before), or Edge (by branch direction), which puts nodes on right-pointing branches at the left of the canvas, left-pointing ones at the right and downward ones at the top, so the map only moves along one direction.

### Changed
- Cross-branch summaries: when the selected nodes have different parents, nodes already under another summary can be included too. Dragging an ordinary summary's end handle past its siblings onto another branch turns it into a cross-branch summary; dragging it back turns it into an ordinary one again.
- Cross-branch summary menu (zhiqiang's feedback): new **Extend range by one node** and **Shrink range by one node**. **Add subtopic** is greyed out for now and explains why when clicked (cross-branch summaries hold text only).
- Nodes covered by a cross-branch summary are highlighted the same way as selected nodes (zhiqiang's feedback).
- With gogoga Image installed, images pasted, dropped or inserted in a mind map are saved by it, with the same name, format and folder as when pasting in Markdown (Bilibili feedback). Turn off its paste handling to save them the old way.
- The divider between the outline panel and the map is now a thin line like in gogoga Outline, showing the accent color on hover.

### Fixed
- Several spaces in a row in a note showed as one on the note card, so the text didn't line up with the editor (zhiqiang's feedback). They now keep their width; the note's text is unchanged.
- The editor for an expanded note jumped around (zhiqiang's feedback): near the right edge of the map it slid left over other nodes. It now always opens at the card's top-left corner, panning the map first if it doesn't fit, and starts at the card's height, growing as you type instead of opening as a large box. With "Edit box size for expanded notes" set to "Easy to read", only the width of 260 is kept as a minimum.
- With Custom Attachment Location installed, images pasted into a mind map weren't renamed by its rules (#76). They are now named by it, as when pasting in Markdown. The mind map's own "Pasted image" names now use local time like Obsidian (they used UTC).
- Exporting an embedded mind map with expanded notes to PDF or an image squashed the nodes together over the notes (#75).

## [1.20.0] - 2026-12-09

### Changed
- Embedded mind maps: "Auto-hide toolbar" is now its own switch next to the Toolbar choice (#75), so it works with both Full and Custom. It now behaves the same in reading view as in editing view and on canvas cards: the toolbar shows while the mouse is over the map or the map has focus. If you had picked "Auto-hide" before, you get Full with the switch turned on.
- Summaries can have more than one line (user feedback): press Shift+Enter while typing a summary. Line breaks are saved as `<br>` in the note, and show as real line breaks when you edit the summary again. Pressing Tab while typing a summary saves the text and adds a subtopic after it, turning the summary into a summary topic: a line of its own in the note, which can have child topics.

### Fixed
- Embedded mind maps now export correctly (#75): with Obsidian's "Export to PDF", Better Export PDF and Export Image, an embedded map used to come out shifted to one side, with the toolbar showing, or missing. It's now exported as a picture of the whole map, centered, shrunk to fit the page width when it's too wide, without the toolbar.
- Embedded mind maps remember their notes (#75): with "Expand notes" on, a note you collapse in an embedded map stays collapsed after switching between reading and editing view or reopening the note, and so does the note button on its toolbar. A map embedded with ![[note]] shares this with the mind map note itself, and every copy that's open updates together. Embedded maps also get "Keep shown" for a note now (with "Expand notes" off): the note stays under its node and the nodes around it move out of the way.

## [1.19.0] - 2026-12-08

### Added
- Settings "Mind map notes in hover previews" and "Embedded mind map notes" (#74): when you hold Ctrl (⌘ on Mac) and hover a link to a mind map note, or embed one with ![[note]] in another note, you can choose to show the note's Markdown text as Obsidian does instead of a mind map. Both are in the Embed group and still default to Mind map; they work independently, and changing the embed setting updates open notes right away.

### Fixed
- The fold button no longer gets partly hidden behind child nodes when Spacing is turned down: if the default position doesn't fit, it sits in the middle of the gap between the node and its children, and always stays on top of them. Nothing changes at normal spacing.
- Search: when a hit is in a note, the snippet in the result list no longer shows tags such as `<span style="color:…">`, table divider rows or table comments, only the text you see; words inside tag attributes (such as style) no longer count as hits. Matching words are now highlighted in node text, expanded note cards (including tables in notes) and the note viewer, with the current one in a darker color; closing search clears them.

## [1.18.0] - 2026-12-08

### Added
- Support for H7–H12 headings from the Extended Headings plugin (user feedback): while it's enabled, lines starting with 7–12 # are heading topics too, up to the maximum level set there. Adding child topics and "Convert level to headings" can write headings below H6, "Deepest heading level" goes up to H12, and "Color by level" with heading colors uses its heading colors for levels 7 and below. Without the plugin (or with it disabled) lines starting with 7 # stay plain text as before, so notes aren't affected; open mind maps update by themselves when you enable or disable it or change its maximum level.

### Changed
- Changing "Deepest heading level" now applies to open mind maps right away, without reopening them.


## [1.17.2] - 2026-12-08

### Changed
- "Color by level" has a new setting, "Use level colors for" (#72): "Background and lines" (as before), "Text", or "Both". With "Text", topic text takes its level's color, so together with "Follow Obsidian heading colors" topics match your note's H1–H6 headings. A central topic with a filled background keeps its own text color.
- The format bar has a Highlight button after B I S U (user feedback). It writes Markdown's own `==text==`, not an HTML tag; click again to remove it. It's in the format bar for notes as well as for topics and topic notes.
- The outline panel now has indentation guides (user feedback): like Obsidian's own outline, a vertical line runs under each parent's arrow so the levels are easier to tell apart. On by default; turn off "Indentation guides in the outline" in settings if you don't want them.
- The expand / collapse arrows in the outline panel now use the same icon as gogoga Outline: larger and easier to click, with a hover background, and a bigger tap area on phones.
- In the outline panel, the note marker is now a sticky-note icon and the "Show levels" button a tree icon, so the two no longer look alike; the close button is an icon too.

### Fixed
- A topic holding only a table and no text showed up as a blank row in the outline panel (user feedback). It now reads "Table: " followed by the header cells, in a lighter color, and no longer shows a note marker when the note holds nothing but that table.

## [1.17.1] - 2026-12-08

### Fixed
- Markmind notes (with `mindmap-plugin: rich` or `basic` in their properties) were opened as mind maps by this plugin (user feedback). Notes marked `rich` are now always left to Markmind, and `basic` notes are left to Markmind or Enhancing Mindmap while either is enabled. To view one here, choose "Open as mind map" in the file menu; nothing is written to the file.

## [1.17.0] - 2026-12-08

### Added
- An image in a node can be dragged to another node on its own (user feedback): click the node to select it, then press and drag the image. Drop it on the top half of a node to put it above the text, or the bottom half to put it below; dragging within the same node moves it to the other side of the text. Without selecting the node first, pressing an image still drags the whole node, as it does when the image is the only thing in the node.
- A table in a node can be dragged to another node (user feedback): press the button at the table's top-left corner and drag. The table, with its column widths and colors, moves into that node's note and shows in the node; a plain click still opens the table menu. Nodes that already have a table don't accept one, and a table-only child node is removed once its table is dragged away.
- While dragging, a small preview follows the pointer and a line marks the drop spot (an outline around the node for tables). Dropping on empty space or pressing Esc changes nothing, and ⌘Z undoes it in one step.

## [1.16.1] - 2026-12-07

### Fixed
- Spaces at the start of a line inside a table cell (after a line break), in node tables and note tables, were dropped when displayed; they now show as typed (user feedback).

## [1.16.0] - 2026-12-07

### Added
- New structures **Logic chart (leftward)** and **Org chart (upward)** ([#69](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/69)). Pick them for the whole map from the structure menu in the toolbar, or for a single branch with right-click → **More ▸ Branch structure**. In an upward org chart the subtopics sit above their parent, notes still hang below their node, summary braces sit above the branches they cover and boundary titles stay on the top row; arrow keys follow the direction. When importing .xmind files, XMind's leftward logic chart and upward org chart come across as they are.
- Choose arrows and line style for relationship lines ([#70](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/70)). Right-click a line → **Arrows** for an arrowhead at the end (as before), at both ends or none, and **Line style** for dashed (as before) or solid. New settings **Relationship line arrows** and **Relationship line style** change the default for all lines, also in the toolbar's quick settings. A line set on its own is stored as `arrow=both` or `stroke=solid`; nothing is written when it matches the default. PNG/SVG exports draw lines as set.

### Fixed
- When a branch with its own structure sat inside another branch with its own structure (say, a timeline branch inside an org chart branch in a logic chart), the line to the inner branch was attached where it had been before the outer branch was moved, leaving an extra segment that doubled back.
- Branch structures that would grow back into the line to the parent (such as leftward on a branch to the right of its parent) are grayed out in the Branch structure menu; maps written by hand or in older files with such a setting now follow the parent's structure instead of overlapping that line.

## [1.15.0] - 2026-12-07

### Added
- New command **Insert a line break inside the node (`<br>`)**. When you write a mind map in the Markdown note itself, Enter starts a new node and Shift+Enter is Obsidian's own line break (the next line becomes a note), so a line break inside a node meant typing `<br>` by hand. The command inserts `<br>` (replacing any selected text); give it a hotkey such as Alt+Enter in the Hotkeys settings. It only works in mind map notes and doesn't affect other notes.
- **Edit box size for expanded notes** setting: **Easy to read** (default, as before: when the map is zoomed out the box opens at full size, at least 260 × 140) or **Same as the note** (the box is exactly the note's size on screen, follows the zoom and covers nothing else). Also in the toolbar's quick settings.

### Fixed
- Superscript and subscript (`<sup>…</sup>`, `<sub>…</sub>`) showed as raw tags in nodes (they already worked in notes). Nodes now show them too, and they can contain other formatting such as bold (user feedback).
- With themes that give callouts their own text size, such as OnePage, callouts in note cards were twice the size of the card's text and overflowed the card. Callouts in notes now follow the note text size (user feedback).

## [1.14.1] - 2026-12-07

### Fixed
- Editing a note card expanded on the canvas (double-click, or right-click > Edit note) made its tables narrower and shifted them right, so long text wrapped differently and looked bigger, and column widths dragged while editing didn't match what you saw afterwards. The editing area now has the same width as the card's text and lines up with it, so tables keep their column widths, row heights and line breaks. When the canvas is zoomed in, the whole editor is scaled by the same amount (before, only the text got bigger and the columns didn't); when zoomed out, the text stays readable but lines still break in the same places. The card's text size (from **Note text size** and **Node text size**) is kept in the editor too.
- When viewing a note (popup or card), each table row was half a line taller than while editing, so the table jumped when you started editing.
- Editing a note straight away with the shortcut or right-click menu, without opening it first, opened an editor narrower than the note popup, so wide tables and long paragraphs wrapped differently. It now opens at the popup's size.

## [1.14.0] - 2026-12-07

### Added
- Choose per tab whether a mind map follows the current note ([#56](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/56)). The new chain button in the mind map toolbar turns following on or off for just that tab, and the tab remembers it after Obsidian restarts. The old **Follow the active note** setting is now the default for tabs you haven't set, renamed **New mind map tabs follow the active note**. With it off you can have one map follow; with it on you can keep one map fixed.

## [1.13.0] - 2026-12-06

### Added
- Keep just a few notes shown (Bilibili feedback). Without expanding every note in the map, you can now keep chosen notes shown under their nodes, such as only the ones you need to study, so the map doesn't get cluttered. Click ≡ on a node to open its note and click **Keep shown**, or right-click a node and choose **Keep note shown**. With several nodes selected, all of their notes are kept shown at once, and this also works while the map is locked. Click ≡ or choose **Collapse note** to hide one again. The kept notes are remembered per file without changing your notes. Turning on **Expand notes** still shows every note, and turning it off goes back to just the kept ones.

## [1.12.1] - 2026-12-06

### Fixed
- Pasting text whose lines were separated by Word soft returns or the line/paragraph separators some apps and PDFs use squashed all the lines together, whether pasted into a topic being edited or as new topics. These line breaks are now treated like ordinary ones: line breaks inside the topic, or one topic per line.
- Number columns in node tables: lowering the decimal places (say from 3 to 1) didn't take effect. Padded zeros are now dropped down to the new setting; digits you typed are never rounded away.
- Note tables with long text got narrower when you double-clicked to edit, so lines wrapped differently and the text looked bigger. The table now has the same width and position whether you're viewing or editing.
- Colour tags carrying other styles in a node (such as `<span style="color: …; font-weight: bold;">` written by other tools, or colour plus background) showed up as raw source, and the colour value was even taken as a tag. They now display with their styles, and the tags stay hidden while you edit. Only text colour, background, weight, italics, underline and strikethrough are applied; your text is left as it is.

## [1.12.0] - 2026-12-05

### Added
- Markdown views now have a **Markdown and mind map side by side** button at the top right too (people couldn't find it; it used to be only at the bottom of the ⋯ menu). Every note gets it, not just mind map notes. It hides itself when the mind map of the same note is already showing next to it, and in mind map notes it sits right to the left of **Open as mind map**. You can turn it off under Settings → Markdown and embeds → Sync.
- Mind map note cards on a canvas can show as Markdown (#68). Under Settings → Markdown and embeds → Embeds, set **Mind map notes in canvas cards show as** to **Markdown**, and note cards dragged onto a canvas show the text the way Obsidian normally does. The default is still the mind map. Only note cards are affected; `![[map]]` embeds inside notes stay the same. Open canvases switch as soon as you change the setting.
- Click a summary or boundary and press Backspace / Delete to delete it; ⌘Z brings it back. When a node has both, the one you clicked is deleted.
- The note popover has a **Delete note** button next to **Edit** (hidden during recitation).
- Selecting text while editing a summary now shows the format bar; bold and text colour work, and the colour is still there after switching views.

### Improved
- Adding a summary to several non-adjacent siblings now makes one summary from the first to the last (it used to be split into pieces). If a node in between already has a summary, it is still split there.
- The **Expand to level** menu lists levels by the map's real depth (at least 3, at most 9), so deep maps can be expanded all the way at once.
- In zen mode, selecting text shows the format bar as usual; the node toolbar, main toolbar and outline panel stay hidden.
- Tables in notes now use the defaults from gogoga Table's settings (text size, alignment, style, stripes, density) while viewing too, so they are the same size as when editing and no longer jump when you double-click to edit (updating the mind map alone is enough).
- On phones the side-by-side button and menu items are gone: Obsidian on phones can't split the screen, and tapping it used to open an invisible tab, so it looked like nothing happened. Running the command shows a hint to use the button at the top right to switch between the mind map and Markdown.
- Tables in notes and code blocks follow gogoga Table 0.39.0: with the crosshair highlight the selected cell is darker, and clicking a cell closes a menu that was opened outside the table.

### Fixed
- On iPhone, opening a mind map a few times (for example switching between the home page and a map) made Obsidian quit and reopen. While panning and zooming on phones, the whole map was temporarily promoted to its own compositing layer, and this also happened when a map opened and zoomed out to fit; the iPhone ran out of memory and the system closed Obsidian. Phones no longer do this. Tested on an iPhone: a dozen-plus opens after a cold start with no crash, and dragging, zooming and zoomed-in text all look right.
- When the central topic is the file name (the note has no level-1 heading), its colour, label, relationship lines and width couldn't be saved and disappeared after switching views, and adding highlight or strikethrough renamed the note to `==name==.md`. These actions are now greyed out with a hint: add one level-1 heading to the note to set them.

## [1.11.1] - 2026-12-05

### Fixed
- On iPhone, presenting a large map (with **Speed up large maps** on) often made Obsidian quit and reopen after a few steps. This no longer happens. Tested on an iPhone by presenting back and forth for close to a hundred steps on 800-, 3,000- (full of formulas) and 5,000-node maps, entering and leaving presentation and switching to the whole map; fades work as before.

### Improved
- On large maps, the camera moves more smoothly between presentation steps and when jumping to a search result.

## [1.11.0] - 2026-12-05

### Improved
- Large maps are much faster (user feedback: a map with thousands of nodes full of formulas took seconds to open and stuttered when panning and zooming). When more than 300 nodes are visible, only the nodes near the screen are built, more are built as you pan, and every node you can see is there, with its real measured size and position. On the test machine, a 1,500-node formula map opens in 0.4 s instead of 3.8 s the first time and 0.1 s instead of 1.4 s after that, and panning and zooming went from about 50 ms to about 19 ms per frame (smooth). A 10,000-node map opens in 0.13 s instead of 1.8 s, adding a child or undoing takes under 0.1 s instead of about 1 s, and expanding everything takes 0.5 s instead of 2.5 s.
- Nodes off screen are measured quietly while idle and their sizes are kept on this device (not in the note, not synced), so the layout does not jump the next time you open the map.
- Each formula is rendered once and reused, so formula-heavy maps open and edit faster.
- New **Speed up large maps** toggle in Settings → Opening and display, on by default. Turn it off to build every node as before.

### Fixed
- After reloading or updating the mind map plugin, plugins that also change how files open, such as Excalidraw, stopped working (Excalidraw notes opened as raw Markdown). Unloading the mind map no longer undoes their changes.

### Notes
- Search, arrow keys, select all, editing, dragging, folding, presenting, recite mode and export all work as before on large maps. Exporting an image or PDF builds the whole map temporarily, so exporting a very large map takes a little longer than before (about 2–3 s more for 10,000 nodes).

## [1.10.0] - 2026-12-04

### Added
- Tables in nodes get **Insert link** in the right-click menu (user feedback). Right-click a cell to turn its text into a link with the cursor waiting for the URL; while editing a cell, select some text and right-click to link just that text. The editing menu also has cut, copy, paste and select all.
- With the Latex Suite plugin installed, its snippets now work while editing node text, callouts, summaries and other text edited right on the map (#67): inside `$…$`, `@a` becomes `\alpha` and `//` becomes `\frac{}{}`, just like in a note, and your own snippets work too; its math preview pops up above the cursor while it is inside a formula. Tab jumps through a snippet's tabstops; once they are done, Tab adds a child topic as before, and Enter still commits. Nothing changes if Latex Suite is not installed or not enabled.
- Tables in nodes get gogoga Table's option editing for status columns (#31): **Edit options…** in the column menu adds, renames (every cell using it changes too), deletes unused, reorders and recolors options. With gogoga Table installed and enabled, its **Status column presets** are used too: applied by header when a column becomes a status or multi-select column, and available from **Apply preset…** in the column menu. Without it there are no presets; everything else works the same.
- Tables in nodes can be searched too (#24 in gogoga Table): select a cell and press ⌘F / Ctrl+F, or use **Search this table** in the table menu, to show only rows that match. The header and total row stay, nothing is written to the note, and anything that could change hidden rows is turned off while searching. Esc closes it.

### Fixed
- Node tables: selecting a range of cells turned the grey header of the selected column white (same issue as in gogoga Table). Headers now keep their colour.
- Editing node text logged a scroll error to the console on every keystroke ("Reading the editor layout isn't allowed during an update"), and keeping the cursor in view then fell back to the default behaviour, which could scroll Obsidian's outer containers. No more errors, and only the map's or outline's own list scrolls.

## [1.9.2] - 2026-12-04

### Fixed
- On Android phones and tablets, long-pressing a node to drag it also opened the right-click menu, which covered the map and got in the way of the drag (user feedback). Now long-press and move the finger to drag the node, with no menu; long-press and lift without moving to open the menu.

## [1.9.1] - 2026-12-04

### Fixed
- After exporting a very large mind map as PDF, opening that PDF in Obsidian froze the app and clicks did nothing (user feedback). The whole map used to go on one page, so a long, narrow map became a single page tens of inches tall that PDF viewers took a long time to draw, with tiny text. Long maps are now split into pages with A4 portrait proportions, cut between nodes so no node is split in half, with text at normal size; maps that aren't long still export as one page.

## [1.9.0] - 2026-12-04

### Added
- Tables in mind maps (table nodes and tables in notes) can lock their column widths: turn on **Lock column widths** in the table menu (top-left corner) and dragging or double-clicking a column edge, distribute, fit, reset to automatic and set column width no longer change them; those menu items are greyed out with the reason. Adding columns and editing content work as usual. Same as gogoga Table 0.37.0.

### Fixed
- In tables in mind maps, a selection that included header cells showed no outline or tint (user feedback). The selection outline is now drawn above the header.
- Exporting a very large mind map as PNG did nothing and no file was created (user feedback). The image exceeded the browser's canvas size limit; it is now scaled down to fit.
- In exported PDF and PNG files, single-line node text with bold or italic parts could wrap onto a second line and spill out of the node (user feedback). Single-line nodes now stay on one line.
- Since 1.8.0, tables in notes no longer narrowed with the note box, so wide tables stuck out of it. They wrap to the box width again.

## [1.8.0] - 2026-12-04

### Added
- Tables in mind maps (table nodes and tables in notes) can have exact column widths: **Set column width…** in the column menu takes a number of pixels (40–2000); with a selection spanning several columns, **Set column width…** in the right-click menu gives them all the same width. Matches gogoga Table.

### Fixed
- In mind map tables, text written flush left after a list and a blank line in a cell was shown indented into the last list item (user feedback). It now shows flush left as it does while editing.

## [1.7.2] - 2026-12-04

### Changed
- Tables in mind maps (table nodes and tables in notes) now treat zebra stripes as a separate toggle: the table menu has **Zebra stripes** below the styles, and Default, Minimal and Three-line tables can all have them. Tables that used the Zebra style switch to Default plus zebra stripes and look the same as before. Matches gogoga Table 0.35.0.

## [1.7.1] - 2026-12-03

### Changed
- Pressing Esc while editing a node now keeps what you typed and leaves editing, just like Enter (user feedback: pressing Esc a few times to clear a mistyped input-method entry could wipe out a long piece of text with the last press). Callouts, summaries, relationship labels, boundary titles and renaming in the outline work the same way. To throw away an edit, press ⌘Z. A new node or summary left untouched still disappears on Esc.

## [1.7.0] - 2026-12-03

### Added
- Pasting a table copied from a note's source or a node note now creates a table node (user feedback). Before, pasting on the canvas turned each row into a node, and pasting while editing a node put the whole source, including the comment line that stores column widths, into the node's text. Now pasting with a node selected adds a child node holding the table, and pasting while editing a node puts the table in that node (or in a new child node if it already has a table). Column widths, merged cells and colors come along. If the pasted text has more than a table, it's pasted as text as before.

### Changed
- Diagnostics now watch mind map notes only (user feedback: a "lost over 30% at once" notice popped up while testing another plugin). By default only notes with `mindmap: true` are watched; other notes are not read or recorded, so another plugin rewriting an ordinary note no longer shows a notice. Every open note is watched only while **Detailed diagnostics** is on, which you turn on when the developer asks; it turns itself off after 7 days.
- The notice shown when a note goes wrong now says you can ignore it if you or another plugin made the change, and has two more buttons: **Don't show again** keeps saving copies on this computer without showing the notice (turn it back on with the new **Show a notice when a note goes wrong** setting under Diagnostics), and **Diagnostics settings** opens the diagnostics settings directly.

### Fixed
- Tables in notes looked different when viewing and editing the note (user feedback): when viewing, the header text was one size larger than the cells, cells were 1px wider, and lines were tighter. In a table with set column widths, text that just fit wrapped when viewing but not when editing. Font size, column width and line spacing are now the same in both.

## [1.6.0] - 2026-12-03

### Added
- Floating topics can now spread to both sides (user feedback): right-click a floating topic → **More ▸ Branch structure ▸ Mind map (left and right)**, and its children split to the left and right like the central topic's. Drag a child to the other side to pin it there. ← / → enter the children on the left or right. Attaching the topic back to the central topic removes this setting. Attached branches can't use it (they already grow in one direction, and children on the other side would run into the line to the parent). Floating topics set to a balanced map in XMind files open the same way. Saved in the note as `%%layout=mindmap%%`.

### Fixed
- Coloring a line in a note with a toolbar such as Editing Toolbar, with the selection running to the end of the line, added a second `%%fold%%` (user feedback): the hidden mind map marker at the end of the line was selected too, got wrapped in `<font color>…</font>`, and the original was kept as well. Now there's one marker, placed outside the formatting. Wrapping a whole line in bold, highlight and similar commands works the same way, so the marker isn't swallowed and settings like folding and color are kept. One undo restores the original.

## [1.5.0] - 2026-12-02

### Added
- Summaries can now span branches (#1, user feedback): select topics under different parents, even at different levels, such as one whole branch and a topic two levels deeper in the next branch. Then right-click → **Add summary** or press ⌘] (Ctrl+] on Windows). One brace covers both branches and everything between them, drawn outside that whole range. Double-click the text to edit it. Click the summary to show the handles at both ends of the brace, and drag a handle onto another topic to change where the summary starts or ends. If you delete the topic at one end, that end moves to a topic still inside the brace. When the brace sits far from the topics it covers, a thin dashed line leads from each end back to the first and last covered topic. Pointing at or selecting the summary outlines the topics it covers. Both can be turned off in the settings (**Dashed guides on cross-branch summaries**, **Highlight covered nodes on hover**). Saved in the note as `%%summary-to=r1 "text"%%` on the first topic and `%%id=r1%%` on the last one. Older versions of the plugin show these markers as text, so if you sync notes between devices, update the plugin on all of them. Not supported yet: between main topics in a fishbone diagram or timeline, between the two sides of a balanced map, and with floating topics. In these cases you'll see a hint explaining why.

## [1.4.0] - 2026-12-02

### Added
- Set the text size of individual nodes (user feedback): select one or more nodes, right-click → **More ▸ Text size** and pick one of five sizes. Only those nodes change, not their children, and the size still follows the theme and the **Node text size** setting. You can also add a **Text size** button to the floating toolbar (hidden by default; turn it on under **Floating toolbar buttons** in the settings). Saved in the note as a marker such as `%%fs=1.15%%`; older versions of the plugin don't recognize it, so if you sync notes between devices, update the plugin on all of them.

### Changed
- See where a floating topic will attach while you drag it (user feedback): the topic it will attach to is highlighted, with a line between the two when there's a gap. If you see neither, it stays where you drop it.

### Fixed
- On phones, Obsidian's navigation bar no longer covers part of the bottom toolbar after the keyboard closes, such as when you tap a search result or finish editing a topic. The overview map, the presentation controls and the search box (when the toolbar is at the top) also stay clear of the navigation bar.
- Floating topics could attach to a topic far away when you dropped them (user feedback). There was no distance limit on the empty side of the central topic in a balanced map, or along the spine toward the tail in a fishbone diagram. Now a floating topic attaches only when the gap between the two boxes is 24 pixels or less (the distance shrinks with the canvas when you zoom out), or when you drop it right on a topic. The drop areas for regular topics haven't changed.
- If a map had other floating topics, the empty space between them and the regular branches also counted as a place to attach. This affected regular topics too, so a topic could attach to the wrong place or change order when dropped. This no longer happens.
- Dragging a main topic in a balanced map no longer adds unneeded `left` / `right` markers to floating topics.

## [1.3.1] - 2026-12-01

### Fixed
- The floating toolbar no longer covers search results (#66). It hides while you type, move between results or open the results list, and comes back when you click a result or a topic in the map. On desktop, the list stays open after you click a result, and the search box stays above the toolbar, even if you've dragged the toolbar there.

## [1.3.0] - 2026-12-01

### Added
- Set a canvas background for one mind map (user feedback): click **Theme** on the toolbar or right-click empty space, then choose **Canvas background…**. The color is stored in the note's `mindmap-background` property and takes priority over a custom theme's canvas background; dark mode uses a matching dark color. Embedded maps and exported images use it too. Choose **Follow the theme** to go back.
- Drag the toolbar to the top, bottom, left or right of the canvas (user feedback). On touch screens, press and hold first. Press Esc while dragging to cancel.
- Right-click a toolbar button (or press and hold, then release on touch screens) for its common settings (user feedback). For example, the notes button lets you change the size of note text and note boxes. Changes apply right away. You can also move the toolbar or open the plugin settings from there. Buttons with no related settings show only the toolbar settings.
- New setting **Hide the toolbar automatically** (off by default, user feedback): only a small handle stays on the canvas. The toolbar appears when the pointer moves to the canvas edge next to it or near the handle, and hides when the pointer leaves, but not while you're using one of its menus. On touch screens, tap the handle to show it and tap elsewhere to hide it. Click the pin to always show it again.
- Drag the floating toolbar (user feedback) by the handle on its left, or by any of its buttons (on touch screens, press and hold the button first). It stays where you drop it, even when you select another topic or reopen the map. To undo this, double-click the handle, or right-click the toolbar (press and hold, then release on touch screens) and choose **Restore the default position**. Phones don't show the handle; press and hold the toolbar to drag it.

### Changed
- Set the bend while adding a relationship (user feedback): before clicking the end topic, click empty space and the line will pass through that point; click somewhere else to move it. Clicking the end topic right away works as before. If the default line shape is straight or right-angled, lines with a bend are drawn as curves.
- You can add a relationship without selecting a topic: run the **Add relationship** command, or right-click empty space and choose **Add relationship**, then click the start and end topics. You can also add an **Add relationship** button to the main toolbar (hidden by default).
- Clicking empty space no longer cancels adding a relationship; press Esc, click × on the hint, or right-click to cancel. You can zoom with the toolbar while connecting, and moving the pointer over a topic shows what the finished line will look like.

### Fixed
- Pasting colored text into other colored text showed `<span …>` (user feedback). Highlighter colors and underlines had the same problem, and bold, italic, highlighted or struck-through text lost its formatting when pasted into text with the same formatting. Text with the same formatting is now merged, and text in different colors keeps its own color. A highlight pasted inside another highlight takes the outer color. Tables in topics do the same (synced from gogoga Table).
- Text that already had these extra tags now displays correctly, so you don't need to fix it by hand. Copying from it no longer adds more tags.
- Copying from the very end of formatted text into the plain text after it no longer copies an extra closing tag.
- In tables in topics and notes (synced from gogoga Table), a checked `[x]` at the start of a cell now crosses out only the line next to the checkbox, and checkboxes in task lists (`- [ ]`) no longer sit too close to the cell border (user feedback).

## [1.2.5] - 2026-12-01

### Fixed
- If one end of the selection was inside a tag, such as a text color or highlight, formatting the text broke the tag: the style was lost, and color codes such as `#ffd43b99` could become Obsidian tags (user feedback). This was easy to run into when editing the source, or when tags were shown next to the cursor. Formatting now applies only to the selected text, and selecting only the code inside a tag changes nothing. Clearing formatting no longer breaks tags either. If the existing formatting is too tangled to change without breaking a tag, the note is left as it is. Tables in topics do the same (synced from gogoga Table).
- Tables in notes that are indented under a list item now show merged cells, background colors and column widths (user feedback). A table right after its list item, with no blank line between them, used to show as source text and now shows as a table. Tables stay in their list items.

## [1.2.4] - 2026-11-30

### Changed
- When you drag a floating topic, its subtopics, lines, notes, boundaries and everything else in the branch now follow the pointer, and the branch stays exactly where you drop it (#64). Before, the preview didn't match where the topic landed, and the topic moved less than the pointer. In the **Mind map (left and right)** layout, subtopics switch sides as soon as you cross the central topic. Over a spot where the branch can attach, it fades so you can see where it will go.
- You can select several floating topics and drag them together.
- With **Drag a topic to empty space** on, the preview now lines up with where the topic you're holding will land.
- Press Esc while dragging to cancel. If you scroll or zoom the map while dragging, what you're dragging stays under the pointer.

### Fixed
- With **Sync with Markdown side by side** and **Follow the active note** both on, clicking another note in a split and then clicking back made the note jump to the heading you were on before (#65). This happened when the map was in another window, or the note was in Reading view. The note now stays where you click, and the map follows; clicking a topic still moves the note to it.

## [1.2.3] - 2026-11-30

### Changed
- With **Hide format tags in notes** on, `<br>` always shows as a line break in the Live Preview of Markdown notes (user feedback). Before, the tag appeared when the cursor was next to it, and the lines joined into one. Arrow keys now move past it in one step, and Backspace or Delete removes it in one go; the note still stores `<br>`. Code, math, comments, tables and Source mode are unchanged.

## [1.2.2] - 2026-11-30

### Added
- While editing a topic, typing `[[#` lists the current note's headings, and `[[note#` lists that note's headings. Keep typing to filter, use ↑↓ to choose, and press Enter to insert. Tables in topics do the same (synced from gogoga Table, table #25).

### Fixed
- Links to a heading now jump to its topic in a mind map even if the heading contains characters such as `|`, `#` or `:`, or has mind map markers at the end of its line (the older style).
- Tables in topics: typing a space and `#` in an unfinished link no longer opens the tag list, and long suggestion lists scroll as you move with ↑↓ (synced from gogoga Table).

## [1.2.1] - 2026-11-30

### Fixed
- Pasting in a note could add topics to a mind map instead (#64):
  - While editing a topic, a single click in a note's text, title or properties let the mind map take the focus back, so the next paste added topics. Callouts, summaries, boundary titles and relationship labels did the same. Your text is still saved, and the focus now stays where you clicked.
  - After selecting a topic and then clicking a checkbox in a note, keys still went to the mind map: pasting added topics, and Backspace or ⌘ / Ctrl+X deleted the selected topic. When you switch to another tab in the same window, the mind map no longer receives keys or pastes. The topic stays selected, and you can use the keyboard again when you switch back.
  - After selecting a topic in a mind map embedded in a note and then clicking a checkbox in the same note, pasting no longer adds to the mind map.
  - After moving a mind map to a new window, pasting in Reading view in the original window no longer adds topics.

## [1.2.0] - 2026-11-30

### Added
- Five new commands: make the selected nodes tasks, remove their task checkboxes, mark the selected tasks done / not done, and turn numbering on or off for the selected nodes and their siblings. Each can have its own key in Settings → Hotkeys, and they work on several selected nodes at once. They have no default hotkeys; ⌘ / Ctrl+L and "Number the selected nodes and their siblings (on / off)" work as before (Bilibili feedback).

### Fixed
- The toolbar no longer shows up as an empty bar whose "Show toolbar" button does nothing (#63). Other plugins, such as Mindmap NextGen, also use the class name `.mm-toolbar`, and their styles kept the small handle for the collapsed toolbar visible and could stretch it over the whole toolbar. The toolbar now uses `gg-mm-toolbar`, so the plugins' styles no longer affect each other. If your CSS snippets use `.mm-toolbar` or `.mm-toolbar-handle`, change them to `.gg-mm-toolbar` and `.gg-mm-toolbar-handle`.
- On Android phones and tablets, double-tapping a topic to edit it selected only the word you tapped, whatever "When editing a node" was set to, so typing replaced that word (#60). It now follows the setting: the cursor goes to the end, or all the text is selected.
- On Android phones and tablets, tapping elsewhere in the text while editing a topic didn't move the cursor. It now goes where you tap.
- On Android phones and tablets, double-tapping an image in a topic opened the full view and closed it again right away, so nothing seemed to happen. The image now stays open.
- Tables in topics: line breaks at the start or end of a cell are no longer lost, and on Android you can tap to move the cursor while editing a cell (synced from gogoga Table).
- After right-clicking a topic and choosing **Make floating topic**, it stayed where it was and overlapped the topics and notes that moved into its place (#64). If it would overlap, its whole branch now moves to the nearest free space, also avoiding callouts, summaries, boundaries, lines and other floating topics, and the canvas follows. One undo restores everything. Topics that don't overlap anything, and topics you drag out yourself, stay where they are.
- When viewing an image large, long and narrow or very wide images shrank to almost nothing and couldn't be zoomed (#63). They now open at a readable size, long ones from the top and wide ones from the left; other images still show in full. Zoom with the wheel or two fingers, drag to move, and double-click to switch between the whole image and its original size. Click empty space or the × in the top-right corner, or press Esc, to close; clicking the image no longer closes it. This includes images in notes.

## [1.1.7] - 2026-11-29

### Fixed
- Tables in topics: with Obsidian's "Strict line breaks" setting on, lines in a cell no longer run together into one line (synced from gogoga Table).

## [1.1.6] - 2026-11-29

### Fixed
- While editing a topic or a cell of a table in a topic, link colors are now refreshed as soon as an input method (such as Chinese pinyin) commits text, so that text typed after `[[` doesn't stay gray (reported on Bilibili).

## [1.1.5] - 2026-11-29

### Fixed
- Tables in topics: with Obsidian's "Right-to-left (RTL)" setting on, arrow keys, column resizing, the row handle, the fill handle, a frozen first column, sideways scrolling and the left / right menu items now follow the direction on screen instead of being reversed (synced from gogoga Table).

## [1.1.4] - 2026-11-28

### Added
- The main toolbar can be collapsed on its own (#61): click the arrow at the end of the toolbar and it folds away, leaving a small handle in its corner that brings it back. It applies to every open map and is remembered. The command "Hide / show toolbar" can be given a hotkey under Settings ▸ Hotkeys. Use it when you don't want zen mode to hide everything.

### Fixed
- With "Use the file name as the central topic" on, renaming or moving another file in the vault changed the open map's central topic to that file's name, and editing the map afterwards renamed the map file too (#59). The central topic now only follows renames of the map's own file.

## [1.1.3] - 2026-11-28

### Changed
- While editing a topic, links such as `[[note]]` and `[text](url)` are shown in the link color with faded `[[` and `]]`, like in Obsidian's editor, including a `[[…` you're still typing (reported on Bilibili). On dark topics such as the central topic they keep the text color and get an underline.
- In the `[[` suggestions, notes now come before images and other attachments with similar names, in tables inside topics too (reported on Bilibili).

### Fixed
- On Android tablets, branch lines didn't line up with topics and drifted further apart away from the center (Huawei and Xiaomi tablets, reported on Bilibili, #62). On screens with a fractional scale factor such as 1.75 or 2.25 the whole line layer was scaled; lines now line up with topics.
- With "Expand notes" on, dragging a topic drew the insertion line through the middle of the previous topic's note, and you couldn't drop below the last topic when it had a note (reported on Bilibili). The line is now drawn below the note, and you can drop below it.
- Tables in topics: selecting text in a cell and pasting a URL now turns it into `[text](url)` (synced from gogoga Table).

## [1.1.2] - 2026-11-27

### Fixed
- Editing a boundary title or summary text put one character on each line until you finished editing (reported on Bilibili). The edit box now grows with the text and stays on one line.

## [1.1.1] - 2026-11-27

### Added
- "Insert mind map (code block)" command: inserts a `mindmap` code block with a central topic at the cursor in a Markdown note, shown as a mind map right away (if the line has text, the block goes on its own line). With Obsidian's Slash commands core plugin on, type `/Insert mind map` in a note (#54).
- Setting "Editing and interaction ▸ Auto-pair quotes and brackets" (off by default): while editing a node, typing an opening quote, bracket or guillemet adds the closing one and puts the cursor in between: “” ‘’ "" '' （） () 《》 「」. With text selected, it wraps the text; typing the closing one right after steps over it, and Backspace between an empty pair removes both. Works with punctuation typed through a Chinese input method too (#55).
- A "Floating toolbar on / off" toolbar button turns "Floating toolbar on selected nodes" on or off in one click; it's highlighted while on. It's hidden by default: turn it on under Settings ▸ Toolbars and colors ▸ Main toolbar buttons (#56).

### Changed
- Follow the active note: with more than one window open (say, a separate window on another screen), a map follows only notes in its own window, so two windows that each have a note and a map no longer follow each other's notes. If a window has no map, notes there still drive a map in another window (#56).

## [1.1.0] - 2026-11-27

### Added
- **Presentation mode**: the Present button on the toolbar, the "Start presentation" command, or "Fold & view ▸ Present from here" in a topic's right-click menu. It walks through the map branch by branch in document order: each step shows the current topic, its parents and subtopics and fades the rest, and the view frames that branch. →, Space or PageDown go to the next step, ← or PageUp to the previous one (presentation clickers work), O shows the whole map for a moment, Home and End jump to the start or to the closing whole-map view, and Esc exits. Click any topic to jump to it; on phones, swipe left or right. Editing is locked and zen mode is on while presenting, nothing is written to the file, and the view and selection are restored afterwards. Topics without subtopics appear with their parent; turn on "Leaf topics get their own step when presenting" to stop at each of them. Collapsed branches are not stepped into.
- **Enhancing Mindmap files**: notes with `mindmap-plugin: basic` in the frontmatter now open as mind maps (not while the Enhancing Mindmap plugin is enabled; use "Open as mind map" in the file menu to switch). Its trailing `^id` that marks a collapsed node is read as collapsed and no longer shows up in the topic text, and collapsing or expanding here writes it back the same way, without adding `mindmap: true` or `%%fold%%`, so the two plugins don't trip over each other.
- **Map overview (minimap)**: on large maps (150 topics or more) a small overview of the whole map appears in the lower-left corner, with a frame around the part you're looking at; click or drag in it to move there. Choose Automatic, Always or Never under Settings ▸ Opening and display ▸ Map overview. It's hidden in narrow panes, embedded maps, presentations and zen mode.

### Changed
- Large maps are smoother: on desktop, panning and zooming maps with 5,000 or 10,000 topics no longer stutters (each frame used to take about 0.1 s, now it keeps up with the mouse), adding a topic with Tab in a large map is 20–35% faster, and a newly added empty topic is as tall as one with text.
- In split view, changes made in the map (edits, adding and removing nodes, dragging, undo) now show up in the Markdown editor next to it right away instead of after the roughly 2-second autosave. Only the changed lines are replaced, so the editor's cursor and scroll position stay put, and the editor's own undo only covers what was typed there. A reading view next to the map still refreshes after saving.

### Fixed
- In split view, typing or undoing in the Markdown editor right after an edit in the map could occasionally be overwritten by the map's autosave, so text you had just undone came back. The map now merges in the editor's not-yet-synced input before saving.
- After editing a note in the Markdown view next to the map (or in another program), pressing ⌘Z in the map also reverted those outside edits, and they were lost once saved. Undo and redo now only revert the map's own step and keep the outside edits; if the outside edit touched the same lines, the step is not undone and a notice explains why. Maps in code blocks work the same way.

## [1.0.0] - 2026-11-26

1.0.0 is the first stable release. Since 0.3.0 on 2026-10-14 there have been more than 160 releases in six weeks, and the plugin has passed 10,000 downloads in the community directory. 1.0 adds no big features. It does two things: the file format is written down in [File format](https://github.com/JackWeiGogoga/gogoga-mindmap/blob/main/docs/format.md), with the promise that existing syntax keeps its meaning throughout 1.x and old syntax is always read; and the details you reported along the way are tidied up. Thank you to everyone in the user group, on Bilibili and on GitHub who reported problems and made suggestions. Many of the features below came from you.

### 1.0 at a glance
- **A mind map is Markdown**: headings and lists are the nodes, and styling like colors and folding lives in `%%…%%` comments, so notes still read fine without the plugin. A map can be its own note, a `mindmap` code block inside any note, or embedded elsewhere with `![[Note]]`. Editing in the map changes only the lines you touched and leaves the rest of the file byte for byte; on desktop, diagnostics warn you and keep a copy if a note suddenly loses content.
- **Structures and themes**: logic chart, mind map, org chart, tree, five timelines and two fishbones, and branches and floating topics can each use their own structure; seven built-in themes, plus custom themes, a color palette and coloring by level.
- **Edit like XMind**: XMind's shortcuts, drag and drop, multi-select, boundaries, summaries and summary topics, callouts, relationships, floating topics, numbering, task progress and splitting into subtopics; the context menu can be rearranged, and items that can't be used say why.
- **What a node can hold**: inline formatting such as bold, colors and highlights; images, video, audio, math and links; tables (the same engine as gogoga Table, with calculated and encrypted columns); another mind map embedded in it. Notes are edited WYSIWYG and can be shown expanded on the canvas.
- **Learning**: recite mode hides the answers, and spaced review schedules them the Anki way (FSRS); PDF region clips and automatic PDF excerpts.
- **Works with Obsidian**: Markdown and mind map side by side in sync, an outline panel, jumping between the two, Canvas cards, file list icons, export to PNG / SVG / PDF, and opening and converting `.xmind` files.
- **Everywhere**: edit on desktop, phone and tablet, in English or Simplified Chinese.

### Changed
- Context menu items that can't be used now say why: hover to see the reason, or click for a notice (works on phones too). For example the central topic can't have a boundary, only children of a heading can become headings, and nothing can be inserted around a summary topic. "Convert level to headings" no longer shows on headings, "Convert level to lists" no longer shows on list items, and "Reset curve" only shows when the line has been bent. Tables in nodes get the same treatment.
- The "What's new" window now ends with a short note and a "Buy me a coffee" button (opens afdian), next to "Got it" to close it. It only appears in that window, never as a separate popup.

### Fixed
- Creating a note from a template (Templater, a home dashboard, a daily-notes plugin) could trigger a false diagnostics warning that the note lost over 30% of its content, because `<% … %>` was replaced with shorter dates and links. Template expansion no longer counts as a loss; if real text disappears at the same time it still warns.

## [0.99.0] - 2026-11-26

### Added
- The answer marker can be changed (Settings → "Editing and interaction" → "Answer marker", requested in the user group): use another emoji or symbol, or two or three ASCII symbols such as `::` (followed by a space in the node). Recite mode and review treat it as an answer, and nodes already marked with 🙈 keep working.
- The toolbar's review button is always there now (reported in the user group: adding a map to review was buried under right-click → More → Spaced review). Before the map is in review it's dimmed; click it to add the whole map, or just the selected branch. Right-clicking empty canvas also has "Spaced review" on the first level.
- New shortcuts: ⌘] (Ctrl+] on Windows) adds or removes a summary, like XMind; ⌘L toggles a task checkbox, like Obsidian's editor; Home selects the central topic and moves it to the middle. The right-click menu shows the keys for summary, task checkbox and boundary.
- The node right-click menu can be rearranged (Settings → "Editing and interaction" → "Right-click menu"): put each item on the first level, inside More, or hide it. Bring up what you use and tuck away what you don't, so the first level doesn't keep growing. Edit, Add child, Add sibling and Delete can move between the first level and More but can't be hidden. The order stays the same, nothing changes unless you change it, and you can restore the default any time.

### Fixed
- With the canvas zoomed in, double-clicking an expanded note card to edit it made the text suddenly much smaller (reported in the user group): the card grows with the zoom but the editor stayed at the normal note size. The editor now uses the same size as the card, tables included; when zoomed out it stays at the normal size so it's still easy to edit. The plain-text note editor also follows the "Note font size" setting now.
- Pressing Mod+Enter (Ctrl+Enter on Windows) while editing a note added an empty parent node in front of the selected node instead of closing the note (reported in the user group; since 0.87.0, when notes became WYSIWYG). It closes the note again; with the canvas focused, Mod+Enter still inserts a parent node.

## [0.98.0] - 2026-11-25

### Added
- Diagnostics (desktop only, Settings → "Diagnostics"): if a note suddenly becomes empty, loses a large part or looks garbled, copies from before and after plus recent read/write events are saved on this computer; if it doesn't look like your own edit, a notice offers to restore it as a new note. Day to day only events are kept in memory, never note content; everything stays in Obsidian's app data folder outside the vault, never uploaded and untouched by git or cloud sync. "Detailed diagnostics" and "Export diagnostics" help send a problem to the developer (reports of notes being garbled or emptied).
- What's new after updating: after the plugin updates, a notice in the bottom right says which version it is now; click "What's new" to see what changed. If you skipped a few versions it shows once, listing all of them. Turn it off in settings, or run "Show what's new" from the command palette any time.
- "Fit on one line" in the context menu: every selected node that wraps is widened to fit on one line, instead of double-clicking each width handle (reported on Bilibili). Select all (⌘A / Ctrl+A) and right-click to do the whole map. When some selected nodes have a set width, it sits with "Reset to automatic width" under a "Node width" submenu. One undo step reverts it.
- With several nodes selected, double-clicking one node's width handle fits all wrapped ones on one line; if they're all on one line already, it resets them all to automatic width.

### Fixed
- A viewed note near the bottom right of the canvas had its corner hidden under Obsidian's status bar, so it couldn't be resized or double-clicked to reset; it now stays clear of the status bar, and is shown a little shorter when there's no room.
- With several nodes selected, a single click on a width handle without dragging set every selected node to that node's width.

## [0.97.0] - 2026-11-24

### Added
- "Default size of the note window" setting on the Notes page: set the width and height that viewed notes open at, or leave empty for automatic sizing.
- Double-click the bottom-right corner of a viewed note to reset it to the default size (feedback from the user group).

### Changed
- Resizing a viewed note by dragging its corner now remembers the size for that note only, instead of changing it for every note (feedback from the user group). Other notes keep the default size.

### Fixed
- Node tables: with the Minimal theme and "Table style over theme" off, the next column no longer misaligns after merging cells down a column; the small fill handle no longer stays behind after clicking outside the table, and dragging table handles on mobile no longer opens the sidebar (fixed together with gogoga Table).

## [0.96.0] - 2026-11-24

### Added
- "Show the map title on the canvas" setting (off by default, reported on Bilibili): the file name shows at the top left of the canvas; click it to rename the file, Enter to save, Esc to cancel, instead of having to edit the central topic.
- "Floating toolbar and format bar position" setting (reported on Bilibili): the toolbar for a selected topic and the format bar for selected text can appear above the topic (default), below it, or fixed at the top of the canvas so they don't cover nearby topics.
- "Folder for new mind maps" setting (reported on Bilibili): Obsidian's new file location (default), the current file's folder, or a folder of your choice. Creating one from a folder's context menu still puts it in that folder.
- Node tables: on phones and tablets, press and hold a cell then drag to select a range (changed together with gogoga Table).

### Changed
- The "Drag to set the width" tooltip now appears only after the pointer rests on the handle, so it no longer covers nearby topics while you pass over or drag it (reported on Bilibili).

### Fixed
- Node tables: on Obsidian installed with an older installer (common on Windows), the column-resize hit area and crosshair highlight were misplaced (fixed together with gogoga Table).

## [0.95.0] - 2026-11-24

### Added
- A code block can set `mindmap-height: 300` to fix that block's height in pixels, regardless of the "Maximum height of embedded code blocks" setting (suggested in the user group).

### Changed
- In custom themes, each level's "Maximum width" now goes up to 4000 (was 1200); dragging a node's width and double-clicking the width handle to fit one line also allow up to 4000 (reported by zhiqiang).
- Encrypted columns in node tables: the password prompt is now titled "Enter master password", and if gogoga Table's keychain entry doesn't hold the master password, the prompt says it wasn't used (changed together with gogoga Table).

### Fixed
- Ticking a list task (`- [ ]`) in a multi-line cell of a node table wasn't saved and went back to unchecked on the next edit (fixed together with gogoga Table).
- A wide map in a code block is scaled down to fit the width, but the box height was worked out from the full size, leaving large empty bands above and below (reported in the user group). The height now follows the scaled-down map and is recalculated when the window gets wider or narrower.
- Pressing Shift+Enter at the start or end of colored text while editing a node showed a stray `</span>` in the editor (reported by zhiqiang). The line break now goes outside the color, without leaving an empty color tag behind.

## [0.94.0] - 2026-11-23

### Added
- "Border in the PDF++ highlight color" setting (off by default, suggested in the user group): topics with a PDF++ link get a border in that link's highlight color (color=…), taken from PDF++'s own color settings (names in any language work), with adjustable transparency. With several links the first recognized color wins; topics you colored yourself are left alone.
- "Color by level" setting (off by default, suggested in the user group): each level's topics get a faint tint of that level's color and the lines leading to them use it, with the text unchanged. Choose "Follow Obsidian heading colors" (central topic = H1, main topics = H2…, changing with your theme) or cycle through six custom colors. Topics you colored yourself keep their color; with this on, lines follow the levels. In the "Opening and display" settings page.
- Shortcut for adding or editing a note: ⌘⇧M (Ctrl+Shift+M on Windows), also available as the command "Add or edit note" so you can rebind it in Obsidian's hotkey settings (reported on Bilibili). The context menu and the note button in the node toolbar show it.
- While editing a node, pressing Up on the first line or Down on the last line moves straight to the previous or next node and keeps editing, with the cursor at the end; it goes where the arrow keys go when you're not editing. It also works when the whole text is selected (reported on Bilibili).
- "Fold every topic at this level" in the context menu under Fold and view: folds every topic at this topic's depth across the map and unfolds the levels above. Handy when the map is deeper than the toolbar's three levels (reported on Bilibili).
- If the plugin's styles.css didn't load (left out of a manual install, or not synced yet), a notice now says where to check or to reinstall.

### Fixed
- When the vault's default editing mode was Source mode, editing a note (WYSIWYG) also opened in Source mode, showing tables and headings as raw Markdown (reported in the user group). The note editor now always uses Live Preview, without changing the vault setting.
- Colored text turned back to the default color when made bold or italic in themes that give bold or italic their own color, so it looked as if colored text couldn't be bolded. It now keeps the text color (reported on Bilibili).
- When only part of a strikethrough was colored, the line over that part stayed in the default color. The line now follows the text color, also while editing (reported on Bilibili).

## [0.93.1] - 2026-11-22

### Fixed
- Tables in nodes: left alignment no longer gets overridden by themes or CSS snippets that center all table cells (same fix as gogoga Table).

## [0.93.0] - 2026-11-22

### Added
- Search lists every matching node (#50): the search bar shows the results below the box, with the match highlighted (and the matching bit of the note when the match is only in a note); click one to jump to it. On phones the list folds away after a tap so it doesn't cover the map, and the list button brings it back.
- The outline panel folds on its own (#49): folding in the outline no longer folds the map, so you can collapse the outline to one or two levels to find your way around while the map stays as it is. The new Show levels button in the outline header expands all or shows up to level 1, 2 or 3. To get the old behaviour back, turn on "Folding also folds the map" in that menu (or "Outline folding also folds the map" in settings).

## [0.92.0] - 2026-11-22

### Added
- Relationship lines can be straight or right-angled (#53): right-click a relationship (long-press on phones) → Line shape → Curved, Straight or Right-angled. The new Relationship line shape setting sets the default for lines you haven't changed, so if you mostly draw straight lines you only change it once.
- Custom themes get a Canvas background (#51): pick a background color for the canvas; dark mode gets a darker version automatically, and exported images use it too.
- New Node font setting (#48): follow the interface font (default), follow the text font, or name a font installed on the device.
- Node tables can merge cells on phones and tablets: long-press a cell, drag the dot at its bottom-right corner to select a block, then tap "Merge cells"; the toolbar above the keyboard also gets a Table menu button (synced from gogoga Table).

### Fixed
- On phones, the table toolbar above the keyboard didn't show while editing a node table (synced from gogoga Table).
- On phones, long-pressing a node-table cell with the keyboard up opened the menu behind the keyboard (synced from gogoga Table).

## [0.91.4] - 2026-11-21

### Fixed
- Node tables on iPhone and iPad: menus couldn't be tapped, the column-width handle sat at the table's left edge, and long-pressing an empty cell while editing didn't open the table menu (synced from gogoga Table).

## [0.91.3] - 2026-11-20

### Fixed
- Node tables: with "Show formatting while editing a cell" on, text in centered and right-aligned cells shifted left while editing (synced from gogoga Table).

## [0.91.2] - 2026-11-20

### Fixed
- Node tables and tables in notes: when a formatter put a blank line between a table and the comment below it, merged cells and colors were lost. The comment is now read across blank lines (synced from gogoga Table).

## [0.91.1] - 2026-11-20

### Changed
- The mind map / Markdown switch is a single button again, now in the same place in both views: just left of Obsidian's own reading-view and more-options buttons, which stay where they are (the 0.91.0 two-part toggle sat to the right of more-options). It shows the view it switches to. The mind map view also gets a reading-view button that opens the note in Markdown reading view, so the buttons line up in both views (reported in the user group).

### Fixed
- A custom theme's maximum node width (at most 1200) also limited node tables, so large tables were squeezed (reported in the user group). It now only sets where text wraps; node tables follow the "Maximum table width in nodes" setting.

## [0.91.0] - 2026-11-20

### Changed
- The mind map / Markdown switch at the top right is now one toggle that looks the same and sits in the same place (the far right of the view's buttons) in both views, with the current view highlighted (reported in the user group: the two different icons were easy to mix up).
- Node table size settings go higher: maximum width up to 4000, maximum height up to 3000 (were 1600 and 1200).

### Added
- "Show in mind map" in the Markdown editor's right-click menu and as a command: selects the node for the line at the cursor, in the mind map open beside it, or by switching this tab to the mind map.
- In Markdown, with the cursor in a table under a list item or heading, the right-click menu and a command can make it a node table (adds `%%table%%` to that item's line) or turn it back into a note table.

### Fixed
- After "Copy block link" on a table, the block ID that Obsidian writes below it (`^id` on its own line) showed under the node table in the mind map. It now stays with the table and isn't shown; the text in the file is unchanged.

## [0.90.1] - 2026-11-20

### Fixed
- On phones and tablets, relationship lines couldn't be deleted (reported on Xiaohongshu): Delete needs a keyboard and long-pressing the thin line did nothing. Tapping a line now selects it with a small toolbar above it (Edit label, Delete); long-pressing a line opens its menu; and the line is easier to hit with a finger.
- On Android with a hardware keyboard, Shift+Enter while editing a node finished the edit instead of starting a new line (reported in the user group). It now inserts a line break, as on desktop.
- A colored span or highlight that spans lines (`<span style="color:…">a<br>b</span>`) showed its HTML tags while editing; in node tables too (from gogoga Table 0.23.1).
- Node tables: on phones, tapping a row or column handle no longer brings up the keyboard over the menu, and long menus stay below the status bar (from gogoga Table 0.23.1).
- With some themes, clicking into a node table cell to edit it changed the text size (reported in the user group): the theme's editor font size applied to the cell editor. Editing now uses the same size, font and line height as viewing.

## [0.90.0] - 2026-11-20

### Added
- Node tables support gogoga Table's encrypted columns and cells: they show ••••••, and with gogoga Table 0.23.0 or later installed you can unlock them with its master password to view, copy and edit them (the editor shows the plain text, which is encrypted when you press Enter). Both plugins share the master password and lock together. Without gogoga Table, encrypted cells only show •••••• and can't be unlocked, and Encrypted isn't offered as a column type.

## [0.89.3] - 2026-11-20

### Added
- When a node's note has a table and gogoga Table is older than 0.22.1, editing the note shows a reminder to update gogoga Table (once per launch). The format bar in note tables needs both plugins updated; with only the mind map updated, highlighting in note tables still seemed broken (reported by a user running gogoga Table 0.19.2).

### Fixed
- Removing a checkbox written the old way (`⭐ [ ] 🌟Example`, which 0.88 and earlier put after the markers) left a space between the marker and the emoji after it (`⭐ 🌟Example`). Both spaces were inserted back when the checkbox was added; now the marker joins an emoji or symbol directly again (`⭐🌟Example`) and keeps one space before text (#46, reported by Leolo1).

## [0.89.2] - 2026-11-19

### Fixed
- With gogoga Table installed, selecting text in a table cell while editing a note didn't show the format bar unless that plugin's "Format bar when selecting text in a cell" setting was on (reported by a user: highlighting worked in the note's text but not in its tables). It now always shows there, like for the rest of the note (needs gogoga Table 0.22.1 or later).
- "Task checkbox" on a node that starts with markers (⭐, 🙈 and the like) put the `[ ]` after the markers (`⭐ [ ] task`), which Obsidian doesn't treat as a task (#46, reported by Leolo1). It now goes in front of all markers (`[ ] ⭐ task`), and the node shows the checkbox first. Adding a marker to a task keeps the checkbox in front too (before, it moved behind the new marker). Notes already written the old way (`⭐ [ ] task`) still work as before: their checkbox shows, checks and unchecks in place.

## [0.89.1] - 2026-11-19

### Fixed
- In tables inside nodes, clicking a + button to add a row or column while you were still typing in a cell lost what you had just typed. The cell is now saved first.

## [0.89.0] - 2026-11-19

### Changed
- The eraser button on the format bar now clears all formatting, like "Clear formatting" in Obsidian's right-click menu (#45, requested by caomei2015): bold, italic, strikethrough, underline, highlight, text color and highlighter color on the selected text all go at once. Before, it only removed colors, so text that mixed bold and italic had to be cleared one format at a time. If you select only part of a formatted run, just that part loses its formatting and the text on either side keeps it. Inline code and links are left alone. This applies to the format bar in node editing, notes, and tables in nodes, and to the command, now called "Clear formatting" (it was "Clear text and highlighter colors").

### Fixed
- Dragging the mouse to select text in a node that included the `**` around bold text made the text flicker, and the selection could end up short of where you let go (#45). The `**` hid as soon as the whole bold run was selected, which shifted the text left, so the selection moved back, the `**` showed again, and so on. While you hold the mouse button and drag, the markers now stay as they were, and they update once you let go.

## [0.88.3] - 2026-11-19

### Fixed
- Selecting text inside a table cell while editing a note didn't show the format bar (reported by a user, who thought long cell text was hiding it; it didn't show for short cells either). Obsidian edits each table cell in a small editor of its own, which the note editor's format bar didn't reach. It now shows for table cells in the note editor too, next to the selected text even when the cell is taller than the note. In regular notes nothing changes: the format bar in table cells still follows the "Format bar in notes" setting.
- Tables in notes used Obsidian's global table text size, which is larger than note text (15px in a 13px note), and some themes set a different table size for Reading view and the editor, so the text size changed when you double-clicked a note to edit it (reported by the same user). Table text in notes now follows the note's font size (at the same ratio Obsidian uses for tables in notes), and stays the same when viewing and editing whatever the theme sets.
- In tables inside mind map nodes, the format bar for a cell taller than the window could end up off screen. It now sits next to the selected text, within the visible part of the cell.

## [0.88.2] - 2026-11-19

### Fixed
- Switching a note in Reading view to the mind map, after scrolling down a while, selected the item at the very top edge of the screen (often barely visible) instead of the one in the middle; switching back could then make Reading view jump. It now picks the item in the middle of the screen.
- Switching back from the mind map to Reading view sometimes didn't scroll to the node you selected in the mind map (or scrolled and then jumped back), depending on how fast the note was laid out. It now waits for Reading view to restore your previous position before checking whether the node is visible.

## [0.88.1] - 2026-11-18

### Fixed
- Tables in notes with a lot of text didn't fit the note (reported by a user, after 0.87.0): the table was as wide as its longest line, so long text ran off to the side and dragging the note narrower or wider didn't change it. Tables in the note popover, expanded note cards and the note editor (when gogoga Table is installed) now fit the note's width like Obsidian's own tables, wrapping long text and following the note as you resize it. A table with too many columns to fit still scrolls sideways.
- Double-clicking a note to edit it (in the note popover or an expanded note card) moved the text and lost your place (reported by the same user): the editor used a larger font and wider margins than the note you were reading, and put the cursor at the end, so in a long note you had to find your spot again. Now the cursor lands on the word you double-clicked, that line stays where it was on screen, and the editor uses the same font size, line spacing and margins as the note (it leaves extra room on the left only when the note has a table, for the table's controls). This applies to the plain text box too.

## [0.88.0] - 2026-11-18

### Added
- "Open the user guide" command: puts the plugin's user guide, and the code block example it links to, in a "Mind Map examples" folder at the vault root and opens the guide as a mind map (the notes are in Chinese). If the vault already has a note by that name (say you copied the `examples/` folder), that note opens instead; nothing is overwritten or created twice. Before, these examples were only in the GitHub repository, out of sight for anyone installing from Community plugins.

## [0.87.2] - 2026-11-18

### Changed
- Styles no longer use the CSS `:has()` selector, which the Obsidian plugin review flags for performance. The few places that used it (strikethrough on completed tasks, underline on colored link text, hiding the format bar and keeping the breadcrumb visible in Zen mode, the number box next to sliders in the custom theme editor, Reading view tables) now get class names from the plugin instead, and the review's warnings about a system font name and column gaps are gone too. Nothing looks or works differently.

## [0.87.1] - 2026-11-18

### Fixed
- Pasting a copied node while editing another node's text added a leading `- ` (reported by Alien). Now only the text of the copied node goes in, without the list marker, mind map markers or child nodes; several copied nodes go in one per line. A single list line copied from elsewhere (`- text`) loses its marker too, and other text pastes as before. Pasting while not editing still adds the nodes as children with their structure.

## [0.87.0] - 2026-11-18

### Added
- Edit notes as they look (requested by a user): notes are now edited in Obsidian's own Live Preview editor, the same as writing in a note, so lists, headings, images, links, highlights and colors show as formatted while you type. With gogoga Table installed, tables in notes show their merges and colors and can be edited cell by cell. Changes save as you type; Esc, Mod+Enter or clicking outside closes the editor. Dialogs such as the rows-and-columns picker from inserting a gogoga table with the / menu, or the command palette, no longer close the note, and you can keep writing after them. Pasted or dropped images are still saved as attachments. The setting "Edit notes as they look (WYSIWYG)" is on by default; turn it off to get the plain text box back ("Preview notes while editing" applies only to the plain text box). If a future Obsidian version changes its internals and the editor can't be created, the plain text box is used automatically.
- Format text in notes (requested by a user who keeps large notes for annotation and memorization instead of splitting them into child nodes): selecting text while editing a note shows the format bar (always in notes, regardless of the format bar settings), so you can make it bold, color it, highlight it or underline it. Mod+B, Mod+I, Mod+U, Mod+Shift+H (highlight) and Mod+Shift+X (strikethrough) work too, and Mod+Z undoes. Only the selected text changes; a selection across lines is wrapped line by line, leaving list, quote and heading markers out, and nothing happens without a selection. These shortcuts used to format the node text while you were editing a note; they now format the note.
- Recite mode covers notes too: `==highlights==` in expanded note cards and in the note popover are hidden, click to reveal and click again to hide.

### Fixed
- Tables in notes didn't show merged cells (reported by a user). Tables in the note popover and in expanded note cards are now drawn with the same component as node tables, so they look like node tables and show merges, colors and widths. Tables indented inside lists are still rendered by Obsidian, since taking them out would break the list.
- On Windows and Linux, the Exit Zen mode button in the top-right corner overlapped the window's minimize, maximize and close buttons (reported by 德米安). It now moves left of them.

## [0.86.0] - 2026-11-18

### Changed
- **Copy node link with alias** under More in the right-click menu (and as a command) copies `[[note#^id|node text]]`, so the pasted link shows the text (reported by zhiqiang).
- The setting **Jump to the note if it's already open** now also covers links clicked in Markdown notes: Markdown to mind map and Markdown to Markdown, block and heading links alike, instead of opening another copy in the current tab (reported by zhiqiang).
- The flash on the line you jump to in Markdown uses the accent color with a bar on the left; it used the highlight color and was invisible on highlighted lines (reported by zhiqiang).
- Switching from Reading view to the mind map selects the node of the text you selected, or else the line you last clicked (if it's still on screen), and only then the line in the middle of the screen; it used to always take the middle line (reported by zhiqiang).
- Nodes selected from elsewhere (split sync, following a link, switching from Markdown) no longer pop up the node toolbar; it appears once you click or move with the keyboard in the map, so a map you only read in a split isn't covered by it (reported by zhiqiang).

## [0.85.0] - 2026-11-18

### Added
- Zen mode: only the mind map stays on screen. The toolbar, node toolbar, format bar and outline panel are hidden, and Obsidian's sidebars, tab bar and status bar are collapsed too, restored on exit (a setting limits it to the mind map's own toolbars). Keyboard and right-click menus work as usual; while focused on a branch the breadcrumb appears on hover. Turn it on from the **Toggle zen mode** command (bind a hotkey if you like), the quick settings panel or the right-click menu on the blank canvas; moving the mouse shows **Exit zen mode** at the top right, and Esc exits too (after deselecting and leaving focus). It applies to the current tab only, isn't remembered, and turns off when you switch tabs (#43).

## [0.84.0] - 2026-11-18

### Added
- When focused on a branch, **‹ ›** buttons after the breadcrumb go to the previous or next sibling branch, like flipping slides; PageUp / PageDown work too (#43).

### Changed
- Switching branches while already focused (breadcrumb, ‹ ›, PageUp / PageDown) keeps the zoom and puts the new topic where the old one was; entering focus from the whole map still fits the view (#43).
- The sibling list in the breadcrumb shows a color dot for colored topics, like the outline panel (#43).
- New icons for **Add child** and **Add sibling** in the node toolbar: boxes are topics and the dashed one is the topic being added, to the right for a child and below for a sibling (#44).

### Fixed
- With many sibling topics, the breadcrumb's sibling list squeezed its rows and hid the ones at the bottom; rows now keep their height and the list scrolls (#42, #43).

## [0.83.0] - 2026-11-17

### Added
- Spaced review, part two: review right in the mind map (like MarginNote's "recall first, then reveal"). The **Review N** toolbar button and **More ▸ Spaced review ▸ Review this branch** now review in the map instead of switching to the review tab: due questions are selected one by one, moved to the middle and outlined, covered the same way as recite mode. **Show answer** appears under the node and turns into **Again / Hard / Good / Easy** with the next interval above each. Keys match the review tab: Space shows the answer and then means Good, 1–4 answer, ⌘Z undoes and Esc exits. A bar at the top shows the new, learning and due cards left, and **Review in tab** continues in the review tab. Questions inside folded branches are unfolded just for the review and folded back afterwards, without changing the file; schedules are shared with the review tab. Clicking the covered part of the current question (a highlight, the hidden answer or the choice tag) also shows the answer.

### Changed
- Choice questions in maps or branches added to spaced review no longer show task progress ("2/4"): their `[x]` marks are answers, not to-dos.

### Fixed
- Clicking a global search result now selects the matching node in the mind map (it often didn't before, reported by zhiqiang); nodes inside folded branches are unfolded in view.

## [0.82.0] - 2026-11-17

### Added
- Spaced review (suggested by 踏雪 in the user group: review your maps the Anki way): questions written for recite mode become flashcards, scheduled with FSRS, the algorithm Anki uses, with Anki's review screen, buttons and shortcuts.
  - Right-click the central topic or a branch → **More ▸ Spaced review ▸ Add the whole map to review / Add only this branch to review**. A whole map can also be added with the command **Add this mind map to review**, or by right-clicking the note in the file list → **Add to spaced review** (maps already in review offer **Review this map** and **Remove from spaced review** there). Each kind of question becomes a card: `==highlights==` in a node are cloze cards, a node whose children are `[x]` / `[ ]` is a multiple-choice card, and a 🙈 node is a question-and-answer card with its parent as the front. Adding writes a deck id to the note's frontmatter (`mindmap-review`) and a `%%rv=…%%` to each question's node; a branch added on its own gets `%%review%%`. Reviewing never changes the note again: schedules are kept in the plugin folder under `review/`, one file per map.
  - The review tab (ribbon icon, command **Open review**, or the status bar) lists decks by folder with new (blue), learning (red) and due (green) counts; click a deck for its overview and **Study now**. While reviewing, the card is centered with where the question sits in the map in small text above, and the three numbers at the bottom are the new, learning and due cards left (hover for an explanation). Space shows the answer; then four buttons, **Again / Hard / Good / Easy**, show when the card comes back. 1–4 answer and Space means Good; ⌘Z undoes, E jumps to the question in the map, `-` buries the card until tomorrow, `@` suspends it (resume it from the node's right-click menu), and I shows card info. On phones the buttons fill the bottom and tapping the card shows the answer.
  - Maps in review get a **Review N** toolbar button, the status bar shows how many cards are due across the vault today, and nodes with cards due today get a small green dot. **More ▸ Spaced review ▸ Review this branch** on a branch's right-click menu studies just that branch.
  - New **Spaced review** settings page: new cards per day (20), maximum reviews per day (200), learning steps (1m 10m), relearning steps (10m), desired retention (0.9) and when the next day starts (4 am), with Anki's defaults, plus switches for the green dots, the question's location and a timer.
  - Removing a map from review only removes the frontmatter key and `%%review%%`; the `%%rv%%` markers and schedules stay, so adding it back picks up where you left off.

### Fixed
- With the Outliner plugin, blank lines the mind map inserts inside a list split the list, so Outliner's move up/down shortcuts couldn't cross them (reported in the chat group). The mind map leaves a blank line after blockquote notes (with **Write notes under list items as blockquotes** on), after notes wrapped in `> [!note]`, and before node tables; that line is now written as whitespace with the same indent as the note. Markdown still treats it as a blank line, so nothing looks different, and Outliner no longer splits the list there. Blank lines already in your files stay as they are until you edit that note in the mind map.

## [0.81.0] - 2026-11-17

### Added
- Tables in nodes (synced from gogoga Table): the column menu's **Column type** offers Status (single select), Multi-select tags, Date, Number and Progress bar. Date cells open a calendar and can be written as `2026-11-17`, `2026/11/17` or a daily note link; number columns apply thousands separators, percent, currency and decimals, including calculated results and the total row; progress columns draw `60%` or `3/5` as a bar; multi-select columns draw comma-separated values as colored tags. Cells stay plain text.

## [0.80.0] - 2026-11-17

### Added
- Mixed structures, continued: opening an `.xmind` file now uses the structure set in XMind for the whole map and for each branch (logic chart, org chart, tree, timeline, fishbone). Converting it to a note writes the map's structure into the frontmatter and each branch's as `%%layout=…%%`. XMind directions the mind map doesn't have (logic chart to the left, org chart upward, tree to the left) use the closest one; a horizontal timeline without a side becomes the alternating one. Structures it doesn't have, such as spreadsheet, follow the parent.
- Floating topics can have their own structure too (right-click → **More ▸ Branch structure**), also when the central topic is a timeline or fishbone.

## [0.79.0] - 2026-11-17

### Added
- Mixed structures (suggested in a Bilibili message): a branch can have its own structure, so one map can hold, say, a timeline, a fishbone and an org chart under different topics. Right-click a topic → **More ▸ Branch structure** and pick Logic chart, Org chart, Tree, a horizontal or vertical Timeline, or Fishbone; **Same as parent** turns it off. The branch is laid out as a block in its own structure, joined to its parent with the parent's kind of line; a fishbone branch always faces its head toward the parent, and a logic chart branch on the left half of a balanced map grows to the left. Arrow keys follow the branch's own structure inside it and the parent's outside it, the fold button sits where the branch's children grow, and topics can be dragged onto a fishbone branch's spine. Boxes and summaries can wrap such branches. Saved as `%%layout=…%%` on the topic (hidden in Obsidian's reading view); notes without it are unchanged. Main topics of a timeline or fishbone, the central topic, summary topics and floating topics can't have their own structure yet; a horizontal timeline isn't offered on the left half of a balanced map.

### Fixed
- In the right-click menu's **More**, once a submenu such as **Split into children** was open, moving to another item with a submenu (**Branch structure**, **Text color**) kept showing the old one, as if the menu were stuck. This came from how Obsidian handles a submenu inside a submenu; the mind map's own menus now switch normally.

## [0.78.4] - 2026-11-17

### Changed
- Tables in topics (synced from Table 0.17.5): while editing a cell, once the cursor is at the edge of the cell, the arrow key saves it and moves to the next cell; in the middle of the text it still moves the cursor. A column you've dragged can now be as narrow as 40px (it used to stay at least 80px).

## [0.78.3] - 2026-11-17

### Changed
- Tables in topics: the shared table code is synced with gogoga Table 0.17.4 (its fixes for page-wide tables and the Live Preview wrapper). Tables in topics look and work the same as before.

## [0.78.2] - 2026-11-16

### Fixed
- Tables in topics: middle-click autoscroll is no longer blocked (synced from Table).

## [0.78.1] - 2026-11-16

### Changed
- Tables in topics: when total-row columns mix kinds, the row is called "Summary" and each number gets a small label (Sum, Max, Count…) (synced from Table).

## [0.78.0] - 2026-11-16

### Added
- Rename the note with the central topic: when the central topic is the level-1 heading and matches the file name (as in a new "Untitled mind map"), renaming the central topic renames the note too, and undo renames it back. If the new name can't be a file name or is taken, the heading still changes and a notice explains why the note kept its name. Once they differ, they're left alone. On by default; can be turned off in settings.
- Embed another mind map in a topic (suggested on Xiaohongshu): `![[Another map]]` or `![[File.xmind]]` in a topic used to show just the name; it now shows a small read-only preview that follows the map as it changes. 320×200 by default; select the topic and drag the corner handle to resize it (saved as `![[Map|480x300]]`, double-click the handle to reset), or write `![[Map|400]]` to set just the width. Clicking the preview is the same as clicking the topic (select, drag); double-click it or click **Activate** to pan, zoom and fold inside it (only in the preview, the map itself doesn't change), click outside or press Esc to leave, **Fit** to see the whole map again, and **Open** to open that map. Maps embedded inside the preview stay as text; exported images show a card with the map's name instead of the preview.

### Fixed
- Creating a new mind map while another map was open (panned or zoomed) in the same tab reused that map's position and zoom, so the new map could land out of sight and look blank. A map with no remembered viewport now opens fitted to the view.

## [0.77.0] - 2026-11-16

### Added
- While focusing on a branch, the › in the breadcrumb is clickable (#42): it lists every topic at that level with the current one checked, and picking one focuses on it right away, so you can jump to a sibling, a parent or a parent's sibling without going back to the whole map first. With the toolbar at the top (breadcrumb at the bottom) the list opens upward.
- Tables in topics can have calculated columns: column menu → **Make calculated column…** and write a formula with column names (e.g. `{Price} * {Qty}`); every row is calculated (synced from Table).

### Fixed
- Tables in topics: the + above and to the left of a table couldn't be clicked (crossing the small gap to it made it stop taking clicks); now it can (synced from Table).
- With glass-style themes such as OnePage, floating surfaces (topic menus, the note popover, the floating toolbar) were see-through and topic text showed behind them. They now sit on a solid layer, blurred like Obsidian's own menus; opaque themes look the same as before.
- Tables in topics: the header row can be deleted — right-click a header cell → **Delete header row (the next row becomes the header)** (synced from Table).

## [0.76.0] - 2026-11-16

### Added
- Fishbone diagrams: two new structures, **Fishbone (head on the right)** and **Fishbone (head on the left)**, in the structure menu. The central topic is the head; main topics sit at the ends of slanted bones along the spine, alternating above and below with the first one nearest the head; second-level topics branch off a bone horizontally (with underline themes the text sits on the bone), and deeper levels hang below them, indented. Arrow keys move along the spine, dragging a main topic onto the spine between two bones reorders it, and folding, notes, callouts, boxes and summaries inside a branch, and export all work. The note itself doesn't change; `mindmap-structure: fishbone-right` is written to its properties like other structures.

## [0.75.1] - 2026-11-16

### Fixed
- A highlighter color inside a callout broke the callout: its quotes were turned into curly quotes when saved. It's now saved like text colors and comes back intact.
- Frontmatter options with a `# comment` after the value (`mindmap-structure: mindmap   # …`, as in the README) were ignored. The comment is now dropped, as in YAML.

## [0.75.0] - 2026-11-16

### Added
- Task progress: turn on "Task progress" under Settings → Open and display (off by default) and the topic right above a checklist (not a task itself, with tasks as children) shows how many tasks below it are done, as a percentage (20%), done / total (1/5) or both. Every task connected below counts, sub-tasks included; tasks under a plain topic in between count toward that topic instead. It updates as you tick boxes, stays visible when the branch is folded and is included in image export. "Task progress position" puts it after the text or on its own line below. It's only displayed, nothing is written to your file, and it's hidden in recite mode, where those topics are multiple-choice questions.

### Changed
- Shift-click selects a range: click a topic, then Shift-click a sibling, and everything between them is selected; Shift-click another sibling to change the range. Shift-clicking a topic that isn't a sibling still adds it. To pick siblings one by one, use ⌘ / Ctrl-click (Shift-click used to add one at a time).

### Fixed
- Switching the same tab between Markdown and mind map no longer jumps around or loses your place. Markdown comes back the way you left it: reading view stays reading view, with the same scroll position and cursor. The map selects the topic you were looking at (the cursor line in editing view, or the middle of the screen when the cursor is scrolled away or you're in reading view), and going back to Markdown goes to the selected topic (or the one in the middle of the map). If that spot is already on screen nothing moves, and the zoom is left alone, so switching back and forth keeps both sides still.

## [0.74.0] - 2026-11-15

### Added
- "Edit in a large window" for mind maps in code blocks (#41): a button next to the pencil on the embedded map's toolbar opens the map in a dialog that fills the Obsidian window, with the full toolbar and the mouse wheel panning right away. Changes are written back to the code block as you go and share its undo history; close the dialog (× or click outside) and you're back in the note. Esc only leaves the topic you're typing in, it doesn't close the dialog, and F2, ⌘B / ⌘I stay inside the map instead of renaming the file or formatting the note behind it. If you chose a custom toolbar for embedded maps, the button is in its list, off by default.
- Quick settings (the last toolbar button) now have "Show floating toolbar when a topic is selected", so you can turn that row of tools off when it covers things on a small screen; on phones and tablets they also have "Fold buttons on touch screens".
- Topics with a callout have a "Callout" submenu in their right-click menu: edit, remove and the callout's color. The color used to be reachable only by right-clicking the bubble itself.

### Fixed
- Embedded maps no longer drift out of their frame (#41): panning keeps at least half of the map inside, so scrolling can't leave you looking at empty space.
- Mind maps in code blocks stay centered: until you pan or zoom one yourself, it fits itself again whenever its frame changes size (the frame growing to fit the map, reading view finishing its layout, the pane getting wider or narrower), so it no longer sits off to one side with the toolbar over it. Switching between reading view and live preview fits it again instead of reusing a position from the other view; positions you set by panning or zooming are kept, and "Fit" goes back to fitting automatically.
- Rainbow theme: in horizontal timelines, tree maps and org charts, the line under a topic ran through the middle of its text (or along its top edge). It now sits under the text, like in logic charts.
- Split panes: the bottom toolbar only moves up to clear the status bar in the pane the status bar actually covers; the other panes keep it at the bottom edge.

## [0.73.0] - 2026-11-15

### Added
- "Insert ▸ Insert image or video" in the topic menu (#40): pick images, videos or audio with the system file picker; they're saved where Obsidian's attachment settings say and embedded after the topic's text, shown right in the topic. On phones you can't paste or drop files into a topic, so a long press now gets you there; phones also show this button on the floating topic toolbar by default (off on desktop, turn it on under Settings → Toolbars and colors). When the central topic is the file name, the file goes in as a child topic so the note isn't renamed.
- Videos and audio in topics play inline (#40): `![[clip.mp4]]` used to show as plain text. Like web players, they're covered so a click selects or drags the topic; double-click the player or click Activate to use its controls. Drag a video's corner to resize it (saved as `![[clip.mp4|width]]`) without restarting playback. Videos and audio dragged in from the file list are embedded instead of linked. Image export shows a video's current frame and an audio file's name.
- Tables in topics can be folded: "Fold table (header only)" in the table's corner menu leaves just the header and a "▸ Show N rows" bar (synced from Table). "Header rows" in that menu is now one row of 1 / 2 / 3 buttons.

### Fixed
- Tables in topics: after right-clicking a link or image in a cell, clicking another cell didn't close the menu (synced from Table 0.15.2).

## [0.72.1] - 2026-11-15

### Fixed
- iPhone: after long-pressing a topic to open its menu, tapping empty space no longer cleared the selection, and tapping other topics did nothing. The long press had already started dragging the topic, and lifting the finger landed on the menu, so the map kept thinking that finger was down and treated every later tap as a pinch. A long press that opens the menu no longer drags or pans, and touches the map never saw end are cleared when the next finger goes down.

## [0.72.0] - 2026-11-15

### Added
- Export as PDF (desktop): in the map's ⋯ menu and the command palette — the whole map on one page sized to it, with vector text.
- Tables in nodes are exported in full: PNG, SVG and PDF export and Copy as image no longer cut a large table to the part visible in its node (with the scrollbar and fade); the node grows and the map makes room, and the canvas goes back to normal afterwards. Tables in nodes with a set width still follow the node's width.
- Setting "Keep spaces at the start and end of topics" (off by default): Markdown drops them from list items and headings, so with this on they're saved as `&nbsp;` and show as ordinary spaces while you edit the topic.

### Changed
- Jumping to a topic (a [[note#heading]] link, "Jump to the note if it's already open", coming back from a PDF, switching from Markdown) no longer always puts the topic dead center: the topic and its expanded branch are shown together — centered as a whole when they fit, otherwise with the topic pinned to the side the branch grows away from (left for branches growing right, right for left, top for down), so its content fills the rest of the view.

### Fixed
- `&nbsp;` in topic text showed up literally; it now shows as a space, like in Obsidian.
- Exported images added 2px between table cells, so a table came out taller than its node with the last row sticking out, and the table's menu button and + buttons were exported too.

## [0.71.1] - 2026-11-14

### Fixed
- Mind maps embedded in a note with a code block (#38): typing in a new node stacked the text one character per line until you pressed Enter. The node's editor picked up the note editor's own styles and was squeezed to its narrowest; it no longer is.
- Tables in nodes (as in gogoga Table 0.15.0): the cursor couldn't be moved while editing a cell in a Canvas card.

## [0.71.0] - 2026-11-14

### Added
- Setting "Jump to the note if it's already open" (off by default): when a clicked link's note is already open in another tab or split, go there instead of opening it again; in a mind map the linked heading or block is selected. Handy with two maps side by side. ⌘-click (Ctrl-click) still opens a new tab.
- "Markdown and mind map side by side" now keeps the current side as it is and opens the other one opposite: if the window is already split (left/right or top/bottom), it opens in the pane next to it instead of adding a third; otherwise the new setting "Mind map side in side by side" puts the map on the right (default) or left.
- Command "Swap Markdown and mind map sides", also a button at the top right of the map while side by side: swaps the two, and the focus follows the view you were in.
- Callouts can be formatted: while editing a callout, text color, highlight (commands, hotkeys, floating format bar) and ⌘B / ⌘I / ⌘U apply to the selected text.
- Tables in nodes (as in gogoga Table 0.14.0): Space on a selected cell starts editing instead of clearing it; a + on the left adds a column.

### Fixed
- Several spaces in a row in a node showed as one after editing, so the text was a different length while editing and after. They now show as typed, in exported images too.

## [0.70.0] - 2026-11-14

### Added
- Setting "Focus the note after opening it in a split" (off by default): after a link opens in the right split, the focus moves to the note, so shortcuts like close tab act on it. Off, the focus stays on the mind map as before.
- Setting "Folder for new notes from the map": Obsidian's new file location (default), the mind map's folder, a folder named after the mind map next to it, or a folder of your choice. Applies to new linked notes from nodes and to clicking links to notes that don't exist yet, so a map's linked notes can stay together.

### Fixed
- Clicking a link in a node on the right side of the map and opening it in a split to the right narrowed the map and pushed that node out of sight. After the split opens, the node is now moved to the middle of the map if it isn't visible; if it still is, the view stays put.
- On phones (#37): the map's bottom toolbar was half covered by Obsidian's floating navigation bar. The toolbar now sits above it.

## [0.69.0] - 2026-11-14

### Added
- Tables in nodes: "Table text size" in the table menu and "Text size" in the cell menu, five steps; table and cell sizes multiply (same as gogoga Table).

### Fixed
- Jumping back to a mind map from an annotation in a PDF (PDF++): the "second click opens another tab" bug fixed in 0.68.0 still happened in many cases. It recognized the jump by checking that the most recent tab was the PDF, but PDF++ creates the new tab before opening the note, so by then the most recent tab is that empty new tab. The plugin now remembers whether you were last in a PDF, so the open mind map jumps to the node whether the PDF is in the main area, a sidebar or a separate window.

## [0.68.0] - 2026-11-14

### Added
- Setting **Mouse wheel over embedded maps** (#35): by default (**Click the map first**) the wheel scrolls the note over an embedded map until you click the map (a hint says so), then it pans the map until you click outside; Ctrl / ⌘ + wheel zooms at any time. **Always pan the map** is the old behavior.
- Embedded maps remember their zoom (#36): zoom an embed and it opens at that zoom next time (per note and map). You can also set it in the link, e.g. ![[map|80%]].
- Setting **Note text size**: font size of the note window and expanded note cards, 13px by default.
- Setting **Keep blank lines in topics** (off by default): when a topic has several lines (Shift+Enter), empty lines between them are kept on save instead of removed, which helps space out longer text; empty lines at the start and end are still removed. Also in the Quick settings panel.
- Tables in nodes: a toolbar above the keyboard while editing a cell on phones and tablets, and a drag handle on the selected column's edge to resize columns on touch screens (same as gogoga Table).

### Fixed
- A very long formula in a topic stuck out of the topic. Formulas now stop at the topic width and scroll sideways inside.
- With themes whose page background is translucent (phycat with a wallpaper, for example), the toolbar, menus, note window and format bar were see-through. They now use Obsidian's menu background, like Obsidian's own menus.
- Tables in nodes: empty lines in a cell (Shift+Enter) disappeared once you left the cell (same as gogoga Table).
- Jumping back from an annotation in a PDF to the mind map that quotes it (PDF++): clicking another annotation in the same PDF opened the map again in a new tab instead of jumping within the open one. Now the open map selects the matching topic and no extra tab opens.

## [0.67.0] - 2026-11-13

### Added
- More ways to split a topic: right-click → **More → Split into subtopics ▸** and choose at commas, enumeration commas and semicolons (the old behavior), at periods, question and exclamation marks, at semicolons, at numbering (1. / 1、 / (1) / ① / 一、 / （一） / I. / ii), counting up 1, 2, 3), or a split you add under **Custom splits** in settings (one per line, "name: characters").
- While editing a topic, select some text and use **Split** in the format bar to split just that text into subtopics.
- Setting **Keep the original text when splitting** (on by default, as before): turn it off and splitting a whole topic replaces it with the pieces at the same level (the first piece keeps its subtopics, note and color); with text before the numbering ("Fruit: 1. apples 2. pears") the topic keeps "Fruit:" and the items become subtopics; splitting selected text removes that text from the topic.
- Setting **Keep separators when splitting** (off by default, as before): turn it on to keep punctuation at the end of each piece and numbering at the start; off removes them, along with the punctuation or space right after a number ("一、苹果" → "苹果").
- **Quick settings** toolbar button: a small panel with everyday options — editing a node, the format bar on selection, hover width handles and the two split settings — that apply right away. It can be turned off in the main toolbar button list in settings.
- In the note window opened from a node's note icon, double-click the text to start editing, like expanded note cards, instead of clicking Edit; the window stays put and the cursor goes to the end. Double-clicking an image doesn't count (a click on it opens the full-size view), and recite mode doesn't enter editing.

## [0.66.0] - 2026-11-13

### Added
- With several nodes selected, drag the width handle on the primary selected node to give all of them the same width (image and video nodes excepted), undone in one step; right-click one of them and choose Reset to automatic width to reset them all. With one node selected, or when dragging an unselected node's handle with hover width handles on, only that node changes, as before.
- Tables in nodes: vertical alignment (top / middle / bottom) from the cell right-click and column menus, same as gogoga Table.
- Tables in nodes: the format bar while editing a cell now has the same text color and highlighter split buttons and palette as the mind map's format bar, sharing its last and recent colors.

### Fixed
- In the format bar, No highlighter didn't remove a plain ==highlight== (only colored ones), and picking a highlighter color on ==highlighted== text stacked two highlights. Both now replace it.
- Tables in nodes: themes that force a background on table headers and cells no longer hide the colors set on cells (same as gogoga Table).
- After restarting Obsidian, a mind map sometimes showed nodes piled on top of each other (it was laid out before the plugin's styles or fonts were ready, measured the nodes too small, and never laid out again). Node sizes are now checked after a map opens, when a background tab comes to the front and when fonts finish loading, and the map is laid out again if they're off.
- Tables in nodes: inline code in cells had no background in Live Preview (same as gogoga Table).

## [0.65.0] - 2026-11-13

### Fixed
- A blank line between a heading and its marker line (`%%…%%`) made the markers count as note text, so relation lines broke and colors, folding and the like stopped working. Plugins such as Linter add that blank line after headings. Markers are now recognized anyway, and the blank line is kept when writing back.
- Double-clicking a node to edit selects its text but didn't show the format bar until you selected again. With **Format bar when selecting text** on, it now appears right away. New nodes don't show it.
- Tables in nodes: double-click an image in a cell to enlarge it; right-click an image for Copy image, the native file menu and Delete image; right-click a link for the native link menu (same as gogoga Table).
- Tables in nodes: typing 【【 with a Chinese input method in a cell opens link suggestions too (same as gogoga Table).
- Tables in nodes: the horizontal scroll bar could sit under the add-row button (same fix as gogoga Table).

## [0.64.0] - 2026-11-12

### Added
- New setting **Show in expanded notes** (#31, Notes page): Everything (default) / List items only / Ordered lists only / Bullet lists only. With **Only headings as nodes** on, long explanations and list conclusions under a heading all end up in its note; with a list-only choice the note box under the node keeps just the list items (with their indented sub-items and continuation lines), and two separate ordered lists keep their own numbering. Nodes with nothing left show only the note icon, which opens the full note. Only the display changes: the popover, editing and your file always have the full note.

### Fixed
- With **Only headings as nodes** on, editing a heading note that contains a list — even just opening and closing the editor — rewrote the whole note as a `> [!note]` callout. Notes are now stored by the same rule used when writing the file: lists in heading notes are kept as they are.

## [0.63.1] - 2026-11-12

### Added
- Tables in nodes: screenshots and copied images paste straight into a cell, saved as attachments like images pasted into nodes, with `![[image]]` inserted; images in cells are at most 320 px wide so the table doesn't blow up.

### Fixed
- With Mind Map (lynchjames), an XMind viewer plugin or Markmind installed, the plugin could fail to load (#34): those plugins use the same names — the `mindmap` view, `.xmind` files or the `mindmap` code block — and when they load first Obsidian refuses a second registration, so the whole plugin failed. Now the mind map steps aside on a clash: its view registers under another name and works as usual, `.xmind` files stay with the other plugin (with a one-time notice), and the `mindmap` code block is left to it while `gogoga-mindmap` blocks keep working.
- Tables in nodes: `[[links]]` in cells did nothing when clicked. They now open like links in nodes, following the **Open note links in** setting, with Ctrl/Cmd-click for a new tab and hover preview.
- Tables in nodes copied to Word: in a dark theme, colors no longer come along dark — they are always taken from the light theme; **Copy as Markdown table** now pastes into Word as a table instead of plain text.

## [0.63.0] - 2026-11-12

### Added
- Tables in nodes: copy at least two rows and two columns and paste into a note, and the new table keeps its colors, widths, merges and status columns; pasting into Excel or Feishu works as before. The table menu (top-left corner) gains **Copy table** and **Copy as Markdown table** (plain GFM, without colors or other settings).

### Fixed
- Tables in nodes: clicking an item in the suggestion list while editing a cell (status options, `[[` links, `#` tags) now fills the cell. Before, the click ended editing and nothing was filled in.

## [0.62.0] - 2026-11-12

### Added
- **Color palette.** Text color and highlighter are now a button with a dropdown, the same in the floating toolbar (whole node) and the format bar (selected text, in mind maps and in notes): click the left part to reuse the last color in one click, click ▾ for the palette — your frequent colors, a grid of 60 colors, recent colors, an opacity slider and a custom color picker. The floating toolbar gains a highlighter button, and a ··· after the node colors opens the same palette to pick any node color.
- Three commands to turn toolbars on and off from anywhere, so you can bind hotkeys: **Toggle the floating toolbar (selected nodes)**, **Toggle the format bar (text selected while editing a node)** and **Toggle the format bar in notes**. Each flips the matching setting (remembered) and takes effect right away.
- Setting **Write notes under list items as blockquotes (> before each line)** (off by default, Notes page). In Obsidian, indented lines right below a list item count as part of that item's text, so styles such as a first-line indent line up badly; with this on, a list item's note is written with > before every line, making it a separate blockquote inside the item. The mind map strips one > when reading, so notes look the same in the map. Only notes you change are rewritten, and a blank line follows each rewritten note so Live Preview doesn't pull the next item into the quote.

### Changed
- Settings: node colors, frequent text colors and frequent highlighter colors are edited as swatches — click one to change it in the palette, × to remove, drag to reorder, + to add. "Edit as text" still shows the old text box.
- The format bar's flat row of color buttons is folded into the two dropdowns; the frequent colors are the first row of each palette.

### Fixed
- With **Hide format tags in notes** on, Markdown inside a text color or highlighter tag now shows as formatting in Live Preview: `**bold**`, `==highlight==`, italics and links inside `<span style="color:…">` or `<mark …>` used to show their raw `**` markers, because Obsidian draws inline HTML as-is there. The plugin now draws these spans the way mind map nodes do; put the cursor in one to see and edit its source. Bold text inside colored text keeps that color. With the setting off, nothing changes.
- With **Hide format tags in notes** on, pressing Enter in colored or highlighted text no longer breaks its tag across two lines (the new line used to show a stray `>` or `</span>`). At the end of the text the new line starts plain; in the middle, both lines keep the formatting as complete tags.
- Nodes can be pasted or dragged onto a summary: select a summary (click its text) and paste, or use **Paste** in the summary's right-click menu (long-press on phones), or drag a node onto the summary text. A plain summary becomes a summary topic and the nodes go under it. Before, pasting with a summary selected put the nodes under the central topic, and dropping on the summary text did nothing.

## [0.61.8] - 2026-11-12

### Fixed
- Tables in nodes: with the first column frozen in the **Zebra** style, every other row of the frozen column was see-through, so columns scrolled underneath showed through and the text overlapped. The frozen column is now opaque in every row, and a selected range that doesn't include the first column draws its box under the frozen column.

## [0.61.7] - 2026-11-11

### Fixed
- No error when another plugin probes Obsidian's note embed handler without a file (for example to check embed support); such calls are passed on unchanged (#32).

## [0.61.6] - 2026-11-11

### Fixed
- Tables in nodes: with **Freeze header column** on, scrolling the table sideways no longer slides the header row cells over the frozen first column; header cells in that column now stay put like the rows below.

## [0.61.5] - 2026-11-11

### Fixed
- With **Follow the active note** and split-view sync on, switching back and forth between a vault note and a Markdown file outside the vault (opened with Obsidian) could overwrite the vault note with the other file's content: content that arrived late from a slow read went into a map that had already switched files, or text just typed in Markdown was pushed to a map that had switched, and the next save wrote it into the wrong note. A map now reloads the current file when a read finishes after a switch, and pushes are checked against the file first (#30).
- Switching quickly with **Follow the active note** no longer leaves the map on the previous note, out of step with the note beside it (#30).
- Markdown files outside the vault: changes made in the mind map now show up in the Markdown view beside it, which used to stay on the old content (#30).
- Split-view sync: clicking a node right after changing the map (moving a node, for example) now waits for Markdown to get the new content before jumping, instead of jumping to that line in the old content (#30).

## [0.61.4] - 2026-11-11

### Added
- New **Fold buttons on touch screens** setting under Settings → Opening and display. On phones and tablets the fold button after a node with children is always shown by default, as before; choose **Only when selected or folded** to show it like on desktop, on the selected node and on folded branches only, for a cleaner look on big maps. Folding an open branch then takes two taps: select the node, then tap the button.

## [0.61.3] - 2026-11-11

### Added
- New **Clean up unused images when deleting nodes** setting under Settings → Editing and interaction (off by default): two seconds after you delete a node, or an image inside a node, in the mind map, image attachments that no other note or canvas in the vault still uses are moved to the trash (following Obsidian's "Deleted files" setting). Undo brings the files back; deleting and undoing right away, or cutting and pasting right away, leaves images alone. Only images are touched.

### Fixed
- A broken saved position or zoom (empty values, text, huge numbers) no longer opens the mind map zoomed all the way out with the nodes squeezed together, or scrolled out of sight: the broken record is dropped and the map opens at its default position.
- If a file's saved view state (position, zoom, lock, note expansion and sizes, hidden callouts) stops the mind map from opening, that state is reset and the map opens again, with a notice; the note itself is unchanged. Before, a complex map could close right after opening, and only a copy of the file would open.
- Note cards can no longer be resized beyond 1600 × 1200; oversized sizes saved earlier are trimmed when the map opens. Before, resizing while zoomed far out could save sizes of tens of thousands of pixels, and the whole map then opened zoomed all the way out.

## [0.61.2] - 2026-11-10

### Fixed
- Double-clicking a node to edit it, split-view sync scrolling the Markdown (live preview and reading view), and jumping to a node's line in Markdown now only scroll the note and the map themselves, never Obsidian's outer containers. With card layouts such as the Border theme's, the outer container used to shift up and clip the top tab bar (#29).

## [0.61.1] - 2026-11-10

### Fixed
- Pasting a single web address onto a selected node now also fetches the page title when **Fetch page titles when pasting links** is on: the new child node first shows the address, then turns into `[title](address)`. Before, the title was only fetched when pasting while editing a node's text.
- Jumping back from PDF++ (clicking a highlight that a mind map note links to) now selects the node on that line in the mind map, unfolding its branch if needed, and centers it. Before, the map opened but didn't move to the node; this works for anything that opens a note at a line.

## [0.61.0] - 2026-11-10

### Added
- New **Toolbar of embedded maps** page under Settings → Toolbars and colors, for mind maps embedded in notes and canvas cards (`mindmap` code blocks and `![[note]]` embeds): **Full** (default, the same as an opened mind map), **Custom** or **Auto-hide**. Custom lists every button to turn on or off and reorder, like the main toolbar page; by default it keeps only the open / edit button (“Open this mind map” for embedded notes, “Edit / Done” for code blocks), for a clean embed. If every button is off, the toolbar isn't shown at all. Opened mind maps are not affected.

### Changed
- The **Hide the toolbar of embedded maps** switch under Markdown and embeds is now the **Auto-hide** option on the page above; if you had it on, it's switched over automatically.

## [0.60.1] - 2026-11-10

### Fixed
- Dragging toolbar buttons in settings now sets styles the way Obsidian's plugin review rules require (no direct `style` assignment).

## [0.60.0] - 2026-11-10

### Added
- New **Floating toolbar buttons** and **Main toolbar buttons** pages under Settings → Toolbars and colors: turn each button on or off and reorder them by dragging the handle or with the arrows (colors count as one item on the floating toolbar; the main toolbar's dividers can be moved or hidden too). Changes apply to open mind maps right away, and **Restore defaults** puts everything back. The floating toolbar also has five optional buttons, off by default: Add relationship, Insert table, Collapse / expand, Move up and Move down. The default toolbars look the same as before.
- New **Open note links in** setting under Settings → Editing: Current tab (default, as before), New tab or Right split. With Right split the mind map stays on the left and keeps focus, and the next link opens in the same split instead of adding more. ⌘⌥-click (Ctrl+Alt-click) on a link now always opens it in the right split; ⌘-click still opens a new tab.
- New **Text color** button on the floating toolbar (also under **More** in the context menu): gives the selected nodes' whole text one color, replacing any partial text colors, or removes it with **Default**. It uses the text colors from settings, and can be hidden under **Floating toolbar buttons**.
- While editing a node, select some text and press ⌘K (or the link button on the format bar) to link just that text to a note; the rest stays as is. With nothing selected it still links the whole node.

### Fixed
- Relationship line labels: while editing, the text no longer runs down one character per line; it's laid out horizontally and wraps past a set width. Long labels now show in full on several lines, centered both while editing and when shown, instead of being cut off with an ellipsis.
- **Link to note** no longer strips colors, bold and other formatting from the node. The formatting stays; colored parts are written as Markdown links, so they show as links in their own color (underlined) in the mind map and reading view, and keep their color in Live Preview. **Unlink** restores the original text.
- Colored text with a line break (Shift+Enter) no longer shows as `<span style=…>` source in the node, with the color value turned into a tag; a line break inside colored text now stores each line as its own complete colored text.
- Copying part of a colored text while editing a node no longer pastes as a half `<span …>` tag; the copied text is a complete piece of colored text.
- Tables in nodes: after a node's width was dragged, the table kept a faded right edge and scrolled sideways a little even when the node was wider than the table. It now shows in full when it fits and only scrolls when the node is narrower.
- Resizing a PDF++ crop image in a node no longer leaves the node frame stuck at 300 px wide with the image sticking out; the frame grows with the image.
- The mouse wheel sometimes seemed to stop working until you clicked a few times: if the mouse release was missed (for example after switching windows while holding the button), the canvas still thought it was being dragged and snapped back after every wheel scroll. A move with no button pressed now counts as a release.
- With the pointer on a scrollable table node that is already scrolled to the end, the wheel no longer does nothing: a new scroll gesture pans the canvas instead. Reaching the end in the middle of a gesture still stops there, so the map isn't flung away.
- Tables in nodes: copying part of a colored text while editing a cell no longer pastes as a half `<span …>` tag, and Shift+Enter inside colored text keeps each line complete.

## [0.59.1] - 2026-11-10

### Changed
- Tables in nodes: editing a cell now uses the same editor as node text — colors, highlights, bold and underline show while editing, with their tags hidden and kept paired.
- Tables in nodes: drag handles appear only on the first column (row handle) and header row (column handle), like native tables, and hide while scrolling.

### Fixed
- **Node colors in notes** also works in reading view when Obsidian passes an empty note text to plugins (the text is read from the open note instead).

## [0.59.0] - 2026-11-09

### Added
- Tables in nodes get the format bar too: with **Format bar when selecting text** on, selecting text while editing a cell shows the same bar with your text and highlighter colors; Mod+U underlines.

### Changed
- Tables in nodes: after selecting several cells, the right-click menu offers **Delete 2 rows** / **Delete 3 columns** and so on instead of greying out Delete row and Delete column.

### Fixed
- Tables in nodes: with crosshair highlight, the row highlight grows with a cell whose text wraps while editing.

## [0.58.0] - 2026-11-09

### Added
- **Node colors in notes** setting (off by default): when a mind map note is opened as Markdown, the text of colored headings and list items gets a light background in the node's color, in both Live Preview and reading view (so PDF export too). Named colors match the mind map's palette, including dark mode; custom `#hex` colors are shown semi-transparent. Child items aren't colored with their parent, the file isn't changed, and colors are still edited in the mind map. Find it in Settings → Markdown and embeds.

### Fixed
- **Node markers in notes** (dot / hide) now also works in a mind map note that was just created or just got `mindmap: true`, instead of waiting for Obsidian to finish indexing it.

## [0.57.0] - 2026-11-09

### Added
- **Format bar when selecting text in notes** setting (off by default, desktop only): in the Live Preview of any Markdown note, selecting text shows the same bar as in the mind map — bold, italic, strikethrough, underline, highlight, text colors, highlighter colors and clear. It writes the same formatting as the mind map, so what you mark in a note shows in the mind map and the other way round. A selection over several lines is formatted line by line, leaving list bullets, heading marks, task boxes, `%%…%%` node markers and block IDs alone. It doesn't appear in source mode, code blocks, math or frontmatter. Find it in Settings → Markdown and embeds.

## [0.56.0] - 2026-11-09

### Changed
- Typing "1. " or "1、" at the start of a node now numbers its sibling group by default, and the typed number is removed. Before, the number stayed as text and was saved as `- 1. text`, which Markdown reads as a list inside a bullet, so many themes showed every item as "1.". Existing settings are reset to the new default once; you can turn **Start numbering by typing 1.** off again in Settings → Editing and interaction.
- **Number siblings** moved from **More** to the first level of the node's right-click menu.
- Turning numbering on for a group where every node already starts with a typed number ("1. ", "2) ", "3、") removes those numbers, so notes numbered by hand can be fixed in one step instead of showing "1. 1. text". If the group is already numbered and shows "1. 1. text", clicking **Number siblings** removes the typed numbers and keeps the numbering.

### Fixed
- In Markdown notes with tables, clicking or selecting a paragraph just above a heading no longer selects the heading instead: the table's margins are now counted in the line positions.

## [0.55.0] - 2026-11-09

### Added
- Underline: press ⌘U (Ctrl+U) while editing a node or with nodes selected, click U in the format bar, or use the command "Underline the selected text". Saved as `<u>text</u>`, which nodes now display as underlined text.
- **Hide format tags in notes** setting (off by default): in a Markdown note's Live Preview, clicking into colored, highlighted or underlined text no longer reveals the whole `<span style=…>`, `<mark style=…>` or `<u>` tag; the formatting keeps showing, as in the node editor, and deleting or typing next to it keeps the tags paired. Source mode, code blocks, math and frontmatter are left alone.
- **Node markers in notes** setting: in mind map notes opened as Markdown, the `%%…%%` marker at the end of a line (colors, folding, relationships…) can show as is (default), shrink to a small gray dot (hover to see it, click to edit it) or be hidden completely in Live Preview; a heading's marker line takes no space and its dot goes at the end of the heading. While hidden, typing, Enter, Backspace and joining lines keep the marker in place, deleting a whole line deletes its marker, and moving a heading line takes its marker line along, so nothing is lost; ordinary comments are left alone.

## [0.54.0] - 2026-11-08

### Added
- When the central topic is the note's only top-level heading, you can now add a sibling to it from the right-click menu or the toolbar's **Add sibling** button: a second top-level heading is added, the note's file name becomes the central topic, and both headings become its branches (#27). Pressing Enter on the central topic still adds a child.
- Relationship lines get two control handles (#28): select a line and a handle appears near each end, linked to it by a thin guide; drag them to shape the start and end of the curve separately. The label stays in the middle, so it no longer covers the handle, and each handle moves with its node. Lines you haven't touched keep their current shape and file text; once a handle is dragged the line is stored as `c1=… c2=…` instead of `c=…`. Older versions of the plugin don't understand that and show the marker as text on the node.

### Fixed
- In a code-block mind map without a single top-level heading (only a list, or several top-level headings), a name given to the central topic wasn't saved and turned back into "Central topic" after editing another node (#26). Naming it now adds a top-level heading at the top of the block to hold it, moving the existing headings one level down; if the headings are already six levels deep, a notice says it can't be saved.
- When the central topic is the note's file name (the note has several top-level headings or none), renaming it was silently undone (#27). Renaming it now renames the note, and links to it update as usual; names with characters a file name can't contain, or that clash with an existing file, show a notice instead. Renaming the note elsewhere also updates the central topic right away.
- After dragging a relationship's label, ⌘Z and Delete didn't act on the map until you clicked it: clicking or dragging a line, its label or its handles now gives the map keyboard focus.

## [0.53.1] - 2026-11-08

### Changed
- Big tables in nodes render faster (plain-text and number cells skip Markdown rendering, and selection only updates the cells that changed), same as the gogoga Table plugin.

## [0.53.0] - 2026-11-08

### Added
- Tables in nodes can also have multi-row headers (top-left menu → **Header rows**) and a frozen header column (shown once **First column as header** is on), matching the gogoga Table plugin.

### Changed
- Tables in nodes that scroll sideways now fade out on the cut-off side (same as the gogoga Table plugin).

## [0.52.0] - 2026-11-07

### Added
- Hold the right mouse button and drag to move the map (from a Bilibili comment): now also in the default Pan mode, and even when you press on a node, so dense maps don't need empty space to grab; a right-click without dragging still opens the menu.

### Changed
- On vertical timelines, a main topic's expanded note is now centered right below it, so the axis runs through the middle of the note instead of being cut off off-center.
- The arrow at the end of a timeline now reaches past the farthest part of the map, so the axis no longer stops short when an earlier branch reaches farther than the last main topic.

## [0.51.0] - 2026-11-07

### Added
- Five timeline structures (#24), in the toolbar's structure menu: horizontal timeline (one side / alternating up and down) and vertical timeline (rightward / leftward / alternating). Main topics are strung in order along an arrowed axis with their content hanging beside it: as an indented list on horizontal timelines and as a logic chart on vertical ones. When alternating, neighboring branches go on opposite sides and tuck in, so more fits on screen. Arrow keys move along the axis and into a branch toward the side it grows; drag main topics to reorder them along the axis. The structure is stored only in the frontmatter's `mindmap-structure`; the note's body is unchanged.

### Fixed
- With **Fold Markdown along with the map** on and the Markdown beside the map, expanding or collapsing a branch in the map made the Markdown jump dozens of lines away, losing the spot you had just located (most visible in long notes with many folded sections above). The Markdown now stays where it was.

## [0.50.0] - 2026-11-07

### Added
- A **Markdown and mind map side by side** button at the top right of the map (next to the document icon): one click opens this note's Markdown on the left with the map on the right, no need to look in the right-click menu or command palette. It hides while the two are already side by side.

## [0.49.0] - 2026-11-07

### Added
- A sync toggle on the toolbar: when the same note is also open as Markdown, the toolbar shows a split-view button that turns syncing with the Markdown on or off in one click (struck through when off), without going to settings. It is the same switch as the "Sync with Markdown side by side" setting.

### Changed
- Smoother with big notes: when you type in the Markdown beside the map, undo, or the file changes elsewhere, the map redraws only the nodes that changed instead of rebuilding every node. For a 3000-line note with over a thousand nodes, each sync drops from about 80 ms to about 25 ms.

### Fixed
- After moving a node in the map, its old spot in the Markdown could be left with a long run of blank lines (most visible when the note already had several blank lines in a row; the longer the moved content, the more blank lines). The old spot is now left clean, and the seam never has more blank lines in a row than the note already did.
- In a split or narrow pane, toolbar buttons that didn't fit at the bottom (or top) were cut off and couldn't be clicked. The toolbar now wraps onto a second row when needed, so every button stays visible.

## [0.48.0] - 2026-11-07

### Added
- **Default image size** and **Maximum image width** settings (Opening and display page): how wide images without a set width appear (was fixed at 240), and how far you can drag an image's corner (was fixed at 800, now up to 2000). Images whose width in the note is larger show at the maximum; the note isn't changed.

## [0.47.0] - 2026-11-07

### Added
- Right-click → **Insert ▸ Child node with a table** creates a child that holds just a table, without typing a title first; the cursor lands in the first cell, and a node without a title shows only the table.
- **Delete table** in the menu of a node table's top-left button: removes the table and keeps the node.
- Numbered siblings: right-click a node → **More ▸ Number siblings (1. 2. 3.)** to show 1. 2. 3. in front of that group; numbers update when you add, delete or reorder. The numbers aren't written into the text: list items are stored as a Markdown ordered list, so Obsidian shows them numbered too, and headings get a `%%num%%` after their parent heading. Ordered lists already in your notes show their numbers in the map as well. There's also a command, **Number the selected nodes and their siblings (on / off)**, to bind a hotkey to; the outline panel shows the numbers too.
- **Start numbering by typing 1.** setting (Editing and interaction page, off by default): typing "1. " or "1、" at the start of a node numbers its group, and the typed number is removed.
- A strikethrough button (S) in the formatting toolbar while editing a node: select text and click to add `~~`, click again to remove it.
- **Strike through completed tasks** setting (Editing and interaction page, off by default): nodes whose task box is checked show struck-through, dimmed text; not in recite mode.
- **Name new nodes Topic 1, Topic 2…** setting (Editing and interaction page, off by default): a new node starts as "Topic 1", "Topic 2"… selected, so typing replaces it; pressing Enter or Esc without typing keeps it, so you can add several nodes in a row.

### Changed
- A node table under a list item is now written after a blank line, so Obsidian's Reading view shows it as a table even without the table plugin. Tables written earlier get the blank line the next time the map is saved.
- Node tables have the same margin on every side, so the table sits centered in the node.

## [0.46.0] - 2026-11-07

### Added
- Tables inside nodes: right-click a node → **Insert ▸ Insert table** to put a table in the node box, under its title, and edit cells right there with the same editor as the gogoga Table plugin: Enter / Tab to move, drag column widths, cell colors, merged cells, row and column handles, copy and paste with Excel or Feishu, ⌘Z to undo. No need to install the table plugin. The table is stored in the node's note as a plain Markdown table, with `%%table%%` added after the node; for a node whose note already has a table, right-click → **Insert ▸ Show table in node** moves it into the node, and **More ▸ Move table back to note** puts it back. Nodes without the marker and existing notes don't change. Big tables don't blow up the node: columns you haven't resized are at most 240 wide and wrap their text, and a table larger than the maximum width or height in settings (640 and 480 by default, on the Notes page) scrolls inside the node with its header kept at the top; scrolling anywhere on such a node scrolls only the table, and the node stays put even at the end. One swipe (trackpad momentum included) goes to one thing: panning that starts on the canvas isn't caught by a table it passes over, and an expanded note that hits its end no longer flings the canvas.

### Changed
- With **Resize width from the right edge on hover** on, the selected node behaves the same way: its right-edge bar stays hidden until you point at the edge.
- Adding a boundary after selecting a whole branch adds just one around the outermost node instead of one around every child.

## [0.45.0] - 2026-11-06

### Added
- **Resize width from the right edge on hover** setting (on the Editing and interaction page, off by default): hovering over any node shows the width handle on its right edge, so you can drag or double-click it without selecting the node first; the current selection stays as it is.
- Double-clicking the width handle of an automatic-width node whose text wraps now stretches it to one line (up to 1200); a node with a set width still goes back to automatic width.
- **Keep format marks hidden while editing** setting (on the Editing and interaction page, off by default): while editing a node, `**` and `==` stay hidden even when the cursor is next to bold or highlighted text, so the line width doesn't jump.
- Right-clicking a relationship line (or its label) now offers **Go to start** and **Go to end**, which select that node and glide it to the middle of the canvas.

### Changed
- The width handle covers the node's whole right edge, so you can grab it anywhere from top to bottom instead of aiming for the small bar in the middle.

### Fixed
- While editing, bold or highlighted text right next to CJK punctuation (such as `**换行）**：`) was a few pixels wider than when displayed, so a node near its width limit wrapped an extra line as soon as you started editing. Editing and display now have the same width.
- Pressing Backspace right after colored text deleted the whole hidden `</span>`, leaving an unclosed color tag; deleting a selection that ran from inside colored text to outside it did the same. Now only the visible characters are deleted, and the tags go once the text inside is gone.

## [0.44.0] - 2026-11-05

### Added
- Summary topics: a summary can now have its own subtopics, like XMind's summary topic. Click the summary text and press Tab, or right-click the summary → **Add subtopic**: the summary text becomes a node with a subtopic under it, and from then on it edits, takes children, folds and accepts dropped nodes like any node. When it's taller than the nodes it covers, the siblings above and below make room instead of overlapping; all four structures are supported, and on the left side of a mind map it grows leftward. In Markdown it's the item right after the last node it covers, `- Notes %%summary-topic=2%%`, with its subtopics under it as usual; the outline panel lists it in that spot too. A summary topic follows the range it covers and can't be dragged or moved on its own; deleting the first covered node hands the summary to the next one, and deleting them all leaves it behind as an ordinary node with its subtree. Plain one-line summaries are stored exactly as before, and existing notes don't change at all.
- Opening or converting .xmind files now brings over topics hanging off a summary (as summary topics) instead of counting them as left out.

## [0.43.0] - 2026-11-05

### Added
- **Center the selected node** setting (on the Editing and interaction page, off by default): clicking a node, moving with the arrow keys, or adding a node with Tab / Enter glides the selection to the middle of the canvas in about 0.2 s. After a click it waits out the double-click interval, so double-click to edit still works; Shift/⌘ multi-select, box-select and dragging leave the view alone, and panning or zooming mid-glide stops it where you put it.

## [0.42.0] - 2026-11-05

### Added
- Select text while editing a node and paste a web address to get a `[text](address)` link, as in the Obsidian editor. Local file and folder paths (`/Users/…`, `C:\…`) work the same way and become `file://` links that open in the default app. With nothing selected, pasting works as before. Turn on **Fetch page titles for pasted links** (off by default) to have a pasted address with nothing selected become `[page title](address)`. Renaming in the outline panel works the same way.
- PDF auto-excerpt: run **Toggle PDF auto-excerpt into this mind map** in a map, and every link PDF++ copies (selected text, a rectangle, an annotation) is added under the selected node straight away, with no ⌘V. The selection stays on that node, so excerpts in a row land under it; click another node to send the next ones there. Turn on Auto-copy in PDF++ to add a selection as soon as you make it. While it's on, a highlighted button in the view header stops it. Needs PDF++.

## [0.41.0] - 2026-11-05

### Added
- Obsidian 1.15's colored highlights, `==🔴text==`, now show in nodes in the theme's highlight colors instead of plain yellow with the emoji visible; while editing, the emoji is hidden like `==`. Add 🔴🟠🟡🟢🔵🟣 to "Highlighter colors" to write them from the format bar and the "Highlighter color" commands; "Clear text and highlighter colors" turns them back into plain highlights.

### Improved
- Recite mode keeps a highlight's own color when covering it (yellow for plain highlights, their own color for highlighter and colored highlights) instead of turning every blank gray, so blanks stand out and you can still tell them apart.

## [0.40.0] - 2026-11-05

### Added
- The node context menu now has "Expand all sub-branches" and "Collapse all sub-branches" as a pair on the first level, and the submenu, renamed **Fold & view ▸**, adds "Expand one level" and "Collapse one level" and now also holds "Focus on this branch" and "Zoom to this branch", so the first level doesn't get longer. Keys: ⇧0 collapses the whole branch (the pair of 0), = / - expand or collapse one level; all of them are commands too.
- "Node colors" setting: choose which colors the floating toolbar and the callout color menu offer. Remove the ones you don't use or add hex values like `#ff8800`; built-in names follow the theme and dark mode, hex values stay the same everywhere.

### Improved
- Settings now use sub-pages: the first page lists Opening and display, Editing and interaction, Toolbars and colors, Notes, Markdown and embeds, New maps and Custom themes, each with a one-line summary and, for some, the current value (such as how many node colors), and the settings themselves are one click in. On Obsidian 1.13 and later, the plugin's settings show up in the "Search settings" box of the settings window, including common synonyms (searching "palette" finds "Node colors"); older versions show the same page without search.

### Fixed
- After the plugin was updated (or reloaded, or re-enabled), mind map notes you had open as Markdown were switched back to the map view. Open tabs are now only converted when Obsidian starts, so updating the plugin leaves them as they are.
- When a note was changed elsewhere (a sync service, another device, another plugin or editor) within the couple of seconds before the map auto-saved, one side's changes could be lost: a node being edited overwrote the outside change, and edits to the same line got spliced together. Changes are now merged line by line, so edits to different places are both kept; when both sides changed the same place, the map's version is kept and a notice says so.
- In code blocks and embedded maps, the toolbar (at the bottom and always shown by default) covered the nodes nearest that edge, so they couldn't be clicked. Fit to view now leaves room for the toolbar and the preview grows to match; when the toolbar is set to auto-hide no room is reserved. Fit to view in the main view also keeps clear of the toolbar.

## [0.39.0] - 2026-11-04

### Added
- "Floating toolbar on selected nodes" setting (on by default): turn it off if the small toolbar above the selected node gets in the way of clicking nearby nodes; everything on it is also in the node's context menu. ([#22](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/22))

### Improved
- Toolbar button tooltips show up right away instead of after a second or two. ([#22](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/22))

### Fixed
- With side-by-side sync on and the cursor in Markdown, the first click on a map node didn't jump, and clicking the node the cursor was already on never jumped until you clicked another node. Clicking any node now jumps straight there. ([#22](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/22))

## [0.38.0] - 2026-11-04

### Improved
- Editing a node's text now shows formatting as it will look, like Obsidian's Live Preview: bold, italic, highlights, strikethrough, inline code, text colors and highlighter colors render in place with their markers hidden; Markdown markers like `**` and `==` show when the cursor is on them, while color tags always stay hidden so clicking into or selecting colored text doesn't reflow the node. The editor is now CodeMirror, the same one Obsidian uses, so input methods, undo and cursor movement behave as in Obsidian's editor; callouts, summaries, relationship labels, boundary titles and renaming in the outline panel use the same editor.

### Fixed
- In notes whose headings sit on consecutive lines (no blank line between them), every node added from the map got a blank line in front of it in Markdown. New headings now follow the note's own style: if most headings sit right after the previous node, new ones do too; a blank line is still kept after the central topic and after notes and paragraphs. Maps created by the plugin, which put a blank line between headings, are unaffected.
- Adding a node to a note that doesn't end with a newline no longer adds one at the end.
- Notes that use \r\n line endings throughout no longer get switched to \n by some write-backs.

## [0.37.0] - 2026-11-04

### Added
- "Fold Markdown along with the map" setting (off by default): branches collapsed in the map are folded in the Markdown editor and reading view of the same note too, and unfolded when you expand them in the map; folds you make yourself in Markdown are left alone.
- "Expand collapsed nodes when syncing" setting (off by default): with side-by-side sync, moving the Markdown cursor into a branch collapsed in the map expands the map down to that node instead of selecting the collapsed ancestor.
- `<mark>text</mark>` in a node shows as a highlight, the same as `==text==`, and is covered in recite mode.

### Fixed
- Opening a map in the right sidebar (or another narrow pane) restored the position remembered from a wide pane, leaving the central topic off screen. The pane size is now remembered too, and the view keeps its center when restored in a pane of a different size.
- In a narrow pane the bottom toolbar didn't fit and its right end was cut off. It now wraps onto two rows.

## [0.36.0] - 2026-11-03

### Added
- "Sync with Markdown side by side" now works with reading view: selecting a node scrolls reading view to that block or list item and flashes it, expanding collapsed headings; clicking a block or list item in reading view selects the matching node.
- "Copy nodes without map markers" setting (off by default): copied nodes go to the clipboard as plain Markdown, without markers like `%%w=…%%`, so they paste cleanly elsewhere; pasting back into a map still restores width, callouts and the like.

## [0.35.0] - 2026-11-03

### Added
- Color part of a node's text: while editing a node, select some text and use the commands "Text color 1–5", "Highlighter color 1–5", "Highlight the selected text" or "Clear text and highlighter colors", all bindable in Settings → Hotkeys; outside editing they apply to the whole text of the selected nodes. Saved as `<span style="color:…">` and `<mark style="background:…">` (the same as the Highlightr plugin), so Markdown shows the colors too; recite mode covers highlighter colors like `==highlights==`.
- "Format bar when selecting text" setting (off by default): selecting text while editing a node shows bold, italic, highlight, text color, highlighter and clear buttons above it.
- "Text colors" and "Highlighter colors" settings: choose your own colors, separated by commas (three of each by default).
- Bold and italic are now commands too, so you can rebind them.

### Fixed
- A node with both text and an image ignored the maximum width, so the text never wrapped. Text now wraps as usual, and a node only grows wider than the maximum when an image needs it. A custom theme's maximum width now applies to these nodes too.
- ⌘B / ⌘I (Ctrl+B / Ctrl+I on Windows) did nothing in the map (Obsidian's editor bold/italic hotkeys took them). They now bold or italicize the selected nodes, or only the selected text while editing a node.

## [0.34.0] - 2026-11-01

### Added
- Opening a .xmind file now shows topic images: image-only topics become image nodes, and topics with text get the image before or after the text as placed in XMind, at the XMind width. Works for XMind Zen / 2020+ and XMind 8 files, and in `![[file.xmind]]` embeds.
- "Convert to Markdown note" saves the images as attachments (following Obsidian's attachment location setting) and writes them as `![[attachment|width]]` in the nodes. Images used to be dropped silently.
- Topics whose image file is missing from the .xmind are counted in the "not supported yet" notice at the top.

## [0.33.2] - 2026-11-01

### Fixed
- Clicking the task checkbox on a node a second time removed the checkbox (the item became a plain list item). It now toggles between open and done; use the context menu "Task checkbox" to remove it.
- Edits to a mind map code block inside a Canvas text card failed with "Failed to write back to the code block: File not found" and were lost. They are now written back to the card text.
- Pressing F2 on a selected node of a mind map embedded in a note triggered Obsidian's "Rename file". F2 now edits the node as usual.

### Changed
- Clicking outside an embedded mind map (note text, empty canvas) clears the selection, so the floating node toolbar goes away. With "Hide the toolbar of embedded maps" on, the bottom toolbar also hides once the mouse and focus leave the map, including while you are editing it and on canvas cards.

## [0.33.1] - 2026-11-01

### Fixed
- Pasting with Ctrl/⌘+V into a selected node did nothing while text was still selected in a PDF or another note (for example right after PDF++ copied a selection); you had to double-click a node first. It now pastes as subtopics straight away.

## [0.33.0] - 2026-10-31

### Added
- Relationships: right-click a node → "Add relationship" (also a command), then click the node to connect to. A dashed, curved arrow joins the two; double-click it to add a label, drag the label (or the dot on a selected line) to change the curve, and right-click it to edit, reverse, reset the curve or delete. Stored as `%%rel=r1 "Text"%%` on the start node and `%%id=r1%%` on the end node, so renaming or moving nodes never breaks a line. Lines are included in PNG/SVG exports, and relationships in .xmind files are now imported. ([#3](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/3))
- "Preview notes while editing" setting (off by default): when you edit a note, the rendered note appears next to the text box (below it when the window is narrow) and updates as you type. ([#6](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/6))

## [0.32.0] - 2026-10-31

### Added
- "Delete note" in the node's context menu (and in the context menu of an expanded note); with several nodes selected, it removes all their notes.
- More → "Split into subtopics at commas": turns "apples, pears; plums" into three subtopics. Commas inside links, math and code, and in numbers like 1,000, are left alone.
- PDF crops show a ↗ button in the corner on hover or when selected; clicking it jumps back to that spot in the PDF.

### Fixed
- Clicking a link to a node (`[[note#^id]]` or `[[note#Heading]]`) in a mind map did nothing. It now selects and centers that node, unfolding its parents; following such a link from another note opens the map at that node.
- Dragging the corner of an expanded note to resize it made the box flicker between the old and new size.
- Shift + mouse wheel now pans sideways even where the system doesn't turn it into horizontal scrolling.

## [0.31.1] - 2026-10-31

### Fixed
- In Live Preview, the first child (or the next sibling) under a node whose note is stored as a `> [!note]` block (notes containing lists or headings) was shown inside that note. A blank line is now written after such notes. Reading view and the mind map were not affected, and existing notes stay as they are until you add the blank line yourself.

## [0.31.0] - 2026-10-31

### Added
- Hide nodes from the mind map: right-click a node and choose More → Hide in mind map, or write `%%hide%%` after it in the note. The node and its branch stay in the note but leave the map; press Mod+Z to undo. When a map has hidden nodes, the toolbar shows "Show hidden nodes" (also a command): they appear faded with a dashed outline, and More → Unhide brings them back. Saving puts hidden nodes back exactly where they were, even when you move or delete the nodes around them, and boxes and summaries spanning them keep their original range.
- "Only headings as nodes" setting (off by default): mind maps of notes show only headings as nodes, and the lists and paragraphs under a heading become its note, kept exactly as written. New nodes are written as headings one level down, up to level 6; deeper ones are saved as part of the heading's note, with a notice. Code-block mind maps are not affected. ([#14](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/14))

## [0.30.0] - 2026-10-31

### Added
- Expanded notes: a "Maximum width of expanded notes" setting (320 by default; wider boxes show images in notes larger), and drag the bottom-right corner of a note box to give that note its own size (double-click the corner to reset). Notes you collapse one by one and the sizes you drag are remembered per file in `state.json`, and follow a node when you rename or move it in the map.
- Outline panel: formulas in titles render as formulas, and the "Show full titles in the outline" setting (off by default) wraps long titles instead of cutting them off.

### Fixed
- Moving a heading before list items at the same level no longer turns it into a list item. Headings have to come after list items at the same level in Markdown, so the list items after it become headings of the same level instead (block IDs and paragraphs before them are kept), with a notice; press Mod+Z to undo. Moving a list item after a heading likewise makes it a heading, so saving no longer reorders them. Dragging a heading onto a node keeps it a heading. ([#10](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/10))

## [0.29.0] - 2026-10-30

### Changed
- Per-file view state no longer lives in `data.json` next to the plugin settings, so syncing several devices can't clobber your settings over a panned canvas. Where you left off in each map (position, zoom, selection) is kept on this device only and not synced; whether a file is locked, has notes expanded or callouts hidden goes to a separate `state.json` in the plugin folder, and changes made on another device are merged instead of overwritten. Existing state moves over automatically the first time the plugin loads. Colors, folds, boxes and other styling stay in your notes as before.

### Fixed
- Maps and notes in pop-out windows: with "Sync with Markdown side by side" on, moving the cursor in Markdown selects the matching node and selecting a node scrolls Markdown to its line and flashes it, whichever window each is in. Editing nodes and outline renames place the cursor correctly, and menus close when you click elsewhere in a pop-out window.

## [0.28.2] - 2026-10-30

### Fixed
- Typing with a Chinese input method: pressing Enter to commit the Latin letters you typed (for example `cc`) no longer saves the pinyin separators too (`c c` with the macOS input method, `c'c` with Sogou). Enter, Esc and Tab now go to the input method while it is composing, in node editing, outline renames, callouts, summaries, box titles and the search box. Esc during composition only cancels the composition instead of closing the editor. ([#18](https://github.com/JackWeiGogoga/gogoga-mindmap/issues/18))

## [0.28.1] - 2026-10-30

### Changed
- Recite mode: every quiz question now shows a "Single" or "Multiple" tag, and only clicking the tag reveals or hides the answer. Clicking anywhere else on the question selects it like any other node, so answers no longer get revealed by accident.
- Recite mode: children of the options (the reasoning behind an answer, for example) stay covered until the answer is revealed, the same way 🙈 answers are covered.

## [0.28.0] - 2026-10-29

### Added
- PDF crops: `![[book.pdf#page=3&rect=…]]` in a node (what PDF++ copies for a rectangle selection) shows the cropped image itself. Like other images in nodes, drag the handle to resize it and double-click to view it full-size. Needs PDF++; without it the crop shows as a link to that page.
- Clicking a link to a PDF in a node or a note, while that PDF is already open in another tab, jumps there to the page and selection (the selection is highlighted) and keeps the mind map where it is, so reading a PDF on the right and taking notes on the left works smoothly.

### Fixed
- Pasting a block quote no longer turns every line into its own node (it used to leave a few nodes with nothing but `>`). A selection copied from PDF++ (`> [!PDF|] [[book.pdf#…|book, p.3]]` followed by the quoted text) pastes as one node: the quoted text, linked to that selection in the PDF. Other quotes become one node from the first line (or the callout title), with the rest as its note.
- Resizing an image that has a caption, like `![[image|caption|width]]`, replaces only the width instead of adding another segment each time.

## [0.27.0] - 2026-10-29

### Added
- Expanded notes: the note button in the toolbar (and the command "Expand / collapse notes") shows notes in a box right under their nodes. The nodes around make room, so notes never cover nodes or lines, and long notes scroll inside the box. Double-click a box to edit it in place; click ≡ on the node or the collapse button on the box to hide just that one. Remembered per file, with the "Expand notes" setting (off by default) as the default and "Maximum height of expanded notes" at 240. Nothing is written to your notes, and PNG/SVG exports include the expanded notes.

### Fixed
- Locking editing while a node was selected left the node's floating toolbar on screen; it now goes away.

## [0.26.0] - 2026-10-29

### Fixed
- `[[note#Heading]]` links to a heading that was folded, colored or given another marker in the map now work. The marker used to sit at the end of the heading line, which made it part of the heading name in Obsidian; it is now written on its own line below the heading. Old notes are still read as before and move over only when you change that node; links elsewhere that included the marker are updated at the same time.

## [0.25.1] - 2026-10-29

### Fixed
- Text between two lists under the same heading (or between sub-lists of a list item) stays where it was. Before, editing such a note moved it after the last list and merged the lists, which changed what the text referred to. Deleting or moving a list item leaves that text in place.
- A line that starts a new block right after a list item (an HTML comment such as `<!-- fav-sync:end -->`, a code fence, a quote, a horizontal rule) is no longer pulled into that list item when the item is edited.
- Two trailing spaces (a hard line break) at the end of a list item are kept.
- A numbered list that directly follows a paragraph keeps rendering as a list after its first item is deleted.
- A note line such as "2026. year end" right after text in a heading's note is no longer wrapped in a callout, which used to change how the note looked.

## [0.25.0] - 2026-10-29

### Changed
- The split preview is now **Markdown and mind map side by side** and is also available while a note shows as a mind map (command palette, file menu, ⋯ menu, and the right-click menu on empty canvas): the current tab switches to Markdown and the map opens on the right. Before, it only appeared for notes shown as Markdown.
- Editing in the map only rewrites the lines that changed. The rest of the note stays byte for byte as it was (blank lines, indentation, list markers, trailing spaces, line endings), in mind map notes and `mindmap` code blocks alike. Previously every edit rewrote the whole note in the plugin's format.

### Fixed
- Editing an existing note no longer moves lines that follow a list item into that item, drops trailing double spaces (hard line breaks), or adds blank lines elsewhere in the file.

## [0.24.0] - 2026-10-29

### Added
- Lock editing: a lock button in the toolbar (and the command **Lock / unlock editing**) makes a map view-only; zoom, pan, fold and search still work. Remembered per file in the plugin settings, not in the note.
- Settings **Node spacing** and **Node text size** scale the gaps and node text of every theme, custom themes included.
- Setting **Follow the active note** (off by default): a mind map shown beside the editor switches to the note you open; pinned tabs stay put.

## [0.23.0] - 2026-10-29

### Added
- Setting **Use the file name as the central topic** (off by default): the central topic is always the file name and a note's only H1 becomes a first-level branch. Only the display changes; the file stays the same.
- Setting **Hide the toolbar of embedded maps** (off by default): embedded maps (code blocks and `![[note]]` embeds) show no toolbar in reading view; in editing view it appears only while the mouse is over the map or while you edit it.
- Sync with Markdown side by side briefly highlights the line or node it jumps to.

### Changed
- Clicking **Edit** in the note popover keeps the popover where it is and at the same size; the editor fills it and can still be resized.

### Fixed
- `[[Links]]` in a node's note open when clicked (⌘/Ctrl-click for a new tab) and show a page preview on hover.

## [0.22.0] - 2026-10-28

### Added
- Setting **Template for new mind maps**: pick a note whose content starts every new mind map. `{{title}}`, `{{date}}` and `{{time}}` (also `{{date:YYYY-MM-DD}}`) are filled in like the core Templates plugin, and `mindmap: true` is added to the frontmatter.
- Answer marker 🙈 (new **Recite** group in the marker picker): in recite mode an answer node is covered together with its children, images, notes and callouts included, until you click it. Works for screenshot questions too.

### Fixed
- ⌘Z works right after picking a marker or choosing from a toolbar menu.

## [0.21.1] - 2026-10-28

### Added
- Paste images from the node context menu and the node toolbar's paste button, not only with ⌘V.

### Fixed
- ⌘Z works right after pasting an image.
- The "Open as Markdown" button icon now ships with the plugin, so it shows on Android too.

## [0.21.0] - 2026-10-28

### Added
- Callout fill color: right-click a callout → **Callout color**, stored as `cc=red` (or a hex color).

## [0.20.1] - 2026-10-27

### Fixed
- Ctrl/⌘ + mouse wheel zooms about 1.2× per notch instead of 2.7×; trackpad pinch is unchanged.

## [0.20.0] - 2026-10-27

### Added
- Setting **When opening a map**: with no remembered position, fit the whole map (default) or show the central topic at 100%.
- **Custom markers**: emoji or symbols from the settings form a Custom group in the marker picker, optionally one per node.
- **Sync with Markdown side by side** (off by default): selecting a node scrolls the Markdown to its line; moving the cursor in Markdown selects the matching node.

## [0.19.0] - 2026-10-26

### Added
- Callouts: a short bubble attached to a node, stored as `%%callout "text"%%`. The layout makes room for it, so it never covers nodes or lines. Callouts can be hidden per file, are searchable, exported, and imported from `.xmind`.

## [0.18.1] - 2026-10-26

### Added
- **Copy image** in the context menu of nodes that contain an image.

## [0.18.0] - 2026-10-26

### Added
- Floating topics: double-click or right-click empty space to add one, make a topic floating or attach it back, drag to move or drop onto a node. Stored as `%%float x=… y=…%%`; maps without them lay out exactly as before. XMind floating topics are imported.

### Changed
- The node context menu keeps everyday actions on the first level and groups the rest into Insert, Fold, Boundary, Summary and More submenus.

## [0.17.1] - 2026-10-26

### Added
- Multi-selection moves together: drag any selected node to move the group; Alt+arrows and move/indent commands act on the whole selection.
- Pasting an image while editing a node's text adds it to that node's note.

## [0.17.0] - 2026-10-26

### Added
- Paste or drop images into a note while editing it.
- **Show in Markdown** jumps to the node's line, and switching back selects the node at the cursor.
- Each file remembers its position, zoom and selection (last 50 files).
- Setting **When editing a node**: select all text (default) or put the cursor at the end.

## [0.16.3] - 2026-10-25

### Added
- **Insert parent node** (⌘↵ in the map view, context menu, command): selected siblings are wrapped in one new node.

### Changed
- Note popover: larger by default, resizable from the corner with the size remembered; click an image to view it full-screen.

### Fixed
- Dragging out of the note popover no longer drops into the map.

## [0.16.2] - 2026-10-25

### Added
- Code block name `gogoga-mindmap`, and a setting to leave ```` ```mindmap ```` blocks to other plugins such as Markmind.

### Fixed
- Coexists with Markmind: CSS classes no longer clash.
- No extra border inside Live Preview code blocks; range handles stay out of exports.

## [0.16.1] - 2026-10-25

### Added
- Resize summaries and boundaries: click one to select it and drag the handles at either end, or use extend/shrink in its menu.

## [0.16.0] - 2026-10-25

### Added
- XMind-style editing: delete only a node and keep its children (⌘⌫); setting for left-drag on empty space to select, with right/middle-drag to pan; context menu entries for insert before, expand sub-branches and show next level.
- Node operations are registered as commands, so they can have custom hotkeys. The canvas keeps its built-in keys unless you bind a key to one of this plugin's commands.

## [0.15.2] - 2026-10-24

### Added
- Embeds can point at a node (`![[map#heading]]`, heading paths, `![[map#^block]]`) to show just that branch.
- Mind maps fill their Canvas cards and refit when the card is resized.

## [0.15.1] - 2026-10-23

### Added
- Summary text renders inline Markdown (links with hover preview, bold, …), and the summary width can be dragged.

### Fixed
- Summary text may contain a single `%`, so encoded URLs survive.

## [0.15.0] - 2026-10-22

### Added
- Summaries: a curly brace beside adjacent siblings with a short text, stored as `%%summary=N "text"%%`. Works in every structure, editable in place, exported, and imported from XMind.

### Changed
- Boundary titles are one shade lighter than node text.

## [0.14.1] - 2026-10-22

### Changed
- Number keys fold from the selected node: N levels below it, other branches untouched. On the central topic they still apply to the whole map.

## [0.14.0] - 2026-10-22

### Added
- Recite mode: `==highlights==` become click-to-reveal blanks, and nodes whose children are `[x]` / `[ ]` become quiz questions revealed on click, with a "Multiple" tag. Display only; nothing is written to the file.

## [0.13.3] - 2026-10-22

### Changed
- Boundaries are easier to title: right-click or double-click empty space inside a boundary; the boundary button on a framed node opens a title/remove menu.

### Fixed
- Right-clicking a boundary no longer selects its members.
- The node toolbar hides while a context menu is open, and no longer flashes when a click closes the menu.

## [0.13.2] - 2026-10-22

### Fixed
- The mouse wheel scrolls link suggestions and other canvas menus instead of panning the map.

## [0.13.1] - 2026-10-22

### Changed
- Link suggestions: exact name first, then prefix and substring matches sorted by name (pinyin for Chinese); up to 50 in a scrollable list.

## [0.13.0] - 2026-10-22

### Added
- Embed existing mind maps with `![[note]]` or `![[file.xmind]]`: a read-only preview that follows the file; the open button or a double-click opens it.

## [0.12.2] - 2026-10-21

### Changed
- Code cleanups for the Obsidian plugin review. No visible changes.

## [0.12.1] - 2026-10-21

### Fixed
- Markdown backslash escapes in node text render correctly (`\<td\>` shows as `<td>`).

## [0.12.0] - 2026-10-21

### Changed
- Custom themes use a maximum width instead of a fixed width, so short text keeps its own width, plus an optional per-level width alignment. Old fixed widths are migrated.

### Fixed
- Double-clicking an image really opens the full-size view.
- Clicking inside a node being edited in a code block places the caret again.

## [0.11.1] - 2026-10-21

### Fixed
- Embedded maps keep keyboard focus, including after a write-back.

## [0.11.0] - 2026-10-21

### Added
- Custom themes: start from a built-in theme and style four levels (text, fill or underline, border, width, incoming line), overall lines and spacing, with a live preview and automatic dark colors.

## [0.10.6] - 2026-10-21

### Fixed
- Mobile: the bottom toolbar sits above Obsidian's floating navbar, toolbars scroll when they don't fit, and the node toolbar wraps into two rows.

## [0.10.5] - 2026-10-21

### Added
- Double-click an image to view it full size; double-click elsewhere still edits.

## [0.10.4] - 2026-10-21

### Fixed
- Typing 【【 converts to [[ without a stray 【 when using an input method; typing a bracket around a selection wraps it.

## [0.10.3] - 2026-10-21

### Fixed
- Dropping nodes in big maps lands where expected.
- The selected node stays in view when moving with the keyboard or adding nodes.

## [0.10.2] - 2026-10-21

### Added
- Drop behind a node to make it a child; the map auto-scrolls near the edge while dragging.

### Changed
- Up/down navigation goes to siblings first.

## [0.10.1] - 2026-10-20

### Added
- Rounded or sharp corners for right-angled lines (`mindmap-edge-corner`).

## [0.10.0] - 2026-10-20

### Added
- Line style menu: follow theme, curved, right-angled or straight, plus dashed; stored per note in the frontmatter.
- Link suggestions while editing a node: typing `[[` (or `【【`) lists vault files.
- Examples folder with a guide map, an embed example, sample maps and an `.xmind` file.

## [0.9.1] - 2026-10-19

### Fixed
- `$$…$$` in labels renders as display-style math instead of leaving stray dollar signs.

## [0.9.0] - 2026-10-19

### Added
- Digit keys fold the map to N levels; zoom to the selected branch (⌘⇧0).
- Pin main topics to the left or right side in the mind map structure.
- Commands for fold, show-to-level, zoom-to-branch and boundary, so they can have hotkeys.

## [0.8.1] - 2026-10-18

### Added
- Funding link.

## [0.8.0] - 2026-10-18

### Added
- Drag a node's edge to set its width (`%%w=N%%`); double-click the edge to reset.

## [0.7.1] - 2026-10-18

### Added
- A header button switches a mind map note back from Markdown, and the file menu follows the current view.

## [0.7.0] - 2026-10-18

### Added
- Split preview that follows the editor.
- Setting to switch views without writing `mindmap: true`.

## [0.6.1] - 2026-10-16

### Added
- Boundary button in the node toolbar, and ⌘⇧B to toggle a boundary.

## [0.6.0] - 2026-10-16

### Added
- Boundaries (`%%box%%`) around a node or adjacent siblings.
- XMind import keeps boundaries and reports content it can't bring over.

## [0.5.0] - 2026-10-16

### Added
- Setting: the mouse wheel zooms instead of panning (Shift + wheel pans).

## [0.4.1] - 2026-10-16

### Fixed
- Switching a mind map back to Markdown opens in editing mode and keeps the reading/editing toggle.

## [0.4.0] - 2026-10-15

### Added
- English and Simplified Chinese interface, following Obsidian's language.

## [0.3.2] - 2026-10-15

### Changed
- README demo GIF and screenshots.

## [0.3.1] - 2026-10-14

### Changed
- Adjustments for the Obsidian community plugin review.

## [0.3.0] - 2026-10-14

First public release.

### Added
- XMind-style mind map view for Markdown notes, with two-way sync between headings/lists and the map.
- Logic chart, mind map, org chart and tree structures; seven built-in themes.
- Editable ```` ```mindmap ```` code blocks inside ordinary notes.
- Search, subtree copy and paste, fold to level, multi-line text, touch support.
- Link nodes to notes (⌘K) with hover preview; bare URLs become links.
- LaTeX math and images in nodes, resizable by dragging; `<iframe>` embeds such as videos.
- Outline panel synced with the canvas.
- Context menu, focus on a branch, markers, task checkboxes, tags, drag-and-drop and paste.
- Export as PNG or SVG, with math and images embedded.
- Configurable toolbar position; file list icon with an icon picker; "New mind map" in the folder menu and Notebook Navigator.

[Unreleased]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.63.0...HEAD
[1.63.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.62.0...1.63.0
[1.62.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.61.0...1.62.0
[1.61.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.60.0...1.61.0
[1.60.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.59.0...1.60.0
[1.59.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.58.0...1.59.0
[1.58.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.57.0...1.58.0
[1.57.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.56.0...1.57.0
[1.56.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.55.0...1.56.0
[1.55.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.54.0...1.55.0
[1.54.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.53.1...1.54.0
[1.53.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.53.0...1.53.1
[1.53.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.52.1...1.53.0
[1.52.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.52.0...1.52.1
[1.52.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.51.0...1.52.0
[1.51.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.50.1...1.51.0
[1.50.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.50.0...1.50.1
[1.50.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.49.0...1.50.0
[1.49.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.48.0...1.49.0
[1.48.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.47.0...1.48.0
[1.47.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.46.0...1.47.0
[1.46.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.45.0...1.46.0
[1.45.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.44.0...1.45.0
[1.44.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.43.0...1.44.0
[1.43.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.42.0...1.43.0
[1.42.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.41.0...1.42.0
[1.41.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.40.0...1.41.0
[1.40.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.39.0...1.40.0
[1.39.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.38.0...1.39.0
[1.38.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.37.2...1.38.0
[1.37.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.37.1...1.37.2
[1.37.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.37.0...1.37.1
[1.37.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.36.0...1.37.0
[1.36.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.35.1...1.36.0
[1.35.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.35.0...1.35.1
[1.35.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.34.0...1.35.0
[1.34.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.33.0...1.34.0
[1.33.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.32.2...1.33.0
[1.32.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.32.1...1.32.2
[1.32.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.32.0...1.32.1
[1.32.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.31.0...1.32.0
[1.31.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.30.0...1.31.0
[1.30.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.29.0...1.30.0
[1.29.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.28.0...1.29.0
[1.28.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.27.0...1.28.0
[1.27.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.26.0...1.27.0
[1.26.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.25.0...1.26.0
[1.25.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.24.0...1.25.0
[1.24.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.23.0...1.24.0
[1.23.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.22.1...1.23.0
[1.22.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.22.0...1.22.1
[1.22.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.21.0...1.22.0
[1.21.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.20.0...1.21.0
[1.20.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.19.0...1.20.0
[1.19.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.18.0...1.19.0
[1.18.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.17.2...1.18.0
[1.17.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.17.1...1.17.2
[1.17.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.17.0...1.17.1
[1.17.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.16.1...1.17.0
[1.16.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.16.0...1.16.1
[1.16.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.15.0...1.16.0
[1.15.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.14.1...1.15.0
[1.14.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.14.0...1.14.1
[1.14.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.13.0...1.14.0
[1.13.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.12.1...1.13.0
[1.12.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.12.0...1.12.1
[1.12.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.11.1...1.12.0
[1.11.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.11.0...1.11.1
[1.11.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.10.0...1.11.0
[1.10.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.9.2...1.10.0
[1.9.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.9.1...1.9.2
[1.9.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.9.0...1.9.1
[1.9.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.8.0...1.9.0
[1.8.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.7.2...1.8.0
[1.7.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.7.1...1.7.2
[1.7.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.7.0...1.7.1
[1.7.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.6.0...1.7.0
[1.6.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.5.0...1.6.0
[1.5.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.4.0...1.5.0
[1.4.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.3.1...1.4.0
[1.3.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.3.0...1.3.1
[1.3.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.2.5...1.3.0
[1.2.5]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.2.4...1.2.5
[1.2.4]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.2.3...1.2.4
[1.2.3]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.2.2...1.2.3
[1.2.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.2.1...1.2.2
[1.2.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.2.0...1.2.1
[1.2.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.1.7...1.2.0
[1.1.7]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.1.6...1.1.7
[1.1.6]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.1.5...1.1.6
[1.1.5]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.1.4...1.1.5
[1.1.4]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.1.3...1.1.4
[1.1.3]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.1.2...1.1.3
[1.1.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.1.1...1.1.2
[1.1.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.1.0...1.1.1
[1.1.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/1.0.0...1.1.0
[1.0.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.99.0...1.0.0
[0.99.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.98.0...0.99.0
[0.98.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.97.0...0.98.0
[0.97.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.96.0...0.97.0
[0.96.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.95.0...0.96.0
[0.95.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.94.0...0.95.0
[0.94.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.93.1...0.94.0
[0.93.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.93.0...0.93.1
[0.93.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.92.0...0.93.0
[0.92.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.91.4...0.92.0
[0.91.4]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.91.3...0.91.4
[0.91.3]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.91.2...0.91.3
[0.91.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.91.1...0.91.2
[0.91.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.91.0...0.91.1
[0.91.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.90.1...0.91.0
[0.90.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.90.0...0.90.1
[0.90.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.89.3...0.90.0
[0.89.3]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.89.2...0.89.3
[0.89.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.89.1...0.89.2
[0.89.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.89.0...0.89.1
[0.89.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.88.3...0.89.0
[0.88.3]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.88.2...0.88.3
[0.88.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.88.1...0.88.2
[0.88.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.88.0...0.88.1
[0.88.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.87.2...0.88.0
[0.87.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.87.1...0.87.2
[0.87.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.87.0...0.87.1
[0.87.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.86.0...0.87.0
[0.86.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.85.0...0.86.0
[0.85.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.84.0...0.85.0
[0.84.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.83.0...0.84.0
[0.83.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.82.0...0.83.0
[0.82.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.81.0...0.82.0
[0.81.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.80.0...0.81.0
[0.80.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.79.0...0.80.0
[0.79.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.78.4...0.79.0
[0.78.4]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.78.3...0.78.4
[0.78.3]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.78.2...0.78.3
[0.78.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.78.1...0.78.2
[0.78.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.78.0...0.78.1
[0.78.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.77.0...0.78.0
[0.77.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.76.0...0.77.0
[0.76.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.75.1...0.76.0
[0.75.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.75.0...0.75.1
[0.75.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.74.0...0.75.0
[0.74.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.73.0...0.74.0
[0.73.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.72.1...0.73.0
[0.72.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.72.0...0.72.1
[0.72.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.71.1...0.72.0
[0.71.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.71.0...0.71.1
[0.71.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.70.0...0.71.0
[0.70.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.69.0...0.70.0
[0.69.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.68.0...0.69.0
[0.68.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.67.0...0.68.0
[0.67.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.66.0...0.67.0
[0.66.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.65.0...0.66.0
[0.65.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.64.0...0.65.0
[0.64.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.63.1...0.64.0
[0.63.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.63.0...0.63.1
[0.63.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.62.0...0.63.0
[0.62.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.61.8...0.62.0
[0.61.8]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.61.7...0.61.8
[0.61.7]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.61.6...0.61.7
[0.61.6]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.61.5...0.61.6
[0.61.5]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.61.4...0.61.5
[0.61.4]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.61.3...0.61.4
[0.61.3]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.61.2...0.61.3
[0.61.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.61.1...0.61.2
[0.61.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.61.0...0.61.1
[0.61.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.60.1...0.61.0
[0.60.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.60.0...0.60.1
[0.60.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.59.1...0.60.0
[0.59.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.59.0...0.59.1
[0.59.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.58.0...0.59.0
[0.58.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.57.0...0.58.0
[0.57.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.56.0...0.57.0
[0.56.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.55.0...0.56.0
[0.55.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.54.0...0.55.0
[0.54.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.53.1...0.54.0
[0.53.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.53.0...0.53.1
[0.53.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.52.0...0.53.0
[0.52.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.51.0...0.52.0
[0.51.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.50.0...0.51.0
[0.50.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.49.0...0.50.0
[0.49.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.48.0...0.49.0
[0.48.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.47.0...0.48.0
[0.47.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.46.0...0.47.0
[0.46.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.45.0...0.46.0
[0.45.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.44.0...0.45.0
[0.44.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.43.0...0.44.0
[0.43.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.42.0...0.43.0
[0.42.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.41.0...0.42.0
[0.41.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.40.0...0.41.0
[0.40.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.39.0...0.40.0
[0.39.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.38.0...0.39.0
[0.38.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.37.0...0.38.0
[0.37.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.36.0...0.37.0
[0.36.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.35.0...0.36.0
[0.35.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.34.0...0.35.0
[0.34.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.33.2...0.34.0
[0.33.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.33.1...0.33.2
[0.33.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.33.0...0.33.1
[0.33.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.32.0...0.33.0
[0.32.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.31.1...0.32.0
[0.31.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.31.0...0.31.1
[0.31.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.30.0...0.31.0
[0.30.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.29.0...0.30.0
[0.29.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.28.2...0.29.0
[0.28.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.28.1...0.28.2
[0.28.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.28.0...0.28.1
[0.28.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.27.0...0.28.0
[0.27.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.26.0...0.27.0
[0.26.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.25.1...0.26.0
[0.25.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.25.0...0.25.1
[0.25.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.24.0...0.25.0
[0.24.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.23.0...0.24.0
[0.23.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.22.0...0.23.0
[0.22.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.21.1...0.22.0
[0.21.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.21.0...0.21.1
[0.21.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.20.1...0.21.0
[0.20.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.20.0...0.20.1
[0.20.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.19.0...0.20.0
[0.19.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.18.1...0.19.0
[0.18.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.18.0...0.18.1
[0.18.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.17.1...0.18.0
[0.17.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.17.0...0.17.1
[0.17.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.16.3...0.17.0
[0.16.3]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.16.2...0.16.3
[0.16.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.16.1...0.16.2
[0.16.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.16.0...0.16.1
[0.16.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.15.2...0.16.0
[0.15.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.15.1...0.15.2
[0.15.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.15.0...0.15.1
[0.15.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.14.1...0.15.0
[0.14.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.14.0...0.14.1
[0.14.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.13.3...0.14.0
[0.13.3]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.13.2...0.13.3
[0.13.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.13.1...0.13.2
[0.13.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.13.0...0.13.1
[0.13.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.12.2...0.13.0
[0.12.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.12.1...0.12.2
[0.12.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.12.0...0.12.1
[0.12.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.11.1...0.12.0
[0.11.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.11.0...0.11.1
[0.11.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.10.6...0.11.0
[0.10.6]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.10.5...0.10.6
[0.10.5]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.10.4...0.10.5
[0.10.4]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.10.3...0.10.4
[0.10.3]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.10.2...0.10.3
[0.10.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.10.1...0.10.2
[0.10.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.10.0...0.10.1
[0.10.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.9.1...0.10.0
[0.9.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.9.0...0.9.1
[0.9.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.8.1...0.9.0
[0.8.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.8.0...0.8.1
[0.8.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.7.1...0.8.0
[0.7.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.7.0...0.7.1
[0.7.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.6.1...0.7.0
[0.6.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.6.0...0.6.1
[0.6.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.5.0...0.6.0
[0.5.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.4.1...0.5.0
[0.4.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.4.0...0.4.1
[0.4.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.3.2...0.4.0
[0.3.2]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.3.1...0.3.2
[0.3.1]: https://github.com/JackWeiGogoga/gogoga-mindmap/compare/0.3.0...0.3.1
[0.3.0]: https://github.com/JackWeiGogoga/gogoga-mindmap/releases/tag/0.3.0
