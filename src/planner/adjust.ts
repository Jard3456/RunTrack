export const REDUCED_NOTE = "(Carga reducida un 15 %)";

export type PendingSession = {
  id: string;
  description: string | null;
  targetDistanceKm: number | null;
  targetDurationMin: number | null;
};

// Si las dos ultimas sesiones se sintieron muy duras, reduce las tres siguientes.
// Nunca sube la carga y no reduce dos veces la misma sesion.
export function reduceLoad(lastEfforts: number[], upcoming: PendingSession[]): PendingSession[] {
  if (lastEfforts.length < 2 || !lastEfforts.slice(0, 2).every((e) => e >= 8)) return [];

  return upcoming
    .slice(0, 3)
    .filter((s) => !s.description?.includes(REDUCED_NOTE))
    .map((s) => ({
      id: s.id,
      description: `${s.description ?? ""} ${REDUCED_NOTE}`.trim(),
      targetDistanceKm: s.targetDistanceKm === null ? null : Math.round(s.targetDistanceKm * 8.5) / 10,
      targetDurationMin: s.targetDurationMin === null ? null : Math.round(s.targetDurationMin * 0.85),
    }));
}
