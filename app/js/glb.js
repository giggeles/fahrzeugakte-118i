// Kleiner Lader für das eigene Modell (GLB mit quantisierten Punkten), mit Ladefortschritt.
import { BufferAttribute, BufferGeometry, Group, Mesh, SRGBColorSpace, Texture } from 'three';

export async function ladeModell(url, material, fortschritt = () => {}) {
  // Artefakte auf claude.ai liefern keine .glb-Dateien aus, dort liegt dasselbe Modell als Base64 in JSON
  const alsText = !!window.claude; if (alsText) url += '.json';
  const a = await fetch(url);
  if (!a.ok) throw new Error('Modell nicht erreichbar: ' + a.status);
  const gesamt = +a.headers.get('content-length') || (alsText ? 7.64e6 : 5.73e6), teile = [];
  let n = 0;
  if (a.body?.getReader) {
    const r = a.body.getReader();
    for (;;) { const { done, value } = await r.read(); if (done) break; teile.push(value); n += value.length; fortschritt(Math.min(1, n / gesamt)); }
  } else { const b = new Uint8Array(await a.arrayBuffer()); teile.push(b); n = b.length; }
  let roh = new Uint8Array(n), o = 0;
  for (const t of teile) { roh.set(t, o); o += t.length; }
  if (alsText) { const b = atob(JSON.parse(new TextDecoder().decode(roh)).glb); roh = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) roh[i] = b.charCodeAt(i); }

  const dv = new DataView(roh.buffer), jl = dv.getUint32(12, true);
  const js = JSON.parse(new TextDecoder().decode(roh.subarray(20, 20 + jl))), start = 28 + jl;
  const Typ = { 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const attribut = i => {
    const acc = js.accessors[i], v = js.bufferViews[acc.bufferView], T = Typ[acc.componentType];
    const breite = v.byteStride ? v.byteStride / T.BYTES_PER_ELEMENT : { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type];
    return new BufferAttribute(new T(roh.buffer, start + v.byteOffset, acc.count * breite), breite, !!acc.normalized);
  };
  // Fotos für Rückleuchten und Innenraum stecken als JPEG in der Datei
  const bilder = await Promise.all((js.images ?? []).map(async i => {
    const v = js.bufferViews[i.bufferView], b = await createImageBitmap(new Blob([roh.subarray(start + v.byteOffset, start + v.byteOffset + v.byteLength)], { type: i.mimeType }));
    const t = new Texture(b); t.flipY = false; t.colorSpace = SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
  }));
  const bild = m => { const i = m.pbrMetallicRoughness.baseColorTexture?.index; return i === undefined ? null : bilder[js.textures[i].source]; };
  const geometrien = new Map(), knoten = {}, wurzel = new Group();
  for (const k of js.nodes) {
    const g = new Group(); g.name = k.name;
    if (k.translation) g.position.fromArray(k.translation);
    if (k.rotation) g.quaternion.fromArray(k.rotation);
    if (!geometrien.has(k.mesh)) geometrien.set(k.mesh, js.meshes[k.mesh].primitives.map(p => {
      const geo = new BufferGeometry();
      geo.setAttribute('position', attribut(p.attributes.POSITION)); geo.setAttribute('normal', attribut(p.attributes.NORMAL));
      if (p.attributes._AO !== undefined) geo.setAttribute('ao', attribut(p.attributes._AO));
      if (p.attributes.TEXCOORD_0 !== undefined) geo.setAttribute('uv', attribut(p.attributes.TEXCOORD_0));
      geo.setIndex(attribut(p.indices)); geo.computeBoundingSphere();
      return [geo, js.materials[p.material].name, bild(js.materials[p.material])];
    }));
    for (const [geo, name, foto] of geometrien.get(k.mesh)) {
      const m = new Mesh(geo, material(name, k.name, !!geo.attributes.ao, foto)); m.name = name;
      if (k.scale) m.scale.fromArray(k.scale);
      g.add(m);
    }
    knoten[k.name] = g; wurzel.add(g);
  }
  return { wurzel, knoten };
}
