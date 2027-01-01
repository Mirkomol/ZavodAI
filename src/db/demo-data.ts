import type { Unit } from "@/modules/catalog/units";

/** Öylab topilgan lift zavodi ma'lumotlari. Haqiqiy korxona va narxlarga aloqasi yöq. */
export const DEMO_SUPPLIERS = [
  { key: "motor", name: "Hangzhou Lift Drive Co.", country: "CN", leadTimeDays: 45 },
  { key: "rail", name: "Anadolu Ray Sanayi", country: "TR", leadTimeDays: 25 },
  { key: "electro", name: "Ural Elektro Komplekt", country: "RU", leadTimeDays: 20 },
  { key: "metal", name: "Toshkent Metall Savdo", country: "UZ", leadTimeDays: 7 },
  { key: "cable", name: "Andijon Kabel", country: "UZ", leadTimeDays: 10 },
  { key: "fastener", name: "Chirchiq Metiz", country: "UZ", leadTimeDays: 5 },
] as const;

export type DemoSupplierKey = (typeof DEMO_SUPPLIERS)[number]["key"];

interface DemoItem {
  code: string;
  name: string;
  category: string;
  unit: Unit;
  minStock: number;
  onHand: number;
  supplier: DemoSupplierKey;
  needsDrawing?: boolean;
  /** Bitta liftga: [yölovchi lifti LP-630, yuk lifti LY-1000] */
  perLift: [number, number];
}

