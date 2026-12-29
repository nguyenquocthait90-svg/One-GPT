import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Trophy, Zap, Shield } from "lucide-react";

type ItemKind = "orb" | "prism" | "shield" | "hazard";

interface FallingItem {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  vy: number;
  radius: number;
  rot: number;
  rotSpeed: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const BEST_SCORE_KEY = "one_gpt_arcade_best";
const LEGACY_BEST_KEY = "minion_banana_best";

const ARENA_W = 820;
const ARENA_H = 520;
const PADDLE_Y = ARENA_H - 54;
const PADDLE_W = 112;
const PADDLE_H = 18;

export const MinionGame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<"idle" | "playing" | "paused" | "gameover">(
    "idle"
  );
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      const saved =
        localStorage.getItem(BEST_SCORE_KEY) ||
        localStorage.getItem(LEGACY_BEST_KEY);
      return Number(saved) || 0;
    } catch {
      return 0;
    }
  });
  const [lives, setLives] = useState(3);
  const [combo, setCombo] = useState(0);
  const [shieldActive, setShieldActive] = useState(false);

  const gameRef = useRef({
    phase: "idle" as "idle" | "playing" | "paused" | "gameover",
    px: ARENA_W / 2,
    pvx: 0,
    dashCooldown: 0,
    dashTimer: 0,
    score: 0,
    lives: 3,
    combo: 0,
    shieldTime: 0,
    spawnTimer: 0,
    nextId: 1,
    elapsed: 0,
    hitFlash: 0,
    keys: { left: false, right: false, dash: false },
    pointerTargetX: null as number | null,
    items: [] as FallingItem[],
    particles: [] as Particle[],
  });

  const spawnBurst = (x: number, y: number, color: string, count = 12) => {
    const g = gameRef.current;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 220;
      g.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
        color,
        size: 2.5 + Math.random() * 3.5,
      });
    }
  };

  const startGame = () => {
    const g = gameRef.current;
    g.phase = "playing";
    g.px = ARENA_W / 2;
    g.pvx = 0;
    g.dashCooldown = 0;
    g.dashTimer = 0;
    g.score = 0;
    g.lives = 3;
    g.combo = 0;
    g.shieldTime = 0;
    g.spawnTimer = 0.25;
    g.elapsed = 0;
    g.hitFlash = 0;
    g.items = [];
    g.particles = [];
    setScore(0);
    setLives(3);
    setCombo(0);
    setShieldActive(false);
    setPhase("playing");
  };

  const togglePause = () => {
    const g = gameRef.current;
    if (g.phase === "playing") {
      g.phase = "paused";
      setPhase("paused");
    } else if (g.phase === "paused") {
      g.phase = "playing";
      setPhase("playing");
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        gameRef.current.keys.left = true;
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        gameRef.current.keys.right = true;
      } else if (e.key === "Shift" || e.key === " ") {
        if (gameRef.current.phase === "playing") {
          e.preventDefault();
          gameRef.current.keys.dash = true;
        }
      } else if (e.key === "p" || e.key === "P" || e.key === "Escape") {
        togglePause();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        gameRef.current.keys.left = false;
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        gameRef.current.keys.right = false;
      } else if (e.key === "Shift" || e.key === " ") {
        gameRef.current.keys.dash = false;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const saveBest = (val: number) => {
      setBestScore((prev) => {
        if (val > prev) {
          try {
            localStorage.setItem(BEST_SCORE_KEY, String(val));
          } catch {
            // ignore
          }
          return val;
        }
        return prev;
      });
    };

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const g = gameRef.current;

      if (g.phase === "playing") {
        g.elapsed += dt;
        g.dashCooldown = Math.max(0, g.dashCooldown - dt);
        g.dashTimer = Math.max(0, g.dashTimer - dt);
        g.shieldTime = Math.max(0, g.shieldTime - dt);
        g.hitFlash = Math.max(0, g.hitFlash - dt * 2.5);

        const moveDir = (g.keys.right ? 1 : 0) - (g.keys.left ? 1 : 0);
        if (g.keys.dash && g.dashCooldown <= 0 && moveDir !== 0) {
          g.dashTimer = 0.14;
          g.dashCooldown = 1.1;
          spawnBurst(g.px, PADDLE_Y + 8, "#60A5FA", 8);
        }

        const speed = g.dashTimer > 0 ? 1050 : 540;
        if (moveDir !== 0) {
          g.pointerTargetX = null;
          g.px += moveDir * speed * dt;
        } else if (g.pointerTargetX !== null) {
          const dx = g.pointerTargetX - g.px;
          g.px += Math.max(-speed * dt, Math.min(speed * dt, dx * 0.32));
        }

        g.px = Math.max(PADDLE_W / 2 + 10, Math.min(ARENA_W - PADDLE_W / 2 - 10, g.px));

        // Spawn falling items with progressive difficulty
        g.spawnTimer -= dt;
        const difficulty = Math.min(2.2, 1 + g.elapsed / 38);
        if (g.spawnTimer <= 0) {
          g.spawnTimer = Math.max(0.28, 0.78 / difficulty);
          const roll = Math.random();
          let kind: ItemKind = "orb";
          if (roll < 0.22 + Math.min(0.14, g.elapsed * 0.002)) {
            kind = "hazard";
          } else if (roll < 0.35) {
            kind = "prism";
          } else if (roll < 0.41 && g.shieldTime <= 0) {
            kind = "shield";
          }
          g.items.push({
            id: g.nextId++,
            kind,
            x: 42 + Math.random() * (ARENA_W - 84),
            y: -26,
            vy: (185 + Math.random() * 90) * difficulty,
            radius: kind === "prism" ? 16 : kind === "hazard" ? 15 : 14,
            rot: Math.random() * Math.PI * 2,
            rotSpeed: (Math.random() - 0.5) * 4.5,
          });
        }

        // Update items & collisions
        for (let i = g.items.length - 1; i >= 0; i--) {
          const it = g.items[i];
          it.y += it.vy * dt;
          it.rot += it.rotSpeed * dt;

          const hitX = Math.abs(it.x - g.px) <= PADDLE_W / 2 + it.radius * 0.7;
          const hitY =
            it.y + it.radius >= PADDLE_Y &&
            it.y - it.radius <= PADDLE_Y + PADDLE_H + 8;

          if (hitX && hitY) {
            if (it.kind === "hazard") {
              if (g.shieldTime > 0) {
                g.shieldTime = 0;
                setShieldActive(false);
                spawnBurst(it.x, it.y, "#38BDF8", 18);
              } else {
                g.lives -= 1;
                g.combo = 0;
                g.hitFlash = 1;
                spawnBurst(it.x, it.y, "#EF4444", 18);
                setLives(g.lives);
                setCombo(0);
                if (g.lives <= 0) {
                  g.phase = "gameover";
                  saveBest(g.score);
                  setPhase("gameover");
                }
              }
            } else if (it.kind === "shield") {
              g.shieldTime = 7;
              setShieldActive(true);
              spawnBurst(it.x, it.y, "#38BDF8", 16);
            } else {
              const ptsBase = it.kind === "prism" ? 30 : 10;
              g.combo += 1;
              const mult = 1 + Math.min(3, Math.floor(g.combo / 5));
              g.score += ptsBase * mult;
              setScore(g.score);
              setCombo(g.combo);
              saveBest(g.score);
              spawnBurst(
                it.x,
                it.y,
                it.kind === "prism" ? "#818CF8" : "#3B82F6",
                it.kind === "prism" ? 18 : 12
              );
            }
            g.items.splice(i, 1);
            continue;
          }

          if (it.y > ARENA_H + 30) {
            if (it.kind === "orb" || it.kind === "prism") {
              g.combo = 0;
              setCombo(0);
            }
            g.items.splice(i, 1);
          }
        }

        if (g.shieldTime <= 0 && shieldActive) {
          setShieldActive(false);
        }

        // Update particles
        for (let i = g.particles.length - 1; i >= 0; i--) {
          const p = g.particles[i];
          p.life += dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 320 * dt;
          if (p.life >= p.maxLife) {
            g.particles.splice(i, 1);
          }
        }
      }

      // Render arena
      const bgGrad = ctx.createLinearGradient(0, 0, 0, ARENA_H);
      bgGrad.addColorStop(0, "#0B1120");
      bgGrad.addColorStop(1, "#0F172A");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // Subtle grid lines
      ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= ARENA_W; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, ARENA_H);
        ctx.stroke();
      }
      for (let y = 0; y <= ARENA_H; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(ARENA_W, y);
        ctx.stroke();
      }

      if (g.hitFlash > 0) {
        ctx.fillStyle = `rgba(239, 68, 68, ${g.hitFlash * 0.25})`;
        ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      }

      // Falling items
      for (const it of g.items) {
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(it.rot);
        if (it.kind === "orb") {
          ctx.shadowColor = "#3B82F6";
          ctx.shadowBlur = 16;
          const grad = ctx.createRadialGradient(-3, -3, 2, 0, 0, it.radius);
          grad.addColorStop(0, "#DBEAFE");
          grad.addColorStop(0.5, "#3B82F6");
          grad.addColorStop(1, "#1D4ED8");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, it.radius, 0, Math.PI * 2);
          ctx.fill();
        } else if (it.kind === "prism") {
          ctx.shadowColor = "#818CF8";
          ctx.shadowBlur = 18;
          ctx.fillStyle = "#818CF8";
          ctx.beginPath();
          ctx.moveTo(0, -it.radius);
          ctx.lineTo(it.radius, 0);
          ctx.lineTo(0, it.radius);
          ctx.lineTo(-it.radius, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#E0E7FF";
          ctx.beginPath();
          ctx.moveTo(0, -it.radius * 0.48);
          ctx.lineTo(it.radius * 0.48, 0);
          ctx.lineTo(0, it.radius * 0.48);
          ctx.lineTo(-it.radius * 0.48, 0);
          ctx.closePath();
          ctx.fill();
        } else if (it.kind === "shield") {
          ctx.shadowColor = "#38BDF8";
          ctx.shadowBlur = 16;
          ctx.strokeStyle = "#38BDF8";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, it.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
          ctx.fill();
        } else {
          ctx.shadowColor = "#EF4444";
          ctx.shadowBlur = 14;
          ctx.fillStyle = "#EF4444";
          const r = it.radius * 0.92;
          ctx.beginPath();
          ctx.roundRect(-r, -r, r * 2, r * 2, 5);
          ctx.fill();
          ctx.strokeStyle = "#FECACA";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-6, -6);
          ctx.lineTo(6, 6);
          ctx.moveTo(6, -6);
          ctx.lineTo(-6, 6);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Particles
      for (const p of g.particles) {
        const alpha = 1 - p.life / p.maxLife;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Catcher paddle craft
      const left = g.px - PADDLE_W / 2;
      ctx.save();
      if (g.shieldTime > 0) {
        ctx.strokeStyle = "#38BDF8";
        ctx.lineWidth = 2.5;
        ctx.shadowColor = "#38BDF8";
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.roundRect(left - 8, PADDLE_Y - 10, PADDLE_W + 16, PADDLE_H + 18, 16);
        ctx.stroke();
      }
      ctx.shadowColor = "#3B82F6";
      ctx.shadowBlur = 18;
      const pGrad = ctx.createLinearGradient(left, PADDLE_Y, left + PADDLE_W, PADDLE_Y);
      pGrad.addColorStop(0, "#1D4ED8");
      pGrad.addColorStop(0.5, "#60A5FA");
      pGrad.addColorStop(1, "#1D4ED8");
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.roundRect(left, PADDLE_Y, PADDLE_W, PADDLE_H, 9);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(left + 22, PADDLE_Y + 5, PADDLE_W - 44, 4, 2);
      ctx.fill();
      ctx.restore();

      // Floor indicator bar
      ctx.fillStyle = "rgba(37, 99, 235, 0.25)";
      ctx.fillRect(0, ARENA_H - 4, ARENA_W, 4);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [shieldActive]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (gameRef.current.phase !== "playing") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = ARENA_W / rect.width;
    gameRef.current.pointerTargetX = (e.clientX - rect.left) * scaleX;
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto bg-[#F8FAFC] p-4 sm:p-6">
      <div className="w-full max-w-[860px] space-y-4">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-5 py-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F172A] text-white">
              <Zap className="h-4.5 w-4.5 text-[#60A5FA]" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                One GPT · Bắt Năng Lượng
              </h2>
              <p className="text-[11.5px] text-[#64748B]">
                Hứng cầu xanh &amp; tinh thể tím · Né khối đỏ · Shift để lướt nhanh
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold">
            <div className="text-right">
              <div className="text-[10px] font-medium uppercase tracking-wide text-[#64748B]">
                Điểm
              </div>
              <div className="font-mono text-base font-bold text-[#0F172A] tabular-nums">
                {score}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-medium uppercase tracking-wide text-[#64748B]">
                Combo
              </div>
              <div className="font-mono text-base font-bold text-[#2563EB] tabular-nums">
                x{1 + Math.min(3, Math.floor(combo / 5))}
              </div>
            </div>
            <div className="flex items-center gap-1 text-right">
              <Trophy className="h-3.5 w-3.5 text-[#2563EB]" />
              <div>
                <div className="text-[10px] font-medium uppercase tracking-wide text-[#64748B]">
                  Kỷ lục
                </div>
                <div className="font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                  {bestScore}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`h-2.5 w-2.5 rounded-full transition-colors ${
                    i < lives ? "bg-[#2563EB]" : "bg-[#E2E8F0]"
                  }`}
                />
              ))}
              {shieldActive && (
                <Shield className="ml-1 h-4 w-4 text-[#0EA5E9]" />
              )}
            </div>
          </div>
        </div>

        {/* Canvas Arena */}
        <div className="relative overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#0B1120] shadow-lg">
          <canvas
            ref={canvasRef}
            width={ARENA_W}
            height={ARENA_H}
            onPointerMove={handlePointerMove}
            className="block h-auto w-full touch-none select-none"
          />

          {phase !== "playing" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/65 p-6 text-center backdrop-blur-xs">
              <h3 className="font-display text-2xl font-bold tracking-tight text-white">
                {phase === "gameover"
                  ? "Kết thúc lượt chơi"
                  : phase === "paused"
                    ? "Đang tạm dừng"
                    : "Bắt Năng Lượng One GPT"}
              </h3>
              <p className="mt-2 max-w-md text-sm text-slate-300">
                {phase === "gameover"
                  ? `Bạn đạt ${score} điểm · Kỷ lục cá nhân: ${bestScore} điểm.`
                  : "Di chuyển bằng chuột, cảm ứng hoặc phím mũi tên (A / D). Nhấn Shift / Space để lướt nhanh."}
              </p>
              <button
                type="button"
                onClick={phase === "paused" ? togglePause : startGame}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#1D4ED8]"
              >
                {phase === "paused" ? (
                  <>
                    <Play className="h-4 w-4" /> Tiếp tục
                  </>
                ) : phase === "gameover" ? (
                  <>
                    <RotateCcw className="h-4 w-4" /> Chơi lại
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" /> Bắt đầu chơi
                  </>
                )}
              </button>
            </div>
          )}

          {phase === "playing" && (
            <button
              type="button"
              onClick={togglePause}
              title="Tạm dừng (P)"
              className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-900/70 text-white backdrop-blur-xs transition-colors hover:bg-slate-800"
            >
              <Pause className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
