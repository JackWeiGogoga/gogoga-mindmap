import { test } from "node:test";
import assert from "node:assert/strict";
import { History } from "../../src/history";
import { parseMarkdown, serializeMarkdown, unescapeNote } from "../../src/markdown";
import { moveImageWithin, putImage, takeImage } from "../../src/node-carry";
import { moveNoteText, moveTableNote, noteRest, noteTable } from "../../src/node-table";

test("拿掉节点里的一张图：前后的空格、换行收好", () => {
  assert.equal(takeImage("分支主题 2 ![[猫.png|160]]", "![[猫.png|160]]"), "分支主题 2");
  assert.equal(takeImage("![[猫.png]] 分支主题 2", "![[猫.png]]"), "分支主题 2");
  assert.equal(takeImage("上面<br>![[猫.png]]<br>下面", "![[猫.png]]"), "上面<br>下面");
  assert.equal(takeImage("前 ![[a.png]] 后", "![[a.png]]"), "前 后");
  assert.equal(takeImage("![[a.png]]<br>文字", "![[a.png]]"), "文字");
  assert.equal(takeImage("![[a.png]] ![[a.png]] 字", "![[a.png]]", 1), "![[a.png]] 字", "第二张同名的");
  assert.equal(takeImage("字", "![[a.png]]"), null);
  assert.equal(takeImage("![](https://x/a.png)", "![](https://x/a.png)"), "", "只有这张图：拿掉就空了");
});

test("放到文字上面、下面", () => {
  assert.equal(putImage("分支主题 1", "![[猫.png]]", "top"), "![[猫.png]] 分支主题 1");
  assert.equal(putImage("分支主题 1", "![[猫.png]]", "bottom"), "分支主题 1 ![[猫.png]]");
  assert.equal(putImage("", "![[猫.png]]", "top"), "![[猫.png]]");
  assert.equal(putImage("[ ] 事项", "![[a.png]]", "top"), "[ ] ![[a.png]] 事项", "任务框还在最前面");
  assert.equal(putImage("⭐ 重点", "![[a.png]]", "top"), "⭐ ![[a.png]] 重点", "标记还在最前面");
  assert.equal(putImage("段落 ^abc-1", "![[a.png]]", "bottom"), "段落 ![[a.png]] ^abc-1", "块标识留在最后");
  assert.equal(moveImageWithin("字 ![[a.png]]", "![[a.png]]", 0, "top"), "![[a.png]] 字");
  assert.equal(moveImageWithin("![[a.png]] 字", "![[a.png]]", 0, "bottom"), "字 ![[a.png]]");
});

test("表格挪到别的节点的备注里", () => {
  const T = "| a | b |\n| --- | --- |\n| 1 | 2 |\n<!-- gogoga-table: {\"w\":[80,null]} -->";
  const r = moveTableNote(T + "\n\n备注文字", false, "原来的备注", false)!;
  assert.ok(!noteTable(r.from), "原节点没表了");
  assert.match(r.from, /备注文字/);
  assert.ok(noteTable(r.to), "新节点有表");
  assert.ok(r.to.indexOf("gogoga-table") < r.to.indexOf("原来的备注"), "表在最前面，原来的备注接在后面");
  const r2 = moveTableNote(T, false, "", false)!;
  assert.equal(r2.from.trim(), "");
  assert.equal(moveTableNote("没有表", false, "", false), null);
});

