import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dashboard from './Dashboard.svelte';
import { audience as audienceClient } from './module.js';
import { audience } from './module.server.js';
import type { Row, Stats } from './stats.js';
import Widget from './Widget.svelte';

type Rule = (user?: unknown) => boolean;

type Configured = {
  collections: {
    slug: string;
    label?: unknown;
    panel?: unknown;
    access: Record<'create' | 'read' | 'update' | 'delete', Rule>;
  }[];
  panel: {
    routes: Record<string, { label: string; component: unknown }>;
    components?: { header?: unknown[]; widgets?: { component: unknown; placement?: string }[] };
    language: string;
  };
  icons: Record<string, unknown>;
};

const base = () => ({
  collections: [{ slug: 'pages' }],
  panel: { language: 'en', routes: {} },
  icons: { pages: {} }
});

/** Three people: an admin, a staff member who is not one, and a member of another collection. */
const ADMIN = {
  id: 'ada',
  name: 'Ada',
  email: 'ada@audience.test',
  roles: ['admin'],
  isStaff: true
};
const EDITOR = { ...ADMIN, id: 'ed', name: 'Ed', roles: ['editor'] };
const MEMBER = { ...ADMIN, id: 'max', name: 'Max', isStaff: false };

describe('audience(), server half', () => {
  const plugin = audience({ retention: 30, timeZone: 'Europe/Paris' });

  it('is named audience and answers its two routes', () => {
    expect(plugin.name).toBe('audience');
    expect(Object.keys(plugin.routes ?? {})).toEqual(['/api/audience/hit', '/api/audience/stats']);
    expect(Object.keys(plugin.routes!['/api/audience/hit'])).toEqual(['POST']);
    expect(Object.keys(plugin.routes!['/api/audience/stats'])).toEqual(['GET']);
  });

  it('adds the pageviews collection, named for what a row is and hidden from the panel, once', () => {
    const once = plugin.configure!(base() as never) as unknown as Configured;
    const twice = plugin.configure!(once as never) as unknown as Configured;
    expect(once.collections.map((c) => c.slug)).toEqual(['pages', 'pageviews']);
    expect(twice.collections.map((c) => c.slug)).toEqual(['pages', 'pageviews']);
    expect(once.collections[1].label).toEqual({ singular: 'Page view', plural: 'Page views' });
    expect(once.collections[1].panel).toBe(false);
  });

  it('lets admins read the rows over the API, and nobody write them', () => {
    const config = plugin.configure!(base() as never) as unknown as Configured;
    const { access } = config.collections[1];
    expect(access.read(ADMIN)).toBe(true);
    expect(access.read(EDITOR)).toBe(false);
    expect(access.read(undefined)).toBe(false);
    for (const user of [ADMIN, EDITOR, MEMBER, undefined]) {
      expect(access.create(user)).toBe(false);
      expect(access.update(user)).toBe(false);
      expect(access.delete(user)).toBe(false);
    }
  });

  it('adds the Audience panel page and its icon, keeping what was there', () => {
    const config = plugin.configure!(base() as never) as unknown as Configured;
    expect(config.panel.routes.audience).toMatchObject({ label: 'Audience', component: Dashboard });
    expect(config.icons['custom-audience']).toBeTruthy();
    expect(config.icons.pages).toBeTruthy();
    expect(config.panel.language).toBe('en');
  });

  it('adds the dashboard widget top left, after the widgets of the config, once', () => {
    const Header = () => {};
    const Own = () => {};
    const own = { component: Own, placement: 'top-right' };
    const config = { ...base(), panel: { components: { header: [Header], widgets: [own] } } };
    const once = plugin.configure!(config as never) as unknown as Configured;
    const twice = plugin.configure!(once as never) as unknown as Configured;
    const widgets = [own, { component: Widget, placement: 'top-left' }];
    expect(once.panel.components?.widgets).toEqual(widgets);
    expect(twice.panel.components?.widgets).toEqual(widgets);
    expect(once.panel.components?.header).toEqual([Header]);
  });

  it('leaves the widget out with `widget: false`: the page and the widgets of the config stay', () => {
    const without = audience({ widget: false });
    const bare = without.configure!(base() as never) as unknown as Configured;
    expect(bare.panel.components).toBeUndefined();
    expect(bare.panel.routes.audience.component).toBe(Dashboard);
    expect(bare.collections.map((c) => c.slug)).toEqual(['pages', 'pageviews']);

    const own = { component: () => {}, placement: 'top-right' };
    const config = { ...base(), panel: { components: { widgets: [own] } } };
    const kept = without.configure!(config as never) as unknown as Configured;
    expect(kept.panel.components?.widgets).toEqual([own]);
  });

  it('refuses a time zone that does not exist when the plugin is made', () => {
    expect(() => audience({ timeZone: 'Europe/Pari' })).toThrow(RangeError);
    expect(() => audience({ timeZone: 'Europe/Pari' })).toThrow(/Europe\/Pari/);
    expect(() => audience({ timeZone: 'Europe/Paris' })).not.toThrow();
    expect(() => audience()).not.toThrow();
  });
});

