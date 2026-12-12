"""Christmas and New Year's weeks: trash and recycling pickup moves around the City's four holidays
(Dec. 24 and 25, Dec. 31 and Jan. 1), from the City Streets Division's holiday schedule page. In front
of a two-storey Craftsman house dressed for the holidays, drawn after a reference picture the owner
chose of the kind of house Veridian Homes built in Grandview Commons around 2016 (sage lap siding,
shake gables with brackets, a stone base, a gabled porch on two columns, an attached two-car
garage), a neighbor sets the recycling cart out in the snow beside the trash cart; the panel
carries the facts.
"""
import math

from ..parts import *
from ..props import *

PANEL = (["Holiday", "pickup"], ["Thu. moves to Wed.", "Fri. moves to Mon.", "Both holiday weeks", "Drop-offs closed"])
SNOW, SNOW2 = "#f3f7fa", "#dfe9f1"
LIGHTS = (RED, YEL, "#4f8fc0", "#3a9a5c")


def cart_m(x, y, ppm, color, lid, recycle=False, m=1.1):
    """A cart m metres tall at ppm pixels per metre, standing at (x, y)."""
    return cart(x, y, color, lid, m * ppm / 222, recycle)


def snow_cap(x, y, w):
    """A cushion of snow on a cart lid whose top is at y."""
    return (f'<path d="M{x - w / 2},{y + 4} Q{x - w / 2},{y - 16} {x - w / 4},{y - 18} Q{x},{y - 30} '
            f'{x + w / 4},{y - 18} Q{x + w / 2},{y - 16} {x + w / 2},{y + 4} Z" fill="#fff" stroke="{NAVY}" stroke-width="3"/>')


def string_lights(x0, y0, x1, y1, sag, n, r=9):
    """A string of holiday bulbs hung from (x0, y0) to (x1, y1)."""
    mx, my = (x0 + x1) / 2, (y0 + y1) / 2 + sag
    g = f'<path d="M{x0},{y0} Q{mx},{my} {x1},{y1}" fill="none" stroke="{NAVY}" stroke-width="3"/>'
    for i in range(1, n):
        t = i / n
        bx = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * mx + t * t * x1
        by = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * my + t * t * y1
        c = LIGHTS[i % len(LIGHTS)]
        g += (f'<circle cx="{bx:.1f}" cy="{by + r:.1f}" r="{r * 2.2:.1f}" fill="{c}" opacity=".18"/>'
              f'<ellipse cx="{bx:.1f}" cy="{by + r:.1f}" rx="{r * .75:.1f}" ry="{r:.1f}" fill="{c}" stroke="{NAVY}" stroke-width="2.5"/>')
    return g


def wreath(cx, cy, r):
    g = f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{NAVY}" stroke-width="{r * .55 + 5:.0f}"/>'
    g += f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="#2f6b45" stroke-width="{r * .55:.0f}"/>'
    for i in range(8):
        a = i * math.pi / 4
        g += f'<circle cx="{cx + r * math.cos(a):.1f}" cy="{cy + r * math.sin(a):.1f}" r="5" fill="{RED}"/>'
    return g + (f'<path d="M{cx},{cy + r} l-22,22 l12,4 z M{cx},{cy + r} l22,22 l-12,4 z" fill="{RED}" stroke="{NAVY}" stroke-width="3"/>'
                f'<circle cx="{cx}" cy="{cy + r}" r="9" fill="{RED}" stroke="{NAVY}" stroke-width="3"/>')


def flakes(seed, n, box):
    x0, y0, x1, y1 = box
    g = ""
    for i in range(1, n + 1):
        fx = x0 + (i * 137 + seed * 53) % (x1 - x0)
        fy = y0 + (i * 89 + seed * 31) % (y1 - y0)
        g += f'<circle cx="{fx}" cy="{fy}" r="4.5" fill="#fff" stroke="{NAVY}" stroke-width="1.5" opacity=".9"/>'
    return g


