"""The Friends of Pinney Library's annual meeting, Jan. 30, 2027, in the library's Community Rooms: a beer author talks to
neighbors beside a screen, the door prizes on a table next to him.

Drawn from OPN Architects' photographs of the branch (opnarchitects.com, its Pinney Library project page): rooms
walled in glass under a deep red band, a red wall with a white board, white shelves of bright books beyond, grey
striped carpet, solid-backed chairs. None of them shows the Community Rooms themselves, so the room is made of
the branch's own parts. On the screen are hops and malting barley, from UW-Madison Extension's photographs, and a
barrel like the National Brewery Museum's: they say beer, and promise no topic for the talk. The author is a man (his
biography at lsc.wisc.edu); the one drawn is invented, and no photograph of him was looked at. A talk, not a tasting:
nothing is poured. The glass at the top left stays clear for the date badge.
"""
from ..parts import *
from ..props import BOOKS, book, s_person
from ..table import arm, neighbor

PANEL = (["Friends of", "Pinney Library"], ["Annual meeting", "2 to 3:30 p.m.", "Talk by a beer author", "Door prizes", "Everyone welcome"])
PPM = 205                                   # pixels per metre where the speaker stands
FLOOR = 792
ROOM_RED, ROOM_RED2 = "#b23a2c", "#8f2c22"  # the branch's red wall and band, and their shade
CEILING, CARPET, CARPET2 = "#eef0ef", "#7d828c", "#6b707b"
SEEN = "#dfe9ec"                            # the library seen through the glass
SLIDE, HOP, HOP2, GRAIN, CHAIR = "#f3ecd9", "#a8cf5a", "#7fb03f", "#e3b04b", "#8c96a8"
SCREEN = (486, 92, 894, 410)


def stacks(x0, x1, top, base):
    """White shelves of books, as they stand beyond the glass."""
    g = f'<rect x="{x0}" y="{top}" width="{x1 - x0}" height="{base - top}" fill="#f7f6f2" {O}/>'
    rows = 3
    h = (base - top - 14) / rows
    for r in range(rows):
        y = top + 10 + (r + 1) * h - 8
        g += f'<rect x="{x0 + 10}" y="{y - h + 12:.0f}" width="{x1 - x0 - 20}" height="{h - 12:.0f}" fill="#cfd3d2" stroke="{NAVY}" stroke-width="2"/>'
        x, k = x0 + 14, r * 5
        while x < x1 - 56:
            w = 15 + (k * 7) % 9
            if (k + r) % 8 != 6: g += book(x, round(y), w, 46 + (k * 11) % 17, BOOKS[(k * 2 + r) % 9])
            x += w + 2; k += 1
    return g


def room():
    """The red wall with the screen, the glass wall on the library at the left, the ceiling and the carpet."""
    g = indoor_wall(FLOOR, ROOM_RED) + f'<rect x="-10" y="-10" width="{W + 20}" height="60" fill="{CEILING}" {O}/>'
    g += f'<rect x="-10" y="120" width="440" height="{FLOOR - 120}" fill="{SEEN}" {O}/>' + stacks(-10, 250, 474, FLOOR - 26)
    g += f'<path d="M-10,{FLOOR - 26} H430 V{FLOOR} H-10 Z" fill="{SILVER}" {O}/>'
    g += '<path d="M96,122 H150 L-10,372 V288 Z M176,122 H196 L-10,444 V413 Z M330,122 H384 L268,304 V220 Z" fill="#fff" opacity=".5"/>'    # light on the glass
    g += f'<path d="M152,474 H204 L14,{FLOOR - 26} H-10 V720 Z" fill="#fff" opacity=".28"/>'    # over the shelves too, which stand beyond it
    g += f'<path d="M252,722 H420 V{FLOOR - 26} H252 Z" fill="#aeb4bc"/><path d="M252,722 H420" stroke="#8c96a8" stroke-width="2"/>'    # the library's carpet
    g += f'<path d="M262,120 V{FLOOR - 26}" stroke="#8c96a8" stroke-width="5"/><rect x="418" y="50" width="24" height="{FLOOR - 50}" fill="{SILVER}" {O}/>'
    g += f'<rect x="-10" y="50" width="440" height="72" fill="{ROOM_RED}" {O}/><path d="M-10,110 H430" stroke="{ROOM_RED2}" stroke-width="6"/>'
    g += indoor_floor(FLOOR, CARPET)
    place("glass wall", -10, 120, 430, FLOOR, bleed="sides")
    return g + "".join(f'<path d="M{x},{y} h{w}" stroke="{CARPET2}" stroke-width="9"/>' for x, y, w in ((30, 816, 150), (240, 838, 220), (520, 812, 180), (760, 840, 160), (1000, 818, 210), (1300, 836, 190)))


