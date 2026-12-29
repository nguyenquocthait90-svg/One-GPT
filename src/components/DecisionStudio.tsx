import React, { useState } from "react";
import { CheckCircle2, FileUp, Scale, Sparkles } from "lucide-react";

type DecisionMode = "quick_audit" | "noul" | "choice" | "score";

interface NoulAnswer {
  type: "noul";
  noul: number;
  confidence: number;
}

interface ChoiceAnswer {
  type: "choice";
  choice: string;
  confidence: number;
  probabilities: Record<string, number>;
}

interface ScoreAnswer {
  type: "score";
  score: number;
  confidence: number;
  legend: Record<string, string>;
  probabilities: Record<string, number>;
}

type DecisionAnswer = NoulAnswer | ChoiceAnswer | ScoreAnswer;

const QUICK_SAMPLE_TEXT =
  "Khách hàng phản hồi: Giao hàng trễ 3 ngày và hộp đựng bị móp góc, nhưng sản phẩm bên trong hoạt động bình thường. Mong shop hỗ trợ mã giảm giá cho lần sau.";

export const DecisionStudio: React.FC = () => {
  const [mode, setMode] = useState<DecisionMode>("quick_audit");
  const [inputText, setInputText] = useState(QUICK_SAMPLE_TEXT);
  const [instruction, setInstruction] = useState(
    "Nội dung này có phản ánh lỗi chất lượng sản phẩm không?"
  );
  const [trueDesc, setTrueDesc] = useState("Sản phẩm bị hỏng, thiếu phụ kiện hoặc sai mẫu.");
  const [falseDesc, setFalseDesc] = useState("Chỉ góp ý vận chuyển, giá cả hoặc sở thích.");
  const [choiceLines, setChoiceLines] = useState(
    "van_chuyen: Vấn đề giao hàng và đóng gói\nchat_luong: Lỗi kỹ thuật hoặc hư hỏng sản phẩm\nthanh_toan: Hóa đơn, hoàn tiền và khuyến mãi\nkhac: Yêu cầu khác"
  );
  const [rubricLines, setRubricLines] = useState(
    "Mức 1: Không hài lòng hoặc cần xử lý gấp\nMức 2: Trung lập, có góp ý nhẹ\nMức 3: Hài lòng, phản hồi tích cực"
  );
  const [attachment, setAttachment] = useState<{
    name: string;
    data: string;
    mimeType: string;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, DecisionAnswer> | null>(
    null
  );

  const handleFileChange = (file: File) => {
    if (file.size > 6 * 1024 * 1024) {
      setError("Tệp đính kèm tối đa 6MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const base64 = dataUrl.split(",")[1] || "";
      setAttachment({
        name: file.name,
        data: base64,
        mimeType: file.type || "image/png",
      });
    };
    reader.readAsDataURL(file);
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        mode,
        inputText,
        attachment: attachment
          ? { data: attachment.data, mimeType: attachment.mimeType }
          : undefined,
      };

      if (mode === "noul") {
        payload.instruction = instruction;
        payload.trueDescription = trueDesc;
        payload.falseDescription = falseDesc;
      } else if (mode === "choice") {
        const opts: Record<string, string> = {};
        for (const line of choiceLines.split("\n")) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const idx = trimmed.indexOf(":");
          if (idx > 0) {
            opts[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
          } else {
            opts[trimmed] = trimmed;
          }
        }
        payload.instruction = instruction;
        payload.options = opts;
      } else if (mode === "score") {
        payload.instruction = instruction;
        payload.rubric = rubricLines
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);
      }

      const res = await fetch("/api/decide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        answers?: Record<string, DecisionAnswer>;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Không thể chấm điểm nội dung.");
      }
      setAnswers(data.answers || {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi đánh giá.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col gap-5 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">
            Chấm Điểm, Phân Loại & Quyết Định Nhanh
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Đo xác suất Có/Không, phân loại nhãn và chấm điểm theo thang tiêu chí chuẩn xác
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1">
          {[
            { id: "quick_audit" as const, label: "Đánh giá tổng hợp" },
            { id: "noul" as const, label: "Có / Không" },
            { id: "choice" as const, label: "Phân loại" },
            { id: "score" as const, label: "Chấm điểm Rubric" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id);
                setAnswers(null);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                mode === tab.id
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleEvaluate}
        className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs"
      >
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold text-[#0F172A]">
              Nội dung cần chấm điểm / phân loại
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#F1F5F9]">
              <FileUp className="h-3.5 w-3.5 text-[#0F172A]" />
              <span>{attachment ? attachment.name : "Đính kèm Ảnh / PDF"}</span>
              <input
                type="file"
                accept="image/*,.pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileChange(f);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            rows={4}
            placeholder="Dán email, bài viết, nhận xét khách hàng, hoặc mô tả cần đánh giá..."
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-sm text-[#0F172A] focus:border-[#0F172A] focus:bg-white focus:outline-none"
          />
        </div>

        {mode !== "quick_audit" && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
              Câu hỏi / Tiêu chí đánh giá
            </label>
            <input
              type="text"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F172A] focus:bg-white focus:outline-none"
            />
          </div>
        )}

        {mode === "noul" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                Mô tả trường hợp ĐÚNG (Có)
              </label>
              <input
                type="text"
                value={trueDesc}
                onChange={(e) => setTrueDesc(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                Mô tả trường hợp SAI (Không)
              </label>
              <input
                type="text"
                value={falseDesc}
                onChange={(e) => setFalseDesc(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>
          </div>
        )}

        {mode === "choice" && (
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#475569]">
              Các nhóm phân loại (mỗi dòng: <code>ma_nhom: mô tả</code>)
            </label>
            <textarea
              value={choiceLines}
              onChange={(e) => setChoiceLines(e.target.value)}
              rows={4}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 font-mono text-xs text-[#0F172A]"
            />
          </div>
        )}

        {mode === "score" && (
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#475569]">
              Thang điểm từ thấp đến cao (mỗi dòng 1 mức)
            </label>
            <textarea
              value={rubricLines}
              onChange={(e) => setRubricLines(e.target.value)}
              rows={4}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs text-[#0F172A]"
            />
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          {attachment && (
            <button
              type="button"
              onClick={() => setAttachment(null)}
              className="rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs text-[#475569] hover:bg-[#F8FAFC]"
            >
              Bỏ tệp
            </button>
          )}
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1E293B] disabled:opacity-60"
          >
            <Scale className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>{loading ? "Đang phân tích..." : "Chấm điểm ngay"}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {answers && (
        <div className="grid gap-4 sm:grid-cols-2">
          {Object.entries(answers).map(([key, ans]) => (
            <div
              key={key}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#0F172A]" />
                  <span>{key}</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-[#475569]">
                  Độ tin cậy: {Math.round((ans.confidence || 0) * 100)}%
                </span>
              </div>

              {ans.type === "noul" && (
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-bold text-[#0F172A]">
                      {ans.noul >= 0.5 ? "ĐÚNG (Có)" : "SAI (Không)"}
                    </span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#0F172A]">
                      P(Có) = {Math.round(ans.noul * 100)}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#F1F5F9]">
                    <div
                      className="h-full rounded-full bg-[#0F172A]"
                      style={{ width: `${Math.round(ans.noul * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {ans.type === "choice" && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                    <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>Nhãn chọn: {ans.choice}</span>
                  </div>
                  <div className="space-y-1.5">
                    {Object.entries(ans.probabilities || {})
                      .sort(([, a], [, b]) => b - a)
                      .map(([opt, prob]) => (
                        <div key={opt} className="space-y-0.5">
                          <div className="flex justify-between text-[11px] text-[#334155]">
                            <span>{opt}</span>
                            <span className="font-mono tabular-nums">
                              {Math.round(prob * 100)}%
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-[#F1F5F9]">
                            <div
                              className="h-full rounded-full bg-[#0F172A]"
                              style={{ width: `${Math.round(prob * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {ans.type === "score" && (
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-bold text-[#0F172A]">
                      Điểm kỳ vọng:
                    </span>
                    <span className="font-mono text-sm font-bold tabular-nums text-[#0F172A]">
                      {(ans.score + 1).toFixed(2)} /{" "}
                      {Object.keys(ans.legend || {}).length || 1}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {Object.entries(ans.probabilities || {}).map(([idx, prob]) => (
                      <div key={idx} className="space-y-0.5">
                        <div className="flex justify-between gap-2 text-[11px] text-[#334155]">
                          <span className="truncate">
                            {ans.legend?.[idx] || `Mức ${Number(idx) + 1}`}
                          </span>
                          <span className="shrink-0 font-mono tabular-nums">
                            {Math.round(prob * 100)}%
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#F1F5F9]">
                          <div
                            className="h-full rounded-full bg-[#2563EB]"
                            style={{ width: `${Math.round(prob * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
