import { test } from "node:test";
import assert from "node:assert/strict";
import { neuralModel } from "./speech-preferences.ts";

test("existing households retain the standard engine", () => {
  assert.equal(neuralModel({}, "Dinner is ready"), null);
  assert.equal(neuralModel({ speechEngine: "legacy" }, "Dinner is ready"), null);
});

test("natural models map to supported lightweight variants", () => {
  assert.equal(neuralModel({ speechEngine: "kitten-nano" }, "Dinner is ready!"), "nano-int8");
  assert.equal(neuralModel({ speechEngine: "kitten-micro" }, "Prayer in 10 minutes."), "micro");
});

test("non-English speech is left to the existing engine", () => {
  const prefs = { speechEngine: "kitten-nano" } as const;
  assert.equal(neuralModel(prefs, "حان وقت الصلاة"), null);
  assert.equal(neuralModel(prefs, "Time for صلاة"), null);
  assert.equal(neuralModel(prefs, "Bonjour", "fr-FR"), null);
});
