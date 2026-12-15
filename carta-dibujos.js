// Dibujos (SVG, sin fondo) para la carta de clientes. Son genéricos: sin marcas ni logos.
// Cada cosa sin foto subida se dibuja según su nombre (sabor → color del granizado; cerveza → botella; etc.)
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
let uid = 0;
const nid = (p) => `${p}${++uid}`;

// ---------- Colores ----------
const SABOR_COLOR = [
  [/mango/, '#ffb703', '#ff7a00'], [/tamarind/, '#d08a4b', '#8a4a1c'], [/lulo/, '#d4ef3a', '#86c22c'],
  [/coco/, '#fffaf0', '#e8dcc4'], [/strawberr|fresa|frutos rojos/, '#ff5c8a', '#e0144c'], [/passion|maracuy/, '#ffe14d', '#f5a300'],
  [/sandia|patilla/, '#ff6b81', '#e8254a'], [/limon|lima/, '#c8f560', '#6fcf2a'], [/uva/, '#b07cff', '#6a1fd6'],
  [/blue|azul|chicle/, '#5fd0ff', '#1f7dff'], [/mora/, '#b8418f', '#6b1250'], [/cereza|cherry/, '#ff4d6d', '#b0062e'],
  [/pina/, '#ffe066', '#f2b705'], [/naranja/, '#ffa94d', '#f76707'], [/menta|hierbabuena/, '#7dffcf', '#1fbf8f'],
  [/kiwi|manzana verde|verde/, '#a8f05a', '#3fae2a'], [/guanabana|vainilla|leche/, '#fff6e0', '#f0dcb0'],
  [/chamoy/, '#e8505b', '#9b1d2a'], [/cafe|chocolate/, '#a0704a', '#5a3420'], [/rojo/, '#ff5c5c', '#c0142a'],
  [/amarill/, '#ffe14d', '#f2b705'],
];
function hashColor(s) {
  let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const hue = h % 360; return [`hsl(${hue} 95% 68%)`, `hsl(${(hue + 18) % 360} 85% 48%)`];
}
export function colorSabor(nombre) {
  const n = norm(nombre);
  for (const [re, a, b] of SABOR_COLOR) if (re.test(n)) return [a, b];
  return hashColor(n);
}
const ARCOIRIS = ['#ff4d8d', '#ffb703', '#5fd0ff', '#b07cff'];

// ---------- Vaso de granizado ----------
// cols: lista de colores (de abajo hacia arriba), escala 0.75–1, extras: { promo, recarga, dos }
// Sticker de la marca pegado en el vaso (sin fondo). Para cambiarlo, reemplaza /img/sticker-vaso.webp
export const STICKER_VASO = '/img/sticker-vaso.webp';
export function vaso(cols = ARCOIRIS, { escala = 1, badge = '', dulces = true, sticker = true } = {}) {
  const g = nid('g'), cl = nid('c'), sh = nid('s');
  const stops = cols.length === 1 ? [[0, cols[0]], [1, cols[0]]] : cols.map((c, i) => [i / (cols.length - 1), c]);
  const s = 0.62 + 0.38 * escala;
  const tx = 60 - 60 * s, ty = 160 - 160 * s;
  return `<svg viewBox="0 0 120 170" class="dib dib-vaso" aria-hidden="true"><defs>
    <linearGradient id="${g}" x1="0" y1="1" x2="0" y2="0">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>
    <clipPath id="${cl}"><path d="M24 62 L96 62 L86 156 Q85 162 79 162 L41 162 Q35 162 34 156 Z"/></clipPath>
    <radialGradient id="${sh}" cx=".3" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
  <g transform="translate(${tx} ${ty}) scale(${s})">
    <rect x="70" y="2" width="8" height="74" rx="4" transform="rotate(14 74 40)" fill="#ff3fd1"/>
    <rect x="70" y="2" width="8" height="74" rx="4" transform="rotate(14 74 40)" fill="url(#${sh})" opacity=".35"/>
    <path d="M30 62 Q30 26 60 24 Q90 26 90 62 Z" fill="url(#${g})"/>
    <ellipse cx="48" cy="40" rx="10" ry="6" fill="#fff" opacity=".35"/>
    ${dulces ? `<path d="M36 44 q6 -10 12 0 t12 0" stroke="#7CFF6B" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M36 44 q6 -10 12 0 t12 0" stroke="#ffe14d" stroke-width="2" fill="none" stroke-linecap="round" stroke-dasharray="3 5"/>
    <circle cx="70" cy="36" r="7" fill="#ff5c8a"/><path d="M66 36 a4 4 0 0 1 8 0" stroke="#fff" stroke-width="2" fill="none"/>` : ''}
    <path d="M30 62 Q30 22 60 20 Q90 22 90 62" fill="#fff" fill-opacity=".14" stroke="#fff" stroke-opacity=".55" stroke-width="2"/>
    <rect x="20" y="58" width="80" height="7" rx="3.5" fill="#f6eeff" opacity=".9"/>
    <g clip-path="url(#${cl})"><rect x="0" y="60" width="120" height="110" fill="url(#${g})"/>
      <path d="M0 70 Q30 64 60 72 T120 68 V60 H0Z" fill="#fff" opacity=".25"/>
      <rect x="34" y="66" width="8" height="92" rx="4" fill="#fff" opacity=".28"/></g>
    ${sticker ? `<image href="${STICKER_VASO}" x="31" y="80" width="58" height="60" preserveAspectRatio="xMidYMid meet" style="filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))"/>` : ''}
    <path d="M24 62 L96 62 L86 156 Q85 162 79 162 L41 162 Q35 162 34 156 Z" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>
  </g>
  ${badge}</svg>`;
}
const badgeTxt = (t, fill = '#ffe14d', ink = '#2a0b45') => `<g transform="translate(92 26) rotate(12)"><path d="M0 -24 L6 -9 L22 -10 L10 1 L16 17 L0 8 L-16 17 L-10 1 L-22 -10 L-6 -9Z" fill="${fill}" stroke="#fff" stroke-width="1.5"/><text y="4" text-anchor="middle" font-family="Baloo 2,system-ui" font-weight="800" font-size="10" fill="${ink}">${t}</text></g>`;
const badgeRecarga = `<g transform="translate(96 30)"><circle r="17" fill="#33e1ff" stroke="#fff" stroke-width="2"/><path d="M-8 2 a8 8 0 1 0 3 -8" fill="none" stroke="#12052a" stroke-width="3.5" stroke-linecap="round"/><path d="M-9 -12 L-4 -6 L-11 -4Z" fill="#12052a"/></g>`;

