"""Shared drawing parts for the illustrations: people, trees, cars, backdrop, the text panel.

Colours and sizes come from settings.py. A part that is a real place lives in places.py instead.
"""
import math
from . import measure
from .settings import *

SW=OUTLINE_WIDTH
O=f'stroke="{NAVY}" stroke-width="{SW}" stroke-linejoin="round"'  # the outline every shape shares at full scale

SNOW, SNOW2, SNOW3 = "#f3f7fa", "#dfe9f1", "#c5d3de"          # fresh snow, snow in shade, and its darkest edge
WOODS, WOODS2, DUSK_SNOW, TRAIL = "#1f2742", "#2f3a5a", "#9fb0cc", "#d3ddeb"   # at dusk: near and far woods, snow, a packed path
FLAME, AMBER = "#ffd76a", "#f39a2e"                      # small lights: the flame and its warm edge
TRIM, LIT, DOOR = "#fbf8f1", "#f6d98a", "#2f4a3a"            # a house: white trim, a lit pane, a dark green door

def sc(v):
    """A size in the scene, multiplied by the named scene scale (unchanged at 1)."""
    return v if SCENE_SCALE==1 else v*SCENE_SCALE

PLACED=[]  # what the parts of the scene being built registered: kind, box, size, see place()

def place(kind, x0, y0, x1, y1, size=None, bleed=False, label=None):
    """Register a part for the build's checks: its kind, the box it fills on the canvas and, in
    `size`, the pixels of the one dimension REAL_SIZE_M gives its real size for (height for a
    person, length for a car). `bleed` lets it run to the edges: True for a surface that fills the
    frame, "sides" for scenery that may be cropped left or right (never at the top)."""
    PLACED.append({"kind":kind,"box":(x0,y0,x1,y1),"size":size,"bleed":bleed,"label":label or kind,"focal":False})

def focal(svg, label, index=-1):
    """Mark the part just drawn before this call (or the one at `index`) as the scene's one focal
    subject, and pass its drawing through: focal(car(...), 'car')."""
    PLACED[index]["focal"]=True
    PLACED[index]["label"]=label
    return svg

def focal_group(svg, label, n):
    """Mark the last `n` parts drawn as together the scene's one focal subject (a moment made of a few
    parts: a car, the neighbor unloading it and the bin), and pass the drawing through."""
    for q in PLACED[-n:]:
        q["focal"]=label; q["label"]=label
    return svg

TEXTS=[]  # text drawn inside a part by text_in(): the text, its area and its ink, for the build's check

def text_in(text, area, size, weight="bold", fill=NAVY, extra="", role="label"):
    """`text` centred, by the ink the font draws, in `area` (x0, y0, x1, y1) of the canvas. Parts that
    hold text draw it only through here, so its centring is the same everywhere and is checked. `role`
    "lettering" marks text that is part of a place (a sign, a notice): it must also be readable on a phone."""
    l,t,r,b=measure.ink_box(text,size,weight)
    x=(area[0]+area[2])/2-(l+r)/2; y=(area[1]+area[3])/2-(t+b)/2
    TEXTS.append({"text":text,"area":tuple(area),"ink":(x+l,y+t,x+r,y+b),"role":role})
    css={"bold":700,"semibold":600}[weight]
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="Poppins" font-weight="{css}" '
            f'font-size="{size:g}" fill="{fill}" {extra}>{text}</text>')

LOWERED=[]  # the drawn scene of the picture being built, as the badge check needs it on its own

def lowered(content, k=None):
    """The drawn scene of an event picture, scaled by EVENT_SCENE_SCALE about the bottom right corner
    of the scene so it sits low and clear of the date badge. Backdrops are drawn outside it, full size."""
    k = EVENT_SCENE_SCALE if k is None else k
    LOWERED.append((content, k))
    return f'<g transform="translate({SCENE_WIDTH*(1-k):g},{H*(1-k):g}) scale({k:g})">{content}</g>'

def flake(x, y, r, edge=NAVY, opacity=None):
    """One falling snowflake of radius r centred on (x, y), edged in `edge` (None: no edge)."""
    fade = "" if opacity is None else f' opacity="{opacity}"'
    line = f' stroke="{edge}" stroke-width="1.5"' if edge else ""
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff"{line}{fade}/>'

def outlined(d, colour, width, edge=3, extra=' fill="none" stroke-linecap="round"', fmt="g"):
    """A line along the path `d`, `width` thick in `colour`, with a navy edge `edge` thick on both sides."""
    return "".join(f'<path d="{d}" stroke="{c}" stroke-width="{format(w, fmt)}"{extra}/>' for c, w in ((NAVY, width + 2 * edge), (colour, width)))

def limb(d, sleeve, hand=None, outline=O, s=1, fmt="g", join=False, widths=(15, 10.5)):
    """An outlined arm along the path `d` in the `sleeve` colour, its outline and sleeve `widths` wide in
    person() units, times `s`. `hand` is (x, y, radius, colour), edged with `outline`; `join` rounds a
    bent arm's elbow. `fmt` formats the widths and the hand's place."""
    bend = ' stroke-linejoin="round" fill="none"' if join else ""
    outer, inner = (w * s for w in widths)
    g = outlined(d, sleeve, inner, (outer - inner) / 2, f' stroke-linecap="round"{bend}', fmt)
    if hand:
        x, y, r, colour = hand
        g += f'<circle cx="{format(x, fmt)}" cy="{format(y, fmt)}" r="{r}" fill="{colour}" {outline}/>'
    return g

