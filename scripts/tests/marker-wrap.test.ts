import assert from "node:assert/strict";
import test from "node:test";
import { EditorSelection, EditorState, type TransactionSpec } from "@codemirror/state";
import { dropMarkerText, markerGuards, markerWrapGuard, moveWrappedMarker } from "../../src/note-markers-core";

// zhiqiang 反馈：笔记里用工具栏（Editing Toolbar）把选到行尾的文字标红，写出「%%fold%% %%fold%%」。
// 选区带上了藏着的行尾标记，工具栏把它一起包进 <font>；标记保护又把原来的标记留着，就有了两份，里面那份脑图不认
const font = (t: string) =>
  t
    .split("\n")
    .map((l) => (l.trim() ? `<font color="#c0504d">${l}</font>` : l))
    .join("\n");
/** 和 Editing Toolbar 一样：取选中的原文，整段换成包好的 */
const wrapSel = (st: EditorState, userEvent?: string): EditorState => {
  const { from, to } = st.selection.main;
  return st.update({ changes: { from, to, insert: font(st.sliceDoc(from, to)) }, ...(userEvent ? { userEvent } : {}) }).state;
};
/** 藏标记时（小圆点、完全隐藏）挂的：标记保护 + 包格式修正 */
const hidden = (doc: string, from: number, to: number) =>
  EditorState.create({ doc, selection: EditorSelection.single(from, to), extensions: [markerWrapGuard(() => true), markerGuards(() => true)] });
/** 原样显示时只挂包格式修正 */
const shown = (doc: string, from: number, to: number) => EditorState.create({ doc, selection: EditorSelection.single(from, to), extensions: [markerWrapGuard(() => true)] });
const run = (st: EditorState, spec: TransactionSpec) => st.update(spec).state;

test("dropMarkerText：去掉包进去的标记，连同它前面的空白、包空了的格式", () => {
  assert.equal(dropMarkerText('<font color="#c0504d">理论基础 %%fold%%</font>', "%%fold%%"), '<font color="#c0504d">理论基础</font>');
  assert.equal(dropMarkerText('<font color="red">丁</font>\n<font color="red">%%blue fold%%</font>', "%%blue fold%%"), '<font color="red">丁</font>');
  assert.equal(dropMarkerText("**理论基础 %%fold%%**", "%%fold%%"), "**理论基础**");
  assert.equal(dropMarkerText("新的字 %%fold%%", "%%fold%%"), "新的字");
  assert.equal(dropMarkerText("没有标记", "%%fold%%"), null);
});

test("moveWrappedMarker：包在格式里的行尾标记挪到格式外面；不是脑图标记、本来就在外面的不动", () => {
  assert.equal(moveWrappedMarker('## <font color="red">理论基础 %%fold%%</font>'), '## <font color="red">理论基础</font> %%fold%%');
  assert.equal(moveWrappedMarker("- **甲 %%red fold%%**"), "- **甲** %%red fold%%");
  assert.equal(moveWrappedMarker("- ==甲 %%red fold%%=="), "- ==甲== %%red fold%%");
  assert.equal(moveWrappedMarker('- <font color="red">乙 %%fold%% ^b1</font>'), '- <font color="red">乙</font> %%fold%% ^b1');
  assert.equal(moveWrappedMarker('<font color="red">%%blue fold%%</font>'), "%%blue fold%%");
  assert.equal(moveWrappedMarker("- <b><i>甲 %%fold%%</i></b>"), "- <b><i>甲</i></b> %%fold%%");
  assert.equal(moveWrappedMarker("- 甲 %%fold%%"), null);
  assert.equal(moveWrappedMarker("- **甲 %%回头再改%%**"), null);
  assert.equal(moveWrappedMarker("- 甲 **粗**"), null);
});

test("藏标记时：标题选到行尾标字色（userEvent input）：标记只一份、在格式外面", () => {
  const doc = "## 理论基础 %%fold%%\n正文";
  for (const ev of ["input", "input.paste", undefined]) {
    const st = wrapSel(hidden(doc, 3, 16), ev);
    assert.equal(st.doc.toString(), '## <font color="#c0504d">理论基础</font> %%fold%%\n正文', String(ev));
  }
});

