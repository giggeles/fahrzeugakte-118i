// Die Seiten Tanken, Kosten, Wünsche, Termine und Fehlerspeicher. Bekommen den Stand der Akte und füllen ihren Bereich.
import { tankBilanz, kosten, kmStand, terminStand, fehlerVerlauf, sicher, VOLL } from './rechnen.js';
import { diagramm } from './diagramm.js';

const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const dt = d => /^\d{4}-\d\d-\d\d$/.test(d || '') ? d.split('-').reverse().join('.') : '';
export const eur = n => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const glatt = n => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const z = (n, k = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: k, maximumFractionDigits: k });
const km = n => (+n).toLocaleString('de-DE') + ' km';
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const kachel = (wert, text) => `<div><b>${wert}</b><span>${text}</span></div>`;
const leer = (t, k) => `<div class="leerseite"><p>${t}</p>${k || ''}</div>`;

let gewaehlt = 'verbrauch';
export function tanken(S) {
  if (!S.fuel) return; const T = tankBilanz(S.fuel);
  $('tankZahlen').innerHTML = T.anzahl ? kachel(T.schnitt ? z(T.schnitt) : '–', T.schnitt ? 'Liter auf 100 km im Schnitt' : 'Verbrauch, ab der zweiten vollen Tankung') + kachel(T.je100 ? eur(T.je100) : T.preis ? z(T.preis, 3) + ' €' : '–', T.je100 ? 'Sprit auf 100 km' : 'pro Liter im Schnitt') + (T.schnitt ? kachel(T.preis ? z(T.preis, 3) + ' €' : '–', 'pro Liter im Schnitt') : '') + (T.schnitt || T.anzahl > 1 ? kachel(glatt(T.summe), `für ${T.anzahl} Tankungen`) : '') : '';
  const V = T.L.filter(f => f.verbrauch), P = T.L.filter(f => f.price); const kurve = V.length < 2 && P.length > 1 ? 'preis' : gewaehlt;
  const D = kurve === 'verbrauch' ? V : P, kurz = f => dt(f.date).slice(0, 6) || '';
  $('tankWahl').hidden = $('tankKurve').hidden = V.length < 2 && P.length < 2;
  for (const b of $('tankWahl').children) b.setAttribute('aria-pressed', b.dataset.kurve === kurve);
  if (D.length > 1) diagramm($('tankKurve'), D.slice(-24).map(f => kurve === 'verbrauch' ? { x: kurz(f), y: f.verbrauch, wert: z(f.verbrauch) + ' l auf 100 km', info: `${dt(f.date)}, ${km(f.weg)} gefahren` } : { x: kurz(f), y: f.price, wert: z(f.price, 3) + ' € pro Liter', info: [dt(f.date), f.station].filter(Boolean).join(', ') }), { name: kurve === 'verbrauch' ? 'Verbrauch je Tankung' : 'Literpreis je Tankung', zahl: n => z(n, kurve === 'verbrauch' ? (D.every(f => f.verbrauch) && Math.max(...D.map(f => f.verbrauch)) - Math.min(...D.map(f => f.verbrauch)) < 2 ? 1 : 0) : 2) });
  else $('tankKurve').innerHTML = '<p class="leise">Dafür fehlen noch Tankungen.</p>';
  $('tankListe').innerHTML = [...T.L].reverse().map(f => `<li><time>${dt(f.date) || 'Datum offen'}<small>${esc(f.sort || '')}</small></time><div><h3>${f.liters ? z(f.liters, 2) + ' l' + (f.total ? ' für ' + eur(f.total) : '') : f.total ? eur(f.total) : 'Menge offen'}</h3><div class="fuss">${f.verbrauch ? `<span class="stark">${z(f.verbrauch)} l/100 km</span>` : f.full === VOLL[1] ? '<span>Teilfüllung</span>' : ''}${f.price ? `<span>${z(f.price, 3)} €/l</span>` : ''}${f.km ? `<span>${km(f.km)}</span>` : ''}${f.station ? `<span>${esc(f.station)}</span>` : ''}<button class="link" data-form="fuel" data-id="${esc(f.id)}">Bearbeiten</button></div>${f.note ? `<p class="text">${esc(f.note)}</p>` : ''}</div></li>`).join('');
  $('tankLeer').innerHTML = T.anzahl ? '' : leer('Trag bei jeder Tankung km-Stand, Liter und Preis ein. Ab der zweiten vollen Tankung siehst du Verbrauch, Spritkosten und die Kurve.');
}
export const waehleKurve = k => { gewaehlt = k; };

