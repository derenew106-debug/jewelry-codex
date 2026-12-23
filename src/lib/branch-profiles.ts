import type {
  AntiOversightSop,
  BranchId,
  EquipmentCode,
  SopInstrumentName,
  SopStep,
} from "@/types/codex";

export interface BranchProfile {
  id: BranchId;
  name: string;
  shortName: string;
  roleTag: string;
  equipment: EquipmentCode[];
  equipmentLabels: string[];
  missingLabels: string[];
  summary: string;
}

export const EQUIPMENT_DISPLAY_NAMES: Record<EquipmentCode, string> = {
  FTIR: "FTIR（穿透/反射）",
  GLIS: "GLIS",
  PL: "PL 光致發光",
  UV_VIS_NIR: "UV-VIS-NIR",
  EDXRF: "EDXRF",
  RAMAN_532: "綠光拉曼 532",
  RAMAN_785: "紅光拉曼 785",
  ID100: "ID100",
  CCF: "CCF 濾色鏡",
  UV_LAMP: "UV 燈",
  MICROSCOPE: "顯微鏡",
};

export const BRANCH_PROFILES: Record<BranchId, BranchProfile> = {
  yanji: {
    id: "yanji",
    name: "延吉店（全儀器總部）",
    shortName: "延吉店",
    roleTag: "全套 8 機旗艦",
    equipment: [
      "FTIR",
      "GLIS",
      "PL",
      "UV_VIS_NIR",
      "EDXRF",
      "RAMAN_532",
      "RAMAN_785",
      "MICROSCOPE",
    ],
    equipmentLabels: [
      "FTIR",
      "GLIS",
      "PL",
      "UV-VIS-NIR",
      "EDXRF",
      "紅+綠光拉曼",
      "顯微鏡",
    ],
    missingLabels: [],
    summary: "具備完整精密光譜與成像設備，可直接完成全 SOP 最終複檢與放行。",
  },
  jilin: {
    id: "jilin",
    name: "吉林店",
    shortName: "吉林店",
    roleTag: "6 機門市配置",
    equipment: ["FTIR", "EDXRF", "ID100", "CCF", "UV_LAMP", "MICROSCOPE"],
    equipmentLabels: ["FTIR", "EDXRF", "ID100", "CCF", "UV 燈", "顯微鏡"],
    missingLabels: ["GLIS", "PL", "UV-VIS-NIR", "紅/綠光拉曼"],
    summary:
      "自動隱藏本店沒有的 GLIS／PL／UV-Vis／拉曼關卡，改以 ID100、CCF 濾色鏡、UV 燈搭配 FTIR＋EDXRF＋顯微鏡完成初篩與替代排查，遇高危極限自動提醒送延吉店複檢。",
  },
  taichung: {
    id: "taichung",
    name: "台中店",
    shortName: "台中店",
    roleTag: "6 機門市配置",
    equipment: ["FTIR", "EDXRF", "ID100", "CCF", "UV_LAMP", "MICROSCOPE"],
    equipmentLabels: ["FTIR", "EDXRF", "ID100", "CCF", "UV 燈", "顯微鏡"],
    missingLabels: ["GLIS", "PL", "UV-VIS-NIR", "紅/綠光拉曼"],
    summary:
      "自動隱藏本店沒有的 GLIS／PL／UV-Vis／拉曼關卡，改以 ID100、CCF 濾色鏡、UV 燈搭配 FTIR＋EDXRF＋顯微鏡完成初篩與替代排查，遇高危極限自動提醒送延吉店複檢。",
  },
};

export const BRANCH_LIST: BranchProfile[] = [
  BRANCH_PROFILES.yanji,
  BRANCH_PROFILES.jilin,
  BRANCH_PROFILES.taichung,
];

/** 判斷某個 SOP 關卡儀器需要哪些設備碼 */
export function requiredEquipmentForInstrument(instrument: SopInstrumentName): EquipmentCode {
  switch (instrument) {
    case "FTIR 穿透":
    case "FTIR 反射":
      return "FTIR";
    case "GLIS 螢光/磷光":
      return "GLIS";
    case "PL 光致發光":
      return "PL";
    case "532nm 綠光拉曼/PL":
      return "RAMAN_532";
    case "785nm 紅光拉曼":
      return "RAMAN_785";
    case "UV-Vis-NIR":
      return "UV_VIS_NIR";
    case "EDXRF":
      return "EDXRF";
    case "ID100 鑽石初篩":
      return "ID100";
    case "CCF 濾色鏡":
      return "CCF";
    case "UV 燈 (365/254nm)":
      return "UV_LAMP";
    case "顯微鏡/光學":
    default:
      return "MICROSCOPE";
  }
}