# Close in on the curb in front of the porch, the way the owner framed it: the porch with its door,
# the bay window and the garage door behind the neighbor and the carts, the rest of the house out of
# frame, so the picture is about the pickup and not the house.
# The house is drawn in the reference picture's own pixels (1920 by 1080, about 100 px a metre, the
# ground at y 1000) and mapped onto the canvas by one scale and shift, so its proportions stay the
# reference's. The carts and the neighbor are drawn larger than the house's own scale, a cartoon
# emphasis the owner asked for so the carts read at a glance on a phone; the house stays within the
# real sizes a building may have, so the scene still passes the one-scale check.
REF_K, REF_X, REF_Y = 1.015, -518, -292   # close in on the porch, the bay and the garage door
PPM_CURB = 100 * REF_K
PPM_FIGURES = 210
GROUND_CURB = REF_Y + 1000 * REF_K
SIDING, SIDING_LINE = "#a9b98f", "#93a37a"
SHAKE, SHAKE_LINE = "#d8c29a", "#bfa77c"
STONE, STONE2, STONE_LINE = "#c7b79c", "#b0a084", "#8f8068"
ROOF, ROOF_LINE = "#6e5546", "#5a4538"
DOOR = "#2f4a3a"
TRIM = "#fbf8f1"
LIT = "#f6d98a"
OW = SW / REF_K          # the outline, in reference pixels, so it draws at the canvas's width


def cx_(rx):
    return REF_X + rx * REF_K


def stones(x0, y0, x1, y1, rows):
    """A stone veneer filling the box (x0, y0, x1, y1): staggered rounded stones in rows."""
    g = f'<rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="{STONE}" stroke="{NAVY}" stroke-width="{OW}"/>'
    h = (y1 - y0) / rows
    for r in range(rows):
        y = y0 + r * h
        x = x0 - (h * .9 if r % 2 else 0)
        k = 0
        while x < x1:
            w = h * (1.6 + .5 * ((r * 3 + k) % 3))
            a, b = max(x + 3, x0 + 3), min(x + w - 3, x1 - 3)
            if b - a > 8:
                fill = STONE2 if (r + k) % 3 == 0 else STONE
                g += f'<rect x="{a:.0f}" y="{y + 3:.0f}" width="{b - a:.0f}" height="{h - 6:.0f}" rx="5" fill="{fill}" stroke="{STONE_LINE}" stroke-width="2.5"/>'
            x += w
            k += 1
    return g


def siding(x0, y0, x1, y1):
    """A sage wall with lap siding lines, a board every 16 px (about 16 cm)."""
    g = f'<rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="{SIDING}" stroke="{NAVY}" stroke-width="{OW}"/>'
    g += "".join(f'<path d="M{x0 + 3},{y} L{x1 - 3},{y}" stroke="{SIDING_LINE}" stroke-width="2.5"/>'
                 for y in range(int(y1) - 16, int(y0) + 6, -16))
    return g


def shake_gable(cid, peak, left, right, bottom):
    """A gable end: shakes filling the triangle from `peak` down to `bottom`, white fascia boards
    along both slopes over a thin brown roof edge, a bracket under the peak and one at each eave."""
    (px, py), (lx, ly), (rx, ry) = peak, left, right
    tri = f'{px},{py + 22} {lx + 28},{bottom} {rx - 28},{bottom}'
    g = f'<clipPath id="{cid}"><polygon points="{tri}"/></clipPath>'
    g += f'<g clip-path="url(#{cid})"><rect x="{lx}" y="{py}" width="{rx - lx}" height="{bottom - py}" fill="{SHAKE}"/>'
    y, r = bottom, 0
    while y > py:
        g += f'<path d="M{lx},{y} L{rx},{y}" stroke="{SHAKE_LINE}" stroke-width="2.5"/>'
        x = lx + (r % 2) * 9
        while x < rx:
            g += f'<path d="M{x},{y} L{x},{y - 18}" stroke="{SHAKE_LINE}" stroke-width="2"/>'
            x += 18
        y -= 18
        r += 1
    g += f'</g><polygon points="{tri}" fill="none" stroke="{NAVY}" stroke-width="{OW}"/>'
    # roof edge, then the fascia boards, then snow along the top of the roof edge
    g += (f'<path d="M{lx - 8},{ly + 2} L{px},{py - 14} L{rx + 8},{ry + 2}" fill="none" stroke="{NAVY}" stroke-width="{18 + 2 * OW}" stroke-linejoin="miter"/>'
          f'<path d="M{lx - 8},{ly + 2} L{px},{py - 14} L{rx + 8},{ry + 2}" fill="none" stroke="{ROOF}" stroke-width="18" stroke-linejoin="miter"/>'
          f'<path d="M{lx - 8},{ly - 8} L{px},{py - 27} L{rx + 8},{ry - 8}" fill="none" stroke="#fff" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>')
    g += (f'<path d="M{lx},{ly + 12} L{px},{py + 8} L{rx},{ry + 12}" fill="none" stroke="{NAVY}" stroke-width="{22 + 2 * OW}" stroke-linejoin="miter"/>'
          f'<path d="M{lx},{ly + 12} L{px},{py + 8} L{rx},{ry + 12}" fill="none" stroke="{TRIM}" stroke-width="22" stroke-linejoin="miter"/>')
    # the brackets: a post under the peak, a knee brace at each eave
    g += f'<path d="M{px - 9},{py + 20} L{px + 9},{py + 20} L{px + 7},{py + 66} L{px - 7},{py + 66} Z" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>'
    for x, d in ((lx + 40, 1), (rx - 40, -1)):
        yb = ly + 12 + 14 if d == 1 else ry + 12 + 14
        g += f'<path d="M{x},{yb} L{x},{yb + 46} L{x + d * 8},{yb + 46} L{x + d * 30},{yb} Z" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>'
    return g


