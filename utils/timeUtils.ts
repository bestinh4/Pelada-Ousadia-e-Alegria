
export const MATCH_DEADLINE_HOUR = 18;

export interface LateRemovalCheck {
  isLate: boolean;
  deadlineDate: Date;
  formattedDeadline: string;
}

export interface PaymentDeadlineCheck {
  isPastDeadline: boolean;
  deadlineDate: Date;
  formattedDeadline: string;
}

/**
 * Regra Oficial de Cancelamento:
 * Todo atleta tem até as 18:00 do dia anterior à pelada para retirar o nome da lista.
 * Após esse horário, a desistência gera aplicação de multa automática no valor da taxa avulsa.
 */
export const checkLateRemovalDeadline = (
  match?: { date?: string; time?: string } | null,
  now: Date = new Date()
): LateRemovalCheck => {
  if (match?.date) {
    const parts = match.date.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);

      // Data da pelada
      const matchDay = new Date(year, month, day);
      // Dia anterior
      const previousDay = new Date(matchDay);
      previousDay.setDate(previousDay.getDate() - 1);
      previousDay.setHours(MATCH_DEADLINE_HOUR, 0, 0, 0); // Exatamente às 18:00

      const formattedDeadline = previousDay.toLocaleDateString('pt-BR', {
        weekday: 'long',
        day: '2-digit',
        month: 'long'
      }) + ' às 18:00';

      return {
        isLate: now.getTime() > previousDay.getTime(),
        deadlineDate: previousDay,
        formattedDeadline
      };
    }
  }

  // Fallback se não houver data explícita (padrão de pelada no fim de semana)
  const day = now.getDay();
  const hour = now.getHours();
  const isLate = (day === 6 && hour >= MATCH_DEADLINE_HOUR) || day === 0;

  return {
    isLate,
    deadlineDate: now,
    formattedDeadline: 'às 18:00 do dia anterior à pelada'
  };
};

/**
 * Regra Oficial de Pagamento da Pelada (a partir da Temporada 2027):
 * O pagamento avulso da pelada deve ser realizado até às 18:00 do dia anterior à pelada.
 * Caso não seja realizado até esse horário, o atleta deve ser retirado da lista
 * e a vaga cedida ao próximo suplente elegível.
 */
export const checkPaymentDeadline = (
  match?: { date?: string; time?: string } | null,
  now: Date = new Date()
): PaymentDeadlineCheck => {
  const check = checkLateRemovalDeadline(match, now);
  return {
    isPastDeadline: check.isLate,
    deadlineDate: check.deadlineDate,
    formattedDeadline: check.formattedDeadline
  };
};

/**
 * Janela segura de aplicação da regra de retirada por falta de pagamento:
 * entre 18:00 da véspera e o fim do dia da pelada (evita remover atletas de peladas antigas).
 */
export const isWithinPaymentEnforcementWindow = (
  match?: { date?: string; time?: string } | null,
  now: Date = new Date()
): boolean => {
  if (!match?.date) return false;
  const parts = match.date.split('-');
  if (parts.length !== 3) return false;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);

  const deadline = new Date(year, month, day);
  deadline.setDate(deadline.getDate() - 1);
  deadline.setHours(MATCH_DEADLINE_HOUR, 0, 0, 0);

  const matchEnd = new Date(year, month, day, 23, 59, 59, 999);
  const t = now.getTime();
  return t > deadline.getTime() && t <= matchEnd.getTime();
};

export interface RosterPlayerLike {
  id: string;
  name: string;
  position: string;
  playerType: 'mensalista' | 'avulso';
  status: 'presente' | 'pendente' | 'ausente';
  confirmedAt?: string;
  createdAt?: string;
  suplenteNextMatch?: boolean;
  paymentStatus?: 'pago' | 'pendente';
  paidMatchId?: string;
  paidMatchDate?: string;
  lastReceiptSummary?: string;
}

export const isAvulsoExemptOrPaid = (
  player: RosterPlayerLike,
  match?: { id?: string; date?: string } | null
): boolean => {
  if (player.position === 'Goleiro') return true;
  if (player.playerType === 'mensalista') return true;
  if (player.paymentStatus === 'pago') return true;
  if (match?.id && player.paidMatchId === match.id) return true;
  if (match?.date && player.paidMatchDate === match.date) return true;
  return false;
};

export const hasPendingReceiptReview = (player: RosterPlayerLike): boolean => {
  const summary = (player.lastReceiptSummary || '').toLowerCase();
  return summary.includes('em conferência') || summary.includes('aguardando conferência');
};

export interface RosterPartition<T extends RosterPlayerLike> {
  sortedPresent: T[];
  confirmedGKs: T[];
  waitingGKs: T[];
  confirmedField: T[];
  waitingField: T[];
  confirmed: T[];
  waitingList: T[];
  fieldSlots: number;
  gkSlots: number;
  totalSlots: number;
  remainingSlots: number;
}