export const DEMO_ITEMS: DemoItem[] = [
  {
    code: "MTR-630",
    name: "Tishli uzatmasiz motor 630 kg",
    category: "Mashina xonasi",
    unit: "pcs",
    minStock: 1,
    onHand: 1,
    supplier: "motor",
    perLift: [1, 0],
  },
  {
    code: "MTR-1000",
    name: "Tishli uzatmasiz motor 1000 kg",
    category: "Mashina xonasi",
    unit: "pcs",
    minStock: 1,
    onHand: 0,
    supplier: "motor",
    perLift: [0, 1],
  },
  {
    code: "INV-11",
    name: "Chastota özgartirgich 11 kW",
    category: "Mashina xonasi",
    unit: "pcs",
    minStock: 2,
    onHand: 3,
    supplier: "motor",
    perLift: [1, 1],
  },
  {
    code: "TRS-10",
    name: "Pölat arqon 10 mm",
    category: "Mashina xonasi",
    unit: "m",
    minStock: 300,
    onHand: 420,
    supplier: "rail",
    perLift: [180, 240],
  },
  {
    code: "OGR-01",
    name: "Tezlik cheklagich",
    category: "Xavfsizlik",
    unit: "pcs",
    minStock: 2,
    onHand: 2,
    supplier: "rail",
    perLift: [1, 1],
  },
  {
    code: "LOV-01",
    name: "Kabina tutqichi (lovitel)",
    category: "Xavfsizlik",
    unit: "set",
    minStock: 2,
    onHand: 5,
    supplier: "rail",
    perLift: [1, 1],
  },
  {
    code: "BUF-02",
    name: "Gidravlik bufer",
    category: "Xavfsizlik",
    unit: "pcs",
    minStock: 4,
    onHand: 3,
    supplier: "rail",
    perLift: [2, 2],
  },
  {
    code: "KVK-12",
    name: "Yakuniy öchirgich",
    category: "Xavfsizlik",
    unit: "pcs",
    minStock: 10,
    onHand: 26,
    supplier: "electro",
    perLift: [4, 4],
  },
  {
    code: "RLS-T89",
    name: "Yönaltiruvchi rels T89/B",
    category: "Shaxta",
    unit: "m",
    minStock: 200,
    onHand: 150,
    supplier: "rail",
    perLift: [108, 0],
  },
  {
    code: "RLS-T127",
    name: "Yönaltiruvchi rels T127/B",
    category: "Shaxta",
    unit: "m",
    minStock: 100,
    onHand: 60,
    supplier: "rail",
    perLift: [0, 108],
  },
  {
    code: "KRN-20",
    name: "Rels kronshteyni",
    category: "Shaxta",
    unit: "pcs",
    minStock: 80,
    onHand: 210,
    supplier: "metal",
    perLift: [44, 52],
  },
  {
    code: "PRV-01",
    name: "Qarshi yuk ramasi",
    category: "Shaxta",
    unit: "pcs",
    minStock: 1,
    onHand: 2,
    supplier: "metal",
    needsDrawing: true,
    perLift: [1, 1],
  },
  {
    code: "YUK-50",
    name: "Qarshi yuk bloki 50 kg",
    category: "Shaxta",
    unit: "pcs",
    minStock: 30,
    onHand: 64,
    supplier: "metal",
    perLift: [16, 24],
  },
  {
    code: "KAB-630",
    name: "Kabina karkasi 630 kg",
    category: "Kabina",
    unit: "pcs",
    minStock: 1,
    onHand: 1,
    supplier: "metal",
    needsDrawing: true,
    perLift: [1, 0],
  },
  {
    code: "KAB-1000",
    name: "Kabina karkasi 1000 kg",
    category: "Kabina",
    unit: "pcs",
    minStock: 1,
    onHand: 0,
    supplier: "metal",
    needsDrawing: true,
    perLift: [0, 1],
  },
  {
    code: "LST-15",
    name: "Zanglamas pölat list 1.5 mm",
    category: "Kabina",
    unit: "kg",
    minStock: 400,
    onHand: 980,
    supplier: "metal",
    perLift: [210, 290],
  },
  {
    code: "BSH-07",
    name: "Yönaltiruvchi bashmak",
    category: "Kabina",
    unit: "pcs",
    minStock: 16,
    onHand: 20,
    supplier: "rail",
    perLift: [8, 8],
  },
  {
    code: "LED-24",
    name: "Kabina LED yoritgichi 24 V",
    category: "Kabina",
    unit: "pcs",
    minStock: 10,
    onHand: 34,
    supplier: "electro",
    perLift: [4, 6],
  },
  {
    code: "VNT-01",
    name: "Kabina ventilyatori",
    category: "Kabina",
    unit: "pcs",
    minStock: 3,
    onHand: 7,
    supplier: "electro",
    perLift: [1, 2],
  },
  {
    code: "ESH-K",
    name: "Kabina eshigi privodi",
    category: "Eshiklar",
    unit: "set",
    minStock: 2,
    onHand: 2,
    supplier: "motor",
    perLift: [1, 1],
  },
  {
    code: "ESH-Q",
    name: "Qavat eshigi 800×2000",
    category: "Eshiklar",
    unit: "set",
    minStock: 9,
    onHand: 12,
    supplier: "motor",
    perLift: [9, 5],
  },
  {
    code: "ZMK-03",
    name: "Qavat eshigi qulfi",
    category: "Eshiklar",
    unit: "pcs",
    minStock: 18,
    onHand: 31,
    supplier: "rail",
    perLift: [9, 5],
  },
  {
    code: "FOT-01",
    name: "Eshik foto pardasi",
    category: "Eshiklar",
    unit: "pcs",
    minStock: 3,
    onHand: 4,
    supplier: "electro",
    perLift: [1, 1],
  },
  {
    code: "PLT-M1",
    name: "Boshqaruv platasi",
    category: "Elektr",
    unit: "pcs",
    minStock: 2,
    onHand: 1,
    supplier: "motor",
    perLift: [1, 1],
  },
  {
    code: "SHK-01",
    name: "Boshqaruv shkafi",
    category: "Elektr",
    unit: "pcs",
    minStock: 1,
    onHand: 1,
    supplier: "electro",
    needsDrawing: true,
    perLift: [1, 1],
  },
  {
    code: "KNP-Q",
    name: "Qavat chaqiruv tugmasi",
    category: "Elektr",
    unit: "pcs",
    minStock: 20,
    onHand: 44,
    supplier: "motor",
    perLift: [9, 5],
  },
  {
    code: "KNP-K",
    name: "Kabina tugmalar paneli",
    category: "Elektr",
    unit: "pcs",
    minStock: 2,
    onHand: 2,
    supplier: "motor",
    perLift: [1, 1],
  },
  {
    code: "KBL-P24",
    name: "Osma kabel 24×0.75",
    category: "Elektr",
    unit: "m",
    minStock: 150,
    onHand: 230,
    supplier: "cable",
    perLift: [65, 50],
  },
  {
    code: "KBL-S",
    name: "Kuch kabeli 4×6",
    category: "Elektr",
    unit: "m",
    minStock: 100,
    onHand: 310,
    supplier: "cable",
    perLift: [40, 40],
  },
  {
    code: "BLT-M12",
    name: "Bolt M12×40 (gayka va shayba bilan)",
    category: "Mahkamlagich",
    unit: "set",
    minStock: 500,
    onHand: 1450,
    supplier: "fastener",
    perLift: [320, 380],
  },
  {
    code: "ANK-16",
    name: "Anker bolt M16",
    category: "Mahkamlagich",
    unit: "pcs",
    minStock: 200,
    onHand: 380,
    supplier: "fastener",
    perLift: [88, 104],
  },
];

