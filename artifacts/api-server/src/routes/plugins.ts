import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, householdPlugins, households } from "@workspace/db";
import * as s from "@workspace/api-zod";
import { defaultSettings, getHousehold } from "../lib/household";
import { inputError, listHouseholdPlugins, pluginDefinitions, validatePluginUpdate } from "../lib/plugins";
import { assertPublicUrl } from "../lib/external";
import { getIntegrationStates } from "../lib/integrations";

const router: IRouter = Router();
router.get("/session", async (req, res): Promise<void> => {
  const [profile] = await db.select().from(households).where(eq(households.id, req.householdId));
  const prefs = await getHousehold(req.householdId);
  res.json(s.GetSessionResponse.parse({
    authenticated: !req.isDemo, demo: req.isDemo, onboarded: profile?.onboarded ?? false,
    householdName: prefs.familyName,
  }));
});
router.post("/onboarding", async (req, res): Promise<void> => {
  const p = s.CompleteOnboardingBody.safeParse(req.body);
  if (!p.success) throw inputError("Check your household details and plugin selection.");
  const wanted = new Set(p.data.plugins);
  if (p.data.plugins.length !== wanted.size || [...wanted].some(id => !pluginDefinitions.some(d => d.id === id && d.availability === "available"))) {
    throw inputError("Choose only available plugins, without duplicates.");
  }
  // Onboarding enables only modules with no required custom content.
  for (const def of pluginDefinitions.filter(d => wanted.has(d.id))) {
    validatePluginUpdate(def, def.defaultConfig, true);
    if (def.dependencies.some(id => !wanted.has(id))) throw inputError(`${def.name} requires its dependent plugins to be enabled.`);
  }
  try { new Intl.DateTimeFormat("en", { timeZone: p.data.settings.timezone }); }
  catch { throw inputError("Choose a valid IANA timezone."); }
  const preferences = { ...p.data.settings, demo: false };
  await db.transaction(async tx => {
    const [existing] = await tx.select().from(households).where(eq(households.id, req.householdId));
    if (existing?.onboarded) throw inputError("This household is already set up. Use Settings to make changes.", 409);
    await tx.insert(households).values({ id: req.householdId, preferences, onboarded: true })
      .onConflictDoUpdate({ target: households.id, set: { preferences, onboarded: true } });
    for (const [position, def] of pluginDefinitions.entries()) {
      await tx.insert(householdPlugins).values({
        householdId: req.householdId, pluginId: def.id, enabled: wanted.has(def.id),
        config: def.defaultConfig, configVersion: def.version, position,
      }).onConflictDoUpdate({ target: [householdPlugins.householdId, householdPlugins.pluginId],
        set: { enabled: wanted.has(def.id) } });
    }
  });
  res.json(s.CompleteOnboardingResponse.parse({
    authenticated: true, demo: false, onboarded: true, householdName: preferences.familyName,
  }));
});
router.get("/plugins", async (req, res): Promise<void> => {
  res.json(s.ListPluginsResponse.parse(await listHouseholdPlugins(req.householdId)));
});
// Static path must be registered before /plugins/:id.
router.put("/plugins/order", async (req, res): Promise<void> => {
  const p = s.ReorderPluginsBody.safeParse(req.body);
  if (!p.success) throw inputError("Invalid plugin order.");
  const available = pluginDefinitions.filter(d => d.availability === "available");
  if (p.data.ids.length !== available.length || new Set(p.data.ids).size !== available.length ||
      available.some(d => !p.data.ids.includes(d.id))) {
    throw inputError("Include every available plugin exactly once when saving display order.");
  }
  await db.transaction(async tx => {
    for (const [position, id] of p.data.ids.entries()) {
      const def = available.find(d => d.id === id)!;
      await tx.insert(householdPlugins).values({
        householdId: req.householdId, pluginId: id, enabled: def.defaultEnabled,
        config: def.defaultConfig, configVersion: def.version, position,
      }).onConflictDoUpdate({ target: [householdPlugins.householdId, householdPlugins.pluginId], set: { position } });
    }
  });
  res.json(s.ReorderPluginsResponse.parse(await listHouseholdPlugins(req.householdId)));
});
router.put("/plugins/:id", async (req, res): Promise<void> => {
  const params = s.UpdatePluginParams.safeParse(req.params);
  const p = s.UpdatePluginBody.safeParse(req.body);
  if (!params.success || !p.success) throw inputError("Invalid plugin settings.");
  const def = pluginDefinitions.find(d => d.id === params.data.id);
  if (!def) throw inputError("Plugin not found.", 404);
  const config = validatePluginUpdate(def, p.data.config, p.data.enabled);
  // Reject feed addresses that point at this network before saving them, not later when fetching.
  for (const feed of config.feeds ?? []) await assertPublicUrl(feed.url);
  // Serialize settings updates by household so a calendar/reminder dependency cannot race.
  await db.transaction(async tx => {
    await tx.insert(households).values({ id: req.householdId, preferences: defaultSettings }).onConflictDoNothing();
    await tx.select().from(households).where(eq(households.id, req.householdId));
    const stored = await tx.select().from(householdPlugins).where(eq(householdPlugins.householdId, req.householdId));
    if (p.data.enabled) {
      for (const dep of def.dependencies) {
        const row = stored.find(r => r.pluginId === dep);
        const depDef = pluginDefinitions.find(d => d.id === dep)!;
        if (!(row?.enabled ?? depDef.defaultEnabled)) throw inputError(`Enable ${depDef.name} before enabling ${def.name}.`);
      }
    }
    const position = stored.find(r => r.pluginId === def.id)?.position ?? pluginDefinitions.indexOf(def);
    await tx.insert(householdPlugins).values({
      householdId: req.householdId, pluginId: def.id, enabled: p.data.enabled,
      config, configVersion: def.version, position,
    }).onConflictDoUpdate({ target: [householdPlugins.householdId, householdPlugins.pluginId],
      set: { enabled: p.data.enabled, config, configVersion: def.version } });
    if (!p.data.enabled) {
      for (const dependent of pluginDefinitions.filter(d => d.dependencies.includes(def.id))) {
        await tx.update(householdPlugins).set({ enabled: false }).where(and(
          eq(householdPlugins.householdId, req.householdId), eq(householdPlugins.pluginId, dependent.id),
        ));
      }
    }
  });
  const updated = (await listHouseholdPlugins(req.householdId)).find(d => d.id === def.id)!;
  res.json(s.UpdatePluginResponse.parse(updated));
});
router.get("/integrations", async (req, res): Promise<void> => {
  res.json(s.ListIntegrationsResponse.parse(await getIntegrationStates({ householdId: req.householdId })));
});
export default router;
