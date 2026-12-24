import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronRight, Heart, UserCheck, UserPlus } from "lucide-react-native";
import { apiFetch } from "@/lib/api";
import { resolveMediaUrl } from "@/lib/config";
import { useAppTheme } from "@/lib/theme";
import { MobilePost } from "@/components/MobilePostCard";

const PILLAR_DOT: Record<string, string> = {
  Tech: "#0284c7",
  Finance: "#059669",
  Math: "#7c3aed",
};

const PILLAR_SHORT: Record<string, string> = {
  Tech: "T",
  Finance: "F",
  Math: "M",
};

interface PublicProfile {
  id: string;
  uid: string;
  name: string;
  image: string | null;
  bio: string | null;
  followerCount: number;
  followingCount: number;
  isOwner: boolean;
  isFollowing: boolean;
}

export default function AuthorProfileScreen() {
  const { uid } = useLocalSearchParams<{ uid: string }>();
  const { colors } = useAppTheme();
  const router = useRouter();

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [posts, setPosts] = useState<MobilePost[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    try {
      const [pRes, postsRes] = await Promise.all([
        apiFetch<{ profile?: PublicProfile }>(`/api/users/${encodeURIComponent(uid)}`),
        apiFetch<{ posts?: MobilePost[] }>(`/api/posts?authorUid=${encodeURIComponent(uid)}`),
      ]);
      if (pRes.ok && pRes.data.profile) setProfile(pRes.data.profile);
      if (postsRes.ok) setPosts(postsRes.data.posts || []);
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleFollow = async () => {
    if (!profile) return;
    const res = await apiFetch<{ following?: boolean; followerCount?: number }>("/api/follow", {
      method: "POST",
      body: JSON.stringify({ targetUserId: profile.id }),
    });
    if (res.status === 401) {
      router.push("/(tabs)/profile");
      return;
    }
    if (res.ok) {
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              isFollowing: Boolean(res.data.following),
              followerCount: res.data.followerCount ?? prev.followerCount,
            }
          : prev
      );
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <Text style={{ color: colors.text }}>User not found.</Text>
      </View>
    );
  }

  const avatarUri = resolveMediaUrl(profile.image);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        {avatarUri ? (
          <Image source={{ uri: avatarUri }} style={styles.avatarImg} />
        ) : (
          <View style={[styles.avatar, { backgroundColor: colors.accent }]}>
            <Text style={[styles.avatarText, { color: colors.accentText }]}>
              {profile.name[0]?.toUpperCase()}
            </Text>
          </View>
        )}

        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: colors.text }]}>{profile.name}</Text>
          <Text style={[styles.uid, { color: colors.muted }]}>@{profile.uid}</Text>
        </View>

        {!profile.isOwner && (
          <Pressable
            onPress={toggleFollow}
            style={[
              styles.followBtn,
              {
                backgroundColor: profile.isFollowing ? colors.card : colors.accent,
                borderColor: colors.border,
                borderWidth: profile.isFollowing ? 1 : 0,
              },
            ]}
          >
            {profile.isFollowing ? (
              <UserCheck size={13} color={colors.text} />
            ) : (
              <UserPlus size={13} color={colors.accentText} />
            )}
            <Text
              style={{
                fontSize: 12,
                fontWeight: "600",
                color: profile.isFollowing ? colors.text : colors.accentText,
              }}
            >
              {profile.isFollowing ? "Following" : "Follow"}
            </Text>
          </Pressable>
        )}
      </View>

      {profile.bio ? (
        <Text style={[styles.bio, { color: colors.text }]}>{profile.bio}</Text>
      ) : null}

      <Text style={[styles.sectionLabel, { color: colors.muted }]}>
        PUBLISHED ARTICLES ({posts.length})
      </Text>

      {posts.length === 0 ? (
        <View style={[styles.emptyCard, { borderColor: colors.border }]}>
          <Text style={{ fontSize: 13, color: colors.muted }}>
            No published articles yet.
          </Text>
        </View>
      ) : (
        <View style={[styles.listCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {posts.map((p, idx) => {
            const dotColor = PILLAR_DOT[p.pillars[0]] || colors.muted;
            const dateStr = new Date(p.createdAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            });
            return (
              <Pressable
                key={p.id}
                onPress={() => router.push({ pathname: "/post/[id]", params: { id: p.id } })}
                style={({ pressed }) => [
                  styles.listRow,
                  idx < posts.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  },
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: dotColor }]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={2}>
                    {p.title}
                  </Text>
                  <View style={styles.rowMetaWrap}>
                    <Text style={[styles.rowMeta, { color: colors.muted }]}>
                      {p.pillars.map((pl) => PILLAR_SHORT[pl] || pl).join(" · ")} · {dateStr} · {p.readTime} min read
                    </Text>
                    <View style={styles.rowLikeWrap}>
                      <Heart size={11} color={colors.muted} />
                      <Text style={[styles.rowMeta, { color: colors.muted }]}>{p.likeCount}</Text>
                    </View>
                  </View>
                </View>
                <ChevronRight size={16} color={colors.muted} />
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: 18, paddingBottom: 40 },
  header: { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 12 },
  avatar: { width: 54, height: 54, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  avatarImg: { width: 54, height: 54, borderRadius: 999 },
  avatarText: { fontSize: 20, fontWeight: "800" },
  name: { fontSize: 18, fontWeight: "800", letterSpacing: -0.3 },
  uid: { fontSize: 12.5, marginTop: 2 },
  followBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  bio: { fontSize: 13.5, lineHeight: 19, marginBottom: 18 },
  sectionLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, marginBottom: 10 },
  emptyCard: { borderWidth: 1, borderStyle: "dashed", borderRadius: 16, paddingVertical: 32, alignItems: "center" },
  listCard: { borderWidth: 1, borderRadius: 16, overflow: "hidden" },
  listRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 14 },
  dot: { width: 8, height: 8, borderRadius: 999 },
  rowTitle: { fontSize: 14.5, fontWeight: "700", lineHeight: 20, marginBottom: 4 },
  rowMetaWrap: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  rowLikeWrap: { flexDirection: "row", alignItems: "center", gap: 3 },
  rowMeta: { fontSize: 11.5 },
});
