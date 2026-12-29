import type { ChatSession } from "./chatStore";

export type UserMood = "stressed" | "happy" | "focused" | "neutral";

export type SlashMode =
  | "serious"
  | "minion"
  | "trend"
  | "normal";

export interface MemoryFact {
  id: string;
  text: string;
  category: "Thói quen" | "Kỹ thuật" | "Dự án" | "Cá nhân";
  enabled: boolean;
  createdAtMs: number;
}

export interface BossMemory {
  facts: MemoryFact[];
  preferredLanguages: Record<string, number>;
  hourBuckets: Record<string, number>; // "morning" | "afternoon" | "evening" | "late_night"
  totalMessagesObserved: number;
  lastUpdatedAtMs: number;
}

const MEMORY_KEY = "one_gpt_boss_memory_v1";
const LEGACY_MEMORY_KEY = "minion_gpt_boss_memory_v1";

const DEFAULT_MEMORY: BossMemory = {
  facts: [],
  preferredLanguages: {},
  hourBuckets: {},
  totalMessagesObserved: 0,
  lastUpdatedAtMs: Date.now(),
};

const HOUR_BUCKET_LABELS: Record<string, string> = {
  morning: "Buổi sáng (05:00–11:59)",
  afternoon: "Buổi chiều (12:00–17:59)",
  evening: "Buổi tối (18:00–22:59)",
  late_night: "Đêm muộn (23:00–04:59)",
};

const LANG_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "TypeScript", regex: /\b(typescript|\.tsx?\b|tsconfig)\b/i },
  { label: "JavaScript", regex: /\b(javascript|node\.?js|\.jsx?\b|express)\b/i },
  { label: "React", regex: /\b(react|next\.?js|tailwind|vite)\b/i },
  { label: "Python", regex: /\b(python|fastapi|django|flask|pandas|\.py\b)\b/i },
  { label: "SQL", regex: /\b(sql|postgres|mysql|sqlite|drizzle|prisma)\b/i },
  { label: "Java / Spring", regex: /\b(java|spring boot|\.java\b)\b/i },
  { label: "C# / .NET", regex: /\b(c#|csharp|\.net|dotnet)\b/i },
  { label: "C++", regex: /\b(c\+\+|cpp|\.cpp\b)\b/i },
  { label: "Go", regex: /\b(golang|\.go\b)\b/i },
  { label: "Rust", regex: /\b(rust|cargo|\.rs\b)\b/i },
  { label: "PHP / Laravel", regex: /\b(php|laravel|\.php\b)\b/i },
  { label: "Excel / VBA", regex: /\b(excel|vba|google sheets|\.xlsx\b)\b/i },
];

export const SLASH_COMMANDS: Array<{
  cmd: string;
  aliases?: string[];
  mode: SlashMode;
  label: string;
  description: string;
}> = [
  {
    cmd: "/serious",
    aliases: ["/congviec"],
    mode: "serious",
    label: "Cố vấn sắc bén",
    description: "Lột xác thành cố vấn tài chính/luật sư lạnh lùng, chuẩn xác, 0% đùa cợt.",
  },
  {
    cmd: "/creative",
    aliases: ["/fun", "/chaos"],
    mode: "minion",
    label: "Sáng tạo & năng động",
    description: "Bật chế độ vui vẻ, giàu ý tưởng và tràn đầy năng lượng tích cực.",
  },
  {
    cmd: "/trend",
    mode: "trend",
    label: "Bắt trend MXH VN",
    description: "Giao tiếp dí dỏm, cập nhật tiếng lóng & xu hướng Việt Nam mới nhất.",
  },
  {
    cmd: "/normal",
    mode: "normal",
    label: "Cân bằng mặc định",
    description: "Trở về tông giọng ấm áp, thông minh mặc định của One GPT.",
  },
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createMemoryFact(
  text: string,
  category: MemoryFact["category"] = "Thói quen"
): MemoryFact {
  return {
    id: makeId("mem"),
    text: text.trim().slice(0, 280),
    category,
    enabled: true,
    createdAtMs: Date.now(),
  };
}

export function loadBossMemory(): BossMemory {
  try {
    const raw =
      localStorage.getItem(MEMORY_KEY) ||
      localStorage.getItem(LEGACY_MEMORY_KEY);
    if (!raw) return DEFAULT_MEMORY;
    const parsed = JSON.parse(raw) as Partial<BossMemory>;
    return {
      facts: Array.isArray(parsed.facts)
        ? parsed.facts
            .filter(
              (f): f is MemoryFact =>
                Boolean(f) &&
                typeof f.id === "string" &&
                typeof f.text === "string" &&
                Boolean(f.text.trim())
            )
            .slice(0, 40)
            .map((f) => ({
              ...f,
              enabled: f.enabled !== false,
              category:
                f.category === "Kỹ thuật" ||
                f.category === "Dự án" ||
                f.category === "Cá nhân"
                  ? f.category
                  : "Thói quen",
            }))
        : [],
      preferredLanguages:
        parsed.preferredLanguages && typeof parsed.preferredLanguages === "object"
          ? parsed.preferredLanguages
          : {},
      hourBuckets:
        parsed.hourBuckets && typeof parsed.hourBuckets === "object"
          ? parsed.hourBuckets
          : {},
      totalMessagesObserved: Number(parsed.totalMessagesObserved) || 0,
      lastUpdatedAtMs: Number(parsed.lastUpdatedAtMs) || Date.now(),
    };
  } catch {
    return DEFAULT_MEMORY;
  }
}

export function saveBossMemory(memory: BossMemory): void {
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // ignore storage quota errors
  }
}

function getCurrentHourBucket(hour: number): string {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 23) return "evening";
  return "late_night";
}

