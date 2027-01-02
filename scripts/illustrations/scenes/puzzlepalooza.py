"""Puzzlepalooza, Madison Public Library's speed puzzling competition and puzzle exchange, Sat., Jan. 16, 2027, at
Central Library (the library's event page): a team races to finish a 1,000-piece puzzle, seen close across their table
with the clock on the screen behind them, the puzzle and its loose pieces drawn true to size.

Drawn from the library's photographs of Central Library's third-floor meeting rooms 301 and 302 (madisonpubliclibrary.org,
the Community Room and Room 301 pages): a floor-to-ceiling window wall at one side looking out on downtown buildings,
white walls, a white tile ceiling with long strip lights, dark grey carpet, a projection screen on the back wall. The
contest itself is from American Libraries' report on the library's first Puzzlepalooza (Jan. 2, 2026): teams bent
over one puzzle each on a table, the box lid beside the puzzle as the guide. The puzzle's
picture is one of our own. No real person is drawn. The top left stays clear for the date badge.
"""
from ..parts import *
from ..props import s_person
from ..table import arm, at_table, on_table, spectator, table_path, table_top

PANEL = (["Puzzlepalooza", "speed puzzling"], ["Sat., Jan. 16", "10 a.m. to 1 p.m.", "Central Library", "Teams of 3 to 5", "Sign up from Jan. 2"])
WALL, CEILING, CARPET = "#f1f0ec", "#fbfbf9", "#5d6470"
SKY, TOWER1, TOWER2, TOWER3 = "#cfe0ee", "#b9c2cc", "#d6cbb8", "#a7b3bf"
MAT, TABLE = "#d6c39b", "#e3e4e2"                       # MAT: the puzzle board, tan so the gap reads as missing pieces
STEEL = "#8d9099"                                                     # the screen's top bar
# the puzzle's picture: a sky, hot-air balloons, green hills and a lake
P_SKY, P_SKY2, P_HILL, P_HILL2, P_LAKE = "#8cc4e8", "#b8dcf2", "#6fae6c", "#4f8e56", "#4f8fc0"


