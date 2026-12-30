import { ScrollView, Text, View } from "react-native";
import type { Stats } from "./api";
import { Bars, Card, Ring, Tile, ui } from "./components";
import { calendarDate, MONTHS, shortDate, time } from "./theme";

export function ProgressScreen({ stats }: { stats: Stats | null }) {
  if (!stats) return null;
  const weeks = stats.weekly.slice(-7);

  return (
    <ScrollView contentContainerStyle={ui.content}>
      <Text style={ui.h1}>Progreso</Text>
      <View style={ui.row}>
        <Tile icon="trophy" label="RÉCORD 5 KM" value={stats.records.fiveKSeconds ? time(stats.records.fiveKSeconds) : "-"} />
        <Tile icon="ribbon" label="RÉCORD 10 KM" value={stats.records.tenKSeconds ? time(stats.records.tenKSeconds) : "-"} />
      </View>

      {stats.plan && (
        <Card style={ui.between}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={ui.h2}>Cumplimiento del plan</Text>
            <Text style={ui.muted}>{stats.plan.completed} de {stats.plan.total} sesiones</Text>
          </View>
          <Ring percent={stats.plan.compliancePercent ?? 0} />
        </Card>
      )}

      <Card>
        <Text style={ui.muted}>KILÓMETROS POR SEMANA</Text>
        <Bars items={weeks.map((w) => ({
          label: shortDate(calendarDate(w.period)), value: w.distanceKm, top: String(w.distanceKm),
        }))} />
      </Card>

      <Card>
        <Text style={ui.muted}>RITMO PROMEDIO (barra más alta = más rápido)</Text>
        <Bars items={weeks.map((w) => ({
          label: shortDate(calendarDate(w.period)),
          value: Math.min(...weeks.map((x) => x.averagePaceSecKm)) / w.averagePaceSecKm,
          top: time(w.averagePaceSecKm),
        }))} />
      </Card>

      <Card>
        <Text style={ui.muted}>POR MES</Text>
        {stats.monthly.map((m) => (
          <View key={m.period} style={ui.between}>
            <Text style={ui.text}>{MONTHS[Number(m.period.slice(5)) - 1]} {m.period.slice(0, 4)}</Text>
            <Text style={ui.h2}>{m.distanceKm} km</Text>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}
