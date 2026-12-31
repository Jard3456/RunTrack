import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { api } from "./api";
import type { Session } from "./api";
import { Button, Card, Chip, Field, ui } from "./components";
import { StepList } from "./StepList";
import { addDays, C, calendarDate, DAY_NAMES, isoDay, mondayOf, num, shortDate, time } from "./theme";
import { buildSteps } from "./workout";

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

type Send = (path: string, body: object) => Promise<boolean>;

export function CalendarScreen({ sessions, send, busy, onRun, token }: {
  token: string; sessions: Session[]; send: Send; busy: boolean; onRun: (session: Session) => void;
}) {
  const [weeksShown, setWeeksShown] = useState(3);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<Session | null>(null);

  const today = isoDay(new Date());
  const current = isoDay(mondayOf(new Date()));
  const mondays = [...new Set(sessions.map((s) => isoDay(mondayOf(calendarDate(s.scheduledDate)))))];
  const upcoming = mondays.filter((m) => m >= current);

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <View style={ui.between}>
        <Text style={ui.h1}>Calendario</Text>
        <Pressable onPress={() => setCreating(true)}>
          <Ionicons name="add-circle" size={36} color={C.lime} />
        </Pressable>
      </View>

      {sessions.length === 0 && <Button label="Crear mi plan de 5 km" onPress={() => setCreating(true)} />}

      {upcoming.slice(0, weeksShown).map((monday) => {
        const days = Array.from({ length: 7 }, (_, i) => addDays(calendarDate(monday), i));
        const inWeek = sessions.filter((s) => days.some((d) => isoDay(d) === s.scheduledDate.slice(0, 10)));
        const planned = inWeek.reduce((sum, s) => sum + Number(s.targetDistanceKm ?? 0), 0);
        const done = inWeek.filter((s) => s.status === "COMPLETED")
          .reduce((sum, s) => sum + Number(s.targetDistanceKm ?? 0), 0);

        return (
          <Card key={monday} style={{ padding: 0, gap: 0, borderWidth: 1, borderColor: monday === current ? C.teal : C.line }}>
            <View style={{ padding: 14, gap: 4 }}>
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                <Text style={ui.h2}>{shortDate(days[0]!)} - {shortDate(days[6]!)}</Text>
                <Text style={{ backgroundColor: C.teal, color: C.ink, fontWeight: "800", fontSize: 11, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, overflow: "hidden" }}>
                  SEMANA {mondays.indexOf(monday) + 1}
                </Text>
              </View>
              {planned > 0 && <Text style={ui.muted}>Total: {done.toFixed(1)} / {planned.toFixed(1)} km</Text>}
            </View>

            {days.map((day) => {
              const session = inWeek.find((s) => s.scheduledDate.slice(0, 10) === isoDay(day));
              const isToday = isoDay(day) === today;
              return (
                <View key={isoDay(day)} style={{ flexDirection: "row", borderTopWidth: 1, borderColor: C.line, minHeight: 58 }}>
                  <View style={{ width: 54, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ color: C.muted, fontSize: 11 }}>{DAY_NAMES[day.getDay()]!.toUpperCase()}</Text>
                    <Text style={{
                      color: isToday ? C.ink : C.text, backgroundColor: isToday ? C.teal : "transparent",
                      fontWeight: "800", width: 26, lineHeight: 26, textAlign: "center", borderRadius: 13, overflow: "hidden",
                    }}>{day.getDate()}</Text>
                  </View>
                  {session ? (
                    <Pressable onPress={() => setSelected(session)} style={{
                      flex: 1, margin: 6, padding: 10, borderRadius: 10, borderLeftWidth: 5, borderColor: C.teal,
                      backgroundColor: session.status === "COMPLETED" ? C.card2 : "#143a40",
                    }}>
                      <View style={ui.between}>
                        <Text style={[ui.text, { fontWeight: "700" }]}>{session.title}</Text>
                        {session.status === "COMPLETED" && <Ionicons name="checkmark-circle" size={18} color={C.lime} />}
                      </View>
                      <Text style={ui.muted}>
                        {session.targetDistanceKm ? `${Number(session.targetDistanceKm)} km` : `${session.targetDurationMin} min`}
                      </Text>
                    </Pressable>
                  ) : (
                    <Text style={[ui.muted, { alignSelf: "center", marginLeft: 12 }]}>Descanso</Text>
                  )}
                </View>
              );
            })}
          </Card>
        );
      })}

      {upcoming.length > weeksShown && (
        <Button label="Ver más semanas" secondary onPress={() => setWeeksShown(weeksShown + 3)} />
      )}

      <Modal visible={selected !== null} animationType="slide" presentationStyle="pageSheet"
        onRequestClose={() => setSelected(null)}>
        {selected && (
          <SessionDetail session={selected} send={send} busy={busy} onClose={() => setSelected(null)}
            onRun={() => {
              setSelected(null);
              onRun(selected);
            }} />
        )}
      </Modal>
      <Modal visible={creating} animationType="slide" presentationStyle="pageSheet"
        onRequestClose={() => setCreating(false)}>
        <PlanForm token={token} send={send} busy={busy} onClose={() => setCreating(false)} />
      </Modal>
    </ScrollView>
  );
}

