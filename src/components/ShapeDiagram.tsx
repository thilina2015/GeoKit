import React from 'react';
import {
  formatNumber,
  getPolygonDisplayName,
  type InputValues,
  type MetricMode,
  type ShapeId,
  type Unit,
} from '../geometry';

interface ShapeDiagramProps {
  shapeId: ShapeId;
  metricMode: MetricMode;
  values: InputValues;
  unit: Unit;
  areaFormulaId: string;
  perimeterFormulaId: string;
  hasError: boolean;
}

const INDIGO = '#4B44E0';
const TEAL = '#119188';

function parsePos(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function fmtLabel(symbol: string, raw: string | undefined, unit: string, suffixOverride?: string): string {
  const trimmed = (raw ?? '').trim();
  const n = Number(trimmed);
  if (!trimmed || !Number.isFinite(n)) return `${symbol} = ?`;
  const u = suffixOverride !== undefined ? suffixOverride : ` ${unit}`;
  return `${symbol} = ${formatNumber(n, 2)}${u}`;
}

export const ShapeDiagram: React.FC<ShapeDiagramProps> = ({
  shapeId,
  metricMode,
  values,
  unit,
  areaFormulaId,
  perimeterFormulaId,
  hasError,
}) => {
  const showArea = metricMode === 'area' || metricMode === 'both';
  const showPerimeter = metricMode === 'perimeter' || metricMode === 'both';

  const fillColor = hasError ? '#F43F5E' : INDIGO;
  const fillOpacity = showArea ? (hasError ? 0.12 : 0.18) : 0.03;
  const strokeColor = hasError ? '#E11D48' : showPerimeter ? TEAL : INDIGO;
  const strokeWidth = showPerimeter ? 3.5 : 2.2;
  const guideStroke = 'currentColor';

  // Badge label pill rendered inside SVG
  const PillLabel: React.FC<{
    x: number;
    y: number;
    text: string;
    tone?: 'default' | 'indigo' | 'teal';
  }> = ({ x, y, text, tone = 'default' }) => {
    const approxW = Math.max(44, text.length * 6.9 + 14);
    const rectClass =
      tone === 'indigo'
        ? 'fill-indigo-50 stroke-indigo-200 dark:fill-indigo-950/90 dark:stroke-indigo-500/40'
        : tone === 'teal'
        ? 'fill-teal-50 stroke-teal-200 dark:fill-teal-950/90 dark:stroke-teal-500/40'
        : 'fill-white/95 stroke-slate-200 dark:fill-slate-800/95 dark:stroke-slate-600';
    const textClass =
      tone === 'indigo'
        ? 'fill-indigo-700 dark:fill-indigo-200'
        : tone === 'teal'
        ? 'fill-teal-700 dark:fill-teal-200'
        : 'fill-slate-700 dark:fill-slate-200';

    return (
      <g transform={`translate(${x}, ${y})`}>
        <rect
          x={-approxW / 2}
          y={-11}
          width={approxW}
          height={22}
          rx={6}
          strokeWidth={1}
          className={rectClass}
        />
        <text
          textAnchor="middle"
          dominantBaseline="central"
          className={`font-mono text-[11px] font-semibold ${textClass}`}
        >
          {text}
        </text>
      </g>
    );
  };

  const renderShape = () => {
    const shapeStyle = {
      fill: fillColor,
      fillOpacity,
      stroke: strokeColor,
      strokeWidth,
      strokeLinejoin: 'round' as const,
      strokeLinecap: 'round' as const,
      className: 'animate-area-fill animate-perimeter-stroke',
    };

    switch (shapeId) {
      case 'square': {
        const useDiag =
          (metricMode === 'area' && areaFormulaId === 'square-area-diagonal') ||
          (metricMode === 'perimeter' && perimeterFormulaId === 'square-perimeter-diagonal') ||
          (metricMode === 'both' &&
            (areaFormulaId === 'square-area-diagonal' ||
              perimeterFormulaId === 'square-perimeter-diagonal'));

        return (
          <g>
            <rect x="105" y="45" width="130" height="130" rx="4" {...shapeStyle} />
            {/* Right-angle corner mark */}
            <path d="M105,163 H117 V175" fill="none" stroke={strokeColor} strokeWidth="1.5" opacity="0.65" />
            {useDiag ? (
              <>
                <line
                  x1="105"
                  y1="175"
                  x2="235"
                  y2="45"
                  stroke={INDIGO}
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
                <PillLabel x={170} y={110} text={fmtLabel('d', values.d, unit)} tone="indigo" />
              </>
            ) : (
              <>
                <PillLabel x={170} y={196} text={fmtLabel('s', values.s, unit)} />
                <PillLabel x={55} y={110} text={fmtLabel('s', values.s, unit)} />
              </>
            )}
          </g>
        );
      }

      case 'rectangle': {
        const l = parsePos(values.l, 12);
        const w = parsePos(values.w, 7);
        const ratio = Math.min(2.6, Math.max(0.45, l / w));
        const maxW = 190;
        const maxH = 128;
        let rw = maxW;
        let rh = maxW / ratio;
        if (rh > maxH) {
          rh = maxH;
          rw = rh * ratio;
        }
        const x = 170 - rw / 2;
        const y = 108 - rh / 2;
        return (
          <g>
            <rect x={x} y={y} width={rw} height={rh} rx="4" {...shapeStyle} />
            <path
              d={`M${x},${y + rh - 12} H${x + 12} V${y + rh}`}
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.4"
              opacity="0.6"
            />
            <PillLabel x={170} y={y + rh + 22} text={fmtLabel('l', values.l, unit)} />
            <PillLabel x={Math.max(46, x - 36)} y={108} text={fmtLabel('w', values.w, unit)} />
          </g>
        );
      }

      case 'triangle': {
        const useHeron =
          (metricMode === 'area' && areaFormulaId === 'tri-area-heron') ||
          (metricMode === 'perimeter' && perimeterFormulaId === 'tri-perim-3sides') ||
          (metricMode === 'both' &&
            (areaFormulaId === 'tri-area-heron' || perimeterFormulaId === 'tri-perim-3sides'));
        const useEquilateral =
          (metricMode === 'area' && areaFormulaId === 'tri-area-equilateral') ||
          (metricMode === 'perimeter' && perimeterFormulaId === 'tri-perim-equilateral');

        if (useEquilateral) {
          return (
            <g>
              <polygon points="170,36 248,172 92,172" {...shapeStyle} />
              <PillLabel x={170} y={194} text={fmtLabel('s', values.s, unit)} />
              <PillLabel x={102} y={96} text={fmtLabel('s', values.s, unit)} />
              <PillLabel x={238} y={96} text={fmtLabel('s', values.s, unit)} />
            </g>
          );
        }

        if (useHeron) {
          return (
            <g>
              <polygon points="154,38 256,172 80,172" {...shapeStyle} />
              <PillLabel x={96} y={98} text={fmtLabel('a', values.a, unit)} />
              <PillLabel x={168} y={194} text={fmtLabel('b', values.b, unit)} />
              <PillLabel x={226} y={98} text={fmtLabel('c', values.c, unit)} />
            </g>
          );
        }

        return (
          <g>
            <polygon points="170,38 262,172 78,172" {...shapeStyle} />
            <line
              x1="170"
              y1="38"
              x2="170"
              y2="172"
              stroke={INDIGO}
              strokeWidth="2"
              strokeDasharray="5 4"
            />
            <path d="M170,160 H182 V172" fill="none" stroke={INDIGO} strokeWidth="1.5" />
            <PillLabel x={170} y={194} text={fmtLabel('b', values.b, unit)} />
            <PillLabel x={170} y={108} text={fmtLabel('h', values.h, unit)} tone="indigo" />
          </g>
        );
      }

      case 'right-triangle': {
        const a = parsePos(values.a, 6);
        const b = parsePos(values.b, 8);
        const ratio = Math.min(2.2, Math.max(0.45, a / b));
        let rw = 165;
        let rh = rw / ratio;
        if (rh > 130) {
          rh = 130;
          rw = rh * ratio;
        }
        const x = 170 - rw / 2;
        const y = 176 - rh;
        const c = Number.isFinite(a) && Number.isFinite(b) ? formatNumber(Math.hypot(a, b), 2) : '?';
        return (
          <g>
            <polygon points={`${x},${y} ${x},176 ${x + rw},176`} {...shapeStyle} />
            <path
              d={`M${x},162 H${x + 14} V176`}
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.6"
              opacity="0.8"
            />
            <PillLabel x={x + rw / 2} y={198} text={fmtLabel('a', values.a, unit)} />
            <PillLabel x={Math.max(46, x - 36)} y={y + rh / 2} text={fmtLabel('b', values.b, unit)} />
            <PillLabel
              x={x + rw / 2 + 24}
              y={y + rh / 2 - 14}
              text={`c = ${c} ${unit}`}
              tone="teal"
            />
          </g>
        );
      }

      case 'circle': {
        const useDiameter =
          (metricMode === 'area' && areaFormulaId === 'circle-area-d') ||
          (metricMode === 'perimeter' && perimeterFormulaId === 'circle-circ-d');

        return (
          <g>
            <circle cx="170" cy="110" r="74" {...shapeStyle} />
            <circle cx="170" cy="110" r="3" fill={strokeColor} />
            {useDiameter ? (
              <>
                <line
                  x1="96"
                  y1="110"
                  x2="244"
                  y2="110"
                  stroke={INDIGO}
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
                <PillLabel x={170} y={88} text={fmtLabel('d', values.d, unit)} tone="indigo" />
              </>
            ) : (
              <>
                <line
                  x1="170"
                  y1="110"
                  x2="244"
                  y2="110"
                  stroke={INDIGO}
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
                <PillLabel x={207} y={88} text={fmtLabel('r', values.r, unit)} tone="indigo" />
              </>
            )}
          </g>
        );
      }

      case 'sector': {
        const theta = Math.min(360, Math.max(5, parsePos(values.theta, 90)));
        const cx = 170;
        const cy = theta > 180 ? 112 : 162;
        const r = theta > 180 ? 68 : 98;

        if (theta >= 359.9) {
          return (
            <g>
              <circle cx="170" cy="110" r="72" {...shapeStyle} />
              <circle cx="170" cy="110" r="3" fill={strokeColor} />
              <line x1="170" y1="110" x2="242" y2="110" stroke={INDIGO} strokeWidth="2" strokeDasharray="5 4" />
              <PillLabel x={206} y={90} text={fmtLabel('r', values.r, unit)} tone="indigo" />
              <PillLabel x={170} y={196} text="θ = 360° (full circle)" tone="teal" />
            </g>
          );
        }

        const startDeg = -90 - theta / 2;
        const endDeg = -90 + theta / 2;
        const toRad = (deg: number) => (deg * Math.PI) / 180;
        const x1 = cx + r * Math.cos(toRad(startDeg));
        const y1 = cy + r * Math.sin(toRad(startDeg));
        const x2 = cx + r * Math.cos(toRad(endDeg));
        const y2 = cy + r * Math.sin(toRad(endDeg));
        const largeArc = theta > 180 ? 1 : 0;

        const pathData = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
        const angleR = 26;
        const ax1 = cx + angleR * Math.cos(toRad(startDeg));
        const ay1 = cy + angleR * Math.sin(toRad(startDeg));
        const ax2 = cx + angleR * Math.cos(toRad(endDeg));
        const ay2 = cy + angleR * Math.sin(toRad(endDeg));

        return (
          <g>
            <path d={pathData} {...shapeStyle} />
            <path
              d={`M ${ax1} ${ay1} A ${angleR} ${angleR} 0 ${largeArc} 1 ${ax2} ${ay2}`}
              fill="none"
              stroke={INDIGO}
              strokeWidth="1.6"
              opacity="0.75"
            />
            <PillLabel
              x={cx + (x2 - cx) * 0.58 + 20}
              y={cy + (y2 - cy) * 0.58 + 8}
              text={fmtLabel('r', values.r, unit)}
            />
            <PillLabel
              x={cx}
              y={theta > 180 ? cy + 44 : cy - 42}
              text={fmtLabel('θ', values.theta, unit, '°')}
              tone="indigo"
            />
          </g>
        );
      }

      case 'semicircle': {
        const useD =
          (metricMode === 'area' && areaFormulaId === 'semi-area-d') ||
          (metricMode === 'perimeter' && perimeterFormulaId === 'semi-perim-d');
        return (
          <g>
            <path d="M 78 152 A 92 92 0 0 1 262 152 Z" {...shapeStyle} />
            <circle cx="170" cy="152" r="3" fill={strokeColor} />
            {useD ? (
              <PillLabel x={170} y={176} text={fmtLabel('d', values.d, unit)} />
            ) : (
              <>
                <line
                  x1="170"
                  y1="152"
                  x2="262"
                  y2="152"
                  stroke={INDIGO}
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
                <PillLabel x={216} y={176} text={fmtLabel('r', values.r, unit)} tone="indigo" />
              </>
            )}
          </g>
        );
      }

      case 'parallelogram': {
        return (
          <g>
            <polygon points="104,54 274,54 236,166 66,166" {...shapeStyle} />
            <line
              x1="104"
              y1="54"
              x2="104"
              y2="166"
              stroke={INDIGO}
              strokeWidth="2"
              strokeDasharray="5 4"
            />
            <path d="M104,154 H116 V166" fill="none" stroke={INDIGO} strokeWidth="1.5" />
            <PillLabel x={152} y={190} text={fmtLabel('b', values.b, unit)} />
            {metricMode !== 'perimeter' && (
              <PillLabel x={136} y={110} text={fmtLabel('h', values.h, unit)} tone="indigo" />
            )}
            {metricMode !== 'area' && (
              <PillLabel x={274} y={110} text={fmtLabel('a', values.a, unit)} tone="teal" />
            )}
          </g>
        );
      }

      case 'trapezoid': {
        return (
          <g>
            <polygon points="116,52 224,52 268,166 72,166" {...shapeStyle} />
            {metricMode !== 'perimeter' && (
              <>
                <line
                  x1="116"
                  y1="52"
                  x2="116"
                  y2="166"
                  stroke={INDIGO}
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
                <path d="M116,154 H128 V166" fill="none" stroke={INDIGO} strokeWidth="1.4" />
                <PillLabel x={150} y={110} text={fmtLabel('h', values.h, unit)} tone="indigo" />
              </>
            )}
            <PillLabel x={170} y={32} text={fmtLabel('a', values.a, unit)} />
            <PillLabel x={170} y={190} text={fmtLabel('b', values.b, unit)} />
            {metricMode !== 'area' && (
              <>
                <PillLabel x={64} y={108} text={fmtLabel('c', values.c, unit)} tone="teal" />
                <PillLabel x={276} y={108} text={fmtLabel('d', values.d, unit)} tone="teal" />
              </>
            )}
          </g>
        );
      }

      case 'rhombus': {
        const useSide =
          (metricMode === 'area' && areaFormulaId === 'rhombus-area-bh') ||
          (metricMode === 'perimeter' && perimeterFormulaId === 'rhombus-perim-side');
        return (
          <g>
            <polygon points="170,34 268,110 170,186 72,110" {...shapeStyle} />
            {!useSide ? (
              <>
                <line
                  x1="72"
                  y1="110"
                  x2="268"
                  y2="110"
                  stroke={INDIGO}
                  strokeWidth="1.8"
                  strokeDasharray="5 4"
                />
                <line
                  x1="170"
                  y1="34"
                  x2="170"
                  y2="186"
                  stroke={INDIGO}
                  strokeWidth="1.8"
                  strokeDasharray="5 4"
                />
                <PillLabel x={120} y={110} text={fmtLabel('p', values.p, unit)} tone="indigo" />
                <PillLabel x={204} y={76} text={fmtLabel('q', values.q, unit)} tone="indigo" />
              </>
            ) : (
              <>
                <PillLabel x={236} y={62} text={fmtLabel('s', values.s, unit)} />
                {metricMode !== 'perimeter' && (
                  <>
                    <line
                      x1="170"
                      y1="34"
                      x2="170"
                      y2="186"
                      stroke={INDIGO}
                      strokeWidth="1.8"
                      strokeDasharray="5 4"
                    />
                    <PillLabel x={170} y={110} text={fmtLabel('h', values.h, unit)} tone="indigo" />
                  </>
                )}
              </>
            )}
          </g>
        );
      }

      case 'ellipse': {
        const a = parsePos(values.a, 8);
        const b = parsePos(values.b, 5);
        const ratio = Math.min(2.4, Math.max(0.45, a / b));
        let rx = 112;
        let ry = rx / ratio;
        if (ry > 72) {
          ry = 72;
          rx = ry * ratio;
        }
        return (
          <g>
            <ellipse cx="170" cy="110" rx={rx} ry={ry} {...shapeStyle} />
            <circle cx="170" cy="110" r="3" fill={strokeColor} />
            <line
              x1="170"
              y1="110"
              x2={170 + rx}
              y2="110"
              stroke={INDIGO}
              strokeWidth="2"
              strokeDasharray="5 4"
            />
            <line
              x1="170"
              y1="110"
              x2="170"
              y2={110 - ry}
              stroke={TEAL}
              strokeWidth="2"
              strokeDasharray="5 4"
            />
            <PillLabel x={170 + rx * 0.52} y={132} text={fmtLabel('a', values.a, unit)} tone="indigo" />
            <PillLabel x={136} y={110 - ry * 0.5} text={fmtLabel('b', values.b, unit)} tone="teal" />
          </g>
        );
      }

      case 'regular-polygon': {
        const rawN = Math.round(parsePos(values.n, 6));
        const clampedN = Math.min(24, Math.max(3, rawN));
        const cx = 170;
        const cy = 108;
        const r = 74;
        const pts: string[] = [];
        for (let i = 0; i < clampedN; i++) {
          const angle = -Math.PI / 2 + (i * 2 * Math.PI) / clampedN;
          pts.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
        }
        return (
          <g>
            <polygon points={pts.join(' ')} {...shapeStyle} />
            <circle cx={cx} cy={cy} r="2.5" fill={guideStroke} opacity="0.35" />
            <text
              x={cx}
              y={cy + 3}
              textAnchor="middle"
              className="fill-slate-600 font-sans text-[11px] font-semibold dark:fill-slate-300"
            >
              {getPolygonDisplayName(rawN)}
            </text>
            <PillLabel x={cx} y={196} text={fmtLabel('s', values.s, unit)} />
            <PillLabel x={cx} y={18} text={`n = ${rawN} sides`} tone="indigo" />
          </g>
        );
      }
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-[#111827]">
      {/* Legend strip with subtle ruler-tick baseline */}
      <div className="relative flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Live Preview
        </span>
        <div className="flex items-center gap-3 text-[11px] font-medium">
          {showArea && (
            <span className="flex items-center gap-1.5 text-[#4B44E0] dark:text-[#8E89FF]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#4B44E0]/25 ring-1 ring-[#4B44E0] dark:ring-[#8E89FF]" />
              Area
            </span>
          )}
          {showPerimeter && (
            <span className="flex items-center gap-1.5 text-[#119188] dark:text-[#2BB5AA]">
              <span className="h-1 w-3.5 rounded-full bg-[#119188] dark:bg-[#2BB5AA]" />
              Outline
            </span>
          )}
        </div>
        {/* Ruler tick accent bar matching logo's caliper ring */}
        <div aria-hidden="true" className="gk-ruler-ticks pointer-events-none absolute inset-x-0 bottom-0 h-2.5" />
      </div>

      {/* SVG canvas with subtle blueprint dot grid and corner caliper brackets */}
      <div className="relative bg-[#F6F8FC]/85 p-3 dark:bg-[#0B1021]/70">
        {/* Corner caliper brackets */}
        <span aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-3.5 w-3.5 rounded-tl-md border-l-2 border-t-2 border-[#119188]/55 dark:border-[#2BB5AA]/55" />
        <span aria-hidden="true" className="pointer-events-none absolute right-3 top-3 h-3.5 w-3.5 rounded-tr-md border-r-2 border-t-2 border-[#119188]/55 dark:border-[#2BB5AA]/55" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 h-3.5 w-3.5 rounded-bl-md border-b-2 border-l-2 border-[#4B44E0]/45 dark:border-[#817CF8]/50" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-3 right-3 h-3.5 w-3.5 rounded-br-md border-b-2 border-r-2 border-[#4B44E0]/45 dark:border-[#817CF8]/50" />

        <svg
          viewBox="0 0 340 220"
          className="mx-auto h-52 w-full max-w-md text-slate-400 tabular-nums sm:h-56"
          role="img"
          aria-label={`Interactive diagram of ${shapeId}`}
        >
          <defs>
            <pattern id="geokit-dots" width="18" height="18" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="1" fill="currentColor" opacity="0.22" />
            </pattern>
          </defs>
          <rect width="340" height="220" fill="url(#geokit-dots)" rx="12" />
          {renderShape()}
        </svg>
      </div>
    </div>
  );
};
