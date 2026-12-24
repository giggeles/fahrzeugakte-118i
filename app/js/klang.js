// Motorklang des N43: komplett berechnet, keine Aufnahme.
// Für mehrere Drehzahlen entsteht je eine Schleife unter Last und im Schub. Beim Fahren
// laufen alle Schleifen phasengleich mit und werden nach Drehzahl und Last überblendet.

const STUETZEN = [700, 1050, 1550, 2250, 3200, 4400, 5800, 7000];
const TAU = Math.PI * 2;

function zufall(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Zustandsvariablenfilter, zwei Durchläufe machen die Schleife nahtlos
function filter(x, art, f, q, sr) {
  const g = Math.tan(Math.PI * Math.min(f, sr * 0.45) / sr), k = 1 / q, a = 1 / (1 + g * (g + k)), y = new Float32Array(x.length);
  let b1 = 0, b2 = 0;
  for (let r = 0; r < 2; r++) for (let i = 0; i < x.length; i++) {
    const v3 = x[i] - b2, v1 = a * b1 + g * a * v3, v2 = b2 + g * a * b1 + g * g * a * v3;
    b1 = 2 * v1 - b1; b2 = 2 * v2 - b2;
    y[i] = art === 'tief' ? v2 : art === 'band' ? k * v1 : x[i] - k * v1 - v2;
  }
  return y;
}

/** Eine Schleife mit ganzer Zahl von Arbeitsspielen (720 Grad Kurbelwinkel). */
export function schleife(rpm, last, sr = 44100) {
  const spiele = Math.max(6, Math.round(rpm / 120 * 1.15)), n = Math.round(spiele * 120 / rpm * sr), r = zufall(rpm * 7 + last * 31 + 5);
  const T = n / spiele, puls = new Float32Array(n), saug = new Float32Array(n), tick = new Float32Array(n), rausch = new Float32Array(n);
  const folge = [0, 2, 3, 1];                       // Zündfolge 1-3-4-2
  const staerke = [1, 0.86, 1.12, 0.93], versatz = [0, 0.006, -0.005, 0.004];
  const dauer = 0.0008 + 1.9 / rpm;                 // Auslassstoß, bei hoher Drehzahl kürzer
  for (let s = 0; s < spiele; s++) for (let z = 0; z < 4; z++) {
    const zyl = folge[z], t0 = (s + z / 4 + versatz[zyl]) * T, amp = staerke[zyl] * (1 + (r() - 0.5) * (last ? 0.07 : 0.22) * (rpm < 1300 ? 1.7 : 1));
    // Auslass: steiler Vorauslassstoß, dann Ausschieben
    const L = Math.min(T * 0.6, dauer * sr * 7);
    for (let i = 0; i < L; i++) {
      const t = i / sr / dauer, h = t < 0.22 ? Math.sin(t / 0.22 * Math.PI / 2) : Math.exp(-(t - 0.22) * 1.25) * (1 - 0.42 * Math.sin(Math.min(t, 5) * 1.9));
      puls[((t0 + i) | 0) % n] += amp * h;
    }
    // Ansaugen: weiche Halbwelle, unter Last deutlich hörbar
    const a0 = t0 + T * 0.5, La = T * 0.25;
    for (let i = 0; i < La; i++) saug[((a0 + i) | 0) % n] -= Math.sin(i / La * Math.PI) ** 2 * (0.9 + 0.2 * zyl / 3);
    // Piezo-Injektoren: zwei bis drei harte Klicks je Verbrennung, typisch für den Direkteinspritzer
    const klicks = rpm < 1300 ? [0, 0.0011, 0.0026] : [0, 0.0012];
    for (const [j, d] of klicks.entries()) {
      const k0 = t0 - T * 0.055 + d * sr, f = 3300 + 420 * zyl + j * 700, g = (1 - j * 0.24) * (0.8 + 0.3 * r());
      for (let i = 0; i < 0.0034 * sr; i++) tick[((k0 + i + n) | 0) % n] += g * Math.exp(-i / sr / 0.00052) * (Math.sin(TAU * f * i / sr) + 0.55 * Math.sin(TAU * f * 1.93 * i / sr + 1));
    }
    // Ventile setzen auf
    for (const [ph, g] of [[0.36, 0.34], [0.80, 0.26]]) { const k0 = t0 + ph * T; for (let i = 0; i < 0.003 * sr; i++) tick[((k0 + i) | 0) % n] += g * (0.6 + 0.6 * r()) * Math.exp(-i / sr / 0.0007) * Math.sin(TAU * 2100 * i / sr); }
  }
  // Hochdruckpumpe: drei Stöße je Nockenwellenumdrehung
  for (let k = 0; k < spiele * 3; k++) { const k0 = (k / 3 + 0.05) * T; for (let i = 0; i < 0.004 * sr; i++) tick[((k0 + i) | 0) % n] += 0.42 * Math.exp(-i / sr / 0.0009) * Math.sin(TAU * 1450 * i / sr); }
  let m = 0; for (const x of puls) m += x; m /= n;
  for (let i = 0; i < n; i++) { rausch[i] = (r() * 2 - 1); }

  // Abgasanlage: Rohrstück mit Reflexion (Kammfilter), Resonatoren, Endschalldämpfer
  const rohr = new Float32Array(n), d1 = Math.round(0.0063 * sr), d2 = Math.round(0.0171 * sr);
  const st = filter(rausch, 'band', 900, 0.6, sr);
  for (let i = 0; i < n; i++) puls[i] = (puls[i] - m) * (1 + st[i] * (last ? 0.85 : 0.5));
  for (let runde = 0; runde < 3; runde++) for (let i = 0; i < n; i++) rohr[i] = puls[i] - 0.44 * rohr[(i - d1 + n) % n] + 0.26 * rohr[(i - d2 + n) % n];
  const u = Math.min(1, (rpm - 700) / 6300);
  const tief = filter(rohr, 'tief', 170 + 200 * u, 0.9, sr), mitte = filter(rohr, 'band', 330 + 330 * u, 0.9, sr), rau = filter(rohr, 'band', 1150 + 700 * u, 0.7, sr);
  const ansaug = filter(saug, 'band', 215 + 210 * u, 1.3, sr), zisch = filter(rausch, 'band', 1500 + 1200 * u, 0.5, sr);
  const metall = filter(tick, 'hoch', 1100, 0.7, sr);
  // Steuerkette und Nebenaggregate: leises Singen, an die Kurbelwelle gebunden
  const y = new Float32Array(n), umdr = spiele * 2;
  const g = last
    ? { t: 1.0, m: 0.62 + 1.1 * u, r: 0.16 + 1.9 * u * u, a: 0.55 + 0.5 * u, z: 0.012 + 0.035 * u, k: 0.42 - 0.26 * u, s: 0.010 + 0.018 * u }
    : { t: 0.72, m: 0.34 + 0.7 * u, r: 0.09 + 0.9 * u * u, a: 0.10, z: 0.008 + 0.014 * u, k: 0.58 - 0.30 * u, s: 0.014 + 0.022 * u };
  for (let i = 0; i < n; i++) {
    const w = TAU * umdr * i / n;
    y[i] = g.t * tief[i] + g.m * mitte[i] + g.r * rau[i] + g.a * ansaug[i] * (1 + 0.5 * st[i]) + g.z * zisch[i] * (1 + saug[i]) + g.k * metall[i]
      + g.s * (Math.sin(w * 21) * (1 + 0.4 * Math.sin(w)) + 0.6 * Math.sin(w * 42 + 0.4) + 0.4 * Math.sin(w * 13));
  }
  // Gleichanteil weg, leichte Sättigung, auf gleiche Lautheit bringen
  let mw = 0, q = 0; for (const x of y) mw += x; mw /= n; for (let i = 0; i < n; i++) { y[i] -= mw; q += y[i] * y[i]; }
  const ziel = (last ? 0.17 : 0.105) * (0.62 + 0.38 * u), k = ziel / Math.sqrt(q / n);
  const harsch = last ? 1.5 + 3.2 * u : 1.3 + u, schief = last ? 0.18 : 0.08;   // Sättigung bringt die rauen Obertöne
  q = 0; mw = 0; for (let i = 0; i < n; i++) { y[i] = Math.tanh(y[i] * k * harsch + schief); mw += y[i]; } mw /= n;
  for (let i = 0; i < n; i++) { y[i] -= mw; q += y[i] * y[i]; }
  const e = ziel / Math.sqrt(q / n); for (let i = 0; i < n; i++) y[i] *= e;
  return y;
}

const puffer = (ac, y) => { const b = ac.createBuffer(1, y.length, ac.sampleRate); b.copyToChannel(y, 0); return b; };
function rauschPuffer(ac, s) { const y = new Float32Array(ac.sampleRate * s), r = zufall(9); for (let i = 0; i < y.length; i++) y[i] = r() * 2 - 1; return puffer(ac, y); }

export class Klang {
  constructor(ac) {
    this.ac = ac;
    this.aus = ac.createGain(); this.aus.gain.value = 0.9;
    const pressen = ac.createDynamicsCompressor(); pressen.threshold.value = -14; pressen.ratio.value = 3.5; pressen.attack.value = 0.004; pressen.release.value = 0.12;
    this.aus.connect(pressen).connect(ac.destination);
    this.motor = ac.createGain(); this.motor.gain.value = 0;
    this.dach = ac.createBiquadFilter(); this.dach.type = 'highshelf'; this.dach.frequency.value = 2600; this.dach.gain.value = 0;
    this.motor.connect(this.dach).connect(this.aus);
    const t = ac.currentTime + 0.03;
    this.lagen = STUETZEN.flatMap(rpm => [1, 0].map(last => {
      const q = ac.createBufferSource(), g = ac.createGain();
      q.buffer = puffer(ac, schleife(rpm, last, ac.sampleRate)); q.loop = true; g.gain.value = 0; q.connect(g).connect(this.motor); q.start(t);
      return { rpm, last, q, g };
    }));
    const rauschen = rauschPuffer(ac, 2.3), ton = (typ, f, guete) => { const q = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); q.buffer = rauschen; q.loop = true; b.type = typ; b.frequency.value = f; b.Q.value = guete; g.gain.value = 0; q.connect(b).connect(g).connect(this.aus); q.start(); return { b, g }; };
    this.wind = ton('bandpass', 500, 0.4); this.reifen = ton('lowpass', 210, 0.7); this.quietsch = ton('bandpass', 1500, 5);
    this.rauschen = rauschen; this.lastG = 0;
  }
  /** Jeden Frame aufrufen. innen dämpft wie im Innenraum. */
  setze(m, innen = false) {
    const ac = this.ac, t = ac.currentTime, rpm = m.rpm, zuend = m.zustand === 'laeuft' || (m.zustand === 'stirbt' && rpm > 350);
    this.lastG += (Math.max(0, m.cut ? 0 : m.last) - this.lastG) * 0.35;
    const L = Math.min(1, this.lastG * 1.25), x = Math.max(rpm, 60);
    let i = 0; while (i < STUETZEN.length - 2 && x > STUETZEN[i + 1]) i++;
    const f = Math.min(1, Math.max(0, (Math.log(x) - Math.log(STUETZEN[i])) / (Math.log(STUETZEN[i + 1]) - Math.log(STUETZEN[i]))));
    for (const l of this.lagen) {
      const k = STUETZEN.indexOf(l.rpm), g = k === i ? Math.cos(f * Math.PI / 2) : k === i + 1 ? Math.sin(f * Math.PI / 2) : 0;
      l.q.playbackRate.setValueAtTime(x / l.rpm, t);
      l.g.gain.setTargetAtTime(g * (l.last ? Math.sqrt(L) : Math.sqrt(1 - L * 0.85)), t, 0.018);
    }
    this.motor.gain.setTargetAtTime(zuend ? 1 : rpm > 40 && m.zustand === 'aus' ? 0.22 : 0, t, zuend ? 0.02 : 0.05);
    this.dach.gain.setTargetAtTime(innen ? -9 : 0, t, 0.1);
    const v = m.v;
    this.wind.b.frequency.setTargetAtTime(280 + v * 13, t, 0.1); this.wind.g.gain.setTargetAtTime(Math.min(0.2, (v / 60) ** 2 * 0.2), t, 0.1);
    this.reifen.b.frequency.setTargetAtTime(120 + v * 4, t, 0.1); this.reifen.g.gain.setTargetAtTime(Math.min(0.16, v / 60 * 0.13), t, 0.1);
    this.quietsch.g.gain.setTargetAtTime(m.dsc > 0 && v < 14 ? 0.05 : 0, t, 0.03);
  }
  /** Anlasser: Ritzel, Elektromotor und die vier Verdichtungstakte. */
  anlasser(dauer = 0.85) {
    const ac = this.ac, t = ac.currentTime, aus = ac.createGain(); aus.connect(this.aus);
    aus.gain.setValueAtTime(0, t); aus.gain.linearRampToValueAtTime(0.34, t + 0.03); aus.gain.setValueAtTime(0.34, t + dauer - 0.03); aus.gain.exponentialRampToValueAtTime(0.001, t + dauer + 0.16);
    const takt = ac.createOscillator(), hub = ac.createGain(); takt.frequency.value = 8.3; hub.gain.value = 26; takt.connect(hub); takt.start(t); takt.stop(t + dauer + 0.2);
    for (const [f, g, typ] of [[232, 0.30, 'sawtooth'], [466, 0.22, 'square'], [1180, 0.10, 'sawtooth'], [2090, 0.05, 'sawtooth']]) {
      const o = ac.createOscillator(), a = ac.createGain(), h = ac.createGain(); o.type = typ; o.frequency.setValueAtTime(f * 0.45, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); h.gain.value = f / 232; hub.connect(h).connect(o.frequency); a.gain.value = g;
      const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f * 1.6; b.Q.value = 0.7; o.connect(b).connect(a).connect(aus); o.start(t); o.stop(t + dauer + 0.2);
    }
    this.schlag(1700, 0.25, 0.03); this.schlag(95, 0.5, 0.09);
  }
  /** Kurzer Schlag: Schaltgasse, Magnetschalter, Taste. */
  schlag(f = 180, laut = 0.3, dauer = 0.06) {
    const ac = this.ac, t = ac.currentTime, q = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
    q.buffer = this.rauschen; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 1.6; g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.001, t + dauer); q.connect(b).connect(g).connect(this.aus); q.start(t, Math.random()); q.stop(t + dauer + 0.02);
  }
  gong() { const ac = this.ac, t = ac.currentTime; for (const [f, d] of [[880, 0], [660, 0.16]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.07, t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.5); o.connect(g).connect(this.aus); o.start(t + d); o.stop(t + d + 0.55); } }
}