def room(floor):
    """The meeting room: a window wall at the left looking out on downtown, a white back wall with the
    projection screen, the white ceiling with its strip lights, and the carpet."""
    bx = 300                                                          # where the back wall meets the window wall
    g = f'<rect x="-10" y="-10" width="{W + 20}" height="{H + 20}" fill="{WALL}"/>'
    # the window wall, seen at an angle: sky and downtown buildings behind the glass
    glass = f"M-10,-10 L{bx},150 L{bx},{floor} L-10,780 Z"
    view = f'<rect x="-10" y="-10" width="{bx + 20}" height="800" fill="{SKY}"/>'
    for x, w, top, c in ((-10, 90, 250, TOWER1), (70, 70, 330, TOWER2), (130, 96, 210, TOWER3), (216, 60, 360, TOWER2), (262, 50, 300, TOWER1)):
        view += f'<rect x="{x}" y="{top}" width="{w}" height="{800 - top}" fill="{c}" {O}/>'
        view += "".join(f'<rect x="{x + 10 + k * 20}" y="{wy}" width="10" height="16" fill="#eef4f8" stroke="{NAVY}" stroke-width="1.5"/>' for wy in range(top + 20, 760, 44) for k in range((w - 14) // 20))
    g += f'<clipPath id="glasswall"><path d="{glass}"/></clipPath><g clip-path="url(#glasswall)">{view}</g>'
    for t in (0, .36, .64, .86):                                      # the mullions, closer together farther off
        x = -10 + (bx + 10) * t
        g += outlined(f"M{x:.0f},{-10 + 160 * t:.0f} L{x:.0f},{780 - (780 - floor) * t:.0f}", TRIM, round(12 - 5 * t), 2, extra=' fill="none"')
    g += f'<path d="{glass}" fill="none" {O}/><path d="M{bx},150 V{floor}" stroke="{TRIM}" stroke-width="8"/>'
    # the ceiling, with its long strip lights running to the back
    g += f'<path d="M-10,-10 H{W + 10} V150 H{bx} Z" fill="{CEILING}" {O}/>'
    vx, vy, k = 610, 380, (140 + 10) / (380 + 10)
    tiles = "".join(f'<path d="M-10,{y} H{W + 10}" stroke="#e2e2dd" stroke-width="2.5"/>' for y in (30, 76, 116))
    tiles += "".join(f'<path d="M{x},-10 L{x + (vx - x) * k:.0f},150" stroke="#e2e2dd" stroke-width="2.5"/>' for x in (-120, 20, 290, 590, 900, 1180))
    g += f'<clipPath id="ceiling"><path d="M-10,-10 H{W + 10} V150 H{bx} Z"/></clipPath><g clip-path="url(#ceiling)">{tiles}</g>'
    for x in (150, 420, 760, 1040):
        b = x + (vx - x) * k
        g += f'<path d="M{x - 14},-10 L{b - 6:.0f},140 H{b + 6:.0f} L{x + 14},-10 Z" fill="#ffffff" stroke="{NAVY}" stroke-width="2"/>'
    # the projection screen on the back wall, with the clock
    g += f'<rect x="646" y="186" width="268" height="150" fill="#ffffff" stroke="{NAVY}" stroke-width="5"/><rect x="640" y="176" width="280" height="13" fill="{STEEL}" {O}/>'
    g += text_in("42:17", (643, 198, 899, 330), 84, fill=NAVY, role="lettering")   # 9 px left: the renderer draws these digits wider than measured
    # the carpet
    g += f'<path d="M{bx},{floor} H{W + 10} V{H + 10} H-10 V780 Z" fill="{CARPET}" {O}/>'
    return g


def poly(at, pts, fill, stroke=True):
    """A flat shape through the points (u, v) of the surface `at` lays out, outlined unless stroke is off."""
    return f'<path d="{table_path(at, pts)}" fill="{fill}" ' + (O if stroke else 'stroke="none"') + "/>"


def puzzle_picture(at, gap=None, seams=False, grid=(16, 7)):
    """Our own puzzle picture: a sky with three hot-air balloons over green hills and a lake. `gap` is the jagged
    corner still missing, where the mat shows through; `grid` is how many pieces across and down the seams show."""
    g = poly(at, ((0, 0), (1, 0), (1, 1), (0, 1)), P_SKY)
    g += poly(at, ((0, .28), (1, .28), (1, .56), (0, .56)), P_SKY2, stroke=False)
    g += poly(at, ((0, .6), (.18, .5), (.4, .58), (.62, .46), (.84, .56), (1, .5), (1, 1), (0, 1)), P_HILL)
    g += poly(at, ((0, .78), (.3, .7), (.55, .76), (1, .68), (1, 1), (0, 1)), P_HILL2)
    g += poly(at, ((.08, .88), (.5, .82), (.92, .9), (.86, .98), (.14, .98)), P_LAKE)
    for u, v, r, c in ((.2, .2, .1, RED), (.52, .3, .12, YEL), (.8, .16, .08, BLUE)):
        (cx, cy), (ex, _), (_, ey) = at(u, v), at(u + r, v), at(u, v + r)
        rx = ex - cx
        k = rx * min(1, (ey - cy) / rx * 2.6)                  # its height, foreshortened as the puzzle lies flat
        ry = k * .72
        g += f'<path d="M{cx - rx:.1f},{cy:.1f} A{rx:.1f},{k:.1f} 0 1 1 {cx + rx:.1f},{cy:.1f} Q{cx + rx * .6:.1f},{cy + ry:.1f} {cx:.1f},{cy + ry * 1.25:.1f} Q{cx - rx * .6:.1f},{cy + ry:.1f} {cx - rx:.1f},{cy:.1f} Z" fill="{c}" {O}/>'
        g += f'<path d="M{cx:.1f},{cy - k:.1f} Q{cx - rx * .45:.1f},{cy:.1f} {cx:.1f},{cy + ry * 1.2:.1f}" fill="none" stroke="#ffffff" stroke-width="2.5" opacity=".7"/>'
        g += f'<path d="M{cx - rx * .3:.1f},{cy + ry * 1.12:.1f} L{cx - rx * .2:.1f},{cy + ry * 1.45:.1f} M{cx + rx * .3:.1f},{cy + ry * 1.12:.1f} L{cx + rx * .2:.1f},{cy + ry * 1.45:.1f}" stroke="{NAVY}" stroke-width="1.8"/>'
        g += f'<rect x="{cx - rx * .22:.1f}" y="{cy + ry * 1.45:.1f}" width="{rx * .44:.1f}" height="{k * .3:.1f}" fill="{HAZEL}" stroke="{NAVY}" stroke-width="2"/>'
    if seams:
        n, m = grid
        g += "".join(f'<path d="M{at(i / n, 0)[0]:.1f},{at(i / n, 0)[1]:.1f} L{at(i / n, 1)[0]:.1f},{at(i / n, 1)[1]:.1f}" stroke="#000" stroke-width="1" opacity=".16"/>' for i in range(1, n))
        g += "".join(f'<path d="M{at(0, j / m)[0]:.1f},{at(0, j / m)[1]:.1f} L{at(1, j / m)[0]:.1f},{at(1, j / m)[1]:.1f}" stroke="#000" stroke-width="1" opacity=".16"/>' for j in range(1, m))
    if gap:
        g += poly(at, gap, MAT)
    return g


def piece(x, y, r, fill, turn=0):
    """One loose jigsaw piece of half-width r at (x, y), in one outline: knobs on two sides, a notch on a third,
    turned by quarter turns."""
    pts = ("M-1,-1 L-.25,-1 C-.45,-1.6 .45,-1.6 .25,-1 L1,-1 L1,-.25 C1.6,-.45 1.6,.45 1,.25 L1,1 "
           "L.25,1 C.4,.45 -.4,.45 -.25,1 L-1,1 Z")
    return f'<path d="{pts}" transform="translate({x},{y}) rotate({90 * turn}) scale({r},{r * .8:.1f})" fill="{fill}" stroke="{NAVY}" stroke-width="{2 / r:.3f}" stroke-linejoin="round"/>'


def box_lid(at):
    """The puzzle's box lid lying on the table as the guide, its picture up."""
    (ax, ay), (bx, by) = at(0, 1), at(1, 1)
    g = f'<path d="M{ax:.1f},{ay:.1f} H{bx:.1f} V{by + 8:.1f} H{ax:.1f} Z" fill="#b8551f" {O}/>'
    g += poly(at, ((0, 0), (1, 0), (1, 1), (0, 1)), CARROT)
    return g + puzzle_picture(lambda u, v: at(.05 + .9 * u, .07 + .86 * v))


def scene_puzzlepalooza():
    """The race seen close, across the team's table: two of them sit facing us, fitting pieces, a third on our side
    is seen from behind and reaches in, the box lid lies at the near corner and heaps of loose pieces wait around
    the board, all true to size."""
    floor = 590
    sf, sb = s_person(480, 1.72), s_person(600, 1.72)                  # the far side of the table, and our side
    far, near = 610, 905
    c = ""
    for x in (540, 790):                                               # the backs of their stacking chairs
        c += f'<rect x="{x - 120}" y="{far - 150}" width="240" height="170" rx="26" fill="#23262c" {O}/>'
    for x, shirt, skin, hair, bun in ((540, DENIM, SKIN_DARK, ESPRESSO, True), (790, MUSTARD, SKIN_LIGHT, CHESTNUT, False)):
        c += at_table(x, far, sf, shirt, skin, hair, hidden=140, bun=bun)
    c += table_top(60, 900, far, near, 90, TABLE)
    place("table", -30, far, 990, H, size=900 - 60, bleed="sides")
    c += poly(on_table(326, 766, 648, 806, 22), ((0, 0), (1, 0), (1, 1), (0, 1)), MAT)   # the board
    at = on_table(352, 740, 660, 792, 18)                              # the puzzle: 69 by 51 cm
    cols = {3: 12, 4: 11, 5: 10, 6: 9}                           # the first empty column on each row still to do
    gap = [(1, 3 / 7)] + [p for r, c0 in cols.items() for p in ((c0 / 16, r / 7), (c0 / 16, (r + 1) / 7))] + [(1, 1)]
    c += puzzle_picture(at, gap, seams=True, grid=(40, 25))
    lid = on_table(760, 930, 772, 842, 12)                             # the box lid, 36 by 26 cm
    c += box_lid(lid)
    place("box lid", 752, 772, 935, 850)
    heaps = ((214, 842, P_SKY), (262, 860, P_SKY2), (300, 830, P_SKY), (780, 700, P_HILL), (812, 722, P_HILL2), (846, 702, P_LAKE), (630, 838, P_HILL2), (676, 846, P_LAKE))
    for i, (x, y, f) in enumerate(heaps):                              # loose pieces, a small heap at each
        for j, (dx, dy) in enumerate(((0, 0), (12, 4), (-10, 6), (5, -8), (-4, 12), (16, -6))):
            c += piece(x + dx, y + dy, 5.5, (f, P_HILL, P_SKY2)[(i + j) % 3] if j % 2 else f, (i + j) % 4)
    top = far - 20 * sf
    c += arm(((540 - 21 * sf, top), (430, 650), (468, 708)), DENIM, SKIN_DARK, sf) + arm(((540 + 21 * sf, top), (650, 648), (606, 694)), DENIM, SKIN_DARK, sf)
    c += piece(606, 682, 5.5, P_HILL, 1)
    c += arm(((790 - 21 * sf, top), (680, 652), (724, 700)), MUSTARD, SKIN_LIGHT, sf) + arm(((790 + 21 * sf, top), (880, 690), (774, 768)), MUSTARD, SKIN_LIGHT, sf)
    c += piece(724, 690, 5.5, P_HILL2, 2)
    # on our side: the third, seen from behind, reaching in from the top of her shoulder
    crown = 560
    c += spectator(150, crown, sb, BERRY, SKIN_DARKEST, ESPRESSO, long=True)
    y = crown + 47 * sb
    c += arm(((150 + 19 * sb, y), (318, y + 6), (384, 770)), BERRY, SKIN_DARKEST, sb) + piece(384, 760, 5.5, P_SKY, 2)
    c = focal_group(c, "a team racing to finish a jigsaw puzzle", 5)
    return room(floor) + lowered(c, 1) + panel(*PANEL)
