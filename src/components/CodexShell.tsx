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
  ArrowLeft,
} from "lucide-react";
import { loadCodexSettings, saveCodexSettings } from "@/lib/settings";

const DESKTOP_NAV_ITEMS = [
  { href: "/", label: "破關鑑定", icon: Compass },
  { href: "/ftir", label: "FTIR 圖庫 (98+190)", icon: Activity },
  { href: "/analyze", label: "拍譜＆顯微", icon: Camera },
  { href: "/inclusions", label: "包裹體圖鑑", icon: Microscope },
  { href: "/checklist", label: "全表 SOP", icon: ShieldCheck },
  { href: "/codex", label: "儀器專論", icon: BookOpen },
  { href: "/reference-lab", label: "本單位標樣庫", icon: Database },
];

/** 手機／桌面 App 底部導覽：5 大主鍵等寬滿版、24px 大圖示 + 12px 粗體字 + 68px 高好觸控零晃動 */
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
  const [portalReturnUrl, setPortalReturnUrl] = useState<string | null>(null);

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

    // 若由「大千AI百寶袋」手機全螢幕跳轉而來，保留一鍵返回百寶袋入口（在 PWA 桌面程式中維持無網址列原生體驗）
    if (!isEmbed) {
      const fromApp = qs.get("from") === "app";
      if (fromApp) {
        try {
          sessionStorage.setItem("codex_from_portal", "1");
        } catch {
          // 忽略隱私模式限制
        }
      }
      let remembered = false;
      try {
        remembered = sessionStorage.getItem("codex_from_portal") === "1";
      } catch {
        remembered = false;
      }
      const underIntegratedSite = window.location.pathname.includes("/luxury-price-tracker/codex");
      if (fromApp || remembered || underIntegratedSite) {
        setPortalReturnUrl("/luxury-price-tracker/app/");
      }
    }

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
        className={`${embedMode ? "hidden lg:block" : "block"} sticky top-0 z-40 w-full max-w-full overflow-x-clip border-b backdrop-blur-sm safe-pt`}
        style={{
          background: "var(--header-bg)",
          borderColor: "var(--border)",
        }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2 sm:gap-3">
          {!embedMode && (
            <div className="flex items-center gap-2 min-w-0">
              {portalReturnUrl && (
                <a
                  href={portalReturnUrl}
                  className="codex-btn-outline !min-h-[40px] !px-2.5 !py-1.5 text-xs sm:text-sm shrink-0"
                  title="返回大千AI百寶袋主畫面"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>百寶袋</span>
                </a>
              )}
              <Link href="/" className="flex items-center gap-1.5 shrink-0 min-w-0">
                <span className="font-bold text-[15px] sm:text-base tracking-wide truncate">
                  珠寶鑑定法典
                </span>
                <span className="hidden sm:inline" style={{ color: "var(--border-strong)" }}>·</span>
                <span
                  className="hidden sm:inline text-xs font-semibold truncate"
                  style={{ color: "var(--muted)" }}
                >
                  大千AI百寶袋
                </span>
              </Link>
            </div>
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
                  <Icon className="w-4 h-4" />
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
                className="codex-btn-outline !min-h-[40px] !min-w-[40px] !px-2.5 !py-1.5 text-xs sm:text-sm"
                title="切換暖白／深墨主題"
                aria-label="切換暖白或深墨主題"
              >
                {theme === "dark" ? (
                  <>
                    <Sun className="w-5 h-5" />
                    <span className="hidden sm:inline">暖白</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-5 h-5" />
                    <span className="hidden sm:inline">深墨</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full min-w-0 mx-auto px-3 sm:px-5 pt-3.5 sm:pt-5 pb-28 lg:pb-12 overflow-x-clip">
        {children}
      </main>

      {/* 手機／桌面 App 底部固定主導覽列（68px 大觸控區 ＋ 24px 大圖示 ＋ 12px 粗體字，滿寬零晃動） */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 w-full max-w-[100vw] overflow-hidden border-t safe-pb"
        style={{
          background: "var(--surface)",
          borderColor: "var(--border-strong)",
        }}
        aria-label="主導覽列"
      >
        <div className="grid grid-cols-5 h-[68px] px-1">
          {MOBILE_NAV_ITEMS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="relative flex flex-col items-center justify-center gap-1 min-w-0 px-0.5 py-1.5 transition-transform active:scale-95"
                style={{
                  color: active ? "var(--text)" : "var(--muted)",
                }}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={PILL_SPRING}
                    className="absolute top-0 inset-x-2 h-[3px]"
                    style={{ background: "var(--text)" }}
                  />
                )}
                <span
                  className="flex items-center justify-center w-11 h-8 rounded-lg transition-colors"
                  style={{
                    background: active ? "var(--surface-2)" : "transparent",
                  }}
                >
                  <Icon
                    className="w-6 h-6 shrink-0"
                    strokeWidth={active ? 2.25 : 1.85}
                  />
                </span>
                <span
                  className={`text-[11.5px] leading-none truncate max-w-full ${
                    active ? "font-extrabold" : "font-semibold"
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
    </MotionConfig>
  );
}