export function detectMemoryFactFromMessage(
  rawText: string
): { factText: string; category: MemoryFact["category"] } | null {
  const clean = rawText.trim();
  if (clean.length < 10 || clean.length > 260) return null;
  const lower = clean.toLowerCase();

  const prefixes = [
    "nhớ rằng",
    "hãy nhớ",
    "ghi nhớ",
    "nhớ giùm",
    "nhớ giúp",
    "lưu ý rằng",
  ];
  const matchedPrefix = prefixes.find((p) => lower.startsWith(p));
  if (!matchedPrefix) return null;

  const rest = clean
    .slice(matchedPrefix.length)
    .replace(/^[:,\s]+/, "")
    .trim();
  if (rest.length < 4) return null;

  let category: MemoryFact["category"] = "Thói quen";
  if (/(code|ngôn ngữ|framework|typescript|python|react|sql|api|repo)/i.test(rest)) {
    category = "Kỹ thuật";
  } else if (/(dự án|app|website|khách hàng|hợp đồng|deadline|sản phẩm)/i.test(rest)) {
    category = "Dự án";
  } else if (/(tên|tuổi|sinh nhật|ở |sống|mình thích|tôi thích|ghét)/i.test(rest)) {
    category = "Cá nhân";
  }

  return { factText: rest, category };
}

export function observeBossInteraction(
  prev: BossMemory,
  rawText: string,
  attachmentNames: string[] = []
): BossMemory {
  const combinedText = `${rawText} ${attachmentNames.join(" ")}`;
  const nextLangs = { ...prev.preferredLanguages };
  for (const item of LANG_PATTERNS) {
    if (item.regex.test(combinedText)) {
      nextLangs[item.label] = (nextLangs[item.label] || 0) + 1;
    }
  }

  const bucket = getCurrentHourBucket(new Date().getHours());
  const nextBuckets = {
    ...prev.hourBuckets,
    [bucket]: (prev.hourBuckets[bucket] || 0) + 1,
  };

  let nextFacts = prev.facts;
  const detectedFact = detectMemoryFactFromMessage(rawText);
  if (detectedFact) {
    const norm = detectedFact.factText.toLowerCase();
    const exists = prev.facts.some((f) => f.text.trim().toLowerCase() === norm);
    if (!exists) {
      nextFacts = [
        createMemoryFact(detectedFact.factText, detectedFact.category),
        ...prev.facts,
      ].slice(0, 40);
    }
  }

  return {
    facts: nextFacts,
    preferredLanguages: nextLangs,
    hourBuckets: nextBuckets,
    totalMessagesObserved: prev.totalMessagesObserved + 1,
    lastUpdatedAtMs: Date.now(),
  };
}

