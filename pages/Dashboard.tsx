import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Match, Player, Page, PixConfig } from '../types.ts';
import { db, doc, getDoc, updateDoc, setDoc, collection, onSnapshot, addDoc, deleteDoc, query, where, orderBy, limit } from '../services/firebase.ts';
import { MASTER_ADMIN_EMAIL, MAIN_LOGO_URL } from '../constants.tsx';
import { getNotificationStatus, requestNotificationPermission, broadcastNotification, sendPendingAthletesReminder, sendBackgroundPushOnly, testBackgroundPush } from '../services/notificationService.ts';
import { isLateRemovalTime, checkLateRemovalDeadline, checkPaymentDeadline, checkMatchEveInfo, getUnpaidOverduePlan } from '../utils/timeUtils.ts';
import { removeUnpaidAndPromoteSuplentes } from '../services/rosterService.ts';
import { DEFAULT_PIX_CONFIG } from '../utils/pixUtils.ts';
import { PixPaymentModal, PixIcon } from '../components/PixPaymentModal.tsx';
import { getCurrentMonthKey, getMonthName, getMensalistaPaymentInfo, MENSALISTA_DUE_DAY } from '../utils/mensalistaUtils.ts';
import { playSound, playWhistleSound } from '../utils/sound.ts';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';
import { CoverTeamSection } from '../components/CoverTeamSection.tsx';
import { SantaHat } from '../components/SantaHat.tsx';
import { LiveMiniPitch } from '../components/LiveMiniPitch.tsx';
import { SeasonArchiveModal } from '../components/SeasonArchiveModal.tsx';

interface DashboardProps {
  match: Match | null;
  players: Player[];
  user: any;
  currentUserRole?: 'admin' | 'player';
  onPageChange: (page: Page) => void;
  isChristmasThemeActive?: boolean;
  christmasThemeMode?: 'auto' | 'enabled' | 'disabled';
  activeSeason?: number;
  archivedSeasons?: number[];
}

