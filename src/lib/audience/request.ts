import type { Device } from './stats.js';

/** A random id kept 13 months from the first visit: the same visitor from visit to visit. */
export const VISITOR = 'audience_visitor';
/** A random id that lasts 30 minutes from the last page: one visit. */
export const SESSION = 'audience_session';

const VISITOR_AGE = 395 * 24 * 60 * 60;
const SESSION_AGE = 30 * 60;

const BOT =
  /bot|crawl|spider|slurp|facebookexternalhit|headless|lighthouse|preview|python|curl|wget/i;
const ID = /^[0-9a-f-]{36}$/;

/** Whether a request comes from a robot: no user agent at all, or one that says so. */
export const isBot = (agent: string | null) => !agent || BOT.test(agent);

/** A cookie value this plugin could have written, or `undefined`. */
export const knownId = (value: string | undefined) => (value && ID.test(value) ? value : undefined);

/** mobile, desktop or unknown: the client hint when the browser sends it, else the user agent. */
export const deviceOf = (headers: Headers): Device => {
  const hint = headers.get('sec-ch-ua-mobile');
  if (hint === '?1') return 'mobile';
  if (hint === '?0') return 'desktop';
  const agent = headers.get('user-agent') ?? '';
  if (/mobi|android|iphone|ipad|ipod/i.test(agent)) return 'mobile';
  if (/windows|macintosh|x11|linux|cros/i.test(agent)) return 'desktop';
  return 'unknown';
};

/**
 * The path a page view is stored under: decoded, no query string, no fragment, 512 characters at
 * most.
 */
export const pageOf = (path: string) => {
  const plain = path.split(/[?#]/)[0];
  try {
    return decodeURI(plain).slice(0, 512);
  } catch {
    // a lone `%` is not an escape: the path stays as it came
    return plain.slice(0, 512);
  }
};

/** A host without its `www.`. */
const bare = (host: string) => host.replace(/^www\./, '');

/** The referrer's host without `www.`, or nothing when it is this site itself or not an address. */
export const hostOf = (referrer: unknown, own: string) => {
  if (typeof referrer !== 'string' || !referrer) return '';
  try {
    const host = bare(new URL(referrer).host);
    return host === bare(own) ? '' : host;
  } catch {
    return '';
  }
};

/**
 * The `Set-Cookie` values of a counted page: the visit renewed for 30 minutes and, with the hit that
 * makes the visitor id, the visitor kept 13 months. First-party, HttpOnly, SameSite=Lax, and Secure
 * over https.
 */
export const cookiesOf = (ids: { visitor?: string; session: string }, secure: boolean) => {
  const flags = `Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
  const session = `${SESSION}=${ids.session}; Max-Age=${SESSION_AGE}; ${flags}`;
  // a visitor id is written once: its 13 months run from the first visit
  if (!ids.visitor) return [session];
  return [`${VISITOR}=${ids.visitor}; Max-Age=${VISITOR_AGE}; ${flags}`, session];
};
