"""The neighborhood history page's picture, in two concepts for the owner to pick from.

`history` (concept A): a history marker, a trailside board whose face is a timeline, big and close,
with two neighbors reading it. A marker says "history" by itself, and its row of dots, the last one
open, reads as dates that run from the past into the future, which is the page's 1998 to 2027 story.
`history_plan` (concept B): a plan board, the kind shown at a neighborhood meeting, whose face is a
street and park plan with no words, with two neighbors going over it. It stands for the City's 1998
plan the page begins with. Both draw nothing that states a date: the panel does.

One scale, 170 px to the metre, for the board, the people and the trees. Everything is drawn here: the
markers are used by no other scene."""
from ..parts import *
from ..props import *

PPM = 170
GROUND = 650        # where the board's legs and the trees stand
PATH_TOP, PATH_BOTTOM = 700, 880
FEET = 840          # neighbors stand on the path in front of the board
BOARD_W, BOARD_H, LEG = 2.6, 1.7, .9   # metres

_O = f'stroke="{NAVY}" stroke-width="{SW}" stroke-linejoin="round"'


def _ground():
    return (f'<path d="M-10,{PATH_TOP} L1610,{PATH_TOP} L1610,{PATH_BOTTOM} L-10,{PATH_BOTTOM} Z" '
            f'fill="#e3d9c3" stroke="{NAVY}" stroke-width="{SW}"/>')


def _board(cx, face):
    """A board on two posts, `BOARD_W` by `BOARD_H` metres on `LEG` metre legs, centred on `cx`; `face(x, y, w, h)` draws what is on it."""
    w, h, leg = BOARD_W * PPM, BOARD_H * PPM, LEG * PPM
    top = GROUND - leg - h
    x = cx - w / 2
    post = .14 * PPM
    g = f'<g><ellipse cx="{cx}" cy="{GROUND + 6}" rx="{w * .5:.0f}" ry="12" fill="#000" opacity=".12"/>'
    for px in (x + w * .14, x + w * .86 - post):
        g += f'<rect x="{px:.1f}" y="{top + h * .4:.1f}" width="{post:.1f}" height="{leg + h * .6:.1f}" fill="#4a3226" {_O}/>'
    g += f'<rect x="{x:.1f}" y="{top:.1f}" width="{w:.1f}" height="{h:.1f}" fill="#4a3226" {_O}/>'
    g += f'<rect x="{x + 14:.1f}" y="{top + 14:.1f}" width="{w - 28:.1f}" height="{h - 28:.1f}" fill="{CREAM}" {_O}/>'
    g += face(x + 14, top + 14, w - 28, h - 28) + '</g>'
    place("bin", x, top, x + w, GROUND, size=(LEG + BOARD_H) * PPM, label="board")
    return g


def timeline_face(x, y, w, h):
    """A timeline: a line with four dots, the last open (still ahead), and a small card over each dot."""
    ly = y + h * .55
    g = f'<line x1="{x + 50:.1f}" y1="{ly:.1f}" x2="{x + w - 50:.1f}" y2="{ly:.1f}" stroke="{NAVY}" stroke-width="10" stroke-linecap="round"/>'
    n = 4
    for i in range(n):
        cx = x + 50 + i * (w - 100) / (n - 1)
        g += f'<line x1="{cx:.1f}" y1="{ly:.1f}" x2="{cx:.1f}" y2="{y + h * .3:.1f}" stroke="{NAVY}" stroke-width="6"/>'
        g += f'<rect x="{cx - 24:.1f}" y="{y + h * .14:.1f}" width="48" height="{h * .16:.1f}" fill="{TAN}" {_O}/>'
        g += f'<circle cx="{cx:.1f}" cy="{ly:.1f}" r="22" fill="{"none" if i == n - 1 else RED}" {_O}/>'
        if i == n - 1:
            g += f'<circle cx="{cx:.1f}" cy="{ly:.1f}" r="22" fill="{CREAM}" {_O}/>'
    return g


def plan_face(x, y, w, h):
    """A neighborhood plan with no words: street grid, blocks, a green park and a creek."""
    g = f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="#eef3e3"/>'
    cols = [x + w * k for k in (.05, .35, .65, .95)]
    rows = [y + h * k for k in (.10, .40, .70)]
    for c in range(3):
        for r in range(2):
            bx, by = cols[c] + 10, rows[r] + 10
            bw, bh = cols[c + 1] - cols[c] - 20, rows[r + 1] - rows[r] - 20
            fill = "#8cc08a" if (c, r) == (2, 0) else (TAN if (c + r) % 2 else "#e8b9a0")
            g += f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bw:.1f}" height="{bh:.1f}" fill="{fill}" {_O}/>'
    g += f'<path d="M{x:.1f},{y + h * .92:.1f} Q{x + w * .35:.1f},{y + h * .78:.1f} {x + w * .6:.1f},{y + h * .9:.1f} T{x + w:.1f},{y + h * .84:.1f}" fill="none" stroke="{BLUE}" stroke-width="12" stroke-linecap="round"/>'
    g += f'<rect x="{x:.1f}" y="{y + h * .02:.1f}" width="{w:.1f}" height="14" fill="#9aa3b2" {_O}/>'
    return g


def _trees(left, right):
    return (tree(left, GROUND + 25, h_tree(PPM, 3.0), c="#5f9f63", d="#46804d")
            + tree(right, GROUND + 25, h_tree(PPM, 3.0), c="#6fae6c", d="#4f8e56"))


PANEL = (["Key dates"], ["1998: City plan", "2006: Town-City plan", "2012: Grandview area", "2027: Town joins City"])


def scene_history():
    b = backdrop(horizon=520, edge=False) + _trees(290, 650) + _ground()
    b += focal(_board(560, timeline_face), "history marker")
    b += person(190, FEET, s_person(PPM, 1.78), shirt=RED, pants="#2b3556", skin=SKIN_DARKEST, arm="reach")
    b += person(330, FEET + 6, s_person(PPM, 1.25, 15), shirt=YEL, pants="#2b3556", skin=SKIN_LIGHTEST, hair="#8a5a2b", hr=15, child=True)
    return b + panel(*PANEL)


def scene_history_plan():
    b = backdrop(horizon=520, edge=False) + tree(660, GROUND + 25, h_tree(PPM, 3.0), c="#5f9f63", d="#46804d") + _ground()
    b += focal(_board(400, plan_face), "plan board")
    b += person(470, FEET, s_person(PPM, 1.7), shirt=BLUE, pants="#3b3f52", skin=SKIN_LIGHTEST, hair="#8a5a2b", flip=True, arm="reach")
    b += person(620, FEET, s_person(PPM, 1.8), shirt="#e8b83b", pants="#2b3556", skin=SKIN_DARKEST, flip=True, arm="down")
    return b + panel(*PANEL)
