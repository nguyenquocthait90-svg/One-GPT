import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  PieChart,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet,
  RotateCcw,
} from "lucide-react";

export type TxType = "income" | "expense";

export interface FinanceTransaction {
  id: string;
  title: string;
  amount: number;
  type: TxType;
  category: string;
  date: string; // YYYY-MM-DD
  note?: string;
}

interface FinanceState {
  transactions: FinanceTransaction[];
  budgets: Record<string, number>;
  isDemo?: boolean;
}

const STORAGE_KEY = "one_gpt_finance_v1";

const INCOME_CATEGORIES = [
  "Lương & Thưởng",
  "Kinh doanh",
  "Freelance / Tư vấn",
  "Đầu tư",
  "Khác",
] as const;

const EXPENSE_CATEGORIES = [
  "Ăn uống",
  "Nhà ở & Tiện ích",
  "Di chuyển",
  "Học tập & Sách",
  "Công nghệ & Phần mềm",
  "Marketing / Vận hành",
  "Giải trí & Sức khỏe",
  "Khác",
] as const;

const DEFAULT_BUDGETS: Record<string, number> = {
  "Ăn uống": 4500000,
  "Nhà ở & Tiện ích": 6500000,
  "Di chuyển": 1500000,
  "Học tập & Sách": 2000000,
  "Công nghệ & Phần mềm": 1500000,
  "Marketing / Vận hành": 5000000,
  "Giải trí & Sức khỏe": 2000000,
  Khác: 1500000,
};

function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

function formatVND(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(amount)) + " ₫";
}

function formatShortVND(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) return `${(amount / 1_000_000_000).toFixed(1)}tỷ`;
  if (abs >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)}tr`;
  if (abs >= 1_000) return `${Math.round(amount / 1_000)}k`;
  return String(Math.round(amount));
}

function buildIllustrativeDemo(): FinanceTransaction[] {
  const now = new Date();
  const ym = (monthsAgo: number, day: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() - monthsAgo, day);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${dd}`;
  };
  return [
    { id: "d1", title: "Doanh thu dự án phần mềm", amount: 28000000, type: "income", category: "Kinh doanh", date: ym(0, 5), note: "Dữ liệu mẫu minh họa" },
    { id: "d2", title: "Tư vấn kiến trúc hệ thống", amount: 9500000, type: "income", category: "Freelance / Tư vấn", date: ym(0, 12) },
    { id: "d3", title: "Thuê văn phòng / nhà ở", amount: 6000000, type: "expense", category: "Nhà ở & Tiện ích", date: ym(0, 3) },
    { id: "d4", title: "Chi phí cloud & API", amount: 1850000, type: "expense", category: "Công nghệ & Phần mềm", date: ym(0, 8) },
    { id: "d5", title: "Ăn uống & gặp đối tác", amount: 3400000, type: "expense", category: "Ăn uống", date: ym(0, 14) },
    { id: "d6", title: "Quảng cáo thử nghiệm", amount: 4200000, type: "expense", category: "Marketing / Vận hành", date: ym(0, 15) },
    { id: "d7", title: "Khóa học tài chính nâng cao", amount: 1600000, type: "expense", category: "Học tập & Sách", date: ym(0, 10) },
    { id: "d8", title: "Doanh thu tháng trước", amount: 24500000, type: "income", category: "Kinh doanh", date: ym(1, 6) },
    { id: "d9", title: "Tổng chi vận hành", amount: 15800000, type: "expense", category: "Marketing / Vận hành", date: ym(1, 18) },
    { id: "d10", title: "Doanh thu & cổ tức", amount: 22000000, type: "income", category: "Đầu tư", date: ym(2, 9) },
    { id: "d11", title: "Chi phí sinh hoạt", amount: 13200000, type: "expense", category: "Nhà ở & Tiện ích", date: ym(2, 16) },
    { id: "d12", title: "Doanh thu dịch vụ", amount: 19800000, type: "income", category: "Freelance / Tư vấn", date: ym(3, 7) },
    { id: "d13", title: "Chi phí cố định", amount: 12400000, type: "expense", category: "Ăn uống", date: ym(3, 19) },
    { id: "d14", title: "Thu nhập dự án", amount: 26000000, type: "income", category: "Kinh doanh", date: ym(4, 11) },
    { id: "d15", title: "Nâng cấp thiết bị", amount: 14900000, type: "expense", category: "Công nghệ & Phần mềm", date: ym(4, 21) },
  ];
}

