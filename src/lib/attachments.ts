import JSZip from "jszip";

export interface PendingAttachment {
  id: string;
  name: string;
  kind: "image" | "pdf" | "doc" | "text";
  mimeType: string;
  sizeBytes: number;
  data?: string;
  textContent?: string;
  previewUrl?: string;
  isMega?: boolean;
  fileCount?: number;
}

const MAX_ATTACHMENTS = 15;
const MAX_DOC_BYTES = 20 * 1024 * 1024;
const MAX_TEXT_BYTES = 5 * 1024 * 1024;
const MAX_ZIP_BYTES = 30 * 1024 * 1024;
const MAX_IMAGE_RAW_BYTES = 12 * 1024 * 1024;
const MAX_EXTRACTED_TEXT_CHARS = 220000;

const DOC_MIME_BY_EXT: Record<string, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const DOC_MIMES = new Set(Object.values(DOC_MIME_BY_EXT));

const TEXT_EXTENSIONS = new Set([
  "txt", "md", "markdown", "csv", "tsv", "json", "js", "jsx", "ts", "tsx",
  "mjs", "cjs", "py", "html", "htm", "css", "scss", "xml", "svg", "yaml",
  "yml", "sql", "log", "sh", "bash", "env", "ini", "toml", "java", "c",
  "cpp", "h", "hpp", "cs", "go", "rs", "php", "rb", "kt", "swift", "vue",
  "svelte", "astro", "graphql", "prisma", "dockerfile", "makefile", "r",
]);

const IGNORED_PATH_SEGMENTS = [
  "node_modules/",
  ".git/",
  "dist/",
  "build/",
  ".next/",
  "__pycache__/",
  ".venv/",
  "venv/",
  "target/",
  "vendor/",
  ".cache/",
  "coverage/",
];

const IGNORED_FILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lockb",
  ".ds_store",
]);

