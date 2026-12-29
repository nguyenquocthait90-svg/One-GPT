import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Download,
  FileCode2,
  GitBranch,
  GitCommit,
  Globe,
  MessageSquarePlus,
  Moon,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Send,
  Settings2,
  ShieldAlert,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  Trophy,
  Users,
  Wand2,
  X,
} from "lucide-react";
import {
  IDE_ACCENT_HEX,
  IDE_CHALLENGES,
  INITIAL_DB_TABLES,
  INITIAL_IDE_FILES,
  IdeAccent,
  IdeBugFinding,
  IdeChallenge,
  IdeComment,
  IdeCommit,
  IdeDbTable,
  IdeFile,
  IdeKeymap,
  IdeThemeMode,
  buildBundledHtmlPreview,
  computeSimpleDiff,
  detectLanguageFromFile,
  evaluateChallengeCode,
  runClientSql,
  scanCodeLocally,
} from "../lib/ideData";
import { MarkdownContent, type CodeBlockFooterInfo } from "./MarkdownContent";
import {
  YOUCODE_MAX_REPORTS,
  YouCodeGuard,
  type YouCodeFixRevision,
  type YouCodeFixThread,
} from "./YouCodeGuard";

type SidebarTab = "files" | "git" | "collab" | "challenges" | "api" | "db";
type RightTab = "preview" | "console" | "copilot";

interface ConsoleEntry {
  id: string;
  level: "log" | "error" | "warn" | "info";
  text: string;
  time: string;
}

interface CollabUser {
  id: string;
  name: string;
  color: string;
}

const STORAGE_FILES = "one_gpt_ide_files_v1";
const STORAGE_GIT = "one_gpt_ide_git_v1";
const STORAGE_DB = "one_gpt_ide_db_v1";
const STORAGE_GAMIFY = "one_gpt_ide_xp_v1";
const STORAGE_PREFS = "one_gpt_ide_prefs_v1";
const STORAGE_FIX_THREADS = "one_gpt_youcode_fixes_v1";