function dosVasos(cols) {
  const a = vaso(cols, { escala: 0.8 }).replace('<svg viewBox="0 0 120 170" class="dib" aria-hidden="true">', '').replace(/<\/svg>$/, '');
  const b = vaso([...cols].reverse(), { escala: 0.8 }).replace('<svg viewBox="0 0 120 170" class="dib" aria-hidden="true">', '').replace(/<\/svg>$/, '');
  return `<svg viewBox="0 0 170 170" class="dib" aria-hidden="true"><g transform="translate(-6 6)">${a}</g><g transform="translate(52 0)">${b}</g>${badgeTxt('2x', '#33e1ff').replace('translate(92 26)', 'translate(140 28)')}</svg>`;
}

function pecera(cols) {
  const g = nid('g'), c = nid('c');
  return `<svg viewBox="0 0 160 160" class="dib" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="1" x2="1" y2="0">${cols.map((x, i) => `<stop offset="${i / (cols.length - 1)}" stop-color="${x}"/>`).join('')}</linearGradient>
    <clipPath id="${c}"><circle cx="78" cy="96" r="56"/></clipPath></defs>
    <g transform="rotate(-18 112 40)"><rect x="104" y="6" width="18" height="44" rx="5" fill="#ffd84a" opacity=".85"/><rect x="108" y="-6" width="10" height="16" rx="3" fill="#ffd84a"/><rect x="104" y="22" width="18" height="12" fill="#fff" opacity=".85"/></g>
    <rect x="44" y="10" width="6" height="70" rx="3" transform="rotate(-12 47 45)" fill="#ff3fd1"/><rect x="58" y="6" width="6" height="74" rx="3" transform="rotate(-4 61 43)" fill="#33e1ff"/>
    <rect x="92" y="8" width="6" height="72" rx="3" transform="rotate(8 95 44)" fill="#7CFF6B"/>
    <g clip-path="url(#${c})"><rect x="0" y="52" width="160" height="110" fill="url(#${g})"/><path d="M0 58 Q40 50 80 60 T160 56 V40 H0Z" fill="#fff" opacity=".25"/></g>
    <path d="M40 52 Q22 70 22 96 A56 56 0 0 0 134 96 Q134 70 116 52" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/>
    <ellipse cx="78" cy="52" rx="40" ry="7" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/>
    <path d="M38 84 Q36 110 52 130" stroke="#fff" stroke-width="6" fill="none" opacity=".35" stroke-linecap="round"/>
    <path d="M60 70 q6 -9 12 0 t12 0" stroke="#7CFF6B" stroke-width="5" fill="none" stroke-linecap="round"/>
    <circle cx="96" cy="70" r="6" fill="#ff5c8a"/></svg>`;
}

function nevera(cols) {
  const g = nid('g');
  return `<svg viewBox="0 0 160 160" class="dib" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="1" x2="0" y2="0">${cols.map((x, i) => `<stop offset="${i / (cols.length - 1)}" stop-color="${x}"/>`).join('')}</linearGradient></defs>
    <rect x="44" y="4" width="7" height="60" rx="3.5" transform="rotate(-10 47 34)" fill="#ff3fd1"/><rect x="104" y="4" width="7" height="60" rx="3.5" transform="rotate(10 107 34)" fill="#33e1ff"/>
    <path d="M30 46 h100 l-6 98 q-1 10 -11 10 h-66 q-10 0 -11 -10z" fill="url(#${g})"/>
    <path d="M30 46 h100 l-6 98 q-1 10 -11 10 h-66 q-10 0 -11 -10z" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="3"/>
    <rect x="24" y="36" width="112" height="16" rx="6" fill="#f6eeff"/><rect x="62" y="28" width="36" height="10" rx="4" fill="#f6eeff"/>
    <rect x="40" y="62" width="10" height="80" rx="5" fill="#fff" opacity=".3"/>
    <path d="M128 70 q22 0 22 26 t-22 26" fill="none" stroke="#f6eeff" stroke-width="7" stroke-linecap="round"/>
    <circle cx="80" cy="100" r="18" fill="#fff" opacity=".2"/><text x="80" y="107" text-anchor="middle" font-family="Baloo 2,system-ui" font-weight="800" font-size="20" fill="#fff">XL</text></svg>`;
}

