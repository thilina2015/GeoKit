import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  Loader2,
  RefreshCw,
  Scan,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  SHAPES,
  ShapeDetectionError,
  detectShapeFromFile,
  type ShapeDetectionResult,
  type ShapeId,
} from '../geometry';
import { ShapeIcon } from './ShapeIcons';

interface ImageShapeInputProps {
  onUseShape: (shapeId: ShapeId, presetInputs?: Record<string, string>) => void;
  onUseComposite: (result: ShapeDetectionResult, imageUrl: string | null, file: File | null) => void;
}

const MIN_ANALYZE_DURATION_MS = 420;

export const ImageShapeInput: React.FC<ImageShapeInputProps> = ({
  onUseShape,
  onUseComposite,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [includeInternalLines, setIncludeInternalLines] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<ShapeDetectionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const [isOverrideOpen, setIsOverrideOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const latestRunIdRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);

  // Clean up object URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const clearPreviewUrl = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
  };

  const resetAll = () => {
    latestRunIdRef.current++;
    clearPreviewUrl();
    setFileName('');
    setLastFile(null);
    setIncludeInternalLines(false);
    setIsAnalyzing(false);
    setResult(null);
    setError(null);
    setApplied(false);
    setIsOverrideOpen(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const runDetection = async (file: File, includeInternal: boolean, existingUrl: string) => {
    const runId = ++latestRunIdRef.current;
    setError(null);
    setResult(null);
    setApplied(false);
    setIsOverrideOpen(false);
    setIsAnalyzing(true);

    const startTime = Date.now();
    try {
      const detected = await detectShapeFromFile(file, {
        includeInternalLines: includeInternal,
      });
      const elapsed = Date.now() - startTime;
      if (elapsed < MIN_ANALYZE_DURATION_MS) {
        await new Promise((r) => window.setTimeout(r, MIN_ANALYZE_DURATION_MS - elapsed));
      }
      if (latestRunIdRef.current !== runId) return;
      setResult(detected);
      // Automatically offer composite editor immediately when low-confidence
      if (detected.needsReview) {
        onUseComposite(detected, existingUrl, file);
      }
    } catch (err) {
      const elapsed = Date.now() - startTime;
      if (elapsed < 220) {
        await new Promise((r) => window.setTimeout(r, 220 - elapsed));
      }
      if (latestRunIdRef.current !== runId) return;
      if (err instanceof ShapeDetectionError) {
        setError(err.message);
      } else {
        setError('Could not analyze this image. Try a clearer photo or pick a shape below.');
      }
    } finally {
      if (latestRunIdRef.current === runId) {
        setIsAnalyzing(false);
      }
    }
  };

  const handleFile = async (file: File) => {
    setError(null);
    setResult(null);
    setApplied(false);
    setIsOverrideOpen(false);

    const mime = (file.type || '').toLowerCase();
    const validType =
      ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime) ||
      /\.(jpe?g|png|webp)$/i.test(file.name || '');
    if (!validType) {
      clearPreviewUrl();
      setFileName(file.name);
      setLastFile(null);
      setIsAnalyzing(false);
      setError('Unsupported file type. Please upload a JPG, PNG, or WEBP image.');
      return;
    }

    clearPreviewUrl();
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setPreviewUrl(url);
    setFileName(file.name || 'Captured shape');
    setLastFile(file);
    await runDetection(file, includeInternalLines, url);
  };

  const handleToggleInternal = async (checked: boolean) => {
    setIncludeInternalLines(checked);
    if (lastFile && previewUrl) {
      await runDetection(lastFile, checked, previewUrl);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleUseDetected = () => {
    if (!result) return;
    if (result.isComposite || result.needsReview) {
      onUseComposite(result, previewUrl, lastFile);
    } else {
      onUseShape(result.shapeId, result.presetInputs);
    }
    setApplied(true);
    setIsOverrideOpen(false);
  };

  const handleManualOverride = (shapeId: ShapeId, presetInputs?: Record<string, string>) => {
    onUseShape(shapeId, presetInputs);
    setApplied(true);
    setIsOverrideOpen(false);
    if (result) {
      const targetShape = SHAPES.find((s) => s.id === shapeId);
      setResult({
        ...result,
        shapeId,
        shapeName: presetInputs?.n
          ? `Regular ${presetInputs.n}-gon`
          : targetShape?.name ?? result.shapeName,
        presetInputs,
        confidence: 100,
        reason: 'Manually selected',
      });
    }
  };

  const confidenceBadgeClasses = (confidence: number) => {
    if (confidence >= 85) {
      return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300';
    }
    if (confidence >= 70) {
      return 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300';
    }
    return 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300';
  };

  return (
    <div className="space-y-2.5">
      {/* Hidden native inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleInputChange}
        className="sr-only"
        aria-label="Upload shape image file"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleInputChange}
        className="sr-only"
        aria-label="Capture shape photo with camera"
      />

      {/* Upload / Dropzone state with signature caliper scan frame */}
      {!previewUrl ? (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={`relative rounded-xl border border-dashed p-3 transition-all duration-150 ${
            isDragging
              ? 'border-[#4B44E0] bg-[#EEF0FF]/80 ring-3 ring-[#4B44E0]/15 dark:border-[#6E68F5] dark:bg-[#1B1F42]/60'
              : 'border-[#119188]/40 bg-[#F6F8FC]/80 hover:border-[#4B44E0]/55 hover:bg-[#EEF0FF]/35 dark:border-[#2BB5AA]/35 dark:bg-slate-800/40 dark:hover:border-[#6E68F5]/55 dark:hover:bg-slate-800/70'
          }`}
        >
          {/* Corner caliper scan marks */}
          <span aria-hidden="true" className="pointer-events-none absolute left-1.5 top-1.5 h-2.5 w-2.5 rounded-tl-sm border-l-2 border-t-2 border-[#119188]/65 dark:border-[#2BB5AA]/60" />
          <span aria-hidden="true" className="pointer-events-none absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-tr-sm border-r-2 border-t-2 border-[#119188]/65 dark:border-[#2BB5AA]/60" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-1.5 left-1.5 h-2.5 w-2.5 rounded-bl-sm border-b-2 border-l-2 border-[#4B44E0]/55 dark:border-[#817CF8]/60" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-1.5 right-1.5 h-2.5 w-2.5 rounded-br-sm border-b-2 border-r-2 border-[#4B44E0]/55 dark:border-[#817CF8]/60" />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                  isDragging
                    ? 'bg-[#4B44E0] text-white'
                    : 'bg-white text-[#4B44E0] shadow-xs ring-1 ring-slate-200/80 dark:bg-[#111827] dark:text-[#8E89FF] dark:ring-slate-700'
                }`}
              >
                {isDragging ? <Scan className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {isDragging ? 'Drop image to scan shape' : 'Scan or upload a shape image'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Drag &amp; drop JPG, PNG, or WEBP
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs ring-1 ring-slate-200 transition-colors hover:bg-[#EEF0FF] hover:text-[#4B44E0] hover:ring-[#4B44E0]/30 dark:bg-[#111827] dark:text-slate-200 dark:ring-slate-700 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Shape Image</span>
              </button>

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                title="Take a photo with your camera"
                aria-label="Scan shape with camera"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[#119188] shadow-xs ring-1 ring-slate-200 transition-colors hover:bg-[#E8F7F5] dark:bg-[#111827] dark:text-[#2BB5AA] dark:ring-slate-700 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Preview + Analyzing / Detected Result Card */
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={`overflow-hidden rounded-xl border bg-white transition-all dark:bg-slate-900 ${
            isDragging
              ? 'border-indigo-500 ring-3 ring-indigo-500/15 dark:border-indigo-400'
              : 'border-slate-200/90 dark:border-slate-700/80'
          }`}
        >
          {/* Top preview thumbnail row with live SVG trace overlay */}
          <div className="flex items-center gap-3 p-2.5">
            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
              <img
                src={previewUrl}
                alt="Uploaded shape preview"
                className="h-full w-full object-fill"
              />
              {!isAnalyzing && result && result.contourVertices.length >= 3 && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-hidden="true"
                >
                  <polygon
                    points={result.contourVertices
                      .map((p) => `${(p.x * 100).toFixed(1)},${(p.y * 100).toFixed(1)}`)
                      .join(' ')}
                    fill={result.isComposite ? '#F59E0B' : '#0D9488'}
                    fillOpacity={0.22}
                    stroke={result.isComposite ? '#D97706' : '#0D9488'}
                    strokeWidth={3}
                    strokeLinejoin="round"
                  />
                  {result.contourVertices.map((p, i) => (
                    <circle
                      key={i}
                      cx={p.x * 100}
                      cy={p.y * 100}
                      r={3.2}
                      fill="#4F46E5"
                      stroke="#FFFFFF"
                      strokeWidth={1.2}
                    />
                  ))}
                </svg>
              )}
              {isAnalyzing && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-900/35 backdrop-blur-[1px]">
                  <Loader2 className="h-5 w-5 animate-spin text-white" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                {fileName}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {isAnalyzing ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-indigo-600 dark:text-indigo-400">
                    <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500" />
                    Tracing contour...
                  </span>
                ) : result ? (
                  <span>
                    {result.diagnostics.vertexCount} traced corners
                    {result.diagnostics.usedAdaptiveThreshold ? ' · shadow-adjusted' : ''}
                  </span>
                ) : (
                  <span className="text-rose-600 dark:text-rose-400">
                    Needs a clearer image
                  </span>
                )}
              </p>
              {!isAnalyzing && lastFile && (
                <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={includeInternalLines}
                    onChange={(e) => void handleToggleInternal(e.target.checked)}
                    className="h-3 w-3 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Include internal cut lines</span>
                </label>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Replace image"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span className="hidden sm:inline">Replace</span>
              </button>
              <button
                type="button"
                onClick={resetAll}
                title="Remove image"
                aria-label="Remove uploaded image"
                className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Detected Shape Card */}
          {!isAnalyzing && result && (
            <div
              className={`animate-fade-slide-up border-t border-slate-100 p-3 dark:border-slate-800 ${
                result.needsReview
                  ? 'bg-amber-50/70 dark:bg-amber-950/25'
                  : result.isComposite
                  ? 'bg-amber-50/40 dark:bg-amber-950/20'
                  : 'bg-indigo-50/45 dark:bg-indigo-950/25'
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-xs ring-1 ring-indigo-100 dark:bg-slate-900 dark:text-indigo-300 dark:ring-indigo-500/30">
                    {result.isComposite ? (
                      <svg viewBox="0 0 24 24" className="h-6 w-6 text-amber-600 dark:text-amber-400" aria-hidden="true">
                        <path
                          d="M4,4 H11 V12 H20 V20 H4 Z"
                          fill="currentColor"
                          fillOpacity="0.2"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : (
                      <ShapeIcon shapeId={result.shapeId} className="h-6 w-6" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {result.needsReview ? 'Low confidence: ' : 'Detected: '}
                        {result.isComposite ? result.compositeLabel ?? result.shapeName : result.shapeName}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${confidenceBadgeClasses(
                          result.confidence
                        )}`}
                      >
                        {result.confidence}% match
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      {result.reason}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleUseDetected}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold shadow-xs transition-all cursor-pointer ${
                    applied
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500'
                      : result.isComposite || result.needsReview
                      ? 'bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400'
                      : 'bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400'
                  }`}
                >
                  {applied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>{result.isComposite ? 'Trace Open' : 'Shape Applied'}</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {result.isComposite || result.needsReview
                          ? 'Open Trace & Measure'
                          : 'Use This Shape'}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>

                {!result.isComposite && !result.needsReview && (
                  <button
                    type="button"
                    onClick={() => onUseComposite(result, previewUrl, lastFile)}
                    title="Edit traced vertices or split into composite parts"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <span>Edit trace</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsOverrideOpen((prev) => !prev)}
                  aria-expanded={isOverrideOpen}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <span>Not right? Pick another</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      isOverrideOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {/* Quick manual override dropdown */}
              {isOverrideOpen && (
                <div className="mt-2.5 rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                  {result.alternatives.length > 0 && (
                    <div className="mb-2">
                      <span className="mb-1 block px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Closest matches
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {result.alternatives.map((alt) => (
                          <button
                            key={`${alt.shapeId}-${alt.presetInputs?.n ?? ''}`}
                            type="button"
                            onClick={() => handleManualOverride(alt.shapeId, alt.presetInputs)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/60 px-2 py-1 text-[11px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200 cursor-pointer"
                          >
                            <ShapeIcon shapeId={alt.shapeId} className="h-3.5 w-3.5" />
                            <span>{alt.shapeName}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <span className="mb-1 block px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    All shapes
                  </span>
                  <div className="grid max-h-36 grid-cols-2 gap-1 overflow-y-auto pr-0.5">
                    {SHAPES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleManualOverride(s.id)}
                        className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <ShapeIcon shapeId={s.id} className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{s.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Friendly inline error banner */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400" />
          <div className="flex-1">
            <p>{error}</p>
            <p className="mt-0.5 text-[11px] font-normal text-rose-600/90 dark:text-rose-300/80">
              Tip: Place a single clear shape against a plain background, or pick it manually below.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
