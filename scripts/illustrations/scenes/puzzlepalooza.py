"""Puzzlepalooza, Madison Public Library's speed puzzling competition and puzzle exchange, Sat., Jan. 16, 2027, at
Central Library (the library's event page): a team of four races to finish a 1,000-piece puzzle, seen from one end of
their table, the clock on the screen and the swap table of boxed puzzles against the back wall.

Drawn from the library's photographs of Central Library's third-floor meeting rooms 301 and 302 (madisonpubliclibrary.org,
the Community Room and Room 301 pages): a floor-to-ceiling window wall at one side looking out on downtown buildings,
white walls, a white tile ceiling with long strip lights, dark grey carpet, a projection screen on the back wall. The
contest itself is from American Libraries' report on the library's first Puzzlepalooza (Jan. 2, 2026): teams bent
over one puzzle each on a table, the box lid propped up as the guide, a table of puzzles for the swap. The puzzle's
picture is one of our own. No real person is drawn. The top left stays clear for the date badge.
"""
from ..parts import *
from ..props import s_person
from ..table import arm, at_table, on_table, spectator, table_path, table_top

PANEL = (["Puzzlepalooza", "speed puzzling"], ["Sat., Jan. 16", "10 a.m. to 1 p.m.", "Central Library", "Teams of 3 to 5", "Sign up from Jan. 2"])
NEAR, BACK = 310, 200        # pixels per metre at our table and at the back wall
WALL, CEILING, CARPET = "#f1f0ec", "#fbfbf9", "#5d6470"
SKY, TOWER1, TOWER2, TOWER3 = "#cfe0ee", "#b9c2cc", "#d6cbb8", "#a7b3bf"
MAT, TABLE, TABLE3 = "#2f4f45", "#e3e4e2", "#aeb1ad"
STEEL = "#8d9099"                                                     # the frames of the tables and the screen
# the puzzle's picture: a sky, hot-air balloons, green hills and a lake
P_SKY, P_SKY2, P_HILL, P_HILL2, P_LAKE = "#8cc4e8", "#b8dcf2", "#6fae6c", "#4f8e56", "#4f8fc0"
BOX_COLOURS = ("#d9532f", "#4f8fc0", "#f2b632", "#3f7f6b", "#8a3f6e", "#e8772e", "#5b8f8a")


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


def boxed_puzzle(x, y, w, h, c, k):
    """A puzzle in its box, lying in a stack, its bottom left at (x, y): a coloured box with its own picture on the
    side, one of six (a sunflower, a lighthouse, a skyline at sunset, a sailboat, autumn trees, apples)."""
    g = f'<path d="M{x},{y - h} L{x + 7},{y - h - 7} H{x + w + 7} L{x + w},{y - h} Z" fill="{c}" {O}/>'
    g += f'<path d="M{x + w},{y - h} L{x + w + 7},{y - h - 7} V{y - 7} L{x + w},{y} Z" fill="{c}" {O}/><path d="M{x + w},{y - h} L{x + w + 7},{y - h - 7} V{y - 7} L{x + w},{y} Z" fill="#000" opacity=".25"/>'
    g += f'<rect x="{x}" y="{y - h}" width="{w}" height="{h}" fill="{c}" {O}/>'
    x0, x1, y0, y1 = x + 6, x + w - 6, y - h + 4, y - 4
    mx, my, t = (x0 + x1) / 2, (y0 + y1) / 2, 'stroke="#1f2a44" stroke-width="1.2"'
    bg, art = [
        ("#bfe3f2", f'<path d="M{mx:.0f},{my:.0f} V{y1}" stroke="{GREEN}" stroke-width="2.5"/>' + "".join(f'<ellipse cx="{mx + 5.5 * cos:.1f}" cy="{my - 3 + 5.5 * sin:.1f}" rx="3" ry="3" fill="{YEL}" {t}/>' for cos, sin in ((1, 0), (.7, .7), (0, 1), (-.7, .7), (-1, 0), (-.7, -.7), (0, -1), (.7, -.7))) + f'<circle cx="{mx:.0f}" cy="{my - 3:.0f}" r="3.5" fill="{UMBER}" {t}/>'),
        ("#8cc4e8", f'<path d="M{x0},{y1 - 3} H{x1}" stroke="#4f8fc0" stroke-width="4"/><path d="M{mx - 6:.0f},{y1 - 3} L{mx - 4:.0f},{y0 + 5} H{mx + 4:.0f} L{mx + 6:.0f},{y1 - 3} Z" fill="{RED}" {t}/><path d="M{mx - 5:.0f},{my:.0f} H{mx + 5:.0f}" stroke="#ffffff" stroke-width="3"/><rect x="{mx - 4:.0f}" y="{y0 + 1}" width="8" height="4" fill="{YEL}" {t}/>'),
        ("#f2a05a", "".join(f'<rect x="{x0 + 4 + i * 9}" y="{y1 - hh}" width="7" height="{hh}" fill="#6b7280" {t}/>' for i, hh in enumerate((10, 15, 8, 13, 11)) if x0 + 11 + i * 9 < x1)),
        ("#4f8fc0", f'<path d="M{mx - 2:.0f},{y0 + 2} L{mx - 2:.0f},{y1 - 5} L{mx - 12:.0f},{y1 - 5} Z" fill="#ffffff" {t}/><path d="M{mx - 14:.0f},{y1 - 4} H{mx + 10:.0f} L{mx + 6:.0f},{y1 - 1} H{mx - 10:.0f} Z" fill="{RED}" {t}/>'),
        ("#f7e3b5", "".join(f'<circle cx="{x0 + 10 + i * 14}" cy="{my:.0f}" r="6" fill="{cc}" {t}/>' for i, cc in enumerate((COPPER, GOLDEN, CRIMSON, COPPER)) if x0 + 16 + i * 14 < x1)),
        ("#fff2d9", "".join(f'<circle cx="{x0 + 12 + i * 12}" cy="{my + 1:.0f}" r="5" fill="{CRIMSON}" {t}/>' for i in range(4) if x0 + 17 + i * 12 < x1)),
    ][k % 6]
    return g + f'<rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="{bg}" stroke="{NAVY}" stroke-width="1.5"/>' + art


