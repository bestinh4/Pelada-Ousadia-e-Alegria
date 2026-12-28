import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Player } from '../types.ts';
import {
  getSeasonRolloverPreview,
  archiveAndStartNewSeason,
  SeasonRolloverPreview,
  SeasonRolloverOptions,
  ArchiveSeasonResult
} from '../services/seasonService.ts';

interface SeasonArchiveModalProps {
  isOpen: boolean;
  fromYear: number;
  toYear: number;
  players: Player[];
  adminUser: { uid: string; email?: string | null; displayName?: string | null };
  existingArchivedSeasons?: number[];
  contextMessage?: string;
  onClose: () => void;
  onComplete: (result: ArchiveSeasonResult) => Promise<void> | void;
}

export const SeasonArchiveModal: React.FC<SeasonArchiveModalProps> = ({
  isOpen,
  fromYear,
  toYear,
  players,
  adminUser,
  existingArchivedSeasons = [],
  contextMessage,
  onClose,
  onComplete
}) => {
  const [preview, setPreview] = useState<SeasonRolloverPreview | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmYearInput, setConfirmYearInput] = useState('');
  const [options, setOptions] = useState<SeasonRolloverOptions>({
    resetStats: true,
    archiveOperationalCollections: true,
    resetFines: false
  });

  useEffect(() => {
    if (!isOpen) return;
    setConfirmYearInput('');
    setErrorMsg(null);
    setProgressMsg('');
    setOptions({
      resetStats: true,
      archiveOperationalCollections: true,
      resetFines: false
    });

    let cancelled = false;
    setIsLoadingPreview(true);
    getSeasonRolloverPreview(players)
      .then((data) => {
        if (!cancelled) setPreview(data);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Erro ao ler resumo da temporada:', err);
          setErrorMsg('Não foi possível carregar o resumo completo da temporada atual.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingPreview(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, fromYear, toYear]);

  if (!isOpen) return null;

  const isConfirmed = confirmYearInput.trim() === String(toYear);

  const handleConfirm = async () => {
    if (!isConfirmed || isRunning) return;
    setIsRunning(true);
    setErrorMsg(null);
    try {
      const result = await archiveAndStartNewSeason({
        fromYear,
        toYear,
        players,
        adminUser,
        options,
        existingArchivedSeasons,
        onProgress: (msg) => setProgressMsg(msg)
      });
      await onComplete(result);
    } catch (err: any) {
      console.error('Erro ao arquivar temporada:', err);
      setErrorMsg(err?.message || 'Erro ao arquivar temporada. Nenhum dado foi perdido.');
    } finally {
      setIsRunning(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[200000] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-3xl bg-surface-container-lowest shadow-2xl border border-primary-container/25 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Cabeçalho */}
        <div className="bg-gradient-to-r from-navy-deep via-primary-container to-navy-deep p-4 sm:p-5 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[24px] text-amber-300">inventory_2</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300 block">
                Virada de Temporada • Diretoria
              </span>
              <h3 className="font-headline-sm text-base sm:text-lg font-extrabold leading-tight">
                Arquivar {fromYear} e Abrir {toYear}
              </h3>
              <p className="text-xs text-white/80 mt-0.5 leading-snug">
                {contextMessage || `Salva todo o histórico de ${fromYear} no arquivo oficial antes de iniciar ${toYear} do zero.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isRunning}
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white disabled:opacity-40 shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Conteúdo */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto min-h-0 flex-1">
          {/* Resumo do que será arquivado */}
          <div className="rounded-2xl bg-surface-container-low border border-surface-container-high/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-navy-deep uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-primary-container">archive</span>
                Backup oficial em seasons/{fromYear}
              </span>
              {isLoadingPreview && (
                <span className="text-[11px] font-semibold text-outline animate-pulse">Calculando...</span>
              )}
            </div>

            {preview && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-white p-2 border border-surface-container-high/40">
                    <span className="text-lg font-extrabold text-primary-container leading-none block">
                      {preview.totalGoals}
                    </span>
                    <span className="text-[10px] font-bold text-outline uppercase">Gols {fromYear}</span>
                  </div>
                  <div className="rounded-xl bg-white p-2 border border-surface-container-high/40">
                    <span className="text-lg font-extrabold text-navy-deep leading-none block">
                      {preview.totalAssists}
                    </span>
                    <span className="text-[10px] font-bold text-outline uppercase">Assistências</span>
                  </div>
                  <div className="rounded-xl bg-white p-2 border border-surface-container-high/40">
                    <span className="text-lg font-extrabold text-navy-deep leading-none block">
                      {preview.matchesCount + preview.sessionsCount}
                    </span>
                    <span className="text-[10px] font-bold text-outline uppercase">Partidas/Sessões</span>
                  </div>
                  <div className="rounded-xl bg-white p-2 border border-surface-container-high/40">
                    <span className="text-lg font-extrabold text-emerald-700 leading-none block">
                      {preview.receiptsCount}
                    </span>
                    <span className="text-[10px] font-bold text-outline uppercase">Comprovantes</span>
                  </div>
                  <div className="rounded-xl bg-white p-2 border border-surface-container-high/40">
                    <span className="text-lg font-extrabold text-rose-700 leading-none block">
                      {preview.expensesCount}
                    </span>
                    <span className="text-[10px] font-bold text-outline uppercase">Despesas</span>
                  </div>
                  <div className="rounded-xl bg-white p-2 border border-surface-container-high/40">
                    <span className="text-lg font-extrabold text-amber-700 leading-none block">
                      {preview.totalPlayers}
                    </span>
                    <span className="text-[10px] font-bold text-outline uppercase">Atletas</span>
                  </div>
                </div>

                {preview.championTopScorer && preview.championTopScorer.goals > 0 && (
                  <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                    <span className="text-lg">🏆</span>
                    <span className="text-amber-950 leading-snug">
                      Artilheiro {fromYear} arquivado: <strong>{preview.championTopScorer.name}</strong> ({preview.championTopScorer.goals} gols)
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Opções transparentes */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-navy-deep uppercase tracking-wider">
              O que zerar para iniciar {toYear}:
            </p>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-surface-container-high/60 cursor-pointer">
              <input
                type="checkbox"
                checked={options.resetStats}
                disabled={isRunning}
                onChange={(e) => setOptions((prev) => ({ ...prev, resetStats: e.target.checked }))}
                className="mt-0.5 w-4 h-4 accent-primary-container"
              />
              <div className="text-xs leading-snug">
                <strong className="text-navy-deep block">Zerar artilharia e estatísticas</strong>
                <span className="text-outline">
                  Zera gols, assistências, gols sofridos, jogos e vitórias (tudo fica salvo no Arquivo {fromYear} no Ranking).
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-surface-container-high/60 cursor-pointer">
              <input
                type="checkbox"
                checked={options.archiveOperationalCollections}
                disabled={isRunning}
                onChange={(e) => setOptions((prev) => ({ ...prev, archiveOperationalCollections: e.target.checked }))}
                className="mt-0.5 w-4 h-4 accent-primary-container"
              />
              <div className="text-xs leading-snug">
                <strong className="text-navy-deep block">Arquivar e limpar caixa, comprovantes, capa e sessões</strong>
                <span className="text-outline">
                  Copia tudo para seasons/{fromYear} antes de limpar para {toYear} começar zerado. Contas, mensalistas, posições, push e regras (30+4) não são alterados.
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/60 border border-amber-300/70 cursor-pointer">
              <input
                type="checkbox"
                checked={options.resetFines}
                disabled={isRunning}
                onChange={(e) => setOptions((prev) => ({ ...prev, resetFines: e.target.checked }))}
                className="mt-0.5 w-4 h-4 accent-amber-600"
              />
              <div className="text-xs leading-snug">
                <strong className="text-amber-950 block">
                  Zerar multas pendentes de {fromYear}
                  {preview && preview.finedPlayersCount > 0
                    ? ` (${preview.finedPlayersCount} atleta${preview.finedPlayersCount > 1 ? 's' : ''} • R$ ${preview.totalFinesAmount.toFixed(2)})`
                    : ''}
                </strong>
                <span className="text-amber-900/80">
                  Deixe desmarcado se quiser manter a cobrança das multas em aberto na virada de ano.
                </span>
              </div>
            </label>
          </div>

          {/* Segurança: confirmar ano */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-navy-deep block">
              Para confirmar com segurança, digite <span className="text-primary-container font-extrabold">{toYear}</span>:
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={confirmYearInput}
              disabled={isRunning}
              onChange={(e) => setConfirmYearInput(e.target.value)}
              placeholder={`Digite ${toYear}`}
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-surface-container-high font-bold text-navy-deep tracking-widest text-center text-base outline-none focus:border-primary-container focus:bg-white"
            />
          </div>

          {progressMsg && isRunning && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-navy-deep flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-navy-deep/25 border-t-navy-deep rounded-full animate-spin shrink-0" />
              <span>{progressMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-error-container/30 border border-error-container text-xs font-semibold text-on-error-container">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="p-4 bg-surface-container-low border-t border-surface-container-high/50 flex flex-col-reverse sm:flex-row justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={isRunning}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-surface-container-high text-on-surface font-headline-sm text-xs font-bold disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!isConfirmed || isRunning || isLoadingPreview}
            onClick={handleConfirm}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary-container to-primary-bright text-white font-headline-sm text-xs font-bold shadow-md flex items-center justify-center gap-1.5 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">inventory_2</span>
            <span>{isRunning ? 'Arquivando...' : `Arquivar ${fromYear} e Iniciar ${toYear}`}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
