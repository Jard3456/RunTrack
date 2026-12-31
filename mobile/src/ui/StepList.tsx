import { Text, View } from "react-native";
import { ui } from "./components";
import { C } from "./theme";
import { goalText, paceText } from "./workout";
import type { Step } from "./workout";

export function StepList({ steps }: { steps: Step[] }) {
  return (
    <View style={{ gap: 8 }}>
      {steps.map((step, i) => (
        <View key={i} style={ui.between}>
          <View style={{ flex: 1 }}>
            <Text style={ui.text}>{i + 1}. {step.name}</Text>
            <Text style={ui.muted}>{paceText(step)}</Text>
          </View>
          <Text style={{ color: step.kind === "rest" ? C.muted : C.lime, fontWeight: "800" }}>{goalText(step)}</Text>
        </View>
      ))}
    </View>
  );
}
