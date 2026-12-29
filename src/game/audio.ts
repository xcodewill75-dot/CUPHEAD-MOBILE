// Authentic Cuphead audio integration + procedural 1930s swing title loop & fallback SFX

import { WeaponType } from './types';

const AUDIO_URLS = {
  musicBattle: '/assets/aistudio/07_-botanic-panic_6e53565f.mp3',
  peashooter: '/assets/aistudio/peashooter-cuphead-made-with-Voicemod_4a335b8b.mp3',
  jump: '/assets/aistudio/cuphead-jump_737ffb7a.mp3',
  parry: '/assets/aistudio/cuphead-parry-sound-effect_54aadd18.mp3',
  knockout: '/assets/aistudio/cuphead-a-knockout-sound_47eb20ae.mp3',
  death: '/assets/aistudio/Voicy_Player_death_SFX_1dc10aee.mp3',
} as const;

type SfxKey = 'peashooter' | 'jump' | 'parry' | 'knockout' | 'death';

class GameAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private shootGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  // Real soundtrack streaming element
  private battleMusicEl: HTMLAudioElement | null = null;
  private battleMusicPausedForMenu = false;

  // Decoded real SFX buffers
  private buffers: Partial<Record<SfxKey, AudioBuffer>> = {};
  private loadingStarted = false;
  private fallbackEls: Partial<Record<SfxKey, HTMLAudioElement>> = {};

  // Title procedural jazz state
  private musicTimer: number | null = null;
  private musicMode: 'none' | 'title' | 'battle' | 'intense' = 'none';
  private stepIndex = 0;

  // Strict sequential non-overlapping shooting audio state
  private shootingActive = false;
  private shootingWeapon: WeaponType = 'peashooter';
  private shootSessionId = 0;
  private isShootClipPlaying = false;
  private activeShootBufferSrc: AudioBufferSourceNode | null = null;
  private activeShootFallbackEl: HTMLAudioElement | null = null;
  private activeSpreadOsc: OscillatorNode | null = null;
  private activeSpreadGain: GainNode | null = null;

  public unlock() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.shootGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.musicGain.gain.value = 0.28;
      this.sfxGain.gain.value = 0.72;
      this.shootGain.gain.value = 0.56;
      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.shootGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.ensureAssetsLoading();

    // If battle music should be playing and was blocked before user gesture, start it now
    if (
      (this.musicMode === 'battle' || this.musicMode === 'intense') &&
      !this.battleMusicPausedForMenu &&
      !this.muted &&
      this.battleMusicEl &&
      this.battleMusicEl.paused
    ) {
      this.battleMusicEl.play().catch(() => {});
    }
  }

  private ensureAssetsLoading() {
    if (this.loadingStarted) return;
    this.loadingStarted = true;

    // Stream full Botanic Panic soundtrack via HTMLAudioElement for instant playback & low memory
    const music = new Audio(AUDIO_URLS.musicBattle);
    music.loop = true;
    music.preload = 'auto';
    music.volume = this.muted ? 0 : 0.42;
    this.battleMusicEl = music;

    // Preload HTMLAudio fallback elements + decode into Web Audio buffers
    const keys: SfxKey[] = ['peashooter', 'jump', 'parry', 'knockout', 'death'];
    for (const key of keys) {
      const url = AUDIO_URLS[key];
      const el = new Audio(url);
      el.preload = 'auto';
      el.volume = key === 'peashooter' ? 0.55 : 0.8;
      this.fallbackEls[key] = el;

      if (this.ctx) {
        fetch(url)
          .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.arrayBuffer();
          })
          .then((arr) => {
            if (!this.ctx) return null;
            return this.ctx.decodeAudioData(arr);
          })
          .then((decoded) => {
            if (decoded) {
              this.buffers[key] = decoded;
            }
          })
          .catch(() => {
            // HTMLAudio fallback element remains ready
          });
      }
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.02);
    }
    if (this.battleMusicEl) {
      this.battleMusicEl.volume = muted ? 0 : 0.42;
    }
    if (muted) {
      this.stopShootImmediate();
    }
  }

  public isMuted() {
    return this.muted;
  }

  public setBattlePaused(paused: boolean) {
    this.battleMusicPausedForMenu = paused;
    if (paused) {
      this.stopShootImmediate();
      if (this.battleMusicEl && !this.battleMusicEl.paused) {
        this.battleMusicEl.pause();
      }
    } else if (this.musicMode === 'battle' || this.musicMode === 'intense') {
      if (this.battleMusicEl && !this.muted) {
        this.battleMusicEl.play().catch(() => {});
      }
    }
  }

  public stopAllTransientAudio() {
    this.stopShootImmediate();
  }

  private createNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public setMusicMode(mode: 'none' | 'title' | 'battle' | 'intense') {
    const prev = this.musicMode;
    this.musicMode = mode;

    // Stop procedural title music loop if leaving title
    if (mode !== 'title' && this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }

    if (mode === 'battle' || mode === 'intense') {
      this.ensureAssetsLoading();
      this.battleMusicPausedForMenu = false;
      if (this.battleMusicEl) {
        if (prev !== 'battle' && prev !== 'intense') {
          this.battleMusicEl.currentTime = 0;
        }
        this.battleMusicEl.volume = this.muted ? 0 : mode === 'intense' ? 0.46 : 0.42;
        if (this.battleMusicEl.paused) {
          this.battleMusicEl.play().catch(() => {});
        }
      }
      return;
    }

    // Leaving battle -> stop real Botanic Panic soundtrack cleanly
    if (this.battleMusicEl) {
      this.battleMusicEl.pause();
      this.battleMusicEl.currentTime = 0;
    }
    this.stopShootImmediate();

    if (mode === 'none') return;

    // Title screen procedural ragtime swing
    if (this.musicTimer === null) {
      this.stepIndex = 0;
      const bpm = 118;
      const eighthMs = (60 / bpm / 2) * 1000;
      this.tickTitleMusic();
      this.musicTimer = window.setInterval(() => this.tickTitleMusic(), eighthMs);
    }
  }

  // ==================== STRICT SEQUENTIAL SHOOTING AUDIO ====================
  // Plays sound 1 -> waits for it to END -> plays sound 2 -> repeats forever while held.
  // ZERO overlap. Stops the exact instant shootingActive becomes false.
  public setShooting(active: boolean, weapon: WeaponType) {
    if (!active || this.muted) {
      if (this.shootingActive || this.isShootClipPlaying) {
        this.stopShootImmediate();
      }
      this.shootingActive = false;
      return;
    }

    // Weapon changed while holding fire -> stop current sound immediately and switch chain
    if (this.shootingActive && this.shootingWeapon !== weapon) {
      this.stopShootImmediate();
    }

    this.shootingActive = true;
    this.shootingWeapon = weapon;

    // Only start a new sound if NOTHING is currently playing!
    if (!this.isShootClipPlaying) {
      this.startNextShootClip(this.shootSessionId);
    }
  }

  private stopShootImmediate() {
    this.shootSessionId++;
    this.shootingActive = false;
    this.isShootClipPlaying = false;

    if (this.activeShootBufferSrc) {
      const src = this.activeShootBufferSrc;
      this.activeShootBufferSrc = null;
      src.onended = null;
      try {
        src.stop();
      } catch {
        // already stopped
      }
      try {
        src.disconnect();
      } catch {
        // already disconnected
      }
    }

    if (this.activeShootFallbackEl) {
      const el = this.activeShootFallbackEl;
      this.activeShootFallbackEl = null;
      el.onended = null;
      try {
        el.pause();
        el.currentTime = 0;
      } catch {
        // ignore
      }
    }

    if (this.activeSpreadOsc) {
      const osc = this.activeSpreadOsc;
      this.activeSpreadOsc = null;
      osc.onended = null;
      try {
        osc.stop();
      } catch {
        // already stopped
      }
      try {
        osc.disconnect();
      } catch {
        // ignore
      }
    }

    if (this.activeSpreadGain) {
      const g = this.activeSpreadGain;
      this.activeSpreadGain = null;
      try {
        g.disconnect();
      } catch {
        // ignore
      }
    }
  }

  private startNextShootClip(sessionId: number) {
    if (
      sessionId !== this.shootSessionId ||
      !this.shootingActive ||
      this.muted ||
      this.isShootClipPlaying
    ) {
      return;
    }

    this.ensureAssetsLoading();

    // If Spread weapon is equipped, play a crisp single-instance sequential spread snap-pop
    if (this.shootingWeapon === 'spread') {
      if (!this.ctx || !this.shootGain || this.ctx.state !== 'running') {
        return;
      }
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const base = 360 + Math.random() * 55;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(115, now + 0.085);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g);
      g.connect(this.shootGain);

      this.isShootClipPlaying = true;
      this.activeSpreadOsc = osc;
      this.activeSpreadGain = g;

      osc.onended = () => {
        if (this.activeSpreadOsc === osc) {
          this.activeSpreadOsc = null;
        }
        if (this.activeSpreadGain === g) {
          this.activeSpreadGain = null;
        }
        try {
          osc.disconnect();
          g.disconnect();
        } catch {
          // ignore
        }
        this.isShootClipPlaying = false;
        if (sessionId === this.shootSessionId && this.shootingActive && !this.muted) {
          this.startNextShootClip(sessionId);
        }
      };

      osc.start(now);
      osc.stop(now + 0.14);
      return;
    }

    // Peashooter: play the REAL uploaded Cuphead peashooter MP3 strictly one after another!
    const buffer = this.buffers.peashooter;
    if (buffer && this.ctx && this.shootGain && this.ctx.state === 'running') {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = false;
      src.connect(this.shootGain);

      this.isShootClipPlaying = true;
      this.activeShootBufferSrc = src;

      src.onended = () => {
        if (this.activeShootBufferSrc === src) {
          this.activeShootBufferSrc = null;
        }
        try {
          src.disconnect();
        } catch {
          // ignore
        }
        this.isShootClipPlaying = false;
        if (sessionId === this.shootSessionId && this.shootingActive && !this.muted) {
          this.startNextShootClip(sessionId);
        }
      };

      src.start(0);
      return;
    }

    // HTMLAudio fallback while buffer is decoding
    const el = this.fallbackEls.peashooter;
    if (el) {
      el.loop = false;
      el.volume = this.muted ? 0 : 0.52;
      try {
        el.currentTime = 0;
      } catch {
        // ignore
      }
      this.isShootClipPlaying = true;
      this.activeShootFallbackEl = el;
      el.onended = () => {
        if (this.activeShootFallbackEl === el) {
          this.activeShootFallbackEl = null;
        }
        this.isShootClipPlaying = false;
        if (sessionId === this.shootSessionId && this.shootingActive && !this.muted) {
          this.startNextShootClip(sessionId);
        }
      };
      el.play().catch(() => {
        if (sessionId === this.shootSessionId) {
          this.activeShootFallbackEl = null;
          this.isShootClipPlaying = false;
        }
      });
    }
  }

  // ==================== REAL ONE-SHOT SFX HELPERS ====================
  private playBufferSfx(key: SfxKey, volume = 1, onFallback?: () => void) {
    if (this.muted) return;
    this.ensureAssetsLoading();

    const buffer = this.buffers[key];
    if (buffer && this.ctx && this.sfxGain && this.ctx.state === 'running') {
      const src = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      src.buffer = buffer;
      g.gain.value = volume;
      src.connect(g);
      g.connect(this.sfxGain);
      src.start(0);
      return;
    }

    const el = this.fallbackEls[key];
    if (el) {
      try {
        const clone = el.cloneNode(true) as HTMLAudioElement;
        clone.volume = Math.min(1, 0.78 * volume);
        clone.play().catch(() => {
          onFallback?.();
        });
        return;
      } catch {
        // fall through
      }
    }

    onFallback?.();
  }

  public playJump() {
    this.playBufferSfx('jump', 0.9, () => {
      if (!this.ctx || !this.sfxGain || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(510, now + 0.11);
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.14);
    });
  }

  public playParry() {
    this.playBufferSfx('parry', 1.0, () => {
      if (!this.ctx || !this.sfxGain || this.muted) return;
      const now = this.ctx.currentTime;
      [880, 1320, 1760].forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.015);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.24);
        g.gain.setValueAtTime(0.28 - i * 0.06, now + i * 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + i * 0.015);
        osc.stop(now + 0.36);
      });
    });
  }

  public playKnockout() {
    this.stopShootImmediate();
    this.playBufferSfx('knockout', 1.1, () => {
      this.playBell(true);
      this.playExplosion(0.95);
    });
  }

  public playPlayerDeath() {
    this.stopShootImmediate();
    this.playBufferSfx('death', 1.05, () => {
      this.playPlayerHit();
    });
  }

  // ==================== TITLE RAGTIME LOOP ====================
  private midiToFreq(m: number) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  private tickTitleMusic() {
    if (!this.ctx || !this.musicGain || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const step = this.stepIndex % 32;
    const swingOffset = step % 2 === 1 ? 0.028 : 0;
    const t = now + swingOffset;

    const bass = [41, 45, 48, 46, 45, 43, 48, 43, 41, 45, 48, 50, 46, 48, 41, 48];
    if (step % 2 === 0) {
      const note = bass[(step / 2) % bass.length];
      this.playBass(this.midiToFreq(note), t, 0.21, 0.45);
    }
    if (step % 4 === 2) {
      this.playChord([53, 57, 60], t, 0.09, 0.14);
    }
    if (step % 2 === 0 || step % 4 === 3) {
      this.playRide(t, step % 4 === 0 ? 0.09 : 0.055);
    }
    const melody: Record<number, number> = {
      0: 77, 2: 74, 3: 72, 4: 69, 6: 72,
      8: 70, 10: 69, 12: 67, 14: 72,
      16: 77, 18: 81, 20: 79, 22: 77,
      24: 74, 26: 72, 28: 69, 30: 65,
    };
    if (melody[step] !== undefined) {
      this.playHorn(this.midiToFreq(melody[step]), t, 0.18, 0.12, 'triangle');
    }

    this.stepIndex++;
  }

  private playBass(freq: number, time: number, dur: number, vol: number) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.985, time + dur);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playHorn(freq: number, time: number, dur: number, vol: number, type: OscillatorType) {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq * 2.1, time);
    filter.Q.value = 1.6;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.014);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playChord(notes: number[], time: number, dur: number, vol: number) {
    for (const n of notes) {
      this.playHorn(this.midiToFreq(n), time, dur, vol * 0.45, 'square');
    }
  }

  private playRide(time: number, vol: number) {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.065);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.075);
  }

  // ==================== SUPPORTING CARTOON SFX ====================
  public playDash() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(360, now + 0.16);
    filter.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.18);
  }

  public playPlayerHit() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.28);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.32);
    this.playExplosion(0.55);
  }

  public playExBlast(superArt = false) {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = superArt ? 0.85 : 0.34;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(superArt ? 140 : 480, now);
    osc.frequency.exponentialRampToValueAtTime(superArt ? 620 : 110, now + dur);
    g.gain.setValueAtTime(superArt ? 0.36 : 0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
    this.playExplosion(superArt ? 0.8 : 0.45);
  }

  public playSalSpit() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.05);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.14);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playOllieCry() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.45);
    lfo.frequency.value = 12;
    lfoGain.gain.value = 28;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.5);
    lfo.stop(now + 0.5);
  }

  public playBeamCharge() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.5);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.54);
  }

  public playBeamFire() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.2);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playBossRumble() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.38, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.5);
  }

  public playExplosion(volume = 0.6) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume * 0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(timeEnd(now, 0.32));
  }

  public playBell(high = false) {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const base = high ? 784 : 523.25;
    [base, base * 2, base * 2.756].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.24 / (i + 1), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (high ? 0.6 : 0.9));
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.95);
    });
  }

  public playStamp() {
    this.playExplosion(0.75);
    this.playBell(true);
  }

  public playWeaponSwitch() {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.06);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }
}

function timeEnd(now: number, dur: number): number {
  return now + dur;
}

export const gameAudio = new GameAudio();
