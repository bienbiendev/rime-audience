<script lang="ts">
  /** The last days of a figure as small columns, the last one solid and the others quieter. */
  type Props = { values: number[]; height?: number };
  const { values, height = 36 }: Props = $props();

  const gap = 3;
  let width = $state(0);

  const max = $derived(Math.max(1e-9, ...values));
  const bar = $derived(values.length ? (width - gap * (values.length - 1)) / values.length : 0);
</script>

<div class="minibars" bind:clientWidth={width} aria-hidden="true">
  {#if width && bar > 0}
    <svg {width} {height} viewBox="0 0 {width} {height}">
      {#each values as value, i (i)}
        {@const h = Math.max(3, (value / max) * height)}
        <rect
          x={i * (bar + gap)}
          y={height - h}
          width={bar}
          height={h}
          rx={Math.min(3, bar / 2)}
          class={i === values.length - 1 ? 'minibars__last' : 'minibars__bar'}
        />
      {/each}
    </svg>
  {/if}
</div>

<style>
  .minibars {
    min-width: 0;
  }
  svg {
    display: block;
  }
  .minibars__bar {
    fill: var(--minibars-quiet, var(--rz-data-quiet));
  }
  .minibars__last {
    fill: var(--minibars-last, var(--rz-data-ink));
  }
</style>
