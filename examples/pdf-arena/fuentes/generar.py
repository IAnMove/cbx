"""PDF Arena · El lector más lento. Sátira de ficción independiente.
Se construye con los WebP de assets/images. --audio regenera el foley del circuito.
"""
from pathlib import Path
import sys
LIBRO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(LIBRO.parents[1] / "scripts/taller"))
from arte import Comic, camara, img, suena, vineta, eq, fijar, R, P

if "--audio" in sys.argv:
    from sonidos import producir
    producir(LIBRO / "assets/audio")

T, A, B, BL, RO = "#1b1020", "#ffcb28", "#fffae9", "#038381", "#fc4128"
c = Comic(LIBRO, "org.cbx.pdf-arena", "PDF Arena · El lector más lento", "PDF Arena · The Slowest Reader",
    "El simcluster de X Tech España busca al lector más rápido del mundo. En la página 42 hay alguien que preferiría que fueras más despacio.",
    ["sátira","carreras","interactivo"], "stage","3:4",portada="assets/images/portada.webp",
    fuentes=("ComicNeue-Bold","Bangers"),estado={"ms":0,"inicio":0,"vuelta":False})

def voz(id_,es,en,caja,cola,quien="Rafa",paso=None,grito=False,si=None):
    return c.globo(id_,es,en,*caja,"shout" if grito else "speech",cola=cola,quien=quien,paso=paso,
                   tam=(10,34),fondo=B,borde=T,tinta=T,grosor=2.4,si=si)

def nota(id_,es,en,caja,paso=None,si=None):
    return c.globo(id_,es,en,*caja,"caption",fondo=A,borde=T,tinta=T,paso=paso,si=si,tam=(11,30),grosor=2)

def ruido(id_,es,en,caja,giro=-8,paso=None):
    return c.globo(id_,es,en,*caja,"sfx",fuente="bangers",borde=T,tinta=A,giro=giro,efecto="slam",
                   tam=(15,88),paso=paso)

def plano(n,nombre,*globos,cam=None,trans="fade",fx=None,vol=.68,paso=None,tacto=None,**kw):
    if cam: kw["camera"]=camara(*cam)
    if fx:
        kw["sfx"]=suena(fx,vol,paso=paso)
        kw["sfx"][0]["id"]="fx_"+nombre
    if tacto: kw["atmosphere"]={"haptics":tacto}
    return vineta(nombre,[img("papel_"+nombre,f"assets/images/{n:02}.webp")],globos,aspecto="3:2",transition=trans,**kw)

def rect(x,y,w,h):
    return {"shape":"rect","rect":dict(x=x,y=y,w=w,h=h)}

def hoja(id_,es,en,*v,tono="#86311c"):
    for i,p in enumerate(v):
        p["frame"]=rect(2,1.3+49.4*i if len(v)==2 else 26,96,48)
    c.pagina(id_,es,en,*v,plantilla="custom",fondo=T,ambiente={"ambilight":tono})

c.pagina("portada","El lector más lento","The slowest reader",
    vineta("cubierta",[img("cartel",c.m["metadata"]["coverAsset"],fit="contain")],
        aspecto="2:3",marco=rect(5.55,0,88.9,100),transition="fade"),plantilla="custom",fondo=T)

hoja("gran_via","Una ronda más","One more round",
    plano(1,"circuito",
        nota("fecha","Madrid. El simcluster de X Tech España lleva tres noches sin dormir.",
             "Madrid. The Spanish X tech crowd hasn't slept in three nights.",(2,3,61,23)),
        nota("tema","Alguien ha dicho «en mi máquina abre antes».",
             "Someone said “it opens faster on my machine”.",(42,76,56,21),1),cam=(50,53,1.42,5200)),
    plano(2,"cabina",
        voz("locutor","¡Bienvenidos a PDF Arena!","Welcome to PDF Arena!",(2,3,39,26),(52,56),grito=True),
        voz("reglas","Abrir, hacer zoom y saltar de página. ¡Gana el lector más rápido!",
             "Open, zoom, jump to a page. Fastest reader wins!",(2,62,54,34),(56,55),paso=1),fx="micro",vol=.43,trans="slide"))

