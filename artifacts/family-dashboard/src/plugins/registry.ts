import { lazy } from "react";
import type { PluginRenderer } from "./types";

const content = lazy(() => import("./widgets/content-widget"));

/** Single source of truth mapping server plugin ids to renderers. Add new modules here. */
export const PLUGIN_REGISTRY: Record<string, PluginRenderer> = {
  flights: { wall: { pinned: true, detailPriority: 9 }, component: lazy(() => import("./widgets/flight-widget")), span: { dashboard: "lg:col-span-6", display: "lg:col-span-6" } },
  clock: { wall: { pinned: true, detailPriority: 0 }, component: lazy(() => import("./widgets/clock-widget")), span: { dashboard: "lg:col-span-7", display: "lg:col-span-7" } },
  "prayer-times": { wall: { pinned: true }, component: lazy(() => import("./widgets/prayer-widget")), span: { dashboard: "lg:col-span-5", display: "lg:col-span-5 lg:row-span-2" } },
  "family-calendar": { component: lazy(() => import("./widgets/calendar-widget")), span: { dashboard: "lg:col-span-6", display: "lg:col-span-7 xl:col-span-4" } },
  schoolwork: { component: lazy(() => import("./widgets/schoolwork-widget")), span: { dashboard: "lg:col-span-6", display: "lg:col-span-7 xl:col-span-3" } },
  "google-classroom": { component: lazy(() => import("./widgets/classroom-widget")), span: { dashboard: "lg:col-span-6", display: "lg:col-span-5 xl:col-span-3" } },
  "quran-journey": { wall: { wide: true, intermediate: true }, component: lazy(() => import("./widgets/quran-journey-widget")), span: { dashboard: "lg:col-span-12", display: "lg:col-span-12" } },
  adhkar: { component: lazy(() => import("./widgets/adhkar-widget")), span: { dashboard: "lg:col-span-6", display: "lg:col-span-6" } },
  "islamic-texts": { component: content, span: { dashboard: "lg:col-span-6", display: "lg:col-span-6" } },
  "book-quotes": { component: content, span: { dashboard: "lg:col-span-6", display: "lg:col-span-6" } },
  weather: { component: lazy(() => import("./widgets/weather-widget")), span: { dashboard: "lg:col-span-6", display: "lg:col-span-5 xl:col-span-4" } },
  "local-news": { wall: { intermediate: true }, component: lazy(() => import("./widgets/news-widget")), span: { dashboard: "lg:col-span-6", display: "lg:col-span-7 xl:col-span-5" } },
  commute: { wall: { wide: true }, component: lazy(() => import("./widgets/commute-widget")), span: { dashboard: "lg:col-span-6", display: "lg:col-span-12 xl:col-span-8" } },
  "event-reminders": { component: lazy(() => import("./widgets/reminders-widget")), span: { dashboard: "lg:col-span-12", display: "lg:col-span-12" } },
};
