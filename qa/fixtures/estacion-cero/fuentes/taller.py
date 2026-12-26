"""Originales vectoriales de Estación Cero. Python 3, rsvg-convert y FFmpeg con VP8."""
import math, random, re, subprocess, wave, struct
from pathlib import Path
from math import sin, cos, pi

root = Path(__file__).resolve().parents[1] / 'assets'
for d in ['images', 'video', 'audio']:
    (root/d).mkdir(parents=True, exist_ok=True)
K='#09172e'; B='#23405b'; L='#6588a2'; W='#fff1cb'; Y='#ffc15a'
R='#ef6542'; C='#62e5dd'; G='#aee65f'; D='#295f52'
rng=random.Random(741)
def path(d,f='none',s=K,w=5):
    return f'<path d="{d}" fill="{f}" stroke="{s}" stroke-width="{w}"/>'
def circ(x,y,r,f,s='none',w=1):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{f}" stroke="{s}" stroke-width="{w}"/>'
def rect(x,y,w,h,f,s='none',sw=1,r=0):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{f}" stroke="{s}" stroke-width="{sw}"/>'
def group(shape,transform='',opacity=1):
    return f'<g opacity="{opacity}" transform="{transform}">{shape}</g>'
def radial(shape,n):
    return ''.join(group(shape,f'rotate({360*i/n:.2f})') for i in range(n))
defs='''<defs>
<linearGradient id="sky" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#08122c"/><stop offset=".48" stop-color="#243357"/><stop offset="1" stop-color="#12607b"/></linearGradient>
<linearGradient id="ocean" x1="0" y1=".1" x2=".5" y2=".6"><stop stop-color="#74f6e2"/><stop offset=".19" stop-color="#208db1"/><stop offset=".5" stop-color="#244677"/><stop offset="1" stop-color="#0c1937"/></linearGradient>
<radialGradient id="glow"><stop stop-color="#fff5c3"/><stop offset=".08" stop-color="#ffbf58" stop-opacity=".85"/><stop offset=".3" stop-color="#ee8057" stop-opacity=".4"/><stop offset="1" stop-color="#d85153" stop-opacity="0"/></radialGradient>
<radialGradient id="mist"><stop stop-color="#a8fff3" stop-opacity=".68"/><stop offset="1" stop-color="#56b5ce" stop-opacity="0"/></radialGradient>
<pattern id="dots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2" fill="#111933" opacity=".4"/></pattern>
<pattern id="etch" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8L8 0" stroke="#152445" stroke-width="1"/></pattern>
</defs>'''
def svg(art):
    return '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600" viewBox="0 0 1200 600" stroke-linejoin="round" stroke-linecap="round">'+defs+art+'</svg>'
def save(name,art):
    (root/'images'/f'{name}.svg').write_text(svg(art)+'\n')
def plates(name,art,paper=False):
    save(name,art)
    def remap(a,palette,base):
        return re.sub(r'#[\da-fA-F]{6}|url\(#[a-z]+\)',lambda m:palette.get(m[0],base),a)
    ink=remap(art,{K:'#111111',B:'#262626',L:'url(#etch)',D:'url(#dots)',R:'url(#etch)',Y:'url(#dots)','url(#sky)':'#171717','url(#dots)':'url(#dots)','url(#ocean)':'url(#etch)','url(#glow)':'none','url(#mist)':'none'},'#fdfbf4')
    save(name+'-tinta',ink)
    line=remap(art,{K:'#365585',B:'#89add2',L:'#c6dedb','url(#dots)':'url(#etch)','url(#glow)':'none','url(#mist)':'none'},'#faf4df')
    line=re.sub('stroke-width="([0-9.]+)"',lambda m:f'stroke-width="{float(m[1])*.52:.1f}"',line)
    guides=''.join(path(f'M{x} 0v600 M0 {x}h1200','none','#7297b4',1) for x in range(0,1200,60))
    guides+=path('M0 600L1200 0M600 0V600M0 300H1200','none','#df704d',2)
    save(name+'-boceto', (rect(0,0,1200,600,'#faf4df') if paper else '')+group(line,'',.87)+group(line.replace('#faf4df','none'),'translate(4 -3)',.28)+group(guides,'',.32 if paper else .08))

