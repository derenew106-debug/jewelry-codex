"use client";

import React from "react";
import { LayoutGroup, motion } from "motion/react";
import { Building2, CheckCircle2, Info } from "lucide-react";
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

  if (compact) {
    return (
      <LayoutGroup id={`${layoutPrefix}-compact`}>
        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
          <div className="flex items-center gap-1 text-[11px] font-bold" style={{ color: "var(--muted)" }}>
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>目前分店設備：</span>
          </div>
          <div className="inline-flex items-center border p-0.5 gap-0.5" style={{ borderColor: "var(--border-strong)", background: "var(--surface-2)" }}>
            {BRANCH_LIST.map((b) => {
              const active = b.id === branchId;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onChange(b.id)}
                  className="relative px-2 py-1 text-[11px] font-bold cursor-pointer transition-colors"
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
      className="codex-card p-3.5 sm:p-4 space-y-2.5"
      style={{ borderLeftWidth: "4px", borderLeftColor: "var(--text)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Building2 className="w-4 h-4 shrink-0" />
          <span className="font-bold text-sm">選擇目前所在分店（自動隱藏本店沒有的儀器）</span>
        </div>
        <span className="codex-badge !text-[10.5px]">{activeBranch.roleTag}</span>
      </div>

      <LayoutGroup id={`${layoutPrefix}-full`}>
        <div className="grid grid-cols-3 gap-1.5">
          {BRANCH_LIST.map((b) => {
            const active = b.id === branchId;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onChange(b.id)}
                className="relative py-2 px-2 border text-center cursor-pointer transition-colors overflow-hidden"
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
                  <span className="font-bold text-xs sm:text-sm leading-tight">{b.shortName}</span>
                  <span
                    className="text-[10px] leading-tight"
                    style={{ opacity: active ? 0.85 : 0.65 }}
                  >
                    {b.id === "yanji" ? "全儀器總部" : "ID100/CCF/UV"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      {/* 顯示目前分店可用儀器清單 */}
      <div className="space-y-1.5 pt-0.5">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] font-bold inline-flex items-center gap-1 mr-0.5" style={{ color: "var(--success)" }}>
            <CheckCircle2 className="w-3 h-3" /> 本店設備：
          </span>
          {activeBranch.equipmentLabels.map((label) => (
            <span key={label} className="codex-badge codex-badge-success !text-[10.5px] !py-0">
              {label}
            </span>
          ))}
        </div>

        {activeBranch.missingLabels.length > 0 && (
          <div className="text-[11px] flex items-start gap-1 leading-snug" style={{ color: "var(--muted)" }}>
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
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
    </section>
  );
}