def swap_table(x0, x1, floor, ppm, spots=None):
    """The puzzle swap against the back wall: a long white table with a row of boxed puzzles on it, standing at
    `spots` (by default along the whole table)."""
    top = floor - .74 * ppm
    g = "".join(f'<rect x="{x}" y="{top}" width="9" height="{floor - top + 6:.0f}" fill="{STEEL}" {O}/>' for x in (x0 + 14, x1 - 23))
    g += f'<rect x="{x0}" y="{top - 14:.0f}" width="{x1 - x0}" height="16" fill="{LINEN}" {O}/><rect x="{x0 + 6}" y="{top + 2:.0f}" width="{x1 - x0 - 12}" height="{.36 * ppm:.0f}" fill="{LINEN}" {O}/>'
    for k, x in enumerate(spots or range(x0 + 14, x1 - 60, 72)):        # one row of boxes
        g += boxed_puzzle(x, top - 14, (58, 62, 60)[k % 3], 28, BOX_COLOURS[k % 7], k)
    place("table", x0, top - 14 - 28, x1, floor + 6, size=x1 - x0)
    return g


def poly(at, pts, fill, stroke=True):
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
        k = rx * min(1, (ey - cy) / rx * 2.1)                  # its height, foreshortened as the puzzle lies flat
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


def along(corners):
    """Where a point (u, v) falls on a flat four-cornered thing seen at an angle, its corners given in the order
    (0, 0), (1, 0), (1, 1), (0, 1): u runs along it, v across from its far side to its near one."""
    (ax, ay), (bx, by), (cx, cy), (dx, dy) = corners
    return lambda u, v: (ax + (bx - ax) * u + (dx - ax) * v + (ax - bx + cx - dx) * u * v,
                         ay + (by - ay) * u + (dy - ay) * v + (ay - by + cy - dy) * u * v)


