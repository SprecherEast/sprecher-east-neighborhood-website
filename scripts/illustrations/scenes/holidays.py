"""Christmas and New Year's weeks: trash and recycling pickup moves around the City's four holidays
(Dec. 24 and 25, Dec. 31 and Jan. 1), from the City Streets Division's holiday schedule page. Close
in at a house dressed for the holidays, a neighbor wheels the recycling cart out through the snow
to stand beside the trash cart; the panel carries the facts.
"""
import math

from ..parts import *
from ..props import *

PANEL = (["Holiday", "pickup"], ["Thu. moves to Wed.", "Fri. moves to Mon.", "Both holiday weeks", "Drop-offs closed"])
SNOW, SNOW2 = "#f3f7fa", "#dfe9f1"
LIGHTS = (RED, YEL, "#4f8fc0", "#3a9a5c")


def cart_m(x, y, ppm, color, lid, recycle=False, m=1.1):
    """A cart m metres tall at ppm pixels per metre, standing at (x, y)."""
    return cart(x, y, color, lid, m * ppm / 222, recycle)


def snow_cap(x, y, w):
    """A cushion of snow on a cart lid whose top is at y."""
    return (f'<path d="M{x - w / 2},{y + 4} Q{x - w / 2},{y - 16} {x - w / 4},{y - 18} Q{x},{y - 30} '
            f'{x + w / 4},{y - 18} Q{x + w / 2},{y - 16} {x + w / 2},{y + 4} Z" fill="#fff" stroke="{NAVY}" stroke-width="3"/>')


def string_lights(x0, y0, x1, y1, sag, n, r=9):
    """A string of holiday bulbs hung from (x0, y0) to (x1, y1)."""
    mx, my = (x0 + x1) / 2, (y0 + y1) / 2 + sag
    g = f'<path d="M{x0},{y0} Q{mx},{my} {x1},{y1}" fill="none" stroke="{NAVY}" stroke-width="3"/>'
    for i in range(1, n):
        t = i / n
        bx = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * mx + t * t * x1
        by = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * my + t * t * y1
        c = LIGHTS[i % len(LIGHTS)]
        g += (f'<circle cx="{bx:.1f}" cy="{by + r:.1f}" r="{r * 2.2:.1f}" fill="{c}" opacity=".18"/>'
              f'<ellipse cx="{bx:.1f}" cy="{by + r:.1f}" rx="{r * .75:.1f}" ry="{r:.1f}" fill="{c}" stroke="{NAVY}" stroke-width="2.5"/>')
    return g


def wreath(cx, cy, r):
    g = f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{NAVY}" stroke-width="{r * .55 + 5:.0f}"/>'
    g += f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="#2f6b45" stroke-width="{r * .55:.0f}"/>'
    for i in range(8):
        a = i * math.pi / 4
        g += f'<circle cx="{cx + r * math.cos(a):.1f}" cy="{cy + r * math.sin(a):.1f}" r="5" fill="{RED}"/>'
    return g + (f'<path d="M{cx},{cy + r} l-22,22 l12,4 z M{cx},{cy + r} l22,22 l-12,4 z" fill="{RED}" stroke="{NAVY}" stroke-width="3"/>'
                f'<circle cx="{cx}" cy="{cy + r}" r="9" fill="{RED}" stroke="{NAVY}" stroke-width="3"/>')


def flakes(seed, n, box):
    x0, y0, x1, y1 = box
    g = ""
    for i in range(1, n + 1):
        fx = x0 + (i * 137 + seed * 53) % (x1 - x0)
        fy = y0 + (i * 89 + seed * 31) % (y1 - y0)
        g += f'<circle cx="{fx}" cy="{fy}" r="4.5" fill="#fff" stroke="{NAVY}" stroke-width="1.5" opacity=".9"/>'
    return g


PPM_CURB = 250
GROUND_CURB = 812