// ---------- Bebidas ----------
const COL_NOMBRE = [[/verde/, '#2fbf5a'], [/rojo|roja/, '#e8253f'], [/amarill/, '#ffc92e'], [/azul/, '#2f7dff'], [/negr|b&w|whisky/, '#2a2230'], [/tamarind/, '#a0582a']];
const colorNombre = (n, def) => { for (const [re, c] of COL_NOMBRE) if (re.test(n)) return c; return def; };

function botella({ vidrio = '#c98a1a', liquido = null, etiqueta = '#ffd23a', etiqueta2 = '#fff', escala = 1, tapa = '#e8e8f0', ancha = false } = {}) {
  const g = nid('b'), w = ancha ? 1.25 : 1;
  const s = 0.6 + 0.4 * escala, tx = 50 - 50 * s, ty = 170 - 170 * s;
  return `<svg viewBox="0 0 100 170" class="dib dib-botella" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" x2="1"><stop offset="0" stop-color="${vidrio}" stop-opacity=".95"/><stop offset=".35" stop-color="#fff" stop-opacity=".55"/><stop offset=".55" stop-color="${vidrio}" stop-opacity=".9"/><stop offset="1" stop-color="${vidrio}"/></linearGradient></defs>
  <g transform="translate(${tx} ${ty}) scale(${s})"><g transform="translate(50 0) scale(${w} 1) translate(-50 0)">
    <rect x="41" y="4" width="18" height="10" rx="2" fill="${tapa}"/>
    <path d="M42 14 h16 v26 q0 10 12 22 q6 6 6 16 v80 q0 8 -8 8 h-36 q-8 0 -8 -8 v-80 q0 -10 6 -16 q12 -12 12 -22z" fill="${liquido || vidrio}"/>
    <path d="M42 14 h16 v26 q0 10 12 22 q6 6 6 16 v80 q0 8 -8 8 h-36 q-8 0 -8 -8 v-80 q0 -10 6 -16 q12 -12 12 -22z" fill="url(#${g})" opacity=".55"/>
    <rect x="24" y="92" width="52" height="40" rx="4" fill="${etiqueta}"/><rect x="24" y="104" width="52" height="8" fill="${etiqueta2}" opacity=".85"/>
    <rect x="42" y="30" width="16" height="10" rx="2" fill="${etiqueta}"/>
    <rect x="30" y="70" width="5" height="80" rx="2.5" fill="#fff" opacity=".45"/>
    <circle class="burb" cx="44" cy="150" r="2" fill="#fff"/><circle class="burb b2" cx="56" cy="150" r="1.6" fill="#fff"/><circle class="burb b3" cx="50" cy="150" r="2.4" fill="#fff"/></g></g></svg>`;
}

