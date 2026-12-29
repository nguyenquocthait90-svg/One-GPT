import React, { useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  GraduationCap,
  HelpCircle,
  MessageSquarePlus,
  PenLine,
  Sparkles,
  Square,
  Volume2,
  XCircle,
} from "lucide-react";

interface VocabItem {
  word: string;
  phonetic?: string;
  meaning: string;
  example: string;
  exampleMeaning?: string;
}

interface GrammarTip {
  title: string;
  explanation: string;
  formula?: string;
  examples?: Array<{ sentence: string; translation: string }>;
}

interface DialogueLine {
  speaker: string;
  line: string;
  phonetic?: string;
  translation: string;
}

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
}

interface LanguageLesson {
  lessonTitle: string;
  summary: string;
  vocabulary: VocabItem[];
  grammarTip: GrammarTip | null;
  miniDialogue: DialogueLine[];
  quiz: QuizQuestion[];
}

interface CheckResult {
  isCorrect: boolean;
  score: number;
  correctedSentence: string;
  feedback: string;
  grammarPoints: string[];
  betterExpression: string;
}

type LessonTab = "vocab" | "dialogue" | "quiz" | "practice";

const TARGET_LANGUAGES = [
  "Tiếng Anh",
  "Tiếng Nhật",
  "Tiếng Hàn",
  "Tiếng Trung",
  "Tiếng Pháp",
  "Tiếng Đức",
  "Tiếng Tây Ban Nha",
  "Tiếng Thái",
];

const LEVELS = [
  "Cơ bản (A1-A2)",
  "Trung cấp (B1-B2)",
  "Nâng cao (C1-C2)",
];

const TOPIC_PRESETS = [
  "Giao tiếp hàng ngày",
  "Du lịch & Đặt phòng",
  "Phỏng vấn & Công việc",
  "Nhà hàng & Mua sắm",
  "Ngữ pháp cốt lõi",
];

