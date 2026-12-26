"""Frecuencia cero. Vuelve a componer el CBX sin tocar los dibujos ni los efectos."""

import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parents[2] / "scripts/taller"))
from arte import Comic, camara, eq, fijar, img, suena, vineta

TINTA, MARFIL, LUZ, CORAL = "#101932", "#fff4d9", "#8fffea", "#ff7352"
AIRE = "#382f62"


def arte(nombre):
    ruta = f"assets/images/{nombre}.webp"
    if not (AQUI.parent / ruta).is_file():
        raise FileNotFoundError(ruta)
    return ruta


c = Comic(AQUI.parent, "org.cbx.demo.frecuencia-cero", "Frecuencia cero", "Frequency Zero",
          "Ana acaba de desenchufar la radio. Al otro lado, su padre lleva cuarenta años "
          "intentando llegar a tiempo para su cumpleaños.",
          ["ciencia ficción", "suspense", "interactivo"], "stage", "4:3", portada=arte("portada"),
          estado={"clave": False, "boya": False, "envio": "pendiente"})


def nota(nombre, es, en, rect, borde=CORAL, **op):
    return c.globo(nombre, es, en, *rect, "caption", fondo=TINTA, tinta=MARFIL, borde=borde,
                   tam=(10, 28), alinear="left", **op)


def radio(nombre, es, en, rect, **op):
    return c.globo(nombre, es, en, *rect, "caption", fondo="#063340", tinta=LUZ, borde=LUZ,
                   tam=(10, 28), quien="Leo", **op)


def dice(nombre, es, en, rect, cola, quien="Ana", **op):
    return c.globo(nombre, es, en, *rect, cola=cola, quien=quien, fondo=MARFIL,
                   tinta=TINTA, borde=TINTA, tam=(11, 29), **op)


def pagina(nombre, es, en, globos=(), *, luz=AIRE, capas=None, ruta=None, transition="fade", **op):
    if capas is None:
        capas = [img("i_" + nombre, arte(nombre))]
    panel = vineta("v_" + nombre, capas, globos, si=eq("envio", ruta) if ruta else None,
                   transition=transition, **op)
    c.pagina(nombre, es, en, panel, fondo=TINTA, ambiente={"ambilight": luz})


# El receptor está desenchufado. La señal y el golpe de la puerta tienen el mismo ritmo.
pagina("portada", "Frecuencia cero", "Frequency Zero", luz="#923b45")
pagina("sal", "La salina", "The salt flats", [
    nota("turno", "Hoy cumplo cuarenta y ocho años. Me toca cerrar la última estación de la salina.",
         "I turn forty-eight today. My job is to shut down the last station on the salt flats.", (3, 4, 57, 28)),
    nota("caja", "Una caja para el archivo. Otra para el desguace.",
         "One box for the archives. One for scrap.", (3, 77, 52, 19), paso=1)],
    camera=camara(70, 64, 1.8, 5800), luz="#9d475f")

pagina("radio", "Frecuencia cero", "Frequency zero", [
    nota("enchufe", "Al desenchufar la radio, empezó a sonar.", "I unplugged the radio. It came to life.", (3, 3, 60, 17)),
    nota("cero", "La aguja está en cero.", "The dial reads zero.", (3, 81, 46, 15), si=eq("clave", False)),
    nota("golpes", "Dos cortos. Uno largo. Así llamaba papá a mi puerta.",
         "Two short. One long. Dad’s knock on my door.", (3, 77, 68, 20), borde=LUZ, si=eq("clave"))],
    zonas=[c.zona("z_oido", "Escuchar", "Listen", 12, 31, 25, 33, [fijar("clave")],
                  si=eq("clave", False), visual="pulse", color=LUZ, sfx="assets/audio/senal.mp3")],
    sfx=suena("contacto", .6), transition="slide", luz="#10665f")

pagina("ana", "La voz", "The voice", [
    radio("voz", "¿Pajarita? Ábreme, que se me mojan los sellos.",
          "Little Bird? Let me in. My stamps are getting wet.", (3, 6, 43, 29)),
    nota("voz_dos", "Cuarenta años sin oír su voz. Solo se me había olvidado la risa.",
         "Forty years since I heard his voice. The only thing I’d forgotten was his laugh.", (3, 68, 50, 28), paso=1)],
    camera=camara(67, 42, 1.25, 3900))

