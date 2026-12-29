import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import {
  createPitchTextures,
  createBallTextures,
  createCroatiaBoardTexture,
  createGoalNetTexture,
  createSoftParticleTexture,
  createProceduralStadiumHDRI,
} from './proceduralTextures.ts';
import {
  createSkyDomeMaterial,
  createVolumetricBeamMaterial,
  ColorGradingMotionShader,
} from './shaders.ts';

// Campo 3D: 24 x 12 unidades (proporção 2:1)
const PITCH_W = 24;
const PITCH_D = 12;
const LOOP_DURATION_MS = 14500;

interface Vec2 {
  x: number; // -12..+12
  z: number; // -6..+6
}

interface PlayerDef {
  id: string;
  team: 'red' | 'blue';
  isGK?: boolean;
  skin: number;
  hair: number;
  path: Vec2[];
}

// 7 contra 7 autêntico: 6 linha + 1 goleiro por equipe
const PLAYERS: PlayerDef[] = [
  // === TIME VERMELHO (Ousadia) ===
  {
    id: 'r-gk',
    team: 'red',
    isGK: true,
    skin: 0xf1c27d,
    hair: 0x292524,
    path: [
      { x: -10.3, z: 0 },
      { x: -10.1, z: -0.9 },
      { x: -10.0, z: 0.9 },
      { x: -10.2, z: -0.2 },
      { x: -10.3, z: 0 },
      { x: -9.8, z: 0.5 },
      { x: -10.1, z: -0.6 },
      { x: -10.3, z: 0 },
    ],
  },
  {
    id: 'r-1',
    team: 'red',
    skin: 0xc68642,
    hair: 0x1c1917,
    path: [
      { x: -6.5, z: -3.2 },
      { x: -4.2, z: -3.6 },
      { x: -2.2, z: -2.6 },
      { x: -3.4, z: -1.8 },
      { x: -5.4, z: -2.5 },
      { x: -7.1, z: -1.9 },
      { x: -5.6, z: -3.4 },
      { x: -6.5, z: -3.2 },
    ],
  },
  {
    id: 'r-2',
    team: 'red',
    skin: 0xe0ac69,
    hair: 0x451a03,
    path: [
      { x: -6.8, z: 3.1 },
      { x: -4.4, z: 3.4 },
      { x: -2.0, z: 2.5 },
      { x: -3.0, z: 1.7 },
      { x: -5.1, z: 2.4 },
      { x: -7.2, z: 1.7 },
      { x: -5.5, z: 3.3 },
      { x: -6.8, z: 3.1 },
    ],
  },
  {
    id: 'r-3',
    team: 'red',
    skin: 0x8d5524,
    hair: 0x0c0a09,
    path: [
      { x: -2.8, z: 0.1 },
      { x: -0.2, z: -0.8 },
      { x: 2.2, z: 0.5 },
      { x: 1.1, z: 1.5 },
      { x: -1.4, z: -0.1 },
      { x: -3.8, z: 0.5 },
      { x: -1.2, z: -1.1 },
      { x: -2.8, z: 0.1 },
    ],
  },
  {
    id: 'r-4',
    team: 'red',
    skin: 0xf1c27d,
    hair: 0x78350f,
    path: [
      { x: 0.8, z: -3.7 },
      { x: 3.8, z: -4.0 },
      { x: 6.1, z: -2.9 },
      { x: 5.2, z: -1.6 },
      { x: 2.1, z: -3.1 },
      { x: -0.7, z: -2.8 },
      { x: 2.5, z: -3.8 },
      { x: 0.8, z: -3.7 },
    ],
  },
  {
    id: 'r-5',
    team: 'red',
    skin: 0xc68642,
    hair: 0x1c1917,
    path: [
      { x: 0.9, z: 3.7 },
      { x: 3.6, z: 3.2 },
      { x: 5.6, z: 2.0 },
      { x: 6.8, z: 1.0 },
      { x: 3.0, z: 2.6 },
      { x: -0.2, z: 3.3 },
      { x: 2.4, z: 3.9 },
      { x: 0.9, z: 3.7 },
    ],
  },
  {
    id: 'r-6',
    team: 'red',
    skin: 0xe0ac69,
    hair: 0x1c1917,
    path: [
      { x: 4.0, z: -0.1 },
      { x: 5.8, z: -1.4 },
      { x: 7.4, z: -0.7 },
      { x: 8.4, z: -0.2 }, // finaliza pro GOL!
      { x: 5.2, z: 0.2 },
      { x: 2.2, z: -0.4 },
      { x: 4.8, z: -0.8 },
      { x: 4.0, z: -0.1 },
    ],
  },

  // === TIME AZUL (Alegria) ===
  {
    id: 'b-gk',
    team: 'blue',
    isGK: true,
    skin: 0xe0ac69,
    hair: 0x292524,
    path: [
      { x: 10.3, z: 0 },
      { x: 10.0, z: -1.0 },
      { x: 10.1, z: 0.5 },
      { x: 10.4, z: 1.3 }, // tenta alcançar no cantinho
      { x: 10.3, z: 0 },
      { x: 9.9, z: -0.6 },
      { x: 10.1, z: 0.4 },
      { x: 10.3, z: 0 },
    ],
  },
  {
    id: 'b-1',
    team: 'blue',
    skin: 0xf1c27d,
    hair: 0x451a03,
    path: [
      { x: 6.8, z: -3.2 },
      { x: 5.6, z: -3.6 },
      { x: 6.6, z: -2.1 },
      { x: 6.0, z: -1.5 },
      { x: 3.6, z: -2.8 },
      { x: 1.4, z: -3.3 },
      { x: 4.6, z: -3.1 },
      { x: 6.8, z: -3.2 },
    ],
  },
  {
    id: 'b-2',
    team: 'blue',
    skin: 0x8d5524,
    hair: 0x0c0a09,
    path: [
      { x: 6.7, z: 3.1 },
      { x: 5.2, z: 2.7 },
      { x: 6.3, z: 1.7 },
      { x: 6.9, z: 2.4 },
      { x: 4.2, z: 2.9 },
      { x: 1.0, z: 3.3 },
      { x: 4.4, z: 3.2 },
      { x: 6.7, z: 3.1 },
    ],
  },
  {
    id: 'b-3',
    team: 'blue',
    skin: 0xc68642,
    hair: 0x1c1917,
    path: [
      { x: 3.4, z: 0.1 },
      { x: 2.1, z: -0.6 },
      { x: 4.0, z: 0.4 },
      { x: 3.5, z: 0.9 },
      { x: 0.0, z: -0.1 },
      { x: -2.4, z: -0.7 },
      { x: 0.9, z: -0.2 },
      { x: 3.4, z: 0.1 },
    ],
  },
  {
    id: 'b-4',
    team: 'blue',
    skin: 0xf1c27d,
    hair: 0x92400e,
    path: [
      { x: -0.3, z: -3.7 },
      { x: -1.8, z: -3.4 },
      { x: -0.1, z: -2.4 },
      { x: -0.9, z: -1.9 },
      { x: -4.1, z: -2.8 },
      { x: -5.8, z: -3.5 },
      { x: -2.6, z: -3.7 },
      { x: -0.3, z: -3.7 },
    ],
  },
  {
    id: 'b-5',
    team: 'blue',
    skin: 0xe0ac69,
    hair: 0x1c1917,
    path: [
      { x: -0.6, z: 3.6 },
      { x: -1.7, z: 3.1 },
      { x: -0.3, z: 2.2 },
      { x: -1.2, z: 2.8 },
      { x: -4.8, z: 2.0 },
      { x: -6.9, z: 0.9 },
      { x: -3.3, z: 3.1 },
      { x: -0.6, z: 3.6 },
    ],
  },
  {
    id: 'b-6',
    team: 'blue',
    skin: 0xc68642,
    hair: 0x292524,
    path: [
      { x: -3.6, z: 0.1 },
      { x: -4.8, z: -0.4 },
      { x: -3.2, z: 0.4 },
      { x: -4.2, z: 0.1 },
      { x: -6.8, z: 0.2 },
      { x: -8.6, z: -0.1 }, // chute defendido
      { x: -5.8, z: 0.3 },
      { x: -3.6, z: 0.1 },
    ],
  },
];

