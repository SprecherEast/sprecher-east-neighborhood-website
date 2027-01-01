"""The Friends of Pinney Library's annual meeting, Jan. 30, 2027, in the library's Community Rooms: an author shows
neighbors an early Wisconsin brewery on the screen, the door prizes on a table beside her.

Drawn from OPN Architects' photographs of the branch (opnarchitects.com, its Pinney Library project page): rooms
walled in glass under a deep red band, a red wall with a white board, white shelves of bright books beyond, grey
striped carpet. None of them shows the Community Rooms themselves, so the room is made of the branch's own parts. The
brewery on the screen is no named one: its long stone front and brick tower follow the kind in the National Brewery
Museum's photograph of Potosi, its barrels the museum's own, and its wagon (tall hat, small front wheels) the Library
of Congress's of a brewery's delivery wagon. Nobody real is drawn, the author included. A talk, not a tasting: nothing
is poured. The glass at the top left stays clear for the date badge.
"""
from ..parts import *
from ..props import BOOKS, book, s_person
from ..table import arm, neighbor

PANEL = (["Friends of", "Pinney Library"], ["Annual meeting", "2 to 3:30 p.m.", "Beer history talk", "Door prizes", "Everyone welcome"])
PPM = 205                                   # pixels per metre where the speaker stands
FLOOR = 792
ROOM_RED, ROOM_RED2 = "#b23a2c", "#8f2c22"  # the branch's red wall and band, and their shade
CEILING, CARPET, CARPET2 = "#eef0ef", "#7d828c", "#6b707b"
SEEN = "#dfe9ec"                            # the library seen through the glass
SEPIA, SEPIA2, SEPIA3, SEPIA_INK = "#f1e3c6", "#d9bf92", "#b58e5c", "#5a4028"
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
    g += f'<path d="M252,722 H420 V{FLOOR - 26} H252 Z" fill="#aeb4bc"/><path d="M252,722 H420" stroke="#8c96a8" stroke-width="2"/>'    # the library's carpet
    g += f'<path d="M262,120 V{FLOOR - 26}" stroke="#8c96a8" stroke-width="5"/><rect x="418" y="50" width="24" height="{FLOOR - 50}" fill="{SILVER}" {O}/>'
    g += f'<rect x="-10" y="50" width="440" height="72" fill="{ROOM_RED}" {O}/><path d="M-10,110 H430" stroke="{ROOM_RED2}" stroke-width="6"/>'
    g += indoor_floor(FLOOR, CARPET)
    place("glass wall", -10, 120, 430, FLOOR, bleed="sides")
    return g + "".join(f'<path d="M{x},{y} h{w}" stroke="{CARPET2}" stroke-width="9"/>' for x, y, w in ((30, 816, 150), (240, 838, 220), (520, 812, 180), (760, 840, 160), (1000, 818, 210), (1300, 836, 190)))


def barrel(x, y, r):
    """The round end of a barrel on its side, its middle at (x, y)."""
    return (f'<circle cx="{x}" cy="{y}" r="{r}" fill="{SEPIA3}" stroke="{SEPIA_INK}" stroke-width="3"/><circle cx="{x}" cy="{y}" r="{r * .68:.1f}" fill="{SEPIA2}" stroke="{SEPIA_INK}" stroke-width="2"/>'
            f'<path d="M{x - r * .22:.1f},{y - r * .62:.1f} V{y + r * .62:.1f} M{x + r * .22:.1f},{y - r * .62:.1f} V{y + r * .62:.1f}" stroke="{SEPIA_INK}" stroke-width="1.6"/>')


def wheel(x, y, r):
    spokes = "".join(f"M{x},{y} l{r * math.cos(k * math.pi / 4):.1f},{r * math.sin(k * math.pi / 4):.1f} " for k in range(8))
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="none" stroke="{SEPIA_INK}" stroke-width="5"/><path d="{spokes}" stroke="{SEPIA_INK}" stroke-width="2.5"/><circle cx="{x}" cy="{y}" r="4.5" fill="{SEPIA_INK}"/>'


def horse(x, y, k=1):
    """A work horse in harness walking left, its hooves at y and the middle of its back at x."""
    d = ("M46,-84 Q22,-92 -6,-86 Q-22,-88 -32,-102 L-42,-118 L-44,-129 L-51,-119 Q-62,-113 -77,-95 Q-80,-88 -73,-85 L-58,-90 Q-50,-82 -46,-68 "
         "Q-43,-54 -35,-50 L-39,-26 L-43,0 H-32 L-28,-24 L-21,-48 L-18,-24 L-20,0 H-9 L-8,-24 L-6,-48 Q8,-44 22,-48 L31,-26 L26,0 H37 L43,-24 L40,-46 L49,-26 L50,0 H61 L58,-28 L52,-50 Q60,-70 46,-84 Z")
    g = f'<g transform="translate({x},{y}) scale({k})"><path d="M50,-78 Q68,-70 62,-36" fill="none" stroke="{SEPIA_INK}" stroke-width="7" stroke-linecap="round"/><path d="{d}" fill="{SEPIA3}" stroke="{SEPIA_INK}" stroke-width="3" stroke-linejoin="round"/>'
    g += f'<path d="M-42,-119 Q-28,-108 -14,-88" fill="none" stroke="{SEPIA_INK}" stroke-width="7" stroke-linecap="round"/><path d="M-26,-94 Q-40,-74 -32,-52" fill="none" stroke="{SEPIA_INK}" stroke-width="6"/>'
    return g + f'<path d="M-34,-70 L64,-56 M6,-87 V-47" stroke="{SEPIA_INK}" stroke-width="3"/><circle cx="-59" cy="-104" r="2.6" fill="{SEPIA_INK}"/></g>'


