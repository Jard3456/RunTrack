import assert from "node:assert/strict";
import { test } from "node:test";
import { buildStats } from "./stats.js";

const runs = [
  { startedAt: new Date("2026-12-28T12:00:00Z"), distanceKm: 5, durationSeconds: 1500 },
  { startedAt: new Date("2027-01-01T03:00:00Z"), distanceKm: 10, durationSeconds: 3600 },
];

test("agrupa por semana y por mes en hora de Guatemala", () => {
  const stats = buildStats(runs);
  assert.equal(stats.weekly.length, 1);
  assert.equal(stats.weekly[0]!.distanceKm, 15);
  assert.deepEqual(stats.monthly.map((m) => m.period), ["2026-12"]);
});

test("calcula los records", () => {
  assert.deepEqual(buildStats(runs).records, { fiveKSeconds: 1500, tenKSeconds: 3600 });
});
