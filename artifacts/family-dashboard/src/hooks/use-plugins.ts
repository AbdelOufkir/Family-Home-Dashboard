import { useMemo } from "react";
import {
  useListPlugins,
  useGetSession,
  useListIntegrations,
  getListPluginsQueryKey,
  getGetSessionQueryKey,
  getListIntegrationsQueryKey,
} from "@workspace/api-client-react";
import type { DashboardPlugin } from "@workspace/api-client-react";

const POLL = 30000;

export const usePluginsQ = () => useListPlugins({ query: { refetchInterval: POLL, queryKey: getListPluginsQueryKey() } });
export const useSessionQ = () => useGetSession({ query: { refetchInterval: POLL, queryKey: getGetSessionQueryKey() } });
export const useIntegrationsQ = () => useListIntegrations({ query: { refetchInterval: 60000, queryKey: getListIntegrationsQueryKey() } });

export const byOrder = (a: DashboardPlugin, b: DashboardPlugin) => a.order - b.order;

/** Enabled + available plugins in server order, plus a Set of their ids. */
export function useActivePlugins() {
  const q = usePluginsQ();
  const active = useMemo(() => (q.data ?? []).filter((p) => p.enabled && p.availability === "available").sort(byOrder), [q.data]);
  const ids = useMemo(() => new Set(active.map((p) => p.id)), [active]);
  return { ...q, active, ids };
}
