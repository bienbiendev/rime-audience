import { describe, expect, it } from 'vitest';
import { figuresOf } from './figures.js';
import { summarize, type Row, type Stats } from './stats.js';

const NOW = new Date('2026-12-04T10:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

/** A page view `days` days before now, of the visit and the visitor named. */
const view = (days: number, session: string, visitor = session): Row => ({
  page: '/',
  device: 'desktop',
  referrer: '',
  visitor,
  session,
  createdAt: new Date(+NOW - days * DAY).toISOString()
});

/** Today: two visits, three pages, one visitor. Ten days ago, in the 7 days before: one visit. */
const rows = [view(0, 'a', 'ada'), view(0, 'a', 'ada'), view(0, 'b', 'ada'), view(10, 'c')];
const summary = summarize(rows, { days: 7, timeZone: 'UTC', now: NOW });
const stats = (previous: Stats['previous']): Stats => ({ ...summary, previous, language: 'en' });

describe('figuresOf', () => {
  it('writes the four figures, the visits first, each with its change and its days', () => {
    const figures = figuresOf(stats(summary.previous), 'en');
    expect(figures.map((figure) => [figure.label, figure.value, figure.change])).toEqual([
      ['Visits', '2', '↑ 100%'],
      ['Unique visitors', '1', '0%'],
      ['Page views', '3', '↑ 200%'],
      ['Pages per visit', '1.5', '↑ 0.5']
    ]);
    expect(figures.map((figure) => figure.series)).toEqual([
      [0, 0, 0, 0, 0, 0, 2],
      [0, 0, 0, 0, 0, 0, 1],
      [0, 0, 0, 0, 0, 0, 3],
      [0, 0, 0, 0, 0, 0, 1.5]
    ]);
  });

  it('names them in the language asked for', () => {
    expect(figuresOf(stats(summary.previous), 'fr').map((figure) => figure.label)).toEqual([
      'Visites',
      'Visiteurs uniques',
      'Pages vues',
      'Pages par visite'
    ]);
  });

  it('has no change when the period before is not kept', () => {
    expect(figuresOf(stats(null), 'en').map((figure) => figure.change)).toEqual([
      null,
      null,
      null,
      null
    ]);
  });
});
