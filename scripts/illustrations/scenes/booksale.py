"""The Friends of Pinney Library pop-up book sale, told by its best deal: a canvas tote bag stuffed
to the brim with books on the sale table, a "$5 a bag" tag hanging from its handle, and crates of
books waiting beside it. Close up and drawn at one scale; the wall above stays clear for the date
badge. The panel carries the facts."""
from ..parts import *

PANEL = (["Pop-up", "book sale"], ["Sat., Dec. 12", "9:30 a.m. to 4:30", "$5 a bag after 3:30", "Pinney Library atrium"])
WALL = "#e8e1d2"; TABLE = "#2f7a3f"
PPM = 1000         # a close view of the table top
TOP = 700          # the table top
BOOKS = ("#c0392b", "#4f8fc0", "#f2b632", "#7d3c98", "#2f7a3f", "#e3dcc8", "#a8714f", "#1f2a44", "#d9532f")


def book(x, y, w, h, c, tilt=0):
    """One book standing on (x, y), w by h pixels, with a spine band, tilted by `tilt` degrees."""
    return (f'<g transform="rotate({tilt} {x + w / 2:g} {y:g})"><rect x="{x:g}" y="{y - h:g}" width="{w:g}" height="{h:g}" rx="4" fill="{c}" {O}/>'
            f'<rect x="{x + 4:g}" y="{y - h * .78:g}" width="{w - 8:g}" height="{h * .08:g}" fill="#ffffff" opacity=".7"/></g>')


def tote(cx, y, ppm, w=.42, h=.38):
    """A canvas tote w by h metres standing on y, centred on cx, books spilling out of the top."""
    W_, H_ = w * ppm, h * ppm
    x0, y0 = cx - W_ / 2, y - H_
    place("bag", x0, y0 - .3 * ppm, x0 + W_, y, size=W_)
    g = ""
    for i, (dx, bw, bh, t) in enumerate(((.04, .05, .3, -6), (.09, .045, .27, -4), (.14, .055, .33, 3),
                                          (.2, .04, .25, 9), (.25, .06, .31, -6), (.32, .05, .28, 12))):  # books behind the rim
        g += book(x0 + dx * ppm, y0 + .1 * ppm, bw * ppm, bh * ppm, BOOKS[i], t)
    g += f'<path d="M{x0 + .08 * ppm:g},{y0 + 8:g} C{x0 + .08 * ppm:g},{y0 - .2 * ppm:g} {x0 + .2 * ppm:g},{y0 - .2 * ppm:g} {x0 + .2 * ppm:g},{y0 + 8:g}" fill="none" stroke="{NAVY}" stroke-width="22"/>'
    g += f'<path d="M{x0 + .08 * ppm:g},{y0 + 8:g} C{x0 + .08 * ppm:g},{y0 - .2 * ppm:g} {x0 + .2 * ppm:g},{y0 - .2 * ppm:g} {x0 + .2 * ppm:g},{y0 + 8:g}" fill="none" stroke="#e3dcc8" stroke-width="14"/>'
    g += f'<path d="M{x0:g},{y0:g} L{x0 + W_:g},{y0:g} L{x0 + W_ - 14:g},{y:g} L{x0 + 14:g},{y:g} Z" fill="#efe6d2" {O}/>'
    g += f'<path d="M{x0 + 6:g},{y0 + 30:g} L{x0 + W_ - 6:g},{y0 + 30:g}" stroke="#d6c9ab" stroke-width="6"/>'
    # an open-book print on the canvas
    bx, by = cx, y0 + H_ * .58
    g += f'<path d="M{bx:g},{by + 40:g} Q{bx - 60:g},{by + 20:g} {bx - 110:g},{by + 40:g} L{bx - 110:g},{by - 40:g} Q{bx - 60:g},{by - 60:g} {bx:g},{by - 40:g} Z" fill="{RED}" {O}/>'
    g += f'<path d="M{bx:g},{by + 40:g} Q{bx + 60:g},{by + 20:g} {bx + 110:g},{by + 40:g} L{bx + 110:g},{by - 40:g} Q{bx + 60:g},{by - 60:g} {bx:g},{by - 40:g} Z" fill="{RED}" {O}/>'
    return g


def price_tag(x, y, string_from):
    """A shipping tag hanging on a string from `string_from`, its hole at (x, y), reading $5 a bag."""
    w, h = 200, 130
    g = f'<path d="M{string_from[0]:g},{string_from[1]:g} Q{(string_from[0] + x) / 2:g},{y - 30:g} {x:g},{y:g}" fill="none" stroke="{NAVY}" stroke-width="4"/>'
    g += f'<path d="M{x - 28:g},{y - 20:g} L{x + w:g},{y - 20:g} L{x + w:g},{y + h:g} L{x - 28:g},{y + h:g} L{x - 60:g},{y + h / 2 - 10:g} Z" fill="{YEL}" {O}/>'
    g += f'<circle cx="{x - 22:g}" cy="{y + h / 2 - 10:g}" r="9" fill="{WALL}" {O}/>'
    g += text_in("$5", (x - 4, y - 14, x + w - 10, y + 62), 70, role="lettering")
    g += text_in("A BAG", (x - 4, y + 58, x + w - 10, y + h - 8), 46, role="lettering")
    return g


def crate(x, y, ppm, w=.4, h=.22):
    """A wooden crate w by h metres standing on y from x, full of books, spines up."""
    W_, H_ = w * ppm, h * ppm
    place("crate", x, y - H_ - .06 * ppm, x + W_, y, size=W_)
    g, bx, i = "", x + 10, 0
    while bx < x + W_ - 40:
        bw = 30 + (i * 9) % 16
        g += book(bx, y - H_ + .1 * ppm, bw, .13 * ppm + (i * 13) % 30, BOOKS[(i + 3) % 9])
        bx += bw + 3; i += 1
    g += f'<rect x="{x:g}" y="{y - H_ + .08 * ppm:g}" width="{W_:g}" height="{H_ - .08 * ppm:g}" fill="#c8a06a" {O}/>'
    g += "".join(f'<path d="M{x:g},{y - H_ + .08 * ppm + k * (H_ - .08 * ppm) / 3:g} l{W_:g},0" stroke="#a8804e" stroke-width="5"/>' for k in (1, 2))
    return g


def scene_book_sale():
    b = f'<rect width="{W}" height="{H}" fill="{WALL}"/>'
    c = f'<rect x="-10" y="{TOP}" width="{SCENE_WIDTH + 20}" height="{H - TOP + 10}" fill="{TABLE}" {O}/>'
    c += f'<rect x="-10" y="{TOP}" width="{SCENE_WIDTH + 20}" height="18" fill="#3e8f50" {O}/>'
    c += crate(50, TOP + 20, PPM)
    c += focal(tote(690, TOP + 30, PPM), "a tote bag full of books")
    c += price_tag(520, 430, (690 - .13 * PPM, TOP + 30 - .38 * PPM - .12 * PPM))
    for k in range(3):                                                     # a flat stack beside the bag
        c += f'<rect x="{850 - k * 6}" y="{TOP + 10 - k * 34}" width="80" height="32" rx="3" fill="{BOOKS[k + 4]}" {O}/>'
    return b + lowered(c, 1) + panel(*PANEL)