export function branchHasInstrument(branchId: BranchId, instrument: SopInstrumentName): boolean {
  const profile = BRANCH_PROFILES[branchId] || BRANCH_PROFILES.yanji;
  return profile.equipment.includes(requiredEquipmentForInstrument(instrument));
}

export interface BranchSubstitutePlan {
  /** 本店沒有而被隱藏的儀器名稱列表 */
  hiddenInstruments: string[];
  /** 告訴本店鑑定師「本店可以用哪些現有儀器怎麼代替」 */
  canUseGuidance: string[];
  /** 哪些情境超出本店儀器極限，需調件送延吉店 */
  transferToYanjiTriggers: string[];
  /** 針對吉林／台中店自動補上的專屬實務關卡（ID100 / UV燈 / CCF / 獨立EDXRF） */
  branchExtraSteps: SopStep[];
}

/** 針對吉林店／台中店（無 GLIS / PL / UV-Vis / 拉曼，但有 FTIR / EDXRF / ID100 / CCF / UV燈 / 顯微鏡）提供各寶石專屬替代關卡與建議 */
function getBranchSubstitutePlan(sopId: string, branchId: BranchId): BranchSubstitutePlan {
  if (branchId === "yanji") {
    return {
      hiddenInstruments: [],
      canUseGuidance: [],
      transferToYanjiTriggers: [],
      branchExtraSteps: [],
    };
  }

  switch (sopId) {
    case "sop-diamond-colorless":
      return {
        hiddenInstruments: ["GLIS", "PL 光致發光", "532/785nm 拉曼", "UV-Vis-NIR"],
        canUseGuidance: [
          "用【GIA ID100】2 秒快篩天然鑽石（Pass）vs 合成／Type IIa 轉介（Refer）。",
          "用【FTIR 穿透/漫反射】確認 Type IaAB（1282+1175+1368）vs 高危 Type IIa 或 3123 cm⁻¹ CVD 鐵證。",
          "用【UV 燈 (365/254nm)】檢查長波藍白螢光、異常橘紅 CVD 螢光與關燈後持續磷光（HPHT 合成警訊）。",
          "用【EDXRF】排查顯微見紫藍/橘黃閃光之裂隙是否含 Pb/Bi 高鉛玻璃充填；用【顯微鏡】查腰圍雷射碼與雷射孔。",
        ],
        transferToYanjiTriggers: [
          "凡 ID100 顯示「Refer」或 FTIR 測出「Type IIa / Type Ib」→ 必須轉送【延吉店】補測 GLIS ＋ 532nm PL（737 SiV⁻ / 637 vs 575 / 883/884 Ni），本店切勿直接放行！",
        ],
        branchExtraSteps: [
          {
            id: "br-dc-id100",
            order: 2,
            instrument: "ID100 鑽石初篩",
            title: "GIA ID100 鑽石快速篩檢（Pass 天然 vs Refer 須送延吉店複檢）",
            howToCheck:
              "將探針垂直貼緊鑽石桌面或冠部（避開金屬鑲爪）執行 2 秒掃描，連測兩點確認結果一致。",
            passCriteria:
              "顯示 **PASS（天然鑽石）**，代表具天然 Type Ia N3 螢光光譜特徵（仍須結合 FTIR 與顯微排除裂隙充填）。",
            redFlagCriteria:
              "顯示 **REFER（轉介複檢）** → 可能為 CVD/HPHT 合成鑽、HPHT 改色 Type IIa、或莫桑石/CZ 仿品！務必送延吉店補測 GLIS＋PL！",
            authoritySource: "GIA iD100 官方篩檢標準",
            branchSubstituteNote: "吉林／台中店替代 GLIS 的第一道鑽石快篩",
          },
          {
            id: "br-dc-uv",
            order: 3,
            instrument: "UV 燈 (365/254nm)",
            title: "長短波 UV 燈觀察螢光反應與關燈後持續磷光（防 HPHT / CVD）",
            howToCheck:
              "於暗箱先照長波 365nm、再照短波 254nm，關燈瞬間緊盯有無藍綠／橘黃持續磷光（>1 秒）。",
            passCriteria:
              "呈惰性或天然藍色螢光（長波強於短波）且關燈瞬間即滅、無持續磷光。",
            redFlagCriteria:
              "短波 254nm 強於長波且出現**持續藍綠／黃綠磷光**（HPHT 合成強烈警訊）或**明顯橘紅／粉紅螢光**（CVD 合成／退火警訊）！",
            authoritySource: "GIA / SSEF 紫外螢光標準",
            branchSubstituteNote: "吉林／台中店替代 GLIS 觀察磷光與異常螢光",
          },
        ],
      };

    case "sop-diamond-fancy":
      return {
        hiddenInstruments: ["GLIS", "PL 光致發光", "UV-Vis-NIR"],
        canUseGuidance: [
          "用【FTIR 穿透】掃 6000–1000 cm⁻¹ 直接攔截 H1b（4935）、H1c（5165）、H1a（1450）人工輻照退火與 3123 CVD。",
          "用【ID100】快速初篩粉／藍／黃鑽是否跳出 Refer（多數 Type IIb 藍鑽、合成彩鑽與高危改色鑽均會亮 Refer）。",
          "用【UV 燈 (365/254nm)】檢查藍鑽長磷光（防 HPHT 合成藍鑽）與粉／橙鑽強橘紅螢光（防 CVD／退火改色）。",
          "用【顯微鏡】檢查底尖傘狀色圈（迴旋加速器輻照）與亭部覆膜剝落。",
        ],
        transferToYanjiTriggers: [
          "所有高單價濃彩鑽（尤以粉鑽、藍鑽、綠鑽或 ID100 亮 Refer）最終定名「天然原色」前，強烈建議送【延吉店】補測 GLIS ＋ PL（503/575/637/737/741）＋ UV-Vis（550寬帶 vs 594nm）！",
        ],
        branchExtraSteps: [
          {
            id: "br-df-id100",
            order: 2,
            instrument: "ID100 鑽石初篩",
            title: "GIA ID100 彩鑽篩檢（檢核是否跳 Refer 高危群）",
            howToCheck: "對準彩鑽桌面量測；註：天然藍鑽（IIb）與多數粉鑽也會亮 Refer，凡 Refer 均須進階確認。",
            passCriteria: "黃／棕鑽顯示 PASS（天然 Type Ia）且 FTIR 無 H1b/H1c/1450。",
            redFlagCriteria: "顯示 **REFER** → 不可於門市單獨定名天然原色，必須調件送延吉店補測 GLIS＋PL＋UV-Vis！",
            authoritySource: "GIA iD100",
            branchSubstituteNote: "吉林／台中店彩鑽初篩",
          },
          {
            id: "br-df-uv",
            order: 3,
            instrument: "UV 燈 (365/254nm)",
            title: "UV 燈排查合成彩鑽持續磷光與異常強橘紅 NV 螢光",
            howToCheck: "暗箱切換 365nm / 254nm 觀察螢光色與關燈後是否持續發光。",
            passCriteria: "無異常長磷光、粉鑽無爆表橘紅 NV 螢光。",
            redFlagCriteria: "藍／黃鑽見明顯持續磷光（HPHT 合成）或粉／橙鑽見強烈橘紅螢光（CVD／輻照退火改色）！",
            authoritySource: "GIA G&G",
            branchSubstituteNote: "吉林／台中店替代 GLIS 觀察磷光",
          },
        ],
      };

    case "sop-ruby":
      return {
        hiddenInstruments: ["785nm 紅光拉曼", "PL 光致發光", "UV-Vis-NIR"],
        canUseGuidance: [
          "用【FTIR 穿透】查無燒高嶺石／水鋁石 vs 有燒 3309+3232 vs 鉛玻璃 3500/2600/2250；無拉曼時可用【FTIR 反射 400–1600】確認剛玉定種。",
          "用【EDXRF】精準抓 Pb/Bi（鉛玻璃／含鉛助熔劑）、低 Ga <10ppm（火焰合成）與 Fe/V 比例（替代 UV-Vis 區分緬甸低鐵 vs 莫三比克中高鐵！）。",
          "用【UV 燈 (365/254nm)＋CCF 濾色鏡】輔助判斷含鐵淬滅強弱、裂隙注膠亮網與攔截石榴石／紅碧璽仿品。",
          "用【顯微鏡】細查金紅石絲完整度、雪球爆裂暈圈、藍橘閃光氣泡與弧形生長紋。",
        ],
        transferToYanjiTriggers: [
          "若需對開口裂隙單點確認微弱樹脂（785nm 1608）、或確認微細內含物礦物拉曼指紋與低溫燒疑慮，可送【延吉店】補測 785nm 拉曼 ＋ UV-Vis-NIR。",
        ],
        branchExtraSteps: [
          {
            id: "br-rb-uv",
            order: 3,
            instrument: "UV 燈 (365/254nm)",
            title: "UV 燈 (365/254nm) 核對紅寶螢光強弱、火焰合成短波超亮與裂隙發光",
            howToCheck: "暗箱先照 365nm（看 Cr 紅螢光強弱及有無裂隙藍白發光），再切 254nm（火焰合成常呈極強耀眼紅螢光，且有時帶白堊雜色）。",
            passCriteria: "長波紅螢光強弱與 EDXRF 鐵含量一致（緬甸強紅、莫三比克弱至中紅），裂隙無異常藍白螢光網。",
            redFlagCriteria: "裂隙出現亮藍白發光（樹脂／鉛玻璃充填佐證）；極淨無包體且 254nm 短波呈現刺眼超強紅光（高度警戒火焰法合成紅寶！）。",
            authoritySource: "GIA / Lotus / AIGS",
            branchSubstituteNote: "吉林／台中店替代 UV-Vis 與 GLIS 輔檢含鐵與充填",
          },
          {
            id: "br-rb-ccf",
            order: 4,
            instrument: "CCF 濾色鏡",
            title: "CCF 查爾斯濾色鏡快速排除石榴石／紅玻璃仿品",
            howToCheck: "強白熾燈（非 LED）照射寶石，眼睛貼近 CCF 濾色鏡觀察顏色反應。",
            passCriteria: "含鉻剛玉（天然紅寶）在強光下呈明顯亮紅／鮮紅螢光反應（高鐵泰國紅寶可能偏暗紅）。",
            redFlagCriteria: "完全呈暗褐／黑無紅反應（須以 FTIR 反射與 EDXRF 排除紅石榴石、紅碧璽或紅玻璃仿品！）。",
            authoritySource: "Gem-A / GIA",
            branchSubstituteNote: "吉林／台中店光學定種輔篩（切記合成紅寶也會變紅，不可單靠 CCF 判天然！）",
          },
        ],
      };

    case "sop-sapphire":
      return {
        hiddenInstruments: ["GLIS", "UV-Vis-NIR"],
        canUseGuidance: [
          "用【FTIR 穿透】查 3161 無燒峰 vs 3309 加熱峰 vs 2627/3220 HPHT 高壓燒。",
          "用【UV 燈短波 254nm】替代 GLIS 檢查「白堊狀藍白／青白螢光」（藍寶高溫熱處理最實用現場鐵證！），並用長波 365nm 做帕帕拉夏顏色穩定度測試。",
          "用【EDXRF】Fe 與 Ga 含量比例替代 UV-Vis 880nm 區分變質型（低 Fe/Ga）vs 玄武岩型（高 Fe/Ga），同時防低 Ga 火焰合成。",
          "用【CCF 濾色鏡】1 秒攔截鈷藍合成尖晶石／鈷藍玻璃（CCF 下變鮮紅！），再用【顯微鏡】浸液查 Be 鈹擴散色圈。",
        ],
        transferToYanjiTriggers: [
          "若短波 UV 燈下白堊螢光極微弱難以判斷，或高單價藍寶需以 880nm 確認變質 vs 玄武岩產地，請送【延吉店】補測 GLIS ＋ UV-Vis-NIR。",
        ],
        branchExtraSteps: [
          {
            id: "br-sp-uv",
            order: 2,
            instrument: "UV 燈 (365/254nm)",
            title: "短波 254nm UV 燈替代 GLIS 排查「白堊狀藍白螢光」（高溫燒鐵證）",
            howToCheck: "全暗箱下以短波 254nm 近距離照藍寶石（戴護目鏡），細看是否泛出粉筆灰感的雲霧狀藍白／綠白螢光；帕帕拉夏另照長波 365nm 5 分鐘測變色穩定度。",
            passCriteria: "短波 254nm 呈惰性（無白堊藍白霧光），且帕帕拉夏照光前後色調穩定。",
            redFlagCriteria: "短波 254nm 泛出明顯**白堊狀藍白／青白螢光** → 藍寶石高溫熱處理強烈證據（Ti-空位中心）！",
            authoritySource: "GIA / SSEF / Lotus",
            branchSubstituteNote: "吉林／台中店替代 GLIS 檢核藍寶高溫燒",
          },
          {
            id: "br-sp-ccf",
            order: 3,
            instrument: "CCF 濾色鏡",
            title: "CCF 查爾斯濾色鏡秒踢「鈷藍合成尖晶石／鈷藍玻璃」仿品",
            howToCheck: "以強白熾燈（手電筒熱光源）穿透樣本，透過 CCF 濾色鏡觀察是否變成鮮紅色。",
            passCriteria: "天然含鐵藍寶石在 CCF 下維持暗綠／暗藍／灰暗不變鮮紅（註：少數極低鐵斯里蘭卡變色藍寶或微含鉻者可微泛暗紅，須對照 EDXRF）。",
            redFlagCriteria: "CCF 下呈現**耀眼鮮紅色** → 高度警戒為鈷致色**合成尖晶石**或**鈷藍玻璃**（立即以 EDXRF 查是否含 Co 鈷！）",
            authoritySource: "Gem-A / GIA",
            branchSubstituteNote: "吉林／台中店快速攔截藍寶常見仿品",
          },
        ],
      };

    case "sop-emerald":
      return {
        hiddenInstruments: ["785nm 紅光拉曼", "GLIS", "UV-Vis-NIR"],
        canUseGuidance: [
          "用【FTIR 穿透】精準判讀天然通道水（5270/3694）vs 助熔劑合成、以及無油 vs 雪松油（2960/2927）vs 環氧樹脂（3055/1735/1608）。",
          "用【UV 燈 (365nm)】替代 GLIS 觀察裂隙是否發出亮藍白／黃白螢光網（判斷注膠分布與淨度優化分級），並查整顆異常強紅螢光（防助熔劑合成）。",
          "用【EDXRF】Fe / Cr / V / Cs 元素替代 UV-Vis 810nm 輔助區分哥倫比亞（低 Fe/Cs）vs 尚比亞（高 Fe/Cs）並攔截 Mo/Pt/Cu 合成金屬。",
          "用【CCF 濾色鏡】輔助觀察 Cr 致色反應，搭配【顯微鏡】找哥倫比亞鋸齒三相包體或合成人字紋。",
        ],
        transferToYanjiTriggers: [
          "若 FTIR 穿透僅見微弱油訊號但顯微懷疑局部開口裂隙偷混環氧樹脂，或須高階產地判定，建議送【延吉店】補測 785nm 單點裂隙拉曼 ＋ GLIS ＋ UV-Vis 810nm！",
        ],
        branchExtraSteps: [
          {
            id: "br-em-uv",
            order: 2,
            instrument: "UV 燈 (365/254nm)",
            title: "長波 365nm UV 燈替代 GLIS 檢查裂隙注膠發光網絡與合成強紅螢光",
            howToCheck: "暗箱以 365nm 仔細掃視所有達表裂隙有無亮藍白／黃白色螢光線條，並觀察寶石整體是否呈現異常耀眼的紅色螢光。",
            passCriteria: "裂隙呈惰性或僅極微弱發光（支持無油／微油），整體呈惰性或弱紅螢光。",
            redFlagCriteria: "裂隙出現**密集亮藍白／黃白螢光網**（樹脂／Opticon 充填佐證）；整顆極淨且呈**異常強豔紅螢光**（警戒助熔劑合成祖母綠！）。",
            authoritySource: "AGL / GRS / GIA",
            branchSubstituteNote: "吉林／台中店替代 GLIS 檢視裂隙充填分布",
          },
          {
            id: "br-em-edxrf",
            order: 3,
            instrument: "EDXRF",
            title: "EDXRF 元素分析（替代 UV-Vis 810nm 判產地 ＋ 排除 Mo/Pt/Cu 合成金屬）",
            howToCheck: "量測 Cr、V、Fe、Cs、Rb 與合成常見金屬 Mo、Pt、Cu、Ni。",
            passCriteria: "哥倫比亞型呈極低 Fe、高 Cr/V；尚比亞型呈中高 Fe 與明顯 Cs；完全無 Mo/Pt/Ni 合成助熔劑殘留。",
            redFlagCriteria: "檢出 **Mo / Pt / Ni / 異常高 Cu 或 Cl** → 高度指向水熱法或助熔劑法合成祖母綠！",
            authoritySource: "SSEF / Gübelin / GIA",
            branchSubstituteNote: "本店已有 EDXRF，拆出獨立關卡取代原 UV-Vis+EDXRF 步驟",
          },
          {
            id: "br-em-ccf",
            order: 4,
            instrument: "CCF 濾色鏡",
            title: "CCF 查爾斯濾色鏡輔助觀察 Cr 致色（哥倫比亞 vs 高鐵尚比亞／仿品）",
            howToCheck: "強白熾燈貼近樣本，透過 CCF 觀察是否呈現粉紅／紅色。",
            passCriteria: "哥倫比亞低鐵含鉻祖母綠常呈粉紅至紅；尚比亞高鐵祖母綠多維持綠色屬正常（務必結合 EDXRF 與顯微，切記合成祖母綠也會強烈變紅！）。",
            redFlagCriteria: "宣稱頂級無鐵哥倫比亞卻毫無反應且 EDXRF 缺 Cr/V、或見高 Pb/Ca → 排除綠色玻璃、碧璽或假祖母綠！",
            authoritySource: "Gem-A / GIA",
            branchSubstituteNote: "輔助參考工具（須配合 FTIR 通道水排除合成！）",
          },
        ],
      };

    case "sop-jadeite":
      return {
        hiddenInstruments: ["532/785nm 拉曼", "UV-Vis-NIR", "GLIS"],
        canUseGuidance: [
          "無拉曼時改用【FTIR 反射指紋區（1100–400 cm⁻¹）】確認硬玉本體，攔截石英岩（1160/1085）、水沫子鈉長石與軟玉！",
          "用【FTIR 穿透（6000–1000）】同時查中紅外 3055/1730 與近紅外 4060/4620 精準抓 B 貨注膠。",
          "用【CCF 濾色鏡】替代 UV-Vis 初步抓 C 貨染色（部分鉻鹽／有機染綠在 CCF 下會變紅！），搭配【顯微鏡】查裂隙絲網狀染料與表面酸蝕蜘蛛網紋。",
          "用【UV 燈 (365nm)】替代 GLIS 檢查 B 貨全面藍白／粉白網狀螢光。",
        ],
        transferToYanjiTriggers: [
          "若懷疑微弱 C 貨染色（特別是新型有機染料 CCF 不變紅者）或需拉曼精準區分硬玉 vs 綠輝石，建議送【延吉店】補測 UV-Vis（630–670 vs 437/691）＋ 532/785 拉曼！",
        ],
        branchExtraSteps: [
          {
            id: "br-jd-uv",
            order: 2,
            instrument: "UV 燈 (365/254nm)",
            title: "長波 365nm UV 燈替代 GLIS 排查 B 貨注膠螢光網絡",
            howToCheck: "暗箱以 365nm 掃視翡翠正面、背面與邊緣微裂隙，觀察是否呈整體異常藍白／綠白／粉白發光。",
            passCriteria: "天然無處理 A 貨呈惰性（或僅極微弱局部天然白點），無沿晶粒裂隙擴散之網狀亮螢光。",
            redFlagCriteria: "呈現**鮮明藍白／粉白網狀螢光**（尤沿微裂集中）→ 強烈佐證 **B 貨或 B+C 貨**酸洗注膠！",
            authoritySource: "GIA G&G / AIGS",
            branchSubstituteNote: "吉林／台中店替代 GLIS 查 B 貨注膠螢光",
          },
          {
            id: "br-jd-ccf",
            order: 3,
            instrument: "CCF 濾色鏡",
            title: "CCF 查爾斯濾色鏡排查 C 貨鉻鹽／人工染料染色（搭配顯微網紋）",
            howToCheck: "強白熾燈穿透翡翠綠色區域，透過 CCF 濾色鏡檢視是否呈現明顯粉紅／紅色。",
            passCriteria: "多數天然綠色 A 貨翡翠於 CCF 下維持綠色不變紅（註：極少數超高鉻帝王綠可能微泛暗紅，須核對顯微原生色根）。",
            redFlagCriteria: "CCF 下呈現**明顯亮紅／粉紅色**，且顯微透射見色素沿裂隙呈絲網狀堆積 → 高度警戒 **C 貨人工染色**！",
            authoritySource: "GIA / Gem-A",
            branchSubstituteNote: "吉林／台中店替代 UV-Vis 初篩 C 貨（註：部分新型染料 CCF 不變紅，務必搭配顯微透射！）",
          },
        ],
      };

    case "sop-spinel":
      return {
        hiddenInstruments: ["532nm 綠光拉曼", "PL 光致發光"],
        canUseGuidance: [
          "用【FTIR 穿透】查 3050–2850 / 1735 / 1608 排除裂隙注油注膠；用【FTIR 反射】確認尖晶石晶體。",
          "用【EDXRF】驗證天然 Zn / Ga / Fe / Cr / Co 配比，排除缺 Zn/Ga 火焰法合成與含 Pb/Mo 助熔劑合成。",
          "用【UV 燈 (365/254nm)＋CCF 濾色鏡】輔助抓火焰合成高鈷藍尖晶（CCF 鮮紅＋短波白堊綠白光）。",
          "用【顯微鏡／偏光鏡】查八面體串珠負晶與火焰合成「蛇紋狀異常消光」。",
        ],
        transferToYanjiTriggers: [
          "【極限必注意】吉林／台中店無 532nm 拉曼與 PL，無法量測 **405 cm⁻¹ FWHM** 與 **685.5 nm Cr PL 展寬**！若高單價尖晶石須確認「無燒（Unheated）」，務必調件送【延吉店】複檢！",
        ],
        branchExtraSteps: [
          {
            id: "br-sn-uv-ccf",
            order: 3,
            instrument: "CCF 濾色鏡",
            title: "CCF 濾色鏡 ＋ UV 燈快速攔截鈷藍火焰合成尖晶石",
            howToCheck: "藍尖晶用 CCF 照強白熾燈看是否變鮮紅，再用短波 254nm UV 燈看有無白堊綠白光；紅尖晶查 365nm 強紅螢光。",
            passCriteria: "天然鈷藍尖晶 CCF 反應較溫和且 EDXRF 同時具 Zn+Fe+Co，短波 254nm 無合成白堊綠白螢光。",
            redFlagCriteria: "藍尖晶 CCF 呈現刺眼鮮紅＋短波 254nm 呈現白堊綠白螢光且 EDXRF 缺 Zn/Ga → 確診**火焰法合成藍尖晶石**！",
            authoritySource: "Gem-A / Lotus / GIA",
            branchSubstituteNote: "吉林／台中店合成藍尖晶快篩；無燒仍須送延吉店測 532nm 拉曼/PL",
          },
        ],
      };

    case "sop-paraiba":
      return {
        hiddenInstruments: ["UV-Vis-NIR", "532nm 綠光拉曼"],
        canUseGuidance: [
          "本店具備帕拉伊巴最關鍵兩大王牌：【FTIR 反射】驗證 1340/1280 BO₃（一秒攔截磷灰石 1095/1040）＋【EDXRF】驗證是否含 Cu（銅）與 Mn（錳）！",
          "同時用【FTIR 穿透】查 3055/2925/1735 排除裂隙注膠，並用【UV 燈 (365nm)＋顯微鏡】查開口裂隙有無注膠發光與典型管狀包體。",
        ],
        transferToYanjiTriggers: [
          "若高單價帕拉伊巴需確認 700/900 nm Cu²⁺ UV-Vis 雙帶與 520nm Mn³⁺ 加熱去紫調證據，可送【延吉店】補測 UV-Vis-NIR。",
        ],
        branchExtraSteps: [
          {
            id: "br-pb-uv",
            order: 3,
            instrument: "UV 燈 (365/254nm)",
            title: "UV 燈檢查開口裂隙注膠螢光 ＋ 顯微核對電氣石特徵",
            howToCheck: "暗箱以 365nm 掃視帕拉伊巴裂隙有無異常藍白發光（碧璽常有達表裂隙注膠優化）。",
            passCriteria: "裂隙無異常藍白螢光網，EDXRF 已確證 Cu+Mn 且 FTIR 確認 BO₃。",
            redFlagCriteria: "裂隙出現亮藍白發光且 FTIR 見 3052/1735 → 確認**裂隙注膠處理**碧璽！",
            authoritySource: "GIA / SSEF",
            branchSubstituteNote: "吉林／台中店裂隙充填輔助檢查",
          },
        ],
      };

    case "sop-alexandrite":
      return {
        hiddenInstruments: ["532nm 綠光拉曼", "PL 光致發光"],
        canUseGuidance: [
          "本店擁有最決定性的天然鑑別設備：【FTIR 穿透】檢核天然結構氫三峰（4150/2403/2163 cm⁻¹）與【FTIR 反射】區隔金綠寶石 vs 變色剛玉！",
          "用【EDXRF】交叉確認天然 Ga/Sn/Fe，攔截助熔劑合成殘留 Mo/Pt/Pb。",
          "用【顯微鏡】查弧形生長紋（提拉法合成）與白金三角片（助熔劑合成），並用【UV 燈＋CCF 濾色鏡】輔助確認含鉻變色反應。",
        ],
        transferToYanjiTriggers: [
          "若厚件無法穿透測得 4150/2403/2163 三峰或定種仍有疑慮，可送【延吉店】補測 532nm 拉曼（935 cm⁻¹）＋ PL（680.4 nm）。",
        ],
        branchExtraSteps: [
          {
            id: "br-ax-ccf",
            order: 3,
            instrument: "CCF 濾色鏡",
            title: "CCF 濾色鏡 ＋ UV 燈確認 Cr 紅反應與日光/白熾燈變色幅度",
            howToCheck: "在強白熾燈下透過 CCF 觀察應呈明顯鮮紅，再以長波 365nm 檢視紅螢光，並實測日光燈（綠）→白熾燈（紫紅）變色真實性。",
            passCriteria: "具真實鮮明綠↔紅紫變色、CCF 呈紅、FTIR 測出天然氫三峰且 EDXRF 無 Mo/Pt。",
            redFlagCriteria: "無變色或變色極弱且 FTIR 反射不符金綠寶石 → 須防變色合成剛玉／變色石榴石冒充！",
            authoritySource: "GIA / Gem-A",
            branchSubstituteNote: "吉林／台中店光學輔查",
          },
        ],
      };

    case "sop-pearl":
    default:
      return {
        hiddenInstruments: ["UV-Vis-NIR", "532nm 綠光拉曼"],
        canUseGuidance: [
          "用【FTIR 反射】排除樹脂覆膜（1730+2925）、塑膠仿珠、柯巴脂與假象牙。",
          "用【EDXRF】精準分離海水珠（高 Sr 無 Mn）vs 淡水珠（高 Mn）並秒抓 Ag 硝酸銀染黑！",
          "用【UV 燈 (365nm)】替代 UV-Vis 檢視大溪地天然黑珠「特徵暗紅／棕紅螢光」（染色黑珠多惰性或泛異常灰綠！）、漂白增白異常藍白光與琥珀天然螢光。",
          "用【顯微鏡】細查鑽孔內染料環、珠層厚度與象牙史氏紋夾角。",
        ],
        transferToYanjiTriggers: [
          "若高單價大溪地黑珠或金南洋珠對天然色 vs 染色仍有疑慮，或紅珊瑚需驗 1520/1130 類胡蘿蔔素峰，請送【延吉店】補測 UV-Vis 漫反射（700nm 谷）＋ 532nm 拉曼！",
        ],
        branchExtraSteps: [
          {
            id: "br-pl-uv",
            order: 3,
            instrument: "UV 燈 (365/254nm)",
            title: "長波 365nm UV 燈替代 UV-Vis 排查大溪地黑珠天然紅螢光 vs 染色／漂白",
            howToCheck: "暗箱以長波 365nm 照射珍珠表面（尤以大溪地黑珠、金南洋珠與白珠），觀察整體螢光色是否自然均勻。",
            passCriteria: "天然大溪地黑珠常見特徵**暗紅／棕紅色螢光**（紫質色素所致）；天然未增白金／白珠螢光柔和自然。",
            redFlagCriteria: "大溪地黑珠呈**完全死黑惰性或異常灰綠光**（須高度警戒染色／輻照！）；白珠出現刺眼亮藍白光（螢光增白劑漂白）或珊瑚無紅螢光伴異常染料色！",
            authoritySource: "GIA G&G / SSEF",
            branchSubstituteNote: "吉林／台中店替代 UV-Vis 漫反射初篩大溪地黑珠與有機寶石",
          },
        ],
      };
  }
}