def scene_puzzlepalooza():
    """The race seen from one end of the team's table, which runs away from us toward the window wall: three of them
    stand along it leaning over the puzzle, a fourth on our side has her back to us, and the swap table of boxed
    puzzles waits under the clock."""
    floor, k = 590, 1.2
    T = lambda x, y: (945 - (x - 40) * k, 575 + (y - 575) * k)       # the layout below, mirrored and brought closer
    c = swap_table(424, 790, floor + 22, BACK, spots=(530, 598, 666))   # between the heads in front
    top = along((T(40, 786), T(566, 656), T(770, 736), T(250, 912)))    # the table: its far long side first
    at = lambda u, v: top(.84 - .7 * u, .08 + .72 * v)                 # the puzzle on it
    edge = lambda x: T(x, 786 - (x - 40) * 130 / 526 if x < 566 else 690)[1]
    # the three standing along the far side and at the far end, nearest first
    team = ((190, 300, MUSTARD, SKIN_LIGHT, CHESTNUT, False), (430, 272, DENIM, SKIN_DARK, ESPRESSO, True), (690, 250, PINE, SKIN_LIGHTEST, SANDY, False))
    for x, ppm, shirt, skin, hair, bun in team:
        c += at_table(T(x, 0)[0], edge(x), s_person(ppm * k, 1.72), shirt, skin, hair, hidden=92, bun=bun)
    d = 24 * k                                                         # the thickness of its top
    (ax, ay), (bx, by), (ex, ey) = top(0, 1), top(1, 1), top(0, 0)
    c += f'<path d="M{ax:.1f},{ay:.1f} L{bx:.1f},{by:.1f} V{by + d:.1f} L{ax:.1f},{ay + d:.1f} Z" fill="{TABLE3}" {O}/>'
    c += f'<path d="M{ex:.1f},{ey:.1f} L{ax:.1f},{ay:.1f} V{ay + d:.1f} L{ex:.1f},{ey + d:.1f} Z" fill="{TABLE3}" {O}/>'
    c += f'<rect x="{bx + 10:.1f}" y="{by + d:.1f}" width="18" height="{H - by:.1f}" fill="{STEEL}" {O}/>'
    c += poly(top, ((0, 0), (1, 0), (1, 1), (0, 1)), TABLE)
    place("table", bx, T(566, 656)[1], ex, H, size=ax - bx)
    c += poly(lambda u, v: top(.85 - .72 * u, .05 + .78 * v), ((0, 0), (1, 0), (1, 1), (0, 1)), MAT)
    cols = {3: 12, 4: 11, 5: 10, 6: 9}                           # the first empty column on each row still to do
    gap = [(1, 3 / 7)] + [p for r, c0 in cols.items() for p in ((c0 / 16, r / 7), (c0 / 16, (r + 1) / 7))] + [(1, 1)]
    c += puzzle_picture(at, gap, seams=True, grid=(40, 25))
    lid = lambda u, v: top(.98 - .12 * u, .14 + .46 * v)
    c += box_lid(lid)
    place("box lid", *lid(0, 0), *lid(1, 1))
    for u, v, f, t in ((.74, .62, P_HILL, 0), (.78, .7, P_HILL2, 1), (.8, .8, P_LAKE, 3), (.7, .76, P_HILL, 2), (.9, .74, P_HILL2, 2), (.86, .84, P_LAKE, 0),   # pieces still to place
                       (.06, .3, P_SKY, 1), (.08, .46, P_SKY2, 0), (.04, .58, P_SKY, 3), (.1, .66, P_SKY2, 2)):
        c += piece(*top(u, v), 9, f, t)
    for (x, ppm, shirt, skin, *_), hands in zip(team, (((222, 772), (290, 790)), ((404, 740), (470, 750)), ((646, 730), (704, 744)))):
        sn = s_person(ppm * k, 1.72)
        t0 = edge(x) - 116 * sn
        for side, hand in zip((1, -1), hands):
            sx, sy, (hx, hy) = T(x, 0)[0] + side * 21 * sn, t0 + 48 * sn, T(*hand)
            c += arm(((sx, sy), (sx + side * 14 * sn, (sy + hy) / 2), (hx, hy)), shirt, skin, sn)
    c += piece(*T(290, 780), 9, P_HILL, 1) + piece(*T(704, 734), 9, P_SKY2, 3)
    # on our side: the fourth, her back to us, reaching in from the top of her shoulder
    sb, bx0, crown = s_person(318 * k, 1.72), 236, 676
    c += spectator(bx0, crown, sb, BERRY, SKIN_DARKEST, ESPRESSO, long=True)
    y = crown + 47 * sb
    c += arm(((bx0 + 19 * sb, y), (bx0 + 90, y - 10), (356, 800)), BERRY, SKIN_DARKEST, sb) + piece(356, 788, 9, P_SKY, 2)
    c = focal_group(c, "a team racing to finish a jigsaw puzzle", 6)
    return room(floor) + lowered(c, 1) + panel(*PANEL)