const BALL_KEYS: Array<{ t: number; x: number; z: number; lift: number }> = [
  { t: 0.0, x: 0, z: 0, lift: 0 },
  { t: 0.06, x: -2.8, z: -0.1, lift: 0.6 },
  { t: 0.13, x: -4.1, z: -3.3, lift: 1.5 },
  { t: 0.21, x: 3.6, z: -3.8, lift: 2.1 },
  { t: 0.29, x: 5.9, z: -1.5, lift: 1.1 },
  { t: 0.36, x: 8.3, z: -0.2, lift: 0.55 },
  { t: 0.42, x: 11.4, z: -0.45, lift: 1.7 }, // GOOOL na rede direita!
  { t: 0.49, x: 11.2, z: 0.1, lift: 0.2 },
  { t: 0.56, x: 0, z: 0, lift: 0.9 },
  { t: 0.63, x: -1.6, z: -0.1, lift: 0.5 },
  { t: 0.70, x: -4.9, z: 1.8, lift: 1.3 },
  { t: 0.77, x: -8.6, z: -0.1, lift: 1.75 }, // chute defendido
  { t: 0.84, x: -9.8, z: -0.1, lift: 0.55 },
  { t: 0.92, x: -4.5, z: -0.8, lift: 1.45 },
  { t: 1.0, x: 0, z: 0, lift: 0 },
];

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function smoothstep(t: number) {
  return t * t * (3 - 2 * t);
}

function samplePath(path: Vec2[], progress: number) {
  const n = path.length - 1;
  const scaled = Math.max(0, Math.min(1, progress)) * n;
  const idx = Math.min(Math.floor(scaled), n - 1);
  const localT = smoothstep(scaled - idx);
  return {
    x: lerp(path[idx].x, path[idx + 1].x, localT),
    z: lerp(path[idx].z, path[idx + 1].z, localT),
    dx: path[idx + 1].x - path[idx].x,
    dz: path[idx + 1].z - path[idx].z,
  };
}

function sampleBall(progress: number) {
  for (let i = 0; i < BALL_KEYS.length - 1; i++) {
    const k0 = BALL_KEYS[i];
    const k1 = BALL_KEYS[i + 1];
    if (progress >= k0.t && progress <= k1.t) {
      const span = k1.t - k0.t || 1;
      const u = (progress - k0.t) / span;
      const e = smoothstep(u);
      return {
        x: lerp(k0.x, k1.x, e),
        z: lerp(k0.z, k1.z, e),
        y: 0.3 + Math.sin(u * Math.PI) * k1.lift,
      };
    }
  }
  return { x: 0, z: 0, y: 0.3 };
}

function createJerseyTexture(team: 'red' | 'blue', isGK: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  if (isGK) {
    ctx.fillStyle = team === 'red' ? '#f59e0b' : '#10b981';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, 46, 128, 18);
  } else if (team === 'red') {
    const s = 32;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#cc0816' : '#e2e8f0';
        ctx.fillRect(c * s, r * s, s, s);
      }
    }
  } else {
    ctx.fillStyle = '#002e66';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(0, 48, 128, 22);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 70, 128, 8);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface RiggedPlayer {
  id: string;
  def: PlayerDef;
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
}

