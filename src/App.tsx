import { useEffect, useMemo, useState } from 'react';
import { History, Moon, Sun } from 'lucide-react';
import {
  COMPOSITE_PRESETS,
  SHAPE_MAP,
  buildInitialEdgeInputs,
  buildInitialPartOverrides,
  computeMetric,
  decomposeCompositeShape,
  detectShapeFromFile,
  getDefaultInputs,
  snapPolygonToOrthogonal,
  validateInputs,
  type CompositePartOverride,
  type FormulaDefinition,
  type HistoryEntry,
  type InputValues,
  type InternalSegment,
  type MetricMode,
  type Point2D,
  type ShapeDetectionResult,
  type ShapeId,
  type Unit,
} from './geometry';
import { CompositeResults, type CompositeInputMode } from './components/CompositeResults';
import { CompositeShapeEditor } from './components/CompositeShapeEditor';
import { DynamicInputs } from './components/DynamicInputs';
import { FormulaCard } from './components/FormulaCard';
import { HistoryDrawer } from './components/HistoryDrawer';
import { ImageShapeInput } from './components/ImageShapeInput';
import { MetricToggle } from './components/MetricToggle';
import { ShapeDiagram } from './components/ShapeDiagram';
import { ShapeSelector } from './components/ShapeSelector';
import { StepByStepResult } from './components/StepByStepResult';

const HISTORY_STORAGE_KEY = 'geokit-history-v1';
const THEME_STORAGE_KEY = 'geokit-theme';
const MAX_HISTORY_ITEMS = 30;

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getInitialDark(): boolean {
  if (typeof document !== 'undefined') {
    return document.documentElement.classList.contains('dark');
  }
  return false;
}

/**
 * Optionally pairs matching area/perimeter formula variants when switching
 * formulas in "Both" mode so the user isn't prompted for redundant fields.
 */
function findPairedFormulaId(
  targetList: FormulaDefinition[],
  selectedFormulaId: string
): string | null {
  const pairs: Record<string, string> = {
    'tri-area-heron': 'tri-perim-3sides',
    'tri-perim-3sides': 'tri-area-heron',
    'tri-area-equilateral': 'tri-perim-equilateral',
    'tri-perim-equilateral': 'tri-area-equilateral',
    'circle-area-r': 'circle-circ-r',
    'circle-circ-r': 'circle-area-r',
    'circle-area-d': 'circle-circ-d',
    'circle-circ-d': 'circle-area-d',
    'square-area-side': 'square-perimeter-side',
    'square-perimeter-side': 'square-area-side',
    'square-area-diagonal': 'square-perimeter-diagonal',
    'square-perimeter-diagonal': 'square-area-diagonal',
    'rhombus-area-diag': 'rhombus-perim-diag',
    'rhombus-perim-diag': 'rhombus-area-diag',
    'rhombus-area-bh': 'rhombus-perim-side',
    'rhombus-perim-side': 'rhombus-area-bh',
    'semi-area-r': 'semi-perim-r',
    'semi-perim-r': 'semi-area-r',
    'semi-area-d': 'semi-perim-d',
    'semi-perim-d': 'semi-area-d',
  };
  const candidate = pairs[selectedFormulaId];
  if (candidate && targetList.some((f) => f.id === candidate)) {
    return candidate;
  }
  return null;
}

function presetToScreenVertices(mathPts: Point2D[]): Point2D[] {
  const xs = mathPts.map((p) => p.x);
  const ys = mathPts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(1e-3, maxX - minX);
  const spanY = Math.max(1e-3, maxY - minY);
  const scale = 0.72 / Math.max(spanX, spanY);
  const offX = (1 - spanX * scale) / 2;
  const offY = (1 - spanY * scale) / 2;
  return mathPts.map((p) => ({
    x: offX + (p.x - minX) * scale,
    y: 1 - (offY + (p.y - minY) * scale),
  }));
}

