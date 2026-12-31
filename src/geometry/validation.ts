import type {
  FormulaDefinition,
  InputFieldDefinition,
  InputValues,
  NumericValues,
  ValidationError,
} from './types';

export interface ParsedInputsResult {
  numeric: NumericValues;
  errors: ValidationError[];
  hasEmpty: boolean;
  isValid: boolean;
}

/**
 * Validates and parses all required input keys for the active formula set.
 * Enforces positive numbers, non-zero rules, integer constraints, and geometric
 * constraints (such as the triangle inequality theorem and sector angle range).
 */
export function validateInputs(
  fieldDefs: Record<string, InputFieldDefinition>,
  activeKeys: string[],
  rawValues: InputValues,
  activeFormulas: FormulaDefinition[]
): ParsedInputsResult {
  const numeric: NumericValues = {};
  const errors: ValidationError[] = [];
  let hasEmpty = false;

  const uniqueKeys = Array.from(new Set(activeKeys));

  for (const key of uniqueKeys) {
    const field = fieldDefs[key];
    if (!field) continue;

    const raw = (rawValues[key] ?? '').trim();
    if (raw === '') {
      hasEmpty = true;
      continue;
    }

    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      errors.push({
        field: key,
        message: `${field.label} must be a valid number.`,
      });
      continue;
    }

    if (parsed < 0) {
      errors.push({
        field: key,
        message: `${field.label} cannot be negative.`,
      });
      continue;
    }

    if (parsed === 0) {
      errors.push({
        field: key,
        message: `${field.label} must be greater than 0.`,
      });
      continue;
    }

    if (field.integer && !Number.isInteger(parsed)) {
      errors.push({
        field: key,
        message: `${field.label} must be a whole number.`,
      });
      continue;
    }

    if (field.min !== undefined && parsed < field.min) {
      errors.push({
        field: key,
        message: `${field.label} must be at least ${field.min}${field.unitSuffix ?? ''}.`,
      });
      continue;
    }

    if (field.max !== undefined && parsed > field.max) {
      errors.push({
        field: key,
        message: `${field.label} must be at most ${field.max}${field.unitSuffix ?? ''}.`,
      });
      continue;
    }

    numeric[key] = parsed;
  }

  // Only run cross-field geometric validators when every required key parsed cleanly
  const fieldErrorKeys = new Set(errors.map((e) => e.field));
  for (const formula of activeFormulas) {
    if (!formula.validate) continue;
    const allPresent = formula.inputKeys.every(
      (k) => numeric[k] !== undefined && !fieldErrorKeys.has(k)
    );
    if (!allPresent) continue;

    const crossErrors = formula.validate(numeric);
    for (const err of crossErrors) {
      // Avoid duplicate identical messages across both area/perimeter formulas
      if (!errors.some((e) => e.field === err.field && e.message === err.message)) {
        errors.push(err);
      }
    }
  }

  return {
    numeric,
    errors,
    hasEmpty,
    isValid: !hasEmpty && errors.length === 0,
  };
}

/**
 * Reusable triangle inequality validator for side lengths a, b, c.
 */
export function validateTriangleInequality(values: NumericValues): ValidationError[] {
  const { a, b, c } = values;
  if (a === undefined || b === undefined || c === undefined) return [];

  if (a + b <= c) {
    return [
      {
        field: '_form',
        message: `Impossible triangle: sides a (${a}) + b (${b}) must be greater than c (${c}).`,
      },
    ];
  }
  if (a + c <= b) {
    return [
      {
        field: '_form',
        message: `Impossible triangle: sides a (${a}) + c (${c}) must be greater than b (${b}).`,
      },
    ];
  }
  if (b + c <= a) {
    return [
      {
        field: '_form',
        message: `Impossible triangle: sides b (${b}) + c (${c}) must be greater than a (${a}).`,
      },
    ];
  }
  return [];
}
