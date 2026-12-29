import React from 'react';
import { motion } from 'motion/react';
import { Page } from '../types.ts';
import { MAIN_LOGO_URL } from '../constants.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { SnowEffect } from './SnowEffect.tsx';
import { SantaHat } from './SantaHat.tsx';
import { ChristmasLights } from './ChristmasLights.tsx';

interface LayoutProps {
  children: React.ReactNode;
  currentPage: Page;
  onPageChange: (page: Page) => void;
  currentUserRole?: 'admin' | 'player';
  currentUser?: any;
  isChristmasThemeActive?: boolean;
}

const getPageTitle = (page: Page): string => {
  switch (page) {
    case Page.Dashboard:
      return 'Convocação & Início';
    case Page.PlayerList:
      return 'Lista de Presença';
    case Page.ArenaPanel:
    case Page.TeamBalancing:
      return 'Sorteio & Equipes';
    case Page.Ranking:
      return 'Artilharia da Temporada';
    case Page.Finance:
      return 'Cofre & Finanças';
    case Page.Profile:
      return 'Meu Perfil';
    case Page.CreateMatch:
      return 'Nova Pelada';
    default:
      return 'Pelada';
  }
};

const Layout: React.FC<LayoutProps> = ({ 
  children, 
  currentPage, 
  onPageChange, 
  currentUserRole,
  currentUser,
  isChristmasThemeActive = false
}) => {
  if (currentPage === Page.Login || currentPage === Page.Onboarding) {
    return <>{children}</>;
  }

  const isAdmin = currentUserRole === 'admin';
  const pageTitle = getPageTitle(currentPage);

  return (
    <div className={`bg-surface dot-matrix-bg text-on-surface font-body-md text-body-md flex flex-col min-h-screen overflow-x-hidden ${isChristmasThemeActive ? 'theme-christmas' : ''}`}>
      {/* Efeito sutil de neve quando o tema de natal estiver ativo */}
      {isChristmasThemeActive && <SnowEffect />}

      {/* FIXED TOP HEADER */}
      <header className={`fixed top-0 left-0 right-0 z-50 pt-safe bg-white/95 backdrop-blur-xl border-b ${isChristmasThemeActive ? 'border-amber-400/35' : 'border-navy-deep/10'} shadow-[0_1px_10px_rgba(0,58,117,0.04)]`}>
        {/* Assinatura visual sutil xadrez Croácia no topo */}
        {!isChristmasThemeActive && (
          <div className="flex h-[3px] w-full overflow-hidden" aria-hidden="true">
            {Array.from({ length: 36 }).map((_, idx) => (
              <span
                key={idx}
                className={`flex-1 h-full ${
                  idx % 3 === 0 ? 'bg-primary-container' : idx % 3 === 1 ? 'bg-white' : 'bg-navy-deep'
                }`}
              />
            ))}
          </div>
        )}

        <div className="h-14 sm:h-15 px-3 sm:px-6 max-w-5xl mx-auto flex items-center justify-between w-full gap-2">
          {/* Brand Lockup with Real Logo */}
          <button
            type="button"
            onClick={() => onPageChange(Page.Dashboard)}
            className="flex items-center gap-2.5 cursor-pointer select-none active:scale-[0.98] transition-transform duration-150 group min-w-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-deep/30 rounded-xl py-1"
          >
            <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl ${
              isChristmasThemeActive
                ? 'bg-gradient-to-br from-rose-500 via-amber-400 to-emerald-700 p-[2px]'
                : 'bg-white border border-navy-deep/15 p-1 shadow-[0_1px_3px_rgba(0,58,117,0.08)]'
            } flex items-center justify-center shrink-0 relative`}>
              {/* Gorro de Natal profissional vetorizado em SVG sobre o escudo */}
              {isChristmasThemeActive && <SantaHat size="md" />}
              <div className={`w-full h-full flex items-center justify-center overflow-hidden ${isChristmasThemeActive ? 'bg-white rounded-[10px] p-1' : ''}`}>
                <img
                  src={MAIN_LOGO_URL}
                  alt="Ousadia & Alegria"
                  className="w-full h-full max-w-full max-h-full object-contain m-auto block"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-headline-sm sm:font-headline-lg-mobile text-[15px] sm:text-base text-navy-deep font-bold leading-none tracking-[0.03em] truncate">
                  OUSADIA &amp; ALEGRIA
                </span>
                {isChristmasThemeActive && (
                  <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-rose-600 to-emerald-600 text-white text-[9px] font-black uppercase tracking-wider shrink-0">
                    Natal
                  </span>
                )}
              </div>
              <span className="font-label-md text-[11px] text-on-surface-variant font-medium leading-none mt-1 truncate">
                {isChristmasThemeActive ? `🎄 ${pageTitle} • Temporada Festiva` : pageTitle}
              </span>
            </div>
          </button>

          {/* Right Action: Install Button (only if not installed) + Profile Access */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => onPageChange(Page.Profile)}
              className={`min-h-[40px] pl-1.5 pr-3 rounded-full flex items-center gap-2 transition-all duration-150 active:scale-95 border touch-manipulation ${
                currentPage === Page.Profile
                  ? 'bg-navy-deep text-white border-navy-deep shadow-[0_2px_8px_rgba(0,58,117,0.2)]'
                  : 'bg-surface-container-low/70 hover:bg-surface-container text-navy-deep border-navy-deep/12'
              }`}
              title="Meu Perfil e Configurações"
            >
              <div className={`w-7 h-7 rounded-full flex items-center justify-center overflow-hidden shrink-0 ${
                currentPage === Page.Profile ? 'bg-white/15 ring-1 ring-white/30' : 'bg-navy-deep'
              }`}>
                {currentUser?.photoURL ? (
                  <img
                    src={currentUser.photoURL}
                    alt="Perfil"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="material-symbols-outlined text-white text-[16px]">person</span>
                )}
              </div>
              <span className="text-xs font-bold whitespace-nowrap">
                Perfil
              </span>
            </button>
          </div>
        </div>

        {/* Pisca-pisca natalino delicado pendurado na base do cabeçalho */}
        {isChristmasThemeActive && <ChristmasLights />}
      </header>

      {/* MAIN VIEWPORT SCROLL AREA */}
      <main className="flex flex-col relative w-full pt-16 sm:pt-20 pb-24 sm:pb-28 bg-transparent min-h-screen max-w-5xl mx-auto px-3 sm:px-6">
        {children}
      </main>

      {/* FIXED BOTTOM NAVIGATION BAR */}
      <nav
        aria-label="Navegação principal"
        className="fixed bottom-0 left-0 right-0 z-50 pb-safe bg-white/95 backdrop-blur-xl shadow-[0_-2px_16px_rgba(0,58,117,0.06)] border-t border-navy-deep/10 touch-manipulation"
      >
        <div className={`h-16 px-1.5 sm:px-4 max-w-5xl mx-auto grid ${isAdmin ? 'grid-cols-5' : 'grid-cols-4'} items-center`}>
          {/* Tab 1: Início */}
          <button
            type="button"
            onClick={() => onPageChange(Page.Dashboard)}
            className={`relative flex flex-col items-center justify-center gap-0.5 h-full min-h-[48px] transition-colors duration-150 active:scale-95 touch-manipulation ${
              currentPage === Page.Dashboard
                ? 'text-primary-container font-bold'
                : 'text-on-surface-variant hover:text-navy-deep'
            }`}
          >
            {currentPage === Page.Dashboard && (
              <motion.span
                layoutId="oa-bottom-nav-indicator"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute top-0 w-9 h-[3px] rounded-b-full bg-primary-container"
              />
            )}
            <span className="material-symbols-outlined text-[22px]">dashboard</span>
            <span className="font-label-md text-[10px] sm:text-xs whitespace-nowrap leading-none">Início</span>
          </button>

          {/* Tab 2: Presença */}
          <button
            type="button"
            onClick={() => onPageChange(Page.PlayerList)}
            className={`relative flex flex-col items-center justify-center gap-0.5 h-full min-h-[48px] transition-colors duration-150 active:scale-95 touch-manipulation ${
              currentPage === Page.PlayerList
                ? 'text-primary-container font-bold'
                : 'text-on-surface-variant hover:text-navy-deep'
            }`}
          >
            {currentPage === Page.PlayerList && (
              <motion.span
                layoutId="oa-bottom-nav-indicator"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute top-0 w-9 h-[3px] rounded-b-full bg-primary-container"
              />
            )}
            <span className="material-symbols-outlined text-[22px]">how_to_reg</span>
            <span className="font-label-md text-[10px] sm:text-xs whitespace-nowrap leading-none">Presença</span>
          </button>

          {/* Tab 3: Equipes & Sorteio (Center Action Button) */}
          <button
            type="button"
            onClick={() => onPageChange(Page.TeamBalancing)}
            className="relative flex flex-col items-center justify-center gap-0.5 h-full min-h-[48px] transition-transform duration-150 active:scale-95 group touch-manipulation"
          >
            {(currentPage === Page.TeamBalancing || currentPage === Page.ArenaPanel) && (
              <motion.span
                layoutId="oa-bottom-nav-indicator"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute top-0 w-9 h-[3px] rounded-b-full bg-primary-container opacity-0"
              />
            )}
            <div className={`w-11 h-11 -mt-4 rounded-full flex items-center justify-center ring-4 ring-white shadow-[0_4px_12px_rgba(0,58,117,0.22)] transition-all duration-200 ${
              currentPage === Page.TeamBalancing || currentPage === Page.ArenaPanel
                ? 'bg-primary-container scale-105'
                : 'bg-navy-deep group-hover:bg-[#002e5e]'
            }`}>
              <span className="material-symbols-outlined text-white text-[22px]">groups</span>
            </div>
            <span className={`font-label-md text-[10px] sm:text-xs whitespace-nowrap leading-none ${
              currentPage === Page.TeamBalancing || currentPage === Page.ArenaPanel
                ? 'text-primary-container font-bold'
                : 'text-on-surface-variant font-medium'
            }`}>Equipes</span>
          </button>

          {/* Tab 4: Ranking */}
          <button
            type="button"
            onClick={() => onPageChange(Page.Ranking)}
            className={`relative flex flex-col items-center justify-center gap-0.5 h-full min-h-[48px] transition-colors duration-150 active:scale-95 touch-manipulation ${
              currentPage === Page.Ranking
                ? 'text-primary-container font-bold'
                : 'text-on-surface-variant hover:text-navy-deep'
            }`}
          >
            {currentPage === Page.Ranking && (
              <motion.span
                layoutId="oa-bottom-nav-indicator"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute top-0 w-9 h-[3px] rounded-b-full bg-primary-container"
              />
            )}
            <span className="material-symbols-outlined text-[22px]">leaderboard</span>
            <span className="font-label-md text-[10px] sm:text-xs whitespace-nowrap leading-none">Ranking</span>
          </button>

          {/* Tab 5: Cofre / Finanças (Exclusivo Diretoria) */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => onPageChange(Page.Finance)}
              className={`relative flex flex-col items-center justify-center gap-0.5 h-full min-h-[48px] transition-colors duration-150 active:scale-95 touch-manipulation ${
                currentPage === Page.Finance
                  ? 'text-primary-container font-bold'
                  : 'text-on-surface-variant hover:text-navy-deep'
              }`}
            >
              {currentPage === Page.Finance && (
                <motion.span
                  layoutId="oa-bottom-nav-indicator"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute top-0 w-9 h-[3px] rounded-b-full bg-primary-container"
                />
              )}
              <span className="material-symbols-outlined text-[22px]">account_balance_wallet</span>
              <span className="font-label-md text-[10px] sm:text-xs whitespace-nowrap leading-none">Cofre</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
};

export default Layout;