describe('audience(), client half', () => {
  it('adds the panel page and the dashboard widget only: no collection, no route', () => {
    const plugin = audienceClient({ retention: 30 });
    expect(plugin.name).toBe('audience');
    expect(plugin.routes).toBeUndefined();
    const config = plugin.configure!(base() as never) as unknown as Configured;
    expect(config.collections.map((c) => c.slug)).toEqual(['pages']);
    expect(config.panel.routes.audience.component).toBe(Dashboard);
    expect(config.panel.components?.widgets).toEqual([
      { component: Widget, placement: 'top-left' }
    ]);
    expect(config.icons['custom-audience']).toBeTruthy();
  });

  it('leaves the widget out with `widget: false`, like the server half', () => {
    const plugin = audienceClient({ widget: false });
    const config = plugin.configure!(base() as never) as unknown as Configured;
    expect(config.panel.components).toBeUndefined();
    expect(config.panel.routes.audience.component).toBe(Dashboard);
  });
});

// ---------------------------------------------------------------- the two routes, without a server

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
/** The moment every route test starts at. */
const START = new Date('2026-12-04T10:00:00Z');
const ID = /^[0-9a-f-]{36}$/;
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0.0.0 Safari/537.36';

/** What stands for rime in a route test: a collection that records what the routes ask of it. */
const fakeRime = (rows: Row[] = [], panel: Record<string, unknown> = { language: 'en' }) => {
  const calls = {
    slugs: [] as string[],
    create: [] as { data: Record<string, string> }[],
    delete: [] as unknown[],
    find: [] as unknown[]
  };
  const collection = {
    create: (args: { data: Record<string, string> }) => Promise.resolve(calls.create.push(args)),
    delete: (args: unknown) => Promise.resolve(calls.delete.push(args)),
    find: (args: unknown) => Promise.resolve(calls.find.push(args)).then(() => rows)
  };
  const rime = {
    config: { raw: { panel } },
    collection: (slug: string) => {
      calls.slugs.push(slug);
      return { system: () => collection };
    }
  };
  return { calls, rime };
};

type Fake = ReturnType<typeof fakeRime>;

/** The two routes of a plugin, each called with a fake event. */
const routesOf = (plugin: ReturnType<typeof audience>) => ({
  hit: async (event: unknown) => await plugin.routes!['/api/audience/hit'].POST!(event as never),
  stats: async (event: unknown) => await plugin.routes!['/api/audience/stats'].GET!(event as never)
});

/** A person's hit: the body the tracker sends, and the cookies the browser holds. */
const hitEvent = (
  { rime }: Fake,
  {
    body = { path: '/' },
    cookies = {},
    user
  }: { body?: unknown; cookies?: Record<string, string>; user?: unknown } = {}
) => {
  const url = new URL('http://localhost/api/audience/hit');
  return {
    url,
    request: new Request(url, {
      method: 'POST',
      headers: { 'user-agent': MAC },
      body: JSON.stringify(body)
    }),
    cookies: { get: (name: string) => cookies[name] },
    locals: { user, rime }
  };
};

/** A request for the figures, from `user`. */
const statsEvent = ({ rime }: Fake, user: unknown, days = '') => ({
  url: new URL(`http://localhost/api/audience/stats?days=${days}`),
  locals: { user, rime }
});

/** The `name=value` of each cookie a response sets. */
const cookiesOf = (response: Response) =>
  Object.fromEntries(
    response.headers.getSetCookie().map((cookie) => cookie.split(';')[0].split('='))
  ) as Record<string, string>;

