import assert from "node:assert/strict";
import test from "node:test";
import {
  applyOriginalAfterExtract,
  buildExtractedDoc,
  buildExtractedFrontmatter,
  buildExtractedMarkdown,
  extractBranchProblem,
  formatExtractTargetPath,
  rebaseLinks,
  resolveUniqueFileName,
  suggestExtractFileName,
  validateExtractFileName,
} from "../../src/extract-branch";
import { frontmatterValue, parseMarkdown, serializeMarkdown } from "../../src/markdown";
import { createNode, eachRelEnd, findByPath, walkAll, type MindNode } from "../../src/model";

const parse = (src: string, fallback = "原导图") => parseMarkdown(src, { fallbackTitle: fallback });

test("文件名清洗：去掉行内格式、任务框、非法字符与首尾点号，空值退回默认名", () => {
  assert.equal(suggestExtractFileName("**==重点==** *分支* ~~旧~~ `code`", "未命名"), "重点 分支 旧 code");
  assert.equal(suggestExtractFileName('<span style="color:#e03e3e">红色</span>与<mark style="background:#ffd43b">黄底</mark>', "未命名"), "红色与黄底");
  assert.equal(suggestExtractFileName("[[笔记A|别名A]] 与 [网页](https://example.com) ![[图.png]]", "未命名"), "别名A 与 网页 图.png");
  assert.equal(suggestExtractFileName("[x] 🚩 第一行<br>第二行&nbsp;：a/b\\c:*?\"<>|#^[]", "未命名"), "第一行 第二行 ：a b c");
  assert.equal(suggestExtractFileName("...  / : * ?  ...", "未命名脑图"), "未命名脑图");
  assert.equal(suggestExtractFileName("$E=mc^2$ 与 _斜体_", "未命名"), "E=mc 2 与 斜体");
  assert.equal(suggestExtractFileName("a".repeat(150), "未命名").length, 120);
  // 首尾点号与空名校验
  assert.deepEqual(validateExtractFileName(""), { ok: false, reason: "empty" });
  assert.deepEqual(validateExtractFileName("   .md  "), { ok: false, reason: "empty" });
  assert.deepEqual(validateExtractFileName("..."), { ok: false, reason: "empty" });
  assert.deepEqual(validateExtractFileName("foo/bar"), { ok: false, reason: "invalidChars" });
  assert.deepEqual(validateExtractFileName(".hidden"), { ok: false, reason: "invalidChars" });
  assert.deepEqual(validateExtractFileName("trail."), { ok: false, reason: "invalidChars" });
  assert.deepEqual(validateExtractFileName("  有效名称.md "), { ok: true, name: "有效名称" });
  // 重名顺延编号，绝不覆盖
  const existing = new Set(["分支", "分支 1", "分支 2"]);
  assert.equal(resolveUniqueFileName("新分支", (n) => existing.has(n)), "新分支");
  assert.equal(resolveUniqueFileName("分支", (n) => existing.has(n)), "分支 3");
  assert.equal(formatExtractTargetPath("/", "分支"), "分支.md");
  assert.equal(formatExtractTargetPath("目录/子目录/", "分支"), "目录/子目录/分支.md");
});

test("不可拆分判定：只读/锁定、根节点、多选、概要主题、不支持宿主", () => {
  const doc = parse("# 根\n\n## 甲\n- 甲一\n- 甲二\n- 汇总 %%summary-topic=2%%\n\t- 细项\n## 乙\n");
  const root = doc.root;
  const a = root.children[0];
  const topic = a.children[0].summary!.topic!;
  assert.equal(extractBranchProblem({ editable: true, supported: false, selectedCount: 1, node: a }), "unsupported");
  assert.equal(extractBranchProblem({ editable: false, supported: true, selectedCount: 1, node: a }), "readonly");
  assert.equal(extractBranchProblem({ editable: true, locked: true, supported: true, selectedCount: 1, node: a }), "readonly");
  assert.equal(extractBranchProblem({ editable: true, supported: true, selectedCount: 2, node: a }), "multi");
  assert.equal(extractBranchProblem({ editable: true, supported: true, selectedCount: 1, node: root }), "root");
  assert.equal(extractBranchProblem({ editable: true, supported: true, selectedCount: 1, node: topic }), "summaryTopic");
  assert.equal(extractBranchProblem({ editable: true, supported: true, selectedCount: 1, node: a }), null);
});

