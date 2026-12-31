import { test } from "node:test";
import assert from "node:assert/strict";
import { findBlockIndex, findMindmapBlocks, locateBlock, reconcileBlockSlots, replaceBlock } from "../../src/codeblock";

const host = `# 笔记

段落。

\`\`\`mindmap
# 根
## A
\`\`\`

中间文字

~~~mindmap
# 另一个
~~~

\`\`\`js
// 不是脑图
\`\`\`
`;

test("列出所有 mindmap 代码块（反引号与波浪号围栏）", () => {
  const blocks = findMindmapBlocks(host);
  assert.deepEqual(
    blocks.map((b) => [b.lineStart, b.lineEnd, b.inner]),
    [
      [4, 7, "# 根\n## A"],
      [11, 13, "# 另一个"],
    ],
  );
});

test("行号命中且内容一致时直接用；行号漂移时按内容找唯一块", () => {
  assert.deepEqual(locateBlock(host, { lineStart: 4, lineEnd: 7 }, "# 根\n## A\n"), { lineStart: 4, lineEnd: 7 });
  // 上文多了两行，行号过期
  const shifted = "新增\n行\n" + host;
  assert.deepEqual(locateBlock(shifted, { lineStart: 4, lineEnd: 7 }, "# 根\n## A"), { lineStart: 6, lineEnd: 9 });
  // 两个内容相同的块无法区分 → null
  const dup = host + "\n```mindmap\n# 根\n## A\n```\n";
  assert.equal(locateBlock(dup, null, "# 根\n## A"), null);
  // 但行号命中其中一个时可以
  assert.deepEqual(locateBlock(dup, { lineStart: 4, lineEnd: 7 }, "# 根\n## A"), { lineStart: 4, lineEnd: 7 });
  assert.equal(locateBlock(host, null, "不存在的内容"), null);
});

test("替换块内容，围栏和其余文本原样保留", () => {
  const next = replaceBlock(host, { lineStart: 4, lineEnd: 7 }, "# 根\n## A\n## B\n");
  assert.ok(next.includes("```mindmap\n# 根\n## A\n## B\n```\n\n中间文字"), next);
  assert.equal(findMindmapBlocks(next).length, 2);
  const emptied = replaceBlock(host, { lineStart: 11, lineEnd: 13 }, "");
  assert.ok(emptied.includes("~~~mindmap\n~~~"), emptied);
});

test("```gogoga-mindmap 也算脑图代码块，能定位和写回", () => {
  const text = "前文\n\n```gogoga-mindmap\n# 根\n- A\n```\n\n```mindmap-other\n# 不算\n```\n";
  const blocks = findMindmapBlocks(text);
  assert.deepEqual(blocks.map((b) => [b.lineStart, b.lineEnd, b.inner]), [[2, 5, "# 根\n- A"]]);
  const range = locateBlock(text, null, "# 根\n- A");
  assert.ok(range);
  assert.equal(replaceBlock(text, range, "# 根\n- B"), "前文\n\n```gogoga-mindmap\n# 根\n- B\n```\n\n```mindmap-other\n# 不算\n```\n");
});

test("findMindmapBlocks 跳过嵌套在其他围栏和行内反引号里的伪代码块，兼容 CRLF", () => {
  const nested = [
    "# 示例",
    "",
    "````markdown",
    "```mindmap",
    "# 假的",
    "```",
    "````",
    "",
    "```js",
    "const s = '```mindmap\\n# 假的\\n```';",
    "```",
    "",
    "行内 ```mindmap``` 不算围栏",
    "",
    "```mindmap",
    "# 真的",
    "- A",
    "```",
    "",
  ].join("\r\n");
  assert.deepEqual(findMindmapBlocks(nested), [{ lineStart: 14, lineEnd: 17, inner: "# 真的\n- A" }]);
});

test("findBlockIndex 按行号找出代码块序号", () => {
  const text = "# 同内容\n\n```mindmap\n# 前\n- X\n```\n\n```mindmap\n# 同\n- 甲\n```\n\n```mindmap\n# 同\n- 甲\n```\n";
  assert.equal(findBlockIndex(text, { lineStart: 2, lineEnd: 5 }), 0);
  assert.equal(findBlockIndex(text, { lineStart: 7, lineEnd: 10 }), 1);
  assert.equal(findBlockIndex(text, { lineStart: 12, lineEnd: 15 }), 2);
  // 闭围栏略有变化但开围栏和内容一致时仍能找到
  assert.equal(findBlockIndex(text, { lineStart: 7, lineEnd: 99 }, "# 同\n- 甲"), 1);
  assert.equal(findBlockIndex(text, { lineStart: 7, lineEnd: 99 }, "# 不同"), -1);
  assert.equal(findBlockIndex(text, { lineStart: 50, lineEnd: 53 }), -1);
});

