import type { Language } from '../i18n.js';

/** Figures and dates for the Audience page, in the panel language. */
type Format = {
  /** `1,694` · `1 694`, with a no-break space a font is sure to have. */
  number: (value: number, digits?: number) => string;
  /** `9%` */
  percent: (value: number) => string;
  /** `3 Nov` · `3 nov.`, or `Mon 3 Nov` · `lun. 3 nov.` with the weekday. */
  dayLabel: (day: string, withWeekday?: boolean) => string;
  /** `2 Nov – 1 Dec 2026` · `2 nov. – 1 déc. 2026` */
  periodLabel: (from: string, to: string) => string;
  /** `↑ 9%`, or `null` when there is nothing to compare with. */
  change: (current: number, previous: number) => string | null;
};

const LOCALES: Record<Language, string> = { en: 'en-GB', fr: 'fr-FR' };

/** A day key at noon UTC: the same calendar day in every time zone a formatter could use. */
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

/** An arrow for the direction of a change, nothing when there is none. */
const arrow = (value: number) => (value > 0 ? '↑' : value < 0 ? '↓' : '');

const cache = new Map<Language, Format>();

/** The formatters of a language, built once. */
export const formatOf = (language: Language): Format => {
  const known = cache.get(language);
  if (known) return known;

  const locale = LOCALES[language];
  const numbers = new Intl.NumberFormat(locale);
  const short = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  });
  const long = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  });
  const year = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  });

  // French groups digits with a narrow no-break space, which not every font has
  const number = (value: number, digits = 0) =>
    numbers.format(Number(value.toFixed(digits))).replace(/\u202f/g, '\u00a0');
  const percent = (value: number) => `${number(value)}%`;

  const format: Format = {
    number,
    percent,
    dayLabel: (day, withWeekday = false) => (withWeekday ? long : short).format(noon(day)),
    periodLabel: (from, to) => `${short.format(noon(from))} – ${year.format(noon(to))}`,
    change: (current, previous) => {
      if (!previous) return null;
      const value = Math.round(((current - previous) / previous) * 100);
      return `${arrow(value)} ${percent(Math.abs(value))}`.trim();
    }
  };
  cache.set(language, format);
  return format;
};

/**
 * The change of a figure that is already a ratio, `↑ 0.4`: a difference, not a percentage. `null`
 * when there is nothing to compare with.
 */
export const changeBy = (format: Format, current: number, previous: number) => {
  if (!previous) return null;
  // rounded as it is written, so a change that reads 0 gets no arrow
  const value = Number((current - previous).toFixed(1));
  return `${arrow(value)} ${format.number(Math.abs(value), 1)}`.trim();
};

/** Clean ticks from 0 to just above `max`: 0, 25, 50, 75, 100. */
export const niceTicks = (max: number) => {
  const step =
    [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((s) => max / s <= 4) ??
    10000;
  const top = Math.max(step, Math.ceil(max / step) * step);
  const values: number[] = [];
  for (let v = 0; v <= top; v += step) values.push(v);
  return { top, values };
};
