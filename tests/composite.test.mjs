import assert from 'node:assert/strict';
import { createServer } from 'vite';

function createRaster(w, h, bg = 255) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = bg;
    data[i * 4 + 1] = bg;
    data[i * 4 + 2] = bg;
    data[i * 4 + 3] = 255;
  }
  return { width: w, height: h, data };
}

function setPx(img, x, y, v = 20) {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  img.data[i] = v;
  img.data[i + 1] = v;
  img.data[i + 2] = v;
  img.data[i + 3] = 255;
}

function pointInPoly(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function drawPoly(img, pts, v = 20) {
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (pointInPoly(x, y, pts)) setPx(img, x, y, v);
    }
  }
}

function drawLine(img, x0, y0, x1, y1, r = 2, v = 20) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(x0 + ((x1 - x0) * s) / steps);
    const y = Math.round(y0 + ((y1 - y0) * s) / steps);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) setPx(img, x + dx, y + dy, v);
    }
  }
}

function drawOutline(img, pts, r = 2, v = 20) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    drawLine(img, a[0], a[1], b[0], b[1], r, v);
  }
}

function drawEllipse(img, cx, cy, rx, ry, v = 20) {
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0) setPx(img, x, y, v);
    }
  }
}

function regPoly(cx, cy, r, n, rot = -Math.PI / 2) {
  return Array.from({ length: n }, (_, i) => [
    cx + r * Math.cos(rot + (i * 2 * Math.PI) / n),
    cy + r * Math.sin(rot + (i * 2 * Math.PI) / n),
  ]);
}

const server = await createServer({ logLevel: 'error' });

