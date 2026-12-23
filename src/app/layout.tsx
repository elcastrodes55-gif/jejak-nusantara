import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Fredoka, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "KakiGatal — Petualangan Tebak Lokasi 360° Indonesia",
  description:
    "Jelajahi jalanan 360° Google Street View Indonesia, kustomisasi Avatar 3D, panjat Leaderboard, Mabar Party, dan Duel 1v1 — dari Manado, Sulawesi Utara sampai seluruh Nusantara!",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#FAF6EE",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${fredoka.variable} ${jetbrainsMono.variable}`}
    >
      <body className="antialiased selection:bg-[#FFB800]/40 selection:text-[#0E2A3B]">
        {children}
      </body>
    </html>
  );
}
