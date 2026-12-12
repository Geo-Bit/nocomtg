import { Plus } from 'lucide-react';
import { getSuggestVenueUrl } from '../lib/githubLinks';

interface HeaderProps {
  venueCount: number;
}

export function Header({ venueCount }: HeaderProps) {
  return (
    <header className="border-b border-stone-200/80 bg-white/85 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-800 shadow-sm">
            <svg viewBox="0 0 64 64" className="h-6 w-6" fill="none" aria-hidden="true">
              <path
                d="M32 9L52 20.5V43.5L32 55L12 43.5V20.5L32 9Z"
                stroke="#FAF8F5"
                strokeWidth="3.5"
              />
              <path
                d="M32 19L43 25.5V38.5L32 45L21 38.5V25.5L32 19Z"
                stroke="#FBBF24"
                strokeWidth="2.4"
              />
              <circle cx="32" cy="32" r="4.5" fill="#FAF8F5" />
            </svg>
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-lg font-bold tracking-tight text-stone-900">NoCoMTG</h1>
              <span className="text-xs font-medium text-stone-500">
                Fort Collins · {venueCount} spots
              </span>
            </div>
            <p className="hidden text-xs text-stone-500 sm:block">
              Open, conflict-free venues for Commander &amp; Magic nights
            </p>
          </div>
        </div>

        <a
          href={getSuggestVenueUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-xs transition hover:border-emerald-700/40 hover:bg-emerald-50/60 hover:text-emerald-900"
        >
          <Plus className="h-3.5 w-3.5" />
          Suggest a Venue
        </a>
      </div>
    </header>
  );
}
