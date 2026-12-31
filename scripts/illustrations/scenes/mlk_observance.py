"""The City of Madison and Dane County's MLK Day observance in the Overture Center's Capitol Theater
(mlkingcoalition.org/calendar): the community choir sings on its risers, its director in front, a lectern ready
for the keynote.

Drawn from Madison365's photographs of the choir at earlier observances (four or five rows on risers with a rail
at the end, greens on one side, black in the middle, reds on the other, a dark stage behind; a pale wood lectern
with a thin microphone) and Cinema Treasures' of the theater's inside (cinematreasures.org/theaters/9932/photos,
numbers 159837, 159836 and 76885: the thick cream and gold arch that steps in at its shoulder, crimson swags
edged in cream, slate blue walls, red seats). Everyone is invented: no
real singer, director or speaker is drawn, Dr. King included. We look at the right side of the stage, so the
dark stage at the top left stays clear for the date badge.
"""
from ..parts import *
from ..props import s_person
from ..table import arm, long_hair, spectator

PANEL = (["MLK Day", "observance", "at Overture"], ["Mon., Jan. 18", "5:15 to 7:30 p.m.", "Speech, award, choir", "Capitol Theater", "Across town"])
STAGE_DARK, STAGE_GLOW, BOARDS, BOARDS2 = "#171c30", "#2b3352", "#5b4a4d", "#74605f"
ARCH, ARCH_LIGHT, ARCH_SHADE = "#e3cf9f", "#f6e9c8", "#b99a5b"
VELVET, VELVET_DARK, FRINGE = "#a8283a", "#7c1a2b", "#f0e2c4"
WALL, WALL_DARK, SEAT, SEAT_DARK = "#4b5a68", "#394652", "#c23a35", "#93272a"
GREENS_WORN = (FERN, "#2f8f8a", "#8fb04a", GREEN, "#57a99a")
TROUSERS, RISER = "#1f2538", "#5c6680"
BLACKS_WORN = ("#444b5f", "#353b4e", "#50586d")
REDS_WORN = (CRIMSON, "#d63a34", "#d8434e", "#a83248")
PPM = 136                          # pixels per metre where the choir stands
FLOOR, STEP, LIP = 830, 57, 862    # the front row's feet, the rise from row to row as we see it, the stage's edge
INNER = "M-20,34 H560 Q606,36 626,66 Q640,92 676,96 Q728,102 742,140 Q750,168 778,176 Q812,188 812,238 V850"   # the arch's inner edge


def swag(x0, y0, x1, y1, drop):
    """One crimson swag hung between two points, its folds following the drape and a cream fringe below."""
    mid = (x0 + x1) / 2
    low = max(y0, y1) + drop
    g = f'<path d="M{x0},{y0} L{x1},{y1} Q{x1 - 6},{low - 8} {mid},{low} Q{x0 + 6},{low - 8} {x0},{y0} Z" fill="{VELVET}" {O}/>'
    rim = lambda x: y0 + (y1 - y0) * (x - x0) / (x1 - x0) - 5              # the folds start and end above the swag's top edge, under the arch
    g += "".join(f'<path d="M{x0 + 10 + k * 9},{rim(x0 + 10 + k * 9):.0f} Q{mid},{low * f + (y0 + y1) / 2 * (1 - f):.0f} {x1 - 10 - k * 9},{rim(x1 - 10 - k * 9):.0f}" fill="none" stroke="{VELVET_DARK}" stroke-width="5"/>' for k, f in enumerate((1.12, .82, .5)[:3 if y0 == y1 else 2]))
    return g + outlined(f"M{x0},{y0} Q{x0 + 6},{low - 8} {mid},{low} Q{x1 - 6},{low - 8} {x1},{y1}", FRINGE, 8, 2)


