import React from 'react';
import { motion } from 'motion/react';

export const PAGE_TRANSITION_VARIANTS = {
  initial: { opacity: 0, y: 10, scale: 0.992 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.24,
      ease: [0.22, 1, 0.36, 1] as const,
    },
  },
  exit: {
    opacity: 0,
    y: -6,
    scale: 0.995,
    transition: {
      duration: 0.14,
      ease: [0.4, 0, 1, 1] as const,
    },
  },
};

export const PageLoadingSkeleton: React.FC = () => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    transition={{ duration: 0.18 }}
    className="w-full max-w-5xl mx-auto flex flex-col gap-3.5 py-2"
    aria-label="Carregando tela"
  >
    {/* Cabeçalho com shimmer suave */}
    <div className="w-full rounded-2xl bg-surface-container-lowest p-4 shadow-xs border border-surface-container-high/40 flex items-center gap-3 oa-shimmer-surface">
      <div className="w-11 h-11 rounded-xl bg-surface-container-high/70 shrink-0" />
      <div className="flex-1 flex flex-col gap-2">
        <div className="h-3.5 w-2/5 rounded-full bg-surface-container-high/80" />
        <div className="h-2.5 w-3/5 rounded-full bg-surface-container/80" />
      </div>
    </div>

    {/* Card principal */}
    <div className="w-full rounded-2xl bg-surface-container-lowest p-4 shadow-xs border border-surface-container-high/40 flex flex-col gap-3 oa-shimmer-surface">
      <div className="h-36 sm:h-44 w-full rounded-xl bg-surface-container/70" />
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div className="h-11 rounded-xl bg-surface-container-high/60" />
        <div className="h-11 rounded-xl bg-surface-container-high/60" />
        <div className="h-11 rounded-xl bg-surface-container-high/60 hidden sm:block" />
      </div>
    </div>

    {/* Linhas secundárias */}
    <div className="flex flex-col gap-2.5">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="w-full h-16 rounded-2xl bg-surface-container-lowest border border-surface-container-high/40 px-4 flex items-center gap-3 oa-shimmer-surface"
        >
          <div className="w-10 h-10 rounded-full bg-surface-container-high/70 shrink-0" />
          <div className="flex-1 flex flex-col gap-2">
            <div className="h-3 w-1/3 rounded-full bg-surface-container-high/75" />
            <div className="h-2.5 w-1/2 rounded-full bg-surface-container/75" />
          </div>
          <div className="w-14 h-6 rounded-full bg-surface-container-high/60 shrink-0" />
        </div>
      ))}
    </div>
  </motion.div>
);
