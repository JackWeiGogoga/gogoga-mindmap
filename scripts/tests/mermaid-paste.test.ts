import assert from "node:assert/strict";
import test from "node:test";
import { MindMapCanvas } from "../../src/canvas";
import { parseClipboard, parseMarkdown, serializeMarkdown } from "../../src/markdown";
import { parseMermaidClipboard } from "../../src/mermaid-paste";
import { eachRelEnd, walkAll, type MindNode } from "../../src/model";

function clipboardCanvas(text: string) {
  const doc = parseMarkdown(text, { fallbackTitle: "根" });
  const selected = new Set<MindNode>();
  const canvas = Object.create(MindMapCanvas.prototype) as MindMapCanvas;
  Object.assign(canvas, {
    doc,
    selected,
    primary: doc.root,
    opts: { editable: true, copyPlain: () => false },
    select() {},
    render() {},
    notify() {},
  });
  return { canvas, doc };
}

function collectRelInfo(root: MindNode) {
  const anchors = new Set<string>();
  const rels: { from: string; to: string; label: string; stroke?: string; arrow?: string }[] = [];
  walkAll(root, (n) => {
    if (n.anchor) anchors.add(n.anchor);
    for (const r of n.rels ?? []) {
      rels.push({ from: n.text, to: r.to, label: r.label, stroke: r.stroke, arrow: r.arrow });
    }
  });
  return { anchors, rels };
}

function assertCleanRoundTrip(nodes: MindNode[]) {
  const doc = parseMarkdown("# 根\n", { fallbackTitle: "根" });
  doc.root.children = nodes.map((n) => {
    n.parent = doc.root;
    return n;
  });
  const md1 = serializeMarkdown(doc);
  for (const line of md1.split("\n")) {
    if (/^\s*-\s/.test(line)) {
      const m = line.match(/%%/g);
      assert.ok(!m || m.length === 2, `broken marker line: ${line}`);
    }
  }
  const doc2 = parseMarkdown(md1, { fallbackTitle: "根" });
  const md2 = serializeMarkdown(doc2);
  assert.equal(md2, md1, `round-trip mismatch:\n--- md1 ---\n${md1}\n--- md2 ---\n${md2}`);

  const before = collectRelInfo(doc.root);
  const after = collectRelInfo(doc2.root);
  assert.deepEqual(after.anchors, before.anchors);
  assert.deepEqual(after.rels, before.rels);
  for (const r of after.rels) {
    assert.ok(after.anchors.has(r.to), `dangling anchor: ${r.to}`);
  }
}

test("围栏代码块与裸代码识别，支持前置 %% 注释与 %%{init}%% 指令", () => {
  const backtick = "```mermaid\nmindmap\n  root((中心))\n    分支\n```";
  const tilde = "~~~MERMAID\nflowchart LR\n  A[开始] --> B[结束]\n~~~";
  const bareInit = [
    "%% 前置注释",
    "%%{init: {",
    '  "theme": "default"',
    "}}%%",
    "graph TD",
    "  A --> B",
  ].join("\n");
  const singleInit = '%%{init: {"theme": "base"}}%%\nmindmap\n  根\n    子';

  assert.equal(parseMermaidClipboard(backtick)?.[0].text, "中心");
  assert.equal(parseMermaidClipboard(tilde)?.[0].text, "开始");
  assert.equal(parseMermaidClipboard(tilde)?.[0].children[0].text, "结束");
  assert.equal(parseMermaidClipboard(bareInit)?.[0].text, "A");
  assert.equal(parseMermaidClipboard(bareInit)?.[0].children[0].text, "B");
  assert.equal(parseMermaidClipboard(singleInit)?.[0].children[0].text, "子");
});

