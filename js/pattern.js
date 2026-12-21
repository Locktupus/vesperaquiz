// Padrões minimalistas por trás dos gradientes.
//
// Cada gradiente da interface tem um padrão associado, sempre o mesmo:
//   ondas   camadas onduladas sobrepostas, com sombra suave (gradiente da marca)
//   seda    dobras largas e desfocadas, com um brilho quente
//   nevoa   manchas desfocadas em remoinho, com grão de película
//   feixes  faixas diagonais com linhas de luz finas
//   colinas colinas em camadas sobre um horizonte com brilho
//   relevo  formas orgânicas em relevo, com aresta de luz e grão
//   veus    fitas translúcidas sobrepostas, com arestas finas
//   riscas  riscas onduladas em diagonal, repetidas, com sombra suave
//   arcos   arcos largos concêntricos a partir de um canto
// As cores são as paragens do próprio gradiente (do escuro para o claro),
// por isso o padrão nunca traz cores de fora. Gera-se um SVG em data URI,
// guardado em cache, para usar como background-image.

export const PATTERNS = ['ondas', 'seda', 'nevoa', 'feixes', 'colinas', 'relevo', 'veus', 'riscas', 'arcos'];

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

  /* Colinas: céu claro com brilho no horizonte e camadas de colinas à frente, cada vez mais escuras. */
  colinas(s, detail) {
    const defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s[1]}"/><stop offset="0.7" stop-color="${s[3]}"/></linearGradient>`
      + `<radialGradient id="sun" cx="0.55" cy="0.68" r="0.35"><stop offset="0" stop-color="${mix(s[3], '#FFF6E5', 0.7)}" stop-opacity="0.95"/><stop offset="1" stop-color="${s[3]}" stop-opacity="0"/></radialGradient>`
      + `<filter id="sh" x="-10%" y="-40%" width="120%" height="180%"><feDropShadow dx="0" dy="-4" stdDeviation="7" flood-color="${s[0]}" flood-opacity="0.25"/></filter>`;
    let body = `<rect width="${W}" height="${H}" fill="url(#sky)"/><rect width="${W}" height="${H}" fill="url(#sun)"/>`;
    const hills = detail
      ? [[205, 60, 0.15], [222, 45, 0.35], [240, 55, 0.6], [262, 40, 0.85]]
      : [[200, 70, 0.3], [240, 55, 0.8]];
    hills.forEach(([y, a, t], k) => {
      const x = 90 + k * 130;
      body += `<path filter="url(#sh)" fill="${mix(s[2], s[0], t)}" d="M-20 ${y + 30} C ${x - 80} ${y - a}, ${x + 40} ${y - a}, ${x + 140} ${y + 10} S ${x + 330} ${y - a * 0.6}, ${W + 20} ${y + 20} L ${W + 20} ${H + 20} L -20 ${H + 20} Z"/>`;
    });
    return { defs, body, grain: 0.04 };
  },

  /* Relevo: formas orgânicas claras sobre fundo escuro, com aresta de luz e sombra interior. */
  relevo(s, detail) {
    const defs = `<filter id="bl" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${detail ? 10 : 6}"/></filter>`
      + `<linearGradient id="fa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(s[3], '#FFFFFF', 0.25)}"/><stop offset="1" stop-color="${s[1]}"/></linearGradient>`
      + `<clipPath id="c1"><path d="M-40 330 C -20 220, 160 170, 300 220 S 520 150, 640 90 L 640 330 Z"/></clipPath>`
      + `<clipPath id="c2"><path d="M150 -20 C 130 70, 230 120, 360 90 S 560 20, 640 50 L 640 -20 Z"/></clipPath>`;
    const blob = (clip, d) => `<g clip-path="url(#${clip})"><path d="${d}" fill="url(#fa)"/><path d="${d}" fill="none" stroke="${s[0]}" stroke-width="26" opacity="0.45" filter="url(#bl)"/></g>`;
    const body = `<rect width="${W}" height="${H}" fill="${s[0]}"/>`
      + blob('c1', 'M-40 330 C -20 220, 160 170, 300 220 S 520 150, 640 90 L 640 330 Z')
      + blob('c2', 'M150 -20 C 130 70, 230 120, 360 90 S 560 20, 640 50 L 640 -20 Z')
      + `<ellipse cx="40" cy="40" rx="120" ry="95" fill="url(#fa)" opacity="0.9"/>`;
    return { defs, body, grain: 0.12 };
  },

  /* Véus: fitas largas translúcidas que se cruzam, com uma aresta clara fina. */
  veus(s, detail) {
    const defs = base(s, 'x1="0" y1="1" x2="1" y2="0"') + `<filter id="bl" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${detail ? 16 : 10}"/></filter>`;
    const ribbon = (d, fill, op) => `<path d="${d}" fill="${fill}" opacity="${op}"/><path d="${d}" fill="none" stroke="${mix(s[3], '#FFFFFF', 0.5)}" stroke-width="1.5" opacity="0.55"/>`;
    const body = `<rect width="${W}" height="${H}" fill="url(#b)"/>`
      + `<g filter="url(#bl)"><ellipse cx="170" cy="250" rx="180" ry="90" fill="${s[0]}" opacity="0.45"/><ellipse cx="470" cy="190" rx="170" ry="80" fill="${s[3]}" opacity="0.6"/></g>`
      + ribbon('M-30 80 C 120 10, 260 160, 420 90 S 600 40, 640 70 L 640 150 C 560 110, 470 200, 330 190 S 80 120, -30 170 Z', s[3], 0.32)
      + ribbon('M-30 230 C 100 150, 230 120, 360 170 S 560 300, 640 220 L 640 330 L -30 330 Z', s[0], 0.25)
      + ribbon('M120 -20 C 160 90, 300 140, 380 260 L 300 330 C 230 210, 120 150, 40 -20 Z', s[2], 0.3);
    return { defs, body, grain: 0.04 };
  },

  /* Riscas: ondas repetidas em diagonal, cada uma com a sua sombra, como papel recortado. */
  riscas(s, detail) {
    const defs = base(s, 'x1="0" y1="1" x2="1" y2="0"') + `<filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="3" dy="3" stdDeviation="${detail ? 4 : 3}" flood-color="${s[0]}" flood-opacity="0.42"/></filter>`;
    let body = `<rect width="${W}" height="${H}" fill="url(#b)"/>`;
    const step = detail ? 52 : 85;
    const n = Math.ceil((W + H) / step) + 2;
    for (let k = 0; k <= n; k++) {
      const x = -H + k * step;
      const c = mix(s[0], s[3], Math.min(1, 0.15 + k / n));
      let d = `M${x} ${H + 20}`;
      for (let y = H + 20, i = 0; y > -60; y -= 56, i++) d += ` q ${i % 2 ? -20 : 70} -28 25 -56`;
      d += ` L ${W + 400} -40 L ${W + 400} ${H + 20} Z`;
      body += `<path filter="url(#sh)" fill="${c}" d="${d}"/>`;
    }
    return { defs, body, grain: 0.03 };
  },

  /* Arcos: bandas largas concêntricas a partir do canto de baixo à esquerda. */
  arcos(s, detail) {
    const defs = `<filter id="sh" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="-4" dy="2" stdDeviation="6" flood-color="${s[0]}" flood-opacity="0.22"/></filter>`;
    let body = `<rect width="${W}" height="${H}" fill="${s[3]}"/>`;
    const n = detail ? 9 : 5;
    for (let k = n; k >= 1; k--) {
      const r = 80 + k * (detail ? 78 : 140);
      body += `<circle filter="url(#sh)" cx="-60" cy="${H + 40}" r="${r}" fill="${mix(s[0], s[3], (k - 1) / n)}"/>`;
    }
    return { defs, body, grain: 0.03 };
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
  toBitmap(key, url, detail);
  return url;
}

