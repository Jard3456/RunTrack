import assert from "node:assert/strict";
import { test } from "node:test";
import { startingVolume } from "./volume.js";

const now = new Date("2027-02-01T12:00:00Z");
const ago = (days: number, distanceKm = 5) => ({ startedAt: new Date(now.getTime() - days * 86_400_000), distanceKm });

test("sin datos suficientes usa el nivel", () => {
  assert.deepEqual(startingVolume("INTERMEDIATE", [ago(1), ago(2), ago(3), ago(4)], now),
    { weeklyKm: 20, source: "level" });
});

test("con datos suficientes usa el promedio semanal", () => {
  assert.deepEqual(startingVolume("ADVANCED", [ago(28), ago(21), ago(14), ago(7)], now),
    { weeklyKm: 5, source: "history" });
});

test("ignora carreras de hace mas de 4 semanas", () => {
  assert.equal(startingVolume("BEGINNER", [ago(60), ago(50), ago(40), ago(30)], now).source, "level");
});