test("非目标 Mermaid 类型、普通文本、Markdown 与表格返回 null 且不破坏既有 parseClipboard", () => {
  const rejected = [
    "```mermaid\nsequenceDiagram\n  A->>B: hello\n```",
    "gantt\n  title 计划\n  section S\n  任务 :a1, 2026-01-01, 2d",
    "erDiagram\n  USER ||--o{ ORDER : places",
    "classDiagram\n  class Animal",
    "pie title 分布\n  \"A\" : 40",
    "stateDiagram-v2\n  [*] --> Active",
    "gitGraph\n  commit",
    "```mermaid\nmindmap\n  A\n    B\n```\n附加说明文字",
    "```ts\nconst a = 1;\n```",
    "mindmap",
    "mindmap\n- 甲\n  - 乙",
    "mindmap\n第一行\n第二行",
    "graph\n第一段文字\n第二段文字",
    "# 标题\n\n- 列表一\n- 列表二",
    "| 列1 | 列2 |\n| --- | --- |\n| 1 | 2 |",
    "普通文本\n第二行",
  ];
  for (const input of rejected) {
    assert.equal(parseMermaidClipboard(input), null, `should reject:\n${input}`);
  }

  assert.deepEqual(parseClipboard("苹果\n香蕉").map((n) => n.text), ["苹果", "香蕉"]);
  assert.deepEqual(parseClipboard("# 标题\n## 子标题").map((n) => n.text), ["标题"]);
  assert.deepEqual(parseClipboard("```mermaid\nsequenceDiagram\nA->>B: hi\n```").length > 0, true);
});

test("mindmap：空格与 Tab 缩进、形状去壳不误伤括号、注释/图标/样式忽略、换行与 %% 清洗", () => {
  const src = [
    "mindmap",
    "  %% 顶层注释",
    "  root((产品规划))",
    "    ::icon(fa fa-book)",
    "    :::highlight",
    "    计划 (一期) %% 行内注释",
    "\t\tphase[\"方案(二期)<br>含 %% 符号\"]:::urgent",
    "\t\tmd[\"`第一行",
    "第二行`\"]",
    "    round(圆角节点)",
    "    stadium([跑道节点])",
    "    hex{{六边形}}",
    "    cloud)云朵(",
    "    bang))爆发((",
    "    doublecircle(((大圆)))",
    "    (A) 与 (B)",
    "    [[双链笔记]]",
    "    计划(一期)",
    "    \"`独立多行<br/>内容`\"",
  ].join("\n");

  const roots = parseClipboard(src);
  assert.equal(roots.length, 1);
  const root = roots[0];
  assert.equal(root.text, "产品规划");

  const kids = root.children;
  assert.deepEqual(kids.map((n) => n.text), [
    "计划 (一期)",
    "圆角节点",
    "跑道节点",
    "六边形",
    "云朵",
    "爆发",
    "大圆",
    "(A) 与 (B)",
    "[[双链笔记]]",
    "计划(一期)",
    "独立多行<br>内容",
  ]);
  assert.deepEqual(kids[0].children.map((n) => n.text), [
    "方案(二期)<br>含 % 符号",
    "第一行<br>第二行",
  ]);
  assertCleanRoundTrip(roots);
});

test("flowchart / graph：常见节点形状、引号文本、样式后缀、忽略语句与保留 classroom/stylesheet ID", () => {
  const src = [
    "flowchart LR",
    "  %% 样式与指令应当忽略",
    "  classDef hot fill:#f66",
    "  class A hot",
    "  style B fill:#0f0",
    "  linkStyle 0 stroke:#333",
    '  click A "https://example.com"',
    "  direction LR",
    "  accTitle: 示例图",
    "  accDescr {",
    "    多行说明",
    "  }",
    '  A["引号]含;和-->|符|与\\"转义\\""]:::hot --> B(圆角)',
    "  B --> C([跑道])",
    "  C --> D[[子程序]]",
    "  D --> E[(数据库)]",
    "  E --> F((圆形))",
    "  F --> G(((双圈)))",
    "  G --> H>旗形]",
    "  H --> I{判断}",
    "  I --> J{{六边}}",
    "  J --> K[/输入/]",
    "  K --> L[\\输出\\]",
    "  L --> M[/梯形\\]",
    "  M --> N[\\倒梯形/]",
    "  N --> api-gateway[网关节点]",
    "  api-gateway --> classroom[教室]",
    "  classroom --> stylesheet[样式表]",
  ].join("\n");

  const roots = parseClipboard(src);
  assert.equal(roots.length, 1);
  const chain: string[] = [];
  let cur: MindNode | undefined = roots[0];
  while (cur) {
    chain.push(cur.text);
    cur = cur.children[0];
  }
  assert.deepEqual(chain, [
    '引号]含;和-->|符|与"转义"',
    "圆角",
    "跑道",
    "子程序",
    "数据库",
    "圆形",
    "双圈",
    "旗形",
    "判断",
    "六边",
    "输入",
    "输出",
    "梯形",
    "倒梯形",
    "网关节点",
    "教室",
    "样式表",
  ]);
  assertCleanRoundTrip(roots);
});