def window(x0, y0, x1, y1, cols=1, mullion_grid=(2, 2), sashes=True, outline=O, frame=12, bar=5, fmt=None, glass=LIT):
    """A window in white trim, lit unless `glass` gives another colour, its glass from (x0, y0) to (x1, y1) and the frame `frame` wider all
    round: `cols` sashes side by side, each with a grid of `bar` wide strips in its upper sash. `fmt`
    formats the coordinates."""
    n = lambda v: format(v, fmt or "g")
    m = lambda v: format(v, fmt or ".0f")
    g = f'<rect x="{n(x0 - frame)}" y="{n(y0 - frame)}" width="{n(x1 - x0 + 2 * frame)}" height="{n(y1 - y0 + 2 * frame)}" fill="{TRIM}" {outline}/>'
    g += f'<rect x="{n(x0)}" y="{n(y0)}" width="{n(x1 - x0)}" height="{n(y1 - y0)}" fill="{glass}" {outline}/>'
    w = (x1 - x0) / cols
    for c in range(cols):
        a = x0 + c * w
        if c:
            g += f'<rect x="{m(a - 5)}" y="{n(y0)}" width="10" height="{n(y1 - y0)}" fill="{TRIM}" stroke="{NAVY}" stroke-width="2.5"/>'
        mid = y0 + (y1 - y0) * (.48 if sashes else 1)
        gx, gy = mullion_grid
        for i in range(1, gx):
            xx = a + w * i / gx
            g += f'<path d="M{m(xx)},{n(y0)} L{m(xx)},{m(mid)}" stroke="{TRIM}" stroke-width="{bar}"/>'
        for j in range(1, gy):
            yy = y0 + (mid - y0) * j / gy
            g += f'<path d="M{m(a)},{m(yy)} L{m(a + w)},{m(yy)}" stroke="{TRIM}" stroke-width="{bar}"/>'
        if sashes:
            g += f'<path d="M{m(a)},{m(mid)} L{m(a + w)},{m(mid)}" stroke="{TRIM}" stroke-width="9"/>'
    return g

def indoor_floor(floor, fill):
    """The floor of a room from `floor` down, across the whole canvas."""
    return f'<rect x="-10" y="{floor:g}" width="{W + 20}" height="{H - floor + 10:g}" fill="{fill}" {O}/>'

def indoor_wall(floor, fill):
    """The back wall of a room, down to `floor`."""
    return f'<rect width="{W}" height="{floor:g}" fill="{fill}"/>'

def clipped(name, x0, y0, x1, y1, content):
    """`content` shown only inside a box: what is outside a window, a mural on its wall. `name` is unique in a scene."""
    return f'<clipPath id="{name}"><rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}"/></clipPath><g clip-path="url(#{name})">{content}</g>'

def person_torso(shirt,o,hem=-96,shade=True):
    """The shirt of a person facing us, in person() units; hem is where it ends at the waist."""
    g=f'<path d="M-23,-166 Q0,-175 23,-166 L20,{hem} Q0,{hem+6} -20,{hem} Z" fill="{shirt}" {o}/>'
    if shade: g+=f'<path d="M3,-170 Q14,-170 23,-166 L20,{hem} Q10,{hem+3} 3,{hem+3} Z" fill="#000" opacity=".12"/>'
    return g

def knit_hat(hr,cap,o):
    """A knit hat with its bobble on the crown, on a head of radius hr, in person() units."""
    return f'<circle cx="0" cy="{-190-hr-4}" r="5" fill="{cap}" {o}/><path d="M{-hr-1},-191 Q{-hr-1},{-190-hr-2} 0,{-190-hr-2} Q{hr+1},{-190-hr-2} {hr+1},-191 Z" fill="{cap}" {o}/><rect x="{-hr-3}" y="-197" width="{2*hr+6}" height="8" rx="3.5" fill="{cap}" {o}/>'

def person_head(skin,hair,hr,o,hat=None,cap=None):
    """Neck, head and hair (or a hat) of a person facing us, in person() units."""
    g=[]
    g.append(f'<rect x="-6" y="-182" width="12" height="14" fill="{skin}" {o}/>')
    g.append(f'<circle cx="0" cy="-190" r="{hr}" fill="{skin}" {o}/>')
    if hat=="beanie":
        g.append(f'<path d="M{-hr-1},-192 Q0,{-190-hr-12} {hr+1},-192 Z" fill="{cap or RED}" {o}/><rect x="{-hr-2}" y="-196" width="{2*hr+4}" height="7" rx="3" fill="{cap or RED}" {o}/><circle cx="0" cy="{-190-hr-10}" r="4" fill="{cap or RED}" {o}/>')
    elif hat=="knit":  # a knit hat whose bobble sits on the crown (the beanie's floats; published pictures keep it)
        g.append(knit_hat(hr,cap or RED,o))
    elif hat=="police":
        g.append(f'<path d="M{-hr-2},-197 Q0,{-190-hr-14} {hr+2},-197 L{hr+2},-192 L{-hr-2},-192 Z" fill="{NAVY}" {o}/><rect x="{-hr-4}" y="-194" width="{2*hr+14}" height="5" rx="2" fill="#111827" {o}/>')
    else:
        g.append(f'<path d="M{-hr},-191 Q{-hr+1},{-190-hr-3} 0,{-190-hr-3} Q{hr+1},{-190-hr-3} {hr},-191 Q{hr-3},-198 0,-197 Q{-hr+3},-198 {-hr},-191 Z" fill="{hair}" {o}/>')
    return "".join(g)

