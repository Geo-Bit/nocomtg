import { Check, Share2 } from 'lucide-react';
import { useState } from 'react';
import { formatTime12Hour } from '../lib/availability';
import type { AppFilterState } from '../lib/urlState';
import type { DayPulseItem } from '../lib/weekPulse';

interface NightPickerProps {
  state: AppFilterState;
  weekPulse: DayPulseItem[];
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

function formatEditorialDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  }).format(dt);
}

export function NightPicker({ state, weekPulse, onChange }: NightPickerProps) {
  const [copied, setCopied] = useState(false);
  const isPreset = WINDOW_PRESETS.some((p) => p.start === state.start && p.end === state.end);
  const [showCustomTime, setShowCustomTime] = useState(!isPreset);

  const maxOpen = Math.max(1, ...weekPulse.map((d) => d.openCount));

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
    <section aria-label="Pick play date and time" className="space-y-4">
      {/* Editorial headline + Share action */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-[30px] sm:leading-tight">
            {formatEditorialDate(state.date)}
          </h1>
          <p className="mt-0.5 font-mono-tabular text-xs text-[var(--ink-secondary)]">
            PLAY WINDOW · {formatTime12Hour(state.start)} – {formatTime12Hour(state.end)}
          </p>
        </div>

        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:border-[var(--ink)]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[var(--pine)]" />
              Link copied
            </>
          ) : (
            <>
              <Share2 className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
              Share night
            </>
          )}
        </button>
      </div>

      {/* 7-Day Availability Pulse Strip */}
      <div className="overflow-hidden rounded-md border border-[var(--rule)] bg-[var(--sheet)]">
        <div className="overflow-x-auto no-scrollbar">
          <div className="grid min-w-[490px] grid-cols-7 divide-x divide-[var(--rule)]">
            {weekPulse.map((day) => {
              const active = state.date === day.date;
              const fillPct = Math.round((day.openCount / maxOpen) * 100);
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => onChange({ date: day.date })}
                  className={`group flex flex-col justify-between px-2.5 py-2.5 text-left transition ${
                    active
                      ? 'bg-[var(--pine)] text-[#FBF9F4]'
                      : 'bg-transparent text-[var(--ink)] hover:bg-[var(--paper)]/70'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span
                      className={`font-mono-tabular text-[11px] font-medium uppercase ${
                        active ? 'text-[#D6E5DD]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {day.isToday ? 'Today' : day.weekdayShort}
                    </span>
                    <span className="font-mono-tabular text-sm font-semibold">{day.dayNum}</span>
                  </div>

                  <div className="mt-2.5 space-y-1">
                    <div
                      className={`h-1 w-full overflow-hidden rounded-full ${
                        active ? 'bg-white/25' : 'bg-[var(--paper-deep)]'
                      }`}
                    >
                      <div
                        className={`h-full rounded-full ${
                          active ? 'bg-[#E5A24C]' : 'bg-[var(--pine)]/75'
                        }`}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                    <p
                      className={`font-mono-tabular text-[10px] ${
                        active ? 'text-[#E6EFE9]' : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      {day.openCount} open
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Play window + arbitrary date control strip */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--rule)] bg-[var(--paper)]/45 px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 font-mono-tabular text-[11px] text-[var(--ink-muted)]">
              HOURS:
            </span>
            {WINDOW_PRESETS.map((preset) => {
              const active =
                !showCustomTime && state.start === preset.start && state.end === preset.end;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setShowCustomTime(false);
                    onChange({ start: preset.start, end: preset.end });
                  }}
                  className={`rounded-[3px] px-2 py-1 font-mono-tabular text-xs font-medium transition ${
                    active
                      ? 'bg-[var(--ink)] text-[var(--sheet)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--paper-deep)] hover:text-[var(--ink)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowCustomTime((v) => !v)}
              className={`rounded-[3px] px-2 py-1 text-xs font-medium transition ${
                showCustomTime || !isPreset
                  ? 'bg-[var(--ink)] text-[var(--sheet)]'
                  : 'text-[var(--ink-muted)] hover:bg-[var(--paper-deep)] hover:text-[var(--ink)]'
              }`}
            >
              Custom
            </button>
          </div>

          <input
            type="date"
            aria-label="Play date"
            value={state.date}
            onChange={(e) => e.target.value && onChange({ date: e.target.value })}
            className="cursor-pointer rounded-[3px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-2.5 py-1 font-mono-tabular text-xs font-medium text-[var(--ink)] outline-none transition hover:border-[var(--ink)] focus:border-[var(--pine)]"
          />
        </div>

        {showCustomTime && (
          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--rule)] bg-[var(--sheet)] px-3 py-2.5 text-xs">
            <label className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
              <span>Start</span>
              <select
                aria-label="Start time"
                value={state.start}
                onChange={(e) => onChange({ start: e.target.value })}
                className="rounded-[3px] border border-[var(--rule-strong)] bg-[var(--paper)]/50 px-2.5 py-1 font-mono-tabular text-xs font-medium text-[var(--ink)] outline-none focus:border-[var(--pine)]"
              >
                {START_TIME_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {formatTime12Hour(t)}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
              <span>End</span>
              <select
                aria-label="End time"
                value={state.end}
                onChange={(e) => onChange({ end: e.target.value })}
                className="rounded-[3px] border border-[var(--rule-strong)] bg-[var(--paper)]/50 px-2.5 py-1 font-mono-tabular text-xs font-medium text-[var(--ink)] outline-none focus:border-[var(--pine)]"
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
