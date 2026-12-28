import {
  db,
  doc,
  getDoc,
  getDocs,
  setDoc,
  collection,
  writeBatch
} from './firebase.ts';
import { Player, SeasonArchive, SeasonPlayerSnapshot, CoverTeam } from '../types.ts';

export const DEFAULT_ACTIVE_SEASON = 2026;
const BATCH_CHUNK_SIZE = 400;

export interface SeasonRolloverOptions {
  resetStats: boolean;
  archiveOperationalCollections: boolean;
  resetFines: boolean;
}

export interface SeasonRolloverPreview {
  totalPlayers: number;
  totalGoals: number;
  totalAssists: number;
  totalConcededGoals: number;
  totalGames: number;
  totalWins: number;
  finedPlayersCount: number;
  totalFinesAmount: number;
  matchesCount: number;
  sessionsCount: number;
  expensesCount: number;
  expensesAmount: number;
  receiptsCount: number;
  receiptsAmount: number;
  coverTeamHistoryCount: number;
  lateRemovalsCount: number;
  hasCoverTeam: boolean;
  championTopScorer: SeasonPlayerSnapshot | null;
}

export interface ArchiveSeasonResult {
  archive: SeasonArchive;
  resetPlayersCount: number;
  archivedDocsCount: number;
  clearedDocsCount: number;
}