let gruppe = '';
export const waehleGruppe = g => { gruppe = gruppe === g ? '' : g; };
export function kostenSeite(S, heute) {
  if (!S.entries || !S.fuel) return; const K = kosten(S.entries, S.fuel, heute), top = Math.max(1, ...K.gruppen.map(g => g.betrag)); if (!K.gruppen.some(g => g.name === gruppe)) gruppe = '';
  $('kostenZahlen').innerHTML = kachel(glatt(K.summe), 'insgesamt erfasst') + kachel(glatt(K.diesesJahr), 'davon ' + heute.slice(0, 4));
  $('kostenGruppen').innerHTML = K.gruppen.map(g => `<li><button data-gruppe="${g.name}" aria-pressed="${g.name === gruppe}"><span>${g.name}</span><b>${eur(g.betrag)}</b><i style="width:${(g.betrag / top * 100).toFixed(1)}%"></i></button></li>`).join('');
  const zeigen = K.monate.filter(m => m.betrag).length > 1; $('kostenMonateT').hidden = $('kostenMonate').hidden = !zeigen;
  if (zeigen) diagramm($('kostenMonate'), K.monate.map(m => ({ x: MON[+m.monat.slice(5) - 1], y: m.betrag, wert: eur(m.betrag), info: `${MON[+m.monat.slice(5) - 1]} ${m.monat.slice(0, 4)}` })), { art: 'saeulen', name: 'Ausgaben je Monat', zahl: n => n.toLocaleString('de-DE') });
  const L = K.P.filter(p => !gruppe || p.gruppe === gruppe);
  $('kostenListeT').hidden = !K.P.length; $('kostenListeT').textContent = gruppe || 'Alle Ausgaben';
  $('kostenListe').innerHTML = L.map(p => `<li><time>${dt(p.datum) || 'Datum offen'}<small>${esc(p.art)}</small></time><div class="zeile"><h3>${esc(p.titel)}</h3><b>${eur(p.betrag)}</b><div class="fuss">${p.shop ? `<span>${esc(p.shop)}</span>` : ''}${p.km ? `<span>${km(p.km)}</span>` : ''}<button class="link" data-form="${p.von}" data-id="${esc(p.id)}">Bearbeiten</button></div></div></li>`).join('');
  $('kostenLeer').innerHTML = K.P.length ? '' : leer('Werkstatt, Umbau, Teile, Versicherung und Sprit landen hier zusammen. Tankungen zählen automatisch mit.');
  const ohne = (S.entries || []).filter(e => ['Reparatur', 'Wartung', 'Umbau', 'Teile'].includes(e.type) && !e.cost);
  $('kostenOhne').innerHTML = ohne.length ? `<h2>Noch ohne Betrag</h2><p class="leise">Weißt du noch, was das gekostet hat?</p><div class="chips">${ohne.map(e => `<button data-form="entries" data-id="${esc(e.id)}">${esc(e.title)}</button>`).join('')}</div>` : '';
}

const PRIO = { 'Als Nächstes': 0, Bald: 1, Irgendwann: 2 };
export function wuensche(S) {
  if (!S.wishes) return; const offen = S.wishes.filter(w => w.status !== 'Gekauft'), summe = offen.reduce((a, w) => a + (+w.price || 0), 0);
  const zeile = w => { const u = sicher(w.url); return `<li class="${w.status === 'Gekauft' ? 'zu' : ''}"><div class="wkopf"><h3>${esc(w.title)}</h3>${w.price ? `<b>${eur(+w.price)}</b>` : ''}</div><div class="fuss"><span>${esc(w.type || 'Teile')}</span>${w.status === 'Bestellt' ? '<span class="stark">Bestellt</span>' : w.prio && w.status !== 'Gekauft' ? `<span>${esc(w.prio)}</span>` : ''}${w.part ? `<span>Nr. ${esc(w.part)}</span>` : ''}</div>${w.note ? `<p class="text">${esc(w.note)}</p>` : ''}<div class="wtaten">${u ? `<a class="knopf klein" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(w.shop || 'Artikel')} öffnen</a>` : ''}${w.status === 'Gekauft' ? '' : `<button class="klein" data-suche="${esc(w.part || w.title)}">Preise suchen</button><button class="klein" data-gekauft="${esc(w.id)}">Gekauft</button>`}<button class="link" data-form="wishes" data-id="${esc(w.id)}">Bearbeiten</button></div></li>`; };
  $('wunschSumme').textContent = offen.length ? `${offen.length} ${offen.length === 1 ? 'Wunsch' : 'Wünsche'}${summe ? ', zusammen ' + eur(summe) : ''}` : '';
  $('wunschListe').innerHTML = offen.sort((a, b) => (PRIO[a.prio] ?? 1) - (PRIO[b.prio] ?? 1) || (b.at || 0) - (a.at || 0)).map(zeile).join('');
  const weg = S.wishes.filter(w => w.status === 'Gekauft').sort((a, b) => (b.at || 0) - (a.at || 0)); $('wunschFertigT').hidden = !weg.length; $('wunschFertig').innerHTML = weg.map(zeile).join('');
  $('wunschLeer').innerHTML = S.wishes.length ? '' : leer('Noch nichts auf dem Zettel. Füg oben einen Link von eBay, Kleinanzeigen, Autodoc oder einem anderen Shop ein.');
}

