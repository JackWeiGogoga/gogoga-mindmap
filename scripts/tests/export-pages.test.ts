/** 长图分页导出 PDF：页高按 A4 比例，切口放在节点之间的空隙里，不长的图一页 */
import assert from "node:assert/strict";
import test from "node:test";
import { pageBands } from "../../src/export";

test("不长的图：一页，页高就是图高", () => {
  const r = pageBands(1200, 1000, []);
  assert.deepEqual(r.bands, [[0, 1200]]);
});

test("长图：每页不超过页高，首尾相接盖满整张图", () => {
  const items = Array.from({ length: 200 }, (_, i) => ({ top: i * 50 + 10, bottom: i * 50 + 40 }));
  const r = pageBands(10000, 1000, items);
  assert.equal(r.pageH, 1414);
  assert.ok(r.bands.length >= 7);
  assert.equal(r.bands[0][0], 0);
  assert.equal(r.bands[r.bands.length - 1][1], 10000);
  for (let i = 0; i < r.bands.length; i++) {
    const [a, b] = r.bands[i];
    assert.ok(b - a <= r.pageH && b > a);
    if (i) assert.equal(a, r.bands[i - 1][1]);
    // 切口不穿过任何节点
    if (i < r.bands.length - 1) assert.ok(!items.some((x) => x.top < b && x.bottom > b), `第 ${i + 1} 页切在节点中间：${b}`);
  }
});

test("一个元素比一页还高：硬切，照样往下走", () => {
  const r = pageBands(5000, 1000, [{ top: 100, bottom: 4900 }]);
  assert.ok(r.bands.length >= 3);
  assert.equal(r.bands[r.bands.length - 1][1], 5000);
});

test("量不到位置的元素（NaN）不影响切口", () => {
  const r = pageBands(4000, 1000, [{ top: NaN, bottom: NaN }]);
  assert.ok(r.bands.length >= 2);
});
