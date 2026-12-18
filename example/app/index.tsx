import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { useSajnLogin } from "@sajn/id-expo";
import { SajnLogin } from "@sajn/id-expo/ui";
import { useFonts } from "expo-font";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { fakeBackend, setScenario, type Scenario } from "../lib/fake-backend";

const SCENARIOS: { id: Scenario; label: string }[] = [
  { id: "completes", label: "Lyckas" },
  { id: "cancelled", label: "Avbryts i BankID" },
];

// The font of sajn ID Inloggning's hosted page.
const INTER = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
};

export default function SignIn() {
  const login = useSajnLogin(fakeBackend);
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });
  const [scenario, choose] = useState<Scenario>("completes");

  return (
    <SafeAreaView style={styles.screen}>
      <SajnLogin
        login={login}
        appName="Exempelappen"
        theme={fontsLoaded ? { fonts: INTER } : undefined}
      />

      {/* Controls for the fake backend, not part of the login. */}
      <View style={styles.dev}>
        {login.state.phase === "completed" ? (
          <DevLink label="Logga ut" onPress={login.cancel} />
        ) : (
          <>
            <Text style={styles.devText}>Testbackend</Text>
            {SCENARIOS.map(({ id, label }) => (
              <DevLink
                key={id}
                label={label}
                isActive={scenario === id}
                onPress={() => {
                  choose(id);
                  setScenario(id);
                }}
              />
            ))}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const DevLink = ({
  label,
  isActive = false,
  onPress,
}: {
  label: string;
  isActive?: boolean;
  onPress: () => void;
}) => (
  <Pressable accessibilityRole="button" hitSlop={12} onPress={onPress}>
    <Text style={[styles.devText, isActive && styles.devActive]}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff" },
  dev: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    columnGap: 20,
    minHeight: 32,
    paddingBottom: 8,
  },
  devText: { fontSize: 12, color: "#6b7688" },
  devActive: { color: "#151c28", textDecorationLine: "underline" },
});
