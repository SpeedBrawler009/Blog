import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import {
  ChevronRight,
  Edit3,
  Heart,
  ImagePlus,
  LogOut,
  Moon,
  Settings,
  Shield,
  Sun,
  X,
} from "lucide-react-native";
import { apiFetch, uploadImageAsset } from "@/lib/api";
import { resolveMediaUrl } from "@/lib/config";
import { useMobileAuth } from "@/lib/auth";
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

function formatPostDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

interface FullProfile {
  followerCount: number;
  followingCount: number;
  socials: Record<string, string>;
  interests: string[];
}

interface ConnectionUser {
  id: string;
  uid: string;
  name: string;
  image: string | null;
  bio: string | null;
  isSelf: boolean;
  isFollowing: boolean;
}

export default function ProfileScreen() {
  const { colors, toggleTheme } = useAppTheme();
  const { user, login, register, logout, logoutAll, refreshUser } = useMobileAuth();
  const router = useRouter();

  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [uid, setUid] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState<"published" | "saved" | "drafts">("published");
  const [posts, setPosts] = useState<MobilePost[]>([]);
  const [meta, setMeta] = useState<FullProfile>({
    followerCount: 0,
    followingCount: 0,
    socials: {},
    interests: [],
  });
  const [refreshing, setRefreshing] = useState(false);

  const [sheet, setSheet] = useState<"none" | "edit" | "security" | "followers" | "following">("none");
  const [connUsers, setConnUsers] = useState<ConnectionUser[]>([]);
  const [connLoading, setConnLoading] = useState(false);
  const [editName, setEditName] = useState("");
  const [editImage, setEditImage] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editGithub, setEditGithub] = useState("");
  const [editTwitter, setEditTwitter] = useState("");
  const [editLinkedin, setEditLinkedin] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [sheetMsg, setSheetMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    let url = `/api/posts?authorUid=${encodeURIComponent(user.uid)}`;
    if (tab === "saved") url = "/api/posts?saved=true";
    if (tab === "drafts") url = "/api/posts?drafts=true";

    const [postsRes, profileRes] = await Promise.all([
      apiFetch<{ posts?: MobilePost[] }>(url),
      apiFetch<{ profile?: FullProfile }>(`/api/users/${encodeURIComponent(user.uid)}`),
    ]);
    if (postsRes.ok) setPosts(postsRes.data.posts || []);
    if (profileRes.ok && profileRes.data.profile) {
      setMeta({
        followerCount: profileRes.data.profile.followerCount ?? 0,
        followingCount: profileRes.data.profile.followingCount ?? 0,
        socials: profileRes.data.profile.socials ?? {},
        interests: profileRes.data.profile.interests ?? [],
      });
    }
    setRefreshing(false);
  }, [user, tab]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const openConnections = async (type: "followers" | "following") => {
    if (!user) return;
    setSheet(type);
    setConnLoading(true);
    try {
      const res = await apiFetch<{ users?: ConnectionUser[] }>(
        `/api/users/${encodeURIComponent(user.uid)}/connections?type=${type}`
      );
      if (res.ok) setConnUsers(res.data.users || []);
    } finally {
      setConnLoading(false);
    }
  };

  const toggleConnFollow = async (targetUserId: string) => {
    const res = await apiFetch<{ following?: boolean }>("/api/follow", {
      method: "POST",
      body: JSON.stringify({ targetUserId }),
    });
    if (res.ok) {
      setConnUsers((prev) =>
        prev.map((u) =>
          u.id === targetUserId ? { ...u, isFollowing: Boolean(res.data.following) } : u
        )
      );
      loadData();
    }
  };

  const handleAuth = async () => {
    setAuthError(null);
    setBusy(true);
    try {
      const err =
        authMode === "login"
          ? await login(email, password)
          : await register({ name, uid, email, password });
      if (err) setAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <ScrollView
          contentContainerStyle={styles.authScroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.authBrand}>
            <View style={[styles.authLogo, { backgroundColor: colors.accent }]}>
              <Text style={[styles.authLogoText, { color: colors.accentText }]}>Σλ</Text>
            </View>
            <Text style={[styles.authHeading, { color: colors.text }]}>Welcome to Axiom</Text>
            <Text style={[styles.authTagline, { color: colors.muted }]}>
              Minimalist writing on Tech, Finance &amp; Math
            </Text>
          </View>

          <View
            style={[
              styles.authCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.segmented,
                { backgroundColor: colors.pillBg, borderColor: colors.border },
              ]}
            >
              {(["login", "register"] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => {
                    setAuthMode(m);
                    setAuthError(null);
                  }}
                  style={[
                    styles.segBtn,
                    authMode === m && { backgroundColor: colors.card },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: "600",
                      color: authMode === m ? colors.text : colors.muted,
                    }}
                  >
                    {m === "login" ? "Sign In" : "Create Profile"}
                  </Text>
                </Pressable>
              ))}
            </View>

            {authError && (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{authError}</Text>
              </View>
            )}

            {authMode === "register" && (
              <>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>FULL NAME</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Ada Lovelace"
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.bg }]}
                />
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>HANDLE (UID)</Text>
                <TextInput
                  value={uid}
                  onChangeText={(t) => setUid(t.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
                  placeholder="ada_lovelace"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.bg }]}
                />
              </>
            )}

            <Text style={[styles.fieldLabel, { color: colors.muted }]}>EMAIL</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.bg }]}
            />

            <Text style={[styles.fieldLabel, { color: colors.muted }]}>PASSWORD</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={colors.muted}
              secureTextEntry
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.bg }]}
            />

            <Pressable
              disabled={busy}
              onPress={handleAuth}
              style={({ pressed }) => [
                styles.submitBtn,
                { backgroundColor: colors.accent, opacity: busy ? 0.5 : pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={[styles.submitText, { color: colors.accentText }]}>
                {busy ? "Please wait..." : authMode === "login" ? "Sign In" : "Create Profile"}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const avatarUri = resolveMediaUrl(user.image);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      {/* Top bar */}
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Text style={[styles.topUid, { color: colors.text }]}>@{user.uid}</Text>
        <View style={styles.topActions}>
          <Pressable
            onPress={toggleTheme}
            style={({ pressed }) => [
              styles.iconBtn,
              { borderColor: colors.border, opacity: pressed ? 0.65 : 1 },
            ]}
          >
            {colors.isDark ? <Sun size={15} color={colors.text} /> : <Moon size={15} color={colors.text} />}
          </Pressable>
          <Pressable
            onPress={() => {
              setSheetMsg(null);
              setSheet("security");
            }}
            style={({ pressed }) => [
              styles.iconBtn,
              { borderColor: colors.border, opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <Settings size={15} color={colors.text} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            tintColor={colors.text}
          />
        }
      >
        {/* Editorial Profile Header */}
        <View style={styles.profileHeader}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.avatarImg} />
          ) : (
            <View style={[styles.avatar, { backgroundColor: colors.accent }]}>
              <Text style={[styles.avatarText, { color: colors.accentText }]}>
                {user.name[0]?.toUpperCase()}
              </Text>
            </View>
          )}

          <View style={styles.profileInfo}>
            <Text style={[styles.name, { color: colors.text }]}>{user.name}</Text>
            <Text style={[styles.email, { color: colors.muted }]}>{user.email}</Text>
          </View>

          <Pressable
            onPress={() => {
              setEditName(user.name);
              setEditImage(user.image || "");
              setEditBio(user.bio || "");
              setEditGithub(meta.socials?.github || "");
              setEditTwitter(meta.socials?.twitter || "");
              setEditLinkedin(meta.socials?.linkedin || "");
              setSheetMsg(null);
              setSheet("edit");
            }}
            style={({ pressed }) => [
              styles.editPill,
              { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Edit3 size={12} color={colors.text} />
            <Text style={[styles.editPillText, { color: colors.text }]}>Edit</Text>
          </Pressable>
        </View>

        {user.bio ? (
          <Text style={[styles.bio, { color: colors.text }]}>{user.bio}</Text>
        ) : null}

        {(meta.socials?.github || meta.socials?.twitter || meta.socials?.linkedin) ? (
          <View style={styles.socialsRow}>
            {meta.socials?.github ? (
              <Text style={[styles.socialChip, { color: colors.muted, backgroundColor: colors.pillBg }]}>
                GitHub: {meta.socials.github}
              </Text>
            ) : null}
            {meta.socials?.twitter ? (
              <Text style={[styles.socialChip, { color: colors.muted, backgroundColor: colors.pillBg }]}>
                X: {meta.socials.twitter}
              </Text>
            ) : null}
            {meta.socials?.linkedin ? (
              <Text style={[styles.socialChip, { color: colors.muted, backgroundColor: colors.pillBg }]}>
                LinkedIn: {meta.socials.linkedin}
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* Stats Strip */}
        <View style={[styles.statsRow, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <View style={styles.statCell}>
            <Text style={[styles.statNum, { color: colors.text }]}>{posts.length}</Text>
            <Text style={[styles.statLabel, { color: colors.muted }]}>Articles</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <Pressable onPress={() => openConnections("followers")} style={styles.statCell}>
            <Text style={[styles.statNum, { color: colors.text }]}>{meta.followerCount}</Text>
            <Text style={[styles.statLabel, { color: colors.muted }]}>Followers</Text>
          </Pressable>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <Pressable onPress={() => openConnections("following")} style={styles.statCell}>
            <Text style={[styles.statNum, { color: colors.text }]}>{meta.followingCount}</Text>
            <Text style={[styles.statLabel, { color: colors.muted }]}>Following</Text>
          </Pressable>
        </View>

        {/* Full-width 3-segment Tab Switcher */}
        <View style={[styles.segmented, { backgroundColor: colors.pillBg, borderColor: colors.border, marginBottom: 14 }]}>
          {(["published", "saved", "drafts"] as const).map((t) => {
            const active = tab === t;
            return (
              <Pressable
                key={t}
                onPress={() => setTab(t)}
                style={[styles.segBtn, active && { backgroundColor: colors.card }]}
              >
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: active ? "700" : "500",
                    textTransform: "capitalize",
                    color: active ? colors.text : colors.muted,
                  }}
                >
                  {t}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Clean Editorial List */}
        {posts.length === 0 ? (
          <View style={[styles.emptyCard, { borderColor: colors.border }]}>
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              No articles in {tab} yet.
            </Text>
          </View>
        ) : (
          <View style={[styles.listCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {posts.map((p, idx) => {
              const dotColor = PILLAR_DOT[p.pillars[0]] || colors.muted;
              const dateLabel =
                tab === "drafts"
                  ? `Edited ${formatPostDate(p.updatedAt || p.createdAt)}`
                  : formatPostDate(p.createdAt);
              return (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    if (tab === "drafts") {
                      router.push({ pathname: "/edit/[id]", params: { id: p.id } });
                    } else {
                      router.push(`/post/${p.id}`);
                    }
                  }}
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
                        {p.pillars.map((pl) => PILLAR_SHORT[pl] || pl).join(" · ") || "Draft"} · {dateLabel} · {p.readTime} min read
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

      {/* Native Sheet Modal for Edit Profile / Security */}
      <Modal
        visible={sheet !== "none"}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSheet("none")}
      >
        <SafeAreaView style={[styles.modalSafe, { backgroundColor: colors.bg }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {sheet === "edit"
                ? "Edit Profile"
                : sheet === "security"
                ? "Security & Sessions"
                : sheet === "followers"
                ? "Followers"
                : "Following"}
            </Text>
            <Pressable onPress={() => setSheet("none")}>
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            {sheetMsg && (
              <View style={[styles.msgBanner, { backgroundColor: colors.pillBg }]}>
                <Text style={{ fontSize: 12.5, color: colors.text }}>{sheetMsg}</Text>
              </View>
            )}

            {sheet === "followers" || sheet === "following" ? (
              connLoading ? (
                <Text style={[styles.emptyText, { color: colors.muted, textAlign: "center", paddingVertical: 24 }]}>
                  Loading...
                </Text>
              ) : connUsers.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.muted, textAlign: "center", paddingVertical: 24 }]}>
                  No {sheet} yet.
                </Text>
              ) : (
                connUsers.map((u) => {
                  const uAvatar = resolveMediaUrl(u.image);
                  return (
                    <View
                      key={u.id}
                      style={[
                        styles.connRow,
                        { borderBottomColor: colors.border },
                      ]}
                    >
                      <Pressable
                        onPress={() => {
                          setSheet("none");
                          router.push({ pathname: "/user/[uid]", params: { uid: u.uid } });
                        }}
                        style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}
                      >
                        {uAvatar ? (
                          <Image source={{ uri: uAvatar }} style={styles.connAvatar} />
                        ) : (
                          <View style={[styles.connAvatarFallback, { backgroundColor: colors.pillBg }]}>
                            <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>
                              {u.name[0]?.toUpperCase()}
                            </Text>
                          </View>
                        )}
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }} numberOfLines={1}>
                            {u.name}
                          </Text>
                          <Text style={{ fontSize: 12, color: colors.muted }} numberOfLines={1}>
                            @{u.uid}
                          </Text>
                        </View>
                      </Pressable>
                      {!u.isSelf && (
                        <Pressable
                          onPress={() => toggleConnFollow(u.id)}
                          style={[
                            styles.connFollowBtn,
                            {
                              backgroundColor: u.isFollowing ? colors.card : colors.accent,
                              borderColor: colors.border,
                              borderWidth: u.isFollowing ? 1 : 0,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: "600",
                              color: u.isFollowing ? colors.text : colors.accentText,
                            }}
                          >
                            {u.isFollowing ? "Following" : "Follow"}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  );
                })
              )
            ) : sheet === "edit" ? (
              <>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>NAME</Text>
                <TextInput
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Full name"
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
                />

                <Text style={[styles.fieldLabel, { color: colors.muted }]}>AVATAR IMAGE URL</Text>
                <View style={styles.avatarInputRow}>
                  <TextInput
                    value={editImage}
                    onChangeText={setEditImage}
                    placeholder="https://... or upload photo"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    style={[styles.input, { flex: 1, borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
                  />
                  <Pressable
                    disabled={uploadingAvatar}
                    onPress={async () => {
                      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
                      if (!perm.granted) {
                        Alert.alert("Permission needed", "Allow photo access to upload an avatar.");
                        return;
                      }
                      const res = await ImagePicker.launchImageLibraryAsync({
                        mediaTypes: ["images"],
                        quality: 0.85,
                      });
                      if (res.canceled || !res.assets[0]) return;
                      setUploadingAvatar(true);
                      try {
                        const url = await uploadImageAsset(
                          res.assets[0].uri,
                          res.assets[0].mimeType || "image/jpeg"
                        );
                        setEditImage(url);
                      } catch (e) {
                        setSheetMsg(e instanceof Error ? e.message : "Avatar upload failed.");
                      } finally {
                        setUploadingAvatar(false);
                      }
                    }}
                    style={[styles.uploadAvatarBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
                  >
                    <ImagePlus size={16} color={colors.text} />
                  </Pressable>
                </View>

                <Text style={[styles.fieldLabel, { color: colors.muted }]}>BIO</Text>
                <TextInput
                  multiline
                  value={editBio}
                  onChangeText={setEditBio}
                  placeholder="Quant, systems, or math bio..."
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card, minHeight: 80 }]}
                />

                <Text style={[styles.fieldLabel, { color: colors.muted }]}>GITHUB</Text>
                <TextInput
                  value={editGithub}
                  onChangeText={setEditGithub}
                  placeholder="GitHub username or URL"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
                />

                <Text style={[styles.fieldLabel, { color: colors.muted }]}>X / TWITTER</Text>
                <TextInput
                  value={editTwitter}
                  onChangeText={setEditTwitter}
                  placeholder="@handle"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
                />

                <Text style={[styles.fieldLabel, { color: colors.muted }]}>LINKEDIN</Text>
                <TextInput
                  value={editLinkedin}
                  onChangeText={setEditLinkedin}
                  placeholder="LinkedIn handle or URL"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
                />

                <Pressable
                  onPress={async () => {
                    const res = await apiFetch<{ error?: string }>("/api/auth/me", {
                      method: "PATCH",
                      body: JSON.stringify({
                        name: editName,
                        image: editImage.trim() || null,
                        bio: editBio.trim() || null,
                        socials: {
                          github: editGithub.trim(),
                          twitter: editTwitter.trim(),
                          linkedin: editLinkedin.trim(),
                        },
                      }),
                    });
                    if (res.ok) {
                      await Promise.all([refreshUser(), loadData()]);
                      setSheet("none");
                    } else {
                      setSheetMsg(res.data.error || "Could not update profile.");
                    }
                  }}
                  style={[styles.submitBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={[styles.submitText, { color: colors.accentText }]}>Save Changes</Text>
                </Pressable>
              </>
            ) : (
              <>
                <View style={styles.secHeadingRow}>
                  <Shield size={15} color={colors.text} />
                  <Text style={[styles.secHeading, { color: colors.text }]}>Change Password</Text>
                </View>
                <TextInput
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  placeholder="Current password"
                  placeholderTextColor={colors.muted}
                  secureTextEntry
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
                />
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="New password (min 6 chars)"
                  placeholderTextColor={colors.muted}
                  secureTextEntry
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
                />
                <Pressable
                  onPress={async () => {
                    setSheetMsg(null);
                    const res = await apiFetch<{ error?: string }>("/api/auth/change-password", {
                      method: "POST",
                      body: JSON.stringify({ currentPassword, newPassword }),
                    });
                    if (res.ok) {
                      setCurrentPassword("");
                      setNewPassword("");
                      setSheetMsg("Password updated. Other sessions revoked.");
                    } else {
                      setSheetMsg(res.data.error || "Failed to update password.");
                    }
                  }}
                  style={[styles.submitBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={[styles.submitText, { color: colors.accentText }]}>Update Password</Text>
                </Pressable>

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                <Pressable
                  onPress={async () => {
                    setSheet("none");
                    await logout();
                  }}
                  style={[styles.outlineBtn, { borderColor: colors.border }]}
                >
                  <LogOut size={15} color={colors.text} />
                  <Text style={{ fontSize: 13, fontWeight: "600", color: colors.text }}>Sign Out</Text>
                </Pressable>

                <Pressable
                  onPress={async () => {
                    setSheet("none");
                    await logoutAll();
                  }}
                  style={[styles.outlineBtn, { borderColor: "rgba(225, 29, 72, 0.35)" }]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "600", color: "#e11d48" }}>
                    Sign Out of All Devices
                  </Text>
                </Pressable>
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topUid: { fontSize: 16, fontWeight: "800", letterSpacing: -0.3 },
  topActions: { flexDirection: "row", gap: 8 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { padding: 18, paddingBottom: 40 },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 12,
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImg: { width: 58, height: 58, borderRadius: 999 },
  avatarText: { fontSize: 22, fontWeight: "800" },
  profileInfo: { flex: 1 },
  name: { fontSize: 19, fontWeight: "800", letterSpacing: -0.3 },
  email: { fontSize: 12.5, marginTop: 2 },
  editPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  editPillText: { fontSize: 12, fontWeight: "600" },
  bio: { fontSize: 13.5, lineHeight: 19, marginBottom: 10 },
  socialsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 14 },
  socialChip: { fontSize: 11.5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, overflow: "hidden" },
  avatarInputRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  uploadAvatarBtn: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  statCell: { flex: 1, alignItems: "center" },
  statNum: { fontSize: 16, fontWeight: "800", fontVariant: ["tabular-nums"] },
  statLabel: { fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, height: 24 },
  segmented: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: "center" },
  listCard: {
    borderWidth: 1,
    borderRadius: 16,
    overflow: "hidden",
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  dot: { width: 8, height: 8, borderRadius: 999 },
  rowTitle: { fontSize: 14.5, fontWeight: "700", lineHeight: 20, marginBottom: 4 },
  rowMetaWrap: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  rowLikeWrap: { flexDirection: "row", alignItems: "center", gap: 3 },
  rowMeta: { fontSize: 11.5 },
  emptyCard: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 16,
    paddingVertical: 32,
    alignItems: "center",
  },
  emptyText: { fontSize: 13 },

  // Auth screen
  authScroll: { flexGrow: 1, justifyContent: "center", padding: 20 },
  authBrand: { alignItems: "center", marginBottom: 22 },
  authLogo: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  authLogoText: { fontSize: 18, fontWeight: "800" },
  authHeading: { fontSize: 22, fontWeight: "800", letterSpacing: -0.4 },
  authTagline: { fontSize: 12.5, marginTop: 4 },
  authCard: { borderWidth: 1, borderRadius: 20, padding: 18, gap: 10 },
  fieldLabel: { fontSize: 10.5, fontWeight: "700", letterSpacing: 0.7, marginTop: 4 },
  errBox: { backgroundColor: "rgba(225, 29, 72, 0.12)", borderRadius: 10, padding: 10 },
  errText: { color: "#e11d48", fontSize: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
  },
  submitBtn: { borderRadius: 999, paddingVertical: 13, alignItems: "center", marginTop: 8 },
  submitText: { fontSize: 13.5, fontWeight: "700" },

  // Modal sheet
  modalSafe: { flex: 1 },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: { fontSize: 16, fontWeight: "700" },
  modalBody: { padding: 18, gap: 10 },
  msgBanner: { borderRadius: 10, padding: 12 },
  secHeadingRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 },
  secHeading: { fontSize: 13.5, fontWeight: "700" },
  divider: { height: 1, marginVertical: 10 },
  outlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 12,
  },
  connRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  connAvatar: { width: 40, height: 40, borderRadius: 999 },
  connAvatarFallback: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  connFollowBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
});
