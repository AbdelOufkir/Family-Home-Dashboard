import { z } from "zod";
import { cached, fetchPublicText } from "./external";
import { logger } from "./logger";

const WMO: Record<number, string> = {
  0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Freezing fog",
  51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 56: "Freezing drizzle", 57: "Freezing drizzle",
  61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain",
  71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains",
  80: "Light showers", 81: "Showers", 82: "Heavy showers", 85: "Snow showers", 86: "Heavy snow showers",
  95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with hail",
};
export const describeWeather = (code: number) => WMO[code] ?? "Unknown";

const reply = z.object({
  current: z.object({
    temperature_2m: z.number(), apparent_temperature: z.number(), relative_humidity_2m: z.number(),
    weather_code: z.number(), wind_speed_10m: z.number(), is_day: z.number(),
  }),
  daily: z.object({
    time: z.array(z.string()), weather_code: z.array(z.number()),
    temperature_2m_max: z.array(z.number()), temperature_2m_min: z.array(z.number()),
    precipitation_probability_max: z.array(z.number().nullable()),
  }),
});

export interface WeatherQuery { latitude: number; longitude: number; timezone: string; units: "imperial" | "metric"; days: number; city: string }

type Weather = {
  location: string; units: "imperial" | "metric";
  current: { temperature: number; feelsLike: number; code: number; description: string; isDay: boolean; windSpeed: number; humidity: number };
  daily: { date: string; high: number; low: number; code: number; description: string; precipitationChance: number }[];
  updatedAt: string;
};

async function fromOpenMeteo(q: WeatherQuery): Promise<Weather> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: q.latitude.toFixed(3), longitude: q.longitude.toFixed(3),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    temperature_unit: q.units === "imperial" ? "fahrenheit" : "celsius",
    wind_speed_unit: q.units === "imperial" ? "mph" : "kmh",
    forecast_days: String(q.days), timezone: q.timezone,
  }).toString();
  const data = reply.parse(JSON.parse(await fetchPublicText(url.toString(), { accept: "application/json", maxBytes: 200_000 })));
  return {
    location: q.city, units: q.units,
    current: {
      temperature: Math.round(data.current.temperature_2m), feelsLike: Math.round(data.current.apparent_temperature),
      code: data.current.weather_code, description: describeWeather(data.current.weather_code),
      isDay: data.current.is_day === 1, windSpeed: Math.round(data.current.wind_speed_10m),
      humidity: Math.round(data.current.relative_humidity_2m),
    },
    daily: data.daily.time.map((date, i) => ({
      date, high: Math.round(data.daily.temperature_2m_max[i]!), low: Math.round(data.daily.temperature_2m_min[i]!),
      code: data.daily.weather_code[i]!, description: describeWeather(data.daily.weather_code[i]!),
      precipitationChance: data.daily.precipitation_probability_max[i] ?? 0,
    })),
    updatedAt: new Date().toISOString(),
  };
}

// ---- Fallback: MET Norway (free, no key, worldwide) -----------------------------------------

const metReply = z.object({
  properties: z.object({
    timeseries: z.array(z.object({
      time: z.string(),
      data: z.object({
        instant: z.object({ details: z.object({
          air_temperature: z.number(), relative_humidity: z.number().optional(), wind_speed: z.number().optional(),
        }) }),
        next_1_hours: z.object({ summary: z.object({ symbol_code: z.string() }) }).optional(),
        next_6_hours: z.object({
          summary: z.object({ symbol_code: z.string() }),
          details: z.object({ probability_of_precipitation: z.number().optional() }).optional(),
        }).optional(),
        next_12_hours: z.object({ summary: z.object({ symbol_code: z.string() }) }).optional(),
      }),
    })).min(1),
  }),
});

/** Maps a MET Norway symbol (for example "lightrainshowers_day") to the nearest WMO code. */
export function metSymbolToWmo(symbol: string): number {
  const s = symbol.replace(/_(day|night|polartwilight)$/, "");
  if (s.includes("thunder")) return 95;
  const showers = s.includes("showers");
  const light = s.startsWith("light"), heavy = s.startsWith("heavy");
  if (s.includes("sleet")) return 67;
  if (s.includes("snow")) return showers ? (heavy ? 86 : 85) : heavy ? 75 : light ? 71 : 73;
  if (s.includes("rain")) return showers ? (heavy ? 82 : light ? 80 : 81) : heavy ? 65 : light ? 61 : 63;
  if (s === "clearsky") return 0;
  if (s === "fair") return 1;
  if (s === "partlycloudy") return 2;
  if (s === "cloudy") return 3;
  if (s === "fog") return 45;
  return 3;
}

