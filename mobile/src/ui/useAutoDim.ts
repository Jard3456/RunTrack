import * as Brightness from "expo-brightness";
import { Accelerometer } from "expo-sensors";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";

const WAIT_MS = 15_000; // tiempo antes de atenuar
const MIN_BRIGHTNESS = 0.01;

// Atenua la pantalla durante la carrera (solo iOS) y la restaura
// al levantar el telefono para mirarlo o al tocar la pantalla.
export function useAutoDim(active: boolean) {
  const enabled = active && Platform.OS === "ios";
  const [dimmed, setDimmed] = useState(false);
  const isDimmed = useRef(false);
  const original = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const restore = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    isDimmed.current = false;
    setDimmed(false);
    if (original.current !== null) {
      Brightness.setBrightnessAsync(original.current).catch(() => {});
      original.current = null;
    }
  }, []);

  const wake = useCallback(() => {
    restore();
    timer.current = setTimeout(async () => {
      try {
        original.current = await Brightness.getBrightnessAsync();
        await Brightness.setBrightnessAsync(MIN_BRIGHTNESS);
        isDimmed.current = true;
        setDimmed(true);
      } catch {
        // si falla, la pantalla se queda con su brillo normal
      }
    }, WAIT_MS);
  }, [restore]);

  useEffect(() => {
    if (!enabled) return;
    wake();

    let samples = 0; // lecturas seguidas en posicion de "mirar"
    let wasAway = false;
    Accelerometer.setUpdateInterval(200);
    const sensor = Accelerometer.addListener(({ y, z }) => {
      // Telefono inclinado hacia la cara: parte de arriba hacia arriba y pantalla hacia el usuario
      const looking = y < -0.3 && y > -0.95 && z < -0.3;
      if (!looking) {
        samples = 0;
        wasAway = true;
        return;
      }
      samples += 1;
      // Debe mantenerse casi un segundo, para no activarse con el balanceo al correr
      if (samples >= 4 && wasAway) {
        wasAway = false;
        if (isDimmed.current) wake();
      }
    });
    const appState = AppState.addEventListener("change", (state) => (state === "active" ? wake() : restore()));

    return () => {
      sensor.remove();
      appState.remove();
      restore();
    };
  }, [enabled, wake, restore]);

  return { dimmed, wake };
}
