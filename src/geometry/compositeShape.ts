import { formatNumber, formatStepNumber, getAreaUnit, getPerimeterUnit } from './units';
import type { Unit } from './types';

export interface Point2D {
  x: number;
  y: number;
}

export interface InternalSegment {
  a: Point2D;
  b: Point2D;
}

export type CompositePartKind = 'rectangle' | 'square' | 'triangle';

export interface CompositePart {
  id: string;
  label: string; // e.g., "Part A"
  kind: CompositePartKind;
  name: string; // e.g., "Rectangle"
  vertices: Point2D[];
  area: number;
  color: string;
  /** Axis-aligned or local-frame dimensions for user editing in Part-to-Part mode */
  width?: number;
  height?: number;
  base?: number;
  triHeight?: number;
}

export interface CutEdge {
  a: Point2D;
  b: Point2D;
  length: number;
}

export interface CompositePartitionResult {
  vertices: Point2D[]; // normalized CCW
  parts: CompositePart[];
  method: 'orthogonal-rectangles' | 'rect-and-triangle' | 'ear-clipping';
  shoelaceArea: number;
  partsAreaSum: number;
  areaDelta: number;
  outerPerimeter: number;
  edgeLengths: number[];
  reflexIndices: number[];
  internalCuts: CutEdge[];
  isOrthogonal: boolean;
  isSimple: boolean;
  solidity: number;
  classificationLabel: string;
}

export interface CompositeEdgeMetrics {
  scaleFactor: number;
  /** Per-edge ratio relative to traced shape length (1.0 = exact proportional match) */
  edgeConsistencyWarnings: string[];
  closureWarnings: string[];
  totalPerimeter: number;
  totalAreaShoelace: number;
  totalAreaPartsSum: number;
  scaledParts: Array<CompositePart & { scaledArea: number; formulaText: string; expressionText: string }>;
  areaFormulaSteps: string[];
  perimeterFormulaSteps: string[];
  isConsistent: boolean;
}

export interface CompositePartOverride {
  primary: string; // width for rect/square, base for triangle
  secondary: string; // height for rect/triangle
}

export interface CompositePartModeMetrics {
  parts: Array<
    CompositePart & {
      enteredPrimary: number;
      enteredSecondary: number;
      computedArea: number;
      formulaText: string;
      expressionText: string;
      areaRatioToTraced: number;
    }
  >;
  totalAreaPartsSum: number;
  expectedScaledShoelaceArea: number;
  totalPerimeterEstimate: number;
  consistencyWarnings: string[];
  hasInvalidInput: boolean;
}

export const PART_PALETTE = [
  '#4F46E5', // Indigo
  '#0D9488', // Teal
  '#D97706', // Amber
  '#7C3AED', // Violet
  '#E11D48', // Rose
  '#0284C7', // Sky
  '#059669', // Emerald
  '#EA580C', // Orange
];

const EPS = 1e-6;

