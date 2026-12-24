import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import {
  Code2,
  Heading2,
  ImagePlus,
  Moon,
  Sigma,
  Sparkles,
  Sun,
  Trash2,
  X,
} from "lucide-react-native";
import { apiFetch, uploadImageAsset } from "@/lib/api";
import { useAppTheme } from "@/lib/theme";

const PILLARS = ["Tech", "Finance", "Math"] as const;

const PILLAR_ACTIVE: Record<string, { bg: string; text: string }> = {
  Tech: { bg: "#0284c7", text: "#fff" },
  Finance: { bg: "#059669", text: "#fff" },
  Math: { bg: "#7c3aed", text: "#fff" },
};

export function MobileEditor({
  editId,
  initialTitle = "",
  initialContent = "",
  initialPillars = [],
  showThemeToggle = true,
}: {
  editId?: string;
  initialTitle?: string;
  initialContent?: string;
  initialPillars?: string[];
  showThemeToggle?: boolean;
}) {
  const { colors, toggleTheme } = useAppTheme();
  const router = useRouter();

  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [userPillars, setUserPillars] = useState<string[]>(initialPillars);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [reedOpen, setReedOpen] = useState(false);
  const [reedPrompt, setReedPrompt] = useState("");
  const [reedStyle, setReedStyle] = useState<"technical" | "explainer" | "tutorial">("technical");
  const [reedImages, setReedImages] = useState<string[]>([]);
  const [reedBusy, setReedBusy] = useState(false);

  useEffect(() => {
    setTitle(initialTitle);
    setContent(initialContent);
    setUserPillars(initialPillars);
    setError(null);
  }, [editId, initialTitle, initialContent]);

  const pickImage = async (forReed = false) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission needed", "Allow photo library access to upload images.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
    });
    if (result.canceled || !result.assets[0]) return;

    setUploading(true);
    try {
      const asset = result.assets[0];
      const url = await uploadImageAsset(asset.uri, asset.mimeType || "image/jpeg");
      if (forReed) {
        setReedImages((prev) => [...prev, url]);
      } else {
        setContent((c) => `${c}${c ? "\n\n" : ""}![Image](${url})\n\n`);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const runReed = async () => {
    setError(null);
    setReedBusy(true);
    try {
      const res = await apiFetch<{
        title?: string;
        content?: string;
        pillars?: string[];
        error?: string;
      }>("/api/ai/reed", {
        method: "POST",
        body: JSON.stringify({
          prompt: reedPrompt,
          style: reedStyle,
          images: reedImages,
        }),
      });
      if (!res.ok) {
        setError(res.data.error || "Reed could not generate the article.");
        return;
      }
      setTitle(res.data.title || "");
      setContent(res.data.content || "");
      if (res.data.pillars?.length) setUserPillars(res.data.pillars);
      setReedOpen(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } finally {
      setReedBusy(false);
    }
  };

  const submitPost = async (published: boolean) => {
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = editId ? `/api/posts/${editId}` : "/api/posts";
      const method = editId ? "PATCH" : "POST";
      const res = await apiFetch<{ post?: { id: string }; error?: string }>(endpoint, {
        method,
        body: JSON.stringify({ title, content, userPillars, published }),
      });
      if (!res.ok) {
        setError(res.data.error || "Could not publish article.");
        return;
      }
      const createdId = editId || res.data.post?.id;
      if (!editId) {
        setTitle("");
        setContent("");
        setUserPillars([]);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (published && createdId) {
        router.replace(`/post/${createdId}`);
      } else if (editId) {
        router.back();
      } else {
        router.push("/(tabs)/profile");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const deletePost = () => {
    if (!editId) return;
    Alert.alert("Delete", "Are you sure you want to delete this?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const res = await apiFetch(`/api/posts/${editId}`, { method: "DELETE" });
          if (res.ok) router.back();
        },
      },
    ]);
  };

  const wordCount = content.trim().split(/\s+/).filter(Boolean).length;
  const readTime = Math.max(1, Math.ceil(wordCount / 200));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable
          onPress={() => setReedOpen((v) => !v)}
          style={({ pressed }) => [
            styles.reedToggle,
            {
              borderColor: reedOpen ? "#7c3aed" : colors.border,
              backgroundColor: reedOpen ? "rgba(124, 58, 237, 0.14)" : colors.card,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Sparkles size={14} color={reedOpen ? "#7c3aed" : colors.text} />
          <Text style={[styles.reedToggleText, { color: reedOpen ? "#7c3aed" : colors.text }]}>
            Ask Reed
          </Text>
        </Pressable>

        <View style={styles.topActions}>
          {editId && (
            <Pressable
              onPress={deletePost}
              style={[styles.secondaryBtn, { borderColor: "rgba(225, 29, 72, 0.35)" }]}
            >
              <Trash2 size={14} color="#e11d48" />
            </Pressable>
          )}
          <Pressable
            disabled={submitting || !title.trim() || !content.trim()}
            onPress={() => submitPost(false)}
            style={({ pressed }) => [
              styles.secondaryBtn,
              {
                borderColor: colors.border,
                opacity: submitting || !title.trim() || !content.trim() ? 0.4 : pressed ? 0.75 : 1,
              },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Draft</Text>
          </Pressable>
          <Pressable
            disabled={submitting || !title.trim() || !content.trim()}
            onPress={() => submitPost(true)}
            style={({ pressed }) => [
              styles.publishBtn,
              {
                backgroundColor: colors.accent,
                opacity: submitting || !title.trim() || !content.trim() ? 0.4 : pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text style={[styles.publishBtnText, { color: colors.accentText }]}>
              {submitting ? "Checking..." : "Publish"}
            </Text>
          </Pressable>
          {showThemeToggle && (
            <Pressable
              onPress={toggleTheme}
              style={({ pressed }) => [
                styles.themeBtn,
                { borderColor: colors.border, opacity: pressed ? 0.65 : 1 },
              ]}
            >
              {colors.isDark ? (
                <Sun size={15} color={colors.text} />
              ) : (
                <Moon size={15} color={colors.text} />
              )}
            </Pressable>
          )}
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {reedOpen && (
            <View
              style={[
                styles.reedCard,
                { borderColor: "rgba(124, 58, 237, 0.35)", backgroundColor: colors.card },
              ]}
            >
              <View style={styles.reedHeader}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Sparkles size={14} color="#7c3aed" />
                  <Text style={styles.reedTitle}>Reed — AI Technical Writer</Text>
                </View>
                <Pressable onPress={() => setReedOpen(false)}>
                  <X size={16} color={colors.muted} />
                </Pressable>
              </View>
              <TextInput
                multiline
                value={reedPrompt}
                onChangeText={setReedPrompt}
                placeholder="Topic, notes, equations, or key points for Reed..."
                placeholderTextColor={colors.muted}
                style={[styles.reedInput, { borderColor: colors.border, color: colors.text }]}
              />
              <View style={styles.reedControls}>
                {(["technical", "explainer", "tutorial"] as const).map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => setReedStyle(s)}
                    style={[
                      styles.styleChip,
                      { backgroundColor: reedStyle === s ? "#7c3aed" : colors.pillBg },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "600",
                        color: reedStyle === s ? "#fff" : colors.muted,
                        textTransform: "capitalize",
                      }}
                    >
                      {s}
                    </Text>
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => pickImage(true)}
                  style={[styles.styleChip, { backgroundColor: colors.pillBg }]}
                >
                  <Text style={{ fontSize: 11, color: colors.text }}>
                    + Media ({reedImages.length})
                  </Text>
                </Pressable>
              </View>
              <Pressable
                disabled={reedBusy || reedPrompt.trim().length < 10}
                onPress={runReed}
                style={({ pressed }) => [
                  styles.reedSubmit,
                  { opacity: reedBusy || reedPrompt.trim().length < 10 ? 0.5 : pressed ? 0.85 : 1 },
                ]}
              >
                <Sparkles size={14} color="#fff" />
                <Text style={styles.reedSubmitText}>
                  {reedBusy ? "Reed is writing..." : "Generate Article"}
                </Text>
              </Pressable>
            </View>
          )}

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <View style={styles.pillarRow}>
            {PILLARS.map((p) => {
              const active = userPillars.includes(p);
              const activePalette = PILLAR_ACTIVE[p];
              return (
                <Pressable
                  key={p}
                  onPress={() =>
                    setUserPillars((prev) =>
                      prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
                    )
                  }
                  style={[
                    styles.pillarChip,
                    {
                      borderColor: active ? activePalette.bg : colors.border,
                      backgroundColor: active ? activePalette.bg : colors.card,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: active ? activePalette.text : colors.muted,
                    }}
                  >
                    {p}
                  </Text>
                </Pressable>
              );
            })}
            <Text style={[styles.wordBadge, { color: colors.muted }]}>
              {wordCount}w · {readTime}m
            </Text>
          </View>

          <View style={[styles.toolbar, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <Pressable
              onPress={() => setContent((c) => `${c}${c ? "\n\n" : ""}## Section\n`)}
              style={styles.toolBtn}
            >
              <Heading2 size={15} color={colors.muted} />
              <Text style={[styles.toolLabel, { color: colors.muted }]}>Heading</Text>
            </Pressable>
            <Pressable
              onPress={() => setContent((c) => `${c} $x^2 + y^2 = z^2$ `)}
              style={styles.toolBtn}
            >
              <Sigma size={15} color={colors.muted} />
              <Text style={[styles.toolLabel, { color: colors.muted }]}>LaTeX</Text>
            </Pressable>
            <Pressable
              onPress={() => setContent((c) => `${c}${c ? "\n\n" : ""}\`\`\`python\n# code\n\`\`\`\n`)}
              style={styles.toolBtn}
            >
              <Code2 size={15} color={colors.muted} />
              <Text style={[styles.toolLabel, { color: colors.muted }]}>Code</Text>
            </Pressable>
            <Pressable disabled={uploading} onPress={() => pickImage(false)} style={styles.toolBtn}>
              <ImagePlus size={15} color={colors.muted} />
              <Text style={[styles.toolLabel, { color: colors.muted }]}>
                {uploading ? "..." : "Image"}
              </Text>
            </Pressable>
          </View>

          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Article title..."
            placeholderTextColor={colors.muted}
            style={[styles.titleInput, { color: colors.text }]}
          />

          <TextInput
            multiline
            value={content}
            onChangeText={setContent}
            placeholder="Write in Markdown... Supports LaTeX ($...$, $$...$$), code blocks, and images."
            placeholderTextColor={colors.muted}
            textAlignVertical="top"
            style={[styles.bodyInput, { color: colors.text }]}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  reedToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  reedToggleText: { fontSize: 12, fontWeight: "600" },
  topActions: { flexDirection: "row", gap: 8, alignItems: "center" },
  secondaryBtn: { borderWidth: 1, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
  secondaryBtnText: { fontSize: 12, fontWeight: "600" },
  publishBtn: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 999 },
  publishBtnText: { fontSize: 12, fontWeight: "700" },
  themeBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { padding: 16, paddingBottom: 40 },
  reedCard: { borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 14, gap: 10 },
  reedHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  reedTitle: { fontSize: 12, fontWeight: "700", color: "#7c3aed" },
  reedInput: { borderWidth: 1, borderRadius: 12, padding: 10, minHeight: 80, fontSize: 13 },
  reedControls: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  styleChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  reedSubmit: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#7c3aed",
    paddingVertical: 10,
    borderRadius: 999,
  },
  reedSubmitText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  errorBox: { backgroundColor: "rgba(225, 29, 72, 0.12)", borderRadius: 12, padding: 12, marginBottom: 12 },
  errorText: { color: "#e11d48", fontSize: 12 },
  pillarRow: { flexDirection: "row", gap: 8, marginBottom: 12, alignItems: "center" },
  pillarChip: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
  wordBadge: { marginLeft: "auto", fontSize: 11, fontVariant: ["tabular-nums"] },
  toolbar: {
    flexDirection: "row",
    justifyContent: "space-around",
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  toolBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6 },
  toolLabel: { fontSize: 11.5, fontWeight: "500" },
  titleInput: { fontSize: 23, fontWeight: "800", letterSpacing: -0.4, marginBottom: 12 },
  bodyInput: { fontSize: 14.5, lineHeight: 22, minHeight: 280 },
});
