import type { FormulaDefinition, MetricResult, NumericValues, Unit } from './types';
import { formatNumber, getAreaUnit, getPerimeterUnit } from './units';

export function computeMetric(
  formula: FormulaDefinition,
  values: NumericValues,
  unit: Unit
): MetricResult {
  const { value, steps, extraNote } = formula.compute(values, unit);
  const unitLabel = formula.metric === 'area' ? getAreaUnit(unit) : getPerimeterUnit(unit);
  return {
    value,
    formattedValue: formatNumber(value, 2),
    unitLabel,
    formulaId: formula.id,
    formulaName: formula.name,
    formulaDisplay: formula.formulaDisplay,
    steps,
    extraNote,
  };
}
