<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import { onMount } from 'svelte';

  /**
   * Counts the page once the visitor does something with it: a tap, a key, a scroll. A page only
   * loaded, by a robot or by anyone, is never counted. After that first gesture, every page opened
   * by a client-side navigation counts; a page loaded in full waits for its own first gesture. The
   * panel's preview, inside a frame, never counts.
   */
  let ready = false;
  let counted: string | null = null;
  /** The hits, one after the other: each leaves with the cookies the one before set. */
  let queue: Promise<unknown> = Promise.resolve();

  const send = (withReferrer: boolean) => {
    const path = location.pathname;
    if (counted === path) return;
    counted = path;
    // built when the page is counted: a later navigation cannot change it
    const body = JSON.stringify({
      path,
      referrer: withReferrer ? document.referrer : ''
    });
    queue = queue.then(() =>
      fetch('/api/audience/hit', {
        method: 'POST',
        keepalive: true,
        headers: { 'content-type': 'application/json' },
        body
      }).catch(() => {})
    );
  };

  afterNavigate(({ type, from, to }) => {
    if (type === 'enter' || from?.url.pathname === to?.url.pathname) return;
    counted = null;
    if (ready) send(false);
  });

  onMount(() => {
    if (window.self !== window.top) return;
    const gestures = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    const stop = () => gestures.forEach((name) => removeEventListener(name, first));
    const first = () => {
      stop();
      ready = true;
      send(true);
    };
    gestures.forEach((name) => addEventListener(name, first, { passive: true }));
    return stop;
  });
</script>
