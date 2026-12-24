import { Platform } from "react-native";

// Defaults to your local network Next.js server so physical phones on the same Wi-Fi work out of the box.
// In production builds, set EXPO_PUBLIC_API_URL to your https:// domain.
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === "web" ? "http://localhost:3000" : "http://192.168.29.246:3000");

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith("/uploads/")) return `${API_BASE_URL}${trimmed}`;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
