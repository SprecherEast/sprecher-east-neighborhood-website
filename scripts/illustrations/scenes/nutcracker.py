"""The Nutcracker storytime at Pinney Library: a Madison Ballet dancer on her toes beside a tall
wooden nutcracker, telling the story in dance, with young children on the carpet in front. Drawn
flat, front on, in the library's community room; the panel carries the facts."""
from ..parts import *
from ..props import s_person
from .marimba_room import sitter, shelf

PANEL = (["Nutcracker", "storytime"], ["Wed., Dec. 16", "10 to 10:45 a.m.", "Ages 3 to 10", "Pinney Library"])
WALL = "#c9d7c4"; FLOOR = "#c99f6e"; CARPET = "#b5463a"
PPM = 270          # pixels per metre, before the event scene is lowered
FLOOR_Y = 520


def dancer(x, y, s):
    """A ballet dancer on pointe in a fifth-position arabesque: arms raised in a ring, a white tutu."""
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    place("person", x - 70 * s, y - 250 * s, x + 70 * s, y + 6 * s, size=209 * s)
    g = f'<g transform="translate({x},{y}) scale({s})"><ellipse cx="0" cy="1" rx="30" ry="5" fill="#000" opacity=".12"/>'
    # legs: one on pointe, one lifted behind
    g += f'<path d="M-4,-104 L-6,-4" stroke="{NAVY}" stroke-width="15" stroke-linecap="round"/><path d="M-4,-104 L-6,-4" stroke="#f3d3c8" stroke-width="10" stroke-linecap="round"/>'
    g += f'<path d="M8,-100 L64,-70" stroke="{NAVY}" stroke-width="15" stroke-linecap="round"/><path d="M8,-100 L64,-70" stroke="#f3d3c8" stroke-width="10" stroke-linecap="round"/>'
    g += f'<path d="M-12,-8 L0,-8 L-2,0 L-10,0 Z" fill="#f3d3c8" {o}/>'
    # tutu
    g += f'<path d="M-62,-104 Q0,-128 62,-104 Q66,-96 56,-92 Q0,-80 -56,-92 Q-66,-96 -62,-104 Z" fill="#ffffff" {o}/>'
    g += f'<path d="M-50,-100 L50,-100" stroke="#e3e8ef" stroke-width="5"/>'
    # bodice and arms raised in a ring
    g += f'<path d="M-18,-166 Q0,-172 18,-166 L14,-106 Q0,-102 -14,-106 Z" fill="#7d3c98" {o}/>'
    for side in (-1, 1):
        d = f"M{side * 16},-162 Q{side * 52},-196 {side * 20},-236"
        g += f'<path d="{d}" fill="none" stroke="{NAVY}" stroke-width="13" stroke-linecap="round"/><path d="{d}" fill="none" stroke="{SKIN_DARK}" stroke-width="8.5" stroke-linecap="round"/>'
    g += person_head(SKIN_DARK, "#1f1a17", 13, o)
    g += f'<circle cx="0" cy="-205" r="7" fill="#1f1a17" {o}/>'  # the bun
    return g + '</g>'


