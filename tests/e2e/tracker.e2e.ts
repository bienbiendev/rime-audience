import { expect, test } from '@playwright/test';
import { DESKTOP, STAFF_STATE } from './env.js';
import { hydrated, nextHit, resetPageviews, scroll, pageviews } from './helpers.js';

const YEAR = 365 * 24 * 60 * 60;

test.beforeEach(() => resetPageviews());

test.describe('the tracker', () => {
  test('writes nothing and sets no cookie until the visitor does something', async ({
    page,
    context
  }) => {
    await page.goto('/about');
    await hydrated(page);
    await page.waitForTimeout(1500);

    expect(await pageviews()).toEqual([]);
    expect(
      (await context.cookies()).filter((cookie) => cookie.name.startsWith('audience_'))
    ).toEqual([]);
  });

  test('counts the page on the first scroll', async ({ page }) => {
    await page.goto('/about');
    await hydrated(page);

    const hit = nextHit(page);
    await scroll(page);
    expect(await hit).toBe(204);

    expect(await pageviews()).toEqual([
      expect.objectContaining({ page: '/about', device: 'desktop', referrer: '' })
    ]);
  });

  test('counts the page on the first click, once', async ({ page }) => {
    await page.goto('/contact');
    await hydrated(page);

    const hit = nextHit(page);
    await page.locator('h1').click();
    expect(await hit).toBe(204);
    // later gestures on the same page count nothing more
    await page.locator('h1').click();
    await page.keyboard.press('ArrowDown');
    await scroll(page);
    await page.waitForTimeout(800);

    expect((await pageviews()).map((visit) => visit.page)).toEqual(['/contact']);
  });

  test('keeps the host of the site the visitor came from', async ({ page }) => {
    await page.goto('/blog', { referer: 'https://www.example.org/a-post' });
    await hydrated(page);
    const hit = nextHit(page);
    await scroll(page);
    await hit;

    expect(await pageviews()).toEqual([
      expect.objectContaining({ page: '/blog', referrer: 'example.org' })
    ]);
  });

  test('sets the two cookies and keeps the visitor and the visit across pages; another browser is another visitor', async ({
    page,
    context,
    browser
  }) => {
    await page.goto('/about');
    await hydrated(page);
    let hit = nextHit(page);
    await scroll(page);
    await hit;

    const now = Date.now() / 1000;
    const cookies = await context.cookies();
    const visitor = cookies.find((cookie) => cookie.name === 'audience_visitor');
    const session = cookies.find((cookie) => cookie.name === 'audience_session');
    expect(visitor).toMatchObject({ path: '/', httpOnly: true, sameSite: 'Lax' });
    expect(session).toMatchObject({ path: '/', httpOnly: true, sameSite: 'Lax' });
    // 13 months for the visitor, 30 minutes for the visit
    expect(visitor!.expires - now).toBeGreaterThan(YEAR);
    expect(visitor!.expires - now).toBeLessThanOrEqual(396 * 24 * 60 * 60);
    expect(session!.expires - now).toBeGreaterThan(29 * 60);
    expect(session!.expires - now).toBeLessThanOrEqual(30 * 60 + 5);

    // a second page, loaded in full: the same visitor, the same visit
    await page.goto('/contact');
    await hydrated(page);
    hit = nextHit(page);
    await scroll(page);
    await hit;

    const [first, second] = await pageviews();
    expect(second.page).toBe('/contact');
    expect(second.visitor).toBe(first.visitor);
    expect(second.session).toBe(first.session);
    expect(first.visitor).toBe(visitor!.value);
    expect(first.session).toBe(session!.value);

    // the visitor cookie is written once: its 13 months run from the first page
    const kept = (await context.cookies()).find((cookie) => cookie.name === 'audience_visitor');
    expect(kept!.expires).toBe(visitor!.expires);

    // another browser, no cookie: a new visitor and a new visit
    const other = await browser.newContext({ userAgent: DESKTOP });
    const otherPage = await other.newPage();
    await otherPage.goto('/about');
    await hydrated(otherPage);
    hit = nextHit(otherPage);
    await scroll(otherPage);
    await hit;
    await other.close();

    const all = await pageviews();
    expect(all).toHaveLength(3);
    expect(all[2].visitor).not.toBe(first.visitor);
    expect(all[2].session).not.toBe(first.session);
  });

  test('counts every page of a client-side navigation, the referrer on the first only', async ({
    page
  }) => {
    await page.goto('/', { referer: 'https://news.ycombinator.com/' });
    await hydrated(page);
    let hit = nextHit(page);
    await scroll(page);
    await hit;

    // a marker on the window: still there after the clicks, so no page was loaded in full
    await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1));

    hit = nextHit(page);
    await page.locator('.site__nav').getByRole('link', { name: 'About' }).click();
    await hit;
    await expect(page.locator('h1')).toHaveText('About');

    hit = nextHit(page);
    await page.locator('.site__nav').getByRole('link', { name: 'Contact' }).click();
    await hit;
    await expect(page.locator('h1')).toHaveText('Contact');

    expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBe(1);

    const all = await pageviews();
    expect(all.map((visit) => visit.page)).toEqual(['/', '/about', '/contact']);
    expect(all.map((visit) => visit.referrer)).toEqual(['news.ycombinator.com', '', '']);
    expect(new Set(all.map((visit) => visit.session)).size).toBe(1);
  });

  test('counts a first click on a link as one visit of two pages', async ({ page }) => {
    // The first hit is held on its way to the server until the next page is shown: its answer,
    // and the cookies it sets, come after the navigation. The hits after it leave at once.
    let release = () => {};
    const shown = new Promise<void>((resolve) => (release = resolve));
    let held = false;
    await page.route('**/api/audience/hit', async (route) => {
      if (!held) {
        held = true;
        await shown;
      }
      await route.continue();
    });

    await page.goto('/');
    await hydrated(page);
    await page.locator('.site__nav').getByRole('link', { name: 'About' }).click();
    await expect(page.locator('h1')).toHaveText('About');
    release();

    await expect.poll(async () => (await pageviews()).length).toBe(2);
    const [first, second] = await pageviews();
    expect([first.page, second.page]).toEqual(['/', '/about']);
    expect(second.visitor).toBe(first.visitor);
    expect(second.session).toBe(first.session);
  });

  test('never counts inside a frame, like the panel preview', async ({ page, baseURL }) => {
    await page.goto('/');
    await hydrated(page);
    // the top page is not counted either: no gesture happens on it
    await page.evaluate((src) => {
      const frame = document.createElement('iframe');
      frame.src = src;
      frame.style.cssText = 'width: 800px; height: 400px';
      document.body.prepend(frame);
    }, `${baseURL}/about`);

    const frame = page.frameLocator('iframe');
    await expect(frame.locator('html[data-hydrated]')).toBeAttached();
    await frame.locator('h1').click();
    await frame.locator('body').press('ArrowDown');
    await page.waitForTimeout(1000);

    expect(await pageviews()).toEqual([]);
  });

  test.describe('signed in as staff', () => {
    test.use({ storageState: STAFF_STATE });

    test('staff are not the audience: nothing is written, no cookie is set', async ({
      page,
      context
    }) => {
      await page.goto('/about');
      await hydrated(page);
      const hit = nextHit(page);
      await scroll(page);
      expect(await hit).toBe(204);

      expect(await pageviews()).toEqual([]);
      expect(
        (await context.cookies()).filter((cookie) => cookie.name.startsWith('audience_'))
      ).toEqual([]);
    });
  });
});
