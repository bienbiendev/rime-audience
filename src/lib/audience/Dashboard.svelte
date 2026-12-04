<script lang="ts">
  import Columns from './charts/Columns.svelte';
  import { changeBy, formatOf } from './charts/format.js';
  import Heatmap from './charts/Heatmap.svelte';
  import Minibars from './charts/Minibars.svelte';
  import { languageOf, stringsOf, type Language } from './i18n.js';
  import { DEFAULT_RANGE, RANGES, type Stats } from './stats.js';

  /**
   * The panel's Audience page. The figures come from `GET /api/audience/stats` and are fetched again
   * every minute, so "right now" stays true while the page is open. The answer also names the panel
   * language, which the texts follow.
   *
   * One accent, `--rz-data-accent`, set in the panel's stylesheet: the visits tile, the busiest day,
   * mobile, the days × hours grid and the live dot. Everything else is grey.
   */
  // The panel route hands every page its layout data; this one fetches its own
  // eslint-disable-next-line no-empty-pattern
  let {}: { data?: unknown } = $props();

  let days = $state(DEFAULT_RANGE);
  let stats = $state<Stats | null>(null);
  let failed = $state(false);
  /** Known from the server's first answer: until then, only what reads the same in every language. */
  let language = $state<Language | null>(null);

  const t = $derived(stringsOf(language ?? 'en'));
  const format = $derived(formatOf(language ?? 'en'));

  const load = async (range: number) => {
    try {
      const response = await fetch(`/api/audience/stats?days=${range}`);
      const body = (await response.json().catch(() => null)) as Partial<Stats> | null;
      if (body?.language) language = languageOf(body.language);
      if (!response.ok) throw new Error(String(response.status));
      // an answer for a range the page has left changes nothing
      if (range !== days) return;
      stats = body as Stats;
      failed = false;
    } catch {
      if (range !== days) return;
      // figures of another range would sit under the wrong button
      if (stats?.days !== range) {
        stats = null;
      }
      failed = true;
    }
  };

  $effect(() => {
    const range = days;
    void load(range);
    const timer = setInterval(() => void load(range), 60_000);
    return () => clearInterval(timer);
  });

  const devices = $derived([
    { key: 'mobile', name: t.mobile },
    { key: 'desktop', name: t.desktop },
    { key: 'unknown', name: t.unknown }
  ] as const);

  const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
  const last = (values: number[]) => values.slice(-14);

  const figures = $derived.by(() => {
    if (!stats) return [];
    const { current, previous, daily } = stats;
    return [
      {
        label: t.visits,
        value: format.number(current.visits),
        change: format.change(current.visits, previous?.visits ?? 0),
        series: daily.map((d) => d.visits)
      },
      {
        label: t.visitors,
        value: format.number(current.visitors),
        change: format.change(current.visitors, previous?.visitors ?? 0),
        series: daily.map((d) => d.visitors)
      },
      {
        label: t.pageviews,
        value: format.number(current.pageviews),
        change: format.change(current.pageviews, previous?.pageviews ?? 0),
        series: daily.map((d) => d.pageviews)
      },
      {
        label: t.depth,
        value: format.number(current.depth, 1),
        change: changeBy(format, current.depth, previous?.depth ?? 0),
        series: daily.map((d) => d.depth)
      }
    ];
  });

  const totalDevices = $derived(
    stats ? stats.devices.mobile + stats.devices.desktop + stats.devices.unknown : 0
  );

  const sources = $derived.by(() => {
    if (!stats) return [];
    const top = stats.sources
      .slice(0, 6)
      .map((s) => ({ name: s.host ?? t.direct, visits: s.visits }));
    const rest = stats.sources.slice(6).reduce((sum, s) => sum + s.visits, 0);
    return rest ? [...top, { name: t.others, visits: rest }] : top;
  });
  const topSource = $derived(Math.max(1, ...sources.map((s) => s.visits)));

  const peak = $derived(
    stats?.peak ? `${t.weekdays[stats.peak.weekday]}, ${t.hour(stats.peak.hour)}` : null
  );

  /** The period in words, with the days it is compared with when the answer compares. */
  const footnote = $derived.by(() => {
    if (!stats) return '';
    const from = format.dayLabel(stats.from, true);
    const to = format.dayLabel(stats.to, true);
    return stats.previous ? t.compared(from, to, stats.days) : t.fromTo(from, to);
  });
