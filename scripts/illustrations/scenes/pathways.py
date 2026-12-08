"""Pathways to 2050 online meetings: a neighbor at home joining the regional planning meeting on a
large monitor. The screen shows the plan's subject plainly, a map of the region's roads with a bus
route and a bike path, under the plan's name; a mug and notepad sit on the desk. The panel carries
the two session times."""
from ..parts import *
from ..props import s_person
from .marimba_room import sitter

PANEL = (["Transportation", "plan meetings"], ["Mon., Jan. 25, 6 p.m.", "Wed., Jan. 27, noon", "Same session twice", "Register first"])
WALL = "#dfe7ef"; FLOOR = "#b98f62"
PPM = 300          # pixels per metre, before the event scene is lowered
FLOOR_Y = 560


def monitor(x, y, ppm, w=1.1):
    """A monitor w metres wide standing on a desk top at y, centred on x, showing the plan's map."""
    sw, sh = w * ppm, w * .58 * ppm
    x0, y0 = x - sw / 2, y - .18 * ppm - sh
    place("screen", x0, y0, x0 + sw, y, size=sw)
    g = f'<rect x="{x - 20:g}" y="{y - .18 * ppm:g}" width="40" height="{.18 * ppm:g}" fill="#6b7280" {O}/>'
    g += f'<rect x="{x - 70:g}" y="{y - 12:g}" width="140" height="12" rx="4" fill="#6b7280" {O}/>'
    g += f'<rect x="{x0:g}" y="{y0:g}" width="{sw:g}" height="{sh:g}" rx="10" fill="#111827" {O}/>'
    m = 16; ix0, iy0, ix1, iy1 = x0 + m, y0 + m, x0 + sw - m, y0 + sh - m
    g += f'<rect x="{ix0:g}" y="{iy0:g}" width="{ix1 - ix0:g}" height="{iy1 - iy0:g}" fill="#f5ede1"/>'
    hb = (iy1 - iy0) * .26                                                 # title bar
    g += f'<rect x="{ix0:g}" y="{iy0:g}" width="{ix1 - ix0:g}" height="{hb:g}" fill="#2f7a3f"/>'
    g += text_in("Pathways to 2050", (ix0 + 10, iy0 + 4, ix1 - 10, iy0 + hb - 4), 40, fill="#ffffff", role="lettering")
    my0 = iy0 + hb
    mw, mh = ix1 - ix0, iy1 - my0
    g += f'<path d="M{ix0 + mw * .62:g},{my0:g} Q{ix0 + mw * .55:g},{my0 + mh * .5:g} {ix0 + mw * .7:g},{iy1:g}" fill="none" stroke="#bcd9e8" stroke-width="22"/>'  # a lake
    for d, c, wd in ((f"M{ix0:g},{my0 + mh * .35:g} L{ix1:g},{my0 + mh * .55:g}", "#9aa3b2", 10),
                     (f"M{ix0 + mw * .25:g},{my0:g} L{ix0 + mw * .35:g},{iy1:g}", "#9aa3b2", 10),
                     (f"M{ix0 + mw * .05:g},{iy1 - 10:g} Q{ix0 + mw * .4:g},{my0 + mh * .2:g} {ix1 - 10:g},{my0 + 12:g}", RED, 7),
                     (f"M{ix0 + mw * .1:g},{my0 + 14:g} Q{ix0 + mw * .5:g},{iy1 - 20:g} {ix1 - 14:g},{iy1 - 14:g}", "#2f7a3f", 5)):
        g += f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{wd}" stroke-linecap="round"/>'
    bx, by = ix0 + mw * .42, my0 + mh * .42                               # a bus on the red route
    g += f'<rect x="{bx - 26:g}" y="{by - 14:g}" width="52" height="26" rx="5" fill="{YEL}" {O}/><rect x="{bx - 20:g}" y="{by - 9:g}" width="40" height="9" fill="{GLASS}"/>'
    return g


def scene_pathways():
    k = EVENT_SCENE_SCALE
    b = f'<rect width="{W}" height="{H}" fill="{WALL}"/>'
    top = H - (H - FLOOR_Y) * k
    b += f'<rect x="0" y="{top:g}" width="{W}" height="{H - top:g}" fill="{FLOOR}" {O}/>'
    desk_top = FLOOR_Y + 300 - .75 * PPM
    c = ''
    c += sitter(250, FLOOR_Y + 300, s_person(PPM, 1.7) * .98, skin=SKIN_DARK, shirt=BLUE, pants="#2b3556", hair="#1f1a17", pose="chair", hr=14)
    place("table", 360, desk_top, 935, FLOOR_Y + 300, size=575)
    c += f'<rect x="360" y="{desk_top:g}" width="575" height="20" fill="#8b6a46" {O}/>'
    c += f'<rect x="380" y="{desk_top + 20:g}" width="16" height="{.75 * PPM - 20:g}" fill="#6b4b3a" {O}/><rect x="900" y="{desk_top + 20:g}" width="16" height="{.75 * PPM - 20:g}" fill="#6b4b3a" {O}/>'
    c += focal_group(monitor(648, desk_top, PPM, 1.4), "the plan on the monitor", 2)
    c += f'<rect x="390" y="{desk_top - 34:g}" width="30" height="34" rx="4" fill="{RED}" {O}/>'      # mug
    c += f'<rect x="840" y="{desk_top - 8:g}" width="70" height="8" fill="#ffffff" {O}/>'              # notepad
    return b + lowered(c) + panel(*PANEL)
