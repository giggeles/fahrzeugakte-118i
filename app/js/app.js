// Oberfläche der Akte: Bereiche, Formulare, Punkte am Auto, Logbuch.
import { Halle, PUNKTE } from './halle.js';
import { Cockpit } from './cockpit.js';
import { oeffne, pruefe, SAMMLUNGEN } from './daten.js';
import { ARTEN, VOLL, SUCHE, suchwort, ausLink, zahl, ergaenze, tankBilanz, kosten, kmStand, naechster, tageBis, codes } from './rechnen.js';
import { FELDER, alsText as csvText, erkenne, tankungenAus } from './csv.js';
import * as Seiten from './seiten.js';
import { zeilen, alsText, alsPdf } from './mappe.js';

const { esc, dt, eur } = Seiten, $ = id => document.getElementById(id);
const ruhig = matchMedia('(prefers-reduced-motion:reduce)');
const FEHLER = 'Das hat nicht geklappt, es wurde nichts gespeichert. Bitte noch einmal versuchen.';
const STAND = ['Offen', 'Beim Händler', 'Beobachten', 'Erledigt'];
const KLASSE = { 'Beim Händler': 'haendler', Beobachten: 'beob', Erledigt: 'zu' };
// Stelle am Auto → Bauteil im Modell. Bekannte Punkte haben ein eigenes Teil.
const STELLE = { Motorraum: 'motor', Kofferraum: 'batterie', Lenkung: 'elv', Unterboden: 'abgas', Innenraum: 'combox', 'Räder und Bremsen': 'raeder' };
const teilVon = p => p.id === 'nox' || /nox/i.test(p.title || '') ? 'nox' : STELLE[p.spot];
const ZAHL = ['ganz', 'geld', 'dezimal'];
// Feld: [Schlüssel, Beschriftung, Typ, halbe Breite, Pflicht]. Die Zahlentypen erklärt zahl() in rechnen.js.
const FORM = {
  entries: { t: 'Logbucheintrag', f: [['type', 'Art', ARTEN, 1], ['date', 'Datum', 'date', 1], ['title', 'Titel', 'text', 0, 1], ['km', 'Kilometerstand', 'ganz', 1], ['cost', 'Kosten in €', 'geld', 1], ['shop', 'Werkstatt oder Shop', 'text'], ['text', 'Details oder Fehlercodes', 'area']] },
  issues: { t: 'Offener Punkt', f: [['title', 'Titel', 'text', 0, 1], ['spot', 'Stelle am Auto', ['Keine Angabe', ...Object.keys(STELLE)]], ['codes', 'Fehlercodes, mit Komma getrennt', 'text'], ['text', 'Einschätzung', 'area'], ['next', 'Nächster Schritt', 'text']] },
  fuel: { t: 'Tankung', f: [['date', 'Datum', 'date', 1, 1], ['km', 'Kilometerstand', 'ganz', 1, 1], ['liters', 'Liter', 'dezimal', 1, 1], ['price', 'Preis pro Liter in €', 'dezimal', 1], ['total', 'Gesamt in €', 'geld', 1], ['sort', 'Sorte', ['Super E10', 'Super E5', 'Super Plus', 'Premium'], 1], ['full', 'Vollgetankt?', VOLL], ['station', 'Tankstelle', 'text'], ['note', 'Notiz', 'text']] },
  wishes: { t: 'Wunsch', f: [['url', 'Link zum Artikel', 'text'], ['title', 'Artikel', 'text', 0, 1], ['price', 'Preis in €', 'geld', 1], ['type', 'Art', ['Teile', 'Umbau', 'Reifen', 'Zubehör'], 1], ['prio', 'Wann?', ['Als Nächstes', 'Bald', 'Irgendwann'], 1], ['status', 'Stand', ['Gewünscht', 'Bestellt', 'Gekauft'], 1], ['part', 'Teilenummer', 'text'], ['note', 'Notiz', 'area']] },
  dates: { t: 'Termin', f: [['title', 'Was?', 'text', 0, 1], ['due', 'Fällig am', 'date', 1], ['dueKm', 'Fällig bei km', 'ganz', 1], ['months', 'Alle … Monate', 'ganz', 1], ['everyKm', 'Alle … km', 'ganz', 1], ['note', 'Notiz', 'text']] },
  car: { t: 'Fahrzeugdaten', f: [['bought', 'Kaufdatum', 'date', 1], ['warranty', 'Gewährleistung bis', 'date', 1], ['hu', 'HU fällig', 'month', 1], ['plate', 'Kennzeichen', 'text', 1], ['vin', 'FIN', 'text'], ['dealer', 'Händler', 'text'], ['engine', 'Motor', 'text'], ['year', 'Baujahr', 'text', 1]] },
};
const S = { entries: null, issues: null, fuel: null, wishes: null, dates: null, car: null };
let db = null, offen = null, rueck = null, uhr, wahl = null;

