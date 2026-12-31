import React, { useEffect, useState } from 'react';
import {
  BOT_PERSONALITIES,
  GAME_MODES,
  GameModeId,
  ProfileState,
  STRATEGY_TIPS,
} from '../game/types';
import { isSupabaseConfigured, OnlineRoomPlayer } from '../lib/supabaseClient';
import { CharacterAvatar } from './Avatars';
import { BackArrowIcon, CoinIcon, CopyIcon, ShieldLockIcon } from './Icons';

export type FriendsPlaySubmode = 'passplay' | 'online';

interface RoomScreenProps {
  modeId: GameModeId;
  profile: ProfileState;
  roomCode: string;
  stakeMultiplier: number;
  playerCount: number;
  fillWithBots: boolean;
  friendsSubmode: FriendsPlaySubmode;
  isMatching: boolean;
  joinInputCode: string;
  roomError: string | null;
  onlinePlayers?: OnlineRoomPlayer[];
  isOnlineHost?: boolean;
  isCreatingRoom?: boolean;
  isStartingOnline?: boolean;
  onlineMaxPlayers?: number;
  onlineMySeat?: number | null;
  onRetryCreateRoom?: () => void;
  onChangeStake: (mult: number) => void;
  onChangePlayerCount: (count: number) => void;
  onToggleFillBots: () => void;
  onChangeFriendsSubmode: (sub: FriendsPlaySubmode) => void;
  onChangeJoinCode: (code: string) => void;
  onJoinCodeSubmit: () => void;
  onBack: () => void;
  onOpenRules: () => void;
  onStartMatch: () => void;
  onQuickStart: () => void;
}

