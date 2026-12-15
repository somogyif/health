'use strict';
/*
 * arculat/epit.js: a Health Centre arculatának (A · Finomhangolás) egyetlen forrása (2026-12-15).
 *
 * Ebből készül az arculat/ mappa minden fájlja: az a-finom/ mappa tokens.css-e, SVG-i
 * (jel, logó, app-ikon, favicon, ikonkészlet) és arculati lapja, meg a használati útmutató
 * (arculat/index.html).
 *
 *   node arculat/epit.js        → újraírja a fájlokat (hálózat nem kell)
 *   node arculat/kontraszt.js   → külön, független kóddal méri a WCAG-kontrasztot
 *
 * A minta-képernyők adatai KITALÁLTAK (MINTA lent). Valódi adat ide soha nem kerülhet:
 * se másolat, se átírt vagy eltolt változat (AGENTS.md 11. szabály).
 */
const fs = require('fs');
const path = require('path');

const DATUM = '2026-12-15';
const OFL = 'SIL Open Font License 1.1';

// ── Kitalált minta-adat: egy kitalált nap, nulláról ──────────────────────────────────
const MINTA = {
  nap: 'Kedd', frissitve: '07:02',
  readiness: 78, szint: 'Jó nap', tanacs: 'A kemény edzés is mehet.',
  alvas: '7,4', akku: 64, pulzus: 52, teendo: 2,
  alvasHet: [71, 83, 64, 88, 75, 69, 82], napok: ['Sze', 'Cs', 'P', 'Szo', 'V', 'H', 'K'],
  lejar: [['Görög joghurt', 'holnap · felbontva', 'red'], ['Bébispenót', '2 nap múlva', 'amber']],
  makro: [['Energia', '1 180', '2 050', 'kcal', 58], ['Fehérje', '84', '150', 'g', 56]],
  piheno: { readiness: 41, szint: 'Pihenős nap', tanacs: 'Séta, korán ágyba. Holnap újra.', alvas: '5,9', akku: 28, alvasHet: [71, 83, 64, 88, 75, 69, 52] },
};

// ── Ikonkészlet: 24-es rács, 1,75-ös vonal, kerek vég és sarok ────────────────────
const IKONOK = [
  { id: 'alvas', nev: 'Alvás', vonal: ['M20.4 13.31A8.5 8.5 0 1 1 10.69 3.6 7 7 0 0 0 20.4 13.31Z'] },
  { id: 'akku', nev: 'Akku', vonal: ['M4.5 7h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z', 'M22 10.5v3', 'M6.5 10.5v3', 'M10 10.5v3', 'M13.5 10.5v3'] },
  { id: 'pulzus', nev: 'Pulzus', vonal: ['M12 20.2s-7.7-4.7-7.7-10.4A4.4 4.4 0 0 1 12 7.1a4.4 4.4 0 0 1 7.7 2.7c0 5.7-7.7 10.4-7.7 10.4Z'] },
  { id: 'hrv', nev: 'HRV', vonal: ['M2.5 13.7h4.3l2.4-2.9 3.2 6.1 3.2-9.85 2.95 8.65 1.9-2h1.05'] },
  { id: 'edzes', nev: 'Edzés', vonal: ['M6.5 7v10', 'M17.5 7v10', 'M3.5 9.5v5', 'M20.5 9.5v5', 'M6.5 12h11'] },
  { id: 'uszas', nev: 'Úszás', vonal: ['M3 15.5c1.5 1.2 3 1.2 4.5 0s3-1.2 4.5 0 3 1.2 4.5 0 3-1.2 4.5 0', 'M3 19.5c1.5 1.2 3 1.2 4.5 0s3-1.2 4.5 0 3 1.2 4.5 0 3-1.2 4.5 0', 'M7 11.5l3.5-3.5 3 2.5', 'M18.7 7.5a1.7 1.7 0 1 1-3.4 0 1.7 1.7 0 0 1 3.4 0Z'] },
  { id: 'szauna', nev: 'Szauna', vonal: ['M8 3.5c-1.2 1.4-1.2 2.6 0 4s1.2 2.6 0 4', 'M12 3.5c-1.2 1.4-1.2 2.6 0 4s1.2 2.6 0 4', 'M16 3.5c-1.2 1.4-1.2 2.6 0 4s1.2 2.6 0 4', 'M3.5 15.5h17', 'M6 15.5v5', 'M18 15.5v5'] },
  { id: 'etel', nev: 'Étel', vonal: ['M3.5 11.5h17a8.5 8.5 0 0 1-17 0Z', 'M9.5 4v4', 'M14.5 4v4'] },
  { id: 'kamra', nev: 'Kamra', vonal: ['M8 3.5h8v3H8Z', 'M9.5 6.5h5A2.5 2.5 0 0 1 17 9v9a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 18V9a2.5 2.5 0 0 1 2.5-2.5Z', 'M10 13h4'] },
  { id: 'vonalkod', nev: 'Vonalkód', vonal: ['M4 6v12', 'M7 6v12', 'M10.5 6v12', 'M13 6v12', 'M16.5 6v12', 'M20 6v12'] },
  { id: 'merleg', nev: 'Mérleg', vonal: ['M6.5 3.5h11a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3v-11a3 3 0 0 1 3-3Z', 'M8.5 10a5 5 0 0 1 7 0', 'M12 11.5l1.8-2.8'] },
  { id: 'teendo', nev: 'Teendő', vonal: ['M3.5 7.5l2 2 3.5-3.5', 'M3.5 16l2 2 3.5-3.5', 'M12.5 8h8', 'M12.5 16.5h8'] },
  { id: 'naptar', nev: 'Naptár', vonal: ['M6 5h12a2.5 2.5 0 0 1 2.5 2.5v11a2.5 2.5 0 0 1-2.5 2.5H6a2.5 2.5 0 0 1-2.5-2.5v-11A2.5 2.5 0 0 1 6 5Z', 'M3.5 10h17', 'M8 3v4', 'M16 3v4'] },
  // Az index felületi ikonjai az emojik helyén (2026-12-15): szakaszcímek, címkék, gomb, napi terv, figyelmeztetés.
  { id: 'beallitas', nev: 'Beállítás', vonal: ['M10.17 6.02L10.48 3.38A8.75 8.75 0 0 1 13.52 3.38L13.83 6.02A6.25 6.25 0 0 1 16.26 7.43L18.7 6.38A8.75 8.75 0 0 1 20.22 9.01L18.09 10.59A6.25 6.25 0 0 1 18.09 13.41L20.22 14.99A8.75 8.75 0 0 1 18.7 17.62L16.26 16.57A6.25 6.25 0 0 1 13.83 17.98L13.52 20.62A8.75 8.75 0 0 1 10.48 20.62L10.17 17.98A6.25 6.25 0 0 1 7.74 16.57L5.3 17.62A8.75 8.75 0 0 1 3.78 14.99L5.91 13.41A6.25 6.25 0 0 1 5.91 10.59L3.78 9.01A8.75 8.75 0 0 1 5.3 6.38L7.74 7.43A6.25 6.25 0 0 1 10.17 6.02Z', 'M14.75 12a2.75 2.75 0 1 1-5.5 0 2.75 2.75 0 0 1 5.5 0Z'] },
  { id: 'figyelem', nev: 'Figyelem', vonal: ['M11.03 5.25Q12 3.5 12.97 5.25L19.78 17.5Q20.75 19.25 18.75 19.25L5.25 19.25Q3.25 19.25 4.22 17.5Z', 'M12 9.25v4.25', 'M12 16.5h.01'] },
  { id: 'agy', nev: 'Agy', vonal: ['M12 5.25C11 3.7 8.6 3.6 7.6 5.45 5.5 5.5 4.1 7.4 4.75 9.4 3.3 10.6 3.3 13.15 4.95 14.3 4.55 16.8 6.5 18.75 8.75 18.2 9.6 19.75 11.25 20 12 19', 'M12 5.25C13 3.7 15.4 3.6 16.4 5.45 18.5 5.5 19.9 7.4 19.25 9.4 20.7 10.6 20.7 13.15 19.05 14.3 19.45 16.8 17.5 18.75 15.25 18.2 14.4 19.75 12.75 20 12 19', 'M12 5.25V19', 'M4.75 9.4c1.1.75 2.6.75 3.75 0', 'M19.25 9.4c-1.1.75-2.6.75-3.75 0'] },
  { id: 'ido', nev: 'Idő', vonal: ['M19.25 13.5a7.25 7.25 0 1 1-14.5 0 7.25 7.25 0 0 1 14.5 0Z', 'M10 3h4', 'M12 3v3', 'M12 13.5l2.75-2.75'] },
  { id: 'oszlop', nev: 'Oszlop', vonal: ['M3.5 20.5h17', 'M7 17v-4', 'M12 17v-7.5', 'M17 17v-11'] },
  { id: 'lepes', nev: 'Lépés', vonal: ['M8.25 6.75a2.75 4.5 0 1 1 0 9 2.75 4.5 0 1 1 0-9Z', 'M6.25 18.5a2 2 0 0 0 4 0', 'M15.75 3.25a2.75 4.5 0 1 1 0 9 2.75 4.5 0 1 1 0-9Z', 'M13.75 15a2 2 0 0 0 4 0'] },
  { id: 'lang', nev: 'Láng', vonal: ['M12 21C8.41 21 5.5 18.31 5.5 15 5.5 10.75 9.5 8.5 10.5 3c2.25 1.75 3.5 4 3.75 6.5 1.15-.75 2-1.6 2.25-2.75 1.4 1.85 2 4.85 2 8.25 0 3.31-2.91 6-6.5 6Z', 'M9.75 16.25c0 1.4 1 2.25 2.25 2.25s2.25-.85 2.25-2.25c0-1.25-.9-2.25-2.25-3.75-1.35 1.5-2.25 2.5-2.25 3.75Z'] },
  { id: 'lista', nev: 'Lista', vonal: ['M8.5 5H7a2.5 2.5 0 0 0-2.5 2.5v11A2.5 2.5 0 0 0 7 21h10a2.5 2.5 0 0 0 2.5-2.5v-11A2.5 2.5 0 0 0 17 5h-1.5', 'M9.5 3h5a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z', 'M8.5 12h7', 'M8.5 16h4.5'] },
  { id: 'vedelem', nev: 'Védelem', vonal: ['M12 3.5c2.3 1.4 4.6 2.2 7.25 2.5v5.25c0 4.6-3.1 7.9-7.25 9.25-4.15-1.35-7.25-4.65-7.25-9.25V6c2.65-.3 4.95-1.1 7.25-2.5Z'] },
  { id: 'otlet', nev: 'Ötlet', vonal: ['M9 17.5c0-2.25-3-3.75-3-7.75a6 6 0 0 1 12 0c0 4-3 5.5-3 7.75', 'M9 17.5h6', 'M10 20.5h4'] },
  { id: 'eso', nev: 'Eső', vonal: ['M7.75 14.5A3.25 3.25 0 1 1 7.92 8A4.75 4.75 0 0 1 17.08 8A3.25 3.25 0 0 1 17 14.5Z', 'M8.5 17.5l-1 2.5', 'M12.5 17.5l-1 2.5', 'M16.5 17.5l-1 2.5'] },
  { id: 'nap', nev: 'Nap', vonal: ['M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z', 'M12 5.5L12 3.5', 'M16.6 7.4L18.01 5.99', 'M18.5 12L20.5 12', 'M16.6 16.6L18.01 18.01', 'M12 18.5L12 20.5', 'M7.4 16.6L5.99 18.01', 'M5.5 12L3.5 12', 'M7.4 7.4L5.99 5.99'] },
  { id: 'hely', nev: 'Hely', vonal: ['M12 21s-6.25-5.5-6.25-10.75a6.25 6.25 0 0 1 12.5 0C18.25 15.5 12 21 12 21Z', 'M14.25 10.25a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z'] },
  { id: 'villam', nev: 'Villám', vonal: ['M13 3 5.5 13.5h6.25L11 21l7.5-10.5h-6.25L13 3Z'] },
  { id: 'izom', nev: 'Izom', vonal: ['M7 3.5h1.75A2.25 2.25 0 0 1 11 5.75 2.25 2.25 0 0 1 8.75 8H8.5c-.25 2 .25 3.75 1.75 5A5.25 5.25 0 0 1 20.5 14.5V20.5H7.25A3.75 3.75 0 0 1 3.5 16.75V7A3.5 3.5 0 0 1 7 3.5Z', 'M13 17.5c1-1.25 2.75-1.75 4.25-1'] },
  { id: 'dns', nev: 'DNS', vonal: ['M7.5 3.5c0 4.25 9 4.25 9 8.5s-9 4.25-9 8.5', 'M16.5 3.5c0 4.25-9 4.25-9 8.5s9 4.25 9 8.5', 'M9.54 5H14.46', 'M9.1 12H14.9', 'M9.54 19H14.46'] },
  { id: 'nagyito', nev: 'Nagyító', vonal: ['M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z', 'M15.25 15.25 20 20'] },
  { id: 'cel', nev: 'Cél', vonal: ['M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Z', 'M16.25 12a4.25 4.25 0 1 1-8.5 0 4.25 4.25 0 0 1 8.5 0Z', 'M12 12h.01'] },
  { id: 'trend', nev: 'Trend', vonal: ['M3.5 3.5v17h17', 'M7.5 15.5l3.5-4 3 2.5 5.5-6.5'] },
  { id: 'kave', nev: 'Kávé', vonal: ['M4.5 10.5h11v5a4.5 4.5 0 0 1-4.5 4.5H9a4.5 4.5 0 0 1-4.5-4.5Z', 'M15.5 12h1a2.5 2.5 0 0 1 0 5h-1', 'M8.5 4.5v3', 'M11.5 4.5v3'] },
  { id: 'telefon', nev: 'Telefon', vonal: ['M6.5 3.5h2.75l1.5 4.25-2 1.25a10.5 10.5 0 0 0 6.25 6.25l1.25-2 4.25 1.5v2.75a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z'] },
  { id: 'level', nev: 'Levél', vonal: ['M6 5.5h12a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 16V8A2.5 2.5 0 0 1 6 5.5Z', 'M4.25 7.5 12 13l7.75-5.5'] },
  { id: 'taska', nev: 'Táska', vonal: ['M6 7.5h12a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18v-8A2.5 2.5 0 0 1 6 7.5Z', 'M9 7.5V5.75A1.75 1.75 0 0 1 10.75 4h2.5A1.75 1.75 0 0 1 15 5.75V7.5', 'M3.5 13h17'] },
  { id: 'pipa', nev: 'Pipa', vonal: ['M4.5 12.5l4.75 4.75L19.5 7'] },
];