// only the clock is held: the routes read `Date`, and wait for no timer
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('POST /api/audience/hit', () => {
  it('stores the page view in the pageviews collection: the path decoded, without its query string', async () => {
    const fake = fakeRime();
    const { hit } = routesOf(audience());
    const response = await hit(
      hitEvent(fake, {
        body: {
          path: '/caf%C3%A9?table=4#menu',
          referrer: 'https://www.google.com/search?q=rime'
        }
      })
    );

    expect(response.status).toBe(204);
    expect(fake.calls.slugs).toEqual(['pageviews', 'pageviews']);
    expect(fake.calls.create).toEqual([
      {
        data: {
          page: '/café',
          device: 'desktop',
          referrer: 'google.com',
          visitor: expect.stringMatching(ID) as string,
          session: expect.stringMatching(ID) as string
        }
      }
    ]);
  });

  it('sends the visitor cookie with the hit that makes the id, and the session cookie alone after', async () => {
    const fake = fakeRime();
    const { hit } = routesOf(audience());

    const first = await hit(hitEvent(fake));
    const cookies = cookiesOf(first);
    expect(Object.keys(cookies)).toEqual(['audience_visitor', 'audience_session']);
    expect(first.headers.getSetCookie()[0]).toContain('Max-Age=34128000');

    const second = await hit(hitEvent(fake, { cookies, body: { path: '/about' } }));
    expect(cookiesOf(second)).toEqual({ audience_session: cookies.audience_session });

    const [one, two] = fake.calls.create.map((call) => call.data);
    expect(one.visitor).toBe(cookies.audience_visitor);
    expect(two.visitor).toBe(one.visitor);
    expect(two.session).toBe(one.session);
  });

  it('writes nothing for a staff member', async () => {
    const fake = fakeRime();
    const { hit } = routesOf(audience());
    const response = await hit(hitEvent(fake, { user: EDITOR }));
    expect(response.status).toBe(204);
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(fake.calls.create).toEqual([]);
  });
});

describe('the retention purge, run by the hit route', () => {
  /** The filter of a purge that runs at `now` with 30 days of retention. */
  const purgeAt = (now: number) => ({
    query: { where: { createdAt: { less_than: new Date(now - 30 * DAY).toISOString() } } }
  });

  it('deletes the rows older than the retention with the first hit', async () => {
    const fake = fakeRime();
    const { hit } = routesOf(audience({ retention: 30 }));

    expect((await hit(hitEvent(fake))).status).toBe(204);
    expect(fake.calls.create).toHaveLength(1);
    expect(fake.calls.delete).toEqual([
      { query: { where: { createdAt: { less_than: '2026-11-04T10:00:00.000Z' } } } }
    ]);
  });

  it('does not run again within the hour', async () => {
    const fake = fakeRime();
    const { hit } = routesOf(audience({ retention: 30 }));

    await hit(hitEvent(fake));
    vi.setSystemTime(+START + 10 * MINUTE);
    await hit(hitEvent(fake));
    vi.setSystemTime(+START + 59 * MINUTE);
    await hit(hitEvent(fake));

    expect(fake.calls.create).toHaveLength(3);
    expect(fake.calls.delete).toEqual([purgeAt(+START)]);
  });

  it('runs again once the hour has passed, from the new moment', async () => {
    const fake = fakeRime();
    const { hit } = routesOf(audience({ retention: 30 }));

    await hit(hitEvent(fake));
    vi.setSystemTime(+START + 10 * MINUTE);
    await hit(hitEvent(fake));
    vi.setSystemTime(+START + 61 * MINUTE);
    await hit(hitEvent(fake));
    // the hour runs from the last purge, not from the first
    vi.setSystemTime(+START + 90 * MINUTE);
    await hit(hitEvent(fake));

    expect(fake.calls.delete).toEqual([purgeAt(+START), purgeAt(+START + 61 * MINUTE)]);
    expect(fake.calls.delete[1]).toEqual({
      query: { where: { createdAt: { less_than: '2026-11-04T11:01:00.000Z' } } }
    });
  });

  it('keeps the rows 180 days when the config names no retention', async () => {
    const fake = fakeRime();
    const { hit } = routesOf(audience());

    await hit(hitEvent(fake));
    expect(fake.calls.delete).toEqual([
      { query: { where: { createdAt: { less_than: '2026-06-07T10:00:00.000Z' } } } }
    ]);
  });
});