def stars():
    a=rect(0,0,1200,600,'url(#sky)')+circ(810,366,530,'url(#mist)')
    for _ in range(350):
        x=rng.randrange(1200);y=rng.randrange(600);r=rng.choice([.8,1,1.5,2])
        a+=circ(x,y,r,rng.choice([W,C,L]))
    for x,y in [(96,310),(514,219),(1031,106),(572,60),(323,406),(1125,495)]:
        a+=group(path('M-16 0L-2 -2L0 -23L2 -2L16 0L2 2L0 23L-2 2Z',W,'none'),f'translate({x} {y})')
    return a
sky=stars()
planet=circ(422,1520,1250,'url(#ocean)',C,17)+circ(422,1520,1260,'none',W,5)
for _ in range(53):
    x=rng.randrange(-380,610);y=rng.randrange(310,570)
    planet+=group(path(f'M{x} {y} q130 -23 300 -16 l-156 10 54 1z',W,'none'),'',.48)
planet+=path('M-100 493Q450 193 1400 588V900H-100Z','url(#dots)','none')
planet=group(planet,'rotate(12 420 300) translate(0 100)')
sun=circ(283,325,260,'url(#glow)')+circ(283,325,44,W)+path('M10 325l270 -4 290 4 -290 4Z',Y,'none')
back=sky+planet+sun
plates('orbita',back,True)

def wheel():
    a=circ(0,0,226,B,K,9)+circ(0,0,183,K)+circ(0,0,176,'url(#sky)')
    a+=radial(rect(-16,-195,32,211,L,K,6)+rect(-10,-193,8,198,W)+rect(-21,-157,42,37,B,K,4)+rect(-18,-149,36,6,Y),8)
    a+=circ(0,0,202,'none',K,48)+circ(0,0,202,'none',W,36)
    a+=radial(rect(-16,-218,32,23,L)+rect(-16,-214,32,7,B)+rect(-11,-212,14,3,C)+rect(-2,-190,4,10,K),36)
    a+=radial(rect(-16,-236,32,56,R,K,4,6)+rect(-10,-227,22,10,W),8)
    a+=circ(0,0,63,L,K,8)+circ(0,0,46,W,K,4)+circ(0,0,28,B,K,5)+circ(0,0,15,C)
    return a
def array():
    a=rect(-42,-375,84,290,B,K,7)
    for i in range(12):
        a+=rect(-38,-370+23*i,76,19,'#436889',K,2)+rect(-35,-369+23*i,70,3,C)
    return a+rect(-3,-370,6,280,L)
station=group(array()+group(array(),'rotate(180)')+rect(-230,-9,500,18,L,K,4),'translate(806 315) rotate(58) scale(1.09)')
station+=group(wheel(),'translate(746 307) rotate(-23) scale(.73 1)')
station+=group(path('M-8 -43L123 -43L166 -18V18L123 43H-8Z',W)+rect(8,3,121,33,L)+rect(25,-46,24,90,R,K,4)+rect(96,-46,18,90,B,K,4)+circ(149,0,35,L,K,6)+circ(154,0,24,K)+circ(159,0,13,Y)+circ(159,0,64,'url(#glow)'),'translate(745 307) rotate(18)')
station+=path('M0 502L125 541L173 530L362 600H0Z',B)+path('M0 522L288 600H0Z',K)
plates('anillo',station)
save('portada',back+station)

# Inés, operadora de salvamento. Luces de la consola reflejadas en la visera.
cabin=sky+path('M0 0H1200V92H316L54 590H0Z',B)+path('M51 0H281L0 501V316Z',K)
cabin+=path('M0 368L512 557H1200V600H0Z',B)+path('M0 405L460 578H911V606H0Z',K)
for i in range(24):
    h=rng.randrange(13,93)
    cabin+=rect(120+i*17,361-h,9,h,C if i%7 else Y, K,2,4)
