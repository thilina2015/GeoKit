import type { ShapeDefinition, ShapeId } from './types';
import { formatNumber, formatStepNumber, getAreaUnit, getPerimeterUnit } from './units';
import { validateTriangleInequality } from './validation';

const PI = Math.PI;
const PI_DISP = '3.14159';

export const POLYGON_NAMES: Record<number, string> = {
  3: 'Equilateral Triangle',
  4: 'Square',
  5: 'Regular Pentagon',
  6: 'Regular Hexagon',
  7: 'Regular Heptagon',
  8: 'Regular Octagon',
  9: 'Regular Nonagon',
  10: 'Regular Decagon',
  11: 'Regular Hendecagon',
  12: 'Regular Dodecagon',
};

export function getPolygonDisplayName(n: number): string {
  return POLYGON_NAMES[n] ?? `Regular ${n}-gon`;
}

export const SHAPES: ShapeDefinition[] = [
  {
    id: 'square',
    name: 'Square',
    shortName: 'Square',
    perimeterLabel: 'Perimeter',
    tagline: 'Four equal sides and four 90° right angles',
    category: 'quadrilateral',
    primaryGrid: true,
    aliases: ['box', 'quad', 'quadrilateral', '4 sides', 'equal sides', 'tile', 'cube face'],
    inputs: {
      s: {
        key: 's',
        symbol: 's',
        label: 'Side Length',
        description: 'Length of any one side of the square',
        placeholder: 'e.g. 8',
        defaultValue: '8',
        kind: 'length',
      },
      d: {
        key: 'd',
        symbol: 'd',
        label: 'Diagonal',
        description: 'Distance between two opposite corners',
        placeholder: 'e.g. 11.31',
        defaultValue: '10',
        kind: 'length',
      },
    },
    defaultAreaFormulaId: 'square-area-side',
    defaultPerimeterFormulaId: 'square-perimeter-side',
    areaFormulas: [
      {
        id: 'square-area-side',
        metric: 'area',
        name: 'Side Length',
        shortLabel: 'From side',
        formulaDisplay: 'A = s²',
        variables: [{ symbol: 's', meaning: 'length of one side' }],
        inputKeys: ['s'],
        compute: ({ s }, unit) => {
          const value = s * s;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = s²' },
              { label: 'Substitute', expression: `A = ${formatStepNumber(s)}²` },
              { label: 'Calculate', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
            extraNote: {
              label: 'Diagonal',
              value: `${formatNumber(s * Math.SQRT2)} ${unit}`,
            },
          };
        },
      },
      {
        id: 'square-area-diagonal',
        metric: 'area',
        name: 'Diagonal',
        shortLabel: 'From diagonal',
        formulaDisplay: 'A = d² ÷ 2',
        variables: [{ symbol: 'd', meaning: 'length of the diagonal' }],
        inputKeys: ['d'],
        compute: ({ d }, unit) => {
          const dSq = d * d;
          const value = dSq / 2;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = d² ÷ 2' },
              { label: 'Substitute', expression: `A = ${formatStepNumber(d)}² ÷ 2` },
              { label: 'Square diagonal', expression: `A = ${formatStepNumber(dSq)} ÷ 2` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
            extraNote: {
              label: 'Side length',
              value: `${formatNumber(d / Math.SQRT2)} ${unit}`,
            },
          };
        },
      },
    ],
    perimeterFormulas: [
      {
        id: 'square-perimeter-side',
        metric: 'perimeter',
        name: 'Side Length',
        shortLabel: 'From side',
        formulaDisplay: 'P = 4 × s',
        variables: [{ symbol: 's', meaning: 'length of one side' }],
        inputKeys: ['s'],
        compute: ({ s }, unit) => {
          const value = 4 * s;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'P = 4 × s' },
              { label: 'Substitute', expression: `P = 4 × ${formatStepNumber(s)}` },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
      {
        id: 'square-perimeter-diagonal',
        metric: 'perimeter',
        name: 'Diagonal',
        shortLabel: 'From diagonal',
        formulaDisplay: 'P = 2√2 × d',
        variables: [{ symbol: 'd', meaning: 'length of the diagonal' }],
        inputKeys: ['d'],
        compute: ({ d }, unit) => {
          const side = d / Math.SQRT2;
          const value = 4 * side;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'P = 2√2 × d' },
              { label: 'Substitute', expression: `P = 2 × 1.41421 × ${formatStepNumber(d)}` },
              { label: 'Multiply', expression: `P = 2.82843 × ${formatStepNumber(d)}` },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
    ],
  },
  {
    id: 'rectangle',
    name: 'Rectangle',
    shortName: 'Rectangle',
    perimeterLabel: 'Perimeter',
    tagline: 'Opposite sides equal with four 90° right angles',
    category: 'quadrilateral',
    primaryGrid: true,
    aliases: ['box', 'oblong', 'quad', 'quadrilateral', 'frame', 'screen', 'card', 'room', 'floor', 'wall'],
    inputs: {
      l: {
        key: 'l',
        symbol: 'l',
        label: 'Length',
        description: 'Longer horizontal side of the rectangle',
        placeholder: 'e.g. 12',
        defaultValue: '12',
        kind: 'length',
      },
      w: {
        key: 'w',
        symbol: 'w',
        label: 'Width',
        description: 'Shorter vertical side of the rectangle',
        placeholder: 'e.g. 7',
        defaultValue: '7',
        kind: 'length',
      },
    },
    defaultAreaFormulaId: 'rect-area',
    defaultPerimeterFormulaId: 'rect-perimeter',
    areaFormulas: [
      {
        id: 'rect-area',
        metric: 'area',
        name: 'Length & Width',
        shortLabel: 'Length × Width',
        formulaDisplay: 'A = l × w',
        variables: [
          { symbol: 'l', meaning: 'length' },
          { symbol: 'w', meaning: 'width' },
        ],
        inputKeys: ['l', 'w'],
        compute: ({ l, w }, unit) => {
          const value = l * w;
          const diag = Math.hypot(l, w);
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = l × w' },
              { label: 'Substitute', expression: `A = ${formatStepNumber(l)} × ${formatStepNumber(w)}` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
            extraNote: {
              label: 'Diagonal',
              value: `${formatNumber(diag)} ${unit}`,
            },
          };
        },
      },
    ],
    perimeterFormulas: [
      {
        id: 'rect-perimeter',
        metric: 'perimeter',
        name: 'Length & Width',
        shortLabel: '2(l + w)',
        formulaDisplay: 'P = 2 × (l + w)',
        variables: [
          { symbol: 'l', meaning: 'length' },
          { symbol: 'w', meaning: 'width' },
        ],
        inputKeys: ['l', 'w'],
        compute: ({ l, w }, unit) => {
          const sum = l + w;
          const value = 2 * sum;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'P = 2 × (l + w)' },
              { label: 'Substitute', expression: `P = 2 × (${formatStepNumber(l)} + ${formatStepNumber(w)})` },
              { label: 'Add sides', expression: `P = 2 × ${formatStepNumber(sum)}` },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
    ],
  },
  {
    id: 'triangle',
    name: 'Triangle',
    shortName: 'Triangle',
    perimeterLabel: 'Perimeter',
    tagline: 'Three-sided polygon with base-height or Heron’s formula',
    category: 'triangle',
    primaryGrid: true,
    aliases: ['3 sides', 'tri', 'scalene', 'isosceles', 'equilateral', 'heron', 'herons', 'pyramid face'],
    inputs: {
      b: {
        key: 'b',
        symbol: 'b',
        label: 'Base (b)',
        description: 'Bottom side of the triangle',
        placeholder: 'e.g. 10',
        defaultValue: '10',
        kind: 'length',
      },
      h: {
        key: 'h',
        symbol: 'h',
        label: 'Height (h)',
        description: 'Perpendicular distance from base to opposite vertex',
        placeholder: 'e.g. 6',
        defaultValue: '6',
        kind: 'length',
      },
      a: {
        key: 'a',
        symbol: 'a',
        label: 'Side a',
        description: 'First side length of the triangle',
        placeholder: 'e.g. 5',
        defaultValue: '5',
        kind: 'length',
      },
      c: {
        key: 'c',
        symbol: 'c',
        label: 'Side c',
        description: 'Third side length of the triangle',
        placeholder: 'e.g. 7',
        defaultValue: '7',
        kind: 'length',
      },
      s: {
        key: 's',
        symbol: 's',
        label: 'Side Length (s)',
        description: 'Length of each equal side of an equilateral triangle',
        placeholder: 'e.g. 6',
        defaultValue: '6',
        kind: 'length',
      },
    },
    defaultAreaFormulaId: 'tri-area-bh',
    defaultPerimeterFormulaId: 'tri-perim-3sides',
    areaFormulas: [
      {
        id: 'tri-area-bh',
        metric: 'area',
        name: 'Base & Height',
        shortLabel: 'Base & Height',
        formulaDisplay: 'A = ½ × b × h',
        variables: [
          { symbol: 'b', meaning: 'base length' },
          { symbol: 'h', meaning: 'perpendicular height' },
        ],
        inputKeys: ['b', 'h'],
        compute: ({ b, h }, unit) => {
          const prod = b * h;
          const value = 0.5 * prod;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = ½ × b × h' },
              { label: 'Substitute', expression: `A = 0.5 × ${formatStepNumber(b)} × ${formatStepNumber(h)}` },
              { label: 'Multiply', expression: `A = 0.5 × ${formatStepNumber(prod)}` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
          };
        },
      },
      {
        id: 'tri-area-heron',
        metric: 'area',
        name: "Heron's Formula (3 Sides)",
        shortLabel: "Heron's (3 sides)",
        formulaDisplay: 'A = √[s(s − a)(s − b)(s − c)]',
        variables: [
          { symbol: 'a, b, c', meaning: 'lengths of the three sides' },
          { symbol: 's', meaning: 'semi-perimeter = (a + b + c) ÷ 2' },
        ],
        inputKeys: ['a', 'b', 'c'],
        validate: validateTriangleInequality,
        compute: ({ a, b, c }, unit) => {
          const s = (a + b + c) / 2;
          const inside = s * (s - a) * (s - b) * (s - c);
          const value = Math.sqrt(Math.max(0, inside));
          return {
            value,
            steps: [
              {
                label: 'Semi-perimeter',
                expression: `s = (${formatStepNumber(a)} + ${formatStepNumber(b)} + ${formatStepNumber(c)}) ÷ 2 = ${formatStepNumber(s)}`,
              },
              {
                label: 'Substitute',
                expression: `A = √[${formatStepNumber(s)} × (${formatStepNumber(s - a)}) × (${formatStepNumber(s - b)}) × (${formatStepNumber(s - c)})]`,
              },
              { label: 'Product under root', expression: `A = √${formatStepNumber(inside)}` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
          };
        },
      },
      {
        id: 'tri-area-equilateral',
        metric: 'area',
        name: 'Equilateral (Equal Sides)',
        shortLabel: 'Equilateral',
        formulaDisplay: 'A = (√3 ÷ 4) × s²',
        variables: [{ symbol: 's', meaning: 'length of each equal side' }],
        inputKeys: ['s'],
        compute: ({ s }, unit) => {
          const value = (Math.sqrt(3) / 4) * s * s;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = (√3 ÷ 4) × s²' },
              { label: 'Substitute', expression: `A = 0.43301 × ${formatStepNumber(s)}²` },
              { label: 'Square side', expression: `A = 0.43301 × ${formatStepNumber(s * s)}` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
            extraNote: {
              label: 'Height',
              value: `${formatNumber((Math.sqrt(3) / 2) * s)} ${unit}`,
            },
          };
        },
      },
    ],
    perimeterFormulas: [
      {
        id: 'tri-perim-3sides',
        metric: 'perimeter',
        name: 'Three Sides',
        shortLabel: '3 sides',
        formulaDisplay: 'P = a + b + c',
        variables: [
          { symbol: 'a, b, c', meaning: 'lengths of the three sides' },
        ],
        inputKeys: ['a', 'b', 'c'],
        validate: validateTriangleInequality,
        compute: ({ a, b, c }, unit) => {
          const value = a + b + c;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'P = a + b + c' },
              {
                label: 'Substitute',
                expression: `P = ${formatStepNumber(a)} + ${formatStepNumber(b)} + ${formatStepNumber(c)}`,
              },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
      {
        id: 'tri-perim-equilateral',
        metric: 'perimeter',
        name: 'Equilateral',
        shortLabel: 'Equilateral',
        formulaDisplay: 'P = 3 × s',
        variables: [{ symbol: 's', meaning: 'length of each equal side' }],
        inputKeys: ['s'],
        compute: ({ s }, unit) => {
          const value = 3 * s;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'P = 3 × s' },
              { label: 'Substitute', expression: `P = 3 × ${formatStepNumber(s)}` },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
    ],
  },
  {
    id: 'right-triangle',
    name: 'Right Triangle',
    shortName: 'Right Tri',
    perimeterLabel: 'Perimeter',
    tagline: 'Triangle with one 90° angle and auto-solved hypotenuse',
    category: 'triangle',
    primaryGrid: false,
    aliases: ['right angle triangle', 'right-angled', 'pythagorean', 'pythagoras', '90 degree', 'hypotenuse', 'legs'],
    inputs: {
      a: {
        key: 'a',
        symbol: 'a',
        label: 'Leg a (Base)',
        description: 'Horizontal side adjacent to the right angle',
        placeholder: 'e.g. 3',
        defaultValue: '6',
        kind: 'length',
      },
      b: {
        key: 'b',
        symbol: 'b',
        label: 'Leg b (Height)',
        description: 'Vertical side adjacent to the right angle',
        placeholder: 'e.g. 4',
        defaultValue: '8',
        kind: 'length',
      },
    },
    defaultAreaFormulaId: 'rtri-area',
    defaultPerimeterFormulaId: 'rtri-perim',
    areaFormulas: [
      {
        id: 'rtri-area',
        metric: 'area',
        name: 'Two Legs',
        shortLabel: '½ × a × b',
        formulaDisplay: 'A = ½ × a × b',
        variables: [
          { symbol: 'a', meaning: 'base leg adjacent to 90°' },
          { symbol: 'b', meaning: 'height leg adjacent to 90°' },
        ],
        inputKeys: ['a', 'b'],
        compute: ({ a, b }, unit) => {
          const value = 0.5 * a * b;
          const c = Math.hypot(a, b);
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = ½ × a × b' },
              { label: 'Substitute', expression: `A = 0.5 × ${formatStepNumber(a)} × ${formatStepNumber(b)}` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
            extraNote: {
              label: 'Hypotenuse (c)',
              value: `${formatNumber(c)} ${unit}`,
            },
          };
        },
      },
    ],
    perimeterFormulas: [
      {
        id: 'rtri-perim',
        metric: 'perimeter',
        name: 'Pythagorean Theorem',
        shortLabel: 'Two legs',
        formulaDisplay: 'P = a + b + √(a² + b²)',
        variables: [
          { symbol: 'a, b', meaning: 'the two perpendicular legs' },
          { symbol: 'c', meaning: 'hypotenuse = √(a² + b²)' },
        ],
        inputKeys: ['a', 'b'],
        compute: ({ a, b }, unit) => {
          const cSq = a * a + b * b;
          const c = Math.sqrt(cSq);
          const value = a + b + c;
          return {
            value,
            steps: [
              {
                label: 'Hypotenuse',
                expression: `c = √(${formatStepNumber(a)}² + ${formatStepNumber(b)}²) = √${formatStepNumber(cSq)} = ${formatStepNumber(c)}`,
              },
              {
                label: 'Add all sides',
                expression: `P = ${formatStepNumber(a)} + ${formatStepNumber(b)} + ${formatStepNumber(c)}`,
              },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
            extraNote: {
              label: 'Hypotenuse (c)',
              value: `${formatNumber(c)} ${unit}`,
            },
          };
        },
      },
    ],
  },
  {
    id: 'circle',
    name: 'Circle',
    shortName: 'Circle',
    perimeterLabel: 'Circumference',
    tagline: 'All points equidistant from the center point',
    category: 'curved',
    primaryGrid: true,
    aliases: ['round', 'disc', 'disk', 'ring', 'ball', 'wheel', 'coin', 'radius', 'diameter', 'circumference', 'pi'],
    inputs: {
      r: {
        key: 'r',
        symbol: 'r',
        label: 'Radius',
        description: 'Distance from the center to the edge',
        placeholder: 'e.g. 5',
        defaultValue: '5',
        kind: 'length',
      },
      d: {
        key: 'd',
        symbol: 'd',
        label: 'Diameter',
        description: 'Full distance straight across through the center',
        placeholder: 'e.g. 10',
        defaultValue: '10',
        kind: 'length',
      },
    },
    defaultAreaFormulaId: 'circle-area-r',
    defaultPerimeterFormulaId: 'circle-circ-r',
    areaFormulas: [
      {
        id: 'circle-area-r',
        metric: 'area',
        name: 'Using Radius',
        shortLabel: 'From radius',
        formulaDisplay: 'A = π × r²',
        variables: [
          { symbol: 'π', meaning: 'pi constant ≈ 3.14159' },
          { symbol: 'r', meaning: 'radius (center to edge)' },
        ],
        inputKeys: ['r'],
        compute: ({ r }, unit) => {
          const rSq = r * r;
          const value = PI * rSq;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = π × r²' },
              { label: 'Substitute', expression: `A = π × ${formatStepNumber(r)}²` },
              { label: 'Square radius', expression: `A = ${PI_DISP} × ${formatStepNumber(rSq)}` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
            extraNote: {
              label: 'Diameter',
              value: `${formatNumber(r * 2)} ${unit}`,
            },
          };
        },
      },
      {
        id: 'circle-area-d',
        metric: 'area',
        name: 'Using Diameter',
        shortLabel: 'From diameter',
        formulaDisplay: 'A = π × (d ÷ 2)²',
        variables: [
          { symbol: 'π', meaning: 'pi constant ≈ 3.14159' },
          { symbol: 'd', meaning: 'diameter (full width)' },
        ],
        inputKeys: ['d'],
        compute: ({ d }, unit) => {
          const r = d / 2;
          const value = PI * r * r;
          return {
            value,
            steps: [
              { label: 'Find radius', expression: `r = ${formatStepNumber(d)} ÷ 2 = ${formatStepNumber(r)}` },
              { label: 'Substitute', expression: `A = ${PI_DISP} × ${formatStepNumber(r)}²` },
              { label: 'Multiply', expression: `A = ${PI_DISP} × ${formatStepNumber(r * r)}` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
            extraNote: {
              label: 'Radius',
              value: `${formatNumber(r)} ${unit}`,
            },
          };
        },
      },
    ],
    perimeterFormulas: [
      {
        id: 'circle-circ-r',
        metric: 'perimeter',
        name: 'Using Radius',
        shortLabel: 'From radius',
        formulaDisplay: 'C = 2 × π × r',
        variables: [
          { symbol: 'π', meaning: 'pi constant ≈ 3.14159' },
          { symbol: 'r', meaning: 'radius (center to edge)' },
        ],
        inputKeys: ['r'],
        compute: ({ r }, unit) => {
          const value = 2 * PI * r;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'C = 2 × π × r' },
              { label: 'Substitute', expression: `C = 2 × ${PI_DISP} × ${formatStepNumber(r)}` },
              { label: 'Result', expression: `C = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
      {
        id: 'circle-circ-d',
        metric: 'perimeter',
        name: 'Using Diameter',
        shortLabel: 'From diameter',
        formulaDisplay: 'C = π × d',
        variables: [
          { symbol: 'π', meaning: 'pi constant ≈ 3.14159' },
          { symbol: 'd', meaning: 'diameter (full width)' },
        ],
        inputKeys: ['d'],
        compute: ({ d }, unit) => {
          const value = PI * d;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'C = π × d' },
              { label: 'Substitute', expression: `C = ${PI_DISP} × ${formatStepNumber(d)}` },
              { label: 'Result', expression: `C = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
    ],
  },
  {
    id: 'parallelogram',
    name: 'Parallelogram',
    shortName: 'Parallelogram',
    perimeterLabel: 'Perimeter',
    tagline: 'Two pairs of parallel opposite sides of equal length',
    category: 'quadrilateral',
    primaryGrid: true,
    aliases: ['slanted rectangle', 'tilted rectangle', 'rhomboid', 'quadrilateral', 'parallel'],
    inputs: {
      b: {
        key: 'b',
        symbol: 'b',
        label: 'Base',
        description: 'Length of the horizontal base side',
        placeholder: 'e.g. 10',
        defaultValue: '10',
        kind: 'length',
      },
      h: {
        key: 'h',
        symbol: 'h',
        label: 'Height',
        description: 'Perpendicular height between parallel bases',
        placeholder: 'e.g. 6',
        defaultValue: '6',
        kind: 'length',
      },
      a: {
        key: 'a',
        symbol: 'a',
        label: 'Slant Side (a)',
        description: 'Length of the slanted side',
        placeholder: 'e.g. 7',
        defaultValue: '7',
        kind: 'length',
      },
    },
    defaultAreaFormulaId: 'para-area',
    defaultPerimeterFormulaId: 'para-perim',
    areaFormulas: [
      {
        id: 'para-area',
        metric: 'area',
        name: 'Base & Height',
        shortLabel: 'Base × Height',
        formulaDisplay: 'A = b × h',
        variables: [
          { symbol: 'b', meaning: 'base length' },
          { symbol: 'h', meaning: 'perpendicular height' },
        ],
        inputKeys: ['b', 'h'],
        compute: ({ b, h }, unit) => {
          const value = b * h;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = b × h' },
              { label: 'Substitute', expression: `A = ${formatStepNumber(b)} × ${formatStepNumber(h)}` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
          };
        },
      },
    ],
    perimeterFormulas: [
      {
        id: 'para-perim',
        metric: 'perimeter',
        name: 'Side & Base',
        shortLabel: '2(a + b)',
        formulaDisplay: 'P = 2 × (a + b)',
        variables: [
          { symbol: 'a', meaning: 'slanted side length' },
          { symbol: 'b', meaning: 'base length' },
        ],
        inputKeys: ['a', 'b'],
        compute: ({ a, b }, unit) => {
          const sum = a + b;
          const value = 2 * sum;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'P = 2 × (a + b)' },
              { label: 'Substitute', expression: `P = 2 × (${formatStepNumber(a)} + ${formatStepNumber(b)})` },
              { label: 'Add sides', expression: `P = 2 × ${formatStepNumber(sum)}` },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
    ],
  },
  {
    id: 'trapezoid',
    name: 'Trapezoid',
    shortName: 'Trapezoid',
    perimeterLabel: 'Perimeter',
    tagline: 'Four-sided shape with one pair of parallel bases',
    category: 'quadrilateral',
    primaryGrid: true,
    aliases: ['trapezium', 'quadrilateral', 'parallel bases', 'isosceles trapezoid'],
    inputs: {
      a: {
        key: 'a',
        symbol: 'a',
        label: 'Top Base (a)',
        description: 'Length of the shorter parallel base',
        placeholder: 'e.g. 6',
        defaultValue: '6',
        kind: 'length',
      },
      b: {
        key: 'b',
        symbol: 'b',
        label: 'Bottom Base (b)',
        description: 'Length of the longer parallel base',
        placeholder: 'e.g. 12',
        defaultValue: '12',
        kind: 'length',
      },
      h: {
        key: 'h',
        symbol: 'h',
        label: 'Height (h)',
        description: 'Perpendicular distance between bases a and b',
        placeholder: 'e.g. 5',
        defaultValue: '5',
        kind: 'length',
      },
      c: {
        key: 'c',
        symbol: 'c',
        label: 'Left Leg (c)',
        description: 'Length of the left non-parallel side',
        placeholder: 'e.g. 5.8',
        defaultValue: '5.8',
        kind: 'length',
      },
      d: {
        key: 'd',
        symbol: 'd',
        label: 'Right Leg (d)',
        description: 'Length of the right non-parallel side',
        placeholder: 'e.g. 5.8',
        defaultValue: '5.8',
        kind: 'length',
      },
    },
    defaultAreaFormulaId: 'trap-area',
    defaultPerimeterFormulaId: 'trap-perim',
    areaFormulas: [
      {
        id: 'trap-area',
        metric: 'area',
        name: 'Average Base × Height',
        shortLabel: 'Bases & Height',
        formulaDisplay: 'A = ((a + b) ÷ 2) × h',
        variables: [
          { symbol: 'a', meaning: 'top parallel base' },
          { symbol: 'b', meaning: 'bottom parallel base' },
          { symbol: 'h', meaning: 'perpendicular height' },
        ],
        inputKeys: ['a', 'b', 'h'],
        compute: ({ a, b, h }, unit) => {
          const avg = (a + b) / 2;
          const value = avg * h;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = ((a + b) ÷ 2) × h' },
              {
                label: 'Average bases',
                expression: `(${formatStepNumber(a)} + ${formatStepNumber(b)}) ÷ 2 = ${formatStepNumber(avg)}`,
              },
              { label: 'Multiply by height', expression: `A = ${formatStepNumber(avg)} × ${formatStepNumber(h)}` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
          };
        },
      },
    ],
    perimeterFormulas: [
      {
        id: 'trap-perim',
        metric: 'perimeter',
        name: 'Sum of Four Sides',
        shortLabel: '4 sides',
        formulaDisplay: 'P = a + b + c + d',
        variables: [
          { symbol: 'a, b', meaning: 'parallel bases' },
          { symbol: 'c, d', meaning: 'left and right legs' },
        ],
        inputKeys: ['a', 'b', 'c', 'd'],
        compute: ({ a, b, c, d }, unit) => {
          const value = a + b + c + d;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'P = a + b + c + d' },
              {
                label: 'Substitute',
                expression: `P = ${formatStepNumber(a)} + ${formatStepNumber(b)} + ${formatStepNumber(c)} + ${formatStepNumber(d)}`,
              },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
    ],
  },
  {
    id: 'rhombus',
    name: 'Rhombus',
    shortName: 'Rhombus',
    perimeterLabel: 'Perimeter',
    tagline: 'Diamond shape with four equal sides and crossing diagonals',
    category: 'quadrilateral',
    primaryGrid: true,
    aliases: ['diamond', 'lozenge', 'kite', 'quadrilateral', 'diagonals', 'equal sides'],
    inputs: {
      p: {
        key: 'p',
        symbol: 'p',
        label: 'Diagonal p',
        description: 'Length of the horizontal diagonal',
        placeholder: 'e.g. 10',
        defaultValue: '10',
        kind: 'length',
      },
      q: {
        key: 'q',
        symbol: 'q',
        label: 'Diagonal q',
        description: 'Length of the vertical diagonal',
        placeholder: 'e.g. 8',
        defaultValue: '8',
        kind: 'length',
      },
      s: {
        key: 's',
        symbol: 's',
        label: 'Side Length (s)',
        description: 'Length of any one equal side',
        placeholder: 'e.g. 6.4',
        defaultValue: '6',
        kind: 'length',
      },
      h: {
        key: 'h',
        symbol: 'h',
        label: 'Height (h)',
        description: 'Perpendicular distance between opposite sides',
        placeholder: 'e.g. 5',
        defaultValue: '5',
        kind: 'length',
      },
    },
    defaultAreaFormulaId: 'rhombus-area-diag',
    defaultPerimeterFormulaId: 'rhombus-perim-diag',
    areaFormulas: [
      {
        id: 'rhombus-area-diag',
        metric: 'area',
        name: 'Using Diagonals',
        shortLabel: 'Diagonals',
        formulaDisplay: 'A = (p × q) ÷ 2',
        variables: [
          { symbol: 'p', meaning: 'first diagonal length' },
          { symbol: 'q', meaning: 'second diagonal length' },
        ],
        inputKeys: ['p', 'q'],
        compute: ({ p, q }, unit) => {
          const prod = p * q;
          const value = prod / 2;
          const side = Math.hypot(p / 2, q / 2);
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = (p × q) ÷ 2' },
              { label: 'Substitute', expression: `A = (${formatStepNumber(p)} × ${formatStepNumber(q)}) ÷ 2` },
              { label: 'Multiply', expression: `A = ${formatStepNumber(prod)} ÷ 2` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
            extraNote: {
              label: 'Side length',
              value: `${formatNumber(side)} ${unit}`,
            },
          };
        },
      },
      {
        id: 'rhombus-area-bh',
        metric: 'area',
        name: 'Side & Height',
        shortLabel: 'Side × Height',
        formulaDisplay: 'A = s × h',
        variables: [
          { symbol: 's', meaning: 'length of one side' },
          { symbol: 'h', meaning: 'perpendicular height' },
        ],
        inputKeys: ['s', 'h'],
        compute: ({ s, h }, unit) => {
          const value = s * h;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = s × h' },
              { label: 'Substitute', expression: `A = ${formatStepNumber(s)} × ${formatStepNumber(h)}` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
          };
        },
      },
    ],
    perimeterFormulas: [
      {
        id: 'rhombus-perim-diag',
        metric: 'perimeter',
        name: 'Using Diagonals',
        shortLabel: 'Diagonals',
        formulaDisplay: 'P = 2 × √(p² + q²)',
        variables: [
          { symbol: 'p, q', meaning: 'the two crossing diagonals' },
        ],
        inputKeys: ['p', 'q'],
        compute: ({ p, q }, unit) => {
          const sumSq = p * p + q * q;
          const root = Math.sqrt(sumSq);
          const value = 2 * root;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'P = 2 × √(p² + q²)' },
              {
                label: 'Substitute',
                expression: `P = 2 × √(${formatStepNumber(p)}² + ${formatStepNumber(q)}²)`,
              },
              { label: 'Sum squares', expression: `P = 2 × √${formatStepNumber(sumSq)} = 2 × ${formatStepNumber(root)}` },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
      {
        id: 'rhombus-perim-side',
        metric: 'perimeter',
        name: 'Using Side Length',
        shortLabel: 'Side length',
        formulaDisplay: 'P = 4 × s',
        variables: [{ symbol: 's', meaning: 'length of one side' }],
        inputKeys: ['s'],
        compute: ({ s }, unit) => {
          const value = 4 * s;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'P = 4 × s' },
              { label: 'Substitute', expression: `P = 4 × ${formatStepNumber(s)}` },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
    ],
  },
  {
    id: 'ellipse',
    name: 'Ellipse',
    shortName: 'Ellipse',
    perimeterLabel: 'Circumference',
    tagline: 'Stretched circle defined by semi-major and semi-minor axes',
    category: 'curved',
    primaryGrid: true,
    aliases: ['oval', 'egg', 'stretched circle', 'semi-major', 'semi-minor', 'racetrack'],
    inputs: {
      a: {
        key: 'a',
        symbol: 'a',
        label: 'Semi-Major Axis (a)',
        description: 'Horizontal radius from center to widest edge',
        placeholder: 'e.g. 8',
        defaultValue: '8',
        kind: 'length',
      },
      b: {
        key: 'b',
        symbol: 'b',
        label: 'Semi-Minor Axis (b)',
        description: 'Vertical radius from center to narrowest edge',
        placeholder: 'e.g. 5',
        defaultValue: '5',
        kind: 'length',
      },
    },
    defaultAreaFormulaId: 'ellipse-area',
    defaultPerimeterFormulaId: 'ellipse-circ',
    areaFormulas: [
      {
        id: 'ellipse-area',
        metric: 'area',
        name: 'Semi-Axes',
        shortLabel: 'π × a × b',
        formulaDisplay: 'A = π × a × b',
        variables: [
          { symbol: 'π', meaning: 'pi constant ≈ 3.14159' },
          { symbol: 'a', meaning: 'semi-major axis (horizontal radius)' },
          { symbol: 'b', meaning: 'semi-minor axis (vertical radius)' },
        ],
        inputKeys: ['a', 'b'],
        compute: ({ a, b }, unit) => {
          const value = PI * a * b;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = π × a × b' },
              {
                label: 'Substitute',
                expression: `A = ${PI_DISP} × ${formatStepNumber(a)} × ${formatStepNumber(b)}`,
              },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
          };
        },
      },
    ],
    perimeterFormulas: [
      {
        id: 'ellipse-circ',
        metric: 'perimeter',
        name: "Ramanujan's Approximation",
        shortLabel: 'Ramanujan',
        formulaDisplay: 'C ≈ π(a + b)[1 + 3h ÷ (10 + √(4 − 3h))]',
        variables: [
          { symbol: 'a, b', meaning: 'semi-major and semi-minor axes' },
          { symbol: 'h', meaning: '(a − b)² ÷ (a + b)²' },
        ],
        inputKeys: ['a', 'b'],
        note: "Exact ellipse perimeter has no elementary formula. Ramanujan's second approximation is accurate to within ~0.0002% for typical shapes.",
        compute: ({ a, b }, unit) => {
          const h = ((a - b) ** 2) / ((a + b) ** 2);
          const factor = 1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h));
          const value = PI * (a + b) * factor;
          return {
            value,
            steps: [
              {
                label: 'Eccentricity term h',
                expression: `h = (${formatStepNumber(a)} − ${formatStepNumber(b)})² ÷ (${formatStepNumber(a)} + ${formatStepNumber(b)})² = ${formatStepNumber(h)}`,
              },
              {
                label: 'Correction factor',
                expression: `1 + 3(${formatStepNumber(h)}) ÷ (10 + √(4 − ${formatStepNumber(3 * h)})) = ${formatStepNumber(factor)}`,
              },
              {
                label: 'Multiply',
                expression: `C ≈ ${PI_DISP} × ${formatStepNumber(a + b)} × ${formatStepNumber(factor)}`,
              },
              { label: 'Result', expression: `C ≈ ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
    ],
  },
  {
    id: 'regular-polygon',
    name: 'Regular Polygon',
    shortName: 'Polygon',
    perimeterLabel: 'Perimeter',
    tagline: 'Equal sides and equal angles for any n ≥ 3 sides',
    category: 'polygon',
    primaryGrid: true,
    aliases: [
      'pentagon',
      'hexagon',
      'heptagon',
      'octagon',
      'nonagon',
      'decagon',
      'dodecagon',
      'n-gon',
      'ngon',
      'stop sign',
      'honeycomb',
      'multi sided',
    ],
    inputs: {
      n: {
        key: 'n',
        symbol: 'n',
        label: 'Number of Sides',
        description: 'Whole number of equal sides (3 to 100)',
        placeholder: 'e.g. 6',
        defaultValue: '6',
        kind: 'count',
        min: 3,
        max: 100,
        step: '1',
        integer: true,
        unitSuffix: ' sides',
      },
      s: {
        key: 's',
        symbol: 's',
        label: 'Side Length',
        description: 'Length of each equal side',
        placeholder: 'e.g. 5',
        defaultValue: '5',
        kind: 'length',
      },
    },
    defaultAreaFormulaId: 'poly-area',
    defaultPerimeterFormulaId: 'poly-perim',
    areaFormulas: [
      {
        id: 'poly-area',
        metric: 'area',
        name: 'Side Length & Count',
        shortLabel: 'n & side',
        formulaDisplay: 'A = (n × s²) ÷ (4 × tan(π ÷ n))',
        variables: [
          { symbol: 'n', meaning: 'number of equal sides (≥ 3)' },
          { symbol: 's', meaning: 'length of each side' },
          { symbol: 'tan(π/n)', meaning: 'tangent using radians' },
        ],
        inputKeys: ['n', 's'],
        compute: ({ n, s }, unit) => {
          const tanVal = Math.tan(PI / n);
          const numerator = n * s * s;
          const denominator = 4 * tanVal;
          const value = numerator / denominator;
          const interiorAngle = ((n - 2) * 180) / n;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = (n × s²) ÷ (4 × tan(π ÷ n))' },
              {
                label: 'Numerator',
                expression: `${n} × ${formatStepNumber(s)}² = ${formatStepNumber(numerator)}`,
              },
              {
                label: 'Denominator',
                expression: `4 × tan(${formatStepNumber(180 / n)}°) = 4 × ${formatStepNumber(tanVal)} = ${formatStepNumber(denominator)}`,
              },
              { label: 'Divide', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
            extraNote: {
              label: 'Interior angle',
              value: `${formatNumber(interiorAngle)}° (${getPolygonDisplayName(n)})`,
            },
          };
        },
      },
    ],
    perimeterFormulas: [
      {
        id: 'poly-perim',
        metric: 'perimeter',
        name: 'Side Length & Count',
        shortLabel: 'n × s',
        formulaDisplay: 'P = n × s',
        variables: [
          { symbol: 'n', meaning: 'number of equal sides' },
          { symbol: 's', meaning: 'length of each side' },
        ],
        inputKeys: ['n', 's'],
        compute: ({ n, s }, unit) => {
          const value = n * s;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'P = n × s' },
              { label: 'Substitute', expression: `P = ${n} × ${formatStepNumber(s)}` },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
    ],
  },
  {
    id: 'sector',
    name: 'Circular Sector',
    shortName: 'Sector',
    perimeterLabel: 'Perimeter',
    tagline: 'Pie-slice wedge of a circle with radius and central angle',
    category: 'curved',
    primaryGrid: false,
    aliases: ['pie', 'pie slice', 'pizza', 'pizza slice', 'wedge', 'arc', 'circular sector', 'slice'],
    inputs: {
      r: {
        key: 'r',
        symbol: 'r',
        label: 'Radius (r)',
        description: 'Distance from the center to the curved arc',
        placeholder: 'e.g. 8',
        defaultValue: '8',
        kind: 'length',
      },
      theta: {
        key: 'theta',
        symbol: 'θ',
        label: 'Central Angle (θ)',
        description: 'Angle between the two straight radii (degrees)',
        placeholder: 'e.g. 90',
        defaultValue: '90',
        kind: 'angle',
        min: 0.01,
        max: 360,
        unitSuffix: '°',
      },
    },
    defaultAreaFormulaId: 'sector-area',
    defaultPerimeterFormulaId: 'sector-perim',
    areaFormulas: [
      {
        id: 'sector-area',
        metric: 'area',
        name: 'Radius & Angle',
        shortLabel: 'Radius & θ°',
        formulaDisplay: 'A = (θ ÷ 360) × π × r²',
        variables: [
          { symbol: 'θ', meaning: 'central angle in degrees' },
          { symbol: 'r', meaning: 'radius of the circle' },
        ],
        inputKeys: ['r', 'theta'],
        compute: ({ r, theta }, unit) => {
          const frac = theta / 360;
          const value = frac * PI * r * r;
          const arcLen = frac * 2 * PI * r;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = (θ ÷ 360) × π × r²' },
              {
                label: 'Fraction of circle',
                expression: `${formatStepNumber(theta)}° ÷ 360° = ${formatStepNumber(frac)}`,
              },
              {
                label: 'Multiply',
                expression: `A = ${formatStepNumber(frac)} × ${PI_DISP} × ${formatStepNumber(r * r)}`,
              },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
            extraNote: {
              label: 'Arc length',
              value: `${formatNumber(arcLen)} ${unit}`,
            },
          };
        },
      },
    ],
    perimeterFormulas: [
      {
        id: 'sector-perim',
        metric: 'perimeter',
        name: 'Two Radii + Arc',
        shortLabel: '2r + Arc',
        formulaDisplay: 'P = 2r + (θ ÷ 360) × 2πr',
        variables: [
          { symbol: 'r', meaning: 'radius of the circle' },
          { symbol: 'θ', meaning: 'central angle in degrees' },
        ],
        inputKeys: ['r', 'theta'],
        compute: ({ r, theta }, unit) => {
          const isFullCircle = Math.abs(theta - 360) < 1e-9;
          const arcLen = (theta / 360) * 2 * PI * r;
          if (isFullCircle) {
            return {
              value: arcLen,
              steps: [
                { label: 'Full circle (360°)', expression: 'P = 2 × π × r' },
                { label: 'Substitute', expression: `P = 2 × ${PI_DISP} × ${formatStepNumber(r)}` },
                { label: 'Result', expression: `P = ${formatStepNumber(arcLen)} ${getPerimeterUnit(unit)}` },
              ],
              extraNote: {
                label: 'Note',
                value: '360° forms a complete circle',
              },
            };
          }
          const value = 2 * r + arcLen;
          return {
            value,
            steps: [
              {
                label: 'Arc length (L)',
                expression: `L = (${formatStepNumber(theta)} ÷ 360) × 2π × ${formatStepNumber(r)} = ${formatStepNumber(arcLen)}`,
              },
              {
                label: 'Add two radii',
                expression: `P = 2(${formatStepNumber(r)}) + ${formatStepNumber(arcLen)}`,
              },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
            extraNote: {
              label: 'Arc length (L)',
              value: `${formatNumber(arcLen)} ${unit}`,
            },
          };
        },
      },
    ],
  },
  {
    id: 'semicircle',
    name: 'Semicircle',
    shortName: 'Semicircle',
    perimeterLabel: 'Perimeter',
    tagline: 'Exact half of a circle closed by its straight diameter',
    category: 'curved',
    primaryGrid: false,
    aliases: ['half circle', 'half-circle', 'semi circle', 'semi-circle', 'arch', 'dome', 'protractor'],
    inputs: {
      r: {
        key: 'r',
        symbol: 'r',
        label: 'Radius',
        description: 'Distance from the midpoint of the base to the arc',
        placeholder: 'e.g. 6',
        defaultValue: '6',
        kind: 'length',
      },
      d: {
        key: 'd',
        symbol: 'd',
        label: 'Diameter',
        description: 'Length of the flat bottom edge',
        placeholder: 'e.g. 12',
        defaultValue: '12',
        kind: 'length',
      },
    },
    defaultAreaFormulaId: 'semi-area-r',
    defaultPerimeterFormulaId: 'semi-perim-r',
    areaFormulas: [
      {
        id: 'semi-area-r',
        metric: 'area',
        name: 'Using Radius',
        shortLabel: 'From radius',
        formulaDisplay: 'A = ½ × π × r²',
        variables: [{ symbol: 'r', meaning: 'radius of the semicircle' }],
        inputKeys: ['r'],
        compute: ({ r }, unit) => {
          const value = 0.5 * PI * r * r;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = ½ × π × r²' },
              { label: 'Substitute', expression: `A = 0.5 × ${PI_DISP} × ${formatStepNumber(r)}²` },
              { label: 'Multiply', expression: `A = 0.5 × ${PI_DISP} × ${formatStepNumber(r * r)}` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
          };
        },
      },
      {
        id: 'semi-area-d',
        metric: 'area',
        name: 'Using Diameter',
        shortLabel: 'From diameter',
        formulaDisplay: 'A = (π × d²) ÷ 8',
        variables: [{ symbol: 'd', meaning: 'flat diameter edge' }],
        inputKeys: ['d'],
        compute: ({ d }, unit) => {
          const value = (PI * d * d) / 8;
          return {
            value,
            steps: [
              { label: 'Formula', expression: 'A = (π × d²) ÷ 8' },
              { label: 'Substitute', expression: `A = (${PI_DISP} × ${formatStepNumber(d)}²) ÷ 8` },
              { label: 'Divide', expression: `A = ${formatStepNumber(PI * d * d)} ÷ 8` },
              { label: 'Result', expression: `A = ${formatStepNumber(value)} ${getAreaUnit(unit)}` },
            ],
          };
        },
      },
    ],
    perimeterFormulas: [
      {
        id: 'semi-perim-r',
        metric: 'perimeter',
        name: 'Using Radius',
        shortLabel: 'From radius',
        formulaDisplay: 'P = πr + 2r',
        variables: [{ symbol: 'r', meaning: 'radius of the semicircle' }],
        inputKeys: ['r'],
        compute: ({ r }, unit) => {
          const arc = PI * r;
          const flat = 2 * r;
          const value = arc + flat;
          return {
            value,
            steps: [
              { label: 'Curved arc', expression: `π × ${formatStepNumber(r)} = ${formatStepNumber(arc)}` },
              { label: 'Flat diameter', expression: `2 × ${formatStepNumber(r)} = ${formatStepNumber(flat)}` },
              { label: 'Sum', expression: `P = ${formatStepNumber(arc)} + ${formatStepNumber(flat)} = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
      {
        id: 'semi-perim-d',
        metric: 'perimeter',
        name: 'Using Diameter',
        shortLabel: 'From diameter',
        formulaDisplay: 'P = (π × d ÷ 2) + d',
        variables: [{ symbol: 'd', meaning: 'flat diameter edge' }],
        inputKeys: ['d'],
        compute: ({ d }, unit) => {
          const arc = (PI * d) / 2;
          const value = arc + d;
          return {
            value,
            steps: [
              { label: 'Curved arc', expression: `(${PI_DISP} × ${formatStepNumber(d)}) ÷ 2 = ${formatStepNumber(arc)}` },
              { label: 'Add diameter', expression: `P = ${formatStepNumber(arc)} + ${formatStepNumber(d)}` },
              { label: 'Result', expression: `P = ${formatStepNumber(value)} ${getPerimeterUnit(unit)}` },
            ],
          };
        },
      },
    ],
  },
];

export const SHAPE_MAP: Record<ShapeId, ShapeDefinition> = SHAPES.reduce(
  (acc, shape) => {
    acc[shape.id] = shape;
    return acc;
  },
  {} as Record<ShapeId, ShapeDefinition>
);

export const PRIMARY_SHAPES = SHAPES.filter((s) => s.primaryGrid);
export const SECONDARY_SHAPES = SHAPES.filter((s) => !s.primaryGrid);

export function getDefaultInputs(shape: ShapeDefinition): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, field] of Object.entries(shape.inputs)) {
    result[key] = field.defaultValue;
  }
  return result;
}
