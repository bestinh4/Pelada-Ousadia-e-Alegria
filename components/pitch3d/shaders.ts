import * as THREE from 'three';

/**
 * Sky dome GLSL shader (Céu HDRI visual com gradiente crepuscular dourado + nuvens fBM animadas).
 */
export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.42, 0.18, -0.89).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Céu crepuscular de estádio: horizonte âmbar/dourado -> azul-marinho no topo
        vec3 horizonCol = vec3(0.95, 0.48, 0.25);
        vec3 midCol = vec3(0.14, 0.28, 0.55);
        vec3 zenithCol = vec3(0.03, 0.08, 0.22);

        vec3 sky = mix(horizonCol, midCol, smoothstep(0.0, 0.28, h));
        sky = mix(sky, zenithCol, smoothstep(0.22, 0.82, h));

        // Sol baixo HDR com halo quente
        float sunDot = max(0.0, dot(dir, uSunDir));
        sky += vec3(1.2, 0.72, 0.32) * pow(sunDot, 10.0) * 0.75;
        sky += vec3(2.8, 2.1, 1.35) * pow(sunDot, 140.0);

        // Nuvens procedurais fBM deslizando suavemente
        if (dir.y > 0.02) {
          vec2 cloudUv = dir.xz / (dir.y + 0.16) * 1.4 + vec2(uTime * 0.015, uTime * 0.006);
          float c = fbm(cloudUv);
          float cloudMask = smoothstep(0.46, 0.78, c) * smoothstep(0.02, 0.2, dir.y) * (1.0 - smoothstep(0.65, 1.0, h));
          vec3 cloudCol = mix(vec3(0.22, 0.30, 0.48), vec3(1.15, 0.68, 0.40), pow(sunDot, 3.0) * 0.85 + 0.2);
          sky = mix(sky, cloudCol, cloudMask * 0.65);
        }

        // Névoa suave abaixo da linha do horizonte
        if (dir.y < 0.0) {
          sky = mix(horizonCol * 0.65, vec3(0.03, 0.10, 0.08), clamp(-dir.y * 4.0, 0.0, 1.0));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

/**
 * Luz volumétrica (god-rays) cônica saindo dos refletores com névoa animada + borda Fresnel suave.
 */
export function createVolumetricBeamMaterial(color = 0xfff0c4, intensity = 0.22): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uIntensity: { value: intensity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormalView = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(41.1, 289.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // vUv.y = 1 no topo do refletor, 0 na base no gramado
        float along = smoothstep(0.0, 0.92, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
        float edge = abs(dot(normalize(vNormalView), normalize(vViewPos)));
        float fresnel = pow(edge, 1.65);

        // Poeira/névoa atmosférica deslizando dentro do feixe
        float haze = 0.72 + 0.28 * noise(vec2(vUv.x * 6.0 + uTime * 0.12, vUv.y * 4.0 - uTime * 0.25));
        float alpha = along * fresnel * haze * uIntensity;
        gl_FragColor = vec4(uColor * (1.0 + alpha * 0.8), alpha);
      }
    `,
  });
}

/**
 * ShaderPass final de Motion Blur direcional dinâmico + Color Grading cinematográfico
 * (split-toning quente/frio, saturação equilibrada, vinheta e micro-grão).
 */
export const ColorGradingMotionShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uBlurStrength: { value: 0 },
    uBlurDir: { value: new THREE.Vector2(1, 0) },
    uGoalBoost: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uBlurStrength;
    uniform vec2 uBlurDir;
    uniform float uGoalBoost;
    varying vec2 vUv;

    float filmGrain(vec2 uv, float t) {
      return fract(sin(dot(uv + fract(t * 0.37), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    }

    void main() {
      // Motion blur direcional (5 amostras leves em GPU) ativado nos chutes e gols
      vec2 stepUv = normalize(uBlurDir + vec2(0.0001)) * uBlurStrength * 0.009;
      vec3 col = texture2D(tDiffuse, vUv).rgb * 0.32;
      col += texture2D(tDiffuse, vUv - stepUv * 2.0).rgb * 0.12;
      col += texture2D(tDiffuse, vUv - stepUv).rgb * 0.22;
      col += texture2D(tDiffuse, vUv + stepUv).rgb * 0.22;
      col += texture2D(tDiffuse, vUv + stepUv * 2.0).rgb * 0.12;

      // Color grading cinematográfico:
      // 1) Lift/Gamma/Gain (sombras levemente frias/azuladas, realces dourados)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.95, 0.98, 1.06);
      vec3 highlightTint = vec3(1.06, 1.01, 0.94);
      col *= mix(shadowTint, highlightTint, smoothstep(0.18, 0.78, luma));

      // 2) Contraste suave + realce leve em gol
      col = max(vec3(0.0), (col - 0.5) * (1.07 + uGoalBoost * 0.06) + 0.5);

      // 3) Saturação viva (valoriza gramado esmeralda, vermelho Croácia e azul-marinho)
      float sat = 1.16 + uGoalBoost * 0.12;
      float newLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(newLuma), col, sat);

      // 4) Vinheta sutil de câmera de transmissão
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * 0.52;
      col *= clamp(vig, 0.62, 1.0);

      // 5) Micro-grão procedural de filme (anti-banding + acabamento de cinema)
      col += filmGrain(vUv, uTime) * 0.016;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};
