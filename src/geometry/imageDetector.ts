import {
  classifyCompositeLabel,
  convexHull,
  ensureCCW,
  findReflexVertices,
  isOrthogonalPolygon,
  shoelaceArea,
  simplifyClosedContourRDP,
  type InternalSegment,
  type Point2D,
} from './compositeShape';
import { SHAPE_MAP } from './shapes';
import type { ShapeId } from './types';

export interface DetectionCandidate {
  shapeId: ShapeId;
  shapeName: string;
  confidence: number;
  reason: string;
  presetInputs?: Record<string, string>;
}

export interface DetectionDiagnostics {
  width: number;
  height: number;
  aspectRatio: number;
  circularity: number;
  rectangularity: number;
  solidity: number;
  vertexCount: number;
  reflexVertexCount: number;
  componentFillRatio: number;
  invertedPolarity: boolean;
  edgeContrast: number;
  usedAdaptiveThreshold: boolean;
}

export interface DetectOptions {
  /** When true, surfaces small disconnected marks/dashes inside the outer contour. */
  includeInternalLines?: boolean;
}

export interface ShapeDetectionResult extends DetectionCandidate {
  alternatives: DetectionCandidate[];
  diagnostics: DetectionDiagnostics;
  provider: 'canvas-local' | string;
  /** True when the contour is concave, stepped, notched, or an irregular multi-side polygon. */
  isComposite: boolean;
  /** Explicit confidence tier; 'low' signals the UI to open the interactive vertex editor. */
  confidenceLevel: 'high' | 'medium' | 'low';
  /** Human-readable label when isComposite is true (e.g., "L-Shape (6 sides)"). */
  compositeLabel?: string;
  /** Real ordered outer boundary vertices in normalized [0..1] image coords (origin top-left). */
  contourVertices: Point2D[];
  /** Optional disconnected internal cut lines / dashes inside the outer contour. */
  internalSegments: InternalSegment[];
  /** True when the detector fell back to low-confidence editing rather than guessing. */
  needsReview: boolean;
}

export type DetectionErrorCode =
  | 'invalid-file-type'
  | 'file-too-large'
  | 'unreadable-image'
  | 'no-shape-found';

export class ShapeDetectionError extends Error {
  code: DetectionErrorCode;

  constructor(code: DetectionErrorCode, message: string) {
    super(message);
    this.name = 'ShapeDetectionError';
    this.code = code;
  }
}

/**
 * Clean abstraction for swapping in a remote AI Vision API provider later
 * without changing any UI component code.
 */
export interface ShapeDetectorProvider {
  name: string;
  detect: (file: File, options?: DetectOptions) => Promise<ShapeDetectionResult>;
}

export interface RawImageData {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const MAX_ANALYSIS_DIM = 240;

export function validateImageFile(file: File): void {
  const mime = (file.type || '').toLowerCase();
  const hasValidMime = ALLOWED_MIME_TYPES.has(mime);
  const hasValidExt = ALLOWED_EXTENSIONS.test(file.name || '');

  if (!hasValidMime && !hasValidExt) {
    throw new ShapeDetectionError(
      'invalid-file-type',
      'Unsupported file type. Please upload a JPG, PNG, or WEBP image.'
    );
  }

  if (file.size === 0) {
    throw new ShapeDetectionError(
      'unreadable-image',
      'This image file appears to be empty. Please choose another image.'
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new ShapeDetectionError(
      'file-too-large',
      'Image is too large (max 15 MB). Try a smaller photo or screenshot.'
    );
  }
}

function computeOtsuThreshold(gray: Uint8Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;

  const total = gray.length;
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVariance = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const variance = wB * wF * (mB - mF) * (mB - mF);
    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = t;
    }
  }
  return threshold;
}

/**
 * Estimates whether the image has uneven illumination/shadows (e.g., phone photo
 * of paper) and builds a clean binary foreground mask using either Otsu or
 * integral-image adaptive thresholding.
 */
