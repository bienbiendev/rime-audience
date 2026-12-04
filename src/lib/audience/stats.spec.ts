import { describe, expect, it } from 'vitest';
import { clock, DEFAULT_RANGE, RANGES, shiftDay, summarize, type Row } from './stats.js';

const PARIS = 'Europe/Paris';

/** A page view; the visitor defaults to the session's. */
const row = (session: string, createdAt: string, extra: Partial<Row> = {}): Row => ({
  page: '/',
  device: 'desktop',
  referrer: '',
  visitor: `v-${session}`,
  session,
  createdAt,
  ...extra
});

/** Wednesday 2 December 2026, noon in Paris. */
const NOON = new Date('2026-12-02T11:00:00Z');

/** `summarize` over the week that ends on the day of `now`, in Paris. */
const week = (rows: Row[], now = NOON) => summarize(rows, { days: 7, timeZone: PARIS, now });

describe('shiftDay', () => {
  it('moves a day key by whole days', () => {
    expect(shiftDay('2026-12-02', 1)).toBe('2026-12-03');
    expect(shiftDay('2026-12-02', -6)).toBe('2026-11-26');
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('knows month lengths and leap years', () => {
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDay('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('is calendar arithmetic: a DST change does not move it', () => {
    expect(shiftDay('2026-10-25', 1)).toBe('2026-10-26');
    expect(shiftDay('2026-03-29', -1)).toBe('2026-03-28');
  });
});

describe('clock', () => {
  it('gives the day, weekday (Monday = 0) and hour in the time zone', () => {
    // Tuesday 1 December 2026, 09:15 UTC = 10:15 in Paris (UTC+1)
    expect(clock(PARIS)('2026-12-01T09:15:00Z')).toEqual({
      day: '2026-12-01',
      weekday: 1,
      hour: 10
    });
    expect(clock('UTC')('2026-12-01T09:15:00Z')).toEqual({
      day: '2026-12-01',
      weekday: 1,
      hour: 9
    });
  });

  it('moves a late evening in UTC to the next day where it is already past midnight', () => {
    // Sunday 29 November, 23:30 UTC = Monday 30 November, 00:30 in Paris
    expect(clock(PARIS)('2026-11-29T23:30:00Z')).toEqual({
      day: '2026-11-30',
      weekday: 0,
      hour: 0
    });
    expect(clock('America/New_York')('2026-11-30T03:00:00Z')).toEqual({
      day: '2026-11-29',
      weekday: 6,
      hour: 22
    });
  });

  it('follows the DST change: two different instants can share an hour, and an hour can be skipped', () => {
    const paris = clock(PARIS);
    // 25 October 2026: at 01:00 UTC, 03:00 summer time becomes 02:00 winter time
    expect(paris('2026-10-25T00:30:00Z')).toEqual({ day: '2026-10-25', weekday: 6, hour: 2 }); // 02:30 CEST
    expect(paris('2026-10-25T01:30:00Z')).toEqual({ day: '2026-10-25', weekday: 6, hour: 2 }); // 02:30 CET
    expect(paris('2026-10-25T02:30:00Z')).toEqual({ day: '2026-10-25', weekday: 6, hour: 3 });
    // 29 March 2026: at 01:00 UTC, 02:00 winter time becomes 03:00 summer time
    expect(paris('2026-03-29T00:30:00Z').hour).toBe(1);
    expect(paris('2026-03-29T01:30:00Z').hour).toBe(3);
  });

  it('takes a Date as well as a string', () => {
    expect(clock(PARIS)(new Date('2026-12-01T09:15:00Z')).hour).toBe(10);
  });
});

describe('RANGES', () => {
  it('offers 7, 30 and 90 days, and opens on one of them', () => {
    expect(RANGES).toEqual([7, 30, 90]);
    expect(RANGES).toContain(DEFAULT_RANGE);
  });
});

describe('summarize: the period', () => {
  it('ends today and runs `days` days back, the period before just as long', () => {
    const stats = week([]);
    expect(stats.days).toBe(7);
    expect(stats.from).toBe('2026-11-26');
    expect(stats.to).toBe('2026-12-02');
    expect(stats.daily.map((d) => d.day)).toEqual([
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02'
    ]);
  });

  it('ends on the day `now` falls on in the time zone, not in UTC', () => {
    // 2 December, 23:30 UTC: already the 3rd in Paris, still the 2nd in New York
    const now = new Date('2026-12-02T23:30:00Z');
    expect(summarize([], { days: 7, timeZone: PARIS, now })).toMatchObject({
      from: '2026-11-27',
      to: '2026-12-03'
    });
    expect(summarize([], { days: 7, timeZone: 'UTC', now }).to).toBe('2026-12-02');
    expect(summarize([], { days: 7, timeZone: 'America/New_York', now }).to).toBe('2026-12-02');
  });

  it('spans 30 and 90 days the same way', () => {
    const month = summarize([], { days: 30, timeZone: PARIS, now: NOON });
    expect(month.from).toBe('2026-11-03');
    expect(month.daily).toHaveLength(30);
    const quarter = summarize([], { days: 90, timeZone: PARIS, now: NOON });
    expect(quarter.from).toBe('2026-09-04');
    expect(quarter.daily).toHaveLength(90);
  });

  it('puts a row in the period by its day in the time zone, not in UTC', () => {
    const stats = week([
      // 25 Nov 23:30 in Paris: the last day of the period before
      row('a', '2026-11-25T22:30:00Z'),
      // 26 Nov 00:30 in Paris, still the 25th in UTC: the first day of this period
      row('b', '2026-11-25T23:30:00Z'),
      // today, the last day
      row('c', '2026-12-02T10:00:00Z')
    ]);
    expect(stats.current.visits).toBe(2);
    expect(stats.previous.visits).toBe(1);
    expect(stats.daily[0]).toMatchObject({ day: '2026-11-26', visits: 1 });
    expect(stats.daily[6]).toMatchObject({ day: '2026-12-02', visits: 1 });
    expect(stats.daily[6].previous).toBe(1);
  });

  it('leaves out the rows before the period before, and after today', () => {
    const stats = week([
      row('old', '2026-11-18T12:00:00Z'), // before 19 Nov, the first day of the period before
      row('first', '2026-11-19T12:00:00Z'),
      row('tomorrow', '2026-12-03T12:00:00Z')
    ]);
    expect(stats.current.pageviews).toBe(0);
    expect(stats.previous.pageviews).toBe(1);
    expect(stats.daily[0].previous).toBe(1);
  });
});

describe('summarize: visits, visitors, page views', () => {
  const rows = [
    // one visitor, two visits: three pages, then one
    row('s1', '2026-12-01T08:00:00Z', { visitor: 'ann', page: '/' }),
    row('s1', '2026-12-01T08:02:00Z', { visitor: 'ann', page: '/about' }),
    row('s1', '2026-12-01T08:05:00Z', { visitor: 'ann', page: '/contact' }),
    row('s2', '2026-12-02T09:00:00Z', { visitor: 'ann', page: '/' }),
    // another visitor, one page
    row('s3', '2026-12-02T09:30:00Z', { visitor: 'bob', page: '/about' })
  ];

  it('counts a visit per session, a visitor per visitor id, a page view per row', () => {
    const { current } = week(rows);
    expect(current).toEqual({ visits: 3, visitors: 2, pageviews: 5, depth: 5 / 3 });
  });

  it('works out each day: visits, visitors and page views', () => {
    const { daily } = week(rows);
    expect(daily[5]).toMatchObject({
      day: '2026-12-01',
      visits: 1,
      visitors: 1,
      pageviews: 3,
      depth: 3
    });
    expect(daily[6]).toMatchObject({
      day: '2026-12-02',
      visits: 2,
      visitors: 2,
      pageviews: 2,
      depth: 1
    });
    expect(daily[0]).toMatchObject({ visits: 0, visitors: 0, pageviews: 0, depth: 0 });
  });

  it('counts a visit on the day it starts, even when it runs past midnight', () => {
    const { daily, current } = week([
      row('late', '2026-11-30T22:50:00Z'), // 23:50 in Paris, 30 Nov
      row('late', '2026-11-30T23:10:00Z') // 00:10 in Paris, 1 Dec
    ]);
    expect(current.visits).toBe(1);
    expect(daily[4]).toMatchObject({ day: '2026-11-30', visits: 1, pageviews: 1 });
    expect(daily[5]).toMatchObject({ day: '2026-12-01', visits: 0, pageviews: 1 });
  });

  it('compares with the period before, figure by figure and day by day', () => {
    const stats = week([
      ...rows,
      row('p1', '2026-11-24T09:00:00Z', { visitor: 'ann' }),
      row('p1', '2026-11-24T09:01:00Z', { visitor: 'ann' }),
      row('p2', '2026-11-25T09:00:00Z', { visitor: 'cat' })
    ]);
    expect(stats.previous).toEqual({ visits: 2, visitors: 2, pageviews: 3, depth: 1.5 });
    // 24 Nov is the 6th day of the period before, beside 1 Dec
    expect(stats.daily[5].previous).toBe(1);
    expect(stats.daily[6].previous).toBe(1);
    expect(stats.daily[0].previous).toBe(0);
  });

  it('sorts the rows first: the order they come in does not matter', () => {
    const shuffled = [rows[4], rows[2], rows[0], rows[3], rows[1]];
    expect(week(shuffled)).toEqual(week(rows));
  });

  it('takes Date objects as well as strings', () => {
    const dated = rows.map((r) => ({ ...r, createdAt: new Date(r.createdAt) }));
    expect(week(dated).current).toEqual(week(rows).current);
  });

  it('answers zeros, not NaN, without a row', () => {
    const stats = week([]);
    expect(stats.current).toEqual({ visits: 0, visitors: 0, pageviews: 0, depth: 0 });
    expect(stats.previous.depth).toBe(0);
    expect(stats.pages).toEqual([]);
    expect(stats.sources).toEqual([]);
    expect(stats.peak).toBeNull();
    expect(stats.live).toEqual({ visits: 0, pages: [] });
  });
});

describe('summarize: devices', () => {
  it('counts a visit on the device of its first page', () => {
    const { devices } = week([
      row('a', '2026-12-01T08:00:00Z', { device: 'mobile' }),
      row('a', '2026-12-01T08:01:00Z', { device: 'desktop' }),
      row('b', '2026-12-01T08:00:00Z', { device: 'desktop' }),
      row('c', '2026-12-01T08:00:00Z', { device: 'desktop' })
    ]);
    expect(devices).toEqual({ mobile: 1, desktop: 2, unknown: 0 });
  });

  it('takes any other device as unknown', () => {
    const { devices } = week([
      row('a', '2026-12-01T08:00:00Z', { device: 'unknown' }),
      row('b', '2026-12-01T08:00:00Z', { device: 'tablet' }),
      row('c', '2026-12-01T08:00:00Z', { device: '' })
    ]);
    expect(devices).toEqual({ mobile: 0, desktop: 0, unknown: 3 });
  });
});

describe('summarize: days and hours', () => {
  it('places a visit on its weekday and hour in the time zone, by its first page', () => {
    const { hours, peak } = week([
      // Tuesday 1 Dec, 10:15 then 11:05 in Paris: one visit, at 10
      row('a', '2026-12-01T09:15:00Z'),
      row('a', '2026-12-01T10:05:00Z'),
      row('b', '2026-12-01T09:40:00Z'),
      // Monday 30 Nov, 00:30 in Paris (23:30 on Sunday in UTC)
      row('c', '2026-11-29T23:30:00Z')
    ]);
    expect(hours).toHaveLength(7);
    expect(hours.every((day) => day.length === 24)).toBe(true);
    expect(hours[1][10]).toBe(2);
    expect(hours[1][11]).toBe(0);
    expect(hours[0][0]).toBe(1);
    expect(hours[6][23]).toBe(0);
    expect(peak).toEqual({ weekday: 1, hour: 10 });
  });

  it('keeps the first busiest slot on a tie', () => {
    const { peak } = week([row('a', '2026-12-01T09:15:00Z'), row('b', '2026-11-30T15:00:00Z')]);
    // Monday 16:00 comes before Tuesday 10:00
    expect(peak).toEqual({ weekday: 0, hour: 16 });
  });

  it('counts the hours across the autumn DST change in local time', () => {
    const stats = summarize(
      [
        row('a', '2026-10-24T22:30:00Z'), // Sunday 25 Oct, 00:30 CEST
        row('b', '2026-10-25T00:30:00Z'), // 02:30 CEST
        row('c', '2026-10-25T01:30:00Z'), // 02:30 CET, the hour that happens twice
        row('d', '2026-10-25T02:30:00Z'), // 03:30 CET
        row('e', '2026-10-26T00:30:00Z') // Monday 26 Oct, 01:30 CET
      ],
      { days: 7, timeZone: PARIS, now: new Date('2026-10-27T12:00:00Z') }
    );
    expect(stats.hours[6][0]).toBe(1);
    expect(stats.hours[6][2]).toBe(2);
    expect(stats.hours[6][3]).toBe(1);
    expect(stats.hours[0][1]).toBe(1);
    expect(stats.peak).toEqual({ weekday: 6, hour: 2 });
    // 24 Oct 22:30 UTC is already the 25th in Paris
    expect(stats.daily.find((d) => d.day === '2026-10-24')?.visits).toBe(0);
    expect(stats.daily.find((d) => d.day === '2026-10-25')?.visits).toBe(4);
  });

  it('gives other hours in another time zone for the same rows', () => {
    const rows = [row('a', '2026-12-01T09:15:00Z')];
    const utc = summarize(rows, { days: 7, timeZone: 'UTC', now: NOON });
    expect(utc.peak).toEqual({ weekday: 1, hour: 9 });
    expect(week(rows).peak).toEqual({ weekday: 1, hour: 10 });
  });
});

describe('summarize: pages', () => {
  it('counts views, the visits that start there and of those the ones that stop there', () => {
    const { pages } = week([
      row('a', '2026-12-01T08:00:00Z', { page: '/' }),
      row('a', '2026-12-01T08:01:00Z', { page: '/about' }),
      row('b', '2026-12-01T08:00:00Z', { page: '/about' }),
      row('c', '2026-12-01T08:00:00Z', { page: '/' }),
      row('d', '2026-12-01T08:00:00Z', { page: '/contact' }),
      row('d', '2026-12-01T08:01:00Z', { page: '/' }),
      row('d', '2026-12-01T08:02:00Z', { page: '/blog' })
    ]);
    expect(pages).toEqual([
      { page: '/', views: 3, entries: 2, bounces: 1 },
      { page: '/about', views: 2, entries: 1, bounces: 1 },
      { page: '/contact', views: 1, entries: 1, bounces: 0 },
      { page: '/blog', views: 1, entries: 0, bounces: 0 }
    ]);
  });

  it('counts this period only, and keeps the twelve most viewed', () => {
    const rows = Array.from({ length: 15 }, (_, i) =>
      Array.from({ length: i + 1 }, (_, j) =>
        row(`s${i}-${j}`, '2026-12-01T08:00:00Z', { page: `/p${i}` })
      )
    ).flat();
    rows.push(row('before', '2026-11-20T08:00:00Z', { page: '/old' }));
    const { pages } = week(rows);
    expect(pages).toHaveLength(12);
    expect(pages[0]).toEqual({ page: '/p14', views: 15, entries: 15, bounces: 15 });
    expect(pages.at(-1)?.page).toBe('/p3');
    expect(pages.some((p) => p.page === '/old')).toBe(false);
  });
});

describe('summarize: sources', () => {
  it('counts a visit on the referrer of its first page, a visit with none as direct', () => {
    const { sources } = week([
      row('a', '2026-12-01T08:00:00Z', { referrer: 'google.com' }),
      row('a', '2026-12-01T08:01:00Z', { referrer: 'other.org' }),
      row('b', '2026-12-01T08:00:00Z', { referrer: 'google.com' }),
      row('c', '2026-12-01T08:00:00Z', { referrer: 'duckduckgo.com' }),
      row('d', '2026-12-01T08:00:00Z', { referrer: '' }),
      row('e', '2026-12-01T08:00:00Z', { referrer: null }),
      row('f', '2026-12-01T08:00:00Z', { referrer: undefined })
    ]);
    expect(sources).toEqual([
      { host: null, visits: 3 },
      { host: 'google.com', visits: 2 },
      { host: 'duckduckgo.com', visits: 1 }
    ]);
  });
});

describe('summarize: right now', () => {
  const now = new Date('2026-12-02T11:00:00Z');
  const ago = (minutes: number) => new Date(+now - minutes * 60_000).toISOString();

  it('counts the visits with a page in the last five minutes, each at its latest page', () => {
    const { live } = week(
      [
        row('gone', ago(6), { page: '/gone' }),
        row('y', ago(4), { page: '/b' }),
        row('x', ago(1), { page: '/a', device: 'mobile' }),
        row('y', ago(0.5), { page: '/c' })
      ],
      now
    );
    expect(live.visits).toBe(2);
    expect(live.pages).toEqual(['/c', '/a']);
  });

  it('leaves out a page exactly five minutes old', () => {
    const { live } = week([row('a', ago(5))], now);
    expect(live.visits).toBe(0);
  });

  it('lists the last five visits but counts them all', () => {
    const rows = Array.from({ length: 7 }, (_, i) =>
      row(`s${i}`, ago(4 - i * 0.5), { page: `/p${i}` })
    );
    const { live } = week(rows, now);
    expect(live.visits).toBe(7);
    expect(live.pages).toEqual(['/p2', '/p3', '/p4', '/p5', '/p6']);
  });
});
