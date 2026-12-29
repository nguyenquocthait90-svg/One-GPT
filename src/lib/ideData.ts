export type IdeLanguage =
  | "html"
  | "css"
  | "javascript"
  | "python"
  | "sql"
  | "cpp"
  | "java";

export interface IdeFile {
  name: string;
  language: IdeLanguage;
  content: string;
}

export interface IdeComment {
  id: string;
  fileName: string;
  line: number;
  author: string;
  color: string;
  text: string;
  resolved: boolean;
  createdAtMs: number;
}

export interface IdeBugFinding {
  line: number;
  severity: "error" | "warning" | "security";
  rule: string;
  message: string;
  quickFix?: string;
  quickFixFullCode?: string;
}

export interface IdeCommit {
  id: string;
  branch: string;
  message: string;
  timestampMs: number;
  files: Record<string, string>;
}

export interface IdeChallenge {
  id: string;
  title: string;
  difficulty: "Dễ" | "Trung bình" | "Khó";
  xp: number;
  description: string;
  functionName: string;
  starterCode: string;
  tests: Array<{ label: string; args: unknown[]; expected: unknown }>;
}

export interface IdeDbTable {
  name: string;
  columns: string[];
  rows: Array<Record<string, string | number>>;
}

export type IdeThemeMode = "dark" | "light" | "auto";
export type IdeAccent = "blue" | "emerald" | "violet" | "amber";
export type IdeKeymap = "vscode" | "vim" | "emacs";

export const IDE_ACCENT_HEX: Record<IdeAccent, string> = {
  blue: "#2563EB",
  emerald: "#059669",
  violet: "#7C3AED",
  amber: "#D97706",
};

