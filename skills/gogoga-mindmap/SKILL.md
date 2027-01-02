---
name: gogoga-mindmap
description: Write mind maps for the gogoga Mind Map plugin for Obsidian. Use when the user asks to create, draft, or restructure a mind map, 思维导图 or 脑图 as an Obsidian note or as a mindmap code block inside a note, or to turn notes, an article, a book, a meeting or a plan into one. Covers which Markdown becomes nodes, the frontmatter keys for structure, theme and lines, and the %%…%% markers for color, folding, numbering, width, tables, boundaries, summaries, callouts, floating topics and relationships.
---

# gogoga Mind Map

The complete format reference is [docs/format.md](https://github.com/JackWeiGogoga/gogoga-mindmap/blob/main/docs/format.md); this file is the part you need to write maps.

The plugin has no file format of its own: a mind map is a plain Markdown note. Headings and list items are the nodes, and styling lives in Obsidian comments (`%%…%%`) that don't show in Reading view. Write the note, and it opens as a mind map.

## Where to write it

- **A mind map note**: a `.md` file with `mindmap: true` in its frontmatter. It opens as a map.
- **A map inside an ordinary note**: a fenced code block named `mindmap` (or `gogoga-mindmap`, which works the same) holding the same Markdown. It can have its own frontmatter at the top of the block.
- **An existing map shown in another note**: embed it like any note. `![[Map]]` shows the whole map read-only, `![[Map|80%]]` opens it at 80% zoom, and `![[Map#Heading]]` or `![[Map#^blockid]]` shows only that branch.

## What becomes a node

- The single `#` heading is the central topic. Write exactly one. Without one, the file name is used.
- `##` to `######` headings are the levels below it, in order. Don't skip levels.
- Below headings, nested list items (`-`) are deeper levels. Indent with one tab per level.
- A map can also be a plain nested list with no headings at all: first-level items are the main topics and the file name is the central topic. Good for outlines made of many short lines; use headings when nodes carry longer text.
- Numbered children: write list children as an ordered list (`1.` `2.` `3.`); the map shows the numbers. For heading children, put `num` in the parent's marker instead (see Markers).
- A plain paragraph right under a heading or list item is that node's **note** (shown behind a ≡ icon, not on the canvas). Under a list item, indent it to the item's child level.
- A note that itself contains list items or headings must be wrapped in a `> [!note]` callout, every line prefixed with `> `. Otherwise those lines turn into nodes. Always leave one blank line after the last `>` line, even when the next node follows right away: without it, Obsidian's Live Preview pulls the next list items into the callout.
- Keep node text short: a keyword or a short phrase. Put explanations in notes.

Good shape for most maps: `##` for main topics, `###` for subtopics, lists below that.

## Frontmatter

```yaml
---
mindmap: true
mindmap-structure: mindmap
mindmap-theme: rainbow
---
```

A `# comment` after a value is fine (as in YAML), but keep the values themselves plain: one word from the table below, no quotes needed (except `mindmap-background`: without quotes, YAML reads `#…` as a comment).

| Key | Values |
|---|---|
| `mindmap` | `true`. Only for a mind map note; not needed inside a code block |
| `mindmap-structure` | `logic-right` (default), `logic-left`, `brace-right`, `brace-left`, `mindmap` (left and right), `org-down`, `org-up`, `tree-right`, `timeline-h`, `timeline-h-alt`, `timeline-v-right`, `timeline-v-left`, `timeline-v-alt`, `timeline-v-both`, `fishbone-right`, `fishbone-left`, `table`, `table-top`, `panels` |
| `mindmap-theme` | `snow` (default), `rainbow`, `business`, `warm`, `mono`, `line`, `forest` |
| `mindmap-edge` | Line shape: `curve`, `elbow`, `straight`. Leave out to follow the theme |
| `mindmap-edge-dash` | `true` (dashed), `false` (solid). Leave out to follow the theme |
| `mindmap-edge-corner` | Corners of elbow lines: `sharp`, `round`. Leave out to follow the theme |
| `mindmap-background` | Canvas background for this map only, as a quoted hex color: `"#f7f5ef"`. Use a light color; dark mode gets a matching dark one. Leave out to follow the theme |
| `mindmap-height` | Code blocks only: fixed height in pixels, e.g. `300` |

Leave structure, theme, background and the edge keys out unless the user asks or the content clearly calls for one (`org-down` for hierarchies and org charts, `org-up` for an org chart that grows upward (subtopics above their parent), `logic-left` for a logic chart that grows to the left, `brace-right` / `brace-left` for a brace map (whole-to-parts breakdowns: laid out like a logic chart, each group of subtopics gathered by one curly brace), `mindmap` for a balanced overview with many main topics, a timeline for events in order, a fishbone for cause analysis, `table` for content that reads like a tree table: every topic is a cell, each level a column, no connecting lines; good for study notes such as a poem broken into author, background, line-by-line notes, `table-top` for the same table with the central topic and each main topic as a full-width title row and their content in columns below, which stays tall and narrow and wastes less width on long titles, `panels` for nested boxes: a topic with subtopics is a titled box, the rest are cards flowing down and then into the next column, no connecting lines; good when one topic has many items, such as a question bank). Timelines string the main topics along an arrowed axis in order: `timeline-h` is horizontal with every branch on one side, `timeline-h-alt` alternates above and below, `timeline-v-right` / `timeline-v-left` run vertically with branches to the right / left, `timeline-v-alt` alternates left and right, and `timeline-v-both` keeps every main topic on the axis with its children on both sides (first half right, rest left; mark the left ones `%%left%%` to choose, and the unmarked ones then go right). A fishbone (`fishbone-right`: head on the right, the classic layout; `fishbone-left`: head on the left) puts the problem in the central topic and the cause categories (for example the 6M: people, machines, materials, methods, measurement, environment) as main topics; their children are the concrete causes, and anything deeper is a sub-cause. Keep it to three levels below the head.

## Markers

One `%%…%%` comment per node holds all its markers, separated by spaces, for example `%%blue fold%%`.

- On a **heading**, put the comment on its own line right below the heading (a blank line between them is tolerated, but write it directly below).
- On a **list item**, put it at the end of the line: `- Item %%red%%`.

| Marker | Meaning |
|---|---|
| `red` `orange` `yellow` `green` `teal` `blue` `purple` `pink` `gray`, or a hex color without `#` like `a3e5a2` | Node color |
| `none` | No background (transparent node). Omit the color for the theme's default |
| `bc=blue` / `bc=3b82f6`, `bw=2`, `bs=solid` / `bs=dashed` / `bs=none` | Node border: color (name or hex without `#`, `none` not accepted), width in px (0.5–4; default 1.5), and style (`solid`, `dashed`, or `none`). `bs=none` removes the theme border and PDF++ outline and omits `bc=`/`bw=` |
| `fold` | Collapsed: children are hidden until clicked |
| `num` | Number this node's children (1. 2. 3.). Only needed when the children are headings; list children are numbered by writing them as an ordered list |
| `num=A` | Number the children in a style: `1`, `A` (A. B. C.), `a`, `I` (I. II. III.), `i`, or `1.1` (hierarchical 1 / 1.1 / 1.1.1 through every level below). Case matters. List children are still written as an ordered list `1.` `2.` `3.`; the style is only this marker on the parent |
| `w=240` | Fixed node width in pixels (60–4000); the text wraps. In a `table` or `table-top` map it sets the whole column, so write it on one cell per column |
| `fs=1.15` | Text size of this node only, as a multiple of the theme's size (0.5–3; the menu uses 0.75, 0.85, 1.15 and 1.3) |
| `img=side` | For a node with one image and some text, the image sits beside the text instead of above or below it: written before the text it goes on the left, after the text on the right |
| `left` / `right` | In the `mindmap` structure, pin a main topic to that side; in `timeline-v-both`, pin a child of a main topic |
| `up` / `down` | Place this branch above or below its parent in horizontal logic layouts (`logic-right`, `logic-left`, `brace-right`, `brace-left`, and inside the left/right branches of `mindmap`). Supports multiple siblings and nested subtrees. Ignored during layout (but kept in the note) in other structures or on direct children of a `mindmap` central topic |
| `layout=org-down` | This branch uses its own structure, different from the map's: `logic-right`, `logic-left`, `brace-right`, `brace-left`, `org-down`, `org-up`, `tree-right`, `timeline-h`, `timeline-h-alt`, `timeline-v-right`, `timeline-v-left`, `timeline-v-alt`, `timeline-v-both`, `fishbone`, `table`, `table-top`, `panels`. Use it for a mixed map, such as one main topic laid out as a timeline or a table. Topics inside a `table`, `table-top` or `panels` branch can't have their own `layout=`. Don't point a branch back toward its parent (`logic-left` or `brace-left` on a branch that sits to the right of its parent is ignored) |
| `table` | The node shows a table: the first Markdown table in its note (see below) |
| `progress` | The node sums up the task progress of every task below it (e.g. a node above several groups of tasks). Shown only when the user has the Task progress setting on; add it only when asked |
| `box` / `box=3` / `box "Title"` | Dashed frame around this node and its whole branch; `=3` also takes in the next two siblings |
| `summary "Text"` / `summary=2 "Text"` | Curly brace on the outer side of this node and its whole branch, with the summary text after it; `=2` stretches it over the next sibling too. To summarize several siblings, put it on the first one. `<br>` for a line break. `sw=240` after it sets the summary's width |
| `summary-to=r1 "Text"` | A summary across branches: the brace runs from this node to the node marked `id=r1`, which can be in another branch or at another level; everything between them is covered. Only when the nodes really don't share a parent; otherwise use `summary=N` |
| `summary-topic=2` | A summary that has its own subtopics: put it on an item written **right after** the siblings it sums up; the item becomes the summary (after the brace) and its children hang off it. `=2` is how many preceding siblings it covers. Use the plain `summary "Text"` when it's just a line |
| `callout "Text"` | Small always-visible bubble next to the node; `<br>` for a line break, add `cc=yellow` (a color name or hex) to fill it. Colored text inside is `<span style='color:#e03e3e'>text</span>` with **single** quotes |
| `hide` | Kept in the note but not shown in the map |
| `float x=320 y=-80` | Floating topic: a child of the central topic drawn unconnected, at that offset in pixels from the central topic |
| `frame=f1 "Title"` | After `float`: a boundary around one or more floating topics. Write the same `frame=f1` on every floating topic in it, and the title only on the first one. Attached branches use `box` instead |
| `id=r1` and `rel=r1 "Text"` | Relationship: a dashed arrow from the node with `rel=r1` to the node with `id=r1`. Pick any short id (letters, digits, `-`, `_`); one `id=` per node, several `rel=` allowed. The plugin may add `c=40,-60` or `c1=… c2=…` right after a `rel=` for a dragged curve or a dragged right-angled (`line=elbow`) bend offset; keep them if present, don't write them yourself. `line=curve`, `line=straight` or `line=elbow` after a `rel=` sets that line's shape, `arrow=both` or `arrow=none` its arrowheads (default: one at the end), `stroke=solid` makes it solid, and `rc=red` (a node color name or hex like `rc=3b82f6`) colors the line. In the label `<br>` is a line break; use single quotes inside HTML (`<span style='color: red'>`), never double quotes. Leave these out unless the user asks |
| `id=_box1`, `id=_frame1` | Lets a relationship end at a boundary instead of a node: `id=_box1` names the `box` on the same node, `id=_frame1` the `frame=` (on its first floating topic). Write it after the node's own `id=`/`rel=`. `rel=_box1` elsewhere points to the boundary, and any `rel=` after `id=_box1` starts from the boundary: `- Design %%box "Phase 1" id=_box1 rel=_box2%%` and `- Test %%box "Phase 2" id=_box2%%` join two boundaries. Use it only when the link is about the whole group |
| `id=_sum1`, `id=_xsum1` | Generated by the plugin for relationships connected to a plain summary (`summary`) or a cross-branch summary (`summary-to=`), written in order: node → `box` → `frame` → `summary` → `xsummary`. Keep them if present; don't write them yourself |
| `review` / `rv=k3j9x2` | Spaced review, written by the plugin: `review` puts just this branch into review (a whole map uses the `mindmap-review: <id>` frontmatter key), `rv=` is a card's id. Keep them if present; don't write them yourself |

Text inside a marker can't contain straight double quotes `"` or `%%`. Spaces at the start of a line in a summary, callout or relationship label are kept (plain spaces, not `&nbsp;`). A comment with any word the plugin doesn't know is treated as an ordinary comment and none of it applies, so spell markers exactly as above.

### Tables in nodes

A node with the `table` marker draws the first Markdown table of its note inside the node box. The table is a standard GFM table, optionally followed on the next line by a `<!-- gogoga-table: {...} -->` comment the plugin writes for widths, colors and the like (leave it out when writing by hand). Leave a blank line between the item and the table; under a list item, indent the table to the item's child level. A node that holds only a table can have no text: `- %%table%%`.

```markdown
- Pricing %%table%%

	| Plan | Price |
	| --- | ---: |
	| Basic | 10 |
	| Pro | 30 |
```

Use markers sparingly: color the main topics to tell branches apart, fold branches that are details, and add a callout or a summary only where it says something the nodes don't.

## Inside node text

Inline Markdown works: `**bold**`, `*italic*`, `~~strike~~`, `<u>underline</u>`, `==highlight==`, `[[Note]]` links, `[text](https://…)`, `#tags`, `$E=mc^2$` math, `![[image.png|160]]` images (the number is the width), `![[clip.mp4|400]]` video or `![[clip.mp3]]` audio players (the number is the video's width). `[ ]` / `[x]` at the start renders as a checkbox. Colored text is `<span style="color:#e03e3e">text</span>` and a colored highlighter is `<mark style="background:#ffd43b99">text</mark>`; both can wrap other inline formatting. Obsidian's colored highlights also work: `==🔴text==`, with one of 🔴 🟠 🟡 🟢 🔵 🟣 (or 🟥 🟧 🟨 🟩 🟦 🟪) right after the opening `==`. Markdown drops spaces at the start and end of a heading or list item, so write those as `&nbsp;`. Use `<br>` for a line break inside a node. Markers (priority, progress and so on) are emoji at the start of the text, such as ✅ ⏳ ❗ 1️⃣.

## Example: a mind map note

```markdown
---
mindmap: true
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
%%red fold%%

- ❗ Payment provider review
	Approval can take up to three weeks.
- Server capacity
	> [!note]
	> - Load test in week 2
	> - Autoscaling as a fallback

## Owners
%%summary "Weekly sync on Mondays"%%

- Alice: product
- Bob: engineering

## Next steps

1. Sign the contract
2. Hire a designer
3. Book the venue
```

## Example: a map inside a note

````markdown
```mindmap
---
mindmap-structure: org-down
---

# Team

## Design
- Research
- UI

## Engineering
- Frontend
- Backend
```
````

## Checklist before handing it over

- Exactly one `#` heading (none in a list-only map), no skipped heading levels, tabs for list indentation.
- Markers under headings are on their own line; markers on list items are at the end of the line. Every word in a marker is one the table above lists.
- Frontmatter values are the plain words from the table (`mindmap-background` in quotes).
- Notes containing lists or headings are wrapped in `> [!note]` and followed by a blank line.
- For a mind map note, `mindmap: true` is in the frontmatter.
