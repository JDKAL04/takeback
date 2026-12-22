/**
 * Music and sounds for the whole game. All the music is CC0 tracks from OpenGameArt (see the credits): calm lofi in
 * the chess modes and roguelite fights, faster lofi for bosses, and chiptunes by Juhani Junkala on the roguelite's
 * calm screens. The sound effects are made in the browser. Every effect dips the music for a moment.
 */
import { useSyncExternalStore } from 'react';

/** Volumes from 0 (off) to 1. Every visit starts with both at half; they are not remembered between visits. */
export interface SoundSettings { music: number; sounds: number }
let settings: SoundSettings = { music: 0.5, sounds: 0.5 };
const listeners = new Set<() => void>();
export const loadSettings = () => settings;
export function saveSettings(next: SoundSettings) {
  settings = next;
  if (!next.music) stopMusic();
  else if (track && !ducking) track.volume = musicLevel();
  if (soundBus) soundBus.gain.value = SOUND_MAX * next.sounds;
  listeners.forEach((tell) => tell());
}
/** The settings as React state, shared by every page that shows the mute buttons. */
export function useSoundSettings() {
  return useSyncExternalStore((tell) => {
    listeners.add(tell);
    return () => listeners.delete(tell);
  }, loadSettings);
}

/**
 * Most browsers only allow sound after the visitor clicks, taps or presses a key. Music is tried at once anyway (some
 * browsers allow it); if the browser says no, it waits and starts on the next of those.
 */
