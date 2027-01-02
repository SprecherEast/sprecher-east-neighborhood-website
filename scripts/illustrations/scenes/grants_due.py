"""The City of Madison's 2027 neighborhood grant applications are due Monday, February 8, at 4:30 p.m.
(cityofmadison.com/dpced/planning/neighborhoods/grants): five neighbors, the smallest group that can apply, finish
their plan around a table while one fills in the online form. Outside is the bare, snowy corner; on the paper is the
same corner and the same tree with a bench, a game table, flowers and a path.

Drawn from photographs: the Civic Design Center's neighborhood design sessions (people close around a pale table,
leaning in, a colored drawing under their hands, a marker held over it, a paper coffee cup, black chairs) and the
City grants page's pictures of finished projects (the stone game table with its inlaid checkerboard and the red
little library at Bernie's Beach). No real person is drawn. The wall at the top left stays clear for the date badge.
"""
from ..parts import *
from ..props import s_person
from ..table import *

PANEL = (["Neighborhood", "grants due"], ["By 4:30 p.m.", "Online or by email", "5 or more neighbors", "About $25,000 in all"])
PPM = 262
WALL, WALL2 = "#dfe7e4", "#c3d0cb"
TOP, EDGE = "#ecdcc0", "#c9ae84"
CHAIR, CHAIR2 = "#39415a", "#232a40"
FAR, NEAR = 640, 852


def snowy_corner():
    """The window on the corner as it is today: snow, one bare tree, a house across the street."""
    x0, y0, x1, y1 = 500, 64, 884, 430
    g = window(x0, y0, x1, y1, mullion_grid=(1, 1), sashes=False, frame=14, glass="#c9d9e6")
    v = f'<path d="M772,300 V214 L838,164 L904,214 V300 Z" fill="#b8896a" {O}/><path d="M756,222 L838,158 L920,222" fill="none" stroke="{NAVY}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><path d="M756,220 L838,156 L920,220" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><rect x="800" y="232" width="34" height="34" fill="{LIT}" {O}/>'
    v += f'<path d="M{x0},304 Q690,276 {x1},300 V{y1} H{x0} Z" fill="{SNOW}" {O}/><path d="M{x0},372 Q640,340 {x1},366" fill="none" stroke="{SNOW2}" stroke-width="10"/>'
    v += bare_tree(596, 340, 258, "#6b5a4e", fine=True)
    v += "".join(flake(x, y, r, edge=None) for x, y, r in ((522, 96, 5), (548, 180, 6), (662, 92, 6), (724, 176, 5), (748, 108, 6), (860, 110, 5), (704, 250, 6), (524, 268, 5), (668, 200, 5), (812, 120, 6)))
    place("window", x0 - 28, y0 - 14, x1 + 28, y1 + 28)
    g += clipped("corner", x0, y0, x1, y1, v)
    return g + f'<path d="M{(x0 + x1) / 2:g},{y0} V{y1}" stroke="{TRIM}" stroke-width="10"/><rect x="{x0 - 28}" y="{y1 + 12}" width="{x1 - x0 + 56}" height="16" fill="{TRIM}" {O}/>'


