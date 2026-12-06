// Generates the placeholder terrarium illustrations in public/img.
// Run with:  node tools/make-illustrations.js
// Swap them for real photos whenever you like (see README).
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const OUT = path.join(__dirname, '..', 'public', 'img');
fs.mkdirSync(OUT, { recursive: true });

// Small deterministic random so the drawings come out the same each time.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const f = (n) => Math.round(n * 10) / 10;

const C = {
  glass: 'rgba(214,232,226,0.28)',
  glassEdge: '#8fa79e',
  pebble: ['#c9c1b1', '#b2a998', '#d8d1c3', '#a49b8b'],
  charcoal: '#3b3a35',
  soil: '#6d5241',
  soilDark: '#57402f',
  moss: '#7d9a46',
  mossDark: '#5e7a33',
  mossLight: '#9db85c',
  fern: '#4f7a3a',
  fernLight: '#6d9a4c',
  stem: '#efe6d2',
  brass: '#c6a15a',
  brassDark: '#9a7a3c',
  cork: '#c49a6c',
  corkDark: '#a37c52',
  wood: '#9b7352',
  woodDark: '#7a5a3f',
};

// ---------------------------------------------------------------- plant parts

function fern(x, y, s, dir = 1, color = C.fern) {
  const p0 = [x, y];
  const p1 = [x - 8 * s * dir, y - 55 * s];
  const p2 = [x + 22 * s * dir, y - 100 * s];
  const at = (t) => [
    (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
    (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1],
  ];
  const tan = (t) => [
    2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]),
    2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]),
  ];
  let out = `<path d="M${f(p0[0])} ${f(p0[1])} Q${f(p1[0])} ${f(p1[1])} ${f(p2[0])} ${f(p2[1])}" stroke="${color}" stroke-width="${f(2.4 * s)}" fill="none" stroke-linecap="round"/>`;
  for (let t = 0.14; t <= 0.97; t += 0.075) {
    const [px, py] = at(t);
    const [tx, ty] = tan(t);
    const ang = (Math.atan2(ty, tx) * 180) / Math.PI;
    const len = (1 - t * 0.75) * 15 * s;
    for (const side of [-1, 1]) {
      const a = ang + side * 62;
      const rad = (a * Math.PI) / 180;
      const cx = px + Math.cos(rad) * len * 0.55;
      const cy = py + Math.sin(rad) * len * 0.55;
      out += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(len * 0.6)}" ry="${f(len * 0.24)}" transform="rotate(${f(a)} ${f(cx)} ${f(cy)})" fill="${color}"/>`;
    }
  }
  return out;
}

function mushroom(x, y, s, cap = '#c0583a', spots = true) {
  const w = 22 * s;
  const h = 26 * s;
  let out = `<path d="M${f(x - 5 * s)} ${f(y)} Q${f(x - 6 * s)} ${f(y - h * 0.6)} ${f(x - 4 * s)} ${f(y - h)} L${f(x + 4 * s)} ${f(y - h)} Q${f(x + 6 * s)} ${f(y - h * 0.6)} ${f(x + 5 * s)} ${f(y)} Z" fill="${C.stem}" stroke="#d8ccb2" stroke-width="${f(0.8 * s)}"/>`;
  out += `<path d="M${f(x - w)} ${f(y - h + 2 * s)} Q${f(x - w)} ${f(y - h - 22 * s)} ${f(x)} ${f(y - h - 22 * s)} Q${f(x + w)} ${f(y - h - 22 * s)} ${f(x + w)} ${f(y - h + 2 * s)} Q${f(x)} ${f(y - h - 4 * s)} ${f(x - w)} ${f(y - h + 2 * s)} Z" fill="${cap}"/>`;
  if (spots) {
    out += `<circle cx="${f(x - 9 * s)}" cy="${f(y - h - 9 * s)}" r="${f(2.6 * s)}" fill="#fbf3e2"/>`;
    out += `<circle cx="${f(x + 3 * s)}" cy="${f(y - h - 15 * s)}" r="${f(2.2 * s)}" fill="#fbf3e2"/>`;
    out += `<circle cx="${f(x + 11 * s)}" cy="${f(y - h - 6 * s)}" r="${f(1.8 * s)}" fill="#fbf3e2"/>`;
  }
  return out;
}

