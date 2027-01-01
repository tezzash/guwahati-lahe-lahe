import * as THREE from 'three';

export interface ReflectiveWaterUniforms {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSkyColor: { value: THREE.Color };
  uDeepColor: { value: THREE.Color };
  uShallowColor: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uRain: { value: number };
  uFlow: { value: THREE.Vector2 };
  [uniform: string]: THREE.IUniform<unknown>;
}

/**
 * Custom Fresnel + dual-wave + shore-depth silt gradient + monsoon raindrop ripple water shader
 * used across the Brahmaputra River.
 */
export function createReflectiveWaterMaterial(opts?: {
  deepHex?: number;
  shallowHex?: number;
  skyHex?: number;
  sunHex?: number;
  flowX?: number;
  flowZ?: number;
  opacity?: number;
}): { material: THREE.ShaderMaterial; uniforms: ReflectiveWaterUniforms } {
  const uniforms: ReflectiveWaterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.65, 0.34, 0.68).normalize() },
    uSunColor: { value: new THREE.Color(opts?.sunHex ?? 0xffc985) },
    uSkyColor: { value: new THREE.Color(opts?.skyHex ?? 0xd8a888) },
    uDeepColor: { value: new THREE.Color(opts?.deepHex ?? 0x1b4649) },
    uShallowColor: { value: new THREE.Color(opts?.shallowHex ?? 0x2f7066) },
    uFogColor: { value: new THREE.Color(0xc5dce8) },
    uRain: { value: 0 },
    uFlow: { value: new THREE.Vector2(opts?.flowX ?? 0.08, opts?.flowZ ?? 0.02) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: (opts?.opacity ?? 0.94) < 1,
    vertexShader: /* glsl */ `
      attribute float aShore;
      uniform float uTime;
      uniform float uRain;
      varying vec3 vWorldPos;
      varying float vWave;
      varying float vShore;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.14 + uTime * 1.15) * cos(wp.z * 0.12 + uTime * 0.85);
        float w2 = sin((wp.x - wp.z) * 0.27 - uTime * 1.6);
        float h = (w1 * 0.06 + w2 * 0.03) * (1.0 + uRain * 0.9);
        wp.y += h;
        vWorldPos = wp.xyz;
        vWave = w1 * 0.5 + w2 * 0.5;
        vShore = aShore;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFogColor;
      uniform float uRain;
      uniform vec2 uFlow;
      varying vec3 vWorldPos;
      varying float vWave;
      varying float vShore;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float rainRing(vec2 uv, float t) {
        vec2 id = floor(uv);
        vec2 f = fract(uv) - 0.5;
        float rnd = hash21(id);
        float phase = fract(t * 0.9 + rnd);
        float d = length(f);
        float ring = smoothstep(0.06, 0.0, abs(d - phase * 0.45)) * (1.0 - phase);
        return ring * step(0.45, rnd);
      }

      void main() {
        vec2 p = vWorldPos.xz + uFlow * uTime;
        float nx = cos(p.x * 0.35 + uTime * 1.4) * 0.12 + cos((p.x + p.y) * 0.65 - uTime * 1.9) * 0.07;
        float nz = sin(p.y * 0.31 - uTime * 1.2) * 0.12 + sin((p.y - p.x) * 0.58 + uTime * 1.7) * 0.07;

        float rainRip = 0.0;
        if (uRain > 0.05) {
          rainRip = rainRing(vWorldPos.xz * 0.38, uTime) + rainRing(vWorldPos.xz * 0.27 + 3.1, uTime + 0.4);
          nx += rainRip * 0.22 * uRain;
          nz -= rainRip * 0.22 * uRain;
        }

        vec3 N = normalize(vec3(nx, 1.0, nz));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        fresnel = clamp(fresnel * 0.85 + 0.08, 0.08, 0.92);

        // Depth-blended Assamese river silt near banks (vShore -> 0) transitioning to deep emerald mid-channel
        vec3 siltColor = mix(vec3(0.42, 0.43, 0.32), uShallowColor, 0.45);
        vec3 channelBase = mix(uDeepColor, uShallowColor, clamp(vWave * 0.45 + 0.45, 0.0, 1.0));
        vec3 waterBase = mix(siltColor, channelBase, smoothstep(0.05, 0.68, vShore));
        vec3 reflCol = mix(uSkyColor, uSunColor, pow(max(dot(reflect(-V, N), normalize(uSunDir)), 0.0), 4.0) * 0.65);

        vec3 col = mix(waterBase, reflCol, fresnel * smoothstep(0.0, 0.28, vShore));

        // Specular sun sparkle
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 96.0);
        col += uSunColor * spec * (1.2 - uRain * 0.55);

        // Animated shoreline lap & monsoon wave foam
        float shoreWave = 0.5 + 0.5 * sin(vShore * 36.0 - uTime * 2.4 + sin(vWorldPos.x * 0.08) * 2.0);
        float shoreFoam = (1.0 - smoothstep(0.0, 0.16, vShore)) * (0.35 + 0.45 * shoreWave);
        float foam = smoothstep(0.65, 0.98, abs(vWave)) * 0.09 + rainRip * 0.22 * uRain + shoreFoam;
        col = mix(col, vec3(0.91, 0.93, 0.91), clamp(foam, 0.0, 0.55));

        float dist = length(cameraPosition.xz - vWorldPos.xz);
        float fogAmt = clamp(1.0 - exp(-dist * 0.00058), 0.0, 0.85);
        col = mix(col, uFogColor, fogAmt);

        gl_FragColor = vec4(col, ${((opts?.opacity ?? 0.94)).toFixed(2)});
      }
    `,
  });

  return { material, uniforms };
}
