import type { HistoryEntry } from './storage';

export interface TotalsSummary {
  quintals: number;
  liters: number;
  count: number;
}

export interface MilkTypeTotal {
  milkLabel: string;
  quintals: number;
  liters: number;
  count: number;
}

export interface DayGroup {
  dayKey: string; // YYYY-MM-DD
  dayLabel: string; // e.g. "gio 03/12/2026"
  totals: TotalsSummary;
  entries: HistoryEntry[];
}

export interface WeekGroup {
  weekKey: string; // YYYY-MM-DD (Monday)
  weekLabel: string; // e.g. "30 nov – 6 dic 2026"
  totals: TotalsSummary;
  days: DayGroup[];
}

export function getEntryDate(entry: HistoryEntry): Date {
  if (entry.createdAtIso) {
    const parsed = new Date(entry.createdAtIso);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const ts = Number(entry.id.split('-')[0]);
  if (Number.isFinite(ts) && ts > 0) {
    return new Date(ts);
  }
  return new Date();
}

export function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toMonthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1, 1);
  const label = date.toLocaleDateString('it-IT', {
    month: 'long',
    year: 'numeric',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function getMondayOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function formatWeekLabel(monday: Date): string {
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const sameMonth = monday.getMonth() === sunday.getMonth();
  const sameYear = monday.getFullYear() === sunday.getFullYear();

  const startStr = monday.toLocaleDateString('it-IT', {
    day: 'numeric',
    month: sameMonth ? undefined : 'short',
    year: sameYear ? undefined : 'numeric',
  });
  const endStr = sunday.toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `${startStr} – ${endStr}`;
}

export function formatEntryDateTime(entry: HistoryEntry): string {
  const date = getEntryDate(entry);
  return date.toLocaleString('it-IT', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatEntryTime(entry: HistoryEntry): string {
  const date = getEntryDate(entry);
  return date.toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function computeTotals(entries: HistoryEntry[]): TotalsSummary {
  return entries.reduce(
    (acc, item) => ({
      quintals: acc.quintals + item.quintals,
      liters: acc.liters + item.liters,
      count: acc.count + 1,
    }),
    { quintals: 0, liters: 0, count: 0 }
  );
}

export function groupHistoryByWeekAndDay(
  entries: HistoryEntry[]
): WeekGroup[] {
  const sorted = [...entries].sort(
    (a, b) => getEntryDate(b).getTime() - getEntryDate(a).getTime()
  );

  const weekMap = new Map<
    string,
    { monday: Date; entries: HistoryEntry[]; dayMap: Map<string, { date: Date; entries: HistoryEntry[] }> }
  >();

  for (const entry of sorted) {
    const date = getEntryDate(entry);
    const monday = getMondayOfWeek(date);
    const weekKey = toDayKey(monday);
    const dayKey = toDayKey(date);

    let weekBucket = weekMap.get(weekKey);
    if (!weekBucket) {
      weekBucket = { monday, entries: [], dayMap: new Map() };
      weekMap.set(weekKey, weekBucket);
    }
    weekBucket.entries.push(entry);

    let dayBucket = weekBucket.dayMap.get(dayKey);
    if (!dayBucket) {
      dayBucket = { date, entries: [] };
      weekBucket.dayMap.set(dayKey, dayBucket);
    }
    dayBucket.entries.push(entry);
  }

  return Array.from(weekMap.entries()).map(([weekKey, weekBucket]) => {
    const days: DayGroup[] = Array.from(weekBucket.dayMap.entries()).map(
      ([dayKey, dayBucket]) => {
        const dayLabelRaw = dayBucket.date.toLocaleDateString('it-IT', {
          weekday: 'short',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });
        const dayLabel =
          dayLabelRaw.charAt(0).toUpperCase() + dayLabelRaw.slice(1);
        return {
          dayKey,
          dayLabel,
          totals: computeTotals(dayBucket.entries),
          entries: dayBucket.entries,
        };
      }
    );

    return {
      weekKey,
      weekLabel: formatWeekLabel(weekBucket.monday),
      totals: computeTotals(weekBucket.entries),
      days,
    };
  });
}

export function getAvailableMonths(entries: HistoryEntry[]): string[] {
  const set = new Set<string>([toMonthKey(new Date())]);
  for (const entry of entries) {
    set.add(toMonthKey(getEntryDate(entry)));
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function filterEntriesByMonth(
  entries: HistoryEntry[],
  monthKey: string
): HistoryEntry[] {
  return entries.filter(
    (entry) => toMonthKey(getEntryDate(entry)) === monthKey
  );
}

export function sanitizeFilenamePart(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function computeTotalsByMilkType(
  entries: HistoryEntry[]
): MilkTypeTotal[] {
  const map = new Map<string, MilkTypeTotal>();
  for (const item of entries) {
    const existing = map.get(item.milkLabel);
    if (existing) {
      existing.quintals += item.quintals;
      existing.liters += item.liters;
      existing.count += 1;
    } else {
      map.set(item.milkLabel, {
        milkLabel: item.milkLabel,
        quintals: item.quintals,
        liters: item.liters,
        count: 1,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    a.milkLabel.localeCompare(b.milkLabel, 'it')
  );
}

export function getAvailableMilkTypes(entries: HistoryEntry[]): string[] {
  const set = new Set<string>();
  for (const entry of entries) {
    set.add(entry.milkLabel);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'it'));
}
