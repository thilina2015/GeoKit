import React, { useMemo, useRef, useState } from 'react';
import { Search, Sparkles, X } from 'lucide-react';
import {
  PRIMARY_SHAPES,
  SECONDARY_SHAPES,
  SHAPE_MAP,
  searchShapes,
  type SearchSuggestion,
  type ShapeId,
} from '../geometry';
import { ShapeIcon } from './ShapeIcons';

interface ShapeSelectorProps {
  selectedShapeId: ShapeId;
  onSelectShape: (shapeId: ShapeId, presetInputs?: Record<string, string>) => void;
  imageInputSlot?: React.ReactNode;
  onOpenComposite?: () => void;
  isCompositeActive?: boolean;
}

export const ShapeSelector: React.FC<ShapeSelectorProps> = ({
  selectedShapeId,
  onSelectShape,
  imageInputSlot,
  onOpenComposite,
  isCompositeActive = false,
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const suggestions = useMemo(() => searchShapes(query), [query]);

  const handleChooseSuggestion = (suggestion: SearchSuggestion) => {
    onSelectShape(suggestion.shapeId, suggestion.presetInputs);
    setQuery('');
    setIsOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && suggestions.length > 0) {
      e.preventDefault();
      handleChooseSuggestion(suggestions[0]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Choose a Shape
        </span>
        <span className="text-xs text-slate-400 dark:text-slate-500">
          Type any name or synonym
        </span>
      </div>

      {/* Smart search input */}
      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400 dark:text-slate-500">
          <Search className="h-4 w-4" />
        </div>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onBlur={() => {
            // Slight delay so click on suggestion registers cleanly
            window.setTimeout(() => setIsOpen(false), 160);
          }}
          onKeyDown={handleKeyDown}
          placeholder='Try "regular pentagon", "right triangle", "box", "sector"...'
          aria-label="Search for a geometric shape"
          className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-3 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:bg-slate-800"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute inset-y-0 right-2.5 flex items-center px-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        {/* Dropdown suggestions */}
        {isOpen && query.trim().length > 0 && (
          <div className="absolute z-30 mt-2 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/8 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40">
            {suggestions.length > 0 ? (
              <ul role="listbox" className="divide-y divide-slate-100 dark:divide-slate-800">
                {suggestions.map((suggestion) => {
                  const shape = SHAPE_MAP[suggestion.shapeId];
                  return (
                    <li key={`${suggestion.shapeId}-${suggestion.presetLabel ?? 'base'}`}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleChooseSuggestion(suggestion);
                        }}
                        className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 cursor-pointer"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                          <ShapeIcon shapeId={shape.id} className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {suggestion.label}
                            </span>
                            {suggestion.presetLabel && (
                              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                                {suggestion.presetLabel}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {suggestion.reason}
                          </p>
                        </div>
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-400 opacity-70" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="px-4 py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                No exact match for &ldquo;{query}&rdquo;. Try &ldquo;circle&rdquo;, &ldquo;box&rdquo;, &ldquo;oval&rdquo;, or &ldquo;octagon&rdquo;.
              </div>
            )}
          </div>
        )}
      </div>

      {imageInputSlot && <div>{imageInputSlot}</div>}

      {/* Primary 9-shape visual grid */}
      <div className="grid grid-cols-3 gap-2">
        {PRIMARY_SHAPES.map((shape) => {
          const isSelected = shape.id === selectedShapeId;
          return (
            <button
              key={shape.id}
              type="button"
              onClick={() => onSelectShape(shape.id)}
              aria-pressed={isSelected}
              className={`group flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-3 transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isSelected
                  ? 'border-indigo-500 bg-indigo-50/90 text-indigo-700 shadow-sm shadow-indigo-500/10 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-200'
                  : 'border-slate-200/90 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700/80 dark:bg-slate-800/50 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <ShapeIcon
                shapeId={shape.id}
                className={`h-7 w-7 transition-transform duration-150 group-hover:scale-105 ${
                  isSelected ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400'
                }`}
              />
              <span className="truncate text-[11px] font-semibold leading-tight tracking-tight">
                {shape.shortName}
              </span>
            </button>
          );
        })}
      </div>

      {/* Extra specialized shapes row */}
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <span className="mr-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
          More:
        </span>
        {SECONDARY_SHAPES.map((shape) => {
          const isSelected = !isCompositeActive && shape.id === selectedShapeId;
          return (
            <button
              key={shape.id}
              type="button"
              onClick={() => onSelectShape(shape.id)}
              aria-pressed={isSelected}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                isSelected
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800'
              }`}
            >
              <ShapeIcon shapeId={shape.id} className="h-3.5 w-3.5" />
              <span>{shape.name}</span>
            </button>
          );
        })}

        {onOpenComposite && (
          <button
            type="button"
            onClick={onOpenComposite}
            aria-pressed={isCompositeActive}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer ${
              isCompositeActive
                ? 'border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-200'
                : 'border-amber-200/90 bg-amber-50/50 text-amber-800 hover:border-amber-300 hover:bg-amber-50 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300'
            }`}
          >
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true">
              <path
                d="M2,2 H7 V8 H14 V14 H2 Z"
                fill="currentColor"
                fillOpacity="0.2"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
            <span>L-Shape / Composite</span>
          </button>
        )}
      </div>
    </div>
  );
};
