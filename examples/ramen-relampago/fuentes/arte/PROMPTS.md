# ¡Ramen relámpago! · Arte del manga

Las 14 ilustraciones en [assets/images](../../assets/images) proceden de ChatGPT Image, mediante la herramienta integrada `image_gen`. El lector añade el título, las voces y los efectos sobre las imágenes según el idioma. La portada fijó la apariencia de Nori, Kuro y el bol. La plancha *caida* sirvió de referencia para Don Miso.

[generar.py](../generar.py) utiliza las ilustraciones WebP al reconstruir el cómic. Si falta alguna, recrea su boceto SVG. Para rehacer la edición ilustrada completa, conserva los WebP.

## Selección de viñetas

Los recortes se refieren a los originales en píxeles desde la esquina superior izquierda. Una nueva generación puede cambiar los tamaños y las divisiones. Con ImageMagick, el comando para extraer una viñeta es `magick plancha.png -crop ANCHOxALTO+X+Y +repage -strip -define webp:method=6 -quality 92 viñeta.webp`. En las imágenes completas se omite `-crop … +repage`.

| Imagen | Plancha | Recorte |
| --- | --- | --- |
| portada.webp | portada | Completa |
| rayo.webp | rayo | Completa |
| mostrador.webp | ultimo | `887x403+0+243` |
| choque.webp | detalles | `887x881+0+0` |
| kuro_ojos.webp | ultimo | `887x459+0+1315` |
| nori_grita.webp | reacciones | `887x881+0+0` |
| dragon.webp | tecnica | `971x863+0+0` |
| escudo.webp | tecnica | `971x744+0+875` |
| cae.webp | detalles | `887x880+0+894` |
| nooo.webp | reacciones | `887x880+0+894` |
| zarpa.webp | caida | `887x509+0+680` |
| sorbo.webp | panoramicas | `1254x608+0+646` |
| critica.webp | final | `1024x760+0+0` |
| pizza.webp | final | `1024x764+0+772` |

## Prompts originales

Usar los dos bloques comunes en orden y añadir el bloque de la plancha. En cada caso se indica el orden de las imágenes de referencia.

### Estilo

Use case: illustration-story. Original Japanese battle manga. Draw a beautiful final print-quality, full bleed illustration with masterful G-pen inking, fluid lines of varying weight, tactile screentones, high-contrast spotted blacks, confident expressive linework, crisp razor thin speedlines, a few dry brush splatters. Strictly white, black and a single spot color of vermilion red. A witty comedy drawn with the gravitas and wild kinetic energy of a serious martial arts epic. No gradients or airbrush, no digital gloss. NO WRITING OR GLYPHS ANYWHERE, no logos, NO SOUND EFFECTS, no captions or balloons, no watermarks, no signatures. Lettering will be added later.

### Personajes

NORI, on left, an athletic young woman with expressive eyes, spiky flying high black ponytail and uneven short bangs, plain red hachimaki headband with long fluttering red ties, rolled-sleeve white martial arts kitchen jacket with red trim. KURO, on right, a stern handsome angular young man with long straight flowing black hair, sharp thin eyes, a diagonal healed scar across one eye, black robe and white inner collar. One bowl of ramen: black with a single horizontal red stripe around it and white inner surface, full of curly noodles in broth with half an egg, a scalloped white fishcake with red spiral and nori seaweed sheet.

### portada

Referencias en orden · Ninguna

Single striking manga cover illustration, vertical 2:3 poster, highest resolution. Epic rivalry composition with bold negative space for title: the upper 23% of the page is nearly pure WHITE with only a few ink splatters or fine speed lines at far corners. The action occupies the lower three quarters. At mid height two huge fierce three-quarter-profile faces lunge towards one another, foreheads pitched together in a standoff over the last bowl of ramen. Both sets of eyes should be sharply visible right at the middle horizontal axis of the entire image. Nori yells furiously, Kuro smirks. A pair of bright red lacquered chopsticks sweeps in from the left to cross a second pair from right. Low foreground: a single large bowl of steaming ramen in delicious foreshortened detail, swirling steam and a red flash of lightning between their faces. Cropped shoulders, dynamic diagonals and intense visual impact. No text.

### ultimo

