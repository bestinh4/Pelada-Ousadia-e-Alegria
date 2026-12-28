import React, { useEffect, useRef } from 'react';

interface Vec2 {
  x: number;
  y: number;
}

interface KeyframePlayer {
  id: string;
  team: 'red' | 'blue';
  isGK?: boolean;
  path: Vec2[];
}

// Coordenadas no viewBox 600 x 300 (campo centralizado em x: 52..548, y: 26..274)
// 7 vs 7 autêntico: 6 jogadores de linha + 1 goleiro por equipe
const LOOP_DURATION_MS = 14000;

const PLAYERS: KeyframePlayer[] = [
  // === TIME VERMELHO (Ousadia) - 1 Goleiro + 6 Linha ===
  {
    id: 'r-gk',
    team: 'red',
    isGK: true,
    path: [
      { x: 74, y: 150 },
      { x: 78, y: 136 },
      { x: 80, y: 162 },
      { x: 76, y: 146 },
      { x: 74, y: 150 },
      { x: 80, y: 158 },
      { x: 75, y: 140 },
      { x: 74, y: 150 },
    ],
  },
  {
    id: 'r-1',
    team: 'red',
    path: [
      { x: 148, y: 92 },
      { x: 196, y: 80 },
      { x: 245, y: 96 },
      { x: 222, y: 118 },
      { x: 170, y: 102 },
      { x: 132, y: 120 },
      { x: 166, y: 86 },
      { x: 148, y: 92 },
    ],
  },
  {
    id: 'r-2',
    team: 'red',
    path: [
      { x: 148, y: 208 },
      { x: 202, y: 218 },
      { x: 256, y: 198 },
      { x: 235, y: 184 },
      { x: 182, y: 196 },
      { x: 138, y: 182 },
      { x: 176, y: 212 },
      { x: 148, y: 208 },
    ],
  },
  {
    id: 'r-3',
    team: 'red',
    path: [
      { x: 232, y: 150 },
      { x: 298, y: 134 },
      { x: 356, y: 158 },
      { x: 330, y: 178 },
      { x: 268, y: 146 },
      { x: 210, y: 156 },
      { x: 274, y: 126 },
      { x: 232, y: 150 },
    ],
  },
  {
    id: 'r-4',
    team: 'red',
    path: [
      { x: 310, y: 74 },
      { x: 382, y: 68 },
      { x: 438, y: 88 },
      { x: 416, y: 114 },
      { x: 342, y: 88 },
      { x: 280, y: 94 },
      { x: 354, y: 72 },
      { x: 310, y: 74 },
    ],
  },
  {
    id: 'r-5',
    team: 'red',
    path: [
      { x: 316, y: 224 },
      { x: 374, y: 212 },
      { x: 422, y: 190 },
      { x: 452, y: 172 },
      { x: 368, y: 202 },
      { x: 294, y: 216 },
      { x: 348, y: 228 },
      { x: 316, y: 224 },
    ],
  },
  {
    id: 'r-6',
    team: 'red',
    path: [
      { x: 396, y: 150 },
      { x: 430, y: 126 },
      { x: 468, y: 140 },
      { x: 492, y: 146 },
      { x: 420, y: 152 },
      { x: 352, y: 142 },
      { x: 412, y: 136 },
      { x: 396, y: 150 },
    ],
  },

  // === TIME AZUL (Alegria) - 1 Goleiro + 6 Linha ===
  {
    id: 'b-gk',
    team: 'blue',
    isGK: true,
    path: [
      { x: 526, y: 150 },
      { x: 522, y: 134 },
      { x: 522, y: 158 },
      { x: 528, y: 170 }, // pula tentando defender o gol
      { x: 526, y: 150 },
      { x: 520, y: 140 },
      { x: 524, y: 158 },
      { x: 526, y: 150 },
    ],
  },
  {
    id: 'b-1',
    team: 'blue',
    path: [
      { x: 450, y: 92 },
      { x: 426, y: 84 },
      { x: 448, y: 112 },
      { x: 438, y: 122 },
      { x: 382, y: 98 },
      { x: 332, y: 88 },
      { x: 404, y: 92 },
      { x: 450, y: 92 },
    ],
  },
  {
    id: 'b-2',
    team: 'blue',
    path: [
      { x: 450, y: 208 },
      { x: 418, y: 200 },
      { x: 442, y: 184 },
      { x: 458, y: 196 },
      { x: 396, y: 208 },
      { x: 320, y: 214 },
      { x: 398, y: 212 },
      { x: 450, y: 208 },
    ],
  },
  {
    id: 'b-3',
    team: 'blue',
    path: [
      { x: 372, y: 150 },
      { x: 344, y: 138 },
      { x: 390, y: 156 },
      { x: 378, y: 168 },
      { x: 300, y: 150 },
      { x: 244, y: 138 },
      { x: 318, y: 148 },
      { x: 372, y: 150 },
    ],
  },
  {
    id: 'b-4',
    team: 'blue',
    path: [
      { x: 288, y: 76 },
      { x: 256, y: 82 },
      { x: 294, y: 102 },
      { x: 280, y: 114 },
      { x: 206, y: 96 },
      { x: 166, y: 82 },
      { x: 238, y: 78 },
      { x: 288, y: 76 },
    ],
  },
  {
    id: 'b-5',
    team: 'blue',
    path: [
      { x: 286, y: 224 },
      { x: 262, y: 212 },
      { x: 296, y: 196 },
      { x: 274, y: 208 },
      { x: 192, y: 190 },
      { x: 144, y: 168 },
      { x: 224, y: 212 },
      { x: 286, y: 224 },
    ],
  },
  {
    id: 'b-6',
    team: 'blue',
    path: [
      { x: 208, y: 150 },
      { x: 186, y: 142 },
      { x: 224, y: 158 },
      { x: 202, y: 150 },
      { x: 146, y: 152 },
      { x: 108, y: 144 }, // contra-ataque defendido pelo goleiro vermelho
      { x: 168, y: 154 },
      { x: 208, y: 150 },
    ],
  },
];

