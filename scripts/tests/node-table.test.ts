import assert from "node:assert/strict";
import test from "node:test";
import { History } from "../../src/history";
import { parseMarkdown, serializeMarkdown, unescapeNote } from "../../src/markdown";
import { addChild } from "../../src/model";
import { addTable, blankBeforeNodeTables, extractNoteTable, noteRest, noteTable, pastedTable, resolveNoteTableIndices, splitNoteTables, toggleTableMarkerAt, withoutTable, withTable } from "../../src/node-table";
import { capHash, captionLines } from "../../src/table/core/caption";
import { findTables } from "../../src/table/core/find";
import { setCell, setBg } from "../../src/table/core/ops";

const parse = (t: string) => parseMarkdown(t, { fallbackTitle: "" });

test("%%table%% 标记读写：列表项、标题都行，和别的标记并存", () => {
  const md = "# T\n\n## 价格\n%%table%%\n\n| 方案 | 月费 |\n| --- | --- |\n| 基础 | 10 |\n\n- 功能\n\t- 同步 %%red table%%\n\t\t\n\t\t| 平台 | 支持 |\n\t\t| --- | --- |\n\t\t| Mac | ✅ |\n";
  const doc = parse(md);
  const price = doc.root.children[0];
  assert.equal(price.table, true);
  assert.equal(price.text, "价格");
  const sync = doc.root.children[0].children[0].children[0];
  assert.equal(sync.text, "同步");
  assert.equal(sync.table, true);
  assert.equal(sync.color, "red");
  assert.equal(serializeMarkdown(doc), md);
});

test("备注里的表：找到、改格子写回，表格下面的注释跟着走，别的文字原样", () => {
  const note = "前面一句\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n后面一句";
  const nt = noteTable(note)!;
  assert.deepEqual(nt.table.cells, [["a", "b"], ["1", "2"]]);
  const next = setBg(setCell(nt.table, 1, 1, "3"), [{ r: 1, c: 0 }], "yellow");
  const out = withTable(note, next, true);
  assert.equal(out, '前面一句\n\n| a | b |\n| --- | --- |\n| 1 | 3 |\n<!-- gogoga-table: {"bg":{"A2":"yellow"}} -->\n\n后面一句');
  assert.equal(noteRest(out), "前面一句\n\n后面一句");
  assert.equal(withoutTable(out, true), "前面一句\n\n后面一句");
  // 再读回来，颜色还在
  assert.equal(noteTable(out)!.table.meta.bg?.A2, "yellow");
});

test("新加一张空表：放在备注前面；备注里有列表时包成标注块，表格在里面照样找得到", () => {
  assert.equal(addTable("", true), "|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |");
  assert.equal(addTable("说明", true), "|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n\n说明");
  const wrapped = addTable("- 一项", true);
  assert.ok(wrapped.startsWith("> [!note]"));
  assert.equal(noteTable(wrapped)!.table.cells.length, 3);
  assert.equal(noteRest(wrapped), "- 一项");
});

test("节点表格改完写回整篇：列表项下面缩进，读回来一字不差", () => {
  const doc = parse("# T\n\n- 根\n\t- 同步 %%table%%\n");
  const n = doc.root.children[0].children[0];
  n.note = addTable(n.note, true, 2, 2);
  const t = noteTable(n.note)!.table;
  n.note = withTable(n.note, setCell(setCell(t, 0, 0, "平台"), 1, 0, "Mac|Win"), true);
  const md = serializeMarkdown(doc);
  assert.equal(md, "# T\n\n- 根\n\t- 同步 %%table%%\n\t\t\n\t\t| 平台 |  |\n\t\t| --- | --- |\n\t\t| Mac\\|Win |  |\n");
  const back = parse(md).root.children[0].children[0];
  assert.deepEqual(noteTable(back.note)!.table.cells, [["平台", ""], ["Mac|Win", ""]]);
  assert.equal(serializeMarkdown(parse(md)), md);
});