def _walking(x,y,s,coat,pants,hair,hr,flip,cap,child,mittens,scarf=None,snowshoes=False,holds=None,leads=None):
    """person() in stride, three-quarters from behind and heading right: the front knee bent, the back heel
    lifted, in a quilted winter coat, a knit hat and mittens. `holds` and `leads` are points on
    the canvas (another's hand) that the back and the front hand reach; without them the arms swing."""
    sx=-s if flip else s
    o=f'stroke="{NAVY}" stroke-width="{SW/s:.2f}" stroke-linejoin="round" stroke-linecap="round"'
    path=lambda *pts: "M"+" L".join(f"{a:.1f},{b:.1f}" for a,b in pts)
    sleeve=lambda pts,end: limb(path(*pts),coat,(*end,7.5,mittens),o,fmt=".1f",join=True)
    leg=lambda *pts: limb(path(*pts),pants,s=1.2,fmt=".1f",join=True)
    shoe=lambda cx,cy,t: f'<g transform="translate({cx},{cy}) rotate({t})"><ellipse rx="29" ry="7" fill="#f2b632" {o}/><path d="M-18,0 H18 M-8,-5 V5 M8,-5 V5" stroke="{NAVY}" stroke-width="1.8"/></g>'
    boot=lambda cx,cy,t: f'<path transform="translate({cx},{cy}) rotate({t})" d="M-8,-20 H8 V-9 Q20,-8 20,0 H-9 Z" fill="#5a4030" {o}/>'
    hand=((holds[0]-x)/sx,(holds[1]-y)/s) if holds else (-31,-103)
    elbow=((-21+hand[0])/2-5,(-157+hand[1])/2+4) if holds else (-37,-130)
    g=f'<g transform="translate({x:g},{y:g}) scale({sx:.4f},{s:.4f})"><ellipse cx="0" cy="2" rx="40" ry="6" fill="#000" opacity=".14"/>'
    front=((leads[0]-x)/sx,(leads[1]-y)/s) if leads else (48,-115)
    g+=sleeve(((20,-157),((20+front[0])/2+3,(-157+front[1])/2+4),front),front)   # the far arm swings forward
    if snowshoes: g+=shoe(-24,-3,26)+shoe(25,-1,0)
    g+=leg((-6,-92),(-7,-52),(-25,-22))+boot(-27,-8,34)                                               # the back leg, heel lifted
    g+=leg((7,-92),(23,-54),(19,-18))+boot(20,0,0)                                                    # the front leg, knee bent
    g+=f'<path d="M-22,-165 Q0,-175 22,-165 Q27,-124 27,-84 Q0,-76 -27,-84 Q-27,-124 -22,-165 Z" fill="{coat}" {o}/><path d="M5,-170 Q14,-170 22,-165 Q27,-124 27,-84 Q16,-80 7,-79 Z" fill="#000" opacity=".12"/>'
    g+="".join(f'<path d="M{-w},{v} Q0,{v+7} {w},{v}" fill="none" stroke="{NAVY}" stroke-width="1.6" opacity=".55"/>' for v,w in ((-145,23),(-124,25),(-103,26)))
    g+=sleeve(((-21,-157),elbow,hand),hand)
    hy=-190
    g+=f'<circle cx="0" cy="{hy}" r="{hr}" fill="{hair}" {o}/>'        # the back of the head
    g+=f'<rect x="-15" y="-180" width="30" height="13" rx="6" fill="{scarf or coat}" {o}/>'
    if scarf: g+=f'<path d="M-9,-170 L-20,-138 L-9,-134 L0,-168 Z" fill="{scarf}" {o}/>'
    g+=knit_hat(hr,cap,o)+'</g>'
    reach=[x+sx*hand[0],x+sx*front[0]]
    place("child" if child else "person",min(x-40*s,min(reach)-8*s),y-(190+hr+9)*s,max(x+40*s,max(reach)+8*s),y+8*s,size=(190+hr+6)*s)
    return g

def person_back(shirt,skin,hair,o,hem=-98,long=False):
    """Someone seen from behind down to `hem`, in person() units: shirt, neck, ears and the back of the
    head; `long` lets the hair fall over the shoulders."""
    g=person_torso(shirt,o,hem=hem,shade=False)
    g+=f'<rect x="-6" y="-182" width="12" height="14" fill="{skin}" {o}/>'
    if long: return g+f'<path d="M-14,-191 A14,14 0 0 1 14,-191 L16,-158 Q0,-150 -16,-158 Z" fill="{hair}" {o}/>'
    g+=f'<circle cx="-13" cy="-189" r="3.5" fill="{skin}" {o}/><circle cx="13" cy="-189" r="3.5" fill="{skin}" {o}/><circle cx="0" cy="-191" r="13" fill="{hair}" {o}/>'
    return g

