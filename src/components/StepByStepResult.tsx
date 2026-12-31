import React, { useState } from 'react';
import { BookmarkPlus, Check, ChevronDown, ChevronUp, Copy } from 'lucide-react';
import type { MetricResult } from '../geometry';

interface StepByStepResultProps {
  shapeName: string;
  perimeterLabel: 'Perimeter' | 'Circumference';
  areaResult: MetricResult | null;
  perimeterResult: MetricResult | null;
  hasEmpty: boolean;
  hasErrors: boolean;
  onSaveToHistory: () => void;
  justSaved: boolean;
}

const ResultBlock: React.FC<{
  title: string;
  result: MetricResult;
  accent: 'area' | 'perimeter';
}> = ({ title, result, accent }) => {
  const [expanded, setExpanded] = useState(true);
  const isArea = accent === 'area';

  const cardRing = isArea
    ? 'border-indigo-200/90 bg-gradient-to-br from-indigo-50/90 via-white to-white dark:border-indigo-500/30 dark:from-indigo-950/50 dark:via-slate-900 dark:to-slate-900'
    : 'border-teal-200/90 bg-gradient-to-br from-teal-50/90 via-white to-white dark:border-teal-500/30 dark:from-teal-950/50 dark:via-slate-900 dark:to-slate-900';

  const labelColor = isArea
    ? 'text-indigo-700 dark:text-indigo-300'
    : 'text-teal-700 dark:text-teal-300';

  const valueColor = isArea
    ? 'text-indigo-950 dark:text-indigo-50'
    : 'text-teal-950 dark:text-teal-50';

  const unitColor = isArea
    ? 'text-indigo-600 dark:text-indigo-300'
    : 'text-teal-600 dark:text-teal-300';

  const stepBadge = isArea
    ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
    : 'bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300';

  return (
    <div className={`animate-fade-slide-up overflow-hidden rounded-2xl border p-4 shadow-sm ${cardRing}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className={`text-xs font-semibold uppercase tracking-wider ${labelColor}`}>
            {title}
          </p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className={`font-sans text-3xl font-extrabold tracking-tight sm:text-4xl ${valueColor}`}>
              {result.formattedValue}
            </span>
            <span className={`font-mono text-lg font-semibold ${unitColor}`}>
              {result.unitLabel}
            </span>
          </div>
        </div>

        {result.extraNote && (
          <div className="rounded-lg border border-slate-200/80 bg-white/80 px-2.5 py-1.5 text-right text-[11px] dark:border-slate-700 dark:bg-slate-800/80">
            <span className="block text-slate-400 dark:text-slate-500">{result.extraNote.label}</span>
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
              {result.extraNote.value}
            </span>
          </div>
        )}
      </div>

      {/* Step-by-step accordion */}
      <div className="mt-4 border-t border-slate-200/70 pt-3 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer"
        >
          <span>Step-by-Step Breakdown</span>
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {expanded && (
          <ol className="mt-2.5 space-y-2">
            {result.steps.map((step, index) => (
              <li
                key={index}
                className="flex items-start gap-2.5 rounded-lg bg-slate-50/90 px-3 py-2 text-xs dark:bg-slate-800/60"
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${stepBadge}`}
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  {step.label && (
                    <span className="mr-1.5 font-sans text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      {step.label}:
                    </span>
                  )}
                  <span className="break-words font-mono text-xs font-medium text-slate-800 dark:text-slate-100">
                    {step.expression}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
};

export const StepByStepResult: React.FC<StepByStepResultProps> = ({
  shapeName,
  perimeterLabel,
  areaResult,
  perimeterResult,
  hasEmpty,
  hasErrors,
  onSaveToHistory,
  justSaved,
}) => {
  const [copied, setCopied] = useState(false);

  const hasAnyResult = Boolean(areaResult || perimeterResult);

  const handleCopy = async () => {
    const lines: string[] = [`GeoKit — ${shapeName}`];
    if (areaResult) {
      lines.push(`Area (${areaResult.formulaDisplay}): ${areaResult.formattedValue} ${areaResult.unitLabel}`);
    }
    if (perimeterResult) {
      lines.push(
        `${perimeterLabel} (${perimeterResult.formulaDisplay}): ${perimeterResult.formattedValue} ${perimeterResult.unitLabel}`
      );
    }
    const text = lines.join('\n');

    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (hasErrors || hasEmpty || !hasAnyResult) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-6 text-center dark:border-slate-700 dark:bg-slate-900/50">
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          {hasErrors
            ? 'Fix the highlighted measurements to calculate'
            : 'Enter all required measurements to see results'}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Results and step-by-step math appear automatically as you type.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Result
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSaveToHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition-all hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            {justSaved ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">Saved</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <span>Save</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-300 dark:text-white" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Result</span>
              </>
            )}
          </button>
        </div>
      </div>

      {areaResult && <ResultBlock title="Area" result={areaResult} accent="area" />}
      {perimeterResult && (
        <ResultBlock title={perimeterLabel} result={perimeterResult} accent="perimeter" />
      )}
    </div>
  );
};
