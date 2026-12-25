// Liest Tankausgaben aus CSV-Dateien, egal ob aus Excel, einer Tank-App oder selbst geführt. Ohne Browser, daher leicht zu prüfen.
import { ergaenze, VOLL } from './rechnen.js';

/** Felder, denen eine Spalte zugeordnet werden kann. */
export const FELDER = [['date', 'Datum'], ['km', 'Kilometerstand'], ['liters', 'Liter'], ['price', 'Preis pro Liter'], ['total', 'Gesamtpreis'], ['sort', 'Sorte'], ['full', 'Vollgetankt'], ['missing', 'Davor fehlt eine'], ['station', 'Tankstelle'], ['note', 'Notiz']];

/** Bytes zu Text: UTF-8, UTF-16 mit Kennung, sonst Windows-1252 (Excel). */
export function alsText(bytes) {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) throw new Error('Das ist eine Excel- oder Numbers-Datei. Speicher oder exportier sie dort als CSV und wähl die neue Datei aus.');
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

function teile(text, trenner) {
  const Z = []; let zeile = [], feld = '', zitat = false;
  const ende = () => { zeile.push(feld.trim()); feld = ''; }, neu = () => { ende(); if (zeile.some(Boolean)) Z.push(zeile); zeile = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (zitat) { if (c !== '"') feld += c; else if (text[i + 1] === '"') { feld += '"'; i++; } else zitat = false; }
    else if (c === '"' && !feld.trim()) { zitat = true; feld = ''; }
    else if (c === trenner) ende(); else if (c === '\n') neu(); else feld += c;
  }
  neu(); return Z;
}
/** Zerlegt den Text in Zeilen und Felder. Das Trennzeichen wird erkannt. */
export function zerlege(text) {
  text = String(text ?? '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  const fest = text.match(/^sep=(.)\n/i); if (fest) return teile(text.slice(6), fest[1]);
  let beste = null;
  for (const t of [';', '\t', '|', ',']) {
    const Z = teile(text, t), viele = Z.filter(z => z.length > 1).length / (Z.length || 1);
    if (viele > (beste?.viele ?? 0) + 0.2) beste = { Z, viele };
  }
  return beste?.Z || teile(text, ';');
}

/** Zahl aus einer Zelle, deutsch oder englisch geschrieben, auch mit Währung oder Einheit. Leer gibt null, Unsinn NaN. */
export function wert(text, ganz) {
  let t = String(text ?? '').replace(/[\s\u00a0'’]/g, ''); if (!t || /^[-–—]+$/.test(t)) return null;
  const m = t.match(/^[^\d.,-]*(-?)[^\d.,-]*(\d[\d.,]*|[.,]\d+)[^\d]*$/); if (!m) return NaN; t = m[2].replace(/[.,]+$/, '');
  if (ganz) return Math.round(+(/^\d{1,3}([.,]\d{3})+$/.test(t) ? t.replace(/[.,]/g, '') : /^\d{1,3}([.,]\d{3})+[.,]\d+$/.test(t) ? t.replace(/[.,]\d+$/, '').replace(/[.,]/g, '') : t.replace(',', '.')));
  const p = Math.max(t.lastIndexOf('.'), t.lastIndexOf(',')); if (p >= 0) t = t.slice(0, p).replace(/[.,]/g, '') + '.' + t.slice(p + 1);
  return +t;   // Vorzeichen fällt weg: Ausgaben stehen oft mit Minus da
}

const MONATE = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'];
const tagText = (j, m, t) => { j = +j < 100 ? 2000 + +j : +j; const d = new Date(Date.UTC(j, m - 1, +t)); return j > 1990 && j < 2100 && d.getUTCMonth() === m - 1 && d.getUTCDate() === +t ? d.toISOString().slice(0, 10) : ''; };
/** Datum als JJJJ-MM-TT oder leer. us: Monat steht vorn. */
export function tag(text, us = false) {
  const t = String(text ?? '').trim(); let m;
  if (/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(t) && !isNaN(m = new Date(t))) return tagText(m.getFullYear(), m.getMonth() + 1, m.getDate());   // Weltzeit, abends ist hier schon der nächste Tag
  if (m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/)) return tagText(m[1], +m[2], m[3]);
  if (m = t.match(/^(\d{4})(\d\d)(\d\d)$/)) return tagText(m[1], +m[2], m[3]);
  if (m = t.match(/^(?:[a-zäöü]{2,10}\.?,?\s*)?(\d{1,2})[-/.]\s?(\d{1,2})[-/.]\s?(\d{4}|\d\d)(?!\d)/i)) return us ? tagText(m[3], +m[1], m[2]) : tagText(m[3], +m[2], m[1]);
  if (m = t.match(/^(?:[a-zäöü]{2,10}\.?,\s*)?(\d{1,2})\.?[\s-]*([a-zäöü]{3,9})\.?[\s-]*(\d{4}|\d\d)(?!\d)/i)) { const n = MONATE.indexOf(m[2].toLowerCase().replace('ä', 'a').replace('mrz', 'mar').replace('may', 'mai').replace('oct', 'okt').replace('dec', 'dez').slice(0, 3)); return n < 0 ? '' : tagText(m[3], n + 1, m[1]); }
  if (/^[3-6]\d{4}([.,]\d+)?$/.test(t)) return new Date(Date.UTC(1899, 11, 30) + parseInt(t, 10) * 864e5).toISOString().slice(0, 10);   // Excel zählt Tage
  return '';
}
const monatVorn = Z => { const D = Z.map(t => String(t ?? '').match(/^(\d{1,2})\/(\d{1,2})\/\d{2,4}/)).filter(Boolean); return D.some(m => +m[2] > 12) && !D.some(m => +m[1] > 12); };

const klein = s => String(s ?? '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[_\s]+/g, ' ').trim();
const JE_LITER = /(preis|price|kosten|cost|eur|€|betrag).*((\/|pro|per|je) ?(l\b|liter|litre)|liter|litre|unit)|literpreis|spritpreis|einzelpreis|volume ?price|^(€|eur|ct|cent) ?\/ ?l/;
const NAMEN = [   // Reihenfolge zählt: genaue Namen zuerst
  ['date', /^dat|datum|\bdate|getankt am|^tag$|^wann|zeitpunkt|buchungstag/, null],
  ['price', JE_LITER, /100/],
  ['liters', /liter|litre|menge|volume|volumen|^l$|\(l\)|getankt|^fuel( \(.*\))?$|quantity/, /100|verbrauch|preis|price|kosten|consumption|einheit|unit$|voll/],
  ['km', /km.?stand|kilometer|tacho|\bodo|mill?e?age|zaehlerstand|^km$|\(km\)$|^stand$/, /100|strecke|distan|gefahren|differenz|seit|trip|tages|verbrauch/],
  ['missing', /missing|missed|fehlt|ausgelassen/, null],
  ['total', /gesamt|summe|betrag|kosten|total|cost|ausgabe|amount|bezahlt|preis|price|^€$|^eur(o)?$/, /100|waehrung|currency|liter|strecke|\bkm\b/],
  ['full', /voll|\bfull|tankart|teil(tank|fuell|weise)|partial/, null],
  ['station', /tankstelle|station|^ort$|\bcity|anbieter|marke|empfaenger|^wo\b|^shop|haendler/, /id$/],
  ['sort', /sorte|kraftstoff|sprit|benzin|treibstoff|fuel ?type|^fuel$|grade/, /preis|verbrauch|kosten|einheit|unit/],
  ['note', /notiz|bemerk|kommentar|notes?\b|comment|beschreibung|verwendungszweck|sonstiges|info/, null]];

const mitte = a => { const b = a.filter(x => x > 0).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
function ausNamen(kopf) {
  const k = kopf.map(klein), s = {}, weg = new Set();
  for (const [f, ja, nein] of NAMEN) { const i = k.findIndex((n, i) => n && !weg.has(i) && ja.test(n) && !nein?.test(n)); if (i >= 0) { s[f] = i; weg.add(i); } }
  if (s.liters == null && s.total != null) { const i = k.indexOf('amount'); if (i >= 0 && !weg.has(i)) s.liters = i; }   // „price“ und „amount“: Betrag und Menge
  return s;
}
/** Ohne Überschriften: Spalten an ihren Werten erkennen. */
function ausWerten(Z) {
  const s = {}, n = Math.max(0, ...Z.map(z => z.length)), W = [];
  for (let i = 0; i < n; i++) {
    const S = Z.map(z => z[i]).filter(Boolean); if (!S.length) continue;
    if (s.date == null && S.filter(t => tag(t)).length > S.length * 0.7) { s.date = i; continue; }
    const zahlen = S.map(t => wert(t)); if (zahlen.filter(Number.isNaN).length > S.length * 0.3) { if (s.station == null && !S.some(t => /^(ja|nein|voll|teil|x)$/i.test(t))) s.station = i; continue; }
    const ganz = S.map(t => wert(t, true));
    if (mitte(ganz) >= 1000 && s.km == null) s.km = i; else { const m = mitte(zahlen); if (m > 0.5 && m < 3.5 && s.price == null) s.price = i; else if (m >= 3.5 && m < 500) W.push([i, m]); }
  }
  W.sort((a, b) => a[1] - b[1]);   // ein Liter kostet mehr als einen Euro, also sind die Liter die kleinere Zahl
  if (W.length > 1) { s.liters = W[0][0]; s.total = W[1][0]; } else if (W.length) s[s.price != null ? 'liters' : 'total'] = W[0][0];
  return s;
}

/** Findet Kopfzeile und Spalten. spalten: Feld → Spaltennummer. */
export function erkenne(text) {
  const Z = zerlege(text); let k = -1, spalten = {};
  for (let i = 0; i < Math.min(Z.length, 40); i++) { if (Z[i].some(c => tag(c))) continue; const s = ausNamen(Z[i]); if (s.date != null && Object.keys(s).length > 1) { k = i; spalten = s; break; } }
  let daten = Z.slice(k + 1); const schluss = daten.findIndex(z => z[0].startsWith('##')); if (k >= 0 && schluss >= 0) daten = daten.slice(0, schluss);   // Tank-Apps hängen weitere Tabellen an
  if (k < 0) spalten = ausWerten(daten);
  // „Preis“ kann der Literpreis oder der Betrag sein, das zeigen erst die Werte
  const typisch = f => spalten[f] == null ? 0 : mitte(daten.map(z => wert(z[spalten[f]])));
  if (spalten.price == null && typisch('total') > 0 && typisch('total') < 3.5) { spalten.price = spalten.total; delete spalten.total; }
  else if (spalten.total == null && typisch('price') > 3.5 && typisch('price') < 100) { spalten.total = spalten.price; delete spalten.price; }
  const breite = Math.max(0, ...daten.map(z => z.length));
  const kopf = Array.from({ length: breite }, (_, i) => (k >= 0 && Z[k][i]) || `Spalte ${i + 1}`);
  return { kopf, daten, spalten };
}

const sorte = t => { const s = klein(t); return !s ? '' : /e ?10/.test(s) ? 'Super E10' : /premium|ultimate|v-?power|excellium|\b10[02]\b|racing/.test(s) ? 'Premium' : /plus|98/.test(s) ? 'Super Plus' : /super|e ?5|95|benzin|petrol|gasoline/.test(s) ? 'Super E5' : ''; };
const voll = (t, sonst) => { const s = klein(t); return !s ? sonst : /^(nein|no|n|0|false|falsch|teil.*|partial.*|nicht.*)$/.test(s) ? VOLL[1] : /^(ja|yes|y|j|x|1|true|wahr|voll.*|full.*|✓|✔)$/.test(s) ? VOLL[0] : sonst; };
const gleich = (a, b) => a && b && Math.abs(a - b) < 0.011;
const doppelt = (a, b) => a.date === b.date && (gleich(a.liters, b.liters) || gleich(a.total, b.total)) && !(a.km && b.km && a.km !== b.km);

/** Macht aus den Zeilen Tankungen. Jede Zeile bekommt art 'neu', 'pruefen', 'doppelt' oder 'fehler' und dazu einen Grund. */
export function tankungenAus({ daten, spalten: s }, vorhanden, { immerVoll = true, heute = '9999' } = {}) {
  const us = monatVorn(daten.map(z => z[s.date])), fertig = [...(vorhanden || [])].map(f => ({ ...f, ...ergaenze(f) }));
  const zelle = (z, f) => s[f] == null ? '' : z[s[f]] ?? '';
  return daten.map((z, nr) => {
    const d = { date: tag(zelle(z, 'date'), us), km: wert(zelle(z, 'km'), true), liters: wert(zelle(z, 'liters')), price: wert(zelle(z, 'price')), total: wert(zelle(z, 'total')) };
    const kaputt = FELDER.find(([f]) => Number.isNaN(d[f])); for (const f of ['km', 'liters', 'price', 'total']) d[f] ||= null;
    if (d.price > 50) d.price = Math.round(d.price * 10) / 1000;   // in Cent angegeben
    Object.assign(d, ergaenze(d)); for (const [f, n] of [['liters', 100], ['total', 100], ['price', 1000]]) if (d[f]) d[f] = Math.round(d[f] * n) / n;
    Object.assign(d, { sort: sorte(zelle(z, 'sort')), full: voll(zelle(z, 'full'), immerVoll ? VOLL[0] : VOLL[1]), station: zelle(z, 'station').slice(0, 200), note: zelle(z, 'note').slice(0, 1000) });
    if (voll(zelle(z, 'missing')) === VOLL[0]) if (d.full === VOLL[0]) d.full = VOLL[2]; else d.davor = 1;
    const x = (art, grund = '') => ({ nr, d, art, grund });
    if (!d.date) return x('fehler', zelle(z, 'date') ? 'Datum nicht lesbar' : 'Datum fehlt');
    if (kaputt) return x('fehler', `${kaputt[1]} nicht lesbar`);
    if (!d.liters && !d.total) return x('fehler', 'Weder Liter noch Betrag');
    if (fertig.some(f => doppelt(f, d))) return x('doppelt', 'Schon im Tankbuch'); fertig.push(d);
    const je = d.liters && d.total ? d.total / d.liters : d.price;
    if (d.date > heute) return x('pruefen', 'Datum liegt in der Zukunft');
    if (je && (je < 0.5 || je > 5)) return x('pruefen', `${je.toLocaleString('de-DE', { maximumFractionDigits: 2 })} € pro Liter, bitte prüfen`);
    if (/diesel|autogas|\blpg\b|\bcng\b|strom/.test(klein(zelle(z, 'sort')))) return x('pruefen', `${zelle(z, 'sort')}, war das ein anderes Auto?`);
    return x('neu');
  });
}
