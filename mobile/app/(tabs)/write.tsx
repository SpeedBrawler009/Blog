import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useMobileAuth } from "@/lib/auth";
import { useAppTheme } from "@/lib/theme";
import { MobileEditor } from "@/components/MobileEditor";

export default function WriteScreen() {
  const { colors } = useAppTheme();
  const { user } = useMobileAuth();
  const router = useRouter();

  if (!user) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <View style={styles.authPrompt}>
          <View style={[styles.monoBadge, { backgroundColor: colors.accent }]}>
            <Text style={[styles.monoText, { color: colors.accentText }]}>Σλ</Text>
          </View>
          <Text style={[styles.authTitle, { color: colors.text }]}>
            Sign in to write
          </Text>
          <Text style={[styles.authSub, { color: colors.muted }]}>
            Write with LaTeX, code blocks, images, or generate full articles with Reed.
          </Text>
          <Pressable
            onPress={() => router.push("/(tabs)/profile")}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[styles.primaryBtnText, { color: colors.accentText }]}>
              Go to Profile
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <MobileEditor />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  authPrompt: { flex: 1, justifyContent: "center", alignItems: "center", padding: 28 },
  monoBadge: { width: 48, height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  monoText: { fontSize: 18, fontWeight: "800" },
  authTitle: { fontSize: 20, fontWeight: "800", marginBottom: 8 },
  authSub: { fontSize: 13.5, textAlign: "center", lineHeight: 19, marginBottom: 20 },
  primaryBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999 },
  primaryBtnText: { fontSize: 13, fontWeight: "700" },
});