export const LanguageStudio: React.FC<{
  onSendToChat?: (prompt: string) => void;
}> = ({ onSendToChat }) => {
  const [targetLang, setTargetLang] = useState("Tiếng Anh");
  const [level, setLevel] = useState("Cơ bản (A1-A2)");
  const [topic, setTopic] = useState("Giao tiếp hàng ngày");

  const [activeTab, setActiveTab] = useState<LessonTab>("vocab");
  const [lessonLoading, setLessonLoading] = useState(false);
  const [lessonError, setLessonError] = useState<string | null>(null);
  const [lesson, setLesson] = useState<LanguageLesson | null>(null);

  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});

  const [practiceText, setPracticeText] = useState("");
  const [practiceGoal, setPracticeGoal] = useState("");
  const [checkLoading, setCheckLoading] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [checkResult, setCheckResult] = useState<CheckResult | null>(null);

  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [ttsLoadingKey, setTtsLoadingKey] = useState<string | null>(null);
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
    setSpeakingKey(null);
  };

  const handleSpeak = async (key: string, text: string) => {
    if (speakingKey === key) {
      stopAudio();
      return;
    }
    const clean = text.trim().slice(0, 1200);
    if (!clean) return;

    stopAudio();
    setTtsLoadingKey(key);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, voiceName: "Zephyr" }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || "Không thể phát âm.");
      }
      const audio = new Audio(
        `data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`
      );
      audioRef.current = audio;
      setSpeakingKey(key);
      audio.onended = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setSpeakingKey(null);
        }
      };
      audio.onerror = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setSpeakingKey(null);
        }
      };
      await audio.play();
    } catch (err) {
      setLessonError(
        err instanceof Error ? err.message : "Không thể phát giọng đọc lúc này."
      );
    } finally {
      setTtsLoadingKey((prev) => (prev === key ? null : prev));
    }
  };

  const handleGenerateLesson = async (overrideTopic?: string) => {
    const activeTopic = (overrideTopic ?? topic).trim() || "Giao tiếp hàng ngày";
    if (overrideTopic) setTopic(overrideTopic);
    if (lessonLoading) return;

    setLessonLoading(true);
    setLessonError(null);
    setSelectedAnswers({});
    stopAudio();

    try {
      const res = await fetch("/api/language-lesson", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetLang,
          level,
          topic: activeTopic,
        }),
      });
      const data = (await res.json()) as Partial<LanguageLesson> & { error?: string };
      if (!res.ok || !data.lessonTitle) {
        throw new Error(data.error || "Không thể tạo bài học lúc này.");
      }
      setLesson({
        lessonTitle: data.lessonTitle,
        summary: data.summary || "",
        vocabulary: Array.isArray(data.vocabulary) ? data.vocabulary : [],
        grammarTip: data.grammarTip || null,
        miniDialogue: Array.isArray(data.miniDialogue) ? data.miniDialogue : [],
        quiz: Array.isArray(data.quiz) ? data.quiz : [],
      });
      if (activeTab === "practice") {
        setActiveTab("vocab");
      }
    } catch (err) {
      setLessonError(
        err instanceof Error ? err.message : "Đã xảy ra lỗi khi tạo bài học."
      );
    } finally {
      setLessonLoading(false);
    }
  };

  const handleCheckSentence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!practiceText.trim() || checkLoading) return;

    setCheckLoading(true);
    setCheckError(null);
    try {
      const res = await fetch("/api/language-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetLang,
          level,
          sentence: practiceText.trim(),
          contextGoal: practiceGoal.trim(),
        }),
      });
      const data = (await res.json()) as Partial<CheckResult> & { error?: string };
      if (!res.ok || !data.feedback) {
        throw new Error(data.error || "Không thể chấm câu lúc này.");
      }
      setCheckResult({
        isCorrect: Boolean(data.isCorrect),
        score: Number(data.score ?? 0),
        correctedSentence: data.correctedSentence || practiceText.trim(),
        feedback: data.feedback,
        grammarPoints: Array.isArray(data.grammarPoints) ? data.grammarPoints : [],
        betterExpression: data.betterExpression || "",
      });
    } catch (err) {
      setCheckError(
        err instanceof Error ? err.message : "Đã xảy ra lỗi khi kiểm tra câu."
      );
    } finally {
      setCheckLoading(false);
    }
  };

  const quizScore = lesson
    ? lesson.quiz.reduce((acc, q, idx) => {
        return acc + (selectedAnswers[idx] === q.correctIndex ? 1 : 0);
      }, 0)
    : 0;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-[#0F172A]">
              Gia Sư Dạy Học Ngoại Ngữ
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Học từ vựng có phát âm, hội thoại mẫu, ngữ pháp, trắc nghiệm và luyện viết được gia sư sửa lỗi chi tiết
            </p>
          </div>
        </div>
      </div>

      {/* Lesson Setup Controls */}
      <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#475569]">
              Ngôn ngữ muốn học
            </label>
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
            >
              {TARGET_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#475569]">
              Trình độ
            </label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
            >
              {LEVELS.map((lv) => (
                <option key={lv} value={lv}>
                  {lv}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#475569]">
              Chủ đề bài học
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleGenerateLesson();
                  }
                }}
                placeholder="Nhập chủ đề..."
                className="min-w-0 flex-1 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F172A] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleGenerateLesson()}
                disabled={lessonLoading}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1E293B] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#60A5FA]" />
                <span>{lessonLoading ? "Đang soạn..." : "Tạo bài học"}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] font-semibold text-[#64748B]">Gợi ý nhanh:</span>
          {TOPIC_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => void handleGenerateLesson(preset)}
              disabled={lessonLoading}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                topic === preset && lesson
                  ? "border-[#0F172A] bg-[#EFF6FF] text-[#0F172A]"
                  : "border-[#E2E8F0] bg-[#F8FAFC] text-[#1E293B] hover:border-[#0F172A] hover:text-[#0F172A]"
              }`}
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {lessonError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {lessonError}
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1"
          role="tablist"
        >
          {(
            [
              { id: "vocab", label: "Từ vựng & Phát âm", icon: BookOpen },
              { id: "dialogue", label: "Hội thoại & Ngữ pháp", icon: GraduationCap },
              { id: "quiz", label: "Trắc nghiệm nhanh", icon: HelpCircle },
              { id: "practice", label: "Luyện viết & Chấm câu", icon: PenLine },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-[#0F172A]" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {lesson && onSendToChat && (
          <button
            type="button"
            onClick={() =>
              onSendToChat(
                `Hãy đóng vai gia sư ${targetLang} (${level}) để luyện hội thoại trực tiếp với mình theo chủ đề "${lesson.lessonTitle}". Hãy hỏi mình câu mở đầu bằng ${targetLang} kèm gợi ý trả lời nhé!`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span>Thực hành hội thoại trong Chat</span>
          </button>
        )}
      </div>

      {/* Practice Tab works anytime (even before generating a lesson) */}
      {activeTab === "practice" ? (
        <div className="space-y-4">
          <form
            onSubmit={handleCheckSentence}
            className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs"
          >
            <div>
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Luyện đặt câu &amp; viết đoạn bằng {targetLang}
              </h3>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Viết thử một câu hoặc đoạn ngắn, gia sư One GPT sẽ chấm điểm, sửa lỗi ngữ pháp và gợi ý cách diễn đạt tự nhiên như người bản xứ.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475569]">
                Ý bạn muốn diễn đạt (tùy chọn)
              </label>
              <input
                type="text"
                value={practiceGoal}
                onChange={(e) => setPracticeGoal(e.target.value)}
                placeholder="Ví dụ: Xin phép dời cuộc họp sang ngày mai..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F172A] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475569]">
                Câu bạn viết bằng {targetLang}
              </label>
              <textarea
                value={practiceText}
                onChange={(e) => setPracticeText(e.target.value)}
                rows={4}
                maxLength={1500}
                placeholder={`Nhập câu ${targetLang} bạn muốn kiểm tra...`}
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-sm text-[#0F172A] focus:border-[#0F172A] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={checkLoading || !practiceText.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1E293B] disabled:opacity-50"
              >
                <PenLine className="h-3.5 w-3.5 text-[#60A5FA]" />
                <span>{checkLoading ? "Đang chấm bài..." : "Gia sư kiểm tra"}</span>
              </button>
            </div>
          </form>

          {checkError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {checkError}
            </div>
          )}

          {checkResult && (
            <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {checkResult.isCorrect ? (
                    <CheckCircle2 className="h-5 w-5 text-[#16A34A]" />
                  ) : (
                    <XCircle className="h-5 w-5 text-[#2563EB]" />
                  )}
                  <span className="font-display text-sm font-bold text-[#0F172A]">
                    {checkResult.isCorrect
                      ? "Câu rất tự nhiên và chính xác!"
                      : "Có thể chỉnh nhẹ để tự nhiên hơn"}
                  </span>
                </div>
                <span className="rounded-lg bg-[#0F172A] px-2.5 py-1 font-mono text-xs font-bold text-[#60A5FA] tabular-nums">
                  {checkResult.score} / 100 điểm
                </span>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#475569]">
                    Câu chuẩn gợi ý
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleSpeak("checked_sentence", checkResult.correctedSentence)
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    {speakingKey === "checked_sentence" ? (
                      <>
                        <Square className="h-3 w-3 fill-current text-red-600" />
                        <span>Dừng</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3 w-3" />
                        <span>
                          {ttsLoadingKey === "checked_sentence" ? "Đang tải..." : "Nghe"}
                        </span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-sm font-semibold text-[#0F172A]">
                  {checkResult.correctedSentence}
                </p>
              </div>

              <p className="text-xs leading-relaxed text-[#1E293B]">
                {checkResult.feedback}
              </p>

              {checkResult.grammarPoints.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-[#475569]">
                    Điểm cần lưu ý:
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-xs text-[#334155]">
                    {checkResult.grammarPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}

              {checkResult.betterExpression && (
                <div className="rounded-xl border border-[#60A5FA]/60 bg-[#EFF6FF] p-3 text-xs text-[#1E3A8A]">
                  <span className="font-semibold">Cách nói bản xứ hơn: </span>
                  {checkResult.betterExpression}
                </div>
              )}
            </div>
          )}
        </div>
      ) : lessonLoading ? (
        <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="h-5 w-1/2 animate-pulse rounded bg-[#F1F5F9]" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-[#F1F5F9]" />
          <div className="grid gap-3 pt-2 sm:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-24 animate-pulse rounded-xl bg-[#F8FAFC]" />
            ))}
          </div>
        </div>
      ) : !lesson ? (
        <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white/80 px-6 py-12 text-center">
          <GraduationCap className="mx-auto h-9 w-9 text-[#0F172A]" />
          <h3 className="mt-3 font-display text-base font-bold text-[#0F172A]">
            Chọn ngôn ngữ &amp; chủ đề để bắt đầu buổi học
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#64748B]">
            Bấm <strong>Tạo bài học</strong> hoặc chọn một chủ đề gợi ý ở trên để nhận bộ từ vựng kèm phát âm, hội thoại mẫu và bài trắc nghiệm tức thì.
          </p>
          <button
            type="button"
            onClick={() => void handleGenerateLesson()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1E293B]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>Tạo bài học {targetLang} ngay</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Lesson Overview Banner */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-xs">
            <div className="text-[11px] font-semibold text-[#0F172A]">
              {targetLang} · {level}
            </div>
            <h3 className="mt-0.5 font-display text-lg font-bold text-[#0F172A]">
              {lesson.lessonTitle}
            </h3>
            {lesson.summary && (
              <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                {lesson.summary}
              </p>
            )}
          </div>

          {activeTab === "vocab" && (
            <div className="grid gap-3 sm:grid-cols-2">
              {lesson.vocabulary.map((item, idx) => {
                const speakKey = `vocab_${idx}`;
                return (
                  <div
                    key={`${idx}-${item.word}`}
                    className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display text-base font-bold text-[#0F172A]">
                            {item.word}
                          </div>
                          {item.phonetic && (
                            <div className="font-mono text-xs text-[#64748B]">
                              {item.phonetic}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSpeak(speakKey, item.word)}
                          disabled={ttsLoadingKey === speakKey}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#1E293B] hover:bg-[#F1F5F9]"
                        >
                          {speakingKey === speakKey ? (
                            <>
                              <Square className="h-3 w-3 fill-current text-red-600" />
                              <span>Dừng</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5 text-[#0F172A]" />
                              <span>
                                {ttsLoadingKey === speakKey ? "..." : "Phát âm"}
                              </span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="mt-2 text-sm font-semibold text-[#0F172A]">
                        {item.meaning}
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium text-[#0F172A]">
                          {item.example}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSpeak(`ex_${idx}`, item.example)}
                          className="shrink-0 rounded p-1 text-[#0F172A] hover:bg-white"
                          title="Nghe câu ví dụ"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {item.exampleMeaning && (
                        <div className="mt-1 text-[11px] text-[#64748B]">
                          {item.exampleMeaning}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === "dialogue" && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                <h4 className="font-display text-sm font-bold text-[#0F172A]">
                  Hội thoại tình huống thực tế
                </h4>
                <div className="space-y-2.5">
                  {lesson.miniDialogue.map((line, idx) => {
                    const key = `dlg_${idx}`;
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-3"
                      >
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#0F172A]">
                            {line.speaker}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSpeak(key, line.line)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1E293B] hover:bg-[#F1F5F9]"
                          >
                            {speakingKey === key ? (
                              <Square className="h-3 w-3 fill-current text-red-600" />
                            ) : (
                              <Volume2 className="h-3 w-3 text-[#0F172A]" />
                            )}
                            <span>Nghe</span>
                          </button>
                        </div>
                        <div className="text-sm font-semibold text-[#0F172A]">
                          {line.line}
                        </div>
                        {line.phonetic && (
                          <div className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                            {line.phonetic}
                          </div>
                        )}
                        <div className="mt-1 text-xs text-[#475569]">
                          {line.translation}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {lesson.grammarTip && (
                <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <h4 className="font-display text-sm font-bold text-[#0F172A]">
                    Điểm ngữ pháp trọng tâm: {lesson.grammarTip.title}
                  </h4>
                  {lesson.grammarTip.formula && (
                    <div className="rounded-xl border border-[#60A5FA]/70 bg-[#EFF6FF] px-3 py-2 font-mono text-xs font-semibold text-[#1D4ED8]">
                      {lesson.grammarTip.formula}
                    </div>
                  )}
                  <p className="text-xs leading-relaxed text-[#1E293B]">
                    {lesson.grammarTip.explanation}
                  </p>
                  {lesson.grammarTip.examples &&
                    lesson.grammarTip.examples.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="text-[11px] font-semibold text-[#475569]">
                          Ví dụ minh họa:
                        </div>
                        {lesson.grammarTip.examples.map((ex, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-2.5 text-xs"
                          >
                            <div className="font-semibold text-[#0F172A]">
                              {ex.sentence}
                            </div>
                            <div className="mt-0.5 text-[#64748B]">
                              {ex.translation}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                </div>
              )}
            </div>
          )}

          {activeTab === "quiz" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs">
                <span className="font-semibold text-[#0F172A]">
                  Kiểm tra kiến thức vừa học
                </span>
                <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                  Đúng {quizScore} / {lesson.quiz.length} câu
                </span>
              </div>

              {lesson.quiz.map((q, qIdx) => {
                const chosen = selectedAnswers[qIdx];
                const answered = chosen !== undefined;
                return (
                  <div
                    key={qIdx}
                    className="space-y-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs"
                  >
                    <div className="text-sm font-semibold text-[#0F172A]">
                      Câu {qIdx + 1}: {q.question}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oIdx) => {
                        const isSelected = chosen === oIdx;
                        const isRight = oIdx === q.correctIndex;
                        let cls =
                          "border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] hover:border-[#0F172A]";
                        if (answered) {
                          if (isRight) {
                            cls =
                              "border-[#16A34A] bg-emerald-50 font-semibold text-emerald-900";
                          } else if (isSelected) {
                            cls =
                              "border-red-400 bg-red-50 text-red-800";
                          } else {
                            cls =
                              "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]";
                          }
                        }
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            onClick={() =>
                              setSelectedAnswers((prev) => ({
                                ...prev,
                                [qIdx]: oIdx,
                              }))
                            }
                            className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${cls}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {answered && q.explanation && (
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
                        <strong>Giải thích:</strong> {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
