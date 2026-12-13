// Padrões minimalistas por trás dos gradientes.
//
// Cada gradiente da interface tem um padrão associado, sempre o mesmo:
//   ondas   camadas onduladas sobrepostas, com sombra suave (gradiente da marca)
//   seda    dobras largas e desfocadas, com um brilho quente
//   nevoa   manchas desfocadas em remoinho, com grão de película
//   feixes  faixas diagonais com linhas de luz finas
// As cores são as paragens do próprio gradiente (do escuro para o claro),
// por isso o padrão nunca traz cores de fora. Gera-se um SVG em data URI,
// guardado em cache, para usar como background-image.

export const PATTERNS = ['ondas', 'seda', 'nevoa', 'feixes'];

const cache = new Map();
const W = 600, H = 300;

/** Mistura duas cores hex (t entre 0 e 1). */
function mix(a, b, t) {
  const p = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

function grain(opacity) {
  return `<filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>`
    + `<rect width="${W}" height="${H}" filter="url(#g)" opacity="${opacity}"/>`;
}

function base(s, angle = 'x1="0" y1="1" x2="1" y2="0"') {
  return `<linearGradient id="b" ${angle}><stop offset="0" stop-color="${s[0]}"/><stop offset="0.55" stop-color="${s[1]}"/><stop offset="1" stop-color="${s[2]}"/></linearGradient>`;
}

const DRAW = {
  /* Ondas: camadas onduladas em diagonal, cada uma mais clara, com sombra para cima. */
  ondas(s, detail) {
    const defs = base(s, 'x1="1" y1="0" x2="0" y2="1"') + `<filter id="sh" x="-10%" y="-30%" width="120%" height="160%"><feDropShadow dx="0" dy="-6" stdDeviation="8" flood-color="${s[0]}" flood-opacity="0.32"/></filter>`;
    let body = `<rect width="${W}" height="${H}" fill="url(#b)"/>`;
    const n = detail ? 5 : 3;
    const amp = [38, 24, 46, 30, 40];
    for (let k = 0; k < n; k++) {
      const step = detail ? 62 : 95;
      const y0 = 40 + k * step, y1 = -70 + k * step, a = amp[k % amp.length];
      const c = mix(s[1], s[3], (k + 1) / n);
      body += `<path filter="url(#sh)" fill="${c}" d="M-20 ${y0} C 90 ${y0 - a}, 170 ${y0 + a * 0.8}, 280 ${(y0 + y1) / 2 + 10} S 470 ${y1 - a}, ${W + 20} ${y1} L ${W + 20} ${H + 20} L -20 ${H + 20} Z"/>`;
    }
    return { defs, body, grain: 0.05 };
  },

  /* Seda: dobras largas desfocadas e um brilho quente no canto. */
  seda(s, detail) {
    const defs = base(s, 'x1="0" y1="0.8" x2="1" y2="0.2"')
      + `<filter id="bl" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${detail ? 22 : 14}"/></filter>`
      + `<radialGradient id="glow" cx="0.78" cy="0.12" r="0.45"><stop offset="0" stop-color="${mix(s[3], '#FFF4DC', 0.55)}" stop-opacity="0.9"/><stop offset="1" stop-color="${s[3]}" stop-opacity="0"/></radialGradient>`;
    const body = `<rect width="${W}" height="${H}" fill="url(#b)"/>`
      + `<g filter="url(#bl)" fill="none" stroke-linecap="round">`
      + `<path d="M-40 250 C 120 120, 260 330, 420 170 S 620 40, 680 120" stroke="${s[3]}" stroke-width="70" opacity="0.55"/>`
      + `<path d="M-60 120 C 100 30, 230 200, 380 90 S 560 -20, 660 30" stroke="${s[2]}" stroke-width="55" opacity="0.5"/>`
      + `<path d="M40 340 C 200 230, 330 360, 520 250" stroke="${s[0]}" stroke-width="60" opacity="0.45"/>`
      + `</g><rect width="${W}" height="${H}" fill="url(#glow)"/>`;
    return { defs, body, grain: 0.06 };
  },

  /* Névoa: manchas desfocadas em remoinho, com grão marcado. */
  nevoa(s, detail) {
    const defs = `<filter id="bl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${detail ? 48 : 26}"/></filter>`;
    const body = `<rect width="${W}" height="${H}" fill="${s[1]}"/>`
      + `<g filter="url(#bl)">`
      + `<ellipse cx="60" cy="250" rx="210" ry="120" fill="${s[0]}"/>`
      + `<ellipse cx="470" cy="120" rx="150" ry="95" fill="${s[0]}" opacity="0.85"/>`
      + `<path d="M-20 140 C 120 60, 260 60, 330 150 S 470 300, 640 230" stroke="${s[3]}" stroke-width="95" fill="none" opacity="0.9"/>`
      + `<ellipse cx="200" cy="40" rx="190" ry="60" fill="${s[2]}" opacity="0.8"/>`
      + `</g>`;
    return { defs, body, grain: 0.13 };
  },

  /* Feixes: faixas diagonais e linhas de luz finas, desfocadas nas pontas. */
  feixes(s, detail) {
    const defs = base(s, 'x1="0" y1="1" x2="1" y2="0"')
      + `<filter id="soft"><feGaussianBlur stdDeviation="1.6"/></filter>`
      + `<linearGradient id="ln" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${s[3]}" stop-opacity="0"/><stop offset="0.5" stop-color="${mix(s[3], '#FFFFFF', 0.5)}" stop-opacity="0.95"/><stop offset="1" stop-color="${s[3]}" stop-opacity="0"/></linearGradient>`;
    let body = `<rect width="${W}" height="${H}" fill="url(#b)"/>`;
    const n = detail ? 6 : 4;
    for (let k = 0; k < n; k++) {
      const x = -120 + k * (detail ? 130 : 190);
      const w = detail ? 70 : 100;
      body += `<polygon points="${x},${H} ${x + w},${H} ${x + w + 300},0 ${x + 300},0" fill="${k % 2 ? s[0] : s[2]}" opacity="${k % 2 ? 0.28 : 0.22}"/>`;
      body += `<line x1="${x + w}" y1="${H}" x2="${x + w + 300}" y2="0" stroke="url(#ln)" stroke-width="2.2" filter="url(#soft)"/>`;
    }
    return { defs, body, grain: 0.05 };
  },
};

/**
 * URL CSS com o padrão. stops: quatro cores do escuro para o claro.
 * detail: true para faixas grandes, false para azulejos pequenos.
 */
export function patternURL(kind, stops, detail = true) {
  const k = PATTERNS.includes(kind) ? kind : 'ondas';
  const key = `${k}|${stops.join(',')}|${detail}`;
  if (cache.has(key)) return cache.get(key);
  const { defs, body, grain: g } = DRAW[k](stops, detail);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}${detail ? grain(g) : ''}</svg>`;
  const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  cache.set(key, url);
  return url;
}