export function partitionRoster<T extends RosterPlayerLike>(
  players: T[],
  match?: { fieldSlots?: number; gkSlots?: number } | null
): RosterPartition<T> {
  const fieldSlots = match?.fieldSlots && match.fieldSlots === 30 ? match.fieldSlots : 30;
  const gkSlots = 4;
  const totalSlots = fieldSlots + gkSlots;

  const sortedPresent = [...players]
    .filter(p => p.status === 'presente')
    .sort((a, b) => {
      const timeA = a.confirmedAt ? new Date(a.confirmedAt).getTime() : new Date(a.createdAt || 0).getTime();
      const timeB = b.confirmedAt ? new Date(b.confirmedAt).getTime() : new Date(b.createdAt || 0).getTime();
      return timeA - timeB;
    });

  const confirmedGKs: T[] = [];
  const waitingGKs: T[] = [];
  const confirmedField: T[] = [];
  const waitingField: T[] = [];

  sortedPresent.forEach(p => {
    if (p.suplenteNextMatch) {
      if (p.position === 'Goleiro') waitingGKs.push(p);
      else waitingField.push(p);
      return;
    }

    if (p.position === 'Goleiro') {
      if (confirmedGKs.length < gkSlots) confirmedGKs.push(p);
      else waitingGKs.push(p);
    } else {
      if (confirmedField.length < fieldSlots) confirmedField.push(p);
      else waitingField.push(p);
    }
  });

  const confirmed = [...confirmedGKs, ...confirmedField];
  const waitingList = [...waitingGKs, ...waitingField];
  const remainingSlots = Math.max(0, totalSlots - confirmed.length);

  return {
    sortedPresent,
    confirmedGKs,
    waitingGKs,
    confirmedField,
    waitingField,
    confirmed,
    waitingList,
    fieldSlots,
    gkSlots,
    totalSlots,
    remainingSlots,
  };
}

export interface UnpaidOverduePlan<T extends RosterPlayerLike> {
  deadlineInfo: PaymentDeadlineCheck;
  isPastDeadline: boolean;
  isInEnforcementWindow: boolean;
  unpaidConfirmedAll: T[];
  overdueToRemove: T[];
  inReviewProtected: T[];
  eligibleReplacements: T[];
  promotedPreview: T[];
}

export function getUnpaidOverduePlan<T extends RosterPlayerLike>(
  players: T[],
  match?: { id?: string; date?: string; time?: string; fieldSlots?: number; gkSlots?: number } | null,
  now: Date = new Date()
): UnpaidOverduePlan<T> {
  const deadlineInfo = checkPaymentDeadline(match, now);
  const isInEnforcementWindow = isWithinPaymentEnforcementWindow(match, now);
  const partition = partitionRoster(players, match);

  const unpaidConfirmedAll = partition.confirmedField.filter(p => !isAvulsoExemptOrPaid(p, match));
  const inReviewProtected = unpaidConfirmedAll.filter(p => hasPendingReceiptReview(p));
  const overdueToRemove = deadlineInfo.isPastDeadline
    ? unpaidConfirmedAll.filter(p => !hasPendingReceiptReview(p))
    : [];

  const eligibleReplacements = partition.waitingField.filter(p => !p.suplenteNextMatch);
  const promotedPreview = eligibleReplacements.slice(0, overdueToRemove.length);

  return {
    deadlineInfo,
    isPastDeadline: deadlineInfo.isPastDeadline,
    isInEnforcementWindow,
    unpaidConfirmedAll,
    overdueToRemove,
    inReviewProtected,
    eligibleReplacements,
    promotedPreview,
  };
}

export const isLateRemovalTime = (match?: { date?: string; time?: string } | null): boolean => {
  return checkLateRemovalDeadline(match).isLate;
};

export interface MatchEveInfo {
  isEve: boolean;
  isMatchDay: boolean;
  eveDateKey: string;
  formattedMatchDate: string;
  matchTime: string;
}

/**
 * Verifica se hoje é a véspera da pelada para disparo automático de lembretes push
 * aos atletas que ainda estão com status 'pendente'.
 */
export const checkMatchEveInfo = (match?: { date?: string; time?: string } | null): MatchEveInfo => {
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const matchTime = match?.time || '07:30';

  if (match?.date) {
    const parts = match.date.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);

      const matchDay = new Date(year, month, day, 12, 0, 0);
      const eveDay = new Date(matchDay);
      eveDay.setDate(eveDay.getDate() - 1);

      const eveKey = `${eveDay.getFullYear()}-${String(eveDay.getMonth() + 1).padStart(2, '0')}-${String(eveDay.getDate()).padStart(2, '0')}`;
      const matchKey = `${matchDay.getFullYear()}-${String(matchDay.getMonth() + 1).padStart(2, '0')}-${String(matchDay.getDate()).padStart(2, '0')}`;

      const formattedMatchDate = matchDay.toLocaleDateString('pt-BR', {
        weekday: 'long',
        day: '2-digit',
        month: 'long'
      });

      return {
        isEve: todayKey === eveKey,
        isMatchDay: todayKey === matchKey,
        eveDateKey: eveKey,
        formattedMatchDate,
        matchTime
      };
    }
  }

  // Fallback padrão: Pelada no Domingo -> Véspera no Sábado (day === 6)
  const dayOfWeek = now.getDay();
  return {
    isEve: dayOfWeek === 6,
    isMatchDay: dayOfWeek === 0,
    eveDateKey: todayKey,
    formattedMatchDate: 'neste fim de semana',
    matchTime
  };
};


