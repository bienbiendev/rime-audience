import ChartLine from '@lucide/svelte/icons/chart-line';
import Dashboard from './Dashboard.svelte';

/**
 * The panel page, the same on both sides: the server writes its route and builds the sidebar, the
 * browser draws it. `panel.routes.audience` becomes `/<panel>/audience`. rime maps icons for
 * collections and areas only, so the page brings its own, under `custom-<route>`.
 */
export const configureAudiencePanel = <C>(config: C): C => {
  const current = config as C & PanelPart;
  return {
    ...current,
    panel: {
      ...current.panel,
      routes: {
        ...current.panel?.routes,
        audience: { label: 'Audience', icon: ChartLine, component: Dashboard }
      }
    },
    icons: { ...current.icons, 'custom-audience': ChartLine }
  };
};

/** What the page touches in a config, on either side: the panel routes and the icon map. */
type PanelPart = { panel?: { routes?: Record<string, unknown> }; icons?: Record<string, unknown> };