function buildForegroundMask(raw: RawImageData): {
  mask: Uint8Array;
  width: number;
  height: number;
  invertedPolarity: boolean;
  edgeContrast: number;
  usedAdaptiveThreshold: boolean;
} {
  const { width, height, data } = raw;
  const count = width * height;
  const gray = new Uint8Array(count);

  let minLum = 255;
  let maxLum = 0;

  for (let i = 0; i < count; i++) {
    const idx = i * 4;
    const alpha = data[idx + 3] / 255;
    const r = data[idx] * alpha + 255 * (1 - alpha);
    const g = data[idx + 1] * alpha + 255 * (1 - alpha);
    const b = data[idx + 2] * alpha + 255 * (1 - alpha);
    const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    gray[i] = lum;
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  const contrast = maxLum - minLum;
  if (contrast < 16) {
    throw new ShapeDetectionError(
      'no-shape-found',
      'Image looks blank or too low-contrast to detect a shape. Try a clearer photo or darker outline.'
    );
  }

  // Estimate border illumination variance to detect shadows/paper gradients
  const borderSamples: number[] = [];
  for (let x = 0; x < width; x++) {
    borderSamples.push(gray[x], gray[(height - 1) * width + x]);
  }
  for (let y = 1; y < height - 1; y++) {
    borderSamples.push(gray[y * width], gray[y * width + (width - 1)]);
  }
  const borderMean = borderSamples.reduce((a, b) => a + b, 0) / Math.max(1, borderSamples.length);
  const borderStd = Math.sqrt(
    borderSamples.reduce((a, v) => a + (v - borderMean) ** 2, 0) / Math.max(1, borderSamples.length)
  );

  // Measure simple average gradient magnitude as a sharpness/contrast indicator
  let gradSum = 0;
  let gradCount = 0;
  for (let y = 1; y < height - 1; y += 2) {
    for (let x = 1; x < width - 1; x += 2) {
      const i = y * width + x;
      const gx = Math.abs(gray[i + 1] - gray[i - 1]);
      const gy = Math.abs(gray[i + width] - gray[i - width]);
      gradSum += gx + gy;
      gradCount++;
    }
  }
  const edgeContrast = gradCount > 0 ? gradSum / gradCount : 0;

  const threshold = computeOtsuThreshold(gray);
  const invertedPolarity = borderMean < threshold;

  // Use integral-image adaptive threshold when strong shadows are present
  const usedAdaptiveThreshold = borderStd > 26 && !invertedPolarity;
  const mask = new Uint8Array(count);

  if (usedAdaptiveThreshold) {
    const integral = new Float64Array((width + 1) * (height + 1));
    for (let y = 0; y < height; y++) {
      let rowSum = 0;
      for (let x = 0; x < width; x++) {
        rowSum += gray[y * width + x];
        integral[(y + 1) * (width + 1) + (x + 1)] = integral[y * (width + 1) + (x + 1)] + rowSum;
      }
    }
    const radius = Math.max(9, Math.round(Math.min(width, height) * 0.1));
    const offset = 14;
    for (let y = 0; y < height; y++) {
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(height - 1, y + radius);
      for (let x = 0; x < width; x++) {
        const x0 = Math.max(0, x - radius);
        const x1 = Math.min(width - 1, x + radius);
        const area = (x1 - x0 + 1) * (y1 - y0 + 1);
        const sum =
          integral[(y1 + 1) * (width + 1) + (x1 + 1)] -
          integral[y0 * (width + 1) + (x1 + 1)] -
          integral[(y1 + 1) * (width + 1) + x0] +
          integral[y0 * (width + 1) + x0];
        const localMean = sum / area;
        mask[y * width + x] = gray[y * width + x] < localMean - offset ? 1 : 0;
      }
    }
  } else {
    for (let i = 0; i < count; i++) {
      mask[i] = invertedPolarity
        ? gray[i] >= threshold
          ? 1
          : 0
        : gray[i] <= threshold
        ? 1
        : 0;
    }
  }

  return { mask, width, height, invertedPolarity, edgeContrast, usedAdaptiveThreshold };
}

/**
 * Light morphological close (dilate then erode) to bridge tiny gaps in hand-drawn lines.
 */
function morphClose(mask: Uint8Array, width: number, height: number): Uint8Array {
  const dilated = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let hit = 0;
      for (let dy = -1; dy <= 1 && !hit; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          if (mask[ny * width + nx]) {
            hit = 1;
            break;
          }
        }
      }
      dilated[y * width + x] = hit;
    }
  }

  const eroded = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let all = 1;
      for (let dy = -1; dy <= 1 && all; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) {
          all = 0;
          break;
        }
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width || !dilated[ny * width + nx]) {
            all = 0;
            break;
          }
        }
      }
      eroded[y * width + x] = all;
    }
  }

  return eroded;
}

/**
 * Finds connected foreground components sorted largest-first.
 */
function findConnectedComponents(
  mask: Uint8Array,
  width: number,
  height: number
): Array<{ pixels: number[]; minX: number; minY: number; maxX: number; maxY: number }> {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const components: Array<{ pixels: number[]; minX: number; minY: number; maxX: number; maxY: number }> = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = y * width + x;
      if (!mask[start] || visited[start]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;
      const pixels: number[] = [start];
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;

      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % width;
        const cy = (cur - cx) / width;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= width) continue;
            const next = ny * width + nx;
            if (mask[next] && !visited[next]) {
              visited[next] = 1;
              queue[tail++] = next;
              pixels.push(next);
            }
          }
        }
      }

      components.push({ pixels, minX, minY, maxX, maxY });
    }
  }

  components.sort((a, b) => b.pixels.length - a.pixels.length);
  return components;
}

