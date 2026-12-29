import * as THREE from 'three';

// Ruído procedural 2D determinístico (Value Noise + fBM)
function hash2D(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x: number, y: number, seed = 42): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);

  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);

  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function fbm2D(x: number, y: number, octaves = 4, seed = 42): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let maxAmp = 0;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * valueNoise2D(x * frequency, y * frequency, seed + i * 31);
    maxAmp += amplitude;
    amplitude *= 0.5;
    frequency *= 2.02;
  }
  return value / maxAmp;
}

export interface PitchTextureSet {
  albedoMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Gera mapas PBR completos do gramado usando ruído procedural:
 * - Albedo (SRGB): faixas de corte, desgaste nas áreas e linhas brancas
 * - Normal Map (Linear): micro-relevo de lâminas de grama + sulcos das linhas (Sobel)
 * - Roughness Map (Linear): faixas com orvalho brilhante vs áreas gastas foscas
 */
export function createPitchTextures(maxAnisotropy: number, size = 512): PitchTextureSet {
  const width = size * 2; // 2:1 matching pitch proportions
  const height = size;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(width, height);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(width, height);

  const heightField = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    const v = y / height;
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const idx = y * width + x;
      const pIdx = idx * 4;

      // Faixas de corte do gramado (10 faixas verticais)
      const stripe = Math.floor(u * 10) % 2 === 0 ? 1 : 0;
      const crossNoise = fbm2D(u * 16, v * 8, 4, 17);
      const bladeNoise = valueNoise2D(u * 180, v * 90, 99);
      const microBlade = hash2D(x, y, 7);

      // Desgaste sutil perto das pequenas áreas dos goleiros
      const leftGoalDist = Math.hypot((u - 0.08) * 1.9, v - 0.5);
      const rightGoalDist = Math.hypot((u - 0.92) * 1.9, v - 0.5);
      const wear = Math.max(0, 1 - Math.min(leftGoalDist, rightGoalDist) / 0.14);

      // Orvalho / brilho sutil no corredor central (variação de roughness)
      const dewBand = fbm2D(u * 6 + 3.1, v * 6 + 1.4, 3, 211);
      const puddleMask = Math.max(0, Math.min(1, (dewBand - 0.54) * 3.8));

      // Cor base rica e vibrante de grama de estádio society bem cuidada
      const baseR = stripe ? 22 : 16;
      const baseG = stripe ? 128 : 102;
      const baseB = stripe ? 56 : 44;

      const patchShift = (crossNoise - 0.5) * 18 + (bladeNoise - 0.5) * 12;
      // Mistura leve para terra/grama rala na pequena área
      const r = THREE.MathUtils.clamp(THREE.MathUtils.lerp(baseR + patchShift * 0.4, 82, wear * 0.36), 8, 255);
      const g = THREE.MathUtils.clamp(THREE.MathUtils.lerp(baseG + patchShift, 100, wear * 0.28), 32, 255);
      const b = THREE.MathUtils.clamp(THREE.MathUtils.lerp(baseB + patchShift * 0.35, 52, wear * 0.24), 14, 255);

      aImg.data[pIdx] = r;
      aImg.data[pIdx + 1] = g;
      aImg.data[pIdx + 2] = b;
      aImg.data[pIdx + 3] = 255;

      // Heightfield para o normal map (lâminas + ruído)
      heightField[idx] = bladeNoise * 0.55 + microBlade * 0.22 + crossNoise * 0.23 - wear * 0.16;

      // Roughness linear (0 = espelho, 255 = fosco total)
      // Grama normal ~0.82, faixas com orvalho sutil ~0.42, áreas gastas ~0.94
      let rough = stripe ? 0.76 : 0.85;
      rough = THREE.MathUtils.lerp(rough, 0.42, puddleMask * 0.72);
      rough = THREE.MathUtils.lerp(rough, 0.94, wear * 0.6);
      rough += (bladeNoise - 0.5) * 0.08;
      const rByte = Math.round(THREE.MathUtils.clamp(rough, 0.26, 0.98) * 255);

      rImg.data[pIdx] = rByte;
      rImg.data[pIdx + 1] = rByte;
      rImg.data[pIdx + 2] = rByte;
      rImg.data[pIdx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Marcações oficiais brancas no campo (albedo + leve brilho na roughness)
  const padX = width * 0.055;
  const padY = height * 0.075;
  const fW = width - padX * 2;
  const fH = height - padY * 2;
  const drawMarkings = (ctx: CanvasRenderingContext2D, color: string, lineWidth: number) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';

    ctx.strokeRect(padX, padY, fW, fH);
    // Linha do meio
    ctx.beginPath();
    ctx.moveTo(width / 2, padY);
    ctx.lineTo(width / 2, height - padY);
    ctx.stroke();

    // Círculo central
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, fH * 0.19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, lineWidth * 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Grande área esquerda
    const penW = fW * 0.16;
    const penH = fH * 0.54;
    ctx.strokeRect(padX, (height - penH) / 2, penW, penH);
    // Pequena área esquerda
    const goalBoxW = fW * 0.068;
    const goalBoxH = fH * 0.28;
    ctx.strokeRect(padX, (height - goalBoxH) / 2, goalBoxW, goalBoxH);
    ctx.beginPath();
    ctx.arc(padX + fW * 0.115, height / 2, lineWidth * 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Grande área direita
    ctx.strokeRect(width - padX - penW, (height - penH) / 2, penW, penH);
    // Pequena área direita
    ctx.strokeRect(width - padX - goalBoxW, (height - goalBoxH) / 2, goalBoxW, goalBoxH);
    ctx.beginPath();
    ctx.arc(width - padX - fW * 0.115, height / 2, lineWidth * 0.85, 0, Math.PI * 2);
    ctx.fill();
  };

  drawMarkings(aCtx, 'rgba(232,239,235,0.9)', Math.max(3, size * 0.0085));
  // Linhas pintadas ficam um pouco mais lisas (roughness ~0.58)
  drawMarkings(rCtx, 'rgb(148,148,148)', Math.max(3, size * 0.0085));

  // Normal map derivado por filtro Sobel a partir do heightfield procedural
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = width;
  normalCanvas.height = height;
  const nCtx = normalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(width, height);
  const strength = 1.7;

  for (let y = 0; y < height; y++) {
    const ym = Math.max(0, y - 1);
    const yp = Math.min(height - 1, y + 1);
    for (let x = 0; x < width; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(width - 1, x + 1);

      const tl = heightField[ym * width + xm];
      const tc = heightField[ym * width + x];
      const tr = heightField[ym * width + xp];
      const ml = heightField[y * width + xm];
      const mr = heightField[y * width + xp];
      const bl = heightField[yp * width + xm];
      const bc = heightField[yp * width + x];
      const br = heightField[yp * width + xp];

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const pIdx = (y * width + x) * 4;
      nImg.data[pIdx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      nImg.data[pIdx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      nImg.data[pIdx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      nImg.data[pIdx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = maxAnisotropy;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  return {
    albedoMap,
    normalMap,
    roughnessMap,
    dispose: () => {
      albedoMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Gera mapa de textura + normal map + roughness map para a bola de futebol clássica.
 */
export function createBallTextures(maxAnisotropy: number) {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  cCtx.fillStyle = '#f8fafc';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(64,64,64)'; // couro sintético brilhante (0.25)
  rCtx.fillRect(0, 0, size, size);

  const patches: Array<[number, number, number]> = [
    [size * 0.2, size * 0.28, 22],
    [size * 0.5, size * 0.22, 23],
    [size * 0.8, size * 0.28, 22],
    [size * 0.35, size * 0.62, 24],
    [size * 0.65, size * 0.62, 24],
    [size * 0.5, size * 0.9, 20],
    [size * 0.05, size * 0.72, 20],
    [size * 0.95, size * 0.72, 20],
  ];

  const drawPoly = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, sides: number) => {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  for (const [cx, cy, r] of patches) {
    drawPoly(cCtx, cx, cy, r, 5);
    cCtx.fillStyle = '#0f172a';
    cCtx.fill();
    cCtx.strokeStyle = '#cbd5e1';
    cCtx.lineWidth = 3;
    cCtx.stroke();

    // Costuras foscas + gomos brilhantes
    drawPoly(rCtx, cx, cy, r, 5);
    rCtx.fillStyle = 'rgb(88,88,88)';
    rCtx.fill();
    rCtx.strokeStyle = 'rgb(215,215,215)';
    rCtx.lineWidth = 4;
    rCtx.stroke();
  }

  // Normal map simples de relevo das costuras (baseado no roughness/luminância)
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;
  const rData = rCtx.getImageData(0, 0, size, size).data;
  const nImg = nCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;

      const hL = 1 - rData[(y * size + xm) * 4] / 255;
      const hR = 1 - rData[(y * size + xp) * 4] / 255;
      const hU = 1 - rData[(ym * size + x) * 4] / 255;
      const hD = 1 - rData[(yp * size + x) * 4] / 255;

      const dx = (hR - hL) * 2.2;
      const dy = (hD - hU) * 2.2;
      const dz = 1;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const pIdx = (y * size + x) * 4;
      nImg.data[pIdx] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
      nImg.data[pIdx + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
      nImg.data[pIdx + 2] = Math.round(((dz * inv) * 0.5 + 0.5) * 255);
      nImg.data[pIdx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Placa lateral LED quadriculada estilo Croácia (Ousadia & Alegria • Granja Cantinho do Céu).
 */
export function createCroatiaBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#002147';
  ctx.fillRect(0, 0, 1024, 112);

  // Quadriculado vermelho e branco nas duas extremidades (tom controlado para não estourar brilho)
  const sq = 28;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      const isRed = (row + col) % 2 === 0;
      ctx.fillStyle = isRed ? '#c80815' : '#e6ebf0';
      ctx.fillRect(col * sq, row * sq, sq, sq);
      ctx.fillRect(1024 - 6 * sq + col * sq, row * sq, sq, sq);
    }
  }

  // Faixas douradas finas
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 1024, 5);
  ctx.fillRect(0, 107, 1024, 5);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 32px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OUSADIA & ALEGRIA  •  GRANJA CANTINHO DO CÉU', 512, 57);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Textura alpha de rede quadriculada fina para as traves (evita diagonais de wireframe).
 */
export function createGoalNetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(241, 245, 249, 0.78)';
  ctx.lineWidth = 2.2;
  const step = 16;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Textura circular macia para partículas (poeira iluminada, faíscas, grama).
 */
export function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.72)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * Gera um mapa de ambiente HDRI equiretangular 100% procedural (DataTexture FloatType)
 * com céu de entardecer dourado + refletores de estádio de alta radiância (> 1.0)
 * para iluminar metais, bola, camisas e gramado úmido via PMREMGenerator.
 */
export function createProceduralStadiumHDRI(renderer: THREE.WebGLRenderer): THREE.Texture {
  const width = 128;
  const height = 64;
  const data = new Float32Array(width * height * 4);

  const floodDirs = [
    new THREE.Vector3(-0.7, 0.45, -0.55).normalize(),
    new THREE.Vector3(0.7, 0.45, -0.55).normalize(),
    new THREE.Vector3(-0.7, 0.45, 0.55).normalize(),
    new THREE.Vector3(0.7, 0.45, 0.55).normalize(),
  ];
  const sunDir = new THREE.Vector3(-0.42, 0.16, -0.89).normalize();
  const dir = new THREE.Vector3();

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const phi = v * Math.PI; // 0 = zênite, PI = nadir
    const elev = Math.cos(phi); // +1 cima, -1 baixo
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const theta = (u - 0.5) * Math.PI * 2;
      dir.set(Math.sin(phi) * Math.sin(theta), elev, Math.sin(phi) * Math.cos(theta));

      let r = 0;
      let g = 0;
      let b = 0;

      if (elev >= 0) {
        // Gradiente crepuscular / entardecer dourado no horizonte -> azul profundo no topo
        const t = Math.pow(elev, 0.6);
        r = THREE.MathUtils.lerp(1.45, 0.08, t);
        g = THREE.MathUtils.lerp(0.68, 0.2, t);
        b = THREE.MathUtils.lerp(0.38, 0.52, t);

        // Sol baixo quente (radiância HDR real!)
        const sunDot = Math.max(0, dir.dot(sunDir));
        const sunCore = Math.pow(sunDot, 48) * 14.0;
        const sunHalo = Math.pow(sunDot, 6) * 2.2;
        r += sunCore * 1.1 + sunHalo * 1.1;
        g += sunCore * 0.85 + sunHalo * 0.68;
        b += sunCore * 0.5 + sunHalo * 0.35;

        // Nuvens procedurais iluminadas
        const cloud = fbm2D(u * 8, v * 5, 3, 73);
        const cloudMask = Math.max(0, (cloud - 0.48) * 2.1) * (1 - t * 0.7);
        r += cloudMask * 0.42;
        g += cloudMask * 0.28;
        b += cloudMask * 0.22;

        // 4 torres de refletores HDR de alta intensidade
        for (const fDir of floodDirs) {
          const fd = Math.max(0, dir.dot(fDir));
          const lamp = Math.pow(fd, 85) * 12.0 + Math.pow(fd, 14) * 1.4;
          r += lamp * 1.05;
          g += lamp * 0.98;
          b += lamp * 0.88;
        }
      } else {
        // Reflexo difuso do gramado verde na parte inferior do ambiente
        const groundT = Math.min(1, -elev * 2.2);
        r = THREE.MathUtils.lerp(0.28, 0.06, groundT);
        g = THREE.MathUtils.lerp(0.24, 0.26, groundT);
        b = THREE.MathUtils.lerp(0.2, 0.11, groundT);
      }

      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 1;
    }
  }

  const equirect = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.LinearSRGBColorSpace;
  equirect.magFilter = THREE.LinearFilter;
  equirect.minFilter = THREE.LinearFilter;
  equirect.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTex = pmrem.fromEquirectangular(equirect).texture;

  equirect.dispose();
  pmrem.dispose();
  return envTex;
}
