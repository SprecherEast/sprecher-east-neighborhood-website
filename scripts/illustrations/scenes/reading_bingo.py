"""Madison Public Library's Adult Winter Reading Challenge, Jan. 4 to March 31, 2027 (the City's release of Dec. 7,
2026): on a snowy day, a reader settles into an armchair by a library window, a bingo card half filled in and a
warm mug on the table in front.

Drawn from the release's photograph of the card (a blue sheet with a snowy header over a grid of pale squares) and
UW-Madison Art's photograph of Pinney Library's reading room before it opened (white shelves of bright books, a
deep red alcove, grey carpet). The card is a plain one of our own: the artist's drawing and the sticker are not
copied. The room is no named branch, since every library hands out the cards.
"""
from ..parts import *
from ..props import BOOKS, book, library_books, s_person
from ..table import arm, at_table

PANEL = (["Adult winter", "reading bingo"], ["Jan. 4 to March 31", "Ages 18 and up", "Cards at any library", "Prizes for 5 in a row"])
PPM = 300
CHAIR, CHAIR2 = "#2f7f86", "#25666c"
CARD, CELL = "#2f6496", "#eef4f8"


def library_room(floor):
    """A pale wall with a tall window on the snow at the left and white shelves of books at the right."""
    g = f'<rect width="{W}" height="{floor}" fill="#e9e3d6"/><rect x="-10" y="{floor}" width="{W + 20}" height="{H - floor + 10}" fill="#8f949c" {O}/>'
    x0, y0, x1, y1 = 74, 66, 344, 520
    g += window(x0, y0, x1, y1, mullion_grid=(1, 1), sashes=False, frame=14, glass="#c9d9e6")
    g += f'<clipPath id="snowy"><rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}"/></clipPath><g clip-path="url(#snowy)"><path d="M{x0},440 Q200,410 {x1},436 V{y1} H{x0} Z" fill="{SNOW}" {O}/>'
    g += bare_tree(168, 450, 330, "#6b5a4e", fine=True) + "".join(flake(x, y, r, edge=None) for x, y, r in ((98, 110, 6), (140, 190, 5), (232, 96, 6), (290, 150, 7), (318, 250, 5), (262, 300, 6), (108, 300, 6), (216, 220, 5), (300, 380, 6), (130, 396, 5), (330, 100, 5)))
    g += f'</g><path d="M{(x0 + x1) / 2:g},{y0} V{y1} M{x0},292 H{x1}" stroke="{TRIM}" stroke-width="9"/><rect x="{x0 - 26}" y="{y1 + 12}" width="{x1 - x0 + 52}" height="16" fill="{TRIM}" {O}/>'
    place("window", x0 - 26, y0 - 14, x1 + 26, y1 + 28)
    sx0, sx1, sy = 588, 905, 74
    g += f'<rect x="{sx0}" y="{sy}" width="{sx1 - sx0}" height="{floor - sy}" fill="#f7f5ef" {O}/>'
    for row in range(4):                                     # four shelves of books, spines out
        base = sy + 142 + row * 146
        g += f'<rect x="{sx0 + 14}" y="{base - 126}" width="{sx1 - sx0 - 28}" height="126" fill="#cfc8b9" {O}/>'
        x, k = sx0 + 20, row * 4
        while x < sx1 - 52:
            bw = 24 + (k * 7) % 15
            if (k + row) % 9 != 5: g += book(x, base, bw, 82 + (k * 17) % 32, BOOKS[(k * 2 + row) % 9])
            x += bw + 3; k += 1
    place("shelves", sx0, sy, sx1, floor)
    return g


def armchair(x, floor):
    """A deep armchair facing us, its middle at x; the reader is drawn between its back and its arms."""
    back = f'<rect x="{x - 158}" y="{floor - 400}" width="316" height="330" rx="52" fill="{CHAIR}" {O}/><path d="M{x},{floor - 392} V{floor - 120}" stroke="{CHAIR2}" stroke-width="5"/>'
    front = f'<rect x="{x - 116}" y="{floor - 150}" width="232" height="160" rx="20" fill="{CHAIR2}" {O}/>'
    front += "".join(f'<rect x="{x + d * 158 - 42}" y="{floor - 224}" width="84" height="226" rx="36" fill="{CHAIR}" {O}/>' for d in (-1, 1))
    place("armchair", x - 200, floor - 400, x + 200, floor)
    return back, front


def open_book(x, y, w=196, h=124):
    """An open book held up to read, seen from its covers, its lower middle at (x, y)."""
    g = f'<path d="M{x - w / 2 + 6:g},{y - h - 16} L{x},{y - h + 6} L{x + w / 2 - 6:g},{y - h - 16} L{x + w / 2 - 8:g},{y - h} H{x - w / 2 + 8:g} Z" fill="#fffaf0" {O}/>'
    g += "".join(f'<path d="M{x},{y - h + 10} L{x + d * w / 2:g},{y - h - 8} V{y - 14} L{x},{y} Z" fill="{RED}" {O}/><path d="M{x + d * 26},{y - h + 22} L{x + d * (w / 2 - 18):g},{y - h + 8}" stroke="#f0c9b8" stroke-width="7"/>' for d in (-1, 1))
    return g + f'<path d="M{x},{y - h + 10} V{y}" stroke="{NAVY}" stroke-width="7"/>'


