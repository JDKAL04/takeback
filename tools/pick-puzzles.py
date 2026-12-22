"""Picks practice puzzles from the Lichess puzzle database (CC0, database.lichess.org).

Usage: python tools/pick-puzzles.py lichess_db_puzzle.csv.zst > src/data/puzzles.json
Needs the zstandard package. Same file in, same puzzles out.
"""
import csv, io, json, sys
import zstandard

BANDS = range(400, 2800, 200)        # 400-599, 600-799, ... 2600-2799
PER_BAND = 40
PER_MOTIF = 4                        # so that one band is not all forks
# The idea each puzzle teaches, most specific first. A puzzle counts under the first one it has.
MOTIFS = ['smotheredMate', 'backRankMate', 'doubleCheck', 'fork', 'pin', 'skewer', 'discoveredAttack', 'deflection',
          'attraction', 'interference', 'clearance', 'xRayAttack', 'capturingDefender', 'intermezzo', 'trappedPiece',
          'hangingPiece', 'promotion', 'zugzwang', 'quietMove', 'defensiveMove', 'sacrifice', 'mateIn1', 'mateIn2', 'mateIn3']

picked = {band: [] for band in BANDS}
per_motif = {}
with open(sys.argv[1], 'rb') as raw:
    text = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(raw), encoding='utf-8')
    for row in csv.DictReader(text):
        rating = int(row['Rating'])
        band = 400 + (rating - 400) // 200 * 200
        if band not in picked or len(picked[band]) >= PER_BAND:
            continue
        if int(row['Popularity']) < 90 or int(row['NbPlays']) < 1000 or int(row['RatingDeviation']) > 80:
            continue
        themes = row['Themes'].split()
        motif = next((m for m in MOTIFS if m in themes), None)
        if motif is None or per_motif.get((band, motif), 0) >= PER_MOTIF:
            continue
        per_motif[(band, motif)] = per_motif.get((band, motif), 0) + 1
        picked[band].append([row['PuzzleId'], row['FEN'], row['Moves'], rating, motif])
        if all(len(p) >= PER_BAND for p in picked.values()):
            break

out = [p for band in BANDS for p in picked[band]]
print(json.dumps(out, separators=(',', ':')))
print({b: len(p) for b, p in picked.items()}, file=sys.stderr)
