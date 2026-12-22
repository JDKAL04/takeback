import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { BISHOP, KNIGHT, QUEEN, ROOK, WHITE, fileOf, from, isEnPassant, kindOf, promotionOf, rankOf, sideOf, square, squareName, to, type Move, type Position, type Side } from './engine/position.ts';
import { Piece, PIECE_NAMES, pieceName } from './pieces.tsx';
import { play as playSound } from './run/sound.ts';

interface Props {
  position: Position;
  /** The side at the bottom. */
  view: Side;
  lastMove?: Move;
  /** Moves that can be played now. Empty when it is not the person's turn. */
  moves: Move[];
  onMove: (move: Move) => void;
}

export function Board({ position, view, lastMove, moves, onMove }: Props) {
  const [selected, setSelected] = useState(-1);
  const [focus, setFocus] = useState(square(4, 1));
  const [choice, setChoice] = useState<Move[]>([]);
  const [dragging, setDragging] = useState(-1);
  const dropped = useRef(false); // the piece was put down by hand, so it should not slide there again
  const ghost = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);

  const targets = useMemo(() => new Set(moves.filter((m) => from(m) === selected).map(to)), [moves, selected]);
  const checked = position.inCheck() ? position.kings[position.turn] : -1;
  const { size } = position;
  const mated = useMemo(() => checked >= 0 && position.moves().length === 0, [position, checked]);
  // The piece the last move took, so it can break apart on its square instead of just vanishing.
  const undo = position.past.at(-1);
  const taken = lastMove !== undefined && undo?.move === lastMove && undo.captured
    ? { piece: undo.captured, sq: isEnPassant(lastMove) ? to(lastMove) + (sideOf(undo.captured) === WHITE ? 16 : -16) : to(lastMove) }
    : null;

  // A sound for each new move on the board: what it did. Not for the position the board opens on.
  const heard = useRef(position.past.length);
  useEffect(() => {
    if (position.past.length === heard.current) return;
    const forward = position.past.length > heard.current;
    heard.current = position.past.length;
    if (!forward || lastMove === undefined) return;
    playSound(mated ? 'mate' : checked >= 0 ? 'check' : taken ? 'capture' : 'move');
  }, [position, lastMove, mated, checked, taken]);

  useEffect(() => {
    setSelected(-1);
    setChoice([]);
    setDragging(-1);
  }, [moves]);

  const play = (start: number, end: number) => {
    const options = moves.filter((m) => from(m) === start && to(m) === end);
    if (options.length > 1) setChoice(options);
    else if (options.length) onMove(options[0]);
    return options.length > 0;
  };

  const press = (sq: number) => {
    dropped.current = false;
    setChoice([]);
    if (selected >= 0 && selected !== sq && play(selected, sq)) return;
    const mine = moves.some((m) => from(m) === sq) || (position.board[sq] && sideOf(position.board[sq]) === position.turn && moves.length);
    setSelected(mine && selected !== sq ? sq : -1);
  };

  const moveGhost = (x: number, y: number) => {
    if (ghost.current) ghost.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -60%)`;
  };

  const pickUp = (event: PointerEvent, sq: number) => {
    if (event.button !== 0 || !moves.some((m) => from(m) === sq)) return;
    const { clientX: x, clientY: y } = event;
    const already = selected === sq;
    let lifted = false;
    const move = (e: globalThis.PointerEvent) => {
      if (!lifted && Math.hypot(e.clientX - x, e.clientY - y) < 6) return;
      if (!lifted) {
        lifted = true;
        setSelected(sq);
        setDragging(sq);
      }
      moveGhost(e.clientX, e.clientY);
    };
    const stop = (e: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      setDragging(-1);
      if (!lifted) return;
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-square]');
      dropped.current = true;
      if (e.type === 'pointerup' && target && play(sq, Number(target.dataset.square))) return;
      dropped.current = false;
      setSelected(already ? -1 : sq);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  const walk = (event: KeyboardEvent) => {
    const way = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
    if (event.key === 'Escape') {
      setSelected(-1);
      setChoice([]);
    }
    if (!way) return;
    event.preventDefault();
    const turn = view === WHITE ? 1 : -1;
    const clamp = (n: number) => Math.max(0, Math.min(size - 1, n));
    const next = square(clamp(fileOf(focus) + way[0] * turn), clamp(rankOf(focus) + way[1] * turn));
    setFocus(next);
    grid.current?.querySelector<HTMLElement>(`[data-square="${next}"]`)?.focus();
  };

  const upward = Array.from({ length: size }, (_, i) => i);
  const order = view === WHITE ? [...upward].reverse() : upward;
  const files = [...order].reverse();
  const slide = lastMove && !dropped.current ? {
    '--dx': (fileOf(from(lastMove)) - fileOf(to(lastMove))) * (view === WHITE ? 1 : -1),
    '--dy': (rankOf(to(lastMove)) - rankOf(from(lastMove))) * (view === WHITE ? 1 : -1),
  } as CSSProperties : undefined;

  return (
    <div className="board" ref={grid} role="group" aria-label="Chess board" onKeyDown={walk} style={size === 8 ? undefined : { '--size': size } as CSSProperties}>
      {order.map((rank, row) => files.map((file, column) => {
        const sq = square(file, rank);
        const piece = position.board[sq];
        const arrived = lastMove !== undefined && to(lastMove) === sq;
        const state = [
          (file + rank) % 2 ? 'light' : 'dark',
          sq === selected && 'selected',
          targets.has(sq) && (piece ? 'takes' : 'target'),
          lastMove !== undefined && (from(lastMove) === sq || arrived) && 'last',
          sq === checked && (mated ? 'check mated' : 'check'),
          sq === dragging && 'lifted',
        ].filter(Boolean).join(' ');
        const label = [squareName(sq), piece ? pieceName(piece) : 'empty', piece && position.powers[sideOf(piece)] & (1 << kindOf(piece)) && 'with a power', sq === selected && 'selected', targets.has(sq) && 'can move here', sq === checked && 'in check'].filter(Boolean).join(', ');
        return (
          <button
            key={sq} type="button" className={`square ${state}`} data-square={sq} aria-label={label} tabIndex={sq === focus ? 0 : -1}
            style={{ '--n': row + column, '--r': row, '--c': column, gridRow: row + 1, gridColumn: column + 1 } as CSSProperties}
            onFocus={() => setFocus(sq)} onClick={() => press(sq)} onPointerDown={(e) => pickUp(e, sq)}
          >
            {taken?.sq === sq && <span key={`taken-${position.past.length}`} className="taken" aria-hidden="true"><Piece piece={taken.piece} /></span>}
            {piece > 0 && (
              <span key={arrived ? `${lastMove}-${position.past.length}` : 'still'} className={arrived && slide ? 'holder slides' : 'holder'} style={arrived ? slide : undefined}>
                <Piece piece={piece} />
                {position.powers[sideOf(piece)] & (1 << kindOf(piece)) ? <span className="power-badge" aria-hidden="true" /> : null}
              </span>
            )}
          </button>
        );
      }))}
      {/* Coordinates sit over the squares, not inside them, so each square's spoken name is just its name. */}
      {order.map((rank, row) => (
        <span key={`r${rank}`} className={`coord rank ${(files[0] + rank) % 2 ? 'on-light' : 'on-dark'}`} aria-hidden="true" style={{ gridRow: row + 1, gridColumn: 1 }}>{rank + 1}</span>
      ))}
      {files.map((file, column) => (
        <span key={`f${file}`} className={`coord file ${(file + order[size - 1]) % 2 ? 'on-light' : 'on-dark'}`} aria-hidden="true" style={{ gridRow: size, gridColumn: column + 1 }}>{'abcdefgh'[file]}</span>
      ))}
      {dragging >= 0 && <div className="ghost" ref={ghost}><Piece piece={position.board[dragging]} /></div>}
      {choice.length > 0 && (
        <div className="promote" role="dialog" aria-label="What should the pawn become?">
          <p>Your pawn becomes a</p>
          {[QUEEN, KNIGHT, ROOK, BISHOP].map((kind, i) => (
            <button key={kind} type="button" autoFocus={i === 0} aria-label={PIECE_NAMES[kind]}
              onClick={() => onMove(choice.find((m) => promotionOf(m) === kind)!)}>
              <Piece piece={kind + position.turn * 8} />
              {PIECE_NAMES[kind]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