// Nombre escrito en una etiqueta: 1 o 2 líneas, del tamaño que quepa en "ancho", centrado en (cx, cy)
function textoEtiqueta(texto, { cx = 50, cy = 105, ancho = 52, max = 13, tinta = '#fff', vertical = false } = {}) {
  const pal = String(texto || '').replace(/[&<>"]/g, '').trim().split(/\s+/).filter(Boolean);
  if (!pal.length) return '';
  let lineas = [pal.join(' ')];
  if (lineas[0].length > 9 && pal.length > 1) { let mejor = null; for (let k = 1; k < pal.length; k++) { const a = pal.slice(0, k).join(' '), b = pal.slice(k).join(' '); const m = Math.max(a.length, b.length); if (!mejor || m < mejor.m) mejor = { m, l: [a, b] }; } lineas = mejor.l; }
  const largo = Math.max(4, ...lineas.map((l) => l.length)), fs = Math.max(7, Math.min(max, (ancho + 2) / (largo * 0.62)));
  const ys = lineas.length === 2 ? [cy - fs * .2, cy + fs * .85] : [cy + fs * .35];
  const t = lineas.map((l, k) => `<text x="${cx}" y="${ys[k].toFixed(1)}" text-anchor="middle" font-family="'Baloo 2', system-ui, sans-serif" font-weight="800" font-size="${fs.toFixed(1)}" fill="${tinta}"${l.length * fs * .66 > ancho ? ` textLength="${ancho}" lengthAdjust="spacingAndGlyphs"` : ''}>${l}</text>`).join('');
  return vertical ? `<g transform="rotate(-90 ${cx} ${cy})">${t}</g>` : t;
}
const tintaDe = (hex) => { let h = String(hex).replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const v = parseInt(h.slice(0, 6), 16); if (Number.isNaN(v)) return '#fff'; return (0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255)) > 170 ? '#16141a' : '#fff'; };

function lata({ color = '#2f7dff', franja = '#fff', texto = '', tinta = null } = {}) {
  const g = nid('l');
  return `<svg viewBox="0 0 100 170" class="dib dib-lata" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset=".25" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient></defs>
    <path d="M24 32 q0 -8 10 -11 h32 q10 3 10 11 v104 q0 8 -10 11 h-32 q-10 -3 -10 -11z" fill="${color}"/>
    <path d="M24 70 q26 10 52 0 v34 q-26 10 -52 0z" fill="${franja}"/>
    ${texto ? textoEtiqueta(texto, { cx: 50, cy: 88, ancho: 44, max: 12, tinta: tinta || tintaDe(franja) }) : ''}
    <path d="M24 32 q0 -8 10 -11 h32 q10 3 10 11 v104 q0 8 -10 11 h-32 q-10 -3 -10 -11z" fill="url(#${g})"/>
    <ellipse cx="50" cy="22" rx="20" ry="5" fill="#d9d9e6"/><ellipse cx="50" cy="22" rx="14" ry="3" fill="#b9b9c9"/><rect x="45" y="17" width="12" height="4" rx="2" fill="#8f8fa3"/>
    <ellipse cx="50" cy="147" rx="20" ry="4.5" fill="#a9a9bb"/></svg>`;
}
function tetra(color = '#2fbf5a') {
  return `<svg viewBox="0 0 100 170" class="dib dib-tetra" aria-hidden="true">
    <path d="M24 40 l10 -24 h32 l10 24z" fill="#f6eeff"/><rect x="58" y="8" width="10" height="10" rx="2" fill="${color}"/>
    <rect x="24" y="40" width="52" height="118" rx="4" fill="${color}"/><rect x="24" y="40" width="14" height="118" fill="#000" opacity=".15"/>
    <rect x="30" y="70" width="40" height="44" rx="6" fill="#fff" opacity=".92"/><circle cx="50" cy="92" r="11" fill="${color}"/>
    <rect x="24" y="128" width="52" height="8" fill="#fff" opacity=".5"/></svg>`;
}
function vasoBebida({ liquido = '#ffb703', escarchado = false, espuma = true } = {}) {
  return `<svg viewBox="0 0 100 170" class="dib dib-vasob" aria-hidden="true">
    <path d="M22 40 h56 l-6 116 q-1 6 -7 6 h-30 q-6 0 -7 -6z" fill="${liquido}" opacity=".95"/>
    ${espuma ? '<path d="M22 40 q8 -10 16 0 q8 -10 16 0 q8 -10 16 0 q4 -6 8 0 v8 h-56z" fill="#fffaf0"/>' : ''}
    ${escarchado ? '<path d="M20 36 h60 v8 h-60z" fill="#fff"/><circle cx="26" cy="46" r="2" fill="#fff"/><circle cx="74" cy="47" r="2" fill="#fff"/>' : ''}
    <path d="M22 40 h56 l-6 116 q-1 6 -7 6 h-30 q-6 0 -7 -6z" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.5"/>
    <rect x="30" y="52" width="6" height="96" rx="3" fill="#fff" opacity=".35"/>
    ${escarchado ? '<path d="M70 20 a12 12 0 1 1 0 24 a12 12 0 1 1 0 -24z" fill="#b6f23a"/><path d="M70 22 v20 M60 32 h20" stroke="#6fcf2a" stroke-width="2"/>' : ''}</svg>`;
}


// ---------- Gaseosas (botella plástica) y energizantes (lata alta) ----------
// Colores según el nombre de cada una (sin logos). liquido, etiqueta, franja, tapa
const GASEOSAS = [
  [/(coca|coke).*(zero|sin azucar|light)/, '#2a1208', '#16141a', '#e8102a', '#16141a'],
  [/coca|coke/, '#3b1a0e', '#e8102a', '#fff', '#e8102a'],
  [/pepsi/, '#3b1a0e', '#1f4fd6', '#e8102a', '#1f4fd6'],
  [/colombiana|kola|cola roman|roman/, '#d9821f', '#ff6a13', '#ffd23a', '#e8102a'],
  [/manzana/, '#f0cf7a', '#d6142a', '#2fbf5a', '#d6142a'],
  [/uva/, '#6a1fd6', '#7d2fd0', '#ffd23a', '#7d2fd0'],
  [/naranja|tangelo|fanta|mandarina/, '#ff8a1f', '#ff6a13', '#2f7dff', '#ff6a13'],
  [/sprite|7 ?up|seven|limon|lima|lemon/, '#e9ffe0', '#1fae4a', '#ffe14d', '#1fae4a'],
  [/quatro|cuatro|toronja|pomelo/, '#ffd6dc', '#2fbf5a', '#ff5c8a', '#2fbf5a'],
  [/ginger|canada dry/, '#f3dfa6', '#1f8a3c', '#d9b54a', '#1f8a3c'],
  [/pony|malta/, '#4a2208', '#ffd23a', '#e8102a', '#2a2230'],
  [/soda|bretana|bretaña|club/, '#eef8ff', '#2fb5ff', '#fff', '#2fb5ff'],
  [/agua|cristal|brisa|manantial/, '#e6f6ff', '#2f7dff', '#9fe0ff', '#2f7dff'],
  [/hit|jugo|tampico|del valle|frutto|mango|mora|lulo|maracuy/, '#ffb703', '#ff4d8d', '#7CFF6B', '#ff4d8d'],
  [/te |te$|hatsu|fuze|lipton|mr tea|nestea|tea/, '#c9731d', '#2a2230', '#ffd23a', '#ffd23a'],
  [/gatorade|powerade|electrolit|suero/, '#5fd0ff', '#ff6a13', '#2a2230', '#ff6a13'],
];
const ENERGIZANTES = [
  [/red ?bull/, '#1b3a8c', '#c9cfd8', '#e8102a'],
  [/monster/, '#16141a', '#16141a', '#7CFF2b'],
  [/vive ?100|vive100/, '#e8102a', '#16141a', '#ffd23a'],
  [/speed/, '#16141a', '#e8102a', '#2fb5ff'],
  [/volt/, '#ffd400', '#16141a', '#7CFF2b'],
  [/predator/, '#c99a2e', '#16141a', '#ffd23a'],
  [/burn/, '#16141a', '#ff6a13', '#ffd23a'],
  [/amper/, '#1fae4a', '#16141a', '#2fb5ff'],
  [/squash|bomba/, '#7d2fd0', '#16141a', '#ff3fd1'],
];
export function botellaPet({ liquido = '#3b1a0e', etiqueta = '#e8102a', franja = '#fff', tapa = '#e8102a', escala = 1, texto = '', tinta = '#fff' } = {}) {
  const g = nid('pet'), cl = nid('pc'), s = 0.62 + 0.38 * escala, tx = 50 - 50 * s, ty = 170 - 170 * s;
  const cuerpo = 'M42 22 h16 v6 c0 9 25 12 25 31 v70 c0 3 -2 5 -2 7 c0 5 2 7 2 12 c0 9 -7 14 -14 14 h-38 c-7 0 -14 -5 -14 -14 c0 -5 2 -7 2 -12 c0 -2 -2 -4 -2 -7 v-70 c0 -19 25 -22 25 -31 z';
  // el nombre en la etiqueta: 1 o 2 líneas, del tamaño que quepa (la etiqueta mide ~54 de ancho)
  const pal = String(texto || '').replace(/[&<>]/g, '').trim().split(/\s+/).filter(Boolean);
  let lineas = pal.length ? [pal.join(' ')] : [];
  if (lineas.length && lineas[0].length > 9 && pal.length > 1) { let mejor = null; for (let k = 1; k < pal.length; k++) { const a = pal.slice(0, k).join(' '), b = pal.slice(k).join(' '); const m = Math.max(a.length, b.length); if (!mejor || m < mejor.m) mejor = { m, l: [a, b] }; } lineas = mejor.l; }
  const largo = Math.max(4, ...lineas.map((l) => l.length)), fs = lineas.length ? Math.max(7, Math.min(13, 54 / (largo * 0.62))) : 0;
  const ajuste = (l) => (l.length * fs * 0.66 > 52 ? ` textLength="52" lengthAdjust="spacingAndGlyphs"` : ''); // nunca se sale de la etiqueta
  const yTxt = lineas.length === 2 ? [103, 103 + fs * 1.05] : [106 + fs * .35];
  return `<svg viewBox="0 0 100 170" class="dib dib-pet" aria-hidden="true"><defs>
    <linearGradient id="${g}" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".22" stop-color="#fff" stop-opacity=".35"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset=".85" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></linearGradient>
    <clipPath id="${cl}"><path d="${cuerpo}"/></clipPath></defs>
  <g transform="translate(${tx} ${ty}) scale(${s})">
    <rect x="41" y="5" width="18" height="12" rx="2.5" fill="${tapa}"/><rect x="41" y="8" width="18" height="1.5" fill="#000" opacity=".2"/><rect x="41" y="12" width="18" height="1.5" fill="#000" opacity=".2"/>
    <rect x="38.5" y="17" width="23" height="4" rx="2" fill="${tapa}" opacity=".85"/>
    <g clip-path="url(#${cl})">
      <rect x="0" y="0" width="100" height="170" fill="#fff" opacity=".18"/>
      <rect x="0" y="34" width="100" height="140" fill="${liquido}"/>
      <rect x="0" y="86" width="100" height="40" fill="${etiqueta}"/>
      <rect x="0" y="117" width="100" height="5" fill="${franja}"/>
      ${lineas.length ? lineas.map((l, k) => `<text x="50" y="${yTxt[k].toFixed(1)}" text-anchor="middle" font-family="'Baloo 2', system-ui, sans-serif" font-weight="800" font-size="${fs.toFixed(1)}" fill="${tinta}"${ajuste(l)}>${l}</text>`).join('') : `<rect x="0" y="94" width="100" height="5" fill="${franja}"/>`}
      <path d="M17 64 q33 6 66 0 M17 70 q33 6 66 0" stroke="#fff" stroke-opacity=".22" stroke-width="1.2" fill="none"/>
      <rect x="0" y="0" width="100" height="170" fill="url(#${g})"/>
      <rect x="23" y="44" width="5" height="38" rx="2.5" fill="#fff" opacity=".45"/><rect x="23" y="130" width="5" height="14" rx="2.5" fill="#fff" opacity=".35"/>
      <circle class="burb" cx="40" cy="150" r="2" fill="#fff"/><circle class="burb b2" cx="60" cy="146" r="1.6" fill="#fff"/><circle class="burb b3" cx="50" cy="150" r="2.4" fill="#fff"/>
    </g>
    <path d="${cuerpo}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.4"/></g></svg>`;
}
export function lataEnergia({ cuerpo = '#1b3a8c', panel = '#c9cfd8', rayo = '#e8102a', texto = '' } = {}) {
  const g = nid('le');
  return `<svg viewBox="0 0 100 170" class="dib dib-lata" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset=".28" stop-color="#fff" stop-opacity=".45"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient></defs>
    <path d="M30 22 q0 -6 8 -8 h24 q8 2 8 8 v128 q0 6 -8 8 h-24 q-8 -2 -8 -8z" fill="${cuerpo}"/>
    <path d="M30 70 h40 v44 h-40z" fill="${panel}"/>
    <path class="rayo" d="M56 58 l-16 34 h10 l-6 30 l18 -38 h-10 l8 -26z" fill="${rayo}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M30 22 q0 -6 8 -8 h24 q8 2 8 8 v128 q0 6 -8 8 h-24 q-8 -2 -8 -8z" fill="url(#${g})"/>
    <ellipse cx="50" cy="15" rx="18" ry="4" fill="#d9d9e6"/><rect x="45" y="10" width="10" height="4" rx="2" fill="#a9a9bb"/>
    ${texto ? `<rect x="30" y="122" width="40" height="18" fill="${panel}" opacity=".92"/>${textoEtiqueta(texto, { cx: 50, cy: 131, ancho: 36, max: 9, tinta: tintaDe(panel) })}` : ''}
    <ellipse cx="50" cy="156" rx="18" ry="4" fill="#a9a9bb"/></svg>`;
}

// ---------- Vaporizadores (vape desechable) ----------
export function vape(nombre = '') {
  const [a, b] = colorSabor(nombre), g = nid('vp'), h = nid('vh');
  return `<svg viewBox="0 0 100 170" class="dib dib-vape" aria-hidden="true"><defs>
    <linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
    <linearGradient id="${h}" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset=".3" stop-color="#fff" stop-opacity=".45"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient></defs>
    <filter id="${g}f" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>
    <g filter="url(#${g}f)"><circle class="vapor v1" cx="50" cy="20" r="6" fill="#fff"/><circle class="vapor v2" cx="50" cy="20" r="8" fill="#fff"/><circle class="vapor v3" cx="50" cy="20" r="5" fill="#fff"/></g>
    <path d="M40 40 l4 -14 h12 l4 14z" fill="#1d1a24"/><rect x="44" y="24" width="12" height="4" rx="2" fill="#3a3448"/>
    <rect x="28" y="40" width="44" height="118" rx="14" fill="url(#${g})"/>
    <rect x="34" y="52" width="32" height="76" rx="8" fill="#fff" opacity=".88"/>
    ${textoEtiqueta(nombre, { cx: 50, cy: 90, ancho: 68, max: 11, tinta: '#2a0b45', vertical: true })}
    <rect x="28" y="40" width="44" height="118" rx="14" fill="url(#${h})"/>
    <circle class="led" cx="50" cy="146" r="3.5" fill="${a}"/><circle cx="50" cy="146" r="6" fill="${a}" opacity=".35" class="led"/></svg>`;
}

const tintaPara = (hex) => { const v = parseInt(String(hex).slice(1), 16); const l = (0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255)); return l > 170 ? '#16141a' : '#fff'; };
function bebidaFria(n, c, nombre = '') {
  const esEnergia = /energ/.test(c) || ENERGIZANTES.some(([re]) => re.test(n));
  if (esEnergia) {
    const m = ENERGIZANTES.find(([re]) => re.test(n));
    if (m && /vive|volt/.test(n)) return botellaPet({ liquido: m[1], etiqueta: m[2], franja: m[3], tapa: m[2], escala: 0.8, texto: nombre, tinta: m[3] }); // vienen en botellita
    const [a, b] = hashColor(n);
    return lataEnergia(m ? { cuerpo: m[1], panel: m[2], rayo: m[3], texto: nombre } : { cuerpo: b, panel: '#16141a', rayo: a, texto: nombre });
  }
  const esGaseosa = /gaseosa|bebida|refresco|soda|jugo|agua|hidrat/.test(c) || GASEOSAS.some(([re]) => re.test(n));
  if (!esGaseosa) return null;
  const m = GASEOSAS.find(([re]) => re.test(n));
  if (/\blata\b|\blatica\b|\bcan\b/.test(n)) { // gaseosa en lata
    const [a, b] = hashColor(n);
    return lata(m ? { color: m[2], franja: m[3] === '#fff' ? '#fff' : m[3], texto: nombre.replace(/\s*(en\s+)?lat(a|ica)\b/i, '') } : { color: b, franja: '#fff', texto: nombre.replace(/\s*(en\s+)?lat(a|ica)\b/i, '') });
  }
  const escala = /personal|mini|250|300|350|400|pequen/.test(n) ? 0.75 : /litro|1\.5|2 ?l|3 ?l|familiar|grande|mega/.test(n) ? 1 : 0.88;
  if (m) return botellaPet({ liquido: m[1], etiqueta: m[2], franja: m[3], tapa: m[4], escala, texto: nombre, tinta: tintaPara(m[2]) });
  const [a, b] = hashColor(n);
  return botellaPet({ liquido: a, etiqueta: b, franja: '#fff', tapa: b, escala, texto: nombre });
}