const localDate = (iso: string, timezone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
const localHour = (iso: string, timezone: string) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" }).format(new Date(iso)));

/** Converts a MET Norway locationforecast reply into the dashboard's weather shape. */
export function parseMetNorway(raw: unknown, q: WeatherQuery, now = new Date()): Weather {
  const series = metReply.parse(raw).properties.timeseries;
  const temp = (c: number) => Math.round(q.units === "imperial" ? c * 9 / 5 + 32 : c);
  const wind = (ms: number) => Math.round(q.units === "imperial" ? ms * 2.23694 : ms * 3.6);
  const first = series[0]!;
  const d = first.data.instant.details;
  const rh = d.relative_humidity ?? 50, ws = d.wind_speed ?? 0;
  // Apparent temperature (Steadman), because MET does not provide one.
  const vapour = (rh / 100) * 6.105 * Math.exp((17.27 * d.air_temperature) / (237.7 + d.air_temperature));
  const feels = d.air_temperature + 0.33 * vapour - 0.7 * ws - 4;
  const nowSymbol = first.data.next_1_hours?.summary.symbol_code ?? first.data.next_6_hours?.summary.symbol_code ?? "cloudy";
  const code = metSymbolToWmo(nowSymbol);

  const days = new Map<string, typeof series>();
  for (const e of series) {
    const date = localDate(e.time, q.timezone);
    days.set(date, [...(days.get(date) ?? []), e]);
  }
  const daily = [...days.entries()].slice(0, q.days).map(([date, entries]) => {
    const temps = entries.map(e => e.data.instant.details.air_temperature);
    // Describe the day by the forecast period closest to midday.
    const noon = entries.reduce((best, e) =>
      Math.abs(localHour(e.time, q.timezone) - 12) < Math.abs(localHour(best.time, q.timezone) - 12) ? e : best);
    const symbol = noon.data.next_6_hours?.summary.symbol_code ?? noon.data.next_12_hours?.summary.symbol_code
      ?? noon.data.next_1_hours?.summary.symbol_code ?? "cloudy";
    const chances = entries.map(e => e.data.next_6_hours?.details?.probability_of_precipitation).filter((n): n is number => typeof n === "number");
    const dayCode = metSymbolToWmo(symbol);
    return {
      date, high: temp(Math.max(...temps)), low: temp(Math.min(...temps)),
      code: dayCode, description: describeWeather(dayCode),
      precipitationChance: chances.length ? Math.round(Math.max(...chances)) : 0,
    };
  });
  return {
    location: q.city, units: q.units,
    current: {
      temperature: temp(d.air_temperature), feelsLike: temp(feels), code, description: describeWeather(code),
      isDay: !nowSymbol.endsWith("_night"), windSpeed: wind(ws), humidity: Math.round(rh),
    },
    daily, updatedAt: now.toISOString(),
  };
}

async function fromMetNorway(q: WeatherQuery): Promise<Weather> {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${q.latitude.toFixed(4)}&lon=${q.longitude.toFixed(4)}`;
  // MET Norway asks every client to identify itself. Set WEATHER_USER_AGENT to
  // "your-app-name contact@example.com" if you run your own copy.
  const userAgent = process.env.WEATHER_USER_AGENT || "sakina-family-dashboard/1.0 (open-source self-hosted family dashboard)";
  return parseMetNorway(JSON.parse(await fetchPublicText(url, { accept: "application/json", maxBytes: 1_000_000, userAgent })), q);
}

export async function getWeather(q: WeatherQuery): Promise<Weather> {
  const key = `weather:${q.latitude.toFixed(3)},${q.longitude.toFixed(3)},${q.timezone},${q.units},${q.days},${q.city}`;
  return cached(key, 10 * 60_000, async () => {
    try {
      return await fromOpenMeteo(q);
    } catch (err) {
      logger.warn({ err }, "Open-Meteo failed, trying MET Norway");
      return fromMetNorway(q);
    }
  });
}