export const RoomScreen: React.FC<RoomScreenProps> = ({
  modeId,
  profile,
  roomCode,
  stakeMultiplier,
  playerCount,
  fillWithBots,
  friendsSubmode,
  isMatching,
  joinInputCode,
  roomError,
  onlinePlayers = [],
  isOnlineHost = true,
  isCreatingRoom = false,
  isStartingOnline = false,
  onlineMaxPlayers,
  onlineMySeat = null,
  onRetryCreateRoom,
  onChangeStake,
  onChangePlayerCount,
  onToggleFillBots,
  onChangeFriendsSubmode,
  onChangeJoinCode,
  onJoinCodeSubmit,
  onBack,
  onOpenRules,
  onStartMatch,
  onQuickStart,
}) => {
  const mode = GAME_MODES.find((m) => m.id === modeId) ?? GAME_MODES[0];
  const isFriends = modeId === 'friends';
  const isLiveOnline = isFriends && friendsSubmode === 'online' && isSupabaseConfigured;
  const effectiveSlotCount = isLiveOnline ? (onlineMaxPlayers ?? playerCount) : playerCount;
  const [copied, setCopied] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % STRATEGY_TIPS.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  // Build visible seat slots
  const slots = Array.from({ length: effectiveSlotCount }, (_, idx) => {
    if (isLiveOnline) {
      const seated = onlinePlayers.find((p) => p.seat_index === idx);
      if (seated) {
        const isHostSeat = idx === 0;
        const isMe = onlineMySeat === idx;
        return {
          label: seated.display_name || (isMe ? profile.username : `Player ${idx + 1}`),
          role: isHostSeat ? (isMe ? 'Host · You' : 'Host') : isMe ? 'You · Ready' : seated.is_bot ? 'Bot Fill' : 'Ready',
          avatarKey: seated.avatar_key || 'ace',
          filled: true,
          isBot: seated.is_bot,
        };
      }
      return {
        label: isCreatingRoom ? 'Opening...' : 'Waiting...',
        role: 'Open Seat',
        avatarKey: 'ace' as const,
        filled: false,
        isBot: false,
      };
    }
    if (idx === 0) {
      return {
        label: profile.username,
        role: 'Host',
        avatarKey: profile.avatarKey,
        filled: true,
        isBot: false,
      };
    }
    if (isFriends && friendsSubmode === 'passplay') {
      const botAvatars = ['maria', 'richard', 'justin', 'zara', 'leo'] as const;
      return {
        label: fillWithBots && idx > 1 ? BOT_PERSONALITIES[(idx - 1) % BOT_PERSONALITIES.length].name : `Player ${idx + 1}`,
        role: fillWithBots && idx > 1 ? 'AI Bot' : 'Local Seat',
        avatarKey: botAvatars[(idx - 1) % botAvatars.length],
        filled: true,
        isBot: fillWithBots && idx > 1,
      };
    }
    if (isMatching || (fillWithBots && !isFriends)) {
      const bot = BOT_PERSONALITIES[(idx - 1) % BOT_PERSONALITIES.length];
      return {
        label: bot.name,
        role: bot.title,
        avatarKey: bot.avatarKey,
        filled: true,
        isBot: true,
      };
    }
    return {
      label: fillWithBots ? BOT_PERSONALITIES[(idx - 1) % BOT_PERSONALITIES.length].name : 'Waiting...',
      role: fillWithBots ? 'Bot Fill' : 'Open Seat',
      avatarKey: BOT_PERSONALITIES[(idx - 1) % BOT_PERSONALITIES.length].avatarKey,
      filled: fillWithBots,
      isBot: fillWithBots,
    };
  });

  const effectiveStake = mode.isFree ? 0 : mode.baseStake * stakeMultiplier;

  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-between px-3 py-3 sm:px-6 sm:py-5 overflow-y-auto">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-3 w-full max-w-4xl mx-auto shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to lobby"
            className="arcade-btn gloss-gold-btn w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
          >
            <BackArrowIcon size={24} />
          </button>
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-white stroke-title leading-none">
              {mode.title}
            </h1>
            <p className="text-xs sm:text-sm font-bold text-sky-100 mt-1 drop-shadow">
              {mode.subtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenRules}
          aria-label="Open game rules"
          className="arcade-btn w-11 h-11 rounded-full bg-gradient-to-b from-lime-300 to-green-600 border-3 border-white shadow-lg flex items-center justify-center font-display font-bold text-xl text-white shrink-0"
        >
          ?
        </button>
      </header>

      {/* Main Sky-Blue Arcade Panel */}
      <main className="w-full max-w-3xl mx-auto my-4 gloss-sky-panel rounded-[26px] p-4 sm:p-6 flex flex-col gap-4">
        {/* Friends Submode Toggle OR Stake Multipliers */}
        {isFriends ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-center gap-2 bg-sky-950/35 p-1.5 rounded-2xl border border-white/30">
              <button
                type="button"
                onClick={() => onChangeFriendsSubmode('passplay')}
                className={`arcade-btn flex-1 py-2.5 px-3 rounded-xl font-display font-bold text-sm sm:text-base whitespace-nowrap ${
                  friendsSubmode === 'passplay'
                    ? 'bg-white text-sky-900 shadow-md'
                    : 'text-white/90 hover:bg-white/10'
                }`}
              >
                Local Pass &amp; Play
              </button>
              <button
                type="button"
                onClick={() => onChangeFriendsSubmode('online')}
                className={`arcade-btn flex-1 py-2.5 px-3 rounded-xl font-display font-bold text-sm sm:text-base whitespace-nowrap ${
                  friendsSubmode === 'online'
                    ? 'bg-white text-sky-900 shadow-md'
                    : 'text-white/90 hover:bg-white/10'
                }`}
              >
                Online Room Code
              </button>
            </div>

            {friendsSubmode === 'online' && (
              <div className="bg-sky-950/30 rounded-2xl p-3.5 border border-white/35 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center justify-between sm:justify-start gap-3 w-full sm:w-auto">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-sky-100">
                      {isCreatingRoom ? 'Creating Online Room' : 'Share Room Code'}
                    </div>
                    <div className="font-display font-bold text-2xl sm:text-3xl tracking-[0.2em] text-amber-300 tabular-nums">
                      {isCreatingRoom ? '------' : roomCode || '------'}
                    </div>
                  </div>
                  {roomCode && !isCreatingRoom ? (
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="arcade-btn bg-white text-sky-950 font-display font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 border-2 border-sky-200 min-h-[42px] shrink-0"
                    >
                      <CopyIcon size={16} />
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  ) : (
                    !isCreatingRoom && onRetryCreateRoom && (
                      <button
                        type="button"
                        onClick={onRetryCreateRoom}
                        className="arcade-btn gloss-gold-btn font-display font-bold text-xs px-3.5 py-2 rounded-xl min-h-[42px] shrink-0"
                      >
                        Create Room
                      </button>
                    )
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onJoinCodeSubmit();
                  }}
                  className="flex items-center gap-2 w-full sm:w-auto"
                >
                  <label htmlFor="join-code" className="sr-only">
                    Join room code
                  </label>
                  <input
                    id="join-code"
                    value={joinInputCode}
                    onChange={(e) => onChangeJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                    placeholder="ENTER CODE"
                    maxLength={6}
                    className="flex-1 min-w-0 sm:w-36 px-3 py-2 rounded-xl bg-white text-slate-900 font-display font-bold text-sm tracking-widest uppercase border-2 border-sky-200 focus:outline-none focus:ring-2 focus:ring-yellow-300"
                  />
                  <button
                    type="submit"
                    className="arcade-btn gloss-gold-btn px-4 py-2 rounded-xl font-display font-bold text-sm min-h-[42px] shrink-0"
                  >
                    Join
                  </button>
                </form>
              </div>
            )}

            {friendsSubmode === 'online' && !isSupabaseConfigured && (
              <div className="bg-amber-950/35 border border-amber-200/60 rounded-xl px-3.5 py-2 flex items-start gap-2.5 text-amber-50 text-xs">
                <ShieldLockIcon size={18} className="shrink-0 mt-0.5" />
                <span>
                  Offline demo mode active. To sync live rooms over Supabase Free Tier, apply{' '}
                  <code className="font-mono bg-black/25 px-1 rounded">supabase/schema.sql</code> and add{' '}
                  <code className="font-mono bg-black/25 px-1 rounded">VITE_SUPABASE_URL</code> +{' '}
                  <code className="font-mono bg-black/25 px-1 rounded">VITE_SUPABASE_ANON_KEY</code>.
                </span>
              </div>
            )}

            {roomError && (
              <div className="bg-red-600/90 border border-white rounded-xl px-3.5 py-2 text-white text-xs font-bold">
                {roomError}
              </div>
            )}

            {/* Player count selector + Bot backfill toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-sm text-white">Players</span>
                <div className="flex items-center gap-1.5">
                  {[2, 3, 4, 5, 6].map((n) => {
                    const locked = isLiveOnline && !isOnlineHost;
                    return (
                      <button
                        key={n}
                        type="button"
                        disabled={locked}
                        onClick={() => onChangePlayerCount(n)}
                        className={`arcade-btn w-10 h-10 rounded-xl font-display font-bold text-sm border-2 ${
                          effectiveSlotCount === n
                            ? 'bg-yellow-300 border-white text-amber-950 shadow-md'
                            : 'bg-sky-900/45 border-white/40 text-white'
                        } ${locked ? 'opacity-65 cursor-not-allowed' : ''}`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>

              {isLiveOnline ? (
                <div className="w-full sm:w-auto justify-center px-3.5 py-2 rounded-xl border border-white/40 bg-sky-950/35 text-sky-50 font-display font-bold text-xs sm:text-sm min-h-[42px] flex items-center">
                  {onlinePlayers.length < 2
                    ? `${onlinePlayers.length}/${effectiveSlotCount} Joined · Need 2+`
                    : `${onlinePlayers.length}/${effectiveSlotCount} Ready`}
                </div>
              ) : (
                <button
                  type="button"
                  role="switch"
                  aria-checked={fillWithBots}
                  onClick={onToggleFillBots}
                  className={`arcade-btn px-3.5 py-2 rounded-xl border-2 font-display font-bold text-xs sm:text-sm flex items-center gap-2 min-h-[42px] ${
                    fillWithBots
                      ? 'bg-lime-500 border-white text-white'
                      : 'bg-sky-950/40 border-white/45 text-sky-100'
                  }`}
                >
                  <span>{fillWithBots ? 'AI Bots: ON' : 'AI Bots: OFF'}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
            {[1, 4, 8].map((mult) => {
              const active = stakeMultiplier === mult;
              const cost = mode.baseStake * mult;
              return (
                <button
                  key={mult}
                  type="button"
                  onClick={() => onChangeStake(mult)}
                  className={`arcade-btn rounded-2xl p-3 border-3 flex flex-col items-center gap-1 ${
                    active
                      ? 'bg-gradient-to-b from-yellow-200 to-amber-400 border-white text-amber-950 shadow-lg'
                      : 'bg-sky-900/45 border-white/50 text-white'
                  }`}
                >
                  <span className="font-display font-bold text-2xl sm:text-3xl leading-none">
                    ×{mult}
                  </span>
                  <div className="flex items-center gap-1 mt-1 text-xs sm:text-sm font-bold tabular-nums">
                    <CoinIcon size={16} />
                    <span>{cost.toLocaleString()}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Rounded-Square Player Slots */}
        <div
          className={`grid gap-2.5 sm:gap-3 ${
            effectiveSlotCount <= 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3 sm:grid-cols-6'
          }`}
        >
          {slots.map((slot, idx) => (
            <div
              key={idx}
              className={`rounded-2xl p-2.5 border-2 flex flex-col items-center text-center gap-1.5 ${
                slot.filled
                  ? 'bg-white/95 border-white shadow-md'
                  : 'bg-teal-900/45 border-teal-200/50 border-dashed'
              }`}
            >
              {slot.filled ? (
                <div className="rounded-xl overflow-hidden border-2 border-sky-200 shadow-sm">
                  <CharacterAvatar avatarKey={slot.avatarKey} size={52} />
                </div>
              ) : (
                <div className="w-[52px] h-[52px] rounded-xl bg-teal-700/60 border-2 border-teal-200/40 flex items-center justify-center text-teal-100 font-display font-bold text-xl">
                  ?
                </div>
              )}
              <div
                className={`font-display font-bold text-xs sm:text-sm truncate max-w-full ${
                  slot.filled ? 'text-slate-900' : 'text-teal-100'
                }`}
              >
                {slot.label}
              </div>
              <div
                className={`text-[10px] font-bold uppercase tracking-wide ${
                  slot.filled ? 'text-sky-700' : 'text-teal-200/80'
                }`}
              >
                {slot.role}
              </div>
            </div>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {isFriends ? (
            (() => {
              const onlineDisabled =
                isLiveOnline && (!isOnlineHost || onlinePlayers.length < 2 || isStartingOnline);
              return (
                <button
                  type="button"
                  onClick={onStartMatch}
                  data-start="true"
                  disabled={onlineDisabled}
                  className={`arcade-btn px-10 py-3.5 rounded-2xl font-display font-bold text-xl tracking-wide min-w-[210px] min-h-[54px] ${
                    onlineDisabled
                      ? 'bg-sky-900/65 border-2 border-white/45 text-sky-50 cursor-not-allowed shadow-none'
                      : 'gloss-lime-btn'
                  }`}
                >
                  {isLiveOnline
                    ? isStartingOnline
                      ? 'Starting...'
                      : !isOnlineHost
                        ? 'Waiting for Host'
                        : onlinePlayers.length < 2
                          ? 'Need 2+ Players'
                          : 'Start Online Match'
                    : 'Start Match'}
                </button>
              );
            })()
          ) : (
            <button
              type="button"
              onClick={onQuickStart}
              data-start="true"
              disabled={isMatching}
              className="arcade-btn gloss-gold-btn px-10 py-3.5 rounded-2xl font-display font-bold text-xl tracking-wide min-w-[220px] min-h-[54px] flex items-center justify-center gap-2"
            >
              {isMatching ? (
                <span>Matching...</span>
              ) : (
                <>
                  <span>Quick Start</span>
                  {effectiveStake > 0 && (
                    <span className="text-sm opacity-80 tabular-nums">({effectiveStake})</span>
                  )}
                </>
              )}
            </button>
          )}
        </div>
      </main>

      {/* Bottom Translucent Navy Strategy Tip Bar */}
      <footer className="w-full max-w-2xl mx-auto shrink-0">
        <div className="gloss-pill rounded-2xl px-4 py-2.5 text-center text-sky-50 text-xs sm:text-sm font-semibold leading-snug">
          <span className="text-amber-300 font-display font-bold mr-1.5">TIP:</span>
          {STRATEGY_TIPS[tipIndex]}
        </div>
      </footer>
    </div>
  );
};
