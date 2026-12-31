import type { Unit } from './types';

export interface UnitInfo {
  id: Unit;
  label: string;
  name: string;
  /** Factor to convert 1 unit to meters */
  toMeters: number;
}

export const UNITS: UnitInfo[] = [
  { id: 'mm', label: 'mm', name: 'Millimeters', toMeters: 0.001 },
  { id: 'cm', label: 'cm', name: 'Centimeters', toMeters: 0.01 },
  { id: 'm', label: 'm', name: 'Meters', toMeters: 1 },
  { id: 'in', label: 'in', name: 'Inches', toMeters: 0.0254 },
  { id: 'ft', label: 'ft', name: 'Feet', toMeters: 0.3048 },
];

export const UNIT_MAP: Record<Unit, UnitInfo> = {
  mm: UNITS[0],
  cm: UNITS[1],
  m: UNITS[2],
  in: UNITS[3],
  ft: UNITS[4],
};

export function getAreaUnit(unit: Unit): string {
  return `${unit}²`;
}

export function getPerimeterUnit(unit: Unit): string {
  return unit;
}

export function convertLength(value: number, from: Unit, to: Unit): number {
  if (from === to) return value;
  const meters = value * UNIT_MAP[from].toMeters;
  return meters / UNIT_MAP[to].toMeters;
}

/**
 * Formats a numeric value cleanly for display:
 * - Avoids trailing zeros (e.g., 12.00 -> 12, 7.50 -> 7.5)
 * - Uses scientific notation for extremely tiny or huge values
 * - Handles -0 gracefully
 */
export function formatNumber(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return '—';
  const normalized = Math.abs(value) < 1e-12 ? 0 : value;
  if (normalized === 0) return '0';
  if (Math.abs(normalized) >= 1e9 || (Math.abs(normalized) > 0 && Math.abs(normalized) < 1e-4)) {
    return normalized.toExponential(3).replace(/\.?0+e/, 'e');
  }
  const factor = 10 ** maxDecimals;
  const rounded = Math.round((normalized + Number.EPSILON) * factor) / factor;
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: maxDecimals,
    minimumFractionDigits: 0,
  }).format(rounded);
}

/**
 * Formats an intermediate step number with clean precision (up to 4 decimals).
 */
export function formatStepNumber(value: number, maxDecimals = 4): string {
  if (!Number.isFinite(value)) return '—';
  const normalized = Math.abs(value) < 1e-12 ? 0 : value;
  if (normalized === 0) return '0';
  if (Math.abs(normalized) >= 1e9 || (Math.abs(normalized) > 0 && Math.abs(normalized) < 1e-4)) {
    return normalized.toExponential(3).replace(/\.?0+e/, 'e');
  }
  const factor = 10 ** maxDecimals;
  const rounded = Math.round((normalized + Number.EPSILON) * factor) / factor;
  return String(rounded);
}
