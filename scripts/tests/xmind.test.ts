import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { describeLost, parseXmind, readZip, sheetFiles, xmindSheetToMarkdown } from "../../src/xmind";

/** 用 Node 的 zlib 手工拼一个最小 zip（deflate 或 stored） */
function makeZip(files: Record<string, string>, stored = false): ArrayBuffer {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  const u16 = (n: number) => [n & 0xff, (n >> 8) & 0xff];
  const u32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
  for (const [name, content] of Object.entries(files)) {
    const nameB = enc.encode(name);
    const raw = enc.encode(content);
    const data = stored ? raw : new Uint8Array(deflateRawSync(raw));
    const method = stored ? 0 : 8;
    const local = new Uint8Array([
      ...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(method), ...u16(0), ...u16(0), ...u32(0),
      ...u32(data.length), ...u32(raw.length), ...u16(nameB.length), ...u16(0), ...nameB, ...data,
    ]);
    const central = new Uint8Array([
      ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(method), ...u16(0), ...u16(0), ...u32(0),
      ...u32(data.length), ...u32(raw.length), ...u16(nameB.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0),
      ...u32(offset), ...nameB,
    ]);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const cdSize = centrals.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array([
    ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(locals.length), ...u16(locals.length), ...u32(cdSize), ...u32(offset), ...u16(0),
  ]);
  const total = offset + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const part of [...locals, ...centrals, eocd]) {
    out.set(part, p);
    p += part.length;
  }
  return out.buffer;
}

const CONTENT_JSON = JSON.stringify([
  {
    title: "Sheet 1",
    rootTopic: {
      title: "中心\n主题",
      notes: { plain: { content: "根备注" } },
      children: {
        attached: [
          {
            title: "A",
            style: { properties: { fill: "#F9A3A3" } },
            children: { attached: [{ title: "A1" }, { title: "A2", branch: "folded", children: { attached: [{ title: "A21" }] } }] },
          },
          { title: "B", labels: ["重要"] },
        ],
      },
    },
  },
  { title: "Sheet 2", rootTopic: { title: "第二张" } },
]);

test("zip 读取：deflate 与 stored 都能解", async () => {
  for (const stored of [false, true]) {
    const entries = await readZip(makeZip({ "content.json": "[]", "metadata.json": "{}" }, stored));
    assert.deepEqual([...entries.keys()], ["content.json", "metadata.json"]);
    assert.equal(new TextDecoder().decode(entries.get("content.json")), "[]");
  }
});

test("content.json → Markdown", async () => {
  const sheets = await parseXmind(makeZip({ "content.json": CONTENT_JSON }));
  assert.equal(sheets.length, 2);
  assert.equal(sheets[0].root.title, "中心 主题");
  assert.equal(
    xmindSheetToMarkdown(sheets[0], { maxHeadingLevel: 2, indent: "\t" }),
    `---
mindmap: true
---

# 中心 主题

根备注

## A
%%f9a3a3%%
- A1
- A2 %%fold%%
\t- A21

## B

#重要
`,
  );
});

