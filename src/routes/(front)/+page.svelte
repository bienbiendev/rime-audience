<script lang="ts">
  import { resolve } from '$app/paths';
</script>

<svelte:head>
  <title>Audience demo</title>
</svelte:head>

<h1>Audience demo</h1>
<p>
  A page counts once you tap, scroll or type. The figures are in the panel, under
  <a href={resolve('/(rime)/[panel=panel]/audience', { panel: 'panel' })} data-sveltekit-reload>
    Audience
  </a>.
</p>