hoja("parrilla","Los favoritos","The favourites",
    plano(3,"turbo",
        voz("cache","He pasado seis mil páginas en lo que tardas en decir «caché».",
             "I can turn six thousand pages before you can say “cache”.",(45,3,53,32),(32,30),"Turbo"),
        nota("motivo","Turbo. Ha reescrito el visor en Rust. Dos veces.",
             "Turbo. Rewrote his viewer in Rust. Twice.",(44,76,54,21),1),fx="motor",trans="slide"),
    plano(4,"lola",
        nota("coche","Lola viene con un CBX.","Lola brought a CBX.",(2,3,40,17)),
        voz("duda","¿Y tú por qué llevas copiloto?","Why have you got a co-driver?",(2,24,39,22),(1,55),"Turbo",1),
        voz("respuesta","Es el protagonista.","He's the main character.",(49,75,47,22),(64,45),"Lola",2),
        fx="reloj",vol=.47))

hoja("salida","Prueba de salto","Jump test",
    plano(5,"verde",ruido("vruum","¡BRRRAAAM!","VRRROOOM!",(44,3,53,28),-6),
          trans="shake",fx="salida",tacto=[42,30,62],vol=.83),
    plano(6,"aire",nota("tornados","Página 41. Una racha de 600 páginas por segundo.",
          "Page 41. A gust of 600 pages per second.",(50,67,48,29)),fx="torbellino",trans="slide"))
hoja("frenada","Fuera de margen","Out of bounds",
    plano(7,"espejo",voz("fox","¿Lola?","Lola?",(54,73,29,22),(86,53),"Pliegue"),cam=(63,40,1.43,3100)),
    plano(8,"corte",ruido("goma","¡ÑIIIIIC!","SCREEECH!",(2,30,44,32),-12),
          trans="shake",tacto=[57],fx="freno"))
hoja("record","La página 42","Page 42",
    plano(9,"filo",nota("pag","Página 42.","Page 42.",(3,3,29,16)),
          voz("quieto","Si pasas la hoja, me caigo.","If you turn the page, I fall.",(51,74,46,23),(59,49),"Pliegue",1),
          fx="cruje",cam=(54,48,1.55,4000),vol=.64),
    plano(10,"meta",voz("recordvoz","¡Récord mundial!","World record!",(53,4,43,22),(96,35),grito=True),
          nota("marca","Tiempo de salto de Turbo a la 43… 0,7 ms.",
               "Turbo’s jump time to page 43… 0.7 ms.",(32,79,66,18),1),trans="flash",fx="meta",vol=.53))

hoja("directo","La protesta","The protest",
    plano(11,"control",
        voz("orden","¿Cómo que Lola se ha parado?","What do you mean, Lola stopped?",(57,4,41,26),(46,42)),
        voz("protesta","¡Es un test! ¡Que se salte esa página!","It's a test! Tell her to skip that page!",(56,60,42,32),(45,45),paso=1),
        fx="telefono",vol=.36,trans="slide"),
    plano(12,"mano",
        voz("ayuda","Eh. Tú.","Hey. You.",(2,3,27,19),(48,42),"Lola"),
        voz("papel","Sí, tú. Dobla la página. Podemos hacer un puente.",
            "Yes, you. Fold the page. We can make a bridge.",(3,68,59,29),(53,44),"Lola",1)))
hoja("rueda","Rueda de prensa","Press conference",
    plano(15,"copa",
        voz("victoria","¡Me lo he leído enterito!","I read the whole thing!",(2,65,41,30),(38,42),"Turbo"),
        voz("pregunta","¿Y qué le pasa al zorro?","What happens to the fox?",(58,72,40,25),(72,48),paso=1),trans="slide"),
    plano(16,"sudor",voz("cual","¿Qué zorro?","What fox?",(3,36,32,28),(58,58),"Turbo",1),cam=(75,47,1.2,2800)))
hoja("tribuna","El turno del lector","The reader’s turn",
    plano(17,"publico",
        nota("silencio","De pronto, cuarenta mil personas tienen miedo de pasar página.",
            "Suddenly forty thousand people are scared to turn the page.",(2,2,61,24),si=eq("vuelta",False)),
        nota("repeticion","Esta vez nadie toca el ratón.","This time nobody touches the mouse.",(2,2,55,18),si=eq("vuelta")),
        cam=(52,59,1.22,4200)),
    vineta("prueba",[{"id":"puente","type":"widget","entry":"assets/widgets/puente/index.html",
        "poster":"assets/images/09.webp","params":{},"allowedStateKeys":["ms","inicio"]}],aspecto="3:2",sfx=suena("pliegue",.36)),tono="#174655")

