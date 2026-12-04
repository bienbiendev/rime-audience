import type { Stats } from '../../src/lib/audience/stats.js';
import { expect, test, type APIRequest, type APIResponse } from '@playwright/test';
import { DESKTOP, EDITOR_STATE, IPHONE, STAFF_STATE } from './env.js';
import { ANONYMOUS, insertRow, resetPageviews, pageviews } from './helpers.js';

const DAY = 24 * 60 * 60 * 1000;

test.beforeEach(() => resetPageviews());

/** What the tracker sends, as a request of its own. */
const hit = (body: unknown, headers: Record<string, string> = {}) => ({
  headers: { 'content-type': 'application/json', ...headers },
  data: typeof body === 'string' ? body : JSON.stringify(body)
});

/** The names of the cookies a response sets, in the order it sets them. */
const cookiesSet = (response: APIResponse) =>
  response
    .headersArray()
    .filter((header) => header.name.toLowerCase() === 'set-cookie')
    .map((cookie) => cookie.value.split('=')[0]);

test.describe('POST /api/audience/hit', () => {
  test('counts a person: one row, the two cookies', async ({ playwright, baseURL }) => {
    const api = await playwright.request.newContext({ baseURL });
    const response = await api.post(
      '/api/audience/hit',
      hit({ path: '/about', referrer: 'https://www.google.com/' }, { 'user-agent': IPHONE })
    );
    expect(response.status()).toBe(204);

    expect(cookiesSet(response)).toEqual(['audience_visitor', 'audience_session']);
    expect(await pageviews()).toEqual([
      expect.objectContaining({
        page: '/about',
        device: 'mobile',
        referrer: 'google.com'
      })
    ]);
    await api.dispose();
  });

  test('ignores a request without a user agent', async ({ playwright, baseURL }) => {
    const api = await playwright.request.newContext({ baseURL, userAgent: '' });
    const response = await api.post(
      '/api/audience/hit',
      hit({ path: '/about' }, { 'user-agent': '' })
    );
    expect(response.status()).toBe(204);
    expect(response.headers()['set-cookie']).toBeUndefined();
    expect(await pageviews()).toEqual([]);
    await api.dispose();
  });

  for (const [name, agent] of [
    ['Googlebot', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'],
    [
      'a headless browser',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36'
    ],
    ['curl', 'curl/8.7.1']
  ]) {
    test(`ignores ${name}`, async ({ playwright, baseURL }) => {
      const api = await playwright.request.newContext({ baseURL });
      const response = await api.post(
        '/api/audience/hit',
        hit({ path: '/about' }, { 'user-agent': agent })
      );
      expect(response.status()).toBe(204);
      expect(response.headers()['set-cookie']).toBeUndefined();
      expect(await pageviews()).toEqual([]);
      await api.dispose();
    });
  }

  test('refuses what the tracker would never send', async ({ playwright, baseURL }) => {
    const api = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: { 'user-agent': DESKTOP }
    });
    expect((await api.post('/api/audience/hit', hit('not json'))).status()).toBe(400);
    expect(
      (await api.post('/api/audience/hit', hit({ path: 'https://elsewhere.com/' }))).status()
    ).toBe(400);
    expect(
      (await api.post('/api/audience/hit', hit({ referrer: 'https://google.com' }))).status()
    ).toBe(400);
    expect(
      (await api.post('/api/audience/hit', hit({ path: `/${'x'.repeat(3000)}` }))).status()
    ).toBe(413);
    expect(await pageviews()).toEqual([]);
    await api.dispose();
  });

  test('refuses a cookie it did not write and starts a new visitor', async ({
    playwright,
    baseURL
  }) => {
    const api = await playwright.request.newContext({ baseURL });
    const response = await api.post(
      '/api/audience/hit',
      hit(
        { path: '/about' },
        { 'user-agent': DESKTOP, cookie: 'audience_visitor=forged; audience_session=../../etc' }
      )
    );
    expect(response.status()).toBe(204);
    const [visit] = await pageviews();
    expect(visit.visitor).toMatch(/^[0-9a-f-]{36}$/);
    expect(visit.session).toMatch(/^[0-9a-f-]{36}$/);
    await api.dispose();
  });

  test('sends the visitor cookie once: the next hit renews the visit alone', async ({
    playwright,
    baseURL
  }) => {
    const api = await playwright.request.newContext({ baseURL });
    const first = await api.post(
      '/api/audience/hit',
      hit({ path: '/about' }, { 'user-agent': DESKTOP })
    );
    expect(cookiesSet(first)).toEqual(['audience_visitor', 'audience_session']);

    // the context holds the two cookies and sends them back
    const second = await api.post(
      '/api/audience/hit',
      hit({ path: '/contact' }, { 'user-agent': DESKTOP })
    );
    expect(second.status()).toBe(204);
    expect(cookiesSet(second)).toEqual(['audience_session']);

    const [one, two] = await pageviews();
    expect(two.visitor).toBe(one.visitor);
    expect(two.session).toBe(one.session);
    await api.dispose();
  });

  test('stores the path alone, decoded: no query string, no fragment', async ({
    playwright,
    baseURL
  }) => {
    const api = await playwright.request.newContext({ baseURL });
    for (const path of ['/about?x=1#top', '/caf%C3%A9?table=4', '/100%']) {
      const response = await api.post(
        '/api/audience/hit',
        hit({ path }, { 'user-agent': DESKTOP })
      );
      expect(response.status()).toBe(204);
    }
    expect((await pageviews()).map((visit) => visit.page)).toEqual(['/about', '/café', '/100%']);
    await api.dispose();
  });
});