function succulent(x, y, s, color = '#8fae8b', tip = '#c98d87') {
  let out = '';
  const leaves = [
    [-70, 1], [70, 1], [-45, 0.95], [45, 0.95], [-20, 0.9], [20, 0.9], [0, 0.8], [-35, 0.65], [35, 0.65], [0, 0.5],
  ];
  leaves.forEach(([a, k], i) => {
    const len = 26 * s * k;
    const rad = ((a - 90) * Math.PI) / 180;
    const cx = x + Math.cos(rad) * len * 0.5;
    const cy = y + Math.sin(rad) * len * 0.5;
    const shade = i < 6 ? color : '#a5c2a0';
    out += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(len * 0.26)}" ry="${f(len * 0.55)}" transform="rotate(${a} ${f(cx)} ${f(cy)})" fill="${shade}" stroke="${tip}" stroke-width="${f(1.1 * s)}" stroke-opacity="0.55"/>`;
  });
  return out;
}

function flower(x, y, s, petal = '#7f8fd0', centre = '#f2d27a') {
  let out = `<path d="M${f(x)} ${f(y)} Q${f(x - 4 * s)} ${f(y - 30 * s)} ${f(x + 2 * s)} ${f(y - 55 * s)}" stroke="${C.fernLight}" stroke-width="${f(2.2 * s)}" fill="none"/>`;
  out += `<ellipse cx="${f(x - 8 * s)}" cy="${f(y - 18 * s)}" rx="${f(8 * s)}" ry="${f(3 * s)}" transform="rotate(-30 ${f(x - 8 * s)} ${f(y - 18 * s)})" fill="${C.fernLight}"/>`;
  const fx = x + 2 * s;
  const fy = y - 58 * s;
  for (let i = 0; i < 5; i += 1) {
    const a = (i * 72 * Math.PI) / 180;
    out += `<circle cx="${f(fx + Math.cos(a) * 6 * s)}" cy="${f(fy + Math.sin(a) * 6 * s)}" r="${f(5 * s)}" fill="${petal}"/>`;
  }
  out += `<circle cx="${f(fx)}" cy="${f(fy)}" r="${f(3.4 * s)}" fill="${centre}"/>`;
  return out;
}

function grass(x, y, s, color = C.fernLight) {
  let out = '';
  [-18, -8, 2, 12, 22].forEach((lean, i) => {
    const h = (38 + (i % 2) * 14) * s;
    out += `<path d="M${f(x + (i - 2) * 3 * s)} ${f(y)} Q${f(x + lean * 0.4 * s)} ${f(y - h * 0.6)} ${f(x + lean * s)} ${f(y - h)}" stroke="${color}" stroke-width="${f(2.4 * s)}" fill="none" stroke-linecap="round"/>`;
  });
  return out;
}

function twig(x, y, s) {
  return `<path d="M${f(x - 30 * s)} ${f(y)} Q${f(x)} ${f(y - 14 * s)} ${f(x + 34 * s)} ${f(y - 30 * s)} M${f(x + 4 * s)} ${f(y - 9 * s)} Q${f(x + 10 * s)} ${f(y - 26 * s)} ${f(x + 6 * s)} ${f(y - 40 * s)}" stroke="${C.bark || '#7a5a3f'}" stroke-width="${f(4 * s)}" fill="none" stroke-linecap="round"/>`
    + `<ellipse cx="${f(x + 6 * s)}" cy="${f(y - 42 * s)}" rx="${f(7 * s)}" ry="${f(4 * s)}" fill="#b9c46b"/>`;
}

function stone(x, y, s, color = '#9e968a') {
  return `<ellipse cx="${f(x)}" cy="${f(y - 8 * s)}" rx="${f(17 * s)}" ry="${f(11 * s)}" fill="${color}"/><ellipse cx="${f(x - 5 * s)}" cy="${f(y - 12 * s)}" rx="${f(6 * s)}" ry="${f(3 * s)}" fill="#fff" opacity="0.25"/>`;
}

function mossBall(x, y, r, color = C.mossLight) {
  return `<circle cx="${f(x)}" cy="${f(y - r * 0.8)}" r="${f(r)}" fill="${color}"/><circle cx="${f(x - r * 0.35)}" cy="${f(y - r * 1.15)}" r="${f(r * 0.35)}" fill="#fff" opacity="0.18"/>`;
}

