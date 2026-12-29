import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Flag,
  Loader2,
  RotateCcw,
  Send,
  Wand2,
} from "lucide-react";

export const YOUCODE_AI_WARNING =
  "Code của bạn do AI tạo, có thể không chính xác, xin vui lòng suy nghĩ kĩ trước khi sử dụng";
export const YOUCODE_MAX_REPORTS = 100;
export const YOUCODE_FALLBACK_UNLOCK_AT = 2;

export interface YouCodeFixRevision {
  version: number;
  code: string;
  language: string;
  summary: string;
  trigger: "auto_fix" | "custom_fix";
  customNote?: string;
  modelUsed?: string;
  latencyMs?: number;
  createdAtMs: number;
}

export interface YouCodeFixThread {
  sourceKey: string;
  reportCount: number;
  revisions: YouCodeFixRevision[];
}

interface YouCodeGuardProps {
  blockKey: string;
  sourceCode: string;
  language: string;
  thread?: YouCodeFixThread;
  isFixing: boolean;
  error?: string | null;
  draft: string;
  isDark: boolean;
  accentHex: string;
  showApplyButton?: boolean;
  onDraftChange: (value: string) => void;
  onReportBug: (reportedCode: string) => void;
  onSubmitCustomFix: (latestCode: string, customNote: string) => void;
  onApplyCode?: (code: string, label: string) => void;
  onResetThread: () => void;
  onRetryLast?: () => void;
}

