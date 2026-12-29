import PptxGenJS from "pptxgenjs";
import ExcelJS from "exceljs";

export interface PptxChartSpec {
  type: "bar" | "line" | "pie" | "doughnut";
  title?: string;
  labels: string[];
  series: Array<{ name: string; values: number[] }>;
}

export interface PptxTableSpec {
  headers: string[];
  rows: Array<Array<string | number>>;
}

export interface PptxSlideSpec {
  layout?: "title" | "bullets" | "two_column" | "chart" | "table" | "closing";
  title: string;
  subtitle?: string;
  badge?: string;
  bullets?: string[];
  leftTitle?: string;
  leftBullets?: string[];
  rightTitle?: string;
  rightBullets?: string[];
  chart?: PptxChartSpec;
  table?: PptxTableSpec;
  notes?: string;
}

export interface PptxDeckSpec {
  fileName?: string;
  title?: string;
  author?: string;
  theme?: {
    primary?: string;
    accent?: string;
    bg?: string;
    text?: string;
    muted?: string;
  };
  slides: PptxSlideSpec[];
}

export interface XlsxChartSpec {
  type: "bar" | "line" | "pie";
  title?: string;
  labels: string[];
  series: Array<{ name: string; values: number[] }>;
}

export interface XlsxSheetSpec {
  name: string;
  title?: string;
  subtitle?: string;
  columns: Array<{ header: string; width?: number; numFmt?: string }>;
  rows: Array<Array<string | number | boolean | null>>;
  totalsRow?: Array<string | number | null>;
  chart?: XlsxChartSpec;
}

export interface XlsxWorkbookSpec {
  fileName?: string;
  title?: string;
  themeColor?: string;
  sheets: XlsxSheetSpec[];
}

