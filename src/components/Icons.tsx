import React from 'react';
import { ThrowableId } from '../game/types';

interface IconProps {
  className?: string;
  size?: number;
}

export const CoinIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg viewBox="0 0 28 28" width={size} height={size} className={className} aria-hidden="true">
    <circle cx="14" cy="14" r="12.5" fill="#b45309" stroke="#ffffff" strokeWidth="1.8" />
    <circle cx="14" cy="13.2" r="10.2" fill="#fbbf24" />
    <circle cx="14" cy="13.2" r="7.4" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.2" />
    <path d="M14 8.4l1.7 3.2 3.5.5-2.6 2.4.7 3.5-3.3-1.7-3.3 1.7.7-3.5-2.6-2.4 3.5-.5z" fill="#fff7b8" />
  </svg>
);

export const DiamondIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg viewBox="0 0 28 28" width={size} height={size} className={className} aria-hidden="true">
    <polygon points="8,5 20,5 26,12 14,25 2,12" fill="#0284c7" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />
    <polygon points="8,5 20,5 17,12 11,12" fill="#bae6fd" />
    <polygon points="11,12 17,12 14,25" fill="#38bdf8" />
    <polygon points="8,5 11,12 2,12" fill="#7dd3fc" />
    <polygon points="20,5 26,12 17,12" fill="#0ea5e9" />
  </svg>
);

export const TrophyIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
    <path d="M7 4h10v6a5 5 0 0 1-10 0V4z" fill="#facc15" stroke="#78350f" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M7 6H4.5a2 2 0 0 0 0 4H7M17 6h2.5a2 2 0 0 1 0 4H17" fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
    <path d="M12 15v3.5M8.5 20.5h7" stroke="#92400e" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M9.5 6.5h2v3" fill="none" stroke="#fff7b8" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const SoundIcon: React.FC<IconProps & { muted?: boolean }> = ({ className = '', size = 24, muted }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="#ffffff" stroke="#163d70" strokeWidth="1.8" strokeLinejoin="round" />
    {muted ? (
      <path d="M16 9l5 6M21 9l-5 6" stroke="#ff5b5b" strokeWidth="2.6" strokeLinecap="round" />
    ) : (
      <>
        <path d="M16.5 9a4 4 0 0 1 0 6" fill="none" stroke="#fff29e" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M19.2 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
      </>
    )}
  </svg>
);

export const RulesBookIcon: React.FC<IconProps> = ({ className = '', size = 26 }) => (
  <svg viewBox="0 0 28 28" width={size} height={size} className={className} aria-hidden="true">
    <rect x="4" y="4" width="20" height="20" rx="4" fill="#22c55e" stroke="#ffffff" strokeWidth="2" />
    <path d="M14 4v20" stroke="#14532d" strokeWidth="2" />
    <path d="M8 9h3.5M8 13h3.5M16.5 9H20M16.5 13H20" stroke="#fefce8" strokeWidth="2" strokeLinecap="round" />
    <circle cx="19" cy="19" r="3" fill="#fde047" />
  </svg>
);

export const FriendsIcon: React.FC<IconProps> = ({ className = '', size = 26 }) => (
  <svg viewBox="0 0 28 28" width={size} height={size} className={className} aria-hidden="true">
    <circle cx="10" cy="10" r="4" fill="#fde68a" stroke="#1e3a8a" strokeWidth="1.8" />
    <path d="M3.5 22c0-4 3-6.5 6.5-6.5s6.5 2.5 6.5 6.5" fill="#3b82f6" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />
    <circle cx="18.5" cy="11" r="3.4" fill="#fed7aa" stroke="#1e3a8a" strokeWidth="1.8" />
    <path d="M14 22c.4-3.3 2.5-5.3 5-5.3s4.8 2 5.4 5.3" fill="#22c55e" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
);

export const RankMedalIcon: React.FC<IconProps> = ({ className = '', size = 26 }) => (
  <svg viewBox="0 0 28 28" width={size} height={size} className={className} aria-hidden="true">
    <path d="M9 3l3.5 9H8L5 3zM19 3l-3.5 9H20l3-9z" fill="#ef4444" stroke="#ffffff" strokeWidth="1.4" strokeLinejoin="round" />
    <circle cx="14" cy="17.5" r="7.5" fill="#fbbf24" stroke="#ffffff" strokeWidth="2" />
    <path d="M14 13l1.4 2.7 3 .4-2.2 2 .6 3-2.8-1.5-2.8 1.5.6-3-2.2-2 3-.4z" fill="#fff7b8" />
  </svg>
);

export const GearIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
    <path
      d="M12 2.5l2 2.3 3-.4.8 2.9 2.7 1.2-1 2.9 1 2.9-2.7 1.2-.8 2.9-3-.4-2 2.3-2-2.3-3 .4-.8-2.9-2.7-1.2 1-2.9-1-2.9 2.7-1.2.8-2.9 3 .4z"
      fill="#fbbf24"
      stroke="#78350f"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="3.6" fill="#fff8d6" stroke="#78350f" strokeWidth="1.6" />
  </svg>
);