const Dashboard: React.FC<DashboardProps> = ({ 
  match, 
  players = [], 
  user, 
  currentUserRole, 
  onPageChange,
  isChristmasThemeActive = false,
  christmasThemeMode = 'auto',
  activeSeason = 2026,
  archivedSeasons = []
}) => {
  const [isUpdating, setIsUpdating] = useState(false);
  const [prices, setPrices] = useState(() => {
    try {
      const cached = localStorage.getItem('oa_real_finance_cache');
      if (cached) {
        const parsed = JSON.parse(cached);
        return {
          mensalista: parsed.mensalista ?? 60,
          avulso: parsed.avulso ?? 40,
          multa: parsed.multa ?? 20
        };
      }
    } catch {}
    return { mensalista: 60, avulso: 40, multa: 20 };
  });

  // Admin Quick Actions states
  const [isReleasingList, setIsReleasingList] = useState(false);
  const [isOpenPeladaModal, setIsOpenPeladaModal] = useState(false);
  const [peladaModalMode, setPeladaModalMode] = useState<'new_list' | 'edit_date'>('new_list');
  const [nextPeladaForm, setNextPeladaForm] = useState({
    date: '',
    time: '20:00',
    location: 'Granja Cantinho do Céu'
  });
  const [pendingSeasonRollover, setPendingSeasonRollover] = useState<{
    date: string;
    time: string;
    location: string;
    targetYear: number;
  } | null>(null);
  const [isSendingPendingPush, setIsSendingPendingPush] = useState(false);
  const [isRemovingUnpaid, setIsRemovingUnpaid] = useState(false);
  const [lastAutoEveSentAt, setLastAutoEveSentAt] = useState<string | null>(null);
  const [showNotifTools, setShowNotifTools] = useState(false);
  const [isAddingManual, setIsAddingManual] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isEditingPrices, setIsEditingPrices] = useState(false);
  const [priceForm, setPriceForm] = useState({ mensalista: 60, avulso: 40, multa: 20 });
  const [pixConfig, setPixConfig] = useState<PixConfig>(DEFAULT_PIX_CONFIG);
  const [pixForm, setPixForm] = useState<PixConfig>(DEFAULT_PIX_CONFIG);
  const [isSavingPrices, setIsSavingPrices] = useState(false);
  const [isPixModalOpen, setIsPixModalOpen] = useState(false);
  const [pixPaymentMode, setPixPaymentMode] = useState<'all' | 'multa_only' | 'pelada_only'>('all');
  const [sharedReceiptFile, setSharedReceiptFile] = useState<File | null>(null);
  const [newPlayerData, setNewPlayerData] = useState({
    name: '',
    position: 'Atacante',
    playerType: 'avulso' as 'mensalista' | 'avulso',
    status: 'presente' as 'presente' | 'pendente' | 'ausente',
    goals: 0
  });

  useEffect(() => {
    const unsubPrices = onSnapshot(doc(db, "settings", "finance"), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as any;
        const normalized = {
          mensalista: Number(data.mensalista) || 60,
          avulso: Number(data.avulso) || 40,
          multa: Number(data.multa) || 20
        };
        const normalizedPix: PixConfig = {
          pixKey: data.pixKey || DEFAULT_PIX_CONFIG.pixKey,
          pixKeyType: data.pixKeyType || DEFAULT_PIX_CONFIG.pixKeyType,
          receiverName: data.receiverName || DEFAULT_PIX_CONFIG.receiverName,
          receiverCity: data.receiverCity || DEFAULT_PIX_CONFIG.receiverCity,
          bankLabel: data.bankLabel || DEFAULT_PIX_CONFIG.bankLabel
        };
        setPrices(normalized);
        setPriceForm(normalized);
        setPixConfig(normalizedPix);
        setPixForm(normalizedPix);
        try {
          localStorage.setItem('oa_real_finance_cache', JSON.stringify({ ...normalized, ...normalizedPix }));
        } catch {}
      }
    });
    return () => unsubPrices();
  }, []);

  // Verifica se o atleta acabou de compartilhar um comprovante direto do app do banco (Web Share Target API)
  useEffect(() => {
    const checkSharedReceipt = async () => {
      try {
        if (!('caches' in window)) return;
        const cache = await caches.open('oa-shared-receipt-cache');
        const response = await cache.match('/__shared-receipt-file');
        if (response) {
          const blob = await response.blob();
          const encodedName = response.headers.get('X-Receipt-Name') || 'comprovante.jpg';
          const fileName = decodeURIComponent(encodedName);
          const file = new File([blob], fileName, { type: blob.type || 'image/jpeg' });
          await cache.delete('/__shared-receipt-file');
          setSharedReceiptFile(file);
          setIsPixModalOpen(true);

          if (window.location.search.includes('shared-receipt')) {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }
      } catch (e) {
        console.warn('Erro ao recuperar comprovante compartilhado:', e);
      }
    };

    checkSharedReceipt();
  }, []);


  const handleSaveFinancePrices = async () => {
    if (!isCurrentUserAdmin) return;
    setIsSavingPrices(true);
    try {
      const payload = {
        mensalista: Math.max(0, Number(priceForm.mensalista) || 0),
        avulso: Math.max(0, Number(priceForm.avulso) || 0),
        multa: Math.max(0, Number(priceForm.multa) || 0),
        pixKey: (pixForm.pixKey || DEFAULT_PIX_CONFIG.pixKey).trim(),
        pixKeyType: pixForm.pixKeyType || 'email',
        receiverName: (pixForm.receiverName || DEFAULT_PIX_CONFIG.receiverName).trim(),
        receiverCity: (pixForm.receiverCity || DEFAULT_PIX_CONFIG.receiverCity).trim(),
        updatedAt: new Date().toISOString()
      };
      await setDoc(doc(db, "settings", "finance"), payload, { merge: true });
      if (match?.id) {
        await updateDoc(doc(db, "matches", match.id), { price: payload.avulso }).catch(() => {});
      }
      setIsEditingPrices(false);
      alert("Valores e Chave Pix Oficial atualizados com sucesso!");
    } catch {
      alert("Erro ao salvar valores.");
    } finally {
      setIsSavingPrices(false);
    }
  };

  // Presença do atleta atual
  const currentPlayer = players.find(p => 
    p.id === user?.uid || 
    (user?.email && p.email && p.email.toLowerCase() === user.email.toLowerCase())
  );
  const isConfirmed = currentPlayer?.status === 'presente';
  const isRefused = currentPlayer?.status === 'ausente';

  // Comprovante recente do atleta atual para auditoria e garantia de status PAGO
  const [currentAthleteReceipt, setCurrentAthleteReceipt] = useState<any>(null);
  useEffect(() => {
    if (!currentPlayer?.id) return;
    const qReceipt = query(
      collection(db, "receipts"),
      where("playerId", "==", currentPlayer.id),
      orderBy("createdAt", "desc"),
      limit(1)
    );
    const unsub = onSnapshot(
      qReceipt,
      (snap) => {
        if (!snap.empty) {
          setCurrentAthleteReceipt(snap.docs[0].data());
        } else {
          setCurrentAthleteReceipt(null);
        }
      },
      () => {}
    );
    return () => unsub();
  }, [currentPlayer?.id]);

  const isMaster = user?.email === MASTER_ADMIN_EMAIL;
  const isCurrentUserAdmin = isMaster || currentUserRole === 'admin' || currentPlayer?.role === 'admin';

  const displayLocation = match?.location && match.location.trim().toLowerCase() !== 'granja' && match.location.trim().toLowerCase() !== 'arena central' && match.location.trim().toLowerCase() !== 'elite arena pro'
    ? match.location
    : 'Granja Cantinho do Céu';

  // Sincronizar no Firestore se o local salvo anteriormente estiver apenas como "Granja" (somente Admin)
  useEffect(() => {
    if (isCurrentUserAdmin && match?.id && match.location?.trim().toLowerCase() === 'granja') {
      updateDoc(doc(db, "matches", match.id), { location: 'Granja Cantinho do Céu' }).catch(() => {});
    }
  }, [match, isCurrentUserAdmin]);

  // Auto-cura: Se o atleta possui comprovante aprovado para esta pelada mas o status consta como pendente, sincronizar para 'pago'
  useEffect(() => {
    if (!currentPlayer?.id) return;
    const isGK = currentPlayer.position === 'Goleiro';
    if (isGK) return;

    const hasApprovedReceipt = Boolean(
      currentAthleteReceipt &&
      (currentAthleteReceipt.matchDate === match?.date ||
       currentAthleteReceipt.matchId === match?.id ||
       (currentAthleteReceipt.createdAt && (Date.now() - new Date(currentAthleteReceipt.createdAt).getTime() < 48 * 60 * 60 * 1000)))
    );

    if (hasApprovedReceipt && currentPlayer.paymentStatus !== 'pago') {
      const updates: any = {
        paymentStatus: 'pago',
        paidMatchId: match?.id || '',
        paidMatchDate: match?.date || ''
      };
      if (currentPlayer.playerType === 'mensalista') {
        updates.monthlyPaid = true;
        updates.monthlyPaidMonth = getCurrentMonthKey();
      }
      setDoc(doc(db, "players", currentPlayer.id), updates, { merge: true }).catch(() => {});
      if (user?.uid && user.uid !== currentPlayer.id) {
        setDoc(doc(db, "players", user.uid), updates, { merge: true }).catch(() => {});
      }
    }
  }, [currentPlayer?.id, currentPlayer?.paymentStatus, currentAthleteReceipt, match?.id, match?.date, user?.uid]);

  const updatePresence = async (newStatus: 'presente' | 'ausente') => {
    if (!user || isUpdating) return;

    if (newStatus === 'ausente' && isConfirmed) {
      const deadlineInfo = checkLateRemovalDeadline(match);
      if (deadlineInfo.isLate) {
        const confirmMsg = 
          `⚠️ MULTA POR CANCELAMENTO APÓS AS 18H DA VÉSPERA ⚠️\n\n` +
          `O regulamento oficial da pelada estabelece que a retirada do nome deve ser feita até às 18:00 do dia anterior à pelada (${deadlineInfo.formattedDeadline}).\n\n` +
          `Como o horário limite foi ultrapassado, ao retirar o nome agora será gerada uma MULTA em seu nome. A Diretoria comunicará o valor a ser pago e você entrará como suplente na próxima rodada.\n\n` +
          `Deseja realmente confirmar a desistência e assumir a multa?`;

        if (!confirm(confirmMsg)) {
          return;
        }
      }
    }

    setIsUpdating(true);
    try {
      if (newStatus === 'presente') {
        playSound('cheer');
        if (getNotificationStatus() === 'default') {
          await requestNotificationPermission(user.uid, currentPlayer?.id);
        }
      }

      const updates: any = { status: newStatus };
      if (newStatus === 'presente') {
        updates.confirmedAt = new Date().toISOString();
        updates.removedForUnpaidAt = null;
        updates.removedForUnpaidMatchDate = null;
        updates.removedForUnpaidReason = null;
      } else {
        updates.confirmedAt = null;
        const deadlineInfo = checkLateRemovalDeadline(match);
        if (isConfirmed && deadlineInfo.isLate && match) {
          await addDoc(collection(db, "lateRemovals"), {
            playerId: user.uid,
            playerName: currentPlayer?.name || user.displayName || "Atleta",
            timestamp: new Date().toISOString(),
            matchId: match.id,
            matchLocation: match.location || 'Granja Cantinho do Céu',
            matchDate: match.date || '',
            status: 'pendente',
            reason: 'Retirada de nome após as 18h da véspera'
          }).catch(() => {});

          updates.hasLateRemovalFine = true;
          updates.fineAmount = prices.multa || 20;
          updates.suplenteNextMatch = true;
        } else {
          // Retirou ANTES das 18h: 100% ISENTO! Só limpa flags caso existissem
          if (currentPlayer?.suplenteNextMatch) {
            updates.suplenteNextMatch = false;
          }
          if (isCurrentUserAdmin && (currentPlayer?.hasLateRemovalFine || currentPlayer?.hasNoShowFine || (currentPlayer?.fineAmount || 0) > 0)) {
            updates.hasLateRemovalFine = false;
            updates.hasNoShowFine = false;
            updates.fineAmount = 0;
            updates.fineReason = null;
          }
        }
      }

      const targetId = currentPlayer?.id || user.uid;
      await setDoc(doc(db, "players", targetId), updates, { merge: true });
      if (targetId !== user.uid) {
        await setDoc(doc(db, "players", user.uid), updates, { merge: true }).catch(() => {});
      }

      // Dispara Web Push em segundo plano para colegas com o aplicativo fechado ou minimizado
      const actorName = currentPlayer?.name || user.displayName || 'Atleta';
      if (newStatus === 'presente') {
        sendBackgroundPushOnly('✅ CONFIRMADO!', `${actorName} vai pro jogo!`, user.uid, 'single');
      } else {
        sendBackgroundPushOnly('🚫 RECUSOU!', `${actorName} não poderá participar.`, user.uid, 'single');
      }

      // Sincronizar com a sessão ativa de equipes (se o sorteio já tiver sido realizado)
      try {
        const sessionSnap = await getDoc(doc(db, "sessions", "current"));
        if (sessionSnap.exists()) {
          const sData = sessionSnap.data();
          if (Array.isArray(sData?.teams) && sData.teams.length > 0) {
            const allAssignedIds = new Set(sData.teams.flatMap((t: any) => t.playerIds || []));
            const curReserves: string[] = Array.isArray(sData.reserves) ? sData.reserves : [];

            if (newStatus === 'presente') {
              // Se o atleta confirmou após o sorteio e não está em nenhum time, adiciona aos reservas da sessão
              if (!allAssignedIds.has(targetId) && !curReserves.includes(targetId)) {
                await updateDoc(doc(db, "sessions", "current"), {
                  reserves: [...curReserves, targetId]
                });
              }
            } else if (newStatus === 'ausente') {
              // Se marcou ausência / desistência, retira dos reservas e das equipes sorteadas
              let sessionNeedsUpdate = false;
              let updatedReserves = curReserves;
              if (curReserves.includes(targetId)) {
                updatedReserves = curReserves.filter(id => id !== targetId);
                sessionNeedsUpdate = true;
              }

              // Se o atleta estava escalado em alguma das equipes sorteadas, retira-o imediatamente do time
              let updatedTeams = sData.teams;
              const isAssigned = sData.teams.some((t: any) => Array.isArray(t.playerIds) && t.playerIds.includes(targetId));
              if (isAssigned) {
                updatedTeams = sData.teams.map((t: any) => {
                  if (Array.isArray(t.playerIds) && t.playerIds.includes(targetId)) {
                    const newIds = t.playerIds.filter((id: string) => id !== targetId);
                    return {
                      ...t,
                      playerIds: newIds,
                      isIncomplete: newIds.length < 6
                    };
                  }
                  return t;
                });
                sessionNeedsUpdate = true;
              }

              if (sessionNeedsUpdate) {
                await updateDoc(doc(db, "sessions", "current"), {
                  reserves: updatedReserves,
                  teams: updatedTeams
                });
              }
            }
          }
        }
      } catch (err) {
        console.warn("Erro ao sincronizar reserva na sessão ativa:", err);
      }
    } catch (e) {
      alert("Erro ao atualizar presença.");
    } finally {
      setIsUpdating(false);
    }
  };

  // Helpers de data para sugerir a próxima pelada sem repetir a data antiga
  const formatLocalIsoDate = (d: Date): string => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getNextSaturdayIso = (): string => {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0 = Dom, 6 = Sáb
    let daysUntilSat = (6 - dayOfWeek + 7) % 7;
    if (daysUntilSat === 0) daysUntilSat = 7;
    const nextSat = new Date(now);
    nextSat.setDate(now.getDate() + daysUntilSat);
    return formatLocalIsoDate(nextSat);
  };

  const getPlus7DaysFromLastIso = (): string => {
    if (match?.date) {
      const base = new Date(match.date + 'T12:00:00');
      if (!isNaN(base.getTime())) {
        base.setDate(base.getDate() + 7);
        const candidate = formatLocalIsoDate(base);
        const todayIso = formatLocalIsoDate(new Date());
        if (candidate >= todayIso) return candidate;
      }
    }
    return getNextSaturdayIso();
  };

  // Abrir modal para Liberar Lista da Nova Pelada (exigindo/permitindo definir a nova data)
  const handleReleaseNextPelada = () => {
    if (!isCurrentUserAdmin) return;
    const suggestedDate = getPlus7DaysFromLastIso();
    setPeladaModalMode('new_list');
    setNextPeladaForm({
      date: suggestedDate,
      time: match?.time || '20:00',
      location: displayLocation || 'Granja Cantinho do Céu'
    });
    setIsOpenPeladaModal(true);
  };

  // Abrir modal apenas para corrigir/alterar a data e horário da pelada atual sem resetar a lista
  const handleOpenEditPeladaDate = () => {
    if (!isCurrentUserAdmin) return;
    setPeladaModalMode('edit_date');
    setNextPeladaForm({
      date: match?.date || getNextSaturdayIso(),
      time: match?.time || '20:00',
      location: displayLocation || 'Granja Cantinho do Céu'
    });
    setIsOpenPeladaModal(true);
  };

  // Executa a criação/atualização real da pelada (normal ou imediatamente após virada de temporada)
  const executeSavePelada = async (
    cleanDate: string,
    cleanTime: string,
    cleanLocation: string,
    mode: 'new_list' | 'edit_date',
    overrideMatchId: string | null | undefined,
    isSeasonRollover: boolean
  ) => {
    const now = new Date().toISOString();
    const matchPayload = {
      location: cleanLocation,
      date: cleanDate,
      time: cleanTime,
      type: 'Mini-Campo',
      price: prices.avulso || 40,
      fieldSlots: 30,
      gkSlots: 4,
      createdAt: now
    };

    const targetMatchId = overrideMatchId === undefined ? match?.id : overrideMatchId;
    if (targetMatchId) {
      await updateDoc(doc(db, "matches", targetMatchId), matchPayload);
    } else {
      await addDoc(collection(db, "matches"), {
        ...matchPayload,
        confirmedPlayers: 0
      });
    }

    const formattedDateBr = new Date(cleanDate + 'T12:00:00').toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });

    if (mode === 'new_list') {
      // REGRA OFICIAL DA PELADA:
      // Assim que o ADM liberar a nova pelada, TODO MENSALISTA tem de estar CONFIRMADO (status 'presente') com presença garantida!
      // Os atletas avulsos ficam com status 'pendente' aguardando confirmação individual na lista.
      const promises = players.map(async (p) => {
        const isMensal = p.playerType === 'mensalista';
        // Se for virada de temporada, zera status de pagamento para a nova temporada (não reaproveita pagamento do ano anterior)
        const isAlreadyPaidForNewPelada =
          !isSeasonRollover &&
          p.paymentStatus === 'pago' &&
          (p.paidMatchDate === cleanDate ||
            (p.lastPaymentAt && (Date.now() - new Date(p.lastPaymentAt).getTime() < 36 * 60 * 60 * 1000)));

        return updateDoc(doc(db, "players", p.id), {
          status: isMensal ? 'presente' : 'pendente',
          confirmedAt: isMensal ? now : null,
          courtCheckIn: false,
          removedForUnpaidAt: null,
          removedForUnpaidMatchDate: null,
          removedForUnpaidReason: null,
          paymentStatus: isMensal
            ? (isSeasonRollover ? 'pendente' : (p.paymentStatus || 'pendente'))
            : isAlreadyPaidForNewPelada
              ? 'pago'
              : 'pendente'
        });
      });

      await Promise.all(promises);

      // Garantir que nenhuma sessão antiga de times fique presa como ativa
      await deleteDoc(doc(db, "sessions", "current")).catch(() => {});
      localStorage.removeItem('oa_real_session_cache');

      // Disparar notificação oficial com a nova data e apito inicial
      try {
        playWhistleSound('start');
        await broadcastNotification(
          isSeasonRollover ? `🏆 TEMPORADA ${cleanDate.slice(0, 4)} ABERTA!` : "⚽ NOVA PELADA ABERTA!",
          isSeasonRollover
            ? `A Temporada ${activeSeason} foi arquivada e a nova lista de ${formattedDateBr} às ${cleanTime} (${cleanLocation}) está aberta! Mensalistas confirmados automaticamente. Pagamento (avulso) até às 18h da véspera — sem pagamento, a vaga vai ao suplente.`
            : `Lista liberada para ${formattedDateBr} às ${cleanTime} (${cleanLocation})! Mensalistas já estão confirmados automaticamente. Avulsos, confirmem e paguem até às 18h da véspera (sem pagamento, a vaga vai ao suplente)!`,
          user?.uid,
          'all',
          'start'
        );
      } catch {}

      setIsOpenPeladaModal(false);
      const totalMensalistas = players.filter(p => p.playerType === 'mensalista').length;
      alert(
        isSeasonRollover
          ? `🏆 Temporada ${activeSeason} arquivada com sucesso e Temporada ${cleanDate.slice(0, 4)} iniciada!\n\n✅ Lista aberta para ${formattedDateBr} às ${cleanTime}!\n⭐ Todos os ${totalMensalistas} mensalistas confirmados automaticamente!\n⚽ Avulsos aguardando confirmação na lista.\n⏰ Pagamento (avulso) até às 18h do dia anterior (quem não pagar é retirado e dá vaga ao suplente).`
          : `✅ Nova pelada aberta para ${formattedDateBr} às ${cleanTime}!\n\nRegra oficial da pelada aplicada:\n⭐ Todos os ${totalMensalistas} mensalistas foram confirmados automaticamente na lista com presença garantida!\n⚽ Os atletas avulsos estão com status "Pendente" para confirmar vaga.\n⏰ Pagamento (avulso) até às 18h do dia anterior (quem não pagar é retirado e dá vaga ao suplente).`
      );
    } else {
      setIsOpenPeladaModal(false);
      alert(`✅ Data e horário da pelada atualizados para ${formattedDateBr} às ${cleanTime}!`);
    }
  };

  // Salvar Nova Pelada (com nova data + liberação da lista) ou Apenas Atualizar Data/Horário
  const handleConfirmSavePelada = async () => {
    if (!isCurrentUserAdmin) return;
    if (!nextPeladaForm.date) {
      alert("Por favor, selecione a data da pelada!");
      return;
    }

    const cleanLocation = nextPeladaForm.location.trim() || 'Granja Cantinho do Céu';
    const cleanTime = nextPeladaForm.time || '20:00';
    const cleanDate = nextPeladaForm.date;
    const matchYear = Number(cleanDate.split('-')[0]);

    // Proteção automática de virada de temporada:
    // Se estiver abrindo nova lista de um ano posterior (ex: 2027 enquanto ativa é 2026),
    // exige o arquivamento oficial da temporada anterior antes de liberar a lista.
    if (peladaModalMode === 'new_list' && Number.isInteger(matchYear) && matchYear > activeSeason) {
      setIsOpenPeladaModal(false);
      setPendingSeasonRollover({
        date: cleanDate,
        time: cleanTime,
        location: cleanLocation,
        targetYear: matchYear
      });
      return;
    }

    setIsReleasingList(true);
    try {
      await executeSavePelada(cleanDate, cleanTime, cleanLocation, peladaModalMode, undefined, false);
    } catch (e) {
      console.error(e);
      alert("Erro ao salvar a data da pelada.");
    } finally {
      setIsReleasingList(false);
    }
  };

  // Cadastrar Atleta Manualmente
  const handleCreateManualPlayer = async () => {
    if (!newPlayerData.name.trim()) return alert("Digite o nome do atleta!");
    setIsCreating(true);
    try {
      const isMensal = newPlayerData.playerType === 'mensalista';
      const curMonth = getCurrentMonthKey();
      await addDoc(collection(db, "players"), {
        ...newPlayerData,
        goals: Number(newPlayerData.goals) || 0,
        assists: 0,
        role: 'player',
        photoUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(newPlayerData.name)}&background=003a75&color=fff&size=256`,
        createdAt: new Date().toISOString(),
        confirmedAt: newPlayerData.status === 'presente' ? new Date().toISOString() : null,
        monthlyPaid: isMensal ? true : false,
        monthlyPaidMonth: isMensal ? curMonth : null
      });
      setIsAddingManual(false);
      setNewPlayerData({ name: '', position: 'Atacante', playerType: 'avulso', status: 'presente', goals: 0 });
      alert("Atleta cadastrado com sucesso!");
    } catch (e) {
      alert("Erro ao cadastrar atleta.");
    } finally {
      setIsCreating(false);
    }
  };

  useEffect(() => {
    const unsubReminders = onSnapshot(doc(db, "settings", "reminders"), (snap) => {
      if (snap.exists()) {
        setLastAutoEveSentAt(snap.data()?.lastAutoEveSentAt || null);
      }
    }, () => {});
    return () => unsubReminders();
  }, []);

  const pendingPlayersList = players.filter(p => p.status === 'pendente');
  const eveInfo = checkMatchEveInfo(match);

  const handleSendReminderToPending = async () => {
    if (!isCurrentUserAdmin || isSendingPendingPush) return;
    if (pendingPlayersList.length === 0) {
      alert("Todos os atletas já responderam à convocação (nenhum pendente no momento)!");
      return;
    }

    setIsSendingPendingPush(true);
    try {
      await sendPendingAthletesReminder(match, user?.uid, eveInfo.isEve);
      await setDoc(doc(db, "settings", "reminders"), {
        lastManualReminderAt: new Date().toISOString(),
        pendingCountAtSend: pendingPlayersList.length
      }, { merge: true }).catch(() => {});
      alert(`🔔 Lembrete Push enviado com sucesso para os ${pendingPlayersList.length} atleta(s) com status PENDENTE!`);
    } catch {
      alert("Erro ao enviar lembrete push.");
    } finally {
      setIsSendingPendingPush(false);
    }
  };

  const notificationStatus = getNotificationStatus();

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto pb-6 gap-4 animate-fade-in">
      {/* BANNER DE INSTALAÇÃO DO APP (EXIBIDO APENAS SE NÃO ESTIVER INSTALADO DE FORMA CORRETA) */}
      <PWAInstallButton variant="banner" />

      {/* BANNER FESTIVO DO TEMA NATALINO */}
      {isChristmasThemeActive && (
        <div className="w-full rounded-2xl bg-gradient-to-r from-[#881337] via-[#14532d] to-[#0f172a] border border-amber-400/40 p-3 sm:p-4 text-white shadow-md flex items-center justify-between gap-3 relative overflow-hidden animate-fade-in">
          <div className="absolute top-0 right-0 -mr-6 -mt-6 w-28 h-28 bg-amber-400/20 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute bottom-0 left-10 w-24 h-24 bg-emerald-500/15 rounded-full blur-xl pointer-events-none" />

          <div className="flex items-center gap-3 min-w-0 z-10">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 via-rose-500 to-emerald-600 p-[2px] shadow-md shrink-0 relative">
              <SantaHat size="md" />
              <div className="w-full h-full bg-white rounded-[10px] p-1 flex items-center justify-center overflow-hidden">
                <img
                  src={MAIN_LOGO_URL}
                  alt="O&A"
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-xs">
                  🎄 Clima de Fim de Ano
                </span>
                <span className="text-[11px] font-bold text-emerald-300">Boas Festas!</span>
              </div>
              <p className="text-xs text-white/95 font-semibold mt-0.5 truncate">
                Ousadia &amp; Alegria F.C. • Temporada Festiva de Dezembro
              </p>
            </div>
          </div>

          {isCurrentUserAdmin && (
            <button
              type="button"
              onClick={() => onPageChange(Page.Profile)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/25 shrink-0 z-10 active:scale-95 transition-all cursor-pointer flex items-center gap-1.5"
              title="Acessar configurações do tema natalino"
            >
              <span>⚙️</span>
              <span className="hidden sm:inline">Configurar Tema</span>
            </button>
          )}
        </div>
      )}

      {/* BANNER DE LEMBRETE DE VÉSPERA PARA ATLETAS COM STATUS PENDENTE */}
      {!isConfirmed && !isRefused && (
        <div className={`w-full rounded-2xl p-3.5 sm:p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          eveInfo.isEve
            ? 'bg-primary-container/[0.06] border-primary-container/35'
            : 'bg-amber-50/75 border-amber-300/60'
        }`}>
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              eveInfo.isEve ? 'bg-primary-container text-white' : 'bg-amber-500 text-white'
            }`}>
              <span className="material-symbols-outlined text-[21px]">notifications_active</span>
            </div>
            <div className="min-w-0">
              <p className={`text-[11px] font-bold uppercase tracking-wider tabular-nums ${
                eveInfo.isEve ? 'text-primary-container' : 'text-amber-800'
              }`}>
                {eveInfo.isEve ? 'Véspera da Pelada' : 'Presença Pendente'} · Prazo: 18h da véspera
              </p>
              <h3 className="font-headline-sm text-sm font-bold text-navy-deep mt-0.5 leading-snug">
                {eveInfo.isEve
                  ? `Amanhã tem pelada (${eveInfo.matchTime}) e sua presença ainda está pendente.`
                  : 'Você ainda não confirmou sua presença para a próxima pelada.'}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {notificationStatus === 'default' && (
              <button
                type="button"
                onClick={() => requestNotificationPermission(user?.uid, currentPlayer?.id)}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-white hover:bg-surface-container-low text-navy-deep border border-navy-deep/15 font-label-md text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all"
                title="Ativar lembretes push no celular"
              >
                <span className="material-symbols-outlined text-[17px] text-navy-deep">notifications</span>
                <span>Ativar</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => updatePresence('presente')}
              disabled={isUpdating}
              className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl bg-primary-container hover:bg-[#c80510] text-white font-headline-sm text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <span className="material-symbols-outlined text-[17px]">check_circle</span>
              <span>Confirmar Agora</span>
            </button>
          </div>
        </div>
      )}

      {/* CARD PRINCIPAL DA PELADA & CONFIRMAÇÃO DE PRESENÇA (ÂNCORA VISUAL DA TELA INICIAL) */}
      <section className="relative w-full rounded-2xl bg-white overflow-hidden border border-navy-deep/12 shadow-[0_8px_28px_rgba(0,58,117,0.06)]">
        {/* Campinho 3D com cabeçalho e rodapé integrados */}
        <div className="w-full bg-navy-deep">
          <div className="px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-2 border-b border-white/10">
            <div className="flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-white/90 text-[17px] shrink-0">stadium</span>
              <span className="font-headline-sm text-xs sm:text-sm font-bold text-white tracking-wide uppercase truncate">
                Convocação Oficial
              </span>
            </div>
            <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
              {isCurrentUserAdmin && (
                <span className="text-[11px] font-semibold text-white/85">
                  Avulso: <strong className="text-white">R$ {prices.avulso}</strong>
                </span>
              )}
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/90 bg-white/12 border border-white/15 px-2 py-0.5 rounded-md">
                7×7
              </span>
            </div>
          </div>

          <div className="relative w-full aspect-[16/9] sm:aspect-[2/1] max-h-[300px] bg-emerald-950 overflow-hidden">
            {match?.fieldImageUrl ? (
              <img
                src={match.fieldImageUrl}
                alt="Campo de Futebol"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <LiveMiniPitch />
            )}
          </div>

          <div className="px-3.5 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-white border-t border-white/10">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="material-symbols-outlined text-amber-300 text-[18px] shrink-0">location_on</span>
                <h2 className="font-headline-sm text-base sm:text-lg font-bold tracking-wide truncate">
                  {displayLocation}
                </h2>
              </div>
              <div className="flex items-center gap-2.5 pl-6 flex-wrap mt-0.5">
                <p className="text-xs text-white/85 font-medium tabular-nums">
                  {match?.date ? new Date(match.date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' }) : 'Sábado'}
                </p>
                {isCurrentUserAdmin && (
                  <button
                    type="button"
                    onClick={handleOpenEditPeladaDate}
                    className="inline-flex items-center gap-1 min-h-[28px] px-2.5 py-0.5 rounded-lg bg-white/12 hover:bg-white/22 text-white border border-white/20 text-[11px] font-semibold active:scale-95 transition-all"
                    title="Alterar a data ou horário desta pelada"
                  >
                    <span className="material-symbols-outlined text-[13px]">edit_calendar</span>
                    <span>Alterar Data</span>
                  </button>
                )}
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 bg-white/12 border border-white/15 px-3 py-1.5 rounded-lg text-xs font-bold self-start sm:self-auto shrink-0 tabular-nums">
              <span className="material-symbols-outlined text-amber-300 text-[16px]">schedule</span>
              <span>Início: {match?.time || '20:00'}</span>
            </div>
          </div>
        </div>

        {/* Corpo do card: RSVP + Situação Pix */}
        <div className="p-3.5 sm:p-5 flex flex-col gap-3">
          {/* ÁREA DE CONFIRMAÇÃO DE PRESENÇA (RSVP) */}
          <div>
            {isConfirmed ? (
              <div className="p-3.5 sm:p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex flex-col gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">check_circle</span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-headline-sm text-sm sm:text-base font-bold text-navy-deep leading-tight">
                      Presença Confirmada
                    </h3>
                    <p className="font-body-sm text-xs text-on-surface-variant leading-snug mt-0.5 tabular-nums">
                      Prazo limite para retirada e pagamento (avulso): até 18h da véspera ({checkLateRemovalDeadline(match).formattedDeadline}).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => updatePresence('ausente')}
                  disabled={isUpdating}
                  className="w-full min-h-[44px] py-2.5 px-3 rounded-xl font-label-md text-xs font-semibold text-on-surface-variant hover:text-primary-container hover:bg-primary-container/[0.06] bg-white border border-navy-deep/12 active:scale-[0.98] transition-all touch-manipulation flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[18px]">event_busy</span>
                  <span>Não poderei comparecer (Desmarcar)</span>
                </button>
              </div>
            ) : isRefused ? (
              <div className="p-3.5 sm:p-4 rounded-xl bg-surface-container-low border border-navy-deep/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-primary-container/10 text-primary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">cancel</span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-headline-sm text-sm font-bold text-navy-deep leading-tight">
                      {currentPlayer?.removedForUnpaidMatchDate && currentPlayer.removedForUnpaidMatchDate === match?.date
                        ? 'Retirado por falta de pagamento (18h)'
                        : 'Você marcou ausência'}
                    </h3>
                    <p className="font-body-sm text-xs text-on-surface-variant mt-0.5 leading-snug">
                      {currentPlayer?.removedForUnpaidMatchDate && currentPlayer.removedForUnpaidMatchDate === match?.date
                        ? 'O pagamento não foi identificado até às 18h da véspera e sua vaga foi liberada ao suplente. Se houver vaga aberta, você pode confirmar e pagar via Pix.'
                        : 'Mudou de ideia? Confirme abaixo para entrar na lista.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => updatePresence('presente')}
                  disabled={isUpdating}
                  className="min-h-[44px] py-2.5 px-4 rounded-xl font-headline-sm text-xs font-bold bg-primary-container hover:bg-[#c80510] text-white active:scale-[0.98] transition-all touch-manipulation flex items-center justify-center gap-2 shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]">sports_soccer</span>
                  <span>Confirmar Presença</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => updatePresence('presente')}
                  disabled={isUpdating}
                  className="sm:col-span-2 min-h-[48px] py-3 px-4 rounded-xl font-headline-sm text-sm font-bold tracking-wide bg-primary-container hover:bg-[#c80510] text-white active:scale-[0.98] transition-all touch-manipulation flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[20px]">sports_soccer</span>
                  <span>Confirmar Presença</span>
                </button>

                <button
                  type="button"
                  onClick={() => updatePresence('ausente')}
                  disabled={isUpdating}
                  className="min-h-[48px] py-2.5 px-3 rounded-xl font-label-md text-xs font-semibold text-navy-deep hover:bg-surface-container-low bg-white transition-all active:scale-[0.98] touch-manipulation flex items-center justify-center gap-1.5 border border-navy-deep/15"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                  <span>Não vou ir</span>
                </button>
              </div>
            )}
          </div>

          {/* COBRANÇA PIX DIRETO NO APP & ENVIO AUTOMÁTICO DE COMPROVANTE */}
          {currentPlayer && (
            (() => {
              const isGoleiroExempt = currentPlayer.position === 'Goleiro';
              const isMensal = currentPlayer.playerType === 'mensalista';
              const mensalistaInfo = isMensal ? getMensalistaPaymentInfo(currentPlayer) : null;
              const paymentDeadline = !isMensal ? checkPaymentDeadline(match) : null;

              const hasValidRecentReceipt = Boolean(
                currentAthleteReceipt &&
                (currentAthleteReceipt.matchDate === match?.date ||
                 currentAthleteReceipt.matchId === match?.id ||
                 (currentAthleteReceipt.createdAt && (Date.now() - new Date(currentAthleteReceipt.createdAt).getTime() < 48 * 60 * 60 * 1000)))
              );

              const isPaidNow = isGoleiroExempt || (
                isMensal
                  ? Boolean(mensalistaInfo?.isPaid || currentPlayer.monthlyPaid || currentPlayer.paymentStatus === 'pago' || hasValidRecentReceipt)
                  : Boolean(currentPlayer.paymentStatus === 'pago' || hasValidRecentReceipt || (match?.date && currentPlayer.paidMatchDate === match.date) || (match?.id && currentPlayer.paidMatchId === match.id))
              );
              const isAvulsoOverdue = Boolean(!isMensal && !isGoleiroExempt && !isPaidNow && paymentDeadline?.isPastDeadline);
              const hasFineNow = Boolean(currentPlayer.hasNoShowFine || currentPlayer.hasLateRemovalFine);
              const fineValNow = hasFineNow ? (currentPlayer.fineAmount || prices.multa || 20) : 0;
              const baseValNow = isGoleiroExempt ? 0 : (isMensal ? prices.mensalista : prices.avulso);
              const totalDueNow = (isPaidNow ? 0 : baseValNow) + fineValNow;
              const isExplicitlyAbsent = currentPlayer.status === 'ausente';
              const isUrgent = hasFineNow || (isMensal && mensalistaInfo?.isOverdue) || isAvulsoOverdue;

              return (
                <div
                  className={`p-3.5 sm:p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isPaidNow && !hasFineNow
                      ? 'bg-emerald-50/55 border-emerald-200/80'
                      : isUrgent
                        ? 'bg-primary-container/[0.05] border-primary-container/30'
                        : 'bg-surface-container-low/70 border-navy-deep/10'
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isPaidNow && !hasFineNow
                          ? 'bg-emerald-600 text-white'
                          : isUrgent
                            ? 'bg-primary-container text-white'
                            : 'bg-navy-deep/8 text-navy-deep border border-navy-deep/12'
                      }`}
                    >
                      {isPaidNow && !hasFineNow ? (
                        <span className="material-symbols-outlined text-[21px]">verified</span>
                      ) : hasFineNow ? (
                        <span className="material-symbols-outlined text-[21px] text-white">gavel</span>
                      ) : (
                        <PixIcon className="w-5 h-5" color={isUrgent ? '#ffffff' : '#003a75'} />
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 flex-wrap tabular-nums">
                        <span className="text-on-surface-variant">
                          {isExplicitlyAbsent && hasFineNow
                            ? 'Pendência de Multa'
                            : isMensal
                              ? `Mensalidade · Dia ${MENSALISTA_DUE_DAY}`
                              : 'Taxa · Até 18h da Véspera'}
                        </span>
                        <span className="text-outline">·</span>
                        {hasFineNow ? (
                          <span className="text-primary-container">Multa pendente (R$ {fineValNow},00)</span>
                        ) : isGoleiroExempt ? (
                          <span className="text-emerald-700">Goleiro isento</span>
                        ) : isPaidNow ? (
                          <span className="text-emerald-700">
                            {isMensal ? 'Mensalidade paga' : 'Pagamento confirmado'}
                          </span>
                        ) : isMensal && mensalistaInfo?.isOverdue ? (
                          <span className="text-primary-container">Mensalidade vencida</span>
                        ) : isAvulsoOverdue ? (
                          <span className="text-primary-container">Prazo encerrado (18h)</span>
                        ) : (
                          <span className="text-navy-deep">Aguardando pagamento</span>
                        )}
                      </p>

                      <h4 className="font-headline-sm text-xs sm:text-sm font-bold text-navy-deep mt-0.5 leading-snug tabular-nums">
                        {isExplicitlyAbsent && hasFineNow ? (
                          `Você não vai para esta pelada, mas possui multa de R$ ${fineValNow},00.`
                        ) : isPaidNow && hasFineNow ? (
                          `Pelada confirmada! Falta quitar a multa pendente de R$ ${fineValNow},00.`
                        ) : isPaidNow ? (
                          isGoleiroExempt ? (
                            'Goleiros titulares possuem isenção na pelada.'
                          ) : isMensal ? (
                            `Mensalidade de ${getMonthName()} (R$ ${prices.mensalista},00) confirmada.`
                          ) : (
                            `Pagamento (R$ ${prices.avulso},00) confirmado para esta rodada.`
                          )
                        ) : hasFineNow ? (
                          `Total: R$ ${totalDueNow},00 (${isMensal ? 'Mensal' : 'Pelada'} R$ ${baseValNow} + Multa R$ ${fineValNow}).`
                        ) : isMensal ? (
                          mensalistaInfo?.isOverdue
                            ? `Vencida em ${mensalistaInfo.deadlineDateFormatted}. Pague R$ ${baseValNow},00 via Pix.`
                            : `R$ ${baseValNow},00 · Vencimento ${mensalistaInfo?.deadlineDateFormatted} (${mensalistaInfo?.daysRemaining} dias restantes).`
                        ) : isAvulsoOverdue ? (
                          `Prazo encerrou em ${paymentDeadline?.formattedDeadline} (sujeito à retirada da lista). Regularize R$ ${baseValNow},00.`
                        ) : (
                          `R$ ${baseValNow},00 · Até ${paymentDeadline?.formattedDeadline}. Sem pagamento, a vaga vai ao suplente.`
                        )}
                      </h4>

                      {hasFineNow && currentPlayer.fineReason && (
                        <p className="text-[11px] text-primary-container font-medium mt-0.5">
                          Motivo: {currentPlayer.fineReason}
                        </p>
                      )}

                      {isMensal && isPaidNow && !hasFineNow && (
                        <p className="text-[11px] text-emerald-800 font-medium mt-0.5 tabular-nums">
                          Próximo vencimento: {mensalistaInfo?.nextDueDateFormatted} (dia {MENSALISTA_DUE_DAY})
                        </p>
                      )}

                      {currentPlayer.lastReceiptSummary && isPaidNow && (
                        <p className="text-[11px] text-emerald-800 font-medium mt-0.5 truncate">
                          Comprovante validado: {currentPlayer.lastReceiptSummary}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* AÇÕES DE PAGAMENTO */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                    {isExplicitlyAbsent && hasFineNow && (
                      <button
                        type="button"
                        onClick={() => {
                          setPixPaymentMode('multa_only');
                          setIsPixModalOpen(true);
                        }}
                        className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl font-headline-sm text-xs font-bold flex items-center justify-center gap-2 active:scale-95 transition-all bg-primary-container hover:bg-[#c80510] text-white tabular-nums"
                      >
                        <span className="material-symbols-outlined text-[18px]">gavel</span>
                        <span>Pagar Multa (R$ {fineValNow},00)</span>
                      </button>
                    )}

                    {!isExplicitlyAbsent && isPaidNow && hasFineNow && (
                      <button
                        type="button"
                        onClick={() => {
                          setPixPaymentMode('multa_only');
                          setIsPixModalOpen(true);
                        }}
                        className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl font-headline-sm text-xs font-bold flex items-center justify-center gap-2 active:scale-95 transition-all bg-primary-container hover:bg-[#c80510] text-white tabular-nums"
                      >
                        <span className="material-symbols-outlined text-[18px]">gavel</span>
                        <span>Pagar Multa (R$ {fineValNow},00)</span>
                      </button>
                    )}

                    {!isExplicitlyAbsent && isMensal && !isPaidNow && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setPixPaymentMode(hasFineNow ? 'all' : 'pelada_only');
                            setIsPixModalOpen(true);
                          }}
                          className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl font-headline-sm text-xs font-bold flex items-center justify-center gap-2 active:scale-95 transition-all bg-navy-deep hover:bg-[#002e5e] text-white tabular-nums"
                        >
                          <PixIcon className="w-4 h-4" color="#ffffff" />
                          <span>{hasFineNow ? `Pagar Tudo (R$ ${totalDueNow})` : 'Pagar Mensalidade'}</span>
                        </button>

                        {hasFineNow && (
                          <button
                            type="button"
                            onClick={() => {
                              setPixPaymentMode('multa_only');
                              setIsPixModalOpen(true);
                            }}
                            className="w-full sm:w-auto min-h-[44px] px-3.5 py-2.5 rounded-xl font-headline-sm text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all bg-white hover:bg-primary-container/[0.06] text-primary-container border border-primary-container/30 tabular-nums"
                            title="Pagar apenas o valor da multa se não for jogar agora"
                          >
                            <span className="material-symbols-outlined text-[17px]">gavel</span>
                            <span>Só Multa (R$ {fineValNow},00)</span>
                          </button>
                        )}
                      </>
                    )}

                    {!isExplicitlyAbsent && !isMensal && (!isGoleiroExempt || hasFineNow) && !isPaidNow && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setPixPaymentMode(hasFineNow ? 'all' : 'pelada_only');
                            setIsPixModalOpen(true);
                          }}
                          className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl font-headline-sm text-xs font-bold flex items-center justify-center gap-2 active:scale-95 transition-all bg-navy-deep hover:bg-[#002e5e] text-white tabular-nums"
                        >
                          <PixIcon className="w-4 h-4" color="#ffffff" />
                          <span>
                            {hasFineNow
                              ? `Pagar Tudo (R$ ${totalDueNow})`
                              : 'Pagar com Pix'}
                          </span>
                        </button>

                        {hasFineNow && (
                          <button
                            type="button"
                            onClick={() => {
                              setPixPaymentMode('multa_only');
                              setIsPixModalOpen(true);
                            }}
                            className="w-full sm:w-auto min-h-[44px] px-3.5 py-2.5 rounded-xl font-headline-sm text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all bg-white hover:bg-primary-container/[0.06] text-primary-container border border-primary-container/30 tabular-nums"
                            title="Pagar apenas a multa separadamente se não for comparecer na pelada"
                          >
                            <span className="material-symbols-outlined text-[17px]">gavel</span>
                            <span>Só Multa (R$ {fineValNow},00)</span>
                          </button>
                        )}
                      </>
                    )}

                    {!isExplicitlyAbsent && !isMensal && isPaidNow && !hasFineNow && (
                      <button
                        type="button"
                        onClick={() => {
                          setPixPaymentMode('pelada_only');
                          setIsPixModalOpen(true);
                        }}
                        className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        title="Visualizar ou reenviar comprovante"
                      >
                        <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                        <span>Ver Comprovante</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()
          )}
        </div>
      </section>

      {/* PAINEL DA DIRETORIA (EXCLUSIVO PARA ADMINISTRADORES — PALETA OFICIAL UNIFICADA) */}
      {isCurrentUserAdmin && (
        <section className="w-full rounded-2xl bg-white overflow-hidden border border-navy-deep/12 shadow-[0_2px_14px_rgba(0,58,117,0.04)]">
          {/* Filete superior discreto na paleta do clube */}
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

          <div className="p-3.5 sm:p-5 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-navy-deep/8 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-primary-container text-[20px] shrink-0">admin_panel_settings</span>
                <h3 className="font-headline-sm text-sm sm:text-base font-bold text-navy-deep tracking-wide truncate">
                  Painel da Diretoria
                </h3>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-variant tabular-nums">
                <span>Mensal <strong className="text-navy-deep">R$ {prices.mensalista}</strong></span>
                <span className="text-outline">·</span>
                <span>Avulso <strong className="text-navy-deep">R$ {prices.avulso}</strong></span>
                <span className="text-outline">·</span>
                <span>Multa <strong className="text-primary-container">R$ {prices.multa}</strong></span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {/* Ação principal: Abrir Lista */}
              <button
                type="button"
                onClick={handleReleaseNextPelada}
                disabled={isReleasingList}
                className="min-h-[44px] py-2.5 px-3 bg-primary-container hover:bg-[#c80510] text-white rounded-xl font-headline-sm text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all disabled:opacity-50"
                title="Liberar lista da próxima pelada: confirma todos os mensalistas automaticamente com presença garantida"
              >
                <span className="material-symbols-outlined text-[18px] shrink-0">rule_folder</span>
                <span className="truncate">{isReleasingList ? 'LIBERANDO...' : 'ABRIR LISTA'}</span>
              </button>

              {/* Time da Semana */}
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('oa_open_cover_modal'));
                }}
                className="min-h-[44px] py-2.5 px-3 bg-surface-container-low/80 hover:bg-surface-container text-navy-deep border border-navy-deep/12 rounded-xl font-headline-sm text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
                title="Publicar ou editar a foto do Time da Semana da rodada anterior"
              >
                <span className="material-symbols-outlined text-[18px] text-navy-deep shrink-0">photo_library</span>
                <span className="truncate">TIME DA SEMANA</span>
              </button>

              {/* Histórico */}
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem('oa_open_history_tab', 'true');
                  onPageChange(Page.TeamBalancing);
                }}
                className="min-h-[44px] py-2.5 px-3 bg-surface-container-low/80 hover:bg-surface-container text-navy-deep border border-navy-deep/12 rounded-xl font-headline-sm text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
                title="Procurar peladas encerradas no histórico e fazer alterações de presença ou multas"
              >
                <span className="material-symbols-outlined text-[18px] text-navy-deep shrink-0">history</span>
                <span className="truncate">HISTÓRICO</span>
              </button>

              {/* Novo Atleta */}
              <button
                type="button"
                onClick={() => setIsAddingManual(true)}
                className="min-h-[44px] py-2.5 px-3 bg-surface-container-low/80 hover:bg-surface-container text-navy-deep border border-navy-deep/12 rounded-xl font-headline-sm text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
                title="Cadastrar novo atleta manualmente no sistema"
              >
                <span className="material-symbols-outlined text-[18px] text-navy-deep shrink-0">person_add</span>
                <span className="truncate">NOVO ATLETA</span>
              </button>

              {/* Valores & Pix */}
              <button
                type="button"
                onClick={() => {
                  setPriceForm(prices);
                  setPixForm(pixConfig);
                  setIsEditingPrices(true);
                }}
                className="col-span-2 sm:col-span-1 min-h-[44px] py-2.5 px-3 bg-navy-deep hover:bg-[#002e5e] text-white rounded-xl font-headline-sm text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
                title="Definir valores de Avulsos, Mensalistas, Multas e Chave Pix"
              >
                <PixIcon className="w-4 h-4" color="#ffffff" />
                <span className="truncate">VALORES &amp; PIX</span>
              </button>
            </div>

            {/* Sub-controles operacionais da Diretoria */}
            <div className="flex flex-col divide-y divide-navy-deep/8 border-t border-navy-deep/8 pt-1">
              {/* Lembrete Push de Véspera */}
              <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-navy-deep/8 text-navy-deep flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[18px]">schedule_send</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-navy-deep leading-tight">
                      Lembrete Push de Véspera
                      <span className="font-medium text-emerald-700 ml-1.5">· Ativo</span>
                    </p>
                    <p className="text-[11px] text-on-surface-variant truncate tabular-nums">
                      {pendingPlayersList.length} atleta(s) pendente(s) · Envio automático na véspera
                      {lastAutoEveSentAt ? ` (último: ${new Date(lastAutoEveSentAt).toLocaleDateString('pt-BR')})` : ''}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSendReminderToPending}
                  disabled={isSendingPendingPush || pendingPlayersList.length === 0}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-surface-container-low text-navy-deep border border-navy-deep/20 font-headline-sm text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all shrink-0 disabled:opacity-50 tabular-nums"
                  title="Disparar notificação push agora exclusivamente para os atletas com status Pendente"
                >
                  <span className="material-symbols-outlined text-[16px]">notifications_active</span>
                  <span>
                    {isSendingPendingPush
                      ? 'Enviando...'
                      : `Lembrar Pendentes (${pendingPlayersList.length})`}
                  </span>
                </button>
              </div>

              {/* Regra de Pagamento 18h (Retirada e Vaga ao Suplente) */}
              {(() => {
                const unpaidPlan = getUnpaidOverduePlan(players, match);
                if (unpaidPlan.unpaidConfirmedAll.length === 0) return null;
                const showAction = unpaidPlan.isPastDeadline && unpaidPlan.isInEnforcementWindow && unpaidPlan.overdueToRemove.length > 0;
                const handleEnforceUnpaid = async () => {
                  if (isRemovingUnpaid) return;
                  const removedList = unpaidPlan.overdueToRemove.map(p => `• ${p.name}`).join('\n');
                  const promotedList = unpaidPlan.promotedPreview.length > 0
                    ? `\n\nSuplente(s) que assumirão a vaga:\n${unpaidPlan.promotedPreview.map(p => `• ${p.name}`).join('\n')}`
                    : '\n\nNão há suplentes elegíveis na fila no momento; as vagas ficarão abertas.';
                  const protectedNote = unpaidPlan.inReviewProtected.length > 0
                    ? `\n\n(${unpaidPlan.inReviewProtected.length} atleta(s) com comprovante em conferência serão mantidos.)`
                    : '';

                  if (!confirm(
                    `Retirar ${unpaidPlan.overdueToRemove.length} atleta(s) avulso(s) sem pagamento até às 18h da véspera?\n\n${removedList}${promotedList}${protectedNote}`
                  )) return;

                  setIsRemovingUnpaid(true);
                  try {
                    const res = await removeUnpaidAndPromoteSuplentes(players, match, user?.uid);
                    alert(
                      `✅ ${res.removedNames.length} atleta(s) retirado(s) da lista!` +
                      (res.promotedNames.length > 0 ? `\n\n⬆️ Suplente(s) promovido(s): ${res.promotedNames.join(', ')}` : '') +
                      (res.protectedCount > 0 ? `\n\n🛡️ ${res.protectedCount} com comprovante em conferência mantido(s).` : '')
                    );
                  } catch {
                    alert('Erro ao retirar atletas não pagos. Tente novamente.');
                  } finally {
                    setIsRemovingUnpaid(false);
                  }
                };

                return (
                  <div className={`pt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    showAction ? 'bg-primary-container/[0.04] -mx-3.5 sm:-mx-5 -mb-3.5 sm:-mb-5 mt-1 px-3.5 sm:px-5 py-3 border-t border-primary-container/20' : ''
                  }`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        showAction ? 'bg-primary-container text-white' : 'bg-navy-deep/8 text-navy-deep'
                      }`}>
                        <span className="material-symbols-outlined text-[18px]">
                          {showAction ? 'person_remove' : 'payments'}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-navy-deep leading-tight">
                          {showAction ? 'Prazo 18h Vencido · Avulsos Sem Pagamento' : 'Controle de Pagamento (Prazo 18h)'}
                        </p>
                        <p className="text-[11px] text-on-surface-variant tabular-nums">
                          {showAction
                            ? `${unpaidPlan.overdueToRemove.length} pronto(s) para retirada` +
                              (unpaidPlan.promotedPreview.length > 0 ? ` · ${unpaidPlan.promotedPreview.length} suplente(s) assumirão` : ' · vagas ficarão abertas') +
                              (unpaidPlan.inReviewProtected.length > 0 ? ` · ${unpaidPlan.inReviewProtected.length} em conferência protegido(s)` : '')
                            : `${unpaidPlan.unpaidConfirmedAll.length} avulso(s) aguardando pagamento até ${unpaidPlan.deadlineInfo.formattedDeadline}` +
                              (unpaidPlan.inReviewProtected.length > 0 ? ` (${unpaidPlan.inReviewProtected.length} em conferência)` : '')}
                        </p>
                      </div>
                    </div>

                    {showAction && (
                      <button
                        type="button"
                        onClick={handleEnforceUnpaid}
                        disabled={isRemovingUnpaid}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-primary-container hover:bg-[#c80510] text-white font-headline-sm text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all shrink-0 disabled:opacity-50 tabular-nums"
                      >
                        <span className="material-symbols-outlined text-[16px]">swap_horiz</span>
                        <span>
                          {isRemovingUnpaid
                            ? 'Atualizando...'
                            : `Retirar e Dar Vaga (${unpaidPlan.overdueToRemove.length})`}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </section>
      )}

      {/* BARRA DISCRETA DE NOTIFICAÇÕES & APITO DO JUIZ */}
      {notificationStatus === 'granted' ? (
        <div className="w-full rounded-2xl bg-white border border-navy-deep/10 px-3.5 sm:px-4 py-2.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-navy-deep/6 text-navy-deep flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[19px]">sports</span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-navy-deep leading-tight truncate">
                  Notificações &amp; Apito ativos
                </p>
                <p className="text-[11px] text-on-surface-variant truncate">
                  Alertas de lista, sorteio e início da pelada habilitados.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowNotifTools(prev => !prev)}
              className="min-h-[38px] px-3 rounded-lg text-xs font-bold text-navy-deep hover:bg-surface-container-low border border-navy-deep/12 flex items-center gap-1 shrink-0 transition-colors"
              aria-expanded={showNotifTools}
            >
              <span>Testar</span>
              <span className="material-symbols-outlined text-[17px]">
                {showNotifTools ? 'expand_less' : 'expand_more'}
              </span>
            </button>
          </div>

          {showNotifTools && (
            <div className="pt-2.5 border-t border-navy-deep/8 flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => playWhistleSound('double')}
                className="flex-1 sm:flex-initial min-h-[40px] px-3.5 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-navy-deep border border-navy-deep/12 font-label-md text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                title="Tocar som oficial do apito de arbitragem via Web Audio"
              >
                <span className="material-symbols-outlined text-[16px]">volume_up</span>
                <span>Testar Apito</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const res = await testBackgroundPush(user?.uid, currentPlayer?.id, 5);
                  if (!res.ok) {
                    alert(res.error || 'Não foi possível agendar o push em segundo plano.');
                  }
                }}
                className="flex-1 sm:flex-initial min-h-[40px] px-3.5 py-2 rounded-xl bg-navy-deep hover:bg-[#002e5e] text-white font-label-md text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                title="Agenda um push real em 5 segundos para testar com o app minimizado ou fechado"
              >
                <span className="material-symbols-outlined text-[16px]">notifications_paused</span>
                <span>Testar 2º Plano (5s)</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="w-full rounded-2xl bg-navy-deep text-white p-3.5 sm:p-4 border border-navy-deep flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/12 border border-white/15 text-amber-300 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]">sports</span>
            </div>
            <div className="min-w-0">
              <h4 className="font-headline-sm text-sm font-bold text-white leading-tight">
                Ative o Apito e as Notificações
              </h4>
              <p className="text-[11px] text-white/80 leading-snug mt-0.5">
                Receba alertas ao abrir a lista, sortear equipes, iniciar e encerrar a pelada.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => playWhistleSound('double')}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-label-md text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all"
              title="Tocar som oficial do apito de arbitragem via Web Audio"
            >
              <span className="material-symbols-outlined text-[16px]">volume_up</span>
              <span>Ouvir Apito</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                const ok = await requestNotificationPermission(user?.uid, currentPlayer?.id);
                if (ok) {
                  playWhistleSound('double');
                  alert("🔔 Notificações ativadas! O apito do juiz tocará no seu celular e no PC.");
                }
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-primary-container hover:bg-[#c80510] text-white font-label-md text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-all"
            >
              <span className="material-symbols-outlined text-[16px]">notifications_active</span>
              <span>Ativar no Celular</span>
            </button>
          </div>
        </div>
      )}

      {/* TIME CAPA DA SEMANA (FOTO OFICIAL PÓS-PELADA & DESTAQUE NO INSTAGRAM) */}
      <CoverTeamSection
        players={players}
        user={user}
        currentUserRole={currentUserRole}
        isChristmasThemeActive={isChristmasThemeActive}
      />

      {/* MODAL DE PAGAMENTO PIX & VERIFICAÇÃO AUTOMÁTICA DE COMPROVANTE */}
      {currentPlayer && (
        <PixPaymentModal
          isOpen={isPixModalOpen}
          onClose={() => setIsPixModalOpen(false)}
          player={currentPlayer}
          match={match}
          prices={prices}
          pixConfig={pixConfig}
          initialSharedFile={sharedReceiptFile}
          onClearSharedFile={() => setSharedReceiptFile(null)}
          initialPaymentMode={pixPaymentMode}
        />
      )}

      {/* MODAL: ABRIR NOVA PELADA / DEFINIR DATA E HORÁRIO (DIRETORIA) */}
      {isOpenPeladaModal && isCurrentUserAdmin && typeof document !== 'undefined' && createPortal(
        <div
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100vw', height: '100dvh', zIndex: 99999 }}
          className="bg-navy-deep/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpenPeladaModal(false);
          }}
        >
          <div
            className="bg-white text-navy-deep max-w-md w-full max-h-[90dvh] rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-surface-container-high/60 shadow-2xl flex flex-col gap-3.5 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-surface-container-high/50 pb-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">calendar_month</span>
                </div>
                <div className="min-w-0">
                  <h3 className="font-headline-sm text-sm sm:text-base text-navy-deep font-bold truncate">
                    {peladaModalMode === 'new_list' ? 'Abrir Nova Pelada & Definir Data' : 'Alterar Data e Horário da Pelada'}
                  </h3>
                  <p className="text-[11px] text-outline truncate">
                    Escolha a data oficial da pelada para atualizar o painel e a lista
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpenPeladaModal(false)}
                className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-outline hover:text-navy-deep shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Alternador de Modo: Abrir Nova Lista vs Apenas Alterar Data */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-container-low border border-surface-container-high/50 shrink-0">
              <button
                type="button"
                onClick={() => setPeladaModalMode('new_list')}
                className={`py-2 px-2.5 rounded-lg font-headline-sm text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  peladaModalMode === 'new_list'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-navy-deep hover:bg-surface-container'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">rule_folder</span>
                <span>Abrir Nova Lista</span>
              </button>
              <button
                type="button"
                onClick={() => setPeladaModalMode('edit_date')}
                className={`py-2 px-2.5 rounded-lg font-headline-sm text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  peladaModalMode === 'edit_date'
                    ? 'bg-navy-deep text-white shadow-xs'
                    : 'text-navy-deep hover:bg-surface-container'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">edit_calendar</span>
                <span>Só Mudar Data</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 overflow-y-auto min-h-0 flex-1 pr-1">
              {/* Campo de Data da Nova Pelada + Atalhos Rápidos */}
              <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container-high/60 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label className="font-label-md text-xs text-navy-deep font-bold flex items-center gap-1">
                    <span className="material-symbols-outlined text-[16px] text-primary-container">event</span>
                    <span>DATA DA NOVA PELADA</span>
                  </label>
                  {match?.date && (
                    <span className="text-[10px] text-outline font-medium">
                      Anterior: {new Date(match.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                    </span>
                  )}
                </div>

                <input
                  type="date"
                  value={nextPeladaForm.date}
                  onChange={(e) => setNextPeladaForm({ ...nextPeladaForm, date: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-xl bg-white border-2 border-primary-container/40 focus:border-primary-container outline-none font-headline-sm text-sm text-navy-deep font-bold cursor-pointer"
                />

                {/* Atalhos rápidos de data */}
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <span className="text-[10px] font-bold text-outline uppercase mr-1">Atalhos:</span>
                  <button
                    type="button"
                    onClick={() => setNextPeladaForm({ ...nextPeladaForm, date: getNextSaturdayIso() })}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-surface-container text-navy-deep border border-surface-container-high text-[11px] font-bold active:scale-95 transition-all"
                  >
                    Próximo Sábado
                  </button>
                  {match?.date && (
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date(match.date + 'T12:00:00');
                        if (!isNaN(d.getTime())) {
                          d.setDate(d.getDate() + 7);
                          setNextPeladaForm({ ...nextPeladaForm, date: formatLocalIsoDate(d) });
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-surface-container text-navy-deep border border-surface-container-high text-[11px] font-bold active:scale-95 transition-all"
                    >
                      +7 Dias da Última
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNextPeladaForm({ ...nextPeladaForm, date: formatLocalIsoDate(new Date()) })}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-surface-container text-navy-deep border border-surface-container-high text-[11px] font-bold active:scale-95 transition-all"
                  >
                    Hoje
                  </button>
                </div>
              </div>

              {/* Horário e Local */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5">
                  <label className="font-label-md text-xs text-navy-deep font-bold block mb-1">
                    HORÁRIO DE INÍCIO
                  </label>
                  <input
                    type="time"
                    value={nextPeladaForm.time}
                    onChange={(e) => setNextPeladaForm({ ...nextPeladaForm, time: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md text-sm text-navy-deep font-bold cursor-pointer"
                  />
                </div>

                <div className="sm:col-span-7">
                  <label className="font-label-md text-xs text-navy-deep font-bold block mb-1">
                    LOCAL DA PELADA
                  </label>
                  <input
                    type="text"
                    value={nextPeladaForm.location}
                    onChange={(e) => setNextPeladaForm({ ...nextPeladaForm, location: e.target.value })}
                    placeholder="Granja Cantinho do Céu"
                    className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md text-sm text-navy-deep font-semibold"
                  />
                </div>
              </div>

              {/* Resumo do que acontecerá ao confirmar */}
              {peladaModalMode === 'new_list' ? (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5 text-emerald-900">
                    <span className="material-symbols-outlined text-[16px] text-emerald-600">check_circle</span>
                    <span>O que será feito ao confirmar:</span>
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-[11px] text-emerald-900/90">
                    <li>
                      A data da pelada será atualizada para{' '}
                      <strong>
                        {nextPeladaForm.date
                          ? new Date(nextPeladaForm.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
                          : 'a data escolhida'}
                      </strong>.
                    </li>
                    <li className="font-bold text-emerald-950">
                      ⭐ <strong>Mensalistas:</strong> Todo mensalista fica automaticamente <strong>confirmado</strong> na lista (status &quot;Presente&quot;) com vaga garantida.
                    </li>
                    <li>
                      ⚽ <strong>Avulsos:</strong> Ficam com status <strong>&quot;Pendente&quot;</strong> para confirmar presença e disputar as vagas restantes na lista.
                    </li>
                    <li className="font-semibold text-emerald-950">
                      ⏰ <strong>Prazo de pagamento (avulso):</strong> até às <strong>18h do dia anterior</strong> à pelada. Quem não pagar até esse horário será <strong>retirado da lista</strong> e dará a vaga ao próximo suplente.
                    </li>
                    <li className="font-semibold text-emerald-950">
                      ⚖️ Regra oficial de multas: apenas o atleta que confirma o nome na lista e não comparece (sem retirar antes das 18h da véspera) será multado. Quem não colocou o nome ou retirou antes das 18h não será multado.
                    </li>
                  </ul>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-navy-deep text-xs">
                  <p className="font-semibold">
                    ℹ️ Apenas a data, horário e local serão atualizados. As confirmações de presença atuais da lista serão mantidas.
                  </p>
                </div>
              )}
            </div>

            {/* Botões de Ação */}
            <div className="flex justify-end gap-2 pt-3 border-t border-surface-container-high/40 shrink-0">
              <button
                type="button"
                onClick={() => setIsOpenPeladaModal(false)}
                className="px-4 py-2.5 rounded-xl bg-surface-container-high text-on-surface font-label-md text-xs font-bold active:scale-95"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmSavePelada}
                disabled={isReleasingList || !nextPeladaForm.date}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-headline-sm text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 transition-all disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[17px]">
                  {peladaModalMode === 'new_list' ? 'campaign' : 'save'}
                </span>
                <span>
                  {isReleasingList
                    ? 'Salvando...'
                    : peladaModalMode === 'new_list'
                      ? 'Abrir Nova Pelada & Liberar Lista'
                      : 'Salvar Nova Data'}
                </span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: DEFINIR VALORES DE AVULSOS, MENSALISTAS E MULTAS (DIRETORIA) */}
      {isEditingPrices && isCurrentUserAdmin && typeof document !== 'undefined' && createPortal(
        <div 
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100vw', height: '100dvh', zIndex: 99999 }}
          className="bg-navy-deep/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsEditingPrices(false);
          }}
        >
          <div 
            className="bg-white text-navy-deep max-w-md w-full max-h-[88dvh] rounded-2xl p-4 sm:p-5 border border-surface-container-high/60 shadow-2xl flex flex-col gap-4 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-surface-container-high/40 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary-container text-[22px]">payments</span>
                <div>
                  <h3 className="font-headline-sm text-base text-navy-deep font-bold">
                    Definir Valores & Multas
                  </h3>
                  <p className="text-xs text-outline">Configuração exclusiva da Diretoria</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setIsEditingPrices(false)}
                className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-outline hover:text-navy-deep"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 overflow-y-auto min-h-0 flex-1 pr-1">
              <div>
                <label className="font-label-md text-xs text-navy-deep font-bold block mb-1">
                  Valor Mensalista (R$)
                </label>
                <input 
                  type="number" 
                  min="0"
                  value={priceForm.mensalista}
                  onChange={(e) => setPriceForm({ ...priceForm, mensalista: Number(e.target.value) })}
                  className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md text-navy-deep font-bold"
                />
              </div>

              <div>
                <label className="font-label-md text-xs text-navy-deep font-bold block mb-1">
                  Valor Avulso por Jogo (R$)
                </label>
                <input 
                  type="number" 
                  min="0"
                  value={priceForm.avulso}
                  onChange={(e) => setPriceForm({ ...priceForm, avulso: Number(e.target.value) })}
                  className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md text-navy-deep font-bold"
                />
              </div>

              <div>
                <label className="font-label-md text-xs text-red-700 font-bold block mb-1">
                  Valor da Multa por Falta / Atraso (R$)
                </label>
                <input 
                  type="number" 
                  min="0"
                  value={priceForm.multa}
                  onChange={(e) => setPriceForm({ ...priceForm, multa: Number(e.target.value) })}
                  className="w-full h-11 px-3 rounded-xl bg-red-50/50 border border-red-300 outline-none font-body-md text-red-900 font-bold"
                />
                <span className="text-[11px] text-outline mt-1 block">
                  Aplicado automaticamente a quem colocar o nome na lista e faltar à pelada ou retirar após as 18h.
                </span>
              </div>

              <div className="pt-3 border-t border-surface-container-high/50 flex flex-col gap-2.5">
                <span className="font-label-md text-xs text-emerald-800 font-bold uppercase tracking-wider flex items-center gap-1.5">
                  <PixIcon className="w-4 h-4" color="#32BCAD" />
                  <span>Configuração do Pix Oficial (Recebimento no App)</span>
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="font-label-md text-[11px] text-navy-deep font-bold block mb-1">
                      Tipo de Chave
                    </label>
                    <select
                      value={pixForm.pixKeyType}
                      onChange={(e) => setPixForm({ ...pixForm, pixKeyType: e.target.value as any })}
                      className="w-full h-10 px-2.5 rounded-xl bg-surface-container-low border border-surface-container-high outline-none text-xs text-navy-deep font-bold"
                    >
                      <option value="email">E-mail</option>
                      <option value="cpf">CPF</option>
                      <option value="cnpj">CNPJ</option>
                      <option value="phone">Celular</option>
                      <option value="evp">Chave Aleatória</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="font-label-md text-[11px] text-navy-deep font-bold block mb-1">
                      Chave Pix Oficial da Pelada
                    </label>
                    <input
                      type="text"
                      value={pixForm.pixKey}
                      onChange={(e) => setPixForm({ ...pixForm, pixKey: e.target.value })}
                      placeholder="Ex: diiogo49@gmail.com ou CPF/Celular"
                      className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-surface-container-high outline-none text-xs text-navy-deep font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-label-md text-[11px] text-navy-deep font-bold block mb-1">
                    Nome do Recebedor (Titular da Conta Pix)
                  </label>
                  <input
                    type="text"
                    value={pixForm.receiverName}
                    onChange={(e) => setPixForm({ ...pixForm, receiverName: e.target.value })}
                    placeholder="Ex: DIOGO / OUSADIA E ALEGRIA"
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-surface-container-high outline-none text-xs text-navy-deep font-bold"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-surface-container-high/40 shrink-0">
              <button 
                type="button"
                onClick={() => setIsEditingPrices(false)}
                className="px-4 py-2 rounded-xl bg-surface-container-high text-on-surface font-label-md text-xs font-bold"
              >
                Cancelar
              </button>
              <button 
                type="button"
                onClick={handleSaveFinancePrices}
                disabled={isSavingPrices}
                className="px-5 py-2 rounded-xl bg-primary-container text-on-primary font-headline-sm text-xs font-bold shadow-md active:scale-95 disabled:opacity-50"
              >
                {isSavingPrices ? 'Salvando...' : 'Salvar Valores'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL PARA CADASTRAR NOVO ATLETA (ADMIN) */}
      {isAddingManual && typeof document !== 'undefined' && createPortal(
        <div 
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100vw', height: '100dvh', zIndex: 99999 }}
          className="bg-navy-deep/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddingManual(false);
          }}
        >
          <div 
            className="bg-white text-navy-deep max-w-md w-full max-h-[88dvh] rounded-2xl p-4 sm:p-5 border border-surface-container-high/60 shadow-2xl flex flex-col gap-4 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-surface-container-high/40 pb-3 shrink-0">
              <h3 className="font-headline-sm text-headline-sm text-navy-deep font-bold flex items-center gap-2">
                <span className="material-symbols-outlined text-primary-container text-[22px]">person_add</span>
                Cadastrar Novo Atleta
              </h3>
              <button 
                type="button"
                onClick={() => setIsAddingManual(false)}
                className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-outline hover:text-navy-deep"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 overflow-y-auto min-h-0 flex-1 pr-1">
              <div>
                <label className="font-label-md text-xs text-outline block mb-1">Nome Completo / Apelido</label>
                <input 
                  type="text" 
                  value={newPlayerData.name}
                  onChange={(e) => setNewPlayerData({ ...newPlayerData, name: e.target.value })}
                  placeholder="Ex: Paulão da Zaga"
                  className="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md text-navy-deep font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-label-md text-xs text-outline block mb-1">Posição</label>
                  <select 
                    value={newPlayerData.position}
                    onChange={(e) => setNewPlayerData({ ...newPlayerData, position: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md text-navy-deep font-semibold"
                  >
                    <option value="Goleiro">Goleiro</option>
                    <option value="Zagueiro">Zagueiro</option>
                    <option value="Volante">Volante</option>
                    <option value="Meia">Meia</option>
                    <option value="Atacante">Atacante</option>
                  </select>
                </div>

                <div>
                  <label className="font-label-md text-xs text-outline block mb-1">Categoria</label>
                  <select 
                    value={newPlayerData.playerType}
                    onChange={(e) => setNewPlayerData({ ...newPlayerData, playerType: e.target.value as any })}
                    className="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md text-navy-deep font-semibold"
                  >
                    <option value="avulso">Avulso</option>
                    <option value="mensalista">Mensalista</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-label-md text-xs text-outline block mb-1">Status Inicial</label>
                  <select 
                    value={newPlayerData.status}
                    onChange={(e) => setNewPlayerData({ ...newPlayerData, status: e.target.value as any })}
                    className="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md text-navy-deep font-semibold"
                  >
                    <option value="presente">Confirmado (Presente)</option>
                    <option value="pendente">Pendente</option>
                    <option value="ausente">Ausente</option>
                  </select>
                </div>

                <div>
                  <label className="font-label-md text-xs text-outline block mb-1">Gols Marcados</label>
                  <input 
                    type="number" 
                    min="0"
                    value={newPlayerData.goals}
                    onChange={(e) => setNewPlayerData({ ...newPlayerData, goals: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl bg-surface-container-low border border-surface-container-high outline-none font-body-md text-navy-deep font-semibold"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-surface-container-high/40 shrink-0">
              <button 
                type="button"
                onClick={() => setIsAddingManual(false)}
                className="px-4 py-2 rounded-xl bg-surface-container-high text-on-surface font-label-md"
              >
                Cancelar
              </button>
              <button 
                type="button"
                onClick={handleCreateManualPlayer}
                disabled={isCreating}
                className="px-5 py-2 rounded-xl bg-primary-container text-on-primary font-headline-sm flex items-center gap-1 shadow-md shadow-primary/20 active:scale-95 disabled:opacity-50"
              >
                {isCreating ? 'Cadastrando...' : 'Cadastrar Atleta'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal automático de arquivamento ao abrir a primeira lista de uma nova temporada (ex: 2027) */}
      {pendingSeasonRollover && user?.uid && (
        <SeasonArchiveModal
          isOpen={true}
          fromYear={activeSeason}
          toYear={pendingSeasonRollover.targetYear}
          players={players}
          adminUser={{
            uid: user.uid,
            email: user.email,
            displayName: user.displayName
          }}
          existingArchivedSeasons={archivedSeasons}
          contextMessage={`Você selecionou a data ${new Date(pendingSeasonRollover.date + 'T12:00:00').toLocaleDateString('pt-BR')}! Vamos arquivar toda a Temporada ${activeSeason} antes de abrir a primeira lista de ${pendingSeasonRollover.targetYear}.`}
          onClose={() => setPendingSeasonRollover(null)}
          onComplete={async () => {
            const payload = pendingSeasonRollover;
            setPendingSeasonRollover(null);
            setIsReleasingList(true);
            try {
              // Após arquivar e limpar coleções de 2026, cria a primeira partida de 2027 do zero (overrideMatchId = null)
              await executeSavePelada(payload.date, payload.time, payload.location, 'new_list', null, true);
            } catch (e) {
              console.error(e);
              alert(`Temporada ${activeSeason} foi arquivada com sucesso, mas houve um erro ao abrir a partida de ${payload.targetYear}. Abra a lista novamente.`);
            } finally {
              setIsReleasingList(false);
            }
          }}
        />
      )}
    </div>
  );
};

export default Dashboard;