def hop(x, y, h, turn=0):
    """A hop cone h pixels long hanging from (x, y): rows of pointed, overlapping scales."""
    g = f'<g transform="translate({x},{y}) rotate({turn}) scale({h / 100:g})"><path d="M0,-26 V4" stroke="{PINE}" stroke-width="7" stroke-linecap="round"/>'
    for row in range(5, -1, -1):           # the lowest first, each row lying over the one below
        half, top = (17, 27, 30, 27, 20, 10)[row], row * 15
        for k in (-1, 1, 0):
            cx, w = k * half * .62, half * .62 + 3
            g += f'<path d="M{cx - w:.1f},{top} Q{cx - w:.1f},{top + 17} {cx:.1f},{top + 27} Q{cx + w:.1f},{top + 17} {cx + w:.1f},{top} Q{cx:.1f},{top - 9} {cx - w:.1f},{top} Z" fill="{HOP if k else '#bfe072'}" stroke="{NAVY}" stroke-width="2.6" stroke-linejoin="round"/>'
    return g + '</g>'


def hop_leaf(x, y, k, turn):
    """A hop leaf, three toothed lobes, its stalk at (x, y)."""
    return (f'<g transform="translate({x},{y}) rotate({turn}) scale({k})"><path d="M0,0 Q-20,-6 -40,8 L-38,18 L-50,26 L-40,34 L-42,46 Q-26,46 -18,40 L-20,58 L-10,64 L0,84 L10,64 L20,58 L18,40 Q26,46 42,46 L40,34 L50,26 L38,18 L40,8 Q20,-6 0,0 Z" '
            f'fill="{HOP2}" {O}/><path d="M0,4 V66 M0,14 L-32,28 M0,14 L32,28" fill="none" stroke="{GREEN}" stroke-width="3"/></g>')


def barley(x, y, h, turn):
    """An ear of barley on its stalk, its foot at (x, y), h pixels tall: paired grains and long whiskers."""
    g = f'<g transform="translate({x},{y}) rotate({turn})"><path d="M0,0 V{-h + 70}" stroke="{HAZEL}" stroke-width="5" stroke-linecap="round"/>'
    for k in range(6):
        b = -h + 84 - k * 13
        g += "".join(f'<path d="M{d * 7},{b - 8} L{d * (22 - k)},{b - 62}" stroke="{HAZEL}" stroke-width="2"/>' for d in (-1, 1))
    for k in range(6):
        b = -h + 84 - k * 13
        g += "".join(f'<ellipse cx="{d * 8}" cy="{b}" rx="6.5" ry="12" transform="rotate({d * 24} {d * 8} {b})" fill="{GRAIN}" stroke="{NAVY}" stroke-width="2.5"/>' for d in (-1, 1))
    return g + f'<ellipse cx="0" cy="{-h + 4}" rx="6" ry="12" fill="{GRAIN}" stroke="{NAVY}" stroke-width="2.5"/></g>'


def beer_slide():
    """The picture on the screen: hops, a wooden barrel and barley."""
    x0, y0, x1, y1 = SCREEN
    g = f'<rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="{SLIDE}"/><path d="M{x0},362 H{x1} V{y1} H{x0} Z" fill="{TAN}"/>'
    g += "".join(barley(x, 384, h, t) for x, h, t in ((822, 212, -7), (836, 208, 9), (829, 238, 1)))
    x, t, b = 707, 172, 386                 # the barrel, standing
    g += f'<path d="M{x - 54},{t} H{x + 54} Q{x + 82},{(t + b) / 2:g} {x + 54},{b} H{x - 54} Q{x - 82},{(t + b) / 2:g} {x - 54},{t} Z" fill="{BROWN}" {O}/>'
    g += "".join(f'<path d="M{x + k * 17},{t} Q{x + k * 26},{(t + b) / 2:g} {x + k * 17},{b}" fill="none" stroke="{UMBER}" stroke-width="3"/>' for k in (-2, -1, 0, 1, 2))
    g += "".join(outlined(f"M{x - w},{y} Q{x},{y + 7} {x + w},{y}", "#7c8494", 11, 2.5, ' fill="none"') for y, w in ((t + 20, 58), (t + 66, 65), (b - 66, 65), (b - 20, 58)))
    g += f'<ellipse cx="{x}" cy="{t}" rx="54" ry="10" fill="{CUT_WOOD}" {O}/>'
    g += f'<path d="M{x0 - 6},112 Q550,98 640,126" fill="none" stroke="{PINE}" stroke-width="7" stroke-linecap="round"/>'    # the hop vine along the top
    g += hop_leaf(562, 106, 1.15, 0) + hop_leaf(632, 124, .62, -52) + f'<path d="M594,110 V190" stroke="{PINE}" stroke-width="6"/>'
    return g + hop(526, 138, 90) + hop(594, 186, 90)


