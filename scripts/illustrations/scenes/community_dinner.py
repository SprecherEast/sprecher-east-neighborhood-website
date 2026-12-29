"""The free MLK community dinner that opens the King Holiday weekend at UW-Madison's Gordon Dining & Event Center
(isthmus.com/events/mlk-community-meal, the organizers' release): neighbors share long tables while others fill
their plates at the buffet.

Drawn from Madison365's photograph of an earlier dinner (red cloths on long tables, blue-grey chairs, a full room,
plates and cups between people talking) and UW Conferences & Events' photographs of Gordon's Symphony Room (the
slatted wood ceiling, the warm wood wall, the tall window at one side). The dishes are from the release: fried
chicken, mashed potatoes, green beans, corn, biscuits, sweet potato pie. No real person is drawn, Dr. King
included. The wall and ceiling at the top left stay clear for the date badge.
"""
from ..parts import *
from ..props import s_person
from ..table import *

PANEL = (["MLK free", "community", "dinner"], ["Fri., Jan. 15", "4:30 to 7 p.m.", "Drop-in buffet", "Gordon Dining Center", "770 W. Dayton St."])
CLOTH, CLOTH2 = "#c8362f", "#a82a25"
NEAR, FAR = 220, 178       # pixels per metre at our table and across the room
METAL, METAL2 = "#8196a8", "#61778a"     # the folding chairs
DISHES = {"chicken": "#c9782f", "potatoes": "#f7e9bd", "beans": "#5f8f4a", "corn": "#f2c53d", "biscuits": "#dba45c"}


def symphony_room(floor):
    """The room: a pale ceiling with runs of wood slats, a wood wall, a tall window at the right, dark outside."""
    g = f'<rect width="{W}" height="{floor}" fill="#b9753f"/>' + "".join(f'<path d="M0,{y} H{W}" stroke="#a5652f" stroke-width="3"/>' for y in range(236, floor, 52))
    g += "".join(f'<path d="M{x},184 V{floor}" stroke="#a5652f" stroke-width="3"/>' for x in range(90, W, 190))
    g += f'<path d="M-10,-10 H{W + 10} V184 H-10 Z" fill="#efe9dd" {O}/>'
    for x0, x1, a, b in ((-60, 210, 120, 300), (330, 560, 380, 540), (720, 960, 640, 790), (1100, 1400, 900, 1080), (1500, 1800, 1160, 1340)):   # slats, running away from us
        g += f'<path d="M{x0},-10 L{a},150 H{b} L{x1},-10 Z" fill="#d9a562" {O}/>' + "".join(f'<path d="M{x0 + (x1 - x0) * t:.0f},-10 L{a + (b - a) * t:.0f},150" stroke="#b27f3f" stroke-width="4"/>' for t in (.2, .4, .6, .8))
    g += window(560, 226, 900, 420, cols=3, mullion_grid=(1, 1), sashes=False, frame=10, glass="#2b3a5e") + "".join(flake(x, y, 4, edge=None) for x, y in ((590, 250), (640, 300), (612, 352), (700, 256), (742, 330), (806, 270), (870, 312), (846, 246), (690, 384)))
    return g + f'<rect x="-10" y="{floor}" width="{W + 20}" height="{H - floor + 10}" fill="#8f949c" {O}/>'


def cloth_table(x0, x1, far, near, skew=26, drop=0):
    """A long table under a red cloth, seen a little from above, its far edge at `far`, its near edge at `near`."""
    g = f'<path d="M{x0 - skew},{near} H{x1 + skew} V{near + drop} H{x0 - skew} Z" fill="{CLOTH2}" {O}/>' if drop else ""
    return g + f'<path d="M{x0},{far} H{x1} L{x1 + skew},{near} H{x0 - skew} Z" fill="{CLOTH}" {O}/>'


