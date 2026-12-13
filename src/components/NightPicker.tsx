import { Calendar, Check, Clock, Share2 } from 'lucide-react';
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
  { label: '5–9 PM', start: '17:00', end: '21:00' },
  { label: '6–10 PM', start: '18:00', end: '22:00' },
  { label: '7–11 PM', start: '19:00', end: '23:00' },
  { label: '1–5 PM', start: '13:00', end: '17:00' },
];

function formatLongDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  }).format(dt);
}

export function NightPicker({ state, onChange }: NightPickerProps) {
  const [copied, setCopied] = useState(false);
  const isPreset = WINDOW_PRESETS.some((p) => p.start === state.start && p.end === state.end);
  const [showCustomTime, setShowCustomTime] = useState(!isPreset);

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
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      aria-label="Pick play date and time"
      className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-5"
    >
      {/* Clean summary header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
        <div>
          <h2 className="text-base font-semibold text-stone-900">
            {formatLongDate(state.date)}{' '}
            <span className="font-normal text-stone-400">·</span>{' '}
            <span className="text-emerald-800">
              {formatTime12Hour(state.start)} – {formatTime12Hour(state.end)}
            </span>
          </h2>
        </div>

        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-stone-500 transition hover:bg-stone-100 hover:text-stone-800"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-700" />
              <span className="text-emerald-800">Copied link</span>
            </>
          ) : (
            <>
              <Share2 className="h-3.5 w-3.5" />
              Share night
            </>
          )}
        </button>
      </div>

      {/* Streamlined 2-row control layout: Day + Play window */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {quickDates.map((chip) => {
            const active = state.date === chip.date;
            return (
              <button
                key={chip.date}
                type="button"
                onClick={() => onChange({ date: chip.date })}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200/80 hover:text-stone-900'
                }`}
              >
                {chip.label}
              </button>
            );
          })}

          <label className="relative ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-600 transition hover:border-stone-300 hover:text-stone-900">
            <Calendar className="h-3.5 w-3.5 text-stone-400" />
            <input
              type="date"
              aria-label="Play date"
              value={state.date}
              onChange={(e) => e.target.value && onChange({ date: e.target.value })}
              className="cursor-pointer bg-transparent text-xs font-medium text-stone-700 outline-none"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-3">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-stone-400">
            <Clock className="h-3.5 w-3.5" />
            Window
          </span>
          {WINDOW_PRESETS.map((preset) => {
            const active = !showCustomTime && state.start === preset.start && state.end === preset.end;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setShowCustomTime(false);
                  onChange({ start: preset.start, end: preset.end });
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200/80 hover:text-stone-900'
                }`}
              >
                {preset.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowCustomTime((v) => !v)}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              showCustomTime || !isPreset
                ? 'bg-stone-900 text-white'
                : 'text-stone-500 hover:bg-stone-100 hover:text-stone-800'
            }`}
          >
            Custom
          </button>
        </div>

        {showCustomTime && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-stone-50 p-2.5 text-xs">
            <label className="inline-flex items-center gap-1.5 text-stone-600">
              <span>From</span>
              <select
                aria-label="Start time"
                value={state.start}
                onChange={(e) => onChange({ start: e.target.value })}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-800 outline-none focus:border-emerald-700"
              >
                {START_TIME_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {formatTime12Hour(t)}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-stone-600">
              <span>until</span>
              <select
                aria-label="End time"
                value={state.end}
                onChange={(e) => onChange({ end: e.target.value })}
                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-800 outline-none focus:border-emerald-700"
              >
                {END_TIME_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {formatTime12Hour(t)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>
    </section>
  );
}
