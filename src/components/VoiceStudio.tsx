import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Check,
  Copy,
  FileAudio,
  Languages,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from "lucide-react";
import type { PersonaId } from "../lib/chatStore";

type VoiceTab = "voice" | "translate" | "transcribe";

interface TranscriptEntry {
  id: string;
  speaker: "user" | "assistant" | "system";
  text: string;
}

const VOICE_OPTIONS = [
  { id: "Zephyr", label: "Zephyr (Tự nhiên)" },
  { id: "Puck", label: "Puck (Năng động)" },
  { id: "Kore", label: "Kore (Ấm áp)" },
  { id: "Fenrir", label: "Fenrir (Trầm ấm)" },
];

const TARGET_LANGUAGES = [
  { code: "en", label: "Tiếng Anh (English)" },
  { code: "vi", label: "Tiếng Việt (Vietnamese)" },
  { code: "ja", label: "Tiếng Nhật (日本語)" },
  { code: "ko", label: "Tiếng Hàn (한국어)" },
  { code: "zh", label: "Tiếng Trung (中文)" },
  { code: "fr", label: "Tiếng Pháp (Français)" },
  { code: "es", label: "Tiếng Tây Ban Nha (Español)" },
  { code: "de", label: "Tiếng Đức (Deutsch)" },
];

