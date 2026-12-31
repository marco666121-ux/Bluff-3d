import { Card, Suit } from './types';

const CARD_W = 256;
const CARD_H = 358;

const faceCanvasCache = new Map<string, HTMLCanvasElement>();
const faceDataUrlCache = new Map<string, string>();
let backCanvasCache: HTMLCanvasElement | null = null;
let backDataUrlCache: string | null = null;

function isRedSuit(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

function suitColor(suit: Suit): string {
  return isRedSuit(suit) ? '#d61f26' : '#141e2e';
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawSuitSymbol(
  ctx: CanvasRenderingContext2D,
  suit: Suit,
  cx: number,
  cy: number,
  size: number,
  inverted = false,
) {
  ctx.save();
  ctx.translate(cx, cy);
  if (inverted) ctx.rotate(Math.PI);
  const s = size / 2;
  ctx.fillStyle = suitColor(suit);

  ctx.beginPath();
  if (suit === 'H') {
    ctx.moveTo(0, s * 0.88);
    ctx.bezierCurveTo(-s * 1.15, s * 0.15, -s * 1.05, -s * 0.92, -s * 0.38, -s * 0.92);
    ctx.bezierCurveTo(-s * 0.1, -s * 0.92, 0, -s * 0.62, 0, -s * 0.45);
    ctx.bezierCurveTo(0, -s * 0.62, s * 0.1, -s * 0.92, s * 0.38, -s * 0.92);
    ctx.bezierCurveTo(s * 1.05, -s * 0.92, s * 1.15, s * 0.15, 0, s * 0.88);
  } else if (suit === 'D') {
    ctx.moveTo(0, -s * 0.98);
    ctx.quadraticCurveTo(s * 0.4, -s * 0.35, s * 0.86, 0);
    ctx.quadraticCurveTo(s * 0.4, s * 0.35, 0, s * 0.98);
    ctx.quadraticCurveTo(-s * 0.4, s * 0.35, -s * 0.86, 0);
    ctx.quadraticCurveTo(-s * 0.4, -s * 0.35, 0, -s * 0.98);
  } else if (suit === 'S') {
    ctx.moveTo(0, -s * 0.98);
    ctx.bezierCurveTo(s * 0.95, -s * 0.15, s * 1.05, s * 0.48, s * 0.38, s * 0.56);
    ctx.bezierCurveTo(s * 0.15, s * 0.58, s * 0.08, s * 0.42, s * 0.08, s * 0.42);
    ctx.lineTo(s * 0.28, s * 0.96);
    ctx.lineTo(-s * 0.28, s * 0.96);
    ctx.lineTo(-s * 0.08, s * 0.42);
    ctx.bezierCurveTo(-s * 0.08, s * 0.42, -s * 0.15, s * 0.58, -s * 0.38, s * 0.56);
    ctx.bezierCurveTo(-s * 1.05, s * 0.48, -s * 0.95, -s * 0.15, 0, -s * 0.98);
  } else {
    // Club
    const r = s * 0.44;
    ctx.arc(0, -s * 0.42, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-s * 0.44, s * 0.12, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(s * 0.44, s * 0.12, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-s * 0.12, s * 0.2);
    ctx.lineTo(s * 0.12, s * 0.2);
    ctx.lineTo(s * 0.3, s * 0.96);
    ctx.lineTo(-s * 0.3, s * 0.96);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawLinenTexture(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.fillStyle = 'rgba(22, 40, 72, 0.025)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 6) {
    ctx.fillRect(x, 0, 1, h);
  }
  ctx.restore();
}

// Standard playing card pip coordinates in normalized inner box (-1..1 X, -1..1 Y)
const PIP_LAYOUTS: Record<number, Array<[number, number, boolean]>> = {
  2: [
    [0, -0.78, false],
    [0, 0.78, true],
  ],
  3: [
    [0, -0.78, false],
    [0, 0, false],
    [0, 0.78, true],
  ],
  4: [
    [-0.58, -0.78, false],
    [0.58, -0.78, false],
    [-0.58, 0.78, true],
    [0.58, 0.78, true],
  ],
  5: [
    [-0.58, -0.78, false],
    [0.58, -0.78, false],
    [0, 0, false],
    [-0.58, 0.78, true],
    [0.58, 0.78, true],
  ],
  6: [
    [-0.58, -0.78, false],
    [0.58, -0.78, false],
    [-0.58, 0, false],
    [0.58, 0, false],
    [-0.58, 0.78, true],
    [0.58, 0.78, true],
  ],
  7: [
    [-0.58, -0.78, false],
    [0.58, -0.78, false],
    [0, -0.39, false],
    [-0.58, 0, false],
    [0.58, 0, false],
    [-0.58, 0.78, true],
    [0.58, 0.78, true],
  ],
  8: [
    [-0.58, -0.78, false],
    [0.58, -0.78, false],
    [0, -0.39, false],
    [-0.58, 0, false],
    [0.58, 0, false],
    [0, 0.39, true],
    [-0.58, 0.78, true],
    [0.58, 0.78, true],
  ],
  9: [
    [-0.58, -0.82, false],
    [0.58, -0.82, false],
    [-0.58, -0.28, false],
    [0.58, -0.28, false],
    [0, 0, false],
    [-0.58, 0.28, true],
    [0.58, 0.28, true],
    [-0.58, 0.82, true],
    [0.58, 0.82, true],
  ],
  10: [
    [-0.58, -0.82, false],
    [0.58, -0.82, false],
    [0, -0.53, false],
    [-0.58, -0.28, false],
    [0.58, -0.28, false],
    [-0.58, 0.28, true],
    [0.58, 0.28, true],
    [0, 0.53, true],
    [-0.58, 0.82, true],
    [0.58, 0.82, true],
  ],
};

function drawRoyalCrest(ctx: CanvasRenderingContext2D, card: Card) {
  const red = isRedSuit(card.suit);
  const primary = red ? '#c81920' : '#182b4f';
  const secondary = red ? '#f59e0b' : '#eab308';

  const fx = 46;
  const fy = 58;
  const fw = CARD_W - fx * 2;
  const fh = CARD_H - fy * 2;

  // Royal cream panel with double gold/suit border
  const grad = ctx.createLinearGradient(fx, fy, fx, fy + fh);
  grad.addColorStop(0, '#fffaf0');
  grad.addColorStop(0.5, '#fef3db');
  grad.addColorStop(1, '#fffaf0');
  ctx.fillStyle = grad;
  roundRectPath(ctx, fx, fy, fw, fh, 12);
  ctx.fill();

  ctx.strokeStyle = secondary;
  ctx.lineWidth = 4;
  roundRectPath(ctx, fx, fy, fw, fh, 12);
  ctx.stroke();

  ctx.strokeStyle = primary;
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, fx + 5, fy + 5, fw - 10, fh - 10, 8);
  ctx.stroke();

  // Diagonal banner ribbon behind crest
  ctx.save();
  roundRectPath(ctx, fx + 6, fy + 6, fw - 12, fh - 12, 7);
  ctx.clip();
  ctx.fillStyle = red ? 'rgba(214,31,38,0.1)' : 'rgba(20,38,76,0.1)';
  ctx.beginPath();
  ctx.moveTo(fx, fy + fh * 0.62);
  ctx.lineTo(fx + fw, fy + fh * 0.34);
  ctx.lineTo(fx + fw, fy + fh * 0.68);
  ctx.lineTo(fx, fy + fh * 0.96);
  ctx.closePath();
  ctx.fill();

  // Subtle sunburst rays
  const cx = CARD_W / 2;
  const cy = CARD_H / 2;
  ctx.strokeStyle = red ? 'rgba(234,179,8,0.22)' : 'rgba(234,179,8,0.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * 140, cy + Math.sin(ang) * 140);
    ctx.stroke();
  }
  ctx.restore();

  // Shield emblem
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = primary;
  ctx.strokeStyle = secondary;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -68);
  ctx.lineTo(54, -46);
  ctx.lineTo(48, 22);
  ctx.quadraticCurveTo(38, 56, 0, 72);
  ctx.quadraticCurveTo(-38, 56, -48, 22);
  ctx.lineTo(-54, -46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crown silhouette on top for K/Q/J
  ctx.fillStyle = '#ffd140';
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2;
  if (card.rank === 'K') {
    ctx.beginPath();
    ctx.moveTo(-36, -64);
    ctx.lineTo(-38, -88);
    ctx.lineTo(-16, -74);
    ctx.lineTo(0, -98);
    ctx.lineTo(16, -74);
    ctx.lineTo(38, -88);
    ctx.lineTo(36, -64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (card.rank === 'Q') {
    ctx.beginPath();
    ctx.moveTo(-32, -64);
    ctx.lineTo(-26, -86);
    ctx.lineTo(-10, -72);
    ctx.lineTo(0, -92);
    ctx.lineTo(10, -72);
    ctx.lineTo(26, -86);
    ctx.lineTo(32, -64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff4b55';
    ctx.beginPath();
    ctx.arc(0, -78, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Jack feather cap emblem
    ctx.beginPath();
    ctx.moveTo(-30, -64);
    ctx.quadraticCurveTo(0, -92, 30, -64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(16, -84, 14, 5, -0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // Big ornate letter inside shield
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 58px "Fredoka", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(card.rank, 0, -2);

  // Small suit beneath letter
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.arc(0, 42, 16, 0, Math.PI * 2);
  ctx.fill();
  drawSuitSymbol(ctx, card.suit, 0, 42, 22, false);
  ctx.restore();
}

function drawAceCenter(ctx: CanvasRenderingContext2D, card: Card) {
  const cx = CARD_W / 2;
  const cy = CARD_H / 2;
  const red = isRedSuit(card.suit);

  // Ornate concentric wreath ring
  ctx.save();
  ctx.translate(cx, cy);
  const ringGrad = ctx.createRadialGradient(0, 0, 26, 0, 0, 82);
  ringGrad.addColorStop(0, red ? 'rgba(214,31,38,0.08)' : 'rgba(20,30,46,0.08)');
  ringGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 84, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#d99a1e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 68, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([4, 6]);
  ctx.strokeStyle = red ? 'rgba(214,31,38,0.45)' : 'rgba(20,30,46,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 76, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  drawSuitSymbol(ctx, card.suit, cx, cy, 94, false);
}

export function renderCardFaceCanvas(card: Card): HTMLCanvasElement {
  const cached = faceCanvasCache.get(card.id);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d')!;

  // White linen card body with crisp edge
  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, 2, 2, CARD_W - 4, CARD_H - 4, 22);
  ctx.fill();

  const paperGrad = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  paperGrad.addColorStop(0, '#ffffff');
  paperGrad.addColorStop(0.55, '#fbfaf5');
  paperGrad.addColorStop(1, '#f0ece1');
  ctx.fillStyle = paperGrad;
  roundRectPath(ctx, 5, 5, CARD_W - 10, CARD_H - 10, 19);
  ctx.fill();

  ctx.save();
  roundRectPath(ctx, 5, 5, CARD_W - 10, CARD_H - 10, 19);
  ctx.clip();
  drawLinenTexture(ctx, CARD_W, CARD_H);
  ctx.restore();

  // Outer card frame stroke
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  roundRectPath(ctx, 3, 3, CARD_W - 6, CARD_H - 6, 21);
  ctx.stroke();

  // Top-left & bottom-right corner indices
  const drawCorner = (invert: boolean) => {
    ctx.save();
    if (invert) {
      ctx.translate(CARD_W, CARD_H);
      ctx.rotate(Math.PI);
    }
    ctx.fillStyle = suitColor(card.suit);
    const fontSize = card.rank === '10' ? 40 : 46;
    ctx.font = `800 ${fontSize}px "Fredoka", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(card.rank, 32, 16);
    drawSuitSymbol(ctx, card.suit, 32, 74, 28, false);
    ctx.restore();
  };
  drawCorner(false);
  drawCorner(true);

  // Center artwork
  if (card.rankIdx === 0) {
    drawAceCenter(ctx, card);
  } else if (card.rankIdx >= 10) {
    drawRoyalCrest(ctx, card);
  } else {
    const numeric = card.rankIdx + 1;
    const layout = PIP_LAYOUTS[numeric] ?? [];
    const rx = 56;
    const ry = 104;
    const pipSize = numeric >= 8 ? 38 : 44;
    for (const [nx, ny, inv] of layout) {
      drawSuitSymbol(ctx, card.suit, CARD_W / 2 + nx * rx, CARD_H / 2 + ny * ry, pipSize, inv);
    }
  }

  faceCanvasCache.set(card.id, canvas);
  return canvas;
}

export function renderCardBackCanvas(): HTMLCanvasElement {
  if (backCanvasCache) return backCanvasCache;

  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d')!;

  // White card stock border
  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, 2, 2, CARD_W - 4, CARD_H - 4, 22);
  ctx.fill();

  ctx.strokeStyle = '#d1d9e6';
  ctx.lineWidth = 3;
  roundRectPath(ctx, 3, 3, CARD_W - 6, CARD_H - 6, 21);
  ctx.stroke();

  // Deep crimson/navy back panel
  const pad = 16;
  const bg = ctx.createLinearGradient(pad, pad, CARD_W - pad, CARD_H - pad);
  bg.addColorStop(0, '#c81c28');
  bg.addColorStop(0.5, '#9d0f1d');
  bg.addColorStop(1, '#680814');
  ctx.fillStyle = bg;
  roundRectPath(ctx, pad, pad, CARD_W - pad * 2, CARD_H - pad * 2, 14);
  ctx.fill();

  // Geometric diamond trellis pattern
  ctx.save();
  roundRectPath(ctx, pad, pad, CARD_W - pad * 2, CARD_H - pad * 2, 14);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 214, 92, 0.24)';
  ctx.lineWidth = 2;
  for (let i = -CARD_H; i < CARD_W + CARD_H; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + CARD_H, CARD_H);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, CARD_H);
    ctx.lineTo(i + CARD_H, 0);
    ctx.stroke();
  }

  // Gloss highlight sheen
  const sheen = ctx.createLinearGradient(0, 0, CARD_W, CARD_H * 0.65);
  sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.restore();

  // Double gold inner frame
  ctx.strokeStyle = '#ffd553';
  ctx.lineWidth = 5;
  roundRectPath(ctx, pad + 6, pad + 6, CARD_W - (pad + 6) * 2, CARD_H - (pad + 6) * 2, 10);
  ctx.stroke();

  // Central tilted BLUFF! oval medallion
  ctx.save();
  ctx.translate(CARD_W / 2, CARD_H / 2);
  ctx.rotate(-0.18);

  ctx.fillStyle = '#0e2854';
  ctx.strokeStyle = '#ffe073';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 86, 48, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffd84d';
  ctx.strokeStyle = '#60040c';
  ctx.lineWidth = 4;
  ctx.font = '700 42px "Fredoka", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText('BLUFF!', 0, 2);
  ctx.fillText('BLUFF!', 0, 2);
  ctx.restore();

  backCanvasCache = canvas;
  return canvas;
}

export function getCardFaceDataUrl(card: Card): string {
  const cached = faceDataUrlCache.get(card.id);
  if (cached) return cached;
  const url = renderCardFaceCanvas(card).toDataURL('image/png');
  faceDataUrlCache.set(card.id, url);
  return url;
}

export function getCardBackDataUrl(): string {
  if (backDataUrlCache) return backDataUrlCache;
  backDataUrlCache = renderCardBackCanvas().toDataURL('image/png');
  return backDataUrlCache;
}
