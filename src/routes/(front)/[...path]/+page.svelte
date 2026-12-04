<script lang="ts">
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>{data.page.title}</title>
</svelte:head>

<h1>{data.page.title}</h1>
<p>{data.page.intro}</p>