def person(x,y,s=1,shirt=BLUE,pants=NAVY,skin=SKIN_DARK,hair=ESPRESSO,hat=None,arm="down",hr=13,flip=False,cap=None,child=False,walk=None,back=False):
    """A standing person at (x, y). arm: "down", "wave", "pad", "reach" (one arm forward at chest height), or "none" when the scene draws the arms itself.
    child: the person stands for a child, whose real height is smaller (see REAL_SIZE_M).
    back: True, or "long" for long hair, shows them from behind; the scene then draws the arms (arm="none").
    walk: a dict (mittens, and optionally scarf, snowshoes, holds, leads) draws them walking instead, seen from behind
    and dressed for winter, `shirt` the coat's colour and `cap` the hat's; see _walking()."""
    s=sc(s)
    if walk is not None: return _walking(x,y,s,shirt,pants,hair,hr,flip,cap or RED,child,**walk)
    top=(217 if arm=="wave" else 190+hr+3)*s
    place("child" if child else "person",x-52*s,y-top,x+52*s,y+8*s,size=(190+hr+3+3)*s)
    sx=-s if flip else s
    o=f'stroke="{NAVY}" stroke-width="{SW/s:.2f}" stroke-linejoin="round"'
    g=[f'<g transform="translate({x},{y}) scale({sx},{s})">']
    g.append(f'<ellipse cx="0" cy="1" rx="34" ry="6" fill="#000" opacity=".12"/>')
    g.append(f'<rect x="-17" y="-104" width="15" height="98" rx="5" fill="{pants}" {o}/><rect x="2" y="-104" width="15" height="98" rx="5" fill="{pants}" {o}/>')
    g.append(f'<ellipse cx="-11" cy="-4" rx="12" ry="5.5" fill="{SHOE}" {o}/><ellipse cx="11" cy="-4" rx="12" ry="5.5" fill="{SHOE}" {o}/>')
    if arm=="wave":
        g.append(f'<path d="M-24,-160 L-30,-104" stroke="{shirt}" stroke-width="12" stroke-linecap="round"/><circle cx="-30" cy="-98" r="6" fill="{skin}" {o}/>')
    elif arm!="none":
        g.append(f'<rect x="-36" y="-165" width="12" height="68" rx="6" fill="{shirt}" {o}/><circle cx="-30" cy="-95" r="6" fill="{skin}" {o}/>')
    if not back: g.append(person_torso(shirt,o))
    if arm=="wave":
        g.append(limb("M24,-160 L44,-206", shirt, (46, -211, 6.5, skin), o))
    elif arm=="reach":
        g.append(limb("M24,-160 L58,-136", shirt, (62, -134, 6.5, skin), o))
    elif arm=="pad":
        g.append(limb("M24,-160 L36,-128 L12,-120", shirt, join=True) + f'<rect x="2" y="-146" width="20" height="26" rx="2" fill="#f5ede1" {o}/><circle cx="12" cy="-120" r="6" fill="{skin}" {o}/>')
    elif arm!="none":
        g.append(f'<rect x="24" y="-165" width="12" height="68" rx="6" fill="{shirt}" {o}/><circle cx="30" cy="-95" r="6" fill="{skin}" {o}/>')
    g.append(person_back(shirt,skin,hair,o,hem=-96,long=back=="long") if back else person_head(skin,hair,hr,o,hat,cap))
    g.append('</g>'); return "".join(g)

def tree(x,y,h=300,c=TREE_GREEN,d=TREE_DARK,trunk=UMBER):
    h=sc(h)
    place("tree",x-.4*h,y-.9*h,x+.4*h,y+10,size=.9*h,bleed="sides")
    r=h*.22
    return (f'<g><ellipse cx="{x}" cy="{y}" rx="{r*1.1}" ry="10" fill="#000" opacity=".1"/>'
    f'<rect x="{x-h*.025}" y="{y-h*.45}" width="{h*.05}" height="{h*.45}" fill="{trunk}" stroke="{NAVY}" stroke-width="{SW}"/>'
    f'<circle cx="{x}" cy="{y-h*.62}" r="{r*1.15}" fill="{d}" stroke="{NAVY}" stroke-width="{SW}"/>'
    f'<circle cx="{x-r*.7}" cy="{y-h*.5}" r="{r*.85}" fill="{c}" stroke="{NAVY}" stroke-width="{SW}"/>'
    f'<circle cx="{x+r*.75}" cy="{y-h*.52}" r="{r*.8}" fill="{c}" stroke="{NAVY}" stroke-width="{SW}"/>'
    f'<circle cx="{x-r*.15}" cy="{y-h*.72}" r="{r*.8}" fill="{c}" stroke="{NAVY}" stroke-width="{SW}"/>'
    f'<circle cx="{x-r*.35}" cy="{y-h*.78}" r="{r*.32}" fill="#fff" opacity=".18"/></g>')

def bare_tree(x, y, h, wood="#7b6656", fine=False):
    """A leafless tree in winter, h pixels tall, its foot at (x, y): scenery, too far back to share the scale.
    `fine` tapers its limbs and forks them down to twigs, for a tree near enough to be looked at."""
    place("tree", x - .36 * h, y - h, x + .36 * h, y, bleed="sides")
    if fine: return _forked_tree(x, y, h, wood)
    g = f'<g fill="none" stroke="{wood}" stroke-linecap="round"><path d="M{x},{y} V{y - .55 * h:g}" stroke-width="{h * .045:.1f}"/>'
    for dx, a, b in ((-.26, .4, .86), (.27, .45, .9), (-.13, .52, 1), (.12, .54, .98), (-.33, .52, .7), (.34, .54, .74)):
        g += f'<path d="M{x},{y - a * h:g} Q{x + dx * h * .4:g},{y - (a + b) / 2 * h:g} {x + dx * h:g},{y - b * h:g}" stroke-width="{h * .022:.1f}"/>'
    return g + '</g>'

def _forked_tree(x, y, h, wood):
    """bare_tree's limbs forked six times over, each thinner than the one it grows from, fitted to its box."""
    limbs=[]
    def grow(px,py,angle,length,level):
        qx,qy=px+length*math.sin(angle),py-length*math.cos(angle)
        limbs.append((px,py,qx,qy,level))
        if level<6:
            turn=.36+.05*((level*5+len(limbs))%3)
            for k in ((-1,0,1) if level in (1,3) else (-1,1)):
                grow(qx,qy,angle*.86+k*turn,length*(.8 if k else .92)*(1-.05*((len(limbs)+level)%3)),level+1)
    grow(0,0,0,1.15,0)
    kx=.36*h/max(abs(q[2]) for q in limbs); ky=h/-min(q[3] for q in limbs)
    g=f'<g fill="none" stroke="{wood}" stroke-linecap="round">'
    for level in range(7):
        d="".join(f'M{x+a*kx:.1f},{y+b*ky:.1f}L{x+c*kx:.1f},{y+e*ky:.1f}' for a,b,c,e,n in limbs if n==level)
        g+=f'<path d="{d}" stroke-width="{max(.8,h*.042*.62**level):.1f}"/>'
    return g+'</g>'

