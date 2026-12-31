import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Grid3x3,
  Layers,
  Plus,
  ScanLine,
  Trash2,
} from 'lucide-react';
import {
  COMPOSITE_PRESETS,
  type CompositePartitionResult,
  type InternalSegment,
  type Point2D,
} from '../geometry';

interface CompositeShapeEditorProps {
  /** Vertices in normalized screen coordinates [0..1] (origin top-left, Y-down). */
  screenVertices: Point2D[];
  partition: CompositePartitionResult;
  backgroundImageUrl?: string | null;
  internalSegments: InternalSegment[];
  includeInternalLines: boolean;
  onToggleInternalLines: (next: boolean) => void;
  onChangeVertices: (nextScreenVertices: Point2D[]) => void;
  onSnapOrthogonal: () => void;
  onSelectPreset: (presetId: string) => void;
  onExitComposite: () => void;
  isLowConfidence?: boolean;
}

const VIEW_W = 500;
const VIEW_H = 340;

/**
 * Maps a point from normalized [0..1] screen coords to SVG viewBox coords.
 */
function toSvg(pt: Point2D): Point2D {
  return { x: pt.x * VIEW_W, y: pt.y * VIEW_H };
}

/**
 * Maps a math-Y-up partition vertex (normalized in [0..1]) back into SVG screen coords.
 */
function mathToSvg(pt: Point2D): Point2D {
  return { x: pt.x * VIEW_W, y: (1 - pt.y) * VIEW_H };
}