export interface BranchAwareSopResult {
  sop: AntiOversightSop;
  branch: BranchProfile;
  plan: BranchSubstitutePlan;
  removedStepCount: number;
}

/**
 * 依據使用者所選分店（延吉店 / 吉林店 / 台中店）動態生成專屬破關 SOP：
 * 1. 自動隱藏該店沒有的檢測儀器關卡
 * 2. 若為吉林／台中店，自動帶入本店擁有的 ID100 / UV燈 / CCF / EDXRF 替代關卡
 * 3. 重新編排 1..N 關卡順序並附帶「本店可用儀器替代指引」與「轉送延吉店時機」
 */
export function buildBranchAwareSop(
  baseSop: AntiOversightSop,
  branchId: BranchId
): BranchAwareSopResult {
  const branch = BRANCH_PROFILES[branchId] || BRANCH_PROFILES.yanji;
  const plan = getBranchSubstitutePlan(baseSop.id, branchId);

  const keptSteps = baseSop.steps.filter((st) => branchHasInstrument(branchId, st.instrument));
  const removedStepCount = baseSop.steps.length - keptSteps.length;

  if (branchId === "yanji" || plan.branchExtraSteps.length === 0) {
    const reordered = keptSteps.map((st, idx) => ({ ...st, order: idx + 1 }));
    return {
      sop: { ...baseSop, steps: reordered },
      branch,
      plan,
      removedStepCount,
    };
  }

  // 將本店專屬替代關卡（ID100 / UV燈 / CCF 等）安插於顯微鏡關卡之前，FTIR 關卡之後
  const microSteps = keptSteps.filter((st) => st.instrument === "顯微鏡/光學");
  const nonMicroSteps = keptSteps.filter((st) => st.instrument !== "顯微鏡/光學");
  const ftirSteps = nonMicroSteps.filter((st) => st.instrument.includes("FTIR"));
  const otherInstrumentSteps = nonMicroSteps.filter((st) => !st.instrument.includes("FTIR"));

  // 避免重複出現 EDXRF（例如祖母綠在原本 SOP 沒有獨立 EDXRF，但紅寶／藍寶原本就有）
  const existingInstruments = new Set(nonMicroSteps.map((s) => s.instrument));
  const filteredExtras = plan.branchExtraSteps.filter(
    (ex) => !(ex.instrument === "EDXRF" && existingInstruments.has("EDXRF"))
  );

  const merged: SopStep[] = [
    ...ftirSteps,
    ...filteredExtras,
    ...otherInstrumentSteps,
    ...microSteps,
  ].map((st, idx) => ({ ...st, order: idx + 1 }));

  return {
    sop: { ...baseSop, steps: merged },
    branch,
    plan,
    removedStepCount,
  };
}
