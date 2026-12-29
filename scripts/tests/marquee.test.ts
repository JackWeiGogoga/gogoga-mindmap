import { test } from "node:test";
import assert from "node:assert/strict";
import { clampEmbeddedPan, computeMarqueeGeometry, intersectsWorldBox, pickPrimaryId } from "../../src/marquee-core";

test("computeMarqueeGeometry: 3px threshold via pointer move vs view change", () => {
  const host = { left: 100, top: 50, width: 800, height: 600 };
  const startWorld = { x: 200, y: 150 };
  const down = { clientX: 300, clientY: 200 };

  const tinyMove = computeMarqueeGeometry(startWorld, down, { clientX: 302, clientY: 201 }, host, { tx: 0, ty: 0, k: 1 }, false);
  assert.equal(tinyMove.active, false);

  const dragMove = computeMarqueeGeometry(startWorld, down, { clientX: 303, clientY: 200 }, host, { tx: 0, ty: 0, k: 1 }, false);
  assert.equal(dragMove.active, true);

  // Pointer stays at down position, viewport pans by -120px vertically -> activates marquee.
  const wheelOnly = computeMarqueeGeometry(startWorld, down, down, host, { tx: 0, ty: -120, k: 1 }, false);
  assert.equal(wheelOnly.active, true);
  assert.deepEqual(wheelOnly.box, { left: 200, top: 30, width: 0, height: 120 });
  assert.deepEqual(wheelOnly.world, { x1: 200, y1: 150, x2: 200, y2: 270 });

  // Once already moved, stays active even if scrolled back to zero span.
  const backToStart = computeMarqueeGeometry(startWorld, down, down, host, { tx: 0, ty: 0, k: 1 }, true);
  assert.equal(backToStart.active, true);
  assert.deepEqual(backToStart.box, { left: 200, top: 150, width: 0, height: 0 });
});

test("computeMarqueeGeometry: projection across pan, zoom, clamp, and reverse shrink", () => {
  const host = { left: 0, top: 0, width: 400, height: 300 };
  const startWorld = { x: 100, y: 50 };
  const down = { clientX: 100, clientY: 50 };
  const at = { clientX: 250, clientY: 200 };

  // Start scrolled far above viewport; projected box clamps to [-2, 302] while world box stays exact.
  const far = computeMarqueeGeometry(startWorld, down, at, host, { tx: -500, ty: -2000, k: 1 }, true);
  assert.deepEqual(far.box, { left: -2, top: -2, width: 252, height: 202 });
  assert.deepEqual(far.world, { x1: 100, y1: 50, x2: 750, y2: 2200 });

  // Scrolling back shrinks both projected and world boxes.
  const back = computeMarqueeGeometry(startWorld, down, at, host, { tx: 0, ty: -100, k: 1 }, true);
  assert.deepEqual(back.box, { left: 100, top: -2, width: 150, height: 202 });
  assert.deepEqual(back.world, { x1: 100, y1: 50, x2: 250, y2: 300 });

  // Zoomed view keeps startWorld anchored and computes world coordinates with k.
  const zoomed = computeMarqueeGeometry(startWorld, down, { clientX: 200, clientY: 160 }, host, { tx: 20, ty: 10, k: 2 }, true);
  assert.deepEqual(zoomed.box, { left: 200, top: 110, width: 20, height: 50 });
  assert.deepEqual(zoomed.world, { x1: 90, y1: 50, x2: 100, y2: 75 });

  // Start scrolled far right/bottom of viewport clamps right/bottom edges to host+2.
  const farRightBottom = computeMarqueeGeometry({ x: 900, y: 800 }, down, { clientX: 100, clientY: 80 }, host, { tx: 0, ty: 0, k: 1 }, true);
  assert.deepEqual(farRightBottom.box, { left: 100, top: 80, width: 302, height: 222 });
});

