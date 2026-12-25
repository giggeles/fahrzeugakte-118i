// Prüft den CSV-Import mit erfundenen Daten: node test/csv.test.mjs
import assert from 'node:assert/strict';
import * as C from '../app/js/csv.js';
import { tankBilanz, VOLL } from '../app/js/rechnen.js';
const lies = (t, alt, o) => { const e = C.erkenne(t); return { ...e, Z: C.tankungenAus(e, alt, o) }; };
const kern = z => [z.d.date, z.d.km, z.d.liters, z.d.price, z.d.total];

// Zahlen und Datum
for (const [t, soll] of [['1,789', 1.789], ['1.789 €/l', 1.789], ['€ 45.32', 45.32], ['1.234,56 €', 1234.56], ['1,234.56', 1234.56], ['-72,86 EUR', 72.86], ['40,5 l', 40.5], ['', null], ['-', null]]) assert.equal(C.wert(t), soll, t);
for (const [t, soll] of [['129.000', 129000], ['129,000 km', 129000], ['129000.0', 129000], ['1.129.000', 1129000], ['129 000', 129000]]) assert.equal(C.wert(t, true), soll, t);
assert.ok(Number.isNaN(C.wert('viel')));
for (const t of ['05.11.2026', '5.11.26', '2026-11-05', '2026-11-05 12:30', '05/11/2026', '5. November 2026', 'Do, 05.11.2026', '20261105', '46331', '05-11-2026', '5 Nov 2026']) assert.equal(C.tag(t), '2026-11-05', t);
assert.equal(C.tag('31.02.2026'), ''); assert.equal(C.tag('Summe'), ''); assert.equal(C.tag('3. März 2026'), '2026-03-03');

// Excel, deutsch, mit Summenzeile und Anführungszeichen
let r = lies('\ufeffDatum;KM-Stand;Menge (l);Preis pro Liter;Gesamtpreis;Tankstelle;Sorte;Voll\r\n05.11.2026;127.400;40,10;1,749;70,13;"Jet; Hauptstr.";Super E10;ja\r\n21.11.2026;128.010;43,20;1,769;76,42;"Die ""Freie""";Super;nein\r\n;;;;146,55;;;\r\n');
assert.deepEqual(kern(r.Z[0]), ['2026-11-05', 127400, 40.1, 1.749, 70.13]); assert.equal(r.Z[0].d.station, 'Jet; Hauptstr.'); assert.equal(r.Z[1].d.station, 'Die "Freie"');
assert.deepEqual(r.Z.map(z => z.art), ['neu', 'neu', 'fehler']); assert.deepEqual(r.Z.slice(0, 2).map(z => [z.d.sort, z.d.full]), [['Super E10', VOLL[0]], ['Super E5', VOLL[1]]]);

// Englische Tank-App mit mehreren Tabellen, „Price“ ist hier der Betrag
r = lies('"## Vehicle"\n"Name","Description"\n"Auto",""\n"## Log"\n"Data","Odo (km)","Fuel (litres)","Full","Price (optional)","l/100km (optional)","City (optional)","Notes (optional)","VolumePrice"\n"2026-11-21 08:00","128010.0","43.2","1","76.42","7.1","Ulm","","1.769"\n"2026-11-05 08:00","127400.0","40.1","0","70.13","0.0","","kalt","1.749"\n"## CostCategories"\n"1","Service"\n');
assert.equal(r.Z.length, 2); assert.deepEqual(kern(r.Z[0]), ['2026-11-21', 128010, 43.2, 1.769, 76.42]); assert.equal(r.Z[1].d.full, VOLL[1]); assert.equal(r.Z[1].d.note, 'kalt');

// FuelMe: „price“ ist der Betrag, „amount“ die Menge, Zeit in Weltzeit, Koordinaten bleiben draußen
r = lies('date,milage,price,amount,fullyFueled,missingPredecessor,withTrailer,tireType,fuelType,fuelCode,note,latitude,longitude,stationId\n2026-11-21T12:00:00.000Z,128010.0,76.4199,43.2,true,true,false,0,2,,,1.5,2.5,\n2026-11-05T12:00:00.000Z,127400.0,70.13,40.1,false,false,false,0,2,,,1.5,2.5,\n2026-11-01T12:00:00.000Z,127000.0,40,20.51282051282,false,true,false,0,1,,,1.5,2.5,\n');
assert.deepEqual(kern(r.Z[0]), ['2026-11-21', 128010, 43.2, 1.769, 76.42]); assert.deepEqual(r.Z.map(z => z.d.full), [VOLL[2], VOLL[1], VOLL[1]]); assert.equal(r.Z[2].d.davor, 1); assert.deepEqual(kern(r.Z[2]).slice(2), [20.51, 1.95, 40]); assert.ok(!/1\.5|2\.5/.test(JSON.stringify(r.Z.map(z => z.d))));

