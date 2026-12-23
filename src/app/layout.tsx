import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CodexShell } from "@/components/CodexShell";

export const metadata: Metadata = {
  title: "大千AI百寶袋・珠寶鑑定法典（FTIR / PL / 拉曼 / EDXRF / GLIS / UV-Vis / 包裹體）",
  description:
    "大千AI百寶袋珠寶鑑定模組：三店設備自動切換、FTIR/PL/拉曼/EDXRF/GLIS/UV-Vis 權威圖譜、手機拍譜破關與六大實驗室包裹體比對",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FAF9F7",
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