Referencias en orden · portada

Reference image 1 is the cover, use it for the style and character designs only. Create the next page of the SAME manga with these exact characters and bowl design. No outside borders, no margins. Strong blacks, kinetic timing, meticulous detail. Panels must be regular RECTANGLES divided by THIN perfectly horizontal or vertical straight white lines. The art MUST stop at the panel edge and not touch any other panel. No labels or numbers.

Portrait artboard ratio 1:2, high resolution. Exactly three rows:

1. Top quarter of image, LANDSCAPE, single panel full width. Low cinematic establishing shot of the last steaming bowl on the counter of a closed Japanese ramen shop at night. Bowl centered and fully visible, taking one third of the width, red lanterns and curtains behind and small condiment bottles to either side. Nobody in sight. No writing.

2. Middle half of the image, TWO side by side equal SQUARE panels. In the LEFT square, close-up of NORI alone facing right, headband and ponytail flying, furious shouting, speedlines, center her eyes just ABOVE mid-height, don't put essentials in the lower left corner. RIGHT square: extreme closeup of two separate human hands each gripping a pair of red chopsticks like swords forcefully clashing in an X at center with a white impact burst, speedlines. Sleeves white on left and black on right. No faces.

3. Bottom quarter of the image, LANDSCAPE, single panel full width. Super extreme closeup on KURO's two scary INTENSE narrowing eyes, including the scar, locks of long black hair in the wind; his eyes exactly mid height and at center. Ominous shadows like a swordsman in a duel, detailed hatching. No writing anywhere.

### tecnica

Referencias en orden · portada

Reference image 1 is the cover, use it for the style and character designs only. Create the next page of the SAME manga with these exact characters and bowl design. No outside borders, no margins. Strong blacks, kinetic timing, meticulous detail. Panels must be regular RECTANGLES divided by THIN perfectly horizontal or vertical straight white lines. The art MUST stop at the panel edge and not touch any other panel. No labels or numbers.

Tall portrait artboard 3:5 at highest resolution. Exactly TWO equal LANDSCAPE PANELS stacked vertically with the divider EXACTLY at mid height:

Top panel, action splash. Nori, on the LEFT in the lower half, fiercely shouting, thrusts red chopsticks toward the reader, conjuring a gigantic roaring serpentine Japanese DRAGON from tangled curly ramen NOODLES, like a living weapon. Noodle dragon's large ferocious head in top right area, made of swirling strands of noodles, vermilion horns, long whiskers, vermilion eyes, dynamic swirling body, white steam, pen and ink splatter and speed lines. Leave lower right clear of major details, we'll letter there later. Only Nori and dragon.

Bottom panel, action splash. Kuro, in the RIGHT half only, smirking confidently with his long black hair billowing, reveals a powerful shield made of a gigantic SINGLE thick white scalloped fishcake slice with a RED SPIRAL on it: a Narutomaki just like the round garnish in the cover. The disk of the shield takes up the left half, center of spiral at 33% x and 55% y of panel. His face at 74% x and 50% y of panel. Glistening, scintillating sparks ricochet from the shield against jet black background and stark white speed lines. No signs or symbols. Only Kuro and his shield.

### rayo

Referencias en orden · portada

Reference image is the manga cover for the two characters and bowl design. Create a DIFFERENT new full page illustration in this series. Portrait poster 2:3 aspect ratio, full bleed, no margins or panels, maximum detail. A breathtaking manga action scene of an enormous red LIGHTNING BOLT striking the counter between Nori and Kuro, catapulting the ramen bowl into the air. Jet black background with a huge white impact burst, flying broken wood chips, suspended broth droplets, dramatic radiating speed lines reaching the corners. The intact bowl dominates the center of the explosion, thrown upwards with its contents intact, tilted precariously. Body silhouettes hurled back away from the blast, one at bottom left and another at bottom right. The viewer can see both figures in dynamic aerodynamic poses, hands shielding eyes. Nori's headband and Kuro's long black hair trail outwards. A small pair of red chopsticks tumbles away in the air. The bolt splits the panel from the top center. Top 25% of image should contain only lightning bolt and abstract speed lines against black, leave this area clear for sound effect to be lettered later. Absolutely no lettering.

