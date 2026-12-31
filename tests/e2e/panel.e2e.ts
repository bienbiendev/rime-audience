import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { DESKTOP, IPHONE, STAFF_STATE } from './env.js';
import { ANONYMOUS, insertRow, resetPageviews } from './helpers.js';

test.use({ storageState: STAFF_STATE });

const DAY = 24 * 60 * 60 * 1000;

/**
 * Three visitors, four page views, all just now:
 * - a computer from Google: /about then /contact
 * - a phone, direct: /about, and nothing else
 * - a computer from Hacker News: /blog
 */
test.beforeEach(async ({ playwright, baseURL }) => {
  await resetPageviews();
  const visit = async (agent: string, mobile: boolean, pages: string[], referrer = '') => {
    const api: APIRequestContext = await playwright.request.newContext({
      baseURL,
      storageState: ANONYMOUS
    });
    for (const [i, path] of pages.entries()) {
      const response = await api.post('/api/audience/hit', {
        headers: {
          'content-type': 'application/json',
          'user-agent': agent,
          'sec-ch-ua-mobile': mobile ? '?1' : '?0'
        },
        data: JSON.stringify({ path, referrer: i ? '' : referrer })
      });
      expect(response.status()).toBe(204);
    }
    await api.dispose();
  };
  await visit(DESKTOP, false, ['/about', '/contact'], 'https://www.google.com/search');
  await visit(IPHONE, true, ['/about']);
  await visit(DESKTOP, false, ['/blog'], 'https://news.ycombinator.com/');
});

/** A figure tile by its label. */
const figure = (page: Page, label: string) =>
  page.locator('.audience__figure').filter({ has: page.locator('.eyebrow', { hasText: label }) });