test.describe('GET /api/audience/stats', () => {
  test('answers 403 to a visitor', async ({ playwright, baseURL }) => {
    const api = await playwright.request.newContext({ baseURL });
    expect((await api.get('/api/audience/stats')).status()).toBe(403);
    expect((await api.get('/api/audience/stats?days=7')).status()).toBe(403);
    await api.dispose();
  });

  test.describe('signed in as an admin', () => {
    test.use({ storageState: STAFF_STATE });

    test('answers the figures of 7, 30 or 90 days, 30 for anything else, in the panel language', async ({
      playwright,
      baseURL
    }) => {
      const visitor = await playwright.request.newContext({ baseURL, storageState: ANONYMOUS });
      await visitor.post('/api/audience/hit', hit({ path: '/about' }, { 'user-agent': DESKTOP }));
      await visitor.post('/api/audience/hit', hit({ path: '/contact' }, { 'user-agent': DESKTOP }));
      await visitor.dispose();

      const staff = await playwright.request.newContext({ baseURL, storageState: STAFF_STATE });
      for (const [asked, days] of [
        ['7', 7],
        ['30', 30],
        ['90', 90],
        ['12', 30],
        ['', 30]
      ] as const) {
        const response = await staff.get(`/api/audience/stats?days=${asked}`);
        expect(response.status()).toBe(200);
        const stats = (await response.json()) as Stats;
        expect(stats.days).toBe(days);
        expect(stats.daily).toHaveLength(days);
        expect(stats.language).toBe('en');
        expect(stats.current).toEqual({ visits: 1, visitors: 1, pageviews: 2, depth: 2 });
        expect(stats.live).toEqual({ visits: 1, pages: ['/contact'] });
      }
      await staff.dispose();
    });

    test('compares with the period before only while its rows are kept', async ({
      playwright,
      baseURL
    }) => {
      // The test app keeps 90 days. A page view 40 days old is in the 30 days before these 30,
      // which are kept whole, and in these 90 days, whose 90 days before are not kept.
      await insertRow({ page: '/about', createdAt: new Date(Date.now() - 40 * DAY) });

      const staff = await playwright.request.newContext({ baseURL, storageState: STAFF_STATE });
      const figures = async (days: number) =>
        (await (await staff.get(`/api/audience/stats?days=${days}`)).json()) as Stats;

      const month = await figures(30);
      expect(month.current.visits).toBe(0);
      expect(month.previous).toEqual({ visits: 1, visitors: 1, pageviews: 1, depth: 1 });
      expect(month.daily.map((day) => day.previous).filter(Boolean)).toEqual([1]);

      const quarter = await figures(90);
      expect(quarter.current.visits).toBe(1);
      expect(quarter.previous).toBeNull();
      expect(quarter.daily.every((day) => day.previous === 0)).toBe(true);
      await staff.dispose();
    });
  });

  test.describe('signed in as a staff member who is not an admin', () => {
    test.use({ storageState: EDITOR_STATE });

    test('answers 403: the figures are for whoever enters the panel', async ({
      playwright,
      baseURL
    }) => {
      const editor = await playwright.request.newContext({ baseURL, storageState: EDITOR_STATE });
      // the session is a staff member's: rime lists the staff for one, and for no visitor
      expect((await editor.get('/api/staff')).status()).toBe(200);
      expect((await editor.get('/api/audience/stats')).status()).toBe(403);
      expect((await editor.get('/api/audience/stats?days=30')).status()).toBe(403);
      await editor.dispose();
    });
  });
});

