"""Big-name shows at the Sylvee, across town: the venue's stage under a lighting truss, the act
performing and the crowd in front. Each act is drawn as its kind of show (a hip-hop set with a DJ
and an MC; a rock band with guitars and drums), never as the real performers and with no logo. The
panel carries the facts and says it is across town."""
from ..parts import *
from ..props import s_person

ROOM = "#232a40"; DECK = "#141a2b"
PPM = 150          # pixels per metre, before the event scene is lowered
STAGE_Y = 640      # top of the stage deck


def stage_and_truss(x0, x1, ppm, beam, register=True):
    """The stage deck 1.2 m high from x0 to x1 and a truss of lights above it, beams in `beam`."""
    deck = 1.2 * ppm
    if register:
        place("stage", x0, 70, x1, STAGE_Y + deck)
    g = f'<rect x="{x0}" y="{STAGE_Y}" width="{x1 - x0}" height="{deck:g}" fill="{DECK}" {O}/>'
    g += f'<rect x="{x0}" y="{STAGE_Y}" width="{x1 - x0}" height="12" fill="#3a4160" {O}/>'
    g += f'<rect x="{x0 + 20}" y="90" width="{x1 - x0 - 40}" height="22" fill="#6b7280" {O}/>'
    g += "".join(f'<path d="M{x:g},90 l22,22 M{x + 22:g},90 l-22,22" stroke="{NAVY}" stroke-width="3"/>' for x in range(x0 + 20, x1 - 40, 44))
    n = 6
    for k in range(n):
        lx = x0 + 60 + k * (x1 - x0 - 120) / (n - 1)
        g += f'<path d="M{lx:g},120 L{lx - 90 + k * 36:g},{STAGE_Y} L{lx - 20 + k * 36:g},{STAGE_Y} Z" fill="{beam}" opacity=".18"/>'
        g += f'<rect x="{lx - 14:g}" y="112" width="28" height="26" rx="4" fill="#111827" {O}/><circle cx="{lx:g}" cy="134" r="8" fill="{beam}"/>'
    return g


def crowd(y, n, x0, x1):
    """The crowd seen from behind: heads and shoulders along the bottom, in dark tones."""
    g = ""
    for i in range(n):
        x = x0 + i * (x1 - x0) / (n - 1)
        dy = (i * 37) % 30
        sh = "#0f1322" if i % 2 else "#1b2236"
        g += f'<path d="M{x - 60:g},{y + 40} Q{x - 58:g},{y - 40 + dy:g} {x:g},{y - 44 + dy:g} Q{x + 58:g},{y - 40 + dy:g} {x + 60:g},{y + 40} Z" fill="{sh}" stroke="#3a4160" stroke-width="2"/>'
        g += f'<circle cx="{x:g}" cy="{y - 76 + dy:g}" r="30" fill="{sh}" stroke="#3a4160" stroke-width="2"/>'
        if i % 3 == 1:                                                     # a raised hand
            g += f'<path d="M{x + 30:g},{y - 40 + dy:g} L{x + 54:g},{y - 150 + dy:g}" stroke="{sh}" stroke-width="18" stroke-linecap="round"/>'
    return g


def microphone(x, y):
    return f'<path d="M{x},{y} l0,-18" stroke="#9aa3b2" stroke-width="5"/><ellipse cx="{x}" cy="{y - 24}" rx="7" ry="10" fill="#6b7280" {O}/>'


def turntables(x, y, ppm):
    """A DJ table 1.6 m wide, 1 m high, with two turntables, standing on the deck at y."""
    w, h = 1.6 * ppm, 1.0 * ppm
    place("table", x - w / 2, y - h, x + w / 2, y, size=w)
    g = f'<rect x="{x - w / 2:g}" y="{y - h:g}" width="{w:g}" height="{h:g}" fill="#111827" {O}/>'
    for k in (-1, 1):
        g += f'<ellipse cx="{x + k * w / 4:g}" cy="{y - h + 2:g}" rx="{.3 * ppm:g}" ry="{.07 * ppm:g}" fill="#3a4160" {O}/>'
    return g


