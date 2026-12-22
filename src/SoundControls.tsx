import { useEffect, useId, useRef, useState } from 'react';
import { saveSettings, useSoundSettings, type SoundSettings } from './run/sound.ts';

/** One button per channel; clicking it opens a vertical volume slider under it. Dragging to 0 turns that channel off. */
function Volume({ which, name }: { which: keyof SoundSettings; name: string }) {
  const settings = useSoundSettings();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const panel = useId();
  const percent = Math.round(settings[which] * 100);

  // Close on a click elsewhere or on Escape.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <span className="volume" ref={box}>
      <button type="button" className="mute" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        {name}{percent === 0 ? ' off' : ''}
      </button>
      {open && (
        <span className="volume-panel" id={panel}>
          <output>{percent}%</output>
          <input type="range" min={0} max={100} step={5} value={percent} aria-label={`${name} volume`} autoFocus
            onChange={(e) => saveSettings({ ...settings, [which]: Number(e.target.value) / 100 })} />
          <button type="button" className="volume-off" onClick={() => saveSettings({ ...settings, [which]: percent ? 0 : 0.5 })}>
            {percent ? 'Off' : 'On'}
          </button>
        </span>
      )}
    </span>
  );
}

export function SoundControls() {
  return (
    <span className="sound-settings">
      <Volume which="music" name="Music" />
      <Volume which="sounds" name="Sounds" />
    </span>
  );
}
