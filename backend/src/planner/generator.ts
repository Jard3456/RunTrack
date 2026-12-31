export type PlanInput = {
  goal: "FIRST_5K" | "IMPROVE_5K";
  days: number[]; // dias en los que puede correr: 0 = domingo ... 6 = sabado
  sessionsPerWeek: number;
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

// Distancia en dias entre dos dias de la semana (domingo y lunes estan seguidos)
const distance = (a: number, b: number) => Math.min((a - b + 7) % 7, (b - a + 7) % 7);

// De los dias disponibles elige los "count" mejor repartidos, para dejar el mayor descanso posible
function pickDays(available: number[], count: number) {
  const options: number[][] = [];
  const combine = (from: number, chosen: number[]) => {
    if (chosen.length === count) {
      options.push(chosen);
      return;
    }
    for (let i = from; i < available.length; i++) combine(i + 1, [...chosen, available[i]!]);
  };
  combine(0, []);

  // Primero el descanso mas corto entre sesiones, luego el siguiente; al final prefiere fin de semana
  const score = (days: number[]) => [
    ...days.map((d, i) => (days[(i + 1) % days.length]! - d + 7) % 7).sort((a, b) => a - b),
    days.includes(0) ? 1 : 0,
    days.includes(6) ? 1 : 0,
  ];
  return options.sort((a, b) => compare(score(b), score(a)))[0]!;
}

function compare(a: number[], b: number[]) {
  const i = a.findIndex((value, index) => value !== b[index]);
  return i === -1 ? 0 : a[i]! - b[i]!;
}

// Tirada larga y sesion de calidad nunca en dias seguidos; la larga, de preferencia domingo o sabado
function hardDays(days: number[]) {
  const pairs = days.flatMap((long) =>
    days.filter((quality) => distance(long, quality) >= 2).map((quality) => ({ long, quality })));
  const score = (p: { long: number; quality: number }) =>
    [p.long === 0 ? 2 : p.long === 6 ? 1 : 0, distance(p.long, p.quality), p.long];
  return pairs.sort((a, b) => compare(score(b), score(a)))[0]!;
}

export function generatePlan(input: PlanInput): PlannedSession[] {
  const { goal, targetDate, today, weeklyKm, current5kSeconds, sessionsPerWeek } = input;
  const availableDays = [...new Set(input.days)].sort((a, b) => a - b);
  const first = goal === "FIRST_5K";

  if (availableDays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) throw new Error("Dias no validos");

  if (first) {
    if (sessionsPerWeek !== 3) throw new Error("El plan de primeros 5 km es de 3 entrenamientos por semana");
  } else if (!Number.isInteger(sessionsPerWeek) || sessionsPerWeek < 3 || sessionsPerWeek > 6) {
    throw new Error("Elige entre 3 y 6 entrenamientos por semana; al menos un dia debe ser de descanso");
  }
  if (availableDays.length < sessionsPerWeek) {
    throw new Error(`Marca al menos ${sessionsPerWeek} dias en los que puedas correr`);
  }

  const days = pickDays(availableDays, sessionsPerWeek);

  if (first) {
    if (days.some((d) => days.includes((d + 1) % 7))) {
      throw new Error("Para empezar necesitas 3 dias que no sean seguidos; marca mas dias disponibles");
    }
  } else {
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

  const { long: longDay, quality: qualityDay } = hardDays(days);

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
  const share = { 3: [0.4, 0.25], 4: [0.33, 0.22], 5: [0.28, 0.2], 6: [0.25, 0.18] }[dayCount as 3 | 4 | 5 | 6];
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
