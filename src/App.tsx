import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUp,
  BookOpen,
  Box,
  Check,
  Code2,
  Copy,
  Edit3,
  FileText,
  FolderUp,
  Gamepad2,
  GraduationCap,
  Image as ImageIcon,
  Info,
  Languages,
  Link2,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  Network,
  PanelLeftClose,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  ScanSearch,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Trash2,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import {
  onAuthStateChanged,
  signOut,
  type User,
} from "firebase/auth";
import { auth } from "./lib/firebase";
import {
  addChatMessage,
  claimGuestSessionsForUser,
  createChatSession,
  deleteChatSession,
  forgetGuestSessionId,
  getCachedSessions,
  getOrCreateVisitorId,
  getStoredGuestName,
  loadMySessions,
  setCachedSessions,
  setStoredGuestName,
  subscribeSessionMessages,
  updateChatSessionMeta,
  type ChatMessage,
  type ChatSession,
  type PersonaId,
} from "./lib/chatStore";
import { minionSound } from "./lib/minionSound";
import {
  formatFileSize,
  readFilesAsAttachments,
  readFolderFilesAsBundle,
  type PendingAttachment,
} from "./lib/attachments";
import { MinionMascot, MinionWelcomeHero } from "./components/MinionMascot";
import { MarkdownContent } from "./components/MarkdownContent";
import { SmartSearchModal } from "./components/SmartSearchModal";
const TranslateStudio = lazy(() =>
  import("./components/TranslateStudio").then((m) => ({ default: m.TranslateStudio }))
);
const LanguageStudio = lazy(() =>
  import("./components/LanguageStudio").then((m) => ({ default: m.LanguageStudio }))
);
const DecisionStudio = lazy(() =>
  import("./components/DecisionStudio").then((m) => ({ default: m.DecisionStudio }))
);
const Minion3DStudio = lazy(() =>
  import("./components/Minion3DStudio").then((m) => ({ default: m.Minion3DStudio }))
);
const MinionGame = lazy(() =>
  import("./components/MinionGame").then((m) => ({ default: m.MinionGame }))
);
const IdeStudio = lazy(() =>
  import("./components/IdeStudio").then((m) => ({ default: m.IdeStudio }))
);
import { AssistantConfigModal } from "./components/AssistantConfigModal";
import { AboutMinionModal } from "./components/AboutMinionModal";
import { LoginScreen } from "./components/LoginScreen";
import {
  buildActiveConfigPayload,
  createToneRule,
  detectToneCommandFromMessage,
  loadAssistantConfig,
  saveAssistantConfig,
  type AssistantConfig,
} from "./lib/assistantConfig";
import {
  SLASH_COMMANDS,
  buildMemoryPayload,
  detectUserMood,
  loadBossMemory,
  observeBossInteraction,
  parseSlashCommand,
  saveBossMemory,
  type BossMemory,
} from "./lib/memoryStore";
import {
  loadGrowthStats,
  recordMessageSent,
  recordReplyLatency,
  type GrowthStats,
} from "./lib/growthStore";

const EMPTY_IMAGES: PendingAttachment[] = [];