</script>

<div class="audience">
  <div class="audience__bar"><b>{t.title}</b></div>

  <div class="audience__body">
    <header class="audience__head">
      <div>
        <h1 class="audience__title">{t.title}</h1>
        <p class="audience__meta">{stats ? format.periodLabel(stats.from, stats.to) : '\u00a0'}</p>
      </div>
      <div class="audience__end">
        {#if stats}
          <span class="audience__live">
            <i></i><b>{format.number(stats.live.visits)}</b>
            {t.live}
          </span>
        {/if}
        {#if language}
          <div class="audience__range" role="radiogroup" aria-label={t.period}>
            {#each RANGES as range (range)}
              <button
                type="button"
                role="radio"
                aria-checked={days === range}
                class:is-on={days === range}
                onclick={() => (days = range)}
              >
                {t.days(range)}
              </button>
            {/each}
          </div>
        {/if}
      </div>
    </header>

    {#if failed && !stats}
      <p class="audience__empty">{t.unavailable}</p>
    {:else if stats}
      {#if !stats.current.visits}
        <p class="audience__empty">{t.empty}</p>
      {/if}

      <div class="audience__figures">
        {#each figures as figure, i (figure.label)}
          <section class="audience__figure" class:audience__figure--accent={i === 0}>
            <p class="eyebrow">{figure.label}</p>
            <p class="audience__value" class:audience__value--big={i === 0}>{figure.value}</p>
            {#if i === 0 && stats.previous}
              <p class="audience__sub">{t.against(format.number(stats.previous.visits))}</p>
            {/if}
            <div class="audience__foot">
              <span>{figure.change ?? '—'}</span>
              <Minibars values={last(figure.series)} />
            </div>
          </section>
        {/each}
      </div>

      <section class="audience__card">
        <div class="audience__card-head">
          <p class="eyebrow">{t.perDay}</p>
          <div class="audience__legend">
            <span><i class="audience__swatch"></i>{t.thisPeriod}</span>
            {#if stats.previous}
              <span>
                <i class="audience__swatch audience__swatch--previous"></i>{t.periodBefore}
              </span>
            {/if}
          </div>
        </div>
        <Columns days={stats.daily} language={stats.language} compared={stats.previous !== null} />
      </section>

      <div class="audience__row audience__row--half">
        <section class="audience__card">
          <p class="eyebrow">{t.devices}</p>
          <div
            class="audience__devices"
            role="img"
            aria-label={devices
              .map((d) => `${d.name} ${format.percent(share(stats!.devices[d.key], totalDevices))}`)
              .join(', ')}
          >
            {#each devices as device (device.key)}
              {#if stats.devices[device.key]}
                <span
                  class="audience__device-bar audience__device-bar--{device.key}"
                  style:flex={stats.devices[device.key]}
                ></span>
              {/if}
            {/each}
          </div>
          <div class="audience__device-list">
            {#each devices as device (device.key)}
              <div>
                <span class="audience__device-name">
                  <i class="audience__dot audience__dot--{device.key}"></i>{device.name}
                </span>
                <span class="audience__share">
                  {share(stats.devices[device.key], totalDevices)}<small>%</small>
                </span>
                <span class="audience__count">
                  {format.number(stats.devices[device.key])}
                  {t.visitsUnit(stats.devices[device.key])}
                </span>
              </div>
            {/each}
          </div>
        </section>

        <section class="audience__card">
          <div class="audience__card-head">
            <p class="eyebrow">{t.hours}</p>
            {#if peak}<span class="audience__note">{t.busiest(peak)}</span>{/if}
          </div>
          <Heatmap hours={stats.hours} language={stats.language} />
        </section>
      </div>

      <div class="audience__row audience__row--wide">
        <section class="audience__card audience__card--flush">
          <div class="audience__card-head">
            <p class="eyebrow">{t.pages}</p>
            <span class="audience__note">
              {format.number(stats.current.pageviews)}
              {t.viewsUnit(stats.current.pageviews)}
            </span>
          </div>
          <table class="audience__table">
            <thead>
              <tr><th>{t.page}</th><th>{t.views}</th><th>{t.entries}</th><th>{t.bounce}</th></tr>
            </thead>
            <tbody>
              {#each stats.pages as page (page.page)}
                {@const bounce = share(page.bounces, page.entries)}
                <tr>
                  <td>{page.page}</td>
                  <td>{format.number(page.views)}</td>
                  <td>{format.number(page.entries)}</td>
                  <td>
                    {#if page.entries}
                      <span class="audience__bounce">
                        <span class="audience__track">
                          <span style:width="{bounce}%"></span>
                        </span>{format.percent(bounce)}
                      </span>
                    {:else}—{/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
          <p class="audience__footnote">{t.bounceNote}</p>
        </section>

        <section class="audience__card">
          <p class="eyebrow">{t.sources}</p>
          <ol class="audience__sources">
            {#each sources as source (source.name)}
              <li>
                <span
                  class="audience__source-bar"
                  style:width="{(source.visits / topSource) * 100}%"
                ></span>
                <span class="audience__source-name">{source.name}</span>
                <span>{format.number(source.visits)}</span>
                <span class="audience__count">
                  {format.percent(share(source.visits, stats.current.visits))}
                </span>
              </li>
            {/each}
          </ol>
        </section>
      </div>

      {#if stats.live.pages.length}
        <p class="audience__now">
          {t.now}
          {#each stats.live.pages as page, i (i)}{i ? ', ' : ' '}{page}{/each}
        </p>
      {/if}
      <p class="audience__footnote audience__footnote--page">{footnote}</p>
    {/if}
  </div>
</div>

<style>
  /* the data colours: one accent, the rest grey */
  .audience {
    --audience-accent: var(--rz-data-accent, #d6f36f);
    --rz-data-accent-fg: oklch(from var(--audience-accent) clamp(0, (0.6 - l) * 1000, 1) 0 0);
    --rz-data-mark: oklch(from var(--audience-accent) min(l, 0.64) c h);
    --rz-data-ink: #1c1c1e;
    --rz-data-previous: oklch(0.13 0 0 / 0.38);
    --rz-data-unknown: oklch(0.13 0 0 / 0.38);
    --rz-data-quiet: oklch(0.13 0 0 / 0.12);
    --rz-data-grid: oklch(0.13 0 0 / 0.07);
    --rz-data-axis: oklch(0.13 0 0 / 0.2);

    min-height: 100vh;
    background-color: var(--rz-bg-page);
    font-size: var(--rz-text-md);
  }
  @media (prefers-color-scheme: dark) {
    .audience {
      --rz-data-mark: oklch(from var(--audience-accent) max(l, 0.66) c h);
      --rz-data-ink: #d9d9d9;
      --rz-data-previous: oklch(1 0 0 / 0.35);
      --rz-data-unknown: oklch(1 0 0 / 0.4);
      --rz-data-quiet: oklch(1 0 0 / 0.14);
      --rz-data-grid: oklch(1 0 0 / 0.06);
      --rz-data-axis: oklch(1 0 0 / 0.18);
    }
  }

  .audience__bar {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    height: var(--rz-size-11);
    padding-inline: var(--rz-size-5);
    background: oklch(from var(--rz-bg-page) l c h / 0.8);
    backdrop-filter: blur(12px);
    box-shadow: inset 0 -1px 0 var(--rz-border);
  }
  .audience__bar b {
    font-weight: 500;
  }

  .audience__body {
    display: flex;
    flex-direction: column;
    gap: var(--rz-size-3);
    padding: var(--rz-size-10) clamp(var(--rz-size-4), 5vw, var(--rz-size-20)) var(--rz-size-16);
  }

  .audience__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--rz-size-4);
    margin-bottom: var(--rz-size-2);
  }
  .audience__title {
    font-size: var(--rz-text-4xl);
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.15;
  }
  .audience__meta {
    margin-top: var(--rz-size-1-5);
    color: var(--rz-fg-subtle);
  }
  .audience__end {
    display: flex;
    align-items: center;
    gap: var(--rz-size-3);
  }
  .audience__live {
    display: inline-flex;
    align-items: center;
    gap: var(--rz-size-2);
    height: var(--rz-size-7);
    padding: 0 var(--rz-size-3) 0 var(--rz-size-2-5);
    border-radius: 999px;
    background-color: var(--rz-bg-raised);
    box-shadow: 0 0 0 1px var(--rz-border);
    color: var(--rz-fg-muted);
  }
  .audience__live b {
    color: var(--rz-fg);
    font-weight: 600;
  }
  .audience__live i {
    width: var(--rz-size-2);
    height: var(--rz-size-2);
    border-radius: 50%;
    background-color: var(--rz-data-mark);
    box-shadow: 0 0 0 4px oklch(from var(--rz-data-mark) l c h / 0.2);
  }

  .audience__range {
    display: inline-flex;
    padding: 2px;
    border-radius: var(--rz-radius-md);
    background-color: var(--rz-bg-well);
    box-shadow: inset 0 0 0 1px var(--rz-border);
  }
  .audience__range button {
    padding: var(--rz-size-1) var(--rz-size-3);
    border-radius: calc(var(--rz-radius-md) - 2px);
    color: var(--rz-fg-muted);
    cursor: pointer;
  }
  .audience__range .is-on {
    background-color: var(--rz-bg-raised);
    box-shadow: 0 0 0 1px var(--rz-border-strong);
    color: var(--rz-fg);
    font-weight: 500;
  }

  .eyebrow {
    color: var(--rz-fg-subtle);
    font: 500 var(--rz-text-xs) / 1 var(--rz-font-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  /* ---- the four figures, the visits in the accent */
  .audience__figures {
    display: grid;
    grid-template-columns: 1.6fr repeat(3, 1fr);
    gap: var(--rz-size-3);
  }
  .audience__figure {
    display: flex;
    flex-direction: column;
    gap: var(--rz-size-2);
    padding: var(--rz-size-4-5, 1.125rem) var(--rz-size-5) var(--rz-size-4);
    border-radius: var(--rz-radius-lg);
    background-color: var(--rz-bg-raised);
    box-shadow: 0 0 0 1px var(--rz-border);
  }
  .audience__figure--accent {
    --rz-fg-subtle: oklch(from var(--rz-data-accent-fg) l c h / 0.6);
    --minibars-quiet: oklch(from var(--rz-data-accent-fg) l c h / 0.25);
    --minibars-last: var(--rz-data-accent-fg);
    background-color: var(--audience-accent);
    box-shadow: none;
    color: var(--rz-data-accent-fg);
  }
  .audience__value {
    font-size: var(--rz-text-5xl);
    font-weight: 600;
    letter-spacing: -0.035em;
    line-height: 1;
  }
  .audience__value--big {
    font-size: 4rem;
    letter-spacing: -0.045em;
  }
  .audience__sub {
    color: var(--rz-fg-subtle);
  }
  .audience__foot {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: end;
    gap: var(--rz-size-4);
    margin-top: auto;
    color: var(--rz-fg-muted);
    font-weight: 500;
    white-space: nowrap;
  }

  /* ---- cards */
  .audience__card {
    display: flex;
    flex-direction: column;
    gap: var(--rz-size-4);
    min-width: 0;
    padding: var(--rz-size-4-5, 1.125rem) var(--rz-size-5);
    border-radius: var(--rz-radius-lg);
    background-color: var(--rz-bg-raised);
    box-shadow: 0 0 0 1px var(--rz-border);
  }
  .audience__card--flush {
    gap: 0;
    padding: 0;
  }
  .audience__card--flush .audience__card-head {
    padding: var(--rz-size-4-5, 1.125rem) var(--rz-size-5) var(--rz-size-2);
  }
  .audience__card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--rz-size-4);
  }
  .audience__note {
    color: var(--rz-fg-subtle);
  }
  .audience__legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--rz-size-1-5) var(--rz-size-5);
    color: var(--rz-fg-muted);
  }
  .audience__legend span {
    display: inline-flex;
    align-items: center;
    gap: var(--rz-size-1-5);
  }
  .audience__swatch {
    width: 0.625rem;
    height: 0.625rem;
    border-radius: 2px;
    background-color: var(--rz-data-ink);
  }
  .audience__swatch--previous {
    background: repeating-linear-gradient(
      135deg,
      var(--rz-data-previous) 0 1.5px,
      transparent 1.5px 4px
    );
  }

  .audience__row {
    display: grid;
    gap: var(--rz-size-3);
    align-items: start;
  }
  .audience__row--half {
    grid-template-columns: 1fr 1fr;
    align-items: stretch;
  }
  .audience__row--wide {
    grid-template-columns: 2fr 1fr;
  }

  /* ---- devices */
  .audience__devices {
    display: flex;
    gap: 2px;
    height: 28px;
    margin-top: auto;
  }
  .audience__device-bar {
    border-radius: 4px;
  }
  .audience__device-bar--mobile,
  .audience__dot--mobile {
    background-color: var(--rz-data-mark);
  }
  .audience__device-bar--desktop,
  .audience__dot--desktop {
    background-color: var(--rz-data-ink);
  }
  .audience__device-bar--unknown,
  .audience__dot--unknown {
    background: repeating-linear-gradient(
      135deg,
      var(--rz-data-unknown) 0 1.5px,
      transparent 1.5px 5px
    );
  }
  .audience__device-list {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    margin-top: auto;
  }
  .audience__device-list div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .audience__device-name {
    display: flex;
    align-items: center;
    gap: var(--rz-size-1-5);
    color: var(--rz-fg-muted);
  }
  .audience__dot {
    width: 0.625rem;
    height: 0.625rem;
    border-radius: 50%;
  }
  .audience__share {
    font-size: var(--rz-text-4xl);
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.1;
  }
  .audience__share small {
    margin-left: 2px;
    color: var(--rz-fg-subtle);
    font-size: var(--rz-text-2xl);
    font-weight: 500;
  }
  .audience__count {
    color: var(--rz-fg-subtle);
  }

  /* ---- pages */
  .audience__table {
    width: 100%;
    border-collapse: collapse;
  }
  .audience__table th {
    height: var(--rz-size-8);
    padding: 0 var(--rz-size-3-5);
    color: var(--rz-fg-subtle);
    font-size: var(--rz-text-sm);
    font-weight: 400;
    text-align: right;
    box-shadow: inset 0 -1px 0 var(--rz-border);
  }
  .audience__table td {
    height: 2.375rem;
    padding: 0 var(--rz-size-3-5);
    text-align: right;
    font-variant-numeric: tabular-nums;
    box-shadow: inset 0 -1px 0 var(--rz-border);
  }
  .audience__table :is(th, td):first-child {
    padding-left: var(--rz-size-5);
    text-align: left;
  }
  .audience__table :is(th, td):last-child {
    padding-right: var(--rz-size-5);
  }
  .audience__bounce {
    display: inline-flex;
    align-items: center;
    gap: var(--rz-size-2-5);
  }
  .audience__track {
    width: 3.5rem;
    height: 6px;
    border-radius: 3px;
    background-color: var(--rz-bg-active);
    overflow: hidden;
  }
  .audience__track span {
    display: block;
    height: 100%;
    border-radius: 3px;
    background-color: var(--rz-fg-subtle);
  }
  .audience__footnote {
    padding: var(--rz-size-3) var(--rz-size-5);
    color: var(--rz-fg-subtle);
    font-size: var(--rz-text-sm);
  }
  .audience__footnote--page {
    padding: 0;
  }

  /* ---- sources */
  .audience__sources {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0 calc(-1 * var(--rz-size-2));
    list-style: none;
  }
  .audience__sources li {
    position: relative;
    display: grid;
    grid-template-columns: 1fr 2.75rem 2.5rem;
    align-items: center;
    gap: var(--rz-size-2);
    height: 2.125rem;
    padding: 0 var(--rz-size-2);
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .audience__sources li > :not(.audience__source-bar) {
    position: relative;
  }
  .audience__source-bar {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: var(--rz-radius-md);
    background-color: var(--rz-bg-active);
  }
  .audience__source-name {
    overflow: hidden;
    text-align: left;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .audience__empty,
  .audience__now {
    color: var(--rz-fg-muted);
  }

  @media (max-width: 1100px) {
    .audience__figures {
      grid-template-columns: 1fr 1fr;
    }
    .audience__row--half,
    .audience__row--wide {
      grid-template-columns: 1fr;
    }
  }
</style>