// ── Segédek ─────────────────────────────────────────────────────────────────────
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const rgba = (h, a) => `rgba(${hexRgb(h).join(',')},${a})`;
const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const lum = h => { const [r, g, b] = hexRgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const arany = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const szam = v => v.toFixed(2).replace('.', ',');

// SVG-színezés: konkrét szín → attribútum; var(--x) → style (attribútumban a var() nem működik).
function festek(o) {
  const attr = [], st = [];
  for (const [k, v] of Object.entries(o)) {
    if (v == null) continue;
    if (String(v).startsWith('var(')) st.push(`${k}:${v}`); else attr.push(`${k}="${v}"`);
  }
  if (st.length) attr.push(`style="${st.join(';')}"`);
  return attr.join(' ');
}

// ── Az arculat: A · Finomhangolás ───────────────────────────────────────────────
const IRANYOK = [
  {
    id: 'a', betu: 'A', mappa: 'a-finom', nev: 'Finomhangolás',
    egyMondat: 'A mostani kinézet rendbe téve: ugyanaz a meleg, nyugodt hangulat, egy kiemelő szín, saját jel, egységes tokenek.',
    szinElv: 'Meleg, nyugodt felületek; egyetlen hideg szín, a zöld: egy képernyőn egy fő gomb és a jó érték. A token-nevek a mostaniak, így a lapok és a palettateszt változtatás nélkül olvassák.',
    piller: 'vonal',  // a pillérek hajszálvonallal elválasztott oszlopok, nem doboz a dobozban
    ikonCimkeszin: true,  // a címke ikonja a címke színét kapja: a zöld csak a fő gomb és a jó érték
    jelNev: 'Reggeli ping', jelLeiras: 'Pulzusvonal, a végén a mai nap pontja, mellette egy ív: a reggeli jelzés.',
    gf: 'family=DM+Mono:ital,wght@0,400;0,500;1,400&family=Plus+Jakarta+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400',
    stack: {
      sans: "'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      display: "'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      m: "'DM Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    },
    csaladok: [
      { csalad: 'Plus Jakarta Sans', szerep: 'Címsor, szöveg, gomb', tervezo: 'Tokotype', stack: 'display', suly: 700 },
      { csalad: 'DM Mono', szerep: 'Számok, címkék, mezők', tervezo: 'Colophon Foundry', stack: 'm', suly: 500 },
    ],
    r: 14, rs: 10,
    pal: {
      // Meleg, nyugodt felületek (a mai színek); egyetlen hideg szín, a zöld: a fő gomb és a jó érték.
      sotet: { bg: '#0c0c0b', s1: '#1a1a18', s2: '#272724', s3: '#313130', text: '#f5f2ea', text2: '#b8b4ac', text3: '#9e9a93', teal: '#34c99a', amber: '#e8993a', red: '#eb6b6b', blue: '#5b9cf6', violet: '#a78bfa', sky: '#38bdf8', 'on-teal': '#0c0c0b' },
      vilagos: { bg: '#f7f5f0', s1: '#ffffff', s2: '#f0ede6', s3: '#e7e3da', text: '#1a1916', text2: '#4d4a45', text3: '#67645e', teal: '#1a6f57', amber: '#a14d07', red: '#b42318', blue: '#1f5fd1', violet: '#6d28d9', sky: '#0369a1', 'on-teal': '#ffffff' },
    },
    keret: { sotet: [0.1, 0.2], vilagos: [0.12, 0.22] },
    arnyek: { sotet: '0 1px 3px rgba(0,0,0,0.25)', vilagos: '0 1px 2px rgba(0,0,0,0.04)' },
    skala: [
      { px: 11, szerep: 'Címke', fam: 'm', suly: 500, minta: 'Ma · Kedd', extra: 'text-transform:uppercase;letter-spacing:0.06em' },
      { px: 12, szerep: 'Megjegyzés', fam: 'sans', suly: 400, minta: 'Forrás: óra, 07:02' },
      { px: 13, szerep: 'Másodlagos szöveg', fam: 'sans', suly: 400, minta: 'Frissítve reggel' },
      { px: 15, szerep: 'Alapszöveg', fam: 'sans', suly: 400, minta: 'A kemény edzés is mehet.' },
      { px: 17, szerep: 'Alcím', fam: 'sans', suly: 600, minta: 'Hamarosan lejár' },
      { px: 20, szerep: 'Kártyacím', fam: 'sans', suly: 600, minta: 'Reggeli állapot' },
      { px: 28, szerep: 'Pillér-érték', fam: 'm', suly: 500, minta: '7,4 ó' },
      { px: 44, szerep: 'Nagy szám', fam: 'display', suly: 300, minta: '1 180' },
      { px: 72, szerep: 'Fő szám', fam: 'display', suly: 300, minta: '78' },
    ],
    ikon: { w: 1.75, cap: 'round', join: 'round', leiras: '1,75-ös vonal, kerek vég és sarok' },
    // Egyszínű állapotok, színátmenet nélkül: a két végpont szándékosan ugyanaz.
    nap: { jo: ['#0f766e', '#0f766e', '#ffffff'], kozepes: ['#c2410c', '#c2410c', '#ffffff'], piheno: ['#4338ca', '#4338ca', '#ffffff'], ismeretlen: ['#475569', '#475569', '#ffffff'], este: ['#1e40af', '#1e40af', '#ffffff'] },
    widgetBetu: { stack: "ui-rounded, 'SF Pro Rounded', -apple-system, BlinkMacSystemFont, system-ui, sans-serif", nev: 'SF Rounded', szamSuly: 700, dolt: false },
    szo: { reszek: [['Health', 'text'], [' Centre', 'teal']], fam: 'display', suly: 700, kz: '-0.01em', tt: '', dolt: false, nyujt: '' },
    cim: { fam: 'display', size: 26, suly: 700, kz: '-0.01em', tt: '', dolt: false, nyujt: '' },
    szakasz: { fam: 'sans', size: 13, suly: 600, kz: '0.04em', tt: '', dolt: false, szin: 'text2' },
    cimke: { fam: 'm', suly: 500, kz: '0.06em' },
    szam: { fam: 'm', suly: 500, dolt: false },
    gomb: { fam: 'sans', size: 14, suly: 500, kz: '0', tt: '', keret: 0.5 },
    vonal: 0.5, sav: { h: 6, r: 3 },
    ertesites: {
      cim: '78 · jó nap',
      torzs: 'Alvás 7,4 óra, akku 64. Mehet a kemény edzés. Ma 2 teendő, az első 09:30-kor: kerékpárszerviz.',
      kamra: 'Kamra: a görög joghurt holnap lejár. Már fel van bontva.',
    },
    // Pulzusvonal, a mai nap pontja, mellette egy ív: a reggeli jelzés. A 24-es rács közepére igazítva.
    jel(sz) {
      return `<polyline points="1.8,13.9 5,13.9 6.8,10.7 9.2,17.5 11.6,6.5 13.8,16.1 15.2,13.9 16,13.9" fill="none" ${festek({ stroke: sz.fo })} stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"></polyline>` +
        `<circle cx="18.6" cy="13.9" r="1.9" ${festek({ fill: sz.tinta })}></circle>` +
        `<path d="M20.55 10.52A3.9 3.9 0 0 1 20.55 17.28" fill="none" ${festek({ stroke: sz.fo })} stroke-width="1.8" stroke-linecap="round"></path>`;
    },
    appIkon() {
      return `<rect width="1024" height="1024" fill="${this.pal.sotet.bg}"></rect><g transform="translate(512 512) scale(26) translate(-12.07 -12)">${this.jel({ fo: this.pal.sotet.teal, tinta: this.pal.sotet.text })}</g>`;
    },
    // 32-es rács. 16 px-en az ív elmosódna (kinagyítva megnézve), ezért a faviconon csak a pulzus és a pont van,
    // vastagabb vonallal; a jel többi helyén az ív is ott van.
    favicon() {
      const p = this.pal.sotet;
      return `<rect width="32" height="32" rx="7" fill="${p.bg}"></rect><g transform="translate(16 16) scale(1.3) translate(-11.02 -12)">` +
        `<polyline points="1.8,13.9 5,13.9 6.8,10.7 9.2,17.5 11.6,6.5 13.8,16.1 15.2,13.9 16,13.9" fill="none" stroke="${p.teal}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></polyline>` +
        `<circle cx="19.3" cy="13.9" r="2.2" fill="${p.text}"></circle></g>`;
    },
  },
];

// A szóvédjegy szélessége 40 px-es betűmérettel, böngészőben mérve (a logo.svg méretéhez).
const SZO_SZELESSEG = { a: 264 };

// ── Tokenek ─────────────────────────────────────────────────────────────────────
// A származtatott (áttetsző) tokenek aránya ugyanaz, mint a mostani lapokon.
const ALFA = {
  sotet: { 'teal-d': 0.1, 'teal-bg': 0.15, 'teal-line': 0.3, 'amber-d': 0.1, 'amber-bg': 0.12, 'amber-line': 0.3, 'red-d': 0.08, 'red-bg': 0.12, 'red-line': 0.3, 'blue-d': 0.1 },
  vilagos: { 'teal-d': 0.1, 'teal-bg': 0.1, 'teal-line': 0.3, 'amber-d': 0.1, 'amber-bg': 0.08, 'amber-line': 0.3, 'red-d': 0.07, 'red-bg': 0.08, 'red-line': 0.3, 'blue-d': 0.1 },
};

function tokenek(d, tema) {
  const p = d.pal[tema], sot = tema === 'sotet', a = ALFA[tema];
  const alap = sot ? '#ffffff' : p.text;
  const [k1, k2] = d.keret[tema];
  const t = [];
  const add = (k, v) => t.push([k, v]);
  for (const k of ['bg', 's1', 's2', 's3']) add(k, p[k]);
  add('border', rgba(alap, k1)); add('border2', rgba(alap, k2));
  for (const k of ['text', 'text2', 'text3']) add(k, p[k]);
  add('teal', p.teal); add('teal-d', rgba(p.teal, a['teal-d'])); add('teal-bg', rgba(p.teal, a['teal-bg'])); add('teal-line', rgba(p.teal, a['teal-line']));
  add('on-teal', p['on-teal']); add('accent', p.teal);
  for (const s of ['amber', 'red']) { add(s, p[s]); for (const v of ['d', 'bg', 'line']) add(`${s}-${v}`, rgba(p[s], a[`${s}-${v}`])); }
  add('blue', p.blue); add('blue-d', rgba(p.blue, a['blue-d'])); add('violet', p.violet); add('sky', p.sky);
  add('grid', rgba(alap, sot ? 0.06 : 0.08)); add('track', rgba(alap, sot ? 0.06 : 0.07)); add('track2', rgba(alap, sot ? 0.12 : 0.14));
  for (const [n, [c1, c2, fg]] of Object.entries(d.nap)) { add(`nap-${n}-1`, c1); add(`nap-${n}-2`, c2); add(`nap-${n}-fg`, fg); }
  add('shadow', d.arnyek[tema]);
  return t;
}

function tokensCss(d) {
  const sor = ([k, v]) => `  --${k}: ${v};`;
  const sot = tokenek(d, 'sotet').map(sor), vil = tokenek(d, 'vilagos').map(sor);
  const skala = d.skala.map((s, i) => `  --fs-${i + 1}: ${s.px}px; /* ${s.szerep} */`);
  return `/* ${d.betu} · ${d.nev} · arculati tokenek (${DATUM})
 *
 * Ugyanaz a szerkezet, mint a mostani lapokon: a sötét az alap (a :root blokk), a világosat
 * a @media (prefers-color-scheme: light) írja felül. A token-nevek a mostaniak (--teal = fő szín),
 * így a tests/page_checks.js palettatesztje változtatás nélkül méri; új kódban --accent is jó.
 * A három lap (index, kamra, brief) :root-ja ezeket az értékeket hordozza, a két theme-color
 * metával együtt (világos: ${d.pal.vilagos.bg}, sötét: ${d.pal.sotet.bg}); a tests/page_checks.js őrzi.
 * A .tema-sotet és .tema-vilagos osztály csak a minta-lap két egymás melletti témájához kell.
 * Mérés: node arculat/kontraszt.js · generálva: node arculat/epit.js
 */
:root {
  color-scheme: light dark;
${sot.join('\n')}
  --r: ${d.r}px;
  --rs: ${d.rs}px;
  --f: ${d.stack.sans};
  --sans: ${d.stack.sans};
  --display: ${d.stack.display};
  --m: ${d.stack.m};
${skala.join('\n')}
}
@media (prefers-color-scheme: light) {
  :root {
${vil.map(s => '  ' + s).join('\n')}
  }
}
.tema-sotet {
  color-scheme: dark;
${sot.join('\n')}
}
.tema-vilagos {
  color-scheme: light;
${vil.join('\n')}
}
`;
}

// ── Kontextus: egy téma, tokenes (var) vagy konkrét (lit) színekkel ──────────────
function X(d, tema, mod) {
  const t = Object.fromEntries(tokenek(d, tema));
  return {
    d, tema, mod, t,
    osztaly: `tema-${tema}`,
    c(n) { if (!(n in t)) throw new Error(`ismeretlen token: ${n}`); return mod === 'tok' ? `var(--${n})` : t[n]; },
    f(r) { if (!(r in d.stack)) throw new Error(`ismeretlen betű-szerep: ${r}`); return mod === 'tok' ? `var(--${r})` : d.stack[r]; },
    r() { return mod === 'tok' ? 'var(--r)' : `${d.r}px`; },
    rs() { return mod === 'tok' ? 'var(--rs)' : `${d.rs}px`; },
    sh() { return mod === 'tok' ? 'var(--shadow)' : d.arnyek[tema]; },
  };
}

function betu(x, s, px) {
  const meret = px != null ? px : s.size;
  if (meret == null) throw new Error('betu(): nincs méret');
  return `font-family:${x.f(s.fam)};font-size:${meret}px;font-weight:${s.suly};` +
    (s.kz && s.kz !== '0' ? `letter-spacing:${s.kz};` : '') + (s.tt ? `text-transform:${s.tt};` : '') +
    (s.dolt ? 'font-style:italic;' : '') + (s.nyujt ? `font-stretch:${s.nyujt};` : '');
}
const cimkeBetu = (x, szin) => `${betu(x, { fam: x.d.cimke.fam, suly: x.d.cimke.suly, kz: x.d.cimke.kz, tt: 'uppercase' }, 11)}color:${szin};`;

// ── SVG-darabok ─────────────────────────────────────────────────────────────────
function jelSvg(x, px, o = {}) {
  const sz = { fo: x.c('teal'), tinta: x.c('text'), ...(o.szin || {}) };
  return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" role="img" aria-label="${x.d.jelNev}" style="flex:none;display:block">${x.d.jel(sz, o)}</svg>`;
}

function ikonSvg(id, d, szin, px) {
  const ik = IKONOK.find(i => i.id === id);
  if (!ik) throw new Error(`nincs ilyen ikon: ${id}`);
  const st = d.ikon;
  return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" aria-hidden="true" style="flex:none;display:block"><g fill="none" ${festek({ stroke: szin })} stroke-width="${st.w}" stroke-linecap="${st.cap}" stroke-linejoin="${st.join}">${ik.vonal.map(u => `<path d="${u}"></path>`).join('')}</g></svg>`;
}

function appIkonKep(d, px) {
  return `<div style="width:${px}px;height:${px}px;border-radius:${Math.round(px * 0.2237)}px;overflow:hidden;flex:none;box-shadow:0 1px 2px rgba(0,0,0,0.14)"><svg width="${px}" height="${px}" viewBox="0 0 1024 1024" aria-label="App-ikon" role="img" style="display:block">${d.appIkon()}</svg></div>`;
}

function logo(x, jelPx, szoPx) {
  const s = x.d.szo;
  const reszek = s.reszek.map(([sz, tok]) => `<span style="color:${x.c(tok)}">${sz.replace(/ /g, ' ')}</span>`).join('');
  return `<span style="display:inline-flex;align-items:center;gap:${Math.round(jelPx * 0.3)}px;line-height:1">${jelSvg(x, jelPx)}<span style="${betu(x, s, szoPx)}white-space:nowrap">${reszek}</span></span>`;
}

// ── Minta: a dashboard reggeli kártyája ──────────────────────────────────────────
function kartyaReggel(x) {
  const d = x.d, M = MINTA;
  const fg = x.c('text'), halvany = x.c('text3'), masod = x.c('text2');
  const hatter = x.c('s1'), keret = `${d.vonal || 0.5}px solid ${x.c('border')}`;

  const m = 96, r = m / 2 - 6, K = 2 * Math.PI * r;
  const hos = `<div style="display:flex;align-items:center;gap:18px;margin-bottom:18px">
<div style="position:relative;width:${m}px;height:${m}px;flex:none"><svg width="${m}" height="${m}" viewBox="0 0 ${m} ${m}" aria-hidden="true" style="display:block"><circle cx="${m / 2}" cy="${m / 2}" r="${r}" fill="none" ${festek({ stroke: x.c('track2') })} stroke-width="7"></circle><circle cx="${m / 2}" cy="${m / 2}" r="${r}" fill="none" ${festek({ stroke: x.c('teal') })} stroke-width="7" stroke-linecap="round" stroke-dasharray="${(K * M.readiness / 100).toFixed(1)} ${K.toFixed(1)}" transform="rotate(-90 ${m / 2} ${m / 2})"></circle></svg><div style="position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;font-family:${x.f('display')};font-weight:300;font-size:34px;letter-spacing:-0.02em">${M.readiness}</div></div>
<div style="min-width:0"><div style="font-family:${x.f('display')};font-size:22px;font-weight:600">${M.szint}</div><div style="font-size:15px;font-style:italic;color:${masod};margin-top:4px;line-height:1.35">${M.tanacs}</div></div>
</div>`;

  const pillerek = [['alvas', 'Alvás', M.alvas, 'ó'], ['akku', 'Akku', String(M.akku), ''], ['pulzus', 'Pulzus', String(M.pulzus), '']];
  const vonalas = d.piller === 'vonal';   // hajszálvonallal elválasztott oszlopok, nem doboz a dobozban
  const piller = ([ik, nev, ert, egys], i) => {
    const bg = vonalas ? 'transparent' : x.c('s2');
    const belso = vonalas ? `${i ? `border-left:1px solid ${x.c('border')};` : ''}padding:2px 0 2px ${i ? 12 : 0}px;` : 'padding:10px 12px;';
    return `<div style="background:${bg};border-radius:${vonalas ? '0' : x.rs()};${belso}min-width:0">
<div style="display:flex;align-items:center;gap:6px;${cimkeBetu(x, halvany)}">${ikonSvg(ik, d, d.ikonCimkeszin ? halvany : x.c('teal'), 16)}<span>${nev}</span></div>
<div style="${betu(x, { fam: d.szam.fam, suly: d.szam.suly, dolt: d.szam.dolt }, 26)}color:${fg};margin-top:6px;line-height:1">${ert}${egys ? `<span style="font-size:13px;color:${halvany};margin-left:3px;font-style:normal">${egys}</span>` : ''}</div>
</div>`;
  };

  const H = 52, oszlopSzel = 16;
  const oszlopok = M.alvasHet.map((v, i, t) => {
    const ma = i === t.length - 1;
    const szin = ma ? x.c('teal') : x.c('text3');
    return `<div style="justify-self:center;width:${oszlopSzel}px;height:${Math.round(v / 100 * H)}px;background:${szin};border-radius:${d.sav.r ? '3px 3px 0 0' : '0'}"></div>`;
  }).join('');
  const napnevek = M.napok.map((n, i, t) => `<div style="text-align:center;font-family:${x.f(d.cimke.fam)};font-size:11px;color:${i === t.length - 1 ? fg : halvany};font-weight:${i === t.length - 1 ? 700 : 400}">${n}</div>`).join('');

  return `<div class="${x.osztaly}" style="width:400px;box-sizing:border-box;background:${hatter};border:${keret};border-radius:${x.r()};padding:20px;color:${fg};font-family:${x.f('sans')};box-shadow:${x.sh()}">
<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:16px"><span style="${cimkeBetu(x, halvany)}">Ma · ${M.nap}</span><span style="font-size:12px;color:${halvany}">frissítve ${M.frissitve}</span></div>
${hos}
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${vonalas ? 0 : 8}px;margin-bottom:18px">${pillerek.map(piller).join('')}</div>
<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px"><span style="${cimkeBetu(x, halvany)}">Alvás · 7 nap</span><span style="font-size:12px;color:${halvany}">pontszám</span></div>
<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;align-items:end;height:${H}px">${oszlopok}</div>
<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin-top:6px">${napnevek}</div>
</div>`;
}

// ── Minta: a Kamra-lap teteje 375 px-en ──────────────────────────────────────────
function kamra375(x) {
  const d = x.d, M = MINTA;
  const kartya = `background:${x.c('s1')};border:${d.vonal ? `${d.vonal}px solid ${x.c('border')}` : 'none'};border-radius:${x.r()};box-shadow:${x.sh()};`;
  const cimHtml = `Kam<span style="color:${x.c('teal')}">ra</span>`;
  const nevRovid = d.szo.reszek.map(r => r[0]).join('');
  const fej = `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
<h1 style="margin:0;${betu(x, d.cim)}line-height:1;color:${x.c('text')}">${cimHtml}</h1>
<a href="#" style="display:inline-flex;align-items:center;gap:6px;min-height:44px;box-sizing:border-box;padding:0 12px;border-radius:${x.rs()};border:${d.vonal || 0.5}px solid ${x.c('border2')};color:${x.c('text2')};text-decoration:none;${betu(x, { fam: 'm', suly: 500, kz: '0', tt: d.szo.tt }, 11)}white-space:nowrap">←${jelSvg(x, 14)}${nevRovid}</a>
</div>`;
  const szakasz = cim => `<div style="display:flex;align-items:center;gap:10px;margin:22px 0 10px"><span style="${betu(x, d.szakasz)}color:${x.c(d.szakasz.szin)};white-space:nowrap">${cim}</span>${d.vonal ? `<span style="flex:1;height:${d.vonal}px;background:${x.c('border')}"></span>` : ''}</div>`;
  const gomb = (felirat, fo, ik, teli) => {
    const g = d.gomb;
    const keret = fo ? 'none' : g.keret ? `${g.keret}px solid ${x.c('border2')}` : 'none';
    const szin = fo ? x.c('on-teal') : x.c('text');
    return `<button type="button" style="min-height:44px;${teli ? 'width:100%;' : ''}box-sizing:border-box;padding:0 14px;border-radius:${x.rs()};border:${keret};background:${fo ? x.c('teal') : x.c('s2')};color:${szin};${betu(x, g)}display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;white-space:nowrap">${ik ? ikonSvg(ik, d, szin, 18) : ''}${felirat}</button>`;
  };
  const vonalkod = `<div style="${kartya}padding:14px">
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">${gomb('Szkennelés', true, 'vonalkod', true)}${gomb('Kézi felvitel', false, null, true)}${gomb('Bevásárlás', false, null, true)}</div>
<div style="display:flex;gap:8px;margin-top:10px"><input type="text" inputmode="numeric" placeholder="vonalkód kézzel" aria-label="Vonalkód kézzel" style="flex:1;min-width:0;min-height:44px;box-sizing:border-box;padding:0 12px;border-radius:${x.rs()};border:${d.gomb.keret || 1}px solid ${x.c('border2')};background:${x.c('bg')};color:${x.c('text3')};font-family:${x.f('m')};font-size:16px">${gomb('Keresés')}</div>
</div>`;
  const lejar = `<div style="${kartya}padding:0 14px">${M.lejar.map(([nev, mikor, szin], i, t) => `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:48px;${i < t.length - 1 ? `border-bottom:${d.vonal || 0.5}px solid ${x.c('border')};` : ''}"><span style="font-size:15px;font-weight:500;color:${x.c('text')}">${nev}</span><span style="font-family:${x.f('m')};font-size:12px;color:${x.c(szin)};white-space:nowrap">${mikor}</span></div>`).join('')}</div>`;
  const mai = `<div style="${kartya}padding:12px 14px 6px">${M.makro.map(([nev, ert, cel, egys, pct]) => `<div style="padding:4px 0 10px">
<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:6px"><span style="font-size:14px;color:${x.c('text2')}">${nev}</span><span style="font-family:${x.f(d.szam.fam)};font-size:14px;${d.szam.dolt ? 'font-style:italic;' : ''}white-space:nowrap"><span style="color:${x.c('text')};font-weight:600">${ert}</span><span style="color:${x.c('text3')}"> / ${cel} ${egys}</span></span></div>
<div style="height:${d.sav.h}px;border-radius:${d.sav.r}px;background:${x.c('s3')};overflow:hidden"><div style="width:${pct}%;height:100%;background:${x.c('teal')};border-radius:${d.sav.r}px"></div></div>
</div>`).join('')}</div>`;
  return `<div class="${x.osztaly}" style="width:375px;box-sizing:border-box;background:${x.c('bg')};color:${x.c('text')};font-family:${x.f('sans')};padding:14px 16px 22px">
${fej}${szakasz('Vonalkód')}${vonalkod}${szakasz('Hamarosan lejár')}${lejar}${szakasz('Mai nap')}${mai}
</div>`;
}

// ── Minta: iPhone-widget (Scriptable) és a 7:15-ös értesítés ────────────────────────
function widget(d, allapot) {
  const W = allapot === 'jo' ? MINTA : MINTA.piheno;
  const [c1, c2, fg] = d.nap[allapot];
  const wb = d.widgetBetu, dolt = wb.dolt ? 'font-style:italic;' : '';
  const sor = (ik, szoveg) => `<div style="display:flex;align-items:center;gap:7px;font-size:14px;font-weight:600;line-height:1">${ikonSvg(ik, d, fg, 15)}<span>${szoveg}</span></div>`;
  const H = 22;
  const oszlop = (v, i, t) => `<div style="height:${Math.round(v / 100 * H)}px;background:${fg};opacity:${i === t.length - 1 ? 1 : 0.55};border-radius:${d.sav.r ? '2px' : '0'}"></div>`;
  return `<div style="width:338px;height:158px;box-sizing:border-box;border-radius:22px;background:linear-gradient(160deg,${c1},${c2});color:${fg};font-family:${wb.stack};padding:15px 16px;display:flex;gap:12px;overflow:hidden">
<div style="flex:1;min-width:0;display:flex;flex-direction:column"><div style="font-size:13px;font-weight:600">Ma · ${MINTA.nap}</div><div style="font-size:46px;font-weight:${wb.szamSuly};${dolt}line-height:1;margin-top:5px;letter-spacing:-0.02em">${W.readiness}</div><div style="font-size:17px;font-weight:700;margin-top:5px;${dolt}">${W.szint}</div><div style="font-size:13px;margin-top:2px;line-height:1.25">${W.tanacs}</div></div>
<div style="width:104px;flex:none;display:flex;flex-direction:column;gap:8px;padding-top:2px">${sor('alvas', `${W.alvas} ó`)}${sor('akku', String(W.akku))}${sor('teendo', `${MINTA.teendo} teendő`)}<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;align-items:end;height:${H}px;margin-top:auto">${W.alvasHet.map(oszlop).join('')}</div></div>
</div>`;
}

function ertesites(d) {
  const e = d.ertesites;
  return `<div style="width:360px;box-sizing:border-box;padding:16px;border-radius:24px;background:linear-gradient(160deg,#5b6472,#2f3540)">
<div style="background:rgba(246,246,248,0.96);border-radius:20px;padding:12px 14px;display:flex;gap:10px;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text',system-ui,sans-serif;color:#000000">
<div style="width:38px;height:38px;border-radius:9px;background:#8e8e93;flex:none" aria-hidden="true"></div>
<div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><span style="font-size:15px;font-weight:600;line-height:1.25">${e.cim}</span><span style="font-size:13px;color:#636366;flex:none">most</span></div><div style="font-size:15px;line-height:1.3;color:#1c1c1e;margin-top:2px">${e.torzs}<br>${e.kamra}</div></div>
</div>
</div>`;
}

// ── Arculati lap ───────────────────────────────────────────────────────────────
const SZEREPEK = [
  ['bg', 'Háttér', 'felulet'], ['s1', 'Kártya', 'felulet'], ['s2', 'Gomb, mező', 'felulet'], ['s3', 'Sáv alja, kiemelt sor', 'felulet'],
  ['text', 'Szöveg', 'szoveg'], ['text2', 'Másodlagos szöveg', 'szoveg'], ['text3', 'Halvány szöveg, címke', 'szoveg'],
  ['teal', 'Fő szín · jó', 'szoveg'], ['amber', 'Figyelmeztetés', 'szoveg'], ['red', 'Rossz · hiba', 'szoveg'],
  ['blue', 'Kategória 1', 'szoveg'], ['violet', 'Kategória 2', 'szoveg'], ['sky', 'Kategória 3', 'szoveg'],
  ['on-teal', 'Szöveg a fő színen', 'teal'],
];
const NAPOK = [['jo', 'Jó nap'], ['kozepes', 'Közepes'], ['piheno', 'Pihenős'], ['ismeretlen', 'Nincs adat'], ['este', 'Este']];

function meres(t, tok, fajta) {
  if (fajta === 'szoveg') return Math.min(...['bg', 's1', 's2'].map(h => arany(t[tok], t[h])));
  if (fajta === 'teal') return arany(t['on-teal'], t.teal);
  return arany(t.text3, t[tok]);       // felület: a leghalványabb szöveg rajta
}

function lapArculat(d, mod) {
  const xv = X(d, 'vilagos', mod), xs = X(d, 'sotet', mod);
  const panel = (xx, belso, extra = '') => `<div class="${xx.osztaly}" style="background:${xx.c('bg')};color:${xx.c('text')};border-radius:${xx.r()};padding:24px;${extra}">${belso}</div>`;
  const vilKeret = `border:1px solid ${xv.c('border')}`;
  const fejezet = (cim, alcim) => `<div style="margin:0 0 14px"><h2 style="margin:0;${betu(xv, d.cim, 22)}color:${xv.c('text')};line-height:1.1">${cim}</h2>${alcim ? `<div style="font-size:14px;color:${xv.c('text2')};margin-top:6px">${alcim}</div>` : ''}</div>`;

  const fej = `<div style="display:flex;align-items:center;gap:22px;margin-bottom:40px">${appIkonKep(d, 96)}<div style="min-width:0"><div style="${cimkeBetu(xv, xv.c('text3'))}">Health Centre arculat · ${DATUM}</div><h1 style="margin:8px 0 0;${betu(xv, d.cim, 44)}color:${xv.c('text')};line-height:1.05">${d.nev}</h1><div style="font-size:17px;color:${xv.c('text2')};margin-top:10px">${d.egyMondat}</div></div></div>`;

  const logoPanel = (xx, felirat) => panel(xx, `<div style="${cimkeBetu(xx, xx.c('text3'))}">${felirat}</div><div style="display:flex;align-items:center;justify-content:center;min-height:150px">${logo(xx, 44, 32)}</div>`, xx.tema === 'vilagos' ? vilKeret : '');
  const logok = `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin-bottom:20px">${logoPanel(xv, 'Világos háttéren · logo.svg')}${logoPanel(xs, 'Sötét háttéren · logo-sotet.svg')}</div>`;

  const meretek = [64, 32, 16].map(m => `<div style="display:flex;flex-direction:column;align-items:center;gap:8px">${jelSvg(xv, m)}<span style="font-family:${xv.f('m')};font-size:11px;color:${xv.c('text3')}">${m} px</span></div>`).join('');
  const favi = px => `<div style="display:flex;flex-direction:column;align-items:center;gap:8px"><svg width="${px}" height="${px}" viewBox="0 0 32 32" role="img" aria-label="Favicon" style="display:block">${d.favicon()}</svg><span style="font-family:${xs.f('m')};font-size:11px;color:${xs.c('text3')}">${px} px</span></div>`;
  const jelek = `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin-bottom:40px">
${panel(xv, `<div style="${cimkeBetu(xv, xv.c('text3'))}">Jel · ${d.jelNev}</div><div style="font-size:14px;color:${xv.c('text2')};margin:6px 0 18px">${d.jelLeiras}</div><div style="display:flex;gap:28px;align-items:flex-end">${meretek}</div>`, vilKeret)}
${panel(xs, `<div style="${cimkeBetu(xs, xs.c('text3'))}">App-ikon (app-ikon.svg) és favicon (favicon.svg)</div><div style="display:flex;align-items:flex-end;gap:24px;margin-top:18px">${appIkonKep(d, 120)}${appIkonKep(d, 60)}${favi(32)}${favi(16)}</div><div style="font-size:12px;color:${xs.c('text2')};margin-top:14px">Az app-ikon teljes négyzet; a sarkát az iOS kerekíti.</div>`)}
</div>`;

  // Valódi <table>: a vonalakat és az utolsó sort a TABLA_CSS rajzolja (a lap <style>-jában).
  const palTabla = xx => {
    const t = xx.t;
    const fejCella = (szoveg, szel, jobbra) => `<th scope="col" style="width:${szel}%;${jobbra ? 'text-align:right' : ''}"><span style="${cimkeBetu(xx, xx.c('text3'))}">${szoveg}</span></th>`;
    const sorok = SZEREPEK.map(([tok, szerep, fajta]) => {
      const m = meres(t, tok, fajta), ok = m >= 4.5;
      return `<tr><th scope="row"><div style="display:flex;align-items:center;gap:10px"><span style="flex:none;width:26px;height:26px;border-radius:6px;background:${t[tok]};box-shadow:inset 0 0 0 1px ${xx.c('border2')}"></span><span style="min-width:0;font-size:12px;line-height:1.3"><span style="font-family:${xx.f('m')};color:${xx.c('text')}">--${tok}</span><br><span style="color:${xx.c('text2')}">${szerep}</span></span></div></th>` +
        `<td><span style="font-family:${xx.f('m')};font-size:12px;color:${xx.c('text2')}">${t[tok]}</span></td>` +
        `<td style="text-align:right"><span style="font-family:${xx.f('m')};font-size:12px;color:${ok ? xx.c('text') : xx.c('red')};white-space:nowrap">${szam(m)}:1 ${ok ? 'AA' : 'kevés'}</span></td></tr>`;
    }).join('');
    const tabla = `<table class="hc-tabla" style="width:100%;color:${xx.c('text')}"><thead><tr>${fejCella('Token · szerep', 56)}${fejCella('Hex', 20)}${fejCella('Kontraszt', 24, true)}</tr></thead><tbody>${sorok}</tbody></table>`;
    return panel(xx, `<div style="${cimkeBetu(xx, xx.c('text3'))}">${xx.tema === 'sotet' ? 'Sötét mód · éjszaka' : 'Világos mód · nappal'}</div><div style="font-size:12px;color:${xx.c('text2')};margin:6px 0 6px;line-height:1.4">Szövegszínnél a leggyengébb a bg, s1, s2 felületen; felületnél a halvány szöveg rajta; a fő színnél a rajta álló szöveg. WCAG AA: legalább 4,5:1.</div>${tabla}`, xx.tema === 'vilagos' ? vilKeret : '');
  };
  const szinek = `${fejezet('Színek', d.szinElv || 'A token-nevek a mostaniak (--teal = fő szín), így a lapok és a palettateszt változtatás nélkül olvassák.')}<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin-bottom:40px">${palTabla(xs)}${palTabla(xv)}</div>`;

  const betuk = d.csaladok.map(cs => `<div style="padding:16px 0;border-bottom:1px solid ${xv.c('border')}">
<div style="${cimkeBetu(xv, xv.c('text3'))}">${cs.szerep}</div>
<div style="font-family:${xv.f(cs.stack)};font-size:30px;font-weight:${cs.suly};${cs.extra ? cs.extra + ';' : ''}margin:8px 0 6px;color:${xv.c('text')}">${cs.csalad}</div>
<div style="font-family:${xv.f(cs.stack)};font-size:17px;color:${xv.c('text2')};${cs.extra ? cs.extra + ';' : ''}">Árvíztűrő tükörfúrógép · 0123456789</div>
<div style="font-size:12px;color:${xv.c('text3')};margin-top:8px">${OFL} · ${cs.tervezo} · Google Fonts</div>
</div>`).join('');
  const skala = d.skala.slice().reverse().map((s, i, t) => `<div style="display:grid;grid-template-columns:110px minmax(0,1fr);gap:14px;align-items:baseline;padding:8px 0;border-bottom:1px solid ${xv.c('border')}">
<div style="font-family:${xv.f('m')};font-size:11px;color:${xv.c('text3')};line-height:1.35">--fs-${t.length - i} · ${s.px} px<br>${s.szerep}</div>
<div style="font-family:${xv.f(s.fam)};font-size:${s.px}px;font-weight:${s.suly};line-height:1.1;${s.extra ? s.extra + ';' : ''}white-space:nowrap;overflow:hidden;color:${xv.c('text')}">${s.minta}</div>
</div>`).join('');
  const tipo = `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:40px;margin-bottom:40px"><div style="min-width:0">${fejezet('Betűk', 'Mindkettő szabad licencű, a Google Fonts-ról töltődik, mint ma.')}${betuk}</div><div style="min-width:0">${fejezet('Típusskála', 'A legkisebb méret 11 px; a számok táblázatos számjegyekkel.')}${skala}</div></div>`;

  const ikonok = panel(xv, `<div style="${cimkeBetu(xv, xv.c('text3'))}">Ikonok · ${d.ikon.leiras}</div>
<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:18px 8px;margin-top:18px">${IKONOK.map(ik => `<div style="display:flex;flex-direction:column;align-items:center;gap:8px">${ikonSvg(ik.id, d, xv.c('text'), 28)}<span style="font-size:12px;color:${xv.c('text2')}">${ik.nev}</span></div>`).join('')}</div>
<div style="display:flex;gap:14px;margin-top:20px;align-items:center">${['alvas', 'akku', 'teendo'].map(id => ikonSvg(id, d, xv.c('teal'), 20)).join('')}<span style="font-size:12px;color:${xv.c('text2')}">24-es rács; a szín a szövegé vagy a fő színé (ikonok.svg)</span></div>`, vilKeret);
  const napszinek = panel(xs, `<div style="${cimkeBetu(xs, xs.c('text3'))}">Widget-színek · a nap állapota</div>
<div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-top:16px">${NAPOK.map(([k, nev]) => { const [c1, c2, fg] = d.nap[k]; const m = Math.min(arany(fg, c1), arany(fg, c2)); return `<div style="min-width:0"><div style="height:64px;border-radius:${Math.min(d.r, 12)}px;background:linear-gradient(160deg,${c1},${c2});color:${fg};display:flex;align-items:flex-end;padding:8px;box-sizing:border-box;font-family:${d.widgetBetu.stack};font-size:13px;font-weight:700">${nev}</div><div style="font-family:${xs.f('m')};font-size:11px;color:${xs.c('text2')};margin-top:6px;line-height:1.4">${c1}<br>${szam(m)}:1</div></div>`; }).join('')}</div>
<div style="font-size:12px;color:${xs.c('text2')};margin-top:14px;line-height:1.4">A widget betűje ${d.widgetBetu.nev}: a Scriptable csak iOS-betűt tud, ez áll a legközelebb.</div>`);

  return `<div class="${xv.osztaly}" style="width:1200px;box-sizing:border-box;padding:56px;background:${xv.c('bg')};color:${xv.c('text')};font-family:${xv.f('sans')}">
${fej}
${fejezet('Logó')}${logok}
${jelek}
${szinek}
${tipo}
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px">${ikonok}${napszinek}</div>
</div>`;
}

// ── Minta-képernyők lapja ─────────────────────────────────────────────────────
function lapMintak(d, mod) {
  const xs = X(d, 'sotet', mod), xv = X(d, 'vilagos', mod);
  const felirat = t => `<div style="font-family:system-ui,-apple-system,sans-serif;font-size:13px;font-weight:600;color:#3a3a37;margin:0 0 10px">${t}</div>`;
  const kepernyo = xx => `<div style="border-radius:28px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.12),0 12px 32px rgba(0,0,0,0.1)">${kamra375(xx)}</div>`;
  const dashHatter = xx => `<div class="${xx.osztaly}" style="background:${xx.c('bg')};padding:20px;border-radius:16px">${kartyaReggel(xx)}</div>`;
  return `<div style="width:1760px;box-sizing:border-box;padding:40px;background:#e7e7e3;display:flex;gap:40px;align-items:flex-start">
<div style="width:375px;flex:none">${felirat('Kamra-lap teteje · 375 px · sötét')}${kepernyo(xs)}</div>
<div style="width:375px;flex:none">${felirat('Kamra-lap teteje · 375 px · világos')}${kepernyo(xv)}</div>
<div style="width:440px;flex:none">${felirat('Dashboard · reggeli kártya · sötét')}${dashHatter(xs)}<div style="height:28px"></div>${felirat('Dashboard · reggeli kártya · világos')}${dashHatter(xv)}</div>
<div style="width:360px;flex:none">${felirat('iPhone-widget · jó nap')}${widget(d, 'jo')}<div style="height:24px"></div>${felirat('iPhone-widget · pihenős nap')}${widget(d, 'piheno')}<div style="height:24px"></div>${felirat('Reggeli értesítés · 7:15')}${ertesites(d)}<div style="font-family:system-ui,-apple-system,sans-serif;font-size:12px;line-height:1.45;color:#3a3a37;margin-top:12px">Az értesítés a Scriptable nevében érkezik, az ikonja is az övé; az arculat a szövegben és a widgetben látszik.</div></div>
</div>`;
}

// ── Használati útmutató ─────────────────────────────────────────────────────────
const SOTET = '#141413', KOZEP = '#3a3a37', HALV = '#5b5b57', VONAL = 'rgba(20,20,19,0.14)';
const RENDSZER = "system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif";
const MONO = 'ui-monospace,SFMono-Regular,Menlo,monospace';

function utmutato() {
  const A = IRANYOK[0], xa = X(A, 'vilagos', 'lit');
  const h2 = t => `<h2 style="font:700 24px/1.2 ${RENDSZER};color:${SOTET};margin:0 0 16px">${t}</h2>`;
  const h3 = t => `<h3 style="font:700 17px/1.3 ${RENDSZER};color:${SOTET};margin:0 0 10px">${t}</h3>`;
  const lista = tt => `<ul style="margin:0;padding-left:20px;font:15px/1.5 ${RENDSZER};color:${KOZEP}">${tt.map(t => `<li style="margin:0 0 8px">${t}</li>`).join('')}</ul>`;
  const doboz = (html, extra = '') => `<div style="background:#ffffff;box-shadow:inset 0 0 0 1px ${VONAL};border-radius:14px;padding:24px;min-width:0;${extra}">${html}</div>`;

  const szabadTer = doboz(`${h3('Szabad tér és legkisebb méret')}
<div style="display:flex;justify-content:center;padding:18px 0 8px"><div style="position:relative;padding:24px;outline:1px dashed #b42318"><div style="outline:1px solid rgba(180,35,24,0.35)">${logo(xa, 48, 34)}</div><span style="position:absolute;top:4px;left:50%;transform:translateX(-50%);font:12px ${RENDSZER};color:#b42318;white-space:nowrap">½ jelnyi szabad tér körben</span></div></div>
<div style="display:flex;gap:36px;align-items:flex-end;justify-content:center;margin-top:18px"><div style="text-align:center">${logo(xa, 24, 17)}<div style="font:12px ${RENDSZER};color:${HALV};margin-top:8px">teljes logó: legalább 24 px magas</div></div><div style="text-align:center"><div style="display:flex;justify-content:center">${jelSvg(xa, 16)}</div><div style="font:12px ${RENDSZER};color:${HALV};margin-top:8px">csak a jel: legalább 16 px</div></div></div>
${lista(['A szabad tér a jel magasságának a fele, minden oldalon.', 'Kisebb helyen (fejléc, favicon, értesítés) csak a jel menjen.', 'Világos háttéren a logo.svg, sötéten a logo-sotet.svg.'])}`);

  const ne = (cim, stilus, hatter = '#ffffff') => `<div style="min-width:0"><div style="height:110px;border-radius:10px;box-shadow:inset 0 0 0 1px ${VONAL};background:${hatter};display:flex;align-items:center;justify-content:center;overflow:hidden"><div style="${stilus}">${logo(xa, 26, 19)}</div></div><div style="font:600 13px/1.35 ${RENDSZER};color:#b42318;margin-top:8px">Ne: ${cim}</div></div>`;
  const mitNe = doboz(`${h3('Mit ne')}<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px">
${ne('nyújtsd vagy nyomd össze', 'transform:scaleX(1.45)')}${ne('színezd át', 'filter:hue-rotate(150deg) saturate(1.6)')}${ne('forgasd el', 'transform:rotate(-14deg)')}
${ne('tegyél rá árnyékot, keretet', 'filter:drop-shadow(3px 3px 0 rgba(0,0,0,0.45))')}${ne('tedd zajos háttérre', '', 'repeating-linear-gradient(45deg,#cfe9df 0 9px,#8fd1b9 9px 18px)')}${ne('írd át a nevet vagy a betűt', 'font-family:Georgia,serif')}
</div>`);

  const SOROK = [
    ['bg', 'Háttér', 'Az oldal alapja.'], ['s1', 'Kártya', 'Kártyák, listák alapja.'], ['s2', 'Gomb, mező', 'Másodlagos gomb, beviteli mező, kis csempe.'], ['s3', 'Sáv alja', 'Haladásjelző alja, kiemelt sor.'],
    ['text', 'Szöveg', 'Minden fő szöveg és szám.'], ['text2', 'Másodlagos szöveg', 'Leírás, tanács, mértékegység.'], ['text3', 'Halvány szöveg', 'Címke, időbélyeg, forrás. Legalább 11 px.'],
    ['teal', 'Fő szín · jó', 'Fő gomb, jó érték, a mai nap kiemelése. Egy képernyőn csak kevés.'], ['amber', 'Figyelmeztetés', 'Közel a határhoz, hamarosan lejár, hiányos adat.'],
    ['red', 'Rossz · hiba', 'Túllépés, lejárt, sikertelen mentés. Soha nem díszítés.'], ['blue', 'Kategória 1', 'Naptár- és edzéstípus. Soha nem állapot.'], ['violet', 'Kategória 2', 'Mint fent.'], ['sky', 'Kategória 3', 'Mint fent.'],
  ];
  const minta = c => `<span style="width:22px;height:22px;border-radius:5px;background:${c};box-shadow:inset 0 0 0 1px rgba(0,0,0,0.16);flex:none"></span>`;
  const fejBetu = `font:600 12px/1.3 ${RENDSZER};color:${HALV}`;
  const tabla = doboz(`${h3('Mikor melyik szín')}
<table class="hc-tabla" style="width:100%;color:${SOTET}"><thead><tr><th scope="col" style="width:22%"><span style="${fejBetu}">Szerep</span></th><th scope="col" style="width:48%"><span style="${fejBetu}">Mire</span></th>${IRANYOK.map(d => `<th scope="col" style="width:30%"><span style="${fejBetu}">${d.betu} · ${d.nev}<br><span style="font-weight:400">sötét · világos</span></span></th>`).join('')}</tr></thead><tbody>
${SOROK.map(([tok, nev, mire]) => `<tr><th scope="row"><div style="font:600 14px/1.25 ${RENDSZER};color:${SOTET}">${nev}</div><div style="font:12px ${MONO};color:${HALV}">--${tok}</div></th><td><div style="font:14px/1.4 ${RENDSZER};color:${KOZEP}">${mire}</div></td>${IRANYOK.map(d => `<td><div style="display:flex;align-items:center;gap:6px">${minta(d.pal.sotet[tok])}${minta(d.pal.vilagos[tok])}<span style="font:11px ${MONO};color:${HALV}">${d.pal.vilagos[tok]}</span></div></td>`).join('')}</tr>`).join('\n')}
</tbody></table>
<div style="font:14px/1.5 ${RENDSZER};color:${KOZEP};margin-top:14px">Minden szövegszín legalább 4,5:1 a háttéren, a kártyán és a gombon, mindkét módban (WCAG AA); mérés: node arculat/kontraszt.js. A fő szín tokenje --teal (új kódban --accent is jó), így a mostani kód és teszt változatlanul olvassa.</div>`);

  const betuSzabaly = doboz(`${h3('Betű és szám')}${lista([
    'Két betűcsalád, más nem kell: Plus Jakarta Sans és DM Mono. Mindkettő SIL Open Font License 1.1 alatt van: szabadon használható és beágyazható.',
    'Legkisebb méret 11 px (címke, időbélyeg); alapszöveg 15–16 px; beviteli mező 16 px, különben az iPhone ránagyít.',
    'Számok táblázatos számjegyekkel (font-variant-numeric: tabular-nums), hogy ne ugráljanak.',
    'Magyarul: tizedesvessző (7,4 ó), ezres tagolás szóközzel (1 180 kcal), idő 07:02.',
    'Hiányzó adat: „nincs adat”, szűk helyen „–”. Soha nem 0.',
  ])}`);
  const ikonSzabaly = doboz(`${h3('Ikonok')}${lista([
    '24-es rács, 1,75-ös vonal, kerek vég és sarok.',
    'Szín: a szöveg színe, kiemelésnél a fő szín (currentColor).',
    'Az indexen minden felületi jelzés ilyen ikon: szakaszcím, címke, gomb, figyelmeztetés, napi terv. A brief csempéin is. A widgetben az SF Symbols megfelelője marad.',
    'Legkisebb méret 16 px; ami megnyomható, annak legalább 44 × 44 px a felülete.',
  ])}`);
  const feluletSzabaly = doboz(`${h3('Felület és forma')}${lista([
    'Egy kiemelő szín van, a zöld. Egy képernyőn egy fő gomb; zöld még a jó érték, más semmi.',
    'Kártya: egy sarokív (14 px) és egy hajszálvonal. Gombon és mezőn egy kisebb ív (10 px).',
    'Két gombforma: teli zöld a fő lépésnek, vonalas minden másnak.',
    'Doboz a dobozban nincs: a kártyán belül hajszálvonal választ el.',
    'Nincs színátmenet, ragyogás, üveghatás, és nincs három egyforma doboz ikonnal.',
    'A mennyiséget rajzold, ne írd körül: sáv, oszlop, pötty.',
  ])}`);
  const PAROK = [
    ['78 · jó nap. Alvás 7,4 óra. Mehet a kemény edzés.', 'Szuper vagy, ma minden menni fog!'],
    ['41 · pihenő. Alvás 5,9 óra. Séta, korán ágyba. Holnap újra.', 'Ma nem a te napod.'],
    ['Alvás: nincs adat. Az óra éjjel nem töltött fel.', 'Alvás: 0 óra'],
  ];
  const parFej = szoveg => `<th scope="col" style="width:50%"><span style="${fejBetu}">${szoveg}</span></th>`;
  const hangSzabaly = doboz(`${h3('Hangnem')}${lista([
    'Tegező, rövid, magyar. Előbb a szám, utána egy mondat. Mondatonként egy gondolat.',
    'Tény, nem dicséret: nincs felkiáltójel, nincs „szuper”.',
    'Mérés, nem találgatás: a szám mellett ott a forrás és az idő. Ami nincs mérve, arra „nincs adat”.',
    'A rossz napot is kimondja, és megmondja a következő lépést.',
    'Gondolatjel helyett pont, vessző vagy kettőspont. Humor ritkán, szárazon, és csak jó napon.',
  ])}
<table class="hc-tabla" style="width:100%;color:${SOTET};margin-top:14px"><thead><tr>${parFej('Így')}${parFej('Nem így')}</tr></thead><tbody>
${PAROK.map(([igy, nem]) => `<tr><th scope="row"><div style="font:15px/1.4 ${RENDSZER};color:${SOTET}">${igy}</div></th><td><div style="font:15px/1.4 ${RENDSZER};color:#b42318">${nem}</div></td></tr>`).join('')}
</tbody></table>`);
  const bevezetes = doboz(`${h3('Hol él az arculat')}${lista([
    'Színek: a három lap (index, kamra, brief) :root-ja és a két theme-color meta a tokens.css értékeit hordozza. A tests/page_checks.js őrzi.',
    'Jel: az index fejlécében és a Kamra vissza-linkjében. Ikonok: az index minden felületi jelzésén és a brief csempéin.',
    'App-ikon: a PNG-k (180, 192, 512) az app-ikon.svg-ből készültek; a favicon.svg a gyökérben van.',
    'Widget: a widget/egeszseg.js háttérszínei a --nap-*-1 tokenek, színátmenet nélkül. A tests/widget_checks.js őrzi.',
  ])}`);
  const marad = doboz(`${h3('Ami nem változik')}${lista([
    'Az adatok privátok maradnak; a minták kitalált adatot mutatnak.',
    'A működés ugyanaz: csak a kinézet cserélődik.',
  ])}`);

  return `<div style="width:1760px;box-sizing:border-box;padding:56px;background:#f4f4f1;color:${SOTET}">
${h2('Használati útmutató · A · Finomhangolás')}
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;margin-bottom:24px">${szabadTer}${mitNe}</div>
<div style="margin-bottom:24px">${tabla}</div>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;margin-bottom:24px">${betuSzabaly}${ikonSzabaly}</div>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;margin-bottom:24px">${feluletSzabaly}${hangSzabaly}</div>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px">${bevezetes}${marad}</div>
</div>`;
}

// A két adattáblázat (paletta, színszerepek) közös stílusa. A vonal a cella szövegszínéből kevert,
// így sötét és világos panelen is látszik, token nélkül is (a claude.ai vásznon nincs tokens.css).
const TABLA_CSS = '.hc-tabla{border-collapse:separate;border-spacing:0;overflow:clip}' +
  '.hc-tabla th,.hc-tabla td{padding:6px 10px 6px 0;text-align:left;vertical-align:middle;font-weight:inherit;border-bottom:1px solid color-mix(in srgb,currentColor 14%,transparent)}' +
  '.hc-tabla tr>:last-child{padding-right:0}.hc-tabla tbody tr:last-child>*{border-bottom:0}';

// ── Fájlok ──────────────────────────────────────────────────────────────────────
const gfHref = d => `https://fonts.googleapis.com/css2?${d.gf}&amp;display=swap`.replace(/&(?!amp;)/g, '&amp;');

function svgFajl(viewBox, meret, cim, belso) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${meret[0]}" height="${meret[1]}">\n<title>${cim}</title>\n${belso}\n</svg>\n`;
}

