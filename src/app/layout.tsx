import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CodexShell } from "@/components/CodexShell";
import { withBasePath } from "@/lib/asset-path";

export const metadata: Metadata = {
  title: "大千AI百寶袋・珠寶鑑定法典（FTIR / PL / 拉曼 / EDXRF / GLIS / UV-Vis / 包裹體）",
  description:
    "大千AI百寶袋珠寶鑑定模組：三店設備自動切換、FTIR/PL/拉曼/EDXRF/GLIS/UV-Vis 權威圖譜、手機拍譜破關與六大實驗室包裹體比對",
  manifest: withBasePath("/manifest.webmanifest"),
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "珠寶鑑定法典",
  },
  icons: {
    icon: [
      { url: withBasePath("/icon-192.png"), sizes: "192x192", type: "image/png" },
      { url: withBasePath("/icon-512.png"), sizes: "512x512", type: "image/png" },
      { url: withBasePath("/icon.svg"), type: "image/svg+xml" },
    ],
    apple: [{ url: withBasePath("/apple-touch-icon.png"), sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF9F7" },
    { media: "(prefers-color-scheme: dark)", color: "#0E0E0E" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant" data-theme="light">
      <body className="antialiased">
        <CodexShell>{children}</CodexShell>
      </body>
    </html>
  );
}