test("intersectsWorldBox: overlap, non-overlap, edge-touch, offscreen", () => {
  const world = { x1: 100, y1: 200, x2: 300, y2: 800 };
  assert.equal(intersectsWorldBox(150, 250, 40, 20, world), true);
  assert.equal(intersectsWorldBox(80, 190, 30, 20, world), true);
  assert.equal(intersectsWorldBox(200, 1200, 50, 30, world), false);
  // Touching edges does not intersect (strict inequality, matching DOM marquee check).
  assert.equal(intersectsWorldBox(60, 250, 40, 20, world), false);
  assert.equal(intersectsWorldBox(300, 250, 40, 20, world), false);
  assert.equal(intersectsWorldBox(150, 180, 40, 20, world), false);
  assert.equal(intersectsWorldBox(150, 800, 40, 20, world), false);
  // Negative / far offscreen world coordinates work identically.
  assert.equal(intersectsWorldBox(-500, -300, 80, 40, { x1: -600, y1: -400, x2: -450, y2: -280 }), true);
});

test("clampEmbeddedPan: inside bounds, edge clamp, already outside, small vs large map", () => {
  // Map larger than viewport: bounds [0..1000] x [0..800], view 400 x 300, k=1 -> m=(200,150)
  // min=(200-1000=-800, 150-800=-650), max=(400-200=200, 300-150=150)
  const big = { x: 0, y: 0, w: 1000, h: 800 };
  const view = { width: 400, height: 300 };

  assert.deepEqual(clampEmbeddedPan({ tx: 0, ty: 0 }, { tx: -100, ty: -50 }, big, 1, view), { tx: -100, ty: -50 });
  assert.deepEqual(clampEmbeddedPan({ tx: -700, ty: -600 }, { tx: -950, ty: -720 }, big, 1, view), { tx: -800, ty: -650 });
  assert.deepEqual(clampEmbeddedPan({ tx: 100, ty: 100 }, { tx: 260, ty: 210 }, big, 1, view), { tx: 200, ty: 150 });

  // Already outside min: blocks moving further outward, allows moving back inward.
  assert.deepEqual(clampEmbeddedPan({ tx: -900, ty: -700 }, { tx: -950, ty: -720 }, big, 1, view), { tx: -900, ty: -700 });
  assert.deepEqual(clampEmbeddedPan({ tx: -900, ty: -700 }, { tx: -850, ty: -680 }, big, 1, view), { tx: -850, ty: -680 });

  // Already outside max: blocks moving further outward, allows moving back inward.
  assert.deepEqual(clampEmbeddedPan({ tx: 250, ty: 220 }, { tx: 280, ty: 260 }, big, 1, view), { tx: 250, ty: 220 });
  assert.deepEqual(clampEmbeddedPan({ tx: 250, ty: 220 }, { tx: 220, ty: 180 }, big, 1, view), { tx: 220, ty: 180 });

  // Map smaller than viewport: bounds [0..200] x [0..100], view 400 x 300, k=1 -> m=(100,50)
  // min=(100-200=-100, 50-100=-50), max=(400-100=300, 300-50=250)
  const small = { x: 0, y: 0, w: 200, h: 100 };
  assert.deepEqual(clampEmbeddedPan({ tx: 50, ty: 50 }, { tx: -180, ty: 320 }, small, 1, view), { tx: -100, ty: 250 });

  // Zoomed map (k=0.5) scales span correctly.
  assert.deepEqual(clampEmbeddedPan({ tx: 0, ty: 0 }, { tx: -500, ty: -400 }, big, 0.5, view), { tx: -300, ty: -250 });
});

test("pickPrimaryId: prefers last mounted visible node, then mounted, then last selected", () => {
  assert.equal(pickPrimaryId([], new Set()), null);

  const mounted = new Set(["a", "b", "c"]);
  const visible = new Set(["a", "b"]);
  // "d" unmounted, "c" mounted offscreen, "b" mounted & visible -> picks "b".
  assert.equal(pickPrimaryId(["a", "b", "c", "d"], mounted, (id) => visible.has(id)), "b");

  // None visible, falls back to last mounted ("c").
  assert.equal(pickPrimaryId(["a", "b", "c", "d"], mounted, () => false), "c");

  // Without visibility predicate, picks last mounted ("c").
  assert.equal(pickPrimaryId(["a", "b", "c", "d"], mounted), "c");

  // None mounted, falls back to last selected ("d").
  assert.equal(pickPrimaryId(["a", "b", "c", "d"], new Set()), "d");
});
