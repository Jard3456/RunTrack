import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { api } from "./api";
import type { User } from "./api";
import { Button, Card, Chip, Field, ui } from "./components";
import { C, calendarDate, num, shortDate, time } from "./theme";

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

// "25:30" o "1:55:00" a segundos
const toSeconds = (text: string) => text.split(":").reduce((total, part) => total * 60 + Number(part), 0);

export function ProfileScreen({ user, token, appRecords, onLogout }: {
  user: User; token: string; appRecords: { FIVE_K: number | null; TEN_K: number | null }; onLogout: () => void;
}) {
  const [data, setData] = useState<ProfileData | null>(null);
  const [form, setForm] = useState({ level: "BEGINNER", weight: "", height: "", birth: "", days: "3", km: "" });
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
        days: String(p.weeklyAvailableDays),
        km: String(Number(p.weeklyKm)),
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
        birthDate: form.birth.trim(),
        weeklyAvailableDays: num(form.days),
        weeklyKm: form.km.replace(",", "."),
      }, "PUT");
      await load();
    }, "Perfil guardado");

  const saveMark = () =>
    run(async () => {
      await api("/profile/records", token, { distance, timeSeconds: toSeconds(mark) }, "PUT");
      setMark("");
      await load();
    }, "Marca guardada");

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

      <Card>
        <Text style={ui.h2}>Datos del corredor</Text>
        <View style={ui.chips}>
          {LEVELS.map(([key, label]) => (
            <Chip key={key} label={label} active={form.level === key} onPress={() => set("level")(key)} />
          ))}
        </View>
        <View style={ui.row}>
          <Field label="Peso (kg)" value={form.weight} onChange={set("weight")} keyboard="decimal-pad" />
          <Field label="Estatura (cm)" value={form.height} onChange={set("height")} keyboard="decimal-pad" />
        </View>
        <Field label="Fecha de nacimiento (AAAA-MM-DD)" value={form.birth} onChange={set("birth")}
          keyboard="numbers-and-punctuation" />
        <View style={ui.row}>
          <Field label="Días por semana" value={form.days} onChange={set("days")} keyboard="number-pad" />
          <Field label="Km por semana" value={form.km} onChange={set("km")} keyboard="decimal-pad" />
        </View>
        <Button label="Guardar perfil" onPress={save} />
      </Card>

      <Card>
        <Text style={ui.h2}>Marcas personales</Text>
        {DISTANCES.map(([key, label]) => (
          <View key={key} style={ui.between}>
            <Text style={ui.muted}>{label}</Text>
            <Text style={ui.h2}>{best(key)}</Text>
          </View>
        ))}
        <View style={ui.chips}>
          {DISTANCES.map(([key, label]) => (
            <Chip key={key} label={label} active={distance === key} onPress={() => setDistance(key)} />
          ))}
        </View>
        <Field label="Anotar una marca (mm:ss o h:mm:ss)" value={mark} onChange={setMark}
          keyboard="numbers-and-punctuation" />
        <Button label="Guardar marca" secondary onPress={saveMark} />
      </Card>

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
