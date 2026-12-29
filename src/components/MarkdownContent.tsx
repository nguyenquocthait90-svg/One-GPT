import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  FileCode2,
  Image as ImageIcon,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  formatFileSize,
  readFilesAsAttachments,
  type PendingAttachment,
} from "../lib/attachments";
import {
  applyImageEdit,
  findSourceImage,
  svgTextToPngDataUrl,
  type EditedImageResult,
  type ImageEditSpec,
} from "../lib/imageEditor";
import {
  MiniWebAppCard,
  PptxDeckCard,
  XlsxWorkbookCard,
} from "./RichArtifactCards";
import { ChatCodeGuard } from "./YouCodeGuard";

export interface CodeBlockFooterInfo {
  code: string;
  originalCode: string;
  language: string;
  blockKey: string;
}

interface MarkdownContentProps {
  content: string;
  sourceImages?: PendingAttachment[];
  onUseEditedImage?: (att: PendingAttachment) => void;
  isStreaming?: boolean;
  enableCodeGuard?: boolean;
  renderCodeFooter?: (info: CodeBlockFooterInfo) => React.ReactNode;
}

interface MarkdownActionContextValue {
  sourceImages?: PendingAttachment[];
  onUseEditedImage?: (att: PendingAttachment) => void;
  isStreaming?: boolean;
  enableCodeGuard?: boolean;
  renderCodeFooter?: (info: CodeBlockFooterInfo) => React.ReactNode;
}

const MarkdownActionContext = createContext<MarkdownActionContextValue>({});

function hashCodeBlockKey(lang: string, code: string): string {
  let h = 2166136261;
  const input = `${lang}:${code}`;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `yc_${(h >>> 0).toString(36)}_${input.length}`;
}
const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS = [[rehypeKatex, { strict: false, throwOnError: false }]] as never;

/**
 * Normalize LaTeX delimiters (\[...\], \(...\), and inline $$...$$ inside text lines)
 * while leaving fenced code blocks and inline code untouched.
 */
function formatDisplayMathWithIndent(
  expr: string,
  fullText: string,
  offset: number
): string {
  const cleaned = expr.trim();
  if (!cleaned) return "";
  const lineStart = fullText.lastIndexOf("\n", offset - 1) + 1;
  const linePrefix = fullText.slice(lineStart, offset);
  const listMatch = linePrefix.match(/^(\s*(?:[-*+]|\d+\.)\s+)/);
  const indent = listMatch ? " ".repeat(listMatch[1].length) : "";
  const indentedBody = cleaned
    .split("\n")
    .map((l) => (l.trim() ? `${indent}${l}` : ""))
    .join("\n");
  if (!indent) {
    return `\n\n$$\n${indentedBody}\n$$\n\n`;
  }
  return `\n\n${indent}$$\n${indentedBody}\n${indent}$$\n\n${indent}`;
}

