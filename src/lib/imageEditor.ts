import type { PendingAttachment } from "./attachments";

export interface ImageEditSpec {
  sourceName?: string;
  outputName?: string;
  mimeType?: "image/png" | "image/jpeg" | "image/webp";
  rotate?: number;
  flipH?: boolean;
  flipV?: boolean;
  crop?: {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
  };
  resize?: {
    width?: number;
    height?: number;
    keepAspect?: boolean;
  };
  brightness?: number;
  contrast?: number;
  saturate?: number;
  grayscale?: number;
  sepia?: number;
  blur?: number;
  invert?: number;
  hueRotate?: number;
  borderRadius?: number;
  backgroundColor?: string;
  overlayText?: {
    text?: string;
    position?: "top" | "center" | "bottom" | "bottom-right" | "top-left";
    color?: string;
    backgroundColor?: string;
    fontSize?: number;
  };
  summary?: string;
}

export interface EditedImageResult {
  dataUrl: string;
  base64: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  width: number;
  height: number;
  sizeBytes: number;
  fileName: string;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function findSourceImage(
  sourceImages: PendingAttachment[] | undefined,
  sourceName?: string
): PendingAttachment | null {
  if (!sourceImages || sourceImages.length === 0) return null;
  const withPreview = sourceImages.filter((a) => a.kind === "image" && a.previewUrl);
  if (withPreview.length === 0) return null;

  if (sourceName) {
    const cleanTarget = sourceName.trim().toLowerCase();
    const exact = withPreview.find(
      (a) => a.name.trim().toLowerCase() === cleanTarget
    );
    if (exact) return exact;
    const partial = withPreview.find((a) =>
      a.name.trim().toLowerCase().includes(cleanTarget)
    );
    if (partial) return partial;
  }

  return withPreview[withPreview.length - 1];
}

export async function applyImageEdit(
  sourceDataUrl: string,
  spec: ImageEditSpec,
  fallbackName = "image"
): Promise<EditedImageResult> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Không thể tải ảnh nguồn để chỉnh sửa."));
    el.src = sourceDataUrl;
  });

  const cropX = clamp(Number(spec.crop?.x ?? 0), 0, 0.95);
  const cropY = clamp(Number(spec.crop?.y ?? 0), 0, 0.95);
  const cropW = clamp(Number(spec.crop?.width ?? 1 - cropX), 0.05, 1 - cropX);
  const cropH = clamp(Number(spec.crop?.height ?? 1 - cropY), 0.05, 1 - cropY);

  const sx = Math.round(cropX * img.naturalWidth);
  const sy = Math.round(cropY * img.naturalHeight);
  const sw = Math.max(1, Math.round(cropW * img.naturalWidth));
  const sh = Math.max(1, Math.round(cropH * img.naturalHeight));

  let targetW = sw;
  let targetH = sh;
  const reqW = spec.resize?.width ? Math.round(Number(spec.resize.width)) : 0;
  const reqH = spec.resize?.height ? Math.round(Number(spec.resize.height)) : 0;
  const keepAspect = spec.resize?.keepAspect !== false;

  if (reqW > 0 && reqH > 0) {
    if (keepAspect) {
      const scale = Math.min(reqW / sw, reqH / sh);
      targetW = Math.max(1, Math.round(sw * scale));
      targetH = Math.max(1, Math.round(sh * scale));
    } else {
      targetW = reqW;
      targetH = reqH;
    }
  } else if (reqW > 0) {
    targetW = reqW;
    targetH = Math.max(1, Math.round((sh * reqW) / sw));
  } else if (reqH > 0) {
    targetH = reqH;
    targetW = Math.max(1, Math.round((sw * reqH) / sh));
  }

  const maxDim = 2400;
  if (targetW > maxDim || targetH > maxDim) {
    const scale = Math.min(maxDim / targetW, maxDim / targetH);
    targetW = Math.max(1, Math.round(targetW * scale));
    targetH = Math.max(1, Math.round(targetH * scale));
  }

  const rotateDeg = Number(spec.rotate ?? 0);
  const rad = (rotateDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));

  const outW = Math.max(1, Math.round(targetW * cos + targetH * sin));
  const outH = Math.max(1, Math.round(targetW * sin + targetH * cos));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Trình duyệt không hỗ trợ xử lý ảnh Canvas.");
  }

  const outMime: "image/png" | "image/jpeg" | "image/webp" =
    spec.mimeType === "image/jpeg" || spec.mimeType === "image/webp"
      ? spec.mimeType
      : "image/png";

  const radius = Math.max(0, Number(spec.borderRadius ?? 0));
  if (radius > 0) {
    drawRoundedRectPath(ctx, 0, 0, outW, outH, radius);
    ctx.clip();
  }

  if (spec.backgroundColor && spec.backgroundColor.trim()) {
    ctx.fillStyle = spec.backgroundColor.trim();
    ctx.fillRect(0, 0, outW, outH);
  } else if (outMime === "image/jpeg") {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, outW, outH);
  }

  const filterParts: string[] = [];
  if (spec.brightness !== undefined && spec.brightness !== 100) {
    filterParts.push(`brightness(${clamp(Number(spec.brightness), 10, 300)}%)`);
  }
  if (spec.contrast !== undefined && spec.contrast !== 100) {
    filterParts.push(`contrast(${clamp(Number(spec.contrast), 10, 300)}%)`);
  }
  if (spec.saturate !== undefined && spec.saturate !== 100) {
    filterParts.push(`saturate(${clamp(Number(spec.saturate), 0, 300)}%)`);
  }
  if (spec.grayscale !== undefined && spec.grayscale > 0) {
    filterParts.push(`grayscale(${clamp(Number(spec.grayscale), 0, 100)}%)`);
  }
  if (spec.sepia !== undefined && spec.sepia > 0) {
    filterParts.push(`sepia(${clamp(Number(spec.sepia), 0, 100)}%)`);
  }
  if (spec.blur !== undefined && spec.blur > 0) {
    filterParts.push(`blur(${clamp(Number(spec.blur), 0, 30)}px)`);
  }
  if (spec.invert !== undefined && spec.invert > 0) {
    filterParts.push(`invert(${clamp(Number(spec.invert), 0, 100)}%)`);
  }
  if (spec.hueRotate !== undefined && spec.hueRotate !== 0) {
    filterParts.push(`hue-rotate(${Number(spec.hueRotate)}deg)`);
  }

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  if (rotateDeg !== 0) ctx.rotate(rad);
  ctx.scale(spec.flipH ? -1 : 1, spec.flipV ? -1 : 1);
  if (filterParts.length > 0 && "filter" in ctx) {
    ctx.filter = filterParts.join(" ");
  }
  ctx.drawImage(img, sx, sy, sw, sh, -targetW / 2, -targetH / 2, targetW, targetH);
  ctx.restore();

  // Optional text / watermark overlay
  const overlayText = spec.overlayText?.text?.trim();
  if (overlayText) {
    const rawFontSize = Number(spec.overlayText?.fontSize ?? Math.max(18, Math.round(outW * 0.05)));
    const fontSize = clamp(rawFontSize, 12, Math.max(24, Math.round(outW * 0.16)));
    ctx.save();
    ctx.font = `700 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
    ctx.textBaseline = "middle";
    const paddingX = Math.round(fontSize * 0.55);
    const paddingY = Math.round(fontSize * 0.35);
    const metrics = ctx.measureText(overlayText);
    const boxW = Math.min(outW - 24, metrics.width + paddingX * 2);
    const boxH = fontSize + paddingY * 2;
    const margin = Math.max(16, Math.round(Math.min(outW, outH) * 0.04));

    const pos = spec.overlayText?.position || "bottom";
    let boxX = (outW - boxW) / 2;
    let boxY = outH - boxH - margin;
    let textAlign: CanvasTextAlign = "center";
    let textX = outW / 2;

    if (pos === "top") {
      boxY = margin;
    } else if (pos === "center") {
      boxY = (outH - boxH) / 2;
    } else if (pos === "top-left") {
      boxX = margin;
      boxY = margin;
      textAlign = "left";
      textX = boxX + paddingX;
    } else if (pos === "bottom-right") {
      boxX = outW - boxW - margin;
      boxY = outH - boxH - margin;
      textAlign = "right";
      textX = boxX + boxW - paddingX;
    }

    const bgColor = spec.overlayText?.backgroundColor;
    if (bgColor !== "none" && bgColor !== "transparent") {
      ctx.fillStyle = bgColor || "rgba(15, 23, 42, 0.58)";
      drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, Math.round(fontSize * 0.35));
      ctx.fill();
    }

    ctx.textAlign = textAlign;
    ctx.fillStyle = spec.overlayText?.color || "#FFFFFF";
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 6;
    ctx.fillText(overlayText, textX, boxY + boxH / 2, outW - margin * 2);
    ctx.restore();
  }

  const dataUrl = canvas.toDataURL(outMime, outMime === "image/png" ? undefined : 0.92);
  const base64 = dataUrl.split(",")[1] || "";
  const ext = outMime === "image/jpeg" ? "jpg" : outMime === "image/webp" ? "webp" : "png";
  const baseName = fallbackName.replace(/\.[^.]+$/, "") || "one_edited";
  const fileName =
    spec.outputName?.trim() || `${baseName}_edited.${ext}`;

  return {
    dataUrl,
    base64,
    mimeType: outMime,
    width: outW,
    height: outH,
    sizeBytes: Math.round((base64.length * 3) / 4),
    fileName,
  };
}

export async function svgTextToPngDataUrl(svgText: string): Promise<string> {
  const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không thể kết xuất SVG sang PNG."));
      el.src = url;
    });
    const width = Math.max(256, img.naturalWidth || 800);
    const height = Math.max(256, img.naturalHeight || 600);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas không khả dụng.");
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