try {
  const {
    COMPOSITE_PRESETS,
    decomposeCompositeShape,
    computeCompositeFromEdges,
    computeCompositeFromParts,
    snapPolygonToOrthogonal,
    outerPerimeter,
    shoelaceArea,
  } = await server.ssrLoadModule('/src/geometry/compositeShape.ts');

  const {
    analyzeCanvasImageData,
    canvasShapeDetector,
    setShapeDetectorProvider,
    getShapeDetectorProvider,
  } = await server.ssrLoadModule('/src/geometry/imageDetector.ts');

  // 1. L-Shape (notched 6-sided polygon)
  const lShape = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 4 },
    { x: 4, y: 4 },
    { x: 4, y: 10 },
    { x: 0, y: 10 },
  ];
  const lRes = decomposeCompositeShape(lShape);
  assert.equal(lRes.method, 'orthogonal-rectangles');
  assert.equal(lRes.parts.length, 2);
  assert.equal(lRes.shoelaceArea, 64);
  assert.equal(lRes.partsAreaSum, 64);
  assert.ok(lRes.areaDelta < 1e-9);
  assert.equal(lRes.outerPerimeter, 40);
  // Sum of parts' individual perimeters would double-count the 4-unit interior seam
  const naivePartsPerim = lRes.parts.reduce((acc, p) => acc + outerPerimeter(p.vertices), 0);
  assert.equal(naivePartsPerim, 48);
  assert.equal(lRes.internalCuts.length, 1);
  assert.equal(lRes.internalCuts[0].length, 4);
  assert.equal(naivePartsPerim - 2 * lRes.internalCuts[0].length, lRes.outerPerimeter);
  console.log('✓ L-shape (6 sides): Shoelace === Parts Sum (64), outer perimeter excludes shared seam (40 vs naive 48)');

  // 2. U-Shape (8-sided concave polygon)
  const uRes = decomposeCompositeShape(COMPOSITE_PRESETS.find((p) => p.id === 'u-shape').vertices);
  assert.equal(uRes.method, 'orthogonal-rectangles');
  assert.equal(uRes.parts.length, 3);
  assert.equal(uRes.shoelaceArea, 66);
  assert.equal(uRes.partsAreaSum, 66);
  assert.ok(uRes.areaDelta < 1e-9);
  assert.equal(uRes.outerPerimeter, 50);
  assert.equal(uRes.internalCuts.length, 2);
  console.log('✓ U-shape (8 sides): Shoelace === 3 Rectangles Sum (66), excludes 2 shared cuts (perimeter 50)');

  // 3. House (Triangle + Rectangle 5-sided composite)
  const house = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 6 },
    { x: 5, y: 10 },
    { x: 0, y: 6 },
  ];
  const hRes = decomposeCompositeShape(house);
  assert.equal(hRes.method, 'rect-and-triangle');
  assert.equal(hRes.parts.length, 2);
  assert.equal(hRes.shoelaceArea, 80); // 10*6 + 0.5*10*4
  assert.equal(hRes.partsAreaSum, 80);
  assert.ok(hRes.areaDelta < 1e-9);
  const expectedHousePerim = 10 + 6 + Math.hypot(5, 4) + Math.hypot(5, 4) + 6;
  assert.ok(Math.abs(hRes.outerPerimeter - expectedHousePerim) < 1e-9);
  assert.equal(hRes.internalCuts.length, 1);
  assert.ok(Math.abs(hRes.internalCuts[0].length - 10) < 1e-9);
  console.log('✓ Rectangle + Triangle composite: Shoelace === Rect + Tri Sum (80), excludes 10-unit shared base');

  // 4. Stepped & T-Shape presets
  for (const id of ['stepped', 't-shape']) {
    const preset = COMPOSITE_PRESETS.find((p) => p.id === id);
    const res = decomposeCompositeShape(preset.vertices);
    assert.ok(res.areaDelta < 1e-6, `${id} area delta ${res.areaDelta}`);
    assert.equal(res.method, 'orthogonal-rectangles');
    console.log(`✓ ${preset.label}: ${res.parts.length} rectangles, area=${res.shoelaceArea}, perim=${res.outerPerimeter}`);
  }

  // 5. General concave polygon -> Ear-Clipping triangulation fallback
  const chevron = [
    { x: 0, y: 0 },
    { x: 5, y: 3 },
    { x: 10, y: 0 },
    { x: 5, y: 10 },
  ];
  const cRes = decomposeCompositeShape(chevron);
  assert.equal(cRes.method, 'ear-clipping');
  assert.equal(cRes.parts.length, 2);
  assert.ok(Math.abs(cRes.shoelaceArea - shoelaceArea(chevron)) < 1e-9);
  assert.ok(Math.abs(cRes.partsAreaSum - cRes.shoelaceArea) < 1e-9);
  console.log('✓ Concave chevron: Ear-clipping fallback matches Shoelace exactly');

  // 6. Orthogonal snap & consistency warnings
  const wobblyL = [
    { x: 0, y: 0.2 },
    { x: 10.1, y: -0.1 },
    { x: 9.9, y: 4.2 },
    { x: 3.9, y: 3.8 },
    { x: 4.2, y: 10.1 },
    { x: -0.1, y: 9.9 },
  ];
  const snapped = snapPolygonToOrthogonal(wobblyL);
  assert.equal(decomposeCompositeShape(snapped).method, 'orthogonal-rectangles');

  const badEdgeCheck = computeCompositeFromEdges(lRes, ['10', '4', '6', '6', '4', '14'], 'cm');
  assert.equal(badEdgeCheck.isConsistent, false);
  assert.ok(badEdgeCheck.closureWarnings.length > 0);

  const partCheck = computeCompositeFromParts(
    lRes,
    {
      [lRes.parts[0].id]: { primary: '4', secondary: '6' },
      [lRes.parts[1].id]: { primary: '10', secondary: '4' },
    },
    'cm'
  );
  assert.equal(partCheck.totalAreaPartsSum, 64);
  console.log('✓ Snap 90°, edge closure warnings, and part-by-part math verified');

  // 7. Raster contour extraction (filled, hollow + internal dash, U-shape, simple shapes)
  const lPts = [[30, 25], [85, 25], [85, 115], [165, 115], [165, 165], [30, 165]];
  const lFilled = createRaster(200, 190);
  drawPoly(lFilled, lPts);
  const rL = analyzeCanvasImageData(lFilled);
  assert.equal(rL.isComposite, true);
  assert.ok(rL.diagnostics.reflexVertexCount >= 1);

  const lHollow = createRaster(200, 190);
  drawOutline(lHollow, lPts, 2);
  drawLine(lHollow, 48, 120, 72, 120, 1);
  assert.equal(analyzeCanvasImageData(lHollow, { includeInternalLines: false }).internalSegments.length, 0);
  assert.ok(analyzeCanvasImageData(lHollow, { includeInternalLines: true }).internalSegments.length >= 1);

  const uPts = [[25, 30], [70, 30], [70, 115], [130, 115], [130, 30], [175, 30], [175, 160], [25, 160]];
  const uImg = createRaster(200, 190);
  drawPoly(uImg, uPts);
  const rU = analyzeCanvasImageData(uImg);
  assert.equal(rU.isComposite, true);
  assert.ok(rU.diagnostics.reflexVertexCount >= 2);

  // Classic simple shape regressions
  const sqImg = createRaster(180, 180);
  drawPoly(sqImg, [[35, 35], [145, 35], [145, 145], [35, 145]]);
  assert.equal(analyzeCanvasImageData(sqImg).shapeId, 'square');

  const circImg = createRaster(180, 180);
  drawEllipse(circImg, 90, 90, 60, 60);
  assert.equal(analyzeCanvasImageData(circImg).shapeId, 'circle');

  const octImg = createRaster(180, 180);
  drawPoly(octImg, regPoly(90, 90, 62, 8, Math.PI / 8));
  assert.equal(analyzeCanvasImageData(octImg).shapeId, 'regular-polygon');

  // 8. Provider hook check
  setShapeDetectorProvider({ name: 'vision-stub', detect: async () => rL });
  assert.equal(getShapeDetectorProvider().name, 'vision-stub');
  setShapeDetectorProvider(canvasShapeDetector);

  console.log('\n✅ All composite, raster contour, and regression tests passed!');
} finally {
  await server.close();
}