def full_plate(x, y, w=86):
    """A dinner plate with chicken, potatoes and beans on it."""
    k = w / 86
    return plate(x, y, w) + (f'<path d="M{x - 26 * k:.0f},{y - 2 * k:.0f} q{4 * k:.0f},{-18 * k:.0f} {22 * k:.0f},{-14 * k:.0f} q{10 * k:.0f},{4 * k:.0f} {4 * k:.0f},{15 * k:.0f} Z" fill="{DISHES["chicken"]}" stroke="{NAVY}" stroke-width="2.5"/>'
        f'<ellipse cx="{x + 11 * k:.0f}" cy="{y - 5 * k:.0f}" rx="{12 * k:.0f}" ry="{8 * k:.0f}" fill="{DISHES["potatoes"]}" stroke="{NAVY}" stroke-width="2.5"/><ellipse cx="{x + 4 * k:.0f}" cy="{y + 4 * k:.0f}" rx="{13 * k:.0f}" ry="{5 * k:.0f}" fill="{DISHES["beans"]}" stroke="{NAVY}" stroke-width="2.5"/>')


def cup(x, y, h=34):
    return f'<path d="M{x - h * .32:.1f},{y - h} H{x + h * .32:.1f} L{x + h * .24:.1f},{y} H{x - h * .24:.1f} Z" fill="#fff" {O}/>'


def buffet(x0, x1, top, floor):
    """The buffet: a white-clothed table with pans of hot food on it."""
    g = f'<rect x="{x0}" y="{top}" width="{x1 - x0}" height="{floor - top}" fill="#f7f1e6" {O}/>' + "".join(f'<path d="M{x},{top + 10} V{floor - 4}" stroke="#dccfb8" stroke-width="4"/>' for x in range(x0 + 34, x1 - 10, 40))
    w = (x1 - x0 - 24) / 4
    for k, dish in enumerate(("chicken", "potatoes", "beans", "corn")):
        x = x0 + 12 + k * w
        g += f'<path d="M{x + 6:.0f},{top - 18} q{w * .22:.0f},-22 {w * .44:.0f},-13 q{w * .24:.0f},-6 {w - 20 - w * .44:.0f},13 Z" fill="{DISHES[dish]}" {O}/><path d="M{x:.0f},{top - 20} h{w - 8:.0f} l-6,22 h{20 - w:.0f} Z" fill="#c9d0dc" {O}/>'
    place("buffet", x0, top - 44, x1, floor)
    return g


