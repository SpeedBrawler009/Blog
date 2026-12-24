"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { PostCard, PostSummary } from "@/components/PostCard";
import { useAuth } from "@/components/AuthProvider";

interface ProfileData {
  id: string;
  uid: string;
  name: string;
  email?: string;
  image: string | null;
  bio: string | null;
  socials: Record<string, string>;
  interests: string[];
  followerCount: number;
  followingCount: number;
  isOwner: boolean;
  isFollowing: boolean;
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

export default function ProfilePage() {
  const { uid } = useParams<{ uid: string }>();
  const router = useRouter();
  const { refreshUser, logout } = useAuth();

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [tab, setTab] = useState<"published" | "saved" | "drafts">("published");
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [connType, setConnType] = useState<"followers" | "following" | null>(null);
  const [connUsers, setConnUsers] = useState<ConnectionUser[]>([]);
  const [connLoading, setConnLoading] = useState(false);

  const [editName, setEditName] = useState("");
  const [editImage, setEditImage] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editGithub, setEditGithub] = useState("");
  const [editTwitter, setEditTwitter] = useState("");
  const [editLinkedin, setEditLinkedin] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [securityMsg, setSecurityMsg] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/users/${uid}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setProfile(data.profile);
        setEditName(data.profile.name || "");
        setEditImage(data.profile.image || "");
        setEditBio(data.profile.bio || "");
        setEditGithub(data.profile.socials?.github || "");
        setEditTwitter(data.profile.socials?.twitter || "");
        setEditLinkedin(data.profile.socials?.linkedin || "");
      }
    } finally {
      setLoading(false);
    }
  }, [uid]);

  const loadTabPosts = useCallback(async () => {
    let url = `/api/posts?authorUid=${encodeURIComponent(uid)}`;
    if (tab === "saved") url = "/api/posts?saved=true";
    if (tab === "drafts") url = "/api/posts?drafts=true";

    const res = await fetch(url, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setPosts(data.posts || []);
    }
  }, [uid, tab]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    loadTabPosts();
  }, [loadTabPosts]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editName,
        image: editImage || null,
        bio: editBio || null,
        socials: {
          github: editGithub,
          twitter: editTwitter,
          linkedin: editLinkedin,
        },
      }),
    });
    if (res.ok) {
      setEditing(false);
      await Promise.all([loadProfile(), refreshUser()]);
    }
  };

  const toggleFollow = async () => {
    if (!profile) return;
    const res = await fetch("/api/follow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId: profile.id }),
    });
    if (res.status === 401) {
      router.push("/auth");
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setProfile((prev) =>
        prev ? { ...prev, isFollowing: data.following, followerCount: data.followerCount } : prev
      );
    }
  };

  const openConnections = async (type: "followers" | "following") => {
    setConnType(type);
    setConnLoading(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(uid)}/connections?type=${type}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setConnUsers(data.users || []);
      }
    } finally {
      setConnLoading(false);
    }
  };

  const toggleConnFollow = async (targetUserId: string) => {
    const res = await fetch("/api/follow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId }),
    });
    if (res.status === 401) {
      router.push("/auth");
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setConnUsers((prev) =>
        prev.map((u) => (u.id === targetUserId ? { ...u, isFollowing: data.following } : u))
      );
      loadProfile();
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-3xl text-xs text-zinc-500">Loading profile...</div>;
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-zinc-200 p-8 text-center dark:border-zinc-800">
        <p className="mb-2 text-sm font-medium">User not found.</p>
        <Link href="/" className="text-xs underline">
          Back to feed
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <section className="mb-8 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex items-start gap-4">
            {profile.image ? (
              <img
                src={profile.image}
                alt={profile.name}
                className="h-16 w-16 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-zinc-200 text-xl font-semibold dark:bg-zinc-800">
                {profile.name[0]?.toUpperCase()}
              </div>
            )}

            <div>
              <h1 className="text-xl font-bold tracking-tight">{profile.name}</h1>
              <p className="font-mono text-xs text-zinc-500">@{profile.uid}</p>
              {profile.email && (
                <p className="mt-0.5 text-xs text-zinc-500">{profile.email}</p>
              )}
              {profile.bio && (
                <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">{profile.bio}</p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                <button
                  type="button"
                  onClick={() => openConnections("followers")}
                  className="hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  <strong className="text-zinc-900 dark:text-zinc-100">{profile.followerCount}</strong> followers
                </button>
                <button
                  type="button"
                  onClick={() => openConnections("following")}
                  className="hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  <strong className="text-zinc-900 dark:text-zinc-100">{profile.followingCount}</strong> following
                </button>
                {profile.socials?.github && (
                  <span>GitHub: {profile.socials.github}</span>
                )}
                {profile.socials?.twitter && (
                  <span>X: {profile.socials.twitter}</span>
                )}
                {profile.socials?.linkedin && (
                  <span>LinkedIn: {profile.socials.linkedin}</span>
                )}
              </div>
            </div>
          </div>

          {profile.isOwner ? (
            <button
              onClick={() => setEditing((v) => !v)}
              className="rounded-full border border-zinc-200 px-4 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              {editing ? "Cancel" : "Edit profile"}
            </button>
          ) : (
            <button
              onClick={toggleFollow}
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                profile.isFollowing
                  ? "border border-zinc-200 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
                  : "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              }`}
            >
              {profile.isFollowing ? "Following" : "Follow"}
            </button>
          )}
        </div>

        {editing && profile.isOwner && (
          <div className="mt-6 space-y-6 border-t border-zinc-200 pt-5 dark:border-zinc-800">
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Name"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                />
                <input
                  type="url"
                  value={editImage}
                  onChange={(e) => setEditImage(e.target.value)}
                  placeholder="Avatar image URL"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
              <input
                type="text"
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                placeholder="Bio"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={editGithub}
                  onChange={(e) => setEditGithub(e.target.value)}
                  placeholder="GitHub"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                />
                <input
                  type="text"
                  value={editTwitter}
                  onChange={(e) => setEditTwitter(e.target.value)}
                  placeholder="X / Twitter"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                />
                <input
                  type="text"
                  value={editLinkedin}
                  onChange={(e) => setEditLinkedin(e.target.value)}
                  placeholder="LinkedIn"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
              <button
                type="submit"
                className="rounded-full bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
              >
                Save changes
              </button>
            </form>

            <div className="space-y-3 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
              <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Security &amp; Sessions
              </div>
              {securityMsg && (
                <p className="text-xs text-zinc-600 dark:text-zinc-400">{securityMsg}</p>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    setSecurityMsg(null);
                    const res = await fetch("/api/auth/change-password", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ currentPassword, newPassword }),
                    });
                    const data = await res.json();
                    if (res.ok) {
                      setCurrentPassword("");
                      setNewPassword("");
                      setSecurityMsg("Password updated. Other sessions have been signed out.");
                    } else {
                      setSecurityMsg(data.error || "Failed to update password.");
                    }
                  }}
                  className="rounded-full border border-zinc-200 px-4 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                >
                  Change password
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch("/api/auth/logout-all", { method: "POST" });
                    if (res.ok) {
                      await logout();
                      router.push("/auth");
                    }
                  }}
                  className="rounded-full border border-rose-500/30 px-4 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                >
                  Sign out everywhere
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="mb-5 flex gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <button
          onClick={() => setTab("published")}
          className={`rounded-full px-3.5 py-1 text-xs font-medium ${
            tab === "published"
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "text-zinc-500"
          }`}
        >
          Published
        </button>
        {profile.isOwner && (
          <>
            <button
              onClick={() => setTab("saved")}
              className={`rounded-full px-3.5 py-1 text-xs font-medium ${
                tab === "saved"
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-500"
              }`}
            >
              Saved
            </button>
            <button
              onClick={() => setTab("drafts")}
              className={`rounded-full px-3.5 py-1 text-xs font-medium ${
                tab === "drafts"
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-500"
              }`}
            >
              Drafts
            </button>
          </>
        )}
      </div>

      <div className="space-y-4">
        {posts.length === 0 ? (
          <p className="text-xs text-zinc-500">No articles in this section yet.</p>
        ) : (
          posts.map((p) => <PostCard key={p.id} post={p} />)
        )}
      </div>

      {connType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setConnType(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <h2 className="text-sm font-semibold capitalize">{connType}</h2>
              <button
                type="button"
                onClick={() => setConnType(null)}
                className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Close
              </button>
            </div>
            {connLoading ? (
              <p className="py-6 text-center text-xs text-zinc-500">Loading...</p>
            ) : connUsers.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-500">No {connType} yet.</p>
            ) : (
              <div className="max-h-80 space-y-3 overflow-y-auto">
                {connUsers.map((u) => (
                  <div key={u.id} className="flex items-center justify-between gap-3">
                    <Link
                      href={`/profile/${u.uid}`}
                      onClick={() => setConnType(null)}
                      className="flex min-w-0 flex-1 items-center gap-2.5"
                    >
                      {u.image ? (
                        <img src={u.image} alt={u.name} className="h-9 w-9 rounded-full object-cover" />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold dark:bg-zinc-800">
                          {u.name[0]?.toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {u.name}
                        </div>
                        <div className="truncate font-mono text-[11px] text-zinc-500">@{u.uid}</div>
                      </div>
                    </Link>
                    {!u.isSelf && (
                      <button
                        type="button"
                        onClick={() => toggleConnFollow(u.id)}
                        className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition ${
                          u.isFollowing
                            ? "border border-zinc-200 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
                            : "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                        }`}
                      >
                        {u.isFollowing ? "Following" : "Follow"}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
