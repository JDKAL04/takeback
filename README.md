# Takeback

**Play it at [takeback-chess.vercel.app](https://takeback-chess.vercel.app).**

Play chess against the computer in your browser, at five strengths. The rules, the computer player and the pieces were made from scratch for this game.

![A finished game](docs/game.png)

## Run it

You need Node.js 22 or newer.

```
npm install
npm run dev
```

Click or drag to move, or use the arrow keys and Enter. Games are saved in your browser as you play.

## The rules are proven

`npm test` counts every position that can be reached from six well-known tricky positions, about 16 million in all, and compares the totals with the [published ones](https://www.chessprogramming.org/Perft_Results). One wrong rule, such as a forgotten case of en passant, would change them.

## How strong is it?

Each strength played 40 games against Stockfish 19 (the "lite" version for browsers), set to a chosen Elo.

| Level | Against | Won | Drawn | Lost | Estimate |
|---|---|---|---|---|---|
| Beginner | 1320 | 2 | 0 | 38 | 800 |
| Casual | 1320 | 15 | 1 | 24 | 1250 |
| Club | 1320 | 35 | 2 | 3 | 1700 |
| Strong | 1320 | 40 | 0 | 0 | over 1900 |
| Best, with 0.1 s a move | 1800 | 34 | 1 | 5 | 2100 |
| | 2100 | 27 | 2 | 11 | 2250 |
| | 2400 | 20 | 3 | 17 | 2400 |
| | 2700 | 8 | 7 | 25 | 2550 |

In the game, Best takes 2 seconds a move. These numbers are on Stockfish's own scale at very fast speeds.

To get closer to ratings against people, each level also played 32 games against [Maia](https://github.com/CSSLab/maia-chess), a program trained on Lichess games to play the move a person of a given rating would play.

| Level | Against Maia | Won | Drawn | Lost | Estimate |
|---|---|---|---|---|---|
| Beginner | 1100 | 3 | 10 | 19 | 910 |
| Casual | 1100 | 14 | 11 | 7 | 1180 |
| | 1500 | 7 | 12 | 13 | 1430 |
| Club | 1500 | 17 | 10 | 5 | 1640 |
| | 1900 | 16 | 14 | 2 | 2060 |
| Strong | 1900 | 31 | 1 | 0 | well above 1900 |

The game shows the rounded result next to each level: Beginner about 900, Casual about 1300, Club about 1800, Strong 2100 or more, Best 2400 or more. These are Lichess numbers, which usually run higher than chess.com or official ratings, especially for beginners. Treat them as rough: 32 games leave about 100 points of doubt either way, Maia only covers 1100 to 1900, it plays its first instinct without looking ahead, and the estimates move with the opponent. To repeat them, see `bench/match.ts`.

## Beyond a plain game

- **Puzzles from your own games.** After each finished game the computer goes back over your moves. Where you played something much worse than you could have, that position becomes a puzzle: find the better move. Puzzles are kept in your browser.
- **Personalities.** On top of its strength, the computer can be a knight lover (rates knights above bishops), stubborn (won't trade pieces while it is behind), never castle, or be moody (plays at once when it is winning, and slowly when it is losing). Each is a change to how it scores positions, not a new rule.
- **A clock that copies you.** If you choose, the computer thinks exactly as long as you took for your last move.
- **A record per opponent.** Your wins, losses and take-backs against each strength and personality, from your saved games.
- **High-contrast board** for low vision and colour blindness.
- **Feel:** taken pieces break apart, a checkmated king topples, and each has its own sound, with the music dipping under it. Calm CC0 lofi plays in every mode, with mute buttons and a dark mode switch in the header.
- **Puzzles tab.** 480 puzzles from the Lichess puzzle database, 40 per 200 rating points from 400 to 2800, mixed by idea (fork, pin, skewer, back-rank mate and so on). A wrong move is answered by the computer and both moves are explained. Any solution can be walked through one step at a time. Your puzzle rating goes up and down as you solve.
- **Learn tab.** Ten common openings, each move with the reason it is played, which you can step through and then practise. Or play any moves and see which of 3,865 named openings you are in, and which known moves come next.

- **Roguelite tab.** A run of fifty fights in six chapters: pawns, knights, bishops, rooks, queens, and the King. Each chapter ends in a boss with its own personality and a power for one kind of its pieces, and the board grows from 5 by 5 to 8 by 8. Pieces you lose stay lost. Wins pay coins for pieces, powers (a knight that also steps like a king, a queen that also jumps like a knight) and hearts. Every run earns stars for upgrades that last; stars and upgrades belong to the difficulty they were earned on, so a harder difficulty starts fresh. Shop prices rise each chapter along with what fights pay, and the shop can be skipped. After the King, it keeps going.
  - Five difficulties. Each sets the hearts and how strong the computer gets from level 1 to 50. On Easiest, a computer stand-in for a below-average player (the Beginner level, about 900 on Lichess) won 4 of 40 simulated runs. To repeat it, see `bench/run-sim.ts`.
  - Small boards and powers are checked against a second, simple version of the rules written only for the tests.
  - Your run saves itself after every move, and Save and quit takes you back to the roguelite's home, where Continue picks it up. Losing a run also takes you there, with what it earned, your lasting upgrades and a table of stats.
  - Each boss, and each chapter's ordinary fights, has its own turning 3D pixel sprite (sculpted as voxels and rendered from 16 angles by `tools/boss-sprites.py`), name, personality, power, entrance on the board and coloured army, and the pieces change set with every chapter: lacquer, porcelain, stone, gilt, then obsidian and gold. Pieces with a power wear a small badge.
  - Music: CC0 tracks from OpenGameArt, all credited on the game's Credits page. The nine fights of each chapter each get a different calm lofi track, bosses get faster, harder ones, and the home and shop screens play chiptunes by Juhani Junkala. Music and sounds can be muted on every screen.
  - With an account, the run in progress, the stars, the upgrades and the stats all follow you to any device.

### Credits

The game was designed and made by Jaideep K ([JDKAL04](https://github.com/JDKAL04)). The Credits page in the game lists the music, data, fonts and tools it uses.

### Data

Both are from Lichess and free to use (CC0): the [puzzle database](https://database.lichess.org/#puzzles) and the [opening names](https://github.com/lichess-org/chess-openings). `tools/pick-puzzles.py` picks the practice puzzles from the full puzzle file. The lesson texts and the move explanations were written for this game.

## How the computer thinks

It looks one half-move deeper at a time until its time is up. Most of the work goes into not looking: moves that can't change the result are skipped (alpha-beta), positions it has seen are remembered, unlikely moves are searched less deeply, and exchanges are always played to the end before the position is scored. The score counts pieces, their squares and freedom, pawn structure and king safety. The weaker levels look less far ahead, and sometimes pick a move that is only nearly the best.

It runs in a Web Worker, so the board never freezes.

| File | Does |
|---|---|
| `src/engine/position.ts` | Board, moves, end of the game |
| `src/engine/evaluate.ts` | How good a position is |
| `src/engine/search.ts` | Looking ahead |
| `src/engine/notation.ts` | Written moves and PGN |
| `src/engine/player.ts` | Strengths and personalities |
| `src/engine/puzzles.ts` | Finding puzzles in a finished game |
| `src/engine/explain.ts` | What a move does, in a sentence |
| `src/learn/` | Opening lessons and the opening list |
| `src/run/` | The roguelite: levels, bosses, shop, upgrades, and its screens |
| `src/saves.ts`, `src/cloud.ts` | Saved games, in the browser and in an account |

## Accounts (optional)

Players sign up with a username and a password, and nothing else: no email, so also no password reset. Their games and roguelite progress then follow them to any device.

It runs on a free [Supabase](https://supabase.com) project. Run `supabase/schema.sql` in its SQL editor, and copy `.env.example` to `.env` with the project's address and publishable key. Accounts are made by `api/signup.ts`, a Vercel function that needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; it gives each account a placeholder email that is never used, and allows five sign-ups an hour from one address. The database itself makes sure players reach only their own games, progress and username, and the tests check that on a real Postgres. Without Supabase, everything else works the same.

## Licence

[MIT](LICENSE). The font is Bricolage Grotesque, under the SIL Open Font License.