function normalizeMathDelimiters(raw: string): string {
  if (!raw) return "";
  // Split out fenced code blocks first so we never modify code/artifact blocks
  const parts = raw.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part) => {
      if (part.startsWith("```")) return part;
      // Split out inline code spans (`...`)
      const tokens = part.split(/(`[^`\n]+`)/g);
      let out = "";
      for (let i = 0; i < tokens.length; i++) {
        const seg = tokens[i];
        if (i % 2 === 1) {
          out += seg;
          continue;
        }
        let transformed = seg;
        // \( ... \) -> inline math
        transformed = transformed.replace(/\\\(([\s\S]*?)\\\)/g, (_m, expr: string) => {
          return `$${expr.trim()}$`;
        });
        // \[ ... \] -> display math block (preserving list indentation)
        transformed = transformed.replace(
          /\\\[([\s\S]*?)\\\]/g,
          (_m, expr: string, offset: number) =>
            formatDisplayMathWithIndent(expr, out + transformed, out.length + offset)
        );
        // Ensure $$...$$ sitting inline on a bullet/sentence gets clean display formatting
        // without breaking the enclosing list item
        transformed = transformed.replace(
          /\$\$([\s\S]*?)\$\$/g,
          (_m, expr: string, offset: number) => {
            const combined = out + transformed;
            const absOffset = out.length + offset;
            const lineStart = combined.lastIndexOf("\n", absOffset - 1) + 1;
            const beforeOnLine = combined.slice(lineStart, absOffset);
            const afterIdx = absOffset + _m.length;
            const lineEnd = combined.indexOf("\n", afterIdx);
            const afterOnLine = combined.slice(
              afterIdx,
              lineEnd === -1 ? combined.length : lineEnd
            );
            // Already standalone on its own line(s)
            if (!beforeOnLine.trim() && !afterOnLine.trim()) {
              return `$$\n${expr.trim()}\n$$`;
            }
            return formatDisplayMathWithIndent(expr, combined, absOffset);
          }
        );
        out += transformed;
      }
      return out;
    })
    .join("");
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function triggerDataUrlDownload(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function parseOneFileBlock(raw: string): {
  name: string;
  mimeType: string;
  body: string;
  ready: boolean;
} {
  const marker = "\n---FILE-CONTENT---\n";
  const idx = raw.indexOf(marker);
  if (idx !== -1) {
    const metaLine = raw.slice(0, idx).trim();
    const body = raw.slice(idx + marker.length);
    try {
      const meta = JSON.parse(metaLine) as { name?: string; mimeType?: string };
      return {
        name: (meta.name || "edited_file.txt").trim(),
        mimeType: (meta.mimeType || "text/plain").trim(),
        body,
        ready: true,
      };
    } catch {
      return {
        name: "edited_file.txt",
        mimeType: "text/plain",
        body,
        ready: true,
      };
    }
  }

  const altIdx = raw.indexOf("---FILE-CONTENT---");
  if (altIdx !== -1) {
    const metaLine = raw.slice(0, altIdx).trim();
    const body = raw.slice(altIdx + "---FILE-CONTENT---".length).replace(/^\r?\n/, "");
    try {
      const meta = JSON.parse(metaLine) as { name?: string; mimeType?: string };
      return {
        name: (meta.name || "edited_file.txt").trim(),
        mimeType: (meta.mimeType || "text/plain").trim(),
        body,
        ready: true,
      };
    } catch {
      return { name: "edited_file.txt", mimeType: "text/plain", body, ready: true };
    }
  }

  const lines = raw.split("\n");
  if (lines.length > 1 && lines[0].trim().startsWith("{")) {
    try {
      const meta = JSON.parse(lines[0].trim()) as { name?: string; mimeType?: string };
      return {
        name: (meta.name || "edited_file.txt").trim(),
        mimeType: (meta.mimeType || "text/plain").trim(),
        body: lines.slice(1).join("\n"),
        ready: true,
      };
    } catch {
      // still streaming metadata
    }
  }

  return {
    name: "Đang tạo tệp...",
    mimeType: "text/plain",
    body: raw,
    ready: false,
  };
}

const EditedFileCard: React.FC<{ raw: string }> = ({ raw }) => {
  const { isStreaming } = useContext(MarkdownActionContext);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [svgPreviewUrl, setSvgPreviewUrl] = useState<string | null>(null);
  const [svgDarkBg, setSvgDarkBg] = useState(false);

  const parsed = useMemo(() => parseOneFileBlock(raw), [raw]);
  const isSvg =
    parsed.name.toLowerCase().endsWith(".svg") ||
    parsed.mimeType.toLowerCase().includes("svg");

  useEffect(() => {
    if (!isSvg || !parsed.body.includes("<svg")) {
      setSvgPreviewUrl((prev) => (prev === null ? prev : null));
      return;
    }
    const blob = new Blob([parsed.body], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    setSvgPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [isSvg, parsed.body]);

  const lineCount = parsed.body ? parsed.body.split("\n").length : 0;
  const byteSize = useMemo(
    () => new Blob([parsed.body || ""]).size,
    [parsed.body]
  );

  const handleCopy = () => {
    navigator.clipboard.writeText(parsed.body).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const mime = parsed.mimeType || "text/plain";
    const blob = new Blob([parsed.body], { type: `${mime};charset=utf-8` });
    triggerBlobDownload(blob, parsed.name);
  };

  const handleDownloadSvgAsPng = async () => {
    try {
      const pngUrl = await svgTextToPngDataUrl(parsed.body);
      const pngName = parsed.name.replace(/\.svg$/i, "") + ".png";
      triggerDataUrlDownload(pngUrl, pngName);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="my-3.5 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F1F5F9] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-[#60A5FA]">
            <FileCode2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate font-mono text-xs font-semibold text-[#0F172A]">
              {parsed.name}
            </div>
            <div className="text-[11px] text-[#64748B]">
              {isStreaming && !parsed.ready
                ? "Đang ghi nội dung tệp..."
                : `${lineCount} dòng · ${formatFileSize(byteSize)}`}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] transition-colors hover:bg-[#F1F5F9]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                <span>Đã chép</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Sao chép</span>
              </>
            )}
          </button>

          {isSvg && parsed.body.includes("<svg") && (
            <button
              type="button"
              onClick={handleDownloadSvgAsPng}
              className="flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] transition-colors hover:bg-[#F1F5F9]"
            >
              <Download className="h-3.5 w-3.5 text-[#0F172A]" />
              <span>Tải PNG</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
          >
            <Download className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>Tải tệp về</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#0F172A]"
            aria-label={expanded ? "Thu gọn" : "Mở rộng"}
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {svgPreviewUrl && (
        <div
          className={`relative flex items-center justify-center border-b border-[#E2E8F0] p-4 transition-colors ${
            svgDarkBg ? "bg-[#0F172A]" : "bg-[#F8FAFC]"
          }`}
        >
          <button
            type="button"
            onClick={() => setSvgDarkBg((v) => !v)}
            className="absolute top-2.5 right-2.5 rounded-lg border border-[#CBD5E1] bg-white/90 px-2 py-1 text-[10px] font-medium text-[#0F172A] hover:bg-white"
          >
            {svgDarkBg ? "Nền sáng" : "Nền tối"}
          </button>
          <img
            src={svgPreviewUrl}
            alt={parsed.name}
            className={`max-h-72 max-w-full rounded-lg border object-contain p-2 ${
              svgDarkBg
                ? "border-white/15 bg-transparent"
                : "border-[#E2E8F0] bg-white"
            }`}
          />
        </div>
      )}

      {expanded && (
        <pre className="max-h-80 overflow-auto bg-[#0F172A] p-4 font-mono text-[13px] leading-relaxed text-[#F1F5F9]">
          <code>{parsed.body}</code>
        </pre>
      )}
    </div>
  );
};

const EditedImageCard: React.FC<{ raw: string }> = ({ raw }) => {
  const { sourceImages, onUseEditedImage, isStreaming } = useContext(
    MarkdownActionContext
  );
  const [overrideSource, setOverrideSource] = useState<PendingAttachment | null>(
    null
  );
  const [result, setResult] = useState<EditedImageResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [usedForNext, setUsedForNext] = useState(false);
  const [showLiveControls, setShowLiveControls] = useState(false);
  const [liveOverrides, setLiveOverrides] = useState<Partial<ImageEditSpec>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const trimmedRaw = raw.trim();
  const baseSpec = useMemo<ImageEditSpec | null>(() => {
    try {
      if (!trimmedRaw.startsWith("{") || !trimmedRaw.endsWith("}")) return null;
      return JSON.parse(trimmedRaw) as ImageEditSpec;
    } catch {
      return null;
    }
  }, [trimmedRaw]);

  const spec = useMemo<ImageEditSpec | null>(() => {
    if (!baseSpec) return null;
    return { ...baseSpec, ...liveOverrides };
  }, [baseSpec, liveOverrides]);

  const matchedSource = useMemo(() => {
    if (overrideSource) return overrideSource;
    return findSourceImage(sourceImages, baseSpec?.sourceName);
  }, [overrideSource, sourceImages, baseSpec?.sourceName]);

  const sourcePreviewUrl = matchedSource?.previewUrl || "";
  const sourceName = matchedSource?.name || "image";
  const specKey = spec ? JSON.stringify(spec) : "";

  useEffect(() => {
    if (!spec || !sourcePreviewUrl) {
      setResult((prev) => (prev === null ? prev : null));
      return;
    }
    let cancelled = false;
    setErrorMsg((prev) => (prev === null ? prev : null));
    applyImageEdit(sourcePreviewUrl, spec, sourceName)
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : "Không thể xử lý ảnh."
          );
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specKey, sourcePreviewUrl, sourceName]);

  const handlePickFallbackImage = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const { items, error } = await readFilesAsAttachments(files, 0);
    if (error) {
      setErrorMsg(error);
      return;
    }
    if (items[0] && items[0].kind === "image") {
      setOverrideSource(items[0]);
    }
  };

  const handleUseNext = () => {
    if (!result || !onUseEditedImage) return;
    onUseEditedImage({
      id: `edited_${Date.now().toString(36)}`,
      name: result.fileName,
      kind: "image",
      mimeType: result.mimeType,
      sizeBytes: result.sizeBytes,
      data: result.base64,
      previewUrl: result.dataUrl,
    });
    setUsedForNext(true);
    setTimeout(() => setUsedForNext(false), 2000);
  };

  if (!spec) {
    return (
      <div className="my-3.5 flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F1F5F9] px-4 py-3 text-xs text-[#334155]">
        <Sliders className="h-4 w-4 animate-pulse text-[#0F172A]" />
        <span>
          {isStreaming
            ? "One GPT đang chuẩn bị thông số chỉnh sửa ảnh..."
            : "Đang xử lý thông số chỉnh sửa ảnh..."}
        </span>
      </div>
    );
  }

  return (
    <div className="my-3.5 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F1F5F9] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-[#60A5FA]">
            <ImageIcon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate font-mono text-xs font-semibold text-[#0F172A]">
              {result?.fileName || spec.outputName || "edited_image.png"}
            </div>
            <div className="text-[11px] text-[#64748B]">
              {result
                ? `${result.width} × ${result.height} px · ${formatFileSize(result.sizeBytes)}`
                : spec.summary || "Ảnh đã chỉnh sửa"}
            </div>
          </div>
        </div>

        {result && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowLiveControls((v) => !v)}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                showLiveControls
                  ? "border-[#0F172A] bg-[#EFF6FF] text-[#0F172A]"
                  : "border-[#CBD5E1] bg-white text-[#1E293B] hover:bg-[#F1F5F9]"
              }`}
            >
              <Sliders className="h-3.5 w-3.5 text-[#0F172A]" />
              <span>Tự chỉnh thêm</span>
            </button>
            {onUseEditedImage && (
              <button
                type="button"
                onClick={handleUseNext}
                className="flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] transition-colors hover:bg-[#F1F5F9]"
              >
                {usedForNext ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                    <span>Đã đưa vào ô chat</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-[#0F172A]" />
                    <span>Chỉnh tiếp ảnh này</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => triggerDataUrlDownload(result.dataUrl, result.fileName)}
              className="flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
            >
              <Download className="h-3.5 w-3.5 text-[#60A5FA]" />
              <span>Tải ảnh về</span>
            </button>
          </div>
        )}
      </div>

      <div className="bg-[#F8FAFC] p-4">
        {spec.summary && (
          <div className="mb-3 text-xs text-[#475569]">
            <span className="font-semibold text-[#0F172A]">Đã áp dụng:</span>{" "}
            {spec.summary}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-[#E5C9B4] bg-[#FDF6F0] px-3 py-2 text-xs text-[#7C2D12]">
            {errorMsg}
          </div>
        )}

        {result ? (
          <div className="space-y-3">
            <div className="flex justify-center">
              <img
                src={result.dataUrl}
                alt={result.fileName}
                className="max-h-96 max-w-full rounded-xl border border-[#E2E8F0] bg-white object-contain shadow-xs"
              />
            </div>

            {showLiveControls && (
              <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-xs">
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="space-y-1">
                    <span className="flex justify-between font-medium text-[#334155]">
                      <span>Độ sáng</span>
                      <span className="tabular-nums">{spec.brightness ?? 100}%</span>
                    </span>
                    <input
                      type="range"
                      min={40}
                      max={180}
                      value={spec.brightness ?? 100}
                      onChange={(e) =>
                        setLiveOverrides((p) => ({
                          ...p,
                          brightness: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#0F172A]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="flex justify-between font-medium text-[#334155]">
                      <span>Tương phản</span>
                      <span className="tabular-nums">{spec.contrast ?? 100}%</span>
                    </span>
                    <input
                      type="range"
                      min={40}
                      max={180}
                      value={spec.contrast ?? 100}
                      onChange={(e) =>
                        setLiveOverrides((p) => ({
                          ...p,
                          contrast: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#0F172A]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="flex justify-between font-medium text-[#334155]">
                      <span>Độ rực màu</span>
                      <span className="tabular-nums">{spec.saturate ?? 100}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={200}
                      value={spec.saturate ?? 100}
                      onChange={(e) =>
                        setLiveOverrides((p) => ({
                          ...p,
                          saturate: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#0F172A]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setLiveOverrides((p) => ({
                        ...p,
                        rotate: ((spec.rotate ?? 0) + 90) % 360,
                      }))
                    }
                    className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    Xoay 90°
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLiveOverrides((p) => ({ ...p, flipH: !(spec.flipH ?? false) }))
                    }
                    className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    Lật ngang
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLiveOverrides((p) => ({
                        ...p,
                        grayscale: (spec.grayscale ?? 0) > 0 ? 0 : 100,
                      }))
                    }
                    className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    Đen trắng
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLiveOverrides((p) => ({
                        ...p,
                        sepia: (spec.sepia ?? 0) > 0 ? 0 : 70,
                      }))
                    }
                    className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    Vintage
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLiveOverrides((p) => ({
                        ...p,
                        crop: { x: 0.12, y: 0.12, width: 0.76, height: 0.76 },
                      }))
                    }
                    className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    Crop giữa
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveOverrides({})}
                    className="ml-auto rounded-lg border border-[#E5C9B4] bg-[#FDF6F0] px-2.5 py-1 font-medium text-[#9A3412] hover:bg-[#FAE9DC]"
                  >
                    Hoàn tác
                  </button>
                </div>

                <input
                  type="text"
                  value={spec.overlayText?.text || ""}
                  onChange={(e) => {
                    const txt = e.target.value;
                    setLiveOverrides((p) => ({
                      ...p,
                      overlayText: txt
                        ? {
                            text: txt,
                            position: spec.overlayText?.position || "bottom",
                            color: "#FFFFFF",
                            backgroundColor: "rgba(0,0,0,0.48)",
                            fontSize: spec.overlayText?.fontSize || 34,
                          }
                        : undefined,
                    }));
                  }}
                  placeholder="Gõ chữ / watermark muốn chèn lên ảnh..."
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#0F172A] placeholder-[#64748B] focus:border-[#0F172A] focus:bg-white focus:outline-none"
                />
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-white/80 px-4 py-6 text-center">
            <p className="text-xs text-[#64748B]">
              {matchedSource
                ? "Đang kết xuất ảnh đã chỉnh sửa..."
                : "Ảnh gốc từ phiên cũ không còn lưu trong bộ nhớ trình duyệt. Chọn lại ảnh để áp dụng ngay chỉnh sửa này:"}
            </p>
            {!matchedSource && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handlePickFallbackImage(e.target.files);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3 flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B]"
                >
                  <Upload className="h-3.5 w-3.5 text-[#60A5FA]" />
                  <span>Chọn ảnh để áp dụng</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const RUNNABLE_LANGS = new Set(["html", "htm", "svg", "js", "javascript"]);

function buildPreviewSrcDoc(lang: string, code: string): string {
  const lower = lang.toLowerCase();
  if (lower === "html" || lower === "htm") return code;
  if (lower === "svg") {
    return `<!DOCTYPE html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8fafc;">${code}</body></html>`;
  }
  const escaped = code.replace(/<\/script>/gi, "<\\/script>");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;padding:12px;font-family:ui-monospace,monospace;font-size:13px;background:#0b1120;color:#e2e8f0;white-space:pre-wrap;}</style></head><body><div id="out"></div><script>const out=document.getElementById("out");const write=(...a)=>{out.textContent+=a.map(x=>{try{return typeof x==="object"?JSON.stringify(x,null,2):String(x)}catch{return String(x)}}).join(" ")+"\\n"};console.log=write;console.info=write;console.warn=write;console.error=(...a)=>write("ERROR:",...a);try{${escaped}}catch(e){write("ERROR:",e&&e.message?e.message:e)}<\/script></body></html>`;
}

const CodeBlock: React.FC<{
  className?: string;
  children?: React.ReactNode;
}> = ({ className, children }) => {
  const { isStreaming, enableCodeGuard, renderCodeFooter } = useContext(MarkdownActionContext);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [running, setRunning] = useState(false);
  const match = /language-([\w-]+)/.exec(className || "");
  const lang = match ? match[1] : "";
  const codeText = String(children ?? "").replace(/\n$/, "");
  const [draft, setDraft] = useState(codeText);
  const blockKey = useMemo(() => hashCodeBlockKey(lang, codeText), [lang, codeText]);

  useEffect(() => {
    if (!editing) setDraft(codeText);
  }, [codeText, editing]);

  if (lang === "one-file" || lang === "minion-file") {
    return <EditedFileCard raw={codeText} />;
  }

  if (lang === "one-image-edit" || lang === "minion-image-edit") {
    return <EditedImageCard raw={codeText} />;
  }

  if (lang === "one-pptx" || lang === "minion-pptx") {
    return <PptxDeckCard raw={codeText} isStreaming={isStreaming} />;
  }

  if (lang === "one-xlsx" || lang === "minion-xlsx") {
    return <XlsxWorkbookCard raw={codeText} isStreaming={isStreaming} />;
  }

  if (lang === "one-app" || lang === "minion-app") {
    return <MiniWebAppCard raw={codeText} isStreaming={isStreaming} />;
  }

  const activeCode = editing ? draft : codeText;
  const canRun = RUNNABLE_LANGS.has(lang.toLowerCase());
  const lineCount = activeCode.split("\n").length;

  const handleCopy = () => {
    navigator.clipboard.writeText(activeCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (!match && !codeText.includes("\n")) {
    return (
      <code className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[0.875em] text-[#1E293B]">
        {children}
      </code>
    );
  }

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#0F172A] text-[#F1F5F9]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2 text-xs text-[#A5AEBD]">
        <span className="font-mono">
          {lang || "code"}
          <span className="ml-2 text-[10px] text-[#64748B] tabular-nums">
            {lineCount} dòng{editing && draft !== codeText ? " · đã sửa" : ""}
          </span>
        </span>
        <div className="flex items-center gap-1">
          {!isStreaming && (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors ${
                editing
                  ? "bg-white/15 text-white"
                  : "text-[#D5DBE4] hover:bg-white/10 hover:text-white"
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{editing ? "Xong" : "Sửa"}</span>
            </button>
          )}
          {editing && draft !== codeText && (
            <button
              type="button"
              onClick={() => setDraft(codeText)}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[#D5DBE4] transition-colors hover:bg-white/10 hover:text-white"
              title="Hoàn tác về bản gốc"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Gốc</span>
            </button>
          )}
          {canRun && !isStreaming && (
            <button
              type="button"
              onClick={() => setRunning((v) => !v)}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors ${
                running
                  ? "bg-[#2563EB] text-white"
                  : "text-[#60A5FA] hover:bg-white/10"
              }`}
            >
              <Play className="h-3 w-3" />
              <span>{running ? "Ẩn" : "Chạy"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-[#D5DBE4] transition-colors hover:bg-white/10 hover:text-white"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#3B82F6]" />
                <span>Đã chép</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Sao chép</span>
              </>
            )}
          </button>
        </div>
      </div>

      {editing ? (
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Tab") {
              e.preventDefault();
              const el = e.currentTarget;
              const start = el.selectionStart;
              const end = el.selectionEnd;
              const next = draft.slice(0, start) + "  " + draft.slice(end);
              setDraft(next);
              requestAnimationFrame(() => {
                el.selectionStart = el.selectionEnd = start + 2;
              });
            }
          }}
          spellCheck={false}
          rows={Math.min(22, Math.max(5, lineCount + 1))}
          className="block w-full resize-y bg-[#0B1120] p-4 font-mono text-[13px] leading-relaxed text-[#F1F5F9] focus:outline-none"
        />
      ) : (
        <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed">
          <code>{activeCode}</code>
        </pre>
      )}

      {running && canRun && (
        <div className="border-t border-white/10 bg-[#0B1120]">
          <div className="flex items-center justify-between px-3 py-1.5 text-[10px] font-medium uppercase tracking-wide text-[#94A3B8]">
            <span>Kết quả chạy trực tiếp (Sandbox)</span>
            <span className="text-[#60A5FA]">{lang}</span>
          </div>
          <iframe
            title="One GPT Live Code Sandbox"
            sandbox="allow-scripts"
            srcDoc={buildPreviewSrcDoc(lang, activeCode)}
            className="h-44 w-full border-0 bg-white"
          />
        </div>
      )}

      {!isStreaming &&
        (renderCodeFooter ? (
          renderCodeFooter({
            code: activeCode,
            originalCode: codeText,
            language: lang || "text",
            blockKey,
          })
        ) : enableCodeGuard ? (
          <ChatCodeGuard
            blockKey={blockKey}
            sourceCode={activeCode}
            language={lang || "text"}
          />
        ) : null)}
    </div>
  );
};

const MARKDOWN_COMPONENTS: Components = {
  pre: ({ children }) => <>{children}</>,
  h1: ({ children }) => (
    <h1 className="mt-5 mb-2.5 font-display text-2xl font-semibold tracking-tight text-[#0F172A] first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-5 mb-2 font-display text-xl font-semibold tracking-tight text-[#0F172A] first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-4 mb-1.5 font-display text-lg font-semibold text-[#0F172A] first:mt-0">
      {children}
    </h3>
  ),
  p: ({ children }) => <p className="mb-3.5 last:mb-0">{children}</p>,
  ul: ({ children }) => (
    <ul className="mb-3.5 list-disc space-y-1.5 pl-6 marker:text-[#0F172A]">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-3.5 list-decimal space-y-1.5 pl-6 marker:font-medium marker:text-[#0F172A]">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-[1.65]">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-3.5 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] px-4 py-3 text-[#334155]">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="my-4 overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
      <table className="w-full border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-[#E2E8F0] bg-[#F1F5F9] text-xs font-semibold text-[#334155]">
      {children}
    </thead>
  ),
  th: ({ children }) => <th className="px-4 py-2.5">{children}</th>,
  td: ({ children }) => (
    <td className="border-t border-[#F1F5F9] px-4 py-2.5 align-top">
      {children}
    </td>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-[#1D4ED8] underline decoration-[#3B82F6] decoration-2 underline-offset-2 hover:text-[#1E40AF]"
    >
      {children}
    </a>
  ),
  hr: () => <hr className="my-5 border-[#E2E8F0]" />,
  code: ({ className, children }) => (
    <CodeBlock className={className}>{children}</CodeBlock>
  ),
};

export const MarkdownContent: React.FC<MarkdownContentProps> = React.memo(
  ({
    content,
    sourceImages,
    onUseEditedImage,
    isStreaming,
    enableCodeGuard,
    renderCodeFooter,
  }) => {
    const ctxValue = useMemo(
      () => ({
        sourceImages,
        onUseEditedImage,
        isStreaming,
        enableCodeGuard,
        renderCodeFooter,
      }),
      [
        sourceImages,
        onUseEditedImage,
        isStreaming,
        enableCodeGuard,
        renderCodeFooter,
      ]
    );
    const normalizedContent = useMemo(
      () => normalizeMathDelimiters(content),
      [content]
    );

    return (
      <MarkdownActionContext.Provider value={ctxValue}>
        <div className="prose-one text-[15.5px] leading-[1.7] text-[#0F172A]">
          <ReactMarkdown
            remarkPlugins={REMARK_PLUGINS}
            rehypePlugins={REHYPE_PLUGINS}
            components={MARKDOWN_COMPONENTS}
          >
            {normalizedContent}
          </ReactMarkdown>
        </div>
      </MarkdownActionContext.Provider>
    );
  }
);