pagina("pajaro", "Correo aéreo", "Air mail", [
    nota("correo", "Papá repartía el correo entre las lunas. Con los sobres que sobraban hacía pájaros.",
         "Dad flew mail between the moons. He made birds out of spare envelopes.", (3, 3, 49, 23)),
    dice("alas", "Tira de la cola. Verás.", "Pull the tail. Watch.", (56, 76, 41, 21), (64, 48), "Leo", paso=1)],
    sfx=suena("puerta", .47), luz="#955330", transition="iris")

pagina("piloto", "Vuelo postal seis", "Mail flight six", [
    dice("vuelo", "Postal Seis. Llevo doce minutos dando vueltas en esta grieta.",
         "Mail Six here. Been circling inside this rift for twelve minutes.", (49, 3, 48, 34), (36, 34), "Leo"),
    dice("velas", "Mándame el pulso de regreso. ¿Llego a tiempo de verte soplar las ocho velas?",
         "Send the homing pulse. Can I still make it in time to see you blow out all eight candles?",
         (39, 61, 58, 36), (36, 38), "Leo", paso=1)],
    transition="slide", luz="#196467")

pagina("edad", "Las velas", "Candles", [
    dice("edad_real", "Son cuarenta y ocho, papá.", "It’s forty-eight, Dad.", (3, 10, 40, 25), (55, 43)),
    radio("pregunta", "¿Qué hice con todos tus cumpleaños?", "What did I do with all your birthdays?",
          (3, 49, 36, 22), paso=1)],
    camera=camara(72, 33, 1.35, 5100))

pagina("radar", "Dos flechas", "Two arrows", [
    nota("flechas", "He guiado cien naves. El radar jamás había dibujado dos flechas.",
         "I’ve guided a hundred ships. I’ve never seen two arrows on the scope.", (3, 3, 79, 21)),
    nota("precio", "La grieta se lleva lo que emita el pulso. Si él vuelve, la estación se va. Conmigo dentro.",
         "The rift takes whatever sends the pulse. If he comes back, the station goes. With me in it.",
         (3, 74, 91, 23), paso=1)],
    sfx=suena("radar", .47), luz="#12544d")

# El emisor auxiliar es opcional. Al pulsarlo, la imagen iluminada queda fija incluso al volver atrás.
pagina("equipo", "La reserva", "Backup equipment", [
    nota("luz", "Queda el armario de repuestos. Pasa la linterna y toca la luz azul.",
         "One locker left. Sweep the beam across it and tap the blue light.", (4, 4, 79, 22), si=eq("boya", False)),
    nota("emisor", "Una boya de socorro. Tiene su propio emisor.",
         "A distress buoy. It has its own transmitter.", (4, 4, 66, 20), borde=LUZ, si=eq("boya")),
    nota("suelta", "Si la suelto antes de emitir, la grieta se la llevará a ella.",
         "If I launch it before it transmits, the rift will take the buoy.", (24, 76, 72, 21), borde=LUZ, si=eq("boya"))],
    capas=[{"id": "luz_reserva", "type": "interactive_popup", "mechanic": "flashlight",
            "src": arte("oscuro"), "revealSrc": arte("boya"), "radius": 31, "condition": eq("boya", False)},
           img("i_reserva", arte("boya"), si=eq("boya"))],
    zonas=[c.zona("z_reserva", "Examinar", "Inspect", 36, 33, 28, 34, [fijar("boya")],
                  si=eq("boya", False), visual="none", sfx="assets/audio/rele.mp3")],
    luz="#254d62")

pagina("ventana", "La ventana", "The window", [
    radio("prohibido", "Ana, veo la otra flecha. Ni se te ocurra.",
          "Ana, I can see the other arrow. Don’t you dare.", (3, 4, 56, 22)),
    nota("segundos", "La grieta empieza a cerrarse.", "The rift is closing.", (3, 80, 57, 16))],
    pregunta=c.t("destino", "¿Envías el pulso?", "Send the pulse?"),
    opciones=[c.opcion("o_canje", "Desde la estación", "From the station", "canje", [fijar("envio", "canje")]),
              c.opcion("o_adios", "Despedirme sin emitir", "Say goodbye instead", "adios", [fijar("envio", "adios")]),
              c.opcion("o_boya", "Usar el emisor auxiliar", "Use the backup transmitter", "salto",
                       [fijar("envio", "boya")], si=eq("boya"))],
    luz="#694679")

