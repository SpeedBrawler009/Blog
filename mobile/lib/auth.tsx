import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch, getStoredToken, setStoredToken } from "./api";

export interface MobileUser {
  id: string;
  uid: string;
  name: string;
  email: string;
  image: string | null;
  bio: string | null;
  socials: string;
  interests: string;
}

interface AuthContextValue {
  user: MobileUser | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  login: (email: string, password: string) => Promise<string | null>;
  register: (payload: {
    name: string;
    uid: string;
    email: string;
    password: string;
    bio?: string;
  }) => Promise<string | null>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  refreshUser: async () => {},
  login: async () => null,
  register: async () => null,
  logout: async () => {},
  logoutAll: async () => {},
});

export function MobileAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<MobileUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const token = await getStoredToken();
      if (!token) {
        setUser(null);
        return;
      }
      const res = await apiFetch<{ user: MobileUser | null }>("/api/auth/me");
      if (res.ok && res.data.user) {
        setUser(res.data.user);
      } else if (res.status === 401 || (res.ok && !res.data.user)) {
        await setStoredToken(null);
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string): Promise<string | null> => {
    const res = await apiFetch<{ user?: MobileUser; token?: string; error?: string }>(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }
    );
    if (!res.ok || !res.data.token || !res.data.user) {
      return res.data.error || "Sign in failed.";
    }
    await setStoredToken(res.data.token);
    setUser(res.data.user);
    return null;
  };

  const register = async (payload: {
    name: string;
    uid: string;
    email: string;
    password: string;
    bio?: string;
  }): Promise<string | null> => {
    const res = await apiFetch<{ user?: MobileUser; token?: string; error?: string }>(
      "/api/auth/register",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok || !res.data.token || !res.data.user) {
      return res.data.error || "Registration failed.";
    }
    await setStoredToken(res.data.token);
    setUser(res.data.user);
    return null;
  };

  const logout = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    await setStoredToken(null);
    setUser(null);
  };

  const logoutAll = async () => {
    await apiFetch("/api/auth/logout-all", { method: "POST" }).catch(() => {});
    await setStoredToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, refreshUser, login, register, logout, logoutAll }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useMobileAuth() {
  return useContext(AuthContext);
}