def corner_plan(x0, x1, far, near, inset=22):
    """The plan on the table, in marker: the same corner with its tree in leaf, a path, a game table, a bench and flowers."""
    ink = f'stroke="{NAVY}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"'
    g = f'<path d="M{x0 + inset},{far} H{x1 - inset} L{x1},{near} H{x0} Z" fill="#fff" {O}/>'
    g += f'<path d="M{x0 + inset + 12},{far + 58} H{x1 - inset - 12} L{x1 - 14},{near - 10} H{x0 + 14} Z" fill="#cfe6b8"/>'
    way = f"M{x1 - 116},{far + 40} C{x1 - 116},{far + 110} {x1 - 206},{far + 92} {x1 - 196},{near + 20}"
    g += clipped("lawn", x0, far + 58, x1, near - 10, outlined(way, "#ecd29a", 34, 3, ' fill="none"'))
    tx, ty = x0 + 92, far + 128                                    # the tree, in leaf
    g += f'<path d="M{tx},{ty} V{ty - 46}" stroke="#7a5234" stroke-width="13" stroke-linecap="round"/><path d="M{tx - 46},{ty - 50} q-10,-28 18,-36 q12,-26 40,-14 q28,-2 28,24 q16,26 -16,34 q-36,10 -70,-8 Z" fill="#6fb35d" {ink}/>'
    gx, gy = x0 + 212, far + 112                                    # the game table and its two stools
    g += "".join(f'<ellipse cx="{gx + d * 66}" cy="{gy + 2}" rx="17" ry="9" fill="#c9cfd6" {ink}/>' for d in (-1, 1))
    g += f'<path d="M{gx - 10},{gy - 16} V{gy + 14} H{gx + 10} V{gy - 16} Z" fill="#b5bcc5" {ink}/><path d="M{gx - 34},{gy - 48} H{gx + 34} L{gx + 44},{gy - 12} H{gx - 44} Z" fill="#fff" {ink}/>'
    for r in range(4):
        for c in range(4):
            if (r + c) % 2: continue
            p = lambda i, j: (gx + (i / 4 - .5) * (68 + 20 * j / 4), gy - 48 + 36 * j / 4)
            g += "<path d=\"M" + " L".join(f"{a:.1f},{b:.1f}" for a, b in (p(c, r), p(c + 1, r), p(c + 1, r + 1), p(c, r + 1))) + f' Z" fill="{RED}"/>'
    bx, by = x1 - 92, far + 140                                    # a bench by the path
    g += f'<path d="M{bx - 42},{by - 30} H{bx + 42} V{by - 18} H{bx - 42} Z M{bx - 48},{by - 10} H{bx + 48} V{by} H{bx - 48} Z" fill="{BLUE}" {ink}/><path d="M{bx - 34},{by} V{by + 14} M{bx + 34},{by} V{by + 14}" {ink}/>'
    for k, (x, y) in enumerate(((x0 + 44, near - 24), (x0 + 74, near - 38), (x0 + 100, near - 22), (x1 - 296, far + 150), (x1 - 268, far + 162), (x1 - 54, far + 86))):
        g += f'<path d="M{x},{y} v14" stroke="#4f8e56" stroke-width="4"/>' + "".join(f'<circle cx="{x + a}" cy="{y + b}" r="6" fill="{(CARROT, VIOLET, YEL)[k % 3]}"/>' for a, b in ((-6, 0), (6, 0), (0, -6), (0, 6))) + f'<circle cx="{x}" cy="{y}" r="4" fill="#fff"/>'
    return g


def laptop(x, y, w=176, h=122):
    """An open laptop, its screen to us, its keyboard's near edge at y: the application form, nearly filled in."""
    t = y - 34
    g = f'<path d="M{x - w / 2},{t} H{x + w / 2} L{x + w / 2 + 14},{y} H{x - w / 2 - 14} Z" fill="{SILVER}" {O}/><path d="M{x - w / 2 + 14},{t + 8} H{x + w / 2 - 14} L{x + w / 2 - 6},{y - 12} H{x - w / 2 + 6} Z" fill="#8c95a6"/>'
    g += f'<rect x="{x - w / 2}" y="{t - h}" width="{w}" height="{h}" rx="7" fill="{NAVY}" {O}/><rect x="{x - w / 2 + 9}" y="{t - h + 9}" width="{w - 18}" height="{h - 18}" fill="#fff"/>'
    l, u = x - w / 2 + 9, t - h + 9
    g += f'<rect x="{l}" y="{u}" width="{w - 18}" height="20" fill="{GREEN}"/>'
    for k in range(3):
        yy = u + 30 + k * 19
        g += f'<rect x="{l + 12}" y="{yy}" width="14" height="14" fill="#fff" stroke="{NAVY}" stroke-width="2"/><rect x="{l + 36}" y="{yy + 3}" width="{(98, 74, 86)[k]}" height="8" rx="3" fill="#aab4c4"/>'
        if k < 2: g += f'<path d="M{l + 14},{yy + 6} l5,6 l10,-13" fill="none" stroke="{RED}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
    return g + f'<rect x="{l + w - 72}" y="{u + h - 38}" width="44" height="14" rx="4" fill="{YEL}" stroke="{NAVY}" stroke-width="2"/>'


