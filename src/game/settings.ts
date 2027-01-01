export type CameraMode = 'close' | 'chase' | 'first_person' | 'hood';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type FrameRateLimit = 'low' | 'mid' | 'high';
export type RadioStation = 'off' | 'folk' | 'lofi' | 'bihu' | 'rain' | 'funk';

export const FRAME_RATE_FPS: Record<FrameRateLimit, number> = {
  low: 30,
  mid: 60,
  high: 90,
};

export interface GameSettings {
  mouseSensitivity: number; // 0.3 .. 2.2
  invertY: boolean;
  mouseGyro: boolean;
  cameraMode: CameraMode;
  graphicsQuality: GraphicsQuality;
  frameRateLimit: FrameRateLimit;
  dynamicResScale: boolean;
  radioStation: RadioStation;
  radioVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

const SETTINGS_KEY = 'guwahati_lahe_lahe_settings_v3';

export const DEFAULT_SETTINGS: GameSettings = {
  mouseSensitivity: 1.0,
  invertY: false,
  mouseGyro: true,
  cameraMode: 'chase',
  graphicsQuality: 'medium',
  frameRateLimit: 'mid',
  dynamicResScale: true,
  radioStation: 'off',
  radioVolume: 0.7,
  sfxVolume: 0.85,
};

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      mouseSensitivity:
        typeof parsed.mouseSensitivity === 'number'
          ? Math.max(0.3, Math.min(2.2, parsed.mouseSensitivity))
          : DEFAULT_SETTINGS.mouseSensitivity,
      invertY: Boolean(parsed.invertY),
      mouseGyro:
        typeof parsed.mouseGyro === 'boolean' ? parsed.mouseGyro : DEFAULT_SETTINGS.mouseGyro,
      cameraMode:
        parsed.cameraMode === 'close' ||
        parsed.cameraMode === 'chase' ||
        parsed.cameraMode === 'first_person' ||
        parsed.cameraMode === 'hood'
          ? parsed.cameraMode
          : DEFAULT_SETTINGS.cameraMode,
      graphicsQuality:
        parsed.graphicsQuality === 'low' || parsed.graphicsQuality === 'medium' || parsed.graphicsQuality === 'high'
          ? parsed.graphicsQuality
          : DEFAULT_SETTINGS.graphicsQuality,
      frameRateLimit:
        parsed.frameRateLimit === 'low' || parsed.frameRateLimit === 'mid' || parsed.frameRateLimit === 'high'
          ? parsed.frameRateLimit
          : DEFAULT_SETTINGS.frameRateLimit,
      dynamicResScale:
        typeof parsed.dynamicResScale === 'boolean' ? parsed.dynamicResScale : DEFAULT_SETTINGS.dynamicResScale,
      radioStation:
        parsed.radioStation === 'off' ||
        parsed.radioStation === 'folk' ||
        parsed.radioStation === 'lofi' ||
        parsed.radioStation === 'bihu' ||
        parsed.radioStation === 'rain' ||
        parsed.radioStation === 'funk'
          ? parsed.radioStation
          : DEFAULT_SETTINGS.radioStation,
      radioVolume:
        typeof parsed.radioVolume === 'number' ? Math.max(0, Math.min(1, parsed.radioVolume)) : DEFAULT_SETTINGS.radioVolume,
      sfxVolume:
        typeof parsed.sfxVolume === 'number' ? Math.max(0, Math.min(1, parsed.sfxVolume)) : DEFAULT_SETTINGS.sfxVolume,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function persistSettings(next: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function cycleCameraMode(current: CameraMode): CameraMode {
  if (current === 'chase') return 'close';
  if (current === 'close') return 'first_person';
  if (current === 'first_person') return 'hood';
  return 'chase';
}

export function cameraModeLabel(mode: CameraMode): string {
  if (mode === 'close') return 'Close Chase';
  if (mode === 'first_person') return 'Cockpit View';
  if (mode === 'hood') return 'Hood Cam';
  return 'Wide Chase';
}

const RADIO_ORDER: RadioStation[] = ['off', 'folk', 'lofi', 'bihu', 'funk', 'rain'];

export function cycleRadioStation(current: RadioStation): RadioStation {
  const idx = RADIO_ORDER.indexOf(current);
  return RADIO_ORDER[(idx + 1) % RADIO_ORDER.length];
}

export function radioStationLabel(station: RadioStation): string {
  switch (station) {
    case 'folk':
      return 'Assam Folk FM';
    case 'lofi':
      return 'Brahmaputra Lo-Fi';
    case 'bihu':
      return 'Bihu Beats FM';
    case 'funk':
      return 'Lo-Fi Bihu & Funk';
    case 'rain':
      return 'Monsoon Chill';
    default:
      return 'Radio Off';
  }
}

export function radioStationMeta(station: RadioStation): { freq: string; program: string } {
  switch (station) {
    case 'folk':
      return { freq: '90.4 FM', program: 'Borgeet & Dotara Strings' };
    case 'lofi':
      return { freq: '94.3 FM', program: 'Brahmaputra Evening Lo-Fi' };
    case 'bihu':
      return { freq: '101.8 FM', program: 'Dhol & Pepa Festival Beats' };
    case 'funk':
      return { freq: '106.5 FM', program: 'Guwahati Funk Bass & Percussion' };
    case 'rain':
      return { freq: '104.2 FM', program: 'Guwahati Monsoon Ambience' };
    default:
      return { freq: '', program: 'Off' };
  }
}

export function subscribeSettingsChanged(cb: (s: GameSettings) => void): () => void {
  const handler = (e: Event) => {
    const custom = e as CustomEvent<GameSettings>;
    cb(custom.detail ?? loadSettings());
  };
  window.addEventListener('guwahati:settings', handler);
  return () => window.removeEventListener('guwahati:settings', handler);
}

export function updateSettings(patch: Partial<GameSettings>): GameSettings {
  const next: GameSettings = {
    ...loadSettings(),
    ...patch,
  };
  persistSettings(next);
  window.dispatchEvent(new CustomEvent<GameSettings>('guwahati:settings', { detail: next }));
  return next;
}
