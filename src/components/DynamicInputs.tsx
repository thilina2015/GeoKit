import React, { useEffect, useRef } from 'react';
import { AlertCircle, RotateCcw, Ruler } from 'lucide-react';
import {
  UNITS,
  type InputFieldDefinition,
  type InputValues,
  type Unit,
  type ValidationError,
} from '../geometry';

interface DynamicInputsProps {
  fields: InputFieldDefinition[];
  values: InputValues;
  unit: Unit;
  errors: ValidationError[];
  onChangeValue: (key: string, value: string) => void;
  onChangeUnit: (unit: Unit) => void;
  onResetDefaults: () => void;
  focusTrigger?: number;
}

export const DynamicInputs: React.FC<DynamicInputsProps> = ({
  fields,
  values,
  unit,
  errors,
  onChangeValue,
  onChangeUnit,
  onResetDefaults,
  focusTrigger,
}) => {
  const firstInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!focusTrigger) return;
    const id = window.setTimeout(() => {
      firstInputRef.current?.focus();
      firstInputRef.current?.select();
    }, 60);
    return () => window.clearTimeout(id);
  }, [focusTrigger]);
  const formErrors = errors.filter((e) => e.field === '_form');
  const errorMap = new Map<string, string>();
  for (const err of errors) {
    if (err.field !== '_form' && !errorMap.has(err.field)) {
      errorMap.set(err.field, err.message);
    }
  }

  return (
    <div className="space-y-3.5">
      {/* Header row with Unit Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Ruler className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Measurements
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onResetDefaults}
            title="Reset sample values"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>

          <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="sr-only">Unit</span>
            <select
              value={unit}
              onChange={(e) => onChangeUnit(e.target.value as Unit)}
              aria-label="Measurement unit"
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-indigo-400 cursor-pointer"
            >
              {UNITS.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.name})
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Dynamic Input Grid */}
      <div className={`grid gap-3 ${fields.length >= 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
        {fields.map((field, index) => {
          const fieldError = errorMap.get(field.key);
          const suffix =
            field.unitSuffix !== undefined
              ? field.unitSuffix.trim()
              : field.kind === 'count'
              ? ''
              : unit;
          const isInvalid = Boolean(fieldError);

          return (
            <div key={field.key} className="space-y-1">
              <label
                htmlFor={`input-${field.key}`}
                className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <span className="flex items-center gap-1.5">
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-slate-100 px-1 font-mono text-[11px] font-bold text-indigo-600 dark:bg-slate-800 dark:text-indigo-300">
                    {field.symbol}
                  </span>
                  <span>{field.label}</span>
                </span>
              </label>

              <div className="relative">
                <input
                  ref={index === 0 ? firstInputRef : undefined}
                  id={`input-${field.key}`}
                  type="number"
                  inputMode="decimal"
                  step={field.step ?? 'any'}
                  min={field.min}
                  max={field.max}
                  value={values[field.key] ?? ''}
                  onChange={(e) => onChangeValue(field.key, e.target.value)}
                  placeholder={field.placeholder}
                  aria-invalid={isInvalid}
                  aria-describedby={fieldError ? `err-${field.key}` : undefined}
                  className={`w-full rounded-xl border bg-slate-50/70 py-2.5 pl-3.5 text-sm font-medium text-slate-900 transition-all placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-3 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800 ${
                    suffix ? 'pr-12' : 'pr-3.5'
                  } ${
                    isInvalid
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15 dark:border-rose-500/80'
                      : 'border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/15 dark:border-slate-700 dark:focus:border-indigo-400'
                  }`}
                />
                {suffix && (
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center font-mono text-xs font-medium text-slate-400 dark:text-slate-500">
                    {suffix}
                  </span>
                )}
              </div>

              {fieldError ? (
                <p
                  id={`err-${field.key}`}
                  role="alert"
                  className="flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
                >
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  <span>{fieldError}</span>
                </p>
              ) : (
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  {field.description}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Cross-field validation banner (e.g. Triangle Inequality Theorem) */}
      {formErrors.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
          <div className="space-y-1">
            {formErrors.map((err, i) => (
              <p key={i}>{err.message}</p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