def old_brewery():
    """The picture on the screen: an early Wisconsin brewery, its horse and a wagon of barrels in front."""
    x0, y0, x1, y1 = SCREEN
    ink = f'stroke="{SEPIA_INK}" stroke-width="3" stroke-linejoin="round"'
    g = f'<rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="{SEPIA}"/>'
    # the chimney, the brick tower and the long stone front
    g += f'<path d="M842,214 L846,112 H864 L868,214 Z" fill="{SEPIA3}" {ink}/><path d="M846,106 q-4,-10 -16,-7 q-8,-10 -20,-3 q-14,-2 -16,8 q12,8 24,2 q12,8 28,0 Z" fill="{SEPIA2}"/>'
    g += f'<rect x="610" y="150" width="112" height="180" fill="{SEPIA3}" {ink}/><path d="M600,152 L666,108 L732,152 Z" fill="{SEPIA_INK}"/>'
    g += f'<rect x="470" y="222" width="410" height="112" fill="{SEPIA2}" {ink}/><path d="M470,224 V196 H610 V224 Z M722,224 V196 H864 L890,224 Z" fill="{SEPIA_INK}"/>'
    arch = lambda x, y, w, h: f'<path d="M{x},{y + h} V{y + w / 2:g} A{w / 2:g},{w / 2:g} 0 0 1 {x + w},{y + w / 2:g} V{y + h} Z" fill="{SEPIA}" {ink}/>'
    g += "".join(arch(x, 166, 20, 34) for x in (632, 680)) + "".join(arch(x, 240, 18, 34) for x in (512, 552, 592, 720, 760, 800, 840))
    g += f'<path d="M{x0},332 H{x1} V{y1} H{x0} Z" fill="{SEPIA2}"/><path d="M{x0},332 H{x1}" stroke="{SEPIA_INK}" stroke-width="2.5"/>'
    # the wagon: barrels behind low rails, the driver on his seat, the horse in front
    g += f'<path d="M650,344 L608,342" stroke="{SEPIA_INK}" stroke-width="4"/>'
    g += "".join(barrel(x, 320, 17) for x in (710, 745, 780, 815)) + "".join(barrel(x, 290, 17) for x in (727, 762, 797))
    g += f'<rect x="646" y="337" width="196" height="13" fill="{SEPIA_INK}"/><path d="M652,338 V308 M646,308 H680" stroke="{SEPIA_INK}" stroke-width="5"/>'
    g += f'<path d="M656,306 L660,270 Q669,262 678,270 L682,306 Z" fill="{SEPIA_INK}"/><path d="M660,304 L642,308 L644,336" fill="none" stroke="{SEPIA_INK}" stroke-width="9" stroke-linejoin="round"/><circle cx="669" cy="256" r="9" fill="{SEPIA}" stroke="{SEPIA_INK}" stroke-width="2.5"/><path d="M656,251 H682 M662,250 V242 H676 V250" stroke="{SEPIA_INK}" stroke-width="4" fill="{SEPIA_INK}"/>'
    g += f'<path d="M636,294 L552,303" fill="none" stroke="{SEPIA_INK}" stroke-width="2.5"/><path d="M667,276 L656,292 L637,292" fill="none" stroke="{SEPIA_INK}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>'
    g += wheel(684, 358, 20) + wheel(806, 362, 24) + horse(568, 386, .9)
    return g


def screen():
    x0, y0, x1, y1 = SCREEN
    g = f'<rect x="{x0 - 24}" y="{y0 - 30}" width="{x1 - x0 + 48}" height="18" rx="5" fill="{SILVER}" {O}/><rect x="{x0 - 12}" y="{y0 - 12}" width="{x1 - x0 + 24}" height="{y1 - y0 + 24}" fill="#fff" {O}/>'
    g += clipped("slide", x0, y0, x1, y1, old_brewery())
    place("screen", x0 - 24, y0 - 30, x1 + 24, y1 + 12)
    return g


