export type Unit = 'mm' | 'cm' | 'm' | 'in' | 'ft';

export type MetricMode = 'area' | 'perimeter' | 'both';

export type ShapeId =
  | 'square'
  | 'rectangle'
  | 'triangle'
  | 'right-triangle'
  | 'circle'
  | 'sector'
  | 'semicircle'
  | 'parallelogram'
  | 'trapezoid'
  | 'rhombus'
  | 'ellipse'
  | 'regular-polygon';

export type InputKey = string;

export type InputValues = Record<InputKey, string>;

export type NumericValues = Record<InputKey, number>;

export interface InputFieldDefinition {
  key: InputKey;
  symbol: string;
  label: string;
  description: string;
  placeholder: string;
  defaultValue: string;
  kind?: 'length' | 'angle' | 'count';
  min?: number;
  max?: number;
  step?: string;
  integer?: boolean;
  /** Optional unit override for non-length inputs such as degrees or side count. */
  unitSuffix?: string;
}

export interface FormulaVariable {
  symbol: string;
  meaning: string;
}

export interface CalculationStep {
  label?: string;
  expression: string;
}

export interface MetricResult {
  value: number;
  formattedValue: string;
  unitLabel: string;
  formulaId: string;
  formulaName: string;
  formulaDisplay: string;
  steps: CalculationStep[];
  /** Optional secondary derived measurement (e.g., hypotenuse or arc length). */
  extraNote?: {
    label: string;
    value: string;
  };
}

export interface FormulaDefinition {
  id: string;
  metric: 'area' | 'perimeter';
  name: string;
  shortLabel: string;
  /** Clean mathematical formula string */
  formulaDisplay: string;
  /** Plain-English legend for each symbol in this formula */
  variables: FormulaVariable[];
  /** Input keys required by this formula */
  inputKeys: InputKey[];
  /** Optional formula-specific cross-field validator */
  validate?: (values: NumericValues) => ValidationError[];
  /** Optional formula-level note (e.g., approximation note for ellipse perimeter) */
  note?: string;
  /** Pure calculation function returning numeric value, step breakdown, and optional extra info */
  compute: (
    values: NumericValues,
    unit: Unit
  ) => {
    value: number;
    steps: CalculationStep[];
    extraNote?: { label: string; value: string };
  };
}

export interface ShapeDefinition {
  id: ShapeId;
  name: string;
  shortName: string;
  perimeterLabel: 'Perimeter' | 'Circumference';
  tagline: string;
  category: 'quadrilateral' | 'triangle' | 'curved' | 'polygon';
  primaryGrid: boolean;
  inputs: Record<InputKey, InputFieldDefinition>;
  areaFormulas: FormulaDefinition[];
  perimeterFormulas: FormulaDefinition[];
  /** Default formula ids per metric */
  defaultAreaFormulaId: string;
  defaultPerimeterFormulaId: string;
  /** Keywords & synonyms used by natural language search */
  aliases: string[];
}

export interface ValidationError {
  field: InputKey | '_form';
  message: string;
}

export interface SearchSuggestion {
  shapeId: ShapeId;
  label: string;
  reason: string;
  score: number;
  presetInputs?: Record<string, string>;
  presetLabel?: string;
}

export interface HistoryEntry {
  id: string;
  timestamp: number;
  shapeId: ShapeId;
  shapeName: string;
  metricMode: MetricMode;
  unit: Unit;
  inputs: Record<string, string>;
  areaFormulaId: string;
  perimeterFormulaId: string;
  areaSummary?: {
    formulaName: string;
    valueText: string;
  };
  perimeterSummary?: {
    label: string;
    formulaName: string;
    valueText: string;
  };
  isComposite?: boolean;
  compositeVertices?: Array<{ x: number; y: number }>;
  compositeEdgeInputs?: string[];
}
