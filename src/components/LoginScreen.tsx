import React, { useEffect, useRef, useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth";
import { Eye, EyeOff, Loader2, X } from "lucide-react";
import { auth, googleProvider } from "../lib/firebase";

interface LoginScreenProps {
  open: boolean;
  required?: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || "";
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Bạn đã đóng cửa sổ đăng nhập Google.";
    case "auth/popup-blocked":
      return "Trình duyệt đã chặn cửa sổ popup. Vui lòng cho phép popup rồi thử lại.";
    case "auth/operation-not-allowed":
      return "Đăng nhập Email/Mật khẩu chưa được bật trong Firebase Console. Bạn có thể đăng nhập bằng Google ngay bên trên.";
    case "auth/invalid-email":
      return "Địa chỉ email không hợp lệ.";
    case "auth/user-not-found":
    case "auth/invalid-credential":
    case "auth/wrong-password":
      return "Email hoặc mật khẩu chưa đúng.";
    case "auth/email-already-in-use":
      return "Email này đã được đăng ký. Hãy chuyển sang Đăng nhập.";
    case "auth/weak-password":
      return "Mật khẩu cần tối thiểu 6 ký tự.";
    case "auth/too-many-requests":
      return "Bạn đã thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.";
    case "auth/network-request-failed":
      return "Không thể kết nối mạng. Vui lòng kiểm tra đường truyền.";
    default:
      return err instanceof Error ? err.message : "Đăng nhập thất bại. Vui lòng thử lại.";
  }
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  open,
  required = false,
  onClose,
  onSuccess,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState<"google" | "email" | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (required) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, required, onClose]);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let particles: Particle[] = [];
    let rafId = 0;

    const init = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(72, Math.max(28, Math.floor((width * height) / 22000)));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.45,
        vy: (Math.random() - 0.5) * 0.45,
        r: Math.random() * 1.8 + 1,
      }));
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!prefersReduced) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0 || p.x > width) p.vx *= -1;
          if (p.y < 0 || p.y > height) p.vy *= -1;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(56, 189, 248, 0.72)";
        ctx.fill();

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 135) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            const alpha = (1 - dist / 135) * 0.24;
            ctx.strokeStyle = `rgba(129, 140, 248, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    init();
    drawFrame();
    window.addEventListener("resize", init);
    return () => {
      window.removeEventListener("resize", init);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [open]);

  if (!open) return null;

  const handleGoogle = async () => {
    setError("");
    setLoading("google");
    try {
      await signInWithPopup(auth, googleProvider);
      onSuccess();
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError("Vui lòng nhập đầy đủ email và mật khẩu.");
      return;
    }
    if (isRegister && password.length < 6) {
      setError("Mật khẩu cần tối thiểu 6 ký tự.");
      return;
    }
    if (isRegister && password !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setLoading("email");
    try {
      if (isRegister) {
        await createUserWithEmailAndPassword(auth, cleanEmail, password);
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
      setPassword("");
      setConfirmPassword("");
      onSuccess();
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex min-h-screen items-center justify-center overflow-y-auto bg-[#050811] p-5 text-white"
      role="dialog"
      aria-modal="true"
      aria-labelledby="one-gpt-login-title"
    >
      {/* Neural particle network backdrop */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 h-full w-full"
        aria-hidden="true"
      />

      {/* Ambient radial glow */}
      <div
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(56,189,248,0.12),transparent_55%)]"
        aria-hidden="true"
      />

      {/* Glassmorphic login card */}
      <div className="relative z-10 w-full max-w-[420px] rounded-3xl border border-sky-400/30 bg-slate-900/75 px-7 py-9 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.75),0_0_30px_rgba(56,189,248,0.15)] backdrop-blur-xl transition-transform duration-300">
        {!required && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng màn hình đăng nhập"
            className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        {/* Glowing AI core emblem */}
        <div
          className="mx-auto mb-4 flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[radial-gradient(circle,#38bdf8_0%,#818cf8_55%,transparent_78%)] shadow-[0_0_25px_rgba(56,189,248,0.6)] motion-safe:animate-pulse"
          aria-hidden="true"
        >
          <span className="text-[26px] font-bold text-white">1</span>
        </div>

        <h1
          id="one-gpt-login-title"
          className="mb-1.5 bg-gradient-to-r from-[#38bdf8] via-[#a855f7] to-[#ec4899] bg-clip-text text-center text-[28px] font-bold tracking-tight text-transparent"
        >
          One GPT
        </h1>
        <p className="mb-6 text-center text-sm text-slate-400">
          Trợ lý AI Thế Hệ Mới
        </p>

        {/* Google Sign-In */}
        <button
          type="button"
          onClick={() => void handleGoogle()}
          disabled={loading !== null}
          className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-slate-200/80 bg-[#fefefe] px-4 py-3 text-[15px] font-semibold text-slate-900 shadow-[0_4px_14px_rgba(255,255,255,0.12)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-100 hover:shadow-[0_8px_20px_rgba(255,255,255,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-65"
        >
          {loading === "google" ? (
            <Loader2 className="h-4 w-4 animate-spin text-slate-900" aria-hidden="true" />
          ) : (
            <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46c-.28 1.5-1.12 2.77-2.39 3.62v3.01h3.87c2.26-2.08 3.58-5.15 3.58-8.84z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.96H1.28v3.11A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.28a7.17 7.17 0 0 1 0-4.56V6.61H1.28a12 12 0 0 0 0 10.78l4-3.11z"
              />
              <path
                fill="#EA4335"
                d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.11c.94-2.85 3.59-4.96 6.72-4.96z"
              />
            </svg>
          )}
          <span className="whitespace-nowrap">Đăng nhập bằng Google</span>
        </button>

        {/* Divider */}
        <div className="my-5 flex items-center text-center text-xs text-slate-500">
          <div className="flex-1 border-b border-slate-400/20" />
          <span className="px-2.5 tracking-wide">HOẶC</span>
          <div className="flex-1 border-b border-slate-400/20" />
        </div>

        {/* Email / Password Form */}
        <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5" noValidate>
          <div>
            <input
              type="email"
              name="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Địa chỉ email"
              className="w-full rounded-xl border border-slate-400/20 bg-slate-800/75 px-4 py-3 text-sm text-white outline-none transition-colors placeholder:text-slate-400 focus:border-sky-400 focus-visible:ring-1 focus-visible:ring-sky-400"
            />
          </div>

          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete={isRegister ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mật khẩu"
              className="w-full rounded-xl border border-slate-400/20 bg-slate-800/75 py-3 pr-10 pl-4 text-sm text-white outline-none transition-colors placeholder:text-slate-400 focus:border-sky-400 focus-visible:ring-1 focus-visible:ring-sky-400"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 transition-colors hover:text-white"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {isRegister && (
            <div>
              <input
                type={showPassword ? "text" : "password"}
                name="confirmPassword"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Xác nhận mật khẩu"
                className="w-full rounded-xl border border-slate-400/20 bg-slate-800/75 px-4 py-3 text-sm text-white outline-none transition-colors placeholder:text-slate-400 focus:border-sky-400 focus-visible:ring-1 focus-visible:ring-sky-400"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading !== null}
            className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#0284c7] to-[#7c3aed] px-4 py-3 text-[15px] font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading === "email" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{isRegister ? "Tạo tài khoản" : "Đăng nhập"}</span>
          </button>
        </form>

        <div className="mt-3.5 text-center text-[13px] text-slate-400">
          {isRegister ? "Đã có tài khoản? " : "Chưa có tài khoản? "}
          <button
            type="button"
            onClick={() => {
              setIsRegister((v) => !v);
              setError("");
            }}
            className="text-sky-400 underline underline-offset-2 transition-colors hover:text-sky-300"
          >
            {isRegister ? "Đăng nhập" : "Đăng ký ngay"}
          </button>
        </div>

        <p
          className="mt-3 min-h-[18px] text-center text-[13px] leading-snug text-red-400"
          role="alert"
        >
          {error}
        </p>

        {!required && (
          <div className="mt-2 text-center">
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-slate-400 transition-colors hover:text-slate-200 hover:underline"
            >
              Tiếp tục dùng không cần đăng nhập
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
