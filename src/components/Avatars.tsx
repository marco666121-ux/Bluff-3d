import React from 'react';
import { AvatarKey } from '../game/types';

interface AvatarPalette {
  bgTop: string;
  bgBottom: string;
  skin: string;
  hair: string;
  shirt: string;
  accent: string;
  accessory: 'cap' | 'bow' | 'glasses' | 'headband' | 'beret' | 'beanie' | 'tiara' | 'visor';
}

const PALETTES: Record<AvatarKey, AvatarPalette> = {
  ace: {
    bgTop: '#38bdf8',
    bgBottom: '#1d4ed8',
    skin: '#f6c79c',
    hair: '#3b2314',
    shirt: '#dc2626',
    accent: '#fde047',
    accessory: 'cap',
  },
  maria: {
    bgTop: '#fb7185',
    bgBottom: '#be123c',
    skin: '#e8b082',
    hair: '#24140d',
    shirt: '#facc15',
    accent: '#ffffff',
    accessory: 'bow',
  },
  richard: {
    bgTop: '#60a5fa',
    bgBottom: '#1e3a8a',
    skin: '#f3caa7',
    hair: '#4b5563',
    shirt: '#0f766e',
    accent: '#fbbf24',
    accessory: 'glasses',
  },
  justin: {
    bgTop: '#4ade80',
    bgBottom: '#15803d',
    skin: '#d99e70',
    hair: '#1f1712',
    shirt: '#2563eb',
    accent: '#fde047',
    accessory: 'headband',
  },
  zara: {
    bgTop: '#c084fc',
    bgBottom: '#6b21a8',
    skin: '#c48358',
    hair: '#18101c',
    shirt: '#ec4899',
    accent: '#fef08a',
    accessory: 'beret',
  },
  leo: {
    bgTop: '#fbbf24',
    bgBottom: '#c2410c',
    skin: '#f7d2b4',
    hair: '#78350f',
    shirt: '#1d4ed8',
    accent: '#4ade80',
    accessory: 'beanie',
  },
  ruby: {
    bgTop: '#f472b6',
    bgBottom: '#9d174d',
    skin: '#f2c19c',
    hair: '#7c2d12',
    shirt: '#7c3aed',
    accent: '#fde047',
    accessory: 'tiara',
  },
  captain: {
    bgTop: '#2dd4bf',
    bgBottom: '#0f766e',
    skin: '#e0a97b',
    hair: '#27272a',
    shirt: '#f8fafc',
    accent: '#ef4444',
    accessory: 'visor',
  },
};

