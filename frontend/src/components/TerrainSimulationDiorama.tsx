import React from 'react';

export type ExtinguishPhase = 'idle' | 'approaching' | 'spraying' | 'cooling';

interface TerrainSimulationDioramaProps {
  nodeCode: string;
  nodeName: string;
  tempC: number;
  smokePpm: number;
  humidityPct: number;
  soilMoisturePct: number;
  extinguishPhase: ExtinguishPhase;
}

/** Clamp a numeric value to [min, max]. */
function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export const TerrainSimulationDiorama: React.FC<TerrainSimulationDioramaProps> = ({
  nodeCode,
  nodeName,
  tempC,
  smokePpm,
  humidityPct,
  soilMoisturePct,
  extinguishPhase,
}) => {
  // Normalized intensities (0..1) driven directly by the 4 sliders
  const fireIntensity = clamp(
    Math.max((tempC - 44) / 38, (smokePpm - 320) / 260),
    0,
    1,
  );
  const emberIntensity = clamp((tempC - 35) / 18, 0, 1);
  const smokeIntensity = clamp((smokePpm - 75) / 420, 0, 1);
  const soilDryness = clamp((65 - soilMoisturePct) / 55, 0, 1);
  const soilWetness = clamp((soilMoisturePct - 45) / 50, 0, 1);
  const airDryness = clamp((45 - humidityPct) / 35, 0, 1);
  const airDewIntensity = clamp((humidityPct - 58) / 35, 0, 1);

  const isEmergency = tempC >= 50 || smokePpm >= 350;
  const isWarning = !isEmergency && (tempC >= 38 || smokePpm >= 180);

  // Dynamic sky colors based on fire & smoke severity
  const skyTop = isEmergency
    ? '#450a0a'
    : isWarning
    ? '#78350f'
    : smokeIntensity > 0.25
    ? '#475569'
    : '#0284c7';
  const skyBottom = isEmergency
    ? '#b91c1c'
    : isWarning
    ? '#d97706'
    : smokeIntensity > 0.25
    ? '#94a3b8'
    : '#bae6fd';

  // Soil & grass colors driven strictly by soilMoisturePct
  const topSoilColor =
    soilMoisturePct >= 60 ? '#4d331f' : soilMoisturePct >= 35 ? '#7c5836' : '#a67c52';
  const deepSoilColor =
    soilMoisturePct >= 60 ? '#2e1d11' : soilMoisturePct >= 35 ? '#4a331f' : '#6b4f35';
  const grassColor =
    soilMoisturePct >= 60 ? '#15803d' : soilMoisturePct >= 35 ? '#84a92c' : '#b48a3e';
  const treeFoliage =
    soilMoisturePct >= 60 ? '#166534' : soilMoisturePct >= 35 ? '#4d7c0f' : '#856d32';

  // TRC responder horizontal position depending on extinguish phase
  const responderX =
    extinguishPhase === 'idle'
      ? 610
      : extinguishPhase === 'approaching'
      ? 435
      : 398;

  const showResponder = extinguishPhase !== 'idle';
  const isSpraying = extinguishPhase === 'spraying';
  const showSteam = extinguishPhase === 'spraying' || extinguishPhase === 'cooling';

  return (
    <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 shadow-sm">
      {/* Compact live telemetry header bar */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-900 border-b border-slate-800 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              extinguishPhase !== 'idle'
                ? 'bg-sky-400 animate-pulse'
                : isEmergency
                ? 'bg-red-500 animate-ping'
                : isWarning
                ? 'bg-amber-400'
                : 'bg-emerald-400'
            }`}
          />
          <span className="font-bold text-slate-100 truncate">
            Visualisasi Lahan: {nodeCode} — {nodeName}
          </span>
        </div>
        <span className="font-mono text-[10px] text-slate-300 shrink-0 ml-2">
          {extinguishPhase === 'approaching'
            ? 'TRC Menuju Titik Api...'
            : extinguishPhase === 'spraying'
            ? 'TRC Menyemprot Air...'
            : extinguishPhase === 'cooling'
            ? 'Pendinginan Lahan...'
            : isEmergency
            ? 'API AKTIF'
            : isWarning
            ? 'ASAP / SIAGA'
            : 'KONDISI AMAN'}
        </span>
      </div>

      {/* Interactive SVG Cross-Section Diorama */}
      <svg
        viewBox="0 0 560 245"
        className="w-full h-auto block select-none"
        role="img"
        aria-label="Animasi visualisasi kondisi lahan, kabut asap, kelembapan, api, dan pemadaman Regu TRC"
      >
        <defs>
          <linearGradient id="simSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={skyTop} />
            <stop offset="100%" stopColor={skyBottom} />
          </linearGradient>
          <radialGradient id="fireGlow" cx="50%" cy="80%" r="55%">
            <stop offset="0%" stopColor="#f97316" stopOpacity={0.65 * fireIntensity} />
            <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="soilWaterBand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0284c7" stopOpacity="0" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity={0.55 * soilWetness} />
          </linearGradient>
        </defs>

        {/* 1. Dynamic Sky */}
        <rect x="0" y="0" width="560" height="175" fill="url(#simSky)" />

        {/* Sun / Haze Disc */}
        <circle
          cx="485"
          cy="44"
          r={isEmergency ? 24 : 18}
          fill={isEmergency ? '#fca5a5' : '#fef08a'}
          opacity={clamp(0.85 - smokeIntensity * 0.5, 0.2, 0.9)}
        />

        {/* 2. Arjuno-Welirang Mountain Silhouette */}
        <path
          d="M 0 155 L 75 96 L 145 128 L 245 72 L 330 118 L 418 84 L 505 124 L 560 105 L 560 175 L 0 175 Z"
          fill={isEmergency ? '#451a1a' : '#1e293b'}
          opacity="0.45"
        />
        <path
          d="M 0 165 L 110 118 L 210 144 L 315 104 L 445 138 L 560 120 L 560 175 L 0 175 Z"
          fill={isEmergency ? '#3b1515' : '#0f172a'}
          opacity="0.55"
        />

        {/* 3. Air Humidity Visuals (Strictly tied to humidityPct) */}
        {/* High Air Humidity -> Cool floating mist & dew particles */}
        {airDewIntensity > 0.05 && (
          <g opacity={airDewIntensity}>
            <ellipse cx="140" cy="76" rx="75" ry="12" fill="#e0f2fe" opacity="0.28" />
            <ellipse cx="380" cy="64" rx="85" ry="11" fill="#e0f2fe" opacity="0.24" />
            {[
              { x: 95, y: 58, d: '0s' },
              { x: 185, y: 82, d: '0.6s' },
              { x: 295, y: 52, d: '1.1s' },
              { x: 390, y: 74, d: '0.4s' },
              { x: 470, y: 92, d: '1.4s' },
            ].map((p, idx) => (
              <circle
                key={`dew-${idx}`}
                cx={p.x}
                cy={p.y}
                r="2.4"
                fill="#bae6fd"
                className="sim-dew"
                style={{ animationDelay: p.d }}
              />
            ))}
          </g>
        )}

        {/* Low Air Humidity -> Rising heat shimmer waves */}
        {airDryness > 0.1 && (
          <g opacity={airDryness * 0.75} fill="none" stroke="#fde68a" strokeWidth="1.5" strokeLinecap="round">
            {[155, 225, 310, 385].map((x, idx) => (
              <path
                key={`heat-${idx}`}
                d={`M ${x} 135 Q ${x - 6} 118 ${x} 102 T ${x} 72`}
                className="sim-heat-wave"
                style={{ animationDelay: `${idx * 0.45}s` }}
              />
            ))}
          </g>
        )}

        {/* 4. Forest Trees & Savanna Vegetation (Colors driven by soilMoisturePct) */}
        <g>
          {/* Left pine trees */}
          {[
            { x: 92, s: 1.0 },
            { x: 126, s: 0.85 },
            { x: 486, s: 0.95 },
            { x: 522, s: 0.8 },
          ].map((t, i) => (
            <g key={`tree-${i}`} transform={`translate(${t.x}, 164) scale(${t.s})`}>
              <rect x="-3.5" y="-14" width="7" height="16" fill="#451a03" />
              <polygon points="0,-58 -18,-26 18,-26" fill={treeFoliage} />
              <polygon points="0,-45 -21,-14 21,-14" fill={treeFoliage} opacity="0.92" />
            </g>
          ))}
        </g>

        {/* 5. Mini Off-Grid IoT Sensor Pole on Left Ridge */}
        <g transform="translate(46, 165)">
          {/* Pole */}
          <rect x="-2" y="-54" width="4" height="56" fill="#94a3b8" />
          {/* Mini Solar Panel on top */}
          <polygon points="-12,-58 10,-64 14,-54 -8,-48" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="1" />
          {/* ESP32 enclosure box */}
          <rect x="-9" y="-38" width="18" height="16" rx="2" fill="#f1f5f9" stroke="#475569" strokeWidth="1" />
          <circle
            cx="3"
            cy="-30"
            r="2.5"
            fill={isEmergency ? '#ef4444' : isWarning ? '#f59e0b' : '#10b981'}
          />
          {/* Mini LoRa antenna */}
          <line x1="7" y1="-38" x2="7" y2="-50" stroke="#cbd5e1" strokeWidth="1.5" />
          {/* Soil probe wire going down into soil */}
          <path d="M -5 -22 L -12 -6 L -12 22" fill="none" stroke="#34d399" strokeWidth="1.3" />
          <rect x="-14" y="12" width="4" height="18" rx="1" fill="#eab308" />
        </g>

        {/* 6. Surface Grass & Underground Soil Cross-Section (Driven by soilMoisturePct) */}
        <path d="M 0 164 Q 140 156 280 164 T 560 162 L 560 176 L 0 176 Z" fill={grassColor} />
        <rect x="0" y="172" width="560" height="32" fill={topSoilColor} />
        <rect x="0" y="202" width="560" height="43" fill={deepSoilColor} />

        {/* Groundwater moisture saturation band when soil is moist */}
        {soilWetness > 0.05 && (
          <rect x="0" y="205" width="560" height="40" fill="url(#soilWaterBand)" />
        )}

        {/* Dry soil cracks when soilMoisturePct is low */}
        {soilDryness > 0.15 && (
          <g opacity={soilDryness * 0.9} fill="none" stroke="#291a0e" strokeWidth="1.6" strokeLinecap="round">
            <path d="M 110 174 L 118 190 L 112 204 M 118 190 L 130 198" />
            <path d="M 215 173 L 208 188 L 218 206 M 208 188 L 196 196" />
            <path d="M 325 174 L 334 192 L 326 210 M 334 192 L 346 198" />
            <path d="M 435 173 L 428 190 L 438 205" />
          </g>
        )}

        {/* Soil texture pebbles & moisture droplets */}
        <g opacity="0.4">
          <circle cx="88" cy="218" r="3" fill="#1c1917" />
          <circle cx="176" cy="226" r="4" fill="#1c1917" />
          <circle cx="290" cy="220" r="3.5" fill="#1c1917" />
          <circle cx="404" cy="228" r="3" fill="#1c1917" />
          <circle cx="500" cy="216" r="4" fill="#1c1917" />
        </g>

        {/* 7. Fire Glow, Embers, & Dynamic Flames (Driven by tempC & smokePpm) */}
        {fireIntensity > 0 && (
          <ellipse cx="265" cy="166" rx={95 * fireIntensity + 25} ry={45 * fireIntensity + 15} fill="url(#fireGlow)" />
        )}

        {/* Glowing ground embers */}
        {emberIntensity > 0.05 && (
          <g opacity={emberIntensity}>
            {[222, 240, 258, 275, 294, 308].map((x, idx) => (
              <circle
                key={`ember-g-${idx}`}
                cx={x}
                cy={167 + (idx % 2) * 2}
                r={2.5 + (idx % 2)}
                fill="#fb923c"
              />
            ))}
          </g>
        )}

        {/* Dynamic Multi-layered Flickering Flames */}
        {fireIntensity > 0.04 && (
          <g transform={`translate(265, 168) scale(${0.5 + fireIntensity * 0.95})`}>
            {/* Left flame */}
            <path
              d="M -38 0 C -46 -22 -24 -42 -28 -62 C -14 -48 -6 -28 -12 0 Z"
              fill="#ea580c"
              className="sim-flame-alt"
            />
            {/* Right flame */}
            <path
              d="M 14 0 C 8 -26 20 -46 30 -60 C 44 -38 44 -18 36 0 Z"
              fill="#dc2626"
              className="sim-flame-alt"
            />
            {/* Main central outer flame */}
            <path
              d="M -26 0 C -34 -34 -8 -66 2 -92 C 18 -64 34 -36 24 0 Z"
              fill="#f97316"
              className="sim-flame"
            />
            {/* Mid golden flame */}
            <path
              d="M -16 0 C -20 -26 -4 -48 2 -68 C 12 -46 22 -24 14 0 Z"
              fill="#facc15"
              className="sim-flame-alt"
            />
            {/* Hot inner core */}
            <path
              d="M -8 0 C -10 -14 -2 -28 1 -38 C 6 -26 11 -14 7 0 Z"
              fill="#fef9c3"
              className="sim-flame"
            />
            {/* Rising spark embers */}
            {[
              { x: -18, y: -40, d: '0s' },
              { x: 6, y: -52, d: '0.45s' },
              { x: 22, y: -35, d: '0.9s' },
            ].map((sp, i) => (
              <circle
                key={`spark-${i}`}
                cx={sp.x}
                cy={sp.y}
                r="2.2"
                fill="#fde047"
                className="sim-ember"
                style={{ animationDelay: sp.d }}
              />
            ))}
          </g>
        )}

        {/* 8. Multi-layered Smoke & CO Fog (Driven by smokePpm) */}
        {smokeIntensity > 0.04 && (
          <g opacity={clamp(smokeIntensity * 0.92, 0.08, 0.92)}>
            {/* Ambient valley smoke haze */}
            <rect x="0" y="0" width="560" height="168" fill="#64748b" opacity={smokeIntensity * 0.34} />
            {/* Rising animated smoke plumes */}
            {[
              { cx: 248, cy: 118, r: 24, d: '0s' },
              { cx: 276, cy: 102, r: 30, d: '0.8s' },
              { cx: 260, cy: 84, r: 28, d: '1.6s' },
              { cx: 302, cy: 76, r: 34, d: '2.3s' },
              { cx: 220, cy: 96, r: 22, d: '1.2s' },
            ].map((sm, idx) => (
              <circle
                key={`smoke-${idx}`}
                cx={sm.cx}
                cy={sm.cy}
                r={sm.r * (0.7 + smokeIntensity * 0.55)}
                fill={idx % 2 === 0 ? '#475569' : '#94a3b8'}
                className="sim-smoke"
                style={{ animationDelay: sm.d }}
              />
            ))}
          </g>
        )}

        {/* 9. TRC Foot Responder Extinguishing Sequence (Backpack Pump + Water Spray + Steam) */}
        {showResponder && (
          <g>
            {/* High-pressure water stream arc from nozzle to fire */}
            {isSpraying && (
              <g>
                <path
                  d={`M ${responderX - 24} 139 Q ${(responderX + 265) / 2} 112 268 158`}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="6"
                  strokeLinecap="round"
                  opacity="0.45"
                />
                <path
                  d={`M ${responderX - 24} 139 Q ${(responderX + 265) / 2} 112 268 158`}
                  fill="none"
                  stroke="#e0f2fe"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  className="sim-water-stream"
                />
                {/* Splash droplets at fire base */}
                <circle cx="262" cy="156" r="3" fill="#7dd3fc" className="animate-ping" />
                <circle cx="276" cy="152" r="2.5" fill="#bae6fd" className="animate-ping" />
              </g>
            )}

            {/* Rising white steam puffs when water hits fire */}
            {showSteam && (
              <g>
                {[
                  { cx: 252, cy: 146, r: 14, d: '0s' },
                  { cx: 270, cy: 138, r: 18, d: '0.35s' },
                  { cx: 286, cy: 148, r: 13, d: '0.7s' },
                ].map((st, idx) => (
                  <circle
                    key={`steam-${idx}`}
                    cx={st.cx}
                    cy={st.cy}
                    r={st.r}
                    fill="#f8fafc"
                    className="sim-steam"
                    style={{ animationDelay: st.d }}
                  />
                ))}
              </g>
            )}

            {/* TRC Foot Responder Character (Walking with Backpack Jet-Shooter Pump) */}
            <g
              style={{
                transform: `translateX(${responderX}px)`,
                transition: 'transform 0.85s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {/* Backpack water tank (Jet Shooter) */}
              <rect x="6" y="124" width="13" height="24" rx="4" fill="#ea580c" stroke="#fed7aa" strokeWidth="1" />
              <rect x="9" y="120" width="7" height="4" rx="1" fill="#334155" />
              {/* Legs / Boots */}
              <line x1="-2" y1="150" x2="-7" y2="166" stroke="#1e293b" strokeWidth="5" strokeLinecap="round" />
              <line x1="5" y1="150" x2="10" y2="166" stroke="#1e293b" strokeWidth="5" strokeLinecap="round" />
              {/* Torso with High-Vis Reflective Vest */}
              <rect x="-7" y="126" width="15" height="25" rx="4" fill="#f97316" />
              <rect x="-7" y="135" width="15" height="3.5" fill="#fef08a" />
              <rect x="-7" y="142" width="15" height="3" fill="#fef08a" />
              {/* Head & Yellow Safety Helmet */}
              <circle cx="0" cy="118" r="7" fill="#fde68a" />
              <path d="M -8 117 C -8 109 8 109 8 117 Z" fill="#facc15" stroke="#ca8a04" strokeWidth="1" />
              <rect x="-10" y="116" width="14" height="2.2" rx="1" fill="#eab308" />
              {/* Arm & Fire Hose Nozzle pointing left */}
              <line x1="-4" y1="133" x2="-19" y2="139" stroke="#f97316" strokeWidth="4.2" strokeLinecap="round" />
              <line x1="-16" y1="139" x2="-26" y2="139" stroke="#94a3b8" strokeWidth="3.2" strokeLinecap="round" />
              {/* Label tag above responder */}
              <rect x="-24" y="92" width="52" height="14" rx="4" fill="#0f172a" opacity="0.85" />
              <text x="2" y="102" textAnchor="middle" fill="#fde047" fontSize="8.5" fontWeight="bold">
                REGU TRC
              </text>
            </g>
          </g>
        )}

        {/* 10. Bottom Legend Strip Inside Soil Cutaway */}
        <g fontFamily="monospace" fontSize="9">
          <rect x="10" y="216" width="128" height="20" rx="5" fill="#020617" opacity="0.72" />
          <text x="18" y="229" fill="#6ee7b7">
            Tanah: {soilMoisturePct}% ({soilMoisturePct <= 25 ? 'Retak' : soilMoisturePct <= 45 ? 'Kering' : 'Basah'})
          </text>

          <rect x="146" y="216" width="132" height="20" rx="5" fill="#020617" opacity="0.72" />
          <text x="154" y="229" fill="#7dd3fc">
            Udara: {humidityPct}% ({humidityPct >= 60 ? 'Embun' : humidityPct <= 38 ? 'Kering' : 'Normal'})
          </text>

          <rect x="286" y="216" width="126" height="20" rx="5" fill="#020617" opacity="0.72" />
          <text x="294" y="229" fill="#fcd34d">
            Asap: {smokePpm} ppm
          </text>

          <rect x="420" y="216" width="130" height="20" rx="5" fill="#020617" opacity="0.72" />
          <text x="428" y="229" fill="#fca5a5">
            Suhu: {tempC.toFixed(1)}°C
          </text>
        </g>
      </svg>
    </div>
  );
};
