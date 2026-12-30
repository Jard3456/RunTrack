import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";

// Usa la IP de la computadora donde corre Expo (ahi tambien corre el backend)
const host = Constants.expoConfig?.hostUri?.split(":")[0];
export const API_URL = `http://${host}:3000`;

export type User = { id: string; name: string; email: string };

export type Activity = {
  id: string;
  title: string | null;
  source: "GPS" | "MANUAL";
  startedAt: string;
  distanceKm: string;
  durationSeconds: number;
  averagePaceSecKm: number;
  calories: number | null;
};

export type Session = {
  id: string;
  scheduledDate: string;
  title: string;
  description: string | null;
  status: "PENDING" | "COMPLETED" | "SKIPPED";
  targetDistanceKm: string | null;
  targetDurationMin: number | null;
  targetPaceMin: number | null;
  targetPaceMax: number | null;
};

type Period = { period: string; distanceKm: number; runs: number; averagePaceSecKm: number };

export type Stats = {
  weekly: Period[];
  monthly: Period[];
  records: { fiveKSeconds: number | null; tenKSeconds: number | null };
  plan: { completed: number; due: number; total: number; compliancePercent: number | null } | null;
};

export type Point = { latitude: number; longitude: number; altitude: number | null; recordedAt: string };

export type NewRun = {
  source: "GPS";
  title: string;
  distanceKm: number;
  durationSeconds: number;
  startedAt: string;
  points: Point[];
  sessionId?: string; // sesion del plan que se corrio
  effort?: number;
};

export async function api(path: string, token: string, body?: object, method = body ? "POST" : "GET") {
  let response: Response;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error(`No se pudo conectar con ${API_URL}`);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? `Error ${response.status}`);
  return data;
}

// Carreras guardadas en el telefono mientras no hay conexion con la computadora
const KEY = "runtrack-pendientes";

export async function pendingRuns(userId: string): Promise<NewRun[]> {
  const raw = await AsyncStorage.getItem(`${KEY}-${userId}`);
  return raw ? JSON.parse(raw) : [];
}

export const setPendingRuns = (userId: string, runs: NewRun[]) =>
  AsyncStorage.setItem(`${KEY}-${userId}`, JSON.stringify(runs));
