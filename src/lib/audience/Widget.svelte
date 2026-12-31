<script lang="ts">
  import { page } from '$app/state';
  import ChartLine from '@lucide/svelte/icons/chart-line';
  import { DashboardCard } from 'rimecms/panel';
  import { onMount } from 'svelte';
  import { formatOf } from './charts/format.js';
  import Minibars from './charts/Minibars.svelte';
  import { figuresOf, type Figure } from './figures.js';
  import { languageOf, stringsOf, type Language } from './i18n.js';
  import { DEFAULT_RANGE, type Stats } from './stats.js';

  /**
   * The Audience card of the panel dashboard: the four figures of the period the Audience page
   * opens on, each with its change and its last days, and how many visitors are here right now.
   * The title leads to the page. The figures come from `GET /api/audience/stats`, fetched again
   * every minute like the page's, and the texts follow the language the answer names.
   */
  let stats = $state<Stats | null>(null);
  let failed = $state(false);
  /** Known from the server's first answer: until then, only what reads the same in every language. */
  let language = $state<Language | null>(null);

  const t = $derived(stringsOf(language ?? 'en'));
  const format = $derived(formatOf(language ?? 'en'));

  /** A figure before its answer: it holds the place, so the cards below do not move. */
  const BLANK: Figure = { label: '\u00a0', value: '\u00a0', change: '\u00a0', series: [] };
  const figures = $derived(
    stats ? figuresOf(stats, language ?? 'en') : Array.from({ length: 4 }, () => BLANK)
  );

  // The dashboard is a panel page: its `[panel]` param is the panel's path
  const href = $derived(page.params.panel ? `/${page.params.panel}/audience` : undefined);

  const load = async () => {
    try {
      const response = await fetch(`/api/audience/stats?days=${DEFAULT_RANGE}`);
      const body = (await response.json().catch(() => null)) as Partial<Stats> | null;
      if (body?.language) language = languageOf(body.language);
      if (!response.ok) throw new Error(String(response.status));
      stats = body as Stats;
      failed = false;
    } catch {
      // figures already there stay: the next minute may bring them back
      failed = true;
    }
  };

  onMount(() => {
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => clearInterval(timer);
  });
</script>

<DashboardCard
  title={t.title}
  {href}
  icon={ChartLine}
  description={stats ? t.lastDays(stats.days) : null}
>
  {#snippet actions()}
    {#if stats}
      <span class="audience-widget__live">
        <i></i><b>{format.number(stats.live.visits)}</b>
        {t.live}
      </span>
    {/if}
  {/snippet}

  <div class="audience-widget">
    {#if failed && !stats}
      <p class="audience-widget__notice">{t.unavailable}</p>
    {:else}
      <dl class="audience-widget__figures">
        {#each figures as figure, i (i)}
          <div class="audience-widget__figure">
            <dt>{figure.label}</dt>
            <dd class="audience-widget__value">{figure.value}</dd>
            <dd class="audience-widget__foot">
              <span>{figure.change ?? '—'}</span>
              <Minibars values={figure.series.slice(-14)} height={24} />
            </dd>
          </div>
        {/each}
      </dl>
    {/if}
  </div>
</DashboardCard>

<style>
  /* the Audience page's data colours, for what the card draws: the live dot and the small bars */
  .audience-widget,
  .audience-widget__live {
    --audience-accent: var(--rz-data-accent, #d6f36f);
    --rz-data-mark: oklch(from var(--audience-accent) min(l, 0.64) c h);
    --rz-data-ink: #1c1c1e;
    --rz-data-quiet: oklch(0.13 0 0 / 0.12);
  }
  @media (prefers-color-scheme: dark) {
    .audience-widget,
    .audience-widget__live {
      --rz-data-mark: oklch(from var(--audience-accent) max(l, 0.66) c h);
      --rz-data-ink: #d9d9d9;
      --rz-data-quiet: oklch(1 0 0 / 0.14);
    }
  }

  .audience-widget {
    container-type: inline-size;
    box-shadow: inset 0 1px 0 var(--rz-border);
  }

  /* ---- right now, at the end of the card's head */
  .audience-widget__live {
    display: inline-flex;
    align-items: center;
    gap: var(--rz-size-1-5);
    padding-right: var(--rz-size-1);
    color: var(--rz-fg-muted);
    font-size: var(--rz-text-sm);
    white-space: nowrap;
  }
  .audience-widget__live b {
    color: var(--rz-fg);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .audience-widget__live i {
    width: 6px;
    height: 6px;
    margin-right: 2px;
    border-radius: 50%;
    background-color: var(--rz-data-mark);
    box-shadow: 0 0 0 3px oklch(from var(--rz-data-mark) l c h / 0.2);
  }

  /* ---- the four figures, side by side */
  .audience-widget__figures {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin: 0;
  }
  .audience-widget__figure {
    display: flex;
    flex-direction: column;
    gap: var(--rz-size-1-5);
    min-width: 0;
    padding: var(--rz-size-3) var(--rz-size-3-5) var(--rz-size-3-5);
  }
  .audience-widget__figure + .audience-widget__figure {
    box-shadow: inset 1px 0 0 var(--rz-border);
  }
  /* the visits end on the accent, like their tile on the page */
  .audience-widget__figure:first-child {
    --minibars-last: var(--rz-data-mark);
  }
  .audience-widget__figure dt {
    overflow: hidden;
    color: var(--rz-fg-subtle);
    font-size: var(--rz-text-sm);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .audience-widget__figure dd {
    margin: 0;
  }
  .audience-widget__value {
    font-size: var(--rz-text-4xl);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.03em;
    line-height: 1.15;
  }
  .audience-widget__foot {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: end;
    gap: var(--rz-size-3);
    min-height: 24px;
    color: var(--rz-fg-muted);
    font-size: var(--rz-text-sm);
    white-space: nowrap;
  }

  /* two by two in a narrow card */
  @container (max-width: 30rem) {
    .audience-widget__figures {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .audience-widget__figure:nth-child(3) {
      box-shadow: inset 0 1px 0 var(--rz-border);
    }
    .audience-widget__figure:nth-child(4) {
      box-shadow:
        inset 1px 0 0 var(--rz-border),
        inset 0 1px 0 var(--rz-border);
    }
  }

  .audience-widget__notice {
    padding: var(--rz-size-3-5);
    color: var(--rz-fg-muted);
  }
</style>
