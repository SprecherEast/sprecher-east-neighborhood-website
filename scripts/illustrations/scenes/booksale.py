"""The Friends of Pinney Library pop-up book sale: long sale tables piled with books in the library's
atrium, a hand-lettered BOOK SALE board on an easel, and neighbors browsing, one already holding a
full tote bag. The atrium is drawn plainly (tall windows, light floor), with no invented sign; the
panel carries the facts."""
from ..parts import *
from ..props import s_person

PANEL = (["Pop-up", "book sale"], ["Sat., Dec. 12", "9:30 a.m. to 4:30", "$5 a bag after 3:30", "Pinney Library atrium"])
WALL = "#e8e1d2"; FLOOR = "#d9c7a4"
PPM = 230          # pixels per metre, before the event scene is lowered
FLOOR_Y = 560
BOOK_COLS = ("#c0392b", "#4f8fc0", "#2f7a3f", "#f2b632", "#7d3c98", "#e3dcc8", "#a8714f", "#1f2a44")


def sale_table(x, y, ppm, length=2.4):
    """A folding table `length` metres long, 0.75 m high, its top at y - 0.75 m, covered in books:
    spines-up rows in boxes and a few short stacks lying flat."""
    w, h = length * ppm, .75 * ppm
    top = y - h
    place("table", x, top - .45 * ppm, x + w, y, size=w)
    g = f'<rect x="{x + 18:g}" y="{top:g}" width="10" height="{h:g}" fill="#6b7280" {O}/><rect x="{x + w - 28:g}" y="{top:g}" width="10" height="{h:g}" fill="#6b7280" {O}/>'
    g += f'<rect x="{x:g}" y="{top:g}" width="{w:g}" height="{.2 * ppm:g}" fill="#2f7a3f" {O}/>'   # tablecloth skirt
    g += f'<rect x="{x - 6:g}" y="{top - 8:g}" width="{w + 12:g}" height="12" rx="3" fill="#f5ede1" {O}/>'
    bx, i = x + 14, 0
    while bx < x + w - 60:                                                # boxes of books, spines up
        bw = .5 * ppm
        g += f'<rect x="{bx:g}" y="{top - .3 * ppm:g}" width="{bw:g}" height="{.3 * ppm:g}" fill="#c8a06a" {O}/>'
        sx = bx + 6
        while sx < bx + bw - 14:
            sw = 10 + (i * 7) % 8; sh = .2 * ppm + (i * 11) % 22
            g += f'<rect x="{sx:g}" y="{top - .3 * ppm - sh + .12 * ppm:g}" width="{sw:g}" height="{sh:g}" fill="{BOOK_COLS[i % 8]}" {O}/>'
            sx += sw + 2; i += 1
        bx += bw + .18 * ppm
        if bx < x + w - 60:                                               # a short flat stack between boxes
            for k in range(3):
                g += f'<rect x="{bx - .15 * ppm + k * 3:g}" y="{top - 14 - k * 13:g}" width="{.12 * ppm:g}" height="12" fill="{BOOK_COLS[(i + k) % 8]}" {O}/>'
    return g


def easel(x, y, ppm):
    """An A-frame board 1.2 m high reading BOOK SALE, hand-lettered."""
    h, w = 1.2 * ppm, .75 * ppm
    place("easel", x - w / 2, y - h, x + w / 2, y, size=h)
    g = f'<path d="M{x - w / 2:g},{y:g} L{x - w / 2 + 14:g},{y - h:g} L{x + w / 2 - 14:g},{y - h:g} L{x + w / 2:g},{y:g}" fill="none" stroke="{NAVY}" stroke-width="8" stroke-linejoin="round"/>'
    bx0, by0, bx1, by1 = x - w / 2 + 6, y - h + 10, x + w / 2 - 6, y - .3 * h
    g += f'<rect x="{bx0:g}" y="{by0:g}" width="{bx1 - bx0:g}" height="{by1 - by0:g}" rx="6" fill="#ffffff" {O}/>'
    mid = (by0 + by1) / 2
    g += text_in("BOOK", (bx0 + 8, by0 + 8, bx1 - 8, mid), 44, fill=RED, role="lettering")
    g += text_in("SALE", (bx0 + 8, mid, bx1 - 8, by1 - 8), 44, fill=RED, role="lettering")
    return g


def tote(x, y, s):
    """A cloth tote bag hanging at (x, y), full of books."""
    return (f'<path d="M{x - 18 * s:g},{y:g} q{18 * s:g},{-30 * s:g} {36 * s:g},0" fill="none" stroke="{NAVY}" stroke-width="4"/>'
            f'<rect x="{x - 26 * s:g}" y="{y:g}" width="{52 * s:g}" height="{50 * s:g}" rx="5" fill="#e3dcc8" {O}/>'
            f'<rect x="{x - 18 * s:g}" y="{y - 12 * s:g}" width="{10 * s:g}" height="{18 * s:g}" fill="#4f8fc0" {O}/>'
            f'<rect x="{x - 4 * s:g}" y="{y - 16 * s:g}" width="{10 * s:g}" height="{22 * s:g}" fill="#c0392b" {O}/>')


def scene_book_sale():
    k = EVENT_SCENE_SCALE
    b = f'<rect width="{W}" height="{H}" fill="{WALL}"/>'
    top = H - (H - FLOOR_Y) * k
    b += f'<rect x="0" y="{top:g}" width="{W}" height="{H - top:g}" fill="{FLOOR}" {O}/>'
    c = ""
    for i in range(2):                                                    # tall atrium windows, clear of the date badge
        wx = 240 + i * 320
        c += f'<rect x="{wx}" y="40" width="240" height="{FLOOR_Y - 90}" fill="{GLASS}" {O}/>'
        c += f'<path d="M{wx + 120},40 L{wx + 120},{FLOOR_Y - 50}" stroke="{NAVY}" stroke-width="5"/>'
        c += f'<path d="M{wx + 30},60 L{wx + 10},{FLOOR_Y - 70}" stroke="#fff" stroke-width="18" opacity=".35"/>'
    s = s_person(PPM, 1.7)
    c += person(330, FLOOR_Y + 190, s, shirt=BLUE, pants="#3b3f52", skin=SKIN_DARKEST, arm="reach")
    c += person(600, FLOOR_Y + 195, s_person(PPM, 1.62), shirt="#7d3c98", pants="#2b3556", skin=SKIN_LIGHTEST, hair="#8a5a2b", arm="down", flip=True)
    c += focal_group(sale_table(180, FLOOR_Y + 250, PPM, 2.9), "neighbors browsing the table of books", 3)
    c += easel(110, FLOOR_Y + 330, PPM)
    s2 = s_person(PPM, 1.75)
    c += person(850, FLOOR_Y + 330, s2, shirt=YEL, pants="#2b3556", skin=SKIN_MID, hair="#1f1a17")
    c += tote(850 + 30 * s2, FLOOR_Y + 330 - 98 * s2, s2)
    return b + lowered(c) + panel(*PANEL)
