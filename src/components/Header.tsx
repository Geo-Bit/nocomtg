import { PlusCircle, RefreshCw } from 'lucide-react';
import { getSuggestVenueUrl } from '../lib/githubLinks';
import type { SyncMeta } from '../lib/schema';

interface HeaderProps {
  meta: SyncMeta | null;
  venueCount: number;
}

function formatSyncLabel(syncedAt: string): string {
  const dt = new Date(syncedAt);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(dt);
}

export function Header({ meta, venueCount }: HeaderProps) {
  const liveCount = meta
    ? Object.values(meta.feeds).filter((f) => f.status === 'ok').length
    : 0;

  return (
    <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-950/60 shadow-inner shadow-emerald-500/10">
            <svg viewBox="0 0 64 64" className="h-7 w-7" fill="none" aria-hidden="true">
              <path
                d="M32 8L53 20V44L32 56L11 44V20L32 8Z"
                stroke="#10b981"
                strokeWidth="3.5"
                fill="#064e3b"
                fillOpacity="0.4"
              />
              <path
                d="M32 18L43 24.5V37.5L32 44L21 37.5V24.5L32 18Z"
                stroke="#fbbf24"
                strokeWidth="2.2"
              />
              <circle cx="32" cy="31" r="5" fill="#10b981" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-white">NoCoMTG</h1>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                Fort Collins · NoCo
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Find open, conflict-free spots for Commander &amp; Magic nights
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {meta && (
            <div
              className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-xs text-slate-400 md:flex"
              title={`Tracking ${venueCount} venues (${liveCount} with nightly automated calendar sync)`}
            >
              <RefreshCw className="h-3.5 w-3.5 text-emerald-400" />
              <span>
                {venueCount} spots · {liveCount} live feeds · Synced {formatSyncLabel(meta.syncedAt)}
              </span>
            </div>
          )}
          <a
            href={getSuggestVenueUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Suggest a Venue
          </a>
        </div>
      </div>
    </header>
  );
}
