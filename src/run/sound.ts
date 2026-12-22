/**
 * Music and sounds for the roguelike. Fights get lofi made in the browser with the Web Audio API, different for every
 * level; the calm screens play looping CC0 chiptunes by Juhani Junkala (see the credits). The sound effects are made
 * in the browser too.
 */
const SETTINGS = 'chess.sound';
export interface SoundSettings { music: boolean; sounds: boolean }
export function loadSettings(): SoundSettings {
  try {
    return { music: true, sounds: true, ...JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') as Partial<SoundSettings> };
  } catch {
    return { music: true, sounds: true };
  }
}
export function saveSettings(settings: SoundSettings) {
  try {
    localStorage.setItem(SETTINGS, JSON.stringify(settings));
  } catch { /* only a setting */ }
  if (!settings.music) stopMusic();
}

let ctx: AudioContext | null = null;
let musicBus: GainNode;
let soundBus: GainNode;
/** Browsers only allow sound after the player clicks something, so this is called from clicks. */
function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    const out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    musicBus.connect(out);
    soundBus = ctx.createGain();
    soundBus.gain.value = 0.35;
    soundBus.connect(out);
    document.addEventListener('visibilitychange', () => void (document.hidden ? ctx?.suspend() : ctx?.resume()));
  }
  if (ctx.state === 'suspended' && !document.hidden) void ctx.resume();
  return ctx;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function tone(at: number, freq: number, length: number, type: OscillatorType, level: number, bus: GainNode, bright = 2400) {
  const c = ctx!;
  const osc = c.createOscillator();
  const filter = c.createBiquadFilter();
  const env = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  filter.type = 'lowpass';
  filter.frequency.value = bright;
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(level, at + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(filter).connect(env).connect(bus);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

function thump(at: number, bus: GainNode, level = 0.5) {
  const c = ctx!;
  const osc = c.createOscillator();
  const env = c.createGain();
  osc.frequency.setValueAtTime(130, at);
  osc.frequency.exponentialRampToValueAtTime(42, at + 0.18);
  env.gain.setValueAtTime(level, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
  osc.connect(env).connect(bus);
  osc.start(at);
  osc.stop(at + 0.3);
}

function hiss(at: number, length: number, bus: GainNode, level: number) {
  const c = ctx!;
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * length), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = c.createBufferSource();
  const env = c.createGain();
  const filter = c.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 1800;
  env.gain.value = level;
  source.buffer = buffer;
  source.connect(filter).connect(env).connect(bus);
  source.start(at);
}

/** A small repeatable random source, so a level always gets the same song. */
function seeded(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Jazzy four-chord loops, as scale steps of the key with the chord's own notes (root, third, fifth, seventh, ninth). */
const LOOPS: number[][][] = [
  [[2, 5, 9, 12, 16], [7, 11, 14, 17, 21], [0, 4, 7, 11, 14], [0, 4, 7, 11, 14]],   // ii V I I
  [[0, 4, 7, 11, 14], [9, 12, 16, 19, 23], [2, 5, 9, 12, 16], [7, 11, 14, 17, 21]], // I vi ii V
  [[0, 3, 7, 10, 14], [5, 8, 12, 15, 19], [10, 14, 17, 20, 24], [3, 7, 10, 14, 17]], // i iv VII III
  [[5, 9, 12, 16, 19], [4, 7, 11, 14, 17], [2, 5, 9, 12, 16], [0, 4, 7, 11, 14]],  // IV iii ii I
  [[0, 3, 7, 10, 14], [8, 12, 15, 19, 22], [5, 8, 12, 15, 19], [7, 10, 14, 17, 22]], // i VI iv v
  [[9, 12, 16, 19, 23], [5, 9, 12, 16, 19], [0, 4, 7, 11, 14], [7, 11, 14, 17, 21]], // vi IV I V
];
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16];

let timer: ReturnType<typeof setInterval> | undefined;
let playing = '';
let crackle: AudioBufferSourceNode | undefined;

/**
 * Lofi for a fight, made for its level: the key, the chord loop, the tempo and the drum feel all come from the level
 * number, so every level sounds different. Ordinary fights are slow and soft. Bosses are uptempo, with a harder beat,
 * a walking bass and more melody. The chapter (0 to 5) sets how dark the keys sound.
 */
export function playFightMusic(level: number, chapter: number, boss: boolean) {
  if (!loadSettings().music) return;
  const key = `fight${level}${boss}`;
  if (key === playing && timer) return;
  stopMusic(true);
  const c = audio();
  playing = key;
  const random = seeded(level * 7919 + (boss ? 13 : 0));
  const root = 48 + Math.floor(random() * 7); // C to F sharp
  const loop = LOOPS[Math.floor(random() * LOOPS.length)];
  const tempo = boss ? 92 + Math.floor(random() * 14) : 66 + Math.floor(random() * 14);
  const swing = 0.12 + random() * 0.1;
  const warmth = 2600 - chapter * 260; // the run gets darker towards the King
  const beat = 60 / tempo / 4; // sixteenth notes
  const drums = Array.from({ length: 16 }, (_, i) => ({
    kick: i === 0 || i === 10 || (boss && (i === 6 || i === 8)) || (!boss && i === 8 && random() < 0.5),
    snare: i === 4 || i === 12,
    hat: boss ? true : i % 2 === 0 && random() < 0.85,
  }));
  // Vinyl crackle under everything, and a low-pass on the whole song, for the worn lofi sound.
  const length = c.sampleRate * 2;
  const noise = c.createBuffer(1, length, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.8 : (Math.random() * 2 - 1) * 0.012;
  crackle = c.createBufferSource();
  crackle.buffer = noise;
  crackle.loop = true;
  crackle.connect(musicBus);
  crackle.start();

  let next = c.currentTime + 0.1;
  let step = 0;
  let line = 0;
  musicBus.gain.cancelScheduledValues(c.currentTime);
  musicBus.gain.setValueAtTime(musicBus.gain.value, c.currentTime);
  musicBus.gain.linearRampToValueAtTime(boss ? 0.2 : 0.16, c.currentTime + 1.5);
  timer = setInterval(() => {
    while (next < c.currentTime + 0.25) {
      const sixteenth = step % 16;
      const chord = loop[Math.floor(step / 16) % loop.length];
      const at = next + (sixteenth % 2 ? beat * swing : 0); // late off-beats: the lazy swing of lofi
      if (sixteenth === 0) {
        // Soft electric-piano chord, the notes rolled a little.
        chord.slice(1).forEach((n, i) => tone(at + i * 0.018, hz(root + 12 + n), beat * 15, 'triangle', 0.07, musicBus, warmth));
        tone(at, hz(root - 12 + chord[0]), beat * (boss ? 3 : 14), 'sine', 0.3, musicBus, 500);
      }
      if (boss && (sixteenth === 6 || sixteenth === 10 || sixteenth === 14)) {
        tone(at, hz(root - 12 + chord[sixteenth === 14 ? 2 : 0] + (sixteenth === 10 ? 7 : 0)), beat * 2.5, 'sine', 0.26, musicBus, 500);
      }
      const d = drums[sixteenth];
      if (d.kick) thump(at, musicBus, boss ? 0.6 : 0.38);
      if (d.snare) hiss(at, boss ? 0.14 : 0.1, musicBus, boss ? 0.2 : 0.11);
      if (d.hat) hiss(at, 0.025, musicBus, boss ? 0.07 : 0.045);
      // A few melody notes over the top, more of them in a boss fight.
      if (random() < (boss ? 0.34 : 0.13) && sixteenth % 2 === 0) {
        line = Math.max(0, Math.min(PENTATONIC.length - 1, line + [-2, -1, 1, 2][Math.floor(random() * 4)]));
        tone(at, hz(root + 24 + PENTATONIC[line]), beat * (boss ? 3 : 6), boss ? 'square' : 'sine', boss ? 0.05 : 0.08, musicBus, warmth);
      }
      next += beat;
      step++;
    }
  }, 60);
}

/** The looping arcade tracks for the calm screens, played from files (see the credits). */
let track: HTMLAudioElement | undefined;
export function playTrack(src: string) {
  if (!loadSettings().music) return;
  if (playing === src && track && !track.paused) return;
  stopMusic(true);
  playing = src;
  track = new Audio(src);
  track.loop = true;
  track.volume = 0;
  void track.play().catch(() => undefined);
  const audioTrack = track;
  let v = 0;
  const fade = setInterval(() => {
    v = Math.min(0.32, v + 0.02);
    audioTrack.volume = v;
    if (v >= 0.32) clearInterval(fade);
  }, 60);
}

export function stopMusic(quick = false) {
  if (timer) clearInterval(timer);
  timer = undefined;
  playing = '';
  if (crackle) {
    crackle.stop();
    crackle = undefined;
  }
  if (track) {
    const old = track;
    track = undefined;
    if (quick) old.pause();
    else {
      const fade = setInterval(() => {
        old.volume = Math.max(0, old.volume - 0.03);
        if (old.volume <= 0) {
          old.pause();
          clearInterval(fade);
        }
      }, 50);
    }
  }
  if (ctx) {
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(musicBus.gain.value, ctx.currentTime);
    musicBus.gain.linearRampToValueAtTime(0, ctx.currentTime + (quick ? 0.05 : 0.6));
  }
}

export type Sound = 'move' | 'capture' | 'check' | 'win' | 'lose' | 'coin' | 'buy' | 'boss';
export function play(sound: Sound) {
  if (!loadSettings().sounds) return;
  const c = audio();
  const t = c.currentTime + 0.01;
  const bus = soundBus;
  switch (sound) {
    case 'move': tone(t, 520, 0.08, 'sine', 0.4, bus); break;
    case 'capture': thump(t, bus, 0.7); hiss(t, 0.08, bus, 0.25); break;
    case 'check': tone(t, 880, 0.12, 'square', 0.18, bus, 3000); tone(t + 0.12, 660, 0.18, 'square', 0.18, bus, 3000); break;
    case 'win': [0, 4, 7, 12].forEach((n, i) => tone(t + i * 0.11, hz(72 + n), 0.5, 'triangle', 0.3, bus)); break;
    case 'lose': [7, 3, 0, -5].forEach((n, i) => tone(t + i * 0.16, hz(60 + n), 0.6, 'sawtooth', 0.16, bus, 1200)); break;
    case 'coin': tone(t, hz(88), 0.12, 'square', 0.12, bus, 5000); tone(t + 0.08, hz(93), 0.3, 'square', 0.12, bus, 5000); break;
    case 'buy': [0, 7, 12].forEach((n, i) => tone(t + i * 0.06, hz(79 + n), 0.35, 'sine', 0.3, bus)); break;
    case 'boss': thump(t, bus, 0.9); tone(t, hz(36), 1.6, 'sawtooth', 0.3, bus, 500); tone(t + 0.3, hz(43), 1.4, 'sawtooth', 0.22, bus, 500); break;
  }
}
