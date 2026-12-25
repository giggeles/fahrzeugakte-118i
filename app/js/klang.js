// Motorklang aus echten Aufnahmen (Herkunft und Lizenzen: README). ton/schleifen.py hat sie nach Drehzahl
// zerlegt: für jede Drehzahl eine nahtlose Schleife unter Last und im Schub, alle auf die Zündung
// ausgerichtet. Beim Fahren laufen sie phasengleich mit und werden nach Drehzahl und Gas überblendet.

let geladen = null;
/** Lädt die Aufnahmen einmal. Schlägt es fehl, versucht der nächste Aufruf es neu. */
export function ladeTon(ort = '') {
  return geladen ??= (async () => {
    const hole = async p => { const a = await fetch(ort + p); if (!a.ok) throw new Error(`Ton nicht erreichbar: ${p} ${a.status}`); return a; };
    const plan = await (await hole('ton/motor.json')).json(); let roh;
    if (window.claude) { const b = atob((await (await hole('ton/motor.wav.json')).json()).wav); roh = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) roh[i] = b.charCodeAt(i); }   // auf claude.ai als Base64, wie das Modell
    else roh = new Uint8Array(await (await hole('ton/motor.wav')).arrayBuffer());
    const q = new Int16Array(roh.buffer, 44, (roh.length - 44) >> 1);   // 16 Bit, ein Kanal, Kopf mit 44 Bytes
    return { rate: plan.rate, stuecke: plan.stuecke.map(s => ({ ...s, y: Float32Array.from(q.subarray(s.ab, s.ab + s.n), x => x / 32768) })) };
  })().catch(e => { geladen = null; throw e; });
}

const rauschPuffer = (ac, s) => { const b = ac.createBuffer(1, ac.sampleRate * s, ac.sampleRate), y = b.getChannelData(0); for (let i = 0; i < y.length; i++) y[i] = Math.random() * 2 - 1; return b; };

export class Klang {
  constructor(ac, ort) {
    this.ac = ac; this.lagen = []; this.proben = {}; this.lastG = 0; this.vorher = 'aus';
    this.aus = ac.createGain(); this.aus.gain.value = 0.9;
    const pressen = ac.createDynamicsCompressor(); pressen.threshold.value = -12; pressen.ratio.value = 3; pressen.attack.value = 0.005; pressen.release.value = 0.15;
    this.aus.connect(pressen).connect(ac.destination);
    this.motor = ac.createGain(); this.motor.gain.value = 0;
    this.dach = ac.createBiquadFilter(); this.dach.type = 'highshelf'; this.dach.frequency.value = 1800; this.dach.gain.value = 0;
    this.motor.connect(this.dach).connect(this.aus);
    const rauschen = rauschPuffer(ac, 2.3), ton = (typ, f, guete) => { const q = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); q.buffer = rauschen; q.loop = true; b.type = typ; b.frequency.value = f; b.Q.value = guete; g.gain.value = 0; q.connect(b).connect(g).connect(this.aus); q.start(); return { b, g }; };
    this.wind = ton('bandpass', 500, 0.4); this.reifen = ton('lowpass', 210, 0.7); this.quietsch = ton('bandpass', 1500, 5); this.rauschen = rauschen;
    this.fertig = ladeTon(ort).then(t => this.bestuecken(t));
  }
  bestuecken({ rate, stuecke }) {
    const ac = this.ac, t = ac.currentTime + 0.03;
    for (const s of stuecke) {
      const b = ac.createBuffer(1, s.n, rate); b.copyToChannel(s.y, 0);
      if (s.art !== 'schleife') { this.proben[s.art] = b; continue; }
      const q = ac.createBufferSource(), g = ac.createGain(); q.buffer = b; q.loop = true; g.gain.value = 0; q.connect(g).connect(this.motor); q.start(t);   // gemeinsamer Start hält die Zündungen beisammen
      this.lagen.push({ rpm: s.rpm, last: s.last, q, g });
    }
    this.reihen = [0, 1].map(l => this.lagen.filter(x => x.last === l).sort((a, b) => a.rpm - b.rpm));
  }
  probe(name, laut) { const b = this.proben[name]; if (!b) return; const q = this.ac.createBufferSource(), g = this.ac.createGain(); q.buffer = b; g.gain.value = laut; q.connect(g).connect(this.aus); q.start(); }
  /** Jeden Frame aufrufen. innen dämpft wie im Innenraum. */
  setze(m, innen = false) {
    const ac = this.ac, t = ac.currentTime, rpm = m.rpm, zuend = m.zustand === 'laeuft' || (m.zustand === 'stirbt' && rpm > 350);
    if (this.vorher === 'anlasser' && zuend) this.probe('zuendung', 0.8);
    this.vorher = m.zustand;
    this.lastG += (Math.max(0, m.cut ? 0 : m.last) - this.lastG) * 0.35;
    const L = Math.min(1, this.lastG * 1.25), x = Math.max(rpm, 60), voll = Math.min(1, x / 6500);
    for (const reihe of this.reihen ?? []) {
      let i = 0; while (i < reihe.length - 2 && x > reihe[i + 1].rpm) i++;
      const f = Math.min(1, Math.max(0, Math.log(x / reihe[i].rpm) / Math.log(reihe[i + 1].rpm / reihe[i].rpm)));
      for (const [k, l] of reihe.entries()) {
        const g = k === i ? Math.cos(f * Math.PI / 2) : k === i + 1 ? Math.sin(f * Math.PI / 2) : 0;
        l.q.playbackRate.setValueAtTime(x / l.rpm, t);
        l.g.gain.setTargetAtTime(g * (l.last ? Math.sqrt(L) * (0.62 + 0.55 * voll) : Math.sqrt(1 - L * 0.9) * (0.5 + 0.12 * voll)), t, 0.018);
      }
    }
    this.motor.gain.setTargetAtTime(zuend ? 1 : 0, t, zuend ? 0.03 : 0.05);
    this.dach.gain.setTargetAtTime(innen ? -9 : 0, t, 0.1);
    const v = m.v;
    this.wind.b.frequency.setTargetAtTime(280 + v * 13, t, 0.1); this.wind.g.gain.setTargetAtTime(Math.min(0.16, (v / 60) ** 2 * 0.16), t, 0.1);
    this.reifen.b.frequency.setTargetAtTime(120 + v * 4, t, 0.1); this.reifen.g.gain.setTargetAtTime(Math.min(0.16, v / 60 * 0.13), t, 0.1);
    this.quietsch.g.gain.setTargetAtTime(m.dsc > 0 && v < 14 ? 0.05 : 0, t, 0.03);
  }
  anlasser() { this.probe('anlasser', 0.9); }
  /** Kurzer Schlag: Schaltgasse, Magnetschalter, Taste. */
  schlag(f = 180, laut = 0.3, dauer = 0.06) {
    const ac = this.ac, t = ac.currentTime, q = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
    q.buffer = this.rauschen; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 1.6; g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.001, t + dauer); q.connect(b).connect(g).connect(this.aus); q.start(t, Math.random()); q.stop(t + dauer + 0.02);
  }
  gong() { const ac = this.ac, t = ac.currentTime; for (const [f, d] of [[880, 0], [660, 0.16]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.07, t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.5); o.connect(g).connect(this.aus); o.start(t + d); o.stop(t + d + 0.55); } }
}