export function faellig(t) {
  const a = []; const spaet = t.tage < 0 && t.tage != null || t.rest < 0 && t.rest != null; if (t.tage != null && !(spaet && t.tage >= 0)) a.push(t.tage < 0 ? `seit ${-t.tage} ${t.tage === -1 ? 'Tag' : 'Tagen'} überfällig` : t.tage === 0 ? 'heute' : t.tage < 60 ? `in ${t.tage} ${t.tage === 1 ? 'Tag' : 'Tagen'}` : `am ${dt(t.due)}`);
  if (t.rest != null) { if (!(spaet && t.rest >= 0)) a.push(t.rest < 0 ? `${km(-t.rest)} drüber` : `in ${km(t.rest)}`); } else if (t.dueKm) a.push('bei ' + km(t.dueKm)); return a.join(spaet ? ' und ' : ' oder ') || 'Fälligkeit offen';
}
export function termineVon(S, heute) {
  const stand = kmStand(S.entries, S.fuel), hu = S.car?.hu ? [{ id: '', title: 'TÜV (HU)', due: S.car.hu + '-28', auto: true }] : [], rang = { zuspaet: 0, bald: 1, gut: 2, offen: 3 };
  return [...hu.filter(() => !(S.dates || []).some(t => /tüv|\bhu\b/i.test(t.title))), ...(S.dates || [])].map(t => terminStand(t, stand, heute)).sort((a, b) => rang[a.stand] - rang[b.stand] || (a.due || '9').localeCompare(b.due || '9'));
}
/** Übliche Abstände als Vorschlag, im Formular änderbar. */
export const VORSCHLAG = [{ title: 'TÜV (HU)', months: 24 }, { title: 'Ölwechsel', months: 12, everyKm: 10000 }, { title: 'Bremsflüssigkeit', months: 24 }, { title: 'Zündkerzen', everyKm: 50000 }, { title: 'Luftfilter', everyKm: 20000 }, { title: 'Innenraumfilter', months: 12 }, { title: 'Reifenwechsel', months: 6 }];
export function termine(S, heute) {
  if (!S.dates) return; const T = termineVon(S, heute);
  $('terminListe').innerHTML = T.map(t => `<li class="${t.stand}"><div><h3>${esc(t.title)}</h3><p>${esc(faellig(t))}</p>${t.months || t.everyKm ? `<small>alle ${[t.months && `${t.months} Monate`, t.everyKm && km(t.everyKm)].filter(Boolean).join(' oder ')}${t.last ? `, zuletzt ${dt(t.last)}` : ''}</small>` : ''}${t.note ? `<small>${esc(t.note)}</small>` : ''}</div><div class="wtaten">${t.auto ? '<button class="link" data-form="car">Bearbeiten</button>' : `<button class="klein" data-erledigt="${esc(t.id)}">Erledigt</button><button class="link" data-form="dates" data-id="${esc(t.id)}">Bearbeiten</button>`}</div></li>`).join('');
  const da = T.map(t => t.title.toLowerCase()); $('terminVorschlag').innerHTML = VORSCHLAG.map((v, i) => da.some(d => d.includes(v.title.toLowerCase().split(' ')[0])) ? '' : `<button data-vorschlag="${i}">${v.title}</button>`).join('');
  $('terminVorschlagT').hidden = !$('terminVorschlag').children.length;
}

const WORT = { neu: 'Neu', 'wieder da': 'Wieder da', 'weiter da': 'Weiter da', gespeichert: 'Gespeichert', weg: 'Weg' };
export function fehler(S) {
  if (!S.entries) return; const { A, C } = fehlerVerlauf(S.entries), da = C.filter(c => c.stand !== 'weg'), n = A.length;
  $('fehlerText').textContent = !n ? 'Füg eine Auslesung als Text ein. Die Codes werden erkannt und mit der vorigen Auslesung verglichen.' : `${da.length} ${da.length === 1 ? 'Code' : 'Codes'} in der letzten Auslesung${dt(A.at(-1).datum) ? ' vom ' + dt(A.at(-1).datum) : ''}.${n === 1 ? ' Ab der zweiten Auslesung siehst du hier, was neu, weg oder wieder da ist.' : ''}`;
  $('fehlerListe').innerHTML = C.map(c => `<li class="${c.stand.replace(' ', '-')}"><b>${esc(c.code)}</b><div><span>${esc(c.text) || 'ohne Beschreibung'}</span><small>${c.erst === c.zuletzt ? dt(c.erst) || 'Datum offen' : `${dt(c.erst)} bis ${dt(c.zuletzt)}, in ${c.in.length} von ${n} Auslesungen`}</small></div><em>${WORT[c.stand]}</em></li>`).join('');
  $('fehlerAuslesungen').innerHTML = [...A].reverse().map(a => `<button data-form="entries" data-id="${esc(a.id)}">${dt(a.datum) || 'Datum offen'}, ${a.codes.size} Codes</button>`).join(''); $('fehlerAuslesungenT').hidden = !n;
}
