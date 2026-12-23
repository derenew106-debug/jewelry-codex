import React, { Suspense } from "react";
import { GemQuestWizard } from "@/components/GemQuestWizard";

export default function CodexHomePage() {
  return (
    <Suspense fallback={<div className="codex-card p-6 text-sm">載入珠寶破關鑑定模式中...</div>}>
      <GemQuestWizard />
    </Suspense>
  );
}