// ---------- Bühne ----------
let halle = null, cockpit = null;
const dunkel = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches; };
const live = () => (S.issues || []).filter(i => i.status !== 'Erledigt');
function buehne() {
  try { halle = new Halle($('leinwand'), { ruhig: ruhig.matches }); } catch (e) { console.warn(e); $('laden').innerHTML = '<p>Dein Browser zeigt gerade kein 3D an. Die Akte funktioniert trotzdem.</p>'; return; }
  halle.thema(dunkel());
  const thema = () => halle.thema(dunkel()); new MutationObserver(thema).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', thema);
  const groesse = new ResizeObserver(() => halle.groesse($('buehne').clientWidth, $('buehne').clientHeight)); groesse.observe($('buehne'));
  halle.nach = markenSetzen;
  cockpit = new Cockpit(halle, { startMacktMucken: () => !S.issues || live().some(i => i.id === 'start') });
  let zuletzt = 0; const lauf = t => { requestAnimationFrame(lauf); const roh = (t - zuletzt) / 1000, dt = Math.min(0.05, roh); zuletzt = t; if (cockpit.aktiv) cockpit.schritt(dt); if (halle.bild(t, dt, cockpit.aktiv ? cockpit.m : null) && roh < 0.2) halle.messen(roh); };
  requestAnimationFrame(lauf);
  halle.laden(a => { [...$('laden').querySelectorAll('i')].forEach((x, i) => x.style.setProperty('--p', Math.min(100, Math.max(0, a * 300 - i * 100)) + '%')); })
    .then(async () => { await document.fonts?.load?.('600 40px Archivo').catch(() => 0); halle.kennzeichen(S.car?.plate); $('laden').classList.add('fertig'); if (!cockpit.aktiv) halle.einschalten(); marken(); })
    .catch(e => { console.warn(e); $('laden').innerHTML = '<p>Das 3D-Modell lädt gerade nicht. Seite neu laden hilft meistens.</p>'; });
}
function marken() {
  const nach = {}; for (const i of live()) { const t = teilVon(i); if (t) (nach[t] ??= []).push(i); }
  $('marken').innerHTML = Object.entries(nach).map(([t, a]) => `<button data-teil="${t}" class="${a.every(i => i.status === 'Beobachten') ? 'beob' : ''} ${a.some(i => i.id === wahl) && seite === 'punkte' ? 'an' : ''}" aria-label="${esc(a.map(i => i.title).join(', '))}" title="${esc(a.map(i => i.title).join(', '))}"><i>${a.length > 1 ? a.length : '!'}</i></button>`).join(''); halle?.neu();
}
function markenSetzen() {
  const L = [...$('marken').children].map(b => [b, ...halle.ort(PUNKTE[b.dataset.teil])]);
  // Marken, die sich überdecken, rücken auseinander
  for (let r = 0; r < 6; r++) for (const a of L) for (const b of L) { const dx = a[1] - b[1] || 0.5, dy = a[2] - b[2], d = Math.hypot(dx, dy); if (a !== b && d < 31) { const k = (31 - d) / 2 / d; a[1] += dx * k; a[2] += dy * k; b[1] -= dx * k; b[2] -= dy * k; } }
  for (const [b, x, y, da] of L) { b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; b.hidden = !da || x < 0 || y < 0 || x > halle.b || y > halle.h; }
}

// ---------- Bereiche ----------
const SEITEN = ['auto', 'fahren', 'tanken', 'kosten', 'wuensche', 'punkte', 'logbuch', 'fehler', 'termine'], AKTE = ['punkte', 'logbuch', 'fehler', 'termine'];
let seite = 'auto';
function gehe() {
  const h = location.hash.slice(1), neu = SEITEN.includes(h) ? h : 'auto', anders = neu !== seite; seite = neu; document.body.dataset.seite = neu; document.body.classList.toggle('akte', AKTE.includes(neu));
  for (const a of [...$('reiter').children, ...$('unter-reiter').children]) a.hash === '#' + neu || a.dataset.gruppe && AKTE.includes(neu) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (cockpit) { if (neu === 'fahren') { if (!cockpit.aktiv) cockpit.start(); } else cockpit.ende(); }
  if (neu !== 'fahren') zeigeTeil(); if (anders && neu !== 'fahren') { scrollTo(0, 0); kurven(); } marken();
}
const kurven = () => { if (seite === 'tanken') Seiten.tanken(S); if (seite === 'kosten') Seiten.kostenSeite(S, heute()); };   // Diagramme brauchen die sichtbare Breite
addEventListener('hashchange', gehe); let breite = innerWidth; addEventListener('resize', () => { if (innerWidth !== breite) { breite = innerWidth; kurven(); } });
$('ende').onclick = () => { location.hash = '#auto'; };
function zeigeTeil() { const p = seite === 'punkte' && (S.issues || []).find(i => i.id === wahl); const t = p ? teilVon(p) ?? null : null; if (halle && t !== halle.teil && halle.knoten) halle.zeige(t); $('zurueck').hidden = !t; }
$('zurueck').onclick = () => { wahl = null; punkte(); };

