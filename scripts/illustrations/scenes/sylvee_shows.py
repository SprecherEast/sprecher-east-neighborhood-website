"""Big-name shows at the Sylvee, across town, each told by its instrument rather than by people: a
hip-hop night as a DJ deck with a spinning record and a microphone under the lights, an acoustic-led
rock tour as an acoustic guitar and a drum lettered with the tour's name. No performer, logo or likeness
is drawn. Close up and at one scale; the top-left corner stays dark and clear for the date badge.
The panel carries the facts and says it is across town."""
from ..parts import *

ROOM = "#1c2236"
STAGE = 720        # the stage floor


def lights(beam, xs, top=60):
    """Stage lights hung along the top right, their beams falling to the stage floor."""
    g = f'<rect x="{min(xs) - 60}" y="{top}" width="{max(xs) - min(xs) + 120}" height="18" fill="#4a5168" {O}/>'
    for k, lx in enumerate(xs):
        g += f'<path d="M{lx},{top + 40} L{lx - 140 + k * 40},{STAGE} L{lx - 20 + k * 40},{STAGE} Z" fill="{beam}" opacity=".16"/>'
        g += f'<rect x="{lx - 18}" y="{top + 14}" width="36" height="30" rx="5" fill="#111827" {O}/><circle cx="{lx}" cy="{top + 40}" r="10" fill="{beam}"/>'
    return g


def floor():
    return (f'<rect x="-10" y="{STAGE}" width="{SCENE_WIDTH + 20}" height="{H - STAGE + 10}" fill="#2c3350" {O}/>'
            + "".join(f'<path d="M{x},{STAGE} L{x - 60},{H}" stroke="#3a4262" stroke-width="3"/>' for x in range(80, SCENE_WIDTH, 140)))


def dj_deck(x, y, ppm, w=.62):
    """A turntable w metres wide on a stand at y, seen from a little above: the platter with a record
    and its label, the tone arm, two knobs. Sound rings come off the record."""
    W_ = w * ppm; D = W_ * .55
    place("deck", x, y - D - .1 * ppm, x + W_, y, size=W_)
    g = f'<rect x="{x + 30:g}" y="{y - .12 * ppm:g}" width="{W_ - 60:g}" height="{H - y + .12 * ppm + 10:g}" fill="#111827" {O}/>'  # the stand
    g += f'<rect x="{x:g}" y="{y - D:g}" width="{W_:g}" height="{D:g}" rx="18" fill="#3a4160" {O}/>'
    cx, cy, r = x + W_ * .42, y - D / 2, D * .42
    for k in (1.9, 1.55, 1.25):                                            # sound rings
        g += f'<ellipse cx="{cx:g}" cy="{cy:g}" rx="{r * k:g}" ry="{r * k * .5:g}" fill="none" stroke="#7fb3e0" stroke-width="5" opacity="{.9 - k * .35:.2f}"/>'
    g += f'<ellipse cx="{cx:g}" cy="{cy:g}" rx="{r:g}" ry="{r * .62:g}" fill="#0f1322" {O}/>'
    g += "".join(f'<ellipse cx="{cx:g}" cy="{cy:g}" rx="{r * f:g}" ry="{r * .62 * f:g}" fill="none" stroke="#2b3350" stroke-width="3"/>' for f in (.85, .7, .55))
    g += f'<ellipse cx="{cx:g}" cy="{cy:g}" rx="{r * .3:g}" ry="{r * .19:g}" fill="{RED}" {O}/>'
    g += f'<path d="M{x + W_ - 40:g},{y - D + 36:g} L{x + W_ - 60:g},{cy + 10:g} L{cx + r * .45:g},{cy + 4:g}" fill="none" stroke="#c6cdd9" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>'
    for k in range(2):
        g += f'<circle cx="{x + W_ - 44:g}" cy="{y - 40 - k * 46:g}" r="14" fill="#c6cdd9" {O}/>'
    return g


def mic_stand(x, y, h):
    """A microphone on a straight stand h pixels tall standing at (x, y)."""
    return (f'<path d="M{x - 50:g},{y:g} L{x:g},{y - 24:g} L{x + 50:g},{y:g}" fill="none" stroke="#9aa3b2" stroke-width="8"/>'
            f'<path d="M{x:g},{y - 20:g} L{x:g},{y - h:g}" stroke="#9aa3b2" stroke-width="10"/>'
            f'<rect x="{x - 22:g}" y="{y - h - 90:g}" width="44" height="96" rx="22" fill="#4a5168" {O}/>'
            f'<rect x="{x - 26:g}" y="{y - h - 100:g}" width="52" height="56" rx="26" fill="#9aa3b2" {O}/>'
            + "".join(f'<path d="M{x - 20:g},{y - h - 86 + k * 12:g} l40,0" stroke="#6b7280" stroke-width="3"/>' for k in range(3)))


