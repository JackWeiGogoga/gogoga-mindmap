import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { STRUCTURES } from "../../src/layout";
import { COLOR_NAMES } from "../../src/markdown";
import { BORDER_STYLES, BRANCH_LAYOUTS, NUM_STYLES, REL_ARROWS, REL_SHAPES, REL_STROKES } from "../../src/model";

// docs/format.md（和中文版）是文件格式的完整说明，SKILL.md 和用户都照它写。
// 这里从解析器的源码里取出所有认识的标记词、从导出的常量里取出所有取值，逐个查文档里有没有写到：
// 加了新标记、新取值却忘了写文档时这里会挂。挂了就去两份 format 文档里补上（SKILL.md 按需补）。

const DOCS = ["docs/format.md", "docs/format.zh-CN.md"];

/** 文档里所有行内代码（`…`）按空白拆开的片段；代码块不算，那是示例 */
function codeTokens(doc: string): Set<string> {
  const prose = doc.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, "");
  const out = new Set<string>();
  for (const m of prose.matchAll(/`([^`\n]+)`/g)) for (const part of m[1].split(/\s+/)) if (part) out.add(part);
  return out;
}

/** 解析器 splitMarker 的源码 */
function splitMarkerSource(): string {
  const src = readFileSync("src/markdown.ts", "utf8");
  const start = src.indexOf("export function splitMarker(");
  assert.ok(start >= 0, "src/markdown.ts 里找不到 splitMarker");
  const end = src.indexOf("\n}\n", start);
  return src.slice(start, end);
}

/** 正则里的前缀展开成具体的写法：c[12]?= → c=、c1=、c2=；[xy]= → x=、y= */
function expand(prefix: string): string[] {
  const m = /^(.*?)\[([^\]]+)\](\?)?(.*)$/.exec(prefix);
  if (!m) return [prefix];
  const [, head, chars, optional, tail] = m;
  const options = [...chars].map((c) => head + c);
  if (optional) options.unshift(head);
  return options.flatMap((o) => expand(o + tail));
}

/**
 * 解析器认识的标记词：单词（fold、left……）原样，带值的写成「键=」（w=、layout=……）。
 * 来源：splitMarker 里的 lower === "…"、tok[1] === "…"、/^键=/ 正则，以及分词正则里 box|summary|callout、rel=、summary-to=、frame= 这几个
 */
function markerWords(): string[] {
  const body = splitMarkerSource();
  const words = new Set<string>();
  for (const m of body.matchAll(/(?:lower|tok\[1\]) === "([a-z-]+)"/g)) words.add(m[1]);
  for (const m of body.matchAll(/\/\^([a-z\[\]0-9?-]+=)/g)) for (const w of expand(m[1])) words.add(w);
  const src = readFileSync("src/markdown.ts", "utf8");
  const tokenRe = /const MARKER_TOKEN_RE = \/(.*)\/g;/.exec(src)?.[1];
  assert.ok(tokenRe, "src/markdown.ts 里找不到 MARKER_TOKEN_RE");
  for (const m of tokenRe.matchAll(/\(([a-z|]+)\)\(\?:=/g)) for (const w of m[1].split("|")) words.add(w);
  for (const m of tokenRe.matchAll(/\|?([a-z-]+=)\(/g)) words.add(m[1]);
  return [...words].sort();
}

test("从解析器源码里取标记词的办法还管用（取到的是已知的那些）", () => {
  const words = markerWords();
  for (const w of ["fold", "hide", "num", "left", "box", "summary", "callout", "rel=", "summary-to=", "frame=", "w=", "layout=", "c=", "c1=", "c2=", "x=", "y=", "id=", "arrow="]) {
    assert.ok(words.includes(w), `没取到 ${w}：splitMarker 的写法变了，要改这个测试取词的办法`);
  }
});

for (const path of DOCS) {
  const tokens = codeTokens(readFileSync(path, "utf8"));
  const has = (w: string) => [...tokens].some((t) => (w.endsWith("=") ? t.startsWith(w) : t === w || t.startsWith(`${w}=`)));

  test(`${path} 写到了解析器认识的每个标记词`, () => {
    const missing = markerWords().filter((w) => !has(w));
    assert.deepEqual(missing, [], `这些标记 ${path} 里没写（行内代码里要出现）：${missing.join(" ")}`);
  });

  test(`${path} 写到了每个取值：颜色、结构、分支结构、编号样式、关联线`, () => {
    const values: [string, readonly string[]][] = [
      ["颜色", COLOR_NAMES],
      ["整张图的结构", STRUCTURES.map((s) => s.id)],
      ["分支结构 layout=", BRANCH_LAYOUTS],
      ["编号样式 num=", NUM_STYLES],
      ["关联线 line=", REL_SHAPES],
      ["关联线 arrow=", REL_ARROWS],
      ["关联线 stroke=", REL_STROKES],
      ["节点边框 bs=", BORDER_STYLES],
    ];
    // 单独写成 `值`，或者连着键写成 `键=值` 都算
    const hasValue = (v: string) => tokens.has(v) || [...tokens].some((t) => t.endsWith(`=${v}`));
    const missing = values.flatMap(([what, vs]) => vs.filter((v) => !hasValue(v)).map((v) => `${what}：${v}`));
    assert.deepEqual(missing, [], `这些取值 ${path} 里没写（写成 \`值\` 或 \`键=值\`）：\n${missing.join("\n")}`);
  });
}