function makeId(): string {
  return `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isReadableSourcePath(path: string): boolean {
  const lower = path.toLowerCase();
  if (IGNORED_PATH_SEGMENTS.some((seg) => lower.includes(seg))) return false;
  const base = lower.split("/").pop() || "";
  if (IGNORED_FILES.has(base)) return false;
  if (base.endsWith(".min.js") || base.endsWith(".min.css") || base.endsWith(".map")) {
    return false;
  }
  const ext = base.includes(".") ? base.split(".").pop() || "" : base;
  return TEXT_EXTENSIONS.has(ext);
}

function scoreSourcePriority(path: string): number {
  const lower = path.toLowerCase();
  if (/readme|architecture|spec|schema|package\.json|server\.|app\.tsx|main\.|index\./.test(lower)) {
    return 100;
  }
  if (/\/src\/|\/app\/|\/lib\/|\/api\/|\/components\//.test(lower)) return 60;
  if (/\.(ts|tsx|py|js|jsx|sql|prisma|json|md)$/.test(lower)) return 40;
  return 20;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Không thể đọc tệp ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function processImageFile(file: File): Promise<PendingAttachment> {
  if (file.size > MAX_IMAGE_RAW_BYTES) {
    throw new Error(`Ảnh "${file.name}" vượt quá giới hạn 12MB.`);
  }

  const rawDataUrl = await readAsDataUrl(file);
  const mime = file.type || "image/jpeg";

  if (mime === "image/gif" || file.size <= 900 * 1024) {
    const base64 = rawDataUrl.split(",")[1] || "";
    return {
      id: makeId(),
      name: file.name || "image.png",
      kind: "image",
      mimeType:
        mime === "image/png" ||
        mime === "image/jpeg" ||
        mime === "image/webp" ||
        mime === "image/gif"
          ? mime
          : "image/jpeg",
      sizeBytes: file.size,
      data: base64,
      previewUrl: rawDataUrl,
    };
  }

  return await new Promise<PendingAttachment>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        const base64 = rawDataUrl.split(",")[1] || "";
        resolve({
          id: makeId(),
          name: file.name,
          kind: "image",
          mimeType: "image/jpeg",
          sizeBytes: file.size,
          data: base64,
          previewUrl: rawDataUrl,
        });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outMime = mime === "image/png" ? "image/png" : "image/jpeg";
      const compressedDataUrl = canvas.toDataURL(
        outMime,
        outMime === "image/jpeg" ? 0.86 : undefined
      );
      const base64 = compressedDataUrl.split(",")[1] || "";
      resolve({
        id: makeId(),
        name: file.name,
        kind: "image",
        mimeType: outMime,
        sizeBytes: Math.round((base64.length * 3) / 4),
        data: base64,
        previewUrl: compressedDataUrl,
      });
    };
    img.onerror = () => {
      const base64 = rawDataUrl.split(",")[1] || "";
      resolve({
        id: makeId(),
        name: file.name,
        kind: "image",
        mimeType: "image/jpeg",
        sizeBytes: file.size,
        data: base64,
        previewUrl: rawDataUrl,
      });
    };
    img.src = rawDataUrl;
  });
}

async function processZipArchive(file: File): Promise<PendingAttachment> {
  if (file.size > MAX_ZIP_BYTES) {
    throw new Error(`Kho nén "${file.name}" vượt quá giới hạn 30MB.`);
  }
  const zip = await JSZip.loadAsync(file);
  const allEntries: Array<{ path: string; entry: JSZip.JSZipObject }> = [];
  zip.forEach((relativePath, entry) => {
    if (!entry.dir) {
      allEntries.push({ path: relativePath, entry });
    }
  });

  const readable = allEntries
    .filter((item) => isReadableSourcePath(item.path))
    .sort((a, b) => scoreSourcePriority(b.path) - scoreSourcePriority(a.path));

  const treePreview = allEntries
    .map((e) => e.path)
    .slice(0, 600)
    .join("\n");

  const chunks: string[] = [
    `# KHO TÀI LIỆU / MÃ NGUỒN NÉN: ${file.name}`,
    `Tổng số tệp trong ZIP: ${allEntries.length} | Tệp văn bản/mã nguồn đọc được: ${readable.length}`,
    ``,
    `## CẤU TRÚC THƯ MỤC (tối đa 600 dòng đầu)`,
    treePreview,
    ``,
    `## NỘI DUNG CHI TIẾT CÁC TỆP QUAN TRỌNG`,
  ];

  let usedChars = chunks.join("\n").length;
  let includedCount = 0;

  for (const item of readable) {
    if (usedChars >= MAX_EXTRACTED_TEXT_CHARS) break;
    try {
      const content = await item.entry.async("string");
      if (!content || content.includes("\u0000")) continue;
      const budget = Math.min(20000, MAX_EXTRACTED_TEXT_CHARS - usedChars - 120);
      if (budget < 120) break;
      const clipped = content.length > budget
        ? `${content.slice(0, budget)}\n...[đã rút gọn ${content.length - budget} ký tự]...`
        : content;
      const block = `\n--- FILE: ${item.path} ---\n${clipped}\n--- END FILE ---`;
      chunks.push(block);
      usedChars += block.length;
      includedCount += 1;
    } catch {
      // skip unreadable entry
    }
  }

  return {
    id: makeId(),
    name: `${file.name} (${includedCount}/${readable.length} tệp)`,
    kind: "text",
    mimeType: "text/plain",
    sizeBytes: file.size,
    textContent: chunks.join("\n").slice(0, MAX_EXTRACTED_TEXT_CHARS),
    isMega: true,
    fileCount: allEntries.length,
  };
}

export async function readFolderFilesAsBundle(
  files: FileList | File[]
): Promise<{ item?: PendingAttachment; error?: string }> {
  const list = Array.from(files);
  if (list.length === 0) return {};

  const firstRel = (list[0] as File & { webkitRelativePath?: string }).webkitRelativePath || "";
  const rootName = firstRel.split("/")[0] || "Thư mục dự án";

  const entries = list.map((file) => {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    return { path: rel, file };
  });

  const readable = entries
    .filter((item) => isReadableSourcePath(item.path) && item.file.size <= MAX_TEXT_BYTES)
    .sort((a, b) => scoreSourcePriority(b.path) - scoreSourcePriority(a.path));

  if (readable.length === 0) {
    return {
      error: "Thư mục không có tệp mã nguồn hoặc văn bản đọc được.",
    };
  }

  const treePreview = entries.map((e) => e.path).slice(0, 600).join("\n");
  const chunks: string[] = [
    `# THƯ MỤC DỰ ÁN: ${rootName}`,
    `Tổng số tệp: ${entries.length} | Tệp văn bản/mã nguồn đọc được: ${readable.length}`,
    ``,
    `## CẤU TRÚC THƯ MỤC`,
    treePreview,
    ``,
    `## NỘI DUNG CHI TIẾT CÁC TỆP`,
  ];

  let usedChars = chunks.join("\n").length;
  let includedCount = 0;
  let totalBytes = 0;

  for (const item of readable) {
    totalBytes += item.file.size;
    if (usedChars >= MAX_EXTRACTED_TEXT_CHARS) break;
    try {
      const content = await item.file.text();
      if (!content || content.includes("\u0000")) continue;
      const budget = Math.min(20000, MAX_EXTRACTED_TEXT_CHARS - usedChars - 120);
      if (budget < 120) break;
      const clipped =
        content.length > budget
          ? `${content.slice(0, budget)}\n...[đã rút gọn ${content.length - budget} ký tự]...`
          : content;
      const block = `\n--- FILE: ${item.path} ---\n${clipped}\n--- END FILE ---`;
      chunks.push(block);
      usedChars += block.length;
      includedCount += 1;
    } catch {
      // skip unreadable
    }
  }

  return {
    item: {
      id: makeId(),
      name: `📁 ${rootName} (${includedCount}/${readable.length} tệp)`,
      kind: "text",
      mimeType: "text/plain",
      sizeBytes: totalBytes,
      textContent: chunks.join("\n").slice(0, MAX_EXTRACTED_TEXT_CHARS),
      isMega: true,
      fileCount: entries.length,
    },
  };
}