function shell(x, y, s) {
  let out = `<path d="M${f(x - 12 * s)} ${f(y)} Q${f(x)} ${f(y - 26 * s)} ${f(x + 12 * s)} ${f(y)} Z" fill="#f1d9c4" stroke="#d3ab8c" stroke-width="${f(s)}"/>`;
  for (const dx of [-6, 0, 6]) {
    out += `<path d="M${f(x)} ${f(y - 1)} L${f(x + dx * s)} ${f(y - 15 * s)}" stroke="#d3ab8c" stroke-width="${f(0.9 * s)}"/>`;
  }
  return out;
}

// ---------------------------------------------------------------- layers

function groundLayers(rand, { left, right, bottom, layers, mossY, mossColor = C.moss, top = 'moss' }) {
  let out = '';
  let y = bottom;
  for (const layer of layers) {
    const h = layer.h;
    if (layer.type === 'pebbles') {
      out += `<rect x="${left}" y="${f(y - h)}" width="${right - left}" height="${h + 40}" fill="#d9d2c4"/>`;
      for (let i = 0; i < (right - left) * h / 70; i += 1) {
        const cx = left + rand() * (right - left);
        const cy = y - h + rand() * h;
        const r = 4 + rand() * 6;
        out += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(r)}" ry="${f(r * 0.8)}" fill="${C.pebble[Math.floor(rand() * 4)]}"/>`;
      }
    } else if (layer.type === 'sand') {
      out += `<rect x="${left}" y="${f(y - h)}" width="${right - left}" height="${h + 40}" fill="${layer.color || '#e6d3a8'}"/>`;
      for (let i = 0; i < (right - left) * h / 40; i += 1) {
        out += `<circle cx="${f(left + rand() * (right - left))}" cy="${f(y - h + rand() * h)}" r="1.2" fill="#c9b07e"/>`;
      }
    } else if (layer.type === 'charcoal') {
      out += `<rect x="${left}" y="${f(y - h)}" width="${right - left}" height="${h}" fill="${C.charcoal}"/>`;
    } else if (layer.type === 'soil') {
      out += `<rect x="${left}" y="${f(y - h)}" width="${right - left}" height="${h}" fill="${C.soil}"/>`;
      for (let i = 0; i < (right - left) * h / 90; i += 1) {
        out += `<circle cx="${f(left + rand() * (right - left))}" cy="${f(y - h + rand() * h)}" r="${f(1 + rand() * 1.8)}" fill="${C.soilDark}"/>`;
      }
    }
    y -= h;
  }
  if (top === 'moss') {
    // bumpy mound of moss sitting on the soil
    let d = `M${left} ${f(y + 6)}`;
    const steps = Math.ceil((right - left) / 26);
    for (let i = 0; i <= steps; i += 1) {
      const x = left + ((right - left) * i) / steps;
      const mid = Math.sin((i / steps) * Math.PI);
      const yy = mossY - mid * 14 - rand() * 8;
      d += ` Q${f(x - 13)} ${f(yy - 10)} ${f(x)} ${f(yy)}`;
    }
    d += ` L${right} ${f(y + 10)} L${left} ${f(y + 10)} Z`;
    out += `<path d="${d}" fill="${mossColor}"/>`;
    for (let i = 0; i < (right - left) / 6; i += 1) {
      const x = left + rand() * (right - left);
      const yy = mossY + 2 + rand() * (y - mossY + 2);
      out += `<circle cx="${f(x)}" cy="${f(yy)}" r="${f(1.5 + rand() * 2.5)}" fill="${rand() > 0.5 ? C.mossDark : C.mossLight}" opacity="0.8"/>`;
    }
  }
  return out;
}

function glassShine(d) {
  return `<path d="${d}" stroke="#ffffff" stroke-width="7" stroke-linecap="round" fill="none" opacity="0.6"/>`;
}