// ---------- Akte zeichnen ----------
const heute = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
const sortiert = () => [...(S.issues || [])].sort((a, b) => (a.status === 'Erledigt') - (b.status === 'Erledigt') || (a.order ?? 99) - (b.order ?? 99));
$('art').innerHTML = '<option value="">Alle Arten</option>' + ARTEN.map(t => `<option>${t}</option>`).join('');

function punkte() {
  if (!S.issues) return; const fok = document.activeElement?.closest?.('#punkte') ? document.activeElement.id : '';
  $('punkte').innerHTML = sortiert().map(i => { const an = i.id === wahl; return `<div class="punkt ${KLASSE[i.status] || ''}"><button id="p-${esc(i.id)}" data-punkt="${esc(i.id)}" aria-expanded="${an}"><b>${esc(i.title)}</b><small>${esc(i.status)}${STELLE[i.spot] ? ', ' + esc(i.spot) : ''}</small></button>${an ? `<article>${i.codes ? `<div class="codes">${String(i.codes).split(/,\s*(?=[0-9A-F]{4}\b)/).map(c => `<span>${esc(c)}</span>`).join('')}</div>` : ''}<p class="text">${esc(i.text)}</p>${i.next ? `<p class="schritt"><b>Nächster Schritt</b>${esc(i.next)}</p>` : ''}<div class="reihe"><select id="stand" data-stand="${esc(i.id)}" aria-label="Status">${STAND.map(s => `<option ${s === i.status ? 'selected' : ''}>${s}</option>`).join('')}</select><button id="pAendern" data-form="issues" data-id="${esc(i.id)}">Bearbeiten</button></div></article>` : ''}</div>`; }).join('') || '<p style="padding:18px 0">Keine offenen Punkte. Neue Auffälligkeiten kannst du oben hinzufügen.</p>';
  if (fok) $(fok)?.focus({ preventScroll: true }); zeigeTeil(); marken();
}
function zeichne() {
  const c = S.car || {}, E = S.entries || [];
  Seiten.tanken(S); Seiten.kostenSeite(S, heute()); Seiten.wuensche(S); Seiten.termine(S, heute()); Seiten.fehler(S);
  if (S.entries && S.fuel) {
    const T = tankBilanz(S.fuel), K = kosten(E, S.fuel, heute()), j = heute().slice(0, 4);
    $('verbrauch').textContent = T.schnitt ? T.schnitt.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '–'; $('verbrauchText').textContent = T.schnitt ? 'Liter auf 100 km' : 'Verbrauch, nach zwei Tankungen';
    $('ausgaben').textContent = K.diesesJahr ? K.diesesJahr.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }) : '–'; $('ausgabenText').textContent = 'Ausgaben ' + j;
  }
  if (S.entries) { const km = kmStand(E, S.fuel); $('km').textContent = km ? km.toLocaleString('de-DE') : 'offen'; }
  if (S.car) {
    $('unter').textContent = 'BMW E87' + (c.year ? ', Baujahr ' + c.year : ''); halle?.knoten && S.schild !== c.plate && halle.kennzeichen(c.plate); S.schild = c.plate;
    if (dt(c.warranty)) { const n = tageBis(c.warranty, heute()), voll = Math.max(0, Math.min(12, Math.ceil(n / 30.5))); $('tage').textContent = n < 0 ? 'vorbei' : n; $('tageText').textContent = n < 0 ? `Gewährleistung endete am ${dt(c.warranty)}` : `${n === 1 ? 'Tag' : 'Tage'} Gewährleistung, bis ${dt(c.warranty)}`; $('frist').innerHTML = Array.from({ length: 12 }, (_, i) => `<i style="${i < voll ? `background:var(--${i < 4 ? 'hell' : i < 8 ? 'blau' : 'rot'})` : ''}"></i>`).join(''); }
    else { $('tage').textContent = 'offen'; $('tageText').textContent = 'Gewährleistung, Datum fehlt'; $('frist').innerHTML = ''; }
    $('daten').innerHTML = FORM.car.f.map(([k, l, t]) => `<dt>${l}</dt><dd>${esc(t === 'date' ? dt(c[k]) : t === 'month' && c[k] ? c[k].split('-').reverse().join('/') : c[k]) || '<span class="leise">noch offen</span>'}</dd>`).join('');
  }
  if (S.issues) { const L = sortiert().filter(i => i.status !== 'Erledigt'); $('naechstesT').textContent = L.length ? `${L.length} ${L.length === 1 ? 'offener Punkt' : 'offene Punkte'}` : 'Nichts offen'; const D = S.dates ? Seiten.termineVon(S, heute()).filter(t => t.stand === 'zuspaet' || t.stand === 'bald') : [];
    $('naechstes').innerHTML = D.map(t => `<li class="faellig"><a href="#termine"><h3>${esc(t.title)}</h3><span>${esc(Seiten.faellig(t))}</span></a></li>`).join('') + L.slice(0, 5).map(i => `<li><a href="#punkte" data-zu="${esc(i.id)}"><h3>${esc(i.title)}</h3><span>${esc(i.next || i.status)}</span></a></li>`).join('') || (D.length ? '' : '<li style="padding:14px 0">Kein Problem eingetragen.</li>'); }
  punkte();
  if (S.entries) {
    const q = $('suche').value.toLowerCase(), f = $('art').value;
    const L = E.filter(e => (!f || e.type === f) && (!q || [e.title, e.text, e.type, e.shop, dt(e.date), e.km].join(' ').toLowerCase().includes(q))).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || 0) - (a.at || 0));
    $('summe').textContent = `${L.length} ${L.length === 1 ? 'Eintrag' : 'Einträge'}, erfasste Kosten ${eur(L.reduce((a, e) => a + (+e.cost || 0), 0))}`;
    $('logbuch').innerHTML = L.map(e => `<li><time>${dt(e.date) || 'Datum offen'}<small>${esc(e.type)}</small></time><div><h3>${esc(e.title)}</h3>${e.text ? `<p class="text">${esc(e.text)}</p>` : ''}<div class="fuss">${e.km ? `<span>${(+e.km).toLocaleString('de-DE')} km</span>` : ''}${e.cost ? `<span>${eur(+e.cost)}</span>` : ''}${e.shop ? `<span>${esc(e.shop)}</span>` : ''}<button class="link" data-form="entries" data-id="${esc(e.id)}">Bearbeiten</button></div></div></li>`).join('') || '<li><div>Kein passender Eintrag.</div></li>';
  }
}

