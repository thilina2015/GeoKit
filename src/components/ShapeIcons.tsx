import React from 'react';
import type { ShapeId } from '../geometry';

interface ShapeIconProps {
  shapeId: ShapeId;
  className?: string;
}

export const ShapeIcon: React.FC<ShapeIconProps> = ({ shapeId, className = 'w-7 h-7' }) => {
  const stroke = 'currentColor';
  const common = {
    fill: 'currentColor',
    fillOpacity: 0.12,
    stroke,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (shapeId) {
    case 'square':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <rect x="7" y="7" width="22" height="22" rx="2" {...common} />
        </svg>
      );
    case 'rectangle':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <rect x="4" y="10" width="28" height="16" rx="2" {...common} />
        </svg>
      );
    case 'triangle':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <polygon points="18,6 31,29 5,29" {...common} />
        </svg>
      );
    case 'right-triangle':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <polygon points="7,7 7,29 29,29" {...common} />
          <path d="M7,23 H13 V29" fill="none" stroke={stroke} strokeWidth="1.6" />
        </svg>
      );
    case 'circle':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="12" {...common} />
          <line x1="18" y1="18" x2="30" y2="18" stroke={stroke} strokeWidth="1.5" strokeDasharray="2 2" />
        </svg>
      );
    case 'sector':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <path d="M18,26 L7.5,14 A15,15 0 0,1 28.5,14 Z" {...common} />
        </svg>
      );
    case 'semicircle':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <path d="M5,24 A13,13 0 0,1 31,24 Z" {...common} />
        </svg>
      );
    case 'parallelogram':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <polygon points="10,10 32,10 26,26 4,26" {...common} />
        </svg>
      );
    case 'trapezoid':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <polygon points="11,10 25,10 31,26 5,26" {...common} />
        </svg>
      );
    case 'rhombus':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <polygon points="18,4 31,18 18,32 5,18" {...common} />
        </svg>
      );
    case 'ellipse':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <ellipse cx="18" cy="18" rx="14" ry="9" {...common} />
        </svg>
      );
    case 'regular-polygon':
      return (
        <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
          <polygon points="18,5 29.5,11.5 29.5,24.5 18,31 6.5,24.5 6.5,11.5" {...common} />
        </svg>
      );
  }
};

export const GeoKitLogo: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <span
    className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-white p-0.5 ring-1 ring-slate-200/80 shadow-xs dark:bg-white/95 dark:ring-white/20 ${className}`}
  >
    <img
      src="/geokit-mark.png"
      alt="GeoKit logo"
      className="h-full w-full object-contain"
    />
  </span>
);