for k,es,en in [
    ("page","PÁGINA 42","PAGE 42"),("wait","¡Aguanta, Pliegue!","Hang on, Fold!"),
    ("fold","Doblar la página","Fold the page"),("safe","¡A salvo! Sigue leyendo","Safe! Keep reading"),
    ("done","PUENTE LISTO","BRIDGE READY")]:
    c.t("widget."+k,es,en)

# El salto rápido deja a Pliegue fuera de la página. El acta se convierte
# en otra forma de construir el puente incluso en lectores que solo usan el póster.
fallo=eq("ms",0)
hecho={"var":"ms","op":"gt","value":0}
c.dibujo("acta",900,600,R(0,0,900,600,T),R(50,30,800,540,"#fff4d8"),R(64,43,773,23,RO),
    *(R(66,y,768,3,"#d7b6ac") for y in (125,192,298,407,528)),P("M760 570L850 480V570Z",T),P("M760 570V480H850Z","#e0b684"))
hoja("resultado","El acta","The result",
    vineta("acta_v",[img("formulario","assets/images/acta.svg")],[
        nota("acta_t","PÁGINA 43   /   RÉCORD DE SALTO","PAGE 43   /   NEW JUMP RECORD",(13,15,74,15)),
        c.globo("acta_p","Páginas perdidas  ·  0","Pages lost  ·  0",16,34,68,14,"art_region",tinta=T),
        c.globo("acta_z","Zorros perdidos  ·  1","Foxes lost  ·  1",16,51,68,14,"art_region",tinta="#b11c0e"),
        c.globo("acta_f","¿De verdad quieres guardar este récord?","Do you really want to keep this record?",
                15,71,70,13,"art_region",tinta=T)],
        aspecto="3:2",si=fallo,sfx=suena("error",.5),opciones=[
            c.opcion("volver","Volver a la página 42","Go back to page 42","tribuna",[fijar("vuelta"),fijar("inicio",0)]),
            c.opcion("manual","Doblar el acta para hacer un puente","Fold the results into a bridge","rescate",[fijar("ms",-1)])]),
    plano(13,"rescate",nota("rescate_t","Tiempo perdido, según el árbitro.","Wasted time, says the referee.",(2,2,56,18),si=hecho),
          nota("acta_puente","El acta aguantó el peso de un zorro.","The report held one fox.",(2,2,56,18),si=eq("ms",-1)),
          fx="pasitos",vol=.6,trans="slide"))
hoja("fuera","Fuera de concurso","Out of competition",
    plano(14,"abrazo",voz("gracias","A mí me ha dado la vida.","It meant a lifetime to me.",(2,2,42,25),(39,64),"Pliegue"),
          trans="zoom",fx="salvo",vol=.48),
    plano(18,"aplausos",nota("cbx","CBX quedó último.","CBX came last.",(3,4,42,17)),
          nota("nadie","Nadie se fue hasta que cruzó la meta.","Nobody left until it crossed the line.",(43,75,54,22),1),
          cam=(48,62,1.64,4300),fx="ovacion",paso=1,vol=.73))
hoja("otra","Otra ronda","One more round",
    plano(19,"lagrima",voz("pr","Acaba de entrar una pull request.","A pull request just came in.",(54,3,44,25),(37,46)),
          voz("nueva","Quieren medir cuánto tardas en volver a abrir un cómic.",
              "They want to time how soon you open a comic again.",(49,48,49,32),(40,47),paso=1)),
    plano(20,"otra_vez",voz("peticion","Lola… ¿me lo pasas?","Lola… can you send it to me?",(3,2,37,20),(35,52),"Turbo"),
          voz("pdf","¿En PDF?","As a PDF?",(71,73,26,23),(75,34),"Lola",1),
          voz("fin","En CBX. Esta vez conduzco yo.","CBX. This time I drive.",(2,68,41,29),(34,53),"Turbo",2)),tono="#332451")

c.m["audioTracks"]=[dict(id="aficion",src="assets/audio/grada.mp3",kind="ambient",loop=True,volume=.21,
    fadeInMs=550,fadeOutMs=470,range={"from":"circuito","to":"aire"})]
c.guardar()
