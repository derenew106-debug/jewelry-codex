"use client";

import React from "react";

interface InclusionVisualCardProps {
  inclusionId: string;
  title: string;
  compact?: boolean;
}

/**
 * 權威顯微包裹體光學視覺圖卡（暗場／明場／光纖側光／浸液標準特徵圖）
 * 讓所有分店鑑定師免 API Key 即可直接「看圖與顯微鏡實拍 1:1 並排目視對照」！
 */
export function InclusionVisualCard({
  inclusionId,
  title,
  compact = false,
}: InclusionVisualCardProps) {
  const heightClass = compact ? "h-36" : "h-44";

  const renderScene = () => {
    switch (inclusionId) {
      case "inc-rb-mogok-silk":
        // 緬甸抹谷：密集 60°/120° 短金紅石絲巢 + 糖漿旋渦 + 渾圓方解石
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <defs>
              <radialGradient id="mogokBg" cx="45%" cy="50%" r="65%">
                <stop offset="0%" stopColor="#991b1b" />
                <stop offset="65%" stopColor="#5c0a12" />
                <stop offset="100%" stopColor="#260308" />
              </radialGradient>
            </defs>
            <rect width="360" height="180" fill="url(#mogokBg)" />
            {/* 糖漿旋渦色帶 */}
            <path d="M-10,120 C70,60 160,150 260,75 C310,40 340,85 370,60" fill="none" stroke="#ef4444" strokeWidth="18" strokeOpacity="0.22" />
            <path d="M-10,95 C80,35 170,125 270,50" fill="none" stroke="#fca5a5" strokeWidth="7" strokeOpacity="0.16" />
            {/* 三組 60°/120° 密集短箭頭金紅石絲 */}
            {Array.from({ length: 28 }).map((_, i) => {
              const x = 40 + ((i * 37) % 280);
              const y = 25 + ((i * 29) % 130);
              const angles = [0, 60, 120];
              const ang = angles[i % 3];
              const len = 18 + (i % 4) * 7;
              return (
                <line
                  key={i}
                  x1={x}
                  y1={y}
                  x2={x + Math.cos((ang * Math.PI) / 180) * len}
                  y2={y + Math.sin((ang * Math.PI) / 180) * len}
                  stroke="#fde68a"
                  strokeWidth={i % 3 === 0 ? 1.4 : 0.9}
                  strokeOpacity="0.82"
                />
              );
            })}
            {/* 無色渾圓方解石晶體 */}
            <ellipse cx="235" cy="96" rx="18" ry="13" fill="#ffffff" fillOpacity="0.22" stroke="#fef3c7" strokeWidth="1.2" />
            <ellipse cx="231" cy="92" rx="6" ry="3" fill="#ffffff" fillOpacity="0.55" />
            <text x="10" y="168" fontSize="10" fill="#fecaca">暗場＋光纖側光 · 60°/120° 密集短金紅石絲＋方解石</text>
          </svg>
        );

      case "inc-rb-monghsu":
        // 緬甸孟蘇：深藍紫六方核心 + 密集白雲霧
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#6b0f1a" />
            <polygon points="180,22 252,60 252,126 180,162 108,126 108,60" fill="none" stroke="#fca5a5" strokeWidth="10" strokeOpacity="0.24" />
            <polygon points="180,46 226,72 226,114 180,140 134,114 134,72" fill="#1e1b4b" fillOpacity="0.82" stroke="#e2e8f0" strokeWidth="1.6" strokeDasharray="3 2" />
            <polygon points="180,62 208,78 208,108 180,124 152,108 152,78" fill="#0f172a" fillOpacity="0.9" />
            <text x="10" y="168" fontSize="10" fill="#fecaca">漫射透射光 · 典型深紫藍六方核與白雲霧帶</text>
          </svg>
        );

      case "inc-rb-mozambique":
        // 莫三比克：黃綠角閃石長柱 + 亮反光片狀金紅石 + 圓盤盤裂
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#4c0812" />
            {/* 圓盤盤裂 */}
            <ellipse cx="145" cy="88" rx="46" ry="22" fill="#fda4af" fillOpacity="0.14" stroke="#fecdd3" strokeWidth="1" strokeDasharray="4 2" />
            {/* 黃綠色角閃石長柱 */}
            <rect x="115" y="76" width="66" height="11" rx="3" transform="rotate(-14 148 82)" fill="#bef264" fillOpacity="0.72" stroke="#ecfccb" strokeWidth="1" />
            {/* 稀疏長反光金紅石片 */}
            <line x1="215" y1="35" x2="295" y2="75" stroke="#fef08a" strokeWidth="1.8" strokeOpacity="0.88" />
            <line x1="200" y1="125" x2="310" y2="95" stroke="#fef08a" strokeWidth="1.4" strokeOpacity="0.75" />
            <circle cx="258" cy="112" r="14" fill="none" stroke="#fda4af" strokeWidth="1" />
            <polygon points="258,105 264,113 256,118 251,111" fill="#d9f99d" fillOpacity="0.8" />
            <text x="10" y="168" fontSize="10" fill="#fecaca">暗場＋斜光 · 黃綠角閃石長柱＋盤裂暈＋長片金紅石</text>
          </svg>
        );

      case "inc-rb-heated":
        // 有燒雪球狀白化爆裂晶體 + 點狀斷絲
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#450a0a" />
            {/* 雪球狀白化爆裂暈 */}
            <ellipse cx="122" cy="88" rx="42" ry="30" fill="#ffffff" fillOpacity="0.16" stroke="#fecaca" strokeWidth="1.2" />
            <circle cx="122" cy="88" r="13" fill="#ffffff" fillOpacity="0.88" />
            <ellipse cx="242" cy="100" rx="32" ry="20" fill="#ffffff" fillOpacity="0.14" stroke="#fca5a5" strokeWidth="1" />
            <circle cx="242" cy="100" r="9" fill="#f8fafc" fillOpacity="0.82" />
            {/* 熔斷成虛線點狀的金紅石絲 */}
            {[0, 1, 2, 3, 4, 5].map((r) => (
              <line
                key={r}
                x1={35 + r * 48}
                y1={28 + (r % 2) * 16}
                x2={105 + r * 42}
                y2={145}
                stroke="#fde68a"
                strokeWidth="1.3"
                strokeDasharray="2 7"
                strokeOpacity="0.82"
              />
            ))}
            <text x="10" y="168" fontSize="10" fill="#fecaca">有燒鐵證 · 雪球狀白化爆裂晶體＋熔斷點狀虛線絲</text>
          </svg>
        );

      case "inc-rb-leadglass":
        // 鉛玻璃充填：電光藍紫／橘黃閃光 + 成串扁平氣泡
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#3f0612" />
            {/* 裂隙面電光藍紫 & 橘黃閃光效應 */}
            <polygon points="30,145 140,32 230,45 110,152" fill="#3b82f6" fillOpacity="0.46" stroke="#93c5fd" strokeWidth="1" />
            <polygon points="185,148 265,36 330,68 255,152" fill="#f97316" fillOpacity="0.42" stroke="#fdba74" strokeWidth="1" />
            {/* 裂隙內圓形／扁平氣泡群 */}
            {[
              [125, 76, 8],
              [142, 92, 5],
              [108, 108, 6],
              [248, 84, 9],
              [265, 102, 4.5],
              [232, 112, 6],
            ].map(([cx, cy, r], idx) => (
              <g key={idx}>
                <circle cx={cx} cy={cy} r={r} fill="#0f172a" fillOpacity="0.55" stroke="#ffffff" strokeWidth="1.4" />
                <circle cx={cx - r * 0.35} cy={cy - r * 0.35} r={r * 0.25} fill="#ffffff" />
              </g>
            ))}
            <text x="10" y="168" fontSize="10" fill="#bfdbfe">高危鉛玻璃充填 · 藍紫／橘黃閃光效應＋成串圓氣泡</text>
          </svg>
        );

      case "inc-sp-kashmir":
        // 喀什米爾藍寶：天鵝絨乳白雲霧色帶 + 雪花粉塵 + 帕爾加石針
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#172554" />
            <polygon points="0,42 360,18 360,64 0,88" fill="#dbeafe" fillOpacity="0.22" />
            <polygon points="0,104 360,82 360,118 0,142" fill="#eff6ff" fillOpacity="0.18" />
            {/* 雪花點群 */}
            {Array.from({ length: 34 }).map((_, i) => (
              <circle
                key={i}
                cx={25 + ((i * 53) % 310)}
                cy={24 + ((i * 31) % 126)}
                r={i % 5 === 0 ? 3.2 : 1.4}
                fill="#f8fafc"
                fillOpacity={i % 5 === 0 ? 0.65 : 0.45}
              />
            ))}
            {/* 帕爾加石細長針 */}
            <line x1="95" y1="130" x2="185" y2="55" stroke="#e0f2fe" strokeWidth="1.6" strokeOpacity="0.85" />
            <line x1="210" y1="125" x2="265" y2="70" stroke="#bae6fd" strokeWidth="1.2" strokeOpacity="0.75" />
            <text x="10" y="168" fontSize="10" fill="#dbeafe">光纖側光 · 天鵝絨乳白六方霧帶＋雪花點＋帕爾加石針</text>
          </svg>
        );

      case "inc-sp-burma":
        // 緬甸抹谷藍寶：濃密短交叉金紅石絲 + 方解石
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#1e3a8a" />
            {Array.from({ length: 30 }).map((_, i) => {
              const x = 35 + ((i * 39) % 280);
              const y = 26 + ((i * 23) % 124);
              const ang = [0, 60, 120][i % 3];
              return (
                <line
                  key={i}
                  x1={x}
                  y1={y}
                  x2={x + Math.cos((ang * Math.PI) / 180) * 22}
                  y2={y + Math.sin((ang * Math.PI) / 180) * 22}
                  stroke="#e0f2fe"
                  strokeWidth="1.3"
                  strokeOpacity="0.82"
                />
              );
            })}
            <polygon points="240,68 262,74 256,96 234,90" fill="#ffffff" fillOpacity="0.3" stroke="#f8fafc" strokeWidth="1.2" />
            <text x="10" y="168" fontSize="10" fill="#dbeafe">暗場＋斜光 · 濃密短粗 60°/120° 交叉金紅石絲巢</text>
          </svg>
        );

      case "inc-sp-srilanka":
        // 斯里蘭卡：極長纖細彩虹絲 + 帶暗色張力盤裂之無色鋯石
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#1d4ed8" />
            <line x1="20" y1="30" x2="340" y2="115" stroke="#fde047" strokeWidth="1.1" strokeOpacity="0.8" />
            <line x1="15" y1="62" x2="345" y2="142" stroke="#f472b6" strokeWidth="1.1" strokeOpacity="0.75" />
            <line x1="30" y1="138" x2="335" y2="35" stroke="#67e8f9" strokeWidth="1.1" strokeOpacity="0.82" />
            {/* 鋯石張力盤裂暈 */}
            <ellipse cx="178" cy="88" rx="44" ry="26" fill="#0f172a" fillOpacity="0.45" stroke="#bae6fd" strokeWidth="1.2" />
            <ellipse cx="178" cy="88" rx="10" ry="7" fill="#ffffff" fillOpacity="0.92" />
            <text x="10" y="168" fontSize="10" fill="#dbeafe">暗場 · 極修長彩虹金紅石絲＋無色鋯石伴張力盤裂暈</text>
          </svg>
        );

      case "inc-sp-be-diffused":
        // 鈹擴散浸液圖：沿腰圍與刻面輪廓之橘黃擴散外圈
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#f8fafc" />
            <ellipse cx="180" cy="86" rx="92" ry="60" fill="#fb923c" fillOpacity="0.85" stroke="#ea580c" strokeWidth="3" />
            <ellipse cx="180" cy="86" rx="70" ry="44" fill="#fde047" fillOpacity="0.72" />
            <ellipse cx="180" cy="86" rx="52" ry="30" fill="#fef9c3" fillOpacity="0.95" stroke="#f59e0b" strokeWidth="1" strokeDasharray="4 3" />
            <text x="10" y="168" fontSize="10" fill="#9a3412">二碘甲烷浸液漫射光 · 沿腰圍輪廓分布之橘色擴散色圈！</text>
          </svg>
        );

      case "inc-em-colombia":
        // 哥倫比亞祖母綠：鋸齒狀三相包體（鹽晶立方體 + 氣泡 + 液體）
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#065f46" />
            {/* 鋸齒狀流體腔 */}
            <path
              d="M72,92 L110,64 L138,76 L172,56 L210,72 L248,60 L282,88 L244,116 L205,104 L165,124 L128,108 L92,118 Z"
              fill="#a7f3d0"
              fillOpacity="0.34"
              stroke="#ecfdf5"
              strokeWidth="1.6"
            />
            {/* 透明正方形食鹽立方體 */}
            <rect x="144" y="75" width="22" height="22" fill="#ffffff" fillOpacity="0.78" stroke="#047857" strokeWidth="1.2" />
            {/* 圓形氣泡 */}
            <circle cx="206" cy="88" r="11" fill="#022c22" fillOpacity="0.55" stroke="#ffffff" strokeWidth="1.6" />
            <circle cx="202" cy="84" r="3" fill="#ffffff" />
            {/* 伴生金色黃鐵礦小立方 */}
            <rect x="292" y="42" width="12" height="12" fill="#facc15" stroke="#fef08a" strokeWidth="1" />
            <text x="10" y="168" fontSize="10" fill="#d1fae5">明場透射 · 鋸齒狀空腔內含「正方鹽晶＋圓氣泡＋液體」</text>
          </svg>
        );

      case "inc-em-zambia":
        // 尚比亞祖母綠：棕黑雲母薄片 + 竹節角閃石針 + 矩形兩相
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#064e3b" />
            {/* 竹節狀長角閃石針 */}
            <line x1="25" y1="125" x2="220" y2="38" stroke="#d1fae5" strokeWidth="3.2" strokeOpacity="0.7" />
            <line x1="75" y1="103" x2="78" y2="108" stroke="#064e3b" strokeWidth="2" />
            <line x1="135" y1="76" x2="138" y2="81" stroke="#064e3b" strokeWidth="2" />
            {/* 棕黑色黑雲母片 */}
            <polygon points="215,78 258,72 268,104 228,118 205,102" fill="#451a03" fillOpacity="0.88" stroke="#fcd34d" strokeWidth="1" />
            <polygon points="88,42 118,38 122,60 94,65" fill="#451a03" fillOpacity="0.82" stroke="#d97706" strokeWidth="0.9" />
            {/* 規則矩形兩相包體 */}
            <rect x="268" y="46" width="38" height="18" fill="#a7f3d0" fillOpacity="0.32" stroke="#ecfdf5" strokeWidth="1.2" />
            <circle cx="288" cy="55" r="5" fill="#022c22" stroke="#ffffff" strokeWidth="1.1" />
            <text x="10" y="168" fontSize="10" fill="#d1fae5">明暗場 · 棕黑雲母鱗片＋竹節狀角閃石針＋矩形兩相</text>
          </svg>
        );

      case "inc-em-hydrothermal":
        // 水熱合成祖母綠：人字形鋸齒生長紋 + 釘狀包體
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#047857" />
            {/* 平行規則人字形 Chevron 紋 */}
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <polyline
                key={i}
                points={`${15 + i * 48},15 ${38 + i * 48},55 ${15 + i * 48},95 ${38 + i * 48},135 ${15 + i * 48},160`}
                fill="none"
                stroke="#a7f3d0"
                strokeWidth="1.5"
                strokeOpacity="0.48"
              />
            ))}
            {/* 釘狀包體 (Nail-head spicule) */}
            <polygon points="150,74 166,74 158,136" fill="#ecfdf5" fillOpacity="0.7" />
            <polygon points="146,74 170,74 164,63 152,63" fill="#fde047" stroke="#ffffff" strokeWidth="1" />
            <polygon points="240,54 252,54 246,108" fill="#ecfdf5" fillOpacity="0.65" />
            <polygon points="237,54 255,54 250,45 242,45" fill="#fde047" stroke="#ffffff" strokeWidth="1" />
            <text x="10" y="168" fontSize="10" fill="#fef08a">合成鐵證 · 規則人字形生長紋（Chevron）＋釘狀包體</text>
          </svg>
        );

      case "inc-spn-octahedra":
        // 尖晶石：串珠狀八面體負晶群
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#7f1d1d" />
            {[
              [65, 118, 12],
              [98, 102, 10],
              [132, 88, 14],
              [172, 76, 11],
              [210, 68, 13],
              [248, 62, 10],
              [282, 58, 9],
              [148, 116, 11],
              [188, 108, 12],
              [228, 102, 9],
            ].map(([x, y, s], idx) => (
              <g key={idx}>
                <polygon
                  points={`${x},${y - s} ${x + s},${y} ${x},${y + s} ${x - s},${y}`}
                  fill="#ffffff"
                  fillOpacity="0.22"
                  stroke="#fecaca"
                  strokeWidth="1.3"
                />
                <line x1={x - s} y1={y} x2={x + s} y2={y} stroke="#fca5a5" strokeWidth="0.7" />
                <circle cx={x} cy={y} r={s * 0.25} fill="#1f2937" />
              </g>
            ))}
            <text x="10" y="168" fontSize="10" fill="#fecaca">暗場 · 串珠狀／指紋排布之對稱「八面體負晶」群</text>
          </svg>
        );

      case "inc-gar-horsetail":
        // 俄產翠榴石：金色放射狀馬尾包體
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#14532d" />
            {Array.from({ length: 22 }).map((_, i) => {
              const ang = -55 + i * 5.2;
              const rad = (ang * Math.PI) / 180;
              const len = 120 + (i % 4) * 18;
              const ex = 88 + Math.cos(rad) * len;
              const ey = 92 + Math.sin(rad) * len;
              const cx = 88 + Math.cos(rad - 0.14) * (len * 0.55);
              const cy = 92 + Math.sin(rad - 0.14) * (len * 0.55);
              return (
                <path
                  key={i}
                  d={`M88,92 Q${cx.toFixed(1)},${cy.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`}
                  fill="none"
                  stroke="#fde047"
                  strokeWidth={i % 3 === 0 ? 1.3 : 0.85}
                  strokeOpacity="0.82"
                />
              );
            })}
            {/* 中央深色鉻鐵礦核心 */}
            <circle cx="88" cy="92" r="7" fill="#1c1917" stroke="#facc15" strokeWidth="1.2" />
            <text x="10" y="168" fontSize="10" fill="#fef08a">暗場＋斜光 · 俄產烏拉爾金色放射狀「馬尾石綿纖維」</text>
          </svg>
        );

      case "inc-tou-copper":
        // 巴西帕拉伊巴：金屬紅銅片 + 平行生長管
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#0e7490" />
            {/* 平行生長管 */}
            {[36, 58, 92, 126, 144].map((y) => (
              <line key={y} x1="12" y1={y} x2="348" y2={y} stroke="#cffafe" strokeWidth="1.1" strokeOpacity="0.45" />
            ))}
            {/* 閃耀紅銅色自然銅結晶薄片 */}
            <polygon points="130,68 158,60 172,78 152,96 126,88" fill="#ea580c" stroke="#fed7aa" strokeWidth="1.3" />
            <polygon points="222,94 246,88 256,106 234,116" fill="#c2410c" stroke="#ffedd5" strokeWidth="1.2" />
            <polygon points="188,48 202,44 206,56 192,60" fill="#fb923c" stroke="#fff7ed" strokeWidth="1" />
            <text x="10" y="168" fontSize="10" fill="#cffafe">頂部反射光 · 閃耀紅銅光澤之「自然銅結晶片」＋平行管</text>
          </svg>
        );

      case "inc-dia-natural-crystal":
        // 鑽石天然晶體與羽裂
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#18181b" />
            <polygon points="105,65 135,52 146,84 114,96" fill="#e4e4e7" fillOpacity="0.28" stroke="#f4f4f5" strokeWidth="1.3" />
            <polygon points="116,68 130,62 135,76" fill="#ffffff" fillOpacity="0.45" />
            {/* 自然羽裂 */}
            <path d="M180,118 Q225,84 275,92 Q248,125 198,136 Z" fill="#ffffff" fillOpacity="0.16" stroke="#d4d4d8" strokeWidth="1.1" />
            <line x1="205" y1="108" x2="255" y2="104" stroke="#f4f4f5" strokeWidth="0.9" strokeOpacity="0.65" />
            <circle cx="84" cy="112" r="3" fill="#27272a" stroke="#a1a1aa" strokeWidth="1" />
            <circle cx="292" cy="54" r="2.2" fill="#e4e4e7" />
            <text x="10" y="168" fontSize="10" fill="#e4e4e7">暗場 · 天然具晶面礦物包體＋自然羽裂（仍須查 Type IIa/HPHT）</text>
          </svg>
        );

      case "inc-dia-glass-laser":
        // 鑽石高鉛玻璃充填閃光 + 雷射鑽孔筆直通道
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#0f172a" />
            {/* 裂隙面電光紫藍/橘黃閃光 */}
            <polygon points="48,135 142,42 212,56 118,144" fill="#8b5cf6" fillOpacity="0.52" stroke="#c4b5fd" strokeWidth="1.2" />
            <polygon points="122,132 182,66 230,84 166,142" fill="#f97316" fillOpacity="0.45" stroke="#fdba74" strokeWidth="1" />
            {/* 筆直雷射鑽孔通道 */}
            <line x1="286" y1="16" x2="252" y2="108" stroke="#ffffff" strokeWidth="2.4" strokeDasharray="3 1" />
            <circle cx="286" cy="18" r="4.5" fill="none" stroke="#93c5fd" strokeWidth="1.3" />
            <circle cx="250" cy="112" r="9" fill="#1e293b" stroke="#fde047" strokeWidth="1.3" />
            <text x="10" y="168" fontSize="10" fill="#ddd6fe">高危淨度處理 · 裂隙紫藍/橘黃閃光＋筆直雷射鑽孔通道</text>
          </svg>
        );

      case "inc-dia-hpht-metal":
        // HPHT 合成鑽石金屬助熔劑黑片
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#1c1917" />
            {/* 銀灰反光金屬棒狀/塊狀包體 */}
            <rect x="92" y="64" width="54" height="14" rx="5" transform="rotate(-18 119 71)" fill="#71717a" stroke="#f4f4f5" strokeWidth="1.4" />
            <line x1="98" y1="73" x2="140" y2="59" stroke="#ffffff" strokeWidth="1.5" strokeOpacity="0.7" />
            <polygon points="205,74 242,66 254,94 216,104 198,88" fill="#52525b" stroke="#e4e4e7" strokeWidth="1.4" />
            <polygon points="214,77 236,72 242,84 220,88" fill="#d4d4d8" fillOpacity="0.45" />
            <rect x="148" y="110" width="26" height="8" rx="3" transform="rotate(24 161 114)" fill="#71717a" stroke="#e4e4e7" strokeWidth="1.1" />
            <text x="10" y="168" fontSize="10" fill="#fde68a">合成鐵證（HPHT）· 銀灰金屬光澤鐵鎳棒片包體（具磁性）</text>
          </svg>
        );

      case "inc-rb-flame-fusion":
        // 火焰法合成紅/藍寶：彎曲弧形色帶 + 圓形/蝌蚪氣泡
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#7f1d1d" />
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <path
                key={i}
                d={`M15,${18 + i * 20} Q180,${-18 + i * 20} 345,${26 + i * 20}`}
                fill="none"
                stroke="#fecaca"
                strokeWidth={i % 2 === 0 ? 2 : 1.1}
                strokeOpacity="0.34"
              />
            ))}
            {[
              [110, 68, 7],
              [126, 80, 4.5],
              [224, 92, 8],
              [246, 102, 4],
              [172, 114, 5.5],
            ].map(([cx, cy, r], idx) => (
              <g key={idx}>
                <circle cx={cx} cy={cy} r={r} fill="#1f2937" fillOpacity="0.55" stroke="#ffffff" strokeWidth="1.4" />
                <circle cx={cx - r * 0.3} cy={cy - r * 0.3} r={r * 0.25} fill="#ffffff" />
              </g>
            ))}
            <text x="10" y="168" fontSize="10" fill="#fef08a">合成鐵證（火焰法）· 規則彎曲弧形生長紋＋成群圓球氣泡</text>
          </svg>
        );

      case "inc-em-flux-veil":
        // 助熔劑法合成祖母綠：網狀助熔劑面紗 + 三角鉑片
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#065f46" />
            {/* 白色扭曲網狀蕾絲助熔劑面紗 */}
            <path d="M35,125 Q95,55 170,82 T318,56" fill="none" stroke="#f8fafc" strokeWidth="2.2" strokeOpacity="0.72" />
            <path d="M45,134 Q110,72 185,96 T310,78" fill="none" stroke="#e2e8f0" strokeWidth="1.4" strokeDasharray="4 3" strokeOpacity="0.7" />
            <path d="M72,96 L112,74 L148,105 L192,72 L238,100 L282,66" fill="none" stroke="#ffffff" strokeWidth="1.1" strokeOpacity="0.6" />
            <polygon points="154,108 176,114 162,134" fill="#e2e8f0" stroke="#ffffff" strokeWidth="1.3" />
            <text x="10" y="168" fontSize="10" fill="#fef08a">合成鐵證（助熔劑法）· 白色扭曲網狀助熔劑面紗＋金屬鉑片</text>
          </svg>
        );

      case "inc-jad-a-orangepeel":
        // 翡翠 A 貨：柔和橘皮效應 + 立體自然過渡色根
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <defs>
              <radialGradient id="jadeRoot" cx="42%" cy="48%" r="48%">
                <stop offset="0%" stopColor="#15803d" />
                <stop offset="55%" stopColor="#4ade80" />
                <stop offset="100%" stopColor="#dcfce7" />
              </radialGradient>
            </defs>
            <rect width="360" height="180" fill="url(#jadeRoot)" />
            {/* 柔和圓潤橘皮波紋 */}
            {[38, 66, 94, 122].map((y, idx) => (
              <path
                key={y}
                d={`M12,${y} Q75,${y - 8} 135,${y + 4} T255,${y - 4} T348,${y + 3}`}
                fill="none"
                stroke="#ffffff"
                strokeWidth={idx % 2 === 0 ? 2.4 : 1.5}
                strokeOpacity="0.34"
              />
            ))}
            <text x="10" y="168" fontSize="10" fill="#14532d">反射/透射光 · 天然 A 貨圓潤橘皮效應＋立體暈染原生色根</text>
          </svg>
        );

      case "inc-jad-b-acidweb":
        // 翡翠 B 貨：酸蝕蜘蛛網狀凹溝
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#bbf7d0" />
            {/* 尖銳縱橫酸蝕凹陷蜘蛛網 */}
            <g stroke="#14532d" strokeWidth="1.5" strokeOpacity="0.72" fill="none">
              <polyline points="20,40 85,62 145,35 215,68 290,42 342,65" />
              <polyline points="15,105 92,88 158,118 232,90 302,116 345,98" />
              <polyline points="42,145 118,125 186,144 264,122 325,142" />
              <line x1="85" y1="62" x2="92" y2="88" />
              <line x1="92" y1="88" x2="118" y2="125" />
              <line x1="145" y1="35" x2="158" y2="118" />
              <line x1="215" y1="68" x2="232" y2="90" />
              <line x1="232" y1="90" x2="264" y2="122" />
              <line x1="290" y1="42" x2="302" y2="116" />
              <line x1="158" y1="118" x2="215" y2="68" />
            </g>
            <text x="10" y="168" fontSize="10" fill="#991b1b">B 貨鐵證（頂部反射）· 尖銳凹陷「酸蝕蜘蛛網溝槽」</text>
          </svg>
        );

      case "inc-jad-c-dyeweb":
        // 翡翠 C 貨：染料沿晶粒邊界絲網狀密集聚集
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#ecfdf5" />
            {/* 絲網狀人工綠染料沿裂隙濃集，晶粒內發白 */}
            <g stroke="#16a34a" strokeWidth="2.8" strokeOpacity="0.88" fill="none">
              <polygon points="30,30 102,24 128,74 72,96 22,72" />
              <polygon points="102,24 188,32 204,84 128,74" />
              <polygon points="188,32 276,26 296,82 204,84" />
              <polygon points="276,26 342,46 336,104 296,82" />
              <polygon points="72,96 128,74 166,136 96,144" />
              <polygon points="128,74 204,84 242,138 166,136" />
              <polygon points="204,84 296,82 322,142 242,138" />
            </g>
            <text x="10" y="168" fontSize="10" fill="#991b1b">C 貨鐵證（透射光）· 色素死板沿晶隙集中呈「絲網格」</text>
          </svg>
        );

      default:
        // 合成亞歷山大：彎曲弧形條紋 + 金屬白金三角片
        return (
          <svg viewBox="0 0 360 180" className="w-full h-full">
            <rect width="360" height="180" fill="#3b0764" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <path
                key={i}
                d={`M10,${35 + i * 22} Q180,${-5 + i * 22} 350,${45 + i * 22}`}
                fill="none"
                stroke="#e9d5ff"
                strokeWidth="1.4"
                strokeOpacity="0.42"
              />
            ))}
            {/* 金屬白金三角片 */}
            <polygon points="168,68 196,76 176,102" fill="#e2e8f0" stroke="#ffffff" strokeWidth="1.3" />
            <polygon points="256,96 276,102 262,118" fill="#cbd5e1" stroke="#ffffff" strokeWidth="1.1" />
            <text x="10" y="168" fontSize="10" fill="#f3e8ff">合成鐵證 · 彎曲弧形生長紋（提拉法）＋金屬白金三角片</text>
          </svg>
        );
    }
  };

  return (
    <div
      className={`w-full ${heightClass} border overflow-hidden select-none`}
      style={{ borderColor: "var(--border-strong)" }}
      title={title}
    >
      {renderScene()}
    </div>
  );
}
