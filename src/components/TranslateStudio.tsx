import React, { useRef, useState } from "react";
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  Copy,
  Languages,
  MessageSquarePlus,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";

type TranslateStyle = "natural" | "formal" | "casual" | "technical";

interface BreakdownItem {
  term: string;
  meaning: string;
  note?: string;
}

interface TranslateResult {
  detectedLanguage: string;
  translatedText: string;
  pronunciation: string;
  partOfSpeech: string;
  alternatives: string[];
  wordBreakdown: BreakdownItem[];
  usageNote: string;
}

const LANGUAGES = [
  { code: "Tiếng Việt", label: "Tiếng Việt" },
  { code: "Tiếng Anh (English)", label: "Tiếng Anh" },
  { code: "Tiếng Nhật (Japanese)", label: "Tiếng Nhật" },
  { code: "Tiếng Hàn (Korean)", label: "Tiếng Hàn" },
  { code: "Tiếng Trung Giản thể (Simplified Chinese)", label: "Tiếng Trung" },
  { code: "Tiếng Pháp (French)", label: "Tiếng Pháp" },
  { code: "Tiếng Đức (German)", label: "Tiếng Đức" },
  { code: "Tiếng Tây Ban Nha (Spanish)", label: "Tiếng Tây Ban Nha" },
  { code: "Tiếng Thái (Thai)", label: "Tiếng Thái" },
  { code: "Tiếng Nga (Russian)", label: "Tiếng Nga" },
  { code: "Tiếng Ý (Italian)", label: "Tiếng Ý" },
  { code: "Tiếng Bồ Đào Nha (Portuguese)", label: "Tiếng Bồ Đào Nha" },
];

const QUICK_SAMPLES = [
  {
    label: "Thành ngữ Anh → Việt",
    source: "auto",
    target: "Tiếng Việt",
    text: "Break a leg! You've got this.",
  },
  {
    label: "Từ vựng Nhật → Việt",
    source: "auto",
    target: "Tiếng Việt",
    text: "木漏れ日 (Komorebi)",
  },
  {
    label: "Email Việt → Anh",
    source: "Tiếng Việt",
    target: "Tiếng Anh (English)",
    text: "Cảm ơn bạn đã hỗ trợ nhiệt tình. Hẹn gặp lại bạn vào buổi họp sáng thứ Năm nhé!",
  },
];