function logoFajl(d, tema) {
  const t = Object.fromEntries(tokenek(d, tema)), s = d.szo;
  const betuMeret = 40, jel = 44, res = 13, pad = 8, szel = SZO_SZELESSEG[d.id];
  const W = Math.ceil(pad + jel + res + szel + pad), H = jel + 2 * pad;
  const kz = parseFloat(s.kz) * betuMeret;
  const tspan = s.reszek.map(([sz, tok]) => `<tspan fill="${t[tok]}">${sz.replace(/ /g, ' ')}</tspan>`).join('');
  const belso = `<style><![CDATA[@import url('https://fonts.googleapis.com/css2?${d.gf}&display=swap');]]></style>
<g transform="translate(${pad} ${pad}) scale(${jel / 24})">${d.jel({ fo: t.teal, tinta: t.text })}</g>
<text x="${pad + jel + res}" y="${pad + jel / 2}" dominant-baseline="central" font-family="${d.stack[s.fam]}" font-size="${betuMeret}" font-weight="${s.suly}"${kz ? ` letter-spacing="${kz.toFixed(2)}"` : ''}${s.dolt ? ' font-style="italic"' : ''}${s.nyujt ? ` font-stretch="${s.nyujt}"` : ''} textLength="${szel}" lengthAdjust="spacing">${tspan}</text>`;
  return svgFajl(`0 0 ${W} ${H}`, [W, H], `Health Centre · ${d.betu} · ${d.nev} logó (${tema === 'sotet' ? 'sötét' : 'világos'} háttérre)`, belso);
}