function cleanHex(color: string | undefined, fallback: string): string {
  const c = (color || "").replace(/[^0-9a-fA-F]/g, "");
  if (c.length === 6) return c.toUpperCase();
  if (c.length === 3) {
    return `${c[0]}${c[0]}${c[1]}${c[1]}${c[2]}${c[2]}`.toUpperCase();
  }
  return fallback;
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function exportPptxFromSpec(spec: PptxDeckSpec): Promise<string> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x9";
  pptx.author = spec.author || "One GPT · Nguyễn Quốc Thái";
  pptx.title = spec.title || "Thuyết trình One GPT";

  const primary = cleanHex(spec.theme?.primary, "0F172A");
  const accent = cleanHex(spec.theme?.accent, "2563EB");
  const bg = cleanHex(spec.theme?.bg, "FFFFFF");
  const text = cleanHex(spec.theme?.text, "0F172A");
  const muted = cleanHex(spec.theme?.muted, "64748B");
  const chartPalette = [primary, accent, "0EA5E9", "10B981", "6366F1", "64748B"];

  spec.slides.forEach((s, index) => {
    const slide = pptx.addSlide();
    const layout =
      s.layout ||
      (index === 0
        ? "title"
        : s.chart
          ? "chart"
          : s.table
            ? "table"
            : s.leftBullets?.length || s.rightBullets?.length
              ? "two_column"
              : "bullets");

    if (layout === "title" || layout === "closing") {
      slide.background = { color: primary };
      // Decorative accent bar
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.7,
        y: 1.55,
        w: 1.4,
        h: 0.1,
        fill: { color: accent },
        line: { type: "none" },
      });
      // Soft corner geometric band
      slide.addShape(pptx.ShapeType.rect, {
        x: 8.6,
        y: 0,
        w: 1.4,
        h: 5.625,
        fill: { color: "1E293B" },
        line: { type: "none" },
      });
      slide.addShape(pptx.ShapeType.ellipse, {
        x: 7.9,
        y: 3.4,
        w: 2.6,
        h: 2.6,
        fill: { color: accent, transparency: 15 },
        line: { type: "none" },
      });

      if (s.badge) {
        slide.addText(s.badge.toUpperCase(), {
          x: 0.7,
          y: 1.1,
          w: 7.5,
          h: 0.35,
          fontFace: "Arial",
          fontSize: 11,
          bold: true,
          color: accent,
          charSpacing: 1.5,
        });
      }

      slide.addText(s.title, {
        x: 0.7,
        y: 1.85,
        w: 7.6,
        h: 1.6,
        fontFace: "Arial",
        fontSize: layout === "title" ? 36 : 32,
        bold: true,
        color: "FFFFFF",
        valign: "middle",
      });

      if (s.subtitle) {
        slide.addText(s.subtitle, {
          x: 0.7,
          y: 3.55,
          w: 7.2,
          h: 0.9,
          fontFace: "Arial",
          fontSize: 16,
          color: "E6ECF5",
        });
      }
      if (s.bullets && s.bullets.length > 0) {
        slide.addText(
          s.bullets.map((b) => ({
            text: b,
            options: { bullet: true, color: "FFFFFF", fontSize: 14, breakLine: true },
          })),
          { x: 0.7, y: 3.4, w: 7.2, h: 1.6, fontFace: "Arial" }
        );
      }
    } else {
      slide.background = { color: bg };
      // Top thin accent strip
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 10,
        h: 0.09,
        fill: { color: primary },
        line: { type: "none" },
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 2.2,
        h: 0.09,
        fill: { color: accent },
        line: { type: "none" },
      });

      // Header
      slide.addText(s.title, {
        x: 0.65,
        y: 0.35,
        w: 8.7,
        h: 0.65,
        fontFace: "Arial",
        fontSize: 24,
        bold: true,
        color: primary,
      });

      if (s.subtitle) {
        slide.addText(s.subtitle, {
          x: 0.65,
          y: 0.95,
          w: 8.7,
          h: 0.35,
          fontFace: "Arial",
          fontSize: 12.5,
          color: muted,
        });
      }

      const contentTop = s.subtitle ? 1.45 : 1.15;

      if (layout === "two_column") {
        // Left card
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.65,
          y: contentTop,
          w: 4.18,
          h: 3.55,
          fill: { color: "FFFFFF" },
          line: { color: "E2E8F0", pt: 1 },
        });
        if (s.leftTitle) {
          slide.addText(s.leftTitle, {
            x: 0.9,
            y: contentTop + 0.2,
            w: 3.7,
            h: 0.4,
            fontFace: "Arial",
            fontSize: 15,
            bold: true,
            color: primary,
          });
        }
        if (s.leftBullets?.length) {
          slide.addText(
            s.leftBullets.map((b) => ({
              text: b,
              options: {
                bullet: { code: "2022" },
                fontSize: 13.5,
                color: text,
                paraSpaceAfter: 8,
              },
            })),
            {
              x: 0.9,
              y: contentTop + 0.72,
              w: 3.68,
              h: 2.6,
              fontFace: "Arial",
              valign: "top",
            }
          );
        }

        // Right card
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 5.17,
          y: contentTop,
          w: 4.18,
          h: 3.55,
          fill: { color: "FFFFFF" },
          line: { color: "E2E8F0", pt: 1 },
        });
        if (s.rightTitle) {
          slide.addText(s.rightTitle, {
            x: 5.42,
            y: contentTop + 0.2,
            w: 3.7,
            h: 0.4,
            fontFace: "Arial",
            fontSize: 15,
            bold: true,
            color: primary,
          });
        }
        if (s.rightBullets?.length) {
          slide.addText(
            s.rightBullets.map((b) => ({
              text: b,
              options: {
                bullet: { code: "2022" },
                fontSize: 13.5,
                color: text,
                paraSpaceAfter: 8,
              },
            })),
            {
              x: 5.42,
              y: contentTop + 0.72,
              w: 3.68,
              h: 2.6,
              fontFace: "Arial",
              valign: "top",
            }
          );
        }
      } else if (layout === "chart" && s.chart && s.chart.labels.length > 0) {
        const hasBullets = Boolean(s.bullets && s.bullets.length > 0);
        const chartW = hasBullets ? 5.65 : 8.7;
        const pptxChartType =
          s.chart.type === "line"
            ? pptx.ChartType.line
            : s.chart.type === "pie"
              ? pptx.ChartType.pie
              : s.chart.type === "doughnut"
                ? pptx.ChartType.doughnut
                : pptx.ChartType.bar;

        const dataForChart = s.chart.series.map((ser) => ({
          name: ser.name,
          labels: s.chart!.labels,
          values: ser.values.map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0)),
        }));

        slide.addChart(pptxChartType, dataForChart, {
          x: 0.65,
          y: contentTop,
          w: chartW,
          h: 3.6,
          showTitle: Boolean(s.chart.title),
          title: s.chart.title,
          chartColors: chartPalette,
          showLegend: true,
          legendPos: "b",
          showValue: s.chart.type === "pie" || s.chart.type === "doughnut",
        });

        if (hasBullets) {
          slide.addShape(pptx.ShapeType.roundRect, {
            x: 6.55,
            y: contentTop,
            w: 2.8,
            h: 3.6,
            fill: { color: "FFFFFF" },
            line: { color: "E2E8F0", pt: 1 },
          });
          slide.addText(
            s.bullets!.map((b) => ({
              text: b,
              options: {
                bullet: { code: "2022" },
                fontSize: 12.5,
                color: text,
                paraSpaceAfter: 9,
              },
            })),
            {
              x: 6.75,
              y: contentTop + 0.25,
              w: 2.4,
              h: 3.1,
              fontFace: "Arial",
              valign: "top",
            }
          );
        }
      } else if (layout === "table" && s.table && s.table.headers.length > 0) {
        const tableRows: PptxGenJS.TableRow[] = [
          s.table.headers.map((h) => ({
            text: String(h),
            options: {
              bold: true,
              color: "FFFFFF",
              fill: { color: primary },
              fontSize: 12,
              align: "left" as const,
            },
          })),
          ...s.table.rows.slice(0, 12).map((row, rIdx) =>
            row.map((cell) => ({
              text: String(cell ?? ""),
              options: {
                color: text,
                fill: { color: rIdx % 2 === 0 ? "FFFFFF" : "F8FAFC" },
                fontSize: 11.5,
              },
            }))
          ),
        ];

        slide.addTable(tableRows, {
          x: 0.65,
          y: contentTop,
          w: 8.7,
          border: { pt: 0.75, color: "E2E8F0" },
          margin: [0.08, 0.1, 0.08, 0.1],
        });
      } else if (s.bullets && s.bullets.length > 0) {
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.65,
          y: contentTop,
          w: 8.7,
          h: 3.55,
          fill: { color: "FFFFFF" },
          line: { color: "E2E8F0", pt: 1 },
        });
        slide.addText(
          s.bullets.map((b) => ({
            text: b,
            options: {
              bullet: { code: "2022" },
              fontSize: 15.5,
              color: text,
              paraSpaceAfter: 12,
            },
          })),
          {
            x: 0.95,
            y: contentTop + 0.3,
            w: 8.1,
            h: 2.95,
            fontFace: "Arial",
            valign: "top",
          }
        );
      }

      // Footer
      slide.addText(`${spec.title || "One GPT"}  ·  Slide ${index + 1}/${spec.slides.length}`, {
        x: 0.65,
        y: 5.18,
        w: 8.7,
        h: 0.3,
        fontFace: "Arial",
        fontSize: 9.5,
        color: muted,
        align: "right",
      });
    }

    if (s.notes) {
      slide.addNotes(s.notes);
    }
  });

  const safeName = (spec.fileName || "one_presentation.pptx")
    .replace(/[^\w.\-\u00C0-\u024F\u1E00-\u1EFF]+/g, "_")
    .replace(/(\.pptx)?$/i, ".pptx");

  const blob = (await pptx.write({ outputType: "blob" })) as Blob;
  triggerDownload(blob, safeName);
  return safeName;
}

