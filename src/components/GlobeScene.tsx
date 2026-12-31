import React, { useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { renderCardBackCanvas, renderCardFaceCanvas } from '../game/cardTextures';
import { Card, RevealedCard, ThrowableId } from '../game/types';

export type SceneCameraMode = 'lobby' | 'room' | 'playing' | 'victory';

export interface GlobeSceneHandle {
  throwCardsToPile: (fromAngleRad: number, count: number, isSelf?: boolean) => void;
  triggerChallengeFlip: (revealedCards: RevealedCard[], loserAngleRad: number, wasBluff: boolean) => void;
  sweepPileToSeat: (toAngleRad: number, count: number) => void;
  launchThrowable: (fromAngleRad: number, toAngleRad: number, item: ThrowableId) => void;
  triggerVictoryBurst: () => void;
  triggerCameraShake: (amount?: number) => void;
}

interface GlobeSceneProps {
  cameraMode: SceneCameraMode;
  topDownView: boolean;
  pileCount: number;
  activeSeatAngleRad: number;
  isChallengeWindow: boolean;
  reducedMotion?: boolean;
}

const PLANET_RADIUS = 11.2;
const TABLE_Y = 11.38;
const CARD_W = 0.88;
const CARD_H = 1.24;
const CARD_T = 0.022;

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _euler = new THREE.Euler();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createGrassTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 20, size / 2, size / 2, size * 0.56);
  grad.addColorStop(0, '#5ec936');
  grad.addColorStop(0.55, '#42a827');
  grad.addColorStop(1, '#2b821d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle sunburst mowed lawn stripes
  ctx.save();
  ctx.translate(size / 2, size / 2);
  for (let i = 0; i < 16; i++) {
    ctx.rotate((Math.PI * 2) / 16);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,210,0.065)' : 'rgba(10,50,12,0.06)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, size * 0.65, 0, (Math.PI * 2) / 16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Tactile organic grass speckles
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(180,255,130,0.14)' : 'rgba(18,75,18,0.16)';
    ctx.fillRect(x, y, 2, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCenterEmblemTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Lush circular arena felt/turf medallion
  const bg = ctx.createRadialGradient(cx, cy, 30, cx, cy, 248);
  bg.addColorStop(0, '#55c633');
  bg.addColorStop(0.68, '#369920');
  bg.addColorStop(0.92, '#227018');
  bg.addColorStop(1, '#185412');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, 248, 0, Math.PI * 2);
  ctx.fill();

  // Subtle concentric grass rings
  ctx.strokeStyle = 'rgba(255,255,210,0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 212, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,215,90,0.55)';
  ctx.lineWidth = 6;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.arc(cx, cy, 186, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Embossed four card suits around the ring
  const suits = ['♠', '♥', '♦', '♣'];
  ctx.font = 'bold 40px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 - Math.PI / 4;
    const sx = cx + Math.cos(ang) * 148;
    const sy = cy + Math.sin(ang) * 148;
    ctx.fillStyle = i === 1 || i === 2 ? 'rgba(255,220,160,0.34)' : 'rgba(20,70,20,0.38)';
    ctx.fillText(suits[i], sx, sy);
  }

  // Embossed grass BLUFF! emblem in the center
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.14);

  ctx.fillStyle = 'rgba(18, 66, 16, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 132, 68, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 240, 175, 0.42)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(0, 0, 128, 64, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(220, 255, 190, 0.35)';
  ctx.font = '700 66px "Fredoka", system-ui, sans-serif';
  ctx.fillText('BLUFF!', 0, 4);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStylizedTree(seed: number): THREE.Group {
  const group = new THREE.Group();
  const s = 0.85 + ((seed * 37) % 100) / 320;
  // Base dirt/moss collar
  const mound = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.56, 0.14, 7),
    new THREE.MeshStandardMaterial({ color: 0x3b8c28, roughness: 0.92 }),
  );
  mound.position.y = 0.07;
  group.add(mound);

  // Trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.19, 0.85, 6),
    new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.94 }),
  );
  trunk.position.y = 0.45;
  trunk.castShadow = true;
  group.add(trunk);

  // Three layered faceted pine/arcade crowns with distinct tint/roughness
  const hues = [0x2ea02a, 0x3fbe31, 0x5cd842];
  const tiers = [
    { y: 1.05, r: 0.72, h: 0.95 },
    { y: 1.62, r: 0.55, h: 0.84 },
    { y: 2.1, r: 0.36, h: 0.68 },
  ];
  tiers.forEach((tier, i) => {
    const foliage = new THREE.Mesh(
      new THREE.ConeGeometry(tier.r, tier.h, 7),
      new THREE.MeshStandardMaterial({
        color: hues[i],
        roughness: 0.72 - i * 0.08,
        flatShading: true,
      }),
    );
    foliage.position.y = tier.y;
    foliage.rotation.y = seed + i * 0.7;
    foliage.castShadow = true;
    foliage.receiveShadow = true;
    group.add(foliage);
  });

  group.scale.setScalar(s);
  return group;
}

function buildBroadTree(seed: number): THREE.Group {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.2, 0.9, 7),
    new THREE.MeshStandardMaterial({ color: 0x8b572a, roughness: 0.92 }),
  );
  trunk.position.y = 0.45;
  trunk.castShadow = true;
  group.add(trunk);

  const canopyColors = [0x46b82d, 0x62d93d, 0x369a24];
  const offsets: Array<[number, number, number, number]> = [
    [0, 1.25, 0, 0.62],
    [0.36, 1.05, 0.2, 0.44],
    [-0.34, 1.08, -0.18, 0.46],
    [0.08, 1.55, -0.12, 0.4],
  ];
  offsets.forEach(([x, y, z, r], i) => {
    const puff = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r, 1),
      new THREE.MeshStandardMaterial({
        color: canopyColors[i % canopyColors.length],
        roughness: 0.68,
        flatShading: true,
      }),
    );
    puff.position.set(x, y, z);
    puff.castShadow = true;
    group.add(puff);
  });
  group.scale.setScalar(0.85 + ((seed * 19) % 100) / 300);
  return group;
}

