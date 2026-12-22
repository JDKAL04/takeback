import { useNowPlaying } from './run/sound.ts';

/** The song playing now, its title and composer running across one line, linking to the song's page. */
export function NowPlaying() {
  const song = useNowPlaying();
  if (!song) return null;
  const text = `${song.title} · ${song.artist}`;
  return (
    <p className="now-playing">
      <span className="eyebrow">Now playing</span>
      <a href={song.page} target="_blank" rel="noreferrer" title={`${text}, on OpenGameArt`} aria-label={`Now playing ${song.title} by ${song.artist}. Opens the song's page.`}>
        <span className="ticker" key={text} aria-hidden="true"><span>{text}</span><span>{text}</span></span>
      </a>
    </p>
  );
}