export const INITIAL_IDE_FILES: IdeFile[] = [
  {
    name: "index.html",
    language: "html",
    content: `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>One GPT Mini App</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <div class="card">
    <div class="badge">One GPT Live Preview</div>
    <h1>Bộ đếm tương tác</h1>
    <p>Chỉnh sửa HTML/CSS/JS để xem tự động cập nhật ngay lập tức.</p>
    <div class="counter" id="count">0</div>
    <div class="actions">
      <button id="dec">− Giảm</button>
      <button id="inc" class="primary">+ Tăng</button>
      <button id="rst">Đặt lại</button>
    </div>
  </div>
  <script src="app.js"></script>
</body>
</html>`,
  },
  {
    name: "style.css",
    language: "css",
    content: `* { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
body {
  margin: 0;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #0f172a, #1e293b);
  color: #f8fafc;
}
.card {
  width: min(92vw, 380px);
  padding: 28px;
  border-radius: 20px;
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(148, 163, 184, 0.25);
  text-align: center;
  box-shadow: 0 24px 48px rgba(0, 0, 0, 0.35);
}
.badge {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 600;
  background: rgba(37, 99, 235, 0.25);
  color: #93c5fd;
}
h1 { margin: 14px 0 6px; font-size: 22px; }
p { margin: 0 0 18px; color: #94a3b8; font-size: 13px; line-height: 1.5; }
.counter { font-size: 52px; font-weight: 800; color: #38bdf8; margin-bottom: 18px; }
.actions { display: flex; gap: 8px; justify-content: center; }
button {
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
  padding: 9px 14px;
  border-radius: 10px;
  font-weight: 600;
  cursor: pointer;
}
button.primary { background: #2563eb; border-color: #2563eb; }
button:hover { opacity: 0.92; }`,
  },
  {
    name: "app.js",
    language: "javascript",
    content: `let count = 0;
const el = document.getElementById("count");

function render() {
  if (el) el.textContent = String(count);
  console.log("Giá trị hiện tại:", count);
}

document.getElementById("inc")?.addEventListener("click", () => {
  count += 1;
  render();
});

document.getElementById("dec")?.addEventListener("click", () => {
  count -= 1;
  render();
});

document.getElementById("rst")?.addEventListener("click", () => {
  count = 0;
  render();
});`,
  },
  {
    name: "main.py",
    language: "python",
    content: `# Tính nhanh chỉ số tăng trưởng SaaS (CAGR & LTV/CAC)
def analyze_saas(mrr_start, mrr_end, months, cac, arpu, churn_rate):
    cagr = ((mrr_end / mrr_start) ** (12 / months)) - 1
    ltv = arpu / churn_rate
    ratio = ltv / cac
    return {
        "cagr_percent": round(cagr * 100, 2),
        "ltv": round(ltv, 2),
        "ltv_cac_ratio": round(ratio, 2),
    }

result = analyze_saas(12000, 48000, 12, cac=180, arpu=45, churn_rate=0.04)
print("Kết quả SaaS:", result)`,
  },
  {
    name: "queries.sql",
    language: "sql",
    content: `-- Chạy trực tiếp trên Database Viewer của One GPT
SELECT id, name, plan, mrr FROM users ORDER BY mrr DESC LIMIT 10;`,
  },
  {
    name: "solution.cpp",
    language: "cpp",
    content: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    vector<int> nums = {2, 7, 11, 15};
    int target = 9;
    for (int i = 0; i < (int)nums.size(); i++) {
        for (int j = i + 1; j < (int)nums.size(); j++) {
            if (nums[i] + nums[j] == target) {
                cout << "Pair: [" << i << ", " << j << "]" << endl;
            }
        }
    }
    return 0;
}`,
  },
  {
    name: "Main.java",
    language: "java",
    content: `public class Main {
    public static int fib(int n) {
        if (n <= 1) return n;
        int a = 0, b = 1;
        for (int i = 2; i <= n; i++) {
            int c = a + b;
            a = b;
            b = c;
        }
        return b;
    }

    public static void main(String[] args) {
        System.out.println("Fib(10) = " + fib(10));
    }
}`,
  },
];

export const IDE_CHALLENGES: IdeChallenge[] = [
  {
    id: "two_sum",
    title: "1. Two Sum (Cặp số có tổng target)",
    difficulty: "Dễ",
    xp: 50,
    description:
      "Cho mảng số nguyên `nums` và số `target`. Trả về mảng chỉ số `[i, j]` sao cho `nums[i] + nums[j] === target` (i < j).",
    functionName: "twoSum",
    starterCode: `function twoSum(nums, target) {
  // Gợi ý: thử dùng Map để đạt độ phức tạp O(n)
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) {
      return [seen.get(need), i];
    }
    seen.set(nums[i], i);
  }
  return [];
}`,
    tests: [
      { label: "nums=[2,7,11,15], target=9", args: [[2, 7, 11, 15], 9], expected: [0, 1] },
      { label: "nums=[3,2,4], target=6", args: [[3, 2, 4], 6], expected: [1, 2] },
      { label: "nums=[3,3], target=6", args: [[3, 3], 6], expected: [0, 1] },
    ],
  },
  {
    id: "palindrome",
    title: "2. Kiểm tra chuỗi đối xứng (Palindrome)",
    difficulty: "Dễ",
    xp: 40,
    description:
      "Trả về `true` nếu chuỗi `s` đọc xuôi và ngược giống nhau (bỏ qua khoảng trắng, dấu câu và chữ hoa/thường).",
    functionName: "isPalindrome",
    starterCode: `function isPalindrome(s) {
  // Viết giải pháp của bạn ở đây
  return false;
}`,
    tests: [
      { label: '"A man, a plan, a canal: Panama"', args: ["A man, a plan, a canal: Panama"], expected: true },
      { label: '"race a car"', args: ["race a car"], expected: false },
      { label: '" "', args: [" "], expected: true },
    ],
  },
  {
    id: "fibonacci",
    title: "3. Số Fibonacci thứ n",
    difficulty: "Trung bình",
    xp: 80,
    description:
      "Tính số Fibonacci thứ `n` với `fib(0)=0, fib(1)=1`. Yêu cầu chạy nhanh cho cả `n=35`.",
    functionName: "fib",
    starterCode: `function fib(n) {
  // Hãy tối ưu bằng vòng lặp thay vì đệ quy ngây thơ
  return 0;
}`,
    tests: [
      { label: "n=0", args: [0], expected: 0 },
      { label: "n=7", args: [7], expected: 13 },
      { label: "n=10", args: [10], expected: 55 },
      { label: "n=20", args: [20], expected: 6765 },
    ],
  },
  {
    id: "filter_primes",
    title: "4. Lọc danh sách số nguyên tố",
    difficulty: "Trung bình",
    xp: 90,
    description:
      "Cho mảng số nguyên `arr`. Trả về mảng mới chỉ giữ lại các số nguyên tố theo đúng thứ tự ban đầu.",
    functionName: "filterPrimes",
    starterCode: `function filterPrimes(arr) {
  // Gợi ý: viết hàm kiểm tra isPrime(x) kiểm tra đến sqrt(x)
  return arr;
}`,
    tests: [
      { label: "[1,2,3,4,5,9,11]", args: [[1, 2, 3, 4, 5, 9, 11]], expected: [2, 3, 5, 11] },
      { label: "[0,4,6,8]", args: [[0, 4, 6, 8]], expected: [] },
      { label: "[13,17,19,21]", args: [[13, 17, 19, 21]], expected: [13, 17, 19] },
    ],
  },
];

export const INITIAL_DB_TABLES: IdeDbTable[] = [
  {
    name: "users",
    columns: ["id", "name", "email", "plan", "mrr"],
    rows: [
      { id: 1, name: "Nguyễn Quốc Thái", email: "thai@onegpt.ai", plan: "Enterprise", mrr: 499 },
      { id: 2, name: "Trần Minh Anh", email: "minhanh@demo.vn", plan: "Pro", mrr: 49 },
      { id: 3, name: "Lê Hoàng Nam", email: "nam.le@demo.vn", plan: "Pro", mrr: 49 },
      { id: 4, name: "Phạm Gia Hân", email: "han.pham@demo.vn", plan: "Free", mrr: 0 },
      { id: 5, name: "Võ Đức Huy", email: "huy.vo@demo.vn", plan: "Team", mrr: 199 },
    ],
  },
  {
    name: "products",
    columns: ["id", "sku", "title", "price", "stock"],
    rows: [
      { id: 1, sku: "OG-CORE", title: "One GPT Core License", price: 199, stock: 999 },
      { id: 2, sku: "OG-SWARM", title: "Multi-Agent Swarm Pack", price: 99, stock: 500 },
      { id: 3, sku: "OG-3D", title: "One GPT 3D Studio Pro", price: 79, stock: 300 },
      { id: 4, sku: "OG-ONPREM", title: "On-Premise Zero-Trust Kit", price: 1200, stock: 40 },
    ],
  },
  {
    name: "orders",
    columns: ["id", "user_id", "amount", "status", "quarter"],
    rows: [
      { id: 101, user_id: 1, amount: 1200, status: "paid", quarter: "Q1" },
      { id: 102, user_id: 2, amount: 49, status: "paid", quarter: "Q1" },
      { id: 103, user_id: 3, amount: 99, status: "pending", quarter: "Q2" },
      { id: 104, user_id: 5, amount: 199, status: "paid", quarter: "Q2" },
    ],
  },
];

export function detectLanguageFromFile(fileName: string): IdeLanguage {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (ext === "html" || ext === "htm") return "html";
  if (ext === "css") return "css";
  if (ext === "py") return "python";
  if (ext === "sql") return "sql";
  if (ext === "cpp" || ext === "cc" || ext === "c" || ext === "h") return "cpp";
  if (ext === "java") return "java";
  return "javascript";
}

export function scanCodeLocally(file: IdeFile): IdeBugFinding[] {
  const findings: IdeBugFinding[] = [];
  const lines = file.content.split("\n");
  lines.forEach((lineText, idx) => {
    const ln = idx + 1;
    if (/\beval\s*\(/.test(lineText)) {
      findings.push({
        line: ln,
        severity: "security",
        rule: "no-eval",
        message: "Phát hiện `eval()` — nguy cơ thực thi mã độc tùy ý (RCE/XSS).",
        quickFix: "Thay thế bằng JSON.parse() hoặc hàm ánh xạ an toàn.",
      });
    }
    if (/\.innerHTML\s*=\s*(?!['"]['"])/.test(lineText)) {
      findings.push({
        line: ln,
        severity: "security",
        rule: "xss-innerhtml",
        message: "Gán trực tiếp `innerHTML` có thể gây lỗ hổng XSS nếu dữ liệu chưa lọc.",
        quickFix: "Dùng `textContent` hoặc tạo DOM node an toàn.",
        quickFixFullCode: file.content.replace(/\.innerHTML\s*=/g, ".textContent ="),
      });
    }
    if (/dangerouslySetInnerHTML/.test(lineText)) {
      findings.push({
        line: ln,
        severity: "security",
        rule: "xss-react-html",
        message: "Sử dụng `dangerouslySetInnerHTML` cần làm sạch bằng DOMPurify trước.",
      });
    }
    if (/(SELECT|INSERT|UPDATE|DELETE).*(\+|f['"]|\$\{)/i.test(lineText)) {
      findings.push({
        line: ln,
        severity: "security",
        rule: "sqli-concat",
        message: "Nối chuỗi trực tiếp trong câu lệnh SQL có nguy cơ SQL Injection.",
        quickFix: "Dùng parameterized query (`?` hoặc `$1`).",
      });
    }
    if (/(sk-[a-zA-Z0-9]{16,}|AIza[0-9A-Za-z\-_]{20,})/.test(lineText)) {
      findings.push({
        line: ln,
        severity: "security",
        rule: "hardcoded-secret",
        message: "Phát hiện khóa API/Token hardcode trực tiếp trong mã nguồn!",
        quickFix: "Di chuyển vào biến môi trường `.env` phía server.",
      });
    }
    if (/\bvar\s+/.test(lineText) && file.language === "javascript") {
      findings.push({
        line: ln,
        severity: "warning",
        rule: "prefer-const-let",
        message: "Nên thay `var` bằng `const` hoặc `let` để tránh rò rỉ scope.",
        quickFix: "Đổi `var` sang `let`.",
        quickFixFullCode: file.content.replace(/\bvar\s+/g, "let "),
      });
    }
  });
  return findings;
}

export interface DiffLine {
  type: "same" | "add" | "remove";
  text: string;
  oldLine?: number;
  newLine?: number;
}

export function computeSimpleDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split("\n");
  const b = newText.split("\n");
  const out: DiffLine[] = [];
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i++) {
    const la = a[i];
    const lb = b[i];
    if (la === lb) {
      if (la !== undefined) out.push({ type: "same", text: la, oldLine: i + 1, newLine: i + 1 });
    } else {
      if (la !== undefined) out.push({ type: "remove", text: la, oldLine: i + 1 });
      if (lb !== undefined) out.push({ type: "add", text: lb, newLine: i + 1 });
    }
  }
  return out;
}

export function runClientSql(
  tables: IdeDbTable[],
  sql: string
): { tables: IdeDbTable[]; result?: { columns: string[]; rows: Array<Record<string, string | number>> }; message: string } {
  const cleaned = sql
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join(" ")
    .replace(/;+\s*$/, "")
    .trim();

  if (!cleaned) {
    return { tables, message: "Vui lòng nhập câu lệnh SQL." };
  }

  // SELECT ... FROM table [WHERE col op val] [ORDER BY col ASC|DESC] [LIMIT n]
  const selMatch = /^SELECT\s+(.+?)\s+FROM\s+([a-zA-Z_]\w*)(?:\s+WHERE\s+([a-zA-Z_]\w*)\s*(=|!=|>|<|>=|<=|LIKE)\s*(['"]?[^'"]+['"]?))?(?:\s+ORDER\s+BY\s+([a-zA-Z_]\w*)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i.exec(
    cleaned
  );
  if (selMatch) {
    const [, colsRaw, tblName, whereCol, whereOp, whereValRaw, orderCol, orderDir, limitRaw] = selMatch;
    const table = tables.find((t) => t.name.toLowerCase() === tblName.toLowerCase());
    if (!table) {
      return { tables, message: `Không tìm thấy bảng "${tblName}".` };
    }
    let rows = [...table.rows];
    if (whereCol && whereOp && whereValRaw !== undefined) {
      const targetStr = whereValRaw.replace(/^['"]|['"]$/g, "");
      const targetNum = Number(targetStr);
      const isNum = !Number.isNaN(targetNum) && targetStr !== "";
      rows = rows.filter((r) => {
        const val = r[whereCol];
        if (val === undefined) return false;
        const op = whereOp.toUpperCase();
        if (op === "LIKE") {
          const pat = targetStr.replace(/%/g, "").toLowerCase();
          return String(val).toLowerCase().includes(pat);
        }
        const a = isNum ? Number(val) : String(val);
        const b = isNum ? targetNum : targetStr;
        if (op === "=") return a == b;
        if (op === "!=") return a != b;
        if (op === ">") return a > b;
        if (op === "<") return a < b;
        if (op === ">=") return a >= b;
        if (op === "<=") return a <= b;
        return true;
      });
    }
    if (orderCol) {
      const desc = (orderDir || "ASC").toUpperCase() === "DESC";
      rows.sort((x, y) => {
        const vx = x[orderCol];
        const vy = y[orderCol];
        if (typeof vx === "number" && typeof vy === "number") {
          return desc ? vy - vx : vx - vy;
        }
        return desc
          ? String(vy ?? "").localeCompare(String(vx ?? ""))
          : String(vx ?? "").localeCompare(String(vy ?? ""));
      });
    }
    if (limitRaw) {
      rows = rows.slice(0, Math.max(0, Number(limitRaw)));
    }
    const columns =
      colsRaw.trim() === "*"
        ? table.columns
        : colsRaw
            .split(",")
            .map((c) => c.trim())
            .filter((c) => table.columns.includes(c));
    if (columns.length === 0) {
      return { tables, message: "Không có cột hợp lệ trong câu lệnh SELECT." };
    }
    return {
      tables,
      result: { columns, rows },
      message: `Trả về ${rows.length} dòng từ bảng "${table.name}".`,
    };
  }

  // INSERT INTO table (c1, c2) VALUES (v1, v2)
  const insMatch = /^INSERT\s+INTO\s+([a-zA-Z_]\w*)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)$/i.exec(cleaned);
  if (insMatch) {
    const [, tblName, colsRaw, valsRaw] = insMatch;
    const tIdx = tables.findIndex((t) => t.name.toLowerCase() === tblName.toLowerCase());
    if (tIdx === -1) return { tables, message: `Không tìm thấy bảng "${tblName}".` };
    const cols = colsRaw.split(",").map((c) => c.trim());
    const vals = valsRaw.split(",").map((v) => v.trim().replace(/^['"]|['"]$/g, ""));
    const newRow: Record<string, string | number> = {};
    cols.forEach((c, i) => {
      const raw = vals[i] ?? "";
      newRow[c] = raw !== "" && !Number.isNaN(Number(raw)) ? Number(raw) : raw;
    });
    const nextTables = tables.map((t, i) =>
      i === tIdx ? { ...t, rows: [...t.rows, newRow] } : t
    );
    return {
      tables: nextTables,
      result: { columns: nextTables[tIdx].columns, rows: nextTables[tIdx].rows },
      message: `Đã thêm 1 dòng mới vào bảng "${tblName}".`,
    };
  }

  // DELETE FROM table WHERE col = val
  const delMatch = /^DELETE\s+FROM\s+([a-zA-Z_]\w*)\s+WHERE\s+([a-zA-Z_]\w*)\s*=\s*(['"]?[^'"]+['"]?)$/i.exec(cleaned);
  if (delMatch) {
    const [, tblName, whereCol, whereValRaw] = delMatch;
    const tIdx = tables.findIndex((t) => t.name.toLowerCase() === tblName.toLowerCase());
    if (tIdx === -1) return { tables, message: `Không tìm thấy bảng "${tblName}".` };
    const target = whereValRaw.replace(/^['"]|['"]$/g, "");
    const before = tables[tIdx].rows.length;
    const remaining = tables[tIdx].rows.filter((r) => String(r[whereCol]) !== target);
    const nextTables = tables.map((t, i) =>
      i === tIdx ? { ...t, rows: remaining } : t
    );
    return {
      tables: nextTables,
      result: { columns: nextTables[tIdx].columns, rows: remaining },
      message: `Đã xóa ${before - remaining.length} dòng từ bảng "${tblName}".`,
    };
  }

  // CREATE TABLE name (c1, c2, ...)
  const crtMatch = /^CREATE\s+TABLE\s+([a-zA-Z_]\w*)\s*\(([^)]+)\)$/i.exec(cleaned);
  if (crtMatch) {
    const [, tblName, defsRaw] = crtMatch;
    if (tables.some((t) => t.name.toLowerCase() === tblName.toLowerCase())) {
      return { tables, message: `Bảng "${tblName}" đã tồn tại.` };
    }
    const columns = defsRaw
      .split(",")
      .map((d) => d.trim().split(/\s+/)[0])
      .filter(Boolean);
    const nextTables = [...tables, { name: tblName, columns, rows: [] }];
    return {
      tables: nextTables,
      result: { columns, rows: [] },
      message: `Đã tạo bảng "${tblName}" (${columns.join(", ")}).`,
    };
  }

  return {
    tables,
    message:
      "Hỗ trợ cú pháp: SELECT ... FROM ... [WHERE ...] [ORDER BY ...] [LIMIT ...], INSERT INTO, DELETE FROM, CREATE TABLE.",
  };
}

export function buildBundledHtmlPreview(files: IdeFile[]): string {
  const htmlFile = files.find((f) => f.name.endsWith(".html"));
  const cssContent = files
    .filter((f) => f.language === "css")
    .map((f) => f.content)
    .join("\n");
  const jsContent = files
    .filter((f) => f.language === "javascript")
    .map((f) => f.content)
    .join("\n");

  const consoleShim = `<script>
