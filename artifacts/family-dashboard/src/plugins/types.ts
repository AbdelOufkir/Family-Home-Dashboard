import type { ComponentType, LazyExoticComponent } from "react";
import type { DashboardPlugin } from "@workspace/api-client-react";

export type PluginVariant = "dashboard" | "display";

export interface PluginWidgetProps {
  plugin: DashboardPlugin;
  variant: PluginVariant;
  readOnly: boolean;
  /** ids of every active plugin, so widgets can adapt (e.g. hide stats for disabled modules) */
  activeIds: Set<string>;
}

export interface PluginRenderer {
  component: LazyExoticComponent<ComponentType<PluginWidgetProps>>;
  /** grid span classes on a 12-col grid */
  span: Record<PluginVariant, string>;
}
