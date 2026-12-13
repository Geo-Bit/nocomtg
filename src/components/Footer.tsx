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
    <footer className="mt-16 border-t border-[var(--rule)] bg-[var(--sheet)]/75">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 text-xs text-[var(--ink-secondary)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p className="font-display text-sm font-medium text-[var(--ink)]">
            NoCoMTG — Fort Collins &amp; Northern Colorado Field Guide
          </p>
          <p className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
            Unofficial community project · Not affiliated with Wizards of the Coast
            {meta && ` · ${liveCount} calendars synced ${formatSyncLabel(meta.syncedAt)}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs">
          <a
            href={getSuggestVenueUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[var(--pine)] transition hover:text-[var(--pine-hover)]"
          >
            Suggest a spot
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--ink-secondary)] transition hover:text-[var(--ink)]"
          >
            GitHub ↗
          </a>
        </div>
      </div>
    </footer>
  );
}
