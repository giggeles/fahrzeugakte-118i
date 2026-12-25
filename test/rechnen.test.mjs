// Prüft die Rechnungen der Akte: node test/rechnen.test.mjs
import assert from 'node:assert/strict';
import * as R from '../app/js/rechnen.js';
const nah = (a, b, d = 0.005) => assert.ok(Math.abs(a - b) < d, `${a} statt ${b}`);

// Zahlen
for (const [t, art, soll] of [['129.000', 'ganz', 129000], ['129000', 'ganz', 129000], ['129.512 km', 'ganz', 129512], ['1,789', 'dezimal', 1.789], ['1.789', 'dezimal', 1.789], ['45,32', 'dezimal', 45.32], ['1.250', 'geld', 1250], ['1.250,50 €', 'geld', 1250.5], ['89.90', 'geld', 89.9], ['60', 'geld', 60], ['', 'geld', null]]) assert.equal(R.zahl(t, art), soll, `${t} als ${art}`);
assert.ok(Number.isNaN(R.zahl('abc')));

// Verbrauch von voll zu voll, Teilfüllung zählt mit, vergessene Tankung unterbricht
const F = [
  { id: 'd', km: 130500, liters: 40, price: 1.8, full: 'Ja', date: '2027-02-10' },
  { id: 'a', km: 129000, liters: 42, price: 1.75, full: 'Ja', date: '2027-01-01' },
  { id: 'b', km: 129300, liters: 20, total: 36, full: R.VOLL[1], date: '2027-01-10' },
  { id: 'c', km: 129600, liters: 25, price: 1.7, full: 'Ja', date: '2027-01-20' },
  { id: 'e', km: 132000, liters: 44, price: 1.8, full: R.VOLL[2], date: '2027-03-20' },
  { id: 'f', km: 132500, liters: 35, price: 1.8, full: 'Ja', date: '2027-04-01' }];
const B = R.tankBilanz(F), v = Object.fromEntries(B.L.map(f => [f.id, f.verbrauch]));
assert.equal(v.a, undefined); assert.equal(v.b, undefined); nah(v.c, 45 / 600 * 100); nah(v.d, 40 / 900 * 100); assert.equal(v.e, undefined); nah(v.f, 7);
nah(B.schnitt, (45 + 40 + 35) / (600 + 900 + 500) * 100); assert.equal(B.L.find(f => f.id === 'b').price, 1.8); nah(B.letzter, 7); nah(B.summe, 73.5 + 36 + 42.5 + 72 + 79.2 + 63);
assert.equal(R.tankBilanz([]).schnitt, null); assert.equal(R.tankBilanz(null).summe, 0);

// Kosten
const K = R.kosten([{ id: '1', type: 'Reparatur', cost: 400, date: '2027-03-05', title: 'Bremse' }, { id: '2', type: 'Umbau', cost: 250, date: '', title: 'Felgen' }, { id: '3', type: 'Notiz', cost: null }, { id: '4', type: 'TÜV', cost: 150, date: '2026-05-01' }], F, '2027-04-15');
nah(K.summe, 800 + B.summe); assert.equal(K.gruppen[0].name, 'Werkstatt'); assert.equal(K.ohneDatum, 1); assert.equal(K.monate.length, 12); assert.equal(K.monate.at(-1).monat, '2027-04'); assert.equal(K.monate[0].monat, '2026-05'); nah(K.monate[0].betrag, 150); nah(K.diesesJahr, 400 + B.summe);
assert.equal(R.kmStand([{ km: 129000 }, { km: null }], F), 132500);