/**
 * Fills interior holes of a binary mask via flood-fill from image border.
 */
function fillInteriorHoles(mask: Uint8Array, width: number, height: number): Uint8Array {
  const outside = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number) => {
    const idx = y * width + x;
    if (!mask[idx] && !outside[idx]) {
      outside[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    pushIfBg(0, y);
    pushIfBg(width - 1, y);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % width;
    const cy = (cur - cx) / width;
    if (cx > 0) pushIfBg(cx - 1, cy);
    if (cx < width - 1) pushIfBg(cx + 1, cy);
    if (cy > 0) pushIfBg(cx, cy - 1);
    if (cy < height - 1) pushIfBg(cx, cy + 1);
  }

  const filled = new Uint8Array(width * height);
  for (let i = 0; i < filled.length; i++) filled[i] = outside[i] ? 0 : 1;
  return filled;
}

/**
 * Moore neighborhood 8-connected boundary tracer producing an ordered closed
 * polygon loop around the actual outer silhouette (preserving concave corners!).
 */
function traceMooreBoundary(mask: Uint8Array, width: number, height: number): Point2D[] {
  let startX = -1;
  let startY = -1;

  for (let y = 0; y < height && startY === -1; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) {
        startX = x;
        startY = y;
        break;
      }
    }
  }

  if (startX === -1) return [];

  // Clockwise neighbor offsets starting from West (-1, 0)
  const dx = [-1, -1, 0, 1, 1, 1, 0, -1];
  const dy = [0, -1, -1, -1, 0, 1, 1, 1];

  const isSet = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x] === 1;

  const contour: Point2D[] = [{ x: startX, y: startY }];
  let cx = startX;
  let cy = startY;
  let backDir = 0; // came from West
  const maxSteps = width * height * 2;

  for (let step = 0; step < maxSteps; step++) {
    let found = false;
    for (let k = 0; k < 8; k++) {
      const dir = (backDir + 1 + k) % 8;
      const nx = cx + dx[dir];
      const ny = cy + dy[dir];
      if (isSet(nx, ny)) {
        if (nx === startX && ny === startY && contour.length > 2) {
          return contour;
        }
        contour.push({ x: nx, y: ny });
        cx = nx;
        cy = ny;
        // Backtrack direction points back toward previous background neighbor
        backDir = (dir + 4) % 8;
        found = true;
        break;
      }
    }
    if (!found) break;
  }

  return contour;
}

function interiorAngleDeg(prev: Point2D, curr: Point2D, next: Point2D): number {
  const v1x = prev.x - curr.x;
  const v1y = prev.y - curr.y;
  const v2x = next.x - curr.x;
  const v2y = next.y - curr.y;
  const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (mag === 0) return 180;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / mag));
  return (Math.acos(cos) * 180) / Math.PI;
}

