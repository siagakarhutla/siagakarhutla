import React from 'react';

export type IoTComponentKey =
  | 'esp32'
  | 'dht22'
  | 'mq2'
  | 'soil'
  | 'lora'
  | 'solar'
  | 'oled'
  | 'buzzer';

export interface PinConnection {
  from: string;
  to: string;
  signal: string;
  colorClass: string;
}

export interface IoTComponentSpec {
  title: string;
  roleBadge: string;
  pins: string;
  desc: string;
  connections: PinConnection[];
}

export const IOT_COMPONENT_SPECS: Record<IoTComponentKey, IoTComponentSpec> = {
  esp32: {
    title: 'ESP32 DevKit V1 (30-Pin ESP-WROOM-32)',
    roleBadge: 'Kontroler Utama',
    pins: '3.3V Logic • ADC1 (D34, D35) • VSPI (D5, D18, D19, D23) • I2C (D21, D22) • Deep Sleep',
    desc: 'Mikrokontroler utama yang membaca seluruh sensor secara periodik, mengemas payload JSON telemetri, mengirimkannya melalui modul LoRa SX1278 ke Gateway Posko, serta mengendalikan OLED dan Buzzer lokal.',
    connections: [
      { from: 'ESP32 VIN', to: 'Rel +5V (TP4056)', signal: 'Daya 5V', colorClass: 'bg-red-100 text-red-800 border-red-300' },
      { from: 'ESP32 3V3', to: 'Rel +3.3V', signal: 'Out 3.3V', colorClass: 'bg-orange-100 text-orange-800 border-orange-300' },
      { from: 'ESP32 GND', to: 'Rel GND', signal: 'Ground', colorClass: 'bg-slate-200 text-slate-800 border-slate-400' },
      { from: 'D34 / D35', to: 'MQ-2 & Soil AOUT', signal: 'ADC1 Analog', colorClass: 'bg-amber-100 text-amber-800 border-amber-300' },
      { from: 'D23/19/18/5/15', to: 'LoRa SX1278', signal: 'Bus SPI', colorClass: 'bg-violet-100 text-violet-800 border-violet-300' },
      { from: 'D21 / D22', to: 'OLED SSD1306', signal: 'Bus I2C', colorClass: 'bg-cyan-100 text-cyan-800 border-cyan-300' },
    ],
  },
  dht22: {
    title: 'DHT22 / AM2302 (Sensor Suhu & Kelembapan Udara)',
    roleBadge: 'Sensor Atmosfer',
    pins: 'VCC → Rel +3.3V | DATA → ESP32 D4 (Pull-up 10kΩ) | GND → Rel GND',
    desc: 'Mengukur suhu udara permukaan (°C) dan kelembapan udara relatif (RH %) melalui protokol single-wire digital pada pin D4 (GPIO4).',
    connections: [
      { from: 'DHT22 DATA', to: 'ESP32 D4 (GPIO4)', signal: '1-Wire + 10kΩ', colorClass: 'bg-sky-100 text-sky-800 border-sky-300' },
      { from: 'DHT22 VCC', to: 'Rel +3.3V', signal: 'Daya 3.3V', colorClass: 'bg-orange-100 text-orange-800 border-orange-300' },
      { from: 'DHT22 GND', to: 'Rel GND', signal: 'Ground', colorClass: 'bg-slate-200 text-slate-800 border-slate-400' },
    ],
  },
  mq2: {
    title: 'MQ-2 / MQ-7 (Sensor Gas Asap & Karbon Monoksida)',
    roleBadge: 'Sensor Gas',
    pins: 'VCC → Rel +5V (Heater) | AOUT → Voltage Divider (10kΩ/20kΩ) → ESP32 D34 | GND → Rel GND',
    desc: 'Mendeteksi konsentrasi asap dan gas CO (ppm). Tegangan analog AOUT (0–5V) diturunkan melalui pembagi tegangan ke batas aman 3.3V sebelum masuk pin ADC1 D34.',
    connections: [
      { from: 'MQ-2 AOUT', to: 'ESP32 D34 (ADC1_CH6)', signal: 'Analog via R1/R2', colorClass: 'bg-amber-100 text-amber-800 border-amber-300' },
      { from: 'MQ-2 VCC', to: 'Rel +5V', signal: 'Heater 5V', colorClass: 'bg-red-100 text-red-800 border-red-300' },
      { from: 'MQ-2 GND', to: 'Rel GND', signal: 'Ground', colorClass: 'bg-slate-200 text-slate-800 border-slate-400' },
    ],
  },
  soil: {
    title: 'Capacitive Soil Moisture Sensor v1.2 (Kelembapan Tanah)',
    roleBadge: 'Sensor Lahan',
    pins: 'VCC → Rel +3.3V | AOUT → ESP32 D35 (ADC1_CH7) | GND → Rel GND',
    desc: 'Mengukur kadar air tanah (%) secara kapasitif sehingga tahan korosi di lahan hutan. Output analog 0–3.3V langsung dibaca oleh pin ADC1 D35.',
    connections: [
      { from: 'Soil AOUT', to: 'ESP32 D35 (ADC1_CH7)', signal: 'Analog 3.3V', colorClass: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
      { from: 'Soil VCC', to: 'Rel +3.3V', signal: 'Daya 3.3V', colorClass: 'bg-orange-100 text-orange-800 border-orange-300' },
      { from: 'Soil GND', to: 'Rel GND', signal: 'Ground', colorClass: 'bg-slate-200 text-slate-800 border-slate-400' },
    ],
  },
  lora: {
    title: 'Modul LoRa SX1278 / Ra-02 433 MHz + Antena SMA',
    roleBadge: 'Transmisi Jarak Jauh',
    pins: 'MOSI → D23 | MISO → D19 | SCK → D18 | NSS → D5 | RST → D15 | VCC → 3.3V',
    desc: 'Dirancang untuk menghubungkan titik lereng gunung ke LoRa Gateway di Pos Pendakian melalui bus VSPI ESP32 pada frekuensi 433 MHz tanpa bergantung pada sinyal Wi-Fi/seluler.',
    connections: [
      { from: 'LoRa MOSI', to: 'ESP32 D23', signal: 'SPI MOSI', colorClass: 'bg-violet-100 text-violet-800 border-violet-300' },
      { from: 'LoRa MISO', to: 'ESP32 D19', signal: 'SPI MISO', colorClass: 'bg-indigo-100 text-indigo-800 border-indigo-300' },
      { from: 'LoRa SCK', to: 'ESP32 D18', signal: 'SPI Clock', colorClass: 'bg-purple-100 text-purple-800 border-purple-300' },
      { from: 'LoRa NSS', to: 'ESP32 D5', signal: 'Chip Select', colorClass: 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-300' },
      { from: 'LoRa RST', to: 'ESP32 D15', signal: 'Reset', colorClass: 'bg-pink-100 text-pink-800 border-pink-300' },
      { from: 'LoRa VCC/GND', to: 'Rel +3.3V / GND', signal: 'Daya 3.3V', colorClass: 'bg-orange-100 text-orange-800 border-orange-300' },
    ],
  },
  oled: {
    title: 'OLED SSD1306 0.96" (Display Telemetri I2C)',
    roleBadge: 'Display Lokal',
    pins: 'SCL → ESP32 D22 | SDA → ESP32 D21 | VCC → Rel +3.3V | GND → Rel GND',
    desc: 'Menampilkan simulasi pembacaan suhu, asap/CO, kelembapan udara, kelembapan tanah, dan status darurat secara langsung pada boks perangkat melalui bus I2C.',
    connections: [
      { from: 'OLED SCL', to: 'ESP32 D22 (I2C SCL)', signal: 'I2C Clock', colorClass: 'bg-teal-100 text-teal-800 border-teal-300' },
      { from: 'OLED SDA', to: 'ESP32 D21 (I2C SDA)', signal: 'I2C Data', colorClass: 'bg-cyan-100 text-cyan-800 border-cyan-300' },
      { from: 'OLED VCC', to: 'Rel +3.3V', signal: 'Daya 3.3V', colorClass: 'bg-orange-100 text-orange-800 border-orange-300' },
      { from: 'OLED GND', to: 'Rel GND', signal: 'Ground', colorClass: 'bg-slate-200 text-slate-800 border-slate-400' },
    ],
  },
  buzzer: {
    title: 'Active Piezo Buzzer (Alarm Darurat Lapangan)',
    roleBadge: 'Alarm Lokal',
    pins: 'Pin (+) → ESP32 D25 (GPIO25) | Pin (-) → Rel GND',
    desc: 'Mensimulasikan bunyi sirine lokal otomatis saat ESP32 mendeteksi kondisi kebakaran (suhu ≥ 50°C atau asap ≥ 350 ppm) sebagai peringatan bagi pendaki dan Regu TRC sekitar.',
    connections: [
      { from: 'Buzzer (+)', to: 'ESP32 D25 (GPIO25)', signal: 'Digital OUT', colorClass: 'bg-orange-100 text-orange-800 border-orange-300' },
      { from: 'Buzzer (-)', to: 'Rel GND', signal: 'Ground', colorClass: 'bg-slate-200 text-slate-800 border-slate-400' },
    ],
  },
  solar: {
    title: 'Panel Surya 5V + TP4056 + Baterai Li-Ion 18650 (Boost 5V)',
    roleBadge: 'Catu Daya Off-Grid',
    pins: 'Solar 5V → TP4056 → 18650 (3.7V) → Boost 5V → Rel +5V & ESP32 VIN',
    desc: 'Dirancang untuk menyuplai daya mandiri di lereng Gunung Arjuno–Welirang tanpa jaringan PLN. Rel +5V memasok VIN ESP32 dan heater MQ-2/7, sedangkan regulator 3.3V ESP32 menyuplai Rel +3.3V.',
    connections: [
      { from: 'Boost OUT+', to: 'Rel +5V → ESP32 VIN', signal: 'Bus +5V', colorClass: 'bg-red-100 text-red-800 border-red-300' },
      { from: 'Boost OUT-', to: 'Rel GND → ESP32 GND', signal: 'Bus GND', colorClass: 'bg-slate-200 text-slate-800 border-slate-400' },
    ],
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
  showPowerRails: boolean;
}

// Standard 30-pin ESP32 DevKit V1 physical pinout
const ESP32_LEFT_PINS = [
  'EN',
  'VP',
  'VN',
  'D34',
  'D35',
  'D32',
  'D33',
  'D25',
  'D26',
  'D27',
  'D14',
  'D12',
  'D13',
  'GND',
  'VIN',
] as const;

const ESP32_RIGHT_PINS = [
  'D23',
  'D22',
  'TX0',
  'RX0',
  'D21',
  'D19',
  'D18',
  'D5',
  'TX2',
  'RX2',
  'D4',
  'D2',
  'D15',
  'GND',
  '3V3',
] as const;

const PIN_START_Y = 66;
const PIN_STEP = 21;
const leftPinY = (idx: number) => PIN_START_Y + idx * PIN_STEP;
const rightPinY = (idx: number) => PIN_START_Y + idx * PIN_STEP;

// Breadboard-style power rail Y coordinates at bottom
const RAIL_5V_Y = 432;
const RAIL_3V3_Y = 450;
const RAIL_GND_Y = 468;

interface WireSpec {
  id: string;
  d: string;
  color: string;
  owner: IoTComponentKey;
  isPower?: boolean;
  animated?: boolean;
  endpoints: Array<[number, number]>;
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
  showPowerRails,
}) => {
  const isAlarm = tempC >= 50 || smokePpm >= 350;
  const isWarn = !isAlarm && (tempC >= 38 || smokePpm >= 180);
  const flowClass = isTransmitting ? 'iot-data-flow-fast' : 'iot-data-flow';

  // Exact ESP32 pin pad coordinates
  const L_X = 334;
  const R_X = 486;

  // All pin-to-pin wires with exact orthogonal Manhattan routing
  const wires: WireSpec[] = [
    // --- SIGNAL WIRES (LEFT SIDE -> ESP32 LEFT HEADER) ---
    // MQ-2 AOUT (158, 102) -> Voltage Divider -> ESP32 D34 (idx 3, y=129)
    {
      id: 'mq2-aout',
      d: `M 158 102 L 246 102 L 246 ${leftPinY(3)} L ${L_X} ${leftPinY(3)}`,
      color: '#fbbf24',
      owner: 'mq2',
      animated: true,
      endpoints: [
        [158, 102],
        [L_X, leftPinY(3)],
      ],
    },
    // Soil Moisture AOUT (168, 180) -> ESP32 D35 (idx 4, y=150)
    {
      id: 'soil-aout',
      d: `M 168 180 L 266 180 L 266 ${leftPinY(4)} L ${L_X} ${leftPinY(4)}`,
      color: '#34d399',
      owner: 'soil',
      animated: true,
      endpoints: [
        [168, 180],
        [L_X, leftPinY(4)],
      ],
    },
    // Buzzer + (146, 286) -> ESP32 D25 (idx 7, y=213)
    {
      id: 'buzzer-sig',
      d: `M 146 286 L 284 286 L 284 ${leftPinY(7)} L ${L_X} ${leftPinY(7)}`,
      color: '#fb923c',
      owner: 'buzzer',
      animated: isAlarm,
      endpoints: [
        [146, 286],
        [L_X, leftPinY(7)],
      ],
    },

    // --- SIGNAL WIRES (ESP32 RIGHT HEADER -> RIGHT MODULES) ---
    // ESP32 D23 (idx 0, y=66) -> LoRa MOSI (632, 56)
    {
      id: 'lora-mosi',
      d: `M ${R_X} ${rightPinY(0)} L 522 ${rightPinY(0)} L 522 56 L 632 56`,
      color: '#a78bfa',
      owner: 'lora',
      animated: true,
      endpoints: [
        [R_X, rightPinY(0)],
        [632, 56],
      ],
    },
    // ESP32 D19 (idx 5, y=171) -> LoRa MISO (632, 74)
    {
      id: 'lora-miso',
      d: `M ${R_X} ${rightPinY(5)} L 558 ${rightPinY(5)} L 558 74 L 632 74`,
      color: '#818cf8',
      owner: 'lora',
      animated: true,
      endpoints: [
        [R_X, rightPinY(5)],
        [632, 74],
      ],
    },
    // ESP32 D18 (idx 6, y=192) -> LoRa SCK (632, 92)
    {
      id: 'lora-sck',
      d: `M ${R_X} ${rightPinY(6)} L 570 ${rightPinY(6)} L 570 92 L 632 92`,
      color: '#c084fc',
      owner: 'lora',
      animated: true,
      endpoints: [
        [R_X, rightPinY(6)],
        [632, 92],
      ],
    },
    // ESP32 D5 (idx 7, y=213) -> LoRa NSS (632, 110)
    {
      id: 'lora-nss',
      d: `M ${R_X} ${rightPinY(7)} L 582 ${rightPinY(7)} L 582 110 L 632 110`,
      color: '#e879f9',
      owner: 'lora',
      animated: true,
      endpoints: [
        [R_X, rightPinY(7)],
        [632, 110],
      ],
    },
    // ESP32 D15 (idx 12, y=318) -> LoRa RST (632, 128)
    {
      id: 'lora-rst',
      d: `M ${R_X} ${rightPinY(12)} L 606 ${rightPinY(12)} L 606 128 L 632 128`,
      color: '#f472b6',
      owner: 'lora',
      endpoints: [
        [R_X, rightPinY(12)],
        [632, 128],
      ],
    },
    // ESP32 D22 (idx 1, y=87) -> OLED SCL (632, 224)
    {
      id: 'oled-scl',
      d: `M ${R_X} ${rightPinY(1)} L 534 ${rightPinY(1)} L 534 224 L 632 224`,
      color: '#2dd4bf',
      owner: 'oled',
      animated: true,
      endpoints: [
        [R_X, rightPinY(1)],
        [632, 224],
      ],
    },
    // ESP32 D21 (idx 4, y=150) -> OLED SDA (632, 242)
    {
      id: 'oled-sda',
      d: `M ${R_X} ${rightPinY(4)} L 546 ${rightPinY(4)} L 546 242 L 632 242`,
      color: '#22d3ee',
      owner: 'oled',
      animated: true,
      endpoints: [
        [R_X, rightPinY(4)],
        [632, 242],
      ],
    },
    // ESP32 D4 (idx 10, y=276) -> DHT22 DATA (644, 352)
    {
      id: 'dht22-data',
      d: `M ${R_X} ${rightPinY(10)} L 594 ${rightPinY(10)} L 594 352 L 644 352`,
      color: '#38bdf8',
      owner: 'dht22',
      animated: true,
      endpoints: [
        [R_X, rightPinY(10)],
        [644, 352],
      ],
    },

    // --- POWER & GROUND WIRES (TO BOTTOM BREADBOARD RAILS) ---
    // Solar/Boost +5V (236, 368) -> +5V Rail
    {
      id: 'solar-5v',
      d: `M 236 368 L 258 368 L 258 ${RAIL_5V_Y}`,
      color: '#ef4444',
      owner: 'solar',
      isPower: true,
      endpoints: [
        [236, 368],
        [258, RAIL_5V_Y],
      ],
    },
    // Solar/Boost GND (236, 386) -> GND Rail
    {
      id: 'solar-gnd',
      d: `M 236 386 L 248 386 L 248 ${RAIL_GND_Y}`,
      color: '#64748b',
      owner: 'solar',
      isPower: true,
      endpoints: [
        [236, 386],
        [248, RAIL_GND_Y],
      ],
    },
    // ESP32 VIN (idx 14, y=360) -> +5V Rail
    {
      id: 'esp32-vin',
      d: `M ${L_X} ${leftPinY(14)} L 302 ${leftPinY(14)} L 302 ${RAIL_5V_Y}`,
      color: '#ef4444',
      owner: 'esp32',
      isPower: true,
      endpoints: [
        [L_X, leftPinY(14)],
        [302, RAIL_5V_Y],
      ],
    },
    // ESP32 Left GND (idx 13, y=339) -> GND Rail
    {
      id: 'esp32-lgnd',
      d: `M ${L_X} ${leftPinY(13)} L 292 ${leftPinY(13)} L 292 ${RAIL_GND_Y}`,
      color: '#64748b',
      owner: 'esp32',
      isPower: true,
      endpoints: [
        [L_X, leftPinY(13)],
        [292, RAIL_GND_Y],
      ],
    },
    // ESP32 3V3 (idx 14, y=360) -> +3.3V Rail
    {
      id: 'esp32-3v3',
      d: `M ${R_X} ${rightPinY(14)} L 516 ${rightPinY(14)} L 516 ${RAIL_3V3_Y}`,
      color: '#f97316',
      owner: 'esp32',
      isPower: true,
      endpoints: [
        [R_X, rightPinY(14)],
        [516, RAIL_3V3_Y],
      ],
    },
    // ESP32 Right GND (idx 13, y=339) -> GND Rail
    {
      id: 'esp32-rgnd',
      d: `M ${R_X} ${rightPinY(13)} L 528 ${rightPinY(13)} L 528 ${RAIL_GND_Y}`,
      color: '#64748b',
      owner: 'esp32',
      isPower: true,
      endpoints: [
        [R_X, rightPinY(13)],
        [528, RAIL_GND_Y],
      ],
    },
    // MQ-2 VCC (158, 54) -> +5V Rail
    {
      id: 'mq2-vcc',
      d: `M 158 54 L 194 54 L 194 ${RAIL_5V_Y}`,
      color: '#ef4444',
      owner: 'mq2',
      isPower: true,
      endpoints: [
        [158, 54],
        [194, RAIL_5V_Y],
      ],
    },
    // MQ-2 GND (158, 70) -> GND Rail
    {
      id: 'mq2-gnd',
      d: `M 158 70 L 184 70 L 184 ${RAIL_GND_Y}`,
      color: '#64748b',
      owner: 'mq2',
      isPower: true,
      endpoints: [
        [158, 70],
        [184, RAIL_GND_Y],
      ],
    },
    // Soil VCC (168, 196) -> +3.3V Rail
    {
      id: 'soil-vcc',
      d: `M 168 196 L 210 196 L 210 ${RAIL_3V3_Y}`,
      color: '#f97316',
      owner: 'soil',
      isPower: true,
      endpoints: [
        [168, 196],
        [210, RAIL_3V3_Y],
      ],
    },
    // Soil GND (168, 212) -> GND Rail
    {
      id: 'soil-gnd',
      d: `M 168 212 L 222 212 L 222 ${RAIL_GND_Y}`,
      color: '#64748b',
      owner: 'soil',
      isPower: true,
      endpoints: [
        [168, 212],
        [222, RAIL_GND_Y],
      ],
    },
    // Buzzer - (146, 304) -> GND Rail
    {
      id: 'buzzer-gnd',
      d: `M 146 304 L 170 304 L 170 ${RAIL_GND_Y}`,
      color: '#64748b',
      owner: 'buzzer',
      isPower: true,
      endpoints: [
        [146, 304],
        [170, RAIL_GND_Y],
      ],
    },
    // LoRa VCC (632, 146) -> +3.3V Rail (routed cleanly via right outer power lane)
    {
      id: 'lora-vcc',
      d: `M 632 146 L 616 146 L 616 184 L 788 184 L 788 ${RAIL_3V3_Y}`,
      color: '#f97316',
      owner: 'lora',
      isPower: true,
      endpoints: [
        [632, 146],
        [788, RAIL_3V3_Y],
      ],
    },
    // LoRa GND (632, 164) -> GND Rail
    {
      id: 'lora-gnd',
      d: `M 632 164 L 622 164 L 622 192 L 798 192 L 798 ${RAIL_GND_Y}`,
      color: '#64748b',
      owner: 'lora',
      isPower: true,
      endpoints: [
        [632, 164],
        [798, RAIL_GND_Y],
      ],
    },
    // OLED VCC (632, 260) -> +3.3V Rail
    {
      id: 'oled-vcc',
      d: `M 632 260 L 618 260 L 618 ${RAIL_3V3_Y}`,
      color: '#f97316',
      owner: 'oled',
      isPower: true,
      endpoints: [
        [632, 260],
        [618, RAIL_3V3_Y],
      ],
    },
    // OLED GND (632, 278) -> GND Rail
    {
      id: 'oled-gnd',
      d: `M 632 278 L 626 278 L 626 ${RAIL_GND_Y}`,
      color: '#64748b',
      owner: 'oled',
      isPower: true,
      endpoints: [
        [632, 278],
        [626, RAIL_GND_Y],
      ],
    },
    // DHT22 VCC (644, 336) -> +3.3V Rail
    {
      id: 'dht22-vcc',
      d: `M 644 336 L 634 336 L 634 ${RAIL_3V3_Y}`,
      color: '#f97316',
      owner: 'dht22',
      isPower: true,
      endpoints: [
        [644, 336],
        [634, RAIL_3V3_Y],
      ],
    },
    // DHT22 GND (644, 384) -> GND Rail
    {
      id: 'dht22-gnd',
      d: `M 644 384 L 640 384 L 640 ${RAIL_GND_Y}`,
      color: '#64748b',
      owner: 'dht22',
      isPower: true,
      endpoints: [
        [644, 384],
        [640, RAIL_GND_Y],
      ],
    },
  ];

  // Determine which ESP32 pins are highlighted for the currently selected component
  const activeLeftPinIndices: Record<IoTComponentKey, number[]> = {
    esp32: [3, 4, 7, 13, 14],
    mq2: [3],
    soil: [4],
    buzzer: [7],
    solar: [13, 14],
    dht22: [],
    lora: [],
    oled: [],
  };

  const activeRightPinIndices: Record<IoTComponentKey, number[]> = {
    esp32: [0, 1, 4, 5, 6, 7, 10, 12, 13, 14],
    lora: [0, 5, 6, 7, 12],
    oled: [1, 4],
    dht22: [10],
    mq2: [],
    soil: [],
    buzzer: [],
    solar: [],
  };

  const isWireHighlighted = (w: WireSpec) =>
    activeComp === 'esp32' ? true : w.owner === activeComp;

  return (
    <div className="rounded-2xl bg-slate-950 p-3 border border-slate-800 overflow-x-auto shadow-inner">
      <svg
        viewBox="0 0 820 490"
        className="w-full h-auto min-w-[640px] select-none"
        role="img"
        aria-label="Skematik rangkaian pin-to-pin node sensor IoT ESP32 SiagaKarhutla bergaya Wokwi"
      >
        <defs>
          {/* Wokwi-style dark blueprint dot grid */}
          <pattern id="wokwiGrid" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.85" fill="#1e293b" />
          </pattern>
          <linearGradient id="espShield" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#cbd5e1" />
            <stop offset="55%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
          <radialGradient id="mqDome" cx="40%" cy="35%" r="60%">
            <stop offset="0%" stopColor="#f1f5f9" />
            <stop offset="65%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#475569" />
          </radialGradient>
          <linearGradient id="solarPanelGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>

        {/* Workbench Background */}
        <rect x="0" y="0" width="820" height="490" rx="14" fill="#060c18" />
        <rect x="0" y="0" width="820" height="490" rx="14" fill="url(#wokwiGrid)" />

        {/* === BREADBOARD-STYLE POWER DISTRIBUTION RAILS (BOTTOM) === */}
        {showPowerRails && (
          <g>
            <rect x="18" y="420" width="790" height="60" rx="8" fill="#0f172a" stroke="#1e293b" strokeWidth="1" />
            {/* +5V Bus */}
            <line x1="68" y1={RAIL_5V_Y} x2="796" y2={RAIL_5V_Y} stroke="#ef4444" strokeWidth="2.4" opacity="0.85" />
            <text x="28" y={RAIL_5V_Y + 3} fill="#f87171" fontSize="9.5" fontFamily="monospace" fontWeight="bold">+5V</text>

            {/* +3.3V Bus */}
            <line x1="68" y1={RAIL_3V3_Y} x2="796" y2={RAIL_3V3_Y} stroke="#f97316" strokeWidth="2.4" opacity="0.85" />
            <text x="28" y={RAIL_3V3_Y + 3} fill="#fb923c" fontSize="9.5" fontFamily="monospace" fontWeight="bold">+3.3V</text>

            {/* GND Bus */}
            <line x1="68" y1={RAIL_GND_Y} x2="804" y2={RAIL_GND_Y} stroke="#64748b" strokeWidth="2.4" opacity="0.9" />
            <text x="28" y={RAIL_GND_Y + 3} fill="#94a3b8" fontSize="9.5" fontFamily="monospace" fontWeight="bold">GND</text>
          </g>
        )}

        {/* === ALL PIN-TO-PIN JUMPER WIRES === */}
        <g strokeLinejoin="round" strokeLinecap="round">
          {wires.map((w) => {
            if (w.isPower && !showPowerRails) return null;
            const highlighted = isWireHighlighted(w);
            return (
              <g key={w.id} opacity={highlighted ? 1 : 0.2}>
                {/* Base insulated wire */}
                <path
                  d={w.d}
                  fill="none"
                  stroke={w.color}
                  strokeWidth={highlighted ? (w.isPower ? 1.8 : 2.5) : 1.4}
                  opacity={w.isPower ? 0.72 : 0.92}
                />
                {/* Animated data flow overlay on active signal wires */}
                {w.animated && highlighted && (
                  <path
                    d={w.d}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    opacity="0.7"
                    className={flowClass}
                  />
                )}
                {/* Solder / Pin connection dots */}
                {w.endpoints.map(([ex, ey], idx) => (
                  <circle
                    key={`${w.id}-pt-${idx}`}
                    cx={ex}
                    cy={ey}
                    r={highlighted ? 3.1 : 2.1}
                    fill={w.color}
                    stroke="#020617"
                    strokeWidth="0.9"
                  />
                ))}
              </g>
            );
          })}
        </g>

        {/* Inline 10kΩ/20kΩ Voltage Divider Badge on MQ-2 AOUT wire */}
        <g opacity={activeComp === 'mq2' || activeComp === 'esp32' ? 1 : 0.3}>
          <rect x="200" y="94" width="38" height="16" rx="3" fill="#1e293b" stroke="#fbbf24" strokeWidth="1" />
          <text x="219" y="105" textAnchor="middle" fill="#fde68a" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
            10k/20k
          </text>
        </g>

        {/* Inline 10kΩ Pull-up Resistor Badge on DHT22 DATA wire */}
        <g opacity={activeComp === 'dht22' || activeComp === 'esp32' ? 1 : 0.3}>
          <rect x="599" y="344" width="32" height="15" rx="3" fill="#1e293b" stroke="#38bdf8" strokeWidth="1" />
          <text x="615" y="354" textAnchor="middle" fill="#bae6fd" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
            10kΩ
          </text>
        </g>

        {/* ============================================================
            CENTER: ESP32 DEVKIT V1 (30-PIN) WITH FULL LABELED PINOUT
           ============================================================ */}
        <g className="cursor-pointer" onClick={() => onSelectComp('esp32')}>
          {/* PCB Board Body */}
          <rect
            x="325"
            y="26"
            width="170"
            height="360"
            rx="8"
            fill="#0f172a"
            stroke={activeComp === 'esp32' ? '#34d399' : '#334155'}
            strokeWidth={activeComp === 'esp32' ? 2.4 : 1.4}
          />
          {/* Corner Mounting Holes */}
          {[
            [334, 35],
            [486, 35],
            [334, 377],
            [486, 377],
          ].map(([cx, cy], i) => (
            <circle key={`mh-${i}`} cx={cx} cy={cy} r="3.5" fill="#060c18" stroke="#eab308" strokeWidth="1.2" />
          ))}

          {/* Top PCB Wi-Fi Meander Antenna */}
          <rect x="372" y="29" width="76" height="22" rx="2" fill="#020617" />
          <path
            d="M 380 46 L 380 35 L 388 35 L 388 45 L 396 45 L 396 35 L 404 35 L 404 45 L 412 45 L 412 35 L 420 35 L 420 45 L 428 45 L 428 35 L 438 35"
            fill="none"
            stroke="#eab308"
            strokeWidth="1.8"
          />

          {/* Metallic RF Shield (ESP-WROOM-32) */}
          <rect x="374" y="54" width="72" height="92" rx="4" fill="url(#espShield)" stroke="#e2e8f0" strokeWidth="1" />
          <text x="410" y="84" textAnchor="middle" fill="#0f172a" fontSize="9" fontWeight="bold" fontFamily="monospace">
            ESP-WROOM
          </text>
          <text x="410" y="98" textAnchor="middle" fill="#1e293b" fontSize="8.5" fontWeight="bold" fontFamily="monospace">
            ESP32-32D
          </text>
          <text x="410" y="114" textAnchor="middle" fill="#334155" fontSize="7.5" fontFamily="monospace">
            Wi-Fi / BLE
          </text>
          <rect x="382" y="124" width="56" height="14" rx="3" fill="#0f172a" opacity="0.82" />
          <text x="410" y="134" textAnchor="middle" fill="#6ee7b7" fontSize="8" fontFamily="monospace" fontWeight="bold">
            {selectedNodeCode}
          </text>

          {/* CP2102 USB-UART IC & Regulator */}
          <rect x="394" y="182" width="32" height="32" rx="2" fill="#1e293b" stroke="#475569" strokeWidth="0.9" />
          <text x="410" y="201" textAnchor="middle" fill="#94a3b8" fontSize="6.5" fontFamily="monospace">CP2102</text>

          {/* Status LEDs */}
          <circle cx="386" cy="242" r="3.2" fill="#ef4444" />
          <text x="386" y="253" textAnchor="middle" fill="#94a3b8" fontSize="6.5" fontFamily="monospace">PWR</text>

          <circle
            cx="434"
            cy="242"
            r="3.2"
            fill={isTransmitting ? '#38bdf8' : '#2563eb'}
            className={isTransmitting ? 'animate-ping' : ''}
          />
          <circle cx="434" cy="242" r="3.2" fill={isTransmitting ? '#7dd3fc' : '#3b82f6'} />
          <text x="434" y="253" textAnchor="middle" fill="#7dd3fc" fontSize="6.5" fontFamily="monospace">TX</text>

          {/* EN & BOOT Tactile Switches */}
          <rect x="378" y="324" width="16" height="12" rx="2" fill="#334155" stroke="#94a3b8" strokeWidth="0.8" />
          <circle cx="386" cy="330" r="2.6" fill="#020617" />
          <text x="386" y="346" textAnchor="middle" fill="#94a3b8" fontSize="6.5" fontFamily="monospace">EN</text>

          <rect x="426" y="324" width="16" height="12" rx="2" fill="#334155" stroke="#94a3b8" strokeWidth="0.8" />
          <circle cx="434" cy="330" r="2.6" fill="#020617" />
          <text x="434" y="346" textAnchor="middle" fill="#94a3b8" fontSize="6.5" fontFamily="monospace">BOOT</text>

          {/* Micro-USB / USB-C Port */}
          <rect x="392" y="368" width="36" height="18" rx="3" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1" />
          <rect x="399" y="374" width="22" height="5" rx="1.5" fill="#1e293b" />

          {/* Left 15-Pin Header Pads + Silkscreen Labels */}
          {ESP32_LEFT_PINS.map((label, idx) => {
            const py = leftPinY(idx);
            const isActivePin = activeLeftPinIndices[activeComp].includes(idx);
            return (
              <g key={`lpin-${label}-${idx}`}>
                <circle
                  cx={L_X}
                  cy={py}
                  r={isActivePin ? 4.4 : 3.2}
                  fill={isActivePin ? '#fde047' : '#ca8a04'}
                  stroke={isActivePin ? '#ffffff' : '#1e293b'}
                  strokeWidth={isActivePin ? 1.3 : 0.8}
                />
                <circle cx={L_X} cy={py} r="1.4" fill="#020617" />
                <text
                  x={L_X + 9}
                  y={py + 3}
                  fill={isActivePin ? '#fef08a' : '#94a3b8'}
                  fontSize="8.2"
                  fontFamily="monospace"
                  fontWeight={isActivePin ? 'bold' : 'normal'}
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* Right 15-Pin Header Pads + Silkscreen Labels */}
          {ESP32_RIGHT_PINS.map((label, idx) => {
            const py = rightPinY(idx);
            const isActivePin = activeRightPinIndices[activeComp].includes(idx);
            return (
              <g key={`rpin-${label}-${idx}`}>
                <circle
                  cx={R_X}
                  cy={py}
                  r={isActivePin ? 4.4 : 3.2}
                  fill={isActivePin ? '#fde047' : '#ca8a04'}
                  stroke={isActivePin ? '#ffffff' : '#1e293b'}
                  strokeWidth={isActivePin ? 1.3 : 0.8}
                />
                <circle cx={R_X} cy={py} r="1.4" fill="#020617" />
                <text
                  x={R_X - 9}
                  y={py + 3}
                  textAnchor="end"
                  fill={isActivePin ? '#fef08a' : '#94a3b8'}
                  fontSize="8.2"
                  fontFamily="monospace"
                  fontWeight={isActivePin ? 'bold' : 'normal'}
                >
                  {label}
                </text>
              </g>
            );
          })}
        </g>

        {/* ============================================================
            LEFT 1: MQ-2 / MQ-7 GAS SENSOR MODULE (Bare PCB + 4 Pins)
           ============================================================ */}
        <g className="cursor-pointer" onClick={() => onSelectComp('mq2')}>
          <text x="24" y="34" fill="#fde68a" fontSize="10" fontWeight="bold">
            MQ-2 / MQ-7 ({smokePpm} ppm)
          </text>
          {/* Blue Breakout PCB */}
          <rect
            x="24"
            y="42"
            width="134"
            height="76"
            rx="6"
            fill="#1e3a8a"
            stroke={activeComp === 'mq2' ? '#fbbf24' : '#3b82f6'}
            strokeWidth={activeComp === 'mq2' ? 2.4 : 1.2}
          />
          {/* Stainless-Steel Mesh Dome */}
          <circle cx="62" cy="80" r="24" fill="url(#mqDome)" stroke="#e2e8f0" strokeWidth="1.4" />
          <circle cx="62" cy="80" r="16" fill="none" stroke="#334155" strokeWidth="1" strokeDasharray="2 2" />
          <line x1="44" y1="80" x2="80" y2="80" stroke="#475569" strokeWidth="0.9" />
          <line x1="62" y1="62" x2="62" y2="98" stroke="#475569" strokeWidth="0.9" />
          {/* Trimpot & Indicator LED */}
          <rect x="96" y="54" width="14" height="14" rx="2" fill="#0284c7" stroke="#bae6fd" strokeWidth="0.7" />
          <circle cx="103" cy="61" r="3.5" fill="#e2e8f0" />
          <circle cx="103" cy="96" r="3.5" fill={smokePpm >= 180 ? '#ef4444' : '#22c55e'} />
          <text x="103" y="109" textAnchor="middle" fill="#cbd5e1" fontSize="6.5" fontFamily="monospace">DO-LED</text>

          {/* 4 Physical Right-Edge Pins with Silkscreen Labels */}
          {[
            { label: 'VCC', y: 54 },
            { label: 'GND', y: 70 },
            { label: 'DOUT', y: 86 },
            { label: 'AOUT', y: 102 },
          ].map((p) => (
            <g key={`mq-${p.label}`}>
              <text x="148" y={p.y + 3} textAnchor="end" fill="#e0f2fe" fontSize="7.5" fontFamily="monospace">
                {p.label}
              </text>
              <circle cx="158" cy={p.y} r="3" fill="#eab308" stroke="#0f172a" strokeWidth="0.8" />
            </g>
          ))}
        </g>

        {/* ============================================================
            LEFT 2: CAPACITIVE SOIL MOISTURE SENSOR v1.2 (Bare Probe)
           ============================================================ */}
        <g className="cursor-pointer" onClick={() => onSelectComp('soil')}>
          <text x="24" y="158" fill="#6ee7b7" fontSize="10" fontWeight="bold">
            Soil Moisture v1.2 ({soilMoisturePct}%)
          </text>
          {/* Black PCB Capacitive Probe (Horizontal) */}
          <path
            d="M 24 196 L 40 168 L 168 168 L 168 224 L 40 224 Z"
            fill="#1e293b"
            stroke={activeComp === 'soil' ? '#34d399' : '#64748b'}
            strokeWidth={activeComp === 'soil' ? 2.4 : 1.2}
          />
          {/* Gold Capacitive Sensing Traces */}
          <rect x="44" y="177" width="60" height="10" rx="2" fill="#eab308" opacity="0.88" />
          <rect x="44" y="205" width="60" height="10" rx="2" fill="#eab308" opacity="0.88" />
          <line x1="108" y1="170" x2="108" y2="222" stroke="#f8fafc" strokeWidth="1" strokeDasharray="3 2" />
          {/* 555 Timer IC */}
          <rect x="114" y="186" width="16" height="20" rx="1.5" fill="#0f172a" stroke="#475569" strokeWidth="0.8" />

          {/* 3 Physical Right-Edge Pins */}
          {[
            { label: 'AOUT', y: 180 },
            { label: 'VCC', y: 196 },
            { label: 'GND', y: 212 },
          ].map((p) => (
            <g key={`soil-${p.label}`}>
              <text x="159" y={p.y + 3} textAnchor="end" fill="#d1fae5" fontSize="7.5" fontFamily="monospace">
                {p.label}
              </text>
              <circle cx="168" cy={p.y} r="3" fill="#eab308" stroke="#0f172a" strokeWidth="0.8" />
            </g>
          ))}
        </g>

        {/* ============================================================
            LEFT 3: ACTIVE PIEZO BUZZER (Bare Component + 2 Legs)
           ============================================================ */}
        <g className="cursor-pointer" onClick={() => onSelectComp('buzzer')}>
          <text x="24" y="262" fill="#fdba74" fontSize="10" fontWeight="bold">
            Piezo Buzzer ({isAlarm ? 'ALARM!' : 'SIAGA'})
          </text>
          {/* Metallic legs */}
          <line x1="112" y1="286" x2="146" y2="286" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="112" y1="304" x2="146" y2="304" stroke="#94a3b8" strokeWidth="2.5" />
          {/* Alarm acoustic ripple */}
          {isAlarm && (
            <>
              <circle cx="92" cy="295" r="26" fill="none" stroke="#ef4444" strokeWidth="2" className="iot-buzzer-ripple" />
              <circle
                cx="92"
                cy="295"
                r="26"
                fill="none"
                stroke="#f97316"
                strokeWidth="1.4"
                className="iot-buzzer-ripple"
                style={{ animationDelay: '0.55s' }}
              />
            </>
          )}
          <circle
            cx="92"
            cy="295"
            r="24"
            fill="#1e293b"
            stroke={activeComp === 'buzzer' ? '#fb923c' : isAlarm ? '#ef4444' : '#64748b'}
            strokeWidth={activeComp === 'buzzer' ? 2.5 : 1.6}
          />
          <circle cx="92" cy="295" r="7" fill="#020617" stroke="#475569" strokeWidth="1" />
          <text x="104" y="286" fill="#fde68a" fontSize="10" fontWeight="bold">+</text>
          <text x="130" y="282" fill="#fdba74" fontSize="8" fontFamily="monospace">+</text>
          <text x="130" y="314" fill="#94a3b8" fontSize="8" fontFamily="monospace">-</text>
          <circle cx="146" cy="286" r="3" fill="#eab308" />
          <circle cx="146" cy="304" r="3" fill="#eab308" />
        </g>

        {/* ============================================================
            LEFT 4: SOLAR PANEL 5V + TP4056 + 18650 BATTERY (Off-Grid)
           ============================================================ */}
        <g className="cursor-pointer" onClick={() => onSelectComp('solar')}>
          <text x="24" y="344" fill="#fde047" fontSize="9.5" fontWeight="bold">
            Solar 5V + TP4056 + 18650 (Off-Grid)
          </text>
          <rect
            x="24"
            y="350"
            width="212"
            height="54"
            rx="7"
            fill="#0f172a"
            stroke={activeComp === 'solar' ? '#facc15' : '#334155'}
            strokeWidth={activeComp === 'solar' ? 2.2 : 1.2}
          />
          {/* Mini Photovoltaic Panel */}
          <rect x="32" y="358" width="58" height="38" rx="3" fill="url(#solarPanelGrad)" stroke="#60a5fa" strokeWidth="1" />
          <line x1="51" y1="358" x2="51" y2="396" stroke="#38bdf8" strokeWidth="0.6" opacity="0.7" />
          <line x1="71" y1="358" x2="71" y2="396" stroke="#38bdf8" strokeWidth="0.6" opacity="0.7" />
          <line x1="32" y1="371" x2="90" y2="371" stroke="#38bdf8" strokeWidth="0.6" opacity="0.7" />
          <line x1="32" y1="384" x2="90" y2="384" stroke="#38bdf8" strokeWidth="0.6" opacity="0.7" />

          {/* TP4056 Mini Charger PCB */}
          <rect x="98" y="364" width="34" height="26" rx="2" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="0.8" />
          <text x="115" y="379" textAnchor="middle" fill="#e0f2fe" fontSize="6.5" fontFamily="monospace">TP4056</text>

          {/* 18650 Cylindrical Li-Ion Battery */}
          <rect x="139" y="364" width="70" height="26" rx="4" fill="#059669" stroke="#34d399" strokeWidth="1" />
          <rect x="209" y="371" width="4" height="12" rx="1" fill="#cbd5e1" />
          <text x="174" y="380" textAnchor="middle" fill="#ecfdf5" fontSize="8" fontWeight="bold" fontFamily="monospace">
            18650 3.7V
          </text>

          {/* Output Pins +5V & GND */}
          <text x="230" y="370" textAnchor="end" fill="#f87171" fontSize="7" fontFamily="monospace">5V</text>
          <circle cx="236" cy="368" r="3" fill="#ef4444" />
          <text x="230" y="389" textAnchor="end" fill="#94a3b8" fontSize="7" fontFamily="monospace">GND</text>
          <circle cx="236" cy="386" r="3" fill="#64748b" />
        </g>

        {/* ============================================================
            RIGHT 1: LORA SX1278 (Ra-02) 433MHz + ANTENNA (7 Labeled Pins)
           ============================================================ */}
        <g className="cursor-pointer" onClick={() => onSelectComp('lora')}>
          <text x="632" y="32" fill="#c4b5fd" fontSize="10" fontWeight="bold">
            LoRa SX1278 (Ra-02) 433 MHz
          </text>
          {/* Green Ra-02 Breakout PCB */}
          <rect
            x="632"
            y="40"
            width="114"
            height="136"
            rx="6"
            fill="#065f46"
            stroke={activeComp === 'lora' ? '#a78bfa' : '#10b981'}
            strokeWidth={activeComp === 'lora' ? 2.4 : 1.2}
          />
          {/* Metallic RF Shield */}
          <rect x="678" y="64" width="56" height="66" rx="3" fill="url(#espShield)" stroke="#e2e8f0" strokeWidth="1" />
          <text x="706" y="92" textAnchor="middle" fill="#0f172a" fontSize="9.5" fontWeight="bold" fontFamily="monospace">
            Ra-02
          </text>
          <text x="706" y="106" textAnchor="middle" fill="#1e293b" fontSize="8" fontFamily="monospace">
            SX1278
          </text>
          <text x="706" y="120" textAnchor="middle" fill="#334155" fontSize="7" fontFamily="monospace">
            433MHz
          </text>

          {/* SMA Connector & Rubber-Duck Antenna */}
          <rect x="746" y="88" width="12" height="10" rx="1" fill="#eab308" />
          <rect x="758" y="34" width="9" height="68" rx="4.5" fill="#334155" stroke="#94a3b8" strokeWidth="1" />
          <circle cx="762.5" cy="36" r="3" fill="#a78bfa" />
          {/* Animated RF Waves */}
          <path d="M 776 48 Q 786 58 776 68" fill="none" stroke="#c4b5fd" strokeWidth="2" strokeLinecap="round" className="iot-lora-wave" />
          <path
            d="M 785 40 Q 799 58 785 76"
            fill="none"
            stroke="#a78bfa"
            strokeWidth="1.8"
            strokeLinecap="round"
            className="iot-lora-wave"
            style={{ animationDelay: '0.4s' }}
          />
          <text x="706" y="158" textAnchor="middle" fill="#a7f3d0" fontSize="7.5" fontFamily="monospace">
            {isTransmitting ? 'TX RF...' : '→ Gateway'}
          </text>

          {/* 7 Physical Left-Edge Pins */}
          {[
            { label: 'MOSI', y: 56 },
            { label: 'MISO', y: 74 },
            { label: 'SCK', y: 92 },
            { label: 'NSS', y: 110 },
            { label: 'RST', y: 128 },
            { label: 'VCC', y: 146 },
            { label: 'GND', y: 164 },
          ].map((p) => (
            <g key={`lora-${p.label}`}>
              <circle cx="632" cy={p.y} r="3" fill="#eab308" stroke="#0f172a" strokeWidth="0.8" />
              <text x="640" y={p.y + 3} fill="#ecfdf5" fontSize="7.5" fontFamily="monospace">
                {p.label}
              </text>
            </g>
          ))}
        </g>

        {/* ============================================================
            RIGHT 2: OLED SSD1306 0.96" I2C (Bare Blue PCB + 4 Pins)
           ============================================================ */}
        <g className="cursor-pointer" onClick={() => onSelectComp('oled')}>
          <text x="632" y="201" fill="#5eead4" fontSize="10" fontWeight="bold">
            OLED SSD1306 0.96&quot; (I2C)
          </text>
          <rect
            x="632"
            y="208"
            width="150"
            height="86"
            rx="5"
            fill="#1e3a8a"
            stroke={activeComp === 'oled' ? '#2dd4bf' : '#3b82f6'}
            strokeWidth={activeComp === 'oled' ? 2.4 : 1.2}
          />
          {/* Live Black OLED Glass Screen */}
          <rect x="668" y="218" width="106" height="66" rx="3" fill="#020617" stroke="#334155" strokeWidth="1" />
          <text x="674" y="230" fill="#fde047" fontSize="7.8" fontFamily="monospace" fontWeight="bold">
            {selectedNodeCode} | {isAlarm ? 'DARURAT' : isWarn ? 'WASPADA' : 'AMAN'}
          </text>
          <line x1="672" y1="234" x2="770" y2="234" stroke="#1e293b" strokeWidth="1" />
          <text x="674" y="247" fill="#38bdf8" fontSize="8" fontFamily="monospace">
            T:{tempC.toFixed(1)}C CO:{smokePpm}
          </text>
          <text x="674" y="261" fill="#38bdf8" fontSize="8" fontFamily="monospace">
            RH:{humidityPct}% SM:{soilMoisturePct}%
          </text>
          <text x="674" y="276" fill="#6ee7b7" fontSize="7.2" fontFamily="monospace">
            I2C:0x3C LoRa:OK
          </text>

          {/* 4 Physical Left-Edge Pins */}
          {[
            { label: 'SCL', y: 224 },
            { label: 'SDA', y: 242 },
            { label: 'VCC', y: 260 },
            { label: 'GND', y: 278 },
          ].map((p) => (
            <g key={`oled-${p.label}`}>
              <circle cx="632" cy={p.y} r="3" fill="#eab308" stroke="#0f172a" strokeWidth="0.8" />
              <text x="640" y={p.y + 3} fill="#e0f2fe" fontSize="7.5" fontFamily="monospace">
                {p.label}
              </text>
            </g>
          ))}
        </g>

        {/* ============================================================
            RIGHT 3: DHT22 / AM2302 (White Perforated Housing + 4 Pins)
           ============================================================ */}
        <g className="cursor-pointer" onClick={() => onSelectComp('dht22')}>
          <text x="644" y="314" fill="#7dd3fc" fontSize="10" fontWeight="bold">
            DHT22 ({tempC.toFixed(1)}°C | RH {humidityPct}%)
          </text>
          {/* 4 Horizontal Metallic Pins protruding left */}
          {[
            { label: 'VCC', y: 336 },
            { label: 'DATA', y: 352 },
            { label: 'NC', y: 368 },
            { label: 'GND', y: 384 },
          ].map((p) => (
            <g key={`dht-${p.label}`}>
              <line x1="644" y1={p.y} x2="678" y2={p.y} stroke="#cbd5e1" strokeWidth="2.4" />
              <circle cx="644" cy={p.y} r="3" fill="#eab308" stroke="#0f172a" strokeWidth="0.8" />
              <text x="674" y={p.y - 3} textAnchor="end" fill="#bae6fd" fontSize="7" fontFamily="monospace">
                {p.label}
              </text>
            </g>
          ))}

          {/* White DHT22 Perforated Casing */}
          <rect
            x="678"
            y="324"
            width="64"
            height="72"
            rx="5"
            fill="#f1f5f9"
            stroke={activeComp === 'dht22' ? '#38bdf8' : '#cbd5e1'}
            strokeWidth={activeComp === 'dht22' ? 2.6 : 1.2}
          />
          {/* Mounting tab on right side */}
          <rect x="742" y="346" width="14" height="28" rx="4" fill="#e2e8f0" />
          <circle cx="749" cy="360" r="4" fill="#060c18" />
          {/* Ventilation Grid Slots */}
          {[0, 1, 2, 3, 4].map((row) =>
            [0, 1, 2, 3].map((col) => (
              <rect
                key={`g-${row}-${col}`}
                x={686 + col * 12}
                y={332 + row * 11.5}
                width="8"
                height="7.5"
                rx="1.2"
                fill="#475569"
              />
            )),
          )}
        </g>
      </svg>
    </div>
  );
};
