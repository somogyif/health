#!/usr/bin/env node
'use strict';
/*
 * arculat/kontraszt.js: az arculati irányok színeinek mérése (WCAG 2.x kontraszt).
 *
 * Szándékosan független az epit.js-től: a kész <irány>/tokens.css fájlokat olvassa, ugyanazzal a
 * két regexszel és képlettel, mint a tests/page_checks.js palettatesztje, és még szigorúbb is.
 *
 *   node arculat/kontraszt.js      → táblázat; kilépési kód 0 = minden szabály teljesül, 1 = nem
 *
 * Szabályok, mindkét témában (sötét = a :root blokk, világos = a @media light blokk):
 *   1. text, text2, text3, teal, amber, red, blue, violet, sky ≥ 4,5:1 a bg, s1, s2 felületen (= page_checks)
 *   2. on-teal ≥ 4,5:1 a teal-en (= page_checks)
 *   3. a világos blokk felülír minden színtokent (= page_checks)
 *   4. szigorúbb: text, text2, text3 ≥ 4,5:1 az s3-on is (kiemelt sor, sáv alja)
 *   5. nem szöveg: a teal, amber, red sáv ≥ 3:1 az s3 sávalapon (WCAG 1.4.11)
 *   6. widget: a nap-*-fg szöveg ≥ 4,5:1 a színátmenet mindkét végén
 *   7. az --accent ugyanaz, mint a --teal
 */
const fs = require('fs');
const path = require('path');

const gyoker = __dirname;
const SZOVEG = ['text', 'text2', 'text3', 'teal', 'amber', 'red', 'blue', 'violet', 'sky'];
const FELULET = ['bg', 's1', 's2'];

function tokenek(blokk) {
  const t = {};
  const tiszta = blokk.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of tiszta.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/gi)) t[m[1]] = m[2].trim();
  return t;
}
function rgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function fenyesseg(hex) {
  const c = rgb(hex);
  if (!c) return null;
  const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function kontraszt(a, b) {
  const la = fenyesseg(a), lb = fenyesseg(b);
  if (la == null || lb == null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
const szinErtek = v => /^(#[0-9a-f]{3,8}|rgba?\()/i.test(v);
const f2 = v => (v == null ? 'nem mérhető' : v.toFixed(2));

const iranyok = fs.readdirSync(gyoker, { withFileTypes: true })
  .filter(e => e.isDirectory() && fs.existsSync(path.join(gyoker, e.name, 'tokens.css')))
  .map(e => e.name).sort();

let hiba = 0;
const hibak = [];
function szabaly(irany, tema, nev, ertek, kuszob) {
  const ok = ertek != null && ertek >= kuszob;
  if (!ok) { hiba++; hibak.push(`${irany} ${tema}: ${nev} = ${f2(ertek)} (kell ≥ ${kuszob})`); }
  return `${f2(ertek)}${ok ? '' : ' ✗'}`;
}

if (!iranyok.length) { console.error('nincs egy */tokens.css sem, nincs mit mérni'); process.exit(1); }

console.log('irány        téma     1:szöveg/bg,s1,s2  2:on-teal  4:szöveg/s3  5:sáv/s3  6:widget  (a legrosszabb érték)');
for (const irany of iranyok) {
  const css = fs.readFileSync(path.join(gyoker, irany, 'tokens.css'), 'utf8');
  const sotetBlokk = /:root\s*\{([^}]*)\}/.exec(css);
  const vilagosBlokk = /@media\s*\(prefers-color-scheme:\s*light\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(css);
  if (!sotetBlokk || !vilagosBlokk) { hiba++; hibak.push(`${irany}: nincs :root vagy @media light blokk`); continue; }
  const sotet = tokenek(sotetBlokk[1]);
  const vilagos = { ...sotet, ...tokenek(vilagosBlokk[1]) };

  const hianyzik = Object.keys(sotet).filter(k => szinErtek(sotet[k]) && !(k in tokenek(vilagosBlokk[1])));
  if (hianyzik.length) { hiba++; hibak.push(`${irany}: a világos blokkból hiányzik: ${hianyzik.join(', ')}`); }

  for (const [tema, t] of [['sötét', sotet], ['világos', vilagos]]) {
    const min = arr => (arr.some(v => v == null) ? null : Math.min(...arr));
    const sz1 = min(SZOVEG.flatMap(s => FELULET.map(h => kontraszt(t[s], t[h]))));
    const sz2 = kontraszt(t['on-teal'], t.teal);
    const sz4 = min(['text', 'text2', 'text3'].map(s => kontraszt(t[s], t.s3)));
    const sz5 = min(['teal', 'amber', 'red'].map(s => kontraszt(t[s], t.s3)));
    const napok = Object.keys(t).filter(k => /^nap-[a-z]+-fg$/.test(k)).map(k => k.slice(4, -3));
    const sz6 = napok.length ? min(napok.flatMap(n => [kontraszt(t[`nap-${n}-fg`], t[`nap-${n}-1`]), kontraszt(t[`nap-${n}-fg`], t[`nap-${n}-2`])])) : null;
    if (t.accent !== t.teal) { hiba++; hibak.push(`${irany} ${tema}: --accent (${t.accent}) ≠ --teal (${t.teal})`); }
    console.log([
      irany.padEnd(12), tema.padEnd(8),
      szabaly(irany, tema, 'szöveg a bg/s1/s2-n', sz1, 4.5).padEnd(18),
      szabaly(irany, tema, 'on-teal a teal-en', sz2, 4.5).padEnd(10),
      szabaly(irany, tema, 'szöveg az s3-on', sz4, 4.5).padEnd(12),
      szabaly(irany, tema, 'sáv az s3-on', sz5, 3).padEnd(9),
      szabaly(irany, tema, 'widget-szöveg', sz6, 4.5),
    ].join(' '));
  }
}

if (hiba) {
  console.log(`\nPIROS: ${hiba} szabály nem teljesül:\n  ${hibak.join('\n  ')}`);
  process.exit(1);
}
console.log(`\nZÖLD: ${iranyok.length} irány, 2 téma, minden szabály teljesül.`);
