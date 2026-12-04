import { describe, expect, it } from 'vitest';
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

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IPAD =
  'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/604.1';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const LINUX = 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0';
const CHROMEBOOK =
  'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const headers = (values: Record<string, string>) => new Headers(values);

describe('isBot', () => {
  it('takes a request without a user agent for a robot', () => {
    expect(isBot(null)).toBe(true);
    expect(isBot('')).toBe(true);
  });

  it('knows the robots that say so', () => {
    for (const agent of [
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
      'Mozilla/5.0 (compatible; Yahoo! Slurp; http://help.yahoo.com/help/us/ysearch/slurp)',
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome-Lighthouse',
      'python-requests/2.32.3',
      'curl/8.7.1',
      'Wget/1.21.4',
      'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
      'Mozilla/5.0 (compatible; SemrushBot/7~bl; +http://www.semrush.com/bot.html)',
      'Mozilla/5.0 (compatible; Baiduspider/2.0)',
      'Mozilla/5.0 (Macintosh) Slackbot-LinkExpanding 1.0',
      'WhatsApp/2.23 link preview'
    ]) {
      expect(isBot(agent), agent).toBe(true);
    }
  });

  it('lets people through', () => {
    for (const agent of [IPHONE, ANDROID, IPAD, MAC, WINDOWS, LINUX, CHROMEBOOK]) {
      expect(isBot(agent), agent).toBe(false);
    }
  });
});

describe('deviceOf', () => {
  it('believes the client hint first', () => {
    expect(deviceOf(headers({ 'sec-ch-ua-mobile': '?1', 'user-agent': WINDOWS }))).toBe('mobile');
    expect(deviceOf(headers({ 'sec-ch-ua-mobile': '?0', 'user-agent': ANDROID }))).toBe('desktop');
  });

  it('reads the user agent without a hint: phones and tablets are mobile', () => {
    expect(deviceOf(headers({ 'user-agent': IPHONE }))).toBe('mobile');
    expect(deviceOf(headers({ 'user-agent': ANDROID }))).toBe('mobile');
    expect(deviceOf(headers({ 'user-agent': IPAD }))).toBe('mobile');
  });

  it('reads the user agent without a hint: computers are desktop', () => {
    expect(deviceOf(headers({ 'user-agent': MAC }))).toBe('desktop');
    expect(deviceOf(headers({ 'user-agent': WINDOWS }))).toBe('desktop');
    expect(deviceOf(headers({ 'user-agent': LINUX }))).toBe('desktop');
    expect(deviceOf(headers({ 'user-agent': CHROMEBOOK }))).toBe('desktop');
  });

  it('says unknown when nothing tells', () => {
    expect(deviceOf(headers({}))).toBe('unknown');
    expect(deviceOf(headers({ 'user-agent': 'SomeTV/1.0' }))).toBe('unknown');
    expect(deviceOf(headers({ 'sec-ch-ua-mobile': 'maybe', 'user-agent': 'SomeTV/1.0' }))).toBe(
      'unknown'
    );
  });
});

describe('pageOf', () => {
  it('cuts the query string and the fragment', () => {
    expect(pageOf('/reset?email=a#top')).toBe('/reset');
    expect(pageOf('/about#team')).toBe('/about');
    expect(pageOf('/about#team?x=1')).toBe('/about');
    expect(pageOf('/?')).toBe('/');
    expect(pageOf('/about')).toBe('/about');
  });

  it('decodes the path, so an accent reads as it is written', () => {
    expect(pageOf('/caf%C3%A9')).toBe('/café');
    expect(pageOf('/caf%C3%A9?table=4')).toBe('/café');
    expect(pageOf('/a%20b/%E6%97%A5%E6%9C%AC')).toBe('/a b/日本');
  });

  it('keeps an encoded separator encoded: the path does not gain a level or a query string', () => {
    expect(pageOf('/a%2Fb')).toBe('/a%2Fb');
    expect(pageOf('/a%3Fb%23c')).toBe('/a%3Fb%23c');
  });

  it('keeps a path it cannot decode as it came', () => {
    expect(pageOf('/100%')).toBe('/100%');
    expect(pageOf('/100%?x=1')).toBe('/100%');
    expect(pageOf('/%E9t%E9')).toBe('/%E9t%E9');
  });

  it('keeps 512 characters at most, counted once decoded', () => {
    expect(pageOf(`/${'x'.repeat(600)}`)).toBe(`/${'x'.repeat(511)}`);
    expect(pageOf(`/${'%C3%A9'.repeat(600)}`)).toBe(`/${'é'.repeat(511)}`);
  });
});