export const CameraIcon: React.FC<IconProps & { topDown?: boolean }> = ({ className = '', size = 24, topDown }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
    <rect x="3" y="6.5" width="18" height="12" rx="3" fill="#ffffff" stroke="#163d70" strokeWidth="1.8" />
    <path d="M8.5 6.5l1.5-2.5h4l1.5 2.5" fill="#7dd3fc" stroke="#163d70" strokeWidth="1.6" strokeLinejoin="round" />
    <circle cx="12" cy="12.5" r={topDown ? '3.5' : '4'} fill={topDown ? '#22c55e' : '#38bdf8'} stroke="#163d70" strokeWidth="1.6" />
    {topDown && <circle cx="12" cy="12.5" r="1.4" fill="#ffffff" />}
  </svg>
);

export const ChatSmileIcon: React.FC<IconProps> = ({ className = '', size = 26 }) => (
  <svg viewBox="0 0 28 28" width={size} height={size} className={className} aria-hidden="true">
    <path
      d="M5 6h18a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H12l-5.5 3.5V22H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z"
      fill="#fde047"
      stroke="#713f12"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <circle cx="10.2" cy="12.4" r="1.6" fill="#713f12" />
    <circle cx="17.8" cy="12.4" r="1.6" fill="#713f12" />
    <path d="M9.6 16.4c1.3 1.9 7.5 1.9 8.8 0" fill="none" stroke="#713f12" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

export const BackArrowIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
    <path d="M15 5l-7 7 7 7" fill="none" stroke="#522900" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M20 12H9" fill="none" stroke="#522900" strokeWidth="3.2" strokeLinecap="round" />
  </svg>
);

export const CheckBadgeIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10.5" fill="#16a34a" stroke="#ffffff" strokeWidth="2" />
    <path d="M7 12.2l3.4 3.4 6.6-7" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CrossBadgeIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10.5" fill="#dc2626" stroke="#ffffff" strokeWidth="2" />
    <path d="M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" />
  </svg>
);

export const HeartIcon: React.FC<IconProps & { filled?: boolean }> = ({ className = '', size = 20, filled }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
    <path
      d="M12 20.5s-7.5-4.7-9.2-9C1.5 8 4 4.5 7.5 4.5c2 0 3.6 1.1 4.5 2.6.9-1.5 2.5-2.6 4.5-2.6 3.5 0 6 3.5 4.7 7-1.7 4.3-9.2 9-9.2 9z"
      fill={filled ? '#ff4d6d' : 'rgba(255,255,255,0.28)'}
      stroke="#ffffff"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
  </svg>
);

export const CopyIcon: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
    <rect x="9" y="9" width="11" height="11" rx="2" fill="#e0f2fe" stroke="#0c4a6e" strokeWidth="2" />
    <path d="M5 15V6a2 2 0 0 1 2-2h9" fill="none" stroke="#0c4a6e" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const SortIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
    <path d="M4 7h12M4 12h9M4 17h6" stroke="#163d70" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M18 6v12M15 15l3 3 3-3" fill="none" stroke="#16a34a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ShieldLockIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
    <path d="M12 2.5L4 6v6c0 5 3.4 8.6 8 9.8 4.6-1.2 8-4.8 8-9.8V6l-8-3.5z" fill="#0ea5e9" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />
    <rect x="8.8" y="11" width="6.4" height="5.2" rx="1.2" fill="#fde047" stroke="#0c4a6e" strokeWidth="1.3" />
    <path d="M10.2 11V9.5a1.8 1.8 0 0 1 3.6 0V11" fill="none" stroke="#0c4a6e" strokeWidth="1.5" />
  </svg>
);

export const SuitGlyph: React.FC<{ suit: 'S' | 'H' | 'D' | 'C'; size?: number; className?: string }> = ({
  suit,
  size = 18,
  className = '',
}) => {
  const fill = suit === 'H' || suit === 'D' ? '#e11d26' : '#162032';
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
      {suit === 'H' && (
        <path
          d="M12 20.5s-8-4.8-9.5-9.5C1.3 7.2 4.1 4 7.3 4c2.1 0 3.7 1.2 4.7 2.8C13 5.2 14.6 4 16.7 4c3.2 0 6 3.2 4.8 7-1.5 4.7-9.5 9.5-9.5 9.5z"
          fill={fill}
        />
      )}
      {suit === 'D' && <path d="M12 2l8.5 10L12 22 3.5 12z" fill={fill} />}
      {suit === 'S' && (
        <path
          d="M12 2C9.5 6 3 9.5 3 14a4.5 4.5 0 0 0 7.6 3.2L9.2 21.5h5.6l-1.4-4.3A4.5 4.5 0 0 0 21 14c0-4.5-6.5-8-9-12z"
          fill={fill}
        />
      )}
      {suit === 'C' && (
        <g fill={fill}>
          <circle cx="12" cy="7.5" r="4.2" />
          <circle cx="7.4" cy="12.6" r="4" />
          <circle cx="16.6" cy="12.6" r="4" />
          <path d="M10.4 13.5h3.2l1.6 8H8.8z" />
        </g>
      )}
    </svg>
  );
};