def window(x0, y0, x1, y1, cols=1, mullion_grid=(2, 2), sashes=True):
    """A window in white trim: `cols` sashes side by side, each with a grid in its upper sash."""
    g = f'<rect x="{x0 - 12}" y="{y0 - 12}" width="{x1 - x0 + 24}" height="{y1 - y0 + 24}" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>'
    g += f'<rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="{LIT}" stroke="{NAVY}" stroke-width="{OW}"/>'
    w = (x1 - x0) / cols
    for c in range(cols):
        a = x0 + c * w
        if c:
            g += f'<rect x="{a - 5:.0f}" y="{y0}" width="10" height="{y1 - y0}" fill="{TRIM}" stroke="{NAVY}" stroke-width="2.5"/>'
        mid = y0 + (y1 - y0) * (.48 if sashes else 1)
        gx, gy = mullion_grid
        for i in range(1, gx):
            xx = a + w * i / gx
            g += f'<path d="M{xx:.0f},{y0} L{xx:.0f},{mid:.0f}" stroke="{TRIM}" stroke-width="5"/>'
        for j in range(1, gy):
            yy = y0 + (mid - y0) * j / gy
            g += f'<path d="M{a:.0f},{yy:.0f} L{a + w:.0f},{yy:.0f}" stroke="{TRIM}" stroke-width="5"/>'
        if sashes:
            g += f'<path d="M{a:.0f},{mid:.0f} L{a + w:.0f},{mid:.0f}" stroke="{TRIM}" stroke-width="9"/>'
    return g


def snow_on(points, depth):
    """Snow lying on a roof plane: the polygon's top edge, a wavy edge `depth` below it."""
    (x0, y0), (x1, y1) = points
    n = max(3, int((x1 - x0) / 70))
    d = f'M{x0},{y0} L{x1},{y1} L{x1},{y1 + depth}'
    for i in range(n, 0, -1):
        xa = x0 + (x1 - x0) * (i - .5) / n
        xb = x0 + (x1 - x0) * (i - 1) / n
        ya = y0 + (y1 - y0) * (i - .5) / n + depth + (10 if i % 2 else -4)
        yb = y0 + (y1 - y0) * (i - 1) / n + depth
        d += f' Q{xa:.0f},{ya:.0f} {xb:.0f},{yb:.0f}'
    return f'<path d="{d} Z" fill="#fff" stroke="{NAVY}" stroke-width="2.5"/>'


