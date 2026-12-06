import { Router, type IRouter } from "express";
import { GetCommuteResponse, GetNewsResponse, GetWeatherResponse } from "@workspace/api-zod";
import { getHousehold } from "../lib/household";
import { getNews } from "../lib/news";
import { inputError, listHouseholdPlugins } from "../lib/plugins";
import { getNjtBoard } from "../lib/transit";
import { getNjtLive } from "../lib/njt-rail";
import { getPathBoard, type PathDirection, type PathStation } from "../lib/path";
import { getWeather } from "../lib/weather";

const router: IRouter = Router();

async function activePlugin(householdId: string, id: string) {
  const plugin = (await listHouseholdPlugins(householdId)).find(p => p.id === id);
  if (!plugin?.enabled) throw inputError("Turn this module on in Settings first.", 409);
  return plugin;
}
// Upstream outages are reported as 502 with a plain message, never the provider's response body.
const upstream = (what: string) => Object.assign(new Error(`${what} right now. It will retry automatically.`), { status: 502, expose: true });

router.get("/weather", async (req, res): Promise<void> => {
  const plugin = await activePlugin(req.householdId, "weather");
  const home = await getHousehold(req.householdId);
  try {
    res.json(GetWeatherResponse.parse(await getWeather({
      latitude: home.latitude, longitude: home.longitude, timezone: home.timezone, city: home.city,
      units: plugin.config.units ?? "imperial", days: plugin.config.days ?? 5,
    })));
  } catch (err) { req.log.warn({ err }, "Weather lookup failed"); throw upstream("Weather is unavailable"); }
});

router.get("/news", async (req, res): Promise<void> => {
  const plugin = await activePlugin(req.householdId, "local-news");
  const feeds = plugin.config.feeds ?? [];
  if (!feeds.length) throw inputError("Add a news feed in Settings first.", 409);
  const news = await getNews({ feeds, maxItems: plugin.config.maxItems ?? 10 });
  if (news.feeds.every(f => !f.ok)) throw upstream("The news feeds could not be loaded");
  res.json(GetNewsResponse.parse(news));
});

router.get("/commute", async (req, res): Promise<void> => {
  const plugin = await activePlugin(req.householdId, "commute");
  const [path, njt, njtLive] = await Promise.all([
    getPathBoard((plugin.config.pathStation ?? "NWK") as PathStation, (plugin.config.pathDirection ?? "ToNY") as PathDirection),
    getNjtBoard({
      keywords: plugin.config.keywords ?? [], hideElevator: plugin.config.hideElevator ?? true,
      maxItems: plugin.config.maxItems ?? 3,
    }),
    getNjtLive(plugin.config.njtFrom ?? "ED", plugin.config.njtTo ?? "NP", plugin.config.njtTrains ?? 3, plugin.config.njtDirections ?? "both", req.log),
  ]);
  if (!path.ok && !njt.ok && !njtLive.ok) throw upstream("Commute information is unavailable");
  res.json(GetCommuteResponse.parse({ path, njt, njtLive, updatedAt: new Date().toISOString() }));
});
export default router;