export const CharacterAvatar: React.FC<{
  avatarKey: AvatarKey;
  size?: number;
  className?: string;
}> = ({ avatarKey, size = 48, className = '' }) => {
  const p = PALETTES[avatarKey] ?? PALETTES.ace;
  const gradId = `av-grad-${avatarKey}`;

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={`block shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.bgTop} />
          <stop offset="100%" stopColor={p.bgBottom} />
        </linearGradient>
      </defs>

      {/* Rounded square glossy portrait backing */}
      <rect x="0" y="0" width="64" height="64" rx="14" fill={`url(#${gradId})`} />
      <ellipse cx="24" cy="10" rx="22" ry="8" fill="#ffffff" opacity="0.24" />

      {/* Shoulders / collar */}
      <path d="M12 64c2-14 10-20 20-20s18 6 20 20z" fill={p.shirt} stroke="#162032" strokeWidth="2.2" />
      <path d="M25 46l7 8 7-8" fill={p.accent} stroke="#162032" strokeWidth="1.6" strokeLinejoin="round" />

      {/* Neck */}
      <rect x="27" y="38" width="10" height="10" rx="4" fill={p.skin} />

      {/* Ears */}
      <circle cx="17.5" cy="30" r="4.2" fill={p.skin} stroke="#162032" strokeWidth="1.8" />
      <circle cx="46.5" cy="30" r="4.2" fill={p.skin} stroke="#162032" strokeWidth="1.8" />

      {/* Hair back */}
      <ellipse cx="32" cy="26" rx="17" ry="16" fill={p.hair} />

      {/* Head */}
      <ellipse cx="32" cy="29.5" rx="14.5" ry="14" fill={p.skin} stroke="#162032" strokeWidth="2" />

      {/* Cheeks */}
      <circle cx="22.8" cy="33.5" r="2.8" fill="#fb7185" opacity="0.45" />
      <circle cx="41.2" cy="33.5" r="2.8" fill="#fb7185" opacity="0.45" />

      {/* Eyes */}
      <ellipse cx="26.5" cy="29" rx="2.4" ry="2.9" fill="#162032" />
      <ellipse cx="37.5" cy="29" rx="2.4" ry="2.9" fill="#162032" />
      <circle cx="25.8" cy="28" r="1" fill="#ffffff" />
      <circle cx="36.8" cy="28" r="1" fill="#ffffff" />

      {/* Eyebrows */}
      <path d="M23 24.5c2-1.4 4.8-1.4 6.5-.2M34.5 24.3c1.8-1.2 4.5-1.2 6.5.2" fill="none" stroke={p.hair} strokeWidth="2" strokeLinecap="round" />

      {/* Confident grin */}
      <path d="M27.5 35.8c2.2 2.4 6.8 2.4 9 0" fill="none" stroke="#7c2d12" strokeWidth="2.1" strokeLinecap="round" />

      {/* Distinct illustrated accessory per character */}
      {p.accessory === 'cap' && (
        <g>
          <path d="M16 23c1-11 31-11 32 0z" fill="#dc2626" stroke="#162032" strokeWidth="2" />
          <path d="M14 22.5c8 2.2 28 2.2 38-.5l-2 3c-10 2.5-26 2.5-36 0z" fill="#b91c1c" stroke="#162032" strokeWidth="1.6" />
          <circle cx="32" cy="17.5" r="3.4" fill="#fde047" stroke="#78350f" strokeWidth="1.2" />
        </g>
      )}
      {p.accessory === 'bow' && (
        <g>
          <path d="M18 22c2-7 26-7 28 0-4-2-9-1-14 0-5-1-10-2-14 0z" fill={p.hair} />
          <path d="M36 13l9-5v10zM36 13l-8-4v9z" fill="#ef4444" stroke="#162032" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="36" cy="13" r="3" fill="#fde047" stroke="#162032" strokeWidth="1.4" />
        </g>
      )}
      {p.accessory === 'glasses' && (
        <g>
          <path d="M17 22c3-8 27-8 30 0-5-3-25-3-30 0z" fill={p.hair} />
          <rect x="21" y="25.5" width="9.5" height="7" rx="2.5" fill="rgba(255,255,255,0.28)" stroke="#162032" strokeWidth="2" />
          <rect x="33.5" y="25.5" width="9.5" height="7" rx="2.5" fill="rgba(255,255,255,0.28)" stroke="#162032" strokeWidth="2" />
          <path d="M30.5 29h3" stroke="#162032" strokeWidth="2" />
        </g>
      )}
      {p.accessory === 'headband' && (
        <g>
          <path d="M17 21c2-9 28-9 30 0z" fill={p.hair} />
          <path d="M17 20.5c10-2.5 20-2.5 30 0v4.2c-10-2.5-20-2.5-30 0z" fill="#facc15" stroke="#162032" strokeWidth="1.6" />
          <circle cx="32" cy="21.5" r="2.2" fill="#ef4444" />
        </g>
      )}
      {p.accessory === 'beret' && (
        <g>
          <ellipse cx="30" cy="16.5" rx="16.5" ry="7.5" transform="rotate(-10 30 16.5)" fill="#ec4899" stroke="#162032" strokeWidth="2" />
          <circle cx="29" cy="9.5" r="2.5" fill="#fde047" stroke="#162032" strokeWidth="1.2" />
        </g>
      )}
      {p.accessory === 'beanie' && (
        <g>
          <path d="M16 23c1-12 31-12 32 0z" fill="#2563eb" stroke="#162032" strokeWidth="2" />
          <rect x="15.5" y="19.5" width="33" height="5.5" rx="2.6" fill="#4ade80" stroke="#162032" strokeWidth="1.6" />
          <circle cx="32" cy="9.5" r="4" fill="#fde047" stroke="#162032" strokeWidth="1.6" />
        </g>
      )}
      {p.accessory === 'tiara' && (
        <g>
          <path d="M18 22c3-8 25-8 28 0z" fill={p.hair} />
          <path d="M21 19l3-7 5 4.5 3-6.5 3 6.5 5-4.5 3 7z" fill="#fde047" stroke="#78350f" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="32" cy="15.5" r="2" fill="#e11d48" />
        </g>
      )}
      {p.accessory === 'visor' && (
        <g>
          <path d="M17 22c3-9 27-9 30 0z" fill="#f8fafc" stroke="#162032" strokeWidth="1.8" />
          <path d="M14 21.5c11 3 25 3 36 0l-2 3.6c-10 2.6-22 2.6-32 0z" fill="#0ea5e9" stroke="#162032" strokeWidth="1.5" />
          <path d="M30 16.5h4M32 14.5v4" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};