def coffee(x, y, h=58):
    """A white paper cup with a lid and a brown sleeve."""
    return f'<path d="M{x - h * .34:.1f},{y - h} H{x + h * .34:.1f} L{x + h * .25:.1f},{y} H{x - h * .25:.1f} Z" fill="#fff" {O}/><path d="M{x - h * .32:.1f},{y - h * .7:.1f} H{x + h * .32:.1f} L{x + h * .275:.1f},{y - h * .28:.1f} H{x - h * .275:.1f} Z" fill="#a9764a" {O}/><rect x="{x - h * .4:.1f}" y="{y - h - 9}" width="{h * .8:.1f}" height="11" rx="4" fill="#fff" {O}/>'


def marker(x, y, dx, dy, colour):
    """A marker with its tip at (x, y), its other end (dx, dy) away."""
    return outlined(f"M{x + dx * .22:.1f},{y + dy * .22:.1f} L{x + dx},{y + dy}", colour, 9, 2.5) + f'<path d="M{x},{y} L{x + dx * .24:.1f},{y + dy * .24:.1f}" stroke="{NAVY}" stroke-width="6" stroke-linecap="round"/>'


def scene_grants_due():
    floor = 600
    s = s_person(PPM, 1.7)
    room = indoor_wall(floor, WALL) + f'<path d="M0,560 H{W}" stroke="{WALL2}" stroke-width="6"/>' + indoor_floor(floor, FLOOR_GREY) + snowy_corner()
    who = ((128, BERRY, SKIN_DARKEST, ESPRESSO, dict(long=True)), (300, DENIM, SKIN_LIGHTEST, FROST, {}), (474, MUSTARD, SKIN_DARK, ESPRESSO, {}), (680, PINE, SKIN_LIGHTEST, CHESTNUT, dict(bun=True)))
    c = "".join(at_table(x, FAR, s, shirt, skin, hair, hidden=118, **k) for x, shirt, skin, hair, k in who)
    x0, x1 = 62, 886
    c += f'<path d="M{x0 - 22},{NEAR} H{x1 + 18} V{H + 10} H{x0 - 22} Z" fill="{EDGE}" {O}/>' + table_top(x0, x1, FAR, NEAR, 20, TOP)
    place("table", x0 - 20, FAR, x1 + 18, H)
    c += corner_plan(96, 580, FAR + 14, NEAR - 14)
    top, d = FAR - 36 * s, 20 * s
    a = lambda i, pts, side: arm(((who[i][0] + side * d, top), *pts), who[i][1], who[i][2], s)
    c += a(3, ((762, 612), (748, 668)), 1) + laptop(734, 808) + coffee(616, 716)      # this hand rests behind the laptop
    c += a(0, ((60, 634), (104, 684)), -1) + a(0, ((196, 600), (176, 652)), 1)
    c += marker(340, 742, 24, -40, RED) + a(1, ((394, 632), (358, 706)), 1) + a(1, ((228, 612), (262, 662)), -1)
    c += a(2, ((430, 612), (440, 672)), -1) + a(2, ((556, 632), (516, 704)), 1)
    c += a(3, ((604, 604), (618, 684)), -1)
    c += near_side(846, 1052, PPM * .98, CARROT, SKIN_LIGHT, UMBER, (756, 800), frame=CHAIR, slats=CHAIR2, elbow=(48, 66))
    c = focal_group(c, "five neighbors around the plan for their corner", 6)
    return room + lowered(c, 1) + panel(*PANEL)
