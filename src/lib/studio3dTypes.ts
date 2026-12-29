export type PartGeometryType =
  | "box"
  | "sphere"
  | "cylinder"
  | "cone"
  | "torus"
  | "capsule"
  | "octahedron"
  | "icosahedron"
  | "dodecahedron"
  | "torusKnot"
  | "ring"
  | "pyramid";

export type PartMaterialFinish =
  | "matte"
  | "metal"
  | "glossy"
  | "emissive"
  | "glass";

export type PartMotionType =
  | "none"
  | "spinY"
  | "spinX"
  | "float"
  | "pulse";

export interface Custom3DPart {
  id: string;
  name: string;
  type: PartGeometryType;
  position: [number, number, number];
  rotationDeg: [number, number, number];
  scale: [number, number, number];
  color: string;
  finish: PartMaterialFinish;
  roughness: number;
  metalness: number;
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
  motion?: PartMotionType;
}

export interface Custom3DModel {
  id: string;
  name: string;
  description: string;
  styleTag?: string;
  createdAtMs: number;
  parts: Custom3DPart[];
}

export const VALID_GEOMETRY_TYPES: PartGeometryType[] = [
  "box",
  "sphere",
  "cylinder",
  "cone",
  "torus",
  "capsule",
  "octahedron",
  "icosahedron",
  "dodecahedron",
  "torusKnot",
  "ring",
  "pyramid",
];

export const GEOMETRY_LABELS_VI: Record<PartGeometryType, string> = {
  box: "Khối hộp",
  sphere: "Hình cầu",
  cylinder: "Hình trụ",
  cone: "Hình nón",
  torus: "Vòng Torus",
  capsule: "Con nhộng",
  octahedron: "Bát diện",
  icosahedron: "20 mặt",
  dodecahedron: "12 mặt",
  torusKnot: "Nút xoắn",
  ring: "Vành khuyên",
  pyramid: "Kim tự tháp",
};

export const FINISH_LABELS_VI: Record<PartMaterialFinish, string> = {
  matte: "Nhám",
  metal: "Kim loại",
  glossy: "Bóng sơn",
  emissive: "Phát sáng",
  glass: "Kính mờ",
};

export const FINISH_DEFAULTS: Record<
  PartMaterialFinish,
  { roughness: number; metalness: number; emissiveIntensity: number; opacity: number }
> = {
  matte: { roughness: 0.78, metalness: 0.05, emissiveIntensity: 0, opacity: 1 },
  metal: { roughness: 0.22, metalness: 0.92, emissiveIntensity: 0, opacity: 1 },
  glossy: { roughness: 0.16, metalness: 0.18, emissiveIntensity: 0, opacity: 1 },
  emissive: { roughness: 0.25, metalness: 0.2, emissiveIntensity: 1.35, opacity: 1 },
  glass: { roughness: 0.08, metalness: 0.05, emissiveIntensity: 0, opacity: 0.36 },
};

const STORAGE_KEY = "one_gpt_custom_3d_models_v1";

