// Fahrphysik des 118i: Motor, Kupplung, Sechsganggetriebe, Reifen und Fahrwiderstände.
// Kein Zugriff auf die Seite, damit sich alles auch in Node prüfen lässt (test/motor.test.mjs).

export const DATEN = {
  masse: 1360,            // kg: rund 1285 leer plus Fahrer
  rad: 0.317,             // m, Reifenradius
  cwA: 0.32 * 2.11,       // cW mal Stirnfläche, mit Zuschlag für Räder und Spiegel
  roll: 0.012,
  gaenge: [4.32, 2.46, 1.66, 1.23, 1.0, 0.85], // Annahme, nicht aus einer BMW-Quelle bestätigt
  achse: 3.23,                                 // Annahme, passt zu 210 km/h und 0 auf 100 in 8,7 s
  wirkung: 0.92,
  leerlauf: 740,
  begrenzer: 7000,
  traegheit: 0.13,        // kg m², Motor mit Schwungrad
};

// Volllastkurve N43B20 mit 105 kW: 190 Nm um 4250, 105 kW bei 6000 U/min
const KURVE = [[0, 0], [400, 60], [800, 112], [1200, 140], [1600, 158], [2000, 168], [2500, 176], [3000, 182], [3500, 186], [4000, 189.5], [4250, 190], [4500, 189.5], [5000, 184], [5500, 176], [6000, 167.1], [6500, 151], [7000, 128], [7600, 80]];
export function moment(rpm) {
  for (let i = 1; i < KURVE.length; i++) if (rpm < KURVE[i][0]) {
    const [a, b] = [KURVE[i - 1], KURVE[i]];
    return a[1] + (b[1] - a[1]) * (rpm - a[0]) / (b[0] - a[0]);
  }
  return 0;
}
const reibung = rpm => rpm < 5 ? 0 : 11 + rpm * 0.0042;
const klemm = (x, a, b) => Math.min(b, Math.max(a, x));
const RPM = 30 / Math.PI;

