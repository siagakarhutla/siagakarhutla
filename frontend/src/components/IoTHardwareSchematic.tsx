import React from 'react';

export type IoTComponentKey =
  | 'esp32'
  | 'dht22'
  | 'mq2'
  | 'soil'
  | 'lora'
  | 'solar'
  | 'oled';

export interface IoTComponentSpec {
  title: string;
  pins: string;
  desc: string;
  roleBadge: string;
}

export const IOT_COMPONENT_SPECS: Record<IoTComponentKey, IoTComponentSpec> = {
  esp32: {
    title: 'ESP32-WROOM-32 (Mikrokontroler Utama & Deep Sleep)',
    roleBadge: 'Kontroler Utama',
    pins: '3.3V Logic • ADC1 (12-bit) • SPI (VSPI) • I2C • Deep Sleep ~10 µA',
    desc: 'Membaca sinyal digital/analog dari DHT22, MQ-2/MQ-7, dan sensor kelembapan tanah, mengemas payload JSON telemetri, lalu mengirimkannya via modul LoRa SX1278 ke Gateway Posko.',
  },
  dht22: {
    title: 'DHT22 / AM2302 (Sensor Suhu & Kelembapan Udara)',
    roleBadge: 'Sensor Atmosfer',
    pins: 'VCC → 3.3V | DATA → GPIO4 (Pull-up 10kΩ) | GND → GND',
    desc: 'Mengukur suhu udara permukaan (°C) dan kelembapan udara relatif (RH %). Kelembapan udara rendah mempercepat pengeringan bahan bakar hutan dan risiko penyalaan api.',
  },
  mq2: {
    title: 'MQ-2 / MQ-7 (Sensor Gas Asap & Karbon Monoksida)',
    roleBadge: 'Sensor Gas',
    pins: 'VCC → 5V (Heater) | AOUT → Voltage Divider → GPIO34 (ADC1_CH6) | GND → GND',
    desc: 'Mendeteksi konsentrasi asap dan gas CO (ppm) melalui elemen pemanas internal. Nilai ≥ 180 ppm memicu status Asap Tinggi dan ≥ 350 ppm memicu status Kebakaran.',
  },
  soil: {
    title: 'Capacitive Soil Moisture Sensor v1.2 (Sensor Kelembapan Tanah)',
    roleBadge: 'Sensor Lahan',
    pins: 'VCC → 3.3V | AOUT → GPIO35 (ADC1_CH7) | GND → GND',
    desc: 'Mengukur kadar air tanah/lahan (%) secara kapasitif sehingga tahan korosi di medan hutan. Tanah sangat kering (≤ 25%) menandakan kerentanan tinggi terhadap kebakaran sabana.',
  },
  lora: {
    title: 'Modul LoRa SX1278 / Ra-02 433 MHz + Antena SMA',
    roleBadge: 'Transmisi Jarak Jauh',
    pins: 'NSS → GPIO5 | SCK → GPIO18 | MOSI → GPIO23 | MISO → GPIO19 | RST → GPIO14',
    desc: 'Mengirimkan paket telemetri berdaya rendah jarak jauh (hingga beberapa km di lereng gunung tanpa sinyal Wi-Fi/seluler) menuju LoRa Gateway di Pos Pendakian sebelum diteruskan via HTTP POST.',
  },
  solar: {
    title: 'Panel Surya Mini 5V + Modul TP4056 + Baterai Li-Ion 18650',
    roleBadge: 'Catu Daya Off-Grid',
    pins: 'Solar 5V → TP4056 IN+/IN- | Bat 3.7V → Step-Up 5V (MQ) & Regulator 3.3V (ESP32)',
    desc: 'Menyediakan pasokan listrik mandiri (off-grid) di titik pantau terpencil Tahura Raden Soerjo tanpa jaringan PLN, dipadukan dengan siklus Deep Sleep ESP32.',
  },
  oled: {
    title: 'OLED SSD1306 0.96" & Piezo Buzzer Alarm Lapangan',
    roleBadge: 'Display & Alarm Lokal',
    pins: 'OLED SDA → GPIO21 | SCL → GPIO22 | BUZZER → GPIO25 (Active 3.3V/5V)',
    desc: 'Menampilkan pembacaan telemetri langsung di casing node/posko dan membunyikan alarm lokal otomatis saat ambang batas kebakaran terlampaui.',
  },
};