def house_reference(base):
    """The two-storey Craftsman of the owner's reference picture, simplified and dressed for the
    holidays: a side-gabled upper storey with two small windows, a shed roof over the first floor,
    a wide window over a stone base, a gabled porch on two square columns with brackets, a dark
    green door with a sidelight and a transom, two stacked shake gables over a bay with triple
    windows, and the attached two-car garage, which runs on behind the text panel (its small roof
    dormer is left out: only a sliver of it would show beside the panel)."""
    t = f'<g transform="translate({REF_X},{REF_Y}) scale({REF_K})">'
    # the garage first, behind the bay and the panel: a hip roof, a sage door with a row of windows
    t += siding(1285, 690, 1800, 1000)
    t += f'<polygon points="1270,540 1590,540 1830,700 1270,700" fill="{ROOF}" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += snow_on(((1270, 540), (1590, 540)), 40)
    t += f'<rect x="1270" y="688" width="560" height="18" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += f'<rect x="1310" y="752" width="420" height="248" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += f'<rect x="1326" y="766" width="388" height="234" fill="{SIDING}" stroke="{NAVY}" stroke-width="{OW}"/>'
    for i in range(4):
        x = 1336 + i * 95
        t += f'<rect x="{x}" y="778" width="84" height="30" fill="{LIT}" stroke="{NAVY}" stroke-width="2.5"/>'
        for yy in (822, 882, 942):
            t += f'<rect x="{x}" y="{yy}" width="84" height="48" fill="none" stroke="{SIDING_LINE}" stroke-width="3"/>'
    # the upper storey on the left, with its side-gabled roof
    t += siding(200, 290, 940, 490)
    t += f'<polygon points="236,160 780,160 780,300 150,300" fill="{ROOF}" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += snow_on(((236, 160), (780, 160)), 44)
    t += f'<rect x="150" y="290" width="560" height="18" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += window(270, 352, 348, 432) + window(538, 370, 614, 448)
    # the back gable, tallest, between the upper storey and the bay
    t += shake_gable("hg1", (975, 160), (665, 330), (1240, 330), 335)
    # the bay on the right, under the front gable, with triple windows up and down
    t += siding(935, 372, 1285, 1000)
    t += shake_gable("hg2", (1120, 192), (895, 372), (1340, 372), 380)
    t += f'<rect x="925" y="378" width="370" height="16" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += window(1012, 410, 1212, 552, cols=3) + window(1015, 698, 1212, 884, cols=3)
    # the first floor on the left, its shed roof, the stone base and the wide window
    t += siding(178, 605, 935, 1000)
    t += f'<polygon points="200,486 760,486 690,600 132,600" fill="{ROOF}" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += snow_on(((200, 486), (740, 486)), 40)
    t += f'<rect x="128" y="596" width="560" height="20" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += stones(178, 896, 672, 1000, 4)
    t += window(318, 664, 578, 884, cols=3)
    # the porch: its gable on two square columns, the door with a sidelight and a transom
    t += f'<rect x="722" y="700" width="134" height="286" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += window(734, 710, 842, 732, cols=4, mullion_grid=(1, 1), sashes=False)
    t += f'<rect x="734" y="748" width="70" height="236" fill="{DOOR}" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += f'<rect x="746" y="764" width="46" height="96" fill="{LIT}" stroke="{NAVY}" stroke-width="2.5"/>'
    t += f'<rect x="814" y="752" width="28" height="226" fill="{LIT}" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += f'<circle cx="794" cy="880" r="5" fill="{YEL}" stroke="{NAVY}" stroke-width="2.5"/>'
    t += wreath(769, 812, 24)
    t += shake_gable("hg3", (866, 470), (610, 632), (1082, 632), 636)
    t += f'<rect x="630" y="634" width="432" height="26" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>'
    for c in (696, 992):
        t += (f'<rect x="{c - 27}" y="660" width="54" height="326" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>'
              f'<rect x="{c - 33}" y="656" width="66" height="16" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>'
              f'<rect x="{c - 33}" y="962" width="66" height="26" fill="{TRIM}" stroke="{NAVY}" stroke-width="{OW}"/>')
    # porch floor and two steps down to the walk
    t += f'<rect x="652" y="984" width="394" height="18" fill="#d9d4cb" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += f'<rect x="704" y="1000" width="290" height="18" fill="#d9d4cb" stroke="{NAVY}" stroke-width="{OW}"/>'
    t += '<rect x="712" y="1003" width="274" height="6" fill="#fff"/>'
    # holiday lights along the porch gable and the shed roof's eave
    t += string_lights(616, 640, 866, 478, 18, 6, 11) + string_lights(866, 478, 1076, 640, 18, 5, 11)
    t += string_lights(140, 616, 400, 616, 26, 5, 11) + string_lights(400, 616, 640, 616, 26, 5, 11)
    t += '</g>'
    # snowy shrubs along the stone base
    for x, w in ((cx_(230), 100), (cx_(420), 120), (cx_(600), 88)):
        y = base + 4
        t += (f'<path d="M{x - w / 2:.0f},{y} Q{x - w / 2:.0f},{y - w * .7:.0f} {x:.0f},{y - w * .72:.0f} Q{x + w / 2:.0f},{y - w * .7:.0f} {x + w / 2:.0f},{y} Z" fill="#3f7a52" stroke="{NAVY}" stroke-width="{SW}"/>'
              f'<path d="M{x - w * .42:.0f},{y - w * .32:.0f} Q{x:.0f},{y - w * .95:.0f} {x + w * .42:.0f},{y - w * .32:.0f} Q{x:.0f},{y - w * .5:.0f} {x - w * .42:.0f},{y - w * .32:.0f} Z" fill="#fff" stroke="{NAVY}" stroke-width="2"/>')
    return t


