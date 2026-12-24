// Oberfläche der Akte: Bereiche, Formulare, Punkte am Auto, Logbuch.
import { Halle, PUNKTE } from './halle.js';
import { Cockpit } from './cockpit.js';
import { oeffne, pruefe } from './daten.js';

const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ruhig = matchMedia('(prefers-reduced-motion:reduce)');
const FEHLER = 'Das hat nicht geklappt, es wurde nichts gespeichert. Bitte noch einmal versuchen.';
const ARTEN = ['Fehlerspeicher', 'Problem', 'Reparatur', 'Wartung', 'Messung', 'Händler', 'Termin', 'Kosten', 'Notiz'], STAND = ['Offen', 'Beim Händler', 'Beobachten', 'Erledigt'];
const KLASSE = { 'Beim Händler': 'haendler', Beobachten: 'beob', Erledigt: 'zu' };
// Stelle am Auto → Bauteil im Modell. Bekannte Punkte haben ein eigenes Teil.
const STELLE = { Motorraum: 'motor', Kofferraum: 'batterie', Lenkung: 'elv', Unterboden: 'abgas', Innenraum: 'combox', 'Räder und Bremsen': 'raeder' };
const teilVon = p => p.id === 'nox' || /nox/i.test(p.title || '') ? 'nox' : STELLE[p.spot];
// Feld: [Schlüssel, Beschriftung, Typ, halbe Breite, Pflicht]
const FORM = {
  entries: { t: 'Logbucheintrag', f: [['type', 'Art', ARTEN, 1], ['date', 'Datum', 'date', 1], ['title', 'Titel', 'text', 0, 1], ['km', 'Kilometerstand', 'number', 1], ['cost', 'Kosten in €', 'number', 1], ['text', 'Details oder Fehlercodes', 'area']] },
  issues: { t: 'Offener Punkt', f: [['title', 'Titel', 'text', 0, 1], ['spot', 'Stelle am Auto', ['Keine Angabe', ...Object.keys(STELLE)]], ['codes', 'Fehlercodes, mit Komma getrennt', 'text'], ['text', 'Einschätzung', 'area'], ['next', 'Nächster Schritt', 'text']] },
  car: { t: 'Fahrzeugdaten', f: [['bought', 'Kaufdatum', 'date', 1], ['warranty', 'Gewährleistung bis', 'date', 1], ['hu', 'HU fällig', 'month', 1], ['plate', 'Kennzeichen', 'text', 1], ['vin', 'FIN', 'text'], ['dealer', 'Händler', 'text'], ['engine', 'Motor', 'text'], ['year', 'Baujahr', 'text', 1]] },
};
const S = { entries: null, issues: null, car: null };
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
let seite = 'auto';
function gehe() {
  const h = location.hash.slice(1), neu = ['auto', 'fahren', 'punkte', 'logbuch'].includes(h) ? h : 'auto', anders = neu !== seite; seite = neu; document.body.dataset.seite = neu;
  for (const a of $('reiter').children) a.hash === '#' + (neu) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (cockpit) { if (neu === 'fahren') { if (!cockpit.aktiv) cockpit.start(); } else cockpit.ende(); }
  if (neu !== 'fahren') zeigeTeil(); if (anders && neu !== 'fahren') scrollTo(0, 0); marken();
}
addEventListener('hashchange', gehe);
$('ende').onclick = () => { location.hash = '#auto'; };
function zeigeTeil() { const p = seite === 'punkte' && (S.issues || []).find(i => i.id === wahl); const t = p ? teilVon(p) ?? null : null; if (halle && t !== halle.teil && halle.knoten) halle.zeige(t); $('zurueck').hidden = !t; }
$('zurueck').onclick = () => { wahl = null; punkte(); };

// ---------- Akte zeichnen ----------
const dt = d => /^\d{4}-\d\d-\d\d$/.test(d || '') ? d.split('-').reverse().join('.') : '', eur = n => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const heute = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
const utc = s => { const [y, m, d] = s.split('-'); return Date.UTC(y, m - 1, d); };
const sortiert = () => [...(S.issues || [])].sort((a, b) => (a.status === 'Erledigt') - (b.status === 'Erledigt') || (a.order ?? 99) - (b.order ?? 99));
$('art').innerHTML = '<option value="">Alle Arten</option>' + ARTEN.map(t => `<option>${t}</option>`).join('');

