import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertCardInvariant,
  buildPodium,
  callBluff,
  createDeck,
  createMatch,
  decideBotChallenge,
  decideBotPlay,
  finishChallengeReveal,
  getBotPersonality,
  getCardCountInvariant,
  passChallenge,
  playCards,
  resolveUnchallenged,
} from './engine';
import { RANKS } from './types';

function makeSeededRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeTestPlayers(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i}`,
    name: `Player ${i}`,
    avatarKey: 'ace' as const,
    isBot: i > 0,
    botProfile: 'maria' as const,
  }));
}

test('createDeck produces exactly 52 unique cards with 4 suits and 13 ranks', () => {
  const deck = createDeck();
  assert.equal(deck.length, 52);
  const uniqueIds = new Set(deck.map((c) => c.id));
  assert.equal(uniqueIds.size, 52);
});

test('createMatch deals all 52 cards evenly for 2 to 6 players', () => {
  for (let count = 2; count <= 6; count++) {
    const match = createMatch({
      modeId: 'friends',
      stakeMultiplier: 1,
      players: makeTestPlayers(count),
      rng: makeSeededRng(42 + count),
    });
    assert.equal(getCardCountInvariant(match), 52);
    const sizes = match.players.map((p) => p.hand.length);
    const max = Math.max(...sizes);
    const min = Math.min(...sizes);
    assert.ok(max - min <= 1, `Uneven deal for ${count} players: ${sizes.join(',')}`);
    assert.equal(match.requiredRankIdx, 0);
    assert.equal(match.turnSeat, 0);
  }
});

test('playCards removes cards from hand, moves to pile, opens challenge window', () => {
  const match = createMatch({
    modeId: 'classic',
    stakeMultiplier: 1,
    players: makeTestPlayers(4),
    now: 1000,
    rng: makeSeededRng(7),
  });
  const card = match.players[0].hand[0];
  const afterPlay = playCards(match, 0, [card.id], 1200);
  assert.equal(afterPlay.phase, 'challenge_window');
  assert.equal(afterPlay.players[0].hand.length, 12);
  assert.equal(afterPlay.pile.length, 1);
  assert.equal(afterPlay.lastPlayPublic?.declaredRank, 'A');
  assert.equal(afterPlay.lastPlayPublic?.count, 1);
  assert.equal(afterPlay.challengeDeadline, 1200 + 4500);
  assertCardInvariant(afterPlay);
});

test('callBluff catches liar -> mover collects entire pile and rank progresses clockwise', () => {
  const match = createMatch({
    modeId: 'classic',
    stakeMultiplier: 1,
    players: makeTestPlayers(4),
    rng: makeSeededRng(10),
  });
  // Force seat 0 to play a guaranteed non-Ace card
  const bluffCard = match.players[0].hand.find((c) => c.rankIdx !== 0)!;
  const afterPlay = playCards(match, 0, [bluffCard.id], 1000);
  const afterChallenge = callBluff(afterPlay, 1);

  assert.equal(afterChallenge.phase, 'challenge_reveal');
  assert.equal(afterChallenge.challengeReveal?.wasBluff, true);
  assert.equal(afterChallenge.challengeReveal?.loserSeat, 0);
  assert.equal(afterChallenge.pile.length, 0);
  assert.equal(afterChallenge.players[0].hand.length, 13);
  assert.equal(afterChallenge.players[1].stats.bluffsCaught, 1);
  assertCardInvariant(afterChallenge);

  const nextTurn = finishChallengeReveal(afterChallenge);
  assert.equal(nextTurn.phase, 'playing');
  assert.equal(nextTurn.turnSeat, 1);
  assert.equal(nextTurn.requiredRankIdx, 1); // 2
  assert.equal(RANKS[nextTurn.requiredRankIdx], '2');
});

test('callBluff on honest play -> challenger collects entire pile', () => {
  const match = createMatch({
    modeId: 'classic',
    stakeMultiplier: 1,
    players: makeTestPlayers(4),
    rng: makeSeededRng(10),
  });
  const aceCard = match.players[0].hand.find((c) => c.rankIdx === 0);
  // Find a player who has an Ace or adjust rank to match seat 0's first card
  const targetCard = aceCard ?? match.players[0].hand[0];
  const tunedMatch = { ...match, requiredRankIdx: targetCard.rankIdx };
  const afterPlay = playCards(tunedMatch, 0, [targetCard.id], 1000);
  const afterChallenge = callBluff(afterPlay, 2);

  assert.equal(afterChallenge.challengeReveal?.wasBluff, false);
  assert.equal(afterChallenge.challengeReveal?.loserSeat, 2);
  assert.equal(afterChallenge.players[2].hand.length, 14);
  assert.equal(afterChallenge.players[0].hand.length, 12);
  assert.equal(afterChallenge.players[2].stats.falseCalls, 1);
  assertCardInvariant(afterChallenge);
});

test('final move requires surviving challenge window: caught bluff continues match, truth wins', () => {
  const base = createMatch({
    modeId: 'classic',
    stakeMultiplier: 1,
    players: makeTestPlayers(2),
    rng: makeSeededRng(5),
  });
  const finalCard = { id: 'S-0', suit: 'S' as const, rankIdx: 0, rank: 'A' };
  const bluffFinal = { id: 'H-5', suit: 'H' as const, rankIdx: 5, rank: '6' };
  const fillerCards = createDeck().filter((c) => c.id !== finalCard.id && c.id !== bluffFinal.id);

  // Case A: Bluff final move caught -> match continues
  const stateA = {
    ...base,
    requiredRankIdx: 0,
    turnSeat: 0,
    pile: fillerCards.slice(0, 10),
    players: [
      { ...base.players[0], hand: [bluffFinal] },
      { ...base.players[1], hand: [finalCard, ...fillerCards.slice(10)] },
    ],
  };
  assertCardInvariant(stateA);
  const playedA = playCards(stateA, 0, [bluffFinal.id], 1000);
  assert.equal(playedA.phase, 'challenge_window');
  assert.equal(playedA.lastPlayPublic?.isFinalMove, true);
  assert.equal(playedA.challengeDeadline, 1000 + 5500);
  const revealedA = callBluff(playedA, 1);
  assert.equal(revealedA.winnerSeat, null);
  assert.equal(revealedA.players[0].hand.length, 11);
  const resumedA = finishChallengeReveal(revealedA);
  assert.equal(resumedA.phase, 'playing');

  // Case B: Truthful final move challenged -> mover wins immediately after reveal
  const stateB = {
    ...base,
    requiredRankIdx: 0,
    turnSeat: 0,
    pile: fillerCards.slice(0, 10),
    players: [
      { ...base.players[0], hand: [finalCard] },
      { ...base.players[1], hand: [bluffFinal, ...fillerCards.slice(10)] },
    ],
  };
  const playedB = playCards(stateB, 0, [finalCard.id], 1000);
  const revealedB = callBluff(playedB, 1);
  assert.equal(revealedB.winnerSeat, 0);
  const finishedB = finishChallengeReveal(revealedB);
  assert.equal(finishedB.phase, 'gameover');
  assert.equal(finishedB.winnerSeat, 0);
});

test('unchallenged final move ends game in victory and podium ranks everyone', () => {
  const base = createMatch({
    modeId: 'classic',
    stakeMultiplier: 1,
    players: makeTestPlayers(3),
    rng: makeSeededRng(9),
  });
  const finalCard = base.players[0].hand[0];
  const movedCards = base.players[0].hand.slice(1);
  const state = {
    ...base,
    requiredRankIdx: finalCard.rankIdx,
    players: [
      { ...base.players[0], hand: [finalCard] },
      { ...base.players[1], hand: [...base.players[1].hand, ...movedCards] },
      base.players[2],
    ],
  };
  const played = playCards(state, 0, [finalCard.id], 1000);
  const afterPass = passChallenge(passChallenge(played, 1), 2);
  const finished = resolveUnchallenged(afterPass);
  assert.equal(finished.phase, 'gameover');
  assert.equal(finished.winnerSeat, 0);

  const podium = buildPodium(finished);
  assert.equal(podium.length, 3);
  assert.equal(podium[0].rank, 1);
  assert.equal(podium[0].isWinner, true);
  assert.ok(podium[0].coinDelta > 0);
});

test('Fair AI always calls bluff on mathematical impossibility (ownOfRank + declaredCount > 4)', () => {
  const shouldCall = decideBotChallenge({
    ownHand: [
      { id: 'S-0', suit: 'S', rankIdx: 0, rank: 'A' },
      { id: 'H-0', suit: 'H', rankIdx: 0, rank: 'A' },
      { id: 'D-0', suit: 'D', rankIdx: 0, rank: 'A' },
    ],
    moverCardCountAfterPlay: 5,
    declaredRankIdx: 0,
    declaredCount: 2,
    isFinalMove: false,
    pileCount: 4,
    personality: getBotPersonality('leo'),
    revealedHistory: [],
    moverSeat: 0,
    rng: () => 0.99,
  });
  assert.equal(shouldCall, true);
});

test('Fair AI play always returns valid card IDs from its own hand', () => {
  const match = createMatch({
    modeId: 'classic',
    stakeMultiplier: 1,
    players: makeTestPlayers(4),
    rng: makeSeededRng(100),
  });
  const botHand = match.players[1].hand;
  const chosen = decideBotPlay({
    ownHand: botHand,
    requiredRankIdx: 4,
    pileCount: 0,
    turnNumber: 1,
    personality: getBotPersonality('richard'),
    rng: makeSeededRng(200),
  });
  assert.ok(chosen.length >= 1);
  const handSet = new Set(botHand.map((c) => c.id));
  for (const id of chosen) {
    assert.ok(handSet.has(id), `Bot chose card not in hand: ${id}`);
  }
});
