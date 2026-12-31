import ChartLine from '@lucide/svelte/icons/chart-line';
import type { DashboardWidget } from 'rimecms/types';
import Dashboard from './Dashboard.svelte';
import type { AudienceOptions } from './types.js';
import Widget from './Widget.svelte';

/**
 * The panel page and the dashboard widget, the same on both sides: the server writes the page's
 * route and builds the sidebar, the browser draws them. `panel.routes.audience` becomes
 * `/<panel>/audience`. rime maps icons for collections and areas only, so the page brings its own,
 * under `custom-<route>`. The widget goes after the config's own widgets, top left: above the
 * collections. `widget: false` leaves it out.
 */
export const configureAudiencePanel = <C>(
  config: C,
  { widget = true }: Pick<AudienceOptions, 'widget'> = {}
): C => {
  const current = config as C & PanelPart;
  const components = current.panel?.components;
  const widgets = components?.widgets ?? [];
  // configure may run more than once: the widget is added once
  const adds = widget && !widgets.some((existing) => existing.component === Widget);
  return {
    ...current,
    panel: {
      ...current.panel,
      routes: {
        ...current.panel?.routes,
        audience: { label: 'Audience', icon: ChartLine, component: Dashboard }
      },
      ...(adds && {
        components: {
          ...components,
          widgets: [...widgets, { component: Widget, placement: 'top-left' }]
        }
      })
    },
    icons: { ...current.icons, 'custom-audience': ChartLine }
  };
};

/** What the plugin touches in a config, on either side: the panel routes, the widgets, the icon map. */
type PanelPart = {
  panel?: { routes?: Record<string, unknown>; components?: { widgets?: DashboardWidget[] } };
  icons?: Record<string, unknown>;
};