let acted = false;
let waiting: (() => void) | null = null;
if (typeof window !== 'undefined') {
  const go = () => {
    acted = true;
    const retry = waiting;
    waiting = null;
    retry?.();
    // A track the browser started but kept paused is started again now that it is allowed.
    if (!retry && track && track.paused && settings.music) void track.play().catch(() => undefined);
  };
  for (const kind of ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click']) window.addEventListener(kind, go, { capture: true });
}

/** At 100% these are the levels the game always had; every visit starts at half of them. */
const MUSIC_MAX = 0.32;
const SOUND_MAX = 0.35;
const musicLevel = () => MUSIC_MAX * settings.music;
let ctx: AudioContext | null = null;
let soundBus: GainNode;
/** Browsers only allow sound after the player clicks something, so this is called from clicks. */
function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    const out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    soundBus = ctx.createGain();
    soundBus.gain.value = SOUND_MAX * settings.sounds;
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

/** Every music file's title, composer and OpenGameArt page, for the "now playing" line and the credits. */
export interface Song { title: string; artist: string; page: string }
const OGA = 'https://opengameart.org/content/';
export const SONGS: Record<string, Song> = {
  'home.ogg': { title: 'Chiptune Adventures', artist: 'Juhani Junkala', page: `${OGA}4-chiptunes-adventure` },
  'shop.ogg': { title: 'Chiptune Adventures', artist: 'Juhani Junkala', page: `${OGA}4-chiptunes-adventure` },
  'lofi-hip-hop-loop.ogg': { title: 'Lofi Hip Hop Loop', artist: 'omfgdude', page: `${OGA}lofi-hip-hop-loop` },
  'lofi-again.ogg': { title: 'Lofi again', artist: 'omfgdude', page: `${OGA}lofi-again` },
  'lofi-hip-hop.ogg': { title: 'lofi hip hop', artist: 'omfgdude', page: `${OGA}lofi-hip-hop` },
  'chill-lofi-inspired-loop.ogg': { title: 'Chill lofi inspired', artist: 'omfgdude, loop by qubodup', page: `${OGA}chill-lofi-inspired-loop-edit` },
  'samurai-champloo-loop.mp3': { title: 'Samurai Champloo Inspired Loop', artist: 'omfgdude', page: `${OGA}samurai-champloo-insipired-loop` },
  'a-cup-of-tea.mp3': { title: 'A cup of tea', artist: 'TAD', page: `${OGA}lofi-compilation` },
  'cat-caffe.mp3': { title: 'Cat caffe', artist: 'TAD', page: `${OGA}lofi-compilation` },
  'rainy-forest.mp3': { title: 'Rainy Forest', artist: 'TAD', page: `${OGA}lofi-compilation` },
  'since-2-am.mp3': { title: 'Since 2 A.M.', artist: 'TAD', page: `${OGA}since-2-am` },
  'funky-hip-hop-lofi-jam.ogg': { title: 'Funky Hip Hop Lofi Jam', artist: 'omfgdude', page: `${OGA}funky-hip-hop-lofi-jam` },
  'midnight-cruiser.mp3': { title: 'Midnight Cruiser', artist: 'Zane Little Music', page: `${OGA}midnight-cruiser` },
  'old-broken-radio.mp3': { title: 'Old Broken Radio', artist: 'Gichco', page: `${OGA}lo-fi-chiptune-glitch-dnb` },
};

/** The song that is audibly playing right now, as React state for the "now playing" line. */
let nowPlaying: Song | null = null;
const songListeners = new Set<() => void>();
function setNowPlaying(song: Song | null) {
  if (song === nowPlaying) return;
  nowPlaying = song;
  songListeners.forEach((tell) => tell());
}
export function useNowPlaying() {
  return useSyncExternalStore((tell) => {
    songListeners.add(tell);
    return () => songListeners.delete(tell);
  }, () => nowPlaying, () => null);
}
/** True while the browser has held the music back until the visitor clicks, taps or presses a key. */
let blocked = false;
function setBlocked(value: boolean) {
  if (value === blocked) return;
  blocked = value;
  songListeners.forEach((tell) => tell());
}
export function useMusicBlocked() {
  return useSyncExternalStore((tell) => {
    songListeners.add(tell);
    return () => songListeners.delete(tell);
  }, () => blocked && settings.music > 0, () => false);
}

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

/** The chess modes play the calm tracks one after another, starting at a different one each visit. */
export function playCalmPlaylist() {
  const start = Math.floor(Math.random() * CALM.length);
  playTrack(`/music/lofi/${CALM[start]}`, (i) => `/music/lofi/${CALM[(start + i) % CALM.length]}`, 'calm');
}

let track: HTMLAudioElement | undefined;
let ducking: ReturnType<typeof setTimeout> | undefined;
/** Play one track on a loop, or, with `next`, a list one after another. `key` names a list so it isn't restarted. */
export function playTrack(src: string, next?: (index: number) => string, key = src) {
  if (!settings.music) return;
  if (playing === key && track && !track.paused) return;
  stopMusic(true);
  playing = key;
  let index = 0;
  const start = (file: string) => {
    const audioTrack = new Audio(file);
    track = audioTrack;
    audioTrack.loop = !next;
    audioTrack.volume = 0;
    audioTrack.onended = () => {
      if (track === audioTrack && next) start(next(++index));
    };
    const held = () => {
      // Not allowed yet: try again on the visitor's next click, tap or key.
      if (track !== audioTrack) return;
      audioTrack.pause();
      track = undefined;
      playing = '';
      waiting = () => playTrack(src, next, key);
      setNowPlaying(null);
      setBlocked(true);
    };
    void audioTrack.play().then(() => {
      // Some browsers report success but keep the track paused; check before calling it playing.
      setTimeout(() => {
        if (track !== audioTrack) return;
        if (audioTrack.paused) return held();
        acted = true;
        setBlocked(false);
        setNowPlaying(SONGS[file.split('/').pop() ?? ''] ?? null);
      }, 250);
    }, held);
    let v = 0;
    const fade = setInterval(() => {
      if (track !== audioTrack) return clearInterval(fade);
      v = Math.min(musicLevel(), v + 0.02);
      if (!ducking) audioTrack.volume = v;
      if (v >= musicLevel()) clearInterval(fade);
    }, 60);
  };
  start(src);
}

/** Dip the music under a sound effect, then bring it back. */
function duck(length: number) {
  const playingTrack = track;
  if (!playingTrack) return;
  playingTrack.volume = Math.min(playingTrack.volume, musicLevel() * 0.25);
  if (ducking) clearTimeout(ducking);
  ducking = setTimeout(() => {
    ducking = undefined;
    let v = playingTrack.volume;
    const rise = setInterval(() => {
      v = Math.min(musicLevel(), v + 0.03);
      playingTrack.volume = v;
      if (v >= musicLevel() || track !== playingTrack) clearInterval(rise);
    }, 50);
  }, length);
}

export function stopMusic(quick = false) {
  playing = '';
  waiting = null;
  setNowPlaying(null);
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

export type Sound = 'move' | 'capture' | 'check' | 'mate' | 'win' | 'lose' | 'coin' | 'buy' | 'boss';
/** How long the music stays down for each effect, in milliseconds. A plain move doesn't need it. */
const DUCK: Record<Sound, number> = { move: 0, capture: 500, check: 600, mate: 2200, win: 1400, lose: 1600, coin: 500, buy: 500, boss: 2000 };
export function play(sound: Sound) {
  if (!settings.sounds || !acted) return;
  if (DUCK[sound]) duck(DUCK[sound]);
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
    case 'mate': thump(t, bus, 1); [0, -5, -9, -12].forEach((n, i) => tone(t + 0.15 + i * 0.22, hz(55 + n), 0.9, 'sawtooth', 0.2, bus, 900)); hiss(t, 0.3, bus, 0.25); break;
    case 'boss': thump(t, bus, 0.9); tone(t, hz(36), 1.6, 'sawtooth', 0.3, bus, 500); tone(t + 0.3, hz(43), 1.4, 'sawtooth', 0.22, bus, 500); break;
  }
}