(function(){
  const send = (level, args) => {
    try {
      parent.postMessage({
        source: "one-gpt-ide-preview",
        level,
        message: args.map(a => {
          if (typeof a === "object") {
            try { return JSON.stringify(a); } catch { return String(a); }
          }
          return String(a);
        }).join(" ")
      }, "*");
    } catch {}
  };
  const ol = console.log, oe = console.error, ow = console.warn;
  console.log = (...a) => { send("log", a); ol.apply(console, a); };
  console.error = (...a) => { send("error", a); oe.apply(console, a); };
  console.warn = (...a) => { send("warn", a); ow.apply(console, a); };
  window.addEventListener("error", (e) => send("error", [e.message || "Runtime error"]));
})();
</script>`;

  if (!htmlFile) {
    return `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><style>${cssContent}</style></head><body>${consoleShim}<script>${jsContent}</script></body></html>`;
  }

  let doc = htmlFile.content;
  // Strip external relative links/scripts that we inline directly
  doc = doc.replace(/<link[^>]+href=["'][^"']*\.css["'][^>]*\/?>/gi, "");
  doc = doc.replace(/<script[^>]+src=["'][^"']*\.js["'][^>]*><\/script>/gi, "");

  if (/<\/head>/i.test(doc)) {
    doc = doc.replace(/<\/head>/i, `<style>${cssContent}</style>${consoleShim}</head>`);
  } else {
    doc = `<style>${cssContent}</style>${consoleShim}` + doc;
  }

  if (/<\/body>/i.test(doc)) {
    doc = doc.replace(/<\/body>/i, `<script>${jsContent}</script></body>`);
  } else {
    doc += `<script>${jsContent}</script>`;
  }
  return doc;
}

export function evaluateChallengeCode(
  challenge: IdeChallenge,
  userCode: string
): { passed: number; total: number; results: Array<{ label: string; ok: boolean; actual: string; expected: string }> } {
  const results: Array<{ label: string; ok: boolean; actual: string; expected: string }> = [];
  let passed = 0;
  try {
    // Run inside an isolated Function scope with no network/DOM globals exposed via shadowing
    const wrapped = `"use strict";
