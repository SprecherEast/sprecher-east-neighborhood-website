"""The neighborhood history page's picture, "How Sprecher East came to be": the City's plan, then the
steps that followed. A plan sheet at the upper right and four steps climbing to it, each marked with
the year of a step on the page (1998 City plan, 2006 Town-City plan, 2012 Grandview area, 2027 Town
joins City), and a dashed arrow from the sheet down to the first step.

Drawn only from what the page's verified table states: nothing real is depicted. The sheet is abstract
(a blank grid, a title bar, a legend of the three kinds of land use the plan names: homes, shops and
offices, open space), so no building, field, library, boundary, street layout or landmark is shown.
The upper left stays empty, where the card's date badge may sit."""
from ..parts import *

_O = f'stroke="{NAVY}" stroke-width="{SW}" stroke-linejoin="round"'
YEARS = ("1998", "2006", "2012", "2027")
STEP_X0, STEP_W, GROUND_Y = 70, 205, 840
STEP_TOPS = (740, 660, 580, 500)
STEP_FILLS = ("#e9d3a8", "#e0c28f", "#d6b27c", "#cba269")
SHEET = (440, 60, 880, 420)
MAP = (462, 128, 858, 328)


def _sheet():
    x0, y0, x1, y1 = SHEET
    g = f'<rect x="{x0 + 14}" y="{y0 + 14}" width="{x1 - x0}" height="{y1 - y0}" fill="#e3e8ef" {_O}/>'
    g += f'<rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="#fbf8f1" {_O}/>'
    g += f'<rect x="{x0 + 22}" y="{y0 + 22}" width="250" height="26" rx="4" fill="#8c96a8"/>'
    g += f'<rect x="{x0 + 22}" y="{y0 + 56}" width="170" height="14" rx="4" fill="#c5ccd8"/>'
    mx0, my0, mx1, my1 = MAP
    g += f'<rect x="{mx0}" y="{my0}" width="{mx1 - mx0}" height="{my1 - my0}" fill="#eef4ee" {_O}/>'
    for gx in range(mx0 + 44, mx1, 44):
        g += f'<line x1="{gx}" y1="{my0}" x2="{gx}" y2="{my1}" stroke="#c9d6c9" stroke-width="2"/>'
    for gy in range(my0 + 40, my1, 40):
        g += f'<line x1="{mx0}" y1="{gy}" x2="{mx1}" y2="{gy}" stroke="#c9d6c9" stroke-width="2"/>'
    for i, col in enumerate(("#d9b27c", BLUE, "#9cc275")):
        cx = x0 + 22 + i * 132
        g += f'<rect x="{cx}" y="352" width="30" height="30" fill="{col}" {_O}/>'
        g += f'<rect x="{cx + 40}" y="360" width="62" height="14" rx="4" fill="#c5ccd8"/>'
    place("plan", x0, y0, x1 + 14, y1 + 14, label="plan sheet")
    return g


def _steps():
    g = ""
    for i, (top, fill) in enumerate(zip(STEP_TOPS, STEP_FILLS)):
        x = STEP_X0 + i * STEP_W
        g += f'<rect x="{x}" y="{top}" width="{STEP_W}" height="{GROUND_Y - top}" fill="{fill}" {_O}/>'
        g += f'<rect x="{x}" y="{top}" width="{STEP_W}" height="14" fill="#fff" opacity=".35"/>'
        g += text_in(YEARS[i], (x + 10, top + 24, x + STEP_W - 10, top + 94), 56, fill=NAVY)
    place("steps", STEP_X0, STEP_TOPS[-1], STEP_X0 + 4 * STEP_W, GROUND_Y, label="dated steps")
    return g


def _flags():
    g = ""
    for i, top in enumerate(STEP_TOPS):
        fx = STEP_X0 + i * STEP_W + STEP_W - 40
        g += f'<line x1="{fx}" y1="{top}" x2="{fx}" y2="{top - 44}" stroke="{NAVY}" stroke-width="5" stroke-linecap="round"/>'
        g += f'<path d="M{fx},{top - 44} L{fx + 38},{top - 36} L{fx},{top - 24} Z" fill="{RED}" {_O}/>'
    return g


def _arrow():
    """A dashed arrow from the foot of the sheet down to the first step: the plan, then what followed."""
    sx, sy, ex, ey = 470, 450, 170, 660
    g = f'<path d="M{sx},{sy} Q{sx - 190},{sy + 40} {ex},{ey}" fill="none" stroke="{NAVY}" stroke-width="6" stroke-dasharray="4 16" stroke-linecap="round"/>'
    g += f'<path d="M{ex - 24},{ey - 24} L{ex + 6},{ey + 14} L{ex + 28},{ey - 26} Z" fill="{NAVY}" {_O}/>'
    return g


def scene_history():
    b = f'<rect width="{W}" height="{H}" fill="{MINT}"/>'
    b += f'<rect x="{STEP_X0 - 30}" y="{GROUND_Y}" width="{4 * STEP_W + 60}" height="14" rx="4" fill="{GROUND2}" {_O}/>'
    b += _arrow()
    b += _flags()
    b += _steps()
    b += _sheet()
    b = focal_group(b, "plan sheet and dated steps", 2)
    b += panel(["Key dates"], ["1998: City plan", "2006: Town-City plan", "2012: Grandview area", "2027: Town joins City"])
    return b