// Coreografia da bola: troca de passes do time vermelho -> finalização e GOL (t=0.41..0.48)
// -> saída do centro -> contra-ataque azul defendido pelo goleiro vermelho -> recomeço
const BALL_KEYFRAMES: Array<{ t: number; x: number; y: number; lift?: number }> = [
  { t: 0.0, x: 298, y: 150, lift: 0 },
  { t: 0.06, x: 236, y: 148, lift: 0.3 },
  { t: 0.13, x: 206, y: 86, lift: 0.7 },
  { t: 0.21, x: 380, y: 74, lift: 1.0 },
  { t: 0.29, x: 432, y: 118, lift: 0.5 },
  { t: 0.36, x: 486, y: 146, lift: 0.3 },
  { t: 0.42, x: 544, y: 138, lift: 0.9 }, // GOL na rede direita!
  { t: 0.48, x: 540, y: 148, lift: 0.2 },
  { t: 0.55, x: 300, y: 150, lift: 0.5 }, // bola volta ao meio
  { t: 0.62, x: 266, y: 150, lift: 0.2 },
  { t: 0.69, x: 190, y: 190, lift: 0.7 },
  { t: 0.77, x: 112, y: 148, lift: 0.9 }, // chute azul defendido pelo goleiro vermelho
  { t: 0.84, x: 84, y: 144, lift: 0.3 },
  { t: 0.92, x: 198, y: 134, lift: 0.8 },
  { t: 1.0, x: 298, y: 150, lift: 0 },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function samplePath(path: Vec2[], progress: number): Vec2 {
  const n = path.length - 1;
  const scaled = Math.max(0, Math.min(1, progress)) * n;
  const idx = Math.min(Math.floor(scaled), n - 1);
  const localT = smoothstep(scaled - idx);
  return {
    x: lerp(path[idx].x, path[idx + 1].x, localT),
    y: lerp(path[idx].y, path[idx + 1].y, localT),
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
  return { x: 300, y: 150, lift: 0 };
}

export const LiveMiniPitch: React.FC = () => {
  const playerRefs = useRef<Record<string, SVGGElement | null>>({});
  const ballRef = useRef<SVGGElement | null>(null);
  const ballShadowRef = useRef<SVGEllipseElement | null>(null);
  const goalFlashRef = useRef<SVGGElement | null>(null);
  const rightNetRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const applyFrame = (progress: number) => {
      for (const player of PLAYERS) {
        const node = playerRefs.current[player.id];
        if (!node) continue;
        const pos = samplePath(player.path, progress);
        node.setAttribute('transform', `translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`);
      }

      const ball = sampleBall(progress);
      if (ballRef.current) {
        const scale = 1 + ball.lift * 0.28;
        const yLift = ball.y - ball.lift * 7;
        ballRef.current.setAttribute(
          'transform',
          `translate(${ball.x.toFixed(1)}, ${yLift.toFixed(1)}) scale(${scale.toFixed(2)})`
        );
      }
      if (ballShadowRef.current) {
        ballShadowRef.current.setAttribute('cx', ball.x.toFixed(1));
        ballShadowRef.current.setAttribute('cy', (ball.y + 4).toFixed(1));
        ballShadowRef.current.setAttribute('rx', (4.5 - ball.lift * 1.1).toFixed(2));
        ballShadowRef.current.setAttribute('ry', (2.6 - ball.lift * 0.6).toFixed(2));
      }

      // Efeito suave de comemoração do gol (sem re-renderizar o React)
      if (goalFlashRef.current) {
        const inGoal = progress >= 0.415 && progress <= 0.51;
        if (inGoal) {
          const local = (progress - 0.415) / (0.51 - 0.415);
          const alpha = Math.sin(local * Math.PI);
          goalFlashRef.current.setAttribute('opacity', Math.min(1, alpha * 1.2).toFixed(2));
          const popScale = 0.88 + Math.min(1, local * 4) * 0.14;
          goalFlashRef.current.setAttribute(
            'transform',
            `translate(300, 140) scale(${popScale.toFixed(2)})`
          );
        } else {
          goalFlashRef.current.setAttribute('opacity', '0');
        }
      }

      if (rightNetRef.current) {
        const ripple = progress >= 0.41 && progress <= 0.47 ? Math.sin(((progress - 0.41) / 0.06) * Math.PI) * 5 : 0;
        rightNetRef.current.setAttribute(
          'd',
          `M548,122 L${(564 + ripple).toFixed(1)},122 L${(564 + ripple).toFixed(1)},178 L548,178`
        );
      }
    };

    if (reducedMotion) {
      applyFrame(0.24);
      return;
    }

    let rafId = 0;
    let startTime = performance.now();
    let isPaused = false;

    const tick = (now: number) => {
      if (isPaused) return;
      const elapsed = (now - startTime) % LOOP_DURATION_MS;
      applyFrame(elapsed / LOOP_DURATION_MS);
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
      viewBox="0 0 600 300"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full block select-none"
      role="img"
      aria-label="Animação de uma partida 7 contra 7 no campinho Ousadia e Alegria"
    >
      <defs>
        <radialGradient id="oa-stadium-glow" cx="50%" cy="48%" r="60%">
          <stop offset="0%" stopColor="#34d399" stopOpacity="0.24" />
          <stop offset="60%" stopColor="#065f46" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#022c22" stopOpacity="0.55" />
        </radialGradient>
        <linearGradient id="oa-pitch-base" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f6b43" />
          <stop offset="50%" stopColor="#14804f" />
          <stop offset="100%" stopColor="#0b5535" />
        </linearGradient>
        <filter id="oa-soft-shadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="1.8" stdDeviation="1.4" floodColor="#022c22" floodOpacity="0.55" />
        </filter>
        <linearGradient id="oa-gol-badge" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#e30613" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#e30613" />
        </linearGradient>
      </defs>

      {/* Fundo do estádio / gramado */}
      <rect width="600" height="300" fill="url(#oa-pitch-base)" />

      {/* Listras alternadas do gramado */}
      {Array.from({ length: 12 }).map((_, i) => (
        <rect
          key={i}
          x={i * 50}
          y="0"
          width="25"
          height="300"
          fill="#ffffff"
          opacity={i % 2 === 0 ? '0.055' : '0'}
        />
      ))}

      {/* Detalhes quadriculados sutis nas laterais (identidade Croácia O&A) */}
      <g opacity="0.18">
        {Array.from({ length: 6 }).map((_, i) => (
          <React.Fragment key={`chk-${i}`}>
            <rect x={i * 18} y="0" width="9" height="8" fill={i % 2 === 0 ? '#e30613' : '#ffffff'} />
            <rect x={492 + i * 18} y="0" width="9" height="8" fill={i % 2 === 0 ? '#ffffff' : '#e30613'} />
          </React.Fragment>
        ))}
      </g>

      {/* Iluminação de refletor */}
      <rect width="600" height="300" fill="url(#oa-stadium-glow)" />

      {/* Marcações oficiais do campinho */}
      <g stroke="rgba(255,255,255,0.72)" strokeWidth="2" fill="none">
        {/* Linhas laterais e de fundo */}
        <rect x="52" y="26" width="496" height="248" rx="4" />
        {/* Meio-campo */}
        <line x1="300" y1="26" x2="300" y2="274" />
        <circle cx="300" cy="150" r="38" />
        <circle cx="300" cy="150" r="3" fill="rgba(255,255,255,0.85)" stroke="none" />

        {/* Área esquerda */}
        <rect x="52" y="84" width="68" height="132" />
        <rect x="52" y="114" width="26" height="72" />
        <circle cx="102" cy="150" r="2.2" fill="rgba(255,255,255,0.85)" stroke="none" />
        <path d="M120,124 A30,30 0 0,1 120,176" />

        {/* Área direita */}
        <rect x="480" y="84" width="68" height="132" />
        <rect x="522" y="114" width="26" height="72" />
        <circle cx="498" cy="150" r="2.2" fill="rgba(255,255,255,0.85)" stroke="none" />
        <path d="M480,124 A30,30 0 0,0 480,176" />

        {/* Escanteios */}
        <path d="M52,36 A10,10 0 0,0 62,26" />
        <path d="M538,26 A10,10 0 0,0 548,36" />
        <path d="M52,264 A10,10 0 0,1 62,274" />
        <path d="M538,274 A10,10 0 0,1 548,264" />
      </g>

      {/* Traves e redes */}
      <g stroke="rgba(255,255,255,0.9)" strokeWidth="2.4" fill="rgba(255,255,255,0.14)">
        {/* Gol esquerdo */}
        <path d="M52,122 L36,122 L36,178 L52,178" />
        {/* Gol direito (reage ao gol!) */}
        <path ref={rightNetRef} d="M548,122 L564,122 L564,178 L548,178" />
      </g>

      {/* Jogadores (14 atletas: 6+1 vs 6+1) */}
      {PLAYERS.map((player) => {
        const isRed = player.team === 'red';
        const fill = player.isGK
          ? isRed
            ? '#f59e0b'
            : '#10b981'
          : isRed
            ? '#e30613'
            : '#003a75';
        const startPos = player.path[0];
        return (
          <g
            key={player.id}
            ref={(el) => {
              playerRefs.current[player.id] = el;
            }}
            transform={`translate(${startPos.x}, ${startPos.y})`}
            filter="url(#oa-soft-shadow)"
          >
            {/* Ombros / corpo estilizado */}
            <circle r={player.isGK ? 9 : 8} fill={fill} stroke="#ffffff" strokeWidth="2" />
            {/* Faixa sutil da camisa */}
            {!player.isGK && (
              <path
                d={isRed ? 'M-4,-3 L4,-3 L4,3 L-4,3 Z' : 'M-5,0 L5,0'}
                stroke="rgba(255,255,255,0.45)"
                strokeWidth={isRed ? '0' : '2.2'}
                fill={isRed ? 'rgba(255,255,255,0.28)' : 'none'}
              />
            )}
            {/* Cabeça */}
            <circle r="3.4" cy="-0.6" fill="#fde68a" opacity="0.95" />
          </g>
        );
      })}

      {/* Sombra da bola */}
      <ellipse ref={ballShadowRef} cx="298" cy="154" rx="4.5" ry="2.6" fill="rgba(2,44,34,0.5)" />

      {/* Bola */}
      <g ref={ballRef} transform="translate(298, 150)">
        <circle r="4.8" fill="#ffffff" stroke="#0f172a" strokeWidth="1" />
        <polygon points="0,-2.4 2.2,-0.7 1.4,1.9 -1.4,1.9 -2.2,-0.7" fill="#0f172a" />
      </g>

      {/* Celebração rápida de GOL */}
      <g ref={goalFlashRef} opacity="0" transform="translate(300, 140)">
        <rect x="-56" y="-19" width="112" height="36" rx="18" fill="url(#oa-gol-badge)" stroke="#ffffff" strokeWidth="2" />
        <text
          x="0"
          y="6"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="18"
          fontWeight="900"
          fontFamily="'Barlow Condensed', 'Plus Jakarta Sans', sans-serif"
          letterSpacing="2"
        >
          GOOOL! ⚽
        </text>
      </g>
    </svg>
  );
};

export default LiveMiniPitch;