const window = undefined, document = undefined, fetch = undefined, localStorage = undefined;
${userCode}
return typeof ${challenge.functionName} === "function" ? ${challenge.functionName} : null;`;
    const fnFactory = new Function(wrapped);
    const fn = fnFactory();
    if (typeof fn !== "function") {
      return {
        passed: 0,
        total: challenge.tests.length,
        results: challenge.tests.map((t) => ({
          label: t.label,
          ok: false,
          actual: `Không tìm thấy hàm ${challenge.functionName}()`,
          expected: JSON.stringify(t.expected),
        })),
      };
    }
    for (const t of challenge.tests) {
      try {
        const clonedArgs = JSON.parse(JSON.stringify(t.args));
        const actual = fn(...clonedArgs);
        const ok = JSON.stringify(actual) === JSON.stringify(t.expected);
        if (ok) passed += 1;
        results.push({
          label: t.label,
          ok,
          actual: JSON.stringify(actual),
          expected: JSON.stringify(t.expected),
        });
      } catch (err) {
        results.push({
          label: t.label,
          ok: false,
          actual: err instanceof Error ? err.message : String(err),
          expected: JSON.stringify(t.expected),
        });
      }
    }
  } catch (err) {
    return {
      passed: 0,
      total: challenge.tests.length,
      results: challenge.tests.map((t) => ({
        label: t.label,
        ok: false,
        actual: `Lỗi cú pháp: ${err instanceof Error ? err.message : String(err)}`,
        expected: JSON.stringify(t.expected),
      })),
    };
  }
  return { passed, total: challenge.tests.length, results };
}