def acoustic_guitar(x, y, ppm, h=1.02, tilt=0):
    """An acoustic guitar h metres long standing on its end at (x, y), seen from the front: a wooden
    body with a round sound hole and bridge, the neck and headstock above; tilted by `tilt` degrees."""
    L = h * ppm
    place("guitar", x - .22 * L, y - L, x + .22 * L, y, size=L)
    lo = (x, y - .2 * L, .2 * L, .19 * L)                                 # lower bout
    up = (x, y - .48 * L, .15 * L, .13 * L)                               # upper bout
    g = f'<g transform="rotate({tilt} {x:g} {y:g})">'
    g += f'<rect x="{x - 11:g}" y="{y - L:g}" width="22" height="{.45 * L:g}" fill="#6b4b3a" {O}/>'
    g += "".join(f'<path d="M{x - 11:g},{y - L + .1 * L + k * .055 * L:g} l22,0" stroke="#d9c7a4" stroke-width="3"/>' for k in range(6))
    g += f'<rect x="{x - 20:g}" y="{y - L - 14:g}" width="40" height="{.1 * L:g}" rx="7" fill="#3b2a20" {O}/>'
    g += "".join(f'<ellipse cx="{cx:g}" cy="{cy:g}" rx="{rx + SW:g}" ry="{ry + SW:g}" fill="{NAVY}"/>' for cx, cy, rx, ry in (lo, up))
    g += "".join(f'<ellipse cx="{cx:g}" cy="{cy:g}" rx="{rx:g}" ry="{ry:g}" fill="#d9a35b"/>' for cx, cy, rx, ry in (lo, up))
    g += f'<rect x="{x - .1 * L:g}" y="{y - .42 * L:g}" width="{.2 * L:g}" height="{.12 * L:g}" fill="#d9a35b"/>'   # the waist
    g += f'<circle cx="{x:g}" cy="{y - .36 * L:g}" r="{.065 * L:g}" fill="#2b1d14" stroke="#8b5a2b" stroke-width="5"/>'
    g += f'<rect x="{x - .07 * L:g}" y="{y - .15 * L:g}" width="{.14 * L:g}" height="{.025 * L:g}" rx="4" fill="#3b2a20"/>'
    g += "".join(f'<path d="M{x - 7 + k * 3:g},{y - L:g} L{x - 7 + k * 3:g},{y - .14 * L:g}" stroke="#eef2f6" stroke-width="1.5"/>' for k in range(6))
    return g + "</g>"


def kick_drum(x, y, ppm, lines, d=.66):
    """A bass drum d metres across standing on the floor at y, centred on x, its front head lettered
    with `lines` in plain type."""
    r = d / 2 * ppm
    place("drum", x - r, y - 2 * r, x + r, y, size=2 * r)
    g = f'<circle cx="{x:g}" cy="{y - r:g}" r="{r:g}" fill="#8b2e2a" {O}/><circle cx="{x:g}" cy="{y - r:g}" r="{r - 16:g}" fill="#f5ede1" {O}/>'
    n = len(lines); band = (2 * r - 70) / n
    for i, t in enumerate(lines):
        y0 = y - 2 * r + 35 + i * band
        g += text_in(t, (x - r * .8, y0, x + r * .8, y0 + band), 46, role="lettering")
    return g


def string_lights(x0, x1, y, sag, n):
    """A sagging string of warm bulbs from x0 to x1 at height y."""
    g = f'<path d="M{x0},{y} Q{(x0 + x1) / 2:g},{y + 2 * sag} {x1},{y}" fill="none" stroke="#4a5168" stroke-width="3"/>'
    for k in range(1, n):
        t = k / n; bx = x0 + (x1 - x0) * t; by = y + 4 * sag * t * (1 - t)
        g += f'<circle cx="{bx:g}" cy="{by + 10:g}" r="9" fill="#f2b632"/><circle cx="{bx:g}" cy="{by + 10:g}" r="18" fill="#f2b632" opacity=".18"/>'
    return g


def scene_atmosphere():
    p = 1150                                                               # a close view of the deck
    b = f'<rect width="{W}" height="{H}" fill="{ROOM}"/>'
    c = lights("#7fb3e0", (520, 680, 840)) + floor()
    c += mic_stand(170, STAGE + 120, 240)
    c += focal(dj_deck(310, STAGE + 80, p, .54), "a DJ deck with a spinning record")
    for k, (nx, ny) in enumerate(((560, 360), (660, 300), (760, 370))):       # notes rising off the record
        c += f'<ellipse cx="{nx}" cy="{ny}" rx="18" ry="13" fill="#7fb3e0" transform="rotate(-20 {nx} {ny})"/><path d="M{nx + 16},{ny} l0,-70 l26,14" fill="none" stroke="#7fb3e0" stroke-width="6"/>'
    return b + lowered(c, 1) + panel(["Atmosphere", "at the Sylvee"], ["Fri., Jan. 15", "Doors 6, show 6:45", "All ages", "Across town"])


def scene_needtobreathe():
    """The band's Long Surrender tour, an acoustic-led Americana and rock record: acoustic guitars on
    stands, a stool and a microphone under warm string lights, the kick drum lettered with the tour's
    name in plain type. No logo or performer is drawn."""
    p = 560                                                                # guitars, drum and stool at one scale
    b = f'<rect width="{W}" height="{H}" fill="{ROOM}"/>'
    c = floor()
    c += string_lights(440, 940, 70, 40, 9) + string_lights(440, 940, 190, 30, 7)
    c += kick_drum(735, STAGE + 60, p, ["THE LONG", "SURRENDER", "TOUR"])
    c += f'<rect x="300" y="{STAGE - 160}" width="150" height="18" rx="6" fill="#8b6a46" {O}/>'      # a stool
    c += f'<path d="M318,{STAGE - 142} L300,{STAGE + 60} M432,{STAGE - 142} L450,{STAGE + 60} M310,{STAGE - 20} L440,{STAGE - 20}" stroke="#6b4b3a" stroke-width="10"/>'
    c += mic_stand(190, STAGE + 120, 220)
    c += acoustic_guitar(520, STAGE + 110, p, tilt=-4)
    c = focal_group(c, "acoustic guitar and the tour drum", 2)
    return b + lowered(c, 1) + panel(["NEEDTOBREATHE", "at the Sylvee"], ["Thu., Feb. 25", "Doors 5:30, show 7", "All ages", "Across town"])
