import React from 'react';
import { BookOpen, Info } from 'lucide-react';
import type { FormulaDefinition } from '../geometry';

interface FormulaCardProps {
  formula: FormulaDefinition;
  alternatives: FormulaDefinition[];
  onSelectFormula: (formulaId: string) => void;
  perimeterLabel?: 'Perimeter' | 'Circumference';
  accent: 'area' | 'perimeter';
  highlighted?: boolean;
}

export const FormulaCard: React.FC<FormulaCardProps> = ({
  formula,
  alternatives,
  onSelectFormula,
  perimeterLabel = 'Perimeter',
  accent,
  highlighted = false,
}) => {
  const isArea = accent === 'area';
  const badgeClasses = isArea
    ? 'bg-[#EEF0FF] text-[#4B44E0] dark:bg-[#4B44E0]/20 dark:text-[#A8A4FF]'
    : 'bg-[#E8F7F5] text-[#0E7A72] dark:bg-[#119188]/20 dark:text-[#5DD4C9]';
  const borderClasses = isArea
    ? 'border-[#4B44E0]/25 dark:border-[#6E68F5]/30'
    : 'border-[#119188]/25 dark:border-[#2BB5AA]/30';
  const iconColor = isArea
    ? 'text-[#4B44E0] dark:text-[#817CF8]'
    : 'text-[#119188] dark:text-[#2BB5AA]';
  const activeTabClasses = isArea
    ? 'bg-[#4B44E0] text-white shadow-xs dark:bg-[#6E68F5]'
    : 'bg-[#119188] text-white shadow-xs dark:bg-[#199E94]';
  const formulaBg = isArea
    ? 'bg-[#EEF0FF]/70 text-[#232070] border-[#4B44E0]/15 dark:bg-[#1B1F42]/70 dark:text-[#E8E7FF] dark:border-[#6E68F5]/25'
    : 'bg-[#E8F7F5]/75 text-[#094742] border-[#119188]/15 dark:bg-[#0D2B2A]/70 dark:text-[#DCF7F4] dark:border-[#2BB5AA]/25';

  const highlightRing = highlighted
    ? isArea
      ? 'ring-3 ring-[#4B44E0]/30 shadow-md shadow-[#4B44E0]/10'
      : 'ring-3 ring-[#119188]/30 shadow-md shadow-[#119188]/10'
    : '';

  return (
    <div
      className={`rounded-2xl border bg-white p-4 shadow-sm transition-all duration-300 dark:bg-[#111827] ${borderClasses} ${highlightRing}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className={`h-4 w-4 ${iconColor}`} />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Suggested Formula
          </span>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClasses}`}>
          {isArea ? 'Area' : perimeterLabel} · {formula.name}
        </span>
      </div>

      {/* Formula equation display */}
      <div
        className={`mt-3 rounded-xl border px-4 py-3 text-center font-mono text-lg font-semibold tracking-tight tabular-nums sm:text-xl ${formulaBg}`}
      >
        {formula.formulaDisplay}
      </div>

      {/* Plain-English variable legend */}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
        {formula.variables.map((v) => (
          <div key={v.symbol} className="flex items-baseline gap-1.5">
            <code
              className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                isArea
                  ? 'bg-[#EEF0FF] text-[#4B44E0] dark:bg-[#4B44E0]/20 dark:text-[#A8A4FF]'
                  : 'bg-[#E8F7F5] text-[#0E7A72] dark:bg-[#119188]/20 dark:text-[#5DD4C9]'
              }`}
            >
              {v.symbol}
            </code>
            <span className="text-slate-500 dark:text-slate-400">= {v.meaning}</span>
          </div>
        ))}
      </div>

      {formula.note && (
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span>{formula.note}</span>
        </div>
      )}

      {/* Alternative formulas switcher with logo-inspired dashed cut divider */}
      {alternatives.length > 1 && (
        <div className="gk-dashed-divider mt-3.5 pt-3">
          <span className="mb-1.5 block text-[11px] font-medium text-slate-400 dark:text-slate-500">
            Alternative formulas:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {alternatives.map((alt) => {
              const active = alt.id === formula.id;
              return (
                <button
                  key={alt.id}
                  type="button"
                  onClick={() => onSelectFormula(alt.id)}
                  className={`rounded-xl px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                    active
                      ? activeTabClasses
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {alt.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
