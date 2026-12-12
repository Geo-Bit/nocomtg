import { Calendar, Check, Clock, MapPin, Share2 } from 'lucide-react';
import { useState } from 'react';
import { formatTime12Hour } from '../lib/availability';
import {
  addDaysISO,
  formatLocalDateISO,
  getNextWeekdayISO,
  type AppFilterState,
} from '../lib/urlState';

interface NightPickerProps {
  state: AppFilterState;
  cities: string[];
  onChange: (patch: Partial<AppFilterState>) => void;
}

const START_TIME_OPTIONS = [
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '17:30',
  '18:00',
  '18:30',
  '19:00',
  '19:30',
  '20:00',
  '21:00',
];

const END_TIME_OPTIONS = [
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '21:30',
  '22:00',
  '22:30',
  '23:00',
  '23:30',
  '24:00',
  '01:00',
  '02:00',
];

const WINDOW_PRESETS = [
  { label: '6–10 PM', start: '18:00', end: '22:00' },
  { label: '7–11 PM', start: '19:00', end: '23:00' },
  { label: '5–9 PM', start: '17:00', end: '21:00' },
  { label: '1–5 PM', start: '13:00', end: '17:00' },
];

function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(dt);
}

export function NightPicker({ state, cities, onChange }: NightPickerProps) {
  const [copied, setCopied] = useState(false);
  const today = formatLocalDateISO(new Date());

  const quickDates = [
    { label: 'Tonight', date: today },
    { label: 'Tomorrow', date: addDaysISO(today, 1) },
    { label: 'Thu', date: getNextWeekdayISO(today, 4) },
    { label: 'Fri', date: getNextWeekdayISO(today, 5) },
    { label: 'Sat', date: getNextWeekdayISO(today, 6) },
    { label: 'Sun', date: getNextWeekdayISO(today, 0) },
  ].filter((item, index, arr) => arr.findIndex((x) => x.date === item.date) === index);

  async function handleShare() {
    const shareUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: leave URL visible in address bar
      setCopied(false);
    }
  }

  return (
    <section
      aria-label="Pick play date and time"
      className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-xl shadow-black/25 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-emerald-400">
            Pick Your Commander Night
          </h2>
          <p className="text-xs text-slate-400">
            Showing availability for{' '}
            <span className="font-medium text-slate-200">{formatShortDate(state.date)}</span> ·{' '}
            <span className="font-medium text-slate-200">
              {formatTime12Hour(state.start)} – {formatTime12Hour(state.end)}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-200"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              Link Copied!
            </>
          ) : (
            <>
              <Share2 className="h-3.5 w-3.5" />
              Share Night
            </>
          )}
        </button>
      </div>

      {/* Quick day chips */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {quickDates.map((chip) => {
          const active = state.date === chip.date;
          return (
            <button
              key={chip.date}
              type="button"
              onClick={() => onChange({ date: chip.date })}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                active
                  ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30'
                  : 'border border-slate-700/80 bg-slate-950/60 text-slate-300 hover:border-slate-500 hover:text-white'
              }`}
            >
              {chip.label}
              <span className={`ml-1 ${active ? 'text-slate-900/80' : 'text-slate-500'}`}>
                {chip.date.slice(5).replace('-', '/')}
              </span>
            </button>
          );
        })}
      </div>

      {/* Date, time window & city controls */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Calendar className="h-3.5 w-3.5 text-emerald-400" />
            Date
          </span>
          <input
            type="date"
            aria-label="Play date"
            value={state.date}
            onChange={(e) => e.target.value && onChange({ date: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-emerald-500"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Clock className="h-3.5 w-3.5 text-emerald-400" />
            Start Time
          </span>
          <select
            aria-label="Start time"
            value={state.start}
            onChange={(e) => onChange({ start: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-emerald-500"
          >
            {START_TIME_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {formatTime12Hour(t)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Clock className="h-3.5 w-3.5 text-amber-400" />
            Play Until
          </span>
          <select
            aria-label="End time"
            value={state.end}
            onChange={(e) => onChange({ end: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-emerald-500"
          >
            {END_TIME_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {formatTime12Hour(t)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <MapPin className="h-3.5 w-3.5 text-sky-400" />
            City
          </span>
          <select
            aria-label="City"
            value={state.city}
            onChange={(e) => onChange({ city: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-emerald-500"
          >
            <option value="all">All Northern Colorado ({cities.join(', ')})</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Time window presets */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] font-medium uppercase tracking-wider text-slate-500">
          Presets:
        </span>
        {WINDOW_PRESETS.map((preset) => {
          const active = state.start === preset.start && state.end === preset.end;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => onChange({ start: preset.start, end: preset.end })}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                active
                  ? 'border border-amber-400/50 bg-amber-400/15 text-amber-200'
                  : 'border border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