export async function exportXlsxFromSpec(
  spec: XlsxWorkbookSpec,
  chartImagesBySheetIdx?: Record<number, string>
): Promise<string> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "One GPT · Nguyễn Quốc Thái";
  wb.created = new Date();

  const headerHex = cleanHex(spec.themeColor, "0F172A");

  spec.sheets.forEach((sh, sIdx) => {
    const safeSheetName = (sh.name || `Sheet ${sIdx + 1}`)
      .replace(/[\\/?*[\]:]/g, " ")
      .slice(0, 31);
    const ws = wb.addWorksheet(safeSheetName);

    const colCount = Math.max(1, sh.columns.length);
    let currentRow = 1;

    if (sh.title) {
      ws.mergeCells(currentRow, 1, currentRow, colCount);
      const titleCell = ws.getCell(currentRow, 1);
      titleCell.value = sh.title;
      titleCell.font = { bold: true, size: 15, color: { argb: `FF${headerHex}` }, name: "Arial" };
      titleCell.alignment = { vertical: "middle", horizontal: "left" };
      ws.getRow(currentRow).height = 28;
      currentRow += 1;
    }

    if (sh.subtitle) {
      ws.mergeCells(currentRow, 1, currentRow, colCount);
      const subCell = ws.getCell(currentRow, 1);
      subCell.value = sh.subtitle;
      subCell.font = { italic: true, size: 10, color: { argb: "FF5C6470" }, name: "Arial" };
      currentRow += 1;
    }

    if (sh.title || sh.subtitle) {
      currentRow += 1;
    }

    // Header row
    const headerRowIndex = currentRow;
    const headerRow = ws.getRow(headerRowIndex);
    sh.columns.forEach((col, cIdx) => {
      const cell = headerRow.getCell(cIdx + 1);
      cell.value = col.header;
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11, name: "Arial" };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: `FF${headerHex}` },
      };
      cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: `FF${headerHex}` } },
        bottom: { style: "medium", color: { argb: "FF2563EB" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
      ws.getColumn(cIdx + 1).width = Math.min(50, Math.max(12, col.width || 18));
    });
    headerRow.height = 24;
    ws.views = [{ state: "frozen", ySplit: headerRowIndex }];
    currentRow += 1;

    // Data rows
    sh.rows.forEach((rowVals, rIdx) => {
      const row = ws.getRow(currentRow);
      const isAlt = rIdx % 2 === 1;
      for (let cIdx = 0; cIdx < colCount; cIdx++) {
        const rawVal = rowVals[cIdx];
        const cell = row.getCell(cIdx + 1);
        if (typeof rawVal === "string" && rawVal.startsWith("=")) {
          cell.value = { formula: rawVal.slice(1) };
        } else {
          cell.value = rawVal ?? "";
        }
        cell.font = { size: 10.5, color: { argb: "FF0F172A" }, name: "Arial" };
        if (isAlt) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF8FAFC" },
          };
        }
        cell.border = {
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          left: { style: "thin", color: { argb: "FFF1F5F9" } },
          right: { style: "thin", color: { argb: "FFF1F5F9" } },
        };
        const fmt = sh.columns[cIdx]?.numFmt;
        if (fmt) {
          cell.numFmt = fmt;
        } else if (typeof rawVal === "number") {
          cell.numFmt = Number.isInteger(rawVal) ? "#,##0" : "#,##0.00";
        }
      }
      currentRow += 1;
    });

    // Totals row
    if (sh.totalsRow && sh.totalsRow.length > 0) {
      const row = ws.getRow(currentRow);
      for (let cIdx = 0; cIdx < colCount; cIdx++) {
        const rawVal = sh.totalsRow[cIdx];
        const cell = row.getCell(cIdx + 1);
        if (typeof rawVal === "string" && rawVal.startsWith("=")) {
          cell.value = { formula: rawVal.slice(1) };
        } else {
          cell.value = rawVal ?? "";
        }
        cell.font = { bold: true, size: 11, color: { argb: `FF${headerHex}` }, name: "Arial" };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFEFF6FF" },
        };
        cell.border = {
          top: { style: "medium", color: { argb: `FF${headerHex}` } },
          bottom: { style: "double", color: { argb: `FF${headerHex}` } },
        };
        const fmt = sh.columns[cIdx]?.numFmt;
        if (fmt) cell.numFmt = fmt;
      }
      currentRow += 1;
    }

    // Embed rendered chart image into workbook if provided
    const chartDataUrl = chartImagesBySheetIdx?.[sIdx];
    if (chartDataUrl && chartDataUrl.startsWith("data:image/png;base64,")) {
      const base64 = chartDataUrl.split(",")[1];
      const imgId = wb.addImage({ base64, extension: "png" });
      ws.addImage(imgId, {
        tl: { col: 0, row: currentRow + 1 },
        ext: { width: 640, height: 320 },
      });
    }
  });

  const buffer = await wb.xlsx.writeBuffer();
  const safeName = (spec.fileName || "one_report.xlsx")
    .replace(/[^\w.\-\u00C0-\u024F\u1E00-\u1EFF]+/g, "_")
    .replace(/(\.xlsx)?$/i, ".xlsx");
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerDownload(blob, safeName);
  return safeName;
}

export function exportSheetAsCsv(sheet: XlsxSheetSpec): void {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    sheet.columns.map((c) => esc(c.header)).join(","),
    ...sheet.rows.map((r) => r.map(esc).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], {
    type: "text/csv;charset=utf-8",
  });
  const safe = (sheet.name || "sheet").replace(/[^\w.\-]+/g, "_") + ".csv";
  triggerDownload(blob, safe);
}