def dusk(horizon):
    """The sky just after sunset, the far woods and the snow, across the whole canvas. Defines the `glow`
    gradient for the lights of a dusk scene."""
    return (f'<defs><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3a63"/><stop offset=".5" stop-color="#7c86a8"/><stop offset=".85" stop-color="#f0b483"/><stop offset="1" stop-color="#fbd9a6"/></linearGradient>'
            f'<radialGradient id="glow"><stop offset="0" stop-color="{FLAME}" stop-opacity=".95"/><stop offset=".45" stop-color="{AMBER}" stop-opacity=".5"/><stop offset="1" stop-color="{AMBER}" stop-opacity="0"/></radialGradient></defs>'
            f'<rect width="{W}" height="{horizon + 20}" fill="url(#dusk)"/>'
            f'<path d="M-10,{horizon + 30} V{horizon - 30} ' + "q30,-34 62,-6 q22,-30 50,2 q34,-26 58,4 " * 10 + f'V{horizon + 30} Z" fill="{WOODS2}"/>'
            f'<path d="M-10,{horizon} Q400,{horizon - 12} 800,{horizon + 2} T{W + 10},{horizon - 4} V{H + 10} H-10 Z" fill="{DUSK_SNOW}" {O}/>')

def bulbs(x0, x1, y, sag, n):
    """A sagging string of warm bulbs from x0 to x1 at height y."""
    g = f'<path d="M{x0},{y} Q{(x0 + x1) / 2:g},{y + 2 * sag} {x1},{y}" fill="none" stroke="#4a5168" stroke-width="3"/>'
    for k in range(1, n):
        t = k / n; bx = x0 + (x1 - x0) * t; by = y + 4 * sag * t * (1 - t)
        g += f'<circle cx="{bx:g}" cy="{by + 10:g}" r="9" fill="#f2b632"/><circle cx="{bx:g}" cy="{by + 10:g}" r="18" fill="#f2b632" opacity=".18"/>'
    return g

def balloon(x, y, r, fill, hand=None):
    """A balloon of radius r centred on (x, y), its string loose; `hand` is a point that holds the string, for a
    balloon near enough to show a highlight."""
    if hand is None:
        return (f'<path d="M{x},{y + r} q-6,40 4,80" stroke="#c6cdd9" stroke-width="2" fill="none"/>'
                f'<ellipse cx="{x}" cy="{y}" rx="{r * .85:g}" ry="{r}" fill="{fill}" {O}/>'
                f'<path d="M{x - 5},{y + r} l5,9 l5,-9 Z" fill="{fill}" {O}/>')
    return (f'<path d="M{x},{y + r + 6} Q{x + 10},{(y + hand[1]) / 2:g} {hand[0]},{hand[1]}" fill="none" stroke="#e8edf4" stroke-width="3"/>'
            f'<ellipse cx="{x}" cy="{y}" rx="{r * .86:g}" ry="{r}" fill="{fill}" {O}/><path d="M{x - 6},{y + r + 7} l6,-8 l6,8 Z" fill="{fill}" {O}/>'
            f'<ellipse cx="{x - r * .3:g}" cy="{y - r * .35:g}" rx="5" ry="9" fill="#fff" opacity=".6"/>')

def cloud(x,y,s=1):
    return (f'<g transform="translate({x},{y}) scale({s})" fill="#fff" stroke="{NAVY}" stroke-width="{SW/s:.2f}" stroke-linejoin="round">'
    '<path d="M-60,20 Q-78,20 -76,2 Q-74,-14 -54,-12 Q-52,-38 -22,-38 Q0,-52 24,-34 Q56,-38 62,-8 Q84,-4 80,14 Q78,22 64,20 Z"/></g>')

def backdrop(sky_top="#f0f6ee", horizon=700, snow=False, edge=True):
    """Sky, hills and ground. `edge=False` leaves the ground's far edge without an outline, so a thin line
    behind a subject cannot be read as a rail or fence."""
    global HILL1,HILL2,GROUND,GROUND2
    if snow: HILL1,HILL2,GROUND,GROUND2="#e6eef3","#dbe6ee",SNOW,"#e1ebf2"
    else: HILL1,HILL2,GROUND,GROUND2="#d6e8d1","#c6ddc0","#cfe3c9","#bcd6b4"
    g=f'<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{sky_top}"/><stop offset="1" stop-color="{MINT}"/></linearGradient>'
    g+=f'<linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{GROUND}"/><stop offset="1" stop-color="{GROUND2}"/></linearGradient>'
    g+=f'<linearGradient id="steel" x1="0" x2="1"><stop offset="0" stop-color="#a7b0bf"/><stop offset=".5" stop-color="#d9dfe8"/><stop offset="1" stop-color="#8c96a8"/></linearGradient>'
    g+=f'<pattern id="tape" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="40" height="40" fill="{YEL}"/><rect width="20" height="40" fill="{NAVY}"/></pattern></defs>'
    g+=f'<rect width="{W}" height="{H}" fill="url(#sky)"/>'
    g+=f'<path d="M0,{horizon-70} Q220,{horizon-130} 470,{horizon-70} T1000,{horizon-80} T1600,{horizon-60} L1600,{H} L0,{H} Z" fill="{HILL1}"/>'
    g+=f'<path d="M0,{horizon-30} Q300,{horizon-80} 640,{horizon-30} T1300,{horizon-40} T1600,{horizon-25} L1600,{H} L0,{H} Z" fill="{HILL2}"/>'
    g+=f'<path d="M0,{horizon} Q400,{horizon-26} 800,{horizon-2} T1600,{horizon-8} L1600,{H} L0,{H} Z" fill="url(#gr)"{f' stroke="{NAVY}" stroke-width="{SW}"' if edge else ''}/>'
    return g

