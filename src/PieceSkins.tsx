/**
 * Shading for the roguelike's piece sets, defined once and referred to from CSS (style.css, "Piece sets"). The run
 * changes set with each chapter, and every boss's army has its own colour.
 */
const SETS: [id: string, top: string, bottom: string][] = [
  ['lacquer-w', '#fff6ea', '#f2c08f'], ['lacquer-b', '#1d4e55', '#071c20'],
  ['porcelain-w', '#ffffff', '#cfe0f2'], ['porcelain-b', '#34407a', '#101533'],
  ['stone-w', '#eceae4', '#a9a59b'], ['stone-b', '#5a5d63', '#1e2024'],
  ['gilt-w', '#fff4d6', '#e3b553'], ['gilt-b', '#4a2140', '#160812'],
  ['gold-w', '#fff0b8', '#d49a22'], ['obsidian-b', '#2c2630', '#050406'],
  ['boss-rank', '#c4513a', '#5a1a10'], ['boss-stable', '#3f7a4a', '#0f2a16'],
  ['boss-fianchetto', '#3d66c4', '#0f1f4a'], ['boss-castellan', '#7d7a74', '#2a2826'],
  ['boss-amazon', '#a8458f', '#3a0d32'], ['boss-walking', '#2a2226', '#000000'],
];

export function PieceSkins() {
  return (
    <svg className="skins" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {SETS.map(([id, top, bottom]) => (
          <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={top} />
            <stop offset="1" stopColor={bottom} />
          </linearGradient>
        ))}
      </defs>
    </svg>
  );
}
