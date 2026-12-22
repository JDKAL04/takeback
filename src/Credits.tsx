/** Who made the game, and the free work it is built on. */
const link = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{text}</a>;

export function Credits() {
  return (
    <main className="credits-page">
      <section className="credits">
        <h1>Credits</h1>
        <div className="credit-lead">
          <p className="eyebrow">Game design and code</p>
          <p className="maker">Jaideep K</p>
          <p>On GitHub as {link('https://github.com/JDKAL04', 'JDKAL04')}.</p>
          <p>The idea, the design, the chess engine, the roguelike and the pieces were made for this game. The code is open on {link('https://github.com/JDKAL04/takeback', 'GitHub')}.</p>
        </div>
        <dl>
          <dt>Music</dt>
          <dd>
            "Stage Select" and "Stage 1", the tunes on the roguelike's home and shop screens, are from {link('https://opengameart.org/content/4-chiptunes-adventure', 'Chiptune Adventures')} by {link('https://juhanijunkala.com/', 'Juhani Junkala')}, published by SubspaceAudio on OpenGameArt under CC0.
            The lofi in the fights and the sound effects are made by the game itself, a new song for every level.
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
