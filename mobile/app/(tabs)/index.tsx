import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from "react-native-reanimated";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Moon, Search, Sun, X } from "lucide-react-native";
import { apiFetch } from "@/lib/api";
import { useAppTheme } from "@/lib/theme";
import { MobilePost, MobilePostCard } from "@/components/MobilePostCard";

const TABS = [
  { id: "for-you", label: "For You" },
  { id: "latest", label: "Latest" },
  { id: "following", label: "Following" },
] as const;

const PILLARS = ["All", "Tech", "Finance", "Math"] as const;

export default function FeedScreen() {
  const { colors, toggleTheme } = useAppTheme();
  const router = useRouter();
  const scrollY = useSharedValue(0);
  const flatListRef = useRef<FlatList<MobilePost>>(null);

  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("for-you");
  const [pillar, setPillar] = useState<(typeof PILLARS)[number]>("All");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [posts, setPosts] = useState<MobilePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedHeight, setFeedHeight] = useState(() =>
    Math.floor(Dimensions.get("window").height * 0.68)
  );

  const loadFeed = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) {
        setLoading(true);
        scrollY.value = 0;
        flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
      }
      setError(null);
      try {
        const params = new URLSearchParams({ tab, pillar, offset: "0", limit: "10" });
        if (submittedQuery) params.set("q", submittedQuery);
        const res = await apiFetch<{
          posts?: MobilePost[];
          similarPosts?: MobilePost[];
          hasMore?: boolean;
          error?: string;
        }>(`/api/posts?${params.toString()}`);
        if (res.ok) {
          const direct = res.data.posts || [];
          const similar = res.data.similarPosts || [];
          setPosts(submittedQuery ? [...direct, ...similar] : direct);
          setHasMore(Boolean(res.data.hasMore));
        } else {
          setError(res.data.error || "Failed to load feed.");
        }
      } catch {
        setError("Network error loading feed.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [tab, pillar, submittedQuery]
  );

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        tab,
        pillar,
        offset: String(posts.length),
        limit: "10",
      });
      if (submittedQuery) params.set("q", submittedQuery);
      const res = await apiFetch<{
        posts?: MobilePost[];
        hasMore?: boolean;
      }>(`/api/posts?${params.toString()}`);
      if (res.ok) {
        const next = res.data.posts || [];
        setPosts((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...next.filter((p) => !seen.has(p.id))];
        });
        setHasMore(Boolean(res.data.hasMore));
      }
    } finally {
      setLoadingMore(false);
    }
  }, [tab, pillar, submittedQuery, posts.length, loadingMore, hasMore]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      {/* Top Bar: Straight line (Axiom + Search + Theme) + 2 thin filter lines */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={styles.topRow}>
          {searchOpen ? (
            <View
              style={[
                styles.inlineSearchBox,
                { backgroundColor: colors.pillBg, borderColor: colors.border },
              ]}
            >
              <Search size={13} color={colors.muted} />
              <TextInput
                autoFocus
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={() => {
                  setSubmittedQuery(query.trim());
                  setSearchOpen(false);
                }}
                returnKeyType="search"
                placeholder="Search tech, finance, math..."
                placeholderTextColor={colors.muted}
                style={[styles.searchInput, { color: colors.text }]}
              />
              <Pressable
                onPress={() => {
                  if (query) {
                    setQuery("");
                    setSubmittedQuery("");
                  } else {
                    setSearchOpen(false);
                  }
                }}
                hitSlop={8}
              >
                <X size={14} color={colors.muted} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.brandLeft}>
              <View style={[styles.logoBox, { backgroundColor: colors.accent }]}>
                <Text style={[styles.logoText, { color: colors.accentText }]}>Σλ</Text>
              </View>
              <Text style={[styles.brandName, { color: colors.text }]}>Axiom</Text>
            </View>
          )}

          <View style={styles.topRight}>
            {!searchOpen && (
              <Pressable
                onPress={() => setSearchOpen(true)}
                style={({ pressed }) => [
                  styles.iconBtn,
                  { borderColor: colors.border, opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <Search size={15} color={colors.text} />
              </Pressable>
            )}

            <Pressable
              onPress={toggleTheme}
              style={({ pressed }) => [
                styles.iconBtn,
                { borderColor: colors.border, opacity: pressed ? 0.65 : 1 },
              ]}
            >
              {colors.isDark ? (
                <Sun size={15} color={colors.text} />
              ) : (
                <Moon size={15} color={colors.text} />
              )}
            </Pressable>
          </View>
        </View>

        {/* Thin Line 1: For You · Latest · Following */}
        <View style={styles.thinLine}>
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setTab(t.id)}
                style={[
                  styles.lineTab,
                  active && { borderBottomColor: colors.text, borderBottomWidth: 2 },
                ]}
              >
                <Text
                  style={[
                    styles.lineTabText,
                    { color: active ? colors.text : colors.muted, fontWeight: active ? "700" : "500" },
                  ]}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
          {submittedQuery ? (
            <Pressable
              onPress={() => {
                setQuery("");
                setSubmittedQuery("");
              }}
              style={styles.clearChip}
            >
              <Text style={styles.clearChipText}>&ldquo;{submittedQuery}&rdquo; ×</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Thin Line 2: All · Tech · Finance · Math */}
        <View style={styles.thinLine}>
          {PILLARS.map((p) => {
            const active = pillar === p;
            return (
              <Pressable
                key={p}
                onPress={() => setPillar(p)}
                style={[
                  styles.subPill,
                  {
                    backgroundColor: active ? colors.accent : "transparent",
                  },
                ]}
              >
                <Text
                  style={[
                    styles.subPillText,
                    { color: active ? colors.accentText : colors.muted },
                  ]}
                >
                  {p}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Full-Screen Page-by-Page Feed */}
      <View
        style={{ flex: 1 }}
        onLayout={(e) => {
          const h = Math.floor(e.nativeEvent.layout.height);
          // Only update feedHeight when keyboard isn't shrinking the viewport
          if (h > 0 && !searchOpen && Math.abs(h - feedHeight) > 2) {
            setFeedHeight(h);
          }
        }}
      >
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.text} />
          </View>
        ) : error ? (
          <View style={[styles.empty, { height: feedHeight, paddingHorizontal: 24 }]}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              Could not load feed
            </Text>
            <Text
              style={[
                styles.emptySub,
                { color: colors.muted, textAlign: "center", marginBottom: 14 },
              ]}
            >
              {error}
            </Text>
            <Pressable
              onPress={() => loadFeed()}
              style={[styles.retryBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={{ color: colors.accentText, fontSize: 13, fontWeight: "700" }}>
                Retry
              </Text>
            </Pressable>
          </View>
        ) : (
          <Animated.FlatList
            ref={flatListRef}
            data={posts}
            keyExtractor={(item) => item.id}
            onScroll={onScroll}
            scrollEventThrottle={16}
            pagingEnabled
            snapToInterval={feedHeight}
            snapToAlignment="start"
            decelerationRate="fast"
            disableIntervalMomentum
            initialNumToRender={2}
            maxToRenderPerBatch={2}
            windowSize={3}
            removeClippedSubviews={Platform.OS === "android"}
            showsVerticalScrollIndicator={false}
            onEndReached={loadMore}
            onEndReachedThreshold={0.6}
            getItemLayout={(_data, index) => ({
              length: feedHeight,
              offset: feedHeight * index,
              index,
            })}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  loadFeed(true);
                }}
                tintColor={colors.text}
              />
            }
            renderItem={({ item, index }) => (
              <MobilePostCard
                post={item}
                index={index}
                cardHeight={feedHeight}
                scrollY={scrollY}
                hasMore={hasMore || index < posts.length - 1}
                onPress={() => router.push(`/post/${item.id}`)}
                onNeutralHide={(id) => {
                  setPosts((prev) => {
                    const next = prev.filter((p) => p.id !== id);
                    if (index >= next.length && next.length > 0) {
                      const targetOffset = (next.length - 1) * feedHeight;
                      scrollY.value = targetOffset;
                      flatListRef.current?.scrollToOffset({
                        offset: targetOffset,
                        animated: false,
                      });
                    }
                    return next;
                  });
                }}
                onRequireAuth={() => router.push("/(tabs)/profile")}
              />
            )}
            ListEmptyComponent={
              <View style={[styles.empty, { height: feedHeight }]}>
                <Text style={[styles.emptyTitle, { color: colors.text }]}>
                  No articles found
                </Text>
                <Text style={[styles.emptySub, { color: colors.muted }]}>
                  Pull down to refresh or try another filter.
                </Text>
              </View>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    height: 36,
  },
  brandLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  logoBox: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: { fontSize: 11, fontWeight: "800" },
  brandName: { fontSize: 16, fontWeight: "800", letterSpacing: -0.3 },
  topRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  inlineSearchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 34,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 0 },
  thinLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 2,
  },
  lineTab: {
    paddingVertical: 4,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  lineTabText: { fontSize: 12.5 },
  clearChip: {
    marginLeft: "auto",
    backgroundColor: "rgba(139, 92, 246, 0.14)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  clearChipText: { fontSize: 11, color: "#7c3aed", fontWeight: "600" },
  subPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  subPillText: { fontSize: 11.5, fontWeight: "600" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 16, fontWeight: "700", marginBottom: 4 },
  emptySub: { fontSize: 13 },
  retryBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 },
});
