// Cores derivadas da cor de uma disciplina, por teoria da cor com desvio de matiz.
//
// Num gradiente natural a luz não só clareia: puxa a matiz para o amarelo (h ≈ 90°
// em OKLCH), e a sombra escurece e afasta-se dele. Assim um vermelho clareia para
// coral e escurece para carmim, um âmbar clareia para dourado e escurece para
// castanho-avermelhado, e um azul clareia para cerúleo e escurece para marinho.
// Os azuis nunca escurecem para violeta (o gradiente azul-roxo típico de IA).

import { patternURL } from './pattern.js';

const YELLOW = 90;

/* ---------- sRGB ↔ OKLCH (Björn Ottosson) ---------- */
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function hexToRgb(hex) {
  let s = String(hex).trim().replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  const n = parseInt(s.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
}

export function toOklch(hex) {
  const [r, g, b] = hexToRgb(hex).map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}

function oklchToLinear({ l, c, h }) {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}

/** OKLCH → hex, baixando o croma até a cor caber no sRGB. */
export function toHex(o) {
  let c = o.c, rgb;
  for (let i = 0; i < 40; i++) {
    rgb = oklchToLinear({ ...o, c });
    if (rgb.every((v) => v >= -0.0005 && v <= 1.0005)) break;
    c *= 0.95;
  }
  return `#${rgb.map((v) => Math.round(Math.min(1, Math.max(0, toGam(Math.min(1, Math.max(0, v))))) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Luminância relativa (WCAG) e contraste entre duas cores. */
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(toLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/* ---------- desvio de matiz ---------- */
const wrap = (h) => ((h % 360) + 360) % 360;
/** Diferença assinada mais curta de a para b, em graus (−180…180). */
const delta = (a, b) => ((b - a + 540) % 360) - 180;

const isBlue = (h) => h >= 215 && h <= 280;

/** Aproxima a matiz do amarelo (amount > 0) ou afasta-a (amount < 0), sem o ultrapassar. */
function shiftHue(h, amount) {
  const d = delta(h, YELLOW);
  if (amount > 0) return wrap(h + Math.sign(d) * Math.min(amount, Math.abs(d)));
  let out = wrap(h - Math.sign(d || 1) * -amount);
  return out;
}

/** Tom mais claro: mais luz, matiz para o amarelo, croma um pouco menor. */
export function highlight(hex, step = 1) {
  const o = toOklch(hex);
  // Nos tons perto do amarelo (âmbar a verde, 40–160°) o croma mantém-se, senão o
  // claro fica baço (âmbar a passar a azeitona).
  const warm = o.h >= 40 && o.h <= 160;
  return toHex({ l: Math.min(0.97, o.l + 0.075 * step), c: o.c * (warm ? 1 + 0.06 * step : 1 - 0.08 * step), h: shiftHue(o.h, (warm ? 8 : 16) * step) });
}

/** Tom mais escuro: menos luz, matiz a afastar-se do amarelo, croma mantido. */
export function shadow(hex, step = 1) {
  const o = toOklch(hex);
  // Nos azuis, afastar do amarelo daria violeta: escurecem para marinho
  // (a mesma matiz, menos croma), como o azul real à sombra.
  if (isBlue(o.h)) return toHex({ l: Math.max(0.12, o.l - 0.1 * step), c: o.c * (1 - 0.12 * step), h: wrap(o.h - 3 * step) });
  return toHex({ l: Math.max(0.12, o.l - 0.1 * step), c: o.c * (1 + 0.02 * step), h: shiftHue(o.h, -12 * step) });
}

/* Modo escuro (Definições): os tons suaves passam a escuros com a matiz da
   cor, e o texto na cor passa a claro. Os gradientes e os padrões não mudam. */
export const isDark = () => typeof document !== 'undefined' && document.documentElement.dataset.mode === 'dark';
const DARK_SURFACE = '#181A1F';

/** Fundo suave com a matiz da cor (para cartões e realces): muito claro, ou escuro no modo escuro. */
export function soft(hex, l = 0.965) {
  const o = toOklch(hex);
  if (isDark()) return toHex({ l: 0.25 + (0.965 - l) * 1.1, c: Math.min(o.c * 0.3, 0.045), h: shiftHue(o.h, 6) });
  return toHex({ l, c: Math.min(o.c * 0.22, 0.035), h: shiftHue(o.h, 6) });
}

/** Cor de texto com pelo menos 5:1 sobre o fundo suave (escura, ou clara no modo escuro). */
export function ink(hex) {
  const bg = soft(hex);
  if (isDark()) return lift(hex, bg, 5);
  let o = toOklch(shadow(hex, 0.6));
  while (contrast(toHex(o), bg) < 5 && o.l > 0.2) o = { ...o, l: o.l - 0.02 };
  return toHex(o);
}

/** A cor, clareada até ler bem sobre um fundo escuro. */
function lift(hex, bg = DARK_SURFACE, target = 4.5) {
  let o = toOklch(hex);
  o = { ...o, c: Math.min(o.c, 0.17) };
  while (contrast(toHex(o), bg) < target && o.l < 0.95) o = { ...o, l: o.l + 0.02 };
  return toHex(o);
}

/* ---------- marca ---------- */
/**
 * Gradiente da marca, sempre o mesmo: o cobalto a clarear para azul, verde-azulado
 * e verde. É o mesmo desvio de matiz das disciplinas (o claro puxa para o
 * amarelo), levado mais longe; nunca passa pelo violeta.
 */
export const BRAND = '#1548E8';
export const BRAND_STOPS = ['#1548E8', '#0B6FDB', '#0A8FA6', '#17A47C'];
export const BRAND_PATTERN = 'ondas';
const BRAND_WASH = 'linear-gradient(90deg, #EEF4FF 0%, #E6F6FC 55%, #E5F8EF 100%)';

/*
 * Uma «tinta» pode ser só a cor (hex) ou a própria disciplina ({ color, gradient }).
 * `gradient` (opcional em subjects.json) são quatro paragens do escuro para o
 * claro, com a cor principal em segundo lugar: duas disciplinas com a mesma cor
 * (pares 1 e 2) distinguem-se pelo gradiente. Sem `gradient`, as paragens
 * calculam-se com o desvio de matiz.
 */
const HEX = /^#[0-9a-f]{6}$/i;
function paint(x) {
  if (!x) return { color: null, stops: null };
  if (typeof x === 'string') return { color: x, stops: null };
  const g = Array.isArray(x.gradient) && x.gradient.length === 4 && x.gradient.every((c) => HEX.test(c)) ? x.gradient : null;
  return { color: x.color || null, stops: g };
}
const isBrand = (hex) => !hex || hex.toUpperCase() === BRAND;

/** Quatro paragens (do escuro para o claro) para gradientes e padrões. */
export function stopsFor(x) {
  const { color: hex, stops } = paint(x);
  if (stops) return stops;
  if (isBrand(hex)) return BRAND_STOPS;
  return [shadow(hex), hex, highlight(hex), highlight(hex, 2)];
}

/** Lavagem muito clara do gradiente, para o topo dos cartões. */
export function washFor(x) {
  const { color: hex, stops } = paint(x);
  if (stops) return `linear-gradient(90deg, ${soft(stops[1], 0.958)} 0%, ${soft(stops[3], 0.968)} 100%)`;
  if (isBrand(hex)) return isDark() ? `linear-gradient(90deg, ${soft(BRAND_STOPS[0], 0.958)} 0%, ${soft(BRAND_STOPS[2], 0.962)} 55%, ${soft(BRAND_STOPS[3], 0.968)} 100%)` : BRAND_WASH;
  return `linear-gradient(90deg, ${soft(hex, 0.958)} 0%, ${soft(highlight(hex), 0.968)} 100%)`;
}

/** Gradiente completo (escuro à esquerda, claro à direita). */
export function gradientFor(x) {
  const s = stopsFor(x);
  return `linear-gradient(120deg, ${s[0]} 0%, ${s[1]} 38%, ${s[2]} 72%, ${s[3]} 100%)`;
}

/**
 * Variáveis CSS da cor de uma disciplina, para pôr no elemento que a usa:
 * h('div', { style: accentStyle(s.color) }). Os botões principais do Kumo
 * passam a usar essa cor porque --color-kumo-brand também muda.
 */
export function accentStyle(x) {
  const { color: hex, stops } = paint(x);
  if (!hex) return null;
  const hi = stops ? stops[2] : highlight(hex), lo = stops ? stops[0] : shadow(hex);
  return {
    // No modo escuro, --accent (texto e ícones na cor) clareia; os botões
    // (--color-kumo-brand) mantêm a cor, com texto branco.
    '--accent': isDark() ? lift(hex) : hex,
    '--accent-hi': hi,
    '--accent-lo': lo,
    '--accent-soft': soft(hex),
    '--accent-mid': soft(hex, 0.9),
    '--accent-ink': ink(hex),
    '--accent-wash': washFor(x),
    '--grad-accent': gradientFor(x),
    '--color-kumo-brand': hex,
  };
}

/** accentStyle mais o padrão associado (para azulejos e capas). */
export function paintStyle(x, pattern, detail = true) {
  const p = paint(x).color ? x : BRAND;
  return { ...accentStyle(p), '--pattern': patternURL(pattern || BRAND_PATTERN, stopsFor(p), detail) };
}

/** Aplica accentStyle a um elemento (ou limpa, sem cor). Aceita a cor ou a disciplina. */
export function applyAccent(el, x) {
  const keys = ['--accent', '--accent-hi', '--accent-lo', '--accent-soft', '--accent-mid', '--accent-ink', '--accent-wash', '--grad-accent', '--color-kumo-brand'];
  const style = accentStyle(x);
  if (!style) { keys.forEach((k) => el.style.removeProperty(k)); return; }
  for (const [k, v] of Object.entries(style)) el.style.setProperty(k, v);
}
