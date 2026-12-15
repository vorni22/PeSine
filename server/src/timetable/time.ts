const ZONE = 'Europe/Bucharest';

export interface QueryTime {
  date: string; // YYYY-MM-DD (service day)
  sec: number; // seconds since midnight
}

// Current date and time in Romania.
export function nowInRomania(): QueryTime {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    sec: Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second),
  };
}

// Parses "YYYY-MM-DDTHH:MM" (local Romanian time); missing value means now.
export function parseQueryTime(value: unknown): QueryTime | null {
  if (value === undefined || value === '') return nowInRomania();
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(String(value));
  if (!m) return null;
  const [, date, h, min] = m;
  if (Number(h) > 23 || Number(min) > 59 || Number.isNaN(Date.parse(date))) return null;
  return { date, sec: Number(h) * 3600 + Number(min) * 60 };
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// 30600 -> "08:30"; values past 24h wrap to the next day.
export function formatSec(sec: number): string {
  const s = ((Math.round(sec / 60) * 60) % 86400 + 86400) % 86400;
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
}
