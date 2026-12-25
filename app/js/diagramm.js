// Zwei kleine Diagramme als SVG: Linie (Verbrauch, Preis) und Säulen (Monate). Antippen oder Überfahren zeigt den Wert.
const H = 200, L = 44, R = 12, O = 12, U = 26;
const rund = (min, max) => { const s = Math.max(max - min, 1e-6), p = 10 ** Math.floor(Math.log10(s / 3)), q = [1, 2, 5, 10].map(k => k * p).find(k => s / k <= 4); const a = Math.floor(min / q) * q, n = Math.ceil((max - a) / q - 1e-9); return Array.from({ length: n + 1 }, (_, i) => a + i * q); };

/** punkte: [{ x: Beschriftung, y: Zahl, info: Text }]. art: 'linie' oder 'saeulen'. */
export function diagramm(ziel, punkte, { art = 'linie', zahl = y => y.toLocaleString('de-DE'), name }) {
  const B = Math.max(280, ziel.clientWidth || 340), Y = punkte.map(p => p.y), spanne = Math.max(...Y) - Math.min(...Y), T = art === 'linie' ? rund(Math.min(...Y) - spanne * 0.1 - (spanne ? 0 : Y[0] * 0.05), Math.max(...Y) + (spanne ? 0 : Y[0] * 0.05)) : rund(0, Math.max(...Y, 1));
  const y = v => O + (H - O - U) * (1 - (v - T[0]) / (T.at(-1) - T[0])), schritt = (B - L - R) / (art === 'linie' ? Math.max(1, punkte.length - 1) : punkte.length), x = i => art === 'linie' ? (punkte.length > 1 ? L + 8 + i * (B - L - R - 16) / (punkte.length - 1) : (L + B - R) / 2) : L + (i + 0.5) * schritt;
  const jede = Math.ceil(punkte.length / (B < 420 ? 5 : 7)), marken = punkte.map((p, i) => i % jede === 0 || i === punkte.length - 1 && i % jede >= jede / 2 ? `<text x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="middle">${p.x}</text>` : '').join('');
  const breite = Math.min(24, schritt - 4);
  const daten = art === 'linie'
    ? `<polyline points="${punkte.map((p, i) => `${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ')}"/>` + punkte.map((p, i) => `<circle data-i="${i}" cx="${x(i).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="4.5"/>`).join('')
    : punkte.map((p, i) => { const h = y(T[0]) - y(p.y), r = Math.min(4, h); return h > 0 ? `<path data-i="${i}" d="M${(x(i) - breite / 2).toFixed(1)} ${y(T[0])}v${(-h + r).toFixed(1)}q0 ${-r} ${r} ${-r}h${(breite - 2 * r).toFixed(1)}q${r} 0 ${r} ${r}v${(h - r).toFixed(1)}z"/>` : ''; }).join('');
  ziel.innerHTML = `<figure class="dia ${art}"><figcaption><b></b><span></span></figcaption><svg viewBox="0 0 ${B} ${H}" role="img" aria-label="${name}. Alle Werte stehen auch in der Liste darunter." tabindex="0">${T.map(t => `<line x1="${L}" x2="${B - R}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}"/><text x="${L - 8}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end">${zahl(t)}</text>`).join('')}${marken}${daten}</svg></figure>`;
  const svg = ziel.querySelector('svg'), [wert, was] = ziel.querySelector('figcaption').children; let i = -1;
  const zeige = n => { n = Math.max(0, Math.min(punkte.length - 1, n)); if (n === i) return; i = n; wert.textContent = punkte[n].wert; was.textContent = punkte[n].info; for (const e of svg.querySelectorAll('[data-i]')) e.classList.toggle('an', +e.dataset.i === n); };
  const zeiger = e => { const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * B; zeige(art === 'linie' ? Math.round((px - L - 8) / ((B - L - R - 16) / Math.max(1, punkte.length - 1))) : Math.floor((px - L) / schritt)); };
  svg.onpointermove = svg.onpointerdown = zeiger; svg.onpointerleave = () => zeige(punkte.length - 1); svg.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); zeige(i + d); } };
  zeige(punkte.length - 1);
}
