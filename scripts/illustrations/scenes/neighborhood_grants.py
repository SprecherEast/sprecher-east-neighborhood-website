"""The City of Madison's 2027 neighborhood grants (cityofmadison.com/dpced/planning/neighborhoods/grants): the same
corner lot before and after a grant. Before, cracked bare dirt, a puddle and weeds; after, one straight path between
two matching flower beds leads to a paved court with a Welcome notice board, a bench that faces the flowers and a
bike repair stand, each a kind of project the City's list of past grants names (welcome signs, notice boards, bike
repair, gardens and benches).

Drawn from photographs of volunteers planting round community welcome signs, public bike repair stands (a post with
a clamp under the saddle and tools on cables), roofed park notice boards and pollinator gardens in city parks. No
sign, park or corner here is a named place.
"""
from ..parts import *
from ..props import s_person
from ..table import arm, long_hair

PANEL = (["Neighborhood", "grants"], ["Email staff by Jan. 15", "Apply by Mon., Feb. 8", "5 or more neighbors", "About $25,000 in all"])
PLUM, CORAL, SOIL, TIMBER, BOARD = "#8a4fa0", "#e8643c", "#5a3b2a", "#8a5a34", "#2f6b52"


def house(x, y, w, wall, roof, flip=False, dim=False):
    """A one-storey house far back, w pixels wide, its bottom left corner at (x, y)."""
    h = w * .36
    line = f'stroke="{NAVY}" stroke-width="2.5" stroke-linejoin="round"'
    g = f'<path d="M{x + w * .68:g},{y - h - 2:g} V{y - h - w * .36:g} h{w * .09:g} V{y - h:g} Z" fill="#a5654c" {line}/>'
    g += f'<rect x="{x}" y="{y - h:g}" width="{w}" height="{h:g}" fill="{wall}" {line}/>'
    g += f'<path d="M{x - w * .07:g},{y - h:g} L{x + w * .16:g},{y - h - w * .25:g} H{x + w * .84:g} L{x + w * 1.07:g},{y - h:g} Z" fill="{roof}" {line}/>'
    d = .62 if flip else .2
    g += f'<rect x="{x + w * d:g}" y="{y - h * .72:g}" width="{w * .13:g}" height="{h * .72:g}" fill="{RED if not dim else "#7a6a62"}" {line}/>'
    for u in ((.1, .36) if flip else (.45, .72)):
        g += f'<rect x="{x + w * u:g}" y="{y - h * .72:g}" width="{w * .16:g}" height="{h * .4:g}" fill="{GLASS}" {line}/><path d="M{x + w * (u + .08):g},{y - h * .72:g} v{h * .4:g}" stroke="{NAVY}" stroke-width="2"/>'
    return g


def plot(cx, x0, x1, dull):
    """The corner lot both halves share, seen from the sidewalk and drawn about cx: a tree on the left, a house on each side."""
    sky, far, lawn = ("#dfe1e0", "#c9cbc3", "#cfc6a4") if dull else ("#cfe8f7", "#bfdcb4", "#a9d08f")
    g = f'<rect x="{x0}" y="0" width="{x1 - x0}" height="{H}" fill="{sky}"/><rect x="{x0}" y="424" width="{x1 - x0}" height="80" fill="{far}"/>'
    g += house(cx - 286, 492, 172, "#d8d2c4" if dull else "#f6e6bf", "#83878c" if dull else "#6b7684", dim=dull)
    g += house(cx + 114, 492, 172, "#cdd0d0" if dull else "#dfe8ef", "#8b8380" if dull else "#8a5a4a", dim=dull)
    g += f'<path d="M{x0},490 H{x1} V{H} H{x0} Z" fill="{lawn}"/>' + tree(cx - 146, 522, 366, *(("#9aa58d", "#84907a", "#7d6f63") if dull else ()))
    return g + f'<path d="M{x0},872 H{x1} V{H + 10} H{x0} Z" fill="#dcd8cf" {O}/>' + "".join(f'<path d="M{cx + k * 118:g},872 V{H}" stroke="#b4aea2" stroke-width="4"/>' for k in (-3.5, -2, -.8, .8, 2, 3.5) if x0 < cx + k * 118 < x1)