function punkte() {
  if (!S.issues) return; const fok = document.activeElement?.closest?.('#punkte') ? document.activeElement.id : '';
  $('punkte').innerHTML = sortiert().map(i => { const an = i.id === wahl; return `<div class="punkt ${KLASSE[i.status] || ''}"><button id="p-${esc(i.id)}" data-punkt="${esc(i.id)}" aria-expanded="${an}"><b>${esc(i.title)}</b><small>${esc(i.status)}${STELLE[i.spot] ? ', ' + esc(i.spot) : ''}</small></button>${an ? `<article>${i.codes ? `<div class="codes">${String(i.codes).split(/,\s*(?=[0-9A-F]{4}\b)/).map(c => `<span>${esc(c)}</span>`).join('')}</div>` : ''}<p class="text">${esc(i.text)}</p>${i.next ? `<p class="schritt"><b>Nächster Schritt</b>${esc(i.next)}</p>` : ''}<div class="reihe"><select id="stand" data-stand="${esc(i.id)}" aria-label="Status">${STAND.map(s => `<option ${s === i.status ? 'selected' : ''}>${s}</option>`).join('')}</select><button id="pAendern" data-form="issues" data-id="${esc(i.id)}">Bearbeiten</button></div></article>` : ''}</div>`; }).join('') || '<p style="padding:18px 0">Keine offenen Punkte. Neue Auffälligkeiten kannst du oben hinzufügen.</p>';
  if (fok) $(fok)?.focus({ preventScroll: true }); zeigeTeil(); marken();
}
function zeichne() {
  const c = S.car || {}, E = S.entries || [];
  if (S.entries) { const km = Math.max(0, ...E.map(e => +e.km || 0)); $('km').textContent = km ? km.toLocaleString('de-DE') : 'offen'; }
  if (S.car) {
    $('unter').textContent = 'BMW E87' + (c.year ? ', Baujahr ' + c.year : ''); halle?.knoten && S.schild !== c.plate && halle.kennzeichen(c.plate); S.schild = c.plate;
    if (dt(c.warranty)) { const n = Math.round((utc(c.warranty) - utc(heute())) / 864e5), voll = Math.max(0, Math.min(12, Math.ceil(n / 30.5))); $('tage').textContent = n < 0 ? 'vorbei' : n; $('tageText').textContent = n < 0 ? `Gewährleistung endete am ${dt(c.warranty)}` : `${n === 1 ? 'Tag' : 'Tage'} Gewährleistung, bis ${dt(c.warranty)}`; $('frist').innerHTML = Array.from({ length: 12 }, (_, i) => `<i style="${i < voll ? `background:var(--${i < 4 ? 'hell' : i < 8 ? 'blau' : 'rot'})` : ''}"></i>`).join(''); }
    else { $('tage').textContent = 'offen'; $('tageText').textContent = 'Gewährleistung, Datum fehlt'; $('frist').innerHTML = ''; }
    $('daten').innerHTML = FORM.car.f.map(([k, l, t]) => `<dt>${l}</dt><dd>${esc(t === 'date' ? dt(c[k]) : t === 'month' && c[k] ? c[k].split('-').reverse().join('/') : c[k]) || '<span class="leise">noch offen</span>'}</dd>`).join('');
  }
  if (S.issues) { const L = sortiert().filter(i => i.status !== 'Erledigt'); $('naechstesT').textContent = L.length ? `${L.length} ${L.length === 1 ? 'offener Punkt' : 'offene Punkte'}` : 'Nichts offen'; $('naechstes').innerHTML = L.slice(0, 5).map(i => `<li><a href="#punkte" data-zu="${esc(i.id)}"><h3>${esc(i.title)}</h3><span>${esc(i.next || i.status)}</span></a></li>`).join('') || '<li style="padding:14px 0">Kein Problem eingetragen.</li>'; }
  punkte();
  if (S.entries) {
    const q = $('suche').value.toLowerCase(), f = $('art').value;
    const L = E.filter(e => (!f || e.type === f) && (!q || [e.title, e.text, e.type, dt(e.date), e.km].join(' ').toLowerCase().includes(q))).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || 0) - (a.at || 0));
    $('summe').textContent = `${L.length} ${L.length === 1 ? 'Eintrag' : 'Einträge'}, erfasste Kosten ${eur(L.reduce((a, e) => a + (+e.cost || 0), 0))}`;
    $('logbuch').innerHTML = L.map(e => `<li><time>${dt(e.date) || 'Datum offen'}<small>${esc(e.type)}</small></time><div><h3>${esc(e.title)}</h3>${e.text ? `<p class="text">${esc(e.text)}</p>` : ''}<div class="fuss">${e.km ? `<span>${(+e.km).toLocaleString('de-DE')} km</span>` : ''}${e.cost ? `<span>${eur(+e.cost)}</span>` : ''}<button class="link" data-form="entries" data-id="${esc(e.id)}">Bearbeiten</button></div></div></li>`).join('') || '<li><div>Kein passender Eintrag.</div></li>';
  }
}