function clamp(n: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeHexColor(raw: unknown, fallback = "#3B82F6"): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function sanitizeVec3(
  raw: unknown,
  min: number,
  max: number,
  fallback: [number, number, number]
): [number, number, number] {
  if (!Array.isArray(raw) || raw.length < 3) return fallback;
  return [
    Number(clamp(Number(raw[0]), min, max, fallback[0]).toFixed(3)),
    Number(clamp(Number(raw[1]), min, max, fallback[1]).toFixed(3)),
    Number(clamp(Number(raw[2]), min, max, fallback[2]).toFixed(3)),
  ];
}

export function sanitizeCustomPart(
  raw: unknown,
  idx: number
): Custom3DPart | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const typeCandidate = String(o.type || "box") as PartGeometryType;
  const type: PartGeometryType = VALID_GEOMETRY_TYPES.includes(typeCandidate)
    ? typeCandidate
    : "box";

  const finishCandidate = String(o.finish || "matte") as PartMaterialFinish;
  const finish: PartMaterialFinish = (
    ["matte", "metal", "glossy", "emissive", "glass"] as PartMaterialFinish[]
  ).includes(finishCandidate)
    ? finishCandidate
    : "matte";
  const def = FINISH_DEFAULTS[finish];

  const motionCandidate = String(o.motion || "none") as PartMotionType;
  const motion: PartMotionType = (
    ["none", "spinY", "spinX", "float", "pulse"] as PartMotionType[]
  ).includes(motionCandidate)
    ? motionCandidate
    : "none";

  const color = sanitizeHexColor(o.color, "#60A5FA");
  const roughness = clamp(Number(o.roughness), 0.04, 1, def.roughness);
  const metalness = clamp(Number(o.metalness), 0, 1, def.metalness);
  const emissiveIntensity = clamp(
    Number(o.emissiveIntensity),
    0,
    4,
    finish === "emissive" ? def.emissiveIntensity : 0
  );
  const opacity = clamp(
    Number(o.opacity),
    0.1,
    1,
    finish === "glass" ? def.opacity : 1
  );

  return {
    id:
      typeof o.id === "string" && o.id.trim()
        ? o.id.trim().slice(0, 48)
        : `part_${Date.now()}_${idx}`,
    name:
      typeof o.name === "string" && o.name.trim()
        ? o.name.trim().slice(0, 48)
        : `${GEOMETRY_LABELS_VI[type]} ${idx + 1}`,
    type,
    position: sanitizeVec3(o.position, -8, 8, [0, 0.5, 0]),
    rotationDeg: sanitizeVec3(o.rotationDeg, -360, 360, [0, 0, 0]),
    scale: sanitizeVec3(o.scale, 0.04, 8, [1, 1, 1]),
    color,
    finish,
    roughness: Number(roughness.toFixed(2)),
    metalness: Number(metalness.toFixed(2)),
    emissive:
      finish === "emissive" || (typeof o.emissive === "string" && o.emissive)
        ? sanitizeHexColor(o.emissive, color)
        : undefined,
    emissiveIntensity: Number(emissiveIntensity.toFixed(2)),
    opacity: Number(opacity.toFixed(2)),
    motion,
  };
}

export function sanitizeCustomModel(raw: unknown): Custom3DModel | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const rawParts = Array.isArray(o.parts) ? o.parts : [];
  const parts = rawParts
    .slice(0, 28)
    .map((p, i) => sanitizeCustomPart(p, i))
    .filter((p): p is Custom3DPart => p !== null);

  if (parts.length === 0) return null;

  return {
    id:
      typeof o.id === "string" && o.id.trim()
        ? o.id.trim().slice(0, 64)
        : `model_${Date.now()}`,
    name:
      typeof o.name === "string" && o.name.trim()
        ? o.name.trim().slice(0, 72)
        : "Mô hình 3D tự tạo",
    description:
      typeof o.description === "string"
        ? o.description.trim().slice(0, 220)
        : "Mô hình lắp ghép từ Xưởng 3D One GPT",
    styleTag:
      typeof o.styleTag === "string" ? o.styleTag.trim().slice(0, 32) : undefined,
    createdAtMs:
      typeof o.createdAtMs === "number" && Number.isFinite(o.createdAtMs)
        ? o.createdAtMs
        : Date.now(),
    parts,
  };
}

export function loadSaved3DModels(): Custom3DModel[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => sanitizeCustomModel(item))
      .filter((m): m is Custom3DModel => m !== null)
      .slice(0, 12);
  } catch {
    return [];
  }
}

export function saveSaved3DModels(models: Custom3DModel[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(models.slice(0, 12)));
  } catch {
    // ignore storage quota errors
  }
}