function svg(w, h, body, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`;
}

// ---------------------------------------------------------------- keyrings (glass orb)

function keyring({ name, title, seed, layers, plants, moss = C.moss, top = 'moss', mossY = 285 }) {
  const rand = rng(seed);
  const cx = 200;
  const cy = 240;
  const r = 118;
  let body = `<defs><clipPath id="in"><circle cx="${cx}" cy="${cy}" r="${r - 6}"/></clipPath>`
    + `<linearGradient id="brass" x1="0" x2="1"><stop offset="0" stop-color="${C.brassDark}"/><stop offset=".45" stop-color="#e2c27e"/><stop offset="1" stop-color="${C.brassDark}"/></linearGradient></defs>`;
  // split ring and jump ring
  body += `<circle cx="${cx}" cy="58" r="34" fill="none" stroke="url(#brass)" stroke-width="7"/>`;
  body += `<circle cx="${cx}" cy="58" r="27" fill="none" stroke="url(#brass)" stroke-width="3" opacity="0.7"/>`;
  body += `<ellipse cx="${cx}" cy="103" rx="8" ry="11" fill="none" stroke="url(#brass)" stroke-width="5"/>`;
  // soft shadow
  body += `<ellipse cx="${cx}" cy="372" rx="92" ry="10" fill="#2b3424" opacity="0.12"/>`;
  // contents
  body += `<g clip-path="url(#in)">`;
  body += `<rect x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" fill="${C.glass}"/>`;
  body += groundLayers(rand, { left: cx - r, right: cx + r, bottom: cy + r, layers, mossY, mossColor: moss, top });
  body += plants;
  body += `</g>`;
  // glass
  body += `<circle cx="${cx}" cy="${cy}" r="${r - 3}" fill="none" stroke="${C.glassEdge}" stroke-width="5"/>`;
  body += glassShine(`M${cx - 80} ${cy - 50} A95 95 0 0 1 ${cx - 30} ${cy - 92}`);
  body += `<circle cx="${cx + 62}" cy="${cy - 66}" r="6" fill="#fff" opacity="0.55"/>`;
  // cap
  body += `<rect x="${cx - 30}" y="112" width="60" height="18" rx="5" fill="url(#brass)"/>`;
  body += `<rect x="${cx - 24}" y="124" width="48" height="10" rx="3" fill="${C.brassDark}"/>`;
  fs.writeFileSync(path.join(OUT, `${name}.svg`), svg(400, 400, body, title));
}

const orbLayers = [
  { type: 'pebbles', h: 36 },
  { type: 'charcoal', h: 5 },
  { type: 'soil', h: 26 },
];

keyring({
  name: 'keyring-toadstool',
  title: 'Glass orb keyring with moss and a red toadstool',
  seed: 11,
  layers: orbLayers,
  plants: mushroom(178, 282, 1.25) + mushroom(232, 286, 0.7, '#d0764f') + mossBall(140, 292, 10) + fern(258, 288, 0.8, 1),
});

keyring({
  name: 'keyring-fern',
  title: 'Glass orb keyring with a curling fern',
  seed: 22,
  layers: orbLayers,
  plants: fern(190, 290, 1.2, 1) + fern(222, 292, 0.85, -1, C.fernLight) + stone(150, 296, 0.8),
});

keyring({
  name: 'keyring-succulent',
  title: 'Glass orb keyring with a tiny succulent on sand',
  seed: 33,
  layers: [{ type: 'pebbles', h: 24 }, { type: 'sand', h: 44 }],
  top: 'none',
  plants: succulent(200, 288, 1.25) + stone(145, 292, 0.7, '#b9ae9e') + stone(256, 290, 0.55, '#8a8278'),
});

keyring({
  name: 'keyring-bluebell',
  title: 'Glass orb keyring with moss and little blue flowers',
  seed: 44,
  layers: orbLayers,
  moss: '#86a24b',
  plants: flower(176, 286, 1.15) + flower(214, 290, 0.9, '#9aa6dc') + flower(244, 286, 0.75, '#e9e2f1') + grass(150, 292, 0.8),
});

keyring({
  name: 'keyring-seashore',
  title: 'Glass orb keyring with sand, a shell and sea grass',
  seed: 55,
  layers: [{ type: 'pebbles', h: 18 }, { type: 'sand', h: 50, color: '#ecdcb6' }],
  top: 'none',
  plants: shell(214, 290, 1.2) + grass(160, 292, 1, '#8aa36a') + stone(250, 294, 0.6, '#b8b0a2'),
});

keyring({
  name: 'keyring-woodland',
  title: 'Glass orb keyring with lichen twig and moss balls',
  seed: 66,
  layers: orbLayers,
  moss: '#6f8c3f',
  plants: twig(200, 284, 1.1) + mossBall(150, 290, 12, C.mossLight) + mossBall(252, 292, 9, '#a9c06b') + mushroom(232, 288, 0.55, '#d9a25e', false),
});

