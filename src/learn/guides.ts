/** "How to play" guides: short steps, each with a position to try on the board. Written for this game. */
export interface Step {
  text: string;
  /** The position to show. The side to move can move, so the learner can try it. */
  fen: string;
}
export interface Guide { name: string; about: string; steps: Step[] }

export const GUIDES: Guide[] = [
  {
    name: 'The board and the goal',
    about: 'What you are trying to do, and how a game starts.',
    steps: [
      { text: 'Chess is played on 8 by 8 squares. Each player starts with 16 pieces: a king, a queen, two rooks, two bishops, two knights and eight pawns. Turn the board so the bottom-right square is a light one.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' },
      { text: 'White moves first, then the players take turns, one move each. You can never pass. Try a first move: click a white pawn or knight to see where it can go.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' },
      { text: 'The goal is checkmate: attack the other king so that it has no way out. You never actually take the king. The game ends the moment it is trapped.', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1' },
    ],
  },
  {
    name: 'How the pieces move',
    about: 'Each piece, one at a time, on an empty board.',
    steps: [
      { text: 'The king steps one square in any direction. It may never step onto a square the other side attacks. Click it.', fen: '7k/8/8/8/3K4/8/8/8 w - - 0 1' },
      { text: 'The rook goes any distance in a straight line, up, down or sideways, until something is in the way.', fen: '7k/8/8/8/3R4/8/8/K7 w - - 0 1' },
      { text: 'The bishop goes any distance on the diagonal. A bishop on a light square stays on light squares all game.', fen: '7k/8/8/8/3B4/8/8/K7 w - - 0 1' },
      { text: 'The queen moves like a rook and a bishop together. It is the strongest piece.', fen: '7k/8/8/8/3Q4/8/8/K7 w - - 0 1' },
      { text: 'The knight jumps in an L: two squares one way, then one square to the side. It is the only piece that jumps over others, even when it is boxed in like here.', fen: '7k/8/8/2ppp3/2pNp3/2ppp3/8/K7 w - - 0 1' },
      { text: 'The pawn steps straight forward, one square, or two on its very first move. It takes on the diagonal, one square forward. It never goes back. Try both a step and a capture.', fen: '7k/8/8/8/8/3p4/4P3/K7 w - - 0 1' },
      { text: 'Taking a piece means moving onto its square. The taken piece leaves the board. You can take only the other side\'s pieces.', fen: '7k/8/8/3n4/8/8/3R4/K7 w - - 0 1' },
    ],
  },
  {
    name: 'Check, checkmate and stalemate',
    about: 'How a game is won, and how it can end in a draw.',
    steps: [
      { text: 'A king that is attacked is in check. The side in check must end it at once: move the king, put a piece in the way, or take the attacker. Black is in check from the rook. Get the king out.', fen: '4k3/8/8/8/8/8/8/4R1K1 b - - 0 1' },
      { text: 'Checkmate is a check with no way out. Here white can mate in one: the rook goes to the back row, and the black pawns block their own king. Find it.', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1' },
      { text: 'Stalemate: black is not in check, but has no legal move. That is a draw, not a win. Every king square here is covered. Be careful not to do this when you are winning.', fen: 'k7/2Q5/1K6/8/8/8/8/8 b - - 0 1' },
      { text: 'A game is also a draw when the same position comes up three times, when 50 moves pass on each side with no capture and no pawn move, or when neither side has enough pieces left to mate.', fen: '8/8/4k3/8/8/3K4/8/8 w - - 0 1' },
    ],
  },
  {
    name: 'Three special moves',
    about: 'Castling, taking en passant, and a pawn turning into a queen.',
    steps: [
      { text: 'Castling moves the king two squares towards a rook, and the rook jumps over to the king\'s other side. It is allowed if neither has moved, nothing is between them, and the king is not in check and does not pass through an attacked square. Click the king.', fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1' },
      { text: 'En passant: black\'s pawn just stepped two squares and landed beside yours. Right now, and only now, your pawn may take it as if it had stepped one. Take it on d6.', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2' },
      { text: 'Promotion: a pawn that reaches the far row becomes a queen, rook, bishop or knight, whichever you choose. Almost always a queen. Push the pawn.', fen: '4k3/1P6/8/8/8/8/8/4K3 w - - 0 1' },
    ],
  },
  {
    name: 'What the pieces are worth',
    about: 'A rough count to tell a good trade from a bad one.',
    steps: [
      { text: 'Players count a pawn as 1, a knight or a bishop as 3, a rook as 5 and a queen as 9. The king can\'t be traded, so it has no number. Giving a knight for a pawn loses 2; giving a knight for a rook wins 2.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' },
      { text: 'Before you take, look at what takes back. Here the rook can take the knight, but the pawn takes the rook back: you give 5 for 3. Count first.', fen: '7k/8/2p5/3n4/8/8/3R4/K7 w - - 0 1' },
      { text: 'A piece with nothing guarding it is loose. Loose pieces are what most games are lost by. After each move, check what your opponent\'s last move attacks.', fen: '7k/8/8/3n4/8/8/3R4/K7 w - - 0 1' },
    ],
  },
  {
    name: 'Simple tricks to look for',
    about: 'Forks, pins and skewers, the patterns that win material.',
    steps: [
      { text: 'A fork attacks two things at once. The knight can jump to c7, giving check and hitting the queen. Black must save the king, and the queen falls. Find it.', fen: 'q3k3/8/8/1N6/8/8/8/4K3 w - - 0 1' },
      { text: 'A pin: the black knight is stuck. If it moved, the bishop would attack the king behind it, and that is not allowed. Black to move: try the knight.', fen: '4k3/3n4/8/8/B7/8/8/4K3 b - - 0 1' },
      { text: 'A skewer is a pin the other way round: the valuable piece is in front. Rook to f7 gives check, the king must move, and the queen behind it is lost.', fen: '8/4R3/p4kpp/3B4/5q2/8/5P1P/6K1 w - - 0 1' },
      { text: 'The Puzzles tab has hundreds of positions like these, sorted by how hard they are.', fen: '8/4R3/p4kpp/3B4/5q2/8/5P1P/6K1 w - - 0 1' },
    ],
  },
  {
    name: 'Mating with king and queen',
    about: 'The first ending every player learns. Here you move both sides.',
    steps: [
      { text: 'With a king and a queen against a lone king, you can always win. Use the queen to shrink the box the king can move in. Stay a knight\'s jump away from it, so you never stalemate.', fen: '8/8/3k4/8/8/8/8/Q3K3 w - - 0 1' },
      { text: 'Once the king is on the edge, bring your own king up. The queen alone can\'t mate: it needs the king to guard the mating square.', fen: '3k4/8/2Q5/8/8/8/8/4K3 w - - 0 1' },
      { text: 'Now the kings face each other with one square between them. The queen goes to the edge, guarded by the king: checkmate. Find it.', fen: '3k4/8/3K4/8/8/8/8/7Q w - - 0 1' },
    ],
  },
  {
    name: 'Reading moves',
    about: 'How moves are written, as in the move lists in this game.',
    steps: [
      { text: 'Every square has a name: a letter for the column, a to h from white\'s left, and a number for the row, 1 to 8 from white\'s side. White\'s king starts on e1.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' },
      { text: 'A move is the piece\'s letter and the square it goes to: K king, Q queen, R rook, B bishop, N knight. Pawns have no letter. Nf3 is a knight to f3, e4 is a pawn to e4.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' },
      { text: 'An x means a capture (Bxc6), + means check, # means checkmate, = shows what a pawn became (e8=Q), and O-O and O-O-O are castling on the short and the long side.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' },
    ],
  },
];
