"""Taller de Pulso. Ejecutar con Python 3, rsvg-convert y FFmpeg con libvpx."""
from pathlib import Path
from math import sin, cos, pi, exp
import wave, struct, subprocess

art=Path(__file__).resolve().parents[1]/'assets'
for d in ['audio','images','video']:
    (art/d).mkdir(parents=True,exist_ok=True)
K='#271c2c'; V='#65373d'; S='#9e5740'; O='#e88c38'; Y='#ffcf61'; W='#fff6cd'
D='#164455'; M='#398f8a'; C='#86efc2'; R='#ef3444'
def c(x,y,r,f,s=K,w=5):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{f}" stroke="{s}" stroke-width="{w}"/>'
def b(x,y,w,h,r,f,s=K,z=5):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{f}" stroke="{s}" stroke-width="{z}"/>'
def p(d,f='none',s=K,w=6):
    return f'<path d="{d}" fill="{f}" stroke="{s}" stroke-width="{w}"/>'
def g(a,x=0,y=0,r=0,k=1,opacity=1):
    return f'<g transform="translate({x} {y}) rotate({r:.3f}) scale({k:.4f})" opacity="{opacity:.3f}">{a}</g>'
def spin(a,n):
    return ''.join(g(a,r=360*i/n) for i in range(n))
defs='''<defs>
<linearGradient id="wood" x2="0" y2="1"><stop stop-color="#251b31"/><stop offset="1" stop-color="#a04d3b"/></linearGradient>
<linearGradient id="brass" x2=".42" y2="1"><stop stop-color="#fff5a9"/><stop offset=".46" stop-color="#fbb540"/><stop offset=".48" stop-color="#df7d2b"/><stop offset="1" stop-color="#8f4439"/></linearGradient>
<linearGradient id="blue" x2=".2" y2="1"><stop stop-color="#5ab5a0"/><stop offset=".65" stop-color="#1b5b69"/><stop offset="1" stop-color="#16334a"/></linearGradient>
<radialGradient id="light"><stop stop-color="#fff2b0"/><stop offset=".15" stop-color="#ffc84b" stop-opacity=".85"/><stop offset="1" stop-color="#ff7724" stop-opacity="0"/></radialGradient>
<pattern id="dots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.75" fill="#281526" opacity=".34"/></pattern>
</defs>'''
def svg(a,w=960,h=720):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" stroke-linecap="round" stroke-linejoin="round">'+defs+a+'</svg>'
def save(name,a,w=960,h=720):
    (art/'images'/f'{name}.svg').write_text(svg(a,w,h)+'\n')

def gear(f):
    tooth=b(-10,-98,20,26,3,f,K,4)
    a=spin(tooth,16)+c(0,0,81,f,K,6)+c(0,0,60,K)
    a+=spin(b(-6,-64,12,65,2,f,'none'),6)+c(0,0,22,f,K,4)+c(0,0,9,K)
    return a
def glint(x,y,k):
    return g(p('M0 -35L5 -6 21 0 5 5 0 35 -5 5 -21 0 -5 -5Z',W,'none'),x,y,0,k)

background=b(-10,-10,980,740,0,'url(#wood)')
for x in [20,300,610,901]:
    background+=b(x,0,42,720,3,V,K,7)+b(x+8,0,4,720,0,S,'none')
for x,y,k in [(30,221,1.8),(370,110,1.65),(450,538,2.2),(940,128,2.5),(239,598,1.12),(782,354,1.05)]:
    background+=g(gear(S),x,y,23,k,.75)
