import type { Metadata, Viewport } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "一関くまマップ",
  description: "一関市のクマ出没情報を地域別に確認できる地図",
  applicationName: "一関くまマップ",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "くまマップ", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#173b32",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