// ---------- Formulare ----------
function oeffneForm(art, id, werte) {
  const F = FORM[art], o = art === 'car' ? S.car || {} : (S[art] || []).find(x => x.id === id) || {}; offen = { art, id, alt: o };
  $('fTitel').textContent = F.t; $('fFehler').textContent = ''; $('fWeg').hidden = !id || art === 'car';
  $('fFelder').innerHTML = F.f.map(([k, l, t, h, r]) => `<label class="${h ? 'halb' : ''}">${l}${Array.isArray(t) ? `<select id="f-${k}">${t.map(x => `<option>${x}</option>`).join('')}</select>` : t === 'area' ? `<textarea id="f-${k}"></textarea>` : `<input id="f-${k}" type="${t}" ${t === 'number' ? 'min="0" step="any" inputmode="decimal"' : ''} ${r ? 'required' : ''}>`}</label>`).join('');
  for (const [k] of F.f) { const v = werte ? werte[k] : o[k]; if (v != null) $('f-' + k).value = v; }
  if (art === 'entries' && !id && !werte) $('f-date').value = heute();
  if (!$('dialog').open) $('dialog').showModal();
}
const lies = () => Object.fromEntries(FORM[offen.art].f.map(([k, , t]) => { const v = $('f-' + k).value.trim(); return [k, t === 'number' ? (v === '' ? null : +v) : v]; }));
const ohneId = ({ id, ...r }) => r;
const setze = async (art, id, d) => { if (!db) throw new Error('kein Speicher'); await db.setze(art + '/' + id, d); };
function sage(t, zurueck) { $('hText').textContent = t; $('hZurueck').hidden = !zurueck; $('hinweis').hidden = false; clearTimeout(uhr); uhr = setTimeout(() => { $('hinweis').hidden = true; }, 9000); }