export class Motor {
  constructor({ ersterStartScheitert = () => false, melde = () => {} } = {}) {
    this.ersterStartScheitert = ersterStartScheitert;
    this.melde = melde;               // melde(ereignis, wert)
    this.versuche = 0;
    this.auto = true;
    this.reset();
  }
  reset() {
    Object.assign(this, {
      zustand: 'aus',                 // aus, anlasser, stirbt, laeuft
      zeit: 0, w: 0, v: 0, weg: 0, a: 0, gang: 0, ziel: 0, schalt: 0, pause: 0,
      gas: 0, bremse: 0, last: 0, kupplung: 0, regler: 0, cut: false, dsc: 0, nick: 0, nickV: 0, hub: 0,
      sprint: null, sprintZeit: null,
    });
  }
  get rpm() { return this.w * RPM; }
  get kmh() { return this.v * 3.6; }
  starten() {
    if (this.zustand !== 'aus') return;
    this.zustand = 'anlasser'; this.zeit = 0; this.versuche++; this.melde('anlasser');
  }
  stoppen() {
    if (this.zustand !== 'laeuft') return;
    this.zustand = 'aus'; this.gang = this.ziel = 0; this.schalt = 0; this.melde('aus');
  }
  schalten(d) {
    if (this.zustand !== 'laeuft' || this.schalt > 0) return false;
    const g = klemm(this.gang + d, 0, 6);
    if (g === this.gang) return false;
    if (d < 0 && g > 0 && this.v / DATEN.rad * DATEN.gaenge[g - 1] * DATEN.achse * RPM > DATEN.begrenzer) { this.melde('gesperrt'); return false; }
    this.ziel = g; this.schalt = this.gang === 0 ? 0.1 : 0.34; this.dauer = this.schalt; this.melde('schalten', g);
    return true;
  }
  schritt(dt) {
    const n = Math.max(1, Math.ceil(dt * 480)), h = dt / n;
    for (let i = 0; i < n; i++) this.teil(h);
    // Karosserie nickt und federt
    const soll = -this.a * 0.0052;
    for (let i = 0; i < n; i++) { this.nickV += ((soll - this.nick) * 95 - this.nickV * 11) * h; this.nick += this.nickV * h; }
  }
  teil(h) {
    const D = DATEN;
    this.zeit += h; this.pause = Math.max(0, this.pause - h); this.dsc = Math.max(0, this.dsc - h);
    let rpm = this.rpm, laeuft = this.zustand === 'laeuft', Mm = 0;

    if (this.zustand === 'anlasser') {
      const welle = 1 + 0.16 * Math.sin(this.zeit * 2 * Math.PI * 8.3);     // Verdichtungstakte
      this.w += ((255 / RPM) * welle - this.w) * Math.min(1, h * 16);
      if (this.zeit > 0.85) {
        const scheitert = this.versuche === 1 && this.ersterStartScheitert();
        this.zustand = scheitert ? 'stirbt' : 'laeuft'; this.zeit = 0; this.regler = 26;
        this.melde(scheitert ? 'zuendet' : 'laeuft');
      }
      return this.rollen(h, 0);
    }
    if (this.zustand === 'stirbt') {
      const soll = this.zeit < 0.42 ? 1000 : 0;                              // genau das Verhalten vom Dezember
      this.w += klemm((soll / RPM - this.w), -290 * h, 420 * h);
      if (this.zeit > 0.45 && rpm < 4) { this.w = 0; this.zustand = 'aus'; this.melde('gestorben'); }
      return this.rollen(h, 0);
    }

    // Gaspedal, Schubabschaltung, Begrenzer
    let gas = laeuft ? this.gas : 0;
    if (this.schalt > 0) gas = this.zwischengas ? 0.45 : 0;
    else if (this.gang && this.v > 3.5 && this.kupplung < 0.95) gas *= this.kupplung;   // Gas erst mit greifender Kupplung, sonst heult er auf
    if (rpm > D.begrenzer) this.cut = true; else if (rpm < D.begrenzer - 170) this.cut = false;
    if (laeuft) {
      const drossel = this.cut ? 0 : Math.pow(gas, 0.62);      // Pedalkennlinie
      const f = D.leerlauf - rpm;
      this.regler = klemm(this.regler + f * h * 0.16, 0, 60);
      const halten = (rpm < 1500 && !this.cut) ? klemm(this.regler + f * 0.16, 0, 95) : 0;
      if (rpm > 1500) this.regler = 13;
      Mm = Math.max((moment(rpm) + reibung(rpm)) * drossel, halten) - reibung(rpm);
      this.last = klemm(Mm / moment(Math.max(rpm, 800)), -0.3, 1);
    } else { Mm = -reibung(rpm) - 9; this.last = 0; }

    // Schalten
    if (this.schalt > 0) {
      this.schalt -= h;
      if (this.gang !== this.ziel && this.schalt < this.dauer * 0.55) {
        this.zwischengas = this.ziel < this.gang && this.ziel > 0 && rpm < this.v / D.rad * D.gaenge[this.ziel - 1] * D.achse * RPM;
        this.gang = this.ziel;
      }
      if (this.schalt <= 0) { this.schalt = 0; this.zwischengas = false; this.pause = 0.45; }
    } else if (laeuft && this.auto) this.automatik();

    // Kupplung
    let Mk = 0;
    if (this.gang && this.schalt <= 0 && laeuft) {
      const i = D.gaenge[this.gang - 1] * D.achse, wg = this.v / D.rad * i, gRpm = wg * RPM;
      let schluss = gRpm > 1000 ? 1 : gas > 0.02 ? klemm((rpm - 850) / 1700, 0, 1) * (0.45 + 0.55 * gas) : gRpm > 850 ? 1 : 0;
      this.kupplung += klemm(schluss - this.kupplung, -9 * h, 8 * h);
      const kap = 300 * this.kupplung;
      Mk = klemm((this.w - wg) * 26, -kap, kap);
      this.rollen(h, Mk * i * D.wirkung / D.rad, i);
    } else { this.kupplung = 0; this.rollen(h, 0); }
    this.w = Math.max(0, this.w + (Mm - Mk) / D.traegheit * h);
    if (!laeuft && this.w * RPM < 3) this.w = 0;
  }
  automatik() {
    if (this.pause > 0) return;
    const D = DATEN, g = this.gang, gas = this.gas;
    if (g === 0) { if (gas > 0.03) this.schalten(1); return; }
    const an = this.v / D.rad * D.achse * RPM, bei = n => an * D.gaenge[n - 1];
    const hoch = 1900 + 4980 * Math.pow(gas, 1.35);
    if (g < 6 && gas > 0.02 && bei(g) > hoch && this.a > -1.5) return this.schalten(1);
    if (g === 1) { if (this.v < 0.3 && gas < 0.02 && this.bremse > 0) this.schalten(-1); return; }
    const runter = this.bremse > 0.1 ? 1500 : 1080 + 1500 * gas + (gas > 0.92 ? 1500 : 0);
    if (bei(g) < runter && bei(g - 1) < 6300) this.schalten(-1);
  }
  rollen(h, kraft, i = 0) {
    const D = DATEN, gew = D.masse * 9.81, v = this.v;
    const grenze = gew * (0.52 + klemm(this.a, 0, 6) * 0.018) * 1.0;         // Hinterachse, trockener Asphalt
    if (kraft > grenze) { kraft = grenze; this.dsc = 0.25; }
    const F = kraft - 0.5 * 1.2 * D.cwA * v * v;
    const roll = (v > 0.02 ? D.roll * gew : 0) + this.bremse * gew * 0.98 + (this.zustand === 'laeuft' ? 0 : v > 0 ? 500 : 0);
    const m = D.masse * (1.03 + 0.0018 * (i ? 1 : 0));
    let neu = v + F / m * h;
    neu = neu > 0 ? Math.max(0, neu - roll / m * h) : 0;
    const a = (neu - v) / h; this.a += (a - this.a) * Math.min(1, h * 14);
    this.v = neu; this.weg += neu * h;
    // Messung 0 auf 100
    if (neu < 0.05) { this.sprint = 0; if (this.gas > 0.3 && this.gang) this.sprintZeit = null; }
    else if (this.sprint !== null) {
      this.sprint += h;
      if (neu * 3.6 >= 100) { this.sprintZeit = this.sprint; this.sprint = null; this.melde('sprint', this.sprintZeit); }
      else if (this.bremse > 0) this.sprint = null;
    }
  }
}
