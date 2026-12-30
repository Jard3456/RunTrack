import assert from "node:assert/strict";
import { test } from "node:test";
import { reduceLoad } from "./adjust.js";

const next = [{ id: "a", description: "Suave", targetDistanceKm: 6, targetDurationMin: null }];

test("reduce la carga tras dos sesiones muy duras", () => {
  assert.equal(reduceLoad([9, 8], next)[0]!.targetDistanceKm, 5.1);
});

test("no cambia nada si solo una fue dura", () => {
  assert.deepEqual(reduceLoad([9, 5], next), []);
});

test("no reduce dos veces la misma sesion", () => {
  assert.deepEqual(reduceLoad([9, 9], reduceLoad([9, 9], next)), []);
});
