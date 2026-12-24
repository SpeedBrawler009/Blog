import React, { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { apiFetch } from "@/lib/api";
import { useAppTheme } from "@/lib/theme";
import { MobileEditor } from "@/components/MobileEditor";

export default function EditArticleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useAppTheme();
  const [loaded, setLoaded] = useState<{
    title: string;
    content: string;
    pillars: string[];
  } | null>(null);

  useEffect(() => {
    if (!id) return;
    apiFetch<{ post?: { title: string; content: string; pillars: string[] } }>(
      `/api/posts/${encodeURIComponent(id)}`
    ).then((res) => {
      if (res.ok && res.data.post) {
        setLoaded({
          title: res.data.post.title,
          content: res.data.post.content,
          pillars: res.data.post.pillars || [],
        });
      }
    });
  }, [id]);

  if (!loaded) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  return (
    <MobileEditor
      editId={id}
      initialTitle={loaded.title}
      initialContent={loaded.content}
      initialPillars={loaded.pillars}
      showThemeToggle={false}
    />
  );
}
