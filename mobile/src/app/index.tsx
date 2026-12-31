import { Ionicons } from "@expo/vector-icons";
import { Stack } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { api, pendingRuns, setPendingRuns } from "../ui/api";
import type { Activity, NewRun, Session, Stats, User } from "../ui/api";
import { CalendarScreen } from "../ui/CalendarScreen";
import { Button, Card, Chip, Field, ui } from "../ui/components";
import type { IconName } from "../ui/components";
import { HomeScreen } from "../ui/HomeScreen";
import { ProgressScreen } from "../ui/ProgressScreen";
import { RunScreen } from "../ui/RunScreen";
import type { Finished } from "../ui/RunScreen";
import { SummaryScreen } from "../ui/SummaryScreen";
import type { Summary } from "../ui/SummaryScreen";
import { C, num } from "../ui/theme";

const SESSION_KEY = "runtrack-sesion";

type Tab = "home" | "calendar" | "run" | "progress" | "profile";

export default function App() {
  const [token, setToken] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [activities, setActivities] = useState<Activity[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [pending, setPending] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [manual, setManual] = useState(false);
  const [runSession, setRunSession] = useState<Session | null>(null);
  const [effortFor, setEffortFor] = useState<Finished | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [form, setForm] = useState({ name: "", email: "", password: "", weight: "", km: "", minutes: "", seconds: "" });
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
      return true;
    } catch (error) {
      setMessage((error as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function reload(currentToken: string) {
    const [list, numbers, plan] = await Promise.all([
      api("/activities", currentToken),
      api("/stats", currentToken),
      api("/plans/active", currentToken).catch((error: Error) => {
        if (error.message !== "No tienes un plan activo") throw error;
        return null;
      }),
    ]);
    setActivities(list.activities);
    setStats(numbers);
    setSessions(plan?.plan.sessions ?? []);
  }

  // Al abrir la app recupera la sesion guardada
  useEffect(() => {
    (async () => {
      try {
        const saved = await SecureStore.getItemAsync(SESSION_KEY);
        if (!saved) return;
        const session: { token: string; user: User } = JSON.parse(saved);
        setToken(session.token);
        setUser(session.user);
        setPending((await pendingRuns(session.user.id)).length);
        await run(async () => {
          try {
            await reload(session.token);
          } catch (error) {
            // Solo se cierra la sesion si el token vencio; sin conexion se mantiene
            if ((error as Error).message !== "Token no valido o vencido") throw error;
            await logout();
            throw new Error("Tu sesión venció, entra de nuevo");
          }
        });
      } finally {
        setRestoring(false);
      }
    })();
  }, []);

  const enter = (path: "/auth/login" | "/auth/register") =>
    run(async () => {
      const data = await api(path, "", { name: form.name, email: form.email, password: form.password });
      setToken(data.token);
      setUser(data.user);
      await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify({ token: data.token, user: data.user }));
      set("password")("");
      setPending((await pendingRuns(data.user.id)).length);
      await reload(data.token);
    });

  const send = (path: string, body: object) =>
    run(async () => {
      const result = await api(path, token, body);
      await reload(token);
      if (result.adjustedSessions) setMessage(`Carga reducida en ${result.adjustedSessions} sesiones`);
    });

  // La carrera se guarda primero en el telefono y luego se sube
  async function finishRun(route: Finished) {
    const userId = user!.id;
    const queue = [...(await pendingRuns(userId)), route.run];
    await setPendingRuns(userId, queue);
    setPending(queue.length);
    setTab("home");
    setRunSession(null);
    // Si era una sesion del plan, primero se pregunta el esfuerzo
    if (route.run.sessionId) setEffortFor(route);
    else await showAndUpload(route);
  }

  async function saveEffort(effort: number) {
    const route = effortFor!;
    setEffortFor(null);
    const queue = await pendingRuns(user!.id);
    await setPendingRuns(user!.id, queue.map((r) => (r.startedAt === route.run.startedAt ? { ...r, effort } : r)));
    await showAndUpload(route);
  }

  async function showAndUpload(route: Finished) {
    const distance = route.run.distanceKm;
    const previous = stats?.records.fiveKSeconds;
    const local: Activity = {
      id: route.run.startedAt, title: route.run.title, source: "GPS", startedAt: route.run.startedAt,
      distanceKm: String(distance), durationSeconds: route.run.durationSeconds,
      averagePaceSecKm: Math.round(route.run.durationSeconds / distance), calories: null,
    };
    setSummary({ activity: local, route });
    const saved = await sync();
    if (saved) {
      const record = distance >= 5 && distance <= 5.25 && (!previous || saved.durationSeconds < previous);
      setSummary({ activity: saved, route, record });
    }
  }

  async function upload(item: NewRun): Promise<Activity> {
    if (item.sessionId && item.effort) {
      try {
        const result = await api(`/sessions/${item.sessionId}/complete`, token, item);
        if (result.adjustedSessions) setMessage(`Carga reducida en ${result.adjustedSessions} sesiones`);
        return result.activity;
      } catch (error) {
        // Si la sesion ya no existe o ya estaba hecha, la carrera se guarda igual
        const text = (error as Error).message;
        if (text !== "Sesion no encontrada" && text !== "Esta sesion ya fue registrada") throw error;
      }
    }
    return (await api("/activities", token, item)).activity;
  }

  // Muestra una carrera del historial y descarga su ruta
  const openActivity = (activity: Activity) => {
    setSummary({ activity });
    run(async () => {
      const { activity: detail } = await api(`/activities/${activity.id}`, token);
      const segments: { latitude: number; longitude: number }[][] = [];
      let previous = 0;
      for (const point of detail.points) {
        const at = new Date(point.recordedAt).getTime();
        // Un hueco de mas de un minuto es una pausa: no se une con una linea
        if (!segments.length || at - previous > 60_000) segments.push([]);
        segments[segments.length - 1]!.push({ latitude: Number(point.latitude), longitude: Number(point.longitude) });
        previous = at;
      }
      // Solo actualiza si el usuario sigue viendo esa misma carrera
      setSummary((current) =>
        current?.activity.id === activity.id ? { activity, route: { segments, splits: [] } } : current);
    });
  };

  const deleteActivity = async (id: string) => {
    const ok = await run(async () => {
      await api(`/activities/${id}`, token, undefined, "DELETE");
      await reload(token);
    });
    if (ok) setSummary(null);
  };

  async function sync() {
    let last: Activity | null = null;
    const ok = await run(async () => {
      const queue: NewRun[] = await pendingRuns(user!.id);
      while (queue.length) {
        last = await upload(queue[0]!);
        queue.shift();
        await setPendingRuns(user!.id, queue);
        setPending(queue.length);
      }
      await reload(token);
    });
    if (!ok) setMessage("Sin conexión: la carrera quedó guardada en el teléfono");
    return last as Activity | null;
  }

  const saveManual = async () => {
    const ok = await send("/activities", {
      distanceKm: num(form.km),
      durationSeconds: num(form.minutes) * 60 + num(form.seconds),
    });
    if (ok) {
      setForm((f) => ({ ...f, km: "", minutes: "", seconds: "" }));
      setManual(false);
      setTab("home");
    }
  };

  const logout = async () => {
    await SecureStore.deleteItemAsync(SESSION_KEY);
    setToken("");
    setUser(null);
    setActivities([]);
    setSessions([]);
    setStats(null);
    setTab("home");
  };

  const tabs: [Tab, IconName, string][] = [
    ["home", "home", "Inicio"], ["calendar", "calendar", "Plan"], ["run", "navigate", "Correr"],
    ["progress", "stats-chart", "Progreso"], ["profile", "person", "Perfil"],
  ];

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <Stack.Screen options={{ headerShown: false }} />
        <StatusBar style="light" />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          {message ? (
            <Pressable onPress={() => setMessage("")}>
              <Text style={s.message}>{message}</Text>
            </Pressable>
          ) : null}

          {restoring ? (
            <ActivityIndicator style={{ flex: 1 }} size="large" color={C.lime} />
          ) : !token ? (
            <ScrollView contentContainerStyle={[ui.content, { flexGrow: 1, justifyContent: "center" }]}
              keyboardShouldPersistTaps="handled">
              <Text style={s.logo}>RUN<Text style={{ color: C.lime }}>TRACK</Text></Text>
              <Field label="Correo" value={form.email} onChange={set("email")} keyboard="email-address" />
              <Field label="Clave" value={form.password} onChange={set("password")} secure />
              <Button label="ENTRAR" disabled={busy} onPress={() => enter("/auth/login")} />
              <Text style={[ui.muted, { textAlign: "center" }]}>¿Eres nuevo? Escribe tu nombre.</Text>
              <Field label="Nombre" value={form.name} onChange={set("name")} />
              <Button label="Crear cuenta" secondary disabled={busy} onPress={() => enter("/auth/register")} />
            </ScrollView>
          ) : summary ? (
            <SummaryScreen summary={summary} onClose={() => setSummary(null)}
              {...(summary.activity.id === summary.activity.startedAt && summary.route
                ? {}
                : { onDelete: () => deleteActivity(summary.activity.id) })} />
          ) : tab === "home" ? (
            <HomeScreen name={user?.name ?? ""} activities={activities} sessions={sessions} stats={stats}
              pending={pending} onSync={sync} onCalendar={() => setTab("calendar")}
              onOpen={openActivity} />
          ) : tab === "calendar" ? (
            <CalendarScreen sessions={sessions} send={send} busy={busy} onRun={(session) => {
              setRunSession(session);
              setTab("run");
            }} />
          ) : tab === "run" ? (
            <RunScreen session={runSession} onClose={() => { setRunSession(null); setTab("home"); }} onManual={() => setManual(true)} onFinish={finishRun} />
          ) : tab === "progress" ? (
            <ProgressScreen stats={stats} />
          ) : (
            <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
              <Text style={ui.h1}>Perfil</Text>
              <Card>
                <Text style={ui.h2}>{user?.name}</Text>
                <Text style={ui.muted}>{user?.email}</Text>
                <Field label="Peso (kg), para calcular calorías" value={form.weight} onChange={set("weight")} keyboard="decimal-pad" />
                <Button label="Guardar peso" disabled={busy} onPress={() => run(async () => {
                  await api("/profile/weight", token, { weightKg: num(form.weight) }, "PUT");
                  setMessage("Peso guardado");
                })} />
              </Card>
              <Button label="Cerrar sesión" secondary onPress={logout} />
            </ScrollView>
          )}

          {token && !summary && tab !== "run" ? (
            <View style={s.bar}>
              {tabs.map(([key, icon, label]) => (
                <Pressable key={key} style={s.tab} onPress={() => {
                  if (key === "run") setRunSession(null);
                  setTab(key);
                }}>
                  {key === "run" ? (
                    <View style={s.run}><Ionicons name={icon} size={28} color={C.ink} /></View>
                  ) : (
                    <>
                      <Ionicons name={icon} size={22} color={tab === key ? C.lime : C.muted} />
                      <Text style={{ fontSize: 11, color: tab === key ? C.text : C.muted }}>{label}</Text>
                    </>
                  )}
                </Pressable>
              ))}
            </View>
          ) : null}
        </KeyboardAvoidingView>

        <Modal visible={effortFor !== null} transparent animationType="fade">
          <View style={s.overlay}>
            <Card>
              <Text style={ui.h2}>¿Qué tan duro fue?</Text>
              <Text style={ui.muted}>1 muy fácil, 10 máximo. Con esto se ajusta tu plan.</Text>
              <View style={ui.chips}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <Chip key={n} label={String(n)} active={false} onPress={() => saveEffort(n)} />
                ))}
              </View>
            </Card>
          </View>
        </Modal>

        <Modal visible={manual} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setManual(false)}>
          <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 20, gap: 14 }}
            keyboardShouldPersistTaps="handled">
            <Text style={ui.h1}>Registro manual</Text>
            {message ? <Text style={s.message}>{message}</Text> : null}
            <Field label="Distancia (km)" value={form.km} onChange={set("km")} keyboard="decimal-pad" />
            <View style={ui.row}>
              <Field label="Minutos" value={form.minutes} onChange={set("minutes")} keyboard="number-pad" />
              <Field label="Segundos" value={form.seconds} onChange={set("seconds")} keyboard="number-pad" />
            </View>
            <Button label="Guardar" disabled={busy} onPress={saveManual} />
            <Button label="Cancelar" secondary onPress={() => setManual(false)} />
          </ScrollView>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "rgba(0,0,0,0.8)" },
  logo: { color: C.text, fontSize: 40, fontWeight: "900", fontStyle: "italic", textAlign: "center", marginBottom: 20 },
  message: { backgroundColor: C.lime, color: C.ink, padding: 12, marginHorizontal: 16, borderRadius: 14, overflow: "hidden", fontWeight: "600" },
  bar: { position: "absolute", left: 14, right: 14, bottom: 8, flexDirection: "row", alignItems: "center", backgroundColor: C.card2, borderRadius: 36, paddingVertical: 8 },
  tab: { flex: 1, alignItems: "center", gap: 2 },
  run: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.lime, alignItems: "center", justifyContent: "center" },
});