export const TranslateStudio: React.FC<{
  onSendToChat?: (prompt: string) => void;
}> = ({ onSendToChat }) => {
  const [sourceLang, setSourceLang] = useState("auto");
  const [targetLang, setTargetLang] = useState("Tiếng Anh (English)");
  const [style, setStyle] = useState<TranslateStyle>("natural");
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TranslateResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopAudio = () => {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.src = "";
      } catch {
        // ignore stop errors
      }
      audioRef.current = null;
    }
    setIsSpeaking(false);
  };

  const handleTranslate = async (overrideText?: string, overrideSrc?: string, overrideTgt?: string) => {
    const clean = (overrideText ?? inputText).trim();
    if (!clean || loading) return;

    setLoading(true);
    setError(null);
    stopAudio();

    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: clean,
          sourceLang: overrideSrc ?? sourceLang,
          targetLang: overrideTgt ?? targetLang,
          style,
        }),
      });
      const data = (await res.json()) as Partial<TranslateResult> & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Không thể dịch nội dung lúc này.");
      }
      setResult({
        detectedLanguage: data.detectedLanguage || "",
        translatedText: data.translatedText || "",
        pronunciation: data.pronunciation || "",
        partOfSpeech: data.partOfSpeech || "",
        alternatives: Array.isArray(data.alternatives) ? data.alternatives : [],
        wordBreakdown: Array.isArray(data.wordBreakdown) ? data.wordBreakdown : [],
        usageNote: data.usageNote || "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi dịch.");
    } finally {
      setLoading(false);
    }
  };

  const handleSwapLanguages = () => {
    const prevTarget = targetLang;
    const prevSource = sourceLang === "auto" ? "Tiếng Việt" : sourceLang;
    setSourceLang(prevTarget);
    setTargetLang(prevSource);
    if (result?.translatedText) {
      const swappedInput = result.translatedText;
      setInputText(swappedInput);
      void handleTranslate(swappedInput, prevTarget, prevSource);
    }
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleSpeakResult = async () => {
    if (isSpeaking) {
      stopAudio();
      return;
    }
    const text = result?.translatedText?.trim();
    if (!text) return;

    stopAudio();
    setTtsLoading(true);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: text.slice(0, 1500),
          voiceName: "Zephyr",
        }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || "Không thể phát âm bản dịch.");
      }

      const audio = new Audio(
        `data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`
      );
      audioRef.current = audio;
      setIsSpeaking(true);
      audio.onended = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setIsSpeaking(false);
        }
      };
      audio.onerror = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setIsSpeaking(false);
        }
      };
      await audio.play();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể phát giọng đọc lúc này."
      );
    } finally {
      setTtsLoading(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      {/* Header + Style Control */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-[#60A5FA]">
            <Languages className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-[#0F172A]">
              Dịch Từ Ngữ &amp; Ngữ Cảnh
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Dịch đa ngôn ngữ kèm phiên âm, phân tích từ vựng, cách diễn đạt thay thế và đọc thành tiếng
            </p>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1"
          role="group"
          aria-label="Văn phong dịch"
        >
          {(
            [
              { id: "natural", label: "Tự nhiên" },
              { id: "formal", label: "Trang trọng" },
              { id: "casual", label: "Thân mật" },
              { id: "technical", label: "Chuyên ngành" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStyle(opt.id)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                style === opt.id
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Samples */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-[#64748B]">Thử nhanh:</span>
        {QUICK_SAMPLES.map((sample) => (
          <button
            key={sample.label}
            type="button"
            onClick={() => {
              setSourceLang(sample.source);
              setTargetLang(sample.target);
              setInputText(sample.text);
              void handleTranslate(sample.text, sample.source, sample.target);
            }}
            className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#1E293B] transition-colors hover:border-[#0F172A] hover:text-[#0F172A]"
          >
            {sample.label}
          </button>
        ))}
      </div>

      {/* Language Selector Bar */}
      <div className="flex flex-col gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2">
          <select
            value={sourceLang}
            onChange={(e) => setSourceLang(e.target.value)}
            aria-label="Ngôn ngữ nguồn"
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
          >
            <option value="auto">Tự phát hiện ngôn ngữ</option>
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleSwapLanguages}
          className="mx-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
          title="Đảo chiều ngôn ngữ"
          aria-label="Đảo chiều ngôn ngữ"
        >
          <ArrowLeftRight className="h-4 w-4" />
        </button>

        <div className="flex flex-1 items-center gap-2">
          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            aria-label="Ngôn ngữ đích"
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Dual Translation Panes */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Source Pane */}
        <div className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#475569]">
              {result?.detectedLanguage && sourceLang === "auto"
                ? `Đã nhận diện: ${result.detectedLanguage}`
                : "Nội dung gốc"}
            </span>
            {inputText && (
              <button
                type="button"
                onClick={() => {
                  setInputText("");
                  setResult(null);
                  setError(null);
                  stopAudio();
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              >
                <X className="h-3 w-3" />
                <span>Xóa</span>
              </button>
            )}
          </div>

          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void handleTranslate();
              }
            }}
            rows={7}
            maxLength={5000}
            placeholder="Nhập từ vựng, thành ngữ, câu hỏi hoặc đoạn văn cần dịch... (Ctrl/Cmd + Enter để dịch nhanh)"
            className="w-full flex-1 resize-none rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-sm leading-relaxed text-[#0F172A] placeholder-[#64748B] focus:border-[#0F172A] focus:bg-white focus:outline-none"
          />

          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-[11px] text-[#64748B] tabular-nums">
              {inputText.length} / 5000 ký tự
            </span>

            <button
              type="button"
              onClick={() => void handleTranslate()}
              disabled={loading || !inputText.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#60A5FA]" />
              <span>{loading ? "Đang dịch..." : "Dịch ngay"}</span>
            </button>
          </div>
        </div>

        {/* Target Pane */}
        <div className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 shadow-xs">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#0F172A]">
                Bản dịch ({targetLang.split(" (")[0]})
              </span>
              {result?.partOfSpeech && (
                <span className="rounded-md bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                  {result.partOfSpeech}
                </span>
              )}
            </div>

            {result?.translatedText && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleSpeakResult}
                  disabled={ttsLoading}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1E293B] transition-colors hover:bg-[#F1F5F9] disabled:opacity-50"
                  title="Nghe phát âm"
                >
                  {isSpeaking ? (
                    <>
                      <Square className="h-3 w-3 fill-current text-red-600" />
                      <span>Dừng</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-[#0F172A]" />
                      <span>{ttsLoading ? "Đang tải..." : "Nghe"}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleCopy("main", result.translatedText)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1E293B] transition-colors hover:bg-[#F1F5F9]"
                >
                  {copiedKey === "main" ? (
                    <>
                      <Check className="h-3 w-3 text-[#16A34A]" />
                      <span>Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3 text-[#475569]" />
                      <span>Sao chép</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 rounded-xl border border-[#E2E8F0] bg-white p-3.5">
            {loading ? (
              <div className="space-y-2.5 py-2">
                <div className="h-4 w-3/4 animate-pulse rounded bg-[#F1F5F9]" />
                <div className="h-4 w-full animate-pulse rounded bg-[#F1F5F9]" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-[#F1F5F9]" />
              </div>
            ) : result?.translatedText ? (
              <div className="space-y-2.5">
                <p className="text-[15px] leading-relaxed whitespace-pre-wrap font-medium text-[#0F172A]">
                  {result.translatedText}
                </p>
                {result.pronunciation && (
                  <div className="rounded-lg bg-[#F8FAFC] px-2.5 py-1.5 font-mono text-xs text-[#475569]">
                    Phiên âm: {result.pronunciation}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-36 items-center justify-center text-center text-xs text-[#64748B]">
                Bản dịch cùng phiên âm và giải thích chi tiết sẽ hiển thị tại đây.
              </div>
            )}
          </div>

          {onSendToChat && result?.translatedText && (
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() =>
                  onSendToChat(
                    `Giải thích sâu hơn về sắc thái, ngữ pháp và thêm ví dụ cho bản dịch này:\n\nGốc: ${inputText.trim()}\nBản dịch (${targetLang}): ${result.translatedText}`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>Hỏi tiếp trong Chat</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Rich Details: Alternatives, Word Breakdown & Usage Note */}
      {result &&
        (result.alternatives.length > 0 ||
          result.wordBreakdown.length > 0 ||
          result.usageNote) && (
          <div className="grid gap-4 md:grid-cols-2">
            {(result.alternatives.length > 0 || result.usageNote) && (
              <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                {result.alternatives.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold text-[#0F172A]">
                      Cách diễn đạt thay thế
                    </h3>
                    <div className="space-y-1.5">
                      {result.alternatives.map((alt, idx) => (
                        <div
                          key={`${idx}-${alt}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
                        >
                          <span className="leading-relaxed">{alt}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(`alt_${idx}`, alt)}
                            className="shrink-0 rounded p-1 text-[#64748B] hover:bg-white hover:text-[#0F172A]"
                            title="Sao chép"
                          >
                            {copiedKey === `alt_${idx}` ? (
                              <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {result.usageNote && (
                  <div className="rounded-xl border border-[#60A5FA]/60 bg-[#EFF6FF] p-3">
                    <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Ghi chú ngữ cảnh</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#1E3A8A]">
                      {result.usageNote}
                    </p>
                  </div>
                )}
              </div>
            )}

            {result.wordBreakdown.length > 0 && (
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                <h3 className="mb-2.5 text-xs font-semibold text-[#0F172A]">
                  Phân tích từ vựng &amp; cụm từ
                </h3>
                <div className="space-y-2">
                  {result.wordBreakdown.map((item, idx) => (
                    <div
                      key={`${idx}-${item.term}`}
                      className="rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] px-3 py-2"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-xs font-bold text-[#0F172A]">
                          {item.term}
                        </span>
                        <span className="text-xs font-medium text-[#0F172A]">
                          {item.meaning}
                        </span>
                      </div>
                      {item.note && (
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[#64748B]">
                          {item.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
    </div>
  );
};
