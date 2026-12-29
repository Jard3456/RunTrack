export type PlanInput = {
  goal: "FIRST_5K" | "IMPROVE_5K";
  days: number[]; // 0 = domingo ... 6 = sabado
  targetDate: Date;
  today: Date;
  weeklyKm: number;
  current5kSeconds?: number;
};

export type PlannedSession = {
  scheduledDate: Date;
  workoutType: "EASY_RUN" | "LONG_RUN" | "INTERVALS" | "TEMPO";
  title: string;
  description: string;
  targetDistanceKm?: number;
  targetDurationMin?: number;
  targetPaceMin?: number; // segundos por km (ritmo mas rapido)
  targetPaceMax?: number; // segundos por km (ritmo mas lento)
};

const DAY = 86_400_000;
const round1 = (n: number) => Math.round(n * 10) / 10;

export function generatePlan(input: PlanInput): PlannedSession[] {
  const { goal, targetDate, today, weeklyKm, current5kSeconds } = input;
  const days = [...new Set(input.days)];
  const first = goal === "FIRST_5K";

  if (days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) throw new Error("Dias no validos");

  if (first) {
    const consecutive = days.some((d) => days.includes((d + 1) % 7));
    if (days.length !== 3 || consecutive) throw new Error("Elige 3 dias que no sean seguidos");
  } else {
    if (days.length < 3 || days.length > 5) throw new Error("Elige entre 3 y 5 dias");
    if (!(weeklyKm >= 10)) throw new Error("Para mejorar tu marca necesitas al menos 10 km por semana");
    if (!current5kSeconds || current5kSeconds < 780 || current5kSeconds > 3000) {
      throw new Error("Indica tu marca actual de 5 km (entre 13 y 50 minutos)");
    }
  }

  const minWeeks = first ? 8 : 6;
  const available = Math.floor((targetDate.getTime() - today.getTime() - DAY) / (7 * DAY));
  if (available < minWeeks) throw new Error(`La fecha debe dejar al menos ${minWeeks} semanas`);
  const weeks = Math.min(available, 16);
  const start = targetDate.getTime() - weeks * 7 * DAY;

  const longDay = days.includes(0) ? 0 : days.includes(6) ? 6 : Math.max(...days);
  const gap = (d: number) => Math.min((d - longDay + 7) % 7, (longDay - d + 7) % 7);
  const qualityDay = days.filter((d) => d !== longDay).sort((a, b) => gap(b) - gap(a))[0];

  const sessions: PlannedSession[] = [];
  let builds = 0;

  for (let week = 0; week < weeks; week++) {
    const taper = week === weeks - 1;
    const recovery = !taper && week % 4 === 3;
    const base = Math.min(Math.max(weeklyKm, 10), 40);
    const load = Math.min(base * 1.08 ** builds, base * 1.4, 45);
    const volume = load * (taper ? 0.6 : recovery ? 0.8 : 1);
    if (!taper && !recovery) builds++;

    for (let offset = 0; offset < 7; offset++) {
      const date = new Date(start + (week * 7 + offset) * DAY);
      const weekday = date.getUTCDay();
      if (!days.includes(weekday)) continue;

      sessions.push(
        first
          ? runWalk(date, week, weeks)
          : improve(date, week, weekday === longDay ? "long" : weekday === qualityDay ? "quality" : "easy",
              volume, days.length, current5kSeconds! / 5),
      );
    }
  }
  return sessions;
}

// [minutos corriendo, minutos caminando, repeticiones]
const LADDER = [[1, 2, 8], [2, 2, 6], [3, 2, 5], [5, 2, 4], [8, 2, 3], [10, 1, 3], [15, 1, 2], [30, 0, 1]] as const;

function runWalk(date: Date, week: number, weeks: number): PlannedSession {
  const [run, walk, reps] = LADDER[Math.round((week / (weeks - 1)) * (LADDER.length - 1))]!;
  return {
    scheduledDate: date,
    workoutType: "EASY_RUN",
    title: walk ? "Correr y caminar" : "Carrera continua",
    description: walk
      ? `Calienta 5 min caminando. Repite ${reps} veces: ${run} min corriendo suave y ${walk} min caminando.`
      : `Calienta 5 min caminando y corre ${run} min a ritmo comodo.`,
    targetDurationMin: 5 + (run + walk) * reps,
  };
}

function improve(date: Date, week: number, kind: "long" | "quality" | "easy",
  volume: number, dayCount: number, pace: number): PlannedSession {
  const share = { 3: [0.4, 0.25], 4: [0.33, 0.22], 5: [0.28, 0.2] }[dayCount as 3 | 4 | 5];
  const [longShare, qualityShare] = share as [number, number];
  const easyShare = (1 - longShare - qualityShare) / (dayCount - 2);
  const km = round1(volume * (kind === "long" ? longShare : kind === "quality" ? qualityShare : easyShare));

  const session = (workoutType: PlannedSession["workoutType"], title: string, description: string,
    fast: number, slow: number): PlannedSession => ({
    scheduledDate: date, workoutType, title, description, targetDistanceKm: km,
    targetPaceMin: Math.round(pace + fast), targetPaceMax: Math.round(pace + slow),
  });

  if (kind === "long") return session("LONG_RUN", "Tirada larga", "Ritmo comodo, puedes conversar.", 75, 105);
  if (kind === "easy") return session("EASY_RUN", "Carrera suave", "Ritmo comodo, puedes conversar.", 75, 105);
  return week % 2 === 0
    ? session("INTERVALS", "Series", "Calienta 1.5 km, haz series de 400 m con 90 s de trote y enfria. El ritmo objetivo es para las series.", -5, 5)
    : session("TEMPO", "Tempo", "Calienta 1 km, corre el bloque central al ritmo objetivo y enfria 1 km.", 20, 30);
}