test("列表项下面的节点表格前面空一行（没装表格插件时阅读视图才渲染）；读回来还是这个节点的表，再写一字不差", () => {
  // 0.46.0 写的没空行的，读进来照样认，写回补上空行
  const old = "# T\n\n- 同步 %%table%%\n\t| a | b |\n\t| --- | --- |\n- 下一项\n";
  const md = serializeMarkdown(parse(old));
  assert.equal(md, "# T\n\n- 同步 %%table%%\n\t\n\t| a | b |\n\t| --- | --- |\n- 下一项\n");
  const back = parse(md);
  assert.equal(back.root.children[0].note.startsWith("| a | b |"), true);
  assert.equal(back.root.children[1].text, "下一项");
  assert.equal(serializeMarkdown(back), md);
  // 没有 %%table%% 的照旧不加空行
  const plain = "# T\n\n- 备注里的表\n\t| a | b |\n\t| --- | --- |\n";
  assert.equal(serializeMarkdown(parse(plain)), plain);
});

test("保存时给 0.46.0 写的节点表格补空行：只动带 %%table%% 的列表项，代码块里的不动", () => {
  
  assert.equal(blankBeforeNodeTables("- 同步 %%red table%%\n\t| a |\n\t| --- |\n- 下"), "- 同步 %%red table%%\n\t\n\t| a |\n\t| --- |\n- 下");
  assert.equal(blankBeforeNodeTables("- 同步 %%table%%\n\n\t| a |"), "- 同步 %%table%%\n\n\t| a |");
  assert.equal(blankBeforeNodeTables("- 备注里的表\n\t| a |"), "- 备注里的表\n\t| a |");
  assert.equal(blankBeforeNodeTables("```\n- x %%table%%\n\t| a |\n```"), "```\n- x %%table%%\n\t| a |\n```");
});

test("表格的块标识（拷贝块链接时写在表格下面单独一行）不当备注显示，原文不动", () => {
  const T = "| a | b |\n| --- | --- |\n| 1 | 2 |";
  // 隔一个空行（拷贝块链接写的就是这种）
  assert.equal(noteRest(`${T}\n\n^nb-mwnorlte`), "");
  assert.equal(noteRest(`${T}\n\n^nb-mwnorlte\n\n后面一句`), "后面一句");
  // 紧贴表格
  assert.equal(noteRest(`${T}\n^tbl-1\n\n后面一句`), "后面一句");
  // 不挨着表格的 ^id 还是备注里的字
  assert.equal(noteRest(`${T}\n\n中间一句\n\n^p-1`), "中间一句\n\n^p-1");
  // 改表格写回：块标识留在原处
  const note = `${T}\n\n^nb-mwnorlte`;
  const nt = noteTable(note)!;
  assert.ok(withTable(note, nt.table, false).endsWith("\n\n^nb-mwnorlte"));
});

test("Markdown 里把光标所在的表格设为 / 取消节点表格：只改节点那一行", () => {
  const T = "  | a | b |\n  | --- | --- |\n  | 1 | 2 |";
  const src = `# 根\n- 甲\n\n${T}\n- 乙\n`;
  const r = toggleTableMarkerAt(src, 4);
  assert.deepEqual(r, { line: 1, text: "- 甲 %%table%%", on: true });
  // 已经是节点表格：去掉
  const src2 = `# 根\n- 甲 %%red fold table%% ^blk-1\n\n${T}\n`;
  assert.deepEqual(toggleTableMarkerAt(src2, 3), { line: 1, text: "- 甲 %%red fold%% ^blk-1", on: false });
  // 已有别的标记、行尾有块标识：加在标记里，块标识留在最后
  assert.deepEqual(toggleTableMarkerAt(`# 根\n- 甲 %%red%% ^blk-1\n\n${T}\n`, 5), { line: 1, text: "- 甲 %%red table%% ^blk-1", on: true });
  // 标题下面的表格
  const h = "# 根\n\n## 服务\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n";
  assert.deepEqual(toggleTableMarkerAt(h, 5), { line: 2, text: "## 服务 %%table%%", on: true });
  // 不在表格行上、在中心主题下的表格：不处理
  assert.equal(toggleTableMarkerAt(src, 1), null);
  assert.equal(toggleTableMarkerAt("# 根\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n", 3), null);
  // 改完再读：节点带上了表格
  const after = src.split("\n");
  after[1] = r!.text;
  assert.equal(toggleTableMarkerAt(after.join("\n"), 4)?.on, false);
});

