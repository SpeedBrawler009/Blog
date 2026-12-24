import React, { memo, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { ArrowUpRight, Bookmark, ChevronUp, EyeOff, Heart } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useAppTheme } from "@/lib/theme";
import { apiFetch } from "@/lib/api";

export interface MobilePost {
  id: string;
  title: string;
  content: string;
  tldr: string[];
  pillars: string[];
  tags: string[];
  readTime: number;
  createdAt: string;
  updatedAt?: string;
  likeCount: number;
  saveCount: number;
  liked: boolean;
  saved: boolean;
  similarity?: number;
  author: {
    id: string;
    uid: string;
    name: string;
    image: string | null;
  };
}

const PILLAR_COLORS: Record<string, { bg: string; text: string }> = {
  Tech: { bg: "rgba(14, 165, 233, 0.14)", text: "#0284c7" },
  Finance: { bg: "rgba(16, 185, 129, 0.14)", text: "#059669" },
  Math: { bg: "rgba(139, 92, 246, 0.14)", text: "#7c3aed" },
};

export const MobilePostCard = memo(function MobilePostCard({
  post,
  index,
  cardHeight,
  scrollY,
  hasMore,
  onPress,
  onNeutralHide,
  onRequireAuth,
}: {
  post: MobilePost;
  index: number;
  cardHeight?: number;
  scrollY?: SharedValue<number>;
  hasMore?: boolean;
  onPress: () => void;
  onNeutralHide?: (id: string) => void;
  onRequireAuth: () => void;
}) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const [liked, setLiked] = useState(post.liked);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [saved, setSaved] = useState(post.saved);

  useEffect(() => {
    setLiked(post.liked);
    setLikeCount(post.likeCount);
    setSaved(post.saved);
  }, [post.id, post.liked, post.likeCount, post.saved]);

  const animatedStyle = useAnimatedStyle(() => {
    if (!cardHeight || cardHeight <= 0 || !scrollY) return {};
    const inputRange = [
      (index - 1) * cardHeight,
      index * cardHeight,
      (index + 1) * cardHeight,
    ];
    const scale = interpolate(
      scrollY.value,
      inputRange,
      [0.97, 1, 0.97],
      Extrapolation.CLAMP
    );
    const opacity = interpolate(
      scrollY.value,
      inputRange,
      [0.7, 1, 0.7],
      Extrapolation.CLAMP
    );
    return { transform: [{ scale }], opacity };
  });

  const toggle = async (type: "LIKE" | "SAVE" | "NEUTRAL") => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const res = await apiFetch<{ active?: boolean; count?: number }>("/api/interactions", {
      method: "POST",
      body: JSON.stringify({ postId: post.id, type }),
    });
    if (res.status === 401) {
      onRequireAuth();
      return;
    }
    if (res.ok) {
      if (type === "LIKE") {
        setLiked(Boolean(res.data.active));
        setLikeCount(res.data.count ?? likeCount);
      } else if (type === "SAVE") {
        setSaved(Boolean(res.data.active));
      } else if (type === "NEUTRAL" && res.data.active) {
        onNeutralHide?.(post.id);
      }
    }
  };

  const previewExcerpt =
    post.content.replace(/[#*`>$]/g, "").replace(/\s+/g, " ").trim().slice(0, 240) + "...";

  const dateStr = new Date(post.createdAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

  // Compact list item mode (used on Profile tab)
  if (!cardHeight) {
    return (
      <Pressable
        onPress={onPress}
        style={[
          styles.compactCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={styles.compactTop}>
          <View style={styles.pillarRow}>
            {post.pillars.map((p) => {
              const badge = PILLAR_COLORS[p] || { bg: colors.pillBg, text: colors.muted };
              return (
                <View key={p} style={[styles.pillarPill, { backgroundColor: badge.bg }]}>
                  <Text style={[styles.pillarText, { color: badge.text }]}>{p}</Text>
                </View>
              );
            })}
          </View>
          <Text style={[styles.compactMeta, { color: colors.muted }]}>
            {dateStr} · {post.readTime}m
          </Text>
        </View>
        <Text style={[styles.compactTitle, { color: colors.text }]} numberOfLines={2}>
          {post.title}
        </Text>
        <View style={styles.compactBottom}>
          <Text style={[styles.compactLikes, { color: colors.muted }]}>
            ♥ {likeCount}
          </Text>
        </View>
      </Pressable>
    );
  }

  // Full-screen page mode (used on Feed tab)
  return (
    <View style={{ height: cardHeight, backgroundColor: colors.bg }}>
      <Animated.View style={[styles.pageContainer, animatedStyle]}>
        <View style={styles.topSection}>
          <View style={styles.metaRow}>
            <Pressable
              onPress={() =>
                router.push({ pathname: "/user/[uid]", params: { uid: post.author.uid } })
              }
              style={({ pressed }) => [styles.authorPill, { opacity: pressed ? 0.65 : 1 }]}
            >
              <View style={[styles.miniAvatar, { backgroundColor: colors.pillBg }]}>
                <Text style={[styles.miniAvatarText, { color: colors.text }]}>
                  {post.author.name[0]?.toUpperCase()}
                </Text>
              </View>
              <Text style={[styles.metaText, { color: colors.muted }]} numberOfLines={1}>
                {post.author.name} · {dateStr} · {post.readTime} min read
              </Text>
            </Pressable>
          </View>

          <View style={styles.pillarRow}>
            {post.pillars.map((p) => {
              const badge = PILLAR_COLORS[p] || { bg: colors.pillBg, text: colors.muted };
              return (
                <View key={p} style={[styles.pillarPill, { backgroundColor: badge.bg }]}>
                  <Text style={[styles.pillarText, { color: badge.text }]}>{p}</Text>
                </View>
              );
            })}
            {typeof post.similarity === "number" && (
              <View style={styles.simBadge}>
                <Text style={styles.simText}>Related</Text>
              </View>
            )}
          </View>

          <Pressable
            onPress={onPress}
            style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1, gap: 12 })}
          >
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={3}>
              {post.title}
            </Text>

            {post.tldr.length > 0 ? (
              <View
                style={[
                  styles.tldrCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.tldrLabel, { color: colors.muted }]}>KEY TAKEAWAYS</Text>
                {post.tldr.slice(0, 3).map((bullet, idx) => (
                  <Text
                    key={idx}
                    style={[styles.tldrBullet, { color: colors.text }]}
                    numberOfLines={4}
                  >
                    • {bullet}
                  </Text>
                ))}
              </View>
            ) : (
              <Text style={[styles.excerpt, { color: colors.muted }]} numberOfLines={7}>
                {previewExcerpt}
              </Text>
            )}
          </Pressable>

          <View style={styles.tagsRow}>
            {post.tags.slice(0, 3).map((tag) => (
              <View key={tag} style={[styles.tagChip, { backgroundColor: colors.pillBg }]}>
                <Text style={[styles.tagText, { color: colors.muted }]}>
                  #{tag.replace(/\s+/g, "")}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.bottomSection}>
          <Pressable
            onPress={onPress}
            style={({ pressed }) => [styles.readLinkRow, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={[styles.readLinkText, { color: colors.muted }]}>
              Tap to open full article
            </Text>
            <ArrowUpRight size={14} color={colors.muted} />
          </Pressable>

          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            <View style={styles.actions}>
              <Pressable
                onPress={() => toggle("LIKE")}
                style={({ pressed }) => [styles.actionBtn, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Heart
                  size={19}
                  color={liked ? "#e11d48" : colors.muted}
                  fill={liked ? "#e11d48" : "none"}
                />
                <Text style={[styles.actionCount, { color: liked ? "#e11d48" : colors.muted }]}>
                  {likeCount}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => toggle("SAVE")}
                style={({ pressed }) => [styles.actionBtn, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Bookmark
                  size={19}
                  color={saved ? "#d97706" : colors.muted}
                  fill={saved ? "#d97706" : "none"}
                />
              </Pressable>

              <Pressable
                onPress={() => toggle("NEUTRAL")}
                style={({ pressed }) => [styles.actionBtn, { opacity: pressed ? 0.6 : 1 }]}
              >
                <EyeOff size={19} color={colors.muted} />
              </Pressable>
            </View>

            {hasMore && (
              <View style={styles.swipeHint}>
                <ChevronUp size={14} color={colors.muted} />
                <Text style={[styles.swipeText, { color: colors.muted }]}>Swipe up for next</Text>
              </View>
            )}
          </View>
        </View>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  pageContainer: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    justifyContent: "space-between",
  },
  topSection: { gap: 13 },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  authorPill: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  miniAvatar: {
    width: 24,
    height: 24,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  miniAvatarText: { fontSize: 11, fontWeight: "700" },
  metaText: { fontSize: 12.5, flexShrink: 1 },
  counterText: { fontSize: 11, fontWeight: "600", fontVariant: ["tabular-nums"] },
  pillarRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pillarPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillarText: { fontSize: 11, fontWeight: "700" },
  simBadge: {
    backgroundColor: "rgba(139, 92, 246, 0.14)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  simText: { fontSize: 11, fontWeight: "600", color: "#7c3aed" },
  title: { fontSize: 25, fontWeight: "800", letterSpacing: -0.5, lineHeight: 31 },
  tldrCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 7,
  },
  tldrLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 0.9 },
  tldrBullet: { fontSize: 13.5, lineHeight: 19.5 },
  excerpt: { fontSize: 15, lineHeight: 22 },
  tagsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tagChip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  tagText: { fontSize: 11 },
  bottomSection: { gap: 10 },
  readLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    paddingVertical: 2,
  },
  readLinkText: { fontSize: 12.5, fontWeight: "600" },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actions: { flexDirection: "row", alignItems: "center", gap: 16 },
  actionBtn: { flexDirection: "row", alignItems: "center", gap: 5, padding: 4 },
  actionCount: { fontSize: 13, fontWeight: "600" },
  swipeHint: { flexDirection: "row", alignItems: "center", gap: 3 },
  swipeText: { fontSize: 11, fontWeight: "500" },

  // Compact card (Profile tab)
  compactCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    gap: 8,
  },
  compactTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  compactMeta: { fontSize: 11.5 },
  compactTitle: { fontSize: 15.5, fontWeight: "700", lineHeight: 21 },
  compactBottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  compactLikes: { fontSize: 12, fontWeight: "500" },
});