test("locateBlock 加固：过期行号与同内容多块不写错块，内容不符不再盲接受", () => {
  // 前块增 5 行后：第 1 块滑到 12..15（原第 2 块行号），第 2 块在 17..20
  const shifted = [
    "# 同内容测试",
    "",
    "```mindmap",
    "# 前块",
    "- X",
    "- X1",
    "- X2",
    "- X3",
    "- X4",
    "- X5",
    "```",
    "",
    "```mindmap",
    "# 同模板",
    "- 甲",
    "```",
    "",
    "```mindmap",
    "# 同模板",
    "- 甲",
    "```",
    "",
  ].join("\n");
  // 带序号时命中各自真实位置
  assert.deepEqual(locateBlock(shifted, { lineStart: 12, lineEnd: 15, index: 2 }, "# 同模板\n- 甲"), { lineStart: 17, lineEnd: 20 });
  assert.deepEqual(locateBlock(shifted, { lineStart: 7, lineEnd: 10, index: 1 }, "# 同模板\n- 甲"), { lineStart: 12, lineEnd: 15 });
  // 没有序号且内容重复：拒绝写回
  assert.equal(locateBlock(shifted, { lineStart: 99, lineEnd: 102 }, "# 同模板\n- 甲"), null);
  // 行号处是 mindmap 块但内容对不上、且全文无匹配：不再盲接受
  assert.equal(locateBlock(shifted, { lineStart: 12, lineEnd: 15 }, "# 已被外部改掉"), null);
  // 序号指向的块内容不符（例如前文新插了一块）且全文内容重复：拒绝退回旧行号
  assert.equal(locateBlock(shifted, { lineStart: 12, lineEnd: 15, index: 0 }, "# 同模板\n- 甲"), null);
  // 序号被前插新块挤偏，但全文内容唯一时仍能定位
  const inserted = "```mindmap\n# 新插\n```\n\n" + host;
  assert.deepEqual(locateBlock(inserted, { lineStart: 4, lineEnd: 7, index: 0 }, "# 根\n## A"), { lineStart: 8, lineEnd: 11 });
  // 连续写回（lineEnd 过期）但序号与内容一致
  assert.deepEqual(locateBlock(host, { lineStart: 4, lineEnd: 99, index: 0 }, "# 根\n## A"), { lineStart: 4, lineEnd: 7 });
});

test("reconcileBlockSlots 在前块增删行、前插删块、原地改字、局部渲染与重排时对齐状态", () => {
  const s0 = { id: 0 }, s1 = { id: 1 }, s2 = { id: 2 };
  // 前块增删行：内容与序号未变，全部留在原位
  let got = reconcileBlockSlots(
    [
      { index: 0, lastSource: "A", state: s0 },
      { index: 1, lastSource: "B", state: s1 },
    ],
    ["A", "B"],
  );
  assert.equal(got.get(0), s0);
  assert.equal(got.get(1), s1);

  // 顶部插入同内容新块：原两个块按顺序顺移 +1
  got = reconcileBlockSlots(
    [
      { index: 0, lastSource: "D", state: s0 },
      { index: 1, lastSource: "D", state: s1 },
    ],
    ["NEW", "D", "D"],
  );
  assert.equal(got.get(0), undefined);
  assert.equal(got.get(1), s0);
  assert.equal(got.get(2), s1);

  // 中间插入新块：s0 留在 0，s1 移到 2
  got = reconcileBlockSlots(
    [
      { index: 0, lastSource: "A", state: s0 },
      { index: 1, lastSource: "B", state: s1 },
    ],
    ["A", "MID", "B"],
  );
  assert.equal(got.get(0), s0);
  assert.equal(got.get(1), undefined);
  assert.equal(got.get(2), s1);

  // 删掉顶部块：s1 移到 0，s2 移到 1，s0 丢弃
  got = reconcileBlockSlots(
    [
      { index: 0, lastSource: "A", state: s0 },
      { index: 1, lastSource: "B", state: s1 },
      { index: 2, lastSource: "C", state: s2 },
    ],
    ["B", "C"],
  );
  assert.equal(got.size, 2);
  assert.equal(got.get(0), s1);
  assert.equal(got.get(1), s2);

  // 原地修改某块文字：其它块锁在原位，被改的块也留在原序号
  got = reconcileBlockSlots(
    [
      { index: 0, lastSource: "A", state: s0 },
      { index: 1, lastSource: "D", state: s1 },
      { index: 2, lastSource: "D", state: s2 },
    ],
    ["A-edited", "D", "D"],
  );
  assert.equal(got.get(0), s0);
  assert.equal(got.get(1), s1);
  assert.equal(got.get(2), s2);

  // 局部已渲染状态（虚拟化长笔记只缓存了 0 和 2）
  got = reconcileBlockSlots(
    [
      { index: 0, lastSource: "A", state: s0 },
      { index: 2, lastSource: "C", state: s2 },
    ],
    ["A", "B", "C"],
  );
  assert.equal(got.get(0), s0);
  assert.equal(got.get(1), undefined);
  assert.equal(got.get(2), s2);

  // 两块交换顺序：状态跟着内容走
  got = reconcileBlockSlots(
    [
      { index: 0, lastSource: "A", state: s0 },
      { index: 1, lastSource: "B", state: s1 },
    ],
    ["B", "A"],
  );
  assert.equal(got.get(0), s1);
  assert.equal(got.get(1), s0);
});