function polygonPerimeter(pts: Point2D[]): number {
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

function sideLengths(pts: Point2D[]): number[] {
  return pts.map((p, i) => {
    const next = pts[(i + 1) % pts.length];
    return Math.hypot(next.x - p.x, next.y - p.y);
  });
}

function isParallel(p1: Point2D, p2: Point2D, p3: Point2D, p4: Point2D, toleranceDeg = 14): boolean {
  const a1 = Math.atan2(p2.y - p1.y, p2.x - p1.x);
  const a2 = Math.atan2(p4.y - p3.y, p4.x - p3.x);
  let diff = Math.abs(((a1 - a2) * 180) / Math.PI) % 180;
  if (diff > 90) diff = 180 - diff;
  return diff <= toleranceDeg;
}

function makeCandidate(
  shapeId: ShapeId,
  confidence: number,
  reason: string,
  presetInputs?: Record<string, string>
): DetectionCandidate {
  const shape = SHAPE_MAP[shapeId];
  return {
    shapeId,
    shapeName: presetInputs?.n
      ? presetInputs.n === '5'
        ? 'Regular Pentagon'
        : presetInputs.n === '6'
        ? 'Regular Hexagon'
        : presetInputs.n === '8'
        ? 'Regular Octagon'
        : `Regular ${presetInputs.n}-gon`
      : shape.name,
    confidence: Math.max(30, Math.min(97, Math.round(confidence))),
    reason,
    presetInputs,
  };
}

function extractInternalSegments(
  components: Array<{ pixels: number[]; minX: number; minY: number; maxX: number; maxY: number }>,
  solidMask: Uint8Array,
  width: number,
  height: number
): InternalSegment[] {
  const segs: InternalSegment[] = [];
  // Skip index 0 (outer shape contour)
  for (let i = 1; i < components.length && segs.length < 24; i++) {
    const comp = components[i];
    if (comp.pixels.length < 6) continue;
    // Check if component center sits inside the filled outer shape
    const mx = Math.round((comp.minX + comp.maxX) / 2);
    const my = Math.round((comp.minY + comp.maxY) / 2);
    if (!solidMask[my * width + mx]) continue;

    // Fit major axis endpoints cleanly
    let minP = { x: comp.minX, y: comp.minY };
    let maxP = { x: comp.maxX, y: comp.maxY };
    if (comp.maxX - comp.minX >= comp.maxY - comp.minY) {
      minP = { x: comp.minX, y: my };
      maxP = { x: comp.maxX, y: my };
    } else {
      minP = { x: mx, y: comp.minY };
      maxP = { x: mx, y: comp.maxY };
    }
    segs.push({
      a: { x: minP.x / width, y: minP.y / height },
      b: { x: maxP.x / width, y: maxP.y / height },
    });
  }
  return segs;
}

/**
 * Pure pixel-level shape detector & real-contour extractor.
 * Preserves concave/reflex corners using Moore boundary tracing + Douglas-Peucker
 * instead of collapsing shapes to a convex hull or bounding box.
 */
export function analyzeCanvasImageData(
  raw: RawImageData,
  options: DetectOptions = {}
): ShapeDetectionResult {
  const { mask: rawMask, width, height, invertedPolarity, edgeContrast, usedAdaptiveThreshold } =
    buildForegroundMask(raw);
  const totalPixels = width * height;

  // Light close bridges tiny hand-drawn pen breaks without distorting corners
  const closedMask = morphClose(rawMask, width, height);
  const components = findConnectedComponents(closedMask, width, height);

  if (!components.length || components[0].pixels.length < 25) {
    throw new ShapeDetectionError(
      'no-shape-found',
      'No clear shape was detected. Try centering the shape against a plain, contrasting background.'
    );
  }

  const mainComp = components[0];
  const componentFillRatio = mainComp.pixels.length / totalPixels;

  if (componentFillRatio < 0.004) {
    throw new ShapeDetectionError(
      'no-shape-found',
      'The detected shape is too small. Try cropping closer or drawing thicker lines.'
    );
  }

  const componentMask = new Uint8Array(totalPixels);
  for (let i = 0; i < mainComp.pixels.length; i++) {
    componentMask[mainComp.pixels[i]] = 1;
  }

  // Fill interior so hollow outlines AND solid shapes yield exact outer silhouettes
  const solidMask = fillInteriorHoles(componentMask, width, height);
  const internalSegments = options.includeInternalLines
    ? extractInternalSegments(components, solidMask, width, height)
    : [];

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let solidArea = 0;
  let sumX = 0;
  let sumY = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!solidMask[y * width + x]) continue;
      solidArea++;
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  const bboxW = maxX - minX + 1;
  const bboxH = maxY - minY + 1;
  const aspectRatio = Math.max(bboxW, bboxH) / Math.max(1, Math.min(bboxW, bboxH));
  const rectangularity = solidArea / Math.max(1, bboxW * bboxH);

  // REAL ordered outer boundary contour (preserves notches, L-shapes, U-shapes, steps!)
  const rawContour = traceMooreBoundary(solidMask, width, height);
  if (rawContour.length < 10) {
    throw new ShapeDetectionError(
      'no-shape-found',
      'The detected region is too small or blurry. Try uploading a sharper image.'
    );
  }

  const rawPerim = polygonPerimeter(rawContour);
  // Tighter RDP epsilon preserves genuine concave corners while suppressing pixel staircase
  const rdpEpsilon = Math.max(2.0, rawPerim * 0.017);
  const realPolyPx = simplifyClosedContourRDP(rawContour, rdpEpsilon);

  // Convert to math Y-up only for CCW/reflex analysis, keep Y-down for image overlay!
  const mathPoly = ensureCCW(realPolyPx.map((p) => ({ x: p.x, y: height - p.y })));
  const reflexIndices = findReflexVertices(mathPoly);
  const reflexCount = reflexIndices.length;

  const rawMathHull = convexHull(rawContour.map((p) => ({ x: p.x, y: height - p.y })));
  const hullArea = shoelaceArea(rawMathHull);
  const hullPerimeter = polygonPerimeter(rawMathHull);
  const polyArea = shoelaceArea(mathPoly);
  const solidity = hullArea > 0 ? Math.min(1, polyArea / hullArea) : 0;
  const circularity = hullPerimeter > 0 ? (4 * Math.PI * hullArea) / (hullPerimeter * hullPerimeter) : 0;

  // Radial coefficient of variation in bounding-box-normalized coordinates
  const cx = sumX / solidArea;
  const cy = sumY / solidArea;
  const radii = rawContour.map((p) =>
    Math.hypot((p.x - cx) / (bboxW / 2), (p.y - cy) / (bboxH / 2))
  );
  const meanR = radii.reduce((a, b) => a + b, 0) / radii.length;
  const stdR = Math.sqrt(radii.reduce((a, r) => a + (r - meanR) ** 2, 0) / radii.length);
  const ellipseRadialCV = meanR > 0 ? stdR / meanR : 1;

  // Normalized [0..1] vertices for interactive trace overlay (screen Y-down)
  const contourVertices: Point2D[] = realPolyPx.map((p) => ({
    x: Math.max(0.01, Math.min(0.99, p.x / width)),
    y: Math.max(0.01, Math.min(0.99, p.y / height)),
  }));

  // -------------------------------------------------------------------
  // Concave / Composite Shape Detection (BEFORE regular-shape fallback!)
  // -------------------------------------------------------------------
  const isOrthoComposite = isOrthogonalPolygon(mathPoly, 12);
  const isConcave = reflexCount > 0 && solidity < 0.94;
  const isIrregularMulti = realPolyPx.length >= 6 && !isRoundContour(aspectRatio, ellipseRadialCV, circularity, realPolyPx.length) && solidity < 0.93;

  // Detect blurry/ambiguous low-confidence traces
  const isAmbiguous =
    realPolyPx.length > 14 && circularity < 0.80 && !isOrthoComposite;
  const isVeryLowContrast = edgeContrast < 1.2 && solidArea / totalPixels > 0.72;

  if (isConcave || isIrregularMulti) {
    const compLabel = classifyCompositeLabel(mathPoly, reflexCount, isOrthoComposite);
    const conf = isAmbiguous
      ? 54
      : isOrthoComposite
      ? Math.min(94, 88 - Math.max(0, realPolyPx.length - 8) * 1.5)
      : Math.min(89, 82 - Math.max(0, realPolyPx.length - 7) * 2);

    const diagnostics: DetectionDiagnostics = {
      width,
      height,
      aspectRatio: Number(aspectRatio.toFixed(2)),
      circularity: Number(circularity.toFixed(3)),
      rectangularity: Number(rectangularity.toFixed(3)),
      solidity: Number(solidity.toFixed(3)),
      vertexCount: realPolyPx.length,
      reflexVertexCount: reflexCount,
      componentFillRatio: Number(componentFillRatio.toFixed(3)),
      invertedPolarity,
      edgeContrast: Number(edgeContrast.toFixed(2)),
      usedAdaptiveThreshold,
    };

    const confidenceLevel = conf >= 80 ? 'high' : conf >= 65 ? 'medium' : 'low';

    return {
      shapeId: isOrthoComposite ? 'rectangle' : 'regular-polygon',
      shapeName: compLabel,
      compositeLabel: compLabel,
      confidence: Math.round(conf),
      confidenceLevel,
      reason: `Concave outer boundary traced: ${realPolyPx.length} vertices, ${reflexCount} reflex corner${reflexCount === 1 ? '' : 's'} (solidity ${(solidity * 100).toFixed(0)}%)`,
      alternatives: [
        makeCandidate('rectangle', 52, 'Bounding box approximation (loses notch)'),
        makeCandidate('triangle', 42, 'Manual simple shape override'),
      ],
      diagnostics,
      provider: 'canvas-local',
      isComposite: true,
      contourVertices,
      internalSegments,
      needsReview: confidenceLevel === 'low',
    };
  }

  // -------------------------------------------------------------------
  // Standard Simple / Convex Shapes Classification
  // -------------------------------------------------------------------
  const vertexCount = mathPoly.length;
  const isVeryRound =
    (aspectRatio > 1.22 && ellipseRadialCV < 0.055 && vertexCount >= 7) ||
    (aspectRatio <= 1.22 && ellipseRadialCV < 0.045 && vertexCount >= 8 && circularity > 0.97);
  const isModeratelyRound =
    (aspectRatio > 1.22 && ellipseRadialCV < 0.075 && vertexCount >= 8) ||
    (aspectRatio <= 1.22 && ellipseRadialCV < 0.06 && circularity > 0.97 && vertexCount >= 8);

  const candidates: DetectionCandidate[] = [];

  if (isVeryLowContrast || isAmbiguous) {
    return {
      shapeId: aspectRatio <= 1.15 ? 'square' : 'rectangle',
      shapeName: 'Uncertain Outline',
      compositeLabel: `Traced Outline (${realPolyPx.length} vertices)`,
      confidence: 48,
      confidenceLevel: 'low',
      reason: 'Image looks blurry or ambiguous — review and adjust the traced vertices before calculating.',
      alternatives: [
        makeCandidate('rectangle', 46, 'Manual override'),
        makeCandidate('circle', 44, 'Manual override'),
        makeCandidate('triangle', 40, 'Manual override'),
      ],
      diagnostics: {
        width,
        height,
        aspectRatio: Number(aspectRatio.toFixed(2)),
        circularity: Number(circularity.toFixed(3)),
        rectangularity: Number(rectangularity.toFixed(3)),
        solidity: Number(solidity.toFixed(3)),
        vertexCount,
        reflexVertexCount: reflexCount,
        componentFillRatio: Number(componentFillRatio.toFixed(3)),
        invertedPolarity,
        edgeContrast: Number(edgeContrast.toFixed(2)),
        usedAdaptiveThreshold,
      },
      provider: 'canvas-local',
      isComposite: true,
      contourVertices,
      internalSegments,
      needsReview: true,
    };
  }

  if (vertexCount === 3) {
    const angles = mathPoly.map((_, i) =>
      interiorAngleDeg(mathPoly[(i + 2) % 3], mathPoly[i], mathPoly[(i + 1) % 3])
    );
    const hasRightAngle = angles.some((a) => Math.abs(a - 90) <= 10);

    if (hasRightAngle) {
      const dev = Math.min(...angles.map((a) => Math.abs(a - 90)));
      candidates.push(
        makeCandidate('right-triangle', 91 - dev * 1.4, '3 corners detected with one ~90° right angle')
      );
      candidates.push(makeCandidate('triangle', 80, '3-sided polygon (general triangle)'));
    } else {
      candidates.push(
        makeCandidate('triangle', 92 - Math.max(0, (0.9 - solidity) * 40), '3 clear corners detected in the contour')
      );
      candidates.push(makeCandidate('right-triangle', 68, 'Check if one corner is 90°'));
    }
    candidates.push(makeCandidate('rhombus', 46, 'Alternative sharp-edged shape'));
  } else if (vertexCount === 4) {
    const sides = sideLengths(mathPoly);
    const minSide = Math.min(...sides);
    const maxSide = Math.max(...sides);
    const sideRatio = maxSide / Math.max(1, minSide);
    const angles = mathPoly.map((_, i) =>
      interiorAngleDeg(mathPoly[(i + 3) % 4], mathPoly[i], mathPoly[(i + 1) % 4])
    );
    const allRightAngles = angles.every((a) => Math.abs(a - 90) <= 12);
    const opp02Parallel = isParallel(mathPoly[0], mathPoly[1], mathPoly[2], mathPoly[3], 14);
    const opp13Parallel = isParallel(mathPoly[1], mathPoly[2], mathPoly[3], mathPoly[0], 14);

    if (allRightAngles && rectangularity > 0.84) {
      if (aspectRatio <= 1.15 && sideRatio <= 1.18) {
        candidates.push(
          makeCandidate(
            'square',
            93 - Math.abs(aspectRatio - 1) * 35,
            `4 right-angle corners with equal sides (${aspectRatio.toFixed(2)}:1)`
          )
        );
        candidates.push(makeCandidate('rectangle', 82, 'Could be a rectangle if sides differ slightly'));
      } else {
        candidates.push(
          makeCandidate(
            'rectangle',
            94 - Math.max(0, (0.95 - rectangularity) * 40),
            `4 right-angle corners with aspect ratio ${aspectRatio.toFixed(2)}:1`
          )
        );
        candidates.push(makeCandidate('square', 68, 'Equal-sided special case of a rectangle'));
      }
      candidates.push(makeCandidate('parallelogram', 58, 'Opposite sides are parallel'));
    } else if (
      sideRatio <= 1.25 &&
      opp02Parallel &&
      opp13Parallel &&
      (!allRightAngles || rectangularity < 0.68)
    ) {
      candidates.push(
        makeCandidate(
          'rhombus',
          91 - (sideRatio - 1) * 28,
          '4 nearly equal sides in a diamond orientation'
        )
      );
      candidates.push(makeCandidate('parallelogram', 76, 'Opposite sides are parallel and equal'));
      candidates.push(makeCandidate('square', 66, 'Rotated square if all angles are 90°'));
    } else if (opp02Parallel && opp13Parallel) {
      candidates.push(makeCandidate('parallelogram', 87, '4 corners with two pairs of parallel sides'));
      candidates.push(makeCandidate('rectangle', 72, 'Perspective-tilted rectangle?'));
      candidates.push(makeCandidate('rhombus', 64, 'All sides equal if lengths match'));
    } else if (opp02Parallel || opp13Parallel) {
      candidates.push(makeCandidate('trapezoid', 88, '4 corners with one pair of parallel bases'));
      candidates.push(makeCandidate('parallelogram', 66, 'Check if both pairs are parallel'));
      candidates.push(makeCandidate('rectangle', 58, 'Perspective-skewed rectangle?'));
    } else if (rectangularity < 0.62) {
      candidates.push(makeCandidate('rhombus', 84, 'Diamond-like 4-corner silhouette'));
      candidates.push(makeCandidate('trapezoid', 64, '4-sided asymmetric shape'));
      candidates.push(makeCandidate('square', 56, 'Possibly a rotated square'));
    } else {
      const isSq = aspectRatio <= 1.15;
      candidates.push(
        makeCandidate(
          isSq ? 'square' : 'rectangle',
          79,
          `4-corner shape with aspect ratio ${aspectRatio.toFixed(2)}:1`
        )
      );
      candidates.push(makeCandidate('trapezoid', 70, 'Sides may not be strictly parallel'));
      candidates.push(makeCandidate('parallelogram', 65, 'Possibly skewed in perspective'));
    }
  } else if (isVeryRound || isModeratelyRound) {
    if (aspectRatio <= 1.15) {
      const conf = Math.min(96, 86 + (1 - ellipseRadialCV) * 10);
      candidates.push(
        makeCandidate('circle', conf, `Smooth round contour (circularity ${(circularity * 100).toFixed(0)}%)`)
      );
      candidates.push(makeCandidate('ellipse', 74, 'Use ellipse if width and height differ'));
      candidates.push(makeCandidate('regular-polygon', 55, 'Many-sided regular polygon', { n: '8' }));
    } else {
      const conf = Math.min(95, 84 + (1 - ellipseRadialCV) * 11);
      candidates.push(
        makeCandidate('ellipse', conf, `Smooth oval contour with aspect ratio ${aspectRatio.toFixed(2)}:1`)
      );
      candidates.push(makeCandidate('circle', 70, 'Check if camera angle stretched a circle'));
      candidates.push(makeCandidate('rectangle', 50, 'Rounded rectangle alternative'));
    }
  } else if (vertexCount >= 5 && vertexCount <= 8) {
    const sideLens = sideLengths(mathPoly);
    const minS = Math.min(...sideLens);
    const maxS = Math.max(...sideLens);
    const isRegular = maxS / Math.max(1, minS) <= 1.32;

    if (vertexCount === 5 && !isRegular) {
      // Likely a "house" / Rectangle + Triangle composite pentagon!
      return {
        shapeId: 'regular-polygon',
        shapeName: 'Composite Pentagon (5 sides)',
        compositeLabel: 'Composite Pentagon (5 sides)',
        confidence: 87,
        confidenceLevel: 'high',
        reason: '5-corner asymmetric contour — ready to split into Rectangle + Triangle',
        alternatives: [
          makeCandidate('regular-polygon', 68, 'Treat as regular pentagon', { n: '5' }),
          makeCandidate('trapezoid', 50, '4-sided approximation'),
        ],
        diagnostics: {
          width,
          height,
          aspectRatio: Number(aspectRatio.toFixed(2)),
          circularity: Number(circularity.toFixed(3)),
          rectangularity: Number(rectangularity.toFixed(3)),
          solidity: Number(solidity.toFixed(3)),
          vertexCount,
          reflexVertexCount: reflexCount,
          componentFillRatio: Number(componentFillRatio.toFixed(3)),
          invertedPolarity,
          edgeContrast: Number(edgeContrast.toFixed(2)),
          usedAdaptiveThreshold,
        },
        provider: 'canvas-local',
        isComposite: true,
        contourVertices,
        internalSegments,
        needsReview: false,
      };
    }

    const presetN = String(vertexCount);
    const polyNames: Record<string, string> = {
      '5': 'pentagon',
      '6': 'hexagon',
      '7': 'heptagon',
      '8': 'octagon',
    };
    candidates.push(
      makeCandidate('regular-polygon', 86, `Detected ${vertexCount} corners (regular ${polyNames[presetN]})`, {
        n: presetN,
      })
    );
    if (circularity > 0.88) {
      candidates.push(
        makeCandidate(aspectRatio <= 1.18 ? 'circle' : 'ellipse', 74, 'Contour is also very smooth and round')
      );
    }
    candidates.push(
      makeCandidate(aspectRatio <= 1.15 ? 'square' : 'rectangle', 58, 'Roughly 4-sided if corners are rounded')
    );
  } else {
    if (circularity > 0.85) {
      candidates.push(
        makeCandidate(
          aspectRatio <= 1.18 ? 'circle' : 'ellipse',
          82,
          `Rounded outline (circularity ${(circularity * 100).toFixed(0)}%)`
        )
      );
      candidates.push(makeCandidate(aspectRatio <= 1.18 ? 'ellipse' : 'circle', 70, 'Curved alternative'));
      candidates.push(makeCandidate('regular-polygon', 58, 'Multi-sided polygon approximation', { n: '8' }));
    } else {
      return {
        shapeId: aspectRatio <= 1.18 ? 'square' : 'rectangle',
        shapeName: `Irregular Polygon (${vertexCount} sides)`,
        compositeLabel: `Irregular Polygon (${vertexCount} sides)`,
        confidence: 58,
        confidenceLevel: 'low',
        reason: 'Complex outline — review the traced vertices or snap to straight edges.',
        alternatives: [
          makeCandidate('rectangle', 52, 'Simple bounding approximation'),
          makeCandidate('circle', 48, 'Curved approximation'),
        ],
        diagnostics: {
          width,
          height,
          aspectRatio: Number(aspectRatio.toFixed(2)),
          circularity: Number(circularity.toFixed(3)),
          rectangularity: Number(rectangularity.toFixed(3)),
          solidity: Number(solidity.toFixed(3)),
          vertexCount,
          reflexVertexCount: reflexCount,
          componentFillRatio: Number(componentFillRatio.toFixed(3)),
          invertedPolarity,
          edgeContrast: Number(edgeContrast.toFixed(2)),
          usedAdaptiveThreshold,
        },
        provider: 'canvas-local',
        isComposite: true,
        contourVertices,
        internalSegments,
        needsReview: true,
      };
    }
  }

  const seen = new Set<ShapeId>();
  const unique: DetectionCandidate[] = [];
  for (const c of candidates) {
    if (seen.has(c.shapeId)) continue;
    seen.add(c.shapeId);
    unique.push(c);
  }

  const [best, ...alternatives] = unique;
  const confidenceLevel =
    best.confidence >= 80 ? 'high' : best.confidence >= 65 ? 'medium' : 'low';

  return {
    ...best,
    confidenceLevel,
    alternatives: alternatives.slice(0, 3),
    diagnostics: {
      width,
      height,
      aspectRatio: Number(aspectRatio.toFixed(2)),
      circularity: Number(circularity.toFixed(3)),
      rectangularity: Number(rectangularity.toFixed(3)),
      solidity: Number(solidity.toFixed(3)),
      vertexCount,
      reflexVertexCount: reflexCount,
      componentFillRatio: Number(componentFillRatio.toFixed(3)),
      invertedPolarity,
      edgeContrast: Number(edgeContrast.toFixed(2)),
      usedAdaptiveThreshold,
    },
    provider: 'canvas-local',
    isComposite: false,
    contourVertices,
    internalSegments,
    needsReview: confidenceLevel === 'low',
  };
}