describe('hostOf', () => {
  it('keeps the host of another site, without www', () => {
    expect(hostOf('https://www.google.com/search?q=rime', 'example.com')).toBe('google.com');
    expect(hostOf('https://news.ycombinator.com/item?id=1', 'example.com')).toBe(
      'news.ycombinator.com'
    );
    expect(hostOf('http://localhost:3000/', 'example.com')).toBe('localhost:3000');
  });

  it('drops this site itself: a page from the same site is no source', () => {
    expect(hostOf('https://example.com/about', 'example.com')).toBe('');
    expect(hostOf('http://localhost:4180/', 'localhost:4180')).toBe('');
  });

  it('drops this site with or without www, whichever of the two it is served on', () => {
    expect(hostOf('https://www.example.com/a', 'example.com')).toBe('');
    expect(hostOf('https://example.com/a', 'www.example.com')).toBe('');
    expect(hostOf('https://www.example.com/a', 'www.example.com')).toBe('');
    // only a leading `www.` is the same site
    expect(hostOf('https://blog.example.com/a', 'www.example.com')).toBe('blog.example.com');
    expect(hostOf('https://www.google.com/', 'www.example.com')).toBe('google.com');
  });

  it('keeps another port of the same name as another site', () => {
    expect(hostOf('http://localhost:5173/', 'localhost:4180')).toBe('localhost:5173');
  });

  it('answers nothing for what is not an address', () => {
    expect(hostOf('', 'example.com')).toBe('');
    expect(hostOf('not a url', 'example.com')).toBe('');
    expect(hostOf(undefined, 'example.com')).toBe('');
    expect(hostOf(42, 'example.com')).toBe('');
    expect(hostOf({ host: 'google.com' }, 'example.com')).toBe('');
  });
});

describe('knownId', () => {
  it('keeps an id this plugin could have written', () => {
    const id = crypto.randomUUID();
    expect(knownId(id)).toBe(id);
  });

  it('refuses anything else', () => {
    expect(knownId(undefined)).toBeUndefined();
    expect(knownId('')).toBeUndefined();
    expect(knownId('abc')).toBeUndefined();
    expect(knownId('<script>alert(1)</script>-------------------')).toBeUndefined();
    expect(knownId(`${crypto.randomUUID()}0`)).toBeUndefined();
  });
});

describe('cookiesOf', () => {
  const ids = {
    visitor: '11111111-1111-4111-8111-111111111111',
    session: '22222222-2222-4222-8222-222222222222'
  };

  it('keeps the visitor 13 months and the visit 30 minutes, first-party and out of reach of scripts', () => {
    const [visitor, session] = cookiesOf(ids, false);
    expect(visitor).toBe(
      `${VISITOR}=${ids.visitor}; Max-Age=34128000; Path=/; HttpOnly; SameSite=Lax`
    );
    expect(session).toBe(`${SESSION}=${ids.session}; Max-Age=1800; Path=/; HttpOnly; SameSite=Lax`);
    expect(VISITOR).toBe('audience_visitor');
    expect(SESSION).toBe('audience_session');
  });

  it('answers the session cookie alone without a visitor: a known id is not written again', () => {
    const { session } = ids;
    expect(cookiesOf({ session }, false)).toEqual([
      `${SESSION}=${session}; Max-Age=1800; Path=/; HttpOnly; SameSite=Lax`
    ]);
    expect(cookiesOf({ visitor: undefined, session }, true)).toEqual([
      `${SESSION}=${session}; Max-Age=1800; Path=/; HttpOnly; SameSite=Lax; Secure`
    ]);
  });

  it('adds Secure over https', () => {
    for (const cookie of cookiesOf(ids, true)) expect(cookie.endsWith('; Secure')).toBe(true);
  });
});
