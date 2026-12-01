/** 单个节点的文字大小：%%fs=1.15%% */
import assert from "node:assert/strict";
import test from "node:test";
import { mergeLayout, NODEBAR_DEFAULT } from "../../src/bar-layout";
import { parseMarkdown, serializeMarkdown, splitMarker } from "../../src/markdown";
import { cloneTree } from "../../src/model";
import { FONT_SIZES } from "../../src/table/core/table";

test("五档都能存、能读；标题、列表、中心主题、自由主题、概要主题都行，写回一字不差", () => {
  for (const v of FONT_SIZES) {
    if (v === 1) continue;
    const src = `# 中心\n%%fs=${v}%%\n\n## 甲\n%%red w=240 fs=${v}%%\n\n- 一 %%fs=${v}%%\n- 二\n- 概要主题 %%fs=${v} summary-topic=2%%\n\n## 自由\n%%fs=${v} float x=10 y=20%%\n`;
    const doc = parseMarkdown(src, { fallbackTitle: "" });
    const [a, f] = doc.root.children;
    assert.deepEqual([doc.root, a, a.children[0], a.children[0].summary!.topic!, f].map((n) => n.textScale), [v, v, v, v, v]);
    assert.equal(a.children[1].textScale, undefined);
    assert.deepEqual([a.color, a.width, f.float], ["red", 240, { x: 10, y: 20 }]);
    assert.equal(serializeMarkdown(doc), src);
    assert.equal(cloneTree(a).textScale, v);
    assert.equal(cloneTree(a).children[0].textScale, v);
  }
});

test("手写的别的倍数也认；超出 0.5～3 或写法不对的不碰，整段留在文字里", () => {
  for (const [s, v] of [["fs=2", 2], ["fs=0.5", 0.5], ["fs=3", 3], ["FS=1.2", 1.2], ["blue fs=1.25 fold", 1.25]] as const) {
    const r = splitMarker(`甲 %%${s}%%`);
    assert.deepEqual([r.text, r.marker.textScale], ["甲", v], s);
  }
  for (const s of ["fs=0.4", "fs=3.1", "fs=9", "fs=0", "fs=", "fs=1.155", "fs=-1", "fs=12px", "fs=1.", "fs=big"]) {
    assert.deepEqual(splitMarker(`甲 %%${s}%%`), { text: `甲 %%${s}%%`, marker: { folded: false } }, s);
    const src = `# 中心\n\n- 甲 %%${s}%%\n- 乙\n`;
    assert.equal(serializeMarkdown(parseMarkdown(src, { fallbackTitle: "" })), src, s);
  }
});

test("浮动工具栏的按钮默认不显示；以前存过的清单也会多出来、也是关着的，别的不变", () => {
  assert.deepEqual(mergeLayout(undefined, NODEBAR_DEFAULT).find((x) => x.id === "fontSize"), { id: "fontSize", on: false });
  const old = ["trash", "!colors", "highlight", "child", "rel"];
  const l = mergeLayout(old, NODEBAR_DEFAULT);
  assert.deepEqual(l.find((x) => x.id === "fontSize"), { id: "fontSize", on: false });
  assert.deepEqual(l.filter((x) => ["trash", "colors", "highlight", "child", "rel"].includes(x.id)).map((x) => (x.on ? x.id : `!${x.id}`)), old);
  assert.equal(mergeLayout(["fontSize"], NODEBAR_DEFAULT)[0].on, true);
});