def screen():
    x0, y0, x1, y1 = SCREEN
    g = f'<rect x="{x0 - 24}" y="{y0 - 30}" width="{x1 - x0 + 48}" height="18" rx="5" fill="{SILVER}" {O}/><rect x="{x0 - 12}" y="{y0 - 12}" width="{x1 - x0 + 24}" height="{y1 - y0 + 24}" fill="#fff" {O}/>'
    g += clipped("slide", x0, y0, x1, y1, beer_slide())
    place("screen", x0 - 24, y0 - 30, x1 + 24, y1 + 12)
    return g


def speaker(x, y):
    """The author, an invented man in an open-collared shirt: a book in one hand, the other showing the screen."""
    s = s_person(PPM, 1.78)
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    at = lambda a, b: (x + a * s, y + b * s)
    g = person(x, y, s, shirt=PINE, pants=JEANS, skin=SKIN_DARK, hair=ESPRESSO, arm="none")
    g += f'<g transform="translate({x},{y}) scale({s:.3f})"><path d="M0,-158 V-95" stroke="{NAVY}" stroke-width="1.8"/><path d="M-5,-174 H5 L6,-170 L0,-160 L-6,-170 Z" fill="{SKIN_DARK}"/>'
    g += "".join(f'<path d="M{d * 6},-174 L{d * 14},-169 L{d * 8},-157 L0,-160 Z" fill="{PINE}" {o}/>' for d in (-1, 1)) + "".join(f'<circle cx="4" cy="{b}" r="1.7" fill="{LINEN}"/>' for b in (-144, -128, -112)) + '</g>'
    g += arm((at(21, -158), at(45, -136), at(74, -170)), PINE, SKIN_DARK, s)
    bx, by = at(-58, -164)                  # the book stands in his hand: the palm behind it, the thumb over its cover
    g += arm((at(-21, -158), at(-44, -134), (bx, by)), PINE, SKIN_DARK, s)
    l, t = bx - 30, by - 76
    g += f'<rect x="{l:.0f}" y="{t:.0f}" width="54" height="76" rx="3" fill="{YEL}" {O}/><rect x="{l:.0f}" y="{t:.0f}" width="9" height="76" fill="{CARROT}" {O}/>'
    g += f'<path d="M{l + 20:.0f},{t + 16:.0f} H{l + 42:.0f} Q{l + 50:.0f},{t + 32:.0f} {l + 42:.0f},{t + 48:.0f} H{l + 20:.0f} Q{l + 12:.0f},{t + 32:.0f} {l + 20:.0f},{t + 16:.0f} Z" fill="{BROWN}" stroke="{NAVY}" stroke-width="2.5"/><path d="M{l + 17:.0f},{t + 25:.0f} h28 M{l + 17:.0f},{t + 39:.0f} h28" stroke="{NAVY}" stroke-width="2.5"/>'
    return g + outlined(f"M{bx + 5:.1f},{by + 2:.1f} L{bx - 1:.1f},{by - 15:.1f}", SKIN_DARK, 8, 2.5)


def bow(x, y, c, k=1):
    """A ribbon bow, its knot at (x, y)."""
    return "".join(f'<path d="M{x},{y} q{d * 8 * k:g},{-16 * k:g} {d * 22 * k:g},{-9 * k:g} q{d * 3 * k:g},{12 * k:g} {-d * 22 * k:g},{9 * k:g} Z" fill="{c}" {O}/>' for d in (-1, 1)) + f'<circle cx="{x}" cy="{y}" r="{5 * k:g}" fill="{c}" {O}/>'


