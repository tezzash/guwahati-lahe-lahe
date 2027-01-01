import * as THREE from 'three';

export interface SkyDomeController {
  mesh: THREE.Mesh;
  update: (
    timeOfDay: number,
    simTime: number,
    rainIntensity: number,
    sunDir: THREE.Vector3,
    hdrStrength: number,
  ) => void;
  dispose: () => void;
}

/**
 * Smooth atmospheric sky dome with Rayleigh horizon glow, sun disc,
 * drifting monsoon/golden clouds, twinkling night stars, and soft
 * equirectangular HDRI crossfade so weather/time transitions never jump.
 */
export function createAtmosphereSkyDome(radius = 4500): SkyDomeController {
  const geo = new THREE.SphereGeometry(radius, 32, 20);
  const uniforms = {
    uTopColor: { value: new THREE.Color(0x3a6e9e) },
    uHorizonColor: { value: new THREE.Color(0xe5ba91) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.35, 0.6).normalize() },
    uSunColor: { value: new THREE.Color(0xffe1ad) },
    uTime: { value: 0 },
    uCloudCover: { value: 0.32 },
    uNight: { value: 0 },
    uOpacity: { value: 1 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    transparent: true,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uCloudCover;
      uniform float uNight;
      uniform float uOpacity;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(uHorizonColor, uTopColor, pow(elev, 0.55));

        // Soft sun glow & crisp disc
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        sky += uSunColor * (pow(sunAmt, 8.0) * 0.35 + pow(sunAmt, 160.0) * 1.1) * (1.0 - uNight * 0.85);

        // Drifting layered clouds
        if (dir.y > 0.04) {
          vec2 cuv = dir.xz / (dir.y + 0.18) * 1.35 + vec2(uTime * 0.014, uTime * 0.006);
          float cl = fbm(cuv);
          float mask = smoothstep(0.66 - uCloudCover * 0.35, 0.82 - uCloudCover * 0.12, cl);
          vec3 cloudCol = mix(vec3(0.95, 0.92, 0.88), uSunColor, 0.32 * (1.0 - uNight));
          cloudCol = mix(cloudCol, vec3(0.28, 0.34, 0.42), uNight * 0.72 + max(0.0, uCloudCover - 0.55) * 0.7);
          sky = mix(sky, cloudCol, mask * smoothstep(0.04, 0.22, dir.y) * 0.72);
        }

        // Subtle twinkling stars at night
        if (uNight > 0.15 && dir.y > 0.08) {
          vec2 starUv = floor(dir.xz / (dir.y + 0.25) * 95.0);
          float st = hash(starUv);
          if (st > 0.992) {
            float tw = 0.5 + 0.5 * sin(uTime * 3.0 + st * 90.0);
            sky += vec3(0.9, 0.94, 1.0) * uNight * tw * smoothstep(0.08, 0.35, dir.y);
          }
        }

        gl_FragColor = vec4(sky, uOpacity);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  const topDay = new THREE.Color(0x3f7fb5);
  const horDay = new THREE.Color(0xc2dceb);
  const topSunset = new THREE.Color(0x3b4d78);
  const horSunset = new THREE.Color(0xf09f63);
  const topNight = new THREE.Color(0x0b1320);
  const horNight = new THREE.Color(0x1f3047);
  const topRain = new THREE.Color(0x3a4a57);
  const horRain = new THREE.Color(0x697c8a);

  return {
    mesh,
    update(timeOfDay, simTime, rainIntensity, sunDir, hdrStrength) {
      const nightAmt =
        timeOfDay < 5.2 || timeOfDay > 19.6
          ? 1
          : timeOfDay < 6.4
            ? 1 - (timeOfDay - 5.2) / 1.2
            : timeOfDay > 18.2
              ? (timeOfDay - 18.2) / 1.4
              : 0;
      const sunsetAmt =
        Math.exp(-Math.pow((timeOfDay - 17.5) / 1.6, 2)) +
        Math.exp(-Math.pow((timeOfDay - 6.3) / 1.2, 2));

      uniforms.uTopColor.value.copy(topDay).lerp(topSunset, Math.min(1, sunsetAmt)).lerp(topNight, nightAmt).lerp(topRain, rainIntensity * 0.8);
      uniforms.uHorizonColor.value.copy(horDay).lerp(horSunset, Math.min(1, sunsetAmt)).lerp(horNight, nightAmt).lerp(horRain, rainIntensity * 0.8);
      uniforms.uSunColor.value.setHex(sunsetAmt > 0.35 ? 0xffbe75 : 0xfff3db);
      uniforms.uSunDir.value.copy(sunDir).normalize();
      uniforms.uTime.value = simTime;
      uniforms.uCloudCover.value = THREE.MathUtils.lerp(0.34, 0.88, rainIntensity);
      uniforms.uNight.value = nightAmt;
      // Soft crossfade so HDRI sunset photo peeks through cleanly at golden hour
      uniforms.uOpacity.value = THREE.MathUtils.clamp(1.0 - hdrStrength * 0.72, 0.12, 1.0);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