test.describe('/api/pageviews, the rows over the collection API', () => {
  const row = { page: '/', device: 'mobile', visitor: 'x', session: 'x' };

  /** One counted page view, and the id of its row, read as an admin. */
  const counted = async (request: APIRequest, baseURL: string | undefined) => {
    const visitor = await request.newContext({ baseURL, storageState: ANONYMOUS });
    const response = await visitor.post(
      '/api/audience/hit',
      hit({ path: '/about' }, { 'user-agent': DESKTOP })
    );
    expect(response.status()).toBe(204);
    await visitor.dispose();

    const admin = await request.newContext({ baseURL, storageState: STAFF_STATE });
    const list = await admin.get('/api/pageviews');
    expect(list.status()).toBe(200);
    const { docs } = (await list.json()) as { docs: { id: string; page: string }[] };
    expect(docs.map((doc) => doc.page)).toEqual(['/about']);
    await admin.dispose();
    return docs[0].id;
  };

  test('answers 403 to a visitor, to read and to write', async ({ playwright, baseURL }) => {
    const api = await playwright.request.newContext({ baseURL });
    expect((await api.get('/api/pageviews')).status()).toBe(403);
    expect((await api.post('/api/pageviews', { data: row })).status()).toBe(403);
    expect(await pageviews()).toEqual([]);
    await api.dispose();
  });

  test.describe('signed in as an admin', () => {
    test.use({ storageState: STAFF_STATE });

    test('lists the rows, and refuses to add, change or delete one: only the plugin writes', async ({
      playwright,
      baseURL
    }) => {
      const id = await counted(playwright.request, baseURL);

      const admin = await playwright.request.newContext({ baseURL, storageState: STAFF_STATE });
      expect((await admin.post('/api/pageviews', { data: row })).status()).toBe(403);
      const forged = await admin.patch(`/api/pageviews/${id}`, { data: { page: '/forged' } });
      expect(forged.status()).toBe(403);
      expect((await admin.delete(`/api/pageviews/${id}`)).status()).toBe(403);
      await admin.dispose();

      // the row the hit wrote is all there is, as it was written
      expect((await pageviews()).map((visit) => visit.page)).toEqual(['/about']);
    });
  });

  test.describe('signed in as a staff member who is not an admin', () => {
    test.use({ storageState: EDITOR_STATE });

    test('answers 403, to read and to write', async ({ playwright, baseURL }) => {
      const id = await counted(playwright.request, baseURL);

      const editor = await playwright.request.newContext({ baseURL, storageState: EDITOR_STATE });
      // the session is a staff member's: rime lists the staff for one, and for no visitor
      expect((await editor.get('/api/staff')).status()).toBe(200);
      expect((await editor.get('/api/pageviews')).status()).toBe(403);
      expect((await editor.get(`/api/pageviews/${id}`)).status()).toBe(403);
      expect((await editor.post('/api/pageviews', { data: row })).status()).toBe(403);
      expect((await editor.delete(`/api/pageviews/${id}`)).status()).toBe(403);
      await editor.dispose();

      expect((await pageviews()).map((visit) => visit.page)).toEqual(['/about']);
    });
  });
});
