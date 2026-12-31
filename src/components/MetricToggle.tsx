import React from 'react';
import type { MetricMode } from '../geometry';

interface MetricToggleProps {
  value: MetricMode;
  onChange: (mode: MetricMode) => void;
  perimeterLabel: 'Perimeter' | 'Circumference';
}

export const MetricToggle: React.FC<MetricToggleProps> = ({
  value,
  onChange,
  perimeterLabel,
}) => {
  const options: Array<{ id: MetricMode; label: string; activeClass: string; dotClass: string }> = [
    {
      id: 'area',
      label: 'Area',
      activeClass:
        'bg-[#4B44E0] text-white shadow-sm shadow-[#4B44E0]/25 dark:bg-[#6E68F5]',
      dotClass: 'bg-[#4B44E0] dark:bg-[#817CF8]',
    },
    {
      id: 'perimeter',
      label: perimeterLabel,
      activeClass:
        'bg-[#119188] text-white shadow-sm shadow-[#119188]/25 dark:bg-[#199E94]',
      dotClass: 'bg-[#119188] dark:bg-[#2BB5AA]',
    },
    {
      id: 'both',
      label: 'Both',
      activeClass:
        'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900',
      dotClass: 'bg-gradient-to-r from-[#4B44E0] to-[#119188]',
    },
  ];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          What to Calculate
        </span>
      </div>
      <div
        role="radiogroup"
        aria-label="Metric to calculate"
        className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80"
      >
        {options.map((opt) => {
          const isActive = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => onChange(opt.id)}
              className={`relative flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2.5 text-sm font-semibold transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900 ${
                isActive
                  ? opt.activeClass
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
              }`}
            >
              {!isActive && (
                <span className={`h-1.5 w-1.5 rounded-full opacity-75 ${opt.dotClass}`} />
              )}
              <span className="truncate">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
