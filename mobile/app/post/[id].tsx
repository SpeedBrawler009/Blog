import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as Speech from "expo-speech";
import * as Haptics from "expo-haptics";
import { Bookmark, Headphones, Heart, Pencil, Square, Trash2, UserCheck, UserPlus } from "lucide-react-native";
import { apiFetch } from "@/lib/api";
import { useMobileAuth } from "@/lib/auth";
import { useAppTheme } from "@/lib/theme";
import { MobileMarkdownView } from "@/components/MobileMarkdownView";
import { getCachedMobilePost, setCachedMobilePost } from "@/lib/cache";

interface PostDetail {
  id: string;
  title: string;
  content: string;
  tldr: string[];
  pillars: string[];
  tags: string[];
  readTime: number;
  published?: boolean;
  createdAt: string;
  likeCount: number;
  liked: boolean;
  saved: boolean;
  isFollowing: boolean;
  author: { id: string; uid: string; name: string };
}

export default function PostReaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useAppTheme();
  const { user } = useMobileAuth();
  const router = useRouter();

  const initialCached = id ? getCachedMobilePost<PostDetail>(id) : null;
  const [post, setPost] = useState<PostDetail | null>(initialCached);
  const [loading, setLoading] = useState(!initialCached);
  const [speaking, setSpeaking] = useState(false);
  const cancelledRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      return () => {
        cancelledRef.current = true;
        Speech.stop();
        setSpeaking(false);
      };
    }, [])
  );

  useEffect(() => {
    if (!id) return;
    const cached = getCachedMobilePost<PostDetail>(id);
    if (cached) {
      setPost(cached);
      setLoading(false);
    }
    apiFetch<{ post?: PostDetail }>(`/api/posts/${encodeURIComponent(id)}`)
      .then((res) => {
        if (res.ok && res.data.post) {
          setPost(res.data.post);
          setCachedMobilePost(id, res.data.post);
        }
      })
      .finally(() => setLoading(false));

    return () => {
      cancelledRef.current = true;
      Speech.stop();
    };
  }, [id]);

  const toggleListen = async () => {
    if (!post) return;
    if (speaking) {
      cancelledRef.current = true;
      Speech.stop();
      setSpeaking(false);
      return;
    }

    setSpeaking(true);
    cancelledRef.current = false;
    const res = await apiFetch<{ sentences?: string[] }>("/api/speech-script", {
      method: "POST",
      body: JSON.stringify({ title: post.title, content: post.content }),
    });
    const sentences = res.data.sentences || [post.title];

    const speakNext = (idx: number) => {
      if (cancelledRef.current || idx >= sentences.length) {
        setSpeaking(false);
        return;
      }
      Speech.speak(sentences[idx], {
        rate: 1.0,
        onDone: () => speakNext(idx + 1),
        onStopped: () => setSpeaking(false),
        onError: () => setSpeaking(false),
      });
    };
    speakNext(0);
  };

  const toggleInteraction = async (type: "LIKE" | "SAVE") => {
    if (!post) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const res = await apiFetch<{ active?: boolean; count?: number }>("/api/interactions", {
      method: "POST",
      body: JSON.stringify({ postId: post.id, type }),
    });
    if (res.status === 401) {
      router.push("/(tabs)/profile");
      return;
    }
    if (res.ok) {
      setPost((prev) =>
        prev
          ? type === "LIKE"
            ? { ...prev, liked: Boolean(res.data.active), likeCount: res.data.count ?? prev.likeCount }
            : { ...prev, saved: Boolean(res.data.active) }
          : prev
      );
    }
  };

  const toggleFollow = async () => {
    if (!post) return;
    const res = await apiFetch<{ following?: boolean }>("/api/follow", {
      method: "POST",
      body: JSON.stringify({ targetUserId: post.author.id }),
    });
    if (res.status === 401) {
      router.push("/(tabs)/profile");
      return;
    }
    if (res.ok) {
      setPost((prev) => (prev ? { ...prev, isFollowing: Boolean(res.data.following) } : prev));
    }
  };

  const handleDelete = () => {
    if (!post) return;
    Alert.alert("Delete Article", "Are you sure you want to delete this article permanently?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const res = await apiFetch(`/api/posts/${post.id}`, { method: "DELETE" });
          if (res.ok) {
            router.back();
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  if (!post) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={{ color: colors.text }}>Article not found.</Text>
      </View>
    );
  }

  const isOwner = Boolean(user && post.author.id === user.id);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={styles.container}
    >
      <View style={styles.pillarRow}>
        {post.pillars.map((p) => (
          <View key={p} style={[styles.pillar, { borderColor: colors.border }]}>
            <Text style={[styles.pillarText, { color: colors.text }]}>{p}</Text>
          </View>
        ))}
      </View>

      <Text style={[styles.title, { color: colors.text }]}>{post.title}</Text>

      <View style={styles.authorRow}>
        <Pressable
          onPress={() =>
            router.push({ pathname: "/user/[uid]", params: { uid: post.author.uid } })
          }
          style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.65 : 1 })}
        >
          <Text style={[styles.authorName, { color: colors.text }]}>{post.author.name}</Text>
          <Text style={[styles.authorMeta, { color: colors.muted }]}>
            @{post.author.uid} · {post.readTime} min read
          </Text>
        </Pressable>
        {!isOwner && (
          <Pressable
            onPress={toggleFollow}
            style={[
              styles.followBtn,
              {
                backgroundColor: post.isFollowing ? colors.card : colors.accent,
                borderColor: colors.border,
                borderWidth: post.isFollowing ? 1 : 0,
              },
            ]}
          >
            {post.isFollowing ? (
              <UserCheck size={13} color={colors.text} />
            ) : (
              <UserPlus size={13} color={colors.accentText} />
            )}
            <Text
              style={{
                fontSize: 12,
                fontWeight: "600",
                color: post.isFollowing ? colors.text : colors.accentText,
              }}
            >
              {post.isFollowing ? "Following" : "Follow"}
            </Text>
          </Pressable>
        )}
      </View>

      <View style={[styles.actionBar, { flexWrap: "wrap" }]}>
        {post.published === false ? (
          <Pressable
            onPress={() => router.push({ pathname: "/edit/[id]", params: { id: post.id } })}
            style={[styles.listenBtn, { backgroundColor: colors.accent }]}
          >
            <Pencil size={13} color={colors.accentText} />
            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.accentText }}>
              Edit &amp; Publish Draft
            </Text>
          </Pressable>
        ) : (
          <>
            <Pressable
              onPress={toggleListen}
              style={[styles.listenBtn, { backgroundColor: colors.accent }]}
            >
              {speaking ? (
                <Square size={13} color={colors.accentText} />
              ) : (
                <Headphones size={14} color={colors.accentText} />
              )}
              <Text style={{ fontSize: 12, fontWeight: "600", color: colors.accentText }}>
                {speaking ? "Stop" : "Listen"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => toggleInteraction("LIKE")}
              style={[styles.pillBtn, { borderColor: colors.border }]}
            >
              <Heart
                size={14}
                color={post.liked ? "#e11d48" : colors.muted}
                fill={post.liked ? "#e11d48" : "none"}
              />
              <Text style={{ fontSize: 12, color: colors.text }}>{post.likeCount}</Text>
            </Pressable>

            <Pressable
              onPress={() => toggleInteraction("SAVE")}
              style={[styles.pillBtn, { borderColor: colors.border }]}
            >
              <Bookmark
                size={14}
                color={post.saved ? "#d97706" : colors.muted}
                fill={post.saved ? "#d97706" : "none"}
              />
              <Text style={{ fontSize: 12, color: colors.text }}>
                {post.saved ? "Saved" : "Save"}
              </Text>
            </Pressable>
          </>
        )}

        {isOwner && (
          <>
            {post.published !== false && (
              <Pressable
                onPress={() => router.push({ pathname: "/edit/[id]", params: { id: post.id } })}
                style={[styles.pillBtn, { borderColor: colors.border }]}
              >
                <Pencil size={13} color={colors.text} />
                <Text style={{ fontSize: 12, fontWeight: "600", color: colors.text }}>Edit</Text>
              </Pressable>
            )}
            <Pressable
              onPress={handleDelete}
              style={[styles.pillBtn, { borderColor: "rgba(225, 29, 72, 0.35)" }]}
            >
              <Trash2 size={13} color="#e11d48" />
              <Text style={{ fontSize: 12, fontWeight: "600", color: "#e11d48" }}>Delete</Text>
            </Pressable>
          </>
        )}
      </View>

      {post.tldr.length > 0 && (
        <View style={[styles.tldrBox, { backgroundColor: colors.pillBg, borderColor: colors.border }]}>
          <Text style={[styles.tldrLabel, { color: colors.muted }]}>TL;DR</Text>
          <MobileMarkdownView
            content={post.tldr.map((b) => `- ${b}`).join("\n")}
            compact
            backgroundColor={colors.pillBg}
          />
        </View>
      )}

      <MobileMarkdownView content={post.content} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { padding: 18, paddingBottom: 48 },
  pillarRow: { flexDirection: "row", gap: 6, marginBottom: 10 },
  pillar: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  pillarText: { fontSize: 11, fontWeight: "600" },
  title: { fontSize: 25, fontWeight: "800", letterSpacing: -0.4, marginBottom: 14 },
  authorRow: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  authorName: { fontSize: 14, fontWeight: "600" },
  authorMeta: { fontSize: 12 },
  followBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  actionBar: { flexDirection: "row", gap: 8, marginBottom: 18 },
  listenBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  pillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  tldrBox: { borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 18, gap: 6 },
  tldrLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  tldrBullet: { fontSize: 13.5, lineHeight: 19 },
  heading: { fontSize: 19, fontWeight: "700", marginTop: 14, marginBottom: 8 },
  paragraph: { fontSize: 15, lineHeight: 23, marginBottom: 12 },
  codeBox: { borderRadius: 12, padding: 14, marginBottom: 14 },
  codeText: { color: "#e5e7eb", fontFamily: "monospace", fontSize: 12.5 },
  articleImage: { width: "100%", height: 210, borderRadius: 12, marginBottom: 14 },
});
