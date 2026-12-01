/**
 * 等一个会动的东西停下来。手机上收起键盘时，画布先变大，底部导航栏再花 0.3～0.4 秒滑进来：
 * 画布一变大就量，量到的是滑到一半的位置，之后画布不再变，也就不会再量（工具栏一直被导航栏挡着）
 */

/** 多久看一次 */
export const SETTLE_STEP = 100;
/** 最少看这么久：动画可能晚一点才开始 */
const MIN_MS = 600;
/** 连着这么多次没变才算停稳 */
const STILL = 3;
/** 一直在动也不再等了 */
const MAX_MS = 3000;

/** 每隔 SETTLE_STEP 喂一次现在的位置；返回 true 就是停稳了（或等太久了），不用再喂 */
export function settleWatch(first: number): (value: number) => boolean {
  let last = first;
  let still = 0;
  let passed = 0;
  return (value) => {
    passed += SETTLE_STEP;
    // 差不到半个像素算没动（缓动的尾巴）
    still = Math.abs(value - last) < 0.5 ? still + 1 : 0;
    last = value;
    return (still >= STILL && passed >= MIN_MS) || passed >= MAX_MS;
  };
}