def theater():
    """The right side of the stage opening: the dark stage, the swags, the side curtain, the arch and the wall."""
    g = f'<defs><radialGradient id="stage" cx=".26" cy=".62" r=".5"><stop offset="0" stop-color="{STAGE_GLOW}"/><stop offset="1" stop-color="{STAGE_DARK}"/></radialGradient></defs>'
    g += f'<rect width="{W}" height="{H}" fill="url(#stage)"/>'
    g += f'<path d="M-10,740 H{W} V{LIP} H-10 Z" fill="{BOARDS}" {O}/>' + "".join(f'<path d="M-10,{y} H830" stroke="{BOARDS2}" stroke-width="2.5"/>' for y in (764, 794, 828))
    g += "".join(f'<path d="M{x},90 L{x - 150},{FLOOR} H{x + 170} Z" fill="{LIT}" opacity=".07"/>' for x in (120, 330, 540))      # the stage lights, falling on the choir
    # the side curtain, gathered against the arch
    g += f'<path d="M752,120 H830 V826 H760 Q746,480 752,120 Z" fill="{VELVET}" {O}/>' + "".join(f'<path d="M{x},180 Q{x - 6},500 {x + 3},822" fill="none" stroke="{VELVET_DARK}" stroke-width="6"/>' for x in (772, 791))
    g += f'<path d="M-20,30 H560 L640,60 L740,110 V138 H-20 Z" fill="{VELVET_DARK}"/>'
    for x0, y0, x1, y1, drop in ((-90, 28, 80, 28, 98), (80, 28, 250, 28, 98), (250, 28, 420, 28, 98), (420, 28, 588, 28, 98), (588, 28, 710, 92, 92), (710, 92, 812, 190, 82)):
        g += swag(x0, y0, x1, y1, drop)
    # the arch and the wall outside it
    g += f'<path d="{INNER} H{W + 10} V-10 H-20 Z" fill="{ARCH}" {O}/>'
    g += f'<path d="M-20,18 H566 Q622,22 642,56 Q654,76 688,80 Q742,86 760,126 Q768,152 794,160 Q830,174 830,238 V846" fill="none" stroke="{ARCH_LIGHT}" stroke-width="12"/>'
    g += f'<path d="M640,-10 Q668,30 706,34 Q780,42 802,88 Q812,112 836,122 Q892,146 892,238 V846" fill="none" stroke="{ARCH_SHADE}" stroke-width="7"/>'
    g += f'<path d="M700,-10 Q712,4 740,8 Q816,18 840,62 Q850,84 870,94 Q914,122 914,238 V850 H{W + 10} V-10 Z" fill="{WALL}" {O}/>'
    return g + f'<rect x="914" y="{LIP - 50}" width="{W - 904}" height="60" fill="{WALL_DARK}" {O}/><path d="M914,{LIP - 34} H{W}" stroke="{ARCH_SHADE}" stroke-width="6"/>'


def singer(x, y, s, shirt, skin, hair, long, pose):
    """One singer facing us: "sheet" holds a song sheet, "clap" claps, "rest" folds the hands, "behind"
    keeps them behind the back."""
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    g = f'<g transform="translate({x},{y}) scale({s:.3f})">{long_hair(hair, o)}</g>' if long else ""
    body = person(x, y, s, shirt=shirt, pants=TROUSERS, skin=skin, hair=hair, arm="none")
    at = lambda a, b: (x + a * s, y + b * s)
    hand, elbow = {"sheet": ((13, -124), (31, -126)), "clap": ((4, -138), (32, -130)), "rest": ((5, -108), (28, -128)), "behind": ((14, -112), (26, -128))}[pose]
    sheet = f'<rect x="{x - 15 * s:.1f}" y="{y - 154 * s:.1f}" width="{30 * s:.1f}" height="{32 * s:.1f}" fill="{PAPER}" stroke="{NAVY}" stroke-width="2.5"/>' if pose == "sheet" else ""
    arms = "".join(arm((at(d * 22, -159), at(d * elbow[0], elbow[1]), at(d * hand[0], hand[1])), shirt, skin, s) for d in (-1, 1))
    return g + (arms + body if pose == "behind" else body + sheet + arms)


