// Alles, was die Akte ausrechnet: Verbrauch, Kosten, Termine, Fehlercodes, Links. Ohne Browser, daher leicht zu prüfen.

const TAG = 864e5;
const utc = s => { const [j, m, t] = s.split('-'); return Date.UTC(j, m - 1, t); };
const istTag = s => /^\d{4}-\d\d-\d\d$/.test(s || '');
export const tageBis = (d, heute) => Math.round((utc(d) - utc(heute)) / TAG);

/** Deutsche Zahleneingabe. art: 'ganz' (km), 'geld' (1.250 ist tausend) oder 'dezimal' (1.789 ist ein Literpreis). Leer gibt null, Unsinn NaN. */
export function zahl(text, art = 'dezimal') {
  const t = String(text ?? '').replace(/\s|€|km|l$/gi, ''); if (!t) return null;
  if (!/^\d[\d.,]*$/.test(t)) return NaN;
  if (art === 'ganz') return Math.round(+t.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.'));
  if (t.includes(',')) return +t.replace(/\./g, '').replace(',', '.');
  return art === 'geld' && /^\d{1,3}(\.\d{3})+$/.test(t) ? +t.replace(/\./g, '') : +t;
}

// ---------- Tanken ----------
export const VOLL = ['Ja', 'Nein, nur teilweise', 'Ja, aber davor fehlt eine Tankung'];

/** Ergänzt aus zwei Angaben die dritte. */
export function ergaenze({ liters, price, total }) {
  if (liters && price && !total) total = Math.round(liters * price * 100) / 100;
  else if (liters && total && !price) price = Math.round(total / liters * 1000) / 1000;
  return { liters, price, total };
}

/** Nach km geordnet. Tankungen ohne km-Stand (aus einer CSV) kommen nach ihrem Datum dazwischen. */
function geordnet(fuel) {
  const nachTag = (a, b) => (a.date || '').localeCompare(b.date || ''), alle = [...(fuel || [])].map(f => ({ ...f, ...ergaenze(f) }));
  const L = alle.filter(f => f.km).sort((a, b) => a.km - b.km || nachTag(a, b));
  for (const f of alle.filter(f => !f.km).sort(nachTag)) { const i = L.findIndex(x => (x.date || '') > (f.date || '')); L.splice(i < 0 ? L.length : i, 0, f); }
  return L;
}
/** Tankungen in Reihenfolge, mit Verbrauch von voll zu voll. Teilfüllungen und Tankungen ohne km-Stand zählen zur nächsten vollen. */
export function tankungen(fuel) {
  const L = geordnet(fuel);
  let start = null, liter = 0, geld = 0, vorher = null;
  for (const f of L) {
    f.strecke = vorher && f.km > vorher ? f.km - vorher : null; if (f.km) vorher = f.km;
    if (f.full === VOLL[2] || f.davor || !f.liters) start = null;   // ohne Literangabe ist die Menge bis hier unbekannt
    liter += f.liters || 0; geld += f.total || 0;
    if (f.full === VOLL[1] || !f.liters) continue;
    if (start && f.km > start) { f.weg = f.km - start; f.menge = liter; f.geld = geld; f.verbrauch = liter / f.weg * 100; }
    if (f.km) { start = f.km; liter = 0; geld = 0; }
  }
  return L;
}
export function tankBilanz(fuel) {
  const L = tankungen(fuel), V = L.filter(f => f.verbrauch), weg = V.reduce((a, f) => a + f.weg, 0), menge = V.reduce((a, f) => a + f.menge, 0), geld = V.reduce((a, f) => a + f.geld, 0);
  const liter = L.reduce((a, f) => a + (f.liters || 0), 0), summe = L.reduce((a, f) => a + (f.total || 0), 0), M = L.filter(f => f.liters && f.total);
  return { L, anzahl: L.length, liter, summe, preis: M.length ? M.reduce((a, f) => a + f.total, 0) / M.reduce((a, f) => a + f.liters, 0) : null, schnitt: weg ? menge / weg * 100 : null, letzter: V.at(-1)?.verbrauch ?? null, je100: weg ? geld / weg * 100 : null };
}

// ---------- Kosten ----------
export const ARTEN = ['Fehlerspeicher', 'Problem', 'Reparatur', 'Wartung', 'Umbau', 'Teile', 'Reifen', 'Zubehör', 'TÜV', 'Versicherung', 'Steuer', 'Messung', 'Händler', 'Termin', 'Kosten', 'Notiz'];
export const GRUPPEN = { Werkstatt: ['Reparatur', 'Wartung', 'Händler', 'Fehlerspeicher', 'Problem', 'Messung'], Umbau: ['Umbau'], 'Teile und Zubehör': ['Teile', 'Reifen', 'Zubehör'], Sprit: [], Fixkosten: ['TÜV', 'Versicherung', 'Steuer'], Sonstiges: [] };
const gruppeVon = art => Object.keys(GRUPPEN).find(g => GRUPPEN[g].includes(art)) || 'Sonstiges';

export function kosten(entries, fuel, heute) {
  const P = [...(entries || []).filter(e => +e.cost > 0).map(e => ({ id: e.id, von: 'entries', gruppe: gruppeVon(e.type), art: e.type, titel: e.title, datum: istTag(e.date) ? e.date : '', betrag: +e.cost, shop: e.shop, km: e.km })),
    ...tankungen(fuel).filter(f => f.total > 0).map(f => ({ id: f.id, von: 'fuel', gruppe: 'Sprit', art: 'Tanken', titel: f.station || 'Tankstelle', datum: istTag(f.date) ? f.date : '', betrag: f.total, km: f.km }))]
    .sort((a, b) => b.datum.localeCompare(a.datum));
  const summe = P.reduce((a, p) => a + p.betrag, 0), jahr = heute.slice(0, 4);
  const gruppen = Object.keys(GRUPPEN).map(name => { const X = P.filter(p => p.gruppe === name); return { name, anzahl: X.length, betrag: X.reduce((a, p) => a + p.betrag, 0) }; }).filter(g => g.anzahl).sort((a, b) => b.betrag - a.betrag);
  const monate = Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(+jahr, +heute.slice(5, 7) - 12 + i, 1)).toISOString().slice(0, 7); return { monat: d, betrag: P.filter(p => p.datum.startsWith(d)).reduce((a, p) => a + p.betrag, 0) }; });
  return { P, summe, gruppen, monate, diesesJahr: P.filter(p => p.datum.startsWith(jahr)).reduce((a, p) => a + p.betrag, 0), ohneDatum: P.filter(p => !p.datum).length };
}
export const kmStand = (entries, fuel) => Math.max(0, ...(entries || []).map(e => +e.km || 0), ...(fuel || []).map(f => +f.km || 0));

