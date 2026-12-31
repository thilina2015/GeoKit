import { SHAPES } from './shapes';
import type { SearchSuggestion, ShapeId } from './types';

interface PolygonKeyword {
  keyword: string;
  sides: number;
  label: string;
}

const POLYGON_KEYWORDS: PolygonKeyword[] = [
  { keyword: 'pentagon', sides: 5, label: 'Regular Pentagon' },
  { keyword: 'hexagon', sides: 6, label: 'Regular Hexagon' },
  { keyword: 'heptagon', sides: 7, label: 'Regular Heptagon' },
  { keyword: 'septagon', sides: 7, label: 'Regular Heptagon' },
  { keyword: 'octagon', sides: 8, label: 'Regular Octagon' },
  { keyword: 'nonagon', sides: 9, label: 'Regular Nonagon' },
  { keyword: 'decagon', sides: 10, label: 'Regular Decagon' },
  { keyword: 'hendecagon', sides: 11, label: 'Regular Hendecagon' },
  { keyword: 'dodecagon', sides: 12, label: 'Regular Dodecagon' },
];

interface VagueHint {
  keywords: string[];
  suggestions: Array<{ shapeId: ShapeId; reason: string; score: number }>;
}

const VAGUE_HINTS: VagueHint[] = [
  {
    keywords: ['box', 'cardboard', 'parcel', 'room', 'floor', 'wall', 'tile'],
    suggestions: [
      { shapeId: 'rectangle', reason: 'Common box face', score: 95 },
      { shapeId: 'square', reason: 'Equal-sided box face', score: 88 },
    ],
  },
  {
    keywords: ['quad', 'quadrilateral', '4 sided', '4-sided', 'four sided'],
    suggestions: [
      { shapeId: 'rectangle', reason: '4-sided right angles', score: 90 },
      { shapeId: 'square', reason: '4 equal sides', score: 86 },
      { shapeId: 'parallelogram', reason: '4 sides, parallel pairs', score: 82 },
      { shapeId: 'trapezoid', reason: '4 sides, 1 parallel pair', score: 78 },
      { shapeId: 'rhombus', reason: '4 equal slanted sides', score: 76 },
    ],
  },
  {
    keywords: ['diamond', 'kite', 'lozenge'],
    suggestions: [{ shapeId: 'rhombus', reason: 'Diamond-shaped 4 equal sides', score: 95 }],
  },
  {
    keywords: ['oval', 'egg', 'ellipse'],
    suggestions: [{ shapeId: 'ellipse', reason: 'Stretched circular curve', score: 96 }],
  },
  {
    keywords: ['pizza', 'pie', 'slice', 'wedge', 'sector'],
    suggestions: [{ shapeId: 'sector', reason: 'Pie-slice fraction of a circle', score: 96 }],
  },
  {
    keywords: ['half circle', 'halfcircle', 'semi circle', 'semicircle', 'arch', 'dome', 'protractor'],
    suggestions: [{ shapeId: 'semicircle', reason: 'Exact half of a circle', score: 96 }],
  },
  {
    keywords: ['round', 'ball', 'wheel', 'coin', 'disc', 'disk', 'ring', 'circumference'],
    suggestions: [
      { shapeId: 'circle', reason: 'Perfectly round curve', score: 94 },
      { shapeId: 'ellipse', reason: 'Elongated round curve', score: 70 },
    ],
  },
  {
    keywords: ['3 sided', '3-sided', 'three sided', 'tri'],
    suggestions: [
      { shapeId: 'triangle', reason: 'General 3-sided shape', score: 90 },
      { shapeId: 'right-triangle', reason: '3-sided with 90° angle', score: 85 },
    ],
  },
];

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const matrix: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0)
  );

  for (let i = 0; i <= a.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[a.length][b.length];
}

/**
 * Matches natural-language shape queries, typos, synonyms, and named regular
 * polygons (e.g., "regular pentagon" -> Regular Polygon with n=5).
 */
