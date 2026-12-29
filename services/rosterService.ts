import { Match, Player } from '../types.ts';
import { db, doc, updateDoc } from './firebase.ts';
import { broadcastNotification } from './notificationService.ts';
import { getUnpaidOverduePlan } from '../utils/timeUtils.ts';

export interface RemoveUnpaidResult {
  removedNames: string[];
  promotedNames: string[];
  protectedCount: number;
}

/**
 * Retira da lista os atletas avulsos titulares que não realizaram o pagamento
 * até às 18h do dia anterior à pelada, liberando as vagas automaticamente para
 * os próximos suplentes elegíveis (sem afetar goleiros, mensalistas ou
 * comprovantes em conferência pela Diretoria).
 */
export async function removeUnpaidAndPromoteSuplentes(
  players: Player[],
  match: Match | null,
  senderUid?: string
): Promise<RemoveUnpaidResult> {
  const plan = getUnpaidOverduePlan(players, match);

  if (!plan.isPastDeadline || plan.overdueToRemove.length === 0) {
    return {
      removedNames: [],
      promotedNames: [],
      protectedCount: plan.inReviewProtected.length,
    };
  }

  const nowIso = new Date().toISOString();
  const reason = 'Retirado por falta de pagamento até às 18h do dia anterior à pelada';

  await Promise.all(
    plan.overdueToRemove.map(player =>
      updateDoc(doc(db, 'players', player.id), {
        status: 'ausente',
        confirmedAt: null,
        removedForUnpaidAt: nowIso,
        removedForUnpaidMatchDate: match?.date || '',
        removedForUnpaidReason: reason,
      })
    )
  );

  const removedNames = plan.overdueToRemove.map(p => p.name);
  const promotedNames = plan.promotedPreview.map(p => p.name);

  try {
    const promotedText =
      promotedNames.length > 0
        ? ` Vaga(s) assumida(s) pelo(s) suplente(s): ${promotedNames.join(', ')}.`
        : ' A(s) vaga(s) agora está(ão) aberta(s) na lista.';

    await broadcastNotification(
      '⏰ LISTA ATUALIZADA • PRAZO 18H',
      `${removedNames.length} atleta(s) sem pagamento até às 18h da véspera foi(ram) retirado(s) da lista.${promotedText}`,
      senderUid,
      'all',
      'single'
    );
  } catch {
    // Falha de push não invalida a atualização oficial da lista
  }

  return {
    removedNames,
    promotedNames,
    protectedCount: plan.inReviewProtected.length,
  };
}