### caida

Referencias en orden · portada

Reference image 1 is the cover, use it for the style and character designs only. Create the next page of the SAME manga with these exact characters and bowl design. No outside borders, no margins. Strong blacks, kinetic timing, meticulous detail. Panels must be regular RECTANGLES divided by THIN perfectly horizontal or vertical straight white lines. The art MUST stop at the panel edge and not touch any other panel. No labels or numbers.

Portrait artboard ratio 1:2. Don Miso is an adorable plump white housecat with three small black stripes across his forehead, a tiny red nose and a red collar with small bell. Exactly three rows:

1. Top half of page TWO equal side by side square-ish panels. On LEFT, Nori and Kuro BOTH stare in horror, screaming in despair with comical exaggerated enormous round white eyes and tiny black pupils, open jaws and beads of sweat. Tight headshot of both looking up side by side, vertical lines of dread, avoid placing important details in bottom quarter of panel, make their eyes level at around 40% of panel. On RIGHT, precious bowl of ramen is alone falling through the air with vertical speed lines, tilted slightly as it falls in slow motion. Food and noodles remain inside, steaming hot. Stark white background and black inks.

2. Next quarter, LANDSCAPE single full width panel. A heroically upraised chunky snow white CAT PAW, furry and super fluffy, toes extended upwards facing the viewer from bottom of frame catches and balances the steaming bowl of ramen exactly upright from below! SHOW THE WHOLE BOWL DIRECTLY ON THE FURRY WHITE PAW at center. No human hands. No faces. White burst, red ink speed lines. No lettering.

3. Bottom quarter of page, LANDSCAPE single full width panel, payoff. Funny reveal of Don Miso, white cat seated at ramen counter, eyes closed, delightedly slurping long noodles from this bowl. Show the noodles going from cat's mouth to the bowl visibly. Face of cat precisely centered, background abstract screentones, white bursts and a few small sparkle stars. No humans.

No letters or speech balloons.

### final

Referencias en orden · portada, caida

Reference image 1 is the cover, use it for the style and character designs only. Create the next page of the SAME manga with these exact characters and bowl design. No outside borders, no margins. Strong blacks, kinetic timing, meticulous detail. Panels must be regular RECTANGLES divided by THIN perfectly horizontal or vertical straight white lines. The art MUST stop at the panel edge and not touch any other panel. No labels or numbers. Reference image 2 shows the previous page. Keep exact cat design and bowl from image 2.

Portrait artboard ratio 2:3, high resolution. Exactly TWO equal LANDSCAPE PANELS stacked vertically with the divider EXACTLY at mid height:

Top panel, adorable payoff. Don Miso is an adorable plump white housecat with three small black stripes across his forehead, a tiny red nose and a red collar with small bell. The cat from the end of the second reference is sitting at the counter proudly like a pompous food critic, plump, very pleased, eyes closed, whiskers, licking its lips with a little red tongue. At the cat's right side, the black bowl with the red stripe sits completely empty, show its white interior. A vermilion red halftone circle frames the white cat against an airy white background, little sparkles for comic effect. Leave upper left clear of essentials, face centered in the middle.

Bottom panel, final beat. Outside the restaurant under an ink black night sky with a full moon and atmospheric distant Tokyo rooftops, Nori and Kuro squatting next to each other on a step. Side by side attired in matching outfits to the first image, facing forward with slumped shoulders, resting their cheeks in their hands, elbows on knees, each with comic exaggerated big fat tears streaming down in two white rivers from both eyes. Exasperated, hungry, shocked into silence, conspicuously tousled and disheveled from the fight. Medium shot, include ample space ABOVE THEM for night sky. Their two faces should be at x=30% and x=70% and Y=50% of their own panel. No cat, food or bowl. Melancholy and playful ending.

No letters or speech balloons.

### reacciones

Referencias en orden · portada, caida

Reference image 1 is the cover, use it for the style and character designs only. Create the next page of the SAME manga with these exact characters and bowl design. No outside borders, no margins. Strong blacks, kinetic timing, meticulous detail. Panels must be regular RECTANGLES divided by THIN perfectly horizontal or vertical straight white lines. The art MUST stop at the panel edge and not touch any other panel. No labels or numbers. Reference image 2 shows a page from this manga. Match these same faces and style while creating a new angle.