function buildWindmill(): { group: THREE.Group; rotor: THREE.Group } {
  const group = new THREE.Group();
  // Stone base plinth
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.68, 0.35, 8),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88, flatShading: true }),
  );
  base.position.y = 0.175;
  base.castShadow = true;
  group.add(base);

  // Cream plastered tower
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.5, 1.55, 8),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78, flatShading: true }),
  );
  tower.position.y = 1.08;
  tower.castShadow = true;
  group.add(tower);

  // Crimson domed roof cap
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(0.44, 0.58, 8),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, flatShading: true }),
  );
  roof.position.y = 2.08;
  roof.castShadow = true;
  group.add(roof);

  // Wooden door accent
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.38, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }),
  );
  door.position.set(0, 0.44, 0.47);
  group.add(door);

  // Spinning sail rotor
  const rotor = new THREE.Group();
  rotor.position.set(0, 1.68, 0.42);
  const hub = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.6, roughness: 0.28 }),
  );
  rotor.add(hub);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.85 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group();
    blade.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.15, 0.04), woodMat);
    spar.position.y = 0.58;
    blade.add(spar);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 0.015), sailMat);
    cloth.position.set(0.13, 0.66, 0.01);
    blade.add(cloth);
    rotor.add(blade);
  }
  group.add(rotor);
  return { group, rotor };
}

function buildLighthouse(): THREE.Group {
  const group = new THREE.Group();
  const rock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.72, 0.32, 7),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.92, flatShading: true }),
  );
  rock.position.y = 0.16;
  group.add(rock);

  const bandHeights = [0.42, 0.42, 0.42, 0.38];
  const bandColors = [0xf8fafc, 0xdc2626, 0xf8fafc, 0xdc2626];
  let curY = 0.32;
  bandHeights.forEach((bh, i) => {
    const rTop = 0.4 - (i + 1) * 0.04;
    const rBot = 0.4 - i * 0.04;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, bh, 10),
      new THREE.MeshStandardMaterial({ color: bandColors[i], roughness: 0.55 }),
    );
    seg.position.y = curY + bh / 2;
    seg.castShadow = true;
    group.add(seg);
    curY += bh;
  });

  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.28, 0.09, 10),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.45, roughness: 0.38 }),
  );
  deck.position.y = curY + 0.04;
  group.add(deck);

  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.28, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfff49c,
      emissive: 0xffc83b,
      emissiveIntensity: 1.2,
      roughness: 0.15,
    }),
  );
  lantern.position.y = curY + 0.22;
  group.add(lantern);

  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.26, 0.32, 10),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.38 }),
  );
  cap.position.y = curY + 0.5;
  group.add(cap);

  return group;
}

function buildStoneArch(): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85, flatShading: true });
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.9, 0.26), stoneMat);
  left.position.set(-0.42, 0.45, 0);
  left.castShadow = true;
  group.add(left);
  const right = left.clone();
  right.position.x = 0.42;
  group.add(right);
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.13, 6, 12, Math.PI),
    stoneMat,
  );
  arch.position.y = 0.86;
  arch.castShadow = true;
  group.add(arch);
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.34, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }),
  );
  banner.position.set(0, 1.44, 0);
  group.add(banner);
  return group;
}

function buildCloudCluster(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
    emissive: 0xdff4ff,
    emissiveIntensity: 0.22,
  });
  const puffs: Array<[number, number, number, number]> = [
    [0, 0.1, 0, 0.92],
    [-0.82, -0.08, 0.12, 0.7],
    [0.85, -0.05, -0.1, 0.72],
    [-0.35, 0.36, -0.18, 0.6],
    [0.42, 0.32, 0.15, 0.62],
  ];
  puffs.forEach(([x, y, z, r]) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), mat);
    m.position.set(x, y, z);
    m.scale.set(1.15, 0.74, 0.92);
    g.add(m);
  });
  g.scale.setScalar(scale);
  return g;
}

function buildThrowableMesh(item: ThrowableId): THREE.Group {
  const g = new THREE.Group();
  if (item === 'egg') {
    const egg = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xfff8e1, roughness: 0.35 }),
    );
    egg.scale.set(0.82, 1.18, 0.82);
    g.add(egg);
  } else if (item === 'cake') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.34, 0.24, 14),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.72 }),
    );
    const frosting = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.33, 0.12, 14),
      new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.32 }),
    );
    frosting.position.y = 0.14;
    const cherry = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.18 }),
    );
    cherry.position.y = 0.27;
    g.add(base, frosting, cherry);
  } else if (item === 'tomato') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.29, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xef2e24, roughness: 0.28 }),
    );
    body.scale.set(1.1, 0.86, 1.1);
    const stem = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.12, 5),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65 }),
    );
    stem.position.y = 0.26;
    stem.rotation.x = Math.PI;
    g.add(body, stem);
  } else if (item === 'snowball') {
    const ball = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.29, 2),
      new THREE.MeshStandardMaterial({ color: 0xf0f9ff, roughness: 0.86, emissive: 0xb9e5ff, emissiveIntensity: 0.15 }),
    );
    g.add(ball);
  } else if (item === 'rose') {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.56, 6),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72 }),
    );
    const bud = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.2, 0),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.35 }),
    );
    bud.position.y = 0.28;
    g.add(stem, bud);
  } else {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.48, 10),
      new THREE.MeshStandardMaterial({ color: 0xffc824, metalness: 0.4, roughness: 0.3 }),
    );
    cone.rotation.z = Math.PI / 4;
    g.add(cone);
  }
  return g;
}

