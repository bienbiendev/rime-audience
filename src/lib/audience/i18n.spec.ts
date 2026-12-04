import { describe, expect, it } from 'vitest';
import { languageOf, stringsOf } from './i18n.js';

describe('languageOf', () => {
  it('is French when the panel is, English otherwise', () => {
    expect(languageOf('fr')).toBe('fr');
    expect(languageOf('en')).toBe('en');
    expect(languageOf('de')).toBe('en');
    expect(languageOf(undefined)).toBe('en');
    expect(languageOf(null)).toBe('en');
  });
});

describe('stringsOf', () => {
  const en = stringsOf('en');
  const fr = stringsOf('fr');

  it('has every text in both languages', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
    expect(en.weekdays).toHaveLength(7);
    expect(fr.weekdaysShort).toHaveLength(7);
  });

  it('speaks the panel language', () => {
    expect(en.visits).toBe('Visits');
    expect(fr.visits).toBe('Visites');
    expect(en.days(7)).toBe('7 days');
    expect(fr.days(7)).toBe('7 jours');
    expect(en.live).toBe('right now');
    expect(fr.live).toBe('en ce moment');
    expect(en.hour(18)).toBe('18:00');
    expect(fr.hour(18)).toBe('18 h');
    expect(en.weekdays[0]).toBe('Monday');
    expect(fr.weekdays[6]).toBe('dimanche');
  });

  it('writes the unit of a count in the singular for one, in English', () => {
    expect([0, 1, 2].map(en.visitsUnit)).toEqual(['visits', 'visit', 'visits']);
    expect([0, 1, 2].map(en.viewsUnit)).toEqual(['views', 'view', 'views']);
  });

  it('writes the unit of a count in the singular for zero and one, in French', () => {
    expect([0, 1, 2].map(fr.visitsUnit)).toEqual(['visite', 'visite', 'visites']);
    expect([0, 1, 2].map(fr.viewsUnit)).toEqual(['vue', 'vue', 'vues']);
  });

  it('names the period alone, or beside the days it is compared with', () => {
    expect(en.fromTo('Mon 2 Nov', 'Tue 1 Dec')).toBe('From Mon 2 Nov to Tue 1 Dec.');
    expect(en.compared('Mon 2 Nov', 'Tue 1 Dec', 30)).toBe(
      'From Mon 2 Nov to Tue 1 Dec, compared with the 30 days before.'
    );
    expect(fr.compared('lun. 2 nov.', 'mar. 1 déc.', 30)).toBe(
      'Du lun. 2 nov. au mar. 1 déc., comparé aux 30 jours d’avant.'
    );
  });

  it('ends the French period with a single full stop', () => {
    // « déc. » brings its own, « mai » has none
    expect(fr.fromTo('lun. 2 nov.', 'mar. 1 déc.')).toBe('Du lun. 2 nov. au mar. 1 déc.');
    expect(fr.fromTo('mer. 1 avr.', 'ven. 1 mai')).toBe('Du mer. 1 avr. au ven. 1 mai.');
  });
});
