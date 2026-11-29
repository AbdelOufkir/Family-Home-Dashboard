import { z } from "zod";
import { cached, fetchPublicText } from "./external";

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

export async function getWeather(q: WeatherQuery) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: q.latitude.toFixed(3), longitude: q.longitude.toFixed(3),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    temperature_unit: q.units === "imperial" ? "fahrenheit" : "celsius",
    wind_speed_unit: q.units === "imperial" ? "mph" : "kmh",
    forecast_days: String(q.days), timezone: q.timezone,
  }).toString();
  return cached(`weather:${url.search}`, 10 * 60_000, async () => {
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
  });
}
