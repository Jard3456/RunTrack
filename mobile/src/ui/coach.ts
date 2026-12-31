// Decide que decir mientras corres. Ritmos en segundos por kilometro.
export type Target = { fast: number; slow: number; onlyFast?: boolean } | null;

export type CoachState = { lastSpoken: number; lastCorrection: number };

export const spokenPace = (pace: number) => {
  const total = Math.round(pace);
  return `${Math.floor(total / 60)} minutos ${total % 60} segundos por kilómetro`;
};

const MARGIN = 5; // segundos de tolerancia
const CORRECTION_EVERY = 30;

// now: segundos de carrera. every: cada cuantos segundos informar el ritmo.
export function coach(state: CoachState, now: number, pace: number | null, target: Target, every: number) {
  if (pace === null || now < 45) return null; // sin movimiento o recien empezando

  if (target && now - state.lastCorrection >= CORRECTION_EVERY) {
    const slow = !target.onlyFast && pace > target.slow + MARGIN; // al calentar solo frena
    const fast = pace < target.fast - MARGIN;
    if (slow || fast) {
      state.lastCorrection = now;
      state.lastSpoken = now;
      return `${slow ? "Sube" : "Baja"} la velocidad. Vas a ${spokenPace(pace)}. ` +
        `El objetivo es entre ${spokenPace(target.fast)} y ${spokenPace(target.slow)}.`;
    }
  }

  if (now - state.lastSpoken >= every) {
    state.lastSpoken = now;
    const inRange = target && pace >= target.fast - MARGIN && pace <= target.slow + MARGIN;
    return `${inRange ? "Vas bien. " : ""}Ritmo actual: ${spokenPace(pace)}.`;
  }
  return null;
}

// Ritmo de los ultimos 30 segundos. samples: [segundos, metros acumulados]
export function currentPace(samples: [number, number][], now: number, total: number) {
  const from = samples.find(([t]) => t >= now - 30);
  if (!from) return null;
  const [time, distance] = from;
  if (now - time < 15 || total - distance < 20) return null;
  return ((now - time) / (total - distance)) * 1000;
}
