// Las cuatro ventanas usan el PNG original sin modificar y no necesitan red.
import { readFileSync, writeFileSync } from 'node:fs';
const source = readFileSync(new URL('./plancha.png', import.meta.url));
if (source.readUInt32BE(16) !== 1024 || source.readUInt32BE(20) !== 1536) {
  throw new Error('La plancha debe medir 1024 × 1536.');
}
const page = source.toString('base64');
const panels = [
  ['costa', 0, 0, 1024, 477, 'Luz de noche. Atardece en el acantilado.'],
  ['radio', 0, 477, 512, 524, 'Una voz llama por la radio del faro.'],
  ['farera', 512, 477, 512, 524, 'Inés levanta la mirada y habla por el micrófono.'],
  ['luna', 0, 1001, 1024, 535, 'La luna abraza a su conejo de peluche a la luz del faro.'],
];
for (const [id,x,y,w,h,title] of panels) {
  const panel = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
    width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}" overflow="hidden">
  <title>${title}</title>
  <image width="1024" height="1536" xlink:href="data:image/png;base64,${page}"/>
</svg>\n`;
  writeFileSync(new URL('../assets/images/'+id+'.svg', import.meta.url), panel);
}
