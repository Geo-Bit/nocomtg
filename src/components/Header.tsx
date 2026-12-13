import { ArrowUpRight } from 'lucide-react';
import { getSuggestVenueUrl } from '../lib/githubLinks';
import type { ViewMode } from '../lib/urlState';
import { Logo } from './Logo';

interface HeaderProps {
  venueCount: number;
  liveFeedCount: number;
  mode: ViewMode;
  onChangeMode: (mode: ViewMode) => void;
}

export function Header({ venueCount, liveFeedCount, mode, onChangeMode }: HeaderProps) {
  return (
    <header className="bg-[var(--sheet)]/90 backdrop-blur-sm">
      {/* Thin Horsetooth Pine top rule */}
      <div className="h-1 w-full bg-[var(--pine)]" />

      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4 py-4">
          {/* Brand masthead */}
          <button
            type="button"
            onClick={() => onChangeMode('night')}
            className="group flex items-center gap-3 text-left"
          >
            <Logo className="h-10 w-10 shrink-0 transition-transform duration-200 group-hover:-rotate-3" />
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl font-semibold tracking-tight text-[var(--ink)]">
                  NoCoMTG
                </span>
                <span className="hidden font-mono-tabular text-[11px] text-[var(--ink-muted)] sm:inline">
                  FORT COLLINS · CO
                </span>
              </div>
              <p className="text-xs text-[var(--ink-secondary)]">
                Field guide to Magic &amp; Commander nights
              </p>
            </div>
          </button>

          {/* Editorial navigation tabs + quiet Suggest link */}
          <div className="flex items-center gap-6">
            <nav
              aria-label="Planning mode"
              role="tablist"
              className="flex items-center gap-5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'night'}
                onClick={() => onChangeMode('night')}
                className={`relative pb-1 text-sm font-medium transition ${
                  mode === 'night'
                    ? 'text-[var(--ink)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                By Night
                {mode === 'night' && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-[2px] bg-[var(--pine)]" />
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'venue'}
                onClick={() => onChangeMode('venue')}
                className={`relative pb-1 text-sm font-medium transition ${
                  mode === 'venue'
                    ? 'text-[var(--ink)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                By Venue
                {mode === 'venue' && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-[2px] bg-[var(--pine)]" />
                )}
              </button>
            </nav>

            <a
              href={getSuggestVenueUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1 border-l border-[var(--rule)] pl-5 text-xs font-medium text-[var(--pine)] transition hover:text-[var(--pine-hover)] sm:inline-flex"
            >
              Suggest a spot
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* Masthead double rule + edition line */}
        <div className="editorial-double-rule" />
        <div className="flex flex-wrap items-center justify-between gap-2 py-2 font-mono-tabular text-[11px] text-[var(--ink-muted)]">
          <span>
            {venueCount} CURATED SPOTS · {liveFeedCount} LIVE CALENDARS
          </span>
          <span className="hidden sm:inline">4–5 PLAYER COMMANDER EDITION</span>
          <a
            href={getSuggestVenueUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-sans font-medium text-[var(--pine)] sm:hidden"
          >
            Suggest a spot
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </div>
    </header>
  );
}
