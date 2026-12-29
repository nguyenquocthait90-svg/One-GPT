import React, { useState } from "react";
import { Image as ImageIcon, Search, Sparkles, X } from "lucide-react";
import type { ChatSession } from "../lib/chatStore";

interface SmartSearchResult {
  session: ChatSession;
  score: number;
}

export const SmartSearchModal: React.FC<{
  open: boolean;
  sessions: ChatSession[];
  onClose: () => void;
  onSelectSession: (session: ChatSession) => void;
}> = ({ open, sessions, onClose, onSelectSession }) => {
  const [query, setQuery] = useState("");
  const [mediaFile, setMediaFile] = useState<{
    name: string;
    data: string;
    mimeType: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SmartSearchResult[] | null>(null);

  if (!open) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() && !mediaFile) return;
    if (sessions.length === 0) {
      setResults([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const items = sessions.slice(0, 35).map((s) => ({
        id: s.sessionId,
        text: `${s.title}\n${s.lastMessagePreview || ""}`.trim(),
      }));

      const res = await fetch("/api/embed-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: query.trim(),
          queryMedia: mediaFile
            ? { data: mediaFile.data, mimeType: mediaFile.mimeType }
            : undefined,
          items,
        }),
      });
      const data = (await res.json()) as {
        results?: Array<{ id: string; score: number }>;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Không thể tìm kiếm theo ngữ nghĩa.");
      }

      const byId = new Map(sessions.map((s) => [s.sessionId, s]));
      const mapped: SmartSearchResult[] = [];
      for (const r of data.results || []) {
        const s = byId.get(r.id);
        if (s) mapped.push({ session: s, score: r.score });
      }
      setResults(mapped);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Đã xảy ra lỗi khi tìm kiếm thông minh."
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePickMedia = (file: File) => {
    if (file.size > 4 * 1024 * 1024) {
      setError("Tệp tìm kiếm tối đa 4MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const base64 = dataUrl.split(",")[1] || "";
      setMediaFile({
        name: file.name,
        data: base64,
        mimeType: file.type || "image/png",
      });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Tìm kiếm thông minh theo ngữ nghĩa
            </h3>
            <p className="text-xs text-[#64748B]">
              So khớp ý nghĩa câu hỏi, ảnh hoặc đoạn âm thanh với lịch sử hội thoại
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#E2E8F0]"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSearch} className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nhập ý tưởng, chủ đề hoặc nội dung cần tìm..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2.5 pr-3 pl-9 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9]">
              <ImageIcon className="h-4 w-4 text-[#0F172A]" />
              <span className="hidden sm:inline">Ảnh/Âm thanh</span>
              <input
                type="file"
                accept="image/*,audio/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handlePickMedia(f);
                  e.target.value = "";
                }}
              />
            </label>

            <button
              type="submit"
              disabled={loading || (!query.trim() && !mediaFile)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#60A5FA]" />
              <span>{loading ? "Đang so khớp..." : "Tìm"}</span>
            </button>
          </div>

          {mediaFile && (
            <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#334155]">
              <span className="truncate">Đính kèm tìm kiếm: {mediaFile.name}</span>
              <button
                type="button"
                onClick={() => setMediaFile(null)}
                className="text-[#64748B] hover:text-red-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </form>

        {error && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
          {results === null ? (
            <div className="py-6 text-center text-xs text-[#64748B]">
              Hiện có {sessions.length} cuộc trò chuyện sẵn sàng để so khớp ngữ nghĩa.
            </div>
          ) : results.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#64748B]">
              Chưa có cuộc trò chuyện phù hợp.
            </div>
          ) : (
            results.map(({ session, score }) => (
              <button
                key={session.sessionId}
                type="button"
                onClick={() => {
                  onSelectSession(session);
                  onClose();
                }}
                className="flex w-full items-start justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 text-left transition-colors hover:border-[#0F172A] hover:bg-[#F8FAFC]"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-[#0F172A]">
                    {session.title}
                  </div>
                  {session.lastMessagePreview && (
                    <div className="mt-0.5 line-clamp-2 text-[11px] text-[#64748B]">
                      {session.lastMessagePreview}
                    </div>
                  )}
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[#0F172A]">
                  {Math.max(0, Math.round(score * 100))}%
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