def weed(x, y, h=34):
    return "".join(f'<path d="M{x},{y} q{d * .4:g},{-h * .6:g} {d},{-h + abs(d) * .4:g}" fill="none" stroke="#8f8a55" stroke-width="4" stroke-linecap="round"/>' for d in (-17, -8, 1, 9, 18))


def grant_arrow(x, y, w, h):
    """A big arrow from before to after that says what made the change."""
    n = h * .3
    tip = w * .27
    g = f'<path d="M{x},{y + n * .55:g} H{x + w - tip:g} V{y - n * .2:g} L{x + w},{y + h / 2:g} L{x + w - tip:g},{y + h + n * .2:g} V{y + h - n * .55:g} H{x} Z" fill="{YEL}" stroke="{NAVY}" stroke-width="5" stroke-linejoin="round"/>'
    return g + text_in("City grant", (x + 6, y + n * .55, x + w - tip * .5, y + h - n * .55), 46, role="lettering")


def welcome_board(cx, ground, w, ppm):
    """A park notice board that says Welcome, with a little roof, on two posts."""
    x, top = cx - w / 2, ground - 2.4 * ppm
    g = "".join(f'<rect x="{u:g}" y="{top + 40:g}" width="24" height="{ground - top - 40:g}" fill="{TIMBER}" {O}/>' for u in (x, x + w - 24))
    g += f'<rect x="{x + 12:g}" y="{top + 106:g}" width="{w - 24:g}" height="104" fill="#efe3c8" {O}/>'
    for u, v, a, z, c in ((16, 11, 52, 42, YEL), (82, 11, 52, 42, "#8fc0e0"), (148, 11, 52, 42, "#fff")):
        g += f'<rect x="{x + 12 + u:g}" y="{top + 108 + v:g}" width="{a}" height="{z}" rx="3" fill="{c}" stroke="{NAVY}" stroke-width="2.5"/>'
    g += f'<rect x="{x - 4:g}" y="{top + 42:g}" width="{w + 8:g}" height="66" rx="4" fill="{BOARD}" {O}/>' + text_in("Welcome", (x, top + 42, x + w, top + 108), 43, fill="#fff", role="lettering")
    g += f'<path d="M{x - 24:g},{top + 42:g} L{x + 22:g},{top - 14:g} H{x + w - 22:g} L{x + w + 24:g},{top + 42:g} Z" fill="#56636f" {O}/><path d="M{x + 6:g},{top + 14:g} H{x + w - 6:g}" stroke="{NAVY}" stroke-width="2.5"/>'
    place("notice board", x - 24, top - 14, x + w + 24, ground)
    return g


def loose_bike(x, y, ppm, c):
    """A bicycle 1.75 m long, its wheels' lowest point at y, its middle at x."""
    k = ppm
    P = lambda u, v: f"{x + u * k:.1f},{y - v * k:.1f}"
    g = "".join(f'<circle cx="{x + u * k:.1f}" cy="{y - .34 * k:.1f}" r="{.33 * k:.1f}" fill="none" stroke="{NAVY}" stroke-width="8"/>' + "".join(f'<path d="M{x + u * k:.1f},{y - .34 * k:.1f} l{.31 * k * math.cos(a):.1f},{.31 * k * math.sin(a):.1f}" stroke="#8c96a8" stroke-width="2"/>' for a in [math.pi * j / 5 for j in range(10)]) for u in (-.53, .53))
    g += outlined(f"M{P(-.53, .34)} L{P(-.06, .3)} L{P(-.2, .8)} Z M{P(-.2, .8)} L{P(.36, .82)} L{P(-.06, .3)}", c, 8, 2.5, ' fill="none" stroke-linecap="round" stroke-linejoin="round"')
    g += outlined(f"M{P(.53, .34)} L{P(.34, .94)}", c, 8, 2.5) + f'<path d="M{P(-.2, .8)} L{P(-.23, .95)}" stroke="{NAVY}" stroke-width="6"/><path d="M{P(-.38, .96)} Q{P(-.2, 1.03)} {P(-.08, .95)}" stroke="{NAVY}" stroke-width="12" stroke-linecap="round" fill="none"/>'
    g += f'<path d="M{P(.34, .94)} L{P(.32, 1.0)} L{P(.48, 1.03)}" fill="none" stroke="{NAVY}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>'
    g += f'<circle cx="{x - .06 * k:.1f}" cy="{y - .3 * k:.1f}" r="{.09 * k:.1f}" fill="{SILVER}" {O}/><path d="M{P(-.06, .3)} L{P(.06, .17)}" stroke="{NAVY}" stroke-width="6"/><path d="M{P(.01, .17)} L{P(.12, .17)}" stroke="{NAVY}" stroke-width="8" stroke-linecap="round"/>'
    return g


