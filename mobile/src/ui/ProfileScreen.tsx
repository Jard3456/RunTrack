import DateTimePicker from "@react-native-community/datetimepicker";
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { api } from "./api";
import type { User } from "./api";
import { Button, Card, Chip, Field, ui } from "./components";
import { C, calendarDate, isoDay, num, shortDate, time } from "./theme";

type ProfileData = {
  profile: {
    level: string; weightKg: string | null; heightCm: string | null; birthDate: string | null;
    weeklyAvailableDays: number; weeklyKm: string;
  } | null;
  records: { distance: string; timeSeconds: number }[];
  plans: { id: string; name: string; status: string; targetDate: string | null; completed: number; total: number }[];
};

const LEVELS = [["BEGINNER", "Principiante"], ["INTERMEDIATE", "Intermedio"], ["ADVANCED", "Avanzado"]] as const;
const DISTANCES = [["FIVE_K", "5 km"], ["TEN_K", "10 km"], ["HALF_MARATHON", "21 km"], ["MARATHON", "42 km"]] as const;

const age = (birth: string) =>
  Math.floor((Date.now() - calendarDate(birth).getTime()) / (365.25 * 24 * 3600 * 1000));

const longDate = (iso: string) => `${shortDate(calendarDate(iso))} ${iso.slice(0, 4)}`;

// "25:30" o "1:55:00" a segundos
const toSeconds = (text: string) => text.split(":").reduce((total, part) => total * 60 + Number(part), 0);

