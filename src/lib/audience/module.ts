import { definePlugin } from 'rimecms';
import type { Plugin } from 'rimecms/types';
import { configureAudiencePanel } from './panel.js';
import type { AudienceOptions } from './types.js';

/**
 * The client half: the panel page. The rest is the server's. It takes the same options as the
 * server half, since the same call in the config compiles against both; it needs none of them.
 */
export const audience = definePlugin(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  (options: AudienceOptions = {}): Plugin & { name: 'audience' } => ({
    name: 'audience',
    configure: (config) => configureAudiencePanel(config)
  })
);
