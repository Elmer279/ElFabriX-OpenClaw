import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Repeat,
  Users,
} from 'lucide-react';
import type { WorkspaceRecord } from '../data/elfabrixModuleWorkspaces';

interface ElFabriXCalendarViewProps {
  records: WorkspaceRecord[];
  onQuickAddForDate: (isoDate: string) => void;
  onSelectRecord?: (rec: WorkspaceRecord) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const FULL_WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;
const MONTH_MAP: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function getManilaTodayParts(): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const read = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: read('year'),
    month: read('month') - 1,
    day: read('day'),
  };
}

function toIsoKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function extractTimeLabel(schedule: string): string | null {
  const match = schedule.match(/\b\d{1,2}:\d{2}\s*(?:AM|PM)?\b/i);
  return match ? match[0].toUpperCase() : null;
}

function categoryStyle(category: string): {
  dot: string;
  chip: string;
  text: string;
} {
  const c = category.toLowerCase();
  if (c.includes('meeting')) {
    return {
      dot: 'bg-[#22D3EE]',
      chip: 'bg-cyan-500/15 border-cyan-400/35 text-cyan-200',
      text: 'text-cyan-300',
    };
  }
  if (c.includes('reminder')) {
    return {
      dot: 'bg-amber-400',
      chip: 'bg-amber-500/15 border-amber-400/35 text-amber-200',
      text: 'text-amber-300',
    };
  }
  if (c.includes('deadline')) {
    return {
      dot: 'bg-rose-400',
      chip: 'bg-rose-500/15 border-rose-400/35 text-rose-200',
      text: 'text-rose-300',
    };
  }
  if (c.includes('briefing')) {
    return {
      dot: 'bg-emerald-400',
      chip: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200',
      text: 'text-emerald-300',
    };
  }
  return {
    dot: 'bg-violet-400',
    chip: 'bg-violet-500/15 border-violet-400/35 text-violet-200',
    text: 'text-violet-300',
  };
}

function recordOccursOnDate(
  rec: WorkspaceRecord,
  date: Date,
  today: { year: number; month: number; day: number }
): { matches: boolean; recurring: boolean } {
  const s = rec.schedule.trim();
  if (!s || /^unscheduled$/i.test(s)) return { matches: false, recurring: false };
  const lower = s.toLowerCase();

  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();

  // Explicit ISO date (YYYY-MM-DD)
  const isoMatch = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    return {
      matches:
        y === Number(isoMatch[1]) &&
        m === Number(isoMatch[2]) - 1 &&
        d === Number(isoMatch[3]),
      recurring: false,
    };
  }

  // Relative "Today"
  if (/\btoday\b/.test(lower)) {
    return {
      matches: y === today.year && m === today.month && d === today.day,
      recurring: false,
    };
  }

  // Relative "Tomorrow"
  if (/\btomorrow\b/.test(lower)) {
    const tmr = new Date(today.year, today.month, today.day + 1);
    return {
      matches:
        y === tmr.getFullYear() &&
        m === tmr.getMonth() &&
        d === tmr.getDate(),
      recurring: false,
    };
  }

  // Daily recurring
  if (/\bdaily\b|\bevery day\b/.test(lower)) {
    return { matches: true, recurring: true };
  }

  // Weekday match (e.g., "Monday", "Fridays", "Weekly · Mondays")
  for (let i = 0; i < FULL_WEEKDAYS.length; i++) {
    if (new RegExp(`\\b${FULL_WEEKDAYS[i]}s?\\b`).test(lower)) {
      return { matches: date.getDay() === i, recurring: true };
    }
  }

  // Month/Day match (e.g., "Dec 28" or "Dec 28, 2026")
  const mdMatch = lower.match(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:,\s*(\d{4}))?\b/
  );
  if (mdMatch) {
    const targetMonth = MONTH_MAP[mdMatch[1].slice(0, 3)];
    const targetDay = Number(mdMatch[2]);
    const targetYear = mdMatch[3] ? Number(mdMatch[3]) : today.year;
    return {
      matches: y === targetYear && m === targetMonth && d === targetDay,
      recurring: false,
    };
  }

  return { matches: false, recurring: false };
}

interface DayEntry {
  record: WorkspaceRecord;
  recurring: boolean;
  timeLabel: string | null;
}