background+=b(0,0,960,720,0,'url(#dots)','none')+b(-20,636,1000,90,8,V,K,12)+b(-20,638,1000,17,5,O)
shine=c(0,0,170,'url(#light)','none')
def face(awake):
    a=b(-44,-224,88,64,17,O)+b(-9,-267,18,55,6,O)+c(0,-267,29,Y)
    for x in [-214,214]:
        a+=b(x-37,-71,74,148,19,'url(#brass)',K,8)+b(x-24,-45,48,100,8,V)
        for y in range(-28,53,20):
            a+=b(x-18,y,34,8,2,Y,K,3)
    a+=b(-213,-185,426,350,112,'url(#blue)',K,10)
    a+=p('M-191 -70Q-184 -156 -109 -164H86','none',C,7)
    a+=p('M-195 63Q-137 175 195 88Q181 161 89 163H-100Q-184 153 -195 63Z','url(#dots)','none')
    a+=b(-182,-97,364,203,89,'url(#brass)',K,8)+b(-165,-80,330,162,69,K,K)
    for x in (-81,81):
        a+=c(x,0,66,D,K,4)+c(x,0,56,K,M,2)
        if awake:
            a+=g(shine,x,0,0,.62)+c(x+9,-7,31,W,Y,3)+c(x+1,-9,15,K)+c(x+8,-18,6,W,'none')
        else:
            a+=p(f'M{x-33} 5q33 28 66 0','none',C,8)
        a+=c(x*1.72,110,11,Y,K,4)
    a+=p('M-35 132Q0 152 35 132' if awake else 'M-29 135H29','none',K,9)
    a+=c(0,-138,21,V,K,4)+c(0,-138,12,C if awake else R,K,2)
    if awake: a+=g(shine,0,-267,0,.78)
    return a

heart=p('M0 -96C-67 -188 -202 -98 -132 16Q-103 70 0 148Q112 65 139 5C197 -104 65 -183 0 -96Z','#a80d44',K,11)
heart+=p('M0 -96Q-82 -176 -143 -70L-84 -18 0 113 90 -18 144 -69Q95 -173 0 -96Z',R,'none')
heart+=p('M0 -96L-84 -18H90Z','#ff886b','none')+p('M-84 -18L0 113 -3 -17Z','#ff5253','none')
heart+=p('M-114 -69Q-93 -112 -57 -97','none',W,12)+glint(91,-68,.7)
def body(awake):
    a=b(-65,-135,130,143,23,S,K,8)
    for y in [-98,-58,-18]:
        a+=b(-70,y,140,21,6,O,K,4)
    for x in [-202,202]:
        a+=c(x,111,105,'url(#brass)',K,10)+c(x,111,79,D,K,8)+c(x,111,42,O,K,8)
    a+=b(-190,-15,380,295,75,'url(#blue)',K,10)+b(-168,4,336,243,57,'none',C,4)
    a+=c(0,103,103,'url(#brass)',K,9)+c(0,103,86,V,K,6)
    if awake: a+=g(heart,0,100,0,.46)+g(shine,0,103,0,.5)
    else: a+=g(gear(S),0,103,0,.8)
    return a
def intro(t):
    angle=-27*cos(5.5*pi*t)*(1-t)**1.4
    a=background+c(198,319,226,'url(#light)','none')
    a+=g(b(-9,-48,18,286,5,Y)+c(0,242,65,'url(#brass)',K,7)+c(0,242,44,'none',V,4)+c(0,242,18,W),198,176,angle)
    a+=g(body(False),622,484)+g(face(False),618,267,3+6*(1-cos(pi*t))/2)
    a+=g(gear(O),53,704,19+30*t,1.6)+g(gear(Y),935,704,-70*t,.85)
    return a
save('taller',intro(1))
save('portada',intro(.8))

# Relé con tres testigos. La corriente alterna cambia de lado en cada pulsación.
relay=b(-4,-4,968,728,0,'url(#blue)')
for x in (82,878):
    relay+=b(x-52,-10,104,749,16,V,K,10)+b(x-34,-10,68,749,11,'url(#brass)')
    for y in range(10,730,88):
        relay+=b(x-49,y,98,20,5,S,K,6)+b(x-40,y+3,75,5,0,Y,'none')
for x in (153,807):
    relay+=g(gear(O),x,406,0,1.45)