// Strecke und Verbrauch werden nicht für den km-Stand oder die Liter gehalten
r = lies('Datum;Kilometerstand;Distanz;Menge;Kraftstoffsorte;Kosten;Währung;Tankart;Bemerkung;Verbrauch\n05.11.2026;127400,00;500,00;40,10;Super E10;70,13;EUR;Volltankung;;8,02');
assert.deepEqual(kern(r.Z[0]), ['2026-11-05', 127400, 40.1, 1.749, 70.13]); assert.equal(r.Z[0].d.full, VOLL[0]);
r = lies('Datum;Gefahrene km;Liter;Preis\n05.11.2026;500;40,1;1,749'); assert.equal(r.spalten.km, undefined); assert.equal(r.Z[0].d.price, 1.749); assert.equal(r.Z[0].d.total, 70.13);

// Nur Datum und Betrag, Tabulator, ohne Überschrift, Monat vorn, Cent
r = lies('Datum\tBetrag\n05.11.2026\t-70,13 €\n21.11.2026\t76,42 €'); assert.deepEqual(r.Z.map(z => z.d.total), [70.13, 76.42]); assert.ok(r.Z.every(z => z.art === 'neu'));
r = lies('05.11.2026;127400;40,10;70,13;1,749\n21.11.2026;128010;43,20;76,42;1,769'); assert.deepEqual(kern(r.Z[1]), ['2026-11-21', 128010, 43.2, 1.769, 76.42]);
r = lies('Date,Liters,Cost\n11/05/2026,40.1,70.13\n11/21/2026,43.2,76.42'); assert.deepEqual(r.Z.map(z => z.d.date), ['2026-11-05', '2026-11-21']);
r = lies('Datum;Liter;Literpreis\n05.11.2026;40,1;174,9'); assert.equal(r.Z[0].d.price, 1.749);
r = lies('sep=;\nDatum;Liter;€\n05.11.2026;40,1;70,13'); assert.equal(r.Z[0].d.total, 70.13);

// Doppelte, Auffälliges, Zukunft
r = lies('Datum;km;Liter;Gesamt;Sorte\n05.11.2026;127400;40,1;70,13;\n05.11.2026;127400;40,1;70,13;\n06.11.2026;127900;4,1;70,13;\n07.11.2026;1000;40;60;Diesel\n01.01.2030;130000;40;70;\n08.11.2026;abc;40;60;', [{ date: '2026-11-05', liters: 40.1, price: 1.749 }], { heute: '2026-12-25' });
assert.deepEqual(r.Z.map(z => z.art), ['doppelt', 'doppelt', 'pruefen', 'pruefen', 'pruefen', 'fehler']);
r = lies('Datum;Liter;Gesamt\n05.11.2026;40,1;70,13\n05.11.2026;40,1;70,13'); assert.deepEqual(r.Z.map(z => z.art), ['neu', 'doppelt']);

// Zeichensätze
const T = 'Müller;1 €'; assert.equal(C.alsText(new TextEncoder().encode(T)), T); assert.equal(C.alsText(Uint8Array.from([0x4d, 0xfc, 0x6c, 0x6c, 0x65, 0x72, 0x3b, 0x31, 0x20, 0x80])), T);
assert.throws(() => C.alsText(Uint8Array.from([0x50, 0x4b, 3, 4])), /CSV/); assert.equal(C.zerlege('').length, 0);

// Verbrauch: Tankung ohne km zählt zur nächsten vollen, ohne Liter unterbricht sie
const F = [{ date: '2026-11-01', km: 1000, liters: 40, total: 70, full: 'Ja' }, { date: '2026-11-20', km: 2000, liters: 40, total: 70, full: 'Ja' }];
const v = x => tankBilanz([...F, { date: '2026-11-10', full: 'Ja', ...x }]).L.find(f => f.km === 2000).verbrauch;
assert.ok(Math.abs(v({ liters: 30, total: 50 }) - 7) < 1e-9); assert.equal(v({ total: 50 }), undefined); assert.equal(tankBilanz([...F, { date: '2026-11-10', total: 50 }]).preis, 1.75);
console.log('CSV-Import: alles ok');
