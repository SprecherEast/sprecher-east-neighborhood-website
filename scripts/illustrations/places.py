"""Established real places. Each part here was agreed with the owner and is reused exactly: its
outline never changes, whatever the scene.

- `real_shelter`: the Door Creek Park shelter, traced from the owner's photo of the building.
- `park_sign`: the Door Creek Park entrance sign, from the owner's photo of the sign.
- `pinney_library`: Madison Public Library's Pinney branch, 516 Cottage Grove Road, see its docstring
  for what it is traced from.
- `garver_hall`, `garver_front`, `garver_end`: Garver Feed Mill, 3241 Garver Green, inside and outside, from the
  photographs their docstrings name.
- `conifer`, `woods`: generic park trees, not a real place.

A new real place is added here with its source named, never redrawn inside a scene.
"""
import math
from .parts import *
from . import measure
from .props import _g, _o, _rect, _poly


def brick_lines(x,y,w,h,c,step=22,off=44):
    out=[]
    for i,yy in enumerate(range(int(y),int(y+h),step)):
        out.append(f'<line x1="{x}" y1="{yy}" x2="{x+w}" y2="{yy}" stroke="{c}" stroke-width="2"/>')
        for xx in range(int(x)+(i%2)*(off//2),int(x+w),off):
            out.append(f'<line x1="{xx}" y1="{yy}" x2="{xx}" y2="{yy+step}" stroke="{c}" stroke-width="2"/>')
    return "".join(out)

def real_shelter(X,Y,s,snow=False,smoke=False):
    s=sc(s)
    """Door Creek Park shelter, drawn from the owner's photo (photo coordinates, ground y=905)."""
    o=f'stroke="{NAVY}" stroke-width="{SW/s:.2f}" stroke-linejoin="round"'
    g=[f'<g transform="translate({X},{Y}) scale({s}) translate(-100,-905)">']
    g.append('<ellipse cx="900" cy="905" rx="860" ry="22" fill="#000" opacity=".12"/>')
    # chimney (light limestone) with metal flue
    g.append(f'<rect x="428" y="322" width="18" height="72" fill="#c3cad6" {o}/><rect x="422" y="316" width="30" height="12" fill="#a7b0bf" {o}/>')
    g.append(f'<rect x="380" y="390" width="110" height="190" fill="#d9d6cc" {o}/>'+brick_lines(380,396,110,184,"#a9a69c",26,55))
    g.append(f'<rect x="374" y="384" width="122" height="14" fill="#c9c6bb" {o}/>')
    if smoke:
        g.append(f'<path d="M437,310 q-26,-30 4,-56 q30,-26 -4,-60 q-20,-24 10,-50" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" opacity=".85"/>')
    # porch back wall + glass doors (left)
    g.append(f'<rect x="300" y="560" width="372" height="330" fill="#d9c49c" {o}/>'+brick_lines(300,566,100,320,"#b7a07a")+brick_lines(300,566,100,0,"#b7a07a"))
    g.append(f'<rect x="400" y="700" width="240" height="190" fill="#2c3a4c" {o}/><path d="M420,890 L500,700 L540,700 L460,890 Z" fill="#fff" opacity=".13"/>')
    for xx in (460,520,580): g.append(f'<line x1="{xx}" y1="700" x2="{xx}" y2="890" stroke="{NAVY}" stroke-width="5"/>')
    # trash carts
    g.append(f'<rect x="340" y="826" width="52" height="68" rx="5" fill="#5d3e32" {o}/><rect x="334" y="818" width="64" height="14" rx="4" fill="#472f26" {o}/><rect x="398" y="830" width="50" height="64" rx="5" fill="#5d3e32" {o}/><rect x="392" y="822" width="62" height="14" rx="4" fill="#472f26" {o}/>')
    # central walls
    g.append(f'<rect x="697" y="490" width="650" height="400" fill="#dcc79f" {o}/>'+brick_lines(697,500,650,170,"#b9a27c",26,60))
    g.append(f'<rect x="650" y="678" width="485" height="212" fill="#2a2d33" {o}/>'+brick_lines(650,684,485,200,"#454a55",26,56))
    g.append(f'<rect x="1135" y="650" width="212" height="240" fill="#dcc79f" {o}/>'+brick_lines(1135,656,212,230,"#b9a27c",26,60))
    g.append(f'<rect x="1345" y="668" width="90" height="222" fill="#1d2128" {o}/>')
    # door + service window + tables
    g.append(f'<rect x="700" y="728" width="77" height="152" fill="#3a3f4a" {o}/><rect x="758" y="800" width="10" height="5" fill="#c3cad6"/>')
    g.append(f'<rect x="868" y="727" width="147" height="108" fill="#1d2128" {o}/><rect x="900" y="758" width="75" height="74" fill="#f4f6fa" {o}/><rect x="918" y="770" width="40" height="44" fill="#cfd6e2"/>')
    g.append(f'<rect x="1085" y="768" width="38" height="30" fill="#e9f06a" {o}/>')
    for tx,ty in ((790,848),):
        g.append(f'<rect x="{tx}" y="{ty}" width="390" height="11" fill="#d9a25a" {o}/><rect x="{tx+10}" y="{ty+28}" width="370" height="9" fill="#d9a25a" {o}/>')
        for lx in range(tx+20,tx+390,90): g.append(f'<line x1="{lx}" y1="{ty+11}" x2="{lx-14}" y2="{ty+62}" stroke="#8c96a8" stroke-width="5"/><line x1="{lx}" y1="{ty+11}" x2="{lx+14}" y2="{ty+62}" stroke="#8c96a8" stroke-width="5"/>')
    # right glass + extension
    g.append(f'<rect x="1525" y="700" width="78" height="195" fill="#9bbbc6" {o}/><path d="M1535,895 L1560,700 L1585,700 L1560,895 Z" fill="#fff" opacity=".25"/>')
    g.append(f'<rect x="1432" y="640" width="68" height="250" fill="#23272f" {o}/><rect x="1618" y="655" width="48" height="245" fill="#23272f" {o}/>')
    g.append(f'<path d="M1600,622 L1700,622 L1700,652 L1600,656 Z" fill="#e9edf3" {o}/>')
    # low left roof (white fascia + dark beam)
    g.append(f'<path d="M150,666 L668,566 L668,614 L240,694 Z" fill="#2b3140" {o}/>')
    g.append(f'<path d="M130,622 L668,522 L668,566 L130,666 Z" fill="#e3e8ef" {o}/>')
    g.append(f'<rect x="212" y="640" width="30" height="248" fill="#23272f" {o}/><rect x="204" y="656" width="9" height="232" fill="#f4f6fa" stroke="{NAVY}" stroke-width="2"/>')
    # main roof: dark beam, wood fin, column, white slab
    g.append(f'<path d="M670,432 L1525,664 L1525,726 L670,504 Z" fill="#23272f" {o}/>')
    g.append(f'<path d="M575,366 L672,432 L672,524 L580,540 Z" fill="#b98f5c" {o}/>')
    g.append(f'<rect x="668" y="430" width="32" height="470" fill="#23272f" {o}/><rect x="654" y="882" width="62" height="24" fill="#c3cad6" {o}/>')
    g.append(f'<rect x="1497" y="640" width="32" height="260" fill="#23272f" {o}/>')
    g.append(f'<path d="M575,366 L1606,626 L1606,658 L575,396 Z" fill="#eef1f6" {o}/>')
    # small young tree in front
    g.append(f'<rect x="1226" y="760" width="9" height="180" fill="#6b4b3a"/><circle cx="1232" cy="690" r="30" fill="{TREE_PALE}" {o}/><circle cx="1262" cy="720" r="26" fill="#6aa86a" {o}/><circle cx="1204" cy="730" r="24" fill="{TREE_PALE}" {o}/><circle cx="1240" cy="740" r="22" fill="#6aa86a"/>')
    if snow:
        g.append('<path d="M575,360 L1606,620 L1606,640 L575,378 Z" fill="#fff"/><path d="M130,616 L668,516 L668,532 L130,632 Z" fill="#fff"/><rect x="374" y="378" width="122" height="10" fill="#fff"/>')
    g.append('</g>'); return "".join(g)

def conifer(x,y,h=300,snow=False,measured=False):
    """An evergreen of size h, its foot at (x, y). `measured` registers the box it fills for the
    build's checks, from the numbers it is drawn with."""
    w=h*.42; shade=9; o=f'stroke="{NAVY}" stroke-width="{SW}" stroke-linejoin="round"'
    g=[f'<g><ellipse cx="{x}" cy="{y}" rx="{w*.5}" ry="{shade}" fill="#000" opacity=".1"/><rect x="{x-6}" y="{y-h*.14}" width="12" height="{h*.14}" fill="#6b4b3a" {o}/>']
    tiers=((.12,1.0),(.38,.82),(.62,.62),(.84,.4)); rise=.28
    if measured: place("tree", x-w*.5, y-h*(tiers[-1][0]+rise), x+w*.5, y+shade, size=h*(tiers[-1][0]+rise))
    for i,(cy,ww) in enumerate(tiers):
        top=y-h*(cy+rise); bot=y-h*cy
        g.append(f'<path d="M{x},{top} L{x+w*ww*.5},{bot} L{x-w*ww*.5},{bot} Z" fill="{"#2f6b45" if i%2==0 else "#3a7d50"}" {o}/>')
        if snow: g.append(f'<path d="M{x},{top} L{x+w*ww*.2},{top+(bot-top)*.4} L{x-w*ww*.2},{top+(bot-top)*.4} Z" fill="#fff" opacity=".95"/>')
    g.append('</g>'); return "".join(g)

def woods(snow=False):
    c1,c2=("#4f8a5a","#3f7a4f") if not snow else ("#5f8f6c","#4d7d5c")
    g='<g stroke="'+NAVY+'" stroke-width="3">'
    for x in range(-40,960,95):
        r=70+((x*7)%30)
        g+=f'<circle cx="{x}" cy="{470+((x*13)%40)}" r="{r}" fill="{c2}"/>'
    for x in range(10,960,110):
        g+=f'<circle cx="{x}" cy="{520+((x*11)%36)}" r="{62+((x*5)%22)}" fill="{c1}"/>'
    g+='</g>'
    return g

def park_sign(x,y,s=1):
    o=f'stroke="{NAVY}" stroke-width="{SW/s:.2f}" stroke-linejoin="round"'
    return (f'<g transform="translate({x},{y}) scale({s})"><rect x="14" y="-36" width="22" height="120" fill="#4a3226" {o}/><rect x="244" y="-36" width="22" height="120" fill="#4a3226" {o}/>'
    f'<path d="M-6,-70 L270,-70 L284,-42 L-16,-42 Z" fill="#4a3226" {o}/><rect x="-6" y="-70" width="288" height="52" fill="#4a3226" {o}/>'
    f'<text x="138" y="-31" text-anchor="middle" font-family="Poppins" font-weight="600" font-size="25" fill="#f2c14a">DOOR CREEK PARK</text></g>')


PINNEY_PAVILION = 6.4  # metres from the left end to the entrance pavilion
PINNEY_PAVILION_W = 4.0
PINNEY_W = PINNEY_PAVILION + PINNEY_PAVILION_W + .3  # metres of frontage drawn: glazing and wall, the entrance pavilion, a column
PINNEY_GROUND = 4.6  # metres, ground floor up to the red band

def _fit(text, w, h, weight="bold"):
    """Font size, in pixels, at which `text` fills .86 of a w by h area (limited by .7 of its height)."""
    l, t, r, b = measure.ink_box(text, 100, weight)
    return min(.86 * w / ((r - l) / 100), .7 * h / ((b - t) / 100))

def pinney_library(x, y, ppm, sign=None):
    """Pinney Library, Madison Public Library's branch at 516 Cottage Grove Road: the library takes the
    ground floor of the four-storey Royster Commons building (opened March 2020, architect OPN
    Architects). Its left end is at (x, y), ground level, and it is `PINNEY_W` metres of frontage; the
    brick floors above rise out of the top of the frame. `sign` is the notice on the entrance glass: a
    word with an optional second line, as "CLOSED|Nov. 26-27"; without it the doors are clear. Never
    redrawn in a scene.

    A composite of three sources, simplified to flat shapes (the likeness sheet sets this outline beside
    them); no single photograph shows this view, and each part follows one:
    - City of Madison, "Pinney Library entrance from parking lot", Sept. 2019 (news release of
      2019-12-13): the entrance pavilion (buff limestone-block mass), the steel canopy, the "ROYSTER
      COMMONS" lettering band, the double glass doors and sidelights.
    - Madison Public Library's Pinney page photograph of the Cottage Grove Road front: the large silver
      "MADISON PUBLIC LIBRARY" letters on the low buff wall and the dark-grey columns between the tall
      glazing. The real sign is one long line; here it is stacked in two so it stays large and legible.
    - City of Madison engineering project page (renderings from Cottage Grove Road and from the north):
      the rust-red band and the brick upper floors with grey siding and balconies, and the library as the
      ground floor beside the entrance pavilion.
    The frontage is cropped to the library's glazed run and the pavilion, not the whole building.
    """
    w, gh, pv, pw = PINNEY_W, PINNEY_GROUND, PINNEY_PAVILION, PINNEY_PAVILION_W
    top = y / ppm + 1  # metres above the ground to a little past the top of the canvas
    BRICK, LIME, STEEL, RED_BAND, COL = "#b9633f", "#dccfae", "#c3cad6", "#c4542f", "#4a4f58"
    # the brick floors fill the frame behind the ground floor; they count as the building for balance
    place("building", x - 1.2 * ppm, 0, x + (w + 3) * ppm, y - gh * ppm, bleed=True, label="Pinney upper floors")
    g = _g(x, y, ppm)
    g += (f'<defs><pattern id="pbrick" width=".5" height=".25" patternUnits="userSpaceOnUse"><path d="M0,.25 L.5,.25 M.25,0 L.25,.25" '
          f'stroke="#9d5233" stroke-width=".022" fill="none"/></pattern></defs>')
    g += _rect(-1.2, -top, w + 4.2, top - gh - .9, BRICK, ppm) + f'<rect x="-1.2" y="{-top:g}" width="{w + 4.2:g}" height="{top - gh - .9:g}" fill="url(#pbrick)"/>'
    g += _rect(-1.2, -top, 3.0, top - gh - .9, "#a9aeb5", ppm)          # grey siding bay at the left
    g += "".join(f'<path d="M{-1.2 + i * .3:g},{-top:g} L{-1.2 + i * .3:g},{-gh - .9:g}" stroke="#8d939c" stroke-width=".03"/>' for i in range(1, 10))
    fl = 0
    while gh + .9 + .75 + fl * 3.0 + 1.9 < top:                          # floors of windows, as many as show
        wy = -(gh + .9 + .75 + fl * 3.0); fl += 1
        for i in range(4):                                               # none behind the text panel
            wx = .6 + i * 2.5
            if i in (1, 3):                                              # balcony bays: dark recess, railing
                g += _rect(wx - .2, wy - 2.2, 2.2, 2.35, "#3a3f4a", ppm) + f'<path d="M{wx - .2:g},{wy - .5:g} L{wx + 2:g},{wy - .5:g}" stroke="{STEEL}" stroke-width=".06"/>'
                g += "".join(f'<path d="M{wx - .2 + k * .3:g},{wy - .5:g} L{wx - .2 + k * .3:g},{wy + .15:g}" stroke="{STEEL}" stroke-width=".03"/>' for k in range(1, 7))
            else:
                g += _rect(wx, wy - 1.9, 1.3, 1.9, GLASS, ppm) + f'<path d="M{wx + .65:g},{wy - 1.9:g} L{wx + .65:g},{wy:g}" stroke="{NAVY}" stroke-width=".04"/>'
    # ground floor: dark-grey columns and glazing in one run, the pavilion beside it
    g += _rect(0, -gh, pv, gh, "#8fb0bf", ppm)
    g += f'<path d="M1,{-gh:g} L.2,0 L.9,0 L1.7,{-gh:g} Z" fill="#fff" opacity=".18"/>'
    g += "".join(f'<path d="M0,{-gh * k / 3:g} L{pv:g},{-gh * k / 3:g}" stroke="#5d6470" stroke-width=".07"/>' for k in (1, 2))
    for cx in (0, 3.0, pv - .75, pv + pw, w - .3):
        g += _rect(cx, -gh, .75 if cx != w - .3 else .3, gh, COL, ppm)
    # rust-red metal band over the glazed run, in panels
    g += _rect(0, -gh - .9, pv, .9, RED_BAND, ppm)
    g += "".join(f'<path d="M{k:g},{-gh - .9:g} L{k:g},{-gh:g}" stroke="#9a3b20" stroke-width=".05"/>' for k in range(2, int(pv), 2))
    # the entrance pavilion: buff limestone block, steel canopy, glass doors and sidelights
    g += _rect(pv, -gh - .9, pw, gh + .9, LIME, ppm)
    g += "".join(f'<path d="M{pv:g},{-.45 * k:g} L{pv + pw:g},{-.45 * k:g}" stroke="#bfae88" stroke-width=".03"/>' for k in range(1, 11))
    g += _rect(pv + .4, -2.7, pw - .8, 2.7, "#8fb0bf", ppm)
    dx = pv + (pw - 1.9) / 2
    g += _rect(dx, -2.55, 1.9, 2.55, "#9ec0cf", ppm) + f'<path d="M{dx + .95:g},-2.55 L{dx + .95:g},0" stroke="#5d6470" stroke-width=".08"/>'
    g += f'<path d="M{dx:g},-2.55 L{dx:g},0 M{dx + 1.9:g},-2.55 L{dx + 1.9:g},0" stroke="#5d6470" stroke-width=".06"/>'
    g += _rect(pv - .15, -3.15, pw + .3, .3, STEEL, ppm)                 # the canopy
    g += _rect(pv - .1, -gh - .95, pw + .2, .2, "#9aa3b2", ppm)           # flat roof edge
    # low buff wall along the street front of the glazing, its letters above
    wl = pv - .4
    g += _rect(.25, -.85, wl - .25, .85, LIME, ppm) + _rect(.15, -.95, wl - .05, .14, "#e9dfc6", ppm)
    g += "".join(f'<path d="M{k * .9 + .25:g},0 L{k * .9 + .25:g},-.85" stroke="#bfae88" stroke-width=".03"/>' for k in range(1, int(wl / .9) + 1))
    g += '</g>'
    # lettering and the notice are drawn in canvas pixels, centred in their areas by text_in
    px = lambda mx, my: (x + mx * ppm, y + my * ppm)
    lines = ("MADISON PUBLIC", "LIBRARY")
    size = min(_fit(t, (wl - .4) * ppm, 1.1 * ppm) for t in lines)
    for k, t in enumerate(lines):
        a0, a1 = px(.3, -3.1 + k * .95), px(wl - .1, -2.0 + k * .95)
        g += text_in(t, (*a0, *a1), size, fill="#f4f6fa", role="lettering", extra=f'stroke="{NAVY}" stroke-width="3.5" paint-order="stroke"')
    r0, r1 = px(pv + .2, -4.9), px(pv + pw - .2, -3.4)
    rsize = min(_fit(t, (pw - .2) * ppm, .75 * ppm) for t in ("ROYSTER", "COMMONS"))
    for k, t in enumerate(("ROYSTER", "COMMONS")):
        g += text_in(t, (r0[0], r0[1] + k * .8 * ppm, r1[0], r0[1] + (k + 1) * .8 * ppm), rsize, fill="#f4f6fa", role="lettering", extra=f'stroke="{NAVY}" stroke-width="3" paint-order="stroke"')
    if sign:
        words = sign.split("|")
        b0, b1 = px(pv + .08, -3.0), px(pv + pw - .08, -1.2)  # a notice board across the doors and sidelights
        g += (f'<rect x="{b0[0]:.1f}" y="{b0[1]:.1f}" width="{b1[0] - b0[0]:.1f}" height="{b1[1] - b0[1]:.1f}" rx="6" fill="{RED}" '
              f'stroke="{NAVY}" stroke-width="{SW}" stroke-linejoin="round"/>')
        rows = [(1.0 if k == 0 else .62) for k in range(len(words))]
        bh, bw = b1[1] - b0[1] - 12, b1[0] - b0[0] - 20
        sizes = [min(_fit(wd, bw, bh * r / sum(rows)), 70 if k == 0 else 48) for k, (wd, r) in enumerate(zip(words, rows))]
        yy = b0[1] + 6
        for wd, r, sz in zip(words, rows, sizes):
            hh = bh * r / sum(rows)
            g += text_in(wd, (b0[0] + 10, yy, b1[0] - 10, yy + hh), sz, fill="#fff", role="lettering")
            yy += hh
    # registered last, so a scene can mark it as its focal subject: the library's own frontage
    place("building", x, y - (gh + 1.05) * ppm, x + w * ppm, y, size=gh * ppm, label="Pinney Library")
    return g


GARVER_BRICK, GARVER_BRICK2, GARVER_JOINT = "#c99a6b", "#b57f52", "#a87a50"   # the buff and rust brick
GARVER_STEEL, GARVER_TEAL = "#2b2f38", "#1d4046"                              # black steel, window frames of a near-black teal

def _garver_bricks(x0, y0, x1, y1, bw=46, bh=17):
    """Buff brick filling a box, with darker bricks scattered through it as in the real walls."""
    g = f'<rect x="{x0:g}" y="{y0:g}" width="{x1 - x0:g}" height="{y1 - y0:g}" fill="{GARVER_BRICK}"/>'
    for r in range(int((y1 - y0) / bh) + 1):
        y = y0 + r * bh
        if r: g += f'<path d="M{x0:g},{y:g} L{x1:g},{y:g}" stroke="{GARVER_JOINT}" stroke-width="1.5" opacity=".55"/>'
        for k in range(int((x1 - x0) / bw) + 1):
            x = x0 + k * bw + (r % 2) * bw / 2
            if (r * 7 + k * 5) % 11 in (0, 4) and x + bw <= x1 and y + bh <= y1:
                g += f'<rect x="{x:g}" y="{y:g}" width="{bw:g}" height="{bh:g}" fill="{GARVER_BRICK2}" opacity=".55"/>'
    return g

def _garver_window(cx, y0, y1, w, cols, rows, rise, glass="#d6ebf2", ring=16, view=""):
    """A window with a shallow arched head in a ring of rust brick: its head at y0, its sill at y1; `view`
    is what shows through the glass."""
    a, b = cx - w / 2, cx + w / 2
    shape = lambda d: f'M{a - d:g},{y1:g} L{a - d:g},{y0 + rise:g} Q{cx:g},{y0 - rise - 2 * d:g} {b + d:g},{y0 + rise:g} L{b + d:g},{y1:g} Z'
    cid = f"gw{cx:.0f}{y0:.0f}"
    g = f'<path d="{shape(ring)}" fill="{GARVER_BRICK2}" {O}/><path d="{shape(0)}" fill="{glass}"/>'
    g += f'<clipPath id="{cid}"><path d="{shape(0)}"/></clipPath><g clip-path="url(#{cid})">{view}</g><g clip-path="url(#{cid})" stroke="{GARVER_TEAL}" stroke-width="{max(3, w / 32):.1f}">'
    g += "".join(f'<path d="M{a + w * k / cols:g},{y0 - rise:g} L{a + w * k / cols:g},{y1:g}"/>' for k in range(1, cols))
    g += "".join(f'<path d="M{a:g},{y1 - (y1 - y0) * k / rows:g} L{b:g},{y1 - (y1 - y0) * k / rows:g}"/>' for k in range(1, rows)) + '</g>'
    g += f'<path d="{shape(0)}" fill="none" stroke="{GARVER_TEAL}" stroke-width="{max(5, w / 18):.1f}"/>'
    return g + f'<rect x="{a - ring - 6:g}" y="{y1:g}" width="{w + 2 * ring + 12:g}" height="{max(8, w / 14):.1f}" fill="#e4d8c2" {O}/>'

def garver_hall(floor_y, windows=(165, 475, 785)):
    """The hall of Garver Feed Mill, where the winter farmers' market is held: buff brick with tall
    dark-framed windows under shallow arches, a black steel truss with small bulbs hanging below it,
    a concrete floor from `floor_y` down. Fills the frame behind a scene.

    Drawn from four photographs, simplified to flat shapes:
    - Madison365, Dec. 2025, the winter market from above: the brick, the arched windows, the
      black trusses, the small bulbs on hanging cords, the pale concrete floor.
    - The Daily Cardinal, March 2026, a cheese stand at the market: the brick arches behind the stands.
    - The Badger Herald, Feb. 2020, the market from the balcony: the trusses and the hall's height.
    - Garver Feed Mill's own site, the hall by day: the truss webs, the hanging bulbs, the near-black teal of the window frames.
    """
    place("building", -10, 0, W, floor_y, bleed=True, label="the brick hall of Garver Feed Mill")
    g = _garver_bricks(-10, 0, W + 10, floor_y)
    for cx in windows:
        sill = floor_y - 175                                 # snow falling outside, and lying on the sill
        snow = "".join(flake(cx + dx, dy, 6, edge=None) for dx, dy in ((-68, 232), (-22, 262), (24, 226), (68, 268), (-66, 318), (-20, 352), (22, 312), (66, 372), (-66, 412), (20, 432)))
        snow += f'<path d="M{cx - 100},{sill} v-34 q50,-24 100,-6 t100,-8 v48 Z" fill="#fff"/>'
        g += _garver_window(cx, 185, sill, 180, 4, 6, 26, "#c3dfea", view=snow)
    g += indoor_floor(floor_y, "#d9d2c4")
    g += f'<path d="M-10,{floor_y + 70:g} L{W + 10},{floor_y + 70:g}" stroke="#c4bba9" stroke-width="3"/>'
    chord, step = 86, 155                                    # the truss: lower chord, posts and diagonals
    for k in range(-1, 11):
        x = 10 + k * step
        g += f'<path d="M{x},{chord} L{x + step / 2:g},-10 L{x + step},{chord} M{x},{chord} L{x},-10" fill="none" stroke="{GARVER_STEEL}" stroke-width="13"/>'
        g += f'<path d="M{x - 24},{chord + 2} L{x},{chord - 24} L{x + 24},{chord + 2} Z" fill="{GARVER_STEEL}"/>'
    g += f'<rect x="-10" y="{chord}" width="{W + 20}" height="24" fill="{GARVER_STEEL}" {O}/>'
    for k in range(W // 44):                                 # small bulbs, each on its own short cord
        x, drop = 22 + k * 44, chord + 24 + (9, 15, 11, 17)[k % 4]
        g += f'<path d="M{x},{chord + 24} V{drop}" stroke="{GARVER_STEEL}" stroke-width="2.5"/><circle cx="{x}" cy="{drop + 6}" r="11" fill="{YEL}" opacity=".3"/><circle cx="{x}" cy="{drop + 6}" r="6" fill="#ffe28a" stroke="{NAVY}" stroke-width="1.5"/>'
    return g

def garver_front(ground, ppm):
    """The long front of Garver Feed Mill in the snow, `ppm` pixels a metre, standing on `ground`: two
    storeys of buff brick, the taller middle bay, arched openings below and paired windows above, the
    entrance under its black steel canopy up a few concrete steps. It runs out of the frame both ways.

    Drawn from the photographs of the restored front on Towns and Nature (Aug. 2024) and the Goodman
    Community Center's history of the building (the front lit at dusk), and the 1900s layout of the
    bays in the old photograph on Towns and Nature. No name is lettered on it: none shows on the
    restored front.
    """
    m = lambda v: v * ppm
    wing, bay, bx0, bx1 = ground - m(8.6), ground - m(9.8), 490, 850
    place("building", -10, bay, W, ground, bleed=True, label="Garver Feed Mill, the long front")
    g = _garver_bricks(-10, wing, W + 10, ground, 34, 12) + f'<path d="M-10,{wing:g} L{W + 10},{wing:g}" stroke="{NAVY}" stroke-width="3"/>'
    g += _garver_bricks(bx0, bay, bx1, ground, 34, 12) + f'<rect x="{bx0}" y="{bay:g}" width="{bx1 - bx0}" height="{ground - bay:g}" fill="none" {O}/>'
    for a, b, top in ((-10, bx0, wing), (bx0, bx1, bay), (bx1, W + 10, wing)):   # cornice, belt course, snow
        g += f'<rect x="{a}" y="{top + m(.55):g}" width="{b - a}" height="{m(.2):g}" fill="{GARVER_BRICK2}" stroke="{NAVY}" stroke-width="2"/>'
        g += f'<rect x="{a}" y="{ground - m(4.7):g}" width="{b - a}" height="{m(.22):g}" fill="#e4d8c2" stroke="{NAVY}" stroke-width="2"/>'
        g += f'<path d="M{a - 4},{top + 5:g} Q{a + 30},{top - 16:g} {(a + b) / 2:g},{top - 12:g} Q{b - 30},{top - 17:g} {b + 4},{top + 5:g} Z" fill="#fff" {O}/>'
    warm = "#ffe3a0"
    for cx in (65, 170, 320, 425, 570, 670, 770, 900):
        g += _garver_window(cx, ground - m(7.4), ground - m(5.35), m(.9), 3, 4, 7, warm, 8)
    for cx in (65, 570, 670, 770, 900):
        g += _garver_window(cx, ground - m(3.7), ground - m(1.3), m(.95), 3, 4, 24, warm, 9)
    ex0, ex1 = 165, 435                                      # the entrance and its canopy
    g += f'<rect x="{ex0}" y="{ground - m(3.6):g}" width="{ex1 - ex0}" height="{m(3.0):g}" fill="{GARVER_STEEL}" {O}/>'
    for k in range(4):
        g += f'<rect x="{ex0 + 14 + k * 62}" y="{ground - m(3.3):g}" width="54" height="{m(2.7):g}" fill="{warm}" stroke="{GARVER_TEAL}" stroke-width="5"/>'
    g += f'<rect x="{ex0 - 26}" y="{ground - m(4.15):g}" width="{ex1 - ex0 + 52}" height="{m(.5):g}" fill="{GARVER_STEEL}" {O}/>'
    g += f'<path d="M{ex0 - 28},{ground - m(4.12):g} q20,-16 80,-12 q100,-8 160,0 q60,-6 84,12 Z" fill="#fff" {O}/>'
    for k in range(3):                                       # the steps
        g += f'<rect x="{ex0 - 12 * k}" y="{ground - m(.6) + k * m(.2):g}" width="{ex1 - ex0 + 24 * k}" height="{m(.2):g}" fill="#d5d3cd" {O}/>'
    # registered last, so a scene can mark it as its focal subject: the front, as far as the safe area shows it
    place("building", SAFE_MARGIN, bay, PANEL_X - SAFE_MARGIN, ground, size=m(9.8), label="Garver Feed Mill")
    return g

def garver_end(ground, ppm, x):
    """The same front (`garver_front`, unchanged) seen past its left end: the building's corner is at x, with
    open sky and grounds to the left of it, as the mill stands in the Goodman Community Center's photographs."""
    first = len(PLACED)
    front = garver_front(ground, ppm)
    del PLACED[first:]
    place("building", x, ground - 9.8 * ppm, PANEL_X - SAFE_MARGIN, ground, size=9.8 * ppm, label="Garver Feed Mill")
    top = ground - 8.6 * ppm
    return (clipped("mill-end", x, 0, x + W, H, f'<g transform="translate({x - 6},0)">{front}</g>')
            + f'<path d="M{x},{top - 8:g} V{ground}" stroke="{NAVY}" stroke-width="{SW + 1}"/>')