export const DEMO_PRODUCTS = [
  { code: "LP-630", name: "Yölovchi lifti 630 kg, 9 qavat" },
  { code: "LY-1000", name: "Yuk lifti 1000 kg, 5 qavat" },
] as const;

/** `dueInDays` bugungi kundan hisoblanadi, shunda namuna har doim jonli körinadi. */
export const DEMO_ORDERS = [
  { number: "B-101", product: 0, quantity: 2, customer: "Chilonzor Residence", dueInDays: 38 },
  { number: "B-102", product: 1, quantity: 1, customer: "Sergeli Logistika", dueInDays: 52 },
  { number: "B-103", product: 0, quantity: 1, customer: "Yunusobod Klinika", dueInDays: 71 },
] as const;

type DemoStage = "draft" | "director" | "engineer" | "procurement" | "finance";

interface DemoRequisition {
  note: string;
  /** Zayavka shu bosqichda qoldiriladi. */
  stopAt?: DemoStage;
  /** Shu bosqichda necha kundan beri turibdi. */
  waitingDays?: number;
  /** Tölangan bölsa: necha kun oldin tölangan. Yetkazish shundan hisoblanadi. */
  paidDaysAgo?: number;
  transport?: "transit" | "customs" | "arrived";
  /** Kelgan ulush: 1 bölsa töliq qabul qilingan. */
  receivedShare?: number;
  lines: [code: string, quantity: number, unitPrice: number, currency: "USD" | "CNY" | "UZS"][];
}

export const DEMO_REQUISITIONS: DemoRequisition[] = [
  {
    note: "Motorlar va invertor",
    paidDaysAgo: 52,
    transport: "customs",
    lines: [
      ["MTR-630", 2, 14800, "CNY"],
      ["INV-11", 2, 3900, "CNY"],
    ],
  },
  {
    note: "Rels va arqon",
    paidDaysAgo: 23,
    transport: "transit",
    lines: [
      ["RLS-T89", 260, 18.5, "USD"],
      ["TRS-10", 300, 2.4, "USD"],
    ],
  },
  {
    note: "Qavat eshiklari",
    paidDaysAgo: 12,
    transport: "transit",
    lines: [
      ["ESH-Q", 20, 1650, "CNY"],
      ["ESH-K", 2, 4200, "CNY"],
    ],
  },
  {
    note: "Kabina metali",
    paidDaysAgo: 9,
    transport: "arrived",
    receivedShare: 0.5,
    lines: [
      ["KAB-630", 2, 11_500_000, "UZS"],
      ["YUK-50", 20, 420_000, "UZS"],
    ],
  },
  {
    note: "Mahkamlagichlar",
    paidDaysAgo: 30,
    transport: "arrived",
    receivedShare: 1,
    lines: [
      ["BLT-M12", 300, 4_200, "UZS"],
      ["ANK-16", 100, 9_800, "UZS"],
    ],
  },
  {
    note: "Yuk lifti motori",
    stopAt: "finance",
    waitingDays: 6,
    lines: [["MTR-1000", 1, 21500, "CNY"]],
  },
  {
    note: "Boshqaruv shkafi",
    stopAt: "procurement",
    waitingDays: 2,
    lines: [["SHK-01", 3, 0, "USD"]],
  },
  {
    note: "Kabina karkasi 1000 kg",
    stopAt: "engineer",
    waitingDays: 5,
    lines: [["KAB-1000", 1, 0, "UZS"]],
  },
  {
    note: "Xavfsizlik uzellari",
    stopAt: "director",
    waitingDays: 1,
    lines: [
      ["BUF-02", 6, 0, "USD"],
      ["OGR-01", 4, 0, "USD"],
    ],
  },
];