function buildCompositePlayer(
  def: PlayerDef,
  jerseyTex: THREE.CanvasTexture,
  sharedGeos: {
    boot: THREE.BoxGeometry;
    leg: THREE.CapsuleGeometry;
    shorts: THREE.BoxGeometry;
    torso: THREE.BoxGeometry;
    arm: THREE.CapsuleGeometry;
    head: THREE.SphereGeometry;
    hair: THREE.SphereGeometry;
    eye: THREE.SphereGeometry;
    contactShadow: THREE.CircleGeometry;
  },
  matsToDispose: THREE.Material[]
): RiggedPlayer {
  const group = new THREE.Group();

  const bootMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.1 });
  const sockMat = new THREE.MeshStandardMaterial({
    color: def.isGK ? 0x0f172a : def.team === 'red' ? 0xe5e9ee : 0xcbd5e1,
    roughness: 0.86,
    envMapIntensity: 0.25,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: def.isGK ? 0x1e293b : def.team === 'red' ? 0xe5e9ee : 0x0a2540,
    roughness: 0.8,
    envMapIntensity: 0.25,
  });
  const jerseyMat = new THREE.MeshPhysicalMaterial({
    map: jerseyTex,
    roughness: 0.72,
    metalness: 0.02,
    sheen: 0.22,
    sheenRoughness: 0.75,
    envMapIntensity: 0.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: def.skin, roughness: 0.62, envMapIntensity: 0.25 });
  const hairMat = new THREE.MeshStandardMaterial({ color: def.hair, roughness: 0.92, envMapIntensity: 0.15 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const shadowDiscMat = new THREE.MeshBasicMaterial({
    color: 0x03190c,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  matsToDispose.push(bootMat, sockMat, shortsMat, jerseyMat, skinMat, hairMat, eyeMat, shadowDiscMat);

  // Sombra de contato direta no gramado (planta o bonequinho firmemente no campo)
  const contactShadow = new THREE.Mesh(sharedGeos.contactShadow, shadowDiscMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.018;
  group.add(contactShadow);

  // Pernas articuladas (pivô no quadril, pés pousando exatamente em y = 0)
  const makeLeg = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.66, 0);
    const shin = new THREE.Mesh(sharedGeos.leg, sockMat);
    shin.position.y = -0.3;
    shin.castShadow = true;
    pivot.add(shin);

    const boot = new THREE.Mesh(sharedGeos.boot, bootMat);
    boot.position.set(0, -0.58, 0.08);
    boot.castShadow = true;
    pivot.add(boot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
  group.add(leftLeg, rightLeg);

  // Calção
  const shorts = new THREE.Mesh(sharedGeos.shorts, shortsMat);
  shorts.position.y = 0.76;
  shorts.castShadow = true;
  group.add(shorts);

  // Camisa / tronco (quadriculado Croácia ou faixa azul)
  const torso = new THREE.Mesh(sharedGeos.torso, jerseyMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  group.add(torso);

  // Braços articulados
  const makeArm = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 1.38, 0);
    const arm = new THREE.Mesh(sharedGeos.arm, def.isGK ? sockMat : skinMat);
    arm.position.y = -0.22;
    arm.castShadow = true;
    pivot.add(arm);
    return pivot;
  };
  const leftArm = makeArm(-0.34);
  const rightArm = makeArm(0.34);
  group.add(leftArm, rightArm);

  // Cabeça, cabelo e olhos expressivos
  const head = new THREE.Mesh(sharedGeos.head, skinMat);
  head.position.y = 1.66;
  head.castShadow = true;
  group.add(head);

  const hair = new THREE.Mesh(sharedGeos.hair, hairMat);
  hair.position.set(0, 1.72, -0.04);
  hair.scale.set(1.04, 0.78, 1.04);
  group.add(hair);

  const eyeL = new THREE.Mesh(sharedGeos.eye, eyeMat);
  eyeL.position.set(-0.08, 1.67, 0.21);
  const eyeR = new THREE.Mesh(sharedGeos.eye, eyeMat);
  eyeR.position.set(0.08, 1.67, 0.21);
  group.add(eyeL, eyeR);

  group.scale.setScalar(1.06);
  return { id: def.id, def, group, leftLeg, rightLeg, leftArm, rightArm };
}

function buildGoalFrame(xPos: number, dirSign: number, mat: THREE.Material, netMat: THREE.Material) {
  const g = new THREE.Group();
  g.position.set(xPos, 0, 0);
  const postGeo = new THREE.CylinderGeometry(0.075, 0.075, 1.9, 10);
  const barGeo = new THREE.CylinderGeometry(0.075, 0.075, 4.0, 10);
  const backGeo = new THREE.PlaneGeometry(3.9, 1.88);
  const topGeo = new THREE.PlaneGeometry(1.05, 3.9);
  const sideGeo = new THREE.PlaneGeometry(1.05, 1.88);

  const p1 = new THREE.Mesh(postGeo, mat);
  p1.position.set(0, 0.95, -1.95);
  p1.castShadow = true;
  const p2 = new THREE.Mesh(postGeo, mat);
  p2.position.set(0, 0.95, 1.95);
  p2.castShadow = true;
  const bar = new THREE.Mesh(barGeo, mat);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(0, 1.9, 0);
  bar.castShadow = true;

  // Rede aberta na frente (fundo + teto + laterais com textura quadriculada alpha)
  const net = new THREE.Group();
  net.position.set(dirSign * 0.54, 0, 0);

  const backMesh = new THREE.Mesh(backGeo, netMat);
  backMesh.position.set(dirSign * 0.52, 0.94, 0);
  backMesh.rotation.y = dirSign > 0 ? -Math.PI / 2 : Math.PI / 2;

  const topMesh = new THREE.Mesh(topGeo, netMat);
  topMesh.position.set(0, 1.88, 0);
  topMesh.rotation.x = Math.PI / 2;

  const leftSide = new THREE.Mesh(sideGeo, netMat);
  leftSide.position.set(0, 0.94, -1.95);

  const rightSide = new THREE.Mesh(sideGeo, netMat);
  rightSide.position.set(0, 0.94, 1.95);

  net.add(backMesh, topMesh, leftSide, rightSide);
  g.add(p1, p2, bar, net);
  return { group: g, net, geometries: [postGeo, barGeo, backGeo, topGeo, sideGeo] };
}

function buildFloodlightTower(
  x: number,
  z: number,
  target: THREE.Vector3,
  poleMat: THREE.Material,
  lampMat: THREE.Material,
  beamMat: THREE.ShaderMaterial
) {
  const tower = new THREE.Group();
  tower.position.set(x, 0, z);

  const baseGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.6, 8);
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.2, 8.2, 8);
  const yokeGeo = new THREE.BoxGeometry(1.9, 0.72, 0.34);
  const lampGeo = new THREE.PlaneGeometry(1.65, 0.52);

  const base = new THREE.Mesh(baseGeo, poleMat);
  base.position.y = 0.3;
  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.position.y = 4.4;
  pole.castShadow = true;

  const head = new THREE.Group();
  head.position.y = 8.6;
  head.lookAt(target);

  const yoke = new THREE.Mesh(yokeGeo, poleMat);
  head.add(yoke);

  const lamp = new THREE.Mesh(lampGeo, lampMat);
  lamp.position.z = 0.19;
  head.add(lamp);

  // Feixe cônico de luz volumétrica apontando para o centro do campo
  const beamGeo = new THREE.ConeGeometry(4.4, 15.5, 22, 1, true);
  beamGeo.translate(0, -7.75, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.z = 0.25;
  head.add(beam);

  tower.add(base, pole, head);
  return { tower, geometries: [baseGeo, poleGeo, yokeGeo, lampGeo, beamGeo] };
}

export const LiveMiniPitch3D: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const scoreRedRef = useRef<HTMLSpanElement | null>(null);
  const goalBadgeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detecta software WebGL a partir da string real do renderizador (SKILL.md §2.1)
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(320, container.clientWidth || 640);
    const height = Math.max(180, container.clientHeight || 320);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const disposables: { dispose: () => void }[] = [];

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1f3a);
    scene.fog = new THREE.FogExp2(0x102744, 0.014);

    // Céu HDRI procedural -> ilumina metais, bola, camisas e gramado úmido
    const envTex = createProceduralStadiumHDRI(renderer);
    scene.environment = envTex;
    disposables.push(envTex);

    // Sky dome com nuvens fBM animadas + sol crepuscular
    const skyGeo = new THREE.SphereGeometry(95, 28, 18);
    const skyMat = createSkyDomeMaterial();
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);
    disposables.push(skyGeo, skyMat);

    const camera = new THREE.PerspectiveCamera(37, width / height, 0.2, 180);
    camera.position.set(0, 10.6, 17.6);
    camera.lookAt(0, 0.35, -0.3);

    // Iluminação quente/fria equilibrada de estádio (evita estouro branco no bloom!)
    const hemiLight = new THREE.HemisphereLight(0x8ec5ff, 0x0e3d22, 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe0b2, 1.85);
    keyLight.position.set(-12, 17, 10);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 48;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.65);
    rimLight.position.set(12, 9, -15);
    scene.add(rimLight);

    // Terreno amplo de grama escura ao redor da arena (integra o campo ao horizonte)
    const groundGeo = new THREE.PlaneGeometry(160, 160);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0b3320,
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.2,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -0.05;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);
    disposables.push(groundGeo, groundMat);

    // Moldura externa sutil de gramado sintético escuro ao redor do campo principal
    const surroundGeo = new THREE.PlaneGeometry(PITCH_W + 4.4, PITCH_D + 3.8);
    const surroundMat = new THREE.MeshStandardMaterial({
      color: 0x0e4727,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.25,
    });
    const surroundMesh = new THREE.Mesh(surroundGeo, surroundMat);
    surroundMesh.rotation.x = -Math.PI / 2;
    surroundMesh.position.y = -0.02;
    surroundMesh.receiveShadow = true;
    scene.add(surroundMesh);
    disposables.push(surroundGeo, surroundMat);

    // Gramado principal com Ruído Procedural + Normal Map + Roughness Map
    const pitchTextures = createPitchTextures(maxAnisotropy, isSoftwareGl ? 256 : 512);
    disposables.push(pitchTextures);
    const pitchGeo = new THREE.PlaneGeometry(PITCH_W, PITCH_D);
    const pitchMat = new THREE.MeshStandardMaterial({
      map: pitchTextures.albedoMap,
      normalMap: pitchTextures.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: pitchTextures.roughnessMap,
      roughness: 1.0, // multiplicado pela roughnessMap linear
      metalness: 0.03,
      envMapIntensity: 0.36,
    });
    const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
    pitchMesh.rotation.x = -Math.PI / 2;
    pitchMesh.receiveShadow = true;
    scene.add(pitchMesh);
    disposables.push(pitchGeo, pitchMat);

    // Reflexo Planar elegante e integrado na faixa frontal úmida da lateral
    let reflectorObj: Reflector | THREE.Mesh | null = null;
    const apronGeo = new THREE.PlaneGeometry(PITCH_W + 2.2, 1.85);
    if (!isSoftwareGl) {
      const mirror = new Reflector(apronGeo, {
        clipBias: 0.004,
        textureWidth: Math.min(512, Math.floor(width * 0.75)),
        textureHeight: Math.min(180, Math.floor(height * 0.35)),
        color: 0x365249,
      });
      mirror.rotation.x = -Math.PI / 2;
      mirror.position.set(0, -0.008, PITCH_D / 2 + 0.94);
      scene.add(mirror);
      reflectorObj = mirror;
    } else {
      const mirrorFallbackMat = new THREE.MeshPhysicalMaterial({
        color: 0x163329,
        roughness: 0.14,
        metalness: 0.75,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
        envMapIntensity: 0.9,
      });
      const fallback = new THREE.Mesh(apronGeo, mirrorFallbackMat);
      fallback.rotation.x = -Math.PI / 2;
      fallback.position.set(0, -0.008, PITCH_D / 2 + 0.94);
      scene.add(fallback);
      reflectorObj = fallback;
      disposables.push(mirrorFallbackMat);
    }
    disposables.push(apronGeo);

    // Filme úmido sutil esmeralda-ardósia sobre o reflexo planar
    const sheenMat = new THREE.MeshStandardMaterial({
      color: 0x0c2c22,
      transparent: true,
      opacity: 0.48,
      roughness: 0.22,
      metalness: 0.15,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const sheenOverlay = new THREE.Mesh(apronGeo, sheenMat);
    sheenOverlay.rotation.x = -Math.PI / 2;
    sheenOverlay.position.set(0, 0.004, PITCH_D / 2 + 0.94);
    scene.add(sheenOverlay);
    disposables.push(sheenMat);

    // Placa LED quadriculada Croácia no fundo (nítida e SEM estourar no bloom)
    const boardTex = createCroatiaBoardTexture(maxAnisotropy);
    const boardGeo = new THREE.BoxGeometry(PITCH_W + 0.8, 1.55, 0.24);
    const boardMat = new THREE.MeshStandardMaterial({
      map: boardTex,
      emissiveMap: boardTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.26,
      roughness: 0.45,
      metalness: 0.15,
      envMapIntensity: 0.2,
    });
    const backBoard = new THREE.Mesh(boardGeo, boardMat);
    backBoard.position.set(0, 0.78, -PITCH_D / 2 - 0.55);
    scene.add(backBoard);
    disposables.push(boardTex, boardGeo, boardMat);

    // Arquibancada / cobertura baixa aconchegante de arena society atrás da placa
    const standBaseGeo = new THREE.BoxGeometry(PITCH_W + 4, 1.1, 2.2);
    const standRoofGeo = new THREE.BoxGeometry(PITCH_W + 4.8, 0.18, 2.6);
    const standMat = new THREE.MeshStandardMaterial({ color: 0x10233a, roughness: 0.8, metalness: 0.25, envMapIntensity: 0.25 });
    const standBase = new THREE.Mesh(standBaseGeo, standMat);
    standBase.position.set(0, 0.55, -PITCH_D / 2 - 2.3);
    const standRoof = new THREE.Mesh(standRoofGeo, standMat);
    standRoof.position.set(0, 2.8, -PITCH_D / 2 - 2.5);
    standRoof.rotation.x = 0.08;
    scene.add(standBase, standRoof);
    disposables.push(standBaseGeo, standRoofGeo, standMat);

    // Pontinhos de luz quente sob a cobertura da Granja (clima de arena viva!)
    const stringCount = 18;
    const stringGeo = new THREE.SphereGeometry(0.085, 6, 6);
    const stringMat = new THREE.MeshBasicMaterial({ color: 0xffc861, toneMapped: false });
    const stringLights = new THREE.InstancedMesh(stringGeo, stringMat, stringCount);
    const sDummy = new THREE.Object3D();
    for (let i = 0; i < stringCount; i++) {
      const x = -PITCH_W / 2 - 0.6 + (i / (stringCount - 1)) * (PITCH_W + 1.2);
      sDummy.position.set(x, 2.52, -PITCH_D / 2 - 1.45);
      sDummy.updateMatrix();
      stringLights.setMatrixAt(i, sDummy.matrix);
    }
    stringLights.instanceMatrix.needsUpdate = true;
    scene.add(stringLights);
    disposables.push(stringGeo, stringMat);

    // Traves 3D com rede quadriculada alpha (sem diagonais wireframe!)
    const postMat = new THREE.MeshPhysicalMaterial({
      color: 0xeaf0f6,
      roughness: 0.28,
      metalness: 0.4,
      clearcoat: 0.6,
      envMapIntensity: 0.45,
    });
    const goalNetTex = createGoalNetTexture(maxAnisotropy);
    const netMat = new THREE.MeshBasicMaterial({
      map: goalNetTex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const leftGoal = buildGoalFrame(-PITCH_W / 2 + 1.3, -1, postMat, netMat);
    const rightGoal = buildGoalFrame(PITCH_W / 2 - 1.3, 1, postMat, netMat);
    scene.add(leftGoal.group, rightGoal.group);
    disposables.push(postMat, goalNetTex, netMat, ...leftGoal.geometries, ...rightGoal.geometries);

    // Bandeirinhas de escanteio
    const flagPoleGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.92, 6);
    const flagGeo = new THREE.PlaneGeometry(0.45, 0.26);
    const flagMat = new THREE.MeshStandardMaterial({ color: 0xd90429, side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.2 });
    const flagMeshes: THREE.Mesh[] = [];
    for (const [fx, fz] of [
      [-PITCH_W / 2 + 1.3, -PITCH_D / 2 + 0.9],
      [PITCH_W / 2 - 1.3, -PITCH_D / 2 + 0.9],
      [-PITCH_W / 2 + 1.3, PITCH_D / 2 - 0.9],
      [PITCH_W / 2 - 1.3, PITCH_D / 2 - 0.9],
    ]) {
      const pole = new THREE.Mesh(flagPoleGeo, postMat);
      pole.position.set(fx, 0.46, fz);
      const cloth = new THREE.Mesh(flagGeo, flagMat);
      cloth.position.set(fx + 0.22, 0.78, fz);
      scene.add(pole, cloth);
      flagMeshes.push(cloth);
    }
    disposables.push(flagPoleGeo, flagGeo, flagMat);

    // 4 Torres de refletores com Bloom HDR seletivo + Luz volumétrica sutil
    const towerPoleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.72, envMapIntensity: 0.4 });
    const lampEmissiveMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffefc2,
      emissiveIntensity: 3.2, // acima do threshold HDR 1.25 -> halo real só nas lâmpadas!
      toneMapped: false,
    });
    const beamMat = createVolumetricBeamMaterial(0xffeec2, 0.1);
    const target = new THREE.Vector3(0, 0, 0);
    for (const [tx, tz] of [
      [-13.5, -7.2],
      [13.5, -7.2],
      [-13.8, 6.2],
      [13.8, 6.2],
    ]) {
      const built = buildFloodlightTower(tx, tz, target, towerPoleMat, lampEmissiveMat, beamMat);
      scene.add(built.tower);
      disposables.push(...built.geometries);
    }
    disposables.push(towerPoleMat, lampEmissiveMat, beamMat);

    // Vegetação exuberante ao fundo (troncos + copas arredondadas orgânicas via InstancedMesh)
    const treeCount = 24;
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.8, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.94, envMapIntensity: 0.15 });
    const canopyGeo = new THREE.IcosahedronGeometry(1.15, 1);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1e6b3f, roughness: 0.88, envMapIntensity: 0.22 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount * 2);
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      const angle = (i / (treeCount - 1)) * Math.PI * 1.12 - Math.PI * 1.06;
      const dist = 19.5 + (i % 3) * 2.8;
      const scale = 0.82 + ((i * 7) % 10) * 0.045;
      const tx = Math.cos(angle) * dist * 1.18;
      const tz = Math.sin(angle) * dist * 0.62 - 4.8;

      dummy.position.set(tx, 0.9 * scale, tz);
      dummy.scale.set(scale, scale, scale);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      // Copa principal arredondada
      dummy.position.set(tx, 2.35 * scale, tz);
      dummy.scale.set(scale * 1.18, scale * 0.95, scale * 1.1);
      dummy.rotation.set(i * 0.3, i * 0.9, 0);
      dummy.updateMatrix();
      canopies.setMatrixAt(i * 2, dummy.matrix);
      tmpColor.setHSL(0.36 + (i % 4) * 0.018, 0.5, 0.18 + (i % 3) * 0.035);
      canopies.setColorAt(i * 2, tmpColor);

      // Copa secundária deslocada para silhueta natural
      dummy.position.set(tx + (i % 2 === 0 ? 0.55 : -0.55) * scale, 1.95 * scale, tz + 0.35 * scale);
      dummy.scale.set(scale * 0.82, scale * 0.72, scale * 0.78);
      dummy.rotation.set(i * 0.5, i * 1.4, 0.2);
      dummy.updateMatrix();
      canopies.setMatrixAt(i * 2 + 1, dummy.matrix);
      tmpColor.setHSL(0.33 + (i % 3) * 0.02, 0.46, 0.22 + (i % 3) * 0.03);
      canopies.setColorAt(i * 2 + 1, tmpColor);
    }
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    scene.add(trunks, canopies);
    disposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat);

    // 14 Bonequinhos 3D compostos (compartilhando geometrias leves!)
    const sharedGeos = {
      boot: new THREE.BoxGeometry(0.16, 0.11, 0.28),
      leg: new THREE.CapsuleGeometry(0.085, 0.42, 4, 8),
      shorts: new THREE.BoxGeometry(0.46, 0.24, 0.3),
      torso: new THREE.BoxGeometry(0.56, 0.62, 0.34),
      arm: new THREE.CapsuleGeometry(0.07, 0.34, 4, 8),
      head: new THREE.SphereGeometry(0.24, 12, 10),
      hair: new THREE.SphereGeometry(0.245, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      eye: new THREE.SphereGeometry(0.028, 6, 6),
      contactShadow: new THREE.CircleGeometry(0.46, 14),
    };
    Object.values(sharedGeos).forEach((g) => disposables.push(g));

    const texRed = createJerseyTexture('red', false);
    const texBlue = createJerseyTexture('blue', false);
    const texGkRed = createJerseyTexture('red', true);
    const texGkBlue = createJerseyTexture('blue', true);
    disposables.push(texRed, texBlue, texGkRed, texGkBlue);

    const playerMats: THREE.Material[] = [];
    const rigs: RiggedPlayer[] = PLAYERS.map((def) => {
      const tex = def.isGK
        ? def.team === 'red'
          ? texGkRed
          : texGkBlue
        : def.team === 'red'
          ? texRed
          : texBlue;
      const rig = buildCompositePlayer(def, tex, sharedGeos, playerMats);
      scene.add(rig.group);
      return rig;
    });
    disposables.push(...playerMats);

    // Bola clássica PBR (albedo + normal map + roughness + clearcoat) + rastro de Motion Blur!
    const ballTextures = createBallTextures(maxAnisotropy);
    const ballGeo = new THREE.SphereGeometry(0.32, 20, 16);
    const ballMat = new THREE.MeshPhysicalMaterial({
      map: ballTextures.map,
      normalMap: ballTextures.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: ballTextures.roughnessMap,
      roughness: 1.0,
      clearcoat: 0.72,
      clearcoatRoughness: 0.22,
    });
    const ballMesh = new THREE.Mesh(ballGeo, ballMat);
    ballMesh.castShadow = true;
    scene.add(ballMesh);
    disposables.push(ballTextures, ballGeo, ballMat);

    // Ghosts de rastro (Motion Blur geométrico da bola em chutes rápidos)
    const trailCount = 5;
    const trailMeshes: THREE.Mesh[] = [];
    const trailMats: THREE.MeshBasicMaterial[] = [];
    for (let i = 0; i < trailCount; i++) {
      const m = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xfef08a : 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ballGeo, m);
      mesh.scale.setScalar(0.92 - i * 0.1);
      scene.add(mesh);
      trailMeshes.push(mesh);
      trailMats.push(m);
    }
    disposables.push(...trailMats);

    // Partículas 1: Poeira dourada / vagalumes iluminados pelos refletores
    const softTex = createSoftParticleTexture();
    const dustCount = 110;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustSeeds = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 28;
      dustPositions[i * 3 + 1] = 0.6 + Math.random() * 8.5;
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 16;
      dustSeeds[i] = Math.random() * Math.PI * 2;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      map: softTex,
      color: 0xffefc2,
      size: 0.24,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);
    disposables.push(softTex, dustGeo, dustMat);

    // Partículas 2: Confetes + faíscas coloridas na explosão do GOOOL!
    const confettiCount = 120;
    const confettiPos = new Float32Array(confettiCount * 3);
    const confettiCol = new Float32Array(confettiCount * 3);
    const confettiVel = new Float32Array(confettiCount * 3);
    const palette = [
      new THREE.Color(0xfacc15),
      new THREE.Color(0xe30613),
      new THREE.Color(0xffffff),
      new THREE.Color(0x38bdf8),
      new THREE.Color(0x34d399),
    ];
    for (let i = 0; i < confettiCount; i++) {
      const c = palette[i % palette.length];
      confettiCol[i * 3] = c.r;
      confettiCol[i * 3 + 1] = c.g;
      confettiCol[i * 3 + 2] = c.b;
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 6.5;
      confettiVel[i * 3] = Math.cos(ang) * spd;
      confettiVel[i * 3 + 1] = 3.2 + Math.random() * 5.8;
      confettiVel[i * 3 + 2] = Math.sin(ang) * spd;
      confettiPos[i * 3] = 10.6;
      confettiPos[i * 3 + 1] = -20;
      confettiPos[i * 3 + 2] = 0;
    }
    const confettiGeo = new THREE.BufferGeometry();
    confettiGeo.setAttribute('position', new THREE.BufferAttribute(confettiPos, 3));
    confettiGeo.setAttribute('color', new THREE.BufferAttribute(confettiCol, 3));
    const confettiMat = new THREE.PointsMaterial({
      map: softTex,
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const confettiPoints = new THREE.Points(confettiGeo, confettiMat);
    scene.add(confettiPoints);
    disposables.push(confettiGeo, confettiMat);

    // Partículas 3: Tufos de grama / poeira levantando nos chutes e passes
    const turfCount = 48;
    const turfPos = new Float32Array(turfCount * 3);
    const turfVel = new Float32Array(turfCount * 3);
    const turfGeo = new THREE.BufferGeometry();
    turfGeo.setAttribute('position', new THREE.BufferAttribute(turfPos, 3));
    const turfMat = new THREE.PointsMaterial({
      map: softTex,
      color: 0xbef264,
      size: 0.22,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    for (let i = 0; i < turfCount; i++) {
      turfPos[i * 3 + 1] = -10;
      turfVel[i * 3 + 1] = 0;
    }
    const turfPoints = new THREE.Points(turfGeo, turfMat);
    scene.add(turfPoints);
    disposables.push(turfGeo, turfMat);

    // Post-processing: Bloom seletivo + Output ACES + Color Grading & Motion Blur direcional
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let gradePass: ShaderPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(width / 2), Math.floor(height / 2)),
        0.24, // halo cinematográfico sutil (sem estourar camisas ou placa LED!)
        0.38, // radius controlado
        1.25  // threshold HDR estrito: só lâmpadas dos refletores, sol e faíscas brilham
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      gradePass = new ShaderPass(ColorGradingMotionShader);
      composer.addPass(gradePass);
      renderer.compile(scene, camera);
    }

    // Estado pré-alocado fora do loop (zero GC por frame)
    const ballHistory: Array<{ x: number; y: number; z: number }> = Array.from(
      { length: trailCount + 1 },
      () => ({ x: 0, y: 0.3, z: 0 })
    );
    let historyHead = 0;
    let lastProgress = 0;
    let turfCursor = 0;
    let inView = true;
    let isHidden = document.hidden;
    let rafId = 0;
    let startTime = performance.now();
    let prevBallX = 0;
    let prevBallZ = 0;

    const spawnTurfBurst = (x: number, z: number, count: number) => {
      for (let k = 0; k < count; k++) {
        const idx = (turfCursor + k) % turfCount;
        turfPos[idx * 3] = x + (Math.random() - 0.5) * 0.4;
        turfPos[idx * 3 + 1] = 0.08;
        turfPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
        const a = Math.random() * Math.PI * 2;
        const spd = 0.8 + Math.random() * 2.2;
        turfVel[idx * 3] = Math.cos(a) * spd;
        turfVel[idx * 3 + 1] = 1.6 + Math.random() * 2.2;
        turfVel[idx * 3 + 2] = Math.sin(a) * spd;
      }
      turfCursor = (turfCursor + count) % turfCount;
    };

    const renderFrame = (now: number) => {
      const elapsedMs = now - startTime;
      const elapsedSec = elapsedMs * 0.001;
      const progress = (elapsedMs % LOOP_DURATION_MS) / LOOP_DURATION_MS;
      const inGoal = progress >= 0.415 && progress <= 0.525;
      const isCelebrating = progress >= 0.42 && progress <= 0.52;

      skyMat.uniforms.uTime.value = elapsedSec;
      beamMat.uniforms.uTime.value = elapsedSec;

      // Movimento sutil de câmera de transmissão acompanhando a bola (enquadramento firme mobile)
      const ballPos = sampleBall(progress);
      const targetCamX = THREE.MathUtils.clamp(ballPos.x * 0.2, -2.2, 2.2);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, 0.04);
      camera.position.y = 10.4 + Math.sin(elapsedSec * 0.4) * 0.25;
      camera.position.z = 17.6;
      camera.lookAt(ballPos.x * 0.12, 0.35, -0.35);

      // Atualiza placar HTML e badge GOOOL! sem re-render React
      if (scoreRedRef.current) {
        scoreRedRef.current.textContent = progress >= 0.42 && progress < 0.96 ? '1' : '0';
      }
      if (goalBadgeRef.current) {
        if (inGoal) {
          const local = (progress - 0.415) / (0.525 - 0.415);
          const alpha = Math.min(1, Math.sin(local * Math.PI) * 1.45);
          const pop = 0.88 + Math.min(1, local * 4) * 0.14;
          goalBadgeRef.current.style.opacity = alpha.toFixed(2);
          goalBadgeRef.current.style.transform = `translate(-50%, -50%) scale(${pop.toFixed(2)})`;
        } else {
          goalBadgeRef.current.style.opacity = '0';
        }
      }

      // Bandeirinhas tremulando com o vento
      for (let i = 0; i < flagMeshes.length; i++) {
        flagMeshes[i].rotation.y = Math.sin(elapsedSec * 4.5 + i) * 0.28;
      }

      // Atualiza os 14 bonequinhos 3D
      for (let i = 0; i < rigs.length; i++) {
        const rig = rigs[i];
        const pos = samplePath(rig.def.path, progress);
        const speed = Math.min(1, Math.hypot(pos.dx, pos.dz) / 2.2);
        const phase = elapsedSec * 11 + i * 1.3;
        const strikerCeleb = isCelebrating && rig.id === 'r-6';
        const hop = strikerCeleb
          ? Math.abs(Math.sin(elapsedSec * 12)) * 0.58
          : Math.abs(Math.sin(phase)) * (0.04 + speed * 0.1);

        rig.group.position.set(pos.x, hop, pos.z);
        const targetYaw =
          Math.abs(pos.dx) + Math.abs(pos.dz) > 0.25
            ? Math.atan2(pos.dx, pos.dz)
            : rig.def.team === 'red'
              ? Math.PI / 2
              : -Math.PI / 2;
        rig.group.rotation.y = targetYaw;

        const swing = Math.sin(phase) * (0.28 + speed * 0.52);
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;

        if (strikerCeleb) {
          rig.leftArm.rotation.x = -2.75;
          rig.rightArm.rotation.x = -2.75;
        } else {
          rig.leftArm.rotation.x = -swing * 0.72;
          rig.rightArm.rotation.x = swing * 0.72;
        }
      }

      // Bola + velocidade para Motion Blur + buracos de grama nos chutes
      const vx = ballPos.x - prevBallX;
      const vz = ballPos.z - prevBallZ;
      const ballSpeed = Math.hypot(vx, vz);
      prevBallX = ballPos.x;
      prevBallZ = ballPos.z;

      ballMesh.position.set(ballPos.x, ballPos.y, ballPos.z);
      ballMesh.rotation.x += ballSpeed * 1.25;
      ballMesh.rotation.z -= vx * 0.9;

      // Dispara tufos de grama nos grandes lances/chutes
      const kickFrames = [0.13, 0.21, 0.36, 0.70, 0.77];
      for (const kf of kickFrames) {
        if (lastProgress < kf && progress >= kf) {
          spawnTurfBurst(ballPos.x, ballPos.z, 12);
        }
      }
      lastProgress = progress;

      // Rastro geométrico da bola (Motion Blur)
      historyHead = (historyHead + 1) % ballHistory.length;
      ballHistory[historyHead].x = ballPos.x;
      ballHistory[historyHead].y = ballPos.y;
      ballHistory[historyHead].z = ballPos.z;
      const trailStrength = Math.min(1, ballSpeed / 0.22);
      for (let i = 0; i < trailCount; i++) {
        const idx = (historyHead - i - 1 + ballHistory.length) % ballHistory.length;
        const h = ballHistory[idx];
        trailMeshes[i].position.set(h.x, h.y, h.z);
        trailMats[i].opacity = trailStrength * (0.42 - i * 0.075);
      }

      // Rede direita balança no gol
      const netRipple =
        progress >= 0.415 && progress <= 0.48
          ? Math.sin(((progress - 0.415) / 0.065) * Math.PI) * 0.45
          : 0;
      rightGoal.net.position.x = 0.56 + netRipple;

      // Poeira iluminada flutuando dentro dos feixes de luz
      const dAttr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < dustCount; i++) {
        const seed = dustSeeds[i];
        dAttr.setY(i, dAttr.getY(i) + Math.sin(elapsedSec * 0.9 + seed) * 0.004);
        dAttr.setX(i, dAttr.getX(i) + Math.cos(elapsedSec * 0.6 + seed) * 0.003);
      }
      dAttr.needsUpdate = true;

      // Tufos de grama caindo com gravidade
      const tAttr = turfGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < turfCount; i++) {
        if (turfPos[i * 3 + 1] > -1) {
          turfPos[i * 3] += turfVel[i * 3] * 0.016;
          turfPos[i * 3 + 1] += turfVel[i * 3 + 1] * 0.016;
          turfPos[i * 3 + 2] += turfVel[i * 3 + 2] * 0.016;
          turfVel[i * 3 + 1] -= 9.5 * 0.016;
          if (turfPos[i * 3 + 1] < 0) turfPos[i * 3 + 1] = -10;
        }
      }
      tAttr.needsUpdate = true;

      // Explosão de confetes e faíscas no gol
      const cAttr = confettiGeo.getAttribute('position') as THREE.BufferAttribute;
      if (inGoal) {
        const local = (progress - 0.415) / (0.525 - 0.415);
        const t = local * 1.45;
        confettiMat.opacity = Math.max(0, 1 - local * 0.8);
        for (let i = 0; i < confettiCount; i++) {
          confettiPos[i * 3] = 10.6 + confettiVel[i * 3] * t;
          confettiPos[i * 3 + 1] = 1.6 + confettiVel[i * 3 + 1] * t - 4.4 * t * t;
          confettiPos[i * 3 + 2] = confettiVel[i * 3 + 2] * t;
        }
        cAttr.needsUpdate = true;
      } else if (confettiMat.opacity > 0) {
        confettiMat.opacity = 0;
      }

      // Render final (GPU: EffectComposer com Bloom + Color Grading + Motion Blur direcional)
      if (composer && gradePass && bloomPass) {
        gradePass.uniforms.uTime.value = elapsedSec;
        gradePass.uniforms.uGoalBoost.value = inGoal ? 1.0 : 0.0;
        const blurGate = Math.max(0, (trailStrength - 0.38) / 0.62);
        gradePass.uniforms.uBlurStrength.value = Math.min(1.0, blurGate * (inGoal ? 0.95 : 0.45));
        gradePass.uniforms.uBlurDir.value.set(vx, vz).normalize();
        bloomPass.strength = inGoal ? 0.42 : 0.24;
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        rafId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          rafId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          rafId = window.setTimeout(cb, 80);
        }
      };
      rafId = window.setTimeout(poll, 6);
    };

    let disposed = false;
    const tick = (now: number) => {
      if (disposed || isHidden || !inView) return;
      renderFrame(now);
      if (isSoftwareGl) afterDraw(() => tick(performance.now()));
      else rafId = requestAnimationFrame(tick);
    };

    const resume = () => {
      if (disposed || isHidden || !inView) return;
      cancelAnimationFrame(rafId);
      clearTimeout(rafId);
      rafId = requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      isHidden = document.hidden;
      if (isHidden) {
        cancelAnimationFrame(rafId);
        clearTimeout(rafId);
      } else {
        resume();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
        if (inView) resume();
        else {
          cancelAnimationFrame(rafId);
          clearTimeout(rafId);
        }
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    const ro = new ResizeObserver(() => {
      const w = Math.max(320, container.clientWidth || 640);
      const h = Math.max(180, container.clientHeight || 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      if (composer) composer.setSize(w, h);
      if (bloomPass) bloomPass.resolution.set(Math.floor(w / 2), Math.floor(h / 2));
    });
    ro.observe(container);

    // Primeiro frame imediato
    tick(performance.now());

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
      io.disconnect();
      ro.disconnect();
      if (reflectorObj) {
        const refAny = reflectorObj as any;
        if (typeof refAny.dispose === 'function') refAny.dispose();
        if (refAny.material && typeof refAny.material.dispose === 'function') refAny.material.dispose();
      }
      if (composer) composer.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#10233d] select-none">
      {/* Container WebGL isolado de overlays React */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Placar ao vivo compacto posicionado no alto para deixar o campo e placa LED livres */}
      <div
        className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full flex items-center gap-1.5 border border-white/25 shadow-md"
        style={{ backgroundColor: 'rgba(6, 18, 36, 0.88)' }}
      >
        <span className="w-2 h-2 rounded-[2px] bg-[#d90429] border border-white/80 shrink-0" />
        <span className="text-[10px] font-extrabold text-white tracking-wide">OUS</span>
        <span ref={scoreRedRef} className="font-scoreboard-num text-xs sm:text-sm font-black text-amber-300 leading-none">
          0
        </span>
        <span className="text-[9px] font-bold text-white/60">×</span>
        <span className="font-scoreboard-num text-xs sm:text-sm font-black text-white leading-none">0</span>
        <span className="text-[10px] font-extrabold text-white tracking-wide">ALE</span>
        <span className="w-2 h-2 rounded-[2px] bg-[#1d5daf] border border-white/80 shrink-0" />
      </div>

      {/* Celebração GOOOL! */}
      <div
        ref={goalBadgeRef}
        className="pointer-events-none absolute top-1/2 left-1/2 px-5 py-2 rounded-full border-2 border-white shadow-xl"
        style={{
          opacity: 0,
          transform: 'translate(-50%, -50%) scale(0.9)',
          background: 'linear-gradient(90deg, #e30613 0%, #f59e0b 50%, #e30613 100%)',
        }}
      >
        <span className="font-headline-sm text-lg sm:text-xl font-black text-white tracking-widest uppercase">
          GOOOL! ⚽
        </span>
      </div>
    </div>
  );
};

export default LiveMiniPitch3D;