function loadFinanceState(): FinanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FinanceState>;
      if (Array.isArray(parsed.transactions)) {
        return {
          transactions: parsed.transactions,
          budgets: { ...DEFAULT_BUDGETS, ...(parsed.budgets || {}) },
          isDemo: Boolean(parsed.isDemo),
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    transactions: [],
    budgets: { ...DEFAULT_BUDGETS },
    isDemo: false,
  };
}

interface FinanceStudioProps {
  onAskOneGpt: (prompt: string) => void;
}

export const FinanceStudio: React.FC<FinanceStudioProps> = ({ onAskOneGpt }) => {
  const [state, setState] = useState<FinanceState>(() => loadFinanceState());
  const [txType, setTxType] = useState<TxType>("expense");
  const [title, setTitle] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [filterType, setFilterType] = useState<"all" | TxType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [editingBudgetCat, setEditingBudgetCat] = useState<string | null>(null);
  const [budgetDraft, setBudgetDraft] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  const activeCategories = txType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleSwitchType = (next: TxType) => {
    setTxType(next);
    setCategory(next === "income" ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
  };

  const handleAddTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amountInput.replace(/[^\d.]/g, ""));
    if (!title.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return;

    const newTx: FinanceTransaction = {
      id: `tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      amount: Math.round(numericAmount),
      type: txType,
      category,
      date: date || new Date().toISOString().slice(0, 10),
      note: note.trim() || undefined,
    };

    setState((prev) => ({
      ...prev,
      transactions: [newTx, ...prev.transactions],
    }));
    setTitle("");
    setAmountInput("");
    setNote("");
  };

  const handleDeleteTx = (id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
  };

  const handleLoadDemo = () => {
    setState({
      transactions: buildIllustrativeDemo(),
      budgets: { ...DEFAULT_BUDGETS },
      isDemo: true,
    });
    setConfirmClear(false);
  };

  const handleClearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 4000);
      return;
    }
    setState({ transactions: [], budgets: { ...DEFAULT_BUDGETS }, isDemo: false });
    setConfirmClear(false);
  };

  const currentMonthKey = useMemo(() => new Date().toISOString().slice(0, 7), []);

  const summary = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    let monthIncome = 0;
    let monthExpense = 0;
    const monthByCat: Record<string, number> = {};

    for (const tx of state.transactions) {
      const isCurrentMonth = getMonthKey(tx.date) === currentMonthKey;
      if (tx.type === "income") {
        totalIncome += tx.amount;
        if (isCurrentMonth) monthIncome += tx.amount;
      } else {
        totalExpense += tx.amount;
        if (isCurrentMonth) {
          monthExpense += tx.amount;
          monthByCat[tx.category] = (monthByCat[tx.category] || 0) + tx.amount;
        }
      }
    }

    const netCash = totalIncome - totalExpense;
    const monthNet = monthIncome - monthExpense;
    const savingsRate = monthIncome > 0 ? Math.max(-100, Math.round((monthNet / monthIncome) * 100)) : 0;

    return { totalIncome, totalExpense, netCash, monthIncome, monthExpense, monthNet, savingsRate, monthByCat };
  }, [state.transactions, currentMonthKey]);

  const sixMonthSeries = useMemo(() => {
    const now = new Date();
    const buckets: Array<{ key: string; label: string; income: number; expense: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      buckets.push({
        key,
        label: `T${d.getMonth() + 1}`,
        income: 0,
        expense: 0,
      });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const tx of state.transactions) {
      const bucket = map.get(getMonthKey(tx.date));
      if (!bucket) continue;
      if (tx.type === "income") bucket.income += tx.amount;
      else bucket.expense += tx.amount;
    }
    const maxVal = Math.max(1, ...buckets.flatMap((b) => [b.income, b.expense]));
    return { buckets, maxVal };
  }, [state.transactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...state.transactions]
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      .filter((tx) => {
        if (filterType !== "all" && tx.type !== filterType) return false;
        if (!q) return true;
        return (
          tx.title.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          (tx.note || "").toLowerCase().includes(q)
        );
      });
  }, [state.transactions, filterType, searchQuery]);

  const budgetRows = useMemo(() => {
    return EXPENSE_CATEGORIES.map((cat) => {
      const spent = summary.monthByCat[cat] || 0;
      const limit = state.budgets[cat] ?? DEFAULT_BUDGETS[cat] ?? 1000000;
      const pct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
      return { cat, spent, limit, pct, over: spent > limit };
    });
  }, [summary.monthByCat, state.budgets]);

  const handleSaveBudget = (cat: string) => {
    const val = Number(budgetDraft.replace(/[^\d]/g, ""));
    if (Number.isFinite(val) && val >= 0) {
      setState((prev) => ({
        ...prev,
        budgets: { ...prev.budgets, [cat]: Math.round(val) },
      }));
    }
    setEditingBudgetCat(null);
    setBudgetDraft("");
  };

  const handleExportCsv = () => {
    const header = ["Ngày", "Loại", "Hạng mục", "Nội dung", "Số tiền (VNĐ)", "Ghi chú"];
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = filteredTransactions.map((t) =>
      [
        t.date,
        t.type === "income" ? "Thu" : "Chi",
        t.category,
        t.title,
        t.amount,
        t.note || "",
      ]
        .map(esc)
        .join(",")
    );
    const csv = "\uFEFF" + [header.map(esc).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `one_gpt_tai_chinh_${currentMonthKey}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleAnalyzeWithAI = () => {
    const topCategories = Object.entries(summary.monthByCat)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([k, v]) => `${k}: ${formatVND(v)}`)
      .join(", ");
    const prompt =
      `Hãy đóng vai Cố vấn Tài chính cấp cao của One GPT và phân tích dữ liệu tài chính tháng ${currentMonthKey} của mình` +
      (state.isDemo ? " (lưu ý: đây là dữ liệu mẫu minh họa)" : "") +
      `:\n` +
      `- Tổng thu tháng này: ${formatVND(summary.monthIncome)}\n` +
      `- Tổng chi tháng này: ${formatVND(summary.monthExpense)}\n` +
      `- Dòng tiền ròng: ${formatVND(summary.monthNet)}\n` +
      `- Tỷ lệ tiết kiệm: ${summary.savingsRate}%\n` +
      `- Chi theo hạng mục: ${topCategories || "Chưa có khoản chi"}\n\n` +
      `Hãy đánh giá sức khỏe dòng tiền, chỉ ra 3 điểm tối ưu chi phí cụ thể, gợi ý phân bổ ngân sách theo nguyên tắc 50/30/20 và lập kế hoạch dự phòng/đầu tư ngắn & trung hạn.`;
    onAskOneGpt(prompt);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-[#60A5FA] shadow-xs">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              Quản lý Tài chính Thông minh
            </h2>
            <p className="text-xs text-[#64748B]">
              Theo dõi thu chi, kiểm soát ngân sách &amp; phân tích dòng tiền tháng {currentMonthKey}
              {state.isDemo && " · Đang hiển thị dữ liệu mẫu minh họa"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {state.transactions.length === 0 && (
            <button
              type="button"
              onClick={handleLoadDemo}
              className="flex items-center gap-1.5 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-2 text-xs font-semibold text-[#2563EB] transition-colors hover:bg-[#DBEAFE]"
            >
              <TrendingUp className="h-3.5 w-3.5" />
              <span>Tải dữ liệu mẫu</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredTransactions.length === 0}
            className="flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#1E293B] transition-colors hover:bg-[#F1F5F9] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Xuất CSV</span>
          </button>
          {state.transactions.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                confirmClear
                  ? "border-rose-200 bg-rose-50 text-rose-600"
                  : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F1F5F9]"
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{confirmClear ? "Bấm lần nữa để xóa" : "Đặt lại"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleAnalyzeWithAI}
            className="flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>Phân tích với One GPT</span>
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Thu nhập tháng này</span>
            <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-display text-xl font-bold text-[#0F172A] tabular-nums">
            {formatVND(summary.monthIncome)}
          </div>
          <div className="mt-1 text-[11px] text-[#64748B] tabular-nums">
            Lũy kế: {formatShortVND(summary.totalIncome)} ₫
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Chi tiêu tháng này</span>
            <ArrowUpRight className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 font-display text-xl font-bold text-[#0F172A] tabular-nums">
            {formatVND(summary.monthExpense)}
          </div>
          <div className="mt-1 text-[11px] text-[#64748B] tabular-nums">
            Lũy kế: {formatShortVND(summary.totalExpense)} ₫
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Dòng tiền ròng (Tháng)</span>
            <TrendingUp className={`h-4 w-4 ${summary.monthNet >= 0 ? "text-[#2563EB]" : "text-rose-600"}`} />
          </div>
          <div className="mt-2 font-display text-xl font-bold text-[#0F172A] tabular-nums">
            {summary.monthNet >= 0 ? "+" : ""}
            {formatVND(summary.monthNet)}
          </div>
          <div className="mt-1 text-[11px] text-[#64748B] tabular-nums">
            Số dư ròng: {formatShortVND(summary.netCash)} ₫
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Tỷ lệ tiết kiệm</span>
            <PieChart className="h-4 w-4 text-[#2563EB]" />
          </div>
          <div className="mt-2 font-display text-xl font-bold text-[#0F172A] tabular-nums">
            {summary.savingsRate}%
          </div>
          <div className="mt-1 text-[11px] text-[#64748B]">
            {summary.savingsRate >= 20
              ? "Tối ưu (mục tiêu ≥ 20%)"
              : summary.monthIncome === 0
                ? "Chưa có thu nhập tháng này"
                : "Nên tối ưu thêm chi phí"}
          </div>
        </div>
      </div>

      {/* Charts & Quick Add */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 6-month Cash Flow Bar Chart */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                Biểu đồ dòng tiền 6 tháng gần nhất
              </h3>
              <p className="text-[11px] text-[#64748B]">
                So sánh tổng Thu (xanh) và Chi (xám đậm / đỏ) theo từng tháng
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#475569]">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#2563EB]" />
                Thu nhập
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#94A3B8]" />
                Chi tiêu
              </span>
            </div>
          </div>

          <div className="mt-6 grid h-52 grid-cols-6 items-end gap-3 border-b border-[#E2E8F0] pb-2">
            {sixMonthSeries.buckets.map((b) => {
              const incH = Math.round((b.income / sixMonthSeries.maxVal) * 100);
              const expH = Math.round((b.expense / sixMonthSeries.maxVal) * 100);
              return (
                <div key={b.key} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <div className="flex w-full flex-1 items-end justify-center gap-1.5">
                    <div
                      title={`Thu ${b.label}: ${formatVND(b.income)}`}
                      className="w-3.5 rounded-t-md bg-[#2563EB] transition-all duration-300 sm:w-5"
                      style={{ height: `${b.income > 0 ? Math.max(4, incH) : 0}%` }}
                    />
                    <div
                      title={`Chi ${b.label}: ${formatVND(b.expense)}`}
                      className="w-3.5 rounded-t-md bg-[#94A3B8] transition-all duration-300 sm:w-5"
                      style={{ height: `${b.expense > 0 ? Math.max(4, expH) : 0}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-[#64748B]">{b.label}</span>
                </div>
              );
            })}
          </div>
          {state.transactions.length === 0 && (
            <p className="mt-3 text-center text-xs text-[#64748B]">
              Thêm giao dịch đầu tiên hoặc bấm &ldquo;Tải dữ liệu mẫu&rdquo; để xem biểu đồ trực quan.
            </p>
          )}
        </div>

        {/* Add Transaction Form */}
        <form
          onSubmit={handleAddTransaction}
          className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-5"
        >
          <h3 className="font-display text-sm font-semibold text-[#0F172A]">
            Ghi nhận giao dịch mới
          </h3>

          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1">
            <button
              type="button"
              onClick={() => handleSwitchType("expense")}
              className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                txType === "expense"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              Khoản chi
            </button>
            <button
              type="button"
              onClick={() => handleSwitchType("income")}
              className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                txType === "income"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              Khoản thu
            </button>
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nội dung (vd: Tiền nhà, Doanh thu...)"
            required
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />

          <input
            type="number"
            min={1}
            step="1"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="Số tiền (VNĐ)"
            required
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder-[#64748B] tabular-nums focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />

          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-2 text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
            >
              {activeCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-2 text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú (tùy chọn)"
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
          >
            <Plus className="h-4 w-4 text-[#60A5FA]" />
            <span>Thêm giao dịch</span>
          </button>
        </form>
      </div>

      {/* Budgets & Transactions */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Monthly Budget Limits */}
        <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              Hạn mức ngân sách tháng
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Nhấn vào hạn mức để điều chỉnh trực tiếp
            </p>
          </div>

          <div className="space-y-3">
            {budgetRows.map((row) => (
              <div key={row.cat} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-[#1E293B]">{row.cat}</span>
                  {editingBudgetCat === row.cat ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        value={budgetDraft}
                        onChange={(e) => setBudgetDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveBudget(row.cat);
                          if (e.key === "Escape") setEditingBudgetCat(null);
                        }}
                        autoFocus
                        className="w-24 rounded border border-[#2563EB] bg-white px-1.5 py-0.5 text-[11px] tabular-nums text-[#0F172A]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveBudget(row.cat)}
                        className="rounded bg-[#2563EB] px-1.5 py-0.5 text-[10px] font-semibold text-white"
                      >
                        Lưu
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBudgetCat(row.cat);
                        setBudgetDraft(String(row.limit));
                      }}
                      className="shrink-0 text-[11px] text-[#64748B] tabular-nums hover:text-[#2563EB]"
                      title="Chỉnh hạn mức"
                    >
                      {formatShortVND(row.spent)} / {formatShortVND(row.limit)}
                    </button>
                  )}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      row.over ? "bg-rose-500" : row.pct >= 80 ? "bg-amber-500" : "bg-[#2563EB]"
                    }`}
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Transaction List */}
        <div className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              Lịch sử giao dịch ({filteredTransactions.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm giao dịch..."
                  className="w-40 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pr-2.5 pl-8 text-xs text-[#0F172A] placeholder-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none sm:w-48"
                />
              </div>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as "all" | TxType)}
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="all">Tất cả</option>
                <option value="income">Khoản thu</option>
                <option value="expense">Khoản chi</option>
              </select>
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-10 text-center">
              <Wallet className="h-7 w-7 text-[#64748B]" />
              <p className="mt-2 text-xs font-medium text-[#334155]">
                Chưa có giao dịch phù hợp
              </p>
              <p className="mt-1 text-[11px] text-[#64748B]">
                Ghi nhận giao dịch mới bên trên để bắt đầu quản lý tài chính của bạn.
              </p>
            </div>
          ) : (
            <div className="max-h-96 divide-y divide-[#E2E8F0] overflow-y-auto">
              {filteredTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:bg-[#F8FAFC]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        tx.type === "income"
                          ? "bg-emerald-50 text-emerald-600"
                          : "bg-rose-50 text-rose-600"
                      }`}
                    >
                      {tx.type === "income" ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[#0F172A]">
                        {tx.title}
                      </div>
                      <div className="truncate text-[11px] text-[#64748B]">
                        {tx.category} · {tx.date}
                        {tx.note ? ` · ${tx.note}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        tx.type === "income" ? "text-emerald-600" : "text-[#0F172A]"
                      }`}
                    >
                      {tx.type === "income" ? "+" : "-"}
                      {formatVND(tx.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteTx(tx.id)}
                      aria-label={`Xóa ${tx.title}`}
                      className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