def house_front(ppm, ground):
    """The front of a one-storey house filling the frame behind the carts: siding, a window with
    lights along the eave and a door with a wreath. A surface that rises out of the frame."""
    top = 70  # the eave, about 2.8 m up; the roof above it is out of the frame
    place("building", -10, ground - 3.6 * ppm, W + 10, ground, size=3.6 * ppm, bleed=True)
    g = f'<rect x="-10" y="{top}" width="{W + 20}" height="{ground - top}" fill="#e9dcc4" stroke="{NAVY}" stroke-width="{SW}"/>'
    for k in range(1, 12):
        y = ground - k * .3 * ppm
        if y > top + 30:
            g += f'<path d="M-10,{y:.0f} L{W + 10},{y:.0f}" stroke="#cdbb9c" stroke-width="3"/>'
    # eave and its lights
    g += f'<rect x="-10" y="-10" width="{W + 20}" height="{top + 48}" fill="#5b6f8c" stroke="{NAVY}" stroke-width="{SW}"/>'
    g += "".join(f'<path d="M-10,{y} L{W + 10},{y}" stroke="#4c5e7a" stroke-width="4"/>' for y in (12, 34))
    g += f'<path d="M-10,{top - 14} L{W + 10},{top - 14}" stroke="#fff" stroke-width="12"/>'
    g += "".join(string_lights(x, top + 48, x + 320, top + 48, 30, 5) for x in range(-10, W, 320))
    # window, left
    wx, wy, ww, wh = 60, top + 140, 250, 230
    g += f'<rect x="{wx}" y="{wy}" width="{ww}" height="{wh}" fill="#f6d98a" stroke="{NAVY}" stroke-width="{SW}"/>'
    g += f'<path d="M{wx + ww / 2},{wy} L{wx + ww / 2},{wy + wh} M{wx},{wy + wh / 2} L{wx + ww},{wy + wh / 2}" stroke="{NAVY}" stroke-width="7"/>'
    g += f'<rect x="{wx - 16}" y="{wy + wh}" width="{ww + 32}" height="20" fill="#fff" stroke="{NAVY}" stroke-width="{SW}"/>'
    # door, right
    dx, dw, dh = 680, .9 * ppm, 2.1 * ppm
    g += f'<rect x="{dx - 18}" y="{ground - dh - 18}" width="{dw + 36}" height="{dh + 18}" fill="#fff" stroke="{NAVY}" stroke-width="{SW}"/>'
    g += f'<rect x="{dx}" y="{ground - dh}" width="{dw}" height="{dh}" fill="#8e3b35" stroke="{NAVY}" stroke-width="{SW}"/>'
    g += f'<circle cx="{dx + dw - 30}" cy="{ground - dh / 2}" r="9" fill="{YEL}" stroke="{NAVY}" stroke-width="3"/>'
    g += wreath(dx + dw / 2, ground - dh + 150, 64)
    return g


def scene_holiday_curb():
    ppm, gy = PPM_CURB, GROUND_CURB
    b = house_front(ppm, gy - 40)
    # snowy front walk and lawn, then the curb
    b += f'<rect x="-10" y="{gy - 40}" width="{W + 20}" height="{H - gy + 50}" fill="{SNOW}" stroke="{NAVY}" stroke-width="{SW}"/>'
    b += f'<path d="M-10,{gy + 52} L{W + 10},{gy + 52}" stroke="{SNOW2}" stroke-width="22"/>'
    b += f'<g stroke="#c4d3de" stroke-width="5" fill="none" stroke-linecap="round"><path d="M560,{gy + 30} Q470,{gy + 10} 380,{gy + 16}"/><path d="M560,{gy + 44} Q470,{gy + 24} 380,{gy + 30}"/></g>'
    s = s_person(ppm, 1.7)
    px = 560
    rec_x = px - 62 * s - 52 * 1.1 * ppm / 222   # the reaching hand on the back edge of the lid
    trash_x = rec_x - 250
    top_t = gy - 1.1 * ppm * 188 / 222
    b += focal_group(
        cart_m(trash_x, gy, ppm, "#2b3556", "#1f2a44")
        + cart_m(rec_x, gy + 12, ppm, BLUE, "#3b7aa5", True)
        + person(px, gy + 20, s, shirt=RED, pants="#2b3556", skin=SKIN_DARK, hat="beanie", cap="#2f7a3f", flip=True, arm="reach"),
        "a neighbor wheels the recycling cart to the curb", 3)
    b += snow_cap(trash_x, top_t, 1.1 * ppm * 120 / 222)
    b += flakes(2, 22, (40, 60, 900, 520))
    b += panel(*PANEL)
    return b
