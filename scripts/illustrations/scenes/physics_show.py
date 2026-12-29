"""The Wonders of Physics, UW-Madison's free show in Chamberlin Hall (wonders.physics.wisc.edu/annual-shows):
a presenter in a lab coat fires a smoke ring from the vortex cannon out over families in the lecture hall.

Drawn from the program's own photographs (wonders.physics.wisc.edu/pictures and annual-shows) and UW-Madison
News's of the 2023 show: the pleated grey-brown curtain with the show's arched sign, the pale wood demo table
with its long ruler, the cannon made of a white trash can, the ring hanging in the air, the white desks and the
rows of heads. No presenter is drawn from life. The curtain's top-left corner stays clear for the date badge.
"""
from ..parts import *
from ..props import s_person
from ..table import arm

PANEL = (["Wonders of", "Physics"], ["Feb. 13, 14, 20 and 21", "1 and 4 p.m.", "Free, ticket needed", "Sign-up opens Jan. 1", "Chamberlin Hall, UW"])
CURTAIN, FOLD, FOLD2 = "#85776c", "#6f6259", "#988a7e"
PALE_WOOD = "#e2c48f"
PPM = 236


def curtain(floor):
    """The hall's back wall: pleated curtains under a pale wall, and the floor of the stage."""
    g = f'<rect width="{W}" height="40" fill="#e7e2da"/><rect x="-10" y="36" width="{W + 20}" height="{floor - 36}" fill="{CURTAIN}" {O}/>'
    for k, x in enumerate(range(0, W, 46)):
        g += f'<path d="M{x},38 q{6 if k % 2 else -5},{(floor - 38) / 2:g} 0,{floor - 38}" fill="none" stroke="{FOLD}" stroke-width="7"/><path d="M{x + 20},38 V{floor}" stroke="{FOLD2}" stroke-width="5"/>'
    return g + f'<rect x="-10" y="{floor}" width="{W + 20}" height="{H - floor + 10}" fill="#d8d2c8" {O}/>'


def show_sign(x0, y0, x1, y1):
    """The show's sign on the curtain, a pale board with a bowed top and bottom, its name in plain lettering."""
    mid, bow = (x0 + x1) / 2, 26
    g = f'<path d="M{x0},{y0 + bow} Q{mid},{y0 - bow} {x1},{y0 + bow} L{x1 - 12},{y1} Q{mid},{y1 - 2 * bow} {x0 + 12},{y1} Z" fill="#eef1f4" {O}/>'
    h = (y1 - y0 - 24) / 2
    return g + text_in("THE WONDERS", (x0 + 20, y0 + 8, x1 - 20, y0 + 8 + h), 50, fill="#c0392b", role="lettering") + text_in("OF PHYSICS", (x0 + 20, y0 + 2 + h, x1 - 20, y0 + 2 + 2 * h), 50, role="lettering")


def demo_table(x0, x1, top, floor):
    """The long demo table: a pale wood front, a dark top, the ruler, and apparatus standing on it."""
    g = f'<rect x="{x0 + 14}" y="{top}" width="{x1 - x0 - 28}" height="{floor - top}" fill="{PALE_WOOD}" {O}/>' + "".join(f'<path d="M{x},{top + 26} V{floor}" stroke="#c7a368" stroke-width="4"/>' for x in range(x0 + 110, x1 - 40, 110))
    g += f'<rect x="{x0}" y="{top - 14}" width="{x1 - x0}" height="26" rx="4" fill="#4a4f5c" {O}/>'
    # the ruler along the front edge, and a coil, clear of the presenter
    g += f'<rect x="{x0 + 26}" y="{top - 26}" width="200" height="12" fill="#fbf8f1" stroke="{NAVY}" stroke-width="2"/>' + "".join(f'<path d="M{x},{top - 26} v7" stroke="{NAVY}" stroke-width="2"/>' for x in range(x0 + 46, x0 + 220, 20))
    g += f'<rect x="{x1 - 74}" y="{top - 124}" width="44" height="110" fill="#b5652a" {O}/>' + "".join(f'<path d="M{x1 - 74},{y} h44" stroke="#8a4a1c" stroke-width="4"/>' for y in range(top - 112, top - 20, 13)) + f'<rect x="{x1 - 94}" y="{top - 152}" width="84" height="30" rx="15" fill="#c9d0dc" {O}/>'
    place("demo table", x0, top - 152, x1, floor)
    return g


def smoke_ring(x, y, rx, ry):
    """A ring of smoke hanging in the air, seen at a slant: soft outside, curling inside."""
    g = f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="none" stroke="#f4f6f8" stroke-width="40" opacity=".32"/><ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="none" stroke="#ffffff" stroke-width="24" opacity=".92"/>'
    g += "".join(f'<ellipse cx="{x}" cy="{y}" rx="{rx + d}" ry="{ry + d}" fill="none" stroke="#aab4c2" stroke-width="3" stroke-dasharray="{a}" opacity=".9"/>' for d, a in ((-6, "46 20"), (6, "30 26")))
    place("smoke ring", x - rx - 20, y - ry - 20, x + rx + 20, y + ry + 20)
    return g


