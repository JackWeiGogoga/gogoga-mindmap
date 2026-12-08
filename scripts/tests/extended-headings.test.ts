import { test } from "node:test";
import assert from "node:assert/strict";
import { convertLevelKind, normalizeKinds, parseMarkdown, serializeMarkdown } from "../../src/markdown";
import { addChild } from "../../src/model";
import { headingLimit, maxHeading } from "../../src/heading-limit";

// Extended Headings：开着时 7～N 个 # 也是标题；关着时照旧是普通文字（和 Obsidian 一致）
const src = "# 书\n\n## 一\n### 二\n#### 三\n##### 四\n###### 五\n####### 六\n######## 七\n- 列表\n";

function withMax<T>(n: number, fn: () => T): T {
  const old = headingLimit.get;
  headingLimit.get = () => n;
  try {
    return fn();
  } finally {
    headingLimit.get = old;
  }
}

test("关着：7 个 # 的行不是标题，原样留着", () => {
  const doc = parseMarkdown(src);
  let n = doc.root;
  for (let i = 0; i < 5; i++) n = n.children[0];
  assert.equal(n.text, "五");
  assert.equal(n.children.length, 1); // 只有列表项（####### 行进了备注）
  assert.match(n.note ?? "", /^####### 六\n######## 七$/);
  assert.match(serializeMarkdown(doc), /^####### 六\n######## 七$/m);
});

test("开到 12：H7、H8 是标题节点，原样写回", () => {
  withMax(12, () => {
    const doc = parseMarkdown(src);
    let n = doc.root;
    for (let i = 0; i < 7; i++) n = n.children[0];
    assert.equal(n.text, "七");
    assert.equal(n.kind, "heading");
    assert.equal(n.level, 8);
    assert.equal(n.children[0].text, "列表");
    assert.equal(serializeMarkdown(doc), src);
  });
});

test("最大级数 7：8 个 # 仍是文字", () => {
  withMax(7, () => {
    const doc = parseMarkdown(src);
    let n = doc.root;
    for (let i = 0; i < 6; i++) n = n.children[0];
    assert.equal(n.text, "六");
    assert.equal(n.level, 7);
    assert.ok(!n.children.some((c) => c.text === "七"));
    assert.equal(n.note, "######## 七");
  });
});

test("maxHeading 只认 6～12", () => {
  assert.equal(withMax(3, maxHeading), 6);
  assert.equal(withMax(13, maxHeading), 6);
  assert.equal(withMax(9, maxHeading), 9);
});

test("开着：H6 下新建子节点按设置写成 H7；关着写成列表", () => {
  const mk = () => parseMarkdown("# 书\n## 一\n### 二\n#### 三\n##### 四\n###### 五\n");
  const deep = (d: ReturnType<typeof mk>) => {
    let n = d.root;
    for (let i = 0; i < 5; i++) n = n.children[0];
    return n;
  };
  withMax(12, () => {
    const d = mk();
    d.style.maxHeadingLevel = 12;
    addChild(deep(d), d.style, "新");
    assert.match(serializeMarkdown(d), /^####### 新$/m);
  });
  const d = mk();
  d.style.maxHeadingLevel = 12;
  addChild(deep(d), d.style, "新");
  assert.match(serializeMarkdown(d), /^- 新$/m);
});

test("开着：H6 下的列表能整层转成 H7；关着不行", () => {
  const md = "# 书\n## 一\n### 二\n#### 三\n##### 四\n###### 五\n- 甲\n- 乙\n";
  const pick = (d: ReturnType<typeof parseMarkdown>) => {
    let n = d.root;
    for (let i = 0; i < 6; i++) n = n.children[0];
    return n;
  };
  const off = parseMarkdown(md);
  assert.equal(convertLevelKind(pick(off), "heading", off.style), false);
  withMax(12, () => {
    const d = parseMarkdown(md);
    assert.equal(convertLevelKind(pick(d), "heading", d.style), true);
    normalizeKinds(d);
    assert.match(serializeMarkdown(d), /^####### 甲\n####### 乙$/m);
  });
});
