import React, { useState, useEffect } from 'react';
import { Player, Page, SeasonArchive } from '../types.ts';
import { getArchivedSeason } from '../services/seasonService.ts';

interface RankingProps {
  players: Player[];
  currentUser: any;
  onPageChange: (page: Page) => void;
  activeSeason?: number;
  archivedSeasons?: number[];
}

const Ranking: React.FC<RankingProps> = ({
  players,
  currentUser,
  onPageChange,
  activeSeason = 2026,
  archivedSeasons = []
}) => {
  const [exportFeedback, setExportFeedback] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<number>(activeSeason);
  const [rankingTab, setRankingTab] = useState<'gols' | 'assists' | 'vitorias' | 'goleiros'>('gols');
  const [archivedData, setArchivedData] = useState<SeasonArchive | null>(null);
  const [isLoadingArchive, setIsLoadingArchive] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSeason(activeSeason);
  }, [activeSeason]);

  const isViewingArchive = selectedSeason !== activeSeason;

  useEffect(() => {
    if (!isViewingArchive) {
      setArchivedData(null);
      setArchiveError(null);
      return;
    }

    let cancelled = false;
    setIsLoadingArchive(true);
    setArchiveError(null);
    getArchivedSeason(selectedSeason)
      .then((data) => {
        if (cancelled) return;
        if (data) {
          setArchivedData(data);
        } else {
          setArchivedData(null);
          setArchiveError(`Arquivo da Temporada ${selectedSeason} não encontrado.`);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setArchivedData(null);
          setArchiveError(`Não foi possível carregar o arquivo da Temporada ${selectedSeason}.`);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingArchive(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedSeason, isViewingArchive]);

  const sourceList = isViewingArchive
    ? (archivedData?.playersRanking || [])
    : players;

  const isGoalkeeperTab = rankingTab === 'goleiros';
  const filteredSource = isGoalkeeperTab
    ? sourceList.filter((p) => p.position === 'Goleiro')
    : sourceList;

  const getMetricValue = (p: any): number => {
    if (rankingTab === 'assists') return Number(p?.assists) || 0;
    if (rankingTab === 'vitorias') return Number(p?.totalWins) || 0;
    if (rankingTab === 'goleiros') return Number(p?.concededGoals) || 0;
    return Number(p?.goals) || 0;
  };

  const getMetricLabel = (value: number): string => {
    if (rankingTab === 'assists') return value === 1 ? 'ASSIST' : 'ASSISTS';
    if (rankingTab === 'vitorias') return value === 1 ? 'VITÓRIA' : 'VITÓRIAS';
    if (rankingTab === 'goleiros') return value === 1 ? 'SOFRIDO' : 'SOFRIDOS';
    return value === 1 ? 'GOL' : 'GOLS';
  };

  const sortedPlayers = [...filteredSource].sort((a, b) => {
    if (isGoalkeeperTab) {
      // Menos vazado primeiro (priorizando quem já jogou quando houver jogos registrados)
      const aPlayed = (a.totalGames || 0) > 0 ? 1 : 0;
      const bPlayed = (b.totalGames || 0) > 0 ? 1 : 0;
      if (bPlayed !== aPlayed) return bPlayed - aPlayed;
      const cDiff = (a.concededGoals || 0) - (b.concededGoals || 0);
      if (cDiff !== 0) return cDiff;
      return (b.totalWins || 0) - (a.totalWins || 0);
    }
    const primaryDiff = getMetricValue(b) - getMetricValue(a);
    if (primaryDiff !== 0) return primaryDiff;
    const gDiff = (b.goals || 0) - (a.goals || 0);
    if (gDiff !== 0) return gDiff;
    return (b.totalWins || 0) - (a.totalWins || 0);
  });

  const makeFallback = (rank: number) => ({
    name: 'A definir',
    goals: 0,
    assists: 0,
    totalWins: 0,
    concededGoals: 0,
    photoUrl: `https://ui-avatars.com/api/?name=${rank}&background=003a75&color=fff`,
    position: '-',
    playerType: 'mensalista'
  });

  const top1 = sortedPlayers[0] || makeFallback(1);
  const top2 = sortedPlayers[1] || makeFallback(2);
  const top3 = sortedPlayers[2] || makeFallback(3);

  const totalMetricCount = isViewingArchive && rankingTab === 'gols'
    ? (archivedData?.summary?.totalGoals ?? sortedPlayers.reduce((sum, p) => sum + getMetricValue(p), 0))
    : isViewingArchive && rankingTab === 'assists'
      ? (archivedData?.summary?.totalAssists ?? sortedPlayers.reduce((sum, p) => sum + getMetricValue(p), 0))
      : sortedPlayers.reduce((sum, p) => sum + getMetricValue(p), 0);

  const tabMeta: Record<typeof rankingTab, { title: string; exportTitle: string; shortLabel: string; icon: string; listHeading: string }> = {
    gols: {
      title: 'Ranking oficial de artilharia',
      exportTitle: 'ARTILHARIA',
      shortLabel: 'Gols',
      icon: 'sports_soccer',
      listHeading: 'DEMAIS ARTILHEIROS'
    },
    assists: {
      title: 'Ranking de assistências',
      exportTitle: 'ASSISTÊNCIAS',
      shortLabel: 'Assistências',
      icon: 'group_add',
      listHeading: 'DEMAIS GARÇONS'
    },
    vitorias: {
      title: 'Ranking de vitórias',
      exportTitle: 'VITÓRIAS',
      shortLabel: 'Vitórias',
      icon: 'military_tech',
      listHeading: 'DEMAIS VENCEDORES'
    },
    goleiros: {
      title: 'Goleiros menos vazados',
      exportTitle: 'GOLEIROS',
      shortLabel: 'Goleiros',
      icon: 'sports_handball',
      listHeading: 'DEMAIS GOLEIROS'
    }
  };

  const activeMeta = tabMeta[rankingTab];

  const handleExportWhatsApp = () => {
    setExportFeedback(true);
    const labelSuffix = isViewingArchive ? `TEMPORADA ${selectedSeason} (ARQUIVO)` : `TEMPORADA ${activeSeason}`;
    const v1 = getMetricValue(top1);
    const v2 = getMetricValue(top2);
    const v3 = getMetricValue(top3);
    let text = `⚽ *OUSADIA & ALEGRIA - ${activeMeta.exportTitle} ${labelSuffix}* ⚽\n\n` +
      `👑 *1º Lugar:* ${top1.name} - ${v1} ${getMetricLabel(v1)}\n` +
      `🥈 *2º Lugar:* ${top2.name} - ${v2} ${getMetricLabel(v2)}\n` +
      `🥉 *3º Lugar:* ${top3.name} - ${v3} ${getMetricLabel(v3)}\n\n` +
      `📊 *Total (${activeMeta.shortLabel}):* ${totalMetricCount}\n\n` +
      `📲 Acesse a tabela completa no app: https://pelada-app.vercel.app/`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }

    setTimeout(() => {
      setExportFeedback(false);
      window.open('https://api.whatsapp.com/send?text=' + encodeURIComponent(text), '_blank');
    }, 800);
  };

  const restPlayers = sortedPlayers.slice(3);
  const seasonOptions = Array.from(new Set([activeSeason, ...archivedSeasons])).sort((a, b) => b - a);

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto pb-6 gap-4 animate-fade-in">
      {/* BARRA DE RESUMO + ABAS + EXPORTAR ZAP */}
      <section className="w-full rounded-2xl bg-white overflow-hidden border border-navy-deep/12 shadow-[0_6px_24px_rgba(0,58,117,0.05)]">
        {/* Filete xadrez Croácia sutil */}
        <div className="flex h-[3px] w-full overflow-hidden" aria-hidden="true">
          {Array.from({ length: 30 }).map((_, idx) => (
            <span
              key={idx}
              className={`flex-1 h-full ${
                idx % 3 === 0 ? 'bg-primary-container' : idx % 3 === 1 ? 'bg-white' : 'bg-navy-deep'
              }`}
            />
          ))}
        </div>

        <div className="p-4 sm:p-5 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isViewingArchive
                  ? 'bg-navy-deep text-white'
                  : 'bg-amber-500/15 text-amber-700 border border-amber-400/40'
              }`}>
                <span className="material-symbols-outlined text-[21px]">
                  {isViewingArchive ? 'inventory_2' : 'emoji_events'}
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-headline-sm text-base sm:text-lg text-navy-deep font-bold tracking-wide tabular-nums">
                    Temporada {selectedSeason}
                  </h2>
                  {isViewingArchive && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-navy-deep bg-navy-deep/8 border border-navy-deep/15 px-2 py-0.5 rounded-md">
                      Arquivo
                    </span>
                  )}
                </div>
                <p className="font-body-sm text-xs text-on-surface-variant tabular-nums">
                  {activeMeta.title} · <strong className="text-navy-deep">{totalMetricCount} {activeMeta.shortLabel.toLowerCase()}</strong> · {sortedPlayers.length} atletas
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportWhatsApp}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-navy-deep hover:bg-[#002e5e] text-white font-headline-sm text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 active:scale-95 transition-all shrink-0"
            >
              <span className="material-symbols-outlined text-[17px]">share</span>
              <span>{exportFeedback ? 'COPIADO!' : `ZAP ${activeMeta.exportTitle}`}</span>
            </button>
          </div>

          {/* Abas de Ranking */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-surface-container-low rounded-xl border border-navy-deep/8">
            {(['gols', 'assists', 'vitorias', 'goleiros'] as const).map((tabKey) => {
              const meta = tabMeta[tabKey];
              const active = rankingTab === tabKey;
              return (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setRankingTab(tabKey)}
                  className={`min-h-[42px] py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all active:scale-95 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 ${
                    active
                      ? 'bg-primary-container text-white shadow-xs'
                      : 'text-navy-deep hover:bg-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">{meta.icon}</span>
                  <span className="truncate">{meta.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Seletor de Temporada */}
          {seasonOptions.length > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-navy-deep/8">
              <span className="text-[11px] font-semibold text-on-surface-variant mr-1">Temporada:</span>
              {seasonOptions.map((yr) => {
                const isSelected = yr === selectedSeason;
                const isArchiveTab = yr !== activeSeason;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedSeason(yr)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold transition-all active:scale-95 flex items-center gap-1 tabular-nums ${
                      isSelected
                        ? 'bg-navy-deep text-white'
                        : 'bg-surface-container-low hover:bg-surface-container text-navy-deep border border-navy-deep/10'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      {isArchiveTab ? 'inventory_2' : 'bolt'}
                    </span>
                    <span>{isArchiveTab ? `Arquivo ${yr}` : `Atual ${yr}`}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Resumo do arquivo histórico */}
          {isViewingArchive && archivedData && (
            <div className="rounded-xl bg-amber-50/75 border border-amber-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-950 tabular-nums">
              <span className="font-semibold">
                Encerrada em {new Date(archivedData.archivedAt).toLocaleDateString('pt-BR')}
              </span>
              <span className="font-bold">
                {archivedData.summary.totalAssists} assistências · {archivedData.summary.totalMatches + archivedData.summary.totalSessions} registros
              </span>
            </div>
          )}

          {isViewingArchive && isLoadingArchive && (
            <div className="text-xs text-on-surface-variant font-semibold">
              Carregando arquivo da Temporada {selectedSeason}...
            </div>
          )}

          {isViewingArchive && archiveError && (
            <div className="rounded-xl bg-primary-container/8 border border-primary-container/25 px-3 py-2 text-xs font-semibold text-primary-container">
              {archiveError}
            </div>
          )}
        </div>
      </section>

      {/* PÓDIO */}
      <section className="grid grid-cols-3 gap-2 sm:gap-4 items-end pt-3">
        {/* #2 - PRATA */}
        <div className="relative rounded-2xl p-2.5 sm:p-4 bg-white border border-navy-deep/12 shadow-[0_2px_10px_rgba(0,58,117,0.04)] flex flex-col items-center text-center gap-1">
          <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-surface-container text-navy-deep font-label-caps text-[11px] sm:text-xs font-bold flex items-center justify-center tabular-nums">
            2º
          </span>
          <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full overflow-hidden border-2 border-slate-300 my-1 bg-surface-container">
            <img src={top2.photoUrl} alt={top2.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <span className="font-headline-sm text-xs sm:text-sm text-navy-deep font-bold truncate w-full">
            {top2.name}
          </span>
          <span className="text-[11px] text-on-surface-variant truncate w-full">
            {top2.position}
          </span>
          <div className="flex items-baseline gap-1 mt-1 tabular-nums">
            <span className="font-scoreboard-num text-2xl sm:text-3xl text-navy-deep leading-none font-bold">
              {getMetricValue(top2)}
            </span>
            <span className="font-label-caps text-[9px] sm:text-[10px] text-on-surface-variant">{getMetricLabel(getMetricValue(top2))}</span>
          </div>
        </div>

        {/* #1 - OURO DESTACADO */}
        <div className="relative rounded-2xl p-3 sm:p-5 bg-gradient-to-b from-amber-50 via-white to-white border-2 border-amber-400 shadow-[0_10px_28px_rgba(0,58,117,0.08)] flex flex-col items-center text-center gap-1 -translate-y-2">
          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-amber-400 flex items-center justify-center text-slate-950 font-bold">
            <span className="material-symbols-outlined text-[17px] sm:text-[20px]">military_tech</span>
          </div>

          <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-full overflow-hidden border-[3px] border-amber-400 my-1 bg-surface-container">
            <img src={top1.photoUrl} alt={top1.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>

          <span className="font-headline-sm text-xs sm:text-base text-navy-deep font-bold truncate w-full">
            {top1.name}
          </span>
          <span className="text-[10px] sm:text-[11px] text-amber-800 font-bold uppercase tracking-wider truncate max-w-full">
            1º Lugar
          </span>

          <div className="flex items-baseline gap-1 mt-1 tabular-nums">
            <span className="font-scoreboard-num text-3xl sm:text-4xl text-primary-container leading-none font-bold">
              {getMetricValue(top1)}
            </span>
            <span className="font-label-caps text-[10px] sm:text-xs text-navy-deep font-bold">{getMetricLabel(getMetricValue(top1))}</span>
          </div>
        </div>

        {/* #3 - BRONZE */}
        <div className="relative rounded-2xl p-2.5 sm:p-4 bg-white border border-navy-deep/12 shadow-[0_2px_10px_rgba(0,58,117,0.04)] flex flex-col items-center text-center gap-1">
          <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-amber-700/15 text-amber-900 font-label-caps text-[11px] sm:text-xs font-bold flex items-center justify-center tabular-nums">
            3º
          </span>
          <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full overflow-hidden border-2 border-amber-700/35 my-1 bg-surface-container">
            <img src={top3.photoUrl} alt={top3.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <span className="font-headline-sm text-xs sm:text-sm text-navy-deep font-bold truncate w-full">
            {top3.name}
          </span>
          <span className="text-[11px] text-on-surface-variant truncate w-full">
            {top3.position}
          </span>
          <div className="flex items-baseline gap-1 mt-1 tabular-nums">
            <span className="font-scoreboard-num text-2xl sm:text-3xl text-navy-deep leading-none font-bold">
              {getMetricValue(top3)}
            </span>
            <span className="font-label-caps text-[9px] sm:text-[10px] text-on-surface-variant">{getMetricLabel(getMetricValue(top3))}</span>
          </div>
        </div>
      </section>

      {/* DEMAIS COLOCADOS (4º EM DIANTE) */}
      {restPlayers.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-1 tabular-nums">
            <span className="font-label-caps text-[11px] text-on-surface-variant uppercase tracking-wider font-bold">
              {activeMeta.listHeading} (4º AO {sortedPlayers.length}º)
            </span>
          </div>

          <div className="w-full rounded-2xl bg-white border border-navy-deep/12 shadow-[0_2px_12px_rgba(0,58,117,0.04)] overflow-hidden divide-y divide-navy-deep/8">
            {restPlayers.map((player, index) => {
              const rankPos = index + 4;
              const isUser = player.id === currentUser?.uid;

              return (
                <div
                  key={player.id}
                  className={`flex items-center justify-between px-3.5 py-3 transition-colors ${
                    isUser
                      ? 'bg-navy-deep/[0.05] border-l-4 border-l-primary-container'
                      : 'hover:bg-surface-container-low/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-scoreboard-num text-lg leading-none w-7 text-center shrink-0 text-on-surface-variant tabular-nums">
                      {rankPos}º
                    </span>

                    <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 bg-surface-container border border-navy-deep/10">
                      <img src={player.photoUrl} alt={player.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </div>

                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-headline-sm text-sm text-navy-deep font-bold truncate">
                          {player.name}
                        </span>
                        {isUser && (
                          <span className="text-[10px] font-bold text-navy-deep bg-navy-deep/10 px-1.5 py-0.5 rounded uppercase shrink-0">
                            Você
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-on-surface-variant truncate">
                        {player.position}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-baseline gap-1.5 shrink-0 pl-2 tabular-nums">
                    <span className="font-scoreboard-num text-2xl text-primary-container font-bold leading-none">
                      {getMetricValue(player)}
                    </span>
                    <span className="font-label-caps text-on-surface-variant text-[10px] sm:text-[11px]">
                      {getMetricLabel(getMetricValue(player))}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

export default Ranking;