// #26：代码块里补出来的中心主题被起了名字，要升格成一级标题写回，不然重画后变回「中心主题」
import { parseMarkdown, promoteRoot, serializeMarkdown } from "../../src/markdown";
const rename = (src: string, name: string) => {
  const d = parseMarkdown(src, { fallbackTitle: "" });
  d.root.text = name;
  const r = promoteRoot(d);
  return { r, out: serializeMarkdown(d) };
};

test("#26 只有列表：顶上补一行一级标题，列表不动", () => {
  const { r, out } = rename("- 甲\n- 乙\n", "我的主题");
  assert.equal(r, "ok");
  // 原文列表前没空行，写回沿用这个习惯
  assert.equal(out, "# 我的主题\n- 甲\n- 乙\n");
  assert.equal(parseMarkdown(out, { fallbackTitle: "" }).root.text, "我的主题");
});

test("#26 好几个一级标题：补上中心主题，原来的标题各降一级", () => {
  const { r, out } = rename("# 甲\n\n## 甲1\n\n# 乙\n\n- 乙1\n", "根");
  assert.equal(r, "ok");
  assert.equal(out, "# 根\n\n## 甲\n\n### 甲1\n\n## 乙\n\n- 乙1\n");
});

test("#26 都是二级标题：中心主题补成一级，二级的不用动", () => {
  const { r, out } = rename("## 甲\n\n## 乙\n", "根");
  assert.equal(r, "ok");
  assert.equal(out, "# 根\n\n## 甲\n\n## 乙\n");
});

test("#26 没起名字、本来就有一级标题：不动", () => {
  assert.equal(rename("- 甲\n", "").r, "noop");
  assert.equal(rename("- 甲\n", "  ").r, "noop");
  const { r, out } = rename("# 根\n\n- 甲\n", "新根");
  assert.equal(r, "noop");
  assert.equal(out, "# 新根\n\n- 甲\n");
});

test("#26 已经用到六级标题：存不下，不改", () => {
  const src = "# a\n\n## b\n\n### c\n\n#### d\n\n##### e\n\n###### f\n\n# g\n";
  const d = parseMarkdown(src, { fallbackTitle: "" });
  d.root.text = "根";
  assert.equal(promoteRoot(d), "full");
  assert.equal(d.rootFromHeading, false);
  d.root.text = "";
  assert.equal(serializeMarkdown(d), src);
});

test("#26 前面有 frontmatter：一级标题写在 frontmatter 后面", () => {
  const { out } = rename("---\nmindmap-structure: logic-right\n---\n- 甲\n", "根");
  assert.equal(out, "---\nmindmap-structure: logic-right\n---\n\n# 根\n- 甲\n");
});

test("前面的列表项那一行直接开了代码块：后面的脑图块照样找得到、写得回", () => {
  const block = "```mindmap\n# 根\n- A\n```\n";
  const hosts = {
    无序: "- ```bash\n  npm i\n  ```\n\n",
    有序: "1. ```js\n   x\n   ```\n\n",
    嵌套: "- 甲\n\t- ```bash\n\t  npm i\n\t  ```\n\n",
    两层标记: "- - ```bash\n    npm i\n    ```\n\n",
    波浪号: "* ~~~\n  x\n  ~~~\n\n",
    没闭合: "- ```bash\n  npm i\n\n",
    闭围栏没缩进: "- ```bash\n  npm i\n```\n\n",
    行内代码: "- ```npm i``` 安装\n\n",
    里面有脑图写法: "- ```md\n  ```mindmap\n  ```\n\n",
  };
  for (const [name, head] of Object.entries(hosts)) {
    const text = head + block;
    const line = head.split("\n").length - 1;
    assert.deepEqual(findMindmapBlocks(text), [{ lineStart: line, lineEnd: line + 3, inner: "# 根\n- A" }], name);
    assert.ok(replaceBlock(text, locateBlock(text, { lineStart: line, lineEnd: line + 3 }, "# 根\n- A")!, "# 根\n- A\n- B").includes("- A\n- B\n```"), name);
  }
  // 顶格的围栏里缩进很深的 ``` 不是闭围栏
  assert.equal(findMindmapBlocks("```md\n    ```\n```mindmap\n```\n").length, 0);
});
