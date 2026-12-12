"""Library holiday closures: a December wall calendar at home with the library's closed days marked,
and a stack of library books waiting on the shelf below it, a pine sprig beside them. The calendar
is the subject; it is drawn as a real month (December 2026 starts on a Tuesday) and the panel lists
every closed day, January's included."""
from ..parts import *

PPM = 760          # pixels per metre: a close view of one wall
WALL = "#e9e3d6"
CLOSED = (24, 25, 31)
FIRST_COL = 2      # Dec. 1, 2026 is a Tuesday; weeks start on Sunday


def wall_calendar(x, y, ppm, w=.98, h=.78):
    """A wall calendar page w by h metres, its top-left corner at (x, y): the month on a green band,
    the weekday initials, and the days in a grid, the closed days filled red."""
    W_, H_ = w * ppm, h * ppm
    place("wall calendar", x, y - 30, x + W_, y + H_, size=H_)
    g = f'<circle cx="{x + W_ / 2:g}" cy="{y - 22:g}" r="8" fill="{NAVY}"/><path d="M{x + 40:g},{y:g} L{x + W_ / 2:g},{y - 22:g} L{x + W_ - 40:g},{y:g}" fill="none" stroke="{NAVY}" stroke-width="3"/>'
    g += f'<rect x="{x:g}" y="{y:g}" width="{W_:g}" height="{H_:g}" rx="10" fill="#ffffff" {O}/>'
    hb = 100
    g += f'<rect x="{x:g}" y="{y:g}" width="{W_:g}" height="{hb}" rx="10" fill="{GREEN}" {O}/>'
    g += text_in("DECEMBER", (x + 20, y + 10, x + W_ - 20, y + hb - 10), 58, fill="#ffffff", role="lettering")
    m = 18; cw = (W_ - 2 * m) / 7
    wy0 = y + hb + 8; rh = 74
    for i, d in enumerate("SMTWTFS"):
        cx0 = x + m + i * cw
        g += text_in(d, (cx0, wy0, cx0 + cw, wy0 + rh - 10), 48, fill="#6b7280", role="lettering")
    gy0 = wy0 + rh
    rows = 5; gh = (y + H_ - m - gy0) / rows
    for day in range(1, 32):
        r, col = divmod(FIRST_COL + day - 1, 7)
        cx0, cy0 = x + m + col * cw, gy0 + r * gh
        g += f'<rect x="{cx0:g}" y="{cy0:g}" width="{cw:g}" height="{gh:g}" fill="none" stroke="#d6d9e0" stroke-width="2"/>'
        fill = NAVY
        if day in CLOSED:
            g += f'<rect x="{cx0 + 4:g}" y="{cy0 + 4:g}" width="{cw - 8:g}" height="{gh - 8:g}" rx="8" fill="{RED}" {O}/>'
            fill = "#ffffff"
        g += text_in(str(day), (cx0 + 4, cy0 + 4, cx0 + cw - 4, cy0 + gh - 4), 46, fill=fill, role="lettering")
    return g


def library_books(x, y):
    """A stack of two library books lying on a shelf at y, its left end at x, spine labels showing."""
    g = ""
    for k, (w, c) in enumerate(((230, "#4f8fc0"), (210, "#c0392b"))):
        bx = x + (k * 13) % 30
        g += f'<rect x="{bx}" y="{y - 34 * (k + 1)}" width="{w}" height="32" rx="3" fill="{c}" {O}/>'
        g += f'<rect x="{bx + w - 40}" y="{y - 34 * (k + 1) + 8}" width="24" height="16" fill="#ffffff" {O}/>'
    return g


def scene_library_holidays():
    b = f'<rect width="{W}" height="{H}" fill="{WALL}"/>'
    b += focal(wall_calendar(110, 140, PPM), "December calendar with the closed days")
    shelf_y = 815
    b += f'<rect x="60" y="{shelf_y}" width="840" height="22" fill="#8b6a46" {O}/>'
    b += f'<path d="M110,{shelf_y + 22} l0,30 M850,{shelf_y + 22} l0,30" stroke="{NAVY}" stroke-width="8"/>'
    b += library_books(120, shelf_y)
    for k in range(5):                                                    # a pine sprig on the shelf
        b += f'<path d="M{620 + k * 40},{shelf_y} q10,-40 40,-60" fill="none" stroke="#2f7a3f" stroke-width="12" stroke-linecap="round"/>'
    b += f'<circle cx="700" cy="{shelf_y - 30}" r="12" fill="{RED}" {O}/><circle cx="760" cy="{shelf_y - 44}" r="12" fill="{RED}" {O}/>'
    return b + panel(["Libraries", "closed for", "the holidays"], ["Dec. 24 and 25", "Dec. 31 and Jan. 1", "Mon., Jan. 18", "Pinney included"])
