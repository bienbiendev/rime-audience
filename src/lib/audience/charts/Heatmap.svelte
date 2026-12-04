<script lang="ts">
  import type { Language } from '../i18n.js';
  import { stringsOf } from '../i18n.js';
  import { formatOf } from './format.js';

  /** Visits by weekday and hour: square cells, the accent from faint to full. Hovering a cell gives its count. */
  type Props = { hours: number[][]; language: Language };
  const { hours, language }: Props = $props();

  const t = $derived(stringsOf(language));
  const format = $derived(formatOf(language));
  const STEPS = [0.06, 0.16, 0.3, 0.46, 0.62, 0.8, 1];
  const left = 34;
  const gap = 2;

  let width = $state(0);
  let hover = $state<{ weekday: number; hour: number } | null>(null);

  const cell = $derived(Math.max(4, (width - left - 23 * gap) / 24));
  const height = $derived(7 * cell + 6 * gap + 20);
  const max = $derived(Math.max(1, ...hours.flat()));
  const step = (count: number) =>
    STEPS[Math.min(STEPS.length - 1, Math.floor((count / max) * STEPS.length))];
</script>

<div class="heatmap" bind:clientWidth={width} role="img" aria-label={t.byWeekdayAndHour}>
  {#if width}
    <svg {width} {height} viewBox="0 0 {width} {height}">
      {#each hours as row, weekday (weekday)}
        <text x="0" y={weekday * (cell + gap) + cell / 2 + 4}>{t.weekdaysShort[weekday]}</text>
        {#each row as count, hour (hour)}
          <rect
            x={left + hour * (cell + gap)}
            y={weekday * (cell + gap)}
            width={cell}
            height={cell}
            rx="3"
            style:fill="oklch(from var(--rz-data-mark) l c h / {step(count)})"
            role="presentation"
            onpointerenter={() => (hover = { weekday, hour })}
            onpointerleave={() => (hover = null)}
          />
        {/each}
      {/each}
      {#each [0, 6, 12, 18, 23] as hour (hour)}
        <text
          x={left + hour * (cell + gap) + (hour === 23 ? cell : cell / 2)}
          y={height - 4}
          text-anchor={hour === 23 ? 'end' : 'middle'}
        >
          {t.hour(hour)}
        </text>
      {/each}
    </svg>
    {#if hover}
      <div
        class="heatmap__tip"
        style:left="{Math.min(left + hover.hour * (cell + gap) + cell + 8, width - 150)}px"
        style:top="{hover.weekday * (cell + gap) - 4}px"
      >
        {t.weekdays[hover.weekday]}, {t.hour(hover.hour)} ·
        <b>{format.number(hours[hover.weekday][hover.hour])}</b>
        {t.visitsUnit(hours[hover.weekday][hover.hour])}
      </div>
    {/if}
  {/if}
</div>

<style>
  .heatmap {
    position: relative;
  }
  svg {
    display: block;
  }
  text {
    fill: var(--rz-fg-subtle);
    font-size: var(--rz-text-xs);
  }
  .heatmap__tip {
    position: absolute;
    z-index: 2;
    padding: var(--rz-size-1-5) var(--rz-size-2-5);
    border-radius: var(--rz-radius-md);
    background-color: var(--rz-bg-float);
    box-shadow:
      0 0 0 1px var(--rz-border-strong),
      var(--rz-shadow-float);
    color: var(--rz-fg-muted);
    font-size: var(--rz-text-sm);
    white-space: nowrap;
    pointer-events: none;
  }
  .heatmap__tip b {
    color: var(--rz-fg);
    font-weight: 600;
  }
</style>
