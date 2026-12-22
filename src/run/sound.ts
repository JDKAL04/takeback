/**
 * Music and sounds for the roguelike. All the music is CC0 tracks from OpenGameArt (see the credits): lofi in the
 * fights, and chiptunes by Juhani Junkala on the calm screens. The sound effects are made in the browser.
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
let soundBus: GainNode;
/** Browsers only allow sound after the player clicks something, so this is called from clicks. */
function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    const out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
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

let playing = '';

/** CC0 lofi from OpenGameArt (see the credits). Ordinary fights get calm ones; bosses get faster, harder ones. */
const CALM = [
  'lofi-hip-hop-loop.ogg', 'lofi-again.ogg', 'a-cup-of-tea.mp3', 'chill-lofi-inspired-loop.ogg', 'cat-caffe.mp3',
  'lofi-hip-hop.ogg', 'rainy-forest.mp3', 'samurai-champloo-loop.mp3', 'since-2-am.mp3',
];
const UPTEMPO = ['funky-hip-hop-lofi-jam.ogg', 'midnight-cruiser.mp3', 'old-broken-radio.mp3'];

/**
 * The song for a level. The nine fights of a chapter each get a different calm track; each pair of bosses shares one
 * of the faster tracks, so the last two bosses get the hardest.
 */
export function songFor(level: number, chapter: number, boss: boolean) {
  const name = boss ? UPTEMPO[Math.min(Math.floor(chapter / 2), UPTEMPO.length - 1)] : CALM[(level - 1) % CALM.length];
  return `/music/lofi/${name}`;
}

export function playFightMusic(level: number, chapter: number, boss: boolean) {
  playTrack(songFor(level, chapter, boss));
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
  playing = '';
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
