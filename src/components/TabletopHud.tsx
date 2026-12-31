import React, { useMemo, useState } from 'react';
import { getCardBackDataUrl } from '../game/cardTextures';
import { formatClock, getNextRankIdx, getPrevRankIdx, isPlayTruthful, sortHand } from '../game/engine';
import {
  FloatingSpeech,
  MatchState,
  Player,
  QUICK_CHAT_PHRASES,
  RANKS,
  THROWABLE_ITEMS,
  ThrowableId,
} from '../game/types';
import { CharacterAvatar } from './Avatars';
import {
  CameraIcon,
  ChatSmileIcon,
  CheckBadgeIcon,
  CrossBadgeIcon,
  GearIcon,
  RulesBookIcon,
  SortIcon,
  SoundIcon,
  ThrowableIcon,
} from './Icons';
import { PlayingCardView } from './PlayingCard';

interface TabletopHudProps {
  match: MatchState;
  viewerSeat: number;
  selectedCardIds: string[];
  elapsedMs: number;
  challengeTimeLeftMs: number;
  challengeWindowTotalMs: number;
  topDownView: boolean;
  soundEnabled: boolean;
  sortBy: 'rank' | 'suit';
  speeches: FloatingSpeech[];
  showPrivacyCurtain: boolean;
  privacyNextPlayerName: string;
  onToggleCard: (cardId: string) => void;
  onPlaySelected: () => void;
  onCallBluff: () => void;
  onLetPass: () => void;
  onToggleCamera: () => void;
  onToggleSound: () => void;
  onToggleSort: () => void;
  onOpenRules: () => void;
  onLeaveMatch: () => void;
  onSendQuickChat: (phrase: string) => void;
  onThrowItem: (targetSeat: number, item: ThrowableId) => void;
  onToggleMuteSeat: (seatIndex: number) => void;
  onDismissCurtain: () => void;
}

/** Normalized screen coordinates for opponents arrayed clockwise around the globe rim */
function getOpponentLayout(count: number): Array<{ left: string; top: string }> {
  // count = number of opponents (1..5)
  switch (count) {
    case 1:
      return [{ left: '50%', top: '16%' }];
    case 2:
      return [
        { left: '22%', top: '26%' },
        { left: '78%', top: '26%' },
      ];
    case 3:
      return [
        { left: '12%', top: '38%' },
        { left: '50%', top: '15%' },
        { left: '88%', top: '38%' },
      ];
    case 4:
      return [
        { left: '11%', top: '42%' },
        { left: '27%', top: '17%' },
        { left: '73%', top: '17%' },
        { left: '89%', top: '42%' },
      ];
    default:
      return [
        { left: '10%', top: '45%' },
        { left: '22%', top: '20%' },
        { left: '50%', top: '14%' },
        { left: '78%', top: '20%' },
        { left: '90%', top: '45%' },
      ];
  }
}