function float32ToPcmBase64(input: Float32Array): string {
  const pcm16 = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function pcmBase64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export const VoiceStudio: React.FC<{
  persona: PersonaId;
  onSendToChat: (text: string) => void;
}> = ({ persona, onSendToChat }) => {
  const [activeTab, setActiveTab] = useState<VoiceTab>("voice");
  const [voiceName, setVoiceName] = useState("Zephyr");
  const [targetLang, setTargetLang] = useState("en");

  const [liveStatus, setLiveStatus] = useState<
    "idle" | "connecting" | "connected" | "error"
  >("idle");
  const [liveError, setLiveError] = useState<string | null>(null);
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [interimText, setInterimText] = useState("");
  const [liveTextPrompt, setLiveTextPrompt] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Pre-recorded audio transcription state
  const [audioFile, setAudioFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
    size: number;
  } | null>(null);
  const [fileTranscript, setFileTranscript] = useState("");
  const [transcribingFile, setTranscribingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isRecordingClip, setIsRecordingClip] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isMountedRef = useRef(true);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopLivePlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore stopped sources
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const stopLiveSession = useCallback(() => {
    stopLivePlayback();
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    if (isMountedRef.current) {
      setLiveStatus("idle");
      setInterimText("");
    }
  }, [stopLivePlayback]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopLiveSession();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    };
  }, [stopLiveSession]);

  const appendEntry = useCallback(
    (speaker: TranscriptEntry["speaker"], text: string, mergeIfSame = false) => {
      const clean = text.trim();
      if (!clean) return;
      setEntries((prev) => {
        if (mergeIfSame && prev.length > 0 && prev[prev.length - 1].speaker === speaker) {
          const next = [...prev];
          const last = next[next.length - 1];
          next[next.length - 1] = {
            ...last,
            text: `${last.text} ${clean}`.replace(/\s+/g, " ").trim(),
          };
          return next;
        }
        return [
          ...prev,
          {
            id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            speaker,
            text: clean,
          },
        ];
      });
    },
    []
  );

  const schedulePcmChunk = useCallback((base64: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    const float32 = pcmBase64ToFloat32(base64);
    if (float32.length === 0) return;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    src.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(src);
    src.onended = () => {
      activeSourcesRef.current.delete(src);
    };
  }, []);

  const startLiveSession = async () => {
    stopLiveSession();
    setLiveError(null);
    setLiveStatus("connecting");
    setEntries([]);
    setInterimText("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const params = new URLSearchParams({
        mode: activeTab,
        voiceName,
        targetLang,
        persona,
      });
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live?${params.toString()}`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            ready?: boolean;
            audio?: string;
            interrupted?: boolean;
            inputTranscript?: string;
            outputTranscript?: string;
            interimTranscript?: string;
            transcript?: string;
            error?: string;
            closed?: boolean;
          };

          if (msg.ready) {
            setLiveStatus("connected");
          }
          if (msg.audio) {
            schedulePcmChunk(msg.audio);
          }
          if (msg.interrupted) {
            stopLivePlayback();
          }
          if (msg.inputTranscript) {
            appendEntry("user", msg.inputTranscript, true);
          }
          if (msg.outputTranscript) {
            appendEntry("assistant", msg.outputTranscript, true);
          }
          if (msg.interimTranscript !== undefined) {
            setInterimText(msg.interimTranscript);
          }
          if (msg.transcript) {
            setInterimText("");
            appendEntry("user", msg.transcript, true);
          }
          if (msg.error) {
            setLiveError(msg.error);
            setLiveStatus("error");
          }
          if (msg.closed) {
            stopLiveSession();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setLiveError("Không thể kết nối WebSocket tới dịch vụ giọng nói.");
        stopLiveSession();
      };

      ws.onclose = () => {
        if (isMountedRef.current && wsRef.current === ws) {
          stopLiveSession();
        }
      };

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        const socket = wsRef.current;
        if (!socket || socket.readyState !== WebSocket.OPEN) return;
        const channel = e.inputBuffer.getChannelData(0);
        const base64 = float32ToPcmBase64(channel);
        socket.send(JSON.stringify({ audio: base64 }));
      };
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? err.message
          : "Không thể truy cập micro. Vui lòng cấp quyền micro trong trình duyệt."
      );
      stopLiveSession();
    }
  };

  const handleSendTextToLive = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = liveTextPrompt.trim();
    if (!clean || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ text: clean }));
    appendEntry("user", clean);
    setLiveTextPrompt("");
  };

  const handleAudioFileSelected = async (file: File) => {
    setFileError(null);
    if (file.size > 12 * 1024 * 1024) {
      setFileError("Tệp âm thanh vượt quá giới hạn 12MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const base64 = dataUrl.split(",")[1] || "";
      setAudioFile({
        name: file.name,
        mimeType: file.type || "audio/mp3",
        base64,
        size: file.size,
      });
      setFileTranscript("");
    };
    reader.readAsDataURL(file);
  };

  const handleTranscribeFile = async (overrideFile?: {
    name: string;
    mimeType: string;
    base64: string;
    size: number;
  }) => {
    const target = overrideFile || audioFile;
    if (!target) return;
    setTranscribingFile(true);
    setFileError(null);
    try {
      const res = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: target.base64,
          mimeType: target.mimeType,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Không thể chép âm thanh.");
      }
      setFileTranscript(data.text || "(Không nhận diện được lời nói trong đoạn âm thanh)");
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "Đã xảy ra lỗi khi chép âm thanh.");
    } finally {
      setTranscribingFile(false);
    }
  };

  const toggleRecordClip = async () => {
    if (isRecordingClip) {
      mediaRecorderRef.current?.stop();
      setIsRecordingClip(false);
      return;
    }
    setFileError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || "");
          const base64 = dataUrl.split(",")[1] || "";
          const clip = {
            name: `ghi_am_${new Date().toLocaleTimeString("vi-VN").replace(/:/g, "-")}.webm`,
            mimeType: blob.type || "audio/webm",
            base64,
            size: blob.size,
          };
          setAudioFile(clip);
          void handleTranscribeFile(clip);
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      setIsRecordingClip(true);
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : "Không thể mở micro để ghi âm."
      );
    }
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const switchTab = (next: VoiceTab) => {
    if (next !== activeTab) {
      stopLiveSession();
      setEntries([]);
      setLiveError(null);
      setActiveTab(next);
    }
  };

  const isLiveActive = liveStatus === "connected" || liveStatus === "connecting";

  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col gap-5 px-4 py-6 sm:px-8">
      {/* Studio Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">
            Phòng Thu Giọng Nói & Dịch Trực Tiếp
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Trò chuyện thời gian thực, phiên dịch đa ngôn ngữ và chép lời từ âm thanh
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1">
          <button
            type="button"
            onClick={() => switchTab("voice")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === "voice"
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            <AudioLines className="h-3.5 w-3.5 text-[#0F172A]" />
            <span>Hội thoại Live</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab("translate")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === "translate"
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            <Languages className="h-3.5 w-3.5 text-[#0F172A]" />
            <span>Dịch trực tiếp</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab("transcribe")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === "transcribe"
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#475569] hover:text-[#0F172A]"
            }`}
          >
            <FileAudio className="h-3.5 w-3.5 text-[#0F172A]" />
            <span>Chép âm thanh</span>
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          {(activeTab === "voice" || activeTab === "translate") && (
            <label className="flex items-center gap-2 text-xs font-medium text-[#475569]">
              <Volume2 className="h-4 w-4 text-[#0F172A]" />
              <span>Giọng nói:</span>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                disabled={isLiveActive}
                className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#0F172A] focus:outline-none disabled:opacity-60"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {activeTab === "translate" && (
            <label className="flex items-center gap-2 text-xs font-medium text-[#475569]">
              <Languages className="h-4 w-4 text-[#0F172A]" />
              <span>Dịch sang:</span>
              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                disabled={isLiveActive}
                className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#0F172A] focus:outline-none disabled:opacity-60"
              >
                {TARGET_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {activeTab === "transcribe" && (
            <div className="text-xs text-[#475569]">
              Chọn chép lời trực tiếp bằng micro hoặc tải tệp âm thanh lên bên dưới
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isLiveActive ? (
            <button
              type="button"
              onClick={stopLiveSession}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-red-700"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Dừng phiên</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startLiveSession}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1E293B]"
            >
              <Mic className="h-3.5 w-3.5 text-[#60A5FA]" />
              <span>
                {activeTab === "voice"
                  ? "Bắt đầu nói chuyện"
                  : activeTab === "translate"
                    ? "Bắt đầu dịch trực tiếp"
                    : "Bật micro chép lời trực tiếp"}
              </span>
            </button>
          )}
        </div>
      </div>

      {liveError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {liveError}
        </div>
      )}

      {/* Live Transcript Thread */}
      <div className="flex min-h-[260px] flex-1 flex-col rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between border-b border-[#F1F5F9] pb-2.5 text-xs">
          <span className="font-semibold text-[#0F172A]">
            {liveStatus === "connected"
              ? "Đang lắng nghe qua micro..."
              : liveStatus === "connecting"
                ? "Đang kết nối máy chủ giọng nói..."
                : "Bảng hội thoại & phụ đề thời gian thực"}
          </span>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={() =>
                handleCopy(
                  "all",
                  entries
                    .map(
                      (e) =>
                        `${e.speaker === "user" ? "Bạn" : "One GPT"}: ${e.text}`
                    )
                    .join("\n")
                )
              }
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#F1F5F9]"
            >
              {copiedId === "all" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedId === "all" ? "Đã chép" : "Sao chép tất cả"}</span>
            </button>
          )}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto pr-1">
          {entries.length === 0 && !interimText ? (
            <div className="flex h-full min-h-[160px] flex-col items-center justify-center text-center text-xs text-[#64748B]">
              <MicOff className="mb-2 h-6 w-6 text-[#94A3B8]" />
              <p>
                {activeTab === "voice"
                  ? "Bấm 'Bắt đầu nói chuyện' để trò chuyện hai chiều bằng giọng nói với One GPT."
                  : activeTab === "translate"
                    ? "Bấm 'Bắt đầu dịch trực tiếp', sau đó nói bất kỳ ngôn ngữ nào để nghe bản dịch tức thì."
                    : "Bấm 'Bật micro chép lời trực tiếp' để ghi chữ theo thời gian thực."}
              </p>
            </div>
          ) : (
            <>
              {entries.map((entry) => (
                <div
                  key={entry.id}
                  className={`flex ${
                    entry.speaker === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      entry.speaker === "user"
                        ? "bg-[#F1F5F9] text-[#0F172A]"
                        : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                    }`}
                  >
                    <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                      {entry.speaker === "user" ? "Bạn" : "One GPT"}
                    </div>
                    <p>{entry.text}</p>
                  </div>
                </div>
              ))}
              {interimText && (
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2 text-xs italic text-[#64748B]">
                    {interimText}...
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Optional text message into voice session */}
        {activeTab === "voice" && liveStatus === "connected" && (
          <form
            onSubmit={handleSendTextToLive}
            className="mt-3 flex items-center gap-2 border-t border-[#F1F5F9] pt-3"
          >
            <input
              type="text"
              value={liveTextPrompt}
              onChange={(e) => setLiveTextPrompt(e.target.value)}
              placeholder="Hoặc gõ câu hỏi để One GPT trả lời bằng giọng nói..."
              className="flex-1 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#0F172A] px-3 py-2 text-xs font-medium text-white hover:bg-[#1E293B]"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Gửi</span>
            </button>
          </form>
        )}
      </div>

      {/* File / Recorded Audio Transcription Panel */}
      {activeTab === "transcribe" && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Chép tệp âm thanh hoặc ghi âm ngắn
              </h3>
              <p className="text-xs text-[#64748B]">
                Hỗ trợ MP3, WAV, WebM, OGG, M4A, FLAC (tối đa 12MB)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleAudioFileSelected(file);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={toggleRecordClip}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                  isRecordingClip
                    ? "bg-red-600 text-white hover:bg-red-700"
                    : "border border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] hover:bg-[#F1F5F9]"
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
                <span>{isRecordingClip ? "Dừng & Chép lời" : "Ghi âm nhanh"}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Tải tệp âm thanh</span>
              </button>
              {audioFile && (
                <button
                  type="button"
                  disabled={transcribingFile}
                  onClick={() => void handleTranscribeFile()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#60A5FA]" />
                  <span>{transcribingFile ? "Đang chép lời..." : "Chép thành văn bản"}</span>
                </button>
              )}
            </div>
          </div>

          {audioFile && (
            <div className="mt-3 text-xs text-[#475569]">
              Đã chọn: <strong className="text-[#0F172A]">{audioFile.name}</strong> (
              {(audioFile.size / 1024).toFixed(1)} KB)
            </div>
          )}

          {fileError && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {fileError}
            </div>
          )}

          {fileTranscript && (
            <div className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F172A]">
                  Bản chép lời
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy("file", fileTranscript)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#F1F5F9]"
                  >
                    {copiedId === "file" ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedId === "file" ? "Đã chép" : "Sao chép"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToChat(
                        `Hãy tóm tắt và phân tích nội dung bản ghi âm sau:\n\n${fileTranscript}`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1E293B]"
                  >
                    <Send className="h-3 w-3" />
                    <span>Phân tích trong Chat</span>
                  </button>
                </div>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#0F172A]">
                {fileTranscript}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
