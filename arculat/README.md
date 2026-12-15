# Arculat · Health Centre (2026-12-15)

Az arculat neve **A · Finomhangolás**: a mostani meleg, nyugodt kinézet rendbe téve. Egy kiemelő
szín van, a zöld. Saját jele van (reggeli ping), és a három lap ugyanazokat a tokeneket használja.

Megnézni: `arculat/index.html` (használati útmutató), `arculat/a-finom/index.html` (arculati lap
és minta-képernyők, világos és sötét módban).

Betűk: Plus Jakarta Sans és DM Mono, mindkettő SIL Open Font License 1.1.

## Az `a-finom/` mappában

- `tokens.css`: világos és sötét színek, betűk, típusskála. Ugyanaz a szerkezet és ugyanazok a
  token-nevek, mint a lapokon (a sötét az alap `:root`, a világos a
  `@media (prefers-color-scheme: light)`), így a `tests/page_checks.js` közvetlenül összeveti.
- `jel.svg`, `jel-sotet.svg`: a jel világos, illetve sötét háttérre.
- `logo.svg`, `logo-sotet.svg`: jel és szóvédjegy. A szóvédjegy most élő szöveg (a betűt a
  Google Fonts-ról tölti); később görbévé alakítható, hogy betű nélkül is ugyanígy nézzen ki.
- `app-ikon.svg` (1024 × 1024, teljes négyzet: a sarkát az iOS kerekíti), `favicon.svg` (32 × 32).
- `ikonok.svg`: 37 ikon `<symbol>`-ként: `<svg><use href="ikonok.svg#alvas"/></svg>`. Az első 13 a
  pilléreké és a lapoké (az úszás, a szauna és a HRV is). A többi 24 az index felületi jelzéseié
  (2026-12-15).
- `index.html`: arculati lap és minta-képernyők (Kamra 375 px-en, dashboard-kártya, widget,
  értesítés), a `tokens.css`-ből.

## Mérés

```
node arculat/kontraszt.js
```

Független az `epit.js`-től: a kész `tokens.css` fájlt olvassa, a `page_checks.js` képletével.
Szabályok mindkét témában: minden szövegszín ≥ 4,5:1 a `bg`, `s1`, `s2` felületen (WCAG AA), a
fő színen álló szöveg ≥ 4,5:1, a világos blokk minden színt felülír; szigorúbban: a szöveg az
`s3`-on is ≥ 4,5:1, a sávok ≥ 3:1, a widget szövege a háttérszínen ≥ 4,5:1.
Kilépési kód: 0 = zöld, 1 = piros.

## Adatok

A minta-képernyők minden száma, tétele és eseménye kitalált, nulláról (az `epit.js`
`MINTA` objektuma). Valódi adatból nem készült semmi.

## Újragenerálás

```
node arculat/epit.js
```

Az `epit.js` az egyetlen forrás: ebből készül minden fájl ebben a mappában (hálózat nem kell).

## A szabályok röviden

A teljes lista az `arculat/index.html` használati útmutatójában van.

- Meleg, nyugodt felületek; egy kiemelő szín, a zöld: egy képernyőn egy fő gomb és a jó érték.
- Kártyán egy sarokív és egy hajszálvonal; doboz a dobozban nincs; nincs színátmenet és ragyogás.
- A widget egyszínű állapotokat kap, színátmenet nélkül.
- Hangnem: előbb a szám, mondatonként egy gondolat, gondolatjel nélkül; ami nincs mérve, arra
  „nincs adat”.
- A faviconon (16 px) csak a pulzus és a pont van: az ív ott elmosódna.

## Hol él az arculat

- Színek: a három lap (index, kamra, brief) `:root`-ja és a két `theme-color` meta a
  `tokens.css` értékeit hordozza; az index grafikon-tartaléka (`DARK_COLS`) is. A
  `tests/page_checks.js` őrzi.
- Jel: az index fejlécében és a Kamra vissza-linkjében.
- Ikonok: az indexen minden felületi jelzés SVG-ikon: szakaszcímek, kártyacímkék, a
  beállítás-gomb, figyelmeztetések, időjárás-sor, mérőórák és a napi terv. A brief csempéin is.
  A lapba ágyazott `<symbol>`-készletben csak a használt ikon van. Ami tartalom, az szöveg marad:
  a pipa (✓) a szövegben és a ✨ az izom-listában. Őr: `page_checks` (a lap ikonjai betűre
  egyeznek az `ikonok.svg`-vel, és a kijelölt helyeken nincs emoji).
- A brief-ben a csempéken kívül még 7 emoji van: az időjárás-sorban 5 (📍 kétszer, 🌡, ☀, 🌧),
  a betegség-kockázatnál 🛡, a régi adat figyelmeztetésében ⚠. Ezek cseréje külön lépés.
- App-ikon: `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` az `app-ikon.svg`-ből; a
  `favicon.svg` a gyökérben. Őr: `page_checks` (ép PNG, pontos méret, metaadat nélkül).
- Widget: a `widget/egeszseg.js` háttérszínei a `--nap-*-1` tokenek, színátmenet nélkül. Őr:
  `tests/widget_checks.js`. A telefonra nem megy ki magától: a Scriptable a szkript bemásolt
  példányát futtatja.