export function ElFabriXCalendarView({
  records,
  onQuickAddForDate,
  onSelectRecord,
}: ElFabriXCalendarViewProps) {
  const today = useMemo(() => getManilaTodayParts(), []);
  const todayIso = toIsoKey(today.year, today.month, today.day);

  const [viewYear, setViewYear] = useState(today.year);
  const [viewMonth, setViewMonth] = useState(today.month);
  const [selectedIso, setSelectedIso] = useState(todayIso);

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        month: 'long',
        year: 'numeric',
      }).format(new Date(viewYear, viewMonth, 1)),
    [viewYear, viewMonth]
  );

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();
    const totalCells = Math.ceil((firstDayOfWeek + daysInMonth) / 7) * 7;

    const cells: {
      date: Date;
      iso: string;
      inCurrentMonth: boolean;
      entries: DayEntry[];
    }[] = [];

    for (let i = 0; i < totalCells; i++) {
      let cellYear = viewYear;
      let cellMonth = viewMonth;
      let cellDay = i - firstDayOfWeek + 1;
      let inCurrentMonth = true;

      if (cellDay <= 0) {
        inCurrentMonth = false;
        cellMonth = viewMonth - 1;
        if (cellMonth < 0) {
          cellMonth = 11;
          cellYear = viewYear - 1;
        }
        cellDay = daysInPrevMonth + cellDay;
      } else if (cellDay > daysInMonth) {
        inCurrentMonth = false;
        cellMonth = viewMonth + 1;
        if (cellMonth > 11) {
          cellMonth = 0;
          cellYear = viewYear + 1;
        }
        cellDay = cellDay - daysInMonth;
      }

      const date = new Date(cellYear, cellMonth, cellDay);
      const iso = toIsoKey(cellYear, cellMonth, cellDay);
      const entries: DayEntry[] = [];

      for (const rec of records) {
        const res = recordOccursOnDate(rec, date, today);
        if (res.matches) {
          entries.push({
            record: rec,
            recurring: res.recurring,
            timeLabel: extractTimeLabel(rec.schedule),
          });
        }
      }

      cells.push({ date, iso, inCurrentMonth, entries });
    }

    return cells;
  }, [viewYear, viewMonth, records, today]);

  const selectedDate = useMemo(() => {
    const [y, m, d] = selectedIso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }, [selectedIso]);

  const selectedLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).format(selectedDate),
    [selectedDate]
  );

  const selectedEntries = useMemo(() => {
    const entries: DayEntry[] = [];
    for (const rec of records) {
      const res = recordOccursOnDate(rec, selectedDate, today);
      if (res.matches) {
        entries.push({
          record: rec,
          recurring: res.recurring,
          timeLabel: extractTimeLabel(rec.schedule),
        });
      }
    }
    return entries;
  }, [records, selectedDate, today]);

  const scheduledMonthCount = useMemo(() => {
    return calendarCells
      .filter((c) => c.inCurrentMonth)
      .reduce((sum, c) => sum + c.entries.length, 0);
  }, [calendarCells]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setViewYear(today.year);
    setViewMonth(today.month);
    setSelectedIso(todayIso);
  };

  return (
    <section className="rounded-2xl border border-slate-700/60 bg-[#141E33] p-5 space-y-4">
      {/* Calendar Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
            <CalendarDays className="w-4.5 h-4.5 text-[#22D3EE]" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#E5E7EB]">
              Schedule Calendar
            </h2>
            <p className="text-[11px] font-mono text-slate-400">
              Asia/Manila · {monthLabel} · {scheduledMonthCount} scheduled slot
              {scheduledMonthCount === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-700 bg-[#0B1220] p-0.5">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Previous month"
              className="p-1.5 rounded-md text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-xs font-semibold text-[#E5E7EB] min-w-[122px] text-center">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Next month"
              className="p-1.5 rounded-md text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={goToday}
            className="h-8 px-3 rounded-lg border border-slate-700 bg-[#0B1220] text-xs font-medium text-slate-200 hover:border-[#22D3EE] transition-colors"
          >
            Today
          </button>

          <button
            type="button"
            onClick={() => onQuickAddForDate(selectedIso)}
            className="h-8 px-3 rounded-lg bg-[#22D3EE] text-slate-950 text-xs font-semibold hover:brightness-110 inline-flex items-center gap-1 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Event</span>
          </button>
        </div>
      </div>

      {/* Calendar Body + Day Agenda */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4">
        {/* Month Grid */}
        <div className="rounded-xl border border-slate-700/60 bg-[#0B1220] overflow-hidden">
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 border-b border-slate-700/60 bg-[#10192b]">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="py-2 text-center text-[11px] font-mono uppercase tracking-wider text-slate-400"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Day Cells */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-800/80">
            {calendarCells.map((cell) => {
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedIso;
              const visibleEntries = cell.entries.slice(0, 2);
              const overflowCount = cell.entries.length - visibleEntries.length;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedIso(cell.iso)}
                  aria-label={`Select ${cell.iso}${
                    cell.entries.length
                      ? `, ${cell.entries.length} event${
                          cell.entries.length === 1 ? '' : 's'
                        }`
                      : ''
                  }`}
                  className={`min-h-[82px] sm:min-h-[96px] p-1.5 sm:p-2 text-left flex flex-col gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#22D3EE] ${
                    isSelected
                      ? 'bg-cyan-500/12 ring-1 ring-inset ring-[#22D3EE]/70'
                      : cell.inCurrentMonth
                      ? 'hover:bg-white/[0.03]'
                      : 'bg-slate-950/45 text-slate-600 hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-mono leading-none flex items-center justify-center w-6 h-6 rounded-full ${
                        isToday
                          ? 'bg-[#22D3EE] text-slate-950 font-bold'
                          : isSelected
                          ? 'text-[#22D3EE] font-semibold'
                          : cell.inCurrentMonth
                          ? 'text-slate-200'
                          : 'text-slate-600'
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>

                    {cell.entries.length > 0 && (
                      <span className="sm:hidden w-1.5 h-1.5 rounded-full bg-[#22D3EE]" />
                    )}
                  </div>

                  {/* Event chips (hidden labels on tiny screens, dots shown) */}
                  <div className="hidden sm:flex flex-col gap-1 w-full overflow-hidden">
                    {visibleEntries.map((entry) => {
                      const st = categoryStyle(entry.record.category);
                      return (
                        <div
                          key={`${cell.iso}-${entry.record.id}`}
                          className={`rounded border px-1.5 py-0.5 text-[10px] leading-tight truncate flex items-center gap-1 ${st.chip}`}
                          title={`${entry.record.title} (${entry.record.schedule})`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`} />
                          <span className="truncate">
                            {entry.timeLabel ? `${entry.timeLabel} ` : ''}
                            {entry.record.title}
                          </span>
                        </div>
                      );
                    })}
                    {overflowCount > 0 && (
                      <span className="text-[10px] font-mono text-slate-400 px-1">
                        +{overflowCount} more
                      </span>
                    )}
                  </div>

                  {/* Compact mobile dots */}
                  {cell.entries.length > 0 && (
                    <div className="flex sm:hidden flex-wrap gap-1 mt-auto">
                      {cell.entries.slice(0, 3).map((entry) => (
                        <span
                          key={`${cell.iso}-dot-${entry.record.id}`}
                          className={`w-1.5 h-1.5 rounded-full ${
                            categoryStyle(entry.record.category).dot
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Agenda */}
        <aside className="rounded-xl border border-slate-700/60 bg-[#0B1220] p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-[#22D3EE]">
                {selectedIso === todayIso ? 'Today · Agenda' : 'Selected Day'}
              </p>
              <h3 className="text-sm font-semibold text-[#E5E7EB] mt-0.5">
                {selectedLabel}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onQuickAddForDate(selectedIso)}
              className="p-1.5 rounded-lg border border-slate-700 bg-[#141E33] text-[#22D3EE] hover:border-[#22D3EE] transition-colors shrink-0"
              aria-label={`Add event on ${selectedIso}`}
              title={`Add event on ${selectedIso}`}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[420px] pr-0.5">
            {selectedEntries.length === 0 ? (
              <div className="py-10 text-center space-y-2.5">
                <p className="text-xs text-slate-400">
                  No events scheduled for this date.
                </p>
                <button
                  type="button"
                  onClick={() => onQuickAddForDate(selectedIso)}
                  className="px-3 py-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/10 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Schedule Item
                </button>
              </div>
            ) : (
              selectedEntries.map(({ record, recurring, timeLabel }) => {
                const st = categoryStyle(record.category);
                return (
                  <div
                    key={record.id}
                    className="rounded-lg border border-slate-700/60 bg-[#141E33] p-3 space-y-1.5 hover:border-cyan-400/40 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectRecord?.(record)}
                        className="text-left text-xs font-semibold text-white hover:text-[#22D3EE] transition-colors"
                      >
                        {record.title}
                      </button>
                      <span
                        className={`text-[10px] font-mono shrink-0 ${st.text}`}
                      >
                        {record.category}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        {recurring ? (
                          <Repeat className="w-3 h-3 text-emerald-300" />
                        ) : (
                          <Clock className="w-3 h-3 text-[#22D3EE]" />
                        )}
                        {timeLabel ?? record.schedule}
                      </span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <Users className="w-3 h-3 text-slate-500" />
                        {record.target}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {record.detail}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Category Legend */}
          <div className="border-t border-slate-800 pt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[10px] text-slate-400">
            {[
              { label: 'Meeting', dot: 'bg-[#22D3EE]' },
              { label: 'Reminder', dot: 'bg-amber-400' },
              { label: 'Deadline', dot: 'bg-rose-400' },
              { label: 'Briefing', dot: 'bg-emerald-400' },
              { label: 'Personal', dot: 'bg-violet-400' },
            ].map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                {item.label}
              </span>
            ))}
          </div>
        </aside>
      </div>
    </section>
  );
}