def nutcracker(x, y, ppm, h=1.7):
    """A tall wooden nutcracker soldier, h metres, standing at (x, y): tall hat, red coat, white
    beard and the big square jaw, painted in the usual toy colours."""
    u = h / 10  # one unit of the figure's height
    place("figure", x - 1.6 * u * ppm, y - h * ppm, x + 1.6 * u * ppm, y, size=h * ppm)
    o = f'stroke="{NAVY}" stroke-width="{SW / ppm:.4f}" stroke-linejoin="round"'
    g = f'<g transform="translate({x},{y}) scale({ppm})">'
    def r(x0, y0, w, hh, fill, rx=0):
        return f'<rect x="{x0:g}" y="{y0:g}" width="{w:g}" height="{hh:g}" rx="{rx:g}" fill="{fill}" {o}/>'
    g += r(-1.4 * u, -.5 * u, 2.8 * u, .5 * u, "#3b2a20", .08 * u)          # base
    g += r(-.85 * u, -3.6 * u, .7 * u, 3.1 * u, "#1f2a44") + r(.15 * u, -3.6 * u, .7 * u, 3.1 * u, "#1f2a44")  # legs
    g += r(-.95 * u, -1.0 * u, .9 * u, .5 * u, "#111827", .1 * u) + r(.05 * u, -1.0 * u, .9 * u, .5 * u, "#111827", .1 * u)  # boots
    g += r(-1.3 * u, -6.4 * u, 2.6 * u, 2.9 * u, "#c0392b", .2 * u)          # coat
    g += r(-1.3 * u, -3.9 * u, 2.6 * u, .35 * u, "#111827")                 # belt
    g += r(-.18 * u, -6.4 * u, .36 * u, 2.5 * u, "#f2b632")                 # gold front
    for k in range(4):
        g += f'<circle cx="0" cy="{-6.0 * u + k * .55 * u:g}" r="{.09 * u:g}" fill="#ffffff" {o}/>'
    for side in (-1, 1):
        sx = -1.8 * u if side < 0 else 1.3 * u                              # sleeves, outside the coat
        g += r(sx, -6.3 * u, .5 * u, 2.3 * u, "#c0392b", .2 * u)
        g += r(sx, -4.25 * u, .5 * u, .25 * u, "#f2b632")                  # gold cuffs
        g += f'<circle cx="{sx + .25 * u:g}" cy="{-3.75 * u:g}" r="{.24 * u:g}" fill="#ffffff" {o}/>'  # white gloves
        g += r(sx - .05 * u, -6.5 * u, .6 * u, .3 * u, "#f2b632", .1 * u)  # epaulettes
    g += r(-.9 * u, -8.2 * u, 1.8 * u, 1.8 * u, "#f0d6b0", .3 * u)          # face
    g += r(-.75 * u, -6.95 * u, 1.5 * u, .6 * u, "#ffffff", .2 * u)          # jaw and beard
    g += f'<path d="M-.5,-6.7 L.5,-6.7" transform="scale({u})" stroke="{NAVY}" stroke-width="{.08:g}"/>'
    g += f'<circle cx="{-.35 * u:g}" cy="{-7.6 * u:g}" r="{.1 * u:g}" fill="{NAVY}"/><circle cx="{.35 * u:g}" cy="{-7.6 * u:g}" r="{.1 * u:g}" fill="{NAVY}"/>'
    g += f'<path d="M-.75,-7.05 L-.95,-7.8 M.75,-7.05 L.95,-7.8" transform="scale({u})" stroke="#ffffff" stroke-width=".25" stroke-linecap="round"/>'
    g += r(-1.0 * u, -10.0 * u, 2.0 * u, 1.9 * u, "#111827", .1 * u)        # tall hat
    g += r(-1.0 * u, -8.45 * u, 2.0 * u, .3 * u, "#f2b632")
    g += f'<circle cx="0" cy="{-9.3 * u:g}" r="{.25 * u:g}" fill="#f2b632" {o}/>'
    return g + '</g>'


def scene_nutcracker():
    b = f'<rect width="{W}" height="{H}" fill="{WALL}"/>'
    k = EVENT_SCENE_SCALE
    top = H - (H - FLOOR_Y) * k
    b += f'<rect x="0" y="{top:g}" width="{W}" height="{H - top:g}" fill="{FLOOR}" {O}/>'
    c = shelf(30, FLOOR_Y - 190, 190, 190)
    c += f'<ellipse cx="470" cy="{FLOOR_Y + 300}" rx="470" ry="70" fill="{CARPET}" {O}/>'
    c += focal_group(
        nutcracker(690, FLOOR_Y + 250, PPM, 1.8)
        + dancer(380, FLOOR_Y + 270, s_person(PPM, 1.62)), "dancer and nutcracker", 2)
    kids = ((150, 858, SKIN_LIGHTEST, YEL, "#8a5a2b", True), (300, 866, SKIN_DARKEST, GREEN, "#1f1a17", False),
            (520, 866, SKIN_LIGHT, BLUE, "#5a3a22", True), (860, 858, SKIN_DARK, "#7d3c98", "#2a1d17", True))
    s = s_person(PPM, 1.05) * .9
    for x, y, skin, shirt, hair, long_hair in kids:
        c += sitter(x, y, s, skin=skin, shirt=shirt, pants="#2b3556", hair=hair, pose="floor", hr=16, long_hair=long_hair)
    return b + lowered(c) + panel(*PANEL)
