/** Who made the game, and the free work it is built on. */
const link = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{text}</a>;

/** Title, composer and OpenGameArt page of every track, all CC0. */
const TRACKS: [string, string, string][] = [
  ['Stage Select and Stage 1, from Chiptune Adventures', 'Juhani Junkala (roguelite home and shop)', '4-chiptunes-adventure'],
  ['Lofi Hip Hop Loop', 'omfgdude', 'lofi-hip-hop-loop'],
  ['Lofi again', 'omfgdude', 'lofi-again'],
  ['lofi hip hop', 'omfgdude', 'lofi-hip-hop'],
  ['Chill lofi inspired', 'omfgdude, made loopable by qubodup', 'chill-lofi-inspired-loop-edit'],
  ['Samurai Champloo Inspired Loop', 'omfgdude', 'samurai-champloo-insipired-loop'],
  ['A cup of tea, Cat caffe and Rainy Forest, from the lofi Compilation', 'TAD', 'lofi-compilation'],
  ['Since 2 A.M.', 'TAD', 'since-2-am'],
  ['Funky Hip Hop Lofi Jam (boss fights)', 'omfgdude', 'funky-hip-hop-lofi-jam'],
  ['Midnight Cruiser (boss fights)', 'Zane Little Music', 'midnight-cruiser'],
  ['Old Broken Radio (boss fights)', 'Gichco', 'lo-fi-chiptune-glitch-dnb'],
];

export function Credits() {
  return (
    <main className="credits-page">
      <section className="credits">
        <h1>Credits</h1>
        <div className="credit-lead">
          <p className="eyebrow">Game design and code</p>
          <p className="maker">Jaideep K</p>
          <p>On GitHub as {link('https://github.com/JDKAL04', 'JDKAL04')}.</p>
          <p>The idea, the design, the chess engine, the roguelite and the pieces were made for this game. The code is open on {link('https://github.com/JDKAL04/takeback', 'GitHub')} under the {link('https://github.com/JDKAL04/takeback/blob/main/LICENSE', 'MIT licence')}.</p>
        </div>
        <dl>
          <dt>Music</dt>
          <dd>
            All the music is CC0, free for anyone to use, from {link('https://opengameart.org', 'OpenGameArt')}. Thank you to its composers.
            <ul className="tracks">
              {TRACKS.map(([title, by, page]) => <li key={title}>{link(`https://opengameart.org/content/${page}`, title)} by {by}</li>)}
            </ul>
            The sound effects are made by the game itself.
          </dd>
          <dt>Puzzles</dt>
          <dd>The practice puzzles are from the {link('https://database.lichess.org/#puzzles', 'Lichess puzzle database')}, CC0.</dd>
          <dt>Openings</dt>
          <dd>The names of the openings are from {link('https://github.com/lichess-org/chess-openings', 'lichess-org/chess-openings')}, CC0.</dd>
          <dt>Ratings</dt>
          <dd>The levels were measured against {link('https://github.com/CSSLab/maia-chess', 'Maia')} and {link('https://stockfishchess.org', 'Stockfish')} on a test computer. Neither is part of the game.</dd>
          <dt>Fonts</dt>
          <dd>{link('https://fonts.google.com/specimen/Bricolage+Grotesque', 'Bricolage Grotesque')} and {link('https://www.jetbrains.com/lp/mono/', 'JetBrains Mono')}, both under the SIL Open Font License.</dd>
          <dt>Built with</dt>
          <dd>{link('https://react.dev', 'React')}, {link('https://vite.dev', 'Vite')} and {link('https://supabase.com', 'Supabase')}, hosted on {link('https://vercel.com', 'Vercel')}.</dd>
        </dl>
      </section>
    </main>
  );
}