test("粘贴的文字只是一张表格：认出来，带着列宽注释，去掉公共缩进；还有别的文字就不认", () => {
  const t = '| a | b |\n| --- | --- |\n| 1 | 2 |\n<!-- gogoga-table: {"w":[78]} -->';
  assert.equal(pastedTable(t), t);
  assert.equal(pastedTable(`\n\n${t}\n\n`), t);
  assert.equal(pastedTable(t.replace(/\n/g, "\r\n")), t);
  assert.equal(pastedTable(t.split("\n").map((l) => "\t\t" + l).join("\n")), t);
  assert.equal(pastedTable("| a | b |\n| --- | --- |"), "| a | b |\n| --- | --- |");
  assert.equal(pastedTable("前面一段\n\n" + t), null);
  assert.equal(pastedTable(t + "\n\n后面一段"), null);
  assert.equal(pastedTable(t + "\n\n" + t), null);
  assert.equal(pastedTable("| 只有一行 |"), null);
  assert.equal(pastedTable("- 甲\n\t- 乙"), null);
  assert.equal(pastedTable("a | b"), null);
});

test("extractNoteTable：单表提取后清空原备注并保留表格注释", () => {
  const T = '| 列一 | 列二 |\n| --- | --- |\n| 1 | 2 |\n<!-- gogoga-table: {"w":[90,140],"bg":{"A2":"yellow"}} -->';
  const r = extractNoteTable(T, 0, true)!;
  assert.equal(r.rest, "");
  assert.equal(r.table, T);
  assert.equal(noteTable(r.table)!.table.meta.bg?.A2, "yellow");
  assert.deepEqual(noteTable(r.table)!.table.meta.w, [90, 140]);
});

test("extractNoteTable：多张表精确提取指定张（含两张内容完全相同的表）", () => {
  const T1 = "| 表一 | 值 |\n| --- | --- |\n| A | 1 |";
  const T2 = '| 表二 | 值 |\n| --- | --- |\n| B | 2 |\n<!-- gogoga-table: {"w":[70,120]} -->';
  const note = `开头文字\n\n${T1}\n\n中间文字\n\n${T2}\n\n结尾文字`;

  const r2 = extractNoteTable(note, 1, false)!;
  assert.equal(r2.table, T2);
  assert.equal(r2.rest, `开头文字\n\n${T1}\n\n中间文字\n\n结尾文字`);

  const r1 = extractNoteTable(note, 0, false)!;
  assert.equal(r1.table, T1);
  assert.equal(r1.rest, `开头文字\n\n中间文字\n\n${T2}\n\n结尾文字`);

  // 两张完全相同的表：只删第二张，保留第一张
  const sameNote = `前\n\n${T1}\n\n中\n\n${T1}\n\n后`;
  const rSame = extractNoteTable(sameNote, 1, false)!;
  assert.equal(rSame.table, T1);
  assert.equal(rSame.rest, `前\n\n${T1}\n\n中\n\n后`);

  // 越界返回 null
  assert.equal(extractNoteTable(note, 2, false), null);
});

test("extractNoteTable：保留表标题、表注与注释且原备注收干净", () => {
  const title = "表 1 销售汇总";
  const capNote = "数据来源：财务部\n单位：万元";
  const T = `| 月份 | 金额 |\n| --- | --- |\n| 一月 | 10 |\n<!-- gogoga-table: {"w":[80,100],"title":"${capHash(title)}","note":"${capHash(capNote)}"} -->`;
  const note = `背景说明\n\n${title}\n\n${T}\n${capNote}\n\n后续结论`;
  const r = extractNoteTable(note, 0, false)!;
  assert.equal(r.rest, "背景说明\n\n后续结论");
  assert.equal(r.table, `${title}\n\n${T}\n${capNote}`);
  const extractedLines = r.table.split("\n");
  const blocks = findTables(extractedLines);
  assert.equal(blocks.length, 1);
  const caps = captionLines(extractedLines, blocks[0]);
  assert.equal(caps.title, 0);
  assert.equal(caps.note, 6);
  assert.equal(caps.noteEnd, 7);
});

