import type { Metadata, Viewport } from "next";
import ServiceWorkerRegistration from "@/components/service-worker-registration";
import "leaflet/dist/leaflet.css";
import "./globals.css";

const basePath = process.env.GITHUB_PAGES === "true" ? "/ichinoseki-kumap" : "";

export const metadata: Metadata = {
  title: "一関くまマップ",
  description: "一関市のクマ出没情報を地域別に確認できる地図",
  applicationName: "一関くまマップ",
  manifest: `${basePath}/manifest.webmanifest`,
  icons: { icon: `${basePath}/icon.svg`, apple: `${basePath}/icon.svg` },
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
      <body>
        <ServiceWorkerRegistration />
        {children}
      </body>
    </html>
  );
}
