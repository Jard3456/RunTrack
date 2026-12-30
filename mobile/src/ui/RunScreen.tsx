import { Ionicons } from "@expo/vector-icons";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import { Alert, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Polyline } from "react-native-maps";
import type { NewRun, Point, Session } from "./api";
import { C, time } from "./theme";
import { useAutoDim } from "./useAutoDim";

type Coordinate = { latitude: number; longitude: number };

// Distancia en metros entre dos coordenadas (formula de Haversine)
function meters(a: Coordinate, b: Coordinate) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(h));
}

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
  const { dimmed, wake } = useAutoDim(status === "running");

  const map = useRef<MapView>(null);
  const watcher = useRef<Location.LocationSubscription | null>(null);
  const running = useRef(false);
  const elapsed = useRef(0);
  const since = useRef(0);
  const last = useRef<{ point: Coordinate; at: number } | null>(null);
  const total = useRef(0);
  const points = useRef<Point[]>([]);
  const path = useRef<Coordinate[][]>([]);
  const splits = useRef<number[]>([]);
  const splitStart = useRef(0);
  const startedAt = useRef("");

  const clock = () => (elapsed.current + (running.current ? Date.now() - since.current : 0)) / 1000;

  useEffect(() => {
    const timer = setInterval(() => setSeconds(clock()), 500);
    return () => {
      clearInterval(timer);
      watcher.current?.remove();
      deactivateKeepAwake();
    };
  }, []);

  function onPosition({ coords, timestamp }: Location.LocationObject) {
    const point = { latitude: coords.latitude, longitude: coords.longitude };
    map.current?.animateCamera({ center: point });
    // Ignora lecturas imprecisas
    if (!running.current || (coords.accuracy ?? 100) > 25) return;

    const previous = last.current;
    if (previous) {
      const step = meters(previous.point, point);
      const speed = step / Math.max(1, (timestamp - previous.at) / 1000);
      if (step < 3 || speed > 12) return; // ruido o salto del GPS
      total.current += step;
      if (total.current >= (splits.current.length + 1) * 1000) {
        splits.current.push(clock() - splitStart.current);
        splitStart.current = clock();
      }
    }
    last.current = { point, at: timestamp };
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
    last.current = null;
    path.current.push([]);
    setStatus("running");
    watcher.current ??= await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 4, timeInterval: 1000 },
      onPosition,
    );
  }

  function pause() {
    elapsed.current += Date.now() - since.current;
    running.current = false;
    setStatus("paused");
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
  error: { color: C.text, backgroundColor: C.red, padding: 10, borderRadius: 12, overflow: "hidden" },
});