export function dibujoProducto(nombre, categoria = '') {
  const n = norm(nombre), c = norm(categoria);
  if (/vape|vapo|vaporiz|\bpod\b|cigarr.*electr/.test(c) || /\bvape|vapo|vaporiz|\bpods?\b|elf ?bar|ignite|waka|lost mary|geek ?bar|\bpuff|nasty|vozol/.test(n)) return vape(nombre);
  if (!/michelad|cubana|cerve|licor/.test(n + ' ' + c)) { const fria = bebidaFria(n, c, nombre); if (fria) return fria; }
  if (/michelad|cubana|soda/.test(n)) return vasoBebida({ liquido: /soda/.test(n) ? '#ff7aa8' : '#d97c1b', escarchado: true, espuma: !/soda/.test(n) });
  if (!/cerve/.test(c) && /lata|four ?loko|smirnoff.*lata/.test(n)) return lata({ color: /four ?loko/.test(n) ? colorNombre(n, '#ff3fd1') : colorNombre(n, '#2f7dff'), franja: /tamarind/.test(n) ? '#a0582a' : '#fff', texto: nombre.replace(/\s*(en\s+)?lat(a|ica)\b/i, '') });
  if (/tetra/.test(n)) return tetra(colorNombre(n, '#2fbf5a'));
  if (/smirnoff|personal/.test(n)) return botella({ vidrio: '#e8eef8', liquido: colorNombre(n, '#b6f23a'), etiqueta: '#e8253f', etiqueta2: '#fff', escala: 0.7 });
  if (/aguardiente|\bron\b|whisky|tequila|vodka|ginebra|\bgin\b|botella|\bmedia\b|cuarto/.test(n) || /licor/.test(c)) {
    const escala = /cuarto/.test(n) ? 0.6 : /media/.test(n) ? 0.8 : 1;
    if (/whisky|b&w/.test(n)) return botella({ vidrio: '#b8731d', etiqueta: '#2a2230', etiqueta2: '#fff', escala, ancha: true, tapa: '#2a2230' });
    if (/tequila/.test(n)) return botella({ vidrio: '#f2c14e', etiqueta: '#2a2230', etiqueta2: '#ffd23a', escala, tapa: '#2a2230', ancha: true });
    if (/vodka/.test(n)) return botella({ vidrio: '#eef6ff', liquido: '#f4f9ff', etiqueta: '#2f7dff', etiqueta2: '#fff', escala, tapa: '#2f7dff' });
    if (/ginebra|gin\b/.test(n)) return botella({ vidrio: '#dff7f0', liquido: '#eafff8', etiqueta: '#1fae4a', etiqueta2: '#fff', escala, tapa: '#1fae4a', ancha: true });
    if (/ron\b/.test(n)) return botella({ vidrio: '#7a3e12', etiqueta: '#ffe8b0', etiqueta2: '#7a3e12', escala, tapa: '#c99a2e' });
    const col = colorNombre(n, '#2fbf5a');
    return botella({ vidrio: '#e9f2ff', liquido: '#eef6ff', etiqueta: col, etiqueta2: '#fff', escala, tapa: col, ancha: true });
  }
  if (/cerve/.test(c) || /aguila|pilsen|poker|coron|club colombia|costen|cordillera|cerveza|budweiser|heineken|stella/.test(n)) {
    if (/\blata\b|\blatica\b/.test(n)) { // cerveza en lata, con los colores de su etiqueta
      const LC = [[/costen/, '#1f8a3c', '#fff'], [/coron/, '#ffd23a', '#2f7dff'], [/poker/, '#e8253f', '#fff'], [/roja/, '#c0142a', '#ffd23a'], [/club|dorada/, '#c99a2e', '#2a2230'], [/light/, '#9fe0ff', '#1f4fd6'], [/pilsen/, '#fff', '#2f7dff'], [/aguila/, '#ffd23a', '#c0142a'], [/cordillera/, '#1fae4a', '#fff']];
      const k = LC.find(([re]) => re.test(n)) || [0, '#c98a1a', '#fff'];
      return lata({ color: k[1], franja: k[2], texto: nombre.replace(/\s*(en\s+)?lat(a|ica)\b/i, '') });
    }
    if (/costen/.test(n)) return botella({ vidrio: '#1f8a3c', etiqueta: '#2fbf5a', etiqueta2: '#fff', escala: 0.85 });
    if (/coron/.test(n)) return botella({ vidrio: '#ffcf2e', etiqueta: '#fff6d0', etiqueta2: '#2f7dff', escala: /coronita/.test(n) ? 0.7 : 1, tapa: '#ffd23a' });
    if (/light/.test(n)) return botella({ vidrio: '#c98a1a', etiqueta: '#9fe0ff', etiqueta2: '#fff' });
    if (/roja/.test(n)) return botella({ vidrio: '#7a3e12', etiqueta: '#c0142a', etiqueta2: '#ffd23a' });
    if (/club|dorada/.test(n)) return botella({ vidrio: '#7a3e12', etiqueta: '#e8b923', etiqueta2: '#2a2230' });
    if (/poker/.test(n)) return botella({ vidrio: '#c98a1a', etiqueta: '#e8253f', etiqueta2: '#fff' });
    if (/pilsen/.test(n)) return botella({ vidrio: '#c98a1a', etiqueta: '#fff', etiqueta2: '#2f7dff' });
    if (/cordillera/.test(n)) return botella({ vidrio: '#7a3e12', etiqueta: '#1fbf8f', etiqueta2: '#fff' });
    return botella({ vidrio: '#c98a1a', etiqueta: '#ffd23a', etiqueta2: '#fff' });
  }
  return null; // sin dibujo: se usa el ícono de la categoría
}

