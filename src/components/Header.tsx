import { Plus } from 'lucide-react';
import { getSuggestVenueUrl } from '../lib/githubLinks';
import { Logo } from './Logo';

interface HeaderProps {
  venueCount: number;
}

export function Header({ venueCount }: HeaderProps) {
  return (
    <header className="border-b border-stone-200/80 bg-white/85 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <Logo className="h-9 w-9 shrink-0" />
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