export function ProfileScreen({ user, token, appRecords, weekKm, weekDays, onLogout }: {
  user: User; token: string; weekKm: number; weekDays: number; appRecords: { FIVE_K: number | null; TEN_K: number | null }; onLogout: () => void;
}) {
  const [data, setData] = useState<ProfileData | null>(null);
  const [form, setForm] = useState({ level: "BEGINNER", weight: "", height: "", birth: "", days: "3" });
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [distance, setDistance] = useState<string>("FIVE_K");
  const [mark, setMark] = useState("");
  const [message, setMessage] = useState("");
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function load() {
    const next: ProfileData = await api("/profile", token);
    setData(next);
    const p = next.profile;
    if (p) {
      setForm({
        level: p.level,
        weight: p.weightKg ? String(Number(p.weightKg)) : "",
        height: p.heightCm ? String(Number(p.heightCm)) : "",
        birth: p.birthDate?.slice(0, 10) ?? "",
        days: String(Math.min(p.weeklyAvailableDays, 6)),
      });
    }
  }

  async function run(action: () => Promise<void>, done = "") {
    setMessage("");
    try {
      await action();
      setMessage(done);
    } catch (error) {
      setMessage((error as Error).message);
    }
  }

  useEffect(() => {
    run(load);
  }, []);

  const save = () =>
    run(async () => {
      await api("/profile", token, {
        level: form.level,
        weightKg: form.weight.replace(",", "."),
        heightCm: form.height.replace(",", "."),
        birthDate: form.birth,
        weeklyAvailableDays: num(form.days),
      }, "PUT");
      if (mark.trim()) {
        await api("/profile/records", token, { distance, timeSeconds: toSeconds(mark) }, "PUT");
        setMark("");
      }
      await load();
      setEditing(false);
      setPicking(false);
    }, "Perfil actualizado");

  const cancel = () =>
    run(async () => {
      setEditing(false);
      setPicking(false);
      setMark("");
      await load(); // descarta los cambios sin guardar
    });

  const detail = (label: string, value: string) => (
    <View style={ui.between}>
      <Text style={ui.muted}>{label}</Text>
      <Text style={ui.h2}>{value}</Text>
    </View>
  );

  // La mejor entre la anotada a mano y la lograda en la app
  const best = (key: string) => {
    const times = [
      data?.records.find((r) => r.distance === key)?.timeSeconds,
      key === "FIVE_K" || key === "TEN_K" ? appRecords[key] : null,
    ].filter((t): t is number => Boolean(t));
    return times.length ? time(Math.min(...times)) : "-";
  };

  const active = data?.plans.find((p) => p.status === "ACTIVE");
  const previous = data?.plans.filter((p) => p.status !== "ACTIVE") ?? [];

  return (
    <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
      <Text style={ui.h1}>{user.name}</Text>
      <Text style={ui.muted}>{user.email}</Text>
      {message ? <Text style={{ color: C.lime }}>{message}</Text> : null}

      <Card>
        <Text style={ui.h2}>Objetivo actual</Text>
        {active ? (
          <Text style={ui.text}>
            {active.name}
            {active.targetDate ? ` · ${shortDate(calendarDate(active.targetDate))}` : ""} · {active.completed} de {active.total} sesiones
          </Text>
        ) : (
          <Text style={ui.muted}>Sin plan activo. Créalo en la pestaña Plan.</Text>
        )}
      </Card>

      {!editing ? (
        <>
          <Card>
            <Text style={ui.h2}>Datos del corredor</Text>
            {detail("Nivel", LEVELS.find(([key]) => key === form.level)?.[1] ?? "-")}
            {detail("Kilómetros esta semana", `${weekKm.toFixed(2)} km`)}
            {detail("Días corridos esta semana", String(weekDays))}
            {detail("Entrenamientos por semana", form.days)}
            {detail("Peso", form.weight ? `${form.weight} kg` : "-")}
            {detail("Estatura", form.height ? `${form.height} cm` : "-")}
            {detail("Nacimiento", form.birth ? `${longDate(form.birth)} (${age(form.birth)} años)` : "-")}
          </Card>

          <Card>
            <Text style={ui.h2}>Marcas personales</Text>
            {DISTANCES.map(([key, label]) => (
              <View key={key}>{detail(label, best(key))}</View>
            ))}
          </Card>

          <Button label="Editar datos" onPress={() => { setMessage(""); setEditing(true); }} />
        </>
      ) : (
        <Card>
          <Text style={ui.h2}>Editar datos</Text>
          <Text style={ui.muted}>Nivel</Text>
          <View style={ui.chips}>
            {LEVELS.map(([key, label]) => (
              <Chip key={key} label={label} active={form.level === key} onPress={() => set("level")(key)} />
            ))}
          </View>
          <Text style={ui.muted}>Entrenamientos por semana (mínimo 1 día de descanso)</Text>
          <View style={ui.chips}>
            {["1", "2", "3", "4", "5", "6"].map((n) => (
              <Chip key={n} label={n} active={form.days === n} onPress={() => set("days")(n)} />
            ))}
          </View>
          <View style={ui.row}>
            <Field label="Peso (kg)" value={form.weight} onChange={set("weight")} keyboard="decimal-pad" />
            <Field label="Estatura (cm)" value={form.height} onChange={set("height")} keyboard="decimal-pad" />
          </View>

          <Text style={ui.muted}>Fecha de nacimiento</Text>
          <Pressable style={ui.input} onPress={() => setPicking(!picking)}>
            <Text style={ui.text}>📅 {form.birth ? longDate(form.birth) : "Elegir fecha"}</Text>
          </Pressable>
          {picking && (
            <DateTimePicker
              value={form.birth ? calendarDate(form.birth) : new Date(2000, 0, 1, 12)}
              mode="date"
              display={Platform.OS === "ios" ? "inline" : "default"}
              minimumDate={new Date(1900, 0, 1)}
              maximumDate={new Date()}
              locale="es-ES"
              themeVariant="dark"
              accentColor={C.lime}
              onChange={(event, date) => {
                if (Platform.OS !== "ios") setPicking(false);
                if (event.type !== "dismissed" && date) set("birth")(isoDay(date));
              }}
            />
          )}

          <Text style={ui.muted}>Anotar una marca personal (opcional)</Text>
          <View style={ui.chips}>
            {DISTANCES.map(([key, label]) => (
              <Chip key={key} label={label} active={distance === key} onPress={() => setDistance(key)} />
            ))}
          </View>
          <Field label="Tiempo (mm:ss o h:mm:ss)" value={mark} onChange={setMark} keyboard="numbers-and-punctuation" />

          <Button label="Guardar cambios" onPress={save} />
          <Button label="Cancelar" secondary onPress={cancel} />
        </Card>
      )}

      <Card>
        <Text style={ui.h2}>Planes anteriores</Text>
        {previous.length === 0 && <Text style={ui.muted}>Aún no hay planes anteriores.</Text>}
        {previous.map((p) => (
          <View key={p.id} style={ui.between}>
            <Text style={ui.text}>{p.name}</Text>
            <Text style={ui.muted}>
              {p.status === "COMPLETED" ? "Completado" : "Reemplazado"} · {p.completed}/{p.total}
            </Text>
          </View>
        ))}
      </Card>

      <Button label="Cerrar sesión" secondary onPress={onLogout} />
    </ScrollView>
  );
}