cabin+=path('M18 367H530','none',C,2)
for i in range(15):
    cabin+=rect(295+i*63,28,47,24,L,K,3,3)+rect(298+i*63,31,34,7,Y if i%4==0 else C)
plates('cabina',cabin,True)
pilot=path('M448 610Q461 505 603 461L866 382Q1087 432 1208 605Z',W,K,10)+path('M594 610L721 455 996 432 1200 590V610Z',L)
pilot+=path('M642 608L706 507 820 471 740 610Z',R)+path('M993 450Q1157 523 1160 622H931Z','url(#dots)','none')
pilot+=rect(890,122,189,308,B,K,10,52)+rect(991,137,102,197,R,K,8,28)
pilot+=circ(775,264,261,W,K,11)+circ(775,264,234,L,K,6)+circ(743,253,218,K)
pilot+=path('M542 306Q517 149 659 100Q755 96 853 201L830 361Q806 455 695 462Q591 424 542 306Z','#99544d')
pilot+=path('M549 299Q523 158 627 142C690 227 748 156 808 252L762 341Q702 378 727 444Q605 448 549 299Z','#f4ac73','none')
pilot+=path('M524 207Q542 35 742 50Q890 61 928 222L859 362 833 282Q745 266 719 180L732 220Q633 192 608 135L584 196 582 156Z',K)
pilot+=path('M598 260Q608 298 573 317L613 329','none',K,5)+path('M611 361Q631 353 665 358','none',K,5)
pilot+=path('M632 271Q671 231 729 262Q678 302 632 271Z',W,K,5)+circ(663,265,14,K)+circ(668,260,5,W)
pilot+=path('M620 244Q664 201 722 228L656 230Z',K)+path('M597 251L556 247 573 261Z',K)
pilot+=path('M677 313l7 -8m6 11l9 -12m4 8l8 -11','none',R,3)
pilot+=path('M482 258Q493 64 704 37L527 314Z',C,'none') .replace('fill=', 'opacity=".32" fill=')
pilot+=path('M553 167Q583 102 666 84M541 195L544 185','none',W,9)
pilot+=path('M560 411Q731 507 830 330L965 326 937 454Q775 604 560 458Z',W,K,9)+path('M589 464Q782 548 931 407L932 448Q764 584 589 464Z',L)
pilot+=circ(938,272,109,B,K,9)+circ(938,272,91,R,K,6)+circ(938,272,67,W,K,4)+circ(938,272,39,B,K,4)+circ(938,272,24,C)
pilot+=path('M908 341Q858 411 632 390','none',K,14)+rect(584,372,77,32,B,K,5,12)+rect(593,382,44,6,C)
plates('ines',pilot)

# Registro de vuelo. La misma cápsula y su marca triangular reaparecen en el hangar.
pod=rect(-112,-158,224,316,W,K,8,66)+rect(-98,-116,196,217,L,K,4,36)
pod+=rect(-123,-106,246,33,R,K,5,8)+rect(-123,85,246,33,R,K,5,8)
pod+=circ(0,0,84,B,K,6)+circ(0,0,62,K,C,5)+circ(0,0,49,'url(#mist)')
pod+=path('M0 -31L32 20H-32Z',Y,K,4)+rect(-43,-172,86,24,B,K,4,8)
pod+=circ(0,-178,16,R,K,4)+circ(0,-178,13,Y)+circ(0,-178,82,'url(#glow)')
for sign in [-1,1]:
    pod+=rect(sign*112-13,-67,26,145,L,K,4,8)
field=sky+group(planet,'translate(0 63)')+path('M12 456Q670 450 1167 157','none',C,2)
field+=group(''.join(rect(33+i*25,33,3,23 if i%4==0 else 10,C) for i in range(46)),'',.6)
for x in [80,1090]:
    field+=path(f'M{x} 160v270','none',C,3)
    for i in range(12): field+=rect(x,160+i*24,16 if i%3 else 32,2,C)
