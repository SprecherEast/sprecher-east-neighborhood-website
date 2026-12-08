"""Big-name shows at the Sylvee, across town, each told by its instrument rather than by people: a
hip-hop night as a DJ deck with a spinning record and a microphone under the lights, a rock night
as an electric guitar on its stand in front of an amplifier stack. No performer, logo or likeness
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


def amp_stack(x, y, ppm, w=.75, h=1.25):
    """Two amplifier cabinets stacked, w by h metres, standing on y from x: a grille cloth with four
    speaker cones in the lower one, a head with knobs on top."""
    W_, H_ = w * ppm, h * ppm
    place("amp", x, y - H_, x + W_, y, size=H_)
    head = .22 * H_
    g = f'<rect x="{x:g}" y="{y - H_ + head:g}" width="{W_:g}" height="{H_ - head:g}" rx="8" fill="#111827" {O}/>'
    g += f'<rect x="{x + 16:g}" y="{y - H_ + head + 16:g}" width="{W_ - 32:g}" height="{H_ - head - 32:g}" fill="#2b2b36"/>'
    q = (H_ - head - 32) / 2
    for i in range(2):
        for j in range(2):
            g += f'<circle cx="{x + 16 + (W_ - 32) * (.25 + .5 * i):g}" cy="{y - H_ + head + 16 + q * (.5 + j):g}" r="{q * .38:g}" fill="#3a3f4a" {O}/>'
    g += f'<rect x="{x:g}" y="{y - H_:g}" width="{W_:g}" height="{head - 6:g}" rx="8" fill="#111827" {O}/>'
    g += f'<rect x="{x + 16:g}" y="{y - H_ + 14:g}" width="{W_ - 32:g}" height="{head - 34:g}" fill="{YEL}" opacity=".85"/>'
    g += "".join(f'<circle cx="{x + 40 + k * (W_ - 80) / 5:g}" cy="{y - H_ + head / 2 - 3:g}" r="9" fill="#111827"/>' for k in range(6))
    return g


def guitar_on_stand(x, y, ppm, h=1.0, body="#c0392b"):
    """An electric guitar h metres long resting upright on a floor stand at (x, y), seen from the front."""
    L = h * ppm
    place("guitar", x - .2 * L, y - L, x + .2 * L, y, size=L)
    g = f'<path d="M{x - 60:g},{y:g} L{x:g},{y - .3 * L:g} L{x + 60:g},{y:g} M{x:g},{y - .3 * L:g} L{x:g},{y - .55 * L:g}" fill="none" stroke="#9aa3b2" stroke-width="7"/>'
    g += f'<rect x="{x - 12:g}" y="{y - L:g}" width="24" height="{.6 * L:g}" fill="#8b6a46" {O}/>'                 # neck
    g += "".join(f'<path d="M{x - 12:g},{y - L + .08 * L + k * .07 * L:g} l24,0" stroke="#d9c7a4" stroke-width="3"/>' for k in range(7))
    g += f'<rect x="{x - 22:g}" y="{y - L - 10:g}" width="44" height="{.1 * L:g}" rx="8" fill="#111827" {O}/>'  # headstock
    bx, by = x, y - .26 * L
    lobes = ((bx, by + .06 * L, .2 * L, .15 * L), (bx - .02 * L, by - .11 * L, .15 * L, .11 * L))
    g += "".join(f'<ellipse cx="{cx:g}" cy="{cy:g}" rx="{rx + SW:g}" ry="{ry + SW:g}" fill="{NAVY}"/>' for cx, cy, rx, ry in lobes)
    g += "".join(f'<ellipse cx="{cx:g}" cy="{cy:g}" rx="{rx:g}" ry="{ry:g}" fill="{body}"/>' for cx, cy, rx, ry in lobes)
    g += f'<path d="M{bx + .06 * L:g},{by - .2 * L:g} q{.1 * L:g},{.04 * L:g} {.07 * L:g},{.12 * L:g}" fill="{ROOM}" stroke="{NAVY}" stroke-width="{SW}"/>'  # the cutaway
    g += f'<path d="M{bx - .16 * L:g},{by + .02 * L:g} Q{bx - .14 * L:g},{by + .16 * L:g} {bx - .02 * L:g},{by + .14 * L:g} L{bx - .04 * L:g},{by - .02 * L:g} Z" fill="#f5ede1" {O}/>'  # pickguard
    g += f'<rect x="{bx - .1 * L:g}" y="{by - .02 * L:g}" width="{.2 * L:g}" height="14" rx="5" fill="#111827"/><rect x="{bx - .1 * L:g}" y="{by + .07 * L:g}" width="{.2 * L:g}" height="14" rx="5" fill="#111827"/>'
    g += "".join(f'<circle cx="{bx + .1 * L:g}" cy="{by + .1 * L + k * .035 * L:g}" r="8" fill="#f2b632" {O}/>' for k in range(2))
    g += "".join(f'<path d="M{x - 8 + k * 5:g},{y - L:g} L{x - 8 + k * 5:g},{by + .12 * L:g}" stroke="#e3e8ef" stroke-width="1.5"/>' for k in range(4))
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
    p = 520                                                                # guitar and amp at one scale
    b = f'<rect width="{W}" height="{H}" fill="{ROOM}"/>'
    c = lights(YEL, (540, 690, 840)) + floor()
    c += amp_stack(520, STAGE + 60, p)
    c += guitar_on_stand(450, STAGE + 120, p)
    c = focal_group(c, "a guitar and its amplifier", 2)
    c += mic_stand(160, STAGE + 130, 200)
    return b + lowered(c, 1) + panel(["NEEDTOBREATHE", "at the Sylvee"], ["Thu., Feb. 25", "Doors 5:30, show 7", "All ages", "Across town"])
