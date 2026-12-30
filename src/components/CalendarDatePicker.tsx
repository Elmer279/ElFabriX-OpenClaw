import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';

interface CalendarDatePickerProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  allowManualInput?: boolean;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function parseDateValue(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const parsed = new Date(year, month, day);
    if (
      parsed.getFullYear() === year &&
      parsed.getMonth() === month &&
      parsed.getDate() === day
    ) {
      return parsed;
    }
    return null;
  }

  const fallback = new Date(trimmed);
  if (Number.isNaN(fallback.getTime())) return null;
  return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
}

function formatDisplayDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = SHORT_MONTHS[date.getMonth()];
  return `${day} ${month} ${date.getFullYear()}`;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function CalendarDatePicker({
  value,
  onChange,
  id,
  placeholder = 'Select target date',
  className = '',
  ariaLabel = 'Select target date',
  allowManualInput = false,
}: CalendarDatePickerProps) {
  const selectedDate = useMemo(() => parseDateValue(value), [value]);
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const [open, setOpen] = useState(false);
  const [manualText, setManualText] = useState(value);
  const [viewYear, setViewYear] = useState(() => (selectedDate ?? today).getFullYear());
  const [viewMonth, setViewMonth] = useState(() => (selectedDate ?? today).getMonth());
  const [position, setPosition] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 288,
  });

  const anchorRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setManualText(value);
  }, [value]);

  useEffect(() => {
    if (open) {
      const anchor = selectedDate ?? today;
      setViewYear(anchor.getFullYear());
      setViewMonth(anchor.getMonth());
    }
  }, [open, selectedDate, today]);

  useLayoutEffect(() => {
    const anchorEl = anchorRef.current ?? triggerRef.current;
    if (!open || !anchorEl) return;

    const updatePosition = () => {
      const currentEl = anchorRef.current ?? triggerRef.current;
      if (!currentEl) return;
      const rect = currentEl.getBoundingClientRect();
      const popoverWidth = 288;
      const popoverHeight = 326;
      const margin = 8;

      let left = rect.left;
      if (left + popoverWidth > window.innerWidth - margin) {
        left = Math.max(margin, rect.right - popoverWidth);
      }
      if (left < margin) left = margin;

      const spaceBelow = window.innerHeight - rect.bottom - margin;
      const top =
        spaceBelow >= popoverHeight || rect.top < popoverHeight + margin
          ? Math.min(rect.bottom + 6, Math.max(margin, window.innerHeight - popoverHeight - margin))
          : rect.top - popoverHeight - 6;

      setPosition({ top, left, width: popoverWidth });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        anchorRef.current?.contains(target) ||
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{ date: Date; inCurrentMonth: boolean }> = [];

    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
      cells.push({
        date: new Date(viewYear, viewMonth - 1, daysInPrevMonth - i),
        inCurrentMonth: false,
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        date: new Date(viewYear, viewMonth, day),
        inCurrentMonth: true,
      });
    }

    const trailing = (7 - (cells.length % 7)) % 7;
    for (let day = 1; day <= trailing; day++) {
      cells.push({
        date: new Date(viewYear, viewMonth + 1, day),
        inCurrentMonth: false,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDate = (date: Date) => {
    onChange(toIsoDate(date.getFullYear(), date.getMonth(), date.getDate()));
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleClear = (event: React.MouseEvent) => {
    event.stopPropagation();
    onChange('');
  };

  const handleManualChange = (raw: string) => {
    setManualText(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      onChange('');
      return;
    }
    const parsed = parseDateValue(trimmed);
    if (parsed && /^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      onChange(trimmed);
    }
  };

  const handleManualBlur = () => {
    const trimmed = manualText.trim();
    if (!trimmed) {
      onChange('');
      setManualText('');
      return;
    }
    const parsed = parseDateValue(trimmed);
    if (parsed) {
      const iso = toIsoDate(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
      onChange(iso);
      setManualText(iso);
    } else {
      setManualText(value);
    }
  };

  return (
    <>
      {allowManualInput ? (
        <div
          ref={anchorRef}
          className={`w-full h-10 px-2.5 rounded-lg bg-[#07122a] border inline-flex items-center justify-between gap-1.5 transition-colors focus-within:border-sky-400 ${
            open ? 'border-sky-400 ring-1 ring-sky-400/30' : 'border-white/15 hover:border-white/25'
          } ${className}`}
        >
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-label="Open calendar picker"
            aria-haspopup="dialog"
            aria-expanded={open}
            className="p-1 rounded text-sky-300 hover:bg-sky-500/15 shrink-0"
          >
            <Calendar className="w-3.5 h-3.5" />
          </button>
          <input
            id={id}
            type="text"
            maxLength={10}
            value={manualText}
            onChange={(e) => handleManualChange(e.target.value)}
            onBlur={handleManualBlur}
            placeholder={placeholder}
            aria-label={ariaLabel}
            className="w-full min-w-0 bg-transparent text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none tabular-nums"
          />
          {manualText ? (
            <button
              type="button"
              aria-label="Clear date"
              onClick={handleClear}
              className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
            >
              <X className="w-3 h-3" />
            </button>
          ) : null}
        </div>
      ) : (
        <button
          ref={triggerRef}
          id={id}
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={ariaLabel}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={`w-full h-10 px-3 rounded-lg bg-[#07122a] border text-left inline-flex items-center justify-between gap-2 transition-colors focus:outline-none focus:border-sky-400 ${
            open ? 'border-sky-400 ring-1 ring-sky-400/30' : 'border-white/15 hover:border-white/25'
          } ${className}`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Calendar className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <span
              className={`text-xs truncate tabular-nums ${
                selectedDate ? 'text-white font-medium' : 'text-slate-400'
              }`}
            >
              {selectedDate ? formatDisplayDate(selectedDate) : placeholder}
            </span>
          </span>
          {selectedDate ? (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear date"
              onClick={handleClear}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange('');
                }
              }}
              className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
            >
              <X className="w-3 h-3" />
            </span>
          ) : null}
        </button>
      )}

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Calendar picker"
            style={{
              top: position.top,
              left: position.left,
              width: position.width,
            }}
            className="fixed z-[120] rounded-xl bg-[#0b1836] border border-sky-400/35 shadow-2xl p-3 text-xs select-none"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-2 border-b border-white/[0.08]">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-semibold text-white tracking-tight">
                {MONTHS[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next month"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 mb-1">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="text-center text-[10px] font-medium text-slate-400 py-1"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map(({ date, inCurrentMonth }) => {
                const selected = selectedDate ? isSameDay(date, selectedDate) : false;
                const isToday = isSameDay(date, today);
                return (
                  <button
                    key={toIsoDate(date.getFullYear(), date.getMonth(), date.getDate())}
                    type="button"
                    onClick={() => handleSelectDate(date)}
                    aria-label={formatDisplayDate(date)}
                    aria-pressed={selected}
                    className={`h-8 w-full rounded-lg text-[11px] font-medium tabular-nums transition-colors ${
                      selected
                        ? 'bg-sky-500 text-white font-semibold shadow-sm'
                        : isToday
                        ? 'border border-sky-400/60 text-sky-200 hover:bg-sky-500/20'
                        : inCurrentMonth
                        ? 'text-slate-100 hover:bg-white/10'
                        : 'text-slate-500 hover:bg-white/[0.06] hover:text-slate-300'
                    }`}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 mt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-400 hover:text-white hover:bg-white/10"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => handleSelectDate(today)}
                className="px-2.5 py-1 rounded-md text-[11px] font-semibold text-sky-300 hover:text-sky-200 hover:bg-sky-500/15"
              >
                Today
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
