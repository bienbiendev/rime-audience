<script lang="ts">
  import { resolve } from '$app/paths';
  import { Tracker } from '#lib/index.js';
  import { onMount } from 'svelte';
  import type { LayoutProps } from './$types';

  let { children, data }: LayoutProps = $props();

  // The e2e suite waits for this before it acts: from here on, the tracker listens
  onMount(() => document.documentElement.setAttribute('data-hydrated', ''));
</script>

<!-- counts the page once the visitor taps, scrolls or types: the panel's Audience page -->
<Tracker />

<header class="site">
  <a class="site__name" href={resolve('/(front)')}>Audience demo</a>
  <nav class="site__nav">
    {#each data.nav as link (link.path)}
      <a href={resolve('/(front)/[...path]', { path: link.path })}>{link.title}</a>
    {/each}
  </nav>
</header>

<main class="site__main">
  {@render children()}
</main>

<style>
  :global(body) {
    margin: 0;
    font-family: system-ui, sans-serif;
    line-height: 1.5;
  }
  .site {
    display: flex;
    gap: 24px;
    align-items: baseline;
    padding: 16px 24px;
    border-bottom: 1px solid #ddd;
  }
  .site__name {
    font-weight: 600;
  }
  .site__nav {
    display: flex;
    gap: 16px;
  }
  /* taller than the window: the page can be scrolled */
  .site__main {
    min-height: 200vh;
    padding: 24px;
  }
</style>
