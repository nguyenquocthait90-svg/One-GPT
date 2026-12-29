export type KnowledgeDomain =
  | "Lập trình"
  | "Y khoa"
  | "Pháp lý"
  | "Kinh tế & Tài chính"
  | "Nội bộ / Công ty"
  | "Marketing"
  | "Khác";

export interface KnowledgeDoc {
  id: string;
  title: string;
  domain: KnowledgeDomain;
  content: string;
  fileName?: string;
  enabled: boolean;
  updatedAtMs: number;
}

export type TonePresetId =
  | "minion_warm"
  | "strict_formal"
  | "concise_exec"
  | "teacher"
  | "creative";

export type DetailLevel = "concise" | "balanced" | "deep";

export interface ToneRule {
  id: string;
  text: string;
  enabled: boolean;
}

export interface ToneConfig {
  preset: TonePresetId;
  humorLevel: 0 | 1 | 2 | 3;
  detailLevel: DetailLevel;
  addressing: string;
  rules: ToneRule[];
  trendMode?: boolean;
  moodAdaptation?: boolean;
}

export interface ExportTemplate {
  id: string;
  name: string;
  extension: string;
  mimeType: string;
  instructions: string;
  enabled: boolean;
  isPreset?: boolean;
}

export interface AssistantConfig {
  knowledgeDocs: KnowledgeDoc[];
  tone: ToneConfig;
  exportTemplates: ExportTemplate[];
}

export const KNOWLEDGE_DOMAINS: KnowledgeDomain[] = [
  "Lập trình",
  "Y khoa",
  "Pháp lý",
  "Kinh tế & Tài chính",
  "Nội bộ / Công ty",
  "Marketing",
  "Khác",
];

export const TONE_PRESETS: Array<{
  id: TonePresetId;
  label: string;
  description: string;
  humorLevel: 0 | 1 | 2 | 3;
  detailLevel: DetailLevel;
  addressing: string;
}> = [
  {
    id: "minion_warm",
    label: "One GPT thông minh & gần gũi",
    description: "Thân thiện, dễ hiểu, giữ năng lượng tích cực nhưng vẫn chuẩn xác và chuyên sâu.",
    humorLevel: 2,
    detailLevel: "balanced",
    addressing: "Mình / Bạn",
  },
  {
    id: "strict_formal",
    label: "Nghiêm túc 100%",
    description: "Chuẩn mực, khách quan, tuyệt đối không đùa cợt — phù hợp hợp đồng & báo cáo.",
    humorLevel: 0,
    detailLevel: "deep",
    addressing: "Tôi / Quý anh chị (hoặc Bạn)",
  },
  {
    id: "concise_exec",
    label: "Ngắn gọn, súc tích",
    description: "Đi thẳng vào kết luận, gạch đầu dòng rõ ràng, tối ưu thời gian đọc.",
    humorLevel: 0,
    detailLevel: "concise",
    addressing: "Tôi / Bạn",
  },
  {
    id: "teacher",
    label: "Sư phạm dễ hiểu",
    description: "Giải thích từng bước, kèm ví dụ thực tế và so sánh trực quan.",
    humorLevel: 1,
    detailLevel: "deep",
    addressing: "Mình / Bạn",
  },
  {
    id: "creative",
    label: "Sáng tạo & truyền cảm",
    description: "Giàu hình ảnh, ý tưởng mới lạ, phù hợp viết nội dung & marketing.",
    humorLevel: 2,
    detailLevel: "balanced",
    addressing: "Mình / Bạn",
  },
];