// ---------- Formulare ----------
const alsFeld = (v, t) => v == null || v === '' ? '' : !ZAHL.includes(t) ? v : (+v).toLocaleString('de-DE', { maximumFractionDigits: 3, useGrouping: t === 'ganz' });
function oeffneForm(art, id, werte, danach) {
  const F = FORM[art], o = art === 'car' ? S.car || {} : (S[art] || []).find(x => x.id === id) || {}; offen = { art, id, alt: o, danach };
  $('fTitel').textContent = F.t; $('fFehler').textContent = $('fHilfe').textContent = ''; $('fWeg').hidden = !id || art === 'car';
  $('fFelder').innerHTML = F.f.map(([k, l, t, h, r]) => `<label class="${h ? 'halb' : ''}">${l}${Array.isArray(t) ? `<select id="f-${k}">${t.map(x => `<option>${x}</option>`).join('')}</select>` : t === 'area' ? `<textarea id="f-${k}"></textarea>` : `<input id="f-${k}" ${ZAHL.includes(t) ? `inputmode="${t === 'ganz' ? 'numeric' : 'decimal'}" autocomplete="off"` : `type="${t}"`} ${r ? 'required' : ''}>`}</label>`).join('');
  const letzte = art === 'fuel' && !id ? tankBilanz(S.fuel).L.at(-1) : null;   // Sorte und Tankstelle sind meistens gleich
  const start = { ...(letzte ? { sort: letzte.sort } : {}), ...(['entries', 'fuel'].includes(art) && !id ? { date: heute(), ...(art === 'entries' ? { type: 'Reparatur' } : {}) } : {}), ...o, ...werte };
  for (const [k, , t] of F.f) if (start[k] != null) $('f-' + k).value = werte?.roh ? start[k] : alsFeld(start[k], t);
  if (art === 'fuel') { const km = kmStand(S.entries, S.fuel); if (km) $('f-km').placeholder = 'zuletzt ' + km.toLocaleString('de-DE'); }
  if (art === 'fuel' && luecke(o)) for (const k of ['km', 'liters']) $('f-' + k).required = false;
  hilfe(); if (!$('dialog').open) $('dialog').showModal(); $('dialog').scrollTop = 0;
}
const lies = () => Object.fromEntries(FORM[offen.art].f.map(([k, , t]) => { const v = $('f-' + k).value.trim(); return [k, ZAHL.includes(t) ? zahl(v, t) : v]; }));
// Rechnet beim Tippen mit: Gesamtpreis, Strecke, Verbrauch und erkannte Fehlercodes
function hilfe() {
  if (!offen) return; const d = lies(); let t = '';
  if (offen.art === 'fuel') {
    const e = ergaenze(d); if (e.liters > 0 && e.total > 0) t = d.total ? `Macht ${e.price.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} € pro Liter.` : `Macht ${eur(e.total)}.`;
    if (d.km > 0 && d.liters > 0) { const f = tankBilanz([...(S.fuel || []).filter(x => x.id !== offen.id), { ...d, id: '*' }]).L.find(x => x.id === '*'); if (f.strecke) t += ` ${f.strecke.toLocaleString('de-DE')} km seit der letzten Tankung.`; if (f.verbrauch) t += ` Verbrauch ${f.verbrauch.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} l auf 100 km.`; }
  } else if (offen.art === 'entries' && d.type === 'Fehlerspeicher') { const c = [...codes(d.text).keys()]; t = c.length ? `Erkannt: ${c.join(', ')}` : 'Füg die Auslesung unten als Text ein, zum Beispiel „2AF4 Stickoxidsensor“.'; }
  $('fHilfe').textContent = t.trim();
}
$('formular').addEventListener('input', e => { if (e.target.id === 'f-url') { const l = ausLink(e.target.value); if (l && !$('f-title').value) $('f-title').value = l.titel; } hilfe(); });
// Importierte Tankungen dürfen auch ohne km-Stand oder Liter bleiben
const luecke = o => o.csv && (!o.km || !o.liters);
/** Was am Formular nicht stimmt, als Satz. Leer heißt: speichern. */
function mangel(art, d) {
  const F = FORM[art].f.find(([k]) => Number.isNaN(d[k])); if (F) return `Bei „${F[1]}“ bitte nur eine Zahl eintragen.`;
  if (art === 'fuel' && !luecke(offen.alt)) { if (!(d.liters > 0) || !(d.km > 0)) return 'Kilometerstand und Liter müssen größer als null sein.'; if (!d.price && !d.total) return 'Trag den Literpreis oder den Gesamtpreis ein.'; const p = ergaenze(d).price; if (p > 5 || p < 0.5) return `Das wären ${p.toLocaleString('de-DE', { maximumFractionDigits: 3 })} € pro Liter. Bitte prüf Liter und Preis.`; }
  if (art === 'wishes' && d.url && !ausLink(d.url)) return 'Der Link sieht nicht richtig aus. Kopier ihn am besten direkt aus dem Browser.';
  return '';
}
const ohneId = ({ id, ...r }) => r;
const setze = async (art, id, d) => { if (!db) throw new Error('kein Speicher'); await db.setze(art + '/' + id, d); };
function sage(t, zurueck) { $('hText').textContent = t; $('hZurueck').hidden = !zurueck; $('hinweis').hidden = false; clearTimeout(uhr); uhr = setTimeout(() => { $('hinweis').hidden = true; }, 9000); }

