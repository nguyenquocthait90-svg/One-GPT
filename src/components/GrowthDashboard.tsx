import React, { useMemo, useState } from "react";
import {
  Activity,
  Award,
  BarChart3,
  Calculator,
  Check,
  Copy,
  Database,
  Flame,
  Gauge,
  Layers,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap,
  RotateCw,
  Share2,
} from "lucide-react";
import {
  applyDailySpinReward,
  canSpinToday,
  computeStreakDays,
  getLevelInfo,
  recordReferralShare,
  type GrowthStats,
} from "../lib/growthStore";

interface GrowthDashboardProps {
  stats: GrowthStats;
  sessionCount: number;
  onUpdateStats: (next: GrowthStats) => void;
  onAskOneGpt: (prompt: string) => void;
}

const SPIN_REWARDS = [
  { label: "Tốc độ tia chớp", xp: 50, color: "#2563EB" },
  { label: "Năng lượng sáng tạo", xp: 30, color: "#0EA5E9" },
  { label: "Học tập bền bỉ", xp: 40, color: "#6366F1" },
  { label: "Tư duy sắc bén", xp: 60, color: "#0F172A" },
  { label: "Bứt phá hôm nay", xp: 80, color: "#10B981" },
  { label: "Khởi động nhanh", xp: 25, color: "#475569" },
];

const MASTER_PILLARS = [
  {
    id: "tech",
    title: "1. Công nghệ & Hạ tầng",
    subtitle: "The Spine & Brain",
    Icon: ShieldCheck,
    items: [
      "Microservices & Cloud-Native (Kubernetes auto-scale 10–100x)",
      "AI Core & AI Agents (CSKH 24/7, Recommendation, Automation)",
      "Zero-Trust Security (E2EE, RBAC đa tầng, chống DDoS, GDPR/SOC2)",
    ],
    prompt:
      "Hãy thiết kế kiến trúc tổng thể cho Trụ cột 1 (Công nghệ & Hạ tầng): Microservices trên Kubernetes, AI Agents tự động hóa và Zero-Trust Security (E2EE, RBAC, GDPR/SOC2) kèm sơ đồ luồng và checklist triển khai thực tế.",
  },
  {
    id: "ux",
    title: "2. Trải nghiệm & Giao diện",
    subtitle: "The Face & Experience",
    Icon: Layers,
    items: [
      "Omnichannel & Cross-Platform (Web, iOS, Android, Desktop)",
      "Hyper-Personalization UX (Dark/Light thông minh, dashboard cá nhân)",
      "Sub-second Latency (tối ưu DB query, Redis Caching, Edge Computing)",
    ],
    prompt:
      "Hãy tư vấn chi tiết kiến trúc Trụ cột 2 (Trải nghiệm & Giao diện): chiến lược đồng bộ Web/Mobile/Desktop (React Native/Flutter), Hyper-Personalization UX và các kỹ thuật đạt Sub-second Latency dưới 1 giây.",
  },
  {
    id: "growth",
    title: "3. Kinh doanh & Tăng trưởng",
    subtitle: "The Heart & Monetization",
    Icon: TrendingUp,
    items: [
      "Advanced Funnel & Growth Loops (Referral Viral, Gamification)",
      "Monetization Engine (Subscription, IAP, Affiliate)",
      "Thanh toán đa cổng (Stripe, MoMo, VNPay, Crypto)",
    ],
    prompt:
      "Hãy xây dựng kế hoạch Trụ cột 3 (Kinh doanh & Tăng trưởng): thiết kế Referral Viral Loop, cơ chế Gamification giữ chân người dùng và kiến trúc Monetization tích hợp Subscription, Affiliate, Stripe/MoMo/VNPay.",
  },
  {
    id: "data",
    title: "4. Dữ liệu & Quản trị",
    subtitle: "The Data Intelligence",
    Icon: Database,
    items: [
      "Real-time BI Dashboard (Doanh thu, CAC, LTV, Churn Rate)",
      "Data Lakehouse lưu trữ & chuẩn hóa hành vi người dùng",
      "Machine Learning dự báo xu hướng thị trường & churn",
    ],
    prompt:
      "Hãy thiết kế kiến trúc Trụ cột 4 (Dữ liệu & Quản trị): mô hình Data Lakehouse, định nghĩa KPI cho Real-time BI Dashboard (Revenue, CAC, LTV, Churn) và pipeline Machine Learning dự báo rời bỏ khách hàng.",
  },
];