interface IoTHardwareSchematicProps {
  selectedNodeCode: string;
  tempC: number;
  smokePpm: number;
  humidityPct: number;
  soilMoisturePct: number;
  activeComp: IoTComponentKey;
  onSelectComp: (comp: IoTComponentKey) => void;
  isTransmitting: boolean;
}

export const IoTHardwareSchematic: React.FC<IoTHardwareSchematicProps> = ({
  selectedNodeCode,
  tempC,
  smokePpm,
  humidityPct,
  soilMoisturePct,
  activeComp,
  onSelectComp,
  isTransmitting,
}) => {
  const isAlarm = tempC >= 50 || smokePpm >= 350;
  const isWarn = !isAlarm && (tempC >= 38 || smokePpm >= 180);
  const flowClass = isTransmitting ? 'iot-data-flow-fast' : 'iot-data-flow';

  const ringStroke = (key: IoTComponentKey, activeColor: string) =>
    activeComp === key ? activeColor : 'transparent';

  return (
    <div className="rounded-2xl bg-slate-950 p-3.5 border border-slate-800 overflow-x-auto shadow-inner">
      <svg
        viewBox="0 0 760 415"
        className="w-full h-auto min-w-[580px] select-none"
        role="img"
        aria-label="Skematik interaktif komponen perangkat keras node sensor IoT SiagaKarhutla"
      >
        <defs>
          {/* Subtle electronics workbench grid */}
          <pattern id="pcbGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#1e293b" strokeWidth="0.6" />
          </pattern>
          {/* Metallic shield gradient for ESP32 & LoRa */}
          <linearGradient id="metalShield" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#cbd5e1" />
            <stop offset="50%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
          {/* Solar panel blue gradient */}
          <linearGradient id="solarCell" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
          {/* Metallic mesh radial for MQ sensor */}
          <radialGradient id="mqMesh" cx="40%" cy="35%" r="60%">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="65%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#475569" />
          </radialGradient>
        </defs>

        {/* Background workbench */}
        <rect x="0" y="0" width="760" height="415" rx="14" fill="#020617" />
        <rect x="0" y="0" width="760" height="415" rx="14" fill="url(#pcbGrid)" opacity="0.65" />

        {/* === WIRING HARNESS (Color-coded Jumper Wires + Animated Signal Pulses) === */}
        {/* DHT22 -> ESP32 (GPIO4 DATA - Cyan) */}
        <path
          d="M 168 72 L 228 72 L 228 118 L 296 118"
          fill="none"
          stroke="#0284c7"
          strokeWidth="2.5"
          opacity="0.45"
        />
        <path
          d="M 168 72 L 228 72 L 228 118 L 296 118"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2.5"
          className={flowClass}
        />

        {/* MQ-2/7 -> ESP32 (GPIO34 ADC1 - Amber) */}
        <path
          d="M 168 188 L 296 188"
          fill="none"
          stroke="#b45309"
          strokeWidth="2.5"
          opacity="0.45"
        />
        <path
          d="M 168 188 L 296 188"
          fill="none"
          stroke="#fbbf24"
          strokeWidth="2.5"
          className={flowClass}
        />

        {/* Soil Moisture -> ESP32 (GPIO35 ADC1 - Emerald) */}
        <path
          d="M 168 320 L 228 320 L 228 228 L 296 228"
          fill="none"
          stroke="#047857"
          strokeWidth="2.5"
          opacity="0.45"
        />
        <path
          d="M 168 320 L 228 320 L 228 228 L 296 228"
          fill="none"
          stroke="#34d399"
          strokeWidth="2.5"
          className={flowClass}
        />

        {/* Solar + 18650 -> ESP32 (Power Rail 5V/3.3V Red & GND Slate) */}
        <path
          d="M 366 308 L 366 266"
          fill="none"
          stroke="#ef4444"
          strokeWidth="2.6"
        />
        <path
          d="M 384 308 L 384 266"
          fill="none"
          stroke="#64748b"
          strokeWidth="2.2"
          strokeDasharray="3 3"
        />

        {/* ESP32 -> LoRa SX1278 (SPI Bus - Violet) */}
        <path
          d="M 454 128 L 516 128 L 516 96 L 566 96"
          fill="none"
          stroke="#6d28d9"
          strokeWidth="2.5"
          opacity="0.5"
        />
        <path
          d="M 454 128 L 516 128 L 516 96 L 566 96"
          fill="none"
          stroke="#a78bfa"
          strokeWidth="2.5"
          className={flowClass}
        />

        {/* ESP32 -> OLED + Buzzer (I2C + GPIO25 - Orange/Teal) */}
        <path
          d="M 454 205 L 516 205 L 516 276 L 566 276"
          fill="none"
          stroke="#0f766e"
          strokeWidth="2.5"
          opacity="0.5"
        />
        <path
          d="M 454 205 L 516 205 L 516 276 L 566 276"
          fill="none"
          stroke="#2dd4bf"
          strokeWidth="2.5"
          className={flowClass}
        />

        {/* Wire Pin Labels */}
        <g fontFamily="monospace" fontSize="9.5">
          <rect x="176" y="54" width="72" height="15" rx="4" fill="#0f172a" stroke="#1e293b" />
          <text x="182" y="65" fill="#7dd3fc">GPIO4 DATA</text>

          <rect x="186" y="170" width="90" height="15" rx="4" fill="#0f172a" stroke="#1e293b" />
          <text x="192" y="181" fill="#fde68a">GPIO34 (ADC1)</text>

          <rect x="176" y="302" width="88" height="15" rx="4" fill="#0f172a" stroke="#1e293b" />
          <text x="182" y="313" fill="#6ee7b7">GPIO35 (ADC1)</text>

          <rect x="466" y="109" width="86" height="15" rx="4" fill="#0f172a" stroke="#1e293b" />
          <text x="472" y="120" fill="#c4b5fd">SPI (5/18/23)</text>

          <rect x="464" y="212" width="94" height="15" rx="4" fill="#0f172a" stroke="#1e293b" />
          <text x="470" y="223" fill="#5eead4">I2C + GPIO25</text>

          <text x="322" y="290" fill="#f87171" fontSize="9">5V/3.3V</text>
          <text x="392" y="290" fill="#94a3b8" fontSize="9">GND</text>
        </g>

        {/* === 1. DHT22 SENSOR (Realistic White Perforated Module) === */}
        <g className="cursor-pointer" onClick={() => onSelectComp('dht22')}>
          <rect
            x="20"
            y="22"
            width="148"
            height="100"
            rx="12"
            fill="#0f172a"
            stroke={activeComp === 'dht22' ? '#38bdf8' : '#334155'}
            strokeWidth={activeComp === 'dht22' ? '2.5' : '1.4'}
          />
          <rect
            x="16"
            y="18"
            width="156"
            height="108"
            rx="14"
            fill="none"
            stroke={ringStroke('dht22', '#38bdf8')}
            strokeWidth="1.2"
            opacity="0.5"
          />
          {/* White DHT22 casing */}
          <rect x="33" y="38" width="44" height="50" rx="4" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1" />
          <circle cx="55" cy="34" r="3" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2.5" />
          {/* Ventilation grid slots */}
          {[0, 1, 2, 3].map((row) =>
            [0, 1, 2, 3].map((col) => (
              <rect
                key={`dht-${row}-${col}`}
                x={39 + col * 8.5}
                y={46 + row * 8}
                width="5.5"
                height="5"
                rx="1"
                fill="#475569"
              />
            )),
          )}
          {/* 4 Metal pins */}
          {[0, 1, 2, 3].map((pin) => (
            <rect key={`dp-${pin}`} x={40 + pin * 9} y="88" width="2.4" height="12" fill="#cbd5e1" />
          ))}
          {/* Label & Live values */}
          <text x="86" y="47" fill="#ffffff" fontSize="11.5" fontWeight="bold">DHT22</text>
          <text x="86" y="61" fill="#94a3b8" fontSize="9">Suhu &amp; Udara</text>
          <rect x="85" y="69" width="74" height="36" rx="6" fill="#0c4a6e" opacity="0.85" />
          <text x="91" y="83" fill="#e0f2fe" fontSize="10" fontFamily="monospace" fontWeight="bold">
            {tempC.toFixed(1)}°C
          </text>
          <text x="91" y="98" fill="#7dd3fc" fontSize="9.5" fontFamily="monospace">
            RH {humidityPct}%
          </text>
        </g>

        {/* === 2. MQ-2 / MQ-7 GAS SENSOR (PCB + Metallic Mesh Dome) === */}
        <g className="cursor-pointer" onClick={() => onSelectComp('mq2')}>
          <rect
            x="20"
            y="138"
            width="148"
            height="100"
            rx="12"
            fill="#0f172a"
            stroke={activeComp === 'mq2' ? '#fbbf24' : '#334155'}
            strokeWidth={activeComp === 'mq2' ? '2.5' : '1.4'}
          />
          <rect
            x="16"
            y="134"
            width="156"
            height="108"
            rx="14"
            fill="none"
            stroke={ringStroke('mq2', '#fbbf24')}
            strokeWidth="1.2"
            opacity="0.5"
          />
          {/* Blue breakout PCB */}
          <rect x="31" y="156" width="48" height="62" rx="4" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="1" />
          {/* Stainless steel mesh dome */}
          <circle cx="55" cy="180" r="17" fill="url(#mqMesh)" stroke="#e2e8f0" strokeWidth="1.2" />
          <circle cx="55" cy="180" r="11" fill="none" stroke="#334155" strokeWidth="1" strokeDasharray="2 2" />
          <line x1="42" y1="180" x2="68" y2="180" stroke="#475569" strokeWidth="0.8" />
          <line x1="55" y1="167" x2="55" y2="193" stroke="#475569" strokeWidth="0.8" />
          {/* Potentiometer & Heater LED */}
          <rect x="37" y="203" width="10" height="9" rx="1.5" fill="#0ea5e9" />
          <circle cx="42" cy="207.5" r="2.5" fill="#e2e8f0" />
          <circle cx="68" cy="207" r="2.8" fill={smokePpm >= 180 ? '#ef4444' : '#22c55e'} />
          {/* Label & Live values */}
          <text x="86" y="164" fill="#ffffff" fontSize="11.5" fontWeight="bold">MQ-2 / MQ-7</text>
          <text x="86" y="178" fill="#94a3b8" fontSize="9">Asap &amp; Gas CO</text>
          <rect x="85" y="187" width="74" height="32" rx="6" fill="#78350f" opacity="0.9" />
          <text x="91" y="202" fill="#fef3c7" fontSize="10" fontFamily="monospace" fontWeight="bold">
            {smokePpm} ppm
          </text>
          <text x="91" y="214" fill="#fcd34d" fontSize="8.5" fontFamily="monospace">
            {smokePpm >= 350 ? 'KRITIS' : smokePpm >= 180 ? 'TINGGI' : 'NORMAL'}
          </text>
        </g>

        {/* === 3. CAPACITIVE SOIL MOISTURE SENSOR v1.2 === */}
        <g className="cursor-pointer" onClick={() => onSelectComp('soil')}>
          <rect
            x="20"
            y="256"
            width="148"
            height="136"
            rx="12"
            fill="#0f172a"
            stroke={activeComp === 'soil' ? '#34d399' : '#334155'}
            strokeWidth={activeComp === 'soil' ? '2.5' : '1.4'}
          />
          <rect
            x="16"
            y="252"
            width="156"
            height="144"
            rx="14"
            fill="none"
            stroke={ringStroke('soil', '#34d399')}
            strokeWidth="1.2"
            opacity="0.5"
          />
          {/* Black PCB Capacitive Probe */}
          <path
            d="M 38 272 L 70 272 L 70 366 L 54 380 L 38 366 Z"
            fill="#1e293b"
            stroke="#94a3b8"
            strokeWidth="1.2"
          />
          {/* Electronics top header */}
          <rect x="44" y="276" width="20" height="8" rx="1.5" fill="#e2e8f0" />
          <rect x="47" y="288" width="14" height="10" rx="1" fill="#0f172a" stroke="#64748b" strokeWidth="0.8" />
          {/* Soil immersion dashed line */}
          <line x1="39" y1="306" x2="69" y2="306" stroke="#f8fafc" strokeWidth="1" strokeDasharray="2 2" />
          {/* Gold capacitive sensing traces */}
          <rect x="44" y="313" width="6" height="50" rx="1.5" fill="#eab308" opacity="0.85" />
          <rect x="58" y="313" width="6" height="50" rx="1.5" fill="#eab308" opacity="0.85" />
          {/* Label & Live values */}
          <text x="82" y="282" fill="#ffffff" fontSize="11" fontWeight="bold">Soil Moisture</text>
          <text x="82" y="295" fill="#94a3b8" fontSize="8.8">Capacitive v1.2</text>
          <rect x="82" y="305" width="77" height="36" rx="6" fill="#064e3b" opacity="0.9" />
          <text x="88" y="320" fill="#d1fae5" fontSize="10.5" fontFamily="monospace" fontWeight="bold">
            Tanah {soilMoisturePct}%
          </text>
          <text x="88" y="334" fill="#6ee7b7" fontSize="8.5" fontFamily="monospace">
            {soilMoisturePct <= 25 ? 'SANGAT KERING' : soilMoisturePct <= 45 ? 'KERING' : 'LEMBAP'}
          </text>
          <text x="82" y="362" fill="#64748b" fontSize="8.5">Anti-korosi</text>
          <text x="82" y="374" fill="#64748b" fontSize="8.5">Analog ADC</text>
        </g>

        {/* === 4. ESP32-WROOM-32 DEVKIT (Center MCU Board) === */}
        <g className="cursor-pointer" onClick={() => onSelectComp('esp32')}>
          <rect
            x="296"
            y="62"
            width="158"
            height="204"
            rx="12"
            fill="#111827"
            stroke={activeComp === 'esp32' ? '#34d399' : '#475569'}
            strokeWidth={activeComp === 'esp32' ? '2.8' : '1.6'}
          />
          <rect
            x="291"
            y="57"
            width="168"
            height="214"
            rx="15"
            fill="none"
            stroke={ringStroke('esp32', '#34d399')}
            strokeWidth="1.2"
            opacity="0.5"
          />
          {/* Left & Right Gold Pin Headers */}
          {Array.from({ length: 12 }).map((_, i) => (
            <g key={`pin-${i}`}>
              <rect x="303" y={82 + i * 13} width="8" height="6" rx="1" fill="#eab308" />
              <circle cx="307" cy={85 + i * 13} r="1.5" fill="#111827" />
              <rect x="439" y={82 + i * 13} width="8" height="6" rx="1" fill="#eab308" />
              <circle cx="443" cy={85 + i * 13} r="1.5" fill="#111827" />
            </g>
          ))}
          {/* PCB Meander Wi-Fi Antenna at top */}
          <path
            d="M 336 74 L 346 74 L 346 68 L 356 68 L 356 76 L 366 76 L 366 68 L 376 68 L 376 76 L 386 76 L 386 68 L 396 68 L 396 74 L 414 74"
            fill="none"
            stroke="#eab308"
            strokeWidth="2"
          />
          {/* Metallic RF Shield */}
          <rect
            x="325"
            y="84"
            width="100"
            height="86"
            rx="5"
            fill="url(#metalShield)"
            stroke="#e2e8f0"
            strokeWidth="1.2"
          />
          <text x="375" y="114" textAnchor="middle" fill="#0f172a" fontSize="11" fontWeight="bold" fontFamily="monospace">
            ESP-WROOM
          </text>
          <text x="375" y="130" textAnchor="middle" fill="#1e293b" fontSize="10" fontWeight="bold" fontFamily="monospace">
            ESP32-32D
          </text>
          <text x="375" y="148" textAnchor="middle" fill="#334155" fontSize="8.5" fontFamily="monospace">
            Node: {selectedNodeCode}
          </text>
          <rect x="339" y="155" width="72" height="10" rx="3" fill="#0f172a" opacity="0.25" />

          {/* EN & BOOT Tactile Buttons */}
          <rect x="328" y="218" width="16" height="12" rx="2" fill="#475569" stroke="#cbd5e1" strokeWidth="0.8" />
          <circle cx="336" cy="224" r="3" fill="#0f172a" />
          <text x="336" y="240" textAnchor="middle" fill="#94a3b8" fontSize="7.5" fontFamily="monospace">EN</text>

          <rect x="406" y="218" width="16" height="12" rx="2" fill="#475569" stroke="#cbd5e1" strokeWidth="0.8" />
          <circle cx="414" cy="224" r="3" fill="#0f172a" />
          <text x="414" y="240" textAnchor="middle" fill="#94a3b8" fontSize="7.5" fontFamily="monospace">BOOT</text>

          {/* Power LED (Red) & TX LED (Blue) */}
          <circle cx="338" cy="196" r="3.5" fill="#ef4444" />
          <text x="346" y="199" fill="#94a3b8" fontSize="8" fontFamily="monospace">PWR</text>
          <circle
            cx="392"
            cy="196"
            r="3.5"
            fill={isTransmitting ? '#38bdf8' : '#1d4ed8'}
            className={isTransmitting ? 'animate-ping' : ''}
          />
          <circle cx="392" cy="196" r="3.5" fill={isTransmitting ? '#7dd3fc' : '#3b82f6'} />
          <text x="400" y="199" fill="#7dd3fc" fontSize="8" fontFamily="monospace">TX</text>

          {/* USB-C / Micro-USB Port */}
          <rect x="357" y="248" width="36" height="16" rx="3" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1" />
          <rect x="364" y="254" width="22" height="5" rx="1.5" fill="#1e293b" />
        </g>

        {/* === 5. SOLAR PANEL 5V + TP4056 + 18650 BATTERY (Bottom Center) === */}
        <g className="cursor-pointer" onClick={() => onSelectComp('solar')}>
          <rect
            x="270"
            y="308"
            width="210"
            height="84"
            rx="12"
            fill="#0f172a"
            stroke={activeComp === 'solar' ? '#facc15' : '#334155'}
            strokeWidth={activeComp === 'solar' ? '2.5' : '1.4'}
          />
          <rect
            x="266"
            y="304"
            width="218"
            height="92"
            rx="14"
            fill="none"
            stroke={ringStroke('solar', '#facc15')}
            strokeWidth="1.2"
            opacity="0.5"
          />
          {/* Mini Solar Panel */}
          <rect x="284" y="322" width="66" height="44" rx="3" fill="url(#solarCell)" stroke="#60a5fa" strokeWidth="1.2" />
          <line x1="306" y1="322" x2="306" y2="366" stroke="#38bdf8" strokeWidth="0.7" opacity="0.65" />
          <line x1="328" y1="322" x2="328" y2="366" stroke="#38bdf8" strokeWidth="0.7" opacity="0.65" />
          <line x1="284" y1="337" x2="350" y2="337" stroke="#38bdf8" strokeWidth="0.7" opacity="0.65" />
          <line x1="284" y1="352" x2="350" y2="352" stroke="#38bdf8" strokeWidth="0.7" opacity="0.65" />
          <text x="317" y="379" textAnchor="middle" fill="#93c5fd" fontSize="8.5" fontFamily="monospace">Solar 5V</text>

          {/* 18650 Li-Ion Cylindrical Battery */}
          <rect x="364" y="326" width="96" height="26" rx="5" fill="#059669" stroke="#34d399" strokeWidth="1" />
          <rect x="460" y="333" width="5" height="12" rx="1.5" fill="#cbd5e1" />
          <text x="412" y="342" textAnchor="middle" fill="#ecfdf5" fontSize="9.5" fontWeight="bold" fontFamily="monospace">
            18650 3.7V
          </text>
          <text x="364" y="366" fill="#fde047" fontSize="9" fontWeight="bold">Catu Daya Off-Grid</text>
          <text x="364" y="379" fill="#94a3b8" fontSize="8.5">TP4056 + Regulator</text>
        </g>

        {/* === 6. LORA SX1278 (Ra-02) + 433MHz ANTENNA (Top Right) === */}
        <g className="cursor-pointer" onClick={() => onSelectComp('lora')}>
          <rect
            x="566"
            y="22"
            width="174"
            height="148"
            rx="12"
            fill="#0f172a"
            stroke={activeComp === 'lora' ? '#a78bfa' : '#334155'}
            strokeWidth={activeComp === 'lora' ? '2.5' : '1.4'}
          />
          <rect
            x="562"
            y="18"
            width="182"
            height="156"
            rx="14"
            fill="none"
            stroke={ringStroke('lora', '#a78bfa')}
            strokeWidth="1.2"
            opacity="0.5"
          />
          {/* Ra-02 LoRa Module PCB */}
          <rect x="582" y="66" width="58" height="60" rx="4" fill="#065f46" stroke="#34d399" strokeWidth="1" />
          <rect x="590" y="74" width="42" height="44" rx="3" fill="url(#metalShield)" />
          <text x="611" y="94" textAnchor="middle" fill="#0f172a" fontSize="8.5" fontWeight="bold" fontFamily="monospace">
            Ra-02
          </text>
          <text x="611" y="106" textAnchor="middle" fill="#1e293b" fontSize="7.5" fontFamily="monospace">
            SX1278
          </text>

          {/* SMA Connector & Vertical 433MHz Antenna */}
          <rect x="640" y="78" width="12" height="10" rx="1" fill="#eab308" />
          <rect x="652" y="34" width="8" height="58" rx="4" fill="#334155" stroke="#94a3b8" strokeWidth="1" />
          <circle cx="656" cy="36" r="3" fill="#a78bfa" />

          {/* Animated RF Waves */}
          <path
            d="M 670 46 Q 680 56 670 66"
            fill="none"
            stroke="#c4b5fd"
            strokeWidth="2"
            strokeLinecap="round"
            className="iot-lora-wave"
          />
          <path
            d="M 679 39 Q 693 56 679 73"
            fill="none"
            stroke="#a78bfa"
            strokeWidth="2"
            strokeLinecap="round"
            className="iot-lora-wave"
            style={{ animationDelay: '0.35s' }}
          />
          <path
            d="M 688 32 Q 706 56 688 80"
            fill="none"
            stroke="#7c3aed"
            strokeWidth="1.8"
            strokeLinecap="round"
            className="iot-lora-wave"
            style={{ animationDelay: '0.7s' }}
          />

          <text x="582" y="45" fill="#ffffff" fontSize="11.5" fontWeight="bold">LoRa SX1278</text>
          <text x="582" y="143" fill="#c4b5fd" fontSize="9" fontFamily="monospace">
            433 MHz → Gateway Posko
          </text>
          <text x="582" y="157" fill="#94a3b8" fontSize="8.5">
            {isTransmitting ? 'Mengirim paket RF...' : 'HTTP POST via Posko'}
          </text>
        </g>

        {/* === 7. OLED SSD1306 + PIEZO BUZZER (Bottom Right) === */}
        <g className="cursor-pointer" onClick={() => onSelectComp('oled')}>
          <rect
            x="566"
            y="196"
            width="174"
            height="196"
            rx="12"
            fill="#0f172a"
            stroke={activeComp === 'oled' ? '#fb923c' : '#334155'}
            strokeWidth={activeComp === 'oled' ? '2.5' : '1.4'}
          />
          <rect
            x="562"
            y="192"
            width="182"
            height="204"
            rx="14"
            fill="none"
            stroke={ringStroke('oled', '#fb923c')}
            strokeWidth="1.2"
            opacity="0.5"
          />
          <text x="580" y="218" fill="#ffffff" fontSize="11.5" fontWeight="bold">OLED &amp; Buzzer</text>

          {/* SSD1306 Blue PCB + Black OLED Screen */}
          <rect x="580" y="228" width="146" height="78" rx="5" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="1" />
          {/* 4 Mounting holes */}
          <circle cx="586" cy="234" r="2.2" fill="#eab308" />
          <circle cx="720" cy="234" r="2.2" fill="#eab308" />
          <circle cx="586" cy="300" r="2.2" fill="#eab308" />
          <circle cx="720" cy="300" r="2.2" fill="#eab308" />
          {/* Live OLED Display Glass */}
          <rect x="590" y="238" width="126" height="58" rx="3" fill="#020617" stroke="#334155" strokeWidth="1" />
          {/* Top yellow OLED pixel band */}
          <text x="596" y="250" fill="#fde047" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
            {selectedNodeCode} | {isAlarm ? 'DARURAT!' : isWarn ? 'WASPADA' : 'AMAN'}
          </text>
          <line x1="594" y1="254" x2="712" y2="254" stroke="#1e293b" strokeWidth="1" />
          {/* Cyan OLED pixel data */}
          <text x="596" y="267" fill="#38bdf8" fontSize="8.8" fontFamily="monospace">
            T:{tempC.toFixed(1)}C  CO:{smokePpm}
          </text>
          <text x="596" y="280" fill="#38bdf8" fontSize="8.8" fontFamily="monospace">
            RH:{humidityPct}%  SM:{soilMoisturePct}%
          </text>
          <text x="596" y="291" fill="#6ee7b7" fontSize="7.5" fontFamily="monospace">
            LoRa: OK  BAT: 92%
          </text>

          {/* Piezo Buzzer Cylinder */}
          <g transform="translate(616, 348)">
            {isAlarm && (
              <>
                <circle cx="0" cy="0" r="21" fill="none" stroke="#ef4444" strokeWidth="2" className="iot-buzzer-ripple" />
                <circle
                  cx="0"
                  cy="0"
                  r="21"
                  fill="none"
                  stroke="#f97316"
                  strokeWidth="1.5"
                  className="iot-buzzer-ripple"
                  style={{ animationDelay: '0.55s' }}
                />
              </>
            )}
            <circle cx="0" cy="0" r="20" fill="#1e293b" stroke={isAlarm ? '#ef4444' : '#64748b'} strokeWidth="2" />
            <circle cx="0" cy="0" r="6" fill="#020617" stroke="#475569" strokeWidth="1" />
            <text x="9" y="-6" fill="#cbd5e1" fontSize="9" fontWeight="bold">+</text>
          </g>
          <text x="646" y="341" fill="#e2e8f0" fontSize="10" fontWeight="bold">Piezo Buzzer</text>
          <text
            x="646"
            y="356"
            fill={isAlarm ? '#f87171' : '#94a3b8'}
            fontSize="9.5"
            fontFamily="monospace"
            fontWeight="bold"
          >
            {isAlarm ? 'ALARM ON!' : 'STANDBY'}
          </text>
          <text x="646" y="370" fill="#64748b" fontSize="8.5">Alarm Lokal</text>
        </g>
      </svg>
    </div>
  );
};
