import { Ionicons } from "@expo/vector-icons";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import * as Location from "expo-location";
import { Accelerometer } from "expo-sensors";
import * as Speech from "expo-speech";
import { useEffect, useRef, useState } from "react";
import { Alert, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Polyline } from "react-native-maps";
import type { NewRun, Point, Session } from "./api";
import { coach, currentPace } from "./coach";
import type { CoachState, Target } from "./coach";
import { step as gpsStep } from "./gps";
import type { Fix } from "./gps";
import { C, time } from "./theme";
import { useAutoDim } from "./useAutoDim";

const say = (text: string) => {
  Speech.stop();
  Speech.speak(text, { language: "es-MX" });
};

// En las series no se corrige, porque el ritmo meta no aplica al trote de descanso.
// En el tempo solo se corrige el bloque central (sin el primer ni el ultimo km).
function targetFor(session: Session | null, done: number): Target {
  if (!session?.targetPaceMin || !session.targetPaceMax || session.title === "Series") return null;
  if (session.title === "Tempo") {
    const end = Number(session.targetDistanceKm ?? 0) * 1000 - 1000;
    if (done < 1000 || done > end) return null;
  }
  return { fast: session.targetPaceMin, slow: session.targetPaceMax };
}

type Coordinate = { latitude: number; longitude: number };

export type Finished = { run: NewRun; segments: Coordinate[][]; splits: number[] };

