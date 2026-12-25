// Speicher der Akte. Im Artefakt auf claude.ai die Datenbank des Artefakts, sonst der Browser.
// Aufbau: car/main und je ein Dokument pro Eintrag in den Sammlungen
export const SAMMLUNGEN = ['entries', 'issues', 'fuel', 'wishes', 'dates'];
const SCHLUESSEL = 'fahrzeugakte-118i';

export async function oeffne() {
  if (!window.claude?.use) return lokal();
  const db = await window.claude.use('db');
  if (!db) throw new Error('Datenbank nicht erreichbar');   // nie still auf den Browser ausweichen, sonst gäbe es zwei Akten
  return artefakt(db);
}

function artefakt(db) {
  return {
    art: 'artefakt',
    sammlung: (name, neu, fehler) => db.collection(name).onSnapshot(s => neu(s.docs.map(d => ({ ...d.data(), id: d.id }))), fehler),
    dokument: (pfad, neu, fehler) => db.doc(pfad).onSnapshot(s => neu(s.exists ? s.data() : {}), fehler),
    setze: (pfad, wert) => db.doc(pfad).set(wert),
    loesche: pfad => db.doc(pfad).delete(),
  };
}

function lokal() {
  const hoerer = [];
  const lies = () => { try { return JSON.parse(localStorage.getItem(SCHLUESSEL)) || {}; } catch { return {}; } };
  const melde = () => { const a = lies(); for (const h of hoerer) h(a); };
  const schreibe = f => { const a = lies(); f(a); localStorage.setItem(SCHLUESSEL, JSON.stringify(a)); melde(); };
  addEventListener('storage', e => { if (e.key === SCHLUESSEL) melde(); });
  const hoere = h => { hoerer.push(h); h(lies()); };
  return {
    art: 'browser',
    sammlung: (name, neu) => hoere(a => neu(Object.entries(a).filter(([k]) => k.startsWith(name + '/')).map(([k, v]) => ({ ...v, id: k.slice(name.length + 1) })))),
    dokument: (pfad, neu) => hoere(a => neu(a[pfad] || {})),
    setze: async (pfad, wert) => schreibe(a => { a[pfad] = wert; }),
    loesche: async pfad => schreibe(a => { delete a[pfad]; }),
  };
}

/** Prüft eine Sicherung und gibt nur bekannte, einfache Felder zurück. */
export function pruefe(text) {
  const roh = JSON.parse(text), aus = {};
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) throw new Error('Format');
  for (const [pfad, wert] of Object.entries(roh)) {
    if (!/^(car\/main|(issues|entries|fuel|wishes|dates)\/[\w-]{1,80})$/.test(pfad) || !wert || typeof wert !== 'object') continue;
    aus[pfad] = Object.fromEntries(Object.entries(wert).filter(([k, v]) => /^\w{1,30}$/.test(k) && (v === null || ['string', 'number'].includes(typeof v))));
  }
  if (!Object.keys(aus).length) throw new Error('leer');
  return aus;
}