$('formular').addEventListener('submit', async ev => {
  ev.preventDefault(); const o = offen, neu = lies(), nein = mangel(o.art, neu); if (nein) { $('fFehler').textContent = nein; return; } $('fOk').disabled = true;
  try { const id = o.art === 'car' ? 'main' : (o.id ||= crypto.randomUUID()), d = { ...ohneId(o.alt), ...neu }; if (['entries', 'fuel', 'wishes'].includes(o.art)) d.at ??= Date.now(); if (o.art === 'fuel') Object.assign(d, ergaenze(d)); if (o.art === 'wishes') { const l = ausLink(d.url); d.url = l?.url || ''; d.shop = l?.shop || ''; } if (o.art === 'issues') { d.status ??= 'Offen'; wahl = id; } await setze(o.art, id, d); if (o.danach) await o.danach(d); offen = null; $('dialog').close(); if (o.art === 'issues') punkte(); }
  catch { $('fFehler').textContent = FEHLER; } finally { $('fOk').disabled = false; }
});
$('fAb').onclick = () => $('dialog').close(); $('dialog').addEventListener('close', () => { offen = null; });
$('fWeg').onclick = async () => { const o = offen; try { await db.loesche(o.art + '/' + o.id); $('dialog').close(); rueck = o; sage('Gelöscht.', true); } catch { $('fFehler').textContent = FEHLER; } };
$('hZurueck').onclick = async () => { try { if (rueck.tun) await rueck.tun(); else await setze(rueck.art, rueck.id, ohneId(rueck.alt)); $('hinweis').hidden = true; } catch { sage(FEHLER); } };
$('neuEintrag1').onclick = $('neuEintrag2').onclick = () => oeffneForm('entries'); $('neuPunkt').onclick = () => oeffneForm('issues'); $('autoAendern').onclick = () => oeffneForm('car');
$('suche').oninput = $('art').onchange = zeichne;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-form],[data-punkt],[data-teil],[data-zu],[data-kurve],button[data-gruppe],[data-suche],[data-gekauft],[data-erledigt],[data-vorschlag]'); if (!b) return; const d = b.dataset;
  if (d.form) oeffneForm(d.form, d.id, d.art && { type: d.art, ...(d.art === 'Fehlerspeicher' ? { title: 'Fehlerspeicher ausgelesen' } : {}) });
  else if (d.kurve) { Seiten.waehleKurve(d.kurve); Seiten.tanken(S); } else if (d.gruppe) { Seiten.waehleGruppe(d.gruppe); Seiten.kostenSeite(S, heute()); document.querySelector(`#kostenGruppen [data-gruppe="${d.gruppe}"]`)?.focus({ preventScroll: true }); }
  else if (d.suche) { $('suchFeld').value = d.suche; suchziele(); $('suchForm').scrollIntoView({ block: 'center', behavior: ruhig.matches ? 'auto' : 'smooth' }); }
  else if (d.gekauft) { const w = S.wishes.find(x => x.id === d.gekauft); oeffneForm('entries', null, { type: w.type || 'Teile', title: w.title, cost: w.price, shop: w.shop, text: [w.part && 'Teilenummer ' + w.part, w.url].filter(Boolean).join('\n') }, () => setze('wishes', w.id, { ...ohneId(w), status: 'Gekauft' })); $('fTitel').textContent = 'Kauf ins Logbuch übernehmen'; }
  else if (d.erledigt) { const t = S.dates.find(x => x.id === d.erledigt); oeffneForm('entries', null, { type: /tüv|\bhu\b/i.test(t.title) ? 'TÜV' : 'Wartung', title: t.title, km: kmStand(S.entries, S.fuel) || null }, x => { const n = naechster(ohneId(t), x.date || heute(), x.km); return n.due || n.dueKm ? setze('dates', t.id, n) : db.loesche('dates/' + t.id); }); $('fTitel').textContent = t.title + ' erledigt'; }
  else if (d.vorschlag) { const v = Seiten.VORSCHLAG[d.vorschlag], km = kmStand(S.entries, S.fuel); oeffneForm('dates', null, naechster(v, heute(), km)); $('fHilfe').textContent = 'Übliche Abstände als Vorschlag. Trag ein, wann es bei dir wirklich fällig ist.'; } else if (d.zu) { wahl = d.zu; punkte(); } else if (d.punkt) { wahl = wahl === d.punkt ? null : d.punkt; punkte(); }
  else { const a = live().filter(i => teilVon(i) === d.teil), k = a.findIndex(i => i.id === wahl); wahl = a[(k + 1) % a.length].id; if (seite !== 'punkte') location.hash = '#punkte'; else punkte(); setTimeout(() => $('p-' + wahl)?.scrollIntoView({ behavior: ruhig.matches ? 'auto' : 'smooth', block: 'center' }), 60); }
});
$('punkte').addEventListener('change', async e => { const id = e.target.dataset.stand, i = S.issues?.find(x => x.id === id); if (!i) return; try { await setze('issues', id, { ...ohneId(i), status: e.target.value }); } catch { $('meldung').textContent = FEHLER; zeichne(); } });