// ---------------------------------------------------------------- larger terrariums

function vessel({ name, title, w, h, seed, clip, outline, under = '', over = '', ground, plants }) {
  const rand = rng(seed);
  let body = `<defs><clipPath id="in"><path d="${clip}"/></clipPath>`
    + `<linearGradient id="brass" x1="0" x2="1"><stop offset="0" stop-color="${C.brassDark}"/><stop offset=".45" stop-color="#e2c27e"/><stop offset="1" stop-color="${C.brassDark}"/></linearGradient>`
    + `<linearGradient id="wood" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${C.wood}"/><stop offset="1" stop-color="${C.woodDark}"/></linearGradient></defs>`;
  body += under;
  body += `<g clip-path="url(#in)"><rect width="${w}" height="${h}" fill="${C.glass}"/>`;
  body += groundLayers(rand, ground);
  body += plants;
  body += `</g>`;
  body += `<path d="${outline}" fill="none" stroke="${C.glassEdge}" stroke-width="5" stroke-linejoin="round"/>`;
  body += over;
  fs.writeFileSync(path.join(OUT, `${name}.svg`), svg(w, h, body, title));
}

const jarLayers = [
  { type: 'pebbles', h: 48 },
  { type: 'charcoal', h: 7 },
  { type: 'soil', h: 40 },
];

// Hero: big cork-lidded jar full of life
vessel({
  name: 'terrarium-hero',
  title: 'Large cork-topped glass jar terrarium with ferns, toadstools and moss',
  w: 400,
  h: 500,
  seed: 101,
  clip: 'M95 165 Q95 140 125 132 L275 132 Q305 140 305 165 L305 420 Q305 452 270 452 L130 452 Q95 452 95 420 Z',
  outline: 'M120 132 L120 112 L280 112 L280 132 Q310 140 310 168 L310 420 Q310 458 270 458 L130 458 Q90 458 90 420 L90 168 Q90 140 120 132 Z',
  under: '<ellipse cx="200" cy="470" rx="150" ry="12" fill="#2b3424" opacity="0.12"/>',
  over: `<path d="M112 70 L288 70 L282 112 L118 112 Z" fill="${C.cork}"/><path d="M112 70 L288 70 L286 82 L114 82 Z" fill="#d6b086"/>`
    + `<g fill="${C.corkDark}" opacity="0.6"><circle cx="150" cy="95" r="2.5"/><circle cx="190" cy="101" r="2"/><circle cx="236" cy="92" r="2.5"/><circle cx="262" cy="103" r="2"/></g>`
    + glassShine('M110 190 L110 300') + glassShine('M110 325 L110 345')
    + '<path d="M150 112 Q130 60 170 40 Q200 28 205 55" stroke="#c8b48c" stroke-width="3" fill="none"/>',
  ground: { left: 90, right: 310, bottom: 455, layers: jarLayers, mossY: 345 },
  plants: fern(170, 352, 1.9, 1) + fern(240, 352, 1.45, -1, C.fernLight) + fern(130, 350, 1.0, 1, C.fernLight)
    + mushroom(262, 352, 1.15) + mushroom(286, 356, 0.65, '#d0764f') + mossBall(120, 358, 14) + stone(205, 362, 1)
    + mossBall(225, 362, 9, '#a9c06b'),
});

vessel({
  name: 'terrarium-cloche',
  title: 'Glass cloche on a wooden base with a woodland scene',
  w: 400,
  h: 480,
  seed: 202,
  clip: 'M92 430 V270 A108 108 0 0 1 308 270 V430 Z',
  outline: 'M90 432 V270 A110 110 0 0 1 310 270 V432',
  under: '<ellipse cx="200" cy="462" rx="160" ry="11" fill="#2b3424" opacity="0.12"/>',
  over: '<rect x="62" y="428" width="276" height="26" rx="10" fill="url(#wood)"/><rect x="62" y="428" width="276" height="6" rx="3" fill="#b38b67"/>'
    + '<circle cx="200" cy="152" r="15" fill="none" stroke="#8fa79e" stroke-width="5"/>'
    + glassShine('M118 300 Q118 230 160 190'),
  ground: { left: 80, right: 320, bottom: 432, layers: [{ type: 'soil', h: 26 }], mossY: 392 },
  plants: twig(160, 400, 1.6) + mushroom(250, 402, 1.3, '#c98b4a', false) + mushroom(276, 404, 0.8, '#c98b4a', false)
    + fern(120, 402, 1.1, 1, C.fernLight) + mossBall(205, 408, 12),
});

