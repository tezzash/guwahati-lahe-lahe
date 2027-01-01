/**
 * Typed external asset pipeline for Guwahati: Lahe Lahe (Path A AA foundation).
 *
 * Provides:
 * - Real Radiance HDRI environment loading via RGBELoader + PMREMGenerator
 *   (loads the bundled CC0 Poly Haven "Venice Sunset" HDRI from public/assets/aistudio/).
 * - Extensible GLTF/Draco asset registry for plugging in authored .glb hero vehicles,
 *   Guwahati landmarks, and rigged skeletal characters without changing engine callers.
 */
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

export const BUNDLED_HDRI_URL = `${import.meta.env.BASE_URL}assets/aistudio/sky-sunset_0e72ed46.txt`;

export interface GlbOverrideEntry {
  id: string;
  url: string;
  scale?: number;
  yOffset?: number;
  credit?: string;
}

/**
 * Drop authored compressed .glb overrides here (e.g. hero vehicles, Cotton University arch,
 * Gauhati High Court, rigged pedestrian/driver) keyed by logical game entity ID.
 */
export const GLB_ASSET_OVERRIDES: Record<string, GlbOverrideEntry> = {};

let sharedGltfLoader: GLTFLoader | null = null;
let sharedDracoLoader: DRACOLoader | null = null;

export function getGltfLoader(): GLTFLoader {
  if (!sharedGltfLoader) {
    sharedGltfLoader = new GLTFLoader();
    sharedDracoLoader = new DRACOLoader();
    sharedDracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    sharedGltfLoader.setDRACOLoader(sharedDracoLoader);
  }
  return sharedGltfLoader;
}

export async function loadOptionalGlbOverride(id: string): Promise<THREE.Group | null> {
  const entry = GLB_ASSET_OVERRIDES[id];
  if (!entry) return null;
  return new Promise((resolve) => {
    getGltfLoader().load(
      entry.url,
      (gltf) => {
        const root = gltf.scene;
        if (entry.scale) root.scale.setScalar(entry.scale);
        if (entry.yOffset) root.position.y += entry.yOffset;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        resolve(root);
      },
      undefined,
      () => resolve(null),
    );
  });
}

/**
 * Loads the bundled CC0 Radiance HDRI equirectangular map into a PMREM texture
 * for physically-based sky reflections across car paint, glass, and wet tarmac.
 */
export async function loadBundledHdriEnvironment(
  renderer: THREE.WebGLRenderer,
  url: string = BUNDLED_HDRI_URL,
): Promise<{ envRT: THREE.WebGLRenderTarget; texture: THREE.Texture } | null> {
  try {
    const loader = new RGBELoader();
    loader.setDataType(THREE.HalfFloatType);
    const equirect = await loader.loadAsync(url);
    equirect.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(equirect);
    equirect.dispose();
    pmrem.dispose();
    return { envRT, texture: envRT.texture };
  } catch {
    return null;
  }
}

export function disposeAssetRegistry(): void {
  sharedDracoLoader?.dispose();
  sharedDracoLoader = null;
  sharedGltfLoader = null;
}
