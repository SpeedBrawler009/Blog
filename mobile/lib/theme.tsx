import React, { createContext, useContext, useState } from "react";
import { useColorScheme } from "react-native";

export interface ThemeColors {
  bg: string;
  card: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  pillBg: string;
  danger: string;
  isDark: boolean;
}

const LIGHT: ThemeColors = {
  bg: "#fafafa",
  card: "#ffffff",
  border: "#e4e4e7",
  text: "#111111",
  muted: "#71717a",
  accent: "#18181b",
  accentText: "#ffffff",
  pillBg: "#f4f4f5",
  danger: "#e11d48",
  isDark: false,
};

const DARK: ThemeColors = {
  bg: "#09090b",
  card: "#111114",
  border: "#27272a",
  text: "#f4f4f5",
  muted: "#a1a1aa",
  accent: "#f4f4f5",
  accentText: "#09090b",
  pillBg: "#18181b",
  danger: "#fb7185",
  isDark: true,
};

interface ThemeContextValue {
  colors: ThemeColors;
  mode: "light" | "dark";
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  colors: DARK,
  mode: "dark",
  toggleTheme: () => {},
});

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [override, setOverride] = useState<"light" | "dark" | null>(null);
  const mode = override ?? (system === "light" ? "light" : "dark");
  const colors = mode === "dark" ? DARK : LIGHT;

  const toggleTheme = () => {
    setOverride((prev) => ((prev ?? mode) === "dark" ? "light" : "dark"));
  };

  return (
    <ThemeContext.Provider value={{ colors, mode, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
