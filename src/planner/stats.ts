export type Run = { startedAt: Date; distanceKm: number; durationSeconds: number };

// Guatemala es UTC-6 todo el anio
const local = (date: Date) => new Date(date.getTime() - 6 * 3_600_000);

const weekKey = (date: Date) => {
  const d = local(date);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // lunes de esa semana
  return d.toISOString().slice(0, 10);
};
const monthKey = (date: Date) => local(date).toISOString().slice(0, 7);

function group(runs: Run[], key: (date: Date) => string) {
  const totals = new Map<string, { km: number; seconds: number; runs: number }>();
  for (const run of runs) {
    const k = key(run.startedAt);
    const t = totals.get(k) ?? { km: 0, seconds: 0, runs: 0 };
    totals.set(k, { km: t.km + run.distanceKm, seconds: t.seconds + run.durationSeconds, runs: t.runs + 1 });
  }
  return [...totals]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, t]) => ({
      period,
      distanceKm: Math.round(t.km * 100) / 100,
      runs: t.runs,
      averagePaceSecKm: Math.round(t.seconds / t.km),
    }));
}

// Solo cuentan carreras de esa distancia (hasta un 5 % mas, por el margen del GPS)
function record(runs: Run[], km: number) {
  const times = runs
    .filter((r) => r.distanceKm >= km && r.distanceKm <= km * 1.05)
    .map((r) => r.durationSeconds);
  return times.length ? Math.min(...times) : null;
}

export function buildStats(runs: Run[]) {
  return {
    weekly: group(runs, weekKey),
    monthly: group(runs, monthKey),
    records: { fiveKSeconds: record(runs, 5), tenKSeconds: record(runs, 10) },
  };
}
