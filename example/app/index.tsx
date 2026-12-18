import { useSajnLogin } from "@sajn/id-expo";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { fakeBackend, setScenario, type Scenario } from "../lib/fake-backend";

const SCENARIOS: { id: Scenario; label: string }[] = [
  { id: "completes", label: "Lyckas" },
  { id: "cancelled", label: "Avbryts i BankID" },
];

export default function SignIn() {
  const { state, start, retry, cancel, reopen } = useSajnLogin(fakeBackend);
  const [scenario, choose] = useState<Scenario>("completes");

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.content}>
        <Text style={styles.title}>Logga in</Text>

        {state.phase === "idle" || state.phase === "starting" ? (
          <>
            <Text style={styles.body}>
              Logga in med BankID på den här enheten.
            </Text>
            <Button
              title="Logga in med BankID"
              loading={state.phase === "starting"}
              onPress={start}
            />
            <View style={styles.scenarios}>
              <Text style={styles.caption}>Testbackend</Text>
              <View style={styles.row}>
                {SCENARIOS.map(({ id, label }) => (
                  <Pressable
                    key={id}
                    style={[styles.chip, scenario === id && styles.chipActive]}
                    onPress={() => {
                      choose(id);
                      setScenario(id);
                    }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        scenario === id && styles.chipTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </>
        ) : null}

        {state.phase === "waiting" ? (
          <>
            <ActivityIndicator size="large" />
            <Text style={styles.message}>{state.message}</Text>
            <Button title="Öppna BankID" onPress={reopen} />
            <TextButton title="Avbryt" onPress={cancel} />
          </>
        ) : null}

        {state.phase === "failed" ? (
          <>
            <Text style={styles.message}>{state.message}</Text>
            <Button title="Försök igen" onPress={retry} />
            <TextButton title="Avbryt" onPress={cancel} />
          </>
        ) : null}

        {state.phase === "completed" ? (
          <>
            <Text style={styles.message}>
              Inloggad som {state.result.name}.
            </Text>
            <TextButton title="Logga ut" onPress={cancel} />
          </>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const Button = ({
  title,
  loading,
  onPress,
}: {
  title: string;
  loading?: boolean;
  onPress: () => void;
}) => (
  <Pressable style={styles.button} disabled={loading} onPress={onPress}>
    {loading ? (
      <ActivityIndicator color="#fff" />
    ) : (
      <Text style={styles.buttonText}>{title}</Text>
    )}
  </Pressable>
);

const TextButton = ({
  title,
  onPress,
}: {
  title: string;
  onPress: () => void;
}) => (
  <Pressable style={styles.textButton} onPress={onPress}>
    <Text style={styles.textButtonText}>{title}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff" },
  content: { flex: 1, justifyContent: "center", padding: 24, gap: 16 },
  title: { fontSize: 32, fontWeight: "700", color: "#111" },
  body: { fontSize: 17, color: "#444" },
  message: { fontSize: 17, lineHeight: 24, color: "#111", textAlign: "center" },
  button: {
    height: 52,
    borderRadius: 12,
    backgroundColor: "#193e4f",
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "#fff", fontSize: 17, fontWeight: "600" },
  textButton: { height: 44, alignItems: "center", justifyContent: "center" },
  textButtonText: { color: "#193e4f", fontSize: 17, fontWeight: "600" },
  scenarios: { marginTop: 24, gap: 8 },
  caption: { fontSize: 13, color: "#777", textTransform: "uppercase" },
  row: { flexDirection: "row", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#ccc",
  },
  chipActive: { backgroundColor: "#193e4f", borderColor: "#193e4f" },
  chipText: { fontSize: 15, color: "#333" },
  chipTextActive: { color: "#fff" },
});
