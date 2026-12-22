import { useMusicBlocked, useNowPlaying } from './run/sound.ts';

/** The song playing now, its title and composer running across one line, linking to the song's page. */
export function NowPlaying() {
  const song = useNowPlaying();
  const blocked = useMusicBlocked();
  // Browsers hold sound back until the first click or key; say so, so the silence doesn't look like a fault.
  if (!song && blocked) return <p className="now-playing" role="status"><span className="eyebrow">Music</span><span className="waiting">starts when you click anywhere or press a key</span></p>;
  if (!song) return null;
  const text = `${song.title} · ${song.artist}`;
  return (
    <p className="now-playing">
      <span className="eyebrow">Now playing</span>
      <a href={song.page} target="_blank" rel="noreferrer" title={`${text}, on OpenGameArt`} aria-label={`${text} (now playing; opens the song's page)`}>
        <span className="ticker" key={text} aria-hidden="true"><span>{text}</span><span>{text}</span></span>
      </a>
    </p>
  );
}