export function RunScreen({ session, onClose, onManual, onFinish }: {
  session: Session | null;
  onClose: () => void; onManual: () => void; onFinish: (result: Finished) => void;
}) {
  const [status, setStatus] = useState<"ready" | "running" | "paused">("ready");
  const [seconds, setSeconds] = useState(0);
  const [distance, setDistance] = useState(0);
  const [segments, setSegments] = useState<Coordinate[][]>([]);
  const [error, setError] = useState("");
  const [signal, setSignal] = useState("Esperando GPS…");
  const { dimmed, wake } = useAutoDim(status === "running");

  const [voice, setVoice] = useState(true);
  const [every, setEvery] = useState(120);
  const settings = useRef({ voice: true, every: 120 });
  settings.current = { voice, every };
  const shaking = useRef(false);
  const samples = useRef<[number, number][]>([]);
  const coachState = useRef<CoachState>({ lastSpoken: 0, lastCorrection: -30 });

  const map = useRef<MapView>(null);
  const watcher = useRef<Location.LocationSubscription | null>(null);
  const running = useRef(false);
  const elapsed = useRef(0);
  const since = useRef(0);
  const anchor = useRef<Fix | null>(null);
  const total = useRef(0);
  const points = useRef<Point[]>([]);
  const path = useRef<Coordinate[][]>([]);
  const splits = useRef<number[]>([]);
  const splitStart = useRef(0);
  const startedAt = useRef("");

  const clock = () => (elapsed.current + (running.current ? Date.now() - since.current : 0)) / 1000;

  useEffect(() => {
    const timer = setInterval(() => setSeconds(clock()), 500);

    // Detecta pasos: si la aceleracion casi no varia, el telefono esta quieto
    const readings: number[] = [];
    Accelerometer.setUpdateInterval(200);
    const motion = Accelerometer.addListener(({ x, y, z }) => {
      readings.push(Math.hypot(x, y, z));
      if (readings.length > 15) readings.shift(); // ultimos 3 segundos
      const mean = readings.reduce((a, b) => a + b, 0) / readings.length;
      const deviation = Math.sqrt(readings.reduce((a, b) => a + (b - mean) ** 2, 0) / readings.length);
      shaking.current = deviation > 0.03;
    });

    // Cada 5 segundos decide si hay algo que decir
    const voiceTimer = setInterval(() => {
      if (!running.current) return;
      const now = clock();
      samples.current.push([now, total.current]);
      samples.current = samples.current.filter(([t]) => t >= now - 35);
      const message = coach(coachState.current, now, currentPace(samples.current, now, total.current),
        targetFor(session, total.current), settings.current.every);
      if (message && settings.current.voice) say(message);
    }, 5000);

    return () => {
      clearInterval(timer);
      clearInterval(voiceTimer);
      motion.remove();
      Speech.stop();
      watcher.current?.remove();
      deactivateKeepAwake();
    };
  }, []);

  function onPosition({ coords, timestamp }: Location.LocationObject) {
    const point = { latitude: coords.latitude, longitude: coords.longitude };
    map.current?.animateCamera({ center: point });
    const accuracy = Math.round(coords.accuracy ?? 100);
    const speed = coords.speed ?? -1;
    setSignal(`${accuracy > 30 ? "Señal débil" : "GPS"} ±${accuracy} m · ` +
      `${speed < 0 ? "sin velocidad" : `${speed.toFixed(1)} m/s`} · ${shaking.current ? "con pasos" : "sin pasos"}`);
    if (!running.current) return;

    const result = gpsStep(anchor.current, {
      ...point, accuracy: coords.accuracy ?? 100, speed: coords.speed ?? -1, at: timestamp,
    }, shaking.current);
    if (!result) return;
    anchor.current = result.anchor;
    total.current += result.meters;
    if (total.current >= (splits.current.length + 1) * 1000) {
      splits.current.push(clock() - splitStart.current);
      splitStart.current = clock();
    }
    path.current[path.current.length - 1]?.push(point);
    points.current.push({ ...point, altitude: coords.altitude, recordedAt: new Date(timestamp).toISOString() });
    setDistance(total.current);
    setSegments(path.current.map((segment) => [...segment]));
  }

  async function start() {
    setError("");
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      setError("Activa el permiso de ubicación para Expo Go en Ajustes.");
      return;
    }
    await activateKeepAwakeAsync();
    startedAt.current ||= new Date().toISOString();
    since.current = Date.now();
    running.current = true;
    anchor.current = null;
    samples.current = [];
    if (settings.current.voice) say(status === "ready" ? "Comenzamos. Buena carrera." : "Continuamos.");
    path.current.push([]);
    setStatus("running");
    watcher.current ??= await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        distanceInterval: 0,
        timeInterval: 1000,
        activityType: Location.ActivityType.Fitness,
        pausesUpdatesAutomatically: false,
      },
      onPosition,
    );
  }

  function pause() {
    elapsed.current += Date.now() - since.current;
    running.current = false;
    setStatus("paused");
    Speech.stop();
  }

  function stop() {
    if (running.current) pause();
    if (total.current < 10 || elapsed.current < 1000) {
      Alert.alert("Carrera muy corta", "¿Quieres descartarla?", [
        { text: "Seguir", style: "cancel" },
        { text: "Descartar", style: "destructive", onPress: onClose },
      ]);
      return;
    }
    onFinish({
      run: {
        source: "GPS",
        title: session?.title ?? "Carrera con GPS",
        ...(session ? { sessionId: session.id } : {}),
        distanceKm: Math.round(total.current) / 1000,
        durationSeconds: Math.round(elapsed.current / 1000),
        startedAt: startedAt.current,
        points: points.current,
      },
      segments: path.current,
      splits: splits.current,
    });
  }

  const round = (icon: keyof typeof Ionicons.glyphMap, onPress: () => void, big = false) => (
    <Pressable onPress={onPress} style={[s.round, big && s.big]}>
      <Ionicons name={icon} size={big ? 34 : 24} color={big ? C.ink : C.text} />
    </Pressable>
  );

  const km = distance / 1000;

  return (
    <View style={{ flex: 1 }} onTouchStart={() => status === "running" && wake()}>
      {/* Pantalla negra: ahorra bateria y evita toques accidentales */}
      <Modal visible={dimmed} transparent animationType="fade">
        <Pressable style={s.black} onPress={wake}>
          <Text style={s.blackValue}>{time(seconds)}</Text>
          <Text style={s.label}>{km.toFixed(2)} km · toca para ver</Text>
        </Pressable>
      </Modal>

      <MapView ref={map} style={StyleSheet.absoluteFill} userInterfaceStyle="dark" showsUserLocation
        followsUserLocation={status !== "paused"}>
        {segments.map((segment, i) => (
          <Polyline key={i} coordinates={segment} strokeColor={C.lime} strokeWidth={6} />
        ))}
      </MapView>

      <View style={s.top}>
        {status === "ready" ? round("arrow-back", onClose) : <View style={{ width: 56 }} />}
        <Text style={s.title}>{session?.title ?? "Correr"}</Text>
        {status === "ready" && !session ? round("create-outline", onManual) : <View style={{ width: 56 }} />}
      </View>

      <View style={s.bottom}>
        {error ? <Text style={s.error}>{error}</Text> : null}
        {session && (
          <Text style={s.goal}>
            Meta: {session.targetDistanceKm ? `${Number(session.targetDistanceKm)} km` : `${session.targetDurationMin} min`}
            {session.targetPaceMin && session.targetPaceMax
              ? ` · ${time(session.targetPaceMin)} a ${time(session.targetPaceMax)} /km` : ""}
          </Text>
        )}
        {status !== "running" && (
          <View style={s.options}>
            <Pressable style={[s.option, voice && s.optionOn]} onPress={() => setVoice(!voice)}>
              <Text style={voice ? s.optionTextOn : s.optionText}>{voice ? "🔊 Voz" : "🔇 Sin voz"}</Text>
            </Pressable>
            {voice && [60, 120, 300].map((value) => (
              <Pressable key={value} style={[s.option, every === value && s.optionOn]} onPress={() => setEvery(value)}>
                <Text style={every === value ? s.optionTextOn : s.optionText}>{value / 60} min</Text>
              </Pressable>
            ))}
          </View>
        )}
        <View style={s.panel}>
          {[
            [time(seconds), "Tiempo"],
            [`${km.toFixed(2)} km`, "Distancia"],
            [km > 0.05 ? time(seconds / km) : "--:--", "Ritmo"],
          ].map(([value, label]) => (
            <View key={label} style={{ alignItems: "center", flex: 1 }}>
              <Text style={s.value}>{value}</Text>
              <Text style={s.label}>{label}</Text>
            </View>
          ))}
        </View>
        {status !== "ready" && <Text style={s.signal}>{signal}</Text>}
        <View style={s.controls}>
          {status === "ready" && round("play", start, true)}
          {status === "running" && round("pause", pause, true)}
          {status === "paused" && round("play", start, true)}
          {status !== "ready" && round("stop", stop)}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  top: { position: "absolute", top: 8, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { color: C.text, fontSize: 18, fontWeight: "700", backgroundColor: C.card, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, overflow: "hidden" },
  bottom: { position: "absolute", left: 16, right: 16, bottom: 16, gap: 14 },
  panel: { flexDirection: "row", backgroundColor: "rgba(24,26,31,0.95)", borderRadius: 24, padding: 18 },
  value: { color: C.text, fontSize: 24, fontWeight: "800" },
  label: { color: C.muted, fontSize: 12 },
  controls: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 24 },
  round: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  big: { width: 88, height: 88, borderRadius: 44, backgroundColor: C.lime },
  black: { flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center", gap: 8 },
  blackValue: { color: C.muted, fontSize: 56, fontWeight: "800" },
  goal: { color: C.ink, backgroundColor: C.lime, fontWeight: "800", textAlign: "center", padding: 10, borderRadius: 14, overflow: "hidden" },
  options: { flexDirection: "row", justifyContent: "center", gap: 8 },
  option: { backgroundColor: C.card, borderRadius: 20, paddingVertical: 9, paddingHorizontal: 14 },
  optionOn: { backgroundColor: C.lime },
  optionText: { color: C.text, fontWeight: "700" },
  optionTextOn: { color: C.ink, fontWeight: "700" },
  signal: { alignSelf: "center", color: C.text, backgroundColor: C.card, fontSize: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, overflow: "hidden" },
  error: { color: C.text, backgroundColor: C.red, padding: 10, borderRadius: 12, overflow: "hidden" },
});
