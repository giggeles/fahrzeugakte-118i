// Mängelliste für den Händler: Aufbau als Zeilen, Ausgabe als Text oder PDF.
import { fehlerVerlauf, codes } from './rechnen.js';
const dt = d => /^\d{4}-\d\d-\d\d$/.test(d || '') ? d.split('-').reverse().join('.') : 'Datum offen';

/** Nur Beobachtungen und Nachweise. Eigene Einschätzungen bleiben draußen, die gehören nicht in ein Schreiben an den Händler. */
export function zeilen(S, heute) {
  const c = S.car || {}, Z = [['titel', 'Mängelliste BMW 118i (E87)'], ['klein', 'Stand ' + dt(heute)], ['kopf', 'Fahrzeug']];
  for (const [k, v] of [['Kennzeichen', c.plate], ['FIN', c.vin], ['Baujahr', c.year], ['Kaufdatum', c.bought && dt(c.bought)], ['Gewährleistung bis', c.warranty && dt(c.warranty)], ['Händler', c.dealer]]) if (v) Z.push(['text', `${k}: ${v}`]);
  const offen = (S.issues || []).filter(i => i.status !== 'Erledigt').sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  Z.push(['kopf', 'Offene Mängel']);
  offen.forEach((i, n) => { Z.push(['fett', `${n + 1}. ${i.title}`]); if (codes(i.codes).size) Z.push(['text', 'Fehlercodes: ' + i.codes]); if (i.status === 'Beim Händler') Z.push(['text', 'Beim Händler bereits gemeldet.']); });
  if (!offen.length) Z.push(['text', 'Keine.']);
  const { A, C } = fehlerVerlauf(S.entries);
  if (A.length) { Z.push(['kopf', 'Fehlerspeicher']); for (const x of C) Z.push(['text', `${x.code} ${x.text} (${x.erst === x.zuletzt ? dt(x.erst) : `${dt(x.erst)} bis ${dt(x.zuletzt)}, ${x.in.length} mal`})`]); }
  const E = (S.entries || []).filter(e => ['Problem', 'Messung', 'Händler'].includes(e.type)).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  if (E.length) { Z.push(['kopf', 'Verlauf']); for (const e of E) { Z.push(['fett', `${dt(e.date)}: ${e.title}${e.km ? ` (${(+e.km).toLocaleString('de-DE')} km)` : ''}`]); if (e.text) Z.push(['text', e.text]); } }
  return Z;
}
export const alsText = Z => Z.map(([a, t]) => a === 'kopf' ? `\n${t}\n${'-'.repeat(t.length)}` : t).join('\n');

const SATZ = { titel: [20, 1, 10], klein: [9.5, 0, 6], kopf: [13, 1, 16], fett: [10.5, 1, 7], text: [10.5, 0, 2] };   // Größe, fett, Abstand davor
const WIN = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151 };
const bytes = t => [...t].map(z => { const n = WIN[z] ?? z.charCodeAt(0); return n > 255 || n < 32 ? 63 : n; });
const roh = t => bytes(t).map(n => n === 40 || n === 41 || n === 92 ? '\\' + String.fromCharCode(n) : String.fromCharCode(n)).join('');

/** Schlichtes PDF in A4 mit eingebauter Helvetica. */
export function alsPdf(Z) {
  const mess = document.createElement('canvas').getContext('2d'), breite = 595 - 2 * 56, seiten = [[]]; let y = 842 - 60;
  for (const [art, text] of Z) {
    const [g, fett, vor] = SATZ[art]; mess.font = `${fett ? 'bold ' : ''}${g}px Helvetica, Arial, "Liberation Sans"`; y -= vor;
    if (art === 'kopf' && y < 110) { seiten.push([]); y = 842 - 60; }
    for (const absatz of text.split('\n')) {
      let z = ''; const raus = t => { if (y < 60) { seiten.push([]); y = 842 - 60; } y -= g * 1.38; seiten.at(-1).push(`BT /F${fett ? 2 : 1} ${g} Tf 56 ${y.toFixed(1)} Td (${roh(t)}) Tj ET`); };
      for (const w of absatz.split(/\s+/)) { const n = z ? z + ' ' + w : w; if (z && mess.measureText(n).width > breite) { raus(z); z = w; } else z = n; } raus(z);
    }
    if (art === 'titel') { y -= 10; for (const [i, f] of ['0.506 0.769 1', '0.086 0.345 0.557', '0.906 0.133 0.180'].entries()) { const x = 56 + i * 36; seiten.at(-1).push(`${f} rg ${x + 3} ${y} m ${x + 39} ${y} l ${x + 36} ${y - 6} l ${x} ${y - 6} l f 0 g`); } y -= 6; }
  }
  const O = [], neu = t => O.push(t); neu('<</Type/Catalog/Pages 2 0 R>>'); neu(''); for (const f of ['Helvetica', 'Helvetica-Bold']) neu(`<</Type/Font/Subtype/Type1/BaseFont/${f}/Encoding/WinAnsiEncoding>>`);
  const kinder = seiten.map((s, i) => { s.push(`BT /F1 9 Tf 56 34 Td (${roh(`Seite ${i + 1} von ${seiten.length}`)}) Tj ET`); const t = s.join('\n'); neu(`<</Length ${t.length}>>\nstream\n${t}\nendstream`); neu(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${O.length} 0 R>>`); return O.length + ' 0 R'; });
  O[1] = `<</Type/Pages/Count ${kinder.length}/Kids[${kinder.join(' ')}]>>`;
  let aus = '%PDF-1.4\n'; const orte = O.map((o, i) => { const p = aus.length; aus += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = aus.length;
  aus += `xref\n0 ${O.length + 1}\n0000000000 65535 f \n${orte.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${O.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return new Blob([Uint8Array.from(aus, z => z.charCodeAt(0))], { type: 'application/pdf' });
}
