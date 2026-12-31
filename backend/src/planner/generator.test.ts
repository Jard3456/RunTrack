import assert from "node:assert/strict";
import { test } from "node:test";
import { generatePlan } from "./generator.js";

const today = new Date("2027-01-01T12:00:00Z");
const base = { goal: "IMPROVE_5K" as const, days: [2, 3, 5, 0], sessionsPerWeek: 4, today,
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
  assert.throws(() => generatePlan({ ...base, goal: "FIRST_5K", days: [1, 2, 3], sessionsPerWeek: 3 }));
});

test("un principiante termina corriendo 30 minutos", () => {
  const plan = generatePlan({ ...base, goal: "FIRST_5K", days: [1, 3, 5], sessionsPerWeek: 3 });
  assert.equal(plan.at(-1)!.title, "Carrera continua");
});

test("rechaza fechas demasiado cercanas", () => {
  assert.throws(() => generatePlan({ ...base, targetDate: new Date("2027-01-20T12:00:00Z") }));
});

const ALL = [0, 1, 2, 3, 4, 5, 6];
const weekdays = (plan: ReturnType<typeof generatePlan>) => new Set(plan.map((s) => s.scheduledDate.getUTCDay()));

test("programa solo la cantidad pedida aunque haya mas dias disponibles", () => {
  for (const n of [3, 4, 5, 6]) {
    assert.equal(weekdays(generatePlan({ ...base, days: ALL, sessionsPerWeek: n })).size, n);
  }
});

test("nunca pone dos sesiones exigentes en dias seguidos, con cualquier combinacion", () => {
  for (let mask = 0; mask < 128; mask++) {
    const days = ALL.filter((d) => mask & (1 << d));
    for (let n = 3; n <= Math.min(days.length, 6); n++) {
      const hard = generatePlan({ ...base, days, sessionsPerWeek: n }).filter((s) => s.workoutType !== "EASY_RUN");
      for (let i = 1; i < hard.length; i++) {
        const gap = (hard[i]!.scheduledDate.getTime() - hard[i - 1]!.scheduledDate.getTime()) / 86_400_000;
        assert.ok(gap >= 2, `dias ${days} con ${n} sesiones`);
      }
    }
  }
});

test("reparte las sesiones cuando hay dias de sobra", () => {
  const plan = generatePlan({ ...base, goal: "FIRST_5K", days: ALL, sessionsPerWeek: 3 });
  const days = weekdays(plan);
  assert.ok([...days].every((d) => !days.has((d + 1) % 7)));
});

test("no permite entrenar los 7 dias ni pedir mas sesiones que dias disponibles", () => {
  assert.throws(() => generatePlan({ ...base, days: ALL, sessionsPerWeek: 7 }));
  assert.throws(() => generatePlan({ ...base, days: [1, 3, 5], sessionsPerWeek: 4 }));
});