def prizes(x0, x1, top):
    """The door prizes on their table: a gift basket, a plant, gift boxes tied with a ribbon, and the bowl of tickets."""
    g = f'<path d="M{x0 + 12},{top + 12} V{FLOOR + 6} M{x1 - 12},{top + 12} V{FLOOR + 6}" stroke="{NAVY}" stroke-width="12"/><path d="M{x0},{top} H{x1} V{top + 92} H{x0} Z" fill="{DENIM}" {O}/>' + text_in("PINNEY LIBRARY", (x0 + 6, top + 4, x1 - 6, top + 88), 46, fill="#fff", role="lettering")
    a = x0 + 70                             # the basket, a jar and a tin in tissue
    g += outlined(f"M{a - 42},{top - 42} Q{a},{top - 176} {a + 42},{top - 42}", HANDLE, 8)
    g += f'<rect x="{a - 23}" y="{top - 78}" width="32" height="38" rx="7" fill="{CRIMSON}" {O}/><rect x="{a - 25}" y="{top - 86}" width="36" height="11" rx="3" fill="{PAPER}" {O}/><rect x="{a + 11}" y="{top - 70}" width="15" height="30" fill="{FERN}" {O}/>'
    g += f'<path d="M{a - 41},{top - 42} l3,-15 l13,9 l13,-13 l13,12 l13,-12 l12,13 l12,-9 l3,15 Z" fill="{PAPER}" {O}/>'
    g += f'<path d="M{a - 48},{top - 44} H{a + 48} L{a + 38},{top} H{a - 38} Z" fill="{TAN}" {O}/><path d="M{a - 44},{top - 28} H{a + 44} M{a - 41},{top - 14} H{a + 41}" stroke="{HAZEL}" stroke-width="3.5"/>' + bow(a, top - 34, RED, 1.15)
    b = x0 + 166                            # a house plant
    g += "".join(f'<path d="M{b},{top - 36} Q{b + dx * .3:g},{top - 84} {b + dx},{top + dy} Q{b + dx * .9:g},{top - 46} {b},{top - 36} Z" fill="{c}" {O}/>' for dx, dy, c in ((-36, -74, FERN), (36, -76, FERN), (-18, -104, TREE_GREEN), (20, -106, TREE_GREEN)))
    g += f'<path d="M{b - 24},{top - 40} H{b + 24} L{b + 17},{top} H{b - 17} Z" fill="{COPPER}" {O}/>'
    c = x0 + 254                            # three gift boxes tied with a ribbon
    g += "".join(f'<rect x="{c - 42 + d}" y="{top - 24 * (k + 1)}" width="{84 - 2 * abs(d)}" height="24" rx="3" fill="{f}" {O}/>' for k, (d, f) in enumerate(((0, GREEN), (4, MUSTARD), (2, VIOLET))))
    g += f'<path d="M{c},{top - 72} V{top}" stroke="{RED}" stroke-width="9"/>' + bow(c, top - 76, RED, 1.1)
    d = x0 + 346                            # the glass bowl of tickets
    g += f'<path d="M{d - 30},{top - 66} Q{d - 58},{top - 22} {d - 24},{top} H{d + 24} Q{d + 58},{top - 22} {d + 30},{top - 66}" fill="{GLASS}" {O}/>'
    g += "".join(f'<rect x="{d + dx - 13}" y="{top + dy}" width="26" height="13" rx="2" transform="rotate({t} {d + dx} {top + dy})" fill="{f}" stroke="{NAVY}" stroke-width="2"/>' for dx, dy, t, f in ((-17, -22, 10, CARROT), (18, -20, -10, CARROT), (-4, -34, -20, "#f6b26b"), (22, -42, 18, CARROT), (-20, -44, -8, "#f6b26b"), (2, -52, 8, CARROT)))
    g += f'<ellipse cx="{d}" cy="{top - 66}" rx="30" ry="6" fill="#e4f0f5" {O}/>'
    place("table", x0, top - 110, x1, FLOOR + 6, size=x1 - x0)
    return g


# the neighbors in front of us: where, how far below the tallest, shirt, skin, hair, how it is worn
AUDIENCE = ((84, 6, DENIM, SKIN_LIGHTEST, FROST, "bald"), (232, 0, BERRY, SKIN_DARKEST, ESPRESSO, "long"), (430, 12, MUSTARD, SKIN_LIGHT, CHESTNUT, "bun"),
            (562, 4, FERN, SKIN_DARK, ESPRESSO, "short"), (694, 10, CREAM, SKIN_LIGHTEST, SANDY, "long"), (826, 2, VIOLET, SKIN_DARKEST, FROST, "short"),
            (980, 21, TAN, SKIN_LIGHT, ASH, "bun"), (1150, 18, CARROT, SKIN_DARK, ESPRESSO, "curls"), (1320, 10, BLUE, SKIN_LIGHTEST, HAZEL, "short"), (1490, 8, MOSS, SKIN_DARKEST, MUSTARD, "wrap"))


def chair(x):
    """The solid back of a chair, a slot near its top to lift it by, behind the neighbor sitting in it."""
    return f'<path d="M{x - 47},{H + 10} L{x - 50},884 Q{x - 50},870 {x - 36},870 H{x + 36} Q{x + 50},870 {x + 50},884 L{x + 47},{H + 10} Z" fill="{CHAIR}" {O}/><rect x="{x - 15}" y="880" width="30" height="8" rx="4" fill="{NAVY}"/>'


def scene_friends_meeting():
    c = screen() + prizes(486, 894, 640) + speaker(338, FLOOR + 14)
    c = focal_group(c, "a beer author's talk, door prizes beside him", 3)
    s = s_person(232, 1.68)
    c += "".join(neighbor(x, 776 + low, s, *look) + chair(x) for x, low, *look in AUDIENCE)
    return room() + lowered(c, 1) + panel(*PANEL)