def speaker(x, y):
    """The author, a book of hers in one hand, the other showing the picture."""
    s = s_person(PPM, 1.74)
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    at = lambda a, b: (x + a * s, y + b * s)
    g = f'<g transform="translate({x},{y}) scale({s:.3f})"><circle cx="0" cy="-209" r="8" fill="{ESPRESSO}" {o}/></g>'
    g += person(x, y, s, shirt=PINE, pants=JEANS, skin=SKIN_DARK, hair=ESPRESSO, arm="none")
    g += f'<g transform="translate({x},{y}) scale({s:.3f})"><path d="M-9,-169 L0,-150 L9,-169 Z" fill="{LINEN}" {o}/></g>'
    g += arm((at(21, -158), at(45, -136), at(74, -170)), PINE, SKIN_DARK, s)
    bx, by = at(-62, -171)                  # the book held up, a barrel on its plain cover
    g += arm((at(-21, -158), at(-44, -136), (bx, by)), PINE, SKIN_DARK, s)
    g += f'<rect x="{bx - 27:.0f}" y="{by - 78:.0f}" width="54" height="74" rx="3" fill="{YEL}" {O}/><rect x="{bx - 27:.0f}" y="{by - 78:.0f}" width="9" height="74" fill="{CARROT}" {O}/>'
    g += f'<path d="M{bx - 7:.0f},{by - 58:.0f} H{bx + 15:.0f} Q{bx + 23:.0f},{by - 42:.0f} {bx + 15:.0f},{by - 26:.0f} H{bx - 7:.0f} Q{bx - 15:.0f},{by - 42:.0f} {bx - 7:.0f},{by - 58:.0f} Z" fill="{BROWN}" stroke="{NAVY}" stroke-width="2.5"/><path d="M{bx - 10:.0f},{by - 49:.0f} h28 M{bx - 10:.0f},{by - 35:.0f} h28" stroke="{NAVY}" stroke-width="2.5"/>'
    return g + f'<circle cx="{bx:.1f}" cy="{by:.1f}" r="{6.4 * s:.1f}" fill="{SKIN_DARK}" {O}/>'


def bow(x, y, c, k=1):
    """A ribbon bow, its knot at (x, y)."""
    return "".join(f'<path d="M{x},{y} q{d * 8 * k:g},{-16 * k:g} {d * 22 * k:g},{-9 * k:g} q{d * 3 * k:g},{12 * k:g} {-d * 22 * k:g},{9 * k:g} Z" fill="{c}" {O}/>' for d in (-1, 1)) + f'<circle cx="{x}" cy="{y}" r="{5 * k:g}" fill="{c}" {O}/>'


def prizes(x0, x1, top):
    """The door prizes on their table: a gift basket, a plant, gift boxes tied with a ribbon, and the bowl of tickets."""
    g = f'<path d="M{x0 + 12},{top + 12} V{FLOOR + 6} M{x1 - 12},{top + 12} V{FLOOR + 6}" stroke="{NAVY}" stroke-width="12"/><path d="M{x0},{top} H{x1} V{top + 92} H{x0} Z" fill="{DENIM}" {O}/>' + text_in("PINNEY LIBRARY", (x0 + 6, top + 4, x1 - 6, top + 88), 46, fill="#fff", role="lettering")
    a = x0 + 70                             # the basket, a jar and a tin in tissue
    g += outlined(f"M{a - 42},{top - 42} Q{a},{top - 166} {a + 42},{top - 42}", HANDLE, 8)
    g += f'<rect x="{a - 19}" y="{top - 84}" width="20" height="44" rx="4" fill="{BERRY}" {O}/><rect x="{a - 21}" y="{top - 92}" width="24" height="11" rx="3" fill="{YEL}" {O}/><rect x="{a + 5}" y="{top - 76}" width="17" height="38" fill="{FERN}" {O}/>'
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


# the neighbors in front of us: shirt, skin, hair, how it is worn
AUDIENCE = ((DENIM, SKIN_LIGHTEST, FROST, "bald"), (BERRY, SKIN_DARKEST, ESPRESSO, "long"), (MUSTARD, SKIN_LIGHT, CHESTNUT, "bun"), (FERN, SKIN_DARK, ESPRESSO, "short"),
            (CREAM, SKIN_LIGHTEST, SANDY, "long"), (VIOLET, SKIN_DARKEST, FROST, "curls"), (TAN, SKIN_LIGHT, ASH, "bun"), (CARROT, SKIN_DARK, ESPRESSO, "long"),
            (BLUE, SKIN_LIGHTEST, HAZEL, "short"), (MOSS, SKIN_DARKEST, MUSTARD, "wrap"))


def scene_friends_meeting():
    c = screen() + prizes(486, 894, 640) + speaker(338, FLOOR + 14)
    c = focal_group(c, "a talk about an early brewery, door prizes beside it", 3)
    s = s_person(258, 1.68)
    for k, (x, low) in enumerate(((84, 6), (232, 0), (430, 12), (572, 4), (716, 10), (872, 6), (1030, 20), (1190, 2), (1350, 10), (1510, 10))):
        c += neighbor(x, 784 + low, s, *AUDIENCE[k])
    return room() + lowered(c, 1) + panel(*PANEL)
