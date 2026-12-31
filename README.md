# @rimecms/audience

First-party, consent-free audience measurement for [rime](https://github.com/bienbiendev/rime): a small
tracker for your site's layout, an **Audience** page in the panel and a summary card on its dashboard.

- One row per page view, written only once the visitor **does something** on the page (a tap, a key,
  a scroll). A page that is only loaded, by a robot or by anyone, is never counted and never gets a
  cookie.
- Visits, unique visitors, page views and pages per visit, compared with the period before; visits
  per day, devices, days × hours, pages with entries and bounce, sources, and how many visitors are here right now.
- No IP address and no user agent stored. No third party. No consent banner needed under the CNIL
  rules (see [Privacy](#privacy)).

## Install

```sh
pnpm add @rimecms/audience
```

Peer dependencies: `rimecms` ^1.8.5, `svelte` ^5.57.1, `@sveltejs/kit` ^3.

## Configure

Add the plugin to your config:

```ts
// src/+rime/rime.config.server.ts
import { audience } from '@rimecms/audience';
import { rime } from '$rime/config';

export default rime({
  // ...
  plugins: [audience({ retention: 180, timeZone: 'Europe/Paris' })]
});
```

Then restart the dev server (or run `rime generate`): rime writes the panel route
`/<panel>/audience`, then generates and applies the migration that adds the `pageviews` table:
`storage/sqlite/<timestamp>_<name>/migration.sql`.

### Options

| Option      | Default                | What it does                                                                                                                             |
| ----------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `retention` | `180`                  | How many days a page view is kept. Older rows are deleted at most once an hour, by the page views and by the Audience page: no cron job. |
| `timeZone`  | the server's time zone | The IANA time zone the days and hours are counted in. Set it: a server often runs in UTC.                                                |
| `widget`    | `true`                 | The Audience card on the panel dashboard. `false` leaves it out; the Audience page stays.                                                |

All are optional: `audience()` alone works.

A period is compared with the one before only while that one is still kept: twice the period has to
fit in `retention`.

## Count the pages: the tracker

Put `<Tracker />` once in your site's layout, not in the panel's:

```svelte
<!-- src/routes/(site)/+layout.svelte -->
<script lang="ts">
  import { Tracker } from '@rimecms/audience';
  let { children } = $props();
</script>

<Tracker />

{@render children()}
```

It waits for the visitor's first tap, key or scroll, then sends the page to
`POST /api/audience/hit`. After that first gesture, every page opened by a client-side navigation
counts. A page loaded in full waits for its own first gesture. The referrer goes with the first page
only. Inside a frame, such as the panel's live preview, it never counts.

## On the dashboard

The plugin adds an **Audience** card to the panel dashboard, top left, above the collections and
after your own `panel.components.widgets`. It shows the visits, unique visitors, page views and pages
per visit of the last 30 days, each with its change against the 30 days before and its last 14 days as
small bars, and how many visitors are here right now. Its title leads to the Audience page, which
opens on the same 30 days.

`audience({ widget: false })` leaves the card out; the Audience page stays. The card is a dashboard
widget, so it is not shown either when `panel.components.dashboard` replaces the dashboard.

## The accent

The page has a single colour, set in the stylesheet your config names in `panel.css`; everything else
is grey:

```css
/* static/panel/custom.css */
:root {
  --rz-data-accent: #d6f36f; /* lime, the default */
}
```

It fills the visits tile and marks the busiest day, mobile, the days × hours grid and the live dot. On
the dashboard card it marks the live dot and the last day of the visits.
The tile's text turns black or white by the accent's lightness, and the marks keep a lightness that
reads on the panel's light and dark surfaces, so any colour works.

## What is stored, and what is not

One row per page view in the `pageviews` collection, not listed in the panel, and readable by admins
only. Page views cannot be created, changed or deleted over the API. Each row holds:

| Field       | Value                                                                                |
| ----------- | ------------------------------------------------------------------------------------ |
| `page`      | the path, `/about`                                                                   |
| `device`    | `mobile`, `desktop` or `unknown`, from the client hint or the user agent             |
| `referrer`  | the host of the site the visitor came from, without `www.`; empty for a direct visit |
| `visitor`   | a random id, from the `audience_visitor` cookie                                      |
| `session`   | a random id, from the `audience_session` cookie                                      |
| `createdAt` | when                                                                                 |

rime adds its own columns: `id`, `updatedAt`, and four authorship and lock columns that stay empty.

Never stored: the IP address, the user agent, the full referrer URL, the query string. Not counted:
requests without a user agent, robots (`bot`, `crawl`, `spider`, headless browsers, Lighthouse, link
previews, `curl`…) and signed-in staff.

A visit is one session: the page views sharing a `session` id. A visit counts on the day and hour it
starts, on the device and from the source of its first page. Bounce is, of the visits that start on
a page, the share that stops there.

### Routes

| Route                                    | Who         | What                                                                |
| ---------------------------------------- | ----------- | ------------------------------------------------------------------- |
| `POST /api/audience/hit`                 | the site    | `{ path, referrer }`; answers `204` and sets the cookies            |
| `GET /api/audience/stats?days=7\|30\|90` | admins only | the figures of the period and the one before; `403` for anyone else |

The hit route also answers `400` for a body that is not JSON or a path that does not start with `/`,
and `413` above 2048 characters. The stats route counts any other value of `days` as 30, and leaves
out the period before once it is no longer kept. It follows the panel's rule: when the config has a
`panel.$access`, whoever it lets into the panel reads the figures.

## Privacy

The plugin sets two **first-party** cookies, and only after the visitor's first gesture:

| Cookie             | Lifetime                         | Holds       |
| ------------------ | -------------------------------- | ----------- |
| `audience_visitor` | 13 months                        | a random id |
| `audience_session` | 30 minutes, renewed on each page | a random id |

Both are `HttpOnly` and `SameSite=Lax` (and `Secure` over https). No IP address or user agent is
stored, nothing leaves your server, and the rows are deleted by the first page view counted, or the first opening of the Audience page,
after `retention` days.

Under the [CNIL rules on audience measurement](https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies-solutions-pour-les-outils-de-mesure-daudience),
this needs **no consent**: the cookies are first-party, serve these anonymous statistics only, last
at most 13 months, and the data is kept far less than 25 months. **Your privacy page must still
mention it**: what is measured, the two cookies and their lifetime, how long the data is kept.

## Develop

This repository is the package and a test app at once: `src/lib` is the package; `src/+rime` and
`src/routes/(front)` are a small site using it (a `pages` collection with `$url`, the tracker in the
site layout).

```sh
pnpm install
cp .env.example .env   # SITE_URL and BETTER_AUTH_SECRET
pnpm dev               # the test app on :5173, the panel at /panel
pnpm check             # svelte-check
pnpm lint              # Prettier and ESLint
pnpm test:unit         # unit specs: src/**/*.spec.ts
pnpm test:e2e          # Playwright: tests/e2e/*.e2e.ts
pnpm build             # rime package, then publint: dist/ and the package.json exports
```

The e2e suite runs on the dev server and the dev database, `storage/sqlite/audience.sqlite`: it
starts `pnpm dev`, or uses the one already running on port 5173. Its first run creates its own admin,
`staff@audience.test`, through a dev-only route of the test app (`src/routes/e2e/admin`), a second
staff member who is not an admin, and three pages; the next runs find them there. Your own accounts
in that database are left alone. The tests empty `pageviews` before each one, so the dev database
keeps no figures.

## License

MIT
