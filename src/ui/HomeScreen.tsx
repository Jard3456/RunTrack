import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, Text, View } from "react-native";
import type { Activity, Session, Stats } from "./api";
import { Button, Card, Ring, Tile, ui } from "./components";
import { addDays, C, calendarDate, DAY_NAMES, isoDay, mondayOf, shortDate, time } from "./theme";

export function HomeScreen({ name, activities, sessions, stats, pending, onSync, onOpen, onCalendar }: {
  name: string; activities: Activity[]; sessions: Session[]; stats: Stats | null; pending: number;
  onSync: () => void; onOpen: (activity: Activity) => void; onCalendar: () => void;
}) {
  const today = new Date();
  const monday = mondayOf(today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const keys = week.map(isoDay);

  const runs = activities.filter((a) => keys.includes(isoDay(new Date(a.startedAt))));
  const km = runs.reduce((sum, a) => sum + Number(a.distanceKm), 0);
  const seconds = runs.reduce((sum, a) => sum + a.durationSeconds, 0);
  const lastKm = stats?.weekly.find((w) => w.period === isoDay(addDays(monday, -7)))?.distanceKm;
  const change = lastKm ? Math.round(((km - lastKm) / lastKm) * 100) : null;

  const weekSessions = sessions.filter((s) => keys.includes(s.scheduledDate.slice(0, 10)));
  const done = weekSessions.filter((s) => s.status === "COMPLETED").length;
  const next = sessions.find((s) => s.status === "PENDING" && s.scheduledDate.slice(0, 10) >= isoDay(today));

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <View>
        <Text style={ui.muted}>Hola,</Text>
        <Text style={ui.h1}>{name}</Text>
      </View>

      {pending > 0 && <Button label={`Subir ${pending} carrera(s) pendiente(s)`} onPress={onSync} />}

      <Text style={ui.h2}>Tu semana</Text>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {week.map((day) => {
          const active = isoDay(day) === isoDay(today);
          const ran = runs.some((a) => isoDay(new Date(a.startedAt)) === isoDay(day));
          return (
            <View key={isoDay(day)} style={{
              flex: 1, alignItems: "center", gap: 4, paddingVertical: 10, borderRadius: 22,
              backgroundColor: active ? C.lime : C.card,
            }}>
              <Text style={{ color: active ? C.ink : C.muted, fontSize: 11 }}>{DAY_NAMES[day.getDay()]}</Text>
              <Text style={{ color: active ? C.ink : C.text, fontWeight: "800" }}>{day.getDate()}</Text>
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: ran ? (active ? C.ink : C.lime) : "transparent" }} />
            </View>
          );
        })}
      </View>

      <View style={ui.row}>
        <Tile icon="trail-sign-outline" label="Distancia" value={km.toFixed(2)} unit="km"
          {...(change === null ? {} : { note: `${change >= 0 ? "▲" : "▼"} ${Math.abs(change)}% vs semana pasada` })} />
        <Tile icon="timer-outline" label="Tiempo" value={time(seconds)}
          {...(km ? { note: `⚡ ${time(seconds / km)} /km` } : {})} />
      </View>

      <Pressable onPress={onCalendar}>
        <Card style={ui.between}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={ui.h2}>Meta semanal</Text>
            <Text style={ui.muted}>
              {weekSessions.length ? `${done} de ${weekSessions.length} sesiones` : "Sin sesiones esta semana"}
            </Text>
            <Text style={{ color: C.lime }}>Ver calendario ↗</Text>
          </View>
          <Ring percent={weekSessions.length ? (done / weekSessions.length) * 100 : 0} />
        </Card>
      </Pressable>

      {next && (
        <Card>
          <Text style={{ color: C.lime, fontWeight: "700" }}>PRÓXIMO ENTRENAMIENTO</Text>
          <Text style={ui.h2}>{next.title}</Text>
          <Text style={ui.muted}>
            {shortDate(calendarDate(next.scheduledDate))} ·{" "}
            {next.targetDistanceKm ? `${Number(next.targetDistanceKm)} km` : `${next.targetDurationMin} min`}
          </Text>
        </Card>
      )}

      <Text style={ui.h2}>Actividad reciente</Text>
      {activities.length === 0 && <Text style={ui.muted}>Toca el botón central para tu primera carrera.</Text>}
      {activities.slice(0, 10).map((a) => (
        <Pressable key={a.id} onPress={() => onOpen(a)}>
          <Card style={ui.between}>
            <View style={{ gap: 4 }}>
              <Text style={ui.h2}>{Number(a.distanceKm)} km</Text>
              <Text style={ui.muted}>
                {shortDate(new Date(a.startedAt))} · {time(a.durationSeconds)} · {time(a.averagePaceSecKm)} /km
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.muted} />
          </Card>
        </Pressable>
      ))}
    </ScrollView>
  );
}
