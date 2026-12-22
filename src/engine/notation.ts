/** Moves the way players write them (Nf3, exd5, O-O, e8=Q#), and whole games as PGN. */
import { PAWN, Position, WHITE, fileOf, from, isCastle, isEnPassant, kindOf, promotionOf, squareName, to, type Move } from './position.ts';

const LETTER = '  NBRQK';

/** Call this before the move is made. */
export function san(position: Position, move: Move): string {
  const start = from(move);
  const end = to(move);
  const kind = kindOf(position.board[start]);
  let text: string;
  if (isCastle(move)) text = end > start ? 'O-O' : 'O-O-O';
  else {
    const takes = position.board[end] || isEnPassant(move) ? 'x' : '';
    let who = LETTER[kind].trim();
    if (kind === PAWN) who = takes ? squareName(start)[0] : '';
    else {
      const others = position.moves().filter((m) => to(m) === end && from(m) !== start && position.board[from(m)] === position.board[start]);
      if (others.length) {
        const sameFile = others.some((m) => fileOf(from(m)) === fileOf(start));
        const sameRank = others.some((m) => squareName(from(m))[1] === squareName(start)[1]);
        who += !sameFile ? squareName(start)[0] : !sameRank ? squareName(start)[1] : squareName(start);
      }
    }
    text = who + takes + squareName(end) + (promotionOf(move) ? '=' + LETTER[promotionOf(move)] : '');
  }
  position.make(move);
  const check = position.inCheck();
  const over = check && !position.moves().length;
  position.unmake();
  return text + (over ? '#' : check ? '+' : '');
}

/** The move that this text means here, or undefined. */
export function moveFrom(position: Position, text: string): Move | undefined {
  const clean = text.replace(/[+#!?]+$/, '');
  const target = clean.match(/[a-h][1-8](?=(=[NBRQ])?$)/)?.[0]; // only moves to that square can match; none for castling
  return position.moves().find((move) => (!target || squareName(to(move)) === target) && san(position, move).replace(/[+#]$/, '') === clean);
}

/** Play a list of written moves from the start. Returns null if one of them is not possible. */
export function replay(moves: string[]): Position | null {
  const position = new Position();
  for (const text of moves) {
    const move = moveFrom(position, text);
    if (move === undefined) return null;
    position.make(move);
  }
  return position;
}

export function pgn(moves: string[], tags: { white: string; black: string; date: Date; result: string }): string {
  const day = `${tags.date.getFullYear()}.${String(tags.date.getMonth() + 1).padStart(2, '0')}.${String(tags.date.getDate()).padStart(2, '0')}`;
  const header = Object.entries({ Event: 'Casual game', Site: '?', Date: day, Round: '-', White: tags.white, Black: tags.black, Result: tags.result })
    .map(([name, value]) => `[${name} "${value.replace(/["\\]/g, '\\$&')}"]`);
  const words = moves.flatMap((move, i) => (i % 2 === WHITE ? [`${i / 2 + 1}.`, move] : [move]));
  const lines: string[] = [];
  for (const word of [...words, tags.result]) {
    if (lines.length && lines.at(-1)!.length + word.length < 80) lines[lines.length - 1] += ' ' + word;
    else lines.push(word);
  }
  return `${header.join('\n')}\n\n${lines.join('\n')}\n`;
}