export const CompositeShapeEditor: React.FC<CompositeShapeEditorProps> = ({
  screenVertices,
  partition,
  backgroundImageUrl,
  internalSegments,
  includeInternalLines,
  onToggleInternalLines,
  onChangeVertices,
  onSnapOrthogonal,
  onSelectPreset,
  onExitComposite,
  isLowConfidence = false,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [showPartitions, setShowPartitions] = useState(true);
  const [showEdgeLabels, setShowEdgeLabels] = useState(true);

  const clientToNormalized = (clientX: number, clientY: number): Point2D | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = (clientX - rect.left) / rect.width;
    const y = (clientY - rect.top) / rect.height;
    return {
      x: Math.max(0.03, Math.min(0.97, x)),
      y: Math.max(0.04, Math.min(0.96, y)),
    };
  };

  const handlePointerDownVertex = (idx: number, e: React.PointerEvent<SVGGElement>) => {
    e.stopPropagation();
    if (e.shiftKey && screenVertices.length > 3) {
      handleRemoveVertex(idx);
      return;
    }
    setSelectedIdx(idx);
    setDraggingIdx(idx);
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx === null) return;
    const pt = clientToNormalized(e.clientX, e.clientY);
    if (!pt) return;
    const next = screenVertices.map((v, i) => (i === draggingIdx ? pt : v));
    onChangeVertices(next);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx !== null) {
      setDraggingIdx(null);
      try {
        svgRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
  };

  const handleAddVertex = (edgeIndex: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const a = screenVertices[edgeIndex];
    const b = screenVertices[(edgeIndex + 1) % screenVertices.length];
    const mid: Point2D = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const next = screenVertices.slice();
    next.splice(edgeIndex + 1, 0, mid);
    onChangeVertices(next);
    setSelectedIdx(edgeIndex + 1);
  };

  const handleRemoveVertex = (idx: number) => {
    if (screenVertices.length <= 3) return;
    const next = screenVertices.filter((_, i) => i !== idx);
    onChangeVertices(next);
    setSelectedIdx(null);
  };

  const outerPointsStr = screenVertices
    .map((v) => {
      const s = toSvg(v);
      return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExitComposite}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Standard</span>
          </button>
          <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
            {partition.classificationLabel}
          </span>
          {isLowConfidence && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
              Review trace
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onSnapOrthogonal}
            title="Snap near-horizontal and near-vertical edges to exact 90° corners"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-950/40 cursor-pointer"
          >
            <Grid3x3 className="h-3 w-3" />
            <span>Snap 90°</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPartitions((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              showPartitions
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/20 dark:text-indigo-200'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Layers className="h-3 w-3" />
            <span>Parts</span>
          </button>

          <button
            type="button"
            onClick={() => setShowEdgeLabels((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              showEdgeLabels
                ? 'border-teal-300 bg-teal-50 text-teal-700 dark:border-teal-500/40 dark:bg-teal-500/20 dark:text-teal-200'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <span>s₁, s₂</span>
          </button>

          {selectedIdx !== null && screenVertices.length > 3 && (
            <button
              type="button"
              onClick={() => handleRemoveVertex(selectedIdx)}
              title="Remove selected vertex"
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              <span>Remove v{selectedIdx + 1}</span>
            </button>
          )}
        </div>
      </div>

      {/* Low-confidence honest banner */}
      {isLowConfidence && (
        <div className="border-b border-amber-200/70 bg-amber-50/80 px-4 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-200">
          This photo was slightly blurry or ambiguous. Drag the vertices to match your real shape, click <strong>+</strong> on any edge to add a corner, or click <strong>Snap 90°</strong>.
        </div>
      )}

      {/* Interactive Trace Overlay SVG */}
      <div className="relative bg-slate-50/80 p-3 dark:bg-slate-950/70">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClick={() => setSelectedIdx(null)}
          className="mx-auto h-72 w-full max-w-2xl touch-none select-none rounded-xl border border-slate-200/70 bg-white dark:border-slate-800 dark:bg-slate-900 sm:h-80"
          role="img"
          aria-label="Interactive traced polygon editor"
        >
          <defs>
            <pattern id="comp-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.6"
                className="text-slate-200 dark:text-slate-800"
              />
            </pattern>
          </defs>

          <rect width={VIEW_W} height={VIEW_H} fill="url(#comp-grid)" />

          {/* Optional uploaded image background behind trace */}
          {backgroundImageUrl && (
            <image
              href={backgroundImageUrl}
              x={0}
              y={0}
              width={VIEW_W}
              height={VIEW_H}
              preserveAspectRatio="none"
              opacity={0.42}
            />
          )}

          {/* Optional internal cut lines surfaced from sketch */}
          {includeInternalLines &&
            internalSegments.map((seg, i) => {
              const a = toSvg(seg.a);
              const b = toSvg(seg.b);
              return (
                <line
                  key={`int-${i}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="#94A3B8"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                />
              );
            })}

          {/* Partitioned sub-shape overlays (color-coded) */}
          {showPartitions ? (
            <g>
              {partition.parts.map((part) => {
                const ptsStr = part.vertices
                  .map((v) => {
                    const s = mathToSvg(v);
                    return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
                  })
                  .join(' ');
                const cx =
                  part.vertices.reduce((acc, v) => acc + mathToSvg(v).x, 0) /
                  part.vertices.length;
                const cy =
                  part.vertices.reduce((acc, v) => acc + mathToSvg(v).y, 0) /
                  part.vertices.length;
                return (
                  <g key={part.id}>
                    <polygon
                      points={ptsStr}
                      fill={part.color}
                      fillOpacity={0.22}
                      stroke={part.color}
                      strokeWidth={1.2}
                      strokeOpacity={0.4}
                    />
                    <g transform={`translate(${cx}, ${cy})`}>
                      <rect
                        x={-26}
                        y={-10}
                        width={52}
                        height={20}
                        rx={6}
                        fill={part.color}
                        fillOpacity={0.92}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="fill-white font-sans text-[10px] font-bold"
                      >
                        {part.label}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* Internal cut lines explicitly styled as dashed (excluded from perimeter) */}
              {partition.internalCuts.map((cut, i) => {
                const a = mathToSvg(cut.a);
                const b = mathToSvg(cut.b);
                return (
                  <line
                    key={`cut-${i}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="#FFFFFF"
                    strokeWidth={2.2}
                    strokeDasharray="6 4"
                    opacity={0.95}
                  />
                );
              })}
            </g>
          ) : (
            <polygon
              points={outerPointsStr}
              fill="#4F46E5"
              fillOpacity={0.14}
            />
          )}

          {/* Real outer boundary stroke (teal perimeter highlight) */}
          <polygon
            points={outerPointsStr}
            fill="none"
            stroke="#0D9488"
            strokeWidth={3}
            strokeLinejoin="round"
          />

          {/* Edge midpoint "+" add-vertex handles & s1/s2 labels */}
          {screenVertices.map((v, i) => {
            const next = screenVertices[(i + 1) % screenVertices.length];
            const a = toSvg(v);
            const b = toSvg(next);
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy);
            const nx = len > 1 ? -dy / len : 0;
            const ny = len > 1 ? dx / len : 0;
            const lx = mx + nx * 16;
            const ly = my + ny * 16;

            return (
              <g key={`edge-${i}`}>
                {showEdgeLabels && len > 26 && (
                  <g transform={`translate(${Math.max(18, Math.min(VIEW_W - 18, lx))}, ${Math.max(14, Math.min(VIEW_H - 14, ly))})`}>
                    <rect
                      x={-13}
                      y={-9}
                      width={26}
                      height={18}
                      rx={5}
                      className="fill-white/95 stroke-teal-300 dark:fill-slate-900/95 dark:stroke-teal-500/50"
                      strokeWidth={1}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      className="fill-teal-700 font-mono text-[10px] font-bold dark:fill-teal-300"
                    >
                      s{i + 1}
                    </text>
                  </g>
                )}

                {len > 36 && (
                  <g
                    transform={`translate(${mx}, ${my})`}
                    onClick={(e) => handleAddVertex(i, e)}
                    className="cursor-pointer opacity-75 transition-opacity hover:opacity-100"
                  >
                    <circle
                      r={7}
                      className="fill-white stroke-teal-500 dark:fill-slate-900 dark:stroke-teal-400"
                      strokeWidth={1.4}
                    />
                    <Plus className="h-3 w-3 -translate-x-1.5 -translate-y-1.5 text-teal-600 dark:text-teal-300" />
                  </g>
                )}
              </g>
            );
          })}

          {/* Draggable vertex handles (reflex concave corners highlighted in amber) */}
          {screenVertices.map((v, i) => {
            const p = toSvg(v);
            const isSelected = selectedIdx === i;
            const isDragging = draggingIdx === i;
            // Match math reflex indices
            const isReflex = partition.reflexIndices.some((ri) => {
              const mv = partition.vertices[ri];
              return mv && Math.abs(mv.x - v.x) < 0.015 && Math.abs(1 - mv.y - v.y) < 0.015;
            });

            return (
              <g
                key={`v-${i}`}
                transform={`translate(${p.x}, ${p.y})`}
                onPointerDown={(e) => handlePointerDownVertex(i, e)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  handleRemoveVertex(i);
                }}
                className="cursor-grab active:cursor-grabbing"
              >
                <circle
                  r={isDragging || isSelected ? 11 : 8.5}
                  fill={isReflex ? '#F59E0B' : '#4F46E5'}
                  fillOpacity={isDragging || isSelected ? 0.3 : 0.16}
                />
                <circle
                  r={isDragging || isSelected ? 6.5 : 5.5}
                  fill={isReflex ? '#F59E0B' : '#4F46E5'}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
              </g>
            );
          })}
        </svg>

        {/* Bottom hint & preset bar */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>Drag corners to adjust</span>
            <span>· Click <strong>+</strong> to add</span>
            <span>· Right-click / Shift+click to delete</span>
            {partition.reflexIndices.length > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                {partition.reflexIndices.length} concave corner{partition.reflexIndices.length === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {backgroundImageUrl && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={includeInternalLines}
                onChange={(e) => onToggleInternalLines(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <ScanLine className="h-3.5 w-3.5 text-slate-400" />
              <span>Include internal cut lines</span>
            </label>
          )}
        </div>
      </div>

      {/* Quick composite presets strip */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-4 py-2.5 dark:border-slate-800">
        <span className="mr-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
          Presets:
        </span>
        {COMPOSITE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onSelectPreset(preset.id)}
            className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-indigo-500/40 dark:hover:bg-indigo-950/40 cursor-pointer"
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
};