$('formular').addEventListener('submit', async ev => {
  ev.preventDefault(); const o = offen; $('fOk').disabled = true;
  try { const id = o.art === 'car' ? 'main' : o.id || crypto.randomUUID(), d = { ...ohneId(o.alt), ...lies() }; if (o.art === 'entries') d.at ??= Date.now(); if (o.art === 'issues') { d.status ??= 'Offen'; wahl = id; } await setze(o.art, id, d); offen = null; $('dialog').close(); if (o.art === 'issues') punkte(); }
  catch { $('fFehler').textContent = FEHLER; } finally { $('fOk').disabled = false; }
});
$('fAb').onclick = () => $('dialog').close(); $('dialog').addEventListener('close', () => { offen = null; });
$('fWeg').onclick = async () => { const o = offen; try { await db.loesche(o.art + '/' + o.id); $('dialog').close(); rueck = o; sage('Gelöscht.', true); } catch { $('fFehler').textContent = FEHLER; } };
$('hZurueck').onclick = async () => { try { await setze(rueck.art, rueck.id, ohneId(rueck.alt)); $('hinweis').hidden = true; } catch { sage(FEHLER); } };
$('neuEintrag1').onclick = $('neuEintrag2').onclick = () => oeffneForm('entries'); $('neuPunkt').onclick = () => oeffneForm('issues'); $('autoAendern').onclick = () => oeffneForm('car');
$('suche').oninput = $('art').onchange = zeichne;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-form],[data-punkt],[data-teil],[data-zu]'); if (!b) return; const d = b.dataset;
  if (d.form) oeffneForm(d.form, d.id); else if (d.zu) { wahl = d.zu; punkte(); } else if (d.punkt) { wahl = wahl === d.punkt ? null : d.punkt; punkte(); }
  else { const a = live().filter(i => teilVon(i) === d.teil), k = a.findIndex(i => i.id === wahl); wahl = a[(k + 1) % a.length].id; if (seite !== 'punkte') location.hash = '#punkte'; else punkte(); setTimeout(() => $('p-' + wahl)?.scrollIntoView({ behavior: ruhig.matches ? 'auto' : 'smooth', block: 'center' }), 60); }
});
$('punkte').addEventListener('change', async e => { const id = e.target.dataset.stand, i = S.issues?.find(x => x.id === id); if (!i) return; try { await setze('issues', id, { ...ohneId(i), status: e.target.value }); } catch { $('meldung').textContent = FEHLER; zeichne(); } });

// ---------- Sicherung ----------
$('sichern').onclick = () => { const a = { 'car/main': S.car || {} }; for (const k of ['issues', 'entries']) for (const x of S[k] || []) a[k + '/' + x.id] = ohneId(x); $('siText').value = JSON.stringify(a, null, 1); $('siFehler').textContent = ''; $('siDatei').hidden = db?.art !== 'browser'; $('sicherung').showModal(); };
$('siZu').onclick = () => $('sicherung').close();
$('siKopie').onclick = async () => { try { await navigator.clipboard.writeText($('siText').value); $('siKopie').textContent = 'Kopiert'; setTimeout(() => { $('siKopie').textContent = 'Kopieren'; }, 1800); } catch { $('siText').select(); $('siFehler').textContent = 'Kopieren ist gesperrt. Der Text ist markiert, du kannst ihn von Hand kopieren.'; } };
$('siDatei').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('siText').value], { type: 'application/json' })); a.download = `fahrzeugakte-${heute()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
$('siLesen').onclick = async () => { let d; try { d = pruefe($('siText').value); } catch { $('siFehler').textContent = 'Das ist keine gültige Sicherung. Bitte den ganzen Text einfügen.'; return; } try { for (const [p, w] of Object.entries(d)) await db.setze(p, w); $('sicherung').close(); sage('Sicherung eingespielt.'); } catch { $('siFehler').textContent = FEHLER; } };

// ---------- Start ----------
const weg = () => { if (!S.entries && !S.issues) $('meldung').textContent = 'Die gespeicherten Daten sind gerade nicht erreichbar. Bitte angemeldet bei claude.ai neu öffnen.'; };
async function start(alt) {
  if (alt?.wahl) wahl = alt.wahl; gehe();
  const warte = setTimeout(weg, 15000);
  try {
    db = await oeffne();
    for (const k of ['entries', 'issues']) db.sammlung(k, l => { clearTimeout(warte); $('meldung').textContent = ''; S[k] = l; zeichne(); }, weg);
    db.dokument('car/main', d => { S.car = d; zeichne(); }, weg);
    if (db.art === 'browser') { $('ort').textContent = 'Diese Akte liegt nur in diesem Browser. Mit „Daten sichern“ nimmst du sie auf ein anderes Gerät mit.'; if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => 0); }
    if (alt?.art) { const t = setInterval(() => { if (S.car && S.entries && S.issues) { clearInterval(t); oeffneForm(alt.art, alt.id, alt.v); } }, 200); }
  } catch (e) { console.warn(e); weg(); }
}
buehne();
const h = window.claude?.hot; h?.snapshot?.(() => ({ wahl, ...(offen ? { art: offen.art, id: offen.id, v: lies() } : {}) }));
h?.ready ? h.ready(start) : start(h?.data);