test("拖备注图标移动备注：空目标、已有备注空一行追加、保留源和目标的 %%table%% 节点表格", () => {
  const T1 = '| a | b |\n| --- | --- |\n| 1 | 2 |\n<!-- gogoga-table: {"w":[80,null]} -->';
  const T2 = '| x | y |\n| --- | --- |\n| 9 | 8 |\n<!-- gogoga-table: {"bg":{"A2":"yellow"}} -->';

  // 1. 源普通备注 → 空目标
  const rEmpty = moveNoteText("源备注", false, true, "", true)!;
  assert.equal(rEmpty.from, "");
  assert.equal(rEmpty.to, "源备注");

  // 2. 源普通备注 → 目标已有备注（空一行追加）
  const rAppend = moveNoteText("第二段", false, true, "第一段", true)!;
  assert.equal(rAppend.from, "");
  assert.equal(rAppend.to, "第一段\n\n第二段");

  // 3. 源有 %%table%% 节点表格 + 注释 + 隔空行块标识 + 普通备注 → 只移普通备注，保留源节点表格与 ^id
  const srcWithTable = `${T1}\n\n^tbl-src\n\n源节点额外备注`;
  const rSrcTable = moveNoteText(srcWithTable, true, true, "目标原有备注", true)!;
  assert.equal(rSrcTable.from, `${T1}\n\n^tbl-src`);
  assert.equal(noteRest(rSrcTable.from), "");
  assert.equal(rSrcTable.to, "目标原有备注\n\n源节点额外备注");

  // 4. 源只有 %%table%% 节点表格（含隔空行块标识）：没有可移动备注，返回 null 不清空表格
  assert.equal(moveNoteText(`${T1}\n\n^tbl-only`, true, true, "", true), null);
  assert.equal(moveNoteText(T1, true, true, "目标", true), null);
  assert.equal(moveNoteText("   \n  ", false, true, "目标", true), null);

  // 5. 目标有 %%table%% 节点表格（列表节点下移入列表备注需包成 > [!note]）：往返解析保持双方表格完整
  const md = `# 标题\n\n- 源\n\t- 列表备注项\n- 目标 %%table%%\n\t\n\t${T2.replace(/\n/g, "\n\t")}\n`;
  const doc = parseMarkdown(md, { fallbackTitle: "" });
  const srcNode = doc.root.children[0];
  const dstNode = doc.root.children[1];
  srcNode.note = "- 列表备注项";
  const moved = moveNoteText(srcNode.note, false, true, dstNode.note, true)!;
  srcNode.note = moved.from;
  dstNode.note = moved.to;
  assert.ok(dstNode.note.startsWith("> [!note]"));
  const saved = serializeMarkdown(doc);
  const reparsed = parseMarkdown(saved, { fallbackTitle: "" });
  assert.equal(reparsed.root.children[0].note, "");
  assert.equal(reparsed.root.children[1].table, true);
  assert.equal(noteTable(reparsed.root.children[1].note)!.table.meta.bg?.A2, "yellow");
  assert.equal(noteRest(reparsed.root.children[1].note), "- 列表备注项");

  // 6. 目标有 %%table%% 节点表格且已有额外备注
  const rBoth = moveNoteText("新移入", false, false, `${T2}\n\n已有额外备注`, false)!;
  assert.equal(rBoth.from, "");
  assert.equal(rBoth.to, `${T2}\n\n已有额外备注\n\n新移入`);

  // 7. headingsOnly 模式下标题节点下的列表备注不包 > [!note]
  const rHeadingsOnly = moveNoteText("- 列表项", false, false, "开头", false, true, true)!;
  assert.equal(rHeadingsOnly.to, "开头\n\n- 列表项");
  assert.equal(unescapeNote(rHeadingsOnly.to), "开头\n\n- 列表项");

  // 8. 整次移动一步撤销 / 重做，同时恢复源节点与目标节点
  const before = "# 根\n\n- 甲\n\t源备注\n- 乙\n\t目标旧备注\n";
  const d = parseMarkdown(before, { fallbackTitle: "" });
  const a = d.root.children[0];
  const b = d.root.children[1];
  const res = moveNoteText(a.note, false, true, b.note, true)!;
  a.note = res.from;
  b.note = res.to;
  const after = serializeMarkdown(d);
  assert.match(after, /- 甲\n- 乙\n\t目标旧备注\n\n\t源备注\n/);
  const history = new History();
  history.push(before, after);
  const undone = history.undo(after);
  assert.ok(undone && "text" in undone);
  assert.equal(undone.text, before);
  const redone = history.redo(undone.text);
  assert.ok(redone && "text" in redone);
  assert.equal(redone.text, after);
});

test("拖走备注、删节点表格：代码块里连着的空行不动", () => {
  const code = "```\na\n\n\nb\n```";
  const note = `| a | b |\n| --- | --- |\n| 1 | 2 |\n\n${code}`;
  assert.equal(moveNoteText(note, true, true, "", true)!.to, code);
  assert.equal(noteRest(note), code);
});
