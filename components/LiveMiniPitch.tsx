import React, { Component, Suspense, useEffect, useRef, useState } from 'react';

const LiveMiniPitch3D = React.lazy(() => import('./pitch3d/LiveMiniPitch3D'));

function canUseWebGL3D(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { powerPreference: 'default' }) ||
      canvas.getContext('webgl', { powerPreference: 'default' });
    return Boolean(gl);
  } catch {
    return false;
  }
}

interface PitchErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface PitchErrorBoundaryState {
  hasError: boolean;
}

class PitchErrorBoundary extends Component<PitchErrorBoundaryProps, PitchErrorBoundaryState> {
  state: PitchErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): PitchErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

interface Vec2 {
  x: number;
  y: number;
}

interface KeyframePlayer {
  id: string;
  team: 'red' | 'blue';
  isGK?: boolean;
  skin: string;
  hair: string;
  number: string;
  path: Vec2[];
}

// Campo em leve perspectiva de transmissão (viewBox 640 x 320)
// 7 contra 7 autêntico: 6 jogadores de linha + 1 goleiro por equipe
const LOOP_DURATION_MS = 14500;

const PLAYERS: KeyframePlayer[] = [
  // === TIME VERMELHO (Ousadia) - Goleiro + 6 Linha ===
  {
    id: 'r-gk',
    team: 'red',
    isGK: true,
    skin: '#f1c27d',
    hair: '#292524',
    number: '1',
    path: [
      { x: 96, y: 186 },
      { x: 100, y: 174 },
      { x: 102, y: 196 },
      { x: 98, y: 184 },
      { x: 96, y: 186 },
      { x: 104, y: 192 }, // estica/salta na defesa!
      { x: 98, y: 178 },
      { x: 96, y: 186 },
    ],
  },
  {
    id: 'r-1',
    team: 'red',
    skin: '#c68642',
    hair: '#1c1917',
    number: '3',
    path: [
      { x: 176, y: 132 },
      { x: 222, y: 122 },
      { x: 268, y: 138 },
      { x: 242, y: 156 },
      { x: 194, y: 142 },
      { x: 158, y: 154 },
      { x: 192, y: 126 },
      { x: 176, y: 132 },
    ],
  },
  {
    id: 'r-2',
    team: 'red',
    skin: '#e0ac69',
    hair: '#451a03',
    number: '4',
    path: [
      { x: 170, y: 244 },
      { x: 224, y: 252 },
      { x: 274, y: 234 },
      { x: 250, y: 220 },
      { x: 202, y: 232 },
      { x: 162, y: 218 },
      { x: 198, y: 248 },
      { x: 170, y: 244 },
    ],
  },
  {
    id: 'r-3',
    team: 'red',
    skin: '#8d5524',
    hair: '#0c0a09',
    number: '8',
    path: [
      { x: 256, y: 188 },
      { x: 318, y: 170 },
      { x: 374, y: 196 },
      { x: 348, y: 216 },
      { x: 288, y: 184 },
      { x: 232, y: 194 },
      { x: 294, y: 164 },
      { x: 256, y: 188 },
    ],
  },
  {
    id: 'r-4',
    team: 'red',
    skin: '#f1c27d',
    hair: '#78350f',
    number: '7',
    path: [
      { x: 332, y: 118 },
      { x: 398, y: 112 },
      { x: 448, y: 132 },
      { x: 430, y: 156 },
      { x: 362, y: 130 },
      { x: 300, y: 136 },
      { x: 372, y: 116 },
      { x: 332, y: 118 },
    ],
  },
  {
    id: 'r-5',
    team: 'red',
    skin: '#c68642',
    hair: '#1c1917',
    number: '11',
    path: [
      { x: 336, y: 258 },
      { x: 392, y: 246 },
      { x: 436, y: 224 },
      { x: 462, y: 206 },
      { x: 382, y: 236 },
      { x: 316, y: 248 },
      { x: 368, y: 260 },
      { x: 336, y: 258 },
    ],
  },
  {
    id: 'r-6',
    team: 'red',
    skin: '#e0ac69',
    hair: '#1c1917',
    number: '9',
    path: [
      { x: 406, y: 186 },
      { x: 444, y: 160 },
      { x: 478, y: 174 },
      { x: 500, y: 182 }, // finaliza para o GOL!
      { x: 430, y: 188 },
      { x: 368, y: 178 },
      { x: 422, y: 172 },
      { x: 406, y: 186 },
    ],
  },

  // === TIME AZUL (Alegria) - Goleiro + 6 Linha ===
  {
    id: 'b-gk',
    team: 'blue',
    isGK: true,
    skin: '#e0ac69',
    hair: '#292524',
    number: '12',
    path: [
      { x: 544, y: 186 },
      { x: 540, y: 170 },
      { x: 542, y: 194 },
      { x: 546, y: 208 }, // tenta buscar no cantinho
      { x: 544, y: 186 },
      { x: 538, y: 176 },
      { x: 542, y: 194 },
      { x: 544, y: 186 },
    ],
  },
  {
    id: 'b-1',
    team: 'blue',
    skin: '#f1c27d',
    hair: '#451a03',
    number: '2',
    path: [
      { x: 468, y: 132 },
      { x: 442, y: 124 },
      { x: 464, y: 150 },
      { x: 454, y: 160 },
      { x: 400, y: 138 },
      { x: 350, y: 128 },
      { x: 420, y: 132 },
      { x: 468, y: 132 },
    ],
  },
  {
    id: 'b-2',
    team: 'blue',
    skin: '#8d5524',
    hair: '#0c0a09',
    number: '6',
    path: [
      { x: 466, y: 244 },
      { x: 434, y: 236 },
      { x: 458, y: 218 },
      { x: 472, y: 232 },
      { x: 412, y: 242 },
      { x: 342, y: 248 },
      { x: 416, y: 246 },
      { x: 466, y: 244 },
    ],
  },
  {
    id: 'b-3',
    team: 'blue',
    skin: '#c68642',
    hair: '#1c1917',
    number: '5',
    path: [
      { x: 392, y: 188 },
      { x: 364, y: 176 },
      { x: 408, y: 194 },
      { x: 396, y: 204 },
      { x: 318, y: 186 },
      { x: 264, y: 174 },
      { x: 338, y: 184 },
      { x: 392, y: 188 },
    ],
  },
  {
    id: 'b-4',
    team: 'blue',
    skin: '#f1c27d',
    hair: '#92400e',
    number: '10',
    path: [
      { x: 312, y: 118 },
      { x: 280, y: 124 },
      { x: 316, y: 142 },
      { x: 300, y: 152 },
      { x: 230, y: 136 },
      { x: 192, y: 122 },
      { x: 262, y: 118 },
      { x: 312, y: 118 },
    ],
  },
  {
    id: 'b-5',
    team: 'blue',
    skin: '#e0ac69',
    hair: '#1c1917',
    number: '17',
    path: [
      { x: 306, y: 256 },
      { x: 282, y: 246 },
      { x: 314, y: 228 },
      { x: 294, y: 240 },
      { x: 214, y: 224 },
      { x: 168, y: 204 },
      { x: 246, y: 244 },
      { x: 306, y: 256 },
    ],
  },
  {
    id: 'b-6',
    team: 'blue',
    skin: '#c68642',
    hair: '#292524',
    number: '9',
    path: [
      { x: 236, y: 188 },
      { x: 212, y: 180 },
      { x: 248, y: 194 },
      { x: 226, y: 188 },
      { x: 170, y: 190 },
      { x: 134, y: 184 }, // chute defendido pelo goleiro vermelho
      { x: 192, y: 192 },
      { x: 236, y: 188 },
    ],
  },
];