describe('GET /api/audience/stats', () => {
  const figures = async (response: Response) => (await response.json()) as Stats;

  it('applies the retention before it reads, at most once an hour', async () => {
    const fake = fakeRime();
    const { stats } = routesOf(audience({ retention: 30 }));

    await stats(statsEvent(fake, ADMIN));
    await stats(statsEvent(fake, ADMIN));
    expect(fake.calls.delete).toEqual([
      { query: { where: { createdAt: { less_than: '2026-11-04T10:00:00.000Z' } } } }
    ]);
    expect(fake.calls.find).toHaveLength(2);
  });

  describe('who reads the figures', () => {
    it('answers an admin when the config has no rule for the panel', async () => {
      const fake = fakeRime();
      const { stats } = routesOf(audience());
      const response = await stats(statsEvent(fake, ADMIN));
      expect(response.status).toBe(200);
      // the purge, then the read: the route touches no other collection
      expect(fake.calls.slugs).toEqual(['pageviews', 'pageviews']);
      expect(fake.calls.find).toHaveLength(1);
    });

    it('answers 403, and reads nothing, to anyone else: a visitor, a staff member who is not an admin, an admin who is not staff', async () => {
      const fake = fakeRime();
      const { stats } = routesOf(audience());
      for (const user of [undefined, EDITOR, MEMBER]) {
        const response = await stats(statsEvent(fake, user));
        expect(response.status).toBe(403);
        expect(await response.text()).toBe('');
      }
      expect(fake.calls.find).toEqual([]);
    });

    it('follows `panel.$access` when the config has one', async () => {
      const $access = (user?: { roles: string[] }) => Boolean(user?.roles.includes('editor'));
      const fake = fakeRime([], { language: 'en', $access });
      const { stats } = routesOf(audience());

      expect((await stats(statsEvent(fake, EDITOR))).status).toBe(200);
      // the rule is the config's alone: it lets the editor in, and not the admin
      expect((await stats(statsEvent(fake, ADMIN))).status).toBe(403);
      // and a member of another collection stays out, whatever the rule says of the roles
      expect((await stats(statsEvent(fake, { ...MEMBER, roles: ['editor'] }))).status).toBe(403);
      expect((await stats(statsEvent(fake, undefined))).status).toBe(403);
    });
  });

  describe('the language', () => {
    it("answers the config's `panel.language`: French when the panel is in French", async () => {
      const { stats } = routesOf(audience());
      const french = await stats(statsEvent(fakeRime([], { language: 'fr' }), ADMIN));
      expect((await figures(french)).language).toBe('fr');
      const english = await stats(statsEvent(fakeRime([], { language: 'en' }), ADMIN));
      expect((await figures(english)).language).toBe('en');
    });

    it('answers English when the config names no language', async () => {
      const { stats } = routesOf(audience());
      const response = await stats(statsEvent(fakeRime([], {}), ADMIN));
      expect((await figures(response)).language).toBe('en');
    });
  });

  describe('the period before', () => {
    /** A page view `days` days before the start, each a visit of its own. */
    const viewed = (days: number): Row => ({
      page: '/',
      device: 'desktop',
      referrer: '',
      visitor: `visitor-${days}`,
      session: `session-${days}`,
      createdAt: new Date(+START - days * DAY).toISOString()
    });
    // today, in the 30 days before these 30, and in the 90 days before these 90
    const rows = [viewed(0), viewed(40), viewed(100)];

    it('is compared when the retention still holds it whole', async () => {
      const { stats } = routesOf(audience({ retention: 90, timeZone: 'UTC' }));
      const body = await figures(await stats(statsEvent(fakeRime(rows), ADMIN, '30')));

      expect(body.days).toBe(30);
      expect(body.current.visits).toBe(1);
      expect(body.previous).toEqual({ visits: 1, visitors: 1, pageviews: 1, depth: 1 });
      expect(body.daily.map((day) => day.previous).filter(Boolean)).toEqual([1]);
    });

    it('is `null`, and no day carries it, when it is older than what is kept', async () => {
      const { stats } = routesOf(audience({ retention: 90, timeZone: 'UTC' }));
      const body = await figures(await stats(statsEvent(fakeRime(rows), ADMIN, '90')));

      expect(body.days).toBe(90);
      expect(body.current.visits).toBe(2);
      expect(body.previous).toBeNull();
      expect(body.daily).toHaveLength(90);
      expect(body.daily.every((day) => day.previous === 0)).toBe(true);
    });

    it('follows the retention of the config, up to twice the period exactly', async () => {
      const previousOf = async (retention: number, days: string) => {
        const { stats } = routesOf(audience({ retention, timeZone: 'UTC' }));
        return (await figures(await stats(statsEvent(fakeRime(rows), ADMIN, days)))).previous;
      };

      expect(await previousOf(30, '7')).not.toBeNull();
      expect(await previousOf(30, '30')).toBeNull();
      expect(await previousOf(59, '30')).toBeNull();
      expect(await previousOf(60, '30')).not.toBeNull();
      expect(await previousOf(179, '90')).toBeNull();
      expect(await previousOf(180, '90')).toEqual({
        visits: 1,
        visitors: 1,
        pageviews: 1,
        depth: 1
      });
    });
  });
});