function getSafePhotoUrl(name: string, photoUrl?: string): string {
  if (photoUrl && photoUrl.length <= 2048) return photoUrl;
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'Atleta')}&background=003a75&color=fff`;
}

export function buildSeasonPlayersSnapshot(players: Player[]): SeasonPlayerSnapshot[] {
  return [...players]
    .map((p) => {
      const safeName = (p.name || 'Atleta').trim();
      return {
        id: p.id,
        name: safeName,
        photoUrl: getSafePhotoUrl(safeName, p.photoUrl),
        position: p.position || 'Atleta',
        playerType: (p.playerType === 'mensalista' ? 'mensalista' : 'avulso') as 'mensalista' | 'avulso',
        goals: Number(p.goals) || 0,
        assists: Number(p.assists) || 0,
        concededGoals: Number(p.concededGoals) || 0,
        totalGames: Number(p.totalGames) || 0,
        totalWins: Number(p.totalWins) || 0,
        monthlyPaid: Boolean(p.monthlyPaid),
        hasNoShowFine: Boolean(p.hasNoShowFine),
        hasLateRemovalFine: Boolean(p.hasLateRemovalFine),
        fineAmount: Number(p.fineAmount) || 0,
        fineReason: p.fineReason || ''
      };
    })
    .sort((a, b) => {
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (b.assists !== a.assists) return b.assists - a.assists;
      return b.totalWins - a.totalWins;
    });
}

async function safeGetCollectionDocs(collectionName: string) {
  const snap = await getDocs(collection(db, collectionName));
  return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
}

async function commitInChunks<T>(
  items: T[],
  applyFn: (batch: ReturnType<typeof writeBatch>, item: T) => void
): Promise<void> {
  for (let i = 0; i < items.length; i += BATCH_CHUNK_SIZE) {
    const chunk = items.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((item) => applyFn(batch, item));
    await batch.commit();
  }
}

export async function getSeasonRolloverPreview(players: Player[]): Promise<SeasonRolloverPreview> {
  const ranking = buildSeasonPlayersSnapshot(players);

  const [
    matchesDocs,
    sessionsDocs,
    expensesDocs,
    receiptsDocs,
    coverHistoryDocs,
    lateRemovalsDocs,
    coverTeamSnap
  ] = await Promise.all([
    safeGetCollectionDocs('matches'),
    safeGetCollectionDocs('sessions'),
    safeGetCollectionDocs('expenses'),
    safeGetCollectionDocs('receipts'),
    safeGetCollectionDocs('coverTeamHistory'),
    safeGetCollectionDocs('lateRemovals'),
    getDoc(doc(db, 'settings', 'coverTeam'))
  ]);

  const expensesAmount = expensesDocs.reduce((sum, item) => sum + (Number(item.data?.amount) || 0), 0);
  const receiptsAmount = receiptsDocs.reduce((sum, item) => sum + (Number(item.data?.extractedAmount) || 0), 0);
  const finedPlayers = players.filter((p) => p.hasNoShowFine || p.hasLateRemovalFine);
  const totalFinesAmount = finedPlayers.reduce((sum, p) => sum + (Number(p.fineAmount) || 0), 0);

  return {
    totalPlayers: ranking.length,
    totalGoals: ranking.reduce((sum, p) => sum + p.goals, 0),
    totalAssists: ranking.reduce((sum, p) => sum + p.assists, 0),
    totalConcededGoals: ranking.reduce((sum, p) => sum + p.concededGoals, 0),
    totalGames: ranking.reduce((sum, p) => sum + p.totalGames, 0),
    totalWins: ranking.reduce((sum, p) => sum + p.totalWins, 0),
    finedPlayersCount: finedPlayers.length,
    totalFinesAmount,
    matchesCount: matchesDocs.length,
    sessionsCount: sessionsDocs.length,
    expensesCount: expensesDocs.length,
    expensesAmount,
    receiptsCount: receiptsDocs.length,
    receiptsAmount,
    coverTeamHistoryCount: coverHistoryDocs.length,
    lateRemovalsCount: lateRemovalsDocs.length,
    hasCoverTeam: coverTeamSnap.exists(),
    championTopScorer: ranking[0] || null
  };
}

export async function archiveAndStartNewSeason(params: {
  fromYear: number;
  toYear: number;
  players: Player[];
  adminUser: { uid: string; email?: string | null; displayName?: string | null };
  options: SeasonRolloverOptions;
  existingArchivedSeasons?: number[];
  onProgress?: (message: string) => void;
}): Promise<ArchiveSeasonResult> {
  const {
    fromYear,
    toYear,
    players,
    adminUser,
    options,
    existingArchivedSeasons = [],
    onProgress
  } = params;

  if (!Number.isInteger(fromYear) || !Number.isInteger(toYear) || toYear <= fromYear) {
    throw new Error('Ano da nova temporada inválido.');
  }

  const seasonDocId = String(fromYear);
  const nowIso = new Date().toISOString();

  onProgress?.(`Lendo registros completos da Temporada ${fromYear}...`);

  const [
    matchesDocs,
    sessionsDocs,
    expensesDocs,
    receiptsDocs,
    coverHistoryDocs,
    lateRemovalsDocs,
    coverTeamSnap
  ] = await Promise.all([
    safeGetCollectionDocs('matches'),
    safeGetCollectionDocs('sessions'),
    safeGetCollectionDocs('expenses'),
    safeGetCollectionDocs('receipts'),
    safeGetCollectionDocs('coverTeamHistory'),
    safeGetCollectionDocs('lateRemovals'),
    getDoc(doc(db, 'settings', 'coverTeam'))
  ]);

  const playersRanking = buildSeasonPlayersSnapshot(players);
  const expensesAmount = expensesDocs.reduce((sum, item) => sum + (Number(item.data?.amount) || 0), 0);
  const receiptsAmount = receiptsDocs.reduce((sum, item) => sum + (Number(item.data?.extractedAmount) || 0), 0);
  const coverTeamData = coverTeamSnap.exists() ? (coverTeamSnap.data() as CoverTeam) : null;

  const archive: SeasonArchive = {
    year: fromYear,
    label: `Temporada ${fromYear}`,
    archivedAt: nowIso,
    archivedByUid: adminUser.uid,
    archivedByEmail: adminUser.email || undefined,
    archivedByName: adminUser.displayName || undefined,
    summary: {
      totalPlayers: playersRanking.length,
      totalGoals: playersRanking.reduce((sum, p) => sum + p.goals, 0),
      totalAssists: playersRanking.reduce((sum, p) => sum + p.assists, 0),
      totalConcededGoals: playersRanking.reduce((sum, p) => sum + p.concededGoals, 0),
      totalGames: playersRanking.reduce((sum, p) => sum + p.totalGames, 0),
      totalWins: playersRanking.reduce((sum, p) => sum + p.totalWins, 0),
      totalMatches: matchesDocs.length,
      totalSessions: sessionsDocs.length,
      totalExpensesCount: expensesDocs.length,
      totalExpensesAmount: expensesAmount,
      totalReceiptsCount: receiptsDocs.length,
      totalReceiptsAmount: receiptsAmount,
      totalCoverTeamHistory: coverHistoryDocs.length,
      totalLateRemovals: lateRemovalsDocs.length,
      championTopScorer: playersRanking[0] || null,
      podium: playersRanking.slice(0, 3)
    },
    playersRanking,
    coverTeam: coverTeamData,
    options
  };

  // 1. Primeiro grava TODO o snapshot em seasons/{fromYear} (nunca apaga nada antes de confirmar backup)
  onProgress?.(`Salvando arquivo oficial da artilharia de ${fromYear}...`);
  await setDoc(doc(db, 'seasons', seasonDocId), archive);

  // 2. Copia coleções operacionais e financeiras para subcoleções de seasons/{fromYear}/*
  const collectionsToCopy: Array<{ name: string; docs: Array<{ id: string; data: any }> }> = [
    { name: 'matches', docs: matchesDocs },
    { name: 'sessions', docs: sessionsDocs },
    { name: 'expenses', docs: expensesDocs },
    { name: 'receipts', docs: receiptsDocs },
    { name: 'coverTeamHistory', docs: coverHistoryDocs },
    { name: 'lateRemovals', docs: lateRemovalsDocs }
  ];

  let archivedDocsCount = 1;
  for (const entry of collectionsToCopy) {
    if (entry.docs.length === 0) continue;
    onProgress?.(`Arquivando ${entry.docs.length} registros de ${entry.name}...`);
    await commitInChunks(entry.docs, (batch, item) => {
      batch.set(doc(db, 'seasons', seasonDocId, entry.name, item.id), {
        ...item.data,
        _archivedFrom: entry.name,
        _archivedAt: nowIso
      });
    });
    archivedDocsCount += entry.docs.length;
  }

  // 3. Verifica explicitamente se o arquivo principal foi persistido antes de limpar dados ao vivo
  const verifySnap = await getDoc(doc(db, 'seasons', seasonDocId));
  if (!verifySnap.exists()) {
    throw new Error(`Falha ao verificar o arquivo da Temporada ${fromYear}. Nenhum dado foi apagado.`);
  }

  // 4. Limpa coleções operacionais SOMENTE se selecionado (preservando tudo em seasons/{fromYear}/*)
  let clearedDocsCount = 0;
  if (options.archiveOperationalCollections) {
    const collectionsToClear = [
      { name: 'matches', docs: matchesDocs },
      { name: 'sessions', docs: sessionsDocs },
      { name: 'expenses', docs: expensesDocs },
      { name: 'receipts', docs: receiptsDocs },
      { name: 'coverTeamHistory', docs: coverHistoryDocs },
      { name: 'lateRemovals', docs: lateRemovalsDocs }
    ];

    for (const entry of collectionsToClear) {
      if (entry.docs.length === 0) continue;
      onProgress?.(`Preparando ${entry.name} para ${toYear}...`);
      await commitInChunks(entry.docs, (batch, item) => {
        batch.delete(doc(db, entry.name, item.id));
      });
      clearedDocsCount += entry.docs.length;
    }
  }

  // 5. Atualiza os perfis dos atletas para a nova temporada (mantendo contas, nomes, fotos, posições, push e mensalistas!)
  onProgress?.(`Zerando estatísticas dos atletas para ${toYear}...`);
  await commitInChunks(players, (batch, p) => {
    const updates: Record<string, any> = {
      courtCheckIn: false,
      suplenteNextMatch: false
    };

    if (options.resetStats) {
      updates.goals = 0;
      updates.assists = 0;
      updates.concededGoals = 0;
      updates.totalGames = 0;
      updates.totalWins = 0;
    }

    if (options.archiveOperationalCollections) {
      updates.paymentStatus = 'pendente';
      updates.paidMatchId = null;
      updates.paidMatchDate = null;
      updates.monthlyPaid = false;
      updates.monthlyPaidMonth = null;
    }

    if (options.resetFines) {
      updates.hasNoShowFine = false;
      updates.hasLateRemovalFine = false;
      updates.fineAmount = 0;
      updates.fineReason = '';
    }

    batch.update(doc(db, 'players', p.id), updates);
  });

  // 6. Atualiza a temporada ativa em settings/system
  onProgress?.(`Ativando Temporada ${toYear}...`);
  const mergedArchived = Array.from(new Set([...existingArchivedSeasons, fromYear])).sort((a, b) => b - a);
  await setDoc(
    doc(db, 'settings', 'system'),
    {
      activeSeason: toYear,
      archivedSeasons: mergedArchived,
      lastSeasonRolloverAt: nowIso,
      lastSeasonRolloverFrom: fromYear,
      updatedAt: nowIso
    },
    { merge: true }
  );

  // 7. Limpa caches locais antigos para evitar números da temporada passada na tela
  try {
    if (options.archiveOperationalCollections) {
      localStorage.removeItem('oa_real_expenses_cache');
      localStorage.removeItem('oa_real_session_cache');
      localStorage.removeItem('oa_real_match_cache');
    }
    localStorage.removeItem('oa_real_players_cache');
  } catch {}

  return {
    archive,
    resetPlayersCount: players.length,
    archivedDocsCount,
    clearedDocsCount
  };
}

export async function getArchivedSeason(year: number): Promise<SeasonArchive | null> {
  const snap = await getDoc(doc(db, 'seasons', String(year)));
  if (!snap.exists()) return null;
  return snap.data() as SeasonArchive;
}
