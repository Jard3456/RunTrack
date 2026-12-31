// Kilometros semanales con los que arranca un plan.
type Run = { startedAt: Date; distanceKm: number };

const DAY = 86_400_000;

// Punto de partida segun el nivel, cuando aun no hay datos suficientes
const BY_LEVEL = { BEGINNER: 10, INTERMEDIATE: 20, ADVANCED: 30 } as const;

export function startingVolume(level: keyof typeof BY_LEVEL, runs: Run[], now: Date) {
  const recent = runs.filter((r) => now.getTime() - r.startedAt.getTime() <= 28 * DAY);
  const oldest = Math.min(...recent.map((r) => r.startedAt.getTime()));
  const span = (now.getTime() - oldest) / DAY;

  // Suficiente: al menos 4 carreras repartidas en 2 semanas o mas
  if (recent.length >= 4 && span >= 14) {
    const total = recent.reduce((sum, r) => sum + r.distanceKm, 0);
    const weeklyKm = Math.round((total / (Math.min(span, 28) / 7)) * 10) / 10;
    return { weeklyKm, source: "history" as const };
  }
  return { weeklyKm: BY_LEVEL[level], source: "level" as const };
}