def frame(t):
    x=220+755*t
    y=423-169*t*t-26*t
    k=.52+.33*t
    return field+group(pod,f'translate({x} {y}) rotate({-68+121*t}) scale({k})')
save('registro',frame(.53))

# Mirilla con junta de esclusa, cristal azul y dos cotiledones.
def hatch():
    a=rect(0,0,1200,600,B)+path('M0 0H1200L961 83H285Z',L)
    for x in (43,965):
        a+=rect(x,74,199,449,K,L,6,12)
        for i in range(12):
            a+=rect(x+15,101+31*i,171,17,B)+rect(x+15,103+31*i,133,4,C if i%4 else Y)
    collar=circ(0,0,277,L,K,12)+circ(0,0,248,B,K,6)+circ(0,0,229,W,K,4)
    collar+=radial(rect(-14,-267,28,21,K,K,3,4)+rect(-8,-262,16,5,W),32)
    collar+=radial(rect(-29,-278,58,66,R,K,5,9)+path('M0 -219L17 -254H-17Z',W,K,3),4)
    collar+=circ(0,0,198,K,C,5)+circ(0,0,186,'url(#mist)')
    return a+group(collar,'translate(600 314)')
sprout=path('M-108 115Q-31 50 91 103L78 132Q8 155 -108 115Z','#9f5444',K,6)
sprout+=path('M-9 95Q30 29 -15 -67','none',K,16)+path('M-9 95Q30 29 -15 -67','none',G,9)
sprout+=path('M4 10Q-111 34 -124 -80Q-44 -99 4 10Z',G,K,7)
sprout+=path('M-1 8Q-92 14 -124 -80Z',D,'none')
sprout+=path('M-7 -40Q-12 -144 121 -122Q111 -30 -7 -40Z',G,K,7)
sprout+=path('M-7 -40Q83 -22 121 -122Z',D,'none')+path('M-12 -36L74 -96M-6 2L-81 -55','none',W,4)
sprout+=circ(71,-59,10,C,K,2)+circ(73,-61,4,W)
glass=path('M-155 -43Q-137 -111 -65 -143M-161 -21l-1 7','none',W,9)
save('brote',hatch()+group(sprout+glass,'translate(600 318)'))
ice=circ(0,0,193,L)+circ(0,0,191,'url(#mist)')+circ(0,0,192,'url(#dots)')
for i in range(154):
    r=rng.randrange(12,172)
    snow=path('M0 0l11 -14 -3 24 -41 -5Z',rng.choice([W,C,L]),'none')
    ice+=group(snow,f'rotate({rng.randrange(360)}) translate({r} 0)',rng.choice([.2,.35,.5]))
ice+=radial(path('M0 -191l14 46 -11 -4 15 38 -34 -64 9 2Z',W,'none'),18)
save('hielo',hatch()+group(ice+glass,'translate(600 314)'))

# Botón térmico. La luz cálida solo aparece al pulsar.
console=group(hatch()+group(sprout+glass,'translate(600 318)'),'translate(222 -12)')
console+=path('M0 0H490L632 248V600H0Z',B,K,12)+path('M0 0H430L518 163H0Z',K)
console+=rect(68,184,454,364,L,K,8,32)+rect(88,204,413,324,B,K,6,24)
dial=circ(0,0,136,K,W,4)+circ(0,0,114,R,K,6)+circ(0,0,50,Y,K,6)
dial+=radial(path('M0 -97L-12 -62H12Z',W,K,3),12)
console+=group(dial,'translate(295 360)')
plates('caldera',console,True)
save('calor',circ(822,302,540,'url(#glow)')+circ(295,360,232,'url(#glow)')+circ(295,360,111,'none',Y,9))