def scene_holiday_curb():
    ppm, base = PPM_CURB, GROUND_CURB
    gy = 840                                   # where the carts and the neighbor stand, at the curb
    b = (f'<defs><linearGradient id="winter" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dce8f1"/>'
         f'<stop offset="1" stop-color="#f1f5f8"/></linearGradient></defs><rect width="{W}" height="{H}" fill="url(#winter)"/>')
    # the house, its ridge 8.5 m up; it runs off the left edge and on behind the panel
    b += house_reference(base)
    place("building", cx_(135), REF_Y + 160 * REF_K, cx_(1830), base, size=8.4 * ppm, bleed=True, label="house")
    # snowy lawn, the walk from the steps, the driveway to the garage, the curb and the street
    b += f'<rect x="-10" y="{base}" width="{W + 20}" height="{H - base + 10}" fill="{SNOW}" stroke="{NAVY}" stroke-width="{SW}"/>'
    b += f'<path d="M{cx_(720):.0f},{base + 15} L{cx_(980):.0f},{base + 15} L{cx_(1010):.0f},{gy + 14} L{cx_(690):.0f},{gy + 14} Z" fill="#e6ecf0" stroke="{NAVY}" stroke-width="{SW}"/>'
    b += f'<path d="M{cx_(1300):.0f},{base} L{W + 10},{base} L{W + 10},{gy + 14} L{cx_(1240):.0f},{gy + 14} Z" fill="#e6ecf0" stroke="{NAVY}" stroke-width="{SW}"/>'
    b += f'<rect x="-10" y="{gy + 14}" width="{W + 20}" height="12" fill="#d9e1e7" stroke="{NAVY}" stroke-width="{SW}"/>'
    b += f'<rect x="-10" y="{gy + 26}" width="{W + 20}" height="{H - gy}" fill="#c9d3db" stroke="{NAVY}" stroke-width="{SW}"/>'
    s = s_person(PPM_FIGURES, 1.75)
    cs = 1.1 * PPM_FIGURES / 222
    px = 497
    rec_x = px + 62 * s + 52 * cs              # the reaching hand on the near edge of the lid
    trash_x = rec_x + 145
    top_t = gy - 4 - 188 * cs
    b += focal_group(
        cart_m(rec_x, gy, PPM_FIGURES, BLUE, "#3b7aa5", True)
        + cart_m(trash_x, gy - 4, PPM_FIGURES, "#2b3556", "#1f2a44")
        + person(px, gy + 3, s, shirt=RED, pants="#2b3556", skin=SKIN_DARK, hat="beanie", cap="#2f7a3f", arm="reach"),
        "a neighbor sets the recycling cart out by the curb, in front of the house", 4)
    b += snow_cap(trash_x, top_t - 2, 120 * cs)
    b += flakes(2, 22, (40, 30, 900, 150)) + flakes(5, 14, (40, 300, 900, 640))
    b += panel(*PANEL)
    return b