const BALL_KEYFRAMES: Array<{ t: number; x: number; y: number; lift?: number }> = [
  { t: 0.0, x: 320, y: 188, lift: 0 },
  { t: 0.06, x: 260, y: 186, lift: 0.35 },
  { t: 0.13, x: 228, y: 126, lift: 0.75 },
  { t: 0.21, x: 396, y: 116, lift: 1.0 },
  { t: 0.29, x: 446, y: 158, lift: 0.55 },
  { t: 0.36, x: 498, y: 184, lift: 0.3 },
  { t: 0.42, x: 562, y: 176, lift: 0.9 }, // GOL na rede direita!
  { t: 0.49, x: 558, y: 188, lift: 0.15 },
  { t: 0.56, x: 320, y: 188, lift: 0.5 }, // bola volta ao meio
  { t: 0.63, x: 286, y: 186, lift: 0.25 },
  { t: 0.70, x: 214, y: 222, lift: 0.75 },
  { t: 0.77, x: 138, y: 184, lift: 0.95 }, // chute azul defendido pelo GK vermelho
  { t: 0.84, x: 108, y: 182, lift: 0.3 },
  { t: 0.92, x: 222, y: 170, lift: 0.8 },
  { t: 1.0, x: 320, y: 188, lift: 0 },
];