function nowTime(): string {
  return new Date().toLocaleTimeString("vi-VN", { hour12: false });
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toSnapshot(files: IdeFile[]): Record<string, string> {
  const snap: Record<string, string> = {};
  for (const f of files) snap[f.name] = f.content;
  return snap;
}

function JsonTreeNode({ data, depth = 0 }: { data: unknown; depth?: number }) {
  if (data === null || typeof data !== "object") {
    const cls =
      typeof data === "number"
        ? "text-amber-400"
        : typeof data === "boolean"
          ? "text-violet-400"
          : data === null
            ? "text-slate-400"
            : "text-emerald-400";
    return <span className={cls}>{JSON.stringify(data)}</span>;
  }
  const isArr = Array.isArray(data);
  const entries = isArr
    ? (data as unknown[]).map((v, i) => [String(i), v] as const)
    : Object.entries(data as Record<string, unknown>);
  if (entries.length === 0) return <span className="text-slate-400">{isArr ? "[]" : "{}"}</span>;
  return (
    <div className={depth > 0 ? "pl-3.5 border-l border-slate-700/60" : ""}>
      {entries.slice(0, 80).map(([k, v]) => (
        <div key={k} className="leading-relaxed">
          <span className="text-sky-300">{isArr ? `[${k}]` : `"${k}"`}</span>
          <span className="text-slate-400">: </span>
          <JsonTreeNode data={v} depth={depth + 1} />
        </div>
      ))}
    </div>
  );
}

export const IdeStudio: React.FC = () => {
  // Preferences (Smart Theme + Accent + Keybindings)
  const initialPrefs = useMemo(
    () =>
      loadJson<{ themeMode: IdeThemeMode; accent: IdeAccent; keymap: IdeKeymap }>(
        STORAGE_PREFS,
        { themeMode: "dark", accent: "blue", keymap: "vscode" }
      ),
    []
  );
  const [themeMode, setThemeMode] = useState<IdeThemeMode>(initialPrefs.themeMode);
  const [accent, setAccent] = useState<IdeAccent>(initialPrefs.accent);
  const [keymap, setKeymap] = useState<IdeKeymap>(initialPrefs.keymap);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const isDark = useMemo(() => {
    if (themeMode === "dark") return true;
    if (themeMode === "light") return false;
    const h = new Date().getHours();
    return h < 6 || h >= 18;
  }, [themeMode]);

  const accentHex = IDE_ACCENT_HEX[accent];

  // Workspace Files
  const [files, setFiles] = useState<IdeFile[]>(() => {
    const saved = loadJson<IdeFile[]>(STORAGE_FILES, INITIAL_IDE_FILES);
    return Array.isArray(saved) && saved.length > 0 ? saved : INITIAL_IDE_FILES;
  });
  const [activeFileName, setActiveFileName] = useState<string>(() => files[0]?.name || "index.html");
  const [newFileName, setNewFileName] = useState("");
  const [multiFileCtx, setMultiFileCtx] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("files");
  const [rightTab, setRightTab] = useState<RightTab>("preview");
  const [rightOpen, setRightOpen] = useState(true);

  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const flashStatus = useCallback((msg: string) => setStatusMsg(msg), []);
  useEffect(() => {
    if (!statusMsg) return;
    const t = window.setTimeout(() => setStatusMsg(null), 3500);
    return () => window.clearTimeout(t);
  }, [statusMsg]);

  const activeFile = useMemo(
    () => files.find((f) => f.name === activeFileName) || files[0],
    [files, activeFileName]
  );

  // Persist workspace & prefs
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FILES, JSON.stringify(files));
    } catch {
      // ignore quota
    }
  }, [files]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PREFS, JSON.stringify({ themeMode, accent, keymap }));
    } catch {
      // ignore
    }
  }, [themeMode, accent, keymap]);

  // Console + Live Preview
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([
    { id: "init", level: "info", text: "One GPT IDE Sandbox sẵn sàng. Bấm Chạy (Ctrl+Enter) hoặc sửa HTML/CSS/JS để tự động reload.", time: nowTime() },
  ]);
  const [autoReload, setAutoReload] = useState(true);
  const [previewSrcDoc, setPreviewSrcDoc] = useState(() => buildBundledHtmlPreview(files));
  const [previewTick, setPreviewTick] = useState(0);

  const pushLog = useCallback((level: ConsoleEntry["level"], text: string) => {
    setConsoleEntries((prev) => [
      ...prev.slice(-80),
      { id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, level, text, time: nowTime() },
    ]);
  }, []);

  useEffect(() => {
    if (!autoReload) return;
    const t = window.setTimeout(() => {
      setPreviewSrcDoc(buildBundledHtmlPreview(files));
    }, 350);
    return () => window.clearTimeout(t);
  }, [files, autoReload]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.source === "one-gpt-ide-preview") {
        const lvl = e.data.level === "error" || e.data.level === "warn" ? e.data.level : "log";
        pushLog(lvl, String(e.data.message || ""));
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [pushLog]);

  // AI Copilot & Bug Scanner
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotOutput, setCopilotOutput] = useState<string>("");
  const [copilotTitle, setCopilotTitle] = useState<string>("AI Copilot");
  const [suggestedCode, setSuggestedCode] = useState<string>("");
  const [aiBugs, setAiBugs] = useState<IdeBugFinding[]>([]);
  const [bugsOpen, setBugsOpen] = useState(true);

  // YouCode Code Warning, Auto-Fix (up to 100 reports) & Custom Fallback threads
  const [fixThreads, setFixThreads] = useState<Record<string, YouCodeFixThread>>(() =>
    loadJson<Record<string, YouCodeFixThread>>(STORAGE_FIX_THREADS, {})
  );
  const [fixingKeys, setFixingKeys] = useState<Record<string, boolean>>({});
  const [fixErrors, setFixErrors] = useState<Record<string, string>>({});
  const [fixDrafts, setFixDrafts] = useState<Record<string, string>>({});
  const lastFixActionRef = useRef<
    Record<
      string,
      {
        mode: "auto_fix" | "custom_fix";
        code: string;
        language: string;
        customNote?: string;
      }
    >
  >({});

  useEffect(() => {
    try {
      const entries = Object.entries(fixThreads).slice(-12);
      const bounded = Object.fromEntries(entries);
      localStorage.setItem(STORAGE_FIX_THREADS, JSON.stringify(bounded));
    } catch {
      // ignore storage quota
    }
  }, [fixThreads]);

  const localBugs = useMemo(() => (activeFile ? scanCodeLocally(activeFile) : []), [activeFile]);
  const allBugs = useMemo(() => {
    const seen = new Set<string>();
    const merged: IdeBugFinding[] = [];
    for (const b of [...localBugs, ...aiBugs]) {
      const key = `${b.line}:${b.rule}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(b);
      }
    }
    return merged;
  }, [localBugs, aiBugs]);

  const updateFileContent = useCallback(
    (fileName: string, content: string, fromRemote = false) => {
      setFiles((prev) => prev.map((f) => (f.name === fileName ? { ...f, content } : f)));
      if (!fromRemote && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "file:update", name: fileName, content }));
      }
    },
    []
  );

  // ---------------- LIVE COLLABORATION (Real WebSocket Rooms) ----------------
  const wsRef = useRef<WebSocket | null>(null);
  const [roomId, setRoomId] = useState("one-gpt-lab");
  const [collabName, setCollabName] = useState("Thái Dev");
  const [collabConnected, setCollabConnected] = useState(false);
  const [collabUsers, setCollabUsers] = useState<CollabUser[]>([]);
  const [comments, setComments] = useState<IdeComment[]>([]);
  const [commentLine, setCommentLine] = useState<number | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const filesLatestRef = useRef<IdeFile[]>(files);
  filesLatestRef.current = files;

  const disconnectLiveShare = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setCollabConnected(false);
    setCollabUsers([]);
  }, []);

  const connectLiveShare = useCallback(() => {
    disconnectLiveShare();
    const cleanRoom = roomId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "one-gpt-lab";
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${proto}//${window.location.host}/ws/ide?room=${encodeURIComponent(cleanRoom)}&name=${encodeURIComponent(collabName.trim() || "Dev")}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setCollabConnected(true);
      flashStatus(`Đã kết nối Live Share phòng "${cleanRoom}"`);
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type?: string;
          users?: CollabUser[];
          files?: Record<string, string>;
          comments?: IdeComment[];
          name?: string;
          content?: string;
          comment?: IdeComment;
          id?: string;
          resolved?: boolean;
        };
        if (msg.type === "init") {
          setCollabUsers(Array.isArray(msg.users) ? msg.users : []);
          setComments(Array.isArray(msg.comments) ? msg.comments : []);
          const remoteFiles = msg.files && typeof msg.files === "object" ? Object.entries(msg.files) : [];
          if (remoteFiles.length === 0) {
            ws.send(JSON.stringify({ type: "sync:seed", files: toSnapshot(filesLatestRef.current) }));
          } else {
            setFiles(
              remoteFiles.map(([name, content]) => ({
                name,
                language: detectLanguageFromFile(name),
                content: String(content),
              }))
            );
          }
        } else if (msg.type === "presence") {
          setCollabUsers(Array.isArray(msg.users) ? msg.users : []);
        } else if ((msg.type === "file:update" || msg.type === "file:create") && msg.name) {
          const fname = msg.name;
          const fcontent = String(msg.content ?? "");
          setFiles((prev) => {
            const exists = prev.some((f) => f.name === fname);
            if (msg.type === "file:create" && exists) return prev;
            if (exists) return prev.map((f) => (f.name === fname ? { ...f, content: fcontent } : f));
            return [...prev, { name: fname, language: detectLanguageFromFile(fname), content: fcontent }];
          });
        } else if (msg.type === "file:delete" && msg.name) {
          setFiles((prev) => (prev.length > 1 ? prev.filter((f) => f.name !== msg.name) : prev));
        } else if (msg.type === "comment:add" && msg.comment) {
          const c = msg.comment;
          setComments((prev) => (prev.some((x) => x.id === c.id) ? prev : [...prev, c]));
        } else if (msg.type === "comment:resolve" && msg.id) {
          setComments((prev) =>
            prev.map((x) => (x.id === msg.id ? { ...x, resolved: Boolean(msg.resolved) } : x))
          );
        } else if (msg.type === "comment:delete" && msg.id) {
          setComments((prev) => prev.filter((x) => x.id !== msg.id));
        }
      } catch {
        // ignore bad ws frame
      }
    };

    ws.onclose = () => {
      setCollabConnected(false);
    };
    ws.onerror = () => {
      flashStatus("Không thể kết nối WebSocket Live Share.");
    };
  }, [roomId, collabName, disconnectLiveShare, flashStatus]);

  useEffect(() => () => disconnectLiveShare(), [disconnectLiveShare]);

  const handleAddComment = () => {
    if (!activeFile || !commentLine || !commentDraft.trim()) return;
    const comment: IdeComment = {
      id: `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fileName: activeFile.name,
      line: commentLine,
      author: collabName.trim() || "Bạn",
      color: accentHex,
      text: commentDraft.trim().slice(0, 400),
      resolved: false,
      createdAtMs: Date.now(),
    };
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "comment:add", comment }));
    } else {
      setComments((prev) => [...prev, comment]);
    }
    setCommentDraft("");
    setCommentLine(null);
    flashStatus(`Đã ghim bình luận tại dòng ${comment.line}`);
  };

  // ---------------- VISUAL GIT (Branches, Commits, Line Diff) ----------------
  const [branches, setBranches] = useState<string[]>(() =>
    loadJson<{ branches: string[]; currentBranch: string; commits: IdeCommit[] }>(STORAGE_GIT, {
      branches: ["main"],
      currentBranch: "main",
      commits: [
        {
          id: "c_init",
          branch: "main",
          message: "Khởi tạo dự án One GPT Mini App",
          timestampMs: Date.now() - 600000,
          files: toSnapshot(INITIAL_IDE_FILES),
        },
      ],
    }).branches
  );
  const [currentBranch, setCurrentBranch] = useState<string>(() =>
    loadJson<{ currentBranch: string }>(STORAGE_GIT, { currentBranch: "main" }).currentBranch
  );
  const [commits, setCommits] = useState<IdeCommit[]>(() =>
    loadJson<{ commits: IdeCommit[] }>(STORAGE_GIT, {
      commits: [
        {
          id: "c_init",
          branch: "main",
          message: "Khởi tạo dự án One GPT Mini App",
          timestampMs: Date.now() - 600000,
          files: toSnapshot(INITIAL_IDE_FILES),
        },
      ],
    }).commits
  );
  const [commitMsg, setCommitMsg] = useState("");
  const [newBranchName, setNewBranchName] = useState("");
  const [showDiff, setShowDiff] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_GIT, JSON.stringify({ branches, currentBranch, commits }));
    } catch {
      // ignore
    }
  }, [branches, currentBranch, commits]);

  const latestCommit = useMemo(
    () => commits.find((c) => c.branch === currentBranch) || commits[0],
    [commits, currentBranch]
  );

  const changedFileNames = useMemo(() => {
    if (!latestCommit) return files.map((f) => f.name);
    return files
      .filter((f) => latestCommit.files[f.name] !== f.content)
      .map((f) => f.name);
  }, [files, latestCommit]);

  const handleCommit = useCallback(
    (overrideMsg?: string) => {
      const msg = (overrideMsg ?? commitMsg).trim() || `Cập nhật ${activeFile?.name || "code"}`;
      const newCommit: IdeCommit = {
        id: `c_${Date.now().toString(36)}`,
        branch: currentBranch,
        message: msg.slice(0, 120),
        timestampMs: Date.now(),
        files: toSnapshot(files),
      };
      setCommits((prev) => [newCommit, ...prev].slice(0, 25));
      setCommitMsg("");
      flashStatus(`Đã commit [${currentBranch}]: ${msg}`);
    },
    [commitMsg, currentBranch, files, activeFile, flashStatus]
  );

  const activeDiff = useMemo(() => {
    if (!activeFile || !latestCommit) return [];
    return computeSimpleDiff(latestCommit.files[activeFile.name] ?? "", activeFile.content);
  }, [activeFile, latestCommit]);

  // ---------------- CODING CHALLENGES & GAMIFICATION ----------------
  const [activeChallengeId, setActiveChallengeId] = useState<string>(IDE_CHALLENGES[0].id);
  const [challengeCodes, setChallengeCodes] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const c of IDE_CHALLENGES) map[c.id] = c.starterCode;
    return map;
  });
  const [challengeResult, setChallengeResult] = useState<{
    passed: number;
    total: number;
    results: Array<{ label: string; ok: boolean; actual: string; expected: string }>;
  } | null>(null);
  const [gamify, setGamify] = useState<{ xp: number; solved: string[] }>(() =>
    loadJson(STORAGE_GAMIFY, { xp: 0, solved: [] })
  );

  const activeChallenge: IdeChallenge = useMemo(
    () => IDE_CHALLENGES.find((c) => c.id === activeChallengeId) || IDE_CHALLENGES[0],
    [activeChallengeId]
  );

  const runChallengeTests = () => {
    const code = challengeCodes[activeChallenge.id] || activeChallenge.starterCode;
    const res = evaluateChallengeCode(activeChallenge, code);
    setChallengeResult(res);
    if (res.passed === res.total && res.total > 0) {
      setGamify((prev) => {
        if (prev.solved.includes(activeChallenge.id)) return prev;
        const next = {
          xp: prev.xp + activeChallenge.xp,
          solved: [...prev.solved, activeChallenge.id],
        };
        try {
          localStorage.setItem(STORAGE_GAMIFY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      flashStatus(`🎉 Vượt qua thử thách "${activeChallenge.title}" (+${activeChallenge.xp} XP)!`);
    }
  };

  // ---------------- API TESTER (Postman-lite) ----------------
  const [apiMethod, setApiMethod] = useState<"GET" | "POST" | "PUT" | "DELETE">("GET");
  const [apiUrl, setApiUrl] = useState("/api/blueprint");
  const [apiHeadersText, setApiHeadersText] = useState('{\n  "Accept": "application/json"\n}');
  const [apiBodyText, setApiBodyText] = useState('{\n  "prompt": "Hello One GPT"\n}');
  const [apiLoading, setApiLoading] = useState(false);
  const [apiViewMode, setApiViewMode] = useState<"pretty" | "tree">("pretty");
  const [apiResponse, setApiResponse] = useState<{
    status: number;
    latencyMs: number;
    body: unknown;
    raw: string;
  } | null>(null);

  const handleSendApiRequest = async () => {
    const target = apiUrl.trim();
    if (!target) return;
    if (!/^(\/|https?:\/\/)/i.test(target)) {
      flashStatus("Chỉ hỗ trợ URL tương đối (/api/...) hoặc http(s)://.");
      return;
    }
    setApiLoading(true);
    const t0 = performance.now();
    try {
      let headers: Record<string, string> = {};
      if (apiHeadersText.trim()) {
        headers = JSON.parse(apiHeadersText) as Record<string, string>;
      }
      const res = await fetch(target, {
        method: apiMethod,
        headers:
          apiMethod === "GET" || apiMethod === "DELETE"
            ? headers
            : { "Content-Type": "application/json", ...headers },
        body:
          apiMethod === "GET" || apiMethod === "DELETE"
            ? undefined
            : apiBodyText,
      });
      const text = await res.text();
      let parsed: unknown = text;
      try {
        parsed = JSON.parse(text);
      } catch {
        // leave raw string
      }
      setApiResponse({
        status: res.status,
        latencyMs: Math.round(performance.now() - t0),
        body: parsed,
        raw: typeof parsed === "string" ? parsed : JSON.stringify(parsed, null, 2),
      });
    } catch (err) {
      setApiResponse({
        status: 0,
        latencyMs: Math.round(performance.now() - t0),
        body: { error: err instanceof Error ? err.message : String(err) },
        raw: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setApiLoading(false);
    }
  };

  // ---------------- DATABASE VIEWER (Real Client SQL Engine) ----------------
  const [dbTables, setDbTables] = useState<IdeDbTable[]>(() =>
    loadJson<IdeDbTable[]>(STORAGE_DB, INITIAL_DB_TABLES)
  );
  const [activeDbTable, setActiveDbTable] = useState<string>("users");
  const [sqlInput, setSqlInput] = useState("SELECT * FROM users ORDER BY mrr DESC LIMIT 10;");
  const [sqlResult, setSqlResult] = useState<{
    columns: string[];
    rows: Array<Record<string, string | number>>;
    message: string;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DB, JSON.stringify(dbTables));
    } catch {
      // ignore
    }
  }, [dbTables]);

  const executeSql = (queryText?: string) => {
    const q = (queryText ?? sqlInput).trim();
    const out = runClientSql(dbTables, q);
    setDbTables(out.tables);
    setSqlResult({
      columns: out.result?.columns || [],
      rows: out.result?.rows || [],
      message: out.message,
    });
    pushLog("info", `[SQL] ${out.message}`);
  };

  // ---------------- AI COPILOT CALL ----------------
  const callCopilot = useCallback(
    async (
      mode: "explain" | "refactor" | "unit_test" | "bug_scan" | "socratic_hint" | "run_polyglot"
    ) => {
      if (!activeFile) return;
      const el = editorRef.current;
      const selectedCode =
        el && el.selectionEnd > el.selectionStart
          ? el.value.slice(el.selectionStart, el.selectionEnd)
          : "";

      setCopilotLoading(true);
      setSuggestedCode("");
      if (mode !== "bug_scan" && mode !== "run_polyglot") {
        setRightOpen(true);
        setRightTab("copilot");
      }
      const titles: Record<typeof mode, string> = {
        explain: "Giải thích Logic Code",
        refactor: "Tối ưu hóa (Clean Code)",
        unit_test: "Bộ Unit Test tự động",
        bug_scan: "Smart Bug & Security Scan",
        socratic_hint: "Gia sư Socratic (Gợi ý từng bước)",
        run_polyglot: `Chạy ảo (${activeFile.language.toUpperCase()})`,
      };
      setCopilotTitle(titles[mode]);

      try {
        const payload =
          mode === "socratic_hint"
            ? {
                mode,
                fileName: `${activeChallenge.id}.js`,
                language: "javascript",
                code: challengeCodes[activeChallenge.id] || activeChallenge.starterCode,
                challengePrompt: activeChallenge.description,
                testOutput: JSON.stringify(challengeResult || "Chưa chạy test"),
              }
            : {
                mode,
                fileName: activeFile.name,
                language: activeFile.language,
                code: activeFile.content,
                selectedCode,
                workspaceFiles: multiFileCtx
                  ? files.map((f) => ({ name: f.name, content: f.content }))
                  : [],
              };

        const res = await fetch("/api/ide/copilot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          error?: string;
          text?: string;
          summary?: string;
          suggestedCode?: string;
          findings?: IdeBugFinding[];
          fixedCode?: string;
          latencyMs?: number;
        };
        if (!res.ok) throw new Error(data.error || "Không thể gọi AI Copilot.");

        if (mode === "bug_scan") {
          const findings = Array.isArray(data.findings) ? data.findings : [];
          setAiBugs(findings);
          setBugsOpen(true);
          if (data.fixedCode && data.fixedCode.trim()) {
            const fenceLang = activeFile.language || "javascript";
            setRightOpen(true);
            setRightTab("copilot");
            setSuggestedCode(data.fixedCode);
            setCopilotOutput(
              `${data.summary || `Đã phát hiện ${findings.length} lưu ý trong \`${activeFile.name}\`.`}\n\n\`\`\`${fenceLang}\n${data.fixedCode.trimEnd()}\n\`\`\``
            );
          }
          flashStatus(
            data.summary ||
              `Đã quét xong: ${findings.length} lưu ý (${data.latencyMs || 0}ms)`
          );
        } else if (mode === "run_polyglot") {
          setRightOpen(true);
          setRightTab("console");
          pushLog("log", `[${activeFile.name} · Trace]\n${data.text || ""}`);
        } else {
          setCopilotOutput(data.text || "");
          if (data.suggestedCode) setSuggestedCode(data.suggestedCode);
          flashStatus(`AI Copilot xong trong ${((data.latencyMs || 0) / 1000).toFixed(1)}s`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setCopilotOutput(`Lỗi: ${msg}`);
        flashStatus(msg);
      } finally {
        setCopilotLoading(false);
      }
    },
    [activeFile, multiFileCtx, files, activeChallenge, challengeCodes, challengeResult, flashStatus, pushLog]
  );

  // ---------------- YOUCODE AUTO-FIX & CUSTOM FALLBACK ----------------
  const runCodeFix = useCallback(
    async (
      blockKey: string,
      reportedCode: string,
      language: string,
      mode: "auto_fix" | "custom_fix",
      customNote?: string
    ) => {
      const existing = fixThreads[blockKey];
      const currentReports = existing?.reportCount ?? 0;
      if (mode === "auto_fix" && currentReports >= YOUCODE_MAX_REPORTS) {
        flashStatus(`Đã đạt giới hạn ${YOUCODE_MAX_REPORTS} lần báo cáo cho khung code này.`);
        return;
      }

      const nextAttempt = Math.min(YOUCODE_MAX_REPORTS, currentReports + 1);
      lastFixActionRef.current[blockKey] = {
        mode,
        code: reportedCode,
        language,
        customNote,
      };
      setFixingKeys((prev) => ({ ...prev, [blockKey]: true }));
      setFixErrors((prev) => {
        const next = { ...prev };
        delete next[blockKey];
        return next;
      });

      try {
        const previousAttempts = (existing?.revisions ?? [])
          .slice(-3)
          .map((r) => ({
            version: r.version,
            code: r.code.slice(0, 2500),
            summary: r.summary.slice(0, 300),
          }));

        const res = await fetch("/api/ide/copilot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode,
            fileName: activeFile?.name || `snippet.${language || "js"}`,
            language: language || activeFile?.language || "javascript",
            code: reportedCode,
            customInstruction: customNote || "",
            attemptNumber: nextAttempt,
            previousAttempts,
            workspaceFiles: multiFileCtx
              ? files.map((f) => ({ name: f.name, content: f.content }))
              : [],
          }),
        });

        const data = (await res.json()) as {
          error?: string;
          summary?: string;
          fixedCode?: string;
          modelUsed?: string;
          latencyMs?: number;
        };
        if (!res.ok || !data.fixedCode) {
          throw new Error(data.error || "Chưa tạo được bản sửa lỗi. Vui lòng thử lại.");
        }

        const revNumber = (existing?.revisions.length ?? 0) + 1;
        const newRevision: YouCodeFixRevision = {
          version: revNumber,
          code: data.fixedCode,
          language: language || activeFile?.language || "javascript",
          summary: data.summary || "Đã phân tích lại và đưa ra phiên bản code mới.",
          trigger: mode,
          customNote: mode === "custom_fix" ? customNote : undefined,
          modelUsed: data.modelUsed,
          latencyMs: data.latencyMs,
          createdAtMs: Date.now(),
        };

        setFixThreads((prev) => {
          const cur = prev[blockKey] ?? {
            sourceKey: blockKey,
            reportCount: 0,
            revisions: [],
          };
          const updatedCount =
            mode === "auto_fix"
              ? Math.min(YOUCODE_MAX_REPORTS, cur.reportCount + 1)
              : cur.reportCount;
          return {
            ...prev,
            [blockKey]: {
              sourceKey: blockKey,
              reportCount: updatedCount,
              revisions: [...cur.revisions, newRevision],
            },
          };
        });

        if (mode === "custom_fix") {
          setFixDrafts((prev) => ({ ...prev, [blockKey]: "" }));
          flashStatus(`Đã tạo Phiên bản #${revNumber} theo yêu cầu tùy chỉnh.`);
        } else {
          flashStatus(`AI Auto-Fix đã tạo Phiên bản #${revNumber} (${nextAttempt}/${YOUCODE_MAX_REPORTS}).`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setFixErrors((prev) => ({ ...prev, [blockKey]: msg }));
        flashStatus(msg);
      } finally {
        setFixingKeys((prev) => ({ ...prev, [blockKey]: false }));
      }
    },
    [activeFile, files, fixThreads, multiFileCtx, flashStatus]
  );

  const renderYouCodeFooter = useCallback(
    (info: CodeBlockFooterInfo) => {
      const { blockKey, code, language } = info;
      return (
        <YouCodeGuard
          blockKey={blockKey}
          sourceCode={code}
          language={language}
          thread={fixThreads[blockKey]}
          isFixing={Boolean(fixingKeys[blockKey])}
          error={fixErrors[blockKey] || null}
          draft={fixDrafts[blockKey] || ""}
          isDark={isDark}
          accentHex={accentHex}
          onDraftChange={(val) =>
            setFixDrafts((prev) => ({ ...prev, [blockKey]: val }))
          }
          onReportBug={(reportedCode) =>
            void runCodeFix(blockKey, reportedCode, language, "auto_fix")
          }
          onSubmitCustomFix={(latestCode, note) =>
            void runCodeFix(blockKey, latestCode, language, "custom_fix", note)
          }
          onApplyCode={(nextCode, label) => {
            if (!activeFile) return;
            updateFileContent(activeFile.name, nextCode);
            setSuggestedCode(nextCode);
            flashStatus(`Đã áp dụng ${label} vào ${activeFile.name}.`);
          }}
          onResetThread={() => {
            setFixThreads((prev) => {
              const next = { ...prev };
              delete next[blockKey];
              return next;
            });
            setFixErrors((prev) => {
              const next = { ...prev };
              delete next[blockKey];
              return next;
            });
            setFixDrafts((prev) => {
              const next = { ...prev };
              delete next[blockKey];
              return next;
            });
            flashStatus("Đã đặt lại chuỗi báo cáo lỗi.");
          }}
          onRetryLast={() => {
            const last = lastFixActionRef.current[blockKey];
            if (!last) return;
            void runCodeFix(blockKey, last.code, last.language, last.mode, last.customNote);
          }}
        />
      );
    },
    [
      accentHex,
      activeFile,
      fixDrafts,
      fixErrors,
      fixThreads,
      fixingKeys,
      flashStatus,
      isDark,
      runCodeFix,
      updateFileContent,
    ]
  );

  // ---------------- RUN ACTIVE FILE ----------------
  const handleRunActive = useCallback(() => {
    if (!activeFile) return;
    if (activeFile.language === "html" || activeFile.language === "css" || activeFile.language === "javascript") {
      setPreviewSrcDoc(buildBundledHtmlPreview(files));
      setPreviewTick((t) => t + 1);
      setRightOpen(true);
      setRightTab("preview");
      pushLog("info", `Đã chạy & tải lại Preview (${activeFile.name}).`);
    } else if (activeFile.language === "sql") {
      setSidebarTab("db");
      setSqlInput(activeFile.content);
      executeSql(activeFile.content);
    } else {
      callCopilot("run_polyglot");
    }
  }, [activeFile, files, callCopilot, pushLog]);

  // ---------------- ONE-CLICK DEPLOY PACKAGE (.zip ready for Vercel / Netlify / GH Pages) ----------------
  const handleDeployExport = async (mode: "zip" | "html") => {
    const bundled = buildBundledHtmlPreview(files);
    if (mode === "html") {
      const blob = new Blob([bundled], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "one-gpt-mini-app.html";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      flashStatus("Đã xuất tệp one-gpt-mini-app.html độc lập.");
      return;
    }

    const zip = new JSZip();
    for (const f of files) {
      zip.file(f.name, f.content);
    }
    zip.file(
      "vercel.json",
      JSON.stringify({ cleanUrls: true, trailingSlash: false }, null, 2)
    );
    zip.file(
      "netlify.toml",
      `[build]\n  publish = "."\n\n[[redirects]]\n  from = "/*"\n  to = "/index.html"\n  status = 200\n`
    );
    zip.file(
      "README.md",
      `# One GPT Mini App\n\n## Triển khai 1 lệnh\n- Vercel: \`npx vercel --prod\`\n- Netlify: \`npx netlify-cli deploy --prod --dir=.\`\n- GitHub Pages: đẩy lên nhánh \`main\` và bật Pages.\n`
    );
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "one-gpt-deploy-kit.zip";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    flashStatus("Đã đóng gói deploy-kit.zip (sẵn sàng cho Vercel / Netlify / GitHub Pages).");
  };

  // Global IDE keybindings (VS Code / Vim / Emacs)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        callCopilot("explain");
      } else if (mod && e.key === "Enter") {
        e.preventDefault();
        handleRunActive();
      } else if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleCommit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [callCopilot, handleRunActive, handleCommit]);

  const handleCreateFile = () => {
    const raw = newFileName.trim().replace(/[\\/]/g, "");
    if (!raw) return;
    if (files.some((f) => f.name === raw)) {
      flashStatus(`File "${raw}" đã tồn tại.`);
      return;
    }
    const created: IdeFile = {
      name: raw,
      language: detectLanguageFromFile(raw),
      content: `// ${raw} — tạo từ One GPT Code IDE\n`,
    };
    setFiles((prev) => [...prev, created]);
    setActiveFileName(raw);
    setNewFileName("");
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "file:create", name: raw, content: created.content }));
    }
  };

  const handleDeleteFile = (name: string) => {
    if (files.length <= 1) return;
    setFiles((prev) => prev.filter((f) => f.name !== name));
    if (activeFileName === name) {
      const fallback = files.find((f) => f.name !== name);
      if (fallback) setActiveFileName(fallback.name);
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "file:delete", name }));
    }
  };

  // Surface color palette driven by Smart Theme
  const bgShell = isDark ? "bg-[#0B1120] text-slate-100" : "bg-[#F8FAFC] text-[#0F172A]";
  const bgPanel = isDark ? "bg-[#0F172A] border-slate-800" : "bg-white border-[#E2E8F0]";
  const bgSub = isDark ? "bg-[#111827] border-slate-800" : "bg-[#F1F5F9] border-[#E2E8F0]";
  const textMuted = isDark ? "text-slate-400" : "text-[#64748B]";

  const activeFileComments = useMemo(
    () => comments.filter((c) => c.fileName === activeFile?.name),
    [comments, activeFile]
  );
  const currentDbTableObj = useMemo(
    () => dbTables.find((t) => t.name === activeDbTable) || dbTables[0],
    [dbTables, activeDbTable]
  );
  const lineCount = (activeFile?.content || "").split("\n").length;

  return (
    <div className={`flex h-full min-h-0 flex-1 flex-col overflow-hidden ${bgShell}`}>
      {/* Top IDE Action Bar */}
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 ${bgPanel}`}>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1.5 pr-2">
            <Code2 className="h-4 w-4" style={{ color: accentHex }} />
            <span className="font-display text-xs font-bold tracking-tight">
              One GPT Code IDE
            </span>
          </div>

          <button
            type="button"
            onClick={handleRunActive}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] font-semibold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: accentHex }}
            title="Chạy code (Ctrl+Enter)"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Chạy</span>
          </button>

          <button
            type="button"
            onClick={() => callCopilot("explain")}
            disabled={copilotLoading}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${bgSub}`}
            title="Giải thích đoạn bôi đen hoặc toàn file (Ctrl+K)"
          >
            <Sparkles className="h-3.5 w-3.5 text-sky-400" />
            <span>Giải thích</span>
          </button>
          <button
            type="button"
            onClick={() => callCopilot("refactor")}
            disabled={copilotLoading}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${bgSub}`}
          >
            <Wand2 className="h-3.5 w-3.5 text-violet-400" />
            <span>Tối ưu</span>
          </button>
          <button
            type="button"
            onClick={() => callCopilot("unit_test")}
            disabled={copilotLoading}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${bgSub}`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>Unit Test</span>
          </button>
          <button
            type="button"
            onClick={() => callCopilot("bug_scan")}
            disabled={copilotLoading}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${bgSub}`}
          >
            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
            <span>Quét lỗi ({allBugs.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleDeployExport("zip")}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
            title="Đóng gói sẵn sàng triển khai Vercel / Netlify / GitHub Pages"
          >
            <Rocket className="h-3.5 w-3.5" />
            <span>Deploy ZIP</span>
          </button>
          <button
            type="button"
            onClick={() => handleDeployExport("html")}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${bgSub}`}
            title="Tải file HTML độc lập"
          >
            <Download className="h-3.5 w-3.5" />
            <span>HTML</span>
          </button>
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            className={`rounded-lg border px-2 py-1 text-[11px] font-medium ${bgSub}`}
          >
            {rightOpen ? "Ẩn Preview" : "Hiện Preview"}
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            className={`rounded-lg border p-1.5 ${bgSub}`}
            title="Giao diện & phím tắt"
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Personalization Bar (Smart Themes + Accent + Keybindings) */}
      {settingsOpen && (
        <div className={`flex flex-wrap items-center justify-between gap-3 border-b px-3.5 py-2 text-xs ${bgSub}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">Chủ đề thông minh:</span>
            {(["dark", "light", "auto"] as IdeThemeMode[]).map((tm) => (
              <button
                key={tm}
                type="button"
                onClick={() => setThemeMode(tm)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                  themeMode === tm ? "text-white" : isDark ? "bg-slate-800 text-slate-300" : "bg-white text-slate-700"
                }`}
                style={themeMode === tm ? { backgroundColor: accentHex } : undefined}
              >
                {tm === "dark" ? <Moon className="h-3 w-3" /> : tm === "light" ? <Sun className="h-3 w-3" /> : null}
                {tm === "dark" ? "Tối" : tm === "light" ? "Sáng" : "Tự động theo giờ"}
              </button>
            ))}
            <span className="ml-2 font-semibold">Màu nhấn:</span>
            {(Object.keys(IDE_ACCENT_HEX) as IdeAccent[]).map((ac) => (
              <button
                key={ac}
                type="button"
                onClick={() => setAccent(ac)}
                className={`h-4 w-4 rounded-full border-2 ${accent === ac ? "border-white ring-1 ring-slate-400" : "border-transparent"}`}
                style={{ backgroundColor: IDE_ACCENT_HEX[ac] }}
                title={ac}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold">Phím tắt:</span>
            {(["vscode", "vim", "emacs"] as IdeKeymap[]).map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => setKeymap(km)}
                className={`rounded-md px-2 py-1 text-[11px] font-medium uppercase ${
                  keymap === km ? "text-white" : isDark ? "bg-slate-800 text-slate-300" : "bg-white text-slate-700"
                }`}
                style={keymap === km ? { backgroundColor: accentHex } : undefined}
              >
                {km}
              </button>
            ))}
            <span className={`hidden text-[11px] lg:inline ${textMuted}`}>
              Ctrl+K (AI) · Ctrl+Enter (Chạy) · Ctrl+S (Commit)
            </span>
          </div>
        </div>
      )}

      {/* Status notification */}
      {statusMsg && (
        <div
          className="flex items-center justify-between px-3.5 py-1 text-[11.5px] font-medium text-white"
          style={{ backgroundColor: accentHex }}
        >
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main 3-Column IDE Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Far-Left Activity Rail */}
        <div className={`flex w-11 shrink-0 flex-col items-center gap-1 border-r py-2 ${bgPanel}`}>
          {(
            [
              ["files", "Thư mục", FileCode2],
              ["git", "Git", GitBranch],
              ["collab", "Live Share", Users],
              ["challenges", "Thử thách", Trophy],
              ["api", "API Tester", Globe],
              ["db", "Database", Database],
            ] as Array<[SidebarTab, string, React.FC<{ className?: string }>]>
          ).map(([id, label, Icon]) => {
            const active = sidebarTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSidebarTab(id)}
                title={label}
                className={`relative flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                  active
                    ? isDark
                      ? "bg-slate-800 text-white"
                      : "bg-[#EFF6FF] text-[#1D4ED8]"
                    : textMuted
                }`}
                style={active ? { color: accentHex } : undefined}
              >
                <Icon className="h-4 w-4" />
                {id === "collab" && collabConnected && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-emerald-400" />
                )}
              </button>
            );
          })}
        </div>

        {/* Left Collapsible Tool Sidebar */}
        <div className={`hidden w-64 shrink-0 flex-col border-r md:flex ${bgPanel}`}>
          <div className="flex-1 overflow-y-auto p-3 text-xs">
            {/* FILES TAB */}
            {sidebarTab === "files" && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                    Workspace ({files.length})
                  </span>
                </div>
                <div className="space-y-1">
                  {files.map((f) => {
                    const active = f.name === activeFile?.name;
                    const dirty = latestCommit && latestCommit.files[f.name] !== f.content;
                    return (
                      <div
                        key={f.name}
                        className={`group flex items-center justify-between rounded-lg px-2 py-1.5 text-[12px] ${
                          active
                            ? isDark
                              ? "bg-slate-800 font-semibold text-white"
                              : "bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                            : isDark
                              ? "hover:bg-slate-800/60"
                              : "hover:bg-[#F1F5F9]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveFileName(f.name)}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                        >
                          <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-70" />
                          <span className="truncate">{f.name}</span>
                          {dirty && (
                            <span className="text-[10px] font-bold text-amber-400" title="Chưa commit">
                              M
                            </span>
                          )}
                        </button>
                        {files.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteFile(f.name)}
                            className="hidden opacity-60 hover:text-rose-400 group-hover:block"
                            title="Xóa file"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCreateFile();
                  }}
                  className="flex gap-1 pt-1"
                >
                  <input
                    type="text"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="vd: utils.js, test.py"
                    className={`min-w-0 flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none ${bgSub}`}
                  />
                  <button
                    type="submit"
                    className="rounded-lg px-2 py-1 text-white"
                    style={{ backgroundColor: accentHex }}
                    title="Tạo file mới"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </form>

                <label className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-[11px] ${bgSub}`}>
                  <input
                    type="checkbox"
                    checked={multiFileCtx}
                    onChange={(e) => setMultiFileCtx(e.target.checked)}
                    className="accent-blue-500"
                  />
                  <span>AI đọc toàn bộ cây thư mục (Multi-File Context)</span>
                </label>
              </div>
            )}

            {/* VISUAL GIT TAB */}
            {sidebarTab === "git" && (
              <div className="space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                  Visual Git · {currentBranch}
                </div>
                <div className="flex flex-wrap gap-1">
                  {branches.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setCurrentBranch(b)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        currentBranch === b ? "text-white" : isDark ? "bg-slate-800" : "bg-[#F1F5F9]"
                      }`}
                      style={currentBranch === b ? { backgroundColor: accentHex } : undefined}
                    >
                      {b}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const nb = newBranchName.trim().replace(/\s+/g, "-");
                    if (!nb || branches.includes(nb)) return;
                    setBranches((p) => [...p, nb]);
                    setCurrentBranch(nb);
                    setNewBranchName("");
                  }}
                  className="flex gap-1"
                >
                  <input
                    type="text"
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    placeholder="Nhánh mới (vd: feat/ui)"
                    className={`min-w-0 flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none ${bgSub}`}
                  />
                  <button type="submit" className={`rounded-lg border px-2 py-1 text-[11px] ${bgSub}`}>
                    Tạo
                  </button>
                </form>

                <div className={`rounded-lg border p-2 text-[11px] ${bgSub}`}>
                  <div className="font-semibold">
                    Thay đổi chưa commit ({changedFileNames.length})
                  </div>
                  {changedFileNames.length === 0 ? (
                    <div className={`mt-1 ${textMuted}`}>Working tree sạch.</div>
                  ) : (
                    <ul className="mt-1 space-y-0.5 text-amber-400">
                      {changedFileNames.map((n) => (
                        <li key={n}>• {n}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCommit();
                  }}
                  className="space-y-1.5"
                >
                  <input
                    type="text"
                    value={commitMsg}
                    onChange={(e) => setCommitMsg(e.target.value)}
                    placeholder="Nội dung commit..."
                    className={`w-full rounded-lg border px-2 py-1.5 text-[11px] outline-none ${bgSub}`}
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="submit"
                      className="flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-white"
                      style={{ backgroundColor: accentHex }}
                    >
                      <GitCommit className="h-3.5 w-3.5" />
                      Commit
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDiff((v) => !v)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${bgSub}`}
                    >
                      {showDiff ? "Ẩn Diff" : "Diff"}
                    </button>
                  </div>
                </form>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold opacity-75">Lịch sử commit</div>
                  {commits.slice(0, 6).map((c) => (
                    <div key={c.id} className={`rounded-lg border p-2 text-[11px] ${bgSub}`}>
                      <div className="font-medium">{c.message}</div>
                      <div className={`mt-0.5 flex items-center justify-between ${textMuted}`}>
                        <span>{c.branch}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setFiles(
                              Object.entries(c.files).map(([name, content]) => ({
                                name,
                                language: detectLanguageFromFile(name),
                                content,
                              }))
                            );
                            flashStatus(`Đã khôi phục commit "${c.message}"`);
                          }}
                          className="text-sky-400 hover:underline"
                        >
                          Khôi phục
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* LIVE COLLABORATION TAB */}
            {sidebarTab === "collab" && (
              <div className="space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                  Live Share (WebSocket)
                </div>
                <input
                  type="text"
                  value={collabName}
                  onChange={(e) => setCollabName(e.target.value)}
                  placeholder="Tên của bạn"
                  className={`w-full rounded-lg border px-2 py-1.5 text-[11px] outline-none ${bgSub}`}
                />
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={roomId}
                    onChange={(e) => setRoomId(e.target.value)}
                    placeholder="Mã phòng"
                    className={`min-w-0 flex-1 rounded-lg border px-2 py-1.5 text-[11px] outline-none ${bgSub}`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(roomId);
                      flashStatus("Đã sao chép mã phòng Live Share.");
                    }}
                    className={`rounded-lg border px-2 ${bgSub}`}
                    title="Sao chép mã phòng"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
                {collabConnected ? (
                  <button
                    type="button"
                    onClick={disconnectLiveShare}
                    className="w-full rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white"
                  >
                    Rời phòng ({collabUsers.length} đang online)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={connectLiveShare}
                    className="w-full rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: accentHex }}
                  >
                    Kết nối đồng bộ thời gian thực
                  </button>
                )}

                {collabUsers.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold opacity-75">Đang trong phiên</div>
                    <div className="flex flex-wrap gap-1">
                      {collabUsers.map((u) => (
                        <span
                          key={u.id}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-white"
                          style={{ backgroundColor: u.color }}
                        >
                          {u.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 pt-2">
                  <div className="text-[11px] font-semibold opacity-75">
                    Bình luận theo dòng ({activeFileComments.length})
                  </div>
                  <p className={`text-[11px] ${textMuted}`}>
                    Bấm vào số dòng bên trái trình soạn thảo để ghim bình luận cho mentor/nhóm.
                  </p>
                  {activeFileComments.map((c) => (
                    <div
                      key={c.id}
                      className={`rounded-lg border p-2 text-[11px] ${c.resolved ? "opacity-60" : ""} ${bgSub}`}
                    >
                      <div className="flex items-center justify-between gap-1 font-semibold">
                        <span style={{ color: c.color }}>
                          {c.author} · Dòng {c.line}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const next = !c.resolved;
                              if (wsRef.current?.readyState === WebSocket.OPEN) {
                                wsRef.current.send(
                                  JSON.stringify({ type: "comment:resolve", id: c.id, resolved: next })
                                );
                              } else {
                                setComments((p) =>
                                  p.map((x) => (x.id === c.id ? { ...x, resolved: next } : x))
                                );
                              }
                            }}
                            className="text-emerald-400"
                            title="Đánh dấu xong"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (wsRef.current?.readyState === WebSocket.OPEN) {
                                wsRef.current.send(JSON.stringify({ type: "comment:delete", id: c.id }));
                              } else {
                                setComments((p) => p.filter((x) => x.id !== c.id));
                              }
                            }}
                            className="text-rose-400"
                            title="Xóa"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-1">{c.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CHALLENGES & SOCRATIC TUTOR TAB */}
            {sidebarTab === "challenges" && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                    Thử thách &amp; XP
                  </span>
                  <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-400">
                    {gamify.xp} XP · {gamify.solved.length}/{IDE_CHALLENGES.length}
                  </span>
                </div>
                <div className="space-y-1">
                  {IDE_CHALLENGES.map((c) => {
                    const done = gamify.solved.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setActiveChallengeId(c.id);
                          setChallengeResult(null);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg border px-2 py-1.5 text-left text-[11px] ${
                          activeChallengeId === c.id ? "border-blue-500 bg-blue-500/15" : bgSub
                        }`}
                      >
                        <span className="truncate font-medium">
                          {done ? "✓ " : ""}
                          {c.title}
                        </span>
                        <span className="shrink-0 text-[10px] opacity-75">+{c.xp}</span>
                      </button>
                    );
                  })}
                </div>
                <div className={`rounded-lg border p-2 text-[11px] ${bgSub}`}>
                  <div className="font-semibold">{activeChallenge.title}</div>
                  <p className={`mt-1 ${textMuted}`}>{activeChallenge.description}</p>
                </div>
                <textarea
                  value={challengeCodes[activeChallenge.id] || ""}
                  onChange={(e) =>
                    setChallengeCodes((p) => ({ ...p, [activeChallenge.id]: e.target.value }))
                  }
                  rows={8}
                  spellCheck={false}
                  className={`w-full rounded-lg border p-2 font-mono text-[11px] outline-none ${bgSub}`}
                />
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={runChallengeTests}
                    className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2 py-1.5 text-[11px] font-semibold text-white"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    Chấm điểm
                  </button>
                  <button
                    type="button"
                    onClick={() => callCopilot("socratic_hint")}
                    disabled={copilotLoading}
                    className="flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: accentHex }}
                  >
                    <Sparkles className="h-3 w-3" />
                    Gợi ý AI
                  </button>
                </div>
                {challengeResult && (
                  <div className={`space-y-1 rounded-lg border p-2 text-[11px] ${bgSub}`}>
                    <div className="font-bold">
                      Kết quả: {challengeResult.passed}/{challengeResult.total} test đạt
                    </div>
                    {challengeResult.results.map((r, i) => (
                      <div key={i} className={r.ok ? "text-emerald-400" : "text-rose-400"}>
                        {r.ok ? "✓" : "✗"} {r.label} → {r.actual}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* API TESTER TAB */}
            {sidebarTab === "api" && (
              <div className="space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                  API Tester (Postman)
                </div>
                <div className="flex gap-1">
                  <select
                    value={apiMethod}
                    onChange={(e) => setApiMethod(e.target.value as typeof apiMethod)}
                    className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-bold outline-none ${bgSub}`}
                  >
                    <option>GET</option>
                    <option>POST</option>
                    <option>PUT</option>
                    <option>DELETE</option>
                  </select>
                  <input
                    type="text"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    className={`min-w-0 flex-1 rounded-lg border px-2 py-1.5 font-mono text-[11px] outline-none ${bgSub}`}
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {["/api/health", "/api/blueprint", "/api/playbooks"].map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => {
                        setApiMethod("GET");
                        setApiUrl(u);
                      }}
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${bgSub}`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
                <div>
                  <div className="mb-1 text-[10.5px] font-semibold opacity-75">Headers (JSON)</div>
                  <textarea
                    value={apiHeadersText}
                    onChange={(e) => setApiHeadersText(e.target.value)}
                    rows={2}
                    className={`w-full rounded-lg border p-1.5 font-mono text-[10.5px] outline-none ${bgSub}`}
                  />
                </div>
                {(apiMethod === "POST" || apiMethod === "PUT") && (
                  <div>
                    <div className="mb-1 text-[10.5px] font-semibold opacity-75">Body (JSON)</div>
                    <textarea
                      value={apiBodyText}
                      onChange={(e) => setApiBodyText(e.target.value)}
                      rows={3}
                      className={`w-full rounded-lg border p-1.5 font-mono text-[10.5px] outline-none ${bgSub}`}
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleSendApiRequest}
                  disabled={apiLoading}
                  className="flex w-full items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white"
                  style={{ backgroundColor: accentHex }}
                >
                  <Send className="h-3.5 w-3.5" />
                  {apiLoading ? "Đang gửi..." : "Gửi Request"}
                </button>
                {apiResponse && (
                  <div className={`rounded-lg border p-2 text-[11px] ${bgSub}`}>
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={`font-bold ${
                          apiResponse.status >= 200 && apiResponse.status < 300
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }`}
                      >
                        HTTP {apiResponse.status} · {apiResponse.latencyMs}ms
                      </span>
                      <button
                        type="button"
                        onClick={() => setApiViewMode((m) => (m === "pretty" ? "tree" : "pretty"))}
                        className="text-[10px] text-sky-400 hover:underline"
                      >
                        {apiViewMode === "pretty" ? "Xem Tree" : "Xem JSON"}
                      </button>
                    </div>
                    <div className="max-h-56 overflow-auto font-mono text-[10.5px]">
                      {apiViewMode === "tree" ? (
                        <JsonTreeNode data={apiResponse.body} />
                      ) : (
                        <pre className="whitespace-pre-wrap break-all">{apiResponse.raw}</pre>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* DATABASE VIEWER TAB */}
            {sidebarTab === "db" && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                    SQL Viewer
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDbTables(INITIAL_DB_TABLES);
                      setSqlResult(null);
                      flashStatus("Đã đặt lại cơ sở dữ liệu mẫu.");
                    }}
                    className="text-[10px] text-sky-400 hover:underline"
                  >
                    Đặt lại
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {dbTables.map((t) => (
                    <button
                      key={t.name}
                      type="button"
                      onClick={() => {
                        setActiveDbTable(t.name);
                        setSqlInput(`SELECT * FROM ${t.name} LIMIT 20;`);
                      }}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                        activeDbTable === t.name ? "text-white" : isDark ? "bg-slate-800" : "bg-[#F1F5F9]"
                      }`}
                      style={activeDbTable === t.name ? { backgroundColor: accentHex } : undefined}
                    >
                      {t.name} ({t.rows.length})
                    </button>
                  ))}
                </div>
                <textarea
                  value={sqlInput}
                  onChange={(e) => setSqlInput(e.target.value)}
                  rows={3}
                  spellCheck={false}
                  className={`w-full rounded-lg border p-2 font-mono text-[10.5px] outline-none ${bgSub}`}
                />
                <button
                  type="button"
                  onClick={() => executeSql()}
                  className="flex w-full items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-white"
                  style={{ backgroundColor: accentHex }}
                >
                  <Play className="h-3 w-3 fill-current" />
                  Chạy SQL
                </button>
                {sqlResult && (
                  <div className="text-[10.5px] text-emerald-400">{sqlResult.message}</div>
                )}
                {(() => {
                  const viewCols =
                    sqlResult && sqlResult.columns.length > 0
                      ? sqlResult.columns
                      : currentDbTableObj?.columns || [];
                  const viewRows =
                    sqlResult && sqlResult.columns.length > 0
                      ? sqlResult.rows
                      : currentDbTableObj?.rows || [];
                  return (
                    <div className={`max-h-56 overflow-auto rounded-lg border ${bgSub}`}>
                      <table className="w-full border-collapse text-left text-[10px]">
                        <thead>
                          <tr>
                            {viewCols.map((c) => (
                              <th key={c} className="border-b border-slate-700/60 px-1.5 py-1 font-bold">
                                {c}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {viewRows.map((r, ri) => (
                            <tr key={ri} className="border-b border-slate-800/40">
                              {viewCols.map((c) => (
                                <td key={c} className="px-1.5 py-1 whitespace-nowrap">
                                  {String(r[c] ?? "")}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </div>

        {/* CENTER: Code Editor + File Tabs + Line Numbers + Diff + Bug Banner */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Open File Tabs */}
          <div className={`flex items-center gap-1 overflow-x-auto border-b px-2 py-1 ${bgSub}`}>
            {files.map((f) => (
              <button
                key={f.name}
                type="button"
                onClick={() => {
                  setActiveFileName(f.name);
                  setAiBugs([]);
                }}
                className={`shrink-0 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                  f.name === activeFile?.name
                    ? isDark
                      ? "bg-[#0F172A] text-white border border-slate-700"
                      : "bg-white text-[#0F172A] border border-[#CBD5E1]"
                    : textMuted
                }`}
              >
                {f.name}
              </button>
            ))}
          </div>

          {/* Line Comment Popover */}
          {commentLine !== null && (
            <div className={`flex items-center gap-2 border-b px-3 py-1.5 text-xs ${bgSub}`}>
              <MessageSquarePlus className="h-3.5 w-3.5 text-sky-400" />
              <span className="font-semibold">Dòng {commentLine}:</span>
              <input
                type="text"
                autoFocus
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddComment();
                  if (e.key === "Escape") setCommentLine(null);
                }}
                placeholder="Ghi chú/phản hồi cho dòng code này..."
                className={`flex-1 rounded border px-2 py-1 text-xs outline-none ${bgPanel}`}
              />
              <button
                type="button"
                onClick={handleAddComment}
                className="rounded px-2.5 py-1 text-[11px] font-semibold text-white"
                style={{ backgroundColor: accentHex }}
              >
                Ghim
              </button>
              <button type="button" onClick={() => setCommentLine(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Main Code Area or Diff View */}
          {showDiff && sidebarTab === "git" ? (
            <div className={`flex-1 overflow-auto p-3 font-mono text-[12px] leading-6 ${bgShell}`}>
              <div className="mb-2 flex items-center justify-between text-xs font-sans">
                <span className="font-bold">
                  Visual Diff: {activeFile?.name} (so với commit mới nhất)
                </span>
                <button
                  type="button"
                  onClick={() => setShowDiff(false)}
                  className="text-sky-400 hover:underline"
                >
                  Đóng Diff
                </button>
              </div>
              {activeDiff.map((dl, idx) => (
                <div
                  key={idx}
                  className={`flex gap-3 px-2 ${
                    dl.type === "add"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : dl.type === "remove"
                        ? "bg-rose-500/15 text-rose-300 line-through"
                        : textMuted
                  }`}
                >
                  <span className="w-6 shrink-0 select-none text-right opacity-60">
                    {dl.type === "add" ? "+" : dl.type === "remove" ? "-" : dl.newLine}
                  </span>
                  <span className="whitespace-pre">{dl.text}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="relative flex min-h-0 flex-1 overflow-hidden font-mono text-[13px] leading-[1.65]">
              {/* Clickable line gutter for Line Comments */}
              <div
                className={`w-12 shrink-0 select-none overflow-hidden border-r py-3 pr-2 text-right text-[11.5px] leading-[1.65] ${bgSub} ${textMuted}`}
              >
                {Array.from({ length: Math.max(lineCount, 24) }, (_, idx) => {
                  const ln = idx + 1;
                  const hasCmt = activeFileComments.some((c) => c.line === ln && !c.resolved);
                  const hasBug = allBugs.some((b) => b.line === ln);
                  return (
                    <button
                      key={ln}
                      type="button"
                      onClick={() => setCommentLine(ln)}
                      title={`Ghim bình luận dòng ${ln}`}
                      className={`block w-full text-right hover:text-sky-400 ${
                        hasBug
                          ? "font-bold text-rose-400"
                          : hasCmt
                            ? "font-bold text-sky-400"
                            : ""
                      }`}
                    >
                      {hasCmt ? "●" : hasBug ? "!" : ""} {ln}
                    </button>
                  );
                })}
              </div>

              <textarea
                ref={editorRef}
                value={activeFile?.content || ""}
                onChange={(e) => {
                  if (activeFile) updateFileContent(activeFile.name, e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Tab") {
                    e.preventDefault();
                    const el = e.currentTarget;
                    const s = el.selectionStart;
                    const en = el.selectionEnd;
                    const next = el.value.slice(0, s) + "  " + el.value.slice(en);
                    if (activeFile) updateFileContent(activeFile.name, next);
                    requestAnimationFrame(() => {
                      el.selectionStart = el.selectionEnd = s + 2;
                    });
                  }
                }}
                spellCheck={false}
                className={`flex-1 resize-none overflow-auto bg-transparent p-3 outline-none whitespace-pre ${
                  isDark ? "text-slate-100" : "text-[#0F172A]"
                }`}
              />
            </div>
          )}

          {/* Smart Bug & Security Detector Drawer */}
          {allBugs.length > 0 && bugsOpen && (
            <div className={`max-h-32 shrink-0 overflow-y-auto border-t px-3 py-2 text-xs ${bgSub}`}>
              <div className="mb-1 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 font-bold text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Smart Bug &amp; Security Detector ({allBugs.length})
                </span>
                <button type="button" onClick={() => setBugsOpen(false)}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-1">
                {allBugs.map((b, i) => (
                  <div
                    key={`${b.line}_${b.rule}_${i}`}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-md px-2 py-1 text-[11px] ${bgPanel}`}
                  >
                    <span>
                      <strong
                        className={
                          b.severity === "security" || b.severity === "error"
                            ? "text-rose-400"
                            : "text-amber-400"
                        }
                      >
                        [{b.severity.toUpperCase()} · Dòng {b.line}]
                      </strong>{" "}
                      {b.message}
                    </span>
                    {b.quickFixFullCode && activeFile && (
                      <button
                        type="button"
                        onClick={() => {
                          updateFileContent(activeFile.name, b.quickFixFullCode!);
                          setAiBugs([]);
                          flashStatus("Đã áp dụng Quick Fix 1-click.");
                        }}
                        className="rounded bg-emerald-600 px-2 py-0.5 text-[10.5px] font-semibold text-white hover:bg-emerald-700"
                      >
                        Quick Fix
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Status Footer */}
          <div className={`flex items-center justify-between border-t px-3 py-1 text-[11px] ${bgPanel} ${textMuted}`}>
            <div className="flex items-center gap-3">
              <span>{activeFile?.language.toUpperCase()}</span>
              <span>{lineCount} dòng</span>
              <span>Keymap: {keymap.toUpperCase()}</span>
            </div>
            <div className="flex items-center gap-3">
              <span>{multiFileCtx ? "AI Context: Toàn workspace" : "AI Context: 1 file"}</span>
              <span>{collabConnected ? `Live Share · ${collabUsers.length} người` : "Offline Local"}</span>
            </div>
          </div>
        </div>

        {/* RIGHT: Instant Preview / Console / AI Copilot */}
        {rightOpen && (
          <div className={`hidden w-[380px] shrink-0 flex-col border-l lg:flex ${bgPanel}`}>
            <div className={`flex items-center justify-between border-b px-2 py-1.5 ${bgSub}`}>
              <div className="flex items-center gap-1">
                {(
                  [
                    ["preview", "Preview", Globe],
                    ["console", "Console", Terminal],
                    ["copilot", "AI Copilot", Sparkles],
                  ] as Array<[RightTab, string, React.FC<{ className?: string }>]>
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRightTab(id)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
                      rightTab === id ? "text-white" : textMuted
                    }`}
                    style={rightTab === id ? { backgroundColor: accentHex } : undefined}
                  >
                    <Icon className="h-3 w-3" />
                    {label}
                  </button>
                ))}
              </div>
              {rightTab === "preview" && (
                <div className="flex items-center gap-1.5 text-[10.5px]">
                  <label className="flex cursor-pointer items-center gap-1 opacity-80">
                    <input
                      type="checkbox"
                      checked={autoReload}
                      onChange={(e) => setAutoReload(e.target.checked)}
                      className="accent-blue-500"
                    />
                    Auto
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewSrcDoc(buildBundledHtmlPreview(files));
                      setPreviewTick((t) => t + 1);
                    }}
                    title="Tải lại"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {rightTab === "preview" && (
              <iframe
                key={previewTick}
                title="One GPT Live Preview"
                sandbox="allow-scripts"
                srcDoc={previewSrcDoc}
                className="flex-1 w-full border-0 bg-white"
              />
            )}

            {rightTab === "console" && (
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className="flex-1 space-y-1.5 overflow-y-auto p-3 font-mono text-[11.5px]">
                  {consoleEntries.map((c) => (
                    <div
                      key={c.id}
                      className={`rounded-md border px-2 py-1 whitespace-pre-wrap ${bgSub} ${
                        c.level === "error"
                          ? "text-rose-400"
                          : c.level === "warn"
                            ? "text-amber-400"
                            : c.level === "info"
                              ? "text-sky-400"
                              : ""
                      }`}
                    >
                      <span className="mr-1.5 text-[10px] opacity-55">[{c.time}]</span>
                      {c.text}
                    </div>
                  ))}
                </div>
                <div className={`border-t p-2 text-right ${bgSub}`}>
                  <button
                    type="button"
                    onClick={() => setConsoleEntries([])}
                    className="text-[11px] text-sky-400 hover:underline"
                  >
                    Xóa Console
                  </button>
                </div>
              </div>
            )}

            {rightTab === "copilot" && (
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className={`flex items-center justify-between border-b px-3 py-2 text-xs font-semibold ${bgSub}`}>
                  <span>{copilotTitle}</span>
                  {suggestedCode && activeFile && (
                    <button
                      type="button"
                      onClick={() => {
                        updateFileContent(activeFile.name, suggestedCode);
                        setSuggestedCode("");
                        flashStatus(`Đã áp dụng bản tối ưu vào ${activeFile.name}.`);
                      }}
                      className="rounded-md bg-emerald-600 px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-emerald-700"
                    >
                      Áp dụng vào file
                    </button>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto p-3 text-xs leading-relaxed">
                  {copilotLoading ? (
                    <div className={textMuted}>AI Copilot đang phân tích mã nguồn &amp; workspace...</div>
                  ) : copilotOutput ? (
                    <MarkdownContent
                      content={copilotOutput}
                      renderCodeFooter={renderYouCodeFooter}
                    />
                  ) : (
                    <div className={`space-y-2 ${textMuted}`}>
                      <p>
                        Bôi đen đoạn code bất kỳ rồi bấm <strong>Giải thích (Ctrl+K)</strong>,{" "}
                        <strong>Tối ưu</strong>, <strong>Unit Test</strong> hoặc{" "}
                        <strong>Quét lỗi</strong>.
                      </p>
                      <p>
                        Mọi khung code AI trong <strong>YouCode</strong> đều đi kèm cảnh báo kiểm chứng và nút{" "}
                        <strong>Báo cáo code lỗi</strong> để kích hoạt AI Auto-Fix (tối đa {YOUCODE_MAX_REPORTS} lần), tự động mở ô nhập yêu cầu tùy chỉnh khi cần can thiệp sâu.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