def scene_community_dinner():
    floor = 560
    sf, sn, kid = s_person(FAR, 1.72), s_person(NEAR, 1.72), s_person(NEAR, 1.28, 15)
    room = symphony_room(floor)
    # the buffet across the room: two neighbors serve, one hand on a pan's rim, the other on a spoon
    c = at_table(836, 520, sf, "#fbf8f1", SKIN_DARK, "#2a1d17", hidden=93) + at_table(676, 520, sf, "#fbf8f1", SKIN_LIGHTEST, "#8d9099", hidden=93, bun=True)
    c += buffet(590, 905, 520, 652)
    c += arm(((836 - 20 * sf, 520 - 65 * sf), (776, 450), (792, 472)), "#fbf8f1", SKIN_DARK, sf) + outlined("M791,476 L778,494", "#c9d0dc", 5, 2.5)
    c += arm(((836 + 20 * sf, 520 - 65 * sf), (888, 460), (878, 497)), "#fbf8f1", SKIN_DARK, sf) + arm(((676 - 20 * sf, 520 - 65 * sf), (620, 460), (612, 497)), "#fbf8f1", SKIN_LIGHTEST, sf)
    c += arm(((676 + 20 * sf, 520 - 65 * sf), (724, 462), (716, 480)), "#fbf8f1", SKIN_LIGHTEST, sf) + outlined("M715,484 L704,497", "#c9d0dc", 5, 2.5)
    # a table farther back, already full
    for x, shirt, skin, hair, long in ((86, "#4f8fc0", SKIN_LIGHT, "#5a3524", True), (206, "#5d7a4a", SKIN_DARKEST, "#2a1d17", False), (326, "#e0a030", SKIN_LIGHTEST, "#c98f4a", False), (446, "#7d5ba6", SKIN_DARK, "#2a1d17", True)):
        c += at_table(x, 552, sf, shirt, skin, hair, long=long)
    c += cloth_table(44, 500, 552, 600, 14, 40)
    c += "".join(full_plate(x, 574, 60) for x in (90, 206, 326, 442)) + "".join(cup(x, 582, 24) for x in (146, 266, 388))
    for x, shirt, skin, d in ((86, "#4f8fc0", SKIN_LIGHT, 1), (206, "#5d7a4a", SKIN_DARKEST, -1), (326, "#e0a030", SKIN_LIGHTEST, 1), (446, "#7d5ba6", SKIN_DARK, -1)):
        c += arm(((x + d * 21 * sf, 552 - 36 * sf), (x + d * 54, 548), (x + d * 34, 570)), shirt, skin, sf) + arm(((x - d * 21 * sf, 552 - 36 * sf), (x - d * 50, 536), (x - d * 26, 524)), shirt, skin, sf)
    # our table: neighbors on both sides, passing the biscuits and talking
    far, near = 690, 790
    for x, shirt, skin, hair, long, s_, h_, kind in ((160, "#8a3f6e", SKIN_DARKEST, "#2a1d17", True, sn, 122, "person"), (330, "#3f7f6b", SKIN_LIGHTEST, "#cfd2d8", False, sn, 122, "person"), (496, "#d9532f", SKIN_DARK, "#2a1d17", False, kid, 130, "child"), (672, "#4f6fb0", SKIN_LIGHT, "#6b4b3a", False, sn, 122, "person")):
        c += at_table(x, far, s_, shirt, skin, hair, hidden=h_, long=long, kind=kind)
    c += cloth_table(70, 850, far, near, 24, 110)
    place("long table", 46, far, 874, 900)
    c += "".join(full_plate(x, y, 92) for x, y in ((160, 716), (330, 718), (496, 716), (672, 718))) + "".join(cup(x, y, 36) for x, y in ((236, 728), (566, 728), (420, 744)))
    c += pumpkin_pie(792, 732, 98, cream=False)
    b0 = (422, 672)                                                                              # the basket goes from hand to hand
    c += "".join(f'<ellipse cx="{b0[0] + dx}" cy="{b0[1] - 30 + dy}" rx="17" ry="11" fill="{DISHES["biscuits"]}" {O}/>' for dx, dy in ((-17, 0), (16, 0), (0, -10)))
    c += f'<path d="M{b0[0] - 40},{b0[1] - 28} H{b0[0] + 40} L{b0[0] + 30},{b0[1] + 4} H{b0[0] - 30} Z" fill="#b98a4e" {O}/><path d="M{b0[0] - 34},{b0[1] - 14} H{b0[0] + 34}" stroke="#8f6632" stroke-width="4" stroke-dasharray="10 6"/>'
    top, ktop = far - 36 * sn, far - 28 * kid
    c += arm(((330 + 21 * sn, top), (364, 688), (386, 652)), "#3f7f6b", SKIN_LIGHTEST, sn) + arm(((330 - 21 * sn, top), (284, 676), (300, 708)), "#3f7f6b", SKIN_LIGHTEST, sn)
    c += arm(((496 - 21 * kid, ktop), (474, 686), (458, 652)), "#d9532f", SKIN_DARK, kid) + arm(((496 + 21 * kid, ktop), (540, 688), (522, 710)), "#d9532f", SKIN_DARK, kid)
    c += arm(((160 + 21 * sn, top), (222, 664), (238, 626)), "#8a3f6e", SKIN_DARKEST, sn) + arm(((160 - 21 * sn, top), (110, 676), (124, 710)), "#8a3f6e", SKIN_DARKEST, sn)
    c += arm(((672 - 21 * sn, top), (622, 676), (640, 710)), "#4f6fb0", SKIN_LIGHT, sn) + arm(((672 + 21 * sn, top), (724, 676), (738, 710)), "#4f6fb0", SKIN_LIGHT, sn)
    for x, shirt, skin, hair, reach, long in ((246, "#c9a02f", SKIN_LIGHT, "#5a3524", (190, 766), False), (590, "#5b8f8a", SKIN_DARKEST, "#2a1d17", (534, 764), True)):
        c += full_plate(reach[0] - 50, reach[1] + 2, 88) + outlined(f"M{reach[0]},{reach[1]} L{reach[0] - 34},{reach[1] - 3}", "#c9d0dc", 4, 2.5)
        c += near_side(x, 1036, NEAR * 1.04, shirt, skin, hair, reach, long=long, frame=METAL, slats=METAL2, elbow=(53, 64))
    c = focal_group(c, "a long table of neighbors at dinner", 7)
    return room + lowered(c, 1) + panel(*PANEL)