const sheet = { padding: 20, gap: 14, backgroundColor: C.bg, flexGrow: 1 } as const;

function SessionDetail({ session, send, busy, onClose, onRun }: {
  session: Session; send: Send; busy: boolean; onClose: () => void; onRun: () => void;
}) {
  const [km, setKm] = useState("");
  const [minutes, setMinutes] = useState("");
  const [effort, setEffort] = useState("");
  const steps = buildSteps(session);

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={sheet} keyboardShouldPersistTaps="handled">
      <Text style={ui.h1}>{session.title}</Text>
      <Text style={ui.muted}>{shortDate(calendarDate(session.scheduledDate))}</Text>
      <Text style={ui.h2}>
        {session.targetDistanceKm ? `${Number(session.targetDistanceKm)} km` : `${session.targetDurationMin} min`}
        {session.targetPaceMin && session.targetPaceMax
          ? ` · ${time(session.targetPaceMin)} a ${time(session.targetPaceMax)} /km` : ""}
      </Text>
      {steps.length > 1 ? (
        <Card>
          <Text style={ui.h2}>{steps.length} etapas</Text>
          {session.description?.includes("Carga reducida") && <Text style={ui.muted}>Carga reducida un 15 %</Text>}
          <StepList steps={steps} />
        </Card>
      ) : (
        <Text style={ui.text}>{session.description}</Text>
      )}

      {session.status === "PENDING" && (
        <>
          <Button label="▶ Correr esta sesión con GPS" onPress={onRun} />
          <Text style={[ui.muted, { textAlign: "center" }]}>o regístrala a mano</Text>
          <View style={ui.row}>
            <Field label="Distancia (km)" value={km} onChange={setKm} keyboard="decimal-pad" />
            <Field label="Minutos" value={minutes} onChange={setMinutes} keyboard="decimal-pad" />
          </View>
          <Text style={ui.muted}>Esfuerzo: 1 muy fácil, 10 máximo</Text>
          <View style={ui.chips}>
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map((n) => (
              <Chip key={n} label={n} active={effort === n} onPress={() => setEffort(n)} />
            ))}
          </View>
          <Button label="Completar sesión" secondary disabled={busy} onPress={async () => {
            const ok = await send(`/sessions/${session.id}/complete`, {
              distanceKm: num(km), durationSeconds: Math.round(num(minutes) * 60), effort: Number(effort),
            });
            if (ok) onClose();
          }} />
        </>
      )}
      <Button label="Cerrar" secondary onPress={onClose} />
    </ScrollView>
  );
}

type Volume = { weeklyKm: number; source: "level" | "history"; level: string; sessionsPerWeek: number };

const LEVEL_NAMES: Record<string, string> = { BEGINNER: "Principiante", INTERMEDIATE: "Intermedio", ADVANCED: "Avanzado" };