test("content.xml (XMind 8) → Markdown", async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0" version="2.0">
  <sheet id="s1"><title>表一</title>
    <topic id="t1"><title>根</title>
      <children><topics type="attached">
        <topic id="t2" branch="folded"><title>甲</title><notes><plain>甲的备注</plain></notes>
          <children><topics type="attached"><topic id="t3"><title>甲一</title></topic></topics></children>
        </topic>
        <topic id="t4"><title>乙</title></topic>
      </topics></children>
    </topic>
  </sheet>
</xmap-content>`;
  const sheets = await parseXmind(makeZip({ "content.xml": xml }));
  assert.equal(sheets.length, 1);
  assert.equal(
    xmindSheetToMarkdown(sheets[0], { maxHeadingLevel: 3 }),
    `---
mindmap: true
---

# 根

## 甲
%%fold%%

甲的备注

### 甲一

## 乙
`,
  );
});

test("外框转成 %%box%%、概要转成 %%summary%%，不支持的内容计数提示", async () => {
  const json = JSON.stringify([
    {
      title: "S",
      relationships: [{ id: "r1" }, { id: "r2" }],
      rootTopic: {
        id: "root",
        title: "根",
        boundaries: [{ range: "(1,2)", title: "后两个" }, { range: "(0,0)" }],
        summaries: [
          { range: "(0,1)", topicId: "s1" },
          { range: "(2,2)", topicId: "s2" },
        ],
        children: {
          attached: [{ id: "a", title: "A", boundaries: [{ range: "master" }] }, { id: "b", title: "B" }, { id: "c", title: "C" }],
          detached: [{ id: "f", title: "自由", position: { x: 320.4, y: -150 } }],
          summary: [
            { id: "s1", title: "前两个" },
            // 概要主题下面还挂着子主题：整个转成概要主题，不再算丢掉
            { id: "s2", title: "最后", children: { attached: [{ id: "s2a", title: "x" }] } },
          ],
        },
      },
    },
  ]);
  const [sheet] = await parseXmind(makeZip({ "content.json": json }));
  // 中心主题下的自由主题能转过来，不再算丢失
  assert.deepEqual(sheet.lost, { detached: 0, relationships: 2, summaries: 0, comments: 0, images: 0, links: 0 });
  assert.equal(
    xmindSheetToMarkdown(sheet, { maxHeadingLevel: 2 }),
    `---
mindmap: true
---

# 根

## A
%%box summary=2 "前两个"%%

## B
%%box=2 "后两个"%%

## C

## 最后
%%summary-topic=1%%
- x

## 自由
%%float x=320 y=-150%%
`,
  );
  assert.ok(describeLost(sheet.lost).length > 0);
  assert.equal(describeLost({ detached: 0, relationships: 0, summaries: 0, comments: 0, images: 0, links: 0 }), "");

  const xml = `<xmap-content><sheet id="s"><title>X</title>
    <topic id="t1"><title>根</title>
      <children><topics type="attached"><topic id="t2"><title>甲</title></topic><topic id="t3"><title>乙</title></topic></topics>
      <topics type="detached"><topic id="t9"><title>浮</title><position svg:x="-240" svg:y="90"/><children><topics type="detached"><topic id="t10"><title>深层自由</title></topic></topics></children></topic></topics>
      <topics type="summary"><topic id="sm"><title>概括</title></topic></topics></children>
      <boundaries><boundary range="(0,1)"><title>两个</title></boundary></boundaries>
      <summaries><summary range="(0,1)" topic-ref="sm"/></summaries>
    </topic>
    <relationships><relationship end1="t2" end2="t3"/></relationships>
  </sheet></xmap-content>`;
  const comments = `<comments><comment object-id="t2" author="a"><content>hi</content></comment><comment object-id="zz"/></comments>`;
  const [x] = await parseXmind(makeZip({ "content.xml": xml, "comments.xml": comments }));
  // 中心主题下的自由主题转过来；挂在别的主题下的自由主题还不支持，仍算丢掉
  // 两端都是主题的关联线转过来了，不算丢
  assert.deepEqual(x.lost, { detached: 1, relationships: 0, summaries: 0, comments: 1, images: 0, links: 0 });
  assert.match(xmindSheetToMarkdown(x, { maxHeadingLevel: 2 }), /## 浮\n%%float x=-240 y=90%%/);
  assert.match(xmindSheetToMarkdown(x, { maxHeadingLevel: 2 }), /## 甲\n%%box=2 "两个" summary=2 "概括" rel=r1%%\n\n## 乙\n%%id=r1%%/);
});

test("标注：content.json 的 children.callout、content.xml 的 topics type=callout 导入成 %%callout%%，多条按行合并", async () => {
  const json = JSON.stringify([
    {
      title: "S",
      rootTopic: {
        title: "根",
        children: {
          callout: [{ title: "根的标注" }],
          attached: [
            { title: "A", children: { callout: [{ title: "第一条\n换行" }, { title: "第二条" }], attached: [{ title: "A1" }] } },
            { title: "B" },
          ],
        },
      },
    },
  ]);
  const [s1] = await parseXmind(makeZip({ "content.json": json }));
  assert.equal(
    xmindSheetToMarkdown(s1, { maxHeadingLevel: 2, indent: "\t" }),
    `---
mindmap: true
---

# 根
%%callout "根的标注"%%

## A
%%callout "第一条<br>换行<br>第二条"%%
- A1

## B
`,
  );
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0" version="2.0">
  <sheet id="s1"><title>表一</title>
    <topic id="t1"><title>根</title>
      <children>
        <topics type="attached"><topic id="t2"><title>甲</title>
          <children><topics type="callout"><topic id="c1"><title>甲的标注</title></topic></topics></children>
        </topic></topics>
      </children>
    </topic>
  </sheet>
</xmap-content>`;
  const [s2] = await parseXmind(makeZip({ "content.xml": xml }));
  assert.match(xmindSheetToMarkdown(s2, { maxHeadingLevel: 3 }), /## 甲\n%%callout "甲的标注"%%/);
  assert.equal(s2.root.children.length, 1, "标注不会变成子主题");
});