# Cada desenlace ocupa dos páginas. Las condiciones mantienen las otras ramas fuera de la lectura.
pagina("canje", "El relevo", "Changing shifts", [
    nota("enviar", "Apreté el pulsador hasta que el suelo se despegó del mar.",
         "I held the key down until the floor lifted off the sea.", (3, 3, 72, 20)),
    radio("llama", "¡ANA!", "ANA!", (71, 37, 25, 18), paso=1, efecto="slam")],
    ruta="canje", sfx=suena("grieta", .79), transition="flash", luz="#1a7476")
pagina("espera", "La primera guardia", "First watch", [
    nota("turnos", "Papá pasó la primera noche de guardia en su nave.",
         "Dad spent his first night on watch aboard his ship.", (51, 4, 46, 23)),
    dice("recibe", "Dos cortos. Uno largo. Te oigo, Pajarita.",
         "Two short. One long. I hear you, Little Bird.", (49, 60, 48, 29), (43, 43), "Leo", paso=1)],
    ruta="canje", sfx=suena("respuesta", .54, paso=1), camera=camara(83, 35, 1.7, 6200))

pagina("adios", "Una última carta", "One last letter", [
    radio("ultimo", "Tengo un sobre. ¿Te acuerdas de cómo se hace?",
          "I’ve got an envelope. Remember how to do it?", (3, 4, 45, 24)),
    nota("ensena", "Le pedí que me lo enseñara otra vez. Nos dio tiempo de llegar hasta la cola.",
         "I asked him to show me again. We had just enough time to get to the tail.", (3, 72, 70, 25), paso=1)],
    ruta="adios", sfx=suena("corte", .52, paso=1))
pagina("orilla", "Cuarenta cartas", "Forty letters", [
    nota("cuarenta", "Al amanecer solté un pájaro por cada cumpleaños que se perdió.",
         "At dawn I set a bird afloat for every birthday he missed.", (34, 3, 63, 23)),
    nota("viento", "El viento tiró de las colas.", "The wind pulled their tails.", (40, 82, 57, 15), paso=1)],
    ruta="adios", camera=camara(44, 75, 1.6, 6000), luz="#b56a5a")

pagina("salto", "Envío urgente", "Special delivery", [
    nota("a_agua", "Lancé la boya al agua. Le di tres segundos de ventaja.",
         "I launched the buoy into the water. Gave it a three-second head start.", (3, 3, 60, 24)),
    nota("responde", "Dos cortos. Uno largo. La grieta contestó.",
         "Two short. One long. The rift answered.", (32, 78, 65, 19), paso=1)],
    ruta="boya", sfx=suena("vuelo", .7) + suena("respuesta", .5, paso=1), transition="zoom", luz="#216380")
pagina("abrazo", "A tiempo", "Just in time", [
    nota("mayor", "Le saco quince años a mi padre.", "I’m fifteen years older than my father.", (3, 79, 53, 18)),
    dice("abrazo_clave", "¿Me abres, Pajarita?", "Let me in, Little Bird?", (62, 53, 36, 22), (60, 51), "Leo",
         paso=1, si=eq("clave")),
    dice("abrazo_velas", "¿Soplamos las velas?", "Shall we blow out the candles?", (62, 53, 36, 22), (60, 51),
         "Leo", paso=1, si=eq("clave", False)),
    dice("abierto", "Ya estás en casa.", "You’re home.", (56, 78, 42, 19), (37, 49), paso=2, si=eq("clave")),
    dice("aire", "Veinticuatro cada uno.", "Twenty-four each.", (56, 78, 42, 19), (37, 49),
         paso=2, si=eq("clave", False))],
    ruta="boya", camera=camara(47, 43, 1.28, 4600), luz="#a95143")

c.m["audioTracks"] = [
    {"id": "aire", "src": "assets/audio/salina.mp3", "kind": "ambient", "loop": True, "volume": .45,
     "fadeInMs": 900, "fadeOutMs": 1300, "range": {"from": "portada", "to": "abrazo"}},
    {"id": "ruido", "src": "assets/audio/portadora.mp3", "kind": "ambient", "loop": True, "volume": .43,
     "fadeInMs": 260, "fadeOutMs": 950, "range": {"from": "radio", "to": "ventana"}}]
c.guardar()