test("flowchart：两种边标签、链式连线、& 扇出扇入、分号分隔、连线样式", () => {
  const src = [
    "graph TD",
    "  A[起点] -->|管道标签| B[中继] -- 行内标签 --> C[终点];",
    "  A & B2[备选] --> C2[汇合1] & C3[汇合2];",
    "  C --- D[无向];",
    "  C -.->|虚线| E[虚终点];",
    "  C -.- F[虚无向];",
    "  C ==> G[加粗];",
    "  C === H[加粗无向];",
    "  C <--> I[双向];",
    "  C <-.->|双向虚| J[双虚];",
    "  C <==> K[双粗];",
    "  C -. 行内虚 .-> L[虚二];",
    "  C == 行内粗 ==> M[粗二];",
  ].join("\n");

  const roots = parseClipboard(src);
  assert.deepEqual(roots.map((n) => n.text), ["起点", "备选"]);
  const start = roots[0];
  assert.equal(start.children[0].text, "管道标签：中继");
  assert.equal(start.children[0].children[0].text, "行内标签：终点");

  const allRels = roots.flatMap((r) => collectRelInfo(r).rels);
  const allAnchors = new Set(roots.flatMap((r) => [...collectRelInfo(r).anchors]));
  assert.ok(allRels.length >= 2, "扇入汇合边应转成关联线");
  for (const r of allRels) assert.ok(allAnchors.has(r.to));
  assert.equal(roots[1].rels?.length, 2);

  // 独立测试非树边保留虚线、双向、无向样式
  const styled = parseClipboard([
    "flowchart LR",
    "  S[源] --> T1[甲]",
    "  S --> T2[乙]",
    "  T1 -.->|异步| T2",
    "  T1 <-->|同步| S",
    "  T1 --- T2",
  ].join("\n"));
  const info = collectRelInfo(styled[0]);
  const asyncRel = info.rels.find((r) => r.label === "异步");
  const syncRel = info.rels.find((r) => r.label === "同步");
  const plainUndir = info.rels.find((r) => r.label === "" && r.arrow === "none");
  assert.equal(asyncRel?.stroke, "dashed");
  assert.equal(syncRel?.arrow, "both");
  assert.equal(plainUndir?.arrow, "none");
  assertCleanRoundTrip(styled);
});

test("flowchart：嵌套 subgraph、汇流边/跨分支边/回环边转 rel=、纯环不死循环、自环不崩溃", () => {
  const src = [
    "flowchart TD",
    "  Start([开始]) --> sg1",
    "  subgraph sg1 [执行阶段]",
    "    direction TB",
    "    subgraph inner [\"子步骤\"]",
    "      P1[分析] --> P2[设计]",
    "    end",
    "    A{评审} -->|通过| B[上线]",
    "    A -->|修改| C[返工]",
    "    B --> D[复盘]",
    "    C --> D",
    "    C -.->|重新提交| A",
    "    inner --> A",
    "  end",
    "  sg1 --> Done([完成])",
    "  D --> Done",
    "  B --> B",
  ].join("\n");

  const roots = parseClipboard(src);
  assert.deepEqual(roots.map((n) => n.text), ["开始", "完成"]);
  const start = roots[0];
  const sg1 = start.children[0];
  assert.equal(sg1.text, "执行阶段");
  assert.deepEqual(sg1.box, { span: 1, title: "" });

  const inner = sg1.children.find((n) => n.text === "子步骤");
  assert.ok(inner);
  assert.deepEqual(inner.box, { span: 1, title: "" });
  assert.equal(inner.children[0].text, "分析");
  assert.equal(inner.children[0].children[0].text, "设计");

  const rels = roots.flatMap((r) => collectRelInfo(r).rels);
  const anchors = new Set(roots.flatMap((r) => [...collectRelInfo(r).anchors]));
  const backEdge = rels.find((r) => r.label === "重新提交");
  assert.ok(backEdge);
  assert.equal(backEdge.stroke, "dashed");
  assert.ok(anchors.has(backEdge.to));
  assert.ok(sg1.rels?.length === 1, "subgraph 出边应转为关联线");
  assert.ok(rels.some((r) => r.from === "复盘"), "跨分支汇流边应转为关联线");
  assertCleanRoundTrip(roots);

  // 纯环不死循环且产生闭合 rel=
  const cycle = parseClipboard("flowchart LR\n  X[甲] --> Y[乙]\n  Y --> Z[丙]\n  Z -.->|回环| X");
  assert.equal(cycle.length, 1);
  assert.equal(cycle[0].text, "甲");
  assert.equal(cycle[0].children[0].text, "乙");
  assert.equal(cycle[0].children[0].children[0].text, "丙");
  const cycleRels = collectRelInfo(cycle[0]);
  assert.equal(cycleRels.rels.length, 1);
  assert.equal(cycleRels.rels[0].label, "回环");
  assert.equal(cycleRels.rels[0].stroke, "dashed");
  assert.equal(cycleRels.rels[0].to, cycle[0].anchor);
  assertCleanRoundTrip(cycle);
});