def fix_post(px, g0, ppm, bx, k):
    """A bike repair post on the right of a bike it holds off the ground at bx, tools on cables and a wrench on its round sign."""
    h, lift = 1.5 * ppm, .2 * ppm
    cy, jy, sx = g0 - h - 24, g0 - lift - .88 * k, bx + .215 * k
    g = f'<ellipse cx="{bx + 20}" cy="{g0}" rx="92" ry="8" fill="#000" opacity=".14"/><rect x="{px - 17}" y="{g0 - h:g}" width="34" height="{h:g}" rx="7" fill="#2f6fb3" {O}/><rect x="{px - 26}" y="{g0 - 11}" width="52" height="13" rx="4" fill="#234f80" {O}/>'
    g += "".join(f'<path d="M{px + 8 * k},{g0 - h + 46:g} v{36 + 12 * (k % 2)}" stroke="#fff" stroke-width="3"/><rect x="{px + 8 * k - 3.5}" y="{g0 - h + 80 + 12 * (k % 2):g}" width="7" height="24" rx="2" fill="{(YEL, SILVER, YEL)[k + 1]}" stroke="{NAVY}" stroke-width="1.5"/>' for k in (-1, 0, 1))
    g += f'<circle cx="{px}" cy="{cy:g}" r="27" fill="#2f6fb3" {O}/><g transform="translate({px},{cy:g}) rotate(45) scale(.6)"><rect x="-7" y="-14" width="14" height="42" rx="6" fill="#fff"/><path d="M-17,-30 V-18 Q-15,-6 0,-6 Q15,-6 17,-18 V-30 L8,-34 V-20 H-8 V-34 Z" fill="#fff"/></g>'
    g += f'<g transform="translate({2 * bx},0) scale(-1,1)">{loose_bike(bx, g0 - lift, k, RED)}</g>'
    g += outlined(f"M{px - 6},{jy:g} H{sx + 8:g}", "#234f80", 11) + f'<rect x="{sx - 11:g}" y="{jy - 11:g}" width="25" height="22" rx="5" fill="{YEL}" {O}/>'
    place("bike stand", bx - .88 * k, cy - 27, px + 27, g0)
    return g


def bench(x, y, w, ppm):
    """A park bench seen from the front, w pixels wide, its feet at y."""
    h, k = .82 * ppm, .44 * ppm
    g = "".join(f'<rect x="{x + u}" y="{y - h:g}" width="9" height="{h:g}" fill="#3b4252" {O}/>' for u in (14, w - 23))
    g += "".join(f'<rect x="{x}" y="{y - h + i * 17:g}" width="{w}" height="13" rx="3" fill="{LIGHT_WOOD}" {O}/>' for i in (0, 1))
    return g + f'<rect x="{x - 4}" y="{y - k:g}" width="{w + 8}" height="14" rx="3" fill="{LIGHT_WOOD}" {O}/>'