export const STARTER_3D_MODELS: Custom3DModel[] = [
  {
    id: "starter_robot",
    name: "Robot Chiến Binh AI",
    description: "Composite 12 chi tiết — giáp titanium, kính visor phát sáng và lõi năng lượng.",
    styleTag: "Sci-Fi",
    createdAtMs: 1,
    parts: [
      { id: "r_foot_l", name: "Chân đế trái", type: "box", position: [-0.46, 0.14, 0.08], rotationDeg: [0, 0, 0], scale: [0.46, 0.28, 0.68], color: "#1E293B", finish: "metal", roughness: 0.32, metalness: 0.85 },
      { id: "r_foot_r", name: "Chân đế phải", type: "box", position: [0.46, 0.14, 0.08], rotationDeg: [0, 0, 0], scale: [0.46, 0.28, 0.68], color: "#1E293B", finish: "metal", roughness: 0.32, metalness: 0.85 },
      { id: "r_leg_l", name: "Cẳng chân trái", type: "cylinder", position: [-0.46, 0.72, 0], rotationDeg: [0, 0, 0], scale: [0.22, 0.92, 0.22], color: "#CBD5E1", finish: "metal", roughness: 0.22, metalness: 0.92 },
      { id: "r_leg_r", name: "Cẳng chân phải", type: "cylinder", position: [0.46, 0.72, 0], rotationDeg: [0, 0, 0], scale: [0.22, 0.92, 0.22], color: "#CBD5E1", finish: "metal", roughness: 0.22, metalness: 0.92 },
      { id: "r_pelvis", name: "Khung hông", type: "box", position: [0, 1.24, 0], rotationDeg: [0, 0, 0], scale: [1.22, 0.34, 0.72], color: "#334155", finish: "matte", roughness: 0.62, metalness: 0.35 },
      { id: "r_torso", name: "Thân giáp chính", type: "box", position: [0, 2.02, 0], rotationDeg: [0, 0, 0], scale: [1.48, 1.26, 0.94], color: "#F8FAFC", finish: "glossy", roughness: 0.16, metalness: 0.25 },
      { id: "r_core", name: "Lõi năng lượng ngực", type: "octahedron", position: [0, 2.1, 0.5], rotationDeg: [0, 0, 0], scale: [0.26, 0.26, 0.16], color: "#38BDF8", finish: "emissive", roughness: 0.2, metalness: 0.2, emissive: "#0EA5E9", emissiveIntensity: 1.7, motion: "pulse" },
      { id: "r_arm_l", name: "Tay giáp trái", type: "capsule", position: [-1.06, 1.88, 0], rotationDeg: [0, 0, 10], scale: [0.26, 0.9, 0.26], color: "#2563EB", finish: "glossy", roughness: 0.2, metalness: 0.35 },
      { id: "r_arm_r", name: "Tay giáp phải", type: "capsule", position: [1.06, 1.88, 0], rotationDeg: [0, 0, -10], scale: [0.26, 0.9, 0.26], color: "#2563EB", finish: "glossy", roughness: 0.2, metalness: 0.35 },
      { id: "r_head", name: "Đầu điều khiển", type: "box", position: [0, 3.04, 0], rotationDeg: [0, 0, 0], scale: [0.92, 0.68, 0.78], color: "#F8FAFC", finish: "glossy", roughness: 0.18, metalness: 0.22 },
      { id: "r_visor", name: "Kính visor LED", type: "box", position: [0, 3.06, 0.41], rotationDeg: [0, 0, 0], scale: [0.76, 0.22, 0.08], color: "#60A5FA", finish: "emissive", roughness: 0.1, metalness: 0.2, emissive: "#3B82F6", emissiveIntensity: 1.8 },
      { id: "r_antenna", name: "Ăng-ten tín hiệu", type: "cone", position: [0, 3.62, 0], rotationDeg: [0, 0, 0], scale: [0.1, 0.52, 0.1], color: "#F59E0B", finish: "metal", roughness: 0.24, metalness: 0.88 },
    ],
  },
  {
    id: "starter_starship",
    name: "Phi Thuyền Quỹ Đạo",
    description: "Tàu không gian khí động học với buồng lái kính mờ và động cơ ion.",
    styleTag: "Aerospace",
    createdAtMs: 2,
    parts: [
      { id: "s_fuselage", name: "Thân tàu chính", type: "capsule", position: [0, 1.45, 0], rotationDeg: [90, 0, 0], scale: [0.58, 2.5, 0.46], color: "#E2E8F0", finish: "glossy", roughness: 0.18, metalness: 0.4 },
      { id: "s_nose", name: "Mũi cảm biến", type: "cone", position: [0, 1.45, 2.15], rotationDeg: [90, 0, 0], scale: [0.5, 1.25, 0.42], color: "#1E293B", finish: "metal", roughness: 0.24, metalness: 0.86 },
      { id: "s_cockpit", name: "Vòm kính buồng lái", type: "sphere", position: [0, 1.82, 0.85], rotationDeg: [0, 0, 0], scale: [0.44, 0.34, 0.92], color: "#7DD3FC", finish: "glass", roughness: 0.08, metalness: 0.05, opacity: 0.42 },
      { id: "s_wing_l", name: "Cánh trái", type: "box", position: [-1.45, 1.38, -0.35], rotationDeg: [0, -18, -5], scale: [2.1, 0.1, 0.96], color: "#2563EB", finish: "glossy", roughness: 0.2, metalness: 0.35 },
      { id: "s_wing_r", name: "Cánh phải", type: "box", position: [1.45, 1.38, -0.35], rotationDeg: [0, 18, 5], scale: [2.1, 0.1, 0.96], color: "#2563EB", finish: "glossy", roughness: 0.2, metalness: 0.35 },
      { id: "s_fin", name: "Đuôi đứng", type: "box", position: [0, 2.08, -1.35], rotationDeg: [-22, 0, 0], scale: [0.1, 0.92, 0.78], color: "#0F172A", finish: "metal", roughness: 0.3, metalness: 0.82 },
      { id: "s_thruster_l", name: "Động cơ ion trái", type: "cylinder", position: [-0.95, 1.36, -1.25], rotationDeg: [90, 0, 0], scale: [0.24, 0.9, 0.24], color: "#334155", finish: "metal", roughness: 0.28, metalness: 0.9 },
      { id: "s_thruster_r", name: "Động cơ ion phải", type: "cylinder", position: [0.95, 1.36, -1.25], rotationDeg: [90, 0, 0], scale: [0.24, 0.9, 0.24], color: "#334155", finish: "metal", roughness: 0.28, metalness: 0.9 },
      { id: "s_glow_l", name: "Lửa ion trái", type: "cone", position: [-0.95, 1.36, -1.92], rotationDeg: [-90, 0, 0], scale: [0.2, 0.65, 0.2], color: "#38BDF8", finish: "emissive", roughness: 0.1, metalness: 0.1, emissive: "#0EA5E9", emissiveIntensity: 2.0, motion: "pulse" },
      { id: "s_glow_r", name: "Lửa ion phải", type: "cone", position: [0.95, 1.36, -1.92], rotationDeg: [-90, 0, 0], scale: [0.2, 0.65, 0.2], color: "#38BDF8", finish: "emissive", roughness: 0.1, metalness: 0.1, emissive: "#0EA5E9", emissiveIntensity: 2.0, motion: "pulse" },
    ],
  },
  {
    id: "starter_villa",
    name: "Biệt Thự Tối Giản",
    description: "Kiến trúc hiện đại với tường kính toàn cảnh, mái đua gỗ và hồ bơi.",
    styleTag: "Architecture",
    createdAtMs: 3,
    parts: [
      { id: "v_lawn", name: "Nền sân vườn", type: "box", position: [0, 0.1, 0], rotationDeg: [0, 0, 0], scale: [4.6, 0.2, 3.8], color: "#334155", finish: "matte", roughness: 0.85, metalness: 0.05 },
      { id: "v_pool", name: "Hồ bơi tràn", type: "box", position: [0.65, 0.22, 1.15], rotationDeg: [0, 0, 0], scale: [2.4, 0.08, 1.15], color: "#38BDF8", finish: "glass", roughness: 0.06, metalness: 0.12, opacity: 0.72 },
      { id: "v_floor1", name: "Tầng trệt bê tông", type: "box", position: [-0.45, 0.82, -0.55], rotationDeg: [0, 0, 0], scale: [3.2, 1.24, 1.9], color: "#F1F5F9", finish: "matte", roughness: 0.82, metalness: 0.04 },
      { id: "v_glass1", name: "Cửa kính phòng khách", type: "box", position: [0.25, 0.8, 0.42], rotationDeg: [0, 0, 0], scale: [1.65, 1.05, 0.08], color: "#93C5FD", finish: "glass", roughness: 0.06, metalness: 0.1, opacity: 0.46 },
      { id: "v_floor2", name: "Khối tầng 2 đua ra", type: "box", position: [0.35, 2.02, -0.4], rotationDeg: [0, 0, 0], scale: [3.1, 1.12, 1.75], color: "#E2E8F0", finish: "matte", roughness: 0.75, metalness: 0.05 },
      { id: "v_roof", name: "Mái gỗ ấm", type: "box", position: [0.35, 2.66, -0.35], rotationDeg: [0, 0, 0], scale: [3.55, 0.16, 2.25], color: "#92400E", finish: "matte", roughness: 0.72, metalness: 0.08 },
      { id: "v_light", name: "Đèn dải mặt tiền", type: "box", position: [0.35, 2.55, 0.65], rotationDeg: [0, 0, 0], scale: [2.8, 0.05, 0.08], color: "#FDE68A", finish: "emissive", roughness: 0.2, metalness: 0.1, emissive: "#F59E0B", emissiveIntensity: 1.6 },
      { id: "v_trunk", name: "Thân cây cảnh", type: "cylinder", position: [-1.75, 0.72, 1.1], rotationDeg: [0, 0, 0], scale: [0.14, 1.05, 0.14], color: "#78350F", finish: "matte", roughness: 0.9, metalness: 0.02 },
      { id: "v_leaves", name: "Tán cây xanh", type: "icosahedron", position: [-1.75, 1.48, 1.1], rotationDeg: [0, 0, 0], scale: [0.65, 0.56, 0.65], color: "#10B981", finish: "matte", roughness: 0.85, metalness: 0.02 },
    ],
  },
  {
    id: "starter_crystal",
    name: "Tháp Pha Lê Năng Lượng",
    description: "Tác phẩm điêu khắc trừu tượng với pha lê phát sáng và vòng quay vàng.",
    styleTag: "Sculpture",
    createdAtMs: 4,
    parts: [
      { id: "c_base", name: "Đế đá obsidian", type: "cylinder", position: [0, 0.18, 0], rotationDeg: [0, 0, 0], scale: [1.85, 0.36, 1.85], color: "#0F172A", finish: "glossy", roughness: 0.2, metalness: 0.55 },
      { id: "c_trim", name: "Viền đồng vàng", type: "torus", position: [0, 0.36, 0], rotationDeg: [90, 0, 0], scale: [1.45, 1.45, 0.6], color: "#F59E0B", finish: "metal", roughness: 0.18, metalness: 0.95 },
      { id: "c_pillar", name: "Trụ pha lê chính", type: "octahedron", position: [0, 1.85, 0], rotationDeg: [0, 22, 0], scale: [0.72, 1.65, 0.72], color: "#60A5FA", finish: "glass", roughness: 0.06, metalness: 0.1, opacity: 0.62, motion: "float" },
      { id: "c_core", name: "Nhân năng lượng", type: "dodecahedron", position: [0, 1.85, 0], rotationDeg: [0, 0, 0], scale: [0.36, 0.36, 0.36], color: "#38BDF8", finish: "emissive", roughness: 0.15, metalness: 0.2, emissive: "#2563EB", emissiveIntensity: 2.0, motion: "spinY" },
      { id: "c_ring1", name: "Vòng quỹ đạo 1", type: "torus", position: [0, 1.85, 0], rotationDeg: [68, 20, 0], scale: [1.28, 1.28, 0.42], color: "#FBBF24", finish: "metal", roughness: 0.16, metalness: 0.95, motion: "spinY" },
      { id: "c_ring2", name: "Vòng quỹ đạo 2", type: "torus", position: [0, 1.85, 0], rotationDeg: [-58, -18, 0], scale: [1.56, 1.56, 0.32], color: "#CBD5E1", finish: "metal", roughness: 0.2, metalness: 0.92, motion: "spinX" },
      { id: "c_sat_l", name: "Tinh thể phụ trái", type: "pyramid", position: [-1.1, 0.78, 0.6], rotationDeg: [0, 14, -12], scale: [0.34, 0.95, 0.34], color: "#A78BFA", finish: "emissive", roughness: 0.18, metalness: 0.2, emissive: "#7C3AED", emissiveIntensity: 1.2 },
      { id: "c_sat_r", name: "Tinh thể phụ phải", type: "pyramid", position: [1.1, 0.78, -0.55], rotationDeg: [0, -28, 14], scale: [0.32, 0.85, 0.32], color: "#34D399", finish: "emissive", roughness: 0.18, metalness: 0.2, emissive: "#059669", emissiveIntensity: 1.2 },
    ],
  },
];

export const AI_3D_IDEAS = [
  "Siêu xe thể thao tương lai",
  "Lâu đài pha lê trên đảo bay",
  "Đèn bàn kiến trúc hiện đại",
  "Tháp truyền hình Landmark",
  "Drone giao hàng 4 cánh",
];
