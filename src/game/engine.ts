import {
  BOT_PERSONALITIES,
  BotPersonality,
  Card,
  ChallengeReveal,
  GAME_MODES,
  GameModeId,
  MatchState,
  Player,
  PlayerStats,
  PublicPlayerView,
  RANKS,
  RevealedCard,
  SUITS,
  Suit,
} from './types';

export function createEmptyStats(): PlayerStats {
  return {
    bluffsAttempted: 0,
    bluffsSurvived: 0,
    bluffsCaught: 0,
    falseCalls: 0,
    truthfulPlays: 0,
    cardsPickedUp: 0,
  };
}

/** Build standard 52-card deck (no Jokers). */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let rankIdx = 0; rankIdx < RANKS.length; rankIdx++) {
      deck.push({
        id: `${suit}-${rankIdx}`,
        suit,
        rankIdx,
        rank: RANKS[rankIdx],
      });
    }
  }
  return deck;
}

/** Deterministic-capable Fisher-Yates shuffle. */
export function shuffleDeck(deck: Card[], rng: () => number = Math.random): Card[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function sortHand(hand: Card[], mode: 'rank' | 'suit' = 'rank'): Card[] {
  const suitOrder: Record<Suit, number> = { S: 0, H: 1, D: 2, C: 3 };
  return [...hand].sort((a, b) => {
    if (mode === 'rank') {
      if (a.rankIdx !== b.rankIdx) return a.rankIdx - b.rankIdx;
      return suitOrder[a.suit] - suitOrder[b.suit];
    }
    if (suitOrder[a.suit] !== suitOrder[b.suit]) {
      return suitOrder[a.suit] - suitOrder[b.suit];
    }
    return a.rankIdx - b.rankIdx;
  });
}

export function getNextRankIdx(currentRankIdx: number): number {
  return (currentRankIdx + 1) % 13;
}

export function getPrevRankIdx(currentRankIdx: number): number {
  return (currentRankIdx + 12) % 13;
}

export function getNextSeat(currentSeat: number, playerCount: number): number {
  return (currentSeat + 1) % playerCount;
}

export function getCardCountInvariant(state: MatchState): number {
  let total = state.pile.length;
  for (const p of state.players) {
    total += p.hand.length;
  }
  return total;
}

export function assertCardInvariant(state: MatchState): void {
  const total = getCardCountInvariant(state);
  if (total !== 52) {
    throw new Error(`Card conservation violated: expected 52 cards, found ${total}`);
  }
}

export interface CreateMatchOptions {
  modeId: GameModeId;
  stakeMultiplier: number;
  players: Array<{
    id: string;
    name: string;
    avatarKey: Player['avatarKey'];
    isBot: boolean;
    botProfile?: Player['botProfile'];
  }>;
  now?: number;
  rng?: () => number;
}

export function createMatch(options: CreateMatchOptions): MatchState {
  const playerCount = options.players.length;
  if (playerCount < 2 || playerCount > 6) {
    throw new Error(`Player count must be between 2 and 6, got ${playerCount}`);
  }

  const mode = GAME_MODES.find((m) => m.id === options.modeId) ?? GAME_MODES[0];
  const now = options.now ?? Date.now();
  const deck = shuffleDeck(createDeck(), options.rng);

  const players: Player[] = options.players.map((spec, seatIndex) => ({
    id: spec.id,
    seatIndex,
    name: spec.name,
    avatarKey: spec.avatarKey,
    isBot: spec.isBot,
    botProfile: spec.botProfile,
    hand: [],
    muted: false,
    stats: createEmptyStats(),
  }));

  // Deal all 52 cards evenly clockwise
  for (let i = 0; i < deck.length; i++) {
    players[i % playerCount].hand.push(deck[i]);
  }
  for (const p of players) {
    p.hand = sortHand(p.hand, 'rank');
  }

  const state: MatchState = {
    id: `match-${now}-${Math.floor((options.rng ?? Math.random)() * 100000)}`,
    modeId: mode.id,
    stakeMultiplier: options.stakeMultiplier,
    stakeAmount: mode.isFree ? 0 : mode.baseStake * options.stakeMultiplier,
    players,
    pile: [],
    requiredRankIdx: 0, // Starts at Ace
    turnSeat: 0,
    phase: 'playing',
    lastPlayPublic: null,
    lastPlayCards: [],
    passedSeats: [],
    challengeDeadline: null,
    challengeReveal: null,
    winnerSeat: null,
    startedAt: now,
    turnNumber: 1,
    revealedHistory: [],
    config: {
      challengeWindowMs: mode.challengeWindowMs,
      finalMoveWindowMs: mode.finalMoveWindowMs,
    },
  };

  assertCardInvariant(state);
  return state;
}

export function isPlayTruthful(cards: Card[], requiredRankIdx: number): boolean {
  if (cards.length === 0) return false;
  return cards.every((c) => c.rankIdx === requiredRankIdx);
}

/** Validate and execute a card play. Returns new immutable state. */
export function playCards(
  state: MatchState,
  seatIndex: number,
  cardIds: string[],
  now: number = Date.now(),
): MatchState {
  if (state.phase !== 'playing') {
    throw new Error(`Cannot play cards in phase "${state.phase}"`);
  }
  if (seatIndex !== state.turnSeat) {
    throw new Error(`Not seat ${seatIndex}'s turn (active turn: ${state.turnSeat})`);
  }
  if (cardIds.length === 0) {
    throw new Error('Must play at least 1 card');
  }

  const uniqueIds = new Set(cardIds);
  if (uniqueIds.size !== cardIds.length) {
    throw new Error('Duplicate card IDs in play');
  }

  const actor = state.players[seatIndex];
  const playedCards: Card[] = [];
  const remainingHand: Card[] = [];

  for (const card of actor.hand) {
    if (uniqueIds.has(card.id)) {
      playedCards.push(card);
    } else {
      remainingHand.push(card);
    }
  }

  if (playedCards.length !== cardIds.length) {
    throw new Error('Attempted to play card(s) not in hand');
  }

  const truth = isPlayTruthful(playedCards, state.requiredRankIdx);
  const isFinalMove = remainingHand.length === 0;
  const windowMs = isFinalMove
    ? state.config.finalMoveWindowMs
    : state.config.challengeWindowMs;

  const updatedPlayers = state.players.map((p, idx) => {
    if (idx !== seatIndex) return p;
    return {
      ...p,
      hand: remainingHand,
      stats: {
        ...p.stats,
        bluffsAttempted: p.stats.bluffsAttempted + (truth ? 0 : 1),
        truthfulPlays: p.stats.truthfulPlays + (truth ? 1 : 0),
      },
    };
  });

  const nextState: MatchState = {
    ...state,
    players: updatedPlayers,
    pile: [...state.pile, ...playedCards],
    phase: 'challenge_window',
    lastPlayPublic: {
      seatIndex,
      playerName: actor.name,
      count: playedCards.length,
      declaredRankIdx: state.requiredRankIdx,
      declaredRank: RANKS[state.requiredRankIdx],
      isFinalMove,
    },
    lastPlayCards: playedCards,
    passedSeats: [seatIndex],
    challengeDeadline: now + windowMs,
    challengeReveal: null,
  };

  assertCardInvariant(nextState);
  return nextState;
}

/** Mark a non-mover seat as passing the current challenge window. */
export function passChallenge(state: MatchState, seatIndex: number): MatchState {
  if (state.phase !== 'challenge_window' || !state.lastPlayPublic) {
    return state;
  }
  if (seatIndex === state.lastPlayPublic.seatIndex) {
    return state;
  }
  if (state.passedSeats.includes(seatIndex)) {
    return state;
  }
  return {
    ...state,
    passedSeats: [...state.passedSeats, seatIndex],
  };
}

export function haveAllOthersPassed(state: MatchState): boolean {
  if (state.phase !== 'challenge_window' || !state.lastPlayPublic) return false;
  return state.passedSeats.length >= state.players.length;
}

/** Execute a bluff challenge against the last play. */
export function callBluff(state: MatchState, challengerSeat: number): MatchState {
  if (state.phase !== 'challenge_window' || !state.lastPlayPublic) {
    throw new Error(`Cannot call bluff in phase "${state.phase}"`);
  }
  const moverSeat = state.lastPlayPublic.seatIndex;
  if (challengerSeat === moverSeat) {
    throw new Error('Cannot challenge your own play');
  }
  if (challengerSeat < 0 || challengerSeat >= state.players.length) {
    throw new Error('Invalid challenger seat');
  }

  const declaredRankIdx = state.lastPlayPublic.declaredRankIdx;
  const revealedCards: RevealedCard[] = state.lastPlayCards.map((card) => ({
    card,
    isMatch: card.rankIdx === declaredRankIdx,
  }));

  const wasBluff = revealedCards.some((r) => !r.isMatch);
  const loserSeat = wasBluff ? moverSeat : challengerSeat;
  const pileTransferred = state.pile.length;
  const moverIsOut = state.players[moverSeat].hand.length === 0;
  const finalMoveResolved = moverIsOut;
  // If final move was truthful, mover wins immediately (even as challenger picks up pile)
  const winnerSeat = moverIsOut && !wasBluff ? moverSeat : null;

  const updatedPlayers = state.players.map((p, idx) => {
    let hand = p.hand;
    let stats = { ...p.stats };

    if (idx === loserSeat) {
      hand = sortHand([...p.hand, ...state.pile], 'rank');
      stats.cardsPickedUp += pileTransferred;
    }
    if (idx === challengerSeat) {
      if (wasBluff) stats.bluffsCaught += 1;
      else stats.falseCalls += 1;
    }
    if (idx === moverSeat && !wasBluff) {
      // Honest play survived a challenge
    }

    return {
      ...p,
      hand,
      stats,
    };
  });

  // Track revealed ranks picked up by the loser for fair bot memory
  const rankCounts = new Map<number, number>();
  for (const rc of revealedCards) {
    rankCounts.set(rc.card.rankIdx, (rankCounts.get(rc.card.rankIdx) ?? 0) + 1);
  }
  const newHistoryEntries = Array.from(rankCounts.entries()).map(([rankIdx, count]) => ({
    seatIndex: loserSeat,
    rankIdx,
    count,
    wasPickup: true,
  }));

  const reveal: ChallengeReveal = {
    challengerSeat,
    challengerName: state.players[challengerSeat].name,
    moverSeat,
    moverName: state.players[moverSeat].name,
    declaredRankIdx,
    declaredRank: RANKS[declaredRankIdx],
    revealedCards,
    wasBluff,
    loserSeat,
    loserName: state.players[loserSeat].name,
    pileTransferred,
    finalMoveResolved,
    winnerSeat,
  };

  const nextState: MatchState = {
    ...state,
    players: updatedPlayers,
    pile: [],
    lastPlayCards: [],
    phase: 'challenge_reveal',
    challengeDeadline: null,
    challengeReveal: reveal,
    winnerSeat,
    revealedHistory: [...state.revealedHistory.slice(-18), ...newHistoryEntries],
  };

  assertCardInvariant(nextState);
  return nextState;
}

/** Advance from challenge_reveal to next turn or gameover. */
export function finishChallengeReveal(state: MatchState): MatchState {
  if (state.phase !== 'challenge_reveal') return state;
  if (state.winnerSeat !== null) {
    return {
      ...state,
      phase: 'gameover',
      lastPlayPublic: null,
      challengeReveal: null,
    };
  }
  const nextTurnSeat = getNextSeat(state.turnSeat, state.players.length);
  const nextRankIdx = getNextRankIdx(state.requiredRankIdx);
  return {
    ...state,
    turnSeat: nextTurnSeat,
    requiredRankIdx: nextRankIdx,
    phase: 'playing',
    lastPlayPublic: null,
    passedSeats: [],
    challengeDeadline: null,
    challengeReveal: null,
    turnNumber: state.turnNumber + 1,
  };
}

/** Resolve challenge window when nobody challenges (timeout or everyone passed). */
export function resolveUnchallenged(state: MatchState): MatchState {
  if (state.phase !== 'challenge_window' || !state.lastPlayPublic) {
    return state;
  }
  const moverSeat = state.lastPlayPublic.seatIndex;
  const wasBluff = !isPlayTruthful(state.lastPlayCards, state.lastPlayPublic.declaredRankIdx);
  const moverIsOut = state.players[moverSeat].hand.length === 0;

  const updatedPlayers = state.players.map((p, idx) => {
    if (idx !== moverSeat || !wasBluff) return p;
    return {
      ...p,
      stats: {
        ...p.stats,
        bluffsSurvived: p.stats.bluffsSurvived + 1,
      },
    };
  });

  if (moverIsOut) {
    return {
      ...state,
      players: updatedPlayers,
      phase: 'gameover',
      winnerSeat: moverSeat,
      challengeDeadline: null,
      challengeReveal: null,
    };
  }

  return {
    ...state,
    players: updatedPlayers,
    turnSeat: getNextSeat(state.turnSeat, state.players.length),
    requiredRankIdx: getNextRankIdx(state.requiredRankIdx),
    phase: 'playing',
    lastPlayPublic: null,
    lastPlayCards: [],
    passedSeats: [],
    challengeDeadline: null,
    turnNumber: state.turnNumber + 1,
  };
}

/** Public view strictly hides opponent cards and unrevealed pile cards. */
export function getPublicPlayers(state: MatchState): PublicPlayerView[] {
  return state.players.map((p) => ({
    id: p.id,
    seatIndex: p.seatIndex,
    name: p.name,
    avatarKey: p.avatarKey,
    isBot: p.isBot,
    botProfile: p.botProfile,
    cardCount: p.hand.length,
    muted: p.muted,
    stats: p.stats,
  }));
}

export function getBotPersonality(id?: string): BotPersonality {
  return BOT_PERSONALITIES.find((b) => b.id === id) ?? BOT_PERSONALITIES[0];
}

export interface BotPlayContext {
  ownHand: Card[]; // ONLY the bot's own hand
  requiredRankIdx: number;
  pileCount: number;
  turnNumber: number;
  personality: BotPersonality;
  rng?: () => number;
}

/** Fair AI decision for choosing cards to play (never inspects other hands). */
export function decideBotPlay(ctx: BotPlayContext): string[] {
  const rng = ctx.rng ?? Math.random;
  const { ownHand, requiredRankIdx, pileCount, personality } = ctx;
  if (ownHand.length === 0) return [];

  const matching = ownHand.filter((c) => c.rankIdx === requiredRankIdx);
  const nonMatching = ownHand.filter((c) => c.rankIdx !== requiredRankIdx);

  // If holding matching cards and finishing the game truthfully, always do it!
  if (matching.length > 0 && matching.length === ownHand.length) {
    return matching.map((c) => c.id);
  }

  // If bot has matching cards, usually tell the truth (occasionally mix a bluff)
  if (matching.length > 0) {
    const wantsBluffAddOn =
      nonMatching.length > 0 &&
      pileCount < 14 &&
      rng() < personality.bluffRate * 0.45 &&
      matching.length <= 2;

    if (wantsBluffAddOn) {
      const filler = pickCardsFarFromNextRank(nonMatching, requiredRankIdx, 1, rng);
      return [...matching.map((c) => c.id), ...filler.map((c) => c.id)];
    }
    return matching.map((c) => c.id);
  }

  // Forced to bluff (no cards of required rank)
  let bluffCount = 1;
  if (ownHand.length > 4 && rng() < personality.aggression * 0.42 && pileCount < 12) {
    bluffCount = Math.min(personality.forceBluffSize, nonMatching.length, 3);
    if (bluffCount === 3 && rng() < 0.65) bluffCount = 2;
  }
  // Never play entire hand as an obvious bluff of 4+ cards
  bluffCount = Math.min(bluffCount, Math.max(1, ownHand.length - 1));
  if (ownHand.length === 1) bluffCount = 1;

  const chosen = pickCardsFarFromNextRank(nonMatching, requiredRankIdx, bluffCount, rng);
  return chosen.map((c) => c.id);
}

function pickCardsFarFromNextRank(
  cards: Card[],
  requiredRankIdx: number,
  count: number,
  rng: () => number,
): Card[] {
  // Prefer dumping ranks that won't be needed for the next couple of turns
  const scored = cards.map((card) => {
    const dist = (card.rankIdx - requiredRankIdx + 13) % 13;
    return {
      card,
      score: dist + rng() * 2.5,
    };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, count).map((s) => s.card);
}

export interface BotChallengeContext {
  ownHand: Card[]; // ONLY the bot's own hand
  moverCardCountAfterPlay: number;
  declaredRankIdx: number;
  declaredCount: number;
  isFinalMove: boolean;
  pileCount: number;
  personality: BotPersonality;
  revealedHistory: MatchState['revealedHistory'];
  moverSeat: number;
  rng?: () => number;
}

/** Fair AI decision for calling bluff using ONLY public info + own hand. */
export function decideBotChallenge(ctx: BotChallengeContext): boolean {
  const rng = ctx.rng ?? Math.random;
  const {
    ownHand,
    declaredRankIdx,
    declaredCount,
    isFinalMove,
    pileCount,
    personality,
    revealedHistory,
    moverSeat,
  } = ctx;

  const ownOfRank = ownHand.filter((c) => c.rankIdx === declaredRankIdx).length;

  // 100% mathematical impossibility check: only 4 of any rank exist in a 52-card deck
  if (ownOfRank + declaredCount > 4) {
    return true;
  }

  // Final move: very high incentive to challenge if we hold at least 1 card of that rank
  if (isFinalMove) {
    if (ownOfRank >= 2) return true;
    if (ownOfRank === 1) return rng() < 0.72 + personality.challengeBias * 0.4;
    return rng() < 0.36 + personality.challengeBias * 0.5;
  }

  // Base probability from declared count vs. how many copies we personally hold
  const remainingUnseen = Math.max(0, 4 - ownOfRank);
  let prob = 0;

  if (declaredCount >= 4) {
    prob = 0.85;
  } else if (declaredCount === 3) {
    prob = ownOfRank === 1 ? 0.82 : 0.45;
  } else if (declaredCount === 2) {
    if (ownOfRank === 2) prob = 0.62;
    else if (ownOfRank === 1) prob = 0.22;
    else prob = 0.08;
  } else {
    // Declared 1 card
    if (ownOfRank === 3) prob = 0.52;
    else if (ownOfRank === 2) prob = 0.12;
    else prob = 0.04;
  }

  // Apply bot personality skepticism
  prob *= 0.75 + personality.challengeBias * 1.4;

  // Memory boost: if someone else recently picked up cards of this exact rank, mover is less likely to hold them
  const othersPickedUp = revealedHistory
    .filter((h) => h.wasPickup && h.rankIdx === declaredRankIdx && h.seatIndex !== moverSeat)
    .reduce((acc, h) => acc + h.count, 0);
  if (othersPickedUp > 0 && remainingUnseen - othersPickedUp < declaredCount) {
    prob += 0.22;
  }

  // Slightly cautious when the pile is huge (risk aversion)
  if (pileCount >= 14) prob *= 0.62;
  else if (pileCount >= 9) prob *= 0.8;

  // If bot has lots of cards, slightly braver; if bot has few cards, play safer
  if (ownHand.length <= 3) prob *= 0.68;

  return rng() < Math.min(0.95, Math.max(0.02, prob));
}

export interface PodiumEntry {
  rank: number;
  player: PublicPlayerView;
  coinDelta: number;
  isWinner: boolean;
}

export function buildPodium(state: MatchState): PodiumEntry[] {
  const publics = getPublicPlayers(state);
  const winnerSeat = state.winnerSeat ?? 0;
  const sorted = [...publics].sort((a, b) => {
    if (a.seatIndex === winnerSeat) return -1;
    if (b.seatIndex === winnerSeat) return 1;
    if (a.cardCount !== b.cardCount) return a.cardCount - b.cardCount;
    return b.stats.bluffsCaught - a.stats.bluffsCaught;
  });

  const pot = state.stakeAmount * state.players.length;
  return sorted.map((player, index) => {
    const isWinner = player.seatIndex === winnerSeat;
    let coinDelta = 0;
    if (state.stakeAmount > 0) {
      if (isWinner) coinDelta = pot - state.stakeAmount;
      else coinDelta = -state.stakeAmount;
    } else {
      // Friendly match still awards small trophy/coin participation bonus
      coinDelta = isWinner ? 75 : index === 1 ? 35 : 15;
    }
    return {
      rank: index + 1,
      player,
      coinDelta,
      isWinner,
    };
  });
}

export function formatClock(elapsedMs: number): string {
  const totalSec = Math.max(0, Math.floor(elapsedMs / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
