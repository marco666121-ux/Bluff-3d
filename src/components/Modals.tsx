import React, { useState } from 'react';
import { AVAILABLE_AVATARS, getTrophyTier } from '../game/storage';
import { AvatarKey, ProfileState } from '../game/types';
import { CharacterAvatar } from './Avatars';
import {
  CheckBadgeIcon,
  CoinIcon,
  CrossBadgeIcon,
  CrownBadgeIcon,
  DiamondIcon,
  SuitGlyph,
  TrophyIcon,
} from './Icons';

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}

export const ArcadeModal: React.FC<ModalShellProps> = ({
  title,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60"
    role="dialog"
    aria-modal="true"
    aria-label={title}
    onClick={onClose}
  >
    <div
      className={`animate-pop-in w-full ${maxWidth} gloss-sky-panel rounded-[24px] sm:rounded-[26px] p-4 sm:p-5 [@media(max-height:540px)]:p-3.5 text-white max-h-[92vh] flex flex-col`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-3 mb-3 shrink-0">
        <h2 className="font-display font-bold text-xl sm:text-2xl text-amber-300 stroke-title leading-none">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${title}`}
          className="arcade-btn w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-red-600 border-2 border-white text-white font-display font-bold text-lg flex items-center justify-center shadow"
        >
          ×
        </button>
      </div>
      <div className="overflow-y-auto pr-1">{children}</div>
    </div>
  </div>
);

export const RulesModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <ArcadeModal title="Rules" onClose={onClose} maxWidth="max-w-xl">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm font-medium text-sky-50">
      <div className="bg-sky-950/35 rounded-2xl p-3 border border-white/30">
        <div className="flex items-center gap-2 font-display font-bold text-amber-300 text-sm sm:text-base mb-1">
          <div className="flex gap-0.5 bg-white rounded px-1 py-0.5">
            <SuitGlyph suit="S" size={12} />
            <SuitGlyph suit="H" size={12} />
            <SuitGlyph suit="D" size={12} />
            <SuitGlyph suit="C" size={12} />
          </div>
          <span>52-Card Deal</span>
        </div>
        <p>No Jokers. Dealt evenly to 2–6 players.</p>
      </div>

      <div className="bg-sky-950/35 rounded-2xl p-3 border border-white/30">
        <div className="font-display font-bold text-amber-300 text-sm sm:text-base mb-1">
          Rank Order
        </div>
        <p>Clockwise every turn: A → 2 → … → K → A.</p>
      </div>

      <div className="bg-sky-950/35 rounded-2xl p-3 border border-white/30">
        <div className="font-display font-bold text-amber-300 text-sm sm:text-base mb-1">
          Truth or Bluff
        </div>
        <p>Play 1+ cards face down matching the announced rank—or bluff.</p>
      </div>

      <div className="bg-sky-950/35 rounded-2xl p-3 border border-white/30 space-y-1.5">
        <div className="font-display font-bold text-amber-300 text-sm sm:text-base">
          Call Bluff!
        </div>
        <div className="flex items-center gap-1.5">
          <CrossBadgeIcon size={18} className="shrink-0" />
          <span>Bluff: mover takes pile.</span>
        </div>
        <div className="flex items-center gap-1.5">
          <CheckBadgeIcon size={18} className="shrink-0" />
          <span>Truth: caller takes pile.</span>
        </div>
      </div>

      <div className="bg-sky-950/35 rounded-2xl p-3 border border-white/30 sm:col-span-2">
        <div className="font-display font-bold text-amber-300 text-sm sm:text-base mb-1">
          Winning
        </div>
        <p>Your final move must survive the challenge timer. Truth wins; caught bluff takes the pile.</p>
      </div>
    </div>
  </ArcadeModal>
);

export const ProfileModal: React.FC<{
  profile: ProfileState;
  onUpdate: (patch: Partial<ProfileState>) => void;
  onClose: () => void;
}> = ({ profile, onUpdate, onClose }) => {
  const [nameDraft, setNameDraft] = useState(profile.username);
  const tier = getTrophyTier(profile.trophies);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameDraft.trim().slice(0, 18);
    if (cleaned.length >= 2) {
      onUpdate({ username: cleaned });
    }
    onClose();
  };

  return (
    <ArcadeModal title="Profile" onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-3.5">
        <div className="bg-sky-950/35 rounded-2xl p-3 border border-white/30 flex items-center gap-3.5">
          <div className="rounded-2xl overflow-hidden border-3 border-yellow-300 shadow-lg shrink-0">
            <CharacterAvatar avatarKey={profile.avatarKey} size={62} />
          </div>
          <div className="flex-1 min-w-0">
            <label htmlFor="profile-name" className="text-[11px] font-bold uppercase text-sky-100 block mb-1">
              Name
            </label>
            <input
              id="profile-name"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={18}
              className="w-full px-3 py-2 rounded-xl bg-white text-slate-900 font-display font-bold text-base border-2 border-sky-200 focus:outline-none focus:ring-2 focus:ring-yellow-300"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-sky-950/35 rounded-xl p-2 border border-white/25">
            <div className="flex justify-center mb-0.5"><TrophyIcon size={18} /></div>
            <div className="font-display font-bold text-base sm:text-lg tabular-nums">{profile.trophies}</div>
            <div className="text-[10px] text-sky-100">{tier.name}</div>
          </div>
          <div className="bg-sky-950/35 rounded-xl p-2 border border-white/25">
            <div className="flex justify-center mb-0.5"><CoinIcon size={18} /></div>
            <div className="font-display font-bold text-base sm:text-lg tabular-nums">{profile.coins.toLocaleString()}</div>
            <div className="text-[10px] text-sky-100">Coins</div>
          </div>
          <div className="bg-sky-950/35 rounded-xl p-2 border border-white/25">
            <div className="flex justify-center mb-0.5"><DiamondIcon size={18} /></div>
            <div className="font-display font-bold text-base sm:text-lg tabular-nums">{profile.diamonds}</div>
            <div className="text-[10px] text-sky-100">Diamonds</div>
          </div>
        </div>

        <div>
          <div className="font-display font-bold text-sm text-amber-200 mb-2">Avatar</div>
          <div className="grid grid-cols-4 gap-2">
            {AVAILABLE_AVATARS.map((av) => {
              const selected = profile.avatarKey === av.key;
              return (
                <button
                  key={av.key}
                  type="button"
                  onClick={() => onUpdate({ avatarKey: av.key as AvatarKey })}
                  className={`arcade-btn rounded-2xl p-1.5 border-3 flex flex-col items-center gap-1 ${
                    selected ? 'bg-yellow-300 border-white text-amber-950' : 'bg-sky-950/35 border-white/40 text-white'
                  }`}
                >
                  <div className="rounded-xl overflow-hidden">
                    <CharacterAvatar avatarKey={av.key} size={44} />
                  </div>
                  <span className="font-display font-bold text-[10px]">{av.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          className="arcade-btn gloss-lime-btn w-full py-2.5 rounded-2xl font-display font-bold text-lg"
        >
          Save
        </button>
      </form>
    </ArcadeModal>
  );
};

export const RanksModal: React.FC<{ profile: ProfileState; onClose: () => void }> = ({
  profile,
  onClose,
}) => {
  const entries = [
    { name: 'Richard', avatar: 'richard' as AvatarKey, trophies: 640, wins: 22, isSelf: false },
    { name: 'Zara', avatar: 'zara' as AvatarKey, trophies: 515, wins: 17, isSelf: false },
    { name: 'Maria', avatar: 'maria' as AvatarKey, trophies: 380, wins: 12, isSelf: false },
    { name: 'Justin', avatar: 'justin' as AvatarKey, trophies: 295, wins: 9, isSelf: false },
    { name: 'Leo', avatar: 'leo' as AvatarKey, trophies: 210, wins: 6, isSelf: false },
    { name: profile.username, avatar: profile.avatarKey, trophies: profile.trophies, wins: profile.wins, isSelf: true },
  ].sort((a, b) => b.trophies - a.trophies);

  return (
    <ArcadeModal title="Ranks" onClose={onClose}>
      <div className="space-y-2">
        {entries.map((entry, idx) => (
          <div
            key={entry.name + idx}
            className={`rounded-2xl px-3 py-2 border-2 flex items-center justify-between gap-3 ${
              entry.isSelf
                ? 'bg-gradient-to-r from-amber-300 to-yellow-200 border-white text-slate-900'
                : 'bg-sky-950/35 border-white/30 text-white'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {idx < 3 ? (
                <CrownBadgeIcon rank={(idx + 1) as 1 | 2 | 3} size={28} />
              ) : (
                <div className="w-[28px] text-center font-display font-bold text-base tabular-nums">
                  {idx + 1}
                </div>
              )}
              <div className="rounded-xl overflow-hidden border-2 border-white shrink-0">
                <CharacterAvatar avatarKey={entry.avatar} size={36} />
              </div>
              <div className="min-w-0">
                <div className="font-display font-bold text-sm truncate">
                  {entry.name} {entry.isSelf ? '(You)' : ''}
                </div>
                <div className={`text-[11px] font-semibold ${entry.isSelf ? 'text-amber-900' : 'text-sky-100'}`}>
                  {entry.wins} Wins
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 font-display font-bold text-base tabular-nums shrink-0">
              <TrophyIcon size={18} />
              <span>{entry.trophies}</span>
            </div>
          </div>
        ))}
      </div>
    </ArcadeModal>
  );
};

