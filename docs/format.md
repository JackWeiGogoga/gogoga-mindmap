# gogoga Mind Map file format

**English** | [简体中文](format.zh-CN.md)

gogoga Mind Map has passed 10,000 downloads in the Obsidian community plugin directory. People keep reading notes, courses and work plans in it, and the question we hear most is: **if I stop using this plugin one day, are my mind maps still there?**

Yes. The plugin has no file format of its own. A mind map is a plain Markdown note: headings and list items are the nodes, and styling such as colors and folding lives in Obsidian comments (`%%…%%`). Uninstall the plugin and the note still reads and edits as usual; open it in any other Markdown editor and you get a clean outline.

This page lists every rule: which lines become nodes, what each comment marker means, what the plugin touches when it writes a file, and what is kept outside the note. Write by hand, generate with a script or have an AI write it: follow this page and the plugin reads it correctly.

## Contents

- [Compatibility promise](#compatibility-promise)
- [Where a mind map lives](#where-a-mind-map-lives)
- [Which lines are nodes](#which-lines-are-nodes)
- [Notes](#notes)
- [Frontmatter](#frontmatter)
- [Markers `%%…%%`](#markers-)
- [Tables in nodes](#tables-in-nodes)
- [Node text](#node-text)
- [What the plugin changes when it writes](#what-the-plugin-changes-when-it-writes)
- [Data kept outside the note](#data-kept-outside-the-note)
- [Without the plugin](#without-the-plugin)
- [Full example](#full-example)

## Compatibility promise

From 1.0.0 on, every 1.x release guarantees:

- **Existing syntax keeps its meaning.** The frontmatter keys, markers and node rules on this page are read the same way in later versions. New features only add new keys or markers; they don't change old ones.
- **Old syntax is always read.** Formats written by early versions (markers at the end of a heading line, hex colors with `#`) still work. They're switched to the current form only when you edit that node in the map.
- **What we don't know, we don't touch.** If a `%%…%%` comment contains a single word the plugin doesn't know, the whole comment is an ordinary comment and stays as it is. Other plugins' frontmatter keys and content the plugin doesn't handle are kept too.
- **No migrations.** Updating the plugin never rewrites your notes in bulk.

If the meaning of some syntax ever has to change, that goes into 2.0 and is announced in the changelog first.

## Where a mind map lives

| Form | How to write it | What it does |
|---|---|---|
| Mind map note | A `.md` note with `mindmap: true` in its frontmatter | Opens in the mind map view by default; you can switch back to Markdown at any time |
| Map inside a note | A fenced code block named `mindmap` (or `gogoga-mindmap`, same thing) in an ordinary note, holding the same Markdown | Drawn as a map in Reading view and Live Preview, and editable there |
| Existing map shown elsewhere | Embed it like a note: `![[Product launch]]` | Read-only preview that follows the original |

A code block can start with its own frontmatter (between `---` lines) using the same keys; it doesn't need `mindmap: true`.

An embed can show only one branch, or set the zoom or size: `![[Product launch#Timeline]]`, `![[Product launch#^abc123]]`, `![[Product launch|80%]]`; inside a node, `![[Product launch|480x300]]` sets the preview's width and height. These are Obsidian link syntax and don't change the embedded note.

## Which lines are nodes

```markdown
# Central topic

## Main topic
### Subtopic
- Deeper
	- Deeper still
```

- **The central topic** is the single level-1 heading `#`. Without one, the file name is used. With the setting "Use the file name as the central topic" on, the file name is always used and the level-1 heading becomes a first-level branch.
- **`##` to `######`** are the levels below it, in order. Don't skip levels.
- **List items** (`-`, `*`, `+` or `1.`) below headings are deeper levels; each extra indent is one level deeper. The plugin writes tabs and also reads space indentation.
- **A whole map can be just a list**: with no headings at all, start at `- `. The first-level items are the main topics, and the file name is the central topic.
- **Ordered lists** (`1.` `2.` `3.`) mean the children are numbered, and the map shows the numbers. Heading children can't be an ordered list, so they use the `num` marker instead (see below).
- Headings stop at H6; deeper levels become list items. With the Extended Headings plugin enabled, lines starting with 7–12 `#` are heading nodes too, up to the maximum level set in that plugin; without it they stay plain text, as in Obsidian. When you add nodes in the map, the level at which lists start is a setting (level 4 by default). It only affects newly written nodes: any mix of headings and lists is read.
- Two settings change how notes are read, without changing the files: with "Only headings as nodes" on, only headings are nodes in mind map notes, and lists and paragraphs under a heading become its note (code-block maps are not affected, and in a note with lists but no headings at all, the list items are still nodes); "Use the file name as the central topic" is described above.
- Each node can carry an Obsidian block id at the end of its line: `- Launch date ^abc123`. The plugin keeps it, so links like `[[Note#^abc123]]` don't break.

## Notes

Anything under a node that isn't a node is that node's **note**, shown behind a ≡ icon on the map.

```markdown
## Risks

Payment provider review can take up to three weeks.

- Server capacity
	Load test is in week 2.
```

- Paragraphs, code blocks, images and quotes under a heading are that heading's note.
- A list item's note is indented to the item's child level.
- **A note that contains list items or headings** must be wrapped in a `> [!note]` callout, every line prefixed with `> `; otherwise those lines become nodes. Leave a blank line after the last `>` line, or Obsidian's Live Preview pulls the following list items into the callout.

```markdown
- Server capacity
	> [!note]
	> - Load test in week 2
	> - Autoscaling as a fallback

- Next item
```

- With the setting "Write notes under list items as blockquotes" on, the plugin writes a list item's note with `>` before every line and strips one `>` when reading. Both forms are read either way.
- A paragraph between two lists, or after a list, belongs to no node. It isn't shown on the map, but the plugin keeps it in place when writing.

## Frontmatter

| Key | Values | Meaning |
|---|---|---|
| `mindmap` | `true` | This note is a mind map. Not needed in a code block |
| `mindmap-structure` | `logic-right` (default), `logic-left`, `brace-right`, `brace-left`, `mindmap`, `org-down`, `org-up`, `tree-right`, `timeline-h`, `timeline-h-alt`, `timeline-v-right`, `timeline-v-left`, `timeline-v-alt`, `timeline-v-both`, `fishbone-right`, `fishbone-left`, `table`, `table-top`, `panels` | Structure of the whole map: logic chart (rightward / leftward), brace map (rightward / leftward: laid out like a logic chart, with one brace in front of each group of subtopics instead of separate lines), left and right, org chart (downward / upward), tree, six timelines, two fishbones, table, table with titles on top, nested boxes |
| `mindmap-theme` | `snow` (default), `rainbow`, `business`, `warm`, `mono`, `line`, `forest`, or the id of a custom theme (written by the plugin when you pick it in the toolbar) | Theme. Custom themes live in the settings; on a device without that theme the default theme is used |
| `mindmap-edge` | `curve`, `elbow`, `straight` | Line shape; leave out to follow the theme |
| `mindmap-edge-dash` | `true`, `false` | Dashed / solid; leave out to follow the theme |
| `mindmap-edge-corner` | `sharp`, `round` | Corners of elbow lines; leave out to follow the theme |
| `mindmap-background` | `"#rrggbb"` or `"#rgb"`, in quotes | Canvas background for this map only, ahead of a custom theme's; dark mode uses a matching dark color. Other values are ignored; leave out to follow the theme |
| `mindmap-height` | Pixels, e.g. `300` | Code blocks only: fixes the block's height |
| `mindmap-review` | An id (generated by the plugin); a hand-written `true` works too | The whole map is in spaced review; the id names the deck that holds its progress |
| `icon` | e.g. `lucide:mindmap-tree` | Not a mind map setting: the plugin writes this property (per the settings) so Notebook Navigator, Iconize and others show an icon in the file list. Leave the setting empty to skip it |

Apart from `mindmap: true`, everything is optional and falls back to the default or the theme. The plugin only changes these keys and keeps every other property as it is.

**Enhancing Mindmap files**: notes with `mindmap-plugin: basic` in the frontmatter open as mind maps too (not automatically while the Enhancing Mindmap plugin is enabled, which then opens them itself; use "Open as mind map" in the file menu to view one here). In these files a `^id` at the end of a node line (lowercase letters, digits and `-`) means the node is collapsed, as Enhancing Mindmap reads it; collapsing and expanding here also writes a trailing `^id` rather than `%%fold%%`, and `mindmap: true` is not added, so both plugins see the same thing.

## Markers `%%…%%`

A node's style and relations live in an Obsidian comment, invisible in Reading view. **One comment per node**, with its markers separated by spaces: `%%blue fold w=240%%`.

- On a **heading**, put the comment on its own line right below the heading. That keeps the heading text clean, so `[[Note#Heading]]` links don't break. A blank line in between is tolerated. Early versions put it at the end of the heading line; that is still read.
- On a **list item**, put it at the end of the line: `- Item %%red%%`.
- If any word in a comment isn't in the tables below, the whole comment is an ordinary comment that the plugin neither reads nor changes. Spell markers exactly as listed.
- Text inside a marker (box title, summary, callout) can't contain straight double quotes `"` or `%%`. In summaries, callouts and relationship labels, spaces at the start of a line are kept: type plain spaces, no `&nbsp;` needed.

### Style

| Marker | Meaning |
|---|---|
| `red` `orange` `yellow` `green` `teal` `blue` `purple` `pink` `gray` | Node color, follows the theme and dark mode |
| `none` | No background: the node is see-through and shows the canvas behind it. Leave the color out to get the theme's default color for that level |
| `a3e5a2` (6- or 3-digit hex, no `#`) | Fixed color. No `#`, because Obsidian indexes `#a3e5a2` inside a comment as a tag; `#` is still accepted when reading |
| `bc=blue` / `bc=3b82f6` | Node border color: a color name (darkened/lightened automatically for contrast in light/dark mode) or a 6- or 3-digit hex without `#` (`#` is accepted when reading); `none` is not accepted. Color alone defaults to a `1.5px` solid border |
| `bw=2` | Node border width in pixels (0.5–4, up to two decimals; the menu offers 1, 1.5, 2, 3). Uses the default border color when `bc=` is omitted |
| `bs=solid` / `bs=dashed` / `bs=none` | Node border style: solid, dashed or no border. `bs=none` is the canonical way to turn a border off; it suppresses both the theme's border and any PDF++ outline, and omits `bc=` and `bw=` |
| `fold` | Collapsed: children are hidden until opened |
| `w=240` | Fixed width in pixels (60–4000); text wraps. In a table (`table`, `table-top`) it is the width of the whole column; if several cells in a column have one, the largest wins |
| `fs=1.15` | Text size of this node, as a multiple of the theme's size (0.5–3, up to two decimals); its children aren't affected. The menu offers 0.75, 0.85, 1.15 and 1.3 |
| `img=side` | Image beside the text: for a node with one image at the start or end of its text, the image goes on the left (written before the text) or on the right (written after). Without it the image is above or below the text, by the same order |
| `num` | Number the children (1. 2. 3.). Not needed when the children are list items: write them as an ordered list |
| `num=A` | Number the children in a style: `1` (1. 2. 3.), `A` (A. B. C.), `a` (a. b. c.), `I` (I. II. III.), `i` (i. ii. iii.), `1.1` (hierarchical: 1, 1.1, 1.1.1 through every level below). Case matters. List children are still written as an ordered list `1.` `2.` `3.`, so other apps show them numbered; the style lives only in this marker on the parent |
| `hide` | Kept in the note, not shown in the map |
| `table` | The node shows a table (see [Tables in nodes](#tables-in-nodes)) |
| `progress` | The node shows the task progress of everything below it (only when the Task progress setting is on) |

### Structure and position

| Marker | Meaning |
|---|---|
| `left` / `right` | In the left-and-right structure (or under a floating topic set to left and right), pin this child to that side. In `timeline-v-both`, the children of each main topic (the direct children of the axis root) are pinned the same way. With no mark there, the first half goes right and the rest left; once one of them has a mark, the unmarked ones all go right |
| `up` / `down` | Side branch placed above or below its parent in horizontal logic layouts (`logic-right`, `logic-left`, `brace-right`, `brace-left`, and inside the left/right branches of `mindmap`). Supports multiple siblings and multi-level nested subtrees (arranged horizontally above or below the parent). In unsupported structures (org chart, fishbone, tree, timeline, `table`, `table-top`, `panels`, or direct children of a `mindmap` central topic), the marker is kept in the note and treated as unmarked during layout. Collapsing the parent hides its `up`, `down` and main children together; each `up` / `down` branch can still be folded independently |
| `layout=org-down` | This branch uses its own structure: `logic-right`, `logic-left`, `brace-right`, `brace-left`, `org-down`, `org-up`, `tree-right`, `timeline-h`, `timeline-h-alt`, `timeline-v-right`, `timeline-v-left`, `timeline-v-alt`, `timeline-v-both`, `fishbone`, `table`, `table-top`, `panels` (nested boxes); floating topics can also use `mindmap` (left and right), which has no effect on an attached branch. Topics inside a `table`, `table-top` or `panels` branch follow it, and a `layout=` written on them has no effect. A structure that would grow back into the line to the parent (such as `logic-left` or `brace-left` on a branch to the right of its parent) is ignored, and the branch follows its parent's structure |
| `float x=320 y=-80` | Floating topic: a child of the central topic drawn unconnected, offset by that many pixels from the central topic |
| `frame=f1` / `frame=f1 "Ideas"` | After `float`: a boundary around floating topics. Every floating topic in the same boundary carries the same `frame=` id (letters, digits, `-`, `_`, up to 32 characters); the title is written on the first one in the note only. A boundary of one topic is fine. Only floating topics use it; attached branches use `box` |

### Boundaries, summaries, callouts

| Marker | Meaning |
|---|---|
| `box` | Dashed frame around this node and its whole branch |
| `box=3` | Also takes in the next two siblings |
| `box "Phase 1"` | Frame with a title; combines with `=3`: `box=3 "Phase 1"` |
| `summary "Weekly sync on Mondays"` | Curly brace on the outer side of this branch, with the summary text after it. `<br>` for a line break; colored text is `<span style='color:#e03e3e'>text</span>` with **single** quotes |
| `summary=2 "Text"` | Stretches over the next sibling too. To summarize several siblings, put it on the first one |
| `sw=240` | After `summary`: width of the summary text |
| `summary-topic=2` | A summary with its own subtopics: put it on the item **right after** the siblings it covers. That item becomes the summary (drawn past the brace) and its children hang off it. The number is how many preceding siblings it covers |
| `summary-to=r1 "Text"` | Summary across branches: the brace runs from this node to the node marked `id=r1` (any branch, any level), covering both ends' branches and everything between them. One per node; `xsw=240` after it sets the text width. Older plugin versions show it as text |
| `callout "Text"` | Small always-visible bubble next to the node. `<br>` for a line break; colored text is `<span style='color:#e03e3e'>text</span>` with **single** quotes |
| `cc=yellow` | After `callout`: the bubble's fill, a color name or hex without `#` |

### Relationships

| Marker | Meaning |
|---|---|
| `id=r1` | Names this node so relationships can point to it. Letters, digits, `-`, `_`, up to 32 characters; one per node |
| `rel=r1` / `rel=r1 "depends on"` | Line from this node to the node with `id=r1` (by default a dashed line with an arrow at the end), optionally labeled. `<br>` for a line break in the label; the label can use inline formatting such as bold and colors (colors as `<span style='color: …'>` with single quotes, as in summaries). A node can have several |
| `id=_box1` | Names the `box` on this node, so a relationship can end at the boundary: `rel=_box1` on another node points to it. Written after the node's own `id=` and `rel=`; every `rel=` **after** it starts from the boundary instead of the node |
| `id=_frame1` | The same for the `frame=` around floating topics; written on the first topic in it |
| `id=_sum1` | The same for a plain `summary` on this node; `rel=_sum1` elsewhere points to the summary label, and any `rel=` after `id=_sum1` starts from it |
| `id=_xsum1` | The same for a cross-branch summary (`summary-to=`) written on this node |
| `c=40,-60` | After a `rel=`: a dragged curve control point (one control point) or a dragged right-angled (`line=elbow`) bend offset from the default midpoint (`x,0` or `0,y`) |
| `c1=…,… c2=…,…` | After a `rel=`: two control-point handles dragged by hand (relative to the centers of the start and end nodes; for a boundary, to the middle of the side facing the other end, slightly inside it) |
| `line=curve` / `straight` / `elbow` | After a `rel=`: shape of that line |
| `arrow=end` / `both` / `none` | After a `rel=`: arrowhead at the end, at both ends, or none |
| `stroke=dashed` / `solid` | After a `rel=`: dashed or solid line |
| `rc=red` / `rc=3b82f6` | After a `rel=`: line color, a color name (as for nodes) or a hex value; without it the line uses the default line color |

The plugin writes `c=`, `c1=` and `c2=` after you drag a line; you don't write them by hand. Without `line=`, `arrow=` or `stroke=` a line follows the defaults in the plugin settings; the plugin writes them only for a line set differently from the default.

Either end of a relationship can be a boundary. Number them `_box1`, `_box2`… and `_frame1`, `_frame2`… in the order you need them. A boundary that a line starts from needs its own `id=` too, since that's what separates its lines from the node's:

```markdown
- Design %%box=2 "Phase 1" id=r1 rel=r2 id=_box1 rel=_box2 "then"%%
- Build
- Test %%box "Phase 2" id=_box2%%
- Ship %%id=r2 rel=r1%%
```

Here the node Design and the node Ship point to each other, and a line labeled "then" runs from the boundary Phase 1 to the boundary Phase 2. On a node without a `box` (or `frame=`), `_box1` is an ordinary node id. Removing a boundary removes its lines.

Plugin versions before this feature read `_box1` as the node's own id: colors, folding and boundaries are unaffected, and the line is drawn to the boundary's first node. If that node also has its own `id=`, lines pointing to that id aren't drawn there, and editing the map in the old version can drop them.

Either end of a relationship can also be a plain summary (`_sum1`, `_sum2`…) or a cross-branch summary (`_xsum1`, `_xsum2`…). When one node carries links for several elements, the plugin writes them in order: node, `box`, `frame`, `summary`, `xsummary`:

```markdown
- Case A %%summary=2 "Pure resistive" id=_sum1 rel=r1 "applies"%%
- Case B
- Note %%id=r1 rel=_sum1%%
- Branch 1 %%summary-to=r2 "Across" id=_xsum1 rel=r1%%
- Branch 2 %%id=r2%%
```

On a node without a `summary` (or `summary-to=`), `_sum1` (or `_xsum1`) is an ordinary node id. Removing a summary removes its lines. Older plugin versions read `_sum1` / `_xsum1` as the node's own id and draw the line to that node instead (if that node also has its own `id=`, older versions only keep the last `id=`).

### Spaced review

| Marker | Meaning |
|---|---|
| `review` | Only this branch is in review (a whole map in review uses the `mindmap-review` frontmatter key instead) |
| `rv=k3j9x2` | A review card's id, generated by the plugin. Review progress follows it when you edit the text or move the node; remove it and the card starts over |

## Tables in nodes

A node with the `table` marker draws the first Markdown table in its note inside the node box. It's a standard GFM table; under a list item, indent it to the child level and leave a blank line between the item and the table. A node with only a table can have no text: `- %%table%%`.

```markdown
- Pricing %%table%%

	| Plan | Price |
	| --- | ---: |
	| Basic | 10 |
	| Pro | 30 |
	<!-- gogoga-table: {"w":[120,null]} -->
```

The `<!-- gogoga-table: {...} -->` line right under the table is [gogoga Table](https://github.com/JackWeiGogoga/gogoga-table)'s format. It stores what a GFM table can't hold: column widths, colors, merged cells and so on. It's an HTML comment, invisible elsewhere. Leave it out when writing by hand; deleting it only loses those styles, not the table's content.

## Node text

Obsidian's inline syntax works in node text:

- `**bold**`, `*italic*`, `~~strikethrough~~`, `<u>underline</u>`, `==highlight==`; the HTML forms `<strong>` / `<b>`, `<em>` / `<i>`, `<del>` / `<s>` and `<ins>` (without attributes) display as bold, italic, strikethrough and underline
- `[[Note]]` links, `[text](https://…)`, `#tags`, `$E=mc^2$` math
- `![[image.png|160]]` images (the number is the width), `![[clip.mp4|400]]` and `![[clip.mp3]]` players
- Colored text `<span style="color:#e03e3e">text</span>`, colored highlight `<mark style="background:#ffd43b99">text</mark>`, and Obsidian's `==🔴text==` (🔴🟠🟡🟢🔵🟣 or 🟥🟧🟨🟩🟦🟪)
- `<br>` for a line break inside a node; `&nbsp;` for leading or trailing spaces (Markdown drops them)

A few things at the start of the text get special display, but they're just characters:

- **Task box**: `[ ]` / `[x]` first shows a checkbox. `- [ ] Item` is a task in Obsidian too.
- **Icon markers**: emoji at the start (✅ ⏳ ❗ 1️⃣ and so on, plus custom symbols added in the settings) show as icons on the node. With a task box, the task box goes first: `[ ] ⭐ Item`.
- **Answer marker**: 🙈 by default. It can be changed in the settings to another emoji or 2–3 ASCII symbols (such as `::`, followed by a space). Nodes with it are hidden in recite mode. After a change, nodes already marked with 🙈 still count.

## What the plugin changes when it writes

- **Only the lines you changed.** Edit a node in the map and only that line (with its marker) changes in the file. Blank lines, indentation, list bullets, trailing spaces, line endings and your own comments stay byte for byte.
- **Renaming.** When the central topic is a level-1 heading that matches the file name, editing it in the map renames the note, and Obsidian updates links in other notes. If they already differ, nothing is linked; this can be turned off in the settings.
- **If an exact merge isn't possible**, the plugin falls back to writing the whole note in its own format: structure and content are the same, layout (blank lines, indentation) follows the plugin's style. This is rare.
- **Diagnostics (desktop).** If a save empties a note, removes more than 30% of it, or leaves signs of a broken merge, the plugin warns you and keeps a copy of the text before and after outside the vault (in `gogoga-diagnostics/` under Obsidian's app data folder). It stays on this computer: not uploaded, not synced.

## Data kept outside the note

None of this is written into notes. Deleting it doesn't affect a map's content or style, only the related state.

| Data | Where | If lost |
|---|---|---|
| Plugin settings | `data.json` in the plugin folder | Settings go back to defaults |
| View state: lock, expanded notes, hidden callouts | `state.json` in the plugin folder | Those toggles go back to defaults |
| Viewport (pan, zoom, selected node) | This device only, in the vault's browser storage; not synced | The map opens centered |
| Spaced review schedule | `review/` in the plugin folder, one `.json` per deck | Review progress starts over; the cards are still in the notes |

The plugin folder is `<vault>/.obsidian/plugins/gogoga-mindmap/` (or under your renamed config folder).

## Without the plugin

- **Obsidian Reading view**: a note with headings and lists; markers are invisible. A map in a code block shows as plain code.
- **GitHub, Typora and other Markdown editors**: the same outline. `%%…%%` isn't standard Markdown, so some editors show it as text.
- **XMind**: Markdown exported from XMind uses the same heading levels and opens directly; such a note also imports into XMind (markers like colors and boundaries don't carry over). The plugin can also open `.xmind` files directly; that's XMind's own format and outside this page.

## Full example

````markdown
---
mindmap: true
mindmap-structure: mindmap
mindmap-theme: rainbow
---

# Product launch

The launch plan for Q3.

## Goals
%%blue%%

- 10k sign-ups in the first month
- Press coverage in two outlets

## Timeline
%%green callout "Dates are tentative"%%

- Beta %%box "Phase 1"%%
	- Invite 200 users
	- Collect feedback
- Public release
	- Blog post
	- Newsletter

## Risks
%%red fold id=risk%%

- ❗ Payment provider review
	Approval can take up to three weeks.
- Server capacity
	> [!note]
	> - Load test in week 2
	> - Autoscaling as a fallback

## Owners
%%summary "Weekly sync on Mondays" rel=risk "watch risks"%%

- Alice: product
- Bob: engineering

## Next steps

1. Sign the contract
2. Hire a designer
3. Book the venue
````

To have an AI write mind maps for you, give it [`skills/gogoga-mindmap/SKILL.md`](../skills/gogoga-mindmap/SKILL.md), a condensed version of this page.