Portrait artboard ratio 1:2, high resolution. Exactly TWO equal SQUARE PANELS stacked vertically with divider EXACTLY at mid height:

Top square: dramatic medium closeup of Nori alone turning towards us and to the right, facing three quarters right, shouting furiously, mouth open, clenching her fist. Ponytail and headband tails streak behind, strong speedlines against white background. Yelling with defiant determination in her eyes. Place her face near the center, at x=57% and Y=44% of this square, leave space free in lower left. Keep her whole face inside the picture! Do not crop her face. NO LETTERING.

Bottom square: Nori and Kuro BOTH stare in horror, screaming in despair with comical exaggerated enormous round white eyes and tiny black pupils, open jaws and beads of sweat. Tight headshot of both looking up side by side, vertical lines of dread, avoid placing important details in bottom quarter of panel, make their eyes level at around 40% of panel. Nori, on the left, Kuro on the right, both facing us. Keep both of their faces entirely within the frame. Include their shoulders. NO LETTERING.

Only these two frames. No food, no cats.

### detalles

Referencias en orden · portada, ultimo, caida

Reference image 1 is the cover, use it for the style and character designs only. Create the next page of the SAME manga with these exact characters and bowl design. No outside borders, no margins. Strong blacks, kinetic timing, meticulous detail. Panels must be regular RECTANGLES divided by THIN perfectly horizontal or vertical straight white lines. The art MUST stop at the panel edge and not touch any other panel. No labels or numbers. Reference image 2 shows the original scene of the clash with chopsticks, image 3 shows the bowl of ramen falling, match their details precisely.

Portrait artboard ratio 1:2, high resolution. Exactly TWO equal SQUARE PANELS stacked vertically with divider EXACTLY at mid height:

Top square: Tight closeup of two separate human hands each gripping a pair of red chopsticks like swords forcefully clashing in an X at center with a white impact burst, sparks, dynamic speed lines. Sleeves white on left and black on right. Like the CHOPSTICKS DUEL on the second image. No faces. Leave upper quarter free of essentials.

Bottom square: precious bowl of ramen is alone falling through the air with vertical speed lines, tilted slightly as it falls in slow motion. Food and noodles remain inside, steaming hot. Stark white background and black inks. Like the bowl FALLING on top right of the third image. Keep the entire bowl centrally framed, width 70% of the square.

No faces, no people except two hands, no cats. No lettering.

### panoramicas

Referencias en orden · portada, ultimo, caida

Reference image 1 is the cover, use it for the style and character designs only. Create the next page of the SAME manga with these exact characters and bowl design. No outside borders, no margins. Strong blacks, kinetic timing, meticulous detail. Panels must be regular RECTANGLES divided by THIN perfectly horizontal or vertical straight white lines. The art MUST stop at the panel edge and not touch any other panel. No labels or numbers. Reference 2 shows the location. Reference 3 shows the cat. Create a SQUARE artboard with exactly TWO 2:1 ultra wide landscape panels one above the other. Divide exactly at 50% of page.

Top panel, LANDSCAPE, single panel full width, entirely self-contained. Cinematic establishing shot of the last steaming bowl on the counter of a closed Japanese ramen shop at night. Bowl SMALL, centered at x=46% y=56% of this panel, fully visible taking just ONE QUARTER of the width, red lanterns and curtains behind and small condiment bottles to either side. Nobody in sight. No writing.

Bottom panel, LANDSCAPE, single panel full width, entirely self-contained. Funny reveal of Don Miso, white cat seated at ramen counter, eyes closed, delightedly slurping long noodles from this bowl of ramen exactly like the bottom panel in the third reference image. Don Miso is an adorable plump white housecat with three small black stripes across his forehead, a tiny red nose and a red collar with small bell. Show the noodles going from cat's mouth to the bowl visibly. Face of cat precisely centered, keep the whole cat head and bowl inside frame. Slightly more zoomed out compared to 3rd image. Cat should take about one third the width of the panel so we can see the tips of its ears and the bowl of noodles. Background abstract screentones, white bursts and a few small sparkle stars. No humans.

No letters or speech balloons.