export const SettingsModal: React.FC<{
  profile: ProfileState;
  onToggleSound: () => void;
  onResetStats: () => void;
  onClose: () => void;
}> = ({ profile, onToggleSound, onResetStats, onClose }) => (
  <ArcadeModal title="Settings" onClose={onClose} maxWidth="max-w-sm">
    <div className="space-y-3">
      <div className="bg-sky-950/35 rounded-2xl p-3.5 border border-white/30 flex items-center justify-between">
        <div className="font-display font-bold text-base">Sound</div>
        <button
          type="button"
          onClick={onToggleSound}
          className={`arcade-btn px-4 py-2 rounded-xl border-2 border-white font-display font-bold text-sm min-w-[68px] ${
            profile.soundEnabled ? 'bg-lime-500 text-white' : 'bg-slate-600 text-slate-100'
          }`}
        >
          {profile.soundEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      <div className="bg-sky-950/35 rounded-2xl p-3.5 border border-white/30 flex items-center justify-between">
        <div className="font-display font-bold text-sm">Reset Progress</div>
        <button
          type="button"
          onClick={() => {
            onResetStats();
            onClose();
          }}
          className="arcade-btn gloss-red-btn px-4 py-2 rounded-xl font-display font-bold text-xs min-w-[68px]"
        >
          Reset
        </button>
      </div>
    </div>
  </ArcadeModal>
);
