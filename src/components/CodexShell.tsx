"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MotionConfig, motion } from "motion/react";
import { PILL_SPRING } from "@/lib/motion-presets";
import {
  Compass,
  BookOpen,
  Activity,
  Camera,
  ShieldCheck,
  Microscope,
  Database,
  Sun,
  Moon,
} from "lucide-react";
import { loadCodexSettings, saveCodexSettings } from "@/lib/settings";

const DESKTOP_NAV_ITEMS = [
  { href: "/", label: "破關鑑定", icon: Compass },
  { href: "/ftir", label: "FTIR 圖庫 (98)", icon: Activity },
  { href: "/analyze", label: "拍譜＆顯微", icon: Camera },
  { href: "/inclusions", label: "包裹體圖鑑", icon: Microscope },
  { href: "/checklist", label: "全表 SOP", icon: ShieldCheck },
  { href: "/codex", label: "儀器專論", icon: BookOpen },
  { href: "/reference-lab", label: "本單位標樣庫", icon: Database },
];

/** 手機底部導覽精簡為 5 大主鍵，每鍵 ≥75px 好按不誤觸 */
const MOBILE_NAV_ITEMS = [
  { href: "/", label: "破關鑑定", icon: Compass },
  { href: "/ftir", label: "FTIR圖庫", icon: Activity },
  { href: "/analyze", label: "拍譜顯微", icon: Camera },
  { href: "/inclusions", label: "顯微圖鑑", icon: Microscope },
  { href: "/codex", label: "儀器專論", icon: BookOpen },
];

export function CodexShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [embedMode, setEmbedMode] = useState(false);

  useEffect(() => {
    const s = loadCodexSettings();
    const qs = new URLSearchParams(window.location.search);
    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();
    const isEmbed = qs.get("embed") === "1" || inIframe;
    setEmbedMode(isEmbed);

    const paramTheme = qs.get("theme");
    const effectiveTheme: "light" | "dark" =
      paramTheme === "dark" || paramTheme === "light" ? paramTheme : s.theme;

    setTheme(effectiveTheme);
    document.documentElement.setAttribute("data-theme", effectiveTheme);

    const onParentMessage = (ev: MessageEvent) => {
      if (ev.data && ev.data.type === "APP_THEME_SYNC") {
        const next: "light" | "dark" = ev.data.theme === "dark" ? "dark" : "light";
        setTheme(next);
        document.documentElement.setAttribute("data-theme", next);
      }
    };
    window.addEventListener("message", onParentMessage);

    const onSettingsChanged = () => {
      const updated = loadCodexSettings();
      setTheme(updated.theme);
      document.documentElement.setAttribute("data-theme", updated.theme);
    };
    window.addEventListener("codex:settings-updated", onSettingsChanged);

    return () => {
      window.removeEventListener("message", onParentMessage);
      window.removeEventListener("codex:settings-updated", onSettingsChanged);
    };
  }, []);

  // 內嵌於「大千AI百寶袋」iframe 時，偵測往下滑／往上滑，通知外層主站自動收合頂部橫幅釋放螢幕空間
  useEffect(() => {
    if (!embedMode) return;
    let lastY = window.scrollY || 0;
    let lastSent: boolean | null = null;
    let rafId = 0;

    const sendState = (collapsed: boolean) => {
      if (lastSent === collapsed) return;
      lastSent = collapsed;
      try {
        window.parent.postMessage({ type: "EMBED_SCROLL_STATE", collapsed }, "*");
      } catch {
        // 忽略跨域限制
      }
    };

    // 切換分頁回到頂端時展開頂欄
    sendState(false);

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const y = window.scrollY || 0;
        const delta = y - lastY;
        if (y > 32 && delta > 4) {
          sendState(true);
        } else if (y <= 16 || delta < -20) {
          sendState(false);
        }
        lastY = y;
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [embedMode, pathname]);

  const toggleTheme = () => {
    const s = loadCodexSettings();
    const next = s.theme === "dark" ? "light" : "dark";
    saveCodexSettings({ ...s, theme: next });
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-dvh w-full max-w-full overflow-x-clip flex flex-col">
      <header
        className={`${embedMode ? "hidden lg:block" : "block"} sticky top-0 z-40 w-full max-w-full overflow-x-clip border-b backdrop-blur-sm`}
        style={{
          background: "var(--header-bg)",
          borderColor: "var(--border)",
        }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-12 sm:h-14 flex items-center justify-between gap-2 sm:gap-3">
          {!embedMode && (
            <Link href="/" className="flex items-center gap-2 shrink-0 min-w-0">
              <span className="font-bold text-sm sm:text-[15px] tracking-wide truncate">
                大千AI百寶袋
              </span>
              <span style={{ color: "var(--border-strong)" }}>·</span>
              <span
                className="text-xs font-semibold truncate"
                style={{ color: "var(--muted)" }}
              >
                珠寶鑑定法典
              </span>
            </Link>
          )}

          <nav className="hidden lg:flex items-center gap-1 h-14">
            {DESKTOP_NAV_ITEMS.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="relative flex items-center gap-1.5 px-3 h-full text-sm font-semibold transition-colors whitespace-nowrap"
                  style={{
                    color: active ? "var(--text)" : "var(--muted)",
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      transition={PILL_SPRING}
                      className="absolute bottom-0 inset-x-1 h-[2px]"
                      style={{ background: "var(--text)" }}
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 ml-auto lg:ml-0">
            <span className="hidden xl:inline-flex codex-badge text-[11px]">
              FTIR 6000–1000 · Raman 532/785
            </span>
            {!embedMode && (
              <button
                type="button"
                onClick={toggleTheme}
                className="codex-btn-outline !px-2.5 !py-1.5 text-xs"
                title="切換暖白／深墨主題"
              >
                {theme === "dark" ? (
                  <>
                    <Sun className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">暖白</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">深墨</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full min-w-0 mx-auto px-2.5 sm:px-5 pt-3.5 sm:pt-5 pb-20 lg:pb-12 overflow-x-clip">
        {children}
      </main>

      {/* 手機／平板底部固定導覽列（緊湊俐落小圖示、滿寬零晃動） */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 w-full max-w-[100vw] overflow-hidden border-t safe-pb"
        style={{
          background: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        <div className="grid grid-cols-5 h-11">
          {MOBILE_NAV_ITEMS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="relative flex flex-col items-center justify-center gap-0.5 text-[9.5px] leading-none font-semibold transition-colors min-w-0"
                style={{
                  color: active ? "var(--text)" : "var(--muted)",
                }}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={PILL_SPRING}
                    className="absolute top-0 inset-x-3 h-[2px]"
                    style={{ background: "var(--text)" }}
                  />
                )}
                <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} />
                <span className="truncate max-w-full px-0.5">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
    </MotionConfig>
  );
}