test.describe('the Audience page', () => {
  test('is in the panel navigation', async ({ page }) => {
    await page.goto('/panel');
    await page.getByRole('link', { name: 'Audience' }).first().click();
    await expect(page).toHaveURL(/\/panel\/audience$/);
    await expect(page.locator('h1.audience__title')).toHaveText('Audience');
  });

  test('shows the figures of the stored page views', async ({ page }) => {
    await page.goto('/panel/audience');

    await expect(figure(page, 'Visits').locator('.audience__value')).toHaveText('3');
    await expect(figure(page, 'Unique visitors').locator('.audience__value')).toHaveText('3');
    await expect(figure(page, 'Page views').locator('.audience__value')).toHaveText('4');
    await expect(figure(page, 'Pages per visit').locator('.audience__value')).toHaveText('1.3');
    await expect(page.locator('.audience__sub')).toHaveText('against 0 the period before');

    // devices: by the first page of each visit
    const device = (name: string) =>
      page.locator('.audience__device-list > div').filter({ hasText: name });
    await expect(device('Mobile').locator('.audience__share')).toHaveText('33%');
    await expect(device('Mobile').locator('.audience__count')).toHaveText('1 visit');
    await expect(device('Desktop').locator('.audience__share')).toHaveText('67%');
    await expect(device('Desktop').locator('.audience__count')).toHaveText('2 visits');
    await expect(device('Unknown').locator('.audience__share')).toHaveText('0%');

    // pages: views, entries, bounce
    const about = page.locator('.audience__table tbody tr').filter({ hasText: '/about' });
    await expect(about.locator('td')).toHaveText(['/about', '2', '2', '50%']);
    const contact = page.locator('.audience__table tbody tr').filter({ hasText: '/contact' });
    await expect(contact.locator('td')).toHaveText(['/contact', '1', '0', '—']);

    // sources: the referrer of each visit's first page
    const sources = page.locator('.audience__sources li');
    await expect(sources).toHaveCount(3);
    await expect(sources.filter({ hasText: 'google.com' }).locator('span')).toHaveText([
      '',
      'google.com',
      '1',
      '33%'
    ]);
    await expect(sources.filter({ hasText: 'news.ycombinator.com' }).locator('span')).toHaveText([
      '',
      'news.ycombinator.com',
      '1',
      '33%'
    ]);
    await expect(sources.filter({ hasText: 'Direct' }).locator('span')).toHaveText([
      '',
      'Direct',
      '1',
      '33%'
    ]);

    await expect(page.locator('.audience__footnote--page')).toContainText(
      'compared with the 30 days before'
    );
  });

  test('shows how many visitors are here right now', async ({ page }) => {
    await page.goto('/panel/audience');
    await expect(page.locator('.audience__live')).toHaveText('3 right now');
  });

  test('switches between 7, 30 and 90 days', async ({ page }) => {
    await page.goto('/panel/audience');
    const range = page.getByRole('radiogroup', { name: 'Period' });
    await expect(range.getByRole('radio', { name: '30 days' })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    for (const days of [7, 90, 30]) {
      const answer = page.waitForResponse((response) =>
        response.url().endsWith(`/api/audience/stats?days=${days}`)
      );
      await range.getByRole('radio', { name: `${days} days` }).click();
      expect((await answer).status()).toBe(200);
      await expect(range.getByRole('radio', { name: `${days} days` })).toHaveAttribute(
        'aria-checked',
        'true'
      );
      const footnote = page.locator('.audience__footnote--page');
      if (days === 90) {
        // the test app keeps 90 days: the 90 days before the last 90 are deleted
        await expect(footnote).not.toContainText('compared');
      } else {
        await expect(footnote).toContainText(`compared with the ${days} days before`);
      }
      await expect(figure(page, 'Visits').locator('.audience__value')).toHaveText('3');
    }
  });

  test('compares with the period before only while its rows are kept', async ({ page }) => {
    // one more visit, 40 days ago: before the last 30 days, inside the last 90
    await insertRow({ page: '/blog', createdAt: new Date(Date.now() - 40 * DAY) });
    await page.goto('/panel/audience');
    const tile = figure(page, 'Visits');
    await expect(tile.locator('.audience__value')).toHaveText('3');
    await expect(tile.locator('.audience__sub')).toHaveText('against 1 the period before');
    await expect(tile.locator('.audience__foot > span')).toHaveText('↑ 200%');
    await expect(page.locator('.audience__legend')).toContainText('The period before');

    // the test app keeps 90 days: the 90 days before the last 90 are deleted
    await page.getByRole('radio', { name: '90 days' }).click();
    await expect(tile.locator('.audience__value')).toHaveText('4');
    await expect(tile.locator('.audience__foot > span')).toHaveText('—');
    await expect(tile.locator('.audience__sub')).toHaveCount(0);
    await expect(page.locator('.audience__legend')).not.toContainText('The period before');
    await expect(page.locator('.audience__footnote--page')).not.toContainText('compared');
  });

  test('says the figures are not available when a range fails to load', async ({ page }) => {
    await page.route('**/api/audience/stats?days=90', (route) => route.abort());
    await page.goto('/panel/audience');
    await expect(figure(page, 'Visits').locator('.audience__value')).toHaveText('3');

    const ninety = page.getByRole('radio', { name: '90 days' });
    await ninety.click();
    await expect(page.locator('.audience__empty')).toHaveText(
      'The figures are not available at the moment.'
    );
    // no figure of the 30 days stays under the 90-day button
    await expect(ninety).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.audience__figure')).toHaveCount(0);
    await expect(page.locator('.audience__footnote--page')).toHaveCount(0);
  });

  test('explains an empty period, even when the period before had visits', async ({ page }) => {
    // one visit, 10 days ago: none in the last 7 days, one in the 7 days before
    await resetPageviews();
    await insertRow({ page: '/about', createdAt: new Date(Date.now() - 10 * DAY) });
    await page.goto('/panel/audience');
    const notice = page.locator('.audience__empty');
    await expect(figure(page, 'Visits').locator('.audience__value')).toHaveText('1');
    await expect(notice).toHaveCount(0);

    await page.getByRole('radio', { name: '7 days' }).click();
    await expect(figure(page, 'Visits').locator('.audience__value')).toHaveText('0');
    await expect(page.locator('.audience__sub')).toHaveText('against 1 the period before');
    await expect(notice).toContainText('No visits in this period yet');
  });

  test('takes the accent from the panel stylesheet', async ({ page }) => {
    // The stylesheet the config names in `panel.css`, answered with an accent that is not the
    // page's default: the test holds whatever colour the test app's own file sets
    await page.route('**/panel/custom.css', (route) =>
      route.fulfill({ contentType: 'text/css', body: ':root { --rz-data-accent: #e8633a; }' })
    );
    await page.goto('/panel/audience');
    await expect(figure(page, 'Visits')).toHaveCSS('background-color', 'rgb(232, 99, 58)');
  });

  test('follows the language the server names', async ({ page }) => {
    // the server names the panel language with the figures: this one says French
    await page.route('**/api/audience/stats**', async (route) => {
      const response = await route.fetch();
      const stats = (await response.json()) as Record<string, unknown>;
      await route.fulfill({ response, json: { ...stats, language: 'fr' } });
    });
    await page.goto('/panel/audience');

    await expect(figure(page, 'Visites').locator('.audience__value')).toHaveText('3');
    await expect(page.locator('.audience__live')).toHaveText('3 en ce moment');
    await expect(page.getByRole('radio', { name: '7 jours' })).toBeVisible();
    await expect(page.locator('.audience__card').filter({ hasText: 'Provenance' })).toBeVisible();
    await expect(page.locator('.audience__footnote--page')).toContainText(
      'comparé aux 30 jours d’avant'
    );
  });
});

test.describe('the dashboard widget', () => {
  /** The Audience card of the dashboard, and one of its figures by its label. */
  const card = (page: Page) =>
    page.locator('.rz-dashboard-card').filter({ has: page.locator('.audience-widget') });
  const cell = (page: Page, label: string) =>
    card(page)
      .locator('.audience-widget__figure')
      .filter({ has: page.getByText(label, { exact: true }) });

  test('sums up the last 30 days, top left on the dashboard', async ({ page }) => {
    await page.goto('/panel');

    await expect(card(page).locator('.rz-dashboard-card__title')).toHaveText('Audience');
    await expect(card(page).locator('.rz-dashboard-card__description')).toHaveText('Last 30 days');
    await expect(cell(page, 'Visits').locator('.audience-widget__value')).toHaveText('3');
    await expect(cell(page, 'Unique visitors').locator('.audience-widget__value')).toHaveText('3');
    await expect(cell(page, 'Page views').locator('.audience-widget__value')).toHaveText('4');
    await expect(cell(page, 'Pages per visit').locator('.audience-widget__value')).toHaveText(
      '1.3'
    );
    await expect(card(page).locator('.audience-widget__live')).toHaveText('3 right now');

    // above the collections: the first card of the wide column
    const first = page.locator('.rz-dashboard__collections .rz-dashboard-card').first();
    await expect(first.locator('.audience-widget')).toBeVisible();
  });

  test('compares each figure with the 30 days before', async ({ page }) => {
    // one more visit, 40 days ago: before the last 30 days
    await insertRow({ page: '/blog', createdAt: new Date(Date.now() - 40 * DAY) });
    await page.goto('/panel');
    await expect(cell(page, 'Visits').locator('.audience-widget__foot > span')).toHaveText(
      '↑ 200%'
    );
    await expect(cell(page, 'Page views').locator('.audience-widget__foot > span')).toHaveText(
      '↑ 300%'
    );
  });

  test('leads to the Audience page', async ({ page }) => {
    await page.goto('/panel');
    await card(page).getByRole('link', { name: 'Audience' }).click();
    await expect(page).toHaveURL(/\/panel\/audience$/);
    await expect(figure(page, 'Visits').locator('.audience__value')).toHaveText('3');
  });

  test('says the figures are not available when they fail to load', async ({ page }) => {
    await page.route('**/api/audience/stats**', (route) => route.abort());
    await page.goto('/panel');
    await expect(card(page).locator('.audience-widget__notice')).toHaveText(
      'The figures are not available at the moment.'
    );
    await expect(card(page).locator('.audience-widget__figure')).toHaveCount(0);
  });

  test('follows the language the server names', async ({ page }) => {
    await page.route('**/api/audience/stats**', async (route) => {
      const response = await route.fetch();
      const stats = (await response.json()) as Record<string, unknown>;
      await route.fulfill({ response, json: { ...stats, language: 'fr' } });
    });
    await page.goto('/panel');
    await expect(card(page).locator('.rz-dashboard-card__description')).toHaveText(
      'Les 30 derniers jours'
    );
    await expect(cell(page, 'Visites').locator('.audience-widget__value')).toHaveText('3');
    await expect(card(page).locator('.audience-widget__live')).toHaveText('3 en ce moment');
  });
});