function getThrowableBurstColor(item: ThrowableId): number[] {
  switch (item) {
    case 'egg':
      return [0xfff8e1, 0xfacc15, 0xf59e0b];
    case 'cake':
      return [0xf472b6, 0xffffff, 0xfde68a, 0xef4444];
    case 'tomato':
      return [0xef2e24, 0xff6b5a, 0x22c55e];
    case 'snowball':
      return [0xffffff, 0xbae6fd, 0x7dd3fc];
    case 'rose':
      return [0xe11d48, 0xfda4af, 0x22c55e];
    case 'confetti':
      return [0xfbbf24, 0x3b82f6, 0xef4444, 0x22c55e, 0xa855f7];
  }
}

interface FlightCard {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  peakY: number;
  elapsed: number;
  duration: number;
  spinSpeed: THREE.Vector3;
  targetYaw: number;
}

interface RevealCardAnim {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  mid: THREE.Vector3;
  end: THREE.Vector3;
  elapsed: number;
  flipTime: number;
  holdTime: number;
  sweepTime: number;
  isMatch: boolean;
}

interface ThrowableAnim {
  group: THREE.Group;
  start: THREE.Vector3;
  end: THREE.Vector3;
  elapsed: number;
  duration: number;
  item: ThrowableId;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

interface CoinAnim {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotSpeed: number;
  life: number;
  maxLife: number;
  active: boolean;
}

export const GlobeScene = React.forwardRef<GlobeSceneHandle, GlobeSceneProps>(
  ({ cameraMode, topDownView, pileCount, activeSeatAngleRad, isChallengeWindow, reducedMotion = false }, ref) => {
    const mountRef = useRef<HTMLDivElement | null>(null);

    // Keep latest props in refs so the Three.js scene mounts ONCE and never resets
    const propsRef = useRef({
      cameraMode,
      topDownView,
      pileCount,
      activeSeatAngleRad,
      isChallengeWindow,
      reducedMotion,
    });
    propsRef.current = {
      cameraMode,
      topDownView,
      pileCount,
      activeSeatAngleRad,
      isChallengeWindow,
      reducedMotion,
    };

    const actionsRef = useRef<GlobeSceneHandle>({
      throwCardsToPile: () => {},
      triggerChallengeFlip: () => {},
      sweepPileToSeat: () => {},
      launchThrowable: () => {},
      triggerVictoryBurst: () => {},
      triggerCameraShake: () => {},
    });

    useImperativeHandle(ref, () => ({
      throwCardsToPile: (a, c, s) => actionsRef.current.throwCardsToPile(a, c, s),
      triggerChallengeFlip: (r, l, w) => actionsRef.current.triggerChallengeFlip(r, l, w),
      sweepPileToSeat: (a, c) => actionsRef.current.sweepPileToSeat(a, c),
      launchThrowable: (f, t, i) => actionsRef.current.launchThrowable(f, t, i),
      triggerVictoryBurst: () => actionsRef.current.triggerVictoryBurst(),
      triggerCameraShake: (amt) => actionsRef.current.triggerCameraShake(amt),
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();
      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x4eb8ff);
      scene.fog = new THREE.Fog(0x7fd4ff, 26, 74);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmremGenerator.dispose();

      const camera = new THREE.PerspectiveCamera(
        42,
        (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
        0.1,
        140,
      );
      camera.position.set(0, 14.5, 13.5);
      camera.lookAt(0, 10.6, 0);

      // Sunlit sky dome shader
      const skyGeo = new THREE.SphereGeometry(85, 24, 16);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          topColor: { value: new THREE.Color(0x1178e6) },
          midColor: { value: new THREE.Color(0x4ec3ff) },
          horizonColor: { value: new THREE.Color(0xdcf6ff) },
          sunDir: { value: new THREE.Vector3(0.45, 0.52, -0.72).normalize() },
        },
        vertexShader: `
          varying vec3 vWorldDir;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldDir = normalize(position);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 midColor;
          uniform vec3 horizonColor;
          uniform vec3 sunDir;
          varying vec3 vWorldDir;
          void main() {
            vec3 d = normalize(vWorldDir);
            float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
            vec3 col = mix(horizonColor, midColor, smoothstep(0.32, 0.62, h));
            col = mix(col, topColor, smoothstep(0.60, 0.98, h));
            float sunDot = max(dot(d, sunDir), 0.0);
            col += vec3(1.0, 0.96, 0.78) * pow(sunDot, 22.0) * 0.35;
            col += vec3(1.0, 0.99, 0.92) * pow(sunDot, 260.0) * 0.9;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const skyMesh = new THREE.Mesh(skyGeo, skyMat);
      scene.add(skyMesh);

      // Warm/cool 3-point sunlit lighting rig (<= 1 shadow caster)
      const hemiLight = new THREE.HemisphereLight(0xaee6ff, 0x38852b, 0.95);
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(0xfff1cc, 1.9);
      sunLight.position.set(10, 24, 9);
      sunLight.castShadow = !isSoftwareGl;
      if (!isSoftwareGl) {
        sunLight.shadow.mapSize.set(1024, 1024);
        sunLight.shadow.camera.near = 6;
        sunLight.shadow.camera.far = 36;
        const d = 10;
        sunLight.shadow.camera.left = -d;
        sunLight.shadow.camera.right = d;
        sunLight.shadow.camera.top = d;
        sunLight.shadow.camera.bottom = -d;
        sunLight.shadow.bias = -0.0005;
        sunLight.shadow.normalBias = 0.02;
      }
      scene.add(sunLight);

      const rimLight = new THREE.DirectionalLight(0x7fd4ff, 0.65);
      rimLight.position.set(-12, 16, -12);
      scene.add(rimLight);

      // === SUNLIT GREEN GLOBE WORLD ===
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const grassTex = createGrassTexture();
      grassTex.anisotropy = maxAniso;
      const emblemTex = createCenterEmblemTexture();
      emblemTex.anisotropy = maxAniso;

      const worldGroup = new THREE.Group();
      scene.add(worldGroup);

      // Main planet sphere
      const planetGeo = new THREE.SphereGeometry(PLANET_RADIUS, 36, 28);
      const planetMat = new THREE.MeshStandardMaterial({
        map: grassTex,
        color: 0xffffff,
        roughness: 0.86,
        metalness: 0.02,
      });
      const planet = new THREE.Mesh(planetGeo, planetMat);
      planet.receiveShadow = true;
      worldGroup.add(planet);

      // Soft decorative turquoise ocean bands on the far lower flanks
      const oceanRing = new THREE.Mesh(
        new THREE.TorusGeometry(PLANET_RADIUS - 0.16, 0.55, 8, 36),
        new THREE.MeshStandardMaterial({ color: 0x22b8e6, roughness: 0.25, metalness: 0.15 }),
      );
      oceanRing.rotation.x = Math.PI / 2;
      oceanRing.position.y = 4.2;
      worldGroup.add(oceanRing);

      // Flat-topped lush green tabletop cushion right at the north pole (y = TABLE_Y)
      const plateauGroup = new THREE.Group();
      scene.add(plateauGroup);

      const plateauBase = new THREE.Mesh(
        new THREE.CylinderGeometry(4.45, 5.45, 1.35, 36),
        new THREE.MeshStandardMaterial({ color: 0x3da124, roughness: 0.84 }),
      );
      plateauBase.position.y = TABLE_Y - 0.69;
      plateauBase.receiveShadow = true;
      plateauGroup.add(plateauBase);

      // Crisp embossed BLUFF! center emblem disc (offset +0.02 to prevent Z-fighting)
      const emblemMat = new THREE.MeshStandardMaterial({
        map: emblemTex,
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const emblemDisc = new THREE.Mesh(new THREE.CylinderGeometry(3.38, 3.44, 0.08, 44), emblemMat);
      emblemDisc.position.y = TABLE_Y + 0.02;
      emblemDisc.receiveShadow = true;
      plateauGroup.add(emblemDisc);

      // Gleaming metallic gold rim ring framing the tabletop emblem
      const goldRimMat = new THREE.MeshStandardMaterial({
        color: 0xffc83b,
        metalness: 0.82,
        roughness: 0.22,
      });
      const goldRim = new THREE.Mesh(new THREE.TorusGeometry(3.46, 0.1, 12, 56), goldRimMat);
      goldRim.rotation.x = Math.PI / 2;
      goldRim.position.y = TABLE_Y + 0.04;
      plateauGroup.add(goldRim);

      // Floating 3D glowing clockwise directional turn ring + animated chevron arrowheads
      const turnRingGroup = new THREE.Group();
      turnRingGroup.position.y = TABLE_Y + 0.14;
      plateauGroup.add(turnRingGroup);

      const ringTrackMat = new THREE.MeshStandardMaterial({
        color: 0xffe46b,
        emissive: 0xffb703,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.55,
        transparent: true,
        opacity: 0.85,
      });
      const turnTrack = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.045, 10, 56), ringTrackMat);
      turnTrack.rotation.x = Math.PI / 2;
      turnRingGroup.add(turnTrack);

      const chevronMat = new THREE.MeshStandardMaterial({
        color: 0xfff5a8,
        emissive: 0xffaa00,
        emissiveIntensity: 0.95,
        roughness: 0.2,
      });
      const chevronShape = new THREE.Shape();
      chevronShape.moveTo(0, 0.22);
      chevronShape.lineTo(0.22, -0.14);
      chevronShape.lineTo(0.08, -0.14);
      chevronShape.lineTo(0, 0.02);
      chevronShape.lineTo(-0.08, -0.14);
      chevronShape.lineTo(-0.22, -0.14);
      chevronShape.closePath();
      const chevronGeo = new THREE.ExtrudeGeometry(chevronShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
      chevronGeo.rotateX(-Math.PI / 2);

      const chevronCount = 6;
      for (let i = 0; i < chevronCount; i++) {
        const ang = (i / chevronCount) * Math.PI * 2;
        const chev = new THREE.Mesh(chevronGeo, chevronMat);
        chev.position.set(Math.cos(ang) * 2.38, 0.04, Math.sin(ang) * 2.38);
        // Point clockwise tangent around Y axis
        chev.rotation.y = -ang;
        turnRingGroup.add(chev);
      }

      // Active seat glowing marker beacon orbiting the rim
      const seatBeacon = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.56, 4),
        new THREE.MeshStandardMaterial({
          color: 0xffea70,
          emissive: 0xffb703,
          emissiveIntensity: 1.1,
          roughness: 0.2,
        }),
      );
      seatBeacon.rotation.x = Math.PI;
      seatBeacon.position.set(0, TABLE_Y + 0.85, 3.6);
      plateauGroup.add(seatBeacon);

      // Expanding 3D shockwave ring for CALL BLUFF!
      const shockwaveMat = new THREE.MeshBasicMaterial({
        color: 0xffe066,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const shockwave = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.05, 40), shockwaveMat);
      shockwave.rotation.x = -Math.PI / 2;
      shockwave.position.y = TABLE_Y + 0.24;
      scene.add(shockwave);
      let shockwaveProgress = 1;

      // Grounded props around the globe perimeter (trees, windmill, lighthouse, stone arch)
      const propsGroup = new THREE.Group();
      scene.add(propsGroup);
      let windmillRotor: THREE.Group | null = null;

      const placeOnGlobe = (obj: THREE.Object3D, polarDeg: number, azimuthDeg: number, sink = 0.06) => {
        const phi = THREE.MathUtils.degToRad(polarDeg);
        const theta = THREE.MathUtils.degToRad(azimuthDeg);
        const r = PLANET_RADIUS - sink;
        const pos = new THREE.Vector3(
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.cos(phi),
          r * Math.sin(phi) * Math.sin(theta),
        );
        obj.position.copy(pos);
        const normal = pos.clone().normalize();
        obj.quaternion.setFromUnitVectors(_up, normal);
        propsGroup.add(obj);
      };

      // Ring of stylized trees & miniature landmarks framing the sunlit horizon
      const treeSpots: Array<[number, number, boolean]> = [
        [28, 22, true],
        [30, 48, false],
        [29, 76, true],
        [32, 108, false],
        [28, 140, true],
        [31, 168, false],
        [29, 202, true],
        [32, 234, false],
        [28, 268, true],
        [31, 298, false],
        [29, 326, true],
        [33, 350, false],
        [40, 12, true],
        [42, 62, true],
        [41, 122, false],
        [43, 188, true],
        [40, 248, false],
        [42, 310, true],
      ];
      treeSpots.forEach(([polar, az, pine], i) => {
        const tree = pine ? buildStylizedTree(i + 1) : buildBroadTree(i + 1);
        placeOnGlobe(tree, polar, az, 0.08);
      });

      const windmill = buildWindmill();
      windmillRotor = windmill.rotor;
      placeOnGlobe(windmill.group, 31, -55, 0.06);

      const lighthouse = buildLighthouse();
      placeOnGlobe(lighthouse, 32, -130, 0.06);

      const stoneArch = buildStoneArch();
      placeOnGlobe(stoneArch, 30, 15, 0.08);

      // Drifting 3D volumetric cloud clusters
      const cloudsGroup = new THREE.Group();
      scene.add(cloudsGroup);
      const cloudData: Array<{ mesh: THREE.Group; radius: number; angle: number; speed: number; y: number }> = [];
      for (let i = 0; i < 8; i++) {
        const c = buildCloudCluster(0.72 + (i % 3) * 0.25);
        const angle = (i / 8) * Math.PI * 2;
        const radius = 14.5 + (i % 2) * 3.2;
        const y = 10.6 + (i % 3) * 1.4;
        c.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        cloudsGroup.add(c);
        cloudData.push({ mesh: c, radius, angle, speed: 0.018 + (i % 3) * 0.008, y });
      }

      // Soft circular golden floating light motes
      const moteCanvas = document.createElement('canvas');
      moteCanvas.width = 64;
      moteCanvas.height = 64;
      const mCtx = moteCanvas.getContext('2d')!;
      const mGrad = mCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
      mGrad.addColorStop(0, 'rgba(255, 250, 200, 1)');
      mGrad.addColorStop(0.45, 'rgba(255, 232, 130, 0.65)');
      mGrad.addColorStop(1, 'rgba(255, 220, 100, 0)');
      mCtx.fillStyle = mGrad;
      mCtx.fillRect(0, 0, 64, 64);
      const moteTex = new THREE.CanvasTexture(moteCanvas);
      moteTex.colorSpace = THREE.SRGBColorSpace;

      const moteCount = 52;
      const motePositions = new Float32Array(moteCount * 3);
      for (let i = 0; i < moteCount; i++) {
        const r = 4.5 + Math.random() * 10;
        const a = Math.random() * Math.PI * 2;
        motePositions[i * 3] = Math.cos(a) * r;
        motePositions[i * 3 + 1] = TABLE_Y + 0.5 + Math.random() * 5.8;
        motePositions[i * 3 + 2] = Math.sin(a) * r;
      }
      const moteGeo = new THREE.BufferGeometry();
      moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
      const moteMat = new THREE.PointsMaterial({
        map: moteTex,
        size: 0.44,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const motes = new THREE.Points(moteGeo, moteMat);
      scene.add(motes);

      // === 3D CARD ASSETS & CENTRAL PILE ===
      const cardBackTex = new THREE.CanvasTexture(renderCardBackCanvas());
      cardBackTex.colorSpace = THREE.SRGBColorSpace;
      cardBackTex.anisotropy = maxAniso;

      const cardEdgeMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.78 });
      const cardBackMat = new THREE.MeshStandardMaterial({ map: cardBackTex, roughness: 0.36, metalness: 0.06 });
      const cardGeo = new THREE.BoxGeometry(CARD_W, CARD_T, CARD_H);

      const faceTexCache = new Map<string, THREE.CanvasTexture>();
      const getCardFaceMat = (card: Card) => {
        let tex = faceTexCache.get(card.id);
        if (!tex) {
          tex = new THREE.CanvasTexture(renderCardFaceCanvas(card));
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = maxAniso;
          faceTexCache.set(card.id, tex);
        }
        return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.04 });
      };

      const makeCardMaterials = (faceMat: THREE.Material) => [
        cardEdgeMat,
        cardEdgeMat,
        faceMat, // +Y face up
        cardBackMat, // -Y face down
        cardEdgeMat,
        cardEdgeMat,
      ];

      // Pre-build central pile stack (max 24 visual cards representing pile height cleanly)
      const pileGroup = new THREE.Group();
      pileGroup.position.y = TABLE_Y + 0.05;
      scene.add(pileGroup);
      const pileMeshes: THREE.Mesh[] = [];
      for (let i = 0; i < 24; i++) {
        const mesh = new THREE.Mesh(cardGeo, makeCardMaterials(cardBackMat));
        mesh.position.set(
          Math.sin(i * 1.9) * 0.12,
          i * 0.026,
          Math.cos(i * 2.3) * 0.12,
        );
        mesh.rotation.y = Math.sin(i * 3.1) * 0.28;
        mesh.rotation.x = Math.PI; // face-down
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.visible = false;
        pileGroup.add(mesh);
        pileMeshes.push(mesh);
      }

      // Active animation lists
      const flights: FlightCard[] = [];
      const reveals: RevealCardAnim[] = [];
      const throwables: ThrowableAnim[] = [];

      // Pooled particle burst ring buffer (zero runtime geometry allocations)
      const burstGeo = new THREE.IcosahedronGeometry(0.11, 0);
      const burstPool: BurstParticle[] = [];
      for (let i = 0; i < 48; i++) {
        const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
        const mesh = new THREE.Mesh(burstGeo, mat);
        mesh.visible = false;
        scene.add(mesh);
        burstPool.push({
          mesh,
          vel: new THREE.Vector3(),
          rotVel: new THREE.Vector3(),
          life: 0,
          maxLife: 1,
          active: false,
        });
      }

      const spawnBurst = (pos: THREE.Vector3, colors: number[], count = 20) => {
        let spawned = 0;
        for (const p of burstPool) {
          if (p.active) continue;
          p.active = true;
          p.life = 0;
          p.maxLife = 0.65 + Math.random() * 0.45;
          p.mesh.visible = true;
          p.mesh.position.copy(pos);
          p.mesh.scale.setScalar(0.75 + Math.random() * 0.85);
          (p.mesh.material as THREE.MeshStandardMaterial).color.setHex(
            colors[Math.floor(Math.random() * colors.length)],
          );
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.6 + Math.random() * 3.2;
          p.vel.set(Math.cos(ang) * spd, 2.2 + Math.random() * 3.4, Math.sin(ang) * spd);
          p.rotVel.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
          spawned++;
          if (spawned >= count) break;
        }
      };

      // Victory 3D coin fountain pool
      const coinGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.06, 14);
      const coinMat = new THREE.MeshStandardMaterial({
        color: 0xffd026,
        emissive: 0x804000,
        emissiveIntensity: 0.22,
        metalness: 0.88,
        roughness: 0.18,
      });
      const coinPool: CoinAnim[] = [];
      for (let i = 0; i < 28; i++) {
        const mesh = new THREE.Mesh(coinGeo, coinMat);
        mesh.visible = false;
        mesh.rotation.x = Math.PI / 2;
        scene.add(mesh);
        coinPool.push({
          mesh,
          vel: new THREE.Vector3(),
          rotSpeed: 4 + Math.random() * 6,
          life: 0,
          maxLife: 2.2,
          active: false,
        });
      }

      const seatAngleToWorld = (angleRad: number, radius = 4.2, heightOffset = 0.7): THREE.Vector3 => {
        return new THREE.Vector3(
          Math.sin(angleRad) * radius,
          TABLE_Y + heightOffset,
          Math.cos(angleRad) * radius,
        );
      };

      let shakeTrauma = 0;

      // Wire imperative actions
      actionsRef.current = {
        throwCardsToPile: (fromAngleRad, count, isSelf) => {
          const cardsToLaunch = Math.min(4, Math.max(1, count));
          const startBase = isSelf
            ? new THREE.Vector3(0, TABLE_Y + 0.65, 5.4)
            : seatAngleToWorld(fromAngleRad, 4.15, 0.85);
          for (let i = 0; i < cardsToLaunch; i++) {
            const mesh = new THREE.Mesh(cardGeo, makeCardMaterials(cardBackMat));
            mesh.castShadow = true;
            mesh.position.copy(startBase);
            mesh.rotation.x = Math.PI;
            scene.add(mesh);
            flights.push({
              mesh,
              start: startBase.clone().add(new THREE.Vector3((i - (cardsToLaunch - 1) / 2) * 0.25, 0, 0)),
              end: new THREE.Vector3(
                (Math.random() - 0.5) * 0.35,
                TABLE_Y + 0.14 + Math.min(20, propsRef.current.pileCount) * 0.025,
                (Math.random() - 0.5) * 0.35,
              ),
              peakY: TABLE_Y + 2.35 + i * 0.18,
              elapsed: -i * 0.06,
              duration: 0.44,
              spinSpeed: new THREE.Vector3(0, (Math.random() - 0.5) * 8, 0),
              targetYaw: (Math.random() - 0.5) * 0.45,
            });
          }
        },
        triggerChallengeFlip: (revealedCards, loserAngleRad, wasBluff) => {
          shockwaveProgress = 0;
          shakeTrauma = 0.85;
          spawnBurst(
            new THREE.Vector3(0, TABLE_Y + 0.9, 0),
            wasBluff ? [0xef2e24, 0xffd54f, 0xffffff] : [0x22c55e, 0xffe066, 0xffffff],
            22,
          );
          const count = revealedCards.length;
          const spacing = Math.min(1.12, 3.6 / Math.max(1, count));
          const endPos = seatAngleToWorld(loserAngleRad, 4.3, 0.9);
          revealedCards.forEach((rc, i) => {
            const mesh = new THREE.Mesh(cardGeo, makeCardMaterials(getCardFaceMat(rc.card)));
            mesh.castShadow = true;
            const start = new THREE.Vector3(0, TABLE_Y + 0.25, 0);
            const mid = new THREE.Vector3((i - (count - 1) / 2) * spacing, TABLE_Y + 2.35, 0.85);
            mesh.position.copy(start);
            mesh.rotation.set(Math.PI, 0, 0);
            scene.add(mesh);
            reveals.push({
              mesh,
              start,
              mid,
              end: endPos.clone(),
              elapsed: -i * 0.05,
              flipTime: 0.45,
              holdTime: 1.55,
              sweepTime: 0.52,
              isMatch: rc.isMatch,
            });
          });
        },
        sweepPileToSeat: (toAngleRad, count) => {
          const n = Math.min(6, Math.max(1, count));
          const endPos = seatAngleToWorld(toAngleRad, 4.3, 0.75);
          for (let i = 0; i < n; i++) {
            const mesh = new THREE.Mesh(cardGeo, makeCardMaterials(cardBackMat));
            mesh.position.set(0, TABLE_Y + 0.2 + i * 0.03, 0);
            mesh.rotation.x = Math.PI;
            scene.add(mesh);
            flights.push({
              mesh,
              start: mesh.position.clone(),
              end: endPos.clone(),
              peakY: TABLE_Y + 1.85,
              elapsed: -i * 0.04,
              duration: 0.48,
              spinSpeed: new THREE.Vector3(0, 6, 0),
              targetYaw: 0,
            });
          }
        },
        launchThrowable: (fromAngleRad, toAngleRad, item) => {
          const start = seatAngleToWorld(fromAngleRad, 4.15, 1.3);
          const end = seatAngleToWorld(toAngleRad, 4.0, 1.25);
          const group = buildThrowableMesh(item);
          group.position.copy(start);
          scene.add(group);
          throwables.push({ group, start, end, elapsed: 0, duration: 0.62, item });
        },
        triggerVictoryBurst: () => {
          for (const c of coinPool) {
            c.active = true;
            c.life = 0;
            c.maxLife = 1.9 + Math.random() * 1.1;
            c.mesh.visible = true;
            c.mesh.position.set(0, TABLE_Y + 0.5, 0);
            const a = Math.random() * Math.PI * 2;
            const s = 1.2 + Math.random() * 3.4;
            c.vel.set(Math.cos(a) * s, 4.5 + Math.random() * 4.2, Math.sin(a) * s);
          }
          spawnBurst(new THREE.Vector3(0, TABLE_Y + 1.5, 0), [0xffd026, 0xffef99, 0x4be344, 0xffffff], 28);
        },
        triggerCameraShake: (amount = 0.6) => {
          shakeTrauma = Math.min(1, Math.max(shakeTrauma, amount));
        },
      };

      // Responsive ResizeObserver
      const handleResize = () => {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Continuous loop with software-WebGL pacing
      let frameId = 0;
      let lastTime = performance.now();
      let disposed = false;

      const camTargetPos = new THREE.Vector3();
      const camTargetLook = new THREE.Vector3();
      const currentLook = new THREE.Vector3(0, 10.6, 0);

      const updateAndRender = () => {
        if (disposed) return;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        const t = now * 0.001;
        const {
          cameraMode: mode,
          topDownView: isTopDown,
          pileCount: currentPileCount,
          activeSeatAngleRad: seatAngle,
          isChallengeWindow: inChallenge,
          reducedMotion: reduce,
        } = propsRef.current;

        // Rotate globe gently in lobby/victory, subtle sway in tabletop
        if (!reduce) {
          if (mode === 'lobby' || mode === 'victory') {
            worldGroup.rotation.y += dt * 0.08;
            propsGroup.rotation.y += dt * 0.08;
          } else {
            worldGroup.rotation.y += dt * 0.012;
          }
          if (windmillRotor) {
            windmillRotor.rotation.z -= dt * 1.4;
          }
          turnRingGroup.rotation.y -= dt * (inChallenge ? 1.85 : 0.42);
        }

        // Update floating clouds
        for (const c of cloudData) {
          if (!reduce) c.angle += c.speed * dt;
          c.mesh.position.set(
            Math.cos(c.angle) * c.radius,
            c.y + Math.sin(t * 0.6 + c.angle) * 0.25,
            Math.sin(c.angle) * c.radius,
          );
          c.mesh.lookAt(0, c.y, 0);
        }

        // Subtle mote shimmer
        motes.rotation.y += dt * 0.035;

        // Smooth camera presets per screen
        if (mode === 'lobby') {
          camTargetPos.set(Math.sin(t * 0.14) * 1.6, 13.7, 13.8);
          camTargetLook.set(0, 10.6, 0);
        } else if (mode === 'room') {
          camTargetPos.set(Math.sin(t * 0.18) * 1.8, 16.4, 11.4);
          camTargetLook.set(0, 10.9, 0);
        } else if (mode === 'victory') {
          camTargetPos.set(Math.sin(t * 0.35) * 4.2, 15.2, 10.6);
          camTargetLook.set(0, 11.6, 0);
        } else {
          if (isTopDown) {
            camTargetPos.set(0, 21.8, 3.6);
            camTargetLook.set(0, TABLE_Y, 0.45);
          } else {
            camTargetPos.set(0, 17.6, 9.6);
            camTargetLook.set(0, TABLE_Y - 0.15, 0.55);
          }
        }

        const dampRate = mode === 'playing' ? 4.2 : 2.8;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPos.x, dampRate, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPos.y, dampRate, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPos.z, dampRate, dt);

        currentLook.x = THREE.MathUtils.damp(currentLook.x, camTargetLook.x, dampRate, dt);
        currentLook.y = THREE.MathUtils.damp(currentLook.y, camTargetLook.y, dampRate, dt);
        currentLook.z = THREE.MathUtils.damp(currentLook.z, camTargetLook.z, dampRate, dt);

        // Decaying camera shake on CALL BLUFF!
        if (shakeTrauma > 0) {
          const s = shakeTrauma * shakeTrauma * 0.42;
          camera.position.x += (Math.random() - 0.5) * s;
          camera.position.y += (Math.random() - 0.5) * s;
          shakeTrauma = Math.max(0, shakeTrauma - dt * 2.2);
        }
        camera.lookAt(currentLook);

        // Tabletop ring & beacon visibility
        const onTable = mode === 'playing' || mode === 'victory';
        turnRingGroup.visible = onTable;
        seatBeacon.visible = mode === 'playing';
        ringTrackMat.color.setHex(inChallenge ? 0xff4b4b : 0xffe46b);
        ringTrackMat.emissive.setHex(inChallenge ? 0xdc2626 : 0xffaa00);
        if (mode === 'playing') {
          _vecA.set(Math.sin(seatAngle) * 3.42, TABLE_Y + 0.72 + Math.sin(t * 5) * 0.1, Math.cos(seatAngle) * 3.42);
          seatBeacon.position.lerp(_vecA, Math.min(1, dt * 8));
          seatBeacon.rotation.y += dt * 2.4;
        }

        // Sync pile stack count
        const visiblePile = mode === 'lobby' ? 0 : Math.min(pileMeshes.length, currentPileCount);
        for (let i = 0; i < pileMeshes.length; i++) {
          pileMeshes[i].visible = i < visiblePile;
        }

        // Update shockwave ring
        if (shockwaveProgress < 1) {
          shockwaveProgress = Math.min(1, shockwaveProgress + dt * 1.9);
          const sc = 0.6 + shockwaveProgress * 5.2;
          shockwave.scale.set(sc, sc, sc);
          shockwaveMat.opacity = (1 - shockwaveProgress) * 0.85;
        } else {
          shockwaveMat.opacity = 0;
        }

        // Update flying cards
        for (let i = flights.length - 1; i >= 0; i--) {
          const f = flights[i];
          f.elapsed += dt;
          if (f.elapsed < 0) continue;
          const u = Math.min(1, f.elapsed / f.duration);
          const ease = 1 - Math.pow(1 - u, 3);
          _vecB.lerpVectors(f.start, f.end, ease);
          _vecB.y += Math.sin(u * Math.PI) * (f.peakY - Math.max(f.start.y, f.end.y));
          f.mesh.position.copy(_vecB);
          f.mesh.rotation.y = f.targetYaw + (1 - ease) * f.spinSpeed.y * 0.4;
          f.mesh.rotation.x = Math.PI + Math.sin(u * Math.PI) * 0.35;
          if (u >= 1) {
            scene.remove(f.mesh);
            flights.splice(i, 1);
          }
        }

        // Update mid-air 180-degree challenge flip cards
        for (let i = reveals.length - 1; i >= 0; i--) {
          const r = reveals[i];
          r.elapsed += dt;
          if (r.elapsed < 0) continue;
          if (r.elapsed <= r.flipTime) {
            const u = r.elapsed / r.flipTime;
            const ease = 1 - Math.pow(1 - u, 3);
            r.mesh.position.lerpVectors(r.start, r.mid, ease);
            // Flip from face-down (PI) to face-up tilted toward camera
            r.mesh.rotation.x = THREE.MathUtils.lerp(Math.PI, 0.72, ease);
            r.mesh.rotation.y = THREE.MathUtils.lerp(0, 0, ease);
            r.mesh.scale.setScalar(1 + ease * 0.45);
          } else if (r.elapsed <= r.flipTime + r.holdTime) {
            r.mesh.position.copy(r.mid);
            r.mesh.position.y += Math.sin((r.elapsed - r.flipTime) * 4) * 0.06;
            r.mesh.rotation.x = 0.72;
            r.mesh.scale.setScalar(1.45);
          } else {
            const u = Math.min(1, (r.elapsed - r.flipTime - r.holdTime) / r.sweepTime);
            const ease = u * u;
            r.mesh.position.lerpVectors(r.mid, r.end, ease);
            r.mesh.position.y += Math.sin(u * Math.PI) * 0.9;
            r.mesh.rotation.x = THREE.MathUtils.lerp(0.72, Math.PI, ease);
            r.mesh.scale.setScalar(1.45 - ease * 0.7);
            if (u >= 1) {
              scene.remove(r.mesh);
              reveals.splice(i, 1);
            }
          }
        }

        // Update 3D throwable projectiles
        for (let i = throwables.length - 1; i >= 0; i--) {
          const th = throwables[i];
          th.elapsed += dt;
          const u = Math.min(1, th.elapsed / th.duration);
          _vecC.lerpVectors(th.start, th.end, u);
          _vecC.y += Math.sin(u * Math.PI) * 2.8;
          th.group.position.copy(_vecC);
          th.group.rotation.x += dt * 7;
          th.group.rotation.z += dt * 5;
          if (u >= 1) {
            spawnBurst(th.end, getThrowableBurstColor(th.item), 22);
            scene.remove(th.group);
            throwables.splice(i, 1);
          }
        }

        // Update pooled burst particles
        for (const p of burstPool) {
          if (!p.active) continue;
          p.life += dt;
          if (p.life >= p.maxLife) {
            p.active = false;
            p.mesh.visible = false;
            continue;
          }
          p.vel.y -= 9.5 * dt;
          p.mesh.position.addScaledVector(p.vel, dt);
          p.mesh.rotation.x += p.rotVel.x * dt;
          p.mesh.rotation.y += p.rotVel.y * dt;
          const sc = (1 - p.life / p.maxLife) * 1.1;
          p.mesh.scale.setScalar(Math.max(0.01, sc));
        }

        // Update victory coins
        for (const c of coinPool) {
          if (!c.active) continue;
          c.life += dt;
          if (c.life >= c.maxLife) {
            c.active = false;
            c.mesh.visible = false;
            continue;
          }
          c.vel.y -= 10.2 * dt;
          c.mesh.position.addScaledVector(c.vel, dt);
          c.mesh.rotation.z += c.rotSpeed * dt;
          c.mesh.rotation.y += c.rotSpeed * 0.7 * dt;
        }

        // Avoid unused helper warnings
        void _quat;
        void _mat4;
        void _euler;

        renderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(updateAndRender);
        } else {
          frameId = requestAnimationFrame(updateAndRender);
        }
      };

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      if (isSoftwareGl) {
        updateAndRender();
      } else {
        frameId = requestAnimationFrame(updateAndRender);
      }

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        grassTex.dispose();
        emblemTex.dispose();
        moteTex.dispose();
        cardBackTex.dispose();
        faceTexCache.forEach((tex) => tex.dispose());
        envTexture.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    return (
      <div
        ref={mountRef}
        data-testid="globe-canvas"
        className="fixed inset-0 w-full h-full z-0"
        aria-hidden="true"
      />
    );
  },
);

GlobeScene.displayName = 'GlobeScene';