export const TabletopHud: React.FC<TabletopHudProps> = ({
  match,
  viewerSeat,
  selectedCardIds,
  elapsedMs,
  challengeTimeLeftMs,
  challengeWindowTotalMs,
  topDownView,
  soundEnabled,
  sortBy,
  speeches,
  showPrivacyCurtain,
  privacyNextPlayerName,
  onToggleCard,
  onPlaySelected,
  onCallBluff,
  onLetPass,
  onToggleCamera,
  onToggleSound,
  onToggleSort,
  onOpenRules,
  onLeaveMatch,
  onSendQuickChat,
  onThrowItem,
  onToggleMuteSeat,
  onDismissCurtain,
}) => {
  const [chatOpen, setChatOpen] = useState(false);
  const [gearOpen, setGearOpen] = useState(false);
  const [targetOpponentSeat, setTargetOpponentSeat] = useState<number | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  React.useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const viewportWidth = viewport.w;
  const viewportHeight = viewport.h;

  const backDataUrl = useMemo(() => getCardBackDataUrl(), []);
  const playerCount = match.players.length;
  const selfPlayer: Player = match.players[viewerSeat] ?? match.players[0];

  // Clockwise opponents starting left of viewer
  const opponents = useMemo(() => {
    const list: Player[] = [];
    for (let offset = 1; offset < playerCount; offset++) {
      list.push(match.players[(viewerSeat + offset) % playerCount]);
    }
    return list;
  }, [match.players, playerCount, viewerSeat]);

  const opponentCoords = getOpponentLayout(opponents.length);
  const sortedHand = useMemo(
    () => sortHand(selfPlayer.hand, sortBy),
    [selfPlayer.hand, sortBy],
  );

  const prevRank = RANKS[getPrevRankIdx(match.requiredRankIdx)];
  const activeRank = RANKS[match.requiredRankIdx];
  const nextRank = RANKS[getNextRankIdx(match.requiredRankIdx)];

  const isMyTurn = match.phase === 'playing' && match.turnSeat === viewerSeat;
  const selectedCards = useMemo(
    () => selfPlayer.hand.filter((c) => selectedCardIds.includes(c.id)),
    [selfPlayer.hand, selectedCardIds],
  );
  const isSelectedTruth = selectedCards.length > 0 && isPlayTruthful(selectedCards, match.requiredRankIdx);

  const inChallengeWindow = match.phase === 'challenge_window' && match.lastPlayPublic !== null;
  const canCallBluff =
    inChallengeWindow &&
    match.lastPlayPublic!.seatIndex !== viewerSeat &&
    !match.passedSeats.includes(viewerSeat);
  const challengeRatio =
    inChallengeWindow && challengeWindowTotalMs > 0
      ? Math.max(0, Math.min(1, challengeTimeLeftMs / challengeWindowTotalMs))
      : 0;

  const selfSpeech = speeches.find((s) => s.seatIndex === viewerSeat);
  const targetOpponent =
    targetOpponentSeat !== null ? match.players[targetOpponentSeat] ?? null : null;

  // Responsive card width & fan overlap across mini screens, portrait/landscape phones, laptops & TVs
  const isCompact = viewportWidth < 640;
  const isShortLandscape = viewportHeight <= 540;
  const isLargeScreen = viewportWidth >= 1600 && viewportHeight >= 860;
  const handCount = sortedHand.length;
  const cardWidth = isShortLandscape
    ? handCount > 14
      ? 48
      : 56
    : isCompact
      ? handCount > 14
        ? 54
        : 64
      : isLargeScreen
        ? handCount > 16
          ? 78
          : handCount > 11
            ? 92
            : 108
        : handCount > 16
          ? 68
          : handCount > 11
            ? 78
            : 88;
  const maxFanSpreadPx = isShortLandscape
    ? Math.max(160, viewportWidth - cardWidth - 260)
    : isCompact
      ? viewportWidth - cardWidth - 28
      : Math.min(viewportWidth - 260, isLargeScreen ? 1180 : 900);
  const stepPx =
    handCount <= 1
      ? 0
      : Math.min(cardWidth * 0.68, Math.max(18, maxFanSpreadPx / Math.max(1, handCount - 1)));
  const fanWidth = cardWidth + stepPx * Math.max(0, handCount - 1);
  const opponentAvatarSize = isShortLandscape ? 38 : isLargeScreen ? 62 : 52;
  const selfAvatarSize = isShortLandscape ? 42 : isLargeScreen ? 64 : 54;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* === TOP BAR (Minimal Floating Chrome) === */}
      <div className="flex items-start justify-between px-3 pt-3 sm:px-4 sm:pt-3.5 w-full">
        {/* Top-Left: Match Clock + Spatial Required Rank Stepper */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 pointer-events-auto">
          <div className="gloss-pill rounded-full px-3 py-1.5 flex items-center gap-2 min-h-[38px]">
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
              <circle cx="10" cy="10" r="8" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.8" />
              <path d="M10 5.5v4.8l3.2 2" fill="none" stroke="#0c4a6e" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span className="font-display font-bold text-white text-sm tabular-nums" data-testid="match-clock">
              {formatClock(elapsedMs)}
            </span>
          </div>

          <div
            className="gloss-pill rounded-full px-2 py-1 flex items-center gap-1.5"
            aria-label={`Required rank is ${activeRank}`}
            data-testid="rank-stepper"
          >
            <span className="font-display font-bold text-xs text-sky-200/80 px-1">{prevRank}</span>
            <span className="text-amber-300 font-bold text-xs">›</span>
            <span className="font-display font-bold text-base sm:text-lg text-amber-950 bg-gradient-to-b from-yellow-200 to-amber-400 border-2 border-white rounded-full min-w-[36px] h-[30px] px-2 flex items-center justify-center shadow">
              {activeRank}
            </span>
            <span className="text-amber-300 font-bold text-xs">›</span>
            <span className="font-display font-bold text-xs text-sky-200/80 px-1">{nextRank}</span>
          </div>

          <div className="gloss-pill rounded-full px-2.5 py-1 text-[11px] sm:text-xs font-display font-bold text-white tabular-nums">
            <span className="text-sky-200 mr-1">PILE</span>
            <span className="text-amber-300" data-testid="pile-count">{match.pile.length}</span>
          </div>
        </div>

        {/* Top-Right: Camera Toggle, Sound Toggle, Gear Menu */}
        <div className="flex items-center gap-2 pointer-events-auto relative">
          <button
            type="button"
            onClick={onToggleCamera}
            aria-label={topDownView ? 'Switch to 3/4 tabletop view' : 'Switch to top-down view'}
            className="arcade-btn gloss-pill w-11 h-11 rounded-full flex items-center justify-center"
          >
            <CameraIcon topDown={topDownView} size={22} />
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className="arcade-btn gloss-pill w-11 h-11 rounded-full flex items-center justify-center"
          >
            <SoundIcon muted={!soundEnabled} size={22} />
          </button>
          <button
            type="button"
            onClick={() => setGearOpen((v) => !v)}
            aria-label="Open table menu"
            aria-expanded={gearOpen}
            className="arcade-btn gloss-gold-btn w-11 h-11 rounded-full flex items-center justify-center"
          >
            <GearIcon size={22} />
          </button>

          {gearOpen && (
            <div
              className="animate-pop-in absolute right-0 top-13 w-48 gloss-sky-panel rounded-2xl p-2 flex flex-col gap-1.5 z-40"
              role="menu"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleSort();
                  setGearOpen(false);
                }}
                className="arcade-btn bg-white text-slate-900 rounded-xl px-3 py-2 font-display font-bold text-xs flex items-center gap-2 min-h-[40px]"
              >
                <SortIcon size={18} />
                <span>Sort: {sortBy === 'rank' ? 'By Suit' : 'By Rank'}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onOpenRules();
                  setGearOpen(false);
                }}
                className="arcade-btn bg-white text-slate-900 rounded-xl px-3 py-2 font-display font-bold text-xs flex items-center gap-2 min-h-[40px]"
              >
                <RulesBookIcon size={18} />
                <span>Rules</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setGearOpen(false);
                  onLeaveMatch();
                }}
                className="arcade-btn gloss-red-btn rounded-xl px-3 py-2 font-display font-bold text-xs min-h-[40px]"
              >
                Leave Match
              </button>
            </div>
          )}
        </div>
      </div>

      {/* === CLOCKWISE OPPONENT SEATS === */}
      {opponents.map((opp, idx) => {
        const coord = opponentCoords[idx];
        const isTurn = match.phase === 'playing' && match.turnSeat === opp.seatIndex;
        const speech = speeches.find((s) => s.seatIndex === opp.seatIndex && (!opp.muted || s.variant !== 'normal'));
        const fanCards = Math.min(5, Math.max(0, opp.hand.length));

        return (
          <div
            key={opp.id}
            style={{ left: coord.left, top: coord.top }}
            className="fixed -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-auto z-20"
          >
            {/* Active Speech / Play Callout Bubble */}
            {speech && (
              <div
                className={`animate-pop-in speech-bubble rounded-2xl px-3 py-1 mb-1.5 font-display font-bold text-xs sm:text-sm whitespace-nowrap relative ${
                  speech.variant === 'bluff' || speech.variant === 'caught'
                    ? 'bg-red-600 text-white border-white'
                    : speech.variant === 'truth'
                      ? 'bg-emerald-600 text-white border-white'
                      : ''
                }`}
              >
                {speech.text}
              </div>
            )}

            <button
              type="button"
              onClick={() => setTargetOpponentSeat(opp.seatIndex)}
              aria-label={`${opp.name}, ${opp.hand.length} cards. Tap to throw item or mute.`}
              className="arcade-btn relative flex flex-col items-center group"
            >
              {/* Active turn glowing golden halo */}
              {isTurn && (
                <div
                  className="absolute -inset-2 rounded-[20px] border-3 border-yellow-300"
                  style={{ boxShadow: '0 0 22px rgba(255, 224, 102, 0.95)' }}
                />
              )}

              {/* Avatar Frame */}
              <div
                className={`relative rounded-2xl overflow-hidden border-3 shadow-xl ${
                  isTurn ? 'border-yellow-300 scale-105' : 'border-white'
                }`}
              >
                <CharacterAvatar avatarKey={opp.avatarKey} size={opponentAvatarSize} />
                {opp.muted && (
                  <div className="absolute inset-0 bg-slate-900/55 flex items-center justify-center">
                    <SoundIcon muted size={22} />
                  </div>
                )}
              </div>

              {/* Name pill */}
              <div className="mt-1 px-2 py-0.5 rounded-full bg-slate-950/75 border border-white/60 text-white font-display font-bold text-[11px] leading-tight max-w-[92px] truncate">
                {opp.name}
              </div>

              {/* Perspective-angled miniature card-back fan + numeric count badge */}
              <div className="relative flex items-center justify-center mt-0.5 h-8 w-16">
                {Array.from({ length: fanCards }).map((_, ci) => {
                  const spread = (ci - (fanCards - 1) / 2) * 11;
                  return (
                    <img
                      key={ci}
                      src={backDataUrl}
                      alt=""
                      aria-hidden="true"
                      className="w-5 h-7 rounded-[3px] shadow border border-white/80 absolute"
                      style={{
                        transform: `translateX(${spread * 0.7}px) rotate(${spread * 1.4}deg)`,
                      }}
                    />
                  );
                })}
                <span className="relative z-10 -right-7 top-0 min-w-[24px] h-[24px] px-1 rounded-full bg-gradient-to-b from-amber-300 to-orange-500 border-2 border-white text-amber-950 font-display font-bold text-xs flex items-center justify-center shadow tabular-nums">
                  {opp.hand.length}
                </span>
              </div>
            </button>
          </div>
        );
      })}

      {/* === CENTER LAST PLAY / CHALLENGE REVEAL CALLOUT === */}
      {inChallengeWindow && match.lastPlayPublic && (
        <div className="fixed left-1/2 top-[43%] -translate-x-1/2 -translate-y-1/2 z-30 flex flex-col items-center pointer-events-none">
          <div className="animate-pop-in gloss-pill rounded-2xl px-4 py-2 text-center border-2 border-yellow-300">
            <div className="font-display font-bold text-xs uppercase tracking-wider text-amber-300">
              {match.lastPlayPublic.isFinalMove ? 'FINAL MOVE!' : `${match.lastPlayPublic.playerName} played`}
            </div>
            <div className="font-display font-bold text-2xl sm:text-3xl text-white leading-tight">
              {match.lastPlayPublic.count} × {match.lastPlayPublic.declaredRank}
            </div>
            <div className="w-40 h-2 bg-slate-950/60 rounded-full overflow-hidden mt-1.5 mx-auto border border-white/30">
              <div
                className="h-full bg-gradient-to-r from-red-500 via-amber-400 to-lime-400 transition-all duration-75"
                style={{ width: `${challengeRatio * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {match.phase === 'challenge_reveal' && match.challengeReveal && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/35 pointer-events-none px-4">
          <div className="animate-bluff-stamp mb-3">
            <div
              className={`px-7 py-2 rounded-full border-4 border-white shadow-2xl font-display font-bold text-3xl sm:text-5xl tracking-wide ${
                match.challengeReveal.wasBluff
                  ? 'bg-gradient-to-b from-red-500 to-red-800 text-amber-300'
                  : 'bg-gradient-to-b from-lime-400 to-green-700 text-white'
              }`}
            >
              {match.challengeReveal.wasBluff ? 'CAUGHT BLUFFING!' : 'PURE TRUTH!'}
            </div>
          </div>

          <div className="flex items-center justify-center gap-2.5 sm:gap-3.5 my-2">
            {match.challengeReveal.revealedCards.map((rc) => (
              <div key={rc.card.id} className="relative animate-pop-in">
                <PlayingCardView card={rc.card} width={82} />
                <div className="absolute -top-2.5 -right-2.5">
                  {rc.isMatch ? <CheckBadgeIcon size={28} /> : <CrossBadgeIcon size={28} />}
                </div>
              </div>
            ))}
          </div>

          <div className="gloss-pill rounded-2xl px-4 py-1.5 mt-2 text-center">
            <div className="font-display font-bold text-sm sm:text-base text-white">
              {match.challengeReveal.loserName} +{match.challengeReveal.pileTransferred}
              {match.challengeReveal.winnerSeat !== null && (
                <span className="text-lime-300 block mt-0.5">
                  {match.challengeReveal.moverName} WINS!
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* === PLAY SELECTED CARDS FLOATING ACTION (Above Hand) === */}
      {isMyTurn && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 pointer-events-auto ${
            isShortLandscape ? 'bottom-[120px]' : 'bottom-[228px] sm:bottom-[178px]'
          }`}
        >
          {selectedCards.length > 0 ? (
            <button
              type="button"
              onClick={onPlaySelected}
              className="animate-pop-in arcade-btn gloss-lime-btn rounded-full px-5 sm:px-6 py-2 sm:py-2.5 font-display font-bold text-sm sm:text-lg flex items-center gap-2 whitespace-nowrap min-h-[44px] sm:min-h-[48px]"
            >
              <span>
                Play {selectedCards.length} × {activeRank}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold border border-white ${
                  isSelectedTruth ? 'bg-emerald-800 text-lime-200' : 'bg-red-600 text-yellow-200'
                }`}
              >
                {isSelectedTruth ? 'TRUTH' : 'BLUFF'}
              </span>
            </button>
          ) : (
            <div className="gloss-pill rounded-full px-4 py-1 text-xs sm:text-sm font-display font-bold text-amber-200 whitespace-nowrap">
              Your Turn · <span className="text-white">{activeRank}</span>
            </div>
          )}
        </div>
      )}

      {/* === OVERSIZED FANNED PLAYER HAND (Zero Dark Box Behind It!) === */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 z-20 pointer-events-none flex items-end justify-center ${
          isShortLandscape ? 'bottom-2' : 'bottom-[106px] sm:bottom-3'
        }`}
        style={{ height: Math.round(cardWidth * 1.4) + 46, width: '100%' }}
        data-testid="player-hand"
      >
        <div className="relative pointer-events-none" style={{ width: fanWidth, height: Math.round(cardWidth * 1.4) + 40 }}>
          {sortedHand.map((card, i) => {
            const selected = selectedCardIds.includes(card.id);
            const matches = card.rankIdx === match.requiredRankIdx;
            const norm = handCount <= 1 ? 0 : (i / (handCount - 1)) * 2 - 1;
            const angleDeg = norm * Math.min(isCompact ? 10 : 18, handCount * (isCompact ? 0.9 : 1.4));
            const arcDropY = Math.abs(norm) * Math.abs(norm) * (isCompact ? 8 : 14);
            const leftPx = i * stepPx;

            return (
              <div
                key={card.id}
                className="pointer-events-auto absolute bottom-0 origin-bottom transition-transform duration-150 ease-out"
                style={{
                  left: leftPx,
                  zIndex: selected ? 40 : i + 1,
                  transform: `translateY(${selected ? -32 : arcDropY}px) rotate(${selected ? 0 : angleDeg}deg)`,
                }}
              >
                <PlayingCardView
                  card={card}
                  width={cardWidth}
                  selected={selected}
                  matchesRequired={isMyTurn && matches}
                  disabled={!isMyTurn}
                  onClick={() => onToggleCard(card.id)}
                  ariaLabel={`${card.rank} of ${card.suit}${matches ? ', matches required rank' : ''}`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* === BOTTOM-LEFT: Player Avatar + Quick Chat Button === */}
      <div className="fixed bottom-3 left-3 sm:bottom-4 sm:left-4 z-30 flex items-end gap-2 pointer-events-auto">
        <div className="relative">
          {selfSpeech && (
            <div className="animate-pop-in speech-bubble absolute bottom-[68px] left-0 rounded-2xl px-3 py-1 font-display font-bold text-xs sm:text-sm whitespace-nowrap">
              {selfSpeech.text}
            </div>
          )}
          <div className="rounded-2xl overflow-hidden border-3 border-white shadow-xl">
            <CharacterAvatar avatarKey={selfPlayer.avatarKey} size={selfAvatarSize} />
          </div>
          <div className="absolute -top-2 -right-2 min-w-[24px] h-[24px] px-1 rounded-full bg-amber-300 border-2 border-white text-amber-950 font-display font-bold text-xs flex items-center justify-center shadow tabular-nums">
            {selfPlayer.hand.length}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setChatOpen((o) => !o)}
          aria-label="Toggle quick chat"
          aria-expanded={chatOpen}
          className="arcade-btn gloss-pill h-12 px-3 rounded-2xl flex items-center gap-1.5"
        >
          <ChatSmileIcon size={24} />
          <span className="hidden sm:inline font-display font-bold text-xs text-white">Chat</span>
        </button>
      </div>

      {/* === LEFT-EDGE SLIDE-OUT QUICK CHAT DRAWER === */}
      {chatOpen && (
        <div
          className="animate-slide-left fixed left-3 bottom-[78px] w-[264px] gloss-sky-panel rounded-2xl p-3 z-40 pointer-events-auto"
          role="dialog"
          aria-label="Quick chat"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="font-display font-bold text-sm text-amber-200">Quick Chat</span>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              aria-label="Close quick chat"
              className="w-7 h-7 rounded-full bg-red-600 border border-white text-white font-bold text-sm flex items-center justify-center"
            >
              ×
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {QUICK_CHAT_PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => {
                  onSendQuickChat(phrase);
                  setChatOpen(false);
                }}
                className="arcade-btn bg-white text-sky-950 rounded-xl px-2 py-2 font-display font-bold text-[11px] leading-tight border border-sky-200 text-center min-h-[40px]"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* === BOTTOM-RIGHT: Iconic Tilted Red/Gold CALL BLUFF! Orb === */}
      <div className="fixed bottom-3 right-3 sm:bottom-4 sm:right-5 z-30 flex flex-col items-center gap-1.5 pointer-events-auto">
        {canCallBluff && (
          <button
            type="button"
            onClick={onLetPass}
            className="animate-pop-in arcade-btn gloss-pill rounded-full px-3.5 py-1 text-xs font-display font-bold text-white whitespace-nowrap min-h-[34px]"
          >
            Let Pass ›
          </button>
        )}

        <div className="relative">
          {canCallBluff && (
            <div className="orb-challenge-ring absolute -inset-2 rounded-full border-4 border-yellow-300 pointer-events-none" />
          )}
          <button
            type="button"
            onClick={onCallBluff}
            disabled={!canCallBluff}
            aria-label="Call Bluff"
            className={`arcade-btn bluff-orb relative rounded-full flex flex-col items-center justify-center -rotate-6 ${
              isShortLandscape
                ? 'w-[72px] h-[72px]'
                : isLargeScreen
                  ? 'w-[114px] h-[114px]'
                  : 'w-[84px] h-[84px] sm:w-[98px] sm:h-[98px]'
            } ${canCallBluff ? 'scale-105' : '!opacity-90'}`}
          >
            <span className="font-display font-bold text-[11px] sm:text-sm text-amber-200 leading-none tracking-wide">
              CALL
            </span>
            <span className="font-display font-bold text-base sm:text-xl text-white stroke-red leading-none mt-0.5">
              BLUFF!
            </span>
          </button>
        </div>
      </div>

      {/* === OPPONENT AVATAR-TAP THROWABLE POPUP === */}
      {targetOpponent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 pointer-events-auto p-4"
          onClick={() => setTargetOpponentSeat(null)}
        >
          <div
            className="animate-pop-in gloss-sky-panel rounded-[24px] p-4 w-full max-w-xs text-white"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={`Interact with ${targetOpponent.name}`}
          >
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="rounded-xl overflow-hidden border-2 border-white shrink-0">
                  <CharacterAvatar avatarKey={targetOpponent.avatarKey} size={46} />
                </div>
                <div className="min-w-0">
                  <div className="font-display font-bold text-base truncate">{targetOpponent.name}</div>
                  <div className="text-xs text-sky-100 tabular-nums">{targetOpponent.hand.length} cards left</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleMuteSeat(targetOpponent.seatIndex)}
                className="arcade-btn gloss-red-btn px-3 py-1.5 rounded-xl font-display font-bold text-xs min-h-[38px]"
              >
                {targetOpponent.muted ? 'Unmute' : 'Mute'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {THROWABLE_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onThrowItem(targetOpponent.seatIndex, item.id);
                    setTargetOpponentSeat(null);
                  }}
                  className="arcade-btn bg-white/95 rounded-2xl p-2 flex flex-col items-center gap-1 border-2 border-sky-200 text-slate-900 min-h-[68px]"
                >
                  <ThrowableIcon id={item.id} size={32} />
                  <span className="font-display font-bold text-[11px]">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* === PASS & PLAY PRIVACY CURTAIN === */}
      {showPrivacyCurtain && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-auto"
          style={{ background: 'linear-gradient(180deg, rgba(16,84,168,0.96) 0%, rgba(10,48,104,0.98) 100%)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Pass device curtain"
        >
          <div className="gloss-sky-panel rounded-[28px] p-6 max-w-sm w-full text-center text-white flex flex-col items-center gap-4">
            <img src={backDataUrl} alt="" className="w-16 h-22 rounded-lg shadow-xl border-2 border-white -rotate-6" />
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-amber-200">Pass the Device</div>
              <h2 className="font-display font-bold text-3xl mt-1">{privacyNextPlayerName}</h2>
              <p className="text-sm text-sky-100 mt-1">Tap when ready</p>
            </div>
            <button
              type="button"
              onClick={onDismissCurtain}
              className="arcade-btn gloss-lime-btn px-8 py-3 rounded-2xl font-display font-bold text-lg w-full min-h-[52px]"
            >
              Show My Hand
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
