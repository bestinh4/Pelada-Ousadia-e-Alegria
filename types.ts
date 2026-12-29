
export interface Player {
  id: string;
  name: string;
  email?: string | null;
  photoUrl: string;
  number?: number;
  team?: string;
  goals: number;
  assists: number;
  concededGoals: number;
  totalGames: number;
  totalWins: number;
  position: string;
  status: 'presente' | 'pendente' | 'ausente';
  confirmedAt?: string;
  createdAt?: string;
  playerType: 'mensalista' | 'avulso';
  role?: 'admin' | 'player';
  skills?: {
    attack: number;
    defense: number;
    stamina: number;
  };
  // Fix: Adding financial tracking properties used in Ranking.tsx
  monthlyPaid?: boolean;
  monthlyPaidMonth?: string; // e.g. '2026-10'
  paymentStatus?: 'pago' | 'pendente';
  paidMatchId?: string;
  paidMatchDate?: string;
  lastPaymentAt?: string;
  lastPaymentAmount?: number;
  lastReceiptId?: string;
  lastReceiptSummary?: string;
  pushEnabled?: boolean;
  fcmToken?: string | null;
  suplenteNextMatch?: boolean;
  courtCheckIn?: boolean;
  hasLateRemovalFine?: boolean;
  hasNoShowFine?: boolean;
  fineAmount?: number;
  fineReason?: string;
  lastParticipatedAt?: string;
  removedForUnpaidAt?: string | null;
  removedForUnpaidMatchDate?: string | null;
  removedForUnpaidReason?: string | null;
}

export interface PaymentReceipt {
  id: string;
  playerId: string;
  playerName: string;
  playerPhoto?: string;
  playerType: 'mensalista' | 'avulso';
  paymentType: 'avulso' | 'mensalista' | 'multa' | 'avulso_com_multa' | 'mensalista_com_multa';
  expectedAmount: number;
  extractedAmount: number;
  payerName?: string;
  receiverName?: string;
  bankName?: string;
  transactionId?: string;
  receiptDate?: string;
  receiptTime?: string;
  summary?: string;
  receiptPreviewUrl?: string;
  verifiedByAi: boolean;
  matchId?: string;
  matchDate?: string;
  createdAt: string;
}

export interface PixConfig {
  pixKey: string;
  pixKeyType: 'cpf' | 'cnpj' | 'email' | 'phone' | 'evp';
  receiverName: string;
  receiverCity: string;
  bankLabel?: string;
}

export interface Expense {
  id: string;
  description: string;
  amount: number;
  date: string;
  category: string;
}

export interface Team {
  id: string;
  name: string;
  playerIds: string[];
  hasGK: boolean;
  isComplete: boolean;
  consecutiveWins: number;
  totalWins: number;
}

export interface MatchSession {
  id: string;
  activeMatch: {
    teamAId: string | null;
    teamBId: string | null;
    scoreA: number;
    scoreB: number;
    startTime: number | null; // timestamp
  };
  queue: string[]; // IDs dos times na fila
  teams: Team[];
  status: 'inactive' | 'active';
}

export interface Match {
  id: string;
  location: string;
  date: string;
  time: string;
  type: 'Futsal' | 'Society' | 'Campo';
  price: number;
  fieldSlots: number;
  gkSlots: number;
  confirmedPlayers: number;
  createdAt: string;
  fieldImageUrl?: string;
}

export interface MatchHistory {
  id: string;
  teamAName: string;
  teamBName: string;
  scoreA: number;
  scoreB: number;
  winnerId: string | 'draw';
  timestamp: string;
  matchId: string; // ID da pelada (Match)
}

export enum Page {
  Login = 'login',
  Onboarding = 'onboarding',
  Dashboard = 'dashboard',
  PlayerList = 'players',
  Ranking = 'ranking',
  Finance = 'finance',
  CreateMatch = 'create-match',
  Profile = 'profile',
  TeamBalancing = 'team-balancing',
  ArenaPanel = 'arena-panel'
}

export interface CoverTeam {
  id?: string;
  teamName: string;
  photoUrl: string;
  matchDate?: string;
  editionTitle?: string;
  caption?: string;
  instagramUrl?: string;
  playerIds?: string[];
  playerNames?: string[];
  stats?: {
    wins?: number;
    goals?: number;
    champion?: boolean;
  };
  highlightPlayer?: string;
  createdAt: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SeasonPlayerSnapshot {
  id: string;
  name: string;
  photoUrl: string;
  position: string;
  playerType: 'mensalista' | 'avulso';
  goals: number;
  assists: number;
  concededGoals: number;
  totalGames: number;
  totalWins: number;
  monthlyPaid?: boolean;
  hasNoShowFine?: boolean;
  hasLateRemovalFine?: boolean;
  fineAmount?: number;
  fineReason?: string;
}

export interface SeasonArchive {
  year: number;
  label: string;
  archivedAt: string;
  archivedByUid: string;
  archivedByEmail?: string;
  archivedByName?: string;
  summary: {
    totalPlayers: number;
    totalGoals: number;
    totalAssists: number;
    totalConcededGoals: number;
    totalGames: number;
    totalWins: number;
    totalMatches: number;
    totalSessions: number;
    totalExpensesCount: number;
    totalExpensesAmount: number;
    totalReceiptsCount: number;
    totalReceiptsAmount: number;
    totalCoverTeamHistory: number;
    totalLateRemovals: number;
    championTopScorer: SeasonPlayerSnapshot | null;
    podium: SeasonPlayerSnapshot[];
  };
  playersRanking: SeasonPlayerSnapshot[];
  coverTeam?: CoverTeam | null;
  options?: {
    resetStats: boolean;
    archiveOperationalCollections: boolean;
    resetFines: boolean;
  };
}