test("关联线：两端都是主题的转成 %%rel%% / %%id%%，连到找不到的主题上的算丢掉", async () => {
  const json = JSON.stringify([
    {
      title: "S",
      rootTopic: {
        id: "root",
        title: "根",
        children: { attached: [{ id: "a", title: "甲" }, { id: "b", title: "乙" }, { id: "c", title: "丙" }] },
      },
      relationships: [
        { id: "r1", end1Id: "a", end2Id: "c", title: "依赖" },
        { id: "r2", end1Id: "b", end2Id: "c" },
        { id: "r3", end1Id: "a", end2Id: "summary-x" },
      ],
    },
  ]);
  const [sheet] = await parseXmind(makeZip({ "content.json": json }));
  assert.equal(sheet.lost.relationships, 1);
  assert.equal(
    xmindSheetToMarkdown(sheet, { maxHeadingLevel: 2 }),
    '---\nmindmap: true\n---\n\n# 根\n\n## 甲\n%%rel=r1 "依赖"%%\n\n## 乙\n%%rel=r1%%\n\n## 丙\n%%id=r1%%\n',
  );
});

test("图片节点：两种格式都读出图片，按 XMind 的位置放在文字前后，包里缺的算丢失", async () => {
  const json = JSON.stringify([
    {
      title: "S",
      rootTopic: {
        title: "根",
        children: {
          attached: [
            { id: "a", title: "", image: { src: "xap:resources/one.png", width: 240, height: 140 } },
            { id: "b", title: "图在下", image: { src: "xap:resources/two.jpg", align: "bottom" } },
            { id: "c", title: "图在上", image: { src: "xap:resources/two.jpg", width: 120.4 } },
            { id: "d", title: "缺图", image: { src: "xap:resources/missing.png" } },
            { id: "e", title: "外链图", image: { src: "https://example.com/x.png" } },
          ],
        },
      },
    },
  ]);
  const [s1] = await parseXmind(makeZip({ "content.json": json, "resources/one.png": "PNG1", "resources/two.jpg": "JPG2" }));
  assert.deepEqual([...(s1.images?.keys() ?? [])].sort(), ["resources/one.png", "resources/two.jpg"]);
  assert.equal(new TextDecoder().decode(s1.images?.get("resources/one.png")), "PNG1");
  assert.equal(s1.lost.images, 1);
  assert.match(describeLost(s1.lost), /1 张图片|1 images/);
  const link = (src: string) => `附件/${src.split("/").pop()}`;
  assert.equal(
    xmindSheetToMarkdown(s1, {}, link),
    `---
mindmap: true
---

# 根

## ![[附件/one.png|240]]

## 图在下 ![[附件/two.jpg]]

## ![[附件/two.jpg|120]] 图在上

## 缺图

## 外链图
`,
  );
  // 不给 imageLink（或拿不到链接）时只留文字，不会出现半截语法
  assert.ok(!xmindSheetToMarkdown(s1).includes("!["));

  const xml = `<xmap-content xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:svg="http://www.w3.org/2000/svg"><sheet id="s"><title>X</title>
    <topic id="t1"><title>根</title><children><topics type="attached">
      <topic id="t2"><xhtml:img svg:width="200" svg:height="100" xhtml:src="xap:attachments/p.png"/><title></title></topic>
      <topic id="t3"><xhtml:img xhtml:src="xap:attachments/gone.png"/><title>缺</title></topic>
    </topics></children></topic></sheet></xmap-content>`;
  const [s2] = await parseXmind(makeZip({ "content.xml": xml, "attachments/p.png": "P" }));
  assert.equal(s2.lost.images, 1);
  assert.match(xmindSheetToMarkdown(s2, {}, link), /^## !\[\[附件\/p\.png\|200\]\]$/m);
  assert.match(xmindSheetToMarkdown(s2, {}, link), /^## 缺$/m);
});

test("结构：整张图的 structureClass 记进 frontmatter，分支的转成 %%layout=…%%（和上级一样的不写）", async () => {
  const content = [
    {
      title: "表一",
      rootTopic: {
        id: "r",
        title: "根",
        structureClass: "org.xmind.ui.logic.right",
        children: {
          attached: [
            { id: "a", title: "进度", structureClass: "org.xmind.ui.timeline.horizontal", children: { attached: [{ id: "a1", title: "一月", structureClass: "org.xmind.ui.fishbone.structure.NE.normal" }, { id: "a2", title: "二月" }] } },
            { id: "b", title: "原因", structureClass: "org.xmind.ui.fishbone.rightHeaded", children: { attached: [{ id: "b1", title: "人" }] } },
            { id: "c", title: "同上级", structureClass: "org.xmind.ui.logic.right", children: { attached: [{ id: "c1", title: "子", structureClass: "org.xmind.ui.org-chart.down", children: { attached: [{ id: "c2", title: "孙" }] } }] } },
            { id: "d", title: "表格", structureClass: "org.xmind.ui.spreadsheet", children: { attached: [{ id: "d1", title: "格" }] } },
          ],
          detached: [{ id: "f", title: "自由", structureClass: "org.xmind.ui.tree.right", position: { x: 300, y: 200 }, children: { attached: [{ id: "f1", title: "自由子" }] } }],
        },
      },
    },
  ];
  const [sheet] = await parseXmind(makeZip({ "content.json": JSON.stringify(content) }));
  const md = xmindSheetToMarkdown(sheet);
  assert.match(md, /^---\nmindmap: true\nmindmap-structure: logic-right\n---/);
  assert.match(md, /## 进度\n%%layout=timeline-h-alt%%/, "横向时间轴（不带 up / down）= 上下交错");
  assert.match(md, /## 原因\n%%layout=fishbone%%/, "鱼骨图在分支上不分鱼头朝向");
  assert.doesNotMatch(md, /一月[^\n]*\n%%layout/, "时间轴的主主题不单独设（XMind 自动加的鱼骨细分结构也不认）");
  assert.doesNotMatch(md, /## 同上级\n%%layout/, "和上级一样的不写");
  assert.match(md, /### 子\n%%layout=org-down%%/);
  assert.doesNotMatch(md, /## 表格\n%%layout/, "插件没有的结构跟随上级");
  assert.match(md, /## 自由\n%%float[^%]*layout=tree-right|## 自由\n%%[^%]*layout=tree-right/, "自由主题也能带自己的结构");
});

test("结构：content.xml（XMind 8）的 structure-class；没有结构的文件照旧", async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0" version="2.0">
  <sheet id="s1"><title>表一</title>
    <topic id="t1" structure-class="org.xmind.ui.map.unbalanced"><title>根</title>
      <children><topics type="attached">
        <topic id="t2" structure-class="org.xmind.ui.org-chart.down"><title>甲</title>
          <children><topics type="attached"><topic id="t3"><title>甲一</title></topic></topics></children>
        </topic>
      </topics></children>
    </topic>
  </sheet>
</xmap-content>`;
  const [sheet] = await parseXmind(makeZip({ "content.xml": xml }));
  const md = xmindSheetToMarkdown(sheet);
  assert.match(md, /mindmap-structure: mindmap/);
  assert.match(md, /## 甲\n%%layout=org-down%%/);
  const plain = await parseXmind(makeZip({ "content.json": JSON.stringify([{ title: "t", rootTopic: { id: "r", title: "根", children: { attached: [{ id: "a", title: "甲" }] } } }]) }));
  const pm = xmindSheetToMarkdown(plain[0]);
  assert.match(pm, /^---\nmindmap: true\n---/);
  assert.doesNotMatch(pm, /layout=|mindmap-structure/);
});

test("超链接：网址、本地文件、附件、跳到主题都带过来（B 站 讨厌社长 2026-12-12）", async () => {
  const content = [{
    id: "s", title: "S",
    rootTopic: {
      id: "r", title: "根",
      children: { attached: [
        { id: "a", title: "官网 [新]", href: "https://obsidian.md/a (b)" },
        { id: "b", title: "", href: "https://x.com" },
        { id: "c", title: "报告", href: "file:///Users/me/a.pdf" },
        { id: "d", title: "附件说明.pdf", href: "xap:attachments/123.pdf" },
        { id: "e", title: "去甲", href: "xmind:#a" },
        { id: "f", title: "缺的附件", href: "xap:attachments/none.pdf" },
        { id: "g", title: "别的文件", href: "xmind:/other.xmind#x" },
        { id: "h", title: "找不到的主题", href: "xmind:#nope" },
        { id: "i", title: "跳深层", href: "xmind:#k" },
        { id: "i2", title: "跳标题", href: "xmind:#j" },
        { id: "j", title: "层", children: { attached: [{ id: "jj", title: "层2", children: { attached: [{ id: "k", title: "深" }] } }] } },
      ] },
    },
  }];
  const [sheet] = await parseXmind(makeZip({ "content.json": JSON.stringify(content), "attachments/123.pdf": "PDF" }));
  assert.equal(sheet.lost.links, 4);
  assert.match(describeLost(sheet.lost), /4/);
  const files = sheetFiles(sheet);
  assert.deepEqual(files.map((f) => [f.src, f.name]), [["attachments/123.pdf", "附件说明.pdf"]]);
  const md = xmindSheetToMarkdown(sheet, { maxHeadingLevel: 2 }, undefined, (src) => (src === "attachments/123.pdf" ? "附件说明.pdf" : null));
  if (process.env.SHOW_MD) console.log(md);
  assert.match(md, /^## \[官网 \\\[新\\\]\]\(<https:\/\/obsidian\.md\/a \(b\)>\)$/m);
  assert.match(md, /^## \[https:\/\/x\.com\]\(https:\/\/x\.com\)$/m);
  assert.match(md, /^## \[报告\]\(file:\/\/\/Users\/me\/a\.pdf\)$/m);
  assert.match(md, /^## \[\[附件说明\.pdf\]\]$/m);
  assert.match(md, /^## 去甲$/m);
  assert.match(md, /^## \[\[#层\|跳标题\]\]$/m);
  assert.match(md, /^## 缺的附件$/m);
  assert.match(md, /^## 别的文件$/m);
  assert.match(md, /^## \[\[#\^xm1\|跳深层\]\]$/m);
  assert.match(md, /^\s*- 深 \^xm1$/m);
});

test("超链接：content.xml（XMind 8）的 xlink:href", async () => {
  const xml = `<xmap-content><sheet id="s"><title>X</title>
    <topic id="t1"><title>根</title>
      <children><topics type="attached">
        <topic id="t2" xlink:href="https://a.com/x?y=1&amp;z=2"><title>甲</title></topic>
        <topic id="t3" xlink:href="xmind:#t2"><title>乙</title></topic>
        <topic id="t4" xlink:href="xap:attachments/f.docx"><title>说明</title></topic>
      </topics></children>
    </topic></sheet></xmap-content>`;
  const [sheet] = await parseXmind(makeZip({ "content.xml": xml, "attachments/f.docx": "D" }));
  assert.equal(sheet.lost.links, 1);
  assert.deepEqual(sheetFiles(sheet).map((f) => f.name), ["说明.docx"]);
  const md = xmindSheetToMarkdown(sheet, { maxHeadingLevel: 2 }, undefined, () => "说明.docx");
  assert.match(md, /^## \[甲\]\(https:\/\/a\.com\/x\?y=1&z=2\)$/m);
  assert.match(md, /^## 乙$/m);
  assert.match(md, /^## \[\[说明\.docx\|说明\]\]$/m);
});

test("图片位置（#84）：XMind 的 left / right 导入成左右排", async () => {
  const json = JSON.stringify([
    {
      title: "S",
      rootTopic: {
        title: "根",
        children: {
          attached: [
            { id: "a", title: "图在左", image: { src: "xap:resources/one.png", align: "left" } },
            { id: "b", title: "图在右", image: { src: "xap:resources/one.png", align: "right" } },
            { id: "c", title: "图在上", image: { src: "xap:resources/one.png" } },
            { id: "d", title: "", image: { src: "xap:resources/one.png", align: "left" } },
          ],
        },
      },
    },
  ]);
  const [s] = await parseXmind(makeZip({ "content.json": json, "resources/one.png": "PNG" }));
  const md = xmindSheetToMarkdown(s, {}, (src) => `附件/${src.split("/").pop()}`);
  assert.ok(md.includes("## ![[附件/one.png]] 图在左\n%%img=side%%"), md);
  assert.ok(md.includes("## 图在右 ![[附件/one.png]]\n%%img=side%%"), md);
  assert.ok(md.includes("## ![[附件/one.png]] 图在上\n\n"), md);
  assert.ok(md.endsWith("## ![[附件/one.png]]\n"), "只有图片的不加 img=side");
});
