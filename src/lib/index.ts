// The only file a consumer imports. `$rime/modules:audience` picks the half by build:
// audience/module.ts on the client, audience/module.server.ts on the server. `rime package`
// rewrites it to a plain package subpath in dist/ and writes the matching `exports` entry.
export { audience } from '$rime/modules:audience';
export { default as Tracker } from './audience/Tracker.svelte';

export type { AudienceOptions } from './audience/types.js';
export type { Device, Figures, Stats as AudienceStats } from './audience/stats.js';
export type { Language } from './audience/i18n.js';
