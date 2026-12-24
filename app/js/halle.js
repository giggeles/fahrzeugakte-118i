// 3D-Halle: Modell, Lack, Boden, Licht, Kamera.
import * as T from 'three';
import { ladeModell } from './glb.js';

const klemm = (x, a, b) => Math.min(b, Math.max(a, x)), misch = (a, b, t) => a + (b - a) * t;
const weich = t => t * t * (3 - 2 * t);

// ---------- Licht der Halle als Formel ----------
// Deckenleuchten und Wandband stehen nicht im Umgebungsbild, sondern werden je Bildpunkt
// ausgerechnet. Deshalb liegen die Spiegelungen richtig auf dem Lack und wandern beim Fahren mit.
const LICHT = /* glsl */`
uniform float uWeg, uAn, uPanel, uTunnel, uUnschaerfe, uBodenlicht, uWand;
float kante(float a, float s, float x){ return smoothstep(a - s, a + s, x); }
vec3 feldFarbe(float id){
  float k = mod(id, 12.0);
  vec3 m = k < 0.5 ? vec3(0.22, 0.56, 1.35) : k < 1.5 ? vec3(0.03, 0.12, 0.62) : k < 2.5 ? vec3(1.35, 0.03, 0.05) : vec3(1.0);
  return mix(vec3(1.0), m, uTunnel);
}
vec3 halle(vec3 p, vec3 r, float rau){
  vec3 c = vec3(0.0);
  float ty = (4.1 - p.y) / max(r.y, 0.015);
  vec2 q = (p + r * ty).xz; float qx = q.x + uWeg;
  float s = 0.02 + rau * ty * 0.45, sx = s + uUnschaerfe;
  float weit = clamp(fwidth(q.x) + fwidth(q.y), 0.0, 4.0); s += weit * 0.6; sx += weit * 0.6; float ruhe = 1.0 / (1.0 + 0.55 * max(0.0, fwidth(q.x) + fwidth(q.y) - 0.35));
  float z = abs(q.y), id = floor(qx / 3.2), x = qx - id * 3.2;
  float reihe = kante(0.5, s, z) * (1.0 - kante(1.7, s, z));
  float feld = kante(0.2, sx, x) * (1.0 - kante(3.0, sx, x));
  float an = clamp((uAn * 9.0 - (id * 3.2 - uWeg + 8.0) / 3.2), 0.0, 1.0);
  c += feldFarbe(id) * reihe * feld * an * step(0.0, r.y) * exp(-ty * 0.045) * smoothstep(0.015, 0.1, r.y) * ruhe;
  float tz = (5.6 - sign(r.z) * p.z) / max(abs(r.z), 0.02), y = p.y + r.y * tz, sy = 0.03 + rau * tz * 0.4 + clamp(fwidth(y), 0.0, 1.0) * 0.6;
  c += vec3(uWand) * kante(1.55, sy, y) * (1.0 - kante(2.25, sy, y)) * exp(-tz * 0.05) * smoothstep(0.0, 0.25, uAn);
  c *= uPanel;
  // Boden: neben dem Auto hell, darunter im Schatten. Das zeichnet die Flanken.
  float tf = p.y / max(-r.y, 0.02); vec2 f = (p + r * tf).xz; float sf = 0.25 + rau * tf;
  c += vec3(uBodenlicht) * step(r.y, 0.0) * smoothstep(0.02, 0.10, -r.y) * smoothstep(0.7 - sf, 2.4 + sf, max(abs(f.y), abs(f.x) - 1.5)) * exp(-tf * 0.10) * mix(1.0, 0.15 + 1.25 * kante(0.45, 0.4 + uUnschaerfe, mod(f.x + uWeg, 3.2)) * (1.0 - kante(2.75, 0.4 + uUnschaerfe, mod(f.x + uWeg, 3.2))), uTunnel);
  return c;
}`;

const u = {
  uWeg: { value: 0 }, uAn: { value: 0 }, uPanel: { value: 3 }, uBodenlicht: { value: 1 }, uWand: { value: 0.5 }, uTunnel: { value: 0 }, uUnschaerfe: { value: 0 }, uX: { value: 0 },
  uGrund: { value: new T.Color('#fff') }, uSchatten: { value: null }, uSpiegel: { value: null }, uSpiegelM: { value: new T.Matrix4() }, uDunkel: { value: 0 },
  uSpiegelAn: { value: 1 }, uStreifen: { value: 1 }, uScheinwerfer: { value: 0 }, uFahrt: { value: 0 }, uBrems: { value: 0 },
};