def choir(x0, x1):
    """Four rows of neighbors on risers, the back row first: greens, then black, then reds."""
    s = s_person(PPM, 1.7)
    skins = (SKIN_LIGHTEST, SKIN_DARKEST, SKIN_LIGHT, SKIN_DARK)
    hairs = {SKIN_LIGHTEST: (SANDY, FROST, HAZEL, ASH), SKIN_LIGHT: (CHESTNUT, UMBER, FROST), SKIN_DARK: (ESPRESSO, ASH), SKIN_DARKEST: (ESPRESSO, ESPRESSO, FROST)}
    poses = ("sheet", "rest", "clap", "sheet", "clap")
    # hands stay whole: behind another singer they are up, clapping or with a sheet; beside the director they
    # are behind the back
    near = {(0, 3): "behind", (0, 4): "behind", (1, 2): "clap", (1, 3): "clap", (1, 4): "clap", (2, 5): "clap"}
    n, g = 8, ""
    gap = (x1 - x0) / (n - .5)
    for row in (3, 2, 1, 0):
        y = FLOOR - row * STEP
        if row:   # the riser this row stands on
            g += f'<rect x="{x0 - 38:.0f}" y="{y - 4}" width="{x1 - x0 + 117:.0f}" height="{STEP + 4}" fill="{RISER}" {O}/><rect x="{x0 - 38:.0f}" y="{y - 4}" width="{x1 - x0 + 117:.0f}" height="9" fill="{SILVER}" {O}/>'
        for k in range(n):
            x = round(x0 + gap * (k + (.5 if row % 2 else 0)), 1)
            i = k * 3 + row * 5
            t = (x - x0) / (x1 - x0)
            worn = GREENS_WORN if t < .34 else BLACKS_WORN if t < .67 else REDS_WORN
            skin = skins[(k + row) % 4]
            hair = hairs[skin][(k // 2 + row) % len(hairs[skin])]
            g += singer(x, y, round(s * (1 + .03 * ((i * 7) % 5 - 2) / 2), 3), worn[(k + 2 * row) % len(worn)], skin, hair, (k * 2 + row) % 3 == 0, near.get((row, k), "clap" if row and poses[i % 5] == "rest" else poses[i % 5]))
        if row == 3: g += end_rail(x1 + 49, y + 2)   # behind the nearer rows
    place("choir on risers", x0 - 38, FLOOR - 3 * STEP - 206, x1 + 79, FLOOR + 6)
    return g


def end_rail(x, y, w=18, h=118):
    """The safety rail at the end of the top riser: a closed loop on two posts, with a bar across the middle."""
    return outlined(f"M{x},{y} V{y - h + w / 2:g} q0,-{w / 2:g} {w / 2:g},-{w / 2:g} q{w / 2:g},0 {w / 2:g},{w / 2:g} V{y} M{x},{y - h * .5:.0f} H{x + w}", SILVER, 5, 2.5)


def director(x, y):
    """The director, seen from behind, both arms raised."""
    s = s_person(PPM * 1.06, 1.74)
    g = person(x, y, s, shirt=CREAM, pants=TROUSERS, skin=SKIN_DARK, hair=ESPRESSO, arm="none", back=True)
    at = lambda a, b: (x + a * s, y + b * s)
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    g += (f'<g transform="translate({x},{y}) scale({s:.3f})"><path d="M-23,-166 Q0,-172 23,-166 L23.5,-80 Q0,-76 -23.5,-80 Z" fill="{CREAM}" {o}/>'   # a jacket to the hip,
          f'<path d="M0,-164 V-81" stroke="{ARCH_SHADE}" stroke-width="2.5"/></g>')                                                                 # with a seam down the back
    return g + "".join(arm((at(d * 21, -158), at(d * 43, -136), at(d * 62, -170)), CREAM, SKIN_DARK, s) for d in (-1, 1))


def lectern(x, y):
    """The pale wood lectern, 1.2 m tall, seen from the seats, a thin microphone bent over it."""
    h = 1.2 * PPM * 1.06
    g = outlined(f"M{x + 8},{y - h:.0f} q2,-34 -16,-44", SILVER, 4, 2) + f'<ellipse cx="{x - 11}" cy="{y - h - 46:.0f}" rx="9" ry="6" fill="{SILVER}" {O}/>'
    g += f'<path d="M{x - 22},{y - h + 30:.0f} H{x + 22} L{x + 26},{y - 10} H{x - 26} Z" fill="{LIGHT_WOOD}" {O}/><path d="M{x},{y - h + 34:.0f} V{y - 12}" stroke="{LIGHT_WOOD2}" stroke-width="4"/>'
    g += f'<rect x="{x - 36}" y="{y - 12}" width="72" height="12" fill="{LIGHT_WOOD2}" {O}/>'
    g += f'<path d="M{x - 35},{y - h:.0f} H{x + 35} L{x + 42},{y - h + 36:.0f} H{x - 42} Z" fill="{CUT_WOOD}" {O}/>'
    place("lectern", x - 42, y - h - 52, x + 42, y)
    return g


def neighbor(x, crown, s, shirt, skin, hair, style="short"):
    """Someone in the seats, seen from behind. `style`: "short", "long", "bun", "curls", "bald" (a bare
    patch on the crown) or "wrap" (a head wrap in the colour `hair`)."""
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    g = spectator(x, crown, s, shirt, skin, hair, style == "long")
    top = {"bun": f'<circle cx="0" cy="-209" r="7.5" fill="{hair}" {o}/>',
           "curls": f'<path d="M-15,-176 q-8,-5 -4,-12 q-7,-8 1,-14 q0,-9 9,-8 q9,-8 18,0 q9,-1 9,8 q8,6 1,14 q4,7 -4,12 q-15,7 -30,0 Z" fill="{hair}" {o}/>',
           "bald": f'<ellipse cx="0" cy="-198" rx="8.5" ry="4.8" fill="{skin}"/>',
           "wrap": f'<path d="M-15,-183 Q-19,-206 0,-209 Q19,-206 15,-183 Q0,-176 -15,-183 Z" fill="{hair}" {o}/><path d="M-15,-190 Q0,-198 15,-186 M-12,-200 Q3,-205 14,-196" fill="none" stroke="{NAVY}" stroke-width="{1.8 / s * 1.35:.2f}"/>'}.get(style, "")
    return g + (f'<g transform="translate({x},{crown + 205 * s:.1f}) scale({s:.3f})">{top}</g>' if top else "")


# the row in front of us: how far below the tallest, shirt, skin, hair, how it is worn
HOUSE = ((4, DENIM, SKIN_LIGHTEST, CHESTNUT, "long"), (0, MUSTARD, SKIN_DARKEST, ESPRESSO, "curls"), (13, BERRY, SKIN_DARK, ESPRESSO, "short"),
         (13, PINE, SKIN_LIGHT, FROST, "bald"), (2, TAN, SKIN_DARKEST, VIOLET, "wrap"), (12, LINEN, SKIN_LIGHTEST, FROST, "bun"),
         (18, BLUE, SKIN_LIGHT, UMBER, "short"), (8, MOSS, SKIN_DARK, ESPRESSO, "long"), (1, CREAM, SKIN_LIGHTEST, HAZEL, "short"),
         (11, VIOLET, SKIN_DARKEST, ESPRESSO, "bun"), (5, SILVER, SKIN_LIGHT, SANDY, "long"), (2, FERN, SKIN_DARK, ESPRESSO, "bald"),
         (9, CARROT, SKIN_LIGHTEST, ASH, "curls"), (4, BERRY, SKIN_DARKEST, "#2f8f8a", "wrap"), (0, DENIM, SKIN_LIGHT, CHESTNUT, "short"))


def seats():
    """The front of the stage and, nearest us, a row of red seats with a neighbor in each."""
    g = f'<rect x="-10" y="{LIP}" width="{W + 20}" height="{H - LIP + 10}" fill="{WALL_DARK}" {O}/><path d="M-10,{LIP + 7} H{W}" stroke="{ARCH_SHADE}" stroke-width="5"/>'
    s = s_person(166, 1.7)
    for k, (low, *look) in enumerate(HOUSE):
        g += neighbor(86 + 108 * k, 824 + low, s, *look)
    return g + "".join(f'<path d="M{x - 48},{H + 10} V896 Q{x - 48},882 {x - 34},882 H{x + 34} Q{x + 48},882 {x + 48},896 V{H + 10} Z" fill="{SEAT}" {O}/><path d="M{x - 34},{H} V896 H{x + 34} V{H}" fill="none" stroke="{SEAT_DARK}" stroke-width="4"/>' for x in range(-22, W, 108))


def scene_mlk_observance():
    x0, x1 = 88, 648
    c = choir(x0, x1)
    c += director(round(x0 + (x1 - x0) / 7.5 * 3.5), 848) + lectern(762, 834)
    c = focal_group(c, "the community choir on its risers", 35)
    return theater() + lowered(c + seats(), 1) + panel(*PANEL)
