import React, { useState } from 'react';
import {
  BOT_PERSONALITIES,
  GAME_MODES,
  GameModeId,
  ProfileState,
} from '../game/types';
import { isSupabaseConfigured, OnlineRoomPlayer } from '../lib/supabaseClient';
import { CharacterAvatar } from './Avatars';
import { BackArrowIcon, CoinIcon, CopyIcon } from './Icons';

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
  onKickPlayer?: (seatIndex: number) => void;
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
  onKickPlayer,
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

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const slots = Array.from({ length: effectiveSlotCount }, (_, idx) => {
    if (isLiveOnline) {
      const seated = onlinePlayers.find((p) => p.seat_index === idx);
      if (seated) {
        const isHostSeat = idx === 0;
        const isMe = onlineMySeat === idx;
        return {
          seatIndex: idx,
          label: seated.display_name || (isMe ? profile.username : `Player ${idx + 1}`),
          role: isHostSeat ? (isMe ? 'Host · You' : 'Host') : isMe ? 'You' : 'Ready',
          avatarKey: seated.avatar_key || 'ace',
          filled: true,
          canKick: isOnlineHost && !isHostSeat && !isCreatingRoom && Boolean(onKickPlayer),
        };
      }
      return {
        seatIndex: idx,
        label: isCreatingRoom ? 'Opening...' : 'Open',
        role: 'Waiting',
        avatarKey: 'ace' as const,
        filled: false,
        canKick: false,
      };
    }
    if (idx === 0) {
      return {
        seatIndex: idx,
        label: profile.username,
        role: 'Host',
        avatarKey: profile.avatarKey,
        filled: true,
        canKick: false,
      };
    }
    if (isFriends && friendsSubmode === 'passplay') {
      const botAvatars = ['maria', 'richard', 'justin', 'zara', 'leo'] as const;
      return {
        seatIndex: idx,
        label:
          fillWithBots && idx > 1
            ? BOT_PERSONALITIES[(idx - 1) % BOT_PERSONALITIES.length].name
            : `Player ${idx + 1}`,
        role: fillWithBots && idx > 1 ? 'Bot' : 'Local',
        avatarKey: botAvatars[(idx - 1) % botAvatars.length],
        filled: true,
        canKick: false,
      };
    }
    const bot = BOT_PERSONALITIES[(idx - 1) % BOT_PERSONALITIES.length];
    return {
      seatIndex: idx,
      label: isMatching || fillWithBots ? bot.name : 'Open',
      role: isMatching || fillWithBots ? bot.title : 'Waiting',
      avatarKey: bot.avatarKey,
      filled: isMatching || fillWithBots,
      canKick: false,
    };
  });

  const effectiveStake = mode.isFree ? 0 : mode.baseStake * stakeMultiplier;
  const onlineDisabled =
    isLiveOnline && (!isOnlineHost || onlinePlayers.length < 2 || isStartingOnline);

  return (
    <div className="fixed inset-0 z-10 flex flex-col px-2.5 py-2 sm:px-5 sm:py-4 overflow-y-auto">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-2.5 w-full max-w-5xl 2xl:max-w-6xl mx-auto shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to lobby"
            className="arcade-btn gloss-gold-btn w-10 h-10 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shrink-0"
          >
            <BackArrowIcon size={22} />
          </button>
          <h1 className="font-display font-bold text-xl sm:text-3xl text-white stroke-title leading-none">
            {mode.title}
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenRules}
          aria-label="Open rules"
          className="arcade-btn w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b from-lime-300 to-green-600 border-3 border-white shadow-lg flex items-center justify-center font-display font-bold text-lg sm:text-xl text-white shrink-0"
        >
          ?
        </button>
      </header>

      {/* Main Responsive Panel (single column portrait, clean 2-col landscape/laptop/TV) */}
      <main className="w-full max-w-3xl lg:max-w-5xl 2xl:max-w-6xl mx-auto my-auto py-2 sm:py-3">
        <div
          className={`gloss-sky-panel rounded-[24px] sm:rounded-[28px] p-3.5 sm:p-5 lg:p-6 [@media(max-height:540px)]:p-3 ${
            isFriends
              ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] [@media(min-width:640px)_and_(max-height:540px)]:grid-cols-2 gap-3.5 sm:gap-5'
              : 'flex flex-col gap-4'
          }`}
        >
          {/* Controls Column */}
          <div className="flex flex-col gap-3 min-w-0 justify-between">
            {isFriends ? (
              <>
                {/* Mode Switch */}
                <div className="flex items-center gap-1.5 bg-sky-950/35 p-1 rounded-2xl border border-white/30">
                  <button
                    type="button"
                    onClick={() => onChangeFriendsSubmode('passplay')}
                    className={`arcade-btn flex-1 py-2 px-3 rounded-xl font-display font-bold text-xs sm:text-sm whitespace-nowrap ${
                      friendsSubmode === 'passplay'
                        ? 'bg-white text-sky-900 shadow-md'
                        : 'text-white/90 hover:bg-white/10'
                    }`}
                  >
                    Pass &amp; Play
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeFriendsSubmode('online')}
                    className={`arcade-btn flex-1 py-2 px-3 rounded-xl font-display font-bold text-xs sm:text-sm whitespace-nowrap ${
                      friendsSubmode === 'online'
                        ? 'bg-white text-sky-900 shadow-md'
                        : 'text-white/90 hover:bg-white/10'
                    }`}
                  >
                    Online
                  </button>
                </div>

                {/* Room Code + Join */}
                {friendsSubmode === 'online' && (
                  <div className="bg-sky-950/30 rounded-2xl p-3 border border-white/35 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-sky-100">
                          {isCreatingRoom ? 'Creating...' : 'Room Code'}
                        </div>
                        <div className="font-display font-bold text-2xl sm:text-3xl tracking-[0.18em] text-amber-300 tabular-nums leading-tight">
                          {isCreatingRoom ? '------' : roomCode || '------'}
                        </div>
                      </div>
                      {roomCode && !isCreatingRoom ? (
                        <button
                          type="button"
                          onClick={handleCopy}
                          className="arcade-btn bg-white text-sky-950 font-display font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 border-2 border-sky-200 min-h-[40px] shrink-0"
                        >
                          <CopyIcon size={15} />
                          <span>{copied ? 'Copied' : 'Copy'}</span>
                        </button>
                      ) : (
                        !isCreatingRoom && onRetryCreateRoom && (
                          <button
                            type="button"
                            onClick={onRetryCreateRoom}
                            className="arcade-btn gloss-gold-btn font-display font-bold text-xs px-3 py-2 rounded-xl min-h-[40px] shrink-0"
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
                      className="flex items-center gap-2 w-full"
                    >
                      <label htmlFor="join-code" className="sr-only">
                        Room code
                      </label>
                      <input
                        id="join-code"
                        value={joinInputCode}
                        onChange={(e) => onChangeJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                        placeholder="CODE"
                        maxLength={6}
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white text-slate-900 font-display font-bold text-sm tracking-widest uppercase border-2 border-sky-200 focus:outline-none focus:ring-2 focus:ring-yellow-300"
                      />
                      <button
                        type="submit"
                        className="arcade-btn gloss-gold-btn px-4 py-2 rounded-xl font-display font-bold text-sm min-h-[40px] shrink-0"
                      >
                        Join
                      </button>
                    </form>
                  </div>
                )}

                {roomError && (
                  <div className="bg-red-600/90 border border-white rounded-xl px-3 py-2 text-white text-xs font-bold">
                    {roomError}
                  </div>
                )}

                {/* Player Count + Status/Bot Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-display font-bold text-xs sm:text-sm text-white">Players</span>
                    <div className="flex items-center gap-1">
                      {[2, 3, 4, 5, 6].map((n) => {
                        const locked = isLiveOnline && !isOnlineHost;
                        return (
                          <button
                            key={n}
                            type="button"
                            disabled={locked}
                            onClick={() => onChangePlayerCount(n)}
                            className={`arcade-btn w-9 h-9 sm:w-10 sm:h-10 rounded-xl font-display font-bold text-sm border-2 ${
                              effectiveSlotCount === n
                                ? 'bg-yellow-300 border-white text-amber-950 shadow-md'
                                : 'bg-sky-900/45 border-white/40 text-white'
                            } ${locked ? 'opacity-60 cursor-not-allowed' : ''}`}
                          >
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {isLiveOnline ? (
                    <div className="px-3 py-1.5 rounded-xl border border-white/40 bg-sky-950/35 text-sky-50 font-display font-bold text-xs min-h-[38px] flex items-center tabular-nums">
                      {onlinePlayers.length}/{effectiveSlotCount}{' '}
                      {onlinePlayers.length < 2 ? 'Joined' : 'Ready'}
                    </div>
                  ) : (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={fillWithBots}
                      onClick={onToggleFillBots}
                      className={`arcade-btn px-3 py-1.5 rounded-xl border-2 font-display font-bold text-xs min-h-[38px] ${
                        fillWithBots
                          ? 'bg-lime-500 border-white text-white'
                          : 'bg-sky-950/40 border-white/45 text-sky-100'
                      }`}
                    >
                      {fillWithBots ? 'Bots: ON' : 'Bots: OFF'}
                    </button>
                  )}
                </div>
              </>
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
                      className={`arcade-btn rounded-2xl p-2.5 sm:p-3 border-3 flex flex-col items-center gap-1 ${
                        active
                          ? 'bg-gradient-to-b from-yellow-200 to-amber-400 border-white text-amber-950 shadow-lg'
                          : 'bg-sky-900/45 border-white/50 text-white'
                      }`}
                    >
                      <span className="font-display font-bold text-xl sm:text-3xl leading-none">
                        ×{mult}
                      </span>
                      <div className="flex items-center gap-1 mt-0.5 text-xs sm:text-sm font-bold tabular-nums">
                        <CoinIcon size={15} />
                        <span>{cost.toLocaleString()}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Slots + Start Action Column */}
          <div className="flex flex-col justify-between gap-3 min-w-0">
            <div
              className={`grid gap-2 sm:gap-2.5 ${
                effectiveSlotCount === 2
                  ? 'grid-cols-2'
                  : effectiveSlotCount <= 4
                    ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-2'
                    : 'grid-cols-3 sm:grid-cols-6 lg:grid-cols-3'
              }`}
            >
              {slots.map((slot) => (
                <div
                  key={slot.seatIndex}
                  className={`relative rounded-2xl p-2 sm:p-2.5 border-2 flex flex-col items-center text-center gap-1 ${
                    slot.filled
                      ? 'bg-white/95 border-white shadow-md'
                      : 'bg-teal-900/45 border-teal-200/50 border-dashed'
                  }`}
                >
                  {slot.canKick && onKickPlayer && (
                    <button
                      type="button"
                      onClick={() => onKickPlayer(slot.seatIndex)}
                      aria-label={`Remove ${slot.label}`}
                      title={`Remove ${slot.label}`}
                      className="arcade-btn absolute -top-2 -right-2 w-7 h-7 rounded-full bg-red-600 border-2 border-white text-white font-display font-bold text-sm leading-none flex items-center justify-center shadow-md z-10"
                    >
                      ×
                    </button>
                  )}

                  {slot.filled ? (
                    <div className="rounded-xl overflow-hidden border-2 border-sky-200 shadow-sm">
                      <CharacterAvatar avatarKey={slot.avatarKey} size={46} />
                    </div>
                  ) : (
                    <div className="w-[46px] h-[46px] rounded-xl bg-teal-700/60 border-2 border-teal-200/40 flex items-center justify-center text-teal-100 font-display font-bold text-lg">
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

            <div className="flex items-center justify-center pt-1">
              {isFriends ? (
                <button
                  type="button"
                  onClick={onStartMatch}
                  data-start="true"
                  disabled={onlineDisabled}
                  className={`arcade-btn px-8 py-3 rounded-2xl font-display font-bold text-lg sm:text-xl tracking-wide w-full sm:min-w-[210px] min-h-[50px] ${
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
                          ? 'Waiting (2+)'
                          : 'Start Match'
                    : 'Start Match'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onQuickStart}
                  data-start="true"
                  disabled={isMatching}
                  className="arcade-btn gloss-gold-btn px-10 py-3 rounded-2xl font-display font-bold text-lg sm:text-xl tracking-wide min-w-[220px] min-h-[52px] flex items-center justify-center gap-2"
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
          </div>
        </div>
      </main>
    </div>
  );
};