function isRoundContour(
  aspectRatio: number,
  ellipseRadialCV: number,
  circularity: number,
  vertexCount: number
): boolean {
  return (
    (aspectRatio > 1.22 && ellipseRadialCV < 0.055 && vertexCount >= 7) ||
    (aspectRatio <= 1.22 && ellipseRadialCV < 0.045 && vertexCount >= 8 && circularity > 0.97)
  );
}

async function readFileToImageData(file: File): Promise<RawImageData> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(
          new ShapeDetectionError(
            'unreadable-image',
            'Could not read this image. The file may be corrupted or in an unsupported format.'
          )
        );
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) {
      throw new ShapeDetectionError(
        'unreadable-image',
        'Image dimensions could not be determined. Please try a different image.'
      );
    }

    const scale = Math.min(1, MAX_ANALYSIS_DIM / Math.max(natW, natH));
    const targetW = Math.max(16, Math.round(natW * scale));
    const targetH = Math.max(16, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new ShapeDetectionError(
        'unreadable-image',
        'Your browser does not support canvas image analysis.'
      );
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    return {
      width: targetW,
      height: targetH,
      data: imgData.data,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const canvasShapeDetector: ShapeDetectorProvider = {
  name: 'canvas-local',
  async detect(file: File, options?: DetectOptions): Promise<ShapeDetectionResult> {
    validateImageFile(file);
    const raw = await readFileToImageData(file);
    return analyzeCanvasImageData(raw, options);
  },
};

let activeProvider: ShapeDetectorProvider = canvasShapeDetector;

/**
 * Optional hook to plug in an AI Vision API detector later without modifying UI components.
 */
export function setShapeDetectorProvider(provider: ShapeDetectorProvider): void {
  activeProvider = provider;
}

export function getShapeDetectorProvider(): ShapeDetectorProvider {
  return activeProvider;
}

export async function detectShapeFromFile(
  file: File,
  options?: DetectOptions
): Promise<ShapeDetectionResult> {
  validateImageFile(file);
  return activeProvider.detect(file, options);
}
