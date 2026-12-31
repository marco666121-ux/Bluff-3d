export type Suit = 'S' | 'H' | 'D' | 'C';

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'] as const;

export const RANKS: readonly string[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
] as const;

export interface Card {
  id: string; // e.g. "S-0", "H-12"
  suit: Suit;
  rankIdx: number; // 0 = A ... 12 = K
  rank: string;
}

export type GameModeId = 'classic' | 'bold4' | 'turbo' | 'contest' | 'friends';

export interface GameModeConfig {
  id: GameModeId;
  title: string;
  subtitle: string;
  defaultPlayers: number;
  minPlayers: number;
  maxPlayers: number;
  challengeWindowMs: number;
  finalMoveWindowMs: number;
  baseStake: number;
  accentFrom: string;
  accentTo: string;
  badge?: string;
  isFree?: boolean;
}

export const GAME_MODES: GameModeConfig[] = [
  {
    id: 'classic',
    title: 'CLASSIC MODE',
    subtitle: '4 Players · Standard Rules',
    defaultPlayers: 4,
    minPlayers: 4,
    maxPlayers: 4,
    challengeWindowMs: 4500,
    finalMoveWindowMs: 5500,
    baseStake: 100,
    accentFrom: '#ff524b',
    accentTo: '#b80f18',
  },
  {
    id: 'bold4',
    title: 'GO BOLD ×4',
    subtitle: '5 Players · High Stakes',
    defaultPlayers: 5,
    minPlayers: 5,
    maxPlayers: 5,
    challengeWindowMs: 4500,
    finalMoveWindowMs: 5500,
    baseStake: 400,
    accentFrom: '#ffb423',
    accentTo: '#d95300',
    badge: 'HIGH',
  },
  {
    id: 'turbo',
    title: 'TURBO BLUFF',
    subtitle: '4 Players · 3.2s Window',
    defaultPlayers: 4,
    minPlayers: 4,
    maxPlayers: 4,
    challengeWindowMs: 3200,
    finalMoveWindowMs: 4500,
    baseStake: 200,
    accentFrom: '#00c6ff',
    accentTo: '#0056c9',
    badge: 'FAST',
  },
  {
    id: 'contest',
    title: 'BLUFF CONTEST',
    subtitle: '6 Players · Full Table',
    defaultPlayers: 6,
    minPlayers: 6,
    maxPlayers: 6,
    challengeWindowMs: 4500,
    finalMoveWindowMs: 5500,
    baseStake: 300,
    accentFrom: '#a84cff',
    accentTo: '#5712b8',
    badge: '6P',
  },
  {
    id: 'friends',
    title: 'PLAY WITH FRIENDS',
    subtitle: '2–6 Players · Room & Pass',
    defaultPlayers: 4,
    minPlayers: 2,
    maxPlayers: 6,
    challengeWindowMs: 4500,
    finalMoveWindowMs: 5500,
    baseStake: 0,
    accentFrom: '#4be344',
    accentTo: '#0f8c1d',
    badge: 'FREE',
    isFree: true,
  },
];

export type BotPersonalityId = 'maria' | 'richard' | 'justin' | 'zara' | 'leo';

export interface BotPersonality {
  id: BotPersonalityId;
  name: string;
  title: string;
  avatarKey: AvatarKey;
  bluffRate: number; // Base chance to bluff when holding matching cards
  forceBluffSize: number; // Max cards willing to bluff when missing rank
  challengeBias: number; // Sensitivity to suspicion
  aggression: number; // Willingness to play bigger bluffs
  thinkMinMs: number;
  thinkMaxMs: number;
}

export type AvatarKey =
  | 'ace'
  | 'maria'
  | 'richard'
  | 'justin'
  | 'zara'
  | 'leo'
  | 'ruby'
  | 'captain';

export const BOT_PERSONALITIES: BotPersonality[] = [
  {
    id: 'maria',
    name: 'Maria',
    title: 'Bold Bluffer',
    avatarKey: 'maria',
    bluffRate: 0.44,
    forceBluffSize: 2,
    challengeBias: 0.14,
    aggression: 0.85,
    thinkMinMs: 950,
    thinkMaxMs: 1650,
  },
  {
    id: 'richard',
    name: 'Richard',
    title: 'Card Shark',
    avatarKey: 'richard',
    bluffRate: 0.28,
    forceBluffSize: 2,
    challengeBias: 0.28,
    aggression: 0.58,
    thinkMinMs: 1050,
    thinkMaxMs: 1750,
  },
  {
    id: 'justin',
    name: 'Justin',
    title: 'Skeptic',
    avatarKey: 'justin',
    bluffRate: 0.22,
    forceBluffSize: 1,
    challengeBias: 0.42,
    aggression: 0.45,
    thinkMinMs: 900,
    thinkMaxMs: 1550,
  },
  {
    id: 'zara',
    name: 'Zara',
    title: 'Trickster',
    avatarKey: 'zara',
    bluffRate: 0.5,
    forceBluffSize: 3,
    challengeBias: 0.22,
    aggression: 0.9,
    thinkMinMs: 850,
    thinkMaxMs: 1450,
  },
  {
    id: 'leo',
    name: 'Leo',
    title: 'Steady',
    avatarKey: 'leo',
    bluffRate: 0.16,
    forceBluffSize: 1,
    challengeBias: 0.18,
    aggression: 0.35,
    thinkMinMs: 1100,
    thinkMaxMs: 1850,
  },
];

