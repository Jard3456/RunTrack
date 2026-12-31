// Filtro del GPS: solo suma distancia cuando hay movimiento real.
export type Fix = { latitude: number; longitude: number; accuracy: number; speed: number; at: number };

// Distancia en metros entre dos coordenadas (formula de Haversine)
export function meters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(h));
}

// Devuelve los metros avanzados y el nuevo punto de referencia, o null si la lectura se descarta.
// shaking: el acelerometro detecta pasos.
export function step(anchor: Fix | null, fix: Fix, shaking: boolean): { anchor: Fix; meters: number } | null {
  if (fix.accuracy > 30) return null; // senal imprecisa
  if (!anchor) return { anchor: fix, meters: 0 };

  // Basta una señal clara de movimiento: la velocidad del GPS, o los pasos
  // detectados siempre que el GPS no indique que estas parado (-1 = sin dato)
  const moving = fix.speed >= 0.8 || (shaking && (fix.speed < 0 || fix.speed >= 0.2));
  if (!moving) return null;

  const distance = meters(anchor, fix);
  // Debe alejarse mas que el margen de error antes de contar
  if (distance < Math.max(6, fix.accuracy * 0.5)) return null;
  if (distance / Math.max(1, (fix.at - anchor.at) / 1000) > 9) return null; // salto del GPS

  return { anchor: fix, meters: distance };
}
