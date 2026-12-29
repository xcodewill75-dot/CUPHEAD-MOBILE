import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Film, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { gameAudio } from './game/audio';
import { BotanicPanicEngine } from './game/engine';
import { BotanicPanicRenderer } from './game/renderer';
import {
  AppScreen,
  BG_TITLE_URL,
  BestRecord,
  DIFFICULTY_CONFIGS,
  Difficulty,
  FightResult,
  GameSettings,
  GradeLetter,
  HudSnapshot,
  InputState,
  RecordsMap,
  VIRTUAL_H,
  VIRTUAL_W,
  WeaponType,
} from './game/types';

const RECORDS_KEY = 'botanic_panic_records_v1';
const GRADE_ORDER: GradeLetter[] = ['D', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+', 'S'];

function loadRecords(): RecordsMap {
  try {
    const raw = window.localStorage.getItem(RECORDS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as RecordsMap;
  } catch {
    return {};
  }
}

function saveRecord(res: FightResult): { records: RecordsMap; isNewBest: boolean } {
  const records = loadRecords();
  const prev = records[res.difficulty];
  const gradeBetter = !prev || GRADE_ORDER.indexOf(res.grade) > GRADE_ORDER.indexOf(prev.grade);
  const sameGradeFaster =
    prev && res.grade === prev.grade && res.elapsed < prev.time;

  if (gradeBetter || sameGradeFaster) {
    const next: BestRecord = { grade: res.grade, time: res.elapsed, score: res.score };
    records[res.difficulty] = next;
    try {
      window.localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
    } catch {
      // ignore storage quota errors
    }
    return { records, isNewBest: true };
  }
  return { records, isNewBest: false };
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BotanicPanicEngine | null>(null);
  const rendererRef = useRef<BotanicPanicRenderer | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const keysRef = useRef<Set<string>>(new Set());
  const mouseShootRef = useRef<boolean>(false);
  const touchRef = useRef<{
    left: boolean;
    right: boolean;
    up: boolean;
    down: boolean;
    shoot: boolean;
    jump: boolean;
    jumpEdge: boolean;
    dashEdge: boolean;
    exEdge: boolean;
  }>({
    left: false, right: false, up: false, down: false,
    shoot: false, jump: false, jumpEdge: false, dashEdge: false, exEdge: false,
  });
  const edgesRef = useRef<{
    jump: boolean;
    dash: boolean;
    ex: boolean;
    weaponSwitch: boolean;
  }>({ jump: false, dash: false, ex: false, weaponSwitch: false });

  const [screen, setScreen] = useState<AppScreen>('TITLE');
  const [difficulty, setDifficulty] = useState<Difficulty>('regular');
  const [weapon, setWeapon] = useState<WeaponType>('peashooter');
  const [records, setRecords] = useState<RecordsMap>(() => loadRecords());
  const [settings, setSettings] = useState<GameSettings>({
    muted: false,
    showBossHp: false,
    filmGrain: true,
  });
  const [result, setResult] = useState<FightResult | null>(null);
  const [gradeRevealed, setGradeRevealed] = useState<boolean>(false);
  const [titleBgFailed, setTitleBgFailed] = useState<boolean>(false);
  const [hud, setHud] = useState<HudSnapshot>({
    hp: 3,
    maxHp: 3,
    superMeter: 0,
    weapon: 'peashooter',
    phase: 'INTRO',
    phaseLabel: 'Фаза 1 из 3',
    elapsed: 0,
    parries: 0,
    exUsed: 0,
    bossHpRatio: 1,
    bossName: 'Картофель Сэл',
    showBossHp: false,
    radishActive: false,
    secretHint: false,
    bannerText: null,
    bannerSub: null,
  });

  // Sync settings to engine
  useEffect(() => {
    gameAudio.setMuted(settings.muted);
    if (engineRef.current) {
      engineRef.current.updateSettings(settings);
    }
  }, [settings]);

  // Title music
  useEffect(() => {
    if (screen === 'TITLE') {
      gameAudio.setMusicMode('title');
    }
  }, [screen]);

  // Initialize engine, renderer & animation loop
  useEffect(() => {
    const renderer = new BotanicPanicRenderer();
    rendererRef.current = renderer;

    const engine = new BotanicPanicEngine({
      onHudUpdate: (snapshot) => setHud(snapshot),
      onGameOver: (res) => {
        setResult(res);
        setScreen('GAME_OVER');
      },
      onVictory: (res) => {
        const saved = saveRecord(res);
        setRecords(saved.records);
        setResult({ ...res, isNewBest: saved.isNewBest });
        setGradeRevealed(false);
        setScreen('VICTORY');
        window.setTimeout(() => {
          setGradeRevealed(true);
          gameAudio.playStamp();
        }, 700);
      },
    });
    engine.updateSettings(settings);
    engineRef.current = engine;

    const tick = (now: number) => {
      if (lastTimeRef.current === 0) lastTimeRef.current = now;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;

      const keys = keysRef.current;
      const t = touchRef.current;
      const edges = edgesRef.current;

      const input: InputState = {
        left: keys.has('ArrowLeft') || keys.has('KeyA') || t.left,
        right: keys.has('ArrowRight') || keys.has('KeyD') || t.right,
        up: keys.has('ArrowUp') || keys.has('KeyW') || t.up,
        down: keys.has('ArrowDown') || keys.has('KeyS') || t.down,
        jump: keys.has('Space') || keys.has('KeyZ') || t.jump,
        jumpJustPressed: edges.jump || t.jumpEdge,
        shoot: keys.has('KeyX') || keys.has('KeyJ') || keys.has('Enter') || mouseShootRef.current || t.shoot,
        dashJustPressed: edges.dash || t.dashEdge,
        lock: keys.has('KeyC'),
        exJustPressed: edges.ex || t.exEdge,
        weaponSwitchJustPressed: edges.weaponSwitch,
      };
      edges.jump = false;
      edges.dash = false;
      edges.ex = false;
      edges.weaponSwitch = false;
      t.jumpEdge = false;
      t.dashEdge = false;
      t.exEdge = false;

      if (engineRef.current && !engineRef.current.paused) {
        engineRef.current.update(dt, input);
      }

      const canvas = canvasRef.current;
      if (canvas && rendererRef.current && engineRef.current) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          rendererRef.current.render(ctx, engineRef.current);
        }
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      gameAudio.stopAllTransientAudio();
      gameAudio.setMusicMode('none');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePause = useCallback(() => {
    setScreen((prev) => {
      if (prev === 'PLAYING') {
        if (engineRef.current) engineRef.current.setPaused(true);
        return 'PAUSED';
      }
      if (prev === 'PAUSED') {
        if (engineRef.current) engineRef.current.setPaused(false);
        return 'PLAYING';
      }
      return prev;
    });
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space' ||
        code === 'Tab'
      ) {
        e.preventDefault();
      }
      gameAudio.unlock();

      if (code === 'Escape' || code === 'KeyP') {
        togglePause();
        return;
      }

      if (!e.repeat) {
        if (code === 'Space' || code === 'KeyZ') edgesRef.current.jump = true;
        if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK' || code === 'KeyL') {
          edgesRef.current.dash = true;
        }
        if (code === 'KeyV' || code === 'KeyE' || code === 'KeyF') {
          edgesRef.current.ex = true;
        }
        if (code === 'Tab' || code === 'KeyQ') {
          edgesRef.current.weaponSwitch = true;
        }
      }
      keysRef.current.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      if (e.code === 'KeyX' || e.code === 'KeyJ' || e.code === 'Enter') {
        const stillShooting =
          keysRef.current.has('KeyX') ||
          keysRef.current.has('KeyJ') ||
          keysRef.current.has('Enter') ||
          mouseShootRef.current ||
          touchRef.current.shoot;
        if (!stillShooting) {
          gameAudio.stopAllTransientAudio();
        }
      }
    };

    const onBlur = () => {
      keysRef.current.clear();
      mouseShootRef.current = false;
      touchRef.current.shoot = false;
      gameAudio.stopAllTransientAudio();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [togglePause]);

  const startFight = useCallback(
    (diff: Difficulty = difficulty, wep: WeaponType = weapon) => {
      gameAudio.unlock();
      setResult(null);
      setGradeRevealed(false);
      setDifficulty(diff);
      setWeapon(wep);
      keysRef.current.clear();
      mouseShootRef.current = false;
      if (engineRef.current) {
        engineRef.current.startFight(diff, wep);
      }
      setScreen('PLAYING');
    },
    [difficulty, weapon]
  );

  const goToMenu = useCallback(() => {
    gameAudio.unlock();
    gameAudio.stopAllTransientAudio();
    if (engineRef.current) engineRef.current.setPaused(true);
    setScreen('TITLE');
    gameAudio.setMusicMode('title');
  }, []);

  const switchWeaponClick = useCallback(() => {
    gameAudio.unlock();
    edgesRef.current.weaponSwitch = true;
  }, []);

  const fullCards = Math.floor(hud.superMeter / 100);
  const partialFill = (hud.superMeter % 100) / 100;
  const activeRecord = records[difficulty];

  return (
    <div
      className="relative w-full h-full flex items-center justify-center bg-[#18120e] overflow-hidden"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 16:9 Crisp Game Stage */}
      <div className="relative w-full h-full max-w-[177.78vh] max-h-[56.25vw] aspect-video overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.9)] bg-[#231912]">
        <canvas
          ref={canvasRef}
          width={VIRTUAL_W}
          height={VIRTUAL_H}
          className={`w-full h-full block ${screen === 'PLAYING' ? 'cursor-crosshair' : 'cursor-default'}`}
          onMouseDown={(e) => {
            if (screen !== 'PLAYING') return;
            gameAudio.unlock();
            if (e.button === 0) mouseShootRef.current = true;
            if (e.button === 2) edgesRef.current.dash = true;
          }}
          onMouseUp={(e) => {
            if (e.button === 0) {
              mouseShootRef.current = false;
              const stillShooting =
                keysRef.current.has('KeyX') ||
                keysRef.current.has('KeyJ') ||
                keysRef.current.has('Enter') ||
                touchRef.current.shoot;
              if (!stillShooting) gameAudio.stopAllTransientAudio();
            }
          }}
          onMouseLeave={() => {
            mouseShootRef.current = false;
            const stillShooting =
              keysRef.current.has('KeyX') ||
              keysRef.current.has('KeyJ') ||
              keysRef.current.has('Enter') ||
              touchRef.current.shoot;
            if (!stillShooting) gameAudio.stopAllTransientAudio();
          }}
        />

        {/* ==================== TITLE SCREEN ==================== */}
        {screen === 'TITLE' && (
          <div className="absolute inset-0 flex flex-col items-center justify-between p-5 sm:p-8 z-20">
            {/* Hand-painted title card backdrop */}
            {!titleBgFailed ? (
              <img
                src={BG_TITLE_URL}
                alt="Фон фермерского сада в стиле 1930-х"
                referrerPolicy="no-referrer"
                onError={() => setTitleBgFailed(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-b from-[#96ced4] via-[#f6e3b4] to-[#6a4424]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#18100a]/82 via-[#18100a]/28 to-[#18100a]/35 pointer-events-none" />

            {/* Top utility bar */}
            <div className="relative z-10 w-full flex items-center justify-between">
              <div className="text-xs sm:text-sm font-medium text-[#fff4d6] ink-stroke-sm whitespace-nowrap">
                {activeRecord
                  ? `Рекорд (${DIFFICULTY_CONFIGS[difficulty].label}): ${activeRecord.grade} · ${formatTime(activeRecord.time)}`
                  : 'Рекорд пока не установлен'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSettings((s) => ({ ...s, showBossHp: !s.showBossHp }))}
                  title="Полоса здоровья босса"
                  className="vintage-btn h-10 px-3 rounded-lg bg-[#faf0d7] text-[#1b1410] flex items-center gap-1.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  {settings.showBossHp ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  <span className="hidden sm:inline">{settings.showBossHp ? 'HP босса: вкл' : 'HP босса: выкл'}</span>
                </button>
                <button
                  onClick={() => {
                    gameAudio.unlock();
                    setSettings((s) => ({ ...s, muted: !s.muted }));
                  }}
                  title={settings.muted ? 'Включить звук' : 'Выключить звук'}
                  className="vintage-btn w-10 h-10 rounded-lg bg-[#faf0d7] text-[#1b1410] flex items-center justify-center cursor-pointer"
                >
                  {settings.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {/* Centerpiece Title + Controls Card */}
            <div className="relative z-10 flex flex-col items-center text-center max-w-2xl w-full my-auto">
              <p className="font-serif-vintage italic text-sm sm:text-lg text-[#ffe8a3] ink-stroke-sm tracking-wide mb-1">
                Корнеплодная банда
              </p>
              <h1 className="font-display font-bold text-[#fff4d4] ink-stroke-title text-[clamp(2.4rem,5.4vw,4.7rem)] leading-[0.95] tracking-tight uppercase">
                Ботаническая паника
              </h1>

              {/* Difficulty Segmented Selector */}
              <div className="mt-5 flex flex-col items-center gap-2">
                <div className="flex items-center gap-1.5 p-1 bg-[#1b1410]/85 border-2 border-[#1b1410] rounded-xl">
                  {(['simple', 'regular', 'expert'] as Difficulty[]).map((d) => {
                    const cfg = DIFFICULTY_CONFIGS[d];
                    const active = difficulty === d;
                    return (
                      <button
                        key={d}
                        onClick={() => {
                          gameAudio.unlock();
                          setDifficulty(d);
                          gameAudio.playWeaponSwitch();
                        }}
                        className={`px-4 py-1.5 rounded-lg text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#f4c95d] text-[#1b1410]'
                            : 'text-[#f3e5c2] hover:bg-[#ffffff]/12'
                        }`}
                      >
                        {cfg.label}
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs sm:text-sm text-[#fff1cc] ink-stroke-sm">
                  {DIFFICULTY_CONFIGS[difficulty].shortDesc}
                  {difficulty === 'regular' ? ' · секретная редиска активна' : ''}
                </span>
              </div>

              {/* Weapon Selector */}
              <div className="mt-3 flex items-center gap-2">
                <button
                  onClick={() => {
                    gameAudio.unlock();
                    setWeapon('peashooter');
                    gameAudio.playWeaponSwitch();
                  }}
                  className={`vintage-btn px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer ${
                    weapon === 'peashooter'
                      ? 'bg-[#4cc9f0] text-[#1b1410]'
                      : 'bg-[#f2e4c2]/90 text-[#1b1410]'
                  }`}
                >
                  Горохострел
                </button>
                <button
                  onClick={() => {
                    gameAudio.unlock();
                    setWeapon('spread');
                    gameAudio.playWeaponSwitch();
                  }}
                  className={`vintage-btn px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer ${
                    weapon === 'spread'
                      ? 'bg-[#f25c54] text-[#fff8e8]'
                      : 'bg-[#f2e4c2]/90 text-[#1b1410]'
                  }`}
                >
                  Веер
                </button>
              </div>

              {/* Primary CTA */}
              <button
                onClick={() => startFight(difficulty, weapon)}
                className="vintage-btn mt-5 px-10 py-3.5 rounded-xl bg-[#d93025] hover:bg-[#e83c30] text-[#fff8e6] font-display text-2xl sm:text-3xl font-bold tracking-wide uppercase flex items-center gap-3 cursor-pointer"
              >
                <Play className="w-7 h-7 fill-current" />
                <span>Начать бой</span>
              </button>
            </div>

            {/* Clean unboxed control hints */}
            <div className="relative z-10 w-full flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] sm:text-xs text-[#f9edd0] ink-stroke-sm">
              <span><strong>A/D или ←→</strong> движение</span>
              <span aria-hidden="true">·</span>
              <span><strong>Пробел / Z</strong> прыжок и парирование</span>
              <span aria-hidden="true">·</span>
              <span><strong>X / J / ЛКМ</strong> огонь</span>
              <span aria-hidden="true">·</span>
              <span><strong>Shift / K / ПКМ</strong> рывок</span>
              <span aria-hidden="true">·</span>
              <span><strong>C</strong> стоп-прицел</span>
              <span aria-hidden="true">·</span>
              <span><strong>V / E</strong> супервыстрел</span>
              <span aria-hidden="true">·</span>
              <span><strong>Q / Tab</strong> смена оружия</span>
            </div>
          </div>
        )}

        {/* ==================== ACTIVE PLAY HUD ==================== */}
        {(screen === 'PLAYING' || screen === 'PAUSED') && (
          <div className="absolute inset-0 pointer-events-none z-10">
            {/* Top Bar */}
            <div className="flex items-start justify-between p-3 sm:p-4">
              {/* Top-left: weapon & phase */}
              <div className="flex flex-col gap-1 pointer-events-auto">
                <button
                  onClick={switchWeaponClick}
                  className="vintage-btn px-3 py-1.5 rounded-lg bg-[#faf0d7]/95 text-[#1b1410] text-xs font-bold flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  title="Сменить оружие (Q / Tab)"
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full border border-[#1b1410] ${
                      hud.weapon === 'peashooter' ? 'bg-[#38bdf8]' : 'bg-[#ef4444]'
                    }`}
                  />
                  <span>{hud.weapon === 'peashooter' ? 'Горохострел' : 'Веер'}</span>
                </button>
                <div className="text-xs font-semibold text-[#fff3d1] ink-stroke-sm pl-0.5 tabular-nums">
                  {hud.phaseLabel} · {formatTime(hud.elapsed)}
                </div>
              </div>

              {/* Optional Toggleable Boss HP Bar (Authentic Cuphead hides it by default!) */}
              {hud.showBossHp && hud.phase !== 'INTRO' && hud.phase !== 'KNOCKOUT' && (
                <div className="flex flex-col items-center w-56 sm:w-80">
                  <div className="text-xs sm:text-sm font-display uppercase tracking-wide text-[#fff4d6] ink-stroke-sm mb-1">
                    {hud.bossName}
                    {hud.radishActive ? ' + Хорас' : ''}
                  </div>
                  <div className="w-full h-3.5 bg-[#231912] border-[3px] border-[#1b1410] rounded-full overflow-hidden shadow">
                    <div
                      className="h-full bg-gradient-to-r from-[#d93025] via-[#f28f3b] to-[#f4c95d] transition-[width] duration-75"
                      style={{ width: `${Math.max(0, Math.min(100, hud.bossHpRatio * 100))}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Top-right: audio & pause */}
              <div className="flex items-center gap-2 pointer-events-auto">
                <button
                  onClick={() => {
                    gameAudio.unlock();
                    setSettings((s) => ({ ...s, muted: !s.muted }));
                  }}
                  className="vintage-btn w-9 h-9 rounded-lg bg-[#faf0d7]/95 text-[#1b1410] flex items-center justify-center cursor-pointer"
                  aria-label={settings.muted ? 'Включить звук' : 'Выключить звук'}
                >
                  {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  onClick={togglePause}
                  className="vintage-btn w-9 h-9 rounded-lg bg-[#faf0d7]/95 text-[#1b1410] flex items-center justify-center cursor-pointer"
                  aria-label="Пауза"
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Dramatic Announcer Banner (ГОТОВЫ? / ПОЕХАЛИ! / НОКАУТ!) */}
            {hud.bannerText && (
              <div className="absolute inset-x-0 top-[20%] flex flex-col items-center justify-center px-4">
                <div
                  key={hud.bannerText}
                  className="animate-banner-pop font-display font-bold uppercase text-center text-[#ffe680] ink-stroke-title text-[clamp(2.8rem,7vw,5.8rem)] leading-none tracking-wide"
                >
                  {hud.bannerText}
                </div>
                {hud.bannerSub && (
                  <div className="mt-2 font-serif-vintage italic text-lg sm:text-2xl text-[#fff8e6] ink-stroke-sm">
                    {hud.bannerSub}
                  </div>
                )}
              </div>
            )}

            {/* Quiet visual cue during Ollie's pacifist window */}
            {hud.secretHint && (
              <div className="absolute inset-x-0 top-[14%] flex justify-center">
                <span className="text-xs sm:text-sm font-medium text-[#fff4d6] ink-stroke-sm">
                  Не стреляй в Олли, чтобы открыть секрет...
                </span>
              </div>
            )}

            {/* Bottom-left: Authentic Cuphead HP Badge + 5 EX Playing Cards */}
            <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 flex items-end gap-2.5">
              {/* HP Card */}
              <div
                className={`px-3 py-1 rounded-lg border-[3px] border-[#1b1410] shadow-[0_4px_0_#1b1410] flex items-baseline gap-1 transition-colors ${
                  hud.hp <= 1 ? 'bg-[#d93025] text-[#fff8e6]' : 'bg-[#faf0d7] text-[#1b1410]'
                }`}
              >
                <span className="font-display font-bold text-xs tracking-wider">HP.</span>
                <span className="font-display font-bold text-2xl sm:text-3xl leading-none tabular-nums">
                  {hud.hp}
                </span>
              </div>

              {/* 5 Flipping Playing Cards EX Meter */}
              <div className="flex items-end gap-1">
                {[0, 1, 2, 3, 4].map((idx) => {
                  const isFull = idx < fullCards;
                  const fill = isFull ? 1 : idx === fullCards ? partialFill : 0;
                  const isSuperReady = fullCards >= 5;
                  return (
                    <div
                      key={idx}
                      className={`relative w-6 h-9 sm:w-7 sm:h-10 rounded-[4px] border-[2.5px] border-[#1b1410] overflow-hidden bg-[#2b2019]/90 shadow-[0_3px_0_#1b1410] transition-transform duration-150 ${
                        isFull ? (isSuperReady ? '-translate-y-1.5 ring-2 ring-[#ffe680]' : '-translate-y-1') : ''
                      }`}
                    >
                      <div
                        className={`absolute inset-x-0 bottom-0 transition-[height] duration-75 ${
                          isSuperReady
                            ? 'bg-gradient-to-t from-[#f59e0b] to-[#fef08a]'
                            : isFull
                              ? 'bg-gradient-to-t from-[#2563eb] to-[#7dd3fc]'
                              : 'bg-[#60a5fa]/75'
                        }`}
                        style={{ height: `${Math.round(fill * 100)}%` }}
                      />
                      {isFull && (
                        <span className="relative z-10 w-full h-full flex items-center justify-center font-display font-bold text-[10px] text-[#1b1410]">
                          {isSuperReady ? '★' : '♦'}
                        </span>
                      )}
                    </div>
                  );
                })}
                {fullCards >= 1 && (
                  <span className="ml-1 text-[11px] font-bold text-[#ffe680] ink-stroke-sm">
                    {fullCards >= 5 ? 'СУПЕР [V]' : 'EX [V]'}
                  </span>
                )}
              </div>
            </div>

            {/* Mobile/Touch controls (hidden on desktop pointer devices) */}
            <div className="hidden max-md:flex pointer-events-auto absolute bottom-3 right-3 items-end gap-2">
              <div className="flex gap-1.5 mr-2">
                <button
                  onTouchStart={() => { touchRef.current.left = true; }}
                  onTouchEnd={() => { touchRef.current.left = false; }}
                  className="w-11 h-11 rounded-lg bg-[#faf0d7]/80 border-2 border-[#1b1410] text-[#1b1410] font-bold text-lg active:scale-95"
                >
                  ←
                </button>
                <button
                  onTouchStart={() => { touchRef.current.right = true; }}
                  onTouchEnd={() => { touchRef.current.right = false; }}
                  className="w-11 h-11 rounded-lg bg-[#faf0d7]/80 border-2 border-[#1b1410] text-[#1b1410] font-bold text-lg active:scale-95"
                >
                  →
                </button>
              </div>
              <button
                onTouchStart={() => { touchRef.current.dashEdge = true; }}
                className="w-11 h-11 rounded-lg bg-[#f4c95d]/90 border-2 border-[#1b1410] text-[#1b1410] font-bold text-xs active:scale-95"
              >
                Рывок
              </button>
              <button
                onTouchStart={() => {
                  gameAudio.unlock();
                  touchRef.current.shoot = true;
                }}
                onTouchEnd={() => {
                  touchRef.current.shoot = false;
                  gameAudio.stopAllTransientAudio();
                }}
                onTouchCancel={() => {
                  touchRef.current.shoot = false;
                  gameAudio.stopAllTransientAudio();
                }}
                className="w-12 h-12 rounded-lg bg-[#38bdf8]/90 border-2 border-[#1b1410] text-[#1b1410] font-bold text-xs active:scale-95"
              >
                Огонь
              </button>
              <button
                onTouchStart={() => {
                  touchRef.current.jump = true;
                  touchRef.current.jumpEdge = true;
                }}
                onTouchEnd={() => { touchRef.current.jump = false; }}
                className="w-12 h-12 rounded-lg bg-[#d93025]/90 border-2 border-[#1b1410] text-[#fff8e6] font-bold text-xs active:scale-95"
              >
                Прыг
              </button>
            </div>
          </div>
        )}

        {/* ==================== PAUSE MODAL ==================== */}
        {screen === 'PAUSED' && (
          <div className="absolute inset-0 bg-[#120c08]/65 flex items-center justify-center p-4 z-30">
            <div className="vintage-card rounded-2xl p-6 sm:p-7 w-full max-w-sm text-[#1b1410] flex flex-col items-center">
              <h2 className="font-display font-bold text-3xl uppercase tracking-wide mb-4">
                Пауза
              </h2>
              <div className="w-full flex flex-col gap-2.5">
                <button
                  onClick={togglePause}
                  className="vintage-btn w-full py-2.5 rounded-xl bg-[#d93025] text-[#fff8e6] font-bold text-base cursor-pointer"
                >
                  Продолжить
                </button>
                <button
                  onClick={() => startFight(difficulty, weapon)}
                  className="vintage-btn w-full py-2.5 rounded-xl bg-[#f4c95d] text-[#1b1410] font-bold text-base cursor-pointer"
                >
                  Начать заново
                </button>
                <button
                  onClick={goToMenu}
                  className="vintage-btn w-full py-2.5 rounded-xl bg-[#e7d6ad] text-[#1b1410] font-bold text-base cursor-pointer"
                >
                  В меню
                </button>
              </div>
              <div className="w-full h-px bg-[#1b1410]/20 my-4" />
              <div className="w-full flex flex-col gap-2 text-sm">
                <button
                  onClick={() => setSettings((s) => ({ ...s, showBossHp: !s.showBossHp }))}
                  className="flex items-center justify-between py-1 px-1 cursor-pointer hover:opacity-80"
                >
                  <span className="flex items-center gap-2 font-medium">
                    {settings.showBossHp ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    Полоса HP босса
                  </span>
                  <span className="font-bold">{settings.showBossHp ? 'Вкл' : 'Выкл'}</span>
                </button>
                <button
                  onClick={() => setSettings((s) => ({ ...s, filmGrain: !s.filmGrain }))}
                  className="flex items-center justify-between py-1 px-1 cursor-pointer hover:opacity-80"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Film className="w-4 h-4" />
                    Зернистость плёнки
                  </span>
                  <span className="font-bold">{settings.filmGrain ? 'Вкл' : 'Выкл'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== GAME OVER (Cuphead Progress Track!) ==================== */}
        {screen === 'GAME_OVER' && result && (
          <div className="absolute inset-0 bg-[#140e0a]/78 flex items-center justify-center p-4 z-30">
            <div className="vintage-card rounded-2xl p-6 sm:p-8 w-full max-w-lg text-[#1b1410] flex flex-col items-center text-center">
              <p className="font-serif-vintage italic text-sm text-[#78350f]">
                {result.bossTitle}
              </p>
              <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-tight text-[#b91c1c] mt-0.5">
                Поражение
              </h2>
              <p className="mt-2.5 text-sm sm:text-base font-medium text-[#2f2319] max-w-md leading-snug">
                {result.bossQuote}
              </p>

              {/* Iconic Cuphead Progress Track Map */}
              <div className="w-full mt-6 mb-5 px-2">
                <div className="relative h-3 rounded-full bg-[#3d2d20] border-2 border-[#1b1410]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#d93025] to-[#f4c95d]"
                    style={{ width: `${Math.round(result.progressFraction * 100)}%` }}
                  />
                  {/* Boss Phase Flag Markers */}
                  {(DIFFICULTY_CONFIGS[result.difficulty].hasChauncey
                    ? [
                        { label: 'Сэл', pct: 30 },
                        { label: 'Олли', pct: 60 },
                        { label: 'Чонси', pct: 100 },
                      ]
                    : [
                        { label: 'Сэл', pct: 46 },
                        { label: 'Олли', pct: 100 },
                      ]
                  ).map((m) => (
                    <div
                      key={m.label}
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 flex flex-col items-center"
                      style={{ left: `${m.pct}%` }}
                    >
                      <div className="w-3.5 h-3.5 rounded-full bg-[#faf0d7] border-2 border-[#1b1410]" />
                      <span className="mt-1 text-[10px] font-bold text-[#3d2d20] whitespace-nowrap">
                        {m.label}
                      </span>
                    </div>
                  ))}
                  {/* Fallen Cuphead marker */}
                  <div
                    className="absolute -top-5 -translate-x-1/2 flex flex-col items-center"
                    style={{ left: `${Math.round(result.progressFraction * 100)}%` }}
                  >
                    <div className="w-6 h-6 rounded-full bg-[#faf0d7] border-[2.5px] border-[#1b1410] flex items-center justify-center text-[11px] font-bold text-[#b91c1c] shadow">
                      ✕
                    </div>
                  </div>
                </div>
                <div className="mt-6 text-xs font-semibold text-[#5a4533] tabular-nums">
                  Пройдено {Math.round(result.progressFraction * 100)}% боя · Время {formatTime(result.elapsed)}
                </div>
              </div>

              <div className="flex items-center gap-3 w-full">
                <button
                  onClick={() => startFight(difficulty, weapon)}
                  className="vintage-btn flex-1 py-3 rounded-xl bg-[#d93025] text-[#fff8e6] font-display text-xl uppercase tracking-wide flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-5 h-5" />
                  <span>Повторить</span>
                </button>
                <button
                  onClick={goToMenu}
                  className="vintage-btn px-6 py-3 rounded-xl bg-[#e7d6ad] text-[#1b1410] font-display text-xl uppercase tracking-wide cursor-pointer"
                >
                  Меню
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== VICTORY / RESULTS CARD ==================== */}
        {screen === 'VICTORY' && result && (
          <div className="absolute inset-0 bg-[#1a1109]/82 flex items-center justify-center p-4 z-30 overflow-hidden">
            {/* Rotating Sunburst Rays */}
            <div
              className="animate-slow-spin pointer-events-none absolute w-[160%] aspect-square opacity-20"
              style={{
                background:
                  'repeating-conic-gradient(from 0deg, #f4c95d 0deg 10deg, transparent 10deg 20deg)',
              }}
            />

            <div className="relative vintage-card rounded-2xl p-6 sm:p-8 w-full max-w-md text-[#1b1410]">
              <div className="text-center mb-5">
                <p className="font-serif-vintage italic text-sm text-[#92400e]">
                  Ботаническая паника
                </p>
                <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-wide text-[#b91c1c]">
                  Победа!
                </h2>
              </div>

              {/* Authentic Results Table */}
              <div className="space-y-2.5 text-base sm:text-lg font-bold border-y-2 border-[#1b1410]/20 py-4 tabular-nums">
                <div className="flex items-center justify-between">
                  <span>Время</span>
                  <span className={result.elapsed <= 125 ? 'text-[#b45309]' : ''}>
                    {formatTime(result.elapsed)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Здоровье</span>
                  <span className={result.hpRemaining === 3 ? 'text-[#b45309]' : ''}>
                    {result.hpRemaining} / {result.maxHp}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Парирования</span>
                  <span className={result.parries >= 3 ? 'text-[#b45309]' : ''}>
                    {result.parries} / 3
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Суперметр</span>
                  <span className={result.exUsed >= 6 ? 'text-[#b45309]' : ''}>
                    {Math.min(6, result.exUsed)} / 6
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Сложность</span>
                  <span>{DIFFICULTY_CONFIGS[result.difficulty].label}</span>
                </div>
                {(result.secretOllieSpared || result.secretRadishBeaten) && (
                  <div className="text-xs font-semibold text-[#9d174d] text-center pt-1">
                    {result.secretRadishBeaten
                      ? 'Секрет раскрыт: Олли спасён · Хорас побеждён'
                      : 'Секрет раскрыт: Олли спасён'}
                  </div>
                )}
              </div>

              {/* Stamped Grade */}
              <div className="flex items-center justify-between mt-5 mb-6">
                <div className="text-left">
                  <div className="text-xs uppercase font-bold tracking-wider text-[#5c4632]">
                    Итоговый ранг
                  </div>
                  {result.isNewBest && (
                    <div className="text-xs font-bold text-[#b45309]">Новый рекорд!</div>
                  )}
                </div>
                <div className="w-20 h-20 rounded-full border-4 border-[#b91c1c] bg-[#fef3c7] flex items-center justify-center">
                  {gradeRevealed ? (
                    <span className="animate-stamp-in font-display font-bold text-4xl text-[#b91c1c] leading-none">
                      {result.grade}
                    </span>
                  ) : (
                    <span className="font-display font-bold text-2xl text-[#b91c1c]/40">?</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => startFight(difficulty, weapon)}
                  className="vintage-btn flex-1 py-3 rounded-xl bg-[#d93025] text-[#fff8e6] font-display text-xl uppercase tracking-wide flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-5 h-5" />
                  <span>Сыграть ещё</span>
                </button>
                <button
                  onClick={goToMenu}
                  className="vintage-btn px-6 py-3 rounded-xl bg-[#e7d6ad] text-[#1b1410] font-display text-xl uppercase tracking-wide cursor-pointer"
                >
                  Меню
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