export function App() {
  const [isDark, setIsDark] = useState<boolean>(getInitialDark);
  const [logoMissing, setLogoMissing] = useState(false);
  const [shapeId, setShapeId] = useState<ShapeId>('triangle');
  const [metricMode, setMetricMode] = useState<MetricMode>('area');
  const [unit, setUnit] = useState<Unit>('cm');
  const [inputsByShape, setInputsByShape] = useState<Record<string, InputValues>>(() => ({
    triangle: getDefaultInputs(SHAPE_MAP.triangle),
  }));
  const [areaFormulaId, setAreaFormulaId] = useState<string>(SHAPE_MAP.triangle.defaultAreaFormulaId);
  const [perimeterFormulaId, setPerimeterFormulaId] = useState<string>(
    SHAPE_MAP.triangle.defaultPerimeterFormulaId
  );
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [inputFocusTrigger, setInputFocusTrigger] = useState(0);
  const [formulaHighlighted, setFormulaHighlighted] = useState(false);

  // Composite / Irregular polygon mode state
  const [isCompositeMode, setIsCompositeMode] = useState(false);
  const [compositeScreenVertices, setCompositeScreenVertices] = useState<Point2D[]>(() =>
    presetToScreenVertices(COMPOSITE_PRESETS[0].vertices)
  );
  const [compositeBgImageUrl, setCompositeBgImageUrl] = useState<string | null>(null);
  const [compositeSourceFile, setCompositeSourceFile] = useState<File | null>(null);
  const [compositeInternalSegs, setCompositeInternalSegs] = useState<InternalSegment[]>([]);
  const [includeInternalLines, setIncludeInternalLines] = useState(false);
  const [compositeLowConfidence, setCompositeLowConfidence] = useState(false);
  const [compositeInputMode, setCompositeInputMode] = useState<CompositeInputMode>('edges');
  const [compositeEdgeInputs, setCompositeEdgeInputs] = useState<string[]>(() =>
    buildInitialEdgeInputs(COMPOSITE_PRESETS[0].vertices)
  );
  const [compositePartOverrides, setCompositePartOverrides] = useState<
    Record<string, CompositePartOverride>
  >(() =>
    buildInitialPartOverrides(decomposeCompositeShape(COMPOSITE_PRESETS[0].vertices))
  );

  const shape = SHAPE_MAP[shapeId];

  // Sync dark mode class, meta theme-color, and preference
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const meta = document.getElementById('meta-theme-color');
    if (meta) {
      meta.setAttribute('content', isDark ? '#0B1021' : '#4B44E0');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Persist history changes
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // ignore storage errors
    }
  }, [history]);

  // Current shape's raw input strings
  const currentInputs = useMemo<InputValues>(() => {
    return inputsByShape[shapeId] ?? getDefaultInputs(shape);
  }, [inputsByShape, shapeId, shape]);

  // Active formula definitions
  const activeAreaFormula = useMemo<FormulaDefinition>(() => {
    return (
      shape.areaFormulas.find((f) => f.id === areaFormulaId) ?? shape.areaFormulas[0]
    );
  }, [shape, areaFormulaId]);

  const activePerimeterFormula = useMemo<FormulaDefinition>(() => {
    return (
      shape.perimeterFormulas.find((f) => f.id === perimeterFormulaId) ??
      shape.perimeterFormulas[0]
    );
  }, [shape, perimeterFormulaId]);

  const activeFormulas = useMemo<FormulaDefinition[]>(() => {
    if (metricMode === 'area') return [activeAreaFormula];
    if (metricMode === 'perimeter') return [activePerimeterFormula];
    return [activeAreaFormula, activePerimeterFormula];
  }, [metricMode, activeAreaFormula, activePerimeterFormula]);

  const activeInputKeys = useMemo<string[]>(() => {
    const seen = new Set<string>();
    const ordered: string[] = [];
    for (const formula of activeFormulas) {
      for (const key of formula.inputKeys) {
        if (!seen.has(key)) {
          seen.add(key);
          ordered.push(key);
        }
      }
    }
    return ordered;
  }, [activeFormulas]);

  const activeFields = useMemo(() => {
    return activeInputKeys.map((key) => shape.inputs[key]).filter(Boolean);
  }, [activeInputKeys, shape]);

  const validation = useMemo(() => {
    return validateInputs(shape.inputs, activeInputKeys, currentInputs, activeFormulas);
  }, [shape.inputs, activeInputKeys, currentInputs, activeFormulas]);

  const areaResult = useMemo(() => {
    if (!validation.isValid || (metricMode !== 'area' && metricMode !== 'both')) {
      return null;
    }
    return computeMetric(activeAreaFormula, validation.numeric, unit);
  }, [validation, metricMode, activeAreaFormula, unit]);

  const perimeterResult = useMemo(() => {
    if (!validation.isValid || (metricMode !== 'perimeter' && metricMode !== 'both')) {
      return null;
    }
    return computeMetric(activePerimeterFormula, validation.numeric, unit);
  }, [validation, metricMode, activePerimeterFormula, unit]);

  const compositePartition = useMemo(() => {
    const mathPts = compositeScreenVertices.map((p) => ({ x: p.x, y: 1 - p.y }));
    return decomposeCompositeShape(mathPts);
  }, [compositeScreenVertices]);

  const applyNewCompositeVertices = (
    nextScreenPts: Point2D[],
    edgeScaleTarget = 12
  ) => {
    setCompositeScreenVertices(nextScreenPts);
    const mathPts = nextScreenPts.map((p) => ({ x: p.x, y: 1 - p.y }));
    const nextPart = decomposeCompositeShape(mathPts);
    setCompositeEdgeInputs(buildInitialEdgeInputs(nextPart.vertices, edgeScaleTarget));
    const scale =
      edgeScaleTarget / Math.max(0.01, ...nextPart.edgeLengths);
    setCompositePartOverrides(buildInitialPartOverrides(nextPart, scale));
    setJustSaved(false);
  };

  // Handlers
  const handleSelectShape = (nextShapeId: ShapeId, presetInputs?: Record<string, string>) => {
    setIsCompositeMode(false);
    const nextShape = SHAPE_MAP[nextShapeId];
    setShapeId(nextShapeId);
    setAreaFormulaId(nextShape.defaultAreaFormulaId);
    setPerimeterFormulaId(nextShape.defaultPerimeterFormulaId);
    setJustSaved(false);

    setInputsByShape((prev) => {
      const existing = prev[nextShapeId] ?? getDefaultInputs(nextShape);
      return {
        ...prev,
        [nextShapeId]: presetInputs ? { ...existing, ...presetInputs } : existing,
      };
    });
  };

  const handleUseDetectedShape = (
    nextShapeId: ShapeId,
    presetInputs?: Record<string, string>
  ) => {
    handleSelectShape(nextShapeId, presetInputs);
    setInputFocusTrigger((prev) => prev + 1);
    setFormulaHighlighted(true);
    window.setTimeout(() => setFormulaHighlighted(false), 1400);
  };

  const handleUseCompositeDetection = (
    detection: ShapeDetectionResult,
    imageUrl: string | null,
    file: File | null
  ) => {
    setIsCompositeMode(true);
    setCompositeBgImageUrl(imageUrl);
    setCompositeSourceFile(file);
    setCompositeInternalSegs(detection.internalSegments);
    setCompositeLowConfidence(detection.needsReview);
    const pts =
      detection.contourVertices.length >= 3
        ? detection.contourVertices
        : presetToScreenVertices(COMPOSITE_PRESETS[0].vertices);
    applyNewCompositeVertices(pts, 12);
  };

  const handleOpenCompositePreset = (presetId = 'l-shape') => {
    const preset = COMPOSITE_PRESETS.find((p) => p.id === presetId) ?? COMPOSITE_PRESETS[0];
    setIsCompositeMode(true);
    setCompositeBgImageUrl(null);
    setCompositeSourceFile(null);
    setCompositeInternalSegs([]);
    setIncludeInternalLines(false);
    setCompositeLowConfidence(false);
    const screenPts = presetToScreenVertices(preset.vertices);
    setCompositeScreenVertices(screenPts);
    const part = decomposeCompositeShape(preset.vertices);
    setCompositeEdgeInputs(buildInitialEdgeInputs(part.vertices));
    setCompositePartOverrides(buildInitialPartOverrides(part));
    setJustSaved(false);
  };

  const handleCompositeVerticesChange = (nextScreenPts: Point2D[]) => {
    setCompositeScreenVertices(nextScreenPts);
    const mathPts = nextScreenPts.map((p) => ({ x: p.x, y: 1 - p.y }));
    const nextPart = decomposeCompositeShape(mathPts);
    setCompositeEdgeInputs((prev) => {
      if (prev.length === nextPart.edgeLengths.length) return prev;
      return buildInitialEdgeInputs(nextPart.vertices, 12);
    });
    const maxEdge = Math.max(0.01, ...nextPart.edgeLengths);
    setCompositePartOverrides(buildInitialPartOverrides(nextPart, 12 / maxEdge));
    setJustSaved(false);
  };

  const handleSnapCompositeOrthogonal = () => {
    const mathPts = compositeScreenVertices.map((p) => ({ x: p.x, y: 1 - p.y }));
    const snappedMath = snapPolygonToOrthogonal(mathPts, true);
    const snappedScreen = presetToScreenVertices(snappedMath);
    applyNewCompositeVertices(snappedScreen, 12);
  };

  const handleToggleCompositeInternalLines = async (checked: boolean) => {
    setIncludeInternalLines(checked);
    if (!compositeSourceFile) return;
    try {
      const re = await detectShapeFromFile(compositeSourceFile, {
        includeInternalLines: checked,
      });
      setCompositeInternalSegs(re.internalSegments);
    } catch {
      setCompositeInternalSegs([]);
    }
  };

  const handleSaveCompositeHistory = (areaText: string, perimeterText: string) => {
    const entry: HistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      shapeId: 'regular-polygon',
      shapeName: compositePartition.classificationLabel,
      metricMode: 'both',
      unit,
      inputs: {},
      areaFormulaId: 'composite-shoelace',
      perimeterFormulaId: 'composite-outer-edges',
      areaSummary: {
        formulaName: 'Shoelace + Partition Sum',
        valueText: areaText,
      },
      perimeterSummary: {
        label: 'Outer Perimeter',
        formulaName: 'Outer Edges Only',
        valueText: perimeterText,
      },
      isComposite: true,
      compositeVertices: compositeScreenVertices,
      compositeEdgeInputs,
    };
    setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ITEMS));
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const handleSelectAreaFormula = (formulaId: string) => {
    setAreaFormulaId(formulaId);
    setJustSaved(false);
    if (metricMode === 'both') {
      const paired = findPairedFormulaId(shape.perimeterFormulas, formulaId);
      if (paired) setPerimeterFormulaId(paired);
    }
  };

  const handleSelectPerimeterFormula = (formulaId: string) => {
    setPerimeterFormulaId(formulaId);
    setJustSaved(false);
    if (metricMode === 'both') {
      const paired = findPairedFormulaId(shape.areaFormulas, formulaId);
      if (paired) setAreaFormulaId(paired);
    }
  };

  const handleChangeInput = (key: string, value: string) => {
    setJustSaved(false);
    setInputsByShape((prev) => {
      const existing = prev[shapeId] ?? getDefaultInputs(shape);
      return {
        ...prev,
        [shapeId]: {
          ...existing,
          [key]: value,
        },
      };
    });
  };

  const handleResetDefaults = () => {
    setJustSaved(false);
    setInputsByShape((prev) => ({
      ...prev,
      [shapeId]: getDefaultInputs(shape),
    }));
  };

  const handleSaveToHistory = () => {
    if (!areaResult && !perimeterResult) return;

    const savedInputs: Record<string, string> = {};
    for (const key of activeInputKeys) {
      savedInputs[key] = currentInputs[key] ?? '';
    }

    const entry: HistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      shapeId,
      shapeName: shape.name,
      metricMode,
      unit,
      inputs: savedInputs,
      areaFormulaId: activeAreaFormula.id,
      perimeterFormulaId: activePerimeterFormula.id,
      areaSummary: areaResult
        ? {
            formulaName: areaResult.formulaName,
            valueText: `${areaResult.formattedValue} ${areaResult.unitLabel}`,
          }
        : undefined,
      perimeterSummary: perimeterResult
        ? {
            label: shape.perimeterLabel,
            formulaName: perimeterResult.formulaName,
            valueText: `${perimeterResult.formattedValue} ${perimeterResult.unitLabel}`,
          }
        : undefined,
    };

    setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ITEMS));
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const handleRestoreHistory = (entry: HistoryEntry) => {
    if (entry.isComposite && entry.compositeVertices && entry.compositeVertices.length >= 3) {
      setIsCompositeMode(true);
      setUnit(entry.unit);
      setCompositeBgImageUrl(null);
      setCompositeSourceFile(null);
      setCompositeInternalSegs([]);
      setCompositeLowConfidence(false);
      setCompositeScreenVertices(entry.compositeVertices);
      const mathPts = entry.compositeVertices.map((p) => ({ x: p.x, y: 1 - p.y }));
      const nextPart = decomposeCompositeShape(mathPts);
      setCompositeEdgeInputs(
        entry.compositeEdgeInputs ?? buildInitialEdgeInputs(nextPart.vertices, 12)
      );
      setCompositePartOverrides(buildInitialPartOverrides(nextPart));
      setJustSaved(false);
      return;
    }

    const target = SHAPE_MAP[entry.shapeId];
    if (!target) return;
    setIsCompositeMode(false);
    setShapeId(entry.shapeId);
    setMetricMode(entry.metricMode);
    setUnit(entry.unit);
    setAreaFormulaId(entry.areaFormulaId);
    setPerimeterFormulaId(entry.perimeterFormulaId);
    setInputsByShape((prev) => ({
      ...prev,
      [entry.shapeId]: {
        ...(prev[entry.shapeId] ?? getDefaultInputs(target)),
        ...entry.inputs,
      },
    }));
    setJustSaved(false);
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearHistory = () => {
    setHistory([]);
  };

  return (
    <div className="min-h-screen bg-[var(--gk-canvas)] text-slate-900 transition-colors duration-200 dark:text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-[var(--gk-border)] bg-white/85 backdrop-blur-md dark:bg-slate-950/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-3">
            {logoMissing ? (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#4B44E0] font-display text-sm font-extrabold text-white shadow-sm">
                G
              </div>
            ) : (
              <img
                src="/geokit-logo.png"
                alt="GeoKit caliper-G logo"
                onError={() => setLogoMissing(true)}
                className="h-9 w-9 shrink-0 rounded-[10px] object-contain ring-1 ring-[#4B44E0]/20 shadow-sm dark:ring-slate-700"
              />
            )}
            <div>
              <span className="block font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white leading-none">
                GeoKit
              </span>
              <span className="hidden text-[11px] font-medium text-slate-500 dark:text-slate-400 sm:block mt-0.5">
                Formula Finder &amp; Calculator
              </span>
            </div>
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--gk-border)] bg-[var(--gk-card)] px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-all hover:border-[#4B44E0]/40 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Open recent calculations history"
            >
              <History className="h-4 w-4 text-[#119188] dark:text-[#2BB5AA]" />
              <span className="hidden sm:inline">History</span>
              {history.length > 0 && (
                <span className="gk-num rounded-full bg-[#4B44E0]/12 px-1.5 py-0.5 text-[10px] font-bold text-[#4B44E0] dark:bg-[#6E68F5]/20 dark:text-[#9E99FF]">
                  {history.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--gk-border)] bg-[var(--gk-card)] text-slate-600 shadow-xs transition-all hover:border-[#4B44E0]/40 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Compact Shape Title Bar */}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4B44E0] dark:text-[#6E68F5]">
              {isCompositeMode ? 'Composite / Irregular Shape' : 'Selected Shape'}
            </p>
            <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {isCompositeMode ? compositePartition.classificationLabel : shape.name}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {isCompositeMode
                ? 'Exact Shoelace area, automatic sub-shape partitioning, and outer-only perimeter.'
                : shape.tagline}
            </p>
          </div>
        </div>

        {/* Two-Column Desktop Layout */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* LEFT COLUMN: Controls & Inputs */}
          <section className="space-y-5 lg:col-span-5">
            <div className="gk-card p-5 shadow-sm">
              <ShapeSelector
                selectedShapeId={shapeId}
                onSelectShape={handleSelectShape}
                onOpenComposite={() => handleOpenCompositePreset('l-shape')}
                isCompositeActive={isCompositeMode}
                imageInputSlot={
                  <ImageShapeInput
                    onUseShape={handleUseDetectedShape}
                    onUseComposite={handleUseCompositeDetection}
                  />
                }
              />
            </div>

            {!isCompositeMode && (
              <div className="gk-card space-y-5 p-5 shadow-sm">
                <MetricToggle
                  value={metricMode}
                  onChange={(mode) => {
                    setMetricMode(mode);
                    setJustSaved(false);
                  }}
                  perimeterLabel={shape.perimeterLabel}
                />

                <div className="gk-dashed-divider pt-5">
                  <DynamicInputs
                    fields={activeFields}
                    values={currentInputs}
                    unit={unit}
                    errors={validation.errors}
                    onChangeValue={handleChangeInput}
                    onChangeUnit={(u) => {
                      setUnit(u);
                      setJustSaved(false);
                    }}
                    onResetDefaults={handleResetDefaults}
                    focusTrigger={inputFocusTrigger}
                  />
                </div>
              </div>
            )}

            {isCompositeMode && (
              <div className="rounded-2xl border border-[#119188]/30 bg-[#119188]/8 p-4 text-xs leading-relaxed text-slate-800 dark:border-[#2BB5AA]/30 dark:bg-[#2BB5AA]/12 dark:text-slate-100">
                <p className="font-bold text-[#0D7A72] dark:text-[#3EC9BE]">
                  Composite Mode Active
                </p>
                <p className="mt-1 text-slate-700 dark:text-slate-300">
                  Adjust the traced outer corners on the right panel. GeoKit splits the shape into non-overlapping parts, verifies total Area against the Shoelace formula, and excludes dashed internal cut lines from Perimeter.
                </p>
              </div>
            )}
          </section>

          {/* RIGHT COLUMN: Live Diagram, Suggested Formula, Result & Breakdown */}
          <section className="space-y-5 lg:col-span-7">
            {isCompositeMode ? (
              <>
                <CompositeShapeEditor
                  screenVertices={compositeScreenVertices}
                  partition={compositePartition}
                  backgroundImageUrl={compositeBgImageUrl}
                  internalSegments={compositeInternalSegs}
                  includeInternalLines={includeInternalLines}
                  onToggleInternalLines={(c) => void handleToggleCompositeInternalLines(c)}
                  onChangeVertices={handleCompositeVerticesChange}
                  onSnapOrthogonal={handleSnapCompositeOrthogonal}
                  onSelectPreset={handleOpenCompositePreset}
                  onExitComposite={() => setIsCompositeMode(false)}
                  isLowConfidence={compositeLowConfidence}
                />
                <CompositeResults
                  partition={compositePartition}
                  unit={unit}
                  onChangeUnit={(u) => {
                    setUnit(u);
                    setJustSaved(false);
                  }}
                  inputMode={compositeInputMode}
                  onChangeInputMode={setCompositeInputMode}
                  edgeInputs={compositeEdgeInputs}
                  onChangeEdgeInput={(idx, val) => {
                    setJustSaved(false);
                    setCompositeEdgeInputs((prev) => {
                      const next = prev.slice();
                      next[idx] = val;
                      return next;
                    });
                  }}
                  partOverrides={compositePartOverrides}
                  onChangePartOverride={(partId, field, value) => {
                    setJustSaved(false);
                    setCompositePartOverrides((prev) => ({
                      ...prev,
                      [partId]: {
                        primary: prev[partId]?.primary ?? '',
                        secondary: prev[partId]?.secondary ?? '',
                        [field]: value,
                      },
                    }));
                  }}
                  onSaveToHistory={handleSaveCompositeHistory}
                  justSaved={justSaved}
                />
              </>
            ) : (
              <>
                <ShapeDiagram
                  shapeId={shapeId}
                  metricMode={metricMode}
                  values={currentInputs}
                  unit={unit}
                  areaFormulaId={activeAreaFormula.id}
                  perimeterFormulaId={activePerimeterFormula.id}
                  hasError={validation.errors.length > 0}
                />

                {/* Formula Card(s) */}
                {metricMode === 'area' && (
                  <FormulaCard
                    formula={activeAreaFormula}
                    alternatives={shape.areaFormulas}
                    onSelectFormula={handleSelectAreaFormula}
                    accent="area"
                    highlighted={formulaHighlighted}
                  />
                )}

                {metricMode === 'perimeter' && (
                  <FormulaCard
                    formula={activePerimeterFormula}
                    alternatives={shape.perimeterFormulas}
                    onSelectFormula={handleSelectPerimeterFormula}
                    perimeterLabel={shape.perimeterLabel}
                    accent="perimeter"
                    highlighted={formulaHighlighted}
                  />
                )}

                {metricMode === 'both' && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormulaCard
                      formula={activeAreaFormula}
                      alternatives={shape.areaFormulas}
                      onSelectFormula={handleSelectAreaFormula}
                      accent="area"
                      highlighted={formulaHighlighted}
                    />
                    <FormulaCard
                      formula={activePerimeterFormula}
                      alternatives={shape.perimeterFormulas}
                      onSelectFormula={handleSelectPerimeterFormula}
                      perimeterLabel={shape.perimeterLabel}
                      accent="perimeter"
                      highlighted={formulaHighlighted}
                    />
                  </div>
                )}

                {/* Instant Result & Step-by-Step Breakdown */}
                <StepByStepResult
                  shapeName={shape.name}
                  perimeterLabel={shape.perimeterLabel}
                  areaResult={areaResult}
                  perimeterResult={perimeterResult}
                  hasEmpty={validation.hasEmpty}
                  hasErrors={validation.errors.length > 0}
                  onSaveToHistory={handleSaveToHistory}
                  justSaved={justSaved}
                />
              </>
            )}
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-8 border-t border-[var(--gk-border)] py-6 text-center text-xs text-slate-400 dark:text-slate-500">
        GeoKit · Pure client-side geometry calculator · Instant formulas, diagrams &amp; step-by-step math
      </footer>

      {/* History Drawer */}
      <HistoryDrawer
        isOpen={isHistoryOpen}
        entries={history}
        onClose={() => setIsHistoryOpen(false)}
        onRestore={handleRestoreHistory}
        onDelete={handleDeleteHistory}
        onClearAll={handleClearHistory}
      />
    </div>
  );
}

export default App;