test("藏标记时：列表项颜色+折叠、带块编号的都对", () => {
  let st = wrapSel(hidden("- 甲 %%red fold%%", 2, 16), "input");
  assert.equal(st.doc.toString(), '- <font color="#c0504d">甲</font> %%red fold%%');
  st = wrapSel(hidden("- 乙 %%fold%% ^b1", 2, 16), "input");
  assert.equal(st.doc.toString(), '- <font color="#c0504d">乙</font> %%fold%% ^b1');
});

test("藏标记时：标题连同下面单独一行的标记一起选中标字色：标记行原样", () => {
  const doc = "## 丁\n%%blue fold%%\n\n正文";
  const st = wrapSel(hidden(doc, 3, 18), "input");
  assert.equal(st.doc.toString(), '## <font color="#c0504d">丁</font>\n%%blue fold%%\n\n正文');
});

test("藏标记时：跨两个列表项选中：每行标记都在格式外面（第二行的 - 也被包进去是 Editing Toolbar 自己按整行包的，不管）", () => {
  const doc = "- 甲 %%red fold%%\n- 乙 %%fold%%";
  const st = wrapSel(hidden(doc, 2, doc.length), "input");
  assert.equal(st.doc.toString(), '- <font color="#c0504d">甲</font> %%red fold%%\n<font color="#c0504d">- 乙</font> %%fold%%');
});

test("藏标记时：加粗命令在选区两头各插一次 **：标记挪到外面", () => {
  const st = run(hidden("## 理论基础 %%fold%%", 3, 16), { changes: [{ from: 3, insert: "**" }, { from: 16, insert: "**" }], userEvent: "input" });
  assert.equal(st.doc.toString(), "## **理论基础** %%fold%%");
});

test("藏标记时：选到行尾粘贴带同样标记的文字：不写出两份", () => {
  const st = run(hidden("- 甲 %%fold%%", 2, 12), { changes: { from: 2, to: 12, insert: "丙 %%fold%%" }, userEvent: "input.paste" });
  assert.equal(st.doc.toString(), "- 丙 %%fold%%");
});

test("原样显示：选到行尾标字色：标记挪到格式外面", () => {
  assert.equal(wrapSel(shown("## 理论基础 %%fold%%", 3, 16)).doc.toString(), '## <font color="#c0504d">理论基础</font> %%fold%%');
  assert.equal(wrapSel(shown("## 丁\n%%blue fold%%", 3, 18)).doc.toString(), '## <font color="#c0504d">丁</font>\n%%blue fold%%');
});

test("只选中看得见的字：照常包，不多改", () => {
  assert.equal(wrapSel(hidden("## 理论基础 %%fold%%", 3, 7), "input").doc.toString(), '## <font color="#c0504d">理论基础</font> %%fold%%');
});

test("撤销一次回到原样（修正和原改动是同一步）", async () => {
  const { history, undo } = await import("@codemirror/commands");
  let st = EditorState.create({ doc: "## 理论基础 %%fold%%", selection: EditorSelection.single(3, 16), extensions: [history(), markerWrapGuard(() => true), markerGuards(() => true)] });
  st = wrapSel(st, "input");
  let out = st;
  undo({ state: st, dispatch: (tr) => (out = tr.state) });
  assert.equal(out.doc.toString(), "## 理论基础 %%fold%%");
  // 原样显示时也一样：撤销回到选区包上格式之前，不会被修正又改回去
  let sh = EditorState.create({ doc: "## 理论基础 %%fold%%", selection: EditorSelection.single(3, 16), extensions: [history(), markerWrapGuard(() => true)] });
  sh = wrapSel(sh, "input");
  undo({ state: sh, dispatch: (tr) => (out = tr.state) });
  assert.equal(out.doc.toString(), "## 理论基础 %%fold%%");
});

test("不是脑图笔记（active 为假）：不管", () => {
  const st = EditorState.create({ doc: "## 理论基础 %%fold%%", selection: EditorSelection.single(3, 16), extensions: [markerWrapGuard(() => false)] });
  assert.equal(wrapSel(st, "input").doc.toString(), '## <font color="#c0504d">理论基础 %%fold%%</font>');
});
