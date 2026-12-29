export interface LatencySample {
  ttfbMs: number;
  latencyMs: number;
  model: string;
  atMs: number;
}

export interface GrowthStats {
  totalMessagesSent: number;
  totalRepliesReceived: number;
  referralShares: number;
  activeDays: string[];
  latencySamples: LatencySample[];
  xp: number;
  spinLastDate: string;
  spinHistory: string[];
}

const GROWTH_KEY = "one_gpt_growth_v1";

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createDefaultGrowthStats(): GrowthStats {
  return {
    totalMessagesSent: 0,
    totalRepliesReceived: 0,
    referralShares: 0,
    activeDays: [],
    latencySamples: [],
    xp: 0,
    spinLastDate: "",
    spinHistory: [],
  };
}

export function loadGrowthStats(): GrowthStats {
  try {
    const raw = localStorage.getItem(GROWTH_KEY);
    if (!raw) return createDefaultGrowthStats();
    const parsed = JSON.parse(raw) as Partial<GrowthStats>;
    return {
      totalMessagesSent: Math.max(0, Number(parsed.totalMessagesSent) || 0),
      totalRepliesReceived: Math.max(0, Number(parsed.totalRepliesReceived) || 0),
      referralShares: Math.max(0, Number(parsed.referralShares) || 0),
      activeDays: Array.isArray(parsed.activeDays)
        ? parsed.activeDays.filter((d): d is string => typeof d === "string").slice(-90)
        : [],
      latencySamples: Array.isArray(parsed.latencySamples)
        ? parsed.latencySamples
            .filter(
              (s): s is LatencySample =>
                Boolean(s) &&
                Number.isFinite(Number(s.latencyMs)) &&
                Number.isFinite(Number(s.ttfbMs))
            )
            .slice(-30)
        : [],
      xp: Math.max(0, Number(parsed.xp) || 0),
      spinLastDate: typeof parsed.spinLastDate === "string" ? parsed.spinLastDate : "",
      spinHistory: Array.isArray(parsed.spinHistory)
        ? parsed.spinHistory.filter((x): x is string => typeof x === "string").slice(0, 10)
        : [],
    };
  } catch {
    return createDefaultGrowthStats();
  }
}

export function saveGrowthStats(stats: GrowthStats): void {
  try {
    localStorage.setItem(GROWTH_KEY, JSON.stringify(stats));
  } catch {
    // ignore quota errors
  }
}

export function recordMessageSent(prev: GrowthStats): GrowthStats {
  const today = getTodayKey();
  const activeDays = prev.activeDays.includes(today)
    ? prev.activeDays
    : [...prev.activeDays, today].slice(-90);
  const next: GrowthStats = {
    ...prev,
    totalMessagesSent: prev.totalMessagesSent + 1,
    activeDays,
    xp: prev.xp + 10,
  };
  saveGrowthStats(next);
  return next;
}

export function recordReplyLatency(
  prev: GrowthStats,
  sample: { ttfbMs: number; latencyMs: number; model?: string }
): GrowthStats {
  const entry: LatencySample = {
    ttfbMs: Math.max(1, Math.round(sample.ttfbMs)),
    latencyMs: Math.max(1, Math.round(sample.latencyMs)),
    model: sample.model || "gemini-3.5-flash-lite",
    atMs: Date.now(),
  };
  const bonusXp = entry.latencyMs <= 3000 ? 15 : 5;
  const next: GrowthStats = {
    ...prev,
    totalRepliesReceived: prev.totalRepliesReceived + 1,
    latencySamples: [...prev.latencySamples, entry].slice(-30),
    xp: prev.xp + bonusXp,
  };
  saveGrowthStats(next);
  return next;
}

export function recordReferralShare(prev: GrowthStats): GrowthStats {
  const next: GrowthStats = {
    ...prev,
    referralShares: prev.referralShares + 1,
    xp: prev.xp + 25,
  };
  saveGrowthStats(next);
  return next;
}

export function canSpinToday(stats: GrowthStats): boolean {
  return stats.spinLastDate !== getTodayKey();
}

export function applyDailySpinReward(
  prev: GrowthStats,
  label: string,
  xpReward: number
): GrowthStats {
  const next: GrowthStats = {
    ...prev,
    spinLastDate: getTodayKey(),
    xp: prev.xp + xpReward,
    spinHistory: [`+${xpReward} XP · ${label}`, ...prev.spinHistory].slice(0, 8),
  };
  saveGrowthStats(next);
  return next;
}

export function computeStreakDays(activeDays: string[]): number {
  if (activeDays.length === 0) return 0;
  const set = new Set(activeDays);
  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 90; i++) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, "0");
    const d = String(cursor.getDate()).padStart(2, "0");
    const key = `${y}-${m}-${d}`;
    if (set.has(key)) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      // Allow yesterday to continue streak before today's first action
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function getLevelInfo(xp: number): {
  level: number;
  title: string;
  currentXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  const level = Math.floor(xp / 150) + 1;
  const currentXp = xp % 150;
  const nextLevelXp = 150;
  const titles = [
    "Khởi Tạo",
    "Tăng Tốc",
    "Chiến Lược Gia",
    "Kiến Trúc Sư",
    "Chuyên Gia Omni",
    "Bậc Thầy One GPT",
  ];
  const title = titles[Math.min(titles.length - 1, level - 1)];
  return {
    level,
    title,
    currentXp,
    nextLevelXp,
    progressPct: Math.min(100, Math.round((currentXp / nextLevelXp) * 100)),
  };
}