export async function readFilesAsAttachments(
  files: FileList | File[],
  existingCount: number
): Promise<{ items: PendingAttachment[]; error?: string }> {
  const list = Array.from(files);
  if (list.length === 0) return { items: [] };

  if (existingCount + list.length > MAX_ATTACHMENTS) {
    return {
      items: [],
      error: `Mỗi tin nhắn đính kèm tối đa ${MAX_ATTACHMENTS} tệp (hoặc nén cả dự án thành 1 file .zip / chọn cả Thư mục).`,
    };
  }

  const items: PendingAttachment[] = [];
  for (const file of list) {
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const mime = (file.type || "").toLowerCase();

    if (ext === "zip" || mime === "application/zip" || mime === "application/x-zip-compressed") {
      try {
        items.push(await processZipArchive(file));
      } catch (err) {
        return {
          items,
          error: err instanceof Error ? err.message : "Không thể giải nén tệp ZIP.",
        };
      }
      continue;
    }

    if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) {
      try {
        items.push(await processImageFile(file));
      } catch (err) {
        return {
          items,
          error: err instanceof Error ? err.message : "Không thể xử lý ảnh này.",
        };
      }
      continue;
    }

    if (mime === "application/pdf" || ext === "pdf") {
      if (file.size > MAX_DOC_BYTES) {
        return {
          items,
          error: `Tệp PDF "${file.name}" vượt quá giới hạn 20MB.`,
        };
      }
      const dataUrl = await readAsDataUrl(file);
      const base64 = dataUrl.split(",")[1] || "";
      items.push({
        id: makeId(),
        name: file.name,
        kind: "pdf",
        mimeType: "application/pdf",
        sizeBytes: file.size,
        data: base64,
        isMega: file.size > 3 * 1024 * 1024,
      });
      continue;
    }

    if (DOC_MIMES.has(mime) || ext in DOC_MIME_BY_EXT) {
      if (file.size > MAX_DOC_BYTES) {
        return {
          items,
          error: `Tài liệu "${file.name}" vượt quá giới hạn 20MB.`,
        };
      }
      const resolvedMime = DOC_MIME_BY_EXT[ext] || mime;
      const dataUrl = await readAsDataUrl(file);
      const base64 = dataUrl.split(",")[1] || "";
      items.push({
        id: makeId(),
        name: file.name,
        kind: "doc",
        mimeType: resolvedMime,
        sizeBytes: file.size,
        data: base64,
        isMega: file.size > 3 * 1024 * 1024,
      });
      continue;
    }

    if (mime.startsWith("text/") || mime === "application/json" || TEXT_EXTENSIONS.has(ext)) {
      if (file.size > MAX_TEXT_BYTES) {
        return {
          items,
          error: `Tệp văn bản "${file.name}" vượt quá giới hạn 5MB.`,
        };
      }
      const rawText = await file.text();
      items.push({
        id: makeId(),
        name: file.name,
        kind: "text",
        mimeType: mime || "text/plain",
        sizeBytes: file.size,
        textContent: rawText.slice(0, MAX_EXTRACTED_TEXT_CHARS),
        isMega: rawText.length > 60000,
      });
      continue;
    }

    return {
      items,
      error: `Định dạng "${file.name}" chưa hỗ trợ. Bạn hãy chọn Ảnh, PDF, Word, Excel, PowerPoint, kho mã nguồn .ZIP hoặc tệp văn bản/code.`,
    };
  }

  return { items };
}
