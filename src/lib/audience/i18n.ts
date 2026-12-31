/**
 * The texts of the Audience page and of the dashboard widget, in the panel language. The server
 * reads the config's `panel.language` and sends it with the figures, so neither needs anything from
 * the panel's own context.
 */

export type Language = 'en' | 'fr';

/** The config's `panel.language` as a language the page has texts for: French, else English. */
export const languageOf = (value: unknown): Language => (value === 'fr' ? 'fr' : 'en');

const en = {
  title: 'Audience',
  period: 'Period',
  days: (count: number) => `${count} days`,
  lastDays: (count: number) => `Last ${count} days`,
  live: 'right now',
  unavailable: 'The figures are not available at the moment.',
  empty:
    'No visits in this period yet: a visit counts once the visitor taps, scrolls or types on the page.',
  visits: 'Visits',
  visitors: 'Unique visitors',
  pageviews: 'Page views',
  depth: 'Pages per visit',
  against: (count: string) => `against ${count} the period before`,
  perDay: 'Visits per day',
  thisPeriod: 'This period',
  periodBefore: 'The period before',
  devices: 'Devices',
  mobile: 'Mobile',
  desktop: 'Desktop',
  unknown: 'Unknown',
  visitsUnit: (count: number): string => (count === 1 ? 'visit' : 'visits'),
  hours: 'Days and hours',
  busiest: (peak: string) => `Busiest: ${peak}`,
  pages: 'Pages',
  viewsUnit: (count: number): string => (count === 1 ? 'view' : 'views'),
  page: 'Page',
  views: 'Views',
  entries: 'Entries',
  bounce: 'Bounce',
  bounceNote: 'Bounce: of the visits that start on the page, the share that stops there.',
  sources: 'Sources',
  direct: 'Direct',
  others: 'Others',
  fromTo: (from: string, to: string) => `From ${from} to ${to}.`,
  compared: (from: string, to: string, days: number) =>
    `From ${from} to ${to}, compared with the ${days} days before.`,
  previousShort: 'Period before',
  byWeekdayAndHour: 'Visits by weekday and hour',
  weekdays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  weekdaysShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  hour: (hour: number) => `${hour}:00`
};

type Strings = typeof en;

const fr: Strings = {
  title: 'Audience',
  period: 'Période',
  days: (count) => `${count} jours`,
  lastDays: (count) => `Les ${count} derniers jours`,
  live: 'en ce moment',
  unavailable: 'Les chiffres ne sont pas disponibles pour le moment.',
  empty:
    'Pas encore de visites sur cette période : une visite compte dès que le visiteur touche, fait défiler ou tape sur la page.',
  visits: 'Visites',
  visitors: 'Visiteurs uniques',
  pageviews: 'Pages vues',
  depth: 'Pages par visite',
  against: (count) => `contre ${count} la période précédente`,
  perDay: 'Visites par jour',
  thisPeriod: 'Cette période',
  periodBefore: 'La période précédente',
  devices: 'Appareils',
  mobile: 'Mobile',
  desktop: 'Ordinateur',
  unknown: 'Inconnu',
  // French keeps the singular at zero
  visitsUnit: (count) => (count > 1 ? 'visites' : 'visite'),
  hours: 'Jours et heures',
  busiest: (peak) => `Le plus fréquenté : ${peak}`,
  pages: 'Pages',
  viewsUnit: (count) => (count > 1 ? 'vues' : 'vue'),
  page: 'Page',
  views: 'Vues',
  entries: 'Entrées',
  bounce: 'Rebond',
  bounceNote: 'Rebond : parmi les visites qui commencent sur la page, la part qui s’arrête là.',
  sources: 'Provenance',
  direct: 'Direct',
  others: 'Autres',
  // a month cut short brings its own full stop: « au 4 déc. »
  fromTo: (from, to) => `Du ${from} au ${to}${to.endsWith('.') ? '' : '.'}`,
  compared: (from, to, days) => `Du ${from} au ${to}, comparé aux ${days} jours d’avant.`,
  previousShort: 'Période précédente',
  byWeekdayAndHour: 'Visites par jour de la semaine et par heure',
  weekdays: ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'],
  weekdaysShort: ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'],
  hour: (hour) => `${hour} h`
};

/** The page's texts in `language`. */
export const stringsOf = (language: Language): Strings => (language === 'fr' ? fr : en);