def sitter(x, seat, s, shirt, pants, skin, hair, long=False):
    """Someone sitting on a bench facing us, the seat's top at `seat`."""
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    foot = seat + 55 * s
    place("person", x - 34 * s, seat - 112 * s, x + 34 * s, foot + 4)
    g = "".join(f'<rect x="{x + d * 10 * s - 7.5 * s:g}" y="{seat - 6 * s:g}" width="{15 * s:g}" height="{58 * s:g}" rx="{5 * s:g}" fill="{pants}" {O}/><ellipse cx="{x + d * 12 * s:g}" cy="{foot:g}" rx="{12 * s:g}" ry="{5.5 * s:g}" fill="{SHOE}" {O}/>' for d in (-1, 1))
    g += "".join(f'<rect x="{x + d * 13 * s - 12 * s:g}" y="{seat - 18 * s:g}" width="{24 * s:g}" height="{30 * s:g}" rx="{11 * s:g}" fill="{pants}" {O}/>' for d in (-1, 1))
    lap, g = g, ""
    g += f'<g transform="translate({x},{seat + 96 * s:g}) scale({s:.4f})">'
    if long: g += long_hair(hair, o)
    g += person_torso(shirt, o) + person_head(skin, hair, 13, o) + '</g>' + lap
    return g + "".join(arm(((x + d * 22 * s, seat - 61 * s), (x + d * 29 * s, seat - 30 * s), (x + d * 14 * s, seat - 12 * s)), shirt, skin, s) for d in (-1, 1))


def flower_bed(cx, d):
    """One of two matching beds, one on each side of the path: a clipped hedge round three straight rows of flowers."""
    P = lambda off, y: f"{cx + d * off:g},{y}"
    g = f'<path d="M{P(62, 738)} L{P(258, 738)} L{P(268, 846)} L{P(70, 846)} Z" fill="{TREE_DARK}" {O}/><path d="M{P(72, 748)} L{P(249, 748)} L{P(257, 838)} L{P(79, 838)} Z" fill="{SOIL}"/>'
    for y, a, z, c in ((758, 86, 236, PLUM), (786, 88, 239, YEL), (814, 90, 242, CORAL)):
        g += f'<path d="M{P(a - 6, y + 10)} H{cx + d * (z + 6):g}" stroke="#5a9a62" stroke-width="13" stroke-linecap="round"/>'
        for k in range(6):
            x = cx + d * (a + (z - a) * k / 5)
            g += f'<g fill="{c}" stroke="{NAVY}" stroke-width="2">' + "".join(f'<circle cx="{x + 6.8 * math.cos(q):.1f}" cy="{y + 6.8 * math.sin(q):.1f}" r="6"/>' for q in (math.tau * j / 5 - math.pi / 2 for j in range(5))) + f'</g><circle cx="{x:g}" cy="{y}" r="5" fill="{UMBER if c == YEL else YEL}"/>'
    return g + f'<path d="M{P(68, 832)} L{P(268, 832)} L{P(270, 854)} L{P(69, 854)} Z" fill="{TREE_DARK}" {O}/>'


def back_view(x, y, s, shirt, pants, skin, hair, child=False, tail=False):
    """A neighbor seen from behind, their arms left to the scene: hair with the nape and ears showing, or a ponytail."""
    g = person(x, y, s, shirt=shirt, pants=pants, skin=skin, hair=skin, arm="none", back=True, child=child)
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    g += f'<g transform="translate({x},{y}) scale({s})"><path d="M-12,-186 Q-16,-206 0,-207 Q16,-206 12,-186 Q0,-180 -12,-186 Z" fill="{hair}" {o}/>'
    if tail: g += f'<path d="M-5,-194 Q-10,-172 0,-158 Q10,-172 5,-194 Z" fill="{hair}" {o}/><path d="M-5,-193 H5" stroke="{shirt}" stroke-width="4"/>'
    return g + "</g>"