export function searchShapes(rawQuery: string): SearchSuggestion[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  const cleaned = query.replace(/^regular\s+/, '').trim();
  const byShape = new Map<string, SearchSuggestion>();

  const upsert = (item: SearchSuggestion) => {
    const key = item.presetLabel ? `${item.shapeId}:${item.presetLabel}` : item.shapeId;
    const prev = byShape.get(key);
    if (!prev || item.score > prev.score) {
      byShape.set(key, item);
    }
  };

  // 1. Check explicit numeric polygon queries like "7-gon", "12 gon", "5 sided polygon"
  const ngonMatch = cleaned.match(/^(\d{1,2})\s*[-]?\s*(?:gon|sided|sides)(?:\s+polygon)?$/);
  if (ngonMatch) {
    const n = parseInt(ngonMatch[1], 10);
    if (n >= 3 && n <= 100) {
      upsert({
        shapeId: 'regular-polygon',
        label: `Regular ${n}-gon`,
        reason: `Sets sides n = ${n}`,
        score: 100,
        presetInputs: { n: String(n) },
        presetLabel: `n=${n}`,
      });
    }
  }

  // 2. Named regular polygons (exact or slight typo)
  for (const poly of POLYGON_KEYWORDS) {
    if (
      cleaned === poly.keyword ||
      query.includes(poly.keyword) ||
      (cleaned.length >= 4 && levenshtein(cleaned, poly.keyword) <= 2)
    ) {
      const exact = cleaned === poly.keyword || query.includes(poly.keyword);
      upsert({
        shapeId: 'regular-polygon',
        label: poly.label,
        reason: exact ? `Sets sides n = ${poly.sides}` : `Did you mean ${poly.label.toLowerCase()}?`,
        score: exact ? 99 : 80,
        presetInputs: { n: String(poly.sides) },
        presetLabel: `n=${poly.sides}`,
      });
    }
  }

  // 3. Vague / natural-language synonym hints
  for (const hint of VAGUE_HINTS) {
    const matched = hint.keywords.some(
      (kw) => query === kw || query.includes(kw) || (query.length >= 3 && kw.startsWith(query))
    );
    if (matched) {
      for (const s of hint.suggestions) {
        const shape = SHAPES.find((sh) => sh.id === s.shapeId);
        if (!shape) continue;
        upsert({
          shapeId: shape.id,
          label: shape.name,
          reason: s.reason,
          score: s.score,
        });
      }
    }
  }

  // 4. Direct name, alias, and fuzzy typo matching across all shapes
  for (const shape of SHAPES) {
    const nameLower = shape.name.toLowerCase();
    if (nameLower === query) {
      upsert({ shapeId: shape.id, label: shape.name, reason: 'Exact match', score: 100 });
      continue;
    }
    if (nameLower.includes(query)) {
      upsert({
        shapeId: shape.id,
        label: shape.name,
        reason: nameLower.startsWith(query) ? 'Matches shape name' : shape.tagline,
        score: nameLower.startsWith(query) ? 94 : 85,
      });
      continue;
    }

    // Check aliases
    let bestAliasScore = 0;
    let bestAliasReason = '';
    for (const alias of shape.aliases) {
      if (alias === query) {
        bestAliasScore = Math.max(bestAliasScore, 92);
        bestAliasReason = `Matches “${alias}”`;
      } else if (alias.includes(query)) {
        bestAliasScore = Math.max(bestAliasScore, 82);
        bestAliasReason = `Related to “${alias}”`;
      } else if (query.length >= 3 && levenshtein(query, alias) <= (query.length >= 6 ? 2 : 1)) {
        bestAliasScore = Math.max(bestAliasScore, 74);
        bestAliasReason = `Similar to “${alias}”`;
      }
    }

    // Fuzzy name distance
    if (query.length >= 3) {
      const dist = levenshtein(query, nameLower);
      const threshold = nameLower.length >= 8 ? 3 : nameLower.length >= 5 ? 2 : 1;
      if (dist <= threshold) {
        const fuzzyScore = Math.max(68, 86 - dist * 8);
        if (fuzzyScore > bestAliasScore) {
          bestAliasScore = fuzzyScore;
          bestAliasReason = `Did you mean ${shape.name}?`;
        }
      }
    }

    if (bestAliasScore > 0) {
      upsert({
        shapeId: shape.id,
        label: shape.name,
        reason: bestAliasReason,
        score: bestAliasScore,
      });
    }
  }

  return Array.from(byShape.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
}
