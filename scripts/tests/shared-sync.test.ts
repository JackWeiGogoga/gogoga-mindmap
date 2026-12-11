import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
// @ts-expect-error 纯 JS 脚本，没有类型声明
import { cssBlock, cssPairs, pairs } from "../sync-shared.mjs";

// 只检查旁边放着的仓库（CI 里只有脑图仓库，什么都不查）
test("几个仓库共用的文件和脑图里的源头一字不差（改了跑 node scripts/sync-shared.mjs）", () => {
  for (const [from, to] of pairs() as [string, string][]) {
    if (!existsSync(to)) assert.fail(`${to} 不存在（跑 node scripts/sync-shared.mjs）`);
    assert.equal(readFileSync(to, "utf8"), readFileSync(from, "utf8"), `${to} 没同步（跑 node scripts/sync-shared.mjs）`);
  }
});

test("共用的样式（whatsnew.css）放进了各仓库的 styles.css", () => {
  for (const [name, file] of cssPairs() as [string, string][]) assert.ok(existsSync(file) && readFileSync(file, "utf8").includes((cssBlock as (n: string) => string)(name)), `${file} 里的 ${name} 没同步（跑 node scripts/sync-shared.mjs）`);
});
