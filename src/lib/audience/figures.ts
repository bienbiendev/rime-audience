import { changeBy, formatOf } from './charts/format.js';
import { stringsOf, type Language } from './i18n.js';
import type { Stats } from './stats.js';

/** A figure as it is written: its name, its value, its change and its last days. */
export type Figure = {
  label: string;
  value: string;
  /** `↑ 9%`, or `null` when there is nothing to compare with. */
  change: string | null;
  /** One value per day of the period, oldest first. */
  series: number[];
};

/**
 * The four figures of a period, the visits first, in the panel language: what the Audience page
 * writes in its tiles and the dashboard widget in its card.
 */
export const figuresOf = (stats: Stats, language: Language): Figure[] => {
  const t = stringsOf(language);
  const format = formatOf(language);
  const { current, previous, daily } = stats;
  return [
    {
      label: t.visits,
      value: format.number(current.visits),
      change: format.change(current.visits, previous?.visits ?? 0),
      series: daily.map((d) => d.visits)
    },
    {
      label: t.visitors,
      value: format.number(current.visitors),
      change: format.change(current.visitors, previous?.visitors ?? 0),
      series: daily.map((d) => d.visitors)
    },
    {
      label: t.pageviews,
      value: format.number(current.pageviews),
      change: format.change(current.pageviews, previous?.pageviews ?? 0),
      series: daily.map((d) => d.pageviews)
    },
    {
      label: t.depth,
      value: format.number(current.depth, 1),
      change: changeBy(format, current.depth, previous?.depth ?? 0),
      series: daily.map((d) => d.depth)
    }
  ];
};
