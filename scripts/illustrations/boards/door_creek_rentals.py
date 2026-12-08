"""The Door Creek winter rental board for the winter post: one card per rental item (skates, the ski set,
the ski permit) with its prices, and the staffed hours, from the City's skating and skiing pages as read on
2026-12-08. A board, not a scene: it holds no drawn place, so it is built on its own, not by build.py.
Run: python3 scripts/illustrations/boards/door_creek_rentals.py OUT.svg (or - for standard output)"""
import sys
NAVY="#1f2a44"; CREAM="#f5ede1"; GREEN="#2f7a3f"; RED="#d9532f"; BLUE="#4f8fc0"; YEL="#f2b632"; TAN="#d9b27c"; ICE="#dcecf4"; WHITE="#ffffff"
W,H=1200,1640
O=f'stroke="{NAVY}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"'
def T(x,y,s,txt,w=700,fill=NAVY,anchor="start"):
    return f'<text x="{x}" y="{y}" font-family="Poppins" font-weight="{w}" font-size="{s}" fill="{fill}" text-anchor="{anchor}">{txt}</text>'
def skate(cx,cy):
    # a rental hockey-style skate: boot, tongue, laces, blade holder and steel blade
    g=[f'<g transform="translate({cx-130},{cy-120})">']
    g.append(f'<path d="M40 20 L120 20 L128 120 Q190 128 228 150 Q246 162 240 190 L30 190 Q22 150 30 110 Z" fill="{BLUE}" {O}/>')
    g.append(f'<path d="M110 20 L150 6 L160 60 L124 70 Z" fill="{NAVY}" {O}/>')
    for i in range(4): g.append(f'<line x1="{70+i*4}" y1="{46+i*22}" x2="{118+i*3}" y2="{46+i*22}" stroke="{WHITE}" stroke-width="7" stroke-linecap="round"/>')
    g.append(f'<rect x="30" y="182" width="212" height="22" rx="8" fill="{NAVY}"/>')
    g.append(f'<path d="M48 204 L60 236 M220 204 L208 236" {O} fill="none"/>')
    g.append(f'<path d="M14 236 L254 236 Q266 236 262 226" fill="none" stroke="#9aa7b6" stroke-width="12" stroke-linecap="round"/>')
    g.append('</g>'); return "".join(g)
def skis(cx,cy):
    g=[f'<g transform="translate({cx-150},{cy-130})">']
    # two skis, upright, with curled tips
    for x,c in ((70,RED),(120,RED)):
        g.append(f'<path d="M{x} 260 L{x} 40 Q{x} 8 {x+16} 4 L{x+28} 4 Q{x+30} 20 {x+28} 40 L{x+28} 260 Z" fill="{c}" {O}/>')
        g.append(f'<rect x="{x+4}" y="150" width="20" height="26" fill="{NAVY}"/>')
    # two poles with baskets and grips
    for x in (30,200):
        g.append(f'<line x1="{x}" y1="20" x2="{x}" y2="262" stroke="{NAVY}" stroke-width="8" stroke-linecap="round"/>')
        g.append(f'<rect x="{x-11}" y="14" width="22" height="46" rx="8" fill="{NAVY}"/>')
        g.append(f'<ellipse cx="{x}" cy="236" rx="22" ry="7" fill="{YEL}" {O}/>')
    # a ski boot beside them
    g.append(f'<path d="M222 150 L252 150 L255 182 Q276 186 278 200 L216 200 L218 176 Z" fill="{NAVY}" {O}/>')
    g.append('</g>'); return "".join(g)
def permit(cx,cy):
    g=[f'<g transform="translate({cx-140},{cy-90})">']
    g.append(f'<path d="M0 20 Q0 0 20 0 L260 0 Q280 0 280 20 L280 66 Q262 90 280 114 L280 160 Q280 180 260 180 L20 180 Q0 180 0 160 L0 114 Q18 90 0 66 Z" fill="{YEL}" {O}/>')
    g.append(f'<line x1="200" y1="14" x2="200" y2="166" stroke="{NAVY}" stroke-width="4" stroke-dasharray="10 9"/>')
    # a small skier mark on the permit
    g.append(f'<circle cx="92" cy="52" r="14" fill="{NAVY}"/>')
    g.append(f'<path d="M92 66 L84 108 L64 132 M84 108 L110 126 M88 82 L118 74 M88 82 L62 92" fill="none" stroke="#1f2a44" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>')
    g.append(f'<line x1="40" y1="150" x2="160" y2="128" stroke="{NAVY}" stroke-width="7" stroke-linecap="round"/>')
    g.append(T(240,104,30,"2027",700,NAVY,"middle").replace('<text','<text transform="rotate(-90 240 96)"'))
    g.append('</g>'); return "".join(g)

def card(y,h,icon,title,sub,rows):
    g=[f'<rect x="60" y="{y}" width="{W-120}" height="{h}" rx="26" fill="{WHITE}" stroke="{NAVY}" stroke-width="5"/>']
    g.append(f'<path d="M86 {y} L390 {y} L390 {y+h} L86 {y+h} Q60 {y+h} 60 {y+h-26} L60 {y+26} Q60 {y} 86 {y} Z" fill="{ICE}" stroke="{NAVY}" stroke-width="5"/>')
    g.append(f'<line x1="390" y1="{y}" x2="390" y2="{y+h}" stroke="{NAVY}" stroke-width="5"/>')
    g.append(icon(225,y+h/2))
    tx=430
    g.append(T(tx,y+78,50,title,700,GREEN))
    yy=y+78
    if sub:
        yy+=46; g.append(T(tx,yy,30,sub,500,NAVY))
    yy+=26
    for label,price in rows:
        yy+=64
        g.append(T(tx,yy,40,label,600,NAVY))
        g.append(T(W-100,yy,46,price,700,RED,"end"))
        g.append(f'<line x1="{tx}" y1="{yy+20}" x2="{W-100}" y2="{yy+20}" stroke="#d8cfc0" stroke-width="3"/>')
    return "".join(g)

s=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
   f'<rect width="{W}" height="{H}" fill="{CREAM}"/>',
   T(60,110,68,"Rentals at Door Creek",700,GREEN),
   T(60,170,38,"At the pavilion, as early as Sat., Dec. 19",600,NAVY),
   f'<rect x="60" y="200" width="{W-120}" height="5" fill="{NAVY}"/>']
s.append(card(240,410,skate,"Ice skates","Price for the first hour",[("Adult","$7"),("Youth, 15 and under","$4"),("Each extra hour","$2")]))
s.append(card(690,410,skis,"Ski set","Skis, boots, poles and a day permit",[("Adult","$9"),("Youth, 15 and under","$5"),("Each extra hour","$5")]))
s.append(card(1140,340,permit,"Own skis? Ski permit","Needed from age 16 on the groomed trails",[("Day","$13"),("Year, Dane County","$30")]))
# hours ribbon
y=1516
s.append(f'<rect x="60" y="{y}" width="{W-120}" height="100" rx="22" fill="{NAVY}"/>')
s.append(T(W/2,y+46,31,"Staffed Wed. to Fri. 4 to 8 p.m. · Sat. noon to 8 · Sun. noon to 6",600,WHITE,"middle"))
s.append(T(W/2,y+84,28,"Only when the rink or trails are listed as open",500,"#c9d6e6","middle"))
s.append('</svg>')
out="\n".join(s)
if sys.argv[1]=='-': sys.stdout.write(out)
else: open(sys.argv[1],'w').write(out)