// Termine
assert.equal(R.plusMonate('2027-01-31', 1), '2027-02-28'); assert.equal(R.plusMonate('2026-12-24', 24), '2028-12-24');
const s = (t, km = 130000) => R.terminStand(t, km, '2027-01-01').stand;
assert.equal(s({ due: '2027-01-20' }), 'bald'); assert.equal(s({ due: '2026-12-31' }), 'zuspaet'); assert.equal(s({ due: '2027-06-01' }), 'gut'); assert.equal(s({ dueKm: 130500 }), 'bald'); assert.equal(s({ dueKm: 129999 }), 'zuspaet'); assert.equal(s({ due: '2027-06-01', dueKm: 130900 }), 'bald'); assert.equal(s({}), 'offen');
const N = R.naechster({ title: 'Öl', months: 12, everyKm: 10000 }, '2027-01-05', 130100); assert.equal(N.due, '2028-01-05'); assert.equal(N.dueKm, 140100);

// Fehlercodes
const text = '12 Motor Elektronik: 2AF4 Stickoxidsensor elektrisch, 2AF2 Stickoxidsensor Lambda linear, 2DED Powermanagement Ruhestromüberwachung\n60 Kombi: A559 KL30g_f Abschaltung\nStand 2026, 129000 km, Drehzahl 1000 U/min\n5E20 Druck, Geber\nP0335 Kurbelwellensensor\n2782 Luftmasse';
const C = R.codes(text); assert.deepEqual([...C.keys()], ['2AF4', '2AF2', '2DED', 'A559', '5E20', 'P0335', '2782']); assert.equal(C.get('2AF4'), 'Stickoxidsensor elektrisch'); assert.equal(C.get('5E20'), 'Druck, Geber');
const V = R.fehlerVerlauf([{ id: 'x', type: 'Fehlerspeicher', date: '2026-08-11', text: '2AF4 NOx\nA559 KL30' }, { id: 'y', type: 'Fehlerspeicher', date: '2026-10-01', text: '2AF4 NOx' }, { id: 'z', type: 'Fehlerspeicher', date: '2026-12-25', text: '2AF4 NOx\nA559 KL30\n30E9 Lambda' }, { type: 'Notiz', text: 'FFF1 nein' }]);
assert.deepEqual(Object.fromEntries(V.C.map(c => [c.code, c.stand])), { '30E9': 'neu', A559: 'wieder da', '2AF4': 'weiter da' });

assert.equal(R.fehlerVerlauf([{ id: 'x', type: 'Fehlerspeicher', date: '2026-08-11', text: '2AF4 NOx' }, { id: 'y', type: 'Fehlerspeicher', date: '2026-09-01', text: '' }]).A.length, 1);
assert.equal(R.fehlerVerlauf([{ id: 'x', type: 'Fehlerspeicher', date: '2026-08-11', text: '2AF4 NOx' }, { id: 'y', type: 'Fehlerspeicher', date: '2026-09-01', text: 'Keine Fehler' }]).C[0].stand, 'weg');

// Links
let l = R.ausLink('Schau mal: BMW E87 Felgen 17 Zoll https://www.kleinanzeigen.de/s-anzeige/bmw-e87-styling-felgen/2712345678-223-1234?utm_source=x'); assert.equal(l.shop, 'Kleinanzeigen'); assert.ok(!l.url.includes('utm_')); assert.match(l.titel, /Felgen 17 Zoll/);
l = R.ausLink('https://www.kleinanzeigen.de/s-anzeige/bmw-e87-styling-felgen/2712345678-223-1234'); assert.equal(l.titel, 'BMW E87 styling felgen');
assert.equal(R.ausLink('https://www.ebay.de/itm/405547657613').shop, 'eBay'); assert.equal(R.ausLink('https://www.ebay.de/itm/405547657613').titel, ''); assert.equal(R.ausLink('kein link'), null); assert.equal(R.ausLink('www.leebmann24.de/bmw-teil-123/').shop, 'Leebmann24');
assert.equal(R.sicher('javascript:alert(1)'), ''); assert.equal(R.sicher('https://ebay.de/x'), 'https://ebay.de/x');
assert.equal(decodeURIComponent(R.suchwort('NOx-Sensor')), 'BMW E87 118i NOx-Sensor'); assert.equal(decodeURIComponent(R.suchwort('11 78 7 587 129')), '11 78 7 587 129');
console.log('ok');
