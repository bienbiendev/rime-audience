/**
 * The Audience figures, worked out from the stored page views. Pure, so the dashboard's numbers can
 * be checked without a database: rows in, figures out.
 *
 * A row is one page view. A visit is one session: the rows sharing a session id. A visit counts on
 * the day and hour it starts, on the device and from the source of its first page.
 */

import type { Language } from './i18n.js';

export type Device = 'mobile' | 'desktop' | 'unknown';

export type Row = {
  page: string;
  device: string;
  referrer?: string | null;
  visitor: string;
  session: string;
  createdAt: Date | string;
};

export type Figures = { visits: number; visitors: number; pageviews: number; depth: number };

export type Stats = {
  days: number;
  /** The first and last day of the period, `YYYY-MM-DD` in the site's time zone. */
  from: string;
  to: string;
  current: Figures;
  /** `null` when the period before is older than the retention. */
  previous: Figures | null;
  /** One entry per day of the period, oldest first, beside the same day of the period before. */
  daily: {
    day: string;
    visits: number;
    previous: number;
    visitors: number;
    pageviews: number;
    depth: number;
  }[];
  devices: Record<Device, number>;
  /** Visits by weekday (Monday first) and hour. */
  hours: number[][];
  peak: { weekday: number; hour: number } | null;
  /** By views, most viewed first: views, visits that start there, and of those the ones that stop there. */
  pages: { page: string; views: number; entries: number; bounces: number }[];
  /** By visits; `null` is a visit with no referrer. */
  sources: { host: string | null; visits: number }[];
  /** The visits with a page in the last five minutes, and the page the last five of them are on. */
  live: { visits: number; pages: string[] };
  /** The panel language, from the config's `panel.language`: the page's texts follow it. */
  language: Language;
};

/** The periods the page offers, in days, and the one it opens on. The route answers no other. */
export const RANGES = [7, 30, 90];
export const DEFAULT_RANGE = 30;

const DAY = 24 * 60 * 60 * 1000;

/** `YYYY-MM-DD`, `days` days after (or before) `key`. Calendar arithmetic, so no time zone gets in. */
export const shiftDay = (key: string, days: number) =>
  new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** Where a moment falls in the site's time zone: its day, weekday (Monday = 0) and hour. */
export const clock = (timeZone: string) => {
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23'
  });
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return (date: Date | string) => {
    const parts = Object.fromEntries(
      format.formatToParts(new Date(date)).map((part) => [part.type, part.value])
    );
    return {
      day: `${parts.year}-${parts.month}-${parts.day}`,
      weekday: weekdays.indexOf(parts.weekday),
      hour: Number(parts.hour)
    };
  };
};

/** The visits of a list of rows: each session's rows, in the order they came. */
const sessionsOf = (rows: Row[]) => {
  const sessions = new Map<string, Row[]>();
  for (const row of rows) {
    const list = sessions.get(row.session) ?? [];
    list.push(row);
    sessions.set(row.session, list);
  }
  return [...sessions.values()];
};

const figuresOf = (rows: Row[]): Figures => {
  const visits = new Set(rows.map((row) => row.session)).size;
  return {
    visits,
    visitors: new Set(rows.map((row) => row.visitor)).size,
    pageviews: rows.length,
    depth: visits ? rows.length / visits : 0
  };
};

/**
 * The figures of the `days` days that end on the day `now` falls on in the time zone. The period
 * before is always worked out: the route drops it when its rows are past the retention.
 */
export function summarize(
  rows: Row[],
  { days, timeZone, now = new Date() }: { days: number; timeZone: string; now?: Date }
): Omit<Stats, 'language' | 'previous'> & { previous: Figures } {
  const at = clock(timeZone);
  const today = at(now).day;
  const sorted = [...rows].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));

  const from = shiftDay(today, 1 - days);
  const previousFrom = shiftDay(from, -days);
  const dayOf = new Map(sorted.map((row) => [row, at(row.createdAt)]));
  const current = sorted.filter(
    (row) => dayOf.get(row)!.day >= from && dayOf.get(row)!.day <= today
  );
  const previous = sorted.filter(
    (row) => dayOf.get(row)!.day >= previousFrom && dayOf.get(row)!.day < from
  );

  const sessions = sessionsOf(current);
  const previousSessions = sessionsOf(previous);

  // ---- by day
  const daily = Array.from({ length: days }, (_, i) => {
    const day = shiftDay(from, i);
    const before = shiftDay(previousFrom, i);
    const rowsOfDay = current.filter((row) => dayOf.get(row)!.day === day);
    return {
      day,
      ...figuresOf(rowsOfDay),
      previous: previousSessions.filter((list) => dayOf.get(list[0])!.day === before).length,
      visits: sessions.filter((list) => dayOf.get(list[0])!.day === day).length
    };
  });

  // ---- devices, hours, sources: by the visit's first page
  const devices: Record<Device, number> = { mobile: 0, desktop: 0, unknown: 0 };
  const hours = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const sources = new Map<string | null, number>();
  for (const list of sessions) {
    const first = list[0];
    const device = (
      ['mobile', 'desktop'].includes(first.device) ? first.device : 'unknown'
    ) as Device;
    devices[device]++;
    const { weekday, hour } = dayOf.get(first)!;
    hours[weekday][hour]++;
    const host = first.referrer || null;
    sources.set(host, (sources.get(host) ?? 0) + 1);
  }

  let peak: Stats['peak'] = null;
  hours.forEach((row, weekday) =>
    row.forEach((count, hour) => {
      if (count && (!peak || count > hours[peak.weekday][peak.hour])) peak = { weekday, hour };
    })
  );

  // ---- pages
  const pages = new Map<
    string,
    { page: string; views: number; entries: number; bounces: number }
  >();
  const pageOf = (page: string) => {
    if (!pages.has(page)) pages.set(page, { page, views: 0, entries: 0, bounces: 0 });
    return pages.get(page)!;
  };
  for (const row of current) pageOf(row.page).views++;
  for (const list of sessions) {
    const entry = pageOf(list[0].page);
    entry.entries++;
    if (list.length === 1) entry.bounces++;
  }

  // ---- right now: the visits with a page in the last five minutes
  const recent = sorted.filter((row) => +now - +new Date(row.createdAt) < 5 * 60 * 1000);
  const liveSessions = sessionsOf(recent).map((list) => list[list.length - 1]);

  return {
    days,
    from,
    to: today,
    current: figuresOf(current),
    previous: figuresOf(previous),
    daily,
    devices,
    hours,
    peak,
    pages: [...pages.values()].sort((a, b) => b.views - a.views).slice(0, 12),
    sources: [...sources.entries()]
      .map(([host, visits]) => ({ host, visits }))
      .sort((a, b) => b.visits - a.visits),
    live: {
      visits: liveSessions.length,
      pages: liveSessions.slice(-5).map((row) => row.page)
    }
  };
}