relay+=c(480,373,322,S,K,14)+c(480,373,301,'url(#brass)',K,6)
relay+=g(spin(b(-7,-289,14,30,3,V,K,3),48),480,373)
relay+=c(480,373,250,D,K,8)+c(480,373,222,K,M,3)
relay+=g(heart,480,368,0,1.26)
relay+=b(288,564,384,124,62,V,K,9)
for i,x in enumerate((351,480,609)):
    relay+=c(x,625,45,Y,K,6)+c(x,625,34,K,K,3)+c(x,625,22,D)
    save('luz'+str(i+1),c(x,625,88,'url(#light)','none')+c(x,625,27,W,C,5)+glint(x,625,.73))
save('rele',relay)
for x,name in [(153,'izquierda'),(807,'derecha')]:
    save(name,g(shine,x,406)+g(gear(Y),x,406,15,1.39)+c(x,406,15,W,Y,3))
save('encendido',g(shine,480,366,0,1.62)+glint(568,292,1.53)+glint(334,373,.92))

def bird(t):
    tail=p('M43 32L166 -14L134 18L160 23L67 69Z',Y,K,7)
    a=tail+p('M-68 1Q-33 -48 104 33Q66 112 -1 88Q-53 77 -68 1Z','url(#brass)',K,7)
    a+=p('M-66 -30L-145 -13L-64 6Z',O,K,6)+c(-54,-11,52,Y,K,7)+c(-72,-18,15,K)+c(-77,-22,5,W,'none')
    a+=p('M-81 29Q-57 43 -27 30L22 87Q-57 89 -81 29Z',R,'none')
    wing=p('M0 0Q35 -68 151 -86L130 -51 141 -52 112 -23 124 -21Q53 59 0 0Z',M,K,8)
    wing+=p('M17 1L110 -55M34 14L90 -17','none',C,6)
    a+=g(wing,7,23,-29+61*t)+c(7,23,19,O,K,6)+c(7,23,7,W,K,3)
    return a
def outro(t):
    a=background+g(body(True),292,497)+g(face(True),289,294,-6+4*t,.92)
    a+=p('M470 641Q615 674 693 504','none',K,100)+p('M470 641Q615 674 693 504','none',O,77)
    a+=g(b(-144,-18,288,74,32,'url(#blue)',K,8)+b(-95,-58,88,100,33,O,K,7),720,495,-9)
    a+=g(shine,730,335,0,1.54)+g(bird(t),715,360+9*t,-4+8*t,1.08)
    for x,y in [(605,206),(902,255),(853,146),(543,416)]:
        a+=glint(x,y,.58+.35*t)
    return a
save('despertar',outro(0))

def clip(name,draw,n):
    cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate','16','-f','image2pipe','-c:v','png','-i','pipe:0','-an','-c:v','libvpx','-g','4','-deadline','good','-cpu-used','4','-threads','4','-crf','9','-b:v','3M','-pix_fmt','yuv420p',str(art/'video'/(name+'.webm'))]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as encoder:
        for i in range(n):
            pixels=subprocess.check_output(['rsvg-convert','-w','768'],input=svg(draw(i/(n-1))).encode())
            encoder.stdin.write(pixels)
    if encoder.returncode:
        raise SystemExit(encoder.returncode)

for i in range(3):
    with wave.open(str(art/'audio'/f'latido{i+1}.wav'),'wb') as out:
        rate=24000
        out.setparams((1,2,rate,0,'NONE',''))
        pcm=bytearray()
        for j in range(rate*(2 if i==2 else 1)):
            t=j/rate
            v=0
            for offset,f in [(0,103),(.18,79)]:
                u=t-offset
                if u>=0:
                    v+=.68*sin(2*pi*f*u)*exp(-17*u)*(1-exp(-180*u))
            if i==2 and t>.34:
                u=t-.34
                v+=.3*sin(2*pi*(725*u+106*u*u+1.1*sin(19*u)))*exp(-2*u)*(1-exp(-45*u))
            pcm.extend(struct.pack('<h',int(31000*v)))
        out.writeframes(pcm)
clip('taller',intro,38)
clip('despertar',outro,15)