test("视觉 frontmatter 白名单继承：不抄无关用户属性与非视觉字段，分支自带 layout 优先", () => {
  const sourceFm = [
    "---",
    "mindmap: true",
    "mindmap-theme: rainbow",
    "mindmap-structure: logic-right",
    'mindmap-background: "#f7f5ef"',
    "mindmap-edge: straight",
    "mindmap-edge-dash: true",
    "mindmap-edge-corner: sharp",
    "mindmap-review: deck123",
    "mindmap-height: 420",
    "mindmap-plugin: basic",
    "tags: [foo, bar]",
    "aliases: [别名]",
    "author: someone",
    "custom_prop: secret",
    "---",
  ].join("\n");

  const fm = buildExtractedFrontmatter({
    sourceFrontmatter: sourceFm,
    listIcon: "lucide:network",
    branchLayout: "fishbone",
  });
  assert.equal(frontmatterValue(fm, "mindmap"), "true");
  assert.equal(frontmatterValue(fm, "icon"), "lucide:network");
  assert.equal(frontmatterValue(fm, "mindmap-theme"), "rainbow");
  assert.equal(frontmatterValue(fm, "mindmap-structure"), "fishbone-right");
  assert.equal(frontmatterValue(fm, "mindmap-background"), "#f7f5ef");
  assert.match(fm, /mindmap-background: "#f7f5ef"/);
  assert.equal(frontmatterValue(fm, "mindmap-edge"), "straight");
  assert.equal(frontmatterValue(fm, "mindmap-edge-dash"), "true");
  assert.equal(frontmatterValue(fm, "mindmap-edge-corner"), "sharp");
  for (const forbidden of ["mindmap-review", "mindmap-height", "mindmap-plugin", "tags", "aliases", "author", "custom_prop"]) {
    assert.equal(frontmatterValue(fm, forbidden), null, `不应继承 ${forbidden}`);
  }

  // listIcon 为空时不写 icon
  const noIcon = buildExtractedFrontmatter({ sourceFrontmatter: "---\nmindmap: true\n---", listIcon: "" });
  assert.equal(frontmatterValue(noIcon, "icon"), null);
});

test("标题写法：升为 H1，子树按 normalizeKinds + maxHeadingLevel 重排并完整保留内容", () => {
  const src = [
    "---",
    "mindmap: true",
    "mindmap-theme: business",
    "tags: [keep-out]",
    "---",
    "",
    "# 总图",
    "",
    "## 主分支",
    '%%blue bc=red bw=2 bs=dashed w=280 fs=1.15 callout "提醒" cc=yellow img=side layout=org-down%%',
    "",
    "分支备注内容",
    "",
    "### 二层",
    '- 子一 %%green fold rel=r1 "内部" c1=10,-20 c2=-10,-20 line=straight arrow=both stroke=solid rc=purple%%',
    "\t- 深一",
    "\t\t- 深二",
    '- 子二 %%id=r1 box "框标题"%%',
    '- 子三 %%summary-topic=2%%',
    "\t- 概要子项",
    "",
    "### 表节点 %%table%%",
    "",
    "| 列1 | 列2 |",
    "| --- | --- |",
    "| 值1 | 值2 |",
    "",
    "#### 三层",
    "- 叶子",
    "",
    "## 另一分支",
    "",
  ].join("\n");
  const doc = parse(src);
  const target = doc.root.children[0];
  const md = buildExtractedMarkdown({
    node: target,
    sourceFrontmatter: doc.frontmatter,
    fileName: "主分支",
    listIcon: "lucide:mindmap-tree",
    newMapFormat: "heading",
    style: { maxHeadingLevel: 3, indent: "\t" },
  });

  const back = parse(md, "主分支");
  assert.equal(back.rootFromHeading, true);
  assert.equal(back.root.level, 1);
  assert.equal(back.root.text, "主分支");
  assert.equal(back.root.color, "blue");
  assert.equal(back.root.borderColor, "red");
  assert.equal(back.root.borderWidth, 2);
  assert.equal(back.root.borderStyle, "dashed");
  assert.equal(back.root.width, 280);
  assert.equal(back.root.textScale, 1.15);
  assert.equal(back.root.imgSide, true);
  assert.equal(back.root.callout, "提醒");
  assert.equal(back.root.calloutColor, "yellow");
  assert.equal(back.root.note, "分支备注内容");
  assert.equal(back.root.layout, undefined, "layout 已升格进 frontmatter");
  assert.equal(frontmatterValue(back.frontmatter, "mindmap-structure"), "org-down");
  assert.equal(frontmatterValue(back.frontmatter, "mindmap-theme"), "business");
  assert.equal(frontmatterValue(back.frontmatter, "tags"), null);

  // 原 H3 升为 H2，原 H4 升为 H3
  assert.equal(back.root.children[0].kind, "heading");
  assert.equal(back.root.children[0].level, 2);
  assert.equal(back.root.children[0].text, "二层");
  const level2 = back.root.children[0];
  assert.equal(level2.children[0].kind, "heading", "maxHeadingLevel=3 时 H2 下列表升为 H3");
  assert.equal(level2.children[0].level, 3);
  assert.equal(level2.children[0].folded, true);
  assert.equal(level2.children[0].color, "green");
  assert.equal(level2.children[0].children[0].kind, "list", "超过 maxHeadingLevel 的保持列表");
  assert.deepEqual(level2.children[0].rels, [
    {
      to: "r1",
      label: "内部",
      c1: { x: 10, y: -20 },
      c2: { x: -10, y: -20 },
      shape: "straight",
      arrow: "both",
      stroke: "solid",
      color: "purple",
    },
  ]);
  assert.equal(level2.children[1].anchor, "r1");
  assert.equal(level2.children[1].box?.title, "框标题");
  assert.equal(level2.children[0].summary?.topic?.text, "子三");
  assert.equal(level2.children[0].summary?.topic?.children[0].text, "概要子项");
  const tableNode = back.root.children[1];
  assert.equal(tableNode.table, true);
  assert.match(tableNode.note, /\| 列1 \| 列2 \|/);
  assert.equal(tableNode.children[0].kind, "heading", "H2 下原 H4 升为 H3");
  assert.equal(tableNode.children[0].level, 3);
  assert.equal(tableNode.children[0].text, "三层");
  assert.equal(tableNode.children[0].children[0].kind, "list");
  assert.equal(tableNode.children[0].children[0].text, "叶子");
});