function PlanForm({ token, send, busy, onClose }: { token: string; send: Send; busy: boolean; onClose: () => void }) {
  const [volume, setVolume] = useState<Volume | null>(null);
  useEffect(() => {
    api("/plans/starting-volume", token)
      .then((data: Volume) => {
        setVolume(data);
        setPerWeek(Math.min(Math.max(data.sessionsPerWeek, 3), 6));
      })
      .catch(() => setVolume(null));
  }, []);
  const [goal, setGoal] = useState<"IMPROVE_5K" | "FIRST_5K">("IMPROVE_5K");
  const [days, setDays] = useState<number[]>([2, 4, 0]);
  const [perWeek, setPerWeek] = useState(3);
  const sessionsPerWeek = goal === "FIRST_5K" ? 3 : perWeek;
  const [weeks, setWeeks] = useState(12);
  const [best, setBest] = useState("");
  const [healthOk, setHealthOk] = useState(false);

  const create = async () => {
    const [min, sec = 0] = best.split(":").map(Number);
    const ok = await send("/plans", {
      goal, days, sessionsPerWeek, healthOk,
      targetDate: isoDay(addDays(new Date(), weeks * 7 + 1)),
      ...(best ? { current5kSeconds: (min ?? 0) * 60 + sec } : {}),
    });
    if (ok) onClose();
  };

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={sheet} keyboardShouldPersistTaps="handled">
      <Text style={ui.h1}>Nuevo plan</Text>
      <Text style={ui.muted}>Reemplaza tu plan actual.</Text>
      <View style={ui.chips}>
        <Chip label="Mejorar mi marca" active={goal === "IMPROVE_5K"} onPress={() => setGoal("IMPROVE_5K")} />
        <Chip label="Mis primeros 5 km" active={goal === "FIRST_5K"} onPress={() => setGoal("FIRST_5K")} />
      </View>
      <Text style={ui.muted}>¿Cuántos entrenamientos quieres por semana?</Text>
      <View style={ui.chips}>
        {(goal === "FIRST_5K" ? [3] : [3, 4, 5, 6]).map((n) => (
          <Chip key={n} label={String(n)} active={sessionsPerWeek === n} onPress={() => setPerWeek(n)} />
        ))}
      </View>
      <Text style={ui.muted}>¿Qué días puedes correr? Marca todos los que te sirvan.</Text>
      <View style={ui.chips}>
        {WEEKDAYS.map((day) => (
          <Chip key={day} label={DAY_NAMES[day]!} active={days.includes(day)}
            onPress={() => setDays(days.includes(day) ? days.filter((d) => d !== day) : [...days, day])} />
        ))}
      </View>
      <Text style={ui.muted}>
        {days.length < sessionsPerWeek
          ? `Marca al menos ${sessionsPerWeek} días.`
          : `Repartiremos ${sessionsPerWeek} entrenamientos en tus días, separando los exigentes.`}
      </Text>
      <Text style={ui.muted}>Tu carrera es en</Text>
      <View style={ui.chips}>
        {[9, 12, 16].map((n) => <Chip key={n} label={`${n} semanas`} active={weeks === n} onPress={() => setWeeks(n)} />)}
      </View>
      {goal === "IMPROVE_5K" && (
        <View style={ui.row}>
          <Field label="Marca 5 km" value={best} onChange={setBest} placeholder="28:00" keyboard="numbers-and-punctuation" />
        </View>
      )}
      {goal === "IMPROVE_5K" && volume && (
        <Card>
          <Text style={ui.muted}>Tu plan arrancará en</Text>
          <Text style={ui.value}>{volume.weeklyKm} km por semana</Text>
          <Text style={ui.muted}>
            {volume.source === "history"
              ? "Promedio de tus carreras de las últimas 4 semanas."
              : `Según tu nivel: ${LEVEL_NAMES[volume.level]}. Puedes cambiarlo en Perfil.`}
          </Text>
        </Card>
      )}
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <Switch value={healthOk} onValueChange={setHealthOk} trackColor={{ true: C.lime }} />
        <Text style={[ui.text, { flex: 1 }]}>No tengo lesiones ni problemas de salud</Text>
      </View>
      <Button label="Crear plan" disabled={busy || days.length < sessionsPerWeek} onPress={create} />
      <Button label="Cancelar" secondary onPress={onClose} />
    </ScrollView>
  );
}
