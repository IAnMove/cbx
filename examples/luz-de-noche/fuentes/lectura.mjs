import { readFileSync, writeFileSync } from 'node:fs';
const path = relative => new URL(relative, import.meta.url);
const { strings } = JSON.parse(readFileSync(path('../locales/es.json'), 'utf8'));
const entry = strings['ines.respuesta'];
const reply = (entry.text ?? entry).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const preview = readFileSync(path('./lectura.html'), 'utf8')
  .replace('RESPUESTA', () => reply)
  .replace('base64,RESPLANDOR', 'base64,' + readFileSync(path('../assets/images/resplandor.svg'), 'base64'))
  .replace('base64,ESTRELLA', 'base64,' + readFileSync(path('../assets/images/deseo.svg'), 'base64'))
  .replace('base64,PLANCHA', 'base64,' + readFileSync(path('../../../dist/luz-de-noche.png'), 'base64'))
  .replace('base64,SENAL', 'base64,' + readFileSync(path('../assets/audio/senal.wav'), 'base64'));
writeFileSync(process.argv[2] ?? path('../../../dist/luz-de-noche.html'), preview);