def readers(x, y, s, kid):
    """An adult and a child hand in hand, reading the notice board with their backs to us; the adult points at a notice."""
    a, c = x - 32, x + 32
    g = back_view(a, y, s, "#4f8fc0", JEANS, SKIN_DARK, UMBER) + back_view(c, y + 2, kid, CORAL, DENIM, SKIN_DARK, UMBER, child=True, tail=True)
    g += arm(((a - 21 * s, y - 155 * s), (a - 42 * s, y - 172 * s), (a - 44 * s, y - 208 * s)), "#4f8fc0", SKIN_DARK, s)
    g += arm(((c + 20 * kid, y + 2 - 155 * kid), (c + 29 * kid, y - 124 * kid), (c + 26 * kid, y - 98 * kid)), CORAL, SKIN_DARK, kid)
    g += arm(((c - 20 * kid, y + 2 - 155 * kid), (c - 32 * kid, y - 126 * kid), (x + 4, y - 88)), CORAL, SKIN_DARK, kid)
    return g + arm(((a + 21 * s, y - 155 * s), (a + 31 * s, y - 122 * s), (x + 2, y - 90)), "#4f8fc0", SKIN_DARK, s)


def scene_neighborhood_grants():
    ppm, mid, was, now = 118, 340, 276, 626
    s, kid = s_person(ppm, 1.72), s_person(ppm, 1.32)
    left = plot(was, -10, mid + 10, True)
    left += '<path d="M30,704 Q34,630 116,618 Q180,604 246,616 Q318,624 322,700 Q318,780 324,873 H226 Q226,812 134,798 Q30,780 30,704 Z" fill="#b89a74" stroke="#9a7d5a" stroke-width="3"/>'
    left += "".join(f'<path d="{d}" fill="none" stroke="#8d7050" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' for d in ("M96,644 l36,20 l-12,28 l40,20", "M244,638 l-20,28 l32,20 l-8,32", "M72,742 l36,-16 l30,20"))
    left += "".join(weed(*w) for w in ((36, 626, 38), (306, 612, 36), (70, 850, 42), (168, 850, 34), (190, 652, 30)))
    left += f'<path d="M170,736 Q182,712 222,718 Q262,706 282,730 Q290,752 252,754 Q218,768 192,756 Q164,756 170,736 Z" fill="#a9bcc6" stroke="{NAVY}" stroke-width="3"/><path d="M200,735 h36" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'
    b = clipped("before", -10, 0, mid, H, left)
    right = plot(now, mid, W, False)
    # one straight path from the sidewalk to a paved court: the notice board at its back, a bench and a bike stand on its sides
    right += f'<path d="M{now - 52},873 L{now - 43},712 H{now - 272} L{now - 254},570 H{now + 254} L{now + 272},712 H{now + 43} L{now + 52},873 Z" fill="#e6d8b8" {O}/>'
    b += clipped("after", mid, 0, W, H, right)
    place("bare corner", 40, 590, mid, 850)
    c = welcome_board(now, 592, 240, ppm)
    c += readers(now - 7, 672, s, kid)
    c += bench(now - 262, 692, 184, ppm)
    seat = 692 - .44 * ppm
    c += sitter(now - 214, seat, s, BERRY, "#4a5168", SKIN_LIGHT, FROST) + sitter(now - 124, seat, s, MUSTARD, JEANS, SKIN_LIGHTEST, UMBER, long=True)
    c += fix_post(now + 251, 692, ppm, now + 150, 102)
    c += flower_bed(now, -1) + flower_bed(now, 1)
    place("garden", now - 270, 738, now + 270, 854)
    b += focal_group(c, "a small garden with matching beds, a bench, a bike stand and a welcome board", 7)
    b += f'<path d="M{mid},-5 V{H + 5}" stroke="#fff" stroke-width="16"/><path d="M{mid - 8},-5 V{H + 5} M{mid + 8},-5 V{H + 5}" stroke="{NAVY}" stroke-width="3"/>'
    for a, z, word, c in ((40, 246, "Before", "#5d6470"), (674, 854, "After", GREEN)):
        b += f'<rect x="{a}" y="66" width="{z - a}" height="84" rx="14" fill="{c}" {O}/>' + text_in(word, (a, 66, z, 150), 52, fill="#fff", role="lettering")
    place("sign", 40, 66, 854, 150)
    return b + grant_arrow(268, 48, 384, 120) + panel(*PANEL)
