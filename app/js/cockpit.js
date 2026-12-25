// Fahrmodus: Rundinstrumente, Pedale, Schaltung, Tastatur und Ton.
import { Motor } from './motor.js';
import { Klang, ladeTon } from './klang.js';
import { FAHRBLICKE } from './halle.js';

const $ = id => document.getElementById(id), klemm = (x, a, b) => Math.min(b, Math.max(a, x));
const merke = { lies: k => { try { return localStorage.getItem('118i-' + k); } catch { return null; } }, setze: (k, v) => { try { localStorage.setItem('118i-' + k, v); } catch { /* ohne Speicher geht es auch */ } } };
const START = 135, SPANNE = 270;

function uhr(svg, { max, schritt, fein, rot, einheit, text }) {
  const p = (w, r) => { const a = (START + SPANNE * w / max) * Math.PI / 180; return [(Math.cos(a) * r).toFixed(2), (Math.sin(a) * r).toFixed(2)]; };
  let s = `<defs><radialGradient id="${svg.id}g" cy=".35"><stop offset="0" stop-color="#1b1d20"/><stop offset="1" stop-color="#060607"/></radialGradient><linearGradient id="${svg.id}r" x2="0" y2="1"><stop stop-color="#e8ebef"/><stop offset=".5" stop-color="#6d737b"/><stop offset="1" stop-color="#c3c8ce"/></linearGradient></defs><circle r="106" fill="url(#${svg.id}g)" stroke="url(#${svg.id}r)" stroke-width="5"/>`;
  if (rot) { const [a, b] = [p(rot, 94), p(max, 94)]; s += `<path d="M${a} A94 94 0 0 1 ${b}" fill="none" stroke="#e7222e" stroke-width="7"/>`; }
  for (let w = 0; w <= max + 1e-6; w += fein) { const g = Math.abs(w / schritt - Math.round(w / schritt)) < 1e-6, [x, y] = p(w, 98), [a, b] = p(w, g ? 84 : 91); s += `<path d="M${x} ${y}L${a} ${b}" stroke="${rot && w >= rot - 1e-6 ? '#ff5a63' : '#f4f5f6'}" stroke-width="${g ? 2.6 : 1.2}"/>`; }
  for (let w = 0; w <= max; w += text) { const [x, y] = p(w, 68); s += `<text x="${x}" y="${y}">${w}</text>`; }
  s += `<text class="einheit" y="-30">${einheit}</text><text class="wert" y="52"></text><g class="zeiger"><path d="M-20 -3.2 L86 -1 L86 1 L-20 3.2Z" fill="#ff4a1c"/><path d="M10 -1.6L86 -.4V.4L10 1.6Z" fill="#ffb08a"/></g><circle r="13" fill="#17191b" stroke="#3a3e43"/>`;
  svg.innerHTML = s; const z = svg.querySelector('.zeiger'), t = svg.querySelector('.wert'); let alt = '';
  return (w, wert) => { z.setAttribute('transform', `rotate(${(START + SPANNE * klemm(w / max, 0, 1.02)).toFixed(2)})`); if (wert !== alt) t.textContent = alt = wert; };
}

export class Cockpit {
  constructor(halle, { startMacktMucken }) {
    this.halle = halle; this.aktiv = false; this.kam = 0; this.tasten = new Set(); this.pedal = { gas: 0, bremse: 0 };
    this.tonAn = merke.lies('ton') !== 'aus'; this.best = +merke.lies('bestzeit') || 0;
    this.m = new Motor({ ersterStartScheitert: startMacktMucken, melde: (e, w) => this.ereignis(e, w) });
    this.tacho = uhr($('tacho'), { max: 240, schritt: 20, fein: 10, text: 40, einheit: 'km/h' });
    this.dreh = uhr($('dreh'), { max: 8, schritt: 1, fein: 0.5, rot: 7, text: 1, einheit: '× 1000/min' });
    this.knoepfe(); this.anzeige(true); this.schaltung(true); this.tonKnopf();
  }