// ---------- Dulces / adicionales ----------
export function dibujoAdicional(nombre) {
  const n = norm(nombre);
  if (/paleta/.test(n)) {
    const [a, b] = /chamoy/.test(n) ? ['#e8505b', '#9b1d2a'] : ['#ff6b81', '#2fbf5a'];
    return `<svg viewBox="0 0 100 140" class="dib" aria-hidden="true"><rect x="47" y="70" width="6" height="66" rx="3" fill="#f6eeff"/>
      <circle cx="50" cy="48" r="38" fill="${a}"/><path d="M50 48 m-26 0 a26 26 0 1 1 52 0 a18 18 0 1 1 -36 0 a10 10 0 1 1 20 0" fill="none" stroke="${b}" stroke-width="7" stroke-linecap="round"/>
      <ellipse cx="36" cy="30" rx="9" ry="5" fill="#fff" opacity=".45"/></svg>`;
  }
  if (/aro/.test(n)) return `<svg viewBox="0 0 100 100" class="dib" aria-hidden="true"><circle cx="50" cy="50" r="30" fill="none" stroke="#ff5c8a" stroke-width="18"/><circle cx="50" cy="50" r="30" fill="none" stroke="#ffe14d" stroke-width="18" stroke-dasharray="16 16"/><circle cx="50" cy="50" r="30" fill="none" stroke="#fff" stroke-width="3" opacity=".5" stroke-dasharray="2 6"/></svg>`;
  if (/gusan/.test(n)) return `<svg viewBox="0 0 120 80" class="dib" aria-hidden="true"><path d="M14 50 q14 -30 28 0 t28 0 t28 -6" stroke="#ff5c8a" stroke-width="16" fill="none" stroke-linecap="round"/><path d="M14 50 q14 -30 28 0 t28 0 t28 -6" stroke="#ffe14d" stroke-width="16" fill="none" stroke-linecap="round" stroke-dasharray="0 26 26 200"/><path d="M14 50 q14 -30 28 0 t28 0 t28 -6" stroke="#5fd0ff" stroke-width="16" fill="none" stroke-linecap="round" stroke-dasharray="0 60 26 200"/><circle cx="98" cy="40" r="2.5" fill="#2a0b45"/></svg>`;
  if (/bandera|sandia/.test(n)) return `<svg viewBox="0 0 120 90" class="dib" aria-hidden="true"><path d="M10 20 h100 l-50 62z" fill="#2fbf5a"/><path d="M18 26 h84 l-42 50z" fill="#fff"/><path d="M24 30 h72 l-36 42z" fill="#ff4d6d"/><circle cx="50" cy="40" r="3" fill="#2a0b45"/><circle cx="66" cy="44" r="3" fill="#2a0b45"/><circle cx="58" cy="54" r="3" fill="#2a0b45"/></svg>`;
  if (/chicle|okaloka|bomb/.test(n)) return `<svg viewBox="0 0 110 100" class="dib" aria-hidden="true"><circle cx="36" cy="60" r="22" fill="#ff5c8a"/><circle cx="70" cy="64" r="20" fill="#5fd0ff"/><circle cx="54" cy="34" r="20" fill="#ffe14d"/><circle cx="30" cy="52" r="6" fill="#fff" opacity=".5"/><circle cx="64" cy="56" r="5" fill="#fff" opacity=".5"/><circle cx="48" cy="26" r="5" fill="#fff" opacity=".5"/></svg>`;
  return null;
}