export const DEFAULT_EXPORT_TEMPLATES: ExportTemplate[] = [
  {
    id: "tpl_slide_md",
    name: "Đề cương Slide PowerPoint (theo thương hiệu)",
    extension: ".md",
    mimeType: "text/markdown",
    instructions:
      "Trình bày từng slide theo mẫu: ## Slide N: [Tiêu đề] | Mục tiêu | 3–5 ý chính ngắn gọn | Gợi ý hình ảnh/biểu đồ | Speaker notes. Ghi rõ bảng màu/font theo nhận diện thương hiệu nếu được cung cấp.",
    enabled: false,
    isPreset: true,
  },
  {
    id: "tpl_json_app",
    name: "Cấu trúc JSON chuẩn cho dự án app",
    extension: ".json",
    mimeType: "application/json",
    instructions:
      "Xuất JSON hợp lệ 100% (không comment, không trailing comma), dùng khóa camelCase nhất quán, chuẩn hóa ngày theo ISO-8601, luôn bọc dữ liệu chuẩn có cấu trúc rõ ràng sẵn sàng import vào app.",
    enabled: false,
    isPreset: true,
  },
  {
    id: "tpl_ts_style",
    name: "Chuẩn Code Style TypeScript / React",
    extension: ".ts",
    mimeType: "text/typescript",
    instructions:
      "Viết TypeScript strict mode (không dùng any), functional components + hooks, đặt tên PascalCase cho component/type và camelCase cho hàm/biến, xử lý lỗi rõ ràng và xuất đầy đủ file sẵn sàng chạy.",
    enabled: false,
    isPreset: true,
  },
  {
    id: "tpl_report_contract",
    name: "Báo cáo / Hợp đồng hành chính chuẩn",
    extension: ".md",
    mimeType: "text/markdown",
    instructions:
      "Dùng văn phong hành chính/pháp lý nghiêm túc 100%, đánh số mục rõ ràng (1., 1.1., Điều 1, Điều 2...), có phần tóm tắt điều hành, bảng số liệu (nếu có) và khu vực chữ ký/xác nhận ở cuối.",
    enabled: false,
    isPreset: true,
  },
  {
    id: "tpl_csv_excel",
    name: "Bảng dữ liệu CSV chuẩn Excel (UTF-8)",
    extension: ".csv",
    mimeType: "text/csv",
    instructions:
      "Dòng đầu là tên cột rõ nghĩa không trùng lặp, dùng dấu phẩy phân tách, đặt chuỗi chứa dấu phẩy hoặc xuống dòng trong ngoặc kép, không thêm văn bản giải thích vào bên trong nội dung file CSV.",
    enabled: false,
    isPreset: true,
  },
  {
    id: "tpl_svg_brand",
    name: "Đồ họa Vector SVG theo nhận diện",
    extension: ".svg",
    mimeType: "image/svg+xml",
    instructions:
      "Xuất mã SVG tự chứa hợp lệ với viewBox chuẩn, không dùng ảnh ngoài, bảng màu và kiểu chữ đồng bộ theo hướng dẫn thương hiệu của người dùng.",
    enabled: false,
    isPreset: true,
  },
];

export const DEFAULT_ASSISTANT_CONFIG: AssistantConfig = {
  knowledgeDocs: [],
  tone: {
    preset: "minion_warm",
    humorLevel: 2,
    detailLevel: "balanced",
    addressing: "Mình / Bạn",
    rules: [],
    trendMode: false,
    moodAdaptation: true,
  },
  exportTemplates: DEFAULT_EXPORT_TEMPLATES,
};

const STORAGE_KEY = "one_gpt_assistant_config_v1";
const LEGACY_STORAGE_KEY = "minion_gpt_assistant_config_v1";

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createKnowledgeDoc(params: {
  title: string;
  domain: KnowledgeDomain;
  content: string;
  fileName?: string;
}): KnowledgeDoc {
  return {
    id: makeId("doc"),
    title: params.title.trim().slice(0, 120) || "Tài liệu không tên",
    domain: params.domain,
    content: params.content.trim().slice(0, 20000),
    fileName: params.fileName?.slice(0, 120),
    enabled: true,
    updatedAtMs: Date.now(),
  };
}

export function createToneRule(text: string): ToneRule {
  return {
    id: makeId("rule"),
    text: text.trim().slice(0, 300),
    enabled: true,
  };
}

export function createExportTemplate(params: {
  name: string;
  extension: string;
  mimeType: string;
  instructions: string;
}): ExportTemplate {
  const cleanExt = params.extension.trim().startsWith(".")
    ? params.extension.trim().slice(0, 16)
    : `.${params.extension.trim().slice(0, 15) || "txt"}`;
  return {
    id: makeId("tpl"),
    name: params.name.trim().slice(0, 100) || "Mẫu xuất tùy chỉnh",
    extension: cleanExt,
    mimeType: params.mimeType.trim().slice(0, 80) || "text/plain",
    instructions: params.instructions.trim().slice(0, 1500),
    enabled: true,
    isPreset: false,
  };
}