  knoepfe() {
    $('zuendung').onclick = () => this.zuendung();
    $('kamera').onclick = () => this.kamera(); $('ton').onclick = () => { this.tonAn = !this.tonAn; merke.setze('ton', this.tonAn ? 'an' : 'aus'); this.tonKnopf(); if (this.tonAn) this.wecken(); };
    $('schaltAuto').onclick = () => this.schaltung(true); $('schaltHand').onclick = () => this.schaltung(false);
    $('hoch').onclick = () => this.gang(1); $('runter').onclick = () => this.gang(-1);
    for (const n of ['gas', 'bremse']) {
      const el = $(n), druck = e => { const r = el.getBoundingClientRect(); this.pedal[n] = klemm(1.12 - (e.clientY - r.top) / r.height, 0.18, 1); };
      el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); druck(e); if (n === 'gas') this.kalt(); });
      el.addEventListener('pointermove', e => { if (el.hasPointerCapture(e.pointerId)) druck(e); });
      for (const x of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(x, () => { this.pedal[n] = 0; });
      el.addEventListener('contextmenu', e => e.preventDefault());
      el.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.pedal[n] = 1; } });
      el.addEventListener('keyup', () => { this.pedal[n] = 0; }); el.addEventListener('blur', () => { this.pedal[n] = 0; });
    }
    const taste = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'bremse', KeyS: 'bremse' };
    addEventListener('keydown', e => {
      if (!this.aktiv || e.ctrlKey || e.metaKey || e.altKey) return;
      if (taste[e.code]) { e.preventDefault(); this.tasten.add(taste[e.code]); if (taste[e.code] === 'gas' && !e.repeat) this.kalt(); return; }
      if (e.repeat) return; const f = { KeyE: () => this.gang(1), KeyQ: () => this.gang(-1), KeyC: () => this.kamera(), KeyM: () => $('ton').click(), Escape: () => $('ende').click() }[e.code];
      if (f) { e.preventDefault(); f(); }
    });
    addEventListener('keyup', e => { if (taste[e.code]) this.tasten.delete(taste[e.code]); });
    addEventListener('blur', () => this.loslassen());
    document.addEventListener('visibilitychange', () => { this.loslassen(); if (document.hidden) this.ac?.suspend(); else if (this.aktiv && this.tonAn) this.ac?.resume(); });
  }
  loslassen() { this.tasten.clear(); this.pedal.gas = this.pedal.bremse = 0; }
  kalt() { if (this.m.zustand === 'aus') this.funk('Erst den Motor starten.', 2500); }

  start() {
    this.aktiv = true; $('cockpit').hidden = false; document.body.classList.add('faehrt'); this.m.reset(); this.kam = 0; $('kamera').textContent = FAHRBLICKE[0].name;
    ladeTon().catch(e => console.warn(e)); this.halle.modus(true); this.anzeige(true); this.funk(this.m.versuche ? '' : matchMedia('(pointer:fine)').matches ? 'Motor starten, dann mit Pfeil hoch oder W Gas geben. Q und E schalten.' : 'Motor starten, dann Gas gedrückt halten. Weiter oben am Pedal heißt mehr Gas.', 7000); $('zuendung').focus({ preventScroll: true });
  }
  ende() { if (!this.aktiv) return; this.aktiv = false; this.loslassen(); this.m.reset(); this.knopfStand(); $('cockpit').hidden = true; document.body.classList.remove('faehrt'); this.halle.modus(false); if (this.klang) { this.klang.setze(this.m); setTimeout(() => { if (!this.aktiv) this.ac.suspend(); }, 250); } }

  // Ton darf erst nach einem Tipp laufen, deshalb entsteht er beim ersten Start
  wecken() {
    if (!this.tonAn) return;
    try { if (!this.ac) { this.ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); if (navigator.audioSession) navigator.audioSession.type = 'playback'; this.klang = new Klang(this.ac); this.klang.fertig.catch(e => { console.warn(e); this.klang = this.ac = null; this.funk('Der Motorton ließ sich nicht laden. Beim nächsten Start versuche ich es noch mal.', 5000); }); } if (this.ac.state !== 'running') this.ac.resume(); }
    catch (e) { console.warn('Kein Ton:', e); this.klang = null; }
  }
  tonKnopf() { $('ton').textContent = this.tonAn ? 'Ton an' : 'Ton aus'; $('ton').setAttribute('aria-pressed', this.tonAn); if (this.klang) this.klang.aus.gain.setTargetAtTime(this.tonAn ? 0.9 : 0, this.ac.currentTime, 0.03); }

  zuendung() {
    this.wecken(); const m = this.m;
    if (m.zustand === 'laeuft') { if (m.v > 1.5) return this.funk('Erst anhalten, dann den Motor abstellen.', 2500); m.stoppen(); this.halle.licht(false); this.klang?.schlag(700, 0.12, 0.05); }
    else if (m.zustand === 'aus') { this.funk(''); this.halle.licht(true); m.starten(); }
    this.knopfStand();
  }
  gang(d) { if (this.m.auto) this.schaltung(false); this.m.schalten(d); }
  schaltung(auto) { this.m.auto = auto; $('schaltAuto').setAttribute('aria-pressed', auto); $('schaltHand').setAttribute('aria-pressed', !auto); $('wippe').hidden = auto; }
  kamera() { this.kam = (this.kam + 1) % FAHRBLICKE.length; $('kamera').textContent = FAHRBLICKE[this.kam].name; this.halle.fliege(FAHRBLICKE[this.kam], 800); }
  funk(t, ms = 5000) { clearTimeout(this.funkT); $('funk').textContent = t; if (t) this.funkT = setTimeout(() => { $('funk').textContent = ''; }, ms); }
  knopfStand() { const l = this.m.zustand === 'laeuft'; $('zuendung').classList.toggle('an', this.m.zustand !== 'aus'); $('zuendung').setAttribute('aria-label', l ? 'Motor abstellen' : 'Motor starten'); }

  ereignis(e, w) {
    const k = this.klang;
    if (e === 'anlasser') k?.anlasser();
    if (e === 'laeuft') this.funk(this.m.versuche === 2 && this.muckte ? 'Zweiter Anlauf, läuft einwandfrei.' : 'Motor läuft.', 2600);
    if (e === 'gestorben') { this.muckte = true; this.halle.licht(false); k?.gong(); this.funk('Kurz auf 1000, dann aus. Genau wie neulich. Noch mal starten.', 9000); }
    if (e === 'schalten') { k?.schlag(240, 0.22, 0.05); }
    if (e === 'gesperrt') this.funk('Zu schnell für diesen Gang.', 1800);
    if (e === 'sprint') { if (!this.best || w < this.best) { this.best = w; merke.setze('bestzeit', w.toFixed(3)); } }
    if (e === 'laeuft' || e === 'gestorben' || e === 'aus') this.knopfStand();
  }

  schritt(dt) {
    const m = this.m, z = n => Math.max(this.pedal[n], this.tasten.has(n) ? 1 : 0), zu = (a, b, v) => a + klemm(b - a, -v * dt, v * dt);
    m.gas = zu(m.gas, z('gas'), z('gas') > m.gas ? 5 : 9); m.bremse = zu(m.bremse, z('bremse'), z('bremse') > m.bremse ? 4 : 10);
    m.schritt(dt); this.klang?.setze(m, false);
    const b = m.bremse > 0.02; if (b !== this.bremst) { this.bremst = b; this.halle.licht(m.zustand !== 'aus', b ? 1 : 0); }
    this.anzeige();
  }
  anzeige(neu) {
    const m = this.m, r = m.rpm, v = m.kmh; if (neu) this.alt = {};
    this.tacho(v, String(Math.round(v))); this.dreh(r / 1000, String(Math.round(r / 50) * 50));
    const setze = (id, k, w, f) => { if (this.alt[k] !== w) { this.alt[k] = w; f($(id), w); } };
    setze('gang', 'g', m.gang || 'N', (e, w) => { e.textContent = w; });
    const st = r > 6750 ? 4 : r > 6350 ? 3 : r > 5800 ? 2 : r > 5200 ? 1 : 0;
    setze('blitz', 'b', st, (e, w) => { e.classList.toggle('voll', w > 3); [...e.children].forEach((x, i) => x.classList.toggle('an', i < w)); });
    setze('dsc', 'd', m.dsc > 0 && Math.floor(performance.now() / 110) % 2 === 0, (e, w) => e.classList.toggle('an', w));
    setze('gas', 'pg', m.gas.toFixed(2), (e, w) => e.style.setProperty('--druck', w)); setze('bremse', 'pb', m.bremse.toFixed(2), (e, w) => e.style.setProperty('--druck', w));
    const zahl = s => s.toFixed(1).replace('.', ',') + ' s', t = m.sprintZeit ? zahl(m.sprintZeit) : m.sprint && v > 1 && m.gas > 0 ? zahl(m.sprint) : '', u = t ? (m.sprintZeit ? `0 auf 100, Bestzeit ${zahl(this.best)}` : '0 auf 100') : this.best ? `Bestzeit 0 auf 100: ${zahl(this.best)}` : '';
    setze('sprint', 's', t + '|' + u, e => { e.textContent = t; const k = document.createElement('small'); k.textContent = u; e.append(k); });
  }
}