# Huerto orbital. Ramas fractales y frutos dibujados a distintas escalas.
garden=back+group(wheel(),'translate(195 373) scale(.31) rotate(-17)')
garden+=path('M0 563Q600 653 1200 469V600H0Z',D)
garden+=path('M-20 440Q151 -68 601 -52Q1036 -65 1218 449M320 624Q242 355 488 -30M1096 601Q1033 112 672 -42','none',K,28)
garden+=path('M-20 440Q151 -68 601 -52Q1036 -65 1218 449M320 624Q242 355 488 -30','none',L,7)
plates('invernadero',garden,True)
apple=path('M0 -28C55 -65 67 15 23 48L1 44C-42 73 -82 -61 0 -28Z',R,K,5)
apple+=path('M-1 -22Q-3 -47 -20 -59','none',K,7)+path('M-3 -35Q7 -68 42 -64Q30 -31 -3 -35Z',G,K,4)+path('M-31 -5Q-30 -18 -19 -20','none',W,6)
leaf=path('M0 0Q-7 -49 63 -58Q60 2 0 0Z',G,K,3)+path('M0 0L63 -58Q55 -2 0 0Z',D,'none')
tree=path('M605 600Q783 468 765 286Q674 237 517 257Q578 215 732 222L620 47Q799 217 819 312Q888 280 946 60L930 245Q1052 183 1164 207Q915 267 882 419Q847 518 961 600Z','#924538',K,10)
tree+=path('M688 600Q819 515 803 315Q667 221 535 251Q675 207 833 291L955 215Q779 448 901 600Z',K,'none')
for center in [(606,104),(834,53),(973,119),(1114,109),(454,232),(1086,243)]:
    x,y=center
    for _ in range(37):
        tree+=group(leaf,f'translate({x+rng.randrange(-108,108)} {y+rng.randrange(-70,70)}) rotate({rng.randrange(360)}) scale({rng.uniform(.65,1.42):.2f})')
for x,y,k in [(481,305,.71),(729,151,.84),(924,177,.65),(1025,289,1.24),(1145,133,.78)]:
    tree+=group(apple,f'translate({x} {y}) scale({k})')
for i in range(64):
    tree+=group(leaf,f'translate({rng.randrange(1200)} {rng.randrange(559,625)}) rotate({rng.randrange(-86,35)})')
plates('manzano',tree)

def audio(name,secs,notes):
    rate=24000
    with wave.open(str(root/'audio'/f'{name}.wav'),'wb') as out:
        out.setparams((1,2,rate,0,'NONE',''))
        pcm=bytearray()
        for i in range(int(rate*secs)):
            v=0
            for onset,freq,decay,gain in notes:
                t=i/rate-onset
                if t>=0:
                    a=2*pi*freq*t
                    env=(1-math.exp(-t*75))*math.exp(-decay*t) if decay else .78+.21*sin(2*pi*t/secs)
                    v+=gain*env*(sin(a)+.21*sin(2*a))
            pcm.extend(struct.pack('<h',int(v*23000)))
        out.writeframes(pcm)
audio('orbita',8,[(0,f,0,g) for f,g in [(73.5,.19),(110,.1),(147,.07),(220.25,.04),(293.625,.03)]])
audio('golpes',1.8,[(t,f,d,v) for t in (0,.42,.84) for f,d,v in [(238,9,.61),(674,14,.32),(1160,11,.16)]])
audio('deshielo',3.4,[(i*.2,f,2.1,.33) for i,f in enumerate((293.66,440,587.33,739.99,880))])
audio('cosecha',5,[(i*.45,f,1.58,.26) for i,f in enumerate((440,587.33,739.99,987.77,880,587.33))])

# Fotogramas independientes para que buscar un instante no requiera decodificar la toma completa.
cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate','16','-f','image2pipe','-c:v','png','-i','pipe:0','-an','-c:v','libvpx','-g','1','-deadline','good','-cpu-used','4','-threads','4','-crf','8','-b:v','5M','-pix_fmt','yuv420p',str(root/'video'/'registro.webm')]
with subprocess.Popen(cmd,stdin=subprocess.PIPE) as encoder:
    for i in range(48):
        png=subprocess.check_output(['rsvg-convert','-w','960'],input=svg(frame(i/47)).encode())
        encoder.stdin.write(png)
if encoder.returncode:
    raise SystemExit(encoder.returncode)
