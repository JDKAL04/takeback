/** The piece set, drawn for this game. Every piece stands on the same foot, in a box of 100 by 100. */
import { memo } from 'react';
import { kindOf, sideOf, WHITE } from './engine/position.ts';

const FOOT = 'M22 90h56v-9l-7-7H29l-7 7z';
const BODY = [
  '',
  // pawn
  'M50 26a14 14 0 0 1 8.500 25.100L66 74H34l7.500-22.900A14 14 0 0 1 50 26z',
  // knight
  'M33 74c0-13 11-18 13-28l-13 7-9-1-4-9 15-18 3-13 9 8c19 2 31 17 31 36 0 7-2 13-4 18z',
  // bishop
  'M50 12a6 6 0 0 1 4.500 10C66 30 70 39 66 49c-1 3-4 5-7 7l5 18H36l5-18c-3-2-6-4-7-7-4-10 0-19 11.500-27A6 6 0 0 1 50 12z',
  // rook
  'M27 18h11v8h7v-8h10v8h7v-8h11v20l-8 6 3 30H32l3-30-8-6z',
  // queen
  'M50 12a6 6 0 0 1 3 11.200L61 42l11-14a5.500 5.500 0 1 1 6.500 2L69 74H31L21.500 30a5.500 5.500 0 1 1 6.500-2l11 14 8-18.800A6 6 0 0 1 50 12z',
  // king
  'M46 6h8v7h7v8h-7v8c17-3 27 5 23 18-2 7-7 12-10 27H33c-3-15-8-20-10-27-4-13 6-21 23-18v-8h-7v-8h7z',
];
const DETAIL = ['', '', 'M41 33.500h.01', 'M50 32v13M44 38.500h12', 'M37 44h26', 'M34 64h32', 'M36 62h28'];

export const PIECE_NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
export const pieceName = (piece: number) => `${sideOf(piece) === WHITE ? 'white' : 'black'} ${PIECE_NAMES[kindOf(piece)]}`;

export const Piece = memo(function Piece({ piece }: { piece: number }) {
  const kind = kindOf(piece);
  return (
    <svg className={`piece ${sideOf(piece) === WHITE ? 'white' : 'black'}`} viewBox="0 0 100 100" aria-hidden="true">
      <path className="shape" d={`${BODY[kind]} ${FOOT}`} />
      {DETAIL[kind] && <path className={kind === 2 ? 'detail eye' : 'detail'} d={DETAIL[kind]} />}
    </svg>
  );
});