export function loadAssistantConfig(): AssistantConfig {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return DEFAULT_ASSISTANT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AssistantConfig>;

    const knowledgeDocs = Array.isArray(parsed.knowledgeDocs)
      ? parsed.knowledgeDocs
          .filter(
            (d): d is KnowledgeDoc =>
              Boolean(d) &&
              typeof d.id === "string" &&
              typeof d.title === "string" &&
              typeof d.content === "string"
          )
          .slice(0, 20)
          .map((d) => ({
            ...d,
            domain: KNOWLEDGE_DOMAINS.includes(d.domain) ? d.domain : "Khác",
            enabled: d.enabled !== false,
            updatedAtMs: Number(d.updatedAtMs) || Date.now(),
          }))
      : [];

    const rawTone = parsed.tone;
    const presetValid = TONE_PRESETS.some((p) => p.id === rawTone?.preset);
    const tone: ToneConfig = {
      preset: presetValid ? (rawTone!.preset as TonePresetId) : "minion_warm",
      humorLevel:
        rawTone?.humorLevel === 0 ||
        rawTone?.humorLevel === 1 ||
        rawTone?.humorLevel === 2 ||
        rawTone?.humorLevel === 3
          ? rawTone.humorLevel
          : 2,
      detailLevel:
        rawTone?.detailLevel === "concise" ||
        rawTone?.detailLevel === "deep" ||
        rawTone?.detailLevel === "balanced"
          ? rawTone.detailLevel
          : "balanced",
      addressing:
        typeof rawTone?.addressing === "string" && rawTone.addressing.trim()
          ? rawTone.addressing.trim().slice(0, 60)
          : "Mình / Bạn",
      rules: Array.isArray(rawTone?.rules)
        ? rawTone!.rules
            .filter(
              (r): r is ToneRule =>
                Boolean(r) && typeof r.id === "string" && typeof r.text === "string" && Boolean(r.text.trim())
            )
            .slice(0, 20)
            .map((r) => ({
              id: r.id,
              text: r.text.trim().slice(0, 300),
              enabled: r.enabled !== false,
            }))
        : [],
      trendMode: Boolean(rawTone?.trendMode),
      moodAdaptation: rawTone?.moodAdaptation !== false,
    };

    const savedTemplates = Array.isArray(parsed.exportTemplates)
      ? parsed.exportTemplates.filter(
          (t): t is ExportTemplate =>
            Boolean(t) &&
            typeof t.id === "string" &&
            typeof t.name === "string" &&
            typeof t.instructions === "string"
        )
      : [];

    let exportTemplates: ExportTemplate[];
    if (savedTemplates.length === 0) {
      exportTemplates = DEFAULT_EXPORT_TEMPLATES;
    } else {
      const byId = new Map(savedTemplates.map((t) => [t.id, t]));
      const mergedPresets = DEFAULT_EXPORT_TEMPLATES.map((p) =>
        byId.has(p.id) ? { ...p, ...byId.get(p.id)!, isPreset: true } : p
      );
      const customOnes = savedTemplates.filter((t) => !DEFAULT_EXPORT_TEMPLATES.some((p) => p.id === t.id));
      exportTemplates = [...mergedPresets, ...customOnes].slice(0, 20);
    }

    return { knowledgeDocs, tone, exportTemplates };
  } catch {
    return DEFAULT_ASSISTANT_CONFIG;
  }
}

export function saveAssistantConfig(config: AssistantConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Lightweight payload sent to /api/chat containing only enabled entries.
 */
export function buildActiveConfigPayload(config: AssistantConfig) {
  return {
    knowledgeDocs: config.knowledgeDocs
      .filter((d) => d.enabled && d.content.trim())
      .slice(0, 12)
      .map((d) => ({
        title: d.title.slice(0, 120),
        domain: d.domain,
        content: d.content.slice(0, 15000),
      })),
    tone: {
      preset: config.tone.preset,
      humorLevel: config.tone.humorLevel,
      detailLevel: config.tone.detailLevel,
      addressing: config.tone.addressing.slice(0, 60),
      rules: config.tone.rules
        .filter((r) => r.enabled && r.text.trim())
        .slice(0, 15)
        .map((r) => r.text.slice(0, 300)),
      trendMode: Boolean(config.tone.trendMode),
      moodAdaptation: config.tone.moodAdaptation !== false,
    },
    exportTemplates: config.exportTemplates
      .filter((t) => t.enabled && t.instructions.trim())
      .slice(0, 10)
      .map((t) => ({
        name: t.name.slice(0, 100),
        extension: t.extension.slice(0, 16),
        mimeType: t.mimeType.slice(0, 80),
        instructions: t.instructions.slice(0, 1500),
      })),
  };
}

/**
 * Detects direct natural-language tone commands like:
 * "Từ giờ hãy cực kỳ nghiêm túc khi làm báo cáo nhé!"
 */
export function detectToneCommandFromMessage(
  rawText: string
): { ruleText: string; switchStrict: boolean } | null {
  const clean = rawText.trim();
  if (clean.length < 10 || clean.length > 260) return null;
  const lower = clean.toLowerCase();

  const startsLikeDirective =
    lower.startsWith("từ giờ") ||
    lower.startsWith("từ nay") ||
    lower.startsWith("từ bây giờ") ||
    lower.startsWith("kể từ giờ") ||
    lower.startsWith("hãy luôn") ||
    lower.startsWith("luôn luôn ");

  if (!startsLikeDirective) return null;

  const mentionsStyleOrTask =
    lower.includes("nghiêm túc") ||
    lower.includes("hài hước") ||
    lower.includes("vui vẻ") ||
    lower.includes("ngắn gọn") ||
    lower.includes("chi tiết") ||
    lower.includes("phong cách") ||
    lower.includes("giọng văn") ||
    lower.includes("xưng") ||
    lower.includes("báo cáo") ||
    lower.includes("hợp đồng") ||
    lower.includes("trả lời");

  if (!mentionsStyleOrTask) return null;

  const switchStrict =
    lower.includes("cực kỳ nghiêm túc") ||
    lower.includes("nghiêm túc 100%") ||
    lower.includes("hoàn toàn nghiêm túc") ||
    (lower.includes("nghiêm túc") && !lower.includes("khi "));

  return {
    ruleText: clean,
    switchStrict,
  };
}
