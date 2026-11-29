import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetDashboard,
  useGetSettings,
  useListMembers,
  useListAssignments,
  useListEvents,
  useGetPrayers,
  useGetWeather,
  useGetNews,
  useGetCommute,
  getGetDashboardQueryKey,
  getGetSettingsQueryKey,
  getListMembersQueryKey,
  getListAssignmentsQueryKey,
  getListEventsQueryKey,
  getGetPrayersQueryKey,
  getGetWeatherQueryKey,
  getGetNewsQueryKey,
  getGetCommuteQueryKey,
} from "@workspace/api-client-react";
import type { FamilyEvent } from "@workspace/api-client-react";
import { dayKey, safeTz } from "@/lib/time";

const SHARED = 30000;

export const useSettingsQ = () =>
  useGetSettings({ query: { refetchInterval: 60000, queryKey: getGetSettingsQueryKey() } });
export const useMembersQ = () =>
  useListMembers({ query: { refetchInterval: SHARED, queryKey: getListMembersQueryKey() } });
export const useAssignmentsQ = (enabled = true) =>
  useListAssignments({ query: { enabled, refetchInterval: enabled ? SHARED : false, queryKey: getListAssignmentsQueryKey() } });
export const useEventsQ = (enabled = true) =>
  useListEvents({ query: { enabled, refetchInterval: enabled ? SHARED : false, queryKey: getListEventsQueryKey() } });
export const usePrayersQ = (enabled = true) =>
  useGetPrayers({ query: { enabled, refetchInterval: enabled ? 60000 : false, queryKey: getGetPrayersQueryKey() } });
export const useDashboardQ = (enabled = true) =>
  useGetDashboard({ query: { enabled, refetchInterval: enabled ? SHARED : false, queryKey: getGetDashboardQueryKey() } });

// Information modules poll slowly: the server caches upstream data, and a failed request keeps the last good answer on screen.
const slow = (enabled: boolean, ms: number) => ({ enabled, refetchInterval: enabled ? ms : (false as const), retry: 1, staleTime: ms / 2 });
export const useWeatherQ = (enabled = true) =>
  useGetWeather({ query: { ...slow(enabled, 10 * 60_000), queryKey: getGetWeatherQueryKey() } });
export const useNewsQ = (enabled = true) =>
  useGetNews({ query: { ...slow(enabled, 10 * 60_000), queryKey: getGetNewsQueryKey() } });
export const useCommuteQ = (enabled = true) =>
  useGetCommute({ query: { ...slow(enabled, 60_000), queryKey: getGetCommuteQueryKey() } });

export function useTz() {
  const { data } = useSettingsQ();
  return safeTz(data?.timezone);
}

export function useInvalidate() {
  const qc = useQueryClient();
  return (which: Array<"settings" | "members" | "assignments" | "events" | "prayers" | "weather">) => {
    const map = {
      settings: getGetSettingsQueryKey(),
      members: getListMembersQueryKey(),
      assignments: getListAssignmentsQueryKey(),
      events: getListEventsQueryKey(),
      prayers: getGetPrayersQueryKey(),
      weather: getGetWeatherQueryKey(),
    };
    which.forEach((w) => qc.invalidateQueries({ queryKey: map[w] }));
    qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
  };
}

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function eventSpan(e: FamilyEvent, tz: string) {
  if (e.allDay) return { start: e.startAt.slice(0, 10), end: e.endAt.slice(0, 10) };
  const endMs = new Date(e.endAt).getTime() - 1;
  const start = dayKey(e.startAt, tz);
  const end = dayKey(new Date(Math.max(endMs, new Date(e.startAt).getTime())), tz);
  return { start, end };
}

export function eventsOn(events: FamilyEvent[] | undefined, key: string, tz: string) {
  return (events ?? [])
    .filter((e) => {
      const s = eventSpan(e, tz);
      return s.start <= key && key <= s.end;
    })
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.startAt.localeCompare(b.startAt));
}

export function errMsg(e: unknown) {
  if (!e) return "Something went wrong";
  if (e instanceof Error) return e.message;
  return String(e);
}
