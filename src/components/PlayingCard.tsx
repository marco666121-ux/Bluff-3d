import React, { useMemo } from 'react';
import { getCardBackDataUrl, getCardFaceDataUrl } from '../game/cardTextures';
import { Card } from '../game/types';

interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  selected?: boolean;
  matchesRequired?: boolean;
  onClick?: () => void;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  width?: number;
  ariaLabel?: string;
}

export const PlayingCardView: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  selected = false,
  matchesRequired = false,
  onClick,
  className = '',
  style,
  disabled = false,
  width = 88,
  ariaLabel,
}) => {
  const src = useMemo(() => {
    if (faceDown || !card) return getCardBackDataUrl();
    return getCardFaceDataUrl(card);
  }, [card, faceDown]);

  const height = Math.round(width * 1.4);

  const glowStyle: React.CSSProperties = selected
    ? {
        boxShadow:
          '0 0 0 3px #ffe066, 0 18px 28px rgba(7, 30, 62, 0.55), 0 0 22px rgba(255, 224, 102, 0.8)',
      }
    : matchesRequired
      ? {
          boxShadow:
            '0 0 0 2.5px #ffd43b, 0 10px 20px rgba(7, 30, 62, 0.42), 0 0 16px rgba(255, 212, 59, 0.55)',
        }
      : {
          boxShadow: '0 8px 18px rgba(6, 26, 54, 0.42)',
        };

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={selected}
        aria-label={ariaLabel ?? (card ? `${card.rank} of ${card.suit}` : 'Card')}
        className={`relative rounded-[10px] overflow-hidden focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-yellow-300 cursor-pointer select-none transition-transform duration-150 ease-out ${className}`}
        style={{
          width,
          height,
          padding: 0,
          border: 'none',
          background: 'transparent',
          ...glowStyle,
          ...style,
        }}
      >
        <img
          src={src}
          alt={card ? `${card.rank} of ${card.suit}` : 'Card back'}
          draggable={false}
          className="w-full h-full object-cover block pointer-events-none"
        />
      </button>
    );
  }

  return (
    <div
      className={`relative rounded-[10px] overflow-hidden select-none ${className}`}
      style={{
        width,
        height,
        ...glowStyle,
        ...style,
      }}
    >
      <img
        src={src}
        alt={card ? `${card.rank} of ${card.suit}` : 'Card back'}
        draggable={false}
        className="w-full h-full object-cover block pointer-events-none"
      />
    </div>
  );
};