vessel({
  name: 'terrarium-bowl',
  title: 'Round glass bowl terrarium with succulents and sand',
  w: 400,
  h: 400,
  seed: 303,
  clip: 'M128 108 Q64 150 64 236 A136 136 0 0 0 336 236 Q336 150 272 108 Z',
  outline: 'M128 108 Q62 150 62 236 A138 138 0 0 0 338 236 Q338 150 272 108',
  under: '<ellipse cx="200" cy="382" rx="120" ry="10" fill="#2b3424" opacity="0.12"/>',
  over: '<ellipse cx="200" cy="108" rx="74" ry="11" fill="none" stroke="#8fa79e" stroke-width="5"/>'
    + glassShine('M92 210 Q96 160 130 135'),
  ground: {
    left: 50, right: 350, bottom: 375, top: 'none', mossY: 0,
    layers: [{ type: 'pebbles', h: 40 }, { type: 'sand', h: 30 }, { type: 'sand', h: 22, color: '#d8b98a' }],
  },
  plants: succulent(160, 285, 1.6) + succulent(238, 282, 1.15, '#a1b98a', '#b57b70') + succulent(280, 288, 0.8, '#7fa58f')
    + stone(120, 290, 0.9, '#b8ab98') + stone(205, 292, 0.6, '#8b8378') + shell(262, 292, 0.8),
});

vessel({
  name: 'terrarium-bottle',
  title: 'Large bottle garden with ferns and moss',
  w: 400,
  h: 520,
  seed: 404,
  clip: 'M172 98 V192 Q52 222 52 342 Q52 482 200 482 Q348 482 348 342 Q348 222 228 192 V98 Z',
  outline: 'M170 96 V190 Q48 220 48 342 Q48 486 200 486 Q352 486 352 342 Q352 220 230 190 V96',
  under: '<ellipse cx="200" cy="500" rx="140" ry="11" fill="#2b3424" opacity="0.12"/>',
  over: `<path d="M162 56 L238 56 L232 98 L168 98 Z" fill="${C.cork}"/><path d="M162 56 L238 56 L236 66 L164 66 Z" fill="#d6b086"/>`
    + glassShine('M78 320 Q80 260 120 230'),
  ground: { left: 40, right: 360, bottom: 486, layers: [{ type: 'pebbles', h: 36 }, { type: 'charcoal', h: 6 }, { type: 'soil', h: 34 }], mossY: 400 },
  plants: fern(200, 408, 2.1, 1) + fern(150, 410, 1.4, -1, C.fernLight) + fern(262, 410, 1.3, 1, C.fernLight)
    + mossBall(110, 414, 15) + mossBall(300, 414, 12, '#a9c06b') + stone(230, 420, 0.9),
});

vessel({
  name: 'terrarium-geometric',
  title: 'Brass-framed geometric glass terrarium with succulents',
  w: 400,
  h: 420,
  seed: 505,
  clip: 'M82 200 L200 92 L318 200 L318 376 L82 376 Z',
  outline: 'M80 200 L200 90 L320 200 L320 378 L80 378 Z',
  under: '<ellipse cx="200" cy="396" rx="140" ry="10" fill="#2b3424" opacity="0.12"/>',
  over: '<path d="M80 200 L200 90 L320 200 L320 378 L80 378 Z M80 200 L320 200 M200 90 L200 200 M140 200 L140 378 M260 200 L260 378" fill="none" stroke="url(#brass)" stroke-width="5" stroke-linejoin="round"/>'
    + glassShine('M98 240 L98 320'),
  ground: {
    left: 80, right: 320, bottom: 378, top: 'none', mossY: 0,
    layers: [{ type: 'pebbles', h: 28 }, { type: 'sand', h: 36, color: '#e3cfa3' }],
  },
  plants: succulent(150, 318, 1.3) + succulent(240, 316, 1.5, '#9db38b', '#c48177') + stone(196, 318, 0.75, '#a2998c') + grass(285, 318, 0.9, '#8aa36a'),
});

