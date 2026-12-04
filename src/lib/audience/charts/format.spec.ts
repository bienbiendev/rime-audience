import { describe, expect, it } from 'vitest';
import { changeBy, formatOf, niceTicks } from './format.js';

const NBSP = ' ';
const en = formatOf('en');
const fr = formatOf('fr');

describe('niceTicks', () => {
  it('draws at least one step on an empty chart', () => {
    expect(niceTicks(0)).toEqual({ top: 1, values: [0, 1] });
    expect(niceTicks(1)).toEqual({ top: 1, values: [0, 1] });
  });

  it('picks a round step: at most four bands up to 20,000', () => {
    expect(niceTicks(7)).toEqual({ top: 8, values: [0, 2, 4, 6, 8] });
    expect(niceTicks(18)).toEqual({ top: 20, values: [0, 5, 10, 15, 20] });
    expect(niceTicks(100)).toEqual({ top: 100, values: [0, 25, 50, 75, 100] });
    expect(niceTicks(101)).toEqual({ top: 150, values: [0, 50, 100, 150] });
    expect(niceTicks(1999)).toEqual({ top: 2000, values: [0, 500, 1000, 1500, 2000] });
  });

  it('always ends at or above the highest value', () => {
    for (const max of [3, 9, 26, 77, 333, 4321, 19999]) {
      const { top, values } = niceTicks(max);
      expect(top).toBeGreaterThanOrEqual(max);
      expect(values.at(-1)).toBe(top);
      expect(values.length).toBeLessThanOrEqual(5);
    }
  });

  it('goes past the list of steps in tens of thousands', () => {
    expect(niceTicks(50_000)).toEqual({
      top: 50_000,
      values: [0, 10_000, 20_000, 30_000, 40_000, 50_000]
    });
  });
});

describe('number', () => {
  it('groups thousands the English way', () => {
    expect(en.number(1694)).toBe('1,694');
    expect(en.number(0)).toBe('0');
    expect(en.number(2.345, 1)).toBe('2.3');
    expect(en.number(2.96, 1)).toBe('3');
  });

  it('groups thousands the French way, with a no-break space every font has', () => {
    expect(fr.number(1694)).toBe(`1${NBSP}694`);
    expect(fr.number(1_234_567)).toBe(`1${NBSP}234${NBSP}567`);
    expect(fr.number(2.345, 1)).toBe('2,3');
    expect(fr.number(1694)).not.toContain(' ');
  });

  it('rounds to whole numbers by default', () => {
    expect(en.number(1.6)).toBe('2');
  });
});

describe('percent', () => {
  it('sticks the sign to the figure in both languages', () => {
    expect(en.percent(42)).toBe('42%');
    expect(fr.percent(9)).toBe('9%');
    expect(fr.percent(1694)).toBe(`1${NBSP}694%`);
  });
});

describe('change', () => {
  it('gives the change in percent with an arrow for the direction', () => {
    expect(en.change(110, 100)).toBe('↑ 10%');
    expect(en.change(90, 100)).toBe('↓ 10%');
    expect(fr.change(150, 100)).toBe('↑ 50%');
  });

  it('has no arrow when nothing changed', () => {
    expect(en.change(100, 100)).toBe('0%');
    expect(en.change(1002, 1000)).toBe('0%');
  });

  it('rounds to a whole percent', () => {
    expect(en.change(2, 3)).toBe('↓ 33%');
  });

  it('answers null when there is nothing to compare with', () => {
    expect(en.change(12, 0)).toBeNull();
    expect(en.change(0, 0)).toBeNull();
  });
});

describe('changeBy', () => {
  it('gives the difference of a ratio, to one decimal', () => {
    expect(changeBy(en, 2.5, 2)).toBe('↑ 0.5');
    expect(changeBy(fr, 1.25, 2)).toBe('↓ 0,8');
  });

  it('has no arrow when the difference rounds to nothing', () => {
    expect(changeBy(en, 2.04, 2)).toBe('0');
    expect(changeBy(en, 1.96, 2)).toBe('0');
    expect(changeBy(en, 2.06, 2)).toBe('↑ 0.1');
  });

  it('answers null when there is nothing to compare with', () => {
    expect(changeBy(en, 2, 0)).toBeNull();
  });
});

describe('dates', () => {
  it('labels a day, with or without its weekday', () => {
    expect(en.dayLabel('2026-11-02')).toBe('2 Nov');
    expect(en.dayLabel('2026-11-02', true)).toBe('Mon 2 Nov');
    expect(fr.dayLabel('2026-11-02')).toBe('2 nov.');
    expect(fr.dayLabel('2026-11-02', true)).toBe('lun. 2 nov.');
  });

  it('labels a period, the year once at the end', () => {
    expect(en.periodLabel('2026-11-03', '2026-12-02')).toBe('3 Nov – 2 Dec 2026');
    expect(fr.periodLabel('2026-11-03', '2026-12-02')).toBe('3 nov. – 2 déc. 2026');
  });

  it('formats a day key in UTC', () => {
    expect(en.dayLabel('2026-01-01')).toBe('1 Jan');
    expect(en.dayLabel('2026-12-31')).toBe('31 Dec');
  });
});

describe('formatOf', () => {
  it('builds the formatters of a language once', () => {
    expect(formatOf('fr')).toBe(fr);
    expect(formatOf('en')).not.toBe(fr);
  });
});