function lackieren(m, { f0 = 0.04, rau = 0.02, farbe = '#fff', huelle = true, glanz = 1, ao = false } = {}) {
  const eigen = { uF0: { value: f0 }, uRau: { value: rau }, uTon: { value: new T.Color(farbe) }, uGlanz: { value: glanz } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, eigen);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${ao ? 'attribute vec4 ao;' : ''} varying float vAo; varying vec3 vWelt;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n vAo = ${ao ? 'ao.x' : '1.0'}; vWelt = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n varying float vAo; varying vec3 vWelt; uniform float uF0, uRau, uX, uGlanz; uniform vec3 uTon;\n${LICHT}`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= vAo;
        float aoS = clamp(pow(vAo, 1.4) * 1.15, 0.0, 1.0);
        reflectedLight.indirectSpecular *= aoS;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= aoS;
        #endif`)
      .replace('#include <opaque_fragment>', `
        vec3 Nw = inverseTransformDirection(normal, viewMatrix), Vw = normalize(cameraPosition - vWelt);
        float nv = clamp(dot(Nw, Vw), 0.0, 1.0);
        float F = uF0 + (1.0 - uF0) * pow(1.0 - nv, 5.0);
        vec3 spiegel = halle(vWelt, reflect(-Vw, Nw), uRau) * uTon * F * uGlanz * mix(1.0, aoS, 0.85);
        outgoingLight += spiegel;
        diffuseColor.a = max(diffuseColor.a, min(1.0, max(spiegel.r, max(spiegel.g, spiegel.b)) * 0.5));
        ${huelle ? 'diffuseColor.a *= mix(1.0, 0.045 + 0.5 * pow(1.0 - nv, 2.2), uX);' : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `halle-${ao}-${huelle}`;
  m.userData.huelle = huelle;
  return m;
}

const phys = (o, l) => lackieren(new T.MeshPhysicalMaterial(o), l), std = (o, l) => lackieren(new T.MeshStandardMaterial(o), l);
const REZEPT = {
  lack: ao => phys({ color: '#05070b', metalness: 0.4, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.9 }, { f0: 0.045, rau: 0.012, ao }),
  dachglas: ao => std({ color: '#020304', roughness: 0.06 }, { f0: 0.05, rau: 0.01, ao }),
  fuge: ao => std({ color: '#000', roughness: 1, envMapIntensity: 0.1 }, { glanz: 0, ao }),
  zierleiste: ao => std({ color: '#040405', roughness: 0.3 }, { f0: 0.04, rau: 0.09, ao }),
  kunststoff: ao => std({ color: '#0c0d0e', roughness: 0.7 }, { f0: 0.03, rau: 0.4, ao }),
  schwarz: ao => std({ color: '#060607', roughness: 0.45 }, { f0: 0.04, rau: 0.2, ao }),
  gitter: ao => std({ color: '#010101', roughness: 1, envMapIntensity: 0.15 }, { glanz: 0, ao }),
  lamelle: ao => std({ color: '#0b0c0d', roughness: 0.35 }, { f0: 0.05, rau: 0.15, ao }),
  griffmulde: ao => std({ color: '#040506', roughness: 0.4 }, { glanz: 0.3, ao }),
  chrom: ao => std({ color: '#d9dde2', metalness: 1, roughness: 0.12 }, { f0: 0.7, rau: 0.03, ao }),
  silber: ao => std({ color: '#a9adb3', metalness: 1, roughness: 0.32 }, { f0: 0.5, rau: 0.12, ao }),
  felge: ao => std({ color: '#b9bdc4', metalness: 0.75, roughness: 0.36, envMapIntensity: 1.5 }, { f0: 0.3, rau: 0.2, ao }),
  reifen: ao => std({ color: '#0d0d0e', roughness: 0.85 }, { f0: 0.02, rau: 0.5, ao }),
  scheibe: ao => std({ color: '#7e8186', metalness: 1, roughness: 0.35 }, { f0: 0.4, rau: 0.2, ao }),
  sattel: ao => std({ color: '#3b3d40', metalness: 0.6, roughness: 0.5 }, { glanz: 0.4, ao }),
  radhaus: ao => std({ color: '#040404', roughness: 1, envMapIntensity: 0.3 }, { glanz: 0, ao }),
  frontglas: () => std({ color: '#0a100f', roughness: 0.03, transparent: true, opacity: 0.32, depthWrite: false }, { f0: 0.05, rau: 0.006 }),
  seitenglas: () => std({ color: '#020303', roughness: 0.03, transparent: true, opacity: 0.8, depthWrite: false }, { f0: 0.055, rau: 0.006 }),
  heckglas: () => std({ color: '#020303', roughness: 0.03, transparent: true, opacity: 0.86, depthWrite: false }, { f0: 0.055, rau: 0.006 }),
  scheinwerferglas: () => std({ color: '#dfe6ea', roughness: 0.02, transparent: true, opacity: 0.07, depthWrite: false }, { f0: 0.05, rau: 0.006 }),
  rueckglas: () => std({ color: '#8d0009', roughness: 0.08, transparent: true, opacity: 0.84, emissive: '#ff0a12', emissiveIntensity: 0.02 }, { f0: 0.05, rau: 0.01 }),
  klarglas: () => std({ color: '#d5d8da', roughness: 0.1, transparent: true, opacity: 0.55 }, { f0: 0.05, rau: 0.02 }),
  gehaeuse: ao => std({ color: '#17191c', metalness: 0.4, roughness: 0.35 }, { f0: 0.08, rau: 0.15, ao }),
  linse: ao => std({ color: '#c8d2d8', metalness: 0.2, roughness: 0.05, emissive: '#fff2dc', emissiveIntensity: 0 }, { f0: 0.12, rau: 0.02, ao }),
  angel: ao => std({ color: '#f1efe8', roughness: 0.3, emissive: '#ffd9a0', emissiveIntensity: 0 }, { f0: 0.05, rau: 0.1, ao }),
  blinker: ao => std({ color: '#d98a3a', roughness: 0.2 }, { f0: 0.05, rau: 0.05, ao }),
  rueckgrund: ao => std({ color: '#5a0a0c', roughness: 0.4 }, { glanz: 0.4, ao }),
  ruecklicht: ao => std({ color: '#c4161c', roughness: 0.4, emissive: '#ff1a1a', emissiveIntensity: 0 }, { glanz: 0.3, ao }),
  bremslicht: ao => std({ color: '#a01015', roughness: 0.4, emissive: '#ff1414', emissiveIntensity: 0 }, { glanz: 0.3, ao }),
  spiegelglas: ao => std({ color: '#aab4bb', metalness: 1, roughness: 0.03 }, { f0: 0.6, rau: 0.01, ao }),
  innen: ao => std({ color: '#141517', roughness: 0.8 }, { glanz: 0.15, rau: 0.4, ao }),
  sitz: ao => std({ color: '#1a1b1e', roughness: 0.75 }, { glanz: 0.15, rau: 0.4, ao }),
  leder: ao => std({ color: '#0c0c0d', roughness: 0.5 }, { glanz: 0.4, rau: 0.25, ao }),
  holz: ao => std({ color: '#5a2c12', roughness: 0.25 }, { f0: 0.05, rau: 0.06, ao }),
  bildschirm: ao => std({ color: '#0a0b0d', roughness: 0.2, emissive: '#223a55', emissiveIntensity: 0.5 }, { ao }),
  weiss: ao => std({ color: '#f2f4f5', roughness: 0.3 }, { f0: 0.05, rau: 0.05, ao }),
  blau: ao => std({ color: '#1666b0', roughness: 0.3 }, { f0: 0.05, rau: 0.05, ao }),
  kennzeichen: ao => std({ color: '#fff', roughness: 0.55 }, { f0: 0.03, rau: 0.2, ao }),
};
const TECHNIK = { alu: ['#8f959c', 0.7, 0.42], stahl: ['#6f747a', 0.85, 0.4], deckel: ['#26282b', 0.1, 0.6], kupfer: ['#b06a3a', 0.8, 0.4], marke: ['#33363a', 0.2, 0.5] };
export const TEILE = ['motor', 'getriebe', 'abgas', 'nox', 'batterie', 'elv', 'combox'];

// Kamerafahrten zu den Bauteilen: Ziel, Drehwinkel, Höhe, Abstand
export const BLICKE = {
  frei: { z: [0.05, 0.62, 0], az: 0.66, el: 0.17, w: 4.35 },
  motor: { z: [1.15, 0.6, 0], az: 0.72, el: 0.42, w: 2.5 },
  nox: { z: [-0.62, 0.36, 0.2], az: 1.25, el: 0.2, w: 1.7 },
  batterie: { z: [-1.7, 0.5, 0.35], az: 2.35, el: 0.36, w: 2.2 },
  elv: { z: [0.45, 0.82, -0.35], az: -0.95, el: 0.36, w: 2.0 },
  combox: { z: [0.55, 0.76, 0], az: 0.95, el: 0.5, w: 2.0 },
  abgas: { z: [-0.6, 0.3, 0], az: 1.45, el: 0.12, w: 4.2 },
  raeder: { z: [-1.33, 0.36, 0.75], az: 1.85, el: 0.1, w: 1.9 },
};
export const PUNKTE = { motor: [1.15, 0.86, 0], nox: [-0.7, 0.33, 0.14], batterie: [-1.72, 0.58, 0.44], elv: [0.5, 0.84, -0.37], combox: [0.6, 0.78, 0], raeder: [-1.33, 0.32, 0.85], abgas: [-0.6, 0.3, 0.1] };
export const FAHRBLICKE = [
  { name: 'Verfolger', z: [0.4, 0.78, 0], az: 2.70, el: 0.13, w: 4.0 },
  { name: 'Seite', z: [0.1, 0.66, 0], az: 1.22, el: 0.13, w: 4.9 },
  { name: 'Front', z: [0.3, 0.6, 0], az: 0.42, el: 0.07, w: 3.9 },
];

export class Halle {
  constructor(leinwand, { ruhig = false } = {}) {
    this.leinwand = leinwand; this.ruhig = ruhig;
    const r = this.r = new T.WebGLRenderer({ canvas: leinwand, antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1.05;
    this.szene = new T.Scene(); this.kamera = new T.PerspectiveCamera(24, 1, 0.1, 140);
    this.auto = new T.Group(); this.szene.add(this.auto);
    this.karosse = new T.Group(); this.auto.add(this.karosse);
    this.mats = new Map(); this.spiegelZiel = new T.WebGLRenderTarget(512, 512, { samples: 2 }); this.spiegelKamera = new T.PerspectiveCamera();
    u.uSpiegel.value = this.spiegelZiel.texture;
    this.blick = { ...BLICKE.frei, z: [...BLICKE.frei.z] }; this.von = null; this.dreh = { az: 0, el: 0, zoom: 1 }; this.fahrt = 0;
    this.stufe = 0; this.zeiten = []; this.dunkel = false; this.fahren = false; this.schmutzig = true; this.radwinkel = 0; this.xSoll = 0; this.teil = null; this.versatz = [0, 0];
    this.umgebungen = { hell: this.umgebung(false), dunkel: this.umgebung(true) };
    this.boden(); this.tunnel(); this.eingabe();
  }

  // Grundlicht als kleines Umgebungsbild, je eins für die helle und die dunkle Halle
  umgebung(dunkel) {
    const s = new T.Scene(), g = new T.SphereGeometry(20, 48, 24), m = new T.ShaderMaterial({
      side: T.BackSide, uniforms: { d: { value: dunkel ? 1 : 0 } },
      vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 p; uniform float d; void main(){ float y = normalize(p).y, a = abs(normalize(p).z);
        vec3 hell = mix(vec3(0.16), vec3(0.42, 0.43, 0.45), smoothstep(-0.05, 0.03, y)); hell = mix(hell, vec3(0.10, 0.11, 0.125), smoothstep(0.03, 0.5, y)); hell = mix(hell, vec3(1.7), smoothstep(0.62, 0.97, y));
        vec3 nacht = mix(vec3(0.03), vec3(0.11, 0.12, 0.14), smoothstep(-0.02, 0.05, y)); nacht += vec3(0.7, 0.74, 0.8) * smoothstep(0.45, 0.95, y) + vec3(0.10) * smoothstep(0.75, 1.0, a) * smoothstep(0.0, 0.12, y) * smoothstep(0.42, 0.25, y);
        gl_FragColor = vec4(mix(hell, nacht, d), 1.0); }` });
    s.add(new T.Mesh(g, m)); const p = new T.PMREMGenerator(this.r), t = p.fromScene(s, 0, 0.1, 50).texture; p.dispose(); g.dispose(); m.dispose(); return t;
  }

  boden() {
    const m = new T.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vP; varying vec4 vS; uniform mat4 uSpiegelM; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vS = uSpiegelM * w; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`
        varying vec3 vP; varying vec4 vS; uniform sampler2D uSchatten, uSpiegel; uniform vec3 uGrund; uniform float uDunkel, uSpiegelAn, uStreifen, uScheinwerfer, uFahrt, uX, uBrems;
        ${LICHT}
        float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float rausch(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
        float band(float a, float b, float x){ float w = fwidth(x) + 0.003; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
        void main(){
          vec2 p = vP.xz; float d = length(p), fern = length(cameraPosition - vP), wx = p.x + uWeg;
          vec3 V = normalize(cameraPosition - vP); float F = 0.03 + 0.55 * pow(1.0 - max(V.y, 0.0), 5.0);
          vec3 c = uGrund;
          c += vec3(0.115, 0.12, 0.13) * uDunkel * (1.0 - uFahrt) * exp(-d * d * 0.07) * min(uAn, 1.0);
          // Asphalt im Tunnel, bei Tempo in Fahrtrichtung verwischt
          float w = fwidth(wx) + uUnschaerfe * 2.0; float korn = (rausch(vec2(wx * 9.0 / (1.0 + uUnschaerfe * 60.0), p.y * 14.0)) - 0.5) * smoothstep(0.5, 0.0, fwidth(p.y) * 8.0);
          vec3 asphalt = vec3(0.075, 0.078, 0.084) * (1.0 + 0.34 * korn); c = mix(c, asphalt, uFahrt);
          // drei M-Streifen, auf den Boden lackiert
          float zs = p.y;
          float laenge = mix(smoothstep(7.2, 6.9, abs(p.x)), 1.0, uFahrt), deck = uStreifen * laenge;
          c = mix(c, vec3(0.506, 0.769, 1.0), band(-0.54, -0.18, zs) * deck);
          c = mix(c, vec3(0.086, 0.345, 0.557), band(-0.18, 0.18, zs) * deck);
          c = mix(c, vec3(0.906, 0.133, 0.180), band(0.18, 0.54, zs) * deck);
          // Fahrbahnränder und Leitlinien
          float strich = smoothstep(-0.5, 0.5, (abs(fract(wx / 9.0) - 0.5) * 9.0 - 3.0) / max(w, 0.02));
          float linien = band(2.35, 2.47, abs(zs)) * mix(strich, 0.33, clamp(uUnschaerfe * 1.6, 0.0, 1.0)); c = mix(c, vec3(0.86), linien * uFahrt);
          float lichtB = mix(1.0, 0.16 + 0.5 * smoothstep(3.2, 0.0, abs(zs)), uFahrt); c *= lichtB;
          // Kontaktschatten
          vec2 uv = vec2((3.2 - p.x) / 6.4, (p.y + 1.9) / 3.8); float s = all(lessThan(abs(uv - 0.5), vec2(0.5))) ? texture2D(uSchatten, uv).r : 1.0;
          c *= mix(1.0, mix(s, sqrt(s), 0.0), mix(0.92, 0.55, uX));
          // Scheinwerferkegel
          if (uScheinwerfer > 0.0) { float a = p.x - 2.1; float k = smoothstep(0.0, 2.0, a) * exp(-a * 0.10) * exp(-pow(abs(p.y) / (0.9 + a * 0.16), 2.4)); c += vec3(1.0, 0.95, 0.85) * k * 0.55 * uScheinwerfer * (0.25 + c * 3.0);
            float h = -p.x - 2.0; c += vec3(1.0, 0.03, 0.03) * smoothstep(0.0, 0.5, h) * exp(-h * 1.5) * exp(-p.y * p.y * 1.1) * (0.10 + 0.55 * uBrems) * uScheinwerfer; }
          // Spiegelung: Halle als Formel, Auto als gerendertes Bild
          vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0));
          vec2 su = vS.xy / vS.w; vec4 car = vec4(0.0);
          for (int i = -2; i <= 2; i++) car += texture2D(uSpiegel, su + vec2(float(i) * 0.0016, float(i * i) * 0.0011)) * 0.2;
          float nah = uSpiegelAn * smoothstep(4.2, 1.6, d);
          vec3 lampen = halle(vP, R, 0.05 + 0.05 * uFahrt) * F * 0.55 * uDunkel * (1.0 - car.a * nah);
          c += pow(max(lampen, 0.0), vec3(0.75));
          c = mix(c, car.rgb, car.a * nah * mix(0.20, 0.34, uDunkel) * (1.0 - 0.6 * uX) * (0.55 + F));
          // Rand läuft in den Seitengrund aus
          float rand = mix(smoothstep(7.4, 4.4, d), 1.0 - smoothstep(24.0, 78.0, fern), max(uFahrt, 0.0));
          rand = mix(rand, max(rand, deck * step(abs(zs), 0.54) * smoothstep(7.2, 5.6, abs(p.x))), 1.0 - uFahrt);
          gl_FragColor = vec4(mix(uGrund, c, rand), 1.0);
        }` });
    const g = new T.PlaneGeometry(200, 60); g.rotateX(-Math.PI / 2);
    this.flaeche = new T.Mesh(g, m); this.flaeche.renderOrder = -2; this.szene.add(this.flaeche);
    u.uSchatten.value = new T.TextureLoader().load('modell/boden.png', () => this.neu()); u.uSchatten.value.colorSpace = T.NoColorSpace;
  }

  // Deckenleuchten und Wände des Tunnels, nur im Fahrmodus sichtbar
  tunnel() {
    const m = new T.ShaderMaterial({ uniforms: u, side: T.FrontSide, transparent: true, depthWrite: false,   // nur von innen sichtbar, die Kamera darf draußen stehen
      vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vP; uniform vec3 uGrund; uniform float uFahrt; ${LICHT}
        void main(){ float fern = length(cameraPosition - vP), nebel = exp(-fern * 0.022); float qx = vP.x + uWeg; vec3 c = vec3(0.012);
          float s = 0.03 + fwidth(qx) * 0.7 + uUnschaerfe;
          float id = floor(qx / 3.2), x = qx - id * 3.2; float an = clamp(uAn * 9.0 - (id * 3.2 - uWeg + 8.0) / 3.2, 0.0, 1.0);
          float feld = kante(0.2, s, x) * (1.0 - kante(3.0, s, x));
          if (vP.y > 4.0) { float z = abs(vP.z), sz = 0.02 + fwidth(vP.z); c += feldFarbe(id) * feld * an * kante(0.5, sz, z) * (1.0 - kante(1.7, sz, z)); c += feldFarbe(id) * feld * an * 0.10 * exp(-abs(z - 1.1) * 1.2); }
          else { float y = vP.y, sy = 0.02 + fwidth(y); float band = kante(1.55, sy, y) * (1.0 - kante(2.25, sy, y));
            float rippe = kante(0.0, s, abs(fract(qx / 6.4) - 0.5) * 6.4 - 3.05); c = vec3(0.03, 0.032, 0.036) * (0.5 + 0.5 * smoothstep(0.0, 4.0, y)) + vec3(0.02) * rippe;
            c += vec3(0.24, 0.25, 0.27) * band * (0.55 + 0.45 * feld) * min(1.0, uAn * 2.0) + feldFarbe(id) * feld * an * 0.05 * smoothstep(2.0, 4.1, y); }
          gl_FragColor = vec4(mix(uGrund, c, nebel), uFahrt); }` });
    const t = this.roehre = new T.Group();
    const d = new T.Mesh(new T.PlaneGeometry(200, 11.2).rotateX(Math.PI / 2), m); d.position.y = 4.1; t.add(d);
    for (const s of [-1, 1]) { const w = new T.Mesh(new T.PlaneGeometry(200, 4.1), m); w.position.set(0, 2.05, s * 5.6); if (s > 0) w.rotation.y = Math.PI; t.add(w); }
    t.children.forEach(x => { x.renderOrder = -3; x.frustumCulled = false; }); t.visible = false; this.szene.add(t);
  }

  async laden(fortschritt) {
    const { wurzel, knoten } = await ladeModell('modell/118i.glb', (name, node, ao) => this.material(name, node, ao), fortschritt);
    this.knoten = knoten;
    for (const k of Object.values(knoten)) (k.name.startsWith('rad_') || k.name.startsWith('sattel_') ? this.auto : this.karosse).add(k);
    for (const n of TEILE) knoten[n].visible = false;
    for (const n of ['glas']) knoten[n].children.forEach(m => m.renderOrder = 2);
    this.raeder = ['vl', 'vr', 'hl', 'hr'].map(k => knoten['rad_' + k]);
    // Wischscheiben: ab etwa 30 km/h verschwimmen die Speichen
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), v = g.createRadialGradient(128, 128, 20, 128, 128, 127);
    for (const [p, a] of [[0, 0.5], [0.25, 0.62], [0.7, 0.5], [0.93, 0.62], [1, 0]]) v.addColorStop(p, `rgba(150,154,160,${a})`); g.fillStyle = v; g.fillRect(0, 0, 256, 256);
    this.wisch = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false });
    for (const r of this.raeder) { const m = new T.Mesh(new T.CircleGeometry(0.212, 48), this.wisch); const aussen = -1; m.position.z = aussen * 0.099; m.rotation.y = Math.PI; m.name = 'wisch'; r.add(m); }
    // Lichthöfe
    const h = document.createElement('canvas'); h.width = h.height = 128; const hg = h.getContext('2d'), hv = hg.createRadialGradient(64, 64, 0, 64, 64, 64); hv.addColorStop(0, 'rgba(255,255,255,1)'); hv.addColorStop(0.12, 'rgba(255,255,255,.5)'); hv.addColorStop(0.4, 'rgba(255,255,255,.1)'); hv.addColorStop(1, 'rgba(255,255,255,0)'); hg.fillStyle = hv; hg.fillRect(0, 0, 128, 128);
    const ht = new T.CanvasTexture(h), hof = (farbe, gr, orte) => orte.map(o => { const s = new T.Sprite(new T.SpriteMaterial({ map: ht, color: farbe, blending: T.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); s.scale.setScalar(gr); s.position.set(...o); s.renderOrder = 4; this.karosse.add(s); return s; });
    this.hoefe = { vorn: hof('#ffe9c4', 0.85, [[1.93, 0.716, 0.59], [1.93, 0.716, -0.59], [1.98, 0.697, 0.474], [1.98, 0.697, -0.474]]), hinten: hof('#ff2018', 0.8, [[-2.02, 0.9, 0.68], [-2.02, 0.9, -0.68], [-1.85, 1.275, 0]]) };
    this.szene.environment = this.umgebungen[this.dunkel ? 'dunkel' : 'hell']; this.licht(false, 0); this.neu();
  }

  material(name, node, ao) {
    if (TEILE.includes(node)) {
      const [c, me, ro] = TECHNIK[name]; const m = std({ color: c, metalness: me, roughness: ro }, { huelle: false, f0: 0.08 + me * 0.3, rau: 0.25, ao });
      (this.technik ??= {})[node] ??= []; this.technik[node].push([m, new T.Color(c), name]); return m;
    }
    const k = name + ao; if (!this.mats.has(k)) { const m = (REZEPT[name] ?? REZEPT.schwarz)(ao); m.name = name; m.userData.klar = m.transparent; this.mats.set(k, m); }
    return this.mats.get(k);
  }
  jedes(name, f) { for (const m of this.mats.values()) if (m.name === name) f(m); }

  kennzeichen(text) {
    const c = document.createElement('canvas'); c.width = 1040; c.height = 220; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1040, 220); g.strokeStyle = '#111'; g.lineWidth = 7; g.beginPath(); g.roundRect(6, 6, 1028, 208, 16); g.stroke();
    g.fillStyle = '#0b3f96'; g.beginPath(); g.roundRect(9, 9, 88, 202, [13, 0, 0, 13]); g.fill(); g.fillStyle = '#ffd400';
    for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(53 + 27 * Math.sin(i * Math.PI / 6), 62 + 27 * Math.cos(i * Math.PI / 6), 4.4, 0, 7); g.fill(); }
    g.fillStyle = '#fff'; g.font = '700 58px Archivo, Arial, sans-serif'; g.textAlign = 'center'; g.fillText('D', 53, 186);
    g.fillStyle = '#101010'; g.font = '600 172px Archivo, Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText(text ? String(text).toUpperCase() : '118i', 566, 120, 860);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; this.jedes('kennzeichen', m => { m.map?.dispose(); m.map = t; m.needsUpdate = true; }); this.neu();
  }

  // ---------- Zustände ----------
  thema(dunkel) { this.dunkel = dunkel; if (!this.fahren) this.grundton(dunkel); this.neu(); }
  grundton(dunkel) {
    this.szene.environment = this.umgebungen[dunkel ? 'dunkel' : 'hell']; u.uDunkel.value = dunkel ? 1 : 0; u.uGrund.value.setRGB(...(dunkel ? [0, 0, 0] : [1, 1, 1]));
    this.r.setClearColor(new T.Color().setRGB(...(dunkel ? [0, 0, 0] : [1, 1, 1])), 1); u.uPanel.value = dunkel ? 6.5 : 8; u.uBodenlicht.value = this.fahren ? 0.55 : dunkel ? 0.9 : 0.75; u.uWand.value = this.fahren ? 0.5 : dunkel ? 0.8 : 0.3; this.r.toneMappingExposure = dunkel ? 1.25 : 1.0;
  }
  /** Leuchten gehen nacheinander an, von hinten nach vorn. */
  einschalten(dauer = 1.5) { if (this.ruhig) { u.uAn.value = 3; return this.neu(); } this.anVon = performance.now(); this.anDauer = dauer * 1000; u.uAn.value = 0; this.neu(); }
  modus(fahren) {
    if (fahren === this.fahren) return; this.fahren = fahren; this.dreh = { az: 0, el: 0, zoom: 1 };
    if (fahren) this.zeige(null); u.uFahrt.value = u.uTunnel.value = fahren ? 1 : 0; this.roehre.visible = fahren; u.uWeg.value = 0;
    this.grundton(fahren || this.dunkel); this.licht(fahren, 0); this.einschalten(fahren ? 1.1 : 0.7);
    if (!fahren) { u.uUnschaerfe.value = 0; this.karosse.rotation.z = 0; this.karosse.position.y = 0; this.wisch.opacity = 0; }
    this.fliege(fahren ? FAHRBLICKE[0] : BLICKE.frei, fahren ? 900 : 700);
  }
  licht(an, bremse = 0) {
    this.lampen = an; u.uScheinwerfer.value = an ? 1 : 0; u.uBrems.value = bremse;
    this.jedes('angel', m => m.emissiveIntensity = an ? 3.4 : 0); this.jedes('linse', m => m.emissiveIntensity = an ? 5 : 0);
    this.jedes('ruecklicht', m => m.emissiveIntensity = an ? 2.2 : 0); this.jedes('bremslicht', m => m.emissiveIntensity = bremse ? 7 : an ? 0.4 : 0); this.jedes('rueckglas', m => m.emissiveIntensity = bremse ? 0.55 : an ? 0.16 : 0.02);
    if (this.hoefe) { for (const s of this.hoefe.vorn) s.material.opacity = an ? 0.55 : 0; for (const s of this.hoefe.hinten) s.material.opacity = bremse ? 0.75 : 0; this.hoefe.hinten[2].material.opacity = bremse ? 0.35 : 0; }
    this.neu();
  }
  /** Durchsicht: Karosserie wird gläsern, das Bauteil leuchtet in M-Rot. */
  zeige(teil) {
    if (teil && !BLICKE[teil]) teil = null; this.teil = teil; const innen = teil && teil !== 'raeder'; this.xSoll = innen ? 1 : 0;
    for (const [node, l] of Object.entries(this.technik ?? {})) for (const [m, c, name] of l) {
      const rot = node === teil && (name === 'marke' || !['nox', 'batterie', 'elv', 'combox'].includes(node) && name !== 'kupfer');
      m.color.copy(rot ? new T.Color('#e7222e') : c); m.emissive.set(rot ? '#e7222e' : '#000'); m.emissiveIntensity = rot ? 0.35 : 0; }
    if (!this.fahren) { this.dreh = { az: 0, el: 0, zoom: 1 }; this.fliege(BLICKE[teil] ?? BLICKE.frei); }
    this.neu();
  }
  fliege(b, ms = 1100) { this.von = { ...this.lage(), t: performance.now(), ms: this.ruhig ? 1 : ms }; this.blick = { ...b, z: [...b.z] }; this.dreh = { az: 0, el: 0, zoom: 1 }; this.neu(); }
  lage() { const b = this.blick, d = this.dreh; return { z: this.jetzt?.z ?? b.z, az: this.jetzt?.az ?? b.az + d.az, el: this.jetzt?.el ?? b.el + d.el, w: this.jetzt?.w ?? b.w * d.zoom }; }

  eingabe() {
    const el = this.leinwand, f = new Map(); let ab = 0;
    el.style.touchAction = 'pan-y';
    el.addEventListener('pointerdown', e => { f.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); ab = 0; });
    el.addEventListener('pointermove', e => {
      const p = f.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1];
      if (f.size === 2) { const [a, b] = [...f.values()], vor = Math.hypot(a[0] - b[0], a[1] - b[1]); p[0] = e.clientX; p[1] = e.clientY; const [c, d] = [...f.values()], n = Math.hypot(c[0] - d[0], c[1] - d[1]); this.dreh.zoom = klemm(this.dreh.zoom * vor / Math.max(n, 1), 0.45, 1.5); }
      else { this.dreh.az += dx * 0.0075; this.dreh.el = klemm(this.dreh.el + dy * 0.005, 0.02 - this.blick.el, 1.35 - this.blick.el); p[0] = e.clientX; p[1] = e.clientY; }
      ab += Math.abs(dx) + Math.abs(dy); if (ab > 4) { this.von = null; this.benutzt?.(); } this.neu();
    });
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, e => f.delete(e.pointerId));
    el.addEventListener('wheel', e => { if (!e.ctrlKey && !this.fahren && !matchMedia('(min-width:1000px)').matches) return; e.preventDefault(); this.dreh.zoom = klemm(this.dreh.zoom * Math.exp(e.deltaY * 0.0012), 0.45, 1.5); this.neu(); }, { passive: false });
    el.addEventListener('keydown', e => { const s = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key]; if (!s || this.fahren) return; e.preventDefault(); this.dreh.az += s[0]; this.dreh.el = klemm(this.dreh.el + s[1], 0.02 - this.blick.el, 1.35 - this.blick.el); this.neu(); });
  }

  groesse(b, h) {
    if (!b || !h) return; this.b = b; this.h = h; const dpr = Math.min(devicePixelRatio || 1, 2) * [1, 0.8, 0.62, 0.5][this.stufe];
    this.r.setPixelRatio(dpr); this.r.setSize(b, h, false); this.kamera.aspect = b / h; this.neu();
  }
  neu() { this.schmutzig = true; }

  stelleKamera(jetzt) {
    const b = this.blick, d = this.dreh; let l = { z: b.z, az: b.az + d.az, el: b.el + d.el, w: b.w * d.zoom };
    if (this.von) {
      const t = klemm((jetzt - this.von.t) / this.von.ms, 0, 1), e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, v = this.von;
      let da = l.az - v.az; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI;
      l = { z: l.z.map((x, i) => misch(v.z[i], x, e)), az: v.az + da * e, el: misch(v.el, l.el, e), w: misch(v.w, l.w, e) }; if (t >= 1) this.von = null; else this.neu();
    }
    this.jetzt = l; const k = this.kamera, halbV = Math.tan(k.fov * Math.PI / 360), halbH = halbV * k.aspect;
    // Bildausschnitt: Breite w muss passen, auf hohen Bildschirmen begrenzt die Breite
    const abst = Math.max(l.w / 2 / halbH, l.w * 0.36 / halbV) + 0.9;
    const hoch = this.fahren ? (k.aspect < 1 ? 0.20 : 0.10) : 0; this.versatz = [0, misch(this.versatz[1], -hoch, this.von ? 0.15 : 1)];
    const [x, y, z] = l.z; k.position.set(x + Math.cos(l.az) * Math.cos(l.el) * abst, Math.max(0.12, y + Math.sin(l.el) * abst), z + Math.sin(l.az) * Math.cos(l.el) * abst); k.lookAt(x, y, z);
    k.setViewOffset(this.b, this.h, -this.versatz[0] * this.b, -this.versatz[1] * this.h, this.b, this.h);
    k.updateMatrixWorld();
  }

  spiegeln() {
    const k = this.kamera, s = this.spiegelKamera; if (this.stufe > 1) { u.uSpiegelAn.value = 0; return; } u.uSpiegelAn.value = 1;
    s.matrixAutoUpdate = false; s.projectionMatrix.copy(k.projectionMatrix); s.projectionMatrixInverse.copy(k.projectionMatrixInverse);
    const M = new T.Matrix4().makeScale(1, -1, 1); this.auto.applyMatrix4(M); this.auto.updateMatrixWorld(true);
    this.flaeche.visible = false; const roe = this.roehre.visible; this.roehre.visible = false;
    const tm = this.r.toneMapping; const alt = this.r.getClearColor(new T.Color()), aa = this.r.getClearAlpha();
    this.r.setRenderTarget(this.spiegelZiel); this.r.setClearColor(0, 0); this.r.clear(); this.spiegelnd = true;
    // Gespiegelt dreht sich der Umlaufsinn, three.js erkennt das an der negativen Determinante
    this.r.render(this.szene, k); this.r.setRenderTarget(null); this.r.setClearColor(alt, aa); this.r.toneMapping = tm;
    this.auto.applyMatrix4(M); this.auto.updateMatrixWorld(true); this.flaeche.visible = true; this.roehre.visible = roe;
    u.uSpiegelM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(k.projectionMatrix).multiply(k.matrixWorldInverse);
  }

  /** Ein Bild. m ist der Motor im Fahrmodus. Gibt true zurück, wenn gezeichnet wurde. */
  bild(jetzt, dt, m) {
    if (!this.b || !this.knoten) return false;
    if (this.anVon) { const t = (jetzt - this.anVon) / this.anDauer; u.uAn.value = t * 1.6; if (t >= 1.9) this.anVon = 0; this.neu(); }
    const x = u.uX.value; if (Math.abs(x - this.xSoll) > 0.001) { u.uX.value = this.ruhig ? this.xSoll : Math.abs(x - this.xSoll) < 0.01 ? this.xSoll : misch(x, this.xSoll, 1 - Math.exp(-dt * 6)); this.durchsicht(u.uX.value); this.neu(); }
    if (this.fahren && m) {
      const s = m.v * dt, w = m.weg; u.uWeg.value = w % 3840; u.uUnschaerfe.value = Math.min(1.3, m.v * 0.011);
      this.radwinkel += klemm(s / 0.317, -0.27, 0.27); this.wisch.opacity = klemm((m.v - 7) / 12, 0, 0.92);
      const lauf = m.zustand !== 'aus' ? m.rpm : 0, zittern = lauf ? Math.sin(jetzt * 0.001 * Math.PI * 2 * Math.min(lauf / 60, 19)) * (m.zustand === 'laeuft' ? 0.00035 * (1 + 3 * Math.exp(-(lauf - 500) / 260)) : 0.0022) : 0, strasse = m.v > 1 ? (Math.sin(w * 0.9) + Math.sin(w * 2.3 + 1)) * 0.0009 * Math.min(1, m.v / 25) : 0;
      this.karosse.rotation.z = -m.nick + (this.ruhig ? 0 : strasse * 0.6); this.karosse.rotation.x = this.ruhig ? 0 : zittern * 1.6; this.karosse.position.y = this.ruhig ? 0 : strasse * 1.6;
      const f = klemm(m.v / 62, 0, 1); this.kamera.fov = misch(this.kamera.fov, (this.kamera.aspect < 1 ? 38 : 26) + 12 * f, 0.05); this.schub = misch(this.schub ?? 0, m.a, 0.06);
      this.neu();
    } else if (this.kamera.fov !== 24) { this.kamera.fov = Math.abs(this.kamera.fov - 24) < 0.05 ? 24 : misch(this.kamera.fov, 24, 0.12); this.neu(); }
    if (!this.schmutzig) return false; this.schmutzig = false;
    if (this.raeder) for (const [i, r] of this.raeder.entries()) { const w = this.radwinkel * (i % 2 ? 1 : -1); r.rotation.set(0, i % 2 ? Math.PI : 0, w, 'YXZ'); }
    this.kamera.updateProjectionMatrix(); this.stelleKamera(jetzt); this.spiegeln(); this.r.render(this.szene, this.kamera); this.nach?.(); return true;
  }
  durchsicht(x) {
    const an = x > 0.004; for (const m of this.mats.values()) if (m.userData.huelle) { const t = an || m.userData.klar; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } m.depthWrite = !an && !['frontglas', 'seitenglas', 'heckglas', 'scheinwerferglas'].includes(m.name); }
    for (const n of TEILE) this.knoten[n].visible = an;
  }
  /** Bildposition eines Punktes am Auto, in Pixeln der Bühne. */
  ort(p) { const v = new T.Vector3(...p).project(this.kamera); return [(v.x + 1) / 2 * this.b, (1 - v.y) / 2 * this.h, v.z < 1]; }
  /** Läuft es ruckelig, wird die Auflösung stufenweise gesenkt. */
  messen(dt) { const z = this.zeiten; z.push(dt); if (z.length < 50) return; z.sort((a, b) => a - b); const m = z[25]; z.length = 0; if (m > 0.028 && this.stufe < 3) { this.stufe++; this.groesse(this.b, this.h); } }
}