def winter_sky(top):
    """A pale winter sky over the whole picture, `top` its colour overhead, fading to near white."""
    return (f'<defs><linearGradient id="winter" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{top}"/>'
            f'<stop offset="1" stop-color="#f1f5f8"/></linearGradient></defs><rect width="{W}" height="{H}" fill="url(#winter)"/>')

PANELS=[]  # every panel() call is recorded here, so the build can check the text

def panel(title_lines, bullets):
    """The text panel on the right. Sizes come from settings.py; wording is never shortened here."""
    px,pw=PANEL_X,PANEL_W
    th=len(title_lines)*TITLE_LINE; bh=len(bullets)*BULLET_LINE
    ph=40+th+30+22+bh+34
    py=(H-ph)/2-10
    PANELS.append({"title":list(title_lines),"bullets":list(bullets),"x":px,"y":py,"w":pw,"h":ph})
    g=[f'<rect x="{px}" y="{py}" width="{pw}" height="{ph}" fill="{CREAM}" stroke="{NAVY}" stroke-width="5"/>']
    y=py+40+58
    for t in title_lines:
        g.append(f'<text x="{px+40}" y="{y}" font-family="Poppins" font-weight="700" font-size="{TITLE_SIZE}" fill="{GREEN}">{t}</text>'); y+=TITLE_LINE
    y-=TITLE_LINE; y+=36
    g.append(f'<rect x="{px+40}" y="{y}" width="{pw-80}" height="4" fill="{NAVY}"/>'); y+=22
    for b in bullets:
        g.append(f'<rect x="{px+42}" y="{y+22}" width="26" height="26" fill="{RED}" stroke="{NAVY}" stroke-width="3"/>')
        g.append(f'<text x="{px+88}" y="{y+52}" font-family="Poppins" font-weight="600" font-size="{BULLET_SIZE}" fill="{NAVY}">{b}</text>'); y+=BULLET_LINE
    return "".join(g)

def car(x,y,body=BLUE,w=250,police=False,flip=False,suv=False,hatch=False):
    w=sc(w)
    k=w/250; sx=-k if flip else k
    ex=(x-246*k,x-6*k) if flip else (x+6*k,x+246*k)
    place("car",ex[0],y-(92 if suv else 84)*k,ex[1],y+11*k,size=240*k)
    o=f'stroke="{NAVY}" stroke-width="{SW/k:.2f}" stroke-linejoin="round"'
    top=-92 if suv else -84
    g=[f'<g transform="translate({x},{y}) scale({sx},{k})">']
    g.append('<ellipse cx="125" cy="2" rx="130" ry="9" fill="#000" opacity=".16"/>')
    roof=f'M34,-48 L50,{top+22} Q58,{top} 84,{top} L {170 if suv else 160},{top} Q{190 if suv else 182},{top+2} 200,-48 Z'
    g.append(f'<path d="{roof}" fill="{body}" {o}/>')
    g.append(f'<path d="M58,-52 L66,{top+18} Q70,{top+8} 86,{top+8} L118,{top+8} L118,-52 Z" fill="{GLASS}" {o}/><path d="M126,-52 L126,{top+8} L {164 if suv else 156},{top+8} Q{176 if suv else 170},{top+10} 184,-52 Z" fill="{GLASS}" {o}/>')
    g.append(f'<path d="M6,-14 L6,-40 Q6,-52 20,-52 L232,-52 Q246,-52 246,-38 L246,-14 Q246,-8 238,-8 L14,-8 Q6,-8 6,-14 Z" fill="{body}" {o}/>')
    if police:
        g.append(f'<path d="M6,-14 L6,-30 L246,-30 L246,-14 Q246,-8 238,-8 L14,-8 Q6,-8 6,-14 Z" fill="{NAVY}" opacity=".95"/>')
        g.append(f'<rect x="78" y="{top-12}" width="42" height="12" rx="3" fill="{RED}" {o}/><rect x="120" y="{top-12}" width="42" height="12" rx="3" fill="{BLUE}" {o}/>')
    g.append(f'<rect x="120" y="-50" width="3" height="40" fill="{NAVY}" opacity=".5"/><rect x="104" y="-40" width="12" height="4" rx="2" fill="{NAVY}" opacity=".6"/><rect x="132" y="-40" width="12" height="4" rx="2" fill="{NAVY}" opacity=".6"/>')
    g.append(f'<rect x="236" y="-40" width="10" height="9" rx="3" fill="#ffe89a" {o}/><rect x="6" y="-40" width="8" height="9" rx="3" fill="#e0603f" {o}/>')
    if hatch:  # the rear hatch swung up on a hinge at the back of the roof, clear of the cargo bay it uncovers behind the rear seat
        bt=top+10   # the bay's ceiling, 30 units above its floor
        hx,hy=10,bt-3
        g.append(f'<rect data-part="cargo-bay" x="8" y="{bt}" width="48" height="{-50-bt}" fill="#2b3040" {o}/>')
        g.append(f'<rect x="6" y="{bt-6}" width="46" height="6" rx="2" fill="{body}" {o}/>')
        g.append(f'<g data-part="hatch-door" transform="translate({hx},{hy}) rotate(-103)"><path d="M0,-5 L60,-9 L60,9 L0,6 Z" fill="{body}" {o}/><path d="M8,-3 L52,-5.5 L52,4.5 L8,3 Z" fill="{GLASS}" {o}/></g>')
        g.append(f'<circle cx="{hx}" cy="{hy}" r="4.5" fill="{SILVER}" {o}/>')
    for cx in (58,196):
        g.append(f'<circle cx="{cx}" cy="-16" r="27" fill="#1a2033" {o}/><circle cx="{cx}" cy="-16" r="13" fill="{SILVER}" {o}/><circle cx="{cx}" cy="-16" r="4" fill="{NAVY}"/>')
    g.append('</g>'); return "".join(g)