/* Os padrões têm desfoque e grão (filtros SVG), que o browser volta a calcular
   sempre que desenha o elemento noutro tamanho: ao abrir ou fechar a barra
   lateral, ao rodar o telemóvel, em cada página nova. Por isso, quando o browser
   está livre, cada padrão passa uma vez a imagem (bitmap), que custa pouco a
   desenhar em qualquer tamanho, e os elementos que o usam trocam para ela. */
const queue = [];
let busy = false;
function toBitmap(key, svgUrl, detail) {
  if (typeof document === 'undefined' || !document.createElement('canvas').getContext) return;
  queue.push([key, svgUrl, detail]);
  if (busy) return;
  busy = true;
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
  const step = () => idle(async () => {
    const job = queue.shift();
    if (!job) { busy = false; return; }
    await rasterize(...job).catch(() => null);
    step();
  }, { timeout: 2000 });
  step();
}
async function rasterize(key, svgUrl, detail) {
  const scale = detail ? 2.5 : 1; // capas largas (até ~1500 px) com nitidez; azulejos pequenos
  const img = new Image();
  img.src = svgUrl.slice(5, -2); // tira url(" … ")
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = W * scale; canvas.height = H * scale;
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.9));
  if (!blob) return;
  const bitmapUrl = `url("${URL.createObjectURL(blob)}")`;
  cache.set(key, bitmapUrl);
  for (const el of document.querySelectorAll('[style*="--pattern"]')) {
    if (el.style.getPropertyValue('--pattern') === svgUrl) el.style.setProperty('--pattern', bitmapUrl);
  }
}