export const ThrowableIcon: React.FC<{ id: ThrowableId; size?: number }> = ({ id, size = 34 }) => (
  <svg viewBox="0 0 36 36" width={size} height={size} aria-hidden="true">
    {id === 'egg' && (
      <>
        <ellipse cx="18" cy="19" rx="10" ry="13" fill="#fff8e1" stroke="#78350f" strokeWidth="2" />
        <ellipse cx="14.5" cy="13.5" rx="3" ry="5" fill="#ffffff" opacity="0.85" />
        <path d="M12 25c2.2 2.8 9.8 2.8 12 0" fill="none" stroke="#eab308" strokeWidth="2" strokeLinecap="round" />
      </>
    )}
    {id === 'cake' && (
      <>
        <rect x="7" y="16" width="22" height="12" rx="3" fill="#fde68a" stroke="#7c2d12" strokeWidth="2" />
        <path d="M7 18c2 3 4 3 6 0s4 3 6 0 4 3 6 0 4 3 4 0v-3a3 3 0 0 0-3-3H10a3 3 0 0 0-3 3v3z" fill="#f472b6" stroke="#831843" strokeWidth="1.8" />
        <circle cx="18" cy="9.5" r="3.4" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.6" />
        <path d="M18 6c1.5-2 4-2 4.5-1" fill="none" stroke="#16a34a" strokeWidth="1.8" strokeLinecap="round" />
      </>
    )}
    {id === 'tomato' && (
      <>
        <ellipse cx="18" cy="20" rx="12" ry="10.5" fill="#ef2e24" stroke="#7f1d1d" strokeWidth="2" />
        <ellipse cx="13" cy="16" rx="3.4" ry="2.2" transform="rotate(-24 13 16)" fill="#ff8f85" opacity="0.7" />
        <path d="M18 11l-4-3 1 4-4 1 4 1-1 3 4-2 4 2-1-3 4-1-4-1 1-4z" fill="#22c55e" stroke="#14532d" strokeWidth="1.2" strokeLinejoin="round" />
      </>
    )}
    {id === 'snowball' && (
      <>
        <circle cx="18" cy="18" r="11.5" fill="#e0f2fe" stroke="#0369a1" strokeWidth="2" />
        <circle cx="14" cy="14" r="4" fill="#ffffff" />
        <path d="M22 11l1.5 1.5M12 22l2 2M24 21l-1 2" stroke="#7dd3fc" strokeWidth="2" strokeLinecap="round" />
      </>
    )}
    {id === 'rose' && (
      <>
        <path d="M18 17v14" stroke="#15803d" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M18 25c-4-1-6-4-6-4s4-1 6 1M18 23c4-1 6-4 6-4s-4-1-6 1" fill="#22c55e" stroke="#14532d" strokeWidth="1.3" strokeLinejoin="round" />
        <circle cx="18" cy="12" r="7" fill="#e11d48" stroke="#881337" strokeWidth="1.8" />
        <path d="M15 11.5c1-2.5 5-2.5 6 0-.8 3-4.6 3-5.2.8" fill="none" stroke="#fda4af" strokeWidth="1.8" strokeLinecap="round" />
      </>
    )}
    {id === 'confetti' && (
      <>
        <polygon points="8,28 16,10 26,20" fill="#fbbf24" stroke="#78350f" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="26" cy="9" r="2.4" fill="#ef4444" />
        <circle cx="21" cy="6" r="2" fill="#3b82f6" />
        <rect x="27" y="13" width="4.5" height="2.4" rx="1" transform="rotate(-30 27 13)" fill="#22c55e" />
        <path d="M19 10l4-4M24 14l5-2" stroke="#ec4899" strokeWidth="2" strokeLinecap="round" />
      </>
    )}
  </svg>
);

export const CrownBadgeIcon: React.FC<{ rank: 1 | 2 | 3; size?: number }> = ({ rank, size = 32 }) => {
  const palette =
    rank === 1
      ? { bg: '#fbbf24', inner: '#fef08a', stroke: '#92400e', text: '#78350f' }
      : rank === 2
        ? { bg: '#cbd5e1', inner: '#f8fafc', stroke: '#334155', text: '#1e293b' }
        : { bg: '#d97706', inner: '#fed7aa', stroke: '#7c2d12', text: '#431407' };
  return (
    <svg viewBox="0 0 36 36" width={size} height={size} aria-hidden="true">
      <circle cx="18" cy="18" r="15" fill={palette.bg} stroke="#ffffff" strokeWidth="2.4" />
      <circle cx="18" cy="18" r="11" fill={palette.inner} stroke={palette.stroke} strokeWidth="1.6" />
      <text
        x="18"
        y="22.5"
        textAnchor="middle"
        fontSize="14"
        fontWeight="800"
        fill={palette.text}
        fontFamily="Fredoka, system-ui, sans-serif"
      >
        {rank}
      </text>
    </svg>
  );
};
