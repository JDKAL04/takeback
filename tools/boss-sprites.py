"""
Builds a turning 3D sprite for each roguelike boss, and a plainer one for each chapter's ordinary fights, with the sprite-stacking method: each boss is sculpted as a voxel
model, shaded, then drawn from 16 angles slice by slice (bottom to top, squashed for the camera's tilt, lifted one
pixel per slice), outlined once, and saved as one strip of frames that the page plays with CSS.

Usage: python tools/boss-sprites.py <path to the sprite-stacking skill's scripts folder> [preview.png]
Writes public/sprites/<boss id>.png and public/sprites/<piece>.png. Needs Pillow and NumPy.
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, sys.argv[1])
from articulate import VoxelVolume  # noqa: E402

W = L = 34          # footprint, in art pixels
H = 52              # slices
FRAMES = 16
SQUASH = 0.75       # camera tilt
FRAME_W, FRAME_H = 52, 96
OUT = Path(__file__).resolve().parent.parent / 'public' / 'sprites'
C = (W - 1) * 0.5   # turning centre, symmetric so the model does not wobble


def rgb(hexcode):
    return tuple(int(hexcode[i:i + 2], 16) for i in (1, 3, 5))


def turned(profile, v, col, z0=0):
    """A round body: profile gives the radius at each height."""
    for i, r in enumerate(profile):
        if r > 0:
            v.cyl_z(C, C, r, z0 + i, z0 + i, col)


def base(v, col, trim):
    v.cyl_z(C, C, 15, 0, 2, col)
    v.cyl_z(C, C, 13, 3, 3, trim)
    v.cyl_z(C, C, 12, 4, 5, col)


def rank_and_file():
    v = VoxelVolume(W, L, H)
    red, cream, dark = rgb('#c4513a'), rgb('#f3d9b8'), rgb('#3a1510')
    base(v, red, cream)
    turned([10, 9, 9, 8, 8, 7, 7, 7, 6, 6, 6, 6, 6, 6], v, red, 6)
    v.cyl_z(C, C, 10, 20, 21, cream)
    v.ellipsoid(C, C, 31, 10, 10, 10, red)
    v.cyl_z(C, C, 11, 33, 34, dark)                   # helmet brim
    v.ellipsoid(C, C, 37, 9, 9, 5, red)               # helmet dome
    v.box(C - 7, C + 7, C + 7, C + 10, 29, 30, dark)  # visor slit, at the front (+y)
    v.box(C - 1, C + 1, C - 1, C + 1, 42, 47, cream)  # plume
    return v


def stable_master():
    v = VoxelVolume(W, L, H)
    green, brass, dark = rgb('#3f7a4a'), rgb('#d9b25a'), rgb('#10251a')
    base(v, green, brass)
    turned([10, 9, 9, 9, 8, 8, 8], v, green, 6)
    v.tapered_limb((C, C - 2, 12), (C, C + 1, 34), 8, 6, green)      # neck
    v.tapered_limb((C, C + 1, 33), (C, C + 12, 26), 6, 4, green)     # head, nose forward
    v.ellipsoid(C, C + 12, 26, 4, 3, 4, green)                       # muzzle
    for side in (-3, 3):
        v.box(C + side - 1, C + side + 1, C - 1, C + 1, 38, 42, green)  # ears
        v.box(C + side * 1.9 - 0.5, C + side * 1.9 + 0.5, C + 6, C + 7, 31, 32, brass, emissive=True)  # eyes
    for z in range(14, 38, 2):
        v.box(C - 1, C + 1, C - 9 + (z - 14) * 0.25, C - 6 + (z - 14) * 0.25, z, z + 1, brass)  # mane down the back
    v.box(C - 2, C + 2, C + 13, C + 15, 23, 24, dark)                 # nostrils
    return v


def fianchetto():
    v = VoxelVolume(W, L, H)
    blue, gold, dark = rgb('#3d66c4'), rgb('#e8c15a'), rgb('#0f1f4a')
    base(v, blue, gold)
    turned([10, 9, 8, 8, 7, 7, 6, 6, 6, 6, 6, 7, 8, 9], v, blue, 6)
    v.cyl_z(C, C, 10, 20, 21, gold)
    v.ellipsoid(C, C, 31, 9, 9, 12, blue)                            # mitre
    for z in range(24, 40):                                          # the bishop's slanted slit
        x = C - 5 + (z - 24) * 0.6
        v.box(x - 0.6, x + 0.6, 0, L - 1, z, z, (0, 0, 0), fill=False)
    v.ellipsoid(C, C, 44, 3, 3, 3, gold, emissive=True)              # orb
    v.cyl_z(C, C, 4, 40, 41, dark)
    return v


def castellan():
    v = VoxelVolume(W, L, H)
    stone, light, dark = rgb('#8a867e'), rgb('#c9c3b6'), rgb('#2a2826')
    base(v, stone, light)
    v.cyl_z(C, C, 11, 6, 33, stone)
    for z in range(8, 33, 3):                                        # brick courses
        v.cyl_z(C, C, 11, z, z, light, r_in=10.4)
    v.cyl_z(C, C, 13, 34, 41, stone)                                 # battlements ring
    v.cyl_z(C, C, 9, 35, 41, (0, 0, 0), fill=False)                  # hollow top
    for k in range(6):                                               # six gaps in the battlements
        a = k * math.pi / 3
        x, y = C + math.cos(a) * 12, C + math.sin(a) * 12
        v.box(x - 1.5, x + 1.5, y - 1.5, y + 1.5, 39, 41, (0, 0, 0), fill=False)
    for z0 in (14, 24):                                              # arrow slits
        v.box(C - 0.6, C + 0.6, C + 9, C + 11, z0, z0 + 4, dark)
        v.box(C + 9, C + 11, C - 0.6, C + 0.6, z0 + 3, z0 + 7, dark)
    v.box(C - 0.5, C + 0.5, C - 0.5, C + 0.5, 35, 50, dark)          # flag pole
    v.box(C + 1, C + 7, C - 0.5, C + 0.5, 45, 49, rgb('#c4513a'))    # banner
    return v


def amazon():
    v = VoxelVolume(W, L, H)
    plum, pink, gold = rgb('#8f3a7a'), rgb('#ffd8f4'), rgb('#e8c15a')
    base(v, plum, gold)
    turned([11, 10, 9, 8, 8, 7, 7, 6, 6, 6, 6, 6, 6, 7, 7, 8, 9, 10], v, plum, 6)
    v.cyl_z(C, C, 11, 24, 25, gold)
    v.cyl_z(C, C, 9, 26, 31, plum)
    for k in range(8):                                               # crown points
        a = k * math.pi / 4
        x, y = C + math.cos(a) * 9, C + math.sin(a) * 9
        v.ellipsoid(x, y, 34, 1.6, 1.6, 3.2, gold)
    v.ellipsoid(C, C, 34, 5, 5, 4, plum)
    v.ellipsoid(C, C, 40, 2.5, 2.5, 2.5, pink, emissive=True)        # orb
    v.box(C - 1.5, C + 1.5, C + 8, C + 10, 27, 30, pink, emissive=True)  # gem at the front
    return v


def walking_king():
    v = VoxelVolume(W, L, H)
    black, gold, ember = rgb('#5a5064'), rgb('#ffd24a'), rgb('#f07050')
    v.tapered_limb((C - 4, C - 3, 0), (C - 3, C, 9), 3, 3.5, black)  # back leg
    v.tapered_limb((C + 4, C + 4, 0), (C + 3, C, 9), 3, 3.5, black)  # front leg, mid-stride
    v.box(C - 7, C - 1, C - 6, C - 1, 0, 1, black)                   # feet
    v.box(C + 1, C + 7, C + 3, C + 8, 0, 1, black)
    turned([11, 11, 10, 9, 9, 8, 8, 8, 8, 8, 8, 9, 10, 11], v, black, 9)
    v.cyl_z(C, C, 12, 23, 24, gold)
    v.ellipsoid(C, C, 30, 9, 9, 6, black)
    v.cyl_z(C, C, 10, 33, 36, gold, r_in=8)                          # crown band, a ring so the head shows inside
    v.box(C - 1, C + 1, C - 1, C + 1, 36, 47, gold)                  # cross upright
    v.box(C - 4, C + 4, C - 1, C + 1, 42, 44, gold)                  # cross bar
    for side in (-3, 3):
        v.box(C + side - 0.6, C + side + 0.6, C + 7, C + 8, 30, 31, ember, emissive=True)  # eyes
    return v


# The ordinary fights of each chapter: plainer pieces in the colours of that chapter's enemy set.
def plain_pawn(body, trim):
    v = VoxelVolume(W, L, H)
    base(v, body, trim)
    turned([10, 9, 9, 8, 8, 7, 7, 6, 6, 6, 6, 6, 6, 6], v, body, 6)
    v.cyl_z(C, C, 9, 20, 21, trim)
    v.ellipsoid(C, C, 30, 9, 9, 9, body)
    return v


def plain_knight(body, trim):
    v = VoxelVolume(W, L, H)
    base(v, body, trim)
    turned([10, 9, 9, 9, 8, 8, 8], v, body, 6)
    v.tapered_limb((C, C - 2, 12), (C, C + 1, 32), 8, 6, body)
    v.tapered_limb((C, C + 1, 31), (C, C + 11, 25), 6, 4, body)
    v.ellipsoid(C, C + 11, 25, 4, 3, 4, body)
    for side in (-3, 3):
        v.box(C + side - 1, C + side + 1, C - 1, C + 1, 36, 40, body)
        v.box(C + side * 1.9 - 0.5, C + side * 1.9 + 0.5, C + 6, C + 7, 29, 30, trim)
    return v


def plain_bishop(body, trim):
    v = VoxelVolume(W, L, H)
    base(v, body, trim)
    turned([10, 9, 8, 8, 7, 7, 6, 6, 6, 6, 6, 7, 8, 9], v, body, 6)
    v.cyl_z(C, C, 10, 20, 21, trim)
    v.ellipsoid(C, C, 30, 8, 8, 10, body)
    for z in range(25, 37):
        x = C - 4 + (z - 25) * 0.6
        v.box(x - 0.6, x + 0.6, 0, L - 1, z, z, (0, 0, 0), fill=False)
    v.ellipsoid(C, C, 41, 2.5, 2.5, 2.5, trim)
    return v


def plain_rook(body, trim):
    v = VoxelVolume(W, L, H)
    base(v, body, trim)
    v.cyl_z(C, C, 10, 6, 30, body)
    v.cyl_z(C, C, 12, 31, 37, body)
    v.cyl_z(C, C, 8, 32, 37, (0, 0, 0), fill=False)
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        x, y = C + math.cos(a) * 11, C + math.sin(a) * 11
        v.box(x - 1.8, x + 1.8, y - 1.8, y + 1.8, 35, 37, (0, 0, 0), fill=False)
    v.cyl_z(C, C, 11, 29, 30, trim)
    return v


def plain_queen(body, trim):
    v = VoxelVolume(W, L, H)
    base(v, body, trim)
    turned([11, 10, 9, 8, 8, 7, 7, 6, 6, 6, 6, 6, 6, 7, 7, 8, 9, 10], v, body, 6)
    v.cyl_z(C, C, 11, 24, 25, trim)
    v.cyl_z(C, C, 9, 26, 30, body)
    for k in range(6):
        a = k * math.pi / 3
        x, y = C + math.cos(a) * 8.5, C + math.sin(a) * 8.5
        v.ellipsoid(x, y, 33, 1.6, 1.6, 2.6, trim)
    v.ellipsoid(C, C, 33, 5, 5, 3.5, body)
    v.ellipsoid(C, C, 38, 2.2, 2.2, 2.2, trim)
    return v


ORDINARY = {
    'pawn': lambda: plain_pawn(rgb('#5a4f78'), rgb('#efe2c8')),
    'knight': lambda: plain_knight(rgb('#2f7680'), rgb('#f2c08f')),
    'bishop': lambda: plain_bishop(rgb('#5566b0'), rgb('#d6e4f5')),
    'rook': lambda: plain_rook(rgb('#7a7e86'), rgb('#ece6da')),
    'queen': lambda: plain_queen(rgb('#8a3a72'), rgb('#e8c15a')),
}

BOSSES = {'rank': rank_and_file, 'stable': stable_master, 'fianchetto': fianchetto,
          'castellan': castellan, 'amazon': amazon, 'walking': walking_king}


def render(volume, turn):
    """One frame: every slice turned by `turn`, squashed, lifted one pixel per slice, drawn bottom to top."""
    rgba = volume.to_rgba_volume()               # [H, L, W, 4]
    frame = np.zeros((FRAME_H, FRAME_W, 4), dtype=np.uint8)
    cos, sin = math.cos(turn), math.sin(turn)
    fy, fx = np.mgrid[0:FRAME_H, 0:FRAME_W].astype(np.float32)
    ox, oy = (FRAME_W - 1) * 0.5, FRAME_H - 1 - L * SQUASH * 0.5 - 2
    for z in range(volume.H):
        layer = rgba[z]
        if not layer[..., 3].any():
            continue
        # Inverse mapping: for each screen pixel, which voxel of this slice lands there.
        dx = fx - ox
        dy = (fy - (oy - z)) / SQUASH
        x = np.round(cos * dx + sin * dy + C).astype(int)
        y = np.round(-sin * dx + cos * dy + C).astype(int)
        inside = (x >= 0) & (x < W) & (y >= 0) & (y < L)
        hit = np.zeros_like(inside)
        hit[inside] = layer[y[inside], x[inside], 3] > 0
        frame[hit] = layer[y[hit], x[hit]]
    # One outline around the finished stack, never per slice.
    solid = frame[..., 3] > 0
    grown = solid.copy()
    for sy, sx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        grown |= np.roll(np.roll(solid, sy, 0), sx, 1)
    edge = grown & ~solid
    frame[edge] = (20, 14, 18, 255)
    return frame


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    previews = []
    for name, build in {**BOSSES, **ORDINARY}.items():
        volume = build()
        volume.shade_surface()
        frames = [render(volume, i * 2 * math.pi / FRAMES) for i in range(FRAMES)]
        strip = Image.fromarray(np.concatenate(frames, axis=1))
        strip.save(OUT / f'{name}.png', optimize=True)
        previews.append(strip.resize((strip.width * 3, strip.height * 3), Image.NEAREST))
        print(name, strip.size, f'{(OUT / f"{name}.png").stat().st_size} bytes')
    if len(sys.argv) > 2:
        sheet = Image.new('RGBA', (previews[0].width, sum(p.height for p in previews)), (40, 40, 44, 255))
        y = 0
        for p in previews:
            sheet.alpha_composite(p, (0, y))
            y += p.height
        sheet.save(sys.argv[2])


if __name__ == '__main__':
    main()
