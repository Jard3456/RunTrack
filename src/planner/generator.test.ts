import assert from "node:assert/strict";
import { test } from "node:test";
import { generatePlan } from "./generator.js";

const today = new Date("2027-01-01T12:00:00Z");
const base = { goal: "IMPROVE_5K" as const, days: [2, 3, 5, 0], today,
  targetDate: new Date("2027-03-28T12:00:00Z"), weeklyKm: 20, current5kSeconds: 1680 };

test("solo programa los dias elegidos, antes de la carrera y sin fechas pasadas", () => {
  for (const s of generatePlan(base)) {
    assert.ok(base.days.includes(s.scheduledDate.getUTCDay()));
    assert.ok(s.scheduledDate < base.targetDate && s.scheduledDate > today);
  }
});

test("el volumen semanal no pasa de 1.4 veces el actual", () => {
  const plan = generatePlan(base);
  for (let i = 0; i < plan.length; i += 4) {
    const km = plan.slice(i, i + 4).reduce((sum, s) => sum + s.targetDistanceKm!, 0);
    assert.ok(km <= 28.3, `semana con ${km} km`);
  }
});

test("un principiante no puede entrenar dias seguidos", () => {
  assert.throws(() => generatePlan({ ...base, goal: "FIRST_5K", days: [1, 2, 4] }));
});

test("un principiante termina corriendo 30 minutos", () => {
  const plan = generatePlan({ ...base, goal: "FIRST_5K", days: [1, 3, 5] });
  assert.equal(plan.at(-1)!.title, "Carrera continua");
});

test("rechaza fechas demasiado cercanas", () => {
  assert.throws(() => generatePlan({ ...base, targetDate: new Date("2027-01-20T12:00:00Z") }));
});