test("extractNoteTable 与 splitNoteTables：列表嵌套表格及与顶格混合时序号一致、去缩进", () => {
  const nested = "\t| 嵌套 | 列 |\n\t| --- | --- |\n\t| 1 | 2 |";
  const top = "| 顶格 | 列 |\n| --- | --- |\n| 3 | 4 |";
  const md = `- 第一项\n\n${nested}\n\n中间段落\n\n${top}\n\n- 第二项\n\n${nested.replace("1", "5")}`;
  const parts = splitNoteTables(md, (n) => `<slot-${n}>`);
  const indices: number[] = [];
  for (const p of parts) {
    if ("table" in p) indices.push(p.index);
    else if (p.slots) for (const s of p.slots) indices.push(s.index);
  }
  assert.deepEqual(indices, [0, 1, 2]);

  const rNested = extractNoteTable(md, 0, true)!;
  assert.equal(rNested.table, "| 嵌套 | 列 |\n| --- | --- |\n| 1 | 2 |");
  assert.ok(rNested.rest.startsWith("> [!note]"));
  assert.ok(unescapeNote(rNested.rest).includes(top));
  assert.ok(!unescapeNote(rNested.rest).includes("| 1 | 2 |"));

  const rTop = extractNoteTable(md, 1, true)!;
  assert.equal(rTop.table, top);
  assert.ok(unescapeNote(rTop.rest).includes("| 1 | 2 |"));
  assert.ok(unescapeNote(rTop.rest).includes("| 5 | 2 |"));
  assert.ok(!unescapeNote(rTop.rest).includes("| 3 | 4 |"));
});

test("extractNoteTable：skipFirst 保护节点表格，且不改动无关代码块内的连续空行", () => {
  const nodeTb = "| 节点表 | B |\n| --- | --- |\n| 1 | 2 |";
  const extraTb = "| 备注表 | D |\n| --- | --- |\n| 3 | 4 |";
  const codeBlock = "```js\nconst a = 1;\n\n\nconst b = 2;\n```";
  const note = `${nodeTb}\n\n${codeBlock}\n\n${extraTb}\n\n尾注`;
  assert.equal(extractNoteTable(note, 0, false, false, true), null);
  const r = extractNoteTable(note, 1, false, false, true)!;
  assert.equal(r.table, extraTb);
  assert.equal(r.rest, `${nodeTb}\n\n${codeBlock}\n\n尾注`);
  assert.ok(r.rest.includes("const a = 1;\n\n\nconst b = 2;"));
});

test("resolveNoteTableIndices：覆盖弹窗全文、noteRest 卡片与过滤后的卡片", () => {
  const nodeTb = "| 节点表 | B |\n| --- | --- |\n| 1 | 2 |";
  const listTb = "\t| 列表表 | D |\n\t| --- | --- |\n\t| 3 | 4 |";
  const topTb = "| 顶格表 | F |\n| --- | --- |\n| 5 | 6 |";
  const full = `${nodeTb}\n\n- 项\n\n${listTb}\n\n说明\n\n${topTb}`;
  assert.deepEqual(resolveNoteTableIndices(full, full, true), [null, 1, 2]);
  assert.deepEqual(resolveNoteTableIndices(full, full, false), [0, 1, 2]);
  const rest = noteRest(full);
  assert.deepEqual(resolveNoteTableIndices(full, rest, true), [1, 2]);
  // 过滤后只剩列表里的那张表
  const filtered = `- 项\n\n${listTb}`;
  assert.deepEqual(resolveNoteTableIndices(full, filtered, true), [1]);
});

test("提取备注表格为表格子节点：写回往返无损且一步撤销/重做", () => {
  const T1 = "| 保留表 | 列 |\n| --- | --- |\n| 甲 | 1 |";
  const T2 = '| 移出表 | 列 |\n| --- | --- |\n| 乙 | 2 |\n<!-- gogoga-table: {"w":[80,120]} -->';
  const before = `# 根\n\n## 父节点\n\n${T1}\n\n中间说明\n\n${T2}\n`;
  const doc = parseMarkdown(before, { fallbackTitle: "" });
  const parent = doc.root.children[0];
  const r = extractNoteTable(parent.note, 1, parent.kind === "list")!;
  parent.note = r.rest;
  const child = addChild(parent, doc.style, "");
  child.note = r.table;
  child.table = true;
  const after = serializeMarkdown(doc);
  const back = parseMarkdown(after, { fallbackTitle: "" });
  const bp = back.root.children[0];
  assert.equal(bp.note, `${T1}\n\n中间说明`);
  assert.equal(bp.children.length, 1);
  assert.equal(bp.children[0].table, true);
  assert.equal(bp.children[0].text, "");
  assert.deepEqual(noteTable(bp.children[0].note)!.table.cells, [["移出表", "列"], ["乙", "2"]]);
  assert.deepEqual(noteTable(bp.children[0].note)!.table.meta.w, [80, 120]);

  const history = new History();
  history.push(before, after);
  const undone = history.undo(after);
  assert.ok(undone && "text" in undone);
  assert.equal(undone.text, before);
  const redone = history.redo(undone.text);
  assert.ok(redone && "text" in redone);
  assert.equal(redone.text, after);
});