// ---------- Tankausgaben aus CSV ----------
let csv = null;
const csvZeilen = () => tankungenAus(csv, S.fuel, { immerVoll: $('csvVoll').value === 'ja', heute: heute() });
function csvLies(text) {
  $('csvFehler').textContent = ''; const c = erkenne(text);
  if (!c.daten.length || c.kopf.length < 2) { $('csvFehler').textContent = 'Darin sind keine Tabellenspalten zu erkennen. Ist das die richtige Datei?'; return; }
  csv = c; $('csvStart').hidden = true; $('csvPlan').hidden = false;
  $('csvSpalten').innerHTML = FELDER.map(([f, n]) => `<label class="halb">${n}<select data-feld="${f}"><option value="">Nicht vorhanden</option>${c.kopf.map((k, i) => `<option value="${i}"${c.spalten[f] === i ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select></label>`).join('');
  $('csvMehr').open = c.spalten.date == null || c.spalten.total == null && c.spalten.price == null; csvZeige(); $('csvDialog').scrollTop = 0;
}
function csvZeige() {
  csv.zeilen = csvZeilen(); const n = a => csv.zeilen.filter(z => z.art === a).length, zahlen = [[n('pruefen'), 'zu prüfen'], [n('doppelt'), 'schon im Tankbuch'], [n('fehler'), 'nicht lesbar']].filter(([k]) => k).map(([k, t]) => `${k} ${t}`);
  $('csvVollFeld').hidden = csv.spalten.full != null;
  $('csvText').textContent = `${csv.zeilen.length} Zeilen gelesen${zahlen.length ? ', davon ' + zahlen.join(', ') : ''}.` + (csv.spalten.date == null ? ' Wähl unten die Spalte mit dem Datum aus.' : csv.spalten.km == null || csv.spalten.liters == null ? ' Ohne Kilometerstand und Liter zählen die Tankungen nur bei den Kosten mit, nicht beim Verbrauch.' : '');
  $('csvListe').innerHTML = [...csv.zeilen].sort((a, b) => b.d.date.localeCompare(a.d.date) || (b.d.km || 0) - (a.d.km || 0)).map(({ nr, d, art, grund }) => `<li class="${art}"><label><input type="checkbox" data-nr="${nr}" ${art === 'neu' ? 'checked' : ''} ${art === 'fehler' ? 'disabled' : ''}><span><b>${dt(d.date) || 'Zeile ' + (nr + 1)}</b> ${esc([d.liters && d.liters.toLocaleString('de-DE') + ' l', d.total && eur(d.total), d.km && d.km.toLocaleString('de-DE') + ' km', d.station].filter(Boolean).join(', ') || csv.daten[nr].filter(Boolean).join(', ').slice(0, 80))}${grund ? `<small>${esc(grund)}</small>` : ''}</span></label></li>`).join('');
  csvKnopf();
}
const csvGewaehlt = () => [...$('csvListe').querySelectorAll('input:checked')].map(i => csv.zeilen[+i.dataset.nr].d);
function csvKnopf() { const n = csvGewaehlt().length; $('csvOk').disabled = !n; $('csvOk').textContent = n === 1 ? '1 Tankung importieren' : `${n} Tankungen importieren`; }
$('csvAuf').onclick = () => { if (!db || !S.fuel) { sage('Die Akte lädt noch. Versuch es gleich noch einmal.'); return; } csv = null; $('csvStart').hidden = false; $('csvPlan').hidden = true; $('csvFeld').value = $('csvDatei').value = $('csvFehler').textContent = ''; $('csvDialog').showModal(); };
$('csvZu').onclick = () => $('csvDialog').close(); $('csvWahl').onclick = () => $('csvDatei').click();
$('csvDatei').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { csvLies(csvText(new Uint8Array(await f.arrayBuffer()))); } catch (x) { $('csvFehler').textContent = /CSV/.test(x.message) ? x.message : 'Die Datei lässt sich nicht lesen.'; } e.target.value = ''; };
$('csvFeld').oninput = e => { if (e.target.value.includes('\n')) csvLies(e.target.value); };
$('csvSpalten').onchange = e => { const f = e.target.dataset.feld, v = e.target.value; if (v === '') delete csv.spalten[f]; else csv.spalten[f] = +v; csvZeige(); };
$('csvVoll').onchange = csvZeige; $('csvListe').onchange = csvKnopf;
$('csvOk').onclick = async () => {
  const D = csvGewaehlt(), ids = [], at = Date.now(); $('csvOk').disabled = true;
  try {
    for (const d of D) { const id = crypto.randomUUID(); await setze('fuel', id, { ...d, csv: 1, at }); ids.push(id); $('csvOk').textContent = `${ids.length} von ${D.length}`; }
    $('csvDialog').close(); rueck = { tun: async () => { for (const id of ids) await db.loesche('fuel/' + id); } }; sage(ids.length === 1 ? '1 Tankung importiert.' : `${ids.length} Tankungen importiert.`, true);
  } catch { csvZeige(); $('csvFehler').textContent = `Nach ${ids.length} von ${D.length} Tankungen abgebrochen. Tippe noch einmal auf Importieren, schon gespeicherte werden übersprungen.`; }
};

// ---------- Sicherung ----------
$('sichern').onclick = () => { const a = { 'car/main': S.car || {} }; for (const k of SAMMLUNGEN) for (const x of S[k] || []) a[k + '/' + x.id] = ohneId(x); $('siText').value = JSON.stringify(a, null, 1); $('siFehler').textContent = ''; $('siDatei').hidden = !speichern; $('sicherung').showModal(); };
$('siZu').onclick = () => $('sicherung').close();
$('siKopie').onclick = async () => { try { await navigator.clipboard.writeText($('siText').value); $('siKopie').textContent = 'Kopiert'; setTimeout(() => { $('siKopie').textContent = 'Kopieren'; }, 1800); } catch { $('siText').select(); $('siFehler').textContent = 'Kopieren ist gesperrt. Der Text ist markiert, du kannst ihn von Hand kopieren.'; } };
$('siDatei').onclick = () => sichere(`fahrzeugakte-${heute()}.json`, new Blob([$('siText').value], { type: 'application/json' }), 'siFehler');
$('siLesen').onclick = async () => { let d; try { d = pruefe($('siText').value); } catch { $('siFehler').textContent = 'Das ist keine gültige Sicherung. Bitte den ganzen Text einfügen.'; return; } try { for (const [p, w] of Object.entries(d)) await db.setze(p, w); $('sicherung').close(); sage('Sicherung eingespielt.'); } catch { $('siFehler').textContent = FEHLER; } };

// ---------- Dateien ----------
let speichern = null;   // auf claude.ai über dessen Speicherdialog, sonst als normaler Download
async function sichere(name, blob, wohin) { try { await speichern(name, blob); } catch (e) { console.warn(e); $(wohin).textContent = 'Die Datei wurde nicht gespeichert. Du kannst stattdessen den Text kopieren.'; } }
const herunterladen = async (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };

// ---------- Mängelliste ----------
$('mappe').onclick = () => { $('mappeText').textContent = alsText(zeilen(S, heute())); $('mappeFehler').textContent = ''; $('mappePdf').hidden = !speichern; $('mappeDialog').showModal(); };
$('mappeZu').onclick = () => $('mappeDialog').close(); $('mappePdf').onclick = () => sichere(`maengelliste-118i-${heute()}.pdf`, alsPdf(zeilen(S, heute())), 'mappeFehler');
$('mappeKopie').onclick = async () => { try { await navigator.clipboard.writeText($('mappeText').textContent); $('mappeKopie').textContent = 'Kopiert'; setTimeout(() => { $('mappeKopie').textContent = 'Text kopieren'; }, 1800); } catch { getSelection().selectAllChildren($('mappeText')); $('mappeFehler').textContent = 'Kopieren ist gesperrt. Der Text ist markiert, du kannst ihn von Hand kopieren.'; } };

// ---------- Wunschzettel ----------
$('linkForm').onsubmit = e => { e.preventDefault(); const l = ausLink($('linkFeld').value); if (!l) { sage('Das ist kein Link. Kopier die Adresse des Artikels aus dem Browser.'); return; } oeffneForm('wishes', null, { url: l.url, title: l.titel }); $('linkFeld').value = ''; $(l.titel ? 'f-price' : 'f-title').focus(); };
function suchziele() { const t = $('suchFeld').value.trim(); $('suchZiele').hidden = !t; if (t) $('suchZiele').innerHTML = `<p class="leise">„${esc(decodeURIComponent(suchwort(t)))}“ suchen bei</p><div class="chips">${Object.entries(SUCHE).map(([n, f]) => `<a class="knopf klein" href="${esc(f(suchwort(t)))}" target="_blank" rel="noopener noreferrer">${n}</a>`).join('')}</div>`; }
$('suchForm').onsubmit = e => { e.preventDefault(); suchziele(); }; $('suchFeld').oninput = suchziele;

// ---------- Start ----------
const weg = () => { if (!S.entries && !S.issues) $('meldung').textContent = 'Die gespeicherten Daten sind gerade nicht erreichbar. Bitte angemeldet bei claude.ai neu öffnen.'; };
async function start(alt) {
  if (alt?.wahl) wahl = alt.wahl; gehe();
  const warte = setTimeout(weg, 15000);
  try {
    db = await oeffne();
    for (const k of SAMMLUNGEN) db.sammlung(k, l => { clearTimeout(warte); $('meldung').textContent = ''; S[k] = l; zeichne(); }, weg);
    db.dokument('car/main', d => { S.car = d; zeichne(); }, weg);
    if (db.art === 'browser') speichern = herunterladen; else window.claude.use('downloads').then(d => { if (d) speichern = (filename, data) => d.save({ filename, data }); }).catch(() => 0);
    if (db.art === 'browser') { $('ort').textContent = 'Diese Akte liegt nur in diesem Browser. Mit „Daten sichern“ nimmst du sie auf ein anderes Gerät mit.'; navigator.storage?.persist?.().catch(() => 0); if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => 0); }
    if (alt?.art) { const t = setInterval(() => { if (S.car && SAMMLUNGEN.every(k => S[k])) { clearInterval(t); oeffneForm(alt.art, alt.id, { ...alt.v, roh: true }); } }, 200); }
  } catch (e) { console.warn(e); weg(); }
}
buehne();
const h = window.claude?.hot; h?.snapshot?.(() => ({ wahl, ...(offen ? { art: offen.art, id: offen.id, v: Object.fromEntries(FORM[offen.art].f.map(([k]) => [k, $('f-' + k).value])) } : {}) }));
h?.ready ? h.ready(start) : start(h?.data);