vessel({
  name: 'terrarium-teardrop',
  title: 'Hanging teardrop glass terrarium with moss and a fern',
  w: 400,
  h: 500,
  seed: 606,
  clip: 'M200 112 C130 210 78 268 78 340 A122 122 0 0 0 322 340 C322 300 300 270 280 246 L238 246 L238 196 C222 170 210 140 200 112 Z',
  outline: 'M200 108 C128 210 74 268 74 340 A126 126 0 0 0 326 340 C326 300 304 270 282 246 M238 198 C222 170 210 140 200 108',
  under: '<path d="M200 108 L200 18" stroke="#b79c72" stroke-width="3"/><circle cx="200" cy="104" r="6" fill="url(#brass)"/>'
    + '<ellipse cx="200" cy="486" rx="110" ry="9" fill="#2b3424" opacity="0.12"/>',
  over: '<ellipse cx="260" cy="222" rx="13" ry="27" transform="rotate(-38 260 222)" fill="none" stroke="#8fa79e" stroke-width="5"/>'
    + glassShine('M104 330 Q108 280 140 240'),
  ground: { left: 70, right: 330, bottom: 462, layers: [{ type: 'pebbles', h: 30 }, { type: 'soil', h: 30 }], mossY: 388 },
  plants: fern(180, 396, 1.5, 1) + mushroom(242, 398, 0.9) + mossBall(130, 402, 12) + flower(272, 400, 0.8, '#efe7f5'),
});

// ---------------------------------------------------------------- sprig

fs.writeFileSync(path.join(OUT, 'sprig.svg'), svg(220, 260,
  `<g opacity="0.9">${fern(60, 250, 2.3, 1, '#a8b48e')}${fern(110, 250, 1.6, 1, '#c4cdb0')}</g>`,
  ''));

// cosy "about" picture for the home page
const aboutRand = rng(808);
let about = '<rect width="400" height="500" fill="#efe3cf"/>'
  + '<rect x="0" y="0" width="400" height="330" fill="#e9dcc4"/>'
  + '<rect x="250" y="40" width="110" height="140" rx="6" fill="#d9e2cf"/><path d="M305 40 V180 M250 110 H360" stroke="#c9b48f" stroke-width="6"/>'
  + '<rect x="0" y="330" width="400" height="170" fill="url(#table)"/>'
  + '<path d="M0 330 H400" stroke="#8a6748" stroke-width="4"/>';
for (let i = 0; i < 6; i += 1) {
  about += `<path d="M0 ${f(360 + i * 24 + aboutRand() * 6)} Q200 ${f(350 + i * 24 + aboutRand() * 12)} 400 ${f(362 + i * 24)}" stroke="#8a6748" stroke-width="1.2" opacity="0.4" fill="none"/>`;
}
const jar = fs.readFileSync(path.join(OUT, 'terrarium-hero.svg'), 'utf8').replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>.*?<\/title>/, '');
const ring = fs.readFileSync(path.join(OUT, 'keyring-toadstool.svg'), 'utf8').replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>.*?<\/title>/, '').replace(/id="in"/, 'id="in2"').replace(/url\(#in\)/, 'url(#in2)').replace(/id="brass"/, 'id="brass2"').replace(/url\(#brass\)/g, 'url(#brass2)');
about += `<defs><linearGradient id="table" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#a98260"/><stop offset="1" stop-color="#8f6a4b"/></linearGradient></defs>`;
about += `<g transform="translate(20 40) scale(0.82)">${jar}</g>`;
about += `<g transform="translate(250 300) scale(0.36)">${ring}</g>`;
about += '<g transform="translate(300 420) rotate(-20)"><rect x="-4" y="-50" width="8" height="70" rx="3" fill="#6d5440"/><path d="M-4 20 L0 40 L4 20 Z" fill="#9aa"/></g>';
fs.writeFileSync(path.join(OUT, 'about-workbench.svg'), svg(400, 500, about, 'A terrarium and a keyring on a wooden workbench'));

// friendly 404
fs.writeFileSync(path.join(OUT, 'lost.svg'), svg(240, 240,
  '<circle cx="120" cy="120" r="110" fill="#e1e6d2"/>' + mushroom(95, 190, 2.1) + mushroom(160, 192, 1.2, '#d0764f') + grass(60, 196, 1.2) + '<path d="M30 196 H210" stroke="#7d9a46" stroke-width="10" stroke-linecap="round"/>',
  'Two little toadstools'));

console.log('Illustrations written to', OUT);
