import { Ionicons } from "@expo/vector-icons";
import { Alert, ScrollView, Text, View } from "react-native";
import MapView, { Polyline } from "react-native-maps";
import type { Activity } from "./api";
import { Bars, Button, Card, Tile, ui } from "./components";
import { C, shortDate, time } from "./theme";

type Route = { segments: { latitude: number; longitude: number }[][]; splits: number[]; stages?: { name: string; meters: number; seconds: number }[] };

export type Summary = { activity: Activity; route?: Route; record?: boolean };

export function SummaryScreen({ summary, onClose, onDelete }: {
  summary: Summary; onClose: () => void; onDelete?: () => void;
}) {
  const { activity, route, record } = summary;
  const all = route?.segments.flat() ?? [];
  const lats = all.map((p) => p.latitude);
  const lons = all.map((p) => p.longitude);

  const confirmDelete = () =>
    Alert.alert("¿Borrar esta carrera?", "No se puede deshacer.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Borrar", style: "destructive", onPress: onDelete! },
    ]);

  return (
    <ScrollView contentContainerStyle={[ui.content, { paddingBottom: 30 }]}>
      <Text style={[ui.h2, { textAlign: "center" }]}>Resumen de la carrera</Text>

      <Card style={{ padding: 0, overflow: "hidden" }}>
        {all.length > 1 && (
          <MapView key={all.length} style={{ height: 230 }} userInterfaceStyle="dark" scrollEnabled={false} zoomEnabled={false}
            initialRegion={{
              latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
              longitude: (Math.min(...lons) + Math.max(...lons)) / 2,
              latitudeDelta: Math.max(0.003, (Math.max(...lats) - Math.min(...lats)) * 1.4),
              longitudeDelta: Math.max(0.003, (Math.max(...lons) - Math.min(...lons)) * 1.4),
            }}>
            {route!.segments.map((segment, i) => (
              <Polyline key={i} coordinates={segment} strokeColor={C.lime} strokeWidth={5} />
            ))}
          </MapView>
        )}
        <View style={{ padding: 18, gap: 6 }}>
          {record && (
            <Text style={{ color: C.lime, fontWeight: "800" }}>
              <Ionicons name="star" size={13} /> NUEVO RÉCORD PERSONAL
            </Text>
          )}
          <Text style={[ui.h1, { fontStyle: "italic" }]}>{(activity.title ?? "Carrera").toUpperCase()}</Text>
          <Text style={ui.muted}>{shortDate(new Date(activity.startedAt))}</Text>
        </View>
      </Card>

      <View style={ui.row}>
        <Tile icon="location" label="DISTANCIA" value={String(Number(activity.distanceKm))} unit="km" />
        <Tile icon="stopwatch" label="TIEMPO" value={time(activity.durationSeconds)} />
      </View>
      <View style={ui.row}>
        <Tile icon="flash" label="RITMO" value={time(activity.averagePaceSecKm)} unit="/km" />
        <Tile icon="flame" label="CALORÍAS" value={String(activity.calories ?? "-")} />
      </View>

      {route?.stages && route.stages.length > 0 && (
        <Card>
          <Text style={ui.muted}>POR ETAPA (el total incluye los descansos)</Text>
          {route.stages.map((stage, i) => (
            <View key={i} style={ui.between}>
              <Text style={[ui.text, { flex: 1 }]}>{stage.name}</Text>
              <Text style={ui.muted}>
                {Math.round(stage.meters)} m · {time(stage.seconds)}
                {stage.meters >= 50 ? ` · ${time((stage.seconds / stage.meters) * 1000)} /km` : ""}
              </Text>
            </View>
          ))}
        </Card>
      )}

      {route && route.splits.length > 0 && (
        <Card>
          <Text style={ui.muted}>RITMO POR KILÓMETRO (barra más alta = más rápido)</Text>
          <Bars items={route.splits.slice(-10).map((split, i, list) => ({
            label: `km ${route.splits.length - list.length + i + 1}`,
            value: Math.min(...list) / split,
            top: time(split),
          }))} />
        </Card>
      )}

      <Button label="CONTINUAR" onPress={onClose} />
      {onDelete && <Button label="Borrar carrera" secondary onPress={confirmDelete} />}
    </ScrollView>
  );
}
