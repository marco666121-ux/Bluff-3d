import React from 'react';
import { getTrophyTier } from '../game/storage';
import { GAME_MODES, GameModeConfig, GameModeId, ProfileState } from '../game/types';
import { CharacterAvatar } from './Avatars';
import {
  CoinIcon,
  DiamondIcon,
  FriendsIcon,
  GearIcon,
  RankMedalIcon,
  RulesBookIcon,
  SoundIcon,
  SuitGlyph,
  TrophyIcon,
} from './Icons';

interface LobbyScreenProps {
  profile: ProfileState;
  onSelectMode: (modeId: GameModeId) => void;
  onOpenProfile: () => void;
  onOpenRules: () => void;
  onOpenRanks: () => void;
  onOpenSettings: () => void;
  onToggleSound: () => void;
  onBonusCoins: () => void;
}

const ModeCardArt: React.FC<{ mode: GameModeConfig }> = ({ mode }) => {
  return (
    <div className="relative w-full h-24 sm:h-32 xl:h-36 [@media(max-height:540px)]:h-20 flex items-center justify-center overflow-hidden">
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(-28deg, #ffffff 0px, #ffffff 10px, transparent 10px, transparent 26px)',
        }}
      />
      {mode.id === 'classic' && (
        <div className="relative flex flex-col items-center">
          <div className="relative w-24 h-16 sm:w-28 sm:h-20 flex items-center justify-center [@media(max-height:540px)]:scale-75">
            <div className="absolute w-11 h-14 sm:w-12 sm:h-16 bg-white rounded-md border-2 border-slate-300 shadow-lg -rotate-18 -translate-x-5 flex items-center justify-center">
              <SuitGlyph suit="S" size={22} />
            </div>
            <div className="absolute w-11 h-14 sm:w-12 sm:h-16 bg-white rounded-md border-2 border-slate-300 shadow-lg rotate-14 translate-x-5 flex items-center justify-center">
              <SuitGlyph suit="H" size={22} />
            </div>
            <div className="relative z-10 px-3.5 py-1 rounded-full bg-gradient-to-b from-amber-300 via-yellow-400 to-amber-500 border-3 border-white shadow-xl -rotate-6">
              <span className="font-display font-bold text-base sm:text-lg text-red-700 tracking-wide">BLUFF!</span>
            </div>
          </div>
        </div>
      )}
      {mode.id === 'bold4' && (
        <div className="relative flex flex-col items-center [@media(max-height:540px)]:scale-75">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-b from-yellow-200 to-amber-500 border-4 border-white shadow-xl flex items-center justify-center">
            <span className="font-display font-bold text-2xl sm:text-3xl text-red-700">×4</span>
          </div>
          <div className="flex gap-1 -mt-3">
            <CoinIcon size={20} />
            <CoinIcon size={24} />
            <CoinIcon size={20} />
          </div>
        </div>
      )}
      {mode.id === 'turbo' && (
        <div className="relative flex flex-col items-center [@media(max-height:540px)]:scale-75">
          <svg viewBox="0 0 80 80" width="76" height="76" aria-hidden="true">
            <circle cx="40" cy="42" r="28" fill="#0c4a6e" stroke="#ffffff" strokeWidth="4" />
            <circle cx="40" cy="42" r="21" fill="#38bdf8" />
            <path d="M40 42l12-12" stroke="#fef08a" strokeWidth="5" strokeLinecap="round" />
            <circle cx="40" cy="42" r="4" fill="#ffffff" />
            <rect x="33" y="8" width="14" height="7" rx="3" fill="#facc15" stroke="#ffffff" strokeWidth="2" />
            <path d="M44 25l-7 13h7l-5 14" stroke="#ffffff" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}
      {mode.id === 'contest' && (
        <div className="relative flex flex-col items-center [@media(max-height:540px)]:scale-75">
          <svg viewBox="0 0 80 80" width="76" height="76" aria-hidden="true">
            <path d="M22 20h36v16c0 12-8 20-18 20s-18-8-18-20V20z" fill="#fbbf24" stroke="#ffffff" strokeWidth="4" strokeLinejoin="round" />
            <path d="M22 24h-9a7 7 0 0 0 0 14h9M58 24h9a7 7 0 0 1 0 14h-9" fill="none" stroke="#fde047" strokeWidth="5" strokeLinecap="round" />
            <path d="M40 56v9M28 66h24" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
            <path d="M40 27l3 6 6.5 1-4.8 4.6 1.2 6.4L40 42l-5.9 3 1.2-6.4L30.5 34l6.5-1z" fill="#fff7b8" />
          </svg>
        </div>
      )}
      {mode.id === 'friends' && (
        <div className="relative flex items-center justify-center [@media(max-height:540px)]:scale-75">
          <div className="flex -space-x-3 items-end">
            <div className="rounded-xl border-2 border-white shadow-lg overflow-hidden -rotate-6">
              <CharacterAvatar avatarKey="maria" size={40} />
            </div>
            <div className="rounded-xl border-3 border-yellow-300 shadow-xl overflow-hidden z-10 -translate-y-2">
              <CharacterAvatar avatarKey="ace" size={50} />
            </div>
            <div className="rounded-xl border-2 border-white shadow-lg overflow-hidden rotate-6">
              <CharacterAvatar avatarKey="richard" size={40} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  profile,
  onSelectMode,
  onOpenProfile,
  onOpenRules,
  onOpenRanks,
  onOpenSettings,
  onToggleSound,
  onBonusCoins,
}) => {
  const tier = getTrophyTier(profile.trophies);

  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-between pointer-events-none px-2.5 py-2 sm:px-5 sm:py-3.5 2xl:px-10 2xl:py-6">
      {/* Top Bar */}
      <header className="flex items-start justify-between gap-2 w-full max-w-[1600px] mx-auto">
        <button
          type="button"
          onClick={onOpenProfile}
          aria-label={`Open profile for ${profile.username}`}
          className="pointer-events-auto arcade-btn gloss-pill rounded-2xl p-1 sm:p-1.5 pr-3 flex items-center gap-2 text-left min-h-[44px] sm:min-h-[48px]"
        >
          <div className="rounded-xl overflow-hidden border-2 border-white shadow-md shrink-0">
            <CharacterAvatar avatarKey={profile.avatarKey} size={36} />
          </div>
          <div className="min-w-0">
            <div className="font-display font-semibold text-white text-xs sm:text-base leading-tight truncate max-w-[96px] sm:max-w-[150px]">
              {profile.username}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <TrophyIcon size={13} />
              <div className="w-12 sm:w-20 h-2 bg-slate-900/70 rounded-full overflow-hidden border border-white/30">
                <div
                  className="h-full bg-gradient-to-r from-amber-300 to-yellow-500 rounded-full"
                  style={{ width: `${Math.round(tier.progress * 100)}%` }}
                />
              </div>
              <span className="text-[11px] font-bold text-amber-200 tabular-nums">{profile.trophies}</span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-3 pt-0.5">
          <div className="pointer-events-auto gloss-pill rounded-full px-2.5 sm:px-3.5 py-1 flex items-center gap-1.5 min-h-[38px] sm:min-h-[42px]">
            <CoinIcon size={20} />
            <span className="font-display font-bold text-white text-xs sm:text-base tabular-nums">
              {profile.coins.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={onBonusCoins}
              aria-label="Claim bonus coins"
              className="arcade-btn w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-gradient-to-b from-lime-300 to-green-600 border border-white text-white font-bold text-xs sm:text-sm leading-none flex items-center justify-center ml-0.5"
            >
              +
            </button>
          </div>
          <div className="hidden sm:flex pointer-events-auto gloss-pill rounded-full px-3 py-1 items-center gap-1.5 min-h-[42px]">
            <DiamondIcon size={18} />
            <span className="font-display font-bold text-white text-base tabular-nums">
              {profile.diamonds}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          aria-label={profile.soundEnabled ? 'Mute sound' : 'Unmute sound'}
          className="pointer-events-auto arcade-btn gloss-pill w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shrink-0"
        >
          <SoundIcon muted={!profile.soundEnabled} size={22} />
        </button>
      </header>

      {/* Center Hero Title + Mode Cards Carousel */}
      <main className="flex flex-col items-center justify-center gap-2 sm:gap-4 [@media(max-height:540px)]:gap-1.5 my-auto w-full min-h-0">
        <div className="flex flex-col items-center animate-float-slow">
          <div
            className="relative px-6 sm:px-10 2xl:px-14 py-1 sm:py-2 [@media(max-height:540px)]:py-0.5 rounded-full border-4 border-white shadow-2xl -rotate-3"
            style={{
              background: 'linear-gradient(180deg, #ff5f57 0%, #dc1e26 58%, #990c14 100%)',
              boxShadow: '0 7px 0 #5e060b, 0 16px 32px rgba(5, 32, 68, 0.48)',
            }}
          >
            <h1 className="font-display font-bold text-4xl sm:text-6xl 2xl:text-7xl [@media(max-height:540px)]:text-3xl tracking-wide text-amber-300 stroke-red leading-none select-none">
              BLUFF!
            </h1>
          </div>
        </div>

        <div className="pointer-events-auto w-full max-w-[1440px] overflow-x-auto no-scrollbar py-2 sm:py-4 [@media(max-height:540px)]:py-1.5 px-2 sm:px-4">
          <div className="flex items-stretch justify-start lg:justify-center gap-3 sm:gap-4 xl:gap-5 2xl:gap-7 min-w-max lg:min-w-0 mx-auto">
            {GAME_MODES.map((mode, idx) => {
              const tilt =
                idx === 0
                  ? '-rotate-2'
                  : idx === 2
                    ? 'rotate-0 scale-[1.03]'
                    : idx === 4
                      ? 'rotate-2'
                      : idx === 1
                        ? '-rotate-1'
                        : 'rotate-1';
              return (
                <button
                  key={mode.id}
                  type="button"
                  data-start={mode.id === 'classic' ? 'true' : undefined}
                  onClick={() => onSelectMode(mode.id)}
                  className={`arcade-btn relative w-[142px] sm:w-[172px] lg:w-[180px] xl:w-[204px] 2xl:w-[232px] [@media(max-height:540px)]:w-[136px] rounded-[20px] sm:rounded-[22px] border-[3px] sm:border-[4px] border-white overflow-hidden flex flex-col justify-between text-center shrink-0 transition-transform ${tilt}`}
                  style={{
                    background: `linear-gradient(180deg, ${mode.accentFrom} 0%, ${mode.accentTo} 100%)`,
                    boxShadow: 'inset 0 4px 0 rgba(255,255,255,0.45), 0 12px 26px rgba(6, 30, 64, 0.42)',
                  }}
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-14 pointer-events-none"
                    style={{
                      background: 'linear-gradient(180deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0) 100%)',
                    }}
                  />

                  {mode.badge && (
                    <span className="absolute top-2 right-2 z-20 px-2 py-0.5 rounded-full bg-yellow-300 border-2 border-white text-slate-900 font-display font-bold text-[10px] sm:text-xs shadow">
                      {mode.badge}
                    </span>
                  )}

                  <div className="pt-2 [@media(max-height:540px)]:pt-1 px-1.5 relative z-10">
                    <ModeCardArt mode={mode} />
                  </div>

                  <div className="bg-white/95 px-2 py-2 sm:py-2.5 [@media(max-height:540px)]:py-1.5 border-t-2 border-white">
                    <div className="font-display font-bold text-xs sm:text-sm xl:text-base text-slate-900 leading-tight whitespace-nowrap">
                      {mode.title}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-semibold text-slate-600 mt-0.5 whitespace-nowrap">
                      {mode.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>

      {/* Bottom Floating Dock */}
      <footer className="flex items-end justify-between w-full max-w-[1600px] mx-auto px-0.5">
        <button
          type="button"
          onClick={onOpenRules}
          className="pointer-events-auto arcade-btn gloss-pill rounded-2xl px-3 py-1.5 sm:px-3.5 sm:py-2 flex flex-col items-center gap-0.5 min-w-[60px] sm:min-w-[68px] min-h-[48px] sm:min-h-[56px] [@media(max-height:540px)]:flex-row [@media(max-height:540px)]:gap-1.5 [@media(max-height:540px)]:min-h-[40px]"
        >
          <RulesBookIcon size={22} />
          <span className="font-display font-bold text-[10px] sm:text-[11px] text-white tracking-wide">RULES</span>
        </button>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => onSelectMode('friends')}
            className="pointer-events-auto arcade-btn gloss-pill rounded-2xl px-3.5 py-1.5 sm:px-4 sm:py-2 flex flex-col items-center gap-0.5 min-w-[70px] sm:min-w-[82px] min-h-[48px] sm:min-h-[56px] [@media(max-height:540px)]:flex-row [@media(max-height:540px)]:gap-1.5 [@media(max-height:540px)]:min-h-[40px]"
          >
            <FriendsIcon size={22} />
            <span className="font-display font-bold text-[10px] sm:text-[11px] text-white tracking-wide whitespace-nowrap">
              FRIENDS
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenRanks}
            className="pointer-events-auto arcade-btn gloss-pill rounded-2xl px-3.5 py-1.5 sm:px-4 sm:py-2 flex flex-col items-center gap-0.5 min-w-[68px] sm:min-w-[78px] min-h-[48px] sm:min-h-[56px] [@media(max-height:540px)]:flex-row [@media(max-height:540px)]:gap-1.5 [@media(max-height:540px)]:min-h-[40px]"
          >
            <RankMedalIcon size={22} />
            <span className="font-display font-bold text-[10px] sm:text-[11px] text-white tracking-wide">RANKS</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="pointer-events-auto arcade-btn gloss-pill rounded-2xl px-3 py-1.5 sm:px-3.5 sm:py-2 flex flex-col items-center gap-0.5 min-w-[64px] sm:min-w-[74px] min-h-[48px] sm:min-h-[56px] [@media(max-height:540px)]:flex-row [@media(max-height:540px)]:gap-1.5 [@media(max-height:540px)]:min-h-[40px]"
        >
          <GearIcon size={22} />
          <span className="font-display font-bold text-[10px] sm:text-[11px] text-white tracking-wide">SETTINGS</span>
        </button>
      </footer>
    </div>
  );
};
