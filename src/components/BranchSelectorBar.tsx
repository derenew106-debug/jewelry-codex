"use client";

import React, { useState } from "react";
import { LayoutGroup, motion } from "motion/react";
import { Building2, CheckCircle2, ChevronDown, ChevronUp, Info } from "lucide-react";
import { BRANCH_LIST, BRANCH_PROFILES } from "@/lib/branch-profiles";
import { PILL_SPRING } from "@/lib/motion-presets";
import type { BranchId } from "@/types/codex";

interface BranchSelectorBarProps {
  branchId: BranchId;
  onChange: (next: BranchId) => void;
  /** 精簡單行模式（用於破關進行中頂部快速切換） */
  compact?: boolean;
  /** 獨特的 layoutId 前綴，避免同頁多個元件衝突 */
  layoutPrefix?: string;
}

export function BranchSelectorBar({
  branchId,
  onChange,
  compact = false,
  layoutPrefix = "branch-seg",
}: BranchSelectorBarProps) {
  const activeBranch = BRANCH_PROFILES[branchId] || BRANCH_PROFILES.yanji;
  const [showDetails, setShowDetails] = useState(false);

  if (compact) {
    return (
      <LayoutGroup id={`${layoutPrefix}-compact`}>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t" style={{ borderColor: "var(--border)" }}>
          <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--muted)" }}>
            <Building2 className="w-4 h-4 shrink-0" />
            <span>分店設備：</span>
          </div>
          <div className="inline-flex items-center border p-0.5 gap-0.5" style={{ borderColor: "var(--border-strong)", background: "var(--surface-2)" }}>
            {BRANCH_LIST.map((b) => {
              const active = b.id === branchId;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onChange(b.id)}
                  className="relative min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                  style={{ color: active ? "var(--primary-text)" : "var(--text-soft)" }}
                >
                  {active && (
                    <motion.span
                      layoutId={`${layoutPrefix}-active-bg`}
                      transition={PILL_SPRING}
                      className="absolute inset-0 z-0"
                      style={{ background: "var(--primary-bg)" }}
                    />
                  )}
                  <span className="relative z-10">{b.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>
      </LayoutGroup>
    );
  }

  return (
    <section
      className="codex-card p-3.5 sm:p-4 space-y-3"
      style={{ borderLeftWidth: "4px", borderLeftColor: "var(--text)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 shrink-0" />
          <span className="font-bold text-[15px]">選擇所在分店</span>
        </div>
        <span className="codex-badge !text-xs">{activeBranch.roleTag}</span>
      </div>

      <LayoutGroup id={`${layoutPrefix}-full`}>
        <div className="grid grid-cols-3 gap-2">
          {BRANCH_LIST.map((b) => {
            const active = b.id === branchId;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onChange(b.id)}
                className="relative min-h-[56px] py-2.5 px-2 border text-center cursor-pointer transition-colors overflow-hidden active:scale-[0.98]"
                style={{
                  borderColor: active ? "var(--primary-bg)" : "var(--border-strong)",
                  background: active ? "transparent" : "var(--surface)",
                  color: active ? "var(--primary-text)" : "var(--text)",
                }}
              >
                {active && (
                  <motion.span
                    layoutId={`${layoutPrefix}-active-card`}
                    transition={PILL_SPRING}
                    className="absolute inset-0 z-0"
                    style={{ background: "var(--primary-bg)" }}
                  />
                )}
                <div className="relative z-10 flex flex-col items-center gap-0.5">
                  <span className="font-extrabold text-[15px] leading-tight">{b.shortName}</span>
                  <span
                    className="text-[11px] leading-tight"
                    style={{ opacity: active ? 0.9 : 0.7 }}
                  >
                    {b.id === "yanji" ? "全儀器總部" : "ID100/CCF/UV"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      {/* 手機預設收合設備明細節省首屏空間，點一下即可展開檢視 */}
      <div className="pt-0.5">
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="w-full min-h-[38px] px-2.5 py-1.5 border flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer"
          style={{ background: "var(--surface-2)", borderColor: "var(--border)", color: "var(--text-soft)" }}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
            <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: "var(--success)" }} />
            <span className="truncate">
              {activeBranch.shortName}配備 {activeBranch.equipmentLabels.length} 項儀器
              {activeBranch.missingLabels.length > 0
                ? `（已隱藏 ${activeBranch.missingLabels.length} 項無配置）`
                : "（完整全機型）"}
            </span>
          </span>
          <span className="inline-flex items-center gap-0.5 shrink-0 font-bold" style={{ color: "var(--text)" }}>
            <span>{showDetails ? "收合" : "查看設備"}</span>
            {showDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {showDetails && (
          <div className="space-y-2 pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold inline-flex items-center gap-1 mr-0.5" style={{ color: "var(--success)" }}>
                <CheckCircle2 className="w-3.5 h-3.5" /> 本店設備：
              </span>
              {activeBranch.equipmentLabels.map((label) => (
                <span key={label} className="codex-badge codex-badge-success !text-xs !py-0.5">
                  {label}
                </span>
              ))}
            </div>

            {activeBranch.missingLabels.length > 0 && (
              <div className="text-xs flex items-start gap-1.5 leading-relaxed" style={{ color: "var(--muted)" }}>
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  已自動隱藏本店無配置的{" "}
                  <strong style={{ color: "var(--text-soft)" }}>
                    {activeBranch.missingLabels.join("、")}
                  </strong>
                  ，改以現有 ID100／CCF／UV 燈／FTIR／EDXRF 替代引導，達設備極限時會提醒送延吉店複檢。
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
