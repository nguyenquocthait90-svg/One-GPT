import React, { useEffect, useRef, useState } from "react";
import {
  BookMarked,
  Brain,
  Check,
  Copy,
  Edit3,
  FileCode2,
  FileUp,
  Lock,
  Plus,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import {
  decryptWithPassphrase,
  encryptWithPassphrase,
  isCryptoSupported,
} from "../lib/e2ee";
import {
  DEFAULT_ASSISTANT_CONFIG,
  KNOWLEDGE_DOMAINS,
  TONE_PRESETS,
  createExportTemplate,
  createKnowledgeDoc,
  createToneRule,
  type AssistantConfig,
  type DetailLevel,
  type KnowledgeDomain,
  type TonePresetId,
} from "../lib/assistantConfig";
import {
  createMemoryFact,
  getTopLanguages,
  getTopWorkHoursLabel,
  type BossMemory,
  type MemoryFact,
} from "../lib/memoryStore";

type ConfigTab = "knowledge" | "tone" | "templates" | "memory" | "e2ee";

const HUMOR_LABELS = [
  "0 · 100% nghiêm túc",
  "1 · Nhẹ nhàng",
  "2 · Thân thiện vừa phải",
  "3 · Vui nhộn hết nấc",
];

const QUICK_SAMPLE_DOCS: Array<{
  label: string;
  title: string;
  domain: KnowledgeDomain;
  content: string;
}> = [
  {
    label: "Mẫu quy chuẩn hợp đồng",
    title: "Quy chuẩn soạn thảo Hợp đồng & Báo cáo",
    domain: "Pháp lý",
    content:
      "- Ngôn ngữ: hành chính pháp lý Việt Nam chuẩn mực, tuyệt đối không dùng tiếng lóng hoặc emoji.\n- Bố cục bắt buộc: Quốc hiệu - Tiêu ngữ (nếu là văn bản chính thức), Tên hợp đồng/báo cáo, Căn cứ pháp lý, Thông tin các bên (Bên A / Bên B), Các Điều khoản (Điều 1, Điều 2...), Điều khoản chung, Chữ ký đại diện.\n- Luôn ghi rõ chỗ trống cần điền dạng [ĐIỀN THÔNG TIN].",
  },
  {
    label: "Mẫu chuẩn Code Style",
    title: "Quy chuẩn lập trình nội bộ (TypeScript)",
    domain: "Lập trình",
    content:
      "- Ngôn ngữ: TypeScript strict mode, cấm dùng kiểu any.\n- Đặt tên: PascalCase cho Component/Interface, camelCase cho hàm/biến, UPPER_SNAKE_CASE cho hằng số.\n- Luôn validate đầu vào, xử lý lỗi try/catch rõ ràng, ưu tiên hàm nhỏ gọn dễ tái sử dụng.\n- Không viết comment thừa giải thích cú pháp hiển nhiên.",
  },
];

const QUICK_RULE_SUGGESTIONS = [
  "Từ giờ hãy cực kỳ nghiêm túc khi làm báo cáo tài chính hoặc hợp đồng nhé!",
  "Luôn mở đầu bằng phần tóm tắt kết luận trong 2–3 dòng.",
  "Khi viết code, luôn kèm hướng dẫn chạy thử ngắn gọn ở cuối.",
];

export const AssistantConfigModal: React.FC<{
  open: boolean;
  initialTab?: ConfigTab;
  config: AssistantConfig;
  memory?: BossMemory;
  onChange: (next: AssistantConfig) => void;
  onMemoryChange?: (next: BossMemory) => void;
  onClose: () => void;
}> = ({
  open,
  initialTab = "knowledge",
  config,
  memory,
  onChange,
  onMemoryChange,
  onClose,
}) => {
  const [tab, setTab] = useState<ConfigTab>(initialTab);
  const [memFactDraft, setMemFactDraft] = useState("");
  const [memCategory, setMemCategory] = useState<MemoryFact["category"]>("Thói quen");

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  // Knowledge doc editor state
  const [docTitle, setDocTitle] = useState("");
  const [docDomain, setDocDomain] = useState<KnowledgeDomain>("Lập trình");
  const [docContent, setDocContent] = useState("");
  const [docFileName, setDocFileName] = useState<string | undefined>(undefined);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const docFileInputRef = useRef<HTMLInputElement | null>(null);

  // Tone rule draft
  const [ruleDraft, setRuleDraft] = useState("");

  // Export template creator state
  const [tplName, setTplName] = useState("");
  const [tplExt, setTplExt] = useState(".json");
  const [tplMime, setTplMime] = useState("application/json");
  const [tplInstructions, setTplInstructions] = useState("");
  const [showTplForm, setShowTplForm] = useState(false);

  // Client-side E2EE Vault state (AES-256-GCM)
  const [e2eePass, setE2eePass] = useState("");
  const [e2eeInput, setE2eeInput] = useState("");
  const [e2eeOutput, setE2eeOutput] = useState("");
  const [e2eeError, setE2eeError] = useState<string | null>(null);
  const [e2eeCopied, setE2eeCopied] = useState(false);
  const [e2eeBusy, setE2eeBusy] = useState(false);
  const [onPremCopied, setOnPremCopied] = useState(false);

  if (!open) return null;

  const activeDocCount = config.knowledgeDocs.filter((d) => d.enabled).length;
  const activeRuleCount = config.tone.rules.filter((r) => r.enabled).length;
  const activeTplCount = config.exportTemplates.filter((t) => t.enabled).length;

  const resetDocForm = () => {
    setDocTitle("");
    setDocDomain("Lập trình");
    setDocContent("");
    setDocFileName(undefined);
    setEditingDocId(null);
    setDocError(null);
  };

  const handleUploadDocFile = (file: File) => {
    setDocError(null);
    if (file.size > 512 * 1024) {
      setDocError("Tệp tài liệu văn bản tối đa 512KB để nạp trực tiếp vào bộ nhớ ngữ cảnh.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "").slice(0, 20000);
      if (!text.trim()) {
        setDocError("Tệp không có nội dung văn bản đọc được.");
        return;
      }
      setDocTitle((prev) => prev.trim() || file.name.replace(/\.[^.]+$/, ""));
      setDocFileName(file.name);
      setDocContent(text);
    };
    reader.onerror = () => {
      setDocError("Không thể đọc tệp này. Hãy dùng .txt, .md, .json, .csv hoặc file code.");
    };
    reader.readAsText(file);
  };

  const handleSaveDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docContent.trim()) {
      setDocError("Vui lòng nhập đầy đủ tên và nội dung tài liệu.");
      return;
    }
    setDocError(null);

    if (editingDocId) {
      onChange({
        ...config,
        knowledgeDocs: config.knowledgeDocs.map((d) =>
          d.id === editingDocId
            ? {
                ...d,
                title: docTitle.trim().slice(0, 120),
                domain: docDomain,
                content: docContent.trim().slice(0, 20000),
                fileName: docFileName,
                updatedAtMs: Date.now(),
              }
            : d
        ),
      });
    } else {
      const created = createKnowledgeDoc({
        title: docTitle,
        domain: docDomain,
        content: docContent,
        fileName: docFileName,
      });
      onChange({
        ...config,
        knowledgeDocs: [created, ...config.knowledgeDocs].slice(0, 20),
      });
    }
    resetDocForm();
  };

  const handleSelectTonePreset = (presetId: TonePresetId) => {
    const preset = TONE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChange({
      ...config,
      tone: {
        ...config.tone,
        preset: preset.id,
        humorLevel: preset.humorLevel,
        detailLevel: preset.detailLevel,
        addressing: preset.addressing,
      },
    });
  };

  const handleAddRule = (raw?: string) => {
    const text = (raw ?? ruleDraft).trim();
    if (!text) return;
    if (config.tone.rules.some((r) => r.text.toLowerCase() === text.toLowerCase())) {
      setRuleDraft("");
      return;
    }
    onChange({
      ...config,
      tone: {
        ...config.tone,
        rules: [createToneRule(text), ...config.tone.rules].slice(0, 20),
      },
    });
    if (!raw) setRuleDraft("");
  };

  const handleCreateTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplInstructions.trim()) return;
    const created = createExportTemplate({
      name: tplName,
      extension: tplExt,
      mimeType: tplMime,
      instructions: tplInstructions,
    });
    onChange({
      ...config,
      exportTemplates: [...config.exportTemplates, created].slice(0, 20),
    });
    setTplName("");
    setTplExt(".json");
    setTplMime("application/json");
    setTplInstructions("");
    setShowTplForm(false);
  };

  const handleResetAll = () => {
    onChange(DEFAULT_ASSISTANT_CONFIG);
    resetDocForm();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] bg-white px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-[#60A5FA]">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Tri thức riêng, Phong cách &amp; Định dạng xuất file
              </h3>
              <p className="text-xs text-[#64748B]">
                Lưu trên trình duyệt của bạn · Tự động áp dụng ngay cho mọi tin nhắn tiếp theo
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] font-medium text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              title="Đặt lại về mặc định"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">Mặc định</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#475569] transition-colors hover:bg-[#E2E8F0]"
              aria-label="Đóng"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 border-b border-[#E2E8F0] bg-[#F1F5F9] px-5 py-2">
          <button
            type="button"
            onClick={() => setTab("knowledge")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === "knowledge"
                ? "bg-[#0F172A] text-white shadow-xs"
                : "text-[#475569] hover:bg-white/80 hover:text-[#0F172A]"
            }`}
          >
            <BookMarked className={`h-3.5 w-3.5 ${tab === "knowledge" ? "text-[#60A5FA]" : "text-[#0F172A]"}`} />
            <span>Tài liệu chuyên ngành</span>
            {activeDocCount > 0 && (
              <span className="rounded bg-black/15 px-1.5 py-0.5 text-[10px] tabular-nums">
                {activeDocCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab("tone")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === "tone"
                ? "bg-[#0F172A] text-white shadow-xs"
                : "text-[#475569] hover:bg-white/80 hover:text-[#0F172A]"
            }`}
          >
            <SlidersHorizontal className={`h-3.5 w-3.5 ${tab === "tone" ? "text-[#60A5FA]" : "text-[#0F172A]"}`} />
            <span>Phong cách trả lời</span>
            {activeRuleCount > 0 && (
              <span className="rounded bg-black/15 px-1.5 py-0.5 text-[10px] tabular-nums">
                {activeRuleCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab("templates")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === "templates"
                ? "bg-[#0F172A] text-white shadow-xs"
                : "text-[#475569] hover:bg-white/80 hover:text-[#0F172A]"
            }`}
          >
            <FileCode2 className={`h-3.5 w-3.5 ${tab === "templates" ? "text-[#60A5FA]" : "text-[#0F172A]"}`} />
            <span>Định dạng xuất file</span>
            {activeTplCount > 0 && (
              <span className="rounded bg-black/15 px-1.5 py-0.5 text-[10px] tabular-nums">
                {activeTplCount}
              </span>
            )}
          </button>

          {memory && onMemoryChange && (
            <button
              type="button"
              onClick={() => setTab("memory")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === "memory"
                  ? "bg-[#0F172A] text-white shadow-xs"
                  : "text-[#475569] hover:bg-white/80 hover:text-[#0F172A]"
              }`}
            >
              <Brain className={`h-3.5 w-3.5 ${tab === "memory" ? "text-[#60A5FA]" : "text-[#0F172A]"}`} />
              <span>Trí nhớ dài hạn</span>
              {memory.facts.filter((f) => f.enabled).length > 0 && (
                <span className="rounded bg-black/15 px-1.5 py-0.5 text-[10px] tabular-nums">
                  {memory.facts.filter((f) => f.enabled).length}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setTab("e2ee")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === "e2ee"
                ? "bg-[#0F172A] text-white shadow-xs"
                : "text-[#475569] hover:bg-white/80 hover:text-[#0F172A]"
            }`}
          >
            <Shield className={`h-3.5 w-3.5 ${tab === "e2ee" ? "text-[#60A5FA]" : "text-[#0F172A]"}`} />
            <span>Bảo mật E2EE</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === "knowledge" && (
            <>
              {/* Add / Edit Knowledge Doc Form */}
              <form
                onSubmit={handleSaveDoc}
                className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-[#0F172A]">
                      {editingDocId ? "Cập nhật tài liệu chuyên ngành" : "Nạp tài liệu / quy chuẩn riêng"}
                    </h4>
                    <p className="text-[11px] text-[#64748B]">
                      Dán nội dung hoặc tải tệp .txt, .md, .json, .csv, code để One GPT &ldquo;thuộc bài&rdquo;
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      ref={docFileInputRef}
                      type="file"
                      accept=".txt,.md,.json,.csv,.xml,.sql,.html,.css,.js,.ts,.tsx,.py,.yaml,.yml,.log"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadDocFile(f);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => docFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                    >
                      <FileUp className="h-3.5 w-3.5" />
                      <span>Tải file văn bản</span>
                    </button>
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Tên tài liệu (VD: Quy chuẩn thương hiệu ACME)"
                    maxLength={120}
                    className="sm:col-span-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder-[#64748B] focus:border-[#0F172A] focus:bg-white focus:outline-none"
                  />
                  <select
                    value={docDomain}
                    onChange={(e) => setDocDomain(e.target.value as KnowledgeDomain)}
                    aria-label="Lĩnh vực"
                    className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                  >
                    {KNOWLEDGE_DOMAINS.map((dom) => (
                      <option key={dom} value={dom}>
                        {dom}
                      </option>
                    ))}
                  </select>
                </div>

                <textarea
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  rows={5}
                  maxLength={20000}
                  placeholder="Dán tài liệu chuyên ngành, quy định nội bộ, bảng thuật ngữ, hướng dẫn viết lách hoặc mẫu báo cáo tại đây..."
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#0F172A] placeholder-[#64748B] focus:border-[#0F172A] focus:bg-white focus:outline-none"
                />

                {docError && (
                  <p className="text-[11px] font-medium text-red-600">{docError}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {QUICK_SAMPLE_DOCS.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        onClick={() => {
                          setEditingDocId(null);
                          setDocTitle(sample.title);
                          setDocDomain(sample.domain);
                          setDocContent(sample.content);
                          setDocFileName(undefined);
                        }}
                        className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[11px] font-medium text-[#475569] hover:border-[#0F172A] hover:text-[#0F172A]"
                      >
                        + {sample.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    {editingDocId && (
                      <button
                        type="button"
                        onClick={resetDocForm}
                        className="rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F1F5F9]"
                      >
                        Hủy sửa
                      </button>
                    )}
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#60A5FA]" />
                      <span>{editingDocId ? "Lưu thay đổi" : "Thêm vào kho tri thức"}</span>
                    </button>
                  </div>
                </div>
              </form>

              {/* Saved Docs List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#0F172A]">
                    Kho tài liệu đã lưu ({config.knowledgeDocs.length})
                  </h4>
                  <span className="text-[11px] text-[#64748B]">
                    Bật/tắt từng tài liệu cho cuộc trò chuyện hiện tại
                  </span>
                </div>

                {config.knowledgeDocs.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white/70 py-8 text-center text-xs text-[#64748B]">
                    Chưa có tài liệu riêng nào. Hãy dán quy chuẩn hoặc bấm nút mẫu phía trên để thử ngay!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {config.knowledgeDocs.map((doc) => (
                      <div
                        key={doc.id}
                        className={`rounded-xl border p-3 transition-colors ${
                          doc.enabled
                            ? "border-[#0F172A]/35 bg-white"
                            : "border-[#E2E8F0] bg-[#F1F5F9] opacity-75"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                            <input
                              type="checkbox"
                              checked={doc.enabled}
                              onChange={() =>
                                onChange({
                                  ...config,
                                  knowledgeDocs: config.knowledgeDocs.map((d) =>
                                    d.id === doc.id ? { ...d, enabled: !d.enabled } : d
                                  ),
                                })
                              }
                              className="mt-0.5 h-4 w-4 rounded accent-[#0F172A]"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-xs font-bold text-[#0F172A]">
                                  {doc.title}
                                </span>
                                <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
                                  {doc.domain}
                                </span>
                                <span className="text-[10px] text-[#64748B] tabular-nums">
                                  {doc.content.length.toLocaleString("vi-VN")} ký tự
                                </span>
                              </div>
                              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#475569]">
                                {doc.content}
                              </p>
                            </div>
                          </label>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDocId(doc.id);
                                setDocTitle(doc.title);
                                setDocDomain(doc.domain);
                                setDocContent(doc.content);
                                setDocFileName(doc.fileName);
                              }}
                              className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                              title="Chỉnh sửa"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onChange({
                                  ...config,
                                  knowledgeDocs: config.knowledgeDocs.filter((d) => d.id !== doc.id),
                                })
                              }
                              className="rounded-lg p-1.5 text-[#475569] hover:bg-red-50 hover:text-red-600"
                              title="Xóa"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === "tone" && (
            <div className="space-y-5">
              {/* Presets */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#0F172A]">Chọn phong cách mặc định</h4>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {TONE_PRESETS.map((preset) => {
                    const active = config.tone.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectTonePreset(preset.id)}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? "border-[#0F172A] bg-[#F8FAFC]"
                            : "border-[#E2E8F0] bg-white hover:border-[#0F172A]/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0F172A]">{preset.label}</span>
                          {active && <Check className="h-3.5 w-3.5 text-[#0F172A]" />}
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#475569]">
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sliders & Addressing */}
              <div className="grid gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#0F172A]">
                    <span>Độ thân thiện & sáng tạo</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    step={1}
                    value={config.tone.humorLevel}
                    onChange={(e) => {
                      const val = Number(e.target.value) as 0 | 1 | 2 | 3;
                      onChange({
                        ...config,
                        tone: { ...config.tone, humorLevel: val },
                      });
                    }}
                    className="w-full accent-[#0F172A]"
                  />
                  <div className="mt-1 text-[11px] font-medium text-[#0F172A]">
                    {HUMOR_LABELS[config.tone.humorLevel]}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold text-[#0F172A]">
                    Độ chi tiết
                  </label>
                  <div className="flex rounded-lg bg-[#F1F5F9] p-1">
                    {(
                      [
                        { id: "concise", label: "Ngắn gọn" },
                        { id: "balanced", label: "Vừa đủ" },
                        { id: "deep", label: "Chi tiết" },
                      ] as Array<{ id: DetailLevel; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...config,
                            tone: { ...config.tone, detailLevel: opt.id },
                          })
                        }
                        className={`flex-1 rounded-md py-1 text-[11px] font-medium transition-colors ${
                          config.tone.detailLevel === opt.id
                            ? "bg-white text-[#0F172A] shadow-xs"
                            : "text-[#64748B] hover:text-[#0F172A]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold text-[#0F172A]">
                    Cách xưng hô
                  </label>
                  <input
                    type="text"
                    value={config.tone.addressing}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        tone: { ...config.tone, addressing: e.target.value.slice(0, 60) },
                      })
                    }
                    placeholder="VD: Em / Sếp Thái"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#0F172A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Trend & Mood Toggles + Slash Guide */}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A]">
                      Bắt trend MXH Việt Nam
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#475569]">
                      Pha nhẹ tiếng lóng &amp; meme mới nhất (tự tắt khi bật /serious).
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(config.tone.trendMode)}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        tone: { ...config.tone, trendMode: e.target.checked },
                      })
                    }
                    className="mt-0.5 h-4 w-4 accent-[#0F172A]"
                  />
                </label>

                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A]">
                      Đọc vị tâm trạng tự động
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#475569]">
                      Deadline căng → ngắn gọn súc tích; vui vẻ → tăng năng lượng.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.tone.moodAdaptation !== false}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        tone: { ...config.tone, moodAdaptation: e.target.checked },
                      })
                    }
                    className="mt-0.5 h-4 w-4 accent-[#0F172A]"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] px-3.5 py-2.5 text-[11px] text-[#334155]">
                <strong>Lệnh biến hóa nhanh trong ô chat:</strong>{" "}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[#0F172A]">/serious</code>{" "}
                hoặc{" "}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[#0F172A]">/congviec</code>{" "}
                (cố vấn lạnh lùng 0% đùa),{" "}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[#0F172A]">/creative</code>{" "}
                (vui nhộn),{" "}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[#0F172A]">/trend</code>{" "}
                (bắt trend),{" "}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[#0F172A]">/normal</code>{" "}
                (mặc định).
              </div>

              {/* Custom Tone Rules */}
              <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <div>
                  <h4 className="text-xs font-bold text-[#0F172A]">
                    Quy tắc &amp; lệnh phong cách riêng
                  </h4>
                  <p className="text-[11px] text-[#64748B]">
                    Bạn cũng có thể gõ thẳng trong chat kiểu: &ldquo;Từ giờ hãy cực kỳ nghiêm túc khi làm báo cáo nhé!&rdquo;
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={ruleDraft}
                    onChange={(e) => setRuleDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddRule();
                      }
                    }}
                    placeholder="Nhập quy tắc mới (VD: Khi soạn hợp đồng tuyệt đối không dùng emoji)..."
                    maxLength={300}
                    className="min-w-0 flex-1 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F172A] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddRule()}
                    className="shrink-0 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E293B]"
                  >
                    Thêm
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_RULE_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleAddRule(s)}
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[11px] text-[#475569] hover:border-[#0F172A] hover:text-[#0F172A]"
                    >
                      + {s}
                    </button>
                  ))}
                </div>

                {config.tone.rules.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {config.tone.rules.map((rule) => (
                      <div
                        key={rule.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-xs text-[#0F172A]">
                          <input
                            type="checkbox"
                            checked={rule.enabled}
                            onChange={() =>
                              onChange({
                                ...config,
                                tone: {
                                  ...config.tone,
                                  rules: config.tone.rules.map((r) =>
                                    r.id === rule.id ? { ...r, enabled: !r.enabled } : r
                                  ),
                                },
                              })
                            }
                            className="h-3.5 w-3.5 accent-[#0F172A]"
                          />
                          <span className={rule.enabled ? "" : "line-through text-[#64748B]"}>
                            {rule.text}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...config,
                              tone: {
                                ...config.tone,
                                rules: config.tone.rules.filter((r) => r.id !== rule.id),
                              },
                            })
                          }
                          className="shrink-0 rounded p-1 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                          title="Xóa quy tắc"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "templates" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-[#0F172A]">
                    Định dạng xuất file &amp; chuẩn code quen thuộc
                  </h4>
                  <p className="text-[11px] text-[#64748B]">
                    Bật các định dạng bạn hay dùng để One GPT tuân thủ tuyệt đối khi xuất file tải về
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTplForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
                >
                  <Plus className="h-3.5 w-3.5 text-[#60A5FA]" />
                  <span>Tạo mẫu riêng</span>
                </button>
              </div>

              {showTplForm && (
                <form
                  onSubmit={handleCreateTemplate}
                  className="space-y-2.5 rounded-2xl border border-[#0F172A]/30 bg-white p-4 shadow-xs"
                >
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={tplName}
                      onChange={(e) => setTplName(e.target.value)}
                      placeholder="Tên mẫu (VD: JSON Config App)"
                      className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs focus:border-[#0F172A] focus:bg-white focus:outline-none"
                    />
                    <input
                      type="text"
                      value={tplExt}
                      onChange={(e) => setTplExt(e.target.value)}
                      placeholder="Đuôi file (VD: .json, .tsx)"
                      className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 font-mono text-xs focus:border-[#0F172A] focus:bg-white focus:outline-none"
                    />
                    <input
                      type="text"
                      value={tplMime}
                      onChange={(e) => setTplMime(e.target.value)}
                      placeholder="MIME type (VD: application/json)"
                      className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 font-mono text-xs focus:border-[#0F172A] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <textarea
                    value={tplInstructions}
                    onChange={(e) => setTplInstructions(e.target.value)}
                    rows={3}
                    placeholder="Mô tả chi tiết cấu trúc bắt buộc, tên trường, bảng màu thương hiệu hoặc chuẩn code..."
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 text-xs focus:border-[#0F172A] focus:bg-white focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTplForm(false)}
                      className="rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs text-[#475569]"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Lưu mẫu
                    </button>
                  </div>
                </form>
              )}

              <div className="grid gap-2.5 sm:grid-cols-2">
                {config.exportTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      tpl.enabled
                        ? "border-[#0F172A]/45 bg-[#F8FAFC]"
                        : "border-[#E2E8F0] bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={tpl.enabled}
                          onChange={() =>
                            onChange({
                              ...config,
                              exportTemplates: config.exportTemplates.map((t) =>
                                t.id === tpl.id ? { ...t, enabled: !t.enabled } : t
                              ),
                            })
                          }
                          className="mt-0.5 h-4 w-4 accent-[#0F172A]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-[#0F172A]">
                              {tpl.name}
                            </span>
                            <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0F172A]">
                              {tpl.extension}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#475569]">
                            {tpl.instructions}
                          </p>
                        </div>
                      </label>

                      {!tpl.isPreset && (
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...config,
                              exportTemplates: config.exportTemplates.filter((t) => t.id !== tpl.id),
                            })
                          }
                          className="shrink-0 rounded p-1 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                          title="Xóa mẫu"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "memory" && memory && onMemoryChange && (
            <div className="space-y-4">
              {/* Auto-learned Habits */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-[#0F172A]">
                      Thói quen tự động học được
                    </h4>
                    <p className="text-[11px] text-[#64748B]">
                      Tổng hợp từ {memory.totalMessagesObserved} tin nhắn · tự động nhớ ngữ cảnh dự án cũ từ lịch sử trò chuyện.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onMemoryChange({
                        facts: [],
                        preferredLanguages: {},
                        hourBuckets: {},
                        totalMessagesObserved: 0,
                        lastUpdatedAtMs: Date.now(),
                      })
                    }
                    className="rounded-lg border border-[#E5C9B4] bg-[#FDF6F0] px-2.5 py-1 text-[11px] font-medium text-[#9A3412] hover:bg-[#FAE9DC]"
                  >
                    Xóa toàn bộ trí nhớ
                  </button>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#F8FAFC] p-3">
                    <div className="text-[11px] font-semibold text-[#475569]">
                      Ngôn ngữ / Công nghệ hay dùng
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {getTopLanguages(memory, 6).length > 0 ? (
                        getTopLanguages(memory, 6).map((lang) => (
                          <span
                            key={lang}
                            className="rounded-md bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#0F172A]"
                          >
                            {lang}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-[#64748B]">
                          Chưa đủ dữ liệu — chat thêm để One GPT tự học!
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] p-3">
                    <div className="text-[11px] font-semibold text-[#475569]">
                      Khung giờ làm việc thường xuyên
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-[#0F172A]">
                      {getTopWorkHoursLabel(memory) || "Đang quan sát thói quen..."}
                    </div>
                  </div>
                </div>
              </div>

              {/* Manual Facts */}
              <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4">
                <div>
                  <h4 className="text-xs font-bold text-[#0F172A]">
                    Ghi nhớ dài hạn về bạn
                  </h4>
                  <p className="text-[11px] text-[#64748B]">
                    Thêm thủ công hoặc gõ thẳng trong chat kiểu: &ldquo;Nhớ rằng mình thích code TypeScript không dùng any&rdquo;.
                  </p>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!memFactDraft.trim()) return;
                    onMemoryChange({
                      ...memory,
                      facts: [
                        createMemoryFact(memFactDraft, memCategory),
                        ...memory.facts,
                      ].slice(0, 40),
                      lastUpdatedAtMs: Date.now(),
                    });
                    setMemFactDraft("");
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <select
                    value={memCategory}
                    onChange={(e) =>
                      setMemCategory(e.target.value as MemoryFact["category"])
                    }
                    className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-2 text-xs text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                  >
                    <option value="Thói quen">Thói quen</option>
                    <option value="Kỹ thuật">Kỹ thuật</option>
                    <option value="Dự án">Dự án</option>
                    <option value="Cá nhân">Cá nhân</option>
                  </select>
                  <input
                    type="text"
                    value={memFactDraft}
                    onChange={(e) => setMemFactDraft(e.target.value)}
                    placeholder="VD: Luôn dùng đơn vị VNĐ khi làm báo cáo tài chính..."
                    maxLength={280}
                    className="min-w-0 flex-1 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F172A] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E293B]"
                  >
                    Lưu nhớ
                  </button>
                </form>

                {memory.facts.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-6 text-center text-xs text-[#64748B]">
                    Chưa có ghi nhớ dài hạn nào. Hãy thêm điều bạn muốn One GPT luôn nhớ!
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {memory.facts.map((fact) => (
                      <div
                        key={fact.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={fact.enabled}
                            onChange={() =>
                              onMemoryChange({
                                ...memory,
                                facts: memory.facts.map((f) =>
                                  f.id === fact.id ? { ...f, enabled: !f.enabled } : f
                                ),
                              })
                            }
                            className="h-3.5 w-3.5 accent-[#0F172A]"
                          />
                          <span className="shrink-0 rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F172A]">
                            {fact.category}
                          </span>
                          <span className="truncate text-xs text-[#0F172A]">
                            {fact.text}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            onMemoryChange({
                              ...memory,
                              facts: memory.facts.filter((f) => f.id !== fact.id),
                            })
                          }
                          className="shrink-0 rounded p-1 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                          title="Xóa ghi nhớ"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "e2ee" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                      <Lock className="h-3.5 w-3.5 text-[#2563EB]" />
                      <span>Két Mã Hóa Đầu Cuối Client-Side (AES-256-GCM)</span>
                    </h4>
                    <p className="mt-1 text-[11.5px] text-[#64748B]">
                      Mọi thao tác mã hóa/giải mã chạy hoàn toàn trên trình duyệt bằng Web Crypto API (PBKDF2 100.000 vòng SHA-256). Khóa riêng tư không bao giờ gửi lên máy chủ.
                    </p>
                  </div>
                </div>

                {!isCryptoSupported() && (
                  <div className="rounded-lg border border-[#E5C9B4] bg-[#FDF6F0] px-3 py-2 text-xs text-[#7C2D12]">
                    Trình duyệt hiện tại không hỗ trợ Web Crypto API.
                  </div>
                )}

                <input
                  type="password"
                  value={e2eePass}
                  onChange={(e) => setE2eePass(e.target.value)}
                  placeholder="Nhập mật khẩu / khóa riêng tư (tối thiểu 6 ký tự)..."
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />

                <textarea
                  value={e2eeInput}
                  onChange={(e) => setE2eeInput(e.target.value)}
                  rows={4}
                  placeholder="Dán văn bản/JSON nhạy cảm cần mã hóa, hoặc dán phong bì E2EE JSON cần giải mã..."
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#0F172A] placeholder-[#64748B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={e2eeBusy}
                    onClick={async () => {
                      setE2eeBusy(true);
                      setE2eeError(null);
                      try {
                        const out = await encryptWithPassphrase(e2eeInput, e2eePass);
                        setE2eeOutput(out);
                      } catch (err) {
                        setE2eeError(err instanceof Error ? err.message : "Không thể mã hóa.");
                      } finally {
                        setE2eeBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:opacity-50"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#60A5FA]" />
                    <span>Mã hóa AES-256</span>
                  </button>
                  <button
                    type="button"
                    disabled={e2eeBusy}
                    onClick={async () => {
                      setE2eeBusy(true);
                      setE2eeError(null);
                      try {
                        const out = await decryptWithPassphrase(e2eeInput, e2eePass);
                        setE2eeOutput(out);
                      } catch (err) {
                        setE2eeError(err instanceof Error ? err.message : "Không thể giải mã.");
                      } finally {
                        setE2eeBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] disabled:opacity-50"
                  >
                    <Unlock className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>Giải mã</span>
                  </button>
                </div>

                {e2eeError && (
                  <div className="rounded-lg border border-[#E5C9B4] bg-[#FDF6F0] px-3 py-2 text-xs text-[#7C2D12]">
                    {e2eeError}
                  </div>
                )}

                {e2eeOutput && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#475569]">
                      <span>Kết quả xử lý cục bộ</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(e2eeOutput).catch(() => {});
                          setE2eeCopied(true);
                          setTimeout(() => setE2eeCopied(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[#2563EB] hover:bg-[#EFF6FF]"
                      >
                        {e2eeCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        <span>{e2eeCopied ? "Đã chép" : "Sao chép"}</span>
                      </button>
                    </div>
                    <pre className="max-h-40 overflow-auto rounded-xl border border-[#E2E8F0] bg-[#0B1120] p-3 font-mono text-[11.5px] leading-relaxed text-[#F1F5F9] whitespace-pre-wrap break-all">
                      {e2eeOutput}
                    </pre>
                  </div>
                )}
              </div>

              {/* On-Premise Docker Sync */}
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                    <Shield className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>Triển khai On-Premise nội bộ (Docker + Redis + PostgreSQL)</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard
                        .writeText("docker compose -f blueprint/docker-compose.onprem.yml up -d --build")
                        .catch(() => {});
                      setOnPremCopied(true);
                      setTimeout(() => setOnPremCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#F1F5F9]"
                  >
                    {onPremCopied ? <Check className="h-3 w-3 text-[#16A34A]" /> : <Copy className="h-3 w-3" />}
                    <span>{onPremCopied ? "Đã chép lệnh" : "Chép lệnh"}</span>
                  </button>
                </div>
                <p className="text-[11.5px] text-[#64748B]">
                  Dự án đã kèm sẵn cấu hình đa tầng tại <code className="rounded bg-[#F1F5F9] px-1 py-0.5 font-mono text-[#1E293B]">blueprint/Dockerfile</code> và <code className="rounded bg-[#F1F5F9] px-1 py-0.5 font-mono text-[#1E293B]">blueprint/docker-compose.onprem.yml</code> (gồm One GPT, Redis LRU 256MB và PostgreSQL 16).
                </p>
                <pre className="overflow-x-auto rounded-lg bg-[#0B1120] p-3 font-mono text-[11.5px] text-[#F1F5F9]">
                  docker compose -f blueprint/docker-compose.onprem.yml up -d --build
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-5 py-3">
          <div className="text-[11px] text-[#475569]">
            Đang kích hoạt:{" "}
            <strong className="text-[#0F172A]">{activeDocCount}</strong> tài liệu ·{" "}
            <strong className="text-[#0F172A]">{activeRuleCount}</strong> quy tắc ·{" "}
            <strong className="text-[#0F172A]">{activeTplCount}</strong> mẫu xuất
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#0F172A] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
};
