import React, { useEffect, useState } from 'react';
import { PodiumEntry } from '../game/engine';
import { CharacterAvatar } from './Avatars';
import { CoinIcon, CrownBadgeIcon, HeartIcon } from './Icons';

interface ResultsModalProps {
  podium: PodiumEntry[];
  viewerSeat: number;
  likedPlayerIds: string[];
  friendNames: string[];
  onToggleLike: (playerId: string) => void;
  onAddFriend: (name: string) => void;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
}

export const ResultsModal: React.FC<ResultsModalProps> = ({
  podium,
  viewerSeat,
  likedPlayerIds,
  friendNames,
  onToggleLike,
  onAddFriend,
  onPlayAgain,
  onBackToLobby,
}) => {
  const [showSplash, setShowSplash] = useState(true);
  const winner = podium[0];
  const selfWon = winner?.player.seatIndex === viewerSeat;

  useEffect(() => {
    const id = window.setTimeout(() => setShowSplash(false), 1850);
    return () => window.clearTimeout(id);
  }, []);

  if (showSplash && winner) {
    return (
      <button
        type="button"
        onClick={() => setShowSplash(false)}
        aria-label="Skip victory splash"
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/55 cursor-pointer border-0"
      >
        <div className="animate-win-glow flex flex-col items-center gap-3">
          <div className="rounded-3xl overflow-hidden border-4 border-yellow-300 shadow-2xl">
            <CharacterAvatar avatarKey={winner.player.avatarKey} size={96} />
          </div>
          <div
            className="px-10 py-3 rounded-full border-4 border-white shadow-2xl -rotate-3"
            style={{
              background: selfWon
                ? 'linear-gradient(180deg, #a6f759 0%, #2fc424 55%, #127d10 100%)'
                : 'linear-gradient(180deg, #ffd84d 0%, #f59e0b 60%, #b45309 100%)',
            }}
          >
            <span className="font-display font-bold text-5xl sm:text-6xl text-white stroke-title tracking-wide">
              {selfWon ? 'WIN!' : `${winner.player.name.toUpperCase()} WINS!`}
            </span>
          </div>
          <span className="text-xs font-display font-bold text-white/85 uppercase tracking-widest mt-2">
            Tap to Skip
          </span>
        </div>
      </button>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55"
      role="dialog"
      aria-modal="true"
      aria-label="Match results"
    >
      <div className="animate-pop-in relative w-full max-w-xl gloss-sky-panel rounded-[28px] pt-10 pb-5 px-4 sm:px-6 text-white max-h-[90vh] flex flex-col">
        {/* Pink-Red Glossy WONDERFUL! Ribbon */}
        <div className="absolute -top-6 left-1/2 -translate-x-1/2">
          <div
            className="px-8 py-2 rounded-full border-4 border-white shadow-xl -rotate-2 whitespace-nowrap"
            style={{
              background: 'linear-gradient(180deg, #ff5d8f 0%, #e11d48 58%, #9f1239 100%)',
            }}
          >
            <span className="font-display font-bold text-2xl sm:text-3xl text-amber-200 stroke-red tracking-wide">
              {selfWon ? 'WONDERFUL!' : `${winner?.player.name ?? 'MATCH'} WINS!`}
            </span>
          </div>
        </div>

        {/* Podium Rows */}
        <div className="overflow-y-auto space-y-2.5 my-3 pr-1">
          {podium.map((entry) => {
            const isSelf = entry.player.seatIndex === viewerSeat;
            const liked = likedPlayerIds.includes(entry.player.id);
            const isFriend = friendNames.includes(entry.player.name);

            return (
              <div
                key={entry.player.id}
                className={`rounded-2xl px-3 py-2.5 border-2 flex items-center justify-between gap-2 ${
                  entry.isWinner
                    ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-300 border-white text-slate-900 shadow-lg'
                    : isSelf
                      ? 'bg-white text-slate-900 border-sky-200'
                      : 'bg-sky-950/40 text-white border-white/30'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {entry.rank <= 3 ? (
                    <CrownBadgeIcon rank={entry.rank as 1 | 2 | 3} size={32} />
                  ) : (
                    <div className="w-8 text-center font-display font-bold text-lg tabular-nums">
                      {entry.rank}
                    </div>
                  )}
                  <div className="rounded-xl overflow-hidden border-2 border-white shrink-0">
                    <CharacterAvatar avatarKey={entry.player.avatarKey} size={42} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm sm:text-base truncate">
                      {entry.player.name} {isSelf ? '(You)' : ''}
                    </div>
                    <div
                      className={`text-[11px] font-semibold tabular-nums ${
                        entry.isWinner || isSelf ? 'text-slate-700' : 'text-sky-100'
                      }`}
                    >
                      {entry.player.cardCount} left · {entry.player.stats.bluffsSurvived} bluffs ·{' '}
                      {entry.player.stats.bluffsCaught} caught
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div
                    className={`flex items-center gap-1 font-display font-bold text-sm tabular-nums ${
                      entry.coinDelta >= 0
                        ? entry.isWinner || isSelf
                          ? 'text-green-700'
                          : 'text-lime-300'
                        : entry.isWinner || isSelf
                          ? 'text-red-700'
                          : 'text-red-300'
                    }`}
                  >
                    <CoinIcon size={16} />
                    <span>
                      {entry.coinDelta >= 0 ? '+' : ''}
                      {entry.coinDelta}
                    </span>
                  </div>

                  {!isSelf && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleLike(entry.player.id)}
                        aria-label={`Like ${entry.player.name}`}
                        className={`arcade-btn w-9 h-9 rounded-xl border-2 border-white flex items-center justify-center ${
                          liked ? 'bg-pink-500' : 'bg-emerald-500'
                        }`}
                      >
                        <HeartIcon filled={liked} size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddFriend(entry.player.name)}
                        disabled={isFriend}
                        aria-label={`Add ${entry.player.name} as friend`}
                        className={`arcade-btn h-9 px-2.5 rounded-xl border-2 border-white font-display font-bold text-[11px] ${
                          isFriend ? 'bg-slate-400 text-white' : 'bg-lime-500 text-white'
                        }`}
                      >
                        {isFriend ? 'Friend' : '+ Add'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer CTAs */}
        <div className="flex items-center justify-center gap-3 pt-2 shrink-0">
          <button
            type="button"
            onClick={onBackToLobby}
            className="arcade-btn gloss-gold-btn flex-1 py-3 rounded-2xl font-display font-bold text-lg min-h-[52px]"
          >
            Lobby
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            data-start="true"
            className="arcade-btn gloss-lime-btn flex-1 py-3 rounded-2xl font-display font-bold text-lg min-h-[52px]"
          >
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
};
