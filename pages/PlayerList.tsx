import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Player, Page, Match } from '../types.ts';
import { MASTER_ADMIN_EMAIL, MAIN_LOGO_URL } from '../constants.tsx';
import { db, doc, updateDoc, deleteDoc, collection, addDoc, getDoc } from '../services/firebase.ts';
import { checkPaymentDeadline, partitionRoster, getUnpaidOverduePlan, hasPendingReceiptReview, isAvulsoExemptOrPaid } from '../utils/timeUtils.ts';
import { removeUnpaidAndPromoteSuplentes } from '../services/rosterService.ts';

interface PlayerListProps {
  players: Player[];
  currentUser: any;
  match: Match | null;
  onPageChange: (page: Page) => void;
}

const PlayerList: React.FC<PlayerListProps> = ({ players, currentUser, match, onPageChange }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'confirmed' | 'waiting' | 'goalkeeper' | 'monthly' | 'guest'>('all');
  const [isRemovingUnpaid, setIsRemovingUnpaid] = useState(false);
  const [selectedPlayerForStats, setSelectedPlayerForStats] = useState<Player | null>(null);
  const [statsData, setStatsData] = useState({ 
    name: '',
    position: 'Atacante',
    goals: 0,
    role: 'player' as 'admin' | 'player',
    playerType: 'avulso' as 'mensalista' | 'avulso',
    status: 'presente' as 'presente' | 'pendente' | 'ausente',
    suplenteNextMatch: false
  });
  const [isSavingStats, setIsSavingStats] = useState(false);
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const [isEditingMatchDate, setIsEditingMatchDate] = useState(false);
  const [tempMatchDate, setTempMatchDate] = useState(match?.date || '');

  useEffect(() => {
    if (match?.date) setTempMatchDate(match.date);
  }, [match?.date]);

  const handleSaveNewMatchDate = async (newDate: string) => {
    if (!isCurrentUserAdmin || !newDate) return;
    try {
      const now = new Date().toISOString();
      if (match?.id) {
        await updateDoc(doc(db, "matches", match.id), {
          date: newDate,
          createdAt: now
        });
      } else {
        await addDoc(collection(db, "matches"), {
          location: 'Granja Cantinho do Céu',
          date: newDate,
          time: '20:00',
          type: 'Mini-Campo',
          price: 40,
          fieldSlots: 30,
          gkSlots: 4,
          confirmedPlayers: 0,
          createdAt: now
        });
      }
      setIsEditingMatchDate(false);
    } catch {
      alert("Erro ao atualizar a data da pelada.");
    }
  };

  const adminUser = players.find(p => 
    (currentUser?.uid && p.id === currentUser.uid) || 
    (currentUser?.email && p.email && p.email.toLowerCase() === currentUser.email.toLowerCase())
  );
  const isCurrentUserAdmin = 
    currentUser?.email === MASTER_ADMIN_EMAIL || 
    currentUser?.role === 'admin' || 
    adminUser?.role === 'admin';

  const openEditModal = (player: Player) => {
    setSelectedPlayerForStats(player);
    setStatsData({
      name: player.name || '',
      position: player.position || 'Atacante',
      goals: player.goals || 0,
      role: player.role || 'player',
      playerType: player.playerType || 'avulso',
      status: player.status || 'presente',
      suplenteNextMatch: !!player.suplenteNextMatch
    });
  };

  const handleToggleSuplentePenalty = async (player: Player) => {
    if (!isCurrentUserAdmin) return;
    const newPenalty = !player.suplenteNextMatch;
    try {
      await updateDoc(doc(db, "players", player.id), {
        suplenteNextMatch: newPenalty
      });
    } catch (e) {
      alert("Erro ao alterar penalidade do atleta.");
    }
  };

  const handleQuickChangePosition = async (playerId: string, newPosition: string) => {
    if (!isCurrentUserAdmin) return;
    try {
      await updateDoc(doc(db, "players", playerId), {
        position: newPosition
      });
    } catch (e) {
      alert("Erro ao alterar posição do atleta.");
    }
  };

  // 5 equipes oficiais da pelada com 4 goleiros e 30 atletas de linha (6 por time)
  const fieldSlots = match?.fieldSlots && match.fieldSlots === 30 ? match.fieldSlots : 30; 
  const gkSlots = 4; // Exatamente e estritamente 4 vagas para goleiros
  const totalSlots = fieldSlots + gkSlots; // 34 atletas titulares no total

  // Garantir que as vagas no banco sejam estritamente 4 goleiros e 30 atletas de linha (somente Admin)
  useEffect(() => {
    if (isCurrentUserAdmin && match?.id && (match.gkSlots !== 4 || match.fieldSlots !== 30)) {
      updateDoc(doc(db, "matches", match.id), { gkSlots: 4, fieldSlots: 30 }).catch(() => {});
    }
  }, [match, isCurrentUserAdmin]);

  // Trava de rolagem de tela quando modal estiver aberto (evita descolamento em mobile)
  useEffect(() => {
    if (selectedPlayerForStats) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [selectedPlayerForStats]);

  const {
    sortedPresent,
    confirmedGKs,
    confirmedField,
    confirmed,
    waitingList,
    remainingSlots,
  } = partitionRoster(players, match);
  const unpaidPlan = getUnpaidOverduePlan(players, match);

  // Para atletas comuns, exibir apenas os atletas confirmados (Titulares + Suplentes), ocultando quem está pendente ou ausente
  const visibleBasePlayers = isCurrentUserAdmin ? players : sortedPresent;

  // Filtro
  const filteredPlayers = visibleBasePlayers.filter(p => {
    const safeName = (p.name || '').toLowerCase();
    const safePos = (p.position || '').toLowerCase();
    const q = searchQuery.toLowerCase();
    const matchesSearch = safeName.includes(q) || safePos.includes(q);
    if (!matchesSearch) return false;

    if (selectedFilter === 'confirmed') return confirmed.some(c => c.id === p.id);
    if (selectedFilter === 'waiting') return waitingList.some(w => w.id === p.id);
    if (selectedFilter === 'goalkeeper') return p.position === 'Goleiro';
    if (isCurrentUserAdmin && selectedFilter === 'monthly') return p.playerType === 'mensalista';
    if (isCurrentUserAdmin && selectedFilter === 'guest') return p.playerType === 'avulso';
    return true;
  });

  const handleShareRoster = () => {
    const dateStr = match?.date ? new Date(match.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' }) : 'Sábado';
    const timeStr = match?.time || '20h00';

    let text = `⚽ *OUSADIA & ALEGRIA F.C.* ⚽\n`;
    text += `📅 Pelada de ${dateStr} • ${timeStr}\n`;
    text += `🏟️ ${match?.location || 'Granja Cantinho do Céu'}\n\n`;
    text += `*CONFIRMADOS (${confirmed.length}/${totalSlots}):*\n`;
    
    confirmedGKs.forEach((p, idx) => {
      text += `${String(idx + 1).padStart(2, '0')}. ${p.name} (GK) [${p.goals || 0}G]\n`;
    });

    confirmedField.forEach((p, idx) => {
      text += `${String(confirmedGKs.length + idx + 1).padStart(2, '0')}. ${p.name} [${p.goals || 0}G]\n`;
    });

    if (waitingList.length > 0) {
      text += `\n⏳ *FILA DE ESPERA:*\n`;
      waitingList.forEach((p, idx) => {
        text += `#${idx + 1}. ${p.name} (${p.position})\n`;
      });
    }

    const paymentDeadline = checkPaymentDeadline(match);
    text += `\n⏰ *Pagamento (avulso) e retirada de nome:* até às 18h do dia anterior (${paymentDeadline.formattedDeadline}). Sem pagamento no prazo, o atleta é retirado da lista e a vaga vai ao suplente.\n`;
    text += `🔗 Confirme sua presença no app: https://pelada-app.vercel.app/`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedFeedback(true);
        setTimeout(() => setCopiedFeedback(false), 2500);
      });
    }

    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handlePullToMatch = async (playerId: string) => {
    if (!isCurrentUserAdmin) return;
    try {
      await updateDoc(doc(db, "players", playerId), {
        status: 'presente',
        suplenteNextMatch: false,
        confirmedAt: new Date().toISOString()
      });
    } catch (e) {
      alert("Erro ao puxar atleta.");
    }
  };

  const handleToggleStatus = async (player: Player) => {
    if (!isCurrentUserAdmin) return;
    const nextStatus = player.status === 'presente' ? 'ausente' : player.status === 'ausente' ? 'pendente' : 'presente';
    await updateDoc(doc(db, "players", player.id), {
      status: nextStatus,
      confirmedAt: nextStatus === 'presente' ? new Date().toISOString() : null
    }).catch(() => {});
  };

  const handleDeletePlayer = async (player: Player) => {
    if (!isCurrentUserAdmin) return;
    if (!confirm(`Remover atleta "${player.name}" permanentemente?`)) return;
    await deleteDoc(doc(db, "players", player.id)).catch(() => {});
  };

  const handleSaveStats = async () => {
    if (!selectedPlayerForStats || !isCurrentUserAdmin) return;
    setIsSavingStats(true);
    try {
      const isNowPresent = statsData.status === 'presente';
      await updateDoc(doc(db, "players", selectedPlayerForStats.id), {
        name: statsData.name.trim() || selectedPlayerForStats.name,
        position: statsData.position,
        role: statsData.role,
        playerType: statsData.playerType,
        status: statsData.status,
        goals: Math.max(0, Number(statsData.goals) || 0),
        suplenteNextMatch: statsData.suplenteNextMatch,
        confirmedAt: isNowPresent ? (selectedPlayerForStats.confirmedAt || new Date().toISOString()) : null
      });

      // Se o status for alterado para ausente, retirar imediatamente das equipes sorteadas e reservas
      if (statsData.status === 'ausente') {
        try {
          const sSnap = await getDoc(doc(db, "sessions", "current"));
          if (sSnap.exists()) {
            const sData = sSnap.data();
            const curRes = Array.isArray(sData.reserves) ? sData.reserves : [];
            const isAssigned = sData.teams?.some((t: any) => t.playerIds?.includes(selectedPlayerForStats.id));
            if (curRes.includes(selectedPlayerForStats.id) || isAssigned) {
              const updatedTeams = (sData.teams || []).map((t: any) => {
                const newIds = (t.playerIds || []).filter((id: string) => id !== selectedPlayerForStats.id);
                return { ...t, playerIds: newIds, isIncomplete: newIds.length < 6 };
              });
              await updateDoc(doc(db, "sessions", "current"), {
                reserves: curRes.filter((id: string) => id !== selectedPlayerForStats.id),
                teams: updatedTeams
              });
            }
          }
        } catch (sessionErr) {
          console.warn("Erro ao retirar ausente da sessão ativa:", sessionErr);
        }
      }

      setSelectedPlayerForStats(null);
    } catch (e) {
      alert("Erro ao salvar alterações do atleta.");
    } finally {
      setIsSavingStats(false);
    }
  };

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto pb-6 gap-4 animate-fade-in">
      {/* PAINEL DE OCUPAÇÃO E COMPARTILHAMENTO */}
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
          <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-navy-deep text-white flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[21px]">groups</span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-headline-sm text-base sm:text-lg text-navy-deep font-bold tracking-wide truncate tabular-nums">
                    Lista Oficial · {confirmed.length}/{totalSlots}
                  </h2>
                  {isEditingMatchDate && isCurrentUserAdmin ? (
                    <div className="inline-flex items-center gap-1.5 bg-surface-container-low px-2 py-1 rounded-lg border border-navy-deep/20">
                      <input
                        type="date"
                        value={tempMatchDate}
                        onChange={(e) => setTempMatchDate(e.target.value)}
                        className="text-xs font-bold text-navy-deep bg-transparent outline-none cursor-pointer tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveNewMatchDate(tempMatchDate)}
                        className="px-2 py-0.5 rounded-md bg-navy-deep text-white text-[11px] font-bold"
                      >
                        Salvar
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingMatchDate(false)}
                        className="px-1.5 py-0.5 rounded-md bg-surface-container-high text-navy-deep text-[11px] font-bold"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 tabular-nums">
                      <span className="text-xs font-semibold text-primary-container">
                        {match?.date
                          ? new Date(match.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
                          : 'Definir Data'}
                      </span>
                      {isCurrentUserAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setTempMatchDate(match?.date || new Date().toISOString().split('T')[0]);
                            setIsEditingMatchDate(true);
                          }}
                          className="inline-flex items-center gap-0.5 min-h-[28px] px-2 py-0.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-navy-deep border border-navy-deep/12 text-[11px] font-semibold transition-colors active:scale-95"
                          title="Alterar data da pelada"
                        >
                          <span className="material-symbols-outlined text-[13px]">edit_calendar</span>
                          <span>Alterar</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <p className="font-body-sm text-xs text-on-surface-variant truncate tabular-nums">
                  {remainingSlots === 0
                    ? 'Vagas completas · Novos confirmados entram na suplência'
                    : `Restam ${remainingSlots} vaga(s) para fechar as 5 equipes`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem('oa_open_history_tab', 'true');
                  onPageChange(Page.TeamBalancing);
                }}
                className="flex-1 sm:flex-initial min-h-[40px] py-2 px-3 rounded-xl bg-surface-container-low/80 hover:bg-surface-container text-navy-deep font-headline-sm text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 border border-navy-deep/12 active:scale-95 transition-all"
                title="Consultar ou editar peladas encerradas no histórico"
              >
                <span className="material-symbols-outlined text-[17px]">history</span>
                <span>HISTÓRICO</span>
              </button>

              <button
                type="button"
                onClick={handleShareRoster}
                className="flex-1 sm:flex-initial min-h-[40px] py-2 px-3.5 rounded-xl bg-navy-deep hover:bg-[#002e5e] text-white font-headline-sm text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 active:scale-95 transition-all shrink-0"
              >
                <span className="material-symbols-outlined text-[17px]">share</span>
                <span>{copiedFeedback ? 'COPIADO!' : 'ZAP DA LISTA'}</span>
              </button>
            </div>
          </div>

          {/* Barra de Progresso */}
          <div className="w-full h-2 bg-navy-deep/8 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-primary-container transition-all duration-500"
              style={{ width: `${Math.min(100, (confirmed.length / totalSlots) * 100)}%` }}
            />
          </div>

          {/* 3 Indicadores Rápidos */}
          <div className="grid grid-cols-3 divide-x divide-navy-deep/10 pt-1">
            <div className="flex flex-col items-center justify-center px-2 py-1 text-center">
              <span className="font-scoreboard-num text-2xl sm:text-[28px] leading-none text-navy-deep font-bold tabular-nums">
                {confirmedField.length}/{fieldSlots}
              </span>
              <span className="text-[11px] text-on-surface-variant font-medium mt-1">
                Linha
              </span>
            </div>

            <div className="flex flex-col items-center justify-center px-2 py-1 text-center">
              <span className="font-scoreboard-num text-2xl sm:text-[28px] leading-none text-primary-container font-bold tabular-nums">
                {confirmedGKs.length}/{gkSlots}
              </span>
              <span className="text-[11px] text-on-surface-variant font-medium mt-1">
                Goleiros
              </span>
            </div>

            <div className="flex flex-col items-center justify-center px-2 py-1 text-center">
              <span className="font-scoreboard-num text-2xl sm:text-[28px] leading-none text-amber-700 font-bold tabular-nums">
                {waitingList.length}
              </span>
              <span className="text-[11px] text-on-surface-variant font-medium mt-1">
                Suplentes
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* BUSCA E FILTROS */}
      <div className="flex flex-col gap-2.5">
        <div className="relative w-full">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">
            search
          </span>
          <input
            type="text"
            id="player-search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar atleta por nome ou posição..."
            className="w-full pl-10 pr-4 py-2.5 min-h-[44px] rounded-xl bg-white text-navy-deep font-body-md text-sm outline-none placeholder:text-outline focus:border-navy-deep/40 transition-colors border border-navy-deep/12"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5 tabular-nums">
          {isCurrentUserAdmin && (
            <button
              type="button"
              onClick={() => setSelectedFilter('all')}
              className={`whitespace-nowrap min-h-[38px] px-3.5 py-1.5 rounded-xl font-label-md text-xs font-bold transition-all active:scale-95 ${
                selectedFilter === 'all'
                  ? 'bg-navy-deep text-white'
                  : 'bg-white text-navy-deep border border-navy-deep/12 hover:bg-surface-container-low'
              }`}
            >
              Todos ({players.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectedFilter(isCurrentUserAdmin ? 'confirmed' : 'all')}
            className={`whitespace-nowrap min-h-[38px] px-3.5 py-1.5 rounded-xl font-label-md text-xs font-bold transition-all active:scale-95 ${
              (isCurrentUserAdmin ? selectedFilter === 'confirmed' : (selectedFilter === 'all' || selectedFilter === 'confirmed'))
                ? 'bg-navy-deep text-white'
                : 'bg-white text-navy-deep border border-navy-deep/12 hover:bg-surface-container-low'
            }`}
          >
            Confirmados ({confirmed.length})
          </button>
          {waitingList.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedFilter('waiting')}
              className={`whitespace-nowrap min-h-[38px] px-3.5 py-1.5 rounded-xl font-label-md text-xs font-bold transition-all active:scale-95 ${
                selectedFilter === 'waiting'
                  ? 'bg-amber-600 text-white'
                  : 'bg-amber-50 text-amber-900 border border-amber-300/70'
              }`}
            >
              Suplentes ({waitingList.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectedFilter('goalkeeper')}
            className={`whitespace-nowrap min-h-[38px] px-3.5 py-1.5 rounded-xl font-label-md text-xs font-bold transition-all active:scale-95 ${
              selectedFilter === 'goalkeeper'
                ? 'bg-navy-deep text-white'
                : 'bg-white text-navy-deep border border-navy-deep/12 hover:bg-surface-container-low'
            }`}
          >
            Goleiros ({visibleBasePlayers.filter(p => p.position === 'Goleiro').length})
          </button>
          {isCurrentUserAdmin && (
            <>
              <button
                type="button"
                onClick={() => setSelectedFilter('monthly')}
                className={`whitespace-nowrap min-h-[38px] px-3.5 py-1.5 rounded-xl font-label-md text-xs font-bold transition-all active:scale-95 ${
                  selectedFilter === 'monthly'
                    ? 'bg-navy-deep text-white'
                    : 'bg-white text-navy-deep border border-navy-deep/12 hover:bg-surface-container-low'
                }`}
              >
                Mensalistas
              </button>
              <button
                type="button"
                onClick={() => setSelectedFilter('guest')}
                className={`whitespace-nowrap min-h-[38px] px-3.5 py-1.5 rounded-xl font-label-md text-xs font-bold transition-all active:scale-95 ${
                  selectedFilter === 'guest'
                    ? 'bg-navy-deep text-white'
                    : 'bg-white text-navy-deep border border-navy-deep/12 hover:bg-surface-container-low'
                }`}
              >
                Avulsos
              </button>
            </>
          )}
        </div>
      </div>

      {/* ALERTA DA REGRA DAS 18H (ADMIN) */}
      {isCurrentUserAdmin && unpaidPlan.isPastDeadline && unpaidPlan.isInEnforcementWindow && unpaidPlan.overdueToRemove.length > 0 && (
        <div className="w-full rounded-2xl p-3.5 sm:p-4 bg-primary-container/[0.06] border border-primary-container/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary-container text-white flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">person_remove</span>
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-navy-deep tabular-nums">
                {unpaidPlan.overdueToRemove.length} avulso(s) sem pagamento após às 18h da véspera
              </p>
              <p className="text-[11px] text-on-surface-variant leading-snug">
                {unpaidPlan.promotedPreview.length > 0
                  ? `Ao retirar, ${unpaidPlan.promotedPreview.length} suplente(s) (${unpaidPlan.promotedPreview.map(p => p.name).join(', ')}) assumem a(s) vaga(s).`
                  : 'Não há suplentes elegíveis na fila; as vagas ficarão abertas.'}
                {unpaidPlan.inReviewProtected.length > 0 ? ` (${unpaidPlan.inReviewProtected.length} com comprovante em análise protegido(s).)` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isRemovingUnpaid}
            onClick={async () => {
              const removedList = unpaidPlan.overdueToRemove.map(p => `• ${p.name}`).join('\n');
              const promotedList = unpaidPlan.promotedPreview.length > 0
                ? `\n\nSuplente(s) que assumirão a vaga:\n${unpaidPlan.promotedPreview.map(p => `• ${p.name}`).join('\n')}`
                : '\n\nAs vagas ficarão abertas na lista.';
              if (!confirm(`Retirar ${unpaidPlan.overdueToRemove.length} atleta(s) sem pagamento até às 18h?\n\n${removedList}${promotedList}`)) return;
              setIsRemovingUnpaid(true);
              try {
                const res = await removeUnpaidAndPromoteSuplentes(players, match, currentUser?.uid);
                alert(
                  `✅ ${res.removedNames.length} atleta(s) retirado(s) da lista!` +
                  (res.promotedNames.length > 0 ? `\n\n⬆️ Suplente(s) promovido(s): ${res.promotedNames.join(', ')}` : '')
                );
              } catch {
                alert('Erro ao retirar atletas não pagos.');
              } finally {
                setIsRemovingUnpaid(false);
              }
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-primary-container hover:bg-[#c80510] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all shrink-0 disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[17px]">swap_horiz</span>
            <span>{isRemovingUnpaid ? 'Atualizando...' : 'Retirar e Dar Vaga'}</span>
          </button>
        </div>
      )}

      {/* LISTA DE ATLETAS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5" id="player-roster-list">
        {filteredPlayers.length > 0 ? (
          filteredPlayers.map((player, idx) => {
            const isGK = player.position === 'Goleiro';
            const isPresent = player.status === 'presente';
            const isAbsent = player.status === 'ausente';
            const waitingIdx = waitingList.findIndex(w => w.id === player.id);

            const jerseyNum = player.number || (idx + 1);
            const jerseyFormatted = String(jerseyNum).padStart(2, '0');

            return (
              <div
                key={player.id}
                className={`player-card relative w-full rounded-2xl p-3.5 transition-colors flex flex-col justify-between gap-2.5 border ${
                  isAbsent
                    ? 'bg-surface-container-low/75 border-navy-deep/8 opacity-75'
                    : waitingIdx >= 0
                      ? 'bg-amber-50/45 border-amber-300/70'
                      : 'bg-white border-navy-deep/10 shadow-[0_1px_6px_rgba(0,58,117,0.03)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className={`font-scoreboard-num text-2xl leading-none tracking-tight w-7 text-center shrink-0 tabular-nums ${
                        isPresent
                          ? (isGK ? 'text-navy-deep' : 'text-primary-container')
                          : 'text-outline'
                      }`}
                    >
                      {jerseyFormatted}
                    </span>

                    <div className={`relative w-10 h-10 rounded-full overflow-hidden shrink-0 bg-surface-container border border-navy-deep/10 ${isAbsent ? 'grayscale' : ''}`}>
                      <img
                        src={player.photoUrl}
                        alt={player.name}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>

                    <div className="flex flex-col min-w-0 flex-1">
                      <span className={`font-headline-sm text-sm text-navy-deep font-bold truncate ${isAbsent ? 'line-through text-on-surface-variant' : ''}`}>
                        {player.name}
                      </span>

                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                        {isCurrentUserAdmin ? (
                          <select
                            value={player.position}
                            onChange={(e) => handleQuickChangePosition(player.id, e.target.value)}
                            className="text-[11px] font-bold text-navy-deep bg-surface-container-low rounded-md px-1.5 py-0.5 border border-navy-deep/12 outline-none cursor-pointer hover:bg-surface-container"
                            title="Alterar posição do atleta"
                          >
                            <option value="Goleiro">Goleiro</option>
                            <option value="Zagueiro">Zagueiro</option>
                            <option value="Volante">Volante</option>
                            <option value="Meia">Meia</option>
                            <option value="Atacante">Atacante</option>
                          </select>
                        ) : (
                          <span className="text-xs font-medium text-on-surface-variant">{player.position}</span>
                        )}
                        {isCurrentUserAdmin && (
                          <>
                            <span className="text-outline text-xs">·</span>
                            <span className="text-[11px] text-on-surface-variant font-medium">
                              {player.playerType === 'mensalista' ? 'Mensalista' : 'Avulso'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Status e exceções */}
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {isCurrentUserAdmin ? (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(player)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-label-md text-[10px] font-bold uppercase tracking-wide select-none cursor-pointer hover:opacity-85 active:scale-95 ${
                          isPresent
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : isAbsent
                              ? 'bg-primary-container/10 text-primary-container border border-primary-container/25'
                              : 'bg-surface-container text-on-surface-variant border border-navy-deep/10'
                        }`}
                        title="Clique para alternar status"
                      >
                        {isPresent ? 'Presente' : isAbsent ? 'Ausente' : 'Pendente'}
                      </button>
                    ) : waitingIdx < 0 ? (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg font-label-md text-[10px] font-bold uppercase tracking-wide bg-emerald-50 text-emerald-800 border border-emerald-200">
                        Confirmado
                      </span>
                    ) : null}

                    {waitingIdx >= 0 && (
                      <span className="text-[10px] font-bold text-amber-900 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-md tabular-nums">
                        #{waitingIdx + 1} Suplente
                      </span>
                    )}

                    {(player.hasNoShowFine || player.hasLateRemovalFine) && (
                      <span className="text-[10px] font-bold text-primary-container bg-primary-container/10 border border-primary-container/20 px-2 py-0.5 rounded-md tabular-nums">
                        Multado{player.fineAmount ? ` · R$ ${player.fineAmount}` : ''}
                      </span>
                    )}

                    {isCurrentUserAdmin && isPresent && waitingIdx < 0 && !isAvulsoExemptOrPaid(player, match) && hasPendingReceiptReview(player) && (
                      <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-md">
                        Em análise
                      </span>
                    )}

                    {isCurrentUserAdmin && isPresent && waitingIdx < 0 && unpaidPlan.isPastDeadline && !isAvulsoExemptOrPaid(player, match) && !hasPendingReceiptReview(player) && (
                      <span className="text-[10px] font-bold text-primary-container bg-primary-container/10 px-2 py-0.5 rounded-md">
                        Sem pgto (18h)
                      </span>
                    )}

                    {isCurrentUserAdmin && isAbsent && player.removedForUnpaidMatchDate && player.removedForUnpaidMatchDate === match?.date && (
                      <span className="text-[10px] font-bold text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-md">
                        Retirado (18h)
                      </span>
                    )}
                  </div>
                </div>

                {/* Ações do Administrador */}
                {isCurrentUserAdmin && (
                  <div className="flex items-center justify-end gap-3 pt-2 border-t border-navy-deep/8 flex-wrap">
                    {waitingIdx >= 0 && (
                      <button
                        type="button"
                        onClick={() => handlePullToMatch(player.id)}
                        className="min-h-[30px] text-[11px] font-bold text-primary-container hover:underline flex items-center gap-0.5 active:scale-95"
                        title="Promover da fila de espera para confirmado"
                      >
                        <span className="material-symbols-outlined text-[15px]">arrow_upward</span>
                        <span>Confirmar</span>
                      </button>
                    )}

                    {(player.hasNoShowFine || player.hasLateRemovalFine) && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm(`Confirmar quitação/remoção da multa de ${player.name}?`)) return;
                          await updateDoc(doc(db, "players", player.id), {
                            hasNoShowFine: false,
                            hasLateRemovalFine: false,
                            fineAmount: 0,
                            fineReason: null
                          }).catch(() => {});
                        }}
                        className="min-h-[30px] text-[11px] font-bold text-primary-container hover:underline flex items-center gap-0.5 active:scale-95"
                      >
                        <span className="material-symbols-outlined text-[15px]">paid</span>
                        <span>Quitar Multa</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleSuplentePenalty(player)}
                      className={`min-h-[30px] text-[11px] font-bold flex items-center gap-0.5 active:scale-95 ${
                        player.suplenteNextMatch ? 'text-amber-800 hover:underline' : 'text-on-surface-variant hover:text-amber-800'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]">
                        {player.suplenteNextMatch ? 'event_available' : 'person_cancel'}
                      </span>
                      <span>{player.suplenteNextMatch ? 'Liberar' : 'Suplente'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(player)}
                      className="min-h-[30px] text-[11px] font-bold text-navy-deep flex items-center gap-0.5 hover:underline active:scale-95"
                    >
                      <span className="material-symbols-outlined text-[15px]">tune</span>
                      <span>Editar</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="md:col-span-2 p-8 rounded-2xl bg-white text-center text-on-surface-variant text-sm border border-navy-deep/10">
            Nenhum atleta encontrado para o filtro selecionado.
          </div>
        )}
      </div>

      {/* MODAL: EDITAR ATLETA & GOLS MARCADOS (PORTALIZADO PARA EVITAR TELA AZUL E COM TOTAL RESPONSIVIDADE) */}
      {selectedPlayerForStats && typeof document !== 'undefined' && createPortal(
        <div 
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100vw', height: '100dvh', zIndex: 99999 }}
          className="bg-navy-deep/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedPlayerForStats(null);
          }}
        >
          <div 
            className="bg-white text-navy-deep rounded-2xl sm:rounded-3xl p-4 sm:p-6 w-full max-w-lg max-h-[90dvh] shadow-2xl border border-surface-container-high/60 flex flex-col gap-4 relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-surface-container-high/60 pb-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary-container/10 text-primary-container flex items-center justify-center font-bold shrink-0">
                  <span className="material-symbols-outlined text-[22px]">manage_accounts</span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-headline-sm text-base sm:text-lg text-navy-deep font-bold uppercase truncate">
                      Editar Atleta (Admin)
                    </h3>
                  </div>
                  <p className="font-body-sm text-xs text-outline truncate">
                    Modifique dados, scout e penalidades
                  </p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setSelectedPlayerForStats(null)} 
                className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-outline hover:text-navy-deep transition-all shrink-0 active:scale-95"
                title="Fechar"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex flex-col gap-3.5 overflow-y-auto min-h-0 flex-1 pr-1">
              {/* NOME DO ATLETA */}
              <div>
                <label className="font-label-md text-xs sm:text-sm text-navy-deep font-bold block mb-1">
                  Nome do Atleta
                </label>
                <input 
                  type="text"
                  value={statsData.name}
                  onChange={(e) => setStatsData({ ...statsData, name: e.target.value })}
                  placeholder="Nome do atleta"
                  className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md font-semibold text-navy-deep text-base focus:bg-white focus:border-primary-container transition-all"
                />
              </div>

              {/* POSIÇÃO TÁTICA CADASTRADA */}
              <div>
                <label className="font-label-md text-xs sm:text-sm text-navy-deep font-bold block mb-1">
                  Posição Cadastrada
                </label>
                <select 
                  value={statsData.position}
                  onChange={(e) => setStatsData({ ...statsData, position: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md font-bold text-navy-deep text-base focus:bg-white focus:border-primary-container transition-all cursor-pointer"
                >
                  <option value="Goleiro">🧤 Goleiro</option>
                  <option value="Zagueiro">🛡️ Zagueiro</option>
                  <option value="Volante">⚓ Volante</option>
                  <option value="Meia">🎯 Meia</option>
                  <option value="Atacante">⚽ Atacante</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-label-md text-xs sm:text-sm text-outline font-semibold block mb-1">Categoria</label>
                  <select 
                    value={statsData.playerType}
                    onChange={(e) => setStatsData({ ...statsData, playerType: e.target.value as any })}
                    className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md text-navy-deep font-semibold text-base cursor-pointer"
                  >
                    <option value="mensalista">Mensalista VIP</option>
                    <option value="avulso">Avulso</option>
                  </select>
                </div>

                <div>
                  <label className="font-label-md text-xs sm:text-sm text-outline font-semibold block mb-1">Permissão</label>
                  <select 
                    value={statsData.role}
                    onChange={(e) => setStatsData({ ...statsData, role: e.target.value as any })}
                    className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md text-navy-deep font-semibold text-base cursor-pointer"
                  >
                    <option value="player">Atleta</option>
                    <option value="admin">Diretoria (Admin)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-label-md text-xs sm:text-sm text-outline font-semibold block mb-1">Status na Lista da Pelada</label>
                <select 
                  value={statsData.status}
                  onChange={(e) => setStatsData({ ...statsData, status: e.target.value as any })}
                  className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md text-navy-deep font-bold text-base cursor-pointer"
                >
                  <option value="presente">🟢 Presente (Confirmado)</option>
                  <option value="pendente">🟡 Pendente</option>
                  <option value="ausente">🔴 Ausente</option>
                </select>
              </div>

              {/* PENALIDADE DE SUPLENTE AUTOMÁTICO */}
              <div className="bg-amber-500/10 p-3 sm:p-3.5 rounded-xl border border-amber-500/30 flex items-center justify-between gap-3">
                <div>
                  <label className="font-label-md text-xs sm:text-sm text-amber-900 font-bold flex items-center gap-1.5">
                    <span>⚠️</span> Suplente Automático
                  </label>
                  <span className="font-body-sm text-[11px] sm:text-xs text-amber-800 block leading-tight">
                    Colocou o nome na lista e faltou na pelada anterior
                  </span>
                </div>
                <input 
                  type="checkbox"
                  checked={statsData.suplenteNextMatch}
                  onChange={(e) => setStatsData({ ...statsData, suplenteNextMatch: e.target.checked })}
                  className="w-5 h-5 accent-amber-600 rounded cursor-pointer shrink-0"
                />
              </div>

              {/* SCOUT: GOLS MARCADOS */}
              <div className="bg-surface-container-low p-3 sm:p-3.5 rounded-xl flex items-center justify-between border border-surface-container-high/60 gap-2">
                <div>
                  <label className="font-label-md text-xs sm:text-sm text-navy-deep font-bold flex items-center gap-1.5">
                    <span>⚽</span> Gols Marcados
                  </label>
                  <span className="font-body-sm text-xs text-outline block leading-tight">
                    Scout oficial da temporada
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setStatsData({ ...statsData, goals: Math.max(0, statsData.goals - 1) })}
                    className="w-9 h-9 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-navy-deep flex items-center justify-center font-bold text-lg active:scale-95 transition-all"
                  >
                    -
                  </button>
                  <input 
                    type="number"
                    min="0"
                    value={statsData.goals}
                    onChange={(e) => setStatsData({ ...statsData, goals: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-14 sm:w-16 h-9 rounded-lg bg-white text-center font-scoreboard-num text-xl text-primary-container font-bold border border-surface-container-high outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setStatsData({ ...statsData, goals: statsData.goals + 1 })}
                    className="w-9 h-9 rounded-lg bg-primary-container hover:bg-primary-bright text-on-primary flex items-center justify-center font-bold text-lg active:scale-95 shadow-sm transition-all"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between gap-2 pt-3 border-t border-surface-container-high/60 shrink-0 flex-wrap sm:flex-nowrap">
              <button 
                type="button"
                onClick={() => {
                  const p = selectedPlayerForStats;
                  setSelectedPlayerForStats(null);
                  handleDeletePlayer(p);
                }}
                className="px-3 py-2.5 rounded-xl text-error hover:bg-error/10 font-label-md text-xs sm:text-sm flex items-center gap-1 transition-all active:scale-95"
              >
                <span className="material-symbols-outlined text-[16px]">delete</span>
                <span>Excluir</span>
              </button>

              <div className="flex items-center gap-2 ml-auto">
                <button 
                  type="button"
                  onClick={() => setSelectedPlayerForStats(null)}
                  className="px-3.5 sm:px-4 py-2.5 rounded-xl bg-surface-container text-navy-deep font-label-md text-xs sm:text-sm hover:bg-surface-container-high transition-all active:scale-95"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSaveStats}
                  disabled={isSavingStats}
                  className="px-4 sm:px-5 py-2.5 rounded-xl bg-primary-container hover:bg-[#c80510] text-white font-headline-sm text-xs sm:text-sm font-bold flex items-center gap-1.5 active:scale-95 transition-all disabled:opacity-50"
                >
                  <span>{isSavingStats ? 'Salvando...' : 'Salvar Alterações'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default PlayerList;