def presenter(x, y, s):
    """The presenter behind the cannon, in a lab coat and safety glasses, pointing it left over the seats."""
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    g = person(x, y, s, shirt="#ffffff", pants="#2b3556", skin=SKIN_DARK, arm="none")
    g += f'<g transform="translate({x},{y}) scale({s:.3f})"><path d="M-21,-112 L-25,-52 Q0,-46 25,-52 L21,-112 Z" fill="#fff" {o}/><path d="M0,-168 V-50" stroke="{NAVY}" stroke-width="{SW / s:.2f}"/><path d="M-9,-170 L0,-146 L9,-170 Z" fill="{RED}" {o}/>'
    g += f'<rect x="-12" y="-194" width="11" height="8" rx="3" fill="{GLASS}" {o}/><rect x="1" y="-194" width="11" height="8" rx="3" fill="{GLASS}" {o}/></g>'
    # the cannon: a white trash can on its side, a sheet stretched over its back
    mx, my, bx, by = x - 214, y - 262, x - 44, y - 240
    g += arm(((x + 20 * s, y - 158 * s), (x + 50, y - 232), (x - 74, y - 196)), "#ffffff", SKIN_DARK, s)
    g += f'<path d="M{mx},{my - 60} L{bx},{by - 42} Q{bx + 18},{by} {bx},{by + 42} L{mx},{my + 60} Z" fill="#fbfbfa" {O}/><path d="M{bx},{by - 42} Q{bx + 18},{by} {bx},{by + 42} Q{bx - 12},{by} {bx},{by - 42} Z" fill="#8fb0c4" {O}/>'
    g += f'<ellipse cx="{mx}" cy="{my}" rx="22" ry="60" fill="#dfe4ea" {O}/><ellipse cx="{mx}" cy="{my}" rx="11" ry="32" fill="#3b4254" {O}/><path d="M{mx + 44},{my - 54} Q{mx + 60},{my} {mx + 44},{my + 55}" fill="none" stroke="#c5ccd6" stroke-width="5"/>'
    g += "".join(f'<circle cx="{mx - dx}" cy="{my + dy}" r="{r}" fill="#fff" opacity="{o_}"/>' for dx, dy, r, o_ in ((44, -8, 15, .8), (66, 10, 11, .6), (88, -4, 7, .45)))   # a wisp from its mouth
    return g + arm(((x - 20 * s, y - 158 * s), (x - 78, y - 322), (x - 118, y - 292)), "#ffffff", SKIN_DARK, s)


def spectator(x, crown, s, shirt, skin, hair, long=False, hand=None, kind="person", hr=13):
    """Someone in the seats, seen from behind, the top of the head at `crown`; `hand` is a point one arm is raised to."""
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    y = crown + 205 * s
    g = f'<g transform="translate({x},{y:.1f}) scale({s:.3f})">' + person_back(shirt, skin, hair, o, hem=-60, long=long) + '</g>'
    if hand: g += arm(((x + 19 * s, y - 158 * s), ((x + 19 * s + hand[0]) / 2 + 16, (y - 158 * s + hand[1]) / 2 + 10), hand), shirt, skin, s)
    place(kind, x - 26 * s, crown, x + 26 * s, H, size=208 * s)
    return g


def desk(y, bow=16):
    """A long white desk curving across the hall in front of a row of seats."""
    return f'<path d="M-10,{y + bow} Q{W / 2},{y - bow} {W + 10},{y + bow} V{y + bow + 26} Q{W / 2},{y - bow + 26} -10,{y + bow + 26} Z" fill="#f2f0eb" {O}/>'


def scene_physics_show():
    floor = 716
    s, a, k = s_person(PPM, 1.76), s_person(PPM, 1.72), s_person(PPM, 1.28)
    c = show_sign(452, 66, 902, 226) + demo_table(448, 905, 590, floor)
    c += presenter(748, 754, s) + smoke_ring(250, 540, 70, 92)
    c = focal_group(c, "a presenter firing a smoke ring", 3)
    c += desk(742, 10)
    for x, crown, scale, shirt, skin, hair, long, hand, kind in (
            (88, 700, a, "#4f6fb0", SKIN_LIGHT, "#6b4b3a", False, None, "person"), (208, 752, k, "#e0a030", SKIN_DARK, "#2a1d17", False, (272, 690), "child"),
            (340, 712, a, "#8a3f6e", SKIN_DARKEST, "#2a1d17", True, None, "person"), (462, 764, k, "#3a9a5c", SKIN_LIGHTEST, "#c98f4a", True, None, "child"), (584, 716, a, "#d9532f", SKIN_LIGHTEST, "#8a5a2b", False, None, "person")):
        c += spectator(x, crown, scale, shirt, skin, hair, long, hand, kind)
    c += desk(862, 8)
    return curtain(floor) + lowered(c, 1) + panel(*PANEL)