export function getTopLanguages(memory: BossMemory, limit = 5): string[] {
  return Object.entries(memory.preferredLanguages)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([lang]) => lang);
}

export function getTopWorkHoursLabel(memory: BossMemory): string | null {
  const entries = Object.entries(memory.hourBuckets).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return null;
  return HOUR_BUCKET_LABELS[entries[0][0]] || null;
}

export function detectUserMood(
  rawText: string,
  hour = new Date().getHours()
): { mood: UserMood; label: string; hint: string } {
  const lower = rawText.toLowerCase();

  const stressedScore =
    (/(deadline|gấp|khẩn|cứu|áp lực|stress|mệt|kiệt sức|đau đầu|cháy máy|căng|trễ|muộn|lỗi hoài|bug hoài|không chạy|bế tắc|chán|nản|toang)/i.test(
      lower
    )
      ? 2
      : 0) +
    (/(nhanh lên|lẹ|liền|ngay bây giờ|giúp gấp|gấp lắm)/i.test(lower) ? 1 : 0) +
    (rawText.includes("!!!") || rawText.includes("???") ? 1 : 0) +
    (hour >= 23 || hour < 5 ? 1 : 0);

  if (stressedScore >= 2) {
    return {
      mood: "stressed",
      label: "Đang gấp / căng thẳng",
      hint: "Ưu tiên ngắn gọn, đi thẳng vào giải pháp, không rườm rà.",
    };
  }

  if (
    /(vui|tuyệt|đỉnh|xuất sắc|quá ngon|xong rồi|thành công|ăn mừng|haha|hehe|hihi|=\)\)|:d|<3|yêu|cảm ơn nhiều|ngon lành|okla|đã quá|chill)/i.test(
      lower
    )
  ) {
    return {
      mood: "happy",
      label: "Đang vui vẻ",
      hint: "Tăng năng lượng tích cực, dí dỏm và ăn mừng cùng sếp.",
    };
  }

  if (
    /(phân tích|báo cáo|hợp đồng|kiến trúc|tối ưu|refactor|excel|pptx|slide|bảng|thuật toán|chứng minh|tài chính|pháp lý)/i.test(
      lower
    )
  ) {
    return {
      mood: "focused",
      label: "Đang tập trung cao",
      hint: "Trình bày rõ ràng, có cấu trúc, chuẩn xác tối đa.",
    };
  }

  return {
    mood: "neutral",
    label: "Bình thường",
    hint: "Nhịp độ tự nhiên, dễ gần.",
  };
}

export function parseSlashCommand(rawText: string): {
  mode: SlashMode;
  command: string;
  remainder: string;
} | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith("/")) return null;
  const match = /^(\/[a-zA-Z0-9_-]+)(?:\s+([\s\S]*))?$/.exec(trimmed);
  if (!match) return null;
  const cmd = match[1].toLowerCase();
  const remainder = (match[2] || "").trim();

  for (const def of SLASH_COMMANDS) {
    if (def.cmd === cmd || def.aliases?.includes(cmd)) {
      return { mode: def.mode, command: cmd, remainder };
    }
  }
  return null;
}

export function buildMemoryPayload(
  memory: BossMemory,
  sessions: ChatSession[],
  activeSessionId: string | null,
  mood: UserMood
) {
  const pastProjects = sessions
    .filter((s) => s.sessionId !== activeSessionId && s.title?.trim())
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .slice(0, 10)
    .map((s) => ({
      title: s.title.slice(0, 100),
      preview: (s.lastMessagePreview || "").slice(0, 160),
      updatedDate: new Date(s.updatedAtMs).toLocaleDateString("vi-VN"),
    }));

  return {
    facts: memory.facts
      .filter((f) => f.enabled && f.text.trim())
      .slice(0, 20)
      .map((f) => `[${f.category}] ${f.text.slice(0, 260)}`),
    preferredLanguages: getTopLanguages(memory, 5),
    topWorkHours: getTopWorkHoursLabel(memory),
    pastProjects,
    mood,
  };
}
