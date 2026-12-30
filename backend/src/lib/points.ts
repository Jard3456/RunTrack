// Valida los puntos GPS que envia la app. Devuelve null si algo no es valido.
export function parsePoints(raw: unknown) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 20000) return null;

  const points = raw.map((p: any, sequence: number) => ({
    latitude: Number(p?.latitude),
    longitude: Number(p?.longitude),
    altitude: typeof p?.altitude === "number" ? p.altitude : null,
    recordedAt: new Date(p?.recordedAt),
    sequence,
  }));

  const valid = points.every((p) =>
    Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180 && !Number.isNaN(p.recordedAt.getTime()));
  return valid ? points : null;
}
