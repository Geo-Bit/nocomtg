import { getSuggestVenueUrl, REPO_URL } from '../lib/githubLinks';

export function Footer() {
  return (
    <footer className="mt-14 border-t border-slate-800/80 bg-slate-950/80">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p className="font-medium text-slate-300">
            NoCoMTG — Community Magic &amp; Commander venue guide for Fort Collins &amp; Northern
            Colorado.
          </p>
          <p className="text-[11px] text-slate-500">
            Unofficial community project — not affiliated with Wizards of the Coast. Hours and
            one-off events can change; always confirm before traveling.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <a
            href={getSuggestVenueUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-400 transition hover:text-emerald-300"
          >
            Suggest a Venue
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-400 transition hover:text-slate-200"
          >
            GitHub Repo ↗
          </a>
        </div>
      </div>
    </footer>
  );
}