export function distance(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Signed Shoelace area: positive for CCW polygons (in standard math Y-up),
 * negative for CW. Always returns signed value.
 */
export function signedShoelaceArea(vertices: Point2D[]): number {
  const n = vertices.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function shoelaceArea(vertices: Point2D[]): number {
  return Math.abs(signedShoelaceArea(vertices));
}

/**
 * Ensures vertices are ordered counter-clockwise in standard math coordinates
 * (positive signed area).
 */
export function ensureCCW(vertices: Point2D[]): Point2D[] {
  if (vertices.length < 3) return vertices.slice();
  return signedShoelaceArea(vertices) < 0 ? vertices.slice().reverse() : vertices.slice();
}

export function outerEdgeLengths(vertices: Point2D[]): number[] {
  const n = vertices.length;
  if (n < 2) return [];
  const lengths: number[] = [];
  for (let i = 0; i < n; i++) {
    lengths.push(distance(vertices[i], vertices[(i + 1) % n]));
  }
  return lengths;
}

export function outerPerimeter(vertices: Point2D[]): number {
  return outerEdgeLengths(vertices).reduce((acc, l) => acc + l, 0);
}

function cross(o: Point2D, a: Point2D, b: Point2D): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/**
 * Returns indices of reflex (concave, interior angle > 180°) vertices
 * for a CCW polygon in standard math coordinates.
 */
export function findReflexVertices(ccwVertices: Point2D[]): number[] {
  const n = ccwVertices.length;
  if (n < 4) return [];
  const reflex: number[] = [];
  for (let i = 0; i < n; i++) {
    const prev = ccwVertices[(i - 1 + n) % n];
    const curr = ccwVertices[i];
    const next = ccwVertices[(i + 1) % n];
    const c = cross(prev, curr, next);
    if (c < -1e-4) {
      reflex.push(i);
    }
  }
  return reflex;
}

/**
 * Computes convex hull using Andrew's monotone chain.
 */
export function convexHull(points: Point2D[]): Point2D[] {
  if (points.length <= 3) return points.slice();
  const sorted = points.slice().sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
  const lower: Point2D[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point2D[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function segmentsProperlyIntersect(a: Point2D, b: Point2D, c: Point2D, d: Point2D): boolean {
  const d1 = cross(a, b, c);
  const d2 = cross(a, b, d);
  const d3 = cross(c, d, a);
  const d4 = cross(c, d, b);
  if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) &&
      ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) {
    return true;
  }
  return false;
}

export function isSimplePolygon(vertices: Point2D[]): boolean {
  const n = vertices.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const a1 = vertices[i];
    const a2 = vertices[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const b1 = vertices[j];
      const b2 = vertices[(j + 1) % n];
      if (segmentsProperlyIntersect(a1, a2, b1, b2)) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Ray-casting point-in-polygon check.
 */
export function pointInPolygon(pt: Point2D, polygon: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Removes duplicate/near-collinear consecutive vertices cleanly.
 */
export function removeCollinearVertices(vertices: Point2D[], angleTolDeg = 4): Point2D[] {
  const pts = vertices.filter((p, i) => {
    const prev = vertices[(i - 1 + vertices.length) % vertices.length];
    return distance(p, prev) > 1e-3;
  });
  if (pts.length <= 3) return pts;

  const result: Point2D[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const m1 = Math.hypot(v1x, v1y);
    const m2 = Math.hypot(v2x, v2y);
    if (m1 < EPS || m2 < EPS) continue;
    const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
    const turnDeg = (Math.acos(cos) * 180) / Math.PI;
    if (turnDeg > angleTolDeg) {
      result.push(curr);
    }
  }
  return result.length >= 3 ? result : pts;
}

/**
 * Standard Ramer–Douglas–Peucker simplification on an open polyline.
 */
function pointToSegmentDist(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return distance(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function rdpOpen(points: Point2D[], epsilon: number): Point2D[] {
  if (points.length <= 2) return points.slice();
  const first = points[0];
  const last = points[points.length - 1];
  let maxDist = -1;
  let index = 0;

  for (let i = 1; i < points.length - 1; i++) {
    const d = pointToSegmentDist(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }

  if (maxDist > epsilon) {
    const left = rdpOpen(points.slice(0, index + 1), epsilon);
    const right = rdpOpen(points.slice(index), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [first, last];
}

/**
 * Simplifies a closed ordered boundary contour using Douglas-Peucker while
 * faithfully preserving concave (reflex) corners.
 */
export function simplifyClosedContourRDP(contour: Point2D[], epsilon: number): Point2D[] {
  if (contour.length <= 4) return contour.slice();

  // Pick the point farthest from contour[0] to split closed loop cleanly into 2 chains
  let farIdx = 0;
  let maxD = -1;
  for (let i = 1; i < contour.length; i++) {
    const d = distance(contour[0], contour[i]);
    if (d > maxD) {
      maxD = d;
      farIdx = i;
    }
  }

  const chain1 = contour.slice(0, farIdx + 1);
  const chain2 = contour.slice(farIdx).concat([contour[0]]);

  const sim1 = rdpOpen(chain1, epsilon);
  const sim2 = rdpOpen(chain2, epsilon);

  const merged = sim1.slice(0, -1).concat(sim2.slice(0, -1));
  return removeCollinearVertices(merged, 8);
}

/**
 * Estimates the dominant orthogonal orientation angle (in radians within [-π/4, π/4])
 * weighted by edge lengths so rotated/skewed L-shapes can be aligned cleanly.
 */
export function estimateDominantAngle(vertices: Point2D[]): number {
  const n = vertices.length;
  if (n < 2) return 0;

  let sumCos = 0;
  let sumSin = 0;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    const len = distance(a, b);
    if (len < EPS) continue;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    // Multiply by 4 so 0°, 90°, 180°, 270° all reinforce the same vector
    sumCos += len * Math.cos(4 * angle);
    sumSin += len * Math.sin(4 * angle);
  }
  if (Math.hypot(sumCos, sumSin) < EPS) return 0;
  return Math.atan2(sumSin, sumCos) / 4;
}

function rotatePoint(p: Point2D, angleRad: number, origin: Point2D = { x: 0, y: 0 }): Point2D {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return {
    x: origin.x + dx * c - dy * s,
    y: origin.y + dx * s + dy * c,
  };
}

/**
 * Returns true if every edge of the polygon is within `tolDeg` of horizontal or vertical
 * (optionally checked inside its dominant rotated frame).
 */
export function isOrthogonalPolygon(vertices: Point2D[], tolDeg = 6): boolean {
  const n = vertices.length;
  if (n < 4) return false;
  const angle = estimateDominantAngle(vertices);
  const aligned = vertices.map((p) => rotatePoint(p, -angle));

  for (let i = 0; i < n; i++) {
    const a = aligned[i];
    const b = aligned[(i + 1) % n];
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    if (dx < EPS && dy < EPS) continue;
    const deg = (Math.atan2(Math.min(dx, dy), Math.max(dx, dy)) * 180) / Math.PI;
    if (deg > tolDeg) return false;
  }
  return true;
}

/**
 * Snaps hand-drawn edges that are close to horizontal/vertical into clean orthogonal
 * segments (preserving dominant photo tilt if desired, or un-rotating to screen axes).
 */
export function snapPolygonToOrthogonal(vertices: Point2D[], straightenTilt = true): Point2D[] {
  const n = vertices.length;
  if (n < 3) return vertices.slice();

  const domAngle = estimateDominantAngle(vertices);
  const cx = vertices.reduce((s, p) => s + p.x, 0) / n;
  const cy = vertices.reduce((s, p) => s + p.y, 0) / n;
  const origin = { x: cx, y: cy };

  const aligned = vertices.map((p) => rotatePoint(p, -domAngle, origin));

  // Classify each edge as horizontal or vertical based on dominant component
  const isHoriz: boolean[] = [];
  for (let i = 0; i < n; i++) {
    const a = aligned[i];
    const b = aligned[(i + 1) % n];
    isHoriz.push(Math.abs(b.x - a.x) >= Math.abs(b.y - a.y));
  }

  // Merge consecutive edges with the same orientation by averaging their fixed coord
  const result = aligned.map((p) => ({ ...p }));
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      if (isHoriz[i]) {
        const avgY = (result[i].y + result[next].y) / 2;
        result[i].y = avgY;
        result[next].y = avgY;
      } else {
        const avgX = (result[i].x + result[next].x) / 2;
        result[i].x = avgX;
        result[next].x = avgX;
      }
    }
  }

  const cleaned = removeCollinearVertices(result, 6);
  const finalPts = straightenTilt
    ? cleaned
    : cleaned.map((p) => rotatePoint(p, domAngle, origin));
  return ensureCCW(finalPts);
}

/**
 * Computes internal cut edges shared between adjacent parts (excluded from outer perimeter).
 */
function findInternalCuts(parts: CompositePart[]): CutEdge[] {
  const cuts: CutEdge[] = [];
  const seen = new Set<string>();

  const keyFor = (p1: Point2D, p2: Point2D) => {
    const a = `${Math.round(p1.x * 100)},${Math.round(p1.y * 100)}`;
    const b = `${Math.round(p2.x * 100)},${Math.round(p2.y * 100)}`;
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  };

  for (let i = 0; i < parts.length; i++) {
    const pi = parts[i].vertices;
    for (let j = i + 1; j < parts.length; j++) {
      const pj = parts[j].vertices;
      for (let ei = 0; ei < pi.length; ei++) {
        const a1 = pi[ei];
        const a2 = pi[(ei + 1) % pi.length];
        for (let ej = 0; ej < pj.length; ej++) {
          const b1 = pj[ej];
          const b2 = pj[(ej + 1) % pj.length];

          // Check collinear overlap
          const abx = a2.x - a1.x;
          const aby = a2.y - a1.y;
          const lenA = Math.hypot(abx, aby);
          if (lenA < EPS) continue;

          if (
            Math.abs(cross(a1, a2, b1)) / lenA > 0.05 ||
            Math.abs(cross(a1, a2, b2)) / lenA > 0.05
          ) {
            continue;
          }

          // Project b1, b2 onto segment [a1, a2]
          const t1 = ((b1.x - a1.x) * abx + (b1.y - a1.y) * aby) / (lenA * lenA);
          const t2 = ((b2.x - a1.x) * abx + (b2.y - a1.y) * aby) / (lenA * lenA);
          const lo = Math.max(0, Math.min(t1, t2));
          const hi = Math.min(1, Math.max(t1, t2));
          if (hi - lo > 0.02) {
            const p1 = { x: a1.x + lo * abx, y: a1.y + lo * aby };
            const p2 = { x: a1.x + hi * abx, y: a1.y + hi * aby };
            const k = keyFor(p1, p2);
            if (!seen.has(k)) {
              seen.add(k);
              cuts.push({ a: p1, b: p2, length: distance(p1, p2) });
            }
          }
        }
      }
    }
  }
  return cuts;
}

/**
 * Splits an orthogonal polygon into minimal non-overlapping Rectangles/Squares
 * using coordinate compression + greedy adjacent merging.
 */
function partitionOrthogonal(ccwVertices: Point2D[]): CompositePart[] | null {
  const domAngle = estimateDominantAngle(ccwVertices);
  const cx = ccwVertices.reduce((s, p) => s + p.x, 0) / ccwVertices.length;
  const cy = ccwVertices.reduce((s, p) => s + p.y, 0) / ccwVertices.length;
  const origin = { x: cx, y: cy };

  const aligned = ccwVertices.map((p) => rotatePoint(p, -domAngle, origin));

  // Cluster near-equal x and y coordinates cleanly
  const cluster = (values: number[], tol = 1e-2): number[] => {
    const sorted = values.slice().sort((a, b) => a - b);
    const groups: number[][] = [];
    for (const v of sorted) {
      if (!groups.length || v - groups[groups.length - 1][0] > tol) {
        groups.push([v]);
      } else {
        groups[groups.length - 1].push(v);
      }
    }
    return groups.map((g) => g.reduce((a, b) => a + b, 0) / g.length);
  };

  const xs = cluster(aligned.map((p) => p.x));
  const ys = cluster(aligned.map((p) => p.y));
  if (xs.length < 2 || ys.length < 2) return null;

  interface RectCell {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  }

  let rects: RectCell[] = [];
  for (let yi = 0; yi < ys.length - 1; yi++) {
    for (let xi = 0; xi < xs.length - 1; xi++) {
      const mid = { x: (xs[xi] + xs[xi + 1]) / 2, y: (ys[yi] + ys[yi + 1]) / 2 };
      if (pointInPolygon(mid, aligned)) {
        rects.push({ x0: xs[xi], y0: ys[yi], x1: xs[xi + 1], y1: ys[yi + 1] });
      }
    }
  }

  if (rects.length === 0) return null;

  // Greedily merge adjacent rectangles sharing exact full edge (horizontal then vertical)
  const mergeRects = (list: RectCell[], horizontalFirst: boolean): RectCell[] => {
    const out = list.map((r) => ({ ...r }));
    const tryMerge = (horizontal: boolean) => {
      let merged = true;
      while (merged) {
        merged = false;
        for (let i = 0; i < out.length && !merged; i++) {
          for (let j = i + 1; j < out.length && !merged; j++) {
            const a = out[i];
            const b = out[j];
            if (horizontal) {
              if (
                Math.abs(a.y0 - b.y0) < EPS &&
                Math.abs(a.y1 - b.y1) < EPS &&
                (Math.abs(a.x1 - b.x0) < EPS || Math.abs(b.x1 - a.x0) < EPS)
              ) {
                a.x0 = Math.min(a.x0, b.x0);
                a.x1 = Math.max(a.x1, b.x1);
                out.splice(j, 1);
                merged = true;
              }
            } else {
              if (
                Math.abs(a.x0 - b.x0) < EPS &&
                Math.abs(a.x1 - b.x1) < EPS &&
                (Math.abs(a.y1 - b.y0) < EPS || Math.abs(b.y1 - a.y0) < EPS)
              ) {
                a.y0 = Math.min(a.y0, b.y0);
                a.y1 = Math.max(a.y1, b.y1);
                out.splice(j, 1);
                merged = true;
              }
            }
          }
        }
      }
    };
    if (horizontalFirst) {
      tryMerge(true);
      tryMerge(false);
    } else {
      tryMerge(false);
      tryMerge(true);
    }
    return out;
  };

  const mergedH = mergeRects(rects, true);
  const mergedV = mergeRects(rects, false);
  const best = mergedH.length <= mergedV.length ? mergedH : mergedV;

  // Verify exact area match against Shoelace ground truth
  const targetArea = shoelaceArea(ccwVertices);
  const rectAreaSum = best.reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
  if (Math.abs(rectAreaSum - targetArea) > Math.max(0.01, targetArea * 0.015)) {
    return null;
  }

  // Sort parts nicely top-to-bottom, left-to-right
  best.sort((a, b) => (Math.abs(b.y1 - a.y1) > EPS ? b.y1 - a.y1 : a.x0 - b.x0));

  return best.map((r, idx) => {
    const w = r.x1 - r.x0;
    const h = r.y1 - r.y0;
    const isSq = Math.max(w, h) / Math.max(EPS, Math.min(w, h)) <= 1.06;
    const localPts: Point2D[] = [
      { x: r.x0, y: r.y0 },
      { x: r.x1, y: r.y0 },
      { x: r.x1, y: r.y1 },
      { x: r.x0, y: r.y1 },
    ];
    const worldPts = localPts.map((p) => rotatePoint(p, domAngle, origin));
    return {
      id: `part-${idx}`,
      label: `Part ${String.fromCharCode(65 + idx)}`,
      kind: isSq ? 'square' : 'rectangle',
      name: isSq ? 'Square' : 'Rectangle',
      vertices: ensureCCW(worldPts),
      area: w * h,
      color: PART_PALETTE[idx % PART_PALETTE.length],
      width: w,
      height: h,
    };
  });
}

/**
 * Checks if a 4-vertex polygon is a clean rectangle and returns its dimensions.
 */
function asRectangle(pts: Point2D[]): { width: number; height: number } | null {
  if (pts.length !== 4) return null;
  const s = outerEdgeLengths(pts);
  if (Math.abs(s[0] - s[2]) > Math.max(0.05, s[0] * 0.04)) return null;
  if (Math.abs(s[1] - s[3]) > Math.max(0.05, s[1] * 0.04)) return null;
  // Check right angles
  for (let i = 0; i < 4; i++) {
    const p = pts[(i + 3) % 4];
    const c = pts[i];
    const n = pts[(i + 1) % 4];
    const v1x = p.x - c.x;
    const v1y = p.y - c.y;
    const v2x = n.x - c.x;
    const v2y = n.y - c.y;
    const dot = Math.abs(v1x * v2x + v1y * v2y);
    const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
    if (mag === 0 || dot / mag > 0.12) return null;
  }
  return { width: (s[0] + s[2]) / 2, height: (s[1] + s[3]) / 2 };
}

/**
 * Detects classic composite "House" / Rectangle + Triangle 5-sided polygons
 * so they decompose cleanly into 1 Rectangle + 1 Triangle instead of 3 triangles.
 */
function partitionRectPlusTriangle(ccwVertices: Point2D[]): CompositePart[] | null {
  const n = ccwVertices.length;
  if (n !== 5) return null;

  for (let i = 0; i < n; i++) {
    // Try removing vertex i (apex of triangle):
    // remaining 4 vertices form candidate rectangle
    const triPts = [
      ccwVertices[(i - 1 + n) % n],
      ccwVertices[i],
      ccwVertices[(i + 1) % n],
    ];
    const quadPts = [
      ccwVertices[(i + 1) % n],
      ccwVertices[(i + 2) % n],
      ccwVertices[(i + 3) % n],
      ccwVertices[(i + 4) % n],
    ];
    const rectInfo = asRectangle(quadPts);
    if (!rectInfo) continue;

    const triArea = shoelaceArea(triPts);
    const rectArea = shoelaceArea(quadPts);
    const total = shoelaceArea(ccwVertices);
    if (Math.abs(triArea + rectArea - total) > Math.max(0.01, total * 0.015)) continue;

    const baseLen = distance(triPts[0], triPts[2]);
    const triH = baseLen > EPS ? (2 * triArea) / baseLen : 0;
    const isSq =
      Math.max(rectInfo.width, rectInfo.height) / Math.max(EPS, Math.min(rectInfo.width, rectInfo.height)) <= 1.06;

    return [
      {
        id: 'part-0',
        label: 'Part A',
        kind: isSq ? 'square' : 'rectangle',
        name: isSq ? 'Square' : 'Rectangle',
        vertices: ensureCCW(quadPts),
        area: rectArea,
        color: PART_PALETTE[0],
        width: rectInfo.width,
        height: rectInfo.height,
      },
      {
        id: 'part-1',
        label: 'Part B',
        kind: 'triangle',
        name: 'Triangle',
        vertices: ensureCCW(triPts),
        area: triArea,
        color: PART_PALETTE[1],
        base: baseLen,
        triHeight: triH,
      },
    ];
  }
  return null;
}

/**
 * Deterministic ear-clipping triangulation for any simple polygon (convex or concave).
 */
export function earClipTriangulate(ccwVertices: Point2D[]): CompositePart[] {
  const remaining = ensureCCW(ccwVertices).slice();
  const triangles: Point2D[][] = [];
  let guard = 0;

  while (remaining.length > 3 && guard < remaining.length * remaining.length + 10) {
    guard++;
    const n = remaining.length;
    let clipped = false;

    for (let i = 0; i < n; i++) {
      const prev = remaining[(i - 1 + n) % n];
      const curr = remaining[i];
      const next = remaining[(i + 1) % n];

      // Must be a strictly convex corner (left turn for CCW)
      if (cross(prev, curr, next) <= EPS) continue;

      const tri = [prev, curr, next];
      // No other vertex may lie inside or on this ear triangle
      let hasInside = false;
      for (let j = 0; j < n; j++) {
        if (j === (i - 1 + n) % n || j === i || j === (i + 1) % n) continue;
        if (pointInTriangle(remaining[j], prev, curr, next)) {
          hasInside = true;
          break;
        }
      }

      if (!hasInside) {
        triangles.push(tri);
        remaining.splice(i, 1);
        clipped = true;
        break;
      }
    }

    if (!clipped) break;
  }

  if (remaining.length === 3) {
    triangles.push(remaining);
  }

  return triangles.map((tri, idx) => {
    const area = shoelaceArea(tri);
    const baseLen = distance(tri[0], tri[1]);
    const h = baseLen > EPS ? (2 * area) / baseLen : 0;
    return {
      id: `part-${idx}`,
      label: `Part ${String.fromCharCode(65 + idx)}`,
      kind: 'triangle',
      name: 'Triangle',
      vertices: ensureCCW(tri),
      area,
      color: PART_PALETTE[idx % PART_PALETTE.length],
      base: baseLen,
      triHeight: h,
    };
  });
}

function pointInTriangle(p: Point2D, a: Point2D, b: Point2D, c: Point2D): boolean {
  const c1 = cross(a, b, p);
  const c2 = cross(b, c, p);
  const c3 = cross(c, a, p);
  return c1 >= -EPS && c2 >= -EPS && c3 >= -EPS;
}

/**
 * Generates a human-friendly description of a composite/irregular polygon.
 */
export function classifyCompositeLabel(
  ccwVertices: Point2D[],
  reflexCount: number,
  isOrthogonal: boolean
): string {
  const n = ccwVertices.length;
  if (isOrthogonal) {
    if (n === 4) return 'Rectangle';
    if (n === 6 && reflexCount === 1) return 'L-Shape (6 sides)';
    if (n === 8 && reflexCount === 2) return 'U-Shape / T-Shape (8 sides)';
    if (n === 8 && reflexCount === 3) return 'Stepped Polygon (8 sides)';
    if (n === 12 && reflexCount === 4) return 'Cross / Plus Shape (12 sides)';
    return `Stepped Orthogonal (${n} sides)`;
  }
  if (n === 5 && reflexCount === 0) return 'Composite Pentagon (5 sides)';
  if (reflexCount > 0) return `Concave Polygon (${n} sides, ${reflexCount} notch${reflexCount > 1 ? 'es' : ''})`;
  return `Irregular Polygon (${n} sides)`;
}

/**
 * Master decomposition engine:
 * 1) Orthogonal rectangle partitioning (preferred for L-shapes, U-shapes, steps)
 * 2) Clean Rectangle + Triangle split (5-sided house/composite shapes)
 * 3) Deterministic Ear-Clipping triangulation fallback for any general concave polygon
 */
export function decomposeCompositeShape(rawVertices: Point2D[]): CompositePartitionResult {
  const cleaned = removeCollinearVertices(rawVertices, 4);
  const vertices = ensureCCW(cleaned);
  const totalArea = shoelaceArea(vertices);
  const edges = outerEdgeLengths(vertices);
  const perim = edges.reduce((a, b) => a + b, 0);
  const reflexIndices = findReflexVertices(vertices);
  const ortho = isOrthogonalPolygon(vertices, 7);
  const simple = isSimplePolygon(vertices);
  const hull = convexHull(vertices);
  const hullA = shoelaceArea(hull);
  const solidity = hullA > EPS ? Math.min(1, totalArea / hullA) : 0;

  let parts: CompositePart[] | null = null;
  let method: CompositePartitionResult['method'] = 'ear-clipping';

  if (ortho && simple) {
    const orthoParts = partitionOrthogonal(vertices);
    if (orthoParts && orthoParts.length > 0) {
      parts = orthoParts;
      method = 'orthogonal-rectangles';
    }
  }

  if (!parts && simple && vertices.length === 5) {
    const houseParts = partitionRectPlusTriangle(vertices);
    if (houseParts) {
      parts = houseParts;
      method = 'rect-and-triangle';
    }
  }

  if (!parts) {
    parts = earClipTriangulate(vertices);
    method = 'ear-clipping';
  }

  const partsAreaSum = parts.reduce((acc, p) => acc + p.area, 0);
  const internalCuts = findInternalCuts(parts);

  return {
    vertices,
    parts,
    method,
    shoelaceArea: totalArea,
    partsAreaSum,
    areaDelta: Math.abs(totalArea - partsAreaSum),
    outerPerimeter: perim,
    edgeLengths: edges,
    reflexIndices,
    internalCuts,
    isOrthogonal: ortho,
    isSimple: simple,
    solidity,
    classificationLabel: classifyCompositeLabel(vertices, reflexIndices.length, ortho),
  };
}

/**
 * Computes exact composite Area & Perimeter from Edge-by-Edge user inputs (`s1, s2, ...`),
 * validating proportionality consistency & orthogonal edge closure.
 */
export function computeCompositeFromEdges(
  partition: CompositePartitionResult,
  rawEdgeInputs: string[],
  unit: Unit
): CompositeEdgeMetrics {
  const tracedEdges = partition.edgeLengths;
  const entered = tracedEdges.map((_, i) => {
    const raw = (rawEdgeInputs[i] ?? '').trim();
    if (!raw) return NaN;
    const val = Number(raw);
    return Number.isFinite(val) && val > 0 ? val : NaN;
  });

  const validPairs: Array<{ idx: number; ratio: number; entered: number; traced: number }> = [];
  for (let i = 0; i < tracedEdges.length; i++) {
    if (Number.isFinite(entered[i]) && tracedEdges[i] > EPS) {
      validPairs.push({
        idx: i,
        ratio: entered[i] / tracedEdges[i],
        entered: entered[i],
        traced: tracedEdges[i],
      });
    }
  }

  // Median scale factor resists single outlier typos
  const ratios = validPairs.map((p) => p.ratio).sort((a, b) => a - b);
  const scaleFactor =
    ratios.length === 0
      ? 1
      : ratios.length % 2 === 1
      ? ratios[(ratios.length - 1) / 2]
      : (ratios[ratios.length / 2 - 1] + ratios[ratios.length / 2]) / 2;

  // Consistency check: warn if any entered edge deviates >15% from the traced polygon ratio
  const edgeConsistencyWarnings: string[] = [];
  for (const p of validPairs) {
    const dev = Math.abs(p.ratio - scaleFactor) / Math.max(EPS, scaleFactor);
    if (dev > 0.15) {
      edgeConsistencyWarnings.push(
        `Edge s${p.idx + 1} (${formatNumber(p.entered)} ${unit}) doesn't match the traced proportion (~${formatNumber(
          p.traced * scaleFactor
        )} ${unit} expected).`
      );
    }
  }

  // Orthogonal closure check (left edges sum === right edges sum, top === bottom)
  const closureWarnings: string[] = [];
  if (partition.isOrthogonal && validPairs.length === tracedEdges.length) {
    const domAngle = estimateDominantAngle(partition.vertices);
    const aligned = partition.vertices.map((pt) => rotatePoint(pt, -domAngle));
    let rightSum = 0;
    let leftSum = 0;
    let upSum = 0;
    let downSum = 0;
    for (let i = 0; i < aligned.length; i++) {
      const a = aligned[i];
      const b = aligned[(i + 1) % aligned.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (Math.abs(dx) >= Math.abs(dy)) {
        if (dx > 0) rightSum += entered[i];
        else leftSum += entered[i];
      } else {
        if (dy > 0) upSum += entered[i];
        else downSum += entered[i];
      }
    }
    const tol = Math.max(0.05, Math.max(rightSum, leftSum, upSum, downSum) * 0.02);
    if (Math.abs(rightSum - leftSum) > tol) {
      closureWarnings.push(
        `Horizontal edges don't close: → (${formatNumber(rightSum)} ${unit}) ≠ ← (${formatNumber(leftSum)} ${unit}).`
      );
    }
    if (Math.abs(upSum - downSum) > tol) {
      closureWarnings.push(
        `Vertical edges don't close: ↑ (${formatNumber(upSum)} ${unit}) ≠ ↓ (${formatNumber(downSum)} ${unit}).`
      );
    }
  }

  const totalAreaShoelace = partition.shoelaceArea * scaleFactor * scaleFactor;
  const totalPerimeter = entered.every((v) => Number.isFinite(v))
    ? entered.reduce((a, b) => a + b, 0)
    : partition.outerPerimeter * scaleFactor;

  const scaledParts = partition.parts.map((part) => {
    const scaledArea = part.area * scaleFactor * scaleFactor;
    if (part.kind === 'rectangle' || part.kind === 'square') {
      const w = (part.width ?? 0) * scaleFactor;
      const h = (part.height ?? 0) * scaleFactor;
      return {
        ...part,
        scaledArea,
        formulaText: part.kind === 'square' ? 'A = s²' : 'A = w × h',
        expressionText:
          part.kind === 'square'
            ? `${formatStepNumber(w)}² = ${formatStepNumber(scaledArea)} ${getAreaUnit(unit)}`
            : `${formatStepNumber(w)} × ${formatStepNumber(h)} = ${formatStepNumber(scaledArea)} ${getAreaUnit(unit)}`,
      };
    }
    const b = (part.base ?? 0) * scaleFactor;
    const h = (part.triHeight ?? 0) * scaleFactor;
    return {
      ...part,
      scaledArea,
      formulaText: 'A = ½ × b × h',
      expressionText: `0.5 × ${formatStepNumber(b)} × ${formatStepNumber(h)} = ${formatStepNumber(scaledArea)} ${getAreaUnit(unit)}`,
    };
  });

  const totalAreaPartsSum = scaledParts.reduce((a, p) => a + p.scaledArea, 0);

  const areaFormulaSteps: string[] = [
    ...scaledParts.map((p) => `${p.label} (${p.name}): ${p.expressionText}`),
    `Sum of Parts: ${scaledParts.map((p) => formatStepNumber(p.scaledArea)).join(' + ')} = ${formatStepNumber(totalAreaPartsSum)} ${getAreaUnit(unit)}`,
    `Shoelace Check: ½|Σ(xᵢyᵢ₊₁ − xᵢ₊₁yᵢ)| = ${formatStepNumber(totalAreaShoelace)} ${getAreaUnit(unit)}`,
  ];

  const usedEdges = entered.map((v, i) => (Number.isFinite(v) ? v : tracedEdges[i] * scaleFactor));
  const perimeterFormulaSteps: string[] = [
    `Outer edges only (${partition.internalCuts.length} shared cut line${partition.internalCuts.length === 1 ? '' : 's'} excluded)`,
    `P = ${usedEdges.map((v) => formatStepNumber(v)).join(' + ')} = ${formatStepNumber(totalPerimeter)} ${getPerimeterUnit(unit)}`,
  ];

  return {
    scaleFactor,
    edgeConsistencyWarnings,
    closureWarnings,
    totalPerimeter,
    totalAreaShoelace,
    totalAreaPartsSum,
    scaledParts,
    areaFormulaSteps,
    perimeterFormulaSteps,
    isConsistent: edgeConsistencyWarnings.length === 0 && closureWarnings.length === 0,
  };
}

/**
 * Computes composite Area from Part-to-Part user dimension inputs (`width×height` or `base×height`),
 * checking consistency against the traced polygon's proportions.
 */
export function computeCompositeFromParts(
  partition: CompositePartitionResult,
  overrides: Record<string, CompositePartOverride>,
  unit: Unit
): CompositePartModeMetrics {
  const parts: CompositePartModeMetrics['parts'] = [];
  let hasInvalidInput = false;

  const scaleRatios: number[] = [];

  for (const part of partition.parts) {
    const ov = overrides[part.id];
    const pRaw = ov?.primary ?? '';
    const sRaw = ov?.secondary ?? '';

    const pNum = Number(pRaw);
    const sNum = part.kind === 'square' ? pNum : Number(sRaw);

    if (!pRaw.trim() || !Number.isFinite(pNum) || pNum <= 0 ||
        (part.kind !== 'square' && (!sRaw.trim() || !Number.isFinite(sNum) || sNum <= 0))) {
      hasInvalidInput = true;
      parts.push({
        ...part,
        enteredPrimary: NaN,
        enteredSecondary: NaN,
        computedArea: NaN,
        formulaText: part.kind === 'square' ? 'A = s²' : part.kind === 'rectangle' ? 'A = w × h' : 'A = ½ × b × h',
        expressionText: 'Enter valid positive dimensions',
        areaRatioToTraced: NaN,
      });
      continue;
    }

    const area = part.kind === 'triangle' ? 0.5 * pNum * sNum : pNum * sNum;
    const tracedArea = Math.max(EPS, part.area);
    const ratio = Math.sqrt(area / tracedArea);
    scaleRatios.push(ratio);

    parts.push({
      ...part,
      enteredPrimary: pNum,
      enteredSecondary: sNum,
      computedArea: area,
      formulaText: part.kind === 'square' ? 'A = s²' : part.kind === 'rectangle' ? 'A = w × h' : 'A = ½ × b × h',
      expressionText:
        part.kind === 'square'
          ? `${formatStepNumber(pNum)}² = ${formatStepNumber(area)} ${getAreaUnit(unit)}`
          : part.kind === 'rectangle'
          ? `${formatStepNumber(pNum)} × ${formatStepNumber(sNum)} = ${formatStepNumber(area)} ${getAreaUnit(unit)}`
          : `0.5 × ${formatStepNumber(pNum)} × ${formatStepNumber(sNum)} = ${formatStepNumber(area)} ${getAreaUnit(unit)}`,
      areaRatioToTraced: ratio,
    });
  }

  const sortedRatios = scaleRatios.slice().sort((a, b) => a - b);
  const medianScale =
    sortedRatios.length === 0
      ? 1
      : sortedRatios[Math.floor(sortedRatios.length / 2)];

  const consistencyWarnings: string[] = [];
  for (const p of parts) {
    if (!Number.isFinite(p.areaRatioToTraced)) continue;
    const dev = Math.abs(p.areaRatioToTraced - medianScale) / Math.max(EPS, medianScale);
    if (dev > 0.18) {
      consistencyWarnings.push(
        `${p.label} (${p.name}) dimensions appear inconsistent with the traced shape proportions.`
      );
    }
  }

  const totalAreaPartsSum = hasInvalidInput
    ? NaN
    : parts.reduce((acc, p) => acc + p.computedArea, 0);
  const expectedScaledShoelaceArea = partition.shoelaceArea * medianScale * medianScale;
  const totalPerimeterEstimate = partition.outerPerimeter * medianScale;

  return {
    parts,
    totalAreaPartsSum,
    expectedScaledShoelaceArea,
    totalPerimeterEstimate,
    consistencyWarnings,
    hasInvalidInput,
  };
}

/**
 * Generates clean initial edge inputs (`s1, s2, ...`) scaled so the longest edge
 * is around a convenient ~10 units (or preserves exact unit values for presets).
 */
export function buildInitialEdgeInputs(vertices: Point2D[], targetLongest = 12): string[] {
  const edges = outerEdgeLengths(vertices);
  const maxEdge = Math.max(...edges, EPS);
  const scale = maxEdge > 30 || maxEdge < 2 ? targetLongest / maxEdge : 1;
  return edges.map((e) => formatStepNumber(e * scale, 1));
}

export function buildInitialPartOverrides(
  partition: CompositePartitionResult,
  targetScale = 1
): Record<string, CompositePartOverride> {
  const out: Record<string, CompositePartOverride> = {};
  for (const part of partition.parts) {
    if (part.kind === 'rectangle' || part.kind === 'square') {
      out[part.id] = {
        primary: formatStepNumber((part.width ?? 0) * targetScale, 1),
        secondary: formatStepNumber((part.height ?? 0) * targetScale, 1),
      };
    } else {
      out[part.id] = {
        primary: formatStepNumber((part.base ?? 0) * targetScale, 1),
        secondary: formatStepNumber((part.triHeight ?? 0) * targetScale, 1),
      };
    }
  }
  return out;
}

export interface CompositePreset {
  id: string;
  label: string;
  vertices: Point2D[]; // math Y-up coordinates
}

export const COMPOSITE_PRESETS: CompositePreset[] = [
  {
    id: 'l-shape',
    label: 'L-Shape',
    vertices: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 4 },
      { x: 4, y: 4 },
      { x: 4, y: 10 },
      { x: 0, y: 10 },
    ],
  },
  {
    id: 'u-shape',
    label: 'U-Shape',
    vertices: [
      { x: 0, y: 0 },
      { x: 12, y: 0 },
      { x: 12, y: 8 },
      { x: 9, y: 8 },
      { x: 9, y: 3 },
      { x: 3, y: 3 },
      { x: 3, y: 8 },
      { x: 0, y: 8 },
    ],
  },
  {
    id: 'house',
    label: 'Rect + Tri',
    vertices: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 6 },
      { x: 5, y: 10 },
      { x: 0, y: 6 },
    ],
  },
  {
    id: 'stepped',
    label: 'Stepped',
    vertices: [
      { x: 0, y: 0 },
      { x: 12, y: 0 },
      { x: 12, y: 3 },
      { x: 8, y: 3 },
      { x: 8, y: 6 },
      { x: 4, y: 6 },
      { x: 4, y: 9 },
      { x: 0, y: 9 },
    ],
  },
  {
    id: 't-shape',
    label: 'T-Shape',
    vertices: [
      { x: 4, y: 0 },
      { x: 8, y: 0 },
      { x: 8, y: 6 },
      { x: 12, y: 6 },
      { x: 12, y: 9 },
      { x: 0, y: 9 },
      { x: 0, y: 6 },
      { x: 4, y: 6 },
    ],
  },
];