// ---------- Granizados por presentación ----------
export function dibujoPresentacion(t, sabores = []) {
  const n = norm(t.nombre), sec = norm(t.seccion || '');
  const cols = sabores.length >= 2 ? sabores.slice(0, 4).map((s) => colorSabor(s.nombre)[0]) : ARCOIRIS;
  const oz = Number((n.match(/(\d+)\s*o/) || [])[1]) || 0;
  const escala = oz ? Math.min(1, Math.max(0.55, (oz - 4) / 16)) : 1;
  if (/pecera/.test(n)) return pecera(cols);
  if (/nevera/.test(n)) return nevera(cols);
  if (/\*\s*2|2\s*x|x\s*2|dos/.test(n)) return dosVasos(cols);
  if (/recarga/.test(sec) || /recarga/.test(n)) return vaso(cols, { escala, badge: badgeRecarga });
  if (/promo/.test(sec) || /promo/.test(n)) return vaso(cols, { escala, badge: badgeTxt('PROMO') });
  if (/jueves/.test(sec)) return vaso(cols, { escala, badge: badgeTxt('JUE', '#33e1ff') });
  return vaso(cols, { escala });
}
export const dibujoSabor = (s) => vaso([...colorSabor(s.nombre)].reverse(), { escala: 0.9 });

// ---------- Sabores con sus ingredientes ----------
// "Mango Loco (Monster mango, Tequila)" → nombre "Mango Loco", ingredientes ["Monster mango", "Tequila"]
export const nombreCorto = (n) => String(n || '').replace(/\s*\(.*\)\s*$/, '').trim() || String(n || '');
export const ingredientesDe = (n) => ((String(n || '').match(/\(([^)]*)\)/) || [])[1] || '').split(/,|\+|\sy\s/).map((x) => x.trim()).filter(Boolean);
export function dibujoIngrediente(nombre) {
  const n = norm(nombre);
  if (/smirnoff|vodka|tequila|ginebra|\bgin\b|ron\b|aguardiente|whisky|licor/.test(n)) return dibujoProducto(nombre, 'Licor');
  return dibujoProducto(nombre, /monster|red ?bull|vive|speed|volt|energ/.test(n) ? 'Energizantes' : '') || dibujoProducto(nombre, 'Licor');
}