def bingo_card(x0, x1, far, near, inset=34):
    """The bingo card lying on the table: a blue sheet, its word on a snowy header, five rows of five pale squares,
    the middle one starred, some ticked off."""
    at = lambda u, v: (x0 + inset * (1 - v) + (x1 - x0 - 2 * inset * (1 - v)) * u, far + (near - far) * v)
    quad = lambda u0, v0, u1, v1: "M" + " L".join(f"{a:.1f},{b:.1f}" for a, b in (at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1))) + " Z"
    g = f'<path d="{quad(0, 0, 1, 1)}" fill="{CARD}" {O}/>'
    hx0, hy0 = at(0, .02); hx1, hy1 = at(1, .3)
    g += "".join(flake(*map(round, at(u, v)), 4, edge=None) for u, v in ((.06, .1), (.14, .22), (.22, .08), (.8, .09), (.88, .22), (.95, .1)))
    g += text_in("BINGO", (hx0 + 60, hy0, hx1 - 60, hy1), 46, fill="#ffffff", role="lettering")
    ticked = {(0, 1), (1, 2), (2, 2), (3, 2), (3, 0), (4, 3)}
    for r in range(5):
        for c in range(5):
            u, v = .05 + c * .182, .32 + r * .132
            g += f'<path d="{quad(u, v, u + .164, v + .112)}" fill="{CELL if (c, r) != (2, 2) else YEL}" stroke="{NAVY}" stroke-width="2"/>'
            if (c, r) in ticked and (c, r) != (2, 2):
                mx, my = at(u + .082, v + .056)
                g += f'<path d="M{mx - 13:.1f},{my:.1f} l9,8 l18,-17" fill="none" stroke="{RED}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'
    return g


def mug(x, y, w=62):
    """A red mug of something hot standing at (x, y)."""
    h = w * 1.05
    g = outlined(f"M{x + w * .4:g},{y - h * .8:g} q{w * .5:g},0 {w * .42:g},{h * .3:g} q-2,{h * .22:g} {-w * .46:g},{h * .2:g}", RED, 7)
    g += f'<path d="M{x - w / 2:g},{y - h:g} V{y - 8} Q{x},{y + 8} {x + w / 2:g},{y - 8} V{y - h:g} Z" fill="{RED}" {O}/><ellipse cx="{x}" cy="{y - h:g}" rx="{w / 2:g}" ry="{w * .16:g}" fill="#6b4b3a" {O}/>'
    return g + "".join(f'<path d="M{x + d},{y - h - 16:g} q-10,-14 0,-26 q10,-12 0,-26" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".85"/>' for d in (-10, 12))


def scene_reading_bingo():
    floor, x, s = 700, 466, s_person(PPM, 1.7)
    b = library_room(floor)
    back, front = armchair(x, floor)
    b += back + at_table(x, 600, s, "#e0a030", SKIN_DARKEST, "#8d9099", hidden=104) + front
    b += "".join(f'<rect x="{x + d * 46 - 38}" y="560" width="76" height="190" rx="30" fill="#2b3556" {O}/>' for d in (-1, 1))
    y = 600 + 104 * s
    # elbows on the chair's arms, both hands on the book, the sleeves behind it
    b += "".join(arm(((x + d * 21 * s, y - 158 * s), (x + d * 134, 552), (x + d * 88, 584)), "#e0a030", SKIN_DARKEST, s) for d in (-1, 1))
    b += open_book(x, 612) + "".join(f'<circle cx="{x + d * 90}" cy="586" r="{6.4 * s:.1f}" fill="{SKIN_DARKEST}" {O}/>' for d in (-1, 1))
    far, near = 654, 840
    b += "".join(f'<rect x="{lx}" y="{near + 10}" width="30" height="{H - near}" fill="#a87545" {O}/>' for lx in (74, 830))
    b += f'<path d="M118,{far} H816 L884,{near} H50 Z" fill="#d9ae74" {O}/><rect x="50" y="{near}" width="834" height="20" fill="#b98554" {O}/>' + "".join(f'<path d="M{118 - 68 * t:.0f},{far + 186 * t:.0f} H{816 + 68 * t:.0f}" stroke="#c39255" stroke-width="3"/>' for t in (.3, .66))
    place("table", 50, far, 884, 860)
    b += bingo_card(196, 560, 664, 832)
    b += outlined("M584,706 L548,776", YEL, 9, 2.5) + f'<path d="M541,775 L555,782 L543,792 Z" fill="#f0d9b0" stroke="{NAVY}" stroke-width="2.5"/>'     # a pencil across its edge
    b += mug(134, 790) + library_books(604, 818)
    b = focal_group(b, "a reader with a winter reading bingo card", 3)
    return b + panel(*PANEL)
