<script lang="ts">
  import type { Language } from '../i18n.js';
  import { stringsOf } from '../i18n.js';
  import { formatOf, niceTicks } from './format.js';

  /**
   * Visits per day: two columns a day, this period solid beside the period before hatched. The
   * busiest day takes the accent. Hovering a day shows its figures. Without a comparison, the chart
   * shows this period alone: no hatched column, no row for the period before in the tooltip, and a
   * scale that follows the visits only.
   */
  type Day = { day: string; visits: number; previous: number };
  type Props = {
    days: Day[];
    language: Language;
    /** `false` when the period before has no figures to compare with. */
    compared?: boolean;
    height?: number;
  };
  const { days, language, compared = true, height = 260 }: Props = $props();

  const t = $derived(stringsOf(language));
  const format = $derived(formatOf(language));

  const pad = { top: 8, right: 4, bottom: 26, left: 34 };
  const id = $props.id();

  let width = $state(0);
  let hover = $state<number | null>(null);

  const max = $derived(
    Math.max(1, ...days.flatMap((d) => (compared ? [d.visits, d.previous] : [d.visits])))
  );
  const ticks = $derived(niceTicks(max));
  const plotWidth = $derived(Math.max(0, width - pad.left - pad.right));
  const plotHeight = $derived(height - pad.top - pad.bottom);
  const slot = $derived(days.length ? plotWidth / days.length : 0);
  const bar = $derived(Math.max(1.5, Math.min(10, (slot - 6) / 2)));
  const busiest = $derived(
    days.reduce((best, d, i) => (d.visits > days[best].visits ? i : best), 0)
  );

  const y = (value: number) => pad.top + plotHeight - (value / ticks.top) * plotHeight;
  const x = (i: number) => pad.left + i * slot + slot / 2;
  const base = $derived(y(0));

  /** A column with its top corners rounded, square on the axis. */
  const column = (left: number, value: number) => {
    const top = y(value);
    const h = base - top;
    if (h <= 0) return '';
    const r = Math.min(bar / 2, h);
    return `M${left},${base}V${top + r}Q${left},${top} ${left + r},${top}H${left + bar - r}Q${left + bar},${top} ${left + bar},${top + r}V${base}Z`;
  };

  const labelled = (i: number) =>
    days.length <= 7 || new Date(`${days[i].day}T12:00:00Z`).getUTCDay() === 1;
</script>

<div class="columns" bind:clientWidth={width} role="img" aria-label={t.perDay}>
  {#if width}
    <svg {width} {height} viewBox="0 0 {width} {height}">
      <defs>
        <pattern
          id="{id}-hatch"
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="1.6" height="5" class="columns__hatch" />
        </pattern>
      </defs>

      {#each ticks.values as value (value)}
        <line
          x1={pad.left}
          x2={width - pad.right}
          y1={y(value)}
          y2={y(value)}
          class={value ? 'columns__grid' : 'columns__axis'}
        />
        <text x={pad.left - 8} y={y(value) + 4} text-anchor="end">{format.number(value)}</text>
      {/each}

      {#if hover !== null}
        <rect
          x={pad.left + hover * slot + 1}
          y={pad.top}
          width={Math.max(0, slot - 2)}
          height={plotHeight}
          rx="4"
          class="columns__band"
        />
      {/if}

      {#each days as day, i (day.day)}
        <path
          d={column(x(i) - bar - 1, day.visits)}
          class={i === busiest ? 'columns__mark' : 'columns__ink'}
        />
        {#if compared}
          <path d={column(x(i) + 1, day.previous)} fill="url(#{id}-hatch)" />
        {/if}
        {#if labelled(i)}
          <text x={x(i)} y={height - 8} text-anchor="middle">
            {format.dayLabel(day.day, days.length <= 7)}
          </text>
        {/if}
        <rect
          x={pad.left + i * slot}
          y={pad.top}
          width={slot}
          height={plotHeight}
          fill="transparent"
          role="presentation"
          onpointerenter={() => (hover = i)}
          onpointerleave={() => (hover = null)}
        />
      {/each}
    </svg>

    {#if hover !== null}
      {@const day = days[hover]}
      <div
        class="columns__tip"
        style:left="{Math.min(x(hover) + 16, width - 190)}px"
        style:top="{Math.max(0, y(day.visits) - 12)}px"
      >
        <p class="columns__date">{format.dayLabel(day.day, true)}</p>
        <p class="columns__row">
          <i class="columns__key"></i>{t.visits}<b>{format.number(day.visits)}</b>
        </p>
        {#if compared}
          <p class="columns__row">
            <i class="columns__key columns__key--previous"></i>{t.previousShort}<b>
              {format.number(day.previous)}
            </b>
          </p>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .columns {
    position: relative;
  }
  svg {
    display: block;
  }
  text {
    fill: var(--rz-fg-subtle);
    font-size: var(--rz-text-xs);
    font-variant-numeric: tabular-nums;
  }
  .columns__grid {
    stroke: var(--rz-data-grid);
  }
  .columns__axis {
    stroke: var(--rz-data-axis);
  }
  .columns__band {
    fill: var(--rz-bg-active);
  }
  .columns__ink {
    fill: var(--rz-data-ink);
  }
  .columns__mark {
    fill: var(--rz-data-mark);
  }
  .columns__hatch {
    fill: var(--rz-data-previous);
  }

  .columns__tip {
    position: absolute;
    z-index: 2;
    min-width: 11rem;
    padding: var(--rz-size-2) var(--rz-size-2-5);
    border-radius: var(--rz-radius-md);
    background-color: var(--rz-bg-float);
    box-shadow:
      0 0 0 1px var(--rz-border-strong),
      var(--rz-shadow-float);
    font-size: var(--rz-text-sm);
    pointer-events: none;
  }
  .columns__date {
    margin-bottom: var(--rz-size-1);
    color: var(--rz-fg-subtle);
  }
  .columns__row {
    display: grid;
    grid-template-columns: 0.75rem 1fr auto;
    align-items: center;
    gap: var(--rz-size-1-5);
    color: var(--rz-fg-muted);
  }
  .columns__row b {
    color: var(--rz-fg);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .columns__key {
    height: 2px;
    border-radius: 1px;
    background-color: var(--rz-data-ink);
  }
  .columns__key--previous {
    background-color: var(--rz-data-previous);
  }
</style>