export type ThrowableId = 'egg' | 'cake' | 'tomato' | 'snowball' | 'rose' | 'confetti';

export interface ThrowableItem {
  id: ThrowableId;
  label: string;
  color: string;
  accent: string;
}

export const THROWABLE_ITEMS: ThrowableItem[] = [
  { id: 'egg', label: 'Egg', color: '#fff8e1', accent: '#f5b400' },
  { id: 'cake', label: 'Cake', color: '#ff8fb8', accent: '#fff4d6' },
  { id: 'tomato', label: 'Tomato', color: '#ef2e24', accent: '#2fa832' },
  { id: 'snowball', label: 'Snowball', color: '#e6f6ff', accent: '#79c8ff' },
  { id: 'rose', label: 'Rose', color: '#e11d48', accent: '#1d9a3e' },
  { id: 'confetti', label: 'Confetti', color: '#ffd026', accent: '#3b82f6' },
];

export const QUICK_CHAT_PHRASES: string[] = [
  'Hi!',
  'Nice bluff!',
  'No way!',
  'Pure truth!',
  'Dare you to call!',
  'Good luck!',
  'So sneaky!',
  'Another match!',
];

export const STRATEGY_TIPS: string[] = [
  'Count cards in your hand: if you hold 3 Kings, a claim of "2 × K" is guaranteed to be a bluff.',
  'Emptying your hand starts a mandatory final-move challenge window—save a truthful card for the win!',
  'Small 1-card bluffs early survive far more often than bold 3-card claims.',
  'Watch what players collect after a failed challenge—they are holding those exact ranks.',
  'Mixing truthful plays with occasional bluffs keeps skeptics guessing wrong.',
  'Playing cards on a huge central pile creates massive pressure on the next challenger.',
];

export interface PlayerStats {
  bluffsAttempted: number;
  bluffsSurvived: number;
  bluffsCaught: number;
  falseCalls: number;
  truthfulPlays: number;
  cardsPickedUp: number;
}

export interface Player {
  id: string;
  seatIndex: number;
  name: string;
  avatarKey: AvatarKey;
  isBot: boolean;
  botProfile?: BotPersonalityId;
  hand: Card[];
  muted?: boolean;
  stats: PlayerStats;
}

export interface PublicPlayerView {
  id: string;
  seatIndex: number;
  name: string;
  avatarKey: AvatarKey;
  isBot: boolean;
  botProfile?: BotPersonalityId;
  cardCount: number;
  muted?: boolean;
  stats: PlayerStats;
}

export interface LastPlayPublic {
  seatIndex: number;
  playerName: string;
  count: number;
  declaredRankIdx: number;
  declaredRank: string;
  isFinalMove: boolean;
}

export interface RevealedCard {
  card: Card;
  isMatch: boolean;
}

export interface ChallengeReveal {
  challengerSeat: number;
  challengerName: string;
  moverSeat: number;
  moverName: string;
  declaredRankIdx: number;
  declaredRank: string;
  revealedCards: RevealedCard[];
  wasBluff: boolean;
  loserSeat: number;
  loserName: string;
  pileTransferred: number;
  finalMoveResolved?: boolean;
  winnerSeat?: number | null;
}

export type MatchPhase =
  | 'playing'
  | 'challenge_window'
  | 'challenge_reveal'
  | 'gameover';

export interface MatchState {
  id: string;
  modeId: GameModeId;
  stakeMultiplier: number;
  stakeAmount: number;
  players: Player[];
  pile: Card[];
  requiredRankIdx: number;
  turnSeat: number;
  phase: MatchPhase;
  lastPlayPublic: LastPlayPublic | null;
  lastPlayCards: Card[];
  passedSeats: number[];
  challengeDeadline: number | null;
  challengeReveal: ChallengeReveal | null;
  winnerSeat: number | null;
  startedAt: number;
  turnNumber: number;
  revealedHistory: {
    seatIndex: number;
    rankIdx: number;
    count: number;
    wasPickup: boolean;
  }[];
  config: {
    challengeWindowMs: number;
    finalMoveWindowMs: number;
  };
}

export interface SortMode {
  by: 'rank' | 'suit';
}

export interface ProfileState {
  id: string;
  username: string;
  avatarKey: AvatarKey;
  coins: number;
  diamonds: number;
  trophies: number;
  wins: number;
  matchesPlayed: number;
  bluffsSurvivedTotal: number;
  bluffsCaughtTotal: number;
  likedPlayerIds: string[];
  friendNames: string[];
  soundEnabled: boolean;
}

export interface FloatingSpeech {
  id: string;
  seatIndex: number;
  text: string;
  variant: 'normal' | 'claim' | 'bluff' | 'truth' | 'caught';
  expiresAt: number;
}
