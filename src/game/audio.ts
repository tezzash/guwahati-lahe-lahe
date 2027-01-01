import { SurfaceKind, VEHICLE_CATALOG, VehicleId } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxBus: GainNode | null = null;
  private radioBus: GainNode | null = null;
  private muted = false;
  private unlocked = false;
  private radioVolume = 0.7;
  private sfxVolume = 0.85;

  // Multi-harmonic engine synthesis
  private engineOscPrimary: OscillatorNode | null = null;
  private engineOscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private lastGear = 'N';
  private shiftDipUntil = 0;

  // Tire slip screech, rolling surface bed & wind rush
  private skidGain: GainNode | null = null;
  private skidFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  // Monsoon rain + ambient traffic + spatial Brahmaputra River Panner
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private trafficGain: GainNode | null = null;
  private streetNoiseGain: GainNode | null = null;
  private streetNoisePanner: StereoPannerNode | null = null;
  private nextFootstepAt = 0;
  private riverGain: GainNode | null = null;
  private riverPanner: PannerNode | null = null;
  private parkWaterGain: GainNode | null = null;
  private parkBreezeGain: GainNode | null = null;
  private riverBreezeGain: GainNode | null = null;
  private nextBirdAt = 0;
  private nextPaddleAt = 0;
  private nextBellAt = 4.0;

  private radioStation: 'off' | 'folk' | 'lofi' | 'bihu' | 'rain' | 'funk' = 'off';
  private lastRadioBeat = 0;
  private radioStep = 0;
  private lastDholTime = 0;

  private get sfxOut(): AudioNode {
    return this.sfxBus ?? this.ctx!.destination;
  }

  private get radioOut(): AudioNode {
    return this.radioBus ?? this.ctx!.destination;
  }

  public setRadioVolume(v: number): void {
    this.radioVolume = Math.max(0, Math.min(1, v));
    if (this.radioBus && this.ctx) {
      this.radioBus.gain.setTargetAtTime(this.muted ? 0 : this.radioVolume, this.ctx.currentTime, 0.08);
    }
  }

  public setSfxVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume, this.ctx.currentTime, 0.08);
    }
  }

  public setRadioStation(station: 'off' | 'folk' | 'lofi' | 'bihu' | 'rain' | 'funk'): void {
    this.radioStation = station;
    this.radioStep = 0;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfxBus?.gain.setTargetAtTime(m ? 0 : this.sfxVolume, t, 0.08);
    this.radioBus?.gain.setTargetAtTime(m ? 0 : this.radioVolume, t, 0.08);
    if (m) {
      this.engineGain?.gain.setTargetAtTime(0, t, 0.08);
      this.skidGain?.gain.setTargetAtTime(0, t, 0.08);
      this.tireGain?.gain.setTargetAtTime(0, t, 0.08);
      this.windGain?.gain.setTargetAtTime(0, t, 0.08);
      this.rainGain?.gain.setTargetAtTime(0, t, 0.1);
      this.trafficGain?.gain.setTargetAtTime(0, t, 0.1);
      this.streetNoiseGain?.gain.setTargetAtTime(0, t, 0.1);
      this.riverGain?.gain.setTargetAtTime(0, t, 0.1);
      this.riverBreezeGain?.gain.setTargetAtTime(0, t, 0.1);
      this.parkWaterGain?.gain.setTargetAtTime(0, t, 0.1);
      this.parkBreezeGain?.gain.setTargetAtTime(0, t, 0.1);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.unlocked = true;
      this.setupAmbience();
    } catch {
      // Ignore environments without Web Audio
    }
  }

  private setupAmbience(): void {
    if (!this.ctx) return;
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.01;
    this.compressor.release.value = 0.2;
    this.compressor.connect(this.ctx.destination);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.muted ? 0 : this.sfxVolume;
    this.sfxBus.connect(this.compressor);

    this.radioBus = this.ctx.createGain();
    this.radioBus.gain.value = this.muted ? 0 : this.radioVolume;
    this.radioBus.connect(this.compressor);

    // Multi-harmonic engine synthesis (primary + sub octave through dynamic lowpass filter)
    this.engineOscPrimary = this.ctx.createOscillator();
    this.engineOscSub = this.ctx.createOscillator();
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;
    this.engineFilter.Q.value = 1.6;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.45;
    this.engineOscPrimary.type = 'sawtooth';
    this.engineOscSub.type = 'triangle';
    this.engineOscPrimary.frequency.value = 60;
    this.engineOscSub.frequency.value = 30;
    this.engineOscPrimary.connect(this.engineFilter);
    this.engineOscSub.connect(subGain);
    subGain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxOut);
    this.engineOscPrimary.start();
    this.engineOscSub.start();

    // Shared 2-second white-noise buffer
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Tire skid / drift screech bed
    const skidSrc = this.ctx.createBufferSource();
    skidSrc.buffer = noiseBuffer;
    skidSrc.loop = true;
    this.skidFilter = this.ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 1480;
    this.skidFilter.Q.value = 5.2;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    skidSrc.connect(this.skidFilter);
    this.skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.sfxOut);
    skidSrc.start();

    // Rolling tire surface resonance (tarmac hum, wet spray hiss, bridge steel ring, gravel)
    const tireSrc = this.ctx.createBufferSource();
    tireSrc.buffer = noiseBuffer;
    tireSrc.loop = true;
    this.tireFilter = this.ctx.createBiquadFilter();
    this.tireFilter.type = 'bandpass';
    this.tireFilter.frequency.value = 320;
    this.tireFilter.Q.value = 1.1;
    this.tireGain = this.ctx.createGain();
    this.tireGain.gain.value = 0;
    tireSrc.connect(this.tireFilter);
    this.tireFilter.connect(this.tireGain);
    this.tireGain.connect(this.sfxOut);
    tireSrc.start();

    // Speed-driven aerodynamic wind rush
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.7;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxOut);
    windSrc.start();

    // Monsoon rain loop
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = noiseBuffer;
    rainSrc.loop = true;
    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = 'bandpass';
    this.rainFilter.frequency.value = 1200;
    this.rainFilter.Q.value = 0.65;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.sfxOut);
    rainSrc.start();

    // Distant road traffic murmur
    const trafSrc = this.ctx.createBufferSource();
    trafSrc.buffer = noiseBuffer;
    trafSrc.loop = true;
    const trafFilt = this.ctx.createBiquadFilter();
    trafFilt.type = 'lowpass';
    trafFilt.frequency.value = 185;
    this.trafficGain = this.ctx.createGain();
    this.trafficGain.gain.value = 0;
    trafSrc.connect(trafFilt);
    trafFilt.connect(this.trafficGain);
    this.trafficGain.connect(this.sfxOut);
    trafSrc.start();

    // Directional stereo-panned street life shimmer (chatter, distant bazaar/rickshaw atmosphere)
    const stSrc = this.ctx.createBufferSource();
    stSrc.buffer = noiseBuffer;
    stSrc.loop = true;
    const stFilt = this.ctx.createBiquadFilter();
    stFilt.type = 'bandpass';
    stFilt.frequency.value = 780;
    stFilt.Q.value = 1.4;
    this.streetNoiseGain = this.ctx.createGain();
    this.streetNoiseGain.gain.value = 0;
    stSrc.connect(stFilt);
    stFilt.connect(this.streetNoiseGain);
    if (typeof this.ctx.createStereoPanner === 'function') {
      this.streetNoisePanner = this.ctx.createStereoPanner();
      this.streetNoiseGain.connect(this.streetNoisePanner);
      this.streetNoisePanner.connect(this.sfxOut);
    } else {
      this.streetNoiseGain.connect(this.sfxOut);
    }
    stSrc.start();

    // Spatially positioned Brahmaputra River rushing sound (`PannerNode` HRTF)
    const rivSrc = this.ctx.createBufferSource();
    rivSrc.buffer = noiseBuffer;
    rivSrc.loop = true;
    const rivFilt = this.ctx.createBiquadFilter();
    rivFilt.type = 'bandpass';
    rivFilt.frequency.value = 460;
    rivFilt.Q.value = 0.85;
    this.riverGain = this.ctx.createGain();
    this.riverGain.gain.value = 0;

    if (typeof this.ctx.createPanner === 'function') {
      this.riverPanner = this.ctx.createPanner();
      this.riverPanner.panningModel = 'equalpower';
      this.riverPanner.distanceModel = 'inverse';
      this.riverPanner.refDistance = 35;
      this.riverPanner.maxDistance = 600;
      this.riverPanner.rolloffFactor = 1.0;
      rivSrc.connect(rivFilt);
      rivFilt.connect(this.riverGain);
      this.riverGain.connect(this.riverPanner);
      this.riverPanner.connect(this.sfxOut);
    } else {
      rivSrc.connect(rivFilt);
      rivFilt.connect(this.riverGain);
      this.riverGain.connect(this.sfxOut);
    }
    rivSrc.start();

    // Gentle park lake water lapping bed (Dighalipukhuri park & boating world)
    const lakeSrc = this.ctx.createBufferSource();
    lakeSrc.buffer = noiseBuffer;
    lakeSrc.loop = true;
    const lakeFilt = this.ctx.createBiquadFilter();
    lakeFilt.type = 'bandpass';
    lakeFilt.frequency.value = 390;
    lakeFilt.Q.value = 0.65;
    this.parkWaterGain = this.ctx.createGain();
    this.parkWaterGain.gain.value = 0;
    lakeSrc.connect(lakeFilt);
    lakeFilt.connect(this.parkWaterGain);
    this.parkWaterGain.connect(this.sfxOut);
    lakeSrc.start();

    // Soft tree canopy breeze for parks, university quad & Nilachal hilltop
    const breezeSrc = this.ctx.createBufferSource();
    breezeSrc.buffer = noiseBuffer;
    breezeSrc.loop = true;
    const breezeFilt = this.ctx.createBiquadFilter();
    breezeFilt.type = 'bandpass';
    breezeFilt.frequency.value = 680;
    breezeFilt.Q.value = 0.5;
    this.parkBreezeGain = this.ctx.createGain();
    this.parkBreezeGain.gain.value = 0;
    breezeSrc.connect(breezeFilt);
    breezeFilt.connect(this.parkBreezeGain);
    this.parkBreezeGain.connect(this.sfxOut);
    breezeSrc.start();

    // Soft continuous riverside breeze swelling near the Brahmaputra ghats & embankments
    const rBreezeSrc = this.ctx.createBufferSource();
    rBreezeSrc.buffer = noiseBuffer;
    rBreezeSrc.loop = true;
    const rBreezeFilt = this.ctx.createBiquadFilter();
    rBreezeFilt.type = 'bandpass';
    rBreezeFilt.frequency.value = 510;
    rBreezeFilt.Q.value = 0.42;
    this.riverBreezeGain = this.ctx.createGain();
    this.riverBreezeGain.gain.value = 0;
    rBreezeSrc.connect(rBreezeFilt);
    rBreezeFilt.connect(this.riverBreezeGain);
    this.riverBreezeGain.connect(this.sfxOut);
    rBreezeSrc.start();
  }

  public updateInteriorAmbience(
    kind: 'none' | 'lake' | 'park' | 'campus' | 'temple',
    boatSpeedRatio = 0,
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (this.muted || kind === 'none') {
      this.parkWaterGain?.gain.setTargetAtTime(0, t, 0.25);
      this.parkBreezeGain?.gain.setTargetAtTime(0, t, 0.25);
      return;
    }

    const wave = 0.7 + Math.sin(t * 0.72) * 0.3;
    const waterLvl = kind === 'lake' ? 0.055 * wave : kind === 'park' ? 0.022 * wave : 0;
    const breezeLvl = kind === 'lake' ? 0.018 : 0.028 * (0.75 + Math.sin(t * 0.38) * 0.25);
    this.parkWaterGain?.gain.setTargetAtTime(waterLvl, t, 0.35);
    this.parkBreezeGain?.gain.setTargetAtTime(breezeLvl, t, 0.35);

    // Periodic gentle koel / lake songbird chirps
    if (t >= this.nextBirdAt) {
      this.nextBirdAt = t + 2.8 + Math.random() * 5.2;
      this.playBirdChirp(t, kind === 'temple' ? 0.78 : 1.0);
    }

    // Soft rhythmic paddle splash when cruising on Dighalipukhuri Lake
    if (kind === 'lake' && boatSpeedRatio > 0.14 && t >= this.nextPaddleAt) {
      const interval = Math.max(0.45, 1.15 - boatSpeedRatio * 0.55);
      this.nextPaddleAt = t + interval;
      this.playPaddleSplash(t, Math.min(1, boatSpeedRatio));
    }
  }

  private playTempleBell(startT: number, intensity = 0.5): void {
    if (!this.ctx || this.muted) return;
    const base = 392 + (Math.random() - 0.5) * 28; // warm bronze temple bell fundamental
    const partials = [
      { ratio: 1.0, amp: 0.028 * intensity, dur: 3.4 },
      { ratio: 2.02, amp: 0.015 * intensity, dur: 2.3 },
      { ratio: 2.97, amp: 0.008 * intensity, dur: 1.5 },
    ];
    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * p.ratio, startT);
      g.gain.setValueAtTime(0.0001, startT);
      g.gain.linearRampToValueAtTime(p.amp, startT + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, startT + p.dur);
      osc.connect(g);
      g.connect(this.sfxOut);
      osc.start(startT);
      osc.stop(startT + p.dur + 0.08);
    }
  }

  private playBirdChirp(startT: number, pitchScale = 1.0): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = (1280 + Math.random() * 780) * pitchScale;
    const notes = Math.random() > 0.45 ? 2 : 3;
    let cur = startT;
    osc.frequency.setValueAtTime(base, cur);
    g.gain.setValueAtTime(0.0001, cur);
    for (let i = 0; i < notes; i++) {
      const fStart = base * (i % 2 === 0 ? 1.0 : 1.18);
      const fEnd = fStart * (1.28 + Math.random() * 0.18);
      g.gain.linearRampToValueAtTime(0.018, cur + 0.035);
      osc.frequency.setValueAtTime(fStart, cur);
      osc.frequency.exponentialRampToValueAtTime(fEnd, cur + 0.11);
      g.gain.exponentialRampToValueAtTime(0.0001, cur + 0.15);
      cur += 0.19 + Math.random() * 0.06;
    }
    osc.connect(g);
    g.connect(this.sfxOut);
    osc.start(startT);
    osc.stop(cur + 0.05);
  }

  private playPaddleSplash(startT: number, intensity: number): void {
    if (!this.ctx) return;
    const dur = 0.22;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520 + intensity * 240, startT);
    bp.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.value = 0.032 * (0.45 + intensity * 0.55);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxOut);
    src.start(startT);
  }

  private tickRadio(t: number): void {
    if (!this.ctx || this.radioStation === 'off') return;
    const out = this.radioOut;
    if (this.radioStation === 'folk') {
      if (t - this.lastRadioBeat < 0.42) return;
      this.lastRadioBeat = t;
      const notes = [261.6, 293.7, 329.6, 392.0, 440.0, 392.0, 329.6, 293.7, 329.6, 440.0, 523.3, 440.0];
      const f = notes[this.radioStep % notes.length];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.036, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.4);
      if (this.radioStep % 2 === 0) this.playDholBeat(0.022, true);
      this.radioStep += 1;
      return;
    }
    if (this.radioStation === 'lofi') {
      if (t - this.lastRadioBeat < 1.35) return;
      this.lastRadioBeat = t;
      const chords = [
        [220.0, 261.6, 329.6],
        [174.6, 220.0, 261.6],
        [196.0, 246.9, 293.7],
        [164.8, 196.0, 246.9],
      ];
      const ch = chords[this.radioStep % chords.length];
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 680;
      lp.connect(out);
      ch.forEach((freq) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.022, t + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 1.25);
        osc.connect(g);
        g.connect(lp);
        osc.start(t);
        osc.stop(t + 1.3);
      });
      this.radioStep += 1;
      return;
    }
    if (this.radioStation === 'bihu') {
      if (t - this.lastRadioBeat < 0.28) return;
      this.lastRadioBeat = t;
      const pattern = [1, 0, 1, 1, 0, 1, 0, 1];
      if (pattern[this.radioStep % pattern.length]) {
        this.playDholBeat(this.radioStep % 4 === 0 ? 0.05 : 0.028, true);
      }
      if (this.radioStep % 4 === 2) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 880;
        bp.Q.value = 2.4;
        osc.frequency.value = this.radioStep % 8 === 2 ? 440 : 523.3;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.02, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        osc.connect(bp);
        bp.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.22);
      }
      this.radioStep += 1;
      return;
    }
    if (this.radioStation === 'funk' && t - this.lastRadioBeat > 0.28) {
      this.lastRadioBeat = t;
      const step = this.radioStep % 8;
      // Groovy Guwahati funk bassline (pentatonic syncopation)
      const bassNotes = [98.0, 0, 110.0, 130.8, 0, 146.8, 130.8, 110.0];
      const bf = bassNotes[step];
      if (bf > 0) {
        const osc = this.ctx.createOscillator();
        const lp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = bf;
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(520, t);
        lp.frequency.exponentialRampToValueAtTime(160, t + 0.22);
        g.gain.setValueAtTime(0.06, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.25);
      }
      // Crisp Assamese dhol-inspired off-beat accent
      if (step === 0 || step === 3 || step === 6) {
        const dhol = this.ctx.createOscillator();
        const dg = this.ctx.createGain();
        dhol.type = 'triangle';
        dhol.frequency.setValueAtTime(step === 0 ? 150 : 210, t);
        dhol.frequency.exponentialRampToValueAtTime(62, t + 0.09);
        dg.gain.setValueAtTime(0.055, t);
        dg.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        dhol.connect(dg);
        dg.connect(out);
        dhol.start(t);
        dhol.stop(t + 0.12);
      }
      this.radioStep += 1;
      return;
    }
    if (this.radioStation === 'rain' && t - this.lastRadioBeat > 3.2) {
      this.lastRadioBeat = t + Math.random() * 1.4;
      const notes = [523.3, 659.3, 784.0, 987.8];
      const f = notes[Math.floor(Math.random() * notes.length)];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.015, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 1.8);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 1.85);
    }
  }

  public updateContinuous(
    vehicle: VehicleId,
    speedRatio: number,
    rpmPct: number,
    gear: string,
    slipRatio: number,
    surface: SurfaceKind,
    rainIntensity: number,
    active: boolean,
    opts?: {
      playerX: number;
      playerY: number;
      playerZ: number;
      camYaw: number;
      riverNearX: number;
      riverNearZ: number;
      riverProx: number;
      trafficNear: number;
      underFlyover?: boolean;
      templeProx?: number;
    },
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (this.muted || !active) {
      this.engineGain?.gain.setTargetAtTime(0, t, 0.08);
      this.skidGain?.gain.setTargetAtTime(0, t, 0.08);
      this.tireGain?.gain.setTargetAtTime(0, t, 0.08);
      this.windGain?.gain.setTargetAtTime(0, t, 0.1);
      this.rainGain?.gain.setTargetAtTime(0, t, 0.15);
      this.trafficGain?.gain.setTargetAtTime(0, t, 0.15);
      this.streetNoiseGain?.gain.setTargetAtTime(0, t, 0.15);
      this.riverGain?.gain.setTargetAtTime(0, t, 0.15);
      this.riverBreezeGain?.gain.setTargetAtTime(0, t, 0.15);
      this.parkWaterGain?.gain.setTargetAtTime(0, t, 0.15);
      this.parkBreezeGain?.gain.setTargetAtTime(0, t, 0.15);
      return;
    }

    // Update 3D spatial AudioListener to follow camera orientation
    if (opts && this.ctx.listener && typeof this.ctx.listener.positionX !== 'undefined') {
      const l = this.ctx.listener;
      l.positionX.setTargetAtTime(opts.playerX, t, 0.05);
      l.positionY.setTargetAtTime(opts.playerY + 1.5, t, 0.05);
      l.positionZ.setTargetAtTime(opts.playerZ, t, 0.05);
      l.forwardX.setTargetAtTime(-Math.sin(opts.camYaw), t, 0.05);
      l.forwardY.setTargetAtTime(0, t, 0.05);
      l.forwardZ.setTargetAtTime(-Math.cos(opts.camYaw), t, 0.05);
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    }

    // Gear-shift dip envelope
    if (gear !== this.lastGear && gear !== 'N' && gear !== 'WALK' && this.lastGear !== 'N') {
      this.shiftDipUntil = t + 0.09;
    }
    this.lastGear = gear;

    // Multi-harmonic RPM-driven engine sound
    if (this.engineOscPrimary && this.engineOscSub && this.engineGain && this.engineFilter) {
      const motorized = vehicle !== 'foot' && vehicle !== 'cycle' && vehicle !== 'hand_rickshaw';
      if (!motorized) {
        this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      } else {
        let baseFreq = 46;
        let peakGain = 0.03;
        let wave: OscillatorType = 'sawtooth';
        let filtMax = 680;
        if (vehicle === 'scooty') {
          baseFreq = 92;
          peakGain = 0.022;
          wave = 'triangle';
        } else if (vehicle === 'bike') {
          baseFreq = 68;
          peakGain = 0.034;
        } else if (vehicle === 'bullet_350') {
          baseFreq = 31;
          peakGain = 0.044;
          wave = 'triangle';
          filtMax = 420;
        } else if (vehicle === 'streetfighter') {
          baseFreq = 76;
          peakGain = 0.036;
        } else if (vehicle === 'adv_tourer') {
          baseFreq = 58;
          peakGain = 0.034;
        } else if (vehicle === 'auto') {
          baseFreq = 60;
          peakGain = 0.038;
          wave = 'square';
        } else if (vehicle === 'toto' || vehicle === 'car_ev') {
          baseFreq = vehicle === 'toto' ? 168 : 142;
          peakGain = 0.015;
          wave = 'sine';
          filtMax = 920;
        } else if (vehicle === 'car_coupe') {
          baseFreq = 50;
          peakGain = 0.038;
          filtMax = 840;
        } else if (vehicle === 'car_suv' || vehicle === 'car_pickup' || vehicle === 'car_jeep') {
          baseFreq = 37;
          peakGain = 0.035;
          filtMax = 520;
        } else if (vehicle === 'car_ambassador') {
          baseFreq = 43;
          peakGain = 0.031;
          wave = 'triangle';
        }
        if (this.engineOscPrimary.type !== wave) this.engineOscPrimary.type = wave;
        const shiftMul = t < this.shiftDipUntil ? 0.78 : 1.0;
        const pitch = (baseFreq + rpmPct * baseFreq * 1.95) * shiftMul;
        const underEcho = opts?.underFlyover ? 1 : 0;
        this.engineOscPrimary.frequency.setTargetAtTime(pitch, t, 0.045);
        this.engineOscSub.frequency.setTargetAtTime(pitch * 0.5, t, 0.045);
        this.engineFilter.frequency.setTargetAtTime((220 + rpmPct * filtMax) * (underEcho ? 0.78 : 1.0), t, 0.08);
        this.engineFilter.Q.setTargetAtTime(underEcho ? 3.2 : 1.6, t, 0.12);
        const idleFloor = speedRatio < 0.02 ? (vehicle === 'toto' || vehicle === 'car_ev' ? 0.05 : 0.28) : 0.45 + rpmPct * 0.55;
        this.engineGain.gain.setTargetAtTime(peakGain * idleFloor * (underEcho ? 1.22 : 1.0), t, 0.07);
      }
    }

    // Tire slip screech (only crisp on paved asphalt/bridge, muffled gravel/hiss on grass/sand)
    if (this.skidGain && this.skidFilter) {
      const onPaved = surface === 'tarmac' || surface === 'wet_tarmac' || surface === 'bridge';
      const slipAct = slipRatio > 0.24 ? (slipRatio - 0.24) / 0.76 : 0;
      const skidVol = vehicle === 'foot' ? 0 : slipAct * (surface === 'wet_tarmac' ? 0.045 : onPaved ? 0.075 : 0.028);
      this.skidFilter.frequency.setTargetAtTime(onPaved ? 1420 + slipAct * 520 : 580, t, 0.06);
      this.skidFilter.Q.setTargetAtTime(onPaved ? 5.5 : 1.2, t, 0.06);
      this.skidGain.gain.setTargetAtTime(skidVol, t, 0.05);
    }

    // Multi-surface continuous rolling tire roar / wet hiss / bridge deck resonance
    if (this.tireGain && this.tireFilter) {
      const movingFrac = vehicle === 'foot' ? 0 : Math.min(1, speedRatio * 1.15);
      let tfreq = 260 + movingFrac * 240;
      let tq = 1.0;
      let tvol = movingFrac * 0.024;
      if (surface === 'wet_tarmac') {
        tfreq = 1750 + movingFrac * 950;
        tq = 0.7;
        tvol = movingFrac * 0.036;
      } else if (surface === 'bridge') {
        tfreq = 210 + movingFrac * 180;
        tq = 2.6;
        tvol = movingFrac * 0.034;
      } else if (surface === 'sand' || surface === 'grass') {
        tfreq = 620 + movingFrac * 340;
        tq = 0.8;
        tvol = movingFrac * 0.028;
      }
      this.tireFilter.frequency.setTargetAtTime(tfreq, t, 0.08);
      this.tireFilter.Q.setTargetAtTime(tq, t, 0.08);
      this.tireGain.gain.setTargetAtTime(tvol, t, 0.08);
    }

    // Wind rush above 50 km/h (boosted at bridge altitudes above 12m)
    if (this.windGain && this.windFilter) {
      const windFrac = Math.max(0, (speedRatio - 0.35) / 0.65);
      const altBoost = opts && opts.playerY > 8 ? 1 + Math.min(0.45, (opts.playerY - 8) / 30) : 1;
      this.windFilter.frequency.setTargetAtTime(340 + windFrac * 620, t, 0.15);
      this.windGain.gain.setTargetAtTime(windFrac * 0.042 * altBoost, t, 0.15);
    }

    // Rain ambience
    if (this.rainGain && this.rainFilter) {
      const rainBed = this.radioStation === 'rain' ? Math.max(rainIntensity, 0.58) : rainIntensity;
      this.rainFilter.frequency.setTargetAtTime(surface === 'bridge' ? 1450 : 1200, t, 0.3);
      this.rainGain.gain.setTargetAtTime(rainBed * 0.082, t, 0.25);
    }

    this.tickRadio(t);

    if (this.trafficGain) {
      const traf = Math.max(0.08, opts?.trafficNear ?? 0.35);
      this.trafficGain.gain.setTargetAtTime(traf * 0.028, t, 0.4);
    }

    // Directional stereo-panned street ambience (drifts softly around the listener near busy districts)
    if (this.streetNoiseGain) {
      const traf = opts?.trafficNear ?? 0.35;
      const riverCalm = Math.max(0.25, 1 - (opts?.riverProx ?? 0) * 0.7);
      const streetVol = Math.min(0.018, Math.max(0.004, traf * 0.018)) * riverCalm;
      this.streetNoiseGain.gain.setTargetAtTime(streetVol, t, 0.5);
      if (this.streetNoisePanner) {
        this.streetNoisePanner.pan.setTargetAtTime(Math.sin(t * 0.23) * 0.65, t, 0.4);
      }
    }

    // Surface-reactive procedural footsteps when walking on foot
    if (vehicle === 'foot' && speedRatio > 0.08 && t >= this.nextFootstepAt && this.ctx) {
      const cadence = Math.max(0.28, 0.54 - speedRatio * 0.24);
      this.nextFootstepAt = t + cadence;
      const len = Math.floor(this.ctx.sampleRate * 0.065);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = surface === 'bridge' ? 'bandpass' : surface === 'sand' || surface === 'grass' ? 'highpass' : 'lowpass';
      filt.frequency.value =
        surface === 'wet_tarmac' ? 1650 : surface === 'bridge' ? 280 : surface === 'sand' || surface === 'grass' ? 920 : 520;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(surface === 'wet_tarmac' ? 0.036 : 0.028, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.sfxOut);
      src.start(t);
    }

    // Spatial Brahmaputra River water sound
    if (this.riverGain) {
      const rProx = opts?.riverProx ?? 0;
      if (this.riverPanner && opts) {
        this.riverPanner.positionX.setTargetAtTime(opts.riverNearX, t, 0.08);
        this.riverPanner.positionY.setTargetAtTime(-1.0, t, 0.08);
        this.riverPanner.positionZ.setTargetAtTime(opts.riverNearZ, t, 0.08);
      }
      const wave = 0.72 + Math.sin(t * 0.85) * 0.28;
      this.riverGain.gain.setTargetAtTime(rProx * wave * 0.065, t, 0.3);
    }

    // Soft riverside breeze & atmospheric distant Guwahati temple bells
    if (this.riverBreezeGain) {
      const rProx = opts?.riverProx ?? 0;
      const gust = 0.7 + Math.sin(t * 0.42) * 0.3;
      const breezeTarget = (0.004 + rProx * 0.032) * gust;
      this.riverBreezeGain.gain.setTargetAtTime(breezeTarget, t, 0.45);
    }
    if (t >= this.nextBellAt) {
      const tProx = Math.max(0.22, opts?.templeProx ?? 0.28);
      this.nextBellAt = t + (tProx > 0.6 ? 7.5 : 13.0) + Math.random() * 8.5;
      this.playTempleBell(t, Math.min(1, tProx));
    }
  }

  public playScrape(intensity = 0.5): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.18);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.14, intensity * 0.12), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxOut);
    src.start(t);
  }

  public playHorn(vehicle: VehicleId): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const hornType = VEHICLE_CATALOG[vehicle]?.hornType ?? 'car';

    if (hornType === 'bell') {
      [0, 0.12].forEach((offset) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(vehicle === 'hand_rickshaw' ? 1420 : 1680, t + offset);
        osc.frequency.exponentialRampToValueAtTime(vehicle === 'hand_rickshaw' ? 1280 : 1540, t + offset + 0.18);
        g.gain.setValueAtTime(0.001, t + offset);
        g.gain.linearRampToValueAtTime(0.11, t + offset + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.28);
        osc.connect(g);
        g.connect(this.sfxOut);
        osc.start(t + offset);
        osc.stop(t + offset + 0.3);
      });
      return;
    }

    if (hornType === 'toto_party') {
      // Playful 4-note Indian Toto melody horn ("dhoom" style arpeggio!)
      const notes = [587.3, 659.3, 784.0, 880.0];
      notes.forEach((freq, idx) => {
        const start = t + idx * 0.085;
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(0.09, start + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, start + 0.09);
        osc.connect(g);
        g.connect(this.sfxOut);
        osc.start(start);
        osc.stop(start + 0.1);
      });
      return;
    }

    if (hornType === 'ev') {
      [523.3, 659.3].forEach((freq, idx) => {
        const start = t + idx * 0.09;
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(0.085, start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
        osc.connect(g);
        g.connect(this.sfxOut);
        osc.start(start);
        osc.stop(start + 0.15);
      });
      return;
    }

    if (hornType === 'auto') {
      [0, 0.16].forEach((offset) => {
        const o1 = this.ctx!.createOscillator();
        const o2 = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        o1.type = 'sawtooth';
        o2.type = 'square';
        o1.frequency.value = 392;
        o2.frequency.value = 494;
        const filt = this.ctx!.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 900;
        g.gain.setValueAtTime(0.001, t + offset);
        g.gain.linearRampToValueAtTime(0.09, t + offset + 0.015);
        g.gain.setValueAtTime(0.08, t + offset + 0.1);
        g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.14);
        o1.connect(filt);
        o2.connect(filt);
        filt.connect(g);
        g.connect(this.sfxOut);
        o1.start(t + offset);
        o2.start(t + offset);
        o1.stop(t + offset + 0.15);
        o2.stop(t + offset + 0.15);
      });
      return;
    }

    if (hornType === 'car' || hornType === 'retro' || hornType === 'suv' || hornType === 'thumper') {
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o1.type = 'sawtooth';
      o2.type = hornType === 'retro' ? 'square' : 'triangle';
      o1.frequency.value = hornType === 'suv' ? 255 : hornType === 'retro' ? 292 : hornType === 'thumper' ? 345 : 320;
      o2.frequency.value = hornType === 'suv' ? 320 : hornType === 'retro' ? 368 : hornType === 'thumper' ? 430 : 405;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = hornType === 'suv' ? 880 : 1100;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.02);
      g.gain.setValueAtTime(0.085, t + 0.24);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      o1.connect(filt);
      o2.connect(filt);
      filt.connect(g);
      g.connect(this.sfxOut);
      o1.start(t);
      o2.start(t);
      o1.stop(t + 0.34);
      o2.stop(t + 0.34);
      return;
    }

    if (hornType === 'voice') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(610, t + 0.11);
      g.gain.setValueAtTime(0.07, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.sfxOut);
      osc.start(t);
      osc.stop(t + 0.16);
      return;
    }

    const freq = hornType === 'scooty' ? 540 : 440;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 1350;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  public playBusAirHorn(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.value = 195;
    o2.frequency.value = 248;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 620;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    o1.connect(filt);
    o2.connect(filt);
    filt.connect(g);
    g.connect(this.sfxOut);
    o1.start(t);
    o2.start(t);
    o1.stop(t + 0.45);
    o2.stop(t + 0.45);
  }

  public playBump(intensity = 0.6): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    g.gain.setValueAtTime(Math.min(0.18, intensity * 0.16), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  /** Dual-axle metallic "ba-dum" pulse when tires cross bridge/flyover steel expansion joints */
  public playJointTick(intensity = 0.5): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.085, 0.025 + intensity * 0.055);
    for (const offset of [0, 0.065]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, t + offset);
      osc.frequency.exponentialRampToValueAtTime(68, t + offset + 0.055);
      g.gain.setValueAtTime(vol, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.06);
      osc.connect(g);
      g.connect(this.sfxOut);
      osc.start(t + offset);
      osc.stop(t + offset + 0.07);
    }
  }

  /** Low suspension spring thump when crossing a speed breaker */
  public playBumpClunk(intensity = 0.6): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.11, 0.03 + intensity * 0.08);
    for (const offset of [0, 0.085]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(112, t + offset);
      osc.frequency.exponentialRampToValueAtTime(38, t + offset + 0.11);
      g.gain.setValueAtTime(vol, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.12);
      osc.connect(g);
      g.connect(this.sfxOut);
      osc.start(t + offset);
      osc.stop(t + offset + 0.13);
    }
  }

  public playDholBeat(volume = 0.1, toRadio = false): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    if (!toRadio && this.ctx.currentTime - this.lastDholTime < 0.25) return;
    this.lastDholTime = this.ctx.currentTime;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const high = Math.random() > 0.45;
    osc.frequency.setValueAtTime(high ? 230 : 125, t);
    osc.frequency.exponentialRampToValueAtTime(high ? 140 : 62, t + 0.14);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(toRadio ? this.radioOut : this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  public playThunder(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 1.5;
    const buf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.55));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 180;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxOut);
    src.start(t);
  }

  public playCoinReward(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    [659.25, 880, 1046.5].forEach((freq, idx) => {
      const start = t + idx * 0.065;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.095, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(g);
      g.connect(this.sfxOut);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  public playRefuelChime(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const start = t + idx * 0.09;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.085, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(g);
      g.connect(this.sfxOut);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  public playTrainHorn(volumeScale = 1.0): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const v = Math.max(0.15, Math.min(1.0, volumeScale));
    // Authentic dual-tone Indian Railways WDP-4/WAP-7 chord (F3 + A3 / slightly detuned sawtooth lowpass)
    [174.6, 220.0].forEach((freq) => {
      const osc = this.ctx!.createOscillator();
      const lp = this.ctx!.createBiquadFilter();
      const g = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(620, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.06 * v, t + 0.08);
      g.gain.setValueAtTime(0.055 * v, t + 0.75);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxOut);
      osc.start(t);
      osc.stop(t + 1.2);
    });
  }

  public playCrossingBell(volumeScale = 1.0): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const v = Math.max(0.15, Math.min(1.0, volumeScale));
    [0, 0.24].forEach((offset) => {
      const start = t + offset;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1420, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.045 * v, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.19);
      osc.connect(g);
      g.connect(this.sfxOut);
      osc.start(start);
      osc.stop(start + 0.21);
    });
  }

  public playExhaustPop(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.08);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.018));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 460;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxOut);
    src.start(t);
  }

  public playCowMoo(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.linearRampToValueAtTime(132, t + 0.22);
    osc.frequency.exponentialRampToValueAtTime(92, t + 0.72);
    filt.type = 'lowpass';
    filt.frequency.value = 340;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.075, t + 0.08);
    g.gain.setValueAtTime(0.068, t + 0.48);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.76);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.78);
  }

  public playChallanBeep(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    [880, 622.25].forEach((freq, idx) => {
      const start = t + idx * 0.11;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.055, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.095);
      osc.connect(g);
      g.connect(this.sfxOut);
      osc.start(start);
      osc.stop(start + 0.1);
    });
  }

  public playBlinkerTick(on: boolean): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = on ? 1120 : 880;
    g.gain.setValueAtTime(0.025, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.018);
    osc.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.022);
  }

  public playPassportStamp(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Soft stamp thud
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.085);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playChaiKettleCue(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480, t);
    osc.frequency.linearRampToValueAtTime(1720, t + 0.24);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.035, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    osc.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  public playTempleShankh(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(196, t);
    osc.frequency.linearRampToValueAtTime(204, t + 0.8);
    osc2.frequency.setValueAtTime(392, t);
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 520;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.045, t + 0.28);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.45);
    osc.connect(filt);
    osc2.connect(filt);
    filt.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + 1.5);
    osc2.stop(t + 1.5);
  }

  public playGravelCrunch(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const bufSize = Math.floor(this.ctx.sampleRate * 0.09);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 980;
    const g = this.ctx.createGain();
    g.gain.value = 0.05;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxOut);
    src.start(t);
  }

  public playSpeedBreakerThump(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playTrackClicketyClack(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    [0, 0.14].forEach((delay) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(140, t + delay);
      osc.frequency.exponentialRampToValueAtTime(65, t + delay + 0.045);
      g.gain.setValueAtTime(0.055, t + delay);
      g.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.055);
      osc.connect(g);
      g.connect(this.sfxOut);
      osc.start(t + delay);
      osc.stop(t + delay + 0.06);
    });
  }

  public playSteamerHorn(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.value = 92;
    o2.frequency.value = 138;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 280;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.9);
    o1.connect(filt);
    o2.connect(filt);
    filt.connect(g);
    g.connect(this.sfxOut);
    o1.start(t); o2.start(t);
    o1.stop(t + 2.0); o2.stop(t + 2.0);
  }

  public playFrogChorus(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.linearRampToValueAtTime(340, t + 0.09);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.025, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  public playUiChime(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, t);
    osc.frequency.exponentialRampToValueAtTime(980, t + 0.07);
    g.gain.setValueAtTime(0.035, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public playRadioStaticBlip(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.06), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.25;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = 0.04;
    src.connect(g);
    g.connect(this.sfxOut);
    src.start(t);
  }

  public playGunshot(kind: 'pistol' | 'rifle'): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const dur = kind === 'rifle' ? 0.14 : 0.11;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * (kind === 'rifle' ? 0.24 : 0.18)));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = kind === 'rifle' ? 920 : 1250;
    bp.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(kind === 'rifle' ? 0.22 : 0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxOut);
    src.start(t);

    const punch = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(kind === 'rifle' ? 190 : 220, t);
    punch.frequency.exponentialRampToValueAtTime(48, t + 0.08);
    pg.gain.setValueAtTime(kind === 'rifle' ? 0.16 : 0.12, t);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    punch.connect(pg);
    pg.connect(this.sfxOut);
    punch.start(t);
    punch.stop(t + 0.1);
  }

  public playMeleeHit(comboIdx: number): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 130 + comboIdx * 24;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.1);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playShellClink(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(4200 + Math.random() * 900, t);
    g.gain.setValueAtTime(0.018, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.035);
    osc.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  public playGrenadeBoom(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.72);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(460, t);
    lp.frequency.exponentialRampToValueAtTime(90, t + 0.65);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxOut);
    src.start(t);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(96, t);
    sub.frequency.exponentialRampToValueAtTime(26, t + 0.45);
    sg.gain.setValueAtTime(0.28, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    sub.connect(sg);
    sg.connect(this.sfxOut);
    sub.start(t);
    sub.stop(t + 0.52);
  }

  public playGlassShatter(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const start = t + i * 0.025 + Math.random() * 0.02;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2400 + Math.random() * 2600, start);
      osc.frequency.exponentialRampToValueAtTime(950 + Math.random() * 600, start + 0.07);
      g.gain.setValueAtTime(0.06, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.09);
      osc.connect(g);
      g.connect(this.sfxOut);
      osc.start(start);
      osc.stop(start + 0.095);
    }
  }

  public playMetalCrash(intensity = 0.8): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.28);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 680;
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.24, 0.1 + intensity * 0.14), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxOut);
    src.start(t);
  }

  public playHydrantGush(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.55);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len * 0.35);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxOut);
    src.start(t);
  }

  public playPanicScream(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 520 + Math.random() * 240;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.38, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(base * 0.82, t + 0.24);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g);
    g.connect(this.sfxOut);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // Ignore
    }
    this.ctx = null;
  }
}
