"""The family New Year's Eve countdown at the Sylvee: the stage and its big screen showing the new
year, a DJ at the decks, and families dancing in front under black and white balloons and confetti.
The venue's room is drawn plainly, with no logo; the panel carries the facts and says where it is."""
from ..parts import *
from ..props import s_person

PANEL = (["New Year's Eve", "for families"], ["Thu., Dec. 31", "5 to 7 p.m.", "Countdown at 6:30", "The Sylvee, all ages"])
ROOM = "#2b3350"; FLOOR = "#4a4f63"
PPM = 135
STAGE_Y = 600   # top of the stage deck, before the event scene is lowered


def stage(x0, x1, ppm):
    """The stage: a deck 1.1 m high, a 4 m screen above it showing the new year, a DJ table in the
    middle and a row of lights along the screen's top."""
    deck = 1.1 * ppm
    g = f'<rect x="{x0}" y="{STAGE_Y}" width="{x1 - x0}" height="{deck:g}" fill="#1a1f33" {O}/>'
    g += f'<rect x="{x0}" y="{STAGE_Y}" width="{x1 - x0}" height="14" fill="#3a4160" {O}/>'
    cx = (x0 + x1) / 2
    sx0, sx1 = cx - 2.0 * ppm, cx + 2.0 * ppm
    sy1 = STAGE_Y - 2.05 * ppm; sy0 = sy1 - 2.1 * ppm
    for k in range(5):  # lights along the top of the screen, their beams falling on the stage
        lx = sx0 + 20 + k * (sx1 - sx0 - 40) / 4
        g += f'<path d="M{lx:g},{sy0 - 4:g} L{lx - 70 + k * 35:g},{STAGE_Y:g} L{lx - 10 + k * 35:g},{STAGE_Y:g} Z" fill="#f2b632" opacity=".16"/>'
        g += f'<path d="M{lx:g},{sy0 - 4:g} l-16,-30 l32,0 Z" fill="#f2b632" {O}/>'
    g += f'<rect x="{sx0:g}" y="{sy0:g}" width="{sx1 - sx0:g}" height="{sy1 - sy0:g}" rx="6" fill="#0f1322" {O}/>'
    g += f'<rect x="{sx0 + 14:g}" y="{sy0 + 14:g}" width="{sx1 - sx0 - 28:g}" height="{sy1 - sy0 - 28:g}" fill="#ffffff"/>'
    g += text_in("2027", (sx0 + 14, sy0 + 14, sx1 - 14, sy1 - 14), 150, fill="#111827", role="lettering")
    g += person(cx, STAGE_Y + 2, s_person(ppm, 1.75), shirt="#ffffff", pants="#111827", skin=SKIN_DARK, arm="wave")
    g += f'<rect x="{cx - 1.0 * ppm:g}" y="{STAGE_Y - .95 * ppm:g}" width="{2.0 * ppm:g}" height="{.95 * ppm:g}" fill="#111827" {O}/>'
    for k in (-1, 1):
        g += f'<ellipse cx="{cx + k * .5 * ppm:g}" cy="{STAGE_Y - .95 * ppm + 4:g}" rx="{.32 * ppm:g}" ry="{.09 * ppm:g}" fill="#3a4160" {O}/>'
    place("stage", x0, sy0 - 34, x1, STAGE_Y + deck, size=(STAGE_Y + deck - sy0) )
    return g


def balloon(x, y, r, fill):
    return (f'<path d="M{x},{y + r} q-6,40 4,80" stroke="#c6cdd9" stroke-width="2" fill="none"/>'
            f'<ellipse cx="{x}" cy="{y}" rx="{r * .85:g}" ry="{r}" fill="{fill}" {O}/>'
            f'<path d="M{x - 5},{y + r} l5,9 l5,-9 Z" fill="{fill}" {O}/>')


def scene_countdown():
    k = EVENT_SCENE_SCALE
    b = f'<rect width="{W}" height="{H}" fill="{ROOM}"/>'
    top = H - (H - (STAGE_Y + 1.2 * PPM)) * k
    b += f'<rect x="0" y="{top:g}" width="{W}" height="{H - top:g}" fill="{FLOOR}" {O}/>'
    c = focal(stage(380, 905, PPM), "stage and screen")
    dancers = ((270, 880, 1.72, "#111827", SKIN_LIGHTEST, "#8a5a2b", "wave", False),
               (365, 890, 1.15, "#ffffff", SKIN_LIGHTEST, "#8a5a2b", "wave", True),
               (500, 884, 1.68, "#ffffff", SKIN_DARKEST, "#1f1a17", "wave", False),
               (590, 892, 1.05, "#111827", SKIN_DARKEST, "#1f1a17", "down", True),
               (730, 882, 1.78, "#111827", SKIN_MID, "#2a1d17", "wave", False),
               (830, 890, 1.2, "#ffffff", SKIN_LIGHT, "#5a3a22", "wave", True))
    for x, y, m, shirt, skin, hair, arm, child in dancers:
        c += person(x, y, s_person(PPM, m), shirt=shirt, pants="#2b3556", skin=skin, hair=hair, arm=arm, child=child)
    for x, y, r, f in ((110, 470, 34, "#ffffff"), (180, 540, 30, "#111827"), (90, 620, 30, "#111827")):
        c += balloon(x, y, r, f)
    for i, (x, y) in enumerate(((140, 380), (60, 520), (200, 460), (150, 700), (880, 200), (860, 120), (300, 300))):
        c += f'<rect x="{x}" y="{y}" width="14" height="7" fill="{"#ffffff" if i % 2 else "#f2b632"}" transform="rotate({(i * 37) % 90} {x} {y})"/>'
    return b + lowered(c) + panel(*PANEL)