test("remapPastedAnchors：已有 r1 时重映射且不碰撞，连续粘贴两次各自独立", () => {
  const { canvas, doc } = clipboardCanvas("# 根\n- 原起点 %%rel=r1%%\n- 原终点 %%id=r1%%\n");
  const snippet = [
    "```mermaid",
    "flowchart TD",
    "  A[开始] --> B[步骤]",
    "  A --> C[分支]",
    "  B --> D[结束]",
    "  C --> D",
    "  D -.->|反馈| A",
    "```",
  ].join("\n");

  assert.ok(canvas.pasteText(snippet));
  assert.ok(canvas.pasteText(snippet));

  const seenAnchors = new Set<string>();
  const allTargets: string[] = [];
  eachRelEnd(doc.root, (h) => {
    if (h.anchor) {
      assert.ok(!seenAnchors.has(h.anchor), `duplicate anchor: ${h.anchor}`);
      seenAnchors.add(h.anchor);
    }
    for (const r of h.rels ?? []) allTargets.push(r.to);
  });
  for (const t of allTargets) {
    assert.ok(seenAnchors.has(t), `dangling rel target: ${t}`);
  }
  assert.equal(doc.root.children[1].anchor, "r1");
  assert.equal(doc.root.children[0].rels?.[0].to, "r1");
  assert.equal(seenAnchors.size, 5, "原 r1 + 两次粘贴各 2 个锚点");

  const md1 = serializeMarkdown(doc);
  const md2 = serializeMarkdown(parseMarkdown(md1, { fallbackTitle: "根" }));
  assert.equal(md2, md1);
});

test("flowchart：线上的文字两边不留空格、带名字的线、@{ } 写法的节点，一句都不丢", () => {
  const md = (body: string) => {
    const roots = parseMermaidClipboard("```mermaid\nflowchart LR\n" + body + "\n```");
    return roots && roots.map((r) => [r.text, r.children.map((c) => c.text.split("：").pop())]);
  };
  for (const link of ["A--文字-->B", "A==文字==>B", "A-.文字.->B", "A--文字---B", "A<--文字-->B", "A e1@--> B", "A e1@-- 文字 --> B", "A --x B", "A-.-xB", "A -. v1.o .-> B"]) {
    assert.deepEqual(md(link), [["A", ["B"]]], link);
  }
  assert.deepEqual(md("A--一-->B--二-->C"), [["A", ["B"]]]);
  assert.deepEqual(md('A@{ shape: rect, label: "甲, 乙" }\nA --> B@{ shape: circle }'), [["甲, 乙", ["B"]]]);
  assert.deepEqual(md("A@{\n  shape: rect\n  label: 甲\n}\nA e1@--> B\ne1@{ animate: true }"), [["甲", ["B"]]]);
  // 有连线却认不出来：不转，留给普通粘贴
  assert.equal(md("A --> B\nA -->"), null);
});
