// Selbsttest: node tools/docx-utf8-test.js Rechnung_Master.docx Spediformular_Master.docx
// Prüft, dass Emojis (🔘 im Spediformular) nicht an JSZips 16-KiB-Stückgrenzen zerrissen werden
// und keine Ordner-Einträge im ZIP landen (beides macht die Word-Datei kaputt).
const fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ctx = vm.createContext({ TextEncoder, TextDecoder, setTimeout, clearTimeout, setImmediate, Uint8Array, ArrayBuffer, Promise, console });
ctx.globalThis = ctx;
vm.runInContext(scripts.find(s => s.includes('JSZip v3')), ctx);
vm.runInContext(scripts.find(s => s.includes('Browser-Version des Python-Generators')), ctx);
const { JSZip, Dispo } = ctx;
const [rechnung, spedi] = process.argv.slice(2).map(f => fs.readFileSync(f));
const strict = new TextDecoder('utf-8', { fatal: true });

(async () => {
  let getroffen = 0;
  for (let pad = 0; pad < 400; pad++) {
    const kunde = i => ({ name: 'Kunde ' + i + 'x'.repeat(pad), auftrag: String(10000000 + i), adresse: 'Weg ' + i, tel: '0151', zeit: '10-13 Uhr', betrag: 130 });
    const d = await Dispo.buildDocx(JSZip, rechnung, spedi, { datum: '06.10.2026', start_nr: 1, kunden: [1, 2, 3, 4, 5].map(kunde) });
    const z = await JSZip.loadAsync(d.bytes);
    const dirs = Object.values(z.files).filter(f => f.dir).map(f => f.name);
    if (dirs.length) throw new Error('Ordner-Einträge im ZIP: ' + dirs.join(', '));
    const xml = await z.file('word/document.xml').async('uint8array');
    const s = await z.file('word/document.xml').async('string');
    for (let i = 16383; i < s.length; i += 16384) if (/[\ud800-\udbff]/.test(s[i])) getroffen++; // Emoji auf der Grenze
    try { strict.decode(xml); } catch { throw new Error(`Ungültiges UTF-8 in document.xml (pad=${pad})`); }
  }
  if (!getroffen) throw new Error('Test hat keine Stückgrenze auf einem Emoji erwischt – Test anpassen');
  console.log(`OK (${getroffen} Fälle mit Emoji auf der Stückgrenze geprüft)`);
})().catch(e => { console.log('FEHLER:', e.message); process.exitCode = 1; });
