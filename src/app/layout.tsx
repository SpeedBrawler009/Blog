import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Axiom — Tech, Finance & Math",
  description: "Minimalist writing and ideas across Technology, Finance, and Mathematics.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <ThemeProvider>
          <AuthProvider>
            <Suspense fallback={<div className="h-14 border-b border-zinc-200 dark:border-zinc-800" />}>
              <Navbar />
            </Suspense>
            <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
              <Suspense fallback={<div className="text-xs text-zinc-500">Loading...</div>}>
                {children}
              </Suspense>
            </main>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