export const YouCodeGuard: React.FC<YouCodeGuardProps> = ({
  sourceCode,
  language,
  thread,
  isFixing,
  error,
  draft,
  isDark,
  accentHex,
  showApplyButton = true,
  onDraftChange,
  onReportBug,
  onSubmitCustomFix,
  onApplyCode,
  onResetThread,
  onRetryLast,
}) => {
  const reportCount = thread?.reportCount ?? 0;
  const revisions = thread?.revisions ?? [];
  const limitReached = reportCount >= YOUCODE_MAX_REPORTS;
  const fallbackUnlocked = reportCount >= YOUCODE_FALLBACK_UNLOCK_AT;

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const tailRef = useRef<HTMLDivElement | null>(null);
  const prevRevCountRef = useRef<number>(revisions.length);

  useEffect(() => {
    if (revisions.length > prevRevCountRef.current) {
      tailRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    prevRevCountRef.current = revisions.length;
  }, [revisions.length]);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1600);
  };

  const handleCustomSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isFixing) return;
    const latestCode =
      revisions.length > 0 ? revisions[revisions.length - 1].code : sourceCode;
    onSubmitCustomFix(latestCode, cleaned);
  };

  const borderCls = isDark ? "border-white/10" : "border-[#E2E8F0]";
  const warningTextCls = isDark ? "text-amber-300" : "text-amber-700";
  const mutedTextCls = isDark ? "text-slate-400" : "text-[#64748B]";
  const cardBgCls = isDark ? "bg-[#0B1120]" : "bg-[#F8FAFC]";
  const revCodeBgCls = isDark ? "bg-[#060B16] text-slate-100" : "bg-[#0F172A] text-[#F1F5F9]";
  const reportBtnCls = limitReached
    ? isDark
      ? "border-rose-500/30 text-rose-300 opacity-70 cursor-not-allowed"
      : "border-rose-300 text-rose-700 opacity-75 cursor-not-allowed"
    : isDark
      ? "border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20"
      : "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100";

  const renderWarningBar = (codeToReport: string, keySuffix: string, showCount: boolean) => (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-[11px] leading-snug ${borderCls} ${cardBgCls}`}
    >
      <div className={`flex min-w-0 flex-1 items-start gap-1.5 ${warningTextCls}`}>
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="min-w-0">{YOUCODE_AI_WARNING}</span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {showCount && (
          <span
            className={`font-mono text-[10.5px] tabular-nums whitespace-nowrap ${
              limitReached ? (isDark ? "text-rose-300" : "text-rose-700") : mutedTextCls
            }`}
          >
            {limitReached ? `Đã đạt ${YOUCODE_MAX_REPORTS}/${YOUCODE_MAX_REPORTS}` : `${reportCount} / ${YOUCODE_MAX_REPORTS}`}
          </span>
        )}
        <button
          key={keySuffix}
          type="button"
          disabled={isFixing || limitReached}
          onClick={() => onReportBug(codeToReport)}
          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:cursor-not-allowed disabled:opacity-60 ${reportBtnCls}`}
        >
          {isFixing ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          ) : (
            <Flag className="h-3 w-3" aria-hidden="true" />
          )}
          <span>Báo cáo code lỗi</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className={isDark ? "text-slate-100" : "text-[#0F172A]"}>
      {/* Subtle warning & Report button directly beneath the original code block */}
      {renderWarningBar(sourceCode, "orig", true)}

      {/* Stacked AI Auto-Fix / Custom-Fix revisions displayed directly underneath */}
      {revisions.length > 0 && (
        <div className={`space-y-2 border-t px-2.5 py-2.5 ${borderCls} ${isDark ? "bg-[#080D1A]" : "bg-[#F1F5F9]"}`}>
          {revisions.map((rev, idx) => {
            const revKey = `rev_${rev.version}_${idx}`;
            const isCopied = copiedKey === revKey;
            const isLatest = idx === revisions.length - 1;
            const latencySec =
              typeof rev.latencyMs === "number" && rev.latencyMs > 0
                ? `${(rev.latencyMs / 1000).toFixed(1)}s`
                : null;

            return (
              <div
                key={revKey}
                className={`overflow-hidden rounded-lg border transition-opacity duration-200 ${borderCls} ${
                  isDark ? "bg-[#0F172A]" : "bg-white"
                }`}
              >
                {/* Clean zero-pill metadata header */}
                <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px] ${borderCls}`}>
                  <div className={`flex flex-wrap items-center gap-1.5 ${mutedTextCls}`}>
                    <span
                      className={`font-semibold tabular-nums ${
                        isDark ? "text-slate-100" : "text-[#0F172A]"
                      }`}
                    >
                      Phiên bản #{rev.version}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {rev.trigger === "custom_fix" ? "Theo yêu cầu tùy chỉnh" : "AI Auto-Fix"}
                    </span>
                    {latencySec && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{latencySec}</span>
                      </>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleCopy(revKey, rev.code)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isDark
                          ? "text-slate-300 hover:bg-white/10 hover:text-white"
                          : "text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                          <span>Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>Sao chép</span>
                        </>
                      )}
                    </button>
                    {showApplyButton && onApplyCode && (
                      <button
                        type="button"
                        onClick={() => onApplyCode(rev.code, `Phiên bản #${rev.version}`)}
                        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                        style={{ backgroundColor: "#16A34A" }}
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>Áp dụng vào file</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Concise fix summary */}
                <div className={`px-3 py-2 text-[11.5px] leading-relaxed ${isDark ? "text-slate-300" : "text-[#334155]"}`}>
                  <p>{rev.summary}</p>
                  {rev.customNote && (
                    <p className={`mt-1 text-[11px] ${mutedTextCls}`}>
                      Yêu cầu: {rev.customNote}
                    </p>
                  )}
                </div>

                {/* Fixed code block */}
                <pre className={`overflow-x-auto px-3 py-2.5 font-mono text-[12px] leading-relaxed ${revCodeBgCls}`}>
                  <code>{rev.code || `// (${rev.language || language})`}</code>
                </pre>

                {/* Every revision block also carries the warning & report button */}
                {renderWarningBar(rev.code, revKey, isLatest)}
              </div>
            );
          })}
        </div>
      )}

      {/* Pending / Loading indicator */}
      {isFixing && (
        <div
          className={`flex items-center gap-2 border-t px-3 py-2.5 text-[11.5px] ${borderCls} ${cardBgCls} ${
            isDark ? "text-sky-300" : "text-sky-700"
          }`}
        >
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
          <span className="tabular-nums">
            AI Auto-Fix đang phân tích lại và tạo phiên bản #{Math.min(reportCount + 1, YOUCODE_MAX_REPORTS)}...
          </span>
        </div>
      )}

      {/* Error state with Retry (never drops history or draft) */}
      {error && !isFixing && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-[11.5px] ${borderCls} ${
            isDark ? "bg-rose-950/35 text-rose-200" : "bg-rose-50 text-rose-800"
          }`}
        >
          <span className="min-w-0 flex-1">{error}</span>
          {onRetryLast && (
            <button
              type="button"
              onClick={onRetryLast}
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                isDark
                  ? "border-rose-400/40 hover:bg-rose-500/20"
                  : "border-rose-300 hover:bg-rose-100"
              }`}
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          )}
        </div>
      )}

      {/* Smart Fallback: ONLY a clean custom requirement input box (unlocked at >= 2 reports) */}
      {fallbackUnlocked && (
        <form
          onSubmit={handleCustomSubmit}
          className={`border-t px-3 py-2.5 ${borderCls} ${
            isDark ? "bg-[#0D1528]" : "bg-[#EFF6FF]"
          }`}
        >
          <label
            className={`mb-1.5 flex items-center gap-1.5 text-[11px] font-medium ${
              isDark ? "text-sky-300" : "text-[#1E40AF]"
            }`}
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Đường lui thông minh · Nhập yêu cầu tùy chỉnh
              {limitReached ? " (vẫn hoạt động khi đã đạt 100/100)" : ""}
            </span>
          </label>
          <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(e) => onDraftChange(e.target.value.slice(0, 1000))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleCustomSubmit();
                }
              }}
              rows={2}
              placeholder="Ví dụ: Giữ nguyên tên hàm gốc, xử lý mảng rỗng và không dùng eval..."
              className={`min-w-0 flex-1 resize-none rounded-md border px-2.5 py-1.5 text-[12px] leading-snug outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                isDark
                  ? "border-white/15 bg-[#060B16] text-slate-100 placeholder:text-slate-500"
                  : "border-[#BFDBFE] bg-white text-[#0F172A] placeholder:text-[#64748B]"
              }`}
            />
            <button
              type="submit"
              disabled={isFixing || !draft.trim()}
              className="inline-flex h-8 items-center gap-1 rounded-md px-3 text-[11px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              style={{ backgroundColor: accentHex }}
            >
              <Send className="h-3 w-3" aria-hidden="true" />
              <span>Gửi</span>
            </button>
          </div>
        </form>
      )}

      {/* Inline Reset Confirmation (shown when revisions exist or 100/100 reached) */}
      {(revisions.length > 0 || limitReached) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-t px-3 py-1.5 text-[10.5px] ${borderCls} ${cardBgCls} ${mutedTextCls}`}
        >
          <span className="tabular-nums">
            {limitReached
              ? "Đã đạt giới hạn 100 lần báo cáo. Đặt lại chuỗi để báo cáo mới."
              : `Đã lưu ${revisions.length} phiên bản sửa ngay bên dưới · ${reportCount} / ${YOUCODE_MAX_REPORTS} lần báo cáo`}
          </span>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="font-medium hover:underline whitespace-nowrap shrink-0"
            >
              Đặt lại chuỗi
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetThread();
                  setConfirmReset(false);
                }}
                className={`font-semibold whitespace-nowrap shrink-0 ${
                  isDark ? "text-rose-300 hover:text-rose-200" : "text-rose-700 hover:text-rose-800"
                }`}
              >
                Xác nhận đặt lại
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="hover:underline whitespace-nowrap shrink-0"
              >
                Hủy
              </button>
            </div>
          )}
        </div>
      )}

      <div ref={tailRef} />
    </div>
  );
};

const STORAGE_CHAT_FIX_THREADS = "one_gpt_chat_code_fixes_v1";

function readChatThreads(): Record<string, YouCodeFixThread> {
  try {
    const raw = localStorage.getItem(STORAGE_CHAT_FIX_THREADS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, YouCodeFixThread>) : {};
  } catch {
    return {};
  }
}

function writeChatThread(blockKey: string, thread: YouCodeFixThread | null): void {
  try {
    const map = readChatThreads();
    if (thread) {
      map[blockKey] = thread;
    } else {
      delete map[blockKey];
    }
    const entries = Object.entries(map).slice(-20);
    localStorage.setItem(STORAGE_CHAT_FIX_THREADS, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota errors
  }
}

interface ChatCodeGuardProps {
  blockKey: string;
  sourceCode: string;
  language: string;
}

export const ChatCodeGuard: React.FC<ChatCodeGuardProps> = ({
  blockKey,
  sourceCode,
  language,
}) => {
  const [thread, setThread] = useState<YouCodeFixThread | undefined>(() => {
    const saved = readChatThreads()[blockKey];
    return saved && Array.isArray(saved.revisions) ? saved : undefined;
  });
  const [isFixing, setIsFixing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const lastActionRef = useRef<{
    mode: "auto_fix" | "custom_fix";
    code: string;
    customNote?: string;
  } | null>(null);

  useEffect(() => {
    const saved = readChatThreads()[blockKey];
    setThread(saved && Array.isArray(saved.revisions) ? saved : undefined);
    setError(null);
    setDraft("");
  }, [blockKey]);

  const runFix = async (
    reportedCode: string,
    mode: "auto_fix" | "custom_fix",
    customNote?: string
  ) => {
    const currentCount = thread?.reportCount ?? 0;
    if (mode === "auto_fix" && currentCount >= YOUCODE_MAX_REPORTS) return;

    const nextAttempt = Math.min(YOUCODE_MAX_REPORTS, currentCount + 1);
    lastActionRef.current = { mode, code: reportedCode, customNote };
    setIsFixing(true);
    setError(null);

    try {
      const previousAttempts = (thread?.revisions ?? [])
        .slice(-3)
        .map((r) => ({
          version: r.version,
          code: r.code.slice(0, 2500),
          summary: r.summary.slice(0, 300),
        }));

      const res = await fetch("/api/ide/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          fileName: `chat-snippet.${language || "txt"}`,
          language: language || "text",
          code: reportedCode,
          customInstruction: customNote || "",
          attemptNumber: nextAttempt,
          previousAttempts,
          workspaceFiles: [],
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        summary?: string;
        fixedCode?: string;
        modelUsed?: string;
        latencyMs?: number;
      };
      if (!res.ok || !data.fixedCode) {
        throw new Error(data.error || "Chưa tạo được bản sửa lỗi. Vui lòng thử lại.");
      }

      const revNumber = (thread?.revisions.length ?? 0) + 1;
      const newRev: YouCodeFixRevision = {
        version: revNumber,
        code: data.fixedCode,
        language: language || "text",
        summary: data.summary || "Đã phân tích lại và đưa ra phiên bản code mới.",
        trigger: mode,
        customNote: mode === "custom_fix" ? customNote : undefined,
        modelUsed: data.modelUsed,
        latencyMs: data.latencyMs,
        createdAtMs: Date.now(),
      };

      const nextThread: YouCodeFixThread = {
        sourceKey: blockKey,
        reportCount:
          mode === "auto_fix"
            ? Math.min(YOUCODE_MAX_REPORTS, currentCount + 1)
            : currentCount,
        revisions: [...(thread?.revisions ?? []), newRev],
      };

      setThread(nextThread);
      writeChatThread(blockKey, nextThread);
      if (mode === "custom_fix") {
        setDraft("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsFixing(false);
    }
  };

  return (
    <YouCodeGuard
      blockKey={blockKey}
      sourceCode={sourceCode}
      language={language}
      thread={thread}
      isFixing={isFixing}
      error={error}
      draft={draft}
      isDark={true}
      accentHex="#2563EB"
      showApplyButton={false}
      onDraftChange={setDraft}
      onReportBug={(reportedCode) => void runFix(reportedCode, "auto_fix")}
      onSubmitCustomFix={(latestCode, note) =>
        void runFix(latestCode, "custom_fix", note)
      }
      onResetThread={() => {
        setThread(undefined);
        writeChatThread(blockKey, null);
        setError(null);
        setDraft("");
        lastActionRef.current = null;
      }}
      onRetryLast={() => {
        const last = lastActionRef.current;
        if (!last) return;
        void runFix(last.code, last.mode, last.customNote);
      }}
    />
  );
};