const CONFETTI_PIECES = [
  { dx: -44, dy: -28, color: '#facc15', r: 3.2 },
  { dx: 46, dy: -32, color: '#ffffff', r: 3.0 },
  { dx: -30, dy: -46, color: '#e30613', r: 2.8 },
  { dx: 28, dy: -44, color: '#38bdf8', r: 2.8 },
  { dx: -52, dy: 8, color: '#fb7185', r: 2.6 },
  { dx: 54, dy: 10, color: '#facc15', r: 2.6 },
  { dx: -16, dy: -52, color: '#ffffff', r: 2.5 },
  { dx: 18, dy: -50, color: '#34d399', r: 2.5 },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function samplePath(path: Vec2[], progress: number): { x: number; y: number; dx: number } {
  const n = path.length - 1;
  const scaled = Math.max(0, Math.min(1, progress)) * n;
  const idx = Math.min(Math.floor(scaled), n - 1);
  const localT = smoothstep(scaled - idx);
  return {
    x: lerp(path[idx].x, path[idx + 1].x, localT),
    y: lerp(path[idx].y, path[idx + 1].y, localT),
    dx: path[idx + 1].x - path[idx].x,
  };
}

function sampleBall(progress: number): { x: number; y: number; lift: number } {
  for (let i = 0; i < BALL_KEYFRAMES.length - 1; i++) {
    const k0 = BALL_KEYFRAMES[i];
    const k1 = BALL_KEYFRAMES[i + 1];
    if (progress >= k0.t && progress <= k1.t) {
      const span = k1.t - k0.t || 1;
      const u = (progress - k0.t) / span;
      const eased = smoothstep(u);
      const arc = Math.sin(u * Math.PI) * (k1.lift ?? 0);
      return {
        x: lerp(k0.x, k1.x, eased),
        y: lerp(k0.y, k1.y, eased),
        lift: arc,
      };
    }
  }
  return { x: 320, y: 188, lift: 0 };
}

const SvgPitchFallback: React.FC = () => {
  const playerRefs = useRef<Record<string, SVGGElement | null>>({});
  const leftLegRefs = useRef<Record<string, SVGLineElement | null>>({});
  const rightLegRefs = useRef<Record<string, SVGLineElement | null>>({});
  const leftArmRefs = useRef<Record<string, SVGLineElement | null>>({});
  const rightArmRefs = useRef<Record<string, SVGLineElement | null>>({});
  const ballRef = useRef<SVGGElement | null>(null);
  const ballShadowRef = useRef<SVGEllipseElement | null>(null);
  const goalFlashRef = useRef<SVGGElement | null>(null);
  const rightNetRef = useRef<SVGPathElement | null>(null);
  const scoreRedRef = useRef<SVGTextElement | null>(null);
  const confettiRefs = useRef<Array<SVGCircleElement | null>>([]);
  const flagLeftRef = useRef<SVGPathElement | null>(null);
  const flagRightRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const applyFrame = (progress: number, timeMs: number) => {
      const inGoal = progress >= 0.415 && progress <= 0.525;
      const isCelebrating = progress >= 0.42 && progress <= 0.52;

      if (scoreRedRef.current) {
        scoreRedRef.current.textContent = progress >= 0.42 && progress < 0.96 ? '1' : '0';
      }

      // Bandeirinhas balançando com o vento
      const wave = Math.sin(timeMs * 0.008) * 3;
      if (flagLeftRef.current) {
        flagLeftRef.current.setAttribute('d', `M66,74 L${78 + wave},${78 + wave * 0.4} L66,83 Z`);
      }
      if (flagRightRef.current) {
        flagRightRef.current.setAttribute('d', `M574,74 L${562 + wave},${78 - wave * 0.4} L574,83 Z`);
      }

      for (let i = 0; i < PLAYERS.length; i++) {
        const player = PLAYERS[i];
        const node = playerRefs.current[player.id];
        if (!node) continue;

        const pos = samplePath(player.path, progress);
        // Perspectiva leve: jogadores mais ao fundo ficam um pouquinho menores
        const depthScale = 0.86 + ((pos.y - 95) / 185) * 0.24;
        const speedFactor = Math.min(1, Math.abs(pos.dx) / 28);
        const phase = timeMs * 0.014 + i * 1.15;
        const isStrikerCelebrating = isCelebrating && player.id === 'r-6';
        const bounce = isStrikerCelebrating
          ? Math.abs(Math.sin(timeMs * 0.02)) * 7
          : Math.abs(Math.sin(phase)) * (1.5 + speedFactor * 2.1);

        // Vira o bonequinho conforme direção do time / corrida
        const facing = Math.abs(pos.dx) > 4 ? (pos.dx >= 0 ? 1 : -1) : player.team === 'red' ? 1 : -1;

        node.setAttribute(
          'transform',
          `translate(${pos.x.toFixed(1)}, ${(pos.y - bounce).toFixed(1)}) scale(${(depthScale * facing).toFixed(2)}, ${depthScale.toFixed(2)})`
        );

        const swing = Math.sin(phase) * (3 + speedFactor * 4.5);
        const lLeg = leftLegRefs.current[player.id];
        const rLeg = rightLegRefs.current[player.id];
        const lArm = leftArmRefs.current[player.id];
        const rArm = rightArmRefs.current[player.id];

        if (lLeg && rLeg) {
          lLeg.setAttribute('x2', (-3 + swing).toFixed(1));
          rLeg.setAttribute('x2', (3 - swing).toFixed(1));
        }

        if (lArm && rArm) {
          if (isStrikerCelebrating) {
            // Braços para cima comemorando o gol!
            lArm.setAttribute('x2', '-9');
            lArm.setAttribute('y2', '-22');
            rArm.setAttribute('x2', '9');
            rArm.setAttribute('y2', '-22');
          } else {
            lArm.setAttribute('x2', (-8 - swing * 0.55).toFixed(1));
            lArm.setAttribute('y2', (-8 + Math.abs(swing) * 0.25).toFixed(1));
            rArm.setAttribute('x2', (8 + swing * 0.55).toFixed(1));
            rArm.setAttribute('y2', (-8 + Math.abs(swing) * 0.25).toFixed(1));
          }
        }
      }

      const ball = sampleBall(progress);
      if (ballRef.current) {
        const spin = (timeMs * 0.45) % 360;
        const scale = 0.96 + ball.lift * 0.28;
        const yLift = ball.y - ball.lift * 12;
        ballRef.current.setAttribute(
          'transform',
          `translate(${ball.x.toFixed(1)}, ${yLift.toFixed(1)}) rotate(${spin.toFixed(0)}) scale(${scale.toFixed(2)})`
        );
      }
      if (ballShadowRef.current) {
        ballShadowRef.current.setAttribute('cx', ball.x.toFixed(1));
        ballShadowRef.current.setAttribute('cy', (ball.y + 4).toFixed(1));
        ballShadowRef.current.setAttribute('rx', (5.5 - ball.lift * 1.4).toFixed(2));
        ballShadowRef.current.setAttribute('ry', (2.6 - ball.lift * 0.7).toFixed(2));
      }

      // Rede balançando quando a bola entra
      if (rightNetRef.current) {
        const ripple =
          progress >= 0.415 && progress <= 0.48
            ? Math.sin(((progress - 0.415) / 0.065) * Math.PI) * 7
            : 0;
        rightNetRef.current.setAttribute(
          'd',
          `M556,154 L${(582 + ripple).toFixed(1)},150 L${(588 + ripple).toFixed(1)},216 L568,220 Z`
        );
      }

      // Efeito GOOOL! + confetes
      if (goalFlashRef.current) {
        if (inGoal) {
          const local = (progress - 0.415) / (0.525 - 0.415);
          const alpha = Math.sin(local * Math.PI);
          const popScale = 0.85 + Math.min(1, local * 4) * 0.2;
          goalFlashRef.current.setAttribute('opacity', Math.min(1, alpha * 1.3).toFixed(2));
          goalFlashRef.current.setAttribute(
            'transform',
            `translate(320, 152) scale(${popScale.toFixed(2)})`
          );

          CONFETTI_PIECES.forEach((c, idx) => {
            const dot = confettiRefs.current[idx];
            if (!dot) return;
            const spread = 0.35 + local * 0.95;
            dot.setAttribute('cx', (c.dx * spread).toFixed(1));
            dot.setAttribute('cy', (c.dy * spread + local * local * 18).toFixed(1));
            dot.setAttribute('opacity', (1 - local * 0.7).toFixed(2));
          });
        } else {
          goalFlashRef.current.setAttribute('opacity', '0');
        }
      }
    };

    if (reducedMotion) {
      applyFrame(0.24, 0);
      return;
    }

    let rafId = 0;
    let startTime = performance.now();
    let isPaused = false;

    const tick = (now: number) => {
      if (isPaused) return;
      const elapsed = now - startTime;
      applyFrame((elapsed % LOOP_DURATION_MS) / LOOP_DURATION_MS, elapsed);
      rafId = requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        isPaused = true;
        cancelAnimationFrame(rafId);
      } else {
        isPaused = false;
        startTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    rafId = requestAnimationFrame(tick);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <svg
      viewBox="0 0 640 320"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full block select-none"
      role="img"
      aria-label="Campinho animado com dois times de bonequinhos 7 contra 7 jogando bola"
    >
      <defs>
        <linearGradient id="oa-sky-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f294d" />
          <stop offset="55%" stopColor="#163e6c" />
          <stop offset="100%" stopColor="#0c4a34" />
        </linearGradient>
        <linearGradient id="oa-grass-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22a559" />
          <stop offset="50%" stopColor="#1c934e" />
          <stop offset="100%" stopColor="#147a3f" />
        </linearGradient>
        <linearGradient id="oa-gol-pill" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#e30613" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#e30613" />
        </linearGradient>
        <pattern id="oa-croatia-board" width="16" height="16" patternUnits="userSpaceOnUse">
          <rect width="8" height="8" fill="#e30613" />
          <rect x="8" y="0" width="8" height="8" fill="#ffffff" />
          <rect x="0" y="8" width="8" height="8" fill="#ffffff" />
          <rect x="8" y="8" width="8" height="8" fill="#e30613" />
        </pattern>
      </defs>

      {/* Céu / Fundo de estádio diurno vibrante */}
      <rect width="640" height="320" fill="url(#oa-sky-bg)" />

      {/* Placas laterais quadriculadas Croácia O&A */}
      <rect x="52" y="54" width="536" height="22" rx="4" fill="#003a75" stroke="#ffffff" strokeWidth="1.5" opacity="0.96" />
      <rect x="54" y="56" width="84" height="18" rx="2" fill="url(#oa-croatia-board)" />
      <rect x="502" y="56" width="84" height="18" rx="2" fill="url(#oa-croatia-board)" />
      <text
        x="320"
        y="69"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="11"
        fontWeight="900"
        fontFamily="'Barlow Condensed', 'Plus Jakarta Sans', sans-serif"
        letterSpacing="2.2"
      >
        OUSADIA &amp; ALEGRIA • GRANJA CANTINHO DO CÉU
      </text>

      {/* Refletores sutis no topo */}
      <circle cx="95" cy="24" r="34" fill="#fde68a" opacity="0.16" />
      <circle cx="545" cy="24" r="34" fill="#fde68a" opacity="0.16" />

      {/* Placar compacto ao vivo na parte superior */}
      <g transform="translate(320, 29)">
        <rect x="-78" y="-15" width="156" height="28" rx="14" fill="rgba(10,25,47,0.88)" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />
        <rect x="-66" y="-7" width="12" height="12" rx="3" fill="#e30613" stroke="#fff" strokeWidth="1" />
        <text x="-46" y="3" fill="#ffffff" fontSize="11" fontWeight="800" fontFamily="'Plus Jakarta Sans', sans-serif">
          OUS
        </text>
        <text ref={scoreRedRef} x="-11" y="4" textAnchor="middle" fill="#fde047" fontSize="14" fontWeight="900" fontFamily="'Barlow Condensed', sans-serif">
          0
        </text>
        <text x="0" y="3" textAnchor="middle" fill="rgba(255,255,255,0.65)" fontSize="11" fontWeight="800">
          ×
        </text>
        <text x="11" y="4" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="900" fontFamily="'Barlow Condensed', sans-serif">
          0
        </text>
        <text x="24" y="3" fill="#ffffff" fontSize="11" fontWeight="800" fontFamily="'Plus Jakarta Sans', sans-serif">
          ALE
        </text>
        <rect x="54" y="-7" width="12" height="12" rx="3" fill="#1d5daf" stroke="#fff" strokeWidth="1" />
      </g>

      {/* Gramado em leve perspectiva 3D */}
      <polygon points="64,84 576,84 618,292 22,292" fill="url(#oa-grass-grad)" />
      {/* Base/borda do campo */}
      <polygon points="22,292 618,292 618,306 22,306" fill="#0d542b" />

      {/* Listras verticais de corte do gramado (acompanhando perspectiva) */}
      <g opacity="0.11" fill="#ffffff">
        <polygon points="64,84 128,84 96,292 22,292" />
        <polygon points="192,84 256,84 245,292 171,292" />
        <polygon points="320,84 384,84 394,292 320,292" />
        <polygon points="448,84 512,84 543,292 469,292" />
      </g>

      {/* Marcações brancas em perspectiva */}
      <g stroke="rgba(255,255,255,0.88)" strokeWidth="2.2" fill="none" strokeLinejoin="round">
        {/* Perímetro */}
        <polygon points="74,94 566,94 602,282 38,282" />
        {/* Linha central */}
        <line x1="320" y1="94" x2="320" y2="282" />
        {/* Círculo central elíptico */}
        <ellipse cx="320" cy="186" rx="46" ry="30" />
        <circle cx="320" cy="186" r="3" fill="#ffffff" stroke="none" />

        {/* Área esquerda */}
        <polygon points="62,138 148,138 140,236 46,236" />
        <polygon points="66,162 106,162 102,212 58,212" />
        <circle cx="122" cy="186" r="2.2" fill="#ffffff" stroke="none" />

        {/* Área direita */}
        <polygon points="578,138 492,138 500,236 594,236" />
        <polygon points="574,162 534,162 538,212 582,212" />
        <circle cx="518" cy="186" r="2.2" fill="#ffffff" stroke="none" />
      </g>

      {/* Bandeirinhas de escanteio */}
      <g>
        <line x1="66" y1="94" x2="66" y2="74" stroke="#f8fafc" strokeWidth="1.6" />
        <path ref={flagLeftRef} d="M66,74 L78,78 L66,83 Z" fill="#e30613" />
        <line x1="574" y1="94" x2="574" y2="74" stroke="#f8fafc" strokeWidth="1.6" />
        <path ref={flagRightRef} d="M574,74 L562,78 L574,83 Z" fill="#e30613" />
      </g>

      {/* Trave Esquerda */}
      <g>
        <path d="M84,154 L58,150 L52,216 L72,220 Z" fill="rgba(255,255,255,0.22)" stroke="#ffffff" strokeWidth="2.4" strokeLinejoin="round" />
        <line x1="66" y1="152" x2="60" y2="218" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
        <line x1="75" y1="153" x2="69" y2="219" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
        <line x1="56" y1="173" x2="80" y2="176" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
        <line x1="54" y1="196" x2="77" y2="198" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
      </g>

      {/* Trave Direita (com rede animada no gol!) */}
      <g>
        <path ref={rightNetRef} d="M556,154 L582,150 L588,216 L568,220 Z" fill="rgba(255,255,255,0.22)" stroke="#ffffff" strokeWidth="2.4" strokeLinejoin="round" />
        <line x1="566" y1="153" x2="572" y2="219" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
        <line x1="575" y1="152" x2="581" y2="218" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
        <line x1="560" y1="176" x2="584" y2="173" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
        <line x1="563" y1="198" x2="586" y2="196" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
      </g>

      {/* 14 Bonequinhos articulados (6 linha + 1 goleiro por time) */}
      {PLAYERS.map((player) => {
        const isRed = player.team === 'red';
        const jerseyColor = player.isGK
          ? isRed
            ? '#f59e0b'
            : '#10b981'
          : isRed
            ? '#e30613'
            : '#003a75';
        const shortsColor = player.isGK ? '#0f172a' : isRed ? '#ffffff' : '#e2e8f0';
        const startPos = player.path[0];

        return (
          <g
            key={player.id}
            ref={(el) => {
              playerRefs.current[player.id] = el;
            }}
            transform={`translate(${startPos.x}, ${startPos.y})`}
          >
            {/* Sombra no gramado */}
            <ellipse cx="0" cy="4" rx="9" ry="3.6" fill="rgba(5,46,22,0.48)" />

            {/* Pernas animadas + chuteiras */}
            <line
              ref={(el) => {
                leftLegRefs.current[player.id] = el;
              }}
              x1="-3"
              y1="-5"
              x2="-4"
              y2="3"
              stroke={shortsColor}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <line
              ref={(el) => {
                rightLegRefs.current[player.id] = el;
              }}
              x1="3"
              y1="-5"
              x2="4"
              y2="3"
              stroke={shortsColor}
              strokeWidth="3.2"
              strokeLinecap="round"
            />

            {/* Braços animados */}
            <line
              ref={(el) => {
                leftArmRefs.current[player.id] = el;
              }}
              x1="-5"
              y1="-14"
              x2="-9"
              y2="-8"
              stroke={player.isGK ? '#ffffff' : player.skin}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <line
              ref={(el) => {
                rightArmRefs.current[player.id] = el;
              }}
              x1="5"
              y1="-14"
              x2="9"
              y2="-8"
              stroke={player.isGK ? '#ffffff' : player.skin}
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            {/* Calção */}
            <rect x="-5.5" y="-8.5" width="11" height="5" rx="2" fill={shortsColor} stroke="#0f172a" strokeWidth="0.6" />

            {/* Camisa / tronco */}
            <rect x="-6.5" y="-18" width="13" height="11" rx="3.5" fill={jerseyColor} stroke="#ffffff" strokeWidth="1" />
            {/* Detalhe da camisa: quadriculado sutil no vermelho, faixa diagonal/branca no azul */}
            {!player.isGK && isRed && (
              <>
                <rect x="-4" y="-16" width="4" height="4" fill="#ffffff" opacity="0.85" />
                <rect x="0" y="-12" width="4" height="4" fill="#ffffff" opacity="0.85" />
              </>
            )}
            {!player.isGK && !isRed && (
              <rect x="-5" y="-13.5" width="10" height="2.6" rx="1" fill="#60a5fa" opacity="0.85" />
            )}

            {/* Cabeça */}
            <circle cx="0" cy="-23.5" r="5.6" fill={player.skin} stroke="#0f172a" strokeWidth="0.7" />
            {/* Cabelo */}
            <path d="M-5.5,-24.2 A5.6,5.6 0 0,1 5.5,-24.2 L4.5,-26.5 L0,-27.2 L-4.5,-26.5 Z" fill={player.hair} />
            {/* Olhos expressivos apontando para a direção da corrida */}
            <circle cx="2" cy="-22.6" r="0.85" fill="#0f172a" />
            <circle cx="-0.4" cy="-22.6" r="0.75" fill="#0f172a" />
          </g>
        );
      })}

      {/* Sombra da bola */}
      <ellipse ref={ballShadowRef} cx="320" cy="192" rx="5.5" ry="2.6" fill="rgba(5,46,22,0.52)" />

      {/* Bola clássica */}
      <g ref={ballRef} transform="translate(320, 188)">
        <circle r="5.4" fill="#ffffff" stroke="#0f172a" strokeWidth="1" />
        <polygon points="0,-2.8 2.5,-0.8 1.5,2.2 -1.5,2.2 -2.5,-0.8" fill="#0f172a" />
      </g>

      {/* Celebração GOOOL! com confetes */}
      <g ref={goalFlashRef} opacity="0" transform="translate(320, 152)">
        {CONFETTI_PIECES.map((c, idx) => (
          <circle
            key={idx}
            ref={(el) => {
              confettiRefs.current[idx] = el;
            }}
            cx={c.dx}
            cy={c.dy}
            r={c.r}
            fill={c.color}
          />
        ))}
        <rect x="-64" y="-21" width="128" height="40" rx="20" fill="url(#oa-gol-pill)" stroke="#ffffff" strokeWidth="2.5" />
        <text
          x="0"
          y="7"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="21"
          fontWeight="900"
          fontFamily="'Barlow Condensed', 'Plus Jakarta Sans', sans-serif"
          letterSpacing="2.4"
        >
          GOOOL! ⚽
        </text>
      </g>
    </svg>
  );
};

export const LiveMiniPitch: React.FC = () => {
  const [use3D, setUse3D] = useState(false);

  useEffect(() => {
    setUse3D(canUseWebGL3D());
  }, []);

  if (!use3D) {
    return <SvgPitchFallback />;
  }

  return (
    <PitchErrorBoundary fallback={<SvgPitchFallback />}>
      <Suspense fallback={<SvgPitchFallback />}>
        <LiveMiniPitch3D />
      </Suspense>
    </PitchErrorBoundary>
  );
};

export default LiveMiniPitch;
