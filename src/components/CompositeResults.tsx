import React, { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Layers,
} from 'lucide-react';
import {
  UNITS,
  computeCompositeFromEdges,
  computeCompositeFromParts,
  formatNumber,
  getAreaUnit,
  getPerimeterUnit,
  type CompositePartOverride,
  type CompositePartitionResult,
  type Unit,
} from '../geometry';

export type CompositeInputMode = 'edges' | 'parts';

interface CompositeResultsProps {
  partition: CompositePartitionResult;
  unit: Unit;
  onChangeUnit: (unit: Unit) => void;
  inputMode: CompositeInputMode;
  onChangeInputMode: (mode: CompositeInputMode) => void;
  edgeInputs: string[];
  onChangeEdgeInput: (index: number, value: string) => void;
  partOverrides: Record<string, CompositePartOverride>;
  onChangePartOverride: (partId: string, field: 'primary' | 'secondary', value: string) => void;
  onSaveToHistory: (areaText: string, perimeterText: string) => void;
  justSaved: boolean;
}

export const CompositeResults: React.FC<CompositeResultsProps> = ({
  partition,
  unit,
  onChangeUnit,
  inputMode,
  onChangeInputMode,
  edgeInputs,
  onChangeEdgeInput,
  partOverrides,
  onChangePartOverride,
  onSaveToHistory,
  justSaved,
}) => {
  const [stepsExpanded, setStepsExpanded] = useState(true);
  const [copied, setCopied] = useState(false);

  const edgeMetrics = computeCompositeFromEdges(partition, edgeInputs, unit);
  const partMetrics = computeCompositeFromParts(partition, partOverrides, unit);

  const areaUnit = getAreaUnit(unit);
  const perimUnit = getPerimeterUnit(unit);

  const displayedArea =
    inputMode === 'edges'
      ? edgeMetrics.totalAreaShoelace
      : partMetrics.totalAreaPartsSum;
  const displayedPartsSum =
    inputMode === 'edges'
      ? edgeMetrics.totalAreaPartsSum
      : partMetrics.totalAreaPartsSum;
  const displayedPerimeter =
    inputMode === 'edges'
      ? edgeMetrics.totalPerimeter
      : partMetrics.totalPerimeterEstimate;

  const warnings =
    inputMode === 'edges'
      ? [...edgeMetrics.closureWarnings, ...edgeMetrics.edgeConsistencyWarnings]
      : partMetrics.consistencyWarnings;

  const methodBadge =
    partition.method === 'orthogonal-rectangles'
      ? 'Orthogonal Rectangle Split'
      : partition.method === 'rect-and-triangle'
      ? 'Rectangle + Triangle Split'
      : 'Ear-Clipping Triangulation';

  const handleCopy = async () => {
    const lines = [
      `GeoKit — ${partition.classificationLabel}`,
      `Partition Method: ${methodBadge} (${partition.parts.length} parts)`,
      `Total Area: ${formatNumber(displayedArea)} ${areaUnit}`,
      `Outer Perimeter (${partition.internalCuts.length} internal cut lines excluded): ${formatNumber(displayedPerimeter)} ${perimUnit}`,
    ];
    if (inputMode === 'edges') {
      lines.push('', ...edgeMetrics.areaFormulaSteps, ...edgeMetrics.perimeterFormulaSteps);
    } else {
      lines.push(
        '',
        ...partMetrics.parts.map((p) => `${p.label} (${p.name}): ${p.expressionText}`)
      );
    }
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = () => {
    if (!Number.isFinite(displayedArea)) return;
    onSaveToHistory(
      `${formatNumber(displayedArea)} ${areaUnit}`,
      `${formatNumber(displayedPerimeter)} ${perimUnit}`
    );
  };

  const areaExactMatch =
    Number.isFinite(edgeMetrics.totalAreaShoelace) &&
    Number.isFinite(edgeMetrics.totalAreaPartsSum) &&
    Math.abs(edgeMetrics.totalAreaShoelace - edgeMetrics.totalAreaPartsSum) <=
      Math.max(0.01, edgeMetrics.totalAreaShoelace * 0.005);

  return (
    <div className="space-y-4">
      {/* Measurement Mode + Unit Picker */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onChangeInputMode('edges')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                inputMode === 'edges'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Edge-by-Edge (s₁, s₂…)
            </button>
            <button
              type="button"
              onClick={() => onChangeInputMode('parts')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                inputMode === 'parts'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Part-by-Part
            </button>
          </div>

          <select
            value={unit}
            onChange={(e) => onChangeUnit(e.target.value as Unit)}
            aria-label="Composite measurement unit"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            {UNITS.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label} ({u.name})
              </option>
            ))}
          </select>
        </div>

        {/* Inputs Grid */}
        {inputMode === 'edges' ? (
          <div className="mt-4">
            <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
              Enter the real-world length of each <strong>outer edge</strong> ({partition.edgeLengths.length} segments). Internal dashed cut lines are excluded from perimeter.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
              {partition.edgeLengths.map((_, i) => (
                <label key={i} className="space-y-1">
                  <span className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                    Edge s{i + 1}
                  </span>
                  <div className="relative">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0.01"
                      value={edgeInputs[i] ?? ''}
                      onChange={(e) => onChangeEdgeInput(i, e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-2.5 pr-8 font-mono text-xs font-medium text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center font-mono text-[10px] text-slate-400">
                      {unit}
                    </span>
                  </div>
                </label>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Enter dimensions for each decomposed sub-shape. Total Area sums every part without double-counting.
            </p>
            {partition.parts.map((part) => {
              const ov = partOverrides[part.id] ?? { primary: '', secondary: '' };
              const pLabel = part.kind === 'square' ? 'Side (s)' : part.kind === 'rectangle' ? 'Width (w)' : 'Base (b)';
              const sLabel = part.kind === 'rectangle' ? 'Height (h)' : 'Height (h)';
              return (
                <div
                  key={part.id}
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-slate-700/80 dark:bg-slate-800/50"
                >
                  <div className="flex min-w-28 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: part.color }}
                    />
                    <div>
                      <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">
                        {part.label}
                      </span>
                      <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                        {part.name}
                      </span>
                    </div>
                  </div>

                  <div className="grid flex-1 grid-cols-2 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        {pLabel}
                      </span>
                      <div className="relative">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min="0.01"
                          value={ov.primary}
                          onChange={(e) => onChangePartOverride(part.id, 'primary', e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-2.5 pr-8 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center font-mono text-[10px] text-slate-400">
                          {unit}
                        </span>
                      </div>
                    </label>

                    {part.kind !== 'square' && (
                      <label className="space-y-0.5">
                        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          {sLabel}
                        </span>
                        <div className="relative">
                          <input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            min="0.01"
                            value={ov.secondary}
                            onChange={(e) => onChangePartOverride(part.id, 'secondary', e.target.value)}
                            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-2.5 pr-8 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center font-mono text-[10px] text-slate-400">
                            {unit}
                          </span>
                        </div>
                      </label>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Consistency / Closure warnings */}
        {warnings.length > 0 && (
          <div className="mt-3 space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
            {warnings.slice(0, 3).map((w, i) => (
              <p key={i} className="flex items-start gap-1.5">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>{w}</span>
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2">
          <Layers className="h-3.5 w-3.5 text-indigo-500" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Composite Results · {methodBadge}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            {justSaved ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">Saved</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="h-3.5 w-3.5 text-slate-500" />
                <span>Save</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 dark:bg-indigo-500 dark:hover:bg-indigo-400 cursor-pointer"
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

      {/* Exact Area & Outer Perimeter Readouts */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#4B44E0]/25 bg-gradient-to-br from-[#EEF0FF]/85 via-white to-white p-4 shadow-sm dark:border-[#6E68F5]/30 dark:from-[#1B1F42]/70 dark:via-[#111827] dark:to-[#111827]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#4B44E0] dark:text-[#A8A4FF]">
              Total Area
            </span>
            {areaExactMatch && inputMode === 'edges' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F7F5] px-2 py-0.5 text-[10px] font-bold text-[#0E7A72] dark:bg-[#119188]/20 dark:text-[#5DD4C9]">
                <CheckCircle2 className="h-3 w-3" />
                Verified
              </span>
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-3xl font-extrabold tracking-tight tabular-nums text-[#232070] dark:text-[#F0EFFF]">
              {Number.isFinite(displayedArea) ? formatNumber(displayedArea) : '—'}
            </span>
            <span className="font-mono text-base font-semibold text-[#4B44E0] dark:text-[#8E89FF]">
              {areaUnit}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            Shoelace: <span className="font-mono font-semibold">{formatNumber(inputMode === 'edges' ? edgeMetrics.totalAreaShoelace : partMetrics.expectedScaledShoelaceArea)}</span> · Parts sum: <span className="font-mono font-semibold">{Number.isFinite(displayedPartsSum) ? formatNumber(displayedPartsSum) : '—'}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#119188]/25 bg-gradient-to-br from-[#E8F7F5]/85 via-white to-white p-4 shadow-sm dark:border-[#2BB5AA]/30 dark:from-[#0D2B2A]/70 dark:via-[#111827] dark:to-[#111827]">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#119188] dark:text-[#5DD4C9]">
            Outer Perimeter
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-3xl font-extrabold tracking-tight tabular-nums text-[#094742] dark:text-[#E6FAF8]">
              {Number.isFinite(displayedPerimeter) ? formatNumber(displayedPerimeter) : '—'}
            </span>
            <span className="font-mono text-base font-semibold text-[#119188] dark:text-[#2BB5AA]">
              {perimUnit}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {inputMode === 'edges' ? 'Exact outer-edge sum' : 'Estimated from traced scale'} ·{' '}
            <strong>{partition.internalCuts.length}</strong> internal cut line
            {partition.internalCuts.length === 1 ? '' : 's'} excluded
          </p>
        </div>
      </div>

      {/* Color-Coded Parts Breakdown List + Step-by-Step Verification */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111827]">
        <button
          type="button"
          onClick={() => setStepsExpanded((prev) => !prev)}
          className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white cursor-pointer"
        >
          <span>Parts Breakdown &amp; Step-by-Step Math ({partition.parts.length} parts)</span>
          {stepsExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {stepsExpanded && (
          <div className="mt-3 space-y-3">
            {/* Sub-shape list with signature dashed divider cues matching the logo's segmented "G" */}
            <ul className="divide-y divide-dashed divide-[#4B44E0]/25 rounded-xl border border-dashed border-[#4B44E0]/25 bg-[#F6F8FC]/70 dark:divide-[#6E68F5]/30 dark:border-[#6E68F5]/30 dark:bg-slate-800/40">
              {(inputMode === 'edges' ? edgeMetrics.scaledParts : partMetrics.parts).map((part) => (
                <li
                  key={part.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: part.color }}
                    />
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {part.label}: {part.name}
                    </span>
                    <code className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600 ring-1 ring-slate-200/70 dark:bg-[#111827] dark:text-slate-300 dark:ring-slate-700">
                      {part.formulaText}
                    </code>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                    {part.expressionText}
                  </span>
                </li>
              ))}
            </ul>

            {/* Outer perimeter & Shoelace verification summary */}
            <div className="gk-dashed-divider space-y-1.5 pt-3 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
              {inputMode === 'edges' ? (
                <>
                  <p>
                    <strong className="font-sans text-[#4B44E0] dark:text-[#A8A4FF]">Total Area:</strong>{' '}
                    {edgeMetrics.areaFormulaSteps[edgeMetrics.areaFormulaSteps.length - 2]}
                  </p>
                  <p>
                    <strong className="font-sans text-[#4B44E0] dark:text-[#A8A4FF]">Verify:</strong>{' '}
                    {edgeMetrics.areaFormulaSteps[edgeMetrics.areaFormulaSteps.length - 1]}
                  </p>
                  <p>
                    <strong className="font-sans text-[#119188] dark:text-[#5DD4C9]">Perimeter:</strong>{' '}
                    {edgeMetrics.perimeterFormulaSteps[1]}
                  </p>
                </>
              ) : (
                <p>
                  <strong className="font-sans text-[#4B44E0] dark:text-[#A8A4FF]">Total Area:</strong>{' '}
                  {partMetrics.parts
                    .map((p) => (Number.isFinite(p.computedArea) ? formatNumber(p.computedArea) : '?'))
                    .join(' + ')}{' '}
                  = {Number.isFinite(partMetrics.totalAreaPartsSum) ? `${formatNumber(partMetrics.totalAreaPartsSum)} ${areaUnit}` : '—'}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
