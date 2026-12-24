import assert from 'node:assert/strict';
import { Motor, moment } from '../app/js/motor.js';
const lauf = (m, s, f = () => {}) => { for (let t = 0; t < s; t += 1 / 60) { f(t); m.schritt(1 / 60); } };
// Erster Start scheitert, zweiter läuft
{
  const log = []; const m = new Motor({ ersterStartScheitert: () => true, melde: (e, w) => log.push(e) });
  let max = 0; m.starten(); lauf(m, 3, () => { max = Math.max(max, m.rpm); });
  assert.equal(m.zustand, 'aus'); assert.ok(max > 900 && max < 1100, 'Drehzahl beim Fehlstart ' + max); assert.ok(log.includes('gestorben'));
  m.starten(); lauf(m, 4); assert.equal(m.zustand, 'laeuft'); assert.ok(Math.abs(m.rpm - 740) < 40, 'Leerlauf ' + m.rpm);
}
// Beschleunigung und Höchstgeschwindigkeit
{
  let s; const g = []; const m = new Motor({ melde: (e, w) => { if (e === 'sprint') s = w; if (e === 'schalten') g.push([w, Math.round(m.kmh), Math.round(m.rpm)]); } });
  m.starten(); lauf(m, 3); m.gas = 1; let spur = []; lauf(m, 14, t => { if (Math.floor(t * 2) !== Math.floor((t - 1 / 60) * 2)) spur.push(`${t.toFixed(1)}s G${m.gang} ${m.kmh.toFixed(0)}km/h ${m.rpm.toFixed(0)}`); });
  console.log(spur.join(' | ')); console.log('0-100', s?.toFixed(2), JSON.stringify(g)); lauf(m, 90); console.log('Vmax', m.kmh.toFixed(1), 'Gang', m.gang, m.rpm.toFixed(0));
  assert.ok(s > 8.2 && s < 9.2, '0-100 ' + s); assert.ok(m.kmh > 200 && m.kmh < 218, 'Vmax ' + m.kmh);
  m.gas = 0; m.bremse = 1; const w0 = m.weg; let t0 = 0; lauf(m, 9, t => { if (m.v > 0) t0 = t; }); console.log('Bremsweg', (m.weg - w0).toFixed(0), t0.toFixed(1)); m.bremse = 0; lauf(m, 3);
  assert.ok(m.v === 0 && m.zustand === 'laeuft' && Math.abs(m.rpm - 740) < 60, 'Stand ' + m.rpm + ' ' + m.v);
  m.gas = 1; lauf(m, 1.2, () => {}); m.gas = .25; lauf(m, 25); console.log('Viertelgas', m.gang, m.kmh.toFixed(0), m.rpm.toFixed(0)); assert.ok(m.gang >= 4 && m.rpm < 3000);
  m.stoppen(); lauf(m, 3); assert.equal(m.rpm, 0);
}
// Leerlauf mit Gas: Begrenzer; manuell schalten
{
  const m = new Motor(); m.auto = false; m.starten(); lauf(m, 3); m.gas = 1; let mx = 0; lauf(m, 3, () => { mx = Math.max(mx, m.rpm); }); console.log('Begrenzer', mx.toFixed(0)); assert.ok(mx > 6900 && mx < 7200);
  m.gas = 0; lauf(m, 3); m.schalten(1); lauf(m, 1); m.gas = .7; lauf(m, 4); assert.ok(m.v > 5); m.schalten(1); lauf(m, 2); assert.equal(m.gang, 2);
}
assert.ok(Math.abs(moment(6000) * 6000 / 9549 - 105) < .3);
console.log('ok');
