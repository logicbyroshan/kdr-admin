import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  X,
} from 'lucide-react';
import { KDRSelect } from './FormControls';

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string; // ISO string
  category: 'mail_scheduled' | 'mail_followup' | 'mail_campaign' | 'km_review' | 'km_offer';
  subtitle?: string;
  onClick?: () => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function parseIsoOrNull(val?: string | null): Date | null {
  if (!val) return null;
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

interface KDRDateTimePickerProps {
  label?: string;
  value?: string | null; // UTC ISO string
  onChange: (isoUtc: string | null) => void;
  minDate?: Date;
  maxDate?: Date;
  disablePast?: boolean;
  includeTime?: boolean;
  use24Hour?: boolean;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  required?: boolean;
  uiSize?: 'xs' | 'sm' | 'md';
}

export const KDRDateTimePicker: React.FC<KDRDateTimePickerProps> = ({
  label,
  value,
  onChange,
  minDate,
  maxDate,
  disablePast = false,
  includeTime = true,
  use24Hour = false,
  placeholder = 'Select date & time...',
  disabled = false,
  error,
  required = false,
  uiSize = 'md',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const parsed = useMemo(() => parseIsoOrNull(value), [value]);

  const [open, setOpen] = useState(false);
  const [popPos, setPopPos] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });
  const [viewDate, setViewDate] = useState<Date>(() => parsed || new Date());
  const [selectedDay, setSelectedDay] = useState<Date | null>(() => parsed);
  const [hours24, setHours24] = useState<number>(() => (parsed ? parsed.getHours() : 10));
  const [minutes, setMinutes] = useState<number>(() => (parsed ? parsed.getMinutes() : 0));

  useEffect(() => {
    if (parsed) {
      setSelectedDay(parsed);
      setViewDate(parsed);
      setHours24(parsed.getHours());
      setMinutes(parsed.getMinutes());
    } else {
      setSelectedDay(null);
    }
  }, [value, parsed]);

  const recalcPopPos = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 320 && spaceAbove > spaceBelow;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - 322);
    const top = openUp ? Math.max(8, rect.top - 6) : rect.bottom + 6;
    setPopPos({ top, left, openUp });
  };

  useEffect(() => {
    if (!open) return;
    recalcPopPos();
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (target?.closest('[data-kdr-portal="select"]')) return;
      if (containerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('resize', recalcPopPos);
    window.addEventListener('scroll', recalcPopPos, true);
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', recalcPopPos);
      window.removeEventListener('scroll', recalcPopPos, true);
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const effectiveMin = useMemo(() => {
    if (minDate) return startOfDay(minDate);
    if (disablePast) return startOfDay(new Date());
    return null;
  }, [minDate, disablePast]);

  const commitDate = (day: Date, h24: number, min: number) => {
    const dt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), includeTime ? h24 : 9, includeTime ? min : 0, 0);
    if (disablePast && dt.getTime() < Date.now() - 60000) {
      // Snap time forward if picking today in past-restricted mode
      const soon = new Date(Date.now() + 15 * 60000);
      setHours24(soon.getHours());
      setMinutes(soon.getMinutes());
      onChange(soon.toISOString());
      return;
    }
    onChange(dt.toISOString());
  };

  const daysGrid = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ date: Date; inMonth: boolean }> = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      cells.push({ date: new Date(year, month, -i), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ date: new Date(year, month, d), inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const nextDay = cells.length - (startOffset + daysInMonth) + 1;
      cells.push({ date: new Date(year, month + 1, nextDay), inMonth: false });
    }
    return cells;
  }, [viewDate]);

  const isDisabledDay = (d: Date) => {
    const s = startOfDay(d).getTime();
    if (effectiveMin && s < effectiveMin.getTime()) return true;
    if (maxDate && s > startOfDay(maxDate).getTime()) return true;
    return false;
  };

  const formattedDisplay = useMemo(() => {
    if (!parsed) return '';
    return includeTime
      ? parsed.toLocaleString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: !use24Hour,
        })
      : parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }, [parsed, includeTime, use24Hour]);

  const periodAmPm = hours24 >= 12 ? 'PM' : 'AM';
  const displayHour12 = hours24 % 12 === 0 ? 12 : hours24 % 12;

  return (
    <div ref={containerRef} className="relative text-sm">
      {label && (
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          {label} {required && <span className="text-rose-600">*</span>}
        </label>
      )}
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          className={`flex-1 ${
            uiSize === 'xs' ? 'h-7 px-2.5 text-xs' : uiSize === 'sm' ? 'h-8 px-3 text-sm' : 'h-9 px-3 text-sm'
          } flex items-center justify-between gap-2 rounded-md border bg-white text-left transition-colors ${
            error
              ? 'border-rose-400 focus:ring-2 focus:ring-rose-200'
              : 'border-slate-300 hover:border-slate-400 focus:border-[#0062E3] focus:outline-none'
          } ${disabled ? 'opacity-50 cursor-not-allowed bg-slate-100' : ''}`}
        >
          <span className="inline-flex items-center gap-2 truncate">
            <CalendarIcon className="w-3.5 h-3.5 text-[#0062E3] shrink-0" />
            <span className={formattedDisplay ? 'text-slate-900 font-medium' : 'text-slate-400'}>
              {formattedDisplay || placeholder}
            </span>
          </span>
          {parsed && !disabled && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onChange(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.stopPropagation();
                  onChange(null);
                }
              }}
              className="p-0.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              title="Clear selection"
            >
              <X className="w-3 h-3" />
            </span>
          )}
        </button>
      </div>
      {error && <p className="text-xs text-rose-600 mt-1">{error}</p>}

      {open &&
        !disabled &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            data-kdr-portal="calendar"
            style={{
              position: 'fixed',
              top: popPos.top,
              left: popPos.left,
              transform: popPos.openUp ? 'translateY(-100%)' : undefined,
            }}
            className="z-[110] w-[310px] rounded-lg border border-slate-200 bg-white shadow-xl shadow-slate-900/12 p-3 space-y-3"
          >
            {/* Month / Year Controls */}
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1))}
                className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600"
                aria-label="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5">
                <KDRSelect
                  uiSize="xs"
                  searchable={false}
                  containerClassName="w-[104px]"
                  value={String(viewDate.getMonth())}
                  onValueChange={(val) =>
                    setViewDate(new Date(viewDate.getFullYear(), Number(val), 1))
                  }
                >
                  {MONTHS.map((m, i) => (
                    <option key={m} value={String(i)}>
                      {m}
                    </option>
                  ))}
                </KDRSelect>
                <KDRSelect
                  uiSize="xs"
                  searchable={false}
                  containerClassName="w-[74px]"
                  value={String(viewDate.getFullYear())}
                  onValueChange={(val) =>
                    setViewDate(new Date(Number(val), viewDate.getMonth(), 1))
                  }
                >
                  {Array.from({ length: 10 }, (_, idx) => new Date().getFullYear() - 2 + idx).map(
                    (yr) => (
                      <option key={yr} value={String(yr)}>
                        {yr}
                      </option>
                    )
                  )}
                </KDRSelect>
              </div>

              <button
                type="button"
                onClick={() => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1))}
                className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600"
                aria-label="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday Headers */}
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400">
              {WEEKDAYS.map((w) => (
                <div key={w}>{w}</div>
              ))}
            </div>

            {/* Day Cells */}
            <div className="grid grid-cols-7 gap-1">
              {daysGrid.map(({ date, inMonth }, idx) => {
                const isSelected = Boolean(selectedDay && sameDay(date, selectedDay));
                const isToday = sameDay(date, new Date());
                const dayDisabled = isDisabledDay(date);
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={dayDisabled}
                    onClick={() => {
                      setSelectedDay(date);
                      commitDate(date, hours24, minutes);
                    }}
                    className={`h-8 rounded-md text-xs transition-colors flex items-center justify-center ${
                      dayDisabled
                        ? 'text-slate-300 cursor-not-allowed'
                        : isSelected
                        ? 'bg-[#0062E3] text-white font-semibold'
                        : isToday
                        ? 'border border-[#0062E3] text-[#0062E3] font-semibold hover:bg-blue-50'
                        : inMonth
                        ? 'text-slate-800 hover:bg-slate-100'
                        : 'text-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>

            {/* Time Picker Row */}
            {includeTime && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  <Clock className="w-3.5 h-3.5 text-slate-400" /> Time
                </span>
                <div className="flex items-center gap-1">
                  <KDRSelect
                    uiSize="xs"
                    searchable={false}
                    containerClassName="w-[58px]"
                    className="font-mono"
                    value={String(use24Hour ? hours24 : displayHour12)}
                    onValueChange={(v) => {
                      const val = Number(v);
                      let nextH = val;
                      if (!use24Hour) {
                        nextH =
                          periodAmPm === 'PM'
                            ? val === 12
                              ? 12
                              : val + 12
                            : val === 12
                            ? 0
                            : val;
                      }
                      setHours24(nextH);
                      if (selectedDay) commitDate(selectedDay, nextH, minutes);
                    }}
                  >
                    {(use24Hour
                      ? Array.from({ length: 24 }, (_, i) => i)
                      : Array.from({ length: 12 }, (_, i) => i + 1)
                    ).map((h) => (
                      <option key={h} value={String(h)}>
                        {String(h).padStart(2, '0')}
                      </option>
                    ))}
                  </KDRSelect>
                  <span className="text-slate-400 font-mono text-xs">:</span>
                  <KDRSelect
                    uiSize="xs"
                    searchable={false}
                    containerClassName="w-[58px]"
                    className="font-mono"
                    value={String(minutes)}
                    onValueChange={(v) => {
                      const m = Number(v);
                      setMinutes(m);
                      if (selectedDay) commitDate(selectedDay, hours24, m);
                    }}
                  >
                    {[0, 5, 10, 15, 20, 30, 40, 45, 50, 55].map((m) => (
                      <option key={m} value={String(m)}>
                        {String(m).padStart(2, '0')}
                      </option>
                    ))}
                  </KDRSelect>
                  {!use24Hour && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextH = hours24 >= 12 ? hours24 - 12 : hours24 + 12;
                        setHours24(nextH);
                        if (selectedDay) commitDate(selectedDay, nextH, minutes);
                      }}
                      className="h-7 px-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                    >
                      {periodAmPm}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Footer Shortcuts */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  const today = new Date();
                  setViewDate(today);
                  setSelectedDay(today);
                  commitDate(today, hours24, minutes);
                }}
                className="text-[#0062E3] font-medium hover:underline"
              >
                Today
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onChange(null);
                    setSelectedDay(null);
                    setOpen(false);
                  }}
                  className="text-slate-500 hover:text-slate-800"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-2.5 py-1 rounded-md bg-[#0062E3] hover:bg-[#0050BA] text-white font-medium"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export const KDRDatePicker: React.FC<{
  label?: string;
  value?: string;
  onChange: (yyyyMmDd: string) => void;
  placeholder?: string;
  disabled?: boolean;
  uiSize?: 'xs' | 'sm' | 'md';
}> = ({ label, value, onChange, placeholder = 'Select date...', disabled, uiSize = 'sm' }) => (
  <KDRDateTimePicker
    label={label}
    includeTime={false}
    placeholder={placeholder}
    disabled={disabled}
    uiSize={uiSize}
    value={value ? `${value}T09:00:00` : null}
    onChange={(iso) => {
      if (!iso) {
        onChange('');
        return;
      }
      const d = new Date(iso);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      onChange(`${y}-${m}-${day}`);
    }}
  />
);

interface KDRCalendarViewProps {
  title: string;
  events: CalendarEventItem[];
  emptyMessage?: string;
}

const CAT_BADGE: Record<CalendarEventItem['category'], string> = {
  mail_scheduled: 'bg-blue-50 text-[#0062E3] border-blue-200',
  mail_followup: 'bg-amber-50 text-amber-800 border-amber-200',
  mail_campaign: 'bg-violet-50 text-violet-800 border-violet-200',
  km_review: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  km_offer: 'bg-rose-50 text-rose-800 border-rose-200',
};

export const KDRCalendarView: React.FC<KDRCalendarViewProps> = ({
  title,
  events,
  emptyMessage = 'No scheduled events or deadlines in this period.',
}) => {
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day' | 'agenda'>('month');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());

  const parsedEvents = useMemo(
    () =>
      events
        .map((ev) => ({ ...ev, parsedDate: parseIsoOrNull(ev.date) }))
        .filter((ev): ev is CalendarEventItem & { parsedDate: Date } => ev.parsedDate !== null)
        .sort((a, b) => a.parsedDate.getTime() - b.parsedDate.getTime()),
    [events]
  );

  const monthCells = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Date[] = [];
    for (let i = startOffset - 1; i >= 0; i--) cells.push(new Date(year, month, -i));
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    while (cells.length % 7 !== 0) {
      const nextDay = cells.length - (startOffset + daysInMonth) + 1;
      cells.push(new Date(year, month + 1, nextDay));
    }
    return cells;
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const start = new Date(cursorDate);
    start.setDate(cursorDate.getDate() - cursorDate.getDay());
    return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [cursorDate]);

  const stepCursor = (delta: number) => {
    if (viewMode === 'month') {
      setCursorDate(new Date(cursorDate.getFullYear(), cursorDate.getMonth() + delta, 1));
    } else if (viewMode === 'week') {
      setCursorDate(new Date(cursorDate.getFullYear(), cursorDate.getMonth(), cursorDate.getDate() + delta * 7));
    } else {
      setCursorDate(new Date(cursorDate.getFullYear(), cursorDate.getMonth(), cursorDate.getDate() + delta));
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden text-xs">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous calendar period" onClick={() => stepCursor(-1)} className="p-2 rounded border border-slate-200 bg-white hover:bg-slate-50">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => setCursorDate(new Date())} className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 font-medium">
              Today
            </button>
            <button type="button" aria-label="Next calendar period" onClick={() => stepCursor(1)} className="p-2 rounded border border-slate-200 bg-white hover:bg-slate-50">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <span className="font-semibold text-slate-800">
            {MONTHS[cursorDate.getMonth()]} {cursorDate.getFullYear()}
          </span>
        </div>

        <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
          {(['month', 'week', 'day', 'agenda'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={`px-2.5 py-1 rounded text-xs font-medium capitalize ${
                viewMode === m ? 'bg-[#0062E3] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {viewMode === 'month' && (
        <div className="overflow-x-auto">
          <div className="min-w-[640px]">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 text-center py-1.5">
              {WEEKDAYS.map((w) => <div key={w}>{w}</div>)}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
              {monthCells.map((day, idx) => {
                const dayEvents = parsedEvents.filter((ev) => sameDay(ev.parsedDate, day));
                const inMonth = day.getMonth() === cursorDate.getMonth();
                const isToday = sameDay(day, new Date());
                return (
                  <div key={idx} className={`min-h-[82px] min-w-0 p-1.5 ${inMonth ? 'bg-white' : 'bg-slate-50/60'}`}>
                    <div className={`text-xs mb-1 font-semibold ${isToday ? 'text-[#0062E3]' : inMonth ? 'text-slate-700' : 'text-slate-400'}`}>
                      {day.getDate()}
                    </div>
                    <div className="space-y-1">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={ev.onClick}
                          className={`w-full text-left px-1.5 py-0.5 rounded border text-xs truncate block ${CAT_BADGE[ev.category]}`}
                        >
                          {ev.title}
                        </button>
                      ))}
                      {dayEvents.length > 3 && (
                        <div className="text-xs text-slate-400 px-1">+{dayEvents.length - 3} more</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {viewMode === 'week' && (
        <div className="overflow-x-auto">
          <div className="grid grid-cols-1 md:grid-cols-7 min-w-[640px] divide-y md:divide-y-0 md:divide-x divide-slate-200">
            {weekDays.map((day, i) => {
              const dayEvents = parsedEvents.filter((ev) => sameDay(ev.parsedDate, day));
              return (
                <div key={i} className="min-h-[180px] min-w-0 p-2 space-y-2">
                  <div className={`text-xs font-semibold pb-1 border-b border-slate-100 ${sameDay(day, new Date()) ? 'text-[#0062E3]' : 'text-slate-700'}`}>
                    {WEEKDAYS[day.getDay()]} {day.getDate()}
                  </div>
                  {dayEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={ev.onClick}
                      className={`w-full text-left p-1.5 rounded border text-xs ${CAT_BADGE[ev.category]}`}
                    >
                      <div className="font-semibold truncate">{ev.title}</div>
                      <div className="text-xs opacity-80">
                        {ev.parsedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'day' && (
        <div className="p-4 space-y-2">
          <div className="font-semibold text-slate-800">{cursorDate.toDateString()}</div>
          {parsedEvents.filter((ev) => sameDay(ev.parsedDate, cursorDate)).length === 0 ? (
            <p className="text-slate-500 py-4">{emptyMessage}</p>
          ) : (
            parsedEvents
              .filter((ev) => sameDay(ev.parsedDate, cursorDate))
              .map((ev) => (
                <div
                  key={ev.id}
                  onClick={ev.onClick}
                  className={`p-3 rounded-lg border flex items-center justify-between gap-2 cursor-pointer ${CAT_BADGE[ev.category]}`}
                >
                  <div>
                    <div className="font-semibold">{ev.title}</div>
                    {ev.subtitle && <div className="text-xs opacity-85">{ev.subtitle}</div>}
                  </div>
                  <span className="font-mono text-xs">
                    {ev.parsedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))
          )}
        </div>
      )}

      {viewMode === 'agenda' && (
        <div className="divide-y divide-slate-100">
          {parsedEvents.length === 0 ? (
            <div className="p-6 text-center text-slate-500">{emptyMessage}</div>
          ) : (
            parsedEvents.map((ev) => (
              <div
                key={ev.id}
                onClick={ev.onClick}
                className="p-3 hover:bg-slate-50 flex flex-wrap items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`px-2 py-0.5 rounded border text-xs font-semibold capitalize ${CAT_BADGE[ev.category]}`}>
                    {ev.category.replace('_', ' ')}
                  </span>
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{ev.title}</div>
                    {ev.subtitle && <div className="text-xs text-slate-500 truncate">{ev.subtitle}</div>}
                  </div>
                </div>
                <span className="font-mono text-xs text-slate-500 whitespace-nowrap">
                  {ev.parsedDate.toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