function ikonokFajl(d) {
  const st = d.ikon, cella = 72, OSZLOP = 7, W = OSZLOP * cella, H = Math.ceil(IKONOK.length / OSZLOP) * cella;
  const szimbolumok = IKONOK.map(ik => {
    return `<symbol id="${ik.id}" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="${st.w}" stroke-linecap="${st.cap}" stroke-linejoin="${st.join}">${ik.vonal.map(u => `<path d="${u}"></path>`).join('')}</g></symbol>`;
  }).join('\n');
  const peldak = IKONOK.map((ik, i) => {
    const cx = (i % OSZLOP) * cella + cella / 2, y = Math.floor(i / OSZLOP) * cella;
    return `<use href="#${ik.id}" x="${cx - 14}" y="${y + 10}" width="28" height="28"></use><text x="${cx}" y="${y + 58}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="11" fill="#4d4a45">${ik.nev}</text>`;
  }).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="color:#1a1916">\n<title>Health Centre · ${d.betu} · ${d.nev} ikonkészlet (${st.leiras}); használat: &lt;use href="ikonok.svg#alvas"&gt;</title>\n<defs>\n${szimbolumok}\n</defs>\n${peldak}\n</svg>\n`;
}

function iranyLap(d) {
  return `<!doctype html>
<html lang="hu">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${d.betu} · ${d.nev} · Health Centre arculat</title>
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${gfHref(d)}">
<link rel="stylesheet" href="tokens.css">
<style>
body{margin:0;background:var(--bg);color:var(--text);font-family:var(--sans);-webkit-font-smoothing:antialiased}
input::placeholder{color:inherit;opacity:1}
.lap{max-width:1840px;margin:0 auto;padding:20px 20px 64px}
.nav{display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center;margin:0 0 20px;font-size:14px;color:var(--text2)}
.nav a{color:var(--text2)}
.gorgo{overflow-x:auto;-webkit-overflow-scrolling:touch;margin-bottom:28px}
${TABLA_CSS}
</style>
</head>
<body>
<div class="lap">
<nav class="nav"><a href="../index.html">← Használati útmutató</a><strong>${d.betu} · ${d.nev}</strong></nav>
<div class="gorgo">${lapArculat(d, 'tok')}</div>
<div class="gorgo">${lapMintak(d, 'tok')}</div>
</div>
</body>
</html>
`;
}

function attekintoLap() {
  return `<!doctype html>
<html lang="hu">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Arculat · Health Centre</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${IRANYOK.map(d => `<link rel="stylesheet" href="${gfHref(d)}">`).join('\n')}
<style>
body{margin:0;background:#e7e7e3;color:${SOTET};font-family:${RENDSZER};-webkit-font-smoothing:antialiased}
.lap{max-width:1840px;margin:0 auto;padding:20px 20px 64px}
.nav{display:flex;flex-wrap:wrap;gap:8px 18px;margin:0 0 20px;font-size:14px}
.nav a{color:${KOZEP}}
.gorgo{overflow-x:auto;-webkit-overflow-scrolling:touch;margin-bottom:28px}
${TABLA_CSS}
</style>
</head>
<body>
<div class="lap">
<nav class="nav">${IRANYOK.map(d => `<a href="${d.mappa}/index.html">${d.betu} · ${d.nev}: arculati lap és minták</a>`).join('')}</nav>
<div class="gorgo">${utmutato()}</div>
</div>
</body>
</html>
`;
}

// Az arculat/ minden generált fájlja: [útvonal az arculat/ mappán belül, tartalom]. Tiszta függvény,
// nem ír semmit; a tests/page_checks.js ezzel veti össze a fájlokat (kézzel javított vagy újra nem
// generált fájl → piros).
function fajlok() {
  const ki = [];
  const ir = (rel, tartalom) => ki.push([rel, tartalom]);
  for (const d of IRANYOK) {
    const vil = Object.fromEntries(tokenek(d, 'vilagos')), sot = Object.fromEntries(tokenek(d, 'sotet'));
    ir(`${d.mappa}/tokens.css`, tokensCss(d));
    ir(`${d.mappa}/jel.svg`, svgFajl('0 0 24 24', [96, 96], `${d.jelNev} · Health Centre jel, ${d.betu} irány (világos háttérre)`, d.jel({ fo: vil.teal, tinta: vil.text })));
    ir(`${d.mappa}/jel-sotet.svg`, svgFajl('0 0 24 24', [96, 96], `${d.jelNev} · Health Centre jel, ${d.betu} irány (sötét háttérre)`, d.jel({ fo: sot.teal, tinta: sot.text })));
    ir(`${d.mappa}/logo.svg`, logoFajl(d, 'vilagos'));
    ir(`${d.mappa}/logo-sotet.svg`, logoFajl(d, 'sotet'));
    ir(`${d.mappa}/app-ikon.svg`, svgFajl('0 0 1024 1024', [512, 512], `Health Centre app-ikon · ${d.betu} · ${d.nev}`, d.appIkon()));
    ir(`${d.mappa}/favicon.svg`, svgFajl('0 0 32 32', [32, 32], `Health Centre favicon · ${d.betu} · ${d.nev}`, d.favicon()));
    ir(`${d.mappa}/ikonok.svg`, ikonokFajl(d));
    ir(`${d.mappa}/index.html`, iranyLap(d));
  }
  ir('index.html', attekintoLap());
  return ki;
}

function main() {
  const irt = [];
  for (const [rel, tartalom] of fajlok()) {
    const p = path.join(__dirname, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const regi = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
    if (regi !== tartalom) { fs.writeFileSync(p, tartalom); irt.push(rel); }
  }
  console.log(irt.length ? `megírva (${irt.length}):\n  ${irt.join('\n  ')}` : 'nincs változás');
}

module.exports = { IRANYOK, MINTA, IKONOK, fajlok, X, tokenek, arany, gfHref, TABLA_CSS, RENDSZER, lapArculat, lapMintak, utmutato, kartyaReggel, kamra375, widget, ertesites };

if (require.main === module) main();
