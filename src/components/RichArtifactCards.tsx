import React, { useMemo, useState } from "react";
import {
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Maximize2,
  Minimize2,
  Presentation,
  RefreshCw,
  RotateCcw,
  Table2,
  X,
} from "lucide-react";
import {
  exportPptxFromSpec,
  exportSheetAsCsv,
  exportXlsxFromSpec,
  type PptxChartSpec,
  type PptxDeckSpec,
  type XlsxChartSpec,
  type XlsxWorkbookSpec,
} from "../lib/officeExport";
import { formatFileSize } from "../lib/attachments";

const CHART_COLORS = [
  "#0F172A",
  "#2563EB",
  "#0EA5E9",
  "#10B981",
  "#6366F1",
  "#64748B",
];

function safeParseJson<T>(raw: string): T | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return null;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

function renderChartSvgString(
  chart: PptxChartSpec | XlsxChartSpec,
  width = 640,
  height = 320
): string {
  const labels = chart.labels || [];
  const series = (chart.series || []).filter((s) => Array.isArray(s.values));
  if (labels.length === 0 || series.length === 0) return "";

  const padL = 56;
  const padR = 24;
  const padT = chart.title ? 46 : 24;
  const padB = 56;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const escXml = (s: string) =>
    String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  if (chart.type === "pie" || chart.type === "doughnut") {
    const vals = series[0].values.map((v) => Math.max(0, Number(v) || 0));
    const total = vals.reduce((a, b) => a + b, 0) || 1;
    const cx = width * 0.34;
    const cy = padT + plotH * 0.52;
    const r = Math.min(plotW * 0.28, plotH * 0.44);
    let angle = -Math.PI / 2;
    const slices: string[] = [];
    const legends: string[] = [];

    vals.forEach((v, i) => {
      const sliceAngle = (v / total) * Math.PI * 2;
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      const x2 = cx + r * Math.cos(angle + sliceAngle);
      const y2 = cy + r * Math.sin(angle + sliceAngle);
      const largeArc = sliceAngle > Math.PI ? 1 : 0;
      const color = CHART_COLORS[i % CHART_COLORS.length];
      if (sliceAngle >= Math.PI * 1.999) {
        slices.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`);
      } else {
        slices.push(
          `<path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${color}" stroke="#fff" stroke-width="2"/>`
        );
      }
      const pct = ((v / total) * 100).toFixed(1);
      const ly = padT + 22 + i * 24;
      if (ly < height - 12) {
        legends.push(
          `<rect x="${width * 0.6}" y="${ly - 11}" width="12" height="12" rx="3" fill="${color}"/>` +
            `<text x="${width * 0.6 + 18}" y="${ly}" font-family="Arial,sans-serif" font-size="12" fill="#0F172A">${escXml(labels[i] || "")} (${pct}%)</text>`
        );
      }
      angle += sliceAngle;
    });

    if (chart.type === "doughnut") {
      slices.push(`<circle cx="${cx}" cy="${cy}" r="${(r * 0.54).toFixed(1)}" fill="#FFFFFF"/>`);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
      <rect width="${width}" height="${height}" rx="12" fill="#FFFFFF"/>
      ${chart.title ? `<text x="${width / 2}" y="26" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" font-weight="700" fill="#0F172A">${escXml(chart.title)}</text>` : ""}
      ${slices.join("")}
      ${legends.join("")}
    </svg>`;
  }

  const allVals = series.flatMap((s) => s.values.map((v) => Number(v) || 0));
  const maxVal = Math.max(1, ...allVals);
  const gridLines: string[] = [];
  for (let g = 0; g <= 4; g++) {
    const val = (maxVal * g) / 4;
    const y = padT + plotH - (plotH * g) / 4;
    gridLines.push(
      `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="#E2E8F0" stroke-width="1"/>` +
        `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="Arial,sans-serif" font-size="10.5" fill="#64748B">${val >= 1000 ? `${(val / 1000).toFixed(1)}k` : Math.round(val)}</text>`
    );
  }

  let bodySvg = "";
  const stepW = plotW / labels.length;

  if (chart.type === "line") {
    series.forEach((s, si) => {
      const color = CHART_COLORS[si % CHART_COLORS.length];
      const pts = labels.map((_, li) => {
        const v = Number(s.values[li]) || 0;
        const x = padL + stepW * (li + 0.5);
        const y = padT + plotH - (v / maxVal) * plotH;
        return { x, y, v };
      });
      const d = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
      bodySvg += `<path d="${d}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
      pts.forEach((p) => {
        bodySvg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="#fff" stroke="${color}" stroke-width="2.5"/>`;
      });
    });
  } else {
    const groupW = stepW * 0.72;
    const barW = Math.max(8, groupW / Math.max(1, series.length) - 4);
    series.forEach((s, si) => {
      const color = CHART_COLORS[si % CHART_COLORS.length];
      labels.forEach((_, li) => {
        const v = Math.max(0, Number(s.values[li]) || 0);
        const h = (v / maxVal) * plotH;
        const x =
          padL +
          stepW * li +
          (stepW - groupW) / 2 +
          si * (groupW / Math.max(1, series.length)) +
          2;
        const y = padT + plotH - h;
        bodySvg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="4" fill="${color}"/>`;
      });
    });
  }

  const xLabels = labels
    .map((lb, li) => {
      const x = padL + stepW * (li + 0.5);
      const short = String(lb).length > 14 ? String(lb).slice(0, 12) + "…" : String(lb);
      return `<text x="${x.toFixed(1)}" y="${padT + plotH + 18}" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#334155">${escXml(short)}</text>`;
    })
    .join("");

  const legend = series
    .map((s, si) => {
      const lx = padL + si * 130;
      const color = CHART_COLORS[si % CHART_COLORS.length];
      return (
        `<rect x="${lx}" y="${height - 20}" width="11" height="11" rx="2.5" fill="${color}"/>` +
        `<text x="${lx + 16}" y="${height - 10}" font-family="Arial,sans-serif" font-size="11" fill="#334155">${escXml(s.name)}</text>`
      );
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
    <rect width="${width}" height="${height}" rx="12" fill="#FFFFFF"/>
    ${chart.title ? `<text x="${width / 2}" y="26" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" font-weight="700" fill="#0F172A">${escXml(chart.title)}</text>` : ""}
    ${gridLines.join("")}
    ${bodySvg}
    ${xLabels}
    ${legend}
  </svg>`;
}

async function svgStringToPngDataUrl(svgStr: string, width = 640, height = 320): Promise<string> {
  if (!svgStr) return "";
  const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("SVG render failed"));
      el.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width * 2;
    canvas.height = height * 2;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.scale(2, 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

const InlineSvgChart: React.FC<{ chart: PptxChartSpec | XlsxChartSpec }> = ({ chart }) => {
  const svgUrl = useMemo(() => {
    const svg = renderChartSvgString(chart);
    if (!svg) return "";
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [chart]);

  if (!svgUrl) return null;
  return (
    <img
      src={svgUrl}
      alt={chart.title || "Biểu đồ dữ liệu"}
      className="h-auto w-full rounded-xl border border-[#E2E8F0] bg-white object-contain"
    />
  );
};

/* ---------------- PPTX DECK CARD ---------------- */
export const PptxDeckCard: React.FC<{ raw: string; isStreaming?: boolean }> = ({
  raw,
  isStreaming,
}) => {
  const spec = useMemo(() => safeParseJson<PptxDeckSpec>(raw), [raw]);
  const [slideIdx, setSlideIdx] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!spec || !Array.isArray(spec.slides) || spec.slides.length === 0) {
    return (
      <div className="my-3.5 flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F1F5F9] px-4 py-3 text-xs text-[#334155]">
        <Presentation className="h-4 w-4 animate-pulse text-[#0F172A]" />
        <span>
          {isStreaming
            ? "One GPT đang thiết kế bộ slide PowerPoint (.pptx)..."
            : "Đang hoàn thiện dữ liệu slide thuyết trình..."}
        </span>
      </div>
    );
  }

  const total = spec.slides.length;
  const safeIdx = Math.min(slideIdx, total - 1);
  const slide = spec.slides[safeIdx];
  const primary = spec.theme?.primary?.startsWith("#") ? spec.theme.primary : "#0F172A";
  const accent = spec.theme?.accent?.startsWith("#") ? spec.theme.accent : "#2563EB";
  const isCover =
    slide.layout === "title" ||
    slide.layout === "closing" ||
    (!slide.layout && safeIdx === 0);

  const handleDownload = async () => {
    setDownloading(true);
    setErrorMsg(null);
    try {
      await exportPptxFromSpec(spec);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể xuất file .pptx");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="my-3.5 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F1F5F9] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-[#60A5FA]">
            <Presentation className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-[#0F172A]">
              {spec.title || "Bản thuyết trình PowerPoint"}
            </div>
            <div className="text-[11px] text-[#64748B] tabular-nums">
              {total} slide 16:9 · Có biểu đồ &amp; ghi chú diễn giả
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          className="flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:opacity-60"
        >
          <Download className="h-3.5 w-3.5 text-[#60A5FA]" />
          <span>{downloading ? "Đang tạo..." : "Tải .pptx"}</span>
        </button>
      </div>

      {/* Live 16:9 Preview */}
      <div className="bg-[#F8FAFC] p-4">
        <div
          className="relative mx-auto flex aspect-[16/9] max-w-2xl flex-col justify-between overflow-hidden rounded-xl border border-[#E2E8F0] p-6 shadow-sm"
          style={isCover ? { backgroundColor: primary, color: "#FFFFFF" } : { backgroundColor: "#F8FAFC", color: "#0F172A" }}
        >
          {isCover ? (
            <>
              <div className="absolute right-0 top-0 h-full w-24 opacity-25" style={{ backgroundColor: "#0F172A" }} />
              <div className="absolute -right-8 -bottom-10 h-36 w-36 rounded-full opacity-80" style={{ backgroundColor: accent }} />
              <div className="relative z-10 my-auto max-w-[82%]">
                {slide.badge && (
                  <div className="mb-2 text-[11px] font-bold tracking-widest uppercase" style={{ color: accent }}>
                    {slide.badge}
                  </div>
                )}
                <div className="mb-3 h-1.5 w-14 rounded-full" style={{ backgroundColor: accent }} />
                <h4 className="font-display text-xl font-bold leading-tight sm:text-2xl">
                  {slide.title}
                </h4>
                {slide.subtitle && (
                  <p className="mt-2.5 text-xs text-white/85 sm:text-sm">{slide.subtitle}</p>
                )}
                {slide.bullets && slide.bullets.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-white/90">
                    {slide.bullets.slice(0, 4).map((b, i) => (
                      <li key={i}>• {b}</li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="absolute inset-x-0 top-0 h-1.5" style={{ backgroundColor: primary }}>
                <div className="h-full w-1/4" style={{ backgroundColor: accent }} />
              </div>
              <div className="mt-1">
                <h4 className="text-base font-bold sm:text-lg" style={{ color: primary }}>
                  {slide.title}
                </h4>
                {slide.subtitle && (
                  <p className="text-[11px] text-[#64748B]">{slide.subtitle}</p>
                )}
              </div>

              <div className="my-2 flex-1 overflow-y-auto">
                {slide.chart ? (
                  <div className="grid gap-3 sm:grid-cols-12">
                    <div className={slide.bullets?.length ? "sm:col-span-7" : "sm:col-span-12"}>
                      <InlineSvgChart chart={slide.chart} />
                    </div>
                    {slide.bullets?.length ? (
                      <ul className="space-y-1.5 rounded-lg border border-[#E2E8F0] bg-white p-3 text-[11.5px] sm:col-span-5">
                        {slide.bullets.slice(0, 5).map((b, i) => (
                          <li key={i} className="leading-snug">• {b}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : slide.table && slide.table.headers?.length ? (
                  <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
                    <table className="w-full text-left text-[11px]">
                      <thead style={{ backgroundColor: primary, color: "#fff" }}>
                        <tr>
                          {slide.table.headers.map((h, i) => (
                            <th key={i} className="px-2.5 py-1.5 font-semibold">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {slide.table.rows.slice(0, 6).map((row, ri) => (
                          <tr key={ri} className={ri % 2 ? "bg-[#F1F5F9]" : "bg-white"}>
                            {row.map((cell, ci) => (
                              <td key={ci} className="border-t border-[#E2E8F0] px-2.5 py-1.5">{String(cell ?? "")}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : slide.leftBullets?.length || slide.rightBullets?.length ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                      <div className="mb-1.5 text-xs font-bold" style={{ color: primary }}>{slide.leftTitle}</div>
                      <ul className="space-y-1 text-[11.5px]">
                        {slide.leftBullets?.map((b, i) => <li key={i}>• {b}</li>)}
                      </ul>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                      <div className="mb-1.5 text-xs font-bold" style={{ color: primary }}>{slide.rightTitle}</div>
                      <ul className="space-y-1 text-[11.5px]">
                        {slide.rightBullets?.map((b, i) => <li key={i}>• {b}</li>)}
                      </ul>
                    </div>
                  </div>
                ) : (
                  <ul className="space-y-2 rounded-lg border border-[#E2E8F0] bg-white p-4 text-xs sm:text-[13px]">
                    {slide.bullets?.map((b, i) => (
                      <li key={i} className="leading-relaxed">• {b}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="text-right text-[10px] text-[#64748B]">
                Slide {safeIdx + 1} / {total}
              </div>
            </>
          )}
        </div>

        {/* Navigation + Notes */}
        <div className="mx-auto mt-3 flex max-w-2xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
              disabled={safeIdx === 0}
              className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-40"
              aria-label="Slide trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs font-semibold text-[#0F172A] tabular-nums">
              {safeIdx + 1} / {total}
            </span>
            <button
              type="button"
              onClick={() => setSlideIdx((i) => Math.min(total - 1, i + 1))}
              disabled={safeIdx >= total - 1}
              className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-40"
              aria-label="Slide tiếp theo"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {slide.notes && (
            <div className="max-w-md truncate text-[11px] text-[#64748B]" title={slide.notes}>
              <strong>Ghi chú:</strong> {slide.notes}
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="mt-2 rounded-lg border border-[#E5C9B4] bg-[#FDF6F0] px-3 py-1.5 text-xs text-[#7C2D12]">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- SAFE FORMULA EVALUATOR FOR LIVE MINI SPREADSHEET ---------------- */
function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.toUpperCase().charCodeAt(i) - 64);
  }
  return idx - 1;
}

function getHeaderRowOffset(sheet: XlsxWorkbookSpec["sheets"][number]): number {
  if (sheet.title && sheet.subtitle) return 5;
  if (sheet.title || sheet.subtitle) return 4;
  return 2;
}

function evaluateSimpleFormula(
  raw: string,
  rows: Array<Array<string | number | boolean | null | undefined>>,
  dataStartRow: number,
  depth = 0
): string | number {
  if (depth > 4) return raw;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("=")) return raw;
  const expr = trimmed.slice(1).trim();

  const lookupCell = (ref: string): number => {
    const m = /^([A-Z]+)(\d+)$/i.exec(ref);
    if (!m) return 0;
    const c = colLettersToIndex(m[1]);
    const r = Number(m[2]) - dataStartRow;
    if (r < 0 || r >= rows.length || c < 0) return 0;
    const cellVal = rows[r]?.[c];
    if (typeof cellVal === "number") return cellVal;
    if (typeof cellVal === "string" && cellVal.trim().startsWith("=")) {
      const sub = evaluateSimpleFormula(cellVal, rows, dataStartRow, depth + 1);
      return typeof sub === "number" ? sub : Number(sub) || 0;
    }
    const n = Number(String(cellVal ?? "").replace(/,/g, ""));
    return Number.isFinite(n) ? n : 0;
  };

  const fnMatch = /^(SUM|AVERAGE|AVG|MIN|MAX)\(([A-Z]+)(\d+):([A-Z]+)(\d+)\)$/i.exec(expr);
  if (fnMatch) {
    const fn = fnMatch[1].toUpperCase();
    const c1 = colLettersToIndex(fnMatch[2]);
    const r1 = Number(fnMatch[3]) - dataStartRow;
    const c2 = colLettersToIndex(fnMatch[4]);
    const r2 = Number(fnMatch[5]) - dataStartRow;
    const vals: number[] = [];
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
        if (r >= 0 && r < rows.length && c >= 0) {
          const v = rows[r]?.[c];
          if (typeof v === "number") vals.push(v);
          else if (typeof v === "string" && v.trim().startsWith("=")) {
            const sub = evaluateSimpleFormula(v, rows, dataStartRow, depth + 1);
            if (typeof sub === "number") vals.push(sub);
          } else {
            const n = Number(String(v ?? "").replace(/,/g, ""));
            if (Number.isFinite(n)) vals.push(n);
          }
        }
      }
    }
    if (vals.length === 0) return 0;
    if (fn === "SUM") return vals.reduce((a, b) => a + b, 0);
    if (fn === "AVERAGE" || fn === "AVG") return vals.reduce((a, b) => a + b, 0) / vals.length;
    if (fn === "MIN") return Math.min(...vals);
    if (fn === "MAX") return Math.max(...vals);
  }

  // Safe arithmetic expression using only cell refs, digits, ., +, -, *, /, (, )
  const replaced = expr.replace(/\b([A-Z]+)(\d+)\b/gi, (m) => String(lookupCell(m)));
  if (!/^[\d\s+\-*/().]+$/.test(replaced)) return raw;
  try {
    const result = Function(`"use strict"; return (${replaced});`)();
    if (typeof result === "number" && Number.isFinite(result)) {
      return Math.round(result * 100) / 100;
    }
  } catch {
    // keep raw formula
  }
  return raw;
}

/* ---------------- XLSX WORKBOOK CARD ---------------- */
export const XlsxWorkbookCard: React.FC<{ raw: string; isStreaming?: boolean }> = ({
  raw,
  isStreaming,
}) => {
  const spec = useMemo(() => safeParseJson<XlsxWorkbookSpec>(raw), [raw]);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [editingCell, setEditingCell] = useState<string | null>(null);

  if (!spec || !Array.isArray(spec.sheets) || spec.sheets.length === 0) {
    return (
      <div className="my-3.5 flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F1F5F9] px-4 py-3 text-xs text-[#334155]">
        <FileSpreadsheet className="h-4 w-4 animate-pulse text-[#0EA5E9]" />
        <span>
          {isStreaming
            ? "One GPT đang dựng bảng tính Excel (.xlsx) & biểu đồ..."
            : "Đang hoàn thiện dữ liệu bảng tính Excel..."}
        </span>
      </div>
    );
  }

  const safeIdx = Math.min(sheetIdx, spec.sheets.length - 1);
  const baseSheet = spec.sheets[safeIdx];
  const hasEdits = Object.keys(edits).length > 0;

  const mergedRows = baseSheet.rows.map((row, ri) =>
    row.map((val, ci) => {
      const k = `${safeIdx}:${ri}:${ci}`;
      if (!(k in edits)) return val;
      const str = edits[k].trim();
      if (str.startsWith("=")) return str;
      const num = Number(str.replace(/,/g, ""));
      return str !== "" && Number.isFinite(num) ? num : edits[k];
    })
  );
  const dataStartRow = getHeaderRowOffset(baseSheet);
  const effectiveSheet = { ...baseSheet, rows: mergedRows };

  const buildEditedSpec = (): XlsxWorkbookSpec => ({
    ...spec,
    sheets: spec.sheets.map((sh, si) => ({
      ...sh,
      rows: sh.rows.map((row, ri) =>
        row.map((val, ci) => {
          const k = `${si}:${ri}:${ci}`;
          if (!(k in edits)) return val;
          const str = edits[k].trim();
          if (str.startsWith("=")) return str;
          const num = Number(str.replace(/,/g, ""));
          return str !== "" && Number.isFinite(num) ? num : edits[k];
        })
      ),
    })),
  });

  const handleDownloadXlsx = async () => {
    setDownloading(true);
    setErrorMsg(null);
    try {
      const finalSpec = buildEditedSpec();
      const chartImages: Record<number, string> = {};
      for (let i = 0; i < finalSpec.sheets.length; i++) {
        const ch = finalSpec.sheets[i].chart;
        if (ch && ch.labels?.length && ch.series?.length) {
          const svg = renderChartSvgString(ch, 640, 320);
          const png = await svgStringToPngDataUrl(svg, 640, 320);
          if (png) chartImages[i] = png;
        }
      }
      await exportXlsxFromSpec(finalSpec, chartImages);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể xuất file .xlsx");
    } finally {
      setDownloading(false);
    }
  };

  const renderComputed = (v: unknown): string => {
    if (typeof v === "string" && v.trim().startsWith("=")) {
      const res = evaluateSimpleFormula(v, mergedRows, dataStartRow);
      return typeof res === "number" ? res.toLocaleString("vi-VN") : String(res);
    }
    return typeof v === "number" ? v.toLocaleString("vi-VN") : String(v ?? "");
  };

  return (
    <div className="my-3.5 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F1F5F9] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0EA5E9] text-white">
            <FileSpreadsheet className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-[#0F172A]">
              {spec.title || spec.fileName || "Bảng tính Excel"}
            </div>
            <div className="text-[11px] text-[#64748B] tabular-nums">
              {spec.sheets.length} sheet · {effectiveSheet.rows.length} dòng · Chạm vào ô để sửa trực tiếp
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {hasEdits && (
            <button
              type="button"
              onClick={() => {
                setEdits({});
                setEditingCell(null);
              }}
              className="flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F1F5F9]"
              title="Đặt lại số liệu gốc"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Gốc</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => exportSheetAsCsv(effectiveSheet)}
            className="flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F1F5F9]"
          >
            <Table2 className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadXlsx}
            disabled={downloading}
            className="flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>{downloading ? "Đang xuất..." : "Tải .xlsx"}</span>
          </button>
        </div>
      </div>

      {spec.sheets.length > 1 && (
        <div className="flex gap-1 overflow-x-auto border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 pt-2">
          {spec.sheets.map((sh, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setSheetIdx(i);
                setEditingCell(null);
              }}
              className={`rounded-t-lg border border-b-0 px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                i === safeIdx
                  ? "border-[#E2E8F0] bg-white text-[#0F172A]"
                  : "border-transparent text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              {sh.name}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-3 bg-[#F8FAFC] p-4">
        <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-[#0F172A] text-white">
              <tr>
                {effectiveSheet.columns.map((col, i) => (
                  <th key={i} className="whitespace-nowrap px-3 py-2 font-semibold">
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {effectiveSheet.rows.slice(0, 12).map((row, ri) => (
                <tr key={ri} className={ri % 2 ? "bg-[#F8FAFC]" : "bg-white"}>
                  {effectiveSheet.columns.map((_, ci) => {
                    const cellKey = `${safeIdx}:${ri}:${ci}`;
                    const rawVal = row[ci];
                    const isEditingThis = editingCell === cellKey;
                    const isEdited = cellKey in edits;
                    return (
                      <td
                        key={ci}
                        onClick={() => {
                          if (!isEditingThis) setEditingCell(cellKey);
                        }}
                        className={`cursor-text border-t border-[#E2E8F0] px-2 py-1 whitespace-nowrap tabular-nums ${
                          isEdited ? "bg-[#EFF6FF]" : ""
                        }`}
                        title={
                          typeof rawVal === "string" && rawVal.startsWith("=")
                            ? `Công thức: ${rawVal} (nhấn để sửa)`
                            : "Nhấn để chỉnh sửa trực tiếp"
                        }
                      >
                        {isEditingThis ? (
                          <input
                            type="text"
                            autoFocus
                            value={cellKey in edits ? edits[cellKey] : String(baseSheet.rows[ri]?.[ci] ?? "")}
                            onChange={(e) =>
                              setEdits((prev) => ({ ...prev, [cellKey]: e.target.value }))
                            }
                            onBlur={() => setEditingCell(null)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === "Escape") setEditingCell(null);
                            }}
                            className="w-full min-w-[72px] rounded border border-[#2563EB] bg-white px-1.5 py-0.5 text-xs text-[#0F172A] focus:outline-none"
                          />
                        ) : (
                          <span className="inline-block px-1 py-0.5">
                            {renderComputed(rawVal)}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {effectiveSheet.totalsRow && effectiveSheet.totalsRow.length > 0 && (
                <tr className="bg-[#EFF6FF] font-semibold text-[#0F172A]">
                  {effectiveSheet.columns.map((_, ci) => {
                    const v = effectiveSheet.totalsRow![ci];
                    return (
                      <td key={ci} className="border-t-2 border-[#0F172A] px-3 py-2 whitespace-nowrap tabular-nums">
                        {renderComputed(v)}
                      </td>
                    );
                  })}
                </tr>
              )}
            </tbody>
          </table>
          {effectiveSheet.rows.length > 12 && (
            <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-center text-[11px] text-[#64748B]">
              Hiển thị 12 / {effectiveSheet.rows.length} dòng — tải file .xlsx để xem đầy đủ &amp; công thức.
            </div>
          )}
        </div>

        {effectiveSheet.chart && effectiveSheet.chart.labels?.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Biểu đồ đính kèm trong file Excel</span>
            </div>
            <InlineSvgChart chart={effectiveSheet.chart} />
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-[#E5C9B4] bg-[#FDF6F0] px-3 py-1.5 text-xs text-[#7C2D12]">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- MINI WEB APP CARD ---------------- */
export const MiniWebAppCard: React.FC<{ raw: string; isStreaming?: boolean }> = ({
  raw,
  isStreaming,
}) => {
  const [viewMode, setViewMode] = useState<"preview" | "code">("preview");
  const [reloadKey, setReloadKey] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);

  const parsed = useMemo(() => {
    const marker = "---APP-HTML---";
    const idx = raw.indexOf(marker);
    if (idx !== -1) {
      const metaRaw = raw.slice(0, idx).trim();
      const html = raw.slice(idx + marker.length).replace(/^\r?\n/, "");
      try {
        const meta = JSON.parse(metaRaw) as { title?: string; fileName?: string };
        return {
          title: meta.title || "Ứng dụng Web Mini",
          fileName: meta.fileName || "mini_app.html",
          html,
          ready: true,
        };
      } catch {
        return { title: "Ứng dụng Web Mini", fileName: "mini_app.html", html, ready: true };
      }
    }
    if (raw.includes("<html") || raw.includes("<!DOCTYPE") || raw.includes("<body")) {
      return { title: "Ứng dụng Web Mini", fileName: "mini_app.html", html: raw, ready: true };
    }
    return { title: "Đang dựng ứng dụng mini...", fileName: "mini_app.html", html: raw, ready: false };
  }, [raw]);

  const byteSize = useMemo(() => new Blob([parsed.html || ""]).size, [parsed.html]);

  const handleDownload = () => {
    const blob = new Blob([parsed.html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = parsed.fileName.endsWith(".html") ? parsed.fileName : `${parsed.fileName}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(parsed.html).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F1F5F9] px-4 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-[#60A5FA]">
          <ExternalLink className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-[#0F172A]">{parsed.title}</div>
          <div className="text-[11px] text-[#64748B]">
            {isStreaming && !parsed.ready
              ? "Đang lập trình giao diện trực tiếp..."
              : `Web app chạy trực tiếp · ${formatFileSize(byteSize)}`}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex items-center rounded-lg border border-[#CBD5E1] bg-white p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("preview")}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
              viewMode === "preview" ? "bg-[#0F172A] text-white" : "text-[#64748B]"
            }`}
          >
            <Eye className="h-3 w-3" />
            <span>Chạy thử</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("code")}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
              viewMode === "code" ? "bg-[#0F172A] text-white" : "text-[#64748B]"
            }`}
          >
            <Code2 className="h-3 w-3" />
            <span>Mã</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#0F172A] hover:bg-[#F1F5F9]"
          title="Chạy lại ứng dụng"
          aria-label="Chạy lại ứng dụng"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#1E293B] hover:bg-[#F1F5F9]"
          title="Sao chép mã HTML"
          aria-label="Sao chép mã HTML"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#0F172A] hover:bg-[#F1F5F9]"
          title={fullscreen ? "Thu nhỏ" : "Mở toàn màn hình"}
          aria-label={fullscreen ? "Thu nhỏ" : "Mở toàn màn hình"}
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={handleDownload}
          className="flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
        >
          <Download className="h-3.5 w-3.5 text-[#60A5FA]" />
          <span>.html</span>
        </button>

        {fullscreen && (
          <button
            type="button"
            onClick={() => setFullscreen(false)}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#E2E8F0]"
            aria-label="Đóng toàn màn hình"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  const body =
    isStreaming && !parsed.html.includes("</html>") && viewMode === "preview" ? (
      <div className="flex h-52 flex-col items-center justify-center gap-2 bg-[#F8FAFC] text-xs text-[#64748B]">
        <RefreshCw className="h-5 w-5 animate-spin text-[#0F172A]" />
        <span>Đang sinh mã ứng dụng mini để chạy trực tiếp...</span>
      </div>
    ) : viewMode === "preview" ? (
      <iframe
        key={reloadKey}
        title={parsed.title}
        srcDoc={parsed.html}
        sandbox="allow-scripts"
        className={`w-full border-0 bg-white ${fullscreen ? "h-[calc(100vh-110px)]" : "h-[420px]"}`}
      />
    ) : (
      <pre className={`overflow-auto bg-[#0F172A] p-4 font-mono text-[12.5px] leading-relaxed text-[#F1F5F9] ${fullscreen ? "h-[calc(100vh-110px)]" : "max-h-[420px]"}`}>
        <code>{parsed.html}</code>
      </pre>
    );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-black/60 p-3 backdrop-blur-xs sm:p-5">
        <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
          {toolbar}
          <div className="flex-1 overflow-hidden">{body}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="my-3.5 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
      {toolbar}
      {body}
    </div>
  );
};