test("标题写法：列表节点末尾 # 会转义，避免解析成收尾记号", () => {
  const doc = parse("# 总图\n\n- 专题 #\n\t- 子项\n");
  const target = doc.root.children[0];
  const md = buildExtractedMarkdown({
    node: target,
    sourceFrontmatter: "",
    fileName: "专题",
    listIcon: "",
    newMapFormat: "heading",
  });
  const back = parse(md, "专题");
  assert.equal(back.rootFromHeading, true);
  assert.equal(back.root.text, "专题 \\#");
  assert.equal(back.root.children[0].text, "子项");
});

test("列表写法：无标记且与文件名一致时纯列表作图（保留备注）；带标记或改名时用 H1 保留根节点信息", () => {
  // 场景 A：无标记 + 文件名一致
  const plainDoc = parse("# 总图\n\n## 计划\n\n这是根备注\n\n### 阶段一\n- 任务一\n");
  const plainMd = buildExtractedMarkdown({
    node: plainDoc.root.children[0],
    sourceFrontmatter: plainDoc.frontmatter,
    fileName: "计划",
    listIcon: "lucide:mindmap-tree",
    newMapFormat: "list",
  });
  assert.doesNotMatch(plainMd, /^# /m);
  const plainBack = parse(plainMd, "计划");
  assert.equal(plainBack.rootFromHeading, false);
  assert.equal(plainBack.root.text, "计划");
  assert.equal(plainBack.root.note, "这是根备注");
  assert.equal(plainBack.root.children[0].kind, "list");
  assert.equal(plainBack.root.children[0].text, "阶段一");
  assert.equal(plainBack.root.children[0].children[0].text, "任务一");

  // 场景 B：带颜色、图标、备注、节点表格 -> 用 H1 保留根节点样式与表格，子节点全部转列表
  const richDoc = parse(
    [
      "---",
      "mindmap: true",
      "---",
      "",
      "- ⭐ 重点 %%orange w=240 table%%",
      "",
      "\t| A | B |",
      "\t| - | - |",
      "\t| 1 | 2 |",
      "\t- 子节点",
      "\t\t- 孙节点",
    ].join("\n"),
  );
  const richMd = buildExtractedMarkdown({
    node: richDoc.root.children[0],
    sourceFrontmatter: richDoc.frontmatter,
    fileName: "重点",
    listIcon: "lucide:mindmap-tree",
    newMapFormat: "list",
  });
  assert.match(richMd, /^# ⭐ 重点$/m);
  const richBack = parse(richMd, "重点");
  assert.equal(richBack.rootFromHeading, true);
  assert.equal(richBack.root.text, "⭐ 重点");
  assert.equal(richBack.root.color, "orange");
  assert.equal(richBack.root.width, 240);
  assert.equal(richBack.root.table, true);
  assert.match(richBack.root.note, /\| A \| B \|/);
  assert.equal(richBack.root.children[0].kind, "list");
  assert.equal(richBack.root.children[0].children[0].kind, "list");

  // 场景 C：普通节点但文件名被用户改名 -> 用 H1 保留原节点标题
  const renamedMd = buildExtractedMarkdown({
    node: plainDoc.root.children[0],
    sourceFrontmatter: plainDoc.frontmatter,
    fileName: "自定义文件名",
    listIcon: "",
    newMapFormat: "list",
  });
  const renamedBack = parse(renamedMd, "自定义文件名");
  assert.equal(renamedBack.rootFromHeading, true);
  assert.equal(renamedBack.root.text, "计划");
  assert.equal(renamedBack.root.children[0].kind, "list");
});

test("关联线与跨级概要：子树内保留、跨边界双边剥离无悬空", () => {
  const src = [
    "---",
    "mindmap: true",
    "---",
    "",
    "# 总图",
    "",
    '- 分支A %%rel=in1 rel=ext1 id=rootIn%%',
    '\t- A1 %%id=in1 rel=rootIn rel=ext1 rel=in2 "子间"%%',
    '\t- A2 %%id=in2 summary-to=ext2 "跨出"%%',
    '\t- A3 %%id=fromExt%%',
    '\t- A4 %%box id=_box1 rel=in2 rel=ext1%%',
    '- 分支B %%id=ext1 rel=fromExt rel=_box1%%',
    '- 分支C %%id=ext2%%',
  ].join("\n");
  const doc = parse(src);
  const branchA = doc.root.children[0];
  const extracted = buildExtractedDoc({
    node: branchA,
    sourceFrontmatter: doc.frontmatter,
    fileName: "分支A",
    listIcon: "",
    newMapFormat: "heading",
  });

  // 新图中：root->A1, A1->root, A1->A2, box->A2 保留；所有跨边界 rel 与 xsummary 剥离，fromExt/ext* 清除
  const extRels: string[] = [];
  const extAnchors = new Set<string>();
  const extXsums: string[] = [];
  eachRelEnd(extracted.root, (h, end) => {
    if (h.anchor) extAnchors.add(h.anchor);
    for (const r of h.rels ?? []) extRels.push(r.to);
    if (end.kind === "node" && end.node.xsummary) extXsums.push(end.node.xsummary.to);
  });
  for (const to of extRels) assert.ok(extAnchors.has(to), `新图存在悬空 rel=${to}`);
  assert.deepEqual(extRels.sort(), ["in1", "in2", "in2", "rootIn"]);
  assert.deepEqual(extXsums, []);
  assert.equal(extAnchors.has("fromExt"), false, "无引用的 id=fromExt 应清理");
  assert.equal(extAnchors.has("ext1"), false);
  assert.equal(extAnchors.has("ext2"), false);

  // 原图：替换为引用 -> 保留分支A本身的 rel=ext1 和分支B的 id=ext1；剥离指向被拆出子树的 rel=fromExt / rel=_box1 与孤立 id
  const replaceDoc = parse(src);
  const repA = replaceDoc.root.children[0];
  const rep = applyOriginalAfterExtract(replaceDoc, repA, "replace", "[[分支A]]");
  assert.equal(rep.changed, true);
  assert.equal(rep.nextSelected, repA);
  assert.equal(repA.text, "[[分支A]]");
  assert.equal(repA.children.length, 0);
  const origAnchors = new Set<string>();
  const origRels: string[] = [];
  eachRelEnd(replaceDoc.root, (h) => {
    if (h.anchor) origAnchors.add(h.anchor);
    for (const r of h.rels ?? []) origRels.push(r.to);
  });
  for (const to of origRels) assert.ok(origAnchors.has(to), `原图(replace)存在悬空 rel=${to}`);
  assert.deepEqual(origRels, ["ext1"]);
  assert.equal(origAnchors.has("fromExt"), false);
  assert.equal(origAnchors.has("_box1"), false);
  assert.equal(origAnchors.has("rootIn"), false);

  // 原图：删除分支 -> 两边指向分支A及其子树的线全清
  const delDoc = parse(src);
  const delA = delDoc.root.children[0];
  applyOriginalAfterExtract(delDoc, delA, "delete", "[[分支A]]");
  const delAnchors = new Set<string>();
  const delRels: string[] = [];
  eachRelEnd(delDoc.root, (h) => {
    if (h.anchor) delAnchors.add(h.anchor);
    for (const r of h.rels ?? []) delRels.push(r.to);
  });
  assert.deepEqual(delRels, []);
  assert.equal(delAnchors.size, 0);
});

test("新根节点不适用标记清理：保留 hiddenFirst 丢弃 hiddenAfter、float、frame、side、box、summary、fold、topicSpan、review、blockId", () => {
  const root = createNode({ parent: null, kind: "heading", level: 1, text: "总图" });
  const target = createNode({
    parent: root,
    kind: "list",
    text: "待拆",
    side: "left",
    float: { x: 120, y: -40 },
    frame: { id: "f1", title: "自由框" },
    box: { span: 2, title: "外框" },
    summary: { span: 2, text: "概要" },
    xsummary: { to: "ext", text: "跨概要" },
    folded: true,
    foldId: "abc123",
    hidden: true,
    topicSpan: 2,
    review: true,
    reviewId: "rv0001",
    blockId: "blk1",
    lead: "前置段落",
    layout: "timeline-h",
  });
  const sibHidden = createNode({ parent: root, kind: "list", text: "原图隐藏兄弟", hidden: true });
  const childHidden = createNode({ parent: target, kind: "list", text: "自身隐藏子项", hidden: true });
  const childVisible = createNode({ parent: target, kind: "list", text: "可见子项" });
  const sumTopic = createNode({ parent: root, kind: "list", text: "原概要主题" });
  sumTopic.topicOf = target;
  target.summary!.topic = sumTopic;
  target.hiddenAfter = [sibHidden];
  target.hiddenFirst = [childHidden];
  target.children = [childVisible];
  root.children = [target];

  const extracted = buildExtractedDoc({
    node: target,
    sourceFrontmatter: "---\nmindmap: true\n---",
    fileName: "待拆",
    listIcon: "",
    newMapFormat: "heading",
  });
  const r = extracted.root;
  assert.equal(r.parent, null);
  assert.equal(r.depth, 0);
  assert.equal(r.lead, "");
  assert.equal(r.side, undefined);
  assert.equal(r.float, undefined);
  assert.equal(r.frame, undefined);
  assert.equal(r.box, undefined);
  assert.equal(r.summary, undefined);
  assert.equal(r.xsummary, undefined);
  assert.equal(r.folded, false);
  assert.equal(r.foldId, undefined);
  assert.equal(r.hidden, undefined);
  assert.equal(r.hiddenAfter, undefined);
  assert.equal(r.topicOf, undefined);
  assert.equal(r.topicSpan, undefined);
  assert.equal(r.review, undefined);
  assert.equal(r.reviewId, undefined);
  assert.equal(r.blockId, undefined);
  assert.equal(r.layout, undefined);
  assert.equal(frontmatterValue(extracted.frontmatter, "mindmap-structure"), "timeline-h");

  const texts: string[] = [];
  walkAll(r, (n) => texts.push(n.text));
  assert.ok(texts.includes("自身隐藏子项"), "自身隐藏子节点应保留");
  assert.ok(texts.includes("可见子项"));
  assert.ok(!texts.includes("原图隐藏兄弟"), "原图隐藏兄弟不应带进新图");
  assert.ok(!texts.includes("原概要主题"), "原图兄弟概要主题不应带进新图");
});

test("原节点三选一与跨兄弟外框/概要范围维护（replace / delete / keep）", () => {
  const baseSrc = [
    "---",
    "mindmap: true",
    "---",
    "",
    "# 总图",
    "",
    '- 一 %%box=3 "外框"%%',
    '- 二 %%fold table progress layout=org-down img=side%%',
    "\t备注",
    "\t- 二子",
    "- 三",
    "- 四",
    "",
  ].join("\n");

  // keep：原脑图完全不变
  const keepDoc = parse(baseSrc);
  const keepSnap = serializeMarkdown(keepDoc);
  const keepRes = applyOriginalAfterExtract(keepDoc, keepDoc.root.children[1], "keep", "[[二]]");
  assert.equal(keepRes.changed, false);
  assert.equal(serializeMarkdown(keepDoc), keepSnap);

  // replace：清掉子树及仅属于子树的折叠/备注/表格/进度/布局/imgSide，保留节点本身和外框跨度
  const repDoc = parse(baseSrc);
  const repNode = repDoc.root.children[1];
  const repRes = applyOriginalAfterExtract(repDoc, repNode, "replace", "[[二]]");
  assert.equal(repRes.changed, true);
  assert.equal(repNode.text, "[[二]]");
  assert.equal(repNode.children.length, 0);
  assert.equal(repNode.folded, false);
  assert.equal(repNode.note, "");
  assert.equal(repNode.table, undefined);
  assert.equal(repNode.progress, undefined);
  assert.equal(repNode.layout, undefined);
  assert.equal(repNode.imgSide, undefined);
  assert.equal(repDoc.root.children[0].box?.span, 3);

  // delete：被前一个兄弟的外框罩住时，外框收缩 1 不吞下后面的兄弟
  const delMidDoc = parse(baseSrc);
  const delMid = applyOriginalAfterExtract(delMidDoc, delMidDoc.root.children[1], "delete", "[[二]]");
  assert.equal(delMid.changed, true);
  assert.deepEqual(delMidDoc.root.children.map((c) => c.text), ["一", "三", "四"]);
  assert.equal(delMidDoc.root.children[0].box?.span, 2, "外框应只剩 一、三");
  assert.equal(delMid.nextSelected.text, "三");

  // delete：被前一个兄弟的 summary=3 罩住时，概要收缩 1 且概要主题仍挂在前一个兄弟上
  const sumCoverDoc = parse(
    [
      "# 总图",
      "",
      "- 一",
      "- 二",
      "- 三",
      "- 汇总 %%summary-topic=3%%",
      "\t- 汇总子项",
      "- 四",
      "",
    ].join("\n"),
  );
  applyOriginalAfterExtract(sumCoverDoc, sumCoverDoc.root.children[1], "delete", "[[二]]");
  assert.deepEqual(sumCoverDoc.root.children.map((c) => c.text), ["一", "三", "四"]);
  assert.equal(sumCoverDoc.root.children[0].summary?.span, 2, "概要应收缩为 一、三");
  assert.equal(sumCoverDoc.root.children[0].summary?.topic?.text, "汇总");

  // delete：删除带跨兄弟 box=2 和 summary=2（含概要主题）的起始节点时，顺延交给下一个兄弟
  const sumDoc = parse(
    [
      "# 总图",
      "",
      '- A %%box=2 "组"%%',
      "\t- A1",
      "- B",
      '- 归纳 %%summary-topic=2%%',
      "\t- 归纳项",
      "- C",
      "",
    ].join("\n"),
  );
  assert.equal(sumDoc.root.children[0].box?.span, 2);
  assert.equal(sumDoc.root.children[0].summary?.span, 2);
  applyOriginalAfterExtract(sumDoc, sumDoc.root.children[0], "delete", "[[A]]");
  const newFirst = findByPath(sumDoc.root, "0")!;
  assert.equal(newFirst.text, "B");
  assert.equal(newFirst.box?.span, 1);
  assert.equal(newFirst.box?.title, "组");
  assert.equal(newFirst.summary?.span, 1);
  assert.equal(newFirst.summary?.topic?.text, "归纳");
  assert.equal(newFirst.summary?.topic?.topicOf, newFirst);

  // delete：删除仅跨 1 个兄弟且带概要主题的节点时，概要主题保留在原位置当普通节点不丢失
  const soloTopicDoc = parse("# 总图\n\n- A\n- 独立归纳 %%summary-topic=1%%\n\t- 子项\n- B\n");
  applyOriginalAfterExtract(soloTopicDoc, soloTopicDoc.root.children[0], "delete", "[[A]]");
  assert.deepEqual(soloTopicDoc.root.children.map((n: MindNode) => n.text), ["独立归纳", "B"]);
  assert.equal(soloTopicDoc.root.children[0].topicOf, undefined);
});

test("两阶段清理：拆出子树与原图正确处理 summary / xsummary 关联线（无漏删 _xsumN 外链）", () => {
  const src = [
    "---",
    "mindmap: true",
    "---",
    "",
    "# 总图",
    "",
    '- 分支A %%summary "根概要" summary-to=ext2 "根跨" id=rootIn rel=_sum1 rel=_xsum1 id=_sum9 id=_xsum9%%',
    '\t- A1 %%summary=2 "内概要" summary-to=in2 "内跨" id=_sum1 rel=in2 rel=ext1 id=_xsum1 rel=rootIn rel=ext1%%',
    "\t- A2 %%id=in2 rel=_sum1 rel=_xsum1 rel=_sum9 rel=_xsum9 rel=_xsum8%%",
    '\t- A3 %%summary-to=ext2 "跨出" id=_xsum8 rel=in2%%',
    '\t- A4 %%summary "仅连外部" id=_sum7 rel=ext1%%',
    "- 分支B %%id=ext1 rel=_sum1 rel=_xsum1 rel=_sum7%%",
    "- 分支C %%id=ext2%%",
    "",
  ].join("\n");

  const doc = parse(src);
  const extracted = buildExtractedDoc({
    node: doc.root.children[0],
    sourceFrontmatter: doc.frontmatter,
    fileName: "分支A",
    listIcon: "",
    newMapFormat: "heading",
  });
  const r = extracted.root;
  const [a1, a2, a3, a4] = r.children;
  assert.equal(r.summary, undefined);
  assert.equal(r.xsummary, undefined);
  assert.deepEqual(r.rels?.map((x) => x.to), ["_sum1", "_xsum1"]);
  assert.equal(a1.summary?.anchor, "_sum1");
  assert.deepEqual(a1.summary?.rels?.map((x) => x.to), ["in2"]);
  assert.equal(a1.xsummary?.anchor, "_xsum1");
  assert.deepEqual(a1.xsummary?.rels?.map((x) => x.to), ["rootIn"]);
  assert.deepEqual(a2.rels?.map((x) => x.to), ["_sum1", "_xsum1"]);
  assert.equal(a3.xsummary, undefined, "指向外部的跨分支概要应先清理");
  assert.equal(a4.summary?.anchor, undefined, "仅连外部的概要锚点应清理");
  assert.equal(a4.summary?.rels, undefined);

  // 所有存活 rel.to 均存在对应锚点，且往返序列化无损
  const extAnchors = new Set<string>();
  const extRels: string[] = [];
  eachRelEnd(r, (h) => {
    if (h.anchor) extAnchors.add(h.anchor);
    for (const rel of h.rels ?? []) extRels.push(rel.to);
  });
  for (const to of extRels) assert.ok(extAnchors.has(to), `新图存在悬空 rel=${to}`);
  const md = serializeMarkdown(extracted);
  assert.equal(serializeMarkdown(parse(md, "分支A")), md);

  // 列表写法下根节点带连向内部概要的 rel= 时保持 H1，避免丢线
  const listMd = buildExtractedMarkdown({
    node: doc.root.children[0],
    sourceFrontmatter: doc.frontmatter,
    fileName: "分支A",
    listIcon: "",
    newMapFormat: "list",
  });
  const listBack = parse(listMd, "分支A");
  assert.equal(listBack.rootFromHeading, true);
  assert.deepEqual(listBack.root.rels?.map((x) => x.to), ["_sum1", "_xsum1"]);
});

test("原图 replace / delete：summary 交接收缩与指向失效 _xsumN 的外链清理", () => {
  // replace（不经 retargetCrosses）：B 的跨分支概要指向分支A子树里的 childIn，C 连着 B 的 _xsum1
  const repSrc = [
    "# 总图",
    "",
    '- 分支A %%summary "根概" id=_sum2 rel=ext1 rel=childIn%%',
    "\t- 子节点 %%id=childIn%%",
    '- B %%summary-to=childIn "跨到子" id=_xsum1%%',
    "- C %%rel=_xsum1%%",
    "- D %%id=ext1%%",
    "",
  ].join("\n");
  const repDoc = parse(repSrc);
  applyOriginalAfterExtract(repDoc, repDoc.root.children[0], "replace", "[[分支A]]");
  const [repA, repB, repC, repD] = repDoc.root.children;
  assert.equal(repB.xsummary, undefined, "失效的跨分支概要应被清理");
  assert.equal(repC.rels, undefined, "指向失效 _xsum1 的外链必须同步清理");
  assert.equal(repA.summary?.anchor, "_sum2");
  assert.deepEqual(repA.summary?.rels?.map((x) => x.to), ["ext1"]);
  assert.equal(repD.anchor, "ext1");
  const repAnchors = new Set<string>();
  eachRelEnd(repDoc.root, (h) => {
    if (h.anchor) repAnchors.add(h.anchor);
  });
  assert.equal(repAnchors.has("_xsum1"), false);
  eachRelEnd(repDoc.root, (h) => {
    for (const rel of h.rels ?? []) assert.ok(repAnchors.has(rel.to), `原图(replace)存在悬空 rel=${rel.to}`);
  });

  // delete：多兄弟普通概要起始节点被删，连同 _sum1 与 rels 顺延交给下一兄弟
  const handSrc = [
    "# 总图",
    "",
    '- 甲 %%summary=2 "组" id=_sum1 rel=ext1%%',
    "- 乙",
    "- 丙 %%id=ext1 rel=_sum1%%",
    "",
  ].join("\n");
  const handDoc = parse(handSrc);
  applyOriginalAfterExtract(handDoc, handDoc.root.children[0], "delete", "[[甲]]");
  const [hFirst, hExt] = handDoc.root.children;
  assert.equal(hFirst.text, "乙");
  assert.equal(hFirst.summary?.span, 1);
  assert.equal(hFirst.summary?.anchor, "_sum1");
  assert.deepEqual(hFirst.summary?.rels?.map((x) => x.to), ["ext1"]);
  assert.deepEqual(hExt.rels?.map((x) => x.to), ["_sum1"]);

  // delete：单兄弟带线普通概要被删，连带清理对方 rel=_sum1 与孤立 id=ext1
  const soloSrc = [
    "# 总图",
    "",
    '- 甲 %%summary "单" id=_sum1 rel=ext1%%',
    "- 乙 %%id=ext1 rel=_sum1%%",
    "",
  ].join("\n");
  const soloDoc = parse(soloSrc);
  applyOriginalAfterExtract(soloDoc, soloDoc.root.children[0], "delete", "[[甲]]");
  assert.equal(soloDoc.root.children.length, 1);
  assert.equal(soloDoc.root.children[0].rels, undefined);
  assert.equal(soloDoc.root.children[0].anchor, undefined);

  // delete：被前一个兄弟带线 summary=3 罩住的中间节点被删，收缩为 2 且保留 _sum1 与 rels
  const shrinkSrc = [
    "# 总图",
    "",
    '- 一 %%summary=3 "组" id=_sum1 rel=ext1%%',
    "- 二",
    "- 三",
    "- 四 %%id=ext1 rel=_sum1%%",
    "",
  ].join("\n");
  const shrinkDoc = parse(shrinkSrc);
  applyOriginalAfterExtract(shrinkDoc, shrinkDoc.root.children[1], "delete", "[[二]]");
  assert.deepEqual(shrinkDoc.root.children.map((n) => n.text), ["一", "三", "四"]);
  assert.equal(shrinkDoc.root.children[0].summary?.span, 2);
  assert.equal(shrinkDoc.root.children[0].summary?.anchor, "_sum1");
  assert.deepEqual(shrinkDoc.root.children[0].summary?.rels?.map((x) => x.to), ["ext1"]);
  assert.deepEqual(shrinkDoc.root.children[2].rels?.map((x) => x.to), ["_sum1"]);
});

test("搬到别的文件夹：链接、图片改成在新笔记里还指向原来那个", () => {
  const md = [
    "# 甲",
    "",
    "- ![[图.png|200]] 和 [[同名|别名]] 和 [[不变]]",
    "- [[#甲]] [[#^in1]] 搬过来了 ^in1",
    "- [[#乙]] [[#丙|叫丙]] [[#^out1]] ![[#乙]]",
    "- ![a](./图%201.png) [b](<别 处.md#节>) [c](https://x.com/a.png) [d](#乙)",
    "- `[[#乙]]` 不动",
    "",
    "\t```",
    "\t[[#乙]]",
    "\t```",
    "",
    "| [[#乙]] |",
  ].join("\n");
  const map: Record<string, string> = { "图.png": "旧/图.png", 同名: "旧/同名", "./图 1.png": "旧/图 1.png", "别 处.md": "旧/别 处.md" };
  const out = rebaseLinks(md, { retarget: (p) => map[p] ?? null, hasSubpath: (s) => s === "#甲" || s === "#^in1", source: { wiki: "原图", md: "旧/原图.md" } });
  assert.equal(
    out,
    [
      "# 甲",
      "",
      "- ![[旧/图.png|200]] 和 [[旧/同名|别名]] 和 [[不变]]",
      "- [[#甲]] [[#^in1]] 搬过来了 ^in1",
      "- [[原图#乙|乙]] [[原图#丙|叫丙]] [[原图#^out1|out1]] ![[原图#乙]]",
      "- ![a](旧/图%201.png) [b](<旧/别 处.md#节>) [c](https://x.com/a.png) [d](旧/原图.md#乙)",
      "- `[[#乙]]` 不动",
      "",
      "\t```",
      "\t[[#乙]]",
      "\t```",
      "",
      "| [[原图#乙\\|乙]] |",
    ].join("\n"),
  );
  assert.equal(rebaseLinks("- [[#乙]]", { retarget: () => null, hasSubpath: () => false, source: null }), "- [[#乙]]");
});

test("原分支要删掉时：只框着它的外框标题、只括着它的概要文字收进新图", () => {
  const doc = parse("# 根\n\n## 甲 %%box \"框标题\" summary \"概要<br>第二行\"%%\n\n备注\n\n## 乙\n");
  const build = (removing: boolean) => buildExtractedMarkdown({ node: doc.root.children[0], sourceFrontmatter: "", fileName: "甲", listIcon: "x", newMapFormat: "heading", removing });
  assert.ok(build(true).includes("框标题\n\n备注") && build(true).includes("## 概要<br>第二行"), build(true));
  assert.ok(!build(false).includes("框标题"));
});
