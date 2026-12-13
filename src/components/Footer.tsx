import { getSuggestVenueUrl, REPO_URL } from '../lib/githubLinks';
import type { SyncMeta } from '../lib/schema';

interface FooterProps {
  meta: SyncMeta | null;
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

export function Footer({ meta }: FooterProps) {
  const liveCount = meta
    ? Object.values(meta.feeds).filter((f) => f.status === 'ok').length
    : 0;

  return (
    <footer className="mt-16 border-t border-stone-200/80 bg-white/60">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-7 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p className="font-medium text-stone-700">
            NoCoMTG — Community Magic &amp; Commander venue guide for Fort Collins &amp; Northern
            Colorado.
          </p>
          <p className="text-[11px] text-stone-400">
            Unofficial fan project — not affiliated with Wizards of the Coast.
            {meta && ` · ${liveCount} live calendars synced ${formatSyncLabel(meta.syncedAt)}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <a
            href={getSuggestVenueUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-emerald-800 transition hover:text-emerald-950"
          >
            Suggest a Venue
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-stone-500 transition hover:text-stone-900"
          >
            GitHub ↗
          </a>
        </div>
      </div>
    </footer>
  );
}
