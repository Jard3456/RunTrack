import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { KeyboardTypeOptions, StyleProp, ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { C } from "./theme";

export type IconName = keyof typeof Ionicons.glyphMap;

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[ui.card, style]}>{children}</View>;
}

export function Button({ label, onPress, secondary, disabled }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled}
      style={({ pressed }) => [ui.button, secondary && ui.buttonSecondary, (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={[ui.buttonText, secondary && { color: C.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, value, onChange, placeholder, keyboard, secure }: {
  label: string; value: string; onChange: (text: string) => void;
  placeholder?: string; keyboard?: KeyboardTypeOptions; secure?: boolean;
}) {
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={ui.muted}>{label}</Text>
      <TextInput style={ui.input} value={value} onChangeText={onChange} placeholder={placeholder}
        placeholderTextColor="#5c626d" keyboardType={keyboard} secureTextEntry={secure}
        autoCapitalize="none" keyboardAppearance="dark" />
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[ui.chip, active && { backgroundColor: C.lime }]}>
      <Text style={{ color: active ? C.ink : C.text, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}

export function Tile({ icon, label, value, unit, note }: {
  icon: IconName; label: string; value: string; unit?: string; note?: string;
}) {
  return (
    <Card style={{ flex: 1, gap: 6 }}>
      <View style={ui.between}>
        <Text style={ui.muted}>{label}</Text>
        <Ionicons name={icon} size={18} color={C.lime} />
      </View>
      <Text style={ui.value}>
        {value}
        {unit ? <Text style={ui.muted}> {unit}</Text> : null}
      </Text>
      {note ? <Text style={{ color: C.lime, fontSize: 12 }}>{note}</Text> : null}
    </Card>
  );
}

export function Ring({ percent, size = 96 }: { percent: number; size?: number }) {
  const radius = size / 2 - 6;
  const length = 2 * Math.PI * radius;
  const value = Math.min(100, Math.max(0, percent));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={C.line} strokeWidth={8} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={C.lime} strokeWidth={8} fill="none"
          strokeLinecap="round" strokeDasharray={`${length}`} strokeDashoffset={length * (1 - value / 100)}
          rotation={-90} origin={`${size / 2}, ${size / 2}`} />
      </Svg>
      <Text style={ui.value}>{Math.round(value)}%</Text>
    </View>
  );
}

export function Bars({ items }: { items: { label: string; value: number; top: string }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end", height: 150 }}>
      {items.map((item, index) => (
        <View key={index} style={{ flex: 1, alignItems: "center", gap: 4 }}>
          <Text style={{ color: C.text, fontSize: 10 }}>{item.top}</Text>
          <View style={{ width: "100%", maxWidth: 34, height: 8 + (item.value / max) * 100, borderRadius: 8, backgroundColor: C.lime }} />
          <Text style={{ color: C.muted, fontSize: 10 }}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

export const ui = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 130 },
  card: { backgroundColor: C.card, borderRadius: 22, padding: 16, gap: 10 },
  row: { flexDirection: "row", gap: 12 },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { backgroundColor: C.card2, borderRadius: 20, paddingVertical: 9, paddingHorizontal: 14 },
  h1: { color: C.text, fontSize: 28, fontWeight: "800" },
  h2: { color: C.text, fontSize: 18, fontWeight: "700" },
  text: { color: C.text },
  muted: { color: C.muted, fontSize: 13 },
  value: { color: C.text, fontSize: 24, fontWeight: "800" },
  input: { backgroundColor: C.card2, borderRadius: 14, padding: 14, fontSize: 16, color: C.text },
  button: { backgroundColor: C.lime, borderRadius: 30, padding: 16, alignItems: "center" },
  buttonSecondary: { backgroundColor: C.card2 },
  buttonText: { color: C.ink, fontSize: 16, fontWeight: "800" },
});
