import { homeworkPollMinutes } from "./lib/homework-schedule";
import { syncInbox } from "./lib/homework-inbox";
import { HOUSEHOLD_ID } from "./lib/parent-auth";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { runMigrations } from "@workspace/db";
import app from "./app";
import { logger } from "./lib/logger";
import { pinConfigured } from "./lib/parent-auth";

const port = Number(process.env["PORT"] ?? 5000);
if (Number.isNaN(port) || port <= 0) throw new Error(`Invalid PORT value: "${process.env["PORT"]}"`);

// The bundle lives in artifacts/api-server/dist; migrations and the web build sit beside it in the repo.
const here = typeof __dirname === "string" ? __dirname : process.cwd();
const migrations = process.env.MIGRATIONS_DIR ?? path.resolve(here, "../../../lib/db/drizzle");
const web = process.env.WEB_DIR ?? path.resolve(here, "../../family-dashboard/dist/public");

await runMigrations(migrations);

// One process serves the API and the dashboard, so the Pi needs no separate web server.
if (fs.existsSync(path.join(web, "index.html"))) {
  // The unattended wall display and its embedded players never need camera access.
  app.get("/display", (_req, res, next) => {
    res.set("Permissions-Policy", "camera=()");
    next();
  });
  app.use(express.static(web, { index: false, maxAge: "1h" }));
  app.get(/^\/(?!api\/).*/, (_req, res) => { res.sendFile(path.join(web, "index.html")); });
  logger.info({ web }, "Serving dashboard");
}

if (!pinConfigured()) {
  logger.warn("PARENT_PIN is not set: anyone on your network can change the dashboard. Set PARENT_PIN to require a PIN.");
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }
  logger.info({ port }, "Server listening");
});

// Poll while the server is awake. A restart also catches up after idle periods.
const pollInbox = (trigger: "startup" | "scheduled") => void syncInbox(HOUSEHOLD_ID, trigger).catch(() => logger.warn("Homework inbox sync unavailable"));
setInterval(() => pollInbox("scheduled"), homeworkPollMinutes(process.env.HOMEWORK_POLL_MINUTES) * 60_000).unref();
pollInbox("startup");