// ---------- Termine ----------
export function plusMonate(tag, n) { const [j, m, t] = tag.split('-').map(Number), ende = new Date(Date.UTC(j, m - 1 + n + 1, 0)).getUTCDate(); return new Date(Date.UTC(j, m - 1 + n, Math.min(t, ende))).toISOString().slice(0, 10); }
/** Stand eines Termins: 'offen' ohne Fälligkeit, 'gut', 'bald' (30 Tage oder 1000 km) oder 'zuspaet'. */
export function terminStand(t, km, heute) {
  const tage = istTag(t.due) ? tageBis(t.due, heute) : null, rest = t.dueKm && km ? t.dueKm - km : null;
  const stand = tage == null && rest == null ? (t.dueKm ? 'gut' : 'offen') : tage < 0 && tage != null || rest != null && rest < 0 ? 'zuspaet' : tage != null && tage <= 30 || rest != null && rest <= 1000 ? 'bald' : 'gut';
  return { ...t, tage, rest, stand };
}
/** Nach dem Erledigen: nächste Fälligkeit aus den Abständen, ohne Abstand bleibt nichts übrig. */
export const naechster = (t, tag, km) => ({ ...t, last: tag, lastKm: km || null, due: t.months ? plusMonate(tag, +t.months) : '', dueKm: t.everyKm && km ? km + +t.everyKm : null });

