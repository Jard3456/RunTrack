// Divide una sesion del plan en etapas. La pantalla y la voz salen de esta misma lista.
import type { Session } from "./api";
import { spokenPace } from "./coach";
import { time } from "./theme";

export type Step = {
  kind: "warmup" | "run" | "work" | "rest" | "cooldown";
  name: string;
  meters?: number; // la etapa termina por distancia...
  seconds?: number; // ...o por tiempo
  pace?: { fast: number; slow: number }; // segundos por km
};

export type StepProgress = { startMeters: number; startSeconds: number };

const round100 = (meters: number) => Math.round(meters / 100) * 100;

export function buildSteps(session: Session | null): Step[] {
  if (!session) return [];
  const total = Math.round(Number(session.targetDistanceKm ?? 0) * 1000);
  const pace = session.targetPaceMin && session.targetPaceMax
    ? { fast: session.targetPaceMin, slow: session.targetPaceMax } : null;

  // Ritmo suave para calentar y enfriar, calculado desde el ritmo objetivo de la sesion
  const easy = (fast: number, slow: number) =>
    pace ? { pace: { fast: pace.fast + fast, slow: pace.slow + slow } } : {};

  if (session.title === "Series" && total) {
    const long = total >= 3500;
    const warm = long ? 1500 : round100(total * 0.4);
    const cool = long ? 1000 : round100(total * 0.2);
    const reps = Math.min(12, Math.max(2, Math.floor((total - warm - cool) / 400)));
    const steps: Step[] = [{ kind: "warmup", name: "Calentamiento", meters: warm, ...easy(80, 100) }];
    for (let i = 1; i <= reps; i++) {
      steps.push({ kind: "work", name: `Serie ${i} de ${reps}`, meters: 400, ...(pace ? { pace } : {}) });
      if (i < reps) steps.push({ kind: "rest", name: "Descanso", seconds: 90 });
    }
    steps.push({ kind: "cooldown", name: "Enfriamiento", meters: Math.max(200, total - warm - reps * 400), ...easy(80, 100) });
    return steps;
  }

  if (session.title === "Tempo" && total) {
    const edge = total >= 3000 ? 1000 : round100(total * 0.3);
    return [
      { kind: "warmup", name: "Calentamiento", meters: edge, ...easy(55, 75) },
      { kind: "work", name: "Bloque de tempo", meters: total - 2 * edge, ...(pace ? { pace } : {}) },
      { kind: "cooldown", name: "Enfriamiento", meters: edge, ...easy(55, 75) },
    ];
  }

  if (session.targetDurationMin) {
    // Plan de primeros 5 km: caminata inicial y luego correr (con o sin caminata)
    const running = session.targetDurationMin - 5;
    const interval = session.description?.match(/(\d+) min corriendo suave y (\d+) min caminando/);
    const steps: Step[] = [{ kind: "warmup", name: "Calentamiento caminando", seconds: 300 }];
    if (!interval) return [...steps, { kind: "work", name: "Carrera continua", seconds: running * 60 }];

    const run = Number(interval[1]);
    const walk = Number(interval[2]);
    const reps = Math.max(1, Math.round(running / (run + walk))); // menos si la carga se redujo
    for (let i = 1; i <= reps; i++) {
      steps.push({ kind: "work", name: `Corre ${i} de ${reps}`, seconds: run * 60 });
      steps.push({ kind: "rest", name: "Camina", seconds: walk * 60 });
    }
    return steps;
  }

  return total ? [{ kind: "run", name: session.title, meters: total, ...(pace ? { pace } : {}) }] : [];
}

export const remaining = (step: Step, from: StepProgress, meters: number, seconds: number) =>
  step.meters ? step.meters - (meters - from.startMeters) : step.seconds! - (seconds - from.startSeconds);

export const distanceText = (meters: number) =>
  meters < 1000 ? `${Math.round(meters)} m` : `${Number((meters / 1000).toFixed(2))} km`;

export const goalText = (step: Step) =>
  step.meters ? distanceText(step.meters)
    : step.seconds! % 60 === 0 ? `${step.seconds! / 60} min` : `${step.seconds} s`;

export const paceText = (step: Step) =>
  step.pace ? `${time(step.pace.fast)} a ${time(step.pace.slow)} /km`
    : step.kind === "rest" ? "Trota suave o camina" : "Ritmo cómodo";

const spokenGoal = (step: Step) => {
  if (step.meters) {
    return step.meters < 1000 ? `${step.meters} metros`
      : step.meters === 1000 ? "1 kilómetro" : `${Number((step.meters / 1000).toFixed(2))} kilómetros`;
  }
  const s = step.seconds!;
  return s % 60 ? `${s} segundos` : s === 60 ? "1 minuto" : `${s / 60} minutos`;
};

export const announce = (step: Step) =>
  `${step.name}: ${spokenGoal(step)}.` +
  (step.pace ? ` Ritmo entre ${spokenPace(step.pace.fast)} y ${spokenPace(step.pace.slow)}.` : "") +
  (step.kind === "rest" && step.name === "Descanso" ? " Trota suave o camina." : "");
