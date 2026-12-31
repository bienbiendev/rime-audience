import type { RequestEvent } from '@sveltejs/kit';
import { definePlugin } from 'rimecms';
import { Collection } from 'rimecms/config/server';
import { text } from 'rimecms/fields';
import type { Plugin } from 'rimecms/types';
import { access } from 'rimecms/util';
import { languageOf } from './i18n.js';
import { configureAudiencePanel } from './panel.js';
import {
  cookiesOf,
  deviceOf,
  hostOf,
  isBot,
  knownId,
  pageOf,
  SESSION,
  VISITOR
} from './request.js';
import { clock, DEFAULT_RANGE, RANGES, summarize, type Row, type Stats } from './stats.js';
import type { AudienceOptions } from './types.js';

const HOUR = 60 * 60 * 1000;

/** Who reads the audience: whoever enters the panel, so admins when the config has no rule. */
const mayRead = (event: RequestEvent) => {
  const { user } = event.locals;
  const rule = event.locals.rime.config.raw.panel?.$access ?? access.isAdmin;
  return Boolean(user?.isStaff && rule(user));
};

/**
 * Audience measurement, first-party and anonymous: one row per page view, written once the visitor
 * interacts with the page, so a visitor who only loads it, bots included, is never counted and never
 * gets a cookie. No IP and no user agent are stored: a row holds the page, a device class,
 * the referrer's host, and the two random ids of the cookies, the visitor's and the visit's.
 *
 * Under the CNIL rules this needs no consent: the cookies are first-party, serve these statistics
 * only, last at most 13 months, and the rows are kept `retention` days. The privacy page says so.
 *
 * The return type is declared: inferred, it would read `event.locals.rime`, which is typed from the
 * config this plugin is part of, and the type would turn circular.
 */
export const audience = definePlugin(
  (options: AudienceOptions = {}): Plugin & { name: 'audience' } => {
    const retention = options.retention ?? 180;
    const timeZone = options.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    // built for its check alone: a wrong zone stops the config with a `RangeError` that names
    // it, and not every stats request
    clock(timeZone);
    let purgedAt = 0;

    const pageviews = Collection.create('pageviews', {
      label: { singular: 'Page view', plural: 'Page views' },
      panel: false,
      // admins read the rows; only the plugin writes them, through `.system()`
      access: {
        read: access.isAdmin,
        create: () => false,
        update: () => false,
        delete: () => false
      },
      fields: [text('page'), text('device'), text('referrer'), text('visitor'), text('session')]
    });

    const collection = (event: RequestEvent) => event.locals.rime.collection('pageviews').system();

    /**
     * At most once an hour, the rows past the retention go. No cron: the page views run it, and the
     * Audience page when it reads its figures.
     */
    const purge = async (event: RequestEvent) => {
      if (Date.now() - purgedAt < HOUR) return;
      purgedAt = Date.now();
      const before = new Date(Date.now() - retention * 24 * HOUR).toISOString();
      await collection(event).delete({ query: { where: { createdAt: { less_than: before } } } });
    };

    // ---------------------------------------------------------------- POST /api/audience/hit

    const hit = async (event: RequestEvent) => {
      const { request, cookies, url } = event;
      // staff are not the audience, and robots are not people
      if (event.locals.user?.isStaff || isBot(request.headers.get('user-agent'))) {
        return new Response(null, { status: 204 });
      }

      const raw = await request.text();
      if (raw.length > 2048) return new Response(null, { status: 413 });
      let body: { path?: unknown; referrer?: unknown };
      try {
        body = JSON.parse(raw) as typeof body;
      } catch {
        return new Response(null, { status: 400 });
      }
      if (typeof body?.path !== 'string' || !body.path.startsWith('/')) {
        return new Response(null, { status: 400 });
      }

      const known = knownId(cookies.get(VISITOR));
      const visitor = known ?? crypto.randomUUID();
      const session = knownId(cookies.get(SESSION)) ?? crypto.randomUUID();

      await collection(event).create({
        data: {
          page: pageOf(body.path),
          device: deviceOf(request.headers),
          referrer: hostOf(body.referrer, url.host),
          visitor,
          session
        }
      });
      await purge(event);

      // the visitor cookie goes with the hit that makes the id, and with no later one
      const ids = { visitor: known ? undefined : visitor, session };
      // Written on the response itself: SvelteKit adds `event.cookies` only to the responses it
      // renders, and a plugin route answers before it does
      const headers = new Headers();
      for (const cookie of cookiesOf(ids, url.protocol === 'https:')) {
        headers.append('set-cookie', cookie);
      }
      return new Response(null, { status: 204, headers });
    };

    // ---------------------------------------------------------------- GET /api/audience/stats?days=30

    const getStats = async (event: RequestEvent) => {
      if (!mayRead(event)) return new Response(null, { status: 403 });
      const language = languageOf(event.locals.rime.config.raw.panel?.language);

      try {
        // the figures never count a row past the retention
        await purge(event);
        const asked = Number(event.url.searchParams.get('days'));
        const days = RANGES.includes(asked) ? asked : DEFAULT_RANGE;
        const now = new Date();
        // this period and the one before, with a day of margin for the time zone
        const since = new Date(+now - (2 * days + 1) * 24 * HOUR).toISOString();

        const rows = (await collection(event).find({
          query: { where: { createdAt: { greater_than: since } } },
          select: ['page', 'device', 'referrer', 'visitor', 'session', 'createdAt']
        })) as unknown as Row[];

        const stats = summarize(rows, { days, timeZone, now });
        // the period before counts only while its rows are kept
        const compared = 2 * days <= retention;
        return Response.json({
          ...stats,
          previous: compared ? stats.previous : null,
          daily: compared ? stats.daily : stats.daily.map((day) => ({ ...day, previous: 0 })),
          language
        } satisfies Stats);
      } catch (error) {
        console.error('[audience] stats', error);
        // the language still goes, so the page says it in the panel's
        return Response.json({ language }, { status: 500 });
      }
    };

    return {
      name: 'audience',
      configure: (config) => {
        const withPanel = configureAudiencePanel(config, options);
        const collections = withPanel.collections ?? [];
        // configure may run more than once: the collection is added once
        if (collections.some((existing) => existing.slug === 'pageviews')) return withPanel;
        return { ...withPanel, collections: [...collections, pageviews] };
      },
      routes: {
        '/api/audience/hit': { POST: hit },
        '/api/audience/stats': { GET: getStats }
      }
    };
  }
);