export const GrowthDashboard: React.FC<GrowthDashboardProps> = ({
  stats,
  sessionCount,
  onUpdateStats,
  onAskOneGpt,
}) => {
  // BI Calculator user-controlled inputs (empty-safe defaults clearly editable by user)
  const [arpu, setArpu] = useState("490000");
  const [grossMargin, setGrossMargin] = useState("75");
  const [monthlyMarketingSpend, setMonthlyMarketingSpend] = useState("20000000");
  const [newCustomers, setNewCustomers] = useState("50");
  const [monthlyChurnPct, setMonthlyChurnPct] = useState("5");

  const [copiedRef, setCopiedRef] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [spinDeg, setSpinDeg] = useState(0);
  const [spinResult, setSpinResult] = useState<string | null>(null);

  const streak = useMemo(() => computeStreakDays(stats.activeDays), [stats.activeDays]);
  const levelInfo = useMemo(() => getLevelInfo(stats.xp), [stats.xp]);
  const spinAvailable = canSpinToday(stats);

  // Real latency stats from actual SSE calls
  const latencyMetrics = useMemo(() => {
    const samples = stats.latencySamples;
    if (samples.length === 0) {
      return {
        avgSec: null as number | null,
        avgTtfbSec: null as number | null,
        fastestSec: null as number | null,
        under3sPct: null as number | null,
        recent: [] as typeof samples,
      };
    }
    const avgMs = samples.reduce((s, x) => s + x.latencyMs, 0) / samples.length;
    const avgTtfb = samples.reduce((s, x) => s + x.ttfbMs, 0) / samples.length;
    const fastestMs = Math.min(...samples.map((x) => x.latencyMs));
    const under3s = samples.filter((x) => x.latencyMs <= 3000).length;
    return {
      avgSec: Number((avgMs / 1000).toFixed(2)),
      avgTtfbSec: Number((avgTtfb / 1000).toFixed(2)),
      fastestSec: Number((fastestMs / 1000).toFixed(2)),
      under3sPct: Math.round((under3s / samples.length) * 100),
      recent: samples.slice(-10),
    };
  }, [stats.latencySamples]);

  // Real unlocked badges
  const badges = useMemo(
    () => [
      {
        id: "first",
        name: "Khởi động nhanh",
        desc: "Gửi ít nhất 1 tin nhắn",
        unlocked: stats.totalMessagesSent >= 1,
      },
      {
        id: "speed3s",
        name: "Tốc độ ≤ 3s",
        desc: "Có phản hồi hoàn tất dưới 3 giây",
        unlocked: stats.latencySamples.some((s) => s.latencyMs <= 3000),
      },
      {
        id: "power10",
        name: "Tư duy sắc bén",
        desc: "Gửi đủ 10 tin nhắn",
        unlocked: stats.totalMessagesSent >= 10,
      },
      {
        id: "sessions3",
        name: "Đa nhiệm chuyên nghiệp",
        desc: "Tạo từ 3 cuộc trò chuyện trở lên",
        unlocked: sessionCount >= 3,
      },
      {
        id: "streak2",
        name: "Nhịp độ bền bỉ",
        desc: "Chuỗi hoạt động từ 2 ngày liên tiếp",
        unlocked: streak >= 2,
      },
      {
        id: "referral",
        name: "Đại sứ tăng trưởng",
        desc: "Chia sẻ link giới thiệu bạn bè",
        unlocked: stats.referralShares >= 1,
      },
    ],
    [stats, sessionCount, streak]
  );

  // Real Unit Economics computation from user inputs
  const biMetrics = useMemo(() => {
    const arpuVal = Math.max(0, Number(arpu) || 0);
    const marginRatio = Math.min(1, Math.max(0.01, (Number(grossMargin) || 0) / 100));
    const spendVal = Math.max(0, Number(monthlyMarketingSpend) || 0);
    const custVal = Math.max(1, Number(newCustomers) || 1);
    const churnRatio = Math.min(1, Math.max(0.005, (Number(monthlyChurnPct) || 5) / 100));

    const cac = spendVal / custVal;
    const grossMonthlyProfitPerCust = arpuVal * marginRatio;
    const ltv = grossMonthlyProfitPerCust / churnRatio;
    const ratio = cac > 0 ? ltv / cac : 0;
    const paybackMonths =
      grossMonthlyProfitPerCust > 0 ? cac / grossMonthlyProfitPerCust : 0;

    return {
      cac: Math.round(cac),
      ltv: Math.round(ltv),
      ratio: Number(ratio.toFixed(2)),
      paybackMonths: Number(paybackMonths.toFixed(1)),
      monthlyRev: Math.round(arpuVal * custVal),
      status:
        ratio >= 3
          ? { label: "Tối ưu (LTV:CAC ≥ 3x)", color: "text-emerald-600 bg-emerald-50 border-emerald-200" }
          : ratio >= 1.5
            ? { label: "Chấp nhận được (Cần tối ưu)", color: "text-[#1D4ED8] bg-[#EFF6FF] border-[#DBEAFE]" }
            : { label: "Cảnh báo rủi ro (LTV thấp)", color: "text-rose-600 bg-rose-50 border-rose-200" },
    };
  }, [arpu, grossMargin, monthlyMarketingSpend, newCustomers, monthlyChurnPct]);

  const handleCopyReferral = async () => {
    const shareUrl = `${window.location.origin}/?ref=onegpt-${stats.xp}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      const next = recordReferralShare(stats);
      onUpdateStats(next);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSpin = () => {
    if (spinning || !spinAvailable) return;
    setSpinning(true);
    setSpinResult(null);
    const chosenIdx = Math.floor(Math.random() * SPIN_REWARDS.length);
    const sliceAngle = 360 / SPIN_REWARDS.length;
    const target = 360 * 5 + (360 - (chosenIdx * sliceAngle + sliceAngle / 2));
    setSpinDeg((prev) => prev + target);

    setTimeout(() => {
      const reward = SPIN_REWARDS[chosenIdx];
      const next = applyDailySpinReward(stats, reward.label, reward.xp);
      onUpdateStats(next);
      setSpinResult(`Nhận +${reward.xp} XP · ${reward.label}`);
      setSpinning(false);
    }, 3200);
  };

  const formatVnd = (n: number) => `${n.toLocaleString("vi-VN")} ₫`;

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white">
            <BarChart3 className="h-5 w-5 text-[#60A5FA]" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              Tăng trưởng, Tốc độ &amp; 4 Trụ Cột Master
            </h2>
            <p className="text-xs text-[#64748B]">
              Số liệu đo thực tế từ phiên làm việc của bạn · Công cụ tính Unit Economics BI thời gian thực
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3.5 py-2 text-xs font-semibold text-[#1D4ED8]">
          <Zap className="h-4 w-4 text-[#2563EB]" />
          <span>Chế độ Turbo: mục tiêu ≤ 3s/tin</span>
        </div>
      </div>

      {/* Real KPI Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Tốc độ TB / tin</span>
            <Gauge className="h-4 w-4 text-[#2563EB]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
            {latencyMetrics.avgSec !== null ? `${latencyMetrics.avgSec}s` : "—"}
          </div>
          <div className="mt-1 text-[11px] text-[#64748B]">
            {latencyMetrics.avgTtfbSec !== null
              ? `TTFB TB: ${latencyMetrics.avgTtfbSec}s · ${latencyMetrics.under3sPct}% ≤ 3s`
              : "Chat thêm để đo tốc độ thật"}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Phản hồi nhanh nhất</span>
            <Activity className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
            {latencyMetrics.fastestSec !== null ? `${latencyMetrics.fastestSec}s` : "—"}
          </div>
          <div className="mt-1 text-[11px] text-[#64748B]">
            {stats.latencySamples.length} mẫu đo thực tế
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Chuỗi ngày hoạt động</span>
            <Flame className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
            {streak} ngày
          </div>
          <div className="mt-1 text-[11px] text-[#64748B]">
            Tổng: {stats.totalMessagesSent} tin nhắn · {sessionCount} phiên
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Cấp độ One GPT</span>
            <Award className="h-4 w-4 text-[#2563EB]" />
          </div>
          <div className="mt-2 font-display text-xl font-bold text-[#0F172A]">
            Lv.{levelInfo.level} · {levelInfo.title}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
            <div
              className="h-full rounded-full bg-[#2563EB] transition-all"
              style={{ width: `${levelInfo.progressPct}%` }}
            />
          </div>
          <div className="mt-1 font-mono text-[10.5px] text-[#64748B] tabular-nums">
            {stats.xp} XP ({levelInfo.currentXp}/{levelInfo.nextLevelXp} lên cấp)
          </div>
        </div>
      </div>

      {/* Real Latency History Chart */}
      {latencyMetrics.recent.length > 0 && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Biểu đồ tốc độ phản hồi thực tế (10 tin gần nhất)
              </h3>
              <p className="text-[11.5px] text-[#64748B]">
                Cột xanh = hoàn tất ≤ 3.0s · Cột xám = trên 3.0s
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#2563EB]">
              Mục tiêu: ≤ 3.0s
            </span>
          </div>

          <div className="mt-4 flex h-32 items-end gap-2 border-b border-[#E2E8F0] pb-2">
            {latencyMetrics.recent.map((sample, idx) => {
              const sec = sample.latencyMs / 1000;
              const maxSec = Math.max(
                4,
                ...latencyMetrics.recent.map((s) => s.latencyMs / 1000)
              );
              const pct = Math.max(12, Math.round((sec / maxSec) * 100));
              const fast = sec <= 3;
              return (
                <div
                  key={`${sample.atMs}-${idx}`}
                  className="flex flex-1 flex-col items-center gap-1"
                  title={`${sec.toFixed(2)}s (TTFB ${(sample.ttfbMs / 1000).toFixed(2)}s) · ${sample.model}`}
                >
                  <span className="font-mono text-[10px] font-medium text-[#64748B] tabular-nums">
                    {sec.toFixed(1)}s
                  </span>
                  <div
                    className={`w-full max-w-[36px] rounded-t-md transition-all ${
                      fast ? "bg-[#2563EB]" : "bg-[#64748B]"
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Gamification + Referral Row */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Daily Spin Wheel */}
        <div className="flex flex-col items-center rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="w-full">
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Vòng quay XP hàng ngày (Gamification)
            </h3>
            <p className="text-xs text-[#64748B]">
              1 lượt miễn phí mỗi ngày để duy trì nhịp độ học tập &amp; làm việc.
            </p>
          </div>

          <div className="relative my-5 flex h-44 w-44 items-center justify-center">
            {/* Pointer */}
            <div className="absolute -top-2 z-10 h-0 w-0 border-r-[8px] border-l-[8px] border-t-[14px] border-r-transparent border-l-transparent border-t-[#0F172A]" />
            <div
              className="h-44 w-44 rounded-full border-4 border-[#E2E8F0] shadow-inner transition-transform duration-[3200ms] ease-out"
              style={{
                transform: `rotate(${spinDeg}deg)`,
                background: `conic-gradient(${SPIN_REWARDS.map(
                  (r, i) =>
                    `${r.color} ${i * 60}deg ${(i + 1) * 60}deg`
                ).join(", ")})`,
              }}
            />
            <button
              type="button"
              onClick={handleSpin}
              disabled={!spinAvailable || spinning}
              className="absolute flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-white bg-[#0F172A] text-[10px] font-bold text-white shadow-md transition-colors hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              <RotateCw className={`h-3.5 w-3.5 ${spinning ? "animate-spin" : ""}`} />
              <span>{spinAvailable ? "QUAY" : "XONG"}</span>
            </button>
          </div>

          {spinResult ? (
            <div className="rounded-lg border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8]">
              {spinResult}
            </div>
          ) : (
            <div className="text-xs text-[#64748B]">
              {spinAvailable
                ? "Bấm QUAY để nhận +25 đến +80 XP hôm nay"
                : "Bạn đã nhận lượt quay hôm nay · Quay lại vào ngày mai!"}
            </div>
          )}
        </div>

        {/* Badges & Referral Loop */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div>
            <h3 className="font-display text-sm font-bold text-[#0F172A]">
              Huy hiệu thành tích thực tế
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {badges.map((b) => (
                <div
                  key={b.id}
                  className={`rounded-xl border p-2.5 transition-colors ${
                    b.unlocked
                      ? "border-[#DBEAFE] bg-[#EFF6FF]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] opacity-60"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                    <Award
                      className={`h-3.5 w-3.5 shrink-0 ${
                        b.unlocked ? "text-[#2563EB]" : "text-[#94A3B8]"
                      }`}
                    />
                    <span className="truncate">{b.name}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">{b.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
              <Share2 className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Referral Viral Loop (+25 XP / lượt chia sẻ)</span>
            </div>
            <p className="mt-1 text-[11px] text-[#64748B]">
              Sao chép liên kết mời bạn bè dùng One GPT. Đã chia sẻ:{" "}
              <strong className="font-semibold text-[#0F172A]">
                {stats.referralShares}
              </strong>{" "}
              lần.
            </p>
            <button
              type="button"
              onClick={handleCopyReferral}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
            >
              {copiedRef ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" /> Đã sao chép link giới thiệu
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Sao chép link giới thiệu
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Real-Time BI & Unit Economics Calculator */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
              <Calculator className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Máy tính BI Unit Economics thời gian thực (CAC · LTV · Churn)
              </h3>
              <p className="text-[11.5px] text-[#64748B]">
                Nhập số liệu thật của dự án để tính ngay hiệu quả kinh doanh &amp; thời gian hoàn vốn
              </p>
            </div>
          </div>
          <span
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${biMetrics.status.color}`}
          >
            {biMetrics.status.label}
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Doanh thu/khách/tháng (₫)", value: arpu, set: setArpu },
            { label: "Biên lợi nhuận gộp (%)", value: grossMargin, set: setGrossMargin },
            { label: "Chi phí Marketing/tháng (₫)", value: monthlyMarketingSpend, set: setMonthlyMarketingSpend },
            { label: "Khách mới/tháng", value: newCustomers, set: setNewCustomers },
            { label: "Tỷ lệ rời bỏ Churn (%/tháng)", value: monthlyChurnPct, set: setMonthlyChurnPct },
          ].map((field) => (
            <label key={field.label} className="block space-y-1 text-[11px] font-medium text-[#475569]">
              <span className="block truncate">{field.label}</span>
              <input
                type="number"
                value={field.value}
                onChange={(e) => field.set(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 font-mono text-xs font-semibold text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </label>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="text-[11px] text-[#64748B]">CAC (Chi phí/khách)</div>
            <div className="mt-1 font-mono text-base font-bold text-[#0F172A] tabular-nums">
              {formatVnd(biMetrics.cac)}
            </div>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="text-[11px] text-[#64748B]">LTV (Giá trị vòng đời)</div>
            <div className="mt-1 font-mono text-base font-bold text-[#2563EB] tabular-nums">
              {formatVnd(biMetrics.ltv)}
            </div>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="text-[11px] text-[#64748B]">Tỷ lệ LTV : CAC</div>
            <div className="mt-1 font-mono text-base font-bold text-[#0F172A] tabular-nums">
              {biMetrics.ratio}x
            </div>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="text-[11px] text-[#64748B]">Hoàn vốn CAC (Payback)</div>
            <div className="mt-1 font-mono text-base font-bold text-[#0F172A] tabular-nums">
              {biMetrics.paybackMonths} tháng
            </div>
          </div>
        </div>

        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() =>
              onAskOneGpt(
                `Phân tích Unit Economics thực tế sau đây và đề xuất cách tối ưu CAC, LTV và giảm Churn:\n- ARPU: ${formatVnd(Number(arpu) || 0)}/tháng\n- Biên gộp: ${grossMargin}%\n- Chi phí Marketing: ${formatVnd(Number(monthlyMarketingSpend) || 0)}/tháng\n- Khách mới: ${newCustomers}/tháng\n- Churn: ${monthlyChurnPct}%/tháng\n- Kết quả tính được: CAC = ${formatVnd(biMetrics.cac)}, LTV = ${formatVnd(biMetrics.ltv)}, LTV:CAC = ${biMetrics.ratio}x, Payback = ${biMetrics.paybackMonths} tháng.`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>Phân tích sâu cùng One GPT</span>
          </button>
        </div>
      </div>

      {/* 4 Master Upgrade Pillars */}
      <div className="space-y-3">
        <h3 className="font-display text-sm font-bold text-[#0F172A]">
          4 Trụ Cột Nâng Cấp Toàn Diện (Master Upgrade Pillars)
        </h3>
        <div className="grid gap-3 md:grid-cols-2">
          {MASTER_PILLARS.map(({ id, title, subtitle, Icon, items, prompt }) => (
            <div
              key={id}
              className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <div className="font-display text-sm font-bold text-[#0F172A]">
                      {title}
                    </div>
                    <div className="text-[11px] font-medium text-[#64748B]">
                      {subtitle}
                    </div>
                  </div>
                </div>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-xs leading-relaxed text-[#475569]">
                  {items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => onAskOneGpt(prompt)}
                className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#2563EB] hover:text-[#2563EB]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>Tư vấn triển khai trụ cột này</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