// ---------- Fehlerspeicher ----------
const CODE = '(?:P[0-3][0-9A-F]{3}|(?=[0-9A-F]*\\d)[0-9A-F]{4})';
/** Liest Fehlercodes mit Beschreibung aus einem eingefügten Text. */
export function codes(text) {
  const aus = new Map(), re = new RegExp(`(^|[\\s,;:(])(${CODE})\\b(?!\\s*(?:km|U/min|€|[-./]\\d))[ \\t:–-]*([^\\n]*?)(?=[,;]\\s*${CODE}\\b|\\n|$)`, 'gi');
  for (const m of String(text ?? '').matchAll(re)) {
    const c = m[2].toUpperCase();
    // reine Zahlen nur am Anfang eines Eintrags, Jahreszahlen nie
    if (/^\d+$/.test(c) && (/^(19|20)\d\d$/.test(c) || !/(^|[\n,;:])\s*$/.test(text.slice(0, m.index + m[1].length)))) continue;
    if (!aus.has(c)) aus.set(c, m[3].trim().replace(/[.,;]+$/, ''));
  }
  return aus;
}
/** Vergleicht alle Auslesungen. Stand je Code: neu, weiter da, wieder da, weg oder gespeichert (erste Auslesung). */
export function fehlerVerlauf(entries) {
  const A = (entries || []).filter(e => e.type === 'Fehlerspeicher').sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.at || 0) - (b.at || 0)).map(e => ({ id: e.id, datum: e.date, km: e.km, titel: e.title, codes: codes(e.text) })).filter((a, i, L) => a.codes.size || /keine|leer|gelöscht/i.test((entries.find(e => e.id === a.id)?.text || '') + a.titel));
  const alle = new Map();
  A.forEach((a, i) => { for (const [c, t] of a.codes) { const x = alle.get(c) || { code: c, text: '', in: [] }; x.text = t || x.text; x.in.push(i); alle.set(c, x); } });
  const n = A.length - 1, rang = { neu: 0, 'wieder da': 1, 'weiter da': 2, gespeichert: 3, weg: 4 };
  const C = [...alle.values()].map(x => ({ ...x, erst: A[x.in[0]].datum, zuletzt: A[x.in.at(-1)].datum, stand: x.in.at(-1) !== n ? 'weg' : n === 0 ? 'gespeichert' : x.in.at(-2) === n - 1 ? 'weiter da' : x.in.length > 1 ? 'wieder da' : 'neu' })).sort((a, b) => rang[a.stand] - rang[b.stand] || a.code.localeCompare(b.code));
  return { A, C };
}

// ---------- Wunschzettel ----------
const LAEDEN = [[/(^|\.)ebay\./, 'eBay'], [/(^|\.)kleinanzeigen\.de$/, 'Kleinanzeigen'], [/(^|\.)(amazon\.|amzn\.)/, 'Amazon'], [/(^|\.)autodoc\./, 'Autodoc'], [/(^|\.)leebmann24\./, 'Leebmann24'], [/(^|\.)kfzteile24\./, 'kfzteile24'], [/(^|\.)aliexpress\./, 'AliExpress'], [/(^|\.)atu\.de$/, 'ATU'], [/(^|\.)pkwteile\.de$/, 'pkwteile.de'], [/(^|\.)motointegrator\./, 'Motointegrator']];
/** Erkennt Laden und Artikelname aus einem Link, auch wenn Text drumherum steht (Teilen-Funktion). */
export function ausLink(text) {
  const m = String(text ?? '').match(/https?:\/\/[^\s<>"']+/i) || String(text ?? '').trim().match(/^(www\.)?[\w-]+(\.[\w-]+)+\/\S*$/); if (!m) return null;
  let u; try { u = new URL(/^http/i.test(m[0]) ? m[0] : 'https://' + m[0]); } catch { return null; }
  const haus = u.hostname.toLowerCase(), shop = LAEDEN.find(([r]) => r.test(haus))?.[1] || haus.replace(/^www\./, '');
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|_trk|_from|mkevt|mkcid|mkrid|campid|toolid|customid|ref_?$|tag$|gclid|fbclid|amdata|hash$)/.test(k)) u.searchParams.delete(k);
  const teile = u.pathname.split('/').filter(Boolean).map(t => { try { return decodeURIComponent(t); } catch { return t; } });
  const wort = teile.filter(t => /[a-zäöü]{3}/i.test(t) && /[-_+ ]/.test(t) && !/^(s-anzeige|b-info)$/.test(t)).sort((a, b) => b.length - a.length)[0] || '';
  let titel = wort.replace(/\.html?$/, '').replace(/[-_+]+/g, ' ').trim(); titel = titel.replace(/\bbmw\b/gi, 'BMW').replace(/\be8([1278])\b/gi, 'E8$1').replace(/\bnox\b/gi, 'NOx').replace(/\bn43\b/gi, 'N43'); titel = titel && titel[0].toUpperCase() + titel.slice(1);
  const davor = String(text).slice(0, m.index).trim(); if (davor.length > 5) titel = davor.replace(/\s+/g, ' ').slice(0, 140);
  return { url: u.href, shop, titel };
}
/** Nur echte Weblinks werden anklickbar. */
export const sicher = url => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
export const SUCHE = { eBay: q => 'https://www.ebay.de/sch/i.html?_nkw=' + q, Kleinanzeigen: q => 'https://www.kleinanzeigen.de/s-suchanfrage.html?keywords=' + q, Autodoc: q => 'https://www.autodoc.de/search?keyword=' + q, 'Google Shopping': q => 'https://www.google.com/search?udm=28&q=' + q };
/** Reine Teilenummern werden ohne Zusatz gesucht, alles andere mit dem Modell. */
export const suchwort = t => encodeURIComponent(/^[\d\s]{7,}$/.test(t) || /\b(bmw|e87|e8x)\b/i.test(t) ? t.trim() : 'BMW E87 118i ' + t.trim());