def guitar(x, y, s, body="#c0392b"):
    """An electric guitar held across the body; (x, y) is the person's feet, s their scale."""
    bx, by = x - 6 * s, y - 112 * s
    return (f'<path d="M{bx:g},{by:g} L{bx + 70 * s:g},{by - 52 * s:g}" stroke="{NAVY}" stroke-width="{9 * s:g}" stroke-linecap="round"/>'
            f'<path d="M{bx:g},{by:g} L{bx + 70 * s:g},{by - 52 * s:g}" stroke="#8b6a46" stroke-width="{5 * s:g}" stroke-linecap="round"/>'
            f'<ellipse cx="{bx:g}" cy="{by:g}" rx="{24 * s:g}" ry="{17 * s:g}" fill="{body}" transform="rotate(-30 {bx:g} {by:g})" {O}/>')


def drum_kit(x, y, ppm):
    """A drum kit on the deck at y, centred on x: bass drum, two toms, a snare and two cymbals."""
    r = .32 * ppm
    g = f'<circle cx="{x:g}" cy="{y - r:g}" r="{r:g}" fill="#e3dcc8" {O}/><circle cx="{x:g}" cy="{y - r:g}" r="{r * .7:g}" fill="none" stroke="#c0392b" stroke-width="6"/>'
    for k in (-1, 1):
        g += f'<rect x="{x + k * .32 * ppm - .14 * ppm:g}" y="{y - 2 * r - .22 * ppm:g}" width="{.28 * ppm:g}" height="{.2 * ppm:g}" rx="4" fill="#c0392b" {O}/>'
        cx = x + k * .7 * ppm
        g += f'<path d="M{cx:g},{y:g} L{cx:g},{y - 1.15 * ppm:g}" stroke="#9aa3b2" stroke-width="4"/>'
        g += f'<ellipse cx="{cx:g}" cy="{y - 1.15 * ppm:g}" rx="{.25 * ppm:g}" ry="{.05 * ppm:g}" fill="{YEL}" {O}/>'
    return g


def scene_atmosphere():
    """A closer view than the band's: the MC large at the front edge of the stage, the DJ behind."""
    b = f'<rect width="{W}" height="{H}" fill="{ROOM}"/>'
    p = 210
    c = stage_and_truss(250, 935, p, "#7fb3e0", register=False)
    s_mc, s_dj = s_person(p, 1.78), s_person(p, 1.74)
    c += person(740, STAGE_Y - 40, s_dj, shirt="#ffffff", pants="#111827", skin=SKIN_LIGHT, hair="#5a3a22", arm="reach", flip=True)
    c += turntables(740, STAGE_Y - 34, p)
    c += person(470, STAGE_Y + 10, s_mc, shirt="#111827", pants="#2b3556", skin=SKIN_DARKEST, hair="#1f1a17", arm="wave", cap=RED)
    c += microphone(470 + 46 * s_mc, STAGE_Y + 10 - 205 * s_mc)
    c = focal_group(c, "the MC and DJ set on stage", 3)
    c += crowd(905, 5, 300, 900)
    return b + lowered(c) + panel(["Atmosphere", "at the Sylvee"], ["Fri., Jan. 15", "Doors 6, show 6:45", "All ages", "Across town"])


def scene_needtobreathe():
    b = f'<rect width="{W}" height="{H}" fill="{ROOM}"/>'
    c = stage_and_truss(250, 935, PPM, YEL)
    c += drum_kit(600, STAGE_Y + 4, PPM)
    s1, s2 = s_person(PPM, 1.8), s_person(PPM, 1.76)
    c += person(390, STAGE_Y + 4, s1, shirt="#4f8fc0", pants="#111827", skin=SKIN_LIGHTEST, hair="#8a5a2b", arm="none")
    c += guitar(390, STAGE_Y + 4, s1)
    c += person(820, STAGE_Y + 4, s2, shirt="#111827", pants="#2b3556", skin=SKIN_DARK, hair="#1f1a17", arm="none", flip=True)
    c += guitar(820, STAGE_Y + 4, s2, body="#e3dcc8")
    c = focal_group(c, "the band on stage", 3)
    c += crowd(900, 8, 230, 935)
    return b + lowered(c) + panel(["NEEDTOBREATHE", "at the Sylvee"], ["Thu., Feb. 25", "Doors 5:30, show 7", "All ages", "Across town"])
