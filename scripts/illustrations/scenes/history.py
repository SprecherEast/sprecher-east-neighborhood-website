"""Sprecher East's history page: the Door Creek Park shelter, a landmark the neighborhood shares (the
established real place, `places.real_shelter`), with a history marker beside the path and two neighbors
reading it. The marker is a plain board whose face is a row of dots on a line, a timeline with no
words, so nothing in the scene states a date the panel does not.

One scale: the shelter is about 5.4 m to its roof, so 52 px to the metre, and the people, the marker
and the trees are sized from that."""
from ..parts import *
from ..places import real_shelter, conifer
from ..props import *

PPM = 52
GROUND = 700
SHELTER_S = .52          # real_shelter's scale: 540 photo px to the roof, 5.4 m
SHELTER_X = 46


def history_marker(x, y, ppm, dots=5):
    """A post-mounted board, 1.9 m wide and 1.3 m tall on 1.1 m legs, its face a timeline: a line with
    dots, the last one open. No lettering."""
    w, h, leg = 1.9 * ppm, 1.3 * ppm, 1.1 * ppm
    o = f'stroke="{NAVY}" stroke-width="{SW}" stroke-linejoin="round"'
    g = f'<g><ellipse cx="{x}" cy="{y + 2}" rx="{w * .55:.1f}" ry="7" fill="#000" opacity=".12"/>'
    g += f'<rect x="{x - w * .36:.1f}" y="{y - leg - h * .2:.1f}" width="{.12 * ppm:.1f}" height="{leg + h * .2:.1f}" fill="#4a3226" {o}/>'
    g += f'<rect x="{x + w * .36 - .12 * ppm:.1f}" y="{y - leg - h * .2:.1f}" width="{.12 * ppm:.1f}" height="{leg + h * .2:.1f}" fill="#4a3226" {o}/>'
    top = y - leg - h
    g += f'<rect x="{x - w / 2:.1f}" y="{top:.1f}" width="{w:.1f}" height="{h:.1f}" fill="#4a3226" {o}/>'
    g += f'<rect x="{x - w / 2 + 9:.1f}" y="{top + 9:.1f}" width="{w - 18:.1f}" height="{h - 18:.1f}" fill="{CREAM}" {o}/>'
    ly = top + h / 2
    g += f'<line x1="{x - w / 2 + 24:.1f}" y1="{ly:.1f}" x2="{x + w / 2 - 24:.1f}" y2="{ly:.1f}" stroke="{NAVY}" stroke-width="5" stroke-linecap="round"/>'
    for i in range(dots):
        cx = x - w / 2 + 24 + i * (w - 48) / (dots - 1)
        fill = "none" if i == dots - 1 else RED
        g += f'<circle cx="{cx:.1f}" cy="{ly:.1f}" r="{.1 * ppm:.1f}" fill="{fill}" stroke="{NAVY}" stroke-width="{SW}"/>'
    place("bin", x - w / 2, top, x + w / 2, y, size=leg + h, label="history marker")
    return g + '</g>'


def scene_history():
    b = backdrop(horizon=690, edge=False)
    # tall trees behind and beside the shelter fill the sky above its roof
    b += tree(110, GROUND - 20, h_tree(PPM, 10), c="#5f9f63", d="#46804d")
    b += tree(500, GROUND - 40, h_tree(PPM, 9), c="#6fae6c", d="#4f8e56")
    b += tree(700, GROUND - 10, h_tree(PPM, 8.5), c="#5f9f63", d="#46804d")
    # path
    b += f'<path d="M-10,{GROUND + 65} L1610,{GROUND + 65} L1610,{GROUND + 165} L-10,{GROUND + 165} Z" fill="#e3d9c3" stroke="{NAVY}" stroke-width="{SW}"/>'
    # the shelter, the established real place, never redrawn
    sh_w, sh_h = 1600 * SHELTER_S, 540 * SHELTER_S
    place("building", SHELTER_X, GROUND - sh_h, SHELTER_X + sh_w, GROUND, size=sh_h, label="Door Creek Park shelter")
    b += focal(real_shelter(SHELTER_X, GROUND, SHELTER_S), "Door Creek Park shelter")
    b += history_marker(700, GROUND + 122, PPM)
    b += person(580, GROUND + 148, s_person(PPM, 1.78), shirt=RED, pants="#2b3556", skin=SKIN_DARKEST, arm="reach")
    b += person(830, GROUND + 148, s_person(PPM, 1.65), shirt=BLUE, pants="#3b3f52", skin=SKIN_LIGHTEST, hair="#8a5a2b", flip=True, arm="down")
    b += panel(["Key dates"], ["1998: City plan", "2006: Joint plan", "2012: Plan update", "2027: Town joins City"])
    return b