def dog(x,y,s=1,flip=False):
    s=sc(s)
    sx=-s if flip else s; o=f'stroke="{NAVY}" stroke-width="{SW/s:.2f}" stroke-linejoin="round"'
    return (f'<g transform="translate({x},{y}) scale({sx},{s})"><ellipse cx="0" cy="1" rx="46" ry="6" fill="#000" opacity=".12"/>'
    f'<rect x="-30" y="-30" width="9" height="30" rx="4" fill="#b9874f" {o}/><rect x="14" y="-30" width="9" height="30" rx="4" fill="#b9874f" {o}/>'
    f'<ellipse cx="-4" cy="-46" rx="36" ry="19" fill="#d9a769" {o}/><path d="M28,-62 L56,-70 Q68,-68 70,-56 Q68,-46 56,-48 L34,-40 Z" fill="#d9a769" {o}/>'
    f'<path d="M30,-66 L36,-84 L46,-68 Z" fill="#a8763f" {o}/><circle cx="58" cy="-62" r="3" fill="{NAVY}"/><path d="M-38,-52 Q-56,-66 -50,-82" fill="none" stroke="#d9a769" stroke-width="9" stroke-linecap="round"/></g>')


def head(x,y,lit):
    o=f'stroke="{NAVY}" stroke-width="{SW}" stroke-linejoin="round"'
    g=f'<g><rect x="{x-6}" y="{y-34}" width="12" height="34" fill="{NAVY}"/><rect x="{x-52}" y="{y}" width="104" height="204" rx="10" fill="{YEL}" {o}/><rect x="{x-38}" y="{y+10}" width="76" height="184" rx="8" fill="#232c45" {o}/>'
    cols={"r":"#e24a33","y":"#f2b632","g":"#3fae5a"}
    for i,k in enumerate("ryg"):
        on=(k==lit); fill=cols[k] if on else "#3b4466"
        g+=f'<circle cx="{x}" cy="{y+50+i*58}" r="22" fill="{fill}" stroke="#0f1526" stroke-width="2.5"/>'
        if on: g+=f'<circle cx="{x}" cy="{y+50+i*58}" r="32" fill="{fill}" opacity=".22"/>'
    return g+'</g>'

def grass(extra=""):
    return (f'<defs><linearGradient id="lawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7e8d1"/><stop offset="1" stop-color="#c3dbbb"/></linearGradient>'
            f'<linearGradient id="steel" x1="0" x2="1"><stop offset="0" stop-color="#a7b0bf"/><stop offset=".5" stop-color="#d9dfe8"/><stop offset="1" stop-color="#8c96a8"/></linearGradient>'
            f'<pattern id="tape" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="40" height="40" fill="{YEL}"/><rect width="20" height="40" fill="{NAVY}"/></pattern></defs>'
            f'<rect width="{W}" height="{H}" fill="url(#lawn)"/>')

def cart(x,y,color,lid,s=1,recycle=False):
    s=sc(s)
    place("cart",x-60*s,y-204*s,x+60*s,y+18*s,size=210*s)
    o=f'stroke="{NAVY}" stroke-width="{SW/s:.2f}" stroke-linejoin="round"'
    g=f'<g transform="translate({x},{y}) scale({s})"><ellipse cx="0" cy="4" rx="70" ry="9" fill="#000" opacity=".14"/>'
    g+=f'<path d="M-52,-170 L52,-170 L44,-10 L-44,-10 Z" fill="{color}" {o}/><path d="M-52,-170 L-30,-170 L-24,-10 L-44,-10 Z" fill="#fff" opacity=".12"/>'
    g+=f'<rect x="-60" y="-188" width="120" height="22" rx="6" fill="{lid}" {o}/><rect x="-24" y="-204" width="48" height="16" rx="5" fill="{lid}" {o}/>'
    g+=f'<circle cx="-36" cy="-6" r="12" fill="#1a2033" {o}/><circle cx="36" cy="-6" r="12" fill="#1a2033" {o}/>'
    if recycle: g+=f'<path d="M0,-130 L20,-96 L-20,-96 Z" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>'
    return g+'</g>'

def tape(x1,y1,x2,y2,sag=14):
    mx=(x1+x2)/2; my=(y1+y2)/2+sag
    return f'<path d="M{x1},{y1} Q{mx},{my} {x2},{y2} L{x2},{y2+24} Q{mx},{my+24} {x1},{y1+24} Z" fill="url(#tape)" stroke="{NAVY}" stroke-width="{SW}" stroke-linejoin="round"/>'


