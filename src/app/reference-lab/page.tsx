"use client";

import React, { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Database,
  Upload,
  Download,
  Trash2,
  KeyRound,
  CheckCircle2,
  Plus,
} from "lucide-react";
import { codexDb, parseSpectrumTextFile } from "@/lib/db";
import { loadCodexSettings, saveCodexSettings } from "@/lib/settings";
import type { LabReferenceItem, NatureTag } from "@/types/codex";

export default function ReferenceLabPage() {
  // 系統設定
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("gemini-2.5-flash");
  const [operatorName, setOperatorName] = useState("");
  const [savedNotice, setSavedNotice] = useState("");

  // 新增本單位標樣表單
  const [sampleCode, setSampleCode] = useState("");
  const [gemName, setGemName] = useState("");
  const [instrument, setInstrument] = useState<LabReferenceItem["instrument"]>("FTIR 穿透");
  const [nature, setNature] = useState<NatureTag>("natural");
  const [treatmentNote, setTreatmentNote] = useState("");
  const [certRef, setCertRef] = useState("");
  const [notes, setNotes] = useState("");
  const [curvePoints, setCurvePoints] = useState<Array<[number, number]> | undefined>(undefined);
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [formMsg, setFormMsg] = useState("");

  const importJsonRef = useRef<HTMLInputElement>(null);

  const refs = useLiveQuery(
    () => codexDb.references.orderBy("id").reverse().toArray(),
    []
  );

  useEffect(() => {
    const s = loadCodexSettings();
    setApiKey(s.geminiApiKey);
    setModel(s.geminiModel);
    setOperatorName(s.operatorName);
  }, []);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const cur = loadCodexSettings();
    saveCodexSettings({
      ...cur,
      geminiApiKey: apiKey.trim(),
      geminiModel: model,
      operatorName: operatorName.trim(),
    });
    setSavedNotice("設定已儲存於本機瀏覽器。");
    setTimeout(() => setSavedNotice(""), 3000);
  };

  const handleSpectrumFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    const pts = parseSpectrumTextFile(text);
    if (pts.length < 3) {
      setFormMsg("檔案解析失敗：請確認為兩欄數值檔（波數, 強度，如 .csv / .txt / .dpt）。");
      return;
    }
    setCurvePoints(pts);
    setFormMsg(`已成功解析自家儀器曲線：共 ${pts.length} 個波數點（可於 FTIR 圖庫直接疊圖對比）。`);
    e.target.value = "";
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImageDataUrl(String(reader.result || ""));
      setFormMsg("已載入標樣實拍圖。");
    };
    reader.readAsDataURL(f);
    e.target.value = "";
  };

  const handleAddReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sampleCode.trim() || !gemName.trim()) {
      setFormMsg("請填寫標樣編號與寶石品項。");
      return;
    }
    await codexDb.references.add({
      createdAt: new Date().toISOString(),
      sampleCode: sampleCode.trim(),
      gemName: gemName.trim(),
      instrument,
      nature,
      treatmentNote: treatmentNote.trim() || "未備註",
      certRef: certRef.trim(),
      operator: operatorName.trim() || "鑑定師",
      curvePoints,
      imageDataUrl,
      notes: notes.trim(),
    });
    setSampleCode("");
    setGemName("");
    setTreatmentNote("");
    setCertRef("");
    setNotes("");
    setCurvePoints(undefined);
    setImageDataUrl(undefined);
    setFormMsg("已存入本單位標樣庫！若為 FTIR 數值曲線，現已可至「FTIR 圖庫」右上角直接疊圖對照。");
  };

  const exportBackupJson = async () => {
    const all = await codexDb.references.toArray();
    const blob = new Blob([JSON.stringify(all, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `大千鑑定法典_本單位標樣庫_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importBackupJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text()) as LabReferenceItem[];
      if (!Array.isArray(parsed)) throw new Error("格式錯誤");
      for (const row of parsed) {
        const { id: _ignore, ...rest } = row;
        void _ignore;
        await codexDb.references.add(rest);
      }
      setFormMsg(`已匯入 ${parsed.length} 筆標樣紀錄！`);
    } catch {
      setFormMsg("匯入失敗：請選擇本系統匯出的 JSON 標樣檔。");
    }
    e.target.value = "";
  };

  return (
    <div className="space-y-6">
      {/* 區塊一：本單位自家儀器標樣庫（Reference Collection） */}
      <section className="codex-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3" style={{ borderColor: "var(--border)" }}>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="codex-badge codex-badge-success">全分店免 API Key 開箱即用</span>
            </div>
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4" />
              <h1 className="text-lg sm:text-xl font-bold">
                本單位標樣庫（自家儀器實測標準對照檔與顯微案例）
              </h1>
            </div>
            <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
              將貴公司同一台 FTIR / 拉曼 / GLIS 實測過且已確證的標準石（`.csv / .txt / .dpt` 曲線或顯微照片）建檔保存，匯出 JSON 即可同步給所有分店使用。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportBackupJson} className="codex-btn-outline text-xs">
              <Download className="w-3.5 h-3.5" /> 匯出標樣庫 JSON（供分店共用）
            </button>
            <input ref={importJsonRef} type="file" accept=".json" onChange={importBackupJson} className="hidden" />
            <button type="button" onClick={() => importJsonRef.current?.click()} className="codex-btn-outline text-xs">
              <Upload className="w-3.5 h-3.5" /> 匯入總部標樣 JSON
            </button>
          </div>
        </div>

        <form onSubmit={handleAddReference} className="codex-panel p-4 space-y-3">
          <div className="text-sm font-bold flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> 新增自家儀器確證標樣
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={sampleCode}
              onChange={(e) => setSampleCode(e.target.value)}
              placeholder="標樣編號（例：LAB-JAD-B01）*"
              className="codex-input text-sm font-mono"
            />
            <input
              type="text"
              value={gemName}
              onChange={(e) => setGemName(e.target.value)}
              placeholder="寶石品項（例：翡翠 B 貨手鐲）*"
              className="codex-input text-sm"
            />
            <select
              value={instrument}
              onChange={(e) => setInstrument(e.target.value as LabReferenceItem["instrument"])}
              className="codex-select text-sm"
            >
              <option value="FTIR 穿透">FTIR 穿透</option>
              <option value="FTIR 反射">FTIR 反射</option>
              <option value="532nm 拉曼/PL">532nm 拉曼/PL</option>
              <option value="785nm 拉曼">785nm 拉曼</option>
              <option value="UV-Vis-NIR">UV-Vis-NIR</option>
              <option value="EDXRF">EDXRF</option>
              <option value="GLIS">GLIS</option>
              <option value="顯微包裹體">顯微包裹體</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select value={nature} onChange={(e) => setNature(e.target.value as NatureTag)} className="codex-select text-sm">
              <option value="natural">天然（已確證）</option>
              <option value="treated">經過處理（已確證）</option>
              <option value="synthetic">合成（已確證）</option>
              <option value="simulant">仿品（已確證）</option>
            </select>
            <input
              type="text"
              value={treatmentNote}
              onChange={(e) => setTreatmentNote(e.target.value)}
              placeholder="處理／特徵說明（例：環氧灌膠 3055+4060）"
              className="codex-input text-sm"
            />
            <input
              type="text"
              value={certRef}
              onChange={(e) => setCertRef(e.target.value)}
              placeholder="佐證證書號（例：GIA 648xxxx / SSEF）"
              className="codex-input text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="codex-btn-outline text-xs cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>上傳儀器原始檔 (.csv / .txt / .dpt)</span>
              <input type="file" accept=".csv,.txt,.dpt,.asc" onChange={handleSpectrumFile} className="hidden" />
            </label>
            <label className="codex-btn-outline text-xs cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>上傳實測圖譜／包裹體照</span>
              <input type="file" accept="image/*" onChange={handleImageFile} className="hidden" />
            </label>
            <button type="submit" className="codex-btn-primary text-xs ml-auto">
              存入本單位標樣庫
            </button>
          </div>

          {formMsg && <div className="text-xs font-semibold" style={{ color: "var(--info)" }}>{formMsg}</div>}
        </form>

        {/* 已建檔清單 */}
        <div className="space-y-2.5">
          <div className="text-sm font-bold">目前本單位已建檔標樣（{refs?.length || 0} 筆）</div>
          {!refs || refs.length === 0 ? (
            <div className="codex-panel p-6 text-center text-sm" style={{ color: "var(--muted)" }}>
              尚未匯入自家標樣。平時可直接先用內建的 98 張權威論文標準圖庫，之後有測到確證標準石再隨時匯入累積成公司資產！
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {refs.map((r) => (
                <div key={r.id} className="codex-card p-3.5 flex gap-3 items-start justify-between">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-xs">{r.sampleCode}</span>
                      <span className="codex-badge !text-[11px]">{r.instrument}</span>
                      {r.curvePoints && (
                        <span className="codex-badge codex-badge-info !text-[11px]">
                          含曲線 ({r.curvePoints.length} 點)
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-sm">{r.gemName} — {r.treatmentNote}</div>
                    {r.certRef && (
                      <div className="text-xs" style={{ color: "var(--muted)" }}>佐證證書：{r.certRef}</div>
                    )}
                    {r.imageDataUrl && (
                      <img src={r.imageDataUrl} alt={r.sampleCode} className="mt-2 max-h-28 border" />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => r.id && codexDb.references.delete(r.id)}
                    className="codex-btn-outline !p-1.5 shrink-0"
                    title="刪除本筆標樣"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 區塊二：認證來源白名單與預設鑑定師設定（免填 API Key） */}
      <section className="codex-card p-5 space-y-4">
        <div className="flex items-center gap-2 border-b pb-3" style={{ borderColor: "var(--border)" }}>
          <KeyRound className="w-4 h-4" />
          <h2 className="text-base sm:text-lg font-bold">鑑定師署名設定 ＆ 認證來源白名單</h2>
        </div>

        <form onSubmit={handleSaveSettings} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs font-bold mb-1" style={{ color: "var(--muted)" }}>
              預設鑑定師姓名（自動帶入標樣建檔與防漏排查紀錄）
            </label>
            <input
              type="text"
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              placeholder="請輸入鑑定師姓名"
              className="codex-input text-sm"
            />
          </div>
          <div className="md:col-span-5">
            <label className="block text-xs font-bold mb-1" style={{ color: "var(--muted)" }}>
              （選配，可留空）雲端 Gemini API Key — 本系統全功能已免 Key 可用
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="不需填寫即可正常使用所有光譜與包裹體對比"
              className="codex-input text-sm font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <button type="submit" className="codex-btn-primary w-full py-2.5">
              儲存設定
            </button>
          </div>
        </form>

        {savedNotice && (
          <div className="text-sm font-semibold flex items-center gap-1.5" style={{ color: "var(--success)" }}>
            <CheckCircle2 className="w-4 h-4" /> {savedNotice}
          </div>
        )}

        <div className="codex-panel p-3.5 text-xs leading-relaxed" style={{ color: "var(--text-soft)" }}>
          <strong style={{ color: "var(--text)" }}>本法典嚴格認證來源白名單：</strong>
          GIA (*Gems &amp; Gemology*)、SSEF (*Research Library* / *Facette*)、Lotus Gemology (*Hyperion* 包裹體資料庫與專論)、Gübelin Gem Lab、AGL (American Gemological Laboratories)、AIGS、Gem-A (*The Journal of Gemmology*, Hainschwang &amp; Notari 2008)、Izzo et al. (2020) 與 RRUFF Project。
        </div>
      </section>
    </div>
  );
}