function isSameDay(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

type WorkspaceView = "chat" | "translate" | "learn" | "decide" | "ide" | "3d" | "game";
type ChatTask = "general" | "image_lookup" | "dictionary";

interface ChatErrorState {
  message: string;
  retryable: boolean;
  pendingPrompt?: string;
}

function normalizeErrorState(err: unknown, pendingPrompt?: string): ChatErrorState {
  const raw = err instanceof Error ? err.message : String(err || "");
  const lower = raw.toLowerCase();
  if (
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded")
  ) {
    return {
      message:
        "Máy chủ AI dùng chung của Google vừa phản hồi quá tải tạm thời (lỗi 503 từ hệ thống đám mây, không phải do phòng chat của bạn). Bạn bấm Thử lại sau vài giây nhé!",
      retryable: true,
      pendingPrompt,
    };
  }
  if (lower.includes("429") || lower.includes("resource_exhausted")) {
    return {
      message:
        "Hệ thống đang chạm giới hạn lượt gọi tạm thời. Vui lòng đợi một chút rồi bấm Thử lại.",
      retryable: true,
      pendingPrompt,
    };
  }
  if (lower.includes("403") || lower.includes("api_key_invalid") || lower.includes("permission_denied")) {
    return {
      message:
        "Không thể xác thực khóa API Gemini. Vui lòng kiểm tra khóa trong Settings > Secrets.",
      retryable: false,
      pendingPrompt,
    };
  }
  if (raw.trim().startsWith("{")) {
    return {
      message: "Kết nối tới One GPT gặp sự cố tạm thời. Bạn bấm Thử lại nhé!",
      retryable: true,
      pendingPrompt,
    };
  }
  return {
    message: raw || "Hello! Đã xảy ra sự cố tạm thời khi phản hồi.",
    retryable: true,
    pendingPrompt,
  };
}

export default function App() {
  const [visitorId] = useState<string>(() => getOrCreateVisitorId());
  const [guestName, setGuestName] = useState<string>(() => getStoredGuestName());
  const [editingGuestName, setEditingGuestName] = useState(false);
  const [guestNameDraft, setGuestNameDraft] = useState(guestName);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [sessions, setSessions] = useState<ChatSession[]>(() =>
    getCachedSessions()
  );
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(
    () => getCachedSessions().length === 0
  );
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [input, setInput] = useState("");
  const [persona, setPersona] = useState<PersonaId>("pro");
  const [speedMode, setSpeedMode] = useState<"fast" | "deep">("deep");
  const [chatTask, setChatTask] = useState<ChatTask>("general");
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>("chat");
  const [smartSearchOpen, setSmartSearchOpen] = useState(false);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [assistantConfig, setAssistantConfig] = useState<AssistantConfig>(() =>
    loadAssistantConfig()
  );
  const [bossMemory, setBossMemory] = useState<BossMemory>(() => loadBossMemory());
  const [growthStats, setGrowthStats] = useState<GrowthStats>(() => loadGrowthStats());
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      const saved = localStorage.getItem("one_gpt_theme");
      if (saved === "dark" || saved === "light") return saved;
      return window.matchMedia?.("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  });
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [configModalTab, setConfigModalTab] = useState<
    "knowledge" | "tone" | "templates" | "memory"
  >("knowledge");
  const [toneToast, setToneToast] = useState<{
    ruleText: string;
    switchedStrict: boolean;
    targetTab?: "tone" | "memory";
    label?: string;
  } | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [swarmRunning, setSwarmRunning] = useState(false);
  const [swarmMode, setSwarmMode] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [retryingAttempt, setRetryingAttempt] = useState<{
    attempt: number;
    maxAttempts: number;
  } | null>(null);
  const [chatError, setChatError] = useState<ChatErrorState | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);

  const [pendingAttachments, setPendingAttachments] = useState<
    PendingAttachment[]
  >([]);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [sentAttachmentsByMsgId, setSentAttachmentsByMsgId] = useState<
    Record<string, PendingAttachment[]>
  >({});

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isSendingRef = useRef(false);
  const activeSessionIdRef = useRef<string | null>(null);
  const deletedSessionIdsRef = useRef<Set<string>>(new Set());
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  const attachmentsByMsgIdRef = useRef<Record<string, PendingAttachment[]>>({});
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    saveAssistantConfig(assistantConfig);
  }, [assistantConfig]);

  useEffect(() => {
    saveBossMemory(bossMemory);
  }, [bossMemory]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("one_gpt_theme", theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const slashSuggestions = useMemo(() => {
    const trimmed = input.trimStart();
    if (!trimmed.startsWith("/") || trimmed.includes(" ")) return [];
    const q = trimmed.toLowerCase();
    return SLASH_COMMANDS.filter(
      (c) =>
        c.cmd.startsWith(q) || c.aliases?.some((a) => a.startsWith(q))
    );
  }, [input]);

  const activeConfigSummary = useMemo(() => {
    const docsCount = assistantConfig.knowledgeDocs.filter((d) => d.enabled).length;
    const rulesCount = assistantConfig.tone.rules.filter((r) => r.enabled).length;
    const tplCount = assistantConfig.exportTemplates.filter((t) => t.enabled).length;
    const isStrict =
      assistantConfig.tone.preset === "strict_formal" ||
      assistantConfig.tone.humorLevel === 0;
    const isCustomTone =
      assistantConfig.tone.preset !== "minion_warm" ||
      assistantConfig.tone.humorLevel !== 2 ||
      assistantConfig.tone.detailLevel !== "balanced" ||
      assistantConfig.tone.addressing !== "Mình / Bạn" ||
      rulesCount > 0;
    const totalActive = docsCount + tplCount + rulesCount + (isStrict ? 1 : 0);
    const chipParts: string[] = [];
    if (docsCount > 0) chipParts.push(`${docsCount} tài liệu`);
    if (isStrict) chipParts.push("Nghiêm túc");
    else if (isCustomTone) chipParts.push("Phong cách riêng");
    if (tplCount > 0) chipParts.push(`${tplCount} mẫu file`);
    return {
      docsCount,
      rulesCount,
      tplCount,
      isStrict,
      isCustomTone,
      totalActive,
      chipLabel: chipParts.length > 0 ? chipParts.join(" · ") : "Tri thức & Phong cách",
    };
  }, [assistantConfig]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.sessionId === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  const sessionImages = useMemo(() => {
    const imgs: PendingAttachment[] = [];
    for (const msg of messages) {
      const atts = sentAttachmentsByMsgId[msg.messageId];
      if (!atts) continue;
      for (const att of atts) {
        if (att.kind === "image" && att.previewUrl) {
          imgs.push(att);
        }
      }
    }
    return imgs.length > 0 ? imgs : EMPTY_IMAGES;
  }, [messages, sentAttachmentsByMsgId]);

  // Unlock browser AudioContext on first user interaction
  useEffect(() => {
    const unlockOnce = () => {
      minionSound.unlock();
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("keydown", unlockOnce);
    };
    window.addEventListener("pointerdown", unlockOnce, { passive: true });
    window.addEventListener("keydown", unlockOnce, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("keydown", unlockOnce);
    };
  }, []);

  // Close + attachment popover on outside click
  useEffect(() => {
    if (!attachMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        attachMenuRef.current &&
        !attachMenuRef.current.contains(e.target as Node)
      ) {
        setAttachMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [attachMenuOpen]);

  // Listen to Firebase Auth state (optional Google Sign-in, never required to chat)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          await claimGuestSessionsForUser(nextUser);
        } catch {
          // ignore claim errors
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Sync sessions cache whenever list updates
  useEffect(() => {
    if (authReady && !loadingSessions) {
      setCachedSessions(sessions);
    }
  }, [sessions, authReady, loadingSessions]);

  // Load current visitor's or Google account's authoritative sessions
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    loadMySessions(user)
      .then((list) => {
        if (!cancelled) {
          setSessions((prev) => {
            const byId = new Map<string, ChatSession>();
            for (const s of list) {
              if (!deletedSessionIdsRef.current.has(s.sessionId)) {
                byId.set(s.sessionId, s);
              }
            }
            // Only keep an unsynced in-flight chat that is actively sending right now
            if (isSendingRef.current && activeSessionIdRef.current) {
              const pending = prev.find(
                (s) =>
                  s.sessionId === activeSessionIdRef.current &&
                  !deletedSessionIdsRef.current.has(s.sessionId)
              );
              if (pending && !byId.has(pending.sessionId)) {
                byId.set(pending.sessionId, pending);
              }
            }
            return Array.from(byId.values()).sort(
              (a, b) => b.updatedAtMs - a.updatedAtMs
            );
          });
        }
      })
      .catch((err) => {
        console.error("Failed to load sessions:", err);
      })
      .finally(() => {
        if (!cancelled) setLoadingSessions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Subscribe to active session messages in Firestore
  useEffect(() => {
    if (!activeSessionId) {
      setMessages((prev) => (prev.length === 0 ? prev : []));
      setLoadingMessages((prev) => (prev ? false : prev));
      return;
    }
    if (!isSendingRef.current) {
      setLoadingMessages(true);
    }
    let firstLoad = true;
    const unsub = subscribeSessionMessages(activeSessionId, (nextMessages) => {
      setMessages((prev) => {
        if (isSendingRef.current && nextMessages.length < prev.length) {
          return prev;
        }
        return nextMessages;
      });
      if (firstLoad) {
        setLoadingMessages(false);
        firstLoad = false;
      }
    });
    return () => {
      unsub();
    };
  }, [activeSessionId]);

  // Auto-scroll chat canvas
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streamingContent, isStreaming]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      minionSound.setEnabled(next);
      return next;
    });
  };

  const handleNewChat = () => {
    minionSound.playBello();
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setWorkspaceView("chat");
    setIsStreaming(false);
    setStreamingContent("");
    setChatError(null);
    setActiveSessionId(null);
    setMessages([]);
    setMobileDrawerOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const handleSelectSession = (session: ChatSession) => {
    minionSound.playClick();
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setWorkspaceView("chat");
    setIsStreaming(false);
    setStreamingContent("");
    setChatError(null);
    setActiveSessionId(session.sessionId);
    setPersona(session.persona);
    setMobileDrawerOpen(false);
  };

  const handleDeleteSession = async (
    e: React.MouseEvent,
    sessionId: string
  ) => {
    e.stopPropagation();
    minionSound.playPoopaye();
    deletedSessionIdsRef.current.add(sessionId);
    forgetGuestSessionId(sessionId);
    setConfirmDeleteAll(false);

    if (activeSessionId === sessionId) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setIsStreaming(false);
      setStreamingContent("");
      setActiveSessionId(null);
      setMessages([]);
    }

    const nextSessions = sessions.filter((s) => s.sessionId !== sessionId);
    setSessions(nextSessions);
    setCachedSessions(nextSessions);

    try {
      await deleteChatSession(sessionId);
    } catch (err) {
      console.warn("Failed to delete remote session cleanly:", err);
    }
  };

  const handleDeleteAllSessions = async () => {
    const ids = sessions.map((s) => s.sessionId);
    if (ids.length === 0) return;

    minionSound.playPoopaye();
    for (const id of ids) {
      deletedSessionIdsRef.current.add(id);
      forgetGuestSessionId(id);
    }
    setConfirmDeleteAll(false);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setStreamingContent("");
    setActiveSessionId(null);
    setMessages([]);
    setSessions([]);
    setCachedSessions([]);

    await Promise.allSettled(ids.map((id) => deleteChatSession(id)));
  };

  const handleOpenLogin = () => {
    minionSound.playClick();
    setLoginModalOpen(true);
  };

  const handleSignOut = async () => {
    minionSound.playPoopaye();
    try {
      await signOut(auth);
      setCachedSessions([]);
      setSessions([]);
      setActiveSessionId(null);
      setMessages([]);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveGuestName = async () => {
    const clean = guestNameDraft.trim().slice(0, 80);
    setGuestName(clean);
    setStoredGuestName(clean);
    setEditingGuestName(false);
    minionSound.playClick();
    if (activeSession && !activeSession.isGoogleAccount && clean) {
      try {
        await updateChatSessionMeta({
          sessionId: activeSession.sessionId,
          persona,
          messageCount: activeSession.messageCount,
          lastMessagePreview: activeSession.lastMessagePreview,
          accountName: clean,
        });
        setSessions((prev) =>
          prev.map((s) =>
            s.sessionId === activeSession.sessionId
              ? { ...s, accountName: clean }
              : s
          )
        );
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleCopyShareLink = () => {
    const url = window.location.origin;
    navigator.clipboard.writeText(url).catch(() => {});
    minionSound.playBello();
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleCopyMessage = (messageId: string, content: string) => {
    navigator.clipboard.writeText(content).catch(() => {});
    minionSound.playClick();
    setCopiedMessageId(messageId);
    setTimeout(() => setCopiedMessageId(null), 1800);
  };

  const stopSpeakingMessage = useCallback(() => {
    if (ttsAudioRef.current) {
      try {
        ttsAudioRef.current.pause();
        ttsAudioRef.current.src = "";
      } catch {
        // ignore audio stop errors
      }
      ttsAudioRef.current = null;
    }
    setSpeakingMessageId(null);
  }, []);

  const handleSpeakMessage = async (messageId: string, content: string) => {
    if (speakingMessageId === messageId) {
      stopSpeakingMessage();
      return;
    }
    stopSpeakingMessage();

    const plainText = content
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[*_#`>-]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1800);
    if (!plainText) return;

    setTtsLoadingId(messageId);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: plainText, voiceName: "Zephyr" }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || "Không thể đọc văn bản.");
      }

      const audio = new Audio(
        `data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`
      );
      ttsAudioRef.current = audio;
      setSpeakingMessageId(messageId);
      audio.onended = () => {
        if (ttsAudioRef.current === audio) {
          ttsAudioRef.current = null;
          setSpeakingMessageId(null);
        }
      };
      audio.onerror = () => {
        if (ttsAudioRef.current === audio) {
          ttsAudioRef.current = null;
          setSpeakingMessageId(null);
        }
      };
      await audio.play();
    } catch (err) {
      setChatError({
        message:
          err instanceof Error
            ? err.message
            : "Không thể phát giọng đọc vào lúc này.",
        retryable: false,
      });
    } finally {
      setTtsLoadingId((prev) => (prev === messageId ? null : prev));
    }
  };

  const handleStopStreaming = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  };

  const handleFilesSelected = async (fileList: FileList | File[] | null) => {
    if (!fileList) return;
    setAttachError(null);
    const { items, error } = await readFilesAsAttachments(
      fileList,
      pendingAttachments.length
    );
    if (items.length > 0) {
      minionSound.playClick();
      setPendingAttachments((prev) => [...prev, ...items]);
    }
    if (error) {
      setAttachError(error);
    }
  };

  const handleFolderSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setAttachError(null);
    const { item, error } = await readFolderFilesAsBundle(fileList);
    if (item) {
      minionSound.playClick();
      setPendingAttachments((prev) => [...prev, item].slice(0, 15));
    }
    if (error) {
      setAttachError(error);
    }
  };

  const handleRemoveAttachment = (id: string) => {
    minionSound.playClick();
    setAttachError(null);
    setPendingAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleTextareaPaste = async (
    e: React.ClipboardEvent<HTMLTextAreaElement>
  ) => {
    const items = Array.from(e.clipboardData?.items || []);
    const pastedFiles: File[] = [];
    for (const item of items) {
      if (item.kind === "file") {
        const f = item.getAsFile();
        if (f) pastedFiles.push(f);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      await handleFilesSelected(pastedFiles);
    }
  };

  const handleUseEditedImage = useCallback((att: PendingAttachment) => {
    minionSound.playClick();
    setAttachError(null);
    setPendingAttachments((prev) => {
      if (prev.length >= 5) {
        return [...prev.slice(1), att];
      }
      return [...prev, att];
    });
    textareaRef.current?.focus();
  }, []);

  const streamAssistantReply = async (
    ensurePersistedPromise: Promise<{
      session: ChatSession;
      persistedHistory: ChatMessage[];
    }>,
    promptHistory: ChatMessage[],
    overrideSpeedMode?: "fast" | "deep",
    overrideConfig?: AssistantConfig,
    overridePersona?: PersonaId,
    overrideMemoryContext?: ReturnType<typeof buildMemoryPayload>
  ) => {
    let fullReply = "";
    isSendingRef.current = true;
    setIsStreaming(true);
    setStreamingContent("");
    setRetryingAttempt(null);
    setChatError(null);
    setTimeout(() => minionSound.playThinking(), 120);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          persona: overridePersona ?? persona,
          speedMode: overrideSpeedMode ?? speedMode,
          chatTask,
          accountName: user?.displayName || guestName || undefined,
          assistantConfig: buildActiveConfigPayload(
            overrideConfig ?? assistantConfig
          ),
          memoryContext:
            overrideMemoryContext ??
            buildMemoryPayload(bossMemory, sessions, activeSessionId, "neutral"),
          messages: promptHistory.slice(-12).map((m) => {
            const msgAtts = attachmentsByMsgIdRef.current[m.messageId];
            return {
              role: m.role,
              content: m.content,
              attachments: msgAtts?.map((a) => ({
                name: a.name,
                kind: a.kind,
                mimeType: a.mimeType,
                data: a.data,
                textContent: a.textContent,
              })),
            };
          }),
        }),
      });

      if (!response.ok || !response.body) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(
          errBody.error || "Không thể kết nối tới One GPT trên máy chủ."
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        let batchChangedText = false;
        let nextRetryState: { attempt: number; maxAttempts: number } | null | undefined = undefined;

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payloadStr = trimmed.slice(5).trim();
          if (!payloadStr) continue;
          try {
            const parsed = JSON.parse(payloadStr) as {
              text?: string;
              done?: boolean;
              ttfbMs?: number;
              latencyMs?: number;
              model?: string;
              error?: string;
              code?: number | null;
              retryable?: boolean;
              retrying?: boolean;
              attempt?: number;
              maxAttempts?: number;
            };
            if (parsed.retrying && parsed.attempt && parsed.maxAttempts) {
              nextRetryState = {
                attempt: parsed.attempt,
                maxAttempts: parsed.maxAttempts,
              };
              continue;
            }
            if (parsed.error) {
              setChatError({
                message: parsed.error,
                retryable: parsed.retryable !== false,
              });
              minionSound.playBeedo();
              return;
            }
            if (parsed.text) {
              nextRetryState = null;
              fullReply += parsed.text;
              batchChangedText = true;
            }
            if (parsed.done && typeof parsed.latencyMs === "number") {
              setGrowthStats((prev) =>
                recordReplyLatency(prev, {
                  ttfbMs: parsed.ttfbMs || parsed.latencyMs!,
                  latencyMs: parsed.latencyMs!,
                  model: parsed.model,
                })
              );
            }
          } catch (parseErr) {
            if (
              parseErr instanceof Error &&
              parseErr.message !== "Unexpected end of JSON input"
            ) {
              throw parseErr;
            }
          }
        }

        if (nextRetryState !== undefined) {
          setRetryingAttempt(nextRetryState);
        }
        if (batchChangedText) {
          setStreamingContent(fullReply);
        }
      }

      const { session, persistedHistory } = await ensurePersistedPromise;

      if (fullReply.trim()) {
        const savedBotMsg = await addChatMessage({
          sessionId: session.sessionId,
          visitorId,
          role: "assistant",
          content: fullReply,
          minionMood: persona === "chaos" ? "excited" : "happy",
        });

        const finalCount = persistedHistory.length + 1;
        await updateChatSessionMeta({
          sessionId: session.sessionId,
          persona,
          messageCount: finalCount,
          lastMessagePreview: fullReply,
        });

        setSessions((prev) =>
          prev
            .map((s) =>
              s.sessionId === session.sessionId
                ? {
                    ...s,
                    messageCount: finalCount,
                    lastMessagePreview: fullReply.slice(0, 240),
                    updatedAtMs: Date.now(),
                  }
                : s
            )
            .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
        );
        setMessages([...persistedHistory, savedBotMsg]);
        minionSound.playGiggle();
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        if (fullReply.trim()) {
          const { session, persistedHistory } = await ensurePersistedPromise;
          const partialMsg = await addChatMessage({
            sessionId: session.sessionId,
            visitorId,
            role: "assistant",
            content: fullReply,
            minionMood: "happy",
          });
          setMessages([...persistedHistory, partialMsg]);
        }
      } else {
        minionSound.playBeedo();
        setChatError(normalizeErrorState(err));
      }
    } finally {
      abortControllerRef.current = null;
      isSendingRef.current = false;
      setIsStreaming(false);
      setStreamingContent("");
      setRetryingAttempt(null);
    }
  };

  const sendMessage = async (
    overrideText?: string,
    baseHistory?: ChatMessage[],
    overrideAttachments?: PendingAttachment[]
  ) => {
    const rawTextInput = (overrideText ?? input).trim();
    const attachmentsToSend =
      overrideAttachments ?? (overrideText ? [] : pendingAttachments);
    if ((!rawTextInput && attachmentsToSend.length === 0) || isStreaming) return;

    let effectiveConfig = assistantConfig;
    let effectivePersona: PersonaId = persona;
    let rawText = rawTextInput;

    const slashCmd = rawTextInput ? parseSlashCommand(rawTextInput) : null;
    if (slashCmd) {
      if (slashCmd.mode === "serious") {
        effectivePersona = "serious";
        effectiveConfig = {
          ...effectiveConfig,
          tone: {
            ...effectiveConfig.tone,
            preset: "strict_formal",
            humorLevel: 0,
            trendMode: false,
          },
        };
        setPersona("serious");
        setAssistantConfig(effectiveConfig);
        setToneToast({
          ruleText: "Đã kích hoạt chế độ Cố vấn sắc bén (0% đùa cợt).",
          switchedStrict: true,
          label: "Chế độ /serious",
          targetTab: "tone",
        });
      } else if (slashCmd.mode === "minion") {
        effectivePersona = "chaos";
        effectiveConfig = {
          ...effectiveConfig,
          tone: {
            ...effectiveConfig.tone,
            preset: "minion_warm",
            humorLevel: 3,
          },
        };
        setPersona("chaos");
        setAssistantConfig(effectiveConfig);
        setToneToast({
          ruleText: "Đã bật chế độ Sáng tạo & năng động đầy năng lượng.",
          switchedStrict: false,
          label: "Chế độ /creative",
          targetTab: "tone",
        });
      } else if (slashCmd.mode === "trend") {
        effectivePersona = "pro";
        effectiveConfig = {
          ...effectiveConfig,
          tone: {
            ...effectiveConfig.tone,
            preset: "minion_warm",
            humorLevel: 2,
            trendMode: true,
          },
        };
        setPersona("pro");
        setAssistantConfig(effectiveConfig);
        setToneToast({
          ruleText: "Đã bật bắt trend MXH Việt Nam cực nhạy!",
          switchedStrict: false,
          label: "Chế độ /trend",
          targetTab: "tone",
        });
      } else if (slashCmd.mode === "normal") {
        effectivePersona = "pro";
        effectiveConfig = {
          ...effectiveConfig,
          tone: {
            ...effectiveConfig.tone,
            preset: "minion_warm",
            humorLevel: 2,
            trendMode: false,
          },
        };
        setPersona("pro");
        setAssistantConfig(effectiveConfig);
        setToneToast({
          ruleText: "Đã trở về tông giọng cân bằng mặc định.",
          switchedStrict: false,
          label: "Chế độ /normal",
          targetTab: "tone",
        });
      }

      if (!slashCmd.remainder && attachmentsToSend.length === 0) {
        if (!overrideText) setInput("");
        minionSound.playClick();
        return;
      }
      rawText = slashCmd.remainder || rawTextInput;
    }

    const text =
      rawText ||
      (chatTask === "image_lookup"
        ? "Hãy nhận diện, tra cứu chi tiết nội dung trong hình ảnh này (đối tượng, chữ viết nếu có) và giải thích rõ ràng giúp mình."
        : chatTask === "dictionary"
          ? "Hãy tra cứu và giải thích chi tiết nội dung đính kèm giúp mình."
          : "Hãy xem và phân tích nội dung ảnh/tệp đính kèm này và làm theo yêu cầu giúp mình.");
    const attachmentSummary =
      attachmentsToSend.length > 0
        ? `📎 Đính kèm: ${attachmentsToSend.map((a) => a.name).join(", ")}\n\n${text}`
        : text;

    setChatError(null);
    setAttachError(null);
    setAttachMenuOpen(false);
    if (!overrideText) {
      setInput("");
      setPendingAttachments([]);
    }
    minionSound.playSendPop();

    const toneCmd = rawText ? detectToneCommandFromMessage(rawText) : null;
    if (toneCmd) {
      const normalizedNew = toneCmd.ruleText.trim().toLowerCase();
      const exists = effectiveConfig.tone.rules.some(
        (r) => r.text.trim().toLowerCase() === normalizedNew
      );
      const nextRules = exists
        ? effectiveConfig.tone.rules.map((r) =>
            r.text.trim().toLowerCase() === normalizedNew
              ? { ...r, enabled: true }
              : r
          )
        : [createToneRule(toneCmd.ruleText), ...effectiveConfig.tone.rules].slice(
            0,
            20
          );
      effectiveConfig = {
        ...effectiveConfig,
        tone: {
          ...effectiveConfig.tone,
          preset: toneCmd.switchStrict
            ? "strict_formal"
            : effectiveConfig.tone.preset,
          humorLevel: toneCmd.switchStrict ? 0 : effectiveConfig.tone.humorLevel,
          rules: nextRules,
        },
      };
      setAssistantConfig(effectiveConfig);
      setToneToast({
        ruleText: toneCmd.ruleText,
        switchedStrict: toneCmd.switchStrict,
        targetTab: "tone",
      });
    }

    // Observe work habits, preferred languages, and explicit "Nhớ rằng..." facts
    const prevFactCount = bossMemory.facts.length;
    setGrowthStats((prev) => recordMessageSent(prev));
    const nextMemory = observeBossInteraction(
      bossMemory,
      rawText,
      attachmentsToSend.map((a) => a.name)
    );
    setBossMemory(nextMemory);
    if (nextMemory.facts.length > prevFactCount) {
      setToneToast({
        ruleText: nextMemory.facts[0].text,
        switchedStrict: false,
        label: "Đã ghi nhớ dài hạn",
        targetTab: "memory",
      });
    }
    const moodInfo = detectUserMood(rawText);
    const memoryPayload = buildMemoryPayload(
      nextMemory,
      sessions,
      activeSessionId,
      moodInfo.mood
    );

    const currentHistory = baseHistory ?? messages;
    const existingSession = activeSession;
    const derivedTitleBase = rawText || attachmentsToSend[0]?.name || text;
    const derivedTitle =
      derivedTitleBase.length > 52
        ? `${derivedTitleBase.slice(0, 52).trim()}...`
        : derivedTitleBase;

    const tempId = `temp_${Date.now()}`;
    if (attachmentsToSend.length > 0) {
      attachmentsByMsgIdRef.current[tempId] = attachmentsToSend;
      setSentAttachmentsByMsgId((prev) => ({
        ...prev,
        [tempId]: attachmentsToSend,
      }));
    }

    // Optimistically show user message right away
    const optimisticUserMsg: ChatMessage = {
      messageId: tempId,
      sessionId: existingSession?.sessionId || "pending",
      visitorId,
      role: "user",
      content: attachmentSummary,
      minionMood: "happy",
      createdAtMs: Date.now(),
    };
    const optimisticHistory = [...currentHistory, optimisticUserMsg];
    isSendingRef.current = true;
    setMessages(optimisticHistory);

    // Persist session + user message concurrently while /api/chat streams immediately
    const ensurePersistedPromise = (async () => {
      let session = existingSession;
      if (!session) {
        session = await createChatSession({
          user,
          visitorId,
          guestName,
          title: derivedTitle,
          persona,
        });
        setSessions((prev) => [
          session!,
          ...prev.filter((s) => s.sessionId !== session!.sessionId),
        ]);
        setActiveSessionId(session.sessionId);
      }

      const savedUserMsg = await addChatMessage({
        sessionId: session.sessionId,
        visitorId,
        role: "user",
        content: attachmentSummary,
        minionMood: "happy",
      });

      if (attachmentsToSend.length > 0) {
        attachmentsByMsgIdRef.current[savedUserMsg.messageId] = attachmentsToSend;
        setSentAttachmentsByMsgId((prev) => ({
          ...prev,
          [savedUserMsg.messageId]: attachmentsToSend,
        }));
      }

      const persistedHistory = [...currentHistory, savedUserMsg];
      const nextTitle =
        currentHistory.length === 0 ? derivedTitle : session.title;
      await updateChatSessionMeta({
        sessionId: session.sessionId,
        title: nextTitle,
        persona,
        messageCount: persistedHistory.length,
        lastMessagePreview: attachmentSummary,
      });

      setSessions((prev) =>
        prev
          .map((s) =>
            s.sessionId === session!.sessionId
              ? {
                  ...s,
                  title: nextTitle,
                  persona,
                  messageCount: persistedHistory.length,
                  lastMessagePreview: attachmentSummary.slice(0, 240),
                  updatedAtMs: Date.now(),
                }
              : s
          )
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      );

      return { session, persistedHistory };
    })();

    try {
      await streamAssistantReply(
        ensurePersistedPromise,
        optimisticHistory,
        attachmentsToSend.some((a) => a.isMega) ? "deep" : undefined,
        effectiveConfig,
        effectivePersona,
        memoryPayload
      );
    } catch (err) {
      isSendingRef.current = false;
      minionSound.playBeedo();
      setChatError(normalizeErrorState(err, text));
    }
  };

  const handleRunSwarm = async () => {
    const prompt = input.trim();
    if (!prompt || isStreaming || swarmRunning) return;

    minionSound.playClick();
    setChatError(null);
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    const userPromptContent = `🐝 **[Multi-Agent Swarm — 3 AI song song]**\n\n${prompt}`;
    const derivedTitle =
      prompt.length > 52 ? `Swarm: ${prompt.slice(0, 45).trim()}...` : `Swarm: ${prompt}`;
    const currentHistory = messages;
    const existingSession = activeSession;
    const tempUserId = `temp_swarm_u_${Date.now()}`;
    const tempBotId = `temp_swarm_a_${Date.now()}`;

    const optimisticUserMsg: ChatMessage = {
      messageId: tempUserId,
      sessionId: existingSession?.sessionId || "pending",
      visitorId,
      role: "user",
      content: userPromptContent,
      minionMood: "happy",
      createdAtMs: Date.now(),
    };
    const optimisticHistory = [...currentHistory, optimisticUserMsg];

    isSendingRef.current = true;
    setSwarmRunning(true);
    setIsStreaming(true);
    setStreamingContent(
      "Đang kích hoạt song song 3 AI Agent chuyên biệt:\n- **Agent Legal & Finance** (Rủi ro pháp lý & DCF)\n- **Agent Code Architect** (Hạ tầng, SQL, Test & Bảo mật)\n- **Agent Growth & Marketing** (Phễu chuyển đổi, A/B Test & Viral Loop)\n\nVui lòng chờ trong vài giây..."
    );
    setGrowthStats((prev) => recordMessageSent(prev));
    setMessages(optimisticHistory);

    const ensureSessionPromise = (async () => {
      let session = existingSession;
      if (!session) {
        session = await createChatSession({
          user,
          visitorId,
          guestName,
          title: derivedTitle,
          persona,
        });
        setSessions((prev) => [
          session!,
          ...prev.filter((s) => s.sessionId !== session!.sessionId),
        ]);
        setActiveSessionId(session.sessionId);
      }
      const savedUserMsg = await addChatMessage({
        sessionId: session.sessionId,
        visitorId,
        role: "user",
        content: userPromptContent,
        minionMood: "happy",
      });
      const persistedHistory = [...currentHistory, savedUserMsg];
      return { session, persistedHistory };
    })();

    try {
      const response = await fetch("/api/swarm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          accountName: user?.displayName || guestName || undefined,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        totalLatencyMs?: number;
        agents?: Array<{
          id: string;
          title: string;
          content: string;
          model: string;
          latencyMs: number;
          ok: boolean;
        }>;
      };
      if (!response.ok || !Array.isArray(data.agents)) {
        throw new Error(data.error || "Không thể chạy Multi-Agent Swarm lúc này.");
      }

      const totalSec = ((data.totalLatencyMs || 0) / 1000).toFixed(2);
      const formatted = [
        `### Báo cáo tổng hợp Multi-Agent Swarm (${data.agents.length} AI chạy song song · ${totalSec}s)`,
        ...data.agents.map((a) => {
          const icon =
            a.id === "legal_finance"
              ? "⚖️"
              : a.id === "code_architect"
                ? "🛠️"
                : "📈";
          const status = a.ok
            ? `${(a.latencyMs / 1000).toFixed(2)}s · ${a.model}`
            : "Tạm bận";
          return `#### ${icon} ${a.title} *(${status})*\n\n${a.content}`;
        }),
      ].join("\n\n---\n\n");

      if (typeof data.totalLatencyMs === "number") {
        setGrowthStats((prev) =>
          recordReplyLatency(prev, {
            ttfbMs: Math.min(data.totalLatencyMs!, 900),
            latencyMs: data.totalLatencyMs!,
            model: "multi-agent-swarm",
          })
        );
      }

      const { session, persistedHistory } = await ensureSessionPromise;
      const savedBotMsg = await addChatMessage({
        sessionId: session.sessionId,
        visitorId,
        role: "assistant",
        content: formatted,
        minionMood: "excited",
      });
      const finalHistory = [...persistedHistory, savedBotMsg];
      await updateChatSessionMeta({
        sessionId: session.sessionId,
        title: currentHistory.length === 0 ? derivedTitle : session.title,
        persona,
        messageCount: finalHistory.length,
        lastMessagePreview: formatted,
      });
      setSessions((prev) =>
        prev
          .map((s) =>
            s.sessionId === session.sessionId
              ? {
                  ...s,
                  title: currentHistory.length === 0 ? derivedTitle : s.title,
                  persona,
                  messageCount: finalHistory.length,
                  lastMessagePreview: formatted.slice(0, 240),
                  updatedAtMs: Date.now(),
                }
              : s
          )
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      );
      setMessages(finalHistory);
      minionSound.playGiggle();
    } catch (err) {
      setMessages((prev) =>
        prev.filter((m) => m.messageId !== tempUserId && m.messageId !== tempBotId)
      );
      setInput(prompt);
      minionSound.playBeedo();
      setChatError(normalizeErrorState(err, prompt));
    } finally {
      isSendingRef.current = false;
      setSwarmRunning(false);
      setSwarmMode(false);
      setIsStreaming(false);
      setStreamingContent("");
    }
  };

  const handleRetryFailedMessage = async (useFastMode = false) => {
    if (isStreaming) return;
    minionSound.playClick();
    if (useFastMode) {
      setSpeedMode("fast");
    }

    // If user message is already in the active session, retry assistant stream without duplicating user message
    if (
      activeSession &&
      messages.length > 0 &&
      messages[messages.length - 1].role === "user"
    ) {
      await streamAssistantReply(
        Promise.resolve({ session: activeSession, persistedHistory: messages }),
        messages,
        useFastMode ? "fast" : undefined
      );
      return;
    }

    if (chatError?.pendingPrompt) {
      await sendMessage(chatError.pendingPrompt);
    }
  };

  const handleRegenerateLast = async () => {
    if (isStreaming || messages.length === 0) return;
    let lastUserIndex = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "user") {
        lastUserIndex = i;
        break;
      }
    }
    if (lastUserIndex === -1) return;
    const targetMsg = messages[lastUserIndex];
    const priorHistory = messages.slice(0, lastUserIndex);
    const prevAttachments =
      attachmentsByMsgIdRef.current[targetMsg.messageId] || [];
    const cleanedPrompt = targetMsg.content.replace(
      /^📎 Đính kèm:[^\n]+\n\n/,
      ""
    );
    await sendMessage(cleanedPrompt, priorHistory, prevAttachments);
  };

  const filteredSessions = useMemo(() => {
    const byId = new Map<string, ChatSession>();
    for (const s of sessions) {
      if (s.sessionId && !byId.has(s.sessionId)) {
        byId.set(s.sessionId, s);
      }
    }
    const unique = Array.from(byId.values());
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return unique;
    return unique.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.lastMessagePreview.toLowerCase().includes(q)
    );
  }, [sessions, sidebarSearch]);

  const { todaySessions, earlierSessions } = useMemo(() => {
    const now = Date.now();
    const today: ChatSession[] = [];
    const earlier: ChatSession[] = [];
    for (const s of filteredSessions) {
      if (isSameDay(s.updatedAtMs, now)) {
        today.push(s);
      } else {
        earlier.push(s);
      }
    }
    return { todaySessions: today, earlierSessions: earlier };
  }, [filteredSessions]);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#F4F5F7] text-[#0F172A] border-r border-[#E2E8F0]">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 py-3.5">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex min-w-0 items-center gap-2.5 text-left"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
            <MinionMascot size={32} />
          </div>
          <div className="min-w-0">
            <span className="block font-display text-[17px] leading-tight font-bold tracking-tight text-[#0F172A] whitespace-nowrap">
              One GPT
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSidebarOpen(false);
            setMobileDrawerOpen(false);
          }}
          className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#E2E8F0] hover:text-[#0F172A]"
          aria-label="Thu gọn thanh bên"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* New Chat Button */}
      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex w-full items-center gap-2.5 rounded-xl bg-[#0F172A] px-3.5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#1E293B]"
        >
          <MessageSquarePlus className="h-4 w-4 text-[#60A5FA]" />
          <span>Cuộc trò chuyện mới</span>
        </button>
      </div>

      {/* Search */}
      <div className="space-y-1.5 px-3 py-1.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            placeholder="Tìm đoạn chat..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-white/80 py-1.5 pr-2.5 pl-8 text-xs text-[#0F172A] placeholder-[#64748B] focus:border-[#0F172A] focus:bg-white focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            minionSound.playClick();
            setSmartSearchOpen(true);
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white/80 px-2.5 py-1.5 text-[11px] font-medium text-[#0F172A] transition-colors hover:bg-white"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
          <span>Tìm thông minh bằng AI (chữ / ảnh / audio)</span>
        </button>
        <button
          type="button"
          onClick={() => {
            minionSound.playClick();
            setConfigModalTab("knowledge");
            setConfigModalOpen(true);
          }}
          className={`flex w-full items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
            activeConfigSummary.totalActive > 0
              ? "border-[#0F172A]/30 bg-[#EFF6FF] text-[#0F172A] hover:bg-[#DBEAFE]"
              : "border-[#E2E8F0] bg-white/80 text-[#0F172A] hover:bg-white"
          }`}
        >
          <span className="flex items-center gap-1.5 truncate">
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#0F172A]" />
            <span className="truncate">Tri thức &amp; Phong cách AI</span>
          </span>
          {activeConfigSummary.totalActive > 0 && (
            <span className="shrink-0 rounded-full bg-[#0F172A] px-1.5 py-0.5 text-[10px] font-semibold text-[#60A5FA] tabular-nums">
              {activeConfigSummary.totalActive}
            </span>
          )}
        </button>
      </div>

      {/* Conversation list */}
      <div className="mt-1 flex-1 overflow-y-auto px-2 py-2">
        <button
          type="button"
          onClick={() => {
            minionSound.playClick();
            setAboutModalOpen(true);
            setMobileDrawerOpen(false);
          }}
          className="mb-2.5 flex w-full items-center gap-2 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-2 text-left text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#DBEAFE]"
        >
          <Info className="h-4 w-4 shrink-0 text-[#2563EB]" />
          <span className="truncate">Giới thiệu One GPT</span>
        </button>

        {loadingSessions ? (
          <div className="space-y-2 px-2 py-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-9 animate-pulse rounded-lg bg-[#E2E8F0]"
              />
            ))}
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-[#64748B]">
            {sidebarSearch
              ? "Không tìm thấy đoạn chat nào."
              : "Chưa có lịch sử chat. Hãy bắt đầu trò chuyện ngay!"}
          </div>
        ) : (
          <div className="space-y-4">
            {sessions.length > 0 && !sidebarSearch.trim() && (
              <div className="flex items-center justify-between px-2.5">
                <span className="text-[11px] font-medium text-[#64748B]">
                  {sessions.length} cuộc trò chuyện
                </span>
                {confirmDeleteAll ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDeleteAllSessions}
                      className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-red-600 transition-colors hover:bg-red-50"
                    >
                      Xác nhận xóa
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAll(false)}
                      className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[#64748B] transition-colors hover:bg-[#E2E8F0]"
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAll(true)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#64748B] transition-colors hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Xóa tất cả</span>
                  </button>
                )}
              </div>
            )}

            {todaySessions.length > 0 && (
              <div>
                <div className="px-2.5 pb-1 text-[11px] font-semibold text-[#64748B]">
                  Hôm nay
                </div>
                <div className="space-y-0.5">
                  {todaySessions.map((s) => {
                    const active = s.sessionId === activeSessionId;
                    return (
                      <div
                        key={s.sessionId}
                        onClick={() => handleSelectSession(s)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            handleSelectSession(s);
                          }
                        }}
                        className={`group flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                          active
                            ? "bg-[#E2E8F0] font-semibold text-[#0F172A]"
                            : "text-[#353A44] hover:bg-[#E2E8F0]"
                        }`}
                      >
                        <span className="truncate">{s.title}</span>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSession(e, s.sessionId)}
                          className="shrink-0 rounded p-1 text-[#7D8492] opacity-60 transition-opacity hover:bg-white/80 hover:text-red-600 hover:opacity-100 focus:opacity-100"
                          aria-label="Xóa cuộc trò chuyện"
                          title="Xóa cuộc trò chuyện"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {earlierSessions.length > 0 && (
              <div>
                <div className="px-2.5 pb-1 text-[11px] font-semibold text-[#64748B]">
                  Trước đó
                </div>
                <div className="space-y-0.5">
                  {earlierSessions.map((s) => {
                    const active = s.sessionId === activeSessionId;
                    return (
                      <div
                        key={s.sessionId}
                        onClick={() => handleSelectSession(s)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            handleSelectSession(s);
                          }
                        }}
                        className={`group flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                          active
                            ? "bg-[#E2E8F0] font-semibold text-[#0F172A]"
                            : "text-[#353A44] hover:bg-[#E2E8F0]"
                        }`}
                      >
                        <span className="truncate">{s.title}</span>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSession(e, s.sessionId)}
                          className="shrink-0 rounded p-1 text-[#7D8492] opacity-60 transition-opacity hover:bg-white/80 hover:text-red-600 hover:opacity-100 focus:opacity-100"
                          aria-label="Xóa cuộc trò chuyện"
                          title="Xóa cuộc trò chuyện"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Account Panel */}
      <div className="border-t border-[#E2E8F0] p-3 space-y-2">
        {/* Visitor or Optional Google Account */}
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-white/80 px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-2.5">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || "Google"}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 shrink-0 rounded-full border border-[#E2E8F0]"
                />
              ) : (
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-white">
                  <UserIcon className="h-3.5 w-3.5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[#0F172A]">
                  {user.displayName || "Tài khoản Google"}
                </div>
                <div className="truncate text-[11px] text-[#64748B]">
                  {user.email}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              title="Đăng xuất Google"
              aria-label="Đăng xuất Google"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="rounded-xl bg-white/80 px-2.5 py-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-white">
                  <UserIcon className="h-3.5 w-3.5" />
                </div>
                {editingGuestName ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={guestNameDraft}
                      onChange={(e) => setGuestNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveGuestName();
                      }}
                      placeholder="Tên của bạn..."
                      className="w-28 rounded border border-[#0F172A] bg-white px-1.5 py-0.5 text-xs focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleSaveGuestName}
                      className="rounded bg-[#0F172A] px-1.5 py-0.5 text-[11px] text-white"
                    >
                      Lưu
                    </button>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[#0F172A]">
                      {guestName || `Khách #${visitorId.slice(-4).toUpperCase()}`}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      Không cần đăng nhập
                    </div>
                  </div>
                )}
              </div>
              {!editingGuestName && (
                <button
                  type="button"
                  onClick={() => {
                    setGuestNameDraft(guestName);
                    setEditingGuestName(true);
                  }}
                  className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                  title="Đổi tên hiển thị"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleOpenLogin}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#FFFFFF] py-1.5 text-[11px] font-medium text-[#1E293B] transition-colors hover:bg-[#F1F5F9]"
            >
              <LogIn className="h-3 w-3 text-[#0F172A]" />
              <span>Đăng nhập / Liên kết tài khoản</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  if (!authReady) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#050811] text-white">
        <div
          className="mb-4 flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[radial-gradient(circle,#38bdf8_0%,#818cf8_55%,transparent_78%)] shadow-[0_0_25px_rgba(56,189,248,0.6)] motion-safe:animate-pulse"
          aria-hidden="true"
        >
          <span className="text-[26px] font-bold text-white">1</span>
        </div>
        <p className="text-sm text-slate-400">Đang kiểm tra phiên đăng nhập...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        open
        required
        onClose={() => {}}
        onSuccess={() => minionSound.playBanana()}
      />
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#FFFFFF] text-[#0F172A]">
      {/* Desktop Sidebar */}
      {sidebarOpen && (
        <aside className="hidden h-full w-[272px] shrink-0 border-r border-[#E2E8F0] md:block">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-50 h-full w-[280px] border-r border-[#E2E8F0]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Chat Workspace */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Clean Minimal Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#FFFFFF] px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 768) {
                  setMobileDrawerOpen(true);
                } else {
                  setSidebarOpen((v) => !v);
                }
              }}
              className={`rounded-lg p-2 text-[#475569] transition-colors hover:bg-[#F1F5F9] ${
                sidebarOpen ? "md:hidden" : ""
              }`}
              aria-label="Mở thanh bên"
            >
              <Menu className="h-4 w-4" />
            </button>

            <h1 className="hidden truncate font-display text-sm font-semibold text-[#0F172A] lg:block lg:max-w-[190px]">
              {activeSession ? activeSession.title : "One GPT"}
            </h1>
          </div>

          {/* Multi-Mode Workspace Tabs */}
          <nav
            className="flex min-w-0 items-center gap-1 overflow-x-auto rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1"
            aria-label="Chức năng One GPT"
          >
            {(
              [
                { id: "chat", label: "Trò chuyện", icon: MessageSquare },
                { id: "translate", label: "Dịch từ ngữ", icon: Languages },
                { id: "learn", label: "Học ngoại ngữ", icon: GraduationCap },
                { id: "decide", label: "Chấm điểm", icon: Scale },
                { id: "3d", label: "Xưởng 3D", icon: Box },
                { id: "game", label: "Trò chơi", icon: Gamepad2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = workspaceView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    minionSound.playClick();
                    setWorkspaceView(tab.id);
                  }}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-[#0F172A] text-white shadow-xs"
                      : "text-[#475569] hover:bg-white/70 hover:text-[#0F172A]"
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      active ? "text-[#60A5FA]" : "text-[#0F172A]"
                    }`}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] transition-colors hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
              title="Sao chép link công khai cho mọi người tham gia"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                  <span className="hidden sm:inline">Đã sao chép</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5 text-[#0F172A]" />
                  <span className="hidden xl:inline">Chia sẻ link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                minionSound.playClick();
                setTheme((t) => (t === "dark" ? "light" : "dark"));
              }}
              title={theme === "dark" ? "Chuyển sang giao diện Sáng" : "Chuyển sang giao diện Tối"}
              aria-label={theme === "dark" ? "Chuyển sang giao diện Sáng" : "Chuyển sang giao diện Tối"}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-[#60A5FA]" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              title={soundEnabled ? "Tắt âm phản hồi" : "Bật âm phản hồi"}
              aria-label={soundEnabled ? "Tắt âm phản hồi" : "Bật âm phản hồi"}
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                soundEnabled
                  ? "border-[#DBEAFE] bg-[#EFF6FF] text-[#2563EB]"
                  : "border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        {workspaceView === "translate" ? (
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
            <Suspense
              fallback={
                <div className="mx-auto max-w-4xl space-y-3 py-8">
                  <div className="h-10 w-1/3 animate-pulse rounded-xl bg-[#F1F5F9]" />
                  <div className="h-44 w-full animate-pulse rounded-2xl bg-[#F1F5F9]" />
                </div>
              }
            >
              <TranslateStudio
                onSendToChat={(text) => {
                  setWorkspaceView("chat");
                  sendMessage(text);
                }}
              />
            </Suspense>
          </div>
        ) : workspaceView === "learn" ? (
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
            <Suspense
              fallback={
                <div className="mx-auto max-w-4xl space-y-3 py-8">
                  <div className="h-10 w-1/3 animate-pulse rounded-xl bg-[#F1F5F9]" />
                  <div className="h-44 w-full animate-pulse rounded-2xl bg-[#F1F5F9]" />
                </div>
              }
            >
              <LanguageStudio
                onSendToChat={(text) => {
                  setWorkspaceView("chat");
                  sendMessage(text);
                }}
              />
            </Suspense>
          </div>
        ) : workspaceView === "decide" ? (
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
            <Suspense
              fallback={
                <div className="mx-auto max-w-4xl space-y-3 py-8">
                  <div className="h-10 w-1/3 animate-pulse rounded-xl bg-[#F1F5F9]" />
                  <div className="h-44 w-full animate-pulse rounded-2xl bg-[#F1F5F9]" />
                </div>
              }
            >
              <DecisionStudio />
            </Suspense>
          </div>
        ) : workspaceView === "ide" ? (
          <div className="flex-1 min-h-0 overflow-hidden">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center bg-[#0B1120] text-xs text-slate-400">
                  Đang tải One GPT Code IDE...
                </div>
              }
            >
              <IdeStudio />
            </Suspense>
          </div>
        ) : workspaceView === "3d" ? (
          <div className="flex-1 min-h-0 overflow-hidden">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center bg-[#F8FAFC] text-xs text-[#64748B]">
                  Đang tải Xưởng 3D...
                </div>
              }
            >
              <Minion3DStudio />
            </Suspense>
          </div>
        ) : workspaceView === "game" ? (
          <div className="flex-1 min-h-0 overflow-hidden">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center bg-[#F8FAFC] text-xs text-[#64748B]">
                  Đang tải Trò chơi...
                </div>
              }
            >
              <MinionGame />
            </Suspense>
          </div>
        ) : (
          <>
            {/* Chat Messages / Welcome State */}
            <div className="flex-1 overflow-y-auto px-4 pt-6 pb-4 sm:px-6">
          <div className="mx-auto max-w-[760px]">
            {loadingMessages ? (
              <div className="space-y-4 py-10">
                <div className="h-16 w-2/3 animate-pulse rounded-2xl bg-[#F1F5F9]" />
                <div className="h-24 w-full animate-pulse rounded-2xl bg-[#F1F5F9]" />
              </div>
            ) : messages.length === 0 && !isStreaming ? (
              <div className="flex flex-col items-center pt-6 pb-8 text-center sm:pt-12">
                <MinionWelcomeHero />

                <h2 className="mt-5 max-w-xl font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl [text-wrap:balance]">
                  Xin chào! Hôm nay bạn muốn One GPT giúp gì?
                </h2>
                <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#64748B]">
                  Trợ lý Omni-AI cho học tập, kinh doanh &amp; công nghệ · Xử lý tệp, code và thiết kế trực tiếp không cần đăng nhập.
                </p>
              </div>
            ) : (
              <div className="space-y-7 pb-6">
                {messages.map((msg, idx) => {
                  const isLastAssistant =
                    msg.role === "assistant" &&
                    idx === messages.length - 1 &&
                    !isStreaming;

                  if (msg.role === "user") {
                    const localAtts = sentAttachmentsByMsgId[msg.messageId];
                    return (
                      <div key={msg.messageId} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl border border-[#E2E8F0] bg-[#E2E8F0] px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap text-[#0F172A] sm:max-w-[78%]">
                          {localAtts && localAtts.length > 0 && (
                            <div className="mb-2.5 flex flex-wrap gap-2">
                              {localAtts.map((att) =>
                                att.kind === "image" && att.previewUrl ? (
                                  <img
                                    key={att.id}
                                    src={att.previewUrl}
                                    alt={att.name}
                                    className="max-h-44 max-w-[220px] rounded-xl border border-[#CBD5E1] object-cover"
                                  />
                                ) : (
                                  <div
                                    key={att.id}
                                    className="flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white/90 px-2.5 py-1.5 text-xs text-[#0F172A]"
                                  >
                                    <FileText className="h-3.5 w-3.5 shrink-0 text-[#0F172A]" />
                                    <span className="max-w-[160px] truncate font-medium">
                                      {att.name}
                                    </span>
                                  </div>
                                )
                              )}
                            </div>
                          )}
                          {msg.content}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.messageId} className="group flex items-start gap-3.5">
                      <MinionMascot
                        size={34}
                        mood={msg.minionMood === "excited" ? "excited" : "happy"}
                        className="mt-0.5 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center gap-2 text-xs text-[#64748B]">
                          <span className="font-display font-semibold text-[#0F172A]">
                            One GPT
                          </span>
                        </div>

                        <MarkdownContent
                          content={msg.content}
                          sourceImages={sessionImages}
                          onUseEditedImage={handleUseEditedImage}
                          enableCodeGuard
                        />

                        <div className="mt-2.5 flex flex-wrap items-center gap-1 opacity-80 transition-opacity group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyMessage(msg.messageId, msg.content)
                            }
                            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                          >
                            {copiedMessageId === msg.messageId ? (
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

                          <button
                            type="button"
                            onClick={() =>
                              handleSpeakMessage(msg.messageId, msg.content)
                            }
                            disabled={ttsLoadingId === msg.messageId}
                            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors ${
                              speakingMessageId === msg.messageId
                                ? "bg-[#EFF6FF] font-medium text-[#0F172A]"
                                : "text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                            } disabled:opacity-50`}
                            title="Đọc to câu trả lời bằng giọng AI"
                          >
                            <Volume2 className="h-3.5 w-3.5 text-[#0F172A]" />
                            <span>
                              {ttsLoadingId === msg.messageId
                                ? "Đang tạo giọng..."
                                : speakingMessageId === msg.messageId
                                  ? "Dừng đọc"
                                  : "Đọc"}
                            </span>
                          </button>

                          {isLastAssistant && (
                            <button
                              type="button"
                              onClick={handleRegenerateLast}
                              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Tạo lại</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Active Streaming Assistant Bubble */}
                {isStreaming && (
                  <div className="flex items-start gap-3.5">
                    <MinionMascot
                      size={34}
                      isThinking
                      mood="thinking"
                      className="mt-0.5 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center gap-2 text-xs text-[#64748B]">
                        <span className="font-display font-semibold text-[#0F172A]">
                          One GPT
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {retryingAttempt
                            ? `Đang kết nối lại (${retryingAttempt.attempt}/${retryingAttempt.maxAttempts})...`
                            : "Đang suy nghĩ..."}
                        </span>
                      </div>
                      {streamingContent ? (
                        <MarkdownContent
                          content={streamingContent}
                          sourceImages={sessionImages}
                          onUseEditedImage={handleUseEditedImage}
                          isStreaming
                        />
                      ) : (
                        <div className="flex items-center gap-1.5 py-2 text-sm text-[#64748B]">
                          <span>
                            {retryingAttempt
                              ? `Máy chủ đám mây đang hơi bận, One GPT đang thử kết nối lại (lần ${retryingAttempt.attempt}/${retryingAttempt.maxAttempts})...`
                              : "One GPT đang phân tích và chuẩn bị câu trả lời..."}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {chatError && (
                  <div
                    role="alert"
                    className="flex flex-col gap-3 rounded-2xl border border-[#E5C9B4] bg-[#FDF6F0] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                      <div className="min-w-0">
                        <div className="font-display text-xs font-semibold text-[#7C2D12]">
                          Hello! Máy chủ AI đang tạm bận
                        </div>
                        <p className="mt-0.5 text-sm leading-relaxed text-[#7C2D12]/90">
                          {chatError.message}
                        </p>
                      </div>
                    </div>

                    {chatError.retryable && (
                      <div className="flex shrink-0 items-center gap-2">
                        {speedMode === "deep" && (
                          <button
                            type="button"
                            onClick={() => handleRetryFailedMessage(true)}
                            disabled={isStreaming}
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] disabled:opacity-50 whitespace-nowrap"
                          >
                            <Zap className="h-3.5 w-3.5 text-[#2563EB]" />
                            <span>Chuyển sang Nhanh</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRetryFailedMessage(false)}
                          disabled={isStreaming}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:opacity-50 whitespace-nowrap"
                        >
                          <RefreshCw className="h-3.5 w-3.5 text-[#60A5FA]" />
                          <span>Thử lại ngay</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* Bottom Floating Claude-style Composer */}
        <div className="shrink-0 bg-[#FFFFFF] px-4 pt-2 pb-4 sm:px-6">
          <div className="mx-auto max-w-[760px]">
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = "";
              }}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.pptx,.zip,.txt,.md,.markdown,.csv,.tsv,.json,.js,.jsx,.ts,.tsx,.py,.html,.htm,.css,.scss,.xml,.svg,.yaml,.yml,.sql,.log,.sh,.java,.c,.cpp,.h,.cs,.go,.rs,.php,.rb,.kt,.swift,.vue,.svelte,.prisma"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = "";
              }}
            />
            <input
              ref={folderInputRef}
              type="file"
              multiple
              className="hidden"
              {...({ webkitdirectory: "", directory: "" } as React.InputHTMLAttributes<HTMLInputElement>)}
              onChange={(e) => {
                handleFolderSelected(e.target.files);
                e.target.value = "";
              }}
            />

            {slashSuggestions.length > 0 && (
              <div className="mb-2 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-md">
                {slashSuggestions.map((s) => (
                  <button
                    key={s.cmd}
                    type="button"
                    onClick={() => {
                      setInput(`${s.cmd} `);
                      textareaRef.current?.focus();
                    }}
                    className="flex w-full items-center justify-between gap-3 border-b border-[#E2E8F0] px-3.5 py-2 text-left text-xs transition-colors last:border-b-0 hover:bg-[#F1F5F9]"
                  >
                    <div className="flex items-center gap-2">
                      <code className="rounded bg-[#EFF6FF] px-1.5 py-0.5 font-mono font-semibold text-[#0F172A]">
                        {s.cmd}
                      </code>
                      <span className="font-semibold text-[#0F172A]">{s.label}</span>
                    </div>
                    <span className="hidden truncate text-[11px] text-[#64748B] sm:inline">
                      {s.description}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {toneToast && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#0F172A]/25 bg-[#EFF6FF] px-3 py-2 text-xs text-[#1C2E4A]">
                <div className="flex min-w-0 items-center gap-2">
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#0F172A]" />
                  <span className="truncate">
                    {toneToast.label ||
                      `Đã lưu quy tắc phong cách${toneToast.switchedStrict ? " (bật Nghiêm túc 100%)" : ""}`}
                    :{" "}
                    <strong className="font-semibold">“{toneToast.ruleText}”</strong>
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfigModalTab(toneToast.targetTab || "tone");
                      setConfigModalOpen(true);
                    }}
                    className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-[#0F172A] shadow-xs hover:bg-[#FFFFFF]"
                  >
                    Xem / Chỉnh
                  </button>
                  <button
                    type="button"
                    onClick={() => setToneToast(null)}
                    className="rounded p-0.5 text-[#516582] hover:bg-white/60"
                    aria-label="Đóng thông báo phong cách"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFiles(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setIsDraggingFiles(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFiles(false);
                handleFilesSelected(e.dataTransfer?.files || null);
              }}
              className={`rounded-2xl border bg-white shadow-sm transition-colors focus-within:border-[#0F172A] ${
                isDraggingFiles
                  ? "border-[#0F172A] ring-2 ring-[#60A5FA]/60"
                  : "border-[#CBD5E1]"
              }`}
            >
              {attachError && (
                <div className="mx-3 mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#E5C9B4] bg-[#FDF6F0] px-3 py-2 text-xs text-[#7C2D12]">
                  <span>{attachError}</span>
                  <button
                    type="button"
                    onClick={() => setAttachError(null)}
                    className="rounded p-0.5 hover:bg-black/5"
                    aria-label="Đóng thông báo lỗi tệp"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {pendingAttachments.length > 0 && (
                <div className="flex flex-wrap gap-2 px-3 pt-3">
                  {pendingAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="group relative flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-1.5 pr-7"
                    >
                      {att.kind === "image" && att.previewUrl ? (
                        <img
                          src={att.previewUrl}
                          alt={att.name}
                          className="h-11 w-11 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#0F172A]">
                          <FileText className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0 max-w-[140px]">
                        <div className="truncate text-xs font-medium text-[#0F172A]">
                          {att.name}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
                          <span>{formatFileSize(att.sizeBytes)}</span>
                          {att.isMega && (
                            <span className="rounded bg-[#EFF6FF] px-1 py-0.2 text-[9.5px] font-bold text-[#854D0E]">
                              Siêu file
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveAttachment(att.id)}
                        className="absolute top-1.5 right-1.5 rounded-full bg-white p-0.5 text-[#64748B] shadow-xs transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                        aria-label={`Bỏ ${att.name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPaste={handleTextareaPaste}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (swarmMode && input.trim()) {
                      handleRunSwarm();
                    } else {
                      sendMessage();
                    }
                  }
                }}
                placeholder={
                  swarmMode
                    ? "Nhập đề bài để 3 AI Agent (Legal & Finance, Code Architect, Growth) phân tích song song..."
                    : chatTask === "image_lookup"
                      ? "Dán/tải ảnh cần tra cứu hoặc mô tả hình ảnh muốn One GPT nhận diện & giải thích..."
                      : chatTask === "dictionary"
                        ? "Nhập từ vựng, cụm từ, thành ngữ hoặc thuật ngữ cần tra từ điển & giải thích chi tiết..."
                        : "Nhắn gì đó, dán ảnh hoặc bấm + để tải ảnh / tệp lên cho One GPT..."
                }
                className="max-h-44 w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-relaxed text-[#0F172A] placeholder-[#64748B] focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {/* + Button for Image / File Upload */}
                  <div ref={attachMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        minionSound.playClick();
                        setAttachMenuOpen((prev) => !prev);
                      }}
                      disabled={isStreaming}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                        attachMenuOpen
                          ? "border-[#0F172A] bg-[#EFF6FF] text-[#0F172A]"
                          : "border-[#E2E8F0] bg-[#FFFFFF] text-[#1E293B] hover:bg-[#F1F5F9]"
                      } disabled:opacity-50`}
                      title="Tải ảnh hoặc tệp lên"
                      aria-label="Tải ảnh hoặc tệp lên"
                    >
                      <Plus className="h-4 w-4" />
                    </button>

                    {attachMenuOpen && (
                      <div className="absolute bottom-full left-0 z-30 mb-2 w-56 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg">
                        <button
                          type="button"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            imageInputRef.current?.click();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
                        >
                          <ImageIcon className="h-4 w-4 text-[#0F172A]" />
                          <div>
                            <div>Tải ảnh lên</div>
                            <div className="text-[11px] font-normal text-[#64748B]">
                              PNG, JPG, WebP, GIF
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            fileInputRef.current?.click();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
                        >
                          <FileText className="h-4 w-4 text-[#2563EB]" />
                          <div>
                            <div>Tải tệp / tài liệu / ZIP</div>
                            <div className="text-[11px] font-normal text-[#64748B]">
                              PDF 20MB, Word, Excel, PPT, .ZIP
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            folderInputRef.current?.click();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F1F5F9]"
                        >
                          <FolderUp className="h-4 w-4 text-[#2F7A6F]" />
                          <div>
                            <div>Tải cả thư mục dự án</div>
                            <div className="text-[11px] font-normal text-[#64748B]">
                              Đọc toàn bộ mã nguồn &amp; tài liệu
                            </div>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Quick lookup modes: Tra hình ảnh & Tra từ điển và giải thích */}
                  <div
                    className="flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1"
                    role="group"
                    aria-label="Công cụ tra cứu nhanh"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        minionSound.playClick();
                        const next = chatTask === "image_lookup" ? "general" : "image_lookup";
                        setChatTask(next);
                        if (next === "image_lookup" && !pendingAttachments.some((a) => a.kind === "image")) {
                          imageInputRef.current?.click();
                        } else {
                          textareaRef.current?.focus();
                        }
                      }}
                      title="Tải hoặc dán hình ảnh để nhận diện, đọc chữ và giải thích chi tiết"
                      className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        chatTask === "image_lookup"
                          ? "bg-[#0F172A] text-white shadow-xs"
                          : "text-[#64748B] hover:text-[#0F172A]"
                      }`}
                    >
                      <ScanSearch
                        className={`h-3.5 w-3.5 ${
                          chatTask === "image_lookup" ? "text-[#60A5FA]" : "text-[#0F172A]"
                        }`}
                      />
                      <span>Tra hình ảnh</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        minionSound.playClick();
                        setChatTask((prev) =>
                          prev === "dictionary" ? "general" : "dictionary"
                        );
                        textareaRef.current?.focus();
                      }}
                      title="Tra từ điển, phiên âm, nghĩa, ví dụ và giải thích thuật ngữ"
                      className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        chatTask === "dictionary"
                          ? "bg-[#0F172A] text-white shadow-xs"
                          : "text-[#64748B] hover:text-[#0F172A]"
                      }`}
                    >
                      <BookOpen
                        className={`h-3.5 w-3.5 ${
                          chatTask === "dictionary" ? "text-[#60A5FA]" : "text-[#2563EB]"
                        }`}
                      />
                      <span>Tra từ điển &amp; giải thích</span>
                    </button>
                  </div>

                  {/* Custom Knowledge / Tone / Export Format chip */}
                  <button
                    type="button"
                    onClick={() => {
                      minionSound.playClick();
                      setConfigModalTab(
                        activeConfigSummary.docsCount > 0
                          ? "knowledge"
                          : activeConfigSummary.isCustomTone
                            ? "tone"
                            : activeConfigSummary.tplCount > 0
                              ? "templates"
                              : "knowledge"
                      );
                      setConfigModalOpen(true);
                    }}
                    title="Cấu hình tài liệu chuyên ngành, phong cách trả lời và định dạng xuất file"
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activeConfigSummary.totalActive > 0 || activeConfigSummary.isCustomTone
                        ? "border-[#0F172A] bg-[#0F172A] text-white shadow-xs hover:bg-[#1E293B]"
                        : "border-[#E2E8F0] bg-[#F1F5F9] text-[#4E5563] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                    }`}
                  >
                    <SlidersHorizontal
                      className={`h-3.5 w-3.5 ${
                        activeConfigSummary.totalActive > 0 || activeConfigSummary.isCustomTone
                          ? "text-[#60A5FA]"
                          : "text-[#0F172A]"
                      }`}
                    />
                    <span>{activeConfigSummary.chipLabel}</span>
                  </button>

                  {/* Multi-Agent Swarm trigger / mode toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      if (input.trim()) {
                        handleRunSwarm();
                      } else {
                        minionSound.playClick();
                        setSwarmMode((v) => !v);
                        textareaRef.current?.focus();
                      }
                    }}
                    disabled={isStreaming || swarmRunning}
                    title="Bấm để bật chế độ Swarm 3 AI (Legal & Finance, Code Architect, Growth & Marketing) hoặc chạy ngay nếu đã nhập đề bài"
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-60 ${
                      swarmMode || swarmRunning
                        ? "border-[#2563EB] bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                        : "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]"
                    }`}
                  >
                    <Network className="h-3.5 w-3.5" />
                    <span>
                      {swarmRunning
                        ? "Đang chạy 3 AI..."
                        : swarmMode
                          ? "Swarm 3 AI · Bật"
                          : "Swarm 3 AI"}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  {messages.length > 0 && (
                    <span className="hidden text-xs text-[#727885] sm:inline tabular-nums">
                      Ghi nhớ ngữ cảnh · {messages.length} tin
                    </span>
                  )}

                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={handleStopStreaming}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F172A] text-white transition-colors hover:bg-[#323842]"
                      aria-label="Dừng trả lời"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (swarmMode && input.trim()) {
                          handleRunSwarm();
                        } else {
                          sendMessage();
                        }
                      }}
                      disabled={!input.trim() && pendingAttachments.length === 0}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F172A] text-[#60A5FA] transition-colors hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:bg-[#E2E8F0] disabled:text-[#94A3B8]"
                      aria-label="Gửi tin nhắn"
                    >
                      <ArrowUp className="h-4 w-4 stroke-[2.5]" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-2 flex items-center justify-center gap-2 text-[11px] text-[#64748B]">
              <span>One GPT ghi nhớ ngữ cảnh cuộc trò chuyện</span>
              <span aria-hidden="true">·</span>
              <span>Riêng tư tuyệt đối · Không cần đăng nhập</span>
            </div>
          </div>
        </div>
          </>
        )}
      </main>

      <SmartSearchModal
        open={smartSearchOpen}
        sessions={sessions}
        onClose={() => setSmartSearchOpen(false)}
        onSelectSession={(s) => {
          setSmartSearchOpen(false);
          handleSelectSession(s);
        }}
      />

      <AssistantConfigModal
        open={configModalOpen}
        initialTab={configModalTab}
        config={assistantConfig}
        memory={bossMemory}
        onChange={setAssistantConfig}
        onMemoryChange={setBossMemory}
        onClose={() => setConfigModalOpen(false)}
      />

      <AboutMinionModal
        open={aboutModalOpen}
        onClose={() => setAboutModalOpen(false)}
      />

      <LoginScreen
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onSuccess={() => minionSound.playBanana()}
      />
    </div>
  );
}