def bike(x,y,s=1,flip=False,shirt=RED,helmet=YEL,skin=SKIN_DARK):
    s=sc(s)
    """A cyclist seen from the side, standing on the ground at (x, y), facing right unless flipped."""
    place("bike",x-72*s,y-160*s,x+72*s,y+4*s,size=144*s)
    o=f'stroke="{NAVY}" stroke-linejoin="round" stroke-linecap="round"'
    sx=-s if flip else s
    g=[f'<g transform="translate({x},{y}) scale({sx},{s})"><ellipse cx="0" cy="2" rx="62" ry="7" fill="#000" opacity=".14"/>']
    for cx in (-42,42):
        g.append(f'<circle cx="{cx}" cy="-30" r="30" fill="none" {o} stroke-width="{5:.2f}"/><circle cx="{cx}" cy="-30" r="3" fill="{NAVY}"/>')
    g.append(f'<path d="M-42,-30 L-8,-30 L8,-72 L-18,-72 Z M-8,-30 L8,-72 M8,-72 L42,-30 M8,-72 L16,-84" fill="none" {o} stroke-width="4.5"/>')
    g.append(f'<path d="M-20,-72 L-30,-72" {o} stroke-width="6"/>')
    g.append(f'<path d="M-14,-76 L2,-120 L16,-88" fill="none" stroke="{shirt}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>')
    g.append(f'<path d="M-14,-76 L0,-48 L-8,-30" fill="none" stroke="{JEANS}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>')
    g.append(f'<path d="M6,-112 L22,-92" stroke="{shirt}" stroke-width="8" stroke-linecap="round"/><circle cx="24" cy="-90" r="5" fill="{skin}"/>')
    g.append(f'<circle cx="8" cy="-134" r="13" fill="{skin}" {o} stroke-width="3"/><path d="M-5,-136 Q8,-156 22,-136 Z" fill="{helmet}" {o} stroke-width="3"/>')
    g.append('</g>')
    return "".join(g)

def calendar_page(x,y,month,day,w=230,h=250):
    """A wall-calendar page with its top-left corner at (x, y): the label centred on a red header band,
    the day large and centred in the white area below it, with even clear space all round."""
    place("calendar",x,y,x+w,y+h)
    hb=round(.26*w); free=(x,y+hb,x+w,y+h)
    ink=lambda s,sz: measure.ink_box(s,sz)
    unit=ink(day,100)  # size the day so its ink fills .5 of the white area's height, or .72 of its width
    size=min(.5*(h-hb)/(unit[3]-unit[1]), .72*w/(unit[2]-unit[0]))*100
    label=min(.148*w, .62*hb/((ink(month,100)[3]-ink(month,100)[1])/100))
    return (f'<g><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="#fff" stroke="{NAVY}" stroke-width="{SW}"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="{hb}" rx="12" fill="{RED}" stroke="{NAVY}" stroke-width="{SW}"/>'
            +text_in(month,(x,y,x+w,y+hb),label,fill="#fff")
            +text_in(day,free,size)
            +f'<circle cx="{x+w*.226:.0f}" cy="{y+2}" r="9" fill="{NAVY}"/><circle cx="{x+w*.774:.0f}" cy="{y+2}" r="9" fill="{NAVY}"/></g>')

def roast_turkey(x,y,s=1,full=False):
    """A roast turkey on its platter, the platter's centre at (x, y). `full` draws the whole bird from its
    side, with its drumstick, wing and a bed of greens; without it, the small plain one of earlier pictures."""
    if full:
        o=f'stroke="{NAVY}" stroke-width="{SW/s:.2f}" stroke-linejoin="round" stroke-linecap="round"'
        g=f'<g transform="translate({x:g},{y:g}) scale({s:g})"><ellipse cx="0" cy="6" rx="128" ry="24" fill="#fff" {o}/>'
        g+="".join(f'<circle cx="{cx}" cy="{cy}" r="13" fill="{TREE_DARK}" {o}/>' for cx,cy in ((-94,-2),(-76,8),(-52,13),(-26,15),(0,16),(28,15),(54,13),(78,7),(95,-3)))
        g+=f'<path d="M-88,-8 Q-96,-52 -48,-76 Q6,-98 52,-70 Q86,-48 84,-8 Q40,12 -8,10 Q-60,10 -88,-8 Z" fill="{ROAST}" {o}/>'
        g+='<path d="M-66,-44 Q-34,-76 22,-72 Q-14,-60 -34,-36 Q-48,-24 -66,-44 Z" fill="#e6a24e" opacity=".9"/>'
        g+=f'<path d="M-46,-14 Q-34,-40 -4,-32 Q8,-20 -8,-10 Q-26,0 -46,-14 Z" fill="{COPPER}" {o}/>'
        g+=outlined("M88,-46 L112,-60",CREAM,10)+f'<circle cx="114" cy="-64" r="7" fill="#f5ede1" {o}/><circle cx="118" cy="-55" r="7" fill="#f5ede1" {o}/>'
        return g+f'<path d="M28,-6 Q16,-44 50,-52 Q78,-56 96,-50 Q100,-42 88,-32 Q70,2 28,-6 Z" fill="#d98a3c" {o}/></g>'
    s=f"{s:g}".removeprefix("0")
    return (f'<g transform="translate({x},{y}) scale({s})"><ellipse cx="0" cy="6" rx="110" ry="16" fill="#fff" stroke="{NAVY}" stroke-width="{SW}"/>'
            f'<ellipse cx="0" cy="-14" rx="76" ry="38" fill="#c9843c" stroke="{NAVY}" stroke-width="{SW}"/><ellipse cx="-20" cy="-26" rx="40" ry="16" fill="#e0a257" opacity=".8"/>'
            f'<rect x="-100" y="-28" width="30" height="14" rx="7" fill="#e0a257" stroke="{NAVY}" stroke-width="3" transform="rotate(-20 -85 -21)"/>'
            f'<rect x="70" y="-28" width="30" height="14" rx="7" fill="#e0a257" stroke="{NAVY}" stroke-width="3" transform="rotate(20 85 -21)"/></g>')
