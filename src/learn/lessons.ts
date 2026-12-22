/** Common openings, each move with the reason it is played. Written for this game. */
import { BLACK, WHITE, type Side } from '../engine/position.ts';

export interface Lesson {
  name: string;
  /** Who the learner plays when practising. */
  side: Side;
  about: string;
  steps: [move: string, why: string][];
}

export const PRINCIPLES = [
  'Put pawns and pieces where they reach the four middle squares. Pieces in the middle go anywhere quickly.',
  'Bring out knights and bishops before the queen. A queen out early gets chased by smaller pieces, and each chase is a move lost.',
  'Castle early. The king is safer in a corner, and the rook joins the game.',
  'Move each piece once before moving one twice, unless you win something or have to.',
  'When every minor piece is out and you have castled, your rooks see each other. That is the end of the opening.',
];

export const LESSONS: Lesson[] = [
  {
    name: 'Italian Game', side: WHITE,
    about: 'White aims a bishop at f7, the square only the black king defends, and builds a centre with c3 and d4.',
    steps: [
      ['e4', 'Takes a middle square and opens lines for the queen and the bishop on f1.'],
      ['e5', 'Black takes an equal share of the middle.'],
      ['Nf3', 'A knight comes out and attacks the pawn on e5.'],
      ['Nc6', 'Black brings out a knight too, and it defends e5.'],
      ['Bc4', 'The bishop aims at f7. Early on, only the black king guards that square.'],
      ['Bc5', 'Black copies the idea and aims at f2.'],
      ['c3', 'Gets ready to play d4 with a pawn behind it, so the centre holds.'],
      ['Nf6', 'Another piece out, and it attacks the pawn on e4.'],
      ['d4', 'White strikes in the middle while Black has not castled yet.'],
    ],
  },
  {
    name: 'Ruy Lopez', side: WHITE,
    about: 'Also called the Spanish. White puts pressure on the knight that defends e5, and plays for a slow, lasting edge.',
    steps: [
      ['e4', 'Takes a middle square and opens lines for the queen and a bishop.'],
      ['e5', 'Black takes an equal share of the middle.'],
      ['Nf3', 'Develops and attacks e5.'],
      ['Nc6', 'Develops and defends e5.'],
      ['Bb5', 'Attacks the knight that is defending e5. White does not win the pawn yet, but the pressure stays.'],
      ['a6', 'Black asks the bishop what it wants.'],
      ['Ba4', 'The bishop keeps its aim at the knight instead of trading it.'],
      ['Nf6', 'Develops and attacks e4.'],
      ['O-O', 'White castles and leaves e4 hanging on purpose: if the knight takes it, a rook on e1 hits back along the open file.'],
      ['Be7', 'Black gets ready to castle too.'],
    ],
  },
  {
    name: 'Queen\'s Gambit', side: WHITE,
    about: 'White offers a side pawn to pull Black\'s d-pawn away from the middle.',
    steps: [
      ['d4', 'Takes a middle square. The queen already guards it.'],
      ['d5', 'Black stops White from playing e4 easily.'],
      ['c4', 'The gambit: White offers this pawn so that Black\'s pawn leaves the middle if it takes.'],
      ['e6', 'Black declines and keeps d5 guarded. The cost: the bishop on c8 is now shut in behind its pawns.'],
      ['Nc3', 'Adds a second attacker on d5.'],
      ['Nf6', 'Adds a second defender of d5.'],
      ['Bg5', 'Pins the knight: if it moves, the queen behind it is exposed. So d5 has one defender less in practice.'],
      ['Be7', 'Black breaks the pin and gets ready to castle.'],
    ],
  },
  {
    name: 'London System', side: WHITE,
    about: 'The same set-up against almost anything, so there is little to memorise. Popular with club players.',
    steps: [
      ['d4', 'Takes a middle square.'],
      ['d5', 'Black takes an equal share.'],
      ['Bf4', 'The bishop comes out before e3, because after e3 it would be stuck behind its own pawn.'],
      ['Nf6', 'Black develops.'],
      ['e3', 'Backs up d4 and opens the way for the other bishop.'],
      ['e6', 'Black does the same.'],
      ['Nf3', 'Develops and guards e5.'],
      ['c5', 'Black attacks d4 from the side.'],
      ['c3', 'Keeps d4 safe with another pawn. White\'s pawns now form a solid triangle.'],
    ],
  },
  {
    name: 'English Opening', side: WHITE,
    about: 'White fights for the middle from the side, and often plays it like a Sicilian with an extra move.',
    steps: [
      ['c4', 'Controls d5 from the side without putting a pawn in the middle yet.'],
      ['e5', 'Black takes the middle directly.'],
      ['Nc3', 'Adds control of d5.'],
      ['Nf6', 'Black develops and also eyes d5.'],
      ['g3', 'Makes room for the bishop on g2.'],
      ['d5', 'Black takes the middle while it can.'],
      ['cxd5', 'Trades a side pawn for a middle pawn.'],
      ['Nxd5', 'Black takes back with the knight.'],
      ['Bg2', 'The bishop on the long diagonal hits the knight on d5, and the queenside behind it.'],
    ],
  },
  {
    name: 'Sicilian Defence', side: BLACK,
    about: 'The most popular answer to e4. Black fights for the middle from the side and accepts an unbalanced game.',
    steps: [
      ['e4', 'White takes a middle square.'],
      ['c5', 'Black controls d4 from the side and keeps the e-pawn for later.'],
      ['Nf3', 'White develops and prepares d4.'],
      ['d6', 'Opens a line for the bishop and keeps the knight out of e5.'],
      ['d4', 'White opens the middle.'],
      ['cxd4', 'Black trades a side pawn for a middle pawn. That is the point of the Sicilian.'],
      ['Nxd4', 'White takes back and has a strong knight in the middle.'],
      ['Nf6', 'Develops and attacks e4, so White must spend a move on it.'],
      ['Nc3', 'Defends e4 and develops.'],
      ['a6', 'Keeps White\'s pieces out of b5 and keeps every plan open. This is the Najdorf.'],
    ],
  },
  {
    name: 'French Defence', side: BLACK,
    about: 'Black lets White have space, then attacks the base of White\'s pawn chain.',
    steps: [
      ['e4', 'White takes a middle square.'],
      ['e6', 'Gets ready to play d5 with a pawn behind it.'],
      ['d4', 'White takes the other middle square.'],
      ['d5', 'Black challenges e4.'],
      ['Nc3', 'White defends e4.'],
      ['Nf6', 'Attacks e4 a second time.'],
      ['e5', 'White pushes past, gains space and chases the knight.'],
      ['Nfd7', 'The knight steps back, ready to hit e5 later.'],
      ['f4', 'Supports the pawn on e5.'],
      ['c5', 'The French plan: attack the pawn chain at its base, d4.'],
    ],
  },
  {
    name: 'Caro-Kann Defence', side: BLACK,
    about: 'Like the French, Black plays d5 with support, but the light-squared bishop gets out first.',
    steps: [
      ['e4', 'White takes a middle square.'],
      ['c6', 'Gets ready for d5. Unlike e6, it leaves the bishop on c8 free.'],
      ['d4', 'White takes the other middle square.'],
      ['d5', 'Black challenges e4.'],
      ['Nc3', 'White defends e4.'],
      ['dxe4', 'Black takes, so the pawn chain question is settled at once.'],
      ['Nxe4', 'White takes back.'],
      ['Bf5', 'The bishop comes out before e6, and it attacks the knight.'],
      ['Ng3', 'The knight moves away and attacks the bishop.'],
      ['Bg6', 'The bishop keeps its long diagonal.'],
    ],
  },
  {
    name: 'Scandinavian Defence', side: BLACK,
    about: 'Black hits e4 at once. Easy to learn, and the queen comes out early in a way that holds up.',
    steps: [
      ['e4', 'White takes a middle square.'],
      ['d5', 'Black attacks it at once.'],
      ['exd5', 'White takes.'],
      ['Qxd5', 'Black takes back with the queen, breaking the usual rule.'],
      ['Nc3', 'White develops and attacks the queen: a free move for White.'],
      ['Qa5', 'A safe square, out of the way, still watching the knight on c3.'],
      ['d4', 'White takes the middle.'],
      ['Nf6', 'Black develops.'],
      ['Nf3', 'White develops.'],
      ['c6', 'Gives the queen a way back to c7, and keeps White\'s pieces off b5 and d5.'],
    ],
  },
  {
    name: 'King\'s Indian Defence', side: BLACK,
    about: 'Black lets White build a big centre, then attacks it. A fighting choice against d4.',
    steps: [
      ['d4', 'White takes a middle square.'],
      ['Nf6', 'Keeps White from playing e4 for now.'],
      ['c4', 'White adds control of d5.'],
      ['g6', 'Makes room for the bishop on g7.'],
      ['Nc3', 'White gets ready for e4.'],
      ['Bg7', 'The bishop on the long diagonal aims at the middle and beyond.'],
      ['e4', 'White builds a big centre.'],
      ['d6', 'Black lets it happen and keeps e5 in reserve.'],
      ['Nf3', 'White develops.'],
      ['O-O', 'Black castles first, then fights.'],
      ['Be2', 'White develops and gets ready to castle.'],
      ['e5', 'Now Black strikes the centre.'],
    ],
  },
];